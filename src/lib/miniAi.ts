// Mini AI tab engine (Krish, 2026-12-22): a small floating "✦ AI"
// button + mini chat, NOT a separate page. Deterministic and honest:
// it answers only from the user's own saved (owned) cards matched
// against the verified live catalogue — no live web research claim,
// no invented offers, no full card number / CVV / PIN ever asked.
// Exact-variant matches are MATCHED; bank/network-only matches are
// POSSIBLY ELIGIBLE and never presented as guaranteed. Savings maths
// reuses offerBenefit (caps + min-spend), never double-counted.
import {
  canonicalCategoryName, catalogueMatchesCard, categoryNamesMatch,
  isCatalogueLive, merchantNamesMatch, normalizeOfferText,
  offerMinSpendExclusive, offerVerificationStatus, type CatalogueOffer,
} from "../data/catalogue";
import { dedupeCatalogueOffers } from "./offerFilters";
import { cardIsOwned } from "./cardHelpers";
import { offerBenefit } from "./logic";
import type { Rec } from "./types";

export interface MiniAiIntent {
  amount: number | null;
  merchant: string | null;
  category: string | null;
  bank: string | null;
  compare: boolean;
  raw: string;
}
export interface MiniAiResult {
  offer: CatalogueOffer;
  status: "matched" | "possibly" | "catalogue";
  cardLabel: string;
  saving: number | null;
  shortfall: number;
  estimated: boolean;
}
export interface MiniAiAnswer {
  intent: MiniAiIntent;
  results: MiniAiResult[];
  ownedCards: number;
  matchedCount: number;
  possiblyCount: number;
  best: MiniAiResult | null;
  /** True when the query named nothing we can search (greeting etc.). */
  unclear: boolean;
}

/* Category keywords: English + Hindi (Devanagari) + Hinglish. */
const CATEGORY_KEYWORDS: [string, string[]][] = [
  ["Bills & Recharge", ["bill", "bijli", "electricity", "broadband", "recharge", "utility", "utilities", "gas bill", "water bill", "dth", "mobile recharge", "बिल", "बिजली", "रिचार्ज", "ब्रॉडबैंड"]],
  ["Food", ["food", "khana", "dining", "restaurant", "pizza", "burger", "biryani", "cafe", "coffee", "खाना", "रेस्टोरेंट"]],
  ["Groceries", ["grocery", "groceries", "kirana", "supermarket", "किराना", "ग्रोसरी"]],
  ["Travel", ["travel", "flight", "hotel", "trip", "train", "bus ticket", "cab", "यात्रा", "फ्लाइट", "होटल", "ट्रेन"]],
  ["Shopping", ["shopping", "online shopping", "खरीदारी", "शॉपिंग"]],
  ["Fuel", ["fuel", "petrol", "diesel", "पेट्रोल", "डीज़ल", "डीजल"]],
  ["Entertainment", ["movie", "cinema", "film", "concert", "event", "मूवी", "सिनेमा", "फिल्म"]],
  ["Electronics", ["electronics", "phone", "laptop", "tv", "headphone", "gadget", "फ़ोन", "फोन", "लैपटॉप"]],
  ["Fashion", ["fashion", "clothes", "kapde", "shoes", "footwear", "कपड़े", "फैशन"]],
  ["Health", ["health", "medicine", "pharmacy", "dawai", "hospital", "दवाई", "स्वास्थ्य"]],
  ["Bills", ["insurance", "premium", "बीमा"]],
  ["Education", ["education", "course", "padhai", "पढ़ाई", "कोर्स"]],
  ["Subscriptions", ["subscription", "ott", "streaming", "सब्सक्रिप्शन"]],
  ["Home", ["furniture", "home decor", "फर्नीचर"]],
  ["Health", ["beauty", "salon", "spa", "ब्यूटी", "सैलून"]],
];
const BANK_KEYWORDS: [string, string[]][] = [
  ["HDFC Bank", ["hdfc"]], ["ICICI Bank", ["icici"]], ["Axis Bank", ["axis"]],
  ["SBI", ["sbi", "state bank"]], ["Kotak Mahindra Bank", ["kotak"]],
  ["IndusInd Bank", ["indusind"]], ["BOBCARD", ["bobcard", "bank of baroda", "bob"]],
  ["RBL Bank", ["rbl"]], ["IDFC FIRST Bank", ["idfc"]], ["YES Bank", ["yes bank"]],
  ["Federal Bank", ["federal"]], ["American Express", ["amex", "american express"]],
  ["HSBC", ["hsbc"]], ["Standard Chartered", ["standard chartered", "stan chart"]],
  ["AU Small Finance Bank", ["au bank", "au small"]], ["Canara Bank", ["canara"]],
  ["Punjab National Bank", ["pnb", "punjab national"]],
];

const normQ = (q: string) => ` ${normalizeOfferText(q)} `;
const hasWord = (hay: string, needle: string) =>
  needle.includes(" ") || /[^\x00-\x7F]/.test(needle)
    ? hay.includes(needle)
    : hay.includes(` ${needle} `) || hay.includes(` ${needle}s `);

/** Amount: ₹2,500 / Rs 2500 / 2500 rupees / 2.5k / 5000 ka. Bare small
 *  numbers (percentages, "top 5") are not amounts. */
export function parseMiniAiAmount(q: string): number | null {
  const s = q.replace(/,/g, "");
  const k = s.match(/(?:₹|rs\.?|inr)?\s*(\d+(?:\.\d+)?)\s*k\b/i);
  if (k) return Math.round(Number(k[1]) * 1000);
  const m = s.match(/(?:₹|rs\.?|inr)\s*(\d+(?:\.\d+)?)/i)
    || s.match(/(\d+(?:\.\d+)?)\s*(?:rupees?|rs\.?|inr|रुपये|रुपया)\b/i)
    || s.match(/\b(\d{3,7})\b/);
  if (!m) return null;
  const n = Number(m[1]);
  return Number.isFinite(n) && n >= 50 ? Math.round(n) : null;
}

export function parseMiniAiIntent(
  query: string,
  catalogue: CatalogueOffer[],
  prev?: MiniAiIntent | null,
): MiniAiIntent {
  const raw = String(query ?? "").trim();
  const hay = normQ(raw);
  const amount = parseMiniAiAmount(raw);
  // Merchant: longest catalogue merchant named in the query wins.
  let merchant: string | null = null;
  const seen = new Set<string>();
  for (const o of catalogue) {
    const name = String(o.merchant ?? "").trim();
    const key = normalizeOfferText(name);
    if (!name || !key || seen.has(key)) continue;
    seen.add(key);
    for (const alt of name.split(/[/|]/)) {
      const a = normalizeOfferText(alt);
      if (a.length >= 3 && hasWord(hay, a)
        && (!merchant || a.length > normalizeOfferText(merchant).length)) {
        merchant = alt.trim();
      }
    }
  }
  let category: string | null = null;
  for (const [cat, words] of CATEGORY_KEYWORDS) {
    if (words.some((w) => hasWord(hay, normalizeOfferText(w) || w))) { category = cat; break; }
  }
  // A named merchant's own catalogue category fills the gap.
  if (!category && merchant) {
    category = catalogue.find((o) => merchantNamesMatch(o.merchant, merchant))?.category ?? null;
  }
  let bank: string | null = null;
  for (const [name, words] of BANK_KEYWORDS) {
    if (words.some((w) => hasWord(hay, w))) { bank = name; break; }
  }
  const compare = /\b(compare|vs|versus|better|best|maximum|max|sabse|तुलना)\b/i.test(raw)
    || raw.includes("सबसे");
  // Follow-up context: "₹2,500 ka?" / "Paytm se?" keep the last search;
  // a fresh merchant/category replaces it. Amount always updates.
  const followUp = !!prev && !merchant && !category;
  return {
    amount: amount ?? (followUp ? prev!.amount : null),
    merchant: merchant ?? (followUp ? prev!.merchant : null),
    category: category ?? (followUp ? prev!.category : null),
    bank: bank ?? (followUp ? prev!.bank : null),
    compare: compare || (!!prev && followUp && prev.compare),
    raw,
  };
}

const bankTokenHit = (offer: CatalogueOffer, bank: string): boolean => {
  const b = normalizeOfferText(bank).split(" ")[0] ?? "";
  if (!b) return false;
  return (offer.matchBanks ?? []).some((x) => normalizeOfferText(x).includes(b))
    || normalizeOfferText(offer.issuer).includes(b);
};
const networkHit = (offer: CatalogueOffer, card: Rec): boolean => {
  const net = normalizeOfferText(card.data.network);
  return !!net && (offer.matchNetworks ?? []).some((n) => normalizeOfferText(n) === net);
};

export function answerMiniAi(
  query: string,
  cards: Rec[],
  catalogue: CatalogueOffer[],
  prev?: MiniAiIntent | null,
  today?: string,
): MiniAiAnswer {
  const intent = parseMiniAiIntent(query, catalogue, prev);
  const owned = (cards ?? []).filter((c) => cardIsOwned(c));
  const live = dedupeCatalogueOffers(catalogue ?? []).filter(
    (o) => isCatalogueLive(o, today) && offerVerificationStatus(o, today) === "verified"
      && !!o.sourceUrl,
  );
  const relevant = live.filter((o) => {
    if (intent.merchant) return merchantNamesMatch(o.merchant, intent.merchant);
    if (intent.category) return categoryNamesMatch(o.category, intent.category)
      || canonicalCategoryName(o.category) === canonicalCategoryName(intent.category);
    if (intent.bank) return bankTokenHit(o, intent.bank);
    return false;
  });
  const unclear = !intent.merchant && !intent.category && !intent.bank;
  const pool = unclear ? [] : relevant;

  const results: MiniAiResult[] = [];
  for (const offer of pool) {
    const matchedCard = owned.find((c) => catalogueMatchesCard(offer, c.data));
    let status: MiniAiResult["status"];
    let cardLabel = "";
    if (matchedCard) {
      status = "matched";
      cardLabel = `${matchedCard.data.bank} ${matchedCard.data.name}`.trim();
    } else if (owned.length) {
      const possible = owned.find((c) => bankTokenHit(offer, String(c.data.bank ?? ""))
        || networkHit(offer, c));
      if (!possible) continue; // not for this user's cards at all
      status = "possibly";
      cardLabel = `${possible.data.bank} ${possible.data.name}`.trim();
    } else {
      status = "catalogue"; // no saved cards: show, never as personalised
      cardLabel = offer.eligibleCards || offer.issuer;
    }
    let saving: number | null = null;
    let shortfall = 0;
    let estimated = !!offer.upTo;
    if (intent.amount) {
      const b = offerBenefit(
        { ...offer, minSpendExclusive: offerMinSpendExclusive(offer) }, intent.amount);
      saving = b.eligible ? b.value : 0;
      shortfall = b.shortfall;
      estimated = estimated || b.estimated;
    }
    results.push({ offer, status, cardLabel, saving, shortfall, estimated });
  }
  const rank = (r: MiniAiResult) => [
    r.status === "matched" ? 0 : r.status === "possibly" ? 1 : 2,
    -(r.saving ?? -1),
    -(r.offer.maxBenefit ?? 0),
    -(r.offer.discountValue ?? 0),
    String(r.offer.validTill ?? "9999"),
  ] as const;
  results.sort((a, b) => {
    const x = rank(a); const y = rank(b);
    for (let i = 0; i < x.length; i++) {
      if (x[i] < y[i]) return -1;
      if (x[i] > y[i]) return 1;
    }
    return 0;
  });
  const matched = results.filter((r) => r.status === "matched");
  return {
    intent,
    results: results.slice(0, 6),
    ownedCards: owned.length,
    matchedCount: matched.length,
    possiblyCount: results.filter((r) => r.status === "possibly").length,
    best: matched.find((r) => (r.saving ?? 1) > 0) ?? matched[0] ?? null,
    unclear,
  };
}

/** Discount label shown once per result card. */
export function miniAiDiscountLabel(o: CatalogueOffer): string {
  const v = Number(o.discountValue) || 0;
  const up = o.upTo ? "Up to " : "";
  switch (o.discountType) {
    case "percent": return `${up}${v}% off`;
    case "cashbackPercent": return `${up}${v}% cashback`;
    case "waiverPercent": return `${up}${v}% waiver`;
    case "flat": return `₹${v.toLocaleString("en-IN")} off`;
    case "cashbackFlat": return `₹${v.toLocaleString("en-IN")} cashback`;
    case "bogo": return "Buy 1 Get 1";
    default: return o.title;
  }
}
