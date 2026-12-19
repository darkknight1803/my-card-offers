# Platform phases — 2026-12-19 (code only, no deploy, no migration run)

Scope owned in this pass: `src/lib/*`, `src/services/*`, `scripts/*`
(except `qa-check.mjs`/`check.mjs`), `index.html`, `public/*`,
`supabase/*`, `docs/*`, `vite.config.*`, `vercel.json`, `netlify.toml`.
Baseline: `docs/BASELINE_2026-12-19.md`. Nothing was pushed, deployed,
or run against production; no secrets were created or read.

## Finder correctness — COMPLETED (deterministic tests)

Fixed gaps in `src/lib/finder.ts` / `src/lib/logic.ts`, each locked by
`scripts/platform-check.mjs` (24 checks, all passing):

- Gift card/voucher **minimum-spend** terms were ignored — below the
  threshold (incl. strict "above ₹X") it is now a near-miss, never a
  saving.
- Saved/personal **EMI promos** now net entered EMI interest/fees/GST
  exactly like catalogue EMI offers, and respect stated minimum tenure.
- Saved promos respect **timing** restrictions.
- **Duplicate records** (same id) no longer produce duplicate options.
- **Expired cards** (MM/YY past) are never recommended, reward rate
  included; a card expiring this month stays usable.
- Malformed expiry/start dates and redeemed/cancelled/inactive wallet
  items are no longer counted as usable (NaN date comparisons
  previously read as "no expiry").
- Stacked **percent coupons** are computed on the post-instant-discount
  base, not the pre-discount gross.
- `offerBenefit` clamps negative min/cap; `daysLeft` rejects impossible
  dates instead of rolling over.

## AI edge preparation — PREPARED (not deployed, no secrets)

`supabase/functions/offer-import/index.ts` hardened:

- CORS allowlist (prod + localhost, `ALLOWED_ORIGINS` override) instead
  of `*`; same for `gift-vault` (which previously had no CORS at all).
- SSRF: ports 80/443 only, no credentials, private/reserved/CGNAT/
  metadata hosts blocked, **DNS A/AAAA answers checked** before fetch,
  every redirect hop re-validated. Residual TOCTOU DNS-rebinding risk
  documented in the file (Deno fetch cannot pin the validated IP).
- Page body **streamed with a hard 2 MB cap** (was buffered whole
  before the size check); request body capped at 8 MB.
- Vision: mime allowlist + **magic-byte validation** + base64 validity
  + 5 MB decoded cap. AI endpoint must be public https; model name
  validated; `max_tokens` set; provider response capped.
- Prompt injection: system-role instruction + `<untrusted_content>`
  delimiting (marker breakout stripped); image text declared untrusted.
- Rate limits: per-action buckets (vision 5/min, ai-text 10/min,
  fetch-url 20/min), durable via `consume_rate_limit` RPC when the
  platform-prep migration is run, in-memory fallback otherwise,
  `RATE_LIMIT_STRICT=1` fails closed. `Retry-After` on 429.
- `gift-vault`: body cap, IV/ciphertext length validation, internal
  errors no longer leaked to callers.
- Client mirror (`src/lib/offerImport.ts`): same SSRF rules, and
  `classifySourceTier` now uses exact registrable-domain matching —
  `hdfcbank.evil.example` / `amazon.evil.example` can no longer be
  classified official (substring matching previously allowed it).
- Backup import (`src/services/api.ts`): prototype-pollution keys
  stripped at any depth, more URL fields forced https-only, record id
  length capped.

Owner steps to activate: run migrations (approval + backup), deploy
functions, set `AI_API_KEY`/`AI_MODEL` (+ optional `ALLOWED_ORIGINS`,
`RATE_LIMIT_STRICT=1`), then test vision/URL with a real account.
Until then screenshot vision remains **BLOCKED**, exactly as baseline.

## Security headers / PWA — COMPLETED (code)

- COOP `same-origin`, `X-Permitted-Cross-Domain-Policies: none`,
  wider `Permissions-Policy`, identical on Vercel + Netlify. CSP stays
  **Report-Only** — enforcement still requires owner approval after
  report review (no report endpoint exists yet; that gap remains).
- Service worker v5: only `/` is cached as the app shell (an
  `/offers/...` SEO navigation can no longer poison the offline
  shell); `font-loader.js`/`seo.js` are network-first.

## SEO indexable pages — COMPLETED (generated at build)

- `scripts/generate-seo-pages.mjs` runs from `vite.config.ts`
  (`closeBundle`) and standalone. From the real catalogue, live +
  verified offers only (262 on 2026-12-19): **210 static pages** —
  `/offers/` hub + per-bank, per-merchant, per-category pages — plus a
  generated `dist/sitemap.xml` (211 URLs, real `lastmod` from
  last-verified dates). Every offer shows eligible cards, min/cap/
  code, validity, last-verified, terms and official source. No fake
  ratings/counts. `public/seo.js` hides offers that expire after the
  build; daily research deploys refresh the HTML.
- Vercel rewrite excludes `/offers/`; Netlify's unforced redirect lets
  static files win. `/offers/*` gets 1-hour must-revalidate caching.
- Still owner-side: Search Console verification + sitemap submission,
  custom domain, dedicated 1200×630 OG image. Indexing is **not**
  claimed until Search Console shows it.

## Performance — COMPLETED (code; Lighthouse NOT TESTED)

- Fonts are now **non-blocking**: `index.html` preloads the stylesheet
  and `public/font-loader.js` (deferred, same-origin, CSP-safe) applies
  it after first paint with `display=swap`. Families: Plus Jakarta
  Sans + Inter + JetBrains Mono + Noto Devanagari; Fraunces/Manrope
  kept at trimmed weights during the design transition — remove them
  once no CSS references them.
- Vite: `target es2022`, no modulepreload polyfill, no prod
  sourcemaps, CSS code-split, compressed-size reporting off. Manual
  chunks unchanged (react/icons only).
- No Lighthouse/CWV numbers are claimed; measure after deploy.

## Notifications — PREPARED, no sender (see NOTIFICATIONS_ARCHITECTURE.md)

Pure decision layer (`src/lib/notifications.ts`) + outbox/preferences/
push-subscription tables in the not-yet-run platform-prep migration.
Push/email/SMS remain **NOT DONE** and unconfigured in code.

## Hindi strings — COMPLETED (lib), UI wiring partial

`src/lib/hindiStrings.ts`: shared platform vocabulary (Finder honesty
labels, verification, expiry, notifications) with en/hi key parity
asserted in platform-check and English fallback. Existing landing/app
strings were outside this pass's ownership; detailed Hindi terms in
the app remain partial and labelled.

## Verification run for this pass

- `node scripts/platform-check.mjs` — 24/24 PASS.
- `npm run verify:supabase` — see report (static only, live DB untouched).
- `npx tsc --noEmit` — PASS at time of writing (concurrent design work
  in `src/App.tsx`/`src/index.css` is outside this pass).
- `npm run check` had pre-existing failures in design-layer assertions
  (icon/radius scale) from concurrent work before this pass began;
  not introduced here, not hidden.
- Build: run to prove SEO generation in `dist/`; counts in the report.
