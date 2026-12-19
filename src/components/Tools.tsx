// Route-level chunk: Best Card Finder + Money Tools (EMI/points).
// Lazy-loaded from App so finder maths/UI stay out of the initial bundle.
import { useEffect, useMemo, useRef, useState } from "react";
import { Calculator, CalendarDays, Check, ChevronDown, ChevronRight, Coins, Copy, Download, ExternalLink, Gift, Plus, Share2, Sparkles, Star } from "lucide-react";
import { BankLogo, BrandBadge, BrandSticker, NetworkLogo } from "./Brand";
import { CardVisual } from "./CardVisual";
import { CountUp, Field, SegTabs, Sheet, Toggle, btnGhost, btnPrimary, cardCls, chipCls, inputCls, labelCls, prefersReducedMotion, stagger } from "./ui";
import { CATEGORIES, expiryBadge, fmtDate, todayISO, uid } from "../lib/format";
import { SMART_CATEGORIES, bestByCategory, compareWinner, rankPaymentOptions, topThreePaymentOptions, type FinderOption, type PaymentMethodKind } from "../lib/finder";
import { daysLeft, emiCost, groupByExpiryMonth, pointsNeededFor, pointsValue } from "../lib/logic";
import { canonicalMerchantName, isCatalogueLive } from "../data/catalogue";
import { finderOffersFromCommunity, loadCommunitySubmissions, loadPersonalOffers } from "../lib/communityOffers";
import { recordMerchantSearch, toggleFavourite, topMerchants } from "../lib/prefs";
import { keyActionFeedback } from "../lib/feedback";
import { designForUserCard } from "../data/cardDesigns";
import { Magnetic, StarterCardsButton, cardIsOwned, cardPoints, copyText, money, offerValue, plural, type AppCtx, type Rec, type ToolsView } from "../App";

export function BestCardFinder({ ctx, prominent = false }: { ctx: AppCtx; prominent?: boolean }) {
  const [merchant, setMerchant] = useState("");
  // Raw strings so a typed "-500" shows a validation error instead of
  // silently flipping/clamping to a positive amount.
  const [amountRaw, setAmountRaw] = useState("2000");
  const amount = Number(amountRaw) > 0 ? Number(amountRaw) : 0;
  const amountError = amountRaw.trim() !== "" && !(Number(amountRaw) > 0)
    ? "Enter an amount above ₹0 — negative amounts aren't accepted." : "";
  const setAmount = (n: number) => setAmountRaw(String(n));
  const [category, setCategory] = useState(ctx.prefs.defaultCategory || "Any");
  const [channel, setChannel] = useState<"online" | "offline">("online");
  const [feeRaw, setFeeRaw] = useState("0");
  const fee = Number(feeRaw) > 0 ? Number(feeRaw) : 0;
  const feeError = feeRaw.trim() !== "" && !(Number(feeRaw) >= 0)
    ? "Fee can't be negative." : "";
  const [gstRaw, setGstRaw] = useState("18");
  const gstPct = Number(gstRaw) >= 0 && Number(gstRaw) <= 100 ? Number(gstRaw) : 0;
  const gstError = gstRaw.trim() !== "" && !(Number(gstRaw) >= 0 && Number(gstRaw) <= 100)
    ? "GST must be between 0% and 100%." : "";
  const [methodFilter, setMethodFilter] = useState<"all" | PaymentMethodKind>("all");
  const [stackCoupon, setStackCoupon] = useState(false);
  const [emiMonths, setEmiMonths] = useState("");
  const [emiRate, setEmiRate] = useState("");
  const [includeUnverifiedPersonal, setIncludeUnverifiedPersonal] = useState(false);
  const ownerKey = ctx.account?.id || ctx.account?.email || "guest-local";
  const finderCatalogue = useMemo(() => [
    ...ctx.allCatalogue.filter((o) => isCatalogueLive(o)),
    ...finderOffersFromCommunity(loadPersonalOffers(), loadCommunitySubmissions(), ownerKey,
      { includeUnverifiedPersonal }).filter((o) => isCatalogueLive(o)),
  ], [ctx.allCatalogue, ownerKey, includeUnverifiedPersonal]);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [confirmOpt, setConfirmOpt] = useState<FinderOption | null>(null);
  const [actualSaving, setActualSaving] = useState("");
  const resultsRef = useRef<HTMLDivElement>(null);
  const activeCards = ctx.cards.filter(cardIsOwned); // sample set is not wallet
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
        activeCards, finderCatalogue, ctx.wallet,
        { savedOffers: ctx.offers, stackCoupon },
      );
    } catch { return []; }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [amount, merchant, category, channel, fee, gstPct, methodFilter, stackCoupon, ctx.cards, ctx.wallet, ctx.offers, finderCatalogue, emiMonths, emiRate]);
  const eligible = options.filter((o) => o.eligible && o.netSavings > 0);
  const topEligible = topThreePaymentOptions(options);
  const nearMisses = options.filter((o) => !o.eligible && o.nearMiss);
  const comparison = useMemo(() => compareWinner(options), [options]);
  const winner = comparison?.winner && comparison.winner.netSavings > 0 ? comparison.winner : null;
  const winnerCard = winner && (winner.kind === "card" || winner.kind === "upi")
    ? ctx.cards.find((c) => c.id === winner.id.replace(/-upi$/, "")) : undefined;
  const categoryBest = useMemo(() => (amount > 0 ? bestByCategory(
    SMART_CATEGORIES, amount, activeCards,
    finderCatalogue, ctx.wallet,
    { savedOffers: ctx.offers, channel, stackCoupon,
      emi: Number(emiMonths) > 0 ? { months: Number(emiMonths), annualRatePercent: Math.max(0, Number(emiRate) || 0) } : undefined },
  ) : []),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  [amount, ctx.cards, ctx.wallet, ctx.offers, finderCatalogue, emiMonths, emiRate, channel, stackCoupon]);
  const merchantNames = useMemo(() => [...new Set([
    ...ctx.allCatalogue.map((o) => o.merchant),
    ...ctx.wallet.map((w) => String(w.data.brand ?? "")),
  ].filter(Boolean))].sort(), [ctx.allCatalogue, ctx.wallet]);
  const top = topMerchants(ctx.prefs);
  const relevantOffers = merchant.trim()
    ? ctx.allCatalogue.filter((o) => isCatalogueLive(o)
      && o.merchant.toLowerCase().includes(merchant.trim().toLowerCase())
      // Live-offers strip must honour the selected channel/category —
      // an offline-only offer must not headline an Online search.
      && (channel === "online" ? !o.offlineOnly && o.channel !== "offline"
        : !o.onlineOnly && o.channel !== "online")
      && (category === "Any" || o.category === category)).slice(0, 3)
    : [];
  const isFavMerchant = merchant.trim() !== ""
    && ctx.prefs.favouriteMerchants.some((m) => m.toLowerCase() === merchant.trim().toLowerCase());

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
        <span className={`${chipCls} bg-[#007A5E]/10 text-[#007A5E] ring-1 ring-inset ring-[#007A5E]/30`}>
          {ctx.t("guaranteed")}: {money(guaranteedNet, ctx.cur)} net of fees
        </span>
      ) : (
        <span className={`${chipCls} bg-red-500/10 text-[#C93A2E]`}>
          Fees exceed guaranteed saving by {money(-guaranteedNet, ctx.cur)}
        </span>
      )}
      {o.conditionalSavings > 0 && (
        <span className={`${chipCls} bg-amber-500/15 text-[#9A6200]`}>
          {ctx.t("conditional")}: {money(o.conditionalSavings, ctx.cur)}
        </span>
      )}
      {o.estimatedSavings > 0 && (
        <span className={`${chipCls} bg-[#F3F5FF] text-[#5B6285]`}>
          {ctx.t("estimated")}: {money(o.estimatedSavings, ctx.cur)}
        </span>
      )}
      {o.unverified && (
        <span className={`${chipCls} bg-red-500/10 text-[#C93A2E]`}>{ctx.t("notVerified")}</span>
      )}
      {o.sourceKind === "personal" && (
        <span className={`${chipCls} bg-[#F3F5FF] text-[#5B6285]`}>Personal offer</span>
      )}
      {o.sourceKind === "community" && (
        <span className={`${chipCls} bg-[#F3F5FF] text-[#5B6285]`}>Community offer</span>
      )}
    </p>
    );
  };
  const findBestDeal = () => {
    keyActionFeedback("select");
    if (merchant.trim()) {
      ctx.patchPrefs(recordMerchantSearch(ctx.prefs, merchant, todayISO()));
    }
    resultsRef.current?.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth", block: "start" });
  };
  const shareText = winner
    ? [
        `${ctx.t("smartestPayment")} — ${merchant.trim() || category} ${money(amount, ctx.cur)}`,
        `${ctx.t("bestPaymentMethod")}: ${winner.label}`,
        `${ctx.t("totalBenefit")}: ${money(winner.netSavings, ctx.cur)} (${ctx.t("guaranteed")} ${money(winner.guaranteedSavings, ctx.cur)}`
          + `${winner.conditionalSavings > 0 ? ` · ${ctx.t("conditional")} ${money(winner.conditionalSavings, ctx.cur)}` : ""}`
          + `${winner.estimatedSavings > 0 ? ` · ${ctx.t("estimated")} ${money(winner.estimatedSavings, ctx.cur)}` : ""})`,
        `${ctx.t("finalEffectiveCost")}: ${money(winner.effectiveCost, ctx.cur)}`,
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
  const shareImage = async () => {
    if (!winner) return;
    try {
      const canvas = document.createElement("canvas");
      canvas.width = 1080; canvas.height = 620;
      const g = canvas.getContext("2d");
      if (!g) throw new Error("no canvas");
      g.fillStyle = "#131A3A"; g.fillRect(0, 0, 1080, 620);
      g.strokeStyle = "#FFB020"; g.lineWidth = 3; g.strokeRect(28, 28, 1024, 564);
      g.fillStyle = "#7C3AED"; g.font = "600 34px Georgia, serif";
      g.fillText(ctx.t("smartestPayment"), 64, 110);
      g.fillStyle = "#FFFFFF"; g.font = "700 52px Georgia, serif";
      g.fillText(winner.label.slice(0, 34), 64, 190);
      g.font = "400 36px sans-serif"; g.fillStyle = "#7C3AED";
      g.fillText(`${merchant.trim() || category} · ${money(amount, ctx.cur)}`, 64, 255);
      g.fillStyle = "#FFFFFF"; g.font = "700 72px sans-serif";
      g.fillText(`Save ${money(winner.netSavings, ctx.cur)}`, 64, 370);
      g.fillStyle = "#FFFFFF"; g.font = "400 36px sans-serif";
      g.fillText(`${ctx.t("guaranteed")} ${money(winner.guaranteedSavings, ctx.cur)}`
        + (winner.conditionalSavings > 0 ? ` · ${ctx.t("conditional")} ${money(winner.conditionalSavings, ctx.cur)}` : "")
        + (winner.estimatedSavings > 0 ? ` · ${ctx.t("estimated")} ${money(winner.estimatedSavings, ctx.cur)}` : ""), 64, 445);
      g.fillText(`${ctx.t("finalEffectiveCost")}: ${money(winner.effectiveCost, ctx.cur)}`, 64, 510);
      g.fillStyle = "#7C3AED"; g.font = "600 28px sans-serif";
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
    ["Best bank offer", bestBankOffer ? `${bestBankOffer.label} · ${money(bestBankOffer.instantDiscount + bestBankOffer.cashback, ctx.cur)}` : "None matched"],
    ["Highest cashback", highestCashback && highestCashback.cashback > 0 ? `${money(highestCashback.cashback, ctx.cur)} · ${highestCashback.label}` : "None"],
    ["Best gift-card discount", bestGift && bestGift.giftCardDiscountRealised > 0 ? `${money(bestGift.giftCardDiscountRealised, ctx.cur)} · ${bestGift.label}` : "None"],
    ["Best coupon", bestCouponOpt && bestCouponOpt.couponDiscount > 0 ? `${money(bestCouponOpt.couponDiscount, ctx.cur)} · ${bestCouponOpt.label}` : "None"],
    ["Reward benefits", bestRewards && bestRewards.rewardValue > 0
      ? `≈ ${money(bestRewards.rewardValue, ctx.cur)} · ${bestRewards.label}`
      : hasRewardRate ? "Rate entered — no reward value on this purchase" : "None entered"],
    ["Fees + GST (winner)", money(winner.fees + winner.gstOnFees, ctx.cur)],
    [`${ctx.t("totalBenefit")} (winner)`, money(winner.netSavings, ctx.cur)],
  ] : [];

  return (
    <section aria-label={ctx.t("smartestPayment")} className={`${cardCls} p-4 min-[480px]:p-5`}>
      <p className="eyebrow text-[#4338CA]">{ctx.t("paySmarter")}</p>
      <h2 className={`mt-1 flex items-center gap-2 font-bold tracking-tight text-[#131A3A] ${prominent ? "text-[24px]" : "font-['Plus_Jakarta_Sans',Inter,system-ui,sans-serif] tracking-tight text-xl font-semibold"}`}>
        <Sparkles size={prominent ? 23 : 19} className="text-[#4338CA]" />
        {prominent ? ctx.t("whichCardToday") : ctx.t("smartestPayment")}
      </h2>
      <p className="mt-1 text-sm text-[#5B6285]">
        Compares every saved payment method — cards, UPI-linked cards, bank offers,
        gift cards, coupons and saved promos — for this purchase.
      </p>
      <div className="finder-form mt-3 grid grid-cols-1 min-[480px]:grid-cols-2 gap-3 lg:grid-cols-3">
        <Field label="Merchant (optional)">
          <span className="relative block">
            <input aria-label="Merchant" className={`${inputCls} pr-11`} placeholder="e.g. Amazon"
              list="finder-merchants" value={merchant} onChange={(e) => setMerchant(e.target.value)} />
            <datalist id="finder-merchants">
              {merchantNames.map((m) => <option key={m} value={m} />)}
            </datalist>
            <button type="button" disabled={!merchant.trim()}
              aria-label={isFavMerchant ? `Remove ${merchant} from favourite merchants` : `Save ${merchant || "merchant"} as favourite`}
              aria-pressed={isFavMerchant}
              className={`absolute right-1 top-1/2 flex min-h-11 min-w-11 -translate-y-1/2 items-center justify-center rounded-full disabled:opacity-30 ${isFavMerchant ? "text-[#9A6200]" : "text-[#5B6285]"}`}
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
        <div className="col-span-2 min-w-0 lg:col-span-1">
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
            : `${ctx.t("whatIfSpend")} ${money(amount, ctx.cur)}?`}
        </label>
        <input id="whatif-amount" aria-label={ctx.t("whatIfSpend")} type="range" min={100} max={50000} step={100}
          className="lp-range w-full" disabled={!!amountError || amountRaw.trim() === ""}
          aria-valuetext={amountError ? "Invalid amount" : money(amount, ctx.cur)}
          value={Math.min(50000, Math.max(100, amount || 100))}
          onChange={(e) => setAmount(Number(e.target.value))} />
        {!amountError && amount > 0 && (amount < 100 || amount > 50000) && (
          <p className="mt-1 text-xs text-[#5B6285]">
            Slider range is {money(100, ctx.cur)}–{money(50000, ctx.cur)} and shows the nearest end;
            your typed {money(amount, ctx.cur)} is what the ranking uses.
          </p>
        )}
      </div>
      {(ctx.prefs.favouriteMerchants.length > 0 || top.length > 0) && (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-[#5B6285]">{ctx.t("merchantIntelligence")}:</span>
          {[...new Map([...ctx.prefs.favouriteMerchants, ...top.map((t) => t.name)]
            .map((m) => [canonicalMerchantName(m), m] as const)).values()].slice(0, 8).map((m) => (
            <button key={m} type="button" onClick={() => setMerchant(m)}
              className={`${chipCls} min-h-11 border px-3.5 ${merchant === m ? "border-transparent bg-[#4338CA] text-white shadow-[0_8px_20px_-10px_rgba(67,56,202,0.8)]" : "border-[#E1E5FF] text-[#5B6285]"}`}>
              {ctx.prefs.favouriteMerchants.includes(m) && <Star size={14} fill="currentColor" />}
              <BrandBadge name={m} kind="merchant" brands={ctx.brands} />
              {top.find((t) => t.name === m) ? ` · ${top.find((t) => t.name === m)!.count}×` : ""}
            </button>
          ))}
        </div>
      )}
      {relevantOffers.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-2 text-sm text-[#5B6285]">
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
      {!hasUpiCard && (
        <p className="mt-2 text-xs text-[#5B6285]">
          No UPI-linked card marked yet — edit a RuPay card and mark it UPI-linked to compare UPI
          benefits. UPI benefits are never assumed without your data.
        </p>
      )}
      <Magnetic className="mt-4">
          <Field label="EMI months (optional, for EMI offers)"><input aria-label="EMI months" type="number" min={0} className={inputCls} value={emiMonths} onChange={(e) => setEmiMonths(e.target.value)} /></Field>
          <Field label="EMI rate % p.a. (optional)"><input aria-label="EMI rate percent" type="number" min={0} className={inputCls} value={emiRate} onChange={(e) => setEmiRate(e.target.value)} /></Field>
        <label className="finder-check flex min-h-11 items-start gap-2.5 py-2 pr-16 text-sm font-medium text-[#131A3A] lg:pr-0">
          <input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-[#4338CA]" checked={stackCoupon}
            onChange={(e) => setStackCoupon(e.target.checked)} />
          <span className="min-w-0 flex-1">My wallet coupon stacks with the card offer (only if terms allow)</span>
        </label>
        <label className="finder-check flex min-h-11 items-start gap-2.5 py-2 pr-16 text-sm font-medium text-[#131A3A] lg:pr-0">
          <input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-[#4338CA]" checked={includeUnverifiedPersonal}
            onChange={(e) => setIncludeUnverifiedPersonal(e.target.checked)} />
          <span className="min-w-0 flex-1">Include my unverified personal offers (conditional, never guaranteed)</span>
        </label>
        <button type="button" className={`${btnPrimary} min-h-11 px-7`} onClick={findBestDeal}>
          <Sparkles size={16} /> {ctx.t("findBestDeal")}
        </button>
      </Magnetic>

      <div ref={resultsRef} className="scroll-mt-24">
        {activeCards.length === 0 && ctx.wallet.length === 0 && ctx.offers.length === 0 && (
          <div className="mt-4 rounded-[24px] bg-[#F3F5FF] p-4 text-sm text-[#5B6285]">
            <p>Add a card or gift card first — the finder only ranks payment methods you actually have.</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" className={btnPrimary} onClick={() => ctx.openForm("card")}><Plus size={16} /> {ctx.t("addCard")}</button>
              <StarterCardsButton ctx={ctx} />
            </div>
          </div>
        )}

        {!winner && options.some(o=>o.matchedHint) && (<div className="mt-4 rounded-[24px] bg-[#F3F5FF] p-4 text-sm text-[#5B6285]" role="status">{options.filter(o=>o.matchedHint).slice(0,3).map(o=><p key={o.id}>{o.label}: {o.matchedHint!.count} verified offer(s) match this card — enter merchant/category (e.g. {o.matchedHint!.merchant}) to count one. Best potential {money(o.matchedHint!.potentialSaving, ctx.cur)}.</p>)}</div>)}
        {winner && comparison ? (
          <>
            <div className="winner-panel m-result mt-5 rounded-[24px] border border-[#C7CDF5] bg-[linear-gradient(135deg,#F3F5FF,#FFFFFF)] p-4 shadow-[0_16px_36px_-20px_rgba(67,56,202,0.55)] min-[480px]:p-5"
              aria-label={ctx.t("bestPaymentMethod")}>
              <p className="eyebrow text-[#4338CA]">{ctx.t("bestPaymentMethod")}</p>
              <div className="mt-3 grid items-center gap-5 sm:grid-cols-[1fr_auto]">
                <div className="min-w-0">
                  <h3 className="flex flex-wrap items-center gap-2 text-xl font-bold text-[#131A3A]">
                    {winner.label}
                    <span className={`${chipCls} bg-[linear-gradient(135deg,#4338CA,#7C3AED)] text-white`}>{ctx.t("bestValue")}</span>
                  </h3>
                  {winner.sublabel && <p className="text-sm text-[#5B6285]">{winner.sublabel}</p>}
                  <p className="mt-2.5 flex flex-wrap items-center gap-2" aria-label="Payment identity">
                    {merchant.trim() && <BrandSticker name={merchant.trim()} kind="merchant" brands={ctx.brands} size="md" />}
                    {winnerCard && <BankLogo name={winnerCard.data.bank} brands={ctx.brands} size="md" />}
                    {winnerCard && <NetworkLogo name={winnerCard.data.network} brands={ctx.brands} size="md" />}
                    {!winnerCard && (winner.kind === "giftcard" || winner.kind === "coupon") && (
                      <BrandSticker name={winner.label} kind="merchant" brands={ctx.brands} size="md" />
                    )}
                    <span className="brand-discount-badge inline-flex min-h-8 items-center rounded-full bg-[#FFB020] px-3 py-1 text-sm font-extrabold text-[#131A3A]">Save {money(winner.netSavings, ctx.cur)}</span>
                  </p>
                  <p className="mt-2 text-[34px] font-bold leading-none text-[#007A5E]">
                    Save <CountUp value={winner.netSavings} format={(n) => money(n, ctx.cur)} />
                  </p>
                  <p className="mt-1 text-sm text-[#5B6285]">
                    {ctx.t("finalEffectiveCost")}: <strong className="text-[#131A3A]">{money(winner.effectiveCost, ctx.cur)}</strong>
                    {" "}on {money(amount, ctx.cur)}{merchant.trim() ? ` at ${merchant.trim()}` : ""}
                  </p>
                  <p className="mt-1 text-sm text-[#5B6285]">Payable today: <strong className="text-[#131A3A]">{money(winner.payableToday, ctx.cur)}</strong> (later cashback/rewards reduce effective cost, not today's payable)</p>{benefitChips(winner)}
                  <ul className="mt-3 list-disc space-y-0.5 pl-5 text-sm text-[#5B6285]">
                    {comparison.reasons.map((r, i) => <li key={i}>{r}</li>)}
                  </ul>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <button type="button" className={`${btnPrimary} min-h-11`}
                      onClick={() => { setConfirmOpt(winner); setActualSaving(String(winner.netSavings)); }}>
                      <Check size={16} /> {ctx.t("iPaidWithThis")}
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
                    <p className="mt-1.5 text-center text-[11px] text-[#5B6285]">{ctx.t("illustrativeNote")}</p>
                  </div>
                )}
              </div>
              <dl className="mt-4 space-y-1 border-t border-[#E1E5FF] pt-3 text-sm">
                {breakdown(winner).map(([label, v, tone]) => (
                  <div key={label} className="flex justify-between">
                    <dt className="text-[#5B6285]">{label}</dt>
                    <dd className={`font-semibold ${tone === "good" ? "text-[#007A5E]" : tone === "bad" ? "text-[#C93A2E]" : tone === "warn" ? "text-[#9A6200]" : "text-[#131A3A]"}`}>
                      {v < 0 ? `−${money(-v, ctx.cur)}` : money(v, ctx.cur)}
                    </dd>
                  </div>
                ))}
                <div className="flex justify-between border-t border-[#E1E5FF] pt-1.5">
                  <dt className="font-semibold text-[#131A3A]">{ctx.t("totalBenefit")}</dt>
                  <dd className="shrink-0 text-right tabular-nums font-extrabold text-[#007A5E]">{money(winner.netSavings, ctx.cur)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="font-semibold text-[#131A3A]">{ctx.t("finalEffectiveCost")}</dt>
                  <dd className="shrink-0 text-right tabular-nums font-extrabold text-[#131A3A]">{money(winner.effectiveCost, ctx.cur)}</dd>
                </div>
              </dl>
            </div>

            {summary.length > 0 && (
              <div className="mt-4 grid grid-cols-1 gap-2 min-[400px]:grid-cols-2 lg:grid-cols-4" aria-label="Smart match summary">
                {summary.map(([label, value]) => (
                  <div key={label} className="rounded-[24px] bg-[#F3F5FF] px-3.5 py-3">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-[#5B6285]">{label}</p>
                    <p className="mt-0.5 break-words [overflow-wrap:anywhere] text-sm font-bold text-[#131A3A]" title={value}>{value}</p>
                  </div>
                ))}
              </div>
            )}

            {eligible.length > 1 && (
              <div className="insights-table-wrap mt-5 max-w-full overflow-x-auto rounded-[20px] border border-[#E1E5FF] p-2">
                <h3 className="mb-2 font-bold text-[#131A3A]">
                  Top {topEligible.length} compared
                  {eligible.length > topEligible.length
                    ? <span className="ml-2 text-sm font-medium text-[#5B6285]">(of {eligible.length} eligible methods — showing top 3)</span>
                    : null}
                </h3>
                <table className="table-pro w-full min-w-[560px]">
                  <thead>
                    <tr className="text-left text-[#5B6285]">
                      <th className="p-2">Method</th><th className="num p-2">Instant</th>
                      <th className="num p-2">{ctx.t("conditional")}</th><th className="num p-2">{ctx.t("estimated")}</th>
                      <th className="num p-2">Fees+GST</th><th className="num p-2">{ctx.t("totalBenefit")}</th>
                      <th className="num p-2">You pay</th>
                    </tr>
                  </thead>
                  <tbody>
                    {topEligible.map((o, i) => (
                      <tr key={o.id} className={`border-t border-[#E1E5FF] ${i === 0 ? "font-semibold text-[#131A3A]" : "text-[#5B6285]"}`}>
                        <td className="p-2">
                          <span className="brand-row flex min-w-0 items-center gap-2">
                            <span className="shrink-0">{i + 1}.</span>
                            {(() => {
                              const oc = (o.kind === "card" || o.kind === "upi")
                                ? ctx.cards.find((c) => c.id === o.id.replace(/-upi$/, "")) : undefined;
                              return oc
                                ? <><BankLogo name={oc.data.bank} brands={ctx.brands} size="sm" /><NetworkLogo name={oc.data.network} brands={ctx.brands} size="sm" /></>
                                : <BrandBadge name={o.label} kind="merchant" brands={ctx.brands} showName={false} />;
                            })()}
                            <span className="brand-row-text min-w-0 flex-1">{o.label}{o.unverified ? ` (${ctx.t("notVerified")})` : ""}</span>
                          </span>
                        </td>
                        <td className="num p-2 tabular-nums">{money(o.instantDiscount + o.couponDiscount + o.giftCardDiscountRealised, ctx.cur)}</td>
                        <td className="num p-2 tabular-nums">{money(o.conditionalSavings, ctx.cur)}</td>
                        <td className="num p-2 tabular-nums">{money(o.estimatedSavings, ctx.cur)}</td>
                        <td className="num p-2 tabular-nums">{money(o.fees + o.gstOnFees, ctx.cur)}</td>
                        <td className="num p-2 font-bold tabular-nums text-[#007A5E]">{money(o.netSavings, ctx.cur)}</td>
                        <td className="num p-2 tabular-nums">{money(o.finalPayable, ctx.cur)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <ol className="mt-4 space-y-3" aria-label={`Top ${topEligible.length} payment methods`}>
              {topEligible.map((o, i) => {
                const expanded = expandedId === o.id;
                return (
                  <li key={o.id} style={stagger(i)}
                    className={`anim-stagger rounded-[24px] p-4 ${i === 0 ? "bg-[#4338CA]/[0.08] ring-1 ring-inset ring-[#C7CDF5]/60" : "bg-[#F3F5FF]"}`}>
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="flex flex-wrap items-center gap-2 font-bold text-[#131A3A]">
                          {(() => {
                            const oc = (o.kind === "card" || o.kind === "upi")
                              ? ctx.cards.find((c) => c.id === o.id.replace(/-upi$/, "")) : undefined;
                            return oc
                              ? <><BankLogo name={oc.data.bank} brands={ctx.brands} size="sm" /><NetworkLogo name={oc.data.network} brands={ctx.brands} size="sm" /></>
                              : <BrandBadge name={o.label} kind="merchant" brands={ctx.brands} showName={false} />;
                          })()}
                          <span className="brand-row-text min-w-0">{o.label}</span>
                          {i === 0 && <span className={`${chipCls} bg-[linear-gradient(135deg,#4338CA,#7C3AED)] text-white`}>{ctx.t("bestValue")}</span>}
                        </p>
                        {o.sublabel && <p className="text-sm text-[#5B6285]">{o.sublabel}</p>}
                      </div>
                      <div className="text-right">
                        <p className="font-['Plus_Jakarta_Sans',Inter,system-ui,sans-serif] tracking-tight text-xl font-bold leading-none text-[#007A5E]">Save {money(o.netSavings, ctx.cur)}</p>
                        <p className="mt-1 text-xs text-[#5B6285]">You pay {money(o.finalPayable, ctx.cur)}</p>
                      </div>
                    </div>
                    {benefitChips(o)}
                    <div className="mt-2 flex flex-wrap gap-2">
                      <button type="button" aria-expanded={expanded}
                        className="flex min-h-11 items-center gap-1 text-sm font-semibold text-[#4338CA]"
                        onClick={() => setExpandedId(expanded ? null : o.id)}>
                        Calculation <ChevronDown size={16} className={expanded ? "rotate-180 transition-transform" : "transition-transform"} />
                      </button>
                      <button type="button" className="flex min-h-11 items-center gap-1 text-sm font-semibold text-[#5B6285]"
                        onClick={() => { setConfirmOpt(o); setActualSaving(String(o.netSavings)); }}>
                        <Check size={16} /> {ctx.t("iPaidWithThis")}
                      </button>
                    </div>
                    {expanded && (
                      <div className="m-result">
                        <dl className="mt-2 space-y-1 text-sm">
                          {breakdown(o).map(([label, v, tone]) => (
                            <div key={label} className="flex justify-between">
                              <dt className="text-[#5B6285]">{label}</dt>
                              <dd className={`font-semibold ${tone === "good" ? "text-[#007A5E]" : tone === "bad" ? "text-[#C93A2E]" : tone === "warn" ? "text-[#9A6200]" : "text-[#131A3A]"}`}>
                                {v < 0 ? `−${money(-v, ctx.cur)}` : money(v, ctx.cur)}
                              </dd>
                            </div>
                          ))}
                          <div className="flex justify-between border-t border-[#E1E5FF] pt-1.5">
                            <dt className="font-semibold text-[#131A3A]">{ctx.t("totalBenefit")}</dt>
                            <dd className="shrink-0 text-right tabular-nums font-extrabold text-[#007A5E]">{money(o.netSavings, ctx.cur)}</dd>
                          </div>
                          <div className="flex justify-between">
                            <dt className="font-semibold text-[#131A3A]">{ctx.t("finalEffectiveCost")}</dt>
                            <dd className="shrink-0 text-right tabular-nums font-extrabold text-[#131A3A]">{money(o.finalPayable, ctx.cur)}</dd>
                          </div>
                        </dl>
                        {o.reasons.length > 0 && (
                          <ul className="mt-2 list-disc space-y-0.5 pl-5 text-sm text-[#5B6285]">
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
        ) : amount > 0 && (activeCards.length > 0 || ctx.wallet.length > 0 || ctx.offers.length > 0) ? (
          <p className="mt-4 rounded-[24px] bg-[#F3F5FF] p-4 text-sm text-[#5B6285]">
            No eligible payment method beats paying {money(amount, ctx.cur)} in full
            {merchant.trim() ? ` at ${merchant.trim()}` : ""} right now.
            {methodFilter === "upi" && !hasUpiCard
              ? " No card is marked UPI-linked, so no UPI benefit can be claimed."
              : ""}
          </p>
        ) : null}
        {nearMisses.length > 0 && (
          <div className="mt-4">
            <h3 className="font-bold text-[#131A3A]">Near misses</h3>
            <ul className="mt-1 space-y-1 text-sm text-[#5B6285]">
              {nearMisses.map((o) => (
                <li key={o.id}>
                  <strong className="text-[#131A3A]">{o.label}</strong> — spend {money(o.nearMiss!.shortfall, ctx.cur)} more
                  to unlock {o.nearMiss!.offerLabel} (save about {money(o.nearMiss!.potentialSaving, ctx.cur, ctx.hideBal)}).
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="mt-6">
          <h3 className="font-bold text-[#131A3A]">{ctx.t("bestByCategory")}</h3>
          <p className="text-xs text-[#5B6285]">
            Ranked from your cards and live verified offers at {money(amount, ctx.cur)}.
            Categories with no eligible saving say so — nothing is invented.
          </p>
          <div className="swipe-rail no-scrollbar -mx-1 mt-3 flex gap-3 overflow-x-auto px-1 pb-2 lg:mx-0 lg:grid lg:grid-cols-3 lg:overflow-visible lg:px-0">
            {categoryBest.map(({ category: cat, best }) => (
              <button key={cat} type="button" onClick={() => setCategory(cat)}
                aria-pressed={category === cat}
                className={`w-[62%] shrink-0 rounded-[24px] p-4 text-left transition sm:w-[38%] lg:w-auto ${category === cat ? "bg-white ring-2 ring-inset ring-[#4338CA] shadow-[0_12px_28px_-16px_rgba(67,56,202,0.6)]" : "bg-[#F3F5FF] ring-1 ring-inset ring-[#E1E5FF]"}`}>
                <p className="text-[13px] font-semibold text-[#5B6285]">{cat}</p>
                {best ? (
                  <>
                    <p className="mt-0.5 break-words [overflow-wrap:anywhere] font-bold text-[#131A3A]">{best.label}</p>
                    <p className="text-sm font-semibold text-[#007A5E]">Save {money(best.netSavings, ctx.cur)}</p>
                  </>
                ) : (
                  <p className="mt-0.5 text-sm text-[#5B6285]">No eligible saving yet</p>
                )}
              </button>
            ))}
          </div>
        </div>
      </div>
      <p className="mt-4 text-xs leading-relaxed text-[#5B6285]">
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
              note: `Confirmed via Smartest Payment · ${confirmOpt.label} · guaranteed ${money(confirmOpt.guaranteedSavings, ctx.cur)} · conditional ${money(confirmOpt.conditionalSavings, ctx.cur)} · estimated ${money(confirmOpt.estimatedSavings, ctx.cur)}`,
            });
            keyActionFeedback("copy");
            ctx.toast(`Realised saving logged: ${money(amt, ctx.cur)}`);
            setConfirmOpt(null);
          }}>
            <p className="text-sm text-[#5B6285]">
              Only what you confirm here is stored as a realised saving and added to your
              Savings Journey. Estimates are never auto-counted.
            </p>
            <p className="font-bold text-[#131A3A]">{confirmOpt.label}</p>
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
  const grouped = groupByExpiryMonth(timelineItems).slice(0, 4);
  return (
    <section aria-label="Money tools" className="min-w-0 space-y-4 rounded-[28px] bg-[#F3F5FF] p-3 font-[Inter,system-ui,sans-serif] text-[#131A3A] min-[480px]:p-5">
      <h2 className="flex items-center gap-2 font-['Plus_Jakarta_Sans',Inter,system-ui,sans-serif] tracking-tight text-xl font-semibold tracking-tight text-[#131A3A]">
        <Calculator size={18} className="text-[#4338CA]" /> Money tools
      </h2>
      <div className="grid gap-4 lg:grid-cols-5">
        <div id="tool-emi" className={`${cardCls} scroll-mt-24 p-5 lg:col-span-3`}>
          <h3 className="font-bold text-[#131A3A]">EMI true-cost calculator</h3>
          <p className="mt-1 text-sm text-[#5B6285]">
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
          <p className="mt-2 text-xs text-[#5B6285]">Banks differ: check whether your rate is reducing or flat, and whether GST applies to interest/fees. Foreclosure is an assumption only if you close early.</p>
          <div className="mt-3 flex items-center justify-between gap-3">
            <span className="text-sm font-medium text-[#131A3A]">
              No-cost EMI {emi.noCost ? <span className={`${chipCls} ml-1 bg-[#007A5E]/10 text-[#007A5E] ring-1 ring-inset ring-[#007A5E]/30`}>No-cost</span> : <span className={`${chipCls} ml-1 bg-[#F3F5FF] text-[#5B6285]`}>Regular EMI</span>}
              <span className="block text-xs font-normal text-[#5B6285]">Interest offset by an upfront discount from the merchant/bank.</span>
            </span>
            <Toggle label="No-cost EMI" checked={emi.noCost} onChange={(v) => setEmi({ ...emi, noCost: v })} />
          </div>
          <div className="mt-4 grid grid-cols-1 gap-3 min-[400px]:grid-cols-2" aria-label="EMI result summary">
            <div className="rounded-[24px] border border-[#C7CDF5]/40 bg-[#4338CA]/[0.07] px-4 py-3">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[#5B6285]">Monthly EMI</p>
              <p className="mt-0.5 text-2xl font-extrabold leading-none tabular-nums text-[#131A3A]">
                <CountUp value={result.monthly} format={(n) => money(n, ctx.cur)} />
              </p>
              <p className="mt-1 text-xs text-[#5B6285]">for {plural(emi.months, "month", "months")}</p>
            </div>
            <div className="rounded-[24px] border border-[#C7CDF5]/40 bg-[#4338CA]/[0.07] px-4 py-3">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[#5B6285]">True cost</p>
              <p className="mt-0.5 text-2xl font-extrabold leading-none tabular-nums text-[#131A3A]">
                <CountUp value={result.netCost} format={(n) => money(n, ctx.cur)} />
              </p>
              <p className="mt-1 text-xs text-[#5B6285]">all-in, after discount{emi.cashback > 0 ? " + cashback" : ""}</p>
            </div>
          </div>
          <dl className="mt-4 space-y-1.5 text-sm">
            <div className="flex items-start justify-between gap-3"><dt className="min-w-0 break-words text-[#5B6285]">Monthly EMI</dt><dd className="shrink-0 text-right tabular-nums font-bold text-[#131A3A]">{money(result.monthly, ctx.cur)}</dd></div>
            <div className="flex items-start justify-between gap-3"><dt className="min-w-0 break-words text-[#5B6285]">Principal financed</dt><dd className="shrink-0 text-right tabular-nums font-semibold text-[#131A3A]">{money(result.principal, ctx.cur)}</dd></div>
            <div className="flex items-start justify-between gap-3"><dt className="min-w-0 break-words text-[#5B6285]">{emi.noCost ? "Interest subvented by merchant/bank (not charged to you)" : `Total interest (${emi.rateType})`}</dt><dd className="shrink-0 text-right tabular-nums font-semibold text-[#C93A2E]">{emi.noCost ? "" : "+"}{money(result.totalInterest, ctx.cur)}</dd></div>
            {result.gstOnInterest > 0 && <div className="flex items-start justify-between gap-3"><dt className="min-w-0 break-words text-[#5B6285]">GST on interest ({emi.gstInterest}%)</dt><dd className="shrink-0 text-right tabular-nums font-semibold text-[#131A3A]">+{money(result.gstOnInterest, ctx.cur)}</dd></div>}
            {result.foreclosureFee > 0 && <div className="flex items-start justify-between gap-3"><dt className="min-w-0 break-words text-[#5B6285]">Foreclosure fee (assumed)</dt><dd className="shrink-0 text-right tabular-nums font-semibold text-[#131A3A]">+{money(result.foreclosureFee, ctx.cur)}</dd></div>}
            <div className="flex items-start justify-between gap-3"><dt className="min-w-0 break-words text-[#5B6285]">Processing fee</dt><dd className="shrink-0 text-right tabular-nums font-semibold text-[#131A3A]">+{money(result.fees, ctx.cur)}</dd></div>
            <div className="flex items-start justify-between gap-3"><dt className="min-w-0 break-words text-[#5B6285]">GST on fees ({emi.gstPercent}%)</dt><dd className="shrink-0 text-right tabular-nums font-semibold text-[#131A3A]">+{money(gstOnFees, ctx.cur)}</dd></div>
            <div className="flex items-start justify-between gap-3"><dt className="min-w-0 break-words text-[#5B6285]">Total charges (interest + fees + GST)</dt><dd className="shrink-0 text-right tabular-nums font-semibold text-[#C93A2E]">+{money(totalCharges, ctx.cur)}</dd></div>
            <div className="flex items-start justify-between gap-3"><dt className="min-w-0 break-words text-[#5B6285]">Discount</dt><dd className="shrink-0 text-right tabular-nums font-semibold text-[#007A5E]">−{money(result.discount, ctx.cur)}</dd></div>
            {emi.cashback > 0 && <div className="flex items-start justify-between gap-3"><dt className="min-w-0 break-words text-[#5B6285]">Cashback</dt><dd className="shrink-0 text-right tabular-nums font-semibold text-[#007A5E]">−{money(emi.cashback, ctx.cur)}</dd></div>}
            <div className="flex items-start justify-between gap-3 border-t border-[#E1E5FF] pt-2"><dt className="min-w-0 break-words font-semibold text-[#131A3A]">True cost</dt><dd className="shrink-0 text-right tabular-nums font-extrabold text-[#131A3A]">{money(result.netCost, ctx.cur)}</dd></div>
          </dl>
          <p className={`mt-3 rounded-[24px] px-4 py-3 text-sm font-medium ${result.netExtraVsCash <= 0 ? "bg-[#F3F5FF] text-[#007A5E]" : "bg-red-500/10 text-[#C93A2E]"}`}>
            {result.netExtraVsCash <= 0
              ? `Worth it: you save ${money(-result.netExtraVsCash, ctx.cur)} vs paying cash (${result.effectiveDiscountPercent}% effective).`
              : `Not worth it: EMI costs ${money(result.netExtraVsCash, ctx.cur)} more than paying cash — the interest eats the discount.`}
          </p>
        </div>
        <div id="tool-points" className={`${cardCls} scroll-mt-24 p-5 lg:col-span-2`}>
          <h3 className="flex items-center gap-2 font-bold text-[#131A3A]"><Coins size={18} className="text-[#4338CA]" /> Reward-points calculator</h3>
          <p className="mt-1 text-sm text-[#5B6285]">
            Point values differ by bank and redemption type, so enter the value from your bank's
            rewards page — this app never assumes one.
          </p>
          <div className="mt-3 grid grid-cols-1 gap-3 min-[400px]:grid-cols-2">
            {num("Points balance", points.balance, (n) => setPoints({ ...points, balance: n }))}
            {num("Value per point (₹)", points.perPoint, (n) => setPoints({ ...points, perPoint: n }), "0.01")}
            {num("Target saving (₹)", points.target, (n) => setPoints({ ...points, target: n }))}
          </div>
          <p className="mt-2 text-xs font-semibold uppercase tracking-wide text-[#5B6285]">Manual estimate — not a saved balance</p>
          <dl className="mt-2 space-y-1.5 text-sm">
            <div className="flex items-start justify-between gap-3"><dt className="min-w-0 break-words text-[#5B6285]">Manually entered points are worth (estimate)</dt>
              <dd className="shrink-0 text-right tabular-nums font-extrabold text-[#007A5E]">{money(pointsValue(points.balance, points.perPoint), ctx.cur)}</dd></div>
            <div className="flex items-start justify-between gap-3"><dt className="min-w-0 break-words text-[#5B6285]">Points needed for {money(points.target, ctx.cur)}</dt>
              <dd className="shrink-0 text-right tabular-nums font-bold text-[#131A3A]">{points.perPoint > 0 ? pointsNeededFor(points.target, points.perPoint).toLocaleString("en-IN") : "Enter a value per point"}</dd></div>
          </dl>
          {ctx.cards.filter((c) => cardPoints(c.data) > 0).length > 0 ? (
            <div className="mt-3 border-t border-[#E1E5FF] pt-3">
              <p className={labelCls}>Your cards' points balances</p>
              <div className="space-y-3">
              {ctx.cards.filter((c) => cardPoints(c.data) > 0).map((c) => {
                const knownRate = Number(c.data.rewardRate) > 0;
                const rate = knownRate ? Number(c.data.rewardRate) : points.perPoint;
                const value = pointsValue(cardPoints(c.data), rate);
                const pct = points.target > 0 ? Math.min(100, Math.round((value / points.target) * 100)) : 0;
                return (
                  <div key={c.id} className="rounded-[24px] border border-[#C7CDF5]/35 bg-[#4338CA]/[0.05] p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="flex items-center gap-2">
                        <BankLogo name={String(c.data.bank)} brands={ctx.brands} size="sm" />
                        <NetworkLogo name={String(c.data.network ?? "")} brands={ctx.brands} size="sm" />
                        <span className="font-bold text-[#131A3A]">{c.data.bank} {c.data.name}</span>
                      </span>
                      <span className="text-lg font-extrabold tabular-nums text-[#007A5E]">
                        <CountUp value={value} format={(n) => money(n, ctx.cur, ctx.hideBal)} />
                      </span>
                    </div>
                    <p className="mt-1 text-sm text-[#5B6285]">
                      {cardPoints(c.data).toLocaleString("en-IN")} points · ₹{rate}/point
                      {knownRate ? " (your card's rate)" : rate > 0 ? " (manual estimate — rate not saved on card)" : " (no rate known — value not shown)"}
                    </p>
                    <div className="mt-2.5" role="img" aria-label={ctx.hideBal ? "Points progress towards your target, amounts hidden" : `${pct}% of your ${money(points.target, ctx.cur)} target`}>
                      <div className="h-2 overflow-hidden rounded-full bg-[#F3F5FF]">
                        <div className="m-progress h-full rounded-full" style={{ width: `${pct}%`, background: "#131A3A" }} />
                      </div>
                      <p className="mt-1 text-xs text-[#5B6285]">{ctx.hideBal ? "Amounts hidden" : `${pct}% of your ${money(points.target, ctx.cur)} target`}</p>
                    </div>
                  </div>
                );
              })}
              </div>
              <p className="mt-1 text-sm text-[#5B6285]">
                Total at known per-card rates: <strong className="text-[#131A3A]">{money(ctx.cards.reduce((sum, c) => sum + (Number(c.data.rewardRate) > 0 ? pointsValue(cardPoints(c.data), Number(c.data.rewardRate)) : 0), 0), ctx.cur, ctx.hideBal)}</strong>
                {" "}(cards without a saved rate are excluded — manual estimates above are not added in).
              </p>
            </div>
          ) : (
            <p className="mt-3 border-t border-[#E1E5FF] pt-3 text-sm text-[#5B6285]">
              No points balances yet — add reward points and value-per-point when editing a card.
            </p>
          )}
        </div>
      </div>
      <div className={`${cardCls} expiry-timeline panel-pad`}>
        <h3 className="flex items-center gap-2 font-bold text-[#131A3A]">
          <CalendarDays size={18} className="text-[#4338CA]" /> Expiry timeline
        </h3>
        <p className="mt-1 text-sm text-[#5B6285]">Your saved offers, gift cards/coupons and live verified offers, grouped by expiry month.</p>
        {grouped.length === 0 && <p className="mt-3 text-sm text-[#5B6285]">Nothing with an expiry date yet.</p>}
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
                      className="expiry-row brand-row flex min-h-11 w-full items-center gap-2.5 rounded-[24px] bg-[#F3F5FF] px-3 py-2.5 text-left text-sm transition hover:bg-[#FFFFFF]">
                    <BrandBadge name={item.brand} kind="merchant" brands={ctx.brands} showName={false} />
                    <span className="min-w-0 flex-1">
                      <span className="block break-words [overflow-wrap:anywhere] text-[#131A3A]">{item.label}</span>
                      <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-white" aria-hidden>
                        <span className="m-progress block h-full rounded-full" style={{
                          width: `${Math.max(4, Math.min(100, 100 - Math.max(0, daysLeft(item.expiry)) * 2))}%`,
                          background: daysLeft(item.expiry) <= 7 ? "#FF6B5E" : daysLeft(item.expiry) <= 30 ? "#FFB020" : "#00B894",
                        }} />
                      </span>
                    </span>
                    <span className={`${chipCls} ${badge.cls} shrink-0`}>{badge.label}</span>
                    <span className="hidden shrink-0 text-xs text-[#5B6285] sm:block">{fmtDate(item.expiry)}</span>
                    <ChevronRight size={18} className="shrink-0 text-[#5B6285]" aria-hidden />
                    </button>
                  </li>
                );
              })}
              {g.items.length > 8 && (
                <li>
                  <button type="button" onClick={() => ctx.goOffersExpiryMonth(g.month)}
                    className="expiry-row expiry-more flex min-h-11 w-full items-center justify-between gap-2 rounded-[24px] border border-dashed border-[#C7CDF5]/50 px-3 py-2.5 text-left text-sm font-semibold text-[#4338CA]">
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
          ["Minimum spend", minSpend != null && Number(minSpend) > 0 ? money(Number(minSpend), ctx.cur) : "Not stated"],
          ["Maximum benefit", maxBenefit != null && Number(maxBenefit) > 0 ? money(Number(maxBenefit), ctx.cur) : "Not stated"],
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
                  <p className="font-['Plus_Jakarta_Sans',Inter,system-ui,sans-serif] tracking-tight text-lg font-semibold leading-snug text-[#131A3A]">{title}</p>
                  <p className="mt-1"><span className="brand-discount-badge inline-flex min-h-8 items-center rounded-full bg-[#FFB020] px-3 py-1 text-sm font-extrabold text-[#131A3A]">{discount}</span></p>
                </div>
              </div>
              <dl className="divide-y divide-[#E1E5FF] rounded-[24px] bg-[#F3F5FF] px-4">
                {rows.map(([k, v]) => (
                  <div key={k} className="flex items-start justify-between gap-4 py-2.5 text-sm">
                    <dt className="shrink-0 font-medium text-[#5B6285]">{k}</dt>
                    <dd className="shrink-0 text-right tabular-nums min-w-0 text-right font-semibold text-[#131A3A]">{v}</dd>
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
                  <p className="text-sm leading-relaxed text-[#5B6285]">{terms}</p>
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
              <p className="text-xs text-[#5B6285]">Re-check the official page before paying — banks can change or withdraw offers.</p>
            </div>
          </Sheet>
        );
      })()}
    </section>
  );
}

