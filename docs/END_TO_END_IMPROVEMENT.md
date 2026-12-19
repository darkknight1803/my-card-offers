# End-to-end improvement pass (2026-12-19)

Architecture/design preserved (React + TS + Supabase + Tailwind + PWA,
local-first, black-and-white premium). No production DB touched; migrations
remain owner-approved execution only.

## 1. Route-level code splitting (AUD-21)
Extracted lazy route chunks from the App.tsx monolith (7,848 → ~4,360 lines):
`Cards`, `Offers`, `Wallet`, `Analytics`, `Profile` (+Help), `Tools`
(Finder/EMI/points), `Admin` (+research pipeline). Tab content wrapped in
`LazyBoundary` + `Suspense` skeleton so a stale-deploy chunk failure shows
retry, not a blank page.

Measured production build (vite, gzip):
- Before: index 840.30 kB / **239.83 kB gzip**
- After: index 648.53 kB / **191.43 kB gzip** (−23% / −20%)
- New lazy chunks: Admin 17.46, Tools 11.06, Profile 9.45, Cards 7.13,
  Offers 5.79, Analytics 4.14, Wallet 2.26 kB gzip.
- Initial preload remains index + react + icons + CSS only.
Remaining index weight: Dashboard/home, card catalog + designs + brand
registry, i18n strings, shell/forms. Charts (117.67 kB gzip) and catalogue
data (49.88) were already lazy.

## 2. Google Fonts failure
Removed render-blocking CSS `@import` (FOIT when fonts.googleapis.com is
slow/blocked/offline). Fonts now load non-blocking from `index.html`
(preconnect + preload + `media=print` swap + `display=swap`, noscript
fallback); system stacks (`Manrope, system-ui…` / `Fraunces, Georgia…`)
render immediately. Service worker (cache v4) stale-while-revalidates
fonts.googleapis.com/gstatic for repeat/offline visits.

## 3. Best Card Finder
- Channel unstated on source + channel-specific purchase ⇒ conditional,
  never guaranteed, with reason.
- Wallet coupon/gift/voucher and saved-promo channel restrictions honoured.
- Stacked-coupon minimum spend checked against amount after instant
  discount (was gross — could claim an invalid stack).
- Optional EMI months/rate inputs: EMI interest/fees/GST netted from
  netSavings via `emiCost.totalCharges` (no-cost EMI charges 0 interest);
  without terms, EMI value stays conditional as before.
- Guaranteed figure displayed net of fees + GST.
Existing verified behaviour kept: fees/GST, rewards (entered rates only),
coupon stacking off by default, gift balance not a saving, unverified =
conditional, EMI/UPI/debit incompatibility, caps/min-spend, timing.

## 4. Supabase hardening (static only — owner executes)
`npm run verify:supabase` (`scripts/verify-supabase-static.mjs`): 25 tables
all RLS-enabled, only `catalog_read` uses `using(true)`, profile role guard
+ insert forces `role='user'`, offers public = active+verified, PIN CHECK,
security-definer `search_path` pinned. `supabase/tests/rls_tests.sql`
extended (personal-offers isolation, community self-approve) — transactional
rollback, owner runs in SQL Editor after approving migrations.
Second-device sync: mapping strips PIN/admin/app-lock hashes, extras
round-trip (existing tests); live two-device test still needs owner account.

## 5. Honest placeholders
Device admin labelled "Device admin (local)" (AUD-19); email/SMS/weekly
digest "setting only — needs backend"; Credit Score/Forex/Dispute
"Coming soon — honestly"; generic debit tiers labelled placeholders;
vision/URL extraction requires Edge Function + AI key (labelled in UI).

## 6. Browser automation
Playwright/Puppeteer/Chromium are **not available in this environment**
(no binaries, no ms-playwright cache) — not claimed. `npm run test:e2e`
runs the deterministic QA suite (466 checks) exercising registration-adjacent
local auth validation, cards, offers, finder, AI import, wallet, profile
logic + wiring assertions. Live desktop/mobile browser regression must be
run by the parent agent / owner device after deploy.

## AI Assistant tab contrast (live retest FAIL)
Selected section tab: dark = white pill/black text, light = black
pill/white text, `!important` over chip base styles; tools-tab active
pinned the same way. QA-asserted both themes.

## External dependencies / remaining gaps
- Owner: approve + run Supabase migrations, run `rls_tests.sql`, Vercel
  `VITE_SUPABASE_ANON_KEY`, Auth redirects, Edge Functions + `AI_API_KEY`.
- Live browser/device regression (desktop + mobile) after deploy.
- Index chunk still 648 kB: next split candidates are card catalog/designs/
  brand registry data and Dashboard widgets.
