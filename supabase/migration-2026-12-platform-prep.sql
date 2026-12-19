-- Platform prep migration — CODE ONLY, NOT RUN.
-- Owner approval + verified backup required before executing against
-- production (Krish guardrail). Additive only: no drops, no changes to
-- existing tables/policies, no data backfill.
--
-- Contents:
--  1. Durable per-user rate limiting for Edge Functions
--     (offer-import calls public.consume_rate_limit when present and
--     falls back to a per-instance in-memory limit otherwise;
--     set RATE_LIMIT_STRICT=1 on the function to fail closed).
--  2. Notification architecture tables (preferences, web-push
--     subscriptions, delivery outbox). NO sender exists yet: creating
--     these tables does not send push/email/SMS. See
--     docs/NOTIFICATIONS_ARCHITECTURE.md.
-- Run AFTER supabase/schema.sql (uses auth.users + public.is_admin()).

-- ---------------------------------------------------------- rate limiting
create table if not exists public.rate_limit_buckets (
  user_id uuid not null references auth.users(id) on delete cascade,
  bucket text not null check (char_length(bucket) between 1 and 80),
  window_start timestamptz not null default now(),
  hit_count integer not null default 0 check (hit_count >= 0),
  primary key (user_id, bucket)
);
alter table public.rate_limit_buckets enable row level security;
-- No user policies: only the security-definer RPC below touches this
-- table, so users cannot read or reset their own counters.

create or replace function public.consume_rate_limit(
  p_bucket text, p_limit integer, p_window_seconds integer
) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  n integer;
  uid uuid := auth.uid();
begin
  if uid is null then return false; end if;
  if p_bucket is null or char_length(p_bucket) not between 1 and 80
     or p_limit not between 1 and 1000
     or p_window_seconds not between 10 and 86400 then
    return false;
  end if;
  insert into public.rate_limit_buckets (user_id, bucket, window_start, hit_count)
  values (uid, p_bucket, now(), 1)
  on conflict (user_id, bucket) do update set
    hit_count = case
      when public.rate_limit_buckets.window_start
           <= now() - make_interval(secs => p_window_seconds) then 1
      else public.rate_limit_buckets.hit_count + 1 end,
    window_start = case
      when public.rate_limit_buckets.window_start
           <= now() - make_interval(secs => p_window_seconds) then now()
      else public.rate_limit_buckets.window_start end
  returning hit_count into n;
  return n <= p_limit;
end;
$$;
revoke all on function public.consume_rate_limit(text, integer, integer) from public, anon;
grant execute on function public.consume_rate_limit(text, integer, integer) to authenticated;

-- ------------------------------------------------- notification preferences
create table if not exists public.notification_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  kinds jsonb not null default '{}'::jsonb,
  channels jsonb not null default '{}'::jsonb,
  quiet_from time,
  quiet_to time,
  lead_days integer not null default 7 check (lead_days between 0 and 30),
  unsubscribed boolean not null default false,
  updated_at timestamptz not null default now()
);
alter table public.notification_preferences enable row level security;
drop policy if exists notification_preferences_own on public.notification_preferences;
create policy notification_preferences_own on public.notification_preferences
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Web-push subscriptions (endpoint is a capability URL: owner-only,
-- never exposed to other users; no VAPID sender is deployed yet).
create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null check (endpoint like 'https://%'),
  p256dh text not null,
  auth_key text not null,
  user_agent text not null default '',
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  unique (user_id, endpoint)
);
alter table public.push_subscriptions enable row level security;
drop policy if exists push_subscriptions_own on public.push_subscriptions;
create policy push_subscriptions_own on public.push_subscriptions
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Delivery outbox: one row per user+dedupe-key+channel (the unique
-- constraint is the duplicate-send guard). Users may read their own
-- delivery history; only a future service-role sender writes rows, so
-- a client cannot fake a "sent" record.
create table if not exists public.notification_deliveries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  dedupe_key text not null check (char_length(dedupe_key) between 1 and 200),
  kind text not null,
  channel text not null check (channel in ('in-app','local-browser','web-push','email','sms')),
  title text not null,
  body text not null default '',
  event_date date,
  status text not null default 'queued'
    check (status in ('queued','sending','sent','failed','dead','skipped')),
  attempts integer not null default 0 check (attempts between 0 and 5),
  next_attempt_at timestamptz,
  sent_at timestamptz,
  last_error text,
  created_at timestamptz not null default now(),
  unique (user_id, dedupe_key, channel)
);
alter table public.notification_deliveries enable row level security;
drop policy if exists notification_deliveries_read on public.notification_deliveries;
create policy notification_deliveries_read on public.notification_deliveries
  for select using (user_id = auth.uid() or public.is_admin());
create index if not exists idx_notification_deliveries_due
  on public.notification_deliveries (status, next_attempt_at);
create index if not exists idx_notification_deliveries_user
  on public.notification_deliveries (user_id, created_at desc);
