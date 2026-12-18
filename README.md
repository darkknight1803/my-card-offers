# My Card Offers

A mobile-first, responsive web app that keeps all your **debit card and
credit card offers, gift cards and coupons** in one place — with expiry
reminders, a "best card for this purchase" helper, a show-at-checkout
barcode/QR view, and a savings tracker.

Built with **React + Tailwind CSS (v4) + Vite**. Installable as a **PWA**
with offline support, dark/light/system themes, and a premium fintech look
(rounded cards, soft shadows, gradients, micro-animations).

## Quick start

```bash
npm install
npm run dev        # http://localhost:5173
```

On first run, choose **"Load sample wallet"** on the welcome screen to
explore with realistic sample data (4 cards, 10 offers, gift cards,
coupons, savings history), or **"Start empty"** and add your own.
Everything is editable and deletable; sample data is labelled in-app.

## Build & deploy

```bash
npm run build      # outputs dist/
npm run preview    # preview the production build locally
```

Deploy the `dist/` folder to any static host:

- **Vercel / Netlify**: import the repo, framework preset "Vite",
  build command `npm run build`, output directory `dist`.
- **GitHub Pages / S3 / nginx**: upload the contents of `dist/`.
  Serve over HTTPS so the PWA install prompt and service worker work.

## Folder structure

```
my-card-offers/
├─ index.html                  PWA shell, manifest + theme-color
├─ public/
│  ├─ manifest.webmanifest     installable PWA manifest
│  └─ sw.js                    service worker (offline cache)
├─ src/
│  ├─ main.tsx                 entry point, React Query, SW registration
│  ├─ App.tsx                  all screens & reusable components (commented)
│  ├─ index.css                Tailwind + theme tokens, dark/light palettes
│  ├─ globals.d.ts             CSS + jsbarcode type declarations
│  ├─ services/
│  │  └─ api.ts                ★ MOCK API service layer (see below)
│  └─ data/
│     └─ sampleData.ts         realistic sample wallet (seed data)
├─ package.json
├─ vite.config.ts
└─ tsconfig.json
```

## The mock API layer (`src/services/api.ts`)

The UI never touches storage directly — every read/write goes through the
`api` object in `src/services/api.ts`. Each function is clearly marked
`// MOCK` and is currently backed by `localStorage` + sample data:

| Function | Purpose | Real backend equivalent |
|---|---|---|
| `getState()` | All records + settings | `GET /api/state` |
| `upsertRecord({id, kind, data})` | Create/update a card, offer, gift card… | `PUT /api/records/:id` |
| `deleteRecord({id})` | Soft-delete to Recycle Bin | `DELETE /api/records/:id` |
| `restoreRecord({id})` | Restore from Recycle Bin | `POST /api/records/:id/restore` |
| `purgeRecord({id})` | Permanent delete | `DELETE /api/records/:id?purge=true` |
| `saveSettings({settings})` | Profile/theme/reminders/privacy | `PUT /api/settings` |
| `importState(...)` | Restore a JSON backup | `POST /api/import` |
| `clearAll()` | Delete account | `DELETE /api/account` |
| `seedDemo()` | Sample data (dev only) | — remove in production |

To connect a real backend, replace each function body with a `fetch()`
call keeping the same signature — no UI changes needed.

### Data model

Records are generic typed rows: `{ id, kind, data, deletedAt, updatedAt }`
where `kind` is `card | offer | wallet | saving | notification | profile |
wishlist | bank`. Payload shapes are documented in `src/data/sampleData.ts`.
**Cards store last-4 digits only — never a full card number, CVV or PIN.**

## Features

- **Onboarding & auth** — 3-step walkthrough, login/sign-up, Google button,
  forgot/reset password, email verification, optional PIN app lock with
  auto-lock, family profiles with shared wallet.
- **Dashboard** — summary tiles, "Expiring in 7 days" strip, best-card
  picker, monthly savings chart, top cards, category breakdown,
  notification center, floating quick-add.
- **My Cards** — swipeable gradient card tiles, detail view (linked offers,
  points, annual-fee waiver progress, billing/due dates, credit-limit
  tracker, lounge/benefit uses), compare side-by-side, add/edit/archive.
- **Offers** — search, filters (card/bank/category/status/source/expiring),
  sort, pin/favourite, mark-as-used with savings logging, promo-code copy,
  refresh-bank-offers with loading/error/retry, calendar view, nearby
  offers, duplicate detection, bulk select, swipe actions.
- **Gift Cards & Coupons** — tabs incl. used/expired history, balance
  progress bars, hidden code/PIN with tap-to-reveal + 10s auto-hide,
  update balance, usage history, screenshot upload, barcode scan
  (where supported), share/gift message, brand wishlist.
- **Show at Checkout** — full-screen white view with real Code128 barcode
  (JsBarcode) + QR code, brightness tip, swipe between cards, mark as used.
- **Reminders** — email/SMS/push toggles, phone OTP UI, 1/3/7/15-day lead
  times, custom time, quiet hours, per-type toggles, snooze /
  don't-remind-again, notification center with read/unread.
- **Analytics** — saved this month/year, by card/category/merchant,
  unused balance, value lost to expiry, bar/line/donut charts, date ranges.
- **Global search** across everything, with recent searches & suggestions.
- **Profile & Settings** — theme, language (English/Hindi), currency,
  privacy (app lock, hide balances/codes, screenshot warning),
  export/import JSON + CSV, Recycle Bin (30-day restore), connected banks,
  FAQ, feedback, privacy/terms, delete account.
- **UX** — bottom tab bar on mobile, sidebar on desktop, undo toasts,
  empty/loading/error states, offline banner, colour-coded expiry badges,
  accessible labels and large tap targets, fully responsive.

## Notes

- No secrets and no real card details are included anywhere in this
  package. Sample data uses last-4 digits only.
- Auth, OTP, bank auto-fetch and push are frontend demos wired through the
  mock API layer — connect real services in `src/services/api.ts`.
