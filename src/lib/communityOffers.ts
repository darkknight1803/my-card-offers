// Personal Offers + Community Contribution + Moderation (Krish master
// prompt, 2026-12-19). Pure deterministic logic — no React, no network.
//
// Honesty/security rules:
//  * Personal offers are private to their owner key; listing helpers always
//    filter by owner, so another user's offers can never leak into a view.
//  * Community submissions NEVER publish directly: they move through the
//    moderation state machine, and only an Approved submission converts to
//    a catalogue offer. A moderator cannot approve their own submission.
//  * "Manually checked" is a personal flag only — it never changes the
//    official verification status.
//  * Unverified personal offers are excluded from Finder by default and,
//    when the user opts in, are never counted as guaranteed (finder engine
//    already treats verified:false as conditional).
//  * Q&A answers cite extracted fields; unknown eligibility stays unknown.

import type { CatalogueOffer } from "../data/catalogue";
import { findDuplicates, type ExtractedOffer, type ImportStatus } from "./offerImport";

export type SubmissionStatus =
  | "submitted" | "under-review" | "needs-more-info" | "approved"
  | "rejected" | "duplicate" | "withdrawn";

export interface PersonalOffer {
  id: string;
  ownerKey: string; // cloud user id/email, or "guest-local" on this device
  offer: ExtractedOffer;
  verificationStatus: ImportStatus;
  manuallyChecked: boolean;
  sourceSessionId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CommunitySubmission {
  id: string;
  submittedBy: string; // owner key of submitter
  offer: ExtractedOffer;
  verificationStatus: ImportStatus;
  status: SubmissionStatus;
  duplicateOf: string | null;
  duplicateDiffs: string[];
  reviewReason: string | null;
  reviewedBy: string | null;
  infoRequest: string | null;
  infoResponse: string | null;
  /** True for the on-device demo queue (never real community data). */
  demo?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ModerationLogEntry {
  id: string;
  submissionId: string;
  moderatorId: string;
  action: string;
  reason: string | null;
  previousStatus: SubmissionStatus | null;
  newStatus: SubmissionStatus;
  createdAt: string;
}

/* ---------------------------------------------------------- state machine */
export const SUBMISSION_TRANSITIONS: Record<SubmissionStatus, SubmissionStatus[]> = {
  submitted: ["under-review", "needs-more-info", "approved", "rejected", "duplicate", "withdrawn"],
  "under-review": ["needs-more-info", "approved", "rejected", "duplicate", "withdrawn"],
  "needs-more-info": ["submitted", "under-review", "rejected", "withdrawn"],
  approved: [], // terminal — published via catalogue, history preserved
  rejected: [], // terminal — resubmit as a new submission
  duplicate: [], // terminal — save personal copy or submit an update instead
  withdrawn: [], // terminal
};
export const canTransition = (from: SubmissionStatus, to: SubmissionStatus): boolean =>
  SUBMISSION_TRANSITIONS[from]?.includes(to) ?? false;

export type ModerationAction =
  | "start-review" | "approve" | "reject" | "request-info" | "edit-approve" | "flag-duplicate";
const ACTION_TARGET: Record<ModerationAction, SubmissionStatus> = {
  "start-review": "under-review", approve: "approved", reject: "rejected",
  "request-info": "needs-more-info", "edit-approve": "approved", "flag-duplicate": "duplicate",
};

export interface ModerationResult {
  ok: boolean;
  error: string | null;
  submission: CommunitySubmission;
  log: ModerationLogEntry | null;
}

/** Apply a moderator action. Self-approval is blocked; reject/request-info
 *  require a reason; illegal transitions are refused. Never mutates input. */
export function moderateSubmission(
  sub: CommunitySubmission,
  action: ModerationAction,
  moderatorId: string,
  opts: { reason?: string; editedOffer?: ExtractedOffer; now?: string } = {},
): ModerationResult {
  const fail = (error: string): ModerationResult => ({ ok: false, error, submission: sub, log: null });
  if (!moderatorId) return fail("A moderator identity is required.");
  const target = ACTION_TARGET[action];
  if ((action === "approve" || action === "edit-approve") && moderatorId === sub.submittedBy)
    return fail("You cannot approve your own submission — an independent moderator must review it.");
  if ((action === "reject" || action === "request-info") && !opts.reason?.trim())
    return fail(action === "reject" ? "A rejection reason is required." : "Say what extra information is needed.");
  if (!canTransition(sub.status, target))
    return fail(`Cannot move a ${sub.status} submission to ${target}.`);
  const now = opts.now ?? new Date().toISOString();
  const next: CommunitySubmission = {
    ...sub,
    status: target,
    offer: action === "edit-approve" && opts.editedOffer ? opts.editedOffer : sub.offer,
    reviewedBy: moderatorId,
    reviewReason: opts.reason?.trim() || sub.reviewReason,
    infoRequest: action === "request-info" ? opts.reason!.trim() : sub.infoRequest,
    updatedAt: now,
  };
  return {
    ok: true, error: null, submission: next,
    log: {
      id: `mod-${now}-${sub.id}`, submissionId: sub.id, moderatorId, action,
      reason: opts.reason?.trim() || null, previousStatus: sub.status,
      newStatus: target, createdAt: now,
    },
  };
}

/** Submitter-side transitions: withdraw, or respond to an info request. */
export function submitterTransition(
  sub: CommunitySubmission,
  action: "withdraw" | "respond-info",
  actorKey: string,
  opts: { response?: string; now?: string } = {},
): ModerationResult {
  const fail = (error: string): ModerationResult => ({ ok: false, error, submission: sub, log: null });
  if (actorKey !== sub.submittedBy) return fail("Only the submitter can do that.");
  const target: SubmissionStatus = action === "withdraw" ? "withdrawn" : "submitted";
  if (action === "respond-info" && sub.status !== "needs-more-info")
    return fail("No information request is open on this submission.");
  if (action === "respond-info" && !opts.response?.trim())
    return fail("Write a response for the moderator first.");
  if (!canTransition(sub.status, target))
    return fail(`Cannot move a ${sub.status} submission to ${target}.`);
  const now = opts.now ?? new Date().toISOString();
  const next: CommunitySubmission = {
    ...sub, status: target, updatedAt: now,
    infoResponse: action === "respond-info" ? opts.response!.trim() : sub.infoResponse,
  };
  return {
    ok: true, error: null, submission: next,
    log: {
      id: `mod-${now}-${sub.id}`, submissionId: sub.id, moderatorId: actorKey, action,
      reason: opts.response?.trim() || null, previousStatus: sub.status,
      newStatus: target, createdAt: now,
    },
  };
}

/* ------------------------------------------------------------ isolation */
/** Personal offers visible to an owner — strictly their own. */
export const personalOffersFor = (all: PersonalOffer[], ownerKey: string): PersonalOffer[] =>
  all.filter((p) => p.ownerKey === ownerKey);
export const submissionsFor = (all: CommunitySubmission[], ownerKey: string): CommunitySubmission[] =>
  all.filter((s) => s.submittedBy === ownerKey);

/** Manual check never upgrades official verification. */
export function setManuallyChecked(p: PersonalOffer, checked: boolean): PersonalOffer {
  return { ...p, manuallyChecked: checked, updatedAt: new Date().toISOString() };
}

/* ------------------------------------------------- catalogue conversion */
const bankKeywords = (bank: string | null): string[] =>
  bank ? [bank.toLowerCase().replace(/\s+bank$/, "").trim()] : [];

/** Convert an extracted offer to a Finder/catalogue offer. `origin` tags
 *  the source for badges; verified only when officially verified (or an
 *  approved community offer a moderator verified). Exact card-type wording
 *  is preserved in eligibleCards so credit/debit matching stays strict. */
export function extractedToCatalogue(
  o: ExtractedOffer,
  opts: { id: string; origin: "personal" | "community"; verified: boolean; lastVerified?: string },
): CatalogueOffer {
  const discountType = o.cashbackPercent !== null ? "cashbackPercent"
    : o.cashbackAmount !== null ? "cashbackFlat"
    : o.discountPercent !== null ? "percent" : "flat";
  const discountValue = o.cashbackPercent ?? o.cashbackAmount
    ?? o.discountPercent ?? o.discountFlat ?? o.voucherValue ?? 0;
  const typeWords = o.cardType === "credit" ? "Credit Cards only. Debit cards excluded."
    : o.cardType === "debit" ? "Debit Cards only. Credit cards excluded."
    : o.cardType === "both" ? "Credit Cards and Debit Cards"
    : o.cardType === "upi" ? "UPI payments" : o.cardType === "wallet" ? "Wallet payments" : "";
  return {
    id: opts.id,
    merchant: o.merchant ?? "Merchant not specified",
    category: o.category ?? "Other",
    title: o.title ?? "Untitled offer",
    terms: o.terms ?? o.description ?? o.title ?? "",
    issuer: o.bank ?? "Issuer not specified",
    matchBanks: bankKeywords(o.bank),
    matchNetworks: o.network ? [o.network] : [],
    // Type wording first and alone when it restricts type: extracted
    // eligible text may mention the excluded type ("debit excluded"),
    // which the catalogue type parser could read as a main subject.
    eligibleCards: (o.cardType === "credit" || o.cardType === "debit")
      ? typeWords
      : [o.eligibleCards ?? "", typeWords].filter(Boolean).join(" "),
    discountType, discountValue, upTo: o.upTo,
    minSpend: o.minSpend, maxBenefit: o.maxDiscount,
    code: o.promoCode ?? "",
    validFrom: o.startDate, validTill: o.endDate,
    emiOnly: !!o.emiEligible,
    scope: o.eligibleCards ? "card" : "bank",
    sourceType: "merchant",
    timing: o.applicableDays ?? "",
    verified: opts.verified,
    sourceUrl: o.sourceUrl ?? "",
    lastVerified: opts.lastVerified ?? new Date().toISOString().slice(0, 10),
    status: opts.verified ? "verified" : "unverified",
    channel: o.channel === "online" || o.channel === "offline" ? o.channel : "any",
    exclusions: o.exclusions ?? undefined,
    origin: opts.origin,
  } as CatalogueOffer;
}

const isVerifiedStatus = (s: ImportStatus) => s === "verified" || s === "partially-verified";

/** Finder inputs from personal + community offers.
 *  - Approved community offers: included (verified only if moderator-
 *    verified; otherwise conditional via verified:false).
 *  - Personal offers: verified ones included; unverified only when the
 *    user opts in (`includeUnverifiedPersonal`), still never guaranteed.
 *  - Pending/rejected/duplicate/withdrawn submissions: never included. */
export function finderOffersFromCommunity(
  personal: PersonalOffer[],
  submissions: CommunitySubmission[],
  ownerKey: string,
  opts: { includeUnverifiedPersonal?: boolean } = {},
): CatalogueOffer[] {
  const out: CatalogueOffer[] = [];
  for (const p of personalOffersFor(personal, ownerKey)) {
    const verified = isVerifiedStatus(p.verificationStatus);
    if (!verified && !opts.includeUnverifiedPersonal) continue;
    out.push(extractedToCatalogue(p.offer, { id: `personal-${p.id}`, origin: "personal", verified }));
  }
  for (const s of submissions) {
    if (s.status !== "approved") continue;
    out.push(extractedToCatalogue(s.offer, {
      id: `community-${s.id}`, origin: "community",
      verified: isVerifiedStatus(s.verificationStatus),
    }));
  }
  return out;
}

/* ---------------------------------------------------------------- stats */
export function personalStats(personal: PersonalOffer[], ownerKey: string, today = new Date().toISOString().slice(0, 10)) {
  const mine = personalOffersFor(personal, ownerKey);
  return {
    total: mine.length,
    verified: mine.filter((p) => isVerifiedStatus(p.verificationStatus)).length,
    unverified: mine.filter((p) => !isVerifiedStatus(p.verificationStatus)).length,
    expired: mine.filter((p) => p.offer.endDate && p.offer.endDate < today).length,
  };
}
export function contributionStats(submissions: CommunitySubmission[], ownerKey: string) {
  const mine = submissionsFor(submissions, ownerKey);
  const by = (s: SubmissionStatus) => mine.filter((x) => x.status === s).length;
  return {
    total: mine.length,
    pending: by("submitted") + by("under-review"),
    approved: by("approved"), rejected: by("rejected"),
    needsInfo: by("needs-more-info"), duplicate: by("duplicate"), withdrawn: by("withdrawn"),
  };
}
export function moderationStats(submissions: CommunitySubmission[]) {
  const by = (s: SubmissionStatus) => submissions.filter((x) => x.status === s).length;
  return {
    total: submissions.length,
    pending: by("submitted") + by("under-review"),
    needsInfo: by("needs-more-info"),
    approved: by("approved"), rejected: by("rejected"), duplicate: by("duplicate"),
    verified: submissions.filter((s) => isVerifiedStatus(s.verificationStatus)).length,
    unverified: submissions.filter((s) => !isVerifiedStatus(s.verificationStatus)).length,
  };
}

/* ------------------------------------------------------------ Q&A (chat) */
export interface UserCardLike { name: string; bank: string; type: string; network?: string }
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/** Deterministic eligibility answer for one user card vs an extracted
 *  offer. Returns "unknown" whenever the source does not state enough —
 *  eligibility is never assumed from the bank name alone. */
export function checkEligibility(
  o: ExtractedOffer, card: UserCardLike,
): { verdict: "eligible" | "not-eligible" | "unknown"; reasons: string[] } {
  const reasons: string[] = [];
  const type = norm(card.type);
  if (o.cardType === "credit" && type.includes("debit"))
    return { verdict: "not-eligible", reasons: [`The offer states credit cards only; your ${card.name} is a debit card.`] };
  if (o.cardType === "debit" && type.includes("credit"))
    return { verdict: "not-eligible", reasons: [`The offer states debit cards only; your ${card.name} is a credit card.`] };
  if (o.cardType === "upi" || o.cardType === "wallet")
    return { verdict: "unknown", reasons: [`The offer is for ${o.cardType.toUpperCase()} payments — card eligibility is not stated.`] };
  if (o.network && card.network && norm(o.network) !== norm(card.network))
    return { verdict: "not-eligible", reasons: [`The offer requires the ${o.network} network; your ${card.name} is ${card.network}.`] };
  if (o.bank && !norm(card.bank).includes(norm(o.bank).replace(/ bank$/, ""))
    && !norm(o.bank).includes(norm(card.bank).replace(/ bank$/, "")))
    return { verdict: "not-eligible", reasons: [`The offer is from ${o.bank}; your ${card.name} is issued by ${card.bank}.`] };
  if (o.excludedCards && norm(o.excludedCards).includes(norm(card.name).split(" ").slice(-2).join(" ")))
    return { verdict: "not-eligible", reasons: [`Excluded in the terms: ${o.excludedCards}`] };
  if (o.eligibleCards) {
    const elig = norm(o.eligibleCards);
    const variantWords = norm(card.name).split(" ").filter((w) => w.length > 3
      && !["bank", "credit", "debit", "card", norm(card.bank).split(" ")[0]].includes(w));
    if (variantWords.length && variantWords.some((w) => elig.includes(w))) {
      reasons.push(`Eligible cards stated: ${o.eligibleCards}`);
      return { verdict: "eligible", reasons };
    }
    if (/\bonly\b/.test(elig))
      return { verdict: "unknown", reasons: [`Eligibility is restricted ("${o.eligibleCards}") and your ${card.name} variant is not named — I won't assume it qualifies. Check the official terms.`] };
    reasons.push(`Eligible cards stated: ${o.eligibleCards}`);
  }
  if (!o.bank && !o.eligibleCards && !o.cardType)
    return { verdict: "unknown", reasons: ["The source does not state which cards are eligible, so I can't confirm eligibility."] };
  reasons.push(o.cardType ? `Card type stated: ${o.cardType}.` : "Card type not stated in the source.");
  if (o.bank) reasons.push(`Issuer matches: ${o.bank}.`);
  return { verdict: o.cardType || o.bank ? "eligible" : "unknown", reasons };
}

export function explainOffer(o: ExtractedOffer): string {
  const bits: string[] = [];
  bits.push(o.title ?? "Untitled offer");
  if (o.merchant) bits.push(`at ${o.merchant}`);
  if (o.bank) bits.push(`with ${o.bank}`);
  const benefit = o.discountPercent !== null ? `${o.upTo ? "up to " : ""}${o.discountPercent}% off`
    : o.discountFlat !== null ? `₹${o.discountFlat} off`
    : o.cashbackPercent !== null ? `${o.cashbackPercent}% cashback`
    : o.cashbackAmount !== null ? `₹${o.cashbackAmount} cashback` : "benefit not specified";
  const lines = [
    `${bits.join(" ")} — ${benefit}.`,
    `Minimum spend: ${o.minSpend !== null ? `₹${o.minSpend}` : "not specified"}. Maximum benefit: ${o.maxDiscount !== null ? `₹${o.maxDiscount}` : "not specified"}.`,
    `Valid till: ${o.endDate ?? "not specified"}. Card type: ${o.cardType ?? "not specified"}. Channel: ${o.channel ?? "not specified"}.`,
  ];
  if (o.promoCode) lines.push(`Promo code: ${o.promoCode}.`);
  if (o.exclusions) lines.push(`Exclusions: ${o.exclusions}`);
  if (o.restrictions) lines.push(`Restrictions: ${o.restrictions}`);
  lines.push("Anything marked not specified was not in the source — I haven't guessed it.");
  return lines.join(" ");
}

/** Chat Q&A router. Answers only from extracted/catalogue data. */
export function answerAssistantQuestion(
  question: string,
  ctx: {
    draft: ExtractedOffer | null;
    catalogue: { id: string; merchant: string; title: string; issuer: string; code?: string; validTill?: string | null; sourceUrl?: string; discountValue?: number }[];
    userCards: UserCardLike[];
  },
): string {
  const q = question.toLowerCase();
  if (/\b(save|add|keep)\b/.test(q) && !ctx.draft)
    return "Share an offer first (URL, screenshot, PDF or text), review the extraction, then choose: Save to My Personal Offers (private) or Submit to Community (moderator-reviewed before it becomes public).";
  if (/\b(save|add|keep)\b/.test(q))
    return "Would you like to save it privately to My Personal Offers, or submit it to the Community for moderator review? Use the buttons under the preview — personal offers stay private to your account.";
  if (/community|submit|publish|public/.test(q))
    return ctx.draft
      ? "Use “Submit to Community” under the preview. It enters moderation and appears in the shared catalogue only after a moderator approves it — submissions never publish directly."
      : "Extract an offer first, review it, then Submit to Community. A moderator must approve it before it becomes public.";
  if (/duplicate|already|exist/.test(q)) {
    if (!ctx.draft) return "Extract an offer first and I'll check it against the catalogue for duplicates.";
    const dupes = findDuplicates(ctx.draft, ctx.catalogue);
    return dupes.length
      ? `I found ${dupes.length} similar catalogue offer(s): ${dupes.map((d) => `"${d.title}" (${Math.round(d.score * 100)}% match${d.diffs.length ? `; differs: ${d.diffs.join("; ")}` : ""})`).join(" · ")}. You can save a personal copy, submit it as a possible update, or cancel — the existing offer is never overwritten automatically.`
      : "No similar offer found in the catalogue for this extraction.";
  }
  if (/applicable|eligible|work|use|valid for|my .*card/.test(q)) {
    if (!ctx.draft) return "Extract an offer first, then ask me about a specific card and I'll check the stated eligibility.";
    if (!ctx.userCards.length) return "You have no cards saved yet — add a card and I can check eligibility against the offer's stated terms.";
    const named = ctx.userCards.find((c) =>
      norm(c.name).split(" ").filter((w) => w.length > 3).some((w) => q.includes(w)));
    const cards = named ? [named] : ctx.userCards;
    return cards.map((c) => {
      const r = checkEligibility(ctx.draft!, c);
      return `${c.name}: ${r.verdict === "eligible" ? "appears eligible" : r.verdict === "not-eligible" ? "not eligible" : "eligibility not confirmed"} — ${r.reasons.join(" ")}`;
    }).join("\n");
  }
  if (/explain|terms|condition|mean|detail/.test(q))
    return ctx.draft ? explainOffer(ctx.draft)
      : "Extract an offer first and I'll explain its terms from the extracted fields — nothing invented.";
  return "I can extract offers from a URL, screenshot, PDF or pasted text; check eligibility for your cards; explain terms; find duplicates; and save privately or submit to the community. Try: “Is this applicable to my card?” after extracting an offer.";
}

/* ------------------------------------------------------- sync mapping */
/** Row shapes for the v2 migration tables (Supabase-ready; local-first
 *  until the owner runs the migration). Owner fields are set server-side
 *  from auth.uid() by RLS — the client never asserts another owner. */
export const personalOfferToRow = (p: PersonalOffer) => ({
  id: p.id, offer_data: p.offer, verification_status: p.verificationStatus,
  manually_checked: p.manuallyChecked, source_session_id: p.sourceSessionId,
});
export const submissionToRow = (s: CommunitySubmission) => ({
  id: s.id, offer_data: s.offer, verification_status: s.verificationStatus,
  submission_status: s.status, duplicate_match_id: s.duplicateOf,
});

/* ------------------------------------------------------ local storage */
/** On-device store (per-owner filtering above keeps accounts isolated).
 *  Supabase tables in migration v2 replace this once the owner runs it. */
export const LS_PERSONAL = "mco-personal-offers-v1";
export const LS_SUBMISSIONS = "mco-community-submissions-v1";
export const LS_MODLOGS = "mco-moderation-logs-v1";
function loadList<T>(key: string): T[] {
  try {
    const v = JSON.parse(localStorage.getItem(key) ?? "[]");
    return Array.isArray(v) ? v : [];
  } catch { return []; }
}
export const loadPersonalOffers = (): PersonalOffer[] => loadList<PersonalOffer>(LS_PERSONAL);
export const loadCommunitySubmissions = (): CommunitySubmission[] =>
  loadList<CommunitySubmission>(LS_SUBMISSIONS);
export const loadModerationLogs = (): ModerationLogEntry[] => loadList<ModerationLogEntry>(LS_MODLOGS);
