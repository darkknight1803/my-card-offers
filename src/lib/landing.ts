// Landing page pure logic: gating, live-data stats, ticker/showcase
// selection and the best-card demo ranking. Kept React-free so
// scripts/check.mjs can test the exact rules the UI uses. All numbers on
// the landing page are computed here from the real catalogue at runtime —
// never hard-coded marketing counts.

import {
  catalogueMatchesCard, isCatalogueLive, localTodayISO,
  type CatalogueOffer,
} from "../data/catalogue";
import { daysLeft, offerBenefit } from "./logic";

export interface LandingGateInput {
  /** settings.onboarded — wallet set up on this device/account. */
  onboarded: boolean;
  /** Local/guest session present. */
  loggedIn: boolean;
  /** Supabase cloud user signed in. */
  cloud: boolean;
  /** Current location hash, e.g. "#landing". */
  hash: string;
  /** User tapped a CTA / "Open app" this session. */
  dismissed: boolean;
}

/**
 * Landing gating:
 * - "#landing" always shows it (revisit link from Profile / shared URL),
 *   unless the user dismissed it this session.
 * - New/guest visitors (not onboarded, or no session and no cloud user)
 *   see the landing page first.
 * - Returning users (onboarded + session, or cloud signed in) go straight
 *   into the app — never trapped on the landing page.
 */
export function shouldShowLanding(g: LandingGateInput): boolean {
  if (g.dismissed) return false;
  if (g.hash === "#landing") return true;
  if (g.cloud) return false;
  return !(g.onboarded && g.loggedIn);
}

export interface LandingStats {
  liveOffers: number;
  issuers: number;
  /** Latest lastVerified date among live offers (ISO), or null. */
  lastVerified: string | null;
  categories: string[];
}

/** Live counts from the catalogue — the only numbers the landing shows. */
export function landingStats(
  offers: CatalogueOffer[], today = localTodayISO(),
): LandingStats {
  const live = offers.filter((o) => isCatalogueLive(o, today));
  const verifiedDates = live.map((o) => o.lastVerified).filter(Boolean).sort();
  return {
    liveOffers: live.length,
    issuers: new Set(live.map((o) => o.issuer)).size,
    lastVerified: verifiedDates.length ? verifiedDates[verifiedDates.length - 1]! : null,
    categories: [...new Set(live.map((o) => o.category))].sort(),
  };
}

/** Live offers soonest-expiring first (no-end-date last); expired excluded. */
export function tickerOffers(
  offers: CatalogueOffer[], today = localTodayISO(), limit = 12,
): CatalogueOffer[] {
  return offers
    .filter((o) => isCatalogueLive(o, today))
    .sort((a, b) => {
      const da = a.validTill ? daysLeft(a.validTill, today) : Number.POSITIVE_INFINITY;
      const db = b.validTill ? daysLeft(b.validTill, today) : Number.POSITIVE_INFINITY;
      return da - db || a.merchant.localeCompare(b.merchant);
    })
    .slice(0, limit);
}

/** Issuers with live offers, most offers first — hero bank chips. */
export function landingBankChips(
  offers: CatalogueOffer[], today = localTodayISO(), limit = 6,
): string[] {
  const counts = new Map<string, number>();
  for (const o of offers) {
    if (isCatalogueLive(o, today)) counts.set(o.issuer, (counts.get(o.issuer) ?? 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([issuer]) => issuer);
}

/** Live offers for one hero bank chip (issuer match, soonest expiry first). */
export function offersForIssuer(
  offers: CatalogueOffer[], issuer: string, today = localTodayISO(), limit = 2,
): CatalogueOffer[] {
  return tickerOffers(offers.filter((o) => o.issuer === issuer), today, limit);
}

export interface DemoCard { bank: string; name: string; network?: string; last4?: string }
export interface DemoRow {
  label: string;
  merchant: string;
  saving: number;
  eligible: boolean;
  shortfall: number;
  estimated: boolean;
  offer: CatalogueOffer;
}

/**
 * Best-card demo ranking.
 * - With the user's own cards: best live offer per card in the category,
 *   ranked by estimated saving (real ranking, same maths as Dashboard).
 * - Without cards: example ranking from live catalogue offers in the
 *   category — the UI labels this "Example" and never presents it as the
 *   visitor's own result.
 */
export function bestCardDemo(
  offers: CatalogueOffer[],
  category: string,
  amount: number,
  userCards: DemoCard[] = [],
  today = localTodayISO(),
): { example: boolean; rows: DemoRow[] } {
  const live = offers.filter(
    (o) => isCatalogueLive(o, today) && (category === "Any" || o.category === category),
  );
  const rank = (rows: DemoRow[]) => rows
    .sort((a, b) => Number(b.eligible) - Number(a.eligible) || b.saving - a.saving || a.shortfall - b.shortfall)
    .slice(0, 3);

  if (userCards.length > 0) {
    const rows: DemoRow[] = [];
    for (const card of userCards) {
      let best: DemoRow | null = null;
      for (const offer of live) {
        if (!catalogueMatchesCard(offer, card)) continue;
        const b = offerBenefit(offer, amount);
        const row: DemoRow = {
          label: `${card.bank} ${card.name}${card.last4 ? ` ••${card.last4}` : ""}`,
          merchant: offer.merchant, saving: b.value, eligible: b.eligible,
          shortfall: b.shortfall, estimated: b.estimated, offer,
        };
        if (!best || row.saving > best.saving) best = row;
      }
      if (best) rows.push(best);
    }
    if (rows.length > 0) return { example: false, rows: rank(rows) };
  }

  const rows = live.map((offer) => {
    const b = offerBenefit(offer, amount);
    return {
      label: offer.issuer, merchant: offer.merchant, saving: b.value,
      eligible: b.eligible, shortfall: b.shortfall, estimated: b.estimated, offer,
    } satisfies DemoRow;
  }).filter((r) => r.saving > 0 || r.shortfall > 0);
  return { example: true, rows: rank(rows) };
}
