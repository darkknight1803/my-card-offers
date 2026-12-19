// Route-level chunk (lazy-loaded from App).
import { BrandOfferCard } from "./Brand";
import { Empty, SwipeRow, btnGhost, btnPrimary, cardCls, chipCls, inputCls, labelCls } from "./ui";
import { latestCatalogueVerifiedOn } from "../data/catalogue";
import { CATEGORIES, fmtDate, money, todayISO } from "../lib/format";
import { daysLeft } from "../lib/logic";
import { filterCatalogueOffers, merchantFilterOptions } from "../lib/offerFilters";
import { BadgeCheck, CalendarDays, ChevronLeft, ChevronRight, Pin, Plus, Search, Sparkles, Ticket } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { cardIsActive, liveCatalogueOffers, matchedCatalogueOffers, plural, issuerFilterOptions, issuerMatchesFilter, networkFilterOptions, offerValue, OfferCard, CatalogueCard, type AppCtx, type D, type Rec } from "../App";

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
    setQuery(""); setFIssuer("all"); setFMerchant("all"); setFNetwork("all");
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
    .sort((a, b) => {
    if (discoverSort === "value") return Number(b.maxBenefit ?? b.discountValue) - Number(a.maxBenefit ?? a.discountValue);
    if (discoverSort === "verified") return b.lastVerified.localeCompare(a.lastVerified);
    if (discoverSort === "expiry") return (a.validTill ?? "9999-12-31").localeCompare(b.validTill ?? "9999-12-31");
    const am = matchedIds.has(a.id) ? 0 : 1;
    const bm = matchedIds.has(b.id) ? 0 : 1;
    if (am !== bm) return am - bm;
    return (a.validTill ?? "9999-12-31").localeCompare(b.validTill ?? "9999-12-31");
  }), [query, fIssuer, fCategory, fMerchant, fNetwork, fSourceType, fChannel, fVerification, fExpiry, fCardType, verifiedOnly, discoverSort, matchesOnly, showExpired, ctx.cards, ctx.allCatalogue, matchedIds]);

  const mine = useMemo(() => {
    const list = ctx.offers.filter((o) => {
      const d = o.data;
      if (query && !`${d.merchant} ${d.title} ${d.code} ${(d.tags ?? []).join(" ")}`.toLowerCase().includes(query.toLowerCase())) return false;
      if (fCard !== "all" && !(d.cardIds ?? []).includes(fCard)) return false;
      if (fCategory !== "all" && d.category !== fCategory) return false;
      if (fSource !== "all" && d.source !== fSource) return false;
      if (fStatus !== "all") {
        const st = d.status === "used" ? "used" : (d.expiry && daysLeft(d.expiry) < 0) || d.status === "expired" ? "expired" : "active";
        if (st !== fStatus) return false;
      }
      if (expiringOnly && !(d.expiry && daysLeft(d.expiry) >= 0 && daysLeft(d.expiry) <= 7)) return false;
      return true;
    });
    return [...list].sort((a, b) => {
      if (!!a.data.favorite !== !!b.data.favorite) return a.data.favorite ? -1 : 1;
      if (sort === "value") return Number(b.data.maxBenefit || b.data.discountValue) - Number(a.data.maxBenefit || a.data.discountValue);
      if (sort === "newest") return String(b.data.startDate ?? "").localeCompare(String(a.data.startDate ?? ""));
      return daysLeft(a.data.expiry || null) - daysLeft(b.data.expiry || null);
    });
  }, [ctx.offers, query, fCard, fCategory, fStatus, fSource, expiringOnly, sort]);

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
  const featured = useMemo(() => {
    const seen = new Set<string>();
    return discover.filter((o) => !seen.has(o.id) && seen.add(o.id)).slice(0, 6);
  }, [discover]);
  const featuredIds = new Set(featured.map((o) => o.id));
  const discoverRest = query.trim() ? discover : discover.filter((o) => !featuredIds.has(o.id));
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
    <div className="space-y-4">
      <header className="page-header offers-page-header">
        <h1 className="page-title">{tab === "mine" ? ctx.t("savedOffers")
            : fSourceType === "bank" ? ctx.t("bankOffers")
            : fSourceType === "merchant" ? ctx.t("merchantOffers")
            : fCategory === "Shopping" ? ctx.t("shoppingOffers")
            : ctx.t("offers")}</h1>
        <span className="page-header-actions offers-header-actions">
          <button type="button" className={`${btnGhost} ai-entry-offers min-h-11`} aria-label={ctx.t("aiAssistantOpen")}
            onClick={() => ctx.goView("offerAssistant")}><Sparkles size={16} /> {ctx.t("aiAddOffer")}</button>
          <button type="button" className={`${btnPrimary} min-h-11`} onClick={() => ctx.openForm("offer")}><Plus size={16} /> Add my own</button>
        </span>
      </header>

      <div className="flex rounded-full bg-[var(--surface2)] p-1" role="tablist" aria-label="Offer sections">
        {([["discover", ctx.catalogueLoading ? `${ctx.t("verifiedOffers")} (…)` : `${ctx.t("verifiedOffers")} (${liveCatalogueOffers(ctx.allCatalogue).length} live)`], ["mine", `${ctx.t("myOffers")} (${ctx.offers.length})`]] as const).map(([key, label]) => (
          <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => chooseTab(key)}
            className={`flex-1 rounded-full py-2.5 text-sm font-semibold transition ${tab === key ? "bg-[var(--surface)] text-[var(--text)] shadow" : "text-[var(--dim)]"}`}>
            {label}
          </button>
        ))}
      </div>

      {tab === "discover" && (
        <p className="rounded-2xl bg-[var(--surface2)] px-4 py-3 text-sm text-[var(--text)]">
          <BadgeCheck size={16} className="mr-1 inline text-[var(--good)]" />
          {ctx.catalogueLoading
            ? "Loading verified offers…"
            : ctx.catalogueSource === "supabase"
              ? ctx.t("offersBannerSupabase")
              : ctx.t("offersBannerVerified").replace("{date}", fmtDate(latestCatalogueVerifiedOn(ctx.allCatalogue)))}{" "}
          {ctx.t("offersBannerCurated")}{" "}
          {showExpired ? ctx.t("expiredShownNote") : ctx.t("expiredHiddenNote")}
        </p>
      )}

      {tab === "discover" && !query.trim() && featured.length > 0 && (
        <div className="featured-offer-row no-scrollbar -mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1" aria-label="Featured brand offers">
          {featured.map((o) => (
            <BrandOfferCard key={`feat-${o.id}`} className="featured-offer-card shrink-0 snap-start"
              merchant={o.merchant} headline={o.title}
              discountLabel={offerValue(o as unknown as D)}
              bank={o.issuer} code={o.code || undefined}
              eligibleLabel={o.eligibleCards}
              minSpendLabel={o.minSpend != null ? money(o.minSpend, ctx.cur) : "Not stated"}
              maxBenefitLabel={o.maxBenefit != null ? money(o.maxBenefit, ctx.cur) : "Not stated"}
              channelLabel={o.channel === "offline" || o.offlineOnly ? "Offline" : o.channel === "online" || o.onlineOnly ? "Online" : "Online / offline"}
              expiryLabel={o.validTill ? `${daysLeft(o.validTill)}d left · till ${fmtDate(o.validTill)}` : "No end date stated"}
              verificationLabel={o.verified ? ctx.t("verified") : ctx.t("notVerified")}
              verified={o.verified} brands={ctx.brands} />
          ))}
        </div>
      )}

      <div className="relative">
        <Search size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--dim)]" />
        <input aria-label="Search offers" className={`${inputCls} pl-10`} placeholder="Search merchant, code, bank…" value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>

      {tab === "discover" ? (
        <>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by category">
            {["all", ...CATEGORIES.filter((c) => ctx.allCatalogue.some((o) => o.category === c))].map((c) => (
              <button key={c} type="button" aria-pressed={fCategory === c} onClick={() => chooseCategory(c)}
                className={`${chipCls} m-chip min-h-11 border px-4 ${fCategory === c ? "border-[var(--border-strong)] bg-[var(--accent)]/10 text-[var(--accent)]" : "border-[var(--border)] text-[var(--dim)]"}`}>
                {c === "all" ? "All categories" : c}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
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
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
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
          <div className="flex flex-wrap items-end gap-4">
            <label className="block min-w-[160px]"><span className={labelCls}>Card type</span>
              <select aria-label="Filter by card type" className={inputCls} value={fCardType} onChange={(e) => setFCardType(e.target.value)}>
                <option value="all">Credit + debit</option>
                <option value="Credit">{ctx.t("creditCardsOnly")}</option>
                <option value="Debit">{ctx.t("debitCardsOnly")}</option>
              </select></label>
            <label className="flex min-h-11 items-center gap-2 text-sm font-medium text-[var(--text)]">
              <input type="checkbox" className="h-5 w-5 accent-[var(--accent)]" checked={verifiedOnly} onChange={(e) => setVerifiedOnly(e.target.checked)} />
              {ctx.t("verifiedOnly")}
            </label>
            <label className="flex min-h-11 items-center gap-2 text-sm font-medium text-[var(--text)]">
              <input type="checkbox" className="h-5 w-5 accent-[var(--accent)]" checked={matchesOnly} onChange={(e) => setMatchesOnly(e.target.checked)} />
              Only offers matching my cards
            </label>
            <label className="flex min-h-11 items-center gap-2 text-sm font-medium text-[var(--text)]">
              <input type="checkbox" className="h-5 w-5 shrink-0 accent-[var(--accent)]" checked={showExpired} onChange={(e) => setShowExpired(e.target.checked)} />
              {ctx.t("showExpired")}
            </label>
            <button type="button" className={btnGhost} onClick={() => { setQuery(""); setFIssuer("all"); setFCategory("all"); setFMerchant("all"); setFNetwork("all"); setFSourceType("all"); setFChannel("all"); setFVerification("all"); setFExpiry("all"); setFCardType("all"); setVerifiedOnly(false); setMatchesOnly(false); setShowExpired(false); setDiscoverSort("match"); ctx.setOffersView({ tab: "discover" }); }}>{ctx.t("clearFilters")}</button>
            <button type="button" className={btnGhost} onClick={ctx.openSuggest}><Plus size={16} /> {ctx.t("suggestOffer")}</button>
          </div>
          {ctx.catalogueLoading
            ? <div className="grid gap-3 lg:grid-cols-2" aria-label="Loading verified offers">
                {[1, 2, 3, 4].map((i) => <div key={i} className="skeleton h-36 rounded-[var(--radius)]" />)}
              </div>
            : discover.length === 0
            ? <Empty icon={<Ticket size={24} />} title="No verified offers match" sub={matchesOnly && ctx.cards.length === 0
                ? "Add your card first so offers can match its bank/network."
                : "Try clearing a filter — or check back after the catalogue is re-verified."}
                action={ctx.cards.length === 0
                  ? <button type="button" className={btnPrimary} onClick={() => ctx.openForm("card")}><Plus size={16} /> Add my card</button>
                  : undefined} />
            : <>
                <p className="text-sm text-[var(--dim)]" aria-live="polite">
                  Showing {(query.trim() ? 0 : featured.length) + Math.min(visibleCount, discoverRest.length)} of {discover.length} offers
                  {!query.trim() && featured.length > 0 ? ` (including ${featured.length} featured above)` : ""}
                </p>
                <div className="grid gap-3 lg:grid-cols-2">
                  {discoverRest.slice(0, visibleCount).map((o, i) => <CatalogueCard key={o.id} offer={o} ctx={ctx} index={i} />)}
                </div>
                {visibleCount < discoverRest.length && (
                  <button type="button" className={`${btnGhost} mx-auto flex min-h-11`}
                    onClick={() => setVisibleCount((n) => n + 24)}>
                    Show more offers ({discoverRest.length - visibleCount} remaining)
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
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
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
              <input type="checkbox" className="h-5 w-5 accent-[var(--accent)]" checked={expiringOnly} onChange={(e) => setExpiringOnly(e.target.checked)} />
              Expiring in 7 days only
            </label>
            <button type="button" className={btnGhost} onClick={() => {
              setQuery(""); setFCard("all"); setFCategory("all"); setFStatus("active");
              setFSource("all"); setExpiringOnly(false); setSort("expiry");
              ctx.setOffersView({ tab: "mine" });
            }}>{ctx.t("clearFilters")}</button>
          </div>
          {selectMode && selected.length > 0 && (
            <div className="anim-pop flex flex-wrap items-center gap-2 rounded-2xl border border-[var(--border-strong)]/50 bg-[var(--surface)] px-4 py-3 text-[var(--text)]">
              <span className="font-semibold">{selected.length} selected</span>
              <button type="button" className="rounded-full border border-[var(--border-strong)]/50 px-3 py-1.5 text-sm font-semibold text-[var(--accent)]" onClick={() => bulk("favorite")}>Pin</button>
              <button type="button" className="rounded-full border border-[var(--border-strong)]/50 px-3 py-1.5 text-sm font-semibold text-[var(--accent)]" onClick={() => bulk("used")}>Mark used</button>
              <button type="button" className="rounded-full border border-[var(--border-strong)]/50 px-3 py-1.5 text-sm font-semibold text-[var(--accent)]" onClick={() => bulk("delete")}>Delete</button>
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
                      <OfferCard rec={o} ctx={ctx} index={i} selectable={selectMode} selected={selected.includes(o.id)}
                        onSelect={() => setSelected(selected.includes(o.id) ? selected.filter((x) => x !== o.id) : [...selected, o.id])} />
                    </SwipeRow>
                  ))}
                </div>
              )
          )}
        </>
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
    if (!o.data.expiry) continue;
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
            className={`relative rounded-xl py-2.5 font-medium ${iso === todayISO() ? "bg-[var(--accent)] text-[var(--on-accent)]" : day === iso ? "bg-[var(--surface2)] text-[var(--text)]" : "text-[var(--text)]"}`}>
            {Number(iso.slice(8))}
            {byDay.has(iso) && <span className="absolute bottom-1 left-1/2 h-1.5 w-1.5 -translate-x-1/2 rounded-full bg-[var(--bad)]" />}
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
