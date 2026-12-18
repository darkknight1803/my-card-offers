-- ============================================================================
-- Gift vault: encrypted gift-card / coupon codes (safe, idempotent)
-- ----------------------------------------------------------------------------
-- Adds ciphertext columns. The app (current build) NEVER syncs plaintext
-- codes: it either syncs AES-GCM ciphertext from the gift-vault Edge
-- Function or keeps the code local-only. PINs remain local-only always.
--
-- ACTIVATION SEQUENCE (owner):
--   1. Back up (Supabase dashboard backup or pg_dump).
--   2. Run this migration.
--   3. Deploy the function + set the key:
--        supabase functions deploy gift-vault
--        supabase secrets set GIFT_VAULT_KEY=$(openssl rand -base64 32)
--      ⚠️ Losing GIFT_VAULT_KEY makes synced codes unrecoverable.
--        Store it in a password manager. Rotating it requires re-encrypting.
--   4. After clients have re-synced (codes now ciphertext or local-only),
--      run the OPTIONAL hardening block at the bottom to blank legacy
--      plaintext and enforce CHECK (code = ''). That block is destructive
--      to legacy cloud plaintext codes — device copies are untouched.
-- ============================================================================

alter table public.gift_cards add column if not exists code_ciphertext text;
alter table public.gift_cards add column if not exists code_iv text;
alter table public.coupons    add column if not exists code_ciphertext text;
alter table public.coupons    add column if not exists code_iv text;

comment on column public.gift_cards.code_ciphertext is
  'AES-256-GCM ciphertext of the gift code (gift-vault Edge Function). Plaintext code column must stay empty.';
comment on column public.coupons.code_ciphertext is
  'AES-256-GCM ciphertext of the coupon code (gift-vault Edge Function). Plaintext code column must stay empty.';

-- Ciphertext and IV travel together or not at all.
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'gift_cards_code_cipher_pair') then
    alter table public.gift_cards add constraint gift_cards_code_cipher_pair
      check ((code_ciphertext is null) = (code_iv is null));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'coupons_code_cipher_pair') then
    alter table public.coupons add constraint coupons_code_cipher_pair
      check ((code_ciphertext is null) = (code_iv is null));
  end if;
end $$;

-- ============================================================================
-- OPTIONAL HARDENING — run only after step 3 + client re-sync.
-- Permanently blanks legacy plaintext codes in the cloud and enforces
-- code = '' forever. Device-local copies are untouched; a code that
-- existed ONLY as cloud plaintext will need re-entry from the card.
-- ============================================================================
-- update public.gift_cards set code = '' where code <> '';
-- update public.coupons    set code = '' where code <> '';
-- alter table public.gift_cards add constraint gift_cards_code_empty check (code = '');
-- alter table public.coupons    add constraint coupons_code_empty check (code = '');
