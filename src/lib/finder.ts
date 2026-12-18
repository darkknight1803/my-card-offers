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
//    rewardRate). Nothing is assumed about a bank's reward programme.
//  * Caps and minimum spends come from offerBenefit (src/lib/logic.ts).
//
// DEFINITIONS (per option):
//  gross          purchase amount before anything
//  finalPayable   max(0, gross - instantDiscount - couponDiscount
//                        - giftCardValue + fees)
//  netSavings     card/coupon: gross - finalPayable + cashback + rewardValue
//                 gift card:   giftCardDiscountRealised only (see above)
//  guaranteed     instant discount (unless BOGO / "up to") + coupon discount
//                 + gift-card discount already realised at purchase
//  estimated      cashback + reward value + BOGO/"up to" instant discount
//                 (guaranteed + estimated - fees = netSavings for cards)
// Cashback and reward value do not reduce finalPayable (they arrive later /
// as points); they are added to netSavings and always marked estimated.
// ============================================================================

import {
  catalogueMatchesCard, isCatalogueLive, localTodayISO,
  type CatalogueOffer,
} from "../data/catalogue";
import { daysLeft, offerBenefit } from "./logic";

export interface FinderInput {
  amount: number;
  merchant?: string;
  category?: string;
  channel?: "online" | "offline" | "any";
  /** Convenience / payment fee charged for paying by card, ₹. */
  fee?: number;
}

export interface FinderOption {
  id: string;
  kind: "card" | "giftcard" | "coupon";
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
  finalPayable: number;
  netSavings: number;
  guaranteedSavings: number;
  estimatedSavings: number;
  eligible: boolean;
  reasons: string[];
  nearMiss?: { shortfall: number; potentialSaving: number; offerLabel: string };
  offerId?: string;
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
   * Stack the best matching wallet coupon onto card options (default true).
   * Set false to rank cards on their own offer only.
   */
  stackCoupon?: boolean;
}

const num = (v: any) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const inr = (v: number) => `₹${Math.round(v).toLocaleString("en-IN")}`;
const norm = (s: any) => String(s ?? "").trim().toLowerCase();

/** Case-insensitive substring match either way ("Amazon" ~ "amazon.in"). */
function textMatch(a: string, b: string): boolean {
  const x = norm(a); const y = norm(b);
  return !!x && !!y && (x.includes(y) || y.includes(x));
}

/** Merchant field that means "not tied to one merchant". */
function isGenericMerchant(merchant: string, category: string): boolean {
  const m = norm(merchant);
  return !m || /^(all|any|various|select|multiple)\b/.test(m) || m === norm(category);
}

/**
 * Does a catalogue offer pass the merchant/category/channel filters?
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
 *  3. rewardPoints × rewardRate (₹ per point) — points the user says this
 *     purchase earns / they can redeem against it.
 * Capped at the amount charged to the card, so rewards alone can never
 * claim more than the purchase costs.
 */
function rewardValueFor(cardData: Record<string, any>, charged: number): { value: number; reason?: string } {
  if (charged <= 0) return { value: 0 };
  const pct = num(cardData.baseRewardPercent ?? cardData.rewardPercent ?? cardData.rewardRatePercent);
  if (pct > 0) {
    const clamped = Math.min(pct, 50);
    return {
      value: Math.min(charged, Math.round((charged * clamped) / 100)),
      reason: `${clamped}% everyday rewards on ${inr(charged)} (your entered rate, estimated)`,
    };
  }
  const perRupee = num(cardData.pointsPerRupee) || num(cardData.pointsPer100) / 100;
  const rupeesPerPoint = num(cardData.rupeesPerPoint ?? cardData.rewardRate);
  if (perRupee > 0 && rupeesPerPoint > 0) {
    const points = charged * perRupee;
    return {
      value: Math.min(charged, Math.round(points * rupeesPerPoint)),
      reason: `~${Math.round(points).toLocaleString("en-IN")} points × ${inr(rupeesPerPoint)}/point (your entered rate, estimated)`,
    };
  }
  const points = num(cardData.rewardPoints);
  if (points > 0 && rupeesPerPoint > 0) {
    return {
      value: Math.min(charged, Math.round(points * rupeesPerPoint)),
      reason: `${points.toLocaleString("en-IN")} reward points × ${inr(rupeesPerPoint)}/point (your entered rate, estimated)`,
    };
  }
  return { value: 0 };
}

interface WalletCandidate {
  rec: FinderRec;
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

/** Coupon/gift brand vs the purchase: merchant match, or category match. */
function walletMatches(d: Record<string, any>, input: FinderInput): boolean {
  const brandMatch = input.merchant ? textMatch(d.brand ?? d.merchant ?? "", input.merchant) : false;
  const categoryMatch = input.category ? textMatch(d.category ?? "", input.category) : false;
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
  giftCardValue: 0, giftCardDiscountRealised: 0, fees: 0,
  finalPayable: gross, netSavings: 0, guaranteedSavings: 0, estimatedSavings: 0,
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
      rec, discount: value,
      eligible: usable.ok && value > 0,
      reasons,
    });
  }
  const bestCoupon = couponCandidates
    .filter((c) => c.eligible)
    .sort((a, b) => b.discount - a.discount)[0];
  const stackCoupon = opts.stackCoupon !== false && !!bestCoupon;

  const options: FinderOption[] = [];

  // ---- cards -------------------------------------------------------------
  for (const rec of cards ?? []) {
    if (!rec || rec.deletedAt || !rec.data) continue;
    const d = rec.data;
    const label = [d.bank, d.name].filter(Boolean).join(" ") || "Card";
    const sublabel = [
      d.type, d.network,
      /^\d{4}$/.test(String(d.last4 ?? "")) ? `•• ${d.last4}` : "",
    ].filter(Boolean).join(" · ") || undefined;
    const opt = blank(rec.id, "card", label, gross);
    opt.sublabel = sublabel;
    opt.fees = fees;

    if (d.archived) {
      opt.eligible = false;
      opt.reasons.push("Card is archived");
      opt.finalPayable = gross + fees;
      opt.netSavings = -fees;
      options.push(opt);
      continue;
    }

    // Single best matching offer; track the best near-miss separately.
    let best: { offer: CatalogueOffer; value: number; estimated: boolean } | null = null;
    let nearMiss: FinderOption["nearMiss"];
    for (const offer of liveOffers) {
      if (!catalogueMatchesCard(offer, d)) continue;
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
    if (best) {
      const { offer, value } = best;
      opt.offerId = offer.id;
      if (offer.discountType === "cashbackPercent" || offer.discountType === "cashbackFlat") {
        opt.cashback = value; // always estimated — paid later, terms apply
      } else {
        opt.instantDiscount = Math.min(value, gross);
        if (best.estimated || offer.upTo) instantEstimated = opt.instantDiscount;
      }
      opt.reasons.push(offerReason(offer, value));
      if (offer.emiOnly) opt.reasons.push("EMI transaction only — check tenure/fee before choosing");
      if (offer.code) opt.reasons.push(`Use code ${offer.code}`);
    } else if (nearMiss) {
      opt.nearMiss = nearMiss;
      opt.reasons.push(
        `Spend ${inr(nearMiss.shortfall)} more to unlock ${inr(nearMiss.potentialSaving)} — ${nearMiss.offerLabel}`,
      );
    } else {
      opt.reasons.push("No matching verified offer for this purchase");
    }

    if (stackCoupon && bestCoupon) {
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
    if (fees > 0) opt.reasons.push(`${inr(fees)} payment/convenience fee included`);

    opt.finalPayable = Math.max(0, gross - opt.instantDiscount - opt.couponDiscount + fees);
    opt.guaranteedSavings = (opt.instantDiscount - instantEstimated) + opt.couponDiscount;
    opt.estimatedSavings = instantEstimated + opt.cashback + opt.rewardValue;
    opt.netSavings = gross - opt.finalPayable + opt.cashback + opt.rewardValue;
    options.push(opt);
  }

  // ---- gift cards ----------------------------------------------------------
  for (const rec of wallet.filter((r) => r.data.kind2 === "gift" || r.data.kind2 === undefined)) {
    const d = rec.data;
    if (d.kind2 !== "gift" && d.kind2 !== undefined) continue;
    if (!walletMatches(d, input)) continue;
    const opt = blank(rec.id, "giftcard", `${d.brand ?? "Gift card"} gift card`, gross);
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
  for (const cand of couponCandidates) {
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
