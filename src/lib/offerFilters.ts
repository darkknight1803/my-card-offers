// Combined catalogue-offer filtering (audit P1): every filter must work
// together (AND), and "matches my cards" may only claim eligibility that
// catalogueMatchesCard actually establishes (bank + network + card type +
// card-name keywords). Pure + unit-checked in scripts/check.mjs.
import {
  canonicalMerchantName, catalogueMatchesCard, categoryNamesMatch,
  isCatalogueLive, merchantNamesMatch, normalizeCardNetwork, offerCardTypes,
  offerNetworks, offerVerificationStatus, type CatalogueOffer,
} from "../data/catalogue";
import { daysLeft } from "./logic";

export interface OfferFilterState {
  query?: string;
  issuer?: string;        // "all" or exact issuer
  category?: string;      // "all" or exact category
  merchant?: string;      // "all" or exact merchant
  network?: string;       // "all" or network name (offer must allow it)
  sourceType?: string;    // "all" | bank | network | merchant | platform | upi
  channel?: string;       // "all" | online | offline
  verification?: string;  // "all" | verified | unverified | expired | under-review | source-changed
  expiry?: string;        // "all" | "7" | "30" | "none" (no end date stated)
  matchesOnly?: boolean;
  cardType?: string;      // "all" | "Credit" | "Debit" (from verified eligibility wording)
  verifiedOnly?: boolean;
  showExpired?: boolean;
}

export interface FilterCard { data: Record<string, any> }

/**
 * Canonical merchant key: case/punctuation/apostrophe-insensitive with
 * aliases ("Ixigo" === "ixigo", "Levi's Kids" === "Levis Kids",
 * "District Dining" === "Zomato District" === "District"). A sub-brand
 * stays distinct ("Levi's" !== "Levi's Kids").
 */
export function normalizeMerchantName(name: string): string {
  return canonicalMerchantName(name).replace(/[^a-z0-9]+/g, "");
}

/**
 * Merchant filter options with case-variant duplicates removed
 * (e.g. catalogue rows "Ixigo" + "ixigo" collapse to one "ixigo").
 * Display name = most frequent variant; ties prefer the all-lowercase
 * brand styling, then alphabetical, so the result is deterministic.
 */
export function merchantFilterOptions(offers: readonly { merchant: string }[]): string[] {
  const groups = new Map<string, Map<string, number>>();
  for (const o of offers ?? []) {
    const name = String(o.merchant ?? "").trim();
    if (!name) continue;
    const key = normalizeMerchantName(name);
    if (!groups.has(key)) groups.set(key, new Map());
    const variants = groups.get(key)!;
    variants.set(name, (variants.get(name) ?? 0) + 1);
  }
  return [...groups.values()].map((variants) =>
    [...variants.entries()].sort((a, b) =>
      b[1] - a[1]
      || Number(a[0] !== a[0].toLowerCase()) - Number(b[0] !== b[0].toLowerCase())
      || a[0].localeCompare(b[0]))[0]![0],
  ).sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase()));
}

export function filterCatalogueOffers(
  offers: CatalogueOffer[],
  f: OfferFilterState,
  cards: FilterCard[] = [],
  today?: string,
): CatalogueOffer[] {
  const q = (f.query ?? "").trim().toLowerCase();
  return (offers ?? []).filter((o) => {
    if (!f.showExpired && !isCatalogueLive(o, today)) return false;
    if (f.issuer && f.issuer !== "all" && o.issuer !== f.issuer) return false;
    if (f.category && f.category !== "all" && !categoryNamesMatch(o.category, f.category)) return false;
    if (f.merchant && f.merchant !== "all" && !merchantNamesMatch(o.merchant, f.merchant)) return false;
    if (f.sourceType && f.sourceType !== "all" && o.sourceType !== f.sourceType) return false;
    if (f.network && f.network !== "all") {
      // Effective networks include tier-wording restrictions (a Visa
      // Platinum offer with empty matchNetworks must not pass a
      // Mastercard filter). Truly unrestricted offers pass.
      const networks = offerNetworks(o);
      if (networks.length > 0
        && !networks.some((n) => n === normalizeCardNetwork(f.network))) return false;
    }
    if (f.channel && f.channel !== "all") {
      const oc = String(o.channel ?? "").toLowerCase();
      if (oc && oc !== "any" && oc !== "both" && oc !== f.channel) return false;
      if (o.onlineOnly && f.channel !== "online") return false;
      if (o.offlineOnly && f.channel !== "offline") return false;
    }
    if (f.verification && f.verification !== "all"
      && offerVerificationStatus(o, today) !== f.verification) return false;
    if (f.expiry && f.expiry !== "all") {
      if (f.expiry === "none") { if (o.validTill) return false; }
      else {
        const within = Number(f.expiry);
        if (!o.validTill) return false;
        const left = daysLeft(o.validTill, today);
        if (left < 0 || left > within) return false;
      }
    }
    if (f.cardType && f.cardType !== "all"
      && !offerCardTypes(o).includes(f.cardType as "Credit" | "Debit")) return false;
    if (f.verifiedOnly && offerVerificationStatus(o, today) !== "verified") return false;
    if (f.matchesOnly) {
      const active = cards.filter((c) => !c.data.archived && !c.data.inactive);
      if (!active.some((c) => catalogueMatchesCard(o, c.data))) return false;
    }
    if (q && !merchantNamesMatch(o.merchant, q)
      && !`${o.merchant} ${o.title} ${o.code} ${o.issuer} ${o.category} ${o.eligibleCards}`
        .toLowerCase().includes(q)) return false;
    return true;
  });
}
