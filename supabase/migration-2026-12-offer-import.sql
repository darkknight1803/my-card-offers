-- AI Offer Importer — additive migration. CODE ONLY: do not run against
-- production without owner approval + backup (Krish guardrail).
-- Owner-only import sessions/drafts; publishing to the shared catalogue
-- stays admin-only via the existing offers policies. No drops, no widened
-- policies on existing tables.

create table if not exists public.offer_import_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  input_type text not null check (input_type in ('url','text','image','pdf')),
  source_url text,
  status text not null default 'extracted' check (status in
    ('extracted','pending-verification','verified','partially-verified',
     'needs-review','rejected','expired','draft','published','failed','duplicate')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.offer_import_sources (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.offer_import_sessions(id) on delete cascade,
  source_type text not null check (source_type in ('url','screenshot','pdf','pasted-text')),
  source_url text,
  file_storage_path text, -- Supabase Storage path (private bucket, signed URLs)
  extracted_text text,
  created_at timestamptz not null default now()
);
create table if not exists public.offer_import_drafts (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.offer_import_sessions(id) on delete cascade,
  extracted_offer_json jsonb not null default '{}'::jsonb,
  confidence_score numeric check (confidence_score is null or (confidence_score >= 0 and confidence_score <= 1)),
  verification_status text not null default 'pending-verification',
  duplicate_match_id text,
  approved_by uuid references auth.users(id),
  published_offer_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.offer_import_audit (
  id bigint generated always as identity primary key,
  session_id uuid references public.offer_import_sessions(id) on delete set null,
  actor uuid references auth.users(id),
  action text not null,
  detail jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists idx_import_sessions_user on public.offer_import_sessions(user_id, created_at desc);
create index if not exists idx_import_sources_session on public.offer_import_sources(session_id);
create index if not exists idx_import_drafts_session on public.offer_import_drafts(session_id);
create index if not exists idx_import_audit_session on public.offer_import_audit(session_id, created_at desc);

alter table public.offer_import_sessions enable row level security;
alter table public.offer_import_sources enable row level security;
alter table public.offer_import_drafts enable row level security;
alter table public.offer_import_audit enable row level security;

-- Owner-only access. Admins (public.is_admin(), defined in earlier
-- migrations) may read all sessions for review; only admins may mark a
-- draft published — and actual catalogue writes still go through the
-- existing admin-only offers policies.
drop policy if exists import_sessions_own on public.offer_import_sessions;
create policy import_sessions_own on public.offer_import_sessions
  for all using (user_id = auth.uid() or public.is_admin())
  with check (user_id = auth.uid());
drop policy if exists import_sources_own on public.offer_import_sources;
create policy import_sources_own on public.offer_import_sources
  for all using (exists (select 1 from public.offer_import_sessions s
    where s.id = session_id and (s.user_id = auth.uid() or public.is_admin())))
  with check (exists (select 1 from public.offer_import_sessions s
    where s.id = session_id and s.user_id = auth.uid()));
drop policy if exists import_drafts_own on public.offer_import_drafts;
create policy import_drafts_own on public.offer_import_drafts
  for all using (exists (select 1 from public.offer_import_sessions s
    where s.id = session_id and (s.user_id = auth.uid() or public.is_admin())))
  with check (exists (select 1 from public.offer_import_sessions s
    where s.id = session_id and s.user_id = auth.uid())
    and (verification_status <> 'published' or public.is_admin()));
drop policy if exists import_audit_read on public.offer_import_audit;
create policy import_audit_read on public.offer_import_audit
  for select using (actor = auth.uid() or public.is_admin());
drop policy if exists import_audit_insert on public.offer_import_audit;
create policy import_audit_insert on public.offer_import_audit
  for insert with check (actor = auth.uid());

-- Private storage bucket for screenshots/PDFs (signed URLs only).
insert into storage.buckets (id, name, public) values ('offer-imports', 'offer-imports', false)
  on conflict (id) do nothing;
