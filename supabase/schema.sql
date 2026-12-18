-- ============================================================================
-- My Card Offers — Supabase schema (Postgres + Row Level Security)
-- ----------------------------------------------------------------------------
-- HOW TO USE (see README "Supabase backend"):
--   1. Create a project at https://supabase.com
--   2. SQL Editor -> paste this whole file -> Run
--   3. Authentication -> Providers: enable Email, and Google (add OAuth
--      client id/secret from Google Cloud Console; set redirect URLs)
--   4. Copy Project URL + anon key into .env (see .env.example)
--   5. Make yourself admin: update public.profiles set role='admin'
--      where email = 'you@example.com';
--
-- SECURITY MODEL
--   * Every user-owned row carries user_id = auth.uid(); RLS policies below
--     enforce strict per-user isolation at the database, not just in the UI.
--   * Offers / card catalog are world-readable (public catalogue), writable
--     only by admins. Reports/suggestions: users insert their own, admins
--     read/update all.
--   * Cards store last4 ONLY. There is deliberately no column for a full
--     card number, CVV or PIN, and a CHECK constraint rejects long digits.
--   * Rate limiting: enable Supabase Auth rate limits + API rate limits in
--     the dashboard; add a reverse-proxy limit (e.g. Cloudflare) in front
--     of the site for public launch. Suggested: auth 10/min/IP,
--     reports+suggestions 20/day/user (enforced by trigger below).
-- ============================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------- profiles
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  display_name text not null default '',
  role text not null default 'user' check (role in ('user', 'admin')),
  language text not null default 'en' check (language in ('en', 'hi')),
  currency text not null default 'INR',
  theme text not null default 'system',
  settings jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;

-- Auto-create a profile row when a user signs up (email or Google).
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, display_name)
  values (new.id, coalesce(new.email, ''), coalesce(new.raw_user_meta_data ->> 'full_name', ''))
  on conflict (id) do nothing;
  return new;
end;
$$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ------------------------------------------------------------- card catalog
create table if not exists public.card_catalog (
  id text primary key,
  bank text not null,
  name text not null,
  type text not null check (type in ('Credit', 'Debit')),
  networks text[] not null default '{}',
  tier text not null default '',
  reward_type text not null default '',
  annual_fee numeric,                -- null = not verified; never guess
  placeholder boolean not null default false,  -- generic debit tiers
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ------------------------------------------------------------------- offers
create table if not exists public.offers (
  id text primary key,
  merchant text not null,
  category text not null default 'Other',
  title text not null,
  terms text not null default '',
  issuer text not null,              -- bank / network / platform / UPI app
  scope text not null default 'bank' check (scope in ('card', 'bank', 'network')),
  match_banks text[] not null default '{}',
  match_networks text[] not null default '{}',
  match_card_keywords text[] not null default '{}',
  eligible_cards text not null default '',
  discount_type text not null default 'percent'
    check (discount_type in ('percent', 'flat', 'cashbackPercent', 'cashbackFlat', 'bogo', 'waiverPercent')),
  discount_value numeric not null default 0,
  up_to boolean not null default false,
  min_spend numeric,
  max_benefit numeric,
  promo_code text not null default '',
  timing text not null default '',   -- days/timing restriction if stated
  emi_only boolean not null default false,
  valid_from date,
  valid_till date,
  source_type text not null default 'bank'
    check (source_type in ('bank', 'network', 'merchant', 'platform', 'upi')),
  source_url text not null check (source_url like 'https://%'),
  verified boolean not null default false,
  last_verified date,
  status text not null default 'active' check (status in ('active', 'expired', 'archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint offers_window_sane check (valid_from is null or valid_till is null or valid_from <= valid_till)
);
create index if not exists offers_live_idx on public.offers (status, valid_till);
create index if not exists offers_issuer_idx on public.offers (issuer);

-- --------------------------------------------------------------- user cards
create table if not exists public.user_cards (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  catalog_id text references public.card_catalog (id) on delete set null,
  bank text not null,
  name text not null,
  nickname text not null default '',
  type text not null check (type in ('Credit', 'Debit')),
  network text not null,
  last4 text not null check (last4 ~ '^[0-9]{4}$'),  -- last 4 ONLY, enforced
  expiry text not null check (expiry ~ '^(0[1-9]|1[0-2])/[0-9]{2}$'),
  tier text not null default '',
  reward_type text not null default '',
  base_reward_percent numeric not null default 0,
  points integer not null default 0,
  annual_fee numeric not null default 0,
  fee_waiver_target numeric not null default 0,
  fee_waiver_spent numeric not null default 0,
  credit_limit numeric not null default 0,
  credit_used numeric not null default 0,
  billing_day integer check (billing_day between 1 and 28),
  due_day integer check (due_day between 1 and 28),
  benefits jsonb not null default '[]'::jsonb,
  archived boolean not null default false,
  profile_name text not null default '',
  shared boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists user_cards_user_idx on public.user_cards (user_id);

-- ------------------------------------------------- gift cards and coupons
create table if not exists public.gift_cards (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  brand text not null,
  category text not null default 'Shopping',
  balance numeric not null default 0 check (balance >= 0),
  initial_balance numeric not null default 0 check (initial_balance >= 0),
  code text not null,
  pin text not null default '' check (pin = ''),  -- PIN is local-only, never cloud
  expiry date,
  status text not null default 'active' check (status in ('active', 'partial', 'used', 'expired')),
  notes text not null default '',
  shared boolean not null default false,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.coupons (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  brand text not null,
  category text not null default 'Shopping',
  value numeric not null default 0 check (value >= 0),
  code text not null,
  pin text not null default '' check (pin = ''),  -- PIN is local-only, never cloud
  expiry date,
  status text not null default 'active' check (status in ('active', 'partial', 'used', 'expired')),
  notes text not null default '',
  shared boolean not null default false,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ------------------------------------------------------------ saved offers
create table if not exists public.saved_offers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  offer_id text references public.offers (id) on delete set null,
  -- Snapshot fields so a saved offer survives catalogue edits:
  merchant text not null,
  title text not null,
  category text not null default 'Other',
  discount_type text not null default 'percent',
  discount_value numeric not null default 0,
  min_spend numeric not null default 0,
  max_benefit numeric not null default 0,
  promo_code text not null default '',
  bank text not null default '',
  card_ids uuid[] not null default '{}',
  start_date date,
  expiry date,
  source text not null default 'Manual',
  source_url text not null default '',
  last_verified date,
  emi_only boolean not null default false,
  reusable boolean not null default false,
  favourite boolean not null default false,
  status text not null default 'active' check (status in ('active', 'used', 'expired')),
  notes text not null default '',
  tags text[] not null default '{}',
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ----------------------------------------------------------------- savings
create table if not exists public.savings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  amount numeric not null check (amount >= 0),
  merchant text not null default '',
  category text not null default 'Other',
  card_id uuid references public.user_cards (id) on delete set null,
  offer_id text,
  wallet_id uuid,
  date date not null default current_date,
  note text not null default '',
  created_at timestamptz not null default now()
);

-- ---------------------------------------------- reports and suggestions
create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  offer_id text,
  merchant text not null default '',
  title text not null default '',
  reason text not null,
  note text not null default '',
  status text not null default 'pending' check (status in ('pending', 'actioned', 'dismissed')),
  created_at timestamptz not null default now()
);

create table if not exists public.suggestions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  merchant text not null,
  title text not null,
  bank text not null default '',
  source_url text not null check (source_url like 'https://%'),
  expiry date,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now()
);

-- ------------------------------------------------------------ notifications
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null,
  body text not null default '',
  kind text not null default 'reminder',
  read boolean not null default false,
  created_at timestamptz not null default now()
);

-- Simple anti-spam: max 20 reports+suggestions per user per day.
create or replace function public.enforce_submission_limit()
returns trigger language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  select count(*) into n from (
    select 1 from public.reports where user_id = new.user_id and created_at > now() - interval '1 day'
    union all
    select 1 from public.suggestions where user_id = new.user_id and created_at > now() - interval '1 day'
  ) t;
  if n >= 20 then raise exception 'Daily submission limit reached'; end if;
  return new;
end;
$$;
drop trigger if exists reports_limit on public.reports;
create trigger reports_limit before insert on public.reports
  for each row execute function public.enforce_submission_limit();
drop trigger if exists suggestions_limit on public.suggestions;
create trigger suggestions_limit before insert on public.suggestions
  for each row execute function public.enforce_submission_limit();

-- ============================================================================
-- Row Level Security
-- ============================================================================
alter table public.profiles enable row level security;
alter table public.card_catalog enable row level security;
alter table public.offers enable row level security;
alter table public.user_cards enable row level security;
alter table public.gift_cards enable row level security;
alter table public.coupons enable row level security;
alter table public.saved_offers enable row level security;
alter table public.savings enable row level security;
alter table public.reports enable row level security;
alter table public.suggestions enable row level security;
alter table public.notifications enable row level security;

-- Profiles: own row only (admins can read all for support).
-- AUDIT P0: a single FOR ALL policy let users UPDATE their own role to
-- 'admin'. Split policies + guard trigger below close that hole; role
-- changes require an existing admin (or SQL editor / service role).
drop policy if exists profiles_own on public.profiles;
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles
  for select using (id = auth.uid() or public.is_admin());
drop policy if exists profiles_insert on public.profiles;
create policy profiles_insert on public.profiles
  for insert with check (id = auth.uid() and role = 'user');
drop policy if exists profiles_update on public.profiles;
create policy profiles_update on public.profiles
  for update using (id = auth.uid() or public.is_admin())
  with check (id = auth.uid() or public.is_admin());
drop policy if exists profiles_delete on public.profiles;
create policy profiles_delete on public.profiles
  for delete using (id = auth.uid());

create or replace function public.guard_profile_role()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.role is distinct from old.role
     and auth.uid() is not null and not public.is_admin() then
    raise exception 'Only an admin can change a profile role';
  end if;
  if new.id is distinct from old.id then
    raise exception 'Profile id cannot be changed';
  end if;
  return new;
end;
$$;
drop trigger if exists profiles_guard_role on public.profiles;
create trigger profiles_guard_role before update on public.profiles
  for each row execute function public.guard_profile_role();

-- Public catalogue: anyone may read; only admins write.
drop policy if exists catalog_read on public.card_catalog;
create policy catalog_read on public.card_catalog for select using (true);
drop policy if exists catalog_admin_write on public.card_catalog;
create policy catalog_admin_write on public.card_catalog
  for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists offers_read on public.offers;
-- Only active catalogue rows are public; archived/draft rows are admin-only.
create policy offers_read on public.offers
  for select using (status = 'active' or public.is_admin());
drop policy if exists offers_admin_write on public.offers;
create policy offers_admin_write on public.offers
  for all using (public.is_admin()) with check (public.is_admin());

-- Strict per-user isolation for wallet tables.
do $$
declare t text;
begin
  foreach t in array array['user_cards','gift_cards','coupons','saved_offers','savings','notifications']
  loop
    execute format('drop policy if exists %I_own on public.%I', t, t);
    execute format(
      'create policy %I_own on public.%I for all using (user_id = auth.uid()) with check (user_id = auth.uid())',
      t, t);
  end loop;
end $$;

-- Reports/suggestions: insert + read own; admins read/update all.
drop policy if exists reports_own_insert on public.reports;
create policy reports_own_insert on public.reports
  for insert with check (user_id = auth.uid());
drop policy if exists reports_read on public.reports;
create policy reports_read on public.reports
  for select using (user_id = auth.uid() or public.is_admin());
drop policy if exists reports_admin_update on public.reports;
create policy reports_admin_update on public.reports
  for update using (public.is_admin()) with check (public.is_admin());

drop policy if exists suggestions_own_insert on public.suggestions;
create policy suggestions_own_insert on public.suggestions
  for insert with check (user_id = auth.uid());
drop policy if exists suggestions_read on public.suggestions;
create policy suggestions_read on public.suggestions
  for select using (user_id = auth.uid() or public.is_admin());
drop policy if exists suggestions_admin_update on public.suggestions;
create policy suggestions_admin_update on public.suggestions
  for update using (public.is_admin()) with check (public.is_admin());

-- Seed the verified catalogue from the app export:
--   Admin panel -> Export catalogue JSON, then insert rows into public.offers
--   (or generate INSERTs from src/data/catalogue.ts). Card catalog seed is in
--   src/data/cardCatalog.ts (Krish's starter catalog).
