// Route-level chunk (lazy-loaded from App).
import { BrandBadge } from "./Brand";
import { CardVisual } from "./CardVisual";
import { Empty, Progress, SegTabs, Sheet, Toggle, btnGhost, btnPrimary, cardCls, chipCls, inputCls, labelCls, prefersReducedMotion, spotlightMove, stagger } from "./ui";
import { designForUserCard } from "../data/cardDesigns";
import { latestCatalogueVerifiedOn } from "../data/catalogue";
import { deleteCardPhoto, loadCardPhoto, saveCardPhoto } from "../lib/cardPhoto";
import { fmtDate } from "../lib/format";
import { pointsValue } from "../lib/logic";
import { toggleFavourite } from "../lib/prefs";
import { ArrowLeftRight, ArrowRight, BadgeCheck, CreditCard, Download, GripVertical, ImagePlus, Layers, Pencil, Plus, Search, Share2, Star, Trash2, Upload } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { StarterCardsButton, orderedCards, photoAccountKey, CardTile, OfferCard, CatalogueCard, type AppCtx } from "../App";
import { cardPoints, money, canonicalBankName, canonicalNetworkName, issuerFilterOptions, networkFilterOptions, matchedOffersForCard, cardIsExpired } from "../lib/cardHelpers";
import type { D, Rec } from "../lib/types";

export function CardsScreen({ ctx, detailId, onDetailConsumed }: { ctx: AppCtx; detailId?: string | null; onDetailConsumed?: () => void }) {
  const [detail, setDetail] = useState<Rec | null>(null);
  const [compare, setCompare] = useState<string[]>([]);
  const [showCompare, setShowCompare] = useState(false);
  const [frontId, setFrontId] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const carouselRef = useRef<HTMLDivElement>(null);
  const view: "carousel" | "stacked" = ctx.settings.cardView === "stacked" ? "stacked" : "carousel";
  const [cardQuery, setCardQuery] = useState("");
  const [fBank, setFBank] = useState("all");
  const [fNetwork, setFNetwork] = useState("all");
  const [fType, setFType] = useState("all");
  const allCards = orderedCards(ctx.cards, ctx);
  const banks = issuerFilterOptions(allCards.map((c) => String(c.data.bank ?? "")));
  const networks = networkFilterOptions(allCards.map((c) => String(c.data.network ?? "")));
  const cards = allCards.filter((c) => {
    if (fBank !== "all" && canonicalBankName(c.data.bank) !== fBank) return false;
    if (fNetwork !== "all" && canonicalNetworkName(c.data.network) !== fNetwork) return false;
    if (fType !== "all" && c.data.type !== fType) return false;
    if (cardQuery && !`${c.data.bank} ${c.data.name} ${c.data.nickname ?? ""} ${c.data.network} ${c.data.type} ${c.data.last4}`.toLowerCase().includes(cardQuery.toLowerCase())) return false;
    return true;
  });
  const live = detail ? ctx.cards.find((c) => c.id === detail.id) ?? null : null;
  useEffect(() => {
    if (detailId) {
      const card = ctx.cards.find((c) => c.id === detailId);
      if (card) { setDetail(card); onDetailConsumed?.(); }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [detailId, ctx.cards.length]);

  const moveCard = (id: string, dir: -1 | 1) => {
    const ids = cards.map((c) => c.id);
    const i = ids.indexOf(id);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j]!, ids[i]!];
    ctx.patchSettings({ cardOrder: ids });
  };
  const dragRef = useRef<{ id: string; startX: number } | null>(null);
  const dragHandlers = (id: string) => ({
    onPointerDown: (e: React.PointerEvent) => {
      dragRef.current = { id, startX: e.clientX };
      (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
    },
    onPointerMove: (e: React.PointerEvent) => {
      const drag = dragRef.current;
      if (!drag || drag.id !== id) return;
      const dx = e.clientX - drag.startX;
      if (dx > 72) { moveCard(id, 1); dragRef.current = { id, startX: e.clientX }; }
      else if (dx < -72) { moveCard(id, -1); dragRef.current = { id, startX: e.clientX }; }
    },
    onPointerUp: () => { dragRef.current = null; },
    onPointerCancel: () => { dragRef.current = null; },
    onKeyDown: (e: React.KeyboardEvent) => {
      if (e.key === "ArrowLeft") { e.preventDefault(); moveCard(id, -1); }
      if (e.key === "ArrowRight") { e.preventDefault(); moveCard(id, 1); }
    },
  });
  const compareBox = (c: Rec) => (
    <label className="mt-2 flex items-center gap-2 text-sm text-[var(--dim)]">
      <input type="checkbox" aria-label={`Compare ${c.data.bank} ${c.data.name}`} className="h-5 w-5 accent-[#111111]"
        checked={compare.includes(c.id)}
        onChange={() => setCompare(compare.includes(c.id) ? compare.filter((x) => x !== c.id) : [...compare.slice(-1), c.id])} />
      Compare
    </label>
  );
  const frontCard = cards.find((c) => c.id === frontId) ?? cards[cards.length - 1];
  // Stacked initial front MUST equal selected panel (was front=last,
  // selected=first). Sync selection to front in stacked view.
  useEffect(() => {
    if (view === "stacked" && frontCard && selectedId !== frontCard.id) {
      setSelectedId(frontCard.id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, frontCard?.id]);
  const stackedCards = frontCard
    ? [...cards.filter((c) => c.id !== frontCard.id), frontCard]
    : cards;
  const bringToFront = (id: string) => { setFrontId(id); setSelectedId(id); };

  return (
    <div className="cards-screen min-w-0 space-y-5 text-[var(--text)]">
      <header className="page-header cards-page-header on-gradient rounded-[24px] bg-[linear-gradient(135deg,#111111,#2B2B2B)] p-4 shadow-[0_16px_36px_-18px_rgba(0,0,0,0.8)] min-[480px]:p-5 flex flex-col items-stretch gap-3 min-[560px]:flex-row min-[560px]:flex-wrap min-[560px]:items-center min-[560px]:justify-between">
        <h1 className="page-title font-['Fraunces',Manrope,system-ui,sans-serif] font-extrabold tracking-tight text-white">{ctx.t("myCards")}</h1>
        <div className="page-header-actions cards-header-actions flex flex-wrap items-center gap-2">
          <button type="button" className={`${btnGhost} cards-compare-action`} disabled={compare.length !== 2} onClick={() => setShowCompare(true)}>
            <ArrowLeftRight size={16} /> Compare{compare.length ? ` (${compare.length}/2)` : ""}
          </button>
          <StarterCardsButton ctx={ctx} className={`${btnGhost} cards-starter-action`} />
          <button type="button" className={`${btnPrimary} cards-add-action`} onClick={() => ctx.openForm("card")}><Plus size={16} /> Add</button>
        </div>
      </header>
      {allCards.length > 0 && (
        <div className="space-y-3">
          <div className="relative">
            <Search size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--dim)]" />
            <input aria-label={ctx.t("searchCards")} className={`${inputCls} min-h-11 pl-10`} placeholder={ctx.t("searchCards")}
              value={cardQuery} onChange={(e) => setCardQuery(e.target.value)} />
          </div>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Filter cards">
            {([["all", "All"], ["Credit", "Credit"], ["Debit", "Debit"]] as const).map(([v, label]) => {
              const allClear = fType === "all" && fBank === "all" && fNetwork === "all" && !cardQuery;
              const pressed = v === "all" ? allClear : fType === v;
              return (
              <button key={v} type="button" aria-pressed={pressed}
                onClick={() => {
                  if (v === "all") { setFType("all"); setFBank("all"); setFNetwork("all"); setCardQuery(""); }
                  else setFType(v);
                }}
                className={`${chipCls} min-h-11 border px-4 ${pressed ? "border-transparent bg-[#111111] text-white shadow-[0_8px_20px_-10px_rgba(0,0,0,0.8)]" : "border-[var(--border)] text-[var(--dim)]"}`}>{label}</button>
              );
            })}
            {banks.map((b) => (
              <button key={b} type="button" aria-pressed={fBank === b} onClick={() => setFBank(fBank === b ? "all" : b)}
                className={`${chipCls} min-h-11 border px-4 ${fBank === b ? "border-transparent bg-[#111111] text-white shadow-[0_8px_20px_-10px_rgba(0,0,0,0.8)]" : "border-[var(--border)] text-[var(--dim)]"}`}>{b}</button>
            ))}
            {networks.map((n) => (
              <button key={n} type="button" aria-pressed={fNetwork === n} onClick={() => setFNetwork(fNetwork === n ? "all" : n)}
                className={`${chipCls} min-h-11 border px-4 ${fNetwork === n ? "border-transparent bg-[#111111] text-white shadow-[0_8px_20px_-10px_rgba(0,0,0,0.8)]" : "border-[var(--border)] text-[var(--dim)]"}`}>{n}</button>
            ))}
          </div>
        </div>
      )}
      <div className="cards-view-row flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <p className="min-w-0 text-sm text-[var(--dim)]">Tap a card to flip it for benefits and offers. {ctx.t("dragToReorder")} with the handle.</p>
        {view === "carousel" && cards.length > 1 && <p className="rail-hint text-xs font-semibold text-[var(--dim)]" aria-hidden>Swipe to see all {cards.length} cards →</p>}
        <SegTabs className="cards-view-tabs w-full sm:w-auto" label="Card view" value={view}
          options={[["carousel", ctx.t("carouselView")], ["stacked", ctx.t("stackedView")]] as const}
          onChange={(v) => ctx.patchSettings({ cardView: v })} />
      </div>
      {cards.length === 0
        ? allCards.length === 0
          ? <Empty icon={<CreditCard size={24} />} title="No cards yet" sub="Add a debit or credit card — verified offers for its bank/network will match automatically."
              action={<span className="flex flex-wrap justify-center gap-2"><button type="button" className={btnPrimary} onClick={() => ctx.openForm("card")}><Plus size={16} /> Add card</button><StarterCardsButton ctx={ctx} /></span>} />
          : <Empty icon={<Search size={24} />} title="No cards match" sub="Try clearing the search or filters."
              action={<button type="button" className={btnGhost} onClick={() => { setCardQuery(""); setFBank("all"); setFNetwork("all"); setFType("all"); }}>Clear filters</button>} />
        : view === "carousel" ? (
          <div ref={carouselRef}
            onScroll={(e) => {
              const el = e.currentTarget;
              if (window.innerWidth >= 1024 || cards.length === 0) return;
              const idx = Math.round(el.scrollLeft / Math.max(1, el.clientWidth * 0.86));
              const card = cards[Math.min(cards.length - 1, Math.max(0, idx))];
              if (card && card.id !== selectedId) setSelectedId(card.id);
            }}
            className="p3-carousel cards-carousel rail-fade no-scrollbar snap-row -mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pr-20 pb-3 lg:mx-0 lg:grid lg:grid-cols-2 lg:overflow-visible lg:px-0">
            {cards.map((c, i) => (
              <div key={c.id} style={stagger(i)} data-card-id={c.id}
                className={`anim-stagger w-[86%] max-w-md shrink-0 snap-center lg:w-full ${(selectedId ?? cards[0]?.id) === c.id ? "is-selected" : ""}`}
                onPointerDown={() => setSelectedId(c.id)}>
                <CardTile rec={c} ctx={ctx} size="lg" flippable
                  onClick={() => setDetail(c)} onOffers={() => setDetail(c)} />
                {c.data.nickname && (
                  <p className="mt-2 break-words [overflow-wrap:anywhere] text-sm font-semibold text-[var(--text)]">
                    {c.data.nickname} <span className="font-normal text-[var(--dim)]">· {c.data.bank} {c.data.name}</span>
                  </p>
                )}
                <div className="card-foot-row flex flex-wrap items-center justify-between gap-2">
                  {compareBox(c)}
                  <span className="mt-2 flex items-center gap-2 text-sm text-[var(--dim)]">
                    {cardIsExpired(c) ? ctx.t("expiredCard") : c.data.inactive ? ctx.t("inactive") : ctx.t("active")}
                    <Toggle label={`${c.data.inactive ? "Activate" : "Deactivate"} ${c.data.bank} ${c.data.name}`}
                      checked={!c.data.inactive}
                      onChange={(v) => { ctx.save("card", c.id, { ...c.data, inactive: !v }); ctx.toast(v ? "Card activated" : "Card deactivated — excluded from finder & matching"); }} />
                  </span>
                  <button type="button" aria-label={`${ctx.t("dragToReorder")}: ${c.data.bank} ${c.data.name}`}
                    title={ctx.t("dragToReorder")}
                    className="mt-2 flex min-h-11 min-w-11 cursor-grab touch-none items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--surface)] p-2 text-[var(--accent)] active:cursor-grabbing"
                    {...dragHandlers(c.id)}>
                    <GripVertical size={16} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="stacked-wallet mx-auto w-full max-w-md" aria-label={ctx.t("stackedView")}>
            {/* Peek stack: each card behind shows a fixed 44px strip
                (bank/name row) whatever the card width; the front card is
                fully visible and flippable. Height is reserved up front so
                the selected-card panel below never jumps or overlaps. */}
            {/* Grid stack: stage height = front card + peek offsets, so it
                is exact at every width with no calc() division. */}
            <div className="stacked-wallet-stage">
              {stackedCards.map((c, i) => {
                const isFront = i === stackedCards.length - 1;
                return (
                  <div key={c.id} className={`stacked-wallet-card ${isFront ? "is-front" : ""}`}
                    style={{ marginTop: i * 44, zIndex: i + 1 }}>
                    {isFront ? (
                      <CardTile rec={c} ctx={ctx} size="lg" flippable
                        onClick={() => setDetail(c)} onOffers={() => setDetail(c)} />
                    ) : (
                      <button type="button" className="stacked-wallet-peek block w-full text-left"
                        aria-label={`Bring ${c.data.bank} ${c.data.name} to front`}
                        onClick={() => bringToFront(c.id)}>
                        <CardVisual design={designForUserCard(c.data)} bank={c.data.bank} name={c.data.name}
                          network={c.data.network} type={c.data.type} last4={c.data.last4} expiry={c.data.expiry}
                          nickname={c.data.nickname} hideDetails={!!ctx.settings.hideCardDetails}
                          size="lg" tilt={false} style={{ width: "100%" }} />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              {frontCard && compareBox(frontCard)}
              <span className="mt-2 inline-flex items-center gap-1.5 text-xs text-[var(--dim)]">
                <Layers size={14} /> Tap a card behind to bring it to front
              </span>
            </div>
            {stackedCards.length > 1 && (
              <div className="mt-1 flex flex-wrap justify-center gap-1.5" role="tablist" aria-label={ctx.t("stackedView")}>
                {cards.map((c) => (
                  <button key={c.id} type="button" role="tab"
                    aria-selected={frontCard?.id === c.id}
                    aria-label={`${c.data.bank} ${c.data.name}`}
                    className="carousel-dot flex h-11 min-w-11 items-center justify-center rounded-full"
                    onClick={() => bringToFront(c.id)}>
                    <span aria-hidden className={`carousel-dot-mark block h-2 rounded-full ${frontCard?.id === c.id ? "w-7 bg-[linear-gradient(90deg,#111111,#2B2B2B)]" : "w-2 bg-[var(--border-strong)]"}`} />
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      {cards.length > 0 && (() => {
        const sel = view === "stacked" && frontCard ? frontCard
          : cards.find((c) => c.id === (selectedId ?? cards[0]?.id)) ?? cards[0]!;
        const d = sel.data;
        const matched = matchedOffersForCard(ctx.allCatalogue, d);
        const linkedSaved = ctx.offers.filter((o) => (o.data.cardIds ?? []).includes(sel.id) && o.data.status === "active");
        const history = ctx.savings.filter((x) => x.data.cardId === sel.id)
          .sort((a, b) => String(b.data.date).localeCompare(String(a.data.date))).slice(0, 5);
        const isFav = ctx.prefs.favouriteCardIds.includes(sel.id);
        return (
          <section aria-label={ctx.t("selectedCard")} className="ref-panel spotlight p-5" onPointerMove={spotlightMove}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="flex flex-wrap items-center gap-2 font-bold text-[var(--text)]">
                {d.nickname ? <>{d.nickname} <span className="font-medium text-[var(--dim)]">· {d.bank} {d.name}</span></> : <>{d.bank} {d.name}</>}
                <span className={`${chipCls} bg-[linear-gradient(135deg,#111111,#2B2B2B)] text-white`}>{ctx.t("selectedCard")}</span>
              </h2>
              <div className="flex items-center gap-2">
                <button type="button" aria-pressed={isFav}
                  aria-label={`${ctx.t("favouriteCard")}: ${d.bank} ${d.name}`}
                  className={`flex min-h-11 items-center gap-1.5 rounded-full border px-4 text-sm font-semibold transition ${isFav ? "border-transparent bg-[#D6B878] text-[var(--text)]" : "border-[var(--border-strong)] bg-[var(--surface)] text-[var(--dim)]"}`}
                  onClick={() => ctx.patchPrefs({
                    favouriteCardIds: toggleFavourite(ctx.prefs.favouriteCardIds, sel.id),
                  })}>
                  <Star size={16} fill={isFav ? "currentColor" : "none"} /> {ctx.t("favouriteCard")}
                </button>
                <button type="button" className={`${btnGhost} min-h-11`} onClick={() => setDetail(sel)}>
                  {ctx.t("viewDetails")} <ArrowRight size={16} />
                </button>
              </div>
            </div>
            {view === "carousel" && cards.length > 1 && (
              <div className="mt-3 flex justify-center gap-1.5" role="tablist" aria-label={ctx.t("selectedCard")}>
                {cards.map((c) => (
                  <button key={c.id} type="button" role="tab"
                    aria-selected={sel.id === c.id}
                    aria-label={`${c.data.bank} ${c.data.name}`}
                    className="carousel-dot flex h-11 min-w-11 items-center justify-center rounded-full"
                    onClick={() => {
                      setSelectedId(c.id);
                      carouselRef.current
                        ?.querySelector(`[data-card-id="${c.id}"]`)
                        ?.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth", inline: "center", block: "nearest" });
                    }}>
                    <span aria-hidden className={`carousel-dot-mark block h-2 rounded-full ${sel.id === c.id ? "w-7 bg-[linear-gradient(90deg,#111111,#2B2B2B)]" : "w-2 bg-[var(--border-strong)]"}`} />
                  </button>
                ))}
              </div>
            )}
            <div className="mt-4 grid gap-4 md:grid-cols-3">
              <div>
                <p className={labelCls}>Benefits</p>
                <ul className="space-y-1 text-sm text-[var(--dim)]">
                  {Number(d.baseRewardPercent) > 0
                    ? <li>{d.baseRewardPercent}% everyday rewards (entered by you)</li>
                    : <li>No everyday reward rate entered</li>}
                  <li>{cardPoints(d).toLocaleString("en-IN")} reward points
                    {Number(d.rewardRate) > 0 ? ` ≈ ${money(pointsValue(cardPoints(d), Number(d.rewardRate)), ctx.cur, ctx.hideBal)}` : ""}</li>
                  <li>Annual fee: {Number(d.annualFee) > 0 ? money(d.annualFee, ctx.cur) : ctx.t("notVerified")}</li>
                  {Number(d.creditLimit) > 0 && (
                    <li>Credit limit: {money(d.creditUsed ?? 0, ctx.cur, ctx.hideBal)} / {money(d.creditLimit, ctx.cur, ctx.hideBal)} used</li>
                  )}
                  {d.upiLinked === true && <li>UPI-linked (marked by you)</li>}
                </ul>
              </div>
              <div>
                <p className={labelCls}>
                  {ctx.t("offersForThisCard")} ({matched.length} {ctx.t("verified").toLowerCase()}
                  {linkedSaved.length > 0 ? ` · ${linkedSaved.length} saved` : ""})
                </p>
                {matched.length + linkedSaved.length === 0
                  ? <p className="text-sm text-[var(--dim)]">No live offers match this card right now.</p>
                  : (
                    <ul className="space-y-1.5 text-sm text-[var(--dim)]">
                      {matched.slice(0, 3).map((o) => (
                        <li key={o.id} className="brand-row flex items-start gap-2.5 py-0.5">
                          <BrandBadge name={o.merchant} kind="merchant" brands={ctx.brands} showName={false} />
                          <span className="brand-row-text min-w-0 flex-1">{o.merchant} — {o.title}</span>
                        </li>
                      ))}
                      {linkedSaved.slice(0, 2).map((o) => (
                        <li key={o.id} className="brand-row flex items-start gap-2.5 py-0.5">
                          <BrandBadge name={String(o.data.merchant)} kind="merchant" brands={ctx.brands} showName={false} />
                          <span className="brand-row-text min-w-0 flex-1">{o.data.merchant} — {o.data.title} (saved)</span>
                        </li>
                      ))}
                    </ul>
                  )}
              </div>
              <div>
                <p className={labelCls}>{ctx.t("paymentHistory")}</p>
                {history.length === 0
                  ? <p className="text-sm text-[var(--dim)]">{ctx.t("noPaymentHistory")}</p>
                  : (
                    <ul className="space-y-1 text-sm text-[var(--dim)]">
                      {history.map((h) => (
                        <li key={h.id} className="flex flex-wrap justify-between gap-2">
                          <span className="break-words [overflow-wrap:anywhere]">{h.data.merchant || h.data.category} · {fmtDate(h.data.date)}</span>
                          <span className="shrink-0 font-semibold text-[var(--good)]">+{money(Number(h.data.amount ?? 0), ctx.cur, ctx.hideBal)}</span>
                        </li>
                      ))}
                    </ul>
                  )}
              </div>
            </div>
          </section>
        );
      })()}
      <p className="text-center text-xs text-[var(--dim)]">{ctx.t("illustrativeNote")}</p>
      {live && (
        <Sheet title={`${live.data.bank} ${live.data.name}`} onClose={() => setDetail(null)} wide>
          <CardDetail rec={live} ctx={ctx} onClose={() => setDetail(null)} />
        </Sheet>
      )}
      {showCompare && compare.length === 2 && (
        <Sheet title="Compare cards" onClose={() => setShowCompare(false)} wide>
          <div className="mb-4 grid grid-cols-1 gap-3 min-[400px]:grid-cols-2">
            {compare.map((id) => {
              const c = ctx.cards.find((x) => x.id === id);
              return c ? <CardTile key={id} rec={c} ctx={ctx} size="md" /> : null;
            })}
          </div>
          <div className="insights-table-wrap max-w-full overflow-x-auto rounded-[20px] border border-[var(--border)]">
            <table className="table-pro w-full">
              <thead><tr><th className="p-2 text-left text-[var(--dim)]"> </th>
                {compare.map((id) => { const c = ctx.cards.find((x) => x.id === id); return <th key={id} className="p-2 text-left text-[var(--text)]">{c?.data.nickname ? `${c.data.nickname} · ` : ""}{c?.data.bank} {c?.data.name}</th>; })}
              </tr></thead>
              <tbody>
                {([
                  ["Type", (d: D) => d.type], ["Network", (d: D) => d.network],
                  ["Annual fee", (d: D) => Number(d.annualFee) > 0 ? money(d.annualFee, ctx.cur) : "Not verified"],
                  ["Everyday rewards", (d: D) => d.baseRewardPercent ? `${d.baseRewardPercent}%` : "—"],
                  ["Reward points", (d: D) => cardPoints(d).toLocaleString("en-IN")],
                  ["Credit limit", (d: D) => d.creditLimit ? money(d.creditLimit, ctx.cur, ctx.hideBal) : "—"],
                  ["Verified offers matching", (d: D) => String(matchedOffersForCard(ctx.allCatalogue, d).length)],
                  ["Saved offers linked", (_d: D, id: string) => String(ctx.offers.filter((o) => (o.data.cardIds ?? []).includes(id) && o.data.status === "active").length)],
                  ["Saved so far", (_d: D, id: string) => money(ctx.savings.filter((s) => s.data.cardId === id).reduce((a, s) => a + Number(s.data.amount ?? 0), 0), ctx.cur, ctx.hideBal)],
                ] as [string, (d: D, id: string) => string][]).map(([label, fn]) => (
                  <tr key={label} className="border-t border-[var(--border)]">
                    <td className="p-2 font-semibold text-[var(--dim)]">{label}</td>
                    {compare.map((id) => { const c = ctx.cards.find((x) => x.id === id); return <td key={id} className="p-2 text-[var(--text)]">{c ? fn(c.data, id) : "—"}</td>; })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-xs text-[var(--dim)]">{ctx.t("illustrativeNote")}</p>
        </Sheet>
      )}
    </div>
  );
}

function CardDetail({ rec, ctx, onClose }: { rec: Rec; ctx: AppCtx; onClose: () => void }) {
  const d = rec.data;
  const linked = ctx.offers.filter((o) => (o.data.cardIds ?? []).includes(rec.id) && o.data.status === "active");
  const matched = matchedOffersForCard(ctx.allCatalogue, d);
  const [photo, setPhoto] = useState<string | null>(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const accountKey = photoAccountKey(ctx);
  useEffect(() => {
    let alive = true;
    loadCardPhoto(accountKey, rec.id).then((v) => { if (alive) setPhoto(v); }).catch(() => undefined);
    return () => { alive = false; };
  }, [accountKey, rec.id]);
  const exportInput = {
    design: designForUserCard(d), bank: String(d.bank ?? ""), name: String(d.name ?? ""),
    network: String(d.network ?? "Visa"), type: String(d.type ?? "Credit"),
    last4: String(d.last4 ?? ""), expiry: String(d.expiry ?? ""),
    nickname: String(d.nickname ?? ""), hideDetails: !!ctx.settings.hideCardDetails,
  };
  const actions = (
    <div className="flex flex-wrap gap-2">
      <button type="button" className={btnGhost} onClick={() => { ctx.openForm("card", rec); onClose(); }}><Pencil size={16} /> Edit</button>
      <button type="button" className={btnGhost} onClick={() => { ctx.save("card", rec.id, { ...d, archived: !d.archived }); ctx.toast(d.archived ? "Card unarchived" : "Card archived"); onClose(); }}>
        {d.archived ? "Unarchive" : "Archive"}
      </button>
      <button type="button" className={btnGhost} onClick={() => { ctx.remove(rec); onClose(); }}><Trash2 size={16} /> Delete</button>
    </div>
  );
  return (
    <div className="min-w-0 space-y-5 text-[var(--text)]">
      {actions}
      {d.nickname && (
        <p className="text-center text-base font-bold text-[var(--text)]">
          {d.nickname} <span className="font-medium text-[var(--dim)]">· {d.bank} {d.name}</span>
        </p>
      )}
      <div className="flex flex-col items-center gap-2">
        <CardTile rec={rec} ctx={ctx} size="lg" flippable onOffers={onClose} />
        <p className="text-center text-xs text-[var(--dim)]">{ctx.t("illustrativeNote")}</p>
      </div>
      <div className={`${cardCls} space-y-3 p-4`}>
        <p className="font-bold text-[var(--text)]">{ctx.t("uploadCardPhoto")}</p>
        <p className="text-sm text-[var(--dim)]">
          Optional and private: the photo is downscaled and the number area is blurred on this
          device before storing, kept only in this browser for your account — never synced,
          exported or shared. Upload the front only, never the CVV side.
        </p>
        <div className="flex flex-wrap gap-2">
          <label className={`${btnGhost} cursor-pointer`}>
            <ImagePlus size={16} /> {photo ? "Replace photo" : ctx.t("uploadCardPhoto")}
            <input type="file" accept="image/*" className="sr-only" aria-label={ctx.t("uploadCardPhoto")}
              disabled={photoBusy}
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (!file) return;
                setPhotoBusy(true);
                try {
                  setPhoto(await saveCardPhoto(accountKey, rec.id, file));
                  ctx.toast("Card photo saved privately on this device");
                } catch { ctx.toast("Could not process that photo"); }
                setPhotoBusy(false);
              }} />
          </label>
          {photo && (
            <button type="button" className={btnGhost} onClick={async () => {
              await deleteCardPhoto(accountKey, rec.id);
              setPhoto(null);
              ctx.toast("Card photo removed");
            }}><Trash2 size={16} /> {ctx.t("removePhoto")}</button>
          )}
          <button type="button" className={btnGhost} onClick={async () => {
            try { const { downloadCardPng } = await import("../lib/cardExport"); await downloadCardPng(exportInput); ctx.toast("Card image downloaded (digits masked)"); }
            catch { ctx.toast("PNG export failed"); }
          }}><Download size={16} /> {ctx.t("exportPng")}</button>
          <button type="button" className={btnGhost} onClick={async () => {
            try {
              const { shareCardPng } = await import("../lib/cardExport");
              const how = await shareCardPng(exportInput);
              ctx.toast(how === "shared" ? "Card image shared (digits masked)" : "Card image downloaded (digits masked)");
            } catch { /* user cancelled share */ }
          }}><Share2 size={16} /> {ctx.t("shareImage")}</button>
        </div>
      </div>
      <div className="grid grid-cols-1 gap-3 text-sm min-[400px]:grid-cols-2">
        <div className={`${cardCls} p-4`}><p className="text-[var(--dim)]">Reward points</p><p className="text-xl font-extrabold text-[var(--text)]">{cardPoints(d).toLocaleString("en-IN")}</p>{Number(d.rewardRate) > 0 && <p className="text-sm text-[var(--dim)]">≈ {money(pointsValue(cardPoints(d), Number(d.rewardRate)), ctx.cur, ctx.hideBal)} at your ₹{d.rewardRate}/point</p>}</div>
        <div className={`${cardCls} p-4`}><p className="text-[var(--dim)]">Annual fee</p><p className="text-xl font-extrabold text-[var(--text)]">{Number(d.annualFee) > 0 ? money(d.annualFee, ctx.cur) : ctx.t("notVerified")}</p>{!(Number(d.annualFee) > 0) && <p className="text-sm text-[var(--dim)]">Not stated — add it when editing if your bank charges one.</p>}</div>
        {d.type === "Credit" && (
          <>
            <div className={`${cardCls} p-4`}><p className="text-[var(--dim)]">Billing date</p><p className="font-bold text-[var(--text)]">{d.billingDay ? `Day ${d.billingDay} of month` : "Not entered"}</p>
              <p className="mt-1 text-[var(--dim)]">Payment due</p><p className="font-bold text-[var(--text)]">{d.dueDayEntered && d.dueDay ? `Day ${d.dueDay} of month` : "Not entered"}</p></div>
            <div className={`${cardCls} p-4`}>
              <p className="text-[var(--dim)]">Credit limit used</p>
              <p className="font-bold text-[var(--text)]">{money(d.creditUsed ?? 0, ctx.cur, ctx.hideBal)} / {money(d.creditLimit ?? 0, ctx.cur, ctx.hideBal)}</p>
              <div className="mt-2"><Progress value={d.creditUsed ?? 0} max={d.creditLimit ?? 1} color={d.creditLimit && d.creditUsed / d.creditLimit > 0.7 ? "#C93A2E" : "#111111"} /></div>
            </div>
          </>
        )}
      </div>
      {d.feeWaiverTarget > 0 && (
        <div className={`${cardCls} p-4`}>
          <p className="font-bold text-[var(--text)]">Annual fee waiver progress</p>
          <p className="text-sm text-[var(--dim)]">
            {d.feeWaiverSpent >= d.feeWaiverTarget
              ? "Target reached — the annual fee should be waived."
              : `Spend ${money(d.feeWaiverTarget - d.feeWaiverSpent, ctx.cur, ctx.hideBal)} more to waive the ${money(d.annualFee, ctx.cur)} fee.`}
          </p>
          <div className="mt-2"><Progress value={d.feeWaiverSpent} max={d.feeWaiverTarget} color="#007A5E" /></div>
        </div>
      )}
      <div className={`${cardCls} p-4`}>
          <p className="mb-1 flex flex-wrap items-center gap-2 font-bold text-[var(--text)]">
            Card benefits
            <span className={`${chipCls} bg-amber-500/15 text-[#9A6200]`}>{ctx.t("notVerified")}</span>
          </p>
          <p className="mb-2 text-sm text-[var(--dim)]">
            {d.starter ? "Sample / popular card — benefits are not verified yet. " : ""}
            Anything you entered yourself (everyday rewards %, points, fee) is shown as entered and
            is not checked against your bank. Verified offers for this card are listed below.
          </p>
          {Number(d.baseRewardPercent) > 0 && <p className="text-sm text-[var(--text)]">Everyday rewards: {d.baseRewardPercent}% <span className="text-[var(--dim)]">(entered by you)</span></p>}
          {(d.benefits ?? []).length === 0 && !(Number(d.baseRewardPercent) > 0) && (
            <p className="text-sm text-[var(--dim)]">No benefits entered for this card.</p>
          )}
          {(d.benefits as D[]).map((b, i) => (
            <div key={i} className="py-2">
              <div className="flex flex-wrap justify-between gap-2 text-sm"><span className="text-[var(--text)]">{b.label}</span>
                <span className="font-semibold text-[var(--dim)]">{b.total - b.used} of {b.total} left</span></div>
              <div className="mt-1"><Progress value={b.total - b.used} max={b.total} color="#2B2B2B" /></div>
            </div>
          ))}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="font-bold text-[var(--text)]">
          {ctx.t("verified")} offers for this card ({matched.length})
          <span className={`${chipCls} ml-2 bg-[#007A5E]/10 text-[var(--good)] ring-1 ring-inset ring-[#007A5E]/30`}><BadgeCheck size={14} /> {ctx.t("verified")}</span>
        </p>
        <span className="flex items-center gap-2 text-sm text-[var(--dim)]">
          {cardIsExpired(rec) ? ctx.t("expiredCard") : d.inactive ? ctx.t("inactive") : ctx.t("active")}
          <Toggle label={`${d.inactive ? "Activate" : "Deactivate"} this card`} checked={!d.inactive}
            onChange={(v) => { ctx.save("card", rec.id, { ...d, inactive: !v }); ctx.toast(v ? "Card activated" : "Card deactivated — excluded from finder & matching"); }} />
        </span>
      </div>
      {(["card", "bank", "network"] as const).map((scope) => {
        const scoped = matched.filter((o) => o.scope === scope);
        if (scoped.length === 0) return null;
        const heading = scope === "card" ? `Offers for this card (${scoped.length})`
          : scope === "bank" ? `Bank-wide offers (${scoped.length})` : `Network-wide offers (${scoped.length})`;
        return (
          <div key={scope}>
            <p className="mb-2 font-bold text-[var(--text)]">{heading}</p>
            <div className="space-y-3">{scoped.map((o, i) => <CatalogueCard key={o.id} offer={o} ctx={ctx} index={i} />)}</div>
          </div>
        );
      })}
      {matched.length === 0 && (
        <p className="text-sm text-[var(--dim)]">No live catalogue offers match this card/bank/network right now. The catalogue was verified on {fmtDate(latestCatalogueVerifiedOn(ctx.allCatalogue))} — suggest an offer from the Offers tab if you spot one.</p>
      )}
      <div>
        <p className="mb-2 font-bold text-[var(--text)]">Your saved offers linked to this card ({linked.length})</p>
        <div className="space-y-3">
          {linked.length === 0 && <p className="text-sm text-[var(--dim)]">None yet — save a verified offer above, or add your own.</p>}
          {linked.map((o, i) => <OfferCard key={o.id} rec={o} ctx={ctx} index={i} />)}
        </div>
      </div>
      {actions}
    </div>
  );
}

/* ------------------------------------------------------------------ offers */
