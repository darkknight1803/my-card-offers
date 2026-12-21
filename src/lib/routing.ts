// Hash routing types + table (moved verbatim from App.tsx; no behaviour change).
export type Tab = "home" | "cards" | "offers" | "wallet" | "profile" | "tools" | "analytics" | "admin" | "help" | "assistant";
/** Every sidebar / quick-tool destination; each maps to a real view. */
export type NavTarget =
  | "dashboard" | "cards" | "gift" | "coupons" | "vouchers" | "savedOffers"
  | "allOffers" | "bankOffers" | "shoppingOffers" | "merchantOffers"
  | "finder" | "emi" | "points" | "analytics" | "insights"
  | "transactions" | "notifications" | "family" | "profile" | "help" | "admin" | "offerAssistant" | "walletHistory";
export type WalletView = "gift" | "coupon" | "voucher" | "history";
export type ToolsView = "finder" | "emi" | "points" | "insights";
/** Hash routing: #offers #cards #finder #home #wallet #tools #analytics
 *  #profile #help #admin (+ sub-views). #landing and
 *  #card-design-preview are special screens, handled separately. */
export interface HashRoute { tab: Tab; toolsView?: ToolsView; walletView?: WalletView; offersTab?: "discover" | "mine"; offersSourceType?: string; offersCategory?: string; scrollId?: string }
export const HASH_ROUTES: Record<string, HashRoute> = {
  home: { tab: "home" }, dashboard: { tab: "home" },
  cards: { tab: "cards" }, offers: { tab: "offers", offersTab: "discover" },
  "bank-offers": { tab: "offers", offersTab: "discover", offersSourceType: "bank" },
  "shopping-offers": { tab: "offers", offersTab: "discover", offersCategory: "Shopping" },
  "merchant-offers": { tab: "offers", offersTab: "discover", offersSourceType: "merchant" },
  "saved-offers": { tab: "offers", offersTab: "mine" },
  wallet: { tab: "wallet", walletView: "gift" },
  "gift-cards": { tab: "wallet", walletView: "gift" },
  coupons: { tab: "wallet", walletView: "coupon" },
  vouchers: { tab: "wallet", walletView: "voucher" },
  "wallet-history": { tab: "wallet", walletView: "history" },
  tools: { tab: "tools", toolsView: "finder" },
  "money-tools": { tab: "tools", toolsView: "emi", scrollId: "money-tools" },
  finder: { tab: "tools", toolsView: "finder" },
  emi: { tab: "tools", toolsView: "emi", scrollId: "tool-emi" },
  points: { tab: "tools", toolsView: "points", scrollId: "tool-points" },
  rewards: { tab: "tools", toolsView: "points" },
  insights: { tab: "tools", toolsView: "insights" },
  compare: { tab: "tools", toolsView: "insights" },
  milestones: { tab: "tools", toolsView: "insights" },
  subscriptions: { tab: "tools", toolsView: "insights" },
  lounge: { tab: "tools", toolsView: "insights" },
  insurance: { tab: "tools", toolsView: "insights" },
  "spend-controls": { tab: "tools", toolsView: "insights" },
  analytics: { tab: "analytics" }, transactions: { tab: "analytics", scrollId: "transactions" },
  profile: { tab: "profile" }, settings: { tab: "profile" }, family: { tab: "profile", scrollId: "family-profiles" },
  help: { tab: "help" }, admin: { tab: "admin" },
  "offer-assistant": { tab: "assistant" }, assistant: { tab: "assistant" },
};
/** Normalised hash name: "#/Offers/" and "#offers?x=1" both -> "offers". */
export const hashRouteName = (hash: string): string =>
  hash.replace(/^#+\/?/, "").replace(/\/+$/, "").split(/[?#]/)[0]!.toLowerCase();
export const parseHashRoute = (hash: string): HashRoute | null =>
  HASH_ROUTES[hashRouteName(hash)] ?? null;
export const hashForRoute = (
  tab: Tab, toolsView: ToolsView, walletView: WalletView,
  offersPreset?: { tab: "discover" | "mine"; sourceType?: string; category?: string },
): string =>
  tab === "tools" ? (toolsView === "finder" ? "#finder" : toolsView === "emi" ? "#emi" : toolsView === "insights" ? "#insights" : "#points")
    : tab === "wallet" ? (walletView === "coupon" ? "#coupons" : walletView === "voucher" ? "#vouchers" : walletView === "history" ? "#wallet-history" : "#wallet")
      : tab === "offers" ? (offersPreset?.tab === "mine" ? "#saved-offers"
        : offersPreset?.sourceType === "bank" ? "#bank-offers"
        : offersPreset?.sourceType === "merchant" ? "#merchant-offers"
        : offersPreset?.category === "Shopping" ? "#shopping-offers" : "#offers")
        : tab === "assistant" ? "#offer-assistant" : `#${tab}`;
