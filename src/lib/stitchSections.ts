// Stitch redesign (2026-12-19): design tokens from the Google Stitch
// project "My Card Offers" (71 artifacts) plus the pure logic behind the
// new sections those screens suggested. Honesty rule: every number here
// comes from the user's own records or the verified catalogue. Screens
// with no real data source (credit score, forex rates, disputes) are
// labelled coming-soon, never filled with invented financial data.

export const STITCH_TOKENS = {
  surface: "#080909",
  containers: ["#121414", "#191B1B", "#222525", "#2C3030"],
  onSurface: "#F5F3EE",
  onSurfaceVariant: "#999B98",
  outline: "#383B3B",
  outlineVariant: "#252828",
  champagneGold: "#D6B878",
  goldContainer: "#261E11",
  softGold: "#A99460",
  success: "#4ADE80",
  warning: "#FBBF24",
  error: "#BA1A1A",
  fonts: { display: "Radio Canada Big", body: "Alata", mono: "Spline Sans Mono" },
  radius: [6, 10, 12, 16, 20],
  spacing: [4, 8, 12, 16, 24, 32],
  pagePadding: 16,
  minTarget: 44,
} as const;

/** Stitch screens with no honest data source yet — shown as coming soon. */
export const COMING_SOON = [
  { id: "credit-score", title: "Credit Score",
    reason: "Needs a bureau integration (CIBIL/Experian). We will never show an invented score." },
  { id: "forex", title: "Forex & International Spend",
    reason: "Needs live exchange rates and your bank's markup terms. No rates are guessed here." },
  { id: "dispute", title: "Dispute a Transaction",
    reason: "Disputes must go through your bank. Guidance links will be added per issuer." },
] as const;

const num = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
const dayMs = 86_400_000;
const parseDay = (iso: unknown): number | null => {
  if (typeof iso !== "string" || !/^\d{4}-\d{2}-\d{2}/.test(iso)) return null;
  const t = Date.parse(`${iso.slice(0, 10)}T00:00:00Z`);
  return Number.isFinite(t) ? t : null;
};

/* ------------------------------------------------ savings milestones */
export const MILESTONE_THRESHOLDS = [500, 1000, 2500, 5000, 10000, 25000, 50000, 100000];

export interface MilestoneState {
  /** Realised savings only (positive recorded amounts). */
  realised: number;
  recordCount: number;
  reached: number[];
  next: number | null;
  /** 0..1 progress from the last reached threshold to the next. */
  progress: number;
  remaining: number | null;
}

export function milestoneTracker(savings: { amount?: unknown }[]): MilestoneState {
  const amounts = savings.map((s) => num(s.amount)).filter((a) => a > 0);
  const realised = amounts.reduce((a, b) => a + b, 0);
  const reached = MILESTONE_THRESHOLDS.filter((t) => realised >= t);
  const next = MILESTONE_THRESHOLDS.find((t) => realised < t) ?? null;
  const floor = reached.length ? reached[reached.length - 1] : 0;
  const progress = next === null ? 1
    : Math.min(1, Math.max(0, (realised - floor) / (next - floor)));
  return {
    realised, recordCount: amounts.length, reached, next, progress,
    remaining: next === null ? null : next - realised,
  };
}

/* ------------------------------------- subscriptions / expiring value */
// There is no bank feed of recurring subscriptions, so this tracks what
// the user actually holds: gift cards, coupons and saved offers with an
// expiry, soonest first. Nothing is presented as a recurring charge.
export interface ExpiringValueItem {
  id: string;
  label: string;
  kind: string;
  expiry: string;
  daysLeft: number;
  balance: number | null;
}

export function expiringValue(
  items: { id: string; kind: string; data: Record<string, any> }[],
  todayISO: string,
): ExpiringValueItem[] {
  const today = parseDay(todayISO);
  if (today === null) return [];
  const out: ExpiringValueItem[] = [];
  for (const r of items) {
    const d = r.data ?? {};
    if (d.status === "used" || d.status === "expired") continue;
    // Wallet items with no balance left and offers that have not
    // started yet are not "expiring value" (dashboard strip parity).
    if (d.balance !== undefined && !(Number(d.balance) > 0)) continue;
    if (typeof d.startDate === "string" && d.startDate > todayISO) continue;
    const expiry = parseDay(d.expiry);
    if (expiry === null) continue;
    const daysLeft = Math.round((expiry - today) / dayMs);
    if (daysLeft < 0) continue;
    const label = String(d.brand ?? d.merchant ?? d.title ?? "Item").trim() || "Item";
    const balance = d.balance !== undefined && Number.isFinite(Number(d.balance))
      ? Number(d.balance) : null;
    out.push({ id: r.id, label, kind: r.kind, expiry: String(d.expiry).slice(0, 10), daysLeft, balance });
  }
  return out.sort((a, b) => a.daysLeft - b.daysLeft);
}

/* ----------------------------------- lounge / insurance verified views */
// Keyword match on title/merchant/category ONLY. Terms text is excluded:
// "insurance excluded" in T&Cs must never surface as an insurance benefit.
export interface BenefitOfferLike {
  title: string; merchant: string; category: string;
  verified: boolean; validTill: string | null;
}

export function benefitOffers<T extends BenefitOfferLike>(
  catalogue: T[], kind: "lounge" | "insurance", todayISO: string,
): T[] {
  const today = parseDay(todayISO);
  const needle = kind === "lounge" ? /lounge/i : /insurance/i;
  return catalogue.filter((o) => {
    if (!o.verified) return false;
    if (today !== null && o.validTill) {
      const till = parseDay(o.validTill);
      if (till !== null && till < today) return false;
    }
    return needle.test(o.title) || needle.test(o.merchant) || needle.test(o.category);
  });
}

/* --------------------------------------------------- card comparison */
export interface CardCompareRow {
  id: string;
  name: string;
  bank: string;
  type: string;
  network: string;
  /** null = not entered / not verified — shown as such, never guessed. */
  annualFee: number | null;
  rewardPoints: number;
  /** ₹ value only when the user entered a per-point rate. */
  pointsValue: number | null;
  baseRewardPercent: number | null;
  creditLimit: number | null;
  creditUsed: number | null;
  matchedVerifiedOffers: number;
}

export function cardComparison(
  cards: { id: string; data: Record<string, any> }[],
  matchedCounts: Record<string, number>,
): CardCompareRow[] {
  return cards.map((c) => {
    const d = c.data ?? {};
    const points = Math.max(0, num(d.rewardPoints ?? d.points));
    const rate = num(d.rewardRate);
    const fee = num(d.annualFee);
    const limit = num(d.creditLimit);
    return {
      id: c.id,
      name: String(d.nickname || d.name || "Card"),
      bank: String(d.bank ?? ""),
      type: String(d.type ?? ""),
      network: String(d.network ?? ""),
      annualFee: fee > 0 ? fee : null,
      rewardPoints: points,
      pointsValue: rate > 0 ? points * rate : null,
      baseRewardPercent: num(d.baseRewardPercent) > 0 ? num(d.baseRewardPercent) : null,
      creditLimit: limit > 0 ? limit : null,
      creditUsed: limit > 0 ? Math.max(0, num(d.creditUsed)) : null,
      matchedVerifiedOffers: Math.max(0, Math.floor(num(matchedCounts[c.id]))),
    };
  });
}

/* ------------------------------------------------------ spend controls */
// Local preferences only: caps the user sets for themselves. Usage is
// shown only from creditUsed the user entered — no bank feed exists, so
// nothing here claims to block or monitor real transactions.
export interface SpendControls {
  monthlyBudget: number | null;
  perCardCaps: Record<string, number>;
}

export function normaliseSpendControls(raw: unknown): SpendControls {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, any>;
  const budget = num(r.monthlyBudget);
  const caps: Record<string, number> = {};
  if (r.perCardCaps && typeof r.perCardCaps === "object") {
    for (const [k, v] of Object.entries(r.perCardCaps)) {
      const n = num(v);
      if (n > 0) caps[k] = n;
    }
  }
  return { monthlyBudget: budget > 0 ? budget : null, perCardCaps: caps };
}

export interface SpendControlStatus {
  cap: number;
  used: number | null;
  /** null when usage was never entered — progress is unknown, not 0%. */
  progress: number | null;
  overCap: boolean;
}

export function spendControlStatus(
  card: { data: Record<string, any> }, cap: number,
): SpendControlStatus {
  const limit = num(card.data?.creditLimit);
  const used = limit > 0 ? Math.max(0, num(card.data?.creditUsed)) : null;
  return {
    cap,
    used,
    progress: used === null || cap <= 0 ? null : Math.min(1, used / cap),
    overCap: used !== null && cap > 0 && used > cap,
  };
}
