// Phase 3 personalisation + command-palette action catalogue (pure).
// Settings live in the existing settings object (localStorage + Supabase
// sync); every field here is additive and backwards compatible — old
// settings without these keys normalise to the defaults below.
// Sound and haptics are OFF by default, always.

import { normaliseFollows, type FollowEntry } from "./watchlist";

export type GoldIntensity = "subtle" | "standard";

export interface WidgetPrefs {
  /** Widget ids in display order (unknown ids are dropped). */
  order: string[];
  /** Widget ids the user hid. */
  hidden: string[];
}

export interface Personalisation {
  widgets: WidgetPrefs;
  goldIntensity: GoldIntensity;
  soundEnabled: boolean;
  hapticsEnabled: boolean;
  favouriteCardIds: string[];
  favouriteMerchants: string[];
  /** Default purchase category for the finder ("" = Any). */
  defaultCategory: string;
  recentSearches: string[];
  /** Merchant Intelligence: how often each merchant was searched in the finder. */
  merchantSearches: Record<string, { count: number; last: string }>;
  /** Follow/watchlist: merchants, banks, categories (src/lib/watchlist.ts). */
  follows: FollowEntry[];
}

/** Command-centre widgets (dashboard). Labels live in App STR (en/hi). */
export const WIDGET_IDS = [
  "cards", "creditLimits", "points", "giftBalance",
  "monthlySavings", "cashback", "expiries", "discounts",
] as const;
export type WidgetId = (typeof WIDGET_IDS)[number];

export const DEFAULT_PERSONALISATION: Personalisation = {
  widgets: { order: [...WIDGET_IDS], hidden: [] },
  goldIntensity: "standard",
  soundEnabled: false,
  hapticsEnabled: false,
  favouriteCardIds: [],
  favouriteMerchants: [],
  defaultCategory: "",
  recentSearches: [],
  merchantSearches: {},
  follows: [],
};

/** Case-insensitive dedupe preserving first spelling: "Amazon" and
 *  "amazon" in favourites/recent/widget lists are ONE entry — duplicate
 *  chips/tabs came from exact-string Set dedupe. */
const strList = (v: unknown, cap: number): string[] => {
  if (!Array.isArray(v)) return [];
  const seen = new Set<string>(); const out: string[] = [];
  for (const x of v) {
    if (typeof x !== "string" || x.trim() === "") continue;
    const clean = x.trim(); const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key); out.push(clean);
    if (out.length >= cap) break;
  }
  return out;
};

/* ------------------------------------------------------------ privacy */
/**
 * Privacy-mask defaults, one source: codes are hidden by default
 * (hideCodes true) even for settings saved before the key existed —
 * `!!settings.hideCodes` read a missing key as "show codes", silently
 * unmasking gift codes for older accounts. Balances/card details are
 * opt-in masks (default shown, as the dashboard is built around them).
 */
export interface PrivacySettings {
  hideBalances: boolean; hideCodes: boolean; hideCardDetails: boolean;
}
export const DEFAULT_PRIVACY_SETTINGS: PrivacySettings = {
  hideBalances: false, hideCodes: true, hideCardDetails: false,
};
export function normalisePrivacySettings(
  settings: Record<string, any> | null | undefined,
): PrivacySettings {
  const s = settings ?? {};
  return {
    hideBalances: s.hideBalances === true,
    hideCodes: s.hideCodes !== false,
    hideCardDetails: s.hideCardDetails === true,
  };
}

/** Sanitise whatever is in settings into a valid Personalisation. */
export function normalisePersonalisation(settings: Record<string, any> | null | undefined): Personalisation {
  const s = settings ?? {};
  const rawWidgets = (s.widgets && typeof s.widgets === "object") ? s.widgets : {};
  const known = new Set<string>(WIDGET_IDS);
  const order = strList(rawWidgets.order, WIDGET_IDS.length).filter((id) => known.has(id));
  for (const id of WIDGET_IDS) if (!order.includes(id)) order.push(id);
  const hidden = strList(rawWidgets.hidden, WIDGET_IDS.length).filter((id) => known.has(id));
  return {
    widgets: { order, hidden },
    goldIntensity: s.goldIntensity === "subtle" ? "subtle" : "standard",
    soundEnabled: s.soundEnabled === true,
    hapticsEnabled: s.hapticsEnabled === true,
    favouriteCardIds: strList(s.favouriteCardIds, 50),
    favouriteMerchants: strList(s.favouriteMerchants, 30),
    defaultCategory: typeof s.defaultCategory === "string" ? s.defaultCategory : "",
    recentSearches: strList(s.recentSearches, 8),
    merchantSearches: normaliseMerchantSearches(s.merchantSearches),
    follows: normaliseFollows(s.follows),
  };
}

/** Settings patch that persists a Personalisation (flat, compat keys). */
export function personalisationPatch(p: Personalisation): Record<string, unknown> {
  return {
    widgets: { order: [...p.widgets.order], hidden: [...p.widgets.hidden] },
    goldIntensity: p.goldIntensity,
    soundEnabled: p.soundEnabled,
    hapticsEnabled: p.hapticsEnabled,
    favouriteCardIds: [...p.favouriteCardIds],
    favouriteMerchants: [...p.favouriteMerchants],
    defaultCategory: p.defaultCategory,
    recentSearches: [...p.recentSearches],
    merchantSearches: { ...p.merchantSearches },
    follows: p.follows.map((f) => ({ ...f })),
  };
}

/** Move a widget one step in the order; returns a new prefs object. */
export function moveWidget(p: Personalisation, id: string, dir: -1 | 1): Personalisation {
  const order = [...p.widgets.order];
  const i = order.indexOf(id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= order.length) return p;
  [order[i], order[j]] = [order[j]!, order[i]!];
  return { ...p, widgets: { ...p.widgets, order } };
}

export function toggleWidgetHidden(p: Personalisation, id: string): Personalisation {
  const hidden = p.widgets.hidden.includes(id)
    ? p.widgets.hidden.filter((x) => x !== id)
    : [...p.widgets.hidden, id];
  return { ...p, widgets: { ...p.widgets, hidden } };
}

/** Prepend a search term (deduped, capped) — recent-searches persistence. */
export function pushRecentSearch(recent: string[], term: string, cap = 8): string[] {
  const t = term.trim();
  if (!t) return recent;
  return [t, ...recent.filter((r) => r.toLowerCase() !== t.toLowerCase())].slice(0, cap);
}

export function toggleFavourite(list: string[], value: string): string[] {
  const clean = value.trim();
  if (!clean) return strList(list, 50);
  const exists = list.some((x) => x.trim().toLowerCase() === clean.toLowerCase());
  return exists
    ? list.filter((x) => x.trim().toLowerCase() !== clean.toLowerCase())
    : strList([...list, clean], 50);
}

/* ------------------------------------------------------ command palette */
export interface PaletteAction {
  id: string;
  /** STR key for the label (en/hi parity enforced in App.tsx). */
  labelKey: string;
  /** Extra match words (English + Hindi transliteration where useful). */
  keywords: string;
}

/** Every palette action maps to a real destination in App.tsx. */
export const PALETTE_ACTIONS: PaletteAction[] = [
  { id: "add-card", labelKey: "paletteAddCard", keywords: "add card new credit debit" },
  { id: "offer-assistant", labelKey: "paletteAssistant", keywords: "ai offer assistant import screenshot pdf url paste extract add offer my card ai chat" },
  { id: "finder", labelKey: "paletteFinder", keywords: "best card finder which card pay purchase" },
  { id: "search-offers", labelKey: "paletteOffers", keywords: "offers deals discounts verified catalogue" },
  { id: "gift-wallet", labelKey: "paletteGift", keywords: "gift cards wallet balance" },
  { id: "coupons", labelKey: "paletteCoupons", keywords: "coupons vouchers codes" },
  { id: "rewards", labelKey: "paletteRewards", keywords: "reward points calculator value" },
  { id: "analytics", labelKey: "paletteAnalytics", keywords: "savings analytics journey history cashback" },
  { id: "add-gift", labelKey: "paletteAddGift", keywords: "add gift card wallet" },
  { id: "add-coupon", labelKey: "paletteAddCoupon", keywords: "add coupon voucher code wallet" },
  { id: "notifications", labelKey: "paletteNotifications", keywords: "reminders notifications expiry alerts" },
  { id: "theme-toggle", labelKey: "paletteTheme", keywords: "theme dark light mode gold" },
  { id: "language-toggle", labelKey: "paletteLanguage", keywords: "language hindi english bhasha" },
  { id: "settings", labelKey: "paletteSettings", keywords: "settings profile personalisation preferences" },
];

/** Filter palette actions by a query against label + keywords. */
export function filterPaletteActions(
  query: string,
  labelOf: (a: PaletteAction) => string,
): PaletteAction[] {
  const q = query.trim().toLowerCase();
  // Duplicate action ids (if the catalogue ever gains one) show once.
  const unique = [...new Map(PALETTE_ACTIONS.map((a) => [a.id, a] as const)).values()];
  if (!q) return unique;
  const tokens = q.split(/\s+/);
  return unique.filter((a) => {
    const hay = `${labelOf(a)} ${a.keywords} ${a.id}`.toLowerCase();
    return tokens.every((t) => hay.includes(t));
  });
}

/** Sanitise persisted merchant-search counts (Merchant Intelligence). */
export function normaliseMerchantSearches(
  raw: unknown,
): Record<string, { count: number; last: string }> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const byKey = new Map<string, { name: string; count: number; last: string }>();
  for (const [name, v] of Object.entries(raw as Record<string, any>)) {
    const clean = name.trim();
    const count = Number(v?.count);
    if (!clean || !Number.isFinite(count) || count <= 0) continue;
    // Case/punctuation variants of one merchant merge into one chip:
    // counts add (they were separate searches), latest date wins.
    const key = clean.toLowerCase().replace(/[^a-z0-9]+/g, "");
    const last = typeof v?.last === "string" ? v.last : "";
    const prev = byKey.get(key);
    if (prev) {
      prev.count = Math.min(9999, prev.count + Math.round(count));
      if (last > prev.last) prev.last = last;
    } else {
      byKey.set(key, { name: clean, count: Math.min(9999, Math.round(count)), last });
    }
  }
  const out: Record<string, { count: number; last: string }> =
    Object.fromEntries([...byKey.values()].map((e) => [e.name, { count: e.count, last: e.last }]));
  // Keep the 30 most-searched merchants so settings stay small.
  return Object.fromEntries(
    Object.entries(out).sort((a, b) => b[1].count - a[1].count).slice(0, 30),
  );
}

/** Record one merchant search (finder) — returns a new prefs object. */
export function recordMerchantSearch(
  p: Personalisation, merchant: string, todayISO: string,
): Personalisation {
  const name = merchant.trim();
  if (!name) return p;
  const existing = Object.keys(p.merchantSearches)
    .find((k) => k.toLowerCase() === name.toLowerCase());
  const key = existing ?? name;
  const prev = p.merchantSearches[key];
  // Same merchant, same day: don't inflate the count on every keystroke.
  if (prev && prev.last === todayISO) return p;
  return {
    ...p,
    merchantSearches: normaliseMerchantSearches({
      ...p.merchantSearches,
      [key]: { count: (prev?.count ?? 0) + 1, last: todayISO },
    }),
  };
}

/** Most-searched merchants first (Merchant Intelligence rail). */
export function topMerchants(p: Personalisation, limit = 6): { name: string; count: number }[] {
  return Object.entries(p.merchantSearches)
    .map(([name, v]) => ({ name, count: v.count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
    .slice(0, limit);
}

export interface FinderMerchantChip {
  name: string; isFavourite: boolean; count: number;
}
/**
 * Finder merchant chips from favourites + most-searched, deduped by
 * merchant identity (case/punctuation-insensitive) with favourites
 * first and their spelling/star preserved. The component previously
 * merged with a Map that let the searched spelling overwrite the
 * favourite, losing the star and showing near-duplicate chips.
 */
export function finderMerchantChips(
  favouriteMerchants: string[],
  top: { name: string; count: number }[],
  limit = 8,
): FinderMerchantChip[] {
  const keyOf = (n: string) => n.trim().toLowerCase().replace(/[^a-z0-9]+/g, "");
  const byKey = new Map<string, FinderMerchantChip>();
  for (const name of favouriteMerchants ?? []) {
    const clean = String(name ?? "").trim();
    if (!clean || byKey.has(keyOf(clean))) continue;
    byKey.set(keyOf(clean), { name: clean, isFavourite: true, count: 0 });
  }
  for (const t of top ?? []) {
    const clean = String(t?.name ?? "").trim();
    if (!clean) continue;
    const prev = byKey.get(keyOf(clean));
    if (prev) prev.count = Math.max(prev.count, Math.round(Number(t.count) || 0));
    else byKey.set(keyOf(clean), {
      name: clean, isFavourite: false, count: Math.round(Number(t.count) || 0),
    });
  }
  return [...byKey.values()].slice(0, Math.max(0, limit));
}

export { isFollowing, toggleFollow, watchlistAlerts, type FollowEntry, type FollowKind } from "./watchlist";
