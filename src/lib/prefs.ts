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

const strList = (v: unknown, cap: number): string[] =>
  Array.isArray(v)
    ? [...new Set(v.filter((x): x is string => typeof x === "string" && x.trim() !== "").map((x) => x.trim()))].slice(0, cap)
    : [];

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
  return list.includes(value) ? list.filter((x) => x !== value) : [...list, value];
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
  if (!q) return [...PALETTE_ACTIONS];
  const tokens = q.split(/\s+/);
  return PALETTE_ACTIONS.filter((a) => {
    const hay = `${labelOf(a)} ${a.keywords} ${a.id}`.toLowerCase();
    return tokens.every((t) => hay.includes(t));
  });
}

/** Sanitise persisted merchant-search counts (Merchant Intelligence). */
export function normaliseMerchantSearches(
  raw: unknown,
): Record<string, { count: number; last: string }> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const out: Record<string, { count: number; last: string }> = {};
  for (const [name, v] of Object.entries(raw as Record<string, any>)) {
    const clean = name.trim();
    const count = Number(v?.count);
    if (!clean || !Number.isFinite(count) || count <= 0) continue;
    out[clean] = {
      count: Math.min(9999, Math.round(count)),
      last: typeof v?.last === "string" ? v.last : "",
    };
  }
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

export { isFollowing, toggleFollow, watchlistAlerts, type FollowEntry, type FollowKind } from "./watchlist";
