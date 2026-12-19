// ============================================================================
// VERIFIED REAL-OFFER CATALOGUE — TYPES + PURE HELPERS
// ----------------------------------------------------------------------------
// The offer data itself lives in catalogueData.ts (a lazily-loaded chunk,
// dynamically imported by App on mount so first paint never waits on it).
// This module stays in the initial bundle: types plus the pure matching /
// live / status / latest-date helpers every screen needs. Remote Supabase
// offers, when published by an admin, take precedence over the bundled
// array. Expired offers are hidden by date logic (see `isCatalogueLive`).
// ============================================================================

export type DiscountType =
  | "percent"        // % off, optionally capped by maxBenefit
  | "flat"           // flat ₹ off
  | "cashbackPercent"
  | "cashbackFlat"
  | "bogo"           // buy-one-get-one (value depends on ticket price)
  | "waiverPercent"; // e.g. fuel surcharge waiver

/**
 * Verification lifecycle (spec §11). "verified" requires an official source
 * + a last-verified date; expiry is always derived from validTill so an
 * offer can never stay "verified" past its end date.
 */
export type VerificationStatus =
  | "verified" | "unverified" | "expired" | "under-review" | "source-changed";

export interface CatalogueOffer {
  id: string;
  merchant: string;
  category: string;
  title: string;
  /** Full human-readable terms exactly as verified (tiers, exclusions…). */
  terms: string;
  issuer: string;
  /** Bank-name keywords used to match the user's own cards. */
  matchBanks: string[];
  /** Card networks that qualify (empty = network not restricted). */
  matchNetworks: string[];
  eligibleCards: string;
  discountType: DiscountType;
  discountValue: number;
  /** True when the official wording is "up to X%" — savings are a ceiling. */
  upTo: boolean;
  minSpend: number | null;
  maxBenefit: number | null;
  code: string;
  validFrom: string | null; // ISO yyyy-mm-dd, null = not stated on source
  validTill: string | null; // ISO yyyy-mm-dd, null = not stated on source
  emiOnly: boolean;
  /** card = specific card(s) only, bank = bank-wide, network = network-wide. */
  scope: "card" | "bank" | "network";
  /** When set, the user's card name must contain one of these (lowercase). */
  matchCardKeywords?: string[];
  sourceType: "bank" | "network" | "merchant" | "platform" | "upi";
  /** Days/timing restriction if stated, else "". */
  timing: string;
  /** false = shown with an "Unverified" label (admin/user-submitted). */
  verified: boolean;
  sourceUrl: string;
  lastVerified: string; // ISO yyyy-mm-dd
  /**
   * Optional explicit verification lifecycle. Absent on the bundled
   * verified catalogue (derived as "verified" from sourceUrl +
   * lastVerified); admin/user-submitted offers may carry
   * "unverified" / "under-review" / "source-changed". Expiry still wins:
   * see offerVerificationStatus.
   */
  status?: VerificationStatus;
  /** Optional channel restriction when the source states one. */
  channel?: "online" | "offline" | "any";
  /** Ultimate research model (§9): present when research-verified. */
  merchantId?: string;
  confidence?: number;
  version?: number;
  evidence?: string;
  exclusions?: string;
  onlineOnly?: boolean;
  offlineOnly?: boolean;
  /** Provenance for Finder badges: bundled/admin catalogue (default),
   *  the user's private personal offer, or an approved community offer. */
  origin?: "catalogue" | "personal" | "community";
}

export const CATALOGUE_VERIFIED_ON = "2026-12-18";

/**
 * Latest lastVerified date across a catalogue (ISO yyyy-mm-dd). Banners must
 * use this instead of CATALOGUE_VERIFIED_ON so newly verified offers never
 * leave the header date stale. Callers pass the loaded catalogue explicitly
 * (the data chunk is lazy, so there is no bundled default to reference);
 * falls back to the seed date when empty / not yet loaded.
 */
export function latestCatalogueVerifiedOn(
  offers: readonly { lastVerified?: string }[] = [],
): string {
  const dates = offers
    .map((o) => o.lastVerified ?? "")
    .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))
    .sort();
  return dates.length ? dates[dates.length - 1]! : CATALOGUE_VERIFIED_ON;
}


/** Local-date ISO (yyyy-mm-dd) — avoids the UTC off-by-one in IST mornings. */
export function localTodayISO(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * An offer is live when today is inside its stated window. A null end date
 * means the source did not state one — treated as live but flagged in the UI
 * as "no end date stated", never presented as open-ended.
 */
export function isCatalogueLive(offer: CatalogueOffer, today = localTodayISO()): boolean {
  if (offer.validFrom && today < offer.validFrom) return false;
  if (offer.validTill && today > offer.validTill) return false;
  return true;
}

/**
 * Verification status for display/filtering. Rules, in order:
 *  1. Past validTill => "expired" (date logic always wins, even over an
 *     explicit status — a stale "verified" must never survive its end date).
 *  2. An explicit `status` on the offer.
 *  3. Derived: sourceUrl + lastVerified (or verifiedOn) and not flagged
 *     verified:false => "verified"; otherwise "unverified".
 * All bundled offers derive "verified" inside their validity window.
 */
export function offerVerificationStatus(
  offer: Partial<CatalogueOffer> & { verifiedOn?: string },
  today = localTodayISO(),
): VerificationStatus {
  if (offer.validTill && today > offer.validTill) return "expired";
  if (offer.status) return offer.status;
  const verifiedOn = offer.lastVerified || offer.verifiedOn;
  if (offer.sourceUrl && verifiedOn && offer.verified !== false) return "verified";
  return "unverified";
}

export interface CardLike {
  bank?: string;
  network?: string;
  name?: string;
  type?: string;
}

/**
 * Card types an offer is restricted to, derived from its verified
 * eligibleCards wording. "Credit Cards" (and no debit mention) means a
 * debit card from the same bank must NOT match — bank-name matching alone
 * previously claimed credit-card offers for debit cards (audit P0).
 * Both/neither mentioned = unrestricted by type.
 */
export function offerCardTypes(offer: Pick<CatalogueOffer, "eligibleCards">): ("Credit" | "Debit")[] {
  const s = String(offer.eligibleCards ?? "").toLowerCase();
  // Charge cards (e.g. Amex Platinum/Gold Charge) are credit-side: they
  // are never debit cards, so "Charge Cards" wording is Credit-only.
  const mentioned = { Credit: /credit|charge cards?\b/.test(s), Debit: /debit/.test(s) };
  // A type named only inside an exclusion is excluded, whichever side of
  // the list the exclusion word sits: "not corporate/debit",
  // "corporate/debit/business excluded", "Debit Cards not eligible",
  // "credit cards excluded" (QA 2026-12-19: the old not-before-debit-only
  // check let live ICICI/Canara credit offers match debit cards).
  // "not stated" is not an exclusion ("credit/debit tier not stated").
  const excluded = (type: "Credit" | "Debit") => {
    const t = type.toLowerCase();
    return new RegExp(`\\b(?:not|no|excluding|excl\\.?|ineligible)\\b[^.;)]*\\b${t}\\b`).test(s)
      || new RegExp(`\\b${t}\\b[^.;)]*\\b(?:excluded|not eligible|ineligible|not valid|not applicable)\\b`).test(s);
  };
  const ex = { Credit: excluded("Credit"), Debit: excluded("Debit") };
  // Main-subject type (named before any exclusion marker, e.g. "All SBI
  // Credit Cards excluding Corporate… Credit Cards") stays eligible even
  // though a subtype of it is excluded.
  const head = s.split(/[;().]/)[0] ?? "";
  const headExclusion = head.search(/\b(?:not|no|excluding|excl\.?|ineligible|excluded)\b/);
  const headMain = headExclusion >= 0 ? head.slice(0, headExclusion) : head;
  const main = { Credit: /\bcredit\b|charge cards?\b/.test(headMain), Debit: /\bdebit\b/.test(headMain) };
  const eligible = (["Credit", "Debit"] as const).filter((t) =>
    mentioned[t] ? (!ex[t] || main[t]) : false);
  if (eligible.length > 0) return [...eligible];
  // Only an exclusion was stated ("Cards; debit excluded") -> the other type.
  if (ex.Credit && !ex.Debit) return ["Debit"];
  if (ex.Debit && !ex.Credit) return ["Credit"];
  return ["Credit", "Debit"];
}

/**
 * Day/date-window restrictions stated in `timing` (e.g. "Every Sunday",
 * "Book Fri–Sun", "1st–25th of every month"). Unknown wording is treated
 * as unrestricted but must be shown in terms; known patterns are enforced
 * so the finder never counts a Sunday-only offer on a Tuesday.
 */
export function offerTimingAllows(offer: Pick<CatalogueOffer, "timing">, today = localTodayISO()): boolean {
  const t = String(offer.timing ?? "").toLowerCase();
  if (!t) return true;
  const d = new Date(`${today}T00:00:00`);
  const dow = d.getDay(); // 0 Sun .. 6 Sat
  if (/every sunday|sundays? only|on sundays/.test(t)) return dow === 0;
  if (/fri\s*[–-]\s*sun|friday to sunday/.test(t)) return dow === 5 || dow === 6 || dow === 0;
  const range = t.match(/(\d{1,2})(?:st|nd|rd|th)?\s*[–-]\s*(\d{1,2})(?:st|nd|rd|th)?\s*(?:of (?:every|the) month|monthly)/);
  if (range) { const day = d.getDate(); return day >= Number(range[1]) && day <= Number(range[2]); }
  return true;
}

/** Does this catalogue offer plausibly apply to one of the user's cards? */
export function catalogueMatchesCard(offer: CatalogueOffer, card: CardLike): boolean {
  const bank = String(card.bank ?? "").toLowerCase();
  const network = String(card.network ?? "").toLowerCase();
  const bankOk = offer.matchBanks.length === 0
    || offer.matchBanks.some((k) => bank.includes(k));
  const networkOk = offer.matchNetworks.length === 0
    || offer.matchNetworks.some((n) => network === n.toLowerCase());
  // Card-specific offers (e.g. PIXEL Play, Amex Platinum) also require the
  // card name to match, so they never appear for the wrong card.
  // Type restriction from verified eligibility wording (credit vs debit).
  const cardType = String(card.type ?? "");
  if ((cardType === "Credit" || cardType === "Debit") && !offerCardTypes(offer).includes(cardType)) return false;
  if (offer.matchCardKeywords && offer.matchCardKeywords.length > 0) {
    const name = String(card.name ?? "").toLowerCase();
    if (!offer.matchCardKeywords.some((k) => name.includes(k))) return false;
  }
  // RuPay/Amex network offers match on network alone; bank offers need the
  // bank, and the network too when the offer restricts it (e.g. Axis Visa).
  if (offer.matchBanks.length === 0) return networkOk;
  return bankOk && networkOk;
}
