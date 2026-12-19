# Competitor gap + Google/SEO/PWA audit

Date: 2026-12-19. Scope: what comparable card-offer / cashback /
bank-offer products commonly offer, what My Card Offers now has, and
what is still missing or blocked on the owner. No competitor metrics
are claimed here — this is a feature-gap audit, not market research.

Live site: <https://my-card-offers.vercel.app> (Vercel production;
Netlify is backup only). Catalogue snapshot at audit time: 263 offers,
262 live, 259 catalog cards, 44 raw issuer strings. Design: black +
white premium, Fraunces + Manrope.

## Competitor feature comparison (summary)

| Capability | Typical competitor | My Card Offers now | Gap |
| --- | --- | --- | --- |
| Offer catalogue with source + expiry | Often aggregated, source/terms vary | Verified on official pages; source link, terms, expiry, last-verified on every offer; expired auto-hidden; unconfirmed labelled Unverified | Coverage breadth, not honesty — keep verifying, never invent |
| Follow merchant/bank/category, get alerts | Follow + push/email alerts is standard | **Added:** follow from Offers filters or any offer card; Home + Reminders show new-since-follow and expiring ≤7 days; in-app weekly digest view | **Delivery:** in-app only. No push/email/SMS until a backend sender exists — UI says so, no fake claim |
| Weekly digest | Email/push digest | **Added:** in-app weekly digest view (best followed + expiring soonest) | Same delivery gap as above |
| Best-card / which-card-to-use | Core feature of card optimisers | Finder ranks saved cards/offers with caps, conditions, guaranteed vs conditional | Gift cards/coupons not yet ranked as payment methods |
| Worked / didn't-work offer reports | Community success votes | Report wrong/expired + suggest-an-offer review queue exists | One-tap worked/didn't vote not built (skipped this pass; follow/watchlist was the priority) |
| Card catalog + realistic visuals | Card databases, some with photos | 259 catalog cards, code-drawn realistic visuals, custom cards, last-4 only | Catalog fees/benefits unverified (`null`/user-entered) by design |
| Accounts + sync | Cloud accounts | Supabase email/Google + RLS when configured; local-first fallback | Owner must finish Supabase setup (migrations, env, redirects) |
| Hindi / regional language | Rare in this category | Hindi + English toggle, Devanagari fonts | Hindi is partial for detailed labels/terms — labelled in-app |
| Installable app | Native apps common | Installable PWA, offline, manifest shortcuts (Offers/Finder/AI) | No native store listing; no push without backend + permission flow |
| SEO content pages per bank/merchant | Indexable landing pages per bank/merchant/card | Single canonical page + static fallback + JSON-LD (see below) | Hash routes are not indexable pages; per-bank/merchant pages need real routes/prerender |

## Google / SEO / PWA checklist

Done in this pass:

- [x] Canonical URL `https://my-card-offers.vercel.app/` + `robots`
      meta `index, follow`.
- [x] Open Graph `og:url`, absolute `og:image` / `twitter:image`,
      `twitter:card = summary_large_image`, image alt text.
- [x] JSON-LD `@graph`: `WebApplication` + `Organization` +
      `FAQPage`. Accurate only — free, Hindi/English, feature list;
      **no ratings, review counts or user numbers** (none exist to claim).
- [x] Static prerender fallback inside `#root` (hero H1, description,
      features, FAQ matching the JSON-LD, section links) so crawlers
      and no-JS visitors get real content; React clears and replaces
      it on mount (`src/main.tsx`), so app users never see duplicates.
- [x] Removed the inline `onload` font-swap handler (inline JS blocks
      a strict `script-src 'self'` CSP). Fonts now load via preconnect
      + preload + stylesheet with `display=swap` and system fallbacks.
- [x] `public/sitemap.xml` (canonical root only — hash routes are not
      separate indexable URLs and are deliberately not listed) and
      `Sitemap:` line in `public/robots.txt`.
- [x] Manifest: `id`, `prefer_related_applications: false`, shortcuts
      for Offers (`#offers`), Finder (`#finder`), My Card AI
      (`#offer-assistant`).
- [x] `vercel.json`: Content-Security-Policy-Report-Only ported
      verbatim from `netlify.toml`; SPA rewrite now excludes
      `sitemap.xml`, `robots.txt`, `manifest.webmanifest`, `sw.js`,
      `offline.html`, `/assets/*` and static file extensions, so SEO/
      PWA files always serve as themselves.
- [x] Per-route `document.title` in `App.tsx` (section · My Card
      Offers; landing keeps the full SEO title).
- [x] README truth pass: Vercel production, black + white premium,
      263 offers / 262 live / 259 cards / 44 raw issuers.
- [x] Test naming honesty: `npm run test:static-qa` (alias
      `test:qa`) is a static/logic QA suite with **no browser**;
      `test:e2e` remains only as a deprecated alias for the same
      script and must not be described as browser end-to-end testing.

Missing / owner-blocked (needs Krish or a bigger build):

- [ ] **Google Search Console:** verify the Vercel domain, submit
      `https://my-card-offers.vercel.app/sitemap.xml`, check indexing
      and rich-result (FAQ) eligibility. Owner account action.
- [ ] **Custom domain:** canonical/OG/sitemap all point at the
      `vercel.app` subdomain until a real domain is bought and
      attached; then update canonical, OG, JSON-LD, sitemap, robots.
- [ ] **Dedicated OG image:** `icon-512.png` (square) is the share
      image today; a purpose-made 1200×630 image will render better
      with `summary_large_image`.
- [ ] **CSP enforcement:** report-only on both hosts. Review violation
      reports (note: the JSON-LD data block and inline fallback styles
      are expected report sources), then rename the header to
      `Content-Security-Policy` to enforce. Owner decision.
- [ ] **Self-hosted fonts** for fully non-blocking text rendering
      (current Google Fonts stylesheet is render-blocking CSS with
      `display=swap`; removing the inline handler was the CSP-safe
      trade-off).
- [ ] **Real indexable routes** (per-bank / per-merchant / per-card
      pages with prerender or SSR) — the single biggest SEO gap vs
      competitors. Hash routing cannot provide this.
- [ ] **Push/email delivery** for watchlist alerts and the weekly
      digest: needs a backend sender, permission flow and unsubscribe
      handling. Until then alerts are honestly in-app only.
- [ ] **Worked / didn't-work voting** on offers (community signal),
      with anti-spam limits like reports/suggestions already have.
- [ ] **Analytics** (privacy-respecting) to measure search/landing
      conversion before investing in content pages.
- [ ] Supabase owner steps (migrations, Edge Functions, Auth
      redirects, Vercel env) — tracked in `docs/SUPABASE_SETUP.md`;
      production-ready verdict remains NOT YET until done.

## Honesty rules kept

Accuracy first, coverage second, automation third. No invented
offers, ratings, user counts or delivery claims. Anything not real
yet is labelled as such in the UI and in this document.
