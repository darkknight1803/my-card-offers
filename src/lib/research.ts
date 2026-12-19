// ============================================================================
// Autonomous Offer Research — deterministic pipeline (pure, unit-checked).
//
// Accuracy first: AI/researchers may DISCOVER and EXTRACT candidates, but
// every decision that touches money, eligibility, dates, duplicates or
// publication is made here by deterministic code. A candidate can only be
// published after validateCandidate() passes with an official https source,
// real terms and explicit eligibility. Unknowns stay unknown ("not stated")
// — nothing in this module invents offer terms.
// ============================================================================

import type { CatalogueOffer } from "../data/catalogue";

export type CandidateStatus =
  | "discovered" | "researching" | "pending-verification" | "verified"
  | "needs-reverification" | "expired" | "withdrawn" | "rejected";

export const CANDIDATE_STATUSES: CandidateStatus[] = [
  "discovered", "researching", "pending-verification", "verified",
  "needs-reverification", "expired", "withdrawn", "rejected",
];

export interface OfferCandidate {
  id: string;
  status: CandidateStatus;
  merchant: string;
  issuer: string;
  category: string;
  title: string;
  terms: string;
  eligibleCards: string;
  matchBanks: string[];
  matchNetworks: string[];
  matchCardKeywords?: string[];
  scope: "card" | "bank" | "network";
  sourceType: "bank" | "network" | "merchant" | "platform" | "upi";
  discountType: CatalogueOffer["discountType"];
  discountValue: number;
  upTo: boolean;
  /** null = not stated in official terms. Never guessed. */
  minSpend: number | null;
  maxBenefit: number | null;
  code: string;
  validFrom: string | null;
  validTill: string | null;
  /** True only when the official source explicitly states no end date /
   *  ongoing benefit. Distinct from "we don't know". */
  noEndDateStated: boolean;
  emiOnly: boolean;
  channel: "online" | "offline" | "any";
  timing: string;
  sourceUrl: string;
  sourceName: string;
  /** Verbatim-ish evidence snippet from the official page. */
  evidence: string;
  /** 0..1 extractor confidence. Low confidence => human review. */
  confidence: number;
  discoveredAt: string;
  lastVerified: string | null;
  dedupeKey: string;
  duplicateOf?: string;
  rejectionReason?: string;
}

export type CandidateInput = Partial<OfferCandidate> & {
  merchant: string; issuer: string; title: string;
};

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().replace(/\s+/g, " ");
export const slugify = (s: string) => norm(s).replace(/ /g, "-");

/** Stable identity for duplicate protection. Dates are deliberately NOT in
 *  the key: the same campaign re-issued with new dates must collide so it
 *  is treated as an update, not a second record. */
export function dedupeKeyFor(c: {
  merchant: string; issuer: string; discountType: string;
  discountValue: number; code?: string; emiOnly?: boolean;
}): string {
  return [norm(c.merchant), norm(c.issuer), c.discountType,
    String(c.discountValue), norm(c.code ?? ""), c.emiOnly ? "emi" : "std"].join("|");
}

export function normaliseCandidate(input: CandidateInput, nowISO: string): OfferCandidate {
  const c: OfferCandidate = {
    id: input.id ?? `cand-${slugify(input.merchant)}-${slugify(input.issuer)}-${Math.abs(hash(dedupeKeyFor({
      merchant: input.merchant, issuer: input.issuer,
      discountType: input.discountType ?? "percent",
      discountValue: input.discountValue ?? 0, code: input.code, emiOnly: input.emiOnly,
    })))}`,
    status: input.status ?? "discovered",
    merchant: input.merchant.trim(),
    issuer: input.issuer.trim(),
    category: input.category?.trim() || "Other",
    title: input.title.trim(),
    terms: input.terms?.trim() ?? "",
    eligibleCards: input.eligibleCards?.trim() ?? "",
    matchBanks: (input.matchBanks ?? []).map((b) => b.toLowerCase().trim()).filter(Boolean),
    matchNetworks: input.matchNetworks ?? [],
    matchCardKeywords: input.matchCardKeywords,
    scope: input.scope ?? "bank",
    sourceType: input.sourceType ?? "bank",
    discountType: input.discountType ?? "percent",
    discountValue: Number(input.discountValue) || 0,
    upTo: !!input.upTo,
    minSpend: input.minSpend ?? null,
    maxBenefit: input.maxBenefit ?? null,
    code: (input.code ?? "").trim().toUpperCase(),
    validFrom: input.validFrom ?? null,
    validTill: input.validTill ?? null,
    noEndDateStated: !!input.noEndDateStated,
    emiOnly: !!input.emiOnly,
    channel: input.channel ?? "any",
    timing: input.timing ?? "",
    sourceUrl: input.sourceUrl?.trim() ?? "",
    sourceName: input.sourceName?.trim() ?? "",
    evidence: input.evidence?.trim() ?? "",
    confidence: Math.min(1, Math.max(0, input.confidence ?? 0)),
    discoveredAt: input.discoveredAt ?? nowISO,
    lastVerified: input.lastVerified ?? null,
    dedupeKey: "",
    duplicateOf: input.duplicateOf,
    rejectionReason: input.rejectionReason,
  };
  c.dedupeKey = dedupeKeyFor(c);
  return c;
}

function hash(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return h;
}

export interface ValidationResult { ok: boolean; errors: string[]; warnings: string[] }

/** Gate for publication. `forPublish` adds the verified-evidence bar. */
export function validateCandidate(c: OfferCandidate, opts: { forPublish?: boolean; today?: string } = {}): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  if (!c.merchant) errors.push("merchant missing");
  if (!c.issuer) errors.push("issuer missing");
  if (!c.title) errors.push("title missing");
  if (!/^https:\/\/[^\s]+$/.test(c.sourceUrl)) errors.push("official https source URL required");
  if (c.discountType === "percent" || c.discountType === "cashbackPercent" || c.discountType === "waiverPercent") {
    if (!(c.discountValue > 0 && c.discountValue <= 100)) errors.push("percentage discount must be 1-100");
  } else if (c.discountType !== "bogo" && !(c.discountValue > 0)) {
    errors.push("discount value must be positive");
  }
  if (c.minSpend !== null && c.minSpend < 0) errors.push("min spend cannot be negative");
  if (c.maxBenefit !== null && c.maxBenefit <= 0) errors.push("max benefit must be positive when stated");
  const dateOk = (d: string | null) => d === null || /^\d{4}-\d{2}-\d{2}$/.test(d);
  if (!dateOk(c.validFrom) || !dateOk(c.validTill)) errors.push("validity dates must be yyyy-mm-dd");
  if (c.validFrom && c.validTill && c.validFrom > c.validTill) errors.push("validFrom after validTill");
  if (opts.today && c.validTill && c.validTill < opts.today) errors.push("offer already expired");
  if (c.minSpend === null) warnings.push("minimum spend not stated in official terms");
  if (c.maxBenefit === null && c.discountType !== "bogo") warnings.push("maximum benefit not stated");
  if (opts.forPublish) {
    if (c.terms.length < 20) errors.push("full terms required before publishing");
    if (c.eligibleCards.length < 4) errors.push("explicit eligible cards required before publishing");
    if (!c.evidence) errors.push("verification evidence required before publishing");
    if (!c.lastVerified) errors.push("last-verified date required before publishing");
    if (!c.validTill && !c.noEndDateStated) errors.push("expiry date required, or explicit 'no end date stated' evidence");
    if (c.confidence < 0.7) errors.push("confidence below 0.7 — human review required");
    if (c.scope === "card" && !(c.matchCardKeywords?.length)) {
      warnings.push("card-scope offer without card keywords — eligibility may be over-claimed");
    }
  }
  return { ok: errors.length === 0, errors, warnings };
}

/* ---------------------------------------------------------- status machine */
const TRANSITIONS: Record<CandidateStatus, CandidateStatus[]> = {
  "discovered": ["researching", "pending-verification", "rejected", "expired", "withdrawn"],
  "researching": ["pending-verification", "rejected", "expired", "withdrawn"],
  "pending-verification": ["verified", "rejected", "expired", "withdrawn", "researching"],
  "verified": ["needs-reverification", "expired", "withdrawn"],
  "needs-reverification": ["verified", "expired", "withdrawn", "rejected"],
  "expired": ["needs-reverification"], // only if official extension evidence appears
  "withdrawn": [],
  "rejected": ["discovered"], // re-discovery with new evidence
};
export const canTransition = (from: CandidateStatus, to: CandidateStatus) =>
  TRANSITIONS[from].includes(to);

export function transition(c: OfferCandidate, to: CandidateStatus, today?: string): OfferCandidate {
  if (!canTransition(c.status, to)) {
    throw new Error(`Illegal research status transition ${c.status} -> ${to}`);
  }
  if (to === "verified") {
    const v = validateCandidate({ ...c, lastVerified: c.lastVerified ?? today ?? null }, { forPublish: true, today });
    if (!v.ok) throw new Error(`Cannot verify candidate: ${v.errors.join("; ")}`);
    return { ...c, status: to, lastVerified: c.lastVerified ?? today ?? null };
  }
  return { ...c, status: to };
}

/* ------------------------------------------------------------- duplicates */
export type DuplicateKind = "exact" | "updated-dates" | "same-campaign" | "similar" | "none";
export interface DuplicateVerdict { kind: DuplicateKind; matchId: string | null; reason: string }

type OfferLike = {
  id: string; merchant: string; issuer: string; discountType: string;
  discountValue: number; code?: string; emiOnly?: boolean;
  validFrom?: string | null; validTill?: string | null; title?: string;
};

export function detectDuplicate(c: OfferCandidate, existing: OfferLike[]): DuplicateVerdict {
  for (const e of existing) {
    if (e.id === c.id) continue;
    const sameCore = dedupeKeyFor(e) === c.dedupeKey;
    if (sameCore) {
      const sameDates = (e.validFrom ?? null) === c.validFrom && (e.validTill ?? null) === c.validTill;
      return sameDates
        ? { kind: "exact", matchId: e.id, reason: "Same merchant, issuer, discount, code and validity" }
        : { kind: "updated-dates", matchId: e.id, reason: "Same campaign with different validity — update, do not duplicate" };
    }
  }
  for (const e of existing) {
    if (e.id === c.id) continue;
    if (norm(e.merchant) === norm(c.merchant) && norm(e.issuer) === norm(c.issuer)
      && e.discountType === c.discountType) {
      return { kind: "same-campaign", matchId: e.id, reason: "Same merchant + issuer + discount type; check eligible-card variants before adding" };
    }
  }
  for (const e of existing) {
    if (e.id === c.id) continue;
    if (norm(e.merchant) === norm(c.merchant) && norm(e.title ?? "") === norm(c.title) && c.title) {
      return { kind: "similar", matchId: e.id, reason: "Same merchant and headline from another issuer/source" };
    }
  }
  return { kind: "none", matchId: null, reason: "No duplicate found" };
}

/* ----------------------------------------------------------- classification */
const CATEGORY_HINTS: [string, string[]][] = [
  ["Travel", ["flight", "hotel", "travel", "irctc", "train", "airline", "trip"]],
  ["Food", ["food", "dining", "restaurant", "pizza", "burger", "coffee", "zomato", "swiggy"]],
  ["Groceries", ["grocery", "groceries", "blinkit", "zepto", "bigbasket", "hypermarket"]],
  ["Electronics", ["electronics", "digital", "croma", "vijay sales", "haier", "samsung", "lg", "sony"]],
  ["Entertainment", ["movie", "cinema", "bookmyshow", "pvr", "netflix", "spotify", "district"]],
  ["Fuel", ["fuel", "petrol", "diesel"]],
  ["Fashion", ["fashion", "myntra", "ajio", "zudio", "westside", "pantaloons"]],
  ["Shopping", ["shopping", "amazon", "flipkart", "meesho", "nykaa"]],
];
export function classifyCandidate(c: OfferCandidate): string {
  if (c.category && c.category !== "Other") return c.category;
  const hay = norm(`${c.merchant} ${c.title}`);
  for (const [cat, hints] of CATEGORY_HINTS) {
    if (hints.some((h) => hay.split(" ").includes(h) || hay.includes(h))) return cat;
  }
  return "Other";
}

/* ------------------------------------------------------- expiry & changes */
export function expiryState(c: { validTill: string | null }, today: string): "expired" | "expiring-soon" | "live" | "no-end-date" {
  if (!c.validTill) return "no-end-date";
  if (c.validTill < today) return "expired";
  const days = Math.round((Date.parse(c.validTill) - Date.parse(today)) / 86_400_000);
  return days <= 7 ? "expiring-soon" : "live";
}

export interface OfferChange { field: string; from: unknown; to: unknown }
const DIFF_FIELDS = ["merchant", "issuer", "title", "terms", "eligibleCards", "discountType",
  "discountValue", "upTo", "minSpend", "maxBenefit", "code", "validFrom", "validTill",
  "emiOnly", "timing", "sourceUrl"] as const;
export function diffOffer(before: Record<string, unknown>, after: Record<string, unknown>): OfferChange[] {
  const out: OfferChange[] = [];
  for (const f of DIFF_FIELDS) {
    const a = before[f] ?? null, b = after[f] ?? null;
    if (JSON.stringify(a) !== JSON.stringify(b)) out.push({ field: f, from: a, to: b });
  }
  return out;
}
/** Material changes (eligibility/money/dates) require human review. */
export const isMaterialChange = (changes: OfferChange[]) =>
  changes.some((ch) => ["eligibleCards", "discountType", "discountValue", "minSpend",
    "maxBenefit", "validTill", "emiOnly", "code"].includes(ch.field));

/* ------------------------------------------------------------ quality audit */
export interface QualityIssue { offerId: string; issue: string; severity: "high" | "medium" | "low" }
export function qualityAudit(offers: CatalogueOffer[], today: string): QualityIssue[] {
  const out: QualityIssue[] = [];
  const seen = new Map<string, string>();
  for (const o of offers) {
    const key = dedupeKeyFor(o);
    if (seen.has(key)) out.push({ offerId: o.id, issue: `duplicate of ${seen.get(key)}`, severity: "high" });
    seen.set(key, o.id);
    if (!/^https:\/\//.test(o.sourceUrl)) out.push({ offerId: o.id, issue: "missing official https source", severity: "high" });
    if (o.terms.length < 20) out.push({ offerId: o.id, issue: "terms too short to be complete", severity: "medium" });
    if (!o.validTill) out.push({ offerId: o.id, issue: "no expiry date stated on source — recheck", severity: "low" });
    if (o.validTill && o.validTill < today) out.push({ offerId: o.id, issue: "expired but still in catalogue file", severity: "medium" });
    if (o.minSpend === null) out.push({ offerId: o.id, issue: "minimum spend not stated", severity: "low" });
    if (o.maxBenefit === null && o.discountType !== "bogo") out.push({ offerId: o.id, issue: "maximum benefit not stated", severity: "low" });
    if (o.lastVerified < "2026-01-01") out.push({ offerId: o.id, issue: "stale verification date", severity: "medium" });
  }
  return out;
}

/* ------------------------------------------------- schedules, budgets, caps */
export interface ResearchSchedule {
  discoveryHours: number; priorityBankHours: number; reverifyHours: number;
  merchantHours: number; giftCardHours: number; auditHours: number; qualityAuditDays: number;
}
export const DEFAULT_SCHEDULE: ResearchSchedule = {
  discoveryHours: 6, priorityBankHours: 12, reverifyHours: 24,
  merchantHours: 24, giftCardHours: 24, auditHours: 24, qualityAuditDays: 7,
};
export function nextRunISO(lastRunISO: string | null, intervalHours: number, nowISO: string): string {
  if (!lastRunISO) return nowISO;
  const next = Date.parse(lastRunISO) + intervalHours * 3_600_000;
  return new Date(Math.max(next, Date.parse(nowISO))).toISOString();
}

export interface BudgetConfig {
  perDomainPerHour: number; maxSearchesPerCycle: number;
  maxCycleMinutes: number; failureThreshold: number; pauseHoursOnFailure: number;
}
export const DEFAULT_BUDGET: BudgetConfig = {
  perDomainPerHour: 12, maxSearchesPerCycle: 60,
  maxCycleMinutes: 45, failureThreshold: 3, pauseHoursOnFailure: 12,
};
/** Pure rate-limit decision: timestamps of prior requests to one domain. */
export function allowRequest(priorTimestamps: number[], nowMs: number, cfg: BudgetConfig = DEFAULT_BUDGET): boolean {
  const hourAgo = nowMs - 3_600_000;
  return priorTimestamps.filter((t) => t > hourAgo).length < cfg.perDomainPerHour;
}
export const backoffMs = (attempt: number) => Math.min(60_000, 1000 * 2 ** Math.max(0, attempt));

/* --------------------------------------------------------- source directory */
export interface ResearchSource {
  id: string; name: string; kind: "bank" | "network" | "merchant" | "platform";
  category: string; /** Official domain only when confident; null = admin to fill. Never invented. */
  domain: string | null; priority: 1 | 2 | 3; active: boolean;
}
const src = (name: string, kind: ResearchSource["kind"], category: string,
  domain: string | null, priority: 1 | 2 | 3 = 2): ResearchSource =>
  ({ id: slugify(name), name, kind, category, domain, priority, active: true });

export const SOURCE_DIRECTORY: ResearchSource[] = [
  // Banks / issuers
  src("HDFC Bank", "bank", "Bank", "hdfc.bank.in", 1),
  src("ICICI Bank", "bank", "Bank", "icici.bank.in", 1),
  src("Axis Bank", "bank", "Bank", "axis.bank.in", 1),
  src("SBI Card", "bank", "Bank", "sbicard.com", 1),
  src("State Bank of India", "bank", "Bank", "sbi.co.in", 1),
  src("Kotak Mahindra Bank", "bank", "Bank", "kotak.bank.in", 1),
  src("IndusInd Bank", "bank", "Bank", "indusind.bank.in", 2),
  src("IDFC FIRST Bank", "bank", "Bank", "idfcfirstbank.com", 2),
  src("AU Small Finance Bank", "bank", "Bank", "aubank.in", 2),
  src("RBL Bank", "bank", "Bank", "rbl.bank.in", 2),
  src("Yes Bank", "bank", "Bank", "yesbank.in", 2),
  src("Federal Bank", "bank", "Bank", "federalbank.co.in", 2),
  src("Bank of Baroda", "bank", "Bank", "bankofbaroda.in", 2),
  src("BOBCARD", "bank", "Bank", "bobcard.co.in", 2),
  src("Punjab National Bank", "bank", "Bank", "pnbindia.in", 3),
  src("Canara Bank", "bank", "Bank", "canarabank.bank.in", 2),
  src("Union Bank of India", "bank", "Bank", "unionbankofindia.co.in", 3),
  src("HSBC India", "bank", "Bank", "hsbc.co.in", 2),
  src("Standard Chartered India", "bank", "Bank", "sc.com", 3),
  src("American Express India", "bank", "Bank", "americanexpress.com", 1),
  src("OneCard", "bank", "Bank", null, 3),
  // Networks
  src("Visa", "network", "Network", "visa.co.in", 1),
  src("Mastercard", "network", "Network", "mastercard.co.in", 2),
  src("RuPay", "network", "Network", "rupay.co.in", 1),
  src("Diners Club", "network", "Network", null, 3),
  // Electronics
  src("Reliance Digital", "merchant", "Electronics", "reliancedigital.in", 1),
  src("Croma", "merchant", "Electronics", "croma.com", 1),
  src("Vijay Sales", "merchant", "Electronics", "vijaysales.com", 2),
  src("Samsung", "merchant", "Electronics", "samsung.com", 3),
  src("Apple", "merchant", "Electronics", "apple.com", 3),
  src("HP", "merchant", "Electronics", "hp.com", 3),
  src("Dell", "merchant", "Electronics", "dell.com", 3),
  src("Lenovo", "merchant", "Electronics", "lenovo.com", 3),
  src("Haier", "merchant", "Electronics", "haier.com", 2),
  src("LG", "merchant", "Electronics", "lg.com", 3),
  src("Sony", "merchant", "Electronics", "sony.co.in", 3),
  // Fashion
  src("Max Fashion", "merchant", "Fashion", "maxfashion.in", 2),
  src("Zudio", "merchant", "Fashion", null, 3),
  src("Myntra", "merchant", "Fashion", "myntra.com", 1),
  src("AJIO", "merchant", "Fashion", "ajio.com", 1),
  src("Pantaloons", "merchant", "Fashion", "pantaloons.com", 3),
  src("Westside", "merchant", "Fashion", "westside.com", 3),
  src("Lifestyle", "merchant", "Fashion", "lifestylestores.com", 3),
  src("Shoppers Stop", "merchant", "Fashion", "shoppersstop.com", 3),
  src("H&M", "merchant", "Fashion", "hm.com", 3),
  src("Zara", "merchant", "Fashion", "zara.com", 3),
  // Shopping
  src("Amazon", "merchant", "Shopping", "amazon.in", 1),
  src("Flipkart", "merchant", "Shopping", "flipkart.com", 1),
  src("Tata CLiQ", "merchant", "Shopping", "tatacliq.com", 2),
  src("Meesho", "merchant", "Shopping", "meesho.com", 3),
  src("Nykaa", "merchant", "Shopping", "nykaa.com", 2),
  src("FirstCry", "merchant", "Shopping", "firstcry.com", 3),
  src("JioMart", "merchant", "Shopping", "jiomart.com", 2),
  // Food
  src("Swiggy", "merchant", "Food", "swiggy.com", 1),
  src("Zomato", "merchant", "Food", "zomato.com", 1),
  src("Domino's", "merchant", "Food", "dominos.co.in", 2),
  src("Pizza Hut", "merchant", "Food", "pizzahut.co.in", 3),
  src("McDonald's", "merchant", "Food", null, 3),
  src("Burger King", "merchant", "Food", "burgerking.in", 3),
  src("KFC", "merchant", "Food", "kfc.co.in", 3),
  src("Starbucks", "merchant", "Food", "starbucks.in", 2),
  // Grocery
  src("Blinkit", "merchant", "Groceries", "blinkit.com", 1),
  src("Zepto", "merchant", "Groceries", "zeptonow.com", 1),
  src("BigBasket", "merchant", "Groceries", "bigbasket.com", 1),
  src("DMart", "merchant", "Groceries", "dmart.in", 2),
  src("Instamart", "merchant", "Groceries", "swiggy.com", 2),
  // Travel
  src("MakeMyTrip", "merchant", "Travel", "makemytrip.com", 1),
  src("Yatra", "merchant", "Travel", "yatra.com", 1),
  src("Cleartrip", "merchant", "Travel", "cleartrip.com", 2),
  src("ixigo", "merchant", "Travel", "ixigo.com", 1),
  src("IRCTC", "merchant", "Travel", "irctc.co.in", 2),
  src("Air India", "merchant", "Travel", "airindia.com", 1),
  src("IndiGo", "merchant", "Travel", "goindigo.in", 2),
  src("Akasa Air", "merchant", "Travel", "akasaair.com", 3),
  // Entertainment
  src("BookMyShow", "merchant", "Entertainment", "bookmyshow.com", 1),
  src("PVR INOX", "merchant", "Entertainment", "pvrcinemas.com", 1),
  src("District", "merchant", "Entertainment", "district.in", 2),
  src("Netflix", "merchant", "Entertainment", "netflix.com", 3),
  src("Spotify", "merchant", "Entertainment", "spotify.com", 3),
  // Gift-card platforms / authorised partners (research only; no checkout claims)
  src("GyFTR", "platform", "Gift Cards", "gyftr.com", 1),
  src("Woohoo", "platform", "Gift Cards", "woohoo.in", 2),
  src("SmartBuy", "platform", "Gift Cards", null, 2),
  src("Amazon Pay", "platform", "Gift Cards", "amazon.in", 2),
];

/* ------------------------------------------------------------ local state */
export interface ResearchJob {
  id: string; kind: "discovery" | "reverify" | "bank" | "merchant" | "gift-cards" | "audit" | "quality";
  target: string; status: "queued" | "running" | "done" | "failed" | "paused";
  queuedAt: string; note: string;
}
export interface ResearchRun {
  id: string; startedAt: string; finishedAt: string | null; trigger: string;
  sourcesChecked: number; discovered: number; verified: number; rejected: number;
  duplicatesPrevented: number; updated: number; errors: string[]; summary: string;
}
export interface ResearchState {
  paused: boolean;
  candidates: OfferCandidate[];
  jobs: ResearchJob[];
  runs: ResearchRun[];
  duplicatesPrevented: number;
  banksResearched: string[];
  merchantsResearched: string[];
  lastRunAt: string | null;
  /** Versioned change records (detectOfferChanges output). */
  history?: OfferVersionRecord[];
  schedule: ResearchSchedule;
  budget: BudgetConfig;
}

/** Honest seed: verified count comes from the live catalogue in the UI;
 *  research counters start at zero until real cycles run. */
export function emptyResearchState(): ResearchState {
  return {
    paused: false, candidates: [], jobs: [], runs: [],
    duplicatesPrevented: 0, banksResearched: [], merchantsResearched: [],
    lastRunAt: null, history: [], schedule: { ...DEFAULT_SCHEDULE }, budget: { ...DEFAULT_BUDGET },
  };
}
export function normaliseResearchState(raw: unknown): ResearchState {
  const base = emptyResearchState();
  if (!raw || typeof raw !== "object") return base;
  const r = raw as Partial<ResearchState>;
  return {
    paused: !!r.paused,
    candidates: Array.isArray(r.candidates) ? r.candidates : [],
    jobs: Array.isArray(r.jobs) ? r.jobs.slice(0, 50) : [],
    runs: Array.isArray(r.runs) ? r.runs.slice(0, 50) : [],
    duplicatesPrevented: Number(r.duplicatesPrevented) || 0,
    banksResearched: Array.isArray(r.banksResearched) ? r.banksResearched : [],
    merchantsResearched: Array.isArray(r.merchantsResearched) ? r.merchantsResearched : [],
    lastRunAt: r.lastRunAt ?? null,
    history: Array.isArray(r.history) ? r.history.slice(0, 100) : [],
    schedule: { ...DEFAULT_SCHEDULE, ...(r.schedule ?? {}) },
    budget: { ...DEFAULT_BUDGET, ...(r.budget ?? {}) },
  };
}

export interface ResearchStats {
  discovered: number; verifiedCandidates: number; awaiting: number;
  needsRecheck: number; expired: number; rejected: number;
  duplicatesPrevented: number; banksResearched: number; merchantsResearched: number;
}
export function researchStats(state: ResearchState): ResearchStats {
  const by = (s: CandidateStatus) => state.candidates.filter((c) => c.status === s).length;
  return {
    discovered: state.candidates.length,
    verifiedCandidates: by("verified"),
    awaiting: by("discovered") + by("researching") + by("pending-verification"),
    needsRecheck: by("needs-reverification"),
    expired: by("expired"),
    rejected: by("rejected"),
    duplicatesPrevented: state.duplicatesPrevented,
    banksResearched: state.banksResearched.length,
    merchantsResearched: state.merchantsResearched.length,
  };
}

export const RESEARCH_CAPABILITIES = [
  { id: "hunter", name: "AI Offer Hunter", role: "Discovers new offers on the discovery schedule" },
  { id: "verifier", name: "AI Offer Verifier", role: "Checks official bank and merchant sources" },
  { id: "updater", name: "AI Offer Updater", role: "Updates changed conditions and expiry dates" },
  { id: "card-researcher", name: "AI Card Researcher", role: "Discovers new cards and their benefits" },
  { id: "quality", name: "AI Quality Inspector", role: "Finds duplicates, missing terms and inaccurate records" },
] as const;

/** Convert a verified candidate into the admin-offer record shape the app
 *  already publishes (local admin offers / Supabase offers mapping). */
export function candidateToAdminOffer(c: OfferCandidate): Record<string, unknown> {
  return {
    merchant: c.merchant, title: c.title, category: classifyCandidate(c),
    issuer: c.issuer, terms: c.terms, eligibleCards: c.eligibleCards,
    matchBanks: c.matchBanks, matchNetworks: c.matchNetworks,
    matchCardKeywords: c.matchCardKeywords,
    discountType: c.discountType, discountValue: c.discountValue, upTo: c.upTo,
    minSpend: c.minSpend ?? 0, maxBenefit: c.maxBenefit ?? 0, code: c.code,
    validFrom: c.validFrom ?? "", validTill: c.validTill ?? "",
    sourceUrl: c.sourceUrl, sourceType: c.sourceType, scope: c.scope,
    timing: c.timing, emiOnly: c.emiOnly, verified: true,
    lastVerified: c.lastVerified, status: "active",
  };
}

/* ------------------------------------------- job queue + recovery machine */
/** Deterministic in-memory model of the research job queue semantics the
 *  Edge Function implements against Postgres (claim lock, retry/backoff,
 *  per-source failure pause, duplicate-execution prevention). Unit-tested
 *  here so recovery behaviour is evidence, not assertion. */
export interface QueuedJob extends ResearchJob { attempts: number; runAfterMs: number; lockedBy: string | null }
export class ResearchQueue {
  jobs: QueuedJob[] = [];
  private sourceFailures = new Map<string, { count: number; pausedUntilMs: number }>();
  constructor(private budget: BudgetConfig = DEFAULT_BUDGET) {}
  enqueue(kind: ResearchJob["kind"], target: string, nowMs: number): QueuedJob {
    const job: QueuedJob = {
      id: `job-${this.jobs.length + 1}-${kind}`, kind, target, status: "queued",
      queuedAt: new Date(nowMs).toISOString(), note: "", attempts: 0,
      runAfterMs: nowMs, lockedBy: null,
    };
    this.jobs.push(job);
    return job;
  }
  /** Claim oldest due job; a locked/running job can never be claimed twice. */
  claim(workerId: string, nowMs: number): QueuedJob | null {
    const job = this.jobs.find((j) => j.status === "queued" && j.runAfterMs <= nowMs
      && !this.isSourcePaused(j.target, nowMs));
    if (!job) return null;
    job.status = "running"; job.lockedBy = workerId; job.attempts++;
    return job;
  }
  complete(job: QueuedJob): void { job.status = "done"; job.lockedBy = null; }
  /** Fail: retry with exponential backoff until attempt cap, then failed.
   *  Repeated failures pause only that source — others keep running. */
  fail(job: QueuedJob, nowMs: number, maxAttempts = 3): void {
    job.lockedBy = null;
    const rec = this.sourceFailures.get(job.target) ?? { count: 0, pausedUntilMs: 0 };
    rec.count++;
    if (rec.count >= this.budget.failureThreshold) {
      rec.pausedUntilMs = nowMs + this.budget.pauseHoursOnFailure * 3_600_000;
    }
    this.sourceFailures.set(job.target, rec);
    if (job.attempts >= maxAttempts) { job.status = "failed"; return; }
    job.status = "queued";
    job.runAfterMs = nowMs + backoffMs(job.attempts);
  }
  isSourcePaused(target: string, nowMs: number): boolean {
    return (this.sourceFailures.get(target)?.pausedUntilMs ?? 0) > nowMs;
  }
}

/** End-to-end pipeline over a mock store: Discovery -> Extraction
 *  (normalise) -> Verification gate -> Dedupe -> Admin review decision ->
 *  insertion -> display eligibility. Returns evidence counts. Used by
 *  check.mjs; the same steps run in production cycles. */
export function runPipelineFixture(
  inputs: CandidateInput[], catalogue: CatalogueOffer[], today: string,
): { discovered: number; verified: number; inserted: number; rejected: number;
     duplicatesPrevented: number; heldForReview: number; displayable: CatalogueOffer[] } {
  const store: CatalogueOffer[] = [...catalogue];
  let verified = 0, inserted = 0, rejected = 0, duplicatesPrevented = 0, heldForReview = 0;
  for (const input of inputs) {
    const c = normaliseCandidate({ ...input, status: "pending-verification" }, `${today}T00:00:00Z`);
    const dup = detectDuplicate(c, store);
    if (dup.kind === "exact" || dup.kind === "updated-dates") { duplicatesPrevented++; continue; }
    const v = validateCandidate(c, { forPublish: true, today });
    if (!v.ok) { rejected++; continue; }
    if (dup.kind === "same-campaign" || dup.kind === "similar") { heldForReview++; continue; }
    const ok = transition(c, "verified", today);
    verified++;
    const offer = candidateToAdminOffer(ok);
    store.push({
      id: ok.id, merchant: ok.merchant, category: String(offer.category), title: ok.title,
      terms: ok.terms, issuer: ok.issuer, matchBanks: ok.matchBanks,
      matchNetworks: ok.matchNetworks, eligibleCards: ok.eligibleCards,
      discountType: ok.discountType, discountValue: ok.discountValue, upTo: ok.upTo,
      minSpend: ok.minSpend, maxBenefit: ok.maxBenefit, code: ok.code,
      validFrom: ok.validFrom, validTill: ok.validTill, emiOnly: ok.emiOnly,
      scope: ok.scope, sourceType: ok.sourceType, timing: ok.timing,
      verified: true, sourceUrl: ok.sourceUrl, lastVerified: ok.lastVerified ?? today,
    });
    inserted++;
  }
  return {
    discovered: inputs.length, verified, inserted, rejected,
    duplicatesPrevented, heldForReview,
    displayable: store.filter((o) => o.verified && (!o.validTill || o.validTill >= today)),
  };
}

/* ============================================ ULTIMATE SYSTEM UPGRADES == */
/* Priority scoring, coverage-gap queue generation, structured change
 * detection with version history, and the detailed Quality Inspector.
 * All deterministic; AI may propose, this code decides ordering and
 * whether a change is safe to auto-apply. */

const clamp01 = (n: number) => Math.min(1, Math.max(0, Number.isFinite(n) ? n : 0));
const daysBetween = (a: string, b: string) =>
  Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);

/** Weights sum to 1. Expiry + staleness dominate: a wrong live offer is
 *  worse than a missing one. */
export const PRIORITY_WEIGHTS = {
  sourceImportance: 0.16, expiryProximity: 0.20, popularity: 0.12,
  coverageGap: 0.16, missingData: 0.12, potentialValue: 0.10,
  staleness: 0.10, failureHistory: 0.04,
} as const;

export interface PriorityInputs {
  /** 1 = top source … 3 = long tail (SOURCE_DIRECTORY priority). */
  sourcePriority?: 1 | 2 | 3;
  /** Days until expiry; null = no end date stated / not applicable. */
  daysToExpiry?: number | null;
  /** 0..1 merchant/category popularity (admin/researcher supplied). */
  popularity?: number;
  /** Live offers already covering this bank/merchant/category. */
  existingCoverage?: number;
  /** Count of unknown fields (min/max/expiry/eligibility…). */
  missingFields?: number;
  /** Max benefit ₹ when stated; null = unknown. */
  maxBenefit?: number | null;
  discountValue?: number;
  /** Days since last successful check/verification. */
  daysSinceCheck?: number | null;
  /** Consecutive verification failures for this source/target. */
  consecutiveFailures?: number;
}
export interface PriorityScore { score: number; band: "critical" | "high" | "normal" | "low"; reasons: string[] }

export function scoreResearchTarget(i: PriorityInputs): PriorityScore {
  const reasons: string[] = [];
  const source = i.sourcePriority === 1 ? 1 : i.sourcePriority === 2 ? 0.6 : 0.3;
  if (i.sourcePriority === 1) reasons.push("priority-1 source");
  let expiry = 0.25; // no end date stated still needs periodic recheck
  if (i.daysToExpiry !== null && i.daysToExpiry !== undefined) {
    if (i.daysToExpiry < 0) { expiry = 1; reasons.push("already expired — sweep now"); }
    else if (i.daysToExpiry <= 3) { expiry = 0.95; reasons.push(`expires in ${i.daysToExpiry}d`); }
    else if (i.daysToExpiry <= 7) { expiry = 0.8; reasons.push(`expires in ${i.daysToExpiry}d`); }
    else if (i.daysToExpiry <= 30) expiry = 0.5;
    else expiry = 0.2;
  }
  const popularity = clamp01(i.popularity ?? 0.4);
  const coverage = i.existingCoverage ?? 0;
  const gap = coverage === 0 ? 1 : coverage <= 2 ? 0.75 : coverage <= 5 ? 0.45 : coverage <= 10 ? 0.2 : 0.05;
  if (coverage === 0) reasons.push("zero coverage");
  else if (coverage <= 2) reasons.push(`thin coverage (${coverage})`);
  const missing = clamp01((i.missingFields ?? 0) / 4);
  if ((i.missingFields ?? 0) >= 2) reasons.push(`${i.missingFields} fields not stated`);
  const value = i.maxBenefit != null
    ? clamp01(Math.log10(Math.max(10, i.maxBenefit)) / 4)
    : clamp01((i.discountValue ?? 0) / 50);
  if ((i.maxBenefit ?? 0) >= 2000) reasons.push(`high value (up to ₹${i.maxBenefit})`);
  const staleDays = i.daysSinceCheck ?? null;
  const staleness = staleDays === null ? 0.7 : clamp01(staleDays / 30);
  if (staleDays === null) reasons.push("never checked");
  else if (staleDays >= 14) reasons.push(`not checked for ${staleDays}d`);
  const failures = clamp01((i.consecutiveFailures ?? 0) / 3);
  const w = PRIORITY_WEIGHTS;
  const raw = source * w.sourceImportance + expiry * w.expiryProximity
    + popularity * w.popularity + gap * w.coverageGap + missing * w.missingData
    + value * w.potentialValue + staleness * w.staleness + failures * w.failureHistory;
  const score = Math.round(raw * 1000) / 10; // 0..100, 1dp
  return {
    score, reasons,
    band: score >= 70 ? "critical" : score >= 50 ? "high" : score >= 32 ? "normal" : "low",
  };
}

/** Score a live catalogue offer for reverification urgency. */
export function scoreOfferReverify(o: CatalogueOffer, today: string, coverage = 0): PriorityScore {
  const missing = [o.minSpend === null, o.maxBenefit === null && o.discountType !== "bogo",
    !o.validTill, !o.code && /code/i.test(o.terms)].filter(Boolean).length;
  return scoreResearchTarget({
    daysToExpiry: o.validTill ? daysBetween(today, o.validTill) : null,
    existingCoverage: coverage, missingFields: missing,
    maxBenefit: o.maxBenefit, discountValue: o.discountValue,
    daysSinceCheck: o.lastVerified ? Math.max(0, daysBetween(o.lastVerified, today)) : null,
  });
}

/* --------------------------------------------------------- coverage map */
export interface CoverageRow { name: string; kind: string; live: number; total: number; gap: boolean }
export interface CoverageMap {
  banks: CoverageRow[]; merchants: CoverageRow[]; categories: CoverageRow[];
  zeroCoverageSources: string[]; thinCategories: string[];
}
export function coverageMap(
  offers: CatalogueOffer[], today: string, sources: ResearchSource[] = SOURCE_DIRECTORY,
): CoverageMap {
  const live = offers.filter((o) => !o.validTill || o.validTill >= today);
  const count = (list: CatalogueOffer[], pred: (o: CatalogueOffer) => boolean) => list.filter(pred).length;
  const rows = (kind: string): CoverageRow[] => sources.filter((s) => s.kind === kind).map((s) => {
    const ALIAS: Record<string, string[]> = {
      "State Bank of India": ["sbi", "state bank"], "Bank of Baroda": ["bobcard", "bank of baroda"],
      "American Express India": ["american express"], "HSBC India": ["hsbc"],
      "Standard Chartered India": ["standard chartered"], "Yes Bank": ["yes bank"],
      "OneCard": ["onecard"],
    };
    const needles = ALIAS[s.name] ?? [norm(s.name).replace(/ bank$/, "")];
    const match = (o: CatalogueOffer) => {
      const hay = norm(kind === "merchant" || kind === "platform" ? o.merchant : o.issuer);
      return needles.some((n) => hay === n || hay.split(" ").join(" ").includes(n));
    };
    const l = count(live, match);
    return { name: s.name, kind, live: l, total: count(offers, match), gap: l === 0 };
  }).sort((a, b) => a.live - b.live || a.name.localeCompare(b.name));
  const cats = new Map<string, { live: number; total: number }>();
  for (const o of offers) {
    const r = cats.get(o.category) ?? { live: 0, total: 0 };
    r.total++; if (!o.validTill || o.validTill >= today) r.live++;
    cats.set(o.category, r);
  }
  const categories = [...cats.entries()]
    .map(([name, r]) => ({ name, kind: "category", live: r.live, total: r.total, gap: r.live <= 2 }))
    .sort((a, b) => a.live - b.live);
  const banks = [...rows("bank"), ...rows("network")].sort((a, b) => a.live - b.live || a.name.localeCompare(b.name)), merchants = [...rows("merchant"), ...rows("platform")]
    .sort((a, b) => a.live - b.live || a.name.localeCompare(b.name));
  return {
    banks, merchants, categories,
    zeroCoverageSources: [...banks, ...merchants].filter((r) => r.gap).map((r) => r.name),
    thinCategories: categories.filter((c) => c.gap).map((c) => c.name),
  };
}

/* ------------------------------------------- auto-generated research queue */
export interface PrioritisedJob extends ResearchJob { score: number; band: PriorityScore["band"]; reasons: string[] }
/** Build the next research queue from coverage gaps + expiring offers,
 *  highest priority first. Targets already queued/running are skipped so
 *  cycles never duplicate work. Pure: caller persists. */
export function generateResearchQueue(
  offers: CatalogueOffer[], today: string,
  opts: { limit?: number; existing?: ResearchJob[]; sources?: ResearchSource[]; nowISO?: string } = {},
): PrioritisedJob[] {
  const sources = opts.sources ?? SOURCE_DIRECTORY;
  const queued = new Set((opts.existing ?? [])
    .filter((j) => j.status === "queued" || j.status === "running")
    .map((j) => `${j.kind}|${norm(j.target)}`));
  const cov = coverageMap(offers, today, sources);
  const out: PrioritisedJob[] = [];
  const nowISO = opts.nowISO ?? `${today}T00:00:00Z`;
  const push = (kind: ResearchJob["kind"], target: string, p: PriorityScore, note: string) => {
    if (queued.has(`${kind}|${norm(target)}`)) return;
    out.push({
      id: `auto-${kind}-${slugify(target) || "all"}`, kind, target, status: "queued",
      queuedAt: nowISO, note, score: p.score, band: p.band, reasons: p.reasons,
    });
  };
  for (const s of sources.filter((x) => x.active)) {
    const row = [...cov.banks, ...cov.merchants].find((r) => r.name === s.name);
    const p = scoreResearchTarget({
      sourcePriority: s.priority, existingCoverage: row?.live ?? 0,
      popularity: s.priority === 1 ? 0.9 : s.priority === 2 ? 0.55 : 0.3,
      daysSinceCheck: null,
    });
    if ((row?.live ?? 0) <= 2 || p.band === "critical" || p.band === "high") {
      push(s.kind === "bank" || s.kind === "network" ? "bank" : "merchant", s.name, p,
        `Auto: coverage ${row?.live ?? 0} live — ${p.reasons.join(", ") || "scheduled sweep"}`);
    }
  }
  // Expiring / stale live offers -> reverify jobs (grouped by issuer).
  const urgent = new Map<string, number>();
  for (const o of offers) {
    if (o.validTill && o.validTill >= today && daysBetween(today, o.validTill) <= 14) {
      urgent.set(o.issuer, (urgent.get(o.issuer) ?? 0) + 1);
    }
  }
  for (const [issuer, n] of urgent) {
    push("reverify", issuer, scoreResearchTarget({
      sourcePriority: 1, daysToExpiry: 7, existingCoverage: 5, daysSinceCheck: 7,
    }), `Auto: ${n} offer(s) expiring within 14 days — reverify before expiry`);
  }
  for (const cat of cov.thinCategories) {
    push("discovery", cat, scoreResearchTarget({
      sourcePriority: 2, existingCoverage: 1, popularity: 0.5, daysSinceCheck: null,
    }), `Auto: thin category coverage — discover ${cat} offers`);
  }
  return out.sort((a, b) => b.score - a.score).slice(0, opts.limit ?? 25);
}

/* -------------------------------------- structured change detection v2 */
export type ChangeKind =
  | "discount-changed" | "cap-changed" | "min-spend-changed" | "eligibility-changed"
  | "expiry-changed" | "exclusions-changed" | "code-changed" | "channel-changed"
  | "withdrawn" | "source-changed" | "cosmetic";
const FIELD_KIND: Record<string, ChangeKind> = {
  discountValue: "discount-changed", discountType: "discount-changed", upTo: "discount-changed",
  maxBenefit: "cap-changed", minSpend: "min-spend-changed",
  eligibleCards: "eligibility-changed", matchBanks: "eligibility-changed",
  matchNetworks: "eligibility-changed", matchCardKeywords: "eligibility-changed", scope: "eligibility-changed",
  validTill: "expiry-changed", validFrom: "expiry-changed",
  terms: "exclusions-changed", code: "code-changed",
  channel: "channel-changed", emiOnly: "channel-changed", timing: "channel-changed",
  sourceUrl: "source-changed",
};
export interface ClassifiedChange extends OfferChange { kind: ChangeKind; material: boolean }
export function classifyChanges(changes: OfferChange[]): ClassifiedChange[] {
  return changes.map((ch) => {
    const kind = FIELD_KIND[ch.field] ?? "cosmetic";
    return { ...ch, kind, material: kind !== "cosmetic" && kind !== "source-changed" };
  });
}
export interface OfferVersionRecord {
  offerId: string; version: number; changedAt: string; actor: string;
  sourceUrl: string; changeTypes: ChangeKind[]; changes: ClassifiedChange[];
  material: boolean; requiresReview: boolean;
  /** Status the record should move to; null = keep current. */
  nextStatus: CandidateStatus | null; summary: string;
}
/** Compare previous verified record vs fresh official evidence.
 *  - Withdrawn (source gone / campaign removed) is explicit input, never
 *    inferred from a fetch failure alone.
 *  - Expiry is NEVER extended silently: an extension is material and
 *    requires review unless `extensionEvidence` (official URL) is given.
 *  - Material changes require review; cosmetic/source changes auto-apply. */
export function detectOfferChanges(
  before: Record<string, unknown>, after: Record<string, unknown>,
  meta: { offerId: string; version: number; changedAt: string; actor?: string;
          sourceUrl?: string; withdrawn?: boolean; extensionEvidence?: string },
): OfferVersionRecord {
  const fields = [...DIFF_FIELDS, "channel", "matchBanks", "matchNetworks",
    "matchCardKeywords", "scope", "category"] as const;
  const raw: OfferChange[] = [];
  for (const f of fields) {
    const a = before[f] ?? null, b = after[f] ?? null;
    if (JSON.stringify(a) !== JSON.stringify(b)) raw.push({ field: f, from: a, to: b });
  }
  const changes = classifyChanges(raw);
  if (meta.withdrawn) {
    changes.push({ field: "status", from: "verified", to: "withdrawn", kind: "withdrawn", material: true });
  }
  const expiryExtended = changes.some((c) => c.field === "validTill"
    && typeof c.from === "string" && typeof c.to === "string" && c.to > c.from);
  const material = changes.some((c) => c.material);
  const requiresReview = material && !(expiryExtended && meta.extensionEvidence
    && changes.every((c) => !c.material || c.field === "validTill"));
  const kinds = [...new Set(changes.map((c) => c.kind))];
  return {
    offerId: meta.offerId, version: meta.version + 1, changedAt: meta.changedAt,
    actor: meta.actor ?? "research-engine", sourceUrl: meta.sourceUrl ?? String(after.sourceUrl ?? ""),
    changeTypes: kinds, changes, material, requiresReview,
    nextStatus: meta.withdrawn ? "withdrawn" : requiresReview ? "needs-reverification" : null,
    summary: changes.length === 0 ? "No change on recheck"
      : `${kinds.join(", ")}${expiryExtended ? " (expiry extended" + (meta.extensionEvidence ? " with official evidence)" : " — NO evidence, review required)") : ""}`,
  };
}

/* ------------------------------------------- Quality Inspector (detailed) */
export interface DetailedQualityIssue extends QualityIssue {
  category: "duplicate" | "source" | "terms" | "expiry" | "value" | "eligibility" | "freshness";
  fix: string;
}
export function qualityAuditDetailed(offers: CatalogueOffer[], today: string): DetailedQualityIssue[] {
  const out: DetailedQualityIssue[] = [];
  const seenKey = new Map<string, string>();
  const seenId = new Set<string>();
  for (const o of offers) {
    const add = (category: DetailedQualityIssue["category"], issue: string,
      severity: QualityIssue["severity"], fix: string) =>
      out.push({ offerId: o.id, category, issue, severity, fix });
    if (seenId.has(o.id)) add("duplicate", "duplicate offer id", "high", "Rename one record; ids are stable keys");
    seenId.add(o.id);
    const key = dedupeKeyFor(o);
    const prior = seenKey.get(key);
    if (prior) {
      const [priorId, priorTitle] = prior.split("\u0001");
      const words = (t: string) => new Set(norm(t).split(" ").filter((w) => w.length > 3));
      const a = words(o.title), b = words(priorTitle ?? "");
      const overlap = [...a].filter((w) => b.has(w)).length / Math.max(1, Math.min(a.size, b.size));
      // Same merchant/issuer/%/code but different product (flights vs hotels)
      // is a sibling campaign, not a duplicate.
      const priorKeywords = prior.split("\u0001")[2] ?? "";
      const myKeywords = (o.matchCardKeywords ?? []).join(",");
      if (o.scope === "card" && priorKeywords && myKeywords && priorKeywords !== myKeywords) {
        add("duplicate", `sibling campaign of ${priorId} (different eligible card)`, "low", "Confirm distinct card eligibility on official page");
      } else if (overlap >= 0.6) add("duplicate", `duplicate campaign of ${priorId}`, "high", "Merge into one record, keep newest evidence");
      else add("duplicate", `sibling campaign of ${priorId} (same code/terms shape, different product)`, "low", "Confirm distinct product scope on official page");
    }
    seenKey.set(key, `${o.id}\u0001${o.title}\u0001${(o.matchCardKeywords ?? []).join(",")}`);
    if (!/^https:\/\/[^\s]+$/.test(o.sourceUrl)) add("source", "missing/invalid official https source", "high", "Re-verify on official page or unpublish");
    if (o.terms.length < 20) add("terms", "terms too short to be complete", "medium", "Capture full official T&Cs");
    if (!o.eligibleCards || o.eligibleCards.length < 4) add("eligibility", "eligible cards not explicit", "high", "Record exact eligible cards/type from source");
    if (o.scope === "card" && !(o.matchCardKeywords?.length)) {
      add("eligibility", "card-scope offer without card keywords (over-claim risk)", "high", "Add matchCardKeywords or widen scope with evidence");
    }
    if (["percent", "cashbackPercent", "waiverPercent"].includes(o.discountType)
      && !(o.discountValue > 0 && o.discountValue <= 100)) {
      add("value", `invalid percentage ${o.discountValue}`, "high", "Correct from official terms or reject");
    }
    if (o.minSpend !== null && o.minSpend < 0) add("value", "negative min spend", "high", "Correct from official terms");
    if (o.maxBenefit !== null && o.maxBenefit <= 0) add("value", "non-positive max benefit", "high", "Correct or set null (not stated)");
    if (o.validFrom && o.validTill && o.validFrom > o.validTill) add("expiry", "validFrom after validTill", "high", "Correct dates from source");
    if (!o.validTill) add("expiry", "no expiry date stated on source — recheck", "low", "Re-verify; keep 'not stated' until evidenced");
    if (o.validTill && o.validTill < today) add("expiry", "expired (auto-hidden; kept for history)", "medium", "Confirm withdrawn vs extended on official page");
    if (o.minSpend === null) add("value", "minimum spend not stated", "low", "Keep unknown; recheck source");
    if (o.maxBenefit === null && o.discountType !== "bogo") add("value", "maximum benefit not stated", "low", "Keep unknown; recheck source");
    const stale = o.lastVerified ? daysBetween(o.lastVerified, today) : 999;
    if (stale > 30) add("freshness", `last verified ${stale}d ago`, "medium", "Queue reverification");
    if (o.verified && !o.lastVerified) add("freshness", "verified without last-verified date", "high", "Stamp verification date from evidence");
  }
  const rank = { high: 0, medium: 1, low: 2 } as const;
  return out.sort((a, b) => rank[a.severity] - rank[b.severity]);
}

export interface BacklogItem {
  title: string; severity: "critical" | "high" | "medium" | "low";
  impact: string; count: number; action: string;
}
/** Ranked improvement backlog from quality + coverage evidence. */
export function improvementBacklog(
  offers: CatalogueOffer[], today: string, sources: ResearchSource[] = SOURCE_DIRECTORY,
): BacklogItem[] {
  const issues = qualityAuditDetailed(offers, today);
  const cov = coverageMap(offers, today, sources);
  const items: BacklogItem[] = [];
  const byCat = (c: DetailedQualityIssue["category"], sev?: string) =>
    issues.filter((i) => i.category === c && (!sev || i.severity === sev)).length;
  if (byCat("duplicate", "high")) items.push({ title: "Duplicate campaigns", severity: "critical", impact: "Users see the same offer twice; finder may double-count", count: byCat("duplicate", "high"), action: "Merge duplicates, keep newest evidence" });
  if (byCat("eligibility", "high")) items.push({ title: "Eligibility over-claim risk", severity: "critical", impact: "Wrong-card recommendations (financial accuracy)", count: byCat("eligibility", "high"), action: "Add card keywords / explicit eligibility from official terms" });
  if (byCat("source", "high")) items.push({ title: "Missing official source", severity: "critical", impact: "Unverifiable claim published", count: byCat("source", "high"), action: "Re-verify or unpublish" });
  if (byCat("value", "high")) items.push({ title: "Invalid discount values", severity: "high", impact: "Wrong savings maths", count: byCat("value", "high"), action: "Correct from official terms" });
  if (cov.zeroCoverageSources.length) items.push({ title: "Zero-coverage banks/merchants", severity: "high", impact: "Users with those cards/merchants see nothing", count: cov.zeroCoverageSources.length, action: `Research: ${cov.zeroCoverageSources.slice(0, 8).join(", ")}${cov.zeroCoverageSources.length > 8 ? "…" : ""}` });
  if (cov.thinCategories.length) items.push({ title: "Thin categories", severity: "medium", impact: "Weak Best Card Finder answers in these categories", count: cov.thinCategories.length, action: `Discover offers for: ${cov.thinCategories.join(", ")}` });
  if (byCat("expiry", "medium")) items.push({ title: "Expired records awaiting disposition", severity: "medium", impact: "Catalogue bloat; extension may be missed", count: byCat("expiry", "medium"), action: "Confirm withdrawn vs extended on official pages" });
  if (byCat("freshness", "medium")) items.push({ title: "Stale verifications (>30d)", severity: "medium", impact: "Terms may have changed silently", count: byCat("freshness", "medium"), action: "Queue reverification by priority score" });
  const unknown = byCat("value", "low") + byCat("expiry", "low");
  if (unknown) items.push({ title: "Fields not stated in official terms", severity: "low", impact: "Finder treats as unknown (honest, less precise)", count: unknown, action: "Recheck sources; never guess values" });
  const rank = { critical: 0, high: 1, medium: 2, low: 3 } as const;
  return items.sort((a, b) => rank[a.severity] - rank[b.severity] || b.count - a.count);
}

/** Budget/usage snapshot for the Research Centre panel (honest: counts are
 *  from local state; server usage appears only after Edge Function deploy). */
export function budgetSnapshot(state: ResearchState, today: string) {
  const runsToday = state.runs.filter((r) => r.startedAt.slice(0, 10) === today);
  return {
    searchesUsedToday: runsToday.reduce((n, r) => n + r.sourcesChecked, 0),
    maxSearchesPerCycle: state.budget.maxSearchesPerCycle,
    perDomainPerHour: state.budget.perDomainPerHour,
    maxCycleMinutes: state.budget.maxCycleMinutes,
    runsToday: runsToday.length,
    failedRuns: state.runs.filter((r) => r.errors.length > 0).length,
    paused: state.paused,
  };
}
