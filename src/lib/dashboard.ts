// Pure dashboard helpers (reference-layout pass). No invented numbers:
// every value derives from the user's own records / verified catalogue.
import { expiringSoonSummary } from "./logic";

export type GreetingPeriod = "morning" | "afternoon" | "evening" | "night";

/**
 * Time-aware greeting period from the user's LOCAL hour (0–23, i.e.
 * `new Date().getHours()` in the browser — never UTC). Late night
 * (23:00–04:59) gets its own label instead of "Good Evening" at 3am.
 */
export function greetingPeriod(hour: number): GreetingPeriod {
  const h = ((Math.floor(hour) % 24) + 24) % 24;
  if (h >= 5 && h < 12) return "morning";
  if (h >= 12 && h < 17) return "afternoon";
  if (h >= 17 && h < 23) return "evening";
  return "night";
}

export interface ExpiringCounts { offers: number; giftCards: number; coupons: number; total: number }

interface ExpiryItem {
  expiry?: string | null; status?: string; kind2?: string;
  balance?: number; startDate?: string | null;
  merchant?: string; brand?: string; title?: string; code?: string;
}

/**
 * Real counts of items expiring within `withinDays` (inclusive, not yet
 * expired). Delegates to the single-source expiringSoonSummary in
 * logic.ts — the same predicate Home, Offers and notifications use, so
 * counts can never contradict each other. (Flat items without a balance
 * field are treated as holding value, matching this helper's shape;
 * real wallet records always carry a balance and zero never counts.)
 */
export function expiringSoonCounts(
  offers: ExpiryItem[], wallet: ExpiryItem[], withinDays = 7,
): ExpiringCounts {
  const asRec = (kind: string) => (r: ExpiryItem, i: number) => ({
    id: `${kind}-${i}`, kind,
    data: { ...r, balance: r.balance ?? 1 },
  });
  const s = expiringSoonSummary(
    (offers ?? []).map(asRec("offer")), (wallet ?? []).map(asRec("wallet")), withinDays,
  );
  return {
    offers: s.offers, giftCards: s.giftCards,
    coupons: s.coupons + s.vouchers, total: s.total,
  };
}

export interface SavingsSeries {
  points: { month: string; saved: number }[];
  total: number;
  /** % change vs the equal-length prior period; null when prior is 0. */
  changePct: number | null;
}

/** Monthly savings for the last `months`, plus honest period change. */
export function savingsSeries(
  savings: { date?: string; amount?: number }[], months = 6, now = new Date(),
): SavingsSeries {
  const buckets = new Map<string, { label: string; saved: number }>();
  const keyOf = (d: Date) => `${d.getFullYear()}-${d.getMonth()}`;
  for (let i = months * 2 - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    buckets.set(keyOf(d), { label: d.toLocaleDateString("en-IN", { month: "short" }), saved: 0 });
  }
  for (const s of savings) {
    if (!s.date) continue;
    const entry = buckets.get(keyOf(new Date(`${s.date}T00:00:00`)));
    if (entry) entry.saved += Number(s.amount ?? 0);
  }
  const all = [...buckets.values()];
  const prior = all.slice(0, months).reduce((sum, b) => sum + b.saved, 0);
  const current = all.slice(months);
  const total = current.reduce((sum, b) => sum + b.saved, 0);
  return {
    points: current.map((b) => ({ month: b.label, saved: b.saved })),
    total,
    changePct: prior > 0 ? Math.round(((total - prior) / prior) * 100) : null,
  };
}

/** Merchant initial tile letter(s) — no copied merchant logos. */
export function merchantInitial(name: string): string {
  const clean = name.trim();
  return clean ? clean[0]!.toUpperCase() : "?";
}

/** Cinematic intro: once per session, opt-out, never for reduced motion. */
export function shouldShowIntro(opts: {
  seenThisSession: boolean; enabled: boolean; reducedMotion: boolean;
}): boolean {
  return opts.enabled && !opts.seenThisSession && !opts.reducedMotion;
}
