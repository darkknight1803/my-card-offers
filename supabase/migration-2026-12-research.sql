-- ============================================================================
-- Autonomous Offer Research — schema migration (safe, idempotent)
-- ----------------------------------------------------------------------------
-- Run AFTER supabase/schema.sql (needs public.is_admin() + public.offers).
-- Creates the research queue/history tables. Nothing existing is altered or
-- deleted. Candidates are ADMIN-ONLY: no public read, so unverified offers
-- can never leak to users. Verified offers publish into public.offers
-- (existing table, active-only public read).
-- Re-running this file is safe (IF NOT EXISTS / DROP POLICY IF EXISTS).
-- ============================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------- research sources
create table if not exists public.research_sources (
  id text primary key,
  name text not null,
  kind text not null check (kind in ('bank', 'network', 'merchant', 'platform')),
  category text not null default 'Other',
  domain text,                       -- null = admin to fill; never invented
  priority int not null default 2 check (priority in (1, 2, 3)),
  active boolean not null default true,
  last_checked_at timestamptz,
  last_error text not null default '',
  consecutive_failures int not null default 0,
  paused_until timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ------------------------------------------------------------- research jobs
create table if not exists public.research_jobs (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in
    ('discovery', 'reverify', 'bank', 'merchant', 'gift-cards', 'audit', 'quality')),
  target text not null default '',
  status text not null default 'queued'
    check (status in ('queued', 'running', 'done', 'failed', 'paused')),
  attempts int not null default 0,
  run_after timestamptz not null default now(),
  locked_by text,
  locked_at timestamptz,
  last_error text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists research_jobs_queue_idx
  on public.research_jobs (status, run_after);

-- ----------------------------------------------------------- offer candidates
-- The research queue. Statuses mirror src/lib/research.ts exactly.
create table if not exists public.offer_candidates (
  id text primary key,
  status text not null default 'discovered' check (status in
    ('discovered', 'researching', 'pending-verification', 'verified',
     'needs-reverification', 'expired', 'withdrawn', 'rejected')),
  merchant text not null,
  issuer text not null,
  category text not null default 'Other',
  title text not null,
  terms text not null default '',
  eligible_cards text not null default '',
  match_banks text[] not null default '{}',
  match_networks text[] not null default '{}',
  match_card_keywords text[] not null default '{}',
  scope text not null default 'bank' check (scope in ('card', 'bank', 'network')),
  source_type text not null default 'bank'
    check (source_type in ('bank', 'network', 'merchant', 'platform', 'upi')),
  discount_type text not null default 'percent'
    check (discount_type in ('percent', 'flat', 'cashbackPercent', 'cashbackFlat', 'bogo', 'waiverPercent')),
  discount_value numeric not null default 0,
  up_to boolean not null default false,
  min_spend numeric,                 -- null = not stated in official terms
  max_benefit numeric,               -- null = not stated
  promo_code text not null default '',
  valid_from date,
  valid_till date,
  no_end_date_stated boolean not null default false,
  emi_only boolean not null default false,
  channel text not null default 'any' check (channel in ('online', 'offline', 'any')),
  timing text not null default '',
  source_url text not null default '',
  source_name text not null default '',
  evidence text not null default '',
  confidence numeric not null default 0 check (confidence >= 0 and confidence <= 1),
  dedupe_key text not null,
  duplicate_of text,
  rejection_reason text not null default '',
  published_offer_id text references public.offers (id) on delete set null,
  discovered_at timestamptz not null default now(),
  last_verified date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint candidates_window_sane
    check (valid_from is null or valid_till is null or valid_from <= valid_till),
  constraint candidates_percent_sane check (
    discount_type not in ('percent', 'cashbackPercent', 'waiverPercent')
    or (discount_value > 0 and discount_value <= 100)),
  -- A verified candidate MUST carry evidence-grade fields. This is the
  -- database-level backstop behind validateCandidate(forPublish).
  constraint candidates_verified_evidence check (
    status <> 'verified' or (
      source_url like 'https://%'
      and length(terms) >= 20
      and length(eligible_cards) >= 4
      and evidence <> ''
      and last_verified is not null
      and (valid_till is not null or no_end_date_stated)
    ))
);
-- Duplicate protection: one live record per campaign identity. Rejected /
-- withdrawn rows are excluded so a re-discovery can be recorded again.
create unique index if not exists offer_candidates_dedupe_live_idx
  on public.offer_candidates (dedupe_key)
  where status not in ('rejected', 'withdrawn');
create index if not exists offer_candidates_status_idx
  on public.offer_candidates (status, valid_till);
create index if not exists offer_candidates_merchant_idx
  on public.offer_candidates (merchant, issuer);

-- -------------------------------------------------------------- offer history
-- Versioned change log: what changed, when, and which source supports it.
create table if not exists public.offer_history (
  id uuid primary key default gen_random_uuid(),
  offer_id text not null,            -- public.offers.id or candidate id
  candidate_id text references public.offer_candidates (id) on delete set null,
  change_type text not null check (change_type in
    ('created', 'terms-changed', 'expiry-changed', 'eligibility-changed',
     'expired', 'withdrawn', 'reverified', 'published', 'rejected')),
  changes jsonb not null default '[]'::jsonb,  -- [{field, from, to}]
  source_url text not null default '',
  actor text not null default 'research-engine',
  created_at timestamptz not null default now()
);
create index if not exists offer_history_offer_idx
  on public.offer_history (offer_id, created_at desc);

-- -------------------------------------------------------------- research runs
create table if not exists public.research_runs (
  id uuid primary key default gen_random_uuid(),
  trigger text not null default 'scheduled',
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  sources_checked int not null default 0,
  discovered int not null default 0,
  verified int not null default 0,
  rejected int not null default 0,
  duplicates_prevented int not null default 0,
  updated int not null default 0,
  errors jsonb not null default '[]'::jsonb,
  summary text not null default ''
);
create index if not exists research_runs_started_idx
  on public.research_runs (started_at desc);

-- --------------------------------------------------------------------- RLS
-- Admin-only for every research table. No public/anon read of candidates,
-- jobs, sources, history or runs. The Edge Function uses the service role
-- (bypasses RLS) from Supabase secrets — never from the browser.
alter table public.research_sources enable row level security;
alter table public.research_jobs enable row level security;
alter table public.offer_candidates enable row level security;
alter table public.offer_history enable row level security;
alter table public.research_runs enable row level security;

drop policy if exists research_sources_admin on public.research_sources;
create policy research_sources_admin on public.research_sources
  for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists research_jobs_admin on public.research_jobs;
create policy research_jobs_admin on public.research_jobs
  for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists offer_candidates_admin on public.offer_candidates;
create policy offer_candidates_admin on public.offer_candidates
  for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists offer_history_admin on public.offer_history;
create policy offer_history_admin on public.offer_history
  for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists research_runs_admin on public.research_runs;
create policy research_runs_admin on public.research_runs
  for all using (public.is_admin()) with check (public.is_admin());
