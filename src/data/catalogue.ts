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
  /**
   * True when the source says spend must be strictly ABOVE minSpend
   * ("above ₹1,000", "more than ₹2,999"), so exactly minSpend does not
   * qualify. Absent = derive from title/terms wording when unambiguous
   * (see offerMinSpendExclusive); "minimum ₹1,000" / "₹1,000 and above"
   * stay inclusive.
   */
  minSpendExclusive?: boolean;
  maxBenefit: number | null;
  code: string;
  validFrom: string | null; // ISO yyyy-mm-dd, null = not stated on source
  validTill: string | null; // ISO yyyy-mm-dd, null = not stated on source
  emiOnly: boolean;
  /** card = specific card(s) only, bank = bank-wide, network = network-wide. */
  scope: "card" | "bank" | "network";
  /** When set, the user's card name must contain one of these (lowercase). */
  matchCardKeywords?: string[];
  /**
   * Structured tier/variant restriction (e.g. ["platinum", "select"] for
   * RuPay Platinum/Select). When absent, tier wording in eligibleCards /
   * terms is parsed instead — an unknown custom card whose name/tier
   * fields lack the tier never matches a tier-only offer.
   */
  matchTierKeywords?: string[];
  /**
   * Structured explicit card exclusions (e.g. ["cashback", "amazon pay"]).
   * When absent, exclusion clauses in eligibleCards / terms / exclusions
   * are parsed instead; either way a named excluded card never matches.
   */
  excludeCardKeywords?: string[];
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

/* ------------------------------------------------- merchant / category */
/** Lowercase, apostrophe-free text ("Levi's" -> "levis", "Live+" -> "live plus"). */
export function normalizeOfferText(value: unknown): string {
  return String(value ?? "")
    .toLowerCase()
    .replace(/[’‘`]/g, "'")
    .replace(/'/g, "")
    .replace(/&/g, " and ")
    .replace(/\+/g, " plus ")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}
const textTokens = (value: unknown): string[] =>
  normalizeOfferText(value).split(" ").filter(Boolean);

const MERCHANT_ALIASES: Record<string, string> = {
  // District is Zomato's going-out app; its dining section is listed as
  // "District", "District Dining" and "Zomato District" interchangeably.
  // A Zomato-only (delivery) offer is NOT aliased to District.
  "district dining": "district",
  "zomato district": "district",
  "district zomato": "district",
  "district by zomato": "district",
  "zomato district dining": "district",
  "district dining zomato": "district",
  "district app": "district",
  // Spacing/casing variants of the same merchant (sub-brands stay distinct:
  // "ajio" !== "ajio luxe", "amazon" !== "amazon pay").
  "book my show": "bookmyshow", "make my trip": "makemytrip",
  "clear trip": "cleartrip", "big basket": "bigbasket",
  "first cry": "firstcry", "health kart": "healthkart",
  "ease my trip": "easemytrip", "go ibibo": "goibibo",
  "ud chalo": "udchalo", "sony liv": "sonyliv",
  "jio hotstar": "jiohotstar", "tata cliq": "tatacliq",
  "ajio luxe": "ajio luxe", "kaya skin clinic": "kaya",
  "starbucks": "starbucks", "apollo 24 7": "apollo247",
  "gyftr": "gyftr", "gift tr": "gyftr",
};
const MERCHANT_GENERIC_TOKENS = new Set([
  "store", "stores", "india", "online", "app", "com", "in", "the",
]);

/**
 * Canonical merchant key for ONE merchant phrase (no "/" alternatives):
 * apostrophe variants collapse ("Levi's Kids" === "Levis Kids" ===
 * "Levi Kids"), District aliases collapse, generic suffixes drop.
 * A sub-brand stays distinct: "Levi's" !== "Levi's Kids",
 * "AJIO" !== "AJIO LUXE", "District" !== "District Movies".
 */
export function canonicalMerchantName(name: unknown): string {
  const toks = textTokens(name).map((t) => (t === "levi" ? "levis" : t));
  const joined = toks.join(" ");
  if (MERCHANT_ALIASES[joined]) return MERCHANT_ALIASES[joined]!;
  return toks.filter((t) => !MERCHANT_GENERIC_TOKENS.has(t)).join(" ");
}

/** Merchant match honouring "/" alternatives ("Zomato / District"). */
export function merchantNamesMatch(a: unknown, b: unknown): boolean {
  const alts = (v: unknown) => String(v ?? "").split(/[/|]/)
    .map(canonicalMerchantName).filter(Boolean);
  const left = alts(a);
  const right = new Set(alts(b));
  return left.some((x) => right.has(x));
}

const CATEGORY_ALIASES: Record<string, string> = {
  dining: "food", restaurant: "food", restaurants: "food",
  "food and dining": "food", "food dining": "food",
  grocery: "groceries", supermarket: "groceries", supermarkets: "groceries",
  bill: "bills", "bill payments": "bills", "bill payment": "bills",
  utility: "bills", utilities: "bills", recharge: "bills", recharges: "bills",
  "online shopping": "shopping", retail: "shopping",
  movie: "entertainment", movies: "entertainment", cinema: "entertainment",
  event: "entertainment", events: "entertainment",
  petrol: "fuel", diesel: "fuel",
  subscription: "subscriptions", ott: "subscriptions", streaming: "subscriptions",
  course: "education", courses: "education", learning: "education",
  clothing: "fashion", apparel: "fashion",
  electronic: "electronics", gadgets: "electronics",
  healthcare: "health", pharmacy: "health", medical: "health",
  flights: "travel", flight: "travel", hotels: "travel", hotel: "travel",
  airlines: "travel", airline: "travel",
  all: "all", any: "all", general: "all", other: "all", miscellaneous: "all",
  "food delivery": "food", "dining out": "food",
  "online grocery": "groceries", "grocery shopping": "groceries",
  "bill recharge": "bills", "utility bills": "bills",
  "movie tickets": "entertainment", "event tickets": "entertainment",
  "fuel station": "fuel", "fuel stations": "fuel", "petrol pump": "fuel",
  "home decor": "home", "home improvement": "home", furniture: "home",
  "health and wellness": "health", wellness: "health",
};

/** Canonical category key ("Dining" -> "food", "Grocery" -> "groceries"). */
export function canonicalCategoryName(category: unknown): string {
  const joined = textTokens(category).filter((t) => t !== "and").join(" ");
  return CATEGORY_ALIASES[joined] ?? joined;
}

/** Category match; an explicit all/any/other category matches any category. */
export function categoryNamesMatch(a: unknown, b: unknown): boolean {
  const x = canonicalCategoryName(a);
  const y = canonicalCategoryName(b);
  if (!x || !y) return false;
  return x === y || x === "all" || y === "all";
}

/**
 * Strict "above ₹X" minimum-spend semantics. Explicit flag wins; otherwise
 * derive from title/terms only when the wording tied to the stored amount
 * is unambiguous: "above/over/more than/exceed ₹X" is strict, while
 * "minimum ₹X", "at least ₹X" and "₹X and/or above" are inclusive and win
 * over a loose "above" in a headline.
 */
export function offerMinSpendExclusive(
  offer: Partial<Pick<CatalogueOffer, "minSpend" | "minSpendExclusive" | "title" | "terms" | "eligibleCards">>
    & { notes?: string; description?: string },
): boolean {
  if (typeof offer.minSpendExclusive === "boolean") return offer.minSpendExclusive;
  const min = Number(offer.minSpend ?? 0);
  if (!Number.isFinite(min) || min <= 0) return false;
  const text = [offer.title, offer.terms, offer.notes, offer.description]
    .filter(Boolean).join(". ").toLowerCase().replace(/,/g, "");
  const amt = `(?:₹|rs\\.?|inr)?\\s*${min}(?:\\.00)?\\b`;
  const inclusive = new RegExp(
    `\\b(?:min|minimum|at least|starting at|from)\\b[^.;]{0,40}?${amt}`
    + `|${amt}\\s*(?:\\+|(?:and|or|&)\\s+(?:above|more|higher)\\b)`,
  ).test(text);
  if (inclusive) return false;
  return new RegExp(
    `\\b(?:above|over|more than|greater than|exceeds?|exceeding)\\b[^.;]{0,60}?${amt}`,
  ).test(text);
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
  /** Optional tier/variant/segment data when the user/importer knows it
   *  (e.g. tier: "Visa Infinite", segment: "Corporate"). Tier-only offers
   *  match on name OR these fields; absent tier data never matches. */
  tier?: string;
  networkTier?: string;
  variant?: string;
  segment?: string;
  cardSegment?: string;
  category?: string;
  usage?: string;
  partner?: string;
  coBranded?: boolean;
  cobranded?: boolean;
  coBrand?: boolean | string;
  corporate?: boolean;
  isCorporate?: boolean;
  commercial?: boolean;
  business?: boolean;
  prepaid?: boolean;
  secured?: boolean;
  supplementary?: boolean;
  addOn?: boolean;
  /** Printed card expiry MM/YY when known; a card past its expiry month
   *  never matches an offer (blank = unknown, not treated as expired). */
  expiry?: string;
}

/* ------------------------------------------- eligibility parsing core */
// Explicit exclusions and tier restrictions live in verified wording
// (eligibleCards / terms / exclusions), not only in matchCardKeywords:
// "All SBI Credit Cards excluding … Cashback SBI Credit Card" must not
// match a Cashback SBI card, and "RuPay Platinum, Select & EKAA only"
// must not match an unknown custom RuPay card whose name lacks the tier.
// Parsing is conservative: product/channel exclusions ("gold coins",
// "RuPay UPI transactions", "EMI excluded") never exclude a card, and
// adjective "Select … Bank Credit Cards (eligible BINs)" is not a tier.

const parseText = (value: unknown): string => String(value ?? "")
  .toLowerCase()
  .replace(/[’‘`]/g, "'")
  .replace(/'/g, "")
  .replace(/&/g, " and ")
  .replace(/\+/g, " plus ")
  .replace(/\bco[-\s]?branded\b/g, "cobranded")
  .replace(/\bco[-\s]?brand\b/g, "cobrand")
  .replace(/\bnon[-\s]?corporate\b/g, "noncorporate")
  .replace(/\bmiles and more\b/g, "milesandmore")
  .replace(/[–—]/g, "-");

const parseTokens = (value: unknown): string[] =>
  parseText(value).replace(/[^a-z0-9]+/g, " ").split(" ").filter(Boolean);

const GENERIC_CARD_TOKENS = new Set([
  "bank", "card", "cards", "cardmember", "cardmembers", "cardholder",
  "cardholders", "consumer", "principal", "variant", "variants", "only",
  "eligible", "issued", "india", "indian", "all", "any", "other", "listed",
  "payment", "payments", "points", "reward", "super", "select", "selected",
  "the", "a", "an", "for", "on", "of", "and", "or", "with", "via", "using",
  "cash", "apply", "applies", "stated", "valid", "following", "bin", "bins",
  // Bank-name descriptor words, never required in the card name itself.
  "mahindra", "small", "finance", "national", "state", "baroda", "punjab",
  "south", "overseas", "union", "jammu", "kashmir",
]);
const TYPE_TOKENS = new Set(["credit", "debit", "charge", "prepaid"]);
const NETWORK_TOKENS = new Set([
  "visa", "mastercard", "rupay", "amex", "diners", "discover", "unionpay", "jcb",
]);
const SEGMENT_TOKEN_MAP: Record<string, string> = {
  corporate: "corporate", commercial: "corporate", business: "corporate",
  b2b: "corporate", prepaid: "prepaid", secured: "secured",
  cobranded: "cobranded", cobrand: "cobranded", network: "network",
  supplementary: "supplementary", addon: "addon", micro: "micro",
  svanidhi: "svanidhi", mcc: "mcc", nr: "nonresident",
  nonresident: "nonresident", student: "student",
};

type OfferTextLike = Partial<Pick<CatalogueOffer,
  "eligibleCards" | "terms" | "exclusions" | "issuer" | "matchBanks"
  | "matchNetworks" | "matchCardKeywords" | "matchTierKeywords"
  | "excludeCardKeywords">>;

interface ExclusionItem {
  raw: string;
  source?: "eligible" | "terms" | "structured";
  named: string[];
  segments: string[];
  types: ("Credit" | "Debit")[];
}
interface TierAlternative {
  tiers: string[];
  networks: string[];
  types: ("Credit" | "Debit")[];
  named: string[];
  unrestricted: boolean;
}

const bankTokenSet = (offer: OfferTextLike): Set<string> => {
  const out = new Set<string>();
  for (const v of [offer.issuer, ...(offer.matchBanks ?? [])]) {
    for (const t of parseTokens(v)) if (!GENERIC_CARD_TOKENS.has(t)) out.add(t);
  }
  return out;
};

const EXCLUSION_MARKER_RE =
  /\b(ineligible cards? include|exclusions? (?:include|includes)|excluding|excludes|except|excl\.?|not valid (?:on|for)|not applicable (?:on|for)|not eligible (?:on|for)|not for|excluded|not eligible|ineligible|not valid|not applicable|noncorporate)\b/g;
const AFTER_MARKERS = new Set([
  "excluding", "excludes", "except", "excl", "excl.", "not for",
  "ineligible cards include", "ineligible card include",
  "exclusions include", "exclusions includes",
  "exclusion include", "exclusion includes", "noncorporate",
]);

function exclusionClauseTexts(text: string, source: "eligible" | "terms"): string[] {
  const s = parseText(text);
  const clauses: string[] = [];
  const push = (clause: string) => {
    const c = clause.replace(/^[\s:,-]+/, "").replace(/\s+/g, " ").trim();
    if (!c || /^(apply|applies|stated)\b/.test(c)) return;
    if (source === "terms") {
      const toks = parseTokens(c);
      const cardContext = /\bcards?\b|cardmembers?|cardholders?/.test(c)
        || toks.some((t) => SEGMENT_TOKEN_MAP[t] || TYPE_TOKENS.has(t))
        || /\b(?:sbi|hdfc|icici|axis|kotak|amex|american express|visa|mastercard|rupay)\b/.test(c);
      if (!cardContext) return;
      // Product exclusions ("gold/silver coins, gift cards, milk…") are
      // not card exclusions unless a card segment/type is also named.
      if (/\b(products?|items?|categories|coins?|gift cards?|vouchers?|coupons?|insurance|diagnostics|events?|concerts?)\b/.test(c)
        && !toks.some((t) => SEGMENT_TOKEN_MAP[t] || TYPE_TOKENS.has(t))) return;
    }
    clauses.push(c);
  };
  for (const m of s.matchAll(EXCLUSION_MARKER_RE)) {
    const marker = m[1]!;
    const start = m.index ?? 0;
    const after = AFTER_MARKERS.has(marker)
      || /^(not valid|not applicable|not eligible) (on|for)$/.test(marker);
    if (marker === "noncorporate") { push("corporate"); continue; }
    if (after) {
      let clause = s.slice(start + marker.length).split(/[.;()]/)[0] ?? "";
      clause = clause.split(/\b(?:unless|where|when|during|in case of)\b/)[0] ?? "";
      clause = clause.replace(/\s+for\s+[a-z0-9 ]*$/, (tail) =>
        /\bcards?\b/.test(clause.slice(0, clause.length - tail.length)) ? "" : tail);
      push(clause);
    } else {
      const before = s.slice(0, start);
      const cut = Math.max(
        before.lastIndexOf("."), before.lastIndexOf(";"),
        before.lastIndexOf("("), before.lastIndexOf(":"),
      );
      push(before.slice(cut + 1));
    }
  }
  // Bare "not corporate/debit", "not network/corporate cards".
  for (const m of s.matchAll(/\bnot\s+(?=(?:network|corporate|commercial|business|debit|credit|prepaid|secured|cobranded|cobrand)\b)/g)) {
    const clause = s.slice((m.index ?? 0) + 4).split(/[.;()]/)[0] ?? "";
    push(clause);
  }
  return clauses;
}

const IGNORED_EXCLUSION_ITEM =
  /\b(transactions?|upi|emi|full swipe|netbanking|net banking|cash on delivery|card on delivery|cod|pos cash|online|offline|wallet|payment modes?|other payments?|products?|coins?|gift cards?|vouchers?|coupons?|insurance|diagnostics|taxes|tips|convenience fee|blackout|netbanking)\b/;

function parseExclusionItems(offer: OfferTextLike): ExclusionItem[] {
  const bankToks = bankTokenSet(offer);
  const items: ExclusionItem[] = [];
  const seen = new Set<string>();
  const addClause = (clause: string, source: "eligible" | "terms") => {
    for (const part of clause.split(/,|\/|&|\band\b/)) {
      const raw = part.replace(/\s+/g, " ").trim()
        .replace(/^(?:the|following|cards? include)\s+/, "")
        .replace(/\s+(?:only|valid|eligible)$/, "");
      if (!raw || seen.has(raw) || IGNORED_EXCLUSION_ITEM.test(raw)) continue;
      const toks = parseTokens(raw);
      if (!toks.length) continue;
      const segments = [...new Set(toks.map((t) => SEGMENT_TOKEN_MAP[t]).filter(Boolean) as string[])];
      if (/\badd on\b/.test(raw) && !segments.includes("addon")) segments.push("addon");
      if (/\bnon resident\b/.test(raw) && !segments.includes("nonresident")) segments.push("nonresident");
      const types: ("Credit" | "Debit")[] = [];
      if (toks.includes("credit") || toks.includes("charge")) types.push("Credit");
      if (toks.includes("debit")) types.push("Debit");
      const named = toks.filter((t) =>
        !GENERIC_CARD_TOKENS.has(t) && !TYPE_TOKENS.has(t)
        && !SEGMENT_TOKEN_MAP[t] && !bankToks.has(t)
        && t !== "add" && t !== "non" && t !== "resident");
      if (!named.length && !segments.length && !types.length) continue;
      seen.add(raw);
      items.push({ raw, named, segments, types, source });
    }
  };
  for (const c of exclusionClauseTexts(offer.eligibleCards ?? "", "eligible")) addClause(c, "eligible");
  for (const c of exclusionClauseTexts(offer.terms ?? "", "terms")) addClause(c, "terms");
  for (const c of exclusionClauseTexts(offer.exclusions ?? "", "terms")) addClause(c, "terms");
  for (const kw of offer.excludeCardKeywords ?? []) {
    const raw = parseText(kw).trim();
    if (raw && !seen.has(raw)) {
      seen.add(raw);
      items.push({ raw, named: parseTokens(kw), segments: [], types: [], source: "structured" });
    }
  }
  // A terms exclusion for a lower slab ("₹100 off on Visa Signature
  // (except Wings/CSK…)") must not globally exclude a variant the
  // eligibleCards list explicitly includes for the primary slab.
  const positiveEligible = new Set(parseTokens(stripExclusionClauses(offer.eligibleCards ?? "")));
  return items.filter((item) =>
    item.source !== "terms" || !item.named.length
    || !item.named.every((t) => positiveEligible.has(t)));
}

/** Explicit card exclusions parsed from verified wording (for QA/UI). */
export function offerCardExclusions(offer: OfferTextLike): string[] {
  return parsedOffer(offer).exclusions.map((i) => i.raw);
}

function stripExclusionClauses(text: string): string {
  return parseText(text)
    .replace(/\b(?:excluding|excludes|except|excl\.?|not valid (?:on|for)|not applicable (?:on|for)|not eligible (?:on|for)|not for|ineligible cards? include|exclusions? (?:include|includes))\b[^.;)]*/g, " ")
    .replace(/[^.;(]*\b(?:excluded|not eligible|ineligible)\b/g, " ")
    .replace(/\bnot\s+(?:network|corporate|commercial|business|debit|credit|prepaid|secured|cobranded|cobrand)\b[^.;)]*/g, " ")
    .replace(/\bnoncorporate\b/g, " ");
}

const TIER_PHRASES = [
  "world elite", "super premium", "world", "platinum", "select", "infinite",
  "signature", "titanium", "premium", "elite", "privilege", "priority",
  "premier", "classic", "gold", "ekaa", "rewards",
] as const;
const tiersIn = (text: string): string[] => {
  const s = ` ${parseText(text).replace(/[^a-z0-9]+/g, " ")} `;
  const found: string[] = [];
  for (const tier of TIER_PHRASES) {
    if (!s.includes(` ${tier} `)) continue;
    if (tier === "world" && found.includes("world elite") && !s.replace(" world elite ", " ").includes(" world ")) continue;
    if (tier === "premium" && found.includes("super premium")) continue;
    if (tier === "elite" && found.includes("world elite")
      && !s.replace(" world elite ", " ").includes(" elite ")) continue;
    found.push(tier === "super premium" ? "premium" : tier);
  }
  return [...new Set(found)];
};

/** "Select Kotak Bank Credit Cards" = selected BINs, not a Select tier;
 *  "Kotak Select Credit Cards" / "RuPay Select" / "Select & Platinum"
 *  keep the tier. */
function cleanSelectAdjective(text: string): string {
  return text
    .replace(/\b(?:select|selected)\s+(?=(?:cards?|bins?|products?|merchants?|retail|eligible|stores?)\b)/g, "")
    .replace(/^(?:select|selected)\s+(?=[a-z][^.;]*\b(?:bank|credit cards?|debit cards?)\b)/, "")
    .replace(/\b(?:select|selected)\s+(?=[a-z]+\s+bank\b)/g, "")
    .replace(/\bselect\s+retail\b/g, "retail");
}

function termsTierPhrase(terms: string): string {
  const s = parseText(terms);
  // "Axis Bank Visa Credit Cards (Classic, Gold, Platinum, Signature,
  // Rewards, Infinite; prepaid only)": tier list in the parenthetical
  // after the card phrase is still a tier restriction.
  for (const m of s.matchAll(/\b(visa|mastercard|rupay|amex)?[^.;]{0,60}?\bcards?\s*\(([^)]*)\)/g)) {
    const paren = cleanSelectAdjective(m[2] ?? "");
    if (tiersIn(paren).length && /[,/&]|\band\b/.test(paren)) {
      return `${m[1] ?? ""} ${paren}`.trim();
    }
  }
  const tierAlt = TIER_PHRASES.join("|");
  const re = new RegExp(
    `\\b(?:for|with|using|via|eligible|on)\\s+([^.;]{0,90}?\\b(?:${tierAlt})\\b[^.;]{0,160}?\\b(?:cards?|cardmembers?|cardholders?)\\b)`,
    "g",
  );
  for (const m of s.matchAll(re)) {
    const phrase = m[1] ?? "";
    if (/\bconsumer and corporate\b|\ball\b[^,]*\bcards?\b/.test(phrase)) continue;
    if (/\b(?:gift cards?|vouchers?|products?|brands?)\b/.test(phrase)) continue;
    // Adjective "select Kotak Bank Credit Cards" (selected BINs) is not a tier.
    if (!tiersIn(cleanSelectAdjective(phrase)).length) continue;
    return phrase;
  }
  return "";
}

function tierRestrictionText(offer: OfferTextLike): string {
  if (offer.matchTierKeywords?.length) return offer.matchTierKeywords.join(" or ");
  const positive = stripExclusionClauses(offer.eligibleCards ?? "");
  const parens = [...positive.matchAll(/\(([^)]*)\)/g)].map((m) => m[1] ?? "");
  const main = cleanSelectAdjective(positive.replace(/\([^)]*\)/g, " "));
  for (const paren of parens) {
    const p = cleanSelectAdjective(paren);
    if (/%/.test(p)) continue; // "(Platinum 15% OPD tier)" is a slab, not eligibility
    if (tiersIn(p).length && /[,/&]|\band\b|\bvariants?\b/.test(p)) return p;
  }
  if (tiersIn(main).length) return main;
  return termsTierPhrase(offer.terms ?? "");
}

function parseTierAlternatives(offer: OfferTextLike): TierAlternative[] {
  const restriction = tierRestrictionText(offer);
  if (!restriction || !tiersIn(restriction).length) return [];
  const bankToks = bankTokenSet(offer);
  // "Visa/Mastercard Gold" / "Visa/RuPay/Mastercard Platinum" expand to
  // one alternative per network sharing the tier.
  const expanded = parseText(restriction).replace(
    /\b(visa|mastercard|rupay|amex|diners)((?:\s*\/\s*(?:visa|mastercard|rupay|amex|diners))+)\s+(world elite|world|platinum|select|infinite|signature|titanium|premium|elite|classic|gold|ekaa)\b/g,
    (_m, first: string, rest: string, tier: string) =>
      [first, ...rest.split("/").map((x) => x.trim()).filter(Boolean)]
        .map((n) => `${n} ${tier}`).join(" or "),
  );
  const parts = expanded.split(/(,|;|&|\band\b|\bor\b|\/)/);
  const alts: TierAlternative[] = [];
  let separator = "";
  for (const part of parts) {
    if (/^(,|;|&|and|or|\/)$/.test(part.trim())) { separator = part.trim(); continue; }
    const segment = cleanSelectAdjective(part)
      .replace(/\b(?:eligible bins|select bins|variants per slab|issued in india|principal cardholders?|cards? only)\b/g, " ")
      .trim();
    if (!segment) continue;
    const toks = parseTokens(segment);
    const tiers = tiersIn(segment);
    const networks = [...new Set(toks.filter((t) => NETWORK_TOKENS.has(t)))];
    const types: ("Credit" | "Debit")[] = [];
    if (toks.includes("credit") || toks.includes("charge")) types.push("Credit");
    if (toks.includes("debit")) types.push("Debit");
    const tierToks = new Set(tiers.flatMap((t) => t.split(" ")));
    const named = toks.filter((t) =>
      !GENERIC_CARD_TOKENS.has(t) && !TYPE_TOKENS.has(t)
      && !NETWORK_TOKENS.has(t) && !tierToks.has(t) && !bankToks.has(t));
    const genericOnly = !tiers.length && !named.length;
    if (genericOnly && alts.length && separator !== "or") {
      // "Mastercard World and World Elite Credit and Debit Cards": the
      // trailing generic type segment merges into the previous alternative.
      const prev = alts[alts.length - 1]!;
      prev.types = [...new Set([...prev.types, ...types])];
      prev.networks = [...new Set([...prev.networks, ...networks])];
      continue;
    }
    alts.push({
      tiers, networks, types, named,
      unrestricted: genericOnly,
    });
  }
  // List inheritance: "Axis Visa Classic, Gold, Platinum … Infinite Credit
  // Cards" — later tiers inherit the network, earlier tiers the type.
  for (let i = 1; i < alts.length; i++) {
    const alt = alts[i]!;
    if (!alt.networks.length && alt.tiers.length && alts[i - 1]!.networks.length) {
      alt.networks = [...alts[i - 1]!.networks];
    }
  }
  const lastTyped = [...alts].reverse().find((a) => a.types.length);
  if (lastTyped) {
    for (const alt of alts) {
      if (!alt.types.length && alt.tiers.length) alt.types = [...lastTyped.types];
    }
  }
  return alts;
}

/** Tier/variant alternatives an offer is restricted to ([] = no tier restriction). */
export function offerTierAlternatives(offer: OfferTextLike): TierAlternative[] {
  return parsedOffer(offer).alts;
}

/** Effective networks: stated matchNetworks, else the union of tier-
 *  alternative networks when every alternative is network-bound. */
export function offerNetworks(offer: OfferTextLike): string[] {
  const stated = (offer.matchNetworks ?? []).map((n) => normalizeCardNetwork(n)).filter(Boolean);
  if (stated.length) return [...new Set(stated)];
  const alts = parsedOffer(offer).alts;
  if (alts.length && alts.every((a) => a.networks.length > 0)) {
    return [...new Set(alts.flatMap((a) => a.networks.map((n) => normalizeCardNetwork(n))))];
  }
  return [];
}

/** Base network from a network field that may carry its tier
 *  ("RuPay Platinum" -> "RuPay", "Mastercard World" -> "Mastercard"). */
export function normalizeCardNetwork(network: unknown, name?: unknown): string {
  const fromField = parseTokens(network);
  const pick = (toks: string[]): string => {
    if (toks.includes("visa")) return "Visa";
    if (toks.includes("mastercard")) return "Mastercard";
    if (toks.includes("rupay")) return "RuPay";
    if (toks.includes("amex") || (toks.includes("american") && toks.includes("express"))) return "Amex";
    if (toks.includes("diners")) return "Diners";
    if (toks.includes("discover")) return "Discover";
    if (toks.includes("unionpay")) return "UnionPay";
    if (toks.includes("jcb")) return "JCB";
    return "";
  };
  return pick(fromField) || pick(parseTokens(name));
}

interface ParsedOffer {
  exclusions: ExclusionItem[];
  alts: TierAlternative[];
  types: ("Credit" | "Debit")[];
}
const parsedOfferCache = new WeakMap<object, { sig: string; parsed: ParsedOffer }>();

function parsedOffer(offer: OfferTextLike): ParsedOffer {
  const sig = JSON.stringify([
    offer.eligibleCards, offer.terms, offer.exclusions, offer.issuer,
    offer.matchBanks, offer.matchNetworks, offer.matchCardKeywords,
    offer.matchTierKeywords, offer.excludeCardKeywords,
  ]);
  const hit = parsedOfferCache.get(offer as object);
  if (hit && hit.sig === sig) return hit.parsed;
  const exclusions = parseExclusionItems(offer);
  const parsed: ParsedOffer = {
    exclusions,
    alts: parseTierAlternatives(offer),
    types: baseOfferCardTypes(offer, exclusions),
  };
  parsedOfferCache.set(offer as object, { sig, parsed });
  return parsed;
}

function baseOfferCardTypes(
  offer: OfferTextLike,
  exclusions: ExclusionItem[],
): ("Credit" | "Debit")[] {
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
  let eligible = (["Credit", "Debit"] as const).filter((t) =>
    mentioned[t] ? (!ex[t] || main[t]) : false) as ("Credit" | "Debit")[];
  if (!eligible.length) {
    // Only an exclusion was stated ("Cards; debit excluded") -> the other type.
    if (ex.Credit && !ex.Debit) eligible = ["Debit"];
    else if (ex.Debit && !ex.Credit) eligible = ["Credit"];
    else eligible = ["Credit", "Debit"];
  }
  // Terms/exclusions may exclude a whole type even when eligibleCards is
  // generic or both-types ("Debit cards excluded" in terms). Subtype
  // exclusions ("co-brand credit cards excluded") do not remove the type.
  for (const item of exclusions) {
    if (item.named.length || item.segments.length) continue;
    eligible = eligible.filter((t) => !item.types.includes(t));
  }
  // Loose-wording guard: eligibleCards may be generic ("Visa Cards",
  // "HDFC Bank Cards") while the terms restrict the type ("valid on
  // Credit Cards only", "Debit Card transactions only"). A type stated
  // as the only eligible type in terms wins over generic eligibility;
  // it never widens a type eligibleCards already restricted.
  // Credit-only networks/issuers with generic wording: Amex and Diners
  // Club issue no debit cards in India, so "American Express Cards"
  // must not leak into the Debit filter (mobile FAIL: Amex/PVR).
  // Named premium credit variants with no type word (Kotak Luxe &
  // Insignia PVR cards) are likewise credit-only.
  if (eligible.length > 1 && !mentioned.Debit) {
    const issuerText = `${s} ${String(offer.issuer ?? "").toLowerCase()}`;
    if (/american express|\bamex\b|diners club/.test(issuerText)
      || /\b(?:luxe|insignia)\b/.test(s)) {
      eligible = ["Credit"];
    }
  }
  if (eligible.length > 1 && !(mentioned.Credit && mentioned.Debit)) {
    const terms = parseText([offer.terms, offer.exclusions].filter(Boolean).join(". "));
    const onlyType = (t: string) => new RegExp(
      `\\b${t} cards? (?:only|transactions? only|cardholders? only)\\b`
      + `|\\bonly (?:for|on|with|using) [^.;]{0,60}?\\b${t} cards?\\b`
      + `|\\bvalid (?:only )?(?:on|for) [^.;]{0,60}?\\b${t} cards?\\b[^.;]{0,20}?\\bonly\\b`,
    ).test(terms);
    const creditOnly = onlyType("credit") && !onlyType("debit");
    const debitOnly = onlyType("debit") && !onlyType("credit");
    if (creditOnly) eligible = ["Credit"];
    else if (debitOnly) eligible = ["Debit"];
  }
  return eligible;
}

/**
 * Card types an offer is restricted to, derived from its verified
 * eligibleCards wording plus whole-type exclusions in terms/exclusions.
 * "Credit Cards" (and no debit mention) means a debit card from the same
 * bank must NOT match — bank-name matching alone previously claimed
 * credit-card offers for debit cards (audit P0).
 * Both/neither mentioned = unrestricted by type.
 */
export function offerCardTypes(
  offer: Pick<CatalogueOffer, "eligibleCards">
    & Partial<Pick<CatalogueOffer, "terms" | "exclusions" | "issuer" | "matchBanks" | "excludeCardKeywords">>,
): ("Credit" | "Debit")[] {
  return parsedOffer(offer).types;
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

/* ------------------------------------------------------ card identity */
interface CardIdentity {
  nameText: string;
  nameTokens: Set<string>;
  identityTokens: Set<string>;
  bankTokens: Set<string>;
  networkBase: string;
  type: "Credit" | "Debit" | "Prepaid" | "";
}

function cardIdentity(card: CardLike): CardIdentity {
  const nameText = parseText(card.name).replace(/[^a-z0-9]+/g, " ").trim();
  const segmentText = [
    card.tier, card.networkTier, card.variant, card.segment,
    card.cardSegment, card.category, card.usage, card.partner,
    typeof card.coBrand === "string" ? card.coBrand : "",
  ].filter(Boolean).join(" ");
  const rawType = parseText(card.type);
  // Infer from the name when the type field is absent ("Classic Debit",
  // "PIXEL Play Credit Card"); a still-unknown type is not treated as a
  // wrong type (partial card records), but an explicit wrong type fails.
  const typeText = rawType || parseText([card.name, segmentText].filter(Boolean).join(" "));
  const type = /\b(?:credit|charge)\b/.test(typeText) ? "Credit"
    : /\bdebit\b/.test(typeText) ? "Debit"
    : /\bprepaid\b/.test(typeText) ? "Prepaid" : "";
  const identityTokens = new Set([
    ...parseTokens(card.name), ...parseTokens(segmentText),
    ...parseTokens(card.network), ...(type ? [type.toLowerCase()] : []),
  ]);
  return {
    nameText,
    nameTokens: new Set(parseTokens(card.name)),
    identityTokens,
    bankTokens: new Set([...parseTokens(card.bank), ...parseTokens(card.name)]),
    networkBase: normalizeCardNetwork(card.network, card.name),
    type,
  };
}

const COBRAND_PARTNERS = [
  "tata neu", "amazon pay", "indian oil", "marriott bonvoy", "milesandmore",
  "swiggy", "zomato", "flipkart", "paytm", "irctc", "vistara", "samsung",
  "cred", "jupiter", "epifi", "lic", "taj", "bookmyshow", "pvr", "inox",
  "eazydiner", "myntra", "ajio", "nykaa", "bigbasket", "blinkit", "zepto",
  "phonepe", "ola", "uber", "makemytrip", "yatra", "apollo", "bpcl", "hpcl",
  "air india", "marriott", "bonvoy",
];

function cardHasSegment(
  segment: string, offer: OfferTextLike, card: CardLike, id: CardIdentity,
): boolean {
  const toks = id.identityTokens;
  switch (segment) {
    case "corporate":
      return !!(card.corporate || card.isCorporate || card.commercial || card.business)
        || ["corporate", "commercial", "business", "b2b", "enterprise", "bizpower", "bizgrow"]
          .some((t) => toks.has(t));
    case "prepaid":
      return !!card.prepaid || id.type === "Prepaid" || toks.has("prepaid");
    case "secured":
      return !!card.secured || toks.has("secured")
        || (toks.has("fixed") && toks.has("deposit")) || toks.has("fd");
    case "cobranded":
      return !!(card.coBranded || card.cobranded || card.coBrand)
        || toks.has("cobranded") || toks.has("cobrand")
        || COBRAND_PARTNERS.some((p) =>
          p.includes(" ") || p === "milesandmore"
            ? ` ${id.nameText} `.includes(` ${p} `) || toks.has(p)
            : id.nameTokens.has(p));
    case "network": {
      if (toks.has("network")) return true;
      // Network cards are issued by another bank on the network brand
      // (e.g. Axis Amex vs an American Express-issued Platinum offer).
      const brand = normalizeCardNetwork(offer.issuer);
      return !!brand && id.networkBase === brand
        && ![...id.bankTokens].some((t) => normalizeCardNetwork(t) === brand)
        && !(brand === "Amex" && id.bankTokens.has("american") && id.bankTokens.has("express"));
    }
    case "supplementary": return !!card.supplementary || toks.has("supplementary");
    case "addon": return !!card.addOn || toks.has("addon")
      || (toks.has("add") && toks.has("on"));
    case "micro": return toks.has("micro");
    case "svanidhi": return toks.has("svanidhi");
    case "mcc": return toks.has("mcc");
    case "nonresident":
      return toks.has("nonresident") || toks.has("nr")
        || (toks.has("non") && toks.has("resident"));
    case "student": return toks.has("student");
    default: return toks.has(segment);
  }
}

function exclusionMatches(
  item: ExclusionItem, offer: OfferTextLike, card: CardLike, id: CardIdentity,
): boolean {
  if (!item.named.length && !item.segments.length) {
    return !!id.type && item.types.includes(id.type as "Credit" | "Debit");
  }
  const namedMatch = item.named.length > 0
    && item.named.every((t) => id.identityTokens.has(t));
  const segmentMatch = item.segments.some((seg) => cardHasSegment(seg, offer, card, id));
  if (!item.named.length) return segmentMatch;
  if (!item.segments.length) return namedMatch;
  // "CRED co-brand": the partner name itself proves the co-brand.
  if (item.segments.includes("cobranded")) return namedMatch;
  // "Tata Corporate": both the name and the segment must be present, so a
  // consumer Tata Neu card and an unrelated corporate card stay eligible.
  return namedMatch && segmentMatch;
}

const BANK_ALIASES: Record<string, string[]> = {
  sbi: ["sbi", "state bank of india", "state bank"],
  bobcard: ["bobcard", "bank of baroda", "bob"],
  bob: ["bob", "bank of baroda", "bobcard"],
  pnb: ["pnb", "punjab national bank", "punjab national"],
  "yes bank": ["yes bank", "yesbank"],
  yesbank: ["yesbank", "yes bank"],
  amex: ["amex", "american express"],
  "american express": ["american express", "amex"],
  stanchart: ["stanchart", "standard chartered", "scb"],
  scb: ["scb", "standard chartered", "stanchart"],
  "standard chartered": ["standard chartered", "stanchart", "scb"],
  sib: ["sib", "south indian bank", "south indian"],
  "south indian": ["south indian", "south indian bank", "sib"],
  "j k": ["j k", "jammu and kashmir", "jk"],
  au: ["au", "au small finance", "au bank"],
  idfc: ["idfc", "idfc first"],
  "union bank": ["union bank", "union bank of india"],
  iob: ["iob", "indian overseas bank", "indian overseas"],
  "indian overseas": ["indian overseas", "indian overseas bank", "iob"],
};

function bankMatches(offer: CatalogueOffer, id: CardIdentity): boolean {
  if (!offer.matchBanks.length) return true;
  return offer.matchBanks.some((keyword) => {
    const key = parseText(keyword).replace(/[^a-z0-9]+/g, " ").trim();
    const phrases = BANK_ALIASES[key] ?? [key];
    return phrases.some((phrase) =>
      phrase.split(" ").every((t) => id.bankTokens.has(t)));
  });
}

function tierSatisfied(tier: string, id: CardIdentity): boolean {
  const toks = id.identityTokens;
  const hasPhrase = (phrase: string) => phrase.split(" ").every((t) => toks.has(t));
  switch (tier) {
    case "premium":
      return ["premium", "platinum", "signature", "infinite", "world",
        "elite", "privilege", "select", "ekaa"].some((t) => toks.has(t));
    case "elite": return toks.has("elite");
    case "world": return toks.has("world");
    case "world elite": return hasPhrase("world elite");
    default: return hasPhrase(tier);
  }
}

function tierAlternativeMatches(
  alt: TierAlternative, offer: OfferTextLike, card: CardLike, id: CardIdentity,
): boolean {
  if (alt.networks.length
    && !alt.networks.some((n) => normalizeCardNetwork(n) === id.networkBase)) return false;
  if (alt.types.length && (id.type === "Credit" || id.type === "Debit")
    && !alt.types.includes(id.type)) return false;
  if (alt.tiers.length && !alt.tiers.some((t) => tierSatisfied(t, id))) return false;
  if (alt.named.length && !alt.named.every((t) =>
    id.identityTokens.has(t)
    || (["corporate", "commercial", "business", "b2b"].includes(t)
      && cardHasSegment("corporate", offer, card, id)))) return false;
  return true;
}

/**
 * Consumer vs business/corporate scope stated positively in
 * eligibleCards. "Visa Consumer Debit/Credit", "Retail Credit Cards" and
 * "Personal Cards" never match a business/corporate card (Business
 * Regalia, BizPower…), and "Business/Corporate Cards" never match a
 * consumer card — unless the wording names both sides ("Consumer,
 * Corporate & Network Cards"). Exclusion clauses are stripped first, so
 * "(corporate excluded)" is handled by the exclusion parser, not here.
 */
function segmentScopeMatches(offer: CatalogueOffer, card: CardLike, id: CardIdentity): boolean {
  const positive = stripExclusionClauses(offer.eligibleCards ?? "");
  const consumerSide = /\b(consumer|retail|personal)\b/.test(positive);
  const businessSide = /\b(business|corporate|commercial|b2b)\b/.test(positive);
  if (consumerSide === businessSide) return true; // both or neither stated
  const isBusiness = cardHasSegment("corporate", offer, card, id);
  return businessSide ? isBusiness : !isBusiness;
}

/** Printed MM/YY expiry in the past (blank/unknown never counts). */
function cardExpiryPassed(card: CardLike): boolean {
  const m = /^(\d{2})\/(\d{2})$/.exec(String(card.expiry ?? "").trim());
  if (!m) return false;
  const month = Number(m[1]);
  if (month < 1 || month > 12) return false;
  return new Date(2000 + Number(m[2]), month, 0, 23, 59, 59) < new Date();
}

/**
 * Does this catalogue offer plausibly apply to one of the user's cards?
 * Bank + network must be established and an explicit wrong card type
 * never matches (type is inferred from the name when absent; a network
 * field carrying its
 * tier, e.g. "RuPay Platinum", still counts as RuPay). Explicit named /
 * segment exclusions in eligibleCards/terms/exclusions always win, and
 * tier-only wording requires the tier in the card name/tier fields —
 * an unknown custom card never matches a tier-only offer.
 */
export function catalogueMatchesCard(offer: CatalogueOffer, card: CardLike): boolean {
  if (cardExpiryPassed(card)) return false;
  const id = cardIdentity(card);
  const parsed = parsedOffer(offer);
  const bankOk = bankMatches(offer, id);
  const networkOk = offer.matchNetworks.length === 0
    || offer.matchNetworks.some((n) => normalizeCardNetwork(n) === id.networkBase);
  if (!bankOk || !networkOk) return false;
  const types = parsed.types;
  if (!types.length) return false;
  if (id.type === "Prepaid") {
    if (!/\bprepaid\b/.test(stripExclusionClauses(offer.eligibleCards))) return false;
  } else if (id.type && types.length === 1 && id.type !== types[0]) {
    return false;
  } else if (id.type && !types.includes(id.type)) {
    return false;
  }
  if (parsed.exclusions.some((item) => exclusionMatches(item, offer, card, id))) {
    return false;
  }
  if (!segmentScopeMatches(offer, card, id)) return false;
  if (offer.matchCardKeywords?.length) {
    // Token-boundary phrase match: keyword "live" must not match "Olivera".
    return offer.matchCardKeywords.some((kw) =>
      parseTokens(kw).every((t) => id.identityTokens.has(t)));
  }
  if (parsed.alts.length
    && !parsed.alts.some((alt) => tierAlternativeMatches(alt, offer, card, id))) {
    return false;
  }
  return true;
}
