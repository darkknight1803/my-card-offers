// Pure, testable helpers: dates, benefit maths, reminder generation.
// Kept free of React/localStorage so scripts/check-logic.mjs can exercise the
// same rules the UI uses (via a small re-implementation-free import path in
// the build; see README "Quality gates").

import { localTodayISO, type DiscountType } from "../data/catalogue";

export { localTodayISO };

/** Whole days from today until `iso` (negative = past). Infinity if no date. */
export function daysLeft(iso?: string | null, today = localTodayISO()): number {
  if (!iso) return Number.POSITIVE_INFINITY;
  // Accept a full timestamp by its date part; a malformed date returns
  // NaN (callers that must not count corrupt records check explicitly,
  // e.g. finder walletUsability) instead of silently rolling over.
  const day = String(iso).slice(0, 10);
  const m = day.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return Number.NaN;
  const dt = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  if (dt.getUTCFullYear() !== +m[1] || dt.getUTCMonth() !== +m[2] - 1 || dt.getUTCDate() !== +m[3]) {
    return Number.NaN;
  }
  const t = String(today).slice(0, 10);
  const ms = dt.getTime() - new Date(`${t}T00:00:00Z`).getTime();
  return Math.round(ms / 86400000);
}

export interface BenefitInput {
  discountType?: string;
  discountValue?: number;
  minSpend?: number | null;
  /**
   * True when spend must be strictly ABOVE minSpend ("above ₹1,000"):
   * exactly minSpend is ineligible with a ₹1 shortfall (smallest whole
   * rupee that qualifies). Absent/false = inclusive minimum.
   */
  minSpendExclusive?: boolean;
  maxBenefit?: number | null;
  /** Explicit maximum qualifying spend (AI-extracted offers): above it
   *  this offer does not apply. Null/absent = not stated, never assumed. */
  maxSpend?: number | null;
}

export interface BenefitResult {
  /** Estimated saving in ₹ at this spend (0 when ineligible). */
  value: number;
  eligible: boolean;
  /** Extra spend needed to reach the minimum, when ineligible for that reason. */
  shortfall: number;
  /** True when the figure is an estimate (BOGO / "up to" handled by caller). */
  estimated: boolean;
}

/**
 * Saving from an offer at a given spend, honouring min-spend and caps.
 * Legacy records used discountType "cashback" with the value meaning either
 * % (≤20) or flat ₹ (>20); new records use explicit cashbackPercent/Flat.
 */
export function offerBenefit(offer: BenefitInput, amount: number): BenefitResult {
  const min = Math.max(0, Number(offer.minSpend ?? 0) || 0);
  const exclusive = !!offer.minSpendExclusive && min > 0;
  // Smallest whole-rupee spend that qualifies.
  const threshold = exclusive ? min + 1 : min;
  if (!Number.isFinite(amount) || amount <= 0) return { value: 0, eligible: false, shortfall: threshold, estimated: false };
  if (exclusive ? amount <= min : amount < min) {
    return { value: 0, eligible: false, shortfall: threshold - amount, estimated: false };
  }
  const maxSpend = Math.max(0, Number(offer.maxSpend ?? 0) || 0);
  if (maxSpend > 0 && amount > maxSpend) {
    return { value: 0, eligible: false, shortfall: 0, estimated: false };
  }

  const v = Math.max(0, Number(offer.discountValue) || 0);
  if ((offer.discountType === "percent" || offer.discountType === "cashbackPercent" || offer.discountType === "waiverPercent") && v > 100) {
    // A >100% rate is corrupt data, not a saving — refuse to value it.
    return { value: 0, eligible: false, shortfall: 0, estimated: false };
  }
  let value: number;
  let estimated = false;
  switch (offer.discountType as DiscountType | "cashback") {
    case "percent":
    case "cashbackPercent":
    case "waiverPercent":
      value = (amount * v) / 100;
      break;
    case "flat":
    case "cashbackFlat":
      value = v;
      break;
    case "cashback":
      value = v <= 20 ? (amount * v) / 100 : v;
      break;
    case "bogo":
      // Second ticket free: roughly half the basket, before any cap.
      value = amount / 2;
      estimated = true;
      break;
    default:
      value = 0;
  }
  const cap = Math.max(0, Number(offer.maxBenefit ?? 0) || 0);
  if (cap > 0) value = Math.min(value, cap);
  value = Math.min(value, amount);
  return { value: Math.round(value), eligible: value > 0, shortfall: 0, estimated };
}

/** Sample/starter/demo cards are NOT owned payment methods until the
 *  user confirms them with a real last-4 (starter adds have blank last4,
 *  demo seed uses 0000). Finder/Best Deals/Intelligence/expiry must never
 *  recommend an unowned sample card (browser retest 2026-12-19). */
export function isUnconfirmedSampleCard(d: Record<string, any>): boolean {
  if (!d || !(d.starter || d.demo)) return false;
  const last4 = String(d.last4 ?? "").replace(/\D/g, "");
  return !(last4.length === 4 && last4 !== "0000") && d.confirmedOwned !== true;
}

/* ------------------------------------------------- expiring-soon (single source) */
/**
 * THE expiring-soon rule, shared by Home (strip/list/widget), Offers
 * ("Expiring in 7 days only") and notifications (buildReminders below).
 * Surfaces may choose different windows (7d strip, 30d widget, the user's
 * reminder window) and must label the window they use, but the item
 * predicate never differs: a saved offer counts only when active, already
 * started and expiring within the window; a wallet item only when
 * active/partial with balance left and expiring within the window.
 * Used/expired/future-start/zero-balance items never count anywhere.
 * Exact duplicate records (same kind/merchant-or-brand/title-or-code/
 * expiry) count once, so a duplicated save cannot inflate Home while
 * Offers/notifications show one.
 */
export interface ExpiryRecLike { id: string; kind: string; data: Record<string, any> }
export type ExpiringSoonKind = "offer" | "gift" | "coupon" | "voucher";
export interface ExpiringSoonItem<T extends ExpiryRecLike = ExpiryRecLike> {
  rec: T; kind: ExpiringSoonKind; expiry: string;
}
const expiryOf = (d: Record<string, any>): string =>
  String(d.expiry ?? d.validTill ?? d.endDate ?? "");
const startOf = (d: Record<string, any>): string =>
  String(d.startDate ?? d.validFrom ?? "");
export function isExpiringSoonRecord(
  rec: ExpiryRecLike, withinDays = 7, today = localTodayISO(),
): boolean {
  const d = rec?.data ?? {};
  const expiry = expiryOf(d);
  if (!expiry) return false;
  const left = daysLeft(expiry, today);
  if (!(left >= 0 && left <= withinDays)) return false;
  const start = startOf(d);
  if (start && daysLeft(start, today) > 0) return false; // not started yet
  if (rec.kind === "offer") return d.status === "active";
  if (rec.kind === "wallet") {
    return (d.status === "active" || d.status === "partial")
      && Number(d.balance ?? 0) > 0;
  }
  return false;
}
const expiringDedupeKey = (rec: ExpiryRecLike): string => {
  const d = rec.data ?? {};
  const norm = (v: unknown) => String(v ?? "").trim().toLowerCase().replace(/\s+/g, " ");
  // A saved copy of a catalogue offer and the matched catalogue row are
  // the SAME expiring item (Home/Command/Reminders/Intelligence must
  // count it once even if the saved title was edited).
  if (d.catalogueId) return [rec.kind, "catalogue", norm(d.catalogueId)].join("|");
  return [
    rec.kind, norm(d.merchant ?? d.brand), norm(d.title ?? d.code ?? d.kind2),
    expiryOf(d),
  ].join("|");
};
export function expiringSoonItems<T extends ExpiryRecLike>(
  offers: T[], wallet: T[], withinDays = 7, today = localTodayISO(),
): ExpiringSoonItem<T>[] {
  const seen = new Set<string>();
  const pick = (recs: T[], kindOf: (r: T) => ExpiringSoonKind) =>
    (recs ?? []).filter((r) => r && isExpiringSoonRecord(r, withinDays, today))
      .filter((r) => {
        const key = expiringDedupeKey(r);
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .map((rec): ExpiringSoonItem<T> => ({ rec, kind: kindOf(rec), expiry: expiryOf(rec.data) }));
  return [
    ...pick(offers, () => "offer"),
    ...pick(wallet, (r) => r.data.kind2 === "gift" ? "gift"
      : r.data.kind2 === "voucher" ? "voucher" : "coupon"),
  ].sort((a, b) => daysLeft(a.expiry, today) - daysLeft(b.expiry, today));
}
export function expiringSoonSummary<T extends ExpiryRecLike>(
  offers: T[], wallet: T[], withinDays = 7, today = localTodayISO(),
) {
  const items = expiringSoonItems(offers, wallet, withinDays, today);
  const count = (kind: ExpiringSoonKind) => items.filter((i) => i.kind === kind).length;
  return {
    items, total: items.length,
    offers: count("offer"), giftCards: count("gift"),
    coupons: count("coupon"), vouchers: count("voucher"),
  };
}

/* ------------------------------------------------- wallet balances */
/**
 * THE wallet-balance rules, shared by Wallet/Analytics/Home/Finder
 * metrics: spendable = active/partial, balance > 0, started, not past
 * expiry (status OR date, any alias). Expired-unused = balance left on
 * an item that expired (status or date) and was not fully used — it is
 * reported separately and NEVER added to spendable/remaining totals.
 * Duplicate records (same id) count once.
 */
export interface WalletBalanceSummary {
  spendable: number; expiredUnused: number; usedCount: number; totalCount: number;
}
export function walletBalanceSummary<T extends ExpiryRecLike>(
  wallet: T[], kind2?: string, today = localTodayISO(),
): WalletBalanceSummary {
  const seen = new Set<string>();
  let spendable = 0; let expiredUnused = 0; let usedCount = 0; let totalCount = 0;
  for (const rec of wallet ?? []) {
    if (!rec || (rec as any).deletedAt || !rec.data) continue;
    if (rec.id) { if (seen.has(rec.id)) continue; seen.add(rec.id); }
    const d = rec.data;
    if (kind2 && d.kind2 !== kind2) continue;
    totalCount++;
    const balance = Math.max(0, Number(d.balance ?? 0) || 0);
    const expiry = expiryOf(d);
    const expiryLeft = expiry ? daysLeft(expiry, today) : Number.POSITIVE_INFINITY;
    const expired = d.status === "expired" || expiryLeft < 0;
    const start = startOf(d);
    const started = !start || daysLeft(start, today) <= 0;
    if (d.status === "used" || d.status === "redeemed") { usedCount++; continue; }
    if (expired) { expiredUnused += balance; continue; }
    if ((d.status === "active" || d.status === "partial") && balance > 0
      && started && Number.isFinite(expiryLeft)) spendable += balance;
  }
  return {
    spendable: Math.round(spendable), expiredUnused: Math.round(expiredUnused),
    usedCount, totalCount,
  };
}
export const spendableWalletBalance = <T extends ExpiryRecLike>(
  wallet: T[], kind2?: string, today = localTodayISO(),
): number => walletBalanceSummary(wallet, kind2, today).spendable;
export const expiredWalletBalance = <T extends ExpiryRecLike>(
  wallet: T[], kind2?: string, today = localTodayISO(),
): number => walletBalanceSummary(wallet, kind2, today).expiredUnused;

export interface ReminderItem {
  id: string;
  title: string;
  body: string;
  date: string; // ISO day the reminder is about (expiry / due date)
  kind: "offer-expiry" | "gift-expiry" | "coupon-expiry" | "card-expiry" | "bill-due"
    | "personal-offer-expiry" | "moderation-status";
  tab: "offers" | "wallet" | "cards" | "assistant";
}

interface RecLike { id: string; kind: string; data: Record<string, any> }

/**
 * Generate reminders from real wallet data at runtime — no seeded fake
 * notifications. An item reminds when it expires within `daysBefore`
 * (including today), unless snoozed or reminders are off for it.
 */
export function buildReminders(
  records: RecLike[],
  opts: { daysBefore: number; types: Record<string, boolean>; today?: string; hideBalances?: boolean },
): ReminderItem[] {
  const today = opts.today ?? localTodayISO();
  const out: ReminderItem[] = [];
  const within = (iso?: string | null) => {
    const d = daysLeft(iso, today);
    return d >= 0 && d <= opts.daysBefore;
  };
  const when = (iso: string) => {
    const d = daysLeft(iso, today);
    return d === 0 ? "today" : d === 1 ? "tomorrow" : `in ${d} days`;
  };

  for (const r of records) {
    const d = r.data;
    if (d.remindOff) continue;
    if (d.snoozedUntil && daysLeft(d.snoozedUntil, today) > 0) continue;

    if (r.kind === "offer" && opts.types.offerExpiry !== false) {
      // Same predicate as Home/Offers expiring counts (single source):
      // active + started + within the user's reminder window.
      if (isExpiringSoonRecord(r, opts.daysBefore, today)) {
        const expiry = expiryOf(d);
        out.push({
          id: `rem-offer-${r.id}`, kind: "offer-expiry", tab: "offers", date: expiry,
          title: `${d.merchant} offer expires ${when(expiry)}`,
          body: d.title ?? "Use it before it expires.",
        });
      }
    } else if (r.kind === "wallet") {
      const isGift = d.kind2 === "gift";
      const isVoucher = d.kind2 === "voucher";
      const typeOn = isGift ? opts.types.giftExpiry !== false
        : isVoucher ? (opts.types.voucherExpiry ?? opts.types.couponExpiry) !== false
        : opts.types.couponExpiry !== false;
      if (typeOn && isExpiringSoonRecord(r, opts.daysBefore, today)) {
        const expiry = expiryOf(d);
        out.push({
          id: `rem-wallet-${r.id}`, kind: isGift ? "gift-expiry" : "coupon-expiry", tab: "wallet", date: expiry,
          title: `${d.brand} ${isGift ? "gift card" : isVoucher ? "voucher" : "coupon"} expires ${when(expiry)}`,
          body: opts.hideBalances ? "Balance still unused (amount hidden)." : `₹${Number(d.balance).toLocaleString("en-IN")} still unused.`,
        });
      }
    } else if (r.kind === "card" && !d.archived) {
      // Card expiry MM/YY -> last day of that month.
      const m = /^(\d{2})\/(\d{2})$/.exec(String(d.expiry ?? ""));
      if (m && opts.types.cardExpiry !== false) {
        const end = new Date(2000 + Number(m[2]), Number(m[1]), 0);
        const iso = localTodayISO(end);
        const days = daysLeft(iso, today);
        if (days >= 0 && days <= Math.max(opts.daysBefore, 30)) {
          out.push({
            id: `rem-card-${r.id}`, kind: "card-expiry", tab: "cards", date: iso,
            title: `${d.bank} ${d.name} expires ${when(iso)}`,
            body: `Card ending ${d.last4} — ask the bank for a replacement in time.`,
          });
        }
      }
      // Bill due: NEVER invented from a default dueDay (the card form
      // defaults dueDay to 21). Only an explicitly entered due day
      // (dueDayEntered / billDueEntered flag set by the form when the
      // user actually typed it) or an explicit billDueDate counts.
      if (d.type === "Credit" && opts.types.billDue !== false) {
        const explicit = typeof d.billDueDate === "string"
          && /^\d{4}-\d{2}-\d{2}$/.test(d.billDueDate) ? d.billDueDate : null;
        let iso: string | null = null;
        if (explicit) {
          // Exact entered date only; a past date is not rolled forward.
          if (within(explicit)) iso = explicit;
        } else if ((d.dueDayEntered === true || d.billDueEntered === true)
          && Number(d.dueDay) > 0) {
          const now = new Date(`${today}T00:00:00`);
          let due = new Date(now.getFullYear(), now.getMonth(), Math.min(Number(d.dueDay), 28));
          if (due.getTime() < now.getTime()) due = new Date(now.getFullYear(), now.getMonth() + 1, Math.min(Number(d.dueDay), 28));
          const candidate = localTodayISO(due);
          if (within(candidate)) iso = candidate;
        }
        if (iso) {
          out.push({
            id: `rem-bill-${r.id}-${iso}`, kind: "bill-due", tab: "cards", date: iso,
            title: `${d.bank} ${d.name} bill due ${when(iso)}`,
            body: "Pay at least the total amount due to avoid interest.",
          });
        }
      }
    }
  }
  // Dedupe: duplicate records (different ids, same event) must not
  // produce duplicate notifications — Home counts them once too.
  const seen = new Set<string>();
  return out.filter((r) => {
    const key = `${r.kind}|${r.date}|${r.title.trim().toLowerCase()}|${r.body.trim().toLowerCase()}`;
    if (seen.has(r.id) || seen.has(key)) return false;
    seen.add(r.id); seen.add(key);
    return true;
  }).sort((a, b) => a.date.localeCompare(b.date));
}

/** PBKDF2-HMAC-SHA256 (210k iterations) for local PIN/password hashes.
 *  Plain salted SHA-256 is far too fast to brute-force a 4-digit PIN or a
 *  weak local password if the hash leaks (audit P0). Legacy sha256:/base64
 *  hashes still verify once and are re-hashed by callers on success. */
const PBKDF2_ITERATIONS = 210_000;
async function pbkdf2Hex(pin: string, saltHex: string): Promise<string> {
  const salt = Uint8Array.from(saltHex.match(/../g)!.map((h) => parseInt(h, 16)));
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(pin), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt, iterations: PBKDF2_ITERATIONS, hash: "SHA-256" }, key, 256);
  return Array.from(new Uint8Array(bits)).map((b) => b.toString(16).padStart(2, "0")).join("");
}
export async function hashPin(pin: string, salt?: string): Promise<string> {
  const useSalt = salt ?? Array.from(crypto.getRandomValues(new Uint8Array(16)))
    .map((b) => b.toString(16).padStart(2, "0")).join("");
  return `pbkdf2:${useSalt}:${await pbkdf2Hex(pin, useSalt)}`;
}

export async function verifyPin(pin: string, stored: string): Promise<boolean> {
  if (!stored) return false;
  if (stored.startsWith("pbkdf2:")) {
    const [, salt] = stored.split(":");
    return (await hashPin(pin, salt)) === stored;
  }
  if (stored.startsWith("sha256:")) {
    const [, salt, hex] = stored.split(":");
    const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${salt}:${pin}`));
    return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("") === hex;
  }
  // Legacy demo format (base64 of the PIN) — accepted once so existing users
  // are not locked out; the app re-hashes on successful unlock.
  try { return atob(stored) === pin; } catch { return false; }
}

/* ------------------------------------------------------- money calculators */
export interface EmiInput {
  amount: number; annualRatePercent: number; months: number;
  processingFee?: number; discount?: number;
  /**
   * GST % charged on the processing fee (spec §15). Default 0 so existing
   * callers are unchanged; the UI passes 18 (the usual GST rate on bank
   * fees in India — still user-editable, never assumed here).
   */
  gstPercentOnFees?: number;
  /** Cashback received for choosing this EMI, ₹ (user-entered). */
  cashback?: number;
  /**
   * No-cost EMI: the interest is subvented (merchant/bank bears it), so the
   * buyer repays principal in equal instalments. totalInterest then reports
   * the interest that WOULD have applied (for transparency / comparing with
   * the upfront discount), but it is not added to what the buyer pays.
   * Processing fee + GST on it still apply unless the bank waives them.
   */
  noCost?: boolean;
  /** "reducing" (default, standard bank EMI) or "flat" (interest on original principal). */
  rateType?: "reducing" | "flat";
  /** GST % on interest (some lenders/periods charge it; user-entered, default 0). */
  gstPercentOnInterest?: number;
  /** Foreclosure/prepayment fee ₹ if the user plans to close early (assumption, user-entered). */
  foreclosureFee?: number;
}
export interface EmiResult {
  monthly: number; totalPaid: number; totalInterest: number;
  /** Processing fee only (GST is separate, below). */
  fees: number; discount: number; netCost: number; netExtraVsCash: number;
  effectiveDiscountPercent: number;
  /** GST on the processing fee, ₹ (rounded). */
  gstOnFees: number;
  /** Cashback applied, ₹ (clamped to the purchase amount). */
  cashback: number;
  /**
   * All extra charges over the cash price before discount/cashback:
   * interest actually charged + processing fee + GST on the fee.
   * (No-cost EMI: interest charged is 0, so fees + GST only.)
   */
  totalCharges: number;
  noCost: boolean;
  gstOnInterest: number;
  foreclosureFee: number;
  /** Principal actually financed: price minus the INSTANT discount
   *  (an instant discount reduces the amount converted to EMI, so
   *  interest is charged on this figure, never on the full price). */
  principal: number;
  /** Sticker price before the instant discount. */
  price: number;
  rateType: "reducing" | "flat";
}
/**
 * Honest EMI maths from user-entered figures only. Reducing-balance EMI.
 * The discount is INSTANT (checkout) so it reduces the financed
 * principal; cashback arrives later and only reduces netCost.
 * Identity: netCost = totalPaid + fees + gstOnFees + gstOnInterest
 *   + foreclosure - cashback, with totalPaid on (price - discount).
 * Worked example: ₹60,000, 0%, 6 months, fee ₹299, GST 18% =>
 * monthly ₹10,000, gstOnFees ₹54.
 */
export function emiCost({ amount, annualRatePercent, months, processingFee = 0, discount = 0, gstPercentOnFees = 0, cashback = 0, noCost = false, rateType = "reducing", gstPercentOnInterest = 0, foreclosureFee = 0 }: EmiInput): EmiResult {
  const price = Math.max(0, amount || 0);
  const disc = Math.min(price, Math.max(0, discount || 0));
  const principal = price - disc;
  const n = Math.max(1, Math.round(months || 1));
  const annual = Math.max(0, annualRatePercent || 0);
  const r = annual / 1200;
  // Flat rate: interest = P x rate x years, spread evenly (always costlier
  // than the same reducing rate — the UI labels which is in use).
  const flatInterest = principal * (annual / 100) * (n / 12);
  const monthlyWithInterest = principal === 0 ? 0
    : rateType === "flat" ? (principal + flatInterest) / n
    : r === 0 ? principal / n : (principal * r * Math.pow(1 + r, n)) / (Math.pow(1 + r, n) - 1);
  const interestRaw = Math.max(0, monthlyWithInterest * n - principal);
  // No-cost: buyer instalments repay principal only; interest is subvented.
  const monthlyRaw = noCost && principal > 0 ? principal / n : monthlyWithInterest;
  const totalPaidRaw = monthlyRaw * n;
  const fees = Math.max(0, processingFee || 0);
  const gstPct = Math.min(100, Math.max(0, gstPercentOnFees || 0));
  const gstOnFees = Math.round((fees * gstPct) / 100);
  // Discount + cashback together can never exceed the price (QA
  // 2026-12-19: each clamped separately allowed net cost -₹1000 on a
  // ₹1000 purchase, a 200% "effective discount"). Cashback is capped
  // at the financed principal so netCost can never go below fees.
  const cb = Math.min(principal, Math.max(0, cashback || 0));
  const interestCharged = noCost ? 0 : interestRaw;
  const gstOnInterest = Math.round((interestCharged * Math.min(100, Math.max(0, gstPercentOnInterest || 0))) / 100);
  const foreclosure = Math.max(0, foreclosureFee || 0);
  const netCost = totalPaidRaw + fees + gstOnFees + gstOnInterest + foreclosure - cb;
  return {
    monthly: Math.round(monthlyRaw),
    totalPaid: Math.round(totalPaidRaw),
    totalInterest: Math.round(interestRaw),
    fees: Math.round(fees), discount: Math.round(disc),
    netCost: Math.round(netCost),
    netExtraVsCash: Math.round(netCost - price),
    effectiveDiscountPercent: price > 0 ? Math.round(((price - netCost) / price) * 1000) / 10 : 0,
    gstOnFees,
    cashback: Math.round(cb),
    totalCharges: Math.round(interestCharged + fees + gstOnFees + gstOnInterest + foreclosure),
    noCost: !!noCost,
    gstOnInterest, foreclosureFee: Math.round(foreclosure),
    principal: Math.round(principal), price: Math.round(price), rateType,
  };
}
/** Points value from user-entered value-per-point; never asserts bank rates. */
const finiteNonNegative = (v: number) => (Number.isFinite(v) ? Math.max(0, v) : 0);
export function pointsValue(points: number, rupeesPerPoint: number): number {
  return Math.round(finiteNonNegative(points) * finiteNonNegative(rupeesPerPoint));
}
export function pointsNeededFor(targetRupees: number, rupeesPerPoint: number): number {
  if (!Number.isFinite(rupeesPerPoint) || rupeesPerPoint <= 0) return 0;
  return Math.ceil(finiteNonNegative(targetRupees) / rupeesPerPoint);
}
/** Group dated items by yyyy-mm for an expiry timeline, soonest first. */
export function groupByExpiryMonth<T extends { expiry?: string | null }>(items: T[], today = localTodayISO()): { month: string; label: string; items: T[] }[] {
  const map = new Map<string, T[]>();
  for (const item of items) {
    // Malformed dates (daysLeft NaN) are excluded, never grouped under
    // a garbage month key.
    if (!item.expiry || !(daysLeft(item.expiry, today) >= 0)) continue;
    const key = item.expiry.slice(0, 7);
    map.set(key, [...(map.get(key) ?? []), item]);
  }
  return [...map.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([month, list]) => ({
    month,
    label: new Date(`${month}-01T00:00:00`).toLocaleDateString("en-IN", { month: "long", year: "numeric" }),
    items: [...list].sort((a, b) => String(a.expiry).localeCompare(String(b.expiry))),
  }));
}
export function shareOfferText(o: { merchant: string; title: string; code?: string; validTill?: string | null; expiry?: string | null; sourceUrl?: string }): string {
  const till = o.validTill ?? o.expiry;
  return [
    `${o.merchant}: ${o.title}`,
    o.code ? `Code: ${o.code}` : "",
    till ? `Valid till ${till}` : "",
    o.sourceUrl ? `Official terms: ${o.sourceUrl}` : "",
    "Shared from My Card Offers — re-check the official page before paying.",
  ].filter(Boolean).join("\n");
}
