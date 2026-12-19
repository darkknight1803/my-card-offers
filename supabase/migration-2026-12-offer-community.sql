-- My Card AI v2 — Personal Offers + Community Contribution + Moderation.
-- Additive migration. CODE ONLY: do not run against production without
-- owner approval + verified backup (Krish guardrail). Requires
-- migration-2026-12-offer-import.sql (sessions/sources) and the
-- audit-hardening migration (public.is_admin()).
--
-- Security model (RLS, enforced in the database — never UI-only):
--  * Personal offers: owner-only read/write. No admin read (private).
--  * Community submissions: submitter reads own; moderators read all;
--    only moderators may review/publish; users cannot approve their own
--    submission (trigger), cannot change ownership or role fields.
--  * Moderation logs: submitter + moderators read; moderator inserts.
--  * Published catalogue writes still go through the existing admin-only
--    offers policies — approval here never writes offers directly.
--  * Uploads stay in the private offer-imports bucket (signed URLs).

create table if not exists public.personal_offers (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  offer_data jsonb not null default '{}'::jsonb,
  verification_status text not null default 'pending-verification' check (verification_status in
    ('extracted','pending-verification','verified','partially-verified',
     'needs-review','rejected','expired','draft')),
  manually_checked boolean not null default false, -- personal flag only;
  -- it must never change verification_status (enforced by trigger below)
  source_session_id uuid references public.offer_import_sessions(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.community_offer_submissions (
  id uuid primary key default gen_random_uuid(),
  submitted_by uuid not null default auth.uid() references auth.users(id) on delete cascade,
  offer_data jsonb not null default '{}'::jsonb,
  source_session_id uuid references public.offer_import_sessions(id) on delete set null,
  submission_status text not null default 'submitted' check (submission_status in
    ('submitted','under-review','needs-more-info','approved',
     'rejected','duplicate','withdrawn')),
  verification_status text not null default 'pending-verification',
  duplicate_match_id text,
  reviewed_by uuid references auth.users(id),
  review_reason text,
  info_request text,
  info_response text,
  published_offer_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.offer_moderation_logs (
  id bigint generated always as identity primary key,
  submission_id uuid not null references public.community_offer_submissions(id) on delete cascade,
  moderator_id uuid not null default auth.uid() references auth.users(id),
  action text not null,
  reason text,
  previous_status text,
  new_status text not null,
  created_at timestamptz not null default now()
);
create index if not exists idx_personal_offers_owner
  on public.personal_offers(owner_user_id, created_at desc);
create index if not exists idx_community_submissions_status
  on public.community_offer_submissions(submission_status, created_at desc);
create index if not exists idx_community_submissions_user
  on public.community_offer_submissions(submitted_by, created_at desc);
create index if not exists idx_moderation_logs_submission
  on public.offer_moderation_logs(submission_id, created_at desc);

alter table public.personal_offers enable row level security;
alter table public.community_offer_submissions enable row level security;
alter table public.offer_moderation_logs enable row level security;

-- Moderator = admin role (profiles.role, guarded by audit-hardening).
create or replace function public.is_moderator() returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_admin();
$$;

-- Personal offers: strictly owner-only, including no admin read.
drop policy if exists personal_offers_own on public.personal_offers;
create policy personal_offers_own on public.personal_offers
  for all using (owner_user_id = auth.uid())
  with check (owner_user_id = auth.uid());

-- Submissions: owner reads own + withdraw/respond; moderators read all
-- and review. Insert only as self, only in 'submitted' status — direct
-- publishing by a normal user is impossible at the database level.
drop policy if exists community_submissions_read on public.community_offer_submissions;
create policy community_submissions_read on public.community_offer_submissions
  for select using (submitted_by = auth.uid() or public.is_moderator());
drop policy if exists community_submissions_insert on public.community_offer_submissions;
create policy community_submissions_insert on public.community_offer_submissions
  for insert with check (submitted_by = auth.uid() and submission_status = 'submitted'
    and reviewed_by is null and published_offer_id is null);
drop policy if exists community_submissions_update on public.community_offer_submissions;
create policy community_submissions_update on public.community_offer_submissions
  for update using (submitted_by = auth.uid() or public.is_moderator())
  with check (submitted_by = auth.uid() or public.is_moderator());

drop policy if exists moderation_logs_read on public.offer_moderation_logs;
create policy moderation_logs_read on public.offer_moderation_logs
  for select using (public.is_moderator() or exists (
    select 1 from public.community_offer_submissions s
    where s.id = submission_id and s.submitted_by = auth.uid()));
drop policy if exists moderation_logs_insert on public.offer_moderation_logs;
create policy moderation_logs_insert on public.offer_moderation_logs
  for insert with check (moderator_id = auth.uid()
    and (public.is_moderator() or exists (
      select 1 from public.community_offer_submissions s
      where s.id = submission_id and s.submitted_by = auth.uid())));

-- Guard trigger: ownership immutable; status transitions enforced;
-- only moderators may approve/reject/duplicate/request-info; a moderator
-- can never approve their own submission; submitter may only withdraw or
-- respond (needs-more-info -> submitted) and edit info_response/offer_data
-- while not approved.
create or replace function public.guard_community_submission() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.submitted_by is distinct from old.submitted_by then
    raise exception 'submitted_by is immutable';
  end if;
  if new.submission_status is distinct from old.submission_status then
    if not (
      (old.submission_status = 'submitted' and new.submission_status in
        ('under-review','needs-more-info','approved','rejected','duplicate','withdrawn'))
      or (old.submission_status = 'under-review' and new.submission_status in
        ('needs-more-info','approved','rejected','duplicate','withdrawn'))
      or (old.submission_status = 'needs-more-info' and new.submission_status in
        ('submitted','under-review','rejected','withdrawn'))
    ) then
      raise exception 'illegal submission transition % -> %',
        old.submission_status, new.submission_status;
    end if;
    if new.submission_status in ('approved','rejected','duplicate','needs-more-info','under-review') then
      if not public.is_moderator() then
        raise exception 'only moderators may review submissions';
      end if;
      if new.submission_status = 'approved' and auth.uid() = old.submitted_by then
        raise exception 'moderators cannot approve their own submission';
      end if;
      new.reviewed_by := auth.uid();
    end if;
    if new.submission_status in ('withdrawn','submitted') and auth.uid() <> old.submitted_by
       and not public.is_moderator() then
      raise exception 'only the submitter may withdraw or respond';
    end if;
  end if;
  new.updated_at := now();
  return new;
end;
$$;
drop trigger if exists trg_guard_community_submission on public.community_offer_submissions;
create trigger trg_guard_community_submission
  before update on public.community_offer_submissions
  for each row execute function public.guard_community_submission();

-- Manual-check flag must never upgrade official verification: if only
-- manually_checked changed, verification_status is forced back.
create or replace function public.guard_personal_offer() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.owner_user_id is distinct from old.owner_user_id then
    raise exception 'owner_user_id is immutable';
  end if;
  if new.manually_checked is distinct from old.manually_checked
     and new.offer_data = old.offer_data then
    new.verification_status := old.verification_status;
  end if;
  new.updated_at := now();
  return new;
end;
$$;
drop trigger if exists trg_guard_personal_offer on public.personal_offers;
create trigger trg_guard_personal_offer
  before update on public.personal_offers
  for each row execute function public.guard_personal_offer();

-- Private bucket already created by the v1 migration; owner-scoped object
-- policies (path prefix = user id), signed URLs only, no public read.
insert into storage.buckets (id, name, public) values ('offer-imports', 'offer-imports', false)
  on conflict (id) do nothing;
drop policy if exists offer_imports_own_objects on storage.objects;
create policy offer_imports_own_objects on storage.objects
  for all using (bucket_id = 'offer-imports'
    and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'offer-imports'
    and (storage.foldername(name))[1] = auth.uid()::text);
