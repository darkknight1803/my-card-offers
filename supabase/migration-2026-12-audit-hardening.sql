-- ============================================================================
-- Audit hardening migration (2026-12) — SAFE, additive, idempotent.
-- Run in Supabase SQL Editor AFTER schema.sql (and after
-- migration-2026-12-gift-pin.sql). Fixes, in priority order:
--
-- P0-1 PRIVILEGE ESCALATION: the old profiles_own policy
--      (for all using (id=auth.uid() or is_admin()) with check (id=auth.uid()))
--      let any signed-in user UPDATE their own role to 'admin'.
--      Fixed with split policies + a trigger that only an existing admin
--      (or the service role / SQL editor, where auth.uid() is null) can
--      change profiles.role.
-- P0-2 Offers: archived/unverified catalogue rows were world-readable via
--      the API (offers_read using(true)). Now only active rows are public;
--      admins see all.
-- P0-3 Gift/coupon PIN columns must stay empty in the cloud (PIN is
--      local-only in the app). CHECK constraints enforce it at the DB.
-- P1   Admin update of reports/suggestions cannot reassign user_id.
-- ============================================================================

-- ---- P0-1: profiles policies + role-change guard ---------------------------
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
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.role is distinct from old.role then
    -- auth.uid() is null in the SQL editor / service role: owner action.
    if auth.uid() is not null and not public.is_admin() then
      raise exception 'Only an admin can change a profile role';
    end if;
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

-- ---- P0-2: public offers = active only ------------------------------------
drop policy if exists offers_read on public.offers;
create policy offers_read on public.offers
  for select using ((status = 'active' and verified) or public.is_admin());

-- ---- P0-3: PIN columns stay empty in the cloud -----------------------------
update public.gift_cards set pin = '' where pin <> '';
update public.coupons set pin = '' where pin <> '';
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'gift_cards_pin_empty') then
    alter table public.gift_cards add constraint gift_cards_pin_empty check (pin = '');
  end if;
  if not exists (select 1 from pg_constraint where conname = 'coupons_pin_empty') then
    alter table public.coupons add constraint coupons_pin_empty check (pin = '');
  end if;
end $$;

-- ---- P1: reports/suggestions ownership cannot be reassigned ----------------
create or replace function public.guard_owner_immutable()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.user_id is distinct from old.user_id then
    raise exception 'user_id cannot be changed';
  end if;
  return new;
end;
$$;
drop trigger if exists reports_guard_owner on public.reports;
create trigger reports_guard_owner before update on public.reports
  for each row execute function public.guard_owner_immutable();
drop trigger if exists suggestions_guard_owner on public.suggestions;
create trigger suggestions_guard_owner before update on public.suggestions
  for each row execute function public.guard_owner_immutable();

-- Verify (expect: policies listed, no pin rows):
-- select polname from pg_policy where polrelid = 'public.profiles'::regclass;
-- select count(*) from public.gift_cards where pin <> '';
