// Small shared components + class constants extracted verbatim from
// App.tsx (refactor plan: small components into src/components/).
// Identical names/props; no behaviour change.

import { Component, useEffect, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Check, Copy, Star, Trash2, X } from "lucide-react";
import { copyText } from "../lib/clipboard";

/* Black + white premium identity (Fresh Fintech palette cancelled
   2026-12-19): matte black / charcoal / warm white, Fraunces +
   Manrope. Shared surfaces use theme tokens
   (--bg/--surface/--surface2/--text/--dim/--border/--accent) so no
   label is ever dark-on-dark or white-on-white; only semantic
   green/amber/red and the gold discount badge keep fixed colours. */
export const STITCH = {
  indigo: "#111111", violet: "#2B2B2B", mint: "#14632F", coral: "#B42318",
  amber: "#D6B878", periwinkle: "#F4F4F2", navy: "#111111", white: "#FFFFFF",
  gradient: "linear-gradient(135deg,#111111 0%,#2B2B2B 100%)",
} as const;
export const cardCls = "panel min-w-0 rounded-[24px]! border! border-[var(--border)]! bg-[var(--surface)]! text-[var(--text)] shadow-[0_12px_32px_-18px_rgba(0,0,0,0.35)]";
export const btnPrimary = "btn btn-primary min-h-11 rounded-full! bg-[#ff4d00]! px-5 font-bold text-[#1a0d00]! shadow-[0_10px_24px_-12px_rgba(0,0,0,0.85)]";
export const btnDanger = "btn btn-danger min-h-11 rounded-full! bg-[#B42318]! px-5 font-bold text-white!";
export const btnGhost = "btn btn-secondary min-h-11 rounded-full! border! border-[var(--border-strong)]! bg-[var(--surface)]! px-5 font-semibold text-[var(--accent)]!";
export const inputCls = "field min-h-11 w-full min-w-0 rounded-[16px]! border! border-[var(--border-strong)]! bg-[var(--surface)]! px-4 text-[var(--text)]! placeholder:text-[var(--dim)] focus:border-[var(--accent)]! focus:outline-none focus:ring-4 focus:ring-[var(--accent)]/25";
export const labelCls = "field-label mb-1.5 block text-[13px] font-semibold text-[var(--text)]";
/* No legacy .chip class: its unlayered CSS overrode Tailwind
   selected-state/contrast utilities (white-on-periwinkle tabs). */
export const chipCls = "inline-flex min-h-8 max-w-full items-center gap-1.5 whitespace-normal break-words rounded-full bg-[var(--surface2)] px-3 py-1 text-left text-xs font-semibold text-[var(--accent)]";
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
/** Segmented pill tabs. Wraps (never squeezes/clips) at 320-414px:
    each tab keeps a 44px target and a readable basis, selected tab is
    the black (light) / white (dark) pill. Same API/handlers as before. */
export function SegTabs<T extends string>({ options, value, onChange, label, className = "" }: {
  options: readonly (readonly [T, string])[]; value: T; onChange: (v: T) => void; label: string; className?: string;
}) {
  const uniqueOptions = [...new Map(options.map((o) => [o[0], o] as const)).values()];
  return (
    <div className={`seg-tabs flex max-w-full flex-wrap gap-1 rounded-[24px] border border-[var(--border)] bg-[var(--surface2)] p-1 min-[560px]:rounded-full ${className}`} role="tablist" aria-label={label}>
      {uniqueOptions.map(([key, text]) => (
        <button key={key} type="button" role="tab" aria-selected={value === key} onClick={() => onChange(key)}
          className={`seg-tab min-h-11 min-w-0 flex-1 basis-[calc(50%-0.25rem)] break-words rounded-full px-3 py-2.5 text-center text-[13px] font-bold leading-tight transition min-[560px]:basis-0 sm:px-4 sm:text-sm ${value === key ? "bg-[linear-gradient(135deg,#111111,#2B2B2B)] text-white shadow-[0_8px_20px_-10px_rgba(0,0,0,0.9)] ring-2 ring-inset ring-white/40" : "text-[var(--dim)] hover:bg-[var(--surface)] hover:text-[var(--text)]"}`}>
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
    <span aria-hidden className="flex shrink-0 items-center justify-center rounded-full font-bold text-white shadow-[0_8px_20px_-10px_rgba(0,0,0,0.9)]"
      style={{ width: size, height: size, background: "linear-gradient(135deg,#111111,#2B2B2B)", fontSize: size * 0.36 }}>
      {initials}
    </span>
  );
}
export function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} onClick={() => onChange(!checked)}
      className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full">
      <span aria-hidden className={`toggle-track-stitch relative block h-7 w-12 rounded-full transition-colors ${checked ? "bg-[linear-gradient(135deg,#111111,#2B2B2B)]" : "bg-[var(--surface-3)] ring-1 ring-inset ring-[var(--border-strong)]"}`}>
        <span className={`toggle-knob-stitch absolute top-1 h-5 w-5 rounded-full bg-white shadow ring-1 ring-black/15 transition-all ${checked ? "left-[26px]" : "left-1"}`} />
      </span>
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
    ? <button type="button" onClick={onClick} className="brand-row flex min-h-11 w-full items-start gap-3 rounded-[16px] px-2 py-3 text-left">{inner}</button>
    : <div className="brand-row flex min-h-11 items-start gap-3 px-2 py-3">{inner}</div>;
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
    <div className="sheet-backdrop anim-backdrop fixed inset-0 z-50 flex items-end justify-center bg-[#111111]/55 backdrop-blur-[2px] sm:items-center" role="dialog" aria-modal="true" aria-label={title}
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className={`anim-sheet sheet-panel max-h-[92dvh] w-full min-w-0 overflow-x-clip overflow-y-auto rounded-t-[28px] border-t border-[var(--border)] bg-[var(--bg)] text-[var(--text)] p-4 min-[480px]:p-5 pb-safe shadow-2xl sm:rounded-[24px] sm:border ${wide ? "sm:max-w-2xl" : "sm:max-w-lg"}`}>
        <div className="mb-4 flex items-start justify-between gap-3">
          <h2 className="sheet-title font-['Fraunces',Manrope,system-ui,sans-serif] tracking-tight min-w-0 flex-1 text-xl font-semibold text-[var(--text)]">{title}</h2>
          <button ref={closeRef} type="button" aria-label="Close" onClick={onClose} className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)] p-2 text-[var(--accent)]"><X size={18} /></button>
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
  const uniqueNames = [...new Set(MARQUEE_NAMES)];
  const row = [...uniqueNames, ...uniqueNames];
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
    <div className="anim-rise empty-pool spotlight flex flex-col items-center gap-2 rounded-[24px] border border-dashed border-[var(--border-strong)] bg-[var(--surface)] px-5 py-10 text-center min-[480px]:px-6 min-[480px]:py-12"
      onPointerMove={spotlightMove}>
      <span className="empty-rings anim-pop empty-halo mt-4 rounded-full bg-[var(--surface2)] p-4 text-[var(--accent)] ring-1 ring-inset ring-[var(--border)]">
        {icon}
        <svg aria-hidden viewBox="0 0 100 24" className="pointer-events-none absolute -bottom-7 left-1/2 w-24 -translate-x-1/2 text-[var(--border-strong)]">
          <path d="M4 22 C 34 2, 66 2, 96 22" fill="none" stroke="currentColor" strokeWidth="1.2" opacity=".55" />
        </svg>
      </span>
      <p className="font-['Fraunces',Manrope,system-ui,sans-serif] tracking-tight mt-5 text-lg font-semibold text-[var(--text)]">{title}</p>
      <p className="max-w-xs text-sm text-[var(--dim)]">{sub}</p>
      {action}
    </div>
  );
}
export function Progress({ value, max, color = "linear-gradient(90deg,#111111,#2B2B2B)" }: { value: number; max: number; color?: string }) {
  const pct = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;
  return (
    <div className="h-2.5 overflow-hidden rounded-full bg-[var(--surface-3)]" role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
      <div className="progress-fill h-full w-full rounded-full" style={{ transform: `scaleX(${pct / 100})`, background: color }} />
    </div>
  );
}
export function SwipeRow({ onSwipeRight, onSwipeLeft, children }: { onSwipeRight?: () => void; onSwipeLeft?: () => void; children: ReactNode }) {
  const [dx, setDx] = useState(0);
  const start = useRef<number | null>(null);
  return (
    <div className="swipe-row relative min-w-0 overflow-hidden rounded-[24px] bg-[var(--surface2)]">
      {/* Reveal actions only while actually swiping — at rest they used
          to peek past the card corners as a duplicate delete/star. */}
      <div aria-hidden className="absolute inset-0 flex items-center justify-between bg-[var(--surface2)] px-4 text-[var(--text)]"
        style={{ opacity: dx === 0 ? 0 : 1, pointerEvents: "none" }}>
        <span className="rounded-full bg-[#D6B878] p-2 text-[#111111]"><Star size={16} /></span>
        <span className="rounded-full bg-[#B42318] p-2 text-white"><Trash2 size={16} /></span>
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
      <div className={`${cardCls} p-5 text-center min-[480px]:p-6`} role="alert">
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

/* Magnetic pull + copy-confirmation button (moved verbatim from App.tsx). */
/** Subtle magnetic pull on desktop (fine pointer, motion allowed). */
export function Magnetic({ children, className }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const enabled = () => typeof window !== "undefined"
    && window.matchMedia("(hover: hover) and (pointer: fine)").matches
    && !prefersReducedMotion();
  return (
    <span ref={ref} className={`magnetic inline-block ${className ?? ""}`}
      onPointerMove={(e) => {
        const el = ref.current;
        if (!el || !enabled()) return;
        const r = el.getBoundingClientRect();
        const dx = (e.clientX - (r.left + r.width / 2)) / r.width;
        const dy = (e.clientY - (r.top + r.height / 2)) / r.height;
        el.dataset.mag = "on";
        el.style.transform = `translate(${dx * 6}px, ${dy * 4}px)`;
      }}
      onPointerLeave={() => {
        const el = ref.current;
        if (!el) return;
        delete el.dataset.mag;
        el.style.transform = "";
      }}>
      {children}
    </span>
  );
}

/** Copy button with animated check confirmation. */
export function CopyButton({ text, toast, label, toastLabel, className, children }: {
  text: string; toast: (m: string) => void;
  /** Accessible action name, e.g. "Copy Swiggy code" — never "Code copied". */
  label: string; toastLabel?: string;
  className?: string; children?: ReactNode;
}) {
  const [done, setDone] = useState(false);
  return (
    <button type="button" aria-label={done ? `${label} — copied` : label} aria-live="polite"
      data-copy-state={done ? "copied" : "idle"}
      className={`${className ?? ""} ${done ? "copy-flash" : ""}`}
      onClick={async () => {
        await copyText(text, toast, toastLabel ?? "Copied");
        setDone(true);
        setTimeout(() => setDone(false), 1600);
      }}>
      {done
        ? <span className="inline-flex items-center gap-1.5"><Check size={18} className="copy-done" /><span className="copy-done-label">Copied</span></span>
        : children ?? <Copy size={18} />}
    </button>
  );
}
