// Landing page — approved website-design demo theme (2026-12-21):
// Noir #0a0a0a + #ff4d00 accent, Bricolage Grotesque uppercase
// display, Manrope body, JetBrains Mono kickers, Noir/Paper/Volt
// switcher scoped to .lp-root only (app theme untouched). Lazy-loaded from
// App.tsx so returning users don't pay for it. Every number and offer on
// this page is computed from the real catalogue at runtime.

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  AlarmClock, Calculator, Coins, Gift, Languages, Lock,
  ShieldCheck, Smartphone, Sparkles, Ticket, Wallet,
} from "lucide-react";
import { isCatalogueLive, type CatalogueOffer } from "../data/catalogue";
import { CARD_CATALOG } from "../data/cardCatalog";
import { BankLogo, BrandBadge, BrandSticker, NetworkLogo } from "./Brand";
import { landingT } from "./landingStrings";
import {
  bestCardDemo, landingBankChips, landingStats, dedupeLandingOffers,
  tickerOffers, landingShowcase, landingOfferValue, landingOfferTermsLabel, type DemoCard,
} from "../lib/landing";
import { daysLeft } from "../lib/logic";

export type LandingAction = "add" | "offers" | "wallet" | "tools" | "signin" | "open";

export interface LandingProps {
  offers: CatalogueOffer[];
  language: string;
  onToggleLanguage: () => void;
  onAction: (action: LandingAction) => void;
  /** True when a returning user revisits via #landing / Profile. */
  returning: boolean;
  userCards: DemoCard[];
}

const fmtDate = (iso: string | null) => iso
  ? new Date(`${iso}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })
  : "—";
const inr = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;

const offerValue = landingOfferValue;

function Reveal({ children, className = "" }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<"idle" | "init" | "in">("idle");
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") { setState("in"); return; }
    if (el.getBoundingClientRect().top < window.innerHeight * 0.92) { setState("in"); return; }
    setState("init");
    const ob = new IntersectionObserver(
      (es) => { if (es.some((e) => e.isIntersecting)) { setState("in"); ob.disconnect(); } },
      { threshold: 0.12 },
    );
    ob.observe(el);
    return () => ob.disconnect();
  }, []);
  return (
    <div ref={ref} className={`${state === "init" ? "reveal-init" : ""} ${state === "in" ? "reveal-init reveal-in" : ""} ${className}`}>
      {children}
    </div>
  );
}

/** Kinetic headline word (demo-style): cycles real benefit words.
 *  Static first word for screen readers / reduced motion. */
function RotatingWord({ words }: { words: string[] }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = window.setInterval(() => setI((v) => (v + 1) % words.length), 2200);
    return () => window.clearInterval(id);
  }, [words.length]);
  return (
    <span className="lp-rotate" aria-hidden>
      <span key={i} className="lp-rotate-word lp-underline">{words[i]}</span>
    </span>
  );
}

/** Animated counter to a real catalogue number; final value is the
 *  truth, animation is decoration only (skipped on reduced motion). */
function Counter({ value }: { value: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [shown, setShown] = useState(value);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined"
      || window.matchMedia("(prefers-reduced-motion: reduce)").matches) { setShown(value); return; }
    let raf = 0;
    const ob = new IntersectionObserver((es) => {
      if (!es.some((e) => e.isIntersecting)) return;
      ob.disconnect();
      const t0 = performance.now();
      const tick = (now: number) => {
        const k = Math.min(1, (now - t0) / 1100);
        setShown(Math.round(value * (1 - Math.pow(1 - k, 3))));
        if (k < 1) raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    }, { threshold: 0.4 });
    ob.observe(el);
    return () => { ob.disconnect(); cancelAnimationFrame(raf); };
  }, [value]);
  return <span ref={ref} className="tabular-nums">{shown.toLocaleString("en-IN")}</span>;
}

export default function Landing({ offers, language, onToggleLanguage, onAction, returning, userCards }: LandingProps) {
  const t = (k: string, vars?: Record<string, string | number>) => landingT(language, k, vars);
  const stats = useMemo(() => landingStats(offers), [offers]);
  const ticker = useMemo(() => tickerOffers(offers), [offers]);
  const chips = useMemo(() => [...new Set(landingBankChips(offers))], [offers]);
  const [fanOrder, setFanOrder] = useState(0);
  const [filter, setFilter] = useState("All");
  const [bestCat, setBestCat] = useState("Any");
  const [bestAmt, setBestAmt] = useState(5000);
  const [lpTheme, setLpTheme] = useState<"noir" | "paper" | "volt">("noir");
  const [playType, setPlayType] = useState(40);
  const demo = useMemo(
    () => bestCardDemo(offers, bestCat, bestAmt, userCards),
    [offers, bestCat, bestAmt, userCards],
  );

  const fanCards = useMemo(() => ["HDFC Bank", "Axis Bank", "ICICI Bank"].map((bank) =>
    CARD_CATALOG.find((c) => c.bank === bank && c.type === "Credit" && !c.placeholder)
    ?? CARD_CATALOG.find((c) => c.type === "Credit" && !c.placeholder)!), []);
  const totalOffers = useMemo(() => dedupeLandingOffers(offers).length, [offers]);
  const soonest = useMemo(() => ticker.find((o) => o.validTill), [ticker]);

  const live = useMemo(() => tickerOffers(offers, undefined, 100), [offers]);
  const showcase = landingShowcase(offers, filter, ticker.map((o) => o.id)).slice(0, 4);
  // Counts use the full live catalogue (same source as stats.liveOffers),
  // never the capped ticker list above.
  const allLive = useMemo(() => dedupeLandingOffers(offers.filter((o) => isCatalogueLive(o))), [offers]);
  const expiringCount = allLive.filter((o) => o.validTill && daysLeft(o.validTill) >= 0 && daysLeft(o.validTill) <= 7).length;
  const emiCount = allLive.filter((o) => o.emiOnly).length;
  const codeCount = allLive.filter((o) => o.code).length;

  const expiryLabel = (o: CatalogueOffer) => {
    if (!o.validTill) return t("noEndDate");
    const d = daysLeft(o.validTill);
    return d === 0 ? t("expiresToday") : t("daysLeft", { d });
  };

  const sectionTitle = (eyebrow: string, title: ReactNode) => (
    <div className="mb-8">
      <p className="eyebrow text-[var(--accent)]">{eyebrow}</p>
      <h2 className="font-display mt-2 text-[32px] font-bold leading-[1.12] text-[var(--text)] sm:text-[38px]">{title}</h2>
    </div>
  );

  const themeSwitcher = (className: string) => (
    <span className={className} role="group" aria-label={t("playTitle")}>
      {(["noir", "paper", "volt"] as const).map((mode) => (
        <button key={mode} type="button" aria-pressed={lpTheme === mode} onClick={() => setLpTheme(mode)}
          className="lp-theme-btn">
          <span aria-hidden className={`lp-theme-dot lp-theme-dot--${mode}`} />{t(mode)}
        </button>
      ))}
    </span>
  );

  return (
    <div className="lp-root mx-auto w-full max-w-5xl px-4 pb-16 sm:px-6" data-lp-theme={lpTheme}>
      {/* ---------------------------------------------------------- nav */}
      <header className="lp-header sticky top-3 z-40 mt-3">
        <nav aria-label="Landing" className="lp-nav glass-nav flex items-center gap-1 rounded-full border py-2 pl-4 pr-2 shadow-[var(--shadow-card)]">
          <a href="#landing-top" className="font-display mr-auto flex min-w-0 items-center gap-2 text-base font-semibold text-[var(--text)]">
            <span className="master-brand-mark flex p-1.5"><Wallet size={16} /></span>
            <span className="lp-wordmark min-w-0 truncate">My Card Offers</span>
          </a>
          <a className="hidden min-h-11 items-center px-3 text-sm font-medium text-[var(--dim)] hover:text-[var(--text)] md:inline-flex" href="#lp-offers">{t("navOffers")}</a>
          <a className="hidden min-h-11 items-center px-3 text-sm font-medium text-[var(--dim)] hover:text-[var(--text)] md:inline-flex" href="#lp-best">{t("navBest")}</a>
          <a className="hidden min-h-11 items-center px-3 text-sm font-medium text-[var(--dim)] hover:text-[var(--text)] md:inline-flex" href="#lp-wallet">{t("navWallet")}</a>
          <a className="hidden min-h-11 items-center px-3 text-sm font-medium text-[var(--dim)] hover:text-[var(--text)] md:inline-flex" href="#lp-faq">{t("navFaq")}</a>
          {themeSwitcher("lp-theme-switch hidden lg:inline-flex")}
          <button type="button" onClick={onToggleLanguage} aria-label="Switch language / भाषा बदलें"
            className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-[var(--text)]">
            <Languages size={16} className="text-[var(--accent)]" /> {language === "hi" ? "EN" : "हिन्दी"}
          </button>
          <button type="button" onClick={() => onAction(returning ? "open" : "signin")}
            className="inline-flex min-h-11 items-center rounded-full px-3 text-sm font-semibold text-[var(--text)]">
            {returning ? t("openApp") : t("signIn")}
          </button>
          <button type="button" onClick={() => onAction("add")}
            className="btn-glow inline-flex min-h-11 items-center rounded-full px-5 text-sm font-bold">
            {t("addMyCard")}
          </button>
        </nav>
      </header>

      {/* ---------------------------------------------------------- hero */}
      <section id="landing-top" className="lp-hero lp-fan-hero relative pt-10 text-left sm:pt-14">
        <div className="lp-fan-grid">
          <div className="relative min-w-0">
            <p className="lp-seq lp-fan-kicker" style={{ animationDelay: ".15s" }}>
              <span aria-hidden className="lp-fan-dot" />{stats.liveOffers} {t("liveRightNow")} · {t("updated")} {fmtDate(stats.lastVerified)}
            </p>
            <h1 className="lp-hero-title lp-seq font-display mt-5 text-[46px] font-semibold leading-[1.02] text-[var(--text)] sm:text-[72px]" style={{ animationDelay: ".35s" }}>
              <span className="sr-only">{t("heroA")} {t("heroB")} {t("heroSuffix")}</span>
              <span aria-hidden>{t("heroA")} <RotatingWord words={[t("rotate1"), t("rotate2"), t("rotate3"), t("rotate4")]} />{t("heroSuffix") ? <> {t("heroSuffix")}</> : null}</span>
            </h1>
            <p className="lp-hero-sub lp-seq mt-6 max-w-xl text-[16px] leading-relaxed text-[var(--dim)] sm:text-[18px]" style={{ animationDelay: ".55s" }}>
              {t("heroSubFan")}
            </p>
            <div className="lp-hero-ctas lp-seq mt-8 flex flex-wrap items-center gap-3" style={{ animationDelay: ".75s" }}>
              <button type="button" onClick={() => onAction("offers")}
                className="btn-glow inline-flex min-h-12 items-center rounded-full px-8 text-[15px] font-bold">
                {t("seeMyOffers")} →
              </button>
              <a href="#lp-how"
                className="inline-flex min-h-12 items-center rounded-full border border-[var(--border-strong)]/50 px-7 text-[15px] font-semibold text-[var(--text)] transition hover:border-[var(--border-strong)]">
                {t("howItWorks")}
              </a>
            </div>
            <dl className="lp-stats lp-fan-stats lp-seq mt-10 grid grid-cols-2 sm:grid-cols-4" style={{ animationDelay: "1s" }}>
              {[
                [totalOffers, t("offersTracked")],
                [CARD_CATALOG.length, t("cardsCovered")],
                [stats.issuers, t("banksCell")],
                [stats.liveOffers, t("liveRightNow")],
              ].map(([num, label]) => (
                <div key={String(label)}>
                  <dd className="font-display text-[32px] font-semibold leading-none text-[var(--text)] sm:text-[38px]"><Counter value={Number(num)} /></dd>
                  <dt className="mt-2 text-[12px] font-medium leading-snug text-[var(--dim)]">{label}</dt>
                </div>
              ))}
            </dl>
          </div>

          <div className="lp-fan-wrap lp-seq" style={{ animationDelay: ".65s" }}>
            {soonest ? (
              <div className="lp-fan-chip lp-fan-chip--expiry">
                <span className="lp-fan-chip-icon"><AlarmClock size={18} /></span>
                <span><strong>{t("expiryAlert")}</strong><small>{soonest.merchant} · {expiryLabel(soonest)}</small></span>
              </div>
            ) : null}
            <button type="button" className="lp-fan" onClick={() => setFanOrder((v) => v + 1)}
              aria-label={t("tapShuffle")}>
              {fanCards.map((card, i) => {
                const pos = (i - fanOrder % fanCards.length + fanCards.length) % fanCards.length;
                return (
                  <span key={card.id} className={`lp-fan-card lp-fan-card--${card.bank.split(" ")[0]!.toLowerCase()} lp-fan-pos-${pos}`}>
                    <span className="lp-fan-bank">{card.bank.toUpperCase()}</span>
                    <span aria-hidden className="lp-fan-chipmark" />
                    <span className="lp-fan-num">•••• •••• •••• ••••</span>
                    <span className="lp-fan-foot"><span>{t("creditCard")}</span><strong>{card.networks[0] ?? "Visa"}</strong></span>
                  </span>
                );
              })}
            </button>
            <div className="lp-fan-chip lp-fan-chip--best">
              <span className="lp-fan-chip-icon"><Sparkles size={18} /></span>
              <span><strong>{t("bestCardFound")}</strong><small>{t("forPayment")}</small></span>
            </div>
            <p className="lp-fan-hint">{t("tapShuffle")}</p>
            <p className="lp-fan-illustrative">{t("illustrative")}</p>
          </div>
        </div>
      </section>

      {/* -------------------------------------------------- bank strip */}
      <Reveal className="mt-16">
        <p className="text-center text-[13px] font-medium text-[var(--dim)]">
          {t("bankStripLabel", { banks: stats.issuers })} <span className="text-[var(--dim)]/70">{t("notAffiliated")}</span>
        </p>
        <div className="marquee mt-4" aria-hidden>
          <div className="marquee-track">
            {[0, 1].map((dup) => (
              <span key={dup} className="flex gap-12">
                {chips.concat(["Visa", "Mastercard", "RuPay", "Amex"]).map((name) => (
                  <span key={`${dup}-${name}`} className="marquee-item">
                    {["Visa", "Mastercard", "RuPay", "Amex"].includes(name)
                      ? <NetworkLogo name={name} size="md" />
                      : <BankLogo name={name} size="md" />}
                  </span>
                ))}
              </span>
            ))}
          </div>
        </div>
      </Reveal>

      {/* -------------------------------------------------- live ticker */}
      <Reveal className="mt-20">
        <section aria-label={t("tickerTitle")}>
          {sectionTitle(t("verified"), t("tickerTitle"))}
          <p className="-mt-5 mb-6 text-[15px] text-[var(--dim)]">{t("tickerSub")}</p>
          <p className="rail-hint mb-2 text-right text-xs font-semibold text-[var(--dim)]" aria-hidden>Swipe for more →</p>
          <div className="lp-live-rail snap-row no-scrollbar -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-3 sm:mx-0 sm:px-0">
            {ticker.map((o) => (
              <button key={o.id} type="button" onClick={() => onAction("offers")}
                className="lp-ticket-card lp-live-card glass-card shrink-0 snap-start rounded-3xl border border-[var(--border)] p-4 text-left transition hover:border-[var(--border-strong)]/60">
                <span className="lp-live-card-head">
                  <BrandSticker name={o.merchant} kind="merchant" size="md" className="lp-live-brand" />
                  <span className="brand-discount-badge lp-live-badge min-w-0">{offerValue(o)}</span>
                </span>
                <span className="sr-only">{o.merchant}</span>
                <span className="mt-1 block text-[13px] leading-snug text-[var(--dim)]">{o.title}</span><span className="mt-1 block text-[11px] font-medium text-[var(--dim)]">{landingOfferTermsLabel(o)}</span>
                <span className="mt-3 flex flex-wrap items-center gap-1.5">
                  <BankLogo name={o.issuer} size="sm" />
                  <span className="rounded-full bg-[var(--surface2)] px-2.5 py-1 text-[11px] font-semibold tabular-nums text-[var(--text)]">{expiryLabel(o)}</span>
                  {o.emiOnly && <span className="rounded-full bg-[var(--surface2)] px-2.5 py-1 text-[11px] font-semibold text-[var(--warn)]">{t("emiOnly")}</span>}
                </span>
              </button>
            ))}
          </div>
        </section>
      </Reveal>

      {/* -------------------------------------------------- how it works */}
      <Reveal className="mt-24">
        <section id="lp-how" aria-label={t("howTitle")}>
          {sectionTitle("01 — 03", t("howTitle"))}
          <div className="lp-spine relative ml-2 space-y-0 sm:ml-6">
            {[
              ["01", t("step1T"), t("step1B")],
              ["02", t("step2T"), t("step2B")],
              ["03", t("step3T"), t("step3B")],
            ].map(([num, title, body]) => (
              <div key={num} className="relative flex gap-5 border-b border-[var(--border)] py-7 pl-8 last:border-b-0 sm:gap-8 sm:pl-12">
                <span aria-hidden className="lp-spine-dot" />
                <span className="font-display text-[30px] font-semibold tabular-nums text-[var(--accent)]">{num}</span>
                <div>
                  <h3 className="font-display text-[23px] font-semibold text-[var(--text)]">{title}</h3>
                  <p className="mt-1 max-w-lg text-[15px] leading-relaxed text-[var(--dim)]">{body}</p>
                </div>
              </div>
            ))}
          </div>
        </section>
      </Reveal>

      {/* -------------------------------------------------- bento showcase */}
      <Reveal className="mt-24">
        <section id="lp-offers" aria-label={t("showcaseTitle")} className="scroll-mt-28">
          {sectionTitle(t("navOffers"), t("showcaseTitle"))}
          <p className="-mt-5 mb-6 text-[15px] text-[var(--dim)]">{t("showcaseSub")}</p>
          <div className="mb-5 flex flex-wrap gap-2" role="group" aria-label={t("category")}>
            {["All", ...stats.categories].map((cat) => (
              <button key={cat} type="button" aria-pressed={filter === cat} onClick={() => setFilter(cat)}
                className={`min-h-11 rounded-full border px-4 text-[13px] font-semibold transition ${
                  filter === cat
                    ? "border-[var(--border-strong)] bg-[var(--surface2)] text-[var(--accent)]"
                    : "border-[var(--border)] text-[var(--dim)] hover:text-[var(--text)]"}`}>
                {cat === "All" ? t("all") : cat}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-3 max-[380px]:grid-cols-1 lg:grid-cols-4">
            <div className="glass-card col-span-2 row-span-2 rounded-3xl border border-[var(--border)] p-5 max-[380px]:col-span-1">
              <ul className="divide-y divide-[var(--border)]">
                {showcase.map((o) => (
                  <li key={o.id}>
                    <button type="button" onClick={() => onAction("offers")} className="brand-row flex w-full items-start gap-3 py-3.5 text-left">
                      <BrandBadge name={o.merchant} kind="merchant" showName={false} />
                      <span className="min-w-0 flex-1 truncate">
                        <span className="sr-only">{o.merchant}</span>
                        <span className="mt-1 flex min-w-0 items-center gap-2 text-[13px] text-[var(--dim)]">
                          <BankLogo name={o.issuer} size="sm" /> {expiryLabel(o)}
                        </span>
                      </span>
                      <span className="font-display shrink-0 text-lg font-semibold tabular-nums text-[var(--accent)]">{offerValue(o)}</span>
                    </button>
                  </li>
                ))}
              </ul>
              <button type="button" onClick={() => onAction("offers")}
                className="mt-3 min-h-11 text-sm font-semibold text-[var(--accent)] underline decoration-[var(--border-strong)]/50 underline-offset-4">
                {t("browseAll")} →
              </button>
            </div>
            <div className="bento-hero card-gloss relative overflow-hidden rounded-3xl border p-5">
              <p className="eyebrow">{t("liveCell")}</p>
              <p className="bento-num font-display mt-2 text-[52px] font-semibold leading-none tabular-nums">{stats.liveOffers}</p>
              <p className="mt-2 text-[13px] text-white/70">{t("trustLine", { offers: stats.liveOffers, banks: stats.issuers, date: fmtDate(stats.lastVerified) })}</p>
            </div>
            <div className="glass-card rounded-3xl border border-[var(--border)] p-5">
              <AlarmClock size={20} className="text-[var(--accent)]" />
              <p className="font-display mt-3 text-[34px] font-semibold leading-none tabular-nums text-[var(--text)]">{expiringCount}</p>
              <p className="mt-1.5 text-[13px] font-medium text-[var(--dim)]">{t("expiringSoon")}</p>
            </div>
            <div className="glass-card rounded-3xl border border-[var(--border)] p-5">
              <Calculator size={20} className="text-[var(--accent)]" />
              <p className="font-display mt-3 text-[34px] font-semibold leading-none tabular-nums text-[var(--text)]">{emiCount}</p>
              <p className="mt-1.5 text-[13px] font-medium text-[var(--dim)]">{t("emiDecoded")}</p>
            </div>
            <div className="glass-card rounded-3xl border border-[var(--border)] p-5">
              <Ticket size={20} className="text-[var(--accent)]" />
              <p className="font-display mt-3 text-[34px] font-semibold leading-none tabular-nums text-[var(--text)]">{codeCount}</p>
              <p className="mt-1.5 text-[13px] font-medium text-[var(--dim)]">{t("codesThatWork")}</p>
            </div>
            <div className="glass-card lp-bento-strip col-span-2 flex items-center gap-4 rounded-3xl border border-[var(--border)] p-5 max-[380px]:col-span-1 lg:col-span-4">
              <p className="font-display text-[34px] font-semibold leading-none tabular-nums text-[var(--text)]">{stats.issuers}</p>
              <p className="mt-1.5 text-[13px] font-medium text-[var(--dim)]">{t("banksCell")}</p>
            </div>
          </div>
        </section>
      </Reveal>

      {/* -------------------------------------------------- best-card demo */}
      <Reveal className="mt-24">
        <section id="lp-best" aria-label={t("bestTitle")} className="scroll-mt-28">
          {sectionTitle(t("navBest"), t("bestTitle"))}
          <p className="-mt-5 mb-6 text-[15px] text-[var(--dim)]">{t("bestSub")}</p>
          <div className="glass-card rounded-3xl border border-[var(--border)] p-5 sm:p-7">
            <div className="flex flex-wrap gap-2" role="group" aria-label={t("category")}>
              {["Any", ...stats.categories].map((cat) => (
                <button key={cat} type="button" aria-pressed={bestCat === cat} onClick={() => setBestCat(cat)}
                  className={`min-h-11 rounded-full border px-4 text-[13px] font-semibold transition ${
                    bestCat === cat
                      ? "border-[var(--border-strong)] bg-[var(--surface2)] text-[var(--accent)]"
                      : "border-[var(--border)] text-[var(--dim)] hover:text-[var(--text)]"}`}>
                  {cat === "Any" ? t("all") : cat}
                </button>
              ))}
            </div>
            <label className="mt-6 block">
              <span className="eyebrow text-[var(--dim)]">{t("amount")}</span>
              <span className="mt-2 flex flex-wrap items-center gap-4">
                <input type="range" min={500} max={50000} step={100} value={bestAmt}
                  aria-label={t("amount")} onChange={(e) => setBestAmt(Number(e.target.value))}
                  className="lp-range min-w-0 flex-1" />
                <input type="number" min={0} value={bestAmt} aria-label={t("amount")}
                  onChange={(e) => setBestAmt(Math.max(0, Number(e.target.value) || 0))}
                  className="w-28 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 tabular-nums text-[var(--text)] outline-none focus:border-[var(--border-strong)]" />
              </span>
            </label>
            <p className="mt-5 text-[12px] font-semibold uppercase tracking-[.18em] text-[var(--dim)]">
              {demo.example ? t("example") : t("yourResult")}
            </p>
            <ul className="mt-2 divide-y divide-[var(--border)]">
              {demo.rows.map((row, i) => (
                <li key={`${row.label}-${row.offer.id}`}
                  className={`flex flex-wrap items-center gap-3 py-3.5 ${i === 0 && row.eligible ? "lp-winner -mx-3 rounded-3xl px-3" : ""}`}>
                  <span className="font-display w-7 shrink-0 text-lg font-semibold tabular-nums text-[var(--accent)]">{i + 1}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold text-[var(--text)]">{row.label}</span>
                    <span className="brand-row mt-1 flex min-w-0 items-center gap-2 text-[13px] text-[var(--dim)]">
                      <BrandBadge name={row.merchant} kind="merchant" showName={false} />
                      <span className="min-w-0 flex-1 truncate">{row.offer.title}</span>
                    </span>
                  </span>
                  <span className="shrink-0 text-right">
                    {row.eligible ? (
                      <span className="font-display text-xl font-semibold tabular-nums text-[var(--accent)]">
                        {t("save")}{row.estimated ? ` ${t("upTo")}` : ""} {inr(row.saving)}{row.estimated ? "*" : ""}
                      </span>
                    ) : (
                      <span className="text-[13px] font-medium tabular-nums text-[var(--dim)]">
                        {t("spendMore", { amt: inr(row.shortfall) })}
                      </span>
                    )}
                  </span>
                </li>
              ))}
            </ul>
            {demo.rows.some((r) => r.estimated) && (
              <p className="mt-3 text-[12px] leading-relaxed text-[var(--dim)]">* {t("bestNote")}</p>
            )}
            <button type="button" onClick={() => onAction("add")}
              className="btn-glow mt-5 inline-flex min-h-12 items-center rounded-full px-7 text-[15px] font-bold">
              {t("heroCta")}
            </button>
          </div>
        </section>
      </Reveal>

      {/* -------------------------------------------------- wallet deck */}
      <Reveal className="mt-24">
        <section id="lp-wallet" aria-label={t("walletTitle")} className="scroll-mt-28">
          {sectionTitle(t("navWallet"), t("walletTitle"))}
          <p className="-mt-5 mb-8 max-w-xl text-[15px] text-[var(--dim)]">{t("walletSub")}</p>
          <div className="grid items-start gap-8 sm:grid-cols-2">
            <div className="lp-deck relative mx-auto w-full max-w-sm" aria-label={t("walletExample")}>
              {[
                { brand: "Amazon Pay", detail: "Gift card", value: "₹500", rot: "-4deg", y: "0px" },
                { brand: "Swiggy", detail: "Coupon · 40% off", value: "₹120", rot: "2deg", y: "26px" },
                { brand: "BookMyShow", detail: "Gift card", value: "₹250", rot: "-1deg", y: "52px" },
              ].map((ticket, i) => (
                <div key={ticket.brand}
                  className="lp-ticket-deck glass-card relative rounded-3xl border border-[var(--border)] p-5 shadow-[var(--shadow-card)]"
                  style={{ transform: `rotate(${ticket.rot}) translateY(${ticket.y})`, zIndex: i + 1, marginTop: i ? "-52px" : 0 }}>
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <BrandSticker name={ticket.brand} kind="merchant" size="lg" />
                      <p className="text-[13px] text-[var(--dim)]">{ticket.detail}</p>
                    </div>
                    <p className="font-display text-2xl font-semibold tabular-nums text-[var(--accent)]">{ticket.value}</p>
                  </div>
                  <div aria-hidden className="lp-perforation mt-4" />
                  <p className="mt-3 flex items-center gap-1.5 text-[12px] font-medium tabular-nums text-[var(--dim)]">
                    <AlarmClock size={14} className="text-[var(--accent)]" /> {t("expiringSoon")} · {t("walletExample")}
                  </p>
                </div>
              ))}
              <div aria-hidden className="h-16" />
            </div>
            <div className="space-y-4">
              {[
                [<Gift key="i" size={20} />, t("navWallet"), t("walletSub")],
                [<AlarmClock key="i" size={20} />, t("expiringSoon"), t("expiryT")],
                [<ShieldCheck key="i" size={20} />, t("privacyTitle"), t("privacy1")],
              ].map(([icon, title, body], i) => (
                <div key={i} className="flex gap-4 border-b border-[var(--border)] pb-5 last:border-b-0">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[var(--border-strong)]/45 text-[var(--accent)]">{icon}</span>
                  <div>
                    <h3 className="font-display text-[20px] font-semibold text-[var(--text)]">{title}</h3>
                    <p className="mt-0.5 text-[14px] leading-relaxed text-[var(--dim)]">{body}</p>
                  </div>
                </div>
              ))}
              <button type="button" onClick={() => onAction("wallet")}
                className="inline-flex min-h-11 items-center rounded-full border border-[var(--border-strong)]/50 px-6 text-sm font-semibold text-[var(--text)] transition hover:border-[var(--border-strong)]">
                {t("navWallet")} →
              </button>
            </div>
          </div>
        </section>
      </Reveal>

      {/* -------------------------------------------------- money tools */}
      <Reveal className="mt-24">
        <section aria-label={t("toolsTitle")}>
          {sectionTitle(t("toolsTitle"), t("toolsTitle"))}
          <div className="grid gap-3 sm:grid-cols-3">
            {[
              [<Calculator key="i" size={20} />, t("emiT"), t("emiB")],
              [<Coins key="i" size={20} />, t("pointsT"), t("pointsB")],
              [<AlarmClock key="i" size={20} />, t("expiryT"), t("expiryB")],
            ].map(([icon, title, body], i) => (
              <div key={i} className="glass-card rounded-3xl border border-[var(--border)] p-6">
                <span className="flex h-11 w-11 items-center justify-center rounded-full border border-[var(--border-strong)]/45 text-[var(--accent)]">{icon}</span>
                <h3 className="font-display mt-4 text-xl font-semibold text-[var(--text)]">{title}</h3>
                <p className="mt-1.5 text-[14px] leading-relaxed text-[var(--dim)]">{body}</p>
              </div>
            ))}
          </div>
          <button type="button" onClick={() => onAction("tools")}
            className="mt-5 inline-flex min-h-11 items-center rounded-full border border-[var(--border-strong)]/50 px-6 text-sm font-semibold text-[var(--text)] transition hover:border-[var(--border-strong)]">
            {t("openTools")} →
          </button>
        </section>
      </Reveal>

      {/* -------------------------------------------------- language + PWA */}
      <Reveal className="mt-24">
        <section aria-label={t("langTitle")} className="grid gap-3 sm:grid-cols-2">
          <div className="glass-card rounded-3xl border border-[var(--border)] p-7">
            <Languages size={20} className="text-[var(--accent)]" />
            <h2 className="font-display mt-4 text-[28px] font-semibold leading-tight text-[var(--text)]">{t("langTitle")}</h2>
            <p className="mt-2 text-[15px] leading-relaxed text-[var(--dim)]">{t("langSub")}</p>
            <button type="button" onClick={onToggleLanguage}
              className="btn-glow mt-5 inline-flex min-h-11 items-center rounded-full px-6 text-sm font-bold">
              {language === "hi" ? t("tryEnglish") : t("tryHindi")}
            </button>
          </div>
          <div className="glass-card rounded-3xl border border-[var(--border)] p-7">
            <Smartphone size={20} className="text-[var(--accent)]" />
            <h2 className="font-display mt-4 text-[28px] font-semibold leading-tight text-[var(--text)]">{t("pwaTitle")}</h2>
            <p className="mt-2 text-[15px] leading-relaxed text-[var(--dim)]">{t("pwaSub")}</p>
            <ol className="mt-5 flex flex-wrap gap-2">
              {[t("pwaStep1"), t("pwaStep2"), t("pwaStep3")].map((step, i) => (
                <li key={step} className="inline-flex min-h-9 items-center gap-2 rounded-full bg-[var(--surface2)] px-3.5 text-[13px] font-medium text-[var(--text)]">
                  <span className="font-display font-semibold tabular-nums text-[var(--accent)]">{i + 1}</span> {step}
                </li>
              ))}
            </ol>
          </div>
        </section>
      </Reveal>

      {/* -------------------------------------------------- privacy */}
      <Reveal className="mt-24">
        <section id="lp-privacy" aria-label={t("privacyTitle")} className="hero-panel scroll-mt-28 card-gloss relative overflow-hidden rounded-3xl px-6 py-10 text-center sm:px-12">
          <span aria-hidden className="hero-glint absolute inset-0" />
          <span className="relative mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-[var(--border-strong)]/50 text-[var(--text)]">
            <Lock size={24} />
          </span>
          <h2 className="font-display relative mt-5 text-[34px] font-semibold leading-tight">{t("privacyTitle")}</h2>
          <div className="relative mx-auto mt-7 grid max-w-2xl gap-4 text-left sm:grid-cols-3">
            {[t("privacy1"), t("privacy2"), t("privacy3")].map((line) => (
              <p key={line} className="flex gap-2.5 border-t border-[var(--border-strong)]/30 pt-4 text-[14px] leading-relaxed text-white/85">
                <ShieldCheck size={16} className="mt-0.5 shrink-0 text-[var(--text)]" /> {line}
              </p>
            ))}
          </div>
        </section>
      </Reveal>

      {/* -------------------------------------------------- FAQ */}
      <Reveal className="mt-24">
        <section id="lp-faq" aria-label={t("faqTitle")} className="scroll-mt-28">
          {sectionTitle(t("navFaq"), t("faqTitle"))}
          <div className="divide-y divide-[var(--border)] border-y border-[var(--border)]">
            {([1, 2, 3, 4, 5, 6] as const).map((n) => (
              <details key={n} className="lp-faq group" open={n === 1}>
                <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 py-4 text-left font-semibold text-[var(--text)] [&::-webkit-details-marker]:hidden">
                  {t(`faq${n}Q`)}
                  <span aria-hidden className="lp-faq-icon font-display text-[24px] font-medium leading-none text-[var(--accent)]">+</span>
                </summary>
                <p className="max-w-2xl pb-5 text-[15px] leading-relaxed text-[var(--dim)]">{t(`faq${n}A`)}</p>
              </details>
            ))}
          </div>
        </section>
      </Reveal>

      {/* -------------------------------------------------- playground */}
      <Reveal className="mt-24">
        <section aria-label={t("playTitle")}>
          {sectionTitle(t("playTitle"), t("playTitle"))}
          <p className="-mt-5 mb-6 text-[15px] text-[var(--dim)]">{t("playSub")}</p>
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label={t("playTitle")}>
            {(["noir", "paper", "volt"] as const).map((mode) => (
              <button key={mode} type="button" aria-pressed={lpTheme === mode} onClick={() => setLpTheme(mode)}
                className={`inline-flex min-h-11 items-center gap-2 rounded-full border px-4 text-[13px] font-semibold transition ${
                  lpTheme === mode
                    ? "border-[var(--border-strong)] bg-[var(--surface2)] text-[var(--text)]"
                    : "border-[var(--border)] text-[var(--dim)] hover:text-[var(--text)]"}`}>
                <span aria-hidden className={`h-4 w-4 rounded-full border border-[var(--border-strong)] lp-theme-dot--${mode}`} />
                {t(mode)}
              </button>
            ))}
            <label className="ml-1 flex min-w-[220px] flex-1 items-center gap-3 sm:max-w-xs">
              <span className="shrink-0 text-[13px] font-semibold text-[var(--dim)]">{t("typeSize")}</span>
              <input type="range" min={28} max={64} step={2} value={playType}
                aria-label={t("typeSize")} onChange={(e) => setPlayType(Number(e.target.value))}
                className="lp-range min-w-0 flex-1" />
            </label>
          </div>
          <div className={`lp-play lp-play--${lpTheme} mt-5 overflow-hidden rounded-3xl border p-6 sm:p-8`}>
            <p className="eyebrow">{t("eyebrow")}</p>
            <p className="font-display mt-3 font-semibold leading-[1.08]" style={{ fontSize: playType }}>
              {t("heroA")} <span className="lp-underline">{t("heroB")}</span>{t("heroSuffix") ? <> {t("heroSuffix")}</> : null}
            </p>
            <p className="mt-4 text-[14px] font-medium tabular-nums opacity-70">
              {t("trustLine", { offers: stats.liveOffers, banks: stats.issuers, date: fmtDate(stats.lastVerified) })}
            </p>
            <button type="button" onClick={() => onAction("add")}
              className="lp-play-cta mt-6 inline-flex min-h-12 items-center rounded-full px-7 text-[15px] font-bold">
              {t("heroCta")}
            </button>
          </div>
          <p className="mt-3 text-xs text-[var(--dim)]">{t("playNote")}</p>
        </section>
      </Reveal>

      {/* -------------------------------------------------- final CTA */}
      <Reveal className="mt-24">
        <section aria-label={t("finalTitle")} className="master-final relative overflow-hidden px-6 py-14 text-center">
          <span aria-hidden className="lp-final-glow" />
          <Sparkles size={20} className="relative mx-auto text-[var(--accent)]" />
          <h2 className="font-display relative mx-auto mt-4 max-w-xl text-[36px] font-semibold leading-[1.12] text-[var(--text)] sm:text-[44px]">
            {t("finalTitle")}
          </h2>
          <div className="relative mt-8 flex flex-wrap items-center justify-center gap-3">
            <button type="button" onClick={() => onAction("add")}
              className="btn-glow inline-flex min-h-12 items-center rounded-full px-8 text-[15px] font-bold">
              {t("heroCta")}
            </button>
            <button type="button" onClick={() => onAction("offers")}
              className="master-ghost inline-flex min-h-12 items-center rounded-full px-7 text-[15px] font-semibold transition">
              {t("heroGhost")}
            </button>
          </div>
          <p className="relative mt-5 text-[13px] font-medium">{t("finalSub")}</p>
        </section>
      </Reveal>

      <section id="lp-terms" aria-label={t("terms")} className="mt-16 scroll-mt-28 rounded-3xl border border-[var(--border)] bg-[var(--surface)] px-6 py-8 sm:px-10">
        <h2 className="font-display text-[28px] font-semibold leading-tight text-[var(--text)]">{t("termsTitle")}</h2>
        <ul className="mt-4 space-y-2 text-sm leading-relaxed text-[var(--dim)]">
          {[t("terms1"), t("terms2"), t("terms3"), t("terms4")].map((line) => (
            <li key={line} className="flex gap-2"><ShieldCheck size={16} className="mt-0.5 shrink-0 text-[var(--accent)]" />{line}</li>
          ))}
        </ul>
      </section>

      {/* -------------------------------------------------- footer */}
      <footer className="mt-16 border-t border-[var(--border)] pt-10">
        <div className="grid gap-8 sm:grid-cols-3">
          <div>
            <p className="font-display flex items-center gap-2 text-lg font-semibold text-[var(--text)]">
              <span className="master-brand-mark flex p-1.5"><Wallet size={16} /></span>
              My Card Offers
            </p>
            <p className="mt-3 text-[13px] leading-relaxed text-[var(--dim)]">
              {t("footerVerified", { date: fmtDate(stats.lastVerified) })}
            </p>
            <button type="button" onClick={onToggleLanguage}
              className="mt-3 inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-[var(--accent)]">
              <Languages size={16} /> {language === "hi" ? "English" : "हिन्दी"}
            </button>
          </div>
          <nav aria-label={t("product")}>
            <p className="eyebrow text-[var(--dim)]">{t("product")}</p>
            <ul className="mt-3 space-y-1 text-sm font-medium text-[var(--text)]">
              <li><a className="inline-flex min-h-9 items-center hover:text-[var(--accent)]" href="#lp-offers">{t("navOffers")}</a></li>
              <li><a className="inline-flex min-h-9 items-center hover:text-[var(--accent)]" href="#lp-best">{t("navBest")}</a></li>
              <li><a className="inline-flex min-h-9 items-center hover:text-[var(--accent)]" href="#lp-wallet">{t("navWallet")}</a></li>
              <li>
                <button type="button" onClick={() => onAction("tools")}
                  className="inline-flex min-h-9 items-center hover:text-[var(--accent)]">
                  {t("navTools")}
                </button>
              </li>
              <li><a className="inline-flex min-h-9 items-center hover:text-[var(--accent)]" href="#lp-faq">{t("navFaq")}</a></li>
            </ul>
          </nav>
          <nav aria-label={t("legal")}>
            <p className="eyebrow text-[var(--dim)]">{t("legal")}</p>
            <ul className="mt-3 space-y-1 text-sm font-medium text-[var(--text)]">
              <li><a className="inline-flex min-h-9 items-center hover:text-[var(--accent)]" href="#lp-privacy">{t("privacy")}</a></li>
              <li><a className="inline-flex min-h-9 items-center hover:text-[var(--accent)]" href="#lp-terms">{t("terms")}</a></li>
              <li>
                <button type="button" onClick={() => onAction(returning ? "open" : "signin")}
                  className="inline-flex min-h-9 items-center hover:text-[var(--accent)]">
                  {returning ? t("openApp") : t("signIn")}
                </button>
              </li>
            </ul>
          </nav>
        </div>
        <p className="mt-10 border-t border-[var(--border)] pt-5 text-[12px] leading-relaxed text-[var(--dim)]">
          {t("footerDisclaimer")} {t("illustrative")}
        </p>
      </footer>
    </div>
  );
}
