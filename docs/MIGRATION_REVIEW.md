# Migration Review — production readiness

Evidence-based review of every SQL migration in `supabase/`. **No migration
has been run by the agent against the live database** — owner runs them in
the Supabase SQL Editor. Nothing here is destructive except where flagged.

## 1. `migration-2026-12-audit-hardening.sql`

| Statement | Effect | Destructive? |
|---|---|---|
| Drop/recreate `profiles_*` policies | Split select/insert/update/delete; insert forces `role='user'` | No data change |
| `guard_profile_role()` trigger | Only existing admin, service role, or SQL editor (`auth.uid()` null) can change `profiles.role`; profile id immutable | No |
| `offers_read` → active-only | Archived/unverified catalogue rows no longer world-readable; admins see all | No (visibility only) |
| `update gift_cards/coupons set pin='' where pin<>''` | **Blanks cloud PIN values** | ⚠️ **Yes — the only data change.** Device-local PINs untouched; a PIN existing only in cloud must be re-entered. No undo without backup. |
| `CHECK (pin='')` constraints | DB enforces PIN never stored again | No |
| `guard_owner_immutable()` on reports/suggestions | Admin updates cannot reassign `user_id` | No |

**Existing admin preservation:** the trigger only fires on role *change*.
Existing admins keep `role='admin'`; an admin (or SQL editor/service role)
can still promote others. A non-admin cannot self-promote — that was the
P0 privilege-escalation hole (`profiles_own FOR ALL`).

**RLS correctness:** profiles select own-or-admin; insert own + role user;
update own-or-admin with role guard; delete own. Offers public read =
`status='active'` only; admin write unchanged. Wallet tables keep
`user_id = auth.uid()` isolation from `schema.sql`.

**Rollback (policies/trigger only — blanked PINs cannot be restored
without a backup):**

```sql
drop trigger if exists profiles_guard_role on public.profiles;
drop trigger if exists reports_guard_owner on public.reports;
drop trigger if exists suggestions_guard_owner on public.suggestions;
drop function if exists public.guard_profile_role();
drop function if exists public.guard_owner_immutable();
alter table public.gift_cards drop constraint if exists gift_cards_pin_empty;
alter table public.coupons drop constraint if exists coupons_pin_empty;
-- Recreate prior policies from schema.sql history if truly needed.
-- ⚠️ Do NOT restore the old profiles_own FOR ALL policy: it reopens
-- self-promotion to admin.
```

## 2. `migration-2026-12-gift-pin.sql`

Drops NOT NULL on `pin`, **nulls all cloud PIN values** (⚠️ destructive to
cloud PINs only, same caveat as above), adds deprecation comments.
Idempotent. Run order note: audit-hardening sets `pin=''` + CHECK; this
file sets NULL — run gift-pin **first**, then audit-hardening, or just run
audit-hardening (it supersedes the blanking; CHECK `pin=''` then applies).
Running gift-pin after audit-hardening would violate the CHECK — the
`update ... set pin=null` would fail. **Recommended order:
schema.sql → gift-pin → audit-hardening → research → gift-vault.**

## 3. `migration-2026-12-research.sql`

Additive only: 5 new tables (`research_sources`, `research_jobs`,
`offer_candidates`, `offer_history`, `research_runs`), indexes, unique
live dedupe index, verified-evidence CHECK. RLS admin-only on all five;
**no public read of candidates**. Nothing existing altered. Rollback:
`drop table` the five tables (loses research queue/history only).

## 4. `migration-2026-12-gift-vault.sql`

Additive: `code_ciphertext`/`code_iv` columns + pair CHECK + comments.
Optional hardening block (commented out) blanks legacy plaintext codes
and enforces `CHECK (code='')` — ⚠️ destructive to legacy cloud plaintext
codes; run only after gift-vault deploy + client re-sync. Losing
`GIFT_VAULT_KEY` makes synced ciphertext unrecoverable — back the key up
in a password manager before first use.

## Safe-apply instructions (owner)

0. **Pre-checks** (record the numbers before touching anything):

```sql
select count(*) as gift_pin_rows from public.gift_cards where pin is not null and pin <> '';
select count(*) as coupon_pin_rows from public.coupons where pin is not null and pin <> '';
select id, email, role from public.profiles where role = 'admin';
select polrelid::regclass as table_name, polname, polcmd from pg_policy
 where polrelid in (select oid from pg_class where relnamespace = 'public'::regnamespace)
 order by 1, 2;  -- policy snapshot
```

1. **Backup first**: Supabase dashboard → Database → Backups (confirm a
   recent backup exists), or `pg_dump` with the connection string from
   Project Settings → Database. Verify the backup file is non-empty.
2. SQL Editor → run migrations in the order above, one file at a time.
3. Verification queries + expected results:

```sql
-- PINs gone (expect 0 / 0)
select count(*) from public.gift_cards where pin is not null and pin <> '';
select count(*) from public.coupons    where pin is not null and pin <> '';
-- Role guard present (expect 1 row)
select tgname from pg_trigger where tgname = 'profiles_guard_role';
-- Research tables exist (expect 5)
select count(*) from information_schema.tables
 where table_schema='public' and table_name in
 ('research_sources','research_jobs','offer_candidates','offer_history','research_runs');
-- Candidates not publicly readable (expect only admin policy)
select polname from pg_policy where polrelid = 'public.offer_candidates'::regclass;
-- Existing admins preserved (expect your admin row)
select email, role from public.profiles where role = 'admin';
-- Self-promotion blocked: sign in as a normal user via the app/API and
-- attempt update profiles set role='admin' — expect an exception.
```

4. Deploy Edge Functions + secrets (see `docs/RESEARCH_ENGINE.md`),
   then confirm a `research_runs` row appears before claiming autonomy.

## Remaining database risks

- Gift **codes** synced before this build may exist as cloud plaintext
  until gift-vault hardening runs; current client never sends plaintext.
- Saved-offer `promo_code` (merchant promo codes, generally public) still
  syncs in plaintext by design; personal coupon codes belong in the
  wallet (encrypted/local-only path), not saved offers.
- CSP ships report-only first (see netlify.toml + docs/SECURITY_REVIEW.md);
  enforcement is the documented next step after report review.
