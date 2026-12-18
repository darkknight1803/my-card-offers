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
