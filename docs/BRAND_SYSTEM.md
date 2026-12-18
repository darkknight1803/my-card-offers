# Smart Brand Identity & Sticker System

## Legal approach (binding)

My Card Offers does **not** download, hotlink, copy or AI-generate official
merchant/bank logo artwork. Brands are identified with premium **text-based
wordmark stickers**: the brand name set in its recognisable brand colour(s)
on a refined tile, inside the luxury black-and-gold shell. This is nominative
identification (naming the merchant/bank an offer belongs to), the same
approach already used by `CardVisual`. Brand colours appear only in the
sticker / carefully selected brand elements; offer stickers are black with a
gold discount badge; bank/network identity sits alongside.

Network marks (Visa italic wordmark text, Mastercard overlapping circles,
RuPay text + swoosh, Amex boxed text, Diners circles) are the existing simple
representations from `CardVisual`, reused in `NetworkLogo`.

## How to add an officially licensed logo

1. Obtain the asset from the brand's official media/press resources or as an
   approved partner asset, and confirm the licence covers this use.
2. Host it yourself (e.g. in `public/brands/`) or use the licensed URL —
   never hotlink an asset you have no right to use.
3. In **Admin → Brand registry**, edit the brand and paste the https
   `logoUrl`. It renders undistorted (`object-fit: contain`) with alt text,
   and automatically falls back to the wordmark sticker if the image fails —
   a broken image can never appear.
4. Respect the brand's guidelines: do not stretch, recolour or place the
   logo on clashing backgrounds.

By default every registry entry has **no** `logoUrl` (enforced by
`npm run check`).

## Architecture

- `src/data/brandRegistry.ts` — central registry (merchants, banks,
  networks): `brandId`, `brandName`, `displayName`, `aliases`, `kind`,
  `category`, `officialWebsite`, `brandColour`, `secondaryColour`,
  `fallbackInitials`, optional `logoUrl`, `active`. `applyBrandOverrides`
  merges admin overrides/custom brands (pure).
- `src/lib/brandMatch.ts` — pure matching: normalisation (case,
  punctuation, spacing), alias resolution (`RelianceDigital`,
  `Reliance Digital Store`, `Reliance Retail Digital` → `reliance-digital`),
  longest match wins, token-boundary matching so substrings never
  false-positive (`Maximum` ≠ Max, `Bajio` ≠ AJIO). Unknown/inactive →
  `null` → initials fallback.
- `src/components/Brand.tsx` — `BrandLogo`, `BrandSticker`, `BrandBadge`,
  `BrandOfferCard`, `BrandHero`, `BankLogo`, `NetworkLogo`. Accessible
  `role="img"` + labels, entrance animation, hover elevation, soft
  brand-colour glow, reduced-motion safe, responsive sizes (sm/md/lg/xl).

## Where identity appears

Offer cards/lists/detail, featured brand offers in Discover, dashboard
Recommended Offer + Best Deals + expiring strip, landing hero tickets /
bank chips / marquee / ticker / showcase / best-card demo / wallet deck,
gift-card & coupon wallet + checkout, wishlist, Card Intelligence,
Best Card Finder (merchant sticker + card artwork + bank + network +
savings badge together, top-3 table, ranked list, merchant intelligence
chips, relevant offers), command palette / global search, savings
journey + analytics (by merchant / by card / history / cashback), card
detail matched offers, and admin lists. Unknown merchants get a premium
initials tile with the name still visible.

## Admin management

Admin panel (unlocked admins only) → **Brand registry**: search/list all
brands, add a brand, edit aliases/category/colour, activate/deactivate,
set a licensed logo URL, live sticker + offer-card preview. Overrides
persist in `settings.brandOverrides` (local-first, synced with settings;
the shape is Supabase-ready — a future `brands` table can store the same
`BrandOverride` rows with admin-only RLS writes and public reads).
Non-admins cannot edit: the manager only renders inside the unlocked
admin panel, and bundled defaults apply for everyone else.
