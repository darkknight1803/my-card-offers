# My Card Offers — Master Audit Report (2026-12-19)

Auditor role: principal engineer / security / QA. Method: full source inspection
(package.json, App.tsx 7,088 lines, all components/libs/services, catalogue,
finder, gift/coupons, EMI, rewards, analytics, notifications, Supabase
schema/RLS/auth, PWA, CI, Netlify) + live-verification findings. Bugs below
were reproduced or identified in source — none invented. Priority order per
owner: security/maths → offer cards → brand system → finder → rewards → EMI →
mobile → gift marketplace → dashboard → animations.

Status key: **Fixed** / **Partially fixed** / **Not fixed** /
**Requires external access** / **Requires user approval**.

---

## Critical

### AUD-01 — Supabase privilege escalation: any user could make themselves admin
- **Feature:** Supabase RLS (`supabase/schema.sql`, profiles)
- **Current:** `profiles_own FOR ALL USING (id=auth.uid() OR is_admin()) WITH CHECK (id=auth.uid())`
  — a signed-in user could `UPDATE profiles SET role='admin'` on their own row.
- **Expected:** role changes only by an existing admin / owner.
- **Root cause:** single FOR ALL policy; WITH CHECK never constrained `role`.
- **Correction:** split select/insert/update/delete policies (insert forces
  `role='user'`) + `guard_profile_role()` trigger rejecting role/id changes
  by non-admins. Applied to `schema.sql` and
  `supabase/migration-2026-12-audit-hardening.sql` (idempotent, safe).
- **Test:** check.mjs asserts guard present + old policy gone. Live DB test
  needs the migration run in Supabase SQL Editor.
- **Status:** Fixed in code; **Requires external access** to run migration
  on the live project (owner SQL Editor, 1 minute).

### AUD-02 — Credit-card offers claimed for debit cards
- **Feature:** offer eligibility (`catalogueMatchesCard`, finder, matches-only)
- **Current:** bank-name matching only; an HDFC/SBI/Canara *credit* offer
  matched a same-bank *debit* card and was ranked as savings. Existing
  tests even encoded this as correct.
- **Expected:** eligibility only when bank + network + card type + card-name
  keywords all establish it.
- **Root cause:** no card-type dimension in matching.
- **Correction:** `offerCardTypes()` derives Credit/Debit restriction from
  verified `eligibleCards` wording; matching enforces it when the user's
  card type is known.
- **Test:** regression checks (SBI/Canara debit excluded, credit included).
- **Status:** Fixed.

### AUD-03 — Local PIN/password hashes were fast SHA-256
- **Feature:** app-lock PIN, local account passwords, admin password
- **Current:** single salted SHA-256 — a 4-digit PIN hash is brute-forced
  instantly if leaked.
- **Correction:** PBKDF2-HMAC-SHA256, 210,000 iterations, 16-byte salt.
  Legacy sha256/base64 hashes still verify once and are re-hashed on unlock.
- **Status:** Fixed.

### AUD-04 — Coupon stacking assumed by default in Best Card Finder
- **Feature:** finder maths
- **Current:** best wallet coupon auto-stacked onto card options, inflating
  "guaranteed" savings without any evidence terms allow combining.
- **Correction:** stacking OFF by default in engine + UI opt-in checkbox
  ("only if terms allow"). Standalone coupon option always listed.
- **Status:** Fixed.

## High

### AUD-05 — EMI-only discount counted as guaranteed saving
- Interest/fees were not in the figure, yet it was labelled guaranteed.
- **Fix:** EMI-only and surcharge-waiver values are now **conditional** with
  explicit reasons; timing restrictions shown. **Status:** Fixed.

### AUD-06 — Day/date-window offer restrictions ignored
- "Every Sunday", "Book Fri–Sun", "1st–25th monthly" offers counted any day.
- **Fix:** `offerTimingAllows()` enforces known patterns in the finder.
- **Status:** Fixed (unknown timing wording still shown in terms, not enforced).

### AUD-07 — Substring merchant matching false positives
- `textMatch` substring: "Max" matched "Maximum", etc. — wrong eligibility.
- **Fix:** token-boundary matching. **Status:** Fixed + regression test.

### AUD-08 — Sync silently dropped user data (data loss on second device)
- Gift purchase price/platform/date, usage history, coupon terms, card
  reward rate, points expiry, UPI-linked, favourite/inactive were not in
  Supabase mapping and vanished after pull.
- **Fix:** extras preserved (card `_app` jsonb; wallet notes-extras), PIN
  still never syncs. Round-trip tests added. **Status:** Fixed.

### AUD-09 — Archived/unverified catalogue rows world-readable via API
- `offers_read USING (true)`. **Fix:** active-only public, admin sees all
  (schema + migration). **Status:** Fixed in code; migration run required.

### AUD-10 — Gift/coupon PIN column accepted plaintext in cloud
- App already stripped PINs, but DB accepted them. **Fix:** `CHECK (pin='')`
  constraints + migration nulls legacy values. Code (gift code itself) still
  syncs in plaintext under RLS — RLS is isolation, not encryption.
- **Status:** Partially fixed. True encryption needs a user-key design
  decision (**Requires user approval**): encrypt-on-device breaks
  cross-device reveal unless key sync is designed.

### AUD-11 — Reward calculator mixed manual estimates into totals
- Defaults (10,000 pts × ₹0.25) presented as "Your points are worth";
  cards without a saved rate silently used the manual rate in the total.
- **Fix:** manual section labelled estimate, defaults zeroed, per-card
  value only at known rate (manual shown separately as estimate), total =
  known-rate cards only. **Status:** Fixed.

### AUD-12 — EMI calculator gaps
- No flat-rate mode, no GST-on-interest, no foreclosure, no principal row,
  no-cost interest shown as a charge. **Fix:** all added with independently
  computed worked examples (reducing ₹50k/14%/12m = ₹4,489/mo, ₹3,872
  interest; flat ₹12k/12%/12m = ₹1,120/mo, ₹1,440). Bank-rule differences
  labelled as user-entered assumptions. **Status:** Fixed.

### AUD-13 — Duplicate vouchers double-counted money
- Same brand+code could be added/imported repeatedly.
- **Fix:** wallet form rejects duplicates; backup import rejects duplicate
  brand+code. **Status:** Fixed.

### AUD-14 — Backup import could install admin/app-lock hashes
- Imported settings were stored verbatim. **Fix:** adminHash stripped,
  app-lock hash blanked, size/record caps, prototype-pollution keys removed,
  extra card-number field names stripped. **Status:** Fixed.

### AUD-15 — Offer filters incomplete
- Discover lacked merchant/network/channel/verification/expiry filters.
- **Fix:** pure `filterCatalogueOffers` (AND-combined, unit-tested) + UI.
- **Status:** Fixed.

## Medium

### AUD-16 — Scroll position preserved when switching views (live finding)
- **Fix:** scroll-to-top on tab change. **Status:** Fixed.

### AUD-17 — Best Deals merchant headings truncated ("Reli…", "Vijay Sa…")
- Wide wordmark tile + `truncate` heading. **Fix:** smaller tile, heading
  wraps (`break-words`, `min-w-0`). **Status:** Fixed.

### AUD-18 — Generic merchant "Fuel stations" showed "FS" initials tile
- **Fix:** labelled generic-category tile (⛽ Fuel / All merchants).
- **Status:** Fixed.

### AUD-19 — Local "admin" is device-only password, any user can set it
- `isAdmin = cloudRole==='admin' || !!settings.adminHash`. Impact is local
  only: catalogue publishing still requires cloud admin role + RLS. But the
  UI implies authority it doesn't have. **Status:** Partially fixed —
  documented here; recommend labelling "Device admin (local)" in UI.
  **Requires user approval** for UX wording change? No — safe to do next pass.

### AUD-20 — Reminder duplication
- Duplicate records produced duplicate reminders. **Fix:** dedupe by id in
  `buildReminders`. Expiry timeline already monthly-grouped with countdown
  chips. **Status:** Fixed.

### AUD-21 — Performance: manualChunks defeated lazy loading
- Naming charts/codes/supabase chunks forced ~424 kB gzip JS into
  modulepreload on first paint. **Fix:** only react/icons named; initial
  JS now ~307 kB gzip (−28%), Charts (118 kB gzip) + Landing load lazily.
- Remaining: App.tsx monolith (7,088 lines) → index chunk 1,039 kB
  (285 kB gzip). Route-level splitting of screens is the next step.
- **Status:** Partially fixed (measured before/after above).

### AUD-22 — `offerBenefit` accepted >100% rates / negative values
- **Fix:** corrupt rates refused, values clamped. **Status:** Fixed.

## Low / observations (verified OK or minor)

- No `dangerouslySetInnerHTML`, no eval, no service-role key anywhere,
  `.env` gitignored, only `VITE_` public keys used. **OK.**
- Netlify headers (nosniff, frame deny, referrer, permissions) present;
  no CSP — adding one needs testing against Supabase/Netlify domains.
  **Not fixed** (recommend report-only CSP first).
- SW: network-first navigation, cache-first hashed assets; cache name is
  manual (`v3`) — stale non-hashed assets possible after deploy. **Low.**
- CI runs check+build; no ESLint configured, no browser/E2E tests.
  **Not fixed** (tooling decision).
- GyFTR: no official API/partner access — app correctly does not claim
  checkout; marketplace strip is tap-to-add only. **Requires external
  access** (GyFTR partner approval) for real integration.
- Screenshots: no headless browser in this environment; labelled static
  previews exist instead. **Requires external access** (real device QA).
- Auth/DB-permission/mobile-device tests cannot run here (no live Supabase
  credentials, no devices). Logic/RLS reviewed in source + unit checks.
- `pointsValue` has no sanity cap on user-entered rate (user's own data).
- Savings `amount` has no DB upper bound; reports/suggestions rate-limited
  by trigger (20/day). Acceptable.

## Test results (actually run)

- `npm run check` — **427 checks PASS** (19 new audit regressions)
- `npx tsc --noEmit` — PASS
- `npm run build` — PASS (chunk-size warning remains, see AUD-21)
- Secret scan — clean (only warning text in docs)
- ESLint — not configured in repo (not run, not claimed)
- Live/device/DB tests — not runnable here (see above)

## Files changed

`src/data/catalogue.ts`, `src/lib/logic.ts`, `src/lib/finder.ts`,
`src/lib/offerFilters.ts` (new), `src/services/supabaseMapping.ts`,
`src/services/api.ts`, `src/App.tsx`, `src/components/Brand.tsx`,
`src/index.css`, `vite.config.ts`, `scripts/check.mjs`,
`supabase/schema.sql`, `supabase/migration-2026-12-audit-hardening.sql`
(new), `docs/AUDIT_REPORT.md` (this file). No data deleted, no destructive
migration, RLS strengthened only.
