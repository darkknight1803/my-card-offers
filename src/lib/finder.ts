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
  catalogueMatchesCard, isCatalogueLive, localTodayISO, offerTimingAllows,
  type CatalogueOffer,
} from "../data/catalogue";
import { daysLeft, emiCost, offerBenefit } from "./logic";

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
  /** Effective cost today: gross - instant - coupon - gift + fees + GST. */
  finalPayable: number;
  /** Total benefit vs paying gross in cash (see identity above). */
  netSavings: number;
  guaranteedSavings: number;
  /** Cashback + unverified-offer value: real only if terms are met. */
  conditionalSavings: number;
  estimatedSavings: number;
  /** True when the counted offer is unverified (never guaranteed). */
  unverified?: boolean;
  eligible: boolean;
  reasons: string[];
  nearMiss?: { shortfall: number; potentialSaving: number; offerLabel: string };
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
}

const num = (v: any) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const inr = (v: number) => `₹${Math.round(v).toLocaleString("en-IN")}`;
const norm = (s: any) => String(s ?? "").trim().toLowerCase();
const tokens = (s: string) => s.split(/[^a-z0-9]+/).filter(Boolean);

/**
 * Token-boundary match either way ("Amazon" ~ "amazon.in", "Reliance
 * Digital" ~ "Reliance Digital Store"). Plain substring matching claimed
 * eligibility for "Max" inside "Maximum" / "Gap" inside unrelated words
 * (audit P1) — every token of the shorter side must appear as a whole
 * token on the other side.
 */
const GENERIC_TOKENS = new Set(["store", "stores", "india", "online", "app", "com", "in", "the"]);
function textMatch(a: string, b: string): boolean {
  // Alternatives ("Zomato / District") match on either side.
  return a.split("/").some((alt) => {
    const x = tokens(norm(alt)).filter((t) => !GENERIC_TOKENS.has(t));
    const y = tokens(norm(b)).filter((t) => !GENERIC_TOKENS.has(t));
    if (!x.length || !y.length) return false;
    // Equality after generic-token stripping. Subset matching claimed
    // AJIO LUXE eligibility for plain AJIO purchases (research cycle) —
    // a sub-brand is a different merchant unless terms say otherwise.
    return x.length === y.length && x.every((tok) => y.includes(tok));
  });
}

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
]);
function isGenericMerchant(merchant: string, category: string): boolean {
  const m = norm(merchant);
  if (!m || m === norm(category)) return true;
  const toks = tokens(m);
  if (!toks.length) return true;
  const catToks = new Set(tokens(norm(category)));
  return toks.every((t) => GENERIC_MERCHANT_TOKENS.has(t) || catToks.has(t));
}

/**
 * Does a catalogue offer pass the merchant/category/channel filters?
 *  - No merchant given: merchant-specific offers NEVER pass, even when
 *    the category matches — a generic/category purchase cannot claim a
 *    Samsung/Amazon-specific benefit. Only generic-merchant offers pass.
 *  - Merchant given: merchant-specific offers require a merchant match;
 *    generic category offers are allowed when the category matches (or no
 *    category was given).
 *  - Category given + offer category set + mismatch + no merchant match
 *    => excluded (a merchant match overrides a category mismatch, e.g.
 *    "Zomato / District" filed under Food for a Dining purchase).
 *  - Channel: offer.channel / onlineOnly / offlineOnly are respected when
 *    present; input "any" (or absent) never excludes on channel.
 */
function offerPassesFilters(offer: CatalogueOffer, input: FinderInput): boolean {
  const channel = input.channel ?? "any";
  if (channel !== "any") {
    const oc = norm((offer as any).channel);
    if (oc && oc !== "any" && oc !== "both" && oc !== channel) return false;
    if ((offer as any).onlineOnly && channel !== "online") return false;
    if ((offer as any).offlineOnly && channel !== "offline") return false;
  }
  const merchantMatch = input.merchant ? textMatch(offer.merchant, input.merchant) : false;
  const categoryMatch = input.category ? textMatch(offer.category, input.category) : false;
  if (!input.merchant && !isGenericMerchant(offer.merchant, offer.category)) return false;
  if (input.merchant && !merchantMatch) {
    if (!isGenericMerchant(offer.merchant, offer.category)) return false;
    if (input.category && offer.category && !categoryMatch) return false;
  }
  if (input.category && offer.category && !categoryMatch && !merchantMatch) return false;
  return true;
}

function offerReason(offer: CatalogueOffer, value: number): string {
  const cap = offer.maxBenefit ? `, capped ${inr(offer.maxBenefit)}` : "";
  const min = offer.minSpend ? ` · min spend ${inr(offer.minSpend)} met` : "";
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
 */
function rewardValueFor(cardData: Record<string, any>, charged: number): { value: number; reason?: string } {
  if (charged <= 0) return { value: 0 };
  const firstPositive = (...vals: any[]) => {
    for (const v of vals) { const n = num(v); if (n > 0) return n; }
    return 0;
  };
  const pct = firstPositive(cardData.baseRewardPercent, cardData.rewardPercent, cardData.rewardRatePercent);
  if (pct > 0) {
    const clamped = Math.min(pct, 50);
    return {
      value: Math.min(charged, Math.round((charged * clamped) / 100)),
      reason: `${clamped}% everyday rewards on ${inr(charged)} (your entered rate, estimated)`,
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
  discount: number; // coupon discount, or gift value usable here
  eligible: boolean;
  reasons: string[];
}

/** Wallet item usable today? Returns a reason when it is not. */
function walletUsability(d: Record<string, any>, today: string): { ok: boolean; reason?: string } {
  if (d.status === "used") return { ok: false, reason: "Already used" };
  if (d.status === "expired" || (d.expiry && daysLeft(d.expiry, today) < 0)) {
    return { ok: false, reason: `Expired${d.expiry ? ` ${d.expiry}` : ""}` };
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
  const ch = norm(d.channel);
  if (input.channel && input.channel !== "any" && (ch === "online" || ch === "offline") && ch !== input.channel) return false;
  const brandMatch = input.merchant ? textMatch(d.brand ?? d.merchant ?? "", input.merchant) : false;
  const categoryMatch = input.category ? textMatch(d.category ?? "", input.category) : false;
  if (!input.merchant
    && !isGenericMerchant(String(d.brand ?? d.merchant ?? ""), String(d.category ?? ""))) return false;
  if (input.merchant && !brandMatch) {
    // A coupon/gift card is merchant-specific money: a category match alone
    // only counts when no merchant was named for it (generic voucher).
    if (!isGenericMerchant(String(d.brand ?? d.merchant ?? ""), String(d.category ?? ""))) return false;
    if (input.category && d.category && !categoryMatch) return false;
  }
  if (input.category && d.category && !categoryMatch && !brandMatch) return false;
  return true;
}

/**
 * Discount a wallet coupon gives on this purchase. Offer-shaped coupons
 * (discountType/discountValue/minSpend/maxBenefit) use offerBenefit;
 * plain wallet coupons use their stored value (balance), capped at gross.
 */
function couponDiscountFor(d: Record<string, any>, gross: number): { value: number; shortfall: number } {
  if (d.discountType && num(d.discountValue) > 0) {
    const b = offerBenefit(
      { discountType: d.discountType, discountValue: num(d.discountValue), minSpend: d.minSpend ?? null, maxBenefit: d.maxBenefit ?? null },
      gross,
    );
    return { value: b.value, shortfall: b.shortfall };
  }
  const min = num(d.minSpend);
  if (min > 0 && gross < min) return { value: 0, shortfall: min - gross };
  const value = num(d.balance ?? d.value);
  const cap = num(d.maxBenefit);
  return { value: Math.round(Math.min(gross, cap > 0 ? Math.min(value, cap) : value)), shortfall: 0 };
}

const blank = (id: string, kind: FinderOption["kind"], label: string, gross: number): FinderOption => ({
  id, kind, label, gross,
  instantDiscount: 0, couponDiscount: 0, cashback: 0, rewardValue: 0,
  giftCardValue: 0, giftCardDiscountRealised: 0, fees: 0, gstOnFees: 0,
  finalPayable: gross, netSavings: 0, guaranteedSavings: 0,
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
  const liveOffers = (catalogueOffers ?? []).filter(
    (o) => isCatalogueLive(o, today) && offerPassesFilters(o, input),
  );
  const wallet = (walletItems ?? []).filter((r) => r && !r.deletedAt && r.data);

  // ---- wallet coupons: find the single best matching one -----------------
  const couponCandidates: WalletCandidate[] = [];
  for (const rec of wallet.filter((r) => r.data.kind2 === "coupon")) {
    if (!walletMatches(rec.data, input)) continue;
    const usable = walletUsability(rec.data, today);
    const { value, shortfall } = couponDiscountFor(rec.data, gross);
    const reasons: string[] = [];
    if (!usable.ok) reasons.push(usable.reason!);
    else if (shortfall > 0) reasons.push(`Needs ${inr(shortfall)} more to reach its minimum spend`);
    else if (value > 0) reasons.push(`${inr(value)} coupon discount from your wallet`);
    else reasons.push("No value left on this coupon");
    couponCandidates.push({
      rec, minSpend: num(rec.data.minSpend), discount: value,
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
  for (const rec of cards ?? []) {
    if (!rec || rec.deletedAt || !rec.data) continue;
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

    // Single best matching offer; track the best near-miss separately.
    let best: { offer: CatalogueOffer; value: number; estimated: boolean } | null = null;
    let nearMiss: FinderOption["nearMiss"];
    let incompatibleEmi = false;
    for (const offer of liveOffers) {
      const matches = catalogueMatchesCard(offer, d)
        || (viaUpi && offer.matchNetworks.some((n) => /rupay|upi/i.test(n))
          && catalogueMatchesCard(offer, { ...d, network: "RuPay" }));
      if (!matches) continue;
      // Day/date-window restriction (Sunday-only etc.): not counted today.
      if (!offerTimingAllows(offer, today)) continue;
      // Incompatible: EMI-only offers cannot run on UPI or a debit card.
      if (offer.emiOnly && (viaUpi || d.type !== "Credit")) { incompatibleEmi = true; continue; }
      const b = offerBenefit(offer, gross);
      if (b.eligible && b.value > 0) {
        if (!best || b.value > best.value) best = { offer, value: b.value, estimated: b.estimated };
      } else if (b.shortfall > 0 && offer.minSpend) {
        const potential = offerBenefit(offer, offer.minSpend).value;
        if (potential > 0 && (!nearMiss || potential > nearMiss.potentialSaving)) {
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
      const channelUnknown = !!input.channel && input.channel !== "any" && !offer.channel;
      if (offer.discountType === "cashbackPercent" || offer.discountType === "cashbackFlat") {
        opt.cashback = Math.min(value, gross); // conditional — paid later, terms apply, never instant
      } else {
        opt.instantDiscount = Math.min(value, gross);
        // EMI-only: interest/fees are not in this figure, so it is never
        // "guaranteed" net saving. Waiver: only offsets an actual
        // surcharge, so conditional. BOGO/"up to": estimated.
        if (unverified || offer.emiOnly || offer.discountType === "waiverPercent" || flatNoMin || channelUnknown) instantConditional = opt.instantDiscount;
        else if (best.estimated || offer.upTo) instantEstimated = opt.instantDiscount;
      }
      opt.reasons.push(offerReason(offer, value));
      if (flatNoMin || (offer.discountType === "cashbackFlat" && offer.minSpend == null)) {
        opt.reasons.push(`Minimum spend not stated on source — counted as conditional, not guaranteed; check the product/minimum terms at ${offer.merchant} before relying on it`);
      }
      if (unverified) opt.reasons.push("Unverified offer — counted as conditional, never guaranteed");
      if (channelUnknown) opt.reasons.push(`Channel not stated on source — counted as conditional for ${input.channel} purchase, check terms`);
      if (offer.emiOnly && input.emi && input.emi.months > 0) {
        const ec = emiCost({ amount: gross, annualRatePercent: Math.max(0, num(input.emi.annualRatePercent)),
          months: Math.round(input.emi.months), processingFee: Math.max(0, num(input.emi.processingFee)),
          gstPercentOnFees: Math.min(100, Math.max(0, num(input.emi.gstPercentOnFees ?? 18))),
          discount: opt.instantDiscount, noCost: !!input.emi.noCost });
        emiCostTotal = Math.round(ec.totalCharges);
        opt.reasons.push(`EMI cost netted: ${inr(Math.round(ec.totalCharges))} interest/fees/GST over ${Math.round(input.emi.months)} months (your entered rate)`);
      }
      if (offer.emiOnly) opt.reasons.push("EMI transaction only — interest/fees not included above; counted as conditional, check tenure/fee (EMI calculator) before choosing");
      if (offer.discountType === "waiverPercent") opt.reasons.push("Surcharge waiver — only saves if a surcharge is actually charged; counted as conditional");
      if (offer.timing) opt.reasons.push(`Timing restriction: ${offer.timing}`);
      if (offer.code) opt.reasons.push(`Use code ${offer.code}`);
    } else if (nearMiss) {
      opt.nearMiss = nearMiss;
      opt.reasons.push(
        `Spend ${inr(nearMiss.shortfall)} more to unlock ${inr(nearMiss.potentialSaving)} — ${nearMiss.offerLabel}`,
      );
    } else {
      opt.reasons.push(incompatibleEmi
        ? viaUpi
          ? "Matching offer is EMI-only — incompatible with UPI, so excluded"
          : "Matching offer is EMI-only — incompatible with a debit card, so excluded"
        : "No matching verified offer for this purchase");
    }

    if (stackCoupon && bestCoupon && gross - opt.instantDiscount >= bestCoupon.minSpend) {
      opt.couponDiscount = Math.min(bestCoupon.discount, gross - opt.instantDiscount);
      if (opt.couponDiscount > 0) {
        opt.reasons.push(
          `${inr(opt.couponDiscount)} wallet coupon (${bestCoupon.rec.data.brand ?? "coupon"}) — check it stacks with the card offer`,
        );
      }
    }

    const charged = Math.max(0, gross - opt.instantDiscount - opt.couponDiscount);
    const reward = rewardValueFor(d, charged);
    opt.rewardValue = reward.value;
    if (reward.reason && reward.value > 0) opt.reasons.push(reward.reason);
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
    opt.sublabel = `${inr(balance)} balance${d.expiry ? ` · till ${d.expiry}` : ""}`;
    if (!usable.ok || balance <= 0) {
      opt.eligible = false;
      opt.reasons.push(usable.ok ? "No balance left" : usable.reason!);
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
    opt.finalPayable = Math.max(0, gross - opt.couponDiscount);
    opt.guaranteedSavings = opt.couponDiscount;
    opt.netSavings = opt.couponDiscount;
    options.push(opt);
  }

  // ---- saved platform / manual promos (own options, never stacked) -------
  if (methodOn("offer")) {
    const catalogueIds = new Set((catalogueOffers ?? []).map((o) => o.id));
    const activeCardIds = new Set((cards ?? []).filter((c) => c && !c.deletedAt && !c.data.archived && !c.data.inactive).map((c) => c.id));
    for (const rec of opts.savedOffers ?? []) {
      if (!rec || rec.deletedAt || !rec.data) continue;
      const d = rec.data;
      // Saved copy of a catalogue offer: already represented via its card.
      if (d.catalogueId && catalogueIds.has(d.catalogueId)) continue;
      if (!walletMatches({ brand: d.merchant, category: d.category, channel: d.channel }, input)) continue;
      const opt = blank(rec.id, "offer", `${d.merchant ?? "Saved"} promo`, gross);
      const source = String(d.source ?? "Manual");
      opt.sublabel = `${source} · ${d.title ?? ""}`.trim();
      const verifiedPromo = d.verified === true || source === "Verified catalogue";
      if (!verifiedPromo) opt.unverified = true;
      const usable = walletUsability(
        { status: d.status, expiry: d.expiry }, today,
      );
      const linked: string[] = Array.isArray(d.cardIds) ? d.cardIds : [];
      const b = offerBenefit(
        { discountType: d.discountType, discountValue: num(d.discountValue), minSpend: d.minSpend ?? null, maxBenefit: d.maxBenefit ?? null },
        gross,
      );
      if (!usable.ok) {
        opt.eligible = false;
        opt.reasons.push(usable.reason!);
      } else if (linked.length > 0 && !linked.some((id) => activeCardIds.has(id))) {
        opt.eligible = false;
        opt.reasons.push("Linked card is archived or missing — promo excluded");
      } else if (b.shortfall > 0) {
        opt.eligible = false;
        opt.nearMiss = {
          shortfall: Math.round(b.shortfall),
          potentialSaving: offerBenefit(
            { discountType: d.discountType, discountValue: num(d.discountValue), minSpend: d.minSpend ?? null, maxBenefit: d.maxBenefit ?? null },
            num(d.minSpend),
          ).value,
          offerLabel: `${d.merchant}: ${d.title ?? "promo"}`,
        };
        opt.reasons.push(`Spend ${inr(b.shortfall)} more to unlock this promo`);
      } else if (b.value <= 0) {
        opt.eligible = false;
        opt.reasons.push("No value at this amount");
      } else {
        const isCashback = d.discountType === "cashbackPercent" || d.discountType === "cashbackFlat"
          || d.discountType === "cashback";
        if (isCashback) {
          opt.cashback = Math.min(b.value, gross);
          opt.conditionalSavings = opt.cashback;
          opt.reasons.push(`${inr(opt.cashback)} cashback (conditional — paid later, never instant)`);
        } else {
          opt.instantDiscount = Math.min(b.value, gross);
          // Same evidence rule as catalogue offers: flat with no stated
          // minimum spend is conditional, never guaranteed.
          const flatNoMin = d.discountType === "flat" && d.minSpend == null;
          if (verifiedPromo && !b.estimated && !d.upTo && !flatNoMin) opt.guaranteedSavings = opt.instantDiscount;
          else if (verifiedPromo && !flatNoMin) opt.estimatedSavings = opt.instantDiscount;
          else opt.conditionalSavings = opt.instantDiscount;
          opt.reasons.push(`${inr(opt.instantDiscount)} promo discount${verifiedPromo ? "" : " (unverified — conditional, never guaranteed)"}`);
          if (flatNoMin) opt.reasons.push("Minimum spend not stated — counted as conditional, not guaranteed");
        }
        if (d.code) opt.reasons.push(`Use code ${d.code}`);
        opt.finalPayable = Math.max(0, gross - opt.instantDiscount);
        opt.netSavings = opt.instantDiscount + opt.cashback;
      }
      options.push(opt);
    }
  }

  // Eligible first, best net savings first; stable within ties.
  return options
    .map((o, i) => ({ o, i }))
    .sort((a, b) =>
      Number(b.o.eligible) - Number(a.o.eligible)
      || b.o.netSavings - a.o.netSavings
      || a.i - b.i)
    .map(({ o }) => o);
}

/**
 * Mask a gift-card/coupon code for display: only the last 4 characters
 * show ("••••1234"). Codes of 4 characters or fewer are fully masked —
 * showing the whole code would defeat the point.
 */
export function maskCode(code: string): string {
  const clean = String(code ?? "").replace(/\s+/g, "");
  if (!clean) return "";
  if (clean.length <= 4) return "••••";
  return `••••${clean.slice(-4)}`;
}

export interface GiftMetrics {
  /** Total face value purchased, ₹. */
  purchased: number;
  /** Balance still remaining, ₹. */
  remaining: number;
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
  let purchased = 0; let remaining = 0; let discountReceived = 0;
  let usedCount = 0; let expiringCount = 0;
  for (const { data: d } of gifts) {
    const balance = Math.max(0, num(d.balance));
    const face = num(d.faceValue) || num(d.initialBalance) || balance;
    purchased += face;
    remaining += balance;
    const purchasePrice = num(d.purchasePrice);
    if (purchasePrice > 0 && face > purchasePrice) discountReceived += face - purchasePrice;
    else if (num(d.discountAmount) > 0) discountReceived += num(d.discountAmount);
    if (d.status === "used" || (balance === 0 && face > 0)) usedCount++;
    if (balance > 0 && d.status !== "used" && d.expiry) {
      const left = daysLeft(d.expiry, today);
      if (left >= 0 && left <= within) expiringCount++;
    }
  }
  return {
    purchased: Math.round(purchased),
    remaining: Math.round(remaining),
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

export interface WinnerComparison {
  winner: FinderOption;
  runnerUp: FinderOption | null;
  /** winner.netSavings - runnerUp.netSavings (₹, >= 0). */
  difference: number;
  /** Plain-language reasons the winner beats the alternatives. */
  reasons: string[];
}

/**
 * Why the top eligible option wins: ₹ difference vs the runner-up plus
 * the concrete components (instant/cashback/rewards/fees) behind it.
 * Returns null when nothing is eligible — never invents a winner.
 */
export function compareWinner(options: FinderOption[]): WinnerComparison | null {
  const eligible = (options ?? []).filter((o) => o.eligible);
  const winner = eligible[0];
  if (!winner) return null;
  const runnerUp = eligible[1] ?? null;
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
  if (runnerUp) {
    const diff = winner.netSavings - runnerUp.netSavings;
    reasons.push(diff > 0
      ? `${inr(diff)} more total benefit than ${runnerUp.label} (${inr(runnerUp.netSavings)})`
      : `Ties ${runnerUp.label} on total benefit — listed first on guaranteed value/order`);
  } else {
    reasons.push("The only eligible payment method for this purchase");
  }
  return {
    winner, runnerUp,
    difference: runnerUp ? Math.max(0, winner.netSavings - runnerUp.netSavings) : 0,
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
 * merchant offers and entered reward rates count; merchant-specific
 * offers are never claimed as guaranteed for generic category spend.
 * Categories with no eligible saving return null — the UI says so
 * instead of inventing a recommendation.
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
      { amount, category }, cards, catalogueOffers, walletItems, opts,
    ).filter((o) => o.eligible && o.netSavings > 0);
    return { category, best: options[0] ?? null };
  });
}
