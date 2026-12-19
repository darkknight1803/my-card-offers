# Stitch Redesign — Implementation Map

Google Stitch project: https://stitch.google.com/projects/6949089847110692220
(71 artifacts: 51 existing + 20 new — card comparison, credit score,
spend limits/controls, rewards redemption, dispute, lounge, milestone,
forex, insurance, subscriptions; mobile + desktop; refinement done.)

Applied 2026-12-19 as a design-system layer over the existing app.
All logic, data, routes and features preserved; presentation only,
plus the new real-data sections below.

## Tokens (src/index.css, final layer; src/lib/stitchSections.ts)

| Token | Value |
|---|---|
| Surface | `#080909` |
| Containers | `#121414` / `#191B1B` / `#222525` / `#2C3030` |
| On-surface / variant | `#F5F3EE` / `#999B98` |
| Outline / variant | `#383B3B` / `#252828` |
| Champagne gold / container / soft | `#D6B878` / `#261E11` / `#A99460` |
| Success / warning / error | `#4ADE80` / `#FBBF24` / `#BA1A1A` |
| Type | Radio Canada Big (display/headline/label-lg), Alata (body), Spline Sans Mono (mono) via Google Fonts with system + Devanagari fallbacks |
| Radius | 6 / 10 / 12 / 16 / 20 / full |
| Spacing | 4 / 8 / 12 / 16 / 24 / 32, page padding 16 |
| Targets | 44px minimum |

Black/white base per Krish's latest identity; gold is an accent only —
discount badges, active nav/tab states, medallions, focus ring,
milestone progress. Light theme is the warm-white inverse with gold
darkened for AA text. Error `#BA1A1A` is a fill token; dark-theme
error text uses a lighter tint to stay AA on `#080909`.

## Screen → implementation

| Stitch screen | Implementation | Data honesty |
|---|---|---|
| Dashboard, Wallet, Offers, Finder, AI Assistant, Personal/Community, Rewards, Gift Cards, EMI, Analytics, Notifications, Profile, Admin (existing 51) | Existing screens restyled by the token/component layer (buttons, fields, chips, tabs, panels, nav, badges, tables) | Unchanged real data/logic |
| Card Comparison | New: Tools → **Card Insights** (`#insights`), comparison table | User's cards only; fee/limit/point-value blank = not entered/not verified; matched counts from verified live catalogue |
| Milestone | New: Savings Milestones with gold progress bar | Realised logged savings only; potential never counted |
| Subscriptions | New: Subscriptions & Expiring Value | Gift cards/coupons/saved offers the user holds, soonest expiry first; explicitly not recurring charges (no bank feed) |
| Lounge | New: Lounge Benefits | Verified live catalogue offers matching lounge in title/merchant/category, official source linked; honest empty state |
| Insurance | New: Insurance Benefits | Same rule; "insurance excluded" in terms never surfaces (terms not matched) |
| Spend limits/controls | New: Spend Controls form | Local preferences in settings (`spendControls`); usage only from user-entered credit-used; copy states it cannot block bank transactions |
| Rewards redemption | New: Rewards Redemption list | Entered point balances; ₹ value only with user-entered ₹/point rate |
| Credit Score | **Coming soon card** | Needs bureau integration; no invented score |
| Forex | **Coming soon card** | Needs live rates + bank markup terms; no guessed rates |
| Dispute | **Coming soon card** | Disputes go through the bank; per-issuer guidance later |

Aliases `#compare #milestones #subscriptions #lounge #insurance
#spend-controls` route to Card Insights. Hindi labels for all new
section titles. Sections lazy-load (`StitchSections` chunk).

## Tests

- `scripts/qa-check.mjs` feature **StitchRedesign** (28 checks):
  every token/font present in CSS, 44px targets, milestone maths,
  expiring-value filtering, lounge/insurance honesty (unverified,
  expired and terms-exclusion cases), comparison nulls, spend-control
  normalisation/status, coming-soon no-fake assertions.
- `scripts/check.mjs`: 3 wiring checks (tokens, nav/route, honesty copy).
