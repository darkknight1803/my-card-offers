# Zero-to-One Redesign — My Card Offers

Google Stitch project: https://stitch.google.com/projects/6156233848634305357
(45 screens + design system, generated in Stitch before implementation.)

This is a complete visual identity replacement, not a recolour of the old
black-and-gold / black-and-white layers. It is implemented as the final
cascade layer in `src/index.css` (marker: `ZERO-TO-ONE identity`), so it
wins over every earlier identity layer while reusing the existing component
class names. **Presentation only: no logic, data, routes, calculations,
eligibility, auth or database behaviour changed.**

## Identity

- Warm ivory `#FFF8EC` / paper `#FFFDF8` — primary experience is light.
- Sand `#F1E3C8` / `#E8D8B9` and mint `#DDEEE3` surfaces.
- Deep emerald `#063F35` structure (sidebar, mobile nav pill, hero panels),
  teal `#0B6B5A` secondary/interactive.
- Coral `#FF6B4A` action moments (primary CTAs, discount badges, active
  indicators); coral-soft `#FFEDE9` fills; coral text `#AE3115` for copy.
  CTA text on coral is ink `#14201C` (5.95:1) — white on coral is 2.77:1
  and is never used.
- Ink `#14201C`, outline/dim `#625E55`, hairline `#E3D4B8`.
- Warning `#9A5B00` on `#FEF0D6`; error `#BA1A1A` on `#FFDAD6`.
- Dark theme is a deep emerald-ink variant (`#0A1F1A` bg, ivory type),
  not black-and-gold. New users default to light; a stored user theme
  choice always wins.
- Type: Fraunces (editorial display/headlines), Manrope (UI/body),
  JetBrains Mono (figures/codes), Noto Sans/Serif Devanagari fallbacks
  for Hindi.
- Radius 8/12/16/22/28/full; warm shadows; motion 120ms/220ms,
  transform/opacity only, `prefers-reduced-motion` respected.
- 44px touch targets, safe areas, focus-visible rings, AA contrast pairs
  are asserted in `scripts/qa-check.mjs` (feature `ZeroToOne`).

## Screen map (Stitch → implementation)

| Stitch screen area | Implemented surface |
| --- | --- |
| Landing | `src/components/Landing.tsx` — ivory editorial hero, emerald nav pill, coral underline/horizon, sand/mint tickets |
| Auth / onboarding | Onboarding + auth panels — emerald hero panel, coral CTA, ivory type |
| Dashboard | Emerald editorial hero, coral primary CTA, paper/sand/mint tiles, AI entry card (mint wash) |
| My Cards wallet + card detail | Paper panels, mint medallions, coral discount/active accents; card visuals unchanged (illustrative designs) |
| Offers catalogue + offer detail | Paper offer cards, coral discount badges, mint verified pills, sand filter chips, emerald active tabs |
| Best Card Finder / comparison | Emerald active states, coral winner accents, mint verified source badges |
| AI Offer Assistant / import / review | Chat + preview on paper panels, coral primary actions, coral-soft warnings, mint verified states |
| Personal Offers | My AI Offers lists — paper rows, status badges (mint/sand/coral-soft/error-bg) |
| Community Offers + moderation | Submission/moderation lists, emerald tabs, audit/status badges |
| Rewards / points | Sand/mint stat surfaces, JetBrains Mono figures |
| Gift cards / coupons | Wallet panels, coral expiry/discount badges, checkout screen stays white for scanners |
| EMI calculator | Paper form, teal focus, coral primary action, sand table header |
| Savings analytics | Teal/coral charts, sand table headers, editorial headings |
| Notifications | Emerald toast/reminder surfaces, coral unread indicators |
| Profile / settings | Paper panels, emerald active nav, mint medallions |
| Admin / moderation centre | Same system; admin gating unchanged |
| Card Insights (comparison, milestones, lounge, insurance, spend controls, subscriptions) | Sand rows, teal→coral progress, coral-soft Coming soon cards |
| Empty / loading / error states | Mint/sand skeleton shimmer, sand/mint empty rings, error-bg badges |

## Honesty notes

- Credit Score / Forex / Dispute remain labelled **Coming soon** — no
  invented figures (unchanged from the previous Stitch layer).
- Screenshot vision / server URL extraction still require the Edge
  Function + `AI_API_KEY`; email/SMS sender still not built. Unchanged.
- Merchant/bank brand colours and realistic card designs are brand
  identity and intentionally stay coloured inside the new chrome.
- No browser/device visual check was available in the build environment;
  verification is token/contrast QA + check/tsc/build. Live visual QA on
  a real device is still recommended before calling it production-ready.

## Recolour: Black + White Premium (2026-12-19)

Krish rejected the ivory/emerald/coral combination and chose **Black +
White Premium**. The Zero-to-One layout, spacing, radius, motion and
Fraunces/Manrope/JetBrains Mono typography above are kept; only colour
changed, via a new final cascade layer in `src/index.css` (marker:
`BLACK + WHITE PREMIUM identity`) that remaps the legacy `--z-*` tokens
per theme:

- Dark default: matte black `#080909`, charcoal `#121414` / `#191B1B` /
  `#222525` surfaces, white/warm-white `#FAFAF8` type, grey `#A8A49A`
  secondary, hairlines `#2C3030` / `#383B3B`. Primary buttons are
  white-on-black; sidebar, mobile nav pill, hero and landing nav are
  black panels with white type in both themes.
- Light inverse: `#FAFAF8` background, white surfaces, black type,
  `#5C5A54` secondary, `#E3E1DA` hairlines; primary buttons
  black-on-white.
- Gold `#D6B878` survives only as the tiny discount-badge accent;
  green (`#4ADE80` dark / `#14632F` light) only for Verified badges.
  Amber/red remain functional warning/error colours.
- New users default to dark; a stored user theme choice still wins.
- Charts, share-image canvas, `theme-color` meta and PWA manifest
  recoloured to match. Merchant/bank brand colours and card designs
  stay coloured. No logic, data, routes or calculations changed.
- QA: `scripts/qa-check.mjs` feature `BlackWhitePremium` asserts the
  tokens, absence of ivory/emerald/coral in the final layer, gold-badge
  limit, dark default, and AA contrast pairs.
