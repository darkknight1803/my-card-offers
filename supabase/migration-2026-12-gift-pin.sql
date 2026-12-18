-- ============================================================================
-- Migration 2026-12: gift-card / coupon PINs become local-only
-- ----------------------------------------------------------------------------
-- WHY: gift_cards.pin / coupons.pin stored PINs in plaintext. Row Level
-- Security isolates rows per user but does NOT encrypt values, so anyone
-- with database access (dashboard, backup, leaked service key) could read
-- every user's gift-card PINs. The app now never syncs PINs
-- (src/services/supabaseMapping.ts always pushes pin: "" and ignores any
-- PIN on pull, marking records pinLocalOnly). This migration removes the
-- values already stored in the cloud.
--
-- WARNING — DESTRUCTIVE TO CLOUD PIN VALUES (owner approved):
--   Running this permanently deletes PINs stored in Supabase. PINs kept on
--   a user's own device (local storage) are untouched. A PIN that existed
--   ONLY in the cloud will need to be re-entered from the physical /
--   digital gift card. There is no undo; take a backup first if unsure.
--
-- HOW TO RUN: Supabase dashboard -> SQL Editor -> paste -> Run.
-- Safe to re-run (idempotent). No tables/columns are dropped; the pin
-- column stays (nullable) for backward compatibility with older clients,
-- which will simply write '' from now on.
-- ============================================================================

begin;

-- pin was created NOT NULL DEFAULT ''; allow NULL so "no PIN stored" is
-- explicit rather than an empty string.
alter table public.gift_cards alter column pin drop not null;
alter table public.coupons    alter column pin drop not null;

-- Null out every plaintext PIN already in the cloud.
update public.gift_cards set pin = null where pin is not null and pin <> '';
update public.coupons    set pin = null where pin is not null and pin <> '';

comment on column public.gift_cards.pin is
  'Deprecated: gift-card PINs are local-only and must never be stored in the cloud. App always writes empty/null.';
comment on column public.coupons.pin is
  'Deprecated: coupon PINs are local-only and must never be stored in the cloud. App always writes empty/null.';

commit;

-- Verify (should return 0 rows):
--   select count(*) from public.gift_cards where pin is not null and pin <> '';
--   select count(*) from public.coupons    where pin is not null and pin <> '';
