// Route-level chunk (lazy-loaded from App).
import { BrandBadge, BrandSticker } from "./Brand";
import { CountUp, Empty, Row, SegTabs, SwipeRow, btnPrimary, cardCls, inputCls } from "./ui";
import { giftMetrics } from "../lib/finder";
import { uid } from "../lib/format";
import { daysLeft } from "../lib/logic";
import { Gift, Heart, Plus, Ticket, Trash2 } from "lucide-react";
import { useState } from "react";
import { WalletCard, type AppCtx } from "../App";
import { money, spendableWalletItems, walletBalanceTotal } from "../lib/cardHelpers";
import type { D, Rec } from "../lib/types";

export function WalletScreen({ ctx }: { ctx: AppCtx }) {
  const tab = ctx.walletView;
  const setTab = ctx.setWalletView;
  const [wishBrand, setWishBrand] = useState("");
  const [couponStatus, setCouponStatus] = useState<"all" | "active" | "used" | "expired">("all");
  const isDone = (w: Rec) => w.data.status === "used" || w.data.status === "expired" || (!!w.data.expiry && daysLeft(w.data.expiry) < 0);
  const couponState = (w: Rec) => w.data.status === "used" ? "used"
    : w.data.status === "expired" || (!!w.data.expiry && daysLeft(w.data.expiry) < 0) ? "expired" : "active";
  const list = ctx.wallet.filter((w) => {
    if (tab === "history") return isDone(w);
    // Gift tab uses the same All/Active/Used/Expired filter as coupons, so
    // an expired gift card is visible (and labelled) in its own tab too,
    // not only buried in Used / Expired.
    return w.data.kind2 === tab && (couponStatus === "all" || couponState(w) === couponStatus);
  });
  const gm = giftMetrics(ctx.wallet);
  const totalBalance = walletBalanceTotal(ctx.wallet);
  // Used summary must agree with the lists below: "remaining" excludes
  // used/expired balances (giftMetrics.remaining counts every balance),
  // "used" is money actually spent, expired value is shown separately
  // instead of silently inflating remaining or the used count.
  const giftItems = ctx.wallet.filter((w) => w.data.kind2 === "gift");
  const giftRemaining = walletBalanceTotal(ctx.wallet, "gift");
  const giftUsedItems = giftItems.filter((w) => w.data.status === "used");
  const giftUsedAmount = giftItems
    .filter((w) => w.data.status === "used" || w.data.status === "partial")
    .reduce((sum, w) => {
      const history = Array.isArray(w.data.usageHistory) ? w.data.usageHistory : [];
      const fromHistory = history.reduce((a: number, h: D) => a + (Number(h.amount) || 0), 0);
      const face = Number(w.data.initialBalance ?? w.data.balance ?? 0);
      return sum + (fromHistory > 0 ? fromHistory : Math.max(0, face - Number(w.data.balance ?? 0)));
    }, 0);
  const giftExpiredBalance = giftItems
    .filter((w) => w.data.status !== "used"
      && (w.data.status === "expired" || (!!w.data.expiry && daysLeft(w.data.expiry) < 0)))
    .reduce((sum, w) => sum + Math.max(0, Number(w.data.balance ?? 0)), 0);
  const giftExpiring30 = spendableWalletItems(ctx.wallet, "gift")
    .filter((w) => w.data.expiry && daysLeft(w.data.expiry) <= 30).length;
  // Header total is spendable-only; expired value is labelled as
  // excluded rather than silently inflating (or vanishing from) it.
  const expiredBalanceAll = ctx.wallet
    .filter((w) => w.data.status !== "used"
      && (w.data.status === "expired" || (!!w.data.expiry && daysLeft(w.data.expiry) < 0)))
    .reduce((sum, w) => sum + Math.max(0, Number(w.data.balance ?? 0)), 0);
  const brandKey = (b: string) => b.trim().toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()
    .replace(/^amazon( pay)?$/, "amazon pay");
  const giftBrands = [...new Map([
    ...ctx.wallet.filter((w) => w.data.kind2 === "gift").map((w) => String(w.data.brand ?? "").trim()),
    "Amazon Pay", "GyFTR", "Woohoo", "Flipkart", "Myntra", "Swiggy", "BookMyShow",
  ].filter(Boolean).map((b) => [brandKey(b), b] as const)).values()];
  const wishlist = [...new Map(ctx.wishlist.map((w) =>
    [brandKey(String(w.data.brand ?? "")), w] as const)).values()];
  return (
    <div className="min-w-0 space-y-4 rounded-[28px] bg-[var(--bg)] p-3 font-[Manrope,system-ui,sans-serif] text-[var(--text)] min-[480px]:p-5">
      <header className="page-header wallet-page-header rounded-[24px] bg-[linear-gradient(135deg,#111111,#2B2B2B)] p-4 shadow-[0_16px_36px_-18px_rgba(0,0,0,0.8)] min-[480px]:p-5 flex flex-col items-stretch gap-3 min-[560px]:flex-row min-[560px]:flex-wrap min-[560px]:items-center min-[560px]:justify-between">
        <div className="min-w-0 flex-1">
          <h1 className="page-title font-['Fraunces',Manrope,system-ui,sans-serif] font-extrabold tracking-tight text-white">{ctx.t("wallet")}</h1>
          <p className="text-sm font-medium text-white/85"><CountUp value={totalBalance} format={(n) => money(n, ctx.cur, ctx.hideBal)} /> spendable now{expiredBalanceAll > 0 ? ` · ${money(expiredBalanceAll, ctx.cur, ctx.hideBal)} expired excluded` : ""}</p>
        </div>
        <button type="button" className="btn min-h-11 shrink-0 rounded-full bg-white px-5 font-bold text-[#111111] shadow-[0_10px_24px_-12px_rgba(0,0,0,0.55)]" onClick={() => ctx.openForm("wallet", undefined, tab === "history" ? undefined : tab)}><Plus size={16} /> Add</button>
      </header>
      <SegTabs className="wallet-tabs w-full" label="Wallet sections" value={tab} onChange={setTab}
        options={[["gift", ctx.t("giftCards")], ["coupon", ctx.t("coupons")], ["voucher", ctx.t("vouchers")], ["history", ctx.t("usedExpired")]] as const} />
      {tab === "gift" && (
        <section aria-label="Gift card brands" className={`${cardCls} p-4`}>
          <p className="eyebrow text-[var(--dim)]">Your gift-card brands</p>
          <div className="swipe-rail -mx-1 mt-2.5 flex snap-x gap-2 overflow-x-auto scroll-px-4 px-1 pb-2 pr-6"
            role="region" aria-label="Gift-card brands — scroll sideways for more" tabIndex={0}>
            {giftBrands.map((brand) => (
              <button key={brandKey(brand)} type="button" onClick={() => ctx.openForm("wallet", undefined, "gift", brand)}
                aria-label={`Add a ${brand} gift card`}
                className="min-h-11 max-w-[78vw] shrink-0 snap-start rounded-[20px] border border-[var(--border)] bg-[var(--surface2)] px-3 py-2.5 transition hover:border-[var(--border-strong)]">
                <BrandSticker name={brand} kind="merchant" brands={ctx.brands} size="md" className="max-w-full" />
              </button>
            ))}
          </div>
          <p className="mt-1.5 text-xs text-[var(--dim)]">Scroll sideways for more brands → Tap a brand to add its gift card — balance, expiry and purchase discount tracked.</p>
        </section>
      )}
      {tab === "gift" && (
        <section aria-label="Gift card summary" className="grid grid-cols-1 gap-3 min-[400px]:grid-cols-2 sm:grid-cols-3 lg:grid-cols-6">
          {([
            ["Purchased (face value)", money(gm.purchased, ctx.cur, ctx.hideBal), ""],
            ["Remaining", money(giftRemaining, ctx.cur, ctx.hideBal), "spendable now"],
            ["Used", money(giftUsedAmount, ctx.cur, ctx.hideBal),
              `${giftUsedItems.length} fully used`],
            ["Expired unused", money(giftExpiredBalance, ctx.cur, ctx.hideBal), "no longer spendable"],
            ["Discount received", money(gm.discountReceived, ctx.cur, ctx.hideBal), ""],
            ["Expiring in 30 days", String(giftExpiring30), `${gm.totalCount} gift card${gm.totalCount === 1 ? "" : "s"} total`],
          ] as [string, string, string][]).map(([label, value, sub]) => (
            <div key={label} className={`${cardCls} min-w-0 p-3.5`}>
              <p className="eyebrow break-words text-[var(--dim)]">{label}</p>
              <p className="font-['Fraunces',Manrope,system-ui,sans-serif] tracking-tight mt-1 break-words text-xl font-semibold leading-tight text-[var(--text)]">{value}</p>
              {sub && <p className="mt-0.5 break-words text-xs text-[var(--dim)]">{sub}</p>}
            </div>
          ))}
        </section>
      )}
      {(tab === "gift" || tab === "coupon" || tab === "voucher") && (
        <div className="flex flex-wrap gap-2" role="group" aria-label={`Filter ${tab === "gift" ? "gift cards" : `${tab}s`} by status`}>
          {([["all", "All"], ["active", "Active"], ["used", "Used"], ["expired", "Expired"]] as const).map(([v, label]) => (
            <button key={v} type="button" aria-pressed={couponStatus === v} onClick={() => setCouponStatus(v)}
              className={`inline-flex min-h-11 items-center rounded-full border px-4 text-xs font-semibold ${couponStatus === v ? "border-transparent bg-[linear-gradient(135deg,#111111,#2B2B2B)] text-white shadow-[0_8px_20px_-10px_rgba(0,0,0,0.8)] ring-2 ring-inset ring-white/40" : "border-[var(--border)] bg-[var(--surface)] text-[var(--dim)] hover:text-[var(--text)]"}`}>
              {label} ({ctx.wallet.filter((w) => w.data.kind2 === tab && (v === "all" || couponState(w) === v)).length})
            </button>
          ))}
        </div>
      )}
      {list.length === 0
        ? <Empty icon={tab === "coupon" || tab === "voucher" ? <Ticket size={24} /> : <Gift size={24} />}
            title={tab === "history" ? "Nothing used or expired yet"
              : couponStatus !== "all" ? `No ${couponStatus} ${tab === "gift" ? "gift cards" : `${tab}s`}`
              : tab === "coupon" ? "No coupons yet" : tab === "voucher" ? "No vouchers yet" : "No gift cards yet"}
            sub={tab === "history" ? "Finished gift cards, coupons and vouchers will land here, with their history."
              : tab === "coupon" ? "Add a coupon code and we'll remind you before it expires."
              : tab === "voucher" ? "Add a prepaid voucher or e-voucher — its stored value, code and expiry are tracked separately from coupons and gift cards."
              : "Add a gift card — balance, expiry and purchase discount tracked, reminders before money is lost."}
            action={tab !== "history" ? <button type="button" className={btnPrimary} onClick={() => ctx.openForm("wallet", undefined, tab)}><Plus size={16} /> Add</button> : undefined} />
        : (
          <div className="grid gap-3 lg:grid-cols-2">
            {list.map((w, i) => (
              <SwipeRow key={w.id} onSwipeLeft={() => ctx.remove(w)}>
                <WalletCard rec={w} ctx={ctx} index={i} />
              </SwipeRow>
            ))}
          </div>
        )}
      <section aria-label="Gift card wishlist" className={`${cardCls} panel-pad`}>
        <h2 className="flex items-center gap-2 font-bold text-[var(--text)]"><Heart size={18} className="text-[var(--bad)]" /> Wishlist — brands to buy gift cards for</h2>
        <div className="mt-2 divide-y divide-[var(--border)]">
          {wishlist.map((w) => (
            <Row key={w.id} title={w.data.brand} sub={w.data.note} leading={<BrandBadge name={String(w.data.brand)} kind="merchant" brands={ctx.brands} showName={false} />}
              right={<button type="button" aria-label={`Remove ${w.data.brand} from wishlist`} className="flex min-h-11 min-w-11 items-center justify-center rounded-full text-[var(--dim)]" onClick={() => ctx.remove(w)}><Trash2 size={16} /></button>} />
          ))}
          {wishlist.length === 0 && <p className="py-3 text-sm text-[var(--dim)]">No wishlist brands yet.</p>}
        </div>
        <form className="mt-3 flex flex-col gap-2 min-[480px]:flex-row" onSubmit={(e) => {
          e.preventDefault();
          if (!wishBrand.trim()) return;
          if (wishlist.some((w) => brandKey(String(w.data.brand ?? "")) === brandKey(wishBrand))) {
            ctx.toast("That brand is already on your wishlist"); return;
          }
          ctx.save("wishlist", uid("wish"), { brand: wishBrand.trim(), note: "" });
          setWishBrand(""); ctx.toast("Added to wishlist");
        }}>
          <input aria-label="Wishlist brand" className={inputCls} placeholder="Brand name, e.g. Decathlon" value={wishBrand} onChange={(e) => setWishBrand(e.target.value)} />
          <button type="submit" className={btnPrimary}>Add</button>
        </form>
      </section>
    </div>
  );
}

/* --------------------------------------------------------------- analytics */

/** My Savings Journey: realised savings only; potential kept separate. */
