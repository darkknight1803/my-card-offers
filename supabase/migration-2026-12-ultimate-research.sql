-- ============================================================================
-- ULTIMATE AUTONOMOUS RESEARCH — additive migration (safe, idempotent)
-- ----------------------------------------------------------------------------
-- Run AFTER schema.sql + migration-2026-12-research.sql (+ audit hardening).
-- ADDITIVE ONLY: no table/column is dropped, no user data is touched.
-- Owner must back up first and run manually — never auto-executed.
-- Spec §9 offer model gaps closed: merchant_id/bank_id, eligible card ids/
-- types/networks, channel, exclusions, evidence, confidence, version,
-- last_changed_at. Research reliability: job lease/idempotency/DLQ/budget.
-- Card catalogue: joining fee, status (active/discontinued), source, verified.
-- ============================================================================

create extension if not exists pgcrypto;

-- ------------------------------------------------------------ merchants
create table if not exists public.merchants (
  id text primary key,               -- slug, e.g. 'reliance-digital'
  name text not null,
  category text not null default 'Other',
  domain text,                       -- null = not confirmed; never invented
  aliases text[] not null default '{}',
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.merchants enable row level security;
drop policy if exists merchants_public_read on public.merchants;
create policy merchants_public_read on public.merchants
  for select using (active);
drop policy if exists merchants_admin_write on public.merchants;
create policy merchants_admin_write on public.merchants
  for all using (public.is_admin()) with check (public.is_admin());

-- ------------------------------------------------- offers: §9 model gaps
alter table public.offers add column if not exists merchant_id text references public.merchants (id) on delete set null;
alter table public.offers add column if not exists bank_id text;
alter table public.offers add column if not exists eligible_card_ids text[] not null default '{}';
alter table public.offers add column if not exists eligible_card_types text[] not null default '{}';
alter table public.offers add column if not exists eligible_networks text[] not null default '{}';
alter table public.offers add column if not exists channel text not null default 'any'
  check (channel in ('online', 'offline', 'any'));
alter table public.offers add column if not exists payment_method text not null default '';
alter table public.offers add column if not exists exclusions text not null default '';
alter table public.offers add column if not exists source_document_url text not null default '';
alter table public.offers add column if not exists evidence text not null default '';
alter table public.offers add column if not exists confidence numeric
  check (confidence is null or (confidence >= 0 and confidence <= 1));
alter table public.offers add column if not exists version int not null default 1 check (version >= 1);
alter table public.offers add column if not exists last_changed_at timestamptz;
alter table public.offers add column if not exists verification_status text not null default 'verified'
  check (verification_status in ('discovered','researching','pending-verification','verified',
    'needs-reverification','expired','withdrawn','rejected'));
create index if not exists offers_merchant_id_idx on public.offers (merchant_id);
create index if not exists offers_verification_idx on public.offers (verification_status, valid_till);
-- Public read stays active+verified only (audit-hardening policy); this
-- migration does NOT widen any offers policy.

-- ------------------------------------------- card catalogue research fields
alter table public.card_catalog add column if not exists joining_fee numeric;
alter table public.card_catalog add column if not exists lifetime_free boolean;
alter table public.card_catalog add column if not exists status text not null default 'active'
  check (status in ('active', 'discontinued', 'closed-to-new', 'unknown'));
alter table public.card_catalog add column if not exists source_url text not null default '';
alter table public.card_catalog add column if not exists last_verified date;
alter table public.card_catalog add column if not exists benefits jsonb not null default '{}'::jsonb;
alter table public.card_catalog add column if not exists version int not null default 1 check (version >= 1);

-- --------------------------------------- research jobs: lease/DLQ/budget
alter table public.research_jobs add column if not exists idempotency_key text;
alter table public.research_jobs add column if not exists lease_expires_at timestamptz;
alter table public.research_jobs add column if not exists priority_score numeric not null default 0;
alter table public.research_jobs add column if not exists priority_reasons jsonb not null default '[]'::jsonb;
alter table public.research_jobs add column if not exists max_attempts int not null default 3 check (max_attempts >= 1);
alter table public.research_jobs add column if not exists dead_letter boolean not null default false;
alter table public.research_jobs add column if not exists budget_searches int not null default 60;
create unique index if not exists research_jobs_idempotency_idx
  on public.research_jobs (idempotency_key) where idempotency_key is not null;
create index if not exists research_jobs_priority_idx
  on public.research_jobs (status, priority_score desc, run_after);
-- Widen kind check for ultimate-system job kinds (drop+recreate constraint
-- only; no data change). Guarded so re-runs are safe.
do $$ begin
  alter table public.research_jobs drop constraint if exists research_jobs_kind_check;
  alter table public.research_jobs add constraint research_jobs_kind_check check (kind in
    ('discovery','reverify','bank','merchant','gift-cards','audit','quality',
     'cards','expiry','merchants','full-review','broken-links'));
exception when others then null; end $$;

-- ------------------------------------------------ research runs: usage
alter table public.research_runs add column if not exists agent text not null default '';
alter table public.research_runs add column if not exists searches_used int not null default 0;
alter table public.research_runs add column if not exists ai_tokens_used int not null default 0;
alter table public.research_runs add column if not exists cost_estimate_inr numeric;
alter table public.research_runs add column if not exists next_retry_at timestamptz;

-- --------------------------------------------- offer history: versioning
alter table public.offer_history add column if not exists version int;
alter table public.offer_history add column if not exists change_types jsonb not null default '[]'::jsonb;
alter table public.offer_history add column if not exists material boolean not null default false;
alter table public.offer_history add column if not exists requires_review boolean not null default false;
do $$ begin
  alter table public.offer_history drop constraint if exists offer_history_change_type_check;
  alter table public.offer_history add constraint offer_history_change_type_check check (change_type in
    ('created','terms-changed','expiry-changed','eligibility-changed','discount-changed',
     'cap-changed','min-spend-changed','exclusions-changed','code-changed','channel-changed',
     'expired','withdrawn','reverified','published','rejected','source-changed','cosmetic'));
exception when others then null; end $$;

-- ---------------------------------------------------- research budget cfg
create table if not exists public.research_budget (
  id int primary key default 1 check (id = 1),
  daily_search_limit int not null default 240,
  per_domain_per_hour int not null default 12,
  max_cycle_minutes int not null default 45,
  ai_token_daily_limit int not null default 0,   -- 0 = AI extraction disabled
  paused boolean not null default false,
  updated_at timestamptz not null default now()
);
insert into public.research_budget (id) values (1) on conflict (id) do nothing;
alter table public.research_budget enable row level security;
drop policy if exists research_budget_admin on public.research_budget;
create policy research_budget_admin on public.research_budget
  for all using (public.is_admin()) with check (public.is_admin());

-- Claim helper: atomic lease claim, highest priority first, expired leases
-- reclaimable (crash recovery), dead-lettered jobs never claimed.
create or replace function public.claim_research_job(p_worker text, p_lease_seconds int default 900)
returns public.research_jobs
language plpgsql security definer set search_path = ''
as $$
declare v_job public.research_jobs;
begin
  update public.research_jobs j set
    status = 'running', locked_by = p_worker, locked_at = now(),
    lease_expires_at = now() + make_interval(secs => p_lease_seconds),
    attempts = j.attempts + 1, updated_at = now()
  where j.id = (
    select id from public.research_jobs
    where dead_letter = false and run_after <= now()
      and (status = 'queued' or (status = 'running' and lease_expires_at < now()))
    order by priority_score desc, created_at asc
    for update skip locked limit 1)
  returning * into v_job;
  return v_job;  -- null when queue empty
end $$;
revoke all on function public.claim_research_job(text, int) from public, anon, authenticated;
-- Service role (Edge Function) only; never callable from the browser.
