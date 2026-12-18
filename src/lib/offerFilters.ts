// Combined catalogue-offer filtering (audit P1): every filter must work
// together (AND), and "matches my cards" may only claim eligibility that
// catalogueMatchesCard actually establishes (bank + network + card type +
// card-name keywords). Pure + unit-checked in scripts/check.mjs.
import {
  catalogueMatchesCard, isCatalogueLive, offerVerificationStatus,
  type CatalogueOffer,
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
  showExpired?: boolean;
}

export interface FilterCard { data: Record<string, any> }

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
    if (f.category && f.category !== "all" && o.category !== f.category) return false;
    if (f.merchant && f.merchant !== "all" && o.merchant !== f.merchant) return false;
    if (f.sourceType && f.sourceType !== "all" && o.sourceType !== f.sourceType) return false;
    if (f.network && f.network !== "all") {
      // Empty matchNetworks = network not restricted, so it passes.
      if (o.matchNetworks.length > 0
        && !o.matchNetworks.some((n) => n.toLowerCase() === f.network!.toLowerCase())) return false;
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
    if (f.matchesOnly) {
      const active = cards.filter((c) => !c.data.archived && !c.data.inactive);
      if (!active.some((c) => catalogueMatchesCard(o, c.data))) return false;
    }
    if (q && !`${o.merchant} ${o.title} ${o.code} ${o.issuer} ${o.category} ${o.eligibleCards}`
      .toLowerCase().includes(q)) return false;
    return true;
  });
}
