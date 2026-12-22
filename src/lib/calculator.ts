// ============================================================================
// Best Card Calculator helpers (pure, testable, no React).
// ----------------------------------------------------------------------------
// The calculator UI lives inside the existing Best Card Finder
// (src/components/Tools.tsx) and reuses its rankPaymentOptions engine
// (src/lib/finder.ts) for all money maths. This module only adds what
// the Finder did not have:
//   * a merchant search index over EVERY merchant we know about —
//     catalogue merchants + the brand registry + wallet brands —
//     searchable by name, alias and category, plus Hinglish category
//     words (khana -> Food, kapde -> Fashion, ...). Popular chips in
//     the UI are shortcuts only; search is never limited to them.
//   * honest merchant states: live offers / only-expired offers /
//     known merchant with no offer / unknown merchant. Nothing here
//     invents an offer; an expired offer is reported as expired.
//   * catalogue-card records for the "Sabse zyada bachat" view, which
//     ranks cards the user may not own. Placeholder pick-list tiers
//     and discontinued cards are excluded so a needed-card label
//     never names a card that is not a real, current product.
// ============================================================================

import {
  canonicalMerchantName, isCatalogueLive, merchantNamesMatch,
  normalizeOfferText, type CatalogueOffer,
} from "../data/catalogue";
import type { BrandEntry } from "../data/brandRegistry";
import type { CatalogCard } from "../data/cardCatalog";

export interface MerchantEntry {
  /** Display name (catalogue spelling wins over registry spelling). */
  name: string;
  /** App category (CATEGORIES in lib/format) when known, else "". */
  category: string;
  aliases: string[];
  liveOffers: number;
  totalOffers: number;
}

export type MerchantSuggestion =
  | { kind: "merchant"; entry: MerchantEntry }
  | { kind: "category"; category: string; matchedWord: string };

/** Hinglish / everyday words -> app category. Keys are normalised. */
export const CATEGORY_WORDS: Record<string, string> = {
  food: "Food", khana: "Food", dining: "Food", restaurant: "Food",
  restaurants: "Food", khanapeena: "Food",
  shopping: "Shopping", shop: "Shopping", online: "Shopping",
  fashion: "Fashion", kapde: "Fashion", kapda: "Fashion", clothes: "Fashion",
  clothing: "Fashion", shoes: "Fashion", jute: "Fashion",
  travel: "Travel", flight: "Travel", flights: "Travel", hotel: "Travel",
  hotels: "Travel", trip: "Travel", ghumna: "Travel", train: "Travel",
  groceries: "Groceries", grocery: "Groceries", kirana: "Groceries",
  rashan: "Groceries", sabzi: "Groceries",
  entertainment: "Entertainment", movie: "Entertainment", movies: "Entertainment",
  cinema: "Entertainment", film: "Entertainment",
  electronics: "Electronics", phone: "Electronics", mobile: "Electronics",
  laptop: "Electronics", gadget: "Electronics", gadgets: "Electronics",
  home: "Home", ghar: "Home", furniture: "Home",
  fuel: "Fuel", petrol: "Fuel", diesel: "Fuel", gas: "Fuel",
  health: "Health", dawai: "Health", medicine: "Health", pharmacy: "Health",
  hospital: "Health",
  bills: "Bills", bill: "Bills", recharge: "Bills", bijli: "Bills",
  subscriptions: "Subscriptions", subscription: "Subscriptions", ott: "Subscriptions",
  education: "Education", padhai: "Education", course: "Education",
  courses: "Education", fees: "Education",
};

/** Registry categories ("Shopping & Electronics") -> app category. */
export function appCategoryOf(raw: string): string {
  const c = normalizeOfferText(raw);
  if (!c) return "";
  for (const [word, cat] of Object.entries(CATEGORY_WORDS)) {
    if (c === word || c.split(/[^a-z]+/).includes(word)) return cat;
  }
  const titled = raw.trim().replace(/\b\w/g, (m) => m.toUpperCase());
  return titled;
}

/**
 * Every merchant the calculator can find: catalogue merchants (live +
 * expired, so an expired-only merchant like Myntra is still findable
 * and can be reported honestly), brand-registry merchants, and the
 * user's wallet brands. Deduped by canonical merchant name.
 */
export function buildMerchantIndex(
  catalogue: CatalogueOffer[],
  brands: BrandEntry[],
  walletBrands: string[],
  today: string,
): MerchantEntry[] {
  const byCanon = new Map<string, MerchantEntry>();
  const ensure = (name: string): MerchantEntry => {
    const canon = canonicalMerchantName(name);
    let entry = byCanon.get(canon);
    if (!entry) {
      entry = { name: name.trim(), category: "", aliases: [], liveOffers: 0, totalOffers: 0 };
      byCanon.set(canon, entry);
    }
    return entry;
  };
  for (const offer of catalogue ?? []) {
    if (!offer?.merchant?.trim()) continue;
    const entry = ensure(offer.merchant);
    entry.name = offer.merchant.trim(); // catalogue spelling wins
    entry.totalOffers += 1;
    if (isCatalogueLive(offer, today)) entry.liveOffers += 1;
    if (!entry.category && offer.category) entry.category = appCategoryOf(offer.category);
  }
  for (const brand of brands ?? []) {
    if (!brand || brand.kind !== "merchant" || brand.active === false) continue;
    const entry = ensure(brand.brandName);
    if (!entry.category && brand.category) entry.category = appCategoryOf(brand.category);
    for (const alias of [brand.displayName, ...(brand.aliases ?? [])]) {
      const a = String(alias ?? "").trim();
      if (a && a.toLowerCase() !== entry.name.toLowerCase()
        && !entry.aliases.some((x) => x.toLowerCase() === a.toLowerCase())) {
        entry.aliases.push(a);
      }
    }
  }
  for (const name of walletBrands ?? []) {
    if (name?.trim()) ensure(name);
  }
  return [...byCanon.values()].sort((a, b) => a.name.localeCompare(b.name));
}

const normQ = (s: string) => normalizeOfferText(s).replace(/[^a-z0-9]+/g, " ").trim();

/**
 * Autocomplete for the merchant box. Matches name, alias and category;
 * a category word (food/khana/flight/...) also yields a category
 * suggestion first, so typing "khana" can rank the whole Food
 * category instead of forcing one merchant.
 */
export function searchMerchants(
  index: MerchantEntry[], query: string, limit = 8,
): MerchantSuggestion[] {
  const q = normQ(query);
  if (!q) return [];
  const out: MerchantSuggestion[] = [];
  const catWord = Object.keys(CATEGORY_WORDS).find(
    (w) => w === q || (q.length >= 3 && w.startsWith(q)),
  );
  if (catWord) {
    out.push({ kind: "category", category: CATEGORY_WORDS[catWord]!, matchedWord: catWord });
  }
  const scored: { entry: MerchantEntry; score: number }[] = [];
  for (const entry of index) {
    const names = [entry.name, ...entry.aliases].map(normQ);
    const category = normQ(entry.category);
    let score = -1;
    for (const name of names) {
      if (name === q) score = Math.max(score, 100);
      else if (name.startsWith(q)) score = Math.max(score, 80);
      else if (name.split(" ").some((t) => t.startsWith(q))) score = Math.max(score, 60);
      else if (name.includes(q)) score = Math.max(score, 40);
    }
    if (score < 0 && category && (category === q || category.startsWith(q))) score = 20;
    if (score >= 0) {
      // Live offers first within the same match quality.
      scored.push({ entry, score: score + Math.min(entry.liveOffers, 9) });
    }
  }
  scored.sort((a, b) => b.score - a.score || a.entry.name.localeCompare(b.entry.name));
  for (const { entry } of scored.slice(0, limit)) out.push({ kind: "merchant", entry });
  return out;
}

export type MerchantState =
  | { kind: "live"; liveCount: number; category: string }
  | { kind: "expired-only"; expiredOffer: CatalogueOffer; category: string }
  | { kind: "known-no-offer"; category: string }
  | { kind: "unknown"; category: string };

/**
 * Honest state for an exactly-typed merchant. "live" counts only
 * offers live on `today`; an expired-only merchant reports its most
 * recent expired offer (never as a saving); a registry merchant with
 * no catalogue offer and a totally unknown name are distinguished so
 * the UI can word each truthfully and offer watch/follow for both.
 */
export function merchantState(
  catalogue: CatalogueOffer[],
  brands: BrandEntry[],
  merchant: string,
  today: string,
): MerchantState {
  const name = merchant.trim();
  const mine = (catalogue ?? []).filter((o) => o && merchantNamesMatch(o.merchant, name));
  const live = mine.filter((o) => isCatalogueLive(o, today));
  const brand = (brands ?? []).find(
    (b) => b && b.kind === "merchant" && b.active !== false
      && (merchantNamesMatch(b.brandName, name)
        || (b.aliases ?? []).some((a) => merchantNamesMatch(a, name))),
  );
  const category = appCategoryOf(mine[0]?.category ?? brand?.category ?? "");
  if (live.length > 0) return { kind: "live", liveCount: live.length, category };
  if (mine.length > 0) {
    const expiredOffer = [...mine].sort(
      (a, b) => String(b.validTill ?? "").localeCompare(String(a.validTill ?? "")),
    )[0]!;
    return { kind: "expired-only", expiredOffer, category };
  }
  if (brand) return { kind: "known-no-offer", category };
  return { kind: "unknown", category: "" };
}

/** Structural FinderRec for a catalogue card (see lib/finder). */
export interface CatalogCardRec {
  id: string;
  kind: "card";
  data: Record<string, any>;
}

/**
 * Rankable records for every real catalogue card, one per network so
 * network-restricted offers match honestly. Placeholder debit tiers
 * (pick-list inventions, not products) and discontinued /
 * closed-to-new cards are excluded. `catalogVerified` records whether
 * the card name itself was research-verified (sourceUrl present);
 * unverified pick-list names are labelled possibly-eligible in the UI.
 */
export function catalogCardRecs(cards: CatalogCard[]): CatalogCardRec[] {
  const out: CatalogCardRec[] = [];
  const seen = new Set<string>();
  for (const card of cards ?? []) {
    if (!card || card.placeholder) continue;
    if (card.status === "discontinued" || card.status === "closed-to-new") continue;
    const networks = card.networks?.length ? card.networks : [""];
    for (const network of networks) {
      const id = `catalog:${card.id}:${network || "any"}`;
      if (seen.has(id)) continue;
      seen.add(id);
      out.push({
        id,
        kind: "card",
        data: {
          bank: card.bank, name: card.name, type: card.type, network,
          tier: card.tier, last4: "", catalogCardId: card.id,
          catalogVerified: Boolean(card.sourceUrl),
        },
      });
    }
  }
  return out;
}

const cardKey = (bank: unknown, name: unknown) =>
  `${normalizeOfferText(bank)}|${normalizeOfferText(name)}`.replace(/\s+/g, " ");

/** Does the user already own this catalogue card (bank + name match)? */
export function ownsCatalogCard(
  card: { bank: string; name: string },
  owned: { bank?: unknown; name?: unknown }[],
): boolean {
  const key = cardKey(card.bank, card.name);
  return (owned ?? []).some((o) => cardKey(o.bank, o.name) === key);
}

/**
 * "Possibly eligible" — eligibility the source leaves selective or
 * unstated. Mirrors the Finder's conditional rule so the label and
 * the guaranteed/conditional maths never disagree.
 */
export function offerPossiblyEligible(offer: CatalogueOffer): boolean {
  return /not stated|eligible bins|select(?:ed)? [^.;]{0,40}cards|specific tiers|variants not stated|eligible [a-z ]*cards?$/i
    .test(String(offer.eligibleCards ?? "").trim());
}
