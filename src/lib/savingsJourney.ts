// My Savings Journey (Phase 3) — pure aggregation of REALISED savings
// records only. Theoretical/potential savings are passed in separately by
// the caller and are NEVER added to realised totals. Cashback history and
// rewards-redeemed are recognised only from explicit fields the app/user
// recorded (method/note/type) — never inferred from amounts.

export interface SavingLike {
  date?: string;
  amount?: number;
  merchant?: string;
  category?: string;
  cardId?: string;
  cardName?: string;
  method?: string;
  /** Portion of this saving that was cashback (Smartest Payment confirm). */
  cashbackPortion?: number;
  note?: string;
  type?: string;
  walletId?: string;
  offerId?: string;
}

export interface JourneyBucket { label: string; saved: number }
export interface JourneyGroup { name: string; saved: number; count: number }

export interface SavingsJourney {
  /** Sum of every realised saving record (all time). */
  realisedTotal: number;
  recordCount: number;
  today: number;
  thisWeek: number;
  thisMonth: number;
  thisYear: number;
  /** Last 14 days, oldest first. */
  daily: JourneyBucket[];
  /** Last 8 ISO weeks (Mon-start), oldest first. */
  weekly: JourneyBucket[];
  /** Last 12 months, oldest first. */
  monthly: JourneyBucket[];
  /** Calendar years present in the data, oldest first. */
  annual: JourneyBucket[];
  byCard: JourneyGroup[];
  byMerchant: JourneyGroup[];
  byCategory: JourneyGroup[];
  /** Records explicitly recorded as cashback (method/note/type). */
  cashbackTotal: number;
  cashbackHistory: { date: string; merchant: string; amount: number }[];
  /** Records explicitly recorded as points/rewards redemption. */
  rewardsRedeemedTotal: number;
  rewardsRedeemedCount: number;
  /** Months (yyyy-mm) with at least one realised saving. */
  activeMonths: number;
  /** Theoretical potential supplied by caller — kept strictly separate. */
  potential: number;
}

const num = (v: any) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const isoDay = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

function isCashback(s: SavingLike): boolean {
  if (num(s.cashbackPortion) > 0) return true;
  const hay = `${s.method ?? ""} ${s.type ?? ""} ${s.note ?? ""}`.toLowerCase();
  return hay.includes("cashback");
}
/** Cashback amount for a record: explicit portion, else whole amount. */
function cashbackAmount(s: SavingLike): number {
  const portion = num(s.cashbackPortion);
  return portion > 0 ? Math.min(portion, num(s.amount)) : num(s.amount);
}
function isRewardsRedeemed(s: SavingLike): boolean {
  const hay = `${s.method ?? ""} ${s.type ?? ""} ${s.note ?? ""}`.toLowerCase();
  return /points?\s*(redeem|redemption)|redeem(ed)?\s*(points|rewards)|rewards?\s*redeem/.test(hay);
}

function groupBy(
  rows: { key: string; amount: number }[],
): JourneyGroup[] {
  const map = new Map<string, JourneyGroup>();
  for (const r of rows) {
    if (!r.key) continue;
    const g = map.get(r.key) ?? { name: r.key, saved: 0, count: 0 };
    g.saved += r.amount; g.count += 1;
    map.set(r.key, g);
  }
  return [...map.values()]
    .map((g) => ({ ...g, saved: Math.round(g.saved) }))
    .sort((a, b) => b.saved - a.saved);
}

export function savingsJourney(
  savings: SavingLike[],
  opts: { today?: string; potential?: number; cardNameOf?: (id: string) => string } = {},
): SavingsJourney {
  const todayISO = opts.today ?? isoDay(new Date());
  const today = new Date(`${todayISO}T00:00:00`);
  const rows = (savings ?? [])
    .filter((s) => s && s.date && /^\d{4}-\d{2}-\d{2}/.test(String(s.date)) && num(s.amount) !== 0)
    .map((s) => ({ ...s, date: String(s.date).slice(0, 10), amount: num(s.amount) }));

  const realisedTotal = Math.round(rows.reduce((sum, s) => sum + s.amount, 0));
  const inWindow = (from: string, to = todayISO) =>
    Math.round(rows.filter((s) => s.date >= from && s.date <= to).reduce((sum, s) => sum + s.amount, 0));

  // Daily: last 14 days.
  const daily: JourneyBucket[] = [];
  for (let i = 13; i >= 0; i--) {
    const d = new Date(today); d.setDate(d.getDate() - i);
    const key = isoDay(d);
    daily.push({
      label: d.toLocaleDateString("en-IN", { day: "numeric", month: "short" }),
      saved: Math.round(rows.filter((s) => s.date === key).reduce((sum, s) => sum + s.amount, 0)),
    });
  }

  // Weekly: last 8 Monday-start weeks.
  const mondayOf = (d: Date) => {
    const m = new Date(d);
    const shift = (m.getDay() + 6) % 7;
    m.setDate(m.getDate() - shift);
    return m;
  };
  const thisMonday = mondayOf(today);
  const weekly: JourneyBucket[] = [];
  for (let i = 7; i >= 0; i--) {
    const start = new Date(thisMonday); start.setDate(start.getDate() - i * 7);
    const end = new Date(start); end.setDate(end.getDate() + 6);
    weekly.push({
      label: start.toLocaleDateString("en-IN", { day: "numeric", month: "short" }),
      saved: inWindow(isoDay(start), isoDay(end)),
    });
  }

  // Monthly: last 12 months.
  const monthly: JourneyBucket[] = [];
  for (let i = 11; i >= 0; i--) {
    const d = new Date(today.getFullYear(), today.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    monthly.push({
      label: d.toLocaleDateString("en-IN", { month: "short" }),
      saved: Math.round(rows.filter((s) => s.date.startsWith(key)).reduce((sum, s) => sum + s.amount, 0)),
    });
  }

  // Annual: years present in data.
  const years = [...new Set(rows.map((s) => s.date.slice(0, 4)))].sort();
  const annual = years.map((y) => ({
    label: y,
    saved: Math.round(rows.filter((s) => s.date.startsWith(y)).reduce((sum, s) => sum + s.amount, 0)),
  }));

  const cashbackRows = rows.filter(isCashback);
  const rewardsRows = rows.filter(isRewardsRedeemed);

  return {
    realisedTotal,
    recordCount: rows.length,
    today: inWindow(todayISO),
    thisWeek: inWindow(isoDay(thisMonday)),
    thisMonth: inWindow(`${todayISO.slice(0, 7)}-01`),
    thisYear: inWindow(`${todayISO.slice(0, 4)}-01-01`),
    daily, weekly, monthly, annual,
    byCard: groupBy(rows.map((s) => ({
      key: s.cardName ?? (s.cardId ? (opts.cardNameOf?.(s.cardId) ?? "") : ""),
      amount: s.amount,
    }))),
    byMerchant: groupBy(rows.map((s) => ({ key: String(s.merchant ?? "").trim(), amount: s.amount }))),
    byCategory: groupBy(rows.map((s) => ({ key: String(s.category ?? "").trim(), amount: s.amount }))),
    cashbackTotal: Math.round(cashbackRows.reduce((sum, s) => sum + cashbackAmount(s), 0)),
    cashbackHistory: cashbackRows
      .map((s) => ({ date: s.date, merchant: String(s.merchant ?? ""), amount: Math.round(cashbackAmount(s)) }))
      .sort((a, b) => b.date.localeCompare(a.date)),
    rewardsRedeemedTotal: Math.round(rewardsRows.reduce((sum, s) => sum + s.amount, 0)),
    rewardsRedeemedCount: rewardsRows.length,
    activeMonths: new Set(rows.map((s) => s.date.slice(0, 7))).size,
    potential: Math.max(0, Math.round(num(opts.potential))),
  };
}
