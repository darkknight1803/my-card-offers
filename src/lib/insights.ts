// Card Intelligence (Phase 3) — pure insight generation from REAL data
// only: the user's cards/wallet/saved offers + the verified catalogue.
// Nothing is invented: every number in an insight comes from a record or
// a catalogue offer, and reference-spend maths is labelled with the exact
// amount used. Points-expiry insights appear only when the user actually
// entered a points expiry date on the card.

import {
  catalogueMatchesCard, categoryNamesMatch, isCatalogueLive, localTodayISO,
  type CatalogueOffer,
} from "../data/catalogue";
import { daysLeft, isExpiringSoonRecord, isUnconfirmedSampleCard } from "./logic";
import {
  guaranteedNetSavingsOf, rankPaymentOptions,
  topPaymentOptions, type FinderRec,
} from "./finder";

export type InsightKind =
  | "unused-matched" | "offer-expiring" | "gift-expiring" | "coupon-expiring" | "voucher-expiring"
  | "points-expiring" | "category-offer" | "better-card" | "fee-waiver";

export interface Insight {
  id: string;
  kind: InsightKind;
  title: string;
  body: string;
  actionLabel: string;
  /** App navigation target (NavTarget in App.tsx). */
  target: string;
  /** Higher = more urgent. */
  priority: number;
  /** Merchant/bank name for the brand sticker, when one is involved. */
  brandName?: string;
}

export interface InsightsInput {
  cards: FinderRec[];
  savedOffers: FinderRec[];
  wallet: FinderRec[];
  catalogue: CatalogueOffer[];
  /** Category the user cares about (favourite/default), if set. */
  focusCategory?: string;
  today?: string;
  /** Mask every amount in insight copy (gift balance must not leak). */
  hideBalances?: boolean;
}

const num = (v: any) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const inr = (v: number) => `₹${Math.round(v).toLocaleString("en-IN")}`;
const cardLabel = (d: Record<string, any>) => [d.bank, d.name].filter(Boolean).join(" ") || "Card";
// First-positive: a stored 0 must not mask a real balance/rate.
const firstPositive = (...vals: any[]) => {
  for (const v of vals) { const n = num(v); if (n > 0) return n; }
  return 0;
};
const cardPoints = (d: Record<string, any>) => firstPositive(d.rewardPoints, d.points);
const isActiveCard = (c: FinderRec, today: string) => {
  if (c.deletedAt || c.data.archived || c.data.inactive) return false;
  if (isUnconfirmedSampleCard(c.data)) return false; // sample != owned
  // Card expiry judged against the same `today` as every other insight
  // (was wall-clock new Date(), so injected/test dates disagreed).
  const m = /^(\d{2})\/(\d{2})$/.exec(String(c.data.expiry ?? ""));
  if (!m) return true;
  const end = `${2000 + Number(m[2])}-${m[1]}-${String(new Date(2000 + Number(m[2]), Number(m[1]), 0).getDate()).padStart(2, "0")}`;
  return end >= today;
};
const when = (d: number) => (d === 0 ? "today" : d === 1 ? "tomorrow" : `in ${d} days`);

/** Reference spend for better-card comparisons — always stated in copy. */
export const INSIGHT_REFERENCE_SPEND = 2000;

export function buildInsights(input: InsightsInput): Insight[] {
  const today = input.today ?? localTodayISO();
  const hide = !!input.hideBalances;
  const amt = (v: number) => (hide ? "••••" : inr(v));
  const cards = (input.cards ?? []).filter((c) => isActiveCard(c, today));
  const dedupeRecs = (rows: FinderRec[]) => {
    const seen = new Set<string>();
    return rows.filter((r) => {
      if (!r || r.deletedAt) return false;
      if (r.id) { if (seen.has(r.id)) return false; seen.add(r.id); }
      return true;
    });
  };
  const saved = dedupeRecs(input.savedOffers ?? []);
  const wallet = dedupeRecs(input.wallet ?? []);
  const seenOffer = new Set<string>();
  const live = (input.catalogue ?? []).filter((o) => {
    if (!o || !isCatalogueLive(o, today)) return false;
    const key = o.id || [o.merchant, o.issuer, o.title, o.validTill ?? ""].join("|").toLowerCase();
    const exact = [o.merchant, o.issuer, o.title, o.validTill ?? "", o.discountType,
      o.discountValue, o.minSpend ?? "", o.maxBenefit ?? ""].join("|").toLowerCase();
    if (seenOffer.has(key) || seenOffer.has(exact)) return false;
    seenOffer.add(key); seenOffer.add(exact);
    return true;
  });
  const matched = live.filter((o) => cards.some((c) => catalogueMatchesCard(o, c.data)));
  const out: Insight[] = [];

  // 1) Matched verified offers the user hasn't saved yet ("unused").
  const savedCatalogueIds = new Set(saved.map((r) => r.data.catalogueId).filter(Boolean));
  const unused = matched.filter((o) => !savedCatalogueIds.has(o.id));
  if (cards.length > 0 && unused.length > 0) {
    const merchants = [...new Set(unused.map((o) => o.merchant))].slice(0, 3).join(", ");
    out.push({
      id: "unused-matched", kind: "unused-matched", priority: 40,
      title: `${unused.length} verified offer${unused.length === 1 ? "" : "s"} match your cards`,
      body: `Live right now at ${merchants}${unused.length > 3 ? " and more" : ""} — matched to cards you already hold, but not saved to My Offers yet.`,
      actionLabel: "See matched offers", target: "allOffers", brandName: unused[0]?.merchant,
    });
  }

  // 2) Matched offers expiring within 7 days (soonest first, max 2).
  const expiringOffers = matched
    .filter((o) => o.validTill && daysLeft(o.validTill, today) >= 0 && daysLeft(o.validTill, today) <= 7)
    .sort((a, b) => daysLeft(a.validTill!, today) - daysLeft(b.validTill!, today))
    .slice(0, 2);
  for (const o of expiringOffers) {
    const d = daysLeft(o.validTill!, today);
    const holders = cards.filter((c) => catalogueMatchesCard(o, c.data)).map((c) => cardLabel(c.data));
    out.push({
      id: `offer-expiring-${o.id}`, kind: "offer-expiring", priority: 90 - d,
      title: `${o.merchant} offer ends ${when(d)}`,
      body: `${o.title} — works with your ${holders[0] ?? "card"}${holders.length > 1 ? ` (+${holders.length - 1} more)` : ""}. Valid till ${o.validTill}.`,
      actionLabel: "View offer", target: "allOffers", brandName: o.merchant,
    });
  }

  // 3) Gift cards / coupons with balance expiring within 30 days.
  for (const r of wallet) {
    const d = r.data;
    const balance = num(d.balance);
    // Same predicate as Home/Offers/notifications (active/partial,
    // started, balance > 0, expiry alias) — a future-start or
    // non-active item must not insight-warn here while Home hides it.
    if (!isExpiringSoonRecord({ ...r, kind: "wallet" }, 30, today)) continue;
    const expiry = String(d.expiry ?? d.validTill ?? d.endDate ?? "");
    const left = daysLeft(expiry, today);
    const isGift = d.kind2 === "gift";
    const isVoucher = d.kind2 === "voucher";
    out.push({
      id: `${isGift ? "gift" : isVoucher ? "voucher" : "coupon"}-expiring-${r.id}`,
      kind: isGift ? "gift-expiring" : isVoucher ? "voucher-expiring" : "coupon-expiring",
      priority: 85 - Math.min(left, 30),
      title: `${amt(balance)} on your ${d.brand ?? "wallet"} ${isGift ? "gift card" : isVoucher ? "voucher" : "coupon"} expires ${when(left)}`,
      body: `Use it before ${expiry} or the balance is lost.`,
      actionLabel: isGift ? "Open gift wallet" : isVoucher ? "Open vouchers" : "Open coupons",
      target: isGift ? "gift" : isVoucher ? "vouchers" : "coupons", brandName: d.brand ? String(d.brand) : undefined,
    });
  }

  // 4) Points expiring — ONLY when the user entered a points expiry date.
  for (const c of cards) {
    const expiry = c.data.pointsExpiry ?? c.data.pointsExpiryDate;
    const points = cardPoints(c.data);
    if (!expiry || points <= 0) continue;
    const left = daysLeft(String(expiry), today);
    if (!Number.isFinite(left) || left < 0 || left > 60) continue;
    const rate = firstPositive(c.data.rewardRate, c.data.rupeesPerPoint);
    out.push({
      id: `points-expiring-${c.id}`, kind: "points-expiring", priority: 80 - Math.min(left, 60) / 2,
      title: `${hide ? "••••" : points.toLocaleString("en-IN")} points on ${cardLabel(c.data)} expire ${when(left)}`,
      body: rate > 0
        ? hide ? `Redeem before ${expiry} — amount hidden.` : `Worth about ${inr(points * rate)} at your entered ₹${rate}/point. Redeem before ${expiry}.`
        : `Redeem before ${expiry} — add a value-per-point on the card to see what they're worth.`,
      actionLabel: "Reward points", target: "points", brandName: c.data.bank ? String(c.data.bank) : undefined,
    });
  }

  // 5) A live matched offer in the user's focus category.
  const focus = (input.focusCategory ?? "").trim();
  if (focus) {
    const inFocus = matched
      .filter((o) => categoryNamesMatch(o.category, focus))
      .sort((a, b) => num(b.maxBenefit) - num(a.maxBenefit))[0];
    if (inFocus) {
      out.push({
        id: `category-offer-${inFocus.id}`, kind: "category-offer", priority: 50,
        title: `${focus}: ${inFocus.merchant} — ${inFocus.title}`,
        body: `A verified ${focus} offer that matches your cards${inFocus.validTill ? `, valid till ${inFocus.validTill}` : ""}.`,
        actionLabel: "See offer", target: "allOffers", brandName: inFocus.merchant,
      });
    }
  }

  // 6) Better card for a category, via the finder engine at a stated
  //    reference spend. Ranked with a category and no merchant, so only
  //    generic-merchant offers + entered reward rates count — a
  //    merchant-specific offer is never claimed for generic category
  //    spend. Only when two of the user's cards genuinely differ.
  if (cards.length >= 2) {
    const categories = [...new Set(matched.map((o) => o.category))];
    let best: {
      category: string; winner: string; runner: string;
      diff: number; guaranteedDiff: number; saving: number; guaranteed: number;
    } | null = null;
    for (const category of categories) {
      const options = topPaymentOptions(
        rankPaymentOptions(
          { amount: INSIGHT_REFERENCE_SPEND, category },
          cards, live, [], { today, stackCoupon: false },
        ).filter((o) => o.kind === "card"),
        Number.MAX_SAFE_INTEGER,
      );
      const [first, second] = options;
      if (!first || !second) continue;
      const diff = first.netSavings - second.netSavings;
      const guaranteedDiff = guaranteedNetSavingsOf(first) - guaranteedNetSavingsOf(second);
      // Guaranteed-first ranking may put a smaller guaranteed saving
      // ahead of a larger conditional one; surface it with honest copy
      // rather than claiming it saves more overall.
      const score = guaranteedDiff > 0 ? guaranteedDiff : diff;
      if (first.netSavings > 0 && (diff > 0 || guaranteedDiff > 0)
        && (!best || score > Math.max(best.diff, best.guaranteedDiff))) {
        best = {
          category, winner: first.label, runner: second.label, diff,
          guaranteedDiff, saving: first.netSavings,
          guaranteed: guaranteedNetSavingsOf(first),
        };
      }
    }
    if (best) {
      out.push({
        id: `better-card-${best.category}`, kind: "better-card", priority: 60,
        title: `For ${best.category}, your ${best.winner} wins`,
        body: best.diff > 0
          ? `On a ${inr(INSIGHT_REFERENCE_SPEND)} ${best.category} purchase it saves ${amt(best.saving)} — ${amt(best.diff)} more than your ${best.runner}, from generic category offers and your entered reward rates. Merchant-specific offers need a named merchant in the finder.`
          : `On a ${inr(INSIGHT_REFERENCE_SPEND)} ${best.category} purchase it guarantees ${amt(best.guaranteed)} net of fees. Your ${best.runner} shows a higher total only from conditional/estimated value, so the guaranteed card ranks first. Merchant-specific offers need a named merchant in the finder.`,
        actionLabel: "Try the finder", target: "finder",
      });
    }
  }

  // 7) Fee-waiver progress (only from user-entered target/spent).
  for (const c of cards) {
    const target = num(c.data.feeWaiverTarget);
    const spent = num(c.data.feeWaiverSpent);
    if (target <= 0 || spent >= target) continue;
    const fee = num(c.data.annualFee);
    out.push({
      id: `fee-waiver-${c.id}`, kind: "fee-waiver", priority: 30,
      title: `${amt(target - spent)} more on ${cardLabel(c.data)} waives its annual fee`,
      body: hide ? "Fee-waiver progress hidden." : `You've entered ${inr(spent)} of the ${inr(target)} waiver target${fee > 0 ? ` for the ${inr(fee)} fee` : ""}.`,
      actionLabel: "View card", target: "cards", brandName: c.data.bank ? String(c.data.bank) : undefined,
    });
  }

  return out.sort((a, b) => b.priority - a.priority).slice(0, 6);
}
