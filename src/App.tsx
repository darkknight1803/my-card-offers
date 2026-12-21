// My Card Offers — mobile-first wallet for card offers, gift cards & coupons.
//
// Honest architecture (v2 + Supabase):
//  * Local-first: your wallet lives in this browser's localStorage via
//    src/services/api.ts. When Supabase is configured via .env and you sign
//    in, it also syncs to your private Supabase rows (RLS isolation).
//    No bank login, no OTP, ever.
//  * Real offers come from the curated catalogue in src/data/catalogueData.ts
//    (lazily loaded chunk; types/helpers in src/data/catalogue.ts) —
//    each verified on an official bank/network/merchant page, with source
//    link + verification date. Expired offers are hidden by date logic.
//  * Cards store last-4 digits only. Never a full number, CVV or card PIN.

import { Suspense, lazy, useEffect, useMemo, useRef, useState, type FunctionComponent, type CSSProperties, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
// Charts are lazy-loaded so recharts stays out of the initial bundle.
export const MonthlyLine = lazy(() => import("./components/Charts").then((m) => ({ default: m.MonthlyLine })));
export const CategoryPie = lazy(() => import("./components/Charts").then((m) => ({ default: m.CategoryPie })));
export const MerchantBar = lazy(() => import("./components/Charts").then((m) => ({ default: m.MerchantBar })));
export const ChartFallback = () => <div className="skeleton h-[200px] rounded-2xl" aria-label="Loading chart" />;
// Landing page is lazy-loaded: returning users go straight into the app
// and never download it; new/guest visitors get it as the entry screen.
const Landing = lazy(() => import("./components/Landing"));
import type { LandingAction } from "./components/Landing";
import { authModeForHash, canonicalIssuers, shouldShowLanding } from "./lib/landing";
import {
  AlarmClock, ArrowLeftRight, BadgeCheck, Bell, BellOff, Calculator, CalendarDays, Camera, Coins,
  Check, ChevronLeft, ChevronRight, Copy, CreditCard, Download, ExternalLink,
  Eye, EyeOff, Gift, Heart, HelpCircle, Home, Landmark, LayoutGrid, Lock, LogOut, Mail, Moon, PanelLeftClose, PanelLeftOpen, Pencil,
  GripVertical, ImagePlus, Layers, Pin, Plus, RefreshCw, ScanBarcode, Search, Settings, Share2, ShieldCheck, ShoppingBag, Sparkles,
  Star, Sun, Ticket, Trophy, Clock3, Trash2, TrendingUp, Upload, User, Wallet, WifiOff, X,
  ArrowRight, BarChart3, Crown, Flame, Receipt, Users, Zap,
  ArrowDown, ArrowUp, ChevronDown, Command, SlidersHorizontal, Gauge,
} from "lucide-react";
import { api, validateBackup } from "./services/api";
import {
  clearCloudWallet, cloudSession, cloudSignIn, cloudSignInGoogle, cloudSignOut,
  cloudResetPassword, cloudSignUp, fetchRemoteCatalogue, flushOutbox, isSupabaseConfigured,
  onCloudAuthChange, pendingSyncCount, pullCloudWallet, pushCloudOp, pushCloudWallet,
} from "./services/supabase";
import type { User as CloudUser } from "@supabase/supabase-js";
import { CARD_CATALOG, CATALOG_BANKS, CATALOG_BRANDS, STARTER_CARDS, brandOf, searchCatalog, type CatalogCard } from "./data/cardCatalog";
import {
  catalogueMatchesCard, latestCatalogueVerifiedOn, isCatalogueLive, offerVerificationStatus,
  type CatalogueOffer, type VerificationStatus,
} from "./data/catalogue";
import { SMART_CATEGORIES, giftMetrics, maskCode, walletUseSaving } from "./lib/finder";
import { buildInsights } from "./lib/insights";
import { dedupeCatalogueOffers, filterCatalogueOffers, merchantFilterOptions } from "./lib/offerFilters";
import { savingsJourney } from "./lib/savingsJourney";
import { buildSearchIndex, searchIndex, searchSuggestions } from "./lib/searchIndex";
import {
  WIDGET_IDS, filterPaletteActions, moveWidget, normalisePersonalisation,
  normalisePrivacySettings, personalisationPatch, pushRecentSearch, recordMerchantSearch, toggleFavourite,
  toggleWidgetHidden, topMerchants, type Personalisation, type WidgetId,
} from "./lib/prefs";
import { keyActionFeedback, setFeedbackPrefs } from "./lib/feedback";
import { greetingPeriod, savingsSeries, shouldShowIntro } from "./lib/dashboard";
import { CardVisual, FlippableCardVisual } from "./components/CardVisual";
import { BankLogo, BrandBadge, BrandHero, BrandOfferCard, BrandSticker, NetworkLogo } from "./components/Brand";
import { BRAND_REGISTRY, applyBrandOverrides, type BrandEntry, type BrandOverride } from "./data/brandRegistry";
import { matchBrand } from "./lib/brandMatch";
import {
  ILLUSTRATIVE_NOTE, customDesign, designForCatalogCard, designForUserCard,
  type CardDesignConfig, type CardLayout, type CardTexture,
} from "./data/cardDesigns";
import { deleteCardPhoto, loadCardPhoto, saveCardPhoto } from "./lib/cardPhoto";
import {
  buildReminders, daysLeft, emiCost,
  expiringSoonItems as expiringSoonItemsLib,
  expiringSoonSummary as expiringSoonSummaryLib,
  groupByExpiryMonth, hashPin, isUnconfirmedSampleCard, localTodayISO,
  offerBenefit, pointsNeededFor, walletBalanceSummary, pointsValue, shareOfferText, verifyPin,
  type ReminderItem,
} from "./lib/logic";
import {
  CATEGORIES, CAT_COLORS, expiryBadge, fmtDate, hashColor, money as moneyRaw, todayISO, uid,
} from "./lib/format";
import {
  Avatar, btnDanger, btnGhost, btnPrimary, cardCls, chipCls, CountUp, Empty, Field,
  inputCls, Kinetic, labelCls, Marquee, prefersReducedMotion, Progress, Reveal, Row,
  LazyBoundary, SegTabs, Sheet, spotlightMove, stagger, SwipeRow, Toggle,
} from "./components/ui";
import { Codes } from "./components/Codes";
import { WatchlistSection } from "./components/Watchlist";
import { isFollowing, toggleFollow } from "./lib/watchlist";
// Lazy route chunks with one retry: a stale service-worker chunk after a
// deploy used to leave Cards on "Loading page" for >5s (mobile FAIL).
// Retry once after a beat; LazyBoundary still offers Reload if it fails.
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- route prop types vary; C preserves each one
const lazyRetry = <C extends FunctionComponent<any>>(load: () => Promise<{ default: C }>) => lazy<C>(async () => {
  try { return await load(); }
  catch {
    await new Promise((r) => setTimeout(r, 700));
    return load();
  }
});
const OfferAssistant = lazyRetry(() => import("./components/OfferAssistant"));
const StitchSections = lazyRetry(() => import("./components/StitchSections"));
const BestCardFinder = lazyRetry(() => import("./components/Tools").then((m) => ({ default: m.BestCardFinder })));
const MoneyTools = lazyRetry(() => import("./components/Tools").then((m) => ({ default: m.MoneyTools })));
const CardsScreen = lazyRetry(() => import("./components/Cards").then((m) => ({ default: m.CardsScreen })));
const OffersScreen = lazyRetry(() => import("./components/Offers").then((m) => ({ default: m.OffersScreen })));
const WalletScreen = lazyRetry(() => import("./components/Wallet").then((m) => ({ default: m.WalletScreen })));
const Analytics = lazyRetry(() => import("./components/Analytics").then((m) => ({ default: m.Analytics })));
const HelpScreen = lazyRetry(() => import("./components/Profile").then((m) => ({ default: m.HelpScreen })));
const ProfileScreen = lazyRetry(() => import("./components/Profile").then((m) => ({ default: m.ProfileScreen })));
const AdminPanel = lazyRetry(() => import("./components/Admin").then((m) => ({ default: m.AdminPanel })));
/** Warm route chunks on idle so first tap on Cards/Offers/Finder is
 *  instant instead of a multi-second "Loading page" skeleton. */
const preloadRouteChunks = () => {
  void import("./components/Cards");
  void import("./components/Offers");
  void import("./components/Tools");
  void import("./components/Wallet");
  void import("./components/Profile");
  void import("./components/Analytics");
  // OfferAssistant was missing: first AI tap was a cold chunk and sat on
  // the blank skeleton >5s on a slow connection (390px live test
  // 2026-12-21, seen in light mode because that was the first visit).
  void import("./components/OfferAssistant");
  void import("./components/StitchSections");
};
import type { ExtractedOffer } from "./lib/offerImport";
import {
  assistantNotifications, finderOffersFromCommunity,
  loadCommunitySubmissions, loadPersonalOffers,
} from "./lib/communityOffers";

/* ------------------------------------------------------------------ types */
export type D = Record<string, any>;
export interface Rec { id: string; kind: string; data: D; deletedAt: string | null; updatedAt: string }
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
interface HashRoute { tab: Tab; toolsView?: ToolsView; walletView?: WalletView; offersTab?: "discover" | "mine"; offersSourceType?: string; offersCategory?: string; scrollId?: string }
const HASH_ROUTES: Record<string, HashRoute> = {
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
const parseHashRoute = (hash: string): HashRoute | null =>
  HASH_ROUTES[hashRouteName(hash)] ?? null;
const hashForRoute = (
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

const STR: Record<string, Record<string, string>> = {
  en: {
    home: "Home", cards: "Cards", offers: "Offers", wallet: "Wallet", profile: "Profile",
    expiring: "Expiring in 7 days", bestCard: "Best card for this purchase", activeOffers: "Active offers",
    giftBalance: "Gift card balance", expiringSoon: "Expiring soon", totalSavings: "Total savings",
    greeting: "Hello", search: "Search cards, offers, gift cards…", add: "Add", addCard: "Add card",
    verifiedOffers: "Verified offers", myOffers: "My offers", giftCards: "Gift Cards", coupons: "Coupons",
    usedExpired: "Used / Expired", yourCards: "Your cards", seeAll: "See all", save: "Save",
    officialPage: "Official page", saveToMyOffers: "Save to my offers", saved: "Saved",
    reportWrong: "Report wrong/expired", suggestOffer: "Suggest an offer", reminders: "Reminders",
    settings: "Settings", logout: "Log out", privacy: "Privacy", yourData: "Your data", profiles: "Profiles",
    savingsTracker: "Savings tracker", quickAdd: "Quick add", showAtCheckout: "Show at checkout",
    markUsed: "Mark used", updateBalance: "Update balance", noCardsYet: "No cards yet",
    illustrativeNote: "Illustrative card design. Your actual card may look different.",
    cardDesignPreview: "Card design preview", hideCardDetails: "Hide card details",
    flipCard: "Flip card", offersForThisCard: "Offers for this card",
    uploadCardPhoto: "Upload my card photo", removePhoto: "Remove photo",
    exportPng: "Export PNG", shareImage: "Share image",
    carouselView: "Carousel", stackedView: "Stacked wallet", dragToReorder: "Drag to reorder",
    landingPage: "Landing page",
    dashboard: "Dashboard", overview: "Overview", myWallet: "My Wallet", discover: "Discover",
    tools: "Tools", account: "Account", myCards: "My Cards", savedOffers: "Saved Offers",
    allOffers: "All Offers", bankOffers: "Bank Offers", shoppingOffers: "Shopping Offers",
    bestCardFinder: "Best Card Finder", emiCalculator: "EMI Calculator",
    rewardPoints: "Reward Points", savingsAnalytics: "Savings Analytics",
    notifications: "Notifications", settingsProfile: "Settings / Profile", help: "Help", admin: "Admin",
    offerAssistant: "My Card AI",
    aiAddOffer: "Add offer with AI",
    aiAssistantSub: "Screenshot, URL, PDF or text — AI extracts the offer, you review before saving",
    aiAssistantOpen: "Open My Card AI",
    paletteAssistant: "Add offer with AI assistant",
    exploreSections: "All sections",
    cardInsights: "Card Insights", cardComparison: "Card Comparison",
    savingsMilestones: "Savings Milestones", subscriptionsExpiring: "Subscriptions & Expiring Value",
    loungeBenefits: "Lounge Benefits", insuranceBenefits: "Insurance Benefits",
    spendControls: "Spend Controls", rewardsRedemption: "Rewards Redemption",
    tagline: "Your cards, offers and savings — all in one place",
    findBestCard: "Find Best Card", recommendedOffers: "Recommended Offers",
    bestDeals: "Best Deals", recentActivity: "Recent Activity", quickTools: "Quick Tools",
    availableRewards: "Available Rewards", starterCards: "Add sample / popular cards",
    collapseSidebar: "Collapse sidebar", expandSidebar: "Expand sidebar",
    bestValue: "BEST VALUE", guaranteed: "Guaranteed", estimated: "Estimated",
    notVerified: "Not Verified", verified: "Verified", active: "Active", inactive: "Inactive",
    searchCards: "Search your cards…",
    goodMorning: "Good Morning", goodAfternoon: "Good Afternoon", goodEvening: "Good Evening", goodNight: "Good Night",
    findMyBestCard: "Find My Best Card", addNewCard: "Add New Card",
    saveMore: "Save More.", spendSmarter: "Spend Smarter.",
    brandTagline: "Know Your Cards. Maximise Your Savings.",
    vouchers: "Vouchers", merchantOffers: "Merchant Offers", transactions: "Transactions",
    familyProfiles: "Family Profiles", helpSupport: "Help & Support",
    activeCardsSub: "Active Cards", greatDealsSub: "Great Deals", acrossCardsSub: "Across {n} Cards",
    pointsSub: "Points", thisYearSub: "This Year", addCardSub: "Add a card to start",
    matchOffersSub: "Add a card for offers", addGiftSub: "Add a gift card",
    trackPointsSub: "Add points to track", logSavingSub: "Log your first saving",
    myWalletPanel: "My Wallet", savingsOverview: "Savings Overview", recommendedOffer: "Recommended Offer",
    viewAll: "View All", viewDeal: "View Deal", viewDetails: "View Details", shopNow: "Shop Now",
    allCardsActive: "All cards active", cardsInactive: "{n} inactive",
    last6Months: "Last 6 Months", last12Months: "Last 12 Months",
    bestDealsForYou: "Best Deals for You", tillDate: "Till {date}", anyCard: "Any Card",
    expiringSoonStrip: "Expiring Soon — {text} will expire in the next 7 days.",
    expiringSoonStripOne: "Expiring Soon — {text} will expire in the next 7 days.",
    hideBalances: "Hide balances", hideBalancesSub: "Show •••• instead of amounts",
    familyDuplicate: "A family profile with this name already exists — switch to it above instead of adding it again.",
    expiredCard: "Expired",
    expiringAllClear: "All clear — nothing expires in the next 7 days.",
    offersWord: "offers", offerWord: "offer", giftCardsWord: "gift cards", giftCardWord: "gift card", couponsWord: "coupons", couponWord: "coupon", vouchersWord: "vouchers", voucherWord: "voucher", andWord: "and",
    hindiPartialNote: "Hindi translation is partial — main navigation is in Hindi, some detailed labels and offer terms remain in English.",
    currencyInrNote: "Amounts are stored in Indian rupees (₹ INR). Other currencies are not offered because changing only the symbol without a live exchange rate would misstate your money.",
    smartSaverFree: "Smart Saver", freePlanSub: "Free plan — all tools included",
    exploreMoneyTools: "Explore money tools",
    searchPill: "Search cards, offers, merchants…",
    noRecommended: "Add a card and your best matched verified offer will appear here.",
    walletEmpty: "Your cards will stack here once you add them.",
    savingsEmpty: "Log a saving and your savings line will grow here.",
    addGiftCardTool: "Add Gift Card", rewardPointsCalc: "Reward Points Calculator",
    introAnimation: "Intro animation", whichCardToday: "Which card should I use today?",
    milestoneSaved: "Milestone — over {amount} saved with your cards",
    heroLine1: "Your Cards. Your Benefits. Your Money.",
    heroLine2: "Every card has hidden benefits. Discover yours.",
    cardIntelligence: "Card Intelligence",
    insightsEmpty: "No insights yet. Add a card, gift card or points balance and real, data-backed insights will appear here.",
    commandCentre: "Command Centre", customise: "Customise", doneCustomising: "Done",
    widgetCards: "Cards", widgetCreditLimits: "Credit limits (entered by you)",
    widgetPoints: "Reward points", widgetGiftBalance: "Gift balance",
    widgetMonthlySavings: "Saved this month", widgetCashback: "Cashback earned",
    widgetExpiries: "Upcoming expiries", widgetDiscounts: "Available discounts",
    smartestPayment: "Find Your Smartest Payment",
    paySmarter: "Don't just pay. Pay smarter.",
    findBestDeal: "Find My Best Deal",
    bestPaymentMethod: "Your Best Payment Method",
    conditional: "Conditional", totalBenefit: "Total benefit",
    finalEffectiveCost: "Final effective cost (after later cashback/rewards)",
    whatIfSpend: "What if I spend",
    bestByCategory: "Best card by category",
    merchantIntelligence: "Merchant Intelligence",
    frequentlySearched: "Frequently searched",
    iPaidWithThis: "I paid with this",
    shareResult: "Share result",
    savingsJourney: "My Savings Journey",
    realisedSavings: "Realised savings",
    potentialSavings: "Potential (not yet realised)",
    personalisation: "Personalisation",
    goldIntensity: "Gold intensity", goldSubtle: "Subtle", goldStandard: "Standard",
    soundEffects: "Sound effects", hapticsLabel: "Haptics (vibration)",
    defaultCategory: "Default purchase category",
    favouriteMerchants: "Favourite merchants",
    favouriteCard: "Favourite card",
    paletteAddCard: "Add a card", paletteFinder: "Find my smartest payment",
    paletteOffers: "Search verified offers", paletteGift: "Gift card wallet",
    paletteCoupons: "Coupons", paletteRewards: "Reward points",
    paletteAnalytics: "Savings analytics", paletteAddGift: "Add gift card", paletteAddCoupon: "Add coupon",
    paletteNotifications: "Reminders", paletteTheme: "Toggle theme",
    paletteLanguage: "Switch language", paletteSettings: "Settings and personalisation",
    recentSearches: "Recent searches", suggestionsLabel: "Suggestions",
    searchEverything: "Search cards, banks, merchants, offers…",
    selectedCard: "Selected card", paymentHistory: "Payment history",
    noPaymentHistory: "No payment history recorded yet. Confirm a payment in the finder and it will appear here.",
    copiedLabel: "Copied",
    brandRegistry: "Brand registry", addBrand: "Add brand", searchBrands: "Search brands…",
    brandName: "Brand name", brandAliases: "Aliases (comma separated)", brandCategory: "Category",
    brandColour: "Brand colour", brandLogoUrl: "Licensed logo URL (optional)",
    brandActive: "Active", brandPreview: "Sticker preview",
    showMore: "Show more", showLess: "Show less",
    brandLicenceNote: "Only add a logo URL for an officially licensed asset. Otherwise the text wordmark sticker is used — never a copied logo.",
    researchCentre: "AI Research Centre", researchStartNow: "Start research now",
    researchPause: "Pause scheduled research", researchResume: "Resume research",
    researchReverifyAll: "Reverify all active offers", researchBank: "Research a bank",
    researchMerchant: "Research a merchant", researchQueue: "Queue",
    researchAwaiting: "Awaiting verification", researchVerifiedLive: "Verified live offers",
    researchDuplicates: "Duplicates prevented", researchLastRun: "Last research run",
    researchNextRun: "Next scheduled run", researchHistory: "Research history",
    researchEvidence: "Source evidence", researchApprove: "Approve & publish",
    researchReject: "Reject", researchPausedNote: "Scheduled research is paused on this device.",
    offersBannerVerified: "Real offers verified on official bank/network/merchant pages on {date} (bundled catalogue).",
    offersBannerSupabase: "Real offers verified on official bank/network/merchant pages — loaded from the Supabase catalogue published by the admin.",
    offersBannerCurated: "This is a curated catalogue, not a live bank feed — always re-check the official page before paying.",
    expiredHiddenNote: "Expired offers are hidden.",
    expiredShownNote: "Expired offers are shown below — untick Show expired to hide them again.",
    showExpired: "Show expired",
    heroHeading: "Make every card count.",
    heroSub: "Discover hidden benefits, compare rewards and maximise every purchase.",
    unlockBenefits: "Unlock your card benefits",
    unlockDesc: "Add your cards to discover personalised offers, rewards and the best payment options.",
    addMyCard: "Add My Card", browseOffers: "Browse Offers",
    savingsTracked: "Savings Tracked", availableBenefits: "Available Benefits",
    finderNav: "Finder", verifiedOnly: "Verified only",
    creditCardsOnly: "Credit cards", debitCardsOnly: "Debit cards",
    clearFilters: "Clear filters",
    follow: "Follow", following: "Following", unfollow: "Unfollow",
    watchlist: "Watchlist", newBadge: "New",
    watchlistSub: "New and expiring offers for the merchants, banks and categories you follow.",
    noFollowsYet: "Follow a merchant, bank or category from Offers and new or expiring offers for them will show up here.",
    watchlistQuiet: "Nothing new, and nothing you follow expires in the next 7 days.",
    newForYou: "New for you", expiringFollowed: "Expiring in 7 days — followed",
    weeklyDigest: "Weekly digest",
    digestSub: "Your best followed offers and the ones expiring soonest, from the catalogue on this device.",
    bestFollowed: "Best followed offers",
    inAppOnlyNote: "In-app only — watchlist alerts appear here when you open the app. No push, email or SMS is sent.",
    followHint: "Follow a merchant, bank or category to see its new and expiring offers on Home and in Reminders.",
  },
  hi: {
    home: "होम", cards: "कार्ड", offers: "ऑफ़र", wallet: "वॉलेट", profile: "प्रोफ़ाइल",
    expiring: "7 दिनों में समाप्त", bestCard: "इस खरीद के लिए सर्वश्रेष्ठ कार्ड", activeOffers: "सक्रिय ऑफ़र",
    giftBalance: "गिफ्ट कार्ड बैलेंस", expiringSoon: "जल्द समाप्त", totalSavings: "कुल बचत",
    greeting: "नमस्ते", search: "कार्ड, ऑफ़र, गिफ्ट कार्ड खोजें…", add: "जोड़ें", addCard: "कार्ड जोड़ें",
    verifiedOffers: "सत्यापित ऑफ़र", myOffers: "मेरे ऑफ़र", giftCards: "गिफ्ट कार्ड", coupons: "कूपन",
    usedExpired: "उपयोग किए / समाप्त", yourCards: "आपके कार्ड", seeAll: "सभी देखें", save: "सहेजें",
    officialPage: "आधिकारिक पेज", saveToMyOffers: "मेरे ऑफ़र में सहेजें", saved: "सहेजा गया",
    reportWrong: "गलत/समाप्त रिपोर्ट करें", suggestOffer: "ऑफ़र सुझाएं", reminders: "रिमाइंडर",
    settings: "सेटिंग्स", logout: "लॉग आउट", privacy: "गोपनीयता", yourData: "आपका डेटा", profiles: "प्रोफ़ाइल",
    savingsTracker: "बचत ट्रैकर", quickAdd: "त्वरित जोड़ें", showAtCheckout: "चेकआउट पर दिखाएं",
    markUsed: "उपयोग किया", updateBalance: "बैलेंस अपडेट करें", noCardsYet: "अभी कोई कार्ड नहीं",
    illustrativeNote: "यह कार्ड डिज़ाइन केवल उदाहरण है। आपका असली कार्ड अलग दिख सकता है।",
    cardDesignPreview: "कार्ड डिज़ाइन प्रीव्यू", hideCardDetails: "कार्ड विवरण छिपाएं",
    flipCard: "कार्ड पलटें", offersForThisCard: "इस कार्ड के ऑफ़र",
    uploadCardPhoto: "मेरे कार्ड की फोटो अपलोड करें", removePhoto: "फोटो हटाएं",
    exportPng: "PNG निर्यात करें", shareImage: "छवि साझा करें",
    carouselView: "कैराउज़ल", stackedView: "स्टैक्ड वॉलेट", dragToReorder: "क्रम बदलने के लिए खींचें",
    landingPage: "लैंडिंग पेज",
    dashboard: "डैशबोर्ड", overview: "अवलोकन", myWallet: "मेरा वॉलेट", discover: "खोजें",
    tools: "टूल्स", account: "खाता", myCards: "मेरे कार्ड", savedOffers: "सहेजे गए ऑफ़र",
    allOffers: "सभी ऑफ़र", bankOffers: "बैंक ऑफ़र", shoppingOffers: "शॉपिंग ऑफ़र",
    bestCardFinder: "सर्वश्रेष्ठ कार्ड खोजक", emiCalculator: "EMI कैलकुलेटर",
    rewardPoints: "रिवॉर्ड पॉइंट्स", savingsAnalytics: "बचत विश्लेषण",
    notifications: "सूचनाएं", settingsProfile: "सेटिंग्स / प्रोफ़ाइल", help: "सहायता", admin: "एडमिन",
    offerAssistant: "My Card AI",
    aiAddOffer: "AI से ऑफ़र जोड़ें",
    aiAssistantSub: "स्क्रीनशॉट, URL, PDF या टेक्स्ट — AI ऑफ़र निकालता है, सहेजने से पहले आप जांचते हैं",
    aiAssistantOpen: "My Card AI खोलें",
    paletteAssistant: "AI असिस्टेंट से ऑफ़र जोड़ें",
    exploreSections: "सभी सेक्शन",
    tagline: "आपके कार्ड, ऑफ़र और बचत — सब एक जगह",
    findBestCard: "सर्वश्रेष्ठ कार्ड खोजें", recommendedOffers: "अनुशंसित ऑफ़र",
    bestDeals: "सर्वश्रेष्ठ डील", recentActivity: "हाल की गतिविधि", quickTools: "त्वरित टूल्स",
    availableRewards: "उपलब्ध रिवॉर्ड", starterCards: "नमूना / लोकप्रिय कार्ड जोड़ें",
    collapseSidebar: "साइडबार छोटा करें", expandSidebar: "साइडबार बड़ा करें",
    bestValue: "सर्वश्रेष्ठ मूल्य", guaranteed: "निश्चित", estimated: "अनुमानित",
    notVerified: "असत्यापित", verified: "सत्यापित", active: "सक्रिय", inactive: "निष्क्रिय",
    searchCards: "अपने कार्ड खोजें…",
    goodMorning: "शुभ प्रभात", goodAfternoon: "शुभ दोपहर", goodEvening: "शुभ संध्या", goodNight: "शुभ रात्रि",
    findMyBestCard: "मेरा सर्वश्रेष्ठ कार्ड खोजें", addNewCard: "नया कार्ड जोड़ें",
    saveMore: "ज़्यादा बचाएं।", spendSmarter: "समझदारी से खर्च करें।",
    brandTagline: "अपने कार्ड जानें। अपनी बचत बढ़ाएं।",
    vouchers: "वाउचर", merchantOffers: "मर्चेंट ऑफ़र", transactions: "लेन-देन",
    familyProfiles: "परिवार प्रोफ़ाइल", helpSupport: "सहायता और समर्थन",
    activeCardsSub: "सक्रिय कार्ड", greatDealsSub: "बेहतरीन डील", acrossCardsSub: "{n} कार्डों में",
    pointsSub: "पॉइंट्स", thisYearSub: "इस वर्ष", addCardSub: "शुरू करने के लिए कार्ड जोड़ें",
    matchOffersSub: "ऑफ़र के लिए कार्ड जोड़ें", addGiftSub: "गिफ्ट कार्ड जोड़ें",
    trackPointsSub: "ट्रैक करने के लिए पॉइंट्स जोड़ें", logSavingSub: "अपनी पहली बचत दर्ज करें",
    myWalletPanel: "मेरा वॉलेट", savingsOverview: "बचत अवलोकन", recommendedOffer: "अनुशंसित ऑफ़र",
    viewAll: "सभी देखें", viewDeal: "डील देखें", viewDetails: "विवरण देखें", shopNow: "अभी खरीदें",
    allCardsActive: "सभी कार्ड सक्रिय", cardsInactive: "{n} निष्क्रिय",
    last6Months: "पिछले 6 महीने", last12Months: "पिछले 12 महीने",
    bestDealsForYou: "आपके लिए सर्वश्रेष्ठ डील", tillDate: "{date} तक", anyCard: "कोई भी कार्ड",
    expiringSoonStrip: "जल्द समाप्त: {text} अगले 7 दिनों में समाप्त हो जाएंगे।",
    expiringSoonStripOne: "जल्द समाप्त: {text} अगले 7 दिनों में समाप्त हो जाएगा।",
    hideBalances: "बैलेंस छिपाएं", hideBalancesSub: "राशि के बजाय •••• दिखाएं",
    familyDuplicate: "इस नाम की परिवार प्रोफ़ाइल पहले से मौजूद है — उसे फिर से जोड़ने के बजाय ऊपर से उसी पर जाएं।",
    expiredCard: "समाप्त",
    expiringAllClear: "सब ठीक है — अगले 7 दिनों में कुछ समाप्त नहीं होगा।",
    offersWord: "ऑफ़र", offerWord: "ऑफ़र", giftCardsWord: "गिफ्ट कार्ड", giftCardWord: "गिफ्ट कार्ड", couponsWord: "कूपन", couponWord: "कूपन", vouchersWord: "वाउचर", voucherWord: "वाउचर", andWord: "और",
    hindiPartialNote: "हिन्दी अनुवाद आंशिक है — मुख्य नेविगेशन हिन्दी में है, कुछ विस्तृत लेबल और ऑफ़र शर्तें अंग्रेज़ी में रहती हैं।",
    currencyInrNote: "राशियाँ भारतीय रुपये (₹ INR) में संग्रहीत हैं। अन्य मुद्राएँ नहीं दी गई हैं, क्योंकि लाइव विनिमय दर के बिना केवल प्रतीक बदलने से आपकी राशि गलत दिखेगी।",
    smartSaverFree: "स्मार्ट सेवर", freePlanSub: "मुफ़्त प्लान — सभी टूल्स शामिल",
    exploreMoneyTools: "मनी टूल्स देखें",
    searchPill: "कार्ड, ऑफ़र, मर्चेंट खोजें…",
    noRecommended: "कार्ड जोड़ें और आपका सर्वश्रेष्ठ सत्यापित ऑफ़र यहाँ दिखेगा।",
    walletEmpty: "कार्ड जोड़ने पर वे यहाँ दिखेंगे।",
    savingsEmpty: "बचत दर्ज करें और आपकी बचत रेखा यहाँ बढ़ेगी।",
    addGiftCardTool: "गिफ्ट कार्ड जोड़ें", rewardPointsCalc: "रिवॉर्ड पॉइंट्स कैलकुलेटर",
    introAnimation: "इंट्रो एनिमेशन", whichCardToday: "आज मुझे कौन सा कार्ड उपयोग करना चाहिए?",
    milestoneSaved: "मील का पत्थर — आपके कार्डों से {amount} से ज़्यादा बचत",
    heroLine1: "आपके कार्ड। आपके लाभ। आपका पैसा।",
    heroLine2: "हर कार्ड में छिपे लाभ हैं। अपने लाभ खोजें।",
    cardIntelligence: "कार्ड इंटेलिजेंस",
    insightsEmpty: "अभी कोई इनसाइट नहीं। कार्ड, गिफ्ट कार्ड या पॉइंट्स जोड़ें और असली डेटा पर आधारित इनसाइट यहाँ दिखेंगी।",
    commandCentre: "कमांड सेंटर", customise: "कस्टमाइज़ करें", doneCustomising: "हो गया",
    widgetCards: "कार्ड", widgetCreditLimits: "क्रेडिट लिमिट (आपके द्वारा दर्ज)",
    widgetPoints: "रिवॉर्ड पॉइंट्स", widgetGiftBalance: "गिफ्ट बैलेंस",
    widgetMonthlySavings: "इस महीने की बचत", widgetCashback: "अर्जित कैशबैक",
    widgetExpiries: "आने वाली समाप्तियाँ", widgetDiscounts: "उपलब्ध छूट",
    smartestPayment: "अपना सबसे स्मार्ट भुगतान खोजें",
    paySmarter: "सिर्फ़ भुगतान न करें। स्मार्ट भुगतान करें।",
    findBestDeal: "मेरी सर्वश्रेष्ठ डील खोजें",
    bestPaymentMethod: "आपका सर्वश्रेष्ठ भुगतान तरीका",
    conditional: "शर्तों के अधीन", totalBenefit: "कुल लाभ",
    finalEffectiveCost: "अंतिम प्रभावी लागत (बाद के कैशबैक/रिवॉर्ड के बाद)",
    whatIfSpend: "अगर मैं खर्च करूँ",
    bestByCategory: "श्रेणी के अनुसार सर्वश्रेष्ठ कार्ड",
    merchantIntelligence: "मर्चेंट इंटेलिजेंस",
    frequentlySearched: "अक्सर खोजे गए",
    iPaidWithThis: "मैंने इससे भुगतान किया",
    shareResult: "परिणाम साझा करें",
    savingsJourney: "मेरी बचत यात्रा",
    realisedSavings: "वास्तविक बचत",
    potentialSavings: "संभावित बचत (अभी वास्तविक नहीं)",
    personalisation: "पर्सनलाइज़ेशन",
    goldIntensity: "गोल्ड इंटेंसिटी", goldSubtle: "हल्का", goldStandard: "मानक",
    soundEffects: "साउंड इफ़ेक्ट", hapticsLabel: "हैप्टिक्स (वाइब्रेशन)",
    defaultCategory: "डिफ़ॉल्ट खरीद श्रेणी",
    favouriteMerchants: "पसंदीदा मर्चेंट",
    favouriteCard: "पसंदीदा कार्ड",
    paletteAddCard: "कार्ड जोड़ें", paletteFinder: "मेरा सबसे स्मार्ट भुगतान खोजें",
    paletteOffers: "सत्यापित ऑफ़र खोजें", paletteGift: "गिफ्ट कार्ड वॉलेट",
    paletteCoupons: "कूपन", paletteRewards: "रिवॉर्ड पॉइंट्स",
    paletteAnalytics: "बचत विश्लेषण", paletteAddGift: "गिफ्ट कार्ड जोड़ें", paletteAddCoupon: "कूपन जोड़ें",
    paletteNotifications: "रिमाइंडर", paletteTheme: "थीम बदलें",
    paletteLanguage: "भाषा बदलें", paletteSettings: "सेटिंग्स और पर्सनलाइज़ेशन",
    recentSearches: "हाल की खोजें", suggestionsLabel: "सुझाव",
    searchEverything: "कार्ड, बैंक, मर्चेंट, ऑफ़र खोजें…",
    selectedCard: "चुना गया कार्ड", paymentHistory: "भुगतान इतिहास",
    noPaymentHistory: "अभी कोई भुगतान इतिहास दर्ज नहीं है। फ़ाइंडर में भुगतान की पुष्टि करें और वह यहाँ दिखेगा।",
    copiedLabel: "कॉपी हो गया",
    brandRegistry: "ब्रांड रजिस्ट्री", addBrand: "ब्रांड जोड़ें", searchBrands: "ब्रांड खोजें…",
    brandName: "ब्रांड नाम", brandAliases: "उपनाम (कॉमा से अलग)", brandCategory: "श्रेणी",
    brandColour: "ब्रांड रंग", brandLogoUrl: "लाइसेंस प्राप्त लोगो URL (वैकल्पिक)",
    brandActive: "सक्रिय", brandPreview: "स्टिकर प्रीव्यू",
    showMore: "और दिखाएं", showLess: "कम दिखाएं",
    brandLicenceNote: "केवल आधिकारिक रूप से लाइसेंस प्राप्त लोगो का URL जोड़ें। अन्यथा टेक्स्ट वर्डमार्क स्टिकर उपयोग होगा — कॉपी किया लोगो कभी नहीं।",
    researchCentre: "AI रिसर्च सेंटर", researchStartNow: "अभी रिसर्च शुरू करें",
    researchPause: "निर्धारित रिसर्च रोकें", researchResume: "रिसर्च फिर शुरू करें",
    researchReverifyAll: "सभी सक्रिय ऑफ़र पुनः सत्यापित करें", researchBank: "बैंक की रिसर्च करें",
    researchMerchant: "मर्चेंट की रिसर्च करें", researchQueue: "कतार में जोड़ें",
    researchAwaiting: "सत्यापन की प्रतीक्षा", researchVerifiedLive: "सत्यापित लाइव ऑफ़र",
    researchDuplicates: "रोके गए डुप्लिकेट", researchLastRun: "अंतिम रिसर्च रन",
    researchNextRun: "अगला निर्धारित रन", researchHistory: "रिसर्च इतिहास",
    researchEvidence: "स्रोत प्रमाण", researchApprove: "स्वीकृत करें और प्रकाशित करें",
    researchReject: "अस्वीकार करें", researchPausedNote: "इस डिवाइस पर निर्धारित रिसर्च रुकी हुई है।",
    offersBannerVerified: "आधिकारिक बैंक/नेटवर्क/मर्चेंट पेजों पर {date} को सत्यापित असली ऑफ़र (बंडल कैटलॉग)।",
    offersBannerSupabase: "आधिकारिक बैंक/नेटवर्क/मर्चेंट पेजों पर सत्यापित असली ऑफ़र — एडमिन द्वारा प्रकाशित Supabase कैटलॉग से लोड किए गए।",
    offersBannerCurated: "यह एक क्यूरेटेड कैटलॉग है, लाइव बैंक फ़ीड नहीं — भुगतान से पहले हमेशा आधिकारिक पेज दोबारा जांचें।",
    expiredHiddenNote: "समाप्त ऑफ़र छिपे हैं।",
    expiredShownNote: "समाप्त ऑफ़र नीचे दिखाए जा रहे हैं — उन्हें फिर छिपाने के लिए समाप्त दिखाएं बंद करें।",
    showExpired: "समाप्त दिखाएं",
    heroHeading: "हर कार्ड का पूरा लाभ लें।",
    heroSub: "छिपे लाभ खोजें, रिवॉर्ड की तुलना करें और हर खरीद पर अधिकतम बचत करें।",
    unlockBenefits: "अपने कार्ड के लाभ अनलॉक करें",
    unlockDesc: "व्यक्तिगत ऑफ़र, रिवॉर्ड और सर्वश्रेष्ठ भुगतान विकल्प खोजने के लिए अपने कार्ड जोड़ें।",
    addMyCard: "मेरा कार्ड जोड़ें", browseOffers: "ऑफ़र देखें",
    savingsTracked: "ट्रैक की गई बचत", availableBenefits: "उपलब्ध लाभ",
    finderNav: "फ़ाइंडर",
    cardInsights: "कार्ड जानकारी", cardComparison: "कार्ड तुलना",
    savingsMilestones: "बचत मील के पत्थर", subscriptionsExpiring: "सदस्यता और समाप्त होने वाला मूल्य",
    loungeBenefits: "लाउंज लाभ", insuranceBenefits: "बीमा लाभ",
    spendControls: "खर्च नियंत्रण", rewardsRedemption: "रिवॉर्ड भुनाना", verifiedOnly: "केवल सत्यापित",
    creditCardsOnly: "क्रेडिट कार्ड", debitCardsOnly: "डेबिट कार्ड",
    clearFilters: "फ़िल्टर हटाएं",
    follow: "फ़ॉलो करें", following: "फ़ॉलो कर रहे हैं", unfollow: "अनफ़ॉलो करें",
    watchlist: "वॉचलिस्ट", newBadge: "नया",
    watchlistSub: "आपके फ़ॉलो किए मर्चेंट, बैंक और श्रेणियों के नए और समाप्त होने वाले ऑफ़र।",
    noFollowsYet: "ऑफ़र से किसी मर्चेंट, बैंक या श्रेणी को फ़ॉलो करें और उनके नए या समाप्त होने वाले ऑफ़र यहाँ दिखेंगे।",
    watchlistQuiet: "कुछ नया नहीं है, और आपके फ़ॉलो किए ऑफ़र अगले 7 दिनों में समाप्त नहीं हो रहे।",
    newForYou: "आपके लिए नया", expiringFollowed: "7 दिनों में समाप्त — फ़ॉलो किए गए",
    weeklyDigest: "साप्ताहिक डाइजेस्ट",
    digestSub: "इस डिवाइस के कैटलॉग से आपके सर्वश्रेष्ठ फ़ॉलो किए ऑफ़र और सबसे जल्द समाप्त होने वाले ऑफ़र।",
    bestFollowed: "सर्वश्रेष्ठ फ़ॉलो किए ऑफ़र",
    inAppOnlyNote: "केवल ऐप में: वॉचलिस्ट अलर्ट ऐप खोलने पर यहाँ दिखते हैं। कोई पुश, ईमेल या SMS नहीं भेजा जाता।",
    followHint: "किसी मर्चेंट, बैंक या श्रेणी को फ़ॉलो करें ताकि उसके नए और समाप्त होने वाले ऑफ़र होम और रिमाइंडर में दिखें।",
  },
};

/* ------------------------------------------------------------ app context */
export interface AppCtx {
  settings: D;
  /** Brand registry with admin overrides applied (Smart Brand Identity). */
  brands: BrandEntry[];
  /** Phase 3 personalisation (normalised from settings, compat defaults). */
  prefs: Personalisation;
  patchPrefs: (patch: Partial<Personalisation>) => void;
  cards: Rec[]; /** Every live card across family profiles (duplicate checks). */ allCards: Rec[];
  offers: Rec[]; wallet: Rec[]; savings: Rec[];
  profiles: Rec[]; wishlist: Rec[]; trash: Rec[]; reminders: ReminderItem[];
  allCatalogue: CatalogueOffer[]; adminOffers: Rec[]; reports: Rec[];
  suggestions: Rec[]; catalogCards: Rec[];
  account: { id: string; email: string; name: string } | null;
  cloud: { configured: boolean; email: string; role: "user" | "admin"; syncing: boolean; pending: number } | null;
  catalogueSource: "supabase" | "bundled";
  /** True until the bundled catalogue chunk (or remote offers) arrives;
   *  counts/empty states must not claim "0 offers" while this is set. */
  catalogueLoading: boolean;
  remoteCatalogCards: CatalogCard[];
  openReport: (offer: CatalogueOffer) => void;
  openLanding: () => void;
  logout: () => void;
  openSuggest: () => void;
  cur: string; hideBal: boolean; t: (k: string) => string;
  save: (kind: string, id: string, data: D) => void;
  remove: (rec: Rec) => void;
  restore: (id: string) => void;
  purge: (id: string) => void;
  patchSettings: (patch: D) => void;
  toast: (msg: string, undoId?: string) => void;
  go: (tab: Tab) => void;
  /** Navigate to any sidebar/quick-tool destination (sets sub-view state). */
  goView: (target: NavTarget) => void;
  walletView: WalletView;
  setWalletView: (v: WalletView) => void;
  /** Preset applied to OffersScreen when arriving via sidebar (nonce = re-apply). */
  offersPreset: { tab: "discover" | "mine"; sourceType?: string; category?: string; query?: string; highlightId?: string; expiryMonth?: string; nonce: number };
  /** View Deal: open Offers filtered to this offer and highlight it. */
  goViewOffer: (offer: { id: string; merchant: string }) => void;
  /** Expiry timeline "+N more": Offers filtered to that expiry month. */
  goOffersExpiryMonth: (month: string) => void;
  /** Sync Offers sub-tab/filters with hash + sidebar without resetting filters. */
  setOffersView: (view: { tab: "discover" | "mine"; sourceType?: string; category?: string }) => void;
  toolsView: ToolsView;
  openForm: (kind: string, rec?: Rec, presetKind2?: string, presetBrand?: string) => void;
  openCheckout: (rec: Rec) => void;
  markOfferUsed: (rec: Rec) => void;
  saveCatalogueOffer: (offer: CatalogueOffer) => void;
  cardName: (id: string) => string;
}
export const copyText = async (text: string, toast: (m: string) => void, label = "Copied") => {
  try {
    await navigator.clipboard.writeText(text);
    keyActionFeedback("copy"); // sound/haptics only if user enabled them
    // Never echo the copied text in the toast: wallet codes/PINs stay masked.
    toast(label);
  } catch { toast("Couldn't copy — your browser blocked clipboard access"); }
};
/** Subtle magnetic pull on desktop (fine pointer, motion allowed). */
export function Magnetic({ children, className }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const enabled = () => typeof window !== "undefined"
    && window.matchMedia("(hover: hover) and (pointer: fine)").matches
    && !prefersReducedMotion();
  return (
    <span ref={ref} className={`magnetic inline-block ${className ?? ""}`}
      onPointerMove={(e) => {
        const el = ref.current;
        if (!el || !enabled()) return;
        const r = el.getBoundingClientRect();
        const dx = (e.clientX - (r.left + r.width / 2)) / r.width;
        const dy = (e.clientY - (r.top + r.height / 2)) / r.height;
        el.dataset.mag = "on";
        el.style.transform = `translate(${dx * 6}px, ${dy * 4}px)`;
      }}
      onPointerLeave={() => {
        const el = ref.current;
        if (!el) return;
        delete el.dataset.mag;
        el.style.transform = "";
      }}>
      {children}
    </span>
  );
}
/** Copy button with animated check confirmation. */
function CopyButton({ text, toast, label, toastLabel, className, children }: {
  text: string; toast: (m: string) => void;
  /** Accessible action name, e.g. "Copy Swiggy code" — never "Code copied". */
  label: string; toastLabel?: string;
  className?: string; children?: ReactNode;
}) {
  const [done, setDone] = useState(false);
  return (
    <button type="button" aria-label={done ? `${label} — copied` : label} aria-live="polite"
      data-copy-state={done ? "copied" : "idle"}
      className={`${className ?? ""} ${done ? "copy-flash" : ""}`}
      onClick={async () => {
        await copyText(text, toast, toastLabel ?? "Copied");
        setDone(true);
        setTimeout(() => setDone(false), 1600);
      }}>
      {done
        ? <span className="inline-flex items-center gap-1.5"><Check size={18} className="copy-done" /><span className="copy-done-label">Copied</span></span>
        : children ?? <Copy size={18} />}
    </button>
  );
}
/** Web Share API with clipboard fallback. Never shares wallet codes. */
const shareOffer = async (
  offer: { merchant: string; title: string; code?: string; validTill?: string | null; expiry?: string | null; sourceUrl?: string },
  toast: (m: string) => void,
) => {
  const text = shareOfferText(offer);
  const nav = navigator as Navigator & { share?: (d: { title: string; text: string; url?: string }) => Promise<void> };
  if (nav.share) {
    try {
      await nav.share({ title: `${offer.merchant} offer`, text, url: offer.sourceUrl });
      toast("Offer shared");
      return;
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") { toast("Share cancelled"); return; }
      /* share failed — fall through to copy */
    }
  }
  await copyText(text, toast, "Offer copied to share");
};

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
    return "Couldn't reach the sign-in service — check your connection and try again. Guest mode still works on this device.";
  if (/provider.*not enabled|unsupported provider|oauth/.test(m))
    return "Google sign-in isn't enabled yet — use email or guest mode for now.";
  if (/check your inbox/.test(m)) return raw;
  return "Couldn't sign in just now. Check your details and try again, or continue as guest.";
}


/** Verification status badge for a catalogue offer (honest labelling). */
export function VerificationBadge({ offer, ctx }: { offer: CatalogueOffer; ctx: AppCtx }) {
  const status: VerificationStatus = offerVerificationStatus(offer);
  const s = String(status).toLowerCase();
  if (s.includes("verif") && !s.includes("un") && !s.includes("review") && !s.includes("pending")) {
    return <span className={`${chipCls} bg-[var(--good)]/10 text-[var(--good)] ring-1 ring-inset ring-[var(--good)]/30`}><BadgeCheck size={14} /> {ctx.t("verified")} · {fmtDate(offer.lastVerified)}</span>;
  }
  if (s.includes("expir")) {
    return <span className={`${chipCls} bg-red-500/15 text-[var(--bad)]`}>Expired</span>;
  }
  if (s.includes("review") || s.includes("pending")) {
    return <span className={`${chipCls} bg-amber-500/15 text-[var(--warn)]`}>Under review</span>;
  }
  if (s.includes("source")) {
    return <span className={`${chipCls} bg-amber-500/15 text-[var(--warn)]`}>Source changed — re-check</span>;
  }
  return <span className={`${chipCls} bg-amber-500/15 text-[var(--warn)]`}>{ctx.t("notVerified")}</span>;
}

/**
 * "Add my starter cards" — explicit, confirmed, never auto-injected.
 * Adds STARTER_CARDS the user doesn't already have, with last4 blank
 * (prompting edit) and benefits labelled Not Verified.
 */
export function StarterCardsButton({ ctx, className }: { ctx: AppCtx; className?: string }) {
  const [open, setOpen] = useState(false);
  const missing = STARTER_CARDS.filter((s) =>
    !findDuplicateCard(ctx.allCards, { bank: s.bank, name: s.name, type: s.type, last4: "" }));
  return (
    <>
      <button type="button" className={className ?? btnGhost} onClick={() => setOpen(true)}>
        <Sparkles size={16} /> {ctx.t("starterCards")}
      </button>
      {open && (
        <Sheet title={ctx.t("starterCards")} onClose={() => setOpen(false)}>
          {missing.length === 0 ? (
            <p className="text-sm text-[var(--dim)]">All sample / popular cards are already in your wallet — nothing to add.</p>
          ) : (
            <>
              <p className="text-sm text-[var(--dim)]">
                This is a sample / popular set — only add it if these are actually your cards.
                They will be added with no last-4 digits — edit each one to add its last 4
                and expiry. Their benefits are <strong className="text-[var(--text)]">Not Verified</strong> until
                matched against the verified catalogue; nothing is assumed.
              </p>
              <ul className="mt-3 space-y-2">
                {missing.map((s) => (
                  <li key={`${s.bank}-${s.name}`} className="flex items-center gap-3 rounded-2xl bg-[var(--surface2)] px-4 py-3">
                    <CreditCard size={18} className="shrink-0 text-[var(--accent)]" />
                    <span className="min-w-0 flex-1 text-sm font-medium text-[var(--text)]">{s.bank} {s.name}</span>
                    <span className="text-xs text-[var(--dim)]">{s.type} · {s.network}</span>
                  </li>
                ))}
              </ul>
              <div className="mt-4 flex flex-wrap gap-2">
                <button type="button" className={btnPrimary} onClick={() => {
                  for (const s of missing) {
                    ctx.save("card", uid("card"), {
                      bank: s.bank, name: s.name, type: s.type, network: s.network,
                      last4: "", expiry: "", points: 0, rewardPoints: 0, rewardRate: 0,
                      annualFee: 0, baseRewardPercent: 0, benefits: [],
                      starter: true, benefitsVerified: false, archived: false, inactive: false,
                      profileId: ctx.settings.activeProfileId, shared: false,
                    });
                  }
                  setOpen(false);
                  ctx.toast(`${plural(missing.length, "sample/popular card", "sample/popular cards")} added — edit each to add its last 4 digits`);
                  ctx.go("cards");
                }}><Plus size={16} /> Add {missing.length} card{missing.length === 1 ? "" : "s"}</button>
                <button type="button" className={btnGhost} onClick={() => setOpen(false)}>Cancel</button>
              </div>
            </>
          )}
        </Sheet>
      )}
    </>
  );
}

/** Cards in the user's saved order (settings.cardOrder), new cards last. */
export function orderedCards(cards: Rec[], ctx: AppCtx): Rec[] {
  const order: string[] = ctx.settings.cardOrder ?? [];
  const rank = (id: string) => {
    const i = order.indexOf(id);
    return i === -1 ? order.length + 1 : i;
  };
  return [...cards].sort((a, b) => rank(a.id) - rank(b.id));
}
export const photoAccountKey = (ctx: AppCtx) =>
  ctx.account?.id ?? ctx.settings.user?.email ?? "local";

/** Private card photo (IndexedDB, number-blurred at storage, never synced). */
export function useCardPhoto(ctx: AppCtx, cardId: string): string | null {
  const [photo, setPhoto] = useState<string | null>(null);
  const accountKey = photoAccountKey(ctx);
  useEffect(() => {
    let alive = true;
    loadCardPhoto(accountKey, cardId).then((v) => { if (alive) setPhoto(v); }).catch(() => undefined);
    return () => { alive = false; };
  }, [accountKey, cardId]);
  return photo;
}

export function CardTile({ rec, ctx, onClick, flippable = false, onOffers, size = "md" }: {
  rec: Rec; ctx: AppCtx; onClick?: () => void;
  flippable?: boolean; onOffers?: () => void; size?: "sm" | "md" | "lg";
}) {
  const d = rec.data;
  const [flipped, setFlipped] = useState(false);
  const photo = useCardPhoto(ctx, rec.id);
  const design = designForUserCard(d);
  const matched = matchedOffersForCard(ctx.allCatalogue, d);
  const hide = !!ctx.settings.hideCardDetails;
  const visualProps = {
    design, bank: String(d.bank ?? ""), name: String(d.name ?? ""),
    network: String(d.network ?? "Visa"), type: String(d.type ?? "Credit"),
    last4: String(d.last4 ?? ""), expiry: String(d.expiry ?? ""),
    nickname: String(d.nickname ?? ""), size, hideDetails: hide,
    photoUrl: photo,
  };
  const archivedOverlay = d.archived ? (
    <span className="absolute inset-0 z-10 flex items-center justify-center rounded-2xl bg-black/55 font-bold text-white">Archived</span>
  ) : d.inactive ? (
    <span className="absolute right-3 top-3 z-10 rounded-full bg-black/65 px-3 py-1 text-xs font-bold text-white ring-1 ring-inset ring-[rgba(255,107,94,.6)]">{ctx.t("inactive")}</span>
  ) : null;
  if (flippable) {
    const benefits: D[] = Array.isArray(d.benefits) ? d.benefits : [];
    return (
      <div className={`relative mx-auto w-full max-w-[420px] ${d.inactive ? "opacity-60 saturate-50" : ""}`}>
        <FlippableCardVisual
          {...visualProps}
          flipped={flipped}
          onFlip={() => setFlipped(!flipped)}
          flipLabel={`${ctx.t("flipCard")} · ${d.bank} ${d.name}`}
          back={(
            <div className="flex min-h-0 flex-1 flex-col" onClick={(e) => e.stopPropagation()}>
              <p className="eyebrow" style={{ color: design.accentColor }}>{d.bank} · {d.type}</p>
              <p className="font-display mt-1 text-lg font-semibold leading-tight">{d.name}</p>
              <p className="mt-2 text-sm opacity-85">
                {d.tier ? `${d.tier} · ` : ""}{d.rewardType || "Rewards"}
                {Number(d.baseRewardPercent) > 0 ? ` · ${d.baseRewardPercent}% everyday` : ""}
                {Number(d.points) > 0 ? ` · ${Number(d.points).toLocaleString("en-IN")} points` : ""}
              </p>
              {benefits.length > 0 && (
                <ul className="mt-2 space-y-1 text-sm opacity-85">
                  {benefits.slice(0, 3).map((b, i) => (
                    <li key={i}>{b.label}: {Math.max(0, (b.total ?? 0) - (b.used ?? 0))} of {b.total} left</li>
                  ))}
                </ul>
              )}
              <p className="mt-2 text-sm opacity-85">
                {matched.length} verified offer{matched.length === 1 ? "" : "s"} match this card, bank or network.
              </p>
              <div className="mt-auto flex flex-wrap gap-2 pt-3">
                <button type="button" className={btnPrimary}
                  onClick={() => (onOffers ?? onClick)?.()}>
                  {ctx.t("offersForThisCard")}
                </button>
                {onClick && (
                  <button type="button" className={btnGhost} onClick={onClick}>Details</button>
                )}
              </div>
            </div>
          )}
        />
        {archivedOverlay}
      </div>
    );
  }
  return (
    <button type="button" onClick={onClick}
      aria-label={`${d.bank} ${d.name} ${String(d.type ?? "credit").toLowerCase()} card ending ${hide ? "hidden" : d.last4}`}
      className={`anim-card-in relative block w-full text-left ${d.inactive ? "opacity-60 saturate-50" : ""}`}>
      <CardVisual {...visualProps} style={{ width: "100%" }} />
      {archivedOverlay}
    </button>
  );
}

/** Custom-card design picker: bank colour, gradient, texture, layout. */
export function DesignPicker({ design, onChange }: {
  design: CardDesignConfig;
  onChange: (d: CardDesignConfig) => void;
}) {
  const set = (patch: Partial<CardDesignConfig>) => onChange({ ...design, ...patch, source: "custom" });
  const colour = (label: string, key: "primaryColor" | "secondaryColor") => (
    <label className="flex items-center gap-2 text-sm text-[var(--text)]">
      <input type="color" aria-label={label} value={design[key]}
        onChange={(e) => set({ [key]: e.target.value } as Partial<CardDesignConfig>)}
        className="h-10 w-12 cursor-pointer rounded-xl border border-[var(--border)] bg-transparent" />
      {label}
    </label>
  );
  return (
    <div className="space-y-3">
      <span className={labelCls}>Card design</span>
      <div className="flex flex-wrap gap-4">
        {colour("Main colour", "primaryColor")}
        {colour("Gradient colour", "secondaryColor")}
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Gradient direction">
          <select aria-label="Gradient direction" className={inputCls} value={design.gradientDirection}
            onChange={(e) => set({ gradientDirection: Number(e.target.value) })}>
            <option value={90}>Left to right</option>
            <option value={135}>Diagonal</option>
            <option value={180}>Top to bottom</option>
            <option value={45}>Diagonal up</option>
          </select>
        </Field>
        <Field label="Finish">
          <select aria-label="Card finish" className={inputCls} value={design.texture}
            onChange={(e) => set({ texture: e.target.value as CardTexture })}>
            <option value="gradient">Gradient</option>
            <option value="metallic">Metallic</option>
            <option value="matte">Matte</option>
            <option value="solid">Solid</option>
            <option value="pattern">Pattern</option>
          </select>
        </Field>
        <Field label="Layout">
          <select aria-label="Card layout" className={inputCls} value={design.layout}
            onChange={(e) => set({ layout: e.target.value as CardLayout })}>
            <option value="horizontal">Horizontal</option>
            <option value="vertical">Vertical</option>
          </select>
        </Field>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------- offer cards */
/** Lengthy terms: collapsed preview + smooth Show More/Less expansion.
 *  Complete original terms always remain accessible when expanded. */
export function ExpandableTerms({ ctx, text, extra }: { ctx: AppCtx; text: string; extra?: ReactNode }) {
  const [open, setOpen] = useState(false);
  const long = text.length > 160;
  return (
    <div className="mt-2">
      <p className={`text-xs leading-relaxed text-[var(--dim)] ${open ? "" : "line-clamp-2"}`}>{text}</p>
      <div className={`expandable ${open ? "expandable--open" : ""}`} aria-hidden={!open}>
        <div className="expandable__inner">
          {extra && <div className="pt-1.5 text-xs leading-relaxed text-[var(--dim)]">{extra}</div>}
        </div>
      </div>
      {(long || extra) && (
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}
          className="mt-1 flex min-h-11 items-center gap-1 text-[13px] font-bold text-[var(--accent)]">
          {open ? ctx.t("showLess") : ctx.t("showMore")}
          <ChevronDown size={16} className={open ? "rotate-180 transition-transform" : "transition-transform"} />
        </button>
      )}
    </div>
  );
}

export function offerValue(d: D): string {
  const v = Number(d.discountValue) || 0;
  const cap = Number(d.maxBenefit) > 0 ? Number(d.maxBenefit) : null;
  const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;
  switch (d.discountType) {
    // Percent headline names its cap; flat headline is shown at its cap
    // when lower ("₹5,000 off" capped at ₹500 reads "Up to ₹500 off").
    case "percent": return `${d.upTo ? "Up to " : ""}${v}% off${cap != null ? ` up to ${inr(cap)}` : ""}`;
    case "cashbackPercent": return `${d.upTo ? "Up to " : ""}${v}% cashback${cap != null ? ` up to ${inr(cap)}` : ""}`;
    case "cashbackFlat": {
      const shown = cap != null ? Math.min(v, cap) : v;
      return `${d.upTo || (cap != null && cap < v) ? "Up to " : ""}${inr(shown)} cashback`;
    }
    case "waiverPercent": return `${v}% waiver${cap != null ? ` up to ${inr(cap)}` : ""}`;
    case "bogo": return "Buy 1 Get 1";
    case "cashback": return v <= 20
      ? `${v}% cashback${cap != null ? ` up to ${inr(cap)}` : ""}`
      : `${cap != null && cap < v ? "Up to " : ""}${inr(cap != null ? Math.min(v, cap) : v)} cashback`;
    default: {
      const shown = cap != null ? Math.min(v, cap) : v;
      return `${d.upTo || (cap != null && cap < v) ? "Up to " : ""}${inr(shown)} off`;
    }
  }
}

/* Premium ticket/coupon offer cards: merchant brand band, discount hero,
   perforation, tear-off code stub. Presentation only — data/actions below
   are the existing offer logic, unchanged. */
export function ticketBrandStyle(merchant: string, brands?: BrandEntry[]): CSSProperties {
  const b = matchBrand(merchant, { kind: "merchant", brands });
  return {
    ["--ticket-brand" as string]: b?.brandColour ?? "#111111",
    ["--ticket-brand-2" as string]: b?.secondaryColour ?? "#111111",
  } as CSSProperties;
}
export function TicketPerforation() {
  return <div aria-hidden className="ticket-perforation"><span className="ticket-notch ticket-notch--left" /><span className="ticket-dashes" /><span className="ticket-notch ticket-notch--right" /></div>;
}
export function TicketMeta({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="ticket-meta">
      <span className="ticket-meta-label">{label}</span>
      <span className="ticket-meta-value">{value}</span>
    </div>
  );
}

export function OfferCard({ rec, ctx, selectable, selected, onSelect, index = 0 }: {
  rec: Rec; ctx: AppCtx; selectable?: boolean; selected?: boolean; onSelect?: () => void; index?: number;
}) {
  const d = rec.data;
  const badge = expiryBadge(d.expiry || null);
  const used = d.status === "used";
  const expired = d.status === "expired" || (!!d.expiry && daysLeft(d.expiry) < 0);
  const notStarted = d.startDate && daysLeft(d.startDate) > 0;
  const linkedCards = ((d.cardIds ?? []) as string[])
    .map((id) => ctx.cards.find((x) => x.id === id)).filter(Boolean);
  return (
    <article style={{ ...stagger(index), ...ticketBrandStyle(String(d.merchant), ctx.brands) }}
      className={`offer-ticket anim-stagger hover-lift ${used || expired ? "offer-ticket--expired" : ""}`}>
      <div className="ticket-band">
        {selectable && (
          <input type="checkbox" aria-label={`Select ${d.merchant} offer`} checked={!!selected} onChange={onSelect} className="h-5 w-5 shrink-0 accent-[var(--accent)]" />
        )}
        <BrandSticker name={String(d.merchant)} kind="merchant" brands={ctx.brands} size="lg" />
        <div className="min-w-0 flex-1">
          <h3 className="ticket-merchant sr-only">{d.merchant}</h3>
          <p className="ticket-band-sub">{d.category}{d.bank ? ` · ${d.bank}` : ""}</p>
        </div>
        <span className={`ticket-countdown ${badge.cls}`}>{used ? "Used" : notStarted ? `Starts ${fmtDate(d.startDate)}` : badge.label}</span>
        <button type="button" aria-label={d.favorite ? `Unpin ${d.merchant}` : `Pin ${d.merchant}`}
          onClick={() => ctx.save("offer", rec.id, { ...d, favorite: !d.favorite })}
          className={`ticket-pin ${d.favorite ? "text-[var(--warn)]" : ""}`}>
          <Pin size={18} fill={d.favorite ? "currentColor" : "none"} />
        </button>
      </div>
      <div className="ticket-body">
        <div className="ticket-hero">
          <p className="ticket-discount">{offerValue(d)}</p>
          <p className="ticket-title">{d.title}</p>
          {d.source === "Verified catalogue" && !expired && (
            <span className="ticket-stamp" aria-label={`${ctx.t("verified")} ${fmtDate(d.lastVerified)}`}><BadgeCheck size={14} /> {ctx.t("verified")}</span>
          )}
        </div>
        <div className="ticket-identity">
          {d.bank && <BankLogo name={String(d.bank)} brands={ctx.brands} size="sm" />}
          {d.emiOnly && <span className={`${chipCls} bg-amber-500/15 text-[var(--warn)]`}>EMI only</span>}
          {d.snoozedUntil && daysLeft(d.snoozedUntil) > 0 && <span className={`${chipCls} bg-[var(--surface2)] text-[var(--dim)]`}>Snoozed</span>}
          {linkedCards.length > 0 && (
            <span className="ticket-matched">
              <CardVisual design={designForUserCard(linkedCards[0]!.data)} bank={linkedCards[0]!.data.bank}
                name={linkedCards[0]!.data.name} network={linkedCards[0]!.data.network} type={linkedCards[0]!.data.type}
                last4={linkedCards[0]!.data.last4} hideDetails={!!ctx.settings.hideCardDetails}
                size="sm" tilt={false} style={{ width: 72 }} />
              <span className="ticket-matched-label">{(d.cardIds ?? []).map((id: string) => ctx.cardName(id)).join(" · ")}</span>
            </span>
          )}
        </div>
        <div className="ticket-grid">
          <TicketMeta label="Eligible" value={(d.cardIds ?? []).map((id: string) => ctx.cardName(id)).join(" · ") || d.bank || "Any card"} />
          <TicketMeta label="Min spend" value={d.minSpend > 0 ? money(d.minSpend, ctx.cur) : "Not stated"} />
          <TicketMeta label="Max discount" value={d.maxBenefit > 0 ? money(d.maxBenefit, ctx.cur) : "Not stated"} />
          <TicketMeta label="Channel" value={d.channel ? String(d.channel) : "Not stated"} />
        </div>
        {(d.notes || d.exclusions) && (
          <ExpandableTerms ctx={ctx} text={String(d.notes || d.exclusions || "")}
            extra={<>
              {d.exclusions && d.notes ? <p>Exclusions: {d.exclusions}</p> : null}
              <p>Last verified: {d.lastVerified ? fmtDate(d.lastVerified) : "Not verified"}</p>
            </>} />
        )}
        {(d.tags ?? []).length > 0 && <p className="mt-1 text-xs text-[var(--accent)]">{(d.tags as string[]).map((x) => `#${x}`).join(" ")}</p>}
      </div>
      <TicketPerforation />
      <div className="ticket-stub">
        {d.code ? (
          <CopyButton text={d.code} toast={ctx.toast} label={`Copy ${d.merchant} code`} toastLabel="Code copied"
            className="ticket-code">
            <span className="ticket-code-label">Promo code</span>
            <span className="ticket-code-value">{d.code} <Copy size={14} /></span>
          </CopyButton>
        ) : (
          <span className="ticket-code ticket-code--none">
            <span className="ticket-code-label">Promo code</span>
            <span className="ticket-code-value">No code needed</span>
          </span>
        )}
        <div className="ticket-actions">
          {!used && !expired && !notStarted && (
            <button type="button" className={btnGhost} onClick={() => ctx.markOfferUsed(rec)}><Check size={16} /> Log use</button>
          )}
          {d.sourceUrl && (
            <a href={d.sourceUrl} target="_blank" rel="noreferrer" className={btnGhost}>
              <ExternalLink size={16} /> Official terms
            </a>
          )}
          <button type="button" className={btnGhost} aria-label={`Share ${d.merchant} offer`}
            onClick={() => void shareOffer({ merchant: d.merchant, title: d.title, code: d.code, expiry: d.expiry, sourceUrl: d.sourceUrl }, ctx.toast)}>
            <Share2 size={16} /> Share
          </button>
          <button type="button" className={btnGhost} aria-label={`Edit ${d.merchant} offer`} onClick={() => ctx.openForm("offer", rec)}><Pencil size={16} /></button>
          <button type="button" className={btnGhost} aria-label={`Snooze reminders for ${d.merchant}`}
            onClick={() => { ctx.save("offer", rec.id, { ...d, snoozedUntil: new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10) }); ctx.toast("Reminders snoozed for 3 days"); }}>
            <AlarmClock size={16} />
          </button>
          <button type="button" className={btnGhost} aria-label={`Stop reminders for ${d.merchant}`}
            onClick={() => { ctx.save("offer", rec.id, { ...d, remindOff: true }); ctx.toast("Won't remind again for this offer"); }}>
            <BellOff size={16} />
          </button>
          <button type="button" className={btnGhost} aria-label={`Delete ${d.merchant} offer`} onClick={() => ctx.remove(rec)}><Trash2 size={16} /></button>
        </div>
      </div>
      <div className="ticket-foot">
        {d.source === "Verified catalogue"
          ? <span className={`${chipCls} bg-[var(--good)]/10 text-[var(--good)] ring-1 ring-inset ring-[var(--good)]/30`}><BadgeCheck size={14} /> {ctx.t("verified")} {fmtDate(d.lastVerified)}</span>
          : <span className={`${chipCls} bg-amber-500/15 text-[var(--warn)]`}>{ctx.t("notVerified")} · added by you</span>}
        {d.sourceUrl && <span>Official source linked above</span>}
      </div>
    </article>
  );
}

export function CatalogueCard({ offer, ctx, index = 0 }: { offer: CatalogueOffer; ctx: AppCtx; index?: number }) {
  const badge = expiryBadge(offer.validTill);
  const live = isCatalogueLive(offer);
  const matching = ctx.cards.filter((c) => cardIsOwned(c) && catalogueMatchesCard(offer, c.data));
  const alreadySaved = ctx.offers.some((o) => o.data.catalogueId === offer.id && o.data.status !== "used");
  const channel = offer.channel === "offline" || offer.offlineOnly ? "Offline" : offer.channel === "online" || offer.onlineOnly ? "Online" : "Online / offline";
  return (
    <article id={`offer-${offer.id}`} data-offer-id={offer.id}
      style={{ ...stagger(index), ...ticketBrandStyle(offer.merchant, ctx.brands) }}
      className={`offer-ticket anim-stagger hover-lift ${live ? "" : "offer-ticket--expired"} ${ctx.offersPreset.highlightId === offer.id ? "offer-ticket--highlight" : ""}`}>
      <div className="ticket-band">
        <BrandSticker name={offer.merchant} kind="merchant" brands={ctx.brands} size="lg" />
        <div className="min-w-0 flex-1">
          <h3 className="ticket-merchant sr-only">{offer.merchant}</h3>
          <p className="ticket-band-sub">{offer.category} · {offer.issuer}</p>
        </div>
        <span className={`ticket-countdown ${badge.cls}`}>{live ? badge.label : "Expired"}</span>
      </div>
      <div className="ticket-body">
        <div className="ticket-hero">
          <p className="ticket-discount">{offerValue(offer as unknown as D)}</p>
          <p className="ticket-title">{offer.title}</p>
          {offer.verified && live && <span className="ticket-stamp" aria-label={`${ctx.t("verified")} ${fmtDate(offer.lastVerified)}`}><BadgeCheck size={14} /> {ctx.t("verified")}</span>}
        </div>
        <div className="ticket-identity">
          {matchBrand(offer.issuer, { kind: "network", brands: ctx.brands })
            ? <NetworkLogo name={offer.issuer} brands={ctx.brands} size="sm" />
            : <BankLogo name={offer.issuer} brands={ctx.brands} size="sm" />}
          {offer.emiOnly && <span className={`${chipCls} bg-amber-500/15 text-[var(--warn)]`}>EMI only</span>}
          {matching.length > 0 && (
            <span className="ticket-matched">
              <CardVisual design={designForUserCard(matching[0]!.data)} bank={matching[0]!.data.bank}
                name={matching[0]!.data.name} network={matching[0]!.data.network} type={matching[0]!.data.type}
                last4={matching[0]!.data.last4} hideDetails={!!ctx.settings.hideCardDetails}
                size="sm" tilt={false} style={{ width: 72 }} />
              <span className="ticket-matched-label">Matches your {matching.map((c) => `${c.data.bank} ${c.data.name}`).join(", ")}</span>
            </span>
          )}
        </div>
        <div className="ticket-grid">
          <TicketMeta label="Eligible" value={offer.eligibleCards} />
          <TicketMeta label="Min spend" value={offer.minSpend != null ? money(offer.minSpend, ctx.cur) : "Not stated"} />
          <TicketMeta label="Max discount" value={offer.maxBenefit != null ? money(offer.maxBenefit, ctx.cur) : "Not stated"} />
          <TicketMeta label="Channel" value={`${channel} · ${offer.scope === "card" ? "Specific card" : offer.scope === "network" ? "Network-wide" : "Bank-wide"}`} />
        </div>
        <ExpandableTerms ctx={ctx} text={offer.terms}
          extra={<>
            {offer.validFrom && <p>Valid from {fmtDate(offer.validFrom)}{offer.validTill ? ` till ${fmtDate(offer.validTill)}` : ""}.</p>}
            {!offer.validTill && <p>No end date stated on source.</p>}
            {offer.timing && <p>Channel / timing: {offer.timing}</p>}
            <p>Last verified: {offer.lastVerified ? fmtDate(offer.lastVerified) : "Not stated"} · Source:{" "}
              {offer.sourceUrl
                ? <a href={offer.sourceUrl} target="_blank" rel="noreferrer" className="font-semibold text-[var(--accent)]">Official page</a>
                : "Not stated"}</p>
          </>} />
      </div>
      <TicketPerforation />
      <div className="ticket-stub">
        {offer.code ? (
          <CopyButton text={offer.code} toast={ctx.toast} label={`Copy ${offer.merchant} code`} toastLabel="Code copied"
            className="ticket-code">
            <span className="ticket-code-label">Promo code</span>
            <span className="ticket-code-value">{offer.code} <Copy size={14} /></span>
          </CopyButton>
        ) : (
          <span className="ticket-code ticket-code--none">
            <span className="ticket-code-label">Promo code</span>
            <span className="ticket-code-value">No code needed</span>
          </span>
        )}
        <div className="ticket-actions">
          <a href={offer.sourceUrl} target="_blank" rel="noreferrer" className={btnGhost}>
            <ExternalLink size={16} /> {ctx.t("officialPage")}
          </a>
          <button type="button" className={btnGhost} aria-label={`Share ${offer.merchant} offer`}
            onClick={() => void shareOffer(offer, ctx.toast)}><Share2 size={16} /> Share</button>
          <button type="button" className={btnGhost}
            aria-pressed={isFollowing(ctx.prefs.follows, "merchant", offer.merchant)}
            aria-label={`${isFollowing(ctx.prefs.follows, "merchant", offer.merchant) ? ctx.t("unfollow") : ctx.t("follow")} ${offer.merchant}`}
            onClick={() => ctx.patchPrefs({ follows: toggleFollow(ctx.prefs.follows, "merchant", offer.merchant, todayISO()) })}>
            <Eye size={16} /> {isFollowing(ctx.prefs.follows, "merchant", offer.merchant) ? ctx.t("following") : ctx.t("follow")}
          </button>
          <button type="button" className={btnGhost} onClick={() => ctx.openReport(offer)}>{ctx.t("reportWrong")}</button>
          {live && (
            <button type="button" className={alreadySaved ? btnGhost : btnPrimary}
              aria-pressed={alreadySaved}
              aria-label={alreadySaved ? `Remove ${offer.merchant} offer from my offers` : `Save ${offer.merchant} offer to my offers`}
              onClick={() => ctx.saveCatalogueOffer(offer)}>
              {alreadySaved ? <><Check size={16} /> {ctx.t("saved")} · Unsave</> : <><Plus size={16} /> {ctx.t("saveToMyOffers")}</>}
            </button>
          )}
        </div>
      </div>
      <div className="ticket-foot">
        <VerificationBadge offer={offer} ctx={ctx} />
        <span>{offer.verified ? `Last verified on ${fmtDate(offer.lastVerified)}.` : "Not yet verified — treat with caution."} Offers can change — re-check the official page before paying.</span>
      </div>
    </article>
  );
}

/* ------------------------------------------------------------ wallet item */
export function WalletCard({ rec, ctx, index = 0 }: { rec: Rec; ctx: AppCtx; index?: number }) {
  const d = rec.data;
  const [revealed, setRevealed] = useState(false);
  const [editingBalance, setEditingBalance] = useState(false);
  const [balance, setBalance] = useState(String(d.balance ?? 0));
  const [showHistory, setShowHistory] = useState(false);
  useEffect(() => {
    if (!revealed) return;
    const t = setTimeout(() => setRevealed(false), 15000);
    return () => clearTimeout(t);
  }, [revealed]);
  const badge = expiryBadge(d.expiry || null);
  const history = ctx.savings.filter((s) => s.data.walletId === rec.id);
  const expired = d.status === "expired" || (!!d.expiry && daysLeft(d.expiry) < 0);
  const done = expired || d.status === "used";
  const statusLabel = d.status === "used" ? "Used" : expired ? "Expired" : d.status === "partial" ? "Partially used" : "Active";
  const usageHistory: D[] = Array.isArray(d.usageHistory) ? d.usageHistory : [];
  const [partialAmt, setPartialAmt] = useState("");
  const [showPartial, setShowPartial] = useState(false);
  const [partialError, setPartialError] = useState("");
  const logUse = (amt: number, note: string) => {
    const saving = walletUseSaving(d, amt);
    if (saving > 0) ctx.save("saving", uid("saving"), {
      amount: saving, merchant: d.brand, category: d.category, cardId: "", offerId: "",
      walletId: rec.id, date: todayISO(), note,
    });
    return saving;
  };
  const usePartial = () => {
    if (!(Number(partialAmt) > 0)) {
      setPartialError("Enter an amount above ₹0 — negative amounts aren't accepted.");
      ctx.toast("Enter an amount above ₹0 — negative amounts aren't accepted."); return;
    }
    if (Number(partialAmt) > Number(d.balance ?? 0)) {
      const msg = `Can't use ${money(Number(partialAmt), ctx.cur, ctx.hideBal)} — that's more than your ${money(Number(d.balance ?? 0), ctx.cur, ctx.hideBal)} balance. Nothing was deducted.`;
      setPartialError(msg); ctx.toast(msg); return;
    }
    setPartialError("");
    const amt = Number(partialAmt);
    const nb = Number(d.balance ?? 0) - amt;
    ctx.save("wallet", rec.id, {
      ...d, balance: nb, status: nb === 0 ? "used" : "partial",
      usageHistory: [...usageHistory, { date: todayISO(), amount: amt, note: "Partial use" }],
    });
    const saving = logUse(amt, d.kind2 === "gift" ? "Gift card partial spend (purchase discount realised)" : d.kind2 === "voucher" ? "Voucher partial use" : "Coupon partial use");
    setPartialAmt(""); setShowPartial(false);
    ctx.toast(`${money(amt, ctx.cur, ctx.hideBal)} used · ${money(nb, ctx.cur, ctx.hideBal)} left${saving > 0 ? ` · ${money(saving, ctx.cur, ctx.hideBal)} saved` : ""}`);
  };
  const markUsed = () => {
    const remaining = Number(d.balance ?? 0);
    ctx.save("wallet", rec.id, {
      ...d, balance: 0, status: "used",
      usageHistory: remaining > 0 ? [...usageHistory, { date: todayISO(), amount: remaining, note: "Marked used" }] : usageHistory,
    });
    const saving = remaining > 0
      ? logUse(remaining, d.kind2 === "gift" ? "Gift card spent (purchase discount realised)" : d.kind2 === "voucher" ? "Voucher used" : "Coupon used")
      : 0;
    ctx.toast(`${d.brand} marked as used${saving > 0 ? ` · ${money(saving, ctx.cur, ctx.hideBal)} saved` : remaining > 0 && d.kind2 !== "coupon" ? " · balance spent is your own money, not counted as savings" : ""}`);
  };
  return (
    <article style={stagger(index)} className="ref-panel m-panel anim-stagger p-4">
      <div className="flex gap-3">
        <BrandSticker name={String(d.brand)} kind="merchant" brands={ctx.brands} size="lg" />
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <h3 className="sr-only">{d.brand}</h3>
            <span className={`${chipCls} ${badge.cls}`}>{statusLabel} · {badge.label}</span>
          </div>
          <p className="text-sm text-[var(--dim)]">{d.kind2 === "gift" ? "Gift card" : d.kind2 === "voucher" ? "Voucher" : "Coupon"} · {d.category}{d.expiry ? ` · Till ${fmtDate(d.expiry)}` : " · No expiry"}</p>
          <p className="font-display mt-1 text-2xl font-semibold tabular-nums text-[var(--text)]">
            <CountUp value={Number(d.balance ?? 0)} format={(n) => money(n, ctx.cur, ctx.hideBal)} />
            <span className="ml-2 text-sm font-medium text-[var(--dim)]">of {money(Number(d.initialBalance ?? d.balance ?? 0), ctx.cur, ctx.hideBal)}</span>
          </p>
          <div className="mt-2"><Progress value={Number(d.balance ?? 0)} max={Number(d.initialBalance ?? d.balance ?? 1)} color="var(--good)" /></div>
          {d.notes && <p className="mt-1 text-xs italic text-[var(--dim)]">{d.notes}</p>}
        </div>
      </div>
      <div className="mt-3 flex items-center gap-2 rounded-xl bg-[var(--surface2)] px-3 py-2">
        <span className="min-w-0 flex-1 break-all font-mono text-sm font-bold text-[var(--text)]">
          {revealed ? d.code : maskCode(String(d.code ?? ""))}
          {d.pin ? <span className="ml-2 text-[var(--dim)]">PIN {revealed ? d.pin : maskCode(String(d.pin))}</span> : null}
        </span>
        <button type="button" aria-label={revealed ? `Hide ${d.brand} code` : `Reveal ${d.brand} code`} onClick={() => setRevealed(!revealed)} className="p-1.5 text-[var(--dim)]">
          {revealed ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
        <CopyButton text={d.code} toast={ctx.toast} label={`Copy ${d.brand} code`} toastLabel="Code copied" className="flex min-h-11 min-w-11 items-center justify-center p-1.5 text-[var(--dim)]"><Copy size={18} /></CopyButton>
      </div>
      {revealed && <p className="mt-1 text-[11px] text-[var(--dim)]">Code hides again in 15 seconds.</p>}
      <p className="mt-1 flex items-center gap-1 text-[11px] text-[var(--dim)]"><Lock size={14} />
        {d.codeCiphertext ? "Code syncs encrypted (AES-GCM) — never plaintext." : "Code stays on this device only until encrypted sync is available."}
        {d.pin ? " PIN stays on this device only — never synced." : ""}</p>
      {(d.purchasePrice > 0 || d.purchasePlatform || d.purchaseDate) && (
        <p className="mt-1 text-xs text-[var(--dim)]">
          {d.purchasePrice > 0 && <>Bought for {money(Number(d.purchasePrice), ctx.cur, ctx.hideBal)}{Number(d.initialBalance) > Number(d.purchasePrice) ? ` (${(((Number(d.initialBalance) - Number(d.purchasePrice)) / Number(d.initialBalance)) * 100).toFixed(1)}% discount)` : ""}</>}
          {d.purchasePlatform ? ` · ${d.purchasePlatform}` : ""}
          {d.purchaseDate ? ` · ${fmtDate(d.purchaseDate)}` : ""}
        </p>
      )}
      {editingBalance && (
        <form className="mt-3 flex items-end gap-2" onSubmit={(e) => {
          e.preventDefault();
          if (balance.trim() === "" || !(Number(balance) >= 0)) {
            ctx.toast("Balance can't be negative — enter ₹0 or more."); return;
          }
          const nb = Number(balance);
          const spent = Number(d.balance ?? 0) - nb;
          ctx.save("wallet", rec.id, { ...d, balance: nb, status: expired ? "expired" : nb === 0 ? "used" : nb < Number(d.initialBalance ?? nb) ? "partial" : "active",
            usageHistory: spent > 0 ? [...usageHistory, { date: todayISO(), amount: spent, note: "Balance update" }] : usageHistory });
          if (spent > 0 && !expired) logUse(spent, d.kind2 === "coupon" ? "Coupon used" : "Gift card spend (purchase discount realised)");
          setEditingBalance(false); ctx.toast("Balance updated");
        }}>
          <Field label="New balance"><input aria-label="New balance" type="number" min={0} className={inputCls} value={balance} onChange={(e) => setBalance(e.target.value)} /></Field>
          <button type="submit" className={btnPrimary}>Save</button>
        </form>
      )}
      {expired && <p role="status" className="mt-2 text-sm font-medium text-[var(--bad)]">Expired — the {money(Number(d.balance ?? 0), ctx.cur, ctx.hideBal)} balance is no longer spendable. It stays here and in Used / Expired for your records.</p>}
      <div className="mt-3 flex flex-wrap gap-2">
        {!done && <button type="button" className={btnPrimary} onClick={() => ctx.openCheckout(rec)}><ScanBarcode size={16} /> Show at checkout</button>}
        {!done && <button type="button" className={btnGhost} onClick={() => { setBalance(String(d.balance ?? 0)); setEditingBalance(!editingBalance); }}>Update balance</button>}
        {d.status !== "used" && !expired && Number(d.balance ?? 0) > 0 && (
          <button type="button" className={btnGhost} aria-expanded={showPartial} onClick={() => setShowPartial(!showPartial)}>Use part</button>
        )}
        {d.status !== "used" && !expired && (
          <button type="button" className={btnGhost} onClick={markUsed}><Check size={16} /> Mark used</button>
        )}
        {!done && <button type="button" className={btnGhost} aria-label={`Share ${d.brand} ${d.kind2 === "voucher" ? "voucher" : d.kind2 === "gift" ? "gift card" : "coupon"}`}
          onClick={() => copyText(`Here's a ${d.brand} ${d.kind2 === "gift" ? "gift card" : d.kind2 === "voucher" ? "voucher" : "coupon"} for you: ${d.code}${d.pin ? ` (PIN ${d.pin})` : ""}${d.expiry ? ` — valid till ${fmtDate(d.expiry)}` : ""}. Enjoy!`, ctx.toast, "Share message copied")}>
          <Share2 size={16} /> Gift it
        </button>}
        <button type="button" className={btnGhost} onClick={() => setShowHistory(!showHistory)}>History ({usageHistory.length || history.length})</button>
        <button type="button" className={btnGhost} aria-label={`Edit ${d.brand}`} onClick={() => ctx.openForm("wallet", rec)}><Pencil size={16} /></button>
        <button type="button" className={btnGhost} aria-label={`Delete ${d.brand}`} onClick={() => ctx.remove(rec)}><Trash2 size={16} /></button>
      </div>
      {showPartial && (
        <form className="mt-3 flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); usePartial(); }}>
          <Field label={`Amount used (₹, max ${money(Number(d.balance ?? 0), ctx.cur, ctx.hideBal)})`}>
            <input aria-label="Partial amount used" type="number" min={0} className={inputCls} aria-invalid={!!partialError}
              value={partialAmt} onChange={(e) => { setPartialAmt(e.target.value); setPartialError(""); }} placeholder="e.g. 250" />
          </Field>
          <button type="submit" className={btnPrimary}>Use</button>
          {partialError && <p role="alert" className="w-full text-sm font-medium text-[var(--bad)]">{partialError}</p>}
        </form>
      )}
      {showHistory && (
        <ul className="mt-3 space-y-1 border-t border-[var(--border)] pt-3 text-sm text-[var(--dim)]">
          {usageHistory.length === 0 && history.length === 0 && <li>No usage yet.</li>}
          {usageHistory.map((h, i) => <li key={`u-${i}`} className="flex justify-between"><span>{fmtDate(h.date)} · {h.note || "Used"}</span><span className="font-semibold text-[var(--text)]">−{money(Number(h.amount ?? 0), ctx.cur, ctx.hideBal)}</span></li>)}
          {usageHistory.length === 0 && history.map((h) => <li key={h.id} className="flex justify-between"><span>{fmtDate(h.data.date)} · {h.data.note || "Spent"}</span><span className="font-semibold text-[var(--text)]">−{money(h.data.amount, ctx.cur, ctx.hideBal)}</span></li>)}
        </ul>
      )}
    </article>
  );
}

/* ------------------------------------------------------------------ forms */
interface FieldDef {
  key: string; label: string; type?: string;
  /** Plain values, or [value, human label] — raw enum keys (cashbackPercent,
   *  kind2 "gift") must never be shown to the user as-is. */
  options?: (string | [string, string])[];
  placeholder?: string; optional?: boolean; min?: number; max?: number; step?: string;
}
const optionValue = (o: string | [string, string]) => (Array.isArray(o) ? o[0] : o);
const optionLabel = (o: string | [string, string]) => (Array.isArray(o) ? o[1] : o);
export function GenericForm({ fields, initial, submitLabel, onSubmit, extra, patch, onValuesChange }: {
  fields: FieldDef[]; initial: D; submitLabel: string;
  onSubmit: (values: D) => string | null; extra?: ReactNode;
  patch?: { values: D; nonce: number };
  onValuesChange?: (values: D) => void;
}) {
  const [values, setValuesRaw] = useState<D>(initial);
  const setValues = (v: D) => { setValuesRaw(v); onValuesChange?.(v); };
  const [error, setError] = useState("");
  useEffect(() => {
    if (patch && patch.nonce > 0) {
      setError("");
      setValuesRaw((v: D) => {
        const next = { ...v, ...patch.values };
        onValuesChange?.(next);
        return next;
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [patch?.nonce]);
  return (
    <form className="space-y-4" noValidate onChange={() => setError("")} onClick={() => setError("")} onSubmit={(e) => {
      e.preventDefault();
      const cleaned: D = { ...values };
      for (const f of fields) {
        if (f.type === "number") {
          const raw = values[f.key];
          // Optional day-of-month fields stay blank when not entered —
          // never invent a default (e.g. due day) the user didn't give.
          cleaned[f.key] = raw === "" || raw == null
            ? (f.optional ? ((f.min ?? 0) >= 1 ? "" : 0) : "") : Number(raw);
          if (cleaned[f.key] !== "" && (Number.isNaN(cleaned[f.key]) || cleaned[f.key] < 0)) {
            setError(`${f.label} must be a number of 0 or more — negative values aren't accepted.`); return;
          }
          if (cleaned[f.key] !== "" && f.min != null && cleaned[f.key] < f.min) {
            setError(`${f.label} must be at least ${f.min}.`); return;
          }
          if (cleaned[f.key] !== "" && f.max != null && cleaned[f.key] > f.max) {
            setError(`${f.label} must be at most ${f.max}.`); return;
          }
        }
        if (!f.optional && (cleaned[f.key] === "" || cleaned[f.key] == null)) { setError(`${f.label} is required.`); return; }
      }
      const err = onSubmit(cleaned);
      if (err) setError(err);
    }}>
      <div className="grid gap-4 sm:grid-cols-2">
        {fields.map((f) => (
          <Field key={f.key} label={f.label}>
            {f.options ? (
              <select aria-label={f.label} className={inputCls} value={String(values[f.key] ?? optionValue(f.options[0]!))}
                onChange={(e) => { setError(""); setValues({ ...values, [f.key]: e.target.value }); }}>
                {f.options.map((o) => <option key={optionValue(o)} value={optionValue(o)}>{optionLabel(o)}</option>)}
              </select>
            ) : (
              <input aria-label={f.label} className={inputCls} type={f.type ?? "text"} placeholder={f.placeholder}
                min={f.min} max={f.max} step={f.step}
                value={String(values[f.key] ?? "")}
                onChange={(e) => { setError(""); setValues({ ...values, [f.key]: e.target.value }); }} />
            )}
          </Field>
        ))}
      </div>
      {extra}
      {error && <p role="alert" className="rounded-xl bg-red-500/10 px-3 py-2 text-sm font-medium text-[var(--bad)]">{error}</p>}
      <button type="submit" className={`${btnPrimary} w-full`}>{submitLabel}</button>
    </form>
  );
}

export function RecordForm({ kind, rec, ctx, onClose, presetKind2, presetBrand }: { kind: string; rec?: Rec; ctx: AppCtx; onClose: () => void; presetKind2?: string; presetBrand?: string }) {
  const d = rec?.data ?? {};
  const [design, setDesign] = useState<CardDesignConfig>(() => designForUserCard(d));
  const [designTouched, setDesignTouched] = useState(false);
  const [liveValues, setLiveValues] = useState<D>({});
  const [linkedCards, setLinkedCards] = useState<string[]>(d.cardIds ?? (ctx.cards[0] ? [ctx.cards[0].id] : []));
  const [reusable, setReusable] = useState<boolean>(d.reusable ?? false);
  const [shot, setShot] = useState<string>("");
  const [scanMsg, setScanMsg] = useState("");
  const [scanning, setScanning] = useState(false);
  const [patch, setPatch] = useState<{ values: D; nonce: number }>({ values: {}, nonce: 0 });
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const stopScan = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setScanning(false);
  };
  useEffect(() => stopScan, []);

  const startScan = async () => {
    const BD = (window as any).BarcodeDetector;
    if (!BD) { setScanMsg("Barcode scanning isn't supported in this browser — type the code manually below."); return; }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
      streamRef.current = stream;
      setScanning(true);
      setScanMsg("Point the camera at the barcode or QR code…");
      requestAnimationFrame(async () => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => undefined);
        }
        const detector = new BD();
        const started = Date.now();
        const tick = async () => {
          if (!streamRef.current) return;
          try {
            const codes = await detector.detect(videoRef.current);
            const raw = codes?.[0]?.rawValue;
            if (raw) {
              setPatch({ values: { code: String(raw) }, nonce: Date.now() });
              setScanMsg(`Scanned: ${raw}`);
              stopScan();
              return;
            }
          } catch { /* keep trying until timeout */ }
          if (Date.now() - started > 30000) { setScanMsg("No code detected in 30 seconds — type it manually below."); stopScan(); return; }
          setTimeout(tick, 300);
        };
        void tick();
      });
    } catch { setScanMsg("Camera permission denied — manual entry works too."); }
  };

  if (kind === "card") {
    const previewBank = String(liveValues.bank ?? d.bank ?? "").trim() || "Your bank";
    const previewName = String(liveValues.name ?? d.name ?? "").trim() || "Your card";
    const previewType = String(liveValues.type ?? d.type ?? "Credit");
    // Preview must follow the bank/name/type being typed, not the card
    // the form opened with — unless the user customised the design.
    const identityChanged = previewBank !== String(d.bank ?? "")
      || previewName !== String(d.name ?? "") || previewType !== String(d.type ?? "Credit");
    const previewDesign = designTouched || !identityChanged
      ? design
      : designForUserCard({ bank: previewBank, name: previewName, type: previewType, tier: d.tier });
    return (
      <GenericForm submitLabel={rec ? "Save card" : "Add card"}
        onValuesChange={setLiveValues}
        initial={{ bank: d.bank ?? "", name: d.name ?? "", nickname: d.nickname ?? "", network: d.network ?? "Visa", last4: d.last4 ?? "", expiry: d.expiry ?? "", type: d.type ?? "Credit", rewardPoints: d.rewardPoints ?? d.points ?? 0, rewardRate: d.rewardRate ?? 0, annualFee: d.annualFee ?? 0, creditLimit: d.creditLimit ?? 0, creditUsed: d.creditUsed ?? 0, baseRewardPercent: d.baseRewardPercent ?? 0, feeWaiverTarget: d.feeWaiverTarget ?? 0, feeWaiverSpent: d.feeWaiverSpent ?? 0, billingDay: d.billingDay ? d.billingDay : "", dueDay: d.dueDayEntered && d.dueDay ? d.dueDay : "", pointsExpiry: d.pointsExpiry ?? "", upiLinked: d.upiLinked === true ? "Yes" : "No" }}
        fields={[
          { key: "bank", label: "Bank", placeholder: "HDFC Bank" },
          { key: "name", label: "Card name", placeholder: "Regalia Gold" },
          { key: "nickname", label: "Nickname (optional)", optional: true, placeholder: "e.g. Travel card" },
          { key: "network", label: "Network", options: ["Visa", "Mastercard", "RuPay", "Amex", "Diners"] },
          { key: "type", label: "Type", options: ["Credit", "Debit"] },
          { key: "last4", label: "Last 4 digits only", placeholder: "4821" },
          { key: "expiry", label: "Expiry (MM/YY)", placeholder: "08/28" },
          { key: "baseRewardPercent", label: "Everyday cashback/rewards % (optional)", type: "number", optional: true, min: 0, max: 50, step: "0.1" },
          { key: "rewardPoints", label: "Reward points balance", type: "number", optional: true },
          { key: "rewardRate", label: "Value per point (₹, optional — from your bank)", type: "number", optional: true, min: 0, step: "0.01" },
          { key: "annualFee", label: "Annual fee (₹)", type: "number", optional: true },
          { key: "creditLimit", label: "Credit limit (₹)", type: "number", optional: true },
          { key: "creditUsed", label: "Limit used (₹)", type: "number", optional: true },
          { key: "feeWaiverTarget", label: "Fee-waiver spend target (₹)", type: "number", optional: true },
          { key: "feeWaiverSpent", label: "Spent towards waiver (₹)", type: "number", optional: true },
          { key: "billingDay", label: "Billing day of month (optional)", type: "number", optional: true, min: 1, max: 28 },
          { key: "dueDay", label: "Payment due day (optional — leave blank if unsure)", type: "number", optional: true, min: 1, max: 28 },
          { key: "pointsExpiry", label: "Points expiry date (optional, if your bank states one)", type: "date", optional: true },
          { key: "upiLinked", label: "UPI-linked card (RuPay on UPI)?", options: ["No", "Yes"] },
        ]}
        extra={
          <div className="space-y-4">
            <div className="flex flex-col items-center gap-2">
              <CardVisual design={previewDesign} bank={previewBank} name={previewName}
                network={String(liveValues.network ?? d.network ?? "Visa")}
                type={String(liveValues.type ?? d.type ?? "Credit")}
                last4={String(liveValues.last4 ?? d.last4 ?? "")}
                expiry={String(liveValues.expiry ?? d.expiry ?? "")}
                nickname={String(liveValues.nickname ?? d.nickname ?? "")}
                hideDetails={!!ctx.settings.hideCardDetails} size="md" />
              <p className="text-center text-xs text-[var(--dim)]">{ctx.t("illustrativeNote")}</p>
            </div>
            <DesignPicker design={previewDesign} onChange={(next) => { setDesignTouched(true); setDesign(next); }} />
            <p className="flex items-center gap-2 text-xs text-[var(--dim)]"><ShieldCheck size={14} /> We never ask for your full card number, CVV or PIN. Matching verified offers appear automatically once the bank/network match.</p>
          </div>
        }
        onSubmit={(v) => {
          if (!/^\d{4}$/.test(String(v.last4))) return "Enter exactly the last 4 digits.";
          const m = /^(\d{2})\/(\d{2})$/.exec(String(v.expiry));
          if (!m || Number(m[1]) < 1 || Number(m[1]) > 12) return "Expiry must look like MM/YY with a real month.";
          // New cards (or a changed expiry) may not already be expired;
          // editing an existing expired card without touching its expiry
          // stays allowed so its record can be maintained/archived.
          if (cardIsExpired({ data: { expiry: v.expiry } })
            && (!rec || String(d.expiry ?? "") !== String(v.expiry))) {
            return "That expiry is in the past — check the MM/YY on the card. Expired cards don't match offers.";
          }
          if ((v.billingDay !== "" && (v.billingDay < 1 || v.billingDay > 28))
            || (v.dueDay !== "" && (v.dueDay < 1 || v.dueDay > 28)))
            return "Billing/due days must be between 1 and 28, or left blank.";
          if (v.baseRewardPercent > 50) return "Everyday rewards % looks too high — check the value.";
          const dup = findDuplicateCard(ctx.allCards,
            { bank: v.bank, name: v.name, type: v.type, last4: v.last4, catalogId: d.catalogId }, rec?.id);
          if (dup) return duplicateCardError(dup);
          ctx.save("card", rec?.id ?? uid("card"), {
            ...d, ...v, nickname: String(v.nickname ?? "").trim(),
            billingDay: v.billingDay === "" ? 0 : v.billingDay,
            dueDay: v.dueDay === "" ? 0 : v.dueDay,
            dueDayEntered: v.dueDay !== "",
            points: v.rewardPoints, upiLinked: v.upiLinked === "Yes",
            pointsExpiry: v.pointsExpiry || undefined,
            design: previewDesign, gradient: [previewDesign.primaryColor, previewDesign.secondaryColor],
            archived: d.archived ?? false, benefits: d.benefits ?? [],
            profileId: d.profileId ?? ctx.settings.activeProfileId, shared: d.shared ?? false,
          });
          ctx.toast(rec ? "Card updated" : "Card added — check Offers for verified matches"); onClose(); return null;
        }} />
    );
  }

  if (kind === "offer") {
    return (
      <GenericForm submitLabel={rec ? "Save offer" : "Add offer"}
        initial={{ merchant: d.merchant ?? "", title: d.title ?? "", category: d.category ?? "Shopping", discountType: d.discountType ?? "percent", discountValue: d.discountValue ?? 10, code: d.code ?? "", minSpend: d.minSpend ?? 0, maxBenefit: d.maxBenefit ?? 0, startDate: d.startDate ?? todayISO(), expiry: d.expiry ?? "", sourceUrl: d.sourceUrl ?? "", notes: d.notes ?? "", tags: (d.tags ?? []).join(", ") }}
        fields={[
          { key: "merchant", label: "Merchant", placeholder: "Swiggy" },
          { key: "category", label: "Category", options: CATEGORIES },
          { key: "title", label: "Offer title", placeholder: "40% off up to ₹120" },
          { key: "discountType", label: "Discount type", options: [["percent", "Percentage off"], ["flat", "Flat amount off (₹)"], ["cashbackPercent", "Cashback (%)"], ["cashbackFlat", "Cashback (flat ₹)"], ["bogo", "Buy one get one"]] },
          { key: "discountValue", label: "Discount value (% or ₹; 0 for BOGO)", type: "number", optional: true, min: 0, step: "0.1" },
          { key: "code", label: "Promo code", optional: true, placeholder: "HDFC40" },
          { key: "minSpend", label: "Min spend (₹, 0 = none)", type: "number", optional: true },
          { key: "maxBenefit", label: "Max benefit (₹, 0 = no cap)", type: "number", optional: true },
          { key: "startDate", label: "Start date", type: "date", optional: true },
          { key: "expiry", label: "Expiry date (blank = none stated)", type: "date", optional: true },
          { key: "sourceUrl", label: "Source link (official page)", optional: true, placeholder: "https://…" },
          { key: "notes", label: "Notes", optional: true },
          { key: "tags", label: "Tags (comma separated)", optional: true, placeholder: "weekend, food" },
        ]}
        extra={
          <div className="space-y-3">
            <div>
              <span className={labelCls}>Linked cards</span>
              <div className="flex flex-wrap gap-2">
                {ctx.cards.map((c) => (
                  <button key={c.id} type="button" aria-pressed={linkedCards.includes(c.id)}
                    onClick={() => setLinkedCards(linkedCards.includes(c.id) ? linkedCards.filter((x) => x !== c.id) : [...linkedCards, c.id])}
                    className={`${chipCls} border ${linkedCards.includes(c.id) ? "border-[var(--accent)] bg-[var(--accent)]/10 text-[var(--accent)]" : "border-[var(--border)] text-[var(--dim)]"}`}>
                    {c.data.bank} {c.data.name}
                  </button>
                ))}
                {ctx.cards.length === 0 && <p className="text-sm text-[var(--dim)]">Add a card first to link it.</p>}
              </div>
            </div>
            <label className="flex items-center gap-2 text-sm font-medium text-[var(--text)]">
              <input type="checkbox" className="h-5 w-5 accent-[var(--accent)]" checked={reusable} onChange={(e) => setReusable(e.target.checked)} />
              Reusable offer (logging a use keeps it active until expiry)
            </label>
          </div>
        }
        onSubmit={(v) => {
          if ((v.discountType === "percent" || v.discountType === "cashbackPercent") && (v.discountValue <= 0 || v.discountValue > 100)) {
            return "Percentage discount must be between 0 and 100.";
          }
          if (v.discountType !== "bogo" && v.discountValue <= 0) return "Enter a discount value above 0.";
          if (v.expiry && v.startDate && v.expiry < v.startDate) return "Expiry date is before the start date.";
          if (v.sourceUrl && !/^https:\/\//.test(String(v.sourceUrl))) return "Source link must start with https://";
          const dupe = ctx.offers.find((o) => o.id !== rec?.id
            && String(o.data.merchant).toLowerCase() === String(v.merchant).toLowerCase()
            && String(o.data.code || "") === String(v.code || "") && v.code);
          if (dupe) return `Duplicate: you already have a ${v.merchant} offer with code ${v.code}.`;
          const bank = ctx.cards.find((c) => c.id === linkedCards[0])?.data.bank ?? d.bank ?? "";
          ctx.save("offer", rec?.id ?? uid("offer"), {
            ...d, ...v, cardIds: linkedCards, bank, reusable,
            source: d.source ?? "Manual", favorite: d.favorite ?? false,
            status: d.status === "used" && reusable ? "active" : (d.status ?? "active"),
            tags: String(v.tags ?? "").split(",").map((s) => s.trim()).filter(Boolean),
            profileId: d.profileId ?? ctx.settings.activeProfileId,
          });
          ctx.toast(rec ? "Offer updated" : "Offer added"); onClose(); return null;
        }} />
    );
  }

  // wallet (gift card / coupon / voucher — distinct kinds, honest labels)
  return (
    <GenericForm submitLabel={rec ? "Save" : "Add to wallet"} patch={patch} onValuesChange={setLiveValues}
      initial={{ kind2: d.kind2 ?? presetKind2 ?? "gift", brand: d.brand ?? presetBrand ?? "", category: d.category ?? "Shopping", balance: d.balance ?? 500, code: d.code ?? "", pin: d.pin ?? "", expiry: d.expiry ?? "", notes: d.notes ?? "", purchasePrice: d.purchasePrice ?? 0, purchasePlatform: d.purchasePlatform ?? "", purchaseDate: d.purchaseDate ?? "" }}
      fields={[
        { key: "kind2", label: "Type", options: [["gift", "Gift card"], ["coupon", "Coupon"], ["voucher", "Voucher"]] },
        { key: "brand", label: "Brand", placeholder: "Amazon" },
        { key: "category", label: "Category", options: CATEGORIES },
        { key: "balance", label: "Balance / value (₹)", type: "number" },
        { key: "code", label: "Code", placeholder: "AMZN-XXXX-XXXX" },
        { key: "pin", label: "PIN (optional)", optional: true },
        { key: "expiry", label: "Expiry date (blank = none)", type: "date", optional: true },
        { key: "purchasePrice", label: "Purchase price paid (₹, optional)", type: "number", optional: true },
        { key: "purchasePlatform", label: "Bought from (platform, optional)", optional: true, placeholder: "e.g. Amazon, Gyftr" },
        { key: "purchaseDate", label: "Purchase date (optional)", type: "date", optional: true },
        { key: "notes", label: "Notes", optional: true },
      ]}
      extra={
        <div className="space-y-3">
          {(() => {
            const face = Number(liveValues.balance ?? d.balance ?? 0);
            const paid = Number(liveValues.purchasePrice ?? d.purchasePrice ?? 0);
            return face > 0 && paid > 0 ? (
              <p className="rounded-xl bg-[var(--surface2)] px-3 py-2 text-sm text-[var(--text)]" role="status">
                {paid < face
                  ? <>Discount: <strong className="text-[var(--good)]">{(((face - paid) / face) * 100).toFixed(1)}%</strong> — you save {money(face - paid, ctx.cur)} on {money(face, ctx.cur)} face value.</>
                  : "Purchase price is not below face value — no discount."}
              </p>
            ) : null;
          })()}
          <p className="flex items-center gap-1.5 text-xs text-[var(--dim)]"><Lock size={14} /> PIN stays on this device only — never synced.</p>
          <div className="flex flex-wrap gap-2">
            <label className={`${btnGhost} cursor-pointer`}>
              <Camera size={16} /> Preview screenshot
              <input type="file" accept="image/*" className="sr-only" aria-label="Upload screenshot"
                onChange={(e) => { const f = e.target.files?.[0]; if (f) setShot(URL.createObjectURL(f)); }} />
            </label>
            {!scanning
              ? <button type="button" className={btnGhost} onClick={startScan}><ScanBarcode size={16} /> Scan barcode / QR</button>
              : <button type="button" className={btnGhost} onClick={stopScan}>Stop camera</button>}
          </div>
          {scanning && <video ref={videoRef} playsInline muted className="max-h-56 w-full rounded-2xl object-cover" aria-label="Camera preview for scanning" />}
          {shot && <img src={shot} alt="Uploaded gift card screenshot preview" className="max-h-40 rounded-2xl object-contain" />}
          {shot && <p className="text-xs text-[var(--dim)]">Screenshot is preview-only and is not stored — type the code above so it is saved.</p>}
          {scanMsg && <p className="text-sm text-[var(--dim)]">{scanMsg}</p>}
        </div>
      }
      onSubmit={(v) => {
        if (Number(v.balance) < 0) return "Balance cannot be negative.";
        // Duplicate voucher prevention: same brand + code already in wallet
        // would double-count money (audit P1).
        const codeKey = String(v.code ?? "").trim().toUpperCase();
        if (codeKey && ctx.wallet.some((w) => w.id !== rec?.id
          && String(w.data.brand ?? "").trim().toLowerCase() === String(v.brand ?? "").trim().toLowerCase()
          && String(w.data.code ?? "").trim().toUpperCase() === codeKey)) {
          return "This code is already in your wallet for this brand — duplicates would double-count the balance.";
        }
        ctx.save("wallet", rec?.id ?? uid("wallet"), {
          ...d, ...v,
          initialBalance: rec ? Math.max(Number(d.initialBalance ?? v.balance), Number(v.balance)) : v.balance,
          status: v.expiry && daysLeft(v.expiry) < 0 ? "expired" : Number(v.balance) > 0 ? (rec && Number(v.balance) < Number(d.initialBalance ?? v.balance) ? "partial" : "active") : "used",
          profileId: d.profileId ?? ctx.settings.activeProfileId, shared: d.shared ?? false,
        });
        ctx.toast(rec ? "Updated" : "Added to wallet"); onClose(); return null;
      }} />
  );
}

/* --------------------------------------------------------------- dashboard */
interface BestCandidate {
  key: string; merchant: string; title: string; cardLabel: string; cardId?: string;
  value: number; eligible: boolean; shortfall: number;
  note: string; sourceUrl?: string; code?: string;
}

/* ------------------------------------------- Phase 3: intelligence + centre */
/** Card Intelligence: insights from real data only (src/lib/insights.ts). */
function CardIntelligence({ ctx }: { ctx: AppCtx }) {
  const insights = useMemo(() => buildInsights({
    cards: ctx.cards, savedOffers: ctx.offers, wallet: ctx.wallet,
    catalogue: ctx.allCatalogue,
    focusCategory: ctx.prefs.defaultCategory || undefined,
    hideBalances: ctx.hideBal,
  }), [ctx.cards, ctx.offers, ctx.wallet, ctx.allCatalogue, ctx.prefs.defaultCategory, ctx.hideBal]);
  return (
    <section aria-label={ctx.t("cardIntelligence")}>
      <h2 className="mb-3 flex items-center gap-2 text-lg font-bold text-[var(--text)]">
        <Sparkles size={20} className="text-[var(--accent)]" /> {ctx.t("cardIntelligence")}
      </h2>
      {insights.length === 0 ? (
        <div className="ref-panel">
          <Empty icon={<Sparkles size={24} />} title={ctx.t("cardIntelligence")} sub={ctx.t("insightsEmpty")}
            action={<button type="button" className={btnPrimary} onClick={() => ctx.openForm("card")}><Plus size={16} /> {ctx.t("addCard")}</button>} />
        </div>
      ) : (
        <div className="intelligence-rail swipe-rail no-scrollbar -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-1 lg:mx-0 lg:grid lg:grid-cols-3 lg:overflow-visible lg:px-0">
          {insights.map((ins, i) => (
            <article key={ins.id} style={stagger(i)} onPointerMove={spotlightMove}
              className="intelligence-card ref-panel spotlight anim-stagger flex w-full min-w-0 shrink-0 snap-center flex-col p-4 sm:w-[52%] lg:w-auto">
              {ins.brandName && (
                <span className="mb-2.5"><BrandSticker name={ins.brandName} brands={ctx.brands} size="md" /></span>
              )}
              <h3 className="font-bold leading-snug text-[var(--text)]">{ins.title}</h3>
              <p className="mt-1 flex-1 text-sm leading-relaxed text-[var(--dim)]">{ins.body}</p>
              <button type="button" onClick={() => ctx.goView(ins.target as NavTarget)}
                className="mt-3 flex min-h-11 items-center gap-1 self-start text-sm font-bold text-[var(--accent)]">
                {ins.actionLabel} <ArrowRight size={16} />
              </button>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

/** Command Centre: customisable widget grid (show/hide + reorder, persisted). */
function CommandCentre({ ctx }: { ctx: AppCtx }) {
  const [customising, setCustomising] = useState(false);
  const prefs = ctx.prefs;
  const activeCards = ctx.cards.filter(cardIsActive);
  const enteredLimits = activeCards.filter((c) => Number(c.data.creditLimit) > 0);
  const totalLimit = enteredLimits.reduce((sum, c) => sum + Number(c.data.creditLimit), 0);
  const totalUsed = enteredLimits.reduce((sum, c) => sum + Number(c.data.creditUsed ?? 0), 0);
  const totalPoints = ctx.cards.reduce((sum, c) => sum + cardPoints(c.data), 0);
  const pointsValueKnown = ctx.cards.filter((c) => Number(c.data.rewardRate) > 0)
    .reduce((sum, c) => sum + pointsValue(cardPoints(c.data), Number(c.data.rewardRate)), 0);
  const giftBalance = walletBalanceTotal(ctx.wallet, "gift");
  const journey = useMemo(
    () => savingsJourney(ctx.savings.map((x) => ({ ...x.data }))),
    [ctx.savings],
  );
  const expiringItems = expiringSoonFor(ctx, 30).map((i) => i.rec);
  const matchedCount = matchedCatalogueOffers(ctx.allCatalogue, ctx.cards).length;
  const savedActive = ctx.offers.filter((o) => o.data.status === "active"
    && (!o.data.expiry || daysLeft(o.data.expiry) >= 0)).length;

  const widgets: Record<WidgetId, { label: string; value: string; sub: string; icon: ReactNode; go: () => void }> = {
    cards: { label: ctx.t("widgetCards"), value: String(activeCards.length),
      sub: activeCards.length ? ctx.t("activeCardsSub") : ctx.t("addCardSub"),
      icon: <CreditCard size={20} />, go: () => ctx.goView("cards") },
    creditLimits: { label: ctx.t("widgetCreditLimits"),
      value: enteredLimits.length ? money(totalLimit, ctx.cur, ctx.hideBal) : "—",
      sub: enteredLimits.length
        ? `${money(totalUsed, ctx.cur, ctx.hideBal)} used across ${enteredLimits.length} card${enteredLimits.length === 1 ? "" : "s"}`
        : "No limit entered yet — add one when editing a card",
      icon: <Landmark size={20} />, go: () => ctx.goView("cards") },
    points: { label: ctx.t("widgetPoints"), value: totalPoints.toLocaleString("en-IN"),
      sub: pointsValueKnown > 0 ? `≈ ${money(pointsValueKnown, ctx.cur, ctx.hideBal)} at your rates` : ctx.t("trackPointsSub"),
      icon: <Star size={20} />, go: () => ctx.goView("points") },
    giftBalance: { label: ctx.t("widgetGiftBalance"), value: money(giftBalance, ctx.cur, ctx.hideBal),
      sub: giftBalance > 0 ? "Waiting to be spent" : ctx.t("addGiftSub"),
      icon: <Gift size={20} />, go: () => ctx.goView("gift") },
    monthlySavings: { label: ctx.t("widgetMonthlySavings"), value: money(journey.thisMonth, ctx.cur, ctx.hideBal),
      sub: journey.thisMonth > 0 ? "Realised, logged by you" : ctx.t("logSavingSub"),
      icon: <BarChart3 size={20} />, go: () => ctx.goView("analytics") },
    cashback: { label: ctx.t("widgetCashback"), value: money(journey.cashbackTotal, ctx.cur, ctx.hideBal),
      sub: journey.cashbackTotal > 0 ? "From your savings history" : "None logged yet",
      icon: <Coins size={20} />, go: () => ctx.goView("analytics") },
    expiries: { label: ctx.t("widgetExpiries"), value: String(expiringItems.length),
      sub: expiringItems.length
        ? `In 30 days · next: ${expiringItems[0]!.data.merchant ?? expiringItems[0]!.data.brand} · ${fmtDate(expiringItems[0]!.data.expiry)}`
        : "Nothing in the next 30 days",
      icon: <AlarmClock size={20} />, go: () => ctx.go(expiringItems[0]?.kind === "offer" ? "offers" : "wallet") },
    discounts: { label: ctx.t("widgetDiscounts"), value: String(matchedCount + savedActive),
      sub: `${matchedCount} verified matched · ${savedActive} saved`,
      icon: <Ticket size={20} />, go: () => ctx.goView("allOffers") },
  };
  const visible = prefs.widgets.order.filter((id) => !prefs.widgets.hidden.includes(id)) as WidgetId[];

  return (
    <section aria-label={ctx.t("commandCentre")}>
      <div className="mb-3 flex items-center justify-between">
        <h2 className="flex items-center gap-2 text-lg font-bold text-[var(--text)]">
          <LayoutGrid size={20} className="text-[var(--accent)]" /> {ctx.t("commandCentre")}
        </h2>
        <button type="button" aria-pressed={customising} onClick={() => setCustomising(!customising)}
          className="flex min-h-11 items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 text-sm font-semibold text-[var(--text)] transition hover:bg-[var(--surface2)]">
          <SlidersHorizontal size={16} /> {customising ? ctx.t("doneCustomising") : ctx.t("customise")}
        </button>
      </div>
      {customising ? (
        <ul className="ref-panel divide-y divide-[var(--border)] px-4" aria-label={ctx.t("customise")}>
          {(prefs.widgets.order as WidgetId[]).map((id, i) => {
            const hidden = prefs.widgets.hidden.includes(id);
            return (
              <li key={id} className="flex min-h-11 items-center gap-2 py-2">
                <span className={`min-w-0 flex-1 font-medium ${hidden ? "text-[var(--dim)] line-through" : "text-[var(--text)]"}`}>
                  {widgets[id].label}
                </span>
                <button type="button" aria-label={`Move ${widgets[id].label} up`} disabled={i === 0}
                  className="flex min-h-11 min-w-11 items-center justify-center rounded-full text-[var(--dim)] disabled:opacity-30"
                  onClick={() => ctx.patchPrefs(moveWidget(prefs, id, -1))}><ArrowUp size={16} /></button>
                <button type="button" aria-label={`Move ${widgets[id].label} down`} disabled={i === prefs.widgets.order.length - 1}
                  className="flex min-h-11 min-w-11 items-center justify-center rounded-full text-[var(--dim)] disabled:opacity-30"
                  onClick={() => ctx.patchPrefs(moveWidget(prefs, id, 1))}><ArrowDown size={16} /></button>
                <Toggle label={`Show ${widgets[id].label}`} checked={!hidden}
                  onChange={() => ctx.patchPrefs(toggleWidgetHidden(prefs, id))} />
              </li>
            );
          })}
        </ul>
      ) : visible.length === 0 ? (
        <p className="ref-panel panel-pad text-sm text-[var(--dim)]">
          All widgets are hidden. Tap {ctx.t("customise")} to bring some back.
        </p>
      ) : (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {visible.map((id, i) => {
            const w = widgets[id];
            return (
              <button key={id} type="button" onClick={w.go} style={stagger(i)} onPointerMove={spotlightMove}
                className="ref-panel ref-tile spotlight anim-stagger flex min-h-11 flex-col items-start gap-1 p-4 text-left">
                <span className="ref-medallion" style={{ width: 42, height: 42 }}>{w.icon}</span>
                <span className="mt-1 text-[13px] font-medium text-[var(--dim)]">{w.label}</span>
                <span className="text-[24px] font-bold leading-tight tabular-nums text-[var(--text)]">{w.value}</span>
                <span className="text-xs leading-snug text-[var(--dim)]">{w.sub}</span>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}

function Dashboard({ ctx }: { ctx: AppCtx }) {
  const activeOffers = ctx.offers.filter((o) => o.data.status === "active" && (!o.data.expiry || daysLeft(o.data.expiry) >= 0)
    && (!o.data.startDate || daysLeft(o.data.startDate) <= 0));
  const liveCatalogue = liveCatalogueOffers(ctx.allCatalogue);
  const matchedCatalogue = matchedCatalogueOffers(ctx.allCatalogue, ctx.cards);
  // Available Benefits = every spendable wallet balance (gift cards,
  // coupons AND vouchers) + known reward-point value. Gift-only here
  // understated the tile whenever a coupon/voucher held value.
  const walletBenefits = walletBalanceTotal(ctx.wallet);
  const expiring = expiringSoonFor(ctx, 7).map((i) => i.rec);
  const totalSaved = ctx.savings.reduce((s, x) => s + Number(x.data.amount ?? 0), 0);
  const readIds: string[] = ctx.settings.readReminderIds ?? [];
  const unread = ctx.reminders.filter((r) => !readIds.includes(r.id)).length;

  const [savingsRange, setSavingsRange] = useState<6 | 12>(6);
  const series = useMemo(
    () => savingsSeries(ctx.savings.map((x) => ({ date: x.data.date, amount: Number(x.data.amount ?? 0) })), savingsRange),
    [ctx.savings, savingsRange],
  );
  const monthly = series.points;

  const topCards = useMemo(() => {
    const map = new Map<string, number>();
    for (const sv of ctx.savings) if (sv.data.cardId) map.set(sv.data.cardId, (map.get(sv.data.cardId) ?? 0) + Number(sv.data.amount ?? 0));
    return [...map.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3);
  }, [ctx.savings]);
  const byCategory = useMemo(() => {
    const map = new Map<string, number>();
    for (const sv of ctx.savings) map.set(sv.data.category, (map.get(sv.data.category) ?? 0) + Number(sv.data.amount ?? 0));
    return [...map.entries()].map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value);
  }, [ctx.savings]);

  const activeCardCount = ctx.cards.filter(cardIsActive).length;
  const inactiveCount = ctx.cards.filter((c) => !c.data.archived && c.data.inactive).length;
  const rewardValueKnown = ctx.cards.filter((c) => Number(c.data.rewardRate) > 0)
    .reduce((sum, c) => sum + pointsValue(cardPoints(c.data), Number(c.data.rewardRate)), 0);
  const totalPoints = ctx.cards.reduce((sum, c) => sum + cardPoints(c.data), 0);
  const giftCardsActive = spendableWalletItems(ctx.wallet, "gift");
  const couponsActive = spendableWalletItems(ctx.wallet, "coupon");
  const vouchersActive = spendableWalletItems(ctx.wallet, "voucher");
  const savingsThisYear = ctx.savings
    .filter((x) => String(x.data.date ?? "").startsWith(String(new Date().getFullYear())))
    .reduce((sum, x) => sum + Number(x.data.amount ?? 0), 0);
  const activeOffersCount = activeOffers.length + matchedCatalogue.length;
  const tiles: { label: string; num: number; fmt: (n: number) => string; sub: string; icon: ReactNode; go: () => void }[] = [
    { label: ctx.t("myCards"), num: activeCardCount, fmt: (n) => String(Math.round(n)),
      sub: activeCardCount > 0 ? ctx.t("activeCardsSub") : ctx.t("addCardSub"),
      icon: <CreditCard size={20} />, go: () => ctx.goView("cards") },
    { label: ctx.t("verifiedOffers"), num: matchedCatalogue.length,
      fmt: (n) => (ctx.catalogueLoading ? "…" : String(Math.round(n))),
      sub: ctx.catalogueLoading && liveCatalogue.length === 0 ? "Loading verified offers…"
        : matchedCatalogue.length > 0 ? `matched to your cards · ${liveCatalogue.length} live in catalogue` : ctx.t("matchOffersSub"),
      icon: <BadgeCheck size={20} />, go: () => ctx.goView("allOffers") },
    { label: ctx.t("savingsTracked"), num: totalSaved, fmt: (n) => money(n, ctx.cur, ctx.hideBal),
      sub: totalSaved > 0 ? "Confirmed savings only" : ctx.t("logSavingSub"),
      icon: <BarChart3 size={20} />, go: () => ctx.goView("analytics") },
    { label: ctx.t("availableBenefits"), num: walletBenefits + rewardValueKnown,
      fmt: (n) => money(n, ctx.cur, ctx.hideBal),
      sub: giftCardsActive.length + couponsActive.length + vouchersActive.length > 0 || totalPoints > 0
        ? [
            giftCardsActive.length ? plural(giftCardsActive.length, "gift card", "gift cards") : "",
            couponsActive.length ? plural(couponsActive.length, "coupon", "coupons") : "",
            vouchersActive.length ? plural(vouchersActive.length, "voucher", "vouchers") : "",
            totalPoints > 0 ? `${totalPoints.toLocaleString("en-IN")} points` : "",
          ].filter(Boolean).join(" · ")
        : ctx.t("addGiftSub"),
      icon: <Gift size={20} />, go: () => ctx.goView("gift") },
  ];

  // Reference hero: user's own cards fanned, else catalog hero cards.
  const heroUserCards = orderedCards(ctx.cards.filter(cardIsActive), ctx)
    .sort((a, b) => Number(ctx.prefs.favouriteCardIds.includes(b.id)) - Number(ctx.prefs.favouriteCardIds.includes(a.id)))
    .slice(0, 3);
  const byBenefit = [...matchedCatalogue].sort((a, b) => Number(b.maxBenefit ?? 0) - Number(a.maxBenefit ?? 0));
  const recommended = byBenefit[0]; // eligible only — never recommend an offer the user cannot use
  // "Best Deals for You" = deals on cards the user actually holds
  // (matchedCatalogue), never the whole live catalogue. With no matched
  // offers the section shows its honest empty state instead of
  // unowned-bank deals.
  const bestDeals = byBenefit.filter((o) => o.id !== recommended?.id).slice(0, 6);
  // Same helper as the expiring list below — strip and list always agree.
  const expCounts = expiringSummaryFor(ctx, 7);
  const expParts = [
    expCounts.offers > 0 ? `${expCounts.offers} ${ctx.t(expCounts.offers === 1 ? "offerWord" : "offersWord")}` : "",
    expCounts.giftCards > 0 ? `${expCounts.giftCards} ${ctx.t(expCounts.giftCards === 1 ? "giftCardWord" : "giftCardsWord")}` : "",
    expCounts.coupons > 0 ? `${expCounts.coupons} ${ctx.t(expCounts.coupons === 1 ? "couponWord" : "couponsWord")}` : "",
    expCounts.vouchers > 0 ? `${expCounts.vouchers} ${ctx.t(expCounts.vouchers === 1 ? "voucherWord" : "vouchersWord")}` : "",
  ].filter(Boolean);
  const expText = expParts.length > 1
    ? `${expParts.slice(0, -1).join(", ")} ${ctx.t("andWord")} ${expParts[expParts.length - 1]}`
    : expParts[0] ?? "";
  const greetKey = { morning: "goodMorning", afternoon: "goodAfternoon", evening: "goodEvening", night: "goodNight" }[greetingPeriod(new Date().getHours())]; // local device time, not UTC
  const rawFirst = (ctx.settings.user?.name || "").trim().split(/\s+/)[0] || "";
  const firstName = rawFirst.length >= 2 && !/^(me|user|guest)$/i.test(rawFirst) ? rawFirst : "";
  const walletStack = orderedCards(ctx.cards.filter((c) => !c.data.archived), ctx).slice(0, 3);

  return (
    <div className="space-y-5">
      {/* Hero band: black premium, fanned cards over palette waves */}
      <header className="ref-hero ref-panel dashboard-hero anim-rise px-5 py-6 sm:px-7">
        <span aria-hidden className="hero-glow" />
        <span aria-hidden className="hero-sweep absolute inset-y-0 left-0 w-1/2" />
        <svg aria-hidden className="ref-waves" viewBox="0 0 1200 320" preserveAspectRatio="none">
          <defs>
            <linearGradient id="refWave" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0" stopColor="#FAFAF8" stopOpacity="0" />
              <stop offset=".55" stopColor="#6B7280" stopOpacity=".65" />
              <stop offset="1" stopColor="#FAFAF8" stopOpacity=".8" />
            </linearGradient>
          </defs>
          <path d="M420 300 C 650 60, 880 330, 1200 40" fill="none" stroke="url(#refWave)" strokeWidth="2" />
          <path d="M460 320 C 700 110, 920 350, 1200 110" fill="none" stroke="url(#refWave)" strokeWidth="1.2" opacity=".55" />
          <path d="M520 40 C 760 -30, 980 180, 1200 60" fill="none" stroke="url(#refWave)" strokeWidth="1" opacity=".4" />
        </svg>
        <div className="relative grid min-w-0 items-center gap-6 lg:grid-cols-[1.15fr_1fr]">
          <div className="min-w-0">
            <p className="eyebrow text-[var(--dim)]">{ctx.t(greetKey)}{firstName ? `, ${firstName}` : ""}</p>
            <h1 className="dashboard-hero-heading mt-2 max-w-[16ch] text-[34px] font-bold leading-[1.08] tracking-tight text-[var(--text)] sm:text-[44px]">
              {ctx.t("heroHeading")}
            </h1>
            <p className="mt-2.5 max-w-[46ch] text-[15px] leading-relaxed text-[var(--dim)]">{ctx.t("heroSub")}</p>
            <p className="mt-1 text-[13px] font-medium text-[var(--accent)]">
              {new Date().toLocaleDateString(ctx.settings.language === "hi" ? "hi-IN" : "en-IN",
                { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
            </p>
            {totalSaved >= 1000 && (
              <p className="m-reveal mt-2.5 inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)]/50 px-3.5 py-1.5 text-[13px] font-semibold text-[var(--accent)]">
                <Sparkles size={14} /> {ctx.t("milestoneSaved").replace("{amount}", money(1000, ctx.cur))}
              </p>
            )}
            {ctx.settings.sampleData && <span className={`${chipCls} demo-pill mt-2`}>Demo data</span>}
            <div className="mt-5 flex flex-wrap gap-3">
              <Magnetic>
                <button type="button" className={`${btnPrimary} min-h-11 px-7 text-[15px]`} onClick={() => ctx.goView("finder")}>
                  {ctx.t("findMyBestCard")} <ArrowRight size={16} />
                </button>
              </Magnetic>
              <Magnetic>
                <button type="button" className={`${btnGhost} min-h-11 px-6 text-[15px]`} onClick={() => ctx.openForm("card")}>
                  {ctx.t("addNewCard")} <Plus size={16} />
                </button>
              </Magnetic>
            </div>
          </div>
          {heroUserCards.length > 0 && (<div className="relative hidden min-h-[228px] lg:block" aria-hidden>
            <div className="ref-fan absolute inset-x-0 top-0 bottom-14">
              {heroUserCards.map((c) => ({
                    key: c.id, design: designForUserCard(c.data), bank: c.data.bank, name: c.data.name,
                    network: c.data.network, type: c.data.type, last4: c.data.last4,
                  })).map((c, i) => (
                <div key={c.key} style={{
                  width: "min(220px, 48%)", zIndex: i === 2 ? 3 : i + 1,
                  left: i === 0 ? "2%" : i === 1 ? "46%" : "18%",
                  top: i === 0 ? "16%" : i === 1 ? "0%" : "26%",
                  transform: `rotate(${i === 0 ? -11 : i === 1 ? 8 : -3}deg)`,
                  filter: "drop-shadow(0 22px 30px rgba(0,0,0,.65))",
                }}>
                  <CardVisual design={c.design} bank={c.bank} name={c.name} network={c.network}
                    type={c.type} last4={c.last4} hideDetails={!!ctx.settings.hideCardDetails}
                    size="md" tilt={false} style={{ width: "100%" }} />
                </div>
              ))}
            </div>
          </div>)}
        </div>
        {ctx.cards.length > 0 && <p className="relative mt-3 text-xs text-[var(--dim)]">{ctx.t("illustrativeNote")}</p>}
      </header>

      {/* My Card AI entry — prominent on Home (discoverability fix) */}
      <button type="button" onClick={() => ctx.goView("offerAssistant")}
        aria-label={ctx.t("aiAssistantOpen")}
        className="ai-entry-home ref-panel ref-tile anim-rise flex min-h-11 w-full flex-wrap items-center gap-4 p-5 text-left">
        <span className="ref-medallion shrink-0" style={{ width: 52, height: 52 }}><Sparkles size={24} /></span>
        <span className="ai-entry-copy min-w-0 flex-1">
          <span className="ai-entry-title block text-lg font-bold text-[var(--text)]">{ctx.t("offerAssistant")} · {ctx.t("aiAddOffer")}</span>
          <span className="ai-entry-sub mt-0.5 block text-sm leading-relaxed text-[var(--dim)]">{ctx.t("aiAssistantSub")}</span>
        </span>
        <span className={`${btnPrimary} ai-entry-cta pointer-events-none min-h-11 shrink-0 px-5`}>{ctx.t("aiAssistantOpen")} <ArrowRight size={16} /></span>
        <ArrowRight size={20} className="ai-entry-arrow shrink-0 text-[var(--accent)]" aria-hidden />
      </button>

      {ctx.cards.length === 0 && (
        <section className={`${cardCls} panel-pad`} aria-label="Get started">
          <h2 className="flex items-center gap-2 font-bold text-[var(--text)]"><Sparkles size={18} className="text-[var(--accent)]" /> {ctx.t("unlockBenefits")}</h2>
          <p className="mt-1 text-sm text-[var(--dim)]">
            {ctx.t("unlockDesc")}{" "}
            {!ctx.catalogueLoading && <>{liveCatalogue.length} live verified offers from {canonicalIssuers(liveCatalogue.map((o) => o.issuer)).length} banks & networks — checked on official pages on {fmtDate(latestCatalogueVerifiedOn(ctx.allCatalogue))}. Last 4 digits only.</>}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className={btnPrimary} onClick={() => ctx.openForm("card")}><Plus size={16} /> {ctx.t("addMyCard")}</button>
            <StarterCardsButton ctx={ctx} />
            <button type="button" className={btnGhost} onClick={() => ctx.go("offers")}>{ctx.t("browseOffers")}</button>
          </div>
        </section>
      )}

      {/* 4 summary cards — all real data, potential never shown as actual */}
      <section aria-label="Summary" className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {tiles.map((tile, i) => (
          <button key={tile.label} type="button" onClick={tile.go} style={stagger(i)}
            className="summary-tile ref-panel ref-tile anim-stagger flex min-h-11 min-w-0 items-center gap-3 p-4 text-left">
            <span className="ref-medallion">{tile.icon}</span>
            <span className="min-w-0">
              <span className="summary-tile-label block text-[13px] font-medium leading-tight text-[var(--dim)]">{tile.label}</span>
              <span className="block text-2xl font-bold leading-tight tabular-nums text-[var(--text)]">
                <CountUp value={tile.num} format={tile.fmt} />
              </span>
              <span className="summary-tile-sub block text-xs leading-snug text-[var(--dim)]">{tile.sub}</span>
            </span>
          </button>
        ))}
      </section>

      <WatchlistSection ctx={ctx} />

      {/* Middle row: My Wallet · Savings Overview · Recommended Offer */}
      <div className="grid gap-4 xl:grid-cols-3">
        <section aria-label={ctx.t("myWalletPanel")} className="ref-panel panel-pad">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-lg font-bold text-[var(--text)]">{ctx.t("myWalletPanel")}</h2>
            <button type="button" className="flex min-h-11 items-center gap-1 text-sm font-semibold text-[var(--accent)]" onClick={() => ctx.goView("cards")}>
              {ctx.t("viewAll")} <ArrowRight size={16} />
            </button>
          </div>
          {walletStack.length === 0 ? (
            <div className="py-4 text-center">
              <p className="text-sm text-[var(--dim)]">{ctx.t("walletEmpty")}</p>
              <button type="button" className={`${btnPrimary} mt-3 min-h-11`} onClick={() => ctx.openForm("card")}>
                <Plus size={16} /> {ctx.t("addNewCard")}
              </button>
            </div>
          ) : (
            <>
              <button type="button" onClick={() => ctx.goView("cards")} aria-label={ctx.t("myWalletPanel")}
                className="wallet-stack relative block w-full text-left">
                {walletStack.map((c, i) => (
                  <span key={c.id} className="absolute block" style={{
                    width: "min(250px, 62%)", left: `${i * 12}%`, top: i * 10, zIndex: 3 - i,
                    transform: `rotate(${i === 0 ? -1 : i === 1 ? 2 : 4}deg)`,
                    filter: "drop-shadow(0 18px 26px rgba(0,0,0,.6))",
                  }}>
                    <CardVisual design={designForUserCard(c.data)} bank={c.data.bank} name={c.data.name}
                      network={c.data.network} type={c.data.type} last4={c.data.last4}
                      hideDetails={!!ctx.settings.hideCardDetails} size="md" tilt={false} style={{ width: "100%" }} />
                  </span>
                ))}
              </button>
              <p className="mt-2 flex justify-center">
                <span className={`${chipCls} ref-verified px-3.5 py-1.5`}>
                  <Check size={14} /> {inactiveCount > 0
                    ? ctx.t("cardsInactive").replace("{n}", String(inactiveCount))
                    : ctx.t("allCardsActive")}
                </span>
              </p>
            </>
          )}
        </section>

        <section aria-label={ctx.t("savingsOverview")} className="ref-panel panel-pad">
          <div className="mb-1 flex items-center justify-between gap-2">
            <h2 className="text-lg font-bold text-[var(--text)]">{ctx.t("savingsOverview")}</h2>
            <select aria-label={ctx.t("savingsOverview")} value={savingsRange}
              onChange={(e) => setSavingsRange(Number(e.target.value) === 12 ? 12 : 6)}
              className="min-h-11 rounded-full border border-[var(--border-strong)]/40 bg-transparent px-3 text-sm font-medium text-[var(--text)]">
              <option value={6}>{ctx.t("last6Months")}</option>
              <option value={12}>{ctx.t("last12Months")}</option>
            </select>
          </div>
          <p className="flex flex-wrap items-baseline gap-2.5">
            <span className="text-[32px] font-bold tabular-nums text-[var(--text)]">{money(series.total, ctx.cur, ctx.hideBal)}</span>
            {series.changePct !== null && (
              <span className={`text-sm font-bold ${series.changePct >= 0 ? "text-[var(--good)]" : "text-[var(--bad)]"}`}>
                {series.changePct >= 0 ? "↑" : "↓"} {Math.abs(series.changePct)}%
              </span>
            )}
          </p>
          <p className="text-sm text-[var(--dim)]">{ctx.t("totalSavings")}</p>
          {totalSaved > 0
            ? <Suspense fallback={<ChartFallback />}><MonthlyLine data={monthly} cur={ctx.cur} hideBal={ctx.hideBal} /></Suspense>
            : <p className="py-8 text-center text-sm text-[var(--dim)]">{ctx.t("savingsEmpty")}</p>}
        </section>

        <section aria-label={ctx.t("recommendedOffer")} className="ref-panel relative overflow-hidden p-5">
          <div aria-hidden className="pointer-events-none absolute -bottom-10 -right-10 h-44 w-44 rounded-full"
            style={{ background: "radial-gradient(closest-side, rgba(250,250,248,.10), transparent)" }} />
          <div className="relative mb-3 flex items-center justify-between">
            <h2 className="text-lg font-bold text-[var(--text)]">{ctx.t("recommendedOffer")}</h2>
            <button type="button" className="flex min-h-11 items-center gap-1 text-sm font-semibold text-[var(--accent)]"
              onClick={() => recommended ? ctx.goViewOffer(recommended) : ctx.goView("allOffers")}>
              {ctx.t("viewDeal")} <ArrowRight size={16} />
            </button>
          </div>
          {recommended ? (
            <div className="relative">
              <div className="flex items-start gap-4">
                <span className="flex shrink-0 flex-col items-start gap-2">
                  <BrandSticker name={recommended.merchant} kind="merchant" brands={ctx.brands} size="xl" />
                  <BankLogo name={recommended.issuer} brands={ctx.brands} size="sm" />
                </span>
                <div className="min-w-0 flex-1">
                  <span className="sr-only">{recommended.merchant}</span>
                  <p className="mt-0.5 text-[15px] font-semibold leading-snug text-[var(--text)]">{recommended.title}</p>
                  <p className="mt-2"><span className="brand-discount-badge">{offerValue(recommended as unknown as D)}</span>
                    <span className={`${chipCls} ml-2 bg-[var(--surface2)] text-[var(--dim)]`}>{recommended.channel === "offline" || recommended.offlineOnly ? "Offline" : recommended.channel === "online" || recommended.onlineOnly ? "Online" : "Online / offline"}</span></p>
                  <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-[var(--dim)]">
                    <span className="flex items-center gap-1.5"><CreditCard size={14} /> {recommended.eligibleCards || ctx.t("anyCard")}</span>
                    <span className="flex items-center gap-1.5"><CalendarDays size={14} />
                      {recommended.validTill
                        ? ctx.t("tillDate").replace("{date}", new Date(`${recommended.validTill}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short" }))
                        : "No end date stated"}
                    </span>
                  </p>
                </div>
              </div>
              <a href={recommended.sourceUrl} target="_blank" rel="noreferrer"
                className={`${btnPrimary} mt-4 min-h-11 px-7`}>
                {ctx.t("shopNow")} <ArrowRight size={16} />
              </a>
              <p className="mt-2.5 text-xs text-[var(--dim)]">
                {recommended.issuer} · Last verified {fmtDate(recommended.lastVerified)} · re-check official page before paying.
              </p>
            </div>
          ) : ctx.catalogueLoading ? (
            <div className="skeleton relative h-28 rounded-2xl" aria-label="Loading verified offers" />
          ) : (
            <p className="relative py-6 text-sm text-[var(--dim)]">{ctx.t("noRecommended")}</p>
          )}
        </section>
      </div>

      {/* Bottom row: Best Deals + Quick Tools */}
      <div className="grid gap-4 xl:grid-cols-[2fr_1fr]">
        <section aria-label={ctx.t("bestDealsForYou")}>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-lg font-bold text-[var(--text)]">
              <Flame size={20} className="text-[var(--accent)]" /> {ctx.t("bestDealsForYou")}
            </h2>
            <button type="button" className="flex min-h-11 items-center gap-1 text-sm font-semibold text-[var(--accent)]" onClick={() => ctx.goView("allOffers")}>
              {ctx.t("viewAll")} <ArrowRight size={16} />
            </button>
          </div>
          {bestDeals.length === 0
            ? ctx.catalogueLoading
              ? <div className="skeleton h-36 rounded-[var(--radius)]" aria-label="Loading verified offers" />
              : <p className="ref-panel panel-pad text-sm text-[var(--dim)]">{ctx.t("noRecommended")}</p>
            : (
              <div className="no-scrollbar -mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1 xl:mx-0 xl:grid xl:grid-cols-3 xl:overflow-visible xl:px-0">
                {bestDeals.map((o, i) => (
                  <article key={o.id} style={stagger(i)} className="ref-panel ref-tile anim-stagger w-[78%] shrink-0 snap-start p-4 sm:w-[46%] xl:w-auto">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="shrink-0"><BrandSticker name={o.merchant} kind="merchant" brands={ctx.brands} size="sm" /></span>
                      <h3 className="merchant-heading sr-only">{o.merchant}</h3>
                    </div>
                    <p className="mt-2.5 line-clamp-2 min-h-[44px] text-[15px] font-semibold leading-snug text-[var(--text)]">{o.title}</p>
                    <p className="mt-2 flex flex-wrap items-center gap-2 text-xs text-[var(--dim)]"><BankLogo name={o.issuer} brands={ctx.brands} size="sm" /><span className="min-w-0 break-words">{o.eligibleCards}</span>{o.minSpend != null ? <span>Min {money(o.minSpend, ctx.cur)}</span> : <span>Min spend not stated</span>}<span>{o.channel === "offline" || o.offlineOnly ? "Offline" : o.channel === "online" || o.onlineOnly ? "Online" : "Online / offline"}</span></p>
                    <div className="mt-3 flex flex-wrap items-center gap-1.5">
                      {o.validTill && (
                        <span className={`${chipCls} bg-[var(--surface2)] text-[var(--dim)]`}>
                          {ctx.t("tillDate").replace("{date}", new Date(`${o.validTill}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short" }))}
                        </span>
                      )}
                      <button type="button" onClick={() => ctx.goViewOffer(o)} aria-label={`View ${o.merchant} deal`}
                        className="ml-auto flex min-h-11 items-center gap-1 rounded-full border border-[var(--border-strong)]/40 px-3 text-sm font-bold text-[var(--accent)] transition hover:border-[var(--border-strong)]">
                        {ctx.t("viewDeal")} <ChevronRight size={18} />
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}
        </section>

        <section aria-label={ctx.t("quickTools")} className="quick-tools ref-panel panel-pad">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-lg font-bold text-[var(--text)]">{ctx.t("quickTools")}</h2>
          </div>
          <div className="quick-tools-grid grid grid-cols-3 gap-2 sm:grid-cols-5 xl:grid-cols-2 2xl:grid-cols-4">
            {([
              ["finder", ctx.t("bestCardFinder"), <Search key="i" size={20} />, "var(--text)"],
              ["emi", ctx.t("emiCalculator"), <Calculator key="i" size={20} />, "var(--text)"],
              ["points", ctx.t("rewardPointsCalc"), <Coins key="i" size={20} />, "var(--accent)"],
            ] as [NavTarget, string, ReactNode, string][]).map(([target, label, icon, color]) => (
              <button key={target} type="button" onClick={() => ctx.goView(target)}
                className="quick-tool-tile flex min-h-11 min-w-0 flex-col items-center gap-2 rounded-2xl px-1 py-3 text-center transition hover:bg-[var(--surface2)]">
                <span className="quick-tool-icon flex h-12 w-12 items-center justify-center rounded-full sm:h-14 sm:w-14"
                  style={{ color, background: "var(--surface2)", boxShadow: "inset 0 0 0 1px var(--border)" }}>{icon}</span>
                <span className="text-xs font-semibold leading-tight text-[var(--text)]">{label}</span>
              </button>
            ))}
            <button type="button" onClick={() => ctx.openForm("wallet")}
              className="quick-tool-tile flex min-h-11 min-w-0 flex-col items-center gap-2 rounded-2xl px-1 py-3 text-center transition hover:bg-[var(--surface2)]">
              <span className="quick-tool-icon flex h-12 w-12 items-center justify-center rounded-full sm:h-14 sm:w-14"
                style={{ color: "var(--text)", background: "var(--surface2)", boxShadow: "inset 0 0 0 1px var(--border)" }}><Gift size={20} /></span>
              <span className="text-xs font-semibold leading-tight text-[var(--text)]">{ctx.t("addGiftCardTool")}</span>
            </button>
            <button type="button" onClick={() => ctx.goView("offerAssistant")} aria-label={ctx.t("aiAssistantOpen")}
              className="ai-entry-quicktools quick-tool-tile flex min-h-11 min-w-0 flex-col items-center gap-2 rounded-2xl px-1 py-3 text-center transition hover:bg-[var(--surface2)]">
              <span className="quick-tool-icon flex h-12 w-12 items-center justify-center rounded-full sm:h-14 sm:w-14"
                style={{ color: "var(--accent)", background: "var(--surface2)", boxShadow: "inset 0 0 0 1px var(--border)" }}><Sparkles size={20} /></span>
              <span className="text-xs font-semibold leading-tight text-[var(--text)]">{ctx.t("aiAddOffer")}</span>
            </button>
          </div>
        </section>
      </div>

      {/* Expiring strip + honest free-plan pill (no fake premium) */}
      <div className="expiry-tools-row flex flex-col items-stretch gap-3 sm:flex-row sm:flex-wrap">
        <section aria-label={ctx.t("expiringSoon")} className="ref-expiring flex min-h-11 min-w-0 flex-1 flex-wrap items-center gap-2.5 px-5 py-3">
          <Zap size={18} className="shrink-0 text-[var(--accent)]" />
          <p className="min-w-0 flex-1 basis-48 text-sm font-medium text-[var(--text)]">
            {expCounts.total > 0
              ? ctx.t(expCounts.total === 1 ? "expiringSoonStripOne" : "expiringSoonStrip").replace("{text}", expText)
              : ctx.t("expiringAllClear")}
          </p>
          <button type="button" onClick={() => ctx.go(expCounts.offers > 0 ? "offers" : "wallet")}
            className="flex min-h-11 shrink-0 items-center gap-1 text-sm font-bold text-[var(--accent)]">
            {ctx.t("viewDetails")} <ArrowRight size={16} />
          </button>
        </section>
        <button type="button" onClick={() => ctx.goView("finder")}
          className="explore-tools-btn flex min-h-11 shrink-0 items-center justify-center gap-2.5 rounded-2xl border border-[var(--border-strong)]/55 px-6 py-3 text-sm font-bold text-[var(--text)] transition hover:border-[var(--border-strong)] sm:rounded-full"
          >
          <Crown size={18} className="text-[var(--accent)]" /> {ctx.t("exploreMoneyTools")} <ArrowRight size={16} />
        </button>
      </div>

      {expiring.length > 0 && (
        <section aria-label={ctx.t("expiring")}>
          <div className="no-scrollbar snap-row -mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1">
            {expiring.map((r, i) => {
              const name = r.data.merchant ?? r.data.brand;
              const badge = expiryBadge(r.data.expiry);
              return (
                <button key={r.id} type="button" onClick={() => ctx.go(r.kind === "offer" ? "offers" : "wallet")} style={stagger(i)}
                  className="card-gloss anim-stagger hover-lift relative w-56 shrink-0 overflow-hidden rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4 text-left text-[var(--text)] shadow-[0_18px_36px_-20px_rgba(0,0,0,0.85)]">
                  <span className="flex items-center justify-between gap-2"><BrandSticker name={String(name)} kind="merchant" brands={ctx.brands} size="sm" /><span className={`${chipCls} border border-[var(--border-strong)] text-[var(--dim)]`}>{badge.label}</span></span>
                  <span className="mt-1 block text-sm text-white/85">{r.kind === "offer" ? r.data.title : `${money(Number(r.data.balance ?? 0), ctx.cur, ctx.hideBal)} left`}</span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      <Reveal><CardIntelligence ctx={ctx} /></Reveal>
      <Reveal><CommandCentre ctx={ctx} /></Reveal>

      <section aria-label={ctx.t("recentActivity")} className={`${cardCls} panel-pad`}>
        <h2 className="section-title mb-2">{ctx.t("recentActivity")}</h2>
        {(() => {
          const activity = [
            ...ctx.savings.map((s) => ({
              id: `s-${s.id}`, when: s.data.date ?? s.updatedAt?.slice(0, 10) ?? "",
              title: `Saved ${money(Number(s.data.amount ?? 0), ctx.cur, ctx.hideBal)}${s.data.merchant ? ` at ${s.data.merchant}` : ""}`,
              sub: s.data.note || s.data.category || "Saving logged",
            })),
            ...[...ctx.cards, ...ctx.offers, ...ctx.wallet]
              .filter((r) => r.updatedAt)
              .map((r) => ({
                id: `r-${r.id}`, when: r.updatedAt.slice(0, 10),
                title: r.kind === "card" ? `${r.data.bank} ${r.data.name}` : r.kind === "offer" ? `${r.data.merchant} offer` : `${r.data.brand} ${r.data.kind2 === "gift" ? "gift card" : r.data.kind2 === "voucher" ? "voucher" : "coupon"}`,
                sub: "Updated in your wallet",
              })),
          ].sort((a, b) => b.when.localeCompare(a.when)).slice(0, 5);
          return activity.length === 0
            ? <p className="text-sm text-[var(--dim)]">Nothing yet — add a card or log your first saving and it will appear here.</p>
            : (
              <ul className="divide-y divide-[var(--border)]">
                {activity.map((a) => (
                  <li key={a.id} className="flex items-center justify-between gap-3 py-2.5">
                    <span className="min-w-0">
                      <span className="block truncate font-medium text-[var(--text)]">{a.title}</span>
                      <span className="block truncate text-sm text-[var(--dim)]">{a.sub}</span>
                    </span>
                    <span className="shrink-0 text-xs text-[var(--dim)]">{a.when ? fmtDate(a.when) : ""}</span>
                  </li>
                ))}
              </ul>
            );
        })()}
      </section>

      <Reveal><OnboardingChecklist ctx={ctx} /></Reveal>

    </div>
  );
}

/* --------------------------------------------------------- best card finder */
/**
 * Best Card Finder: ranks every real way to pay (your active cards +
 * verified catalogue offers, gift cards and coupons in your wallet) via
 * rankPaymentOptions. Guaranteed vs estimated savings are labelled;
 * nothing is invented — reward values use only rates you entered.
 */
function OnboardingChecklist({ ctx }: { ctx: AppCtx }) {
  if (ctx.settings.checklistDismissed) return null;
  const steps = [
    { done: ctx.cards.length > 0, label: "Add your first card (last 4 only)", action: () => ctx.openForm("card") },
    { done: ctx.cards.length > 0, label: "Or add sample / popular cards in one tap", action: () => ctx.go("cards") },
    { done: ctx.offers.length > 0, label: "Save a verified offer for your card", action: () => ctx.go("offers") },
    { done: ctx.wallet.length > 0, label: "Add a gift card or coupon", action: () => ctx.go("wallet") },
    { done: ctx.savings.length > 0, label: "Log your first saving", action: () => ctx.go("offers") },
  ];
  const doneCount = steps.filter((s) => s.done).length;
  if (doneCount === steps.length) return null;
  return (
    <section aria-label="Getting started checklist" className={`${cardCls} panel-pad`}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-bold text-[var(--text)]">Getting started · {doneCount}/{steps.length}</h2>
        <button type="button" className="text-sm font-semibold text-[var(--dim)]"
          onClick={() => ctx.patchSettings({ checklistDismissed: true })}>Dismiss</button>
      </div>
      <div className="mt-2"><Progress value={doneCount} max={steps.length} color="var(--good)" /></div>
      <ul className="mt-3 space-y-2">
        {steps.map((step) => (
          <li key={step.label}>
            <button type="button" disabled={step.done} onClick={step.action}
              className="flex w-full items-center gap-3 rounded-2xl bg-[var(--surface2)] px-4 py-3 text-left disabled:opacity-70">
              <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${step.done ? "bg-[var(--good)] text-white" : "border-2 border-[var(--border)] text-transparent"}`}>
                <Check size={14} />
              </span>
              <span className={step.done ? "text-[var(--dim)] line-through" : "font-medium text-[var(--text)]"}>{step.label}</span>
              {!step.done && <ChevronRight size={18} className="ml-auto text-[var(--dim)]" />}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** PWA install prompt: uses beforeinstallprompt when the browser offers it. */
export function InstallAppRow({ ctx }: { ctx: AppCtx }) {
  const [deferred, setDeferred] = useState<any>(null);
  const [installed, setInstalled] = useState(
    () => window.matchMedia?.("(display-mode: standalone)").matches || (navigator as any).standalone === true,
  );
  useEffect(() => {
    const onPrompt = (e: Event) => { e.preventDefault(); setDeferred(e); };
    const onInstalled = () => { setInstalled(true); setDeferred(null); };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);
  if (installed) {
    return <Row title="App installed" sub="You're using the installed app — it works offline too" />;
  }
  return (
    <Row title="Install app" sub={deferred ? "Add to your home screen for offline use" : "In your browser menu, choose “Add to Home screen” / “Install app”"}
      right={deferred ? (
        <button type="button" className={btnPrimary} onClick={async () => {
          await deferred.prompt();
          const choice = await deferred.userChoice?.catch(() => null);
          if (choice?.outcome === "accepted") ctx.toast("Installing My Card Offers…");
          setDeferred(null);
        }}><Download size={16} /> Install</button>
      ) : undefined} />
  );
}

/* ------------------------------------------------------------------- cards */
function Notifications({ ctx, onClose }: { ctx: AppCtx; onClose: () => void }) {
  const readIds: string[] = ctx.settings.readReminderIds ?? [];
  const markRead = (ids: string[]) =>
    ctx.patchSettings({ readReminderIds: [...new Set([...readIds, ...ids])].slice(-200) });
  return (
    <Sheet title="Reminders" onClose={onClose}>
      <p className="mb-3 text-sm text-[var(--dim)]">
        Generated from your real wallet — expiring offers (including personal AI offers), gift cards, card expiry, bill due dates and community moderation updates.
        Expiry reminders use your {Number(ctx.settings.reminders?.daysBefore ?? 3)}-day reminder window (Profile → Reminders); Home's expiring strip uses 7 days, so counts differ by window, never by rule.
        They appear when you open the app; enable browser notifications in Profile for alerts while it's open in the background.
      </p>
      <div className="mb-4"><WatchlistSection ctx={ctx} compact /></div>
      <div className="mb-3 flex justify-end">
        <button type="button" className={btnGhost} onClick={() => markRead(ctx.reminders.map((r) => r.id))}>Mark all read</button>
      </div>
      {ctx.reminders.length === 0 && <Empty icon={<Bell size={24} />} title="All quiet" sub="Nothing expires or falls due within your reminder window." />}
      <div className="divide-y divide-[var(--border)]">
        {ctx.reminders.map((n) => {
          const read = readIds.includes(n.id);
          return (
            <button key={n.id} type="button" className="flex w-full gap-3 py-3 text-left"
              onClick={() => { markRead([n.id]); ctx.go(n.tab); onClose(); }}>
              <span className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${read ? "bg-[var(--border)]" : "bg-[var(--accent)]"}`} />
              <span className="min-w-0 flex-1">
                <span className={`block ${read ? "text-[var(--dim)]" : "font-bold text-[var(--text)]"}`}>{n.title}</span>
                <span className="block text-sm text-[var(--dim)]">{n.body}</span>
                <span className="block text-xs text-[var(--dim)]">{fmtDate(n.date)}</span>
              </span>
            </button>
          );
        })}
      </div>
    </Sheet>
  );
}

/**
 * Command palette (Phase 3): Cmd/Ctrl-K overlay evolving global search —
 * actions + instant results across banks/cards/merchants/offers/coupons/
 * gift/benefits/categories, recent searches, suggestions, full keyboard
 * navigation. Index is built on open, never at app start.
 */
function CommandPalette({ ctx, onClose, onAction, onOpenCard }: {
  ctx: AppCtx; onClose: () => void;
  onAction: (actionId: string) => void;
  onOpenCard: (cardId: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const recent = ctx.prefs.recentSearches;
  const index = useMemo(() => buildSearchIndex({
    cards: ctx.cards, savedOffers: ctx.offers, wallet: ctx.wallet,
    catalogue: ctx.allCatalogue.filter((o) => isCatalogueLive(o)),
    catalogCards: CARD_CATALOG,
    banks: [...new Set([...CATALOG_BANKS.map((b) => b.name), ...ctx.allCatalogue.map((o) => o.issuer)])],
    categories: [...CATEGORIES, ...SMART_CATEGORIES],
    hideCardDetails: !!ctx.settings.hideCardDetails,
  }), [ctx.cards, ctx.offers, ctx.wallet, ctx.allCatalogue, ctx.settings.hideCardDetails]);
  const actions = filterPaletteActions(query, (a) => ctx.t(a.labelKey));
  const results = searchIndex(index, query, 18);
  const suggestions = searchSuggestions(index, ctx.prefs.favouriteMerchants);

  type Item =
    | { kind: "action"; id: string; title: string; sub: string }
    | { kind: "result"; id: string; title: string; sub: string; target: string; recordId?: string; entryKind: string };
  const items: Item[] = [
    ...actions.map((a): Item => ({
      kind: "action", id: `action-${a.id}`, title: ctx.t(a.labelKey), sub: "Action",
    })),
    ...results.map((r): Item => ({
      kind: "result", id: `result-${r.kind}-${r.id}`, title: r.title, sub: r.sub,
      target: r.target, recordId: r.recordId, entryKind: r.kind,
    })),
  ];
  useEffect(() => { setActive(0); }, [query]);
  useEffect(() => { inputRef.current?.focus(); }, []);
  // Esc must close even after clicking a recent/suggestion chip (focus
  // leaves the input, so the input's own key handler never sees it).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { e.preventDefault(); onClose(); } };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose]);
  useEffect(() => {
    listRef.current?.querySelector(`[data-idx="${active}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }, [active]);

  const commitSearch = () => {
    if (query.trim()) ctx.patchPrefs({ recentSearches: pushRecentSearch(recent, query) });
  };
  const run = (item: Item) => {
    commitSearch();
    keyActionFeedback("select");
    if (item.kind === "action") {
      onAction(item.id.replace("action-", ""));
    } else if (item.entryKind === "card" && item.recordId) {
      onOpenCard(item.recordId);
    } else {
      ctx.goView(item.target as NavTarget);
    }
    onClose();
  };
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((a) => Math.min(items.length - 1, a + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => Math.max(0, a - 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      const item = items[active];
      if (item) run(item);
      else commitSearch();
    } else if (e.key === "Escape") {
      e.preventDefault();
      onClose();
    }
  };

  return (
    <div className="palette-backdrop anim-backdrop fixed inset-0 z-[65] flex items-start justify-center bg-black/60 px-3 pt-[8dvh] backdrop-blur-[3px]"
      role="dialog" aria-modal="true" aria-label={ctx.t("searchEverything")}
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="palette-panel w-full max-w-xl overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[var(--bg)] shadow-2xl">
        <div className="relative border-b border-[var(--border)]">
          <Command size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-[var(--accent)]" />
          <input ref={inputRef} value={query} onChange={(e) => setQuery(e.target.value)}
            onKeyDown={onKeyDown}
            role="combobox" aria-expanded={items.length > 0} aria-controls="palette-listbox"
            aria-activedescendant={items[active] ? `palette-${items[active]!.id}` : undefined}
            aria-label={ctx.t("searchEverything")} placeholder={ctx.t("searchEverything")}
            className="w-full bg-transparent py-4 pl-12 pr-16 text-[16px] text-[var(--text)] outline-none placeholder:text-[var(--dim)]/70" />
          <kbd aria-hidden className="absolute right-4 top-1/2 -translate-y-1/2 rounded-md border border-[var(--border)] px-1.5 py-0.5 text-[11px] font-semibold text-[var(--dim)]">esc</kbd>
        </div>
        {!query.trim() && (recent.length > 0 || suggestions.length > 0) && (
          <div className="space-y-3 border-b border-[var(--border)] px-4 py-3">
            {recent.length > 0 && (
              <div>
                <p className={labelCls}>{ctx.t("recentSearches")}</p>
                <div className="flex flex-wrap gap-2">
                  {recent.map((r) => (
                    <button key={r} type="button" className={`${btnGhost} min-h-11`} onClick={() => { setQuery(r); inputRef.current?.focus(); }}>{r}</button>
                  ))}
                  <button type="button" className="min-h-11 px-2 text-sm font-semibold text-[var(--dim)]"
                    onClick={() => ctx.patchPrefs({ recentSearches: [] })}>Clear</button>
                </div>
              </div>
            )}
            {suggestions.length > 0 && (
              <div>
                <p className={labelCls}>{ctx.t("suggestionsLabel")}</p>
                <div className="flex flex-wrap gap-2">
                  {suggestions.map((s) => (
                    <button key={s} type="button" className={`${btnGhost} min-h-11`} onClick={() => { setQuery(s); inputRef.current?.focus(); }}>{s}</button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
        <div ref={listRef} id="palette-listbox" role="listbox" aria-label={ctx.t("searchEverything")}
          className="max-h-[52dvh] overflow-y-auto p-2">
          {items.length === 0 && (
            <Empty icon={<Search size={24} />} title="No matches"
              sub={`Nothing matches “${query}” in your wallet, the verified catalogue or actions.`} />
          )}
          {items.map((item, i) => (
            <button key={item.id} type="button" id={`palette-${item.id}`} data-idx={i}
              role="option" aria-selected={i === active}
              className="palette-item brand-row flex min-h-11 w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left"
              onMouseEnter={() => setActive(i)}
              onClick={() => run(item)}>
              {item.kind === "result" && ["merchant", "gift", "coupon", "offer", "saved-offer"].includes(item.entryKind)
                ? <BrandBadge name={item.title.split(" — ")[0]} kind="merchant" brands={ctx.brands} showName={false} />
                : item.kind === "result" && item.entryKind === "bank"
                  ? <BankLogo name={item.title} brands={ctx.brands} size="sm" />
                  : item.kind === "result" && (item.entryKind === "card" || item.entryKind === "catalog-card")
                    ? <BankLogo name={item.title} brands={ctx.brands} size="sm" />
                    : (
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[var(--border-strong)]/35 text-[var(--accent)]">
                        {item.kind === "action" ? <Zap size={16} />
                          : item.entryKind === "benefit" ? <Star size={16} />
                          : <Search size={16} />}
                      </span>
                    )}
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium text-[var(--text)]">{item.title}</span>
                <span className="block truncate text-[13px] text-[var(--dim)]">{item.sub}</span>
              </span>
              {i === active && <ArrowRight size={16} className="shrink-0 text-[var(--accent)]" aria-hidden />}
            </button>
          ))}
        </div>
        <p className="border-t border-[var(--border)] px-4 py-2.5 text-[11px] text-[var(--dim)]">
          ↑↓ navigate · Enter open · Esc close
        </p>
      </div>
    </div>
  );
}

/* ------------------------------------------------------- checkout + used */
function Checkout({ items, startId, ctx, onClose }: { items: Rec[]; startId: string; ctx: AppCtx; onClose: () => void }) {
  const [index, setIndex] = useState(Math.max(0, items.findIndex((i) => i.id === startId)));
  const touchX = useRef<number | null>(null);
  const safeIndex = Math.min(index, Math.max(0, items.length - 1));
  const item = items[safeIndex];
  if (!item) return null;
  const d = item.data;
  return (
    <div className="checkout-screen fixed inset-0 z-[60] flex flex-col bg-white text-neutral-900" role="dialog" aria-modal="true" aria-label="Show at checkout"
      onTouchStart={(e) => { touchX.current = e.touches[0]?.clientX ?? null; }}
      onTouchEnd={(e) => {
        if (touchX.current == null) return;
        const dx = (e.changedTouches[0]?.clientX ?? touchX.current) - touchX.current;
        if (dx < -60) setIndex(Math.min(items.length - 1, safeIndex + 1));
        if (dx > 60) setIndex(Math.max(0, safeIndex - 1));
        touchX.current = null;
      }}>
      <div className="flex items-center justify-between p-4 pt-safe">
        <button type="button" aria-label="Close checkout view" onClick={onClose} className="rounded-full bg-neutral-100 p-2.5"><X size={20} /></button>
        <p className="font-bold">{d.brand}</p>
        <span className="text-sm text-neutral-500">{safeIndex + 1} / {items.length}</span>
      </div>
      <div className="flex flex-1 flex-col items-center justify-center gap-4 px-6">
        <BrandHero name={String(d.brand)} kind="merchant" brands={ctx.brands} subtitle={d.kind2 === "gift" ? "Gift card" : d.kind2 === "voucher" ? "Voucher" : "Coupon"} />
        <p className="font-display text-[30px] font-semibold">{money(Number(d.balance ?? 0), ctx.cur)} <span className="text-base font-medium text-neutral-500">balance</span></p>
        <Codes code={String(d.code ?? "")} />
        {d.pin && <p className="font-mono text-lg">PIN {d.pin}</p>}
        <p className="flex items-center gap-2 rounded-full bg-amber-100 px-4 py-2 text-sm font-medium text-amber-800">
          <Sun size={16} /> Tip: turn screen brightness to full for easy scanning.
        </p>
      </div>
      <div className="flex items-center justify-between gap-3 p-4 pb-safe">
        <button type="button" aria-label="Previous card" className="rounded-full bg-neutral-100 p-3 disabled:opacity-40" disabled={safeIndex === 0} onClick={() => setIndex(safeIndex - 1)}><ChevronLeft size={20} /></button>
        <button type="button" className="flex-1 rounded-full bg-neutral-900 py-3.5 font-bold text-white"
          onClick={() => {
            const remaining = Number(d.balance ?? 0);
            ctx.save("wallet", item.id, { ...d, balance: 0, status: "used",
              usageHistory: remaining > 0 ? [...(Array.isArray(d.usageHistory) ? d.usageHistory : []), { date: todayISO(), amount: remaining, note: "Marked used at checkout" }] : d.usageHistory });
            const saving = remaining > 0 ? walletUseSaving(d, remaining) : 0;
            if (saving > 0) {
              ctx.save("saving", uid("saving"), {
                amount: saving, merchant: d.brand, category: d.category, cardId: "", offerId: "",
                walletId: item.id, date: todayISO(), note: d.kind2 === "gift" ? "Gift card spent (purchase discount realised)" : d.kind2 === "voucher" ? "Voucher used" : "Coupon used",
              });
            }
            ctx.toast(`${d.brand} marked as used`);
            onClose();
          }}>
          Mark as used
        </button>
        <button type="button" aria-label="Next card" className="rounded-full bg-neutral-100 p-3 disabled:opacity-40" disabled={safeIndex === items.length - 1} onClick={() => setIndex(safeIndex + 1)}><ChevronRight size={20} /></button>
      </div>
      <p className="pb-3 text-center text-xs text-neutral-400">Swipe to switch cards</p>
    </div>
  );
}

function MarkUsed({ rec, ctx, onClose }: { rec: Rec; ctx: AppCtx; onClose: () => void }) {
  const [spend, setSpend] = useState("");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [keepActive, setKeepActive] = useState<boolean>(rec.data.reusable ?? false);
  const estimated = spend ? offerBenefit(rec.data, Number(spend) || 0).value : 0;
  return (
    <Sheet title={`Log ${rec.data.merchant} offer use`} onClose={onClose}>
      <form className="space-y-4" onSubmit={(e) => {
        e.preventDefault();
        if ((spend.trim() !== "" && !(Number(spend) >= 0))
          || (amount.trim() !== "" && !(Number(amount) >= 0))) {
          ctx.toast("Amounts can't be negative."); return;
        }
        const amt = Number(amount) || estimated || 0;
        ctx.save("offer", rec.id, { ...rec.data, status: keepActive ? "active" : "used", reusable: keepActive });
        ctx.save("saving", uid("saving"), {
          amount: amt, merchant: rec.data.merchant, category: rec.data.category,
          cardId: (rec.data.cardIds ?? [])[0] ?? "", offerId: rec.id, date: todayISO(), note,
        });
        ctx.toast(`Saved ${money(amt, ctx.cur)} with ${rec.data.merchant}`);
        onClose();
      }}>
        <Field label="What did you spend? (₹, optional — estimates your saving)">
          <input aria-label="Spend amount" type="number" min={0} className={inputCls} value={spend} onChange={(e) => setSpend(e.target.value)} placeholder="e.g. 7500" />
        </Field>
        {estimated > 0 && <p className="text-sm text-[var(--dim)]">Estimated saving from the offer terms: <strong className="text-[var(--good)]">{money(estimated, ctx.cur)}</strong></p>}
        <Field label="Actual saving (₹, blank = use estimate)">
          <input aria-label="Savings amount" type="number" min={0} className={inputCls} value={amount} onChange={(e) => setAmount(e.target.value)} placeholder={estimated ? String(estimated) : "0"} />
        </Field>
        <Field label="Note (optional)">
          <input aria-label="Note" className={inputCls} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Friday dinner" />
        </Field>
        <label className="flex items-center gap-2 text-sm font-medium text-[var(--text)]">
          <input type="checkbox" className="h-5 w-5 accent-[var(--accent)]" checked={keepActive} onChange={(e) => setKeepActive(e.target.checked)} />
          Keep offer active (reusable until expiry)
        </label>
        <button type="submit" className={`${btnPrimary} w-full`}><Check size={16} /> Log use & savings</button>
      </form>
    </Sheet>
  );
}

/* ------------------------------------------------- card design preview */
/** Review page: every catalog card rendered from its design config,
 *  grouped by bank. Reachable from Profile → Privacy, or #card-design-preview. */
export function CardDesignPreview({ ctx }: { ctx: AppCtx }) {
  const byBank = new Map<string, CatalogCard[]>();
  for (const card of CARD_CATALOG) {
    const list = byBank.get(card.bank) ?? [];
    list.push(card);
    byBank.set(card.bank, list);
  }
  const hand = CARD_CATALOG.filter((c) => designForCatalogCard(c).source === "hand").length;
  return (
    <div className="space-y-6">
      <p className="text-sm leading-relaxed text-[var(--dim)]">
        All {CARD_CATALOG.length} catalog cards, rendered in code from their design configs —
        {hand} hand-matched to the real colour scheme, the rest auto-generated from bank
        brand colour + tier. No card images or bank logos are used.
      </p>
      <p className="text-xs italic text-[var(--dim)]">{ctx.t("illustrativeNote")}</p>
      {[...byBank.entries()].map(([bank, cards]) => (
        <section key={bank} aria-label={`${bank} card designs`}>
          <h3 className="font-display mb-3 border-b border-[var(--border)] pb-2 text-lg font-semibold text-[var(--text)]">
            {bank} <span className="text-sm font-normal text-[var(--dim)]">· {cards.length} card{cards.length > 1 ? "s" : ""}</span>
          </h3>
          <div className="grid gap-5 sm:grid-cols-2">
            {cards.map((card) => {
              const design = designForCatalogCard(card);
              return (
                <figure key={card.id} className="design-thumb m-0 min-w-0">
                  <CardVisual design={design} bank={card.bank} name={card.name}
                    network={card.networks[0] ?? "Visa"} type={card.type}
                    last4="1234" expiry="12/28" size="md" style={{ width: "100%" }} />
                  <figcaption className="mt-2 space-y-0.5 text-[13px] text-[var(--dim)]">
                    <strong className="block text-sm text-[var(--text)]">{card.bank} {card.name}</strong>
                    <span className="block">{card.type} · {card.networks.join(" / ")} · {card.tier}{card.placeholder ? " · generic tier (not a named card)" : ""}</span>
                    <span className="block text-[var(--accent)]">
                      {design.source === "hand" ? "Hand-matched" : "Auto-generated"} — {design.note}
                    </span>
                    <span className="block text-[11.5px] opacity-75">
                      {design.texture} · {design.pattern} pattern · {design.layout} · chip {design.chipStyle} · {design.primaryColor} → {design.secondaryColor}
                    </span>
                  </figcaption>
                </figure>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}

/* --------------------------------------------------------- profile/settings */
export function download(name: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement("a");
  a.href = url; a.download = name; a.click();
  URL.revokeObjectURL(url);
}

/* ------------------------------------------------------------------- help */
function Onboarding({ onStart, onLoadDemo, onAuth, onGoogle, returning, initialStep, initialAuthMode, catalogue = [], theme = "dark", onToggleTheme, language = "en", onToggleLanguage }: {
  onStart: (name: string) => void; onLoadDemo: () => void;
  onAuth: (mode: "login" | "register", email: string, password: string, name: string, localOnly: boolean) => Promise<string | null>;
  onGoogle: () => Promise<string | null>;
  returning?: boolean;
  catalogue?: CatalogueOffer[];
  /** Landing CTAs land directly on the auth/guest step. */
  initialStep?: number;
  initialAuthMode?: "guest" | "login" | "register";
  theme?: "dark" | "light"; onToggleTheme?: () => void;
  language?: "en" | "hi"; onToggleLanguage?: () => void;
}) {
  const [step, setStep] = useState(returning ? 3 : initialStep ?? 0);
  const [name, setName] = useState("");
  const [authMode, setAuthMode] = useState<"guest" | "login" | "register">(initialAuthMode ?? "login");
  useEffect(() => { const prev = document.title; document.title = "Sign in — My Card Offers"; return () => { document.title = prev; }; }, []);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authError, setAuthError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<{ name?: string; email?: string; password?: string }>({});
  const [busy, setBusy] = useState(false);
  const [localOnly, setLocalOnly] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  // Professional login: remember-me stores the EMAIL ONLY (never the
  // password) on this device; forgot-password uses Supabase reset when
  // configured and says so honestly when it is not.
  const [rememberMe, setRememberMe] = useState(() => { try { return !!localStorage.getItem("mco-remember-email"); } catch { return false; } });
  const [resetSent, setResetSent] = useState("");
  useEffect(() => {
    try { const saved = localStorage.getItem("mco-remember-email"); if (saved) setEmail(saved); } catch { /* private mode */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const liveStats = (() => {
    const live = liveCatalogueOffers(catalogue);
    return { offers: live.length, banks: canonicalIssuers(live.map((o) => o.issuer)).length,
      categories: new Set(live.map((o) => o.category)).size };
  })();
  const [capsLock, setCapsLock] = useState(false);
  // Creative login (Krish-approved preview, exact): shuffling wallet,
  // card signs itself from name/email, password dots light on the card.
  const [walletOrder, setWalletOrder] = useState([2, 1, 0]);
  const [tilt, setTilt] = useState("");
  const hi = language === "hi";
  const L = hi ? {
    eyebrow: "लाइव ऑफर", updated: "को अपडेट", h1: ["आपके", "ऑफर", "आपका", "इंतज़ार", "कर रहे हैं"],
    sub: <>कोई भी भारतीय बैंक कार्ड जोड़ें — <strong>सिर्फ़ आख़िरी 4 अंक</strong> — और उसके सारे ऑफर देखें।</>,
    expiryT: "समाप्ति अलर्ट", bestT: "सबसे अच्छा कार्ड मिला", bestS: "इस पेमेंट के लिए",
    hint: "ईमेल लिखें — कार्ड पर नाम अपने आप आएगा।", shuffle: "वॉलेट बदलें",
    trust: ["बैंक लॉगिन कभी नहीं", "सिर्फ़ आख़िरी 4 अंक सेव", "मुफ़्त · हिन्दी + English"],
    tabs: [["login", "लॉग इन"], ["register", "खाता बनाएँ"], ["guest", "गेस्ट"]] as const,
    titles: { login: ["वापस स्वागत है", "अपने कार्ड के ऑफर देखने के लिए साइन इन करें।", "साइन इन करें"],
      register: ["खाता बनाएँ", "एक मिनट। आपके कार्ड, आपके ऑफर, आपका पैसा।", "खाता बनाएँ"],
      guest: ["नमस्ते, गेस्ट", "बचत शुरू करने के लिए साइन-अप ज़रूरी नहीं।", "गेस्ट के रूप में जारी रखें"] },
    name: "आपका नाम", email: "ईमेल", password: "पासवर्ड", remember: "मुझे याद रखें", forgot: "पासवर्ड भूल गए?",
    guestT: "बिना खाते के देखें", or: "या", demoBtn: "डेमो वॉलेट लोड करें",
  } : {
    eyebrow: "live offers", updated: "Updated", h1: ["Your", "offers", "are", "waiting", "for you"],
    sub: <>Add any Indian bank card — <strong>last 4 digits only</strong> — and see every offer it already has.</>,
    expiryT: "Expiry alert", bestT: "Best card found", bestS: "For this payment",
    hint: "Type your email — the card signs itself.", shuffle: "Shuffle wallet",
    trust: ["No bank login, ever", "Only last 4 digits stored", "Free · Hindi + English"],
    tabs: [["login", "Log in"], ["register", "Create account"], ["guest", "Guest"]] as const,
    titles: { login: ["Welcome back", "Sign in to see offers matched to your cards.", "Sign in"],
      register: ["Create account", "One minute. Your cards, your offers, your money.", "Create account"],
      guest: ["Hello, guest", "No sign-up needed to start saving.", "Continue as guest"] },
    name: "Your name", email: "Email", password: "Password", remember: "Remember me", forgot: "Forgot password?",
    guestT: "Browse without an account", or: "Or", demoBtn: "Load demo wallet",
  };
  const soonestDays = (() => {
    const ds = liveCatalogueOffers(catalogue).map((o) => daysLeft(o.validTill)).filter((d) => d >= 0);
    return ds.length ? Math.min(...ds) : 3;
  })();
  // Unique login: live card preview mirrors name/email as you type.
  const previewName = (name.trim() || email.split("@")[0]?.replace(/[._-]+/g, " ").trim() || (hi ? "आपका नाम" : "Your name"));
  const previewInitial = previewName.charAt(0).toUpperCase() || "M";
  const pwScore = [password.length >= 6, password.length >= 10, /[A-Z]/.test(password) && /[a-z]/.test(password), /[0-9]/.test(password) && /[^A-Za-z0-9]/.test(password)].filter(Boolean).length;
  const pwLabel = ["Too short", "Weak", "Okay", "Good", "Strong"][pwScore];
  const supabaseConfigured = isSupabaseConfigured;
  const slides = [
    { icon: <LayoutGrid size={44} />, title: "Every offer, one wallet", body: "Debit and credit card offers, gift cards and coupons — together at last, instead of scattered across bank apps and screenshots." },
    { icon: <BadgeCheck size={44} />, title: "Real, verified offers", body: `Offers from HDFC, SBI Card, ICICI, Axis, Kotak, Amex and RuPay, checked on official pages on ${fmtDate(latestCatalogueVerifiedOn())} — with source links, never invented.` },
    { icon: <Sparkles size={44} />, title: "Always pay with the best card", body: "Pick a category and amount; we rank your offers and card reward rates, respecting min-spend and caps." },
  ];
  if (step < 3) {
    const slide = slides[step]!;
    return (
      <div className="onboarding-shell mx-auto flex min-h-[80dvh] max-w-md flex-col items-center justify-center px-6 text-center lg:max-w-4xl lg:px-10">
        <div key={step} className="hero-panel cine-hero card-gloss anim-pop relative w-full overflow-hidden rounded-2xl px-6 pb-9 pt-11 lg:px-14 lg:pb-14 lg:pt-16">
          <span aria-hidden className="hero-glint absolute inset-0" />
          <span aria-hidden className="hero-sweep absolute inset-y-0 left-0 w-1/2" />
          <span aria-hidden className="anim-ring absolute -right-8 -top-12 h-40 w-40 rounded-full border border-[var(--border-strong)]/30" />
          <span aria-hidden className="anim-ring absolute -right-2 -top-6 h-24 w-24 rounded-full border border-white/15" />
          <span style={stagger(0)} className="anim-stagger anim-float relative mx-auto flex w-fit rounded-full border border-[var(--border-strong)]/50 bg-transparent p-5 text-white">{slide.icon}</span>
          <p style={stagger(1)} className="eyebrow anim-stagger relative mt-6 text-white">My Card Offers</p>
          <h1 className="font-display cine-title relative mt-2 text-[42px] font-semibold leading-[1.04] lg:text-[52px]"><Kinetic text={slide.title} /></h1>
          <p style={stagger(3)} className="anim-stagger relative mx-auto mt-3 max-w-xs text-[15px] leading-relaxed text-white/85 lg:max-w-xl lg:text-lg">{slide.body}</p>
          <div aria-hidden style={stagger(4)} className="float-card anim-stagger relative mx-auto mt-7 w-[248px] max-w-full rounded-2xl p-4 text-left">
            <span className="eyebrow block text-white">My Card Offers</span>
            <span className="mt-3 flex items-center justify-between">
              <span className="float-chip block h-7 w-10 rounded-md" />
              <span className="font-display text-[15px] font-semibold italic text-white">Indigo</span>
            </span>
            <span className="mt-3 block font-mono text-[12px] tracking-[.22em] text-white/85">•••• •••• •••• 2026</span>
          </div>
        </div>
        <Marquee />
        <div className="mt-8 flex gap-2" aria-label={`Step ${step + 1} of 3`}>
          {slides.map((_, i) => <span key={i} className={`dot-morph h-2 rounded-full ${i === step ? "w-8 bg-[var(--accent)]" : "w-2 bg-[var(--border)]"}`} />)}
        </div>
        <button type="button" style={stagger(4)} className={`${btnPrimary} anim-stagger mt-8 w-full`} onClick={() => setStep(step + 1)}>
          {step === 2 ? "Get started" : "Next"}
        </button>
        <button type="button" className="mt-3 font-semibold text-[var(--dim)]" onClick={() => setStep(3)}>Skip</button>
      </div>
    );
  }
  const tabOptions = [["login", "Log in"], ["register", "Create account"], ["guest", "Guest"]] as const;
  const walletCards = [
    { bank: "ICICI BANK", cls: "cl-ccard-white", badge: `${liveStats.offers} ${L.eyebrow}` },
    { bank: "AXIS BANK", cls: "cl-ccard-orange", badge: "12% off" },
    { bank: "HDFC BANK", cls: "cl-ccard-black", badge: `${liveStats.offers} ${L.eyebrow}` },
  ];
  const tickerItems = [`${liveStats.offers} live offers`, "No bank login, ever", "Last 4 digits only", "Hindi + English", `${liveStats.banks} banks & networks`, "Free forever"];
  return (
    <div className="creative-login pro-login-shell simple-login-shell fullscreen-login-shell onboarding-shell onboarding-auth">
      <div className="cl-ticker" aria-hidden="true"><div className="cl-ticker-track">
        {[...tickerItems, ...tickerItems].map((t, i) => <span key={i}>{t} <i>✦</i></span>)}
      </div></div>
      <div className="cl-shell">
        <section className="cl-hero simple-login-hero">
          <div className="cl-ghost" aria-hidden="true">OFFERS</div>
          <div className="cl-topbar">
            <div className="cl-brand"><span className="cl-brand-mark"><Wallet size={20} /></span>MY CARD OFFERS</div>
            <div className="cl-controls">
              <button type="button" className="cl-lang-btn" onClick={onToggleLanguage} aria-label="Switch language">
                <span className="cl-flag" aria-hidden="true"><svg viewBox="0 0 40 40"><defs><clipPath id="cl-flag-clip"><circle cx="20" cy="20" r="20" /></clipPath></defs><g clipPath="url(#cl-flag-clip)"><rect width="40" height="13.4" fill="#FF9933" /><rect y="13.4" width="40" height="13.2" fill="#ffffff" /><rect y="26.6" width="40" height="13.4" fill="#138808" /><circle cx="20" cy="20" r="5.4" fill="none" stroke="#000080" strokeWidth="1.6" /><circle cx="20" cy="20" r="1.3" fill="#000080" /><g stroke="#000080" strokeWidth="1"><path d="M20 14.6v10.8M14.6 20h10.8M16.2 16.2l7.6 7.6M23.8 16.2l-7.6 7.6" /></g></g></svg></span>
                <span>{hi ? "हिन्दी" : "English"}</span>
              </button>
              {onToggleTheme && (
                <button type="button" className="cl-theme-btn" onClick={onToggleTheme}
                  aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}>
                  {theme === "dark" ? <Sun size={20} /> : <Moon size={20} />}
                </button>
              )}
            </div>
          </div>
          <div className="cl-hero-copy">
            <p className="cl-eyebrow"><span className="cl-dot" /><span>{liveStats.offers} {L.eyebrow} · {hi ? `${fmtDate(latestCatalogueVerifiedOn())} ${L.updated}` : `${L.updated} ${fmtDate(latestCatalogueVerifiedOn())}`}</span></p>
            <h1>{L.h1[0]} <span className="cl-outline">{L.h1[1]}</span><br />{L.h1[2]} <span className="cl-waiting">{L.h1[3]}</span><br />{L.h1[4]}<span className="cl-period">.</span></h1>
            <p className="cl-sub">{L.sub}</p>
          </div>
          <div className="cl-stage">
            <div className="cl-wallet"
              onPointerMove={(e) => { if (!window.matchMedia("(hover:hover)").matches || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return; const r = e.currentTarget.getBoundingClientRect(); const x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5; setTilt(`rotateY(${x * 10}deg) rotateX(${-y * 8}deg)`); }}
              onPointerLeave={() => setTilt("")}>
              <div className="cl-wallet-inner" style={{ transform: tilt || undefined }}>
                {walletCards.map((card, idx) => {
                  const pos = walletOrder.indexOf(idx);
                  return (
                    <button key={card.bank} type="button" aria-label={`${card.bank} card — shuffle wallet`}
                      className={`cl-ccard unique-login-card simple-login-card ${card.cls} cl-pos-${pos}`}
                      onClick={() => setWalletOrder((o) => [...o.slice(1), o[0]!])}>
                      <span className="cl-ccard-top"><span className="cl-ccard-bank">{card.bank}</span><span className="cl-ccard-badge">{card.badge}</span></span>
                      <span className="cl-chip-sim" />
                      {card.bank === "HDFC BANK" ? (
                        <span className="cl-ccard-num">
                          <span className="cl-dots">{[0,1,2,3].map((i) => <i key={i} className={i < Math.min(password.length, 4) ? "lit" : ""} />)}</span>
                          <span className="cl-dots">{[0,1,2,3].map((i) => <i key={i} />)}</span>
                          <span className="cl-dots">{[0,1,2,3].map((i) => <i key={i} />)}</span>
                          <span>••••</span>
                        </span>
                      ) : <span className="cl-ccard-num"><span>•••• •••• ••••</span><span>••••</span></span>}
                      <span className="cl-ccard-bottom"><span className="cl-ccard-name">{previewName}</span><span className="cl-ccard-net">Visa</span></span>
                    </button>
                  );
                })}
              </div>
              <div className="cl-offer-chip cl-chip-expiry">
                <span className="cl-ic"><Clock3 size={18} /></span>
                <span><b>{L.expiryT}</b><small>{hi ? `कूपन ${soonestDays} दिन में खत्म` : `Coupon ends in ${soonestDays} day${soonestDays === 1 ? "" : "s"}`}</small></span>
              </div>
              <div className="cl-offer-chip cl-chip-best">
                <span className="cl-ic"><Trophy size={18} /></span>
                <span><b>{L.bestT}</b><small>{L.bestS}</small></span>
              </div>
            </div>
            <div className="cl-wallet-hint">
              <button type="button" className="cl-shuffle-btn" onClick={() => setWalletOrder((o) => [...o.slice(1), o[0]!])}>
                <RefreshCw size={15} /><span>{L.shuffle}</span>
              </button>
              <span>{L.hint}</span>
            </div>
            <div className="cl-trust">
              <span><ShieldCheck size={16} />{L.trust[0]}</span>
              <span><Lock size={16} />{L.trust[1]}</span>
              <span><Check size={16} />{L.trust[2]}</span>
            </div>
          </div>
        </section>
        <section className="cl-panel pro-login-card">
          <div className="cl-panel-inner">
            <div className="cl-tabs" role="tablist" aria-label="Login options">
              <span className="cl-tab-pill" style={{
                left: `calc(${tabOptions.findIndex(([k]) => k === authMode)} * (100% - 10px) / 3 + 5px)`,
                width: "calc((100% - 10px) / 3)",
              }} />
              {L.tabs.map(([key, label]) => (
                <button key={key} type="button" role="tab" aria-selected={authMode === key}
                  className={`cl-tab ${authMode === key ? "active" : ""}`}
                  onClick={() => { setAuthMode(key); setAuthError(""); setFieldErrors({}); }}>{label}</button>
              ))}
            </div>
            <h2>{L.titles[authMode][0]}<span className="cl-period">.</span></h2>
            <p className="cl-form-sub">{L.titles[authMode][1]}</p>
            {authError && authMode !== "guest" && <p role="alert" className="cl-error">{authError}</p>}
            {authMode === "guest" ? (
              <div>
                <div className="cl-guest-card">
                  <b>{L.guestT}</b>
                  <p>{hi ? `गेस्ट के रूप में सभी ${liveStats.offers} लाइव ऑफर देखें। सिर्फ़ आख़िरी 4 अंकों से कार्ड जोड़ें — आपका वॉलेट इसी डिवाइस पर रहता है।` : `See all ${liveStats.offers} live offers as a guest. Add a card with only its last 4 digits — your wallet stays on this device.`}</p>
                </div>
                <button type="button" className="cl-cta" onClick={() => onStart(name.trim())}>
                  <span>{L.titles.guest[2]}</span><ArrowRight className="cl-arrow" size={20} />
                </button>
              </div>
            ) : (
              <form noValidate onSubmit={async (e) => {
                e.preventDefault();
                const errs: typeof fieldErrors = {};
                if (authMode === "register" && !name.trim()) errs.name = "Enter your name.";
                if (!email.trim()) errs.email = "Enter your email address.";
                else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) errs.email = "That email address doesn't look valid — check it and try again.";
                if (!password) errs.password = "Enter your password.";
                else if (authMode === "register" && password.length < 8) errs.password = "Choose a password of at least 8 characters.";
                setFieldErrors(errs);
                const firstBad = errs.name ? "auth-name" : errs.email ? "auth-email" : errs.password ? "auth-password" : null;
                if (firstBad) { document.getElementById(firstBad)?.focus(); return; }
                try { if (rememberMe) localStorage.setItem("mco-remember-email", email.trim()); else localStorage.removeItem("mco-remember-email"); } catch { /* ignore */ }
                setBusy(true); setAuthError("");
                const err = await onAuth(authMode, email.trim(), password, name.trim(), localOnly);
                setBusy(false);
                if (err) setAuthError(friendlyAuthError(err));
              }}>
                {authMode === "register" && (
                  <div className="cl-field">
                    <label htmlFor="auth-name">{L.name}</label>
                    <div className="cl-input-wrap"><User size={19} />
                      <input id="auth-name" aria-label="Your name" autoComplete="name" required
                        aria-invalid={!!fieldErrors.name} aria-describedby={fieldErrors.name ? "auth-name-error" : undefined}
                        value={name} onChange={(e) => { setName(e.target.value); setAuthError(""); setFieldErrors((f) => ({ ...f, name: undefined })); }}
                        placeholder="Krish Agrawal" />
                    </div>
                    {fieldErrors.name && <span id="auth-name-error" role="alert" className="cl-field-error">{fieldErrors.name}</span>}
                  </div>
                )}
                <div className="cl-field">
                  <label htmlFor="auth-email">{L.email}</label>
                  <div className="cl-input-wrap"><Mail size={19} />
                    <input id="auth-email" aria-label="Email" type="email" autoComplete="email" inputMode="email" required
                      aria-invalid={!!fieldErrors.email} aria-describedby={fieldErrors.email ? "auth-email-error" : undefined}
                      value={email} onChange={(e) => { setEmail(e.target.value); setAuthError(""); setFieldErrors((f) => ({ ...f, email: undefined })); }}
                      placeholder="you@example.com" />
                  </div>
                  {fieldErrors.email && <span id="auth-email-error" role="alert" className="cl-field-error">{fieldErrors.email}</span>}
                </div>
                <div className="cl-field">
                  <label htmlFor="auth-password">{L.password}</label>
                  <div className="cl-input-wrap"><Lock size={19} />
                    <input id="auth-password" aria-label="Password" type={showPassword ? "text" : "password"} required
                      autoComplete={authMode === "register" ? "new-password" : "current-password"}
                      aria-invalid={!!fieldErrors.password} aria-describedby={fieldErrors.password ? "auth-password-error" : undefined}
                      value={password}
                      onKeyUp={(e) => setCapsLock(e.getModifierState?.("CapsLock") ?? false)}
                      onKeyDown={(e) => setCapsLock(e.getModifierState?.("CapsLock") ?? false)}
                      onChange={(e) => { setPassword(e.target.value); setAuthError(""); setFieldErrors((f) => ({ ...f, password: undefined })); }}
                      placeholder={hi ? "आपका पासवर्ड" : "Your password"} />
                    <button type="button" className="cl-eye" aria-label={showPassword ? "Hide password" : "Show password"}
                      onClick={() => setShowPassword((v) => !v)}>{showPassword ? <EyeOff size={20} /> : <Eye size={20} />}</button>
                  </div>
                  {authMode === "register" && <div className="cl-strength" aria-label={`Password strength: ${pwLabel}`}>{[0,1,2,3].map((i) => <i key={i} className={i < pwScore ? "on" : ""} />)}</div>}
                  {capsLock && <p role="alert" className="cl-caps">Caps Lock is ON</p>}
                  {fieldErrors.password && <span id="auth-password-error" role="alert" className="cl-field-error">{fieldErrors.password}</span>}
                </div>
                <div className="cl-row">
                  <label className="cl-remember">
                    <input type="checkbox" checked={rememberMe}
                      onChange={(e) => { setRememberMe(e.target.checked); try { if (!e.target.checked) localStorage.removeItem("mco-remember-email"); } catch { /* ignore */ } }} />
                    <span>{L.remember}</span>
                  </label>
                  {authMode === "login" && (
                    <button type="button" className="cl-forgot" onClick={async () => {
                      setResetSent(""); setAuthError("");
                      if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
                        setFieldErrors((f) => ({ ...f, email: "Enter your email above first, then tap Forgot password." }));
                        document.getElementById("auth-email")?.focus(); return;
                      }
                      if (!supabaseConfigured || localOnly) {
                        setAuthError("Email reset is available for cloud accounts. For a device-only account, log in on this device or continue as guest.");
                        return;
                      }
                      setBusy(true);
                      try { await cloudResetPassword(email.trim()); setResetSent("Reset link sent — check your inbox for " + email.trim() + "."); }
                      catch (err) { setAuthError(friendlyAuthError(err instanceof Error ? err.message : "Could not send the reset email.")); }
                      setBusy(false);
                    }}>{L.forgot}</button>
                  )}
                </div>
                {resetSent && <p role="status" className="cl-success-note">{resetSent}</p>}
                <button type="submit" disabled={busy} className={`cl-cta ${busy ? "loading" : ""}`}>
                  {busy && <span className="cl-spinner" aria-hidden="true" />}
                  <span>{busy ? "Please wait…" : L.titles[authMode][2]}</span>
                  {!busy && <ArrowRight className="cl-arrow" size={20} />}
                </button>
                {supabaseConfigured && (
                  <label className="cl-remember" style={{ marginTop: 14 }}>
                    <input type="checkbox" checked={localOnly} onChange={(e) => { setLocalOnly(e.target.checked); setAuthError(""); }} />
                    <span>Local-only account on this device instead (no sync)</span>
                  </label>
                )}
              </form>
            )}
            {supabaseConfigured && (
              <>
                <div className="cl-divider"><span>{L.or}</span></div>
                <button type="button" disabled={busy} className="cl-demo-btn" style={{ width: "100%" }}
                  onClick={async () => { setBusy(true); setAuthError(""); const err = await onGoogle(); setBusy(false); if (err) setAuthError(friendlyAuthError(err)); }}>
                  Continue with Google
                </button>
                {authError && authMode === "guest" && <p role="alert" className="cl-error" style={{ marginTop: 12 }}>{authError}</p>}
              </>
            )}
            <p className="cl-legal">
              {supabaseConfigured && !localOnly
                ? "Your wallet syncs privately and follows you across devices."
                : hi ? "निजी खाता सिर्फ़ इसी डिवाइस पर। आपका पासवर्ड कभी सादे टेक्स्ट में सेव नहीं होता।" : "Private account on this device only. Your password is never stored in plain text."}
              <br />{hi ? "जारी रखकर आप हमारी " : "By continuing you agree to our "}
              <a href="#terms" onClick={(e) => { e.preventDefault(); document.getElementById("login-legal")?.toggleAttribute("open"); }}>{hi ? "शर्तों" : "Terms"}</a>
              {hi ? " और " : " and "}
              <a href="#privacy" onClick={(e) => { e.preventDefault(); document.getElementById("login-legal")?.toggleAttribute("open"); }}>{hi ? "गोपनीयता नीति" : "Privacy Policy"}</a>{hi ? " से सहमत हैं।" : "."}
            </p>
            <details id="login-legal" className="cl-legal-details"><summary>Privacy &amp; Terms</summary><p><strong>Privacy:</strong> We store only card last-4 digits — never full card number, CVV or PIN. Guest data stays in this browser. <strong>Terms:</strong> Offers are verified from official sources; final eligibility and terms are decided by the bank/brand at redemption.</p></details>
            <div className="cl-divider"><span>{L.or}</span></div>
            <div className="cl-demo">
              <p>{hi ? <><b>सिर्फ़ देख रहे हैं?</b> सैंपल कार्ड, असली ऑफर। आपका मौजूदा डेटा कभी नहीं मिटता।</> : <><b>Just looking?</b> Sample cards, real offers. Your existing data is never cleared.</>}</p>
              <button type="button" className="cl-demo-btn" onClick={onLoadDemo}>{L.demoBtn}</button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}

function LockScreen({ onUnlock }: { onUnlock: (pin: string) => Promise<boolean> }) {
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const press = (digit: string) => {
    const next = (pin + digit).slice(0, 4);
    setPin(next);
    if (next.length === 4) {
      void onUnlock(next).then((ok) => {
        if (!ok) { setError("Wrong PIN — try again."); setPin(""); }
      });
    }
  };
  return (
    <div className="mx-auto flex min-h-[80dvh] max-w-xs flex-col items-center justify-center text-center">
      <span className="rounded-full bg-[var(--surface2)] p-5 text-[var(--accent)]"><Lock size={32} /></span>
      <h1 className="mt-4 text-2xl font-extrabold text-[var(--text)]">App locked</h1>
      <p className="mt-1 text-sm text-[var(--dim)]">Enter your 4-digit app PIN</p>
      <div className="mt-6 flex gap-3" aria-label={`${pin.length} of 4 digits entered`}>
        {[0, 1, 2, 3].map((i) => <span key={i} className={`pin-dot h-4 w-4 rounded-full ${i < pin.length ? "scale-125 bg-[var(--accent)]" : "bg-[var(--border)]"}`} />)}
      </div>
      {error && <p key={error + pin.length} role="alert" className="anim-shake mt-3 text-sm font-medium text-[var(--bad)]">{error}</p>}
      <div className="mt-6 grid grid-cols-3 gap-3">
        {["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "⌫"].map((d, i) => d === "" ? <span key={i} /> : (
          <button key={i} type="button" aria-label={d === "⌫" ? "Delete digit" : `Digit ${d}`}
            className="h-16 w-16 rounded-full bg-[var(--surface)] text-2xl font-bold text-[var(--text)] shadow active:scale-95"
            onClick={() => (d === "⌫" ? setPin(pin.slice(0, -1)) : press(d))}>{d}</button>
        ))}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------- root */
// v1 demo seed ids: fake offers/notifications/banks from the old sample
// wallet. Purged once on upgrade so no invented offer survives into v2.
const OLD_DEMO_FAKE_IDS = new Set([
  "offer-swiggy", "offer-bookmyshow", "offer-amazon", "offer-zomato", "offer-mmt",
  "offer-bigbasket", "offer-croma", "offer-uber", "offer-ajio", "offer-netflix",
  "notif-1", "notif-2", "notif-3", "notif-4", "notif-5",
  "bank-hdfc", "bank-sbi", "bank-icici", "bank-axis",
]);

const DEFAULT_SETTINGS: D = {
  sampleData: false, onboarded: false,
  user: { name: "", email: "", phone: "" },
  theme: "dark", language: "en", currency: "INR", // Black + White Premium dark default; stored user choice always wins
  hideBalances: false, hideCodes: true, hideCardDetails: false, cardView: "carousel", cardOrder: [], introEnabled: true,
  appLock: { enabled: false, pinHash: "", autoLockMins: 5 },
  reminders: {
    browserPush: false, daysBefore: 3, quietStart: "22:00", quietEnd: "07:00",
    types: { offerExpiry: true, couponExpiry: true, giftExpiry: true, cardExpiry: true, billDue: true },
  },
  activeProfileId: "", sharedWallet: true, recentSearches: [], readReminderIds: [],
  // Phase 3 personalisation (additive; old settings normalise to these).
  widgets: { order: [...WIDGET_IDS], hidden: [] },
  goldIntensity: "standard", soundEnabled: false, hapticsEnabled: false,
  favouriteCardIds: [], favouriteMerchants: [], defaultCategory: "",
  merchantSearches: {},
};

export function App() {
  const queryClient = useQueryClient();
  const state = useQuery({ queryKey: ["state"], queryFn: () => api.getState() });
  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["state"] });

  const [initialRoute] = useState<HashRoute | null>(() =>
    typeof window !== "undefined" ? parseHashRoute(window.location.hash) : null);
  const [tab, setTab] = useState<Tab>(initialRoute?.tab ?? "home");
  const [walletView, setWalletView] = useState<WalletView>(initialRoute?.walletView ?? "gift");
  const [offersPreset, setOffersPreset] = useState<AppCtx["offersPreset"]>(
    { tab: initialRoute?.offersTab ?? "discover", sourceType: initialRoute?.offersSourceType,
      category: initialRoute?.offersCategory,
      nonce: initialRoute?.offersTab || initialRoute?.offersSourceType || initialRoute?.offersCategory ? 1 : 0 });
  const [toolsView, setToolsView] = useState<ToolsView>(initialRoute?.toolsView ?? "finder");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const tabOrder: Tab[] = ["home", "cards", "offers", "wallet", "profile"];
  const prevTab = useRef<Tab>("home");
  const [pageX, setPageX] = useState(0);
  // Deep-link scroll target (EMI calculator, Transactions, Family
  // Profiles): child effects run before this parent effect, so a plain
  // scrollIntoView in the child was overridden by scroll-to-top here.
  const pendingScrollRef = useRef<string | null>(initialRoute?.scrollId ?? null);
  const scrollToPending = () => {
    const id = pendingScrollRef.current;
    if (!id) return false;
    let tries = 0;
    const attempt = () => {
      const el = document.getElementById(id);
      if (el) {
        el.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth", block: "start" });
        pendingScrollRef.current = null;
      } else if (++tries < 12) {
        window.setTimeout(attempt, 80);
      } else {
        pendingScrollRef.current = null;
      }
    };
    requestAnimationFrame(attempt);
    return true;
  };
  useEffect(() => {
    const dir = Math.sign(tabOrder.indexOf(tab) - tabOrder.indexOf(prevTab.current));
    setPageX(dir * 16);
    prevTab.current = tab;
    // New view starts at the top — unless a deep link asked for a
    // specific section (EMI / Transactions / Family), which wins.
    if (!scrollToPending()) window.scrollTo({ top: 0, behavior: "auto" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);
  const [toastState, setToastState] = useState<{ msg: string; undoId?: string } | null>(null);
  const [form, setForm] = useState<{ kind: string; rec?: Rec; presetKind2?: string; presetBrand?: string } | null>(null);
  const [quickAdd, setQuickAdd] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [introDone, setIntroDone] = useState(false);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  const [notifOpen, setNotifOpen] = useState(false);
  // Last sidebar destination, so alias items (Transactions→Analytics,
  // Family→Profile) light up themselves instead of their host section.
  const [lastNav, setLastNav] = useState<NavTarget | null>(() => {
    const h = typeof window !== "undefined" ? hashRouteName(window.location.hash) : "";
    return h === "transactions" ? "transactions" : h === "family" ? "family" : null;
  });
  const [checkoutId, setCheckoutId] = useState<string | null>(null);
  const [markUsedRec, setMarkUsedRec] = useState<Rec | null>(null);
  const [reportOffer, setReportOffer] = useState<CatalogueOffer | null>(null);
  const [suggestOpen, setSuggestOpen] = useState(false);
  const [detailCardId, setDetailCardId] = useState<string | null>(null);
  const [landingDismissed, setLandingDismissed] = useState(false);
  const [authRequested, setAuthRequested] = useState(false);
  const logoutRef = useRef<() => void>(() => undefined);
  const [hash, setHash] = useState(() => (typeof window !== "undefined" ? window.location.hash : ""));
  const [pendingLandingAction, setPendingLandingAction] = useState<LandingAction | null>(null);
  // Latest route/gating snapshot for the hashchange handler (registered once).
  const routeStateRef = useRef({ tab, toolsView, walletView, offersPreset, showLanding: false, inApp: false });
  const [onboardingStart, setOnboardingStart] = useState<{ step: number; mode: "guest" | "login" | "register"; nonce: number }>(() => {
    const mode = typeof window !== "undefined" ? authModeForHash(window.location.hash) : null;
    return mode ? { step: 3, mode, nonce: 1 } : { step: 0, mode: "guest", nonce: 0 };
  });
  const unknownHashRef = useRef<string>("");
  useEffect(() => {
    const onHash = () => {
      const h = window.location.hash;
      const name0 = hashRouteName(h);
      if (name0 === "landing") { setHash("#landing"); return; } // landing gating reads hash state
      // Landing in-page anchors (#lp-offers, #landing-top, …): native
      // anchor scroll already happened; never toast/normalise these.
      if (name0 === "landing-top" || name0.startsWith("lp-")) { setHash(h); return; }
      if (name0 === "card-design-preview") { setHash("#card-design-preview"); setTab("profile"); setLastNav("profile"); return; }
      const authMode = authModeForHash(h);
      if (authMode) {
        // Sign-in deep link (#login / #register / #guest): signed-out
        // visitors land on that auth step; signed-in users go to Profile.
        setHash(h);
        setLandingDismissed(true);
        setAuthRequested(true);
        setOnboardingStart((prev) => ({ step: 3, mode: authMode, nonce: prev.nonce + 1 }));
        return;
      }
      const route = parseHashRoute(h);
      if (!route) {
        // Unknown hash: tell the user (once per bad link), then normalise
        // (replace, no history pollution) to the screen actually showing
        // instead of leaving a hash that disagrees with the tab/sidebar.
        // Guests stay on the landing. An empty hash is not an error.
        const r = routeStateRef.current;
        const target = r.showLanding ? "#landing"
          : hashForRoute(r.tab, r.toolsView, r.walletView, r.offersPreset);
        if (h && h !== "#" && unknownHashRef.current !== h) {
          unknownHashRef.current = h;
          setToastState({ msg: `That page link (${h}) isn't recognised — showing ${target === "#landing" ? "the home page" : "your current section"} instead` });
        }
        if (h !== target) {
          window.history.replaceState(null, "", window.location.pathname + window.location.search + target);
        }
        setHash(target);
        return;
      }
      // Canonicalise case/slash/query variants (#OFFERS/, #/Offers).
      const name = name0;
      if (h !== `#${name}`) {
        window.history.replaceState(null, "", window.location.pathname + window.location.search + `#${name}`);
      }
      setHash(`#${name}`);
      setLastNav(name === "transactions" ? "transactions" : name === "family" ? "family" : null);
      setTab(route.tab);
      if (route.toolsView) setToolsView(route.toolsView);
      if (route.walletView) setWalletView(route.walletView);
      if (route.offersTab || route.offersSourceType || route.offersCategory) {
        setOffersPreset({ tab: route.offersTab ?? "discover", sourceType: route.offersSourceType,
          category: route.offersCategory, nonce: Date.now() });
      }
      if (route.scrollId) { pendingScrollRef.current = route.scrollId; scrollToPending(); }
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);
  const [session, setSession] = useState(() => api.session());
  const [cloudUser, setCloudUser] = useState<CloudUser | null>(null);
  const [cloudRole, setCloudRole] = useState<"user" | "admin">("user");
  const [cloudSyncing, setCloudSyncing] = useState(false);
  const [remoteOffers, setRemoteOffers] = useState<CatalogueOffer[] | null>(null);
  const [remoteCards, setRemoteCards] = useState<CatalogCard[]>([]);
  // Bundled verified catalogue: lazy data chunk, fetched on mount after
  // the shell/intro/landing gating has painted. Remote Supabase offers
  // still take precedence once they arrive (see ctx.allCatalogue).
  const [bundledOffers, setBundledOffers] = useState<CatalogueOffer[] | null>(null);
  useEffect(() => {
    let cancelled = false;
    void import("./data/catalogueData")
      .then((m) => { if (!cancelled) setBundledOffers(m.CATALOGUE); })
      .catch(() => { if (!cancelled) setBundledOffers([]); });
    return () => { cancelled = true; };
  }, []);
  const [migration, setMigration] = useState<{ userId: string; label: string; count: number }[] | null>(null);
  const cloudRef = useRef<{ user: CloudUser | null; role: "user" | "admin" }>({ user: null, role: "user" });
  const syncedUid = useRef("");
  const [locked, setLocked] = useState<boolean | null>(null);
  const [online, setOnline] = useState(navigator.onLine);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastActive = useRef(Date.now());
  const migrated = useRef(false);
  const pushedKey = useRef("");

  const settings: D = {
    ...DEFAULT_SETTINGS, ...(state.data?.settings ?? {}), ...normalisePrivacySettings(state.data?.settings ?? {}),
    reminders: { ...DEFAULT_SETTINGS.reminders, ...(state.data?.settings?.reminders ?? {}) },
    appLock: { ...DEFAULT_SETTINGS.appLock, ...(state.data?.settings?.appLock ?? {}) },
    user: { ...DEFAULT_SETTINGS.user, ...(state.data?.settings?.user ?? {}) },
  };
  const allRecords: Rec[] = state.data?.records ?? [];
  const live = allRecords.filter((r) => !r.deletedAt);
  const trash = allRecords.filter((r) => r.deletedAt);
  const byKind = (kind: string) => live.filter((r) => r.kind === kind);
  const visible = (r: Rec) =>
    !r.data.profileId || r.data.profileId === settings.activeProfileId
    || (settings.sharedWallet && r.data.shared);
  const showIntro = !introDone && shouldShowIntro({
    seenThisSession: typeof sessionStorage !== "undefined"
      && sessionStorage.getItem("mco-intro-seen") === "1",
    enabled: settings.introEnabled !== false,
    reducedMotion: prefersReducedMotion(),
  });
  useEffect(() => {
    if (!showIntro) return;
    const finish = () => {
      try { sessionStorage.setItem("mco-intro-seen", "1"); } catch { /* private mode */ }
      setIntroDone(true);
    };
    const timer = setTimeout(finish, 1600);
    const onKey = () => finish();
    window.addEventListener("keydown", onKey);
    return () => { clearTimeout(timer); window.removeEventListener("keydown", onKey); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showIntro]);

  const reminders = useMemo(
    () => [
      ...buildReminders([
        ...live.filter(visible),
        // Matched catalogue offers expiring soon remind too — same
        // universe as Home/Intelligence, deduped by catalogueId/title.
        ...expiryOfferRecs([], dedupeCatalogueOffers([
          ...(remoteOffers ?? []), ...(bundledOffers ?? []),
          ...byKind("adminOffer").filter((r) => r.data.status !== "archived")
            .map(adminOfferToCatalogue),
        ]), byKind("card").filter(visible)),
      ], {
        daysBefore: Number(settings.reminders.daysBefore ?? 3),
        types: settings.reminders.types ?? {},
        hideBalances: !!settings.hideBalances,
      }),
      // My Card AI events (real local data): personal offers expiring
      // soon + moderation status changes on the user's own submissions.
      ...assistantNotifications(
        loadPersonalOffers(), loadCommunitySubmissions(),
        cloudUser?.id ?? cloudUser?.email ?? "guest-local",
        // Same reminder window as wallet reminders — personal offers
        // must not remind on a different clock than saved offers.
        { daysBefore: Number(settings.reminders.daysBefore ?? 3) },
      ),
    ].filter((r, i, all) => all.findIndex((x) =>
      x.kind === r.kind && x.date === r.date
      && x.title.trim().toLowerCase() === r.title.trim().toLowerCase()) === i)
      .sort((a, b) => a.date.localeCompare(b.date)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [state.data, settings.activeProfileId, settings.sharedWallet, settings.hideBalances, settings.reminders.daysBefore, JSON.stringify(settings.reminders.types ?? {}), cloudUser?.id, hash, bundledOffers, remoteOffers],
  );

  const toast = (msg: string, undoId?: string) => {
    setToastState({ msg, undoId });
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToastState(null), undoId ? 6000 : 3400);
  };
  const mutate = (fn: () => Promise<unknown>) => {
    void fn().then(invalidate).catch((err) =>
      toast(err instanceof Error ? err.message : "Couldn't save on this device — storage may be full."));
  };
  /** Local save first (offline cache), then sync to Supabase if signed in.
   *  Sync failures are queued in an outbox and surfaced, never silent. */
  const cloudPush = async (op: Parameters<typeof pushCloudOp>[2]) => {
    const { user, role } = cloudRef.current;
    if (!user) return;
    try { await pushCloudOp(user, role, op); }
    catch (err) {
      toast(`Saved on this device; cloud sync pending (${pendingSyncCount(user.id)} queued): ${err instanceof Error ? err.message : "network error"}`);
    }
  };
  const settingsWithLocalOnly = async (nextSettings: D) => {
    const fresh = await api.getState();
    return { ...nextSettings, _localRecords: fresh.records.filter((r) => ["profile", "wishlist", "bank", "feedback"].includes(r.kind)) };
  };

  /** Write the route hash without loops: the hashchange handler applies
   *  the same route back into state (idempotent), never writes again. */
  const writeHash = (h: string, replace = false) => {
    if (typeof window === "undefined" || window.location.hash === h) return;
    // pushState, NOT location.hash: assigning location.hash fired
    // hashchange, whose handler rebuilt offersPreset from the bare
    // #offers route and wiped expiryMonth/query/highlightId set by
    // goOffersExpiryMonth/goViewOffer ("+130 more" filter never
    // applied). Back/Forward still fire hashchange and re-apply.
    const url = window.location.pathname + window.location.search + h;
    if (replace) window.history.replaceState(null, "", url);
    else window.history.pushState(null, "", url);
    setHash(h);
  };
  const goTab = (t: Tab) => {
    setTab(t);
    setLastNav(t === "home" ? "dashboard" : t === "cards" ? "cards"
      : t === "profile" ? "profile" : t === "analytics" ? "analytics"
      : t === "help" ? "help" : t === "admin" ? "admin"
      : t === "assistant" ? "offerAssistant" : null);
    writeHash(hashForRoute(t, toolsView, walletView, offersPreset));
  };
  const prefs = normalisePersonalisation(settings);
  const patchPrefs = (patch: Partial<Personalisation>) => {
    const nextSettings = { ...settings, ...personalisationPatch({ ...prefs, ...patch }) };
    mutate(async () => {
      await api.saveSettings({ settings: nextSettings });
      await cloudPush({ type: "settings", settings: await settingsWithLocalOnly(nextSettings) });
    });
  };
  const ctx: AppCtx = {
    settings, prefs, patchPrefs,
    brands: applyBrandOverrides(BRAND_REGISTRY, settings.brandOverrides as BrandOverride[] | undefined),
    cards: byKind("card").filter(visible),
    allCards: byKind("card"),
    offers: byKind("offer").filter(visible),
    wallet: byKind("wallet").filter(visible),
    savings: byKind("saving"),
    profiles: byKind("profile"),
    wishlist: byKind("wishlist"),
    trash, reminders,
    allCatalogue: dedupeCatalogueOffers([
      ...(remoteOffers ?? []), ...(bundledOffers ?? []),
      ...byKind("adminOffer").filter((r) => r.data.status !== "archived"
        && !(remoteOffers ?? []).some((o) => o.id === r.id)).map(adminOfferToCatalogue),
    ]),
    adminOffers: byKind("adminOffer"), reports: byKind("report"),
    suggestions: byKind("suggestion"), catalogCards: byKind("catalogCard"),
    account: cloudUser
      ? { id: cloudUser.id, email: cloudUser.email ?? "", name: settings.user?.name ?? "" }
      : api.currentUser(),
    cloud: cloudUser ? {
      configured: isSupabaseConfigured, email: cloudUser.email ?? "", role: cloudRole,
      syncing: cloudSyncing, pending: pendingSyncCount(cloudUser.id),
    } : null,
    catalogueSource: remoteOffers ? "supabase" : "bundled",
    catalogueLoading: !remoteOffers && bundledOffers === null,
    remoteCatalogCards: remoteCards,
    openReport: (offer) => setReportOffer(offer),
    openLanding: () => {
      setLandingDismissed(false);
      if (window.location.hash !== "#landing") window.location.hash = "landing";
      setHash("#landing");
      window.scrollTo({ top: 0 });
    },
    logout: () => logoutRef.current(),
    openSuggest: () => setSuggestOpen(true),
    cur: "INR", // stored amounts are INR; legacy symbol-only currency settings are ignored
    hideBal: normalisePrivacySettings(settings).hideBalances,
    t: (k) => STR[settings.language ?? "en"]?.[k] ?? STR.en?.[k] ?? k,
    save: (kind, id, data) => mutate(async () => {
      await api.upsertRecord({ id, kind, data });
      if (["profile", "wishlist", "bank", "feedback"].includes(kind)) {
        await cloudPush({ type: "settings", settings: await settingsWithLocalOnly(settings) });
      } else {
        await cloudPush({ type: "upsert", record: { id, kind, data, deletedAt: null } });
      }
    }),
    remove: (rec) => {
      mutate(async () => {
        await api.deleteRecord({ id: rec.id });
        if (["card", "wallet", "offer"].includes(rec.kind)) {
          await cloudPush({ type: "upsert", record: { id: rec.id, kind: rec.kind, data: rec.data, deletedAt: new Date().toISOString() } });
        } else if (["profile", "wishlist", "bank", "feedback"].includes(rec.kind)) {
          await cloudPush({ type: "settings", settings: await settingsWithLocalOnly(settings) });
        } else {
          await cloudPush({ type: "purge", kind: rec.kind, id: rec.id });
        }
      });
      toast("Moved to Recycle Bin", rec.id);
    },
    restore: (id) => mutate(async () => {
      const rec = trash.find((r) => r.id === id);
      await api.restoreRecord({ id });
      if (rec) await cloudPush({ type: "upsert", record: { id: rec.id, kind: rec.kind, data: rec.data, deletedAt: null } });
    }),
    purge: (id) => mutate(async () => {
      const rec = allRecords.find((r) => r.id === id);
      await api.purgeRecord({ id });
      if (rec) await cloudPush({ type: "purge", kind: rec.kind, id });
    }),
    patchSettings: (patch) => mutate(async () => {
      const next = { ...settings, ...patch };
      await api.saveSettings({ settings: next });
      await cloudPush({ type: "settings", settings: await settingsWithLocalOnly(next) });
    }),
    toast,
    go: goTab,
    walletView,
    setWalletView: (v: WalletView) => {
      setWalletView(v);
      setLastNav(v === "gift" ? "gift" : v === "coupon" ? "coupons"
        : v === "voucher" ? "vouchers" : "walletHistory");
      if (tab === "wallet") writeHash(hashForRoute("wallet", toolsView, v));
    },
    offersPreset, toolsView,
    goViewOffer: (offer) => {
      setLastNav("allOffers");
      setOffersPreset({ tab: "discover", query: offer.merchant, highlightId: offer.id, nonce: Date.now() });
      setTab("offers"); writeHash("#offers");
    },
    goOffersExpiryMonth: (month) => {
      setLastNav("allOffers");
      setOffersPreset({ tab: "discover", expiryMonth: month, nonce: Date.now() });
      setTab("offers"); writeHash("#offers");
    },
    setOffersView: (view) => {
      // Same nonce: OffersScreen's preset effect must not reset filters
      // for a change the user just made inside Offers itself.
      setOffersPreset((prev) => ({ ...view, nonce: prev.nonce }));
      setLastNav(view.tab === "mine" ? "savedOffers"
        : view.sourceType === "bank" ? "bankOffers"
        : view.sourceType === "merchant" ? "merchantOffers"
        : view.category === "Shopping" ? "shoppingOffers" : "allOffers");
      if (tab === "offers") writeHash(hashForRoute("offers", toolsView, walletView, view));
    },
    goView: (target: NavTarget) => {
      setLastNav(target);
      switch (target) {
        case "dashboard": setTab("home"); writeHash("#home"); break;
        case "cards": setTab("cards"); writeHash("#cards"); break;
        case "gift": setWalletView("gift"); setTab("wallet"); writeHash("#wallet"); break;
        case "coupons": setWalletView("coupon"); setTab("wallet"); writeHash("#coupons"); break;
        case "vouchers": setWalletView("voucher"); setTab("wallet"); writeHash("#vouchers"); break;
        case "savedOffers": setOffersPreset({ tab: "mine", nonce: Date.now() }); setTab("offers"); writeHash("#saved-offers"); break;
        case "allOffers": setOffersPreset({ tab: "discover", nonce: Date.now() }); setTab("offers"); writeHash("#offers"); break;
        case "bankOffers": setOffersPreset({ tab: "discover", sourceType: "bank", nonce: Date.now() }); setTab("offers"); writeHash("#bank-offers"); break;
        case "shoppingOffers": setOffersPreset({ tab: "discover", category: "Shopping", nonce: Date.now() }); setTab("offers"); writeHash("#shopping-offers"); break;
        case "merchantOffers": setOffersPreset({ tab: "discover", sourceType: "merchant", nonce: Date.now() }); setTab("offers"); writeHash("#merchant-offers"); break;
        case "finder": setToolsView("finder"); setTab("tools"); writeHash("#finder"); break;
        case "emi": pendingScrollRef.current = "tool-emi"; setToolsView("emi"); setTab("tools"); writeHash("#emi"); scrollToPending(); break;
        case "points": pendingScrollRef.current = "tool-points"; setToolsView("points"); setTab("tools"); writeHash("#points"); scrollToPending(); break;
        case "insights": setToolsView("insights"); setTab("tools"); writeHash("#insights"); break;
        case "analytics": setTab("analytics"); writeHash("#analytics"); break;
        case "transactions": pendingScrollRef.current = "transactions"; setTab("analytics"); writeHash("#transactions"); scrollToPending(); break;
        case "notifications": setNotifOpen(true); break;
        case "family": pendingScrollRef.current = "family-profiles"; setTab("profile"); writeHash("#family"); scrollToPending(); break;
        case "profile": setTab("profile"); writeHash("#profile"); break;
        case "help": setTab("help"); writeHash("#help"); break;
        case "admin": setTab("admin"); writeHash("#admin"); break;
        case "offerAssistant": setTab("assistant"); writeHash("#offer-assistant"); break;
        case "walletHistory": setWalletView("history"); setTab("wallet"); writeHash("#wallet-history"); break;
      }
    },
    openForm: (kind, rec, presetKind2, presetBrand) => setForm({ kind, rec, presetKind2, presetBrand }),
    openCheckout: (rec) => setCheckoutId(rec.id),
    markOfferUsed: (rec) => setMarkUsedRec(rec),
    saveCatalogueOffer: (offer) => {
      // Toggle: Save -> Saved/Unsave. Tapping again removes the saved
      // copy (Recycle Bin + Undo toast via ctx.remove).
      const existing = ctx.offers.find((o) => o.data.catalogueId === offer.id && o.data.status !== "used");
      if (existing) {
        ctx.remove(existing);
        toast(`Removed ${offer.merchant} offer from My offers`);
        return;
      }
      const matching = ctx.cards.filter((c) => cardIsActive(c) && catalogueMatchesCard(offer, c.data));
      ctx.save("offer", uid("offer"), {
        merchant: offer.merchant, title: offer.title, category: offer.category,
        discountType: offer.discountType, discountValue: offer.discountValue, upTo: offer.upTo,
        code: offer.code, minSpend: offer.minSpend ?? 0, maxBenefit: offer.maxBenefit ?? 0,
        startDate: offer.validFrom ?? todayISO(), expiry: offer.validTill ?? "",
        cardIds: matching.map((c) => c.id), bank: offer.issuer,
        source: "Verified catalogue", sourceUrl: offer.sourceUrl, lastVerified: offer.lastVerified,
        catalogueId: offer.id, emiOnly: offer.emiOnly, reusable: true,
        favorite: false, status: "active", notes: offer.terms, tags: [],
        profileId: settings.activeProfileId,
      });
      toast(matching.length
        ? `Saved — linked to your ${matching.map((c) => c.data.bank).join(", ")} card`
        : "Saved to My offers (no matching card yet)");
    },
    cardName: (id) => {
      const c = live.find((r) => r.id === id);
      return c ? `${c.data.bank} ${c.data.name}` : "Card";
    },
  };

  // One-time v1 -> v2 cleanup of invented demo offers/notifications/banks.
  useEffect(() => {
    if (!state.data || migrated.current) return;
    migrated.current = true;
    const fakes = allRecords.filter((r) => OLD_DEMO_FAKE_IDS.has(r.id));
    if (fakes.length > 0 && settings.sampleData) {
      void Promise.all(fakes.map((r) => api.purgeRecord({ id: r.id }))).then(() => {
        invalidate();
        toast("Removed old demo offers — offers are now real and verified");
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.data]);

  // Supabase: remote catalogue (falls back to bundled verified seed) and
  // auth session -> pull wallet into the local cache namespace.
  useEffect(() => {
    if (!isSupabaseConfigured) return;
    let cancelled = false;
    void fetchRemoteCatalogue().then(({ offers, cards }) => {
      if (cancelled) return;
      if (offers.length > 0) setRemoteOffers(offers);
      if (cards.length > 0) setRemoteCards(cards);
    }).catch(() => { /* bundled seed remains; label stays honest */ });
    return () => { cancelled = true; };
  }, []);

  const handleCloudUser = async (user: CloudUser | null) => {
    if (!user) {
      cloudRef.current = { user: null, role: "user" };
      setCloudUser(null); setCloudRole("user"); syncedUid.current = "";
      return;
    }
    setCloudUser(user);
    if (syncedUid.current === user.id) { cloudRef.current.user = user; return; }
    syncedUid.current = user.id;
    setCloudSyncing(true);
    try {
      api.useCloudNamespace(user.id);
      setSession(api.session());
      const localBefore = await api.getState();
      await flushOutbox(user, cloudRef.current.role).catch(() => undefined);
      const cloud = await pullCloudWallet(user);
      const role = cloud.profile?.role ?? "user";
      cloudRef.current = { user, role };
      setCloudRole(role);
      // Merge: remote wins, except local records edited more recently
      // (offline edits) and local-only kinds, which are preserved.
      const byId = new Map(cloud.records.map((r) => [r.id, r]));
      for (const local of localBefore.records) {
        const remote = byId.get(local.id);
        if (!remote || local.updatedAt > remote.updatedAt) byId.set(local.id, local);
        else if (local.kind === "wallet" && remote.kind === "wallet") {
          // Codes/PINs are local-only or encrypted: a pulled row must never
          // blank the code/PIN held on this device.
          remote.data = { ...remote.data,
            code: remote.data.code || local.data.code || "",
            pin: local.data.pin || "",
            codeCiphertext: remote.data.codeCiphertext || local.data.codeCiphertext || "",
            codeIv: remote.data.codeIv || local.data.codeIv || "" };
        }
      }
      const records = [...byId.values()];
      if (!records.some((r) => r.kind === "profile")) {
        records.push({ id: "profile-main", kind: "profile", data: { name: cloud.profile?.displayName || "Me", color: "#111111" }, deletedAt: null, updatedAt: new Date().toISOString() });
      }
      const mergedSettings: D = {
        ...DEFAULT_SETTINGS, ...cloud.settings,
        onboarded: true, sampleData: false,
        activeProfileId: cloud.settings.activeProfileId || "profile-main",
        appLock: localBefore.settings?.appLock ?? DEFAULT_SETTINGS.appLock,
        adminHash: localBefore.settings?.adminHash ?? "",
        user: {
          name: cloud.profile?.displayName || cloud.settings.user?.name || "",
          email: user.email ?? "", phone: cloud.settings.user?.phone ?? "",
        },
      };
      await api.replaceState({ records, settings: mergedSettings });
      invalidate();
      const dismissed = localStorage.getItem(`my-card-offers:migration-dismissed:${user.id}`);
      const localWallets = dismissed ? [] : api.localNamespacesWithData();
      setMigration(localWallets.length ? localWallets : null);
      toast(role === "admin" ? "Signed in as admin — wallet synced" : "Signed in — wallet synced");
    } catch (err) {
      syncedUid.current = "";
      toast(`Cloud sync failed: ${err instanceof Error ? err.message : "network error"}. Your on-device wallet still works.`);
    } finally {
      setCloudSyncing(false);
    }
  };

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    void cloudSession().then((sess) => { if (sess?.user) void handleCloudUser(sess.user); });
    return onCloudAuthChange((user) => { void handleCloudUser(user); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => { window.removeEventListener("online", on); window.removeEventListener("offline", off); };
  }, []);

  // App lock: start locked when enabled; auto-lock after inactivity.
  useEffect(() => {
    if (locked === null && state.data) setLocked(!!settings.appLock?.enabled);
  }, [state.data, settings.appLock?.enabled, locked]);
  useEffect(() => {
    const bump = () => { lastActive.current = Date.now(); };
    window.addEventListener("pointerdown", bump);
    window.addEventListener("keydown", bump);
    const timer = setInterval(() => {
      const mins = settings.appLock?.autoLockMins ?? 5;
      if (settings.appLock?.enabled && Date.now() - lastActive.current > mins * 60000) setLocked(true);
    }, 30000);
    return () => { window.removeEventListener("pointerdown", bump); window.removeEventListener("keydown", bump); clearInterval(timer); };
  }, [settings.appLock?.enabled, settings.appLock?.autoLockMins]);

  // Browser notifications for today's reminders (once per day per set),
  // respecting quiet hours. Only fires while the app is open/installed.
  useEffect(() => {
    if (!settings.onboarded || locked) return;
    if (!settings.reminders.browserPush || !("Notification" in window) || Notification.permission !== "granted") return;
    if (reminders.length === 0) return;
    const now = new Date();
    const hhmm = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
    const qs = settings.reminders.quietStart ?? "22:00";
    const qe = settings.reminders.quietEnd ?? "07:00";
    const quiet = qs <= qe ? (hhmm >= qs && hhmm < qe) : (hhmm >= qs || hhmm < qe);
    if (quiet) return;
    const key = `${todayISO()}:${reminders.map((r) => r.id).join(",")}`;
    if (pushedKey.current === key || settings.lastPushKey === key) return;
    pushedKey.current = key;
    const first = reminders[0]!;
    try {
      new Notification(first.title, {
        body: reminders.length > 1 ? `${first.body} (+${reminders.length - 1} more reminders)` : first.body,
      });
    } catch { /* notification constructor can throw on some mobile browsers */ }
    ctx.patchSettings({ lastPushKey: key });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reminders, settings.onboarded, locked, settings.reminders.browserPush]);

  const handleLogout = () => {
    // Synchronous + confirm-free: window.confirm can be suppressed by
    // browsers (button looked dead) and awaiting cloud sign-out left
    // users on Profile. Navigate to landing FIRST, sign out cloud after.
    const hadCloud = !!cloudRef.current.user;
    cloudRef.current = { user: null, role: "user" };
    setCloudUser(null); setCloudRole("user"); syncedUid.current = ""; setMigration(null);
    void api.logout();
    try { sessionStorage.removeItem("mco-finder-inputs"); } catch { /* ignore */ }
    setSession({ ...api.session(), loggedIn: false });
    setLocked(false);
    setAuthRequested(false);
    setPendingLandingAction(null);
    setLandingDismissed(false);
    setTab("home"); setLastNav("dashboard");
    setHash("#landing");
    writeHash("#landing");
    window.scrollTo({ top: 0 });
    invalidate();
    toast(settings.language === "hi" ? "लॉग आउट हो गया — लैंडिंग पेज पर आ गए" : "Logged out — back to the home page");
    if (hadCloud) void cloudSignOut().catch(() => undefined);
  };
  logoutRef.current = handleLogout;
  (window as any).__mcoLogout = handleLogout;
  (window as any).__mcoDeleteAccount = async () => {
    const cloud = cloudRef.current.user;
    if (cloud) {
      await clearCloudWallet(cloud);
      await cloudSignOut().catch(() => undefined);
      cloudRef.current = { user: null, role: "user" };
      setCloudUser(null); setCloudRole("user"); syncedUid.current = "";
    }
    await api.deleteAccount();
    setSession(api.session());
    setLocked(false);
    invalidate();
    toast(cloud
      ? "Cloud wallet rows and this device's data deleted. The auth account itself is removed in the Supabase dashboard."
      : "Account and its data deleted from this device");
  };

  useEffect(() => {
    document.documentElement.lang = settings.language === "hi" ? "hi" : "en";
  }, [settings.language]);
  useEffect(() => {
    setFeedbackPrefs({ sound: prefs.soundEnabled, haptics: prefs.hapticsEnabled });
  }, [prefs.soundEnabled, prefs.hapticsEnabled]);

  // Theme: "system" (stored default for older/cloud profiles) must resolve
  // to a concrete theme — leaving data-theme unset made :root's dark tokens
  // win on light devices and the first toggle tap a visible no-op.
  const [systemDark, setSystemDark] = useState(() =>
    typeof window !== "undefined" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    setSystemDark(mq.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);
  const effectiveTheme = settings.theme === "light" ? "light"
    : settings.theme === "dark" ? "dark" : systemDark ? "dark" : "light";
  const themeAttr = effectiveTheme;
  useEffect(() => {
    // Mirror onto <html>: body background, overscroll, scrollbars, native
    // date/select popups and portalled dialogs live outside .app-shell.
    document.documentElement.dataset.theme = effectiveTheme;
    document.documentElement.style.colorScheme = effectiveTheme;
  }, [effectiveTheme]);
  const toggleTheme = () => ctx.patchSettings({ theme: effectiveTheme === "dark" ? "light" : "dark" });

  // Landing gating (src/lib/landing.ts): new/guest visitors see the
  // landing page first; returning users go straight into the app;
  // #landing (Profile link / shared URL) revisits it anytime.
  const showLanding = !authRequested && shouldShowLanding({
    onboarded: !!settings.onboarded, loggedIn: !!session.loggedIn,
    cloud: !!cloudUser, hash, dismissed: landingDismissed,
  }) && !locked;
  // Per-route document.title (browser tab, history, share sheets).
  // Hash routes are one indexable page for search engines; the title
  // still names the section the user is actually in.
  useEffect(() => {
    const t = (k: string) => STR[settings.language ?? "en"]?.[k] ?? STR.en?.[k] ?? k;
    const section = showLanding ? null
      : tab === "tools" ? t(toolsView === "finder" ? "bestCardFinder" : toolsView === "emi" ? "emiCalculator" : toolsView === "points" ? "rewardPoints" : "cardInsights")
      : tab === "wallet" ? t(walletView === "coupon" ? "coupons" : walletView === "voucher" ? "vouchers" : walletView === "history" ? "usedExpired" : "giftCards")
      : tab === "offers" ? t("offers")
      : tab === "cards" ? t("myCards")
      : tab === "analytics" ? t("savingsAnalytics")
      : tab === "profile" ? t("settingsProfile")
      : tab === "help" ? t("helpSupport")
      : tab === "admin" ? t("admin")
      : tab === "assistant" ? t("offerAssistant")
      : t("home");
    document.title = section
      ? `${section} · My Card Offers`
      : "My Card Offers — Verified Offers for Your Indian Cards";
  }, [tab, toolsView, walletView, showLanding, settings.language]);
  routeStateRef.current = {
    tab, toolsView, walletView, offersPreset, showLanding,
    inApp: !!cloudUser || (!!settings.onboarded && !!session.loggedIn),
  };
  // Warm the lazy Landing chunk while the catalogue chunk loads, so the
  // two never waterfall; the skeleton below covers both.
  useEffect(() => {
    if (showLanding) void import("./components/Landing");
  }, [showLanding]);
  // Warm main route chunks once in-app (idle), Cards first.
  useEffect(() => {
    if (showLanding || locked) return;
    const ric = (window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
    if (ric) { const id = ric(preloadRouteChunks, { timeout: 1000 }); return () => window.cancelIdleCallback?.(id); }
    const t = window.setTimeout(preloadRouteChunks, 600);
    return () => window.clearTimeout(t);
  }, [showLanding, locked]);
  // In the app with no/unknown hash: stamp the current route (replace,
  // so Back isn't polluted). #landing/#card-design-preview untouched.
  useEffect(() => {
    if (!state.data) return; // wait until onboarded/session state is real
    const inApp = !!cloudUser || (!!settings.onboarded && !!session.loggedIn);
    const h = window.location.hash;
    const authMode = authModeForHash(h);
    if (false) {
    } else if (!locked && h && h !== "#" && !authMode && !parseHashRoute(h)
      && hashRouteName(h) !== "landing" && hashRouteName(h) !== "card-design-preview"
      && hashRouteName(h) !== "landing-top" && !hashRouteName(h).startsWith("lp-")) {
      // Initial unknown hash: say so once, then land in-app users on
      // their current route and guests on the landing.
      if (unknownHashRef.current !== h) {
        unknownHashRef.current = h;
        setToastState({ msg: `That page link (${h}) isn't recognised — showing ${inApp ? "your current section" : "the home page"} instead` });
      }
      writeHash(inApp ? hashForRoute(tab, toolsView, walletView, offersPreset) : "#landing", true);
    } else if (inApp && !locked && !h) {
      writeHash(hashForRoute(tab, toolsView, walletView, offersPreset), true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cloudUser, settings.onboarded, session.loggedIn, locked]);
  const dismissLanding = () => {
    setLandingDismissed(true);
    if (window.location.hash === "#landing") writeHash("#home", true);
    window.scrollTo({ top: 0 });
  };
  const runLandingAction = (action: LandingAction) => {
    if (action === "open") goTab("home");
    else if (action === "add") setForm({ kind: "card" });
    else if (action === "offers") goTab("offers");
    else if (action === "wallet") goTab("wallet");
    else if (action === "tools") {
      // Money tools live on the Tools tab (MoneyTools section).
      pendingScrollRef.current = "money-tools";
      setToolsView("emi"); setTab("tools"); writeHash("#money-tools");
      scrollToPending();
    }
  };
  const handleLandingAction = (action: LandingAction) => {
    const inApp = !!cloudUser || (!!settings.onboarded && !!session.loggedIn);
    dismissLanding();
    if (action === "signin") {
      setAuthRequested(true);
      setOnboardingStart((prev) => ({ step: 3, mode: "login", nonce: prev.nonce + 1 }));
      writeHash("#login");
      return;
    }
    if (inApp) { runLandingAction(action); return; }
    // Guest: go through onboarding/auth first, then run the action.
    setPendingLandingAction(action === "open" ? null : action);
    setOnboardingStart((prev) => ({
      step: 3, mode: "guest", nonce: prev.nonce + 1,
    }));
  };
  useEffect(() => {
    if (!pendingLandingAction) return;
    if (cloudUser || (settings.onboarded && session.loggedIn)) {
      runLandingAction(pendingLandingAction);
      setPendingLandingAction(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingLandingAction, settings.onboarded, session.loggedIn, cloudUser]);

  if (state.isPending) {
    return (
      <div className="min-h-screen bg-[var(--bg)] p-4" data-theme={themeAttr}>
        <div className="mx-auto max-w-3xl space-y-4 pt-10" aria-label="Loading your wallet">
          <div className="skeleton h-10 w-48 rounded-2xl" />
          <div className="grid grid-cols-2 gap-3">{[1, 2, 3, 4].map((i) => <div key={i} className="skeleton h-28 rounded-[var(--radius)]" />)}</div>
          <div className="skeleton h-52 rounded-[var(--radius)]" />
          <div className="skeleton h-40 rounded-[var(--radius)]" />
        </div>
      </div>
    );
  }
  if (state.error) {
    return (
      <div className="min-h-screen bg-[var(--bg)] p-4" data-theme={themeAttr}>
        <Empty icon={<WifiOff size={24} />} title="Couldn't load your wallet" sub="Something went wrong reading data saved on this device."
          action={<button type="button" className={btnPrimary} onClick={() => state.refetch()}>Retry</button>} />
      </div>
    );
  }

  const checkoutItems = ctx.wallet.filter((w) => (w.data.status === "active" || w.data.status === "partial")
    && (!w.data.expiry || daysLeft(w.data.expiry) >= 0));
  const isAdmin = cloudRole === "admin" || !!settings.adminHash;
  const unreadCount = ctx.reminders.filter((r) => !(settings.readReminderIds ?? []).includes(r.id)).length;
  const liveOfferCount = ctx.catalogueLoading ? null : liveCatalogueOffers(ctx.allCatalogue).length;
  const sidebarGroups: { label: string; items: { target: NavTarget; label: string; icon: ReactNode; active: boolean; badge?: number | null }[] }[] = [
    { label: "", items: [
      { target: "dashboard", label: ctx.t("dashboard"), icon: <Home size={18} />, active: tab === "home" },
    ] },
    { label: ctx.t("myWallet"), items: [
      { target: "cards", label: ctx.t("myCards"), icon: <CreditCard size={18} />, active: tab === "cards" },
      { target: "gift", label: ctx.t("giftCards"), icon: <Gift size={18} />, active: tab === "wallet" && (walletView === "gift" || walletView === "history") },
      { target: "coupons", label: ctx.t("coupons"), icon: <Ticket size={18} />, active: tab === "wallet" && walletView === "coupon" },
      { target: "vouchers", label: ctx.t("vouchers"), icon: <Ticket size={18} />, active: tab === "wallet" && walletView === "voucher" },
      { target: "savedOffers", label: ctx.t("savedOffers"), icon: <Heart size={18} />, active: tab === "offers" && offersPreset.tab === "mine" },
    ] },
    { label: ctx.t("discover"), items: [
      { target: "allOffers", label: ctx.t("allOffers"), icon: <LayoutGrid size={18} />, badge: liveOfferCount, active: tab === "offers" && offersPreset.tab === "discover" && !offersPreset.sourceType && offersPreset.category !== "Shopping" },
      { target: "bankOffers", label: ctx.t("bankOffers"), icon: <Landmark size={18} />, active: tab === "offers" && offersPreset.tab === "discover" && offersPreset.sourceType === "bank" },
      { target: "shoppingOffers", label: ctx.t("shoppingOffers"), icon: <ShoppingBag size={18} />, active: tab === "offers" && offersPreset.tab === "discover" && !offersPreset.sourceType && offersPreset.category === "Shopping" },
      { target: "merchantOffers", label: ctx.t("merchantOffers"), icon: <ShoppingBag size={18} />, active: tab === "offers" && offersPreset.tab === "discover" && offersPreset.sourceType === "merchant" },
    ] },
    { label: ctx.t("tools"), items: [
      { target: "finder", label: ctx.t("bestCardFinder"), icon: <Sparkles size={18} />, active: tab === "tools" && toolsView === "finder" },
      { target: "emi", label: ctx.t("emiCalculator"), icon: <Calculator size={18} />, active: tab === "tools" && toolsView === "emi" },
      { target: "points", label: ctx.t("rewardPoints"), icon: <Coins size={18} />, active: tab === "tools" && toolsView === "points" },
      { target: "analytics", label: ctx.t("savingsAnalytics"), icon: <TrendingUp size={18} />, active: tab === "analytics" && lastNav !== "transactions" },
      { target: "insights", label: ctx.t("cardInsights"), icon: <Gauge size={18} />, active: tab === "tools" && toolsView === "insights" },
      { target: "offerAssistant", label: ctx.t("offerAssistant"), icon: <Sparkles size={18} />, active: tab === "assistant" },
    ] },
    { label: ctx.t("account"), items: [
      { target: "transactions", label: ctx.t("transactions"), icon: <Receipt size={18} />, active: tab === "analytics" && lastNav === "transactions" },
      { target: "notifications", label: ctx.t("notifications"), icon: <Bell size={18} />, active: notifOpen }, // overlay highlight; aria-current suppressed below
      { target: "family", label: ctx.t("familyProfiles"), icon: <Users size={18} />, active: tab === "profile" && lastNav === "family" },
      { target: "profile", label: ctx.t("settings"), icon: <Settings size={18} />, active: tab === "profile" && lastNav !== "family" },
      { target: "help", label: ctx.t("helpSupport"), icon: <HelpCircle size={18} />, active: tab === "help" },
    ] },
    ...(isAdmin ? [{ label: ctx.t("admin"), items: [
      { target: "admin" as NavTarget, label: ctx.t("admin"), icon: <ShieldCheck size={18} />, active: tab === "admin" },
    ] }] : []),
  ];
  const pageTitle = sidebarGroups.flatMap((g) => g.items).find((i) => i.active)?.label
    ?? (tab === "wallet" ? ctx.t("wallet") : ctx.t("dashboard"));
  // Restored black+white mobile bottom nav: Home · Cards · Offers ·
  // Finder · Profile (pre-Fresh-Fintech layout).
  // Bottom-nav parent for secondary tabs: Wallet→Cards, Finder tools→
  // Finder only on the Finder view (EMI/Points/Insights→Profile/more),
  // Analytics/Assistant/Help/Admin→Profile. Exact-tab matching left
  // those screens with NO highlight (live QA 2026-12-21).
  const bottomNavKey: Tab = tab === "wallet" ? "cards"
    : tab === "tools" ? (toolsView === "finder" ? "tools" : "profile")
    : ["analytics", "assistant", "help", "admin"].includes(tab) ? "profile"
    : tab;
  const nav: { key: Tab; label: string; icon: ReactNode }[] = [
    { key: "home", label: ctx.t("home"), icon: <Home size={20} /> },
    { key: "cards", label: ctx.t("cards"), icon: <CreditCard size={20} /> },
    { key: "offers", label: ctx.t("offers"), icon: <Ticket size={20} /> },
    { key: "tools", label: ctx.t("finderNav"), icon: <Sparkles size={20} /> },
    { key: "profile", label: ctx.t("profile"), icon: <User size={20} /> },
  ];

  return (
    <div className="app-shell min-h-screen bg-[var(--bg)] text-[var(--text)]" data-theme={themeAttr} data-gold={prefs.goldIntensity}>
      <span aria-hidden className="scroll-progress" />
      {showIntro && (
        <div className="intro-overlay" role="presentation" aria-hidden
          onClick={() => {
            try { sessionStorage.setItem("mco-intro-seen", "1"); } catch { /* private mode */ }
            setIntroDone(true);
          }}>
          <span className="intro-logo intro-sweep"><CreditCard size={44} /></span>
          <p className="intro-name text-[30px] font-bold tracking-tight text-white">My Card Offers</p>
          <span className="intro-hairline" />
          <p className="intro-tag text-[15px] font-medium text-[#F4F4F2]">{ctx.t("brandTagline")}</p>
        </div>
      )}
      {!online && (
        <div role="alert" className="offline-banner anim-banner">
          <WifiOff size={16} aria-hidden className="shrink-0" />
          <span>You're offline — your wallet is on this device, so everything still works.</span>
        </div>
      )}

      {showLanding ? (
        <main>
          {ctx.catalogueLoading ? (
            <div className="mx-auto max-w-3xl space-y-4 px-4 pt-16" aria-label="Loading">
              <div className="skeleton mx-auto h-14 w-72 rounded-2xl" />
              <div className="skeleton mx-auto h-52 max-w-xl rounded-2xl" />
            </div>
          ) : (
          <Suspense fallback={<div className="mx-auto max-w-3xl space-y-4 px-4 pt-16" aria-label="Loading">
            <div className="skeleton mx-auto h-14 w-72 rounded-2xl" />
            <div className="skeleton mx-auto h-52 max-w-xl rounded-2xl" />
          </div>}>
            <Landing
              offers={ctx.allCatalogue}
              language={settings.language ?? "en"}
              onToggleLanguage={() => ctx.patchSettings({ language: settings.language === "hi" ? "en" : "hi" })}
              onAction={handleLandingAction}
              returning={!!cloudUser || (!!settings.onboarded && !!session.loggedIn)}
              userCards={ctx.cards.filter((c) => !c.data.archived).map((c) => ({
                bank: c.data.bank, name: c.data.name, network: c.data.network, last4: c.data.last4,
              }))}
            />
          </Suspense>
          )}
        </main>
      ) : authRequested || ((!settings.onboarded || !session.loggedIn) && !cloudUser) ? (
        <main className="auth-main w-full max-w-none p-0">
          <Onboarding catalogue={ctx.allCatalogue} key={onboardingStart.nonce} returning={!session.loggedIn} theme={effectiveTheme} onToggleTheme={toggleTheme} language={settings.language ?? "en"} onToggleLanguage={() => ctx.patchSettings({ language: settings.language === "hi" ? "en" : "hi" })}
            initialStep={onboardingStart.step} initialAuthMode={onboardingStart.mode}
            onStart={(name) => {
              mutate(async () => {
                // prepareGuest preserves any existing guest wallet/demo
                // and never spreads a previous account's settings over it.
                const res = await api.prepareGuest(name);
                setSession(api.session()); setAuthRequested(false); writeHash("#home", true);
                toast(res.preserved > 0
                  ? "Welcome back — your guest wallet was kept exactly as it was"
                  : "Wallet ready — add your first card");
              });
            }}
            onLoadDemo={() => mutate(async () => {
              await api.continueAsGuest(); setSession(api.session()); setAuthRequested(false); writeHash("#home", true);
              const res = await api.seedDemo();
              toast(res.seeded ? "Demo wallet loaded"
                : res.reason === "already-demo" ? "Demo wallet is already loaded"
                : "Demo not loaded — this wallet already has data, and existing data is never cleared");
            })}
            onGoogle={async () => {
              try { await cloudSignInGoogle(); return null; }
              catch (err) { return err instanceof Error ? err.message : "Google sign-in failed."; }
            }}
            onAuth={async (mode, email, password, name, localOnly) => {
              try {
                if (isSupabaseConfigured && !localOnly) {
                  if (mode === "register") {
                    const { user, needsEmailConfirm } = await cloudSignUp(email, password, name);
                    if (needsEmailConfirm) {
                      toast("Account created — confirm your email, then log in");
                      return "Check your inbox to confirm your email, then log in.";
                    }
                    if (user) await handleCloudUser(user);
                  } else {
                    const user = await cloudSignIn(email, password);
                    await handleCloudUser(user);
                  }
                  setAuthRequested(false); writeHash("#home", true);
                  return null;
                }
                const res = mode === "register"
                  ? await api.register({ email, password, name })
                  : await api.login({ email, password });
                setSession(api.session());
                // Ensure this account has a profile + onboarded settings.
                const fresh = await api.getState();
                if (!fresh.settings?.onboarded) {
                  const profileId = "profile-main";
                  await api.upsertRecord({ id: profileId, kind: "profile", data: { name: res.user.name || name || "Me", color: "#111111" } });
                  await api.saveSettings({
                    settings: {
                      ...DEFAULT_SETTINGS, onboarded: true, sampleData: false,
                      activeProfileId: profileId,
                      user: { name: res.user.name || name, email: res.user.email, phone: "" },
                    },
                  });
                }
                invalidate();
                setAuthRequested(false); writeHash("#home", true);
                toast(mode === "register" ? "Account created — welcome" : `Welcome back, ${res.user.name || res.user.email}`);
                return null;
              } catch (err) {
                return err instanceof Error ? err.message : "Could not sign in.";
              }
            }} />
        </main>
      ) : locked ? (
        <main className="px-4 pb-10">
          <LockScreen onUnlock={async (pin) => {
            const ok = await verifyPin(pin, settings.appLock?.pinHash ?? "");
            if (ok) {
              // Upgrade legacy base64 PIN storage to salted SHA-256.
              if (!String(settings.appLock?.pinHash ?? "").startsWith("sha256:")) {
                const pinHash = await hashPin(pin);
                ctx.patchSettings({ appLock: { ...settings.appLock, pinHash } });
              }
              setLocked(false);
              lastActive.current = Date.now();
            }
            return ok;
          }} />
        </main>
      ) : (
        <div className="mx-auto flex w-full max-w-[1440px] 2xl:max-w-[1680px]">
          <aside className={`sidebar sticky top-0 hidden h-dvh shrink-0 flex-col overflow-y-auto border-r border-[var(--border)] px-4 pb-6 pt-4 lg:flex ${sidebarCollapsed ? "w-[72px]" : "w-[248px]"}`} aria-label="Main">
            <div className={`flex items-start gap-2.5 ${sidebarCollapsed ? "flex-col items-center" : ""}`}>
              <span aria-hidden className="master-brand-mark flex h-11 w-11 shrink-0 items-center justify-center">
                <CreditCard size={24} />
              </span>
              {!sidebarCollapsed && (
                <span className="min-w-0 flex-1">
                  <span className="sidebar-brand-name block text-[17px] font-bold leading-tight tracking-tight">My Card Offers</span>
                  <span className="sidebar-brand-tagline mt-1.5 block text-xs leading-snug">{ctx.t("brandTagline")}</span>
                </span>
              )}
              <button type="button" aria-label={sidebarCollapsed ? ctx.t("expandSidebar") : ctx.t("collapseSidebar")}
                title={sidebarCollapsed ? ctx.t("expandSidebar") : ctx.t("collapseSidebar")}
                aria-expanded={!sidebarCollapsed}
                onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
                className="sidebar-collapse flex min-h-11 min-w-11 items-center justify-center rounded-full transition">
                {sidebarCollapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
              </button>
            </div>
            <nav aria-label="Primary" className="mt-5 flex flex-col gap-4">
              {sidebarGroups.map((group, gi) => (
                <div key={group.label || `g${gi}`}>
                  {!sidebarCollapsed && group.label && <p className="mb-1 px-3 text-[11px] font-semibold uppercase tracking-[.08em] text-[var(--dim)]">{group.label}</p>}
                  <div className="flex flex-col gap-0.5">
                    {group.items.map((item) => (
                      <button key={item.target} type="button"
                        aria-current={item.active && item.target !== "notifications" ? "page" : undefined}
                        aria-label={item.badge != null ? `${item.label}, ${item.badge} live offers` : item.label} title={item.label}
                        onClick={() => ctx.goView(item.target)}
                        className={`flex min-h-11 items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors duration-100 ${sidebarCollapsed ? "justify-center" : ""} ${item.active ? "ref-nav-active" : "text-[var(--dim)] hover:bg-[var(--surface2)] hover:text-[var(--text)]"}`}>
                        <span className="relative flex shrink-0">
                          {item.icon}
                          {item.target === "notifications" && unreadCount > 0 && (
                            <span className="absolute -right-2 -top-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--bad)] px-0.5 text-[10px] font-bold text-white">{unreadCount}</span>
                          )}
                          {sidebarCollapsed && item.badge != null && (
                            <span aria-hidden className="absolute -right-2.5 -top-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--text)] px-0.5 text-[9px] font-bold tabular-nums text-[var(--bg)]">{item.badge}</span>
                          )}
                        </span>
                        {!sidebarCollapsed && <span className="sidebar-nav-label min-w-0 flex-1 text-left leading-snug">{item.label}</span>}
                        {!sidebarCollapsed && item.target === "notifications" && unreadCount > 0 && (
                          <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-[var(--bad)] px-1 text-[11px] font-bold text-white">{unreadCount}</span>
                        )}
                        {!sidebarCollapsed && item.badge != null && (
                          <span aria-label={`${item.badge} live offers`} className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-[var(--surface2)] px-1.5 text-[11px] font-bold tabular-nums text-[var(--dim)] ring-1 ring-inset ring-[var(--border)]">{item.badge}</span>
                        )}
                        {!sidebarCollapsed && item.active && item.badge == null && <ChevronRight size={16} aria-hidden />}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </nav>
            <button type="button" className="btn sidebar-quick-add mt-5 min-h-11" aria-label={ctx.t("quickAdd")}
              title={sidebarCollapsed ? ctx.t("quickAdd") : undefined} onClick={() => setQuickAdd(true)}>
              <Plus size={16} /> {!sidebarCollapsed && ctx.t("quickAdd")}
            </button>
            {/* Honest free-plan card (reference shows Premium; we have none) */}
            <button type="button" onClick={() => ctx.goView("finder")}
              aria-label={`${ctx.t("smartSaverFree")} — ${ctx.t("freePlanSub")}`}
              title={sidebarCollapsed ? ctx.t("smartSaverFree") : undefined}
              className={`ref-gold-card sidebar-saver mt-auto flex min-h-11 shrink-0 items-center gap-3 p-4 text-left transition hover:brightness-105 ${sidebarCollapsed ? "justify-center" : ""}`}>
              <Crown size={24} className="shrink-0" />
              {!sidebarCollapsed && (
                <span className="min-w-0">
                  <span className="sidebar-saver-title block text-[15px] font-bold leading-snug">{ctx.t("smartSaverFree")}</span>
                  <span className="sidebar-saver-sub block text-xs font-medium leading-snug opacity-90">{ctx.t("freePlanSub")}</span>
                </span>
              )}
            </button>
          </aside>

          <main className="min-w-0 flex-1 px-4 pb-[calc(13.5rem+env(safe-area-inset-bottom))] pt-4 lg:px-10 lg:pb-12 lg:pt-6">
            <div className="mobile-appbar sticky-appbar -mx-4 mb-4 flex items-center gap-1.5 px-4 py-2.5 lg:hidden">
              <span aria-hidden className="master-brand-mark flex h-9 w-9 shrink-0 items-center justify-center">
                <CreditCard size={18} />
              </span>
              <span className="mobile-brand min-w-0 flex-1 truncate font-bold text-[var(--text)]">My Card Offers</span>
              <button type="button" aria-label={settings.language === "hi" ? "Switch to English" : "हिंदी में बदलें"}
                onClick={() => ctx.patchSettings({ language: settings.language === "hi" ? "en" : "hi" })}
                className="appbar-lang flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full border border-[var(--border-strong)]/40 text-[11px] font-bold text-[var(--text)]">
                {settings.language === "hi" ? "हिं" : "EN"}
              </button>
              <button type="button" aria-label={effectiveTheme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
                onClick={toggleTheme}
                className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full border border-[var(--border-strong)]/40 text-[var(--text)]">
                {effectiveTheme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
              </button>
              <button type="button" aria-label={ctx.t("settingsProfile")} onClick={() => goTab("profile")}
                className="appbar-profile flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full border border-[var(--border-strong)]/40 text-[var(--text)]">
                <Avatar name={settings.user?.name || ""} size={28} />
              </button>
              <button type="button" aria-label={ctx.t("logout")} title={ctx.t("logout")} onClick={() => void handleLogout()}
                className="appbar-logout flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full border border-[var(--border-strong)]/40 text-[var(--text)]">
                <LogOut size={18} />
              </button>
              <button type="button" aria-label={ctx.t("searchEverything")} onClick={() => setSearchOpen(true)}
                className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full border border-[var(--border-strong)]/40 text-[var(--text)]">
                <Search size={18} />
              </button>
              <button type="button" aria-label={`${ctx.t("notifications")}${unreadCount ? `, ${unreadCount} unread` : ""}`}
                onClick={() => setNotifOpen(true)}
                className="relative flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full border border-[var(--border-strong)]/40 text-[var(--text)]">
                <Bell size={18} />
                {unreadCount > 0 && <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-[var(--bad)] px-1 text-[11px] font-bold text-white">{unreadCount}</span>}
              </button>
            </div>
            <header className="sticky-appbar mb-5 hidden items-center gap-3 py-3 lg:flex">
              <h2 className="sr-only">{pageTitle}</h2>
              <button type="button" onClick={() => setSearchOpen(true)}
                aria-label={ctx.t("searchPill")}
                className="ref-search flex min-h-11 max-w-[560px] flex-1 items-center gap-3 px-5 py-3 text-left text-sm text-[var(--dim)] transition">
                <Search size={18} className="shrink-0 text-[var(--text)]" />
                <span className="min-w-0 flex-1 truncate">{ctx.t("searchPill")}</span>
                <kbd aria-hidden className="shrink-0 rounded-md border border-[var(--border)] px-1.5 py-0.5 text-[11px] font-semibold text-[var(--dim)]">⌘K</kbd>
              </button>
              <span className="flex-1" />
              <button type="button" aria-label={settings.language === "hi" ? "Switch to English" : "हिंदी में बदलें"}
                onClick={() => ctx.patchSettings({ language: settings.language === "hi" ? "en" : "hi" })}
                className="flex min-h-11 items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 text-sm font-semibold text-[var(--text)] transition hover:bg-[var(--surface2)]">
                <svg aria-hidden viewBox="0 0 24 24" className="h-5 w-5 shrink-0 rounded-full ring-1 ring-black/15">
                  <defs><clipPath id="india-flag-circle"><circle cx="12" cy="12" r="12" /></clipPath></defs>
                  <g clipPath="url(#india-flag-circle)">
                    <rect width="24" height="8" fill="#FF9933" />
                    <rect y="8" width="24" height="8" fill="#FFFFFF" />
                    <rect y="16" width="24" height="8" fill="#138808" />
                    <circle cx="12" cy="12" r="3.1" fill="none" stroke="#000080" strokeWidth="0.9" />
                    {Array.from({ length: 12 }, (_, i) => {
                      const a = (i * Math.PI) / 6;
                      return <line key={i} x1={12} y1={12} x2={12 + 2.9 * Math.cos(a)} y2={12 + 2.9 * Math.sin(a)} stroke="#000080" strokeWidth="0.55" />;
                    })}
                    <circle cx="12" cy="12" r="0.7" fill="#000080" />
                  </g>
                </svg>
                {settings.language === "hi" ? "हिन्दी" : "English"}
              </button>
              <button type="button" aria-label={effectiveTheme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
                title={effectiveTheme === "dark" ? "Light theme" : "Dark theme"}
                onClick={toggleTheme}
                className="flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] transition hover:bg-[var(--surface2)]">
                {effectiveTheme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
              </button>
              <button type="button" aria-label={`${ctx.t("notifications")}${unreadCount ? `, ${unreadCount} unread` : ""}`}
                title={ctx.t("notifications")} onClick={() => setNotifOpen(true)}
                className="relative flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] transition hover:bg-[var(--surface2)]">
                <Bell size={18} />
                {unreadCount > 0 && <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-[var(--bad)] px-1 text-[11px] font-bold text-white">{unreadCount}</span>}
              </button>
              <button type="button" aria-label={ctx.t("settingsProfile")} title={ctx.t("settingsProfile")} onClick={() => goTab("profile")}
                className="flex min-h-11 items-center gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] py-1 pl-1 pr-4 transition hover:bg-[var(--surface2)]">
                <Avatar name={settings.user?.name || ""} size={36} />
                <span className="max-w-[120px] truncate text-sm font-semibold text-[var(--text)]">
                  {(settings.user?.name || "Me").trim().split(/\s+/)[0]}
                </span>
              </button>
              <button type="button" aria-label={ctx.t("logout")} title={ctx.t("logout")} onClick={() => void handleLogout()}
                className="flex min-h-11 items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 text-sm font-semibold text-[var(--text)] transition hover:bg-[var(--surface2)]">
                <LogOut size={17} /> {ctx.t("logout")}
              </button>
            </header>
            {migration && cloudUser && (
              <section className={`${cardCls} mb-5 p-5`} aria-label="Upload local wallet">
                <h2 className="font-bold text-[var(--text)]">Upload your on-device wallet?</h2>
                <p className="mt-1 text-sm text-[var(--dim)]">
                  Found {migration.map((m) => `${m.count} items (${m.label})`).join(", ")}.
                  Uploading copies them into your private Supabase account; the local copy stays as a backup.
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {migration.map((m) => (
                    <button key={m.userId} type="button" className={btnPrimary} onClick={() => mutate(async () => {
                      const snap = api.localSnapshot(m.userId);
                      const { pushed, failed } = await pushCloudWallet(cloudUser, cloudRole,
                        snap.records.filter((r) => !r.deletedAt), snap.settings ?? settings);
                      localStorage.setItem(`my-card-offers:migration-dismissed:${cloudUser.id}`, "1");
                      setMigration(null);
                      syncedUid.current = "";
                      await handleCloudUser(cloudUser);
                      toast(failed.length
                        ? `Uploaded ${pushed} items; ${failed.length} failed: ${failed[0]}`
                        : `Uploaded ${pushed} items to your account`);
                    })}>Upload {m.label}</button>
                  ))}
                  <button type="button" className={btnGhost} onClick={() => {
                    localStorage.setItem(`my-card-offers:migration-dismissed:${cloudUser.id}`, "1");
                    setMigration(null);
                  }}>Not now</button>
                </div>
              </section>
            )}
            {cloudUser && (
              <p className="mb-4 text-xs font-semibold text-[var(--dim)]" role="status">
                {cloudSyncing ? "Syncing with Supabase…" : `Synced with Supabase as ${cloudUser.email}${cloudRole === "admin" ? " (admin)" : ""}${pendingSyncCount(cloudUser.id) ? ` · ${plural(pendingSyncCount(cloudUser.id), "change", "changes")} queued` : ""}`}
              </p>
            )}
            <LazyBoundary label="Page"><Suspense fallback={<div className="skeleton flex h-64 items-center justify-center rounded-2xl text-sm font-semibold text-[var(--dim)]" role="status" aria-label="Loading page">Loading…</div>}>
            <div key={tab} className="anim-page" style={{ "--page-x": `${pageX}px` } as CSSProperties}>
            {tab === "home" && <Dashboard ctx={ctx} />}
            {tab === "cards" && <CardsScreen ctx={ctx} detailId={detailCardId} onDetailConsumed={() => setDetailCardId(null)} />}
            {tab === "offers" && <OffersScreen ctx={ctx} />}
            {tab === "wallet" && <WalletScreen ctx={ctx} />}
            {tab === "tools" && (
              <div className="space-y-6">
                <header className="page-header tools-page-header">
                  <div>
                    <h1 className="page-title">{toolsView === "finder" ? ctx.t("bestCardFinder") : toolsView === "insights" ? ctx.t("cardInsights") : ctx.t("tools")}</h1>
                    <p className="mt-1 text-sm text-[var(--dim)]">{toolsView === "finder" ? ctx.t("paySmarter") : ctx.t("tagline")}</p>
                  </div>
                  <button type="button" className={`${btnGhost} ai-entry-tools min-h-11`} aria-label={ctx.t("aiAssistantOpen")}
                    onClick={() => ctx.goView("offerAssistant")}><Sparkles size={16} /> {ctx.t("aiAddOffer")}</button>
                </header>
                {/* Tools tab strip: every tool reachable on mobile (audit fix) */}
                <div className="tools-tab-strip no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1" role="tablist" aria-label={ctx.t("tools")}>
                  {([
                    ["finder", ctx.t("bestCardFinder")],
                    ["emi", ctx.t("emiCalculator")],
                    ["points", ctx.t("rewardPoints")],
                    ["insights", ctx.t("cardInsights")],
                    ["offerAssistant", ctx.t("offerAssistant")],
                    ["analytics", ctx.t("savingsAnalytics")],
                  ] as [NavTarget, string][]).map(([target, label]) => {
                    const active = (target === "finder" && toolsView === "finder")
                      || (target === "emi" && toolsView === "emi")
                      || (target === "points" && toolsView === "points")
                      || (target === "insights" && toolsView === "insights");
                    return (
                      <button key={target} type="button" role="tab" aria-selected={active}
                        onClick={() => ctx.goView(target)}
                        className={`tools-tab ${chipCls} min-h-11 shrink-0 border px-4 ${active ? "tools-tab-active border-[var(--border-strong)]" : "border-[var(--border)]"}`}>
                        {label}
                      </button>
                    );
                  })}
                </div>
                <div key={toolsView} className="anim-section">
                {toolsView === "insights" ? (
                  <LazyBoundary label="Card Insights">
                  <Suspense fallback={<div className="skeleton h-64 rounded-2xl" aria-label="Loading Card Insights" />}>
                    <StitchSections
                      cards={ctx.cards.filter(cardIsActive)}
                      wallet={ctx.wallet}
                      savedOffers={ctx.offers.filter((o) => o.data.status === "active")}
                      savings={ctx.savings}
                      catalogue={ctx.allCatalogue}
                      matchedCounts={Object.fromEntries(ctx.cards.filter(cardIsActive).map((c) => [
                        c.id,
                        matchedOffersForCard(ctx.allCatalogue, c.data).length,
                      ]))}
                      spendControls={settings.spendControls}
                      onSaveSpendControls={(next) => { ctx.patchSettings({ spendControls: next }); toast("Spend controls saved"); }}
                      cur={ctx.cur} hideBal={ctx.hideBal} today={todayISO()} t={ctx.t} />
                  </Suspense>
                  </LazyBoundary>
                ) : (<>
                  <BestCardFinder ctx={ctx} />
                  <MoneyTools ctx={ctx} focus={toolsView} />
                </>)}
                </div>
              </div>
            )}
            {tab === "analytics" && (
              <div className="space-y-5">
                <header>
                  <h1 className="page-title">{ctx.t("savingsAnalytics")}</h1>
                  <p className="mt-1 text-sm text-[var(--dim)]">Real logged savings only — nothing estimated.</p>
                </header>
                <Analytics ctx={ctx} />
              </div>
            )}
            {tab === "assistant" && (
              <LazyBoundary label="Offer Assistant">
              <Suspense fallback={<div className="skeleton flex h-64 items-center justify-center rounded-2xl text-sm font-semibold text-[var(--dim)]" role="status" aria-label="Loading Offer Assistant">Loading My Card AI…</div>}>
                <OfferAssistant catalogue={ctx.allCatalogue} language={settings.language ?? "en"}
                  cloudRole={cloudUser ? cloudRole : null} toast={toast}
                  userKey={cloudUser?.id ?? cloudUser?.email ?? "guest-local"}
                  isAdmin={isAdmin}
                  userCards={ctx.cards.filter(cardIsActive).map((c) => ({
                    name: String(c.data.name ?? ""), bank: String(c.data.bank ?? ""),
                    type: String(c.data.type ?? ""), network: String(c.data.network ?? ""),
                  }))}
                  onApprove={(offer: ExtractedOffer, status: string) => {
                    ctx.save("adminOffer", uid("imported-offer"), {
                      merchant: offer.merchant ?? "", title: offer.title ?? "", category: offer.category ?? "Other",
                      issuer: offer.bank ?? "", terms: offer.terms ?? offer.title ?? "",
                      discountType: offer.discountPercent !== null || offer.cashbackPercent !== null ? "percent" : "flat",
                      discountValue: offer.discountPercent ?? offer.cashbackPercent ?? offer.discountFlat ?? offer.cashbackAmount ?? 0,
                      upTo: offer.upTo, minSpend: offer.minSpend ?? 0, maxBenefit: offer.maxDiscount ?? 0,
                      code: offer.promoCode ?? "", validFrom: offer.startDate ?? "", validTill: offer.endDate ?? "",
                      sourceUrl: offer.sourceUrl ?? "", sourceType: "merchant", scope: "bank",
                      timing: offer.applicableDays ?? "", emiOnly: !!offer.emiEligible,
                      eligibleCards: offer.eligibleCards ?? `${offer.bank ?? ""} ${offer.cardType ?? ""} cards`.trim(),
                      verified: false, verificationStatus: status, importedVia: "offer-assistant",
                      lastVerified: todayISO(), status: "active",
                    });
                    toast("Offer added to your catalogue view with its verification label");
                  }} />
              </Suspense>
              </LazyBoundary>
            )}
            {tab === "help" && <HelpScreen ctx={ctx} />}
            {tab === "admin" && (
              <div className="space-y-5">
                <header>
                  <h1 className="page-title">{ctx.t("admin")}</h1>
                </header>
                <AdminPanel ctx={ctx} />
              </div>
            )}
            {tab === "profile" && (
              <ProfileScreen ctx={ctx} allRecords={allRecords}
                onImport={(records, importedSettings) => mutate(async () => {
                  await api.importState({ records, settings: importedSettings });
                  const { user, role } = cloudRef.current;
                  if (user) {
                    const { pushed, failed } = await pushCloudWallet(user, role,
                      records.map((r) => ({ ...r, deletedAt: null })), importedSettings ?? settings);
                    toast(failed.length
                      ? `Imported locally; ${pushed} synced, ${failed.length} failed: ${failed[0]}`
                      : `Imported and synced ${pushed} items to Supabase`);
                  }
                })}
                onClearAll={() => mutate(async () => {
                  const { user } = cloudRef.current;
                  if (user) await clearCloudWallet(user);
                  await api.clearAll(); setLocked(false);
                  setSession(api.session()); setAuthRequested(false);
                  writeHash("#landing", true);
                  toast(user ? "All data deleted from Supabase and this device" : "All data deleted from this device");
                })}
                onLockNow={() => setLocked(true)} />
            )}
            </div>
            </Suspense></LazyBoundary>
          </main>
        </div>
      )}

      {settings.onboarded && session.loggedIn && !locked && !showLanding && (
        <>
          {tab !== "offers" && <button type="button" aria-label="Quick add" onClick={() => setQuickAdd(true)}
            className="quick-add-fab btn-glow anim-fab group fixed bottom-[calc(6.25rem+env(safe-area-inset-bottom))] right-[max(1rem,env(safe-area-inset-right))] z-40 flex h-14 w-14 items-center justify-center rounded-full transition lg:hidden"
            onClickCapture={() => keyActionFeedback("open")}>
            <Plus size={24} className="transition-transform duration-300 group-hover:rotate-90 group-active:rotate-45" />
          </button>}
          <nav aria-label="Main" className="bottom-nav fixed inset-x-3 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-40 lg:hidden">
            <div className="relative mx-auto grid max-w-lg grid-cols-5 glass-nav rounded-2xl border p-1.5 pb-safe">
              {nav.some((n) => n.key === bottomNavKey) && (
                <span aria-hidden className="nav-indicator absolute left-1.5 top-1.5 h-[3px] rounded-full"
                  style={{ width: "calc((100% - 0.75rem) / 5)", transform: `translateX(${nav.findIndex((n) => n.key === bottomNavKey) * 100}%)` }} />
              )}
              {nav.map((n) => (
                <button key={n.key} type="button" aria-current={bottomNavKey === n.key ? "page" : undefined} onClick={() => goTab(n.key)}
                  className={`relative z-10 flex min-w-0 flex-col items-center gap-0.5 rounded-xl py-2 text-[11px] font-semibold transition-colors duration-300 ${bottomNavKey === n.key ? "text-[var(--accent)]" : "text-[var(--dim)]"}`}>
                  <span key={String(bottomNavKey === n.key)} className={bottomNavKey === n.key ? "anim-pop flex" : "flex"}>{n.icon}</span> <span className="max-w-full truncate">{n.label}</span>
                </button>
              ))}
            </div>
          </nav>
        </>
      )}

      {quickAdd && (
        <Sheet title={ctx.t("quickAdd")} onClose={() => setQuickAdd(false)}>
          <button type="button" aria-label={ctx.t("aiAssistantOpen")}
            className={`${cardCls} ai-entry-quickadd anim-stagger hover-lift mb-3 flex min-h-11 w-full items-center gap-4 p-5 text-left`}
            onClick={() => { setQuickAdd(false); ctx.goView("offerAssistant"); }}>
            <span className="ref-medallion shrink-0" style={{ width: 48, height: 48 }}><Sparkles size={24} /></span>
            <span className="min-w-0 flex-1">
              <span className="block font-bold text-[var(--text)]">{ctx.t("aiAddOffer")}</span>
              <span className="mt-0.5 block text-sm text-[var(--dim)]">{ctx.t("aiAssistantSub")}</span>
            </span>
            <ArrowRight size={20} className="shrink-0 text-[var(--accent)]" aria-hidden />
          </button>
          <div className="grid grid-cols-2 gap-3">
            {([
              ["card", "Card", <CreditCard key="i" size={24} />, undefined],
              ["offer", "Offer", <Ticket key="i" size={24} />, undefined],
              ["wallet", "Gift card", <Gift key="i" size={24} />, "gift"],
              ["wallet", "Coupon", <ShoppingBag key="i" size={24} />, "coupon"],
              ["wallet", "Voucher", <Ticket key="i" size={24} />, "voucher"],
            ] as [string, string, ReactNode, string | undefined][]).map(([kind, label, icon, presetKind2], i) => (
              <button key={label} type="button" style={stagger(i)} className={`${cardCls} anim-stagger hover-lift flex flex-col items-center gap-2 p-6 font-bold text-[var(--text)] ${label === "Voucher" ? "quick-add-wide col-span-2 flex-row justify-center" : ""}`}
                onClick={() => { setQuickAdd(false); setForm({ kind, presetKind2 }); }}>
                <span className="text-[var(--accent)]">{icon}</span> {label}
              </button>
            ))}
          </div>
          <button type="button" className={`${btnGhost} mt-4 w-full`} onClick={() => { setQuickAdd(false); goTab("offers"); }}>
            <BadgeCheck size={16} /> Browse verified offers instead
          </button>
        </Sheet>
      )}

      {form && (
        <Sheet title={`${form.rec ? "Edit" : "New"} ${form.kind === "card" ? "card" : form.kind === "offer" ? "offer" : form.presetKind2 === "voucher" ? "voucher" : form.presetKind2 === "coupon" ? "coupon" : "gift card / coupon / voucher"}`}
          onClose={() => setForm(null)} wide>
          {form.kind === "card" && !form.rec
            ? <AddCardForm ctx={ctx} onClose={() => setForm(null)}
                onAdded={(id) => { goTab("cards"); setDetailCardId(id); }} />
            : <RecordForm kind={form.kind} rec={form.rec} ctx={ctx} presetKind2={form.presetKind2} presetBrand={form.presetBrand} onClose={() => setForm(null)} />}
        </Sheet>
      )}
      {searchOpen && (
        <CommandPalette ctx={ctx} onClose={() => setSearchOpen(false)}
          onOpenCard={(id) => { goTab("cards"); setDetailCardId(id); }}
          onAction={(actionId) => {
            switch (actionId) {
              case "add-card": setForm({ kind: "card" }); break;
              case "add-gift": setForm({ kind: "wallet", presetKind2: "gift" }); break;
              case "add-coupon": setForm({ kind: "wallet", presetKind2: "coupon" }); break;
              case "finder": ctx.goView("finder"); break;
              case "search-offers": ctx.goView("allOffers"); break;
              case "gift-wallet": ctx.goView("gift"); break;
              case "coupons": ctx.goView("coupons"); break;
              case "rewards": ctx.goView("points"); break;
              case "analytics": ctx.goView("analytics"); break;
              case "notifications": setNotifOpen(true); break;
              case "theme-toggle":
                toggleTheme();
                break;
              case "language-toggle":
                ctx.patchSettings({ language: settings.language === "hi" ? "en" : "hi" });
                break;
              case "settings": goTab("profile"); break;
              case "offer-assistant": ctx.goView("offerAssistant"); break;
            }
          }} />
      )}
      {notifOpen && <Notifications ctx={ctx} onClose={() => setNotifOpen(false)} />}
      {markUsedRec && <MarkUsed rec={markUsedRec} ctx={ctx} onClose={() => setMarkUsedRec(null)} />}
      {reportOffer && <ReportSheet offer={reportOffer} ctx={ctx} onClose={() => setReportOffer(null)} />}
      {suggestOpen && <SuggestSheet ctx={ctx} onClose={() => setSuggestOpen(false)} />}
      {checkoutId && (
        <Checkout items={checkoutItems.length ? checkoutItems : ctx.wallet} startId={checkoutId} ctx={ctx} onClose={() => setCheckoutId(null)} />
      )}

      {toastState && (
        <div role="status" aria-live="polite" className="toast anim-toast fixed bottom-safe-offset-24 left-1/2 z-[70] -translate-x-1/2 flex items-center gap-2 lg:bottom-6">
          <span className="min-w-0 flex-1 text-sm">{toastState.msg}</span>
          {toastState.undoId && (
            <button type="button" className="font-bold text-[var(--accent2)]" onClick={() => { ctx.restore(toastState.undoId!); setToastState(null); }}>Undo</button>
          )}
          <button type="button" aria-label="Dismiss" onClick={() => setToastState(null)}><X size={16} /></button>
        </div>
      )}
    </div>
  );
}

/* ---------------------------------------------------------- add-card flow */
function AddCardForm({ ctx, onClose, onAdded }: {
  ctx: AppCtx; onClose: () => void; onAdded: (id: string) => void;
}) {
  const customCards: CatalogCard[] = [
    ...ctx.remoteCatalogCards.filter((c) => !CARD_CATALOG.some((s) => s.id === c.id)),
    ...ctx.catalogCards.map((r) => ({
    id: r.id, bank: r.data.bank, name: r.data.name, type: r.data.type,
    networks: r.data.networks ?? [r.data.network ?? "Visa"], tier: r.data.tier ?? "Custom",
    rewardType: r.data.rewardType ?? "Reward points", annualFee: null,
  }))];
  const [bank, setBank] = useState("HDFC Bank");
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<CatalogCard | null>(null);
  const [custom, setCustom] = useState(false);
  const [customName, setCustomName] = useState("");
  const [type, setType] = useState<"Credit" | "Debit">("Credit");
  const [network, setNetwork] = useState("Visa");
  const [last4, setLast4] = useState("");
  const [expiry, setExpiry] = useState("");
  const [nickname, setNickname] = useState("");
  const [billingDay, setBillingDay] = useState("");
  const [dueDay, setDueDay] = useState("");
  const [customBank, setCustomBank] = useState("");
  const [error, setError] = useState("");
  const [dupId, setDupId] = useState<string | null>(null);
  const [customCardDesign, setCustomCardDesign] = useState<CardDesignConfig>(() =>
    customDesign({ primaryColor: "#111111", secondaryColor: "#2B2B2B" }));
  const previewDesign: CardDesignConfig = picked
    ? designForCatalogCard(picked)
    : custom
      ? customCardDesign
      : designForUserCard({ bank: bank === "Other" ? "" : bank, name: query, type, tier: "Mid" });
  const previewName = custom ? (customName.trim() || "Your card") : (picked?.name ?? (query.trim() || "Your card"));
  const previewBank = picked?.bank ?? (bank === "Other" ? (customBank.trim() || "Your bank") : bank);

  const suggestions = searchCatalog(query, bank, customCards).slice(0, 8);

  const pick = (card: CatalogCard) => {
    setError(""); setDupId(null);
    setPicked(card); setCustom(false);
    setBank(brandOf(card.bank)); setType(card.type); setNetwork(card.networks[0] ?? "Visa");
    setQuery(card.name);
  };

  return (
    <form className="space-y-4" onChange={() => { setError(""); setDupId(null); }} onSubmit={(e) => {
      e.preventDefault();
      const name = custom ? customName.trim() : picked?.name;
      const finalBank = picked ? picked.bank : bank === "Other" ? customBank.trim() : bank;
      if (!name) { setError(custom ? "Enter your card name." : "Pick your card from the list, or choose “Add custom card”."); return; }
      if (!finalBank) { setError("Choose your bank."); return; }
      if (!/^\d{4}$/.test(last4)) { setError("Enter exactly the last 4 digits."); return; }
      for (const [label, val] of [["Bill date", billingDay], ["Due date", dueDay]] as const) {
        if (val.trim() !== "" && !(Number(val) >= 1 && Number(val) <= 28)) {
          setError(`${label} must be a day between 1 and 28, or left blank.`); return;
        }
      }
      const dup = findDuplicateCard(ctx.allCards,
        { bank: finalBank, name, type, last4, catalogId: picked?.id ?? "" });
      if (dup) { setDupId(dup.id); setError(duplicateCardError(dup)); return; }
      const m = /^(\d{2})\/(\d{2})$/.exec(expiry);
      if (!m || Number(m[1]) < 1 || Number(m[1]) > 12) { setError("Expiry must look like MM/YY with a real month."); return; }
      if (cardIsExpired({ data: { expiry } })) {
        setError("That expiry is in the past — check the MM/YY on the card. Expired cards don't match offers."); return;
      }
      const id = uid("card");
      ctx.save("card", id, {
        bank: finalBank, name, nickname: nickname.trim(), network, type, last4, expiry,
        catalogId: picked?.id ?? "", tier: picked?.tier ?? "Custom",
        rewardType: picked?.rewardType ?? "", annualFee: picked?.annualFee ?? 0,
        design: custom ? customCardDesign : undefined,
        gradient: [previewDesign.primaryColor, previewDesign.secondaryColor],
        points: 0, baseRewardPercent: 0,
        creditLimit: 0, creditUsed: 0, feeWaiverTarget: 0, feeWaiverSpent: 0,
        billingDay: type === "Credit" && billingDay.trim() !== "" ? Number(billingDay) : 0,
        dueDay: type === "Credit" && dueDay.trim() !== "" ? Number(dueDay) : 0,
        dueDayEntered: type === "Credit" && dueDay.trim() !== "",
        benefits: [], archived: false,
        profileId: ctx.settings.activeProfileId, shared: false,
      });
      ctx.toast(picked?.placeholder
        ? "Card added as a generic tier — edit it to the exact name printed on your card"
        : "Card added — here are its offers");
      onAdded(id);
      onClose();
    }}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Select bank">
          <select aria-label="Select bank" className={inputCls} value={bank}
            onChange={(e) => {
              setBank(e.target.value); setPicked(null); setQuery("");
              setCustom(false); setCustomName(""); setCustomBank("");
              setType("Credit"); setNetwork("Visa");
            }}>
            {CATALOG_BRANDS.map((b) => (
              <option key={b} value={b}>{b === "SBI" ? "SBI (incl. SBI Card)" : b}</option>
            ))}
            <option value="Other">Other bank…</option>
          </select>
        </Field>
        <Field label="Search your card">
          <input aria-label="Search card name" className={inputCls} value={query}
            placeholder="e.g. Regalia, Cashback, Amazon Pay"
            onChange={(e) => {
              setQuery(e.target.value);
              if (picked) { setType("Credit"); setNetwork("Visa"); }
              setPicked(null); setCustom(false);
            }} />
        </Field>
      </div>

      {bank === "Other" && !picked && (
        <Field label="Your bank name">
          <input aria-label="Custom bank name" className={inputCls} value={customBank}
            onChange={(e) => setCustomBank(e.target.value)} placeholder="e.g. Saraswat Bank" />
        </Field>
      )}
      <div className="flex flex-col items-center gap-2" aria-label="Card preview">
        <CardVisual design={previewDesign} bank={previewBank} name={previewName}
          network={network} type={type} last4={last4} expiry={expiry} nickname={nickname}
          hideDetails={!!ctx.settings.hideCardDetails} size="md" />
        <p className="text-center text-xs font-semibold text-[var(--text)]" role="status">
          {picked ? `Selected: ${picked.bank} ${picked.name} · ${picked.type} · ${network}${picked.placeholder ? " · generic tier placeholder — not a named card product; add a custom card for the exact name" : ""}`
            : custom ? "Custom card preview — check the name, type and network below"
            : "Preview only — pick your card from the list below, or add a custom card"}
        </p>
        <p className="text-center text-xs text-[var(--dim)]">{ctx.t("illustrativeNote")}</p>
      </div>

      {!custom && (
        <div className="space-y-2" role="listbox" aria-label="Matching cards">
          {suggestions.map((card) => (
            <button key={card.id} type="button" role="option" aria-selected={picked?.id === card.id}
              onClick={() => pick(card)}
              className={`flex w-full items-center gap-3 rounded-2xl border p-3 text-left transition ${picked?.id === card.id ? "border-[var(--accent)] bg-[var(--accent)]/10" : "border-[var(--border)] bg-[var(--surface)]"}`}>
              <CardVisual design={designForCatalogCard(card)} bank={card.bank} name={card.name}
                network={card.networks[0] ?? "Visa"} type={card.type}
                size="sm" tilt={false} style={{ width: 84, flexShrink: 0 }} />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold text-[var(--text)]">{card.bank} {card.name}</span>
                <span className="block text-xs text-[var(--dim)]">
                  {card.type} · {card.networks.join(" / ")} · {card.tier} · {card.rewardType}
                  {card.placeholder ? " · generic tier (pick-list placeholder)" : ""}
                  {card.status === "discontinued" ? " · discontinued (existing holders only)" : card.status === "closed-to-new" ? " · closed to new applications" : ""}
                  {` · Annual fee ${card.annualFee == null ? "—" : money(card.annualFee, ctx.cur)}`}
                </span>
              </span>
              {picked?.id === card.id && <Check size={18} className="text-[var(--accent)]" />}
            </button>
          ))}
          {suggestions.length === 0 && <p className="text-sm text-[var(--dim)]">No catalog card matches — add it as a custom card below.</p>}
          <p className="text-xs text-[var(--dim)]">
            Debit Classic / Platinum / Signature-Premium entries are generic tier placeholders.
            Not your exact card? Add a custom card with its exact name.
          </p>
          <button type="button" className={btnGhost} onClick={() => {
            setError(""); setDupId(null);
            setCustom(true); setPicked(null);
            if (!customName.trim() && query.trim()) setCustomName(query.trim());
          }}>
            <Plus size={16} /> Add custom card
          </button>
        </div>
      )}

      {custom && (
        <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Card name">
            <input aria-label="Custom card name" className={inputCls} value={customName}
              onChange={(e) => setCustomName(e.target.value)} placeholder="Your exact card name" />
          </Field>
          <Field label="Type">
            <select aria-label="Card type" className={inputCls} value={type} onChange={(e) => setType(e.target.value as "Credit" | "Debit")}>
              <option>Credit</option><option>Debit</option>
            </select>
          </Field>
        </div>
        <DesignPicker design={customCardDesign} onChange={setCustomCardDesign} />
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Network">
          <select aria-label="Network" className={inputCls} value={network} onChange={(e) => setNetwork(e.target.value)}>
            {(picked ? picked.networks : ["Visa", "Mastercard", "RuPay", "Amex", "Diners"]).map((n) => <option key={n}>{n}</option>)}
          </select>
        </Field>
        <Field label="Last 4 digits only">
          <input aria-label="Last 4 digits" inputMode="numeric" maxLength={4} className={inputCls}
            value={last4} onChange={(e) => setLast4(e.target.value.replace(/\D/g, ""))} placeholder="4821" />
        </Field>
        <Field label="Expiry (MM/YY)">
          <input aria-label="Expiry" className={inputCls} value={expiry}
            onChange={(e) => setExpiry(e.target.value)} placeholder="08/28" />
        </Field>
        <Field label="Nickname (optional)">
          <input aria-label="Nickname" className={inputCls} value={nickname}
            onChange={(e) => setNickname(e.target.value)} placeholder="e.g. Travel card" />
        </Field>
        {type === "Credit" && (
          <>
            <Field label="Bill date (day, optional)">
              <input aria-label="Billing day" type="number" min={1} max={28} className={inputCls} value={billingDay} onChange={(e) => setBillingDay(e.target.value)} />
            </Field>
            <Field label="Due date (day, optional)">
              <input aria-label="Due day" type="number" min={1} max={28} className={inputCls} value={dueDay} onChange={(e) => setDueDay(e.target.value)} />
            </Field>
          </>
        )}
      </div>
      <p className="flex items-center gap-2 text-xs text-[var(--dim)]">
        <ShieldCheck size={14} /> Last 4 digits only — never enter a full card number, CVV or PIN.
        After adding, you'll immediately see offers for this card, its bank and its network.
      </p>
      {error && (
        <div role="alert" className="rounded-xl bg-red-500/10 px-3 py-2 text-sm font-medium text-[var(--bad)]">
          <p>{error}</p>
          {dupId && ctx.allCards.find((c) => c.id === dupId) && (
            <button type="button" className={`${btnGhost} mt-2`}
              onClick={() => ctx.openForm("card", ctx.allCards.find((c) => c.id === dupId))}>
              <Pencil size={16} /> Edit existing card
            </button>
          )}
        </div>
      )}
      <div className="sheet-actions sticky bottom-0 -mx-1 bg-[var(--bg)] px-1 pb-1 pt-2"><button type="submit" className={`${btnPrimary} min-h-11 w-full`}>Add card & show its offers</button></div>
    </form>
  );
}

/* ------------------------------------------- report / suggest offer sheets */
function ReportSheet({ offer, ctx, onClose }: { offer: CatalogueOffer; ctx: AppCtx; onClose: () => void }) {
  const [reason, setReason] = useState("Expired");
  const [note, setNote] = useState("");
  return (
    <Sheet title="Report wrong / expired offer" onClose={onClose}>
      <form className="space-y-4" onSubmit={(e) => {
        e.preventDefault();
        ctx.save("report", uid("report"), {
          offerId: offer.id, merchant: offer.merchant, title: offer.title,
          reason, note: note.trim(), status: "pending", date: todayISO(),
        });
        ctx.toast("Thanks — report queued for admin review");
        onClose();
      }}>
        <p className="text-sm text-[var(--dim)]">{offer.merchant} · {offer.title}</p>
        <Field label="What's wrong?">
          <select aria-label="Report reason" className={inputCls} value={reason} onChange={(e) => setReason(e.target.value)}>
            <option>Expired</option><option>Terms changed</option><option>Code not working</option>
            <option>Wrong card/bank</option><option>Other</option>
          </select>
        </Field>
        <Field label="Details (optional)">
          <textarea aria-label="Report details" className={inputCls} rows={3} value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
        <p className="text-xs text-[var(--dim)]">Reports go to the admin review queue before anything changes publicly.</p>
        <button type="submit" className={`${btnPrimary} w-full`}>Send report</button>
      </form>
    </Sheet>
  );
}

function SuggestSheet({ ctx, onClose }: { ctx: AppCtx; onClose: () => void }) {
  const [merchant, setMerchant] = useState("");
  const [title, setTitle] = useState("");
  const [bank, setBank] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [expiry, setExpiry] = useState("");
  const [error, setError] = useState("");
  return (
    <Sheet title="Suggest an offer" onClose={onClose}>
      <form className="space-y-4" onSubmit={(e) => {
        e.preventDefault();
        if (!merchant.trim() || !title.trim()) { setError("Merchant and offer title are required."); return; }
        if (!/^https:\/\//.test(sourceUrl)) { setError("Add the official source link (https://…) so it can be verified."); return; }
        ctx.save("suggestion", uid("suggestion"), {
          merchant: merchant.trim(), title: title.trim(), bank: bank.trim(),
          sourceUrl, expiry, status: "pending", date: todayISO(),
        });
        ctx.toast("Thanks — suggestion queued for admin review");
        onClose();
      }}>
        <Field label="Merchant"><input aria-label="Merchant" className={inputCls} value={merchant} onChange={(e) => setMerchant(e.target.value)} placeholder="e.g. Swiggy" /></Field>
        <Field label="Offer"><input aria-label="Offer title" className={inputCls} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. 20% off up to ₹100" /></Field>
        <Field label="Bank / network"><input aria-label="Bank or network" className={inputCls} value={bank} onChange={(e) => setBank(e.target.value)} placeholder="e.g. HDFC Bank / RuPay" /></Field>
        <Field label="Official source link"><input aria-label="Source link" className={inputCls} value={sourceUrl} onChange={(e) => setSourceUrl(e.target.value)} placeholder="https://…" /></Field>
        <Field label="Expiry date (if known)"><input aria-label="Expiry" type="date" className={inputCls} value={expiry} onChange={(e) => setExpiry(e.target.value)} /></Field>
        {error && <p role="alert" className="text-sm font-medium text-[var(--bad)]">{error}</p>}
        <p className="text-xs text-[var(--dim)]">Suggestions are reviewed and verified against the source before they appear publicly. Unverified offers are labelled.</p>
        <button type="submit" className={`${btnPrimary} w-full`}>Send for review</button>
      </form>
    </Sheet>
  );
}

/* ---------------------------------------------------------------- admin */
function adminOfferToCatalogue(rec: Rec): CatalogueOffer {
  const d = rec.data;
  return {
    id: rec.id, merchant: d.merchant ?? "", category: d.category ?? "Other",
    title: d.title ?? "", terms: d.terms ?? d.title ?? "", issuer: d.issuer ?? d.bank ?? "",
    matchBanks: d.matchBanks ?? [String(d.issuer ?? d.bank ?? "").toLowerCase().split(" ")[0] ?? ""],
    matchNetworks: d.matchNetworks ?? [], eligibleCards: d.eligibleCards ?? d.issuer ?? "",
    discountType: d.discountType ?? "percent", discountValue: Number(d.discountValue) || 0,
    upTo: !!d.upTo, minSpend: d.minSpend ? Number(d.minSpend) : null,
    maxBenefit: d.maxBenefit ? Number(d.maxBenefit) : null, code: d.code ?? "",
    validFrom: d.validFrom || null, validTill: d.validTill || d.expiry || null,
    emiOnly: !!d.emiOnly, scope: d.scope ?? "bank", matchCardKeywords: d.matchCardKeywords,
    sourceType: d.sourceType ?? "bank", timing: d.timing ?? "",
    verified: !!d.verified, sourceUrl: d.sourceUrl ?? "", lastVerified: d.lastVerified ?? todayISO(),
  };
}

