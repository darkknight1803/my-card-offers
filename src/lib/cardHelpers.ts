// Pure card/offer/wallet helpers (moved verbatim from App.tsx; no behaviour change).
import { catalogueMatchesCard, isCatalogueLive, type CatalogueOffer } from "../data/catalogue";
import { dedupeCatalogueOffers } from "./offerFilters";
import {
  daysLeft, expiringSoonItems as expiringSoonItemsLib,
  expiringSoonSummary as expiringSoonSummaryLib, isUnconfirmedSampleCard,
  walletBalanceSummary,
} from "./logic";
import { money as moneyRaw } from "./format";
import type { D, Rec } from "./types";

/* ------------------------------------------------------------- card tile */
/** Card expiry MM/YY: valid through the END of that month. */
export function cardExpiryEnd(expiry: unknown): Date | null {
  const m = /^(\d{2})\/(\d{2})$/.exec(String(expiry ?? "").trim());
  if (!m || Number(m[1]) < 1 || Number(m[1]) > 12) return null;
  return new Date(2000 + Number(m[2]), Number(m[1]), 0, 23, 59, 59, 999);
}
export const cardIsExpired = (c: { data: D }, now = new Date()): boolean => {
  const end = cardExpiryEnd(c.data.expiry);
  return !!end && end.getTime() < now.getTime();
};
/** A card counts for matching/finder/dashboard only when not
 *  archived/inactive and not past its printed expiry month. */
export const cardIsActive = (c: Rec) => !c.data.archived && !c.data.inactive && !cardIsExpired(c);
/** Owned = active AND not an unconfirmed sample/starter/demo card.
 *  Matching, Best Deals, Finder, Intelligence and expiry use owned
 *  cards only — the sample set is not the user's wallet. */
export const cardIsOwned = (c: Rec) => cardIsActive(c) && !isUnconfirmedSampleCard(c.data);

/* ---- single-source counts (bug 4): every surface must derive matched
 * offers, expiring-soon items and wallet balances from these helpers,
 * never from a local re-implementation with slightly different rules. */
/** Live verified catalogue offers matching ONE card (detail/list/tile). */
export const matchedOffersForCard = (catalogue: CatalogueOffer[], cardData: D): CatalogueOffer[] =>
  cardIsExpired({ data: cardData }) || cardData.archived || cardData.inactive
    || isUnconfirmedSampleCard(cardData)
    ? []
    : dedupeCatalogueOffers(catalogue).filter(
      (o) => isCatalogueLive(o) && catalogueMatchesCard(o, cardData));
/** Live verified offers matching ANY active card, each offer once (dashboard). */
export const matchedCatalogueOffers = (catalogue: CatalogueOffer[], cards: Rec[]): CatalogueOffer[] =>
  dedupeCatalogueOffers(catalogue).filter((o) => isCatalogueLive(o)
    && cards.some((c) => cardIsOwned(c) && catalogueMatchesCard(o, c.data)));
export const liveCatalogueOffers = (catalogue: CatalogueOffer[]): CatalogueOffer[] =>
  dedupeCatalogueOffers(catalogue).filter((o) => isCatalogueLive(o));

export interface ExpiringSoonItem { rec: Rec; kind: "offer" | "gift" | "coupon" | "voucher"; expiry: string }
/**
 * The one expiring-soon rule lives in lib/logic.ts and is shared by
 * Home (strip/list/widget), Offers ("Expiring in 7 days only") and
 * notifications (buildReminders). Windows may differ by surface and
 * are labelled where shown; the item predicate never does.
 */
export function expiringSoonItems(offers: Rec[], wallet: Rec[], withinDays = 7): ExpiringSoonItem[] {
  return expiringSoonItemsLib(offers, wallet, withinDays);
}
export const expiringSoonSummary = (offers: Rec[], wallet: Rec[], withinDays = 7) =>
  expiringSoonSummaryLib(offers, wallet, withinDays);
/** Expiry universe shared by Home strip/list, Command Centre widget,
 *  Reminders and Card Intelligence: saved offers PLUS live catalogue
 *  offers matched to owned cards (converted to offer records), deduped
 *  by catalogueId in logic.ts. Before, Home/Reminders counted saved
 *  only while Intelligence counted matched catalogue — Myntra ending
 *  tomorrow / Cleartrip in 4 days contradicted "all clear". */
export function expiryOfferRecs(
  savedOffers: Rec[], catalogue: CatalogueOffer[], cards: Rec[],
): Rec[] {
  const matched = matchedCatalogueOffers(catalogue, cards).map((o) => ({
    id: `cat-${o.id}`, kind: "offer",
    data: {
      merchant: o.merchant, title: o.title, expiry: o.validTill ?? "",
      startDate: o.validFrom ?? "", status: "active", catalogueId: o.id,
    },
  } as unknown as Rec));
  return [...savedOffers, ...matched];
}
export const expiringSoonFor = (
  ctx: { offers: Rec[]; wallet: Rec[]; allCatalogue: CatalogueOffer[]; cards: Rec[] },
  withinDays = 7,
) => expiringSoonItemsLib(
  expiryOfferRecs(ctx.offers, ctx.allCatalogue, ctx.cards), ctx.wallet, withinDays);
export const expiringSummaryFor = (
  ctx: { offers: Rec[]; wallet: Rec[]; allCatalogue: CatalogueOffer[]; cards: Rec[] },
  withinDays = 7,
) => expiringSoonSummaryLib(
  expiryOfferRecs(ctx.offers, ctx.allCatalogue, ctx.cards), ctx.wallet, withinDays);

/** Wallet items that still hold spendable value (not used/expired, balance > 0). */
export const spendableWalletItems = (wallet: Rec[], kind2?: string): Rec[] =>
  wallet.filter((w) => (!kind2 || w.data.kind2 === kind2)
    && (w.data.status === "active" || w.data.status === "partial")
    && Number(w.data.balance ?? 0) > 0
    && (!w.data.expiry || daysLeft(w.data.expiry) >= 0));
export const walletBalanceTotal = (wallet: Rec[], kind2?: string): number =>
  walletBalanceSummary(wallet, kind2).spendable;
/** Reward points balance (new field rewardPoints, legacy points). */
export const cardPoints = (d: D) => Number(d.rewardPoints ?? d.points ?? 0) || 0;

/** money(-0) / money(-0.4) must read ₹0, never ₹-0. */
export const money = (n: number, cur = "INR", hide = false): string =>
  moneyRaw(!Number.isFinite(n) || Math.round(n) === 0 ? 0 : n, cur, hide);
export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
export const normKey = (v: unknown) => String(v ?? "").trim().toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const CANON_BANK: Record<string, string> = {
  hsbc: "HSBC", "hsbc india": "HSBC", "hsbc bank": "HSBC",
  "yes bank": "YES Bank", yes: "YES Bank",
  "american express india": "American Express", amex: "American Express",
  "standard chartered india": "Standard Chartered", "standard chartered bank": "Standard Chartered",
  "dbs bank india": "DBS Bank", dbs: "DBS Bank",
  "au small finance bank": "AU Small Finance Bank", "au sfb": "AU Small Finance Bank",
  hdfc: "HDFC Bank", icici: "ICICI Bank", axis: "Axis Bank",
  kotak: "Kotak Mahindra Bank", "kotak bank": "Kotak Mahindra Bank",
  idfc: "IDFC FIRST Bank", "idfc bank": "IDFC FIRST Bank", "idfc first": "IDFC FIRST Bank",
  rbl: "RBL Bank", indusind: "IndusInd Bank", "indusind bank": "IndusInd Bank",
  pnb: "Punjab National Bank", bob: "Bank of Baroda", bobcard: "Bank of Baroda",
  "bank of baroda card": "Bank of Baroda", canara: "Canara Bank",
  union: "Union Bank of India", "union bank": "Union Bank of India",
  boi: "Bank of India", federal: "Federal Bank", idbi: "IDBI Bank",
  "state bank": "SBI", "state bank of india": "SBI",
  "j k bank": "J&K Bank", "jammu and kashmir bank": "J&K Bank",
};
export const canonicalBankName = (v: unknown): string => {
  const raw = String(v ?? "").trim();
  return CANON_BANK[normKey(raw)] ?? raw;
};
export const canonicalNetworkName = (v: unknown): string => {
  const k = normKey(v);
  if (k === "mastercard" || k === "master card") return "Mastercard";
  if (k === "visa") return "Visa";
  if (k === "rupay") return "RuPay";
  if (k === "amex" || k === "american express") return "Amex";
  if (k === "diners" || k === "diners club") return "Diners";
  return String(v ?? "").trim();
};
/** Canonical issuer filter options: split multi-bank "A / B" issuers,
 *  drop the catch-all "All banks", merge HSBC/HSBC India/HSBC Bank etc. */
export const issuerFilterOptions = (issuers: string[]): string[] => [...new Set(
  issuers.flatMap((i) => String(i).split("/").map((x) => canonicalBankName(x)))
    .filter((x) => x && normKey(x) !== "all banks"),
)].sort((a, b) => a.localeCompare(b));
export const issuerMatchesFilter = (issuer: string, filter: string): boolean =>
  filter === "all" || String(issuer).split("/").some((x) => canonicalBankName(x) === filter);
export const networkFilterOptions = (networks: string[]): string[] =>
  [...new Set(networks.map(canonicalNetworkName).filter(Boolean))].sort();
/** Card-name key for duplicate checks: drops "(demo)" and a trailing
 *  "credit/debit card" so "Regalia Gold Credit Card" === "Regalia Gold". */
export const canonicalCardNameKey = (v: unknown): string =>
  normKey(v).replace(/\bdemo\b/g, " ").replace(/\s+/g, " ").trim()
    .replace(/\s+(credit|debit)(\s+card)?$/, "").replace(/\s+card$/, "").trim();
/** Exact-duplicate card: same bank+name (canonical aliases), same type
 *  when known, and last4 not provably different. A blank last4 (starter /
 *  sample cards) still duplicates the same card added with digits — only
 *  two different present last4 values prove a second physical card. The
 *  same catalogue id + non-conflicting last4 is a duplicate even when the
 *  typed name differs. Callers pass cards from ALL family profiles. */
export function findDuplicateCard(
  cards: Rec[],
  cand: { bank?: unknown; name?: unknown; type?: unknown; last4?: unknown; catalogId?: unknown },
  excludeId?: string,
): Rec | undefined {
  const bank = normKey(canonicalBankName(cand.bank));
  const name = canonicalCardNameKey(cand.name);
  const last4 = String(cand.last4 ?? "").replace(/\D/g, "");
  if (!bank && !cand.catalogId) return undefined;
  return cards.find((c) => {
    if (excludeId && c.id === excludeId) return false;
    const other4 = String(c.data.last4 ?? "").replace(/\D/g, "");
    if (last4 && other4 && last4 !== other4) return false; // second physical card
    if (cand.type && c.data.type && normKey(cand.type) !== normKey(c.data.type)) return false;
    if (cand.catalogId && c.data.catalogId && String(cand.catalogId) === String(c.data.catalogId)) return true;
    return !!bank && !!name
      && normKey(canonicalBankName(c.data.bank)) === bank
      && canonicalCardNameKey(c.data.name) === name;
  });
}
export const duplicateCardError = (dup: Rec) =>
  `This card is already in your wallet (${dup.data.bank} ${dup.data.name}`
  + `${dup.data.last4 ? ` ending ${dup.data.last4}` : ""}). `
  + `Edit the existing card instead of adding it again — if this is a second physical card, add its different last 4 digits.`;
/** Friendly auth errors: never surface raw provider wording. */
export function friendlyAuthError(raw: string): string {
  const m = raw.toLowerCase();
  if (/invalid login credentials|invalid email or password|wrong password|invalid password/.test(m))
    return "That email and password don't match an account. Check both and try again, or create an account.";
  if (/already registered|already exists|user already/.test(m))
    return "An account with this email already exists — log in instead.";
  if (/email not confirmed|confirm your email/.test(m))
    return "Please confirm your email first — check your inbox for the confirmation link, then log in.";
  if (/password.*(at least|too short|weak|6 characters|8 characters)/.test(m))
    return "Choose a stronger password (at least 8 characters).";
  if (/invalid email|email.*invalid|unable to validate email/.test(m))
    return "That email address doesn't look valid — check it and try again.";
  if (/rate limit|too many requests|over_email_send_rate_limit/.test(m))
    return "Too many attempts just now — wait a minute and try again.";
  if (/network|fetch|failed to fetch|timeout/.test(m))
    return "Couldn't reach the sign-in service — check your connection and try again. You can still load the demo wallet on this device.";
  if (/provider.*not enabled|unsupported provider|oauth/.test(m))
    return "Google sign-in isn't enabled yet — use email sign-in for now.";
  if (/check your inbox/.test(m)) return raw;
  return "Couldn't sign in just now. Check your details and try again, or load the demo wallet.";
}
