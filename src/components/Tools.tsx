// Route-level chunk: Best Card Finder + Money Tools (EMI/points).
// Lazy-loaded from App so finder maths/UI stay out of the initial bundle.
import { useEffect, useMemo, useRef, useState } from "react";
import { Calculator, CalendarDays, Check, ChevronDown, ChevronRight, Coins, Copy, Download, ExternalLink, Eye, Gift, MessageCircle, Plus, Share2, Sparkles, Star, X } from "lucide-react";
import { BankLogo, BrandBadge, BrandSticker, NetworkLogo } from "./Brand";
import { CardVisual } from "./CardVisual";
import { CountUp, Field, SegTabs, Sheet, Toggle, btnGhost, btnPrimary, cardCls, chipCls, inputCls, labelCls, prefersReducedMotion, stagger } from "./ui";
import { CATEGORIES, expiryBadge, fmtDate, todayISO, uid } from "../lib/format";
import { SMART_CATEGORIES, bestByCategory, compareWinner, rankPaymentOptions, topThreePaymentOptions, type FinderOption, type PaymentMethodKind } from "../lib/finder";
import { daysLeft, emiCost, groupByExpiryMonth, isUnconfirmedSampleCard, pointsNeededFor, pointsValue } from "../lib/logic";
import { canonicalMerchantName, isCatalogueLive, merchantNamesMatch } from "../data/catalogue";
import { CARD_CATALOG, searchCatalog, type CatalogCard } from "../data/cardCatalog";
import {
  buildMerchantIndex, catalogCardRecs, merchantState, offerPossiblyEligible,
  ownsCatalogCard, searchMerchants,
} from "../lib/calculator";
import { isFollowing, toggleFollow } from "../lib/watchlist";
import { dedupeCatalogueOffers } from "../lib/offerFilters";
import { finderOffersFromCommunity, loadCommunitySubmissions, loadPersonalOffers } from "../lib/communityOffers";
import { finderMerchantChips, recordMerchantSearch, toggleFavourite, topMerchants } from "../lib/prefs";
import { keyActionFeedback } from "../lib/feedback";
import { designForUserCard } from "../data/cardDesigns";
import { StarterCardsButton, offerValue, type AppCtx } from "../App";
import { Magnetic } from "./ui";
import { copyText } from "../lib/clipboard";
import { cardIsActive, cardIsOwned, cardPoints, money, plural } from "../lib/cardHelpers";
import type { ToolsView } from "../lib/routing";
import type { Rec } from "../lib/types";

const FINDER_INPUTS_KEY = "mco-finder-inputs";
function savedFinderInputs(): Record<string, string> {
  try { return JSON.parse(sessionStorage.getItem(FINDER_INPUTS_KEY) ?? "{}") ?? {}; }
  catch { return {}; }
}
export function BestCardFinder({ ctx, prominent = false }: { ctx: AppCtx; prominent?: boolean }) {
  const [savedInputs] = useState(savedFinderInputs);
  const [merchant, setMerchant] = useState(savedInputs.merchant ?? "");
  // Raw strings so a typed "-500" shows a validation error instead of
  // silently flipping/clamping to a positive amount.
  const [amountRaw, setAmountRaw] = useState(savedInputs.amountRaw ?? "2000");
  const amount = Number(amountRaw) > 0 ? Number(amountRaw) : 0;
  const amountError = amountRaw.trim() !== "" && !(Number(amountRaw) > 0)
    ? "Enter an amount above ₹0 — negative amounts aren't accepted." : "";
  const setAmount = (n: number) => setAmountRaw(String(n));
  const [category, setCategory] = useState(
    savedInputs.category && (savedInputs.category === "Any" || CATEGORIES.includes(savedInputs.category))
      ? savedInputs.category
      : ctx.prefs.defaultCategory && CATEGORIES.includes(ctx.prefs.defaultCategory)
        ? ctx.prefs.defaultCategory : "Any");
  const [channel, setChannel] = useState<"online" | "offline">(
    savedInputs.channel === "offline" ? "offline" : "online");
  const [feeRaw, setFeeRaw] = useState(savedInputs.feeRaw ?? "0");
  const fee = Number(feeRaw) > 0 ? Number(feeRaw) : 0;
  const feeError = feeRaw.trim() !== "" && !(Number(feeRaw) >= 0)
    ? "Fee can't be negative." : "";
  const [gstRaw, setGstRaw] = useState(savedInputs.gstRaw ?? "18");
  const gstPct = Number(gstRaw) >= 0 && Number(gstRaw) <= 100 ? Number(gstRaw) : 0;
  const gstError = gstRaw.trim() !== "" && !(Number(gstRaw) >= 0 && Number(gstRaw) <= 100)
    ? "GST must be between 0% and 100%." : "";
  const [methodFilter, setMethodFilter] = useState<"all" | PaymentMethodKind>(
    (["card", "upi", "giftcard", "coupon", "offer"].includes(savedInputs.methodFilter ?? "")
      ? savedInputs.methodFilter : "all") as "all" | PaymentMethodKind);
  const [stackCoupon, setStackCoupon] = useState(savedInputs.stackCoupon === "1");
  const [emiMonths, setEmiMonths] = useState(savedInputs.emiMonths ?? "");
  const [emiRate, setEmiRate] = useState(savedInputs.emiRate ?? "");
  // Best Card Calculator views: "mine" (only the user's cards, claimable)
  // is the default; "all" (Sabse zyada bachat) ranks every catalogue
  // card and labels the card needed to claim each result.
  const [calcView, setCalcView] = useState<"mine" | "all">(
    savedInputs.calcView === "all" ? "all" : "mine");
  const [orderDay, setOrderDay] = useState(
    /^\d{4}-\d{2}-\d{2}$/.test(savedInputs.orderDay ?? "") && savedInputs.orderDay! >= todayISO()
      ? savedInputs.orderDay! : todayISO());
  const [merchantFocus, setMerchantFocus] = useState(false);
  const [merchantSearched, setMerchantSearched] = useState(false);
  // Temporary card selection for users with no saved card yet: chosen
  // from the card catalogue, ranked like owned cards, never saved.
  const [tempCards, setTempCards] = useState<{ id: string; network: string }[]>([]);
  const [tempCardQuery, setTempCardQuery] = useState("");
  useEffect(() => {
    try {
      sessionStorage.setItem(FINDER_INPUTS_KEY, JSON.stringify({
        merchant, amountRaw, category, channel, feeRaw, gstRaw,
        methodFilter, stackCoupon: stackCoupon ? "1" : "0", emiMonths, emiRate,
        calcView, orderDay,
      }));
    } catch { /* private mode */ }
  }, [merchant, amountRaw, category, channel, feeRaw, gstRaw, methodFilter, stackCoupon, emiMonths, emiRate, calcView, orderDay]);
  const [includeUnverifiedPersonal, setIncludeUnverifiedPersonal] = useState(false);
  const ownerKey = ctx.account?.id || ctx.account?.email || "guest-local";
  const finderCatalogue = useMemo(() => [
    ...ctx.allCatalogue.filter((o) => isCatalogueLive(o, orderDay)),
    ...finderOffersFromCommunity(loadPersonalOffers(), loadCommunitySubmissions(), ownerKey,
      { includeUnverifiedPersonal }).filter((o) => isCatalogueLive(o, orderDay)),
  ], [ctx.allCatalogue, ownerKey, includeUnverifiedPersonal, orderDay]);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [confirmOpt, setConfirmOpt] = useState<FinderOption | null>(null);
  const [actualSaving, setActualSaving] = useState("");
  const resultsRef = useRef<HTMLDivElement>(null);
  const activeCards = ctx.cards.filter(cardIsOwned); // sample set is not wallet
  // No owned card yet but the sample set is in the wallet: rank those in
  // a clearly-labelled preview instead of contradicting the user with
  // "add a card first" (390px live test 2026-12-21). Owned cards always
  // win — preview only runs when there is nothing owned to rank.
  const sampleCards = ctx.cards.filter((c) => cardIsActive(c) && isUnconfirmedSampleCard(c.data));
  const samplePreview = activeCards.length === 0 && sampleCards.length > 0 && tempCards.length === 0;
  const allCatalogCards = useMemo<CatalogCard[]>(() => [
    ...CARD_CATALOG,
    ...ctx.remoteCatalogCards.filter((c) => !CARD_CATALOG.some((s2) => s2.id === c.id)),
    ...ctx.catalogCards.map((r) => ({
      id: r.id, bank: r.data.bank, name: r.data.name, type: r.data.type,
      networks: r.data.networks ?? [r.data.network ?? "Visa"], tier: r.data.tier ?? "Custom",
      rewardType: r.data.rewardType ?? "Reward points", annualFee: null,
    })),
  ], [ctx.remoteCatalogCards, ctx.catalogCards]);
  const tempRecs = useMemo(() => {
    const recs = catalogCardRecs(allCatalogCards);
    return tempCards.flatMap((t) => {
      const rec = recs.find((r) => r.id === `catalog:${t.id}:${t.network || "any"}`)
        ?? recs.find((r) => r.data.catalogCardId === t.id);
      return rec ? [rec as unknown as Rec] : [];
    });
  }, [allCatalogCards, tempCards]);
  const tempPreview = activeCards.length === 0 && tempRecs.length > 0;
  const finderCards = samplePreview ? sampleCards
    : activeCards.length > 0 ? activeCards : tempRecs;
  const hasUpiCard = activeCards.some((c) => c.data.upiLinked === true);
  const options = useMemo<FinderOption[]>(() => {
    if (amount <= 0) return [];
    try {
      return rankPaymentOptions(
        {
          amount, merchant: merchant.trim() || undefined,
          category: category === "Any" ? undefined : category, channel,
          fee: fee || undefined, gstPercentOnFees: fee > 0 ? gstPct : undefined,
          emi: Number(emiMonths) > 0 ? { months: Number(emiMonths), annualRatePercent: Math.max(0, Number(emiRate) || 0) } : undefined,
          methods: methodFilter === "all" ? undefined : [methodFilter],
        },
        finderCards, finderCatalogue, ctx.wallet,
        { savedOffers: ctx.offers, stackCoupon, samplePreview, today: orderDay },
      );
    } catch { return []; }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [amount, merchant, category, channel, fee, gstPct, methodFilter, stackCoupon, ctx.cards, ctx.wallet, ctx.offers, finderCatalogue, emiMonths, emiRate, orderDay, tempRecs]);
  const eligible = options.filter((o) => o.eligible && o.netSavings > 0);
  const topEligible = topThreePaymentOptions(options);
  const nearMisses = options.filter((o) => !o.eligible && o.nearMiss);
  const comparison = useMemo(() => compareWinner(options), [options]);
  const winner = comparison?.winner && comparison.winner.netSavings > 0 ? comparison.winner : null;
  const winnerCard = winner && (winner.kind === "card" || winner.kind === "upi")
    ? ctx.cards.find((c) => c.id === winner.id.replace(/-upi$/, ""))
      ?? tempRecs.find((c) => c.id === winner.id) : undefined;
  const categoryBest = useMemo(() => (amount > 0 ? bestByCategory(
    SMART_CATEGORIES, amount, finderCards,
    finderCatalogue, ctx.wallet,
    { savedOffers: ctx.offers, channel, stackCoupon, samplePreview, today: orderDay,
      fee: fee || undefined, gstPercentOnFees: fee > 0 ? gstPct : undefined,
      methods: methodFilter === "all" ? undefined : [methodFilter],
      emi: Number(emiMonths) > 0 ? { months: Number(emiMonths), annualRatePercent: Math.max(0, Number(emiRate) || 0) } : undefined },
  ) : []),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  [amount, ctx.cards, ctx.wallet, ctx.offers, finderCatalogue, emiMonths, emiRate, channel, stackCoupon, fee, gstPct, methodFilter, orderDay, tempRecs]);
  const top = topMerchants(ctx.prefs);
  const relevantOffers = merchant.trim()
    ? dedupeCatalogueOffers(ctx.allCatalogue).filter((o) => isCatalogueLive(o, orderDay)
      && canonicalMerchantName(o.merchant) === canonicalMerchantName(merchant.trim())
      // Live-offers strip must honour the selected channel/category —
      // an offline-only offer must not headline an Online search.
      && (channel === "online" ? !o.offlineOnly && o.channel !== "offline"
        : !o.onlineOnly && o.channel !== "online")
      && (category === "Any" || o.category === category))
      .slice(0, 3)
    : [];
  const isFavMerchant = merchant.trim() !== ""
    && ctx.prefs.favouriteMerchants.some((m) => m.toLowerCase() === merchant.trim().toLowerCase());
  // Calculator merchant search: every known merchant (catalogue +
  // brand registry + wallet), by name/alias/category + Hinglish
  // category words. Chips below are shortcuts only, never the limit.
  const merchantIndex = useMemo(() => buildMerchantIndex(
    ctx.allCatalogue, ctx.brands,
    ctx.wallet.map((w) => String(w.data.brand ?? "")), orderDay,
  ), [ctx.allCatalogue, ctx.brands, ctx.wallet, orderDay]);
  const merchantSuggestions = useMemo(
    () => (merchantFocus ? searchMerchants(merchantIndex, merchant) : []),
    [merchantFocus, merchantIndex, merchant]);
  const merchantExact = merchant.trim() !== "" && merchantIndex.some(
    (e) => canonicalMerchantName(e.name) === canonicalMerchantName(merchant.trim()));
  const mState = merchant.trim()
    ? merchantState(ctx.allCatalogue, ctx.brands, merchant.trim(), orderDay) : null;
  const showHonestState = !!mState && mState.kind !== "live"
    && (merchantExact || merchantSearched);
  const categoryAlternatives = showHonestState && mState.category
    ? dedupeCatalogueOffers(ctx.allCatalogue)
      .filter((o) => isCatalogueLive(o, orderDay) && o.category === mState.category
        && !merchantNamesMatch(o.merchant, merchant.trim()))
      .sort((a, b) => (b.maxBenefit ?? 0) - (a.maxBenefit ?? 0)).slice(0, 3)
    : [];
  const watchingMerchant = merchant.trim() !== ""
    && isFollowing(ctx.prefs.follows, "merchant", merchant.trim());
  // "Sabse zyada bachat": rank every real catalogue card with the same
  // engine; dedupe the same card+offer across networks, keep the best.
  const allRanked = useMemo<{ top: FinderOption[]; near: FinderOption[] }>(() => {
    if (calcView !== "all" || amount <= 0) return { top: [], near: [] };
    try {
      const ranked = rankPaymentOptions(
        {
          amount, merchant: merchant.trim() || undefined,
          category: category === "Any" ? undefined : category, channel,
          fee: fee || undefined, gstPercentOnFees: fee > 0 ? gstPct : undefined,
          emi: Number(emiMonths) > 0 ? { months: Number(emiMonths), annualRatePercent: Math.max(0, Number(emiRate) || 0) } : undefined,
          methods: ["card"],
        },
        catalogCardRecs(allCatalogCards), finderCatalogue, [],
        { today: orderDay },
      );
      const byCardOffer = new Map<string, FinderOption>();
      const nearByCardOffer = new Map<string, FinderOption>();
      for (const o of ranked) {
        const key = `${o.label}|${o.offerId ?? o.nearMiss?.offerLabel ?? ""}`;
        if (o.eligible && o.netSavings > 0) {
          const prev = byCardOffer.get(key);
          if (!prev || o.netSavings > prev.netSavings) byCardOffer.set(key, o);
        } else if (o.nearMiss && o.nearMiss.potentialSaving > 0) {
          const prev = nearByCardOffer.get(key);
          if (!prev || o.nearMiss.potentialSaving > prev.nearMiss!.potentialSaving) {
            nearByCardOffer.set(key, o);
          }
        }
      }
      return {
        top: [...byCardOffer.values()]
          .sort((a, b) => b.netSavings - a.netSavings).slice(0, 6),
        near: [...nearByCardOffer.values()]
          .sort((a, b) => b.nearMiss!.potentialSaving - a.nearMiss!.potentialSaving).slice(0, 4),
      };
    } catch { return { top: [], near: [] }; }
  }, [calcView, amount, merchant, category, channel, fee, gstPct, emiMonths, emiRate, allCatalogCards, finderCatalogue, orderDay]);
  const allOptions = allRanked.top;
  const allWinner = allOptions[0] ?? null;
  const allRecById = useMemo(
    () => new Map(catalogCardRecs(allCatalogCards).map((r) => [r.id, r] as const)),
    [allCatalogCards]);
  const offerById = useMemo(
    () => new Map(finderCatalogue.map((o) => [o.id, o] as const)), [finderCatalogue]);

  const breakdown = (o: FinderOption): [string, number, string][] => ([
    ["Purchase amount", o.gross, ""],
    ["Instant discount", -o.instantDiscount, "good"],
    ["Coupon discount", -o.couponDiscount, "good"],
    ["Gift card value used (your money)", -o.giftCardValue, ""],
    ["Gift-card purchase discount realised", -o.giftCardDiscountRealised, "good"],
    ["Cashback (conditional, paid later)", -o.cashback, "warn"],
    ["Reward value (estimated)", -o.rewardValue, "warn"],
    ["Payment fee", o.fees, "bad"],
    ["GST on fee", o.gstOnFees, "bad"],
  ] as [string, number, string][]).filter(([, v], i) => i === 0 || v !== 0);
  const benefitChips = (o: FinderOption) => {
    const guaranteedNet = o.guaranteedSavings - o.fees - o.gstOnFees;
    return (
    <p className="mt-2 flex flex-wrap gap-1.5 text-xs">
      {guaranteedNet >= 0 ? (
        <span className={`${chipCls} bg-[var(--good)]/10 text-[var(--good)] ring-1 ring-inset ring-[var(--good)]/40`}>
          {ctx.t("guaranteed")}: {money(guaranteedNet, ctx.cur, ctx.hideBal)} net of fees
        </span>
      ) : (
        <span className={`${chipCls} bg-red-500/10 text-[var(--bad)]`}>
          Fees exceed guaranteed saving by {money(-guaranteedNet, ctx.cur, ctx.hideBal)}
        </span>
      )}
      {o.conditionalSavings > 0 && (
        <span className={`${chipCls} bg-amber-500/15 text-[var(--warn)]`}>
          {ctx.t("conditional")}: {money(o.conditionalSavings, ctx.cur, ctx.hideBal)}
        </span>
      )}
      {o.estimatedSavings > 0 && (
        <span className={`${chipCls} bg-[var(--surface2)] text-[var(--dim)]`}>
          {ctx.t("estimated")}: {money(o.estimatedSavings, ctx.cur, ctx.hideBal)}
        </span>
      )}
      {o.unverified && (
        <span className={`${chipCls} bg-red-500/10 text-[var(--bad)]`}>{ctx.t("notVerified")}</span>
      )}
      {o.offerId && offerById.get(o.offerId) && offerPossiblyEligible(offerById.get(o.offerId)!) && (
        <span className={`${chipCls} bg-amber-500/15 text-[var(--warn)]`}>{ctx.t("calcPossibly")}</span>
      )}
      {o.sourceKind === "personal" && (
        <span className={`${chipCls} bg-[var(--surface2)] text-[var(--dim)]`}>Personal offer</span>
      )}
      {o.sourceKind === "community" && (
        <span className={`${chipCls} bg-[var(--surface2)] text-[var(--dim)]`}>Community offer</span>
      )}
    </p>
    );
  };
  const findBestDeal = () => {
    keyActionFeedback("select");
    setMerchantSearched(true);
    if (merchant.trim()) {
      ctx.patchPrefs(recordMerchantSearch(ctx.prefs, merchant, todayISO()));
    }
    resultsRef.current?.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth", block: "start" });
  };
  const shareText = winner
    ? [
        `${ctx.t("smartestPayment")} — ${merchant.trim() || category} ${money(amount, ctx.cur, ctx.hideBal)}`,
        `${ctx.t("bestPaymentMethod")}: ${winner.label}`,
        `${ctx.t("totalBenefit")}: ${money(winner.netSavings, ctx.cur, ctx.hideBal)} (${ctx.t("guaranteed")} ${money(winner.guaranteedSavings, ctx.cur, ctx.hideBal)}`
          + `${winner.conditionalSavings > 0 ? ` · ${ctx.t("conditional")} ${money(winner.conditionalSavings, ctx.cur, ctx.hideBal)}` : ""}`
          + `${winner.estimatedSavings > 0 ? ` · ${ctx.t("estimated")} ${money(winner.estimatedSavings, ctx.cur, ctx.hideBal)}` : ""})`,
        `${ctx.t("finalEffectiveCost")}: ${money(winner.effectiveCost, ctx.cur, ctx.hideBal)}`,
        "Shared from My Card Offers — re-check the official offer page before paying.",
      ].join("\n")
    : "";
  const shareResult = async () => {
    if (!winner) return;
    const nav = navigator as Navigator & { share?: (d: { title: string; text: string }) => Promise<void> };
    if (nav.share) {
      try { await nav.share({ title: ctx.t("smartestPayment"), text: shareText }); return; }
      catch { /* fall through to copy */ }
    }
    await copyText(shareText, ctx.toast, "Result copied to share");
  };
  const shareOnWhatsApp = (text: string) => {
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer");
  };
  const allShareText = allWinner
    ? [
        `${ctx.t("calcAll")} — ${merchant.trim() || category} ${money(amount, ctx.cur, ctx.hideBal)}`,
        `${allWinner.label} se ${money(allWinner.netSavings, ctx.cur, ctx.hideBal)} bachat`
          + ` (${ctx.t("calcNeedCard").toLowerCase()})`,
        "Shared from My Card Offers — re-check the official offer page before paying.",
      ].join("\n")
    : "";
  const shareImage = async () => {
    if (!winner) return;
    try {
      const canvas = document.createElement("canvas");
      canvas.width = 1080; canvas.height = 620;
      const g = canvas.getContext("2d");
      if (!g) throw new Error("no canvas");
      g.fillStyle = "#111111"; g.fillRect(0, 0, 1080, 620);
      g.strokeStyle = "#D6B878"; g.lineWidth = 3; g.strokeRect(28, 28, 1024, 564);
      g.fillStyle = "#C4B5FD"; g.font = "600 34px Georgia, serif";
      g.fillText(ctx.t("smartestPayment"), 64, 110);
      g.fillStyle = "#FFFFFF"; g.font = "700 52px Georgia, serif";
      g.fillText(winner.label.slice(0, 34), 64, 190);
      g.font = "400 36px sans-serif"; g.fillStyle = "#C4B5FD";
      g.fillText(`${merchant.trim() || category} · ${money(amount, ctx.cur, ctx.hideBal)}`, 64, 255);
      g.fillStyle = "#FFFFFF"; g.font = "700 72px sans-serif";
      g.fillText(`Save ${money(winner.netSavings, ctx.cur, ctx.hideBal)}`, 64, 370);
      g.fillStyle = "#FFFFFF"; g.font = "400 36px sans-serif";
      g.fillText(`${ctx.t("guaranteed")} ${money(winner.guaranteedSavings, ctx.cur, ctx.hideBal)}`
        + (winner.conditionalSavings > 0 ? ` · ${ctx.t("conditional")} ${money(winner.conditionalSavings, ctx.cur, ctx.hideBal)}` : "")
        + (winner.estimatedSavings > 0 ? ` · ${ctx.t("estimated")} ${money(winner.estimatedSavings, ctx.cur, ctx.hideBal)}` : ""), 64, 445);
      g.fillText(`${ctx.t("finalEffectiveCost")}: ${money(winner.effectiveCost, ctx.cur, ctx.hideBal)}`, 64, 510);
      g.fillStyle = "#C4B5FD"; g.font = "600 28px sans-serif";
      g.fillText("My Card Offers · No card details shared", 64, 565);
      const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/png"));
      if (!blob) throw new Error("no blob");
      const file = new File([blob], "smartest-payment.png", { type: "image/png" });
      const nav = navigator as Navigator & {
        canShare?: (d: { files: File[] }) => boolean;
        share?: (d: { files: File[]; title: string }) => Promise<void>;
      };
      if (nav.canShare?.({ files: [file] }) && nav.share) {
        await nav.share({ files: [file], title: ctx.t("smartestPayment") });
        ctx.toast("Result image shared (no card details)");
      } else {
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url; a.download = "smartest-payment.png"; a.click();
        URL.revokeObjectURL(url);
        ctx.toast("Result image downloaded (no card details)");
      }
    } catch { ctx.toast("Could not create the result image"); }
  };

  // Smart-match summary: each figure is picked from ONE ranked option —
  // never summed across options, so nothing is double-counted.
  const bestBankOffer = eligible.find((o) => (o.kind === "card" || o.kind === "upi") && o.offerId);
  const highestCashback = [...eligible].sort((a, b) => b.cashback - a.cashback)[0];
  const bestGift = [...eligible].filter((o) => o.kind === "giftcard")
    .sort((a, b) => b.giftCardDiscountRealised - a.giftCardDiscountRealised)[0];
  const bestCouponOpt = [...eligible].sort((a, b) => b.couponDiscount - a.couponDiscount)[0];
  const bestRewards = [...eligible].sort((a, b) => b.rewardValue - a.rewardValue)[0];
  const hasRewardRate = activeCards.some((c) =>
    Number(c.data.rewardRate) > 0 || Number(c.data.baseRewardPercent) > 0);
  const summary: [string, string][] = winner ? [
    ["Best bank offer", bestBankOffer ? `${bestBankOffer.label} · ${money(bestBankOffer.instantDiscount + bestBankOffer.cashback, ctx.cur, ctx.hideBal)}` : "None matched"],
    ["Highest cashback", highestCashback && highestCashback.cashback > 0 ? `${money(highestCashback.cashback, ctx.cur, ctx.hideBal)} · ${highestCashback.label}` : "None"],
    ["Best gift-card discount", bestGift && bestGift.giftCardDiscountRealised > 0 ? `${money(bestGift.giftCardDiscountRealised, ctx.cur, ctx.hideBal)} · ${bestGift.label}` : "None"],
    ["Best coupon", bestCouponOpt && bestCouponOpt.couponDiscount > 0 ? `${money(bestCouponOpt.couponDiscount, ctx.cur, ctx.hideBal)} · ${bestCouponOpt.label}` : "None"],
    ["Reward benefits", bestRewards && bestRewards.rewardValue > 0
      ? `≈ ${money(bestRewards.rewardValue, ctx.cur, ctx.hideBal)} · ${bestRewards.label}`
      : hasRewardRate ? "Rate entered — no reward value on this purchase" : "None entered"],
    ["Fees + GST (winner)", money(winner.fees + winner.gstOnFees, ctx.cur, ctx.hideBal)],
  ] : [];

  return (
    <section aria-label={ctx.t("smartestPayment")} className={`${cardCls} p-4 min-[480px]:p-5`}>
      <p className="eyebrow text-[var(--accent)]">{ctx.t("paySmarter")}</p>
      <h2 className={`mt-1 flex items-center gap-2 font-bold tracking-tight text-[var(--text)] ${prominent ? "text-[24px]" : "font-['Fraunces',Manrope,system-ui,sans-serif] tracking-tight text-xl font-semibold"}`}>
        <Sparkles size={prominent ? 23 : 19} className="text-[var(--accent)]" />
        {prominent ? ctx.t("whichCardToday") : ctx.t("smartestPayment")}
      </h2>
      <p className="mt-1 text-sm text-[var(--dim)]">
        Compares every saved payment method — cards, UPI-linked cards, bank offers,
        gift cards, coupons and saved promos — for this purchase.
      </p>
      <div className="mt-3">
        <SegTabs label="Calculator view" value={calcView} onChange={setCalcView} className="w-full"
          options={[["mine", ctx.t("calcMine")], ["all", ctx.t("calcAll")]] as const} />
        <p className="mt-1.5 text-xs text-[var(--dim)]" role="status">
          {calcView === "mine" ? ctx.t("calcMineSub") : ctx.t("calcAllSub")}
        </p>
      </div>
      {ctx.hideBal && (
        <p className="mt-1 text-xs font-semibold text-[var(--dim)]" role="status">
          Amounts are masked by your Hide balances privacy setting — turn it off in Profile to see figures.
        </p>
      )}
      <div className="finder-form mt-3 grid grid-cols-1 min-[480px]:grid-cols-2 gap-3 lg:grid-cols-3">
        <Field label={ctx.t("calcSearchMerchant")}>
          <span className="relative block">
            <input aria-label="Merchant" className={`${inputCls} pr-11`} placeholder="e.g. Myntra, khana, flight"
              role="combobox" aria-expanded={merchantSuggestions.length > 0}
              aria-controls="finder-merchant-suggestions" autoComplete="off"
              value={merchant}
              onFocus={() => setMerchantFocus(true)}
              onBlur={() => window.setTimeout(() => setMerchantFocus(false), 150)}
              onChange={(e) => { setMerchant(e.target.value); setMerchantSearched(false); }}
              onKeyDown={(e) => {
                if (e.key === "Escape") setMerchantFocus(false);
                if (e.key === "Enter" && merchantSuggestions.length > 0) {
                  e.preventDefault();
                  const first = merchantSuggestions[0]!;
                  if (first.kind === "merchant") { setMerchant(first.entry.name); setCategory("Any"); }
                  else { setCategory(first.category); setMerchant(""); }
                  setMerchantFocus(false); setMerchantSearched(true);
                }
              }} />
            {merchantSuggestions.length > 0 && (
              <span id="finder-merchant-suggestions" role="listbox" aria-label="Merchant suggestions"
                className="absolute left-0 right-0 top-full z-30 mt-1 block max-h-72 overflow-y-auto rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)] p-1.5 shadow-[0_18px_40px_-18px_rgba(0,0,0,0.65)]">
                {merchantSuggestions.map((sug) => sug.kind === "category" ? (
                  <button key={`cat-${sug.category}`} type="button" role="option" aria-selected={false}
                    className="flex min-h-11 w-full items-center gap-2 rounded-xl px-3 text-left text-sm font-semibold text-[var(--text)] hover:bg-[var(--surface2)]"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => { setCategory(sug.category); setMerchant(""); setMerchantFocus(false); setMerchantSearched(true); }}>
                    <Sparkles size={16} className="shrink-0 text-[var(--accent)]" />
                    <span className="min-w-0 flex-1 truncate">{sug.category} (category)</span>
                    <span className="text-xs font-medium text-[var(--dim)]">{sug.matchedWord}</span>
                  </button>
                ) : (
                  <button key={canonicalMerchantName(sug.entry.name)} type="button" role="option" aria-selected={false}
                    className="flex min-h-11 w-full items-center gap-2 rounded-xl px-3 text-left text-sm font-semibold text-[var(--text)] hover:bg-[var(--surface2)]"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => { setMerchant(sug.entry.name); setCategory("Any"); setMerchantFocus(false); setMerchantSearched(true); }}>
                    <BrandBadge name={sug.entry.name} kind="merchant" brands={ctx.brands} showName={false} />
                    <span className="min-w-0 flex-1 truncate">{sug.entry.name}</span>
                    <span className="shrink-0 text-xs font-medium text-[var(--dim)]">
                      {sug.entry.liveOffers > 0
                        ? `${sug.entry.liveOffers} live offer${sug.entry.liveOffers === 1 ? "" : "s"}`
                        : "no live offer"}
                    </span>
                  </button>
                ))}
              </span>
            )}
            <button type="button" disabled={!merchant.trim()}
              aria-label={isFavMerchant ? `Remove ${merchant} from favourite merchants` : `Save ${merchant || "merchant"} as favourite`}
              aria-pressed={isFavMerchant}
              className={`absolute right-1 top-1/2 flex min-h-11 min-w-11 -translate-y-1/2 items-center justify-center rounded-full disabled:opacity-30 ${isFavMerchant ? "text-[var(--warn)]" : "text-[var(--dim)]"}`}
              onClick={() => ctx.patchPrefs({
                favouriteMerchants: toggleFavourite(ctx.prefs.favouriteMerchants, merchant.trim()),
              })}>
              <Star size={18} fill={isFavMerchant ? "currentColor" : "none"} />
            </button>
          </span>
        </Field>
        <Field label="Amount (₹)">
          <input aria-label="Purchase amount" type="number" min={0} className={inputCls} value={amountRaw}
            aria-invalid={!!amountError} onChange={(e) => setAmountRaw(e.target.value)} />
          {amountError && <span className="field-error" role="alert">{amountError}</span>}
        </Field>
        <Field label={ctx.t("calcDay")}>
          <input aria-label="Order day" type="date" className={inputCls} value={orderDay}
            min={todayISO()} onChange={(e) => setOrderDay(e.target.value || todayISO())} />
          {orderDay !== todayISO() && (
            <span className="mt-1 block text-xs text-[var(--dim)]">
              Offers and day-restrictions are checked as of {fmtDate(orderDay)}.
            </span>
          )}
        </Field>
        <Field label="Category">
          <select aria-label="Purchase category" className={inputCls} value={category} onChange={(e) => setCategory(e.target.value)}>
            <option>Any</option>
            {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
          </select>
        </Field>
        <Field label="Channel">
          <SegTabs label="Online or offline" value={channel} onChange={setChannel} className="finder-channel-tabs w-full"
            options={[["online", "Online"], ["offline", "Offline"]] as const} />
        </Field>
        <div className="col-span-1 min-w-0 min-[480px]:col-span-2 lg:col-span-1">
        <Field label="Payment method">
          <select aria-label="Payment method filter" className={inputCls} value={methodFilter}
            onChange={(e) => setMethodFilter(e.target.value as "all" | PaymentMethodKind)}>
            <option value="all">All my methods</option>
            <option value="card">Cards only</option>
            <option value="upi">UPI only</option>
            <option value="giftcard">Gift cards only</option>
            <option value="coupon">Coupons only</option>
            <option value="offer">Saved promos only</option>
          </select>
        </Field>
        </div>
        <div className="finder-fee-grid col-span-1 grid grid-cols-1 min-[480px]:col-span-2 min-[480px]:grid-cols-2 gap-3 lg:col-span-1">
          <Field label="Extra fee (₹)">
            <input aria-label="Extra fee" type="number" min={0} className={inputCls} value={feeRaw}
              aria-invalid={!!feeError} onChange={(e) => setFeeRaw(e.target.value)} />
            {feeError && <span className="field-error" role="alert">{feeError}</span>}
          </Field>
          <Field label="GST on fee (%)">
            <input aria-label="GST percent on fee" type="number" min={0} max={100} className={inputCls} value={gstRaw}
              aria-invalid={!!gstError} onChange={(e) => setGstRaw(e.target.value)} />
            {gstError && <span className="field-error" role="alert">{gstError}</span>}
          </Field>
        </div>
      </div>
      <div className="finder-whatif mt-3">
        <label className={labelCls} htmlFor="whatif-amount">
          {amountError
            ? `${ctx.t("whatIfSpend")} — enter a valid amount above`
            : `${ctx.t("whatIfSpend")} ${money(amount, ctx.cur, ctx.hideBal)}?`}
        </label>
        <input id="whatif-amount" aria-label={ctx.t("whatIfSpend")} type="range" min={100} max={50000} step={100}
          className="lp-range w-full" disabled={!!amountError || amountRaw.trim() === ""}
          aria-valuetext={amountError ? "Invalid amount" : money(amount, ctx.cur, ctx.hideBal)}
          value={Math.min(50000, Math.max(100, amount || 100))}
          onChange={(e) => setAmount(Number(e.target.value))} />
        {!amountError && amount > 0 && (amount < 100 || amount > 50000) && (
          <p className="mt-1 text-xs text-[var(--dim)]">
            Slider range is {money(100, ctx.cur, ctx.hideBal)}–{money(50000, ctx.cur, ctx.hideBal)} and shows the nearest end;
            your typed {money(amount, ctx.cur, ctx.hideBal)} is what the ranking uses.
          </p>
        )}
      </div>
      {(
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-[var(--dim)]">{ctx.t("merchantIntelligence")}:</span>
          {finderMerchantChips(ctx.prefs.favouriteMerchants, top, 8).concat(
            finderMerchantChips(ctx.prefs.favouriteMerchants, top, 8).length > 0 ? []
            : ["Swiggy", "Zomato", "Amazon", "Flipkart", "Myntra", "BookMyShow", "MakeMyTrip", "Blinkit"].map((name) => ({ name, isFavourite: false, count: 0 })),
          ).map((chip) => { const m = chip.name; return (
            <button key={canonicalMerchantName(m)} type="button" onClick={() => setMerchant(m)}
              aria-pressed={canonicalMerchantName(merchant) === canonicalMerchantName(m)}
              className={`inline-flex min-h-11 max-w-full items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold ${canonicalMerchantName(merchant) === canonicalMerchantName(m) ? "border-transparent bg-[linear-gradient(135deg,#111111,#2B2B2B)] text-white shadow-[0_8px_20px_-10px_rgba(0,0,0,0.8)] ring-2 ring-inset ring-white/40" : "border-[var(--border)] bg-[var(--surface)] text-[var(--dim)] hover:text-[var(--text)]"}`}>
              {chip.isFavourite && <Star size={14} fill="currentColor" aria-hidden />}
              <BrandBadge name={m} kind="merchant" brands={ctx.brands} showName={false} />
              <span className="sr-only">{m}</span>
              {chip.count > 0 ? ` · ${chip.count}×` : ""}
            </button>
          ); })}
          <span className="w-full text-xs text-[var(--dim)]">
            Shortcuts only — search above covers {merchantIndex.length} merchants, type any name.
          </span>
        </div>
      )}
      {relevantOffers.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-2 text-sm text-[var(--dim)]">
          <BrandSticker name={merchant.trim()} kind="merchant" brands={ctx.brands} size="md" />
          <span>Live verified offers ({channel}{category !== "Any" ? ` · ${category}` : ""}):</span>
          {relevantOffers.map((o) => (
            <span key={o.id} className="inline-flex items-center gap-2">
              <BankLogo name={o.issuer} brands={ctx.brands} size="sm" />
              <span>{o.title}</span>
            </span>
          ))}
        </div>
      )}
      {showHonestState && mState && (
        <div className="mt-3 rounded-[24px] border border-[var(--border)] bg-[var(--surface2)] p-4" role="status">
          <p className="flex flex-wrap items-center gap-2 font-bold text-[var(--text)]">
            <BrandSticker name={merchant.trim()} kind="merchant" brands={ctx.brands} size="md" />
            {ctx.t("calcNoLiveOffer")}
          </p>
          <p className="mt-1.5 text-sm text-[var(--dim)]">
            {mState.kind === "expired-only"
              ? ctx.t("calcExpiredOnly").replace("{date}", fmtDate(mState.expiredOffer.validTill))
                + ` (${mState.expiredOffer.issuer}: ${mState.expiredOffer.title})`
              : mState.kind === "known-no-offer" ? ctx.t("calcKnownNoOffer")
              : ctx.t("calcUnknownMerchant")}
          </p>
          <button type="button" aria-pressed={watchingMerchant}
            className={`${watchingMerchant ? btnPrimary : btnGhost} mt-3 min-h-11`}
            onClick={() => ctx.patchPrefs({
              follows: toggleFollow(ctx.prefs.follows, "merchant", merchant.trim(), todayISO()),
            })}>
            <Eye size={16} /> {watchingMerchant ? ctx.t("calcWatching") : ctx.t("calcWatch")}
          </button>
          <p className="mt-1.5 text-xs text-[var(--dim)]">{ctx.t("inAppOnlyNote")}</p>
          {categoryAlternatives.length > 0 && (
            <div className="mt-3 border-t border-[var(--border)] pt-3">
              <p className="text-sm font-semibold text-[var(--text)]">
                {ctx.t("calcCategoryAlt").replace("{merchant}", merchant.trim())}
              </p>
              <ul className="mt-1.5 space-y-1 text-sm text-[var(--dim)]">
                {categoryAlternatives.map((o) => (
                  <li key={o.id} className="flex flex-wrap items-center gap-x-2">
                    <BrandBadge name={o.merchant} kind="merchant" brands={ctx.brands} showName={false} />
                    <span><strong className="text-[var(--text)]">{o.merchant}</strong> — {o.title} ({o.issuer})</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
      {!hasUpiCard && calcView === "mine" && (
        <p className="mt-2 text-xs text-[var(--dim)]">
          No UPI-linked card marked yet — edit a RuPay card and mark it UPI-linked to compare UPI
          benefits. UPI benefits are never assumed without your data.
        </p>
      )}
      <Magnetic className="mt-4">
          <Field label="EMI months (optional, for EMI offers)"><input aria-label="EMI months" type="number" min={0} className={inputCls} value={emiMonths} onChange={(e) => setEmiMonths(e.target.value)} /></Field>
          <Field label="EMI rate % p.a. (optional)"><input aria-label="EMI rate percent" type="number" min={0} className={inputCls} value={emiRate} onChange={(e) => setEmiRate(e.target.value)} /></Field>
        <label className="finder-check flex min-h-11 items-start gap-2.5 py-2 pr-16 text-sm font-medium text-[var(--text)] lg:pr-0">
          <input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-[#111111]" checked={stackCoupon}
            onChange={(e) => setStackCoupon(e.target.checked)} />
          <span className="min-w-0 flex-1">My wallet coupon stacks with the card offer (only if terms allow)</span>
        </label>
        <label className="finder-check flex min-h-11 items-start gap-2.5 py-2 pr-16 text-sm font-medium text-[var(--text)] lg:pr-0">
          <input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-[#111111]" checked={includeUnverifiedPersonal}
            onChange={(e) => setIncludeUnverifiedPersonal(e.target.checked)} />
          <span className="min-w-0 flex-1">Include my unverified personal offers (conditional, never guaranteed)</span>
        </label>
        <button type="button" className={`${btnPrimary} min-h-11 px-7`} onClick={findBestDeal}>
          <Sparkles size={16} /> {ctx.t("findBestDeal")}
        </button>
      </Magnetic>

      <div ref={resultsRef} className="scroll-mt-24">
        {samplePreview && (
          <div className="mt-4 rounded-[24px] bg-[var(--surface2)] p-4 text-sm text-[var(--dim)]" role="status">
            <p><strong className="text-[var(--text)]">Sample-card preview.</strong>{" "}
              Ranking the {sampleCards.length} sample / popular cards you added — they aren't
              confirmed as your cards yet. Add each card's last 4 digits in Cards to make it
              yours; until then treat these savings as a preview, not your wallet.</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" className={btnPrimary} onClick={() => ctx.go("cards")}>Confirm my cards</button>
            </div>
          </div>
        )}
        {calcView === "mine" && activeCards.length === 0 && sampleCards.length === 0 && (
          <div className="mt-4 rounded-[24px] bg-[var(--surface2)] p-4 text-sm text-[var(--dim)]">
            <p className="font-bold text-[var(--text)]">{ctx.t("calcPickCards")}</p>
            <p className="mt-1">{ctx.t("calcPickCardsSub")}</p>
            {tempCards.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-2" aria-label="Selected cards">
                {tempCards.map((t) => {
                  const card = allCatalogCards.find((c) => c.id === t.id);
                  if (!card) return null;
                  return (
                    <span key={t.id} className="inline-flex min-h-11 flex-wrap items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--surface)] py-1 pl-3 pr-1 text-xs font-semibold text-[var(--text)]">
                      {card.bank} {card.name}
                      {card.networks.length > 1 ? (
                        <select aria-label={`Network for ${card.name}`} value={t.network}
                          className="min-h-9 rounded-full bg-[var(--surface2)] px-2 text-xs font-semibold text-[var(--text)]"
                          onChange={(e) => setTempCards(tempCards.map((x) => x.id === t.id ? { ...x, network: e.target.value } : x))}>
                          {card.networks.map((n) => <option key={n} value={n}>{n}</option>)}
                        </select>
                      ) : <span className="text-[var(--dim)]">{t.network}</span>}
                      <button type="button" aria-label={`Remove ${card.name}`}
                        className="flex min-h-9 min-w-9 items-center justify-center rounded-full text-[var(--dim)] hover:text-[var(--text)]"
                        onClick={() => setTempCards(tempCards.filter((x) => x.id !== t.id))}>
                        <X size={14} />
                      </button>
                    </span>
                  );
                })}
                <span className="inline-flex items-center text-xs font-medium text-[var(--dim)]">{ctx.t("calcExampleSelection")}</span>
              </div>
            )}
            <input aria-label="Search cards to select" className={`${inputCls} mt-3`}
              placeholder="Card search karo — e.g. HDFC Millennia, Amazon Pay"
              value={tempCardQuery} onChange={(e) => setTempCardQuery(e.target.value)} />
            {tempCardQuery.trim() !== "" && (
              <div className="mt-2 space-y-1" role="listbox" aria-label="Card suggestions">
                {searchCatalog(tempCardQuery, undefined,
                  ctx.remoteCatalogCards.filter((c) => !CARD_CATALOG.some((s2) => s2.id === c.id)))
                  .filter((c) => !c.placeholder && c.status !== "discontinued" && c.status !== "closed-to-new"
                    && !tempCards.some((t) => t.id === c.id))
                  .slice(0, 8)
                  .map((c) => (
                    <button key={c.id} type="button" role="option" aria-selected={false}
                      className="flex min-h-11 w-full flex-wrap items-center gap-x-2 rounded-xl bg-[var(--surface)] px-3 py-2 text-left text-sm font-semibold text-[var(--text)] hover:ring-1 hover:ring-inset hover:ring-[var(--accent)]"
                      onClick={() => {
                        setTempCards([...tempCards, { id: c.id, network: c.networks[0] ?? "" }]);
                        setTempCardQuery("");
                      }}>
                      <BankLogo name={c.bank} brands={ctx.brands} size="sm" />
                      <span className="min-w-0 flex-1">{c.bank} {c.name}</span>
                      <span className="text-xs font-medium text-[var(--dim)]">{c.type} · {c.networks.join("/")}</span>
                    </button>
                  ))}
              </div>
            )}
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" className={btnPrimary} onClick={() => ctx.openForm("card")}><Plus size={16} /> {ctx.t("addCard")}</button>
              <StarterCardsButton ctx={ctx} />
            </div>
          </div>
        )}

        {calcView === "all" ? (
          <div className="mt-5" aria-label={ctx.t("calcAll")}>
            {!merchant.trim() && category !== "Any" && (
              <p className="mb-3 text-sm font-semibold text-[var(--dim)]" role="status">
                {ctx.t("calcCategoryMode").replace("{category}", category)}
              </p>
            )}
            {allWinner ? (
              <>
                <ol className="space-y-3">
                  {allOptions.map((o, i) => {
                    const offer = o.offerId ? offerById.get(o.offerId) : undefined;
                    const recData = allRecById.get(o.id)?.data;
                    const owned = recData
                      ? ownsCatalogCard(
                          { bank: String(recData.bank), name: String(recData.name) },
                          [...activeCards.map((c) => c.data),
                           ...tempRecs.map((c) => c.data)])
                      : false;
                    const pct = amount > 0 ? Math.round((o.netSavings / amount) * 1000) / 10 : 0;
                    return (
                      <li key={o.id} style={stagger(i)}
                        className={`anim-stagger rounded-[24px] p-4 ${i === 0
                          ? "border border-[var(--border-strong)] bg-[linear-gradient(135deg,var(--surface2),var(--surface))]"
                          : "bg-[var(--surface2)]"}`}>
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="flex flex-wrap items-center gap-2 font-bold text-[var(--text)]">
                              <span className="brand-row-text min-w-0">{o.label}</span>
                              {i === 0 && <span className={`${chipCls} bg-[linear-gradient(135deg,#111111,#2B2B2B)] text-white`}>{ctx.t("bestValue")}</span>}
                            </p>
                            {o.sublabel && <p className="text-sm text-[var(--dim)]">{o.sublabel}</p>}
                            <p className="mt-1.5 flex flex-wrap gap-1.5">
                              <span className={`${chipCls} ${owned
                                ? "bg-[var(--good)]/10 text-[var(--good)] ring-1 ring-inset ring-[var(--good)]/40"
                                : "bg-amber-500/15 text-[var(--warn)]"}`}>
                                {owned ? `✓ ${ctx.t("calcHaveCard")}` : ctx.t("calcNeedCard")}
                              </span>
                              {((offer && offerPossiblyEligible(offer))
                                || recData?.catalogVerified === false) && (
                                <span className={`${chipCls} bg-amber-500/15 text-[var(--warn)]`}>{ctx.t("calcPossibly")}</span>
                              )}
                            </p>
                          </div>
                          <div className="text-right">
                            <p className="text-xl font-bold leading-none text-[var(--good)]">
                              Save {money(o.netSavings, ctx.cur, ctx.hideBal)}
                            </p>
                            <p className="mt-1 text-xs text-[var(--dim)]">
                              {pct}% effective · pay {money(o.finalPayable, ctx.cur, ctx.hideBal)}
                            </p>
                          </div>
                        </div>
                        {benefitChips(o)}
                        {offer && (
                          <p className="mt-2 text-sm text-[var(--dim)]">
                            {offer.title}
                            {offer.code ? ` · Code: ${offer.code}` : ""}
                            {offer.validTill ? ` · Till ${fmtDate(offer.validTill)}` : ""}
                            {` · Last verified ${fmtDate(offer.lastVerified)}`}
                            {offer.sourceUrl && (
                              <> · <a className="inline-flex items-center gap-1 font-semibold text-[var(--accent)] underline"
                                href={offer.sourceUrl} target="_blank" rel="noreferrer">
                                Official source <ExternalLink size={14} /></a></>
                            )}
                          </p>
                        )}
                        {o.reasons.length > 0 && (
                          <ul className="mt-1.5 list-disc space-y-0.5 pl-5 text-sm text-[var(--dim)]">
                            {o.reasons.slice(0, 3).map((r, j) => <li key={j}>{r}</li>)}
                          </ul>
                        )}
                      </li>
                    );
                  })}
                </ol>
                {allRanked.near.length > 0 && (
                  <div className="mt-4">
                    <h3 className="font-bold text-[var(--text)]">Near misses — minimum spend se neeche</h3>
                    <ul className="mt-1 space-y-1 text-sm text-[var(--dim)]">
                      {allRanked.near.map((o) => (
                        <li key={o.id}>
                          <strong className="text-[var(--text)]">{o.label}</strong> — {money(o.nearMiss!.shortfall, ctx.cur, ctx.hideBal)} aur
                          spend karne par {o.nearMiss!.offerLabel} se lagbhag {money(o.nearMiss!.potentialSaving, ctx.cur, ctx.hideBal)} bachat
                          {" "}({ctx.t("calcNeedCard").toLowerCase()}).
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                <div className="mt-4 flex flex-wrap gap-2">
                  <button type="button" className={`${btnPrimary} min-h-11`}
                    onClick={() => shareOnWhatsApp(allShareText)}>
                    <MessageCircle size={16} /> {ctx.t("calcWhatsApp")}
                  </button>
                  <button type="button" className={`${btnGhost} min-h-11`}
                    onClick={() => void copyText(allShareText, ctx.toast, "Result copied to share")}>
                    <Copy size={16} /> {ctx.t("calcCopyResult")}
                  </button>
                </div>
                <p className="mt-3 text-xs text-[var(--dim)]">{ctx.t("calcAllNote")}</p>
              </>
            ) : (
              <>
                <p className="rounded-[24px] bg-[var(--surface2)] p-4 text-sm text-[var(--dim)]" role="status">
                  {merchant.trim()
                    ? `${merchant.trim()} par kisi catalogue card se eligible bachat nahi mili is amount par.`
                    : "Merchant ya category chuno — bina uske koi merchant-specific offer claim nahi hota."}
                </p>
                {allRanked.near.length > 0 && (
                  <ul className="mt-3 space-y-1 text-sm text-[var(--dim)]">
                    {allRanked.near.map((o) => (
                      <li key={o.id}>
                        <strong className="text-[var(--text)]">{o.label}</strong> — {money(o.nearMiss!.shortfall, ctx.cur, ctx.hideBal)} aur
                        spend karne par lagbhag {money(o.nearMiss!.potentialSaving, ctx.cur, ctx.hideBal)} bachat — {o.nearMiss!.offerLabel}
                      </li>
                    ))}
                  </ul>
                )}
              </>
            )}
          </div>
        ) : (
        <>
        {!winner && options.some(o=>o.matchedHint) && (<div className="mt-4 rounded-[24px] bg-[var(--surface2)] p-4 text-sm text-[var(--dim)]" role="status">{options.filter(o=>o.matchedHint).slice(0,3).map(o=><p key={o.id}>{o.label}: {o.matchedHint!.count} verified offer(s) match this card — enter merchant/category (e.g. {o.matchedHint!.merchant}) to count one. Best potential {money(o.matchedHint!.potentialSaving, ctx.cur, ctx.hideBal)}.</p>)}</div>)}
        {winner && comparison ? (
          <>
            <div className="winner-panel m-result mt-5 rounded-[24px] border border-[var(--border-strong)] bg-[linear-gradient(135deg,var(--surface2),var(--surface))] p-4 shadow-[0_16px_36px_-20px_rgba(0,0,0,0.55)] min-[480px]:p-5"
              aria-label={ctx.t("bestPaymentMethod")}>
              <p className="eyebrow text-[var(--accent)]">{ctx.t("bestPaymentMethod")}</p>
              <div className="mt-3 grid items-center gap-5 sm:grid-cols-[1fr_auto]">
                <div className="min-w-0">
                  <h3 className="flex flex-wrap items-center gap-2 text-xl font-bold text-[var(--text)]">
                    {winner.label}
                    <span className={`${chipCls} bg-[linear-gradient(135deg,#111111,#2B2B2B)] text-white`}>{ctx.t("bestValue")}</span>
                    {samplePreview && winner.kind === "card" && (
                      <span className={`${chipCls} bg-[var(--surface2)] text-[var(--dim)] ring-1 ring-inset ring-[var(--border-strong)]`}>Sample preview — not confirmed as your card</span>
                    )}
                    {tempPreview && winner.kind === "card" && (
                      <span className={`${chipCls} bg-[var(--surface2)] text-[var(--dim)] ring-1 ring-inset ring-[var(--border-strong)]`}>{ctx.t("calcExampleSelection")}</span>
                    )}
                  </h3>
                  {winner.sublabel && <p className="text-sm text-[var(--dim)]">{winner.sublabel}</p>}
                  <p className="mt-2.5 flex flex-wrap items-center gap-2" aria-label="Payment identity">
                    {merchant.trim() && <BrandSticker name={merchant.trim()} kind="merchant" brands={ctx.brands} size="md" />}
                    {winnerCard && <BankLogo name={winnerCard.data.bank} brands={ctx.brands} size="md" />}
                    {winnerCard && <NetworkLogo name={winnerCard.data.network} brands={ctx.brands} size="md" />}
                    {!winnerCard && (winner.kind === "giftcard" || winner.kind === "coupon") && (
                      <BrandSticker name={winner.label} kind="merchant" brands={ctx.brands} size="md" />
                    )}
                  </p>
                  <p className="mt-2 text-[34px] font-bold leading-none text-[var(--good)]">
                    Save <CountUp value={winner.netSavings} format={(n) => money(n, ctx.cur, ctx.hideBal)} />
                  </p>
                  <p className="mt-1 text-sm text-[var(--dim)]">
                    Payable today: <strong className="text-[var(--text)]">{money(winner.payableToday, ctx.cur, ctx.hideBal)}</strong>
                    {" "}on {money(amount, ctx.cur, ctx.hideBal)}{merchant.trim() ? ` at ${merchant.trim()}` : ""} — later cashback/rewards reduce effective cost, not today's payable
                  </p>{benefitChips(winner)}
                  <ul className="mt-3 list-disc space-y-0.5 pl-5 text-sm text-[var(--dim)]">
                    {comparison.reasons.map((r, i) => <li key={i}>{r}</li>)}
                  </ul>
                  <div className="mt-4 flex flex-wrap gap-2">
                    {!tempPreview && (
                      <button type="button" className={`${btnPrimary} min-h-11`}
                        onClick={() => { setConfirmOpt(winner); setActualSaving(String(winner.netSavings)); }}>
                        <Check size={16} /> {ctx.t("iPaidWithThis")}
                      </button>
                    )}
                    <button type="button" className={`${btnPrimary} min-h-11`}
                      onClick={() => shareOnWhatsApp(shareText)}>
                      <MessageCircle size={16} /> {ctx.t("calcWhatsApp")}
                    </button>
                    <button type="button" className={`${btnGhost} min-h-11`}
                      onClick={() => void copyText(shareText, ctx.toast, "Result copied to share")}>
                      <Copy size={16} /> {ctx.t("calcCopyResult")}
                    </button>
                    <button type="button" className={`${btnGhost} min-h-11`} onClick={() => void shareResult()}>
                      <Share2 size={16} /> {ctx.t("shareResult")}
                    </button>
                    <button type="button" className={`${btnGhost} min-h-11`} onClick={() => void shareImage()}>
                      <Download size={16} /> {ctx.t("shareResult")} (image)
                    </button>
                  </div>
                </div>
                {winnerCard && (
                  <div className="winner-card mx-auto w-[min(300px,80vw)]">
                    <CardVisual design={designForUserCard(winnerCard.data)} bank={winnerCard.data.bank}
                      name={winnerCard.data.name} network={winnerCard.data.network} type={winnerCard.data.type}
                      last4={winnerCard.data.last4} hideDetails={!!ctx.settings.hideCardDetails}
                      size="md" style={{ width: "100%" }} />
                    <p className="mt-1.5 text-center text-[11px] text-[var(--dim)]">{ctx.t("illustrativeNote")}</p>
                  </div>
                )}
              </div>
              <dl className="mt-4 space-y-1 border-t border-[var(--border)] pt-3 text-sm">
                {breakdown(winner).map(([label, v, tone]) => (
                  <div key={label} className="flex justify-between">
                    <dt className="text-[var(--dim)]">{label}</dt>
                    <dd className={`font-semibold ${tone === "good" ? "text-[var(--good)]" : tone === "bad" ? "text-[var(--bad)]" : tone === "warn" ? "text-[var(--warn)]" : "text-[var(--text)]"}`}>
                      {v < 0 ? `−${money(-v, ctx.cur, ctx.hideBal)}` : money(v, ctx.cur, ctx.hideBal)}
                    </dd>
                  </div>
                ))}
                <div className="flex justify-between border-t border-[var(--border)] pt-1.5">
                  <dt className="font-semibold text-[var(--text)]">{ctx.t("totalBenefit")}</dt>
                  <dd className="shrink-0 text-right tabular-nums font-extrabold text-[var(--good)]">{money(winner.netSavings, ctx.cur, ctx.hideBal)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="font-semibold text-[var(--text)]">{ctx.t("finalEffectiveCost")}</dt>
                  <dd className="shrink-0 text-right tabular-nums font-extrabold text-[var(--text)]">{money(winner.effectiveCost, ctx.cur, ctx.hideBal)}</dd>
                </div>
              </dl>
            </div>

            {summary.length > 0 && (
              <div className="mt-4 grid grid-cols-1 gap-2 min-[400px]:grid-cols-2 lg:grid-cols-4" aria-label="Smart match summary">
                {summary.map(([label, value]) => (
                  <div key={label} className="rounded-[24px] bg-[var(--surface2)] px-3.5 py-3">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--dim)]">{label}</p>
                    <p className="mt-0.5 break-words [overflow-wrap:anywhere] text-sm font-bold text-[var(--text)]" title={value}>{value}</p>
                  </div>
                ))}
              </div>
            )}

            {topEligible.length > 1 && (
              <h3 className="mt-5 font-bold text-[var(--text)]">
                Other top methods compared
                {eligible.length > topEligible.length
                  ? <span className="ml-2 text-sm font-medium text-[var(--dim)]">(of {eligible.length} eligible methods — showing top {topEligible.length})</span>
                  : null}
              </h3>
            )}

            <ol className="mt-3 space-y-3" aria-label="Other top payment methods">
              {topEligible.slice(1).map((o, i) => {
                const expanded = expandedId === o.id;
                return (
                  <li key={o.id} style={stagger(i)}
                    className="anim-stagger rounded-[24px] bg-[var(--surface2)] p-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="flex flex-wrap items-center gap-2 font-bold text-[var(--text)]">
                          {(() => {
                            const oc = (o.kind === "card" || o.kind === "upi")
                              ? ctx.cards.find((c) => c.id === o.id.replace(/-upi$/, "")) : undefined;
                            return oc
                              ? <><BankLogo name={oc.data.bank} brands={ctx.brands} size="sm" /><NetworkLogo name={oc.data.network} brands={ctx.brands} size="sm" /></>
                              : <BrandBadge name={o.label} kind="merchant" brands={ctx.brands} showName={false} />;
                          })()}
                          <span className="brand-row-text min-w-0">{o.label}</span>
                        </p>
                        {o.sublabel && <p className="text-sm text-[var(--dim)]">{o.sublabel}</p>}
                      </div>
                      <div className="text-right">
                        <p className="font-['Fraunces',Manrope,system-ui,sans-serif] tracking-tight text-xl font-bold leading-none text-[var(--good)]">Save {money(o.netSavings, ctx.cur, ctx.hideBal)}</p>
                        <p className="mt-1 text-xs text-[var(--dim)]">You pay {money(o.finalPayable, ctx.cur, ctx.hideBal)}</p>
                      </div>
                    </div>
                    {benefitChips(o)}
                    <div className="mt-2 flex flex-wrap gap-2">
                      <button type="button" aria-expanded={expanded}
                        className="flex min-h-11 items-center gap-1 text-sm font-semibold text-[var(--accent)]"
                        onClick={() => setExpandedId(expanded ? null : o.id)}>
                        Calculation <ChevronDown size={16} className={expanded ? "rotate-180 transition-transform" : "transition-transform"} />
                      </button>
                      <button type="button" className="flex min-h-11 items-center gap-1 text-sm font-semibold text-[var(--dim)]"
                        onClick={() => { setConfirmOpt(o); setActualSaving(String(o.netSavings)); }}>
                        <Check size={16} /> {ctx.t("iPaidWithThis")}
                      </button>
                    </div>
                    {expanded && (
                      <div className="m-result">
                        <dl className="mt-2 space-y-1 text-sm">
                          {breakdown(o).map(([label, v, tone]) => (
                            <div key={label} className="flex justify-between">
                              <dt className="text-[var(--dim)]">{label}</dt>
                              <dd className={`font-semibold ${tone === "good" ? "text-[var(--good)]" : tone === "bad" ? "text-[var(--bad)]" : tone === "warn" ? "text-[var(--warn)]" : "text-[var(--text)]"}`}>
                                {v < 0 ? `−${money(-v, ctx.cur, ctx.hideBal)}` : money(v, ctx.cur, ctx.hideBal)}
                              </dd>
                            </div>
                          ))}
                          <div className="flex justify-between border-t border-[var(--border)] pt-1.5">
                            <dt className="font-semibold text-[var(--text)]">{ctx.t("totalBenefit")}</dt>
                            <dd className="shrink-0 text-right tabular-nums font-extrabold text-[var(--good)]">{money(o.netSavings, ctx.cur, ctx.hideBal)}</dd>
                          </div>
                          <div className="flex justify-between">
                            <dt className="font-semibold text-[var(--text)]">{ctx.t("finalEffectiveCost")}</dt>
                            <dd className="shrink-0 text-right tabular-nums font-extrabold text-[var(--text)]">{money(o.effectiveCost, ctx.cur, ctx.hideBal)}</dd>
                          </div>
                        </dl>
                        {o.reasons.length > 0 && (
                          <ul className="mt-2 list-disc space-y-0.5 pl-5 text-sm text-[var(--dim)]">
                            {o.reasons.map((r, j) => <li key={j}>{r}</li>)}
                          </ul>
                        )}
                      </div>
                    )}
                  </li>
                );
              })}
            </ol>
          </>
        ) : amount > 0 && (finderCards.length > 0 || ctx.wallet.length > 0 || ctx.offers.length > 0) ? (
          <p className="mt-4 rounded-[24px] bg-[var(--surface2)] p-4 text-sm text-[var(--dim)]">
            No eligible payment method beats paying {money(amount, ctx.cur, ctx.hideBal)} in full
            {merchant.trim() ? ` at ${merchant.trim()}` : ""} right now.
            {methodFilter === "upi" && !hasUpiCard
              ? " No card is marked UPI-linked, so no UPI benefit can be claimed."
              : ""}
          </p>
        ) : null}
        {nearMisses.length > 0 && (
          <div className="mt-4">
            <h3 className="font-bold text-[var(--text)]">Near misses</h3>
            <ul className="mt-1 space-y-1 text-sm text-[var(--dim)]">
              {nearMisses.map((o) => (
                <li key={o.id}>
                  <strong className="text-[var(--text)]">{o.label}</strong> — spend {money(o.nearMiss!.shortfall, ctx.cur, ctx.hideBal)} more
                  to unlock {o.nearMiss!.offerLabel} (save about {money(o.nearMiss!.potentialSaving, ctx.cur, ctx.hideBal)}).
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="mt-6">
          <h3 className="font-bold text-[var(--text)]">{ctx.t("bestByCategory")}</h3>
          <p className="text-xs text-[var(--dim)]">
            {samplePreview
              ? `Preview ranked from the sample cards and live verified offers at ${money(amount, ctx.cur, ctx.hideBal)}. Confirm a card as yours to rank your real wallet.`
              : `Ranked from your cards and live verified offers at ${money(amount, ctx.cur, ctx.hideBal)}.`}{" "}
            Categories with no eligible saving say so — nothing is invented.
          </p>
          <p className="mt-1 text-xs text-[var(--dim)] lg:hidden">Scroll sideways for more categories →</p>
          <div className="swipe-rail -mx-1 mt-3 flex snap-x gap-3 overflow-x-auto scroll-px-4 px-1 pb-2 pr-6 lg:mx-0 lg:grid lg:grid-cols-3 lg:overflow-visible lg:px-0"
            role="region" aria-label="Best by category — scroll sideways for more" tabIndex={0}>
            {[...new Map(categoryBest.map((x) => [x.category, x] as const)).values()]
              .map(({ category: cat, best }) => (
              <button key={cat} type="button" onClick={() => setCategory(cat)}
                aria-pressed={category === cat}
                className={`w-[62%] shrink-0 snap-start rounded-[24px] p-4 text-left transition sm:w-[38%] lg:w-auto ${category === cat ? "bg-[var(--surface)] ring-2 ring-inset ring-[var(--accent)] shadow-[0_12px_28px_-16px_rgba(0,0,0,0.6)]" : "bg-[var(--surface2)] ring-1 ring-inset ring-[var(--border)]"}`}>
                <p className="text-[13px] font-semibold text-[var(--dim)]">{cat}</p>
                {best ? (
                  <>
                    <p className="mt-0.5 break-words [overflow-wrap:anywhere] font-bold text-[var(--text)]">{best.label}</p>
                    <p className="text-sm font-semibold text-[var(--good)]">Save {money(best.netSavings, ctx.cur, ctx.hideBal)}</p>
                  </>
                ) : (
                  <p className="mt-0.5 text-sm text-[var(--dim)]">No eligible saving yet</p>
                )}
              </button>
            ))}
          </div>
        </div>
        </>
        )}
      </div>
      <p className="mt-4 text-xs leading-relaxed text-[var(--dim)]">
        Assumptions: verified catalogue offers only count as guaranteed, with their stated caps and
        minimum spends; cashback is conditional (paid later, never instant); “up to” discounts and
        reward-point values are estimates; unverified promos are conditional, never guaranteed.
        Gift-card saving is only the purchase discount on the portion spent — face value is your own
        money and is never counted. The entered fee (plus GST) applies to card payments, not UPI.
        EMI-only offers are excluded for UPI and debit cards. Re-check the official offer page before
        paying — banks can change or withdraw offers.
      </p>
      {confirmOpt && (
        <Sheet title={ctx.t("iPaidWithThis")} onClose={() => setConfirmOpt(null)}>
          <form className="space-y-4" onSubmit={(e) => {
            e.preventDefault();
            if (actualSaving.trim() !== "" && !(Number(actualSaving) >= 0)) {
              ctx.toast("Actual saving can't be negative."); return;
            }
            const amt = Number(actualSaving) || 0;
            const cardId = (confirmOpt.kind === "card" || confirmOpt.kind === "upi")
              ? confirmOpt.id.replace(/-upi$/, "") : "";
            ctx.save("saving", uid("saving"), {
              amount: amt,
              merchant: merchant.trim() || confirmOpt.label,
              category: category === "Any" ? "Other" : category,
              cardId,
              walletId: confirmOpt.kind === "giftcard" || confirmOpt.kind === "coupon" ? confirmOpt.id : "",
              offerId: confirmOpt.offerId ?? "",
              method: confirmOpt.kind,
              cashbackPortion: Math.min(amt, confirmOpt.cashback),
              date: todayISO(),
              note: `Confirmed via Smartest Payment · ${confirmOpt.label} · guaranteed ${money(confirmOpt.guaranteedSavings, ctx.cur, ctx.hideBal)} · conditional ${money(confirmOpt.conditionalSavings, ctx.cur, ctx.hideBal)} · estimated ${money(confirmOpt.estimatedSavings, ctx.cur, ctx.hideBal)}`,
            });
            keyActionFeedback("copy");
            ctx.toast(`Realised saving logged: ${money(amt, ctx.cur, ctx.hideBal)}`);
            setConfirmOpt(null);
          }}>
            <p className="text-sm text-[var(--dim)]">
              Only what you confirm here is stored as a realised saving and added to your
              Savings Journey. Estimates are never auto-counted.
            </p>
            <p className="font-bold text-[var(--text)]">{confirmOpt.label}</p>
            {benefitChips(confirmOpt)}
            <Field label="Actual saving you received (₹)">
              <input aria-label="Actual saving" type="number" min={0} className={inputCls}
                value={actualSaving} onChange={(e) => setActualSaving(e.target.value)} />
            </Field>
            <button type="submit" className={`${btnPrimary} w-full min-h-11`}>
              <Check size={16} /> Confirm realised saving
            </button>
          </form>
        </Sheet>
      )}
    </section>
  );
}

/* ------------------------------------------------------------- money tools */
export function MoneyTools({ ctx, focus }: { ctx: AppCtx; focus?: ToolsView }) {
  const [emi, setEmi] = useState({ amount: 50000, rate: 14, months: 12, fee: 0, discount: 5000, gstPercent: 18, cashback: 0, noCost: false, rateType: "reducing" as "reducing" | "flat", gstInterest: 0, foreclosure: 0 });
  const [points, setPoints] = useState({ balance: 0, perPoint: 0, target: 5000 });
  const result = emiCost({
    amount: emi.amount, annualRatePercent: emi.rate, months: emi.months,
    processingFee: emi.fee, discount: emi.discount,
    gstPercentOnFees: emi.gstPercent, cashback: emi.cashback, noCost: emi.noCost,
    rateType: emi.rateType, gstPercentOnInterest: emi.gstInterest, foreclosureFee: emi.foreclosure,
  });
  const gstOnFees = result.gstOnFees;
  const totalCharges = result.totalCharges;
  useEffect(() => {
    if (!focus || focus === "finder") return;
    // Delayed + retried: the parent tab effect scrolls to top on view
    // change and child effects run first, which used to cancel this.
    const timers = [60, 260].map((ms) => window.setTimeout(() => {
      document.getElementById(`tool-${focus}`)?.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth", block: "start" });
    }, ms));
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, [focus]);
  // Raw text per field: typing a negative shows an error and leaves the
  // calculation untouched instead of flipping/clamping the sign.
  const [rawNums, setRawNums] = useState<Record<string, string>>({});
  const [numErrors, setNumErrors] = useState<Record<string, string>>({});
  const num = (label: string, value: number, set: (n: number) => void, step = "1") => (
    <Field label={label}>
      <input aria-label={label} type="number" min={0} step={step} className={inputCls}
        value={rawNums[label] ?? String(value)} aria-invalid={!!numErrors[label]}
        onChange={(e) => {
          const raw = e.target.value;
          setRawNums((r) => ({ ...r, [label]: raw }));
          if (raw.trim() === "") { setNumErrors((r) => ({ ...r, [label]: "" })); set(0); return; }
          const n = Number(raw);
          if (!Number.isFinite(n) || n < 0) {
            setNumErrors((r) => ({ ...r, [label]: `${label} can't be negative.` }));
            return;
          }
          setNumErrors((r) => ({ ...r, [label]: "" }));
          set(n);
        }} />
      {numErrors[label] && <span className="field-error" role="alert">{numErrors[label]}</span>}
    </Field>
  );
  type TimelineItem = { id: string; brand: string; label: string; expiry: string;
    kind: "saved" | "wallet" | "catalogue"; rec?: Rec; offer?: (typeof ctx.allCatalogue)[number] };
  const [timelineDetail, setTimelineDetail] = useState<TimelineItem | null>(null);
  const [timelineShareMsg, setTimelineShareMsg] = useState("");
  const timelineItems: TimelineItem[] = [
    ...ctx.offers.filter((o) => o.data.status === "active" && o.data.expiry)
      .map((o) => ({ id: `my-${o.id}`, kind: "saved" as const, rec: o, brand: String(o.data.merchant ?? ""), label: `${o.data.merchant} — ${o.data.title}`, expiry: o.data.expiry as string })),
    ...ctx.wallet.filter((w) => (w.data.status === "active" || w.data.status === "partial") && w.data.expiry)
      .map((w) => ({ id: `w-${w.id}`, kind: "wallet" as const, rec: w, brand: String(w.data.brand ?? ""), label: `${w.data.brand} ${w.data.kind2 === "gift" ? "gift card" : w.data.kind2 === "voucher" ? "voucher" : "coupon"} · ${money(Number(w.data.balance ?? 0), ctx.cur, ctx.hideBal)} left`, expiry: w.data.expiry as string })),
    ...ctx.allCatalogue.filter((o) => isCatalogueLive(o) && o.validTill
      && !ctx.offers.some((s) => s.data.catalogueId === o.id && s.data.status === "active"))
      .map((o) => ({ id: `cat-${o.id}`, kind: "catalogue" as const, offer: o, brand: o.merchant, label: `${o.merchant} (${o.issuer}) — ${o.title}`, expiry: o.validTill as string })),
  ];
  const grouped = groupByExpiryMonth([...new Map(timelineItems.map((i) =>
    [`${i.kind}-${i.label}-${i.expiry}`, i] as const)).values()]).slice(0, 4);
  return (
    <section id="money-tools" aria-label="Money tools" className="min-w-0 scroll-mt-24 space-y-4 rounded-[28px] bg-[var(--bg)] p-3 font-[Manrope,system-ui,sans-serif] text-[var(--text)] min-[480px]:p-5">
      <h2 className="flex items-center gap-2 font-['Fraunces',Manrope,system-ui,sans-serif] tracking-tight text-xl font-semibold tracking-tight text-[var(--text)]">
        <Calculator size={18} className="text-[var(--accent)]" /> Money tools
      </h2>
      <div className="grid gap-4 lg:grid-cols-5">
        <div id="tool-emi" className={`${cardCls} scroll-mt-24 p-5 lg:col-span-3`}>
          <h3 className="font-bold text-[var(--text)]">EMI true-cost calculator</h3>
          <p className="mt-1 text-sm text-[var(--dim)]">
            Many bank offers are EMI-only. Enter your bank's actual rate and fees to see whether the
            discount survives the interest. Your figures only — nothing is fetched.
          </p>
          <div className="mt-3 grid grid-cols-1 gap-3 min-[400px]:grid-cols-2">
            {num("Price (₹)", emi.amount, (n) => setEmi({ ...emi, amount: n }))}
            {num("Instant discount (₹)", emi.discount, (n) => setEmi({ ...emi, discount: n }))}
            {num("Interest rate (% / year)", emi.rate, (n) => setEmi({ ...emi, rate: n }), "0.1")}
            {num("Tenure (months)", emi.months, (n) => setEmi({ ...emi, months: Math.max(1, Math.round(n)) }))}
            {num("Processing fee (₹)", emi.fee, (n) => setEmi({ ...emi, fee: n }))}
            {num("GST on fees (%)", emi.gstPercent, (n) => setEmi({ ...emi, gstPercent: n }), "0.1")}
            {num("Cashback on EMI (₹)", emi.cashback, (n) => setEmi({ ...emi, cashback: n }))}
            <Field label="Rate type">
              <select aria-label="EMI rate type" className={inputCls} value={emi.rateType}
                onChange={(e) => setEmi({ ...emi, rateType: e.target.value as "reducing" | "flat" })}>
                <option value="reducing">Reducing balance (standard)</option>
                <option value="flat">Flat rate</option>
              </select>
            </Field>
            {num("GST on interest (%)", emi.gstInterest, (n) => setEmi({ ...emi, gstInterest: n }), "0.1")}
            {num("Foreclosure fee if closing early (₹)", emi.foreclosure, (n) => setEmi({ ...emi, foreclosure: n }))}
          </div>
          <p className="mt-2 text-xs text-[var(--dim)]">Banks differ: check whether your rate is reducing or flat, and whether GST applies to interest/fees. Foreclosure is an assumption only if you close early.</p>
          <div className="mt-3 flex items-center justify-between gap-3">
            <span className="text-sm font-medium text-[var(--text)]">
              No-cost EMI {emi.noCost ? <span className={`${chipCls} ml-1 bg-[var(--good)]/10 text-[var(--good)] ring-1 ring-inset ring-[var(--good)]/40`}>No-cost</span> : <span className={`${chipCls} ml-1 bg-[var(--surface2)] text-[var(--dim)]`}>Regular EMI</span>}
              <span className="block text-xs font-normal text-[var(--dim)]">Interest offset by an upfront discount from the merchant/bank.</span>
            </span>
            <Toggle label="No-cost EMI" checked={emi.noCost} onChange={(v) => setEmi({ ...emi, noCost: v })} />
          </div>
          <div className="mt-4 grid grid-cols-1 gap-3 min-[400px]:grid-cols-2" aria-label="EMI result summary">
            <div className="rounded-[24px] border border-[var(--border)] bg-[var(--surface2)] px-4 py-3">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--dim)]">Monthly EMI</p>
              <p className="mt-0.5 text-2xl font-extrabold leading-none tabular-nums text-[var(--text)]">
                <CountUp value={result.monthly} format={(n) => money(n, ctx.cur, ctx.hideBal)} />
              </p>
              <p className="mt-1 text-xs text-[var(--dim)]">for {plural(emi.months, "month", "months")}</p>
            </div>
            <div className="rounded-[24px] border border-[var(--border)] bg-[var(--surface2)] px-4 py-3">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--dim)]">True cost</p>
              <p className="mt-0.5 text-2xl font-extrabold leading-none tabular-nums text-[var(--text)]">
                <CountUp value={result.netCost} format={(n) => money(n, ctx.cur, ctx.hideBal)} />
              </p>
              <p className="mt-1 text-xs text-[var(--dim)]">all-in, after discount{emi.cashback > 0 ? " + cashback" : ""}</p>
            </div>
          </div>
          <dl className="mt-4 space-y-1.5 text-sm">
            <div className="flex items-start justify-between gap-3"><dt className="min-w-0 break-words text-[var(--dim)]">Monthly EMI</dt><dd className="shrink-0 text-right tabular-nums font-bold text-[var(--text)]">{money(result.monthly, ctx.cur, ctx.hideBal)}</dd></div>
            <div className="flex items-start justify-between gap-3"><dt className="min-w-0 break-words text-[var(--dim)]">Price</dt><dd className="shrink-0 text-right tabular-nums font-semibold text-[var(--text)]">{money(result.price, ctx.cur, ctx.hideBal)}</dd></div>
            <div className="flex items-start justify-between gap-3"><dt className="min-w-0 break-words text-[var(--dim)]">Principal financed (price − discount)</dt><dd className="shrink-0 text-right tabular-nums font-semibold text-[var(--text)]">{money(result.principal, ctx.cur, ctx.hideBal)}</dd></div>
            <div className="flex items-start justify-between gap-3"><dt className="min-w-0 break-words text-[var(--dim)]">{emi.noCost ? "Interest subvented by merchant/bank (not charged to you)" : `Total interest (${emi.rateType})`}</dt><dd className="shrink-0 text-right tabular-nums font-semibold text-[var(--bad)]">{emi.noCost ? "" : "+"}{money(result.totalInterest, ctx.cur, ctx.hideBal)}</dd></div>
            {result.gstOnInterest > 0 && <div className="flex items-start justify-between gap-3"><dt className="min-w-0 break-words text-[var(--dim)]">GST on interest ({emi.gstInterest}%)</dt><dd className="shrink-0 text-right tabular-nums font-semibold text-[var(--text)]">+{money(result.gstOnInterest, ctx.cur, ctx.hideBal)}</dd></div>}
            {result.foreclosureFee > 0 && <div className="flex items-start justify-between gap-3"><dt className="min-w-0 break-words text-[var(--dim)]">Foreclosure fee (assumed)</dt><dd className="shrink-0 text-right tabular-nums font-semibold text-[var(--text)]">+{money(result.foreclosureFee, ctx.cur, ctx.hideBal)}</dd></div>}
            <div className="flex items-start justify-between gap-3"><dt className="min-w-0 break-words text-[var(--dim)]">Processing fee</dt><dd className="shrink-0 text-right tabular-nums font-semibold text-[var(--text)]">+{money(result.fees, ctx.cur, ctx.hideBal)}</dd></div>
            <div className="flex items-start justify-between gap-3"><dt className="min-w-0 break-words text-[var(--dim)]">GST on fees ({emi.gstPercent}%)</dt><dd className="shrink-0 text-right tabular-nums font-semibold text-[var(--text)]">+{money(gstOnFees, ctx.cur, ctx.hideBal)}</dd></div>
            <div className="flex items-start justify-between gap-3"><dt className="min-w-0 break-words text-[var(--dim)]">Total charges (interest + fees + GST)</dt><dd className="shrink-0 text-right tabular-nums font-semibold text-[var(--bad)]">+{money(totalCharges, ctx.cur, ctx.hideBal)}</dd></div>
            <div className="flex items-start justify-between gap-3"><dt className="min-w-0 break-words text-[var(--dim)]">Instant discount (already deducted from principal)</dt><dd className="shrink-0 text-right tabular-nums font-semibold text-[var(--good)]">{money(result.discount, ctx.cur, ctx.hideBal)}</dd></div>
            {result.cashback > 0 && <div className="flex items-start justify-between gap-3"><dt className="min-w-0 break-words text-[var(--dim)]">Cashback</dt><dd className="shrink-0 text-right tabular-nums font-semibold text-[var(--good)]">−{money(result.cashback, ctx.cur, ctx.hideBal)}</dd></div>}
            <div className="flex items-start justify-between gap-3 border-t border-[var(--border)] pt-2"><dt className="min-w-0 break-words font-semibold text-[var(--text)]">True cost</dt><dd className="shrink-0 text-right tabular-nums font-extrabold text-[var(--text)]">{money(result.netCost, ctx.cur, ctx.hideBal)}</dd></div>
          </dl>
          <p className={`mt-3 rounded-[24px] px-4 py-3 text-sm font-medium ${result.netExtraVsCash <= 0 ? "bg-[var(--surface2)] text-[var(--good)]" : "bg-red-500/10 text-[var(--bad)]"}`}>
            {result.netExtraVsCash <= 0
              ? `Worth it: you save ${money(-result.netExtraVsCash, ctx.cur, ctx.hideBal)} vs paying cash (${result.effectiveDiscountPercent}% effective).`
              : `Not worth it: EMI costs ${money(result.netExtraVsCash, ctx.cur, ctx.hideBal)} more than paying cash — the interest eats the discount.`}
          </p>
        </div>
        <div id="tool-points" className={`${cardCls} scroll-mt-24 p-5 lg:col-span-2`}>
          <h3 className="flex items-center gap-2 font-bold text-[var(--text)]"><Coins size={18} className="text-[var(--accent)]" /> Reward-points calculator</h3>
          <p className="mt-1 text-sm text-[var(--dim)]">
            Point values differ by bank and redemption type, so enter the value from your bank's
            rewards page — this app never assumes one.
          </p>
          <div className="mt-3 grid grid-cols-1 gap-3 min-[400px]:grid-cols-2">
            {num("Points balance", points.balance, (n) => setPoints({ ...points, balance: n }))}
            {num("Value per point (₹)", points.perPoint, (n) => setPoints({ ...points, perPoint: n }), "0.01")}
            {num("Target saving (₹)", points.target, (n) => setPoints({ ...points, target: n }))}
          </div>
          <p className="mt-2 text-xs font-semibold uppercase tracking-wide text-[var(--dim)]">Manual estimate — not a saved balance</p>
          <dl className="mt-2 space-y-1.5 text-sm">
            <div className="flex items-start justify-between gap-3"><dt className="min-w-0 break-words text-[var(--dim)]">Manually entered points are worth (estimate)</dt>
              <dd className="shrink-0 text-right tabular-nums font-extrabold text-[var(--good)]">{money(pointsValue(points.balance, points.perPoint), ctx.cur, ctx.hideBal)}</dd></div>
            <div className="flex items-start justify-between gap-3"><dt className="min-w-0 break-words text-[var(--dim)]">Points needed for {money(points.target, ctx.cur, ctx.hideBal)}</dt>
              <dd className="shrink-0 text-right tabular-nums font-bold text-[var(--text)]">{points.perPoint > 0 ? pointsNeededFor(points.target, points.perPoint).toLocaleString("en-IN") : "Enter a value per point"}</dd></div>
          </dl>
          {ctx.cards.filter((c) => cardPoints(c.data) > 0).length > 0 ? (
            <div className="mt-3 border-t border-[var(--border)] pt-3">
              <p className={labelCls}>Your cards' points balances</p>
              <div className="space-y-3">
              {[...new Map(ctx.cards.filter((c) => cardPoints(c.data) > 0).map((c) => [c.id, c] as const)).values()].map((c) => {
                const knownRate = Number(c.data.rewardRate) > 0;
                const rate = knownRate ? Number(c.data.rewardRate) : points.perPoint;
                const value = pointsValue(cardPoints(c.data), rate);
                const pct = points.target > 0 ? Math.min(100, Math.round((value / points.target) * 100)) : 0;
                return (
                  <div key={c.id} className="rounded-[24px] border border-[var(--border)] bg-[var(--surface2)] p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="flex items-center gap-2">
                        <BankLogo name={String(c.data.bank)} brands={ctx.brands} size="sm" />
                        <NetworkLogo name={String(c.data.network ?? "")} brands={ctx.brands} size="sm" />
                        <span className="font-bold text-[var(--text)]">{c.data.bank} {c.data.name}</span>
                      </span>
                      <span className="text-lg font-extrabold tabular-nums text-[var(--good)]">
                        <CountUp value={value} format={(n) => money(n, ctx.cur, ctx.hideBal)} />
                      </span>
                    </div>
                    <p className="mt-1 text-sm text-[var(--dim)]">
                      {cardPoints(c.data).toLocaleString("en-IN")} points · ₹{rate}/point
                      {knownRate ? " (your card's rate)" : rate > 0 ? " (manual estimate — rate not saved on card)" : " (no rate known — value not shown)"}
                    </p>
                    <div className="mt-2.5" role="img" aria-label={ctx.hideBal ? "Points progress towards your target, amounts hidden" : `${pct}% of your ${money(points.target, ctx.cur, ctx.hideBal)} target`}>
                      <div className="h-2 overflow-hidden rounded-full bg-[var(--surface2)]">
                        <div className="m-progress h-full rounded-full" style={{ width: `${pct}%`, background: "var(--accent)" }} />
                      </div>
                      <p className="mt-1 text-xs text-[var(--dim)]">{ctx.hideBal ? "Amounts hidden" : `${pct}% of your ${money(points.target, ctx.cur, ctx.hideBal)} target`}</p>
                    </div>
                  </div>
                );
              })}
              </div>
              <p className="mt-1 text-sm text-[var(--dim)]">
                Total at known per-card rates: <strong className="text-[var(--text)]">{money(ctx.cards.reduce((sum, c) => sum + (Number(c.data.rewardRate) > 0 ? pointsValue(cardPoints(c.data), Number(c.data.rewardRate)) : 0), 0), ctx.cur, ctx.hideBal)}</strong>
                {" "}(cards without a saved rate are excluded — manual estimates above are not added in).
              </p>
            </div>
          ) : (
            <p className="mt-3 border-t border-[var(--border)] pt-3 text-sm text-[var(--dim)]">
              No points balances yet — add reward points and value-per-point when editing a card.
            </p>
          )}
        </div>
      </div>
      <div className={`${cardCls} expiry-timeline panel-pad`}>
        <h3 className="flex items-center gap-2 font-bold text-[var(--text)]">
          <CalendarDays size={18} className="text-[var(--accent)]" /> Expiry timeline
        </h3>
        <p className="mt-1 text-sm text-[var(--dim)]">Your saved offers, gift cards/coupons and live verified offers, grouped by expiry month.</p>
        {grouped.length === 0 && <p className="mt-3 text-sm text-[var(--dim)]">Nothing with an expiry date yet.</p>}
        {grouped.map((g) => (
          <div key={g.month} className="mt-3">
            <p className={labelCls}>{g.label}</p>
            <ul className="space-y-1.5">
              {g.items.slice(0, 8).map((item) => {
                const badge = expiryBadge(item.expiry);
                return (
                  <li key={item.id}>
                    <button type="button" onClick={() => { setTimelineShareMsg(""); setTimelineDetail(item); }}
                      aria-label={`View details: ${item.label}`}
                      className="expiry-row brand-row flex min-w-0 items-center min-h-11 w-full gap-2.5 rounded-[24px] bg-[var(--surface2)] px-3 py-2.5 text-left text-sm transition hover:bg-[var(--surface)]">
                    <BrandBadge name={item.brand} kind="merchant" brands={ctx.brands} showName={false} />
                    <span className="brand-row-text min-w-0 flex-1">
                      <span className="block break-words [overflow-wrap:anywhere] text-[var(--text)]">{item.label}</span>
                      <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-[var(--surface-3)]" aria-hidden>
                        <span className="m-progress block h-full rounded-full" style={{
                          width: `${Math.max(4, Math.min(100, 100 - Math.max(0, daysLeft(item.expiry)) * 2))}%`,
                          background: daysLeft(item.expiry) <= 7 ? "#B42318" : daysLeft(item.expiry) <= 30 ? "#D6B878" : "#1A7F4B",
                        }} />
                      </span>
                    </span>
                    <span className={`${chipCls} ${badge.cls} shrink-0`}>{badge.label}</span>
                    <span className="hidden shrink-0 text-xs text-[var(--dim)] sm:block">{fmtDate(item.expiry)}</span>
                    <ChevronRight size={18} className="shrink-0 text-[var(--dim)]" aria-hidden />
                    </button>
                  </li>
                );
              })}
              {g.items.length > 8 && (
                <li>
                  <button type="button" onClick={() => ctx.goOffersExpiryMonth(g.month)}
                    className="expiry-row expiry-more flex min-h-11 w-full items-center justify-between gap-2 rounded-[24px] border border-dashed border-[var(--border-strong)]/50 px-3 py-2.5 text-left text-sm font-semibold text-[var(--accent)]">
                    +{g.items.length - 8} more expiring in {g.label} — view in Offers
                    <ChevronRight size={18} aria-hidden />
                  </button>
                </li>
              )}
            </ul>
          </div>
        ))}
      </div>
      {timelineDetail && (() => {
        const item = timelineDetail;
        const o = item.offer;
        const d = item.rec?.data ?? {};
        const isWallet = item.kind === "wallet";
        const title = o ? o.title : isWallet
          ? `${d.brand} ${d.kind2 === "gift" ? "gift card" : d.kind2 === "voucher" ? "voucher" : "coupon"}`
          : String(d.title ?? item.label);
        const discount = o ? offerValue(o as unknown as Record<string, any>)
          : isWallet ? `${money(Number(d.balance ?? 0), ctx.cur, ctx.hideBal)} balance left`
          : offerValue(d);
        const code = String(o?.code ?? d.code ?? "");
        const eligible = o?.eligibleCards ?? d.eligibleCards ?? d.bank ?? "";
        const minSpend = o ? o.minSpend : (d.minSpend ?? null);
        const maxBenefit = o ? o.maxBenefit : (d.maxBenefit ?? null);
        const terms = o?.terms ?? d.terms ?? d.notes ?? "";
        const sourceUrl = o?.sourceUrl ?? d.sourceUrl ?? "";
        const left = daysLeft(item.expiry);
        const savedCopy = o ? ctx.offers.find((x) => x.data.catalogueId === o.id && x.data.status !== "used") : undefined;
        const share = async () => {
          // Wallet codes/PINs are NEVER shared; catalogue codes are public.
          const text = `${item.brand} — ${title}${code && !isWallet ? ` · Code ${code}` : ""} · Expires ${fmtDate(item.expiry)}${sourceUrl ? ` · ${sourceUrl}` : ""}`;
          const nav = navigator as Navigator & { share?: (x: { title: string; text: string }) => Promise<void> };
          if (nav.share) {
            try {
              await nav.share({ title, text });
              setTimelineShareMsg("Shared ✓");
              ctx.toast("Offer shared");
              return;
            } catch (err) {
              if (err instanceof DOMException && err.name === "AbortError") {
                setTimelineShareMsg("Share cancelled");
                ctx.toast("Share cancelled");
                return;
              }
              /* share failed — copy fallback below */
            }
          }
          await copyText(text, ctx.toast, "Offer copied to share");
          setTimelineShareMsg("Copied to share ✓");
        };
        const rows: [string, string][] = [
          ["Discount / value", discount],
          ["Eligible", eligible ? String(eligible) : "Not stated"],
          ["Minimum spend", minSpend != null && Number(minSpend) > 0 ? money(Number(minSpend), ctx.cur, ctx.hideBal) : "Not stated"],
          ["Maximum benefit", maxBenefit != null && Number(maxBenefit) > 0 ? money(Number(maxBenefit), ctx.cur, ctx.hideBal) : "Not stated"],
          ["Expiry", `${fmtDate(item.expiry)} · ${left === 0 ? "expires today" : left === 1 ? "1 day left" : `${left} days left`}`],
          ...(o ? [["Issuer", o.issuer], ["Channel", o.channel === "offline" || o.offlineOnly ? "Offline" : o.channel === "online" || o.onlineOnly ? "Online" : "Online / offline"],
            ["Last verified", fmtDate(o.lastVerified)]] as [string, string][] : []),
          ...(isWallet ? [["Status", String(d.status ?? "active")]] as [string, string][] : []),
        ];
        return (
          <Sheet title={`${item.brand} — expiry details`} onClose={() => setTimelineDetail(null)}>
            <div className="space-y-4">
              <div className="flex items-start gap-3">
                <BrandSticker name={item.brand} kind="merchant" brands={ctx.brands} size="lg" />
                <div className="min-w-0 flex-1">
                  <p className="font-['Fraunces',Manrope,system-ui,sans-serif] tracking-tight text-lg font-semibold leading-snug text-[var(--text)]">{title}</p>
                  <p className="mt-1"><span className="brand-discount-badge inline-flex min-h-8 items-center rounded-full bg-[#D6B878] px-3 py-1 text-sm font-extrabold text-[#111111]">{discount}</span></p>
                </div>
              </div>
              <dl className="divide-y divide-[var(--border)] rounded-[24px] bg-[var(--surface2)] px-4">
                {rows.map(([k, v]) => (
                  <div key={k} className="flex items-start justify-between gap-4 py-2.5 text-sm">
                    <dt className="shrink-0 font-medium text-[var(--dim)]">{k}</dt>
                    <dd className="shrink-0 text-right tabular-nums min-w-0 text-right font-semibold text-[var(--text)]">{v}</dd>
                  </div>
                ))}
              </dl>
              {code && (
                <button type="button" className={`${btnGhost} min-h-11 w-full justify-between`}
                  aria-label={`Copy ${item.brand} code`}
                  onClick={() => void copyText(code, ctx.toast, "Code copied")}>
                  <span className="font-mono font-bold tracking-wide">{isWallet ? "Copy code" : code}</span>
                  <Copy size={16} />
                </button>
              )}
              {terms && (
                <div>
                  <p className={labelCls}>Terms</p>
                  <p className="text-sm leading-relaxed text-[var(--dim)]">{terms}</p>
                </div>
              )}
              <div className="sheet-actions flex flex-wrap gap-2">
                {o && (
                  <>
                    <button type="button" className={`${savedCopy ? btnGhost : btnPrimary} min-h-11`}
                      aria-pressed={!!savedCopy}
                      aria-label={savedCopy ? `Remove ${o.merchant} offer from my offers` : `Save ${o.merchant} offer to my offers`}
                      onClick={() => { ctx.saveCatalogueOffer(o); }}>
                      {savedCopy ? <><Check size={16} /> {ctx.t("saved")} · Unsave</> : <><Plus size={16} /> {ctx.t("saveToMyOffers")}</>}
                    </button>
                    <button type="button" className={`${btnGhost} min-h-11`}
                      onClick={() => { setTimelineDetail(null); ctx.goViewOffer(o); }}>
                      {ctx.t("viewDeal")} <ChevronRight size={16} />
                    </button>
                  </>
                )}
                {item.kind === "saved" && item.rec && (
                  <button type="button" className={`${btnPrimary} min-h-11`}
                    onClick={() => { setTimelineDetail(null); ctx.markOfferUsed(item.rec!); }}>
                    <Check size={16} /> Log use
                  </button>
                )}
                {isWallet && item.rec && (
                  <>
                    <button type="button" className={`${btnPrimary} min-h-11`}
                      onClick={() => { setTimelineDetail(null); ctx.openCheckout(item.rec!); }}>
                      Show at checkout
                    </button>
                    <button type="button" className={`${btnGhost} min-h-11`}
                      onClick={() => { setTimelineDetail(null); ctx.setWalletView(d.kind2 === "gift" ? "gift" : d.kind2 === "voucher" ? "voucher" : "coupon"); ctx.go("wallet"); }}>
                      Open wallet
                    </button>
                  </>
                )}
                <button type="button" className={`${btnGhost} min-h-11`} onClick={() => void share()}>
                  <Share2 size={16} /> {timelineShareMsg || "Share"}
                </button>
                {sourceUrl && (
                  <a href={sourceUrl} target="_blank" rel="noreferrer" className={`${btnGhost} min-h-11`}>
                    <ExternalLink size={16} /> {ctx.t("officialPage")}
                  </a>
                )}
              </div>
              <p className="text-xs text-[var(--dim)]">Re-check the official page before paying — banks can change or withdraw offers.</p>
            </div>
          </Sheet>
        );
      })()}
    </section>
  );
}

