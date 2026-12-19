// Route-level chunk (lazy-loaded from App).
import { BrandBadge, BrandSticker } from "./Brand";
import { CountUp, Empty, Reveal, Row, SegTabs, SwipeRow, btnPrimary, cardCls, chipCls, inputCls } from "./ui";
import { giftMetrics } from "../lib/finder";
import { uid } from "../lib/format";
import { daysLeft } from "../lib/logic";
import { Gift, Heart, Plus, Ticket, Trash2, Wallet } from "lucide-react";
import { useState } from "react";
import { money, WalletCard, type AppCtx, type D, type Rec } from "../App";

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
    if (tab === "coupon" || tab === "voucher") return w.data.kind2 === tab && (couponStatus === "all" || couponState(w) === couponStatus);
    return w.data.kind2 === tab && !isDone(w);
  });
  const gm = giftMetrics(ctx.wallet);
  const totalBalance = ctx.wallet.filter((w) => !isDone(w)).reduce((s, w) => s + Number(w.data.balance ?? 0), 0);
  return (
    <div className="space-y-4">
      <header className="page-header wallet-page-header">
        <div className="min-w-0 flex-1">
          <h1 className="page-title">{ctx.t("wallet")}</h1>
          <p className="text-sm text-[var(--dim)]"><CountUp value={totalBalance} format={(n) => money(n, ctx.cur, ctx.hideBal)} /> waiting to be spent</p>
        </div>
        <button type="button" className={btnPrimary} onClick={() => ctx.openForm("wallet", undefined, tab === "history" ? undefined : tab)}><Plus size={16} /> Add</button>
      </header>
      <SegTabs className="wallet-tabs w-full" label="Wallet sections" value={tab} onChange={setTab}
        options={[["gift", ctx.t("giftCards")], ["coupon", ctx.t("coupons")], ["voucher", ctx.t("vouchers")], ["history", ctx.t("usedExpired")]] as const} />
      {tab === "gift" && (
        <section aria-label="Gift card brands" className={`${cardCls} p-4`}>
          <p className="eyebrow text-[var(--dim)]">Your gift-card brands</p>
          <div className="swipe-rail no-scrollbar -mx-1 mt-2.5 flex gap-2 overflow-x-auto px-1 pb-1">
            {[...new Set([
              ...ctx.wallet.filter((w) => w.data.kind2 === "gift").map((w) => String(w.data.brand ?? "")),
              "Amazon Pay", "GyFTR", "Woohoo", "Amazon", "Flipkart", "Myntra", "Swiggy", "BookMyShow",
            ].filter(Boolean))].map((brand) => (
              <button key={brand} type="button" onClick={() => ctx.openForm("wallet")}
                aria-label={`Add a ${brand} gift card`}
                className="shrink-0 rounded-2xl border border-[var(--border)] px-3 py-2.5 transition hover:border-[var(--border-strong)]/60">
                <BrandSticker name={brand} kind="merchant" brands={ctx.brands} size="md" />
              </button>
            ))}
          </div>
          <p className="mt-1.5 text-xs text-[var(--dim)]">Tap a brand to add its gift card — balance, expiry and purchase discount tracked.</p>
        </section>
      )}
      {tab === "gift" && (
        <section aria-label="Gift card summary" className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {([
            ["Purchased", money(gm.purchased, ctx.cur, ctx.hideBal)],
            ["Remaining", money(gm.remaining, ctx.cur, ctx.hideBal)],
            ["Discount received", money(gm.discountReceived, ctx.cur, ctx.hideBal)],
            ["Used", String(gm.usedCount)],
            ["Expiring soon", String(gm.expiringCount)],
            ["Total gift cards", String(gm.totalCount)],
          ] as [string, string][]).map(([label, value]) => (
            <div key={label} className={`${cardCls} p-3.5`}>
              <p className="eyebrow text-[var(--dim)]">{label}</p>
              <p className="font-display mt-1 text-xl font-semibold leading-none text-[var(--text)]">{value}</p>
            </div>
          ))}
        </section>
      )}
      {(tab === "coupon" || tab === "voucher") && (
        <div className="flex flex-wrap gap-2" role="group" aria-label={`Filter ${tab}s by status`}>
          {([["all", "All"], ["active", "Active"], ["used", "Used"], ["expired", "Expired"]] as const).map(([v, label]) => (
            <button key={v} type="button" aria-pressed={couponStatus === v} onClick={() => setCouponStatus(v)}
              className={`${chipCls} min-h-11 border px-4 ${couponStatus === v ? "border-[var(--border-strong)] bg-[var(--accent)]/10 text-[var(--accent)]" : "border-[var(--border)] text-[var(--dim)]"}`}>
              {label} ({ctx.wallet.filter((w) => w.data.kind2 === tab && (v === "all" || couponState(w) === v)).length})
            </button>
          ))}
        </div>
      )}
      {list.length === 0
        ? <Empty icon={tab === "coupon" || tab === "voucher" ? <Ticket size={24} /> : <Gift size={24} />}
            title={tab === "history" ? "Nothing used or expired yet"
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
      <Reveal><section aria-label="Gift card wishlist" className={`${cardCls} panel-pad`}>
        <h2 className="flex items-center gap-2 font-bold text-[var(--text)]"><Heart size={18} className="text-[var(--bad)]" /> Wishlist — brands to buy gift cards for</h2>
        <div className="mt-2 divide-y divide-[var(--border)]">
          {ctx.wishlist.map((w) => (
            <Row key={w.id} title={w.data.brand} sub={w.data.note} leading={<BrandBadge name={String(w.data.brand)} kind="merchant" brands={ctx.brands} showName={false} />}
              right={<button type="button" aria-label={`Remove ${w.data.brand} from wishlist`} className="p-2 text-[var(--dim)]" onClick={() => ctx.remove(w)}><Trash2 size={16} /></button>} />
          ))}
          {ctx.wishlist.length === 0 && <p className="py-3 text-sm text-[var(--dim)]">No wishlist brands yet.</p>}
        </div>
        <form className="mt-3 flex gap-2" onSubmit={(e) => {
          e.preventDefault();
          if (!wishBrand.trim()) return;
          ctx.save("wishlist", uid("wish"), { brand: wishBrand.trim(), note: "" });
          setWishBrand(""); ctx.toast("Added to wishlist");
        }}>
          <input aria-label="Wishlist brand" className={inputCls} placeholder="Brand name, e.g. Decathlon" value={wishBrand} onChange={(e) => setWishBrand(e.target.value)} />
          <button type="submit" className={btnPrimary}>Add</button>
        </form>
      </section></Reveal>
    </div>
  );
}

/* --------------------------------------------------------------- analytics */

/** My Savings Journey: realised savings only; potential kept separate. */
