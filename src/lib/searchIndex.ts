// Global search index (Phase 3) — pure, built on demand when the command
// palette opens (never at app start). Covers the user's cards, saved
// offers, gift cards, coupons, benefits, plus catalogue offers, catalog
// cards, banks/issuers, merchants and categories. Gift/coupon CODES are
// deliberately not indexed (searching a code should not surface secrets).

export type SearchKind =
  | "card" | "catalog-card" | "bank" | "merchant" | "offer"
  | "saved-offer" | "gift" | "coupon" | "voucher" | "benefit" | "category" | "assistant" | "feature";

export interface SearchEntry {
  id: string;
  kind: SearchKind;
  title: string;
  sub: string;
  keywords: string;
  /** App navigation target (NavTarget in App.tsx). */
  target: string;
  /** Record id when the result opens a specific record. */
  recordId?: string;
  /** Hash route for feature/section entries (route-reachability QA). */
  route?: string;
}

interface RecLike { id: string; kind: string; data: Record<string, any> }

export interface SearchIndexInput {
  cards: RecLike[];
  savedOffers: RecLike[];
  wallet: RecLike[];
  catalogue: {
    id: string; merchant: string; title: string; issuer: string;
    category: string; eligibleCards: string;
  }[];
  catalogCards: { id: string; bank: string; name: string; type: string; networks: string[]; placeholder?: boolean }[];
  banks: string[];
  categories: string[];
  /** Hide-card-details privacy setting: last-4 neither shown nor indexed. */
  hideCardDetails?: boolean;
}

const clean = (v: any) => String(v ?? "").trim();


/** Canonical section catalogue for global search + route-reachability QA.
 *  `route` is the primary hash; aliases (dashboard, rewards…)
 *  resolve to the same screen and are covered in qa-check. */
export const FEATURE_SEARCH_ENTRIES: Omit<SearchEntry, "kind">[] = [
  { id: "feat-home", route: "home", target: "dashboard", title: "Home — Dashboard", sub: "Section · summary, wallet, best deals", keywords: "home dashboard overview summary" },
  { id: "feat-cards", route: "cards", target: "cards", title: "My Cards", sub: "Section · your credit and debit cards", keywords: "cards wallet credit debit my cards add card" },
  { id: "feat-offers", route: "offers", target: "allOffers", title: "Verified Offers", sub: "Section · all verified offers", keywords: "offers deals discounts verified catalogue all offers" },
  { id: "feat-saved-offers", route: "saved-offers", target: "savedOffers", title: "Saved Offers — My Offers", sub: "Section · offers you saved", keywords: "saved offers my offers personal saved" },
  { id: "feat-bank-offers", route: "bank-offers", target: "bankOffers", title: "Bank Offers", sub: "Section · offers by bank", keywords: "bank offers issuer" },
  { id: "feat-shopping-offers", route: "shopping-offers", target: "shoppingOffers", title: "Shopping Offers", sub: "Section · shopping category offers", keywords: "shopping offers category" },
  { id: "feat-merchant-offers", route: "merchant-offers", target: "merchantOffers", title: "Merchant Offers", sub: "Section · offers by merchant", keywords: "merchant offers brand" },
  { id: "feat-wallet", route: "wallet", target: "gift", title: "Gift Cards Wallet", sub: "Section · gift card balances", keywords: "gift cards wallet balance" },
  { id: "feat-coupons", route: "coupons", target: "coupons", title: "Coupons", sub: "Section · coupon codes", keywords: "coupons codes promo discount codes" },
  { id: "feat-vouchers", route: "vouchers", target: "vouchers", title: "Vouchers", sub: "Section · prepaid vouchers and e-vouchers", keywords: "vouchers voucher e-voucher evoucher prepaid stored value" },
  { id: "feat-wallet-history", route: "wallet-history", target: "walletHistory", title: "Wallet History — Used / Expired", sub: "Section · finished gift cards and coupons", keywords: "wallet history used expired" },
  { id: "feat-tools", route: "tools", target: "finder", title: "Money Tools", sub: "Section · finder, EMI, points, insights", keywords: "tools money tools calculator" },
  { id: "feat-finder", route: "finder", target: "finder", title: "Best Card Finder", sub: "Tool · which card to pay with", keywords: "best card finder which card pay smartest payment" },
  { id: "feat-emi", route: "emi", target: "emi", title: "EMI Calculator", sub: "Tool · true cost of EMI", keywords: "emi calculator interest instalment installment loan" },
  { id: "feat-points", route: "points", target: "points", title: "Reward Points", sub: "Tool · points value calculator", keywords: "reward points rewards calculator value" },
  { id: "feat-insights", route: "insights", target: "insights", title: "Card Insights", sub: "Section · comparison, milestones, benefits", keywords: "insights card insights comparison milestones subscriptions lounge insurance spend controls" },
  { id: "feat-compare", route: "compare", target: "insights", title: "Card Comparison", sub: "Insights · compare your cards", keywords: "compare comparison cards versus" },
  { id: "feat-milestones", route: "milestones", target: "insights", title: "Savings Milestones", sub: "Insights · realised savings milestones", keywords: "milestones savings milestone tracker" },
  { id: "feat-subscriptions", route: "subscriptions", target: "insights", title: "Subscriptions & Expiring Value", sub: "Insights · expiring gift cards and coupons", keywords: "subscriptions expiring value renewals" },
  { id: "feat-lounge", route: "lounge", target: "insights", title: "Lounge Benefits", sub: "Insights · verified lounge offers", keywords: "lounge airport access benefits" },
  { id: "feat-insurance", route: "insurance", target: "insights", title: "Insurance Benefits", sub: "Insights · verified insurance offers", keywords: "insurance protection benefits" },
  { id: "feat-spend-controls", route: "spend-controls", target: "insights", title: "Spend Controls", sub: "Insights · local budget preferences", keywords: "spend controls limits budget caps" },
  { id: "feat-analytics", route: "analytics", target: "analytics", title: "Savings Analytics", sub: "Section · savings journey and transactions", keywords: "analytics savings journey transactions history cashback statistics" },
  { id: "feat-transactions", route: "transactions", target: "transactions", title: "Transactions", sub: "Analytics · savings and cashback history", keywords: "transactions history savings cashback payments" },
  { id: "feat-notifications", route: "profile", target: "notifications", title: "Notifications & Reminders", sub: "Expiry and bill reminders", keywords: "notifications reminders alerts expiry bills" },
  { id: "feat-family", route: "family", target: "family", title: "Family Profiles", sub: "Profile · family members and shared wallet", keywords: "family profiles members shared" },
  { id: "feat-profile", route: "profile", target: "profile", title: "Profile & Settings", sub: "Section · account, privacy, language, theme", keywords: "profile settings account privacy language theme hindi" },
  { id: "feat-help", route: "help", target: "help", title: "Help & Support", sub: "Section · how the app works", keywords: "help support faq guide" },
  { id: "feat-admin", route: "admin", target: "admin", title: "Admin", sub: "Section · catalogue, moderation, research (admins only)", keywords: "admin moderation research catalogue management" },
  { id: "feat-assistant-route", route: "offer-assistant", target: "offerAssistant", title: "My AI Offers — Personal & Community", sub: "Offer Assistant · personal offers and submissions", keywords: "my ai offers personal offers community submissions moderation import history" },
];

export function buildSearchIndex(input: SearchIndexInput): SearchEntry[] {
  const out: SearchEntry[] = [];
  const seen = new Set<string>();
  const push = (e: SearchEntry) => {
    const key = `${e.kind}:${e.id}`;
    if (seen.has(key) || !e.title) return;
    seen.add(key);
    out.push(e);
  };

  for (const c of input.cards ?? []) {
    const d = c.data;
    push({
      id: c.id, kind: "card", recordId: c.id, target: "cards",
      title: `${clean(d.bank)} ${clean(d.name)}`.trim(),
      sub: `Your card · ${clean(d.type)} ${clean(d.network)}${!input.hideCardDetails && /^\d{4}$/.test(clean(d.last4)) ? ` · •• ${d.last4}` : ""}`,
      keywords: `${d.bank} ${d.name} ${d.network} ${d.type} ${input.hideCardDetails ? "" : d.last4 ?? ""} ${d.nickname ?? ""}`,
    });
    // Benefits entered on the card are searchable too.
    const benefits: any[] = Array.isArray(d.benefits) ? d.benefits : [];
    benefits.forEach((b, i) => {
      if (!b?.label) return;
      push({
        id: `${c.id}-benefit-${i}`, kind: "benefit", recordId: c.id, target: "cards",
        title: clean(b.label),
        sub: `Benefit · ${clean(d.bank)} ${clean(d.name)}`,
        keywords: `${b.label} benefit ${d.bank} ${d.name}`,
      });
    });
    if (Number(d.baseRewardPercent) > 0) {
      push({
        id: `${c.id}-rewards`, kind: "benefit", recordId: c.id, target: "points",
        title: `${d.baseRewardPercent}% everyday rewards`,
        sub: `Benefit · ${clean(d.bank)} ${clean(d.name)} (entered by you)`,
        keywords: `cashback rewards percent benefit ${d.bank} ${d.name}`,
      });
    }
  }

  for (const o of input.savedOffers ?? []) {
    const d = o.data;
    push({
      id: o.id, kind: "saved-offer", recordId: o.id, target: "savedOffers",
      title: clean(d.merchant),
      sub: `Saved offer · ${clean(d.title)}`,
      keywords: `${d.merchant} ${d.title} ${d.category} ${d.bank ?? ""} offer`,
    });
  }

  for (const w of input.wallet ?? []) {
    const d = w.data;
    const isGift = d.kind2 === "gift";
    const isVoucher = d.kind2 === "voucher";
    push({
      id: w.id, kind: isGift ? "gift" : isVoucher ? "voucher" : "coupon", recordId: w.id,
      target: isGift ? "gift" : isVoucher ? "vouchers" : "coupons",
      title: clean(d.brand),
      sub: `${isGift ? "Gift card" : isVoucher ? "Voucher" : "Coupon"} · ${clean(d.category)}`,
      keywords: `${d.brand} ${d.category} ${isGift ? "gift card" : isVoucher ? "voucher e-voucher" : "coupon"}`,
    });
  }


  // Every app section/feature is searchable by name (discoverability audit):
  // insights, milestones, gift cards, coupons, EMI, points, analytics,
  // admin, help, wallet history etc. must never be hash-only orphans.
  for (const f of FEATURE_SEARCH_ENTRIES) push({ ...f, kind: "feature" });

  // My Card AI entry point — discoverable via "ai", "offer assistant",
  // "import screenshot" etc. in global search (discoverability fix).
  push({
    id: "offer-assistant", kind: "assistant", target: "offerAssistant",
    title: "My Card AI — Add offer with AI",
    sub: "Offer Assistant · screenshot, URL, PDF or text",
    keywords: "ai offer assistant import screenshot pdf url paste extract add offer my card ai chat personal community",
  });

  // Duplicate catalogue rows (same id, or exact content under another
  // id) and case-variant merchants index once — search must not list
  // the same offer/merchant twice.
  const merchants = new Map<string, string>();
  const seenOffers = new Set<string>();
  for (const o of input.catalogue ?? []) {
    const mKey = clean(o.merchant).toLowerCase().replace(/[^a-z0-9]+/g, "");
    if (mKey && !merchants.has(mKey)) merchants.set(mKey, o.merchant);
    const exact = [o.merchant, o.issuer, o.title, o.category]
      .join("|").toLowerCase().replace(/\s+/g, " ");
    if (seenOffers.has(exact)) continue;
    seenOffers.add(exact);
    push({
      id: o.id, kind: "offer", target: "allOffers",
      title: o.merchant,
      sub: `Verified offer · ${o.issuer} · ${o.title}`,
      keywords: `${o.merchant} ${o.title} ${o.issuer} ${o.category} ${o.eligibleCards} offer deal`,
    });
  }
  for (const m of merchants.values()) {
    push({
      id: `merchant-${m.toLowerCase()}`, kind: "merchant", target: "merchantOffers",
      title: m, sub: "Merchant · verified offers",
      keywords: `${m} merchant offers deals`,
    });
  }

  for (const c of input.catalogCards ?? []) {
    push({
      id: c.id, kind: "catalog-card", target: "cards",
      title: `${c.bank} ${c.name}`,
      sub: `Card catalog · ${c.type} · ${c.networks.join("/")}${c.placeholder ? " · generic tier (not a named card)" : ""}`,
      keywords: `${c.bank} ${c.name} ${c.type} ${c.networks.join(" ")} card`,
    });
  }

  const CANON_BANK: Record<string, string> = {
    hsbc: "HSBC", "hsbc india": "HSBC", "hsbc bank": "HSBC",
    yes: "YES Bank", "yes bank": "YES Bank",
    "american express india": "American Express", amex: "American Express",
    "standard chartered india": "Standard Chartered",
    "dbs bank india": "DBS Bank", bobcard: "Bank of Baroda", bob: "Bank of Baroda",
    hdfc: "HDFC Bank", icici: "ICICI Bank", axis: "Axis Bank",
    kotak: "Kotak Mahindra Bank", "kotak bank": "Kotak Mahindra Bank",
    idfc: "IDFC FIRST Bank", "idfc first": "IDFC FIRST Bank",
    pnb: "Punjab National Bank", "state bank of india": "SBI",
  };
  const seenBanks = new Set<string>();
  for (const rawBank of input.banks ?? []) {
    for (const part of String(rawBank).split("/")) {
      const name = CANON_BANK[clean(part).toLowerCase()] ?? clean(part);
      const key = name.toLowerCase();
      if (!name || key === "all banks" || seenBanks.has(key)) continue;
      seenBanks.add(key);
      push({
        id: `bank-${key}`, kind: "bank", target: "bankOffers",
        title: name, sub: "Bank · offers & cards",
        keywords: `${name} ${rawBank} bank offers cards`,
      });
    }
  }

  const seenCategories = new Set<string>();
  for (const category of input.categories ?? []) {
    const key = clean(category).toLowerCase();
    if (!key || seenCategories.has(key)) continue;
    seenCategories.add(key);
    push({
      id: `category-${key}`, kind: "category", target: "allOffers",
      title: category, sub: "Category · offers",
      keywords: `${category} category offers deals`,
    });
  }

  return out;
}

const KIND_BOOST: Record<SearchKind, number> = {
  card: 30, "saved-offer": 26, gift: 24, coupon: 24, offer: 20,
  merchant: 16, bank: 14, benefit: 12, category: 10, "catalog-card": 6, assistant: 28, feature: 26, voucher: 24,
};

/**
 * Ranked instant search: every query token must match title/sub/keywords;
 * title-prefix and whole-word matches rank first, the user's own records
 * rank above catalogue entries.
 */
export function searchIndex(entries: SearchEntry[], query: string, limit = 24): SearchEntry[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const tokens = q.split(/\s+/);
  const scored: { e: SearchEntry; score: number }[] = [];
  for (const e of entries) {
    const title = e.title.toLowerCase();
    const hay = `${title} ${e.sub.toLowerCase()} ${e.keywords.toLowerCase()}`;
    if (!tokens.every((t) => hay.includes(t))) continue;
    let score = KIND_BOOST[e.kind];
    if (title === q) score += 60;
    else if (title.startsWith(q)) score += 40;
    else if (title.includes(q)) score += 24;
    for (const t of tokens) {
      if (title.split(/\s+/).some((w) => w.startsWith(t))) score += 8;
    }
    scored.push({ e, score });
  }
  const seen = new Set<string>();
  return scored
    .sort((a, b) => b.score - a.score || a.e.title.localeCompare(b.e.title))
    .filter(({ e }) => {
      const key = `${e.kind}|${e.title.toLowerCase()}|${e.sub.toLowerCase()}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, limit)
    .map(({ e }) => e);
}

/** Empty-query suggestions: favourite merchants, then live merchants/categories. */
export function searchSuggestions(
  entries: SearchEntry[],
  favouriteMerchants: string[] = [],
  limit = 8,
): string[] {
  const out: string[] = [];
  const add = (s: string) => {
    if (s && !out.some((x) => x.toLowerCase() === s.toLowerCase())) out.push(s);
  };
  favouriteMerchants.forEach(add);
  entries.filter((e) => e.kind === "merchant").slice(0, 4).forEach((e) => add(e.title));
  entries.filter((e) => e.kind === "category").slice(0, 4).forEach((e) => add(e.title));
  return out.slice(0, limit);
}
