# Master spec audit — My Card Offers

Audit of the current code against *My Card Offers Master Development Prompt*
(spec §8–§19, plus the §6/§7 design and navigation decisions that frame them).

- **Checked:** 19 Dec 2026, by reading `src/App.tsx` (4,360 lines),
  `src/components/`, `src/data/`, `src/lib/`, `src/services/`,
  `supabase/schema.sql`, and running `node scripts/check.mjs`
  (**all checks passed**).
- **Verdicts:** **Exists** = implemented and usable · **Partial** = real but
  narrower than the spec · **Missing** = not implemented (labelled honestly
  in the UI where the spec requires that). No verdict is inflated: where a
  feature is a setting, a calculator with user-entered rates, or a curated
  list rather than a live feed, it says so.
- **Counts after master-spec implementation, 19 Dec 2026** (catalog file is
  the source of truth — `src/data/cardCatalog.ts`):
  - Card catalog: **26 issuers** (`CATALOG_BANKS`), **214 cards**
    (`CARD_CATALOG`) = **151 named credit cards** + **63 debit cards**
    (60 generic debit-tier placeholders, Classic / Platinum /
    Signature-Premium, flagged `placeholder: true` and labelled in the UI —
    not verified products — plus 3 named debit cards from the appendix).
    Annual fees are `null` ("—") until individually verified.
  - Offers catalogue: **30 verified offers** (`src/data/catalogue.ts`,
    `CATALOGUE`), across **14 issuers/networks**, verified 18 Dec 2026
    (`CATALOGUE_VERIFIED_ON`), each with source URL, terms and validity.
  - Database: **11 tables** in `supabase/schema.sql` (see
    [`BACKEND.md`](BACKEND.md)).
- **Owner design decision (overrides spec §6):** the spec's indigo palette
  (§6: primary `#4F46E5` / dark `#818CF8`, background `#F7F8FC` / `#0B1020`)
  was **not** adopted. The owner chose a **luxury black + gold** identity,
  which is live: matte true-black dark theme (showcase default), ivory +
  gold light theme, champagne-gold single accent, Playfair Display display
  type with Inter body (`src/index.css` design tokens). This is a deliberate
  owner override, not a gap; §6's other guidance (CSS variables, restrained
  gradients, consistent spacing, Lucide icons) is followed.

## Section-by-section

| Spec | Verdict | Evidence | Notes / gaps |
|---|---|---|---|
| §6 Design system | Partial (owner override) | `src/index.css` tokens; `src/components/Landing.tsx`, `CardVisual.tsx` | Black+gold instead of spec indigo (see above). Light + dark themes exist; dark is the default, stored user choice wins. |
| §7 Shell & navigation | Partial | `App` in `src/App.tsx`: desktop sidebar (`aside`, `lg:flex`), mobile bottom nav (5 tabs: Home, Cards, Offers, Wallet, Profile), Quick Add, global search, reminders bell | Simpler than spec's grouped sidebar (Overview / My Wallet / Discover / Tools / Account / Admin): tools live on Home (`MoneyTools`), analytics + settings + admin live under Profile. No breadcrumbs, no collapsible sidebar/tooltips, no profile menu in header; language/theme switchers are in Profile → Settings, not the header. |
| §8 Dashboard | Partial | `Dashboard` (`src/App.tsx`): greeting, tiles (Active Offers, Gift Card Balance, Expiring Soon, Total Savings), Expiring-in-7-days, Best Card Finder, savings last 6 months, top categories/cards, My Cards strip, `OnboardingChecklist`, `MoneyTools` | No separate "My Cards" count or "Available Rewards" summary tile (cards strip and points-in-calculator cover these elsewhere). No distinct Recommended Offers / Best Deals / Recent Activity widgets — best-card ranking and expiring list cover the first two; recent activity is only implicit in savings history. Metrics use real user data; empty states exist. |
| §9 My Cards wallet | Exists (details Partial) | `CardsScreen`, `CardDetail`, `CardTile`, `AddCardForm`, `RecordForm` (card); `src/components/CardVisual.tsx` + `src/data/cardDesigns.ts` (code-rendered design per catalog card: colours/layout/chip/network, flip, carousel/stacked, drag-reorder, tilt, privacy mask, illustrative-design note); `src/lib/cardPhoto.ts` (private photo, number band blurred before local IndexedDB storage), `src/lib/cardExport.ts` (masked PNG export); `CardDesignPreview` | Add/edit/delete (recycle bin), archive/unarchive, compare 2 cards, search via catalog aliases (`searchCatalog`). No bank/network/type filter chips on the Cards screen itself (search + catalog picker cover discovery). Card detail shows user-entered fee/points/limit/benefits, fee-waiver progress and matched verified offers; catalog benefits/fees are **not** verified data (fees `null`), so dining/travel/fuel benefit breakdowns exist only if the user enters them — never invented. No lifetime-free badge (status unknown in data, correctly omitted). |
| §10 Gift cards | Partial | `WalletScreen`, `WalletCard`, `RecordForm` (wallet), `Checkout`, `MarkUsed` | Add/edit/delete, balance + partial-spend with usage history (savings records), expiry, search via global search, wishlist, camera barcode/QR scan (`BarcodeDetector` where supported), full-screen checkout view with Code128 + QR (`Codes`), masked code with tap-to-reveal and 10 s auto-hide. Missing vs spec: dashboard metrics block (total purchased / discount received / used / expiring counts — only balance + expiry exist, plus analytics unused/lost-to-expiry), and fields for purchase price/date/platform/discount % (form has brand, category, balance, code, PIN, expiry, notes). **Security:** gift PIN is intended to be **local-only, never synced**; `src/services/supabaseMapping.ts` now strips PIN on push and ignores it on pull; `supabase/migration-2026-12-gift-pin.sql` nulls any legacy cloud PINs (see [`SUPABASE_SETUP.md`](SUPABASE_SETUP.md)). RLS isolates rows but does not encrypt values. |
| §11 Offer discovery | Partial | `OffersScreen` (Discover/My offers tabs), `CatalogueCard`, `OfferCard`, `OffersCalendar`; `src/data/catalogue.ts` (`catalogueMatchesCard`, `isCatalogueLive`) | 30 verified offers with merchant, issuer, eligible scope (card/bank/network), discount/cashback, min spend, max benefit, promo code, terms, validity, source link, last-verified, EMI flag; filters (issuer, category, source type, matches-my-cards), search, sort (match/value/recently verified), expired hidden by date logic (optional "show expired"), share, report/suggest. Verification states are effectively Verified / Unverified / Expired only — spec's "Under Review" and "Source Changed" states do not exist. No merchant logos (text/initials only, trademark-safe). Categories are the app's category list, not every spec category (e.g. no festival/targeted taxonomy); UPI/wallet/platform offers join the schema only when officially sourced — none included yet. |
| §12 Best Card Finder | Partial | Best-card section in `Dashboard`; `offerBenefit` in `src/lib/logic.ts`; landing demo in `src/lib/landing.ts` | Inputs: category, merchant (text match), amount. Ranks saved offers, verified catalogue offers matching saved cards, and each card's user-entered everyday rewards %, applying min-spend and caps, with EMI-only/"up to" labels, net payable, effective %, top-3 and near-miss ("spend ₹X more"). Missing vs spec: online/offline and accepted-payment-options inputs; gift cards/coupons/vouchers are **not** ranked as payment methods; no convenience-fee line, no guaranteed-vs-estimated split beyond EMI/up-to/BOGO-estimate labels, no full calculation-breakdown table. Reward value uses the user's entered %, never an asserted bank rate. |
| §13 Coupons & vouchers | Partial | `WalletScreen` gift/coupon/history tabs, `WalletCard` | Coupons share the gift-card wallet model (`kind2: "coupon"`): code, brand, category, balance/value, expiry, copy, reveal, checkout view, mark-used, history, active/partial/used/expired status. No separate voucher type (vouchers are entered as coupons), and no coupon-specific fields (discount type/value, min purchase, max discount) or coupon filters beyond tab + global search. |
| §14 Reward points | Partial | `MoneyTools` reward-points calculator; `pointsValue`/`pointsNeededFor` in `src/lib/logic.ts`; per-card `points` field | Calculator uses the user's entered ₹/point (never assumes a bank rate) and values each card's entered points balance at that rate. No points ledger: earned/redeemed/expiry tracking and per-redemption-type rates (cash vs voucher vs catalogue) do not exist. |
| §15 EMI calculator | Partial | `MoneyTools`; `emiCost` in `src/lib/logic.ts` | Inputs: price, instant discount, annual rate, tenure, processing fee. Outputs: monthly EMI, total interest, fees, discount, true cost, worth-it verdict vs paying cash. Missing: GST-on-fees input/line, cashback input, explicit no-cost-vs-regular EMI labelling (the verdict line covers the economics). |
| §16 Savings analytics | Partial | `Analytics` (Profile), dashboard savings widgets, `src/components/Charts.tsx` (lazy Recharts) | Real user data only: saved this month/year, unused gift balance, balance lost to expiry, monthly trend (6 months), by category/card/merchant, date-range filter (30d/90d/1y/all). No comparison periods, no split by cashback vs instant discount vs gift-card discount vs reward redemption, no by-payment-method view. |
| §17 Admin dashboard | Partial | `AdminPanel`, `AdminOfferForm`, `AdminCatalogForm`, `ReportSheet`, `SuggestSheet` (Profile → Admin) | Add/edit/verify/unverify/expire/delete offers, review queue for reports + suggestions (approve starts Unverified), CSV/JSON offer import (rows without merchant/title/https source skipped), catalogue JSON export, card-catalog additions. With Supabase, `role='admin'` + RLS (`public.is_admin()`) enforces writes server-side; local mode is device-password only and labelled as such. Missing: overview stats, issuer/merchant management screens, expired-offers view, user management. |
| §18 Automatic offer discovery | Missing (by design, documented) | — | Not implemented and not claimed anywhere in the UI. Catalogue is curated manually (Admin or `src/data/catalogue.ts`) with source + last-verified. Future architecture (backend job + verification queue) is documented in [`SUPABASE_SETUP.md`](SUPABASE_SETUP.md#automatic-offer-discovery--future-architecture-spec-18). |
| §19 Settings, notifications, account | Partial | `ProfileScreen`, `Notifications`, `buildReminders` in `src/lib/logic.ts`, `src/services/supabase.ts`, `src/services/api.ts` | Exists: expiry/bill-due reminders generated from real wallet (lead days, quiet hours, per-type toggles, snooze, in-app centre, browser notifications), family profiles + shared wallet, theme/language (Hindi/English)/currency settings, hide balances/codes/card details, hashed-PIN app lock, export/import JSON (validated) + CSV, recycle bin, delete account/data, Help/FAQ, Privacy & Terms, guest mode, Supabase email/Google accounts with sync + outbox. Missing/honest limits: email/SMS/weekly-digest are **settings only** ("needs backend" — no sender), no new-offer/change notifications, Hindi covers UI chrome/landing (offer terms stay as sourced), deleting the Supabase auth user itself is a dashboard action. |

## Cross-cutting notes

- **Appendix card inventory:** of the owner's 10 initial cards, the catalog
  at audit time contains close matches for some (e.g. Flipkart Axis,
  Amazon Pay ICICI, HDFC MoneyBack+, Axis Neo, HDFC Millennia credit) but
  not exact entries for e.g. HDFC Business Regalia, HDFC BizPower,
  IndusInd Signature Legend / Platinum Plus Debit, HDFC Millennia Debit,
  HDFC Women Advantage Debit. Sibling work is adding ~7 appendix cards;
  until then those are addable as custom cards. Demo wallet
  (`src/data/sampleData.ts`) is labelled sample data with no offers.
- **Architecture (§21):** still a large `src/App.tsx` (4,360 lines) with
  `Landing`, `CardVisual` and `Charts` split out and lazy-loaded where it
  matters. The spec's `pages/` + feature-folder refactor has not been done;
  business logic is partly separated (`src/lib/logic.ts`,
  `src/lib/landing.ts`, `src/services/supabaseMapping.ts` are pure and
  covered by `scripts/check.mjs`).
- **Security (§22):** last-4 only (UI + SQL CHECK `last4 ~ '^[0-9]{4}$'`),
  no full number/CVV/card-PIN columns, RLS on all 11 tables, publishable
  (anon) key only in the frontend, PIN/admin hashes stripped before sync,
  card photos local-only with the number band blurred before storage.
  Open item at audit time: gift-card PIN cloud mapping (see §10 above).
- **PWA / responsive (§20, §23):** installable PWA (`public/sw.js`,
  manifest, offline page/banner), mobile bottom nav, desktop sidebar,
  skeletons/empty/error states, undo toasts, focus rings, global search.
  No pagination (catalogue sizes don't need it yet).
- **Checks (§24):** `node scripts/check.mjs` passed at audit time
  (catalogue integrity, counts, matching, mapping round-trips, EMI/points
  maths, design coverage, landing logic). This audit did not re-run a
  production build or browser/device testing.

## Post-implementation update (19 Dec 2026)

Implemented in this pass: grouped collapsible desktop sidebar + top header,
dashboard summary/actions/widgets, Best Card Finder engine (`src/lib/finder.ts`)
with gift/coupon/reward/fee breakdown and near-miss, gift metrics + purchase
fields + usage history + masked reveal, verification statuses, card
search/filters + activate/deactivate, starter-cards one-tap add, EMI GST/
no-cost/cashback, per-card reward balances, analytics by payment method, admin
verification queue + expired view, appendix catalog cards (214 total),
`supabase/seed.sql` (214 cards + 30 offers, idempotent), gift-PIN local-only
sync stripping + PIN-nulling migration. Still missing/partial: §18 automatic
offer discovery (future backend job), email/SMS reminder sender, points
ledger (earned/redeemed history), App.tsx monolith refactor (§21).
