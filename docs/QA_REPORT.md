# QA Report — Autonomous QA + Self-Healing (2026-12-19)

Scope: local repo at main `7120e97` (263 catalogue offers, 262 live, 44 issuers).
No push made by this QA pass (main agent batches; Netlify credits). No
production database touched, no destructive actions, no real user data used.
All test data is synthetic. Results below are only what actually ran.

## A. Testing summary

| Suite | Passed | Failed | Notes |
|---|---|---|---|
| New QA suite `npm run test:qa` (`scripts/qa-check.mjs`) | 152 | 0 | First run: 139 passed / 13 failed — those 13 reproduced the bugs in §C; all fixed and retested |
| Existing gate `npm run check` | 1,789 checks | 0 | Baseline before QA fixes: 1,785; +4 QA regression assertions |
| `npx tsc --noEmit` | pass | — | Strict TypeScript |
| `npm run build` | pass | — | Pre-existing >500 kB chunk warning only |
| `node scripts/quality-audit.mjs` | exit 0 | — | 172 issues: 0 high, 1 medium (expired Lulu disposition), 171 low |
| Browser E2E (Playwright/Chromium/Safari/Firefox) | — | — | **Blocked**: no browser binaries in `/usr/bin` or `/usr/local/bin`, no Playwright/Puppeteer/Vitest/Axe in `node_modules`; installing a browser was out of scope for this pass. Live-site interaction was verified separately by the parent agent's browser checks (black-and-white redesign, 262 live offers, no visible errors) — not claimed as this suite's result |
| Physical device (iPhone 15 Plus / Safari) | — | — | **Not tested** here; emulation/static CSS audit only (see §F) |
| Supabase staging / RLS live tests | — | — | **Blocked**: no staging project; RLS verified statically (§D). `supabase/tests/rls_tests.sql` remains owner-run |
| Auth against production | — | — | **Not tested** (no test account; local account isolation is covered by `npm run check`) |

Pass rate of executed automated checks: 152/152 QA + 1,789/1,789 gate = 100%.
Blocked/not-tested items above are explicitly not counted as passes.

## B. Feature-by-feature results (QA suite)

| Feature | Tests | Passed | Failed | Status |
|---|---|---|---|---|
| Best Card Finder (amounts ₹100/199/500/1,000/2,000/10,000/49,000; online/offline; UPI; EMI; gift; coupon stack/no-stack; caps/min-spend; fee+GST; zero/negative/decimal/NaN/Infinity/huge; no-double-count; unknown reward = 0) | 62 | 62 | 0 | Pass (independent hand-calculated expectations) |
| Eligibility credit-vs-debit (wording variants + full-catalogue debit probe) | 14 | 14 | 0 | Pass after QA-01 fix |
| EMI (reducing/flat/no-cost/GST on fees/GST on interest/foreclosure/zero/invalid vs independent formula) | 15 | 15 | 0 | Pass after QA-04 fix |
| Rewards points (value/needed/unknown rate/invalid/Infinity) | 8 | 8 | 0 | Pass after QA-05 fix |
| Offers filters combined (merchant/channel/card-type/verified-only/expiry/issuer/category/matches-only/search/network/verification) | 12 | 12 | 0 | Pass |
| Data quality (unique ids, semantic duplicates, https sources, % sanity, windows, expired-never-live, card catalog) | 10 | 10 | 0 | Pass |
| i18n parity, monochrome copy, contrast (computed WCAG), reduced-motion, focus, 44px/safe-area, overflow guard, img alt | 11 | 11 | 0 | Pass after QA-06 fix |
| Security static (XSS sinks, eval, rel=noreferrer, secrets/JWT scan, PIN/code cloud-row stripping, backup-import hardening, CSV formula guard, RLS inventory) | 20 | 20 | 0 | Pass after QA-07/QA-08 fixes |
| Homepage/cards/catalogue/gift/coupons/analytics/notifications/family/settings/admin UI flows | — | — | — | Not browser-tested in this pass (blocked, see §A); logic layers covered above + existing gate |
| Authentication (local accounts, isolation, wrong password, no plaintext passwords) | in gate | pass | 0 | Existing `npm run check` service-layer tests |
| Supabase mapping (round-trips, secret stripping, schema gating) | in gate | pass | 0 | Existing `npm run check`; live DB not touched |

## C. Bugs discovered, fixed, regression-tested

First QA run reproduced all of these (13 failing assertions, 8 root causes).
Each fix is the smallest root-cause change; the QA suite + main gate are the
regression tests and both now pass in full.

### QA-01 — Credit-only offers matched debit cards when exclusion wording listed debit (HIGH)
- Reproduction: `offerCardTypes("ICICI Bank Credit Cards (full swipe; corporate/Amazon Pay/debit/business/prepaid/commercial excluded)")` returned `["Credit","Debit"]`. Same for live Canara wording `(corporate/debit/MCC/PM SVANidhi excluded)`, `(Debit Cards not eligible)`, and the mirror case `Debit Cards only; credit cards excluded`.
- Root cause: `src/data/catalogue.ts` only treated debit as excluded when `not`/`no` appeared *before* the word debit; exclusion lists ending in "excluded" were read as both-types eligibility. Live catalogue offers were affected, so a same-bank debit card could be shown a credit-only offer.
- Fix: `offerCardTypes` now detects exclusion on either side of the type word, keeps the main-subject type eligible when only a subtype is excluded (e.g. SBI corporate credit), treats "not stated" as non-exclusion, and infers the other type when only an exclusion is stated.
- Files: `src/data/catalogue.ts`; regression in `scripts/qa-check.mjs` + `scripts/check.mjs`.
- Regression: Eligibility 14/14, including a probe over all 263 catalogue offers (no credit-only offer matches a debit probe); main gate 1,789/1,789.

### QA-02 — Finder engine ranked inactive cards as eligible (HIGH, defence-in-depth)
- Reproduction: `rankPaymentOptions` with an `inactive: true` UPI-linked card returned eligible card + UPI options with the full discount. The UI filters inactive cards before calling, so this was not user-visible in the current Finder screen, but any other caller (insights/category best) relying on the engine would be wrong.
- Fix: engine treats `inactive` like `archived` (ineligible, reason shown, no UPI variant); saved-promo linked-card check also excludes inactive.
- Files: `src/lib/finder.ts`. Regression: Finder 62/62.

### QA-03 — `offerBenefit` valued an Infinity amount (MEDIUM)
- Reproduction: percent offer at `amount = Infinity` returned an infinite/eligible benefit.
- Fix: non-finite amounts are ineligible with value 0 in `src/lib/logic.ts`.

### QA-04 — EMI discount + cashback could exceed the price (MEDIUM, financial)
- Reproduction: ₹1,000 no-cost EMI with ₹1,000 discount + ₹1,000 cashback gave net cost −₹1,000 and 200% "effective discount" (each benefit was clamped to principal separately).
- Fix: cashback is clamped to `principal − discount`, so combined benefits never exceed the price; net cost ≥ 0 and effective discount ≤ 100%.
- Files: `src/lib/logic.ts`. Regression: EMI 15/15 vs independent formula.

### QA-05 — Rewards maths returned Infinity (LOW)
- `pointsValue(Infinity, 1)` and `pointsNeededFor(Infinity, 1)` returned `Infinity`. Both now guard non-finite inputs and return finite values. Files: `src/lib/logic.ts`.

### QA-06 — Leftover "gold savings line" dashboard copy (LOW, known minor)
- English empty-state copy still said "your gold savings line" after the black-and-white redesign. Changed to "your savings line" (Hindi copy was already monochrome). Files: `src/App.tsx`.

### QA-07 — Backup import could plant a `javascript:` source URL (MEDIUM, security)
- Reproduction: `validateBackup` accepted an offer record with `sourceUrl: "javascript:alert(1)"`, which later renders as a clickable `href`. Form/CSV/admin paths already enforce https, but import did not.
- Fix: `validateBackup` recursively strips non-https `sourceUrl`/`logoUrl`/`imageUrl` from imported records and settings; https links are preserved.
- Files: `src/services/api.ts`. Regression: Security 20/20.

### QA-08 — CSV export formula injection (LOW, security)
- Exported cells starting with `=`, `+`, `-`, `@` (e.g. a merchant named `=cmd…`) would execute as spreadsheet formulas. Export now prefixes such cells with an apostrophe. Files: `src/App.tsx`.

No critical bugs found. No failing test was deleted or weakened; no validation
was relaxed to obtain green results.

## D. Security report

- XSS sinks: no `dangerouslySetInnerHTML`, no `innerHTML` assignment, no
  `eval`/`new Function`, no `document.write` in `src/**` (static scan).
- External links: all `target="_blank"` carry `rel="noreferrer"`.
- Secrets: no service-role/secret keys or JWT-shaped strings in frontend
  source; `.env` excluded from the push manifest (only `.env.example`).
- Gift security: cloud row mapping strips PIN and never contains the
  plaintext gift code (local-only / vault), asserted with synthetic values.
- Import hardening: full card numbers rejected, CVV/card-number fields
  stripped, duplicate voucher codes rejected, admin/app-lock hashes stripped,
  prototype-pollution keys removed, non-https URLs stripped (QA-07).
- RLS (static inventory, production untouched): every `create table
  public.*` across schema + migrations has `enable row level security`; the
  only `using (true)` policy is the intentional public `catalog_read`; no
  `disable row level security`; no `drop table` in migrations;
  `guard_profile_role` present. Live RLS behaviour remains owner-verified
  via `supabase/tests/rls_tests.sql` after migrations are run.
- Remaining risks (unchanged, previously documented): production migrations
  not yet run by owner, gift-vault Edge Function not deployed (codes stay
  local-only), CSP still report-only, saved-offer promo codes sync plaintext
  by design, no staging environment for live auth/RLS tests.

## E. Performance report (measured, `npm run build`)

| Chunk | Size | Gzip | Loading |
|---|---|---|---|
| index (main) | 768.03 kB | 217.01 kB | initial |
| react | 51.93 kB | 16.02 kB | initial |
| icons | 28.74 kB | 6.09 kB | initial |
| CSS | 99.00 kB | 19.89 kB | initial |
| index.html | 2.77 kB | 1.00 kB | initial |
| **Initial preload total** | | **≈260.0 kB gzip** | |
| catalogueData (263 offers) | 257.01 kB | 49.85 kB | lazy |
| Supabase client | 233.84 kB | 61.26 kB | lazy |
| Charts | 437.82 kB | 117.57 kB | lazy |
| Landing | 44.89 kB | 11.06 kB | lazy |
| JsBarcode / QR / cardExport | 68.47 / 18.09 / 3.23 kB | 14.75 / 7.33 / 1.51 kB | lazy |

No FCP/LCP/INP/CLS or Lighthouse numbers: no browser available in this
environment, so none are claimed. Main chunk remains >500 kB (pre-existing
warning); further splitting (card catalog/brand registry/screens) is the
known next step in `docs/APP_REFACTOR_PLAN.md`.

## F. Responsive report

- Static/CSS audit only: safe-area insets, 44px targets, `overflow-x: clip`,
  compact/wide breakpoints, monochrome tokens with computed contrast
  (dark text 19.1:1, dim 8.0:1 — AA/AAA) are asserted in the QA suite.
- Widths 320/375/390/430/768/1024/1440/1920 and iPhone Safari were **not**
  rendered in this pass (no browser/device). Parent-agent live checks
  verified desktop + mobile layouts of the deployed redesign; a real-device
  smoke test on Krish's iPhone remains recommended, especially the mobile
  Quick-add FAB and bottom navigation after the fixed-positioning fix.

## G. Build and deployment

- TypeScript: pass. Unit/QA: 152/152. Gate: 1,789/1,789. Build: pass.
  Quality audit: exit 0 (0 high-severity catalogue issues).
- New reusable suite: `scripts/qa-check.mjs`, wired as `npm run test:qa`;
  4 regression assertions also added to `scripts/check.mjs`.
- Branch/commit/PR: none created by this pass (snapshot-push workflow; main
  agent batches one deploy). Deployment status: **not deployed** — fixes are
  local until the parent pushes. Rollback point: main `7120e97`.

## H. Remaining issues / quality gate

Ticked only where actually tested in this pass or the existing gate:

- [x] Finder calculations (independent maths, all spec amounts/channels)
- [x] EMI / rewards calculations
- [x] Eligibility credit-vs-debit (incl. full catalogue probe)
- [x] Offers filtering combined; expired/unverified never shown as verified
- [x] Data quality: duplicates, sources, expiry-as-live
- [x] Hindi/English parity; contrast; reduced-motion/focus static checks
- [x] Security static checks; RLS inventory; import hardening; secret scan
- [x] TypeScript, check script, production build, quality audit
- [ ] Browser E2E human simulation (blocked: no browser in environment)
- [ ] Physical iPhone/Safari + desktop viewport rendering (not tested here)
- [ ] Live auth/admin/RLS against Supabase staging (no staging; owner steps pending)
- [ ] Lighthouse/Core Web Vitals (no browser)
- [ ] Homepage/cards/gift/coupons/analytics/settings UI click-through (needs browser)

Recommended next step: parent pushes this batch once, verifies live, and
Krish smoke-tests on his iPhone; add Playwright E2E when a browser is
available in CI.
