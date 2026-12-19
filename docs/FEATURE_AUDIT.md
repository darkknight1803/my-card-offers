# Feature Audit — My Card Offers (2026-12-19)

Full inventory audit: every implemented feature/section, its route, visible
entry points (mobile + desktop), handler wiring and honest status.
Trigger: My Card AI was reachable only via direct `#offer-assistant` URL.
Rule now enforced by QA (`RouteReachability`, 44 checks): **every hash
section must be reachable via visible UI** (bottom nav / sidebar / Home /
Profile explore menu / Tools tab strip / Quick Add / global search) and
**search must match feature names**. Orphan sections are listed by the
test and must be zero.

## Entry-point systems

| System | Where | Covers |
|---|---|---|
| Mobile bottom nav | Home / Cards / Offers / Finder / Profile | home, cards, offers, tools, profile |
| Desktop sidebar | grouped nav | all sections incl. assistant, insights, admin (admins) |
| Home | AI card, Quick Tools, tiles, expiring strip | assistant, finder, emi, points, gift, cards, offers, analytics, wallet |
| Profile → All sections | explore menu (new) | gift, coupons, wallet history, saved offers, finder, emi, points, insights, analytics, notifications, help, admin (admins) + AI card above it |
| Tools tab strip (new) | top of Tools screen | finder, emi, points, insights, assistant, analytics |
| Quick Add (FAB/sidebar) | sheet | Add offer with AI (new, first), card, offer, gift card, coupon, browse verified |
| Global search / Cmd-K | header search | every feature by name (`FEATURE_SEARCH_ENTRIES`) + cards/offers/merchants/banks + palette actions |
| Offers header | button | Add offer with AI, Add my own |

## Feature → route → entry points → status

| Feature | Route | Entry points | Status |
|---|---|---|---|
| Landing page | `#landing` | guest entry, Profile → Landing page | Implemented |
| Onboarding / auth gate | (pre-app) | first visit, guest deep-links | Implemented; cloud auth needs Supabase config |
| Dashboard / Home | `#home` (`#dashboard`) | bottom nav, sidebar | Implemented, real data only |
| Card Intelligence insights | `#home` section | Home | Implemented (real-data rules) |
| Command Centre widgets | `#home` section | Home, customise | Implemented |
| My Cards wallet | `#cards` | bottom nav, sidebar, Home tiles | Implemented |
| Add card (catalog/custom/sample) | `#cards` + sheet | Cards, Quick Add, Home, search action | Implemented, last-4 only |
| Card detail / edit / design picker / photo / PNG export | `#cards` sheet | tap card | Implemented; photo local-only, blurred band |
| Card design preview | `#card-design-preview` | Profile → Privacy | Implemented |
| Verified Offers catalogue | `#offers` | bottom nav, sidebar, Home, search | Implemented, source/terms/expiry shown |
| Bank / Shopping / Merchant offer presets | `#offers` preset | sidebar, search | Implemented |
| Saved / My Offers | `#saved-offers` | sidebar, Profile menu, Offers tab, search | Implemented |
| Offers calendar | `#offers` view toggle | Offers screen | Implemented |
| Report wrong/expired, Suggest offer | sheets | offer card actions | Implemented (local/admin queue) |
| Gift Cards wallet | `#wallet` (`#gift-cards`) | sidebar, Profile menu, Home tile, search | Implemented; codes masked, PIN local-only |
| Coupons | `#coupons` | sidebar, wallet tab, Profile menu, search | Implemented |
| Vouchers | `#vouchers` | sidebar, wallet tab, Profile menu, search | Implemented (distinct `kind2:"voucher"` stored-value view; fixed 2026-12-19 — previously aliased to Coupons with no active state) |
| Wallet history (used/expired) | `#wallet-history` | wallet tabs, Profile menu, search | Implemented |
| Checkout barcode/QR view | sheet | wallet card action | Implemented, white scanner screen |
| Best Card Finder | `#finder` (`#tools`) | bottom nav, sidebar, Home, Tools strip, search | Implemented; honesty rules QA-locked |
| EMI calculator | `#emi` | sidebar, Home Quick Tools, Tools strip, Profile menu, search | Implemented |
| Reward Points calculator | `#points` (`#rewards`) | sidebar, Home Quick Tools, Tools strip, Profile menu, search | Implemented; value only with entered rate |
| Card Insights | `#insights` | sidebar, Tools strip, Profile menu, search | Implemented |
| Card Comparison | `#compare` | Insights, search | Implemented; unknowns blank |
| Savings Milestones | `#milestones` | Insights, search | Implemented; realised only |
| Subscriptions & Expiring Value | `#subscriptions` | Insights, search | Implemented; no bank feed claimed |
| Lounge Benefits | `#lounge` | Insights, search | Implemented; verified catalogue matches |
| Insurance Benefits | `#insurance` | Insights, search | Implemented; verified catalogue matches |
| Spend Controls | `#spend-controls` | Insights, search | Implemented; local prefs, cannot block bank txns |
| Rewards Redemption | `#insights` section | Insights | Implemented; entered balances/rates only |
| Credit Score / Forex / Dispute | `#insights` cards | Insights | **Coming soon — honestly labelled, no fake figures** |
| Savings Analytics / Journey | `#analytics` (`#transactions`) | sidebar, Home tiles, Tools strip, Profile menu, search | Implemented; realised vs potential separated |
| Notifications / Reminders | sheet | header bell, sidebar, Profile menu, search | Implemented in-app; email/SMS sender not built |
| My Card AI — Offer Assistant | `#offer-assistant` (`#assistant`) | **Home AI card + Quick Tools, Profile AI card, Quick Add, Offers header, Tools strip/header, sidebar, search/palette** | Implemented; text/PDF extraction live |
| Screenshot vision extraction | assistant upload | assistant | **Requires config**: Edge Function deploy + `AI_API_KEY`; honest fallback, no fake OCR |
| Server URL extraction | assistant URL input | assistant | **Requires config**: Edge Function deploy; SSRF-guarded code ready |
| Personal Offers | assistant → My AI Offers | assistant tabs, search | Implemented on-device; cross-device needs migrations |
| Community Submissions | assistant tabs | assistant, search | Implemented local queue; real moderation needs migrations |
| Moderation Centre | assistant tab (admin) | assistant | Implemented; self-approval blocked; demo queue labelled when signed out |
| Import History | assistant tab | assistant quick action | Implemented with retry |
| Family Profiles | `#profile` section | Profile, sidebar, search | Implemented |
| Profile & Settings | `#profile` (`#settings`) | bottom nav, sidebar, search | Implemented; Hindi/English, dark/light |
| Privacy (hide balances/codes/details, app lock PIN) | `#profile` section | Profile | Implemented; PBKDF2 PIN hash |
| Import / Export / Backup / Trash | `#profile` sections | Profile | Implemented; formula-injection + URL guards |
| Help & Support | `#help` | sidebar, Profile menu, search | Implemented |
| Admin panel | `#admin` | sidebar (admins), Profile menu (admins), search | Implemented UI; publishing gated by cloud role + RLS |
| AI Research Centre | `#admin` section | Admin | Implemented local-first; server autonomy needs Edge Function + pg_cron deploy |
| Brand Registry manager | `#admin` section | Admin | Implemented; licensed-logo URL only |
| Global search / command palette | overlay | header search (mobile + desktop), Cmd/Ctrl-K | Implemented; feature names searchable |
| PWA / offline | app shell | install prompt in Profile | Implemented |
| Intro animation | app shell | once per session, settings toggle | Implemented, reduced-motion respected |

## Gaps found and fixed in this audit

1. **My Card AI orphan** — only direct URL + desktop sidebar. Fixed: Home
   prominent card, Home Quick Tools, Profile card, Quick Add first tile,
   Offers header, Tools header + strip, search + palette entries.
2. **Mobile orphans** — Wallet, Coupons, Wallet History, Saved Offers,
   Insights, Analytics, Help, Admin were sidebar-only (desktop). Fixed:
   Profile → All sections explore menu (admin entry admin-only).
3. **Tools sub-views** — EMI/Points/Insights had no visible switcher on
   mobile. Fixed: Tools tab strip.
4. **Search feature names** — insights/milestones/gift cards/coupons/emi/
   points/analytics/admin/help etc. returned nothing unless data matched.
   Fixed: `FEATURE_SEARCH_ENTRIES` in `src/lib/searchIndex.ts`, every
   section searchable by name, routed via `goView`.
5. **Wallet history search target** — pointed at gift tab. Fixed: new
   `walletHistory` nav target opens history tab + `#wallet-history`.
6. **Dead buttons** — scanned all `<button>` in App/OfferAssistant/
   StitchSections: none dead (drag-reorder uses spread handlers, palette
   items wired). QA now asserts this.
7. **Placeholder claims** — only intentional honest ones remain: Credit
   Score/Forex/Dispute "Coming soon", vision/URL extraction "requires
   configuration", email/SMS reminders settings-only. No fake data.

## QA enforcement

- `scripts/qa-check.mjs` → `AssistantDiscoverability` (18) +
  `RouteReachability` (44): orphan hash listing must be empty, visible
  entry evidence per canonical route, 23 feature-name searches route
  correctly, no dead buttons.
- `scripts/check.mjs`: discoverability wiring + this doc present.
