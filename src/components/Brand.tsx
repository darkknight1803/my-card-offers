// Smart Brand Identity components.
// LEGAL: nominative identification only. The brand pill shows the brand's
// own favicon loaded at runtime from its official domain (nothing copied or
// stored) beside the brand name on a brand-colour tile; an admin-attached
// officially licensed `logoUrl` wins over the favicon. Any image error
// falls back to the text wordmark sticker, so a broken image can never
// appear. See docs/BRAND_SYSTEM.md.
import { useState, type CSSProperties, type ReactNode } from "react";
import { brandLogoCandidates, type BrandEntry, type BrandKind } from "../data/brandRegistry";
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
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return ((hi ?? 0) + 0.05) / ((lo ?? 0) + 0.05);
};
const shade = (hex: string, k: number) => {
  const m = hex.replace("#", "");
  if (m.length < 6) return hex;
  const ch = [0, 2, 4].map((i) => {
    const v = parseInt(m.slice(i, i + 2), 16);
    const out = k <= 1 ? v * k : v + (255 - v) * (k - 1);
    return Math.max(0, Math.min(255, Math.round(out))).toString(16).padStart(2, "0");
  });
  return `#${ch.join("")}`;
};
/** WCAG AA sticker colours (audit P1 2026-12-22): the sticker keeps the
 *  brand's primary colour (the old primary->secondary gradient put text
 *  over extremes like Flipkart blue->yellow, impossible to make AA without
 *  muddying the brand). Primary is darkened/lightened just enough that the
 *  name reaches >=4.6:1; depth stop shades away from the text colour so it
 *  stays AA too. Secondary colour still shows in the dot/ring. */
function aaSticker(colour: string) {
  const attempt = (fg: string, dir: 1 | -1) => {
    let a = colour, steps = 0;
    while (contrast(fg, a) < 4.6 && steps < 40) {
      a = shade(a, dir < 0 ? 0.92 : 1.08); steps++;
    }
    return { fg, a, b: shade(a, dir < 0 ? 0.88 : 1.08), steps };
  };
  const dark = attempt("#ffffff", -1);
  const light = attempt("#111111", 1);
  return dark.steps <= light.steps ? dark : light;
}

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

/** Core brand tile. Known brand → official favicon + name on brand colours;
 *  image error / no own domain → text wordmark; unknown → initials. */
export function BrandLogo(props: BrandVisualProps) {
  const size = props.size ?? "md";
  const brand = resolve(props);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const [failedLogos, setFailedLogos] = useState<ReadonlySet<string>>(new Set());
  const h = HEIGHT[size];
  const label = props.label ?? `${brand?.brandName ?? props.name ?? "Brand"} logo`;
  const favicon = brandLogoCandidates(brand).find((c) => !failedLogos.has(c));
  if (brand?.logoUrl && failedSrc !== brand.logoUrl) {
    return (
      <span role="img" aria-label={label} title={brand.brandName}
        className={`brand-sticker brand-sticker--img inline-flex max-w-full items-center justify-center overflow-hidden rounded-full border border-[var(--border)] bg-white px-2.5 ${props.className ?? ""}`}
        style={{ height: h, ["--brand-glow" as string]: brand.brandColour } as CSSProperties}>
        <img src={brand.logoUrl} alt={label} loading="lazy" decoding="async" referrerPolicy="no-referrer"
          style={{ height: h - 10, width: "auto", maxWidth: h * 3.4, objectFit: "contain", display: "block" }}
          onError={() => setFailedSrc(brand.logoUrl ?? null)} />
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
          className={`brand-sticker brand-sticker--generic inline-flex max-w-full items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--surface2)] px-3 py-1 font-bold text-[var(--accent)] ${props.className ?? ""}`}
          style={{ minHeight: h, fontSize: FONT[size] }}>
          <span className="brand-sticker__word whitespace-normal break-words text-center leading-tight [overflow-wrap:anywhere]">{word}</span>
        </span>
      );
    }
    return (
      <span role="img" aria-label={label} title={props.name ?? undefined}
        className={`brand-sticker brand-sticker--fallback inline-flex max-w-full items-center justify-center rounded-full bg-[linear-gradient(135deg,#111111,#2B2B2B)] px-2.5 font-extrabold text-white ${props.className ?? ""}`}
        style={{ height: h, minWidth: h, fontSize: FONT[size] }}>
        {brandFallbackInitials(props.name)}
      </span>
    );
  }
  const aa = aaSticker(brand.brandColour);
  const fg = aa.fg;
  const showFavicon = !!favicon;
  const logoTile = Math.max(18, h - 6);
  return (
    <span role="img" aria-label={label} title={brand.brandName}
      className={`brand-sticker inline-flex max-w-full items-center justify-center gap-1.5 rounded-full px-3 py-1 font-extrabold shadow-[0_8px_20px_-12px_rgba(0,0,0,0.7)] ring-1 ring-inset ring-white/25 ${props.className ?? ""}`}
      style={{
        minHeight: h, fontSize: FONT[size], color: fg,
        background: `linear-gradient(135deg, ${aa.a}, ${aa.b})`,
        ["--brand-glow" as string]: brand.brandColour,
      } as CSSProperties}>
      {showFavicon ? (
        <span aria-hidden className="brand-sticker__logo inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-white ring-1 ring-inset ring-black/10"
          style={{ width: logoTile, height: logoTile }}>
          <img src={favicon} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer"
            style={{ width: logoTile - 2, height: logoTile - 2, objectFit: "contain", display: "block" }}
            onError={() => favicon && setFailedLogos((prev) => new Set(prev).add(favicon))} />
        </span>
      ) : (
        <span aria-hidden className="brand-sticker__dot" style={{ background: brand.secondaryColour }} />
      )}
      <span className="brand-sticker__word min-w-0 whitespace-normal break-words text-center leading-tight [overflow-wrap:anywhere]">{brand.displayName}</span>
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
  const wordmarkShowsName = !!brand && !brand.logoUrl;
  return (
    <span className={`brand-badge inline-flex max-w-full items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--surface)] py-1 pl-1 pr-3 text-[var(--text)] ${props.className ?? ""}`} title={name || undefined}>
      <BrandLogo {...props} size="sm" className="brand-badge__tile" />
      {props.showName !== false && name && !wordmarkShowsName && (
        <span className="brand-badge__name min-w-0 whitespace-normal break-words leading-tight [overflow-wrap:anywhere]">{name}</span>
      )}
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
      className={`brand-sticker brand-sticker--network inline-flex max-w-full items-center justify-center rounded-full border border-[var(--border)] bg-white px-3 py-1 text-[#111111] ${className ?? ""}`}
      style={{ minHeight: h, fontSize: fs }}>
      {mark}
    </span>
  );
}

/** Large branded visual for detail/featured surfaces. */
export function BrandHero(props: BrandVisualProps & { subtitle?: string }) {
  const brand = resolve(props);
  return (
    <div className={`brand-hero flex flex-wrap items-center gap-3 rounded-[24px] border border-[var(--border)] bg-[var(--surface)] p-4 shadow-[0_12px_32px_-18px_rgba(0,0,0,0.35)] ${props.className ?? ""}`}
      style={{ ["--brand-glow" as string]: brand?.brandColour ?? "#2B2B2B" } as CSSProperties}>
      <BrandSticker {...props} size="xl" />
      <div className="min-w-0">
        <p className="break-words [overflow-wrap:anywhere] text-sm text-[var(--dim)]">
          {props.subtitle ?? brand?.category ?? ""}
        </p>
      </div>
    </div>
  );
}

export interface BrandOfferCardProps {
  merchant: string;
  headline: string;
  /** Discount badge text, e.g. "10% OFF". */
  discountLabel?: string;
  bank?: string;
  network?: string;
  expiryLabel?: string;
  code?: string;
  minSpendLabel?: string;
  maxBenefitLabel?: string;
  channelLabel?: string;
  eligibleLabel?: string;
  verificationLabel?: string;
  verified?: boolean;
  brands?: BrandEntry[];
  children?: ReactNode;
  /** Action row rendered in the ticket stub (copy/save/official…). */
  actions?: ReactNode;
  className?: string;
}

/** Stitch gradient ticket/coupon card: merchant brand band, discount hero,
 *  perforation, tear-off code stub, verified stamp. Text wordmarks only. */
export function BrandOfferCard(p: BrandOfferCardProps) {
  const brand = merchantBrand(p.merchant, p.brands);
  const band = aaSticker(brand?.brandColour ?? "#111111");
  const bandFg = band.fg;
  return (
    <article className={`brand-offer-card offer-ticket offer-ticket--featured flex min-w-0 flex-col overflow-hidden rounded-[28px] border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] shadow-[0_18px_40px_-20px_rgba(0,0,0,0.5)] ${p.className ?? ""}`}
      style={{ ["--ticket-brand" as string]: band.a,
        ["--ticket-brand-2" as string]: band.b } as CSSProperties}>
      <div className="ticket-band flex flex-wrap items-center gap-3 bg-[linear-gradient(135deg,var(--ticket-brand),var(--ticket-brand-2))] p-4" style={{ color: bandFg }}>
        <BrandSticker name={p.merchant} kind="merchant" brands={p.brands} size="lg" />
        <h3 className="ticket-merchant sr-only">{p.merchant}</h3>
        <span aria-hidden className="min-w-0 flex-1" />
        {p.expiryLabel && <span className="ticket-countdown inline-flex min-h-8 items-center rounded-full bg-[#D6B878] px-3 py-1 text-xs font-extrabold text-[#111111]">{p.expiryLabel}</span>}
      </div>
      <div className="ticket-body flex flex-1 flex-col gap-3 p-4">
        <div className="ticket-hero">
          {p.discountLabel && <p className="ticket-discount font-['Fraunces',Manrope,system-ui,sans-serif] text-[28px] font-extrabold leading-none tracking-tight text-[var(--accent)]">{p.discountLabel}</p>}
          <p className="ticket-title mt-1.5 break-words font-semibold leading-snug text-[var(--text)]">{p.headline}</p>
          {p.verified && p.verificationLabel && (
            <span className="ticket-stamp mt-2 inline-flex min-h-8 items-center rounded-full bg-[var(--good)]/15 px-3 py-1 text-xs font-extrabold text-[var(--good)] ring-1 ring-inset ring-[var(--good)]/40" aria-label={p.verificationLabel}>✓ {p.verificationLabel}</span>
          )}
        </div>
        <div className="ticket-identity flex flex-wrap items-center gap-2">
          {p.bank && <BankLogo name={p.bank} brands={p.brands} size="sm" />}
          {p.network && <NetworkLogo name={p.network} brands={p.brands} size="sm" />}
          {p.verificationLabel && !p.verified && (
            <span className="brand-verify inline-flex min-h-8 items-center rounded-full bg-[#D6B878]/20 px-3 py-1 text-xs font-extrabold text-[var(--warn)] ring-1 ring-inset ring-[#D6B878]/60">{p.verificationLabel}</span>
          )}
        </div>
        {(p.eligibleLabel || p.minSpendLabel || p.maxBenefitLabel || p.channelLabel) && (
          <div className="ticket-grid grid grid-cols-1 gap-2 min-[400px]:grid-cols-2">
            {p.eligibleLabel && <div className="ticket-meta min-w-0 rounded-[16px] bg-[var(--surface2)] px-3 py-2.5"><span className="ticket-meta-label block text-[11px] font-bold uppercase tracking-wide text-[var(--dim)]">Eligible</span><span className="ticket-meta-value block break-words text-sm font-semibold text-[var(--text)]">{p.eligibleLabel}</span></div>}
            {p.minSpendLabel && <div className="ticket-meta min-w-0 rounded-[16px] bg-[var(--surface2)] px-3 py-2.5"><span className="ticket-meta-label block text-[11px] font-bold uppercase tracking-wide text-[var(--dim)]">Min spend</span><span className="ticket-meta-value block break-words text-sm font-semibold text-[var(--text)]">{p.minSpendLabel}</span></div>}
            {p.maxBenefitLabel && <div className="ticket-meta min-w-0 rounded-[16px] bg-[var(--surface2)] px-3 py-2.5"><span className="ticket-meta-label block text-[11px] font-bold uppercase tracking-wide text-[var(--dim)]">Max discount</span><span className="ticket-meta-value block break-words text-sm font-semibold text-[var(--text)]">{p.maxBenefitLabel}</span></div>}
            {p.channelLabel && <div className="ticket-meta min-w-0 rounded-[16px] bg-[var(--surface2)] px-3 py-2.5"><span className="ticket-meta-label block text-[11px] font-bold uppercase tracking-wide text-[var(--dim)]">Channel</span><span className="ticket-meta-value block break-words text-sm font-semibold text-[var(--text)]">{p.channelLabel}</span></div>}
          </div>
        )}
        {p.children}
      </div>
      <div aria-hidden className="ticket-perforation relative flex items-center gap-2 px-3"><span className="ticket-notch ticket-notch--left" /><span className="ticket-dashes flex-1 border-t-2 border-dashed border-[var(--border-strong)]" /><span className="ticket-notch ticket-notch--right" /></div>
      <div className="ticket-stub flex flex-col gap-3 bg-[var(--surface2)] p-4">
        <span className={`ticket-code flex flex-wrap items-center justify-between gap-2 rounded-[16px] border-2 border-dashed border-[var(--border-strong)] bg-[var(--surface)] px-3.5 py-2.5 ${p.code ? "" : "ticket-code--none"}`}>
          <span className="ticket-code-label text-[11px] font-bold uppercase tracking-wide text-[var(--dim)]">Promo code</span>
          <span className="ticket-code-value break-all font-['JetBrains_Mono',ui-monospace,monospace] text-base font-bold tracking-wider text-[var(--accent)]">{p.code || "No code needed"}</span>
        </span>
        {p.actions && <div className="ticket-actions flex flex-wrap gap-2 [&>*]:min-h-11 [&>*]:flex-1 [&>*]:basis-[calc(50%-0.25rem)]">{p.actions}</div>}
      </div>
    </article>
  );
}
