// Small shared components + class constants extracted verbatim from
// App.tsx (refactor plan: small components into src/components/).
// Identical names/props; no behaviour change.

import { Component, useEffect, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Star, Trash2, X } from "lucide-react";

export const cardCls = "panel";
export const btnPrimary = "btn btn-primary";
export const btnDanger = "btn btn-danger";
export const btnGhost = "btn btn-secondary";
export const inputCls = "field";
export const labelCls = "field-label";
export const chipCls = "chip";
/* Motion helpers: stagger index custom property (delay capped in CSS),
   count-up numerals that always land on the exact real value, and a
   scroll-reveal wrapper that never hides content without JS/observer. */
export const stagger = (i: number): CSSProperties => ({ "--i": i } as CSSProperties);
export const prefersReducedMotion = () =>
  typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
export function CountUp({ value, format }: { value: number; format: (n: number) => string }) {
  // Always show the exact real value first (never a misleading ₹0/blank
  // or an in-between figure like ₹499 on the way to ₹500); only animate
  // between two real values when the value itself changes.
  const [display, setDisplay] = useState(value);
  const [inView, setInView] = useState(false);
  const hostRef = useRef<HTMLSpanElement>(null);
  const prev = useRef<number | null>(null);
  useEffect(() => {
    const el = hostRef.current;
    if (!el || !("IntersectionObserver" in window) || prefersReducedMotion()) { setInView(true); return; }
    const ob = new IntersectionObserver((es) => {
      if (es.some((e) => e.isIntersecting)) { setInView(true); ob.disconnect(); }
    }, { threshold: 0.35 });
    ob.observe(el);
    return () => ob.disconnect();
  }, []);
  useEffect(() => {
    if (!inView) return;
    const from = prev.current ?? value;
    prev.current = value;
    if (from === value || prefersReducedMotion()) { setDisplay(value); return; }
    let raf = 0;
    const t0 = performance.now();
    const tick = (t: number) => {
      const p = Math.min(1, (t - t0) / 380);
      const eased = 1 - Math.pow(2, -10 * p);
      setDisplay(p >= 1 ? value : from + (value - from) * eased);
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, inView]);
  return (
    <span ref={hostRef} role="img" aria-label={format(value)} className="count-up tabular-nums">
      <span aria-hidden>{format(display)}</span>
    </span>
  );
}
export function Reveal({ children, className }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<"idle" | "armed" | "in">("idle");
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (!("IntersectionObserver" in window) || prefersReducedMotion()) { setState("in"); return; }
    if (el.getBoundingClientRect().top < window.innerHeight * 1.05) { setState("in"); return; }
    setState("armed");
    const ob = new IntersectionObserver(
      (es) => { if (es.some((e) => e.isIntersecting)) { setState("in"); ob.disconnect(); } },
      { threshold: 0.01, rootMargin: "0px 0px 12% 0px" },
    );
    ob.observe(el);
    // Failsafe: content must never stay invisible if the observer
    // misses (fast scroll, resize, short viewports ~540px tall).
    const failsafe = setTimeout(() => { setState("in"); ob.disconnect(); }, 1600);
    return () => { clearTimeout(failsafe); ob.disconnect(); };
  }, []);
  return (
    <div ref={ref} className={`${state === "armed" ? "reveal-init" : state === "in" ? "reveal-init reveal-in" : ""} ${className ?? ""}`}>
      {children}
    </div>
  );
}
/** Segmented control with a sliding indicator pill. */
export function SegTabs<T extends string>({ options, value, onChange, label, className = "" }: {
  options: readonly (readonly [T, string])[]; value: T; onChange: (v: T) => void; label: string; className?: string;
}) {
  const idx = Math.max(0, options.findIndex(([k]) => k === value));
  return (
    <div className={`seg-tabs relative flex max-w-full shrink-0 overflow-x-clip rounded-full bg-[var(--surface2)] p-1 ${className}`} role="tablist" aria-label={label}>
      <span aria-hidden className="seg-indicator absolute inset-y-1 left-1 rounded-full bg-[var(--surface)] shadow"
        style={{ width: `calc((100% - 0.5rem) / ${options.length})`, transform: `translateX(${idx * 100}%)` }} />
      {options.map(([key, text]) => (
        <button key={key} type="button" role="tab" aria-selected={value === key} onClick={() => onChange(key)}
          className={`seg-tab relative z-10 min-w-0 flex-1 basis-0 whitespace-nowrap rounded-full px-2 py-2.5 text-center text-[13px] font-semibold transition-colors duration-300 sm:px-4 sm:text-sm ${value === key ? "text-[var(--text)]" : "text-[var(--dim)]"}`}>
          {text}
        </button>
      ))}
    </div>
  );
}

/* -------------------------------------------------------- small components */
/** Avatar initials: first grapheme of the first two name words.
 *  Handles Hindi/combining marks and emoji without splitting them,
 *  strips an email domain, and never shows placeholder names ("Me"/"U"). */
export function avatarInitials(name: string): string {
  const clean = String(name ?? "").split("@")[0]!.replace(/[._-]+/g, " ").trim();
  if (!clean || /^(me|u|user|guest)$/i.test(clean)) return "?";
  const firstGrapheme = (word: string): string => {
    try {
      const seg = new Intl.Segmenter(undefined, { granularity: "grapheme" });
      return [...seg.segment(word)][0]?.segment ?? "";
    } catch { return Array.from(word)[0] ?? ""; }
  };
  return clean.split(/\s+/).filter(Boolean).slice(0, 2)
    .map(firstGrapheme).join("").toUpperCase() || "?";
}
export function Avatar({ name, size = 44 }: { name: string; size?: number }) {
  const initials = avatarInitials(name);
  return (
    <span aria-hidden className="flex shrink-0 items-center justify-center rounded-xl font-semibold text-[var(--bg)] ring-1 ring-inset ring-[var(--border-strong)]"
      style={{ width: size, height: size, background: "var(--text)", fontSize: size * 0.36 }}>
      {initials}
    </span>
  );
}
export function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} onClick={() => onChange(!checked)}
      className={`toggle-track relative h-6 w-11 shrink-0 rounded-full ${checked ? "bg-[var(--text)]" : "bg-[var(--border)]"}`}>
      <span className={`toggle-knob absolute top-0.5 h-5 w-5 rounded-full shadow ${checked ? "left-[22px] bg-[var(--bg)]" : "left-0.5 bg-[var(--surface)]"}`} />
    </button>
  );
}
export function Row({ title, sub, right, onClick, leading }: { title: string; sub?: string; right?: ReactNode; onClick?: () => void; leading?: ReactNode }) {
  const inner = (
    <>
      {leading && <span className="shrink-0">{leading}</span>}
      <span className="brand-row-text min-w-0 flex-1 text-left">
        <span className="block break-words font-medium text-[var(--text)]">{title}</span>
        {sub && <span className="block break-words text-sm text-[var(--dim)]">{sub}</span>}
      </span>
      {right}
    </>
  );
  return onClick
    ? <button type="button" onClick={onClick} className="brand-row flex w-full items-start gap-3 py-3 text-left">{inner}</button>
    : <div className="brand-row flex items-start gap-3 py-3">{inner}</div>;
}
export function Sheet({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const restoreRef = useRef<Element | null>(null);
  useEffect(() => {
    restoreRef.current = document.activeElement;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    // Lock background scroll while a sheet is open (nested sheets restore
    // the previous value, so closing the top one keeps the lock).
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
      if (restoreRef.current instanceof HTMLElement) restoreRef.current.focus();
    };
  }, [onClose]);
  // Portal to <body>: sheets opened from inside transformed/animated page
  // sections (carousel, reveal) otherwise inherit that containing block —
  // the dialog rendered as an offscreen thin strip and the fixed FAB /
  // bottom nav (later siblings) painted over its controls. Theme tokens
  // still apply: data-theme is mirrored onto <html> by App.
  return createPortal(
    <div className="sheet-backdrop anim-backdrop fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-[2px] sm:items-center" role="dialog" aria-modal="true" aria-label={title}
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className={`anim-sheet sheet-panel max-h-[92dvh] w-full min-w-0 overflow-x-clip overflow-y-auto rounded-t-2xl border-t border-[var(--border)] bg-[var(--bg)] p-5 pb-safe shadow-2xl sm:rounded-2xl sm:border ${wide ? "sm:max-w-2xl" : "sm:max-w-lg"}`}>
        <div className="mb-4 flex items-start justify-between gap-3">
          <h2 className="sheet-title font-display min-w-0 flex-1 text-xl font-semibold text-[var(--text)]">{title}</h2>
          <button ref={closeRef} type="button" aria-label="Close" onClick={onClose} className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full bg-[var(--surface2)] p-2 text-[var(--text)]"><X size={18} /></button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}
export function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="block"><span className={labelCls}>{label}</span>{children}</label>;
}
/* Kinetic headline: each word rises out of a clip mask (award-site hero
   pattern, adapted). Screen readers get the plain title via aria-label. */
export function Kinetic({ text, className }: { text: string; className?: string }) {
  return (
    <span className={`kinetic text-balance ${className ?? ""}`} role="text" aria-label={text}>
      {text.split(" ").map((w, i) => (
        <span key={i} aria-hidden className="kw"><span style={{ "--i": i } as CSSProperties}>{w}{i < text.split(" ").length - 1 ? "\u00a0" : ""}</span></span>
      ))}
    </span>
  );
}
/* Bank/merchant marquee — social-proof ticker from the inspiration
   galleries, kept to onboarding/auth so daily screens stay calm. */
export const MARQUEE_NAMES = ["HDFC Bank", "SBI Card", "ICICI Bank", "Axis Bank", "Kotak", "Amex", "RuPay", "Amazon", "Flipkart", "Swiggy", "Zomato", "BookMyShow", "Myntra", "BigBasket", "Blinkit", "Zepto"];
export function Marquee() {
  const row = [...MARQUEE_NAMES, ...MARQUEE_NAMES];
  return (
    <div className="marquee mt-7 w-full" aria-hidden>
      <div className="marquee-track">
        {row.map((n, i) => <span key={i} className="marquee-item">{n}</span>)}
      </div>
    </div>
  );
}
export function Empty({ icon, title, sub, action }: { icon: ReactNode; title: string; sub: string; action?: ReactNode }) {
  return (
    <div className="anim-rise empty-pool spotlight flex flex-col items-center gap-2 px-6 py-12 text-center"
      onPointerMove={spotlightMove}>
      <span className="empty-rings anim-pop empty-halo mt-4 rounded-full border border-[var(--border-strong)]/60 p-4 text-[var(--accent)]">
        {icon}
        <svg aria-hidden viewBox="0 0 100 24" className="pointer-events-none absolute -bottom-7 left-1/2 w-24 -translate-x-1/2">
          <path d="M4 22 C 34 2, 66 2, 96 22" fill="none" stroke="var(--border-strong)" strokeWidth="1.2" opacity=".55" />
        </svg>
      </span>
      <p className="font-display mt-5 text-lg font-semibold text-[var(--text)]">{title}</p>
      <p className="max-w-xs text-sm text-[var(--dim)]">{sub}</p>
      {action}
    </div>
  );
}
export function Progress({ value, max, color = "var(--accent)" }: { value: number; max: number; color?: string }) {
  const pct = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;
  return (
    <div className="h-2 overflow-hidden rounded-full bg-[var(--surface2)]" role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
      <div className="progress-fill h-full w-full rounded-full" style={{ transform: `scaleX(${pct / 100})`, background: color }} />
    </div>
  );
}
export function SwipeRow({ onSwipeRight, onSwipeLeft, children }: { onSwipeRight?: () => void; onSwipeLeft?: () => void; children: ReactNode }) {
  const [dx, setDx] = useState(0);
  const start = useRef<number | null>(null);
  return (
    <div className="swipe-row relative overflow-hidden rounded-[var(--radius)]">
      {/* Reveal actions only while actually swiping — at rest they used
          to peek past the card corners as a duplicate delete/star. */}
      <div aria-hidden className="absolute inset-0 flex items-center justify-between px-4 text-white"
        style={{ opacity: dx === 0 ? 0 : 1, pointerEvents: "none" }}>
        <span className="rounded-full bg-[var(--warn)] p-2"><Star size={16} /></span>
        <span className="rounded-full bg-[var(--bad)] p-2"><Trash2 size={16} /></span>
      </div>
      <div style={{ transform: `translateX(${dx}px)` }} className="relative touch-pan-y transition-transform duration-150"
        onTouchStart={(e) => { start.current = e.touches[0]?.clientX ?? null; }}
        onTouchMove={(e) => { if (start.current != null) setDx(Math.max(-110, Math.min(110, (e.touches[0]?.clientX ?? start.current) - start.current))); }}
        onTouchEnd={() => {
          if (dx > 80) onSwipeRight?.();
          if (dx < -80) onSwipeLeft?.();
          setDx(0); start.current = null;
        }}>{children}</div>
    </div>
  );
}
/** Cursor-light tracking for .spotlight panels (CSS var --mx/--my). */
export const spotlightMove = (e: PointerEvent<HTMLElement>) => {
  const el = e.currentTarget;
  const r = el.getBoundingClientRect();
  el.style.setProperty("--mx", `${((e.clientX - r.left) / Math.max(1, r.width)) * 100}%`);
  el.style.setProperty("--my", `${((e.clientY - r.top) / Math.max(1, r.height)) * 100}%`);
};

/** Error boundary for lazy chunks (Card Insights, Offer Assistant):
 *  a stale-deploy chunk 404 or a render throw must show a retry card,
 *  never a blank/black screen. Retry remounts; Reload fetches fresh
 *  chunks after a deploy. */
export class LazyBoundary extends Component<
  { label: string; children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="panel p-6 text-center" role="alert">
        <p className="font-bold text-[var(--text)]">{this.props.label} couldn't load</p>
        <p className="mt-1 text-sm text-[var(--dim)]">
          This can happen right after an app update. Retry, or reload to fetch the latest version.
        </p>
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          <button type="button" className={btnPrimary}
            onClick={() => this.setState({ failed: false })}>Retry</button>
          <button type="button" className={btnGhost}
            onClick={() => window.location.reload()}>Reload app</button>
        </div>
      </div>
    );
  }
}
