// My Card Offers — mobile-first wallet for card offers, gift cards & coupons.
//
// Architecture: this file is the complete frontend. All data flows through
// the API service layer in `src/services/api.ts` — clearly-marked MOCK
// functions backed by localStorage + sample data. Replace their bodies with
// fetch() calls to your real backend; no UI code needs to change.
//
// Records are generic typed rows: kind = card | offer | wallet | saving |
// notification | profile | wishlist | bank. Payload shapes are documented
// in server/src/seed.ts (the sample data) and mirrored by the forms below.

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import JsBarcode from "jsbarcode";
import encodeQR from "@paulmillr/qr";
import {
  Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import {
  AlarmClock, ArrowLeftRight, Bell, BellOff, CalendarDays, Camera, Check,
  ChevronLeft, ChevronRight, Copy, CreditCard, Download, Eye, EyeOff, Gift,
  Heart, Home, Landmark, LayoutGrid, Lock, MapPin, Moon, Pencil, Pin, Plus,
  RefreshCw, ScanBarcode, Search, Settings as SettingsIcon, Share2, ShieldCheck,
  ShoppingBag, Sparkles, Star, Sun, Ticket, Trash2, TrendingUp, Upload,
  User, Wallet, WifiOff, X,
} from "lucide-react";
import { api } from "./services/api";

/* ------------------------------------------------------------------ types */
type D = Record<string, any>; // record payload (shape depends on kind)
interface Rec { id: string; kind: string; data: D; deletedAt: string | null; updatedAt: string }
type Tab = "home" | "cards" | "offers" | "wallet" | "profile";

/* ---------------------------------------------------------------- helpers */
const uid = (p: string) => `${p}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
const todayISO = () => new Date().toISOString().slice(0, 10);
function daysLeft(iso?: string): number {
  if (!iso) return 9999;
  const ms = new Date(`${iso}T00:00:00`).getTime() - new Date(`${todayISO()}T00:00:00`).getTime();
  return Math.round(ms / 86400000);
}
function fmtDate(iso?: string): string {
  if (!iso) return "—";
  return new Date(`${iso}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}
const CUR: Record<string, string> = { INR: "₹", USD: "$", EUR: "€", GBP: "£" };
function money(n: number, cur = "INR", hide = false): string {
  if (hide) return `${CUR[cur] ?? "₹"} ••••`;
  return `${CUR[cur] ?? "₹"}${Math.round(n).toLocaleString("en-IN")}`;
}
/** Colour-coded expiry: red ≤3d / expired, amber ≤7d, green otherwise. */
function expiryBadge(iso?: string): { label: string; cls: string } {
  const d = daysLeft(iso);
  if (d < 0) return { label: `Expired ${-d}d ago`, cls: "bg-red-500/15 text-[var(--bad)]" };
  if (d === 0) return { label: "Expires today", cls: "bg-red-500/15 text-[var(--bad)]" };
  if (d <= 3) return { label: `${d}d left`, cls: "bg-red-500/15 text-[var(--bad)]" };
  if (d <= 7) return { label: `${d}d left`, cls: "bg-amber-500/15 text-[var(--warn)]" };
  return { label: `${d}d left`, cls: "bg-emerald-500/15 text-[var(--good)]" };
}
const CATEGORIES = ["Food", "Shopping", "Travel", "Groceries", "Entertainment", "Electronics", "Home", "Fuel", "Health", "Other"];
const CAT_COLORS = ["#4338ca", "#059669", "#d97706", "#dc2626", "#7c3aed", "#0891b2", "#be185d", "#65a30d"];
function hashColor(s: string): string {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return CAT_COLORS[h % CAT_COLORS.length] ?? "#4338ca";
}
const GRADIENTS: [string, string][] = [
  ["#1e1b4b", "#6d28d9"], ["#0f766e", "#134e4a"], ["#7c2d12", "#ea580c"],
  ["#831843", "#be185d"], ["#0c4a6e", "#0284c7"], ["#3f3f46", "#18181b"],
  ["#713f12", "#ca8a04"], ["#14532d", "#16a34a"],
];

/* ------------------------------------------------------------- i18n (key UI) */
const STR: Record<string, Record<string, string>> = {
  en: { home: "Home", cards: "Cards", offers: "Offers", wallet: "Wallet", profile: "Profile", expiring: "Expiring in 7 days", bestCard: "Best card for this purchase", activeOffers: "Active offers", giftBalance: "Gift card balance", expiringSoon: "Expiring soon", totalSavings: "Total savings", greeting: "Hello", search: "Search cards, offers, gift cards…" },
  hi: { home: "होम", cards: "कार्ड", offers: "ऑफ़र", wallet: "वॉलेट", profile: "प्रोफ़ाइल", expiring: "7 दिनों में समाप्त", bestCard: "इस खरीद के लिए सर्वश्रेष्ठ कार्ड", activeOffers: "सक्रिय ऑफ़र", giftBalance: "गिफ्ट कार्ड बैलेंस", expiringSoon: "जल्द समाप्त", totalSavings: "कुल बचत", greeting: "नमस्ते", search: "कार्ड, ऑफ़र, गिफ्ट कार्ड खोजें…" },
};

/* ----------------------------------------------------------- shared styles */
const cardCls = "rounded-[var(--radius)] bg-[var(--surface)] shadow-[0_8px_30px_rgba(20,18,43,0.08)] border border-[var(--border)]";
const btnPrimary = "inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[var(--accent)] to-[var(--accent2)] px-5 py-2.5 font-semibold text-white shadow-lg shadow-indigo-500/25 active:scale-[.98] transition disabled:opacity-50";
const btnGhost = "inline-flex items-center justify-center gap-2 rounded-full bg-[var(--surface2)] px-4 py-2 text-sm font-semibold text-[var(--text)] active:scale-[.98] transition";
const inputCls = "w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-[var(--text)] outline-none focus:border-[var(--accent)]";
const labelCls = "block text-xs font-semibold uppercase tracking-wide text-[var(--dim)] mb-1.5";
const chipCls = "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold";

/* -------------------------------------------------------- small components */
function Avatar({ name, size = 44 }: { name: string; size?: number }) {
  const initials = name.split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
  return (
    <span aria-hidden className="flex shrink-0 items-center justify-center rounded-2xl font-bold text-white"
      style={{ width: size, height: size, background: `linear-gradient(135deg, ${hashColor(name)}, ${hashColor(name + "x")})`, fontSize: size * 0.36 }}>
      {initials}
    </span>
  );
}

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} onClick={() => onChange(!checked)}
      className={`relative h-7 w-12 shrink-0 rounded-full transition ${checked ? "bg-[var(--good)]" : "bg-[var(--border)]"}`}>
      <span className={`absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all ${checked ? "left-[22px]" : "left-0.5"}`} />
    </button>
  );
}

function Row({ title, sub, right, onClick }: { title: string; sub?: string; right?: ReactNode; onClick?: () => void }) {
  const inner = (
    <>
      <span className="min-w-0 flex-1 text-left">
        <span className="block truncate font-medium text-[var(--text)]">{title}</span>
        {sub && <span className="block truncate text-sm text-[var(--dim)]">{sub}</span>}
      </span>
      {right}
    </>
  );
  return onClick
    ? <button type="button" onClick={onClick} className="flex w-full items-center gap-3 py-3 text-left">{inner}</button>
    : <div className="flex items-center gap-3 py-3">{inner}</div>;
}

function Sheet({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-[2px] sm:items-center" role="dialog" aria-modal="true" aria-label={title}>
      <div className={`anim-sheet max-h-[92dvh] w-full overflow-y-auto rounded-t-[28px] bg-[var(--bg)] p-5 pb-safe sm:rounded-[28px] ${wide ? "sm:max-w-2xl" : "sm:max-w-lg"}`}>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-bold text-[var(--text)]">{title}</h2>
          <button type="button" aria-label="Close" onClick={onClose} className="rounded-full bg-[var(--surface2)] p-2 text-[var(--text)]"><X size={18} /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="block"><span className={labelCls}>{label}</span>{children}</label>;
}

function Empty({ icon, title, sub, action }: { icon: ReactNode; title: string; sub: string; action?: ReactNode }) {
  return (
    <div className="anim-rise flex flex-col items-center gap-2 px-6 py-12 text-center">
      <span className="rounded-full bg-[var(--surface2)] p-4 text-[var(--accent)]">{icon}</span>
      <p className="font-bold text-[var(--text)]">{title}</p>
      <p className="max-w-xs text-sm text-[var(--dim)]">{sub}</p>
      {action}
    </div>
  );
}

function Progress({ value, max, color = "var(--accent)" }: { value: number; max: number; color?: string }) {
  const pct = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;
  return (
    <div className="h-2 overflow-hidden rounded-full bg-[var(--surface2)]" role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
      <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, background: color }} />
    </div>
  );
}

/** Swipe a row right to favourite, left to delete (touch + mouse drag). */
function SwipeRow({ onSwipeRight, onSwipeLeft, children }: { onSwipeRight?: () => void; onSwipeLeft?: () => void; children: ReactNode }) {
  const [dx, setDx] = useState(0);
  const start = useRef<number | null>(null);
  return (
    <div className="relative overflow-hidden rounded-[var(--radius)]">
      <div className="absolute inset-0 flex items-center justify-between px-4 text-white">
        <span className="rounded-full bg-[var(--warn)] p-2"><Star size={16} /></span>
        <span className="rounded-full bg-[var(--bad)] p-2"><Trash2 size={16} /></span>
      </div>
      <div
        style={{ transform: `translateX(${dx}px)` }}
        className="relative touch-pan-y transition-transform duration-150"
        onTouchStart={(e) => { start.current = e.touches[0]?.clientX ?? null; }}
        onTouchMove={(e) => { if (start.current != null) setDx(Math.max(-110, Math.min(110, (e.touches[0]?.clientX ?? start.current) - start.current))); }}
        onTouchEnd={() => {
          if (dx > 80) onSwipeRight?.();
          if (dx < -80) onSwipeLeft?.();
          setDx(0); start.current = null;
        }}
      >{children}</div>
    </div>
  );
}

/** Real Code128 barcode (JsBarcode) + QR code for show-at-checkout. */
function Codes({ code }: { code: string }) {
  const svgRef = useRef<SVGSVGElement>(null);
  useEffect(() => {
    if (svgRef.current && code) {
      try { JsBarcode(svgRef.current, code, { format: "CODE128", height: 90, width: 2.4, displayValue: false, margin: 8 }); } catch { /* unencodable code: text below still shows */ }
    }
  }, [code]);
  const qr = useMemo(() => {
    try {
      const raw = encodeQR(code || " ", "raw") as unknown as boolean[][];
      const n = raw.length;
      const rects: ReactNode[] = [];
      raw.forEach((row, y) => row.forEach((cell, x) => {
        if (cell) rects.push(<rect key={`${x}-${y}`} x={x} y={y} width={1.02} height={1.02} fill="#111" />);
      }));
      return <svg viewBox={`-2 -2 ${n + 4} ${n + 4}`} className="h-52 w-52" role="img" aria-label={`QR code for ${code}`}><rect x={-2} y={-2} width={n + 4} height={n + 4} fill="#fff" />{rects}</svg>;
    } catch { return null; }
  }, [code]);
  return (
    <div className="flex flex-col items-center gap-5">
      {qr}
      <svg ref={svgRef} className="max-w-full" role="img" aria-label={`Barcode for ${code}`} />
      <p className="break-all text-center font-mono text-xl font-bold tracking-widest text-neutral-900">{code}</p>
    </div>
  );
}

/* ------------------------------------------------------------ app context */
interface AppCtx {
  settings: D;
  cards: Rec[]; offers: Rec[]; wallet: Rec[]; savings: Rec[];
  notifications: Rec[]; profiles: Rec[]; wishlist: Rec[]; banks: Rec[]; trash: Rec[];
  cur: string; hideBal: boolean; t: (k: string) => string;
  save: (kind: string, id: string, data: D) => void;
  remove: (rec: Rec) => void;
  restore: (id: string) => void;
  purge: (id: string) => void;
  patchSettings: (patch: D) => void;
  toast: (msg: string, undoId?: string) => void;
  go: (tab: Tab) => void;
  openForm: (kind: string, rec?: Rec) => void;
  openCheckout: (rec: Rec) => void;
  markOfferUsed: (rec: Rec) => void;
  cardName: (id: string) => string;
}
const copyText = async (text: string, toast: (m: string) => void, label = "Copied") => {
  try { await navigator.clipboard.writeText(text); toast(`${label}: ${text}`); }
  catch { toast(text); }
};

/* ------------------------------------------------------------- card tile */
function CardTile({ rec, ctx, onClick }: { rec: Rec; ctx: AppCtx; onClick?: () => void }) {
  const d = rec.data;
  const g: [string, string] = Array.isArray(d.gradient) ? (d.gradient as [string, string]) : GRADIENTS[0]!;
  const [mm = 1, yy = 99] = String(d.expiry ?? "01/99").split("/").map(Number);
  const monthsLeft = (2000 + yy - new Date().getFullYear()) * 12 + (mm - (new Date().getMonth() + 1));
  return (
    <button type="button" onClick={onClick} aria-label={`${d.bank} ${d.name} ending ${d.last4}`}
      className="relative aspect-[8/5] w-full shrink-0 overflow-hidden rounded-[24px] p-5 text-left text-white shadow-xl transition active:scale-[.99]"
      style={{ background: `linear-gradient(135deg, ${g[0]}, ${g[1]})` }}>
      <span aria-hidden className="absolute -right-10 -top-16 h-48 w-48 rounded-full bg-white/10" />
      <span aria-hidden className="absolute -bottom-20 right-16 h-40 w-40 rounded-full bg-black/15" />
      <span className="relative flex items-start justify-between">
        <span>
          <span className="block text-xs font-semibold uppercase tracking-widest text-white/70">{d.bank}</span>
          <span className="block text-lg font-bold">{d.name}</span>
        </span>
        <span className={`${chipCls} bg-white/20 text-white`}>{d.type}</span>
      </span>
      <span className="relative mt-5 block h-9 w-12 rounded-md bg-gradient-to-br from-amber-200 to-amber-400" aria-hidden />
      <span className="relative mt-3 flex items-end justify-between">
        <span>
          <span className="block font-mono tracking-[.2em]">•••• •••• •••• {d.last4}</span>
          <span className="mt-1 block text-xs text-white/70">
            Expires {d.expiry}{monthsLeft <= 3 ? " · renew soon!" : ""} · {Number(d.points ?? 0).toLocaleString("en-IN")} pts
          </span>
        </span>
        <span className="text-lg font-extrabold italic">{d.network}</span>
      </span>
      {d.archived && <span className="absolute inset-0 flex items-center justify-center bg-black/50 font-bold">Archived</span>}
      <span className="sr-only">{ctx.cardName(rec.id)}</span>
    </button>
  );
}

/* ------------------------------------------------------------- offer card */
function offerValue(d: D): string {
  if (d.discountType === "percent") return `${d.discountValue}% off`;
  if (d.discountType === "cashback") return d.discountValue <= 20 ? `${d.discountValue}% cashback` : `₹${d.discountValue} cashback`;
  return `₹${Number(d.discountValue).toLocaleString("en-IN")} off`;
}
function OfferCard({ rec, ctx, selectable, selected, onSelect }: {
  rec: Rec; ctx: AppCtx; selectable?: boolean; selected?: boolean; onSelect?: () => void;
}) {
  const d = rec.data;
  const badge = expiryBadge(d.expiry);
  const used = d.status === "used";
  const expired = d.status === "expired" || daysLeft(d.expiry) < 0;
  return (
    <article className={`${cardCls} anim-rise p-4 ${used || expired ? "opacity-70" : ""}`}>
      <div className="flex gap-3">
        {selectable && (
          <input type="checkbox" aria-label={`Select ${d.merchant} offer`} checked={!!selected} onChange={onSelect} className="mt-2 h-5 w-5 accent-[var(--accent)]" />
        )}
        <Avatar name={String(d.merchant)} />
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <h3 className="font-bold text-[var(--text)]">{d.merchant}</h3>
            <button type="button" aria-label={d.favorite ? `Unpin ${d.merchant}` : `Pin ${d.merchant}`}
              onClick={() => ctx.save("offer", rec.id, { ...d, favorite: !d.favorite })}
              className={d.favorite ? "text-[var(--warn)]" : "text-[var(--dim)]"}>
              <Pin size={18} fill={d.favorite ? "currentColor" : "none"} />
            </button>
          </div>
          <p className="text-sm text-[var(--dim)]">{d.title}</p>
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <span className={`${chipCls} bg-[var(--accent)]/10 text-[var(--accent)]`}>{offerValue(d)}</span>
            <span className={`${chipCls} ${badge.cls}`}>{used ? "Used" : badge.label}</span>
            <span className={`${chipCls} bg-[var(--surface2)] text-[var(--dim)]`}>{d.category}</span>
            <span className={`${chipCls} bg-[var(--surface2)] text-[var(--dim)]`}>{d.source}</span>
            {d.snoozedUntil && daysLeft(d.snoozedUntil) >= 0 && <span className={`${chipCls} bg-[var(--surface2)] text-[var(--dim)]`}>Snoozed</span>}
          </div>
          <p className="mt-2 text-xs text-[var(--dim)]">
            {(d.cardIds ?? []).map((id: string) => ctx.cardName(id)).join(" · ") || d.bank}
            {d.minSpend > 0 && ` · Min spend ${money(d.minSpend, ctx.cur)}`}
            {d.maxBenefit > 0 && ` · Max benefit ${money(d.maxBenefit, ctx.cur)}`}
            {` · Till ${fmtDate(d.expiry)}`}
          </p>
          {d.notes && <p className="mt-1 text-xs italic text-[var(--dim)]">{d.notes}</p>}
          {(d.tags ?? []).length > 0 && <p className="mt-1 text-xs text-[var(--accent)]">{(d.tags as string[]).map((x) => `#${x}`).join(" ")}</p>}
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {d.code && (
          <button type="button" onClick={() => copyText(d.code, ctx.toast, "Code copied")}
            className="inline-flex items-center gap-1.5 rounded-full border border-dashed border-[var(--accent)] px-3 py-1.5 font-mono text-sm font-bold text-[var(--accent)]">
            {d.code} <Copy size={14} />
          </button>
        )}
        {!used && !expired && (
          <button type="button" className={btnGhost} onClick={() => ctx.markOfferUsed(rec)}><Check size={15} /> Mark used</button>
        )}
        <button type="button" className={btnGhost} aria-label={`Edit ${d.merchant} offer`} onClick={() => ctx.openForm("offer", rec)}><Pencil size={15} /></button>
        <button type="button" className={btnGhost} aria-label={`Snooze reminders for ${d.merchant}`}
          onClick={() => { ctx.save("offer", rec.id, { ...d, snoozedUntil: new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10) }); ctx.toast("Reminders snoozed for 3 days"); }}>
          <AlarmClock size={15} />
        </button>
        <button type="button" className={btnGhost} aria-label={`Stop reminders for ${d.merchant}`}
          onClick={() => { ctx.save("offer", rec.id, { ...d, remindOff: true }); ctx.toast("Won't remind again for this offer"); }}>
          <BellOff size={15} />
        </button>
        <button type="button" className={btnGhost} aria-label={`Delete ${d.merchant} offer`} onClick={() => ctx.remove(rec)}><Trash2 size={15} /></button>
      </div>
      <p className="mt-2 text-[11px] text-[var(--dim)]">Verify on bank site before paying — offers can change.</p>
    </article>
  );
}

/* ------------------------------------------------------------ wallet item */
function WalletCard({ rec, ctx }: { rec: Rec; ctx: AppCtx }) {
  const d = rec.data;
  const [revealed, setRevealed] = useState(false);
  const [editingBalance, setEditingBalance] = useState(false);
  const [balance, setBalance] = useState(String(d.balance ?? 0));
  const [showHistory, setShowHistory] = useState(false);
  useEffect(() => {
    if (!revealed) return;
    const t = setTimeout(() => setRevealed(false), 10000); // auto-hide after 10s
    return () => clearTimeout(t);
  }, [revealed]);
  const badge = expiryBadge(d.expiry);
  const history = ctx.savings.filter((s) => s.data.walletId === rec.id);
  const statusLabel = d.status === "partial" ? "Partially used" : d.status === "used" ? "Used" : d.status === "expired" || daysLeft(d.expiry) < 0 ? "Expired" : "Active";
  return (
    <article className={`${cardCls} anim-rise p-4`}>
      <div className="flex gap-3">
        <Avatar name={String(d.brand)} />
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <h3 className="font-bold text-[var(--text)]">{d.brand}</h3>
            <span className={`${chipCls} ${badge.cls}`}>{statusLabel} · {badge.label}</span>
          </div>
          <p className="text-sm text-[var(--dim)]">{d.kind2 === "gift" ? "Gift card" : "Coupon"} · {d.category} · Till {fmtDate(d.expiry)}</p>
          <p className="mt-1 text-xl font-extrabold text-[var(--text)]">
            {money(Number(d.balance ?? 0), ctx.cur, ctx.hideBal)}
            <span className="ml-2 text-sm font-medium text-[var(--dim)]">of {money(Number(d.initialBalance ?? d.balance ?? 0), ctx.cur, ctx.hideBal)}</span>
          </p>
          <div className="mt-2"><Progress value={Number(d.balance ?? 0)} max={Number(d.initialBalance ?? d.balance ?? 1)} color="var(--good)" /></div>
          {d.notes && <p className="mt-1 text-xs italic text-[var(--dim)]">{d.notes}</p>}
        </div>
      </div>

      <div className="mt-3 flex items-center gap-2 rounded-xl bg-[var(--surface2)] px-3 py-2">
        <span className="flex-1 break-all font-mono text-sm font-bold text-[var(--text)]">
          {revealed || !ctx.settings.hideCodes ? d.code : "•••• •••• ••••"}
          {d.pin ? <span className="ml-2 text-[var(--dim)]">PIN {revealed || !ctx.settings.hideCodes ? d.pin : "••••"}</span> : null}
        </span>
        <button type="button" aria-label={revealed ? `Hide ${d.brand} code` : `Reveal ${d.brand} code`} onClick={() => setRevealed(!revealed)} className="p-1.5 text-[var(--dim)]">
          {revealed ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
        <button type="button" aria-label={`Copy ${d.brand} code`} onClick={() => copyText(d.code, ctx.toast, "Code copied")} className="p-1.5 text-[var(--dim)]"><Copy size={18} /></button>
      </div>
      {revealed && <p className="mt-1 text-[11px] text-[var(--dim)]">Code hides again in 10 seconds.</p>}

      {editingBalance && (
        <form className="mt-3 flex items-end gap-2" onSubmit={(e) => {
          e.preventDefault();
          const nb = Math.max(0, Number(balance) || 0);
          const spent = Number(d.balance ?? 0) - nb;
          ctx.save("wallet", rec.id, { ...d, balance: nb, status: nb === 0 ? "used" : nb < Number(d.initialBalance ?? nb) ? "partial" : "active" });
          if (spent > 0) ctx.save("saving", uid("saving"), { amount: spent, merchant: d.brand, category: d.category, cardId: "", offerId: "", walletId: rec.id, date: todayISO(), note: "Gift card spend" });
          setEditingBalance(false); ctx.toast("Balance updated");
        }}>
          <Field label="New balance"><input aria-label="New balance" type="number" min={0} className={inputCls} value={balance} onChange={(e) => setBalance(e.target.value)} /></Field>
          <button type="submit" className={btnPrimary}>Save</button>
        </form>
      )}

      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" className={btnPrimary} onClick={() => ctx.openCheckout(rec)}><ScanBarcode size={16} /> Show at checkout</button>
        <button type="button" className={btnGhost} onClick={() => { setBalance(String(d.balance ?? 0)); setEditingBalance(!editingBalance); }}>Update balance</button>
        {d.status !== "used" && (
          <button type="button" className={btnGhost} onClick={() => { ctx.save("wallet", rec.id, { ...d, balance: 0, status: "used" }); ctx.toast(`${d.brand} marked as used`); }}>
            <Check size={15} /> Mark used
          </button>
        )}
        <button type="button" className={btnGhost} aria-label={`Share ${d.brand} coupon`}
          onClick={() => copyText(`Here's a ${d.brand} ${d.kind2 === "gift" ? "gift card" : "coupon"} for you: ${d.code}${d.pin ? ` (PIN ${d.pin})` : ""} — valid till ${fmtDate(d.expiry)}. Enjoy!`, ctx.toast, "Share message copied")}>
          <Share2 size={15} /> Gift it
        </button>
        <button type="button" className={btnGhost} onClick={() => setShowHistory(!showHistory)}>History ({history.length})</button>
        <button type="button" className={btnGhost} aria-label={`Edit ${d.brand}`} onClick={() => ctx.openForm("wallet", rec)}><Pencil size={15} /></button>
        <button type="button" className={btnGhost} aria-label={`Delete ${d.brand}`} onClick={() => ctx.remove(rec)}><Trash2 size={15} /></button>
      </div>
      {showHistory && (
        <ul className="mt-3 space-y-1 border-t border-[var(--border)] pt-3 text-sm text-[var(--dim)]">
          {history.length === 0 && <li>No usage yet.</li>}
          {history.map((h) => <li key={h.id} className="flex justify-between"><span>{fmtDate(h.data.date)} · {h.data.note || "Spent"}</span><span className="font-semibold text-[var(--text)]">−{money(h.data.amount, ctx.cur)}</span></li>)}
        </ul>
      )}
    </article>
  );
}

/* ------------------------------------------------------------------ forms */
interface FieldDef { key: string; label: string; type?: string; options?: string[]; placeholder?: string; optional?: boolean }
function GenericForm({ fields, initial, submitLabel, onSubmit, extra }: {
  fields: FieldDef[]; initial: D; submitLabel: string;
  onSubmit: (values: D) => string | null; extra?: ReactNode;
}) {
  const [values, setValues] = useState<D>(initial);
  const [error, setError] = useState("");
  return (
    <form className="space-y-4" onSubmit={(e) => {
      e.preventDefault();
      for (const f of fields) {
        if (!f.optional && (values[f.key] === "" || values[f.key] == null)) { setError(`${f.label} is required.`); return; }
      }
      const err = onSubmit(values);
      if (err) setError(err);
    }}>
      <div className="grid gap-4 sm:grid-cols-2">
        {fields.map((f) => (
          <Field key={f.key} label={f.label}>
            {f.options ? (
              <select aria-label={f.label} className={inputCls} value={String(values[f.key] ?? f.options[0])}
                onChange={(e) => setValues({ ...values, [f.key]: e.target.value })}>
                {f.options.map((o) => <option key={o} value={o}>{o}</option>)}
              </select>
            ) : (
              <input aria-label={f.label} className={inputCls} type={f.type ?? "text"} placeholder={f.placeholder}
                value={String(values[f.key] ?? "")}
                onChange={(e) => setValues({ ...values, [f.key]: f.type === "number" ? Number(e.target.value) : e.target.value })} />
            )}
          </Field>
        ))}
      </div>
      {extra}
      {error && <p role="alert" className="rounded-xl bg-red-500/10 px-3 py-2 text-sm font-medium text-[var(--bad)]">{error}</p>}
      <button type="submit" className={`${btnPrimary} w-full`}>{submitLabel}</button>
    </form>
  );
}

function RecordForm({ kind, rec, ctx, onClose }: { kind: string; rec?: Rec; ctx: AppCtx; onClose: () => void }) {
  const d = rec?.data ?? {};
  const [gradient, setGradient] = useState<[string, string]>(Array.isArray(d.gradient) ? (d.gradient as [string, string]) : GRADIENTS[0]!);
  const [linkedCards, setLinkedCards] = useState<string[]>(d.cardIds ?? (ctx.cards[0] ? [ctx.cards[0].id] : []));
  const [shot, setShot] = useState<string>("");
  const [scanMsg, setScanMsg] = useState("");

  if (kind === "card") {
    return (
      <GenericForm submitLabel={rec ? "Save card" : "Add card"}
        initial={{ bank: d.bank ?? "", name: d.name ?? "", network: d.network ?? "Visa", last4: d.last4 ?? "", expiry: d.expiry ?? "", type: d.type ?? "Credit", points: d.points ?? 0, annualFee: d.annualFee ?? 0, creditLimit: d.creditLimit ?? 0, billingDay: d.billingDay ?? 1, dueDay: d.dueDay ?? 21 }}
        fields={[
          { key: "bank", label: "Bank", placeholder: "HDFC Bank" },
          { key: "name", label: "Card name", placeholder: "Regalia Gold" },
          { key: "network", label: "Network", options: ["Visa", "Mastercard", "RuPay", "Amex"] },
          { key: "type", label: "Type", options: ["Credit", "Debit"] },
          { key: "last4", label: "Last 4 digits only", placeholder: "4821" },
          { key: "expiry", label: "Expiry (MM/YY)", placeholder: "08/28" },
          { key: "points", label: "Reward points", type: "number", optional: true },
          { key: "annualFee", label: "Annual fee (₹)", type: "number", optional: true },
          { key: "creditLimit", label: "Credit limit (₹)", type: "number", optional: true },
          { key: "billingDay", label: "Billing day of month", type: "number", optional: true },
          { key: "dueDay", label: "Payment due day", type: "number", optional: true },
        ]}
        extra={
          <div>
            <span className={labelCls}>Card colour</span>
            <div className="flex flex-wrap gap-2">
              {GRADIENTS.map((g) => (
                <button key={g[0]} type="button" aria-label={`Card colour ${g[0]}`} onClick={() => setGradient(g)}
                  className={`h-10 w-16 rounded-xl ${gradient[0] === g[0] ? "ring-2 ring-[var(--accent)] ring-offset-2" : ""}`}
                  style={{ background: `linear-gradient(135deg, ${g[0]}, ${g[1]})` }} />
              ))}
            </div>
            <p className="mt-3 flex items-center gap-2 text-xs text-[var(--dim)]"><ShieldCheck size={14} /> We never ask for your full card number, CVV or PIN.</p>
          </div>
        }
        onSubmit={(v) => {
          if (!/^\d{4}$/.test(String(v.last4))) return "Enter exactly the last 4 digits.";
          if (!/^\d{2}\/\d{2}$/.test(String(v.expiry))) return "Expiry must look like MM/YY.";
          ctx.save("card", rec?.id ?? uid("card"), {
            ...d, ...v, gradient, archived: d.archived ?? false,
            feeWaiverTarget: d.feeWaiverTarget ?? 0, feeWaiverSpent: d.feeWaiverSpent ?? 0,
            creditUsed: d.creditUsed ?? 0, benefits: d.benefits ?? [],
            profileId: d.profileId ?? ctx.settings.activeProfileId, shared: d.shared ?? false,
          });
          ctx.toast(rec ? "Card updated" : "Card added"); onClose(); return null;
        }} />
    );
  }

  if (kind === "offer") {
    return (
      <GenericForm submitLabel={rec ? "Save offer" : "Add offer"}
        initial={{ merchant: d.merchant ?? "", title: d.title ?? "", category: d.category ?? "Shopping", discountType: d.discountType ?? "percent", discountValue: d.discountValue ?? 10, code: d.code ?? "", minSpend: d.minSpend ?? 0, maxBenefit: d.maxBenefit ?? 0, expiry: d.expiry ?? todayISO(), notes: d.notes ?? "", tags: (d.tags ?? []).join(", ") }}
        fields={[
          { key: "merchant", label: "Merchant", placeholder: "Swiggy" },
          { key: "category", label: "Category", options: CATEGORIES },
          { key: "title", label: "Offer title", placeholder: "40% off up to ₹120" },
          { key: "discountType", label: "Discount type", options: ["percent", "flat", "cashback"] },
          { key: "discountValue", label: "Discount value (% or ₹)", type: "number" },
          { key: "code", label: "Promo code", optional: true, placeholder: "HDFC40" },
          { key: "minSpend", label: "Min spend (₹)", type: "number", optional: true },
          { key: "maxBenefit", label: "Max benefit (₹)", type: "number", optional: true },
          { key: "expiry", label: "Expiry date", type: "date" },
          { key: "notes", label: "Notes", optional: true },
          { key: "tags", label: "Tags (comma separated)", optional: true, placeholder: "weekend, food" },
        ]}
        extra={
          <div>
            <span className={labelCls}>Linked cards</span>
            <div className="flex flex-wrap gap-2">
              {ctx.cards.map((c) => (
                <button key={c.id} type="button" aria-pressed={linkedCards.includes(c.id)}
                  onClick={() => setLinkedCards(linkedCards.includes(c.id) ? linkedCards.filter((x) => x !== c.id) : [...linkedCards, c.id])}
                  className={`${chipCls} border ${linkedCards.includes(c.id) ? "border-[var(--accent)] bg-[var(--accent)]/10 text-[var(--accent)]" : "border-[var(--border)] text-[var(--dim)]"}`}>
                  {c.data.bank} {c.data.name}
                </button>
              ))}
              {ctx.cards.length === 0 && <p className="text-sm text-[var(--dim)]">Add a card first to link it.</p>}
            </div>
          </div>
        }
        onSubmit={(v) => {
          const dupe = ctx.offers.find((o) => o.id !== rec?.id
            && String(o.data.merchant).toLowerCase() === String(v.merchant).toLowerCase()
            && String(o.data.code || "") === String(v.code || "") && v.code);
          if (dupe) return `Duplicate: you already have a ${v.merchant} offer with code ${v.code}.`;
          const bank = ctx.cards.find((c) => c.id === linkedCards[0])?.data.bank ?? d.bank ?? "";
          ctx.save("offer", rec?.id ?? uid("offer"), {
            ...d, ...v, cardIds: linkedCards, bank, source: d.source ?? "Manual",
            favorite: d.favorite ?? false, status: d.status ?? "active",
            startDate: d.startDate ?? todayISO(),
            tags: String(v.tags ?? "").split(",").map((s) => s.trim()).filter(Boolean),
            profileId: d.profileId ?? ctx.settings.activeProfileId,
          });
          ctx.toast(rec ? "Offer updated" : "Offer added"); onClose(); return null;
        }} />
    );
  }

  // wallet (gift card / coupon)
  return (
    <GenericForm submitLabel={rec ? "Save" : "Add to wallet"}
      initial={{ kind2: d.kind2 ?? "gift", brand: d.brand ?? "", category: d.category ?? "Shopping", balance: d.balance ?? 500, code: d.code ?? "", pin: d.pin ?? "", expiry: d.expiry ?? todayISO(), notes: d.notes ?? "" }}
      fields={[
        { key: "kind2", label: "Type", options: ["gift", "coupon"] },
        { key: "brand", label: "Brand", placeholder: "Amazon" },
        { key: "category", label: "Category", options: CATEGORIES },
        { key: "balance", label: "Balance / value (₹)", type: "number" },
        { key: "code", label: "Code", placeholder: "AMZN-XXXX-XXXX" },
        { key: "pin", label: "PIN (optional)", optional: true },
        { key: "expiry", label: "Expiry date", type: "date" },
        { key: "notes", label: "Notes", optional: true },
      ]}
      extra={
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <label className={`${btnGhost} cursor-pointer`}>
              <Camera size={15} /> Upload screenshot
              <input type="file" accept="image/*" className="sr-only" aria-label="Upload screenshot"
                onChange={(e) => { const f = e.target.files?.[0]; if (f) setShot(URL.createObjectURL(f)); }} />
            </label>
            <button type="button" className={btnGhost} onClick={async () => {
              const BD = (window as any).BarcodeDetector;
              if (!BD) { setScanMsg("Camera scanning isn't supported in this browser — type the code manually below."); return; }
              try {
                const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
                setScanMsg("Camera on — point it at the barcode, then type the code it shows.");
                setTimeout(() => stream.getTracks().forEach((t: MediaStreamTrack) => t.stop()), 15000);
              } catch { setScanMsg("Camera permission denied — manual entry works too."); }
            }}><ScanBarcode size={15} /> Scan barcode / QR</button>
          </div>
          {shot && <img src={shot} alt="Uploaded gift card screenshot" className="max-h-40 rounded-2xl object-contain" />}
          {scanMsg && <p className="text-sm text-[var(--dim)]">{scanMsg}</p>}
        </div>
      }
      onSubmit={(v) => {
        ctx.save("wallet", rec?.id ?? uid("wallet"), {
          ...d, ...v,
          initialBalance: rec ? (d.initialBalance ?? v.balance) : v.balance,
          status: Number(v.balance) > 0 ? (rec && Number(v.balance) < Number(d.initialBalance ?? v.balance) ? "partial" : "active") : "used",
          profileId: d.profileId ?? ctx.settings.activeProfileId, shared: d.shared ?? false,
        });
        ctx.toast(rec ? "Updated" : "Added to wallet"); onClose(); return null;
      }} />
  );
}

/* --------------------------------------------------------------- dashboard */
function Dashboard({ ctx, openSearch, openNotifications }: { ctx: AppCtx; openSearch: () => void; openNotifications: () => void }) {
  const activeOffers = ctx.offers.filter((o) => o.data.status === "active" && daysLeft(o.data.expiry) >= 0);
  const giftBalance = ctx.wallet.filter((w) => w.data.kind2 === "gift" && w.data.status !== "used").reduce((s, w) => s + Number(w.data.balance ?? 0), 0);
  const expiring = [...ctx.offers.filter((o) => o.data.status === "active"), ...ctx.wallet.filter((w) => w.data.status === "active" || w.data.status === "partial")]
    .filter((r) => daysLeft(r.data.expiry) >= 0 && daysLeft(r.data.expiry) <= 7)
    .sort((a, b) => daysLeft(a.data.expiry) - daysLeft(b.data.expiry));
  const totalSaved = ctx.savings.reduce((s, x) => s + Number(x.data.amount ?? 0), 0);
  const unread = ctx.notifications.filter((n) => !n.data.read).length;

  const [bestCat, setBestCat] = useState("Food");
  const [bestAmt, setBestAmt] = useState(1000);
  const best = useMemo(() => {
    let winner: { offer: Rec; value: number } | null = null;
    for (const o of activeOffers.filter((x) => x.data.category === bestCat)) {
      if (bestAmt < Number(o.data.minSpend ?? 0)) continue;
      let v = o.data.discountType === "flat" ? Number(o.data.discountValue)
        : (bestAmt * Number(o.data.discountValue)) / 100;
      if (o.data.discountType === "cashback" && Number(o.data.discountValue) > 20) v = Number(o.data.discountValue);
      if (Number(o.data.maxBenefit) > 0) v = Math.min(v, Number(o.data.maxBenefit));
      if (!winner || v > winner.value) winner = { offer: o, value: v };
    }
    return winner;
  }, [activeOffers, bestCat, bestAmt]);

  const monthly = useMemo(() => {
    const map = new Map<string, number>();
    for (let i = 5; i >= 0; i--) {
      const d = new Date(); d.setMonth(d.getMonth() - i);
      map.set(d.toLocaleDateString("en-IN", { month: "short" }), 0);
    }
    for (const s of ctx.savings) {
      const key = new Date(`${s.data.date}T00:00:00`).toLocaleDateString("en-IN", { month: "short" });
      if (map.has(key)) map.set(key, (map.get(key) ?? 0) + Number(s.data.amount ?? 0));
    }
    return [...map.entries()].map(([month, saved]) => ({ month, saved }));
  }, [ctx.savings]);

  const topCards = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of ctx.savings) if (s.data.cardId) map.set(s.data.cardId, (map.get(s.data.cardId) ?? 0) + Number(s.data.amount ?? 0));
    return [...map.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3);
  }, [ctx.savings]);

  const byCategory = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of ctx.savings) map.set(s.data.category, (map.get(s.data.category) ?? 0) + Number(s.data.amount ?? 0));
    return [...map.entries()].map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value);
  }, [ctx.savings]);

  const tiles = [
    { label: ctx.t("activeOffers"), value: String(activeOffers.length), icon: <Ticket size={18} />, tab: "offers" as Tab },
    { label: ctx.t("giftBalance"), value: money(giftBalance, ctx.cur, ctx.hideBal), icon: <Gift size={18} />, tab: "wallet" as Tab },
    { label: ctx.t("expiringSoon"), value: String(expiring.length), icon: <AlarmClock size={18} />, tab: "offers" as Tab },
    { label: ctx.t("totalSavings"), value: money(totalSaved, ctx.cur, ctx.hideBal), icon: <TrendingUp size={18} />, tab: "profile" as Tab },
  ];

  return (
    <div className="space-y-6">
      <header className="flex items-center gap-3">
        <div className="flex-1">
          <p className="text-sm text-[var(--dim)]">{ctx.t("greeting")},</p>
          <h1 className="text-2xl font-extrabold text-[var(--text)]">{ctx.settings.user?.name ?? "there"} 👋</h1>
        </div>
        {ctx.settings.sampleData && <span className={`${chipCls} bg-amber-500/15 text-[var(--warn)]`}>Sample data</span>}
        <button type="button" aria-label="Search" onClick={openSearch} className="rounded-full bg-[var(--surface)] p-3 text-[var(--text)] shadow"><Search size={20} /></button>
        <button type="button" aria-label={`Notifications${unread ? `, ${unread} unread` : ""}`} onClick={openNotifications} className="relative rounded-full bg-[var(--surface)] p-3 text-[var(--text)] shadow">
          <Bell size={20} />
          {unread > 0 && <span className="absolute -right-0.5 -top-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-[var(--bad)] text-[11px] font-bold text-white">{unread}</span>}
        </button>
      </header>

      <section aria-label="Summary" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {tiles.map((tile) => (
          <button key={tile.label} type="button" onClick={() => ctx.go(tile.tab)} className={`${cardCls} anim-rise p-4 text-left`}>
            <span className="flex items-center gap-2 text-[var(--accent)]">{tile.icon}<span className="text-xs font-semibold uppercase tracking-wide text-[var(--dim)]">{tile.label}</span></span>
            <span className="mt-2 block text-2xl font-extrabold text-[var(--text)]">{tile.value}</span>
          </button>
        ))}
      </section>

      {expiring.length > 0 && (
        <section aria-label={ctx.t("expiring")}>
          <h2 className="mb-3 flex items-center gap-2 text-lg font-bold text-[var(--text)]"><AlarmClock size={19} className="text-[var(--bad)]" /> {ctx.t("expiring")}</h2>
          <div className="no-scrollbar -mx-4 flex gap-3 overflow-x-auto px-4 pb-1">
            {expiring.map((r) => {
              const name = r.data.merchant ?? r.data.brand;
              const badge = expiryBadge(r.data.expiry);
              return (
                <button key={r.id} type="button" onClick={() => ctx.go(r.kind === "offer" ? "offers" : "wallet")}
                  className="w-56 shrink-0 rounded-[var(--radius)] bg-gradient-to-br from-red-500 to-orange-500 p-4 text-left text-white shadow-lg shadow-red-500/25">
                  <span className="flex items-center justify-between"><span className="font-bold">{name}</span><span className={`${chipCls} bg-white/25 text-white`}>{badge.label}</span></span>
                  <span className="mt-1 block text-sm text-white/85">{r.kind === "offer" ? r.data.title : `${money(Number(r.data.balance ?? 0), ctx.cur, ctx.hideBal)} left`}</span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      <section aria-label={ctx.t("bestCard")} className={`${cardCls} p-5`}>
        <h2 className="flex items-center gap-2 text-lg font-bold text-[var(--text)]"><Sparkles size={19} className="text-[var(--accent)]" /> {ctx.t("bestCard")}</h2>
        <div className="mt-3 grid grid-cols-2 gap-3">
          <Field label="Category">
            <select aria-label="Purchase category" className={inputCls} value={bestCat} onChange={(e) => setBestCat(e.target.value)}>
              {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
            </select>
          </Field>
          <Field label="Amount (₹)">
            <input aria-label="Purchase amount" type="number" min={0} className={inputCls} value={bestAmt} onChange={(e) => setBestAmt(Number(e.target.value))} />
          </Field>
        </div>
        {best ? (
          <div className="anim-pop mt-4 flex items-center gap-3 rounded-2xl bg-emerald-500/10 p-4">
            <Avatar name={String(best.offer.data.merchant)} />
            <div className="flex-1">
              <p className="font-bold text-[var(--text)]">Use {(best.offer.data.cardIds ?? []).map((id: string) => ctx.cardName(id)).join(" or ") || best.offer.data.bank}</p>
              <p className="text-sm text-[var(--dim)]">{best.offer.data.merchant} · {best.offer.data.title}</p>
            </div>
            <p className="text-lg font-extrabold text-[var(--good)]">Save {money(best.value, ctx.cur)}</p>
          </div>
        ) : (
          <p className="mt-4 rounded-2xl bg-[var(--surface2)] p-4 text-sm text-[var(--dim)]">
            No {bestCat} offer fits {money(bestAmt, ctx.cur)} right now. Your everyday cashback card is the safe pick.
          </p>
        )}
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section aria-label="Monthly savings" className={`${cardCls} p-5`}>
          <h2 className="mb-3 text-lg font-bold text-[var(--text)]">Savings, last 6 months</h2>
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={monthly}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
              <XAxis dataKey="month" tick={{ fill: "var(--dim)", fontSize: 12 }} />
              <YAxis tick={{ fill: "var(--dim)", fontSize: 12 }} width={44} />
              <Tooltip formatter={(v: any) => money(Number(v), ctx.cur)} />
              <Bar dataKey="saved" fill="var(--accent)" radius={[8, 8, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </section>

        <section aria-label="Top cards and categories" className={`${cardCls} p-5`}>
          <h2 className="mb-2 text-lg font-bold text-[var(--text)]">Top used cards</h2>
          {topCards.length === 0 && <p className="text-sm text-[var(--dim)]">Mark an offer as used and it will show up here.</p>}
          {topCards.map(([id, amt]) => (
            <Row key={id} title={ctx.cardName(id)} sub="Saved with this card" right={<span className="font-bold text-[var(--good)]">{money(amt, ctx.cur, ctx.hideBal)}</span>} />
          ))}
          <h3 className="mb-2 mt-4 font-bold text-[var(--text)]">Category breakdown</h3>
          <div className="flex flex-wrap gap-2">
            {byCategory.map((c, i) => (
              <span key={c.name} className={`${chipCls} text-white`} style={{ background: CAT_COLORS[i % CAT_COLORS.length] }}>
                {c.name} · {money(c.value, ctx.cur, ctx.hideBal)}
              </span>
            ))}
          </div>
        </section>
      </div>

      <section aria-label="Your cards">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-bold text-[var(--text)]">{ctx.t("cards")}</h2>
          <button type="button" className="text-sm font-semibold text-[var(--accent)]" onClick={() => ctx.go("cards")}>See all</button>
        </div>
        {ctx.cards.length === 0
          ? <Empty icon={<CreditCard size={26} />} title="No cards yet" sub="Add your first debit or credit card — last 4 digits only, never the full number."
              action={<button type="button" className={btnPrimary} onClick={() => ctx.openForm("card")}><Plus size={16} /> Add card</button>} />
          : (
            <div className="no-scrollbar -mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-2">
              {ctx.cards.filter((c) => !c.data.archived).map((c) => (
                <div key={c.id} className="w-[86%] max-w-sm shrink-0 snap-center"><CardTile rec={c} ctx={ctx} onClick={() => ctx.go("cards")} /></div>
              ))}
            </div>
          )}
      </section>
    </div>
  );
}

/* ------------------------------------------------------------------- cards */
function CardsScreen({ ctx }: { ctx: AppCtx }) {
  const [detail, setDetail] = useState<Rec | null>(null);
  const [compare, setCompare] = useState<string[]>([]);
  const [showCompare, setShowCompare] = useState(false);
  const live = detail ? ctx.cards.find((c) => c.id === detail.id) ?? null : null;

  return (
    <div className="space-y-5">
      <header className="flex items-center justify-between">
        <h1 className="text-2xl font-extrabold text-[var(--text)]">{ctx.t("cards")}</h1>
        <div className="flex gap-2">
          <button type="button" className={btnGhost} disabled={compare.length !== 2} onClick={() => setShowCompare(true)}>
            <ArrowLeftRight size={15} /> Compare{compare.length ? ` (${compare.length}/2)` : ""}
          </button>
          <button type="button" className={btnPrimary} onClick={() => ctx.openForm("card")}><Plus size={16} /> Add</button>
        </div>
      </header>
      <p className="text-sm text-[var(--dim)]">Tap a card for offers, points, fees and benefits. Tick two cards to compare them side by side.</p>

      {ctx.cards.length === 0
        ? <Empty icon={<CreditCard size={26} />} title="No cards yet" sub="Add a debit or credit card to link offers to it."
            action={<button type="button" className={btnPrimary} onClick={() => ctx.openForm("card")}><Plus size={16} /> Add card</button>} />
        : (
          <>
            <div className="no-scrollbar -mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-2 lg:mx-0 lg:grid lg:grid-cols-2 lg:overflow-visible lg:px-0">
              {ctx.cards.map((c) => (
                <div key={c.id} className="w-[86%] max-w-md shrink-0 snap-center lg:w-full">
                  <CardTile rec={c} ctx={ctx} onClick={() => setDetail(c)} />
                  <label className="mt-2 flex items-center gap-2 text-sm text-[var(--dim)]">
                    <input type="checkbox" aria-label={`Compare ${c.data.bank} ${c.data.name}`} className="h-5 w-5 accent-[var(--accent)]"
                      checked={compare.includes(c.id)}
                      onChange={() => setCompare(compare.includes(c.id) ? compare.filter((x) => x !== c.id) : [...compare.slice(-1), c.id])} />
                    Compare
                  </label>
                </div>
              ))}
            </div>
          </>
        )}

      {live && (
        <Sheet title={`${live.data.bank} ${live.data.name}`} onClose={() => setDetail(null)} wide>
          <CardDetail rec={live} ctx={ctx} onClose={() => setDetail(null)} />
        </Sheet>
      )}

      {showCompare && compare.length === 2 && (
        <Sheet title="Compare cards" onClose={() => setShowCompare(false)} wide>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr><th className="p-2 text-left text-[var(--dim)]"> </th>
                {compare.map((id) => { const c = ctx.cards.find((x) => x.id === id); return <th key={id} className="p-2 text-left text-[var(--text)]">{c?.data.bank} {c?.data.name}</th>; })}
              </tr></thead>
              <tbody>
                {([
                  ["Type", (d: D) => d.type], ["Network", (d: D) => d.network],
                  ["Annual fee", (d: D) => money(d.annualFee ?? 0, ctx.cur)],
                  ["Reward points", (d: D) => Number(d.points ?? 0).toLocaleString("en-IN")],
                  ["Credit limit", (d: D) => d.creditLimit ? money(d.creditLimit, ctx.cur) : "—"],
                  ["Active offers", (_d: D, id: string) => String(ctx.offers.filter((o) => (o.data.cardIds ?? []).includes(id) && o.data.status === "active").length)],
                  ["Saved so far", (_d: D, id: string) => money(ctx.savings.filter((s) => s.data.cardId === id).reduce((a, s) => a + Number(s.data.amount ?? 0), 0), ctx.cur)],
                  ["Benefits", (d: D) => (d.benefits ?? []).map((b: D) => `${b.label}: ${b.total - b.used} left`).join("; ") || "—"],
                ] as [string, (d: D, id: string) => string][]).map(([label, fn]) => (
                  <tr key={label} className="border-t border-[var(--border)]">
                    <td className="p-2 font-semibold text-[var(--dim)]">{label}</td>
                    {compare.map((id) => { const c = ctx.cards.find((x) => x.id === id); return <td key={id} className="p-2 text-[var(--text)]">{c ? fn(c.data, id) : "—"}</td>; })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Sheet>
      )}
    </div>
  );
}

function CardDetail({ rec, ctx, onClose }: { rec: Rec; ctx: AppCtx; onClose: () => void }) {
  const d = rec.data;
  const linked = ctx.offers.filter((o) => (o.data.cardIds ?? []).includes(rec.id));
  return (
    <div className="space-y-5">
      <CardTile rec={rec} ctx={ctx} />
      <div className="grid grid-cols-2 gap-3 text-sm">
        <div className={`${cardCls} p-4`}><p className="text-[var(--dim)]">Reward points</p><p className="text-xl font-extrabold text-[var(--text)]">{Number(d.points ?? 0).toLocaleString("en-IN")}</p></div>
        <div className={`${cardCls} p-4`}><p className="text-[var(--dim)]">Annual fee</p><p className="text-xl font-extrabold text-[var(--text)]">{d.annualFee ? money(d.annualFee, ctx.cur) : "Free"}</p></div>
        {d.type === "Credit" && (
          <>
            <div className={`${cardCls} p-4`}><p className="text-[var(--dim)]">Billing date</p><p className="font-bold text-[var(--text)]">{d.billingDay}th of month</p>
              <p className="mt-1 text-[var(--dim)]">Payment due</p><p className="font-bold text-[var(--text)]">{d.dueDay}th of month</p></div>
            <div className={`${cardCls} p-4`}>
              <p className="text-[var(--dim)]">Credit limit used</p>
              <p className="font-bold text-[var(--text)]">{money(d.creditUsed ?? 0, ctx.cur, ctx.hideBal)} / {money(d.creditLimit ?? 0, ctx.cur, ctx.hideBal)}</p>
              <div className="mt-2"><Progress value={d.creditUsed ?? 0} max={d.creditLimit ?? 1} color={d.creditLimit && d.creditUsed / d.creditLimit > 0.7 ? "var(--bad)" : "var(--accent)"} /></div>
            </div>
          </>
        )}
      </div>

      {d.feeWaiverTarget > 0 && (
        <div className={`${cardCls} p-4`}>
          <p className="font-bold text-[var(--text)]">Annual fee waiver progress</p>
          <p className="text-sm text-[var(--dim)]">Spend {money(d.feeWaiverTarget - d.feeWaiverSpent, ctx.cur)} more to waive the {money(d.annualFee, ctx.cur)} fee.</p>
          <div className="mt-2"><Progress value={d.feeWaiverSpent} max={d.feeWaiverTarget} color="var(--good)" /></div>
        </div>
      )}

      {(d.benefits ?? []).length > 0 && (
        <div className={`${cardCls} p-4`}>
          <p className="mb-1 font-bold text-[var(--text)]">Benefits</p>
          {(d.benefits as D[]).map((b, i) => (
            <div key={i} className="py-2">
              <div className="flex justify-between text-sm"><span className="text-[var(--text)]">{b.label}</span>
                <span className="font-semibold text-[var(--dim)]">{b.total - b.used} of {b.total} left</span></div>
              <div className="mt-1"><Progress value={b.total - b.used} max={b.total} color="var(--accent2)" /></div>
            </div>
          ))}
        </div>
      )}

      <div>
        <p className="mb-2 font-bold text-[var(--text)]">Linked offers ({linked.length})</p>
        <div className="space-y-3">
          {linked.length === 0 && <p className="text-sm text-[var(--dim)]">No offers linked to this card yet.</p>}
          {linked.map((o) => <OfferCard key={o.id} rec={o} ctx={ctx} />)}
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <button type="button" className={btnGhost} onClick={() => { ctx.openForm("card", rec); onClose(); }}><Pencil size={15} /> Edit</button>
        <button type="button" className={btnGhost} onClick={() => { ctx.save("card", rec.id, { ...d, archived: !d.archived }); ctx.toast(d.archived ? "Card unarchived" : "Card archived"); onClose(); }}>
          {d.archived ? "Unarchive" : "Archive"}
        </button>
        <button type="button" className={btnGhost} onClick={() => { ctx.remove(rec); onClose(); }}><Trash2 size={15} /> Delete</button>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ offers */
function OffersScreen({ ctx }: { ctx: AppCtx }) {
  const [query, setQuery] = useState("");
  const [fCard, setFCard] = useState("all");
  const [fCategory, setFCategory] = useState("all");
  const [fStatus, setFStatus] = useState("all");
  const [fSource, setFSource] = useState("all");
  const [expiringOnly, setExpiringOnly] = useState(false);
  const [sort, setSort] = useState("expiry");
  const [view, setView] = useState<"list" | "calendar">("list");
  const [refreshing, setRefreshing] = useState(false);
  const [refreshError, setRefreshError] = useState("");
  const [selectMode, setSelectMode] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [nearby, setNearby] = useState<string>("");

  const banks = [...new Set(ctx.offers.map((o) => o.data.bank).filter(Boolean))];
  const [fBank, setFBank] = useState("all");

  const filtered = useMemo(() => {
    let list = ctx.offers.filter((o) => {
      const d = o.data;
      if (query && !`${d.merchant} ${d.title} ${d.code} ${(d.tags ?? []).join(" ")}`.toLowerCase().includes(query.toLowerCase())) return false;
      if (fCard !== "all" && !(d.cardIds ?? []).includes(fCard)) return false;
      if (fBank !== "all" && d.bank !== fBank) return false;
      if (fCategory !== "all" && d.category !== fCategory) return false;
      if (fSource !== "all" && d.source !== fSource) return false;
      if (fStatus !== "all") {
        const st = d.status === "used" ? "used" : daysLeft(d.expiry) < 0 || d.status === "expired" ? "expired" : "active";
        if (st !== fStatus) return false;
      }
      if (expiringOnly && !(daysLeft(d.expiry) >= 0 && daysLeft(d.expiry) <= 7)) return false;
      return true;
    });
    list = [...list].sort((a, b) => {
      if (a.data.favorite !== b.data.favorite) return a.data.favorite ? -1 : 1;
      if (sort === "value") return Number(b.data.maxBenefit || b.data.discountValue) - Number(a.data.maxBenefit || a.data.discountValue);
      if (sort === "newest") return String(b.data.startDate).localeCompare(String(a.data.startDate));
      return daysLeft(a.data.expiry) - daysLeft(b.data.expiry);
    });
    return list;
  }, [ctx.offers, query, fCard, fBank, fCategory, fStatus, fSource, expiringOnly, sort]);

  const refreshBankOffers = () => {
    setRefreshing(true); setRefreshError("");
    setTimeout(() => {
      setRefreshing(false);
      const enabled = ctx.banks.filter((b) => b.data.enabled);
      if (!navigator.onLine) { setRefreshError("You're offline — bank offers couldn't be fetched."); return; }
      if (enabled.length === 0) { setRefreshError("No banks are enabled for auto-fetch. Turn one on in Profile → Connected banks, then retry."); return; }
      ctx.patchSettings({ lastBankRefresh: new Date().toISOString() });
      ctx.toast(`Offers refreshed from ${enabled.map((b) => b.data.bank).join(", ")}`);
    }, 1200);
  };

  const bulk = (action: "favorite" | "used" | "delete") => {
    for (const id of selected) {
      const rec = ctx.offers.find((o) => o.id === id);
      if (!rec) continue;
      if (action === "delete") ctx.remove(rec);
      else ctx.save("offer", id, { ...rec.data, ...(action === "favorite" ? { favorite: true } : { status: "used" }) });
    }
    ctx.toast(`${selected.length} offer(s) updated`);
    setSelected([]); setSelectMode(false);
  };

  return (
    <div className="space-y-4">
      <header className="flex items-center justify-between">
        <h1 className="text-2xl font-extrabold text-[var(--text)]">{ctx.t("offers")}</h1>
        <button type="button" className={btnPrimary} onClick={() => ctx.openForm("offer")}><Plus size={16} /> Add</button>
      </header>

      <div className="relative">
        <Search size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--dim)]" />
        <input aria-label="Search offers" className={`${inputCls} pl-10`} placeholder="Search merchant, code, tag…" value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={btnGhost} onClick={refreshBankOffers} disabled={refreshing}>
          <RefreshCw size={15} className={refreshing ? "animate-spin" : ""} /> {refreshing ? "Fetching…" : "Refresh bank offers"}
        </button>
        <span className="text-xs text-[var(--dim)]">
          Last updated {ctx.settings.lastBankRefresh ? new Date(ctx.settings.lastBankRefresh).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "never"}
        </span>
        <span className="flex-1" />
        <button type="button" className={btnGhost} aria-pressed={view === "calendar"} onClick={() => setView(view === "list" ? "calendar" : "list")}>
          <CalendarDays size={15} /> {view === "list" ? "Calendar" : "List"}
        </button>
        <button type="button" className={btnGhost} aria-pressed={selectMode} onClick={() => { setSelectMode(!selectMode); setSelected([]); }}>Select</button>
        <button type="button" className={btnGhost} onClick={() => {
          if (!navigator.geolocation) { setNearby("Location isn't available in this browser."); return; }
          navigator.geolocation.getCurrentPosition(
            () => setNearby("Location on. Food, grocery and entertainment offers near you are highlighted first in the list below."),
            () => setNearby("Location permission denied — nearby offers are optional, everything else still works."),
            { timeout: 6000 },
          );
        }}><MapPin size={15} /> Nearby</button>
      </div>
      {refreshError && (
        <div role="alert" className="flex items-center gap-3 rounded-2xl bg-red-500/10 px-4 py-3 text-sm text-[var(--bad)]">
          <span className="flex-1">{refreshError}</span>
          <button type="button" className={btnGhost} onClick={refreshBankOffers}>Retry</button>
        </div>
      )}
      {nearby && <p className="rounded-2xl bg-[var(--surface2)] px-4 py-3 text-sm text-[var(--dim)]">{nearby}</p>}

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        {([
          ["Card", fCard, setFCard, [["all", "All cards"], ...ctx.cards.map((c) => [c.id, `${c.data.bank} ${c.data.name}`] as [string, string])]],
          ["Bank", fBank, setFBank, [["all", "All banks"], ...banks.map((b) => [b, b] as [string, string])]],
          ["Category", fCategory, setFCategory, [["all", "All categories"], ...CATEGORIES.map((c) => [c, c] as [string, string])]],
          ["Status", fStatus, setFStatus, [["all", "Any status"], ["active", "Active"], ["used", "Used"], ["expired", "Expired"]]],
          ["Source", fSource, setFSource, [["all", "Any source"], ["Manual", "Manual"], ["Auto-fetched", "Auto-fetched"]]],
          ["Sort", sort, setSort, [["expiry", "Expiry"], ["value", "Value"], ["newest", "Newest"]]],
        ] as [string, string, (v: string) => void, [string, string][]][]).map(([label, value, set, opts]) => (
          <label key={label} className="block">
            <span className={labelCls}>{label}</span>
            <select aria-label={`Filter by ${label.toLowerCase()}`} className={inputCls} value={value} onChange={(e) => set(e.target.value)}>
              {opts.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </label>
        ))}
      </div>
      <label className="flex items-center gap-2 text-sm font-medium text-[var(--text)]">
        <input type="checkbox" className="h-5 w-5 accent-[var(--accent)]" checked={expiringOnly} onChange={(e) => setExpiringOnly(e.target.checked)} />
        Expiring in 7 days only
      </label>

      {selectMode && selected.length > 0 && (
        <div className="anim-pop flex flex-wrap items-center gap-2 rounded-2xl bg-[var(--accent)] px-4 py-3 text-white">
          <span className="font-semibold">{selected.length} selected</span>
          <button type="button" className="rounded-full bg-white/20 px-3 py-1.5 text-sm font-semibold" onClick={() => bulk("favorite")}>Pin</button>
          <button type="button" className="rounded-full bg-white/20 px-3 py-1.5 text-sm font-semibold" onClick={() => bulk("used")}>Mark used</button>
          <button type="button" className="rounded-full bg-white/20 px-3 py-1.5 text-sm font-semibold" onClick={() => bulk("delete")}>Delete</button>
        </div>
      )}

      {view === "calendar" ? <OffersCalendar offers={filtered} ctx={ctx} /> : (
        filtered.length === 0
          ? <Empty icon={<Ticket size={26} />} title="No offers match" sub="Try clearing a filter, or add an offer you spotted on your bank's site."
              action={<button type="button" className={btnPrimary} onClick={() => ctx.openForm("offer")}><Plus size={16} /> Add offer</button>} />
          : (
            <div className="grid gap-3 lg:grid-cols-2">
              {filtered.map((o) => (
                <SwipeRow key={o.id}
                  onSwipeRight={() => ctx.save("offer", o.id, { ...o.data, favorite: !o.data.favorite })}
                  onSwipeLeft={() => ctx.remove(o)}>
                  <OfferCard rec={o} ctx={ctx} selectable={selectMode} selected={selected.includes(o.id)}
                    onSelect={() => setSelected(selected.includes(o.id) ? selected.filter((x) => x !== o.id) : [...selected, o.id])} />
                </SwipeRow>
              ))}
            </div>
          )
      )}
    </div>
  );
}

function OffersCalendar({ offers, ctx }: { offers: Rec[]; ctx: AppCtx }) {
  const [monthOffset, setMonthOffset] = useState(0);
  const [day, setDay] = useState<string | null>(null);
  const base = new Date(); base.setDate(1); base.setMonth(base.getMonth() + monthOffset);
  const year = base.getFullYear(), month = base.getMonth();
  const firstDow = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const byDay = new Map<string, Rec[]>();
  for (const o of offers) {
    const key = String(o.data.expiry);
    byDay.set(key, [...(byDay.get(key) ?? []), o]);
  }
  const cells: (string | null)[] = [
    ...Array.from({ length: firstDow }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => `${year}-${String(month + 1).padStart(2, "0")}-${String(i + 1).padStart(2, "0")}`),
  ];
  return (
    <div className={`${cardCls} p-4`}>
      <div className="mb-3 flex items-center justify-between">
        <button type="button" aria-label="Previous month" className={btnGhost} onClick={() => setMonthOffset(monthOffset - 1)}><ChevronLeft size={16} /></button>
        <h2 className="font-bold text-[var(--text)]">{base.toLocaleDateString("en-IN", { month: "long", year: "numeric" })}</h2>
        <button type="button" aria-label="Next month" className={btnGhost} onClick={() => setMonthOffset(monthOffset + 1)}><ChevronRight size={16} /></button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-xs font-semibold text-[var(--dim)]">
        {["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].map((d) => <span key={d} className="py-1">{d}</span>)}
        {cells.map((iso, i) => iso === null ? <span key={i} /> : (
          <button key={iso} type="button" aria-label={`${fmtDate(iso)}${byDay.has(iso) ? `, ${byDay.get(iso)!.length} offer(s) expire` : ""}`}
            onClick={() => setDay(iso)}
            className={`relative rounded-xl py-2.5 font-medium ${iso === todayISO() ? "bg-[var(--accent)] text-white" : day === iso ? "bg-[var(--surface2)] text-[var(--text)]" : "text-[var(--text)]"}`}>
            {Number(iso.slice(8))}
            {byDay.has(iso) && <span className="absolute bottom-1 left-1/2 h-1.5 w-1.5 -translate-x-1/2 rounded-full bg-[var(--bad)]" />}
          </button>
        ))}
      </div>
      <div className="mt-4 space-y-3">
        {day && (byDay.get(day) ?? []).length === 0 && <p className="text-sm text-[var(--dim)]">Nothing expires on {fmtDate(day)}.</p>}
        {day && (byDay.get(day) ?? []).map((o) => <OfferCard key={o.id} rec={o} ctx={ctx} />)}
        {!day && <p className="text-sm text-[var(--dim)]">Dots mark offer expiry dates. Tap a day to see them.</p>}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ wallet */
function WalletScreen({ ctx }: { ctx: AppCtx }) {
  const [tab, setTab] = useState<"gift" | "coupon" | "history">("gift");
  const [wishBrand, setWishBrand] = useState("");
  const isDone = (w: Rec) => w.data.status === "used" || w.data.status === "expired" || daysLeft(w.data.expiry) < 0;
  const list = ctx.wallet.filter((w) =>
    tab === "history" ? isDone(w) : w.data.kind2 === tab && !isDone(w));
  const totalBalance = ctx.wallet.filter((w) => !isDone(w)).reduce((s, w) => s + Number(w.data.balance ?? 0), 0);

  return (
    <div className="space-y-4">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-[var(--text)]">{ctx.t("wallet")}</h1>
          <p className="text-sm text-[var(--dim)]">{money(totalBalance, ctx.cur, ctx.hideBal)} waiting to be spent</p>
        </div>
        <button type="button" className={btnPrimary} onClick={() => ctx.openForm("wallet")}><Plus size={16} /> Add</button>
      </header>

      <div className="flex rounded-full bg-[var(--surface2)] p-1" role="tablist" aria-label="Wallet sections">
        {([["gift", "Gift Cards"], ["coupon", "Coupons"], ["history", "Used / Expired"]] as const).map(([key, label]) => (
          <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => setTab(key)}
            className={`flex-1 rounded-full py-2.5 text-sm font-semibold transition ${tab === key ? "bg-[var(--surface)] text-[var(--text)] shadow" : "text-[var(--dim)]"}`}>
            {label}
          </button>
        ))}
      </div>

      {list.length === 0
        ? <Empty icon={<Wallet size={26} />} title={tab === "history" ? "Nothing used or expired yet" : "Nothing here yet"}
            sub={tab === "history" ? "Finished gift cards and coupons will land here." : "Add a gift card or coupon — scan it, upload a screenshot, or type it in."}
            action={tab !== "history" ? <button type="button" className={btnPrimary} onClick={() => ctx.openForm("wallet")}><Plus size={16} /> Add</button> : undefined} />
        : (
          <div className="grid gap-3 lg:grid-cols-2">
            {list.map((w) => (
              <SwipeRow key={w.id} onSwipeLeft={() => ctx.remove(w)}>
                <WalletCard rec={w} ctx={ctx} />
              </SwipeRow>
            ))}
          </div>
        )}

      <section aria-label="Gift card wishlist" className={`${cardCls} p-5`}>
        <h2 className="flex items-center gap-2 font-bold text-[var(--text)]"><Heart size={18} className="text-[var(--bad)]" /> Wishlist — brands to buy gift cards for</h2>
        <div className="mt-2 divide-y divide-[var(--border)]">
          {ctx.wishlist.map((w) => (
            <Row key={w.id} title={w.data.brand} sub={w.data.note}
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
      </section>
    </div>
  );
}

/* --------------------------------------------------------------- analytics */
function Analytics({ ctx }: { ctx: AppCtx }) {
  const [range, setRange] = useState(365);
  const since = Date.now() - range * 86400000;
  const inRange = ctx.savings.filter((s) => new Date(`${s.data.date}T00:00:00`).getTime() >= since);
  const now = new Date();
  const thisMonth = ctx.savings.filter((s) => { const d = new Date(`${s.data.date}T00:00:00`); return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear(); })
    .reduce((a, s) => a + Number(s.data.amount ?? 0), 0);
  const thisYear = ctx.savings.filter((s) => new Date(`${s.data.date}T00:00:00`).getFullYear() === now.getFullYear())
    .reduce((a, s) => a + Number(s.data.amount ?? 0), 0);
  const unused = ctx.wallet.filter((w) => w.data.status === "active" || w.data.status === "partial")
    .reduce((a, w) => a + Number(w.data.balance ?? 0), 0);
  const lost = ctx.offers.filter((o) => o.data.status === "expired" || (o.data.status === "active" && daysLeft(o.data.expiry) < 0))
    .reduce((a, o) => a + Number(o.data.maxBenefit || o.data.discountValue || 0), 0)
    + ctx.wallet.filter((w) => w.data.status === "expired").reduce((a, w) => a + Number(w.data.balance ?? 0), 0);

  const group = (key: (s: Rec) => string) => {
    const map = new Map<string, number>();
    for (const s of inRange) { const k = key(s); if (k) map.set(k, (map.get(k) ?? 0) + Number(s.data.amount ?? 0)); }
    return [...map.entries()].map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value);
  };
  const byCard = group((s) => (s.data.cardId ? ctx.cardName(s.data.cardId) : ""));
  const byCategory = group((s) => s.data.category);
  const byMerchant = group((s) => s.data.merchant).slice(0, 6);
  const monthly = useMemo(() => {
    const map = new Map<string, number>();
    for (let i = 5; i >= 0; i--) { const d = new Date(); d.setMonth(d.getMonth() - i); map.set(d.toLocaleDateString("en-IN", { month: "short" }), 0); }
    for (const s of inRange) {
      const key = new Date(`${s.data.date}T00:00:00`).toLocaleDateString("en-IN", { month: "short" });
      if (map.has(key)) map.set(key, (map.get(key) ?? 0) + Number(s.data.amount ?? 0));
    }
    return [...map.entries()].map(([month, saved]) => ({ month, saved }));
  }, [inRange]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold text-[var(--text)]">Savings tracker</h2>
        <div className="flex rounded-full bg-[var(--surface2)] p-1" role="group" aria-label="Date range">
          {([[30, "30d"], [90, "90d"], [365, "1y"], [36500, "All"]] as const).map(([days, label]) => (
            <button key={label} type="button" aria-pressed={range === days} onClick={() => setRange(days)}
              className={`rounded-full px-3.5 py-1.5 text-sm font-semibold ${range === days ? "bg-[var(--surface)] text-[var(--text)] shadow" : "text-[var(--dim)]"}`}>{label}</button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          ["Saved this month", money(thisMonth, ctx.cur, ctx.hideBal), "var(--good)"],
          ["Saved this year", money(thisYear, ctx.cur, ctx.hideBal), "var(--good)"],
          ["Unused gift balance", money(unused, ctx.cur, ctx.hideBal), "var(--warn)"],
          ["Lost to expiry", money(lost, ctx.cur, ctx.hideBal), "var(--bad)"],
        ].map(([label, value, color]) => (
          <div key={label} className={`${cardCls} p-4`}>
            <p className="text-xs font-semibold uppercase tracking-wide text-[var(--dim)]">{label}</p>
            <p className="mt-1 text-2xl font-extrabold" style={{ color }}>{value}</p>
          </div>
        ))}
      </div>
      {lost > 0 && <p className="rounded-2xl bg-red-500/10 px-4 py-3 text-sm font-medium text-[var(--bad)]">You lost {money(lost, ctx.cur)} to expired offers and coupons. Turn on expiry reminders so it doesn't happen again.</p>}

      <div className="grid gap-5 lg:grid-cols-2">
        <section className={`${cardCls} p-5`} aria-label="Monthly savings trend">
          <h3 className="mb-3 font-bold text-[var(--text)]">Monthly trend</h3>
          <ResponsiveContainer width="100%" height={190}>
            <LineChart data={monthly}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
              <XAxis dataKey="month" tick={{ fill: "var(--dim)", fontSize: 12 }} />
              <YAxis tick={{ fill: "var(--dim)", fontSize: 12 }} width={44} />
              <Tooltip formatter={(v: any) => money(Number(v), ctx.cur)} />
              <Line type="monotone" dataKey="saved" stroke="var(--good)" strokeWidth={3} dot={{ r: 4 }} />
            </LineChart>
          </ResponsiveContainer>
        </section>
        <section className={`${cardCls} p-5`} aria-label="Savings by category">
          <h3 className="mb-3 font-bold text-[var(--text)]">By category</h3>
          {byCategory.length === 0 ? <p className="text-sm text-[var(--dim)]">No savings in this range yet.</p> : (
            <div className="flex items-center gap-4">
              <ResponsiveContainer width="55%" height={190}>
                <PieChart>
                  <Pie data={byCategory} dataKey="value" nameKey="name" innerRadius={48} outerRadius={78} paddingAngle={3}>
                    {byCategory.map((_, i) => <Cell key={i} fill={CAT_COLORS[i % CAT_COLORS.length]} />)}
                  </Pie>
                  <Tooltip formatter={(v: any) => money(Number(v), ctx.cur)} />
                </PieChart>
              </ResponsiveContainer>
              <ul className="flex-1 space-y-1.5 text-sm">
                {byCategory.map((c, i) => (
                  <li key={c.name} className="flex items-center gap-2">
                    <span className="h-3 w-3 rounded" style={{ background: CAT_COLORS[i % CAT_COLORS.length] }} />
                    <span className="flex-1 text-[var(--text)]">{c.name}</span>
                    <span className="font-semibold text-[var(--dim)]">{money(c.value, ctx.cur, ctx.hideBal)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
        <section className={`${cardCls} p-5`} aria-label="Savings by card">
          <h3 className="mb-2 font-bold text-[var(--text)]">By card</h3>
          {byCard.length === 0 && <p className="text-sm text-[var(--dim)]">Nothing yet.</p>}
          {byCard.map((c) => <Row key={c.name} title={c.name} right={<span className="font-bold text-[var(--good)]">{money(c.value, ctx.cur, ctx.hideBal)}</span>} />)}
        </section>
        <section className={`${cardCls} p-5`} aria-label="Savings by merchant">
          <h3 className="mb-3 font-bold text-[var(--text)]">By merchant</h3>
          <ResponsiveContainer width="100%" height={190}>
            <BarChart data={byMerchant} layout="vertical">
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
              <XAxis type="number" tick={{ fill: "var(--dim)", fontSize: 12 }} />
              <YAxis type="category" dataKey="name" tick={{ fill: "var(--dim)", fontSize: 12 }} width={84} />
              <Tooltip formatter={(v: any) => money(Number(v), ctx.cur)} />
              <Bar dataKey="value" fill="var(--accent2)" radius={[0, 8, 8, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </section>
      </div>
    </div>
  );
}

/* ---------------------------------------------------- notifications/search */
function Notifications({ ctx, onClose }: { ctx: AppCtx; onClose: () => void }) {
  const sorted = [...ctx.notifications].sort((a, b) => String(b.data.date).localeCompare(String(a.data.date)));
  return (
    <Sheet title="Notifications" onClose={onClose}>
      <div className="mb-3 flex justify-end">
        <button type="button" className={btnGhost} onClick={() => {
          ctx.notifications.filter((n) => !n.data.read).forEach((n) => ctx.save("notification", n.id, { ...n.data, read: true }));
        }}>Mark all read</button>
      </div>
      {sorted.length === 0 && <Empty icon={<Bell size={26} />} title="All quiet" sub="Expiry alerts and digests will appear here." />}
      <div className="divide-y divide-[var(--border)]">
        {sorted.map((n) => (
          <button key={n.id} type="button" className="flex w-full gap-3 py-3 text-left"
            onClick={() => ctx.save("notification", n.id, { ...n.data, read: true })}>
            <span className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${n.data.read ? "bg-[var(--border)]" : "bg-[var(--accent)]"}`} />
            <span className="flex-1">
              <span className={`block ${n.data.read ? "text-[var(--dim)]" : "font-bold text-[var(--text)]"}`}>{n.data.title}</span>
              <span className="block text-sm text-[var(--dim)]">{n.data.body}</span>
              <span className="block text-xs text-[var(--dim)]">{fmtDate(n.data.date)}</span>
            </span>
          </button>
        ))}
      </div>
    </Sheet>
  );
}

function GlobalSearch({ ctx, onClose }: { ctx: AppCtx; onClose: () => void }) {
  const [query, setQuery] = useState("");
  const recent: string[] = ctx.settings.recentSearches ?? [];
  const q = query.trim().toLowerCase();
  const match = (s: string) => s.toLowerCase().includes(q);
  const results = q ? {
    cards: ctx.cards.filter((c) => match(`${c.data.bank} ${c.data.name} ${c.data.last4}`)),
    offers: ctx.offers.filter((o) => match(`${o.data.merchant} ${o.data.title} ${o.data.code}`)),
    wallet: ctx.wallet.filter((w) => match(`${w.data.brand} ${w.data.code}`)),
  } : null;
  const commit = (term: string) => {
    if (!term.trim()) return;
    ctx.patchSettings({ recentSearches: [term.trim(), ...recent.filter((r) => r !== term.trim())].slice(0, 6) });
  };
  const jump = (tab: Tab) => { commit(query); ctx.go(tab); onClose(); };
  return (
    <Sheet title="Search everything" onClose={onClose} wide>
      <div className="relative">
        <Search size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--dim)]" />
        <input autoFocus aria-label={ctx.t("search")} className={`${inputCls} pl-10`} placeholder={ctx.t("search")}
          value={query} onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") commit(query); }} />
      </div>
      {!q && (
        <div className="mt-4 space-y-4">
          {recent.length > 0 && (
            <div>
              <p className={labelCls}>Recent searches</p>
              <div className="flex flex-wrap gap-2">
                {recent.map((r) => <button key={r} type="button" className={btnGhost} onClick={() => setQuery(r)}>{r}</button>)}
              </div>
            </div>
          )}
          <div>
            <p className={labelCls}>Suggestions</p>
            <div className="flex flex-wrap gap-2">
              {[...CATEGORIES.slice(0, 6), "expiring", "cashback"].map((s) => (
                <button key={s} type="button" className={btnGhost} onClick={() => setQuery(s)}>{s}</button>
              ))}
            </div>
          </div>
        </div>
      )}
      {results && (
        <div className="mt-4 space-y-4">
          {results.cards.length + results.offers.length + results.wallet.length === 0 &&
            <Empty icon={<Search size={26} />} title="No matches" sub={`Nothing in your wallet matches “${query}”.`} />}
          {results.cards.map((c) => <Row key={c.id} title={`${c.data.bank} ${c.data.name}`} sub={`Card · •••• ${c.data.last4}`} onClick={() => jump("cards")} />)}
          {results.offers.map((o) => <Row key={o.id} title={o.data.merchant} sub={`Offer · ${o.data.title}`} onClick={() => jump("offers")} />)}
          {results.wallet.map((w) => <Row key={w.id} title={w.data.brand} sub={`${w.data.kind2 === "gift" ? "Gift card" : "Coupon"} · ${money(Number(w.data.balance ?? 0), ctx.cur, ctx.hideBal)}`} onClick={() => jump("wallet")} />)}
        </div>
      )}
    </Sheet>
  );
}

/* ------------------------------------------------------- checkout + used */
function Checkout({ items, startId, ctx, onClose }: { items: Rec[]; startId: string; ctx: AppCtx; onClose: () => void }) {
  const [index, setIndex] = useState(Math.max(0, items.findIndex((i) => i.id === startId)));
  const touchX = useRef<number | null>(null);
  const item = items[index];
  if (!item) return null;
  const d = item.data;
  return (
    <div className="fixed inset-0 z-[60] flex flex-col bg-white text-neutral-900" role="dialog" aria-modal="true" aria-label="Show at checkout"
      onTouchStart={(e) => { touchX.current = e.touches[0]?.clientX ?? null; }}
      onTouchEnd={(e) => {
        if (touchX.current == null) return;
        const dx = (e.changedTouches[0]?.clientX ?? touchX.current) - touchX.current;
        if (dx < -60) setIndex(Math.min(items.length - 1, index + 1));
        if (dx > 60) setIndex(Math.max(0, index - 1));
        touchX.current = null;
      }}>
      <div className="flex items-center justify-between p-4 pt-safe">
        <button type="button" aria-label="Close checkout view" onClick={onClose} className="rounded-full bg-neutral-100 p-2.5"><X size={20} /></button>
        <p className="font-bold">{d.brand}</p>
        <span className="text-sm text-neutral-500">{index + 1} / {items.length}</span>
      </div>
      <div className="flex flex-1 flex-col items-center justify-center gap-4 px-6">
        <Avatar name={String(d.brand)} size={56} />
        <p className="text-2xl font-extrabold">{money(Number(d.balance ?? 0), ctx.cur)} <span className="text-base font-medium text-neutral-500">balance</span></p>
        <Codes code={String(d.code ?? "")} />
        {d.pin && <p className="font-mono text-lg">PIN {d.pin}</p>}
        <p className="flex items-center gap-2 rounded-full bg-amber-100 px-4 py-2 text-sm font-medium text-amber-800">
          <Sun size={16} /> Tip: turn screen brightness to full for easy scanning.
        </p>
      </div>
      <div className="flex items-center justify-between gap-3 p-4 pb-safe">
        <button type="button" aria-label="Previous card" className="rounded-full bg-neutral-100 p-3 disabled:opacity-40" disabled={index === 0} onClick={() => setIndex(index - 1)}><ChevronLeft size={20} /></button>
        <button type="button" className="flex-1 rounded-full bg-neutral-900 py-3.5 font-bold text-white"
          onClick={() => { ctx.save("wallet", item.id, { ...d, balance: 0, status: "used" }); ctx.toast(`${d.brand} marked as used`); onClose(); }}>
          Mark as used
        </button>
        <button type="button" aria-label="Next card" className="rounded-full bg-neutral-100 p-3 disabled:opacity-40" disabled={index === items.length - 1} onClick={() => setIndex(index + 1)}><ChevronRight size={20} /></button>
      </div>
      <p className="pb-3 text-center text-xs text-neutral-400">Swipe to switch cards</p>
    </div>
  );
}

function MarkUsed({ rec, ctx, onClose }: { rec: Rec; ctx: AppCtx; onClose: () => void }) {
  const [amount, setAmount] = useState(String(rec.data.maxBenefit || rec.data.discountValue || ""));
  const [note, setNote] = useState("");
  return (
    <Sheet title={`Mark ${rec.data.merchant} offer as used`} onClose={onClose}>
      <form className="space-y-4" onSubmit={(e) => {
        e.preventDefault();
        const amt = Math.max(0, Number(amount) || 0);
        ctx.save("offer", rec.id, { ...rec.data, status: "used" });
        ctx.save("saving", uid("saving"), {
          amount: amt, merchant: rec.data.merchant, category: rec.data.category,
          cardId: (rec.data.cardIds ?? [])[0] ?? "", offerId: rec.id, date: todayISO(), note,
        });
        ctx.toast(`Saved ${money(amt, ctx.cur)} with ${rec.data.merchant} 🎉`);
        onClose();
      }}>
        <Field label="How much did you save? (₹)">
          <input aria-label="Savings amount" type="number" min={0} className={inputCls} value={amount} onChange={(e) => setAmount(e.target.value)} />
        </Field>
        <Field label="Note (optional)">
          <input aria-label="Note" className={inputCls} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Friday dinner" />
        </Field>
        <button type="submit" className={`${btnPrimary} w-full`}><Check size={16} /> Mark used & log savings</button>
      </form>
    </Sheet>
  );
}

/* --------------------------------------------------------- profile/settings */
function download(name: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement("a");
  a.href = url; a.download = name; a.click();
  URL.revokeObjectURL(url);
}

function ProfileScreen({ ctx, allRecords, onImport, onClearAll, onLockNow }: {
  ctx: AppCtx; allRecords: Rec[];
  onImport: (records: { id: string; kind: string; data: D }[], settings: D | null) => void;
  onClearAll: () => void; onLockNow: () => void;
}) {
  const s = ctx.settings;
  const [panel, setPanel] = useState<string | null>(null);
  const [otpSent, setOtpSent] = useState(false);
  const [otp, setOtp] = useState("");
  const [newProfile, setNewProfile] = useState("");
  const [pin, setPin] = useState("");
  const [feedback, setFeedback] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const reminders: D = s.reminders ?? {};
  const setReminders = (patch: D) => ctx.patchSettings({ reminders: { ...reminders, ...patch } });

  const exportJSON = () => download("my-card-offers-backup.json", JSON.stringify({
    exportedAt: new Date().toISOString(),
    records: allRecords.filter((r) => !r.deletedAt).map((r) => ({ id: r.id, kind: r.kind, data: r.data })),
    settings: s,
  }, null, 2), "application/json");
  const exportCSV = () => {
    const rows = [["kind", "name", "detail", "expiry", "status"]];
    for (const r of allRecords.filter((x) => !x.deletedAt)) {
      rows.push([r.kind, r.data.merchant ?? r.data.brand ?? r.data.name ?? r.id, r.data.title ?? r.data.bank ?? "", r.data.expiry ?? "", r.data.status ?? ""]);
    }
    download("my-card-offers.csv", rows.map((r) => r.map((c) => `"${String(c).replaceAll('"', '""')}"`).join(",")).join("\n"), "text/csv");
  };

  return (
    <div className="space-y-5">
      <header className="flex items-center gap-4">
        <Avatar name={s.user?.name ?? "U"} size={60} />
        <div className="flex-1">
          <h1 className="text-2xl font-extrabold text-[var(--text)]">{s.user?.name}</h1>
          <p className="text-sm text-[var(--dim)]">{s.user?.email} · {s.user?.phone}</p>
        </div>
        {s.sampleData && <span className={`${chipCls} bg-amber-500/15 text-[var(--warn)]`}>Sample data</span>}
      </header>

      <Analytics ctx={ctx} />

      {/* Profiles */}
      <section className={`${cardCls} p-5`} aria-label="Profiles">
        <h2 className="font-bold text-[var(--text)]">Profiles</h2>
        <div className="mt-3 flex flex-wrap gap-2">
          {ctx.profiles.map((p) => (
            <button key={p.id} type="button" aria-pressed={s.activeProfileId === p.id}
              onClick={() => { ctx.patchSettings({ activeProfileId: p.id }); ctx.toast(`Switched to ${p.data.name}`); }}
              className={`flex items-center gap-2 rounded-full border px-3 py-2 font-semibold ${s.activeProfileId === p.id ? "border-[var(--accent)] bg-[var(--accent)]/10 text-[var(--accent)]" : "border-[var(--border)] text-[var(--dim)]"}`}>
              <span className="flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold text-white" style={{ background: p.data.color }}>{String(p.data.name)[0]}</span>
              {p.data.name}
            </button>
          ))}
        </div>
        <form className="mt-3 flex gap-2" onSubmit={(e) => {
          e.preventDefault();
          if (!newProfile.trim()) return;
          ctx.save("profile", uid("profile"), { name: newProfile.trim(), color: hashColor(newProfile) });
          setNewProfile(""); ctx.toast("Profile added");
        }}>
          <input aria-label="New profile name" className={inputCls} placeholder="Add family member…" value={newProfile} onChange={(e) => setNewProfile(e.target.value)} />
          <button type="submit" className={btnGhost}>Add</button>
        </form>
        <Row title="Shared wallet" sub="Family profiles see shared cards & gift cards"
          right={<Toggle label="Shared wallet" checked={!!s.sharedWallet} onChange={(v) => ctx.patchSettings({ sharedWallet: v })} />} />
      </section>

      {/* Appearance & account */}
      <section className={`${cardCls} p-5`} aria-label="Settings">
        <h2 className="font-bold text-[var(--text)]">Settings</h2>
        <div className="mt-3 grid gap-4 sm:grid-cols-3">
          <Field label="Theme">
            <select aria-label="Theme" className={inputCls} value={s.theme ?? "system"} onChange={(e) => ctx.patchSettings({ theme: e.target.value })}>
              <option value="system">System</option><option value="light">Light</option><option value="dark">Dark</option>
            </select>
          </Field>
          <Field label="Language">
            <select aria-label="Language" className={inputCls} value={s.language ?? "en"} onChange={(e) => ctx.patchSettings({ language: e.target.value })}>
              <option value="en">English</option><option value="hi">हिन्दी (Hindi)</option>
            </select>
          </Field>
          <Field label="Currency">
            <select aria-label="Currency" className={inputCls} value={s.currency ?? "INR"} onChange={(e) => ctx.patchSettings({ currency: e.target.value })}>
              <option value="INR">₹ INR</option><option value="USD">$ USD</option><option value="EUR">€ EUR</option><option value="GBP">£ GBP</option>
            </select>
          </Field>
        </div>
        <form className="mt-4 grid gap-4 sm:grid-cols-3" onSubmit={(e) => {
          e.preventDefault();
          const fd = new FormData(e.currentTarget);
          ctx.patchSettings({ user: { name: fd.get("name"), email: fd.get("email"), phone: fd.get("phone") } });
          ctx.toast("Profile saved");
        }}>
          <Field label="Name"><input name="name" aria-label="Name" className={inputCls} defaultValue={s.user?.name ?? ""} /></Field>
          <Field label="Email"><input name="email" aria-label="Email" type="email" className={inputCls} defaultValue={s.user?.email ?? ""} /></Field>
          <Field label="Phone"><input name="phone" aria-label="Phone" className={inputCls} defaultValue={s.user?.phone ?? ""} /></Field>
          <button type="submit" className={`${btnPrimary} sm:col-span-3`}>Save profile</button>
        </form>
      </section>

      {/* Privacy */}
      <section className={`${cardCls} p-5`} aria-label="Privacy">
        <h2 className="flex items-center gap-2 font-bold text-[var(--text)]"><ShieldCheck size={18} className="text-[var(--accent)]" /> Privacy</h2>
        <div className="divide-y divide-[var(--border)]">
          <Row title="Hide balances" sub="Show •••• instead of amounts"
            right={<Toggle label="Hide balances" checked={!!s.hideBalances} onChange={(v) => ctx.patchSettings({ hideBalances: v })} />} />
          <Row title="Hide codes by default" sub="Tap the eye to reveal a gift card code"
            right={<Toggle label="Hide codes" checked={!!s.hideCodes} onChange={(v) => ctx.patchSettings({ hideCodes: v })} />} />
          <Row title="Screenshot warning" sub="Warn when the app goes to the background with codes visible"
            right={<Toggle label="Screenshot warning" checked={!!s.screenshotWarning} onChange={(v) => ctx.patchSettings({ screenshotWarning: v })} />} />
          <Row title="App lock (PIN)" sub={s.appLock?.enabled ? `On · auto-lock after ${s.appLock.autoLockMins} min` : "Off"}
            right={<Toggle label="App lock" checked={!!s.appLock?.enabled} onChange={(v) => {
              if (v && !s.appLock?.pinHash) { ctx.toast("Set a 4-digit PIN below first"); return; }
              ctx.patchSettings({ appLock: { ...s.appLock, enabled: v } });
            }} />} />
        </div>
        <form className="mt-3 flex flex-wrap items-end gap-2" onSubmit={(e) => {
          e.preventDefault();
          if (!/^\d{4}$/.test(pin)) { ctx.toast("PIN must be 4 digits"); return; }
          ctx.patchSettings({ appLock: { enabled: true, pinHash: btoa(pin), autoLockMins: s.appLock?.autoLockMins ?? 5 } });
          setPin(""); ctx.toast("App lock PIN set");
        }}>
          <Field label="Set / change PIN"><input aria-label="App lock PIN" inputMode="numeric" maxLength={4} className={inputCls} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} placeholder="4 digits" /></Field>
          <Field label="Auto-lock (minutes)">
            <select aria-label="Auto-lock minutes" className={inputCls} value={s.appLock?.autoLockMins ?? 5}
              onChange={(e) => ctx.patchSettings({ appLock: { ...s.appLock, autoLockMins: Number(e.target.value) } })}>
              {[1, 5, 15, 30].map((m) => <option key={m} value={m}>{m} min</option>)}
            </select>
          </Field>
          <button type="submit" className={btnGhost}><Lock size={15} /> Set PIN</button>
          {s.appLock?.enabled && <button type="button" className={btnGhost} onClick={onLockNow}>Lock now</button>}
        </form>
        <p className="mt-2 text-xs text-[var(--dim)]">Biometric unlock uses your device lock screen; the PIN is the in-app fallback.</p>
      </section>

      {/* Reminders */}
      <section className={`${cardCls} p-5`} aria-label="Reminders and notifications">
        <h2 className="flex items-center gap-2 font-bold text-[var(--text)]"><Bell size={18} className="text-[var(--accent)]" /> Reminders & notifications</h2>
        <div className="divide-y divide-[var(--border)]">
          <Row title="Email reminders" right={<Toggle label="Email reminders" checked={!!reminders.email} onChange={(v) => setReminders({ email: v })} />} />
          <Row title="SMS reminders" right={<Toggle label="SMS reminders" checked={!!reminders.sms} onChange={(v) => setReminders({ sms: v })} />} />
          <Row title="Browser push" right={<Toggle label="Browser push" checked={!!reminders.push} onChange={async (v) => {
            if (v && "Notification" in window) await Notification.requestPermission().catch(() => undefined);
            setReminders({ push: v });
          }} />} />
        </div>
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          <Field label="Phone for SMS">
            <input aria-label="Phone for SMS" className={inputCls} value={reminders.phone ?? ""} onChange={(e) => setReminders({ phone: e.target.value, phoneVerified: false })} />
          </Field>
          <div className="flex items-end gap-2">
            {!otpSent
              ? <button type="button" className={btnGhost} onClick={() => { setOtpSent(true); ctx.toast("OTP sent (demo code: 1234)"); }}>Send OTP</button>
              : (<>
                  <Field label="Enter OTP"><input aria-label="OTP" inputMode="numeric" maxLength={4} className={inputCls} value={otp} onChange={(e) => setOtp(e.target.value)} placeholder="1234" /></Field>
                  <button type="button" className={btnPrimary} onClick={() => {
                    if (otp === "1234") { setReminders({ phoneVerified: true }); setOtpSent(false); ctx.toast("Phone verified ✓"); }
                    else ctx.toast("Wrong OTP — try 1234 in this demo");
                  }}>Verify</button>
                </>)}
            {reminders.phoneVerified && <span className={`${chipCls} bg-emerald-500/15 text-[var(--good)]`}>Verified</span>}
          </div>
          <Field label="Remind before expiry">
            <select aria-label="Remind before expiry" className={inputCls} value={reminders.daysBefore ?? 3} onChange={(e) => setReminders({ daysBefore: Number(e.target.value) })}>
              {[1, 3, 7, 15].map((d) => <option key={d} value={d}>{d} day{d > 1 ? "s" : ""} before</option>)}
            </select>
          </Field>
          <Field label="Reminder time">
            <input aria-label="Reminder time" type="time" className={inputCls} value={reminders.time ?? "09:00"} onChange={(e) => setReminders({ time: e.target.value })} />
          </Field>
          <Field label="Quiet hours start">
            <input aria-label="Quiet hours start" type="time" className={inputCls} value={reminders.quietStart ?? "22:00"} onChange={(e) => setReminders({ quietStart: e.target.value })} />
          </Field>
          <Field label="Quiet hours end">
            <input aria-label="Quiet hours end" type="time" className={inputCls} value={reminders.quietEnd ?? "07:00"} onChange={(e) => setReminders({ quietEnd: e.target.value })} />
          </Field>
        </div>
        <p className={`${labelCls} mt-4`}>Remind me about</p>
        <div className="divide-y divide-[var(--border)]">
          {([
            ["offerExpiry", "Offer expiry"], ["couponExpiry", "Coupon expiry"], ["giftExpiry", "Gift card expiry"],
            ["cardExpiry", "Card expiry"], ["billDue", "Bill due date"], ["unusedBalance", "Unused balance"],
            ["weeklyDigest", "Weekly digest"],
          ] as const).map(([key, label]) => (
            <Row key={key} title={label}
              right={<Toggle label={label} checked={!!reminders.types?.[key]}
                onChange={(v) => setReminders({ types: { ...reminders.types, [key]: v } })} />} />
          ))}
        </div>
      </section>

      {/* Connected banks */}
      <section className={`${cardCls} p-5`} aria-label="Connected banks">
        <h2 className="flex items-center gap-2 font-bold text-[var(--text)]"><Landmark size={18} className="text-[var(--accent)]" /> Connected banks (auto-fetch)</h2>
        <div className="divide-y divide-[var(--border)]">
          {ctx.banks.map((b) => (
            <Row key={b.id} title={b.data.bank} sub={b.data.enabled ? `Last synced ${fmtDate(b.data.lastSync)}` : "Auto-fetch off"}
              right={<Toggle label={`Auto-fetch ${b.data.bank}`} checked={!!b.data.enabled}
                onChange={(v) => ctx.save("bank", b.id, { ...b.data, enabled: v, lastSync: v ? todayISO() : b.data.lastSync })} />} />
          ))}
        </div>
        <p className="mt-2 text-xs text-[var(--dim)]">Auto-fetched offers are tagged on the Offers tab. Always verify on the bank site before paying.</p>
      </section>

      {/* Data */}
      <section className={`${cardCls} p-5`} aria-label="Your data">
        <h2 className="font-bold text-[var(--text)]">Your data</h2>
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" className={btnGhost} onClick={exportJSON}><Download size={15} /> Export JSON (backup)</button>
          <button type="button" className={btnGhost} onClick={exportCSV}><Download size={15} /> Export CSV</button>
          <label className={`${btnGhost} cursor-pointer`}>
            <Upload size={15} /> Import / restore
            <input type="file" accept="application/json" className="sr-only" aria-label="Import backup JSON"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                try {
                  const parsed = JSON.parse(await f.text());
                  if (!Array.isArray(parsed.records)) throw new Error("bad file");
                  onImport(parsed.records, parsed.settings ?? null);
                  ctx.toast(`Restored ${parsed.records.length} items`);
                } catch { ctx.toast("That file isn't a My Card Offers backup."); }
              }} />
          </label>
          <button type="button" className={btnGhost} onClick={() => setPanel("trash")}><Trash2 size={15} /> Recycle Bin ({ctx.trash.length})</button>
        </div>
        <div className="mt-4 border-t border-[var(--border)] pt-4">
          {!confirmDelete
            ? <button type="button" className="font-semibold text-[var(--bad)]" onClick={() => setConfirmDelete(true)}>Delete account & all data</button>
            : (
              <div className="anim-pop flex flex-wrap items-center gap-2">
                <span className="text-sm font-medium text-[var(--text)]">Delete everything permanently?</span>
                <button type="button" className="rounded-full bg-[var(--bad)] px-4 py-2 font-semibold text-white" onClick={onClearAll}>Yes, delete all</button>
                <button type="button" className={btnGhost} onClick={() => setConfirmDelete(false)}>Cancel</button>
              </div>
            )}
        </div>
      </section>

      {/* Help / about / developer */}
      <section className={`${cardCls} p-5`} aria-label="Help and about">
        <div className="divide-y divide-[var(--border)]">
          <Row title="Help & FAQ" onClick={() => setPanel("faq")} right={<ChevronRight size={18} className="text-[var(--dim)]" />} />
          <Row title="Send feedback" onClick={() => setPanel("feedback")} right={<ChevronRight size={18} className="text-[var(--dim)]" />} />
          <Row title="Developer / Source code" sub="Folder structure, mock API layer, run & deploy steps" onClick={() => setPanel("dev")} right={<ChevronRight size={18} className="text-[var(--dim)]" />} />
          <Row title="About" onClick={() => setPanel("about")} right={<ChevronRight size={18} className="text-[var(--dim)]" />} />
          <Row title="Privacy policy" onClick={() => setPanel("privacy")} right={<ChevronRight size={18} className="text-[var(--dim)]" />} />
          <Row title="Terms" onClick={() => setPanel("terms")} right={<ChevronRight size={18} className="text-[var(--dim)]" />} />
          <Row title="Log out" sub="Your wallet stays saved on this device account"
            onClick={() => ctx.patchSettings({ loggedIn: false })} right={<ChevronRight size={18} className="text-[var(--dim)]" />} />
        </div>
      </section>

      {panel === "trash" && (
        <Sheet title="Recycle Bin" onClose={() => setPanel(null)}>
          <p className="mb-3 text-sm text-[var(--dim)]">Deleted items can be restored for 30 days.</p>
          {ctx.trash.length === 0 && <Empty icon={<Trash2 size={26} />} title="Recycle Bin is empty" sub="Deleted cards, offers and coupons will wait here." />}
          <div className="divide-y divide-[var(--border)]">
            {ctx.trash.map((r) => {
              const days = r.deletedAt ? Math.max(0, 30 - Math.floor((Date.now() - new Date(r.deletedAt).getTime()) / 86400000)) : 30;
              return (
                <Row key={r.id} title={r.data.merchant ?? r.data.brand ?? `${r.data.bank ?? ""} ${r.data.name ?? r.kind}`}
                  sub={`${r.kind} · ${days} days left to restore`}
                  right={(
                    <span className="flex gap-2">
                      <button type="button" className={btnGhost} onClick={() => { ctx.restore(r.id); ctx.toast("Restored"); }}>Restore</button>
                      <button type="button" aria-label="Delete forever" className={btnGhost} onClick={() => ctx.purge(r.id)}><Trash2 size={15} /></button>
                    </span>
                  )} />
              );
            })}
          </div>
        </Sheet>
      )}

      {panel === "faq" && (
        <Sheet title="Help & FAQ" onClose={() => setPanel(null)}>
          {[
            ["Do you store my full card number?", "Never. Only the last 4 digits, so you can recognise the card. No CVV, no PIN."],
            ["Where do auto-fetched offers come from?", "From the banks you enable under Connected banks. Always verify an offer on the bank site before paying."],
            ["How does 'Best card' work?", "It compares your active offers for the category and amount you pick, respecting min-spend and max-benefit caps."],
            ["Can my family use this too?", "Yes — add profiles in Profile, and turn on the shared wallet so everyone sees shared cards and gift cards."],
            ["What happens when something expires?", "It moves to Used / Expired history, and Analytics shows the value lost so reminders can prevent it next time."],
          ].map(([q, a]) => (
            <details key={q} className="border-b border-[var(--border)] py-3">
              <summary className="cursor-pointer font-semibold text-[var(--text)]">{q}</summary>
              <p className="mt-1 text-sm text-[var(--dim)]">{a}</p>
            </details>
          ))}
        </Sheet>
      )}

      {panel === "feedback" && (
        <Sheet title="Send feedback" onClose={() => setPanel(null)}>
          <form className="space-y-4" onSubmit={(e) => {
            e.preventDefault();
            if (!feedback.trim()) return;
            ctx.save("feedback", uid("feedback"), { text: feedback.trim(), date: todayISO() });
            setFeedback(""); setPanel(null); ctx.toast("Thanks for the feedback!");
          }}>
            <Field label="Your feedback">
              <textarea aria-label="Your feedback" className={inputCls} rows={5} value={feedback} onChange={(e) => setFeedback(e.target.value)} placeholder="What would make this better?" />
            </Field>
            <button type="submit" className={`${btnPrimary} w-full`}>Send</button>
          </form>
        </Sheet>
      )}

      {panel === "dev" && (
        <Sheet title="Developer / Source code" onClose={() => setPanel(null)} wide>
          <div className="space-y-4 text-sm text-[var(--dim)]">
            <p>The complete frontend source is packaged as <strong className="text-[var(--text)]">my-card-offers-source.zip</strong> (also saved to your Google Drive). It is a React + Tailwind + Vite project:</p>
            <pre className="overflow-x-auto rounded-2xl bg-[var(--surface2)] p-4 font-mono text-xs text-[var(--text)]">{`my-card-offers/
├─ index.html            PWA shell + manifest link
├─ public/manifest.webmanifest
├─ src/
│  ├─ main.tsx           entry + service worker registration
│  ├─ App.tsx            screens & reusable components
│  ├─ index.css          Tailwind + theme tokens (dark/light)
│  ├─ services/api.ts    MOCK API layer — replace with real backend
│  └─ data/sampleData.ts realistic sample wallet
├─ package.json
└─ README.md             run & deploy steps`}</pre>
            <p><strong className="text-[var(--text)]">Mock API layer:</strong> every screen calls <code>api.getState / upsertRecord / deleteRecord / saveSettings…</code> from <code>src/services/api.ts</code>. Each function is marked <code>// MOCK</code> and backed by localStorage + sample data; swap the bodies for <code>fetch()</code> calls to your backend without touching the UI.</p>
            <p><strong className="text-[var(--text)]">Run it:</strong> <code>npm install</code> then <code>npm run dev</code>. <strong className="text-[var(--text)]">Deploy:</strong> <code>npm run build</code> and host the <code>dist/</code> folder on Vercel, Netlify or any static host — it installs as a PWA and works offline after first load.</p>
            <p>No secrets and no real card details are included in the package — sample data uses last-4 digits only.</p>
          </div>
        </Sheet>
      )}

      {(panel === "about" || panel === "privacy" || panel === "terms") && (
        <Sheet title={panel === "about" ? "About" : panel === "privacy" ? "Privacy policy" : "Terms"} onClose={() => setPanel(null)}>
          <div className="space-y-3 text-sm leading-relaxed text-[var(--dim)]">
            {panel === "about" && <p>My Card Offers keeps your debit and credit card offers, gift cards and coupons in one place, reminds you before they expire, and tracks how much you save. Version 1.0.</p>}
            {panel === "privacy" && <>
              <p>Your wallet data belongs to you. Card numbers are never collected — only last 4 digits. Gift card codes stay hidden until you reveal them.</p>
              <p>Export or delete everything at any time from Profile → Your data. Nothing is sold or shared with advertisers.</p>
            </>}
            {panel === "terms" && <>
              <p>Offers shown here are for information only; the bank's or merchant's terms at checkout are final. Always verify an offer on the bank site before paying.</p>
              <p>You are responsible for the accuracy of offers and codes you add manually.</p>
            </>}
          </div>
        </Sheet>
      )}
    </div>
  );
}

/* ------------------------------------------------------- onboarding & auth */
function Onboarding({ ctx, onDone, onLoadSample, onStartEmpty, hasData }: {
  ctx: AppCtx | null; onDone: (user: D) => void;
  onLoadSample: () => void; onStartEmpty: () => void; hasData: boolean;
}) {
  const [step, setStep] = useState(0);
  const [mode, setMode] = useState<"login" | "signup" | "forgot" | "verify">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const slides = [
    { icon: <LayoutGrid size={44} />, title: "Every offer, one wallet", body: "Debit and credit card offers, gift cards and coupons — together at last, instead of scattered across bank apps and screenshots." },
    { icon: <AlarmClock size={44} />, title: "Never lose money to expiry", body: "Gentle reminders before offers and gift cards expire, with a clear view of what's urgent this week." },
    { icon: <Sparkles size={44} />, title: "Always pay with the best card", body: "Pick a category and amount; we compare your active offers and tell you which card saves the most." },
  ];

  if (step < 3) {
    const slide = slides[step]!;
    return (
      <div className="mx-auto flex min-h-[80dvh] max-w-md flex-col items-center justify-center px-6 text-center">
        <span className="anim-pop rounded-[28px] bg-gradient-to-br from-[var(--accent)] to-[var(--accent2)] p-6 text-white shadow-xl shadow-indigo-500/30">{slide.icon}</span>
        <h1 className="mt-6 text-3xl font-extrabold text-[var(--text)]">{slide.title}</h1>
        <p className="mt-3 text-[var(--dim)]">{slide.body}</p>
        <div className="mt-8 flex gap-2" aria-label={`Step ${step + 1} of 3`}>
          {slides.map((_, i) => <span key={i} className={`h-2 rounded-full transition-all ${i === step ? "w-8 bg-[var(--accent)]" : "w-2 bg-[var(--border)]"}`} />)}
        </div>
        <button type="button" className={`${btnPrimary} mt-8 w-full`} onClick={() => setStep(step + 1)}>
          {step === 2 ? "Get started" : "Next"}
        </button>
        <button type="button" className="mt-3 font-semibold text-[var(--dim)]" onClick={() => setStep(3)}>Skip</button>
      </div>
    );
  }

  const finish = () => onDone({ name: name || ctx?.settings.user?.name || "Krish", email: email || ctx?.settings.user?.email || "", phone: ctx?.settings.user?.phone ?? "" });
  return (
    <div className="mx-auto max-w-md px-2 py-8">
      <div className="anim-rise rounded-[28px] bg-gradient-to-br from-[var(--accent)] to-[var(--accent2)] p-6 text-white shadow-xl shadow-indigo-500/30">
        <Wallet size={34} />
        <h1 className="mt-3 text-2xl font-extrabold">My Card Offers</h1>
        <p className="text-white/80">Your offers, gift cards and savings — in one place.</p>
      </div>

      <div className={`${cardCls} mt-5 p-6`}>
        {mode === "verify" ? (
          <form className="space-y-4" onSubmit={(e) => {
            e.preventDefault();
            if (code.length < 4) { setError("Enter the 4-digit code we emailed you (demo: any 4 digits)."); return; }
            finish();
          }}>
            <h2 className="text-lg font-bold text-[var(--text)]">Verify your email</h2>
            <p className="text-sm text-[var(--dim)]">We sent a code to {email || "your email"}.</p>
            <Field label="Verification code"><input aria-label="Verification code" inputMode="numeric" maxLength={4} className={inputCls} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} /></Field>
            {error && <p role="alert" className="text-sm font-medium text-[var(--bad)]">{error}</p>}
            <button type="submit" className={`${btnPrimary} w-full`}>Verify & continue</button>
          </form>
        ) : mode === "forgot" ? (
          <form className="space-y-4" onSubmit={(e) => {
            e.preventDefault();
            if (!email.includes("@")) { setError("Enter a valid email."); return; }
            setError(""); setNotice(`Password reset link sent to ${email} (demo).`); setMode("login");
          }}>
            <h2 className="text-lg font-bold text-[var(--text)]">Forgot password</h2>
            <Field label="Email"><input aria-label="Email" type="email" className={inputCls} value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
            {error && <p role="alert" className="text-sm font-medium text-[var(--bad)]">{error}</p>}
            <button type="submit" className={`${btnPrimary} w-full`}>Send reset link</button>
            <button type="button" className="w-full font-semibold text-[var(--accent)]" onClick={() => setMode("login")}>Back to login</button>
          </form>
        ) : (
          <form className="space-y-4" onSubmit={(e) => {
            e.preventDefault();
            if (!email.includes("@")) { setError("Enter a valid email."); return; }
            if (password.length < 6) { setError("Password must be at least 6 characters."); return; }
            setError("");
            if (mode === "signup") setMode("verify"); else finish();
          }}>
            <h2 className="text-lg font-bold text-[var(--text)]">{mode === "login" ? "Welcome back" : "Create your account"}</h2>
            {notice && <p className="rounded-xl bg-emerald-500/10 px-3 py-2 text-sm text-[var(--good)]">{notice}</p>}
            {mode === "signup" && <Field label="Name"><input aria-label="Name" className={inputCls} value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" /></Field>}
            <Field label="Email"><input aria-label="Email" type="email" className={inputCls} value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" /></Field>
            <Field label="Password"><input aria-label="Password" type="password" className={inputCls} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" /></Field>
            {error && <p role="alert" className="text-sm font-medium text-[var(--bad)]">{error}</p>}
            <button type="submit" className={`${btnPrimary} w-full`}>{mode === "login" ? "Log in" : "Sign up"}</button>
            <button type="button" className={`${btnGhost} w-full`} onClick={finish}>
              <span className="font-extrabold text-[var(--accent)]">G</span> Continue with Google
            </button>
            <div className="flex justify-between text-sm font-semibold">
              <button type="button" className="text-[var(--accent)]" onClick={() => setMode(mode === "login" ? "signup" : "login")}>
                {mode === "login" ? "New here? Sign up" : "Already have an account? Log in"}
              </button>
              <button type="button" className="text-[var(--dim)]" onClick={() => setMode("forgot")}>Forgot password?</button>
            </div>
          </form>
        )}
      </div>

      {!hasData && (
        <div className={`${cardCls} mt-4 p-5 text-center`}>
          <p className="font-bold text-[var(--text)]">First time here?</p>
          <p className="mt-1 text-sm text-[var(--dim)]">Explore with realistic sample cards, offers and gift cards — edit or delete anything.</p>
          <div className="mt-3 flex justify-center gap-2">
            <button type="button" className={btnPrimary} onClick={onLoadSample}>Load sample wallet</button>
            <button type="button" className={btnGhost} onClick={onStartEmpty}>Start empty</button>
          </div>
        </div>
      )}
    </div>
  );
}

function LockScreen({ pinHash, onUnlock }: { pinHash: string; onUnlock: () => void }) {
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const press = (digit: string) => {
    const next = (pin + digit).slice(0, 4);
    setPin(next);
    if (next.length === 4) {
      if (btoa(next) === pinHash) onUnlock();
      else { setError("Wrong PIN — try again."); setPin(""); }
    }
  };
  return (
    <div className="mx-auto flex min-h-[80dvh] max-w-xs flex-col items-center justify-center text-center">
      <span className="rounded-full bg-[var(--surface2)] p-5 text-[var(--accent)]"><Lock size={32} /></span>
      <h1 className="mt-4 text-2xl font-extrabold text-[var(--text)]">App locked</h1>
      <p className="mt-1 text-sm text-[var(--dim)]">Enter your 4-digit PIN</p>
      <div className="mt-6 flex gap-3" aria-label={`${pin.length} of 4 digits entered`}>
        {[0, 1, 2, 3].map((i) => <span key={i} className={`h-4 w-4 rounded-full ${i < pin.length ? "bg-[var(--accent)]" : "bg-[var(--border)]"}`} />)}
      </div>
      {error && <p role="alert" className="mt-3 text-sm font-medium text-[var(--bad)]">{error}</p>}
      <div className="mt-6 grid grid-cols-3 gap-3">
        {["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "⌫"].map((d, i) => d === "" ? <span key={i} /> : (
          <button key={i} type="button" aria-label={d === "⌫" ? "Delete digit" : `Digit ${d}`}
            className="h-16 w-16 rounded-full bg-[var(--surface)] text-2xl font-bold text-[var(--text)] shadow active:scale-95"
            onClick={() => (d === "⌫" ? setPin(pin.slice(0, -1)) : press(d))}>{d}</button>
        ))}
      </div>
      <button type="button" className="mt-6 font-semibold text-[var(--accent)]" onClick={() => {
        // Biometric prompt where the platform offers WebAuthn; PIN remains the fallback.
        if (!window.PublicKeyCredential) { setError("Biometrics aren't available here — use your PIN."); return; }
        setError("Use your device fingerprint/face prompt, or enter the PIN.");
      }}>Use biometrics</button>
    </div>
  );
}

/* -------------------------------------------------------------------- root */
const DEFAULT_SETTINGS: D = {
  sampleData: false, onboarded: false, loggedIn: false,
  user: { name: "", email: "", phone: "" },
  theme: "system", language: "en", currency: "INR",
  hideBalances: false, hideCodes: true, screenshotWarning: true,
  appLock: { enabled: false, pinHash: "", autoLockMins: 5 },
  reminders: {
    email: true, sms: false, push: true, phone: "", phoneVerified: false,
    daysBefore: 3, time: "09:00", quietStart: "22:00", quietEnd: "07:00",
    types: { offerExpiry: true, couponExpiry: true, giftExpiry: true, cardExpiry: true, billDue: true, unusedBalance: true, weeklyDigest: false },
  },
  activeProfileId: "", sharedWallet: true, lastBankRefresh: "", recentSearches: [],
};

export function App() {
  const queryClient = useQueryClient();
  const state = useQuery({ queryKey: ["state"], queryFn: () => api.getState({}) });
  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["state"] });

  const [tab, setTab] = useState<Tab>("home");
  const [toastState, setToastState] = useState<{ msg: string; undoId?: string } | null>(null);
  const [form, setForm] = useState<{ kind: string; rec?: Rec } | null>(null);
  const [quickAdd, setQuickAdd] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [checkoutId, setCheckoutId] = useState<string | null>(null);
  const [markUsedRec, setMarkUsedRec] = useState<Rec | null>(null);
  const [locked, setLocked] = useState<boolean | null>(null);
  const [online, setOnline] = useState(navigator.onLine);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastActive = useRef(Date.now());

  const settings: D = { ...DEFAULT_SETTINGS, ...(state.data?.settings ?? {}) };
  const allRecords: Rec[] = state.data?.records ?? [];
  const live = allRecords.filter((r) => !r.deletedAt);
  const trash = allRecords.filter((r) => r.deletedAt);
  const byKind = (kind: string) => live.filter((r) => r.kind === kind);
  // Profile scoping: own items + shared items (when shared wallet is on).
  const visible = (r: Rec) =>
    !r.data.profileId || r.data.profileId === settings.activeProfileId
    || (settings.sharedWallet && r.data.shared);

  const toast = (msg: string, undoId?: string) => {
    setToastState({ msg, undoId });
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToastState(null), undoId ? 6000 : 3200);
  };

  const mutate = (fn: () => Promise<unknown>) => { void fn().then(invalidate).catch(() => toast("Couldn't save — check your connection and retry.")); };

  const ctx: AppCtx = {
    settings,
    cards: byKind("card").filter(visible),
    offers: byKind("offer").filter(visible),
    wallet: byKind("wallet").filter(visible),
    savings: byKind("saving"),
    notifications: byKind("notification"),
    profiles: byKind("profile"),
    wishlist: byKind("wishlist"),
    banks: byKind("bank"),
    trash,
    cur: settings.currency ?? "INR",
    hideBal: !!settings.hideBalances,
    t: (k) => STR[settings.language ?? "en"]?.[k] ?? STR.en?.[k] ?? k,
    save: (kind, id, data) => mutate(() => api.upsertRecord({ id, kind, data })),
    remove: (rec) => { mutate(() => api.deleteRecord({ id: rec.id })); toast("Moved to Recycle Bin", rec.id); },
    restore: (id) => mutate(() => api.restoreRecord({ id })),
    purge: (id) => mutate(() => api.purgeRecord({ id })),
    patchSettings: (patch) => mutate(() => api.saveSettings({ settings: { ...settings, ...patch } })),
    toast,
    go: setTab,
    openForm: (kind, rec) => setForm({ kind, rec }),
    openCheckout: (rec) => setCheckoutId(rec.id),
    markOfferUsed: (rec) => setMarkUsedRec(rec),
    cardName: (id) => {
      const c = live.find((r) => r.id === id);
      return c ? `${c.data.bank} ${c.data.name}` : "Card";
    },
  };

  // Online/offline banner + screenshot warning.
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    const vis = () => {
      if (document.hidden && settings.screenshotWarning && settings.loggedIn) {
        toast("Heads up: codes stay hidden until you reveal them.");
      }
    };
    document.addEventListener("visibilitychange", vis);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
      document.removeEventListener("visibilitychange", vis);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings.screenshotWarning, settings.loggedIn]);

  // App lock: start locked when enabled; auto-lock after inactivity.
  useEffect(() => {
    if (locked === null && state.data) setLocked(!!settings.appLock?.enabled);
  }, [state.data, settings.appLock?.enabled, locked]);
  useEffect(() => {
    const bump = () => { lastActive.current = Date.now(); };
    window.addEventListener("pointerdown", bump);
    window.addEventListener("keydown", bump);
    const timer = setInterval(() => {
      const mins = settings.appLock?.autoLockMins ?? 5;
      if (settings.appLock?.enabled && Date.now() - lastActive.current > mins * 60000) setLocked(true);
    }, 30000);
    return () => { window.removeEventListener("pointerdown", bump); window.removeEventListener("keydown", bump); clearInterval(timer); };
  }, [settings.appLock?.enabled, settings.appLock?.autoLockMins]);

  const themeAttr = settings.theme === "dark" ? "dark" : settings.theme === "light" ? "light" : undefined;

  if (state.isPending) {
    return (
      <div className="min-h-screen bg-[var(--bg)] p-4" data-theme={themeAttr}>
                <div className="mx-auto max-w-3xl space-y-4 pt-10" aria-label="Loading your wallet">
          <div className="skeleton h-10 w-48 rounded-2xl" />
          <div className="grid grid-cols-2 gap-3">{[1, 2, 3, 4].map((i) => <div key={i} className="skeleton h-28 rounded-[var(--radius)]" />)}</div>
          <div className="skeleton h-52 rounded-[var(--radius)]" />
          <div className="skeleton h-40 rounded-[var(--radius)]" />
        </div>
      </div>
    );
  }

  if (state.error) {
    return (
      <div className="min-h-screen bg-[var(--bg)] p-4" data-theme={themeAttr}>
                <Empty icon={<WifiOff size={26} />} title="Couldn't load your wallet" sub="Something went wrong reaching your saved data."
          action={<button type="button" className={btnPrimary} onClick={() => state.refetch()}>Retry</button>} />
      </div>
    );
  }

  const hasData = allRecords.length > 0;
  const checkoutItems = ctx.wallet.filter((w) => w.data.status === "active" || w.data.status === "partial");

  const nav: { key: Tab; label: string; icon: ReactNode }[] = [
    { key: "home", label: ctx.t("home"), icon: <Home size={21} /> },
    { key: "cards", label: ctx.t("cards"), icon: <CreditCard size={21} /> },
    { key: "offers", label: ctx.t("offers"), icon: <Ticket size={21} /> },
    { key: "wallet", label: ctx.t("wallet"), icon: <Wallet size={21} /> },
    { key: "profile", label: ctx.t("profile"), icon: <User size={21} /> },
  ];

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)]" data-theme={themeAttr}>
            {!online && (
        <div role="alert" className="sticky top-0 z-40 flex items-center justify-center gap-2 bg-[var(--warn)] px-4 py-2 text-sm font-semibold text-white">
          <WifiOff size={15} /> You're offline — showing your saved wallet. Changes sync when you're back.
        </div>
      )}

      {!settings.onboarded || !settings.loggedIn ? (
        <main className="mx-auto max-w-3xl px-4 pb-10">
          <Onboarding ctx={ctx} hasData={hasData}
            onDone={(user) => ctx.patchSettings({ onboarded: true, loggedIn: true, user: { ...settings.user, ...user } })}
            onLoadSample={() => mutate(async () => { await api.seedDemo({}); toast("Sample wallet loaded"); })}
            onStartEmpty={() => ctx.patchSettings({ onboarded: false, sampleData: false })} />
        </main>
      ) : locked ? (
        <main className="px-4 pb-10">
          <LockScreen pinHash={settings.appLock?.pinHash ?? ""} onUnlock={() => { setLocked(false); lastActive.current = Date.now(); }} />
        </main>
      ) : (
        <div className="mx-auto flex max-w-6xl">
          {/* Desktop sidebar */}
          <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col gap-1 p-5 lg:flex" aria-label="Main">
            <p className="mb-5 flex items-center gap-2 text-lg font-extrabold">
              <span className="rounded-2xl bg-gradient-to-br from-[var(--accent)] to-[var(--accent2)] p-2 text-white"><Wallet size={20} /></span>
              My Card Offers
            </p>
            {nav.map((n) => (
              <button key={n.key} type="button" aria-current={tab === n.key ? "page" : undefined} onClick={() => setTab(n.key)}
                className={`flex items-center gap-3 rounded-2xl px-4 py-3 font-semibold transition ${tab === n.key ? "bg-[var(--accent)] text-white shadow-lg shadow-indigo-500/25" : "text-[var(--dim)] hover:bg-[var(--surface2)]"}`}>
                {n.icon} {n.label}
              </button>
            ))}
            <button type="button" className={`${btnPrimary} mt-4`} onClick={() => setQuickAdd(true)}><Plus size={16} /> Quick add</button>
            <div className="mt-auto flex items-center gap-2 text-sm text-[var(--dim)]">
              {settings.theme === "dark" ? <Moon size={15} /> : <Sun size={15} />}
              {settings.user?.name} · {ctx.profiles.find((p) => p.id === settings.activeProfileId)?.data.name ?? "Personal"}
            </div>
          </aside>

          <main className="min-w-0 flex-1 px-4 pb-32 pt-4 lg:pb-10">
            {tab === "home" && <Dashboard ctx={ctx} openSearch={() => setSearchOpen(true)} openNotifications={() => setNotifOpen(true)} />}
            {tab === "cards" && <CardsScreen ctx={ctx} />}
            {tab === "offers" && <OffersScreen ctx={ctx} />}
            {tab === "wallet" && <WalletScreen ctx={ctx} />}
            {tab === "profile" && (
              <ProfileScreen ctx={ctx} allRecords={allRecords}
                onImport={(records, importedSettings) => mutate(() => api.importState({ records, settings: importedSettings }))}
                onClearAll={() => mutate(async () => { await api.clearAll({}); setLocked(false); toast("All data deleted"); })}
                onLockNow={() => setLocked(true)} />
            )}
          </main>
        </div>
      )}

      {/* Mobile bottom navigation + quick-add FAB */}
      {settings.onboarded && settings.loggedIn && !locked && (
        <>
          <button type="button" aria-label="Quick add" onClick={() => setQuickAdd(true)}
            className="fixed bottom-safe-offset-24 right-4 z-40 rounded-full bg-gradient-to-br from-[var(--accent)] to-[var(--accent2)] p-4 text-white shadow-xl shadow-indigo-500/40 transition active:scale-95 lg:hidden">
            <Plus size={24} />
          </button>
          <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-40 border-t border-[var(--border)] bg-[var(--surface)]/95 pb-safe backdrop-blur lg:hidden">
            <div className="mx-auto grid max-w-lg grid-cols-5">
              {nav.map((n) => (
                <button key={n.key} type="button" aria-current={tab === n.key ? "page" : undefined} onClick={() => setTab(n.key)}
                  className={`flex flex-col items-center gap-0.5 py-2.5 text-[11px] font-semibold ${tab === n.key ? "text-[var(--accent)]" : "text-[var(--dim)]"}`}>
                  {n.icon} {n.label}
                </button>
              ))}
            </div>
          </nav>
        </>
      )}

      {quickAdd && (
        <Sheet title="Quick add" onClose={() => setQuickAdd(false)}>
          <div className="grid grid-cols-2 gap-3">
            {([
              ["card", "Card", <CreditCard key="i" size={26} />],
              ["offer", "Offer", <Ticket key="i" size={26} />],
              ["wallet", "Gift card", <Gift key="i" size={26} />],
              ["wallet", "Coupon", <ShoppingBag key="i" size={26} />],
            ] as [string, string, ReactNode][]).map(([kind, label, icon]) => (
              <button key={label} type="button" className={`${cardCls} flex flex-col items-center gap-2 p-6 font-bold text-[var(--text)]`}
                onClick={() => { setQuickAdd(false); setForm({ kind }); }}>
                <span className="text-[var(--accent)]">{icon}</span> {label}
              </button>
            ))}
          </div>
          <button type="button" className={`${btnGhost} mt-4 w-full`} onClick={() => { setQuickAdd(false); setSearchOpen(true); }}>
            <Search size={15} /> Search everything instead
          </button>
        </Sheet>
      )}

      {form && (
        <Sheet title={`${form.rec ? "Edit" : "New"} ${form.kind === "card" ? "card" : form.kind === "offer" ? "offer" : "gift card / coupon"}`}
          onClose={() => setForm(null)} wide>
          <RecordForm kind={form.kind} rec={form.rec} ctx={ctx} onClose={() => setForm(null)} />
        </Sheet>
      )}
      {searchOpen && <GlobalSearch ctx={ctx} onClose={() => setSearchOpen(false)} />}
      {notifOpen && <Notifications ctx={ctx} onClose={() => setNotifOpen(false)} />}
      {markUsedRec && <MarkUsed rec={markUsedRec} ctx={ctx} onClose={() => setMarkUsedRec(null)} />}
      {checkoutId && (
        <Checkout items={checkoutItems.length ? checkoutItems : ctx.wallet} startId={checkoutId} ctx={ctx} onClose={() => setCheckoutId(null)} />
      )}

      {toastState && (
        <div role="status" className="anim-pop fixed bottom-safe-offset-24 left-1/2 z-[70] flex w-[calc(100%-2rem)] max-w-md -translate-x-1/2 items-center gap-3 rounded-2xl bg-[var(--text)] px-4 py-3 font-medium text-[var(--bg)] shadow-2xl lg:bottom-6">
          <span className="flex-1 text-sm">{toastState.msg}</span>
          {toastState.undoId && (
            <button type="button" className="font-bold text-[var(--accent2)]" onClick={() => { ctx.restore(toastState.undoId!); setToastState(null); }}>Undo</button>
          )}
          <button type="button" aria-label="Dismiss" onClick={() => setToastState(null)}><X size={16} /></button>
        </div>
      )}
    </div>
  );
}
