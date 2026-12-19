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

import { Suspense, lazy, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
// Charts are lazy-loaded so recharts stays out of the initial bundle.
const MonthlyLine = lazy(() => import("./components/Charts").then((m) => ({ default: m.MonthlyLine })));
const CategoryPie = lazy(() => import("./components/Charts").then((m) => ({ default: m.CategoryPie })));
const MerchantBar = lazy(() => import("./components/Charts").then((m) => ({ default: m.MerchantBar })));
const ChartFallback = () => <div className="skeleton h-[200px] rounded-2xl" aria-label="Loading chart" />;
// Landing page is lazy-loaded: returning users go straight into the app
// and never download it; new/guest visitors get it as the entry screen.
const Landing = lazy(() => import("./components/Landing"));
import type { LandingAction } from "./components/Landing";
import { canonicalIssuers, shouldShowLanding } from "./lib/landing";
import {
  AlarmClock, ArrowLeftRight, BadgeCheck, Bell, BellOff, Calculator, CalendarDays, Camera, Coins,
  Check, ChevronLeft, ChevronRight, Copy, CreditCard, Download, ExternalLink,
  Eye, EyeOff, Gift, Heart, HelpCircle, Home, Landmark, LayoutGrid, Lock, Moon, PanelLeftClose, PanelLeftOpen, Pencil,
  GripVertical, ImagePlus, Layers, Pin, Plus, RefreshCw, ScanBarcode, Search, Settings, Share2, ShieldCheck, ShoppingBag, Sparkles,
  Star, Sun, Ticket, Trash2, TrendingUp, Upload, User, Wallet, WifiOff, X,
  ArrowRight, BarChart3, Crown, Flame, Receipt, Users, Zap,
  ArrowDown, ArrowUp, ChevronDown, Command, SlidersHorizontal, Gauge,
} from "lucide-react";
import { api, validateBackup } from "./services/api";
import {
  clearCloudWallet, cloudSession, cloudSignIn, cloudSignInGoogle, cloudSignOut,
  cloudSignUp, fetchRemoteCatalogue, flushOutbox, isSupabaseConfigured,
  onCloudAuthChange, pendingSyncCount, pullCloudWallet, pushCloudOp, pushCloudWallet,
} from "./services/supabase";
import type { User as CloudUser } from "@supabase/supabase-js";
import { CARD_CATALOG, CATALOG_BANKS, CATALOG_BRANDS, STARTER_CARDS, brandOf, searchCatalog, type CatalogCard } from "./data/cardCatalog";
import {
  catalogueMatchesCard, latestCatalogueVerifiedOn, isCatalogueLive, offerVerificationStatus,
  type CatalogueOffer, type VerificationStatus,
} from "./data/catalogue";
import {
  SMART_CATEGORIES, bestByCategory, compareWinner, giftMetrics, maskCode,
  rankPaymentOptions, type FinderOption, type PaymentMethodKind,
} from "./lib/finder";
import { buildInsights } from "./lib/insights";
import { filterCatalogueOffers, merchantFilterOptions } from "./lib/offerFilters";
import {
  RESEARCH_CAPABILITIES, SOURCE_DIRECTORY, budgetSnapshot, candidateToAdminOffer,
  coverageMap, emptyResearchState, generateResearchQueue, improvementBacklog,
  nextRunISO, normaliseCandidate, normaliseResearchState, qualityAudit, researchStats,
  transition, validateCandidate, type OfferCandidate, type ResearchJob, type ResearchState,
} from "./lib/research";
import { savingsJourney } from "./lib/savingsJourney";
import { buildSearchIndex, searchIndex, searchSuggestions } from "./lib/searchIndex";
import {
  WIDGET_IDS, filterPaletteActions, moveWidget, normalisePersonalisation,
  personalisationPatch, pushRecentSearch, recordMerchantSearch, toggleFavourite,
  toggleWidgetHidden, topMerchants, type Personalisation, type WidgetId,
} from "./lib/prefs";
import { keyActionFeedback, setFeedbackPrefs } from "./lib/feedback";
import { expiringSoonCounts, greetingPeriod, savingsSeries, shouldShowIntro } from "./lib/dashboard";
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
  buildReminders, daysLeft, emiCost, groupByExpiryMonth, hashPin, localTodayISO,
  offerBenefit, pointsNeededFor, pointsValue, shareOfferText, verifyPin,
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
const OfferAssistant = lazy(() => import("./components/OfferAssistant"));
const StitchSections = lazy(() => import("./components/StitchSections"));
import type { ExtractedOffer } from "./lib/offerImport";
import {
  assistantNotifications, finderOffersFromCommunity,
  loadCommunitySubmissions, loadPersonalOffers,
} from "./lib/communityOffers";

/* ------------------------------------------------------------------ types */
type D = Record<string, any>;
interface Rec { id: string; kind: string; data: D; deletedAt: string | null; updatedAt: string }
type Tab = "home" | "cards" | "offers" | "wallet" | "profile" | "tools" | "analytics" | "admin" | "help" | "assistant";
/** Every sidebar / quick-tool destination; each maps to a real view. */
type NavTarget =
  | "dashboard" | "cards" | "gift" | "coupons" | "vouchers" | "savedOffers"
  | "allOffers" | "bankOffers" | "shoppingOffers" | "merchantOffers"
  | "finder" | "emi" | "points" | "analytics" | "insights"
  | "transactions" | "notifications" | "family" | "profile" | "help" | "admin" | "offerAssistant" | "walletHistory";
type WalletView = "gift" | "coupon" | "voucher" | "history";
type ToolsView = "finder" | "emi" | "points" | "insights";
/** Hash routing: #offers #cards #finder #home #wallet #tools #analytics
 *  #profile #help #admin (+ sub-views). #landing and
 *  #card-design-preview are special screens, handled separately. */
interface HashRoute { tab: Tab; toolsView?: ToolsView; walletView?: WalletView; offersTab?: "discover" | "mine"; offersSourceType?: string; offersCategory?: string; scrollId?: string }
const HASH_ROUTES: Record<string, HashRoute> = {
  home: { tab: "home" }, dashboard: { tab: "home" },
  cards: { tab: "cards" }, offers: { tab: "offers" },
  "bank-offers": { tab: "offers", offersTab: "discover", offersSourceType: "bank" },
  "shopping-offers": { tab: "offers", offersTab: "discover", offersCategory: "Shopping" },
  "merchant-offers": { tab: "offers", offersTab: "discover", offersSourceType: "merchant" },
  "saved-offers": { tab: "offers", offersTab: "mine" },
  wallet: { tab: "wallet", walletView: "gift" },
  "gift-cards": { tab: "wallet", walletView: "gift" },
  coupons: { tab: "wallet", walletView: "coupon" },
  vouchers: { tab: "wallet", walletView: "voucher" },
  "wallet-history": { tab: "wallet", walletView: "history" },
  tools: { tab: "tools" },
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
const parseHashRoute = (hash: string): HashRoute | null =>
  HASH_ROUTES[hash.replace(/^#/, "").toLowerCase()] ?? null;
const hashForRoute = (tab: Tab, toolsView: ToolsView, walletView: WalletView): string =>
  tab === "tools" ? (toolsView === "finder" ? "#finder" : toolsView === "emi" ? "#emi" : toolsView === "insights" ? "#insights" : "#points")
    : tab === "wallet" ? (walletView === "coupon" ? "#coupons" : walletView === "voucher" ? "#vouchers" : walletView === "history" ? "#wallet-history" : "#wallet")
      : `#${tab}`;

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
    settings: "Settings", privacy: "Privacy", yourData: "Your data", profiles: "Profiles",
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
    expiringAllClear: "All clear — nothing expires in the next 7 days.",
    offersWord: "offers", offerWord: "offer", giftCardsWord: "gift cards", giftCardWord: "gift card", couponsWord: "coupons", couponWord: "coupon", andWord: "and",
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
    finalEffectiveCost: "Final effective cost",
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
    settings: "सेटिंग्स", privacy: "गोपनीयता", yourData: "आपका डेटा", profiles: "प्रोफ़ाइल",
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
    expiringAllClear: "सब ठीक है — अगले 7 दिनों में कुछ समाप्त नहीं होगा।",
    offersWord: "ऑफ़र", offerWord: "ऑफ़र", giftCardsWord: "गिफ्ट कार्ड", giftCardWord: "गिफ्ट कार्ड", couponsWord: "कूपन", couponWord: "कूपन", andWord: "और",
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
    finalEffectiveCost: "अंतिम प्रभावी लागत",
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
  },
};

/* ------------------------------------------------------------ app context */
interface AppCtx {
  settings: D;
  /** Brand registry with admin overrides applied (Smart Brand Identity). */
  brands: BrandEntry[];
  /** Phase 3 personalisation (normalised from settings, compat defaults). */
  prefs: Personalisation;
  patchPrefs: (patch: Partial<Personalisation>) => void;
  cards: Rec[]; offers: Rec[]; wallet: Rec[]; savings: Rec[];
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
  offersPreset: { tab: "discover" | "mine"; sourceType?: string; category?: string; nonce: number };
  toolsView: ToolsView;
  openForm: (kind: string, rec?: Rec, presetKind2?: string) => void;
  openCheckout: (rec: Rec) => void;
  markOfferUsed: (rec: Rec) => void;
  saveCatalogueOffer: (offer: CatalogueOffer) => void;
  cardName: (id: string) => string;
}
const copyText = async (text: string, toast: (m: string) => void, label = "Copied") => {
  try {
    await navigator.clipboard.writeText(text);
    keyActionFeedback("copy"); // sound/haptics only if user enabled them
    toast(`${label}: ${text}`);
  } catch { toast(text); }
};
/** Subtle magnetic pull on desktop (fine pointer, motion allowed). */
function Magnetic({ children, className }: { children: ReactNode; className?: string }) {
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
function CopyButton({ text, toast, label, className, children }: {
  text: string; toast: (m: string) => void; label: string;
  className?: string; children?: ReactNode;
}) {
  const [done, setDone] = useState(false);
  return (
    <button type="button" aria-label={done ? "Copied" : label} aria-live="polite"
      data-copy-state={done ? "copied" : "idle"}
      className={`${className ?? ""} ${done ? "copy-flash" : ""}`}
      onClick={async () => {
        await copyText(text, toast, label);
        setDone(true);
        setTimeout(() => setDone(false), 1600);
      }}>
      {done
        ? <span className="inline-flex items-center gap-1.5"><Check size={18} className="copy-done" /> Copied</span>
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
    try { await nav.share({ title: `${offer.merchant} offer`, text, url: offer.sourceUrl }); return; }
    catch { /* user cancelled or share failed — fall through to copy */ }
  }
  await copyText(text, toast, "Offer copied to share");
};

/* ------------------------------------------------------------- card tile */
/** A card counts for matching/finder/dashboard only when not archived/inactive. */
const cardIsActive = (c: Rec) => !c.data.archived && !c.data.inactive;
/** Reward points balance (new field rewardPoints, legacy points). */
const cardPoints = (d: D) => Number(d.rewardPoints ?? d.points ?? 0) || 0;

/** money(-0) / money(-0.4) must read ₹0, never ₹-0. */
const money = (n: number, cur = "INR", hide = false): string =>
  moneyRaw(!Number.isFinite(n) || Math.round(n) === 0 ? 0 : n, cur, hide);
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const normKey = (v: unknown) => String(v ?? "").trim().toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const CANON_BANK: Record<string, string> = {
  hsbc: "HSBC", "hsbc india": "HSBC", "hsbc bank": "HSBC",
  "yes bank": "YES Bank", yes: "YES Bank",
  "american express india": "American Express",
  "standard chartered india": "Standard Chartered",
  "dbs bank india": "DBS Bank", "au small finance bank": "AU Small Finance Bank",
};
const canonicalBankName = (v: unknown): string => {
  const raw = String(v ?? "").trim();
  return CANON_BANK[normKey(raw)] ?? raw;
};
const canonicalNetworkName = (v: unknown): string => {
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
const issuerFilterOptions = (issuers: string[]): string[] => [...new Set(
  issuers.flatMap((i) => String(i).split("/").map((x) => canonicalBankName(x)))
    .filter((x) => x && normKey(x) !== "all banks"),
)].sort((a, b) => a.localeCompare(b));
const issuerMatchesFilter = (issuer: string, filter: string): boolean =>
  filter === "all" || String(issuer).split("/").some((x) => canonicalBankName(x) === filter);
const networkFilterOptions = (networks: string[]): string[] =>
  [...new Set(networks.map(canonicalNetworkName).filter(Boolean))].sort();
/** Exact-duplicate card: same bank+name (canonical), same type when the
 *  card came from the catalogue, and same last4 when both are present
 *  (both blank also counts; one blank + one present does not). */
function findDuplicateCard(
  cards: Rec[],
  cand: { bank?: unknown; name?: unknown; type?: unknown; last4?: unknown; catalogId?: unknown },
  excludeId?: string,
): Rec | undefined {
  const bank = normKey(canonicalBankName(cand.bank));
  const name = normKey(cand.name);
  const last4 = String(cand.last4 ?? "").trim();
  if (!bank || !name) return undefined;
  return cards.find((c) => {
    if (excludeId && c.id === excludeId) return false;
    if (normKey(canonicalBankName(c.data.bank)) !== bank || normKey(c.data.name) !== name) return false;
    const catalogue = Boolean(cand.catalogId || c.data.catalogId);
    if (catalogue && cand.type && c.data.type
      && normKey(cand.type) !== normKey(c.data.type)) return false;
    const other4 = String(c.data.last4 ?? "").trim();
    return last4 === other4; // both present+equal, or both blank
  });
}
const duplicateCardError = (dup: Rec) =>
  `This card is already in your wallet (${dup.data.bank} ${dup.data.name}`
  + `${dup.data.last4 ? ` ending ${dup.data.last4}` : ""}). `
  + `Edit the existing card instead of adding it again — if this is a second physical card, add its different last 4 digits.`;
/** Friendly auth errors: never surface raw provider wording. */
function friendlyAuthError(raw: string): string {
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
function VerificationBadge({ offer, ctx }: { offer: CatalogueOffer; ctx: AppCtx }) {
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
function StarterCardsButton({ ctx, className }: { ctx: AppCtx; className?: string }) {
  const [open, setOpen] = useState(false);
  const missing = STARTER_CARDS.filter((s) => !ctx.cards.some((c) =>
    String(c.data.bank).toLowerCase() === s.bank.toLowerCase()
    && String(c.data.name).toLowerCase() === s.name.toLowerCase()));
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
                    <span className="flex-1 text-sm font-medium text-[var(--text)]">{s.bank} {s.name}</span>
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
function orderedCards(cards: Rec[], ctx: AppCtx): Rec[] {
  const order: string[] = ctx.settings.cardOrder ?? [];
  const rank = (id: string) => {
    const i = order.indexOf(id);
    return i === -1 ? order.length + 1 : i;
  };
  return [...cards].sort((a, b) => rank(a.id) - rank(b.id));
}
const photoAccountKey = (ctx: AppCtx) =>
  ctx.account?.id ?? ctx.settings.user?.email ?? "local";

/** Private card photo (IndexedDB, number-blurred at storage, never synced). */
function useCardPhoto(ctx: AppCtx, cardId: string): string | null {
  const [photo, setPhoto] = useState<string | null>(null);
  const accountKey = photoAccountKey(ctx);
  useEffect(() => {
    let alive = true;
    loadCardPhoto(accountKey, cardId).then((v) => { if (alive) setPhoto(v); }).catch(() => undefined);
    return () => { alive = false; };
  }, [accountKey, cardId]);
  return photo;
}

function CardTile({ rec, ctx, onClick, flippable = false, onOffers, size = "md" }: {
  rec: Rec; ctx: AppCtx; onClick?: () => void;
  flippable?: boolean; onOffers?: () => void; size?: "sm" | "md" | "lg";
}) {
  const d = rec.data;
  const [flipped, setFlipped] = useState(false);
  const photo = useCardPhoto(ctx, rec.id);
  const design = designForUserCard(d);
  const matched = ctx.allCatalogue.filter((o) => isCatalogueLive(o) && catalogueMatchesCard(o, d));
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
    <span className="absolute right-3 top-3 z-10 rounded-full bg-black/65 px-3 py-1 text-xs font-bold text-[#fafaf8] ring-1 ring-inset ring-[rgba(212,175,55,.5)]">{ctx.t("inactive")}</span>
  ) : null;
  if (flippable) {
    const benefits: D[] = Array.isArray(d.benefits) ? d.benefits : [];
    return (
      <div className={`relative ${d.inactive ? "opacity-60 saturate-50" : ""}`}>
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
function DesignPicker({ design, onChange }: {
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
function ExpandableTerms({ ctx, text, extra }: { ctx: AppCtx; text: string; extra?: ReactNode }) {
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

function offerValue(d: D): string {
  const v = Number(d.discountValue) || 0;
  switch (d.discountType) {
    case "percent": return `${d.upTo ? "Up to " : ""}${v}% off`;
    case "cashbackPercent": return `${v}% cashback`;
    case "cashbackFlat": return `₹${v.toLocaleString("en-IN")} cashback`;
    case "waiverPercent": return `${v}% waiver`;
    case "bogo": return "Buy 1 Get 1";
    case "cashback": return v <= 20 ? `${v}% cashback` : `₹${v.toLocaleString("en-IN")} cashback`;
    default: return `₹${v.toLocaleString("en-IN")} off`;
  }
}

function OfferCard({ rec, ctx, selectable, selected, onSelect, index = 0 }: {
  rec: Rec; ctx: AppCtx; selectable?: boolean; selected?: boolean; onSelect?: () => void; index?: number;
}) {
  const d = rec.data;
  const badge = expiryBadge(d.expiry || null);
  const used = d.status === "used";
  const expired = d.status === "expired" || (!!d.expiry && daysLeft(d.expiry) < 0);
  const notStarted = d.startDate && daysLeft(d.startDate) > 0;
  return (
    <article style={stagger(index)} className={`${cardCls} anim-stagger hover-lift p-4 ${used || expired ? "opacity-70" : ""}`}>
      <div className="flex gap-3">
        {selectable && (
          <input type="checkbox" aria-label={`Select ${d.merchant} offer`} checked={!!selected} onChange={onSelect} className="mt-2 h-5 w-5 accent-[var(--accent)]" />
        )}
        <BrandSticker name={String(d.merchant)} kind="merchant" brands={ctx.brands} size="lg" />
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <h3 className="font-display text-base font-semibold text-[var(--text)]">{d.merchant}</h3>
            <button type="button" aria-label={d.favorite ? `Unpin ${d.merchant}` : `Pin ${d.merchant}`}
              onClick={() => ctx.save("offer", rec.id, { ...d, favorite: !d.favorite })}
              className={d.favorite ? "text-[var(--warn)]" : "text-[var(--dim)]"}>
              <Pin size={18} fill={d.favorite ? "currentColor" : "none"} />
            </button>
          </div>
          <p className="mt-0.5 text-[15px] font-semibold leading-snug text-[var(--text)]">{d.title}</p>
          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            <span className="brand-discount-badge">{offerValue(d)}</span>
            <span className={`${chipCls} ${badge.cls}`}>{used ? "Used" : notStarted ? `Starts ${fmtDate(d.startDate)}` : badge.label}</span>
            <span className={`${chipCls} bg-[var(--surface2)] text-[var(--dim)]`}>{d.category}</span>
            {d.emiOnly && <span className={`${chipCls} bg-amber-500/15 text-[var(--warn)]`}>EMI only</span>}
            {d.snoozedUntil && daysLeft(d.snoozedUntil) > 0 && <span className={`${chipCls} bg-[var(--surface2)] text-[var(--dim)]`}>Snoozed</span>}
          </div>
          {(d.cardIds ?? []).length > 0 && (
            <span className="mt-2 flex flex-wrap gap-2">
              {(d.cardIds as string[]).map((id) => {
                const lc = ctx.cards.find((x) => x.id === id);
                return lc ? (
                  <CardVisual key={id} design={designForUserCard(lc.data)} bank={lc.data.bank} name={lc.data.name}
                    network={lc.data.network} type={lc.data.type} last4={lc.data.last4}
                    hideDetails={!!ctx.settings.hideCardDetails} size="sm" tilt={false} style={{ width: 96 }} />
                ) : null;
              })}
            </span>
          )}
          <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs text-[var(--dim)]">
            {d.bank && <BankLogo name={String(d.bank)} brands={ctx.brands} size="sm" />}
            <span>{(d.cardIds ?? []).map((id: string) => ctx.cardName(id)).join(" · ") || d.bank || "Any card"}</span>
            {d.minSpend > 0 && <span className={`${chipCls} bg-[var(--surface2)]`}>Min spend {money(d.minSpend, ctx.cur)}</span>}
            {d.maxBenefit > 0 && <span className={`${chipCls} bg-[var(--surface2)]`}>Max discount {money(d.maxBenefit, ctx.cur)}</span>}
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
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[var(--border)] pt-3">
        {d.source === "Verified catalogue"
          ? <span className={`${chipCls} bg-[var(--good)]/10 text-[var(--good)] ring-1 ring-inset ring-[var(--good)]/30`}><BadgeCheck size={14} /> {ctx.t("verified")} {fmtDate(d.lastVerified)}</span>
          : <span className={`${chipCls} bg-amber-500/15 text-[var(--warn)]`}>{ctx.t("notVerified")} · added by you</span>}
        {d.sourceUrl && <span className="text-xs text-[var(--dim)]">Official source linked below</span>}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        {d.code && (
          <CopyButton text={d.code} toast={ctx.toast} label="Code copied"
            className="inline-flex items-center gap-1.5 rounded-full border border-dashed border-[var(--accent)] px-3 py-1.5 font-mono text-sm font-bold text-[var(--accent)]">
            {d.code} <Copy size={14} />
          </CopyButton>
        )}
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
    </article>
  );
}

function CatalogueCard({ offer, ctx, index = 0 }: { offer: CatalogueOffer; ctx: AppCtx; index?: number }) {
  const badge = expiryBadge(offer.validTill);
  const live = isCatalogueLive(offer);
  const matching = ctx.cards.filter((c) => cardIsActive(c) && catalogueMatchesCard(offer, c.data));
  const alreadySaved = ctx.offers.some((o) => o.data.catalogueId === offer.id && o.data.status !== "used");
  return (
    <article style={stagger(index)} className={`ref-panel m-panel anim-stagger p-4 ${live ? "" : "opacity-60"}`}>
      <div className="flex gap-3">
        <BrandSticker name={offer.merchant} kind="merchant" brands={ctx.brands} size="lg" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-base font-bold tracking-tight text-[var(--text)]">{offer.merchant}</h3>
            <span className={`${chipCls} bg-[var(--surface2)] text-[var(--dim)]`}>{offer.category}</span>
          </div>
          <p className="mt-0.5 text-[15px] font-semibold leading-snug text-[var(--text)]">{offer.title}</p>
          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            <span className="brand-discount-badge">{offerValue(offer as unknown as D)}</span>
            <span className={`${chipCls} ${badge.cls}`}>{live ? badge.label : "Expired"}</span>
            {matchBrand(offer.issuer, { kind: "network", brands: ctx.brands })
              ? <NetworkLogo name={offer.issuer} brands={ctx.brands} size="sm" />
              : <BankLogo name={offer.issuer} brands={ctx.brands} size="sm" />}
            {offer.emiOnly && <span className={`${chipCls} bg-amber-500/15 text-[var(--warn)]`}>EMI only</span>}
            {matching.length > 0 && (
              <span className="flex items-center gap-2">
                <CardVisual design={designForUserCard(matching[0]!.data)} bank={matching[0]!.data.bank}
                  name={matching[0]!.data.name} network={matching[0]!.data.network} type={matching[0]!.data.type}
                  last4={matching[0]!.data.last4} hideDetails={!!ctx.settings.hideCardDetails}
                  size="sm" tilt={false} style={{ width: 76 }} />
              <span className={`${chipCls} anim-chip bg-[var(--accent)]/15 text-[var(--accent)] ring-1 ring-inset ring-[var(--border-strong)]/40`}>
                Matches your {matching.map((c) => `${c.data.bank} ${c.data.name}`).join(", ")}
              </span>
              </span>
            )}
          </div>
          <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs text-[var(--dim)]">
            <span>Eligible: {offer.eligibleCards}</span>
            <span className={`${chipCls} bg-[var(--surface2)]`}>{offer.minSpend != null ? `Min spend ${money(offer.minSpend, ctx.cur)}` : "Min spend not stated"}</span>
            <span className={`${chipCls} bg-[var(--surface2)]`}>{offer.maxBenefit != null ? `Max discount ${money(offer.maxBenefit, ctx.cur)}` : "Max discount not stated"}</span>
            <span className={`${chipCls} bg-[var(--surface2)]`}>{offer.channel === "offline" || offer.offlineOnly ? "Offline" : offer.channel === "online" || offer.onlineOnly ? "Online" : "Online / offline"}</span>
            <span className={`${chipCls} bg-[var(--surface2)]`}>{offer.scope === "card" ? "Specific card" : offer.scope === "network" ? "Network-wide" : "Bank-wide"}</span>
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
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[var(--border)] pt-3">
        <VerificationBadge offer={offer} ctx={ctx} />
        <span className="text-xs text-[var(--dim)]">
          {offer.verified ? `Last verified on ${fmtDate(offer.lastVerified)}.` : "Not yet verified — treat with caution."}
        </span>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        {offer.code && (
          <CopyButton text={offer.code} toast={ctx.toast} label="Code copied"
            className="inline-flex items-center gap-1.5 rounded-full border border-dashed border-[var(--accent)] px-3 py-1.5 font-mono text-sm font-bold text-[var(--accent)]">
            {offer.code} <Copy size={14} />
          </CopyButton>
        )}
        <a href={offer.sourceUrl} target="_blank" rel="noreferrer" className={btnGhost}>
          <ExternalLink size={16} /> {ctx.t("officialPage")}
        </a>
        <button type="button" className={btnGhost} aria-label={`Share ${offer.merchant} offer`}
          onClick={() => void shareOffer(offer, ctx.toast)}><Share2 size={16} /> Share</button>
        <button type="button" className={btnGhost} onClick={() => ctx.openReport(offer)}>{ctx.t("reportWrong")}</button>
        {live && (
          <button type="button" className={alreadySaved ? btnGhost : btnPrimary} disabled={alreadySaved}
            onClick={() => ctx.saveCatalogueOffer(offer)}>
            {alreadySaved ? <><Check size={16} /> {ctx.t("saved")}</> : <><Plus size={16} /> {ctx.t("saveToMyOffers")}</>}
          </button>
        )}
      </div>
      <p className="mt-2 text-[11px] text-[var(--dim)]">Offers can change — re-check the official page before paying.</p>
    </article>
  );
}

/* ------------------------------------------------------------ wallet item */
function WalletCard({ rec, ctx, index = 0 }: { rec: Rec; ctx: AppCtx; index?: number }) {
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
  const expired = !!d.expiry && daysLeft(d.expiry) < 0;
  const statusLabel = d.status === "used" ? "Used" : expired || d.status === "expired" ? "Expired" : d.status === "partial" ? "Partially used" : "Active";
  const usageHistory: D[] = Array.isArray(d.usageHistory) ? d.usageHistory : [];
  const [partialAmt, setPartialAmt] = useState("");
  const [showPartial, setShowPartial] = useState(false);
  const logUse = (amt: number, note: string) => {
    if (amt > 0) ctx.save("saving", uid("saving"), {
      amount: amt, merchant: d.brand, category: d.category, cardId: "", offerId: "",
      walletId: rec.id, date: todayISO(), note,
    });
  };
  const usePartial = () => {
    if (!(Number(partialAmt) > 0)) { ctx.toast("Enter an amount above ₹0 — negative amounts aren't accepted."); return; }
    const amt = Math.min(Number(d.balance ?? 0), Number(partialAmt));
    const nb = Number(d.balance ?? 0) - amt;
    ctx.save("wallet", rec.id, {
      ...d, balance: nb, status: nb === 0 ? "used" : "partial",
      usageHistory: [...usageHistory, { date: todayISO(), amount: amt, note: "Partial use" }],
    });
    logUse(amt, d.kind2 === "gift" ? "Gift card partial spend" : d.kind2 === "voucher" ? "Voucher partial use" : "Coupon partial use");
    setPartialAmt(""); setShowPartial(false);
    ctx.toast(`${money(amt, ctx.cur)} used · ${money(nb, ctx.cur)} left`);
  };
  const markUsed = () => {
    const remaining = Number(d.balance ?? 0);
    ctx.save("wallet", rec.id, {
      ...d, balance: 0, status: "used",
      usageHistory: remaining > 0 ? [...usageHistory, { date: todayISO(), amount: remaining, note: "Marked used" }] : usageHistory,
    });
    if (remaining > 0) {
      ctx.save("saving", uid("saving"), {
        amount: remaining, merchant: d.brand, category: d.category, cardId: "", offerId: "",
        walletId: rec.id, date: todayISO(), note: d.kind2 === "gift" ? "Gift card spent" : d.kind2 === "voucher" ? "Voucher used" : "Coupon used",
      });
    }
    ctx.toast(`${d.brand} marked as used${remaining > 0 ? ` · ${money(remaining, ctx.cur)} logged` : ""}`);
  };
  return (
    <article style={stagger(index)} className="ref-panel m-panel anim-stagger p-4">
      <div className="flex gap-3">
        <BrandSticker name={String(d.brand)} kind="merchant" brands={ctx.brands} size="lg" />
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <h3 className="font-display text-base font-semibold text-[var(--text)]">{d.brand}</h3>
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
        <span className="flex-1 break-all font-mono text-sm font-bold text-[var(--text)]">
          {revealed ? d.code : maskCode(String(d.code ?? ""))}
          {d.pin ? <span className="ml-2 text-[var(--dim)]">PIN {revealed ? d.pin : maskCode(String(d.pin))}</span> : null}
        </span>
        <button type="button" aria-label={revealed ? `Hide ${d.brand} code` : `Reveal ${d.brand} code`} onClick={() => setRevealed(!revealed)} className="p-1.5 text-[var(--dim)]">
          {revealed ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
        <CopyButton text={d.code} toast={ctx.toast} label={`Copy ${d.brand} code`} className="p-1.5 text-[var(--dim)]"><Copy size={18} /></CopyButton>
      </div>
      {revealed && <p className="mt-1 text-[11px] text-[var(--dim)]">Code hides again in 15 seconds.</p>}
      <p className="mt-1 flex items-center gap-1 text-[11px] text-[var(--dim)]"><Lock size={14} />
        {d.codeCiphertext ? "Code syncs encrypted (AES-GCM) — never plaintext." : "Code stays on this device only until encrypted sync is available."}
        {d.pin ? " PIN stays on this device only — never synced." : ""}</p>
      {(d.purchasePrice > 0 || d.purchasePlatform || d.purchaseDate) && (
        <p className="mt-1 text-xs text-[var(--dim)]">
          {d.purchasePrice > 0 && <>Bought for {money(Number(d.purchasePrice), ctx.cur)}{Number(d.initialBalance) > Number(d.purchasePrice) ? ` (${(((Number(d.initialBalance) - Number(d.purchasePrice)) / Number(d.initialBalance)) * 100).toFixed(1)}% discount)` : ""}</>}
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
          ctx.save("wallet", rec.id, { ...d, balance: nb, status: nb === 0 ? "used" : nb < Number(d.initialBalance ?? nb) ? "partial" : "active",
            usageHistory: spent > 0 ? [...usageHistory, { date: todayISO(), amount: spent, note: "Balance update" }] : usageHistory });
          if (spent > 0) ctx.save("saving", uid("saving"), { amount: spent, merchant: d.brand, category: d.category, cardId: "", offerId: "", walletId: rec.id, date: todayISO(), note: "Gift card spend" });
          setEditingBalance(false); ctx.toast("Balance updated");
        }}>
          <Field label="New balance"><input aria-label="New balance" type="number" min={0} className={inputCls} value={balance} onChange={(e) => setBalance(e.target.value)} /></Field>
          <button type="submit" className={btnPrimary}>Save</button>
        </form>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" className={btnPrimary} onClick={() => ctx.openCheckout(rec)}><ScanBarcode size={16} /> Show at checkout</button>
        <button type="button" className={btnGhost} onClick={() => { setBalance(String(d.balance ?? 0)); setEditingBalance(!editingBalance); }}>Update balance</button>
        {d.status !== "used" && !expired && Number(d.balance ?? 0) > 0 && (
          <button type="button" className={btnGhost} aria-expanded={showPartial} onClick={() => setShowPartial(!showPartial)}>Use part</button>
        )}
        {d.status !== "used" && !expired && (
          <button type="button" className={btnGhost} onClick={markUsed}><Check size={16} /> Mark used</button>
        )}
        <button type="button" className={btnGhost} aria-label={`Share ${d.brand} ${d.kind2 === "voucher" ? "voucher" : d.kind2 === "gift" ? "gift card" : "coupon"}`}
          onClick={() => copyText(`Here's a ${d.brand} ${d.kind2 === "gift" ? "gift card" : d.kind2 === "voucher" ? "voucher" : "coupon"} for you: ${d.code}${d.pin ? ` (PIN ${d.pin})` : ""}${d.expiry ? ` — valid till ${fmtDate(d.expiry)}` : ""}. Enjoy!`, ctx.toast, "Share message copied")}>
          <Share2 size={16} /> Gift it
        </button>
        <button type="button" className={btnGhost} onClick={() => setShowHistory(!showHistory)}>History ({usageHistory.length || history.length})</button>
        <button type="button" className={btnGhost} aria-label={`Edit ${d.brand}`} onClick={() => ctx.openForm("wallet", rec)}><Pencil size={16} /></button>
        <button type="button" className={btnGhost} aria-label={`Delete ${d.brand}`} onClick={() => ctx.remove(rec)}><Trash2 size={16} /></button>
      </div>
      {showPartial && (
        <form className="mt-3 flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); usePartial(); }}>
          <Field label={`Amount used (₹, max ${money(Number(d.balance ?? 0), ctx.cur)})`}>
            <input aria-label="Partial amount used" type="number" min={0} max={Number(d.balance ?? 0)} className={inputCls}
              value={partialAmt} onChange={(e) => setPartialAmt(e.target.value)} placeholder="e.g. 250" />
          </Field>
          <button type="submit" className={btnPrimary}>Use</button>
        </form>
      )}
      {showHistory && (
        <ul className="mt-3 space-y-1 border-t border-[var(--border)] pt-3 text-sm text-[var(--dim)]">
          {usageHistory.length === 0 && history.length === 0 && <li>No usage yet.</li>}
          {usageHistory.map((h, i) => <li key={`u-${i}`} className="flex justify-between"><span>{fmtDate(h.date)} · {h.note || "Used"}</span><span className="font-semibold text-[var(--text)]">−{money(Number(h.amount ?? 0), ctx.cur)}</span></li>)}
          {usageHistory.length === 0 && history.map((h) => <li key={h.id} className="flex justify-between"><span>{fmtDate(h.data.date)} · {h.data.note || "Spent"}</span><span className="font-semibold text-[var(--text)]">−{money(h.data.amount, ctx.cur)}</span></li>)}
        </ul>
      )}
    </article>
  );
}

/* ------------------------------------------------------------------ forms */
interface FieldDef {
  key: string; label: string; type?: string; options?: string[];
  placeholder?: string; optional?: boolean; min?: number; max?: number; step?: string;
}
function GenericForm({ fields, initial, submitLabel, onSubmit, extra, patch, onValuesChange }: {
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
      setValuesRaw((v: D) => {
        const next = { ...v, ...patch.values };
        onValuesChange?.(next);
        return next;
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [patch?.nonce]);
  return (
    <form className="space-y-4" noValidate onSubmit={(e) => {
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
              <select aria-label={f.label} className={inputCls} value={String(values[f.key] ?? f.options[0])}
                onChange={(e) => { setError(""); setValues({ ...values, [f.key]: e.target.value }); }}>
                {f.options.map((o) => <option key={o} value={o}>{o}</option>)}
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

function RecordForm({ kind, rec, ctx, onClose, presetKind2 }: { kind: string; rec?: Rec; ctx: AppCtx; onClose: () => void; presetKind2?: string }) {
  const d = rec?.data ?? {};
  const [design, setDesign] = useState<CardDesignConfig>(() => designForUserCard(d));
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
    const previewBank = String(liveValues.bank ?? d.bank ?? "Your bank");
    const previewName = String(liveValues.name ?? d.name ?? "Your card");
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
              <CardVisual design={design} bank={previewBank} name={previewName}
                network={String(liveValues.network ?? d.network ?? "Visa")}
                type={String(liveValues.type ?? d.type ?? "Credit")}
                last4={String(liveValues.last4 ?? d.last4 ?? "")}
                expiry={String(liveValues.expiry ?? d.expiry ?? "")}
                nickname={String(liveValues.nickname ?? d.nickname ?? "")}
                hideDetails={!!ctx.settings.hideCardDetails} size="md" />
              <p className="text-center text-xs text-[var(--dim)]">{ctx.t("illustrativeNote")}</p>
            </div>
            <DesignPicker design={design} onChange={setDesign} />
            <p className="flex items-center gap-2 text-xs text-[var(--dim)]"><ShieldCheck size={14} /> We never ask for your full card number, CVV or PIN. Matching verified offers appear automatically once the bank/network match.</p>
          </div>
        }
        onSubmit={(v) => {
          if (!/^\d{4}$/.test(String(v.last4))) return "Enter exactly the last 4 digits.";
          const m = /^(\d{2})\/(\d{2})$/.exec(String(v.expiry));
          if (!m || Number(m[1]) < 1 || Number(m[1]) > 12) return "Expiry must look like MM/YY with a real month.";
          if ((v.billingDay !== "" && (v.billingDay < 1 || v.billingDay > 28))
            || (v.dueDay !== "" && (v.dueDay < 1 || v.dueDay > 28)))
            return "Billing/due days must be between 1 and 28, or left blank.";
          if (v.baseRewardPercent > 50) return "Everyday rewards % looks too high — check the value.";
          const dup = findDuplicateCard(ctx.cards,
            { bank: v.bank, name: v.name, type: v.type, last4: v.last4, catalogId: d.catalogId }, rec?.id);
          if (dup) return duplicateCardError(dup);
          ctx.save("card", rec?.id ?? uid("card"), {
            ...d, ...v, nickname: String(v.nickname ?? "").trim(),
            billingDay: v.billingDay === "" ? 0 : v.billingDay,
            dueDay: v.dueDay === "" ? 0 : v.dueDay,
            dueDayEntered: v.dueDay !== "",
            points: v.rewardPoints, upiLinked: v.upiLinked === "Yes",
            pointsExpiry: v.pointsExpiry || undefined,
            design, gradient: [design.primaryColor, design.secondaryColor],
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
          { key: "discountType", label: "Discount type", options: ["percent", "flat", "cashbackPercent", "cashbackFlat", "bogo"] },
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
      initial={{ kind2: d.kind2 ?? presetKind2 ?? "gift", brand: d.brand ?? "", category: d.category ?? "Shopping", balance: d.balance ?? 500, code: d.code ?? "", pin: d.pin ?? "", expiry: d.expiry ?? "", notes: d.notes ?? "", purchasePrice: d.purchasePrice ?? 0, purchasePlatform: d.purchasePlatform ?? "", purchaseDate: d.purchaseDate ?? "" }}
      fields={[
        { key: "kind2", label: "Type (gift card / coupon / voucher)", options: ["gift", "coupon", "voucher"] },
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
          status: Number(v.balance) > 0 ? (rec && Number(v.balance) < Number(d.initialBalance ?? v.balance) ? "partial" : "active") : "used",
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
  }), [ctx.cards, ctx.offers, ctx.wallet, ctx.allCatalogue, ctx.prefs.defaultCategory]);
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
        <div className="swipe-rail no-scrollbar -mx-4 flex gap-3 overflow-x-auto px-4 pb-1 lg:mx-0 lg:grid lg:grid-cols-3 lg:overflow-visible lg:px-0">
          {insights.map((ins, i) => (
            <article key={ins.id} style={stagger(i)} onPointerMove={spotlightMove}
              className="ref-panel spotlight anim-stagger flex w-[82%] shrink-0 flex-col p-4 sm:w-[52%] lg:w-auto">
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
  const giftBalance = ctx.wallet
    .filter((w) => w.data.kind2 === "gift" && w.data.status !== "used" && (!w.data.expiry || daysLeft(w.data.expiry) >= 0))
    .reduce((sum, w) => sum + Number(w.data.balance ?? 0), 0);
  const journey = useMemo(
    () => savingsJourney(ctx.savings.map((x) => ({ ...x.data }))),
    [ctx.savings],
  );
  const expiringItems = [...ctx.offers.filter((o) => o.data.status === "active"),
    ...ctx.wallet.filter((w) => w.data.status === "active" || w.data.status === "partial")]
    .filter((r) => r.data.expiry && daysLeft(r.data.expiry) >= 0 && daysLeft(r.data.expiry) <= 30)
    .sort((a, b) => daysLeft(a.data.expiry) - daysLeft(b.data.expiry));
  const matchedCount = ctx.allCatalogue.filter((o) => isCatalogueLive(o)
    && activeCards.some((c) => catalogueMatchesCard(o, c.data))).length;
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
        ? `Next: ${expiringItems[0]!.data.merchant ?? expiringItems[0]!.data.brand} · ${fmtDate(expiringItems[0]!.data.expiry)}`
        : "Nothing in the next 30 days",
      icon: <AlarmClock size={20} />, go: () => ctx.go("wallet") },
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
                <span className={`flex-1 font-medium ${hidden ? "text-[var(--dim)] line-through" : "text-[var(--text)]"}`}>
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
  const liveCatalogue = ctx.allCatalogue.filter((o) => isCatalogueLive(o));
  const matchedCatalogue = liveCatalogue.filter((o) => ctx.cards.some((c) => cardIsActive(c) && catalogueMatchesCard(o, c.data)));
  const giftBalance = ctx.wallet
    .filter((w) => w.data.kind2 === "gift" && w.data.status !== "used" && (!w.data.expiry || daysLeft(w.data.expiry) >= 0))
    .reduce((s, w) => s + Number(w.data.balance ?? 0), 0);
  const expiring = [...ctx.offers.filter((o) => o.data.status === "active"), ...ctx.wallet.filter((w) => w.data.status === "active" || w.data.status === "partial")]
    .filter((r) => r.data.expiry && daysLeft(r.data.expiry) >= 0 && daysLeft(r.data.expiry) <= 7)
    .sort((a, b) => daysLeft(a.data.expiry) - daysLeft(b.data.expiry));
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
  const giftCardsActive = ctx.wallet.filter((w) => w.data.kind2 === "gift" && w.data.status !== "used"
    && (!w.data.expiry || daysLeft(w.data.expiry) >= 0));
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
      sub: ctx.catalogueLoading ? "Loading verified offers…"
        : matchedCatalogue.length > 0 ? `${liveCatalogue.length} live verified offers` : ctx.t("matchOffersSub"),
      icon: <BadgeCheck size={20} />, go: () => ctx.goView("allOffers") },
    { label: ctx.t("savingsTracked"), num: totalSaved, fmt: (n) => money(n, ctx.cur, ctx.hideBal),
      sub: totalSaved > 0 ? "Confirmed savings only" : ctx.t("logSavingSub"),
      icon: <BarChart3 size={20} />, go: () => ctx.goView("analytics") },
    { label: ctx.t("availableBenefits"), num: giftBalance + rewardValueKnown,
      fmt: (n) => money(n, ctx.cur, ctx.hideBal),
      sub: giftCardsActive.length > 0 || totalPoints > 0
        ? `${plural(giftCardsActive.length, "gift card", "gift cards")} · ${totalPoints.toLocaleString("en-IN")} points`
        : ctx.t("addGiftSub"),
      icon: <Gift size={20} />, go: () => ctx.goView("gift") },
  ];

  // Reference hero: user's own cards fanned, else catalog hero cards.
  const heroUserCards = orderedCards(ctx.cards.filter(cardIsActive), ctx)
    .sort((a, b) => Number(ctx.prefs.favouriteCardIds.includes(b.id)) - Number(ctx.prefs.favouriteCardIds.includes(a.id)))
    .slice(0, 3);
  const byBenefit = [...liveCatalogue].sort((a, b) => Number(b.maxBenefit ?? 0) - Number(a.maxBenefit ?? 0));
  const recommended = [...matchedCatalogue].sort((a, b) => Number(b.maxBenefit ?? 0) - Number(a.maxBenefit ?? 0))[0]; // eligible only — never recommend an offer the user cannot use
  const bestDeals = byBenefit.filter((o) => o.id !== recommended?.id).slice(0, 6);
  const expCounts = expiringSoonCounts(
    activeOffers.map((o) => ({ expiry: o.data.expiry, status: o.data.status })),
    ctx.wallet.map((w) => ({ expiry: w.data.expiry, status: w.data.status, kind2: w.data.kind2 })),
  );
  const expParts = [
    expCounts.offers > 0 ? `${expCounts.offers} ${ctx.t(expCounts.offers === 1 ? "offerWord" : "offersWord")}` : "",
    expCounts.giftCards > 0 ? `${expCounts.giftCards} ${ctx.t(expCounts.giftCards === 1 ? "giftCardWord" : "giftCardsWord")}` : "",
    expCounts.coupons > 0 ? `${expCounts.coupons} ${ctx.t(expCounts.coupons === 1 ? "couponWord" : "couponsWord")}` : "",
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
      {/* Reference hero band: greeting, CTAs, fanned cards over gold waves */}
      <header className="ref-hero ref-panel dashboard-hero anim-rise px-5 py-6 sm:px-7">
        <span aria-hidden className="hero-glow" />
        <span aria-hidden className="hero-sweep absolute inset-y-0 left-0 w-1/2" />
        <svg aria-hidden className="ref-waves" viewBox="0 0 1200 320" preserveAspectRatio="none">
          <defs>
            <linearGradient id="refWave" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0" stopColor="#FAFAF8" stopOpacity="0" />
              <stop offset=".55" stopColor="#FAFAF8" stopOpacity=".55" />
              <stop offset="1" stopColor="#fafaf8" stopOpacity=".8" />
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
        className="ai-entry-home ref-panel ref-tile anim-rise flex min-h-11 w-full items-center gap-4 p-5 text-left">
        <span className="ref-medallion shrink-0" style={{ width: 52, height: 52 }}><Sparkles size={24} /></span>
        <span className="min-w-0 flex-1">
          <span className="block text-lg font-bold text-[var(--text)]">{ctx.t("offerAssistant")} · {ctx.t("aiAddOffer")}</span>
          <span className="mt-0.5 block text-sm leading-relaxed text-[var(--dim)]">{ctx.t("aiAssistantSub")}</span>
        </span>
        <span className={`${btnPrimary} pointer-events-none hidden min-h-11 shrink-0 px-5 sm:inline-flex`}>{ctx.t("aiAssistantOpen")} <ArrowRight size={16} /></span>
        <ArrowRight size={20} className="shrink-0 text-[var(--accent)] sm:hidden" aria-hidden />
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
            className="ref-panel ref-tile anim-stagger flex min-h-11 items-center gap-3.5 p-4 text-left">
            <span className="ref-medallion">{tile.icon}</span>
            <span className="min-w-0">
              <span className="block truncate text-[13px] font-medium text-[var(--dim)]">{tile.label}</span>
              <span className="block text-2xl font-bold leading-tight tabular-nums text-[var(--text)]">
                <CountUp value={tile.num} format={tile.fmt} />
              </span>
              <span className="block text-xs leading-snug text-[var(--dim)]">{tile.sub}</span>
            </span>
          </button>
        ))}
      </section>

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
                    width: "min(250px, 68%)", left: `${i * 13}%`, top: i * 10, zIndex: 3 - i,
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
              <span className={`text-sm font-bold ${series.changePct >= 0 ? "text-[#4ade80]" : "text-[var(--bad)]"}`}>
                {series.changePct >= 0 ? "↑" : "↓"} {Math.abs(series.changePct)}%
              </span>
            )}
          </p>
          <p className="text-sm text-[var(--dim)]">{ctx.t("totalSavings")}</p>
          {totalSaved > 0
            ? <Suspense fallback={<ChartFallback />}><MonthlyLine data={monthly} cur={ctx.cur} /></Suspense>
            : <p className="py-8 text-center text-sm text-[var(--dim)]">{ctx.t("savingsEmpty")}</p>}
        </section>

        <section aria-label={ctx.t("recommendedOffer")} className="ref-panel relative overflow-hidden p-5">
          <div aria-hidden className="pointer-events-none absolute -bottom-10 -right-10 h-44 w-44 rounded-full"
            style={{ background: "radial-gradient(closest-side, rgba(250,250,248,.10), transparent)" }} />
          <div className="relative mb-3 flex items-center justify-between">
            <h2 className="text-lg font-bold text-[var(--text)]">{ctx.t("recommendedOffer")}</h2>
            <button type="button" className="flex min-h-11 items-center gap-1 text-sm font-semibold text-[var(--accent)]" onClick={() => ctx.goView("allOffers")}>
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
                  <p className="flex flex-wrap items-center gap-2">
                    <span className="text-base font-bold text-[var(--text)]">{recommended.merchant}</span>
                    <span className={`${chipCls} ref-verified`}><BadgeCheck size={14} /> {ctx.t("verified")}</span>
                  </p>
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
                      <h3 className="merchant-heading min-w-0 font-bold leading-tight text-[var(--text)]">{o.merchant}</h3>
                    </div>
                    <p className="mt-2.5 line-clamp-2 min-h-[44px] text-[15px] font-semibold leading-snug text-[var(--text)]">{o.title}</p>
                    <p className="mt-2 flex flex-wrap items-center gap-2 text-xs text-[var(--dim)]"><BankLogo name={o.issuer} brands={ctx.brands} size="sm" /><span className="min-w-0 break-words">{o.eligibleCards}</span>{o.minSpend != null ? <span>Min {money(o.minSpend, ctx.cur)}</span> : <span>Min spend not stated</span>}<span>{o.channel === "offline" || o.offlineOnly ? "Offline" : o.channel === "online" || o.onlineOnly ? "Online" : "Online / offline"}</span></p>
                    <div className="mt-3 flex flex-wrap items-center gap-1.5">
                      <span className={`${chipCls} ref-verified`}><BadgeCheck size={14} /> {ctx.t("verified")}</span>
                      {o.validTill && (
                        <span className={`${chipCls} bg-[var(--surface2)] text-[var(--dim)]`}>
                          {ctx.t("tillDate").replace("{date}", new Date(`${o.validTill}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short" }))}
                        </span>
                      )}
                      <a href={o.sourceUrl} target="_blank" rel="noreferrer" aria-label={`${o.merchant} official page`}
                        className="ml-auto flex min-h-11 min-w-11 items-center justify-center rounded-full border border-[var(--border-strong)]/40 text-[var(--accent)] transition hover:border-[var(--border-strong)]">
                        <ChevronRight size={18} />
                      </a>
                    </div>
                  </article>
                ))}
              </div>
            )}
        </section>

        <section aria-label={ctx.t("quickTools")} className="ref-panel panel-pad">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-lg font-bold text-[var(--text)]">{ctx.t("quickTools")}</h2>
          </div>
          <div className="grid grid-cols-4 gap-2 xl:grid-cols-2 2xl:grid-cols-4">
            {([
              ["finder", ctx.t("bestCardFinder"), <Search key="i" size={20} />, "var(--text)"],
              ["emi", ctx.t("emiCalculator"), <Calculator key="i" size={20} />, "var(--text)"],
              ["points", ctx.t("rewardPointsCalc"), <Coins key="i" size={20} />, "var(--accent)"],
            ] as [NavTarget, string, ReactNode, string][]).map(([target, label, icon, color]) => (
              <button key={target} type="button" onClick={() => ctx.goView(target)}
                className="flex min-h-11 flex-col items-center gap-2 rounded-2xl px-1 py-3 text-center transition hover:bg-[var(--surface2)]">
                <span className="flex h-14 w-14 items-center justify-center rounded-full"
                  style={{ color, background: "var(--surface2)", boxShadow: "inset 0 0 0 1px var(--border)" }}>{icon}</span>
                <span className="text-xs font-semibold leading-tight text-[var(--text)]">{label}</span>
              </button>
            ))}
            <button type="button" onClick={() => ctx.openForm("wallet")}
              className="flex min-h-11 flex-col items-center gap-2 rounded-2xl px-1 py-3 text-center transition hover:bg-[var(--surface2)]">
              <span className="flex h-14 w-14 items-center justify-center rounded-full"
                style={{ color: "var(--text)", background: "var(--surface2)", boxShadow: "inset 0 0 0 1px var(--border)" }}><Gift size={20} /></span>
              <span className="text-xs font-semibold leading-tight text-[var(--text)]">{ctx.t("addGiftCardTool")}</span>
            </button>
            <button type="button" onClick={() => ctx.goView("offerAssistant")} aria-label={ctx.t("aiAssistantOpen")}
              className="ai-entry-quicktools flex min-h-11 flex-col items-center gap-2 rounded-2xl px-1 py-3 text-center transition hover:bg-[var(--surface2)]">
              <span className="flex h-14 w-14 items-center justify-center rounded-full"
                style={{ color: "var(--accent)", background: "var(--surface2)", boxShadow: "inset 0 0 0 1px var(--border)" }}><Sparkles size={20} /></span>
              <span className="text-xs font-semibold leading-tight text-[var(--text)]">{ctx.t("aiAddOffer")}</span>
            </button>
          </div>
        </section>
      </div>

      {/* Expiring strip + honest free-plan pill (no fake premium) */}
      <div className="flex flex-wrap items-stretch gap-3">
        <section aria-label={ctx.t("expiringSoon")} className="ref-expiring flex min-h-11 flex-1 items-center gap-2.5 px-5 py-3">
          <Zap size={18} className="shrink-0 text-[var(--accent)]" />
          <p className="flex-1 text-sm font-medium text-[var(--text)]">
            {expCounts.total > 0
              ? ctx.t("expiringSoonStrip").replace("{text}", expText)
              : ctx.t("expiringAllClear")}
          </p>
          <button type="button" onClick={() => ctx.go("wallet")}
            className="flex min-h-11 shrink-0 items-center gap-1 text-sm font-bold text-[var(--accent)]">
            {ctx.t("viewDetails")} <ArrowRight size={16} />
          </button>
        </section>
        <button type="button" onClick={() => ctx.goView("finder")}
          className="flex min-h-11 items-center gap-2.5 rounded-full border border-[var(--border-strong)]/55 px-6 py-3 text-sm font-bold text-[var(--text)] transition hover:border-[var(--border-strong)]"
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
function BestCardFinder({ ctx, prominent = false }: { ctx: AppCtx; prominent?: boolean }) {
  const [merchant, setMerchant] = useState("");
  // Raw strings so a typed "-500" shows a validation error instead of
  // silently flipping/clamping to a positive amount.
  const [amountRaw, setAmountRaw] = useState("2000");
  const amount = Number(amountRaw) > 0 ? Number(amountRaw) : 0;
  const amountError = amountRaw.trim() !== "" && !(Number(amountRaw) > 0)
    ? "Enter an amount above ₹0 — negative amounts aren't accepted." : "";
  const setAmount = (n: number) => setAmountRaw(String(n));
  const [category, setCategory] = useState(ctx.prefs.defaultCategory || "Any");
  const [channel, setChannel] = useState<"online" | "offline">("online");
  const [feeRaw, setFeeRaw] = useState("0");
  const fee = Number(feeRaw) > 0 ? Number(feeRaw) : 0;
  const feeError = feeRaw.trim() !== "" && !(Number(feeRaw) >= 0)
    ? "Fee can't be negative." : "";
  const [gstRaw, setGstRaw] = useState("18");
  const gstPct = Number(gstRaw) >= 0 && Number(gstRaw) <= 100 ? Number(gstRaw) : 0;
  const gstError = gstRaw.trim() !== "" && !(Number(gstRaw) >= 0 && Number(gstRaw) <= 100)
    ? "GST must be between 0% and 100%." : "";
  const [methodFilter, setMethodFilter] = useState<"all" | PaymentMethodKind>("all");
  const [stackCoupon, setStackCoupon] = useState(false);
  const [includeUnverifiedPersonal, setIncludeUnverifiedPersonal] = useState(false);
  const ownerKey = ctx.account?.id || ctx.account?.email || "guest-local";
  const finderCatalogue = useMemo(() => [
    ...ctx.allCatalogue.filter((o) => isCatalogueLive(o)),
    ...finderOffersFromCommunity(loadPersonalOffers(), loadCommunitySubmissions(), ownerKey,
      { includeUnverifiedPersonal }).filter((o) => isCatalogueLive(o)),
  ], [ctx.allCatalogue, ownerKey, includeUnverifiedPersonal]);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [confirmOpt, setConfirmOpt] = useState<FinderOption | null>(null);
  const [actualSaving, setActualSaving] = useState("");
  const resultsRef = useRef<HTMLDivElement>(null);
  const activeCards = ctx.cards.filter(cardIsActive);
  const hasUpiCard = activeCards.some((c) => c.data.upiLinked === true);
  const options = useMemo<FinderOption[]>(() => {
    if (amount <= 0) return [];
    try {
      return rankPaymentOptions(
        {
          amount, merchant: merchant.trim() || undefined,
          category: category === "Any" ? undefined : category, channel,
          fee: fee || undefined, gstPercentOnFees: fee > 0 ? gstPct : undefined,
          methods: methodFilter === "all" ? undefined : [methodFilter],
        },
        activeCards, finderCatalogue, ctx.wallet,
        { savedOffers: ctx.offers, stackCoupon },
      );
    } catch { return []; }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [amount, merchant, category, channel, fee, gstPct, methodFilter, stackCoupon, ctx.cards, ctx.wallet, ctx.offers, finderCatalogue]);
  const eligible = options.filter((o) => o.eligible);
  const nearMisses = options.filter((o) => !o.eligible && o.nearMiss);
  const comparison = useMemo(() => compareWinner(options), [options]);
  const winner = comparison?.winner ?? null;
  const winnerCard = winner && (winner.kind === "card" || winner.kind === "upi")
    ? ctx.cards.find((c) => c.id === winner.id.replace(/-upi$/, "")) : undefined;
  const categoryBest = useMemo(() => (amount > 0 ? bestByCategory(
    SMART_CATEGORIES, amount, activeCards,
    finderCatalogue, ctx.wallet,
    { savedOffers: ctx.offers },
  ) : []),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  [amount, ctx.cards, ctx.wallet, ctx.offers, finderCatalogue]);
  const merchantNames = useMemo(() => [...new Set([
    ...ctx.allCatalogue.map((o) => o.merchant),
    ...ctx.wallet.map((w) => String(w.data.brand ?? "")),
  ].filter(Boolean))].sort(), [ctx.allCatalogue, ctx.wallet]);
  const top = topMerchants(ctx.prefs);
  const relevantOffers = merchant.trim()
    ? ctx.allCatalogue.filter((o) => isCatalogueLive(o)
      && o.merchant.toLowerCase().includes(merchant.trim().toLowerCase())).slice(0, 3)
    : [];
  const isFavMerchant = merchant.trim() !== ""
    && ctx.prefs.favouriteMerchants.some((m) => m.toLowerCase() === merchant.trim().toLowerCase());

  const breakdown = (o: FinderOption): [string, number, string][] => ([
    ["Purchase amount", o.gross, ""],
    ["Instant discount", -o.instantDiscount, "good"],
    ["Coupon discount", -o.couponDiscount, "good"],
    ["Gift card value used (your money)", -o.giftCardValue, ""],
    ["Gift-card purchase discount realised", -o.giftCardDiscountRealised, "good"],
    ["Cashback (conditional, paid later)", -o.cashback, "warn"],
    ["Reward value (estimated)", -o.rewardValue, "warn"],
    ["Payment fee", o.fees, "bad"],
    ["GST on fee", o.gstOnFees, "bad"],
  ] as [string, number, string][]).filter(([, v], i) => i === 0 || v !== 0);
  const benefitChips = (o: FinderOption) => (
    <p className="mt-2 flex flex-wrap gap-1.5 text-xs">
      <span className={`${chipCls} bg-[var(--good)]/10 text-[var(--good)] ring-1 ring-inset ring-[var(--good)]/30`}>
        {ctx.t("guaranteed")}: {money(o.guaranteedSavings, ctx.cur)}
      </span>
      {o.conditionalSavings > 0 && (
        <span className={`${chipCls} bg-amber-500/15 text-[var(--warn)]`}>
          {ctx.t("conditional")}: {money(o.conditionalSavings, ctx.cur)}
        </span>
      )}
      {o.estimatedSavings > 0 && (
        <span className={`${chipCls} bg-[var(--surface2)] text-[var(--dim)]`}>
          {ctx.t("estimated")}: {money(o.estimatedSavings, ctx.cur)}
        </span>
      )}
      {o.unverified && (
        <span className={`${chipCls} bg-red-500/10 text-[var(--bad)]`}>{ctx.t("notVerified")}</span>
      )}
      {o.sourceKind === "personal" && (
        <span className={`${chipCls} bg-[var(--surface2)] text-[var(--dim)]`}>Personal offer</span>
      )}
      {o.sourceKind === "community" && (
        <span className={`${chipCls} bg-[var(--surface2)] text-[var(--dim)]`}>Community offer</span>
      )}
    </p>
  );
  const findBestDeal = () => {
    keyActionFeedback("select");
    if (merchant.trim()) {
      ctx.patchPrefs(recordMerchantSearch(ctx.prefs, merchant, todayISO()));
    }
    resultsRef.current?.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth", block: "start" });
  };
  const shareText = winner
    ? [
        `${ctx.t("smartestPayment")} — ${merchant.trim() || category} ${money(amount, ctx.cur)}`,
        `${ctx.t("bestPaymentMethod")}: ${winner.label}`,
        `${ctx.t("totalBenefit")}: ${money(winner.netSavings, ctx.cur)} (${ctx.t("guaranteed")} ${money(winner.guaranteedSavings, ctx.cur)}`
          + `${winner.conditionalSavings > 0 ? ` · ${ctx.t("conditional")} ${money(winner.conditionalSavings, ctx.cur)}` : ""}`
          + `${winner.estimatedSavings > 0 ? ` · ${ctx.t("estimated")} ${money(winner.estimatedSavings, ctx.cur)}` : ""})`,
        `${ctx.t("finalEffectiveCost")}: ${money(winner.finalPayable, ctx.cur)}`,
        "Shared from My Card Offers — re-check the official offer page before paying.",
      ].join("\n")
    : "";
  const shareResult = async () => {
    if (!winner) return;
    const nav = navigator as Navigator & { share?: (d: { title: string; text: string }) => Promise<void> };
    if (nav.share) {
      try { await nav.share({ title: ctx.t("smartestPayment"), text: shareText }); return; }
      catch { /* fall through to copy */ }
    }
    await copyText(shareText, ctx.toast, "Result copied to share");
  };
  const shareImage = async () => {
    if (!winner) return;
    try {
      const canvas = document.createElement("canvas");
      canvas.width = 1080; canvas.height = 620;
      const g = canvas.getContext("2d");
      if (!g) throw new Error("no canvas");
      g.fillStyle = "#080909"; g.fillRect(0, 0, 1080, 620);
      g.strokeStyle = "#D6B878"; g.lineWidth = 3; g.strokeRect(28, 28, 1024, 564);
      g.fillStyle = "#A8A49A"; g.font = "600 34px Georgia, serif";
      g.fillText(ctx.t("smartestPayment"), 64, 110);
      g.fillStyle = "#FAFAF8"; g.font = "700 52px Georgia, serif";
      g.fillText(winner.label.slice(0, 34), 64, 190);
      g.font = "400 36px sans-serif"; g.fillStyle = "#A8A49A";
      g.fillText(`${merchant.trim() || category} · ${money(amount, ctx.cur)}`, 64, 255);
      g.fillStyle = "#FAFAF8"; g.font = "700 72px sans-serif";
      g.fillText(`Save ${money(winner.netSavings, ctx.cur)}`, 64, 370);
      g.fillStyle = "#FAFAF8"; g.font = "400 36px sans-serif";
      g.fillText(`${ctx.t("guaranteed")} ${money(winner.guaranteedSavings, ctx.cur)}`
        + (winner.conditionalSavings > 0 ? ` · ${ctx.t("conditional")} ${money(winner.conditionalSavings, ctx.cur)}` : "")
        + (winner.estimatedSavings > 0 ? ` · ${ctx.t("estimated")} ${money(winner.estimatedSavings, ctx.cur)}` : ""), 64, 445);
      g.fillText(`${ctx.t("finalEffectiveCost")}: ${money(winner.finalPayable, ctx.cur)}`, 64, 510);
      g.fillStyle = "#A8A49A"; g.font = "600 28px sans-serif";
      g.fillText("My Card Offers · No card details shared", 64, 565);
      const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/png"));
      if (!blob) throw new Error("no blob");
      const file = new File([blob], "smartest-payment.png", { type: "image/png" });
      const nav = navigator as Navigator & {
        canShare?: (d: { files: File[] }) => boolean;
        share?: (d: { files: File[]; title: string }) => Promise<void>;
      };
      if (nav.canShare?.({ files: [file] }) && nav.share) {
        await nav.share({ files: [file], title: ctx.t("smartestPayment") });
        ctx.toast("Result image shared (no card details)");
      } else {
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url; a.download = "smartest-payment.png"; a.click();
        URL.revokeObjectURL(url);
        ctx.toast("Result image downloaded (no card details)");
      }
    } catch { ctx.toast("Could not create the result image"); }
  };

  // Smart-match summary: each figure is picked from ONE ranked option —
  // never summed across options, so nothing is double-counted.
  const bestBankOffer = eligible.find((o) => (o.kind === "card" || o.kind === "upi") && o.offerId);
  const highestCashback = [...eligible].sort((a, b) => b.cashback - a.cashback)[0];
  const bestGift = [...eligible].filter((o) => o.kind === "giftcard")
    .sort((a, b) => b.giftCardDiscountRealised - a.giftCardDiscountRealised)[0];
  const bestCouponOpt = [...eligible].sort((a, b) => b.couponDiscount - a.couponDiscount)[0];
  const bestRewards = [...eligible].sort((a, b) => b.rewardValue - a.rewardValue)[0];
  const hasRewardRate = activeCards.some((c) =>
    Number(c.data.rewardRate) > 0 || Number(c.data.baseRewardPercent) > 0);
  const summary: [string, string][] = winner ? [
    ["Best bank offer", bestBankOffer ? `${bestBankOffer.label} · ${money(bestBankOffer.instantDiscount + bestBankOffer.cashback, ctx.cur)}` : "None matched"],
    ["Highest cashback", highestCashback && highestCashback.cashback > 0 ? `${money(highestCashback.cashback, ctx.cur)} · ${highestCashback.label}` : "None"],
    ["Best gift-card discount", bestGift && bestGift.giftCardDiscountRealised > 0 ? `${money(bestGift.giftCardDiscountRealised, ctx.cur)} · ${bestGift.label}` : "None"],
    ["Best coupon", bestCouponOpt && bestCouponOpt.couponDiscount > 0 ? `${money(bestCouponOpt.couponDiscount, ctx.cur)} · ${bestCouponOpt.label}` : "None"],
    ["Reward benefits", bestRewards && bestRewards.rewardValue > 0
      ? `≈ ${money(bestRewards.rewardValue, ctx.cur)} · ${bestRewards.label}`
      : hasRewardRate ? "Rate entered — no reward value on this purchase" : "None entered"],
    ["Fees + GST (winner)", money(winner.fees + winner.gstOnFees, ctx.cur)],
    [`${ctx.t("totalBenefit")} (winner)`, money(winner.netSavings, ctx.cur)],
  ] : [];

  return (
    <section aria-label={ctx.t("smartestPayment")} className={`${prominent ? "ref-panel" : cardCls} p-5`}>
      <p className="eyebrow text-[var(--accent)]">{ctx.t("paySmarter")}</p>
      <h2 className={`mt-1 flex items-center gap-2 font-bold tracking-tight text-[var(--text)] ${prominent ? "text-[24px]" : "font-display text-xl font-semibold"}`}>
        <Sparkles size={prominent ? 23 : 19} className="text-[var(--accent)]" />
        {prominent ? ctx.t("whichCardToday") : ctx.t("smartestPayment")}
      </h2>
      <p className="mt-1 text-sm text-[var(--dim)]">
        Compares every saved payment method — cards, UPI-linked cards, bank offers,
        gift cards, coupons and saved promos — for this purchase.
      </p>
      <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-3">
        <Field label="Merchant (optional)">
          <span className="relative block">
            <input aria-label="Merchant" className={`${inputCls} pr-11`} placeholder="e.g. Amazon"
              list="finder-merchants" value={merchant} onChange={(e) => setMerchant(e.target.value)} />
            <datalist id="finder-merchants">
              {merchantNames.map((m) => <option key={m} value={m} />)}
            </datalist>
            <button type="button" disabled={!merchant.trim()}
              aria-label={isFavMerchant ? `Remove ${merchant} from favourite merchants` : `Save ${merchant || "merchant"} as favourite`}
              aria-pressed={isFavMerchant}
              className={`absolute right-1 top-1/2 flex min-h-11 min-w-11 -translate-y-1/2 items-center justify-center rounded-full disabled:opacity-30 ${isFavMerchant ? "text-[var(--warn)]" : "text-[var(--dim)]"}`}
              onClick={() => ctx.patchPrefs({
                favouriteMerchants: toggleFavourite(ctx.prefs.favouriteMerchants, merchant.trim()),
              })}>
              <Star size={18} fill={isFavMerchant ? "currentColor" : "none"} />
            </button>
          </span>
        </Field>
        <Field label="Amount (₹)">
          <input aria-label="Purchase amount" type="number" min={0} className={inputCls} value={amountRaw}
            aria-invalid={!!amountError} onChange={(e) => setAmountRaw(e.target.value)} />
          {amountError && <span className="field-error" role="alert">{amountError}</span>}
        </Field>
        <Field label="Category">
          <select aria-label="Purchase category" className={inputCls} value={category} onChange={(e) => setCategory(e.target.value)}>
            <option>Any</option>
            {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
          </select>
        </Field>
        <Field label="Channel">
          <SegTabs label="Channel" value={channel} onChange={setChannel}
            options={[["online", "Online"], ["offline", "Offline"]] as const} />
        </Field>
        <Field label="Payment method">
          <select aria-label="Payment method filter" className={inputCls} value={methodFilter}
            onChange={(e) => setMethodFilter(e.target.value as "all" | PaymentMethodKind)}>
            <option value="all">All my methods</option>
            <option value="card">Cards only</option>
            <option value="upi">UPI only</option>
            <option value="giftcard">Gift cards only</option>
            <option value="coupon">Coupons only</option>
            <option value="offer">Saved promos only</option>
          </select>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Extra fee (₹)">
            <input aria-label="Extra fee" type="number" min={0} className={inputCls} value={feeRaw}
              aria-invalid={!!feeError} onChange={(e) => setFeeRaw(e.target.value)} />
            {feeError && <span className="field-error" role="alert">{feeError}</span>}
          </Field>
          <Field label="GST on fee (%)">
            <input aria-label="GST percent on fee" type="number" min={0} max={100} className={inputCls} value={gstRaw}
              aria-invalid={!!gstError} onChange={(e) => setGstRaw(e.target.value)} />
            {gstError && <span className="field-error" role="alert">{gstError}</span>}
          </Field>
        </div>
      </div>
      <div className="mt-3">
        <label className={labelCls} htmlFor="whatif-amount">
          {ctx.t("whatIfSpend")} {money(amount, ctx.cur)}?
        </label>
        <input id="whatif-amount" aria-label={ctx.t("whatIfSpend")} type="range" min={100} max={50000} step={100}
          className="lp-range w-full" value={Math.min(50000, Math.max(100, amount || 100))}
          onChange={(e) => setAmount(Number(e.target.value))} />
      </div>
      {(ctx.prefs.favouriteMerchants.length > 0 || top.length > 0) && (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-[var(--dim)]">{ctx.t("merchantIntelligence")}:</span>
          {[...new Set([...ctx.prefs.favouriteMerchants, ...top.map((t) => t.name)])].slice(0, 8).map((m) => (
            <button key={m} type="button" onClick={() => setMerchant(m)}
              className={`${chipCls} min-h-11 border px-3.5 ${merchant === m ? "border-[var(--border-strong)] bg-[var(--accent)]/10 text-[var(--accent)]" : "border-[var(--border)] text-[var(--dim)]"}`}>
              {ctx.prefs.favouriteMerchants.includes(m) && <Star size={14} fill="currentColor" />}
              <BrandBadge name={m} kind="merchant" brands={ctx.brands} />
              {top.find((t) => t.name === m) ? ` · ${top.find((t) => t.name === m)!.count}×` : ""}
            </button>
          ))}
        </div>
      )}
      {relevantOffers.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-2 text-sm text-[var(--dim)]">
          <BrandSticker name={merchant.trim()} kind="merchant" brands={ctx.brands} size="md" />
          <span>Live verified offers:</span>
          {relevantOffers.map((o) => (
            <span key={o.id} className="inline-flex items-center gap-2">
              <BankLogo name={o.issuer} brands={ctx.brands} size="sm" />
              <span>{o.title}</span>
            </span>
          ))}
        </div>
      )}
      {!hasUpiCard && (
        <p className="mt-2 text-xs text-[var(--dim)]">
          No UPI-linked card marked yet — edit a RuPay card and mark it UPI-linked to compare UPI
          benefits. UPI benefits are never assumed without your data.
        </p>
      )}
      <Magnetic className="mt-4">
        <label className="flex min-h-11 items-center gap-2 text-sm font-medium text-[var(--text)]">
          <input type="checkbox" className="h-5 w-5 accent-[var(--accent)]" checked={stackCoupon}
            onChange={(e) => setStackCoupon(e.target.checked)} />
          My wallet coupon stacks with the card offer (only if terms allow)
        </label>
        <label className="flex min-h-11 items-center gap-2 text-sm font-medium text-[var(--text)]">
          <input type="checkbox" className="h-5 w-5 accent-[var(--accent)]" checked={includeUnverifiedPersonal}
            onChange={(e) => setIncludeUnverifiedPersonal(e.target.checked)} />
          Include my unverified personal offers (conditional, never guaranteed)
        </label>
        <button type="button" className={`${btnPrimary} min-h-11 px-7`} onClick={findBestDeal}>
          <Sparkles size={16} /> {ctx.t("findBestDeal")}
        </button>
      </Magnetic>

      <div ref={resultsRef} className="scroll-mt-24">
        {activeCards.length === 0 && ctx.wallet.length === 0 && ctx.offers.length === 0 && (
          <div className="mt-4 rounded-2xl bg-[var(--surface2)] p-4 text-sm text-[var(--dim)]">
            <p>Add a card or gift card first — the finder only ranks payment methods you actually have.</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" className={btnPrimary} onClick={() => ctx.openForm("card")}><Plus size={16} /> {ctx.t("addCard")}</button>
              <StarterCardsButton ctx={ctx} />
            </div>
          </div>
        )}

        {winner && comparison ? (
          <>
            <div className="winner-panel m-result mt-5 rounded-2xl border border-[var(--border-strong)]/55 bg-[var(--accent)]/[0.07] p-5"
              aria-label={ctx.t("bestPaymentMethod")}>
              <p className="eyebrow text-[var(--accent)]">{ctx.t("bestPaymentMethod")}</p>
              <div className="mt-3 grid items-center gap-5 sm:grid-cols-[1fr_auto]">
                <div className="min-w-0">
                  <h3 className="flex flex-wrap items-center gap-2 text-xl font-bold text-[var(--text)]">
                    {winner.label}
                    <span className={`${chipCls} bg-[var(--text)] text-[var(--bg)]`}>{ctx.t("bestValue")}</span>
                  </h3>
                  {winner.sublabel && <p className="text-sm text-[var(--dim)]">{winner.sublabel}</p>}
                  <p className="mt-2.5 flex flex-wrap items-center gap-2" aria-label="Payment identity">
                    {merchant.trim() && <BrandSticker name={merchant.trim()} kind="merchant" brands={ctx.brands} size="md" />}
                    {winnerCard && <BankLogo name={winnerCard.data.bank} brands={ctx.brands} size="md" />}
                    {winnerCard && <NetworkLogo name={winnerCard.data.network} brands={ctx.brands} size="md" />}
                    {!winnerCard && (winner.kind === "giftcard" || winner.kind === "coupon") && (
                      <BrandSticker name={winner.label} kind="merchant" brands={ctx.brands} size="md" />
                    )}
                    <span className="brand-discount-badge">Save {money(winner.netSavings, ctx.cur)}</span>
                  </p>
                  <p className="mt-2 text-[34px] font-bold leading-none text-[var(--good)]">
                    Save <CountUp value={winner.netSavings} format={(n) => money(n, ctx.cur)} />
                  </p>
                  <p className="mt-1 text-sm text-[var(--dim)]">
                    {ctx.t("finalEffectiveCost")}: <strong className="text-[var(--text)]">{money(winner.finalPayable, ctx.cur)}</strong>
                    {" "}on {money(amount, ctx.cur)}{merchant.trim() ? ` at ${merchant.trim()}` : ""}
                  </p>
                  {benefitChips(winner)}
                  <ul className="mt-3 list-disc space-y-0.5 pl-5 text-sm text-[var(--dim)]">
                    {comparison.reasons.map((r, i) => <li key={i}>{r}</li>)}
                  </ul>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <button type="button" className={`${btnPrimary} min-h-11`}
                      onClick={() => { setConfirmOpt(winner); setActualSaving(String(winner.netSavings)); }}>
                      <Check size={16} /> {ctx.t("iPaidWithThis")}
                    </button>
                    <button type="button" className={`${btnGhost} min-h-11`} onClick={() => void shareResult()}>
                      <Share2 size={16} /> {ctx.t("shareResult")}
                    </button>
                    <button type="button" className={`${btnGhost} min-h-11`} onClick={() => void shareImage()}>
                      <Download size={16} /> {ctx.t("shareResult")} (image)
                    </button>
                  </div>
                </div>
                {winnerCard && (
                  <div className="winner-card mx-auto w-[min(300px,80vw)]">
                    <CardVisual design={designForUserCard(winnerCard.data)} bank={winnerCard.data.bank}
                      name={winnerCard.data.name} network={winnerCard.data.network} type={winnerCard.data.type}
                      last4={winnerCard.data.last4} hideDetails={!!ctx.settings.hideCardDetails}
                      size="md" style={{ width: "100%" }} />
                    <p className="mt-1.5 text-center text-[11px] text-[var(--dim)]">{ctx.t("illustrativeNote")}</p>
                  </div>
                )}
              </div>
              <dl className="mt-4 space-y-1 border-t border-[var(--border)] pt-3 text-sm">
                {breakdown(winner).map(([label, v, tone]) => (
                  <div key={label} className="flex justify-between">
                    <dt className="text-[var(--dim)]">{label}</dt>
                    <dd className={`font-semibold ${tone === "good" ? "text-[var(--good)]" : tone === "bad" ? "text-[var(--bad)]" : tone === "warn" ? "text-[var(--warn)]" : "text-[var(--text)]"}`}>
                      {v < 0 ? `−${money(-v, ctx.cur)}` : money(v, ctx.cur)}
                    </dd>
                  </div>
                ))}
                <div className="flex justify-between border-t border-[var(--border)] pt-1.5">
                  <dt className="font-semibold text-[var(--text)]">{ctx.t("totalBenefit")}</dt>
                  <dd className="font-extrabold text-[var(--good)]">{money(winner.netSavings, ctx.cur)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="font-semibold text-[var(--text)]">{ctx.t("finalEffectiveCost")}</dt>
                  <dd className="font-extrabold text-[var(--text)]">{money(winner.finalPayable, ctx.cur)}</dd>
                </div>
              </dl>
            </div>

            {summary.length > 0 && (
              <div className="mt-4 grid grid-cols-2 gap-2 lg:grid-cols-4" aria-label="Smart match summary">
                {summary.map(([label, value]) => (
                  <div key={label} className="rounded-2xl bg-[var(--surface2)] px-3.5 py-3">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--dim)]">{label}</p>
                    <p className="mt-0.5 truncate text-sm font-bold text-[var(--text)]" title={value}>{value}</p>
                  </div>
                ))}
              </div>
            )}

            {eligible.length > 1 && (
              <div className="mt-5 overflow-x-auto">
                <h3 className="mb-2 font-bold text-[var(--text)]">Top {Math.min(3, eligible.length)} compared</h3>
                <table className="table-pro w-full min-w-[560px]">
                  <thead>
                    <tr className="text-left text-[var(--dim)]">
                      <th className="p-2">Method</th><th className="num p-2">Instant</th>
                      <th className="num p-2">{ctx.t("conditional")}</th><th className="num p-2">{ctx.t("estimated")}</th>
                      <th className="num p-2">Fees+GST</th><th className="num p-2">{ctx.t("totalBenefit")}</th>
                      <th className="num p-2">You pay</th>
                    </tr>
                  </thead>
                  <tbody>
                    {eligible.slice(0, 3).map((o, i) => (
                      <tr key={o.id} className={`border-t border-[var(--border)] ${i === 0 ? "font-semibold text-[var(--text)]" : "text-[var(--dim)]"}`}>
                        <td className="p-2">
                          <span className="flex items-center gap-2">
                            <span>{i + 1}.</span>
                            {(() => {
                              const oc = (o.kind === "card" || o.kind === "upi")
                                ? ctx.cards.find((c) => c.id === o.id.replace(/-upi$/, "")) : undefined;
                              return oc
                                ? <><BankLogo name={oc.data.bank} brands={ctx.brands} size="sm" /><NetworkLogo name={oc.data.network} brands={ctx.brands} size="sm" /></>
                                : <BrandBadge name={o.label} kind="merchant" brands={ctx.brands} showName={false} />;
                            })()}
                            <span>{o.label}{o.unverified ? ` (${ctx.t("notVerified")})` : ""}</span>
                          </span>
                        </td>
                        <td className="num p-2 tabular-nums">{money(o.instantDiscount + o.couponDiscount + o.giftCardDiscountRealised, ctx.cur)}</td>
                        <td className="num p-2 tabular-nums">{money(o.conditionalSavings, ctx.cur)}</td>
                        <td className="num p-2 tabular-nums">{money(o.estimatedSavings, ctx.cur)}</td>
                        <td className="num p-2 tabular-nums">{money(o.fees + o.gstOnFees, ctx.cur)}</td>
                        <td className="num p-2 font-bold tabular-nums text-[var(--good)]">{money(o.netSavings, ctx.cur)}</td>
                        <td className="num p-2 tabular-nums">{money(o.finalPayable, ctx.cur)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <ol className="mt-4 space-y-3">
              {eligible.map((o, i) => {
                const expanded = expandedId === o.id;
                return (
                  <li key={o.id} style={stagger(i)}
                    className={`anim-stagger rounded-2xl p-4 ${i === 0 ? "bg-[var(--accent)]/[0.08] ring-1 ring-inset ring-[var(--border-strong)]/60" : "bg-[var(--surface2)]"}`}>
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="flex flex-wrap items-center gap-2 font-bold text-[var(--text)]">
                          {(() => {
                            const oc = (o.kind === "card" || o.kind === "upi")
                              ? ctx.cards.find((c) => c.id === o.id.replace(/-upi$/, "")) : undefined;
                            return oc
                              ? <><BankLogo name={oc.data.bank} brands={ctx.brands} size="sm" /><NetworkLogo name={oc.data.network} brands={ctx.brands} size="sm" /></>
                              : <BrandBadge name={o.label} kind="merchant" brands={ctx.brands} showName={false} />;
                          })()}
                          {o.label}
                          {i === 0 && <span className={`${chipCls} bg-[var(--text)] text-[var(--bg)]`}>{ctx.t("bestValue")}</span>}
                        </p>
                        {o.sublabel && <p className="text-sm text-[var(--dim)]">{o.sublabel}</p>}
                      </div>
                      <div className="text-right">
                        <p className="font-display text-xl font-bold leading-none text-[var(--good)]">Save {money(o.netSavings, ctx.cur)}</p>
                        <p className="mt-1 text-xs text-[var(--dim)]">You pay {money(o.finalPayable, ctx.cur)}</p>
                      </div>
                    </div>
                    {benefitChips(o)}
                    <div className="mt-2 flex flex-wrap gap-2">
                      <button type="button" aria-expanded={expanded}
                        className="flex min-h-11 items-center gap-1 text-sm font-semibold text-[var(--accent)]"
                        onClick={() => setExpandedId(expanded ? null : o.id)}>
                        Calculation <ChevronDown size={16} className={expanded ? "rotate-180 transition-transform" : "transition-transform"} />
                      </button>
                      <button type="button" className="flex min-h-11 items-center gap-1 text-sm font-semibold text-[var(--dim)]"
                        onClick={() => { setConfirmOpt(o); setActualSaving(String(o.netSavings)); }}>
                        <Check size={16} /> {ctx.t("iPaidWithThis")}
                      </button>
                    </div>
                    {expanded && (
                      <div className="m-result">
                        <dl className="mt-2 space-y-1 text-sm">
                          {breakdown(o).map(([label, v, tone]) => (
                            <div key={label} className="flex justify-between">
                              <dt className="text-[var(--dim)]">{label}</dt>
                              <dd className={`font-semibold ${tone === "good" ? "text-[var(--good)]" : tone === "bad" ? "text-[var(--bad)]" : tone === "warn" ? "text-[var(--warn)]" : "text-[var(--text)]"}`}>
                                {v < 0 ? `−${money(-v, ctx.cur)}` : money(v, ctx.cur)}
                              </dd>
                            </div>
                          ))}
                          <div className="flex justify-between border-t border-[var(--border)] pt-1.5">
                            <dt className="font-semibold text-[var(--text)]">{ctx.t("totalBenefit")}</dt>
                            <dd className="font-extrabold text-[var(--good)]">{money(o.netSavings, ctx.cur)}</dd>
                          </div>
                          <div className="flex justify-between">
                            <dt className="font-semibold text-[var(--text)]">{ctx.t("finalEffectiveCost")}</dt>
                            <dd className="font-extrabold text-[var(--text)]">{money(o.finalPayable, ctx.cur)}</dd>
                          </div>
                        </dl>
                        {o.reasons.length > 0 && (
                          <ul className="mt-2 list-disc space-y-0.5 pl-5 text-sm text-[var(--dim)]">
                            {o.reasons.map((r, j) => <li key={j}>{r}</li>)}
                          </ul>
                        )}
                      </div>
                    )}
                  </li>
                );
              })}
            </ol>
          </>
        ) : amount > 0 && (activeCards.length > 0 || ctx.wallet.length > 0 || ctx.offers.length > 0) ? (
          <p className="mt-4 rounded-2xl bg-[var(--surface2)] p-4 text-sm text-[var(--dim)]">
            No eligible payment method beats paying {money(amount, ctx.cur)} in full
            {merchant.trim() ? ` at ${merchant.trim()}` : ""} right now.
            {methodFilter === "upi" && !hasUpiCard
              ? " No card is marked UPI-linked, so no UPI benefit can be claimed."
              : ""}
          </p>
        ) : null}
        {nearMisses.length > 0 && (
          <div className="mt-4">
            <h3 className="font-bold text-[var(--text)]">Near misses</h3>
            <ul className="mt-1 space-y-1 text-sm text-[var(--dim)]">
              {nearMisses.map((o) => (
                <li key={o.id}>
                  <strong className="text-[var(--text)]">{o.label}</strong> — spend {money(o.nearMiss!.shortfall, ctx.cur)} more
                  to unlock {o.nearMiss!.offerLabel} (save about {money(o.nearMiss!.potentialSaving, ctx.cur)}).
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="mt-6">
          <h3 className="font-bold text-[var(--text)]">{ctx.t("bestByCategory")}</h3>
          <p className="text-xs text-[var(--dim)]">
            Ranked from your cards and live verified offers at {money(amount, ctx.cur)}.
            Categories with no eligible saving say so — nothing is invented.
          </p>
          <div className="swipe-rail no-scrollbar -mx-4 mt-3 flex gap-3 overflow-x-auto px-4 pb-1 lg:mx-0 lg:grid lg:grid-cols-3 lg:overflow-visible lg:px-0">
            {categoryBest.map(({ category: cat, best }) => (
              <button key={cat} type="button" onClick={() => setCategory(cat)}
                aria-pressed={category === cat}
                className={`w-[62%] shrink-0 rounded-2xl p-4 text-left transition sm:w-[38%] lg:w-auto ${category === cat ? "bg-[var(--accent)]/[0.1] ring-1 ring-inset ring-[var(--border-strong)]/60" : "bg-[var(--surface2)]"}`}>
                <p className="text-[13px] font-semibold text-[var(--dim)]">{cat}</p>
                {best ? (
                  <>
                    <p className="mt-0.5 truncate font-bold text-[var(--text)]">{best.label}</p>
                    <p className="text-sm font-semibold text-[var(--good)]">Save {money(best.netSavings, ctx.cur)}</p>
                  </>
                ) : (
                  <p className="mt-0.5 text-sm text-[var(--dim)]">No eligible saving yet</p>
                )}
              </button>
            ))}
          </div>
        </div>
      </div>
      <p className="mt-4 text-xs leading-relaxed text-[var(--dim)]">
        Assumptions: verified catalogue offers only count as guaranteed, with their stated caps and
        minimum spends; cashback is conditional (paid later, never instant); “up to” discounts and
        reward-point values are estimates; unverified promos are conditional, never guaranteed.
        Gift-card saving is only the purchase discount on the portion spent — face value is your own
        money and is never counted. The entered fee (plus GST) applies to card payments, not UPI.
        EMI-only offers are excluded for UPI and debit cards. Re-check the official offer page before
        paying — banks can change or withdraw offers.
      </p>
      {confirmOpt && (
        <Sheet title={ctx.t("iPaidWithThis")} onClose={() => setConfirmOpt(null)}>
          <form className="space-y-4" onSubmit={(e) => {
            e.preventDefault();
            if (actualSaving.trim() !== "" && !(Number(actualSaving) >= 0)) {
              ctx.toast("Actual saving can't be negative."); return;
            }
            const amt = Number(actualSaving) || 0;
            const cardId = (confirmOpt.kind === "card" || confirmOpt.kind === "upi")
              ? confirmOpt.id.replace(/-upi$/, "") : "";
            ctx.save("saving", uid("saving"), {
              amount: amt,
              merchant: merchant.trim() || confirmOpt.label,
              category: category === "Any" ? "Other" : category,
              cardId,
              walletId: confirmOpt.kind === "giftcard" || confirmOpt.kind === "coupon" ? confirmOpt.id : "",
              offerId: confirmOpt.offerId ?? "",
              method: confirmOpt.kind,
              cashbackPortion: Math.min(amt, confirmOpt.cashback),
              date: todayISO(),
              note: `Confirmed via Smartest Payment · ${confirmOpt.label} · guaranteed ${money(confirmOpt.guaranteedSavings, ctx.cur)} · conditional ${money(confirmOpt.conditionalSavings, ctx.cur)} · estimated ${money(confirmOpt.estimatedSavings, ctx.cur)}`,
            });
            keyActionFeedback("copy");
            ctx.toast(`Realised saving logged: ${money(amt, ctx.cur)}`);
            setConfirmOpt(null);
          }}>
            <p className="text-sm text-[var(--dim)]">
              Only what you confirm here is stored as a realised saving and added to your
              Savings Journey. Estimates are never auto-counted.
            </p>
            <p className="font-bold text-[var(--text)]">{confirmOpt.label}</p>
            {benefitChips(confirmOpt)}
            <Field label="Actual saving you received (₹)">
              <input aria-label="Actual saving" type="number" min={0} className={inputCls}
                value={actualSaving} onChange={(e) => setActualSaving(e.target.value)} />
            </Field>
            <button type="submit" className={`${btnPrimary} w-full min-h-11`}>
              <Check size={16} /> Confirm realised saving
            </button>
          </form>
        </Sheet>
      )}
    </section>
  );
}

/* ------------------------------------------------------------- money tools */
function MoneyTools({ ctx, focus }: { ctx: AppCtx; focus?: ToolsView }) {
  const [emi, setEmi] = useState({ amount: 50000, rate: 14, months: 12, fee: 0, discount: 5000, gstPercent: 18, cashback: 0, noCost: false, rateType: "reducing" as "reducing" | "flat", gstInterest: 0, foreclosure: 0 });
  const [points, setPoints] = useState({ balance: 0, perPoint: 0, target: 5000 });
  const result = emiCost({
    amount: emi.amount, annualRatePercent: emi.rate, months: emi.months,
    processingFee: emi.fee, discount: emi.discount,
    gstPercentOnFees: emi.gstPercent, cashback: emi.cashback, noCost: emi.noCost,
    rateType: emi.rateType, gstPercentOnInterest: emi.gstInterest, foreclosureFee: emi.foreclosure,
  });
  const gstOnFees = result.gstOnFees;
  const totalCharges = result.totalCharges;
  useEffect(() => {
    if (!focus || focus === "finder") return;
    // Delayed + retried: the parent tab effect scrolls to top on view
    // change and child effects run first, which used to cancel this.
    const timers = [60, 260].map((ms) => window.setTimeout(() => {
      document.getElementById(`tool-${focus}`)?.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth", block: "start" });
    }, ms));
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, [focus]);
  // Raw text per field: typing a negative shows an error and leaves the
  // calculation untouched instead of flipping/clamping the sign.
  const [rawNums, setRawNums] = useState<Record<string, string>>({});
  const [numErrors, setNumErrors] = useState<Record<string, string>>({});
  const num = (label: string, value: number, set: (n: number) => void, step = "1") => (
    <Field label={label}>
      <input aria-label={label} type="number" min={0} step={step} className={inputCls}
        value={rawNums[label] ?? String(value)} aria-invalid={!!numErrors[label]}
        onChange={(e) => {
          const raw = e.target.value;
          setRawNums((r) => ({ ...r, [label]: raw }));
          if (raw.trim() === "") { setNumErrors((r) => ({ ...r, [label]: "" })); set(0); return; }
          const n = Number(raw);
          if (!Number.isFinite(n) || n < 0) {
            setNumErrors((r) => ({ ...r, [label]: `${label} can't be negative.` }));
            return;
          }
          setNumErrors((r) => ({ ...r, [label]: "" }));
          set(n);
        }} />
      {numErrors[label] && <span className="field-error" role="alert">{numErrors[label]}</span>}
    </Field>
  );
  const timelineItems = [
    ...ctx.offers.filter((o) => o.data.status === "active" && o.data.expiry)
      .map((o) => ({ id: `my-${o.id}`, brand: String(o.data.merchant ?? ""), label: `${o.data.merchant} — ${o.data.title}`, expiry: o.data.expiry as string })),
    ...ctx.wallet.filter((w) => (w.data.status === "active" || w.data.status === "partial") && w.data.expiry)
      .map((w) => ({ id: `w-${w.id}`, brand: String(w.data.brand ?? ""), label: `${w.data.brand} ${w.data.kind2 === "gift" ? "gift card" : w.data.kind2 === "voucher" ? "voucher" : "coupon"} · ${money(Number(w.data.balance ?? 0), ctx.cur, ctx.hideBal)} left`, expiry: w.data.expiry as string })),
    ...ctx.allCatalogue.filter((o) => isCatalogueLive(o) && o.validTill)
      .map((o) => ({ id: `cat-${o.id}`, brand: o.merchant, label: `${o.merchant} (${o.issuer}) — ${o.title}`, expiry: o.validTill as string })),
  ];
  const grouped = groupByExpiryMonth(timelineItems).slice(0, 4);
  return (
    <section aria-label="Money tools" className="space-y-4">
      <h2 className="flex items-center gap-2 font-display text-xl font-semibold tracking-tight text-[var(--text)]">
        <Calculator size={18} className="text-[var(--accent)]" /> Money tools
      </h2>
      <div className="grid gap-4 lg:grid-cols-5">
        <div id="tool-emi" className={`${cardCls} scroll-mt-24 p-5 lg:col-span-3`}>
          <h3 className="font-bold text-[var(--text)]">EMI true-cost calculator</h3>
          <p className="mt-1 text-sm text-[var(--dim)]">
            Many bank offers are EMI-only. Enter your bank's actual rate and fees to see whether the
            discount survives the interest. Your figures only — nothing is fetched.
          </p>
          <div className="mt-3 grid grid-cols-2 gap-3">
            {num("Price (₹)", emi.amount, (n) => setEmi({ ...emi, amount: n }))}
            {num("Instant discount (₹)", emi.discount, (n) => setEmi({ ...emi, discount: n }))}
            {num("Interest rate (% / year)", emi.rate, (n) => setEmi({ ...emi, rate: n }), "0.1")}
            {num("Tenure (months)", emi.months, (n) => setEmi({ ...emi, months: Math.max(1, Math.round(n)) }))}
            {num("Processing fee (₹)", emi.fee, (n) => setEmi({ ...emi, fee: n }))}
            {num("GST on fees (%)", emi.gstPercent, (n) => setEmi({ ...emi, gstPercent: n }), "0.1")}
            {num("Cashback on EMI (₹)", emi.cashback, (n) => setEmi({ ...emi, cashback: n }))}
            <Field label="Rate type">
              <select aria-label="EMI rate type" className={inputCls} value={emi.rateType}
                onChange={(e) => setEmi({ ...emi, rateType: e.target.value as "reducing" | "flat" })}>
                <option value="reducing">Reducing balance (standard)</option>
                <option value="flat">Flat rate</option>
              </select>
            </Field>
            {num("GST on interest (%)", emi.gstInterest, (n) => setEmi({ ...emi, gstInterest: n }), "0.1")}
            {num("Foreclosure fee if closing early (₹)", emi.foreclosure, (n) => setEmi({ ...emi, foreclosure: n }))}
          </div>
          <p className="mt-2 text-xs text-[var(--dim)]">Banks differ: check whether your rate is reducing or flat, and whether GST applies to interest/fees. Foreclosure is an assumption only if you close early.</p>
          <div className="mt-3 flex items-center justify-between gap-3">
            <span className="text-sm font-medium text-[var(--text)]">
              No-cost EMI {emi.noCost ? <span className={`${chipCls} ml-1 bg-[var(--good)]/10 text-[var(--good)] ring-1 ring-inset ring-[var(--good)]/30`}>No-cost</span> : <span className={`${chipCls} ml-1 bg-[var(--surface2)] text-[var(--dim)]`}>Regular EMI</span>}
              <span className="block text-xs font-normal text-[var(--dim)]">Interest offset by an upfront discount from the merchant/bank.</span>
            </span>
            <Toggle label="No-cost EMI" checked={emi.noCost} onChange={(v) => setEmi({ ...emi, noCost: v })} />
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3" aria-label="EMI result summary">
            <div className="rounded-2xl border border-[var(--border-strong)]/40 bg-[var(--accent)]/[0.07] px-4 py-3">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--dim)]">Monthly EMI</p>
              <p className="mt-0.5 text-2xl font-extrabold leading-none tabular-nums text-[var(--text)]">
                <CountUp value={result.monthly} format={(n) => money(n, ctx.cur)} />
              </p>
              <p className="mt-1 text-xs text-[var(--dim)]">for {plural(emi.months, "month", "months")}</p>
            </div>
            <div className="rounded-2xl border border-[var(--border-strong)]/40 bg-[var(--accent)]/[0.07] px-4 py-3">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--dim)]">True cost</p>
              <p className="mt-0.5 text-2xl font-extrabold leading-none tabular-nums text-[var(--text)]">
                <CountUp value={result.netCost} format={(n) => money(n, ctx.cur)} />
              </p>
              <p className="mt-1 text-xs text-[var(--dim)]">all-in, after discount{emi.cashback > 0 ? " + cashback" : ""}</p>
            </div>
          </div>
          <dl className="mt-4 space-y-1.5 text-sm">
            <div className="flex justify-between"><dt className="text-[var(--dim)]">Monthly EMI</dt><dd className="font-bold text-[var(--text)]">{money(result.monthly, ctx.cur)}</dd></div>
            <div className="flex justify-between"><dt className="text-[var(--dim)]">Principal financed</dt><dd className="font-semibold text-[var(--text)]">{money(result.principal, ctx.cur)}</dd></div>
            <div className="flex justify-between"><dt className="text-[var(--dim)]">{emi.noCost ? "Interest subvented by merchant/bank (not charged to you)" : `Total interest (${emi.rateType})`}</dt><dd className="font-semibold text-[var(--bad)]">{emi.noCost ? "" : "+"}{money(result.totalInterest, ctx.cur)}</dd></div>
            {result.gstOnInterest > 0 && <div className="flex justify-between"><dt className="text-[var(--dim)]">GST on interest ({emi.gstInterest}%)</dt><dd className="font-semibold text-[var(--text)]">+{money(result.gstOnInterest, ctx.cur)}</dd></div>}
            {result.foreclosureFee > 0 && <div className="flex justify-between"><dt className="text-[var(--dim)]">Foreclosure fee (assumed)</dt><dd className="font-semibold text-[var(--text)]">+{money(result.foreclosureFee, ctx.cur)}</dd></div>}
            <div className="flex justify-between"><dt className="text-[var(--dim)]">Processing fee</dt><dd className="font-semibold text-[var(--text)]">+{money(result.fees, ctx.cur)}</dd></div>
            <div className="flex justify-between"><dt className="text-[var(--dim)]">GST on fees ({emi.gstPercent}%)</dt><dd className="font-semibold text-[var(--text)]">+{money(gstOnFees, ctx.cur)}</dd></div>
            <div className="flex justify-between"><dt className="text-[var(--dim)]">Total charges (interest + fees + GST)</dt><dd className="font-semibold text-[var(--bad)]">+{money(totalCharges, ctx.cur)}</dd></div>
            <div className="flex justify-between"><dt className="text-[var(--dim)]">Discount</dt><dd className="font-semibold text-[var(--good)]">−{money(result.discount, ctx.cur)}</dd></div>
            {emi.cashback > 0 && <div className="flex justify-between"><dt className="text-[var(--dim)]">Cashback</dt><dd className="font-semibold text-[var(--good)]">−{money(emi.cashback, ctx.cur)}</dd></div>}
            <div className="flex justify-between border-t border-[var(--border)] pt-2"><dt className="font-semibold text-[var(--text)]">True cost</dt><dd className="font-extrabold text-[var(--text)]">{money(result.netCost, ctx.cur)}</dd></div>
          </dl>
          <p className={`mt-3 rounded-2xl px-4 py-3 text-sm font-medium ${result.netExtraVsCash <= 0 ? "bg-[var(--surface2)] text-[var(--good)]" : "bg-red-500/10 text-[var(--bad)]"}`}>
            {result.netExtraVsCash <= 0
              ? `Worth it: you save ${money(-result.netExtraVsCash, ctx.cur)} vs paying cash (${result.effectiveDiscountPercent}% effective).`
              : `Not worth it: EMI costs ${money(result.netExtraVsCash, ctx.cur)} more than paying cash — the interest eats the discount.`}
          </p>
        </div>
        <div id="tool-points" className={`${cardCls} scroll-mt-24 p-5 lg:col-span-2`}>
          <h3 className="flex items-center gap-2 font-bold text-[var(--text)]"><Coins size={18} className="text-[var(--accent)]" /> Reward-points calculator</h3>
          <p className="mt-1 text-sm text-[var(--dim)]">
            Point values differ by bank and redemption type, so enter the value from your bank's
            rewards page — this app never assumes one.
          </p>
          <div className="mt-3 grid grid-cols-2 gap-3">
            {num("Points balance", points.balance, (n) => setPoints({ ...points, balance: n }))}
            {num("Value per point (₹)", points.perPoint, (n) => setPoints({ ...points, perPoint: n }), "0.01")}
            {num("Target saving (₹)", points.target, (n) => setPoints({ ...points, target: n }))}
          </div>
          <p className="mt-2 text-xs font-semibold uppercase tracking-wide text-[var(--dim)]">Manual estimate — not a saved balance</p>
          <dl className="mt-2 space-y-1.5 text-sm">
            <div className="flex justify-between"><dt className="text-[var(--dim)]">Manually entered points are worth (estimate)</dt>
              <dd className="font-extrabold text-[var(--good)]">{money(pointsValue(points.balance, points.perPoint), ctx.cur)}</dd></div>
            <div className="flex justify-between"><dt className="text-[var(--dim)]">Points needed for {money(points.target, ctx.cur)}</dt>
              <dd className="font-bold text-[var(--text)]">{points.perPoint > 0 ? pointsNeededFor(points.target, points.perPoint).toLocaleString("en-IN") : "Enter a value per point"}</dd></div>
          </dl>
          {ctx.cards.filter((c) => cardPoints(c.data) > 0).length > 0 ? (
            <div className="mt-3 border-t border-[var(--border)] pt-3">
              <p className={labelCls}>Your cards' points balances</p>
              <div className="space-y-3">
              {ctx.cards.filter((c) => cardPoints(c.data) > 0).map((c) => {
                const knownRate = Number(c.data.rewardRate) > 0;
                const rate = knownRate ? Number(c.data.rewardRate) : points.perPoint;
                const value = pointsValue(cardPoints(c.data), rate);
                const pct = points.target > 0 ? Math.min(100, Math.round((value / points.target) * 100)) : 0;
                return (
                  <div key={c.id} className="rounded-2xl border border-[var(--border-strong)]/35 bg-[var(--accent)]/[0.05] p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="flex items-center gap-2">
                        <BankLogo name={String(c.data.bank)} brands={ctx.brands} size="sm" />
                        <NetworkLogo name={String(c.data.network ?? "")} brands={ctx.brands} size="sm" />
                        <span className="font-bold text-[var(--text)]">{c.data.bank} {c.data.name}</span>
                      </span>
                      <span className="text-lg font-extrabold tabular-nums text-[var(--good)]">
                        <CountUp value={value} format={(n) => money(n, ctx.cur)} />
                      </span>
                    </div>
                    <p className="mt-1 text-sm text-[var(--dim)]">
                      {cardPoints(c.data).toLocaleString("en-IN")} points · ₹{rate}/point
                      {knownRate ? " (your card's rate)" : rate > 0 ? " (manual estimate — rate not saved on card)" : " (no rate known — value not shown)"}
                    </p>
                    <div className="mt-2.5" role="img" aria-label={`${pct}% of your ${money(points.target, ctx.cur)} target`}>
                      <div className="h-2 overflow-hidden rounded-full bg-[var(--surface2)]">
                        <div className="m-progress h-full rounded-full" style={{ width: `${pct}%`, background: "var(--text)" }} />
                      </div>
                      <p className="mt-1 text-xs text-[var(--dim)]">{pct}% of your {money(points.target, ctx.cur)} target</p>
                    </div>
                  </div>
                );
              })}
              </div>
              <p className="mt-1 text-sm text-[var(--dim)]">
                Total at known per-card rates: <strong className="text-[var(--text)]">{money(ctx.cards.reduce((sum, c) => sum + (Number(c.data.rewardRate) > 0 ? pointsValue(cardPoints(c.data), Number(c.data.rewardRate)) : 0), 0), ctx.cur)}</strong>
                {" "}(cards without a saved rate are excluded — manual estimates above are not added in).
              </p>
            </div>
          ) : (
            <p className="mt-3 border-t border-[var(--border)] pt-3 text-sm text-[var(--dim)]">
              No points balances yet — add reward points and value-per-point when editing a card.
            </p>
          )}
        </div>
      </div>
      <div className={`${cardCls} panel-pad`}>
        <h3 className="flex items-center gap-2 font-bold text-[var(--text)]">
          <CalendarDays size={18} className="text-[var(--accent)]" /> Expiry timeline
        </h3>
        <p className="mt-1 text-sm text-[var(--dim)]">Your saved offers, gift cards/coupons and live verified offers, grouped by expiry month.</p>
        {grouped.length === 0 && <p className="mt-3 text-sm text-[var(--dim)]">Nothing with an expiry date yet.</p>}
        {grouped.map((g) => (
          <div key={g.month} className="mt-3">
            <p className={labelCls}>{g.label}</p>
            <ul className="space-y-1.5">
              {g.items.slice(0, 8).map((item) => {
                const badge = expiryBadge(item.expiry);
                return (
                  <li key={item.id} className="flex items-center gap-2.5 rounded-2xl bg-[var(--surface2)] px-3 py-2.5 text-sm">
                    <BrandBadge name={item.brand} kind="merchant" brands={ctx.brands} showName={false} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[var(--text)]">{item.label}</span>
                      <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-[var(--bg)]" aria-hidden>
                        <span className="m-progress block h-full rounded-full" style={{
                          width: `${Math.max(4, Math.min(100, 100 - Math.max(0, daysLeft(item.expiry)) * 2))}%`,
                          background: daysLeft(item.expiry) <= 7 ? "var(--bad)" : daysLeft(item.expiry) <= 30 ? "var(--warn)" : "var(--text)",
                        }} />
                      </span>
                    </span>
                    <span className={`${chipCls} ${badge.cls} shrink-0`}>{badge.label}</span>
                    <span className="hidden shrink-0 text-xs text-[var(--dim)] sm:block">{fmtDate(item.expiry)}</span>
                  </li>
                );
              })}
              {g.items.length > 8 && <li className="text-xs text-[var(--dim)]">+{g.items.length - 8} more this month — see Offers tab.</li>}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}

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
function InstallAppRow({ ctx }: { ctx: AppCtx }) {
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
function CardsScreen({ ctx, detailId, onDetailConsumed }: { ctx: AppCtx; detailId?: string | null; onDetailConsumed?: () => void }) {
  const [detail, setDetail] = useState<Rec | null>(null);
  const [compare, setCompare] = useState<string[]>([]);
  const [showCompare, setShowCompare] = useState(false);
  const [frontId, setFrontId] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const carouselRef = useRef<HTMLDivElement>(null);
  const view: "carousel" | "stacked" = ctx.settings.cardView === "stacked" ? "stacked" : "carousel";
  const [cardQuery, setCardQuery] = useState("");
  const [fBank, setFBank] = useState("all");
  const [fNetwork, setFNetwork] = useState("all");
  const [fType, setFType] = useState("all");
  const allCards = orderedCards(ctx.cards, ctx);
  const banks = issuerFilterOptions(allCards.map((c) => String(c.data.bank ?? "")));
  const networks = networkFilterOptions(allCards.map((c) => String(c.data.network ?? "")));
  const cards = allCards.filter((c) => {
    if (fBank !== "all" && canonicalBankName(c.data.bank) !== fBank) return false;
    if (fNetwork !== "all" && canonicalNetworkName(c.data.network) !== fNetwork) return false;
    if (fType !== "all" && c.data.type !== fType) return false;
    if (cardQuery && !`${c.data.bank} ${c.data.name} ${c.data.nickname ?? ""} ${c.data.network} ${c.data.type} ${c.data.last4}`.toLowerCase().includes(cardQuery.toLowerCase())) return false;
    return true;
  });
  const live = detail ? ctx.cards.find((c) => c.id === detail.id) ?? null : null;
  useEffect(() => {
    if (detailId) {
      const card = ctx.cards.find((c) => c.id === detailId);
      if (card) { setDetail(card); onDetailConsumed?.(); }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [detailId, ctx.cards.length]);

  const moveCard = (id: string, dir: -1 | 1) => {
    const ids = cards.map((c) => c.id);
    const i = ids.indexOf(id);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j]!, ids[i]!];
    ctx.patchSettings({ cardOrder: ids });
  };
  const dragRef = useRef<{ id: string; startX: number } | null>(null);
  const dragHandlers = (id: string) => ({
    onPointerDown: (e: React.PointerEvent) => {
      dragRef.current = { id, startX: e.clientX };
      (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
    },
    onPointerMove: (e: React.PointerEvent) => {
      const drag = dragRef.current;
      if (!drag || drag.id !== id) return;
      const dx = e.clientX - drag.startX;
      if (dx > 72) { moveCard(id, 1); dragRef.current = { id, startX: e.clientX }; }
      else if (dx < -72) { moveCard(id, -1); dragRef.current = { id, startX: e.clientX }; }
    },
    onPointerUp: () => { dragRef.current = null; },
    onPointerCancel: () => { dragRef.current = null; },
    onKeyDown: (e: React.KeyboardEvent) => {
      if (e.key === "ArrowLeft") { e.preventDefault(); moveCard(id, -1); }
      if (e.key === "ArrowRight") { e.preventDefault(); moveCard(id, 1); }
    },
  });
  const compareBox = (c: Rec) => (
    <label className="mt-2 flex items-center gap-2 text-sm text-[var(--dim)]">
      <input type="checkbox" aria-label={`Compare ${c.data.bank} ${c.data.name}`} className="h-5 w-5 accent-[var(--accent)]"
        checked={compare.includes(c.id)}
        onChange={() => setCompare(compare.includes(c.id) ? compare.filter((x) => x !== c.id) : [...compare.slice(-1), c.id])} />
      Compare
    </label>
  );
  const stackedCards = frontId
    ? [...cards.filter((c) => c.id !== frontId), ...cards.filter((c) => c.id === frontId)]
    : cards;

  return (
    <div className="space-y-5">
      <header className="flex items-center justify-between">
        <h1 className="page-title">{ctx.t("myCards")}</h1>
        <div className="flex gap-2">
          <button type="button" className={btnGhost} disabled={compare.length !== 2} onClick={() => setShowCompare(true)}>
            <ArrowLeftRight size={16} /> Compare{compare.length ? ` (${compare.length}/2)` : ""}
          </button>
          <StarterCardsButton ctx={ctx} />
          <button type="button" className={btnPrimary} onClick={() => ctx.openForm("card")}><Plus size={16} /> Add</button>
        </div>
      </header>
      {allCards.length > 0 && (
        <div className="space-y-3">
          <div className="relative">
            <Search size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--dim)]" />
            <input aria-label={ctx.t("searchCards")} className={`${inputCls} min-h-11 pl-10`} placeholder={ctx.t("searchCards")}
              value={cardQuery} onChange={(e) => setCardQuery(e.target.value)} />
          </div>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Filter cards">
            {([["all", "All"], ["Credit", "Credit"], ["Debit", "Debit"]] as const).map(([v, label]) => {
              const allClear = fType === "all" && fBank === "all" && fNetwork === "all" && !cardQuery;
              const pressed = v === "all" ? allClear : fType === v;
              return (
              <button key={v} type="button" aria-pressed={pressed}
                onClick={() => {
                  if (v === "all") { setFType("all"); setFBank("all"); setFNetwork("all"); setCardQuery(""); }
                  else setFType(v);
                }}
                className={`${chipCls} min-h-11 border px-4 ${pressed ? "border-[var(--border-strong)] bg-[var(--accent)]/10 text-[var(--accent)]" : "border-[var(--border)] text-[var(--dim)]"}`}>{label}</button>
              );
            })}
            {banks.map((b) => (
              <button key={b} type="button" aria-pressed={fBank === b} onClick={() => setFBank(fBank === b ? "all" : b)}
                className={`${chipCls} min-h-11 border px-4 ${fBank === b ? "border-[var(--border-strong)] bg-[var(--accent)]/10 text-[var(--accent)]" : "border-[var(--border)] text-[var(--dim)]"}`}>{b}</button>
            ))}
            {networks.map((n) => (
              <button key={n} type="button" aria-pressed={fNetwork === n} onClick={() => setFNetwork(fNetwork === n ? "all" : n)}
                className={`${chipCls} min-h-11 border px-4 ${fNetwork === n ? "border-[var(--border-strong)] bg-[var(--accent)]/10 text-[var(--accent)]" : "border-[var(--border)] text-[var(--dim)]"}`}>{n}</button>
            ))}
          </div>
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-[var(--dim)]">Tap a card to flip it for benefits and offers. {ctx.t("dragToReorder")} with the handle.</p>
        <SegTabs label="Card view" value={view}
          options={[["carousel", ctx.t("carouselView")], ["stacked", ctx.t("stackedView")]] as const}
          onChange={(v) => ctx.patchSettings({ cardView: v })} />
      </div>
      {cards.length === 0
        ? allCards.length === 0
          ? <Empty icon={<CreditCard size={24} />} title="No cards yet" sub="Add a debit or credit card — verified offers for its bank/network will match automatically."
              action={<span className="flex flex-wrap justify-center gap-2"><button type="button" className={btnPrimary} onClick={() => ctx.openForm("card")}><Plus size={16} /> Add card</button><StarterCardsButton ctx={ctx} /></span>} />
          : <Empty icon={<Search size={24} />} title="No cards match" sub="Try clearing the search or filters."
              action={<button type="button" className={btnGhost} onClick={() => { setCardQuery(""); setFBank("all"); setFNetwork("all"); setFType("all"); }}>Clear filters</button>} />
        : view === "carousel" ? (
          <div ref={carouselRef}
            onScroll={(e) => {
              const el = e.currentTarget;
              if (window.innerWidth >= 1024 || cards.length === 0) return;
              const idx = Math.round(el.scrollLeft / Math.max(1, el.clientWidth * 0.86));
              const card = cards[Math.min(cards.length - 1, Math.max(0, idx))];
              if (card && card.id !== selectedId) setSelectedId(card.id);
            }}
            className="p3-carousel no-scrollbar snap-row -mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-2 lg:mx-0 lg:grid lg:grid-cols-2 lg:overflow-visible lg:px-0">
            {cards.map((c, i) => (
              <div key={c.id} style={stagger(i)} data-card-id={c.id}
                className={`anim-stagger w-[86%] max-w-md shrink-0 snap-center lg:w-full ${(selectedId ?? cards[0]?.id) === c.id ? "is-selected" : ""}`}
                onPointerDown={() => setSelectedId(c.id)}>
                <CardTile rec={c} ctx={ctx} size="lg" flippable
                  onClick={() => setDetail(c)} onOffers={() => setDetail(c)} />
                {c.data.nickname && (
                  <p className="mt-2 truncate text-sm font-semibold text-[var(--text)]">
                    {c.data.nickname} <span className="font-normal text-[var(--dim)]">· {c.data.bank} {c.data.name}</span>
                  </p>
                )}
                <div className="flex items-center justify-between gap-2">
                  {compareBox(c)}
                  <span className="mt-2 flex items-center gap-2 text-sm text-[var(--dim)]">
                    {c.data.inactive ? ctx.t("inactive") : ctx.t("active")}
                    <Toggle label={`${c.data.inactive ? "Activate" : "Deactivate"} ${c.data.bank} ${c.data.name}`}
                      checked={!c.data.inactive}
                      onChange={(v) => { ctx.save("card", c.id, { ...c.data, inactive: !v }); ctx.toast(v ? "Card activated" : "Card deactivated — excluded from finder & matching"); }} />
                  </span>
                  <button type="button" aria-label={`${ctx.t("dragToReorder")}: ${c.data.bank} ${c.data.name}`}
                    title={ctx.t("dragToReorder")}
                    className="mt-2 cursor-grab touch-none rounded-full border border-[var(--border)] p-2 text-[var(--dim)] active:cursor-grabbing"
                    {...dragHandlers(c.id)}>
                    <GripVertical size={16} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="mx-auto max-w-md" aria-label={ctx.t("stackedView")}>
            {stackedCards.map((c, i) => {
              const isFront = i === stackedCards.length - 1;
              return (
                <div key={c.id} className="relative transition-all duration-500"
                  style={{ marginTop: i === 0 ? 0 : -118, zIndex: i }}>
                  {isFront ? (
                    <CardTile rec={c} ctx={ctx} size="lg" flippable
                      onClick={() => setDetail(c)} onOffers={() => setDetail(c)} />
                  ) : (
                    <button type="button" className="block w-full text-left"
                      aria-label={`Bring ${c.data.bank} ${c.data.name} to front`}
                      onClick={() => setFrontId(c.id)}>
                      <CardVisual design={designForUserCard(c.data)} bank={c.data.bank} name={c.data.name}
                        network={c.data.network} type={c.data.type} last4={c.data.last4} expiry={c.data.expiry}
                        nickname={c.data.nickname} hideDetails={!!ctx.settings.hideCardDetails}
                        size="lg" tilt={false} style={{ width: "100%" }} />
                    </button>
                  )}
                </div>
              );
            })}
            <div className="mt-3 flex items-center justify-between">
              {stackedCards.length > 0 && compareBox(stackedCards[stackedCards.length - 1]!)}
              <span className="mt-2 inline-flex items-center gap-1.5 text-xs text-[var(--dim)]">
                <Layers size={14} /> Tap a card behind to bring it to front
              </span>
            </div>
          </div>
        )}
      {cards.length > 0 && (() => {
        const sel = cards.find((c) => c.id === (selectedId ?? cards[0]?.id)) ?? cards[0]!;
        const d = sel.data;
        const matched = ctx.allCatalogue.filter((o) => isCatalogueLive(o) && catalogueMatchesCard(o, d));
        const linkedSaved = ctx.offers.filter((o) => (o.data.cardIds ?? []).includes(sel.id) && o.data.status === "active");
        const history = ctx.savings.filter((x) => x.data.cardId === sel.id)
          .sort((a, b) => String(b.data.date).localeCompare(String(a.data.date))).slice(0, 5);
        const isFav = ctx.prefs.favouriteCardIds.includes(sel.id);
        return (
          <section aria-label={ctx.t("selectedCard")} className="ref-panel spotlight p-5" onPointerMove={spotlightMove}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="flex flex-wrap items-center gap-2 font-bold text-[var(--text)]">
                {d.nickname ? <>{d.nickname} <span className="font-medium text-[var(--dim)]">· {d.bank} {d.name}</span></> : <>{d.bank} {d.name}</>}
                <span className={`${chipCls} bg-[var(--text)] text-[var(--bg)]`}>{ctx.t("selectedCard")}</span>
              </h2>
              <div className="flex items-center gap-2">
                <button type="button" aria-pressed={isFav}
                  aria-label={`${ctx.t("favouriteCard")}: ${d.bank} ${d.name}`}
                  className={`flex min-h-11 items-center gap-1.5 rounded-full border px-4 text-sm font-semibold transition ${isFav ? "border-[var(--text)] text-[var(--text)]" : "border-[var(--border)] text-[var(--dim)]"}`}
                  onClick={() => ctx.patchPrefs({
                    favouriteCardIds: toggleFavourite(ctx.prefs.favouriteCardIds, sel.id),
                  })}>
                  <Star size={16} fill={isFav ? "currentColor" : "none"} /> {ctx.t("favouriteCard")}
                </button>
                <button type="button" className={`${btnGhost} min-h-11`} onClick={() => setDetail(sel)}>
                  {ctx.t("viewDetails")} <ArrowRight size={16} />
                </button>
              </div>
            </div>
            {cards.length > 1 && (
              <div className="mt-3 flex justify-center gap-1.5" role="tablist" aria-label={ctx.t("selectedCard")}>
                {cards.map((c) => (
                  <button key={c.id} type="button" role="tab"
                    aria-selected={sel.id === c.id}
                    aria-label={`${c.data.bank} ${c.data.name}`}
                    className="carousel-dot flex h-11 min-w-11 items-center justify-center rounded-full"
                    onClick={() => {
                      setSelectedId(c.id);
                      carouselRef.current
                        ?.querySelector(`[data-card-id="${c.id}"]`)
                        ?.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth", inline: "center", block: "nearest" });
                    }}>
                    <span aria-hidden className={`carousel-dot-mark block h-2 rounded-full ${sel.id === c.id ? "w-7 bg-[var(--text)]" : "w-2 bg-[var(--dim)]"}`} />
                  </button>
                ))}
              </div>
            )}
            <div className="mt-4 grid gap-4 md:grid-cols-3">
              <div>
                <p className={labelCls}>Benefits</p>
                <ul className="space-y-1 text-sm text-[var(--dim)]">
                  {Number(d.baseRewardPercent) > 0
                    ? <li>{d.baseRewardPercent}% everyday rewards (entered by you)</li>
                    : <li>No everyday reward rate entered</li>}
                  <li>{cardPoints(d).toLocaleString("en-IN")} reward points
                    {Number(d.rewardRate) > 0 ? ` ≈ ${money(pointsValue(cardPoints(d), Number(d.rewardRate)), ctx.cur)}` : ""}</li>
                  <li>Annual fee: {Number(d.annualFee) > 0 ? money(d.annualFee, ctx.cur) : ctx.t("notVerified")}</li>
                  {Number(d.creditLimit) > 0 && (
                    <li>Credit limit: {money(d.creditUsed ?? 0, ctx.cur, ctx.hideBal)} / {money(d.creditLimit, ctx.cur, ctx.hideBal)} used</li>
                  )}
                  {d.upiLinked === true && <li>UPI-linked (marked by you)</li>}
                </ul>
              </div>
              <div>
                <p className={labelCls}>{ctx.t("offersForThisCard")} ({matched.length + linkedSaved.length})</p>
                {matched.length + linkedSaved.length === 0
                  ? <p className="text-sm text-[var(--dim)]">No live offers match this card right now.</p>
                  : (
                    <ul className="space-y-1 text-sm text-[var(--dim)]">
                      {matched.slice(0, 3).map((o) => (
                        <li key={o.id} className="flex items-center gap-2 py-0.5">
                          <BrandBadge name={o.merchant} kind="merchant" brands={ctx.brands} showName={false} />
                          <span>{o.merchant} — {o.title}</span>
                        </li>
                      ))}
                      {linkedSaved.slice(0, 2).map((o) => (
                        <li key={o.id} className="flex items-center gap-2 py-0.5">
                          <BrandBadge name={String(o.data.merchant)} kind="merchant" brands={ctx.brands} showName={false} />
                          <span>{o.data.merchant} — {o.data.title} (saved)</span>
                        </li>
                      ))}
                    </ul>
                  )}
              </div>
              <div>
                <p className={labelCls}>{ctx.t("paymentHistory")}</p>
                {history.length === 0
                  ? <p className="text-sm text-[var(--dim)]">{ctx.t("noPaymentHistory")}</p>
                  : (
                    <ul className="space-y-1 text-sm text-[var(--dim)]">
                      {history.map((h) => (
                        <li key={h.id} className="flex justify-between gap-2">
                          <span className="truncate">{h.data.merchant || h.data.category} · {fmtDate(h.data.date)}</span>
                          <span className="shrink-0 font-semibold text-[var(--good)]">+{money(Number(h.data.amount ?? 0), ctx.cur, ctx.hideBal)}</span>
                        </li>
                      ))}
                    </ul>
                  )}
              </div>
            </div>
          </section>
        );
      })()}
      <p className="text-center text-xs text-[var(--dim)]">{ctx.t("illustrativeNote")}</p>
      {live && (
        <Sheet title={`${live.data.bank} ${live.data.name}`} onClose={() => setDetail(null)} wide>
          <CardDetail rec={live} ctx={ctx} onClose={() => setDetail(null)} />
        </Sheet>
      )}
      {showCompare && compare.length === 2 && (
        <Sheet title="Compare cards" onClose={() => setShowCompare(false)} wide>
          <div className="mb-4 grid grid-cols-2 gap-3">
            {compare.map((id) => {
              const c = ctx.cards.find((x) => x.id === id);
              return c ? <CardTile key={id} rec={c} ctx={ctx} size="md" /> : null;
            })}
          </div>
          <div className="overflow-x-auto">
            <table className="table-pro w-full">
              <thead><tr><th className="p-2 text-left text-[var(--dim)]"> </th>
                {compare.map((id) => { const c = ctx.cards.find((x) => x.id === id); return <th key={id} className="p-2 text-left text-[var(--text)]">{c?.data.nickname ? `${c.data.nickname} · ` : ""}{c?.data.bank} {c?.data.name}</th>; })}
              </tr></thead>
              <tbody>
                {([
                  ["Type", (d: D) => d.type], ["Network", (d: D) => d.network],
                  ["Annual fee", (d: D) => Number(d.annualFee) > 0 ? money(d.annualFee, ctx.cur) : "Not verified"],
                  ["Everyday rewards", (d: D) => d.baseRewardPercent ? `${d.baseRewardPercent}%` : "—"],
                  ["Reward points", (d: D) => cardPoints(d).toLocaleString("en-IN")],
                  ["Credit limit", (d: D) => d.creditLimit ? money(d.creditLimit, ctx.cur) : "—"],
                  ["Verified offers matching", (d: D) => String(ctx.allCatalogue.filter((o) => isCatalogueLive(o) && catalogueMatchesCard(o, d)).length)],
                  ["Saved offers linked", (_d: D, id: string) => String(ctx.offers.filter((o) => (o.data.cardIds ?? []).includes(id) && o.data.status === "active").length)],
                  ["Saved so far", (_d: D, id: string) => money(ctx.savings.filter((s) => s.data.cardId === id).reduce((a, s) => a + Number(s.data.amount ?? 0), 0), ctx.cur)],
                ] as [string, (d: D, id: string) => string][]).map(([label, fn]) => (
                  <tr key={label} className="border-t border-[var(--border)]">
                    <td className="p-2 font-semibold text-[var(--dim)]">{label}</td>
                    {compare.map((id) => { const c = ctx.cards.find((x) => x.id === id); return <td key={id} className="p-2 text-[var(--text)]">{c ? fn(c.data, id) : "—"}</td>; })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-xs text-[var(--dim)]">{ctx.t("illustrativeNote")}</p>
        </Sheet>
      )}
    </div>
  );
}

function CardDetail({ rec, ctx, onClose }: { rec: Rec; ctx: AppCtx; onClose: () => void }) {
  const d = rec.data;
  const linked = ctx.offers.filter((o) => (o.data.cardIds ?? []).includes(rec.id));
  const matched = ctx.allCatalogue.filter((o) => isCatalogueLive(o) && catalogueMatchesCard(o, d));
  const [photo, setPhoto] = useState<string | null>(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const accountKey = photoAccountKey(ctx);
  useEffect(() => {
    let alive = true;
    loadCardPhoto(accountKey, rec.id).then((v) => { if (alive) setPhoto(v); }).catch(() => undefined);
    return () => { alive = false; };
  }, [accountKey, rec.id]);
  const exportInput = {
    design: designForUserCard(d), bank: String(d.bank ?? ""), name: String(d.name ?? ""),
    network: String(d.network ?? "Visa"), type: String(d.type ?? "Credit"),
    last4: String(d.last4 ?? ""), expiry: String(d.expiry ?? ""),
    nickname: String(d.nickname ?? ""), hideDetails: !!ctx.settings.hideCardDetails,
  };
  const actions = (
    <div className="flex flex-wrap gap-2">
      <button type="button" className={btnGhost} onClick={() => { ctx.openForm("card", rec); onClose(); }}><Pencil size={16} /> Edit</button>
      <button type="button" className={btnGhost} onClick={() => { ctx.save("card", rec.id, { ...d, archived: !d.archived }); ctx.toast(d.archived ? "Card unarchived" : "Card archived"); onClose(); }}>
        {d.archived ? "Unarchive" : "Archive"}
      </button>
      <button type="button" className={btnGhost} onClick={() => { ctx.remove(rec); onClose(); }}><Trash2 size={16} /> Delete</button>
    </div>
  );
  return (
    <div className="space-y-5">
      {actions}
      {d.nickname && (
        <p className="text-center text-base font-bold text-[var(--text)]">
          {d.nickname} <span className="font-medium text-[var(--dim)]">· {d.bank} {d.name}</span>
        </p>
      )}
      <div className="flex flex-col items-center gap-2">
        <CardTile rec={rec} ctx={ctx} size="lg" flippable onOffers={onClose} />
        <p className="text-center text-xs text-[var(--dim)]">{ctx.t("illustrativeNote")}</p>
      </div>
      <div className={`${cardCls} space-y-3 p-4`}>
        <p className="font-bold text-[var(--text)]">{ctx.t("uploadCardPhoto")}</p>
        <p className="text-sm text-[var(--dim)]">
          Optional and private: the photo is downscaled and the number area is blurred on this
          device before storing, kept only in this browser for your account — never synced,
          exported or shared. Upload the front only, never the CVV side.
        </p>
        <div className="flex flex-wrap gap-2">
          <label className={`${btnGhost} cursor-pointer`}>
            <ImagePlus size={16} /> {photo ? "Replace photo" : ctx.t("uploadCardPhoto")}
            <input type="file" accept="image/*" className="sr-only" aria-label={ctx.t("uploadCardPhoto")}
              disabled={photoBusy}
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (!file) return;
                setPhotoBusy(true);
                try {
                  setPhoto(await saveCardPhoto(accountKey, rec.id, file));
                  ctx.toast("Card photo saved privately on this device");
                } catch { ctx.toast("Could not process that photo"); }
                setPhotoBusy(false);
              }} />
          </label>
          {photo && (
            <button type="button" className={btnGhost} onClick={async () => {
              await deleteCardPhoto(accountKey, rec.id);
              setPhoto(null);
              ctx.toast("Card photo removed");
            }}><Trash2 size={16} /> {ctx.t("removePhoto")}</button>
          )}
          <button type="button" className={btnGhost} onClick={async () => {
            try { const { downloadCardPng } = await import("./lib/cardExport"); await downloadCardPng(exportInput); ctx.toast("Card image downloaded (digits masked)"); }
            catch { ctx.toast("PNG export failed"); }
          }}><Download size={16} /> {ctx.t("exportPng")}</button>
          <button type="button" className={btnGhost} onClick={async () => {
            try {
              const { shareCardPng } = await import("./lib/cardExport");
              const how = await shareCardPng(exportInput);
              ctx.toast(how === "shared" ? "Card image shared (digits masked)" : "Card image downloaded (digits masked)");
            } catch { /* user cancelled share */ }
          }}><Share2 size={16} /> {ctx.t("shareImage")}</button>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3 text-sm">
        <div className={`${cardCls} p-4`}><p className="text-[var(--dim)]">Reward points</p><p className="text-xl font-extrabold text-[var(--text)]">{cardPoints(d).toLocaleString("en-IN")}</p>{Number(d.rewardRate) > 0 && <p className="text-sm text-[var(--dim)]">≈ {money(pointsValue(cardPoints(d), Number(d.rewardRate)), ctx.cur)} at your ₹{d.rewardRate}/point</p>}</div>
        <div className={`${cardCls} p-4`}><p className="text-[var(--dim)]">Annual fee</p><p className="text-xl font-extrabold text-[var(--text)]">{Number(d.annualFee) > 0 ? money(d.annualFee, ctx.cur) : ctx.t("notVerified")}</p>{!(Number(d.annualFee) > 0) && <p className="text-sm text-[var(--dim)]">Not stated — add it when editing if your bank charges one.</p>}</div>
        {d.type === "Credit" && (
          <>
            <div className={`${cardCls} p-4`}><p className="text-[var(--dim)]">Billing date</p><p className="font-bold text-[var(--text)]">{d.billingDay ? `Day ${d.billingDay} of month` : "Not entered"}</p>
              <p className="mt-1 text-[var(--dim)]">Payment due</p><p className="font-bold text-[var(--text)]">{d.dueDayEntered && d.dueDay ? `Day ${d.dueDay} of month` : "Not entered"}</p></div>
            <div className={`${cardCls} p-4`}>
              <p className="text-[var(--dim)]">Credit limit used</p>
              <p className="font-bold text-[var(--text)]">{money(d.creditUsed ?? 0, ctx.cur, ctx.hideBal)} / {money(d.creditLimit ?? 0, ctx.cur, ctx.hideBal)}</p>
              <div className="mt-2"><Progress value={d.creditUsed ?? 0} max={d.creditLimit ?? 1} color={d.creditLimit && d.creditUsed / d.creditLimit > 0.7 ? "var(--bad)" : "var(--accent)"} /></div>
            </div>
          </>
        )}
      </div>
      {d.feeWaiverTarget > 0 && (
        <div className={`${cardCls} p-4`}>
          <p className="font-bold text-[var(--text)]">Annual fee waiver progress</p>
          <p className="text-sm text-[var(--dim)]">
            {d.feeWaiverSpent >= d.feeWaiverTarget
              ? "Target reached — the annual fee should be waived."
              : `Spend ${money(d.feeWaiverTarget - d.feeWaiverSpent, ctx.cur)} more to waive the ${money(d.annualFee, ctx.cur)} fee.`}
          </p>
          <div className="mt-2"><Progress value={d.feeWaiverSpent} max={d.feeWaiverTarget} color="var(--good)" /></div>
        </div>
      )}
      <div className={`${cardCls} p-4`}>
          <p className="mb-1 flex flex-wrap items-center gap-2 font-bold text-[var(--text)]">
            Card benefits
            <span className={`${chipCls} bg-amber-500/15 text-[var(--warn)]`}>{ctx.t("notVerified")}</span>
          </p>
          <p className="mb-2 text-sm text-[var(--dim)]">
            {d.starter ? "Sample / popular card — benefits are not verified yet. " : ""}
            Anything you entered yourself (everyday rewards %, points, fee) is shown as entered and
            is not checked against your bank. Verified offers for this card are listed below.
          </p>
          {Number(d.baseRewardPercent) > 0 && <p className="text-sm text-[var(--text)]">Everyday rewards: {d.baseRewardPercent}% <span className="text-[var(--dim)]">(entered by you)</span></p>}
          {(d.benefits ?? []).length === 0 && !(Number(d.baseRewardPercent) > 0) && (
            <p className="text-sm text-[var(--dim)]">No benefits entered for this card.</p>
          )}
          {(d.benefits as D[]).map((b, i) => (
            <div key={i} className="py-2">
              <div className="flex justify-between text-sm"><span className="text-[var(--text)]">{b.label}</span>
                <span className="font-semibold text-[var(--dim)]">{b.total - b.used} of {b.total} left</span></div>
              <div className="mt-1"><Progress value={b.total - b.used} max={b.total} color="var(--accent2)" /></div>
            </div>
          ))}
      </div>
      <div className="flex items-center justify-between gap-3">
        <p className="font-bold text-[var(--text)]">
          {ctx.t("verified")} offers for this card
          <span className={`${chipCls} ml-2 bg-[var(--good)]/10 text-[var(--good)] ring-1 ring-inset ring-[var(--good)]/30`}><BadgeCheck size={14} /> {ctx.t("verified")}</span>
        </p>
        <span className="flex items-center gap-2 text-sm text-[var(--dim)]">
          {d.inactive ? ctx.t("inactive") : ctx.t("active")}
          <Toggle label={`${d.inactive ? "Activate" : "Deactivate"} this card`} checked={!d.inactive}
            onChange={(v) => { ctx.save("card", rec.id, { ...d, inactive: !v }); ctx.toast(v ? "Card activated" : "Card deactivated — excluded from finder & matching"); }} />
        </span>
      </div>
      {(["card", "bank", "network"] as const).map((scope) => {
        const scoped = matched.filter((o) => o.scope === scope);
        if (scoped.length === 0) return null;
        const heading = scope === "card" ? `Offers for this card (${scoped.length})`
          : scope === "bank" ? `Bank-wide offers (${scoped.length})` : `Network-wide offers (${scoped.length})`;
        return (
          <div key={scope}>
            <p className="mb-2 font-bold text-[var(--text)]">{heading}</p>
            <div className="space-y-3">{scoped.map((o, i) => <CatalogueCard key={o.id} offer={o} ctx={ctx} index={i} />)}</div>
          </div>
        );
      })}
      {matched.length === 0 && (
        <p className="text-sm text-[var(--dim)]">No live catalogue offers match this card/bank/network right now. The catalogue was verified on {fmtDate(latestCatalogueVerifiedOn(ctx.allCatalogue))} — suggest an offer from the Offers tab if you spot one.</p>
      )}
      <div>
        <p className="mb-2 font-bold text-[var(--text)]">Your saved offers linked to this card ({linked.length})</p>
        <div className="space-y-3">
          {linked.length === 0 && <p className="text-sm text-[var(--dim)]">None yet — save a verified offer above, or add your own.</p>}
          {linked.map((o, i) => <OfferCard key={o.id} rec={o} ctx={ctx} index={i} />)}
        </div>
      </div>
      {actions}
    </div>
  );
}

/* ------------------------------------------------------------------ offers */
function OffersScreen({ ctx }: { ctx: AppCtx }) {
  const [tab, setTab] = useState<"discover" | "mine">("discover");
  const [query, setQuery] = useState("");
  const [fIssuer, setFIssuer] = useState("all");
  const [fCategory, setFCategory] = useState("all");
  const [matchesOnly, setMatchesOnly] = useState(false);
  const [fSourceType, setFSourceType] = useState("all");
  const [fMerchant, setFMerchant] = useState("all");
  const [fNetwork, setFNetwork] = useState("all");
  const [fChannel, setFChannel] = useState("all");
  const [fVerification, setFVerification] = useState("all");
  const [fExpiry, setFExpiry] = useState("all");
  const [fCardType, setFCardType] = useState("all");
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [discoverSort, setDiscoverSort] = useState("match");
  const [showExpired, setShowExpired] = useState(false);
  // Unlimited catalogue: render incrementally for performance, no hard cap.
  const [visibleCount, setVisibleCount] = useState(24);
  useEffect(() => { setVisibleCount(24); },
    [query, fIssuer, fCategory, fMerchant, fNetwork, fSourceType, fChannel, fVerification, fExpiry, fCardType, verifiedOnly, discoverSort, matchesOnly, showExpired]);
  const [fCard, setFCard] = useState("all");
  const [fStatus, setFStatus] = useState("active");
  const [fSource, setFSource] = useState("all");
  const [expiringOnly, setExpiringOnly] = useState(false);
  const [sort, setSort] = useState("expiry");
  const [view, setView] = useState<"list" | "calendar">("list");
  const [selectMode, setSelectMode] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  // Sidebar presets (Saved / Bank / Shopping offers) land here pre-filtered.
  useEffect(() => {
    const preset = ctx.offersPreset;
    if (!preset.nonce) return;
    setTab(preset.tab);
    setFSourceType(preset.sourceType ?? "all");
    setFCategory(preset.category ?? "all");
    // Preset landings (Bank/Shopping/Merchant/Saved) start from a clean
    // filter set so heading, filters and results always agree.
    setQuery(""); setFIssuer("all"); setFMerchant("all"); setFNetwork("all");
    setFChannel("all"); setFVerification("all"); setFExpiry("all"); setFCardType("all");
    setVerifiedOnly(false); setMatchesOnly(false); setShowExpired(false); setDiscoverSort("match");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ctx.offersPreset.nonce]);

  const issuers = issuerFilterOptions(ctx.allCatalogue.map((o) => o.issuer));
  const merchants = merchantFilterOptions(ctx.allCatalogue);
  const networks = networkFilterOptions(ctx.allCatalogue.flatMap((o) => o.matchNetworks));
  // Issuer is matched canonically here (HSBC = HSBC India = HSBC Bank;
  // multi-bank "A / B" offers match each bank), so the engine gets "all".
  const discover = useMemo(() => filterCatalogueOffers(ctx.allCatalogue, {
    query, issuer: "all", category: fCategory, merchant: fMerchant,
    network: fNetwork, sourceType: fSourceType, channel: fChannel,
    verification: fVerification, expiry: fExpiry, matchesOnly, showExpired,
    cardType: fCardType, verifiedOnly,
  }, ctx.cards.filter(cardIsActive))
    .filter((o) => issuerMatchesFilter(o.issuer, fIssuer))
    .sort((a, b) => {
    if (discoverSort === "value") return Number(b.maxBenefit ?? b.discountValue) - Number(a.maxBenefit ?? a.discountValue);
    if (discoverSort === "verified") return b.lastVerified.localeCompare(a.lastVerified);
    if (discoverSort === "expiry") return (a.validTill ?? "9999-12-31").localeCompare(b.validTill ?? "9999-12-31");
    const am = ctx.cards.some((c) => cardIsActive(c) && catalogueMatchesCard(a, c.data)) ? 0 : 1;
    const bm = ctx.cards.some((c) => cardIsActive(c) && catalogueMatchesCard(b, c.data)) ? 0 : 1;
    if (am !== bm) return am - bm;
    return (a.validTill ?? "9999-12-31").localeCompare(b.validTill ?? "9999-12-31");
  }), [query, fIssuer, fCategory, fMerchant, fNetwork, fSourceType, fChannel, fVerification, fExpiry, fCardType, verifiedOnly, discoverSort, matchesOnly, showExpired, ctx.cards, ctx.allCatalogue]);

  const mine = useMemo(() => {
    const list = ctx.offers.filter((o) => {
      const d = o.data;
      if (query && !`${d.merchant} ${d.title} ${d.code} ${(d.tags ?? []).join(" ")}`.toLowerCase().includes(query.toLowerCase())) return false;
      if (fCard !== "all" && !(d.cardIds ?? []).includes(fCard)) return false;
      if (fCategory !== "all" && d.category !== fCategory) return false;
      if (fSource !== "all" && d.source !== fSource) return false;
      if (fStatus !== "all") {
        const st = d.status === "used" ? "used" : (d.expiry && daysLeft(d.expiry) < 0) || d.status === "expired" ? "expired" : "active";
        if (st !== fStatus) return false;
      }
      if (expiringOnly && !(d.expiry && daysLeft(d.expiry) >= 0 && daysLeft(d.expiry) <= 7)) return false;
      return true;
    });
    return [...list].sort((a, b) => {
      if (!!a.data.favorite !== !!b.data.favorite) return a.data.favorite ? -1 : 1;
      if (sort === "value") return Number(b.data.maxBenefit || b.data.discountValue) - Number(a.data.maxBenefit || a.data.discountValue);
      if (sort === "newest") return String(b.data.startDate ?? "").localeCompare(String(a.data.startDate ?? ""));
      return daysLeft(a.data.expiry || null) - daysLeft(b.data.expiry || null);
    });
  }, [ctx.offers, query, fCard, fCategory, fStatus, fSource, expiringOnly, sort]);

  const bulk = (action: "favorite" | "used" | "delete") => {
    for (const id of selected) {
      const rec = ctx.offers.find((o) => o.id === id);
      if (!rec) continue;
      if (action === "delete") ctx.remove(rec);
      else ctx.save("offer", id, { ...rec.data, ...(action === "favorite" ? { favorite: true } : { status: "used" }) });
    }
    ctx.toast(`${plural(selected.length, "offer", "offers")} updated`);
    setSelected([]); setSelectMode(false);
  };

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="page-title">{tab === "mine" ? ctx.t("savedOffers")
            : fSourceType === "bank" ? ctx.t("bankOffers")
            : fSourceType === "merchant" ? ctx.t("merchantOffers")
            : fCategory === "Shopping" ? ctx.t("shoppingOffers")
            : ctx.t("offers")}</h1>
        <span className="flex flex-wrap gap-2">
          <button type="button" className={`${btnGhost} ai-entry-offers min-h-11`} aria-label={ctx.t("aiAssistantOpen")}
            onClick={() => ctx.goView("offerAssistant")}><Sparkles size={16} /> {ctx.t("aiAddOffer")}</button>
          <button type="button" className={`${btnPrimary} min-h-11`} onClick={() => ctx.openForm("offer")}><Plus size={16} /> Add my own</button>
        </span>
      </header>

      <div className="flex rounded-full bg-[var(--surface2)] p-1" role="tablist" aria-label="Offer sections">
        {([["discover", ctx.catalogueLoading ? `${ctx.t("verifiedOffers")} (…)` : `${ctx.t("verifiedOffers")} (${ctx.allCatalogue.filter((o) => isCatalogueLive(o)).length} live)`], ["mine", `${ctx.t("myOffers")} (${ctx.offers.length})`]] as const).map(([key, label]) => (
          <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => setTab(key)}
            className={`flex-1 rounded-full py-2.5 text-sm font-semibold transition ${tab === key ? "bg-[var(--surface)] text-[var(--text)] shadow" : "text-[var(--dim)]"}`}>
            {label}
          </button>
        ))}
      </div>

      {tab === "discover" && (
        <p className="rounded-2xl bg-[var(--surface2)] px-4 py-3 text-sm text-[var(--text)]">
          <BadgeCheck size={16} className="mr-1 inline text-[var(--good)]" />
          {ctx.catalogueLoading
            ? "Loading verified offers…"
            : ctx.catalogueSource === "supabase"
              ? ctx.t("offersBannerSupabase")
              : ctx.t("offersBannerVerified").replace("{date}", fmtDate(latestCatalogueVerifiedOn(ctx.allCatalogue)))}{" "}
          {ctx.t("offersBannerCurated")}{" "}
          {showExpired ? ctx.t("expiredShownNote") : ctx.t("expiredHiddenNote")}
        </p>
      )}

      {tab === "discover" && !query.trim() && discover.length > 0 && (
        <div className="no-scrollbar -mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1" aria-label="Featured brand offers">
          {discover.slice(0, 6).map((o) => (
            <BrandOfferCard key={`feat-${o.id}`} className="w-[280px] shrink-0 snap-start"
              merchant={o.merchant} headline={o.title}
              discountLabel={offerValue(o as unknown as D)}
              bank={o.issuer}
              expiryLabel={o.validTill ? `Till ${fmtDate(o.validTill)}` : "No end date stated"}
              verificationLabel={o.verified ? ctx.t("verified") : ctx.t("notVerified")}
              verified={o.verified} brands={ctx.brands} />
          ))}
        </div>
      )}

      <div className="relative">
        <Search size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--dim)]" />
        <input aria-label="Search offers" className={`${inputCls} pl-10`} placeholder="Search merchant, code, bank…" value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>

      {tab === "discover" ? (
        <>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by category">
            {["all", ...CATEGORIES.filter((c) => ctx.allCatalogue.some((o) => o.category === c))].map((c) => (
              <button key={c} type="button" aria-pressed={fCategory === c} onClick={() => setFCategory(c)}
                className={`${chipCls} m-chip min-h-11 border px-4 ${fCategory === c ? "border-[var(--border-strong)] bg-[var(--accent)]/10 text-[var(--accent)]" : "border-[var(--border)] text-[var(--dim)]"}`}>
                {c === "all" ? "All categories" : c}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <label className="block"><span className={labelCls}>Bank / network</span>
              <select aria-label="Filter by bank" className={inputCls} value={fIssuer} onChange={(e) => setFIssuer(e.target.value)}>
                <option value="all">All banks</option>
                {issuers.map((i) => <option key={i} value={i}>{i}</option>)}
              </select></label>
            <label className="block"><span className={labelCls}>Category</span>
              <select aria-label="Filter by category" className={inputCls} value={fCategory} onChange={(e) => setFCategory(e.target.value)}>
                <option value="all">All categories</option>
                {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select></label>
            <label className="block"><span className={labelCls}>Source</span>
              <select aria-label="Filter by source" className={inputCls} value={fSourceType} onChange={(e) => setFSourceType(e.target.value)}>
                <option value="all">All sources</option><option value="bank">Bank</option>
                <option value="network">Network (RuPay/Visa…)</option><option value="merchant">Merchant</option>
                <option value="platform">Platform</option><option value="upi">UPI / wallet</option>
              </select></label>
            <label className="block"><span className={labelCls}>Sort</span>
              <select aria-label="Sort verified offers" className={inputCls} value={discoverSort} onChange={(e) => setDiscoverSort(e.target.value)}>
                <option value="match">Matching my cards</option><option value="value">Highest benefit</option>
                <option value="verified">Recently verified</option><option value="expiry">Expiring soonest</option>
              </select></label>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
            <label className="block"><span className={labelCls}>Merchant</span>
              <select aria-label="Filter by merchant" className={inputCls} value={fMerchant} onChange={(e) => setFMerchant(e.target.value)}>
                <option value="all">All merchants</option>
                {merchants.map((m) => <option key={m} value={m}>{m}</option>)}
              </select></label>
            <label className="block"><span className={labelCls}>Network</span>
              <select aria-label="Filter by network" className={inputCls} value={fNetwork} onChange={(e) => setFNetwork(e.target.value)}>
                <option value="all">All networks</option>
                {networks.map((n) => <option key={n} value={n}>{n}</option>)}
              </select></label>
            <label className="block"><span className={labelCls}>Channel</span>
              <select aria-label="Filter by channel" className={inputCls} value={fChannel} onChange={(e) => setFChannel(e.target.value)}>
                <option value="all">Online + offline</option><option value="online">Online</option><option value="offline">Offline</option>
              </select></label>
            <label className="block"><span className={labelCls}>Verification</span>
              <select aria-label="Filter by verification status" className={inputCls} value={fVerification} onChange={(e) => setFVerification(e.target.value)}>
                <option value="all">Any status</option><option value="verified">Verified</option>
                <option value="unverified">Unverified</option><option value="under-review">Under review</option>
                <option value="source-changed">Source changed</option><option value="expired">Expired</option>
              </select></label>
            <label className="block"><span className={labelCls}>Expiry</span>
              <select aria-label="Filter by expiry" className={inputCls} value={fExpiry} onChange={(e) => setFExpiry(e.target.value)}>
                <option value="all">Any expiry</option><option value="7">Within 7 days</option>
                <option value="30">Within 30 days</option><option value="none">No end date stated</option>
              </select></label>
          </div>
          <div className="flex flex-wrap items-end gap-4">
            <label className="block min-w-[160px]"><span className={labelCls}>Card type</span>
              <select aria-label="Filter by card type" className={inputCls} value={fCardType} onChange={(e) => setFCardType(e.target.value)}>
                <option value="all">Credit + debit</option>
                <option value="Credit">{ctx.t("creditCardsOnly")}</option>
                <option value="Debit">{ctx.t("debitCardsOnly")}</option>
              </select></label>
            <label className="flex min-h-11 items-center gap-2 text-sm font-medium text-[var(--text)]">
              <input type="checkbox" className="h-5 w-5 accent-[var(--accent)]" checked={verifiedOnly} onChange={(e) => setVerifiedOnly(e.target.checked)} />
              {ctx.t("verifiedOnly")}
            </label>
            <label className="flex min-h-11 items-center gap-2 text-sm font-medium text-[var(--text)]">
              <input type="checkbox" className="h-5 w-5 accent-[var(--accent)]" checked={matchesOnly} onChange={(e) => setMatchesOnly(e.target.checked)} />
              Only offers matching my cards
            </label>
            <label className="flex min-h-11 items-center gap-2 text-sm font-medium text-[var(--text)]">
              <input type="checkbox" className="h-5 w-5 shrink-0 accent-[var(--accent)]" checked={showExpired} onChange={(e) => setShowExpired(e.target.checked)} />
              {ctx.t("showExpired")}
            </label>
            <button type="button" className={btnGhost} onClick={() => { setQuery(""); setFIssuer("all"); setFCategory("all"); setFMerchant("all"); setFNetwork("all"); setFSourceType("all"); setFChannel("all"); setFVerification("all"); setFExpiry("all"); setFCardType("all"); setVerifiedOnly(false); setMatchesOnly(false); setShowExpired(false); setDiscoverSort("match"); }}>{ctx.t("clearFilters")}</button>
            <button type="button" className={btnGhost} onClick={ctx.openSuggest}><Plus size={16} /> {ctx.t("suggestOffer")}</button>
          </div>
          {ctx.catalogueLoading
            ? <div className="grid gap-3 lg:grid-cols-2" aria-label="Loading verified offers">
                {[1, 2, 3, 4].map((i) => <div key={i} className="skeleton h-36 rounded-[var(--radius)]" />)}
              </div>
            : discover.length === 0
            ? <Empty icon={<Ticket size={24} />} title="No verified offers match" sub={matchesOnly && ctx.cards.length === 0
                ? "Add your card first so offers can match its bank/network."
                : "Try clearing a filter — or check back after the catalogue is re-verified."}
                action={ctx.cards.length === 0
                  ? <button type="button" className={btnPrimary} onClick={() => ctx.openForm("card")}><Plus size={16} /> Add my card</button>
                  : undefined} />
            : <>
                <p className="text-sm text-[var(--dim)]" aria-live="polite">
                  Showing {Math.min(visibleCount, discover.length)} of {discover.length} offers
                </p>
                <div className="grid gap-3 lg:grid-cols-2">
                  {discover.slice(0, visibleCount).map((o, i) => <CatalogueCard key={o.id} offer={o} ctx={ctx} index={i} />)}
                </div>
                {visibleCount < discover.length && (
                  <button type="button" className={`${btnGhost} mx-auto flex min-h-11`}
                    onClick={() => setVisibleCount((n) => n + 24)}>
                    Show more offers ({discover.length - visibleCount} remaining)
                  </button>
                )}
              </>}
        </>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className={btnGhost} aria-pressed={view === "calendar"} onClick={() => setView(view === "list" ? "calendar" : "list")}>
              <CalendarDays size={16} /> {view === "list" ? "Calendar" : "List"}
            </button>
            <button type="button" className={btnGhost} aria-pressed={selectMode} onClick={() => { setSelectMode(!selectMode); setSelected([]); }}>Select</button>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
            {([
              ["Card", fCard, setFCard, [["all", "All cards"], ...ctx.cards.map((c) => [c.id, `${c.data.bank} ${c.data.name}`] as [string, string])]],
              ["Category", fCategory, setFCategory, [["all", "All categories"], ...CATEGORIES.map((c) => [c, c] as [string, string])]],
              ["Status", fStatus, setFStatus, [["active", "Active"], ["all", "Any status"], ["used", "Used"], ["expired", "Expired"]]],
              ["Source", fSource, setFSource, [["all", "Any source"], ["Verified catalogue", "Verified catalogue"], ["Manual", "Added by me"]]],
              ["Sort", sort, setSort, [["expiry", "Expiry"], ["value", "Value"], ["newest", "Newest"]]],
            ] as [string, string, (v: string) => void, [string, string][]][]).map(([label, value, set, opts]) => (
              <label key={label} className="block">
                <span className={labelCls}>{label}</span>
                <select aria-label={`Filter by ${label.toLowerCase()}`} className={inputCls} value={value} onChange={(e) => set(e.target.value)}>
                  {opts.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </select>
              </label>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <label className="flex items-center gap-2 text-sm font-medium text-[var(--text)]">
              <input type="checkbox" className="h-5 w-5 accent-[var(--accent)]" checked={expiringOnly} onChange={(e) => setExpiringOnly(e.target.checked)} />
              Expiring in 7 days only
            </label>
            <button type="button" className={btnGhost} onClick={() => {
              setQuery(""); setFCard("all"); setFCategory("all"); setFStatus("active");
              setFSource("all"); setExpiringOnly(false); setSort("expiry");
            }}>{ctx.t("clearFilters")}</button>
          </div>
          {selectMode && selected.length > 0 && (
            <div className="anim-pop flex flex-wrap items-center gap-2 rounded-2xl border border-[var(--border-strong)]/50 bg-[var(--surface)] px-4 py-3 text-[var(--text)]">
              <span className="font-semibold">{selected.length} selected</span>
              <button type="button" className="rounded-full border border-[var(--border-strong)]/50 px-3 py-1.5 text-sm font-semibold text-[var(--accent)]" onClick={() => bulk("favorite")}>Pin</button>
              <button type="button" className="rounded-full border border-[var(--border-strong)]/50 px-3 py-1.5 text-sm font-semibold text-[var(--accent)]" onClick={() => bulk("used")}>Mark used</button>
              <button type="button" className="rounded-full border border-[var(--border-strong)]/50 px-3 py-1.5 text-sm font-semibold text-[var(--accent)]" onClick={() => bulk("delete")}>Delete</button>
            </div>
          )}
          {view === "calendar" ? <OffersCalendar offers={mine} ctx={ctx} /> : (
            mine.length === 0
              ? <Empty icon={<Ticket size={24} />} title="No saved offers here" sub="Save a verified offer from the Discover tab, or add one you spotted on your bank's site."
                  action={<button type="button" className={btnPrimary} onClick={() => setTab("discover")}>Browse verified offers</button>} />
              : (
                <div className="grid gap-3 lg:grid-cols-2">
                  {mine.map((o, i) => (
                    <SwipeRow key={o.id}
                      onSwipeRight={() => ctx.save("offer", o.id, { ...o.data, favorite: !o.data.favorite })}
                      onSwipeLeft={() => ctx.remove(o)}>
                      <OfferCard rec={o} ctx={ctx} index={i} selectable={selectMode} selected={selected.includes(o.id)}
                        onSelect={() => setSelected(selected.includes(o.id) ? selected.filter((x) => x !== o.id) : [...selected, o.id])} />
                    </SwipeRow>
                  ))}
                </div>
              )
          )}
        </>
      )}
    </div>
  );
}

function OffersCalendar({ offers, ctx }: { offers: Rec[]; ctx: AppCtx }) {
  const [monthOffset, setMonthOffset] = useState(0);
  const [day, setDay] = useState<string | null>(null);
  const base = new Date(); base.setDate(1); base.setMonth(base.getMonth() + monthOffset);
  const year = base.getFullYear(), month = base.getMonth();
  const firstDow = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const byDay = new Map<string, Rec[]>();
  for (const o of offers) {
    if (!o.data.expiry) continue;
    const key = String(o.data.expiry);
    byDay.set(key, [...(byDay.get(key) ?? []), o]);
  }
  const cells: (string | null)[] = [
    ...Array.from({ length: firstDow }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => `${year}-${String(month + 1).padStart(2, "0")}-${String(i + 1).padStart(2, "0")}`),
  ];
  return (
    <div className={`${cardCls} p-4`}>
      <div className="mb-3 flex items-center justify-between">
        <button type="button" aria-label="Previous month" className={btnGhost} onClick={() => setMonthOffset(monthOffset - 1)}><ChevronLeft size={16} /></button>
        <h2 className="font-bold text-[var(--text)]">{base.toLocaleDateString("en-IN", { month: "long", year: "numeric" })}</h2>
        <button type="button" aria-label="Next month" className={btnGhost} onClick={() => setMonthOffset(monthOffset + 1)}><ChevronRight size={16} /></button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-xs font-semibold text-[var(--dim)]">
        {["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].map((d) => <span key={d} className="py-1">{d}</span>)}
        {cells.map((iso, i) => iso === null ? <span key={i} /> : (
          <button key={iso} type="button" aria-label={`${fmtDate(iso)}${byDay.has(iso) ? `, ${byDay.get(iso)!.length} offer(s) expire` : ""}`}
            onClick={() => setDay(iso)}
            className={`relative rounded-xl py-2.5 font-medium ${iso === todayISO() ? "bg-[var(--accent)] text-[var(--on-accent)]" : day === iso ? "bg-[var(--surface2)] text-[var(--text)]" : "text-[var(--text)]"}`}>
            {Number(iso.slice(8))}
            {byDay.has(iso) && <span className="absolute bottom-1 left-1/2 h-1.5 w-1.5 -translate-x-1/2 rounded-full bg-[var(--bad)]" />}
          </button>
        ))}
      </div>
      <div className="mt-4 space-y-3">
        {day && (byDay.get(day) ?? []).length === 0 && <p className="text-sm text-[var(--dim)]">Nothing expires on {fmtDate(day)}.</p>}
        {day && (byDay.get(day) ?? []).map((o, i) => <OfferCard key={o.id} rec={o} ctx={ctx} index={i} />)}
        {!day && <p className="text-sm text-[var(--dim)]">Dots mark offer expiry dates. Tap a day to see them.</p>}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ wallet */
function WalletScreen({ ctx }: { ctx: AppCtx }) {
  const tab = ctx.walletView;
  const setTab = ctx.setWalletView;
  const [wishBrand, setWishBrand] = useState("");
  const [couponStatus, setCouponStatus] = useState<"all" | "active" | "used" | "expired">("all");
  const isDone = (w: Rec) => w.data.status === "used" || w.data.status === "expired" || (!!w.data.expiry && daysLeft(w.data.expiry) < 0);
  const couponState = (w: Rec) => w.data.status === "used" ? "used"
    : w.data.status === "expired" || (!!w.data.expiry && daysLeft(w.data.expiry) < 0) ? "expired" : "active";
  const list = ctx.wallet.filter((w) => {
    if (tab === "history") return isDone(w);
    if (tab === "coupon" || tab === "voucher") return w.data.kind2 === tab && (couponStatus === "all" || couponState(w) === couponStatus);
    return w.data.kind2 === tab && !isDone(w);
  });
  const gm = giftMetrics(ctx.wallet);
  const totalBalance = ctx.wallet.filter((w) => !isDone(w)).reduce((s, w) => s + Number(w.data.balance ?? 0), 0);
  return (
    <div className="space-y-4">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="page-title">{ctx.t("wallet")}</h1>
          <p className="text-sm text-[var(--dim)]"><CountUp value={totalBalance} format={(n) => money(n, ctx.cur, ctx.hideBal)} /> waiting to be spent</p>
        </div>
        <button type="button" className={btnPrimary} onClick={() => ctx.openForm("wallet", undefined, tab === "history" ? undefined : tab)}><Plus size={16} /> Add</button>
      </header>
      <SegTabs label="Wallet sections" value={tab} onChange={setTab}
        options={[["gift", ctx.t("giftCards")], ["coupon", ctx.t("coupons")], ["voucher", ctx.t("vouchers")], ["history", ctx.t("usedExpired")]] as const} />
      {tab === "gift" && (
        <section aria-label="Gift card brands" className={`${cardCls} p-4`}>
          <p className="eyebrow text-[var(--dim)]">Your gift-card brands</p>
          <div className="swipe-rail no-scrollbar -mx-1 mt-2.5 flex gap-2 overflow-x-auto px-1 pb-1">
            {[...new Set([
              ...ctx.wallet.filter((w) => w.data.kind2 === "gift").map((w) => String(w.data.brand ?? "")),
              "Amazon Pay", "GyFTR", "Woohoo", "Amazon", "Flipkart", "Myntra", "Swiggy", "BookMyShow",
            ].filter(Boolean))].map((brand) => (
              <button key={brand} type="button" onClick={() => ctx.openForm("wallet")}
                aria-label={`Add a ${brand} gift card`}
                className="shrink-0 rounded-2xl border border-[var(--border)] px-3 py-2.5 transition hover:border-[var(--border-strong)]/60">
                <BrandSticker name={brand} kind="merchant" brands={ctx.brands} size="md" />
              </button>
            ))}
          </div>
          <p className="mt-1.5 text-xs text-[var(--dim)]">Tap a brand to add its gift card — balance, expiry and purchase discount tracked.</p>
        </section>
      )}
      {tab === "gift" && (
        <section aria-label="Gift card summary" className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {([
            ["Purchased", money(gm.purchased, ctx.cur, ctx.hideBal)],
            ["Remaining", money(gm.remaining, ctx.cur, ctx.hideBal)],
            ["Discount received", money(gm.discountReceived, ctx.cur, ctx.hideBal)],
            ["Used", String(gm.usedCount)],
            ["Expiring soon", String(gm.expiringCount)],
            ["Total gift cards", String(gm.totalCount)],
          ] as [string, string][]).map(([label, value]) => (
            <div key={label} className={`${cardCls} p-3.5`}>
              <p className="eyebrow text-[var(--dim)]">{label}</p>
              <p className="font-display mt-1 text-xl font-semibold leading-none text-[var(--text)]">{value}</p>
            </div>
          ))}
        </section>
      )}
      {(tab === "coupon" || tab === "voucher") && (
        <div className="flex flex-wrap gap-2" role="group" aria-label={`Filter ${tab}s by status`}>
          {([["all", "All"], ["active", "Active"], ["used", "Used"], ["expired", "Expired"]] as const).map(([v, label]) => (
            <button key={v} type="button" aria-pressed={couponStatus === v} onClick={() => setCouponStatus(v)}
              className={`${chipCls} min-h-11 border px-4 ${couponStatus === v ? "border-[var(--border-strong)] bg-[var(--accent)]/10 text-[var(--accent)]" : "border-[var(--border)] text-[var(--dim)]"}`}>
              {label} ({ctx.wallet.filter((w) => w.data.kind2 === tab && (v === "all" || couponState(w) === v)).length})
            </button>
          ))}
        </div>
      )}
      {list.length === 0
        ? <Empty icon={tab === "coupon" || tab === "voucher" ? <Ticket size={24} /> : <Gift size={24} />}
            title={tab === "history" ? "Nothing used or expired yet"
              : tab === "coupon" ? "No coupons yet" : tab === "voucher" ? "No vouchers yet" : "No gift cards yet"}
            sub={tab === "history" ? "Finished gift cards, coupons and vouchers will land here, with their history."
              : tab === "coupon" ? "Add a coupon code and we'll remind you before it expires."
              : tab === "voucher" ? "Add a prepaid voucher or e-voucher — its stored value, code and expiry are tracked separately from coupons and gift cards."
              : "Add a gift card — balance, expiry and purchase discount tracked, reminders before money is lost."}
            action={tab !== "history" ? <button type="button" className={btnPrimary} onClick={() => ctx.openForm("wallet", undefined, tab)}><Plus size={16} /> Add</button> : undefined} />
        : (
          <div className="grid gap-3 lg:grid-cols-2">
            {list.map((w, i) => (
              <SwipeRow key={w.id} onSwipeLeft={() => ctx.remove(w)}>
                <WalletCard rec={w} ctx={ctx} index={i} />
              </SwipeRow>
            ))}
          </div>
        )}
      <Reveal><section aria-label="Gift card wishlist" className={`${cardCls} panel-pad`}>
        <h2 className="flex items-center gap-2 font-bold text-[var(--text)]"><Heart size={18} className="text-[var(--bad)]" /> Wishlist — brands to buy gift cards for</h2>
        <div className="mt-2 divide-y divide-[var(--border)]">
          {ctx.wishlist.map((w) => (
            <Row key={w.id} title={w.data.brand} sub={w.data.note} leading={<BrandBadge name={String(w.data.brand)} kind="merchant" brands={ctx.brands} showName={false} />}
              right={<button type="button" aria-label={`Remove ${w.data.brand} from wishlist`} className="p-2 text-[var(--dim)]" onClick={() => ctx.remove(w)}><Trash2 size={16} /></button>} />
          ))}
          {ctx.wishlist.length === 0 && <p className="py-3 text-sm text-[var(--dim)]">No wishlist brands yet.</p>}
        </div>
        <form className="mt-3 flex gap-2" onSubmit={(e) => {
          e.preventDefault();
          if (!wishBrand.trim()) return;
          ctx.save("wishlist", uid("wish"), { brand: wishBrand.trim(), note: "" });
          setWishBrand(""); ctx.toast("Added to wishlist");
        }}>
          <input aria-label="Wishlist brand" className={inputCls} placeholder="Brand name, e.g. Decathlon" value={wishBrand} onChange={(e) => setWishBrand(e.target.value)} />
          <button type="submit" className={btnPrimary}>Add</button>
        </form>
      </section></Reveal>
    </div>
  );
}

/* --------------------------------------------------------------- analytics */

/** My Savings Journey: realised savings only; potential kept separate. */
function SavingsJourneySection({ ctx }: { ctx: AppCtx }) {
  const [period, setPeriod] = useState<"daily" | "weekly" | "monthly" | "annual">("monthly");
  const activeCards = ctx.cards.filter(cardIsActive);
  // Potential = largest single matched offer cap (offers don't stack, so
  // summing every cap inflated this figure — human QA 2026-12-19).
  const potential = ctx.allCatalogue
    .filter((o) => isCatalogueLive(o) && activeCards.some((c) => catalogueMatchesCard(o, c.data)))
    .reduce((max, o) => Math.max(max, Number(o.maxBenefit ?? 0)), 0);
  const journey = useMemo(() => savingsJourney(
    ctx.savings.map((x) => ({ ...x.data })),
    { potential, cardNameOf: (id) => ctx.cardName(id) },
  ), [ctx.savings, potential, ctx]);
  const buckets = journey[period];
  const max = Math.max(1, ...buckets.map((b) => b.saved));
  return (
    <section aria-label={ctx.t("savingsJourney")} className="ref-panel spotlight p-5" onPointerMove={spotlightMove}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 text-lg font-bold text-[var(--text)]">
            <TrendingUp size={20} className="text-[var(--accent)]" /> {ctx.t("savingsJourney")}
          </h3>
          <p className="mt-1 text-sm text-[var(--dim)]">
            {ctx.t("realisedSavings")} from {journey.recordCount} logged saving{journey.recordCount === 1 ? "" : "s"}
            {journey.activeMonths > 0 ? ` across ${journey.activeMonths} active month${journey.activeMonths === 1 ? "" : "s"}` : ""}.
          </p>
        </div>
        <div className="text-right">
          <p className="text-[32px] font-bold leading-none tabular-nums text-[var(--good)]">
            <CountUp value={journey.realisedTotal} format={(n) => money(n, ctx.cur, ctx.hideBal)} />
          </p>
          <p className="mt-1 text-xs text-[var(--dim)]">{ctx.t("realisedSavings")} · all time</p>
        </div>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {([
          ["Today", journey.today], ["This week", journey.thisWeek],
          ["This month", journey.thisMonth], ["This year", journey.thisYear],
        ] as [string, number][]).map(([label, v]) => (
          <div key={label} className="rounded-2xl bg-[var(--surface2)] px-3.5 py-3">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--dim)]">{label}</p>
            <p className="mt-0.5 font-bold tabular-nums text-[var(--text)]">{money(v, ctx.cur, ctx.hideBal)}</p>
          </div>
        ))}
      </div>
      <div className="mt-4 flex flex-wrap gap-2" role="tablist" aria-label={ctx.t("savingsJourney")}>
        {([["daily", "Daily"], ["weekly", "Weekly"], ["monthly", "Monthly"], ["annual", "Annual"]] as const).map(([key, label]) => (
          <button key={key} type="button" role="tab" aria-selected={period === key}
            onClick={() => setPeriod(key)}
            className={`${chipCls} min-h-11 border px-4 ${period === key ? "border-[var(--border-strong)] bg-[var(--accent)]/10 text-[var(--accent)]" : "border-[var(--border)] text-[var(--dim)]"}`}>
            {label}
          </button>
        ))}
      </div>
      {journey.recordCount === 0 ? (
        <Empty icon={<TrendingUp size={24} />} title="Your journey starts with one saving"
          sub="Log an offer use or confirm a payment in the finder — realised savings will grow here. Estimates are never counted."
          action={<button type="button" className={btnPrimary} onClick={() => ctx.goView("finder")}>{ctx.t("findBestDeal")}</button>} />
      ) : (
        <>
          <div className="mt-4 flex h-36 items-end gap-1.5" role="img"
            aria-label={`${period} realised savings, total ${money(buckets.reduce((a, b) => a + b.saved, 0), ctx.cur)}`}>
            {buckets.map((b, i) => (
              <div key={`${b.label}-${i}`} className="flex min-w-0 flex-1 flex-col items-center gap-1.5">
                <span className="text-[10px] font-semibold tabular-nums text-[var(--dim)]">
                  {b.saved > 0 ? money(b.saved, ctx.cur, ctx.hideBal) : ""}
                </span>
                <div className={`journey-bar w-full ${b.saved > 0 ? "" : "journey-bar-empty"}`}
                  style={{ height: 96, transform: `scaleY(${Math.max(0.03, b.saved / max)})`, transitionDelay: `${i * 35}ms` }} />
                <span className="w-full truncate text-center text-[10px] text-[var(--dim)]">{b.label}</span>
              </div>
            ))}
          </div>
          <div className="mt-5 grid gap-4 md:grid-cols-3">
            {([
              ["By card", journey.byCard], ["By merchant", journey.byMerchant], ["By category", journey.byCategory],
            ] as [string, { name: string; saved: number; count: number }[]][]).map(([label, rows]) => (
              <div key={label}>
                <p className={labelCls}>{label}</p>
                {rows.length === 0
                  ? <p className="text-sm text-[var(--dim)]">Nothing recorded yet.</p>
                  : rows.slice(0, 4).map((r) => (
                    <Row key={r.name} title={r.name} sub={`${r.count} saving${r.count === 1 ? "" : "s"}`}
                      leading={<BrandBadge name={r.name} brands={ctx.brands} showName={false} />}
                      right={<span className="font-bold text-[var(--good)]">{money(r.saved, ctx.cur, ctx.hideBal)}</span>} />
                  ))}
              </div>
            ))}
          </div>
          <div className="mt-4 grid gap-4 border-t border-[var(--border)] pt-4 md:grid-cols-2">
            <div>
              <p className={labelCls}>Cashback history · {money(journey.cashbackTotal, ctx.cur, ctx.hideBal)}</p>
              {journey.cashbackHistory.length === 0
                ? <p className="text-sm text-[var(--dim)]">No cashback recorded in your savings history yet.</p>
                : journey.cashbackHistory.slice(0, 4).map((h, i) => (
                  <Row key={i} title={h.merchant || "Cashback"} sub={fmtDate(h.date)} leading={h.merchant ? <BrandBadge name={h.merchant} kind="merchant" brands={ctx.brands} showName={false} /> : undefined}
                    right={<span className="font-bold text-[var(--good)]">+{money(h.amount, ctx.cur, ctx.hideBal)}</span>} />
                ))}
            </div>
            <div>
              <p className={labelCls}>Rewards redeemed</p>
              {journey.rewardsRedeemedCount === 0
                ? <p className="text-sm text-[var(--dim)]">No points redemption recorded yet — when you log one, it will show here.</p>
                : <p className="text-sm text-[var(--text)]">
                    {money(journey.rewardsRedeemedTotal, ctx.cur, ctx.hideBal)} across {journey.rewardsRedeemedCount} redemption{journey.rewardsRedeemedCount === 1 ? "" : "s"}.
                  </p>}
            </div>
          </div>
        </>
      )}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-dashed border-[var(--border-strong)]/45 px-4 py-3">
        <span className="text-sm text-[var(--dim)]">
          {ctx.t("potentialSavings")} — largest single cap among live verified offers matching your cards (offers don't stack).
          Theoretical only; never added to realised savings.
        </span>
        <span className="font-bold tabular-nums text-[var(--accent)]">{money(journey.potential, ctx.cur, ctx.hideBal)}</span>
      </div>
    </section>
  );
}

function Analytics({ ctx }: { ctx: AppCtx }) {
  const [range, setRange] = useState(365);
  const since = Date.now() - range * 86400000;
  const inRange = ctx.savings.filter((s) => new Date(`${s.data.date}T00:00:00`).getTime() >= since);
  const now = new Date();
  const thisMonth = ctx.savings.filter((s) => { const d = new Date(`${s.data.date}T00:00:00`); return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear(); })
    .reduce((a, s) => a + Number(s.data.amount ?? 0), 0);
  const thisYear = ctx.savings.filter((s) => new Date(`${s.data.date}T00:00:00`).getFullYear() === now.getFullYear())
    .reduce((a, s) => a + Number(s.data.amount ?? 0), 0);
  const unused = ctx.wallet
    .filter((w) => (w.data.status === "active" || w.data.status === "partial") && (!w.data.expiry || daysLeft(w.data.expiry) >= 0))
    .reduce((a, w) => a + Number(w.data.balance ?? 0), 0);
  const lostWallet = ctx.wallet
    .filter((w) => w.data.status !== "used" && w.data.expiry && daysLeft(w.data.expiry) < 0)
    .reduce((a, w) => a + Number(w.data.balance ?? 0), 0);
  const group = (key: (s: Rec) => string) => {
    const map = new Map<string, number>();
    for (const s of inRange) { const k = key(s); if (k) map.set(k, (map.get(k) ?? 0) + Number(s.data.amount ?? 0)); }
    return [...map.entries()].map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value);
  };
  const byCard = group((s) => (s.data.cardId ? ctx.cardName(s.data.cardId) : ""));
  const byCategory = group((s) => s.data.category);
  const byMerchant = group((s) => s.data.merchant).slice(0, 6);
  const rewardRows = ctx.cards
    .map((c) => ({ name: `${c.data.bank} ${c.data.name}`, points: cardPoints(c.data),
      value: Number(c.data.rewardRate) > 0 ? pointsValue(cardPoints(c.data), Number(c.data.rewardRate)) : null }))
    .filter((r) => r.points > 0)
    .sort((a, b) => b.points - a.points);
  const totalPoints = rewardRows.reduce((a, r) => a + r.points, 0);
  const history = [...inRange]
    .sort((a, b) => String(b.data.date).localeCompare(String(a.data.date)))
    .slice(0, 8);
  const byMethod = group((s) => s.data.method
    ?? (s.data.walletId ? "Gift card / coupon" : s.data.offerId ? "Card offer" : s.data.cardId ? "Card" : "Other"));
  const monthly = useMemo(() => {
    const map = new Map<string, { label: string; saved: number }>();
    for (let i = 5; i >= 0; i--) {
      const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - i);
      map.set(`${d.getFullYear()}-${d.getMonth()}`, { label: d.toLocaleDateString("en-IN", { month: "short" }), saved: 0 });
    }
    for (const s of inRange) {
      const d = new Date(`${s.data.date}T00:00:00`);
      const entry = map.get(`${d.getFullYear()}-${d.getMonth()}`);
      if (entry) entry.saved += Number(s.data.amount ?? 0);
    }
    return [...map.values()].map((e) => ({ month: e.label, saved: e.saved }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [range, ctx.savings]);

  return (
    <div className="space-y-5">
      <SavingsJourneySection ctx={ctx} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="section-title">Savings tracker</h2>
        <div className="flex rounded-full bg-[var(--surface2)] p-1" role="group" aria-label="Date range">
          {([[30, "30d"], [90, "90d"], [365, "1y"], [36500, "All"]] as const).map(([days, label]) => (
            <button key={label} type="button" aria-pressed={range === days} onClick={() => setRange(days)}
              className={`rounded-full px-3.5 py-1.5 text-sm font-semibold ${range === days ? "bg-[var(--surface)] text-[var(--text)] shadow" : "text-[var(--dim)]"}`}>{label}</button>
          ))}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          ["Saved this month", money(thisMonth, ctx.cur, ctx.hideBal), "var(--good)"],
          ["Saved this year", money(thisYear, ctx.cur, ctx.hideBal), "var(--good)"],
          ["Unused gift balance", money(unused, ctx.cur, ctx.hideBal), "var(--warn)"],
          ["Gift balance lost to expiry", money(lostWallet, ctx.cur, ctx.hideBal), "var(--bad)"],
        ].map(([label, value, color]) => (
          <div key={label} className={`${cardCls} p-4`}>
            <p className="text-xs font-semibold uppercase tracking-wide text-[var(--dim)]">{label}</p>
            <p className="font-display mt-1 text-[30px] font-semibold" style={{ color }}>{value}</p>
          </div>
        ))}
      </div>
      {lostWallet > 0 && <p className="rounded-2xl bg-red-500/10 px-4 py-3 text-sm font-medium text-[var(--bad)]">{money(lostWallet, ctx.cur)} of gift-card/coupon balance expired unused. Expiry reminders are on by default in this app.</p>}
      <div className="grid gap-5 lg:grid-cols-2">
        <section className="ref-panel m-panel p-5" aria-label="Monthly savings trend">
          <h3 className="mb-3 font-bold text-[var(--text)]">Monthly trend</h3>
          <Suspense fallback={<ChartFallback />}><MonthlyLine data={monthly} cur={ctx.cur} /></Suspense>
        </section>
        <section className="ref-panel m-panel p-5" aria-label="Savings by category">
          <h3 className="mb-3 font-bold text-[var(--text)]">By category</h3>
          {byCategory.length === 0 ? <p className="text-sm text-[var(--dim)]">No savings in this range yet.</p> : (
            <div className="flex items-center gap-4">
              <Suspense fallback={<ChartFallback />}><CategoryPie data={byCategory} cur={ctx.cur} colors={CAT_COLORS} /></Suspense>
              <ul className="flex-1 space-y-1.5 text-sm">
                {byCategory.map((c, i) => (
                  <li key={c.name} className="flex items-center gap-2">
                    <span className="h-3 w-3 rounded" style={{ background: CAT_COLORS[i % CAT_COLORS.length] }} />
                    <span className="flex-1 text-[var(--text)]">{c.name}</span>
                    <span className="font-semibold text-[var(--dim)]">{money(c.value, ctx.cur, ctx.hideBal)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
        <section className="ref-panel m-panel p-5" aria-label="Savings by card">
          <h3 className="mb-2 font-bold text-[var(--text)]">By card</h3>
          {byCard.length === 0 && <p className="text-sm text-[var(--dim)]">Nothing yet.</p>}
          {byCard.map((c) => (
            <div key={c.name} className="py-2">
              <Row title={c.name} leading={<BankLogo name={c.name} brands={ctx.brands} size="sm" />} right={<span className="font-bold text-[var(--good)]">{money(c.value, ctx.cur, ctx.hideBal)}</span>} />
              <div className="h-1.5 overflow-hidden rounded-full bg-[var(--surface2)]" aria-hidden>
                <div className="m-progress h-full rounded-full" style={{
                  width: `${byCard[0] && byCard[0].value > 0 ? Math.round((c.value / byCard[0].value) * 100) : 0}%`,
                  background: "var(--text)",
                }} />
              </div>
            </div>
          ))}
        </section>
        <section className="ref-panel m-panel p-5" aria-label="Savings by merchant">
          <h3 className="mb-3 font-bold text-[var(--text)]">By merchant</h3>
          {byMerchant.length === 0
            ? <p className="text-sm text-[var(--dim)]">No savings in this range yet.</p>
            : (<>
                <div className="mb-3 flex flex-wrap gap-2">
                  {byMerchant.map((m) => (
                    <span key={m.name} className="inline-flex items-center gap-2">
                      <BrandBadge name={m.name} kind="merchant" brands={ctx.brands} />
                      <span className="text-sm font-semibold text-[var(--good)]">{money(m.value, ctx.cur, ctx.hideBal)}</span>
                    </span>
                  ))}
                </div>
                <Suspense fallback={<ChartFallback />}><MerchantBar data={byMerchant} cur={ctx.cur} /></Suspense>
              </>)}
        </section>
        <section className="ref-panel m-panel p-5" aria-label="Savings by payment method">
          <h3 className="mb-2 font-bold text-[var(--text)]">By payment method</h3>
          {byMethod.length === 0 && <p className="text-sm text-[var(--dim)]">Nothing yet.</p>}
          {byMethod.map((c) => <Row key={c.name} title={c.name} right={<span className="font-bold text-[var(--good)]">{money(c.value, ctx.cur, ctx.hideBal)}</span>} />)}
        </section>
        <section className="ref-panel m-panel p-5" aria-label="Rewards overview">
          <h3 className="mb-1 font-bold text-[var(--text)]">Rewards overview</h3>
          <p className="text-2xl font-bold tabular-nums text-[var(--text)]">
            <CountUp value={totalPoints} format={(n) => `${Math.round(n).toLocaleString("en-IN")} pts`} />
          </p>
          {rewardRows.length === 0
            ? <p className="mt-1 text-sm text-[var(--dim)]">Add reward points on a card to track their value here — rates are never assumed.</p>
            : rewardRows.map((r) => (
              <Row key={r.name} title={r.name} leading={<BankLogo name={r.name} brands={ctx.brands} size="sm" />}
                sub={r.value !== null ? `≈ ${money(r.value, ctx.cur, ctx.hideBal)} at your rate` : "Set a conversion rate to value these"}
                right={<span className="font-bold text-[var(--accent)]">{r.points.toLocaleString("en-IN")} pts</span>} />
            ))}
        </section>
        <section id="transactions" className="ref-panel m-panel scroll-mt-28 p-5" aria-label="Transactions">
          <h3 className="mb-2 font-bold text-[var(--text)]">Transactions · savings & cashback history</h3>
          {history.length === 0
            ? <p className="text-sm text-[var(--dim)]">No savings logged in this range yet.</p>
            : history.map((h) => (
              <Row key={h.id}
                leading={h.data.merchant ? <BrandBadge name={String(h.data.merchant)} kind="merchant" brands={ctx.brands} showName={false} /> : undefined}
                title={`${h.data.merchant || h.data.category || "Saving"}${h.data.cardId ? ` · ${ctx.cardName(h.data.cardId)}` : ""}`}
                sub={`${fmtDate(h.data.date)}${h.data.note ? ` · ${h.data.note}` : ""}`}
                right={<span className="font-bold text-[var(--good)]">+{money(Number(h.data.amount ?? 0), ctx.cur, ctx.hideBal)}</span>} />
            ))}
        </section>
      </div>
    </div>
  );
}

/* ---------------------------------------------------- reminders / search */
function Notifications({ ctx, onClose }: { ctx: AppCtx; onClose: () => void }) {
  const readIds: string[] = ctx.settings.readReminderIds ?? [];
  const markRead = (ids: string[]) =>
    ctx.patchSettings({ readReminderIds: [...new Set([...readIds, ...ids])].slice(-200) });
  return (
    <Sheet title="Reminders" onClose={onClose}>
      <p className="mb-3 text-sm text-[var(--dim)]">
        Generated from your real wallet — expiring offers (including personal AI offers), gift cards, card expiry, bill due dates and community moderation updates.
        They appear when you open the app; enable browser notifications in Profile for alerts while it's open in the background.
      </p>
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
              <span className="flex-1">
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
  }), [ctx.cards, ctx.offers, ctx.wallet, ctx.allCatalogue]);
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
    <div className="anim-backdrop fixed inset-0 z-[65] flex items-start justify-center bg-black/60 px-3 pt-[8dvh] backdrop-blur-[3px]"
      role="dialog" aria-modal="true" aria-label={ctx.t("searchEverything")}
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="palette-panel w-full max-w-xl overflow-hidden rounded-2xl bg-[var(--bg)]">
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
              className="palette-item flex min-h-11 w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left"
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
    <div className="fixed inset-0 z-[60] flex flex-col bg-white text-neutral-900" role="dialog" aria-modal="true" aria-label="Show at checkout"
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
            if (remaining > 0) {
              ctx.save("saving", uid("saving"), {
                amount: remaining, merchant: d.brand, category: d.category, cardId: "", offerId: "",
                walletId: item.id, date: todayISO(), note: d.kind2 === "gift" ? "Gift card spent" : d.kind2 === "voucher" ? "Voucher used" : "Coupon used",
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
function CardDesignPreview({ ctx }: { ctx: AppCtx }) {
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
                <figure key={card.id} className="m-0">
                  <CardVisual design={design} bank={card.bank} name={card.name}
                    network={card.networks[0] ?? "Visa"} type={card.type}
                    last4="1234" expiry="12/28" size="md" style={{ width: "100%" }} />
                  <figcaption className="mt-2 space-y-0.5 text-[13px] text-[var(--dim)]">
                    <strong className="block text-sm text-[var(--text)]">{card.bank} {card.name}</strong>
                    <span className="block">{card.type} · {card.networks.join(" / ")} · {card.tier}{card.placeholder ? " · placeholder" : ""}</span>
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
function download(name: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement("a");
  a.href = url; a.download = name; a.click();
  URL.revokeObjectURL(url);
}

/* ------------------------------------------------------------------- help */
function HelpScreen({ ctx }: { ctx: AppCtx }) {
  const faqs: [string, string][] = [
    ["How do verified offers work?", "Offers in Discover were checked on official bank, network or merchant pages, with the source link and last-verified date on each card. It is a curated catalogue, not a live bank feed — always re-check the official page before paying."],
    ["What card details do you store?", "Only the last 4 digits, bank, card name, network and expiry you enter. Never a full card number, CVV or card PIN — the app never asks for them."],
    ["How does Best Card Finder rank options?", "It compares your active cards, verified offers, gift cards and coupons, applying stated caps and minimum spends. Guaranteed and estimated savings (\"up to\" discounts, reward-point values) are labelled separately."],
    ["Are gift card PINs synced?", "PIN stays on this device only — never synced. Gift codes sync only as AES-GCM ciphertext when the vault is available, otherwise they stay on this device. Codes are masked by default and auto-hide 15 seconds after you reveal them."],
    ["What does Not Verified mean?", "Benefits, fees or offers you entered yourself, or sample/popular cards, have not been checked against your bank. They are labelled Not Verified so you never mistake them for confirmed benefits."],
    ["An offer looks wrong or expired. What can I do?", "Use \"Report wrong/expired\" on the offer, or suggest a new offer from the Offers tab. Reports land in the admin review queue."],
  ];
  return (
    <div className="space-y-5">
      <header>
        <h1 className="page-title">{ctx.t("help")}</h1>
        <p className="mt-1 text-sm text-[var(--dim)]">{ctx.t("tagline")}</p>
      </header>
      <section className={`${cardCls} panel-pad`} aria-label="Help and FAQ">
        <h2 className="mb-2 font-bold text-[var(--text)]">Help & FAQ</h2>
        <div className="divide-y divide-[var(--border)]">
          {faqs.map(([q, a]) => (
            <details key={q} className="group py-3">
              <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 font-medium text-[var(--text)]">
                {q}
                <ChevronRight size={18} className="shrink-0 text-[var(--dim)] transition-transform group-open:rotate-90" />
              </summary>
              <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">{a}</p>
            </details>
          ))}
        </div>
      </section>
      <section className={`${cardCls} panel-pad`} aria-label="Support">
        <h2 className="mb-2 font-bold text-[var(--text)]">Support</h2>
        <div className="divide-y divide-[var(--border)]">
          <Row title={ctx.t("suggestOffer")} sub="Spotted an offer we don't list? Send it for verification"
            onClick={ctx.openSuggest} right={<ChevronRight size={18} className="text-[var(--dim)]" />} />
          <Row title="Browse verified offers" sub="Check the official page linked on each offer"
            onClick={() => ctx.goView("allOffers")} right={<ChevronRight size={18} className="text-[var(--dim)]" />} />
          <Row title={ctx.t("settingsProfile")} sub="Theme, language, privacy, your data and account"
            onClick={() => ctx.goView("profile")} right={<ChevronRight size={18} className="text-[var(--dim)]" />} />
        </div>
        <p className="mt-3 text-xs leading-relaxed text-[var(--dim)]">
          My Card Offers never asks for your full card number, CVV, card PIN or bank login.
          If anyone asks for those claiming to be us, do not share them.
        </p>
      </section>
    </div>
  );
}

function ProfileScreen({ ctx, allRecords, onImport, onClearAll, onLockNow }: {
  ctx: AppCtx; allRecords: Rec[];
  onImport: (records: { id: string; kind: string; data: D }[], settings: D | null) => void;
  onClearAll: () => void; onLockNow: () => void;
}) {
  const s = ctx.settings;
  const [panel, setPanel] = useState<string | null>(null);
  const [newProfile, setNewProfile] = useState("");
  const [showDesignPreview, setShowDesignPreview] = useState(
    () => typeof window !== "undefined" && window.location.hash === "#card-design-preview");
  useEffect(() => {
    const onHash = () => {
      if (window.location.hash === "#card-design-preview") setShowDesignPreview(true);
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);
  const [pin, setPin] = useState("");
  const [feedback, setFeedback] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const reminders: D = s.reminders ?? {};
  const setReminders = (patch: D) => ctx.patchSettings({ reminders: { ...reminders, ...patch } });

  const exportJSON = () => {
    download("my-card-offers-backup.json", JSON.stringify({
      app: "my-card-offers", version: 2, exportedAt: new Date().toISOString(),
      records: allRecords.filter((r) => !r.deletedAt).map((r) => ({ id: r.id, kind: r.kind, data: r.data })),
      settings: s,
    }, null, 2), "application/json");
    ctx.toast("Backup downloaded — it contains gift-card codes, keep it private");
  };
  const exportCSV = () => {
    const rows = [["kind", "name", "detail", "bank", "category", "expiry", "status", "source", "sourceUrl"]];
    for (const r of allRecords.filter((x) => !x.deletedAt)) {
      rows.push([r.kind, r.data.merchant ?? r.data.brand ?? r.data.name ?? r.id, r.data.title ?? "", r.data.bank ?? "",
        r.data.category ?? "", r.data.expiry ?? "", r.data.status ?? "", r.data.source ?? "", r.data.sourceUrl ?? ""]);
    }
    // Neutralise spreadsheet formula injection: a cell starting with
    // =, +, -, @ (or tab/CR) is prefixed with an apostrophe (QA 2026-12-19).
    const csvCell = (c: unknown) => {
      const s = String(c);
      return `"${(/^[=+\-@\t\r]/.test(s) ? `'${s}` : s).replaceAll('"', '""')}"`;
    };
    download("my-card-offers.csv", rows.map((r) => r.map(csvCell).join(",")).join("\n"), "text/csv");
  };
  const issuers = [...new Set(ctx.allCatalogue.map((o) => o.issuer))];

  return (
    <div className="space-y-5">
      <header className="flex items-center gap-4">
        <Avatar name={s.user?.name || "U"} size={60} />
        <div className="flex-1">
          <h1 className="page-title">{s.user?.name || "Your wallet"}</h1>
          <p className="text-sm text-[var(--dim)]">{ctx.cloud ? "Synced to your private Supabase account · no bank login" : "Stored only on this device · no bank login"}</p>
        </div>
        {s.sampleData && <span className={`${chipCls} demo-pill`}>Demo data</span>}
      </header>

      {/* My Card AI menu entry (discoverability fix) */}
      <section className={`${cardCls} panel-pad`} aria-label={ctx.t("offerAssistant")}>
        <button type="button" onClick={() => ctx.goView("offerAssistant")} aria-label={ctx.t("aiAssistantOpen")}
          className="ai-entry-profile flex min-h-11 w-full items-center gap-4 text-left">
          <span className="ref-medallion shrink-0" style={{ width: 48, height: 48 }}><Sparkles size={24} /></span>
          <span className="min-w-0 flex-1">
            <span className="block font-bold text-[var(--text)]">{ctx.t("offerAssistant")} · {ctx.t("aiAddOffer")}</span>
            <span className="mt-0.5 block text-sm text-[var(--dim)]">{ctx.t("aiAssistantSub")}</span>
          </span>
          <ChevronRight size={20} className="shrink-0 text-[var(--accent)]" aria-hidden />
        </button>
      </section>

      {/* Explore menu: every section reachable on mobile too (audit fix) */}
      <section className={`${cardCls} panel-pad`} aria-label={ctx.t("exploreSections")}>
        <h2 className="font-bold text-[var(--text)]">{ctx.t("exploreSections")}</h2>
        <div className="profile-explore-menu mt-2 divide-y divide-[var(--border)]">
          {([
            ["gift", ctx.t("giftCards"), <Gift key="i" size={18} />],
            ["coupons", ctx.t("coupons"), <Ticket key="i" size={18} />],
            ["vouchers", ctx.t("vouchers"), <Ticket key="i" size={18} />],
            ["walletHistory", ctx.t("usedExpired"), <Receipt key="i" size={18} />],
            ["savedOffers", ctx.t("savedOffers"), <Heart key="i" size={18} />],
            ["finder", ctx.t("bestCardFinder"), <Search key="i" size={18} />],
            ["emi", ctx.t("emiCalculator"), <Calculator key="i" size={18} />],
            ["points", ctx.t("rewardPoints"), <Coins key="i" size={18} />],
            ["insights", ctx.t("cardInsights"), <Gauge key="i" size={18} />],
            ["analytics", ctx.t("savingsAnalytics"), <TrendingUp key="i" size={18} />],
            ["notifications", ctx.t("notifications"), <Bell key="i" size={18} />],
            ["help", ctx.t("helpSupport"), <HelpCircle key="i" size={18} />],
          ] as [NavTarget, string, ReactNode][]).map(([target, label, icon]) => (
            <button key={target} type="button" onClick={() => ctx.goView(target)}
              className="flex min-h-11 w-full items-center gap-3 py-2.5 text-left font-medium text-[var(--text)]">
              <span className="text-[var(--accent)]">{icon}</span>
              <span className="flex-1">{label}</span>
              <ChevronRight size={18} className="text-[var(--dim)]" aria-hidden />
            </button>
          ))}
          {(ctx.cloud?.role === "admin" || !!s.adminHash) && (
            <button type="button" onClick={() => ctx.goView("admin")}
              className="flex min-h-11 w-full items-center gap-3 py-2.5 text-left font-medium text-[var(--text)]">
              <span className="text-[var(--accent)]"><ShieldCheck size={18} /></span>
              <span className="flex-1">{ctx.t("admin")}</span>
              <ChevronRight size={18} className="text-[var(--dim)]" aria-hidden />
            </button>
          )}
        </div>
      </section>

      <Analytics ctx={ctx} />

      <section id="family-profiles" className={`${cardCls} panel-pad scroll-mt-28`} aria-label="Family profiles">
        <h2 className="font-bold text-[var(--text)]">{ctx.t("familyProfiles")}</h2>
        <div className="mt-3 flex flex-wrap gap-2">
          {ctx.profiles.map((p) => (
            <button key={p.id} type="button" aria-pressed={s.activeProfileId === p.id}
              onClick={() => { ctx.patchSettings({ activeProfileId: p.id }); ctx.toast(`Switched to ${p.data.name}`); }}
              className={`flex items-center gap-2 rounded-full border px-3 py-2 font-semibold ${s.activeProfileId === p.id ? "border-[var(--accent)] bg-[var(--accent)]/10 text-[var(--accent)]" : "border-[var(--border)] text-[var(--dim)]"}`}>
              <span className="flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold text-white" style={{ background: p.data.color }}>{String(p.data.name)[0]}</span>
              {p.data.name}
            </button>
          ))}
          {ctx.profiles.length === 0 && <p className="text-sm text-[var(--dim)]">No profiles yet — add one below.</p>}
        </div>
        <form className="mt-3 flex gap-2" onSubmit={(e) => {
          e.preventDefault();
          if (!newProfile.trim()) return;
          ctx.save("profile", uid("profile"), { name: newProfile.trim(), color: hashColor(newProfile) });
          setNewProfile(""); ctx.toast("Profile added");
        }}>
          <input aria-label="New profile name" className={inputCls} placeholder="Add family member…" value={newProfile} onChange={(e) => setNewProfile(e.target.value)} />
          <button type="submit" className={btnGhost}>Add</button>
        </form>
        <Row title="Shared wallet" sub="Profiles see items marked shared"
          right={<Toggle label="Shared wallet" checked={!!s.sharedWallet} onChange={(v) => ctx.patchSettings({ sharedWallet: v })} />} />
      </section>

      <section className={`${cardCls} panel-pad`} aria-label="Settings">
        <h2 className="font-bold text-[var(--text)]">Settings</h2>
        <div className="mt-3 grid gap-4 sm:grid-cols-3">
          <Field label="Theme">
            <select aria-label="Theme" className={inputCls} value={s.theme ?? "system"} onChange={(e) => ctx.patchSettings({ theme: e.target.value })}>
              <option value="system">System</option><option value="light">Light</option><option value="dark">Dark</option>
            </select>
          </Field>
          <Field label="Language">
            <select aria-label="Language" className={inputCls} value={s.language ?? "en"} onChange={(e) => ctx.patchSettings({ language: e.target.value })}>
              <option value="en">English</option><option value="hi">हिन्दी (Hindi)</option>
            </select>
          </Field>
          <Field label="Currency">
            <select aria-label="Currency" className={inputCls} value={s.currency ?? "INR"} onChange={(e) => ctx.patchSettings({ currency: e.target.value })}>
              <option value="INR">₹ INR</option><option value="USD">$ USD</option><option value="EUR">€ EUR</option><option value="GBP">£ GBP</option>
            </select>
          </Field>
        </div>
        <form className="mt-4 flex items-end gap-2" onSubmit={(e) => {
          e.preventDefault();
          const fd = new FormData(e.currentTarget);
          ctx.patchSettings({ user: { ...(s.user ?? {}), name: String(fd.get("name") ?? "") } });
          ctx.toast("Name saved");
        }}>
          <Field label="Your name"><input name="name" aria-label="Name" className={inputCls} defaultValue={s.user?.name ?? ""} /></Field>
          <button type="submit" className={btnPrimary}>Save</button>
        </form>
      </section>


      <section className={`${cardCls} panel-pad`} aria-label={ctx.t("personalisation")}>
        <h2 className="flex items-center gap-2 font-bold text-[var(--text)]">
          <SlidersHorizontal size={18} className="text-[var(--accent)]" /> {ctx.t("personalisation")}
        </h2>
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          <Field label={ctx.t("goldIntensity")}>
            <select aria-label={ctx.t("goldIntensity")} className={inputCls} value={ctx.prefs.goldIntensity}
              onChange={(e) => ctx.patchPrefs({ goldIntensity: e.target.value === "subtle" ? "subtle" : "standard" })}>
              <option value="standard">{ctx.t("goldStandard")}</option>
              <option value="subtle">{ctx.t("goldSubtle")}</option>
            </select>
          </Field>
          <Field label={ctx.t("defaultCategory")}>
            <select aria-label={ctx.t("defaultCategory")} className={inputCls} value={ctx.prefs.defaultCategory}
              onChange={(e) => ctx.patchPrefs({ defaultCategory: e.target.value })}>
              <option value="">Any</option>
              {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </Field>
        </div>
        <div className="divide-y divide-[var(--border)]">
          <Row title={ctx.t("soundEffects")} sub="Generated blips on copy, palette and quick-add. Off by default."
            right={<Toggle label={ctx.t("soundEffects")} checked={ctx.prefs.soundEnabled}
              onChange={(v) => { ctx.patchPrefs({ soundEnabled: v }); if (v) setTimeout(() => keyActionFeedback("open"), 50); }} />} />
          <Row title={ctx.t("hapticsLabel")} sub="Tiny vibration on key actions, where supported. Off by default."
            right={<Toggle label={ctx.t("hapticsLabel")} checked={ctx.prefs.hapticsEnabled}
              onChange={(v) => ctx.patchPrefs({ hapticsEnabled: v })} />} />
          <Row title={ctx.t("commandCentre")} sub="Show, hide and reorder dashboard widgets from the dashboard Customise button."
            right={<button type="button" className={btnGhost} onClick={() => ctx.go("home")}>{ctx.t("dashboard")}</button>} />
          <Row title={ctx.t("notifications")} sub="Expiry and bill reminders are managed in the Reminders section below."
            right={<span className={`${chipCls} bg-[var(--surface2)] text-[var(--dim)]`}>
              {reminders.browserPush ? "Browser on" : "In-app only"}
            </span>} />
        </div>
        <p className={`${labelCls} mt-4`}>{ctx.t("favouriteMerchants")}</p>
        {ctx.prefs.favouriteMerchants.length === 0
          ? <p className="text-sm text-[var(--dim)]">None yet — star a merchant in the finder and it will appear here and in search suggestions.</p>
          : (
            <div className="flex flex-wrap gap-2">
              {ctx.prefs.favouriteMerchants.map((m) => (
                <span key={m} className={`${chipCls} min-h-11 border border-[var(--border-strong)]/45 px-3.5 text-[var(--text)]`}>
                  <Star size={14} fill="currentColor" className="text-[var(--warn)]" /> {m}
                  <button type="button" aria-label={`Remove ${m} from favourite merchants`}
                    className="ml-1 flex min-h-11 min-w-11 items-center justify-center text-[var(--dim)]"
                    onClick={() => ctx.patchPrefs({
                      favouriteMerchants: ctx.prefs.favouriteMerchants.filter((x) => x !== m),
                    })}><X size={14} /></button>
                </span>
              ))}
            </div>
          )}
        {ctx.prefs.favouriteCardIds.length > 0 && (
          <p className="mt-3 text-sm text-[var(--dim)]">
            {ctx.t("favouriteCard")}: {ctx.prefs.favouriteCardIds
              .map((id) => ctx.cardName(id)).join(", ")}
          </p>
        )}
      </section>

      <section className={`${cardCls} panel-pad`} aria-label="Privacy">
        <h2 className="flex items-center gap-2 font-bold text-[var(--text)]"><ShieldCheck size={18} className="text-[var(--accent)]" /> Privacy</h2>
        <div className="divide-y divide-[var(--border)]">
          <Row title="Hide balances" sub="Show •••• instead of amounts"
            right={<Toggle label="Hide balances" checked={!!s.hideBalances} onChange={(v) => ctx.patchSettings({ hideBalances: v })} />} />
          <Row title="Hide codes by default" sub="Tap the eye to reveal a gift card code"
            right={<Toggle label="Hide codes" checked={!!s.hideCodes} onChange={(v) => ctx.patchSettings({ hideCodes: v })} />} />
          <Row title={ctx.t("hideCardDetails")} sub="Mask even the last 4 digits on card designs"
            right={<Toggle label={ctx.t("hideCardDetails")} checked={!!s.hideCardDetails}
              onChange={(v) => ctx.patchSettings({ hideCardDetails: v })} />} />
          <Row title={ctx.t("introAnimation")} sub="Cinematic logo intro, once per session"
            right={<Toggle label={ctx.t("introAnimation")} checked={s.introEnabled !== false}
              onChange={(v) => ctx.patchSettings({ introEnabled: v })} />} />
          <Row title={ctx.t("cardDesignPreview")} sub="See every catalog card design for review"
            right={<button type="button" className={btnGhost} onClick={() => setShowDesignPreview(true)}>
              <Layers size={16} /> {ctx.t("cardDesignPreview")}
            </button>} />
          <Row title={ctx.t("landingPage")} sub="Revisit the public landing page"
            right={<button type="button" className={btnGhost} onClick={() => ctx.openLanding()}>
              <Sparkles size={16} /> {ctx.t("landingPage")}
            </button>} />
          <Row title="App lock (PIN)" sub={s.appLock?.enabled ? `On · auto-lock after ${s.appLock.autoLockMins} min` : "Off — local PIN, stored as a salted hash"}
            right={<Toggle label="App lock" checked={!!s.appLock?.enabled} onChange={(v) => {
              if (v && !s.appLock?.pinHash) { ctx.toast("Set a 4-digit PIN below first"); return; }
              ctx.patchSettings({ appLock: { ...s.appLock, enabled: v } });
            }} />} />
        </div>
        <form className="mt-3 flex flex-wrap items-end gap-2" onSubmit={async (e) => {
          e.preventDefault();
          if (!/^\d{4}$/.test(pin)) { ctx.toast("PIN must be 4 digits"); return; }
          const pinHash = await hashPin(pin);
          ctx.patchSettings({ appLock: { enabled: true, pinHash, autoLockMins: s.appLock?.autoLockMins ?? 5 } });
          setPin(""); ctx.toast("App lock PIN set");
        }}>
          <Field label="Set / change PIN"><input aria-label="App lock PIN" inputMode="numeric" maxLength={4} className={inputCls} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} placeholder="4 digits" /></Field>
          <Field label="Auto-lock (minutes)">
            <select aria-label="Auto-lock minutes" className={inputCls} value={s.appLock?.autoLockMins ?? 5}
              onChange={(e) => ctx.patchSettings({ appLock: { ...s.appLock, autoLockMins: Number(e.target.value) } })}>
              {[1, 5, 15, 30].map((m) => <option key={m} value={m}>{m} min</option>)}
            </select>
          </Field>
          <button type="submit" className={btnGhost}><Lock size={16} /> Set PIN</button>
          {s.appLock?.enabled && <button type="button" className={btnGhost} onClick={onLockNow}>Lock now</button>}
        </form>
        <p className="mt-2 text-xs text-[var(--dim)]">The PIN only locks this app on this device. It is not your bank/card PIN — never enter that anywhere here.</p>
      </section>

      <section className={`${cardCls} panel-pad`} aria-label="Reminders">
        <h2 className="flex items-center gap-2 font-bold text-[var(--text)]"><Bell size={18} className="text-[var(--accent)]" /> Reminders</h2>
        <p className="mt-1 text-sm text-[var(--dim)]">
          Reminders are generated on-device from your wallet and shown in the app. There is no email/SMS service —
          browser notifications (below) can alert you while the app is open or installed.
        </p>
        <div className="divide-y divide-[var(--border)]">
          <Row title="Browser notifications" sub={"Notification" in window ? `Permission: ${Notification.permission}` : "Not supported in this browser"}
            right={<Toggle label="Browser notifications" checked={!!reminders.browserPush} onChange={async (v) => {
              if (v && "Notification" in window) {
                const perm = await Notification.requestPermission().catch(() => "denied" as NotificationPermission);
                if (perm !== "granted") { ctx.toast("Notification permission was not granted"); return; }
              }
              setReminders({ browserPush: v });
            }} />} />
        </div>
        <div className="mt-3 grid gap-4 sm:grid-cols-3">
          <Field label="Remind before expiry">
            <select aria-label="Remind before expiry" className={inputCls} value={reminders.daysBefore ?? 3} onChange={(e) => setReminders({ daysBefore: Number(e.target.value) })}>
              {[1, 3, 7, 15].map((d) => <option key={d} value={d}>{d} day{d > 1 ? "s" : ""} before</option>)}
            </select>
          </Field>
          <Field label="Quiet hours start">
            <input aria-label="Quiet hours start" type="time" className={inputCls} value={reminders.quietStart ?? "22:00"} onChange={(e) => setReminders({ quietStart: e.target.value })} />
          </Field>
          <Field label="Quiet hours end">
            <input aria-label="Quiet hours end" type="time" className={inputCls} value={reminders.quietEnd ?? "07:00"} onChange={(e) => setReminders({ quietEnd: e.target.value })} />
          </Field>
        </div>
        <div className="divide-y divide-[var(--border)]">
          <Row title="Weekly digest" sub="In-app summary setting; email delivery needs the Supabase backend"
            right={<Toggle label="Weekly digest" checked={!!reminders.weeklyDigest} onChange={(v) => setReminders({ weeklyDigest: v })} />} />
          <Row title="Email reminders (setting only)" sub="Needs backend — nothing is emailed yet"
            right={<Toggle label="Email reminders setting" checked={!!reminders.email} onChange={(v) => setReminders({ email: v })} />} />
          <Row title="SMS reminders (setting only)" sub="Needs backend — nothing is texted yet"
            right={<Toggle label="SMS reminders setting" checked={!!reminders.sms} onChange={(v) => setReminders({ sms: v })} />} />
        </div>
        <p className={`${labelCls} mt-4`}>Remind me about</p>
        <div className="divide-y divide-[var(--border)]">
          {([
            ["offerExpiry", "Offer expiry"], ["couponExpiry", "Coupon expiry"], ["giftExpiry", "Gift card expiry"],
            ["cardExpiry", "Card expiry"], ["billDue", "Bill due date"],
          ] as const).map(([key, label]) => (
            <Row key={key} title={label}
              right={<Toggle label={label} checked={reminders.types?.[key] !== false}
                onChange={(v) => setReminders({ types: { ...reminders.types, [key]: v } })} />} />
          ))}
        </div>
      </section>

      <section className={`${cardCls} panel-pad`} aria-label="Verified offer sources">
        <h2 className="flex items-center gap-2 font-bold text-[var(--text)]"><Landmark size={18} className="text-[var(--accent)]" /> Verified offer sources</h2>
        <p className="mt-1 text-sm text-[var(--dim)]">
          No bank account is connected and nothing is auto-fetched. The catalogue holds {ctx.allCatalogue.length} offers
          ({ctx.catalogueSource === "supabase" ? "from Supabase" : `bundled, verified ${fmtDate(latestCatalogueVerifiedOn(ctx.allCatalogue))}`};
          {" "}{ctx.allCatalogue.filter((o) => isCatalogueLive(o)).length} currently live).
        </p>
        <div className="divide-y divide-[var(--border)]">
          {issuers.map((issuer) => {
            const offers = ctx.allCatalogue.filter((o) => o.issuer === issuer);
            const live = offers.filter((o) => isCatalogueLive(o)).length;
            return (
              <Row key={issuer} title={issuer} sub={`${live} live of ${offers.length} catalogued`}
                right={<a href={offers[0]?.sourceUrl} target="_blank" rel="noreferrer" className="text-sm font-semibold text-[var(--accent)]">Source</a>} />
            );
          })}
        </div>
      </section>

      <section className={`${cardCls} panel-pad`} aria-label="Your data">
        <h2 className="font-bold text-[var(--text)]">Your data</h2>
        <p className="mt-1 text-sm text-[var(--dim)]">Backups contain gift-card codes — store the file somewhere private.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" className={btnGhost} onClick={exportJSON}><Download size={16} /> Export JSON (backup)</button>
          <button type="button" className={btnGhost} onClick={exportCSV}><Download size={16} /> Export CSV</button>
          <label className={`${btnGhost} cursor-pointer`}>
            <Upload size={16} /> Import / restore
            <input type="file" accept="application/json" className="sr-only" aria-label="Import backup JSON"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (!f) return;
                try {
                  const { records, settings } = validateBackup(JSON.parse(await f.text()));
                  if (!window.confirm(`Replace your current wallet with this backup (${records.length} items)? This cannot be undone.`)) return;
                  onImport(records, settings);
                  ctx.toast(`Restored ${records.length} items`);
                } catch (err) {
                  ctx.toast(err instanceof Error ? err.message : "That file isn't a My Card Offers backup.");
                }
              }} />
          </label>
          <button type="button" className={btnGhost} onClick={() => setPanel("trash")}><Trash2 size={16} /> Recycle Bin ({ctx.trash.length})</button>
        </div>
        <div className="mt-4 border-t border-[var(--border)] pt-4">
          {!confirmDelete
            ? <button type="button" className="font-semibold text-[var(--bad)]" onClick={() => setConfirmDelete(true)}>
                {s.sampleData ? "Delete demo data & start fresh" : "Delete all data from this device"}
              </button>
            : (
              <div className="anim-pop flex flex-wrap items-center gap-2">
                <span className="text-sm font-medium text-[var(--text)]">Delete everything permanently?</span>
                <button type="button" className={btnDanger} onClick={onClearAll}>Yes, delete all</button>
                <button type="button" className={btnGhost} onClick={() => setConfirmDelete(false)}>Cancel</button>
              </div>
            )}
        </div>
      </section>

      <section className={`${cardCls} panel-pad`} aria-label="Account">
        <h2 className="flex items-center gap-2 font-bold text-[var(--text)]"><User size={18} className="text-[var(--accent)]" /> Account</h2>
        {ctx.account ? (
          <>
            <p className="mt-1 text-sm text-[var(--dim)]">
              Signed in as <strong className="text-[var(--text)]">{ctx.account.email}</strong>
              {ctx.cloud
                ? <> via Supabase{ctx.cloud.role === "admin" ? " (admin)" : ""} — wallet syncs to your private rows
                    {ctx.cloud.pending ? ` · ${plural(ctx.cloud.pending, "change", "changes")} queued` : ""}.</>
                : <> (local account on this device; wallet isolated per user).</>}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" className={btnGhost} onClick={() => void (window as any).__mcoLogout?.()}>Log out</button>
              <button type="button" className="font-semibold text-[var(--bad)]"
                onClick={() => { if (window.confirm("Delete this account and all its data from this device?")) void (window as any).__mcoDeleteAccount?.(); }}>
                Delete account
              </button>
            </div>
          </>
        ) : (
          <p className="mt-1 text-sm text-[var(--dim)]">
            You're using the guest wallet on this device. Go to sign-in to create an account
            {isSupabaseConfigured ? " (Supabase sync or local-only)" : " with its own isolated wallet"},
            or keep using guest — everything works either way.
            <button type="button" className="ml-2 font-semibold text-[var(--accent)]" onClick={() => void (window as any).__mcoLogout?.()}>Go to sign-in</button>
          </p>
        )}
      </section>

      <AdminPanel ctx={ctx} />

      <section className={`${cardCls} panel-pad`} aria-label="Install app">
        <h2 className="font-bold text-[var(--text)]">Install & offline</h2>
        <InstallAppRow ctx={ctx} />
        <p className="text-xs text-[var(--dim)]">Installed, the app shell and your wallet work offline; verified offers show their last-verified date so you know how fresh they are.</p>
      </section>

      <section className={`${cardCls} panel-pad`} aria-label="Help and about">
        <div className="divide-y divide-[var(--border)]">
          <Row title="Help & FAQ" onClick={() => setPanel("faq")} right={<ChevronRight size={18} className="text-[var(--dim)]" />} />
          <Row title="Send feedback" sub="Copies a message you can paste anywhere" onClick={() => setPanel("feedback")} right={<ChevronRight size={18} className="text-[var(--dim)]" />} />
          <Row title="About & data honesty" onClick={() => setPanel("about")} right={<ChevronRight size={18} className="text-[var(--dim)]" />} />
          <Row title="Privacy" onClick={() => setPanel("privacy")} right={<ChevronRight size={18} className="text-[var(--dim)]" />} />
          <Row title="Terms" onClick={() => setPanel("terms")} right={<ChevronRight size={18} className="text-[var(--dim)]" />} />
        </div>
      </section>

      {panel === "trash" && (
        <Sheet title="Recycle Bin" onClose={() => setPanel(null)}>
          <p className="mb-3 text-sm text-[var(--dim)]">Deleted items are permanently removed after 30 days.</p>
          {ctx.trash.length === 0 && <Empty icon={<Trash2 size={24} />} title="Recycle Bin is empty" sub="Deleted cards, offers and coupons will wait here." />}
          <div className="divide-y divide-[var(--border)]">
            {ctx.trash.map((r) => {
              const days = r.deletedAt ? Math.max(0, 30 - Math.floor((Date.now() - new Date(r.deletedAt).getTime()) / 86400000)) : 30;
              return (
                <Row key={r.id} title={r.data.merchant ?? r.data.brand ?? `${r.data.bank ?? ""} ${r.data.name ?? r.kind}`}
                  sub={`${r.kind} · ${days} days left to restore`}
                  right={(
                    <span className="flex gap-2">
                      <button type="button" className={btnGhost} onClick={() => { ctx.restore(r.id); ctx.toast("Restored"); }}>Restore</button>
                      <button type="button" aria-label="Delete forever" className={btnGhost} onClick={() => ctx.purge(r.id)}><Trash2 size={16} /></button>
                    </span>
                  )} />
              );
            })}
          </div>
        </Sheet>
      )}
      {panel === "faq" && (
        <Sheet title="Help & FAQ" onClose={() => setPanel(null)}>
          {[
            ["Do you store my full card number?", "Never. Only the last 4 digits, so you can recognise the card. No CVV, no card PIN."],
            ["Are the offers real?", `Yes — each catalogue offer was verified on an official bank/network/merchant page on ${fmtDate(latestCatalogueVerifiedOn(ctx.allCatalogue))}, with the source link on the offer. Banks can change offers, so re-check the official page before paying.`],
            ["Is my bank connected?", "No. There is no bank login or auto-fetch. Add your cards (last-4 only) and matching verified offers are picked out by bank/network."],
            ["How does 'Best card' work?", "It ranks your saved offers, verified offers matching your cards, and each card's everyday rewards %, applying min-spend and caps. EMI-only and 'up to' offers are labelled."],
            ["Where is my data?", "In this browser's local storage, and — if you sign in with Supabase — synced to your private rows there (row-level security). Export a JSON backup from Profile → Your data to move devices."],
            ["What happens when something expires?", "Expired catalogue offers are hidden automatically. Your saved items move to Used/Expired history, and reminders warn you beforehand."],
          ].map(([q, a]) => (
            <details key={q} className="border-b border-[var(--border)] py-3">
              <summary className="cursor-pointer font-semibold text-[var(--text)]">{q}</summary>
              <p className="mt-1 text-sm text-[var(--dim)]">{a}</p>
            </details>
          ))}
        </Sheet>
      )}
      {panel === "feedback" && (
        <Sheet title="Send feedback" onClose={() => setPanel(null)}>
          <form className="space-y-4" onSubmit={(e) => {
            e.preventDefault();
            if (!feedback.trim()) return;
            void copyText(`My Card Offers feedback: ${feedback.trim()}`, ctx.toast, "Feedback copied");
            setFeedback(""); setPanel(null);
          }}>
            <Field label="Your feedback">
              <textarea aria-label="Your feedback" className={inputCls} rows={5} value={feedback} onChange={(e) => setFeedback(e.target.value)} placeholder="What would make this better?" />
            </Field>
            <p className="text-xs text-[var(--dim)]">There is no server to send this to — it copies to your clipboard so you can paste it wherever you like.</p>
            <button type="submit" className={`${btnPrimary} w-full`}>Copy feedback</button>
          </form>
        </Sheet>
      )}
      {(panel === "about" || panel === "privacy" || panel === "terms") && (
        <Sheet title={panel === "about" ? "About" : panel === "privacy" ? "Privacy" : "Terms"} onClose={() => setPanel(null)}>
          <div className="space-y-3 text-sm leading-relaxed text-[var(--dim)]">
            {panel === "about" && <>
              <p>My Card Offers keeps your debit and credit card offers, gift cards and coupons in one place, reminds you before they expire, and tracks how much you save. Version 2.1.</p>
              <p>Real offers are a curated catalogue verified on official pages on {fmtDate(latestCatalogueVerifiedOn(ctx.allCatalogue))} — not a live bank feed. Wallet data stays on this device unless you sign in with Supabase, in which case it syncs to your private account rows.</p>
            </>}
            {panel === "privacy" && <>
              <p>Your wallet data belongs to you. In guest/local mode it stays in this browser; with Supabase sign-in it syncs to your private rows protected by row-level security. Card numbers are never collected — only last 4 digits, never CVV or card PIN. Gift card codes stay hidden until you reveal them, and are never shared by the Share button.</p>
              <p>Export or delete everything at any time from Profile → Your data. Backups contain gift-card codes, so keep them private.</p>
            </>}
            {panel === "terms" && <>
              <p>Offers are for information only; the bank's or merchant's terms at checkout are final. Always verify an offer on the official page before paying, especially EMI offers where fees/interest may apply.</p>
              <p>You are responsible for the accuracy of offers and codes you add manually.</p>
            </>}
          </div>
        </Sheet>
      )}
      {showDesignPreview && (
        <Sheet title={ctx.t("cardDesignPreview")} wide onClose={() => {
          setShowDesignPreview(false);
          if (window.location.hash === "#card-design-preview") {
            history.replaceState(null, "", window.location.pathname + window.location.search + "#profile");
          }
        }}>
          <CardDesignPreview ctx={ctx} />
        </Sheet>
      )}
    </div>
  );
}

/* ------------------------------------------------------------- onboarding */
function Onboarding({ onStart, onLoadDemo, onAuth, onGoogle, returning, initialStep, initialAuthMode }: {
  onStart: (name: string) => void; onLoadDemo: () => void;
  onAuth: (mode: "login" | "register", email: string, password: string, name: string, localOnly: boolean) => Promise<string | null>;
  onGoogle: () => Promise<string | null>;
  returning?: boolean;
  /** Landing CTAs land directly on the auth/guest step. */
  initialStep?: number;
  initialAuthMode?: "guest" | "login" | "register";
}) {
  const [step, setStep] = useState(returning ? 3 : initialStep ?? 0);
  const [name, setName] = useState("");
  const [authMode, setAuthMode] = useState<"guest" | "login" | "register">(initialAuthMode ?? "guest");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authError, setAuthError] = useState("");
  const [busy, setBusy] = useState(false);
  const [localOnly, setLocalOnly] = useState(false);
  const supabaseConfigured = isSupabaseConfigured;
  const slides = [
    { icon: <LayoutGrid size={44} />, title: "Every offer, one wallet", body: "Debit and credit card offers, gift cards and coupons — together at last, instead of scattered across bank apps and screenshots." },
    { icon: <BadgeCheck size={44} />, title: "Real, verified offers", body: `Offers from HDFC, SBI Card, ICICI, Axis, Kotak, Amex and RuPay, checked on official pages on ${fmtDate(latestCatalogueVerifiedOn())} — with source links, never invented.` },
    { icon: <Sparkles size={44} />, title: "Always pay with the best card", body: "Pick a category and amount; we rank your offers and card reward rates, respecting min-spend and caps." },
  ];
  if (step < 3) {
    const slide = slides[step]!;
    return (
      <div className="mx-auto flex min-h-[80dvh] max-w-md flex-col items-center justify-center px-6 text-center">
        <div key={step} className="hero-panel cine-hero card-gloss anim-pop relative w-full overflow-hidden rounded-2xl px-6 pb-9 pt-11">
          <span aria-hidden className="hero-glint absolute inset-0" />
          <span aria-hidden className="hero-sweep absolute inset-y-0 left-0 w-1/2" />
          <span aria-hidden className="anim-ring absolute -right-8 -top-12 h-40 w-40 rounded-full border border-[var(--border-strong)]/30" />
          <span aria-hidden className="anim-ring absolute -right-2 -top-6 h-24 w-24 rounded-full border border-white/15" />
          <span style={stagger(0)} className="anim-stagger anim-float relative mx-auto flex w-fit rounded-full border border-[var(--border-strong)]/50 bg-transparent p-5 text-[#fafaf8]">{slide.icon}</span>
          <p style={stagger(1)} className="eyebrow anim-stagger relative mt-6 text-[#fafaf8]">My Card Offers</p>
          <h1 className="font-display cine-title relative mt-2 text-[42px] font-semibold leading-[1.04]"><Kinetic text={slide.title} /></h1>
          <p style={stagger(3)} className="anim-stagger relative mx-auto mt-3 max-w-xs text-[15px] leading-relaxed text-white/85">{slide.body}</p>
          <div aria-hidden style={stagger(4)} className="float-card anim-stagger relative mx-auto mt-7 w-[248px] max-w-full rounded-2xl p-4 text-left">
            <span className="eyebrow block text-[#fafaf8]">My Card Offers</span>
            <span className="mt-3 flex items-center justify-between">
              <span className="float-chip block h-7 w-10 rounded-md" />
              <span className="font-display text-[15px] font-semibold italic text-[#fafaf8]">Emerald</span>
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
  return (
    <div className="mx-auto max-w-md px-2 py-8">
      <div className="hero-panel cine-hero card-gloss anim-pop relative overflow-hidden rounded-2xl p-7">
        <span aria-hidden className="hero-glint absolute inset-0" />
        <span aria-hidden className="hero-sweep absolute inset-y-0 left-0 w-1/2" />
        <span aria-hidden className="anim-ring absolute -right-8 -top-12 h-40 w-40 rounded-full border border-[var(--border-strong)]/30" />
        <span style={stagger(0)} className="anim-stagger relative flex w-fit rounded-full border border-[var(--border-strong)]/50 bg-transparent p-3 text-[#fafaf8]"><Wallet size={28} /></span>
        <h1 style={stagger(1)} className="font-display cine-title anim-stagger relative mt-4 text-[36px] font-semibold leading-none">My Card Offers</h1>
        <p className="relative mt-2 text-[15px] leading-relaxed text-white/80">No bank login, ever. {supabaseConfigured
            ? "Sign in to sync your wallet privately across devices, or use guest/local mode on this device."
            : "Your wallet stays on this device (Supabase sync is not configured in this build)."}</p>
      </div>
      <div style={stagger(2)} className={`${cardCls} anim-stagger mt-5 p-6`}>
        <SegTabs label="Sign in options" value={authMode}
          onChange={(key) => { setAuthMode(key); setAuthError(""); }}
          options={[["guest", "Guest"], ["login", "Log in"], ["register", "Create account"]] as const} />
        {authMode === "guest" ? (
          <form className="mt-4 space-y-4" onSubmit={(e) => { e.preventDefault(); onStart(name.trim()); }}>
            <h2 className="section-title">Set up your wallet</h2>
            <Field label="Your name (optional)">
              <input aria-label="Your name" className={inputCls} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Krish" />
            </Field>
            <button type="submit" className={`${btnPrimary} w-full`}>Continue as guest</button>
<p className="text-xs text-[var(--dim)]">Guest wallet lives only in this browser{supabaseConfigured ? " — it can be uploaded to your account later" : ""}. Or create an account below.</p>
          </form>
        ) : (
          <form className="mt-4 space-y-4" onSubmit={async (e) => {
            e.preventDefault(); setBusy(true); setAuthError("");
            const err = await onAuth(authMode, email, password, name.trim(), localOnly);
            setBusy(false);
            if (err) setAuthError(friendlyAuthError(err));
          }}>
            <h2 className="section-title">{authMode === "login" ? "Welcome back" : "Create your account"}</h2>
            {authMode === "register" && (
              <Field label="Your name">
                <input aria-label="Your name" className={inputCls} value={name} onChange={(e) => { setName(e.target.value); setAuthError(""); }} placeholder="e.g. Krish" />
              </Field>
            )}
            <Field label="Email">
              <input aria-label="Email" type="email" className={inputCls} value={email} onChange={(e) => { setEmail(e.target.value); setAuthError(""); }} placeholder="you@example.com" />
            </Field>
            <Field label="Password">
              <input aria-label="Password" type="password" className={inputCls} value={password} onChange={(e) => { setPassword(e.target.value); setAuthError(""); }} placeholder={authMode === "register" ? "At least 8 characters" : "Your password"} />
            </Field>
            {authError && <p role="alert" className="rounded-xl bg-red-500/10 px-3 py-2 text-sm font-medium text-[var(--bad)]">{authError}</p>}
            <button type="submit" disabled={busy} className={`${btnPrimary} w-full`}>
              {busy ? "Please wait…" : authMode === "login" ? "Log in" : "Create account"}
            </button>
            {supabaseConfigured && (
              <label className="flex items-center gap-2 text-sm font-medium text-[var(--text)]">
                <input type="checkbox" className="h-5 w-5 accent-[var(--accent)]" checked={localOnly} onChange={(e) => { setLocalOnly(e.target.checked); setAuthError(""); }} />
                Local-only account on this device instead (no sync)
              </label>
            )}
            <p className="text-xs text-[var(--dim)]">
              {supabaseConfigured && !localOnly
                ? "Cloud account via Supabase Auth — your wallet syncs to your private rows (row-level security) and follows you across devices."
                : "Local account on this device only — password stored as a salted hash, never plaintext, and each account's wallet is isolated."}
            </p>
          </form>
        )}
        <button type="button" disabled={!supabaseConfigured || busy} className={`${btnGhost} mt-4 w-full`}
          title={supabaseConfigured ? "Sign in with Google via Supabase Auth" : "Google sign-in needs Supabase configuration"}
          onClick={async () => {
            setBusy(true); setAuthError("");
            const err = await onGoogle();
            setBusy(false);
            if (err) setAuthError(friendlyAuthError(err));
          }}>
          Continue with Google{supabaseConfigured ? "" : " — not configured"}
        </button>
        {authError && authMode === "guest" && <p role="alert" className="mt-3 rounded-xl bg-red-500/10 px-3 py-2 text-sm font-medium text-[var(--bad)]">{authError}</p>}
        <p className="mt-2 text-center text-xs text-[var(--dim)]">
          {supabaseConfigured
            ? "Google sign-in runs through Supabase Auth. If it errors, the Google provider still needs enabling in the Supabase dashboard (see README)."
            : "Google sign-in is not faked: it activates once Supabase is configured via .env (see .env.example)."}
        </p>
      </div>
      <div style={stagger(3)} className={`${cardCls} anim-stagger mt-4 p-5 text-center`}>
        <p className="font-bold text-[var(--text)]">Just looking?</p>
        <p className="mt-1 text-sm text-[var(--dim)]">Load a clearly-labelled demo wallet (sample cards only — offers are always the real verified catalogue).</p>
        <button type="button" className={`${btnGhost} mt-3`} onClick={onLoadDemo}>Load demo wallet</button>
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
  const [form, setForm] = useState<{ kind: string; rec?: Rec; presetKind2?: string } | null>(null);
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
  const [lastNav, setLastNav] = useState<NavTarget | null>(null);
  const [checkoutId, setCheckoutId] = useState<string | null>(null);
  const [markUsedRec, setMarkUsedRec] = useState<Rec | null>(null);
  const [reportOffer, setReportOffer] = useState<CatalogueOffer | null>(null);
  const [suggestOpen, setSuggestOpen] = useState(false);
  const [detailCardId, setDetailCardId] = useState<string | null>(null);
  const [landingDismissed, setLandingDismissed] = useState(false);
  const [hash, setHash] = useState(() => (typeof window !== "undefined" ? window.location.hash : ""));
  const [pendingLandingAction, setPendingLandingAction] = useState<LandingAction | null>(null);
  const [onboardingStart, setOnboardingStart] = useState<{ step: number; mode: "guest" | "login" | "register"; nonce: number }>(
    { step: 0, mode: "guest", nonce: 0 });
  useEffect(() => {
    const onHash = () => {
      const h = window.location.hash;
      setHash(h);
      if (h === "#landing") return; // landing gating reads hash state
      if (h === "#card-design-preview") { setTab("profile"); return; }
      const route = parseHashRoute(h);
      if (!route) return;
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
    ...DEFAULT_SETTINGS, ...(state.data?.settings ?? {}),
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
      ...buildReminders(live.filter(visible), {
        daysBefore: Number(settings.reminders.daysBefore ?? 3),
        types: settings.reminders.types ?? {},
      }),
      // My Card AI events (real local data): personal offers expiring
      // soon + moderation status changes on the user's own submissions.
      ...assistantNotifications(
        loadPersonalOffers(), loadCommunitySubmissions(),
        cloudUser?.id ?? cloudUser?.email ?? "guest-local",
        { daysBefore: Math.max(7, Number(settings.reminders.daysBefore ?? 3)) },
      ),
    ].sort((a, b) => a.date.localeCompare(b.date)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [state.data, settings.activeProfileId, settings.sharedWallet, settings.reminders.daysBefore, JSON.stringify(settings.reminders.types ?? {}), cloudUser?.id, hash],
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
    if (replace) window.history.replaceState(null, "", window.location.pathname + window.location.search + h);
    else window.location.hash = h.slice(1);
    setHash(h);
  };
  const goTab = (t: Tab) => { setTab(t); writeHash(hashForRoute(t, toolsView, walletView)); };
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
    offers: byKind("offer").filter(visible),
    wallet: byKind("wallet").filter(visible),
    savings: byKind("saving"),
    profiles: byKind("profile"),
    wishlist: byKind("wishlist"),
    trash, reminders,
    allCatalogue: [
      ...(remoteOffers ?? bundledOffers ?? []),
      ...byKind("adminOffer").filter((r) => r.data.status !== "archived"
        && !(remoteOffers ?? []).some((o) => o.id === r.id)).map(adminOfferToCatalogue),
    ],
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
    openSuggest: () => setSuggestOpen(true),
    cur: settings.currency ?? "INR",
    hideBal: !!settings.hideBalances,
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
      if (tab === "wallet") writeHash(hashForRoute("wallet", toolsView, v));
    },
    offersPreset, toolsView,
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
    openForm: (kind, rec, presetKind2) => setForm({ kind, rec, presetKind2 }),
    openCheckout: (rec) => setCheckoutId(rec.id),
    markOfferUsed: (rec) => setMarkUsedRec(rec),
    saveCatalogueOffer: (offer) => {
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
        records.push({ id: "profile-main", kind: "profile", data: { name: cloud.profile?.displayName || "Me", color: "#1a1812" }, deletedAt: null, updatedAt: new Date().toISOString() });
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

  (window as any).__mcoLogout = async () => {
    if (cloudRef.current.user) await cloudSignOut().catch(() => undefined);
    cloudRef.current = { user: null, role: "user" };
    setCloudUser(null); setCloudRole("user"); syncedUid.current = ""; setMigration(null);
    await api.logout();
    setSession(api.session());
    setLocked(false);
    invalidate();
  };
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

  const themeAttr = settings.theme === "dark" ? "dark" : settings.theme === "light" ? "light" : undefined;

  // Landing gating (src/lib/landing.ts): new/guest visitors see the
  // landing page first; returning users go straight into the app;
  // #landing (Profile link / shared URL) revisits it anytime.
  const showLanding = shouldShowLanding({
    onboarded: !!settings.onboarded, loggedIn: !!session.loggedIn,
    cloud: !!cloudUser, hash, dismissed: landingDismissed,
  }) && !locked;
  // Warm the lazy Landing chunk while the catalogue chunk loads, so the
  // two never waterfall; the skeleton below covers both.
  useEffect(() => {
    if (showLanding) void import("./components/Landing");
  }, [showLanding]);
  // In the app with no/unknown hash: stamp the current route (replace,
  // so Back isn't polluted). #landing/#card-design-preview untouched.
  useEffect(() => {
    const inApp = !!cloudUser || (!!settings.onboarded && !!session.loggedIn);
    const h = window.location.hash;
    if (inApp && !locked && !parseHashRoute(h) && h !== "#landing" && h !== "#card-design-preview") {
      writeHash(hashForRoute(tab, toolsView, walletView), true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cloudUser, settings.onboarded, session.loggedIn, locked]);
  const dismissLanding = () => {
    setLandingDismissed(true);
    if (window.location.hash === "#landing") writeHash("#home", true);
    window.scrollTo({ top: 0 });
  };
  const runLandingAction = (action: LandingAction) => {
    if (action === "add") setForm({ kind: "card" });
    else if (action === "offers") goTab("offers");
    else if (action === "wallet") goTab("wallet");
    else if (action === "tools") goTab("home"); // money tools live on the dashboard
  };
  const handleLandingAction = (action: LandingAction) => {
    const inApp = !!cloudUser || (!!settings.onboarded && !!session.loggedIn);
    dismissLanding();
    if (inApp) { runLandingAction(action); return; }
    // Guest: go through onboarding/auth first, then run the action.
    setPendingLandingAction(action === "open" ? null : action);
    setOnboardingStart((prev) => ({
      step: 3, mode: action === "signin" ? "login" : "guest", nonce: prev.nonce + 1,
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
  const liveOfferCount = ctx.catalogueLoading ? null : ctx.allCatalogue.filter((o) => isCatalogueLive(o)).length;
  const sidebarGroups: { label: string; items: { target: NavTarget; label: string; icon: ReactNode; active: boolean; badge?: number | null }[] }[] = [
    { label: "", items: [
      { target: "dashboard", label: ctx.t("dashboard"), icon: <Home size={18} />, active: tab === "home" },
    ] },
    { label: ctx.t("myWallet"), items: [
      { target: "cards", label: ctx.t("myCards"), icon: <CreditCard size={18} />, active: tab === "cards" },
      { target: "gift", label: ctx.t("giftCards"), icon: <Gift size={18} />, active: tab === "wallet" && walletView === "gift" },
      { target: "coupons", label: ctx.t("coupons"), icon: <Ticket size={18} />, active: tab === "wallet" && walletView === "coupon" },
      { target: "vouchers", label: ctx.t("vouchers"), icon: <Ticket size={18} />, active: tab === "wallet" && walletView === "voucher" },
      { target: "savedOffers", label: ctx.t("savedOffers"), icon: <Heart size={18} />, active: tab === "offers" && offersPreset.tab === "mine" },
    ] },
    { label: ctx.t("discover"), items: [
      { target: "allOffers", label: ctx.t("allOffers"), icon: <LayoutGrid size={18} />, badge: liveOfferCount, active: tab === "offers" && offersPreset.tab === "discover" && !offersPreset.sourceType && !offersPreset.category },
      { target: "bankOffers", label: ctx.t("bankOffers"), icon: <Landmark size={18} />, active: tab === "offers" && offersPreset.sourceType === "bank" },
      { target: "shoppingOffers", label: ctx.t("shoppingOffers"), icon: <ShoppingBag size={18} />, active: tab === "offers" && offersPreset.category === "Shopping" },
      { target: "merchantOffers", label: ctx.t("merchantOffers"), icon: <ShoppingBag size={18} />, active: tab === "offers" && offersPreset.sourceType === "merchant" },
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
      { target: "notifications", label: ctx.t("notifications"), icon: <Bell size={18} />, active: notifOpen },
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
          <p className="intro-name text-[30px] font-bold tracking-tight text-[#f7f3e9]">My Card Offers</p>
          <span className="intro-hairline" />
          <p className="intro-tag text-[15px] font-medium text-[#fafaf8]">{ctx.t("brandTagline")}</p>
        </div>
      )}
      {!online && (
        <div role="alert" className="anim-banner sticky top-0 z-40 flex items-center justify-center gap-2 bg-[var(--warn)] px-4 py-2 text-sm font-semibold text-white">
          <WifiOff size={16} /> You're offline — your wallet is on this device, so everything still works.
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
      ) : (!settings.onboarded || !session.loggedIn) && !cloudUser ? (
        <main className="mx-auto max-w-3xl px-4 pb-10">
          <Onboarding key={onboardingStart.nonce} returning={!session.loggedIn}
            initialStep={onboardingStart.step} initialAuthMode={onboardingStart.mode}
            onStart={(name) => {
              const profileId = "profile-main";
              mutate(async () => {
                await api.continueAsGuest(); setSession(api.session());
                await api.upsertRecord({ id: profileId, kind: "profile", data: { name: name || "Me", color: "#1a1812" } });
                await api.saveSettings({
                  settings: {
                    ...settings, onboarded: true, sampleData: false, activeProfileId: profileId,
                    user: { ...settings.user, name },
                  },
                });
              });
              toast("Wallet ready — add your first card");
            }}
            onLoadDemo={() => mutate(async () => {
              await api.continueAsGuest(); setSession(api.session());
              await api.seedDemo(); toast("Demo wallet loaded");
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
                  await api.upsertRecord({ id: profileId, kind: "profile", data: { name: res.user.name || name || "Me", color: "#1a1812" } });
                  await api.saveSettings({
                    settings: {
                      ...DEFAULT_SETTINGS, onboarded: true, sampleData: false,
                      activeProfileId: profileId,
                      user: { name: res.user.name || name, email: res.user.email, phone: "" },
                    },
                  });
                }
                invalidate();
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
        <div className="mx-auto flex w-full max-w-[1440px]">
          <aside className={`sidebar sticky top-0 hidden h-dvh shrink-0 flex-col overflow-y-auto border-r border-[var(--border)] p-4 lg:flex ${sidebarCollapsed ? "w-[76px]" : "w-[248px]"}`} aria-label="Main">
            <div className={`flex items-start gap-2.5 ${sidebarCollapsed ? "flex-col items-center" : ""}`}>
              <span aria-hidden className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[#0a0a0a]"
                style={{ background: "var(--text)", color: "var(--bg)" }}>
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
                        aria-current={item.active ? "page" : undefined}
                        aria-label={item.badge != null ? `${item.label}, ${item.badge} live offers` : item.label} title={sidebarCollapsed ? item.label : undefined}
                        onClick={() => ctx.goView(item.target)}
                        className={`flex min-h-11 items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors duration-300 ${sidebarCollapsed ? "justify-center" : ""} ${item.active ? "ref-nav-active" : "text-[var(--dim)] hover:bg-[var(--surface2)] hover:text-[var(--text)]"}`}>
                        <span className="relative flex shrink-0">
                          {item.icon}
                          {item.target === "notifications" && unreadCount > 0 && (
                            <span className="absolute -right-2 -top-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--bad)] px-0.5 text-[10px] font-bold text-white">{unreadCount}</span>
                          )}
                          {sidebarCollapsed && item.badge != null && (
                            <span aria-hidden className="absolute -right-2.5 -top-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--text)] px-0.5 text-[9px] font-bold tabular-nums text-[var(--bg)]">{item.badge}</span>
                          )}
                        </span>
                        {!sidebarCollapsed && <span className="sidebar-nav-label min-w-0 flex-1 text-left">{item.label}</span>}
                        {!sidebarCollapsed && item.target === "notifications" && unreadCount > 0 && (
                          <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-[var(--bad)] px-1 text-[11px] font-bold text-white">{unreadCount}</span>
                        )}
                        {!sidebarCollapsed && item.badge != null && (
                          <span aria-label={`${item.badge} live offers`} className="flex h-5 min-w-5 items-center justify-center rounded-full bg-[var(--surface2)] px-1.5 text-[11px] font-bold tabular-nums text-[var(--dim)] ring-1 ring-inset ring-[var(--border)]">{item.badge}</span>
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
              className={`ref-gold-card mt-auto flex min-h-11 items-center gap-3 p-4 text-left transition hover:brightness-105 ${sidebarCollapsed ? "justify-center" : ""}`}>
              <Crown size={24} className="shrink-0" />
              {!sidebarCollapsed && (
                <span className="min-w-0">
                  <span className="sidebar-saver-title block text-[15px] font-bold leading-snug">{ctx.t("smartSaverFree")}</span>
                  <span className="sidebar-saver-sub block text-xs font-medium leading-snug opacity-90">{ctx.t("freePlanSub")}</span>
                </span>
              )}
            </button>
          </aside>

          <main className="min-w-0 flex-1 px-4 pb-[calc(12rem+env(safe-area-inset-bottom))] pt-4 lg:px-8 lg:pb-10">
            <div className="sticky-appbar -mx-4 mb-4 flex items-center gap-2 px-4 py-2.5 lg:hidden">
              <span aria-hidden className="flex h-9 w-9 items-center justify-center rounded-xl"
                style={{ background: "var(--text)", color: "var(--bg)" }}>
                <CreditCard size={18} />
              </span>
              <span className="mobile-brand min-w-0 flex-1 truncate font-bold text-[var(--text)]">My Card Offers</span>
              <button type="button" aria-label={settings.language === "hi" ? "Switch to English" : "हिंदी में बदलें"}
                onClick={() => ctx.patchSettings({ language: settings.language === "hi" ? "en" : "hi" })}
                className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full border border-[var(--border-strong)]/40 text-[11px] font-bold text-[var(--text)]">
                {settings.language === "hi" ? "हिं" : "EN"}
              </button>
              <button type="button" aria-label={settings.theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
                onClick={() => ctx.patchSettings({ theme: settings.theme === "dark" ? "light" : "dark" })}
                className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full border border-[var(--border-strong)]/40 text-[var(--text)]">
                {settings.theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
              </button>
              <button type="button" aria-label={ctx.t("settingsProfile")} onClick={() => goTab("profile")}
                className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full border border-[var(--border-strong)]/40 text-[var(--text)]">
                <Avatar name={settings.user?.name || "Me"} size={28} />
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
                <span aria-hidden className="flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold text-[#0a0a0a]" style={{ background: "linear-gradient(180deg,#f4a259 33%,#fffdf6 33% 66%,#3d9970 66%)" }}>IN</span>
                {settings.language === "hi" ? "हिन्दी" : "English"}
              </button>
              <button type="button" aria-label={settings.theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
                title={settings.theme === "dark" ? "Light theme" : "Dark theme"}
                onClick={() => ctx.patchSettings({ theme: settings.theme === "dark" ? "light" : "dark" })}
                className="flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] transition hover:bg-[var(--surface2)]">
                {settings.theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
              </button>
              <button type="button" aria-label={`${ctx.t("notifications")}${unreadCount ? `, ${unreadCount} unread` : ""}`}
                title={ctx.t("notifications")} onClick={() => setNotifOpen(true)}
                className="relative flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] transition hover:bg-[var(--surface2)]">
                <Bell size={18} />
                {unreadCount > 0 && <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-[var(--bad)] px-1 text-[11px] font-bold text-white">{unreadCount}</span>}
              </button>
              <button type="button" aria-label={ctx.t("settingsProfile")} title={ctx.t("settingsProfile")} onClick={() => goTab("profile")}
                className="flex min-h-11 items-center gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] py-1 pl-1 pr-4 transition hover:bg-[var(--surface2)]">
                <Avatar name={settings.user?.name || "Me"} size={36} />
                <span className="max-w-[120px] truncate text-sm font-semibold text-[var(--text)]">
                  {(settings.user?.name || "Me").trim().split(/\s+/)[0]}
                </span>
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
            <div key={tab} className="anim-page" style={{ "--page-x": `${pageX}px` } as CSSProperties}>
            {tab === "home" && <Dashboard ctx={ctx} />}
            {tab === "cards" && <CardsScreen ctx={ctx} detailId={detailCardId} onDetailConsumed={() => setDetailCardId(null)} />}
            {tab === "offers" && <OffersScreen ctx={ctx} />}
            {tab === "wallet" && <WalletScreen ctx={ctx} />}
            {tab === "tools" && (
              <div className="space-y-6">
                <header className="flex flex-wrap items-start justify-between gap-3">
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
                        ctx.allCatalogue.filter((o) => isCatalogueLive(o) && catalogueMatchesCard(o, c.data)).length,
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
              <Suspense fallback={<div className="skeleton h-64 rounded-2xl" aria-label="Loading Offer Assistant" />}>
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
                  toast(user ? "All data deleted from Supabase and this device" : "All data deleted from this device");
                })}
                onLockNow={() => setLocked(true)} />
            )}
            </div>
          </main>
        </div>
      )}

      {settings.onboarded && session.loggedIn && !locked && !showLanding && (
        <>
          <button type="button" aria-label="Quick add" onClick={() => setQuickAdd(true)}
            className="btn-glow anim-fab group fixed bottom-[calc(8rem+env(safe-area-inset-bottom))] right-[max(1rem,env(safe-area-inset-right))] z-40 flex h-14 w-14 items-center justify-center rounded-full transition lg:hidden"
            onClickCapture={() => keyActionFeedback("open")}>
            <Plus size={24} className="transition-transform duration-300 group-hover:rotate-90 group-active:rotate-45" />
          </button>
          <nav aria-label="Main" className="fixed inset-x-3 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-40 lg:hidden">
            <div className="relative mx-auto grid max-w-lg grid-cols-5 glass-nav rounded-2xl border p-1.5 pb-safe">
              <span aria-hidden className="nav-indicator absolute left-1.5 top-1.5 h-[2px] rounded-full bg-[var(--text)]"
                style={{ width: "calc((100% - 0.75rem) / 5)", transform: `translateX(${Math.max(0, nav.findIndex((n) => n.key === tab)) * 100}%)` }} />
              {nav.map((n) => (
                <button key={n.key} type="button" aria-current={tab === n.key ? "page" : undefined} onClick={() => goTab(n.key)}
                  className={`relative z-10 flex flex-col items-center gap-0.5 rounded-xl py-2 text-[11px] font-semibold transition-colors duration-300 ${tab === n.key ? "text-[var(--accent)]" : "text-[var(--dim)]"}`}>
                  <span key={String(tab === n.key)} className={tab === n.key ? "anim-pop flex" : "flex"}>{n.icon}</span> {n.label}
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
              <button key={label} type="button" style={stagger(i)} className={`${cardCls} anim-stagger hover-lift flex flex-col items-center gap-2 p-6 font-bold text-[var(--text)]`}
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
            : <RecordForm kind={form.kind} rec={form.rec} ctx={ctx} presetKind2={form.presetKind2} onClose={() => setForm(null)} />}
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
                ctx.patchSettings({ theme: settings.theme === "dark" ? "light" : "dark" });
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
        <div role="status" className="toast anim-toast fixed bottom-safe-offset-24 left-1/2 z-[70] flex w-[calc(100%-2rem)] max-w-md items-center gap-3 lg:bottom-6">
          <span className="flex-1 text-sm">{toastState.msg}</span>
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
    customDesign({ primaryColor: "#1b4f9c", secondaryColor: "#0d2c5c" }));
  const previewDesign: CardDesignConfig = picked
    ? designForCatalogCard(picked)
    : custom
      ? customCardDesign
      : designForUserCard({ bank: bank === "Other" ? "" : bank, name: query, type, tier: "Mid" });
  const previewName = custom ? (customName.trim() || "Your card") : (picked?.name ?? (query.trim() || "Your card"));
  const previewBank = picked?.bank ?? (bank === "Other" ? (customBank.trim() || "Your bank") : bank);

  const suggestions = searchCatalog(query, bank, customCards).slice(0, 8);

  const pick = (card: CatalogCard) => {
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
      const dup = findDuplicateCard(ctx.cards,
        { bank: finalBank, name, type, last4, catalogId: picked?.id ?? "" });
      if (dup) { setDupId(dup.id); setError(duplicateCardError(dup)); return; }
      const m = /^(\d{2})\/(\d{2})$/.exec(expiry);
      if (!m || Number(m[1]) < 1 || Number(m[1]) > 12) { setError("Expiry must look like MM/YY with a real month."); return; }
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
      ctx.toast("Card added — here are its offers");
      onAdded(id);
      onClose();
    }}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Select bank">
          <select aria-label="Select bank" className={inputCls} value={bank}
            onChange={(e) => { setBank(e.target.value); setPicked(null); setQuery(""); }}>
            {CATALOG_BRANDS.map((b) => (
              <option key={b} value={b}>{b === "SBI" ? "SBI (incl. SBI Card)" : b}</option>
            ))}
            <option value="Other">Other bank…</option>
          </select>
        </Field>
        <Field label="Search your card">
          <input aria-label="Search card name" className={inputCls} value={query}
            placeholder="e.g. Regalia, Cashback, Amazon Pay"
            onChange={(e) => { setQuery(e.target.value); setPicked(null); setCustom(false); }} />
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
          <button type="button" className={btnGhost} onClick={() => { setCustom(true); setPicked(null); }}>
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
          {dupId && ctx.cards.find((c) => c.id === dupId) && (
            <button type="button" className={`${btnGhost} mt-2`}
              onClick={() => ctx.openForm("card", ctx.cards.find((c) => c.id === dupId))}>
              <Pencil size={16} /> Edit existing card
            </button>
          )}
        </div>
      )}
      <button type="submit" className={`${btnPrimary} w-full`}>Add card & show its offers</button>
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

function AdminPanel({ ctx }: { ctx: AppCtx }) {
  const cloudAdmin = ctx.cloud?.role === "admin";
  const [unlocked, setUnlocked] = useState(false);
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<Rec | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [importMsg, setImportMsg] = useState("");
  const adminHash: string = ctx.settings.adminHash ?? "";

  const unlock = async () => {
    if (password.length < 8) { setError("Admin password must be at least 8 characters."); return; }
    if (!adminHash) {
      ctx.patchSettings({ adminHash: await hashPin(password) });
      setUnlocked(true); setPassword("");
      ctx.toast("Admin password set for this device");
      return;
    }
    if (await verifyPin(password, adminHash)) { setUnlocked(true); setPassword(""); setError(""); }
    else setError("Wrong admin password.");
  };

  if (!unlocked && !cloudAdmin) {
    return (
      <section className={`${cardCls} panel-pad`} aria-label="Admin panel">
        <h2 className="flex items-center gap-2 font-bold text-[var(--text)]"><Lock size={18} className="text-[var(--accent)]" /> Admin panel</h2>
        <p className="mt-1 text-sm text-[var(--dim)]">
          {ctx.cloud
            ? "Your Supabase account is not an admin, so catalogue publishing is locked. The local password below only manages offers on this device."
            : adminHash ? "Enter the admin password for this device." : "Set an admin password for this device to manage offers and reviews."}
          {" "}Publishing to all users needs the Supabase admin role (see README).
        </p>
        <div className="mt-3 flex flex-wrap items-end gap-2">
          <Field label="Admin password">
            <input aria-label="Admin password" type="password" className={inputCls} value={password}
              onChange={(e) => setPassword(e.target.value)} placeholder="At least 8 characters" />
          </Field>
          <button type="button" className={btnPrimary} onClick={() => void unlock()}>{adminHash ? "Unlock" : "Set password & open"}</button>
        </div>
        {error && <p role="alert" className="mt-2 text-sm font-medium text-[var(--bad)]">{error}</p>}
      </section>
    );
  }

  const pendingReports = ctx.reports.filter((r) => r.data.status === "pending");
  const pendingSuggestions = ctx.suggestions.filter((r) => r.data.status === "pending");

  const importOffers = async (file: File) => {
    try {
      const text = await file.text();
      let rows: D[] = [];
      if (file.name.toLowerCase().endsWith(".csv")) {
        const [head, ...lines] = text.trim().split(/\r?\n/);
        const cols = (head ?? "").split(",").map((c) => c.trim());
        rows = lines.filter(Boolean).map((line) => {
          const vals = line.split(",").map((v) => v.trim().replace(/^"|"$/g, ""));
          return Object.fromEntries(cols.map((c, i) => [c, vals[i] ?? ""]));
        });
      } else {
        const parsed = JSON.parse(text);
        rows = Array.isArray(parsed) ? parsed : parsed.offers;
        if (!Array.isArray(rows)) throw new Error("JSON must be a list of offers or { offers: [...] }");
      }
      let added = 0;
      for (const r of rows) {
        if (!r.merchant || !r.title || !/^https:\/\//.test(String(r.sourceUrl ?? ""))) continue;
        ctx.save("adminOffer", uid("admin-offer"), {
          merchant: r.merchant, title: r.title, category: r.category ?? "Other",
          issuer: r.issuer ?? r.bank ?? "", terms: r.terms ?? r.title,
          discountType: r.discountType ?? "percent", discountValue: Number(r.discountValue) || 0,
          minSpend: Number(r.minSpend) || 0, maxBenefit: Number(r.maxBenefit) || 0,
          code: r.code ?? "", validFrom: r.validFrom ?? r.startDate ?? "",
          validTill: r.validTill ?? r.expiry ?? "", sourceUrl: r.sourceUrl,
          sourceType: r.sourceType ?? "bank", scope: r.scope ?? "bank", timing: r.timing ?? "",
          emiOnly: r.emiOnly === true || r.emiOnly === "true",
          verified: r.verified === true || r.verified === "true",
          lastVerified: r.lastVerified ?? todayISO(), status: "active",
        });
        added++;
      }
      setImportMsg(`Imported ${added} of ${rows.length} rows (rows without merchant/title/https source were skipped).`);
    } catch (err) {
      setImportMsg(err instanceof Error ? err.message : "Import failed — check the file format.");
    }
  };

  return (
    <section className={`${cardCls} panel-pad`} aria-label="Admin panel">
      <div className="flex items-center justify-between">
        <h2 className="flex items-center gap-2 font-bold text-[var(--text)]"><ShieldCheck size={18} className="text-[var(--accent)]" /> Admin panel</h2>
        {!cloudAdmin && <button type="button" className={btnGhost} onClick={() => setUnlocked(false)}>Lock admin</button>}
      </div>
      <p className="mt-1 text-sm text-[var(--dim)]">
        {cloudAdmin
          ? "Supabase admin: offers and catalog cards you save publish to all users; reports/suggestions from signed-in users land in the review queue."
          : "Local admin for this device. Offers you add appear in Verified offers (labelled Unverified until you mark them verified)." }
      </p>

      <h3 className="mt-5 font-bold text-[var(--text)]">Review queue ({pendingReports.length + pendingSuggestions.length})</h3>
      {pendingReports.length + pendingSuggestions.length === 0 && <p className="text-sm text-[var(--dim)]">Nothing waiting for review.</p>}
      <div className="divide-y divide-[var(--border)]">
        {pendingReports.map((r) => (
          <Row key={r.id} title={`Report: ${r.data.merchant}`} leading={<BrandBadge name={String(r.data.merchant)} kind="merchant" brands={ctx.brands} showName={false} />} sub={`${r.data.reason} · ${r.data.title}${r.data.note ? ` · ${r.data.note}` : ""}`}
            right={(
              <span className="flex gap-2">
                <button type="button" className={btnGhost} onClick={() => {
                  // Expire the reported offer locally if it is an admin offer;
                  // catalogue offers are hidden via an expiry override record.
                  const target = ctx.adminOffers.find((o) => o.id === r.data.offerId);
                  if (target) ctx.save("adminOffer", target.id, { ...target.data, validTill: "2000-01-01", status: "expired" });
                  ctx.save("report", r.id, { ...r.data, status: "actioned" });
                  ctx.toast(target ? "Offer expired" : "Report actioned — catalogue fix needs a data update");
                }}>Expire offer</button>
                <button type="button" className={btnGhost} onClick={() => ctx.save("report", r.id, { ...r.data, status: "dismissed" })}>Dismiss</button>
              </span>
            )} />
        ))}
        {pendingSuggestions.map((r) => (
          <Row key={r.id} title={`Suggestion: ${r.data.merchant}`} leading={<BrandBadge name={String(r.data.merchant)} kind="merchant" brands={ctx.brands} showName={false} />} sub={`${r.data.title} · ${r.data.bank} · ${r.data.sourceUrl}`}
            right={(
              <span className="flex gap-2">
                <button type="button" className={btnGhost} onClick={() => {
                  ctx.save("adminOffer", uid("admin-offer"), {
                    merchant: r.data.merchant, title: r.data.title, category: "Other",
                    issuer: r.data.bank, terms: r.data.title, discountType: "percent", discountValue: 0,
                    minSpend: 0, maxBenefit: 0, code: "", validFrom: "", validTill: r.data.expiry ?? "",
                    sourceUrl: r.data.sourceUrl, sourceType: "bank", scope: "bank", timing: "",
                    emiOnly: false, verified: false, lastVerified: todayISO(), status: "active",
                  });
                  ctx.save("suggestion", r.id, { ...r.data, status: "approved" });
                  ctx.toast("Approved as Unverified — edit it to add terms and verify");
                }}>Approve</button>
                <button type="button" className={btnGhost} onClick={() => ctx.save("suggestion", r.id, { ...r.data, status: "rejected" })}>Reject</button>
              </span>
            )} />
        ))}
      </div>

      {(() => {
        const queue = ctx.allCatalogue.filter((o) => {
          const st = String(offerVerificationStatus(o)).toLowerCase();
          return !(st.includes("verif") && !st.includes("un") && !st.includes("review") && !st.includes("pending")) && !st.includes("expir");
        });
        const expired = ctx.allCatalogue.filter((o) => !isCatalogueLive(o));
        return (
          <>
            <h3 className="mt-5 font-bold text-[var(--text)]">Verification queue ({queue.length})</h3>
            <p className="mt-1 text-sm text-[var(--dim)]">
              Offers that are unverified or under review. Admin-added offers can be verified here;
              bundled catalogue entries need a data update in code. Reports and suggestions are in
              the review queue above.
            </p>
            {queue.length === 0 && <p className="py-2 text-sm text-[var(--dim)]">Everything live is verified.</p>}
            <div className="divide-y divide-[var(--border)]">
              {queue.map((o) => {
                const rec = ctx.adminOffers.find((r) => r.id === o.id);
                return (
                  <Row key={o.id} title={`${o.merchant} — ${o.title}`} leading={<BrandBadge name={o.merchant} kind="merchant" brands={ctx.brands} showName={false} />}
                    sub={`${o.issuer} · ${String(offerVerificationStatus(o))} · last verified ${o.lastVerified ? fmtDate(o.lastVerified) : "not stated"}`}
                    right={rec ? (
                      <span className="flex gap-2">
                        <button type="button" className={btnGhost} onClick={() => {
                          ctx.save("adminOffer", rec.id, { ...rec.data, verified: true, lastVerified: todayISO() });
                          ctx.toast("Offer marked verified");
                        }}>Approve / verify</button>
                        <button type="button" className={btnGhost} onClick={() => {
                          ctx.save("adminOffer", rec.id, { ...rec.data, validTill: "2000-01-01", status: "expired" });
                          ctx.toast("Offer rejected (expired)");
                        }}>Reject</button>
                      </span>
                    ) : <span className={`${chipCls} bg-[var(--surface2)] text-[var(--dim)]`}>Bundled catalogue</span>} />
                );
              })}
            </div>
            <h3 className="mt-5 font-bold text-[var(--text)]">Expired offers ({expired.length})</h3>
            {expired.length === 0 && <p className="py-2 text-sm text-[var(--dim)]">No expired offers in the catalogue.</p>}
            <div className="divide-y divide-[var(--border)]">
              {expired.slice(0, 20).map((o) => (
                <Row key={o.id} title={`${o.merchant} — ${o.title}`} leading={<BrandBadge name={o.merchant} kind="merchant" brands={ctx.brands} showName={false} />}
                  sub={`${o.issuer} · till ${o.validTill ? fmtDate(o.validTill) : "not stated"}`}
                  right={<span className={`${chipCls} bg-red-500/15 text-[var(--bad)]`}>Expired</span>} />
              ))}
            </div>
            {expired.length > 20 && <p className="py-2 text-xs text-[var(--dim)]">+{expired.length - 20} more expired offers.</p>}
          </>
        );
      })()}

      <h3 className="mt-5 font-bold text-[var(--text)]">Admin offers ({ctx.adminOffers.length})</h3>
      <div className="mt-2 flex flex-wrap gap-2">
        <button type="button" className={btnPrimary} onClick={() => { setEditing(null); setShowForm(true); }}><Plus size={16} /> Add offer</button>
        <label className={`${btnGhost} cursor-pointer`}>
          <Upload size={16} /> Import CSV/JSON
          <input type="file" accept=".csv,.json,application/json,text/csv" className="sr-only" aria-label="Import offers CSV or JSON"
            onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void importOffers(f); }} />
        </label>
        <button type="button" className={btnGhost} onClick={() => download("offers-catalogue.json",
          JSON.stringify(ctx.allCatalogue, null, 2), "application/json")}>
          <Download size={16} /> Export catalogue JSON
        </button>
      </div>
      {importMsg && <p className="mt-2 text-sm text-[var(--dim)]">{importMsg}</p>}
      <p className="mt-1 text-xs text-[var(--dim)]">CSV columns: merchant,title,category,issuer,discountType,discountValue,minSpend,maxBenefit,code,validFrom,validTill,sourceUrl,sourceType,scope,timing,emiOnly,verified</p>
      <div className="divide-y divide-[var(--border)]">
        {ctx.adminOffers.map((r) => (
          <Row key={r.id} title={`${r.data.merchant} — ${r.data.title}`} leading={<BrandBadge name={String(r.data.merchant)} kind="merchant" brands={ctx.brands} showName={false} />}
            sub={`${r.data.issuer} · ${r.data.verified ? `Verified ${fmtDate(r.data.lastVerified)}` : "Unverified"} · till ${r.data.validTill ? fmtDate(r.data.validTill) : "not stated"}`}
            right={(
              <span className="flex gap-2">
                <button type="button" className={btnGhost} onClick={() => ctx.save("adminOffer", r.id,
                  { ...r.data, verified: !r.data.verified, lastVerified: todayISO() })}>
                  {r.data.verified ? "Unverify" : "Verify"}
                </button>
                <button type="button" className={btnGhost} onClick={() => { setEditing(r); setShowForm(true); }}>Edit</button>
                <button type="button" className={btnGhost} onClick={() => ctx.save("adminOffer", r.id,
                  { ...r.data, validTill: "2000-01-01", status: "expired" })}>Expire</button>
                <button type="button" aria-label={`Delete ${r.data.merchant} admin offer`} className={btnGhost} onClick={() => ctx.remove(r)}><Trash2 size={16} /></button>
              </span>
            )} />
        ))}
        {ctx.adminOffers.length === 0 && <p className="py-2 text-sm text-[var(--dim)]">No admin-added offers yet. The built-in verified catalogue ships in code.</p>}
      </div>

      <AdminResearchCentre ctx={ctx} />

      <AdminBrandManager ctx={ctx} />

      <h3 className="mt-5 font-bold text-[var(--text)]">Card catalog</h3>
      <p className="text-sm text-[var(--dim)]">
        {CATALOG_BANKS.length} banks/issuers · {CARD_CATALOG.length} seed cards
        ({CARD_CATALOG.filter((c) => !c.placeholder).length} named credit + {CARD_CATALOG.filter((c) => c.placeholder).length} generic debit placeholders)
        {ctx.catalogCards.length > 0 ? ` · ${ctx.catalogCards.length} admin-added` : ""}.
      </p>
      <AdminCatalogForm ctx={ctx} />

      {showForm && (
        <Sheet title={editing ? "Edit admin offer" : "Add admin offer"} onClose={() => setShowForm(false)} wide>
          <AdminOfferForm ctx={ctx} rec={editing ?? undefined} onClose={() => setShowForm(false)} />
        </Sheet>
      )}
    </section>
  );
}

/** AI Research Centre (admin only). Local-first research state persisted in
 *  settings.researchState; shape mirrors supabase/migration-2026-12-research.sql
 *  so it can sync to offer_candidates/research_jobs/research_runs once the
 *  owner deploys the migration + Edge Function. Until then Muse scheduled
 *  jobs run cycles and push verified catalogue updates — statuses below say
 *  so truthfully; nothing here claims a server job ran. */
const INITIAL_RESEARCH_RUN = {
  id: "run-2026-12-19-initial", startedAt: "2026-12-19T02:58:00+05:30",
  finishedAt: "2026-12-19T03:30:00+05:30", trigger: "initial-cycle (Muse research)",
  sourcesChecked: 18, discovered: 18, verified: 6, rejected: 5,
  duplicatesPrevented: 0, updated: 6, errors: [] as string[],
  summary: "13 new offers verified on official pages; 6 published to catalogue (schema-safe), 7 slab/product-wise + 5 incomplete held in queue. See docs/RESEARCH_LOG.md.",
};
const INITIAL_CANDIDATES: [string, string, string, string][] = [
  // merchant, issuer, title, sourceUrl — verified on official page but held:
  // slab/product-wise terms or missing fields the schema cannot state honestly yet.
  ["Apple", "ICICI Bank", "Instant cashback up to ₹15,000 (product-wise slabs) — held: slab schema needed", "https://www.icicibank.com/campaigns/bonanza/assets/images/Terms_and_Conditions.pdf"],
  ["Google Pixel", "ICICI Bank", "Instant discount up to ₹10,000 (product-wise slabs) — held: slab schema needed", "https://www.icicibank.com/campaigns/bonanza/assets/images/Terms_and_Conditions.pdf"],
  ["OnePlus", "ICICI Bank", "Up to ₹4,000 instant discount — held: min spend not stated, up-to flat would over-claim", "https://www.icicibank.com/campaigns/bonanza/assets/images/Terms_and_Conditions.pdf"],
  ["PhoneWale Ltd", "SBI Card", "Up to ₹8,500 instant discount (slabs) — held: slab schema needed", "https://www.sbicard.com/en/personal/offer/phonewale-dec26.page"],
  ["Bajaj Electronics", "SBI Card", "Up to ₹20,000 EMI instant discount (slabs) — held: slab schema needed", "https://www.sbicard.com/en/personal/offer/bajaj-electronics-dec26.page"],
  ["Big C Mobiles", "SBI Card", "Up to ₹10,000 instant discount (slabs) — held: slab schema needed", "https://www.sbicard.com/en/personal/offer/big-c-mobiles-dec26.page"],
  ["Apple", "Axis Bank", "Instant cashback up to ₹15,000 (product-wise) — held: slab schema needed", "https://www.axis.bank.in/docs/default-source/default-document-library/terms-and-conditions-for-apple-offer-on-axis-bank-cards.pdf"],
  ["ixigo", "Kotak Mahindra Bank", "EMI cashback up to ₹5,000 — held: %/slabs/min spend not in official T&C extract", "https://www.kotak.bank.in/en/offers/offers-app.html"],
  ["Yatra", "Kotak Mahindra Bank", "EMI instant discount up to ₹7,000 — held: %/slabs/min spend not confirmed", "https://www.kotak.bank.in/en/offers/offers-app.html"],
  ["Tata CLiQ Fashion", "HDFC Bank", "12% instant discount, MOV ₹3,000 — held: max cap/code/frequency unconfirmed", "https://www.hdfc.bank.in/ps/offers/tata-cliq-fashion-12-instant-discount-on-mov-of-rs-3000-1005352"],
  ["Amazon", "HDFC Bank", "EASYEMI instant discount up to ₹3,500 — held: %/min spend/tenure unconfirmed", "https://www.hdfc.bank.in/ps/offers/retail-stores/amazon"],
  ["Tata CLiQ", "Kotak Mahindra Bank", "12.5% instant discount — held: listing truncated, Fashion/Luxury split unclear", "https://www.kotak.bank.in/en/offers/offers-app.html"],
];
function seededResearchState(): ResearchState {
  const base = emptyResearchState();
  return {
    ...base,
    candidates: INITIAL_CANDIDATES.map(([merchant, issuer, title, sourceUrl]) =>
      normaliseCandidate({
        merchant, issuer, title, sourceUrl, status: "pending-verification",
        evidence: "Verified on official page 2026-12-19; held for schema/missing-field reasons — see docs/RESEARCH_LOG.md.",
        confidence: 0.8, discoveredAt: "2026-12-19T03:00:00+05:30",
      }, "2026-12-19T03:00:00+05:30")),
    runs: [INITIAL_RESEARCH_RUN],
    banksResearched: ["HDFC Bank", "ICICI Bank", "Axis Bank", "SBI Card", "Kotak Mahindra Bank"],
    merchantsResearched: ["Amazon", "Flipkart", "Myntra", "AJIO", "Tata CLiQ", "Nykaa", "Pepperfry", "Yatra", "Air India"],
    lastRunAt: INITIAL_RESEARCH_RUN.finishedAt,
  };
}

function AdminResearchCentre({ ctx }: { ctx: AppCtx }) {
  const stored = ctx.settings.researchState;
  const state: ResearchState = stored ? normaliseResearchState(stored) : seededResearchState();
  const [bankTarget, setBankTarget] = useState("HDFC Bank");
  const [merchantTarget, setMerchantTarget] = useState("Amazon");
  const [evidenceId, setEvidenceId] = useState<string | null>(null);
  const save = (next: ResearchState) => ctx.patchSettings({ researchState: next });
  const stats = researchStats(state);
  const liveVerified = ctx.allCatalogue.filter((o) => o.verified && isCatalogueLive(o)).length;
  const quality = qualityAudit(ctx.allCatalogue, todayISO());
  const nextRun = state.paused ? null
    : nextRunISO(state.lastRunAt, state.schedule.discoveryHours, new Date().toISOString());
  const queue = (kind: ResearchJob["kind"], target: string, note: string) => {
    if (state.paused) { ctx.toast(ctx.t("researchPausedNote")); return; }
    const job: ResearchJob = {
      id: uid("job"), kind, target, status: "queued",
      queuedAt: new Date().toISOString(), note,
    };
    save({ ...state, jobs: [job, ...state.jobs].slice(0, 50) });
    ctx.toast(`Queued: ${kind}${target ? ` — ${target}` : ""}. Muse scheduled cycle / Edge Function will run it; nothing is published unverified.`);
  };
  const review = (c: OfferCandidate, approve: boolean) => {
    if (!approve) {
      save({ ...state, candidates: state.candidates.map((x) => x.id === c.id
        ? { ...x, status: "rejected" as const, rejectionReason: "Rejected in Research Centre" } : x) });
      ctx.toast("Candidate rejected — kept in history, never published");
      return;
    }
    const v = validateCandidate(c, { forPublish: true, today: todayISO() });
    if (!v.ok) { ctx.toast(`Cannot publish yet: ${v.errors.join("; ")}`); return; }
    const verified = transition(c, "verified", todayISO());
    ctx.save("adminOffer", uid("admin-offer"), candidateToAdminOffer(verified));
    save({ ...state, candidates: state.candidates.map((x) => x.id === c.id ? verified : x) });
    ctx.toast("Verified offer published to catalogue");
  };
  const statTiles: [string, number][] = [
    ["Discovered", stats.discovered],
    [ctx.t("researchVerifiedLive"), liveVerified],
    [ctx.t("researchAwaiting"), stats.awaiting],
    ["Needs recheck", stats.needsRecheck],
    ["Expired", stats.expired + ctx.allCatalogue.filter((o) => !isCatalogueLive(o)).length],
    ["Rejected", stats.rejected],
    [ctx.t("researchDuplicates"), stats.duplicatesPrevented],
    ["Banks researched", stats.banksResearched],
    ["Merchants researched", stats.merchantsResearched],
    ["Quality issues", quality.length],
  ];
  return (
    <div className="mt-6 border-t border-[var(--border)] pt-5">
      <h3 className="flex items-center gap-2 font-bold text-[var(--text)]">
        <Sparkles size={18} className="text-[var(--accent)]" /> {ctx.t("researchCentre")}
      </h3>
      <p className="mt-1 text-sm text-[var(--dim)]">
        Accuracy first: candidates publish only after official-source verification.
        Research cycles run via Muse scheduled jobs today; the Supabase Edge Function
        (<span className="font-mono text-xs">supabase/functions/offer-research</span>) is ready
        for owner deploy — server jobs are <strong>not</strong> claimed running until then.
      </p>
      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-5">
        {statTiles.map(([label, value]) => (
          <div key={label} className="rounded-xl border border-[var(--border)] bg-[var(--surface2)] p-3">
            <div className="text-xl font-bold tabular-nums text-[var(--text)]">{value}</div>
            <div className="text-xs text-[var(--dim)]">{label}</div>
          </div>
        ))}
      </div>
      <p className="mt-2 text-xs text-[var(--dim)]">
        {ctx.t("researchLastRun")}: {state.lastRunAt ? new Date(state.lastRunAt).toLocaleString("en-IN") : "never"}
        {" · "}{ctx.t("researchNextRun")}: {nextRun ? new Date(nextRun).toLocaleString("en-IN") : "paused"}
        {" · "}Schedule: discovery {state.schedule.discoveryHours}h · priority banks {state.schedule.priorityBankHours}h
        · reverify {state.schedule.reverifyHours}h · quality audit {state.schedule.qualityAuditDays}d
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" className={btnPrimary} onClick={() => queue("discovery", "", "Manual start from Research Centre")}>
          {ctx.t("researchStartNow")}
        </button>
        <button type="button" className={btnGhost} onClick={() => {
          save({ ...state, paused: !state.paused });
          ctx.toast(state.paused ? "Scheduled research resumed" : ctx.t("researchPausedNote"));
        }}>{state.paused ? ctx.t("researchResume") : ctx.t("researchPause")}</button>
        <button type="button" className={btnGhost} onClick={() => {
          save({ ...state, candidates: state.candidates.map((c) =>
            c.status === "verified" ? { ...c, status: "needs-reverification" as const } : c) });
          queue("reverify", "", "Reverify all active offers");
        }}>{ctx.t("researchReverifyAll")}</button>
      </div>
      <div className="mt-3 flex flex-wrap items-end gap-2">
        <Field label={ctx.t("researchBank")}>
          <select aria-label={ctx.t("researchBank")} className={inputCls} value={bankTarget}
            onChange={(e) => setBankTarget(e.target.value)}>
            {SOURCE_DIRECTORY.filter((s) => s.kind === "bank").map((s) =>
              <option key={s.id} value={s.name}>{s.name}</option>)}
          </select>
        </Field>
        <button type="button" className={btnGhost} onClick={() => queue("bank", bankTarget, "Targeted bank research")}>
          {ctx.t("researchQueue")}
        </button>
        <Field label={ctx.t("researchMerchant")}>
          <select aria-label={ctx.t("researchMerchant")} className={inputCls} value={merchantTarget}
            onChange={(e) => setMerchantTarget(e.target.value)}>
            {SOURCE_DIRECTORY.filter((s) => s.kind === "merchant" || s.kind === "platform").map((s) =>
              <option key={s.id} value={s.name}>{s.name}</option>)}
          </select>
        </Field>
        <button type="button" className={btnGhost} onClick={() => queue("merchant", merchantTarget, "Targeted merchant research")}>
          {ctx.t("researchQueue")}
        </button>
      </div>
      <div className="mt-4 grid gap-2 sm:grid-cols-2">
        {RESEARCH_CAPABILITIES.map((cap) => (
          <div key={cap.id} className="rounded-xl border border-[var(--border)] p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-[var(--text)]">{cap.name}</span>
              <span className={`${chipCls} ${state.paused ? "bg-[var(--surface2)] text-[var(--dim)]" : "bg-[var(--good)]/10 text-[var(--good)]"}`}>
                {state.paused ? "Paused" : "Scheduled (Muse)"}
              </span>
            </div>
            <p className="mt-1 text-xs text-[var(--dim)]">{cap.role}</p>
          </div>
        ))}
      </div>
      {state.jobs.length > 0 && (
        <>
          <h4 className="mt-4 font-semibold text-[var(--text)]">Job queue ({state.jobs.length})</h4>
          <div className="divide-y divide-[var(--border)]">
            {state.jobs.slice(0, 10).map((j) => (
              <Row key={j.id} title={`${j.kind}${j.target ? ` — ${j.target}` : ""}`}
                sub={`${j.status} · queued ${new Date(j.queuedAt).toLocaleString("en-IN")} · ${j.note}`} />
            ))}
          </div>
        </>
      )}
      <h4 className="mt-4 font-semibold text-[var(--text)]">
        {ctx.t("researchAwaiting")} ({stats.awaiting})
      </h4>
      {stats.awaiting === 0 && <p className="py-2 text-sm text-[var(--dim)]">Queue is clear.</p>}
      <div className="divide-y divide-[var(--border)]">
        {state.candidates.filter((c) => ["discovered", "researching", "pending-verification", "needs-reverification"].includes(c.status)).map((c) => (
          <div key={c.id} className="py-2">
            <Row title={`${c.merchant} — ${c.title}`}
              leading={<BrandBadge name={c.merchant} kind="merchant" brands={ctx.brands} showName={false} />}
              sub={`${c.issuer} · ${c.status} · confidence ${Math.round(c.confidence * 100)}%`}
              right={(
                <span className="flex flex-wrap gap-2">
                  <button type="button" className={btnGhost}
                    onClick={() => setEvidenceId(evidenceId === c.id ? null : c.id)}>
                    {ctx.t("researchEvidence")}
                  </button>
                  <button type="button" className={btnGhost} onClick={() => review(c, true)}>{ctx.t("researchApprove")}</button>
                  <button type="button" className={btnGhost} onClick={() => review(c, false)}>{ctx.t("researchReject")}</button>
                </span>
              )} />
            {evidenceId === c.id && (
              <div className="ml-2 mt-1 rounded-xl bg-[var(--surface2)] p-3 text-xs text-[var(--dim)]">
                <p>{c.evidence || "No evidence recorded."}</p>
                {c.sourceUrl && <a className="mt-1 inline-flex items-center gap-1 text-[var(--accent)] underline"
                  href={c.sourceUrl} target="_blank" rel="noreferrer">
                  Official source <ExternalLink size={14} /></a>}
                <p className="mt-1">Publish gate: {validateCandidate(c, { forPublish: true, today: todayISO() }).errors.join("; ") || "passes"}</p>
              </div>
            )}
          </div>
        ))}
      </div>
      {(() => {
        const cov = coverageMap(ctx.allCatalogue, todayISO());
        const autoQueue = generateResearchQueue(ctx.allCatalogue, todayISO(), { limit: 10, existing: state.jobs });
        const backlog = improvementBacklog(ctx.allCatalogue, todayISO());
        const budget = budgetSnapshot(state, todayISO());
        const history = state.history ?? [];
        return (<>
          <h4 className="mt-4 font-semibold text-[var(--text)]">Priority queue (auto-generated from coverage gaps)</h4>
          <p className="text-xs text-[var(--dim)]">Scored by source importance, expiry proximity, popularity, coverage gap, missing data, value and staleness. Queueing is local until the Edge Function is deployed — server execution is not claimed.</p>
          <div className="divide-y divide-[var(--border)]">
            {autoQueue.map((j) => (
              <Row key={j.id} title={`${j.score} · ${j.band} — ${j.kind}: ${j.target || "all"}`}
                sub={j.note}
                right={<button type="button" className={btnGhost} onClick={() => queue(j.kind, j.target, j.note)}>{ctx.t("researchQueue")}</button>} />
            ))}
            {autoQueue.length === 0 && <p className="py-2 text-sm text-[var(--dim)]">No gaps above threshold.</p>}
          </div>
          <h4 className="mt-4 font-semibold text-[var(--text)]">Coverage map</h4>
          <p className="text-xs text-[var(--dim)]">
            Zero-coverage sources ({cov.zeroCoverageSources.length}): {cov.zeroCoverageSources.join(", ") || "none"}
            {" · "}Thin categories: {cov.thinCategories.join(", ") || "none"}
          </p>
          <div className="mt-2 grid gap-2 sm:grid-cols-3">
            {([["Banks / networks", cov.banks], ["Merchants", cov.merchants], ["Categories", cov.categories]] as const).map(([label, rows]) => (
              <div key={label} className="rounded-xl border border-[var(--border)] p-3">
                <div className="text-xs font-semibold uppercase tracking-wide text-[var(--dim)]">{label}</div>
                {rows.slice(0, 6).map((r) => (
                  <div key={r.name} className="flex justify-between py-0.5 text-xs">
                    <span className="text-[var(--text)]">{r.name}</span>
                    <span className={`tabular-nums ${r.gap ? "text-[var(--bad,#e11d48)]" : "text-[var(--dim)]"}`}>{r.live} live</span>
                  </div>
                ))}
              </div>
            ))}
          </div>
          <h4 className="mt-4 font-semibold text-[var(--text)]">Quality backlog (ranked)</h4>
          <div className="divide-y divide-[var(--border)]">
            {backlog.map((b) => (
              <Row key={b.title} title={`${b.severity} — ${b.title} (${b.count})`} sub={`${b.impact}. ${b.action}`} />
            ))}
            {backlog.length === 0 && <p className="py-2 text-sm text-[var(--dim)]">No backlog items.</p>}
          </div>
          <h4 className="mt-4 font-semibold text-[var(--text)]">Budget &amp; usage</h4>
          <p className="text-xs text-[var(--dim)]">
            Searches today (local runs): {budget.searchesUsedToday} · per-cycle cap {budget.maxSearchesPerCycle}
            {" · "}per-domain/hour {budget.perDomainPerHour} · cycle cap {budget.maxCycleMinutes} min
            {" · "}runs today {budget.runsToday} · failed runs {budget.failedRuns}
            {" · "}{budget.paused ? "paused" : "active"}. Server usage appears here only after the
            Edge Function is deployed and research_runs rows exist.
          </p>
          <h4 className="mt-4 font-semibold text-[var(--text)]">Change history ({history.length})</h4>
          {history.length === 0 && <p className="py-2 text-sm text-[var(--dim)]">No versioned changes recorded yet — material changes will appear here with field-level diffs and review flags.</p>}
          <div className="divide-y divide-[var(--border)]">
            {history.slice(0, 10).map((h, i) => (
              <Row key={`${h.offerId}-${h.version}-${i}`}
                title={`${h.offerId} v${h.version} — ${h.summary}`}
                sub={`${new Date(h.changedAt).toLocaleString("en-IN")} · ${h.actor}${h.requiresReview ? " · REQUIRES REVIEW" : ""} · ${h.changes.map((c) => `${c.field}: ${String(c.from)} → ${String(c.to)}`).join("; ")}`} />
            ))}
          </div>
        </>);
      })()}
      <h4 className="mt-4 font-semibold text-[var(--text)]">{ctx.t("researchHistory")}</h4>
      {state.runs.length === 0 && <p className="py-2 text-sm text-[var(--dim)]">No research runs recorded yet.</p>}
      <div className="divide-y divide-[var(--border)]">
        {state.runs.map((r) => (
          <Row key={r.id} title={r.trigger}
            sub={`${new Date(r.startedAt).toLocaleString("en-IN")} · sources ${r.sourcesChecked} · discovered ${r.discovered} · verified ${r.verified} · rejected ${r.rejected} · duplicates prevented ${r.duplicatesPrevented}${r.errors.length ? ` · errors: ${r.errors.join("; ")}` : ""} — ${r.summary}`} />
        ))}
      </div>
    </div>
  );
}

/** Admin brand registry: add/edit/deactivate brands, aliases, colours,
 *  licensed logo URL, sticker preview. Overrides persist in settings
 *  (local + settings sync; shape is Supabase-ready — see BRAND_SYSTEM.md).
 *  Only reachable inside the unlocked admin panel. */
function AdminBrandManager({ ctx }: { ctx: AppCtx }) {
  const [query, setQuery] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState({ name: "", aliases: "", category: "Shopping & Electronics", colour: "#8a8a84", logoUrl: "", active: true });
  const overrides: BrandOverride[] = Array.isArray(ctx.settings.brandOverrides) ? ctx.settings.brandOverrides : [];
  const saveOverrides = (next: BrandOverride[]) => ctx.patchSettings({ brandOverrides: next });
  const list = ctx.brands.filter((b) =>
    !query.trim() || `${b.brandName} ${b.aliases.join(" ")} ${b.category} ${b.kind}`.toLowerCase().includes(query.trim().toLowerCase()));
  const startEdit = (b: BrandEntry) => {
    setEditingId(b.brandId);
    setForm({
      name: b.brandName, aliases: b.aliases.join(", "), category: b.category,
      colour: b.brandColour, logoUrl: b.logoUrl ?? "", active: b.active,
    });
  };
  const submit = () => {
    const name = form.name.trim();
    if (!name) { ctx.toast("Brand name is required"); return; }
    if (form.logoUrl.trim() && !/^https:\/\//.test(form.logoUrl.trim())) {
      ctx.toast("Licensed logo URL must start with https://"); return;
    }
    const aliases = form.aliases.split(",").map((a) => a.trim()).filter(Boolean);
    if (editingId) {
      const existing = ctx.brands.find((b) => b.brandId === editingId);
      const isCustom = overrides.some((o) => o.brandId === editingId && o.custom);
      const patch: BrandOverride = {
        brandId: editingId, aliases, category: form.category,
        brandColour: form.colour, logoUrl: form.logoUrl.trim(), active: form.active,
        ...(isCustom && existing ? {
          custom: { ...existing, brandName: name, displayName: name, aliases, category: form.category, brandColour: form.colour, active: form.active },
        } : {}),
      };
      saveOverrides([...overrides.filter((o) => o.brandId !== editingId), patch]);
      ctx.toast(`Brand updated: ${name}`);
    } else {
      const brandId = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || uid("brand");
      if (ctx.brands.some((b) => b.brandId === brandId)) { ctx.toast("That brand already exists — edit it instead"); return; }
      const custom: BrandEntry = {
        brandId, brandName: name, displayName: name, aliases, kind: "merchant",
        category: form.category, officialWebsite: "", brandColour: form.colour,
        secondaryColour: "#14120c",
        fallbackInitials: name.split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase(),
        active: form.active,
      };
      saveOverrides([...overrides, { brandId, custom, logoUrl: form.logoUrl.trim() || undefined }]);
      ctx.toast(`Brand added: ${name}`);
    }
    setEditingId(null);
    setForm({ name: "", aliases: "", category: "Shopping & Electronics", colour: "#8a8a84", logoUrl: "", active: true });
  };
  const previewBrand: BrandEntry = {
    brandId: "preview", brandName: form.name.trim() || "Your Brand",
    displayName: form.name.trim() || "Your Brand", aliases: [], kind: "merchant",
    category: form.category, officialWebsite: "", brandColour: form.colour,
    secondaryColour: "#14120c", fallbackInitials: "YB",
    logoUrl: /^https:\/\//.test(form.logoUrl.trim()) ? form.logoUrl.trim() : undefined,
    active: form.active,
  };
  return (
    <div aria-label={ctx.t("brandRegistry")}>
      <h3 className="mt-5 font-bold text-[var(--text)]">
        {ctx.t("brandRegistry")} ({ctx.brands.length})
      </h3>
      <p className="mt-1 text-sm text-[var(--dim)]">{ctx.t("brandLicenceNote")}</p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <Field label={ctx.t("brandName")}>
          <input aria-label={ctx.t("brandName")} className={inputCls} value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Decathlon" />
        </Field>
        <Field label={ctx.t("brandAliases")}>
          <input aria-label={ctx.t("brandAliases")} className={inputCls} value={form.aliases}
            onChange={(e) => setForm({ ...form, aliases: e.target.value })} placeholder="decathlon india, decathlon store" />
        </Field>
        <Field label={ctx.t("brandCategory")}>
          <input aria-label={ctx.t("brandCategory")} className={inputCls} value={form.category}
            onChange={(e) => setForm({ ...form, category: e.target.value })} />
        </Field>
        <Field label={ctx.t("brandColour")}>
          <span className="flex items-center gap-2">
            <input aria-label={ctx.t("brandColour")} type="color" className="h-11 w-14 shrink-0 rounded-xl border border-[var(--border)] bg-transparent"
              value={/^#[0-9a-fA-F]{6}$/.test(form.colour) ? form.colour : "#8a8a84"}
              onChange={(e) => setForm({ ...form, colour: e.target.value })} />
            <input aria-label={`${ctx.t("brandColour")} hex`} className={inputCls} value={form.colour}
              onChange={(e) => setForm({ ...form, colour: e.target.value })} />
          </span>
        </Field>
        <Field label={ctx.t("brandLogoUrl")}>
          <input aria-label={ctx.t("brandLogoUrl")} className={inputCls} value={form.logoUrl}
            onChange={(e) => setForm({ ...form, logoUrl: e.target.value })} placeholder="https://… (licensed asset only)" />
        </Field>
        <div className="flex items-end gap-3 pb-1">
          <label className="flex items-center gap-2 text-sm font-medium text-[var(--text)]">
            <input type="checkbox" className="h-5 w-5 accent-[var(--accent)]" checked={form.active}
              onChange={(e) => setForm({ ...form, active: e.target.checked })} />
            {ctx.t("brandActive")}
          </label>
          <button type="button" className={btnPrimary} onClick={submit}>
            <Plus size={16} /> {editingId ? ctx.t("save") : ctx.t("addBrand")}
          </button>
          {editingId && (
            <button type="button" className={btnGhost} onClick={() => setEditingId(null)}>Cancel</button>
          )}
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-3" aria-label={ctx.t("brandPreview")}>
        <span className="text-xs font-semibold uppercase tracking-wide text-[var(--dim)]">{ctx.t("brandPreview")}</span>
        <BrandSticker brand={previewBrand} size="lg" />
        <BrandOfferCard merchant={previewBrand.brandName} headline="10% instant discount (preview)"
          discountLabel="10% OFF" bank="HDFC Bank" verificationLabel={ctx.t("verified")} verified
          brands={[...ctx.brands, previewBrand]} className="w-[280px]" />
      </div>
      <div className="relative mt-4">
        <Search size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--dim)]" />
        <input aria-label={ctx.t("searchBrands")} className={`${inputCls} pl-10`} placeholder={ctx.t("searchBrands")}
          value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>
      <div className="max-h-[420px] divide-y divide-[var(--border)] overflow-y-auto">
        {list.map((b) => (
          <Row key={b.brandId} title={b.brandName}
            sub={`${b.kind} · ${b.category} · ${b.aliases.join(", ") || "no aliases"}${b.active ? "" : " · inactive"}`}
            leading={b.kind === "network"
              ? <NetworkLogo brand={b} size="sm" />
              : <BrandBadge brand={b} showName={false} />}
            right={(
              <span className="flex gap-2">
                <button type="button" className={btnGhost} onClick={() => startEdit(b)}>Edit</button>
                <button type="button" className={btnGhost} aria-pressed={b.active}
                  onClick={() => {
                    saveOverrides([...overrides.filter((o) => o.brandId !== b.brandId),
                      { ...(overrides.find((o) => o.brandId === b.brandId) ?? { brandId: b.brandId }), active: !b.active }]);
                    ctx.toast(`${b.brandName} ${b.active ? "deactivated" : "activated"}`);
                  }}>
                  {b.active ? "Deactivate" : "Activate"}
                </button>
              </span>
            )} />
        ))}
        {list.length === 0 && <p className="py-2 text-sm text-[var(--dim)]">No brands match that search.</p>}
      </div>
    </div>
  );
}

function AdminCatalogForm({ ctx }: { ctx: AppCtx }) {
  const [bank, setBank] = useState(CATALOG_BANKS[0]?.name ?? "");
  const [name, setName] = useState("");
  const [type, setType] = useState("Credit");
  const [network, setNetwork] = useState("Visa");
  return (
    <form className="mt-3 grid gap-3 sm:grid-cols-4" onSubmit={(e) => {
      e.preventDefault();
      if (!name.trim()) return;
      ctx.save("catalogCard", uid("catalog-card"), {
        bank, name: name.trim(), type, networks: [network], tier: "Custom", rewardType: "Reward points",
      });
      setName(""); ctx.toast("Catalog card added — it now appears in Add card");
    }}>
      <Field label="Bank">
        <select aria-label="Catalog bank" className={inputCls} value={bank} onChange={(e) => setBank(e.target.value)}>
          {CATALOG_BANKS.map((b) => <option key={b.name}>{b.name}</option>)}
        </select>
      </Field>
      <Field label="Card name"><input aria-label="Catalog card name" className={inputCls} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Regalia" /></Field>
      <Field label="Type">
        <select aria-label="Catalog card type" className={inputCls} value={type} onChange={(e) => setType(e.target.value)}>
          <option>Credit</option><option>Debit</option>
        </select>
      </Field>
      <div className="flex items-end gap-2">
        <Field label="Network">
          <select aria-label="Catalog network" className={inputCls} value={network} onChange={(e) => setNetwork(e.target.value)}>
            {["Visa", "Mastercard", "RuPay", "Amex", "Diners"].map((n) => <option key={n}>{n}</option>)}
          </select>
        </Field>
        <button type="submit" className={btnGhost}>Add</button>
      </div>
    </form>
  );
}

function AdminOfferForm({ ctx, rec, onClose }: { ctx: AppCtx; rec?: Rec; onClose: () => void }) {
  const d = rec?.data ?? {};
  const [verified, setVerified] = useState<boolean>(!!d.verified);
  const [emiOnly, setEmiOnly] = useState<boolean>(!!d.emiOnly);
  return (
    <GenericForm submitLabel={rec ? "Save offer" : "Add offer"}
      initial={{
        merchant: d.merchant ?? "", title: d.title ?? "", category: d.category ?? "Shopping",
        issuer: d.issuer ?? "", discountType: d.discountType ?? "percent",
        discountValue: d.discountValue ?? 10, minSpend: d.minSpend ?? 0, maxBenefit: d.maxBenefit ?? 0,
        code: d.code ?? "", validFrom: d.validFrom ?? "", validTill: d.validTill ?? "",
        sourceUrl: d.sourceUrl ?? "", sourceType: d.sourceType ?? "bank", scope: d.scope ?? "bank",
        timing: d.timing ?? "", terms: d.terms ?? "", eligibleCards: d.eligibleCards ?? "",
      }}
      fields={[
        { key: "merchant", label: "Merchant" },
        { key: "category", label: "Category", options: CATEGORIES },
        { key: "title", label: "Offer title" },
        { key: "issuer", label: "Bank / network / platform" },
        { key: "discountType", label: "Discount type", options: ["percent", "flat", "cashbackPercent", "cashbackFlat", "bogo", "waiverPercent"] },
        { key: "discountValue", label: "Discount value", type: "number", optional: true, step: "0.1" },
        { key: "minSpend", label: "Min spend (0 = none)", type: "number", optional: true },
        { key: "maxBenefit", label: "Max benefit (0 = no cap)", type: "number", optional: true },
        { key: "code", label: "Promo code", optional: true },
        { key: "validFrom", label: "Valid from", type: "date", optional: true },
        { key: "validTill", label: "Valid till", type: "date", optional: true },
        { key: "sourceUrl", label: "Official source link" },
        { key: "sourceType", label: "Source type", options: ["bank", "network", "merchant", "platform", "upi"] },
        { key: "scope", label: "Applies to", options: ["bank", "card", "network"] },
        { key: "timing", label: "Days / timing", optional: true, placeholder: "e.g. Weekends only" },
        { key: "eligibleCards", label: "Eligible cards", optional: true },
        { key: "terms", label: "Terms", optional: true },
      ]}
      extra={(
        <div className="flex flex-wrap gap-4">
          <label className="flex items-center gap-2 text-sm font-medium text-[var(--text)]">
            <input type="checkbox" className="h-5 w-5 accent-[var(--accent)]" checked={verified} onChange={(e) => setVerified(e.target.checked)} />
            Verified against official source today
          </label>
          <label className="flex items-center gap-2 text-sm font-medium text-[var(--text)]">
            <input type="checkbox" className="h-5 w-5 accent-[var(--accent)]" checked={emiOnly} onChange={(e) => setEmiOnly(e.target.checked)} />
            EMI only
          </label>
        </div>
      )}
      onSubmit={(v) => {
        if (!/^https:\/\//.test(String(v.sourceUrl))) return "Official source link must start with https://";
        if (v.validFrom && v.validTill && v.validTill < v.validFrom) return "Valid-till is before valid-from.";
        ctx.save("adminOffer", rec?.id ?? uid("admin-offer"), {
          ...d, ...v, verified, emiOnly, status: "active",
          lastVerified: verified ? todayISO() : (d.lastVerified ?? todayISO()),
          matchBanks: [String(v.issuer).toLowerCase().split(" ")[0] ?? ""],
          matchNetworks: v.scope === "network" ? [String(v.issuer)] : [],
        });
        ctx.toast(rec ? "Admin offer updated" : "Admin offer added");
        onClose(); return null;
      }} />
  );
}
