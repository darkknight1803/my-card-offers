# Smart Brand Identity & Sticker System

## Legal approach (binding)

My Card Offers identifies merchants/banks **nominatively** — naming the
brand an offer belongs to. No logo artwork is downloaded, copied, stored
in the repo or AI-generated. Each brand pill shows the brand's own
**favicon loaded at runtime directly from its official domain**
(`https://<official-host>/favicon.ico`, derived from the registry
`officialWebsite` by `brandFaviconUrl`) in a white circular tile beside
the brand name — the same identification a browser tab makes.

Brands whose registry website is the issuing bank/network's offer page
rather than their own domain (audited 2026-12-20, listed in
`NO_OWN_DOMAIN` in `src/data/brandRegistry.ts` — e.g. Klikk, Kore
Mobiles, Sandoz) get **no favicon**, so a merchant never wears a bank's
logo; they keep the text wordmark sticker. Any favicon load error also
falls back to the wordmark — a broken image can never appear. Images use
`loading="lazy"` and `referrerPolicy="no-referrer"`; CSP `img-src https:`
already permits them.

Network marks (Visa italic wordmark text, Mastercard overlapping circles,
RuPay text + swoosh, Amex boxed text, Diners circles) are the existing
simple representations from `CardVisual`, reused in `NetworkLogo`.

## How to add an officially licensed logo

1. Obtain the asset from the brand's official media/press resources or as an
   approved partner asset, and confirm the licence covers this use.
2. Host it yourself (e.g. in `public/brands/`) or use the licensed URL.
3. In **Admin → Brand registry**, edit the brand and paste the https
   `logoUrl`. It wins over the favicon, renders undistorted
   (`object-fit: contain`) with alt text, and falls back to the
   favicon/wordmark if the image fails.
4. Respect the brand's guidelines: do not stretch, recolour or place the
   logo on clashing backgrounds.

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

## Category photo attribution

Offer grid/detail category background photos come from Unsplash
(`images.unsplash.com`, free-to-use licence; URLs in
`src/data/categoryImages.ts`). They are category photos only, never
merchant offer artwork. Per Krish (2026-12-21) no credit text is shown
in the UI; attribution is kept here and in the source file.

Offer photos are matched to the offer (merchant + title keywords:
flight/hotel/bus/train, burger/pizza/biryani/coffee, phone/laptop/TV,
fashion/beauty/jewellery, cinema, grocery, furniture, health…) with
the category photo as fallback (`offerImage` in
`src/data/categoryImages.ts`).

Merchant logos prefer the brand's own original icon: official-domain
`apple-touch-icon.png`, then precomposed, then a 128px official-domain
icon via Google's favicon service, then `favicon.ico`; the text
wordmark shows only if every candidate fails (`brandLogoCandidates`).
