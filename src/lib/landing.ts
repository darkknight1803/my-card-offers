// Landing page pure logic: gating, live-data stats, ticker/showcase
// selection and the best-card demo ranking. Kept React-free so
// scripts/check.mjs can test the exact rules the UI uses. All numbers on
// the landing page are computed here from the real catalogue at runtime —
// never hard-coded marketing counts.

import {
  catalogueMatchesCard, isCatalogueLive, localTodayISO, offerMinSpendExclusive,
  type CatalogueOffer,
} from "../data/catalogue";
import { daysLeft, offerBenefit } from "./logic";

export interface LandingGateInput {
  /** settings.onboarded — wallet set up on this device/account. */
  onboarded: boolean;
  /** Local/guest session present. */
  loggedIn: boolean;
  /** Supabase cloud user signed in. */
  cloud: boolean;
  /** Current location hash, e.g. "#landing". */
  hash: string;
  /** User tapped a CTA / "Open app" this session. */
  dismissed: boolean;
}

/**
 * Landing gating:
 * - "#landing" always shows it (revisit link from Profile / shared URL),
 *   unless the user dismissed it this session.
 * - New/guest visitors (not onboarded, or no session and no cloud user)
 *   see the landing page first.
 * - Returning users (onboarded + session, or cloud signed in) go straight
 *   into the app — never trapped on the landing page.
 */
/** App section hashes: a guest deep-link (#offers, #finder, …) must land
 *  on that section's gate/app, never the marketing hero. Hash is kept, so
 *  after guest/auth onboarding the requested section opens. */
export const APP_ROUTE_HASHES = new Set([
  "home", "dashboard", "cards", "offers", "bank-offers", "shopping-offers",
  "merchant-offers", "saved-offers", "wallet", "gift-cards", "coupons",
  "vouchers", "wallet-history", "tools", "money-tools", "finder", "emi", "points",
  "rewards", "insights", "compare", "milestones", "subscriptions",
  "lounge", "insurance", "spend-controls", "analytics", "transactions",
  "profile", "settings", "family", "help", "admin", "offer-assistant",
  "assistant", "card-design-preview",
  // Sign-in deep links open onboarding/auth, never the marketing hero.
  "login", "signin", "sign-in", "register", "signup", "sign-up",
  "create-account", "guest",
]);
/** Sign-in hash -> onboarding auth mode (null for non-auth hashes). */
export function authModeForHash(hash: string): "guest" | "login" | "register" | null {
  const name = hash.replace(/^#\/?/, "").replace(/\/+$/, "").split(/[?#]/)[0]!.toLowerCase();
  if (["login", "signin", "sign-in"].includes(name)) return "login";
  if (["register", "signup", "sign-up", "create-account"].includes(name)) return "register";
  if (name === "guest") return "guest";
  return null;
}
export function shouldShowLanding(g: LandingGateInput): boolean {
  if (g.dismissed) return false;
  if (APP_ROUTE_HASHES.has(g.hash.replace(/^#\/?/, "").replace(/\/+$/, "").split(/[?#]/)[0]!.toLowerCase())) return false;
  if (g.hash === "#landing") return true;
  // Landing in-page anchors revisit the landing page at that section.
  const anchor = g.hash.replace(/^#\/?/, "").replace(/\/+$/, "").split(/[?#]/)[0]!.toLowerCase();
  if (anchor === "landing-top" || anchor.startsWith("lp-")) return true;
  if (g.cloud) return false;
  return !(g.onboarded && g.loggedIn);
}

export interface LandingStats {
  liveOffers: number;
  issuers: number;
  /** Latest lastVerified date among live offers (ISO), or null. */
  lastVerified: string | null;
  categories: string[];
}

const CANON_ISSUER: Record<string, string> = {
  hsbc: "HSBC", "hsbc india": "HSBC", "hsbc bank": "HSBC",
  "yes bank": "YES Bank", yes: "YES Bank",
  "american express india": "American Express",
  "standard chartered india": "Standard Chartered",
  "dbs bank india": "DBS Bank", bobcard: "Bank of Baroda", bob: "Bank of Baroda",
  amex: "American Express", hdfc: "HDFC Bank", icici: "ICICI Bank",
  axis: "Axis Bank", kotak: "Kotak Mahindra Bank",
  idfc: "IDFC FIRST Bank", pnb: "Punjab National Bank",
};
/** Canonical issuer names exactly as the Offers bank filter lists them:
 *  multi-bank "A / B" issuers split, variants merged, "All banks" dropped.
 *  Homepage counts use this so "N banks & networks" matches the filter. */
export function canonicalIssuers(issuers: string[]): string[] {
  const norm = (v: string) => v.trim().toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const byNorm = new Map<string, string>();
  for (const i of issuers) for (const part of String(i).split("/")) {
    const raw = part.trim();
    const name = CANON_ISSUER[norm(raw)] ?? raw;
    if (name && norm(name) !== "all banks" && !byNorm.has(norm(name))) byNorm.set(norm(name), name);
  }
  return [...byNorm.values()].sort((a, b) => a.localeCompare(b));
}

/** Identity of one offer for landing de-duplication: same id, or the
 *  same merchant+issuer+title+expiry+benefit under a different id
 *  (bundled vs remote vs admin copy) is ONE offer on the landing page —
 *  ticker, hero tickets, showcase and demo must never show it twice. */
export function landingOfferKey(o: CatalogueOffer): string {
  const norm = (v: unknown) => String(v ?? "").trim().toLowerCase().replace(/\s+/g, " ");
  return [
    norm(o.merchant), norm(o.issuer), norm(o.title), o.validTill ?? "",
    o.discountType, o.discountValue, o.minSpend ?? "", o.maxBenefit ?? "",
    norm(o.eligibleCards), norm(o.channel), norm(o.code),
  ].join("|");
}
export function dedupeLandingOffers(offers: CatalogueOffer[]): CatalogueOffer[] {
  const seenIds = new Set<string>(); const seenKeys = new Set<string>();
  return (offers ?? []).filter((o) => {
    if (!o) return false;
    const key = landingOfferKey(o);
    if ((o.id && seenIds.has(o.id)) || seenKeys.has(key)) return false;
    if (o.id) seenIds.add(o.id);
    seenKeys.add(key);
    return true;
  });
}

/** Live counts from the catalogue — the only numbers the landing shows. */
export function landingStats(
  offers: CatalogueOffer[], today = localTodayISO(),
): LandingStats {
  const live = dedupeLandingOffers(offers.filter((o) => isCatalogueLive(o, today)));
  const verifiedDates = live.map((o) => o.lastVerified).filter(Boolean).sort();
  const categories = [...new Map(live.map((o) => [
    String(o.category ?? "").trim().toLowerCase(), o.category,
  ] as const)).values()].filter(Boolean).sort();
  return {
    liveOffers: live.length,
    issuers: canonicalIssuers(live.map((o) => o.issuer)).length,
    lastVerified: verifiedDates.length ? verifiedDates[verifiedDates.length - 1]! : null,
    categories,
  };
}

/** Live offers soonest-expiring first (no-end-date last); expired excluded. */
export function tickerOffers(
  offers: CatalogueOffer[], today = localTodayISO(), limit = 12,
): CatalogueOffer[] {
  return dedupeLandingOffers(offers.filter((o) => isCatalogueLive(o, today)))
    .sort((a, b) => {
      const da = a.validTill ? daysLeft(a.validTill, today) : Number.POSITIVE_INFINITY;
      const db = b.validTill ? daysLeft(b.validTill, today) : Number.POSITIVE_INFINITY;
      return da - db || a.merchant.localeCompare(b.merchant);
    })
    .slice(0, limit);
}

/** Issuers with live offers, most offers first — hero bank chips. */
export function landingBankChips(
  offers: CatalogueOffer[], today = localTodayISO(), limit = 6,
): string[] {
  // Canonical chips: "Axis Bank / HDFC Bank" is two chips, and variants
  // ("HSBC" / "HSBC India") collapse to one — the same names the Offers
  // bank filter and landingStats use, never duplicate chips.
  const counts = new Map<string, number>();
  for (const o of dedupeLandingOffers(offers)) {
    if (!isCatalogueLive(o, today)) continue;
    for (const issuer of canonicalIssuers([o.issuer])) {
      counts.set(issuer, (counts.get(issuer) ?? 0) + 1);
    }
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, Math.max(0, limit))
    .map(([issuer]) => issuer);
}

/** Live offers for one hero bank chip (canonical issuer match — a
 *  multi-bank "A / B" offer belongs to both chips — soonest first). */
export function offersForIssuer(
  offers: CatalogueOffer[], issuer: string, today = localTodayISO(), limit = 2,
): CatalogueOffer[] {
  const wanted = canonicalIssuers([issuer])[0] ?? issuer;
  return tickerOffers(
    offers.filter((o) => canonicalIssuers([o.issuer]).includes(wanted)),
    today, limit,
  );
}

/**
 * Showcase selection that does not repeat the ticker: deduped live
 * offers (optionally one category), excluding ids already shown in the
 * ticker/hero when enough distinct offers remain; only backfills from
 * the excluded set when the category is too small to fill the row.
 */
export function landingShowcase(
  offers: CatalogueOffer[],
  category = "All",
  excludeIds: Iterable<string> = [],
  today = localTodayISO(),
  limit = 4,
): CatalogueOffer[] {
  const excluded = new Set(excludeIds);
  const pool = tickerOffers(offers, today, Number.MAX_SAFE_INTEGER)
    .filter((o) => category === "All" || o.category === category);
  const fresh = pool.filter((o) => !excluded.has(o.id));
  return (fresh.length >= limit ? fresh : [...fresh, ...pool.filter((o) => excluded.has(o.id))])
    .slice(0, Math.max(0, limit));
}

/** Up-to offers and flat offers with no stated minimum spend are
 *  conditional — the demo must label them estimated/up-to, never a
 *  guaranteed full saving. */
const demoEstimated = (o: CatalogueOffer, base: boolean): boolean =>
  base || !!o.upTo
  || ((o.discountType === "flat" || o.discountType === "cashbackFlat") && !o.minSpend);

export interface DemoCard { bank: string; name: string; network?: string; last4?: string }
export interface DemoRow {
  label: string;
  merchant: string;
  saving: number;
  eligible: boolean;
  shortfall: number;
  estimated: boolean;
  offer: CatalogueOffer;
  /** Stated minimum spend (null = not stated on source). */
  minSpend: number | null;
  /** True when minSpend is strict ("above ₹X"): exactly X is ineligible. */
  minSpendExclusive: boolean;
  /** Stated benefit cap (null = not stated); saving never exceeds it. */
  maxBenefit: number | null;
}

const inrLabel = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;
/**
 * Honest headline value for landing tickets/showcase: a flat benefit is
 * shown at its cap when the cap is lower ("₹5,000 off" capped at ₹500
 * reads "Up to ₹500 off"), and a percent benefit names its cap.
 */
export function landingOfferValue(o: CatalogueOffer): string {
  if (o.discountType === "bogo") return "BOGO";
  const cap = o.maxBenefit != null && o.maxBenefit > 0 ? o.maxBenefit : null;
  if (o.discountType === "flat" || o.discountType === "cashbackFlat") {
    const shown = cap != null ? Math.min(o.discountValue, cap) : o.discountValue;
    const noun = o.discountType === "cashbackFlat" ? "cashback" : "off";
    return `${o.upTo || (cap != null && cap < o.discountValue) ? "Up to " : ""}${inrLabel(shown)} ${noun}`;
  }
  const noun = o.discountType === "cashbackPercent" ? "cashback"
    : o.discountType === "waiverPercent" ? "waiver" : "off";
  return `${o.upTo ? "Up to " : ""}${o.discountValue}% ${noun}${cap != null ? ` up to ${inrLabel(cap)}` : ""}`;
}
/** Min-spend/cap terms line that must sit beside the headline value. */
export function landingOfferTermsLabel(o: CatalogueOffer): string {
  const min = o.minSpend != null && o.minSpend > 0
    ? `${offerMinSpendExclusive(o) ? "Above" : "Min"} ${inrLabel(o.minSpend)}`
    : "Min spend not stated";
  if (!(o.maxBenefit != null && o.maxBenefit > 0)) return `${min} · Cap not stated`;
  // Slab offers whose headline total spans two transactions (e.g.
  // PhoneWale: title "Up to ₹8,500", maxBenefit ₹5,000, terms "Max per
  // card ₹8,500 (EMI ₹5,000 + No-EMI ₹3,500)") must say so beside the
  // title, or the ₹5,000 cap reads as contradicting the ₹8,500 title.
  // The per-card total is read from the verified terms text only —
  // never derived by adding slabs ourselves.
  const perCard = String(o.terms ?? "").match(
    /max(?:imum)?\s+(?:discount\s+)?per\s+card[^₹]{0,24}₹\s*([\d,]+)/i,
  );
  const perCardTotal = perCard ? Number(perCard[1]!.replace(/,/g, "")) : 0;
  if (perCardTotal > o.maxBenefit) {
    return `${min} · Cap ${inrLabel(o.maxBenefit)}/transaction · ${inrLabel(perCardTotal)} max per card`;
  }
  return `${min} · Cap ${inrLabel(o.maxBenefit)}`;
}

/**
 * Best-card demo ranking.
 * - With the user's own cards: best live offer per card in the category,
 *   ranked by estimated saving (real ranking, same maths as Dashboard).
 * - Without cards: example ranking from live catalogue offers in the
 *   category — the UI labels this "Example" and never presents it as the
 *   visitor's own result.
 */
export function bestCardDemo(
  offers: CatalogueOffer[],
  category: string,
  amount: number,
  userCards: DemoCard[] = [],
  today = localTodayISO(),
): { example: boolean; rows: DemoRow[] } {
  const live = dedupeLandingOffers(offers.filter(
    (o) => isCatalogueLive(o, today) && (category === "Any" || o.category === category),
  ));
  // Guaranteed-first, like the Finder: an estimated/up-to/flat-no-min
  // saving never outranks a guaranteed eligible saving, however large.
  const rankKey = (r: DemoRow) => r.eligible && !r.estimated ? 2 : r.eligible ? 1 : 0;
  const compareRows = (a: DemoRow, b: DemoRow) =>
    rankKey(b) - rankKey(a) || b.saving - a.saving || a.shortfall - b.shortfall;
  const rank = (rows: DemoRow[]) => rows.sort(compareRows).slice(0, 3);
  const toRow = (label: string, offer: CatalogueOffer): DemoRow => {
    // Strict "above ₹X" minimums and caps use the same maths as Finder.
    const b = offerBenefit(
      { ...offer, minSpendExclusive: offerMinSpendExclusive(offer) }, amount,
    );
    return {
      label, merchant: offer.merchant, saving: b.value, eligible: b.eligible,
      shortfall: b.shortfall, estimated: demoEstimated(offer, b.estimated), offer,
      minSpend: offer.minSpend ?? null,
      minSpendExclusive: offerMinSpendExclusive(offer),
      maxBenefit: offer.maxBenefit ?? null,
    };
  };

  const uniqueCards = [...new Map(userCards.map((c) => [
    [c.bank, c.name, c.last4 ?? ""].join("|").toLowerCase(), c,
  ] as const)).values()];
  if (uniqueCards.length > 0) {
    const rows: DemoRow[] = [];
    for (const card of uniqueCards) {
      let best: DemoRow | null = null;
      for (const offer of live) {
        if (!catalogueMatchesCard(offer, card)) continue;
        const row = toRow(
          `${card.bank} ${card.name}${card.last4 ? ` ••${card.last4}` : ""}`, offer,
        );
        if (!best || compareRows(row, best) < 0) best = row;
      }
      if (best) rows.push(best);
    }
    if (rows.length > 0) return { example: false, rows: rank(rows) };
  }

  const rows = live.map((offer) => toRow(offer.issuer, offer))
    .filter((r) => (r.saving > 0 || r.shortfall > 0)
    // Example honesty: a product-specific flat offer worth the whole
    // basket ("Save ₹4,999" on ₹4,999) is not a realistic example saving.
    && r.saving < amount);
  // Exact-duplicate offers already collapsed in `live` above, so the
  // demo can never show the same offer twice.
  return { example: true, rows: rank(rows) };
}
