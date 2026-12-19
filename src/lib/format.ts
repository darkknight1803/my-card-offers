// Pure formatting helpers extracted verbatim from App.tsx (refactor plan
// step 1: formatters / date / money utils). No behaviour change.

import { daysLeft, localTodayISO } from "./logic";

export const uid = (p: string) => `${p}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
export const todayISO = () => localTodayISO();
export function fmtDate(iso?: string | null): string {
  if (!iso) return "not stated";
  return new Date(`${iso}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}
// Amounts are stored in INR and no exchange rate is available, so a
// non-INR setting must never just swap the symbol (₹500 is not $500).
// `cur` is accepted for call-site compatibility and always renders ₹;
// the settings UI no longer offers symbol-only currencies.
export const CUR: Record<string, string> = { INR: "₹" };
export function money(n: number, cur = "INR", hide = false): string {
  void cur;
  if (hide) return "₹ ••••";
  const rounded = Number.isFinite(n) ? Math.round(n) : 0;
  return rounded < 0
    ? `-₹${Math.abs(rounded).toLocaleString("en-IN")}`
    : `₹${rounded.toLocaleString("en-IN")}`;
}
export function expiryBadge(iso?: string | null): { label: string; cls: string } {
  if (!iso) return { label: "No end date stated", cls: "bg-[var(--surface2)] text-[var(--dim)]" };
  const d = daysLeft(iso);
  if (d < 0) return { label: `Expired ${-d}d ago`, cls: "bg-red-500/15 text-[var(--bad)]" };
  if (d === 0) return { label: "Expires today", cls: "bg-red-500/15 text-[var(--bad)]" };
  if (d <= 3) return { label: `${d}d left`, cls: "bg-red-500/15 text-[var(--bad)]" };
  if (d <= 7) return { label: `${d}d left`, cls: "bg-amber-500/15 text-[var(--warn)]" };
  return { label: `${d}d left`, cls: "bg-[var(--good)]/10 text-[var(--good)] ring-1 ring-inset ring-[var(--good)]/30" };
}
export const CATEGORIES = ["Food", "Shopping", "Fashion", "Travel", "Groceries", "Entertainment", "Electronics", "Home", "Fuel", "Health", "Bills", "Subscriptions", "Education", "Other"];
export const CAT_COLORS = ["#d4af37", "#8a7a52", "#3d3a33", "#b08d2e", "#6e675a", "#e9d8a6", "#57534a", "#9a7b24"];
export function hashColor(s: string): string {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return CAT_COLORS[h % CAT_COLORS.length] ?? "#d4af37";
}
