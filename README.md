# My Card Offers

A public, mobile-first web app for everyone in India: add **any Indian bank
card** (credit or debit) and instantly see the offers, coupons and benefits
for that card — plus gift cards, expiry reminders, a best-card calculator
and a savings tracker. Hindi + English, dark/light, installable PWA with
offline support.

**Honesty rules built into the product**

- Offers are **never invented**. Every catalogue offer was verified on an
  official bank / card-network / merchant page and shows its source link,
  terms, expiry and “Last verified on” date. Anything unconfirmed is
  labelled **Unverified**. Expired offers are hidden automatically.
- No fake features: no pretend bank auto-fetch, no demo OTP, no fake Google
  login. Things that need a backend say so in the UI.
- Cards store **last-4 digits only** — never a full number, CVV or PIN.
- No secrets in the repo. Configuration goes in `.env` (see `.env.example`).

## Quick start (local mode — fully working, no backend)

```bash
npm install
npm run dev        # http://localhost:5173
npm run check      # catalogue + logic quality gate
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

- **Card catalog** (`src/data/cardCatalog.ts`) — seed supplied by Krish:
  22 banks/issuers (incl. SBI Card and American Express), 40 named credit
  cards, and 60 generic debit-tier pick-list placeholders (Classic /
  Platinum / Signature-Premium per bank, labelled as placeholders, not
  verified products). Annual fees are `null` (“—”) until verified.
- **Verified offers catalogue** (`src/data/catalogue.ts`) — 30 real offers
  across HDFC, SBI Card, ICICI, Axis, Kotak, Amex, RuPay, IndusInd, HSBC,
  RBL, Canara, Visa, AU and BOBCARD, verified 18 Dec 2026 on official
  pages (AJIO, Air India, Yatra, Lulu, Haier, MakeMyTrip, Reliance Digital,
  Noise, District Dining, Zepto, PVR INOX, Myntra, Gola Sizzlers, Qmin,
  Faasos, Ixigo, Amazon, Vijay Sales, Starbucks, Blinkit, Zomato,
  BookMyShow, Flipkart Travel, Gap, BigBasket, HDFC PIXEL fuel waiver).
  Each has merchant, category, discount/cashback, min spend, max benefit,
  promo code, timing, terms, validity window, source link, last-verified
  date, scope (specific card / bank-wide / network-wide) and EMI flag.
  UPI/wallet and platform offers join the same schema when verified —
  none are included until they can be sourced officially.
- **Best card for this purchase** — ranks your saved offers, verified
  offers matching your cards, and each card's everyday rewards %, applying
  min-spend and caps, with EMI/“up to” labels, effective %, net payable,
  a fallback ranking and near-miss (“spend ₹X more”) hints.
- **Wallet** — gift cards & coupons with balances, partial-spend history,
  tap-to-reveal codes (10s auto-hide), copy, share, mark-used with savings
  logging, wishlist, camera barcode/QR scan (where the browser supports
  `BarcodeDetector`, graceful fallback), and a full-screen show-at-checkout
  view with real Code128 barcode + QR.
- **Reminders** — generated from your real wallet (offer/gift/coupon/card
  expiry, bill due), 1/3/7/15-day lead, quiet hours, snooze, in-app centre
  and browser notifications. Email/SMS/weekly-digest are settings only,
  honestly labelled “needs backend”.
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
  (`scripts/generate-icons.mjs`, no binaries in git), Open Graph/Twitter
  meta, `robots.txt`, per-scheme theme-color.

## Data freshness workflow

1. Verify an offer on the official page. 2. Add it in Admin (or edit
   `src/data/catalogue.ts`) with source link, terms, validity and
   “verified” ticked — last-verified is stamped automatically.
3. Users report wrong/expired offers and suggest new ones; both land in
   the admin review queue. Approved suggestions start as **Unverified**
   until an admin checks the source. 4. Expired offers hide by date logic
   at runtime — no manual cleanup needed.

## Supabase backend (wired, env-driven)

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
7. Catalogue seeding: the bundled 30 verified offers keep working as the
   fallback. To serve them from Supabase, publish them via the Admin
   panel (or insert rows into `public.offers` / `public.card_catalog`);
   when the tables are non-empty the app reads from Supabase and labels
   the source. Empty/unreachable tables fall back to the bundled seed.
8. Rate limiting: set Auth + API rate limits in the dashboard (suggested
   auth 10/min/IP) and put the site behind a CDN limit for public launch.
   Submission spam is capped in SQL (20 reports+suggestions/day/user).

Sync behaviour: local storage is the offline cache; every change saves
locally first, then syncs. Failures queue in an outbox, retry on next
sign-in, and are shown in the UI — never silent. PIN/admin password
hashes never leave the device. Deleting your account in-app removes your
cloud wallet rows; removing the auth user itself is a dashboard action
(Authentication → Users), as that needs the service-role key.

See [`docs/BACKEND.md`](docs/BACKEND.md) for the table mapping.

## Deploy

```bash
npm run build   # dist/
```

- **Vercel / Netlify**: import the repo, framework “Vite”, build
  `npm run build`, output `dist`. Add the `VITE_SUPABASE_*` env vars in
  the host's dashboard when the backend is on. `vercel.json` /
  `netlify.toml` in the repo already set the SPA fallback, immutable
  caching for hashed `/assets/*`, no-cache for `sw.js` (so PWA updates
  land immediately), and security headers (nosniff, frame-deny,
  referrer + permissions policy with camera allowed for barcode scan).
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
│                              sw.js (offline), offline.html, robots.txt
├─ .github/workflows/ci.yml    check + build on push/PR
├─ vercel.json / netlify.toml  SPA fallback, caching, security headers
├─ src/
│  ├─ App.tsx                  screens & components
│  ├─ data/catalogue.ts        verified real offers (source-linked)
│  ├─ data/cardCatalog.ts      bank/card pick-list seed
│  ├─ data/sampleData.ts       labelled demo wallet (no fake offers)
│  ├─ lib/logic.ts             benefit/EMI/points maths, reminders, PIN
│  ├─ components/Charts.tsx    lazy-loaded recharts components
│  └─ services/                api.ts (local cache) + supabase.ts (auth/sync)
│                              + supabaseMapping.ts (pure row mapping)
├─ scripts/check.mjs           catalogue + logic quality gate
├─ scripts/generate-icons.mjs  build-time PWA PNG icons
├─ supabase/schema.sql         tables + RLS + admin role
├─ docs/BACKEND.md             local → Supabase mapping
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
- Reward-point values are not asserted; the best-card calculator uses
  offer terms and the everyday % you enter for your card.
