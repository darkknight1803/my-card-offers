// <CardVisual/> — code-rendered realistic card face (React + Tailwind +
// inline SVG/CSS, no images). Renders purely from a CardDesignConfig
// (src/data/cardDesigns.ts): colours, gradient, texture, pattern, chip,
// layout, network position. Bank name is styled text (never a copied
// logo); network marks are simple text/SVG renditions.
//
// Sizing uses container-query units (cqw) so the whole face scales
// proportionally at small/medium/large widths, at the standard card
// ratio 85.6 × 54 mm ≈ 1.586:1 (inverted for vertical cards).

import { useRef, useState, type CSSProperties, type ReactNode } from "react";
import {
  cardAriaLabel, maskedDigits, networkKind,
  type CardDesignConfig, type ChipStyle,
} from "../data/cardDesigns";

export type CardVisualSize = "sm" | "md" | "lg";
const SIZE_WIDTH: Record<CardVisualSize, string> = { sm: "160px", md: "320px", lg: "420px" };

const CHIP_GRADIENTS: Record<ChipStyle, [string, string, string]> = {
  gold: ["#FFE3A3", "#FFB020", "#D98A00"],
  silver: ["#f4f6f8", "#c7ccd4", "#8a929c"],
  dark: ["#4a4a4a", "#262626", "#101010"],
  pale: ["#FFF3D6", "#FFD98A", "#FFB020"],
};

export function ChipMark({ style, widthCqw = 13 }: { style: ChipStyle; widthCqw?: number }) {
  const [a, b, c] = CHIP_GRADIENTS[style];
  const id = `chip-${style}`;
  return (
    <svg aria-hidden viewBox="0 0 44 32" style={{ width: `${widthCqw}cqw`, height: "auto", display: "block" }}>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={a} /><stop offset="55%" stopColor={b} /><stop offset="100%" stopColor={c} />
        </linearGradient>
      </defs>
      <rect x="1" y="1" width="42" height="30" rx="6" fill={`url(#${id})`} stroke="rgba(0,0,0,.35)" strokeWidth="1" />
      <path d="M1 11h13M1 21h13M43 11H30M43 21H30M14 11v10M30 11v10M14 16h16" stroke="rgba(0,0,0,.38)" strokeWidth="1.4" fill="none" />
      <rect x="17" y="11" width="10" height="10" rx="2" fill="none" stroke="rgba(0,0,0,.38)" strokeWidth="1.4" />
    </svg>
  );
}

export function ContactlessMark({ color, widthCqw = 7 }: { color: string; widthCqw?: number }) {
  return (
    <svg aria-hidden viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round"
      style={{ width: `${widthCqw}cqw`, height: "auto", opacity: 0.85, display: "block" }}>
      <path d="M6 8.5a5 5 0 0 1 0 7" /><path d="M9.5 6a8.5 8.5 0 0 1 0 12" /><path d="M13 3.5a12 12 0 0 1 0 17" />
    </svg>
  );
}

/** Simple, accurate network marks as text/SVG (no copied logo artwork). */
export function NetworkMark({ network, color, scale = 1 }: { network: string; color: string; scale?: number }) {
  const kind = networkKind(network);
  const fs = `${5.4 * scale}cqw`;
  if (kind === "mastercard") {
    return (
      <svg aria-hidden viewBox="0 0 52 32" style={{ width: `${15 * scale}cqw`, height: "auto", display: "block" }}>
        <circle cx="20" cy="16" r="13" fill="#eb001b" />
        <circle cx="34" cy="16" r="13" fill="#f79e1b" fillOpacity="0.85" />
      </svg>
    );
  }
  if (kind === "diners") {
    return (
      <span aria-hidden style={{ display: "inline-flex", alignItems: "center", gap: "1.2cqw", color }}>
        <svg viewBox="0 0 44 28" style={{ width: `${12 * scale}cqw`, height: "auto", display: "block" }}>
          <circle cx="16" cy="14" r="11" fill="none" stroke={color} strokeWidth="2.4" />
          <circle cx="29" cy="14" r="11" fill={color} fillOpacity="0.28" stroke={color} strokeWidth="2.4" />
        </svg>
        <span style={{ fontSize: `${3.4 * scale}cqw`, fontWeight: 600, letterSpacing: ".04em" }}>Diners Club</span>
      </span>
    );
  }
  if (kind === "visa") {
    return <span aria-hidden style={{ fontSize: fs, fontWeight: 800, fontStyle: "italic", letterSpacing: ".14em", color }}>VISA</span>;
  }
  if (kind === "rupay") {
    return (
      <span aria-hidden style={{ display: "inline-flex", flexDirection: "column", alignItems: "flex-end", lineHeight: 1 }}>
        <span style={{ fontSize: fs, fontWeight: 800, fontStyle: "italic", color }}>RuPay</span>
        <svg viewBox="0 0 60 8" style={{ width: `${14 * scale}cqw`, height: "auto", display: "block", marginTop: "0.6cqw" }}>
          <path d="M2 6 Q30 -2 58 4" stroke="#f58220" strokeWidth="2.6" fill="none" strokeLinecap="round" />
          <path d="M2 8 Q30 1 58 7" stroke="#0e7a5f" strokeWidth="2.2" fill="none" strokeLinecap="round" />
        </svg>
      </span>
    );
  }
  if (kind === "amex") {
    return (
      <span aria-hidden style={{
        fontSize: `${4.4 * scale}cqw`, fontWeight: 800, letterSpacing: ".22em", color,
        border: `0.45cqw solid ${color}`, borderRadius: "1cqw", padding: "0.7cqw 1.6cqw 0.7cqw 2cqw",
      }}>AMEX</span>
    );
  }
  return <span aria-hidden style={{ fontSize: fs, fontWeight: 700, color }}>{network}</span>;
}

function PatternOverlay({ design }: { design: CardDesignConfig }) {
  const c = design.accentColor;
  const common: CSSProperties = { position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none" };
  switch (design.pattern) {
    case "waves":
      return (<svg aria-hidden style={common} viewBox="0 0 320 202" preserveAspectRatio="none">
        {[0, 1, 2, 3].map((i) => (
          <path key={i} d={`M-10 ${120 + i * 26} Q 80 ${84 + i * 26} 160 ${120 + i * 26} T 330 ${120 + i * 26}`}
            fill="none" stroke={c} strokeOpacity={0.22 - i * 0.04} strokeWidth="1.6" />
        ))}</svg>);
    case "rings":
      return (<svg aria-hidden style={common} viewBox="0 0 320 202" preserveAspectRatio="none">
        {[34, 58, 84, 112].map((r) => (
          <circle key={r} cx="292" cy="18" r={r} fill="none" stroke={c} strokeOpacity="0.28" strokeWidth="1.4" />
        ))}</svg>);
    case "stripes":
    case "diagonal":
      return (<svg aria-hidden style={common} viewBox="0 0 320 202" preserveAspectRatio="none">
        {[-60, -10, 40, 90, 140, 190, 240].map((x) => (
          <path key={x} d={`M${x} 210 L${x + 130} -10`} stroke={c} strokeOpacity="0.13" strokeWidth="14" />
        ))}</svg>);
    case "dots":
      return (<svg aria-hidden style={common} viewBox="0 0 320 202" preserveAspectRatio="none">
        {Array.from({ length: 8 }, (_, r) => Array.from({ length: 12 }, (_, col) => (
          <circle key={`${r}-${col}`} cx={18 + col * 27} cy={16 + r * 26} r="2.2" fill={c} fillOpacity={0.16 + ((r + col) % 3) * 0.08} />
        )))}</svg>);
    case "tiger":
      return (<svg aria-hidden style={common} viewBox="0 0 320 202" preserveAspectRatio="none">
        {[8, 44, 86, 128, 172, 216, 262].map((x, i) => (
          <path key={x} d={`M${x} -6 q ${i % 2 ? 26 : -18} 60 ${i % 2 ? 8 : -6} 104 q ${i % 2 ? -14 : 16} 52 ${i % 2 ? 20 : -10} 110`}
            fill="none" stroke={c} strokeOpacity="0.5" strokeWidth={i % 2 ? 7 : 10} strokeLinecap="round" />
        ))}</svg>);
    case "grid":
      return (<svg aria-hidden style={common} viewBox="0 0 320 202" preserveAspectRatio="none">
        {Array.from({ length: 11 }, (_, i) => <path key={`v${i}`} d={`M${i * 32} 0V202`} stroke={c} strokeOpacity="0.1" strokeWidth="1" />)}
        {Array.from({ length: 7 }, (_, i) => <path key={`h${i}`} d={`M0 ${i * 34}H320`} stroke={c} strokeOpacity="0.1" strokeWidth="1" />)}
      </svg>);
    case "arc":
      return (<svg aria-hidden style={common} viewBox="0 0 320 202" preserveAspectRatio="none">
        <path d="M-30 196 Q160 60 350 150" fill="none" stroke={c} strokeOpacity="0.55" strokeWidth="3" />
        <path d="M-30 210 Q160 84 350 172" fill="none" stroke={c} strokeOpacity="0.25" strokeWidth="10" />
      </svg>);
    default:
      return null;
  }
}

export interface CardVisualProps {
  design: CardDesignConfig;
  bank: string;
  name: string;
  network: string;
  type?: string;
  last4?: string;
  expiry?: string;
  nickname?: string;
  size?: CardVisualSize;
  /** Privacy mode: mask even the last 4. */
  hideDetails?: boolean;
  /** Private user photo (already number-blurred at storage time). */
  photoUrl?: string | null;
  tilt?: boolean;
  className?: string;
  style?: CSSProperties;
}

export function CardVisual({
  design, bank, name, network, type = "Credit", last4 = "", expiry = "",
  nickname = "", size = "md", hideDetails = false, photoUrl = null,
  tilt = true, className = "", style,
}: CardVisualProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [photoFailed, setPhotoFailed] = useState(false);
  const vertical = design.layout === "vertical";
  const small = size === "sm";
  const bg = design.texture === "solid" || design.texture === "matte"
    ? design.primaryColor
    : `linear-gradient(${design.gradientDirection}deg, ${design.primaryColor}, ${design.secondaryColor})`;

  const onPointerMove = (e: React.PointerEvent) => {
    const el = ref.current;
    if (!el || !tilt || small) return;
    if (typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    const y = (e.clientY - r.top) / r.height;
    el.style.setProperty("--cv-ry", `${((x - 0.5) * 8).toFixed(2)}deg`);
    el.style.setProperty("--cv-rx", `${((0.5 - y) * 7).toFixed(2)}deg`);
    el.style.setProperty("--cv-mx", `${(x * 100).toFixed(1)}%`);
    el.style.setProperty("--cv-my", `${(y * 100).toFixed(1)}%`);
  };
  const resetTilt = () => {
    const el = ref.current;
    if (!el) return;
    el.style.setProperty("--cv-rx", "0deg");
    el.style.setProperty("--cv-ry", "0deg");
  };

  const networkEl = <NetworkMark network={network} color={design.textColor} scale={vertical ? 0.92 : 1} />;

  return (
    <div
      ref={ref}
      role="img"
      aria-label={cardAriaLabel(bank, name, type, hideDetails ? "" : last4)}
      onPointerMove={onPointerMove}
      onPointerLeave={resetTilt}
      className={`card-visual ${className}`}
      style={{
        containerType: "inline-size",
        width: `min(${SIZE_WIDTH[size]}, 100%)`,
        ...style,
      }}
    >
      <div
        className="card-visual-face"
        style={{
          position: "relative",
          aspectRatio: vertical ? "54 / 85.6" : "85.6 / 54",
          borderRadius: "6.5cqw",
          overflow: "hidden",
          background: bg,
          color: design.textColor,
          boxShadow: "0 24px 44px -20px rgba(67,56,202,.55), inset 0 1px 0 rgba(255,255,255,.22), inset 0 0 0 1px rgba(255,255,255,.14)",
          transform: "perspective(900px) rotateX(var(--cv-rx, 0deg)) rotateY(var(--cv-ry, 0deg))",
          transition: "transform .22s cubic-bezier(.22,1,.36,1)",
          touchAction: "pan-y",
          fontFamily: "'Plus Jakarta Sans', Inter, system-ui, sans-serif",
        }}
      >
        {photoUrl && !photoFailed ? (
          <>
            <img src={photoUrl} alt="" aria-hidden onError={() => setPhotoFailed(true)}
              style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover" }} />
            {/* Defence in depth: the stored photo already has the number
                area blurred on canvas; this band hides it again at render. */}
            <div aria-hidden style={{
              position: "absolute", left: 0, right: 0, top: "52%", height: "26%",
              backdropFilter: "blur(14px)", WebkitBackdropFilter: "blur(14px)",
              background: "rgba(0,0,0,.18)",
            }} />
          </>
        ) : (
          <>
            <PatternOverlay design={design} />
            {design.texture === "metallic" && (
              <div aria-hidden style={{
                position: "absolute", inset: 0, pointerEvents: "none",
                background: "linear-gradient(115deg, transparent 30%, rgba(255,255,255,.14) 45%, transparent 60%), linear-gradient(0deg, rgba(0,0,0,.28), transparent 45%)",
              }} />
            )}
          </>
        )}
        {/* Glossy shine following the pointer */}
        <div aria-hidden className="card-visual-shine" style={{
          position: "absolute", inset: 0, pointerEvents: "none",
          background: "radial-gradient(420px circle at var(--cv-mx, 72%) var(--cv-my, 16%), rgba(255,255,255,.30), rgba(124,58,237,.14) 34%, transparent 52%), radial-gradient(60% 80% at 100% 100%, rgba(0,184,148,.20), transparent 60%), radial-gradient(50% 70% at 0% 100%, rgba(255,107,94,.16), transparent 60%)",
        }} />

        <div style={{
          position: "relative", height: "100%", display: "flex",
          flexDirection: "column", justifyContent: "space-between",
          padding: vertical ? "8cqw 7cqw" : "6cqw 6.5cqw",
        }}>
          {/* Top row: bank wordmark (styled text) + type / network */}
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "3cqw" }}>
            <div style={{ minWidth: 0 }}>
              <div style={{
                fontSize: small ? "4.6cqw" : "3.6cqw", fontWeight: 700,
                letterSpacing: ".18em", textTransform: "uppercase", opacity: 0.92,
                whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis",
              }}>{bank}</div>
              <div style={{
                fontFamily: "'Plus Jakarta Sans', Inter, system-ui, sans-serif",
                fontSize: small ? "6.4cqw" : "5.6cqw", fontWeight: 800, lineHeight: 1.15, letterSpacing: "-.01em",
                marginTop: "1cqw", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis",
              }}>{name}</div>
              {nickname && !small && (
                <div style={{ fontSize: "3.2cqw", opacity: 0.75, marginTop: "0.8cqw" }}>{nickname}</div>
              )}
            </div>
            {design.networkPosition === "top-right"
              ? networkEl
              : (
                <span style={{
                  fontSize: "3cqw", fontWeight: 600, letterSpacing: ".14em", textTransform: "uppercase",
                  border: `0.35cqw solid ${design.accentColor}`, color: design.textColor,
                  borderRadius: "999px", padding: "1cqw 2.6cqw", whiteSpace: "nowrap", background: "rgba(255,255,255,.16)", backdropFilter: "blur(4px)",
                }}>{type}</span>
              )}
          </div>

          {/* Chip + contactless */}
          <div style={{ display: "flex", alignItems: "center", gap: "3.5cqw" }}>
            <ChipMark style={design.chipStyle} widthCqw={vertical ? 20 : 13} />
            <ContactlessMark color={design.textColor} widthCqw={vertical ? 10 : 7} />
          </div>

          {/* Bottom: digits, expiry, network */}
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", gap: "3cqw" }}>
            <div style={{ minWidth: 0 }}>
              {!small && (
                <div style={{
                  fontFamily: "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace",
                  fontSize: vertical ? "5cqw" : "4.7cqw", letterSpacing: ".16em",
                  whiteSpace: "nowrap", textShadow: "0 1px 2px rgba(0,0,0,.35)",
                }}>{maskedDigits(last4, hideDetails)}</div>
              )}
              {!small && expiry && (
                <div style={{ fontSize: "3.1cqw", opacity: 0.8, marginTop: "1.2cqw", letterSpacing: ".08em" }}>
                  VALID THRU&nbsp;&nbsp;{hideDetails ? "••/••" : expiry}
                </div>
              )}
              {small && (
                <div style={{ fontSize: "4.2cqw", opacity: 0.85, letterSpacing: ".1em" }}>
                  {hideDetails ? "••••" : `•••• ${/^\d{4}$/.test(last4) ? last4 : "••••"}`}
                </div>
              )}
            </div>
            {design.networkPosition !== "top-right" && networkEl}
          </div>
        </div>
      </div>
    </div>
  );
}

export interface FlippableCardProps extends CardVisualProps {
  flipped: boolean;
  onFlip: () => void;
  flipLabel: string;
  back: ReactNode;
}

/** Tap/keyboard flip wrapper. Back content is supplied by the caller
 *  (type, benefits summary, offers shortcut — never a CVV). */
export function FlippableCardVisual({ flipped, onFlip, flipLabel, back, ...props }: FlippableCardProps) {
  const vertical = props.design.layout === "vertical";
  return (
    <div className="anim-card-in" style={{ width: `min(${SIZE_WIDTH[props.size ?? "md"]}, 100%)`, containerType: "inline-size", perspective: "1200px" }}>
      <div
        className="card-flip-inner"
        style={{
          position: "relative",
          aspectRatio: vertical ? "54 / 85.6" : "85.6 / 54",
          transformStyle: "preserve-3d",
          transition: "transform .72s cubic-bezier(.22,1,.36,1)",
          transform: flipped ? "rotateY(180deg)" : "rotateY(0deg)",
          willChange: "transform",
        }}
      >
        <div
          onClick={onFlip}
          aria-hidden={flipped}
          inert={flipped ? true : undefined}
          className="card-flip-face card-flip-front"
          style={{
            position: "absolute", inset: 0, cursor: "pointer",
            backfaceVisibility: "hidden", WebkitBackfaceVisibility: "hidden",
            transform: "rotateY(0deg) translateZ(1px)",
            // Visibility gating stops mirrored back text leaking through
            // the front on engines with imperfect backface handling.
            visibility: flipped ? "hidden" : "visible",
            transition: flipped ? "visibility 0s linear .32s" : "visibility 0s",
            pointerEvents: flipped ? "none" : "auto",
          }}
        >
          <CardVisual {...props} style={{ width: "100%" }} />
        </div>
        <div
          onClick={onFlip}
          aria-hidden={!flipped}
          inert={!flipped ? true : undefined}
          className="card-flip-face card-flip-back"
          style={{
            position: "absolute", inset: 0,
            backfaceVisibility: "hidden", WebkitBackfaceVisibility: "hidden",
            visibility: flipped ? "visible" : "hidden",
            transition: flipped ? "visibility 0s linear .3s" : "visibility 0s linear .3s",
            pointerEvents: flipped ? "auto" : "none",
            transform: "rotateY(180deg) translateZ(1px)", cursor: "pointer",
            borderRadius: "6.5cqw", overflow: "hidden",
            background: `linear-gradient(${props.design.gradientDirection}deg, ${props.design.secondaryColor}, ${props.design.primaryColor})`,
            color: props.design.textColor,
            boxShadow: "0 24px 44px -20px rgba(67,56,202,.55), inset 0 0 0 1px rgba(255,255,255,.14)",
            padding: "6cqw 6.5cqw", display: "flex", flexDirection: "column",
          }}
        >
          {/* Same art language as the front (pattern + metallic sheen over
              the reversed gradient) so the dialog flip never looks like a
              blank panel; stripe is decorative — no CVV is ever shown. */}
          <PatternOverlay design={props.design} />
          {props.design.texture === "metallic" && (
            <div aria-hidden style={{
              position: "absolute", inset: 0, pointerEvents: "none",
              background: "linear-gradient(115deg, transparent 30%, rgba(255,255,255,.14) 45%, transparent 60%), linear-gradient(0deg, rgba(0,0,0,.28), transparent 45%)",
            }} />
          )}
          <div aria-hidden style={{ position: "relative", height: "9cqw", flex: "none", margin: "-6cqw -6.5cqw 4cqw", background: "rgba(0,0,0,.72)" }} />
          <div className="card-flip-back-body">{back}</div>
          <div aria-hidden style={{
            position: "relative", flex: "none", display: "flex",
            justifyContent: "space-between", alignItems: "flex-end", gap: "3cqw", marginTop: "3cqw",
          }}>
            <span style={{ fontFamily: "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace", fontSize: "3.6cqw", letterSpacing: ".16em", opacity: 0.85 }}>
              {maskedDigits(props.last4 ?? "", props.hideDetails)}
            </span>
            <NetworkMark network={props.network} color={props.design.textColor} scale={0.8} />
          </div>
        </div>
      </div>
      <button
        type="button"
        aria-pressed={flipped}
        aria-label={flipLabel}
        onClick={onFlip}
        className="card-flip-button mx-auto mt-2 flex min-h-11 max-w-full items-center justify-center break-words [overflow-wrap:anywhere] rounded-full border border-[#C7CDF5] bg-white px-4 text-xs font-bold text-[#4338CA]"
      >
        {flipLabel.split("·")[0]?.trim() || flipLabel}
      </button>
    </div>
  );
}
