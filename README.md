# My Card Offers

**Know Your Cards. Maximise Your Savings.**

A public, mobile-first web app for everyone in India: add **any Indian bank
card** (credit or debit) and instantly see the offers, coupons and benefits
for that card — plus gift cards, expiry reminders, a best-card calculator
and a savings tracker. Hindi + English, dark/light, installable PWA with
offline support. Live at <https://my-card-offers.vercel.app> (Vercel is
production; the old Netlify site is a backup only).

**Design decision:** **black + white premium** — matte true-black dark
theme (default), white light theme, Fraunces + Manrope type, Zero-to-One
layout. Earlier gold/ivory/emerald directions were rejected by the owner
and do not ship. See [`docs/REDESIGN_BLACK_WHITE.md`](docs/REDESIGN_BLACK_WHITE.md)
and [`docs/MASTER_SPEC_AUDIT.md`](docs/MASTER_SPEC_AUDIT.md).

**Catalogue snapshot (19 Dec 2026):** **263 catalogue offers, 262 live**
(1 expired and auto-hidden), **259 catalog cards**, **44 raw issuer
strings** across the offers (canonical banks & networks are fewer —
aliases like HSBC India/HSBC Bank merge in filters). Counts move as
offers expire and are re-verified; the app always computes live counts
from the catalogue instead of hard-coding them.

**Honesty rules built into the product**

- Offers are **never invented**. Every catalogue offer was verified on an
  official bank / card-network / merchant page and shows its source link,
  terms, expiry and “Last verified on” date. Anything unconfirmed is
  labelled **Unverified**. Expired offers are hidden automatically.
- No fake features: no pretend bank auto-fetch, no demo OTP, no fake Google
  login. Things that need a backend say so in the UI.
- Cards store **last-4 digits only** — never a full number, CVV or PIN
  (enforced in the UI and by a SQL CHECK constraint).
- **Gift-card PINs are local-only and never synced** to Supabase; app-lock
  PIN and admin-password hashes likewise never leave the device. Card
  photos are stored locally only, with the number band blurred before
  storage.
- With Supabase, **Row Level Security** isolates every user's rows and
  gates admin writes server-side; the frontend only ever holds the
  publishable (anon) key.
- No secrets in the repo. Configuration goes in `.env` (see `.env.example`).

## Quick start (local mode — fully working, no backend)

```bash
npm install
npm run dev        # http://localhost:5173
npm run check      # catalogue + logic quality gate
npm run test:qa    # static/logic QA suite (no browser; test:e2e is a
                   # deprecated alias for the same script, not a
                   # browser end-to-end test)
npm run build      # production build into dist/
npm run preview    # preview the production build
```

First run: continue as guest, create an account, or load the
clearly-labelled demo wallet. With Supabase configured (below), accounts
are real Supabase Auth accounts and the wallet syncs across devices;
without it, accounts are local-only (salted hash, isolated per user on
this device) — the sign-in screen says which mode you are in. Then **Add card**: pick your bank, search
the catalog, or add a custom card — matching offers appear immediately.

## What's inside

- **Phase 3/4 advanced experience** — cinematic hero lines, Card
  Intelligence insights from real data only (`src/lib/insights.ts`),
  customisable Command Centre widgets, Cmd/Ctrl-K command palette with
  instant search across banks/cards/merchants/offers/coupons/gift/
  benefits/categories, My Savings Journey (realised vs potential kept
  separate), personalisation (gold intensity, sound/haptics off by
  default, favourite cards/merchants, default category), and
  **Find Your Smartest Payment**: the finder engine ranks every saved
  method (cards, UPI-linked cards, bank offers, gift cards, coupons,
  saved promos) with guaranteed/conditional/estimated savings, fees +
  GST, winner breakdown, top-3 comparison, what-if slider,
  best-by-category, merchant intelligence, confirm-to-log realised
  savings and shareable results with no card details. Cashback is
  conditional (never instant), unverified offers are never guaranteed,
  and gift-card face value is never counted as saving.

- **Landing page** (`src/components/Landing.tsx`, lazy-loaded) — new and
  logged-out visitors see a marketing page whose stats, offer ticker and
  best-card demo are computed from the live catalogue (never hard-coded
  counts); returning/cloud users go straight into the app.
- **Card catalog** (`src/data/cardCatalog.ts`) — seed supplied by Krish:
  **259 cards** (named credit cards plus debit cards, including generic
  debit-tier placeholders labelled as placeholders, not verified
  products), with search aliases (“state bank”, “amex”, …).
  Annual fees are `null` (“—”) until verified. (Count as of 19 Dec 2026;
  the catalog file is the source of truth.)
- **Card design system** (`src/components/CardVisual.tsx`,
  `src/data/cardDesigns.ts`) — every catalog card renders as a realistic
  code-drawn card (colours, layout, chip, network mark; no copied logos or
  images, with an illustrative-design note): flip, carousel/stacked views,
  drag-to-reorder, tilt, privacy mask, custom designs, private photo
  upload (number blurred, local-only) and masked PNG export.
- **Verified offers catalogue** (`src/data/catalogueData.ts`, types and
  helpers in `src/data/catalogue.ts`) — **263 offers, 262 live** as of
  19 Dec 2026, across **44 raw issuer strings** (banks, card networks
  and merchant/platform sources), each verified on an official page.
  Each has merchant, category, discount/cashback, min spend, max benefit,
  promo code, timing, terms, validity window, source link, last-verified
  date, scope (specific card / bank-wide / network-wide) and EMI flag.
  Expired offers auto-hide; unconfirmed items are labelled Unverified.
- **Best card for this purchase** — ranks your saved offers, verified
  offers matching your cards, and each card's everyday rewards %, applying
  min-spend and caps, with EMI/“up to” labels, effective %, net payable,
  a fallback ranking and near-miss (“spend ₹X more”) hints.
- **Wallet** — gift cards & coupons with balances, partial-spend history,
  tap-to-reveal codes (10s auto-hide), copy, share, mark-used with savings
  logging, wishlist, camera barcode/QR scan (where the browser supports
  `BarcodeDetector`, graceful fallback), and a full-screen show-at-checkout
  view with real Code128 barcode + QR.
- **Reminders + watchlist** — generated from your real wallet
  (offer/gift/coupon/card expiry, bill due), 1/3/7/15-day lead, quiet
  hours, snooze, in-app centre and browser notifications. Follow
  merchants, banks or categories from Offers (or any offer card) and
  Home/Reminders show new-since-you-followed and expiring-within-7-days
  alerts plus an in-app weekly digest view. Watchlist alerts are
  **in-app only** — no push, email or SMS is sent; those still need a
  backend sender and are labelled as such.
- **Accounts & profiles** — Supabase email/Google accounts with wallet
  sync when configured (local accounts remain as an offline fallback),
  multiple family profiles, optional hashed-PIN app lock, export/import
  JSON (validated) + CSV, recycle bin (30-day purge), delete account.
  First cloud sign-in offers to upload an existing on-device wallet.
- **Admin panel** (Profile → Admin) — add/edit/verify/expire offers,
  review user reports (“Report wrong/expired”) and offer suggestions
  before they go public, CSV/JSON offer import, catalogue export, and
  card-catalog additions. With Supabase, a profile with `role='admin'`
  publishes to all users (RLS-enforced); otherwise it is local-password
  protected and device-only.
- **Analytics** — savings by month/card/category/merchant, unused gift
  balance, value lost to expiry. Charts are lazy-loaded.
- **Money tools** (Home) — EMI true-cost calculator (your rate/fees vs the
  discount, so EMI-only offers can't fool you), reward-points calculator
  (your entered value per point — never an asserted bank rate), and an
  expiry timeline grouping saved + verified offers by month.
- **Share offers** — Web Share API with clipboard fallback on every offer;
  wallet codes are never included in a share.
- **Getting-started checklist, Help/FAQ, Privacy & Terms** — in-app,
  written to match how the app actually stores data (local vs Supabase).
- **UX** — bottom tabs on mobile, sidebar on desktop, skeletons, empty/
  error states, offline banner + offline page, undo toasts,
  green/amber/red expiry badges, keyboard focus rings, dialog focus
  management, 36px+ touch targets, Hindi/English toggle (sets page lang).
- **PWA/SEO** — install prompt handling, PNG icons generated at build time
  (`scripts/generate-icons.mjs`, no binaries in git), canonical +
  Open Graph/Twitter (`summary_large_image`, absolute image) meta,
  JSON-LD (WebApplication + Organization + FAQPage, no fake ratings),
  a static crawlable fallback inside `#root` that React replaces on
  mount, `robots.txt` + `sitemap.xml`, manifest shortcuts
  (Offers/Finder/AI), per-route `document.title`, per-scheme
  theme-color. See [`docs/COMPETITOR_GOOGLE_AUDIT.md`](docs/COMPETITOR_GOOGLE_AUDIT.md).

## Data freshness workflow

1. Verify an offer on the official page. 2. Add it in Admin (or edit
   `src/data/catalogue.ts`) with source link, terms, validity and
   “verified” ticked — last-verified is stamped automatically.
3. Users report wrong/expired offers and suggest new ones; both land in
   the admin review queue. Approved suggestions start as **Unverified**
   until an admin checks the source. 4. Expired offers hide by date logic
   at runtime — no manual cleanup needed.

## Supabase backend (wired, env-driven)

Owner step-by-step (schema, idempotent seed, PIN migration, URL
configuration, providers, make-admin, RLS checks, Netlify env vars):
[`docs/SUPABASE_SETUP.md`](docs/SUPABASE_SETUP.md). Summary:


The app is local-first: with no env vars it runs fully on-device. Add the
two public env vars and it gains real accounts + sync — no code change.

1. Create a project at <https://supabase.com> (region: Mumbai /
   `ap-south-1` for India).
2. **SQL Editor** → paste [`supabase/schema.sql`](supabase/schema.sql) →
   **Run** (once). It creates `profiles`, `card_catalog`, `offers`,
   `user_cards`, `gift_cards`, `coupons`, `saved_offers`, `savings`,
   `reports`, `suggestions`, `notifications`, with **Row Level Security**
   for strict per-user isolation, a public-read/admin-write catalogue, an
   admin role, a last-4-only CHECK constraint, and anti-spam limits.
3. **Authentication → Providers → Email**: enable it. Decide whether
   "Confirm email" is on (recommended for public launch; the app handles
   the confirm-then-log-in flow).
4. **Authentication → Providers → Google** (optional): create an OAuth
   client in Google Cloud Console, paste its client ID/secret into
   Supabase, and add the Supabase callback URL
   (`https://<project-ref>.supabase.co/auth/v1/callback`) as an authorised
   redirect URI in Google. Then **Authentication → URL Configuration**:
   set Site URL to your deployed origin and add redirect URLs for every
   origin you use (`http://localhost:5173`, your production domain).
   Until Google is enabled there, the button shows an honest error.
5. **Project Settings → API**: copy the Project URL and the **anon /
   publishable key** into `.env` (copy `.env.example` first):
   `VITE_SUPABASE_URL=https://<project-ref>.supabase.co`,
   `VITE_SUPABASE_ANON_KEY=<anon key>`. Restart `npm run dev` after
   editing `.env`. The anon key is a public client key — RLS protects the
   data. **Never** put the `service_role` key or database password in
   `.env`, the frontend, or git.
6. Sign up in the app once, then make yourself admin in the SQL Editor:
   `update public.profiles set role = 'admin' where email = 'you@example.com';`
   Admin offers/catalog cards you save then publish to everyone; reports
   and suggestions from signed-in users land in your review queue.
7. Catalogue seeding: the bundled verified offers (263 catalogue / 262 live at the
   19 Dec 2026 snapshot) keep working as the
   fallback. To serve them from Supabase, run the idempotent
   `supabase/seed.sql` in the SQL Editor (safe to re-run for updates) or
   publish via the Admin panel; when the tables are non-empty the app
   reads from Supabase and labels the source. Empty/unreachable tables
   fall back to the bundled seed. If an earlier build synced gift-card
   PINs, run the optional PIN-nulling migration in `supabase/` — PINs are
   local-only and never synced.
8. Rate limiting: set Auth + API rate limits in the dashboard (suggested
   auth 10/min/IP) and put the site behind a CDN limit for public launch.
   Submission spam is capped in SQL (20 reports+suggestions/day/user).

Sync behaviour: local storage is the offline cache; every change saves
locally first, then syncs. Failures queue in an outbox, retry on next
sign-in, and are shown in the UI — never silent. PIN/admin password
hashes and gift-card PINs never leave the device. Deleting your account in-app removes your
cloud wallet rows; removing the auth user itself is a dashboard action
(Authentication → Users), as that needs the service-role key.

See [`docs/BACKEND.md`](docs/BACKEND.md) for the table mapping.

## Deploy

```bash
npm run build   # dist/
```

- **Vercel (production) + GitHub**: the live site
  <https://my-card-offers.vercel.app> deploys from GitHub `main`
  (`darkknight1803/my-card-offers`); build `npm run build`, output
  `dist`. Add the `VITE_SUPABASE_*` env vars in Vercel's dashboard when
  the backend is on (see [`docs/SUPABASE_SETUP.md`](docs/SUPABASE_SETUP.md)).
  Netlify is a backup host only (`netlify.toml` kept in sync).
  `vercel.json` / `netlify.toml` set the SPA fallback (excluding
  sitemap/robots/manifest/static files), immutable caching for hashed
  `/assets/*`, no-cache for `sw.js` (so PWA updates land immediately),
  and security headers (nosniff, frame-deny, referrer + permissions
  policy with camera allowed for barcode scan, and a
  Content-Security-Policy in **report-only** mode until violation
  reports are clean — then rename it to enforce).
- **CI**: `.github/workflows/ci.yml` runs `npm run check` + build on
  every push to `main` and on pull requests.
- **Any static host / GitHub Pages / nginx**: serve `dist/` over HTTPS
  (required for PWA install, service worker, camera scan and
  notifications).

## Folder structure

```
my-card-offers/
├─ index.html                  PWA shell + SEO/OG meta
├─ public/                     manifest, icons (PNG generated at build),
│                              sw.js (offline), offline.html, robots.txt,
│                              sitemap.xml
├─ .github/workflows/ci.yml    check + build on push/PR
├─ vercel.json / netlify.toml  SPA fallback, caching, security headers
├─ src/
│  ├─ App.tsx                  screens & components
│  ├─ components/Landing.tsx   landing page (lazy) + landingStrings.ts
│  ├─ components/CardVisual.tsx code-rendered card design system
│  ├─ data/catalogue.ts        verified real offers (source-linked)
│  ├─ data/cardCatalog.ts      bank/card pick-list seed (259 cards)
│  ├─ data/cardDesigns.ts      per-card design configs
│  ├─ data/sampleData.ts       labelled demo wallet (no fake offers)
│  ├─ lib/logic.ts             benefit/EMI/points maths, reminders, PIN
│  ├─ lib/landing.ts           landing gating/stats/demo logic
│  ├─ lib/cardPhoto.ts         private card photo (blurred, local-only)
│  ├─ lib/cardExport.ts        masked card PNG export
│  ├─ components/Charts.tsx    lazy-loaded recharts components
│  └─ services/                api.ts (local cache) + supabase.ts (auth/sync)
│                              + supabaseMapping.ts (pure row mapping)
├─ scripts/check.mjs           catalogue + logic quality gate
├─ scripts/generate-icons.mjs  build-time PWA PNG icons
├─ supabase/schema.sql         tables + RLS + admin role
├─ supabase/seed.sql           idempotent catalogue seed (optional)
├─ docs/BACKEND.md             local → Supabase mapping
├─ docs/SUPABASE_SETUP.md      owner manual setup steps
├─ docs/MASTER_SPEC_AUDIT.md   spec §8–§19 vs code audit
└─ .env.example                Supabase placeholders (no secrets)
```

## Inspiration / credits

Ideas (not code) from related open-source projects, reimplemented
independently: best-card ranking with caps/conditions and a fallback
([kiasumiles](https://github.com/hosanxiv/kiasumiles),
[CardGenie](https://github.com/riddhibajaj/CardGenie),
[credit-card-optimizer](https://github.com/starkarthikr/credit-card-optimizer)),
offer discovery UX and verification signals
([dealpulse-india](https://github.com/shouryakarkar2026/dealpulse-india)),
gift-card balance ledgers and expiry centre
([wallet-sync](https://github.com/liminal-cipher/wallet-sync),
[giftcardwallet](https://github.com/lidvanlol/giftcardwallet)),
local-first PWA privacy
([miles-wallet](https://github.com/davidcjw/miles-wallet),
[Cents-Per-Point](https://github.com/ayostepht/Cents-Per-Point)),
and estimated-vs-guaranteed value framing
([CreditCombo](https://github.com/l2ggy/CreditCombo)).

## Honest limitations

- The offers catalogue is curated and dated, **not a live bank feed**.
  Offers can change or be withdrawn; always re-check the official page
  (linked on every offer) before paying, especially EMI offers where
  fees/interest may apply.
- Without Supabase env vars, accounts/admin protect data on one device
  only. Email/SMS reminders still need a backend sender — settings are
  labelled as such instead of faking delivery.
- Card catalog names/networks are a pick-list; variants change — verify
  against your bank, and use the custom-card fallback for exact cards.
  Catalog annual fees/benefits are not verified data (`null` / user-entered
  only) — the app never invents them.
- Reward-point values are not asserted; the best-card calculator uses
  offer terms and the everyday % you enter for your card. Gift
  cards/coupons are tracked in the wallet but are not yet ranked as
  payment methods in Best Card Finder.
- Offer freshness is a **curated research + verification cycle**, not a
  live bank feed and not an unsupervised crawler: offers are checked on
  official pages, updated via the catalogue/Admin/seed, and user reports
  feed the review queue. Server-side scheduled research
  (Supabase pg_cron + Edge Functions) is code-only until the owner
  completes the setup in [`docs/SUPABASE_SETUP.md`](docs/SUPABASE_SETUP.md).
- Full gap list: [`docs/MASTER_SPEC_AUDIT.md`](docs/MASTER_SPEC_AUDIT.md).
