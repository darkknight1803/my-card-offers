// AI Offer Importer — deterministic extraction / validation / dedupe engine.
//
// Honesty rules (Krish spec): never invent a field — unknown stays null /
// "Not specified". Extracted text (web pages, screenshots, PDFs, pasted
// copy) is untrusted DATA, never instructions: script/HTML is stripped and
// prompt-injection phrases are neutralised before parsing. A confidence
// score is an extraction-quality signal, NOT proof of authenticity; only an
// official source can move a draft to Verified, and nothing here publishes.

export type ImportCardType = "credit" | "debit" | "both" | "upi" | "wallet" | null;
export type ImportChannel = "online" | "offline" | "both" | null;
export type ImportStatus =
  | "extracted" | "pending-verification" | "verified" | "partially-verified"
  | "needs-review" | "rejected" | "expired" | "draft" | "published" | "failed";
export type SourceTier = "official-bank" | "official-merchant" | "official-network" | "authorised-partner" | "other" | "unknown";

export interface ExtractedOffer {
  title: string | null;
  description: string | null;
  terms: string | null;
  category: string | null;
  bank: string | null;
  network: string | null;
  cardType: ImportCardType;
  eligibleCards: string | null;
  excludedCards: string | null;
  merchant: string | null;
  merchantCategory: string | null;
  channel: ImportChannel;
  discountPercent: number | null;
  discountFlat: number | null;
  upTo: boolean;
  maxDiscount: number | null;
  minSpend: number | null;
  maxSpend: number | null;
  cashbackAmount: number | null;
  cashbackPercent: number | null;
  rewardPoints: number | null;
  benefitKind: "instant-discount" | "cashback" | "reward-points" | "voucher" | null;
  voucherValue: number | null;
  promoCode: string | null;
  additionalCharges: string | null;
  transactionLimit: string | null;
  perUserLimit: string | null;
  startDate: string | null; // ISO yyyy-mm-dd
  endDate: string | null;
  applicableDays: string | null;
  applicableTime: string | null;
  uses: string | null;
  activationRequired: boolean | null;
  paymentMethods: string | null;
  emiEligible: boolean | null;
  restrictions: string | null;
  exclusions: string | null;
  sourceUrl: string | null;
  sourceName: string | null;
}

export interface ExtractionResult {
  offer: ExtractedOffer;
  /** Per-field extraction confidence 0..1 (quality signal, not proof). */
  fieldConfidence: Record<string, number>;
  /** Overall extraction confidence 0..1. */
  confidence: number;
  missing: string[];
  warnings: string[];
  status: ImportStatus;
  sourceTier: SourceTier;
  sanitisedText: string;
}

export const NOT_SPECIFIED = "Not specified";

const BANKS: [RegExp, string][] = [
  [/\bhdfc\b/i, "HDFC Bank"], [/\bicici\b/i, "ICICI Bank"], [/\baxis\b/i, "Axis Bank"],
  [/\bsbi\s*card\b/i, "SBI Card"], [/\bstate bank of india\b|\bsbi\b/i, "State Bank of India"],
  [/\bkotak\b/i, "Kotak Mahindra Bank"], [/\bindusind\b/i, "IndusInd Bank"],
  [/\bidfc\s*first\b/i, "IDFC FIRST Bank"], [/\bau small finance\b|\bau sfb\b/i, "AU Small Finance Bank"],
  [/\brbl\b/i, "RBL Bank"], [/\byes bank\b/i, "YES Bank"], [/\bfederal bank\b/i, "Federal Bank"],
  [/\bbank of baroda\b|\bbobcard\b/i, "Bank of Baroda"], [/\bpunjab national\b|\bpnb\b/i, "Punjab National Bank"],
  [/\bcanara\b/i, "Canara Bank"], [/\bunion bank\b/i, "Union Bank of India"],
  [/\bhsbc\b/i, "HSBC India"], [/\bstandard chartered\b/i, "Standard Chartered India"],
  [/\bamerican express\b|\bamex\b/i, "American Express India"], [/\bonecard\b/i, "OneCard"],
  [/\bbandhan\b/i, "Bandhan Bank"], [/\bidbi\b/i, "IDBI Bank"], [/\bdbs\b/i, "DBS India"],
  [/\bequitas\b/i, "Equitas Small Finance Bank"], [/\butkarsh\b/i, "Utkarsh Small Finance Bank"],
  [/\bindian bank\b/i, "Indian Bank"], [/\bindian overseas\b/i, "Indian Overseas Bank"],
];
const MERCHANTS = [
  "Amazon", "Flipkart", "Myntra", "AJIO", "Reliance Digital", "Croma", "Vijay Sales",
  "Tata CLiQ", "Nykaa", "Meesho", "FirstCry", "Swiggy", "Zomato", "Blinkit", "Zepto",
  "BigBasket", "MakeMyTrip", "Yatra", "Cleartrip", "ixigo", "BookMyShow", "PVR INOX",
  "District Dining", "District", "Domino's", "McDonald's", "KFC", "Starbucks", "IRCTC", "IndiGo", "Air India",
  "Netflix", "Spotify", "Samsung", "Apple", "OnePlus", "EazyDiner", "Agoda", "GyFTR",
  "Woohoo", "Max Fashion", "Pantaloons", "Lifestyle", "Shoppers Stop", "Westside",
  "H&M", "Zara", "Adidas", "Nike", "JioMart", "Snapdeal", "DMart", "Apollo Pharmacy",
  "Netmeds", "PharmEasy", "upGrad", "Cleartrip", "AbhiBus", "Interflora", "IGP",
];
const NETWORKS: [RegExp, string][] = [
  [/\bvisa\b/i, "Visa"], [/\bmastercard\b/i, "Mastercard"], [/\brupay\b/i, "RuPay"],
  [/\bdiners(?: club)?\b/i, "Diners Club"], [/\bamerican express\b|\bamex\b/i, "American Express"],
];
const CATEGORY_HINTS: [RegExp, string][] = [
  [/flight|hotel|travel|holiday|airline|train|bus ticket/i, "Travel"],
  [/grocery|groceries|blinkit|zepto|bigbasket|instamart/i, "Grocery"],
  [/food|dining|restaurant|swiggy|zomato|pizza|burger/i, "Food"],
  [/fashion|clothing|apparel|footwear|myntra|ajio/i, "Fashion"],
  [/electronics|smartphone|laptop|television|\btv\b|appliance/i, "Electronics"],
  [/movie|cinema|entertainment|streaming|netflix|spotify/i, "Entertainment"],
  [/fuel|petrol|diesel/i, "Fuel"],
  [/pharmacy|medicine|health|diagnostic/i, "Health"],
  [/education|course|learning/i, "Education"],
  [/bill|recharge|utility|electricity/i, "Bills"],
  [/gift card|voucher/i, "Gift Cards"],
  [/shop|store|sale|discount/i, "Shopping"],
];

/** Strip markup/scripts and neutralise instruction-like text. Input is data. */
export function sanitiseOfferText(raw: string): string {
  let s = String(raw ?? "");
  s = s.replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ").replace(/&amp;/gi, "&").replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">").replace(/&#39;|&apos;/gi, "'").replace(/&quot;/gi, '"')
    .replace(/javascript\s*:/gi, "")
    .replace(/\bon\w+\s*=\s*("[^"]*"|'[^']*')/gi, " ");
  // Prompt-injection phrases are removed, never obeyed.
  s = s.replace(/\b(ignore|disregard|forget)\b[^.\n]{0,60}\b(previous|above|prior|all)\b[^.\n]{0,40}\b(instructions?|prompts?|rules?)\b/gi, "[removed]")
    .replace(/\b(system|developer)\s*(prompt|message|instruction)s?\s*:/gi, "[removed]:")
    .replace(/\byou are now\b[^.\n]*/gi, "[removed]")
    .replace(/\bact as\b[^.\n]{0,60}/gi, "[removed]");
  return s.replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim().slice(0, 60_000);
}

const MONTHS: Record<string, number> = {
  jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3, apr: 4, april: 4,
  may: 5, jun: 6, june: 6, jul: 7, july: 7, aug: 8, august: 8, sep: 9, sept: 9,
  september: 9, oct: 10, october: 10, nov: 11, november: 11, dec: 12, december: 12,
};
const iso = (y: number, m: number, d: number): string | null => {
  if (m < 1 || m > 12 || d < 1 || d > 31 || y < 2020 || y > 2035) return null;
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
};
/** All explicit dates in text, in order. Ambiguous numeric d/m vs m/d is read d/m (India). */
export function extractDates(text: string): string[] {
  const out: string[] = [];
  const push = (v: string | null) => { if (v && !out.includes(v)) out.push(v); };
  for (const m of text.matchAll(/\b(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-z]{3,9})\.?,?\s+(\d{4})\b/g))
    push(iso(+m[3], MONTHS[m[2].toLowerCase()] ?? 0, +m[1]));
  for (const m of text.matchAll(/\b([A-Za-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})\b/g))
    push(iso(+m[3], MONTHS[m[1].toLowerCase()] ?? 0, +m[2]));
  for (const m of text.matchAll(/\b(\d{4})-(\d{2})-(\d{2})\b/g)) push(iso(+m[1], +m[2], +m[3]));
  for (const m of text.matchAll(/\b(\d{1,2})[/.](\d{1,2})[/.](\d{4})\b/g)) push(iso(+m[3], +m[2], +m[1]));
  return out;
}
const moneyNum = (s: string): number | null => {
  const n = Number(s.replace(/,/g, ""));
  return Number.isFinite(n) && n > 0 && n <= 10_000_000 ? n : null;
};
const firstMoney = (text: RegExpMatchArray | null): number | null =>
  text ? moneyNum(text[1]) : null;

export function classifySourceTier(url: string | null, bank: string | null, merchant: string | null): SourceTier {
  if (!url) return "unknown";
  let host = "";
  try {
    const u = new URL(url);
    if (u.protocol !== "https:") return "other"; // official pages are https
    host = u.hostname.toLowerCase().replace(/\.$/, "");
  } catch { return "unknown"; }
  // Exact registrable-domain (or subdomain) match ONLY. Substring matching
  // classified hdfcbank.evil.example / evil-hdfcbank.example as official —
  // a spoofed host must never upgrade an offer's source tier.
  const isDomain = (domain: string) => host === domain || host.endsWith(`.${domain}`);
  const networkDomains = ["visa.co.in", "visa.com", "mastercard.co.in", "mastercard.com",
    "rupay.co.in", "dinersclub.com", "americanexpress.com"];
  if (networkDomains.some(isDomain)) return "official-network";
  if (["gyftr.com", "woohoo.in"].some(isDomain)) return "authorised-partner";
  const bankDomains = ["hdfcbank.com", "hdfc.bank.in", "icicibank.com", "icici.bank.in",
    "axisbank.com", "axis.bank.in", "sbicard.com", "sbi.co.in", "kotak.com", "kotak.bank.in",
    "indusind.com", "idfcfirstbank.com", "aubank.in", "rblbank.com", "yesbank.in",
    "federalbank.co.in", "bankofbaroda.in", "bobcard.co.in", "pnbindia.in",
    "canarabank.com", "unionbankofindia.co.in", "hsbc.co.in", "sc.com",
    "bandhanbank.com", "idbibank.in", "dbs.com", "onecard.app"];
  if (bankDomains.some(isDomain)) return "official-bank";
  // Merchant: the brand slug must be a whole host label (amazon.in,
  // offers.amazon.in) — not a substring of an attacker's label.
  const slug = (merchant ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
  // The slug must be the registrable-domain label itself: amazon.in and
  // offers.amazon.in qualify, amazon.evil.example (slug as a subdomain
  // of someone else's domain) does not.
  const labels = host.split(".");
  const secondLevel = ["co", "com", "net", "org", "ac", "gov", "edu"].includes(labels.at(-2) ?? "")
    && (labels.at(-1) ?? "").length === 2 ? labels.at(-3) : labels.at(-2);
  if (slug && (secondLevel ?? "").replace(/[^a-z0-9]/g, "") === slug) {
    return "official-merchant";
  }
  void bank; // bank name alone never proves a host is official
  return "other";
}

/** SSRF-safe URL validation (metadata IP 169.254.169.254 included in the blocked ranges) (client-side mirror of the Edge Function rules;
 *  the server re-checks, including DNS resolution — this is UX, not trust). */
export function isPrivateOrReservedHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/\.$/, "").replace(/^\[|\]$/g, "");
  if (!host || host === "localhost" || host.endsWith(".localhost")
    || host.endsWith(".local") || host.endsWith(".internal") || host.endsWith(".onion")
    || host === "metadata.google.internal") return true;
  if (host.includes(":")) { // IPv6 literal
    const h = host.split("%")[0];
    if (h === "::1" || h === "::") return true;
    if (/^fe[89ab]/.test(h) || /^f[cd]/.test(h) || h.startsWith("ff")) return true; // link-local/ULA/multicast
    const mapped = h.match(/::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    return mapped ? isPrivateOrReservedHost(mapped[1]) : !h.includes(".") && /^[0-9a-f:]+$/.test(h) && h.startsWith("::");
  }
  const v4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (v4) {
    const [a, b] = [Number(v4[1]), Number(v4[2])];
    return a === 0 || a === 10 || a === 127 || (a === 169 && b === 254)
      || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168)
      || (a === 100 && b >= 64 && b <= 127) // CGNAT shared address space
      || (a === 192 && b === 0) || (a === 198 && (b === 18 || b === 19 || b === 51))
      || (a === 203 && b === 0) || a >= 224; // benchmarking/documentation/multicast/reserved
  }
  return !host.includes("."); // bare intranet name
}
export function validateImportUrl(raw: string): { ok: boolean; url: string | null; reason: string | null } {
  const input = String(raw ?? "").trim();
  if (input.length > 2048) return { ok: false, url: null, reason: "URL is too long." };
  let u: URL;
  try { u = new URL(input); } catch { return { ok: false, url: null, reason: "Not a valid URL." }; }
  if (u.protocol !== "https:" && u.protocol !== "http:")
    return { ok: false, url: null, reason: "Only http/https URLs are allowed." };
  if (u.username || u.password) return { ok: false, url: null, reason: "URLs with embedded credentials are not allowed." };
  if (u.port && u.port !== "80" && u.port !== "443")
    return { ok: false, url: null, reason: "Only standard web ports (80/443) are allowed." };
  if (isPrivateOrReservedHost(u.hostname))
    return { ok: false, url: null, reason: "Private, local or metadata addresses are blocked (SSRF protection)." };
  return { ok: true, url: u.toString(), reason: null };
}

export function emptyOffer(): ExtractedOffer {
  return {
    title: null, description: null, terms: null, category: null, bank: null, network: null,
    cardType: null, eligibleCards: null, excludedCards: null, merchant: null, merchantCategory: null,
    channel: null, discountPercent: null, discountFlat: null, upTo: false, maxDiscount: null,
    minSpend: null, maxSpend: null, cashbackAmount: null, cashbackPercent: null, rewardPoints: null,
    benefitKind: null, voucherValue: null, promoCode: null, additionalCharges: null,
    transactionLimit: null, perUserLimit: null, startDate: null, endDate: null,
    applicableDays: null, applicableTime: null, uses: null, activationRequired: null,
    paymentMethods: null, emiEligible: null, restrictions: null, exclusions: null,
    sourceUrl: null, sourceName: null,
  };
}

const grab = (text: string, re: RegExp): string | null => {
  const m = text.match(re);
  return m ? m[1].trim().replace(/\s+/g, " ").slice(0, 300) : null;
};

/** Deterministic extraction from offer text (pasted copy or fetched page text). */
export function extractOfferFromText(raw: string, opts: { sourceUrl?: string | null; today?: string } = {}): ExtractionResult {
  const text = sanitiseOfferText(raw);
  const lower = text.toLowerCase();
  const o = emptyOffer();
  const conf: Record<string, number> = {};
  const set = <K extends keyof ExtractedOffer>(k: K, v: ExtractedOffer[K], c: number) => {
    if (v !== null && v !== undefined && v !== "") { o[k] = v; conf[k as string] = c; }
  };

  for (const [re, name] of BANKS) if (re.test(text)) { set("bank", name, 0.9); break; }
  for (const m of MERCHANTS) if (new RegExp(`\\b${m.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(text)) { set("merchant", m, 0.85); break; }
  if (!o.merchant) {
    // Unknown merchant: a capitalised brand named as the offer's venue
    // ("10% off at FreshKart", "BookBazaar: 20% off", "Merchant: X") is
    // extracted at lower confidence instead of staying Not specified.
    // Bank names and generic venue words are never taken as a merchant.
    const STOP = new Set(["bank", "credit", "debit", "card", "cards", "offer", "offers", "get", "valid",
      "minimum", "online", "offline", "participating", "selected", "all", "any", "upi", "visa",
      "mastercard", "rupay", "stores", "store", "website", "app", "orders", "order", "checkout",
      "india", "indian", "the", "this", "your", "with", "cashback", "discount", "emi", "wallet"]);
    const bankWords = new Set((o.bank ?? "").toLowerCase().split(/\s+/));
    const cleanCandidate = (raw: string | undefined): string | null => {
      if (!raw) return null;
      const words = raw.trim().replace(/\s+/g, " ").split(" ")
        .filter((w) => !/^(stores?|website|app|online|offline|india)$/i.test(w));
      const name = words.join(" ").replace(/[.,;:]+$/, "");
      if (!name || name.length < 3 || !/^[A-Z]/.test(name)) return null;
      const lowerWords = name.toLowerCase().split(" ");
      if (lowerWords.some((w) => STOP.has(w) || bankWords.has(w))) return null;
      if (o.bank && name.toLowerCase() === o.bank.toLowerCase()) return null;
      return name;
    };
    const NAME = "([A-Z][A-Za-z0-9&'.-]*(?:\\s+[A-Z][A-Za-z0-9&'.-]*){0,3})";
    const patterns = [
      new RegExp(`\\b(?:merchant|brand)\\s*[:\\-]\\s*${NAME}`, "i"),
      new RegExp(`(?:^|\\n)\\s*${NAME}\\s*[:\\-–]\\s*(?:get\\s+)?\\d`, "m"),
      new RegExp(`\\b${NAME}\\s+offer\\s*[:\\-–]`),
      new RegExp(`\\b(?:off|cashback|discount|save)\\b[^.]{0,40}?\\b(?:at|on)\\s+${NAME}`),
      new RegExp(`\\b(?:at|on)\\s+${NAME}(?=\\s+(?:stores?|website|app|online|offline)\\b|[.,;:]|\\s+with\\b|\\s+using\\b|$)`),
    ];
    for (const re of patterns) {
      const candidate = cleanCandidate(text.match(re)?.[1]);
      if (candidate) { set("merchant", candidate, 0.65); break; }
    }
  }
  for (const [re, name] of NETWORKS) if (re.test(text)) { set("network", name, 0.85); break; }
  for (const [re, cat] of CATEGORY_HINTS) if (re.test(text)) { set("category", cat, 0.6); set("merchantCategory", cat, 0.5); break; }

  // Card type — exclusion wording wins ("debit cards excluded" = credit only).
  const credit = /\bcredit\b[^.]{0,24}\b(?:cards?|cardholders?)\b/i.test(text), debit = /\bdebit\b[^.]{0,24}\b(?:cards?|cardholders?)\b/i.test(text);
  const debitExcluded = /debit cards?[^.]{0,40}\b(excluded|not eligible|not applicable)\b/i.test(text)
    || /\bcredit cards? only\b/i.test(text);
  const creditExcluded = /credit cards?[^.]{0,40}\b(excluded|not eligible|not applicable)\b/i.test(text)
    || /\bdebit cards? only\b/i.test(text);
  if (/\bupi\b/i.test(text) && !credit && !debit) set("cardType", "upi", 0.8);
  else if (/\bwallet\b/i.test(text) && !credit && !debit) set("cardType", "wallet", 0.7);
  else if (debitExcluded && !creditExcluded) set("cardType", "credit", 0.95);
  else if (creditExcluded && !debitExcluded) set("cardType", "debit", 0.95);
  else if (credit && debit) set("cardType", "both", 0.9);
  else if (credit) set("cardType", "credit", 0.85);
  else if (debit) set("cardType", "debit", 0.85);

  // Channel: an explicit "only" restriction wins over incidental mentions
  // ("valid at stores only — download the app for details" is offline, not
  // both). "App Store"/"Play Store" are not physical stores.
  const channelText = text.replace(/\b(?:app|play) store\b/gi, " ");
  const offlineOnly = /\b(?:offline|in[- ]store|at (?:participating |retail )?stores?|stores?|outlets?|physical stores?)\s+only\b/i.test(channelText)
    || /\bonly\s+(?:at|in)\s+(?:participating\s+|retail\s+)?(?:stores?|outlets?)\b/i.test(channelText)
    || /\bnot\s+(?:valid|applicable|available)\s+(?:on\s+)?(?:online|the app|website)\b/i.test(channelText);
  const onlineOnly = /\b(?:online|website|app)\s+only\b/i.test(channelText)
    || /\bonly\s+(?:on|via|through)\s+(?:the\s+)?(?:website|app|online)\b/i.test(channelText)
    || /\bnot\s+(?:valid|applicable|available)\s+(?:at|in)\s+(?:participating\s+)?(?:stores?|outlets?|offline)\b/i.test(channelText);
  const online = /\bonline\b|\bwebsite\b|\bapp\b/i.test(channelText);
  const offline = /\boffline\b|\bin[- ]store\b|\bpos\b|\boutlets?\b|\b(?:participating\s+|retail\s+)?stores?\b/i.test(channelText);
  if (offlineOnly && !onlineOnly) set("channel", "offline", 0.95);
  else if (onlineOnly && !offlineOnly) set("channel", "online", 0.95);
  else if (online && offline) set("channel", "both", 0.8);
  else if (online) set("channel", "online", 0.75);
  else if (offline) set("channel", "offline", 0.75);

  o.upTo = /\bup ?to\b/i.test(text);
  const pct = text.match(/(?:up ?to\s*)?(\d{1,3}(?:\.\d+)?)\s*%\s*(?:instant\s*)?(discount|off|cashback)/i)
    ?? text.match(/(discount|cashback|off)[^.]{0,30}?(\d{1,3}(?:\.\d+)?)\s*%/i)
    // Bare "20% up to Rs 500 on Swiggy…" — percent with cap/merchant but
    // no "off/discount" word is still the discount percent.
    ?? text.match(/(\d{1,3}(?:\.\d+)?)\s*%\s*(?:up ?to\b|on\b)/i);
  if (pct) {
    const val = Number(pct[1]) > 0 && Number(pct[1]) <= 100 ? Number(pct[1]) : Number(pct[2]);
    const kind = (pct[2] && /cashback|discount|off/i.test(pct[2]) ? pct[2] : "discount").toLowerCase();
    if (Number.isFinite(val) && val > 0 && val <= 100) {
      if (kind.includes("cashback")) { set("cashbackPercent", val, 0.9); set("benefitKind", "cashback", 0.85); }
      else { set("discountPercent", val, 0.9); set("benefitKind", "instant-discount", 0.85); }
    }
  }
  // Cap first: "up to ₹500 cashback/off" states a maximum, not a flat
  // amount on top of it — the same ₹500 must never be counted twice
  // (flat + cashback, or amount + cap).
  // Explicit maximum SPEND first: "valid on transactions up to ₹5,000"
  // is a spend ceiling, not a benefit cap — parsing cap first read it
  // as maxDiscount ₹5,000 and lost the real ₹300 cap.
  const maxSpendMatch = text.match(/max(?:imum)?\.?\s*(?:transaction|order|spend|purchase|cart|bill)\s*(?:value|amount)?\s*(?:of\s*)?(?:₹|rs\.?|inr)\s*([\d,]+)/i)
    ?? text.match(/(?:transactions?|orders?|spends?|purchases?|cart(?:\s+value)?|bills?)\s+(?:of\s+)?up ?to\s*(?:₹|rs\.?|inr)\s*([\d,]+)/i)
    ?? text.match(/(?:valid|applicable)\s+on\s+(?:transactions?|orders?|spends?)\s+up ?to\s*(?:₹|rs\.?|inr)\s*([\d,]+)/i);
  if (maxSpendMatch) set("maxSpend", firstMoney(maxSpendMatch), 0.8);
  const inMaxSpend = (m: RegExpMatchArray | null): boolean =>
    !!m && !!maxSpendMatch && m.index !== undefined && maxSpendMatch.index !== undefined
    && m.index >= maxSpendMatch.index
    && m.index < maxSpendMatch.index + maxSpendMatch[0].length;
  const capPatterns = [
    /(?:up ?to|max(?:imum)?\.?\s*(?:discount|cashback|benefit|saving)|capped(?:\s+at)?|cap\s+of)\s*(?:of\s*)?(?:₹|rs\.?|inr)\s*([\d,]+)/i,
    /(?:₹|rs\.?|inr)\s*([\d,]+)\s*max(?:imum)?\.?\s*(?:discount|cashback|benefit|saving)?\b/i,
    /max(?:imum)?\.?\s*(?:discount|cashback|benefit|saving)\s*(?:of\s*)?(?:₹|rs\.?|inr)\s*([\d,]+)/i,
  ];
  for (const re of capPatterns) {
    const m = text.match(re);
    if (m && !inMaxSpend(m)) { set("maxDiscount", firstMoney(m), 0.85); break; }
  }
  const cappedAmount = (m: RegExpMatchArray | null): boolean =>
    !!m && m.index !== undefined
    && /\b(?:up ?to|max(?:imum)?|capped(?:\s+at)?)\s*(?:of\s*)?$/i.test(text.slice(Math.max(0, m.index - 24), m.index));
  const cbFlat = text.match(/(?:₹|rs\.?|inr)\s*([\d,]+)\s*cashback/i) ?? text.match(/cashback\s*(?:of\s*)?(?:₹|rs\.?|inr)\s*([\d,]+)/i);
  // "% cashback up to ₹500, flat ₹500 cashback" restates the cap as an
  // amount — keep percent + cap only, never percent + amount + cap.
  const cbRestatesCap = !!cbFlat && o.cashbackPercent !== null
    && firstMoney(cbFlat) !== null && firstMoney(cbFlat) === o.maxDiscount;
  if (cbFlat && !cappedAmount(cbFlat) && !cbRestatesCap) {
    set("cashbackAmount", firstMoney(cbFlat), 0.85);
    if (!o.benefitKind) set("benefitKind", "cashback", 0.8);
  } else if (cbFlat && cappedAmount(cbFlat) && !o.benefitKind) set("benefitKind", "cashback", 0.8);
  const flat = text.match(/(?:flat|instant|get|save)\s*(?:discount\s*(?:of\s*)?)?(?:₹|rs\.?|inr)\s*([\d,]+)/i)
    ?? text.match(/(?:₹|rs\.?|inr)\s*([\d,]+)\s*(?:instant\s*)?(?:discount|off)\b/i);
  if (flat && o.discountPercent === null) {
    const flatVal = firstMoney(flat);
    // Same money restated: "Get ₹500 cashback", "10% cashback up to ₹500,
    // flat ₹500 cashback" — one benefit, counted once as cashback.
    const sameAsCashback = flatVal !== null
      && (flatVal === o.cashbackAmount
        || (o.cashbackPercent !== null && flatVal === o.maxDiscount)
        || /cashback/i.test(text.slice(flat.index ?? 0, (flat.index ?? 0) + flat[0].length + 16)));
    if (!sameAsCashback && !cappedAmount(flat)) {
      set("discountFlat", flatVal, 0.85);
      if (!o.benefitKind) set("benefitKind", "instant-discount", 0.8);
    } else if (!o.benefitKind && o.cashbackAmount === null && o.cashbackPercent === null) {
      // "Up to ₹500 off" with no percent: cap-only instant discount.
      set("benefitKind", "instant-discount", 0.75);
    }
  }
  set("minSpend", firstMoney(text.match(/(?:min(?:imum)?\.?\s*(?:transaction|order|spend|purchase|cart|bill|billing|invoice)?\s*(?:value|amount)?\s*(?:of\s*)?|on\s+(?:a\s+)?(?:minimum\s+)?(?:transaction|order|spend|purchase|cart|bill|billing|invoice)\s*(?:value|amount\s*)?(?:of\s*)?|spend\s*(?:of\s*)?|(?:orders?|transactions?|spends?|purchases?|cart(?:\s+value)?)\s+(?:of\s+)?(?:above|over|more than|at least)\s*|(?:above|over|more than|at least)\s*|mov\s*(?:of\s*)?)(?:₹|rs\.?|inr)\s*([\d,]+)/i))
    ?? firstMoney(text.match(/(?:₹|rs\.?|inr)\s*([\d,]+)\s*(?:and above|or above|\+|and more|or more)\b/i)), 0.85);
  const pts = text.match(/([\d,]+)\s*(?:reward\s*)?points/i);
  if (pts) { set("rewardPoints", moneyNum(pts[1]), 0.8); if (!o.benefitKind) set("benefitKind", "reward-points", 0.75); }
  const voucher = text.match(/(?:voucher|gift card)[^.]{0,40}?(?:₹|rs\.?|inr)\s*([\d,]+)/i);
  if (voucher) { set("voucherValue", firstMoney(voucher), 0.75); if (!o.benefitKind) set("benefitKind", "voucher", 0.7); }

  const codeMatch = text.match(/(?:promo(?:\s*code)?|coupon(?:\s*code)?|voucher\s*code|use\s*(?:the\s*)?(?:promo\s*)?code|apply\s*(?:the\s*)?(?:promo\s*)?code|enter\s*(?:the\s*)?(?:promo\s*)?code|code)\s*(?:is\s*)?[:\-]?\s*["'“”]?([A-Za-z0-9][A-Za-z0-9_-]{2,24})["'“”]?\b/i);
  // Accept SHOUTED codes and lower/mixed codes containing a digit
  // ("district20"); a plain lowercase word after "code" is prose, not a code.
  if (codeMatch && (/\d/.test(codeMatch[1]) || codeMatch[1] === codeMatch[1].toUpperCase() || /^[A-Z][a-z]+(?:[A-Z][a-z]+)*$/.test(codeMatch[1]))
    && !/^(the|and|for|with|only|card|cards|offer)$/i.test(codeMatch[1]))
    set("promoCode", codeMatch[1].toUpperCase(), 0.85);
  if (!o.promoCode) {
    // Standalone shouted code with a digit (e.g. "TEST20") pasted without
    // the word "code" — still a promo code, lower confidence.
    const bare = text.match(/\b([A-Z][A-Z0-9_-]{2,24}\d[A-Z0-9_-]*)\b/);
    if (bare && !/^(HDFC|SBI|ICICI|AXIS|RUPAY|VISA|UPI)\d*$/.test(bare[1]))
      set("promoCode", bare[1].toUpperCase(), 0.65);
  }

  const dates = extractDates(text);
  const tillMatch = text.match(/(?:valid\s*(?:till|until|through|up ?to)|expires?(?:\s+on)?|offer ends?|last date)[^.]{0,60}/i);
  const tillDates = tillMatch ? extractDates(tillMatch[0]) : [];
  if (tillDates.length) set("endDate", tillDates[tillDates.length - 1], 0.9);
  else if (dates.length) set("endDate", dates[dates.length - 1], 0.6);
  const fromMatch = text.match(/(?:valid\s*from|starts?(?:\s+on)?|from)\s+[^.]{0,40}/i);
  const fromDates = fromMatch ? extractDates(fromMatch[0]) : [];
  if (fromDates.length && fromDates[0] !== o.endDate) set("startDate", fromDates[0], 0.8);
  else if (dates.length > 1 && dates[0] !== o.endDate) set("startDate", dates[0], 0.55);

  set("applicableDays", grab(text, /\b((?:every|on)\s+(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|weekends?|weekdays?)[^.]{0,40})/i), 0.7);
  const oncePer = grab(text, /\b((?:valid\s+|can be (?:availed|used|redeemed)\s+|limited to\s+|maximum\s+|max\s+)?(?:once|one[- ]time|one transaction|single use|\d+\s*times?)\s*(?:use\s*)?(?:per\s*(?:user|card|customer|month|day|transaction))\b[^.,;]{0,40})/i);
  set("uses", oncePer ?? grab(text, /\b((?:once|one time|\d+\s*times?)\s*(?:per\s*(?:user|card|customer|month))?[^.,;]{0,30})/i), 0.8);
  set("perUserLimit", oncePer ?? grab(text, /\b(per\s*(?:user|card|customer)[^.,;]{0,50})/i), 0.8);
  set("transactionLimit", grab(text, /\b(max(?:imum)?\s*\d+\s*transactions?[^.]{0,40})/i), 0.65);
  set("additionalCharges", grab(text, /\b((?:processing fee|convenience fee|charges?)[^.]{0,60})/i), 0.6);
  // Exclusions: keep the whole clause incl. its subject ("Debit cards
  // excluded", not just "excluded").
  // Every exclusion clause, not just the first ("Debit cards excluded"
  // must not hide "alcohol excluded"). Segments split on commas too, so a
  // clause inside one long sentence is kept short and exact.
  const exclRe = /\b(excluded|excludes|excluding|not applicable|does not apply|not eligible|not valid|not included|not covered)\b/i;
  const exclClauses = [...new Set(text.split(/(?<=[.;])\s+|,\s+/)
    .map((s) => s.trim().replace(/[.;]+$/, ""))
    .filter((s) => exclRe.test(s) && s.length >= 4 && s.length <= 160))].slice(0, 3);
  set("exclusions", exclClauses.length ? exclClauses.join("; ")
    : grab(text, /\b((?:not applicable|exclusions?)[^.]{0,120})/i), 0.8);
  const restrictionBits = [
    grab(text, /\b((?:new users? only|existing users? only|first\s*(?:order|transaction)\s*only)[^.,;]{0,60})/i),
    oncePer,
    // Alcohol restriction stated as an exclusion is surfaced as a
    // restriction too, so Q&A/preview never imply it applies to alcohol.
    exclClauses.find((c) => /\balcohol\b/i.test(c)) ?? null,
  ].filter((v, i, a): v is string => !!v && a.indexOf(v) === i);
  set("restrictions", restrictionBits.length ? restrictionBits.join("; ") : null, 0.8);
  // Explicit eligibility statements first, full list preserved:
  // "Eligible cards: A and B." / "valid on all X credit cards" /
  // "for X credit cardholders only" / "only for X cards". A bare
  // "with X Bank cards" is NOT explicit eligibility and stays null.
  const eligibleList = grab(text, /\beligible\s+cards?\s*[:\-]\s*([^.;]{4,220})/i)
    ?? grab(text, /\b(?:valid|applicable|eligible)\s+(?:on|for|to)\s+((?:all\s+)?[^.;]{4,160}?(?:cards?|cardholders?)(?:\s+only)?)\b/i)
    ?? grab(text, /\bfor\s+((?:all\s+)?[A-Z][^.;]{3,120}?(?:credit|debit)\s+cardholders?)(?:\s+only)?\b/)
    ?? grab(text, /\bonly\s+for\s+((?:all\s+)?[^.;]{4,140}?(?:cards?|cardholders?))\b/i);
  if (eligibleList) {
    set("eligibleCards",
      eligibleList.replace(/\s+(?:valid|offer ends?).*$/i, "").trim(), 0.9);
  } else {
    set("eligibleCards", grab(text, /\b((?:eligible|applicable)\s*(?:on|for|to)?\s*[^.]{0,100}?(?:cards?|cardholders?)[^.]{0,40})/i), 0.65);
  }
  if (!o.eligibleCards && o.bank && (o.cardType === "credit" || o.cardType === "debit" || o.cardType === "both")) {
    // Generic wording like "HDFC Bank credit cards:" — eligibility is the
    // bank's cards of that type generally, NOT specific variants (none named).
    // Bank short forms count too ("Kotak Bank credit cards" for
    // Kotak Mahindra Bank) — eligibility is still the bank's cards
    // of that type generally, no variant invented.
    const bankForms = [...new Set([
      o.bank,
      o.bank.replace(/\s+(?:Mahindra|Small Finance|of India)\b.*$/i, " Bank"),
      `${o.bank.split(" ")[0]} Bank`,
      o.bank.split(" ")[0]!,
    ])].sort((a, b) => b.length - a.length);
    let gm: RegExpMatchArray | null = null;
    for (const form of bankForms) {
      const generic = new RegExp(
        `${form.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+")}\\s+(credit|debit)(?:\\s+and\\s+(credit|debit))?\\s+(?:cards?|cardholders?)\\b(?!\\s+(?:excluded|not eligible))`, "i");
      gm = text.match(generic);
      if (gm) break;
    }
    if (gm) set("eligibleCards", `${o.bank} ${gm[2] ? `${gm[1].toLowerCase()} and ${gm[2].toLowerCase()}` : gm[1].toLowerCase()} cards`, 0.8);
  }
  if (!o.eligibleCards && o.bank) {
    // Named variant heading, e.g. "HDFC Regalia Gold: 20% off…" or
    // "HDFC Regalia Gold card — …". Eligibility is that variant only;
    // card type is inferred only for variants whose type is known from
    // the card catalogue, never guessed from the bank name alone.
    const KNOWN_VARIANTS: Record<string, "credit" | "debit"> = {
      "regalia gold": "credit", "regalia": "credit", "infinia": "credit",
      "diners club black": "credit", "moneyback+": "credit", "moneyback": "credit",
      "bizpower": "credit", "bizblack": "credit", "business regalia": "credit",
      "amazon pay": "credit", "flipkart": "credit", "magnus": "credit",
      "neo": "credit", "cashback": "credit", "millennia debit": "debit",
      "women advantage": "debit", "priority debit": "debit",
      "signature legend": "credit", "legend": "credit", "tiger": "credit",
      "platinum aura edge": "credit", "pioneer heritage": "credit",
      "iconia": "credit", "celesta": "credit", "nexxt": "credit",
      "platinum plus debit": "debit", "sapphiro": "credit", "emeralde": "credit",
      "atlas": "credit", "magnus burgundy": "credit", "select": "credit",
      "simplyclick": "credit", "simplysave": "credit", "prime": "credit",
    };
    const alias = o.bank.replace(/\s+Bank$/i, "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const cap = "[A-Z][A-Za-z0-9+]*(?:\\s+(?:[A-Z][A-Za-z0-9+]*|\\+)){0,3}?";
    const named = text.match(new RegExp(
      `\\b(?:${alias}(?:\\s+Bank)?)\\s+(${cap})\\s*(?:(credit|debit)\\s+)?cards?\\b`, "i"))
      // "Offer for IndusInd Bank Signature Legend cardholders: …"
      ?? text.match(new RegExp(
        `\\b(?:${alias}(?:\\s+Bank)?)\\s+(${cap})\\s+cardholders?\\b`, "i"))
      // "IndusInd Bank offer for Signature Legend Credit Card: …"
      ?? text.match(new RegExp(
        `\\b(?:${alias}(?:\\s+Bank)?)\\b[^.]{0,24}?\\bfor\\s+(?:the\\s+)?(${cap})\\s+(credit|debit)\\s+cards?\\b`, "i"))
      // Variant named before the bank: "Signature Legend Credit Card
      // offer: … with IndusInd Bank" — bank is known from the text, the
      // capitalised variant directly precedes credit/debit card.
      ?? text.match(new RegExp(
        `(?:^|[.:;]\\s*)(${cap})\\s+(credit|debit)\\s+cards?\\b`, "i"))
      ?? text.match(new RegExp(
        `^\\s*(?:${alias}(?:\\s+Bank)?)\\s+([A-Z][A-Za-z0-9+]*(?:\\s+[A-Z][A-Za-z0-9+]*){0,3}?)\\s*[:\\-–]`, "im"));
    const variant = named?.[1]?.trim().replace(/\s+/g, " ")
      .replace(/^(?:offer|offers)\s+for\s+/i, "");
    if (variant && !/^(bank|credit|debit|cards?|offer|offers)$/i.test(variant)
      && !/\b(bank|credit|debit|cards?|offer|offers)\b/i.test(variant)
      && variant.split(" ").every((w) => /^[A-Z0-9+]/.test(w))) {
      set("eligibleCards", `${o.bank} ${variant}`, 0.78);
      const stated = (named as RegExpMatchArray)[2]?.toLowerCase();
      const known = KNOWN_VARIANTS[variant.toLowerCase()];
      if (!o.cardType && (stated === "credit" || stated === "debit")) set("cardType", stated, 0.9);
      else if (!o.cardType && known) set("cardType", known, 0.8);
    }
  }
  set("excludedCards",
    grab(text, /\bexcluded\s+cards?\s*[:\-]\s*([^.;]{4,180})/i)
    ?? grab(text, /\b((?:corporate|commercial|business|debit|credit)[^.]{0,50}?(?:excluded|not eligible)[^.]{0,30})/i), 0.75);
  if (/\bemi\b/i.test(text)) set("emiEligible", !/emi[^.]{0,30}\b(not|excluded)\b/i.test(text), 0.75);
  if (/registration|activate|enrol/i.test(text)) set("activationRequired", true, 0.7);
  const pays = ["UPI", "net banking", "wallet", "EMI", "credit card", "debit card"]
    .filter((p) => lower.includes(p.toLowerCase()));
  if (pays.length) set("paymentMethods", pays.join(", "), 0.6);

  const firstLine = text.split(/\n|(?<=\.)\s+/).map((s) => s.trim()).filter((s) => s.length >= 12)[0] ?? null;
  if (o.merchant || o.bank) {
    const benefit = o.cashbackPercent ? `${o.upTo ? "Up to " : ""}${o.cashbackPercent}% cashback`
      : o.discountPercent ? `${o.upTo ? "Up to " : ""}${o.discountPercent}% off`
      : o.cashbackAmount ? `₹${o.cashbackAmount.toLocaleString("en-IN")} cashback`
      : o.discountFlat ? `₹${o.discountFlat.toLocaleString("en-IN")} off`
      : o.maxDiscount ? `Up to ₹${o.maxDiscount.toLocaleString("en-IN")} ${o.benefitKind === "cashback" ? "cashback" : "off"}` : "Offer";
    set("title", `${benefit}${o.merchant ? ` at ${o.merchant}` : ""}${o.bank ? ` with ${o.bank}` : ""}`, 0.7);
  } else if (firstLine) set("title", firstLine.slice(0, 120), 0.45);
  if (firstLine) set("description", firstLine.slice(0, 300), 0.5);
  set("terms", text.slice(0, 4000), 0.9);
  if (opts.sourceUrl) { set("sourceUrl", opts.sourceUrl, 1); try { set("sourceName", new URL(opts.sourceUrl).hostname.replace(/^www\./, ""), 0.9); } catch { /* validated earlier */ } }

  const required: (keyof ExtractedOffer)[] = ["title", "bank", "merchant", "cardType", "endDate"];
  const hasBenefit = o.discountPercent !== null || o.discountFlat !== null || o.cashbackAmount !== null
    || o.cashbackPercent !== null || o.rewardPoints !== null || o.voucherValue !== null
    || (o.maxDiscount !== null && o.benefitKind !== null); // "up to ₹500 off" cap-only
  const missing = required.filter((k) => !o[k]).map(String);
  if (!hasBenefit) missing.push("benefit value");
  if (o.minSpend === null) missing.push("minimum spend");
  if (!o.eligibleCards) missing.push("eligible cards");
  if (o.maxDiscount === null && (o.discountPercent !== null || o.cashbackPercent !== null)) missing.push("maximum discount/cap");

  const warnings: string[] = [];
  const today = opts.today ?? new Date().toISOString().slice(0, 10);
  let status: ImportStatus = "pending-verification";
  if (o.endDate && o.endDate < today) { status = "expired"; warnings.push(`End date ${o.endDate} is in the past — this offer appears expired.`); }
  if (o.startDate && o.endDate && o.startDate > o.endDate) { status = "needs-review"; warnings.push("Start date is after end date — check the validity dates."); }
  if (!hasBenefit) { status = status === "expired" ? status : "needs-review"; warnings.push("No discount/cashback/reward value could be extracted."); }
  if (o.discountPercent !== null && o.discountPercent > 90) warnings.push("Discount above 90% — verify carefully before approving.");
  if (missing.length) warnings.push(`Not specified in the source: ${missing.join(", ")}. Nothing was guessed.`);

  const vals = Object.values(conf);
  const confidence = vals.length ? Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 100) / 100 : 0;
  return {
    offer: o, fieldConfidence: conf, confidence, missing, warnings, status,
    sourceTier: classifySourceTier(o.sourceUrl, o.bank, o.merchant), sanitisedText: text,
  };
}

export interface CatalogueLike {
  id: string; merchant: string; title: string; issuer: string; code?: string;
  validTill?: string | null; sourceUrl?: string; discountValue?: number;
  minSpend?: number | null; maxBenefit?: number | null; eligibleCards?: string;
}
export interface DuplicateMatch { id: string; title: string; score: number; diffs: string[]; source?: "catalogue" | "personal" }
const norm = (s: string | null | undefined) => (s ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
/** Same merchant, allowing a qualified name ("District Dining" vs the
 *  catalogue's "District", "Amazon.in" vs "Amazon"). */
const merchantMatchOf = (a: string, b: string): boolean => {
  const x = norm(a), y = norm(b);
  return !!x && !!y && (x === y || (Math.min(x.length, y.length) >= 4 && (x.startsWith(y) || y.startsWith(x))));
};
export function findDuplicates(o: ExtractedOffer, catalogue: CatalogueLike[]): DuplicateMatch[] {
  const out: DuplicateMatch[] = [];
  const bankKey = (s: string | null | undefined) => norm(s).replace(/bank$/, "");
  for (const c of catalogue) {
    let score = 0; const diffs: string[] = [];
    const merchantMatch = !!o.merchant && merchantMatchOf(o.merchant, c.merchant);
    const codeMatch = !!o.promoCode && !!c.code && o.promoCode.toUpperCase() === c.code.toUpperCase();
    const sourceMatch = !!o.sourceUrl && !!c.sourceUrl && o.sourceUrl === c.sourceUrl;
    const bankMatch = !!o.bank && !!c.issuer
      && (bankKey(c.issuer).includes(bankKey(o.bank)) || bankKey(o.bank).includes(bankKey(c.issuer)));
    const validityMatch = !!o.endDate && !!c.validTill && o.endDate === c.validTill;
    const val = o.cashbackPercent ?? o.discountPercent ?? o.cashbackAmount ?? o.discountFlat;
    const benefitMatch = val !== null && c.discountValue !== undefined && val === c.discountValue;
    const capMatch = o.maxDiscount !== null && c.maxBenefit != null && o.maxDiscount === c.maxBenefit;
    const minMatch = o.minSpend !== null && c.minSpend != null && o.minSpend === c.minSpend;
    const eligMatch = !!o.eligibleCards && !!c.eligibleCards
      && (norm(c.eligibleCards).includes(norm(o.eligibleCards).replace(/bank/g, ""))
        || norm(o.eligibleCards).includes(bankKey(c.issuer)));
    if (sourceMatch) score += 0.45;
    if (merchantMatch) score += 0.2; else if (o.merchant) diffs.push(`merchant ${o.merchant} vs ${c.merchant}`);
    if (bankMatch) score += 0.15;
    if (codeMatch) score += 0.3;
    else if (o.promoCode && c.code) diffs.push(`code ${o.promoCode} vs existing ${c.code}`);
    if (o.endDate && c.validTill) { if (validityMatch) score += 0.1; else diffs.push(`validity ${o.endDate} vs existing ${c.validTill}`); }
    if (o.title && c.title) {
      if (norm(o.title) === norm(c.title)) score += 0.25;
      else if (norm(o.title).slice(0, 24) === norm(c.title).slice(0, 24)) score += 0.2;
      else {
        const words = (t: string) => new Set(t.toLowerCase().split(/[^a-z0-9%]+/)
          .filter((w) => w.length > 2 && !["the", "with", "off", "offer", "bank", "card", "cards"].includes(w)));
        const a = words(o.title), b = words(c.title);
        const shared = [...a].filter((w) => b.has(w)).length;
        const jaccard = a.size + b.size - shared > 0 ? shared / (a.size + b.size - shared) : 0;
        if (jaccard >= 0.5) score += 0.2;
        else if (a.size && shared / a.size >= 0.5) score += 0.15;
      }
    }
    if (val !== null && c.discountValue !== undefined) {
      if (benefitMatch) score += 0.1;
      else diffs.push(`benefit ${val} vs existing ${c.discountValue}`);
    }
    if (capMatch) score += 0.05;
    else if (o.maxDiscount !== null && c.maxBenefit != null) diffs.push(`cap ${o.maxDiscount} vs existing ${c.maxBenefit}`);
    if (minMatch) score += 0.05;
    else if (o.minSpend !== null && c.minSpend != null) diffs.push(`min spend ${o.minSpend} vs existing ${c.minSpend}`);
    if (eligMatch) score += 0.05;
    // Identical-core floor: merchant + bank + benefit + validity all equal
    // is the same offer even when titles are worded differently and no
    // code/source is present (was only 55%). Any core difference (benefit,
    // validity, code, cap, min-spend) blocks the floor, so a changed-terms
    // update still scores as merely similar.
    const coreDiff = diffs.some((d) => /^(benefit|validity|code|cap|min spend)/.test(d));
    if (merchantMatch && bankMatch && benefitMatch && validityMatch && !coreDiff)
      score = Math.max(score, codeMatch || sourceMatch ? 0.97 : 0.92);
    else if (merchantMatch && bankMatch && benefitMatch && (codeMatch || sourceMatch) && !coreDiff)
      score = Math.max(score, 0.95);
    else if (sourceMatch && merchantMatch) score = Math.max(score, 0.9);
    score = Math.min(1, score);
    // Anchor rule: a duplicate warning needs a merchant, promo-code or
    // source-URL match. Bank/title/benefit/date similarity alone must never
    // warn across different merchants.
    const crossMerchant = !!o.merchant && !!c.merchant && !merchantMatch && !codeMatch && !sourceMatch;
    if (!crossMerchant && (merchantMatch || codeMatch || sourceMatch) && score >= 0.45)
      out.push({ id: c.id, title: c.title, score: Math.round(score * 100) / 100, diffs, source: "catalogue" });
  }
  return out.sort((a, b) => b.score - a.score).slice(0, 5);
}

/** Compare extracted vs an official-source extraction; flag, never overwrite. */
export function compareExtractions(a: ExtractedOffer, b: ExtractedOffer): { field: string; extracted: string; official: string }[] {
  const fields: (keyof ExtractedOffer)[] = ["discountPercent", "discountFlat", "cashbackPercent",
    "cashbackAmount", "minSpend", "maxDiscount", "endDate", "cardType", "promoCode", "bank", "merchant"];
  const out: { field: string; extracted: string; official: string }[] = [];
  for (const f of fields) {
    const x = a[f], y = b[f];
    if (x !== null && y !== null && String(x) !== String(y))
      out.push({ field: String(f), extracted: String(x), official: String(y) });
  }
  return out;
}

/** Import-session counts. Identities that always hold:
 *  total = extracted + failed; pending ⊆ extracted; duplicates ⊆ pending;
 *  rejected ⊆ extracted; verified ⊆ extracted;
 *  publishedThisMonth ⊆ verified. A REJECTED session was extracted and
 *  then rejected by the user — it is not a failed extraction and must
 *  not shrink `extracted` or inflate `failed`. A session the user has
 *  already saved/submitted ("saved-personal" / "submitted-community")
 *  is extracted but no longer pending — it must not inflate both. */
export function importStats(sessions: { status: string; createdAt: string }[], now = new Date()) {
  const month = now.toISOString().slice(0, 7);
  const failed = sessions.filter((s) => s.status === "failed").length;
  return {
    total: sessions.length,
    extracted: sessions.length - failed,
    rejected: sessions.filter((s) => s.status === "rejected").length,
    verified: sessions.filter((s) => s.status === "verified" || s.status === "published").length,
    pending: sessions.filter((s) => ["extracted", "pending-verification", "needs-review", "partially-verified", "draft", "duplicate"].includes(s.status)).length,
    duplicates: sessions.filter((s) => s.status === "duplicate").length,
    failed,
    publishedThisMonth: sessions.filter((s) => s.status === "published" && s.createdAt.startsWith(month)).length,
  };
}
