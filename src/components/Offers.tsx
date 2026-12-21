// Route-level chunk (lazy-loaded from App).
import { BrandSticker } from "./Brand";
import { Empty, SwipeRow, btnGhost, btnPrimary, cardCls, chipCls, inputCls, labelCls } from "./ui";
import { catalogueMatchesCard, latestCatalogueVerifiedOn, offerCardTypes, type CatalogueOffer } from "../data/catalogue";
import { matchBrand } from "../lib/brandMatch";
import { offerImage } from "../data/categoryImages";
import { CATEGORIES, fmtDate, money, todayISO } from "../lib/format";
import { daysLeft, expiringSoonSummary } from "../lib/logic";
import { filterCatalogueOffers, merchantFilterOptions } from "../lib/offerFilters";
import { isFollowing, toggleFollow, type FollowKind } from "../lib/watchlist";
import { OFFER_VOTE_EVENT, OFFER_VOTE_KEY, offerVoteFor, parseOfferVotes, toggleOfferVote, type OfferVoteValue } from "../lib/feedback";
import { ArrowLeft, BadgeCheck, CalendarDays, Check, ChevronLeft, ChevronRight, Copy, ExternalLink, Eye, Flag, GraduationCap, HeartPulse, Home, MonitorSmartphone, Pin, Plane, Plus, Receipt, Search, Share2, Shirt, ShoppingBag, ShoppingBasket, Sparkles, Ticket, Tv, UtensilsCrossed, Fuel, ThumbsDown, ThumbsUp, X } from "lucide-react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { OfferCard, type AppCtx } from "../App";
import { copyText } from "../lib/clipboard";
import { cardIsActive, cardIsOwned, liveCatalogueOffers, matchedCatalogueOffers, plural, issuerFilterOptions, issuerMatchesFilter, networkFilterOptions } from "../lib/cardHelpers";
import type { Rec } from "../lib/types";
function readVotes() { try { return parseOfferVotes(localStorage.getItem(OFFER_VOTE_KEY)); } catch { return {}; } }
export function OfferVote({ offerId, hindi, merchant }: { offerId: string; hindi: boolean; merchant?: string }) {
  const [vote, setVote] = useState<OfferVoteValue | null>(() => offerVoteFor(readVotes(), offerId));
  useEffect(() => {
    const sync = () => setVote(offerVoteFor(readVotes(), offerId));
    window.addEventListener(OFFER_VOTE_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => { window.removeEventListener(OFFER_VOTE_EVENT, sync); window.removeEventListener("storage", sync); };
  }, [offerId]);
  const cast = (next: OfferVoteValue) => {
    const votes = toggleOfferVote(readVotes(), offerId, next);
    try { localStorage.setItem(OFFER_VOTE_KEY, JSON.stringify(votes)); } catch { /* private mode: vote still shows for this session */ }
    setVote(offerVoteFor(votes, offerId));
    window.dispatchEvent(new Event(OFFER_VOTE_EVENT));
  };
  const L = hindi
    ? { q: "क्या यह ऑफ़र काम किया?", worked: "काम किया", didnt: "काम नहीं किया",
        note: "केवल इस डिवाइस पर सहेजा गया — साझा या सार्वजनिक रूप से गिना नहीं जाता। बदलने के लिए दूसरा विकल्प चुनें।" }
    : { q: "Did this offer work?", worked: "Worked", didnt: "Didn't work",
        note: "Saved on this device only — not shared or counted publicly. Tap the other option to change your vote." };
  const btn = (value: OfferVoteValue, label: string, icon: ReactNode, activeCls: string) => (
    <button type="button" aria-pressed={vote === value} onClick={() => cast(value)}
      aria-label={merchant ? `${label} — ${merchant}` : label}
      className={`flex min-h-11 min-w-[7.5rem] flex-1 basis-[calc(50%-0.25rem)] items-center justify-center gap-2 break-words rounded-full border px-3 py-2.5 text-sm font-bold leading-tight transition ${vote === value ? activeCls : "border-[var(--border-strong)] bg-[var(--surface)] text-[var(--accent)]"}`}>
      {icon}{label}
    </button>
  );
  return (
    <div className="offer-vote rounded-[20px] border border-[var(--border)] bg-[var(--surface)] px-3.5 py-3 text-[var(--text)]" role="group" aria-label={L.q}>
      <p className="text-sm font-bold text-[var(--text)]">{L.q}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {btn("worked", L.worked, <ThumbsUp size={16} aria-hidden />, "border-transparent bg-[#14632F] text-white shadow-[0_8px_20px_-10px_rgba(0,0,0,0.55)]")}
        {btn("didnt", L.didnt, <ThumbsDown size={16} aria-hidden />, "border-transparent bg-[#B42318] text-white shadow-[0_8px_20px_-10px_rgba(0,0,0,0.55)]")}
      </div>
      <p className="mt-2 text-xs leading-relaxed text-[var(--dim)]" aria-live="polite">{L.note}</p>
    </div>
  );
}


/* Basic offer card (screenshot pattern, black+white premium): real
   category photo (Unsplash; credit in docs, not UI — Krish 2026-12-21) + single larger brand logo
   (official-domain favicon, wordmark fallback), black category text
   on the image, no Verified pill on image or below it, offer title
   once below the image (no discount text overlay on the photo —
   Krish, 2026-12-21). Tap -> full detail. No fake
   merchant offer imagery; photo error falls back to gradient + icon. */
const CATEGORY_ICON: Record<string, typeof Plane> = {
  Travel: Plane, Food: UtensilsCrossed, Shopping: ShoppingBag, Fashion: Shirt,
  Groceries: ShoppingBasket, Entertainment: Tv, Electronics: MonitorSmartphone,
  Home: Home, Fuel: Fuel, Health: HeartPulse, Bills: Receipt,
  Subscriptions: Tv, Education: GraduationCap, Other: Ticket,
};
function offerVisualStyle(o: CatalogueOffer, ctx: AppCtx) {
  const b = matchBrand(o.merchant, { kind: "merchant", brands: ctx.brands });
  return { background: `linear-gradient(140deg,${b?.brandColour ?? "#3a3a3a"} 0%,#171717 135%)` };
}
function OfferCategoryPhoto({ offer: o, className }: { offer: CatalogueOffer; className: string }) {
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  if (failed) return null;
  return (
    <img className={`${className}${loaded ? " is-loaded" : ""}`} src={offerImage(o)} alt="" aria-hidden
      loading="eager" decoding="async" referrerPolicy="no-referrer"
      ref={(el) => { if (el?.complete && el.naturalWidth > 0 && !loaded) setLoaded(true); }}
      onLoad={() => setLoaded(true)} onError={() => setFailed(true)} />
  );
}
function validLabel(o: CatalogueOffer) {
  if (!o.validTill) return "No end date stated";
  const d = daysLeft(o.validTill);
  return d < 0 ? `Expired ${fmtDate(o.validTill)}` : `Valid till ${fmtDate(o.validTill)}`;
}
export function BasicOfferCard({ offer: o, ctx, onOpen, matched }: { offer: CatalogueOffer; ctx: AppCtx; onOpen: () => void; matched?: boolean }) {
  const Icon = CATEGORY_ICON[o.category] ?? Ticket;
  const live = !o.validTill || daysLeft(o.validTill) >= 0;
  const soon = live && o.validTill != null && daysLeft(o.validTill) <= 7;
  return (
    <button type="button" id={`offer-${o.id}`} data-offer-id={o.id} onClick={onOpen}
      aria-label={`View offer details: ${o.merchant}, ${o.title}`}
      className={`offer-basic-card anim-stagger ${ctx.offersPreset.highlightId === o.id ? "offer-ticket--highlight" : ""}`}>
      <span className="offer-basic-visual-wrap">
        <span className="offer-basic-visual" style={offerVisualStyle(o, ctx)}>
          <OfferCategoryPhoto offer={o} className="offer-basic-photo" />
          <Icon aria-hidden className="offer-basic-visual-icon" size={92} strokeWidth={0.9} />
          <span className="offer-basic-category">{o.category}</span>
        </span>
        <span className="offer-basic-logo"><BrandSticker name={o.merchant} kind="merchant" brands={ctx.brands} size="lg" /></span>
      </span>
      <span className="offer-basic-body">
        <span className="offer-basic-title">{o.title}</span>
        <span className="offer-basic-meta">{o.issuer}</span>
        <span className={`offer-basic-expiry${soon ? " is-soon" : ""}`}>
          <CalendarDays size={14} aria-hidden /> {validLabel(o)}
          {soon && o.validTill ? ` · ${daysLeft(o.validTill) === 0 ? "today" : `${daysLeft(o.validTill)}d left`}` : ""}
        </span>
        <span className="offer-basic-footer">
          <span className="offer-basic-chip">{matched ? "Matches your card" : o.minSpend != null ? `Min ${money(o.minSpend, ctx.cur)}` : "View terms"}</span>
          <span className="offer-basic-cta">Details <ChevronRight size={14} aria-hidden /></span>
        </span>
      </span>
    </button>
  );
}

export function OfferDetailSheet({ offer: o, ctx, onClose }: { offer: CatalogueOffer; ctx: AppCtx; onClose: () => void }) {
  const hindi = ctx.settings.language === "hi";
  const Icon = CATEGORY_ICON[o.category] ?? Ticket;
  const live = !o.validTill || daysLeft(o.validTill) >= 0;
  const alreadySaved = ctx.offers.some((x) => x.data.catalogueId === o.id && x.data.status !== "used");
  const following = isFollowing(ctx.prefs.follows, "merchant", o.merchant);
  const channel = o.channel === "offline" || o.offlineOnly ? "Offline" : o.channel === "online" || o.onlineOnly ? "Online" : "Online / offline";
  const overlayRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    // Always open at the hero, never scrolled into empty/black sheet:
    // reset overlay scroll BEFORE paint and again next frame (image /
    // sheet layout can shift it), and never focus-scroll on open.
    const toTop = () => { if (overlayRef.current) overlayRef.current.scrollTop = 0; };
    toTop();
    const raf = requestAnimationFrame(toTop);
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => { cancelAnimationFrame(raf); window.removeEventListener("keydown", onKey); document.body.style.overflow = ""; };
  }, [onClose, o.id]);
  const L = hindi
    ? { details: "ऑफ़र विवरण", redeem: "कैसे इस्तेमाल करें", terms: "नियम और शर्तें", valid: "मान्य" }
    : { details: "Offer Details", redeem: "How to redeem", terms: "Terms and Conditions", valid: "Valid" };
  const meta: [string, string][] = [
    ["Eligible", o.eligibleCards], ["Min spend", o.minSpend != null ? money(o.minSpend, ctx.cur) : "Not stated"],
    ["Max benefit", o.maxBenefit != null ? money(o.maxBenefit, ctx.cur) : "Not stated"],
    ["Channel", channel], ["Issuer", o.issuer],
    ["Last verified", o.lastVerified ? fmtDate(o.lastVerified) : "Not stated"],
  ];
  // Portal to <body> (same as ui Sheet): the page wrapper .anim-page keeps
  // a transform (animation fill both + will-change), which makes it the
  // containing block for position:fixed — the overlay anchored to the
  // document top, so opening a detail while scrolled down landed the
  // user on Terms/bottom with the hero offscreen (390px live test
  // 2026-12-21). Portaled, inset:0 is the viewport and scrollTop=0 is
  // the hero. Theme tokens still apply via data-theme on <html>.
  return createPortal(
    <div ref={overlayRef} className="offer-detail-overlay" role="dialog" aria-modal="true" aria-label={`${o.merchant} offer details`}>
      <div className="offer-detail-sheet">
        <div className="offer-detail-hero" style={offerVisualStyle(o, ctx)}>
          <OfferCategoryPhoto offer={o} className="offer-detail-photo" />
          <Icon aria-hidden className="offer-basic-visual-icon" size={170} strokeWidth={0.8} />
          <button type="button" className="offer-detail-iconbtn offer-detail-back" aria-label="Back to offers" onClick={onClose}><ArrowLeft size={20} /></button>
          <button type="button" className="offer-detail-iconbtn offer-detail-share" aria-label={`Share ${o.merchant} offer`}
            onClick={() => void copyText(`${o.merchant}: ${o.title} — ${o.sourceUrl}`, ctx.toast, "Offer link copied")}><Share2 size={18} /></button>
          <span className="offer-detail-category">{o.category}</span>
          <span className="offer-detail-logo"><BrandSticker name={o.merchant} kind="merchant" brands={ctx.brands} size="xl" /></span>
        </div>
        <div className="offer-detail-content">
          <h2 className="offer-detail-title">{o.title}</h2>
          <p className="offer-detail-valid"><CalendarDays size={16} /> {o.validTill ? `${L.valid} till ${fmtDate(o.validTill)}${live && daysLeft(o.validTill) <= 7 ? ` · ${daysLeft(o.validTill) === 0 ? "expires today" : `${daysLeft(o.validTill)} days left`}` : ""}` : "No end date stated on source"}
</p>
          <div className="offer-detail-grid">
            {meta.map(([k, v]) => <div key={k} className="ticket-meta"><span className="ticket-meta-label">{k}</span><span className="ticket-meta-value">{v}</span></div>)}
          </div>
          <h3 className="offer-detail-h">{L.details} <span aria-hidden>✦</span></h3>
          <p className="offer-detail-p">Eligible: {o.eligibleCards}.{o.minSpend != null ? ` Minimum spend ${money(o.minSpend, ctx.cur)}.` : ""}{o.maxBenefit != null ? ` Maximum benefit ${money(o.maxBenefit, ctx.cur)}.` : ""}</p>
          <h3 className="offer-detail-h">{L.redeem} <span aria-hidden>✦</span></h3>
          <ol className="offer-detail-steps">
            <li>Open the official offer page below and check the exact steps there.</li>
            <li>{o.code ? <>Apply promo code <strong>{o.code}</strong> at checkout.</> : "No promo code is listed for this offer."}</li>
            <li>Pay with an eligible card: {o.eligibleCards}.</li>
          </ol>
          {o.code && (
            <button type="button" className="offer-detail-code" aria-label={`Copy ${o.merchant} code`}
              onClick={() => void copyText(o.code, ctx.toast, "Code copied")}>
              <span>Promo code</span><strong>{o.code} <Copy size={15} /></strong>
            </button>
          )}
          <h3 className="offer-detail-h">{L.terms} <span aria-hidden>✦</span></h3>
          <p className="offer-detail-p">{o.terms}</p>
          {o.timing && <p className="offer-detail-p">Timing: {o.timing}</p>}
          <p className="offer-detail-p">Source: <a href={o.sourceUrl} target="_blank" rel="noreferrer" className="font-semibold underline">Official page</a>
            {" "}· Last verified {o.lastVerified ? fmtDate(o.lastVerified) : "not stated"}. Offers can change — re-check before paying.</p>
          <div className="offer-detail-actions">
            <button type="button" className={following ? btnPrimary : btnGhost} aria-pressed={following}
              onClick={() => ctx.patchPrefs({ follows: toggleFollow(ctx.prefs.follows, "merchant", o.merchant, todayISO()) })}>
              <Eye size={16} /> {following ? ctx.t("following") : ctx.t("follow")} {o.merchant}</button>
            <button type="button" className={btnGhost} onClick={() => ctx.openReport(o)}><Flag size={16} /> {ctx.t("reportWrong")}</button>
          </div>
          <OfferVote offerId={o.id} merchant={o.merchant} hindi={hindi} />
          <div className="offer-detail-cta">
            {live && <button type="button" className={alreadySaved ? btnGhost : btnPrimary} aria-pressed={alreadySaved}
              onClick={() => ctx.saveCatalogueOffer(o)}>{alreadySaved ? <><Check size={16} /> {ctx.t("saved")} · Unsave</> : <><Plus size={16} /> {ctx.t("saveToMyOffers")}</>}</button>}
            <a href={o.sourceUrl} target="_blank" rel="noreferrer" className={`${btnPrimary} offer-detail-cta-main`}>
              <ExternalLink size={16} /> {ctx.t("officialPage")}</a>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}

export function OffersScreen({ ctx }: { ctx: AppCtx }) {
  const [tab, setTab] = useState<"discover" | "mine">("discover");
  const [query, setQuery] = useState("");
  const [fIssuer, setFIssuer] = useState("all");
  const [fCategory, setFCategory] = useState("all");
  const [matchesOnly, setMatchesOnly] = useState(false);
  const [fSourceType, setFSourceType] = useState("all");
  const [fMerchant, setFMerchant] = useState("all");
  const [fNetwork, setFNetwork] = useState("all");
  const [fChannel, setFChannel] = useState("all");
  const [fVerification, setFVerification] = useState("all");
  const [fExpiry, setFExpiry] = useState("all");
  const [fCardType, setFCardType] = useState("all");
  const [fExpiryMonth, setFExpiryMonth] = useState("");
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [discoverSort, setDiscoverSort] = useState("match");
  const [showExpired, setShowExpired] = useState(false);
  // Unlimited catalogue: render incrementally for performance, no hard cap.
  const [visibleCount, setVisibleCount] = useState(24);
  useEffect(() => { setVisibleCount(24); },
    [query, fIssuer, fCategory, fMerchant, fNetwork, fSourceType, fChannel, fVerification, fExpiry, fCardType, verifiedOnly, discoverSort, matchesOnly, showExpired]);
  const [fCard, setFCard] = useState("all");
  const [fStatus, setFStatus] = useState("active");
  const [fSource, setFSource] = useState("all");
  const [expiringOnly, setExpiringOnly] = useState(false);
  const [sort, setSort] = useState("expiry");
  const [view, setView] = useState<"list" | "calendar">("list");
  const [detailId, setDetailId] = useState<string | null>(null);
  const savedScrollRef = useRef(0);
  const openDetail = (id: string) => { savedScrollRef.current = window.scrollY; setDetailId(id); };
  const closeDetail = () => {
    setDetailId(null);
    requestAnimationFrame(() => window.scrollTo({ top: savedScrollRef.current }));
  };
  const detailOffer = detailId ? ctx.allCatalogue.find((o) => o.id === detailId) ?? null : null;
  const [selectMode, setSelectMode] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  // Sidebar presets (Saved / Bank / Shopping offers) land here pre-filtered.
  useEffect(() => {
    const preset = ctx.offersPreset;
    if (!preset.nonce) return;
    setTab(preset.tab);
    setFSourceType(preset.sourceType ?? "all");
    setFCategory(preset.category ?? "all");
    // Preset landings (Bank/Shopping/Merchant/Saved) start from a clean
    // filter set so heading, filters and results always agree.
    setQuery(preset.query ?? ""); setFIssuer("all"); setFMerchant("all"); setFNetwork("all");
    setFExpiryMonth(preset.expiryMonth ?? "");
    setFChannel("all"); setFVerification("all"); setFExpiry("all"); setFCardType("all");
    setVerifiedOnly(false); setMatchesOnly(false); setShowExpired(false); setDiscoverSort("match");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ctx.offersPreset.nonce]);

  const issuers = issuerFilterOptions(ctx.allCatalogue.map((o) => o.issuer));
  const merchants = merchantFilterOptions(ctx.allCatalogue);
  const networks = networkFilterOptions(ctx.allCatalogue.flatMap((o) => o.matchNetworks));
  // Issuer is matched canonically here (HSBC = HSBC India = HSBC Bank;
  // multi-bank "A / B" offers match each bank), so the engine gets "all".
  const matchedIds = useMemo(
    () => new Set(matchedCatalogueOffers(ctx.allCatalogue, ctx.cards).map((o) => o.id)),
    [ctx.allCatalogue, ctx.cards],
  );
  const discover = useMemo(() => filterCatalogueOffers(ctx.allCatalogue, {
    query, issuer: "all", category: fCategory, merchant: fMerchant,
    network: fNetwork, sourceType: fSourceType, channel: fChannel,
    verification: fVerification, expiry: fExpiry, matchesOnly, showExpired,
    cardType: fCardType, verifiedOnly,
  }, ctx.cards.filter(cardIsActive))
    .filter((o) => issuerMatchesFilter(o.issuer, fIssuer))
    .filter((o) => !fExpiryMonth || String(o.validTill ?? "").startsWith(fExpiryMonth))
    // Debit/Credit filter isolation: explicit-type offers first, then
    // both-types; unknown-type and business-only wording never lead.
    // (Credit/business offers used to top the Debit list via match sort.)
    .filter((o) => fCardType === "all"
      || !/\b(?:business|corporate|commercial)\b/i.test(o.eligibleCards)
      || offerCardTypes(o).length === 1)
    .sort((a, b) => {
    if (fCardType !== "all") {
      const rank = (o: typeof a) => {
        const types = offerCardTypes(o);
        const explicit = types.length === 1 && types[0] === fCardType;
        const ownedMatch = ctx.cards.some((c) => cardIsOwned(c)
          && c.data.type === fCardType && catalogueMatchesCard(o, c.data));
        return (explicit ? 0 : 2) + (ownedMatch ? 0 : 1);
      };
      const dr = rank(a) - rank(b);
      if (dr) return dr;
    }
    if (discoverSort === "value") return Number(b.maxBenefit ?? b.discountValue) - Number(a.maxBenefit ?? a.discountValue);
    if (discoverSort === "verified") return b.lastVerified.localeCompare(a.lastVerified);
    if (discoverSort === "expiry") return (a.validTill ?? "9999-12-31").localeCompare(b.validTill ?? "9999-12-31");
    const am = matchedIds.has(a.id) ? 0 : 1;
    const bm = matchedIds.has(b.id) ? 0 : 1;
    if (am !== bm) return am - bm;
    return (a.validTill ?? "9999-12-31").localeCompare(b.validTill ?? "9999-12-31");
  }), [query, fIssuer, fCategory, fMerchant, fNetwork, fSourceType, fChannel, fVerification, fExpiry, fExpiryMonth, fCardType, verifiedOnly, discoverSort, matchesOnly, showExpired, ctx.cards, ctx.allCatalogue, matchedIds]);

  // Single-source expiring count: the same helper Home's strip/list and
  // notifications use, so this filter's count can never contradict them.
  const expiringSummary = useMemo(
    () => expiringSoonSummary(ctx.offers, ctx.wallet, 7),
    [ctx.offers, ctx.wallet],
  );
  const expiringOfferIds = useMemo(
    () => new Set(expiringSummary.items.filter((i) => i.kind === "offer").map((i) => i.rec.id)),
    [expiringSummary],
  );
  const mine = useMemo(() => {
    // Exact duplicate saves (same catalogue offer / merchant+title+
    // expiry+code+cards) show once — Home counts them once too.
    const seenSaved = new Set<string>();
    const dedupedOffers = ctx.offers.filter((o) => {
      const d = o.data;
      const key = [
        d.catalogueId ?? "", String(d.merchant ?? "").toLowerCase(),
        String(d.title ?? "").toLowerCase(), d.expiry ?? "", d.code ?? "",
        d.status ?? "", [...(d.cardIds ?? [])].sort().join(","),
      ].join("|");
      if (seenSaved.has(key)) return false;
      seenSaved.add(key);
      return true;
    });
    const list = dedupedOffers.filter((o) => {
      const d = o.data;
      if (query && !`${d.merchant} ${d.title} ${d.code} ${(d.tags ?? []).join(" ")}`.toLowerCase().includes(query.toLowerCase())) return false;
      if (fCard !== "all" && !(d.cardIds ?? []).includes(fCard)) return false;
      if (fCategory !== "all" && d.category !== fCategory) return false;
      if (fSource !== "all" && d.source !== fSource) return false;
      if (fStatus !== "all") {
        const st = d.status === "used" ? "used" : (d.expiry && daysLeft(d.expiry) < 0) || d.status === "expired" ? "expired" : "active";
        if (st !== fStatus) return false;
      }
      if (expiringOnly && !expiringOfferIds.has(o.id)) return false;
      return true;
    });
    return [...list].sort((a, b) => {
      if (!!a.data.favorite !== !!b.data.favorite) return a.data.favorite ? -1 : 1;
      if (sort === "value") return Number(b.data.maxBenefit || b.data.discountValue) - Number(a.data.maxBenefit || a.data.discountValue);
      if (sort === "newest") return String(b.data.startDate ?? "").localeCompare(String(a.data.startDate ?? ""));
      return daysLeft(a.data.expiry || null) - daysLeft(b.data.expiry || null);
    });
  }, [ctx.offers, query, fCard, fCategory, fStatus, fSource, expiringOnly, expiringOfferIds, sort]);

  const chooseTab = (next: "discover" | "mine") => {
    setTab(next);
    ctx.setOffersView({ tab: next, sourceType: fSourceType === "all" ? undefined : fSourceType,
      category: fCategory === "all" ? undefined : fCategory });
  };
  const chooseSourceType = (next: string) => {
    setFSourceType(next);
    ctx.setOffersView({ tab, sourceType: next === "all" ? undefined : next,
      category: fCategory === "all" ? undefined : fCategory });
  };
  const chooseCategory = (next: string) => {
    setFCategory(next);
    ctx.setOffersView({ tab, sourceType: fSourceType === "all" ? undefined : fSourceType,
      category: next === "all" ? undefined : next });
  };
  useEffect(() => { if (ctx.offersPreset.highlightId) setDetailId(ctx.offersPreset.highlightId); }, [ctx.offersPreset.highlightId, ctx.offersPreset.nonce]);
  const bulk = (action: "favorite" | "used" | "delete") => {
    for (const id of selected) {
      const rec = ctx.offers.find((o) => o.id === id);
      if (!rec) continue;
      if (action === "delete") ctx.remove(rec);
      else ctx.save("offer", id, { ...rec.data, ...(action === "favorite" ? { favorite: true } : { status: "used" }) });
    }
    ctx.toast(`${plural(selected.length, "offer", "offers")} updated`);
    setSelected([]); setSelectMode(false);
  };

  return (
    <div className="offers-screen min-w-0 space-y-4 text-[var(--text)]">
      <header className="page-header offers-page-header on-gradient rounded-[24px] bg-[linear-gradient(135deg,#111111,#2B2B2B)] p-4 shadow-[0_16px_36px_-18px_rgba(0,0,0,0.8)] min-[480px]:p-5 flex flex-col items-stretch gap-3 min-[560px]:flex-row min-[560px]:flex-wrap min-[560px]:items-center min-[560px]:justify-between">
        <h1 className="page-title font-['Fraunces',Manrope,system-ui,sans-serif] font-extrabold tracking-tight text-white">{tab === "mine" ? ctx.t("savedOffers")
            : fSourceType === "bank" ? ctx.t("bankOffers")
            : fSourceType === "merchant" ? ctx.t("merchantOffers")
            : fCategory === "Shopping" ? ctx.t("shoppingOffers")
            : ctx.t("offers")}</h1>
        <span className="page-header-actions offers-header-actions flex flex-wrap items-center gap-2">
          <button type="button" className={`${btnGhost} ai-entry-offers min-h-11`} aria-label={ctx.t("aiAssistantOpen")}
            onClick={() => ctx.goView("offerAssistant")}><Sparkles size={16} /> {ctx.t("aiAddOffer")}</button>
          <button type="button" className={`${btnPrimary} min-h-11`} onClick={() => ctx.openForm("offer")}><Plus size={16} /> Add my own</button>
        </span>
      </header>

      <div className="flex flex-wrap gap-1 rounded-[24px] border border-[var(--border)] bg-[var(--surface)] p-1 min-[560px]:rounded-full" role="tablist" aria-label="Offer sections">
        {([["discover", ctx.catalogueLoading && ctx.allCatalogue.length === 0 ? `${ctx.t("verifiedOffers")} (loading…)` : `${ctx.t("verifiedOffers")} (${liveCatalogueOffers(ctx.allCatalogue).length} live)`], ["mine", `${ctx.t("myOffers")} (${ctx.offers.length})`]] as const).map(([key, label]) => (
          <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => chooseTab(key)}
            className={`min-h-11 min-w-0 flex-1 basis-[calc(50%-0.25rem)] break-words rounded-full px-3 py-2.5 text-sm font-bold leading-tight transition min-[560px]:basis-0 ${tab === key ? "bg-[linear-gradient(135deg,#111111,#2B2B2B)] text-white shadow-[0_8px_20px_-10px_rgba(0,0,0,0.9)]" : "text-[var(--dim)]"}`}>
            {label}
          </button>
        ))}
      </div>

      {tab === "discover" && (
        <p className="rounded-[24px] border border-[var(--border)] border-l-4 border-l-[#111111] bg-[var(--surface)] px-4 py-3 text-sm leading-relaxed text-[var(--text)]">
          <BadgeCheck size={16} className="mr-1 inline text-[#007A5E]" />
          {ctx.catalogueLoading
            ? ctx.allCatalogue.length > 0 ? "Refreshing verified offers — showing the last verified catalogue meanwhile." : "Loading verified offers…"
            : ctx.catalogueSource === "supabase"
              ? ctx.t("offersBannerSupabase")
              : ctx.t("offersBannerVerified").replace("{date}", fmtDate(latestCatalogueVerifiedOn(ctx.allCatalogue)))}{" "}
          {ctx.t("offersBannerCurated")}{" "}
          {showExpired ? ctx.t("expiredShownNote") : ctx.t("expiredHiddenNote")}
        </p>
      )}

      {ctx.reports.length > 0 && (
        <section aria-label="Your reports" className={`${cardCls} p-4`}>
          <h2 className="flex items-center gap-2 font-bold text-[var(--text)]">
            <Flag size={16} /> Your reports ({ctx.reports.filter((r) => r.data.status === "pending").length} pending in the review queue)
          </h2>
          <ul className="mt-2 divide-y divide-[var(--border)]">
            {[...ctx.reports].sort((a, b) => String(b.data.date ?? "").localeCompare(String(a.data.date ?? ""))).slice(0, 5).map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-2 py-2 text-sm">
                <span className="min-w-0 flex-1">
                  <span className="block break-words [overflow-wrap:anywhere] font-medium text-[var(--text)]">{r.data.merchant} — {r.data.title}</span>
                  <span className="block text-xs text-[var(--dim)]">{r.data.reason}{r.data.date ? ` · ${fmtDate(r.data.date)}` : ""}{r.data.note ? ` · ${r.data.note}` : ""}</span>
                </span>
                <span className={chipCls}>{r.data.status === "pending" ? "Pending review" : r.data.status}</span>
              </li>
            ))}
          </ul>
          <p className="mt-1 text-xs text-[var(--dim)]">Reports are checked against the official source before anything changes publicly.</p>
        </section>
      )}

      <div className="relative">
        <Search size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--dim)]" />
        <input aria-label="Search offers" className={`${inputCls} pl-10`} placeholder="Search merchant, code, bank…" value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>

      {tab === "discover" ? (
        <>
          <div className="offer-explore-head">
            <div>
              <h2 className="section-title">Explore categories</h2>
              <p className="offer-explore-sub">{liveCatalogueOffers(ctx.allCatalogue).length} live verified offers · tap a card for full details</p>
            </div>
          </div>
          <div className="offer-cat-row no-scrollbar" role="group" aria-label="Explore categories">
            {["all", ...CATEGORIES.filter((c) => ctx.allCatalogue.some((o) => o.category === c))].map((c) => {
              const count = c === "all" ? liveCatalogueOffers(ctx.allCatalogue).length
                : liveCatalogueOffers(ctx.allCatalogue).filter((o) => o.category === c).length;
              return (
              <button key={c} type="button" aria-pressed={fCategory === c} onClick={() => chooseCategory(c)}
                className={`offer-cat-chip${fCategory === c ? " is-active" : ""}`}>
                {c === "all" ? "All" : c}<span className="offer-cat-count">{count}</span>
              </button>
              );
            })}
          </div>
          <div className="offers-filter-grid grid grid-cols-1 min-[480px]:grid-cols-2 gap-2 sm:grid-cols-4">
            <label className="block"><span className={labelCls}>Bank / network</span>
              <select aria-label="Filter by bank" className={inputCls} value={fIssuer} onChange={(e) => setFIssuer(e.target.value)}>
                <option value="all">All banks</option>
                {issuers.map((i) => <option key={i} value={i}>{i}</option>)}
              </select></label>
            <label className="block"><span className={labelCls}>Category</span>
              <select aria-label="Filter by category" className={inputCls} value={fCategory} onChange={(e) => chooseCategory(e.target.value)}>
                <option value="all">All categories</option>
                {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select></label>
            <label className="block"><span className={labelCls}>Source</span>
              <select aria-label="Filter by source" className={inputCls} value={fSourceType} onChange={(e) => chooseSourceType(e.target.value)}>
                <option value="all">All sources</option><option value="bank">Bank</option>
                <option value="network">Network (RuPay/Visa…)</option><option value="merchant">Merchant</option>
                <option value="platform">Platform</option><option value="upi">UPI / wallet</option>
              </select></label>
            <label className="block"><span className={labelCls}>Sort</span>
              <select aria-label="Sort verified offers" className={inputCls} value={discoverSort} onChange={(e) => setDiscoverSort(e.target.value)}>
                <option value="match">Matching my cards</option><option value="value">Highest benefit</option>
                <option value="verified">Recently verified</option><option value="expiry">Expiring soonest</option>
              </select></label>
          </div>
          <div className="offers-filter-grid grid grid-cols-1 min-[480px]:grid-cols-2 gap-2 sm:grid-cols-5">
            <label className="block"><span className={labelCls}>Merchant</span>
              <select aria-label="Filter by merchant" className={inputCls} value={fMerchant} onChange={(e) => setFMerchant(e.target.value)}>
                <option value="all">All merchants</option>
                {merchants.map((m) => <option key={m} value={m}>{m}</option>)}
              </select></label>
            <label className="block"><span className={labelCls}>Network</span>
              <select aria-label="Filter by network" className={inputCls} value={fNetwork} onChange={(e) => setFNetwork(e.target.value)}>
                <option value="all">All networks</option>
                {networks.map((n) => <option key={n} value={n}>{n}</option>)}
              </select></label>
            <label className="block"><span className={labelCls}>Channel</span>
              <select aria-label="Filter by channel" className={inputCls} value={fChannel} onChange={(e) => setFChannel(e.target.value)}>
                <option value="all">Online + offline</option><option value="online">Online</option><option value="offline">Offline</option>
              </select></label>
            <label className="block"><span className={labelCls}>Verification</span>
              <select aria-label="Filter by verification status" className={inputCls} value={fVerification} onChange={(e) => setFVerification(e.target.value)}>
                <option value="all">Any status</option><option value="verified">Verified</option>
                <option value="unverified">Unverified</option><option value="under-review">Under review</option>
                <option value="source-changed">Source changed</option><option value="expired">Expired</option>
              </select></label>
            <label className="block"><span className={labelCls}>Expiry</span>
              <select aria-label="Filter by expiry" className={inputCls} value={fExpiry} onChange={(e) => setFExpiry(e.target.value)}>
                <option value="all">Any expiry</option><option value="7">Within 7 days</option>
                <option value="30">Within 30 days</option><option value="none">No end date stated</option>
              </select></label>
          </div>
          <div className="offers-check-row flex flex-wrap items-end gap-4">
            <label className="block min-w-0 flex-1 basis-full min-[480px]:basis-auto"><span className={labelCls}>Card type</span>
              <select aria-label="Filter by card type" className={inputCls} value={fCardType} onChange={(e) => setFCardType(e.target.value)}>
                <option value="all">Credit + debit</option>
                <option value="Credit">{ctx.t("creditCardsOnly")}</option>
                <option value="Debit">{ctx.t("debitCardsOnly")}</option>
              </select></label>
            <label className="offers-check flex min-h-11 min-w-0 items-center gap-2 text-sm font-medium text-[var(--text)]">
              <input type="checkbox" className="h-5 w-5 shrink-0 accent-[#111111]" checked={verifiedOnly} onChange={(e) => setVerifiedOnly(e.target.checked)} />
              {ctx.t("verifiedOnly")}
            </label>
            <label className="offers-check flex min-h-11 min-w-0 items-center gap-2 text-sm font-medium text-[var(--text)]">
              <input type="checkbox" className="h-5 w-5 shrink-0 accent-[#111111]" checked={matchesOnly} onChange={(e) => setMatchesOnly(e.target.checked)} />
              Only offers matching my cards
            </label>
            <label className="offers-check flex min-h-11 min-w-0 items-center gap-2 text-sm font-medium text-[var(--text)]">
              <input type="checkbox" className="h-5 w-5 shrink-0 accent-[#111111]" checked={showExpired} onChange={(e) => setShowExpired(e.target.checked)} />
              {ctx.t("showExpired")}
            </label>
            <button type="button" className={btnGhost} onClick={() => { setQuery(""); setFIssuer("all"); setFCategory("all"); setFMerchant("all"); setFNetwork("all"); setFSourceType("all"); setFChannel("all"); setFVerification("all"); setFExpiry("all"); setFCardType("all"); setVerifiedOnly(false); setMatchesOnly(false); setShowExpired(false); setDiscoverSort("match"); setFExpiryMonth(""); ctx.setOffersView({ tab: "discover" }); }}>{ctx.t("clearFilters")}</button>
            <button type="button" className={btnGhost} onClick={ctx.openSuggest}><Plus size={16} /> {ctx.t("suggestOffer")}</button>
          </div>
          {/* Follow / watchlist: follow the filtered merchant, bank or
              category (or a merchant from any offer card). Alerts are
              in-app only — Home + Reminders, no push/email claim. */}
          <section aria-label={ctx.t("watchlist")} className={`${cardCls} p-4`}>
            <h2 className="flex items-center gap-2 font-bold text-[var(--text)]">
              <Eye size={16} className="text-[#111111]" /> {ctx.t("watchlist")}
            </h2>
            <p className="mt-1 text-sm text-[var(--dim)]">{ctx.t("followHint")}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {([
                ["merchant", fMerchant], ["bank", fIssuer], ["category", fCategory],
              ] as [FollowKind, string][]).filter(([, v]) => v !== "all").map(([kind, value]) => {
                const active = isFollowing(ctx.prefs.follows, kind, value);
                return (
                  <button key={`${kind}:${value}`} type="button" aria-pressed={active}
                    aria-label={`${active ? ctx.t("unfollow") : ctx.t("follow")} ${value}`}
                    className={`${active ? btnPrimary : btnGhost} min-h-11`}
                    onClick={() => ctx.patchPrefs({ follows: toggleFollow(ctx.prefs.follows, kind, value, todayISO()) })}>
                    <Eye size={16} /> {active ? ctx.t("following") : ctx.t("follow")} {value}
                  </button>
                );
              })}
              {fMerchant === "all" && fIssuer === "all" && fCategory === "all" && (
                <span className="text-sm text-[var(--dim)]">
                  Pick a merchant, bank or category filter above to follow it — or use Follow on any offer card.
                </span>
              )}
            </div>
            {ctx.prefs.follows.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-2" aria-label={ctx.t("following")}>
                {ctx.prefs.follows.map((f) => (
                  <span key={`${f.kind}:${f.value}`} className={`${chipCls} inline-flex min-h-11 items-center gap-1.5`}>
                    {f.value}
                    <button type="button" aria-label={`${ctx.t("unfollow")} ${f.value}`}
                      className="flex min-h-11 min-w-11 items-center justify-center"
                      onClick={() => ctx.patchPrefs({ follows: toggleFollow(ctx.prefs.follows, f.kind, f.value, todayISO()) })}>
                      <X size={14} />
                    </button>
                  </span>
                ))}
              </div>
            )}
            <p className="mt-2 text-xs text-[var(--dim)]">{ctx.t("inAppOnlyNote")}</p>
          </section>
          {ctx.catalogueLoading && discover.length === 0
            ? <div aria-label="Loading verified offers"><p className="mb-2 text-sm font-semibold text-[var(--dim)]" role="status">Loading verified offers…</p><div className="grid gap-3 lg:grid-cols-2">
                {[1, 2, 3, 4].map((i) => <div key={i} className="skeleton h-36 rounded-[24px]" />)}
              </div></div>
            : discover.length === 0
            ? <Empty icon={<Ticket size={24} />} title="No verified offers match" sub={matchesOnly && ctx.cards.length === 0
                ? "Add your card first so offers can match its bank/network."
                : "Try clearing a filter — or check back after the catalogue is re-verified."}
                action={ctx.cards.length === 0
                  ? <button type="button" className={btnPrimary} onClick={() => ctx.openForm("card")}><Plus size={16} /> Add my card</button>
                  : undefined} />
            : <>
                <p className="text-sm text-[var(--dim)]" aria-live="polite">
                  {"Showing "}{Math.min(visibleCount, discover.length)}{" of "}
                  {plural(discover.length, "offer", "offers")}
                  {fExpiryMonth ? ` · expiring in ${fExpiryMonth}` : ""}
                  {" · tap an offer for full details"}
                </p>
                <div className="offer-basic-grid">
                  {discover.slice(0, visibleCount).map((o) => (
                    <BasicOfferCard key={o.id} offer={o} ctx={ctx} matched={matchedIds.has(o.id)} onOpen={() => openDetail(o.id)} />
                  ))}
                </div>
                {visibleCount < discover.length && (
                  <button type="button" className={`${btnGhost} mx-auto flex min-h-11`}
                    onClick={() => setVisibleCount((n) => n + 24)}>
                    Show more offers ({discover.length - visibleCount} remaining)
                  </button>
                )}
              </>}
        </>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className={btnGhost} aria-pressed={view === "calendar"} onClick={() => setView(view === "list" ? "calendar" : "list")}>
              <CalendarDays size={16} /> {view === "list" ? "Calendar" : "List"}
            </button>
            <button type="button" className={btnGhost} aria-pressed={selectMode} onClick={() => { setSelectMode(!selectMode); setSelected([]); }}>Select</button>
          </div>
          <div className="grid grid-cols-1 gap-2 min-[480px]:grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6">
            {([
              ["Card", fCard, setFCard, [["all", "All cards"], ...ctx.cards.map((c) => [c.id, `${c.data.bank} ${c.data.name}`] as [string, string])]],
              ["Category", fCategory, setFCategory, [["all", "All categories"], ...CATEGORIES.map((c) => [c, c] as [string, string])]],
              ["Status", fStatus, setFStatus, [["active", "Active"], ["all", "Any status"], ["used", "Used"], ["expired", "Expired"]]],
              ["Source", fSource, setFSource, [["all", "Any source"], ["Verified catalogue", "Verified catalogue"], ["Manual", "Added by me"]]],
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
          <div className="flex flex-wrap items-center gap-4">
            <label className="flex items-center gap-2 text-sm font-medium text-[var(--text)]">
              <input type="checkbox" className="h-5 w-5 shrink-0 accent-[#111111]" checked={expiringOnly} onChange={(e) => setExpiringOnly(e.target.checked)} />
              Expiring in 7 days only ({expiringSummary.offers} saved offer{expiringSummary.offers === 1 ? "" : "s"})
            </label>
            <button type="button" className={btnGhost} onClick={() => {
              setQuery(""); setFCard("all"); setFCategory("all"); setFStatus("active");
              setFSource("all"); setExpiringOnly(false); setSort("expiry");
              ctx.setOffersView({ tab: "mine" });
            }}>{ctx.t("clearFilters")}</button>
          </div>
          {selectMode && selected.length > 0 && (
            <div className="anim-pop flex flex-wrap items-center gap-2 rounded-[24px] border border-[var(--border-strong)]/50 bg-[var(--surface)] px-4 py-3 text-[var(--text)]">
              <span className="font-semibold">{selected.length} selected</span>
              <button type="button" className="rounded-full border border-[var(--border-strong)]/50 min-h-11 px-4 py-2.5 text-sm font-semibold text-[#111111]" onClick={() => bulk("favorite")}>Pin</button>
              <button type="button" className="rounded-full border border-[var(--border-strong)]/50 min-h-11 px-4 py-2.5 text-sm font-semibold text-[#111111]" onClick={() => bulk("used")}>Mark used</button>
              <button type="button" className="rounded-full border border-[var(--border-strong)]/50 min-h-11 px-4 py-2.5 text-sm font-semibold text-[#111111]" onClick={() => bulk("delete")}>Delete</button>
            </div>
          )}
          {view === "calendar" ? <OffersCalendar offers={mine} ctx={ctx} /> : (
            mine.length === 0
              ? <Empty icon={<Ticket size={24} />} title="No saved offers here" sub="Save a verified offer from the Discover tab, or add one you spotted on your bank's site."
                  action={<button type="button" className={btnPrimary} onClick={() => chooseTab("discover")}>Browse verified offers</button>} />
              : (
                <div className="grid gap-3 lg:grid-cols-2">
                  {mine.map((o, i) => (
                    <SwipeRow key={o.id}
                      onSwipeRight={() => ctx.save("offer", o.id, { ...o.data, favorite: !o.data.favorite })}
                      onSwipeLeft={() => ctx.remove(o)}>
                      <div className="flex min-w-0 flex-col gap-2">
                        <OfferCard rec={o} ctx={ctx} index={i} selectable={selectMode} selected={selected.includes(o.id)}
                          onSelect={() => setSelected(selected.includes(o.id) ? selected.filter((x) => x !== o.id) : [...selected, o.id])} />
                        <OfferVote offerId={String(o.data.catalogueId ?? o.id)} merchant={String(o.data.merchant ?? "")} hindi={ctx.settings.language === "hi"} />
                      </div>
                    </SwipeRow>
                  ))}
                </div>
              )
          )}
        </>
      )}
      {detailOffer && <OfferDetailSheet key={detailOffer.id} offer={detailOffer} ctx={ctx} onClose={closeDetail} />}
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
    if (!o.data.expiry) continue;
    const key = String(o.data.expiry);
    byDay.set(key, [...(byDay.get(key) ?? []), o]);
  }
  const cells: (string | null)[] = [
    ...Array.from({ length: firstDow }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => `${year}-${String(month + 1).padStart(2, "0")}-${String(i + 1).padStart(2, "0")}`),
  ];
  return (
    <div className={`${cardCls} offers-calendar p-4`}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <button type="button" aria-label="Previous month" className={btnGhost} onClick={() => setMonthOffset(monthOffset - 1)}><ChevronLeft size={16} /></button>
        <h2 className="font-bold text-[var(--text)]">{base.toLocaleDateString("en-IN", { month: "long", year: "numeric" })}</h2>
        <button type="button" aria-label="Next month" className={btnGhost} onClick={() => setMonthOffset(monthOffset + 1)}><ChevronRight size={16} /></button>
      </div>
      <div className="offers-calendar-grid grid grid-cols-7 gap-1 text-center text-xs font-semibold text-[var(--dim)]">
        {["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].map((d) => <span key={d} className="py-1">{d}</span>)}
        {cells.map((iso, i) => iso === null ? <span key={i} /> : (
          <button key={iso} type="button" aria-label={`${fmtDate(iso)}${byDay.has(iso) ? `, ${plural(byDay.get(iso)!.length, "offer expires", "offers expire")}` : ""}`}
            onClick={() => setDay(iso)}
            className={`offers-calendar-day relative min-h-11 rounded-[16px] px-1 py-2.5 font-semibold ${iso === todayISO() ? "bg-[linear-gradient(135deg,#111111,#2B2B2B)] text-white" : day === iso ? "bg-[var(--surface2)] text-[var(--text)]" : "text-[var(--text)]"}`}>
            {Number(iso.slice(8))}
            {byDay.has(iso) && <span className="absolute bottom-1 left-1/2 h-1.5 w-1.5 -translate-x-1/2 rounded-full bg-[#C93A2E]" />}
          </button>
        ))}
      </div>
      <div className="mt-4 space-y-3">
        {day && (byDay.get(day) ?? []).length === 0 && <p className="text-sm text-[var(--dim)]">Nothing expires on {fmtDate(day)}.</p>}
        {day && (byDay.get(day) ?? []).map((o, i) => <OfferCard key={o.id} rec={o} ctx={ctx} index={i} />)}
        {!day && <p className="text-sm text-[var(--dim)]">Dots mark offer expiry dates. Tap a day to see them.</p>}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ wallet */
