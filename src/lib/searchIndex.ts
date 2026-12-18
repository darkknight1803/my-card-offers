// Global search index (Phase 3) — pure, built on demand when the command
// palette opens (never at app start). Covers the user's cards, saved
// offers, gift cards, coupons, benefits, plus catalogue offers, catalog
// cards, banks/issuers, merchants and categories. Gift/coupon CODES are
// deliberately not indexed (searching a code should not surface secrets).

export type SearchKind =
  | "card" | "catalog-card" | "bank" | "merchant" | "offer"
  | "saved-offer" | "gift" | "coupon" | "benefit" | "category";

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
  catalogCards: { id: string; bank: string; name: string; type: string; networks: string[] }[];
  banks: string[];
  categories: string[];
}

const clean = (v: any) => String(v ?? "").trim();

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
      sub: `Your card · ${clean(d.type)} ${clean(d.network)}${/^\d{4}$/.test(clean(d.last4)) ? ` · •• ${d.last4}` : ""}`,
      keywords: `${d.bank} ${d.name} ${d.network} ${d.type} ${d.last4 ?? ""} ${d.nickname ?? ""}`,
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
    push({
      id: w.id, kind: isGift ? "gift" : "coupon", recordId: w.id,
      target: isGift ? "gift" : "coupons",
      title: clean(d.brand),
      sub: `${isGift ? "Gift card" : "Coupon"} · ${clean(d.category)}`,
      keywords: `${d.brand} ${d.category} ${isGift ? "gift card" : "coupon voucher"}`,
    });
  }

  const merchants = new Set<string>();
  for (const o of input.catalogue ?? []) {
    merchants.add(o.merchant);
    push({
      id: o.id, kind: "offer", target: "allOffers",
      title: o.merchant,
      sub: `Verified offer · ${o.issuer} · ${o.title}`,
      keywords: `${o.merchant} ${o.title} ${o.issuer} ${o.category} ${o.eligibleCards} offer deal`,
    });
  }
  for (const m of merchants) {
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
      sub: `Card catalog · ${c.type} · ${c.networks.join("/")}`,
      keywords: `${c.bank} ${c.name} ${c.type} ${c.networks.join(" ")} card`,
    });
  }

  for (const bank of input.banks ?? []) {
    push({
      id: `bank-${bank.toLowerCase()}`, kind: "bank", target: "bankOffers",
      title: bank, sub: "Bank · offers & cards",
      keywords: `${bank} bank offers cards`,
    });
  }

  for (const category of input.categories ?? []) {
    push({
      id: `category-${category.toLowerCase()}`, kind: "category", target: "allOffers",
      title: category, sub: "Category · offers",
      keywords: `${category} category offers deals`,
    });
  }

  return out;
}

const KIND_BOOST: Record<SearchKind, number> = {
  card: 30, "saved-offer": 26, gift: 24, coupon: 24, offer: 20,
  merchant: 16, bank: 14, benefit: 12, category: 10, "catalog-card": 6,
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
  return scored
    .sort((a, b) => b.score - a.score || a.e.title.localeCompare(b.e.title))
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
