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
/** Preferred display styling when catalogue rows disagree on casing. */
const MERCHANT_DISPLAY: Record<string, string> = {
  ajioluxe: "AJIO Luxe", oppo: "OPPO", kaya: "Kaya", avis: "Avis",
  ixigo: "ixigo", gyftr: "GyFTR", tatacliq: "Tata CLiQ",
};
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
  return [...groups.entries()].map(([key, variants]) =>
    MERCHANT_DISPLAY[key] ?? [...variants.entries()].sort((a, b) =>
      b[1] - a[1]
      || Number(a[0] !== a[0].toLowerCase()) - Number(b[0] !== b[0].toLowerCase())
      || a[0].localeCompare(b[0]))[0]![0],
  ).sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase()));
}

/**
 * Duplicate catalogue rows count once everywhere (Home matched/live
 * counts, Offers list, Best Deals, Finder): same id, or the same
 * merchant+issuer+title+validTill+benefit under a different id (bundled
 * vs remote vs admin copy). The live/verified/most-recently-verified
 * copy wins, so an expired duplicate never shadows its live twin and a
 * live duplicate never appears twice.
 */
export function catalogueDuplicateKey(o: CatalogueOffer): string {
  const norm = (v: unknown) => String(v ?? "").trim().toLowerCase().replace(/\s+/g, " ");
  return [
    normalizeMerchantName(o.merchant ?? ""), norm(o.issuer), norm(o.title),
    o.validTill ?? "", o.discountType, o.discountValue, o.minSpend ?? "", o.maxBenefit ?? "",
    norm(o.eligibleCards), norm(o.channel), norm(o.code),
  ].join("|");
}
export function dedupeCatalogueOffers(
  offers: readonly CatalogueOffer[], today?: string,
): CatalogueOffer[] {
  const rank = (o: CatalogueOffer) =>
    (isCatalogueLive(o, today) ? 4 : 0)
    + (offerVerificationStatus(o, today) === "verified" ? 2 : 0)
    + (o.verified ? 1 : 0);
  const byId = new Map<string, CatalogueOffer>();
  const byKey = new Map<string, CatalogueOffer>();
  const out: CatalogueOffer[] = [];
  for (const o of offers ?? []) {
    if (!o) continue;
    const prev = (o.id && byId.get(o.id)) || byKey.get(catalogueDuplicateKey(o));
    if (prev) {
      const better = rank(o) > rank(prev)
        || (rank(o) === rank(prev) && String(o.lastVerified ?? "") > String(prev.lastVerified ?? ""));
      if (better) {
        out[out.indexOf(prev)] = o;
        if (o.id) byId.set(o.id, o);
        byKey.set(catalogueDuplicateKey(o), o);
      }
      continue;
    }
    out.push(o);
    if (o.id) byId.set(o.id, o);
    byKey.set(catalogueDuplicateKey(o), o);
  }
  return out;
}

const ISSUER_CANON: Record<string, string> = {
  hsbc: "hsbc", "hsbc india": "hsbc", "hsbc bank": "hsbc",
  yes: "yes bank", "yes bank": "yes bank",
  amex: "american express", "american express india": "american express",
  "standard chartered india": "standard chartered",
  "dbs bank india": "dbs bank", bob: "bank of baroda", bobcard: "bank of baroda",
  hdfc: "hdfc bank", icici: "icici bank", axis: "axis bank",
  kotak: "kotak mahindra bank", "kotak bank": "kotak mahindra bank",
  idfc: "idfc first bank", pnb: "punjab national bank",
  sbi: "sbi card", "state bank of india": "sbi card",
};
const canonIssuer = (v: string): string => {
  const norm = String(v ?? "").trim().toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  return ISSUER_CANON[norm] ?? norm;
};
/** Issuer filter match: canonical variants and multi-bank "A / B"
 *  issuers match either side — duplicate bank tabs/filters came from
 *  exact-string issuer comparison. */
export function issuerMatches(offerIssuer: string, filterIssuer: string): boolean {
  const wanted = canonIssuer(filterIssuer);
  return String(offerIssuer ?? "").split("/").some((part) => canonIssuer(part) === wanted);
}

export function filterCatalogueOffers(
  offers: CatalogueOffer[],
  f: OfferFilterState,
  cards: FilterCard[] = [],
  today?: string,
): CatalogueOffer[] {
  const q = (f.query ?? "").trim().toLowerCase();
  // Asking for verification="expired" explicitly shows expired offers;
  // otherwise the showExpired toggle alone governs them. (Before, the
  // Expired verification filter could never return anything.)
  const showExpired = !!f.showExpired || f.verification === "expired";
  // Duplicate rows count once HERE too, not only at the catalogue
  // source: same id or exact-duplicate content under a different id
  // (bundled vs remote vs admin copy) is one offer in every list.
  const seenIds = new Set<string>();
  const seenKeys = new Set<string>();
  return (offers ?? []).filter((o) => {
    if (!o) return false;
    const key = catalogueDuplicateKey(o);
    if ((o.id && seenIds.has(o.id)) || seenKeys.has(key)) return false;
    if (o.id) seenIds.add(o.id);
    seenKeys.add(key);
    if (!showExpired && !isCatalogueLive(o, today)) return false;
    if (f.issuer && f.issuer !== "all" && !issuerMatches(o.issuer, f.issuer)) return false;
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
      // Expired (past printed MM/YY month) cards never match offers.
      const now = new Date();
      const expired = (d: Record<string, any>) => {
        const m = /^(\d{2})\/(\d{2})$/.exec(String(d.expiry ?? ""));
        return !!m && new Date(2000 + Number(m[2]), Number(m[1]), 0, 23, 59, 59) < now;
      };
      const active = cards.filter((c) => !c.data.archived && !c.data.inactive && !expired(c.data));
      if (!active.some((c) => catalogueMatchesCard(o, c.data))) return false;
    }
    if (q && !merchantNamesMatch(o.merchant, q)
      && !`${o.merchant} ${o.title} ${o.code} ${o.issuer} ${o.category} ${o.eligibleCards}`
        .toLowerCase().includes(q)) return false;
    return true;
  });
}
