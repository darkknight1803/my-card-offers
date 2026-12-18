// Smart Brand Identity components.
// LEGAL: premium TEXT-BASED wordmark stickers (brand name in recognisable
// brand colours on a refined tile) — no copied/hotlinked/AI-generated logo
// artwork. If an admin attaches an officially licensed `logoUrl`, it renders
// undistorted with alt text and falls back to the wordmark on error, so a
// broken image can never appear. See docs/BRAND_SYSTEM.md.
import { useState, type CSSProperties, type ReactNode } from "react";
import type { BrandEntry, BrandKind } from "../data/brandRegistry";
import { bankBrand, brandFallbackInitials, matchBrand, merchantBrand, networkBrand } from "../lib/brandMatch";

export type BrandSize = "sm" | "md" | "lg" | "xl";
const HEIGHT: Record<BrandSize, number> = { sm: 26, md: 36, lg: 48, xl: 72 };
const FONT: Record<BrandSize, number> = { sm: 11, md: 13.5, lg: 17, xl: 26 };

function luminance(hex: string): number {
  const m = hex.replace("#", "");
  if (m.length < 6) return 0;
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(m.slice(i, i + 2), 16) / 255);
  const f = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * f(r ?? 0) + 0.7152 * f(g ?? 0) + 0.0722 * f(b ?? 0);
}
const onColour = (hex: string) => (luminance(hex) > 0.42 ? "#14120c" : "#ffffff");

export interface BrandVisualProps {
  /** Free-text merchant/bank/network name to resolve, e.g. "Reliance Digital". */
  name?: string | null;
  /** Pre-resolved registry entry (wins over name). */
  brand?: BrandEntry | null;
  kind?: BrandKind;
  brands?: BrandEntry[];
  size?: BrandSize;
  className?: string;
  /** Accessible label override; defaults to "<Brand> logo". */
  label?: string;
}

function resolve(p: BrandVisualProps): BrandEntry | null {
  if (p.brand) return p.brand;
  if (p.kind === "bank") return bankBrand(p.name, p.brands);
  if (p.kind === "network") return networkBrand(p.name, p.brands);
  if (p.kind === "merchant") return merchantBrand(p.name, p.brands);
  return matchBrand(p.name, { brands: p.brands });
}

/** Core wordmark tile. Known brand → brand-colour wordmark; unknown → initials. */
export function BrandLogo(props: BrandVisualProps) {
  const size = props.size ?? "md";
  const brand = resolve(props);
  const [imgFailed, setImgFailed] = useState(false);
  const h = HEIGHT[size];
  const label = props.label ?? `${brand?.brandName ?? props.name ?? "Brand"} logo`;
  if (brand?.logoUrl && !imgFailed) {
    return (
      <span role="img" aria-label={label} title={brand.brandName}
        className={`brand-sticker brand-sticker--img ${props.className ?? ""}`}
        style={{ height: h, ["--brand-glow" as string]: brand.brandColour } as CSSProperties}>
        <img src={brand.logoUrl} alt={label} loading="lazy" decoding="async"
          style={{ height: h - 10, width: "auto", maxWidth: h * 3.4, objectFit: "contain", display: "block" }}
          onError={() => setImgFailed(true)} />
      </span>
    );
  }
  if (!brand) {
    // Generic-category merchants ("Fuel stations", "All merchants") get a
    // labelled category tile, not meaningless initials like "FS" (audit).
    const generic = /^(fuel stations?|all merchants?|any merchant|select merchants?|various|multiple)$/i
      .test(String(props.name ?? "").trim());
    if (generic) {
      const word = /fuel/i.test(String(props.name)) ? "⛽ Fuel" : "All merchants";
      return (
        <span role="img" aria-label={label} title={props.name ?? undefined}
          className={`brand-sticker brand-sticker--generic ${props.className ?? ""}`}
          style={{ height: h, fontSize: FONT[size] }}>
          <span className="brand-sticker__word">{word}</span>
        </span>
      );
    }
    return (
      <span role="img" aria-label={label} title={props.name ?? undefined}
        className={`brand-sticker brand-sticker--fallback ${props.className ?? ""}`}
        style={{ height: h, minWidth: h, fontSize: FONT[size] }}>
        {brandFallbackInitials(props.name)}
      </span>
    );
  }
  const fg = onColour(brand.brandColour);
  return (
    <span role="img" aria-label={label} title={brand.brandName}
      className={`brand-sticker ${props.className ?? ""}`}
      style={{
        height: h, fontSize: FONT[size], color: fg,
        background: `linear-gradient(135deg, ${brand.brandColour}, ${brand.secondaryColour})`,
        ["--brand-glow" as string]: brand.brandColour,
      } as CSSProperties}>
      <span aria-hidden className="brand-sticker__dot" style={{ background: brand.secondaryColour }} />
      <span className="brand-sticker__word">{brand.displayName}</span>
    </span>
  );
}

/** Compact sticker with shadow + soft brand glow + hover elevation. */
export function BrandSticker(props: BrandVisualProps) {
  return <BrandLogo {...props} className={`brand-sticker--raised ${props.className ?? ""}`} />;
}

/** Small pill identity for lists/search/transactions. */
export function BrandBadge(props: BrandVisualProps & { showName?: boolean }) {
  const brand = resolve(props);
  const name = brand?.brandName ?? props.name ?? "";
  return (
    <span className={`brand-badge ${props.className ?? ""}`} title={name || undefined}>
      <BrandLogo {...props} size="sm" className="brand-badge__tile" />
      {props.showName !== false && name && <span className="brand-badge__name">{name}</span>}
    </span>
  );
}

export function BankLogo(props: Omit<BrandVisualProps, "kind">) {
  return <BrandSticker {...props} kind="bank" />;
}

/** Network identity — same simple representations as CardVisual. */
export function NetworkLogo({ name, brand, brands, size = "md", className }: BrandVisualProps) {
  const entry = brand ?? networkBrand(name, brands);
  const label = `${entry?.brandName ?? name ?? "Network"} logo`;
  const h = HEIGHT[size];
  const fs = FONT[size];
  const id = entry?.brandId ?? "";
  let mark: ReactNode;
  if (id === "mastercard") {
    mark = (
      <svg aria-hidden viewBox="0 0 52 32" style={{ height: h - 12, width: "auto", display: "block" }}>
        <circle cx="20" cy="16" r="13" fill="#eb001b" />
        <circle cx="34" cy="16" r="13" fill="#f79e1b" fillOpacity="0.85" />
      </svg>
    );
  } else if (id === "visa") {
    mark = <span aria-hidden style={{ fontWeight: 800, fontStyle: "italic", letterSpacing: ".14em", color: "#1a1f71" }}>VISA</span>;
  } else if (id === "rupay") {
    mark = (
      <span aria-hidden style={{ display: "inline-flex", flexDirection: "column", lineHeight: 1 }}>
        <span style={{ fontWeight: 800, fontStyle: "italic", color: "#097939" }}>RuPay</span>
        <svg viewBox="0 0 60 8" style={{ width: "100%", height: 5, display: "block", marginTop: 2 }}>
          <path d="M2 6 Q30 -2 58 4" stroke="#f58220" strokeWidth="2.6" fill="none" strokeLinecap="round" />
          <path d="M2 8 Q30 1 58 7" stroke="#0e7a5f" strokeWidth="2.2" fill="none" strokeLinecap="round" />
        </svg>
      </span>
    );
  } else if (id === "amex-network") {
    mark = (
      <span aria-hidden style={{
        fontWeight: 800, letterSpacing: ".22em", color: "#006fcf",
        border: "1.5px solid #006fcf", borderRadius: 4, padding: "1px 5px 1px 7px", fontSize: fs - 1,
      }}>AMEX</span>
    );
  } else if (id === "diners") {
    mark = (
      <span aria-hidden style={{ display: "inline-flex", alignItems: "center", gap: 5, color: "#004a97" }}>
        <svg viewBox="0 0 44 28" style={{ height: h - 14, width: "auto", display: "block" }}>
          <circle cx="16" cy="14" r="11" fill="none" stroke="#004a97" strokeWidth="2.4" />
          <circle cx="29" cy="14" r="11" fill="#004a97" fillOpacity="0.28" stroke="#004a97" strokeWidth="2.4" />
        </svg>
        <span style={{ fontWeight: 600, fontSize: fs - 1 }}>Diners Club</span>
      </span>
    );
  } else {
    return <BrandSticker name={name} brand={brand} brands={brands} size={size} className={className} />;
  }
  return (
    <span role="img" aria-label={label} title={entry?.brandName ?? name ?? undefined}
      className={`brand-sticker brand-sticker--network ${className ?? ""}`}
      style={{ height: h, fontSize: fs }}>
      {mark}
    </span>
  );
}

/** Large branded visual for detail/featured surfaces. */
export function BrandHero(props: BrandVisualProps & { subtitle?: string }) {
  const brand = resolve(props);
  return (
    <div className={`brand-hero ${props.className ?? ""}`}
      style={{ ["--brand-glow" as string]: brand?.brandColour ?? "#d4af37" } as CSSProperties}>
      <BrandSticker {...props} size="xl" />
      <div className="min-w-0">
        <p className="truncate text-lg font-bold text-[var(--text)]">{brand?.brandName ?? props.name}</p>
        <p className="truncate text-sm text-[var(--dim)]">
          {props.subtitle ?? brand?.category ?? ""}
        </p>
      </div>
    </div>
  );
}

export interface BrandOfferCardProps {
  merchant: string;
  headline: string;
  /** Gold discount badge text, e.g. "10% OFF". */
  discountLabel?: string;
  bank?: string;
  network?: string;
  expiryLabel?: string;
  verificationLabel?: string;
  verified?: boolean;
  brands?: BrandEntry[];
  children?: ReactNode;
  className?: string;
}

/** Black offer card: merchant colours + gold discount badge + bank identity. */
export function BrandOfferCard(p: BrandOfferCardProps) {
  return (
    <article className={`brand-offer-card ${p.className ?? ""}`}>
      <div className="flex items-start justify-between gap-3">
        <BrandSticker name={p.merchant} kind="merchant" brands={p.brands} size="lg" />
        {p.discountLabel && <span className="brand-discount-badge">{p.discountLabel}</span>}
      </div>
      <h3 className="mt-3 font-bold text-[var(--text)]">{p.merchant}</h3>
      <p className="mt-0.5 text-sm text-[var(--dim)]">{p.headline}</p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {p.bank && <BankLogo name={p.bank} brands={p.brands} size="sm" />}
        {p.network && <NetworkLogo name={p.network} brands={p.brands} size="sm" />}
        {p.verificationLabel && (
          <span className={`brand-verify ${p.verified ? "brand-verify--ok" : ""}`}>{p.verificationLabel}</span>
        )}
        {p.expiryLabel && <span className="text-xs text-[var(--dim)]">{p.expiryLabel}</span>}
      </div>
      {p.children}
    </article>
  );
}
