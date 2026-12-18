# Final Security Review — My Card Offers

Evidence, not claims. Source: `supabase/schema.sql` + all migrations,
client mapping code, and automated checks (`npm run check`).
**No migration was executed against production by the agent.**

## 1. RLS inventory (every policy, all tables)

RLS is enabled on all 11 app tables + 5 research tables. Policies are
permissive (OR-combined) — every row below was checked for a permissive
policy that undermines another.

| Table | Policy | Cmd | USING | WITH CHECK | Risk |
|---|---|---|---|---|---|
| profiles | profiles_select | SELECT | `id=auth.uid() OR is_admin()` | — | Low: admins read all (support) |
| profiles | profiles_insert | INSERT | — | `id=auth.uid() AND role='user'` | ✅ cannot insert as admin |
| profiles | profiles_update | UPDATE | `id=auth.uid() OR is_admin()` | same | ✅ role change blocked by trigger (below) |
| profiles | profiles_delete | DELETE | `id=auth.uid()` | — | Low: self-delete, reinsert only as user |
| card_catalog | catalog_read | SELECT | `true` | — | Intentional: public pick-list, no user data |
| card_catalog | catalog_admin_write | ALL | `is_admin()` | `is_admin()` | ✅ |
| offers | offers_read | SELECT | `(status='active' AND verified) OR is_admin()` | — | ✅ fixed this review (was active-only; unverified active rows were public) |
| offers | offers_admin_write | ALL | `is_admin()` | `is_admin()` | ✅ |
| user_cards | user_cards_own | ALL | `user_id=auth.uid()` | `user_id=auth.uid()` | ✅ last4 CHECK in schema |
| gift_cards | gift_cards_own | ALL | own | own | ⚠️ code plaintext until vault hardening; PIN CHECK `pin=''` |
| coupons | coupons_own | ALL | own | own | ⚠️ same as gift_cards |
| saved_offers | saved_offers_own | ALL | own | own | Low: promo codes are public merchant codes |
| savings | savings_own | ALL | own | own | ✅ |
| notifications | notifications_own | ALL | own | own | ✅ |
| reports | reports_own_insert | INSERT | — | `user_id=auth.uid()` | ✅ + 20/day trigger |
| reports | reports_read | SELECT | own OR admin | — | ✅ |
| reports | reports_admin_update | UPDATE | `is_admin()` | `is_admin()` | ✅ owner-immutable trigger |
| suggestions | suggestions_own_insert | INSERT | — | own | ✅ + 20/day trigger |
| suggestions | suggestions_read | SELECT | own OR admin | — | ✅ |
| suggestions | suggestions_admin_update | UPDATE | `is_admin()` | `is_admin()` | ✅ owner-immutable trigger |
| research_sources/jobs, offer_candidates, offer_history, research_runs | *_admin | ALL | `is_admin()` | `is_admin()` | ✅ no public read; candidates cannot leak |

Findings fixed this review: (a) `offers_read` now requires `verified`;
(b) all SECURITY DEFINER functions now `set search_path = ''` with fully
qualified references (was `= public`). No `FOR ALL ... using(true)`
leftovers; the only `using(true)` is the intentional public card catalog.
Wallet `FOR ALL` policies are owner-scoped with WITH CHECK — not a bypass.

## 2. `is_admin()` + `guard_profile_role()` adversarial review

- **Self-promote (UPDATE own role):** blocked — trigger raises unless
  caller is already admin or `auth.uid()` is null (SQL editor/service role).
- **Promote another user:** non-admin cannot even see/update their row
  (USING), and the trigger blocks role change regardless.
- **Insert as admin:** blocked by `profiles_insert` WITH CHECK role='user'.
- **Delete + reinsert:** delete own allowed; reinsert forced role='user'.
- **Upsert (INSERT … ON CONFLICT UPDATE):** insert path checks role='user';
  conflict-update path fires the guard trigger. No bypass.
- **Modify other's profile:** USING restricts to own-or-admin.
- **Change profile id:** trigger raises.
- **search_path hijack:** functions are SECURITY DEFINER with
  `search_path=''` and qualified names (`public.profiles`, `auth.uid()`),
  so temp-schema shadowing cannot redirect them.
- **Recursion:** `is_admin()` is SECURITY DEFINER (owner bypasses RLS),
  so policies calling it on `profiles` do not recurse.
- **Legit admin ops:** existing admins keep role (trigger only fires on
  change); admin can promote/demote others, read all profiles, write
  catalogue/offers/research tables.
- Residual: service-role key = full bypass by design. It must exist only
  in Supabase secrets/Edge Functions, never in frontend/repo (scanned).

Executable proof: `supabase/tests/rls_tests.sql` (transactional, rolls
back; owner runs in SQL Editor). Static assertions in `scripts/check.mjs`.

## 3. Migration data-modifying statements (complete enumeration)

| File | Statement | Data effect |
|---|---|---|
| gift-pin | `update gift_cards/coupons set pin=null where pin<>''` | ⚠️ destroys cloud PIN values |
| audit-hardening | `update gift_cards/coupons set pin='' where pin<>''` | ⚠️ same, supersedes above |
| gift-vault (optional block, commented) | `update ... set code=''` | ⚠️ destroys legacy cloud plaintext codes — only after encrypt/re-sync |
| research | none (creates only) | — |
| seed.sql | upserts catalogue/offers | catalogue data only |

**PIN clearing spotlight:** this is the single irreversible data change.
Device-local PINs are untouched; a PIN that existed only in the cloud is
gone without a backup. Pre-checks, backup, execution order, verification
and rollback limits: `docs/MIGRATION_REVIEW.md`. Run order:
schema → gift-pin → audit-hardening → research → gift-vault.

## 4. Encryption architecture (gift/coupon codes)

- **Algorithm:** AES-256-GCM, fresh 12-byte random IV per record,
  AAD = user id (ciphertext cannot be replayed under another account).
- **Key management:** `GIFT_VAULT_KEY` (base64, 32 bytes) in Supabase
  secrets, used only inside the `gift-vault` Edge Function. Frontend
  never sees the key. KMS option: wrap the data key with a cloud KMS
  (AWS/GCP) and unwrap in the function — documented upgrade path, not
  required for launch. **Rotation:** deploy new key as
  `GIFT_VAULT_KEY_V2`, decrypt-with-old/encrypt-with-new per record on
  next sync, then retire V1. (Version prefix column is future work.)
- **Decrypt path / cross-device:** sign in → pull rows → client calls
  gift-vault `decrypt` with the user JWT → code restored on new device.
  Function unreachable ⇒ code stays blank/local; local copy is preserved
  by merge logic and never blanked by a pull.
- **Backup/recovery:** ⚠️ **key loss = synced codes unrecoverable.**
  Store the key in a password manager before first use. User export
  (backup JSON) contains codes in plaintext by design — warn users to
  treat exports like the cards themselves.
- **Existing plaintext migration (staged):** (1) current client stops
  sending plaintext immediately; (2) deploy vault + migration columns;
  (3) clients re-sync: code → ciphertext, plaintext column blanked by
  mapping; (4) owner runs optional hardening (blank legacy + CHECK).
  Encrypt-then-blank, never blank-then-encrypt.
- **PIN rationale:** PINs are short, high-value, and needed only at
  checkout on the owner's device. Any server copy — even encrypted —
  adds breach value with no cross-device need that outweighs it.
  Local-only, always; the vault function rejects PIN fields outright.

Implementation status: client mapping + vault function + migration are
in the repo and unit-tested (round-trip, AAD, no-plaintext payload).
**Not deployed** — until owner deploys, codes are local-only.

## 5. CSP — report-only first

`netlify.toml` ships `Content-Security-Policy-Report-Only` (enforcing
meta tag removed — meta CSP cannot be report-only). Directives cover:
`script-src 'self'`; `style-src 'self' 'unsafe-inline'
fonts.googleapis.com` (Tailwind/inline styles + Google Fonts CSS —
unsafe-inline is a documented necessity, styles only, never scripts);
`font-src 'self' data: fonts.gstatic.com`; `img-src 'self' data: blob:
https:` (admin licensed logo URLs); `connect-src 'self'
https://*.supabase.co wss://*.supabase.co` (Auth/API/Realtime);
`worker-src 'self' blob:` (PWA); `object-src 'none'`;
`frame-ancestors 'none'`; `base-uri/form-action 'self'`.
**Next step (owner):** deploy, watch console/Netlify logs for violations,
then rename the header to `Content-Security-Policy` to enforce.

## 6. Research demo evidence

Initial cycle 2026-12-19 (full log: `docs/RESEARCH_LOG.md`):
discovered 18 → verified on official pages 13 → **inserted 6** into the
bundled catalogue (code + seed.sql; catalogue 30 → 36) → 7 verified but
held in queue (slab schema) → 5 rejected/incomplete. Discovered ≠
verified ≠ inserted, and the log keeps them separate.
**Supabase insertion did not happen**: no legitimate write credentials
are available to the agent; insertion requires the owner-run research
migration + admin/service credentials. Nothing unverified was published.

## 7. Browser / responsive testing

No headless browser binary exists in this environment (checked
chromium/chrome/firefox — none), so **real Safari/device testing was not
possible here** and is not claimed. Static evidence instead: viewport
meta with `viewport-fit=cover`, `overflow-x: clip` guard, `-webkit-`
backdrop prefixes, `@supports` fallbacks for `dvh`/`color-mix`/`:has`,
safe-area padding — asserted in check.mjs. Owner should smoke-test
iPhone Safari + Android Chrome after deploy (intro, sidebar→bottom nav,
offer cards, finder, checkout barcode).

## 8. App.tsx refactor

Plan only: `docs/APP_REFACTOR_PLAN.md` (incremental extraction order,
risk controls). No big refactor attempted in this phase.

## 9. Production-ready verdict

**NOT YET.** The code is hardened and tested (517 checks), but production
readiness requires owner actions that have not happened:
1. Backup + run migrations (PIN blanking is irreversible).
2. Deploy gift-vault + offer-research Edge Functions + secrets; verify
   a `research_runs` row before claiming autonomy.
3. CSP: review report-only violations, then enforce.
4. Supabase Auth redirect URLs + first admin + seed.
5. Real-device Safari/Android smoke test.
6. January 2027 offers refresh (most of the catalogue expires 31 Dec 2026).

Until 1–4 are done: gift codes are local-only (safe, less convenient),
research runs via Muse scheduled jobs (not Supabase), and CSP is
observing, not enforcing. That is the honest state.
