# Premium Black & White Frontend Redesign — 2026-12-19

Krish's direction: "My website design dark black and white combination."
CRED-inspired polish, original My Card Offers identity, no copied assets/layouts.

## Rollback plan
- Pre-redesign remote head: `1acf836` (cycle-6, 222 offers) on `main`.
- No database/schema/RLS/auth changes in this redesign; rollback is code-only.
- To roll back after deploy: revert the redesign commit on GitHub (Netlify
  auto-deploys the revert), or use Netlify Deploys → previous deploy →
  "Publish deploy". User data (Supabase + localStorage) is untouched either way.

## Palette (dominant black + white, gold sparing)
| Token | Dark | Light |
|---|---|---|
| bg | #080909 | #f6f6f4 |
| surface | #101110 | #ffffff |
| surface2 | #181917 | #efefec |
| border | #262622 | #e2e2dc |
| text | #fafaf8 | #0b0b0a |
| dim | #a8a49a | #55534d |
| gold accent (verified/discount/active/focus only) | #d4af37 / #e6cc82 | #7a5e14 text |

Primary buttons are monochrome (white-on-black dark, black-on-white light).
Gold appears only on: discount badges, verified moments, active nav
indicator, focus ring, fine hairlines. No gold floods/glows/foil panels.

## Contrast (computed WCAG ratios)
Dark: text/bg 19.08, dim/bg 8.01, accent/bg 12.65, good/surface 9.50,
bad/surface 7.29, primary button 19.08, gold badge 8.90.
Light: text/bg 18.20, dim/bg 7.11, accent/white 6.11, good/white 6.51,
bad/white 6.67, primary button 19.69. All AA; body text AAA both themes.

## Homepage (spec §3)
Compact hero "Make every card count." + sub + Find My Best Card / Add New
Card; greeting is a small eyebrow with safe fallback (never "Good Morning,
D!"); no duplicate search/notification in hero (header owns them); real
user cards fanned only when present (no fake/catalog stand-ins); 4 summary
cards (My Cards, Verified Offers, Savings Tracked, Available Benefits —
confirmed savings only, potential never presented as actual); compact
"Unlock your card benefits" onboarding (Add My Card / starter / Browse);
wallet stack, savings overview 6/12-month, ONE genuinely eligible
recommended offer (matched only), Best Deals carousel/grid (6).
Duplicate dashboard Finder/MoneyTools/cards sections removed — those
features live in Finder/Tools/My Cards navigation.

## Navigation
Desktop collapsible grouped sidebar + top header (search ⌘K, quick add,
language, theme, notifications, profile). Mobile: compact sticky header
(brand, search, notifications, safe-area top) + bottom nav
Home / Cards / Offers / Finder / Profile with safe-area padding, 44px
targets, active gold indicator. Gift cards/coupons reachable via sidebar,
dashboard Available Benefits + Quick Tools, and command palette.

## Offers Explorer
Search + category chips + bank/merchant/network/source/channel/
verification/expiry filters + NEW credit/debit card-type filter (derived
from verified eligibility wording via offerCardTypes — credit offers never
match debit by bank name) + verified-only toggle + matches-my-cards +
show-expired + sort (match/value/recently verified/expiring soonest) +
clear filters. Offer cards show merchant + bank branding, headline,
discount badge, eligible variants, channel, min spend / max discount
(explicit "not stated" when unknown), expiry, verification badge,
last-verified, official source link, terms, code copy, save/share/report.

## Responsive / accessibility honesty
CSS-audited for 320/375/390/430/768/1024/1440: overflow-x clip, min-w-0,
break-words, fluid grids/carousels, 374px compact rules, 1440px max width,
safe-area insets, 44px touch targets, focus-visible gold ring, semantic
landmarks/labels, reduced-motion disables animation. No real-device or
headless-browser screenshot testing was available in this environment —
iPhone Safari smoke test on the deployed build is still recommended.
