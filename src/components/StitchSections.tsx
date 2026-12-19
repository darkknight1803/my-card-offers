// Stitch redesign sections (2026-12-19): Card Comparison, Savings
// Milestones, Subscriptions & Expiring Value, Lounge/Insurance verified
// benefits, Spend Controls (local preferences) and honest coming-soon
// cards. Every figure comes from the user's records or the verified
// catalogue — see src/lib/stitchSections.ts. No invented financial data.
import { useState } from "react";
import {
  Armchair, CalendarClock, Coins, Gauge, GitCompareArrows, ShieldCheck, Trophy,
} from "lucide-react";
import type { CatalogueOffer } from "../data/catalogue";
import { money, fmtDate } from "../lib/format";
import {
  COMING_SOON, benefitOffers, cardComparison, expiringValue, milestoneTracker,
  normaliseSpendControls, spendControlStatus,
} from "../lib/stitchSections";
import { btnGhost, btnPrimary, cardCls, inputCls, labelCls } from "./ui";

type Rec = { id: string; kind: string; data: Record<string, any> };

export interface StitchSectionsProps {
  cards: Rec[];
  wallet: Rec[];
  savedOffers: Rec[];
  savings: Rec[];
  catalogue: CatalogueOffer[];
  matchedCounts: Record<string, number>;
  spendControls: unknown;
  onSaveSpendControls: (next: { monthlyBudget: number | null; perCardCaps: Record<string, number> }) => void;
  cur: string;
  hideBal: boolean;
  today: string;
  t: (k: string) => string;
}

const Section = ({ icon, title, sub, children }: {
  icon: React.ReactNode; title: string; sub: string; children: React.ReactNode;
}) => (
  <section className={`${cardCls} p-4 min-[480px]:p-5`} aria-label={title}>
    <h2 className="section-title font-['Plus_Jakarta_Sans',Inter,system-ui,sans-serif] font-bold tracking-tight text-[var(--text)] flex items-center gap-2">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[14px] bg-[linear-gradient(135deg,#4338CA,#7C3AED)] text-white" aria-hidden>{icon}</span>{title}
    </h2>
    <p className="mt-1 text-sm text-[var(--dim)]">{sub}</p>
    <div className="mt-4">{children}</div>
  </section>
);

export default function StitchSections(p: StitchSectionsProps) {
  const uniqueCards = [...new Map(p.cards.map((c) => [c.id, c] as const)).values()];
  const rows = [...new Map(cardComparison(uniqueCards, p.matchedCounts)
    .map((r) => [r.id, r] as const)).values()];
  const miles = milestoneTracker(p.savings.map((s) => ({ amount: s.data.amount })));
  const expiring = [...new Map(expiringValue([...p.wallet, ...p.savedOffers], p.today)
    .map((i) => [`${i.kind}-${i.id}-${i.expiry}`, i] as const)).values()];
  const lounge = [...new Map(benefitOffers(p.catalogue, "lounge", p.today)
    .map((o) => [o.id, o] as const)).values()];
  const loungeIds = new Set(lounge.map((o) => o.id));
  const insurance = [...new Map(benefitOffers(p.catalogue, "insurance", p.today)
    .filter((o) => !loungeIds.has(o.id)).map((o) => [o.id, o] as const)).values()];
  const controls = normaliseSpendControls(p.spendControls);
  const [budgetRaw, setBudgetRaw] = useState(
    controls.monthlyBudget === null ? "" : String(controls.monthlyBudget));
  const [capRaw, setCapRaw] = useState<Record<string, string>>({});
  const [error, setError] = useState("");

  const saveControls = () => {
    const budget = budgetRaw.trim() === "" ? null : Number(budgetRaw);
    if (budget !== null && (!Number.isFinite(budget) || budget < 0)) {
      setError("Monthly budget can't be negative."); return;
    }
    const caps: Record<string, number> = {};
    for (const c of uniqueCards) {
      const raw = capRaw[c.id] ?? (controls.perCardCaps[c.id] ? String(controls.perCardCaps[c.id]) : "");
      if (raw.trim() === "") continue;
      const n = Number(raw);
      if (!Number.isFinite(n) || n < 0) { setError("Card caps can't be negative."); return; }
      if (n > 0) caps[c.id] = n;
    }
    setError("");
    p.onSaveSpendControls({ monthlyBudget: budget && budget > 0 ? budget : null, perCardCaps: caps });
  };

  const benefitList = (offers: CatalogueOffer[], empty: string) => offers.length === 0
    ? <p className="text-sm text-[var(--dim)]">{empty}</p>
    : (
      <ul className="space-y-3">
        {offers.map((o) => (
          <li key={o.id} className="flex flex-col items-stretch gap-2 rounded-[20px] border border-[var(--border)] bg-[var(--surface2)] px-4 py-3 min-[560px]:flex-row min-[560px]:items-center min-[560px]:justify-between">
            <div className="min-w-0">
              <p className="font-semibold text-[var(--text)]">{o.merchant} — {o.title}</p>
              <p className="text-sm text-[var(--dim)]">
                {o.eligibleCards}{o.validTill ? ` · till ${fmtDate(o.validTill)}` : ""}
              </p>
            </div>
            <a className={`${btnGhost} min-h-11 shrink-0 self-start min-[560px]:self-center`} href={o.sourceUrl}
              target="_blank" rel="noreferrer">Official source</a>
          </li>
        ))}
      </ul>
    );

  return (
    <div className="min-w-0 space-y-6 rounded-[28px] bg-[var(--bg)] p-3 font-[Inter,system-ui,sans-serif] text-[var(--text)] min-[480px]:p-5">
      <Section icon={<GitCompareArrows size={18} />} title={p.t("cardComparison")}
        sub="Your own cards side by side. Fees, limits and point values appear only where you entered them — blank means not verified, never guessed.">
        {rows.length === 0
          ? <p className="text-sm text-[var(--dim)]">Add a card first — comparison uses only your saved cards.</p>
          : (<>
            <p className="mb-2 text-xs text-[var(--dim)]">Scroll sideways to see all columns →</p>
            <div className="insights-table-wrap max-w-full overflow-x-auto rounded-[20px] border border-[var(--border)]"
              role="region" aria-label="Card comparison table — scroll sideways for all columns" tabIndex={0}>
              <table className="table-pro w-full min-w-[560px]">
                <thead><tr>
                  <th>Card</th><th className="num">Verified offers</th>
                  <th className="num">Reward points</th><th className="num">Annual fee</th>
                  <th className="num">Credit limit</th>
                </tr></thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.id}>
                      <td>
                        <span className="font-semibold">{r.bank} {r.name}</span>
                        <span className="block text-xs text-[var(--dim)]">
                          {[r.type, r.network].filter(Boolean).join(" · ")}
                          {r.baseRewardPercent !== null ? ` · ${r.baseRewardPercent}% base rewards (entered)` : ""}
                        </span>
                      </td>
                      <td className="num"><span className="inline-flex min-h-8 min-w-8 items-center justify-center rounded-full bg-[#4338CA] px-2.5 py-1 font-bold text-white">{r.matchedVerifiedOffers}</span></td>
                      <td className="num">{r.rewardPoints.toLocaleString("en-IN")}
                        {r.pointsValue !== null && (
                          <span className="block text-xs text-[var(--dim)]">≈ {money(r.pointsValue, p.cur, p.hideBal)} at your rate</span>)}
                      </td>
                      <td className="num">{r.annualFee === null ? p.t("notVerified") : money(r.annualFee, p.cur, p.hideBal)}</td>
                      <td className="num">{r.creditLimit === null ? "—"
                        : `${money(r.creditUsed ?? 0, p.cur, p.hideBal)} / ${money(r.creditLimit, p.cur, p.hideBal)}`}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>)}
      </Section>

      <Section icon={<Trophy size={18} />} title={p.t("savingsMilestones")}
        sub="From savings you actually logged and confirmed — potential savings are never counted here.">
        <p className="text-2xl font-bold text-[var(--text)]">
          {money(miles.realised, p.cur, p.hideBal)}
          <span className="ml-2 text-sm font-medium text-[var(--dim)]">
            realised across {miles.recordCount} {miles.recordCount === 1 ? "entry" : "entries"}
          </span>
        </p>
        <div className="mt-3 h-3 overflow-hidden rounded-full bg-[var(--surface-3)] [&>span]:block [&>span]:h-full [&>span]:rounded-full [&>span]:bg-[linear-gradient(90deg,#00B894,#4338CA,#7C3AED)]" role="progressbar" aria-valuemin={0} aria-valuemax={100}
          aria-valuenow={Math.round(miles.progress * 100)}
          aria-label={miles.next ? (p.hideBal ? "Progress to next savings milestone, amounts hidden" : `Progress to ${money(miles.next, p.cur)} milestone`) : "All milestones reached"}>
          <span style={{ width: `${Math.round(miles.progress * 100)}%` }} />
        </div>
        <p className="mt-2 text-sm text-[var(--dim)]">
          {miles.next === null
            ? "Every milestone reached. Incredible saving."
            : `${money(miles.remaining ?? 0, p.cur, p.hideBal)} to your ${money(miles.next, p.cur, p.hideBal)} milestone.`}
        </p>
        {miles.reached.length > 0 && (
          <p className="mt-3 flex flex-wrap gap-2">
            {[...new Set(miles.reached)].map((m) => (
              <span key={m} className="inline-flex min-h-8 items-center rounded-full bg-[var(--good)]/15 px-3 py-1 text-sm font-bold text-[var(--good)] ring-1 ring-inset ring-[var(--good)]/40">{money(m, p.cur, p.hideBal)} reached</span>
            ))}
          </p>
        )}
      </Section>

      <Section icon={<CalendarClock size={18} />} title={p.t("subscriptionsExpiring")}
        sub="Gift cards, coupons and saved offers you hold, soonest expiry first. We have no bank feed, so nothing here is presented as a recurring charge.">
        {expiring.length === 0
          ? <p className="text-sm text-[var(--dim)]">Nothing with an expiry date in your wallet right now.</p>
          : (
            <ul className="space-y-3">
              {expiring.slice(0, 12).map((i) => (
                <li key={`${i.kind}-${i.id}`} className="flex flex-col items-stretch gap-2 rounded-[20px] border border-[var(--border)] bg-[var(--surface2)] px-4 py-3 min-[560px]:flex-row min-[560px]:items-center min-[560px]:justify-between">
                  <div className="min-w-0">
                    <p className="font-semibold text-[var(--text)]">{i.label}</p>
                    <p className="text-sm text-[var(--dim)]">
                      Expires {fmtDate(i.expiry)}
                      {i.balance !== null ? ` · ${money(i.balance, p.cur, p.hideBal)} left` : ""}
                    </p>
                  </div>
                  <span className={`inline-flex min-h-8 shrink-0 items-center self-start rounded-full px-3 py-1 text-sm font-bold min-[560px]:self-center ${i.daysLeft <= 7 ? "bg-[#FFB020]/20 text-[var(--warn)] ring-1 ring-inset ring-[#FFB020]/60" : "bg-[var(--surface)] text-[var(--accent)] ring-1 ring-inset ring-[var(--border-strong)]"}`}>
                    {i.daysLeft === 0 ? "Today" : i.daysLeft === 1 ? "1 day left" : `${i.daysLeft} days left`}
                  </span>
                </li>
              ))}
            </ul>
          )}
      </Section>

      <div className="grid gap-6 lg:grid-cols-2">
        <Section icon={<Armchair size={18} />} title={p.t("loungeBenefits")}
          sub="Verified catalogue offers that mention lounge access in their title or merchant — official source linked.">
          {benefitList(lounge, "No verified lounge offers in the catalogue yet. When a bank publishes one, it will appear here with its source.")}
        </Section>
        <Section icon={<ShieldCheck size={18} />} title={p.t("insuranceBenefits")}
          sub="Verified catalogue offers for insurance itself — terms that merely exclude insurance never appear here.">
          {benefitList(insurance, "No verified insurance offers in the catalogue yet. Your card's own insurance cover, if any, is in your bank's terms — we don't invent it.")}
        </Section>
      </div>

      <Section icon={<Gauge size={18} />} title={p.t("spendControls")}
        sub="Personal caps you set for yourself, stored on this device/account. They don't block bank transactions — usage shows only from amounts you entered on each card.">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className={labelCls} htmlFor="stitch-budget">Monthly budget (₹, optional)</label>
            <input id="stitch-budget" className={inputCls} type="number" min={0}
              value={budgetRaw} onChange={(e) => setBudgetRaw(e.target.value)}
              placeholder="e.g. 50000" />
          </div>
          {uniqueCards.map((c) => {
            const cap = controls.perCardCaps[c.id];
            const status = cap ? spendControlStatus(c, cap) : null;
            return (
              <div key={c.id}>
                <label className={labelCls} htmlFor={`stitch-cap-${c.id}`}>
                  {String(c.data.bank ?? "")} {String(c.data.nickname || c.data.name || "Card")} cap (₹)
                </label>
                <input id={`stitch-cap-${c.id}`} className={inputCls} type="number" min={0}
                  value={capRaw[c.id] ?? (cap ? String(cap) : "")}
                  onChange={(e) => setCapRaw((r) => ({ ...r, [c.id]: e.target.value }))}
                  placeholder="No cap" />
                {status && (
                  <p className="field-help">
                    {status.used === null
                      ? "Usage unknown — add credit used on the card to track against this cap."
                      : `${money(status.used, p.cur, p.hideBal)} entered as used of ${money(status.cap, p.cur, p.hideBal)} cap${status.overCap ? " — over your cap" : ""}.`}
                  </p>
                )}
              </div>
            );
          })}
        </div>
        {error && <p className="field-error" role="alert">{error}</p>}
        <button type="button" className={`${btnPrimary} mt-4`} onClick={saveControls}>
          Save spend controls
        </button>
      </Section>

      <Section icon={<Coins size={18} />} title={p.t("rewardsRedemption")}
        sub="Point balances you entered, valued only where you gave a per-point rate from your bank.">
        {rows.every((r) => r.rewardPoints === 0)
          ? <p className="text-sm text-[var(--dim)]">No reward points entered yet — add them on a card to track redemption value.</p>
          : (
            <ul className="space-y-3">
              {rows.filter((r) => r.rewardPoints > 0).map((r) => (
                <li key={r.id} className="flex flex-col items-stretch gap-2 rounded-[20px] border border-[var(--border)] bg-[var(--surface2)] px-4 py-3 min-[560px]:flex-row min-[560px]:items-center min-[560px]:justify-between">
                  <span className="font-semibold text-[var(--text)]">{r.bank} {r.name}</span>
                  <span className="text-sm text-[var(--dim)]">
                    {r.rewardPoints.toLocaleString("en-IN")} points
                    {r.pointsValue !== null
                      ? ` ≈ ${money(r.pointsValue, p.cur, p.hideBal)}`
                      : " · add ₹/point on the card to value these"}
                  </span>
                </li>
              ))}
            </ul>
          )}
      </Section>

      <section className={`${cardCls} p-4 min-[480px]:p-5`} aria-label="Coming soon">
        <h2 className="section-title font-['Plus_Jakarta_Sans',Inter,system-ui,sans-serif] font-bold tracking-tight text-[var(--text)]">Coming soon — honestly</h2>
        <p className="mt-1 text-sm text-[var(--dim)]">
          Designed in Stitch, not faked in the app. These need real integrations first.
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          {[...new Map(COMING_SOON.map((c) => [c.id, c] as const)).values()].map((c) => (
            <div key={c.id} className="rounded-[20px] border border-dashed border-[var(--border-strong)] bg-[var(--surface2)] p-4">
              <p className="font-semibold text-[var(--text)]">{c.title}
                <span className="ml-2 inline-flex min-h-7 items-center rounded-full bg-[var(--surface)] px-2.5 py-0.5 text-xs font-bold text-[var(--accent)] ring-1 ring-inset ring-[var(--border-strong)]">Coming soon</span></p>
              <p className="mt-1 text-sm text-[var(--dim)]">{c.reason}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
