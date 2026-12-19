// Follow / watchlist (competitor-gap feature, pure logic).
// Users follow merchants, banks or categories from Offers; Home and
// Reminders then surface, in-app only:
//   * NEW offers that started / were verified after the follow date,
//   * followed offers EXPIRING within 7 days,
//   * a WEEKLY DIGEST view (best followed + expiring soonest).
// Honesty: this is an in-app view computed from the catalogue already
// on the device. There is no push, email or SMS delivery behind it —
// the UI says so, and nothing here claims otherwise.
// Follows persist in the existing settings object (localStorage, and
// Supabase settings sync when signed in) via prefs.ts.

import { merchantNamesMatch, type CatalogueOffer } from "../data/catalogue";

export type FollowKind = "merchant" | "bank" | "category";

export interface FollowEntry {
  kind: FollowKind;
  /** Display value exactly as picked (merchant / bank / category name). */
  value: string;
  /** ISO yyyy-mm-dd the follow started; "new" is measured from here. */
  since: string;
}

const KINDS: FollowKind[] = ["merchant", "bank", "category"];
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Sanitise whatever is in settings into valid follows (deduped, capped). */
export function normaliseFollows(raw: unknown): FollowEntry[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: FollowEntry[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const { kind, value, since } = item as Record<string, unknown>;
    if (!KINDS.includes(kind as FollowKind)) continue;
    if (typeof value !== "string" || value.trim() === "") continue;
    const clean = value.trim();
    const key = `${kind}:${clean.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      kind: kind as FollowKind,
      value: clean,
      since: typeof since === "string" && ISO_DAY.test(since) ? since : "",
    });
    if (out.length >= 60) break;
  }
  return out;
}

export const isFollowing = (
  follows: FollowEntry[], kind: FollowKind, value: string,
): boolean =>
  follows.some((f) => f.kind === kind && f.value.toLowerCase() === value.trim().toLowerCase());

/** Add (stamped with today) or remove a follow. Returns a new list. */
export function toggleFollow(
  follows: FollowEntry[], kind: FollowKind, value: string, todayISO: string,
): FollowEntry[] {
  const clean = value.trim();
  if (!clean) return follows;
  if (isFollowing(follows, kind, clean)) {
    return follows.filter(
      (f) => !(f.kind === kind && f.value.toLowerCase() === clean.toLowerCase()),
    );
  }
  return normaliseFollows([...follows, { kind, value: clean, since: todayISO }]);
}

const norm = (s: string) => s.trim().toLowerCase();

/** Does this catalogue offer match one follow? */
export function offerMatchesFollow(offer: CatalogueOffer, follow: FollowEntry): boolean {
  const v = norm(follow.value);
  if (!v) return false;
  if (follow.kind === "merchant") return merchantNamesMatch(offer.merchant, follow.value);
  if (follow.kind === "category") return norm(offer.category) === v;
  // bank: the issuer string may name several banks ("A / B"); a follow
  // matches any one of them, or a matchBanks keyword for that bank.
  // Token-boundary matching only: "South Indian Bank" must not match
  // an "indian bank" keyword, while "AU Small Finance Bank" should
  // match "au" and "Bank of Baroda" should match "baroda".
  const bankKey = (x: string) => norm(x)
    .replace(/[^a-z0-9&]+/g, " ").trim().split(" ")
    .filter((t) => t !== "bank" && t !== "india" && t !== "card").join(" ");
  const vKey = bankKey(follow.value);
  const keyMatches = (candidate: string) => {
    const c = bankKey(candidate);
    return c !== "" && (c === vKey || vKey.startsWith(`${c} `) || vKey.endsWith(` ${c}`));
  };
  if (offer.issuer.split("/").some(keyMatches)) return true;
  return (offer.matchBanks ?? []).some(keyMatches);
}

/** Live = started (or no start stated) and not past its end date. */
export const isLiveOn = (offer: CatalogueOffer, todayISO: string): boolean =>
  (!offer.validFrom || offer.validFrom <= todayISO)
  && (!offer.validTill || offer.validTill >= todayISO);

const DAY_MS = 86400000;
const daysBetween = (fromISO: string, toISO: string): number =>
  Math.round((Date.parse(toISO) - Date.parse(fromISO)) / DAY_MS);

/** Benefit ranking for the digest: stated max benefit first. */
const benefitRank = (o: CatalogueOffer): number =>
  Number(o.maxBenefit ?? 0) || Number(o.discountValue ?? 0);

export interface WatchlistAlerts {
  /** Live followed offers that started/were verified after following. */
  newOffers: CatalogueOffer[];
  /** Live followed offers expiring within 7 days (soonest first). */
  expiring: CatalogueOffer[];
  /** Weekly digest: best followed offers (benefit, then expiry). */
  digestBest: CatalogueOffer[];
  /** Weekly digest: followed offers expiring soonest (within 30 days). */
  digestExpiring: CatalogueOffer[];
  /** Every live followed offer, deduped. */
  followedLive: CatalogueOffer[];
}

/**
 * Compute watchlist alerts from the catalogue on the device.
 * "New" is deliberately strict: the offer must have started
 * (validFrom) or been verified (lastVerified) strictly after the day
 * the user followed it — following something never floods the user
 * with the whole existing catalogue labelled as new.
 */
export function watchlistAlerts(
  catalogue: CatalogueOffer[], follows: FollowEntry[], todayISO: string,
): WatchlistAlerts {
  const empty: WatchlistAlerts = {
    newOffers: [], expiring: [], digestBest: [], digestExpiring: [], followedLive: [],
  };
  if (follows.length === 0) return empty;
  const byId = new Map<string, { offer: CatalogueOffer; isNew: boolean }>();
  const seenExact = new Set<string>();
  for (const offer of catalogue) {
    const exact = [offer.merchant, offer.issuer, offer.title, offer.validTill ?? "",
      offer.discountType, offer.discountValue].join("|").toLowerCase().replace(/\s+/g, " ");
    if (seenExact.has(exact) && !byId.has(offer.id)) continue;
    seenExact.add(exact);
    if (!isLiveOn(offer, todayISO)) continue;
    const matched = follows.filter((f) => offerMatchesFollow(offer, f));
    if (matched.length === 0) continue;
    const isNew = matched.some((f) => f.since !== "" && (
      (offer.validFrom !== null && offer.validFrom > f.since && offer.validFrom <= todayISO)
      || (offer.lastVerified > f.since && offer.lastVerified <= todayISO)
    ));
    const prev = byId.get(offer.id);
    byId.set(offer.id, { offer, isNew: isNew || (prev?.isNew ?? false) });
  }
  const followedLive = [...byId.values()].map((x) => x.offer);
  const expiring = followedLive
    .filter((o) => o.validTill !== null && daysBetween(todayISO, o.validTill) <= 7)
    .sort((a, b) => String(a.validTill).localeCompare(String(b.validTill)));
  const newOffers = [...byId.values()]
    .filter((x) => x.isNew)
    .map((x) => x.offer)
    .sort((a, b) => benefitRank(b) - benefitRank(a));
  const digestBest = [...followedLive]
    .sort((a, b) => benefitRank(b) - benefitRank(a)
      || String(a.validTill ?? "9999-12-31").localeCompare(String(b.validTill ?? "9999-12-31")))
    .slice(0, 5);
  const digestExpiring = followedLive
    .filter((o) => o.validTill !== null && daysBetween(todayISO, o.validTill) <= 30)
    .sort((a, b) => String(a.validTill).localeCompare(String(b.validTill)))
    .slice(0, 5);
  return { newOffers, expiring, digestBest, digestExpiring, followedLive };
}
