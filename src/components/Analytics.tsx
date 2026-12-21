// Route-level chunk (lazy-loaded from App).
import { BankLogo, BrandBadge } from "./Brand";
import { CountUp, Empty, Row, btnPrimary, cardCls, labelCls, spotlightMove } from "./ui";
const STITCH_CAT_COLORS = ["#111111", "#2B2B2B", "#4A4A46", "#6B7280", "#8A8A84", "#A8A49A", "#C9C6BC"];
import { fmtDate } from "../lib/format";
import { daysLeft, pointsValue } from "../lib/logic";
import { savingsJourney } from "../lib/savingsJourney";
import { Gift, TrendingUp } from "lucide-react";
import { Suspense, useMemo, useState } from "react";
import { ChartFallback, MonthlyLine, CategoryPie, MerchantBar, type AppCtx } from "../App";
import { cardPoints, matchedCatalogueOffers, money } from "../lib/cardHelpers";
import type { D, Rec } from "../lib/types";

export function SavingsJourneySection({ ctx }: { ctx: AppCtx }) {
  const [period, setPeriod] = useState<"daily" | "weekly" | "monthly" | "annual">("monthly");
  // Potential = largest single matched offer cap (offers don't stack, so
  // summing every cap inflated this figure — human QA 2026-12-19).
  const potential = matchedCatalogueOffers(ctx.allCatalogue, ctx.cards)
    .reduce((max, o) => Math.max(max, Number(o.maxBenefit ?? 0)), 0);
  const journey = useMemo(() => savingsJourney(
    ctx.savings.map((x) => ({ ...x.data })),
    { potential, cardNameOf: (id) => ctx.cardName(id) },
  ), [ctx.savings, potential, ctx]);
  const buckets = journey[period];
  const max = Math.max(1, ...buckets.map((b) => b.saved));
  return (
    <section aria-label={ctx.t("savingsJourney")} className={`savings-journey spotlight ${cardCls} p-4 min-[480px]:p-5`} onPointerMove={spotlightMove}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 text-lg font-bold text-[var(--text)]">
            <TrendingUp size={20} className="text-[var(--accent)]" /> {ctx.t("savingsJourney")}
          </h3>
          <p className="mt-1 text-sm text-[var(--dim)]">
            {ctx.t("realisedSavings")} from {journey.recordCount} logged saving{journey.recordCount === 1 ? "" : "s"}
            {journey.activeMonths > 0 ? ` across ${journey.activeMonths} active month${journey.activeMonths === 1 ? "" : "s"}` : ""}.
          </p>
        </div>
        <div className="savings-journey-total text-center sm:text-right">
          <p className="text-[32px] font-bold leading-none tabular-nums text-[var(--good)]">
            <CountUp value={journey.realisedTotal} format={(n) => money(n, ctx.cur, ctx.hideBal)} />
          </p>
          <p className="mt-1 text-xs text-[var(--dim)]">{ctx.t("realisedSavings")} · all time</p>
        </div>
      </div>
      <div className="mt-4 grid grid-cols-1 gap-2 min-[400px]:grid-cols-2 sm:grid-cols-4">
        {([
          ["Today", journey.today], ["This week", journey.thisWeek],
          ["This month", journey.thisMonth], ["This year", journey.thisYear],
        ] as [string, number][]).map(([label, v]) => (
          <div key={label} className="rounded-[24px] bg-[var(--surface2)] px-3.5 py-3">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--dim)]">{label}</p>
            <p className="mt-0.5 font-bold tabular-nums text-[var(--text)]">{money(v, ctx.cur, ctx.hideBal)}</p>
          </div>
        ))}
      </div>
      <div className="mt-4 flex flex-wrap gap-2" role="tablist" aria-label={`${ctx.t("savingsJourney")} period`}>
        {([["daily", "Daily"], ["weekly", "Weekly"], ["monthly", "Monthly"], ["annual", "Annual"]] as const).map(([key, label]) => (
          <button key={key} type="button" role="tab" aria-selected={period === key}
            onClick={() => setPeriod(key)}
            className={`inline-flex min-h-11 items-center rounded-full border px-4 text-xs font-semibold ${period === key ? "border-transparent bg-[linear-gradient(135deg,#111111,#2B2B2B)] text-white shadow-[0_8px_20px_-10px_rgba(0,0,0,0.8)] ring-2 ring-inset ring-white/40" : "border-[var(--border)] bg-[var(--surface)] text-[var(--dim)] hover:text-[var(--text)]"}`}>
            {label}
          </button>
        ))}
      </div>
      {journey.recordCount === 0 ? (
        <div className="savings-journey-empty">
        <Empty icon={<TrendingUp size={24} />} title="Your journey starts with one saving"
          sub="Log an offer use or confirm a payment in the finder — realised savings will grow here. Estimates are never counted."
          action={<button type="button" className={btnPrimary} onClick={() => ctx.goView("finder")}>{ctx.t("findBestDeal")}</button>} />
        </div>
      ) : (
        <>
          <div className="mt-4 flex h-36 items-end gap-1.5" role="img"
            aria-label={ctx.hideBal ? `${period} realised savings, amounts hidden` : `${period} realised savings, total ${money(buckets.reduce((a, b) => a + b.saved, 0), ctx.cur)}`}>
            {buckets.map((b, i) => (
              <div key={`${b.label}-${i}`} className="flex min-w-0 flex-1 flex-col items-center gap-1.5">
                <span className="text-[11px] font-semibold tabular-nums text-[var(--dim)]">
                  {b.saved > 0 ? money(b.saved, ctx.cur, ctx.hideBal) : ""}
                </span>
                <div className={`journey-bar w-full ${b.saved > 0 ? "" : "journey-bar-empty"}`}
                  style={{ height: 96, transform: `scaleY(${ctx.hideBal ? (b.saved > 0 ? 0.5 : 0.03) : Math.max(0.03, b.saved / max)})`, transitionDelay: `${i * 35}ms` }} />
                <span className="w-full break-words [overflow-wrap:anywhere] text-center text-[11px] text-[var(--dim)]">{b.label}</span>
              </div>
            ))}
          </div>
          <div className="mt-5 grid gap-4 md:grid-cols-3">
            {([
              ["By card · all time", journey.byCard], ["By merchant · all time", journey.byMerchant], ["By category · all time", journey.byCategory],
            ] as [string, { name: string; saved: number; count: number }[]][]).map(([label, rows]) => (
              <div key={label}>
                <p className={labelCls}>{label}</p>
                {rows.length === 0
                  ? <p className="text-sm text-[var(--dim)]">Nothing recorded yet.</p>
                  : rows.slice(0, 4).map((r) => (
                    <Row key={r.name} title={r.name} sub={`${r.count} saving${r.count === 1 ? "" : "s"}`}
                      leading={<BrandBadge name={r.name} brands={ctx.brands} showName={false} />}
                      right={<span className="font-bold text-[var(--good)]">{money(r.saved, ctx.cur, ctx.hideBal)}</span>} />
                  ))}
              </div>
            ))}
          </div>
          <div className="mt-4 grid gap-4 border-t border-[var(--border)] pt-4 md:grid-cols-2">
            <div>
              <p className={labelCls}>Cashback history · all time · {money(journey.cashbackTotal, ctx.cur, ctx.hideBal)}</p>
              {journey.cashbackHistory.length === 0
                ? <p className="text-sm text-[var(--dim)]">No cashback recorded in your savings history yet.</p>
                : journey.cashbackHistory.slice(0, 4).map((h, i) => (
                  <Row key={i} title={h.merchant || "Cashback"} sub={fmtDate(h.date)} leading={h.merchant ? <BrandBadge name={h.merchant} kind="merchant" brands={ctx.brands} showName={false} /> : undefined}
                    right={<span className="font-bold text-[var(--good)]">+{money(h.amount, ctx.cur, ctx.hideBal)}</span>} />
                ))}
            </div>
            <div>
              <p className={labelCls}>Rewards redeemed</p>
              {journey.rewardsRedeemedCount === 0
                ? <p className="text-sm text-[var(--dim)]">No points redemption recorded yet — when you log one, it will show here.</p>
                : <p className="text-sm text-[var(--text)]">
                    {money(journey.rewardsRedeemedTotal, ctx.cur, ctx.hideBal)} across {journey.rewardsRedeemedCount} redemption{journey.rewardsRedeemedCount === 1 ? "" : "s"}.
                  </p>}
            </div>
          </div>
        </>
      )}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-[24px] border border-dashed border-[var(--border-strong)]/45 px-4 py-3">
        <span className="text-sm text-[var(--dim)]">
          {ctx.t("potentialSavings")} — largest single cap among live verified offers matching your cards (offers don't stack).
          Theoretical only; never added to realised savings.
        </span>
        <span className="font-bold tabular-nums text-[var(--accent)]">{money(journey.potential, ctx.cur, ctx.hideBal)}</span>
      </div>
    </section>
  );
}

export function Analytics({ ctx }: { ctx: AppCtx }) {
  const [range, setRange] = useState(365);
  const since = Date.now() - range * 86400000;
  const inRange = ctx.savings.filter((s) => new Date(`${s.data.date}T00:00:00`).getTime() >= since);
  const now = new Date();
  const thisMonth = ctx.savings.filter((s) => { const d = new Date(`${s.data.date}T00:00:00`); return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear(); })
    .reduce((a, s) => a + Number(s.data.amount ?? 0), 0);
  const thisYear = ctx.savings.filter((s) => new Date(`${s.data.date}T00:00:00`).getFullYear() === now.getFullYear())
    .reduce((a, s) => a + Number(s.data.amount ?? 0), 0);
  const unused = ctx.wallet
    .filter((w) => w.data.kind2 === "gift" && (w.data.status === "active" || w.data.status === "partial") && (!w.data.expiry || daysLeft(w.data.expiry) >= 0))
    .reduce((a, w) => a + Number(w.data.balance ?? 0), 0);
  const lostWallet = ctx.wallet
    .filter((w) => w.data.status !== "used" && w.data.expiry && daysLeft(w.data.expiry) < 0)
    .reduce((a, w) => a + Number(w.data.balance ?? 0), 0);
  const group = (key: (s: Rec) => string) => {
    const map = new Map<string, number>();
    for (const s of inRange) { const k = key(s); if (k) map.set(k, (map.get(k) ?? 0) + Number(s.data.amount ?? 0)); }
    return [...map.entries()].map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value);
  };
  const byCard = group((s) => (s.data.cardId ? ctx.cardName(s.data.cardId) : ""));
  const byCategory = group((s) => s.data.category);
  const byMerchant = group((s) => s.data.merchant).slice(0, 6);
  const rewardRows = [...new Map(ctx.cards
    .map((c) => ({ id: c.id, name: `${c.data.bank} ${c.data.name}`, points: cardPoints(c.data),
      value: Number(c.data.rewardRate) > 0 ? pointsValue(cardPoints(c.data), Number(c.data.rewardRate)) : null }))
    .filter((r) => r.points > 0)
    .map((r) => [r.id, r] as const)).values()]
    .sort((a, b) => b.points - a.points);
  const totalPoints = rewardRows.reduce((a, r) => a + r.points, 0);
  const history = [...inRange]
    .sort((a, b) => String(b.data.date).localeCompare(String(a.data.date)))
    .slice(0, 8);
  const byMethod = group((s) => s.data.method
    ?? (s.data.walletId ? "Gift card / coupon" : s.data.offerId ? "Card offer" : s.data.cardId ? "Card" : "Other"));
  const monthly = useMemo(() => {
    const map = new Map<string, { label: string; saved: number }>();
    for (let i = 5; i >= 0; i--) {
      const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - i);
      map.set(`${d.getFullYear()}-${d.getMonth()}`, { label: d.toLocaleDateString("en-IN", { month: "short" }), saved: 0 });
    }
    for (const s of inRange) {
      const d = new Date(`${s.data.date}T00:00:00`);
      const entry = map.get(`${d.getFullYear()}-${d.getMonth()}`);
      if (entry) entry.saved += Number(s.data.amount ?? 0);
    }
    return [...map.values()].map((e) => ({ month: e.label, saved: e.saved }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [range, ctx.savings]);

  return (
    <div className="min-w-0 space-y-5 rounded-[28px] bg-[var(--bg)] p-3 font-[Manrope,system-ui,sans-serif] text-[var(--text)] min-[480px]:p-5">
      <SavingsJourneySection ctx={ctx} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="section-title font-['Fraunces',Manrope,system-ui,sans-serif] font-bold tracking-tight text-[var(--text)]">Savings tracker</h2>
        <div className="flex flex-wrap gap-1 rounded-[24px] border border-[var(--border)] bg-[var(--surface)] p-1 min-[560px]:rounded-full" role="group" aria-label="Savings tracker date range">
          {([[30, "30d"], [90, "90d"], [365, "1y"], [36500, "All"]] as const).map(([days, label]) => (
            <button key={label} type="button" aria-pressed={range === days} onClick={() => setRange(days)}
              className={`min-h-11 flex-1 basis-[calc(25%-0.25rem)] rounded-full px-3 py-2.5 text-sm font-bold ${range === days ? "bg-[linear-gradient(135deg,#111111,#2B2B2B)] text-white shadow ring-2 ring-inset ring-white/40" : "text-[var(--dim)] hover:bg-[var(--surface2)] hover:text-[var(--text)]"}`}>{label}</button>
          ))}
        </div>
      </div>
      <div className="grid grid-cols-1 gap-3 min-[400px]:grid-cols-2 lg:grid-cols-4">
        {[
          ["Saved this month", money(thisMonth, ctx.cur, ctx.hideBal), "var(--good)"],
          ["Saved this year", money(thisYear, ctx.cur, ctx.hideBal), "var(--good)"],
          ["Unused gift balance (spendable)", money(unused, ctx.cur, ctx.hideBal), "var(--warn)"],
          ["Wallet balance lost to expiry", money(lostWallet, ctx.cur, ctx.hideBal), "var(--bad)"],
        ].map(([label, value, color]) => (
          <div key={label} className={`${cardCls} p-4`}>
            <p className="text-xs font-semibold uppercase tracking-wide text-[var(--dim)]">{label}</p>
            <p className="font-['Fraunces',Manrope,system-ui,sans-serif] tracking-tight mt-1 text-[30px] font-semibold" style={{ color }}>{value}</p>
          </div>
        ))}
      </div>
      {lostWallet > 0 && <p className="rounded-[24px] border border-[#B42318]/50 bg-[#B42318]/10 px-4 py-3 text-sm font-medium text-[var(--bad)]">{money(lostWallet, ctx.cur, ctx.hideBal)} of gift-card/coupon/voucher balance expired unused. Expiry reminders are on by default in this app.</p>}
      <div className="grid gap-5 lg:grid-cols-2">
        <section className={`${cardCls} p-4 min-[480px]:p-5`} aria-label="Monthly savings trend">
          <h3 className="mb-3 font-bold text-[var(--text)]">Monthly trend</h3>
          <Suspense fallback={<ChartFallback />}><MonthlyLine data={monthly} cur={ctx.cur} hideBal={ctx.hideBal} /></Suspense>
        </section>
        <section className={`${cardCls} p-4 min-[480px]:p-5`} aria-label="Savings by category in selected range">
          <h3 className="mb-3 font-bold text-[var(--text)]">By category · selected range</h3>
          {byCategory.length === 0 ? <p className="text-sm text-[var(--dim)]">No savings in this range yet.</p> : (
            <div className="flex flex-col items-stretch gap-4 min-[480px]:flex-row min-[480px]:items-center">
              <Suspense fallback={<ChartFallback />}><CategoryPie data={byCategory} cur={ctx.cur} hideBal={ctx.hideBal} colors={STITCH_CAT_COLORS} /></Suspense>
              <ul className="flex-1 space-y-1.5 text-sm">
                {byCategory.map((c, i) => (
                  <li key={c.name} className="flex items-center gap-2">
                    <span className="h-3 w-3 rounded" style={{ background: STITCH_CAT_COLORS[i % STITCH_CAT_COLORS.length] }} />
                    <span className="flex-1 text-[var(--text)]">{c.name}</span>
                    <span className="font-semibold text-[var(--dim)]">{money(c.value, ctx.cur, ctx.hideBal)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
        <section className={`${cardCls} p-4 min-[480px]:p-5`} aria-label="Savings by card in selected range">
          <h3 className="mb-2 font-bold text-[var(--text)]">By card · selected range</h3>
          {byCard.length === 0 && <p className="text-sm text-[var(--dim)]">Nothing yet.</p>}
          {byCard.map((c) => (
            <div key={c.name} className="py-2">
              <Row title={c.name} leading={<BankLogo name={c.name} brands={ctx.brands} size="sm" />} right={<span className="font-bold text-[var(--good)]">{money(c.value, ctx.cur, ctx.hideBal)}</span>} />
              <div className="h-1.5 overflow-hidden rounded-full bg-[var(--surface2)]" aria-hidden>
                <div className="m-progress h-full rounded-full" style={{
                  width: `${ctx.hideBal ? (c.value > 0 ? 50 : 0) : byCard[0] && byCard[0].value > 0 ? Math.round((c.value / byCard[0].value) * 100) : 0}%`,
                  background: "var(--accent)",
                }} />
              </div>
            </div>
          ))}
        </section>
        <section className={`${cardCls} p-4 min-[480px]:p-5`} aria-label="Savings by merchant in selected range">
          <h3 className="mb-3 font-bold text-[var(--text)]">By merchant · selected range</h3>
          {byMerchant.length === 0
            ? <p className="text-sm text-[var(--dim)]">No savings in this range yet.</p>
            : <Suspense fallback={<ChartFallback />}><MerchantBar data={byMerchant} cur={ctx.cur} hideBal={ctx.hideBal} /></Suspense>}
        </section>
        <section className={`${cardCls} p-4 min-[480px]:p-5`} aria-label="Savings by payment method in selected range">
          <h3 className="mb-2 font-bold text-[var(--text)]">By payment method · selected range</h3>
          {byMethod.length === 0 && <p className="text-sm text-[var(--dim)]">Nothing yet.</p>}
          {byMethod.map((c) => <Row key={c.name} title={c.name} right={<span className="font-bold text-[var(--good)]">{money(c.value, ctx.cur, ctx.hideBal)}</span>} />)}
        </section>
        <section className={`${cardCls} p-4 min-[480px]:p-5`} aria-label="Rewards overview">
          <h3 className="mb-1 font-bold text-[var(--text)]">Rewards overview</h3>
          <p className="text-2xl font-bold tabular-nums text-[var(--text)]">
            <CountUp value={totalPoints} format={(n) => `${Math.round(n).toLocaleString("en-IN")} pts`} />
          </p>
          {rewardRows.length === 0
            ? <p className="mt-1 text-sm text-[var(--dim)]">Add reward points on a card to track their value here — rates are never assumed.</p>
            : rewardRows.map((r) => (
              <Row key={r.id} title={r.name} leading={<BankLogo name={r.name} brands={ctx.brands} size="sm" />}
                sub={r.value !== null ? `≈ ${money(r.value, ctx.cur, ctx.hideBal)} at your rate` : "Set a conversion rate to value these"}
                right={<span className="font-bold text-[var(--accent)]">{r.points.toLocaleString("en-IN")} pts</span>} />
            ))}
        </section>
        <section id="transactions" className={`${cardCls} scroll-mt-28 p-4 min-[480px]:p-5`} aria-label="Transactions">
          <h3 className="mb-2 font-bold text-[var(--text)]">Transactions · savings & cashback history</h3>
          {history.length === 0
            ? <p className="text-sm text-[var(--dim)]">No savings logged in this range yet.</p>
            : history.map((h) => (
              <Row key={h.id}
                leading={h.data.merchant ? <BrandBadge name={String(h.data.merchant)} kind="merchant" brands={ctx.brands} showName={false} /> : undefined}
                title={`${h.data.merchant || h.data.category || "Saving"}${h.data.cardId ? ` · ${ctx.cardName(h.data.cardId)}` : ""}`}
                sub={`${fmtDate(h.data.date)}${h.data.note ? ` · ${h.data.note}` : ""}`}
                right={<span className="font-bold text-[var(--good)]">+{money(Number(h.data.amount ?? 0), ctx.cur, ctx.hideBal)}</span>} />
            ))}
        </section>
      </div>
    </div>
  );
}

/* ---------------------------------------------------- reminders / search */
