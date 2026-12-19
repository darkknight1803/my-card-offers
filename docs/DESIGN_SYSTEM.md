# My Card Offers — Design System

Luxury black + gold identity (Krish's chosen direction). Premium fintech
clarity inspired by modern products; no third-party branding/assets copied.

## Colour tokens (CSS variables, src/index.css)
- Dark (default): bg `#000`, surface `#0a0a0a`, surface2 `#141414`,
  text `#f7f3e9`, dim `#b8b2a4`, border `#2b2820`, gold `#d4af37`,
  pale gold `#e9d8a6`, foil gradient `#f5e7c1→#e6cf8f→#d4af37→#9a7b24`
  (black text on foil), good/warn/bad muted semantic tones.
- Light: ivory `#f7f3e9`, surface `#fffdf6`, ink `#14120c`, solid gold
  text `#7a5e14` (AA on ivory). Gold is an accent, never a flood fill;
  gradients/glass/glow are used selectively (hero waves, foil CTAs).

## Typography
Playfair Display for display numerals/headlines where already used;
Inter (bold) for dashboard headings/UI; tabular numerals for money.
Hindi falls back to Noto Sans/Serif Devanagari.

## Spacing, radii, shadows
4/8/12/16/24 spacing scale; radii 10/16/20/24; panels use
`.ref-panel` (gold hairline + soft gold shadow), tiles `.ref-tile`,
icon medallions `.ref-medallion`, verified pills `.ref-verified`.

## Components
Buttons: gold-foil primary (black text), outlined-gold ghost, ≥44px.
Inputs: hairline border, gold focus. Modals/sheets: `anim-sheet` +
backdrop fade. Nav: gold-filled active pill, sliding mobile indicator.
Cards: code-rendered `CardVisual` (tilt, gold reflection, flip) —
illustrative designs only, last-4 max, never CVV/full number.

## Motion tokens
`--dur-fast 160ms / --dur-med 320ms / --dur-slow 560ms / --dur-cine 900ms`;
`--ease-premium cubic-bezier(.22,1,.36,1)`. Transform/opacity only.
Reusable: `.m-reveal`, `.m-result`, `.m-panel`, `.m-chip`, `.m-press`,
`.m-progress`, stagger/reveal/count-up helpers. Cinematic intro ~1.6s,
once per session, skippable, settings toggle. All motion disabled or
final-frame under `prefers-reduced-motion`.

## Honesty rules
Real data only in metrics/charts; verified offers carry source/expiry;
no fake premium/membership; merchant tiles use initials, not logos.

## Phase 3/4 — advanced experience + smartest payment
Hero lines: "Your Cards. Your Benefits. Your Money." (landing kicker +
dashboard eyebrow) and "Every card has hidden benefits. Discover yours."
(landing sub-headline + dashboard tagline) — no duplicated headline.
Card Intelligence (`src/lib/insights.ts`), Command Centre widgets
(show/hide/reorder persisted in settings), command palette Cmd/Ctrl-K
(`src/lib/searchIndex.ts` + `src/lib/prefs.ts` actions), Savings Journey
(`src/lib/savingsJourney.ts`, realised vs potential strictly separate),
personalisation (gold intensity subtle/standard via `data-gold`, sound/
haptics OFF by default via `src/lib/feedback.ts`, favourite cards/
merchants, default category), magnetic buttons, cursor-light
`.spotlight`, copy-confirmation, sticky app bars, swipe rails, premium
empty states (gold rings).
Finder is now "Find Your Smartest Payment" on the same engine
(`src/lib/finder.ts`): guaranteed vs conditional (cashback, unverified)
vs estimated (rewards, up-to/BOGO), fees + GST, UPI only for cards the
user marked UPI-linked, EMI-only excluded for UPI/debit, saved platform
promos as own options, winner panel + top-3 table + expandable maths,
what-if slider, best-by-category, merchant intelligence, "I paid with
this" confirm-to-log realised savings, share text/image with no card
details. Gift-card face value is never counted as saving.

## Professional frontend layer (2026-12-19)
Goal: Stripe/Linear/Revolut clarity inside the black+gold identity —
neutrals carry the UI, gold reserved for primary action, active nav,
verified/discount moments. Cinematic hero/landing retained.
- Tokens: radius 8/12/16/20, control height 44 (36 small), body 15px/1.55,
  tracking tight -.02 / normal -.006 / label .08em, shadows sm/md/lg,
  focus ring 3px gold 28%. Dark surfaces #060606/#101010/#181818 with
  neutral borders #262626; light ivory-neutral #f6f5f0/#fff/#f0eee7.
- Type: page-title 28→32 semibold, section-title 18, body 15, secondary
  13–14, caption 12, eyebrow 11/.08em. Serif display only for hero/
  landing/brand moments. Tabular numerals for all money.
- Components: `.btn` (+primary foil/secondary neutral/ghost/danger/sm),
  `.field` + `.field-label/help/error` (readable labels, not micro-caps),
  `.chip`, `.badge-*`, `.tab`, `.panel`, `.table-pro` (quiet header,
  hairline rows, `.num` right-aligned), `.toast`, `.panel-pad` 16/20.
  Shared constants in App.tsx (btnPrimary/btnGhost/btnDanger/inputCls/
  labelCls/chipCls/cardCls) map onto these — one source of truth.
- Density: panels flat (no gold glow/gradient), medallions 44px squircle,
  sidebar active = subtle gold tint + inset bar (not foil flood), header
  icon buttons neutral, mobile nav sentence-case. Icon scale unified
  14/16/18/20/24; arbitrary radii/type sizes codemodded to the scale.
- Contrast (computed, check-enforced): dark text 16.9:1, dim 8.6:1,
  accent 9.1:1; light text 17.9:1, dim 6.4–7.0:1, accent 6.1:1,
  semantic ≥6.1:1, black-on-foil 8.9:1 — AA everywhere, AAA body text.
- Print stylesheet for offer detail/summaries; focus-visible consistent;
  reduced-motion unchanged.

## Black & White premium layer (2026-12-19)
Dominant palette is now deep matte black + white/warm-white + charcoal
greys; champagne gold is a sparing accent only (verified, discount,
active indicator, focus). Primary actions are monochrome. See
docs/REDESIGN_BLACK_WHITE.md for tokens, contrast evidence, homepage
structure, navigation and rollback plan. Permanent rule: never add
clutter to fill space; usability over animation; functionality preserved.
