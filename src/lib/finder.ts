// ============================================================================
// Best Card Finder engine (master spec §12) — pure, testable, no React.
// ----------------------------------------------------------------------------
// Given a purchase (amount + optional merchant/category/channel/fee), rank
// every way the user can pay: each saved card (with its single best matching
// catalogue offer), each matching gift card, and each matching coupon.
//
// NO DOUBLE-COUNTING — the rules that keep the maths honest:
//  * Per card, only the single best catalogue offer counts (offers are never
//    summed — banks do not stack two instant discounts on one transaction).
//  * A coupon discount comes only from a coupon in the user's wallet that
//    matches the merchant/category. The single best such coupon may stack
//    on a card option (reason says to check stacking terms) and is also
//    listed standalone; it is counted once within any one option.
//  * A gift card's balance is money the user already owns, so spending it is
//    NOT a saving. giftCardValue reduces finalPayable, but netSavings for a
//    gift-card option is only the purchase discount realised on the part
//    spent (proportional to face value vs purchase price, when known).
//  * Reward value uses only user-entered rates on the card record
//    (baseRewardPercent, points-per-rupee × ₹/point, or rewardPoints ×
//    rewardRate). Nothing is assumed about a bank's reward programme;
//    rewardRate (₹/point) alone is not an earn rate and yields 0.
//  * Caps and minimum spends come from offerBenefit (src/lib/logic.ts).
//  * No merchant named => merchant-specific offers/coupons/promos never
//    apply, even on a category match. Only explicit any/all/generic-
//    merchant offers plus the card's entered reward rate count, so
//    category tiles and category insights stay honest.
//  * A flat ₹ benefit with minSpend null is conditional, never
//    guaranteed (fixed amount needs min-spend/product evidence);
//    percent scales with the basket and is capped, so a verified,
//    merchant-matched, non-"up to" percent stays guaranteed.
//
// DEFINITIONS (per option):
//  gross          purchase amount before anything
//  finalPayable   max(0, gross - instantDiscount - couponDiscount
//                        - giftCardValue + fees)
//  netSavings     card/coupon: gross - finalPayable + cashback + rewardValue
//                 gift card:   giftCardDiscountRealised only (see above)
//  guaranteed     instant discount (unless BOGO / "up to") + coupon discount
//                 + gift-card discount already realised at purchase.
//                 UNVERIFIED offers are never guaranteed (see below).
//  conditional    cashback (paid later, terms apply — never instant) +
//                 unverified-offer value
//  estimated      reward value + BOGO/"up to" instant discount
//  identity       guaranteed + conditional + estimated - fees - GST on fees
//                 = netSavings (card/UPI options)
// Cashback and reward value do not reduce finalPayable (they arrive later /
// as points); they are added to netSavings under their own labels.
//
// Phase 4 ("Find Your Smartest Payment") extends this same engine:
//  * GST on payment fees (FinderInput.gstPercentOnFees, user-entered).
//  * UPI options ONLY for cards the user marked UPI-linked (data.upiLinked);
//    EMI-only offers are incompatible with UPI and with debit cards and are
//    excluded there, never silently applied.
//  * Saved platform/manual promos (opts.savedOffers) as their own options;
//    unverified ones count as conditional, never guaranteed. Saved copies
//    of catalogue offers are skipped (already represented via the card).
//  * Payment-method filter (input.methods) and winner/category helpers.
// ============================================================================

import {
  canonicalCategoryName, catalogueMatchesCard, categoryNamesMatch,
  isCatalogueLive, localTodayISO, merchantNamesMatch, offerCardTypes,
  offerMinSpendExclusive, offerTimingAllows, type CatalogueOffer,
} from "../data/catalogue";
import { daysLeft, emiCost, isUnconfirmedSampleCard, offerBenefit, walletBalanceSummary } from "./logic";

export type PaymentMethodKind = "card" | "upi" | "giftcard" | "coupon" | "offer";

export interface FinderInput {
  amount: number;
  merchant?: string;
  category?: string;
  channel?: "online" | "offline" | "any";
  /** Convenience / payment fee charged for paying by card, ₹. */
  fee?: number;
  /** GST % charged on the fee (user-entered; 0 = none assumed). */
  gstPercentOnFees?: number;
  /** Restrict to these payment methods (default: all the user has). */
  methods?: PaymentMethodKind[];
  /** Optional EMI terms to net interest/fees against an EMI-only offer.
   *  Without these, EMI value stays conditional with interest excluded. */
  emi?: { months: number; annualRatePercent: number; processingFee?: number; gstPercentOnFees?: number; noCost?: boolean };
}

export interface FinderOption {
  id: string;
  kind: PaymentMethodKind;
  label: string;
  sublabel?: string;
  gross: number;
  instantDiscount: number;
  couponDiscount: number;
  cashback: number;
  rewardValue: number;
  giftCardValue: number;
  giftCardDiscountRealised: number;
  fees: number;
  /** GST on the fee, ₹ (rounded). */
  gstOnFees: number;
  /** Payable today: gross - instant - coupon - gift + fees + GST.
   *  Cashback/reward arrive later and do NOT reduce this figure. */
  finalPayable: number;
  /** Alias of finalPayable, named for UI copy ("payable today"). */
  payableToday: number;
  /**
   * Final effective cost after ALL counted benefit (instant + coupon +
   * later cashback + estimated reward + gift purchase discount, net of
   * fees): gross - netSavings, clamped at 0. This — not finalPayable —
   * is the figure that reconciles with netSavings when a reward or
   * cashback is counted.
   */
  effectiveCost: number;
  /** Total benefit vs paying gross in cash (see identity above). */
  netSavings: number;
  guaranteedSavings: number;
  /** Guaranteed savings net of payment fees + GST (ranking/display). */
  guaranteedNetSavings: number;
  /** Cashback + unverified-offer value: real only if terms are met. */
  conditionalSavings: number;
  estimatedSavings: number;
  /** True when the counted offer is unverified (never guaranteed). */
  unverified?: boolean;
  eligible: boolean;
  reasons: string[];
  nearMiss?: { shortfall: number; potentialSaving: number; offerLabel: string };
  /**
   * Matched-but-not-counted hint for an unspecified purchase (no
   * merchant/category entered): how many live offers match this card
   * and the best one at this amount. Never counted as a saving — the
   * user must name that merchant/category for it to apply. This is why
   * the Finder default can say "no eligible saving yet" while Home
   * shows matched offers, without contradicting either surface.
   */
  matchedHint?: {
    count: number; merchant: string; category: string;
    potentialSaving: number; shortfall: number; offerLabel: string;
  };
  offerId?: string;
  /** Source of the counted offer for badges (catalogue/personal/community). */
  sourceKind?: "catalogue" | "personal" | "community";
}

/** App record shape (src/services/api.ts WalletRecord), kept structural. */
export interface FinderRec {
  id: string;
  kind: string;
  data: Record<string, any>;
  deletedAt?: string | null;
}

export interface FinderOpts {
  /** Channel for bestByCategory (must match the main Finder input). */
  channel?: "online" | "offline" | "any";
  /** EMI terms for bestByCategory (must match the main Finder input). */
  emi?: FinderInput["emi"];
  /** Fee/GST/method for bestByCategory — same values as the main Finder
   *  ranking, else category cards drift from the headline result. */
  fee?: number;
  gstPercentOnFees?: number;
  methods?: FinderInput["methods"];
  /** ISO yyyy-mm-dd override for offer/wallet expiry (tests). */
  today?: string;
  /**
   * Stack the best matching wallet coupon onto card options. Default
   * FALSE: never assume a coupon combines with a bank offer (audit P0) —
   * the UI lets the user opt in after checking stacking terms.
   */
  stackCoupon?: boolean;
  /**
   * The user's saved offers (platform promos / manual entries). Each
   * matching one becomes its own option; unverified value is conditional.
   */
  savedOffers?: FinderRec[];
  /**
   * Explicit sample-card PREVIEW: rank unconfirmed sample/starter cards
   * so a user who just added the sample set can see what the Finder
   * would say. Default FALSE — sample cards are never treated as the
   * user's wallet; the UI must label preview results as sample-only
   * (390px live test 2026-12-21: sample set added, Finder said "add a
   * card first" with no explanation).
   */
  samplePreview?: boolean;
}

/** Minimum EMI tenure stated in eligibility/terms, if any. */
export function offerMinEmiMonths(offer: { eligibleCards?: string; terms?: string }): number {
  const s = `${offer.eligibleCards ?? ""} ${offer.terms ?? ""}`.toLowerCase();
  const m = s.match(/(?:tenure|emi)[^.;]{0,40}?(\d{1,2})\s*months?\s*(?:&|and)?\s*(?:above|or above|and above|minimum|min\.?)/)
    || s.match(/(\d{1,2})\s*months?\s*(?:&|and)\s*above/)
    || s.match(/minimum\s*(?:tenure\s*(?:of\s*)?)?(\d{1,2})\s*months?/);
  return m ? Number(m[1]) : 0;
}
const num = (v: any) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const inr = (v: number) => `₹${Math.round(v).toLocaleString("en-IN")}`;
const norm = (s: any) => String(s ?? "").trim().toLowerCase();
const tokens = (s: string) => s.split(/[^a-z0-9]+/).filter(Boolean);

/**
 * Channel evidence, one rule everywhere (catalogue offers, wallet
 * items, saved promos): channel is KNOWN when `channel` states
 * online/offline/both/any OR an onlineOnly/offlineOnly flag is set.
 * Before, an offer with only `offlineOnly: true` (no channel string)
 * passed the channel filter yet was demoted to "channel not stated"
 * conditional — filter and guarantee disagreed.
 */
export function offerChannelKnown(o: {
  channel?: unknown; onlineOnly?: unknown; offlineOnly?: unknown;
}): boolean {
  const ch = norm(o?.channel);
  return ch === "online" || ch === "offline" || ch === "both" || ch === "any"
    || o?.onlineOnly === true || o?.offlineOnly === true;
}
export function offerChannelMatches(
  o: { channel?: unknown; onlineOnly?: unknown; offlineOnly?: unknown },
  channel: "online" | "offline" | "any" | undefined,
): boolean {
  if (!channel || channel === "any") return true;
  const ch = norm(o?.channel);
  if ((ch === "online" || ch === "offline") && ch !== channel) return false;
  if (o?.onlineOnly === true && channel !== "online") return false;
  if (o?.offlineOnly === true && channel !== "offline") return false;
  return true;
}

/**
 * Merchant match via canonical aliases (catalogue.ts): District =
 * District Dining = Zomato District, "Levi's Kids" = "Levis Kids",
 * "/" alternatives match on either side. Equality after canonicalising
 * — subset matching claimed AJIO LUXE eligibility for plain AJIO
 * purchases (research cycle), and "Levi's" alone must not claim a
 * Levi's Kids offer: a sub-brand is a different merchant.
 */
const merchantMatch = (a: string, b: string) => merchantNamesMatch(a, b);
/** Category match via aliases ("Dining" = Food, "Grocery" = Groceries,
 *  an explicit all/any/other category matches every category). */
const categoryMatch = (a: string, b: string) => categoryNamesMatch(a, b);

/**
 * Merchant field that means "not tied to one merchant": empty, an
 * explicit any/all/various/select/multiple wording, the category name
 * itself, or a phrase made only of generic/category words ("Fuel
 * stations", "Grocery merchants", "Utility bill payments"). A real
 * brand token ("Samsung", "Amazon Fresh & Grocery", "District Dining")
 * makes it merchant-specific.
 */
const GENERIC_MERCHANT_TOKENS = new Set([
  "all", "any", "various", "select", "selected", "multiple", "merchant",
  "merchants", "store", "stores", "station", "stations", "payment",
  "payments", "bill", "bills", "utility", "utilities", "recharge",
  "recharges", "online", "offline", "india", "card", "cards", "credit",
  "debit", "bank", "banks", "shopping", "grocery", "groceries", "fuel",
  "food", "dining", "travel", "entertainment", "electronics", "fashion",
  "health", "home", "education", "subscriptions", "subscription",
  "other", "general", "kids", "petrol", "diesel", "supermarket",
  "supermarkets", "restaurant", "restaurants", "movies", "cinema",
  "events", "flights", "hotels", "ott", "streaming", "courses",
]);
function isGenericMerchant(merchant: string, category: string): boolean {
  const m = norm(merchant);
  if (!m || categoryMatch(merchant, category)) return true;
  const toks = tokens(m.replace(/['’]/g, ""));
  if (!toks.length) return true;
  const catToks = new Set(tokens(canonicalCategoryName(category)));
  return toks.every((t) => GENERIC_MERCHANT_TOKENS.has(t) || catToks.has(t));
}

/**
 * Does a catalogue offer pass the merchant/category/channel filters?
 *  - No merchant given: merchant-specific offers NEVER pass, even when
 *    the category matches — a generic/category purchase cannot claim a
 *    Samsung/Amazon-specific benefit. Only generic-merchant offers pass.
 *  - Merchant given: merchant-specific offers require a merchant match;
 *    generic category offers are allowed only when the purchase category
 *    is stated and matches (a Fuel/Grocery generic offer never applies
 *    to a named-merchant purchase of unstated category), or the offer's
 *    own category is explicitly all/any.
 *  - Category given + offer category set + mismatch + no merchant match
 *    => excluded (a merchant match overrides a category mismatch, e.g.
 *    "Zomato / District" filed under Food for a Dining purchase).
 *  - Channel: offer.channel / onlineOnly / offlineOnly are respected when
 *    present; input "any" (or absent) never excludes on channel.
 */
function offerPassesFilters(offer: CatalogueOffer, input: FinderInput): boolean {
  if (!offerChannelMatches(offer as any, input.channel ?? "any")) return false;
  const merchantHit = input.merchant ? merchantMatch(offer.merchant, input.merchant) : false;
  const generic = isGenericMerchant(offer.merchant, offer.category);
  // Generic-merchant scope: a category-specific generic offer (Fuel
  // stations, Grocery merchants, Utility bills…) applies only to a
  // purchase whose category is stated and alias-matches. With no
  // category stated it is unrelated-merchant leakage to count it for a
  // named merchant (Amazon ≠ fuel) or an unspecified purchase. An
  // explicitly all/any-category generic offer applies anywhere.
  const offerCategory = canonicalCategoryName(offer.category ?? "");
  const genericScopeOk = !offer.category || offerCategory === "all"
    || (!!input.category && categoryMatch(offer.category, input.category));
  const categoryHit = !input.category || !offer.category
    || categoryMatch(offer.category, input.category);
  if (!input.merchant && !generic) return false;
  if (generic && !merchantHit && !genericScopeOk) return false;
  if (input.merchant && !merchantHit && !generic) return false;
  if (input.category && offer.category && !categoryHit && !merchantHit) return false;
  return true;
}

function offerReason(offer: CatalogueOffer, value: number): string {
  const cap = offer.maxBenefit ? `, capped ${inr(offer.maxBenefit)}` : "";
  const min = offer.minSpend
    ? offerMinSpendExclusive(offer)
      ? ` · above ${inr(offer.minSpend)} met`
      : ` · min spend ${inr(offer.minSpend)} met`
    : "";
  switch (offer.discountType) {
    case "percent":
      return `${offer.upTo ? "Up to " : ""}${offer.discountValue}% instant discount${cap}${min} — ${offer.merchant}`;
    case "flat":
      return `${inr(offer.discountValue)} instant discount${min} — ${offer.merchant}`;
    case "cashbackPercent":
      return `${offer.discountValue}% cashback${cap}${min} (estimated) — ${offer.merchant}`;
    case "cashbackFlat":
      return `${inr(offer.discountValue)} cashback${min} (estimated) — ${offer.merchant}`;
    case "bogo":
      return `Buy-one-get-one, worth about ${inr(value)} here (estimated) — ${offer.merchant}`;
    case "waiverPercent":
      return `${offer.discountValue}% surcharge waiver${cap}${min} — ${offer.merchant}`;
    default:
      return `${offer.title} — ${offer.merchant}`;
  }
}

/**
 * Estimated reward value earned/redeemable for this purchase, from
 * user-entered card data only (never an assumed bank rate):
 *  1. baseRewardPercent / rewardPercent / rewardRatePercent: % of the
 *     amount actually charged to the card (after instant/coupon discount).
 *  2. pointsPerRupee (or pointsPer100) × rupeesPerPoint (or rewardRate).
 *  3. rewardPoints × rewardRate (₹ per point) — the user's existing
 *     points balance, valued only as redeemable against this purchase
 *     (estimated, capped at the amount charged). A balance is not an
 *     earn rate: rewardRate alone, with no earn rate and no balance,
 *     yields 0 rather than a fabricated rate.
 * A stored 0 in one field never masks a real rate in another field
 * (first-positive wins, not `??` — 0 ?? x is 0).
 * Capped at the amount charged to the card, so rewards alone can never
 * claim more than the purchase costs.
 * Category/merchant scope: an explicitly scoped rate
 * (categoryRewardPercents map, rewardCategories, rewardCategory,
 * rewardMerchants, excludedRewardCategories…) counts only inside its
 * scope — a Dining rate is never claimed for Fuel, and a scoped rate
 * with no stated purchase category/merchant counts 0, not the headline
 * rate. An unscoped everyday rate applies to every category and its
 * reason says so, so category tiles never imply a category-specific
 * reward that is really the everyday rate.
 */
function rewardValueFor(cardData: Record<string, any>, charged: number, input: FinderInput = { amount: charged }): { value: number; reason?: string } {
  if (charged <= 0) return { value: 0 };
  const firstPositive = (...vals: any[]) => {
    for (const v of vals) { const n = num(v); if (n > 0) return n; }
    return 0;
  };
  // --- scope -------------------------------------------------------------
  const asList = (v: any): string[] => Array.isArray(v) ? v.map(String).filter(Boolean)
    : typeof v === "string" && v.trim() ? v.split(/[,/]/).map((x) => x.trim()).filter(Boolean) : [];
  const scopedCategories = [
    ...asList(cardData.rewardCategories), ...asList(cardData.rewardCategory),
    ...asList(cardData.rewardScopeCategories),
  ];
  const scopedMerchants = [...asList(cardData.rewardMerchants), ...asList(cardData.rewardMerchant)];
  const excludedCategories = [
    ...asList(cardData.excludedRewardCategories), ...asList(cardData.rewardExcludedCategories),
  ];
  if (input.category && excludedCategories.some((c) => categoryMatch(c, input.category!))) {
    return { value: 0, reason: `Entered reward rate excludes ${input.category} — counted as ₹0 for this category` };
  }
  const categoryScoped = scopedCategories.length > 0;
  const merchantScoped = scopedMerchants.length > 0;
  const inCategoryScope = !categoryScoped
    || (!!input.category && scopedCategories.some((c) => categoryMatch(c, input.category!)));
  const inMerchantScope = !merchantScoped
    || (!!input.merchant && scopedMerchants.some((m) => merchantMatch(m, input.merchant!)));
  if (!inCategoryScope || !inMerchantScope) {
    return {
      value: 0,
      reason: `Entered reward rate is scoped to ${[...scopedCategories, ...scopedMerchants].join(", ")} — counted as ₹0 outside that scope`,
    };
  }
  // Category-specific rate map wins over the everyday rate in its
  // category; outside the map only the everyday rate (if any) applies.
  const rateMap = (cardData.categoryRewardPercents ?? cardData.rewardPercentsByCategory) as
    Record<string, any> | undefined;
  let categoryPct = 0;
  if (rateMap && typeof rateMap === "object" && input.category) {
    for (const [cat, v] of Object.entries(rateMap)) {
      if (categoryMatch(cat, input.category)) { categoryPct = num(v); break; }
    }
  }
  const pct = categoryPct > 0 ? categoryPct : firstPositive(
    cardData.baseRewardPercent, cardData.rewardPercent, cardData.rewardRatePercent,
    cardData.everydayRewardPercent, cardData.everydayCashbackPercent, cardData.cashbackPercent,
  );
  if (pct > 0) {
    const clamped = Math.min(pct, 50);
    const scopeLabel = categoryPct > 0
      ? `${input.category} category rewards`
      : categoryScoped || merchantScoped ? "scoped rewards" : "everyday rewards (all categories)";
    return {
      value: Math.min(charged, Math.round((charged * clamped) / 100)),
      reason: `${clamped}% ${scopeLabel} on ${inr(charged)} (your entered rate, estimated)`,
    };
  }
  const perRupee = firstPositive(cardData.pointsPerRupee, num(cardData.pointsPer100) / 100);
  const rupeesPerPoint = firstPositive(cardData.rupeesPerPoint, cardData.rewardRate);
  if (perRupee > 0 && rupeesPerPoint > 0) {
    const points = charged * perRupee;
    return {
      value: Math.min(charged, Math.round(points * rupeesPerPoint)),
      reason: `~${Math.round(points).toLocaleString("en-IN")} points × ${inr(rupeesPerPoint)}/point (your entered rate, estimated)`,
    };
  }
  const points = firstPositive(cardData.rewardPoints, cardData.points);
  if (points > 0 && rupeesPerPoint > 0) {
    return {
      value: Math.min(charged, Math.round(points * rupeesPerPoint)),
      reason: `${points.toLocaleString("en-IN")} existing reward points × ${inr(rupeesPerPoint)}/point if redeemed against this purchase (your entered rate, estimated)`,
    };
  }
  return { value: 0 };
}

interface WalletCandidate {
  rec: FinderRec;
  minSpend: number;
  minSpendExclusive: boolean;
  discount: number; // coupon discount, or gift value usable here
  potential: number; // discount at the qualifying threshold (near-miss)
  shortfall: number;
  usable: boolean;
  eligible: boolean;
  reasons: string[];
}

/** Wallet/saved item usable today? Returns a reason when it is not.
 *  Date aliases (expiry/validTill/endDate, startDate/validFrom) and
 *  used/expired/future-start statuses are all honoured, so a saved
 *  personal offer is neither dropped for its field names nor counted
 *  before it starts / after it ends. */
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
const isoDay = (v: unknown): string | null => {
  const s = String(v ?? "").slice(0, 10);
  if (!ISO_DAY.test(s)) return null;
  const [y, m, dd] = s.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, dd));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === dd ? s : null;
};
function walletUsability(d: Record<string, any>, today: string): { ok: boolean; reason?: string } {
  const expiryRaw = d.expiry ?? d.validTill ?? d.endDate;
  const startRaw = d.startDate ?? d.validFrom;
  const expiry = expiryRaw ? isoDay(expiryRaw) : null;
  const start = startRaw ? isoDay(startRaw) : null;
  // A malformed date must never read as "no expiry" (NaN comparisons are
  // all false, so the old path counted corrupt records as usable).
  if (expiryRaw && !expiry) return { ok: false, reason: "Expiry date is invalid — check this record before relying on it" };
  if (startRaw && !start) return { ok: false, reason: "Start date is invalid — check this record before relying on it" };
  const status = norm(d.status);
  if (["used", "redeemed", "cancelled", "canceled", "inactive", "archived", "void"].includes(status)) {
    return { ok: false, reason: status === "used" || status === "redeemed" ? "Already used" : `Status is ${status}` };
  }
  if (d.status === "expired" || (expiry && daysLeft(expiry, today) < 0)) {
    return { ok: false, reason: `Expired${expiry ? ` ${expiry}` : ""}` };
  }
  if (start && daysLeft(start, today) > 0) {
    return { ok: false, reason: `Starts ${start}` };
  }
  return { ok: true };
}

/**
 * Coupon/gift/saved-promo brand vs the purchase. No merchant named =>
 * only a generic-brand item passes (merchant-specific money must not
 * fund a generic/category purchase). Merchant named => brand match, or
 * a generic item whose category matches.
 */
function walletMatches(d: Record<string, any>, input: FinderInput): boolean {
  if (!offerChannelMatches(d, input.channel)) return false;
  const brandHit = input.merchant ? merchantMatch(d.brand ?? d.merchant ?? "", input.merchant) : false;
  const generic = isGenericMerchant(String(d.brand ?? d.merchant ?? ""), String(d.category ?? ""));
  const categoryHit = !input.category || !d.category
    || categoryMatch(String(d.category ?? ""), input.category);
  // Same generic scope as catalogue offers: a category-specific generic
  // voucher needs a stated, matching purchase category.
  const itemCategory = canonicalCategoryName(String(d.category ?? ""));
  const genericScopeOk = !d.category || itemCategory === "all"
    || (!!input.category && categoryMatch(String(d.category ?? ""), input.category));
  if (!input.merchant && !generic) return false;
  if (generic && !brandHit && !genericScopeOk) return false;
  if (input.merchant && !brandHit && !generic) return false;
  if (input.category && d.category && !categoryHit && !brandHit) return false;
  return true;
}

/**
 * Discount a wallet coupon gives on this purchase. Offer-shaped coupons
 * (discountType/discountValue/minSpend/maxBenefit) use offerBenefit;
 * plain wallet coupons use their stored value (balance), capped at gross.
 */
function couponDiscountFor(
  d: Record<string, any>, gross: number,
): { value: number; shortfall: number; potential: number; minSpend: number; minSpendExclusive: boolean } {
  const minSpend = num(d.minSpend) > 0 ? num(d.minSpend) : 0;
  const exclusive = offerMinSpendExclusive({
    minSpend: minSpend || null,
    minSpendExclusive: typeof d.minSpendExclusive === "boolean" ? d.minSpendExclusive : undefined,
    title: d.title, terms: d.terms, notes: d.notes,
  });
  const threshold = exclusive ? minSpend + 1 : minSpend;
  const valueAt = (amount: number): number => {
    const discountValue = num(d.discountValue ?? d.value ?? d.amount);
    if (d.discountType && (discountValue > 0 || d.discountType === "bogo")) {
      return offerBenefit({
        discountType: d.discountType, discountValue,
        minSpend: minSpend || null, minSpendExclusive: exclusive,
        maxBenefit: num(d.maxBenefit) > 0 ? num(d.maxBenefit) : null,
        maxSpend: num(d.maxSpend) > 0 ? num(d.maxSpend) : null,
      }, amount).value;
    }
    if (minSpend > 0 && (exclusive ? amount <= minSpend : amount < minSpend)) return 0;
    if (num(d.maxSpend) > 0 && amount > num(d.maxSpend)) return 0;
    const value = num(d.balance ?? d.value ?? d.amount);
    const cap = num(d.maxBenefit);
    return Math.round(Math.min(amount, cap > 0 ? Math.min(value, cap) : value));
  };
  const value = valueAt(gross);
  const shortfall = value > 0 || gross >= threshold ? 0 : threshold - gross;
  return {
    value, shortfall,
    potential: shortfall > 0 ? valueAt(threshold) : value,
    minSpend, minSpendExclusive: exclusive,
  };
}

const blank = (id: string, kind: FinderOption["kind"], label: string, gross: number): FinderOption => ({
  id, kind, label, gross,
  instantDiscount: 0, couponDiscount: 0, cashback: 0, rewardValue: 0,
  giftCardValue: 0, giftCardDiscountRealised: 0, fees: 0, gstOnFees: 0,
  finalPayable: gross, payableToday: gross, effectiveCost: gross,
  netSavings: 0, guaranteedSavings: 0, guaranteedNetSavings: 0,
  conditionalSavings: 0, estimatedSavings: 0,
  eligible: true, reasons: [],
});

export function rankPaymentOptions(
  input: FinderInput,
  cards: FinderRec[],
  catalogueOffers: CatalogueOffer[],
  walletItems: FinderRec[],
  opts: FinderOpts = {},
): FinderOption[] {
  const gross = Math.round(Math.max(0, num(input.amount)));
  if (gross <= 0) return [];
  const today = opts.today ?? localTodayISO();
  const fees = Math.round(Math.max(0, num(input.fee)));
  const gstPct = Math.min(100, Math.max(0, num(input.gstPercentOnFees)));
  const gstOnFees = Math.round((fees * gstPct) / 100);
  const methods = input.methods && input.methods.length > 0 ? new Set(input.methods) : null;
  const methodOn = (k: PaymentMethodKind) => !methods || methods.has(k);
  // Duplicate catalogue rows (same id, or same merchant/issuer/title/
  // expiry/benefit from bundled+remote+admin copies) count once.
  const dedupeOffers = (list: CatalogueOffer[]): CatalogueOffer[] => {
    const seen = new Set<string>();
    return list.filter((o) => {
      const key = o.id || [o.merchant, o.issuer, o.title, o.validTill ?? "",
        o.discountType, o.discountValue, o.minSpend ?? "", o.maxBenefit ?? ""].join("|").toLowerCase();
      const exact = [o.merchant, o.issuer, o.title, o.validTill ?? "",
        o.discountType, o.discountValue, o.minSpend ?? "", o.maxBenefit ?? "",
        o.eligibleCards, o.channel ?? "", o.code]
        .join("|").toLowerCase().replace(/\s+/g, " ");
      if (seen.has(key) || seen.has(exact)) return false;
      seen.add(key); seen.add(exact);
      return true;
    });
  };
  const liveCatalogue = dedupeOffers((catalogueOffers ?? []).filter(
    (o) => o && isCatalogueLive(o, today),
  ));
  const liveOffers = liveCatalogue.filter((o) => offerPassesFilters(o, input));
  // Duplicate records (same id from a re-sync / double save) must not
  // produce duplicate options or double-counted wallet money.
  const dedupeRecs = <T extends FinderRec>(list: T[] | undefined): T[] => {
    const seen = new Set<string>();
    return (list ?? []).filter((r) => {
      if (!r || !r.id || seen.has(r.id)) return false;
      seen.add(r.id); return true;
    });
  };
  const wallet = dedupeRecs(walletItems).filter((r) => r && !r.deletedAt && r.data);

  // ---- wallet coupons: find the single best matching one -----------------
  const couponCandidates: WalletCandidate[] = [];
  for (const rec of wallet.filter((r) => r.data.kind2 === "coupon")) {
    if (!walletMatches(rec.data, input)) continue;
    const usable = walletUsability(rec.data, today);
    const { value, shortfall, potential, minSpend, minSpendExclusive } =
      couponDiscountFor(rec.data, gross);
    const reasons: string[] = [];
    if (!usable.ok) reasons.push(usable.reason!);
    else if (shortfall > 0) reasons.push(minSpendExclusive
      ? `Needs ${inr(shortfall)} more — spend must be above ${inr(minSpend)}`
      : `Needs ${inr(shortfall)} more to reach its minimum spend`);
    else if (value > 0) reasons.push(`${inr(value)} coupon discount from your wallet`);
    else reasons.push("No value left on this coupon");
    couponCandidates.push({
      rec, minSpend, minSpendExclusive, discount: value, potential, shortfall,
      usable: usable.ok,
      eligible: usable.ok && value > 0,
      reasons,
    });
  }
  const bestCoupon = couponCandidates
    .filter((c) => c.eligible)
    .sort((a, b) => b.discount - a.discount)[0];
  const stackCoupon = opts.stackCoupon === true && !!bestCoupon && methodOn("coupon");

  const options: FinderOption[] = [];

  // ---- cards (+ UPI variant only where the user marked the card
  //      UPI-linked; without that data we claim no UPI benefit) ----------
  for (const rec of dedupeRecs(cards)) {
    if (!rec || rec.deletedAt || !rec.data) continue;
    if (!opts.samplePreview && isUnconfirmedSampleCard(rec.data)) continue; // sample set != wallet (unless labelled preview)
    const variants: boolean[] = [];
    if (methodOn("card")) variants.push(false);
    if (methodOn("upi") && rec.data.upiLinked === true && !rec.data.archived && !rec.data.inactive) variants.push(true);
    for (const viaUpi of variants) {
    const d = rec.data;
    const label = viaUpi
      ? `UPI via ${[d.bank, d.name].filter(Boolean).join(" ") || "card"}`
      : [d.bank, d.name].filter(Boolean).join(" ") || "Card";
    const sublabel = viaUpi
      ? "UPI-linked card (as marked by you)"
      : [
          d.type, d.network,
          /^\d{4}$/.test(String(d.last4 ?? "")) ? `•• ${d.last4}` : "",
        ].filter(Boolean).join(" · ") || undefined;
    const opt = blank(viaUpi ? `${rec.id}-upi` : rec.id, viaUpi ? "upi" : "card", label, gross);
    opt.sublabel = sublabel;
    // The entered payment fee is a card-payment fee; UPI is shown fee-free
    // and the assumption is stated in the UI.
    opt.fees = viaUpi ? 0 : fees;
    opt.gstOnFees = viaUpi ? 0 : gstOnFees;

    if (d.archived || d.inactive) {
      // Engine-level guard (QA 2026-12-19): an inactive card must never
      // win even if a caller forgets the UI's active-card filter.
      opt.eligible = false;
      opt.reasons.push(d.archived ? "Card is archived" : "Card is inactive");
      opt.finalPayable = gross + opt.fees + opt.gstOnFees;
      opt.netSavings = -(opt.fees + opt.gstOnFees);
      options.push(opt);
      continue;
    }

    // Expired card (expiry MM/YY, MM/YYYY or yyyy-mm, valid through the
    // end of that month): never recommend it, reward rate included.
    const cardExpiry = String(d.expiry ?? "").trim();
    const slashExp = cardExpiry.match(/^(\d{1,2})\/(\d{2}|\d{4})$/);
    const isoExp = cardExpiry.match(/^(\d{4})-(\d{1,2})/);
    const expMonth = slashExp ? Number(slashExp[1]) : isoExp ? Number(isoExp[2]) : 0;
    const expYearRaw = slashExp ? Number(slashExp[2]) : isoExp ? Number(isoExp[1]) : 0;
    if (slashExp || isoExp) {
      const expYear = expYearRaw < 100 ? 2000 + expYearRaw : expYearRaw;
      const [ty, tm] = today.split("-").map(Number);
      if (expMonth >= 1 && expMonth <= 12 && (expYear < ty || (expYear === ty && expMonth < tm))) {
        opt.eligible = false;
        opt.reasons.push(`Card expired ${cardExpiry} — renew it before relying on this option`);
        opt.finalPayable = gross + opt.fees + opt.gstOnFees;
        opt.netSavings = -(opt.fees + opt.gstOnFees);
        options.push(opt);
        continue;
      }
    }

    // Single best matching offer; track the best near-miss separately.
    // Guaranteed-first, mirroring option ranking: a conditional EMI /
    // cashback / unverified offer never displaces a guaranteed instant
    // discount on the same card, however large it looks.
    let best: { offer: CatalogueOffer; value: number; estimated: boolean; guaranteed: number } | null = null;
    let nearMiss: FinderOption["nearMiss"];
    let nearMissGuaranteed = -1;
    // Eligibility the source itself leaves uncertain ("eligible BINs",
    // "select cards", "tier/type not stated", "variants not stated") is
    // conditional, never guaranteed — matching is plausible, not proven.
    const eligibilityUncertain = (offer: CatalogueOffer): boolean =>
      /not stated|eligible bins|select(?:ed)? [^.;]{0,40}cards|specific tiers|variants not stated|eligible [a-z ]*cards?$/i
        .test(String(offer.eligibleCards ?? "").trim());
    const guaranteedValueFor = (offer: CatalogueOffer, value: number, estimated: boolean): number => {
      const unverified = offer.verified === false
        || (offer.status !== undefined && offer.status !== "verified");
      const flatNoMin = offer.discountType === "flat" && offer.minSpend == null;
      const channelUnknown = !!input.channel && input.channel !== "any" && !offerChannelKnown(offer);
      if (unverified || offer.emiOnly || flatNoMin || channelUnknown || estimated || offer.upTo
        || eligibilityUncertain(offer)
        || offer.discountType === "cashbackPercent" || offer.discountType === "cashbackFlat"
        || offer.discountType === "waiverPercent") return 0;
      return Math.min(value, gross);
    };
    let incompatibleEmi = false;
    let emiTermBlocked = "";
    const timingBlocked: CatalogueOffer[] = [];
    for (const offer of liveOffers) {
      const matches = catalogueMatchesCard(offer, d)
        || (viaUpi && offer.matchNetworks.some((n) => /rupay|upi/i.test(n))
          && catalogueMatchesCard(offer, { ...d, network: "RuPay" }));
      if (!matches) continue;
      // Day/date-window restriction (Sunday-only etc.): not counted today,
      // but remembered so "no eligible" never contradicts a real match.
      if (!offerTimingAllows(offer, today)) { timingBlocked.push(offer); continue; }
      // Incompatible: EMI-only offers cannot run on UPI. On a debit card
      // they count only when the source explicitly includes debit cards
      // (debit-card EMI), never by loose type-unrestricted wording.
      const debitEmiExplicit = d.type === "Debit"
        && /\bdebit\b/i.test(String(offer.eligibleCards ?? ""))
        && offerCardTypes(offer).includes("Debit");
      if (offer.emiOnly && (viaUpi || (d.type !== "Credit" && !debitEmiExplicit))) {
        incompatibleEmi = true; continue;
      }
      // EMI-only value is never recommended without an entered tenure:
      // interest/fees are unknown, so it cannot be the winner. Enter
      // EMI months (>= any stated minimum tenure) to count it.
      if (offer.emiOnly) {
        const minMonths = offerMinEmiMonths(offer);
        const entered = Number(input.emi?.months ?? 0);
        if (!(entered > 0) || (minMonths > 0 && entered < minMonths)) {
          emiTermBlocked = minMonths > 0
            ? `${offer.merchant} EMI offer needs ${minMonths}+ months — enter EMI months to count it`
            : `${offer.merchant} is EMI-only — enter EMI months to count it (interest not included otherwise)`;
          continue;
        }
      }
      const benefitInput = { ...offer, minSpendExclusive: offerMinSpendExclusive(offer) };
      const b = offerBenefit(benefitInput, gross);
      if (b.eligible && b.value > 0) {
        const guaranteed = guaranteedValueFor(offer, b.value, b.estimated);
        if (!best || guaranteed > best.guaranteed
          || (guaranteed === best.guaranteed && b.value > best.value)) {
          best = { offer, value: b.value, estimated: b.estimated, guaranteed };
        }
      } else if (b.shortfall > 0 && offer.minSpend) {
        const threshold = benefitInput.minSpendExclusive ? offer.minSpend + 1 : offer.minSpend;
        const potentialBenefit = offerBenefit(benefitInput, threshold);
        const potential = potentialBenefit.value;
        const potentialGuaranteed = guaranteedValueFor(offer, potential, potentialBenefit.estimated);
        if (potential > 0 && (!nearMiss || potentialGuaranteed > nearMissGuaranteed
          || (potentialGuaranteed === nearMissGuaranteed && potential > nearMiss.potentialSaving))) {
          nearMissGuaranteed = potentialGuaranteed;
          nearMiss = {
            shortfall: Math.round(b.shortfall),
            potentialSaving: potential,
            offerLabel: `${offer.merchant}: ${offer.title}`,
          };
        }
      }
    }

    let instantEstimated = 0;
    let instantConditional = 0;
    let emiCostTotal = 0;
    if (best) {
      const { offer, value } = best;
      opt.offerId = offer.id;
      opt.sourceKind = offer.origin ?? "catalogue";
      if (opt.sourceKind !== "catalogue")
        opt.reasons.push(opt.sourceKind === "personal"
          ? "Personal offer (private to you)"
          : "Community offer (moderator-approved)");
      const unverified = offer.verified === false
        || (offer.status !== undefined && offer.status !== "verified");
      if (unverified) opt.unverified = true;
      // Flat ₹ with no stated minimum spend: a fixed amount independent
      // of basket size (e.g. ₹5,000 off a specific tablet) has no
      // min-spend/product evidence at this basket, so it is conditional,
      // never guaranteed. Percent scales with the basket and is capped,
      // so verified merchant-matched percent stays guaranteed.
      const flatNoMin = offer.discountType === "flat" && offer.minSpend == null;
      const channelUnknown = !!input.channel && input.channel !== "any" && !offerChannelKnown(offer);
      if (offer.discountType === "cashbackPercent" || offer.discountType === "cashbackFlat") {
        opt.cashback = Math.min(value, gross); // conditional — paid later, terms apply, never instant
      } else {
        opt.instantDiscount = Math.min(value, gross);
        // EMI-only: interest/fees are not in this figure, so it is never
        // "guaranteed" net saving. Waiver: only offsets an actual
        // surcharge, so conditional. BOGO/"up to": estimated.
        if (unverified || offer.emiOnly || offer.discountType === "waiverPercent" || flatNoMin || channelUnknown || eligibilityUncertain(offer)) instantConditional = opt.instantDiscount;
        else if (best.estimated || offer.upTo) instantEstimated = opt.instantDiscount;
      }
      opt.reasons.push(offerReason(offer, value));
      if (flatNoMin || (offer.discountType === "cashbackFlat" && offer.minSpend == null)) {
        opt.reasons.push(`Minimum spend not stated on source — counted as conditional, not guaranteed; check the product/minimum terms at ${offer.merchant} before relying on it`);
      }
      if (unverified) opt.reasons.push("Unverified offer — counted as conditional, never guaranteed");
      if (eligibilityUncertain(offer)) {
        opt.reasons.push(`Eligibility is selective/not fully stated on source (${offer.eligibleCards}) — counted as conditional, never guaranteed; check your card/BIN on the official page`);
      }
      if (channelUnknown) opt.reasons.push(`Channel not stated on source — counted as conditional for ${input.channel} purchase, check terms`);
      if (offer.emiOnly && input.emi && input.emi.months > 0) {
        const ec = emiCost({ amount: gross, annualRatePercent: Math.max(0, num(input.emi.annualRatePercent)),
          months: Math.round(input.emi.months), processingFee: Math.max(0, num(input.emi.processingFee)),
          gstPercentOnFees: Math.min(100, Math.max(0, num(input.emi.gstPercentOnFees ?? 18))),
          discount: opt.instantDiscount, noCost: !!input.emi.noCost });
        emiCostTotal = Math.round(ec.totalCharges);
        opt.reasons.push(`EMI cost netted: ${inr(Math.round(ec.totalCharges))} interest/fees/GST over ${Math.round(input.emi.months)} months (your entered rate)`);
      }
      if (offer.emiOnly) opt.reasons.push(input.emi && input.emi.months > 0
        ? "EMI transaction only — counted as conditional even with entered EMI cost netted"
        : "EMI transaction only — interest/fees not included above; counted as conditional, check tenure/fee (EMI calculator) before choosing");
      if (offer.discountType === "waiverPercent") opt.reasons.push("Surcharge waiver — only saves if a surcharge is actually charged; counted as conditional");
      if (offer.timing) opt.reasons.push(`Timing restriction: ${offer.timing}`);
      if (offer.code) opt.reasons.push(`Use code ${offer.code}`);
    } else if (nearMiss) {
      opt.nearMiss = nearMiss;
      opt.reasons.push(
        `Spend ${inr(nearMiss.shortfall)} more to unlock ${inr(nearMiss.potentialSaving)} — ${nearMiss.offerLabel}`,
      );
    } else {
      // Unspecified purchase: matched offers exist but are merchant/
      // category-specific, so none can be counted yet. Surface the best
      // as a hint (never a saving) instead of a bare "no eligible"
      // that contradicts the matched count on Home/Offers.
      if (!input.merchant && !viaUpi) {
        const matched = liveCatalogue.filter((o) =>
          catalogueMatchesCard(o, d) && offerTimingAllows(o, today)
          && (!input.category || categoryMatch(o.category, input.category))
          && !(o.emiOnly && d.type !== "Credit"
            && !(/\bdebit\b/i.test(String(o.eligibleCards ?? ""))
              && offerCardTypes(o).includes("Debit")))
          && !(o.emiOnly && !(Number(input.emi?.months ?? 0) > 0)));
        let hint: FinderOption["matchedHint"];
        for (const offer of matched) {
          const benefitInput = { ...offer, minSpendExclusive: offerMinSpendExclusive(offer) };
          const b = offerBenefit(benefitInput, gross);
          const threshold = offer.minSpend
            ? (benefitInput.minSpendExclusive ? offer.minSpend + 1 : offer.minSpend) : gross;
          const potential = b.value > 0 ? b.value : offerBenefit(benefitInput, threshold).value;
          if (potential <= 0) continue;
          if (!hint || potential > hint.potentialSaving) {
            hint = {
              count: matched.length, merchant: offer.merchant, category: offer.category,
              potentialSaving: potential, shortfall: Math.round(b.shortfall),
              offerLabel: `${offer.merchant}: ${offer.title}`,
            };
          }
        }
        if (hint) {
          opt.matchedHint = hint;
          opt.reasons.push(
            `${hint.count} verified offer${hint.count === 1 ? "" : "s"} match this card${input.category ? ` for ${input.category}` : ""}, but they are merchant-specific — enter a merchant${input.category ? "" : " or category"} to count one (e.g. ${hint.offerLabel} could save about ${inr(hint.potentialSaving)} at this amount${hint.shortfall > 0 ? ` after spending ${inr(hint.shortfall)} more` : ""})`,
          );
        }
      }
      if (timingBlocked.length > 0 && !opt.matchedHint) {
        const t0 = timingBlocked[0]!;
        const b0 = offerBenefit({ ...t0, minSpendExclusive: offerMinSpendExclusive(t0) }, gross);
        opt.matchedHint = {
          count: timingBlocked.length, merchant: t0.merchant, category: t0.category,
          potentialSaving: b0.value, shortfall: Math.round(b0.shortfall),
          offerLabel: `${t0.merchant}: ${t0.title}`,
        };
        opt.reasons.push(
          `${timingBlocked.length} verified offer${timingBlocked.length === 1 ? "" : "s"} match this card but ${timingBlocked.length === 1 ? "is" : "are"} not valid today (${t0.merchant}: ${t0.timing || "day-restricted"}) — not counted for today's purchase`,
        );
      }
      if (emiTermBlocked) opt.reasons.push(emiTermBlocked);
      if (!opt.matchedHint && !emiTermBlocked) {
        opt.reasons.push(incompatibleEmi
          ? viaUpi
            ? "Matching offer is EMI-only — incompatible with UPI, so excluded"
            : "Matching offer is EMI-only — incompatible with a debit card, so excluded"
          : "No matching verified offer for this purchase");
      }
    }

    if (stackCoupon && bestCoupon
      && (bestCoupon.minSpendExclusive
        ? gross - opt.instantDiscount > bestCoupon.minSpend
        : gross - opt.instantDiscount >= bestCoupon.minSpend)) {
      // A percent coupon applies to what remains after the instant
      // discount, not the pre-discount gross (flat coupons are unchanged
      // by the smaller base, caps still honoured by couponDiscountFor).
      const stackedValue = couponDiscountFor(bestCoupon.rec.data, gross - opt.instantDiscount).value;
      opt.couponDiscount = Math.min(stackedValue, gross - opt.instantDiscount);
      if (opt.couponDiscount > 0) {
        opt.reasons.push(
          `${inr(opt.couponDiscount)} wallet coupon (${bestCoupon.rec.data.brand ?? "coupon"}) — check it stacks with the card offer`,
        );
      }
    }

    const charged = Math.max(0, gross - opt.instantDiscount - opt.couponDiscount);
    const reward = rewardValueFor(d, charged, input);
    opt.rewardValue = reward.value;
    if (reward.reason && (reward.value > 0 || /scoped|excludes/.test(reward.reason))) {
      opt.reasons.push(reward.reason);
    }
    // Totals consistency: instant+coupon+cashback+reward can never claim
    // more than the purchase plus its fees/GST (e.g. 100% cashback plus
    // 50% rewards on the same basket). Trim estimated reward first,
    // then conditional cashback; guaranteed instant/coupon (already
    // capped at gross) is never trimmed.
    let excess = opt.instantDiscount + opt.couponDiscount + opt.cashback + opt.rewardValue
      - (gross + opt.fees + opt.gstOnFees);
    if (excess > 0) {
      const trimReward = Math.min(opt.rewardValue, excess);
      opt.rewardValue -= trimReward; excess -= trimReward;
      if (excess > 0) opt.cashback = Math.max(0, opt.cashback - excess);
      opt.reasons.push("Total benefit capped at the purchase amount plus fees — savings cannot exceed what you spend");
    }
    if (opt.fees > 0) {
      opt.reasons.push(`${inr(opt.fees)} payment/convenience fee included${opt.gstOnFees > 0 ? ` + ${inr(opt.gstOnFees)} GST (${gstPct}%)` : ""}`);
    }
    if (viaUpi && fees > 0) opt.reasons.push("Card payment fee not applied to UPI (assumption — check merchant terms)");

    opt.finalPayable = Math.max(0, gross - opt.instantDiscount - opt.couponDiscount + opt.fees + opt.gstOnFees);
    opt.guaranteedSavings = (opt.instantDiscount - instantEstimated - instantConditional) + opt.couponDiscount;
    opt.conditionalSavings = opt.cashback + instantConditional;
    opt.estimatedSavings = instantEstimated + opt.rewardValue;
    opt.netSavings = gross - opt.finalPayable + opt.cashback + opt.rewardValue - emiCostTotal;
    opt.payableToday = opt.finalPayable;
    opt.effectiveCost = Math.max(0, gross - opt.netSavings);
    if (opt.cashback > 0 || opt.rewardValue > 0) {
      opt.reasons.push(
        `Payable today ${inr(opt.payableToday)}; final effective cost ${inr(opt.effectiveCost)} after ${opt.cashback > 0 ? "conditional cashback" : ""}${opt.cashback > 0 && opt.rewardValue > 0 ? " and " : ""}${opt.rewardValue > 0 ? "estimated reward value" : ""} (later benefit does not reduce today's payable)`,
      );
    }
    // A near-miss-only card is not eligible for a saving at this amount;
    // marking it so lets near-miss lists surface it (coupon/saved-promo
    // near misses already behave this way).
    if (opt.nearMiss && opt.netSavings <= 0) opt.eligible = false;
    opt.guaranteedNetSavings = opt.guaranteedSavings - opt.fees - opt.gstOnFees;
    if (opt.guaranteedNetSavings < 0) {
      opt.reasons.push(
        `Fees exceed the guaranteed saving by ${inr(-opt.guaranteedNetSavings)} — the guaranteed outcome is negative, so this never outranks a positive guaranteed saving`,
      );
    }
    options.push(opt);
    }
  }

  // ---- gift cards ----------------------------------------------------------
  for (const rec of methodOn("giftcard")
    ? wallet.filter((r) => r.data.kind2 === "gift" || r.data.kind2 === "voucher" || r.data.kind2 === undefined)
    : []) {
    const d = rec.data;
    if (d.kind2 !== "gift" && d.kind2 !== "voucher" && d.kind2 !== undefined) continue;
    if (!walletMatches(d, input)) continue;
    const opt = blank(rec.id, "giftcard", `${d.brand ?? "Gift card"} ${d.kind2 === "voucher" ? "voucher" : "gift card"}`, gross);
    const balance = Math.max(0, num(d.balance));
    const usable = walletUsability(d, today);
    const giftExpiry = d.expiry ?? d.validTill ?? d.endDate;
    opt.sublabel = `${inr(balance)} balance${giftExpiry ? ` · till ${giftExpiry}` : ""}`;
    if (!usable.ok || balance <= 0) {
      opt.eligible = false;
      opt.reasons.push(usable.ok ? "No balance left" : usable.reason!);
      options.push(opt);
      continue;
    }
    // Minimum-spend terms on a gift card/voucher are real terms: below
    // the threshold it cannot be redeemed here (near-miss, not a saving).
    const giftMin = num(d.minSpend) > 0 ? num(d.minSpend) : 0;
    const giftExclusive = giftMin > 0 && offerMinSpendExclusive({
      minSpend: giftMin,
      minSpendExclusive: typeof d.minSpendExclusive === "boolean" ? d.minSpendExclusive : undefined,
      title: d.title, terms: d.terms, notes: d.notes,
    });
    if (giftMin > 0 && (giftExclusive ? gross <= giftMin : gross < giftMin)) {
      const threshold = giftExclusive ? giftMin + 1 : giftMin;
      opt.eligible = false;
      opt.nearMiss = {
        shortfall: threshold - gross,
        potentialSaving: Math.min(balance, threshold),
        offerLabel: `${d.brand ?? "Gift card"} ${d.kind2 === "voucher" ? "voucher" : "gift card"}`,
      };
      opt.reasons.push(giftExclusive
        ? `Needs spend above ${inr(giftMin)} — spend ${inr(threshold - gross)} more to redeem it here`
        : `Needs a minimum spend of ${inr(giftMin)} — spend ${inr(giftMin - gross)} more to redeem it here`);
      options.push(opt);
      continue;
    }
    opt.giftCardValue = Math.min(balance, gross);
    // Discount realised on the part spent, proportional to face vs paid.
    // Face value: faceValue, else initialBalance, else current balance.
    const face = num(d.faceValue) || num(d.initialBalance) || balance;
    const purchasePrice = num(d.purchasePrice);
    if (face > 0 && purchasePrice > 0 && purchasePrice < face) {
      const discountRate = (face - purchasePrice) / face;
      opt.giftCardDiscountRealised = Math.round(opt.giftCardValue * discountRate);
      opt.reasons.push(
        `Bought ${inr(face)} for ${inr(purchasePrice)} — ${inr(opt.giftCardDiscountRealised)} of that discount is realised on ${inr(opt.giftCardValue)} spent`,
      );
    } else {
      opt.reasons.push("Balance is money you already own — spending it is not counted as a saving");
    }
    if (balance < gross) opt.reasons.push(`Covers ${inr(balance)} of ${inr(gross)}; pay the rest another way`);
    opt.finalPayable = Math.max(0, gross - opt.giftCardValue);
    opt.guaranteedSavings = opt.giftCardDiscountRealised;
    opt.estimatedSavings = 0;
    opt.netSavings = opt.giftCardDiscountRealised; // NOT gross - finalPayable
    options.push(opt);
  }

  // ---- coupons (standalone) ------------------------------------------------
  for (const cand of methodOn("coupon") ? couponCandidates : []) {
    const d = cand.rec.data;
    const opt = blank(cand.rec.id, "coupon", `${d.brand ?? "Coupon"} coupon`, gross);
    opt.sublabel = d.code ? `Code ${maskCode(String(d.code))}` : undefined;
    opt.couponDiscount = cand.eligible ? Math.min(cand.discount, gross) : 0;
    opt.eligible = cand.eligible;
    opt.reasons.push(...cand.reasons);
    if (!cand.eligible && cand.usable && cand.shortfall > 0 && cand.potential > 0) {
      opt.nearMiss = {
        shortfall: Math.round(cand.shortfall),
        potentialSaving: cand.potential,
        offerLabel: `${d.brand ?? d.merchant ?? "Coupon"} coupon`,
      };
    }
    opt.finalPayable = Math.max(0, gross - opt.couponDiscount);
    opt.guaranteedSavings = opt.couponDiscount;
    opt.netSavings = opt.couponDiscount;
    options.push(opt);
  }

  // ---- saved platform / manual / personal promos (own options, never
  //      stacked). Saved personal offers are included on the same terms
  //      as catalogue offers: merchant/category aliases, generic-merchant
  //      category spend, strict "above ₹X" minimums, start/expiry dates,
  //      and bank/card restrictions when the record states them. --------
  if (methodOn("offer")) {
    const catalogueIds = new Set((catalogueOffers ?? []).map((o) => o.id));
    const activeCards = dedupeRecs(cards).filter(
      (c) => c && !c.deletedAt && c.data && !c.data.archived && !c.data.inactive
        && (opts.samplePreview || !isUnconfirmedSampleCard(c.data)),
    );
    const activeCardIds = new Set(activeCards.map((c) => c.id));
    for (const rec of dedupeRecs(opts.savedOffers)) {
      if (!rec || rec.deletedAt || !rec.data) continue;
      const d = rec.data;
      // Saved copy of a catalogue offer: already represented via its card.
      if (d.catalogueId && catalogueIds.has(d.catalogueId)) continue;
      const merchant = String(d.merchant ?? d.brand ?? "Saved");
      if (!walletMatches({ brand: merchant, category: d.category, channel: d.channel, onlineOnly: d.onlineOnly, offlineOnly: d.offlineOnly }, input)) continue;
      const opt = blank(rec.id, "offer", `${merchant} promo`, gross);
      const source = String(d.source ?? (d.origin === "personal" ? "Personal" : "Manual"));
      opt.sublabel = `${source} · ${d.title ?? ""}`.trim();
      opt.sourceKind = d.origin === "personal" || d.origin === "community" || d.origin === "catalogue"
        ? d.origin
        : source === "Verified catalogue" ? "catalogue" : "personal";
      const verifiedPromo = d.verified === true || source === "Verified catalogue"
        || d.verificationStatus === "verified" || d.verificationStatus === "partially-verified";
      if (!verifiedPromo) opt.unverified = true;
      if (opt.sourceKind === "personal") opt.reasons.push("Personal offer (private to you)");
      const usable = walletUsability(d, today);
      const linked: string[] = Array.isArray(d.cardIds) ? d.cardIds
        : Array.isArray(d.linkedCardIds) ? d.linkedCardIds
        : d.cardId ? [String(d.cardId)] : [];
      // Bank/network/type/eligible wording on the saved record restricts
      // it to a matching active card (exclusions/tier parsing included);
      // an unrestricted manual promo stays a standalone option.
      const bankName = String(d.bank ?? d.issuer ?? "").trim();
      const hasRestriction = !linked.length && !!(
        bankName || d.network || d.cardType || d.eligibleCards || d.terms || d.exclusions || d.emiOnly
      );
      const restrictionOk = !hasRestriction || activeCards.some((c) =>
        catalogueMatchesCard({
          id: rec.id, merchant, category: String(d.category ?? ""),
          title: String(d.title ?? ""), terms: String(d.terms ?? d.notes ?? ""),
          issuer: bankName,
          matchBanks: bankName ? [bankName.toLowerCase().replace(/\s+bank$/, "").trim()] : [],
          matchNetworks: d.network ? [String(d.network)] : [],
          eligibleCards: String(d.eligibleCards ?? (
            d.cardType === "credit" || d.emiOnly ? "Credit Cards only"
            : d.cardType === "debit" ? "Debit Cards only" : "")),
          discountType: "percent", discountValue: 0, upTo: false,
          minSpend: null, maxBenefit: null, code: "", validFrom: null,
          validTill: null, emiOnly: !!d.emiOnly, scope: "bank",
          matchCardKeywords: d.matchCardKeywords,
          matchTierKeywords: d.matchTierKeywords,
          excludeCardKeywords: d.excludeCardKeywords,
          sourceType: "merchant", timing: "", verified: verifiedPromo,
          sourceUrl: "", lastVerified: today, exclusions: d.exclusions,
          origin: "personal",
        } as CatalogueOffer, c.data));
      const discountType = String(d.discountType
        ?? (num(d.discountValue ?? d.value ?? d.amount ?? d.balance) > 0 ? "flat" : "percent"));
      const discountValue = num(d.discountValue ?? d.value ?? d.amount ?? d.balance);
      const minSpend = num(d.minSpend) > 0 ? num(d.minSpend) : null;
      const maxBenefit = num(d.maxBenefit) > 0 ? num(d.maxBenefit) : null;
      const minSpendExclusive = offerMinSpendExclusive({
        minSpend,
        minSpendExclusive: typeof d.minSpendExclusive === "boolean" ? d.minSpendExclusive : undefined,
        title: d.title, terms: d.terms, notes: d.notes,
      });
      const benefitInput = {
        discountType, discountValue, minSpend, minSpendExclusive, maxBenefit,
        maxSpend: num(d.maxSpend) > 0 ? num(d.maxSpend) : null,
      };
      const b = offerBenefit(benefitInput, gross);
      if (!usable.ok) {
        opt.eligible = false;
        opt.reasons.push(usable.reason!);
      } else if (linked.length > 0 && !linked.some((id) => activeCardIds.has(id))) {
        opt.eligible = false;
        opt.reasons.push("Linked card is archived or missing — promo excluded");
      } else if (!restrictionOk) {
        opt.eligible = false;
        opt.reasons.push("No active card matches this saved offer's bank/card terms — promo excluded");
      } else if (d.timing && !offerTimingAllows({ timing: String(d.timing) }, today)) {
        opt.eligible = false;
        opt.reasons.push(`Timing restriction not met today: ${d.timing}`);
      } else if (d.emiOnly && (!(Number(input.emi?.months ?? 0) > 0)
        || (offerMinEmiMonths(d) > 0 && Number(input.emi?.months ?? 0) < offerMinEmiMonths(d)))) {
        opt.eligible = false;
        opt.reasons.push(offerMinEmiMonths(d) > 0
          ? `EMI-only promo needs ${offerMinEmiMonths(d)}+ months — enter EMI months to count it`
          : "EMI-only promo — enter EMI months to count it (interest not included otherwise)");
      } else if (b.shortfall > 0) {
        opt.eligible = false;
        const threshold = minSpend ? (minSpendExclusive ? minSpend + 1 : minSpend) : gross;
        opt.nearMiss = {
          shortfall: Math.round(b.shortfall),
          potentialSaving: offerBenefit(benefitInput, threshold).value,
          offerLabel: `${merchant}: ${d.title ?? "promo"}`,
        };
        opt.reasons.push(minSpendExclusive && minSpend
          ? `Spend ${inr(b.shortfall)} more — spend must be above ${inr(minSpend)} to unlock this promo`
          : `Spend ${inr(b.shortfall)} more to unlock this promo`);
      } else if (b.value <= 0) {
        opt.eligible = false;
        opt.reasons.push("No value at this amount");
      } else {
        const isCashback = discountType === "cashbackPercent" || discountType === "cashbackFlat"
          || discountType === "cashback";
        if (isCashback) {
          opt.cashback = Math.min(b.value, gross);
          opt.conditionalSavings = opt.cashback;
          opt.reasons.push(`${inr(opt.cashback)} cashback (conditional — paid later, never instant)`);
        } else {
          opt.instantDiscount = Math.min(b.value, gross);
          // Same evidence rules as catalogue offers: flat with no stated
          // minimum spend (form encodes none as 0), EMI-only, unverified
          // and channel-unstated promos are conditional, never guaranteed.
          const flatNoMin = discountType === "flat" && minSpend == null;
          const channelUnknown = !!input.channel && input.channel !== "any" && !offerChannelKnown(d);
          if (verifiedPromo && !b.estimated && !d.upTo && !flatNoMin && !d.emiOnly && !channelUnknown) {
            opt.guaranteedSavings = opt.instantDiscount;
          } else if (verifiedPromo && !flatNoMin && !d.emiOnly && !channelUnknown) {
            opt.estimatedSavings = opt.instantDiscount;
          } else {
            opt.conditionalSavings = opt.instantDiscount;
          }
          opt.reasons.push(`${inr(opt.instantDiscount)} promo discount${verifiedPromo ? "" : " (unverified — conditional, never guaranteed)"}`);
          if (flatNoMin) opt.reasons.push("Minimum spend not stated — counted as conditional, not guaranteed");
          if (d.emiOnly) opt.reasons.push("EMI transaction only — counted as conditional, check tenure/fee before choosing");
          if (channelUnknown) opt.reasons.push(`Channel not stated on saved offer — counted as conditional for ${input.channel} purchase, check terms`);
        }
        if (d.code) opt.reasons.push(`Use code ${d.code}`);
        // EMI promos net entered EMI cost exactly like catalogue EMI
        // offers — a saved promo must not look cheaper by omission.
        let savedEmiCost = 0;
        if (d.emiOnly && input.emi && input.emi.months > 0) {
          const ec = emiCost({ amount: gross, annualRatePercent: Math.max(0, num(input.emi.annualRatePercent)),
            months: Math.round(input.emi.months), processingFee: Math.max(0, num(input.emi.processingFee)),
            gstPercentOnFees: Math.min(100, Math.max(0, num(input.emi.gstPercentOnFees ?? 18))),
            discount: opt.instantDiscount, noCost: !!input.emi.noCost });
          savedEmiCost = Math.round(ec.totalCharges);
          opt.reasons.push(`EMI cost netted: ${inr(savedEmiCost)} interest/fees/GST over ${Math.round(input.emi.months)} months (your entered rate)`);
        }
        opt.finalPayable = Math.max(0, gross - opt.instantDiscount);
        opt.netSavings = opt.instantDiscount + opt.cashback - savedEmiCost;
      }
      options.push(opt);
    }
  }

  // Guaranteed-first ranking (see header): eligible, guaranteed net of
  // fees/GST, then total net; stable within ties. Fee-negative options
  // sink below every zero/positive guaranteed option.
  for (const o of options) {
    o.guaranteedNetSavings = o.guaranteedSavings - o.fees - o.gstOnFees;
    // One identity for every kind: payableToday is what leaves the
    // account today; effectiveCost reconciles with netSavings after
    // later cashback / estimated reward / gift purchase discount.
    o.payableToday = o.finalPayable;
    o.effectiveCost = Math.max(0, o.gross - o.netSavings);
  }
  return options
    .map((o, i) => ({ o, i }))
    .sort((a, b) => compareFinderOptions(a.o, b.o) || a.i - b.i)
    .map(({ o }) => o);
}

/**
 * Mask a gift-card/coupon code for display: only the last 4 characters
 * show ("••••1234"), and only when at least 4 characters stay hidden.
 * Short codes (<= 8 chars) are fully masked — revealing the last 4 of
 * a 5-character code leaves one character to guess.
 */
export function maskCode(code: string): string {
  const clean = String(code ?? "").replace(/\s+/g, "");
  if (!clean) return "";
  if (clean.length <= 8) return "••••";
  return `••••${clean.slice(-4)}`;
}

/**
 * Realised saving from using `amount` of a wallet item. A coupon's value
 * is a discount, so using it saves that amount. A gift card / voucher is
 * the user's own prepaid money — spending it is NOT a saving; only the
 * purchase discount (face value minus price paid, when entered) is
 * realised, in proportion to the amount spent.
 */
export function walletUseSaving(
  data: { kind2?: unknown; balance?: unknown; initialBalance?: unknown; faceValue?: unknown; purchasePrice?: unknown; discountAmount?: unknown },
  amount: number,
): number {
  const used = Number.isFinite(amount) ? Math.max(0, amount) : 0;
  if (used === 0) return 0;
  if (data?.kind2 === "coupon") return Math.round(used);
  const face = Number(data?.faceValue) || Number(data?.initialBalance) || Number(data?.balance) || 0;
  if (face <= 0) return 0;
  const paid = Number(data?.purchasePrice) || 0;
  const discount = paid > 0 && face > paid ? face - paid
    : Math.max(0, Number(data?.discountAmount) || 0);
  if (discount <= 0) return 0;
  return Math.min(Math.round(used), Math.round((used / face) * discount));
}

export interface GiftMetrics {
  /** Total face value purchased, ₹. */
  purchased: number;
  /** Spendable balance still remaining, ₹ (expired/used excluded —
   *  same rule as walletBalanceSummary in logic.ts). */
  remaining: number;
  /** Balance that expired unused, ₹ (reported, never spendable). */
  expiredUnused: number;
  /** Discount received at purchase (face - purchase price), ₹. */
  discountReceived: number;
  usedCount: number;
  /** Active cards with balance expiring within 30 days. */
  expiringCount: number;
  totalCount: number;
}

/**
 * Gift-card dashboard metrics (spec §10) from real wallet data only.
 * Face value = faceValue ?? initialBalance ?? balance; discount is only
 * counted when a purchasePrice (or discountAmount) was actually entered.
 */
export function giftMetrics(
  walletItems: FinderRec[],
  opts: { today?: string; expiringWithinDays?: number } = {},
): GiftMetrics {
  const today = opts.today ?? localTodayISO();
  const within = opts.expiringWithinDays ?? 30;
  const gifts = (walletItems ?? []).filter(
    (r) => r && !r.deletedAt && r.data && r.data.kind2 === "gift",
  );
  const summary = walletBalanceSummary(gifts, "gift", today);
  let purchased = 0; let discountReceived = 0;
  let usedCount = 0; let expiringCount = 0;
  for (const { data: d } of gifts) {
    const balance = Math.max(0, num(d.balance));
    const face = num(d.faceValue) || num(d.initialBalance) || balance;
    purchased += face;
    const purchasePrice = num(d.purchasePrice);
    if (purchasePrice > 0 && face > purchasePrice) discountReceived += face - purchasePrice;
    else if (num(d.discountAmount) > 0) discountReceived += num(d.discountAmount);
    if (d.status === "used" || (balance === 0 && face > 0)) usedCount++;
    const giftExpiry = d.expiry ?? d.validTill ?? d.endDate;
    const startRaw = d.startDate ?? d.validFrom;
    if (balance > 0 && (d.status === "active" || d.status === "partial") && giftExpiry
      && (!startRaw || daysLeft(startRaw, today) <= 0)) {
      const left = daysLeft(giftExpiry, today);
      if (left >= 0 && left <= within) expiringCount++;
    }
  }
  return {
    purchased: Math.round(purchased),
    remaining: summary.spendable,
    expiredUnused: summary.expiredUnused,
    discountReceived: Math.round(discountReceived),
    usedCount,
    expiringCount,
    totalCount: gifts.length,
  };
}

/* ------------------------------------------------- Phase 4: comparisons */
/** Categories for "Best Card by Category" (real ranking, honest empty). */
export const SMART_CATEGORIES = [
  "Shopping", "Food", "Travel", "Groceries", "Entertainment",
  "Fuel", "Bills", "Education", "Subscriptions",
] as const;

/** Guaranteed savings net of fees/GST, tolerating older option objects. */
export function guaranteedNetSavingsOf(option: FinderOption): number {
  return Number.isFinite(option.guaranteedNetSavings)
    ? option.guaranteedNetSavings
    : (option.guaranteedSavings ?? 0) - (option.fees ?? 0) - (option.gstOnFees ?? 0);
}

/**
 * Honest ranking comparator: eligible first, then guaranteed savings
 * NET of fees/GST, then total net savings, then conditional+estimated.
 * A conditional EMI/cashback/unverified benefit never outranks a
 * positive guaranteed saving; a fee-negative option sinks below zero.
 */
export function compareFinderOptions(a: FinderOption, b: FinderOption): number {
  return Number(b.eligible) - Number(a.eligible)
    || guaranteedNetSavingsOf(b) - guaranteedNetSavingsOf(a)
    || b.netSavings - a.netSavings
    || (b.conditionalSavings + b.estimatedSavings)
      - (a.conditionalSavings + a.estimatedSavings);
}

/**
 * Top-N display helper (default Top 3): eligible options with a real
 * positive net saving only, in ranking order. Zero/fee-negative options
 * are never presented as a "top saving", however the caller sliced
 * before. Limit is clamped to a non-negative integer.
 */
export function topPaymentOptions(
  options: readonly FinderOption[], limit = 3,
): FinderOption[] {
  const n = Number.isFinite(limit) ? Math.max(0, Math.floor(limit)) : 3;
  if (n === 0) return [];
  return (options ?? [])
    .filter((o) => o && o.eligible && o.netSavings > 0)
    .map((o, i) => ({ o, i }))
    .sort((a, b) => compareFinderOptions(a.o, b.o) || a.i - b.i)
    .slice(0, n)
    .map(({ o }) => o);
}

/** Top 3 compared options (see topPaymentOptions). */
export function topThreePaymentOptions(options: readonly FinderOption[]): FinderOption[] {
  return topPaymentOptions(options, 3);
}

export interface WinnerComparison {
  winner: FinderOption;
  runnerUp: FinderOption | null;
  /**
   * winner.netSavings - runnerUp.netSavings (₹, signed): negative when
   * the guaranteed-first winner's total is below a conditional runner-up.
   */
  difference: number;
  /** Plain-language reasons the winner beats the alternatives. */
  reasons: string[];
}

/**
 * Why the top option wins under guaranteed-first ranking. Returns null
 * when no eligible option actually saves money (net <= 0) — a fee-only
 * or zero-saving card is never presented as a winner, and no winner is
 * invented. When a conditional runner-up has a higher total, the copy
 * says so instead of claiming the winner saves more overall.
 */
export function compareWinner(options: FinderOption[]): WinnerComparison | null {
  const ranked = topPaymentOptions(options ?? [], Number.MAX_SAFE_INTEGER);
  const winner = ranked[0];
  if (!winner) return null;
  const runnerUp = ranked[1] ?? null;
  const reasons: string[] = [];
  if (winner.instantDiscount > 0) {
    reasons.push(`${inr(winner.instantDiscount)} instant discount${winner.unverified ? " (unverified — conditional)" : ""}`);
  }
  if (winner.couponDiscount > 0) reasons.push(`${inr(winner.couponDiscount)} coupon discount`);
  if (winner.giftCardDiscountRealised > 0) {
    reasons.push(`${inr(winner.giftCardDiscountRealised)} gift-card purchase discount realised (face value never counted)`);
  }
  if (winner.cashback > 0) reasons.push(`${inr(winner.cashback)} cashback (conditional, paid later)`);
  if (winner.rewardValue > 0) reasons.push(`${inr(winner.rewardValue)} reward value (estimated, your entered rate)`);
  if (winner.fees + winner.gstOnFees > 0) {
    reasons.push(`after ${inr(winner.fees + winner.gstOnFees)} in fees${winner.gstOnFees > 0 ? " incl. GST" : ""}`);
  }
  const winnerGuaranteedNet = guaranteedNetSavingsOf(winner);
  if (winnerGuaranteedNet > 0) {
    reasons.push(`${inr(winnerGuaranteedNet)} guaranteed net of fees`);
  }
  if (runnerUp) {
    const diff = winner.netSavings - runnerUp.netSavings;
    const guaranteedDiff = winnerGuaranteedNet - guaranteedNetSavingsOf(runnerUp);
    if (diff > 0) {
      reasons.push(`${inr(diff)} more total benefit than ${runnerUp.label} (${inr(runnerUp.netSavings)})`);
    } else if (diff < 0 && guaranteedDiff > 0) {
      reasons.push(
        `Ranked first on guaranteed value: ${runnerUp.label} shows ${inr(runnerUp.netSavings)} total, but ${inr(-diff)} of that lead is conditional/estimated, not guaranteed`,
      );
    } else if (guaranteedDiff > 0) {
      reasons.push(`Ties ${runnerUp.label} on total benefit — listed first on ${inr(guaranteedDiff)} more guaranteed value`);
    } else {
      reasons.push(`Ties ${runnerUp.label} on total benefit — listed first on guaranteed value/order`);
    }
  } else {
    reasons.push("The only eligible payment method with a positive saving for this purchase");
  }
  return {
    winner, runnerUp,
    difference: runnerUp ? winner.netSavings - runnerUp.netSavings : 0,
    reasons,
  };
}

export interface CategoryBest {
  category: string;
  /** Best eligible option at the reference amount, or null (honest empty). */
  best: FinderOption | null;
}

/**
 * Best payment method per category at a stated reference amount, ranked
 * by the same engine with a category and NO merchant — so only generic-
 * merchant offers (including generic saved/personal promos and generic
 * wallet coupons), category-alias matches and entered reward rates
 * count; merchant-specific offers are never claimed as guaranteed for
 * generic category spend. Categories with no eligible positive saving
 * return null — the UI says so instead of inventing a recommendation.
 */
export function bestByCategory(
  categories: readonly string[],
  amount: number,
  cards: FinderRec[],
  catalogueOffers: CatalogueOffer[],
  walletItems: FinderRec[],
  opts: FinderOpts = {},
): CategoryBest[] {
  return categories.map((category) => {
    const options = rankPaymentOptions(
      { amount, category, channel: opts.channel, emi: opts.emi,
        fee: opts.fee, gstPercentOnFees: opts.gstPercentOnFees,
        methods: opts.methods },
      cards, catalogueOffers, walletItems, opts,
    );
    return { category, best: topPaymentOptions(options, 1)[0] ?? null };
  });
}
