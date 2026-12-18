// ============================================================================
// VERIFIED REAL-OFFER CATALOGUE
// ----------------------------------------------------------------------------
// Every offer below was read on an official bank / card-network / merchant
// offer page on 18 Dec 2026 (see `sourceUrl` + `lastVerified` on each entry).
// Nothing here is invented: where the official page did not state a code,
// cap, minimum spend or date, the field is null / empty and the UI says so.
// Offers are curated, NOT live-fetched — banks can change or withdraw them,
// so the app always links to the official page to re-check before paying.
// Expired offers are hidden by date logic at runtime (see `isCatalogueLive`).
// ============================================================================

export type DiscountType =
  | "percent"        // % off, optionally capped by maxBenefit
  | "flat"           // flat ₹ off
  | "cashbackPercent"
  | "cashbackFlat"
  | "bogo"           // buy-one-get-one (value depends on ticket price)
  | "waiverPercent"; // e.g. fuel surcharge waiver

/**
 * Verification lifecycle (spec §11). "verified" requires an official source
 * + a last-verified date; expiry is always derived from validTill so an
 * offer can never stay "verified" past its end date.
 */
export type VerificationStatus =
  | "verified" | "unverified" | "expired" | "under-review" | "source-changed";

export interface CatalogueOffer {
  id: string;
  merchant: string;
  category: string;
  title: string;
  /** Full human-readable terms exactly as verified (tiers, exclusions…). */
  terms: string;
  issuer: string;
  /** Bank-name keywords used to match the user's own cards. */
  matchBanks: string[];
  /** Card networks that qualify (empty = network not restricted). */
  matchNetworks: string[];
  eligibleCards: string;
  discountType: DiscountType;
  discountValue: number;
  /** True when the official wording is "up to X%" — savings are a ceiling. */
  upTo: boolean;
  minSpend: number | null;
  maxBenefit: number | null;
  code: string;
  validFrom: string | null; // ISO yyyy-mm-dd, null = not stated on source
  validTill: string | null; // ISO yyyy-mm-dd, null = not stated on source
  emiOnly: boolean;
  /** card = specific card(s) only, bank = bank-wide, network = network-wide. */
  scope: "card" | "bank" | "network";
  /** When set, the user's card name must contain one of these (lowercase). */
  matchCardKeywords?: string[];
  sourceType: "bank" | "network" | "merchant" | "platform" | "upi";
  /** Days/timing restriction if stated, else "". */
  timing: string;
  /** false = shown with an "Unverified" label (admin/user-submitted). */
  verified: boolean;
  sourceUrl: string;
  lastVerified: string; // ISO yyyy-mm-dd
  /**
   * Optional explicit verification lifecycle. Absent on the bundled
   * verified catalogue (derived as "verified" from sourceUrl +
   * lastVerified); admin/user-submitted offers may carry
   * "unverified" / "under-review" / "source-changed". Expiry still wins:
   * see offerVerificationStatus.
   */
  status?: VerificationStatus;
  /** Optional channel restriction when the source states one. */
  channel?: "online" | "offline" | "any";
  onlineOnly?: boolean;
  offlineOnly?: boolean;
}

export const CATALOGUE_VERIFIED_ON = "2026-12-18";

/**
 * Latest lastVerified date across a catalogue (ISO yyyy-mm-dd). Banners must
 * use this instead of CATALOGUE_VERIFIED_ON so newly verified offers never
 * leave the header date stale. Falls back to the seed date when empty.
 */
export function latestCatalogueVerifiedOn(
  offers: readonly { lastVerified?: string }[] = CATALOGUE,
): string {
  const dates = offers
    .map((o) => o.lastVerified ?? "")
    .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))
    .sort();
  return dates.length ? dates[dates.length - 1]! : CATALOGUE_VERIFIED_ON;
}

export const CATALOGUE: CatalogueOffer[] = [
  {
    id: "hdfc-ajio-emi-dec26",
    merchant: "AJIO",
    category: "Shopping",
    title: "12% instant discount up to ₹1,000 (EMI)",
    terms: "12% instant discount on eligible HDFC Bank EasyEMI Credit Cards. Maximum discount ₹1,000, minimum order value ₹3,000. EMI transactions only.",
    issuer: "HDFC Bank",
    matchBanks: ["hdfc"],
    matchNetworks: [],
    eligibleCards: "HDFC Bank Credit Card / EasyEMI Credit Card (EMI only)",
    discountType: "percent", discountValue: 12, upTo: false,
    minSpend: 3000, maxBenefit: 1000, code: "",
    validFrom: "2026-12-01", validTill: "2026-12-31", emiOnly: true,
    scope: "bank", sourceType: "merchant", timing: "", verified: true,
    sourceUrl: "https://www.ajio.com/hdfc-emi-credit",
    lastVerified: CATALOGUE_VERIFIED_ON,
  },
  {
    id: "hdfc-airindia-emi-dec26",
    merchant: "Air India",
    category: "Travel",
    title: "Flat 12% instant discount (EMI) with code HDFCEMI",
    terms: "Flat 12% instant discount on HDFC Bank Credit Card EMI transactions (6 months & above). Domestic: up to ₹2,000 on min ₹5,000. International: up to ₹10,000 on min ₹25,000. Use promocode HDFCEMI.",
    issuer: "HDFC Bank",
    matchBanks: ["hdfc"],
    matchNetworks: [],
    eligibleCards: "HDFC Bank Credit Cards (EMI, 6 months & above)",
    discountType: "percent", discountValue: 12, upTo: false,
    minSpend: 5000, maxBenefit: 2000, code: "HDFCEMI",
    validFrom: "2026-12-02", validTill: "2026-12-31", emiOnly: true,
    scope: "bank", sourceType: "merchant", timing: "", verified: true,
    sourceUrl: "https://www.airindia.com/in/en/book/exclusive-deals/hdfc-bank-emi-offer.html",
    lastVerified: CATALOGUE_VERIFIED_ON,
  },
  {
    id: "hdfc-pixel-fuel-waiver",
    merchant: "Fuel stations",
    category: "Fuel",
    title: "1% fuel surcharge waiver (PIXEL Play)",
    terms: "1% fuel surcharge waiver on fuel transactions: minimum transaction ₹400, maximum transaction ₹5,000, maximum waiver ₹250 per statement cycle. Ongoing card benefit in the PIXEL Play T&Cs — no validity window stated on the source.",
    issuer: "HDFC Bank",
    matchBanks: ["hdfc"],
    matchNetworks: [],
    eligibleCards: "HDFC Bank PIXEL Play Credit Card",
    discountType: "waiverPercent", discountValue: 1, upTo: false,
    minSpend: 400, maxBenefit: 250, code: "",
    validFrom: null, validTill: null, emiOnly: false,
    scope: "card", matchCardKeywords: ["pixel"], sourceType: "bank", timing: "", verified: true,
    sourceUrl: "https://www.hdfc.bank.in/content/dam/hdfcbankpws/in/en/personal-banking/discover-products/cards/credit-cards/fifa-pixel-credit-card/pdf/terms-and-conditions-pixel-play-credit-card-15042026.pdf",
    lastVerified: CATALOGUE_VERIFIED_ON,
  },
  {
    id: "sbi-yatra-dec26",
    merchant: "Yatra",
    category: "Travel",
    title: "Flat ₹1,000 off domestic flights (EMI) + more",
    terms: "SBI Credit Card EMI offers: domestic flights flat ₹1,000 off (1 passenger) / flat ₹3,000 off (3+ passengers), min ₹5,000, code YRSBICEMI; domestic hotels flat ₹2,000 off, min ₹5,000; international flights flat 8% off up to ₹7,500, min ₹10,000. Exclusions include Corporate, Cashback, Flipkart SBI and Paytm SBI cards.",
    issuer: "SBI Card",
    matchBanks: ["sbi"],
    matchNetworks: [],
    eligibleCards: "SBI Credit Cards (EMI only; exclusions apply)",
    discountType: "flat", discountValue: 1000, upTo: false,
    minSpend: 5000, maxBenefit: 1000, code: "YRSBICEMI",
    validFrom: "2026-12-01", validTill: "2026-12-31", emiOnly: true,
    scope: "bank", sourceType: "bank", timing: "", verified: true,
    sourceUrl: "https://www.sbicard.com/en/personal/offer/yatra-1dec26.page",
    lastVerified: CATALOGUE_VERIFIED_ON,
  },
  {
    id: "sbi-lulu-dec26",
    merchant: "Lulu Hypermarket",
    category: "Groceries",
    title: "Up to ₹12,000 instant discount",
    terms: "Instant discount slabs from ₹7,499: full-swipe 5% (caps ₹500–₹5,000 by slab), EMI 7.5% (caps ₹750–₹7,000). Maximum per card ₹12,000 (EMI ₹7,000 + non-EMI ₹5,000). Pine Labs terminals only; exclusions include Corporate, Eternal, Cashback and Paytm cards.",
    issuer: "SBI Card",
    matchBanks: ["sbi"],
    matchNetworks: [],
    eligibleCards: "SBI Credit Cards (exclusions apply)",
    discountType: "percent", discountValue: 5, upTo: true,
    minSpend: 7499, maxBenefit: 5000, code: "",
    validFrom: "2026-12-03", validTill: "2026-12-18", emiOnly: false,
    scope: "bank", sourceType: "bank", timing: "", verified: true,
    sourceUrl: "https://www.sbicard.com/en/personal/offer/lulu-hypermarket-dec26.page",
    lastVerified: CATALOGUE_VERIFIED_ON,
  },
  {
    id: "sbi-haier-dec26",
    merchant: "Haier",
    category: "Electronics",
    title: "Up to 27.5% instant discount (EMI)",
    terms: "Up to 27.50% instant discount on select Haier products using SBI Credit Card EMI (6 months & above). Maximum discount up to ₹26,000 per card. Minimum spend not stated on the offer page.",
    issuer: "SBI Card",
    matchBanks: ["sbi"],
    matchNetworks: [],
    eligibleCards: "SBI Credit Cards (EMI, 6 months & above; exclusions apply)",
    discountType: "percent", discountValue: 27.5, upTo: true,
    minSpend: null, maxBenefit: 26000, code: "",
    validFrom: "2026-10-01", validTill: "2026-12-31", emiOnly: true,
    scope: "bank", sourceType: "bank", timing: "", verified: true,
    sourceUrl: "https://www.sbicard.com/en/personal/offer/haier-dec26.page",
    lastVerified: CATALOGUE_VERIFIED_ON,
  },
  {
    id: "icici-mmt-emi-2026",
    merchant: "MakeMyTrip",
    category: "Travel",
    title: "Up to 12% off domestic flights (EMI) with code ICICIEMI",
    terms: "Up to 12% off up to ₹2,000 on a minimum purchase of ₹4,000 on domestic flights. Valid on ICICI Bank Credit Card EMIs. Use code ICICIEMI.",
    issuer: "ICICI Bank",
    matchBanks: ["icici"],
    matchNetworks: [],
    eligibleCards: "ICICI Bank Credit Cards (EMI only)",
    discountType: "percent", discountValue: 12, upTo: true,
    minSpend: 4000, maxBenefit: 2000, code: "ICICIEMI",
    validFrom: "2026-10-01", validTill: "2026-12-31", emiOnly: true,
    scope: "bank", sourceType: "bank", timing: "", verified: true,
    sourceUrl: "https://www.icici.bank.in/campaigns/bonanza/index",
    lastVerified: CATALOGUE_VERIFIED_ON,
  },
  {
    id: "icici-reliance-digital-2026",
    merchant: "Reliance Digital",
    category: "Electronics",
    title: "5% off up to ₹12,500 (EMI)",
    terms: "5% off up to ₹12,500 on a minimum purchase of ₹10,000. Valid on ICICI Bank Credit Card EMIs.",
    issuer: "ICICI Bank",
    matchBanks: ["icici"],
    matchNetworks: [],
    eligibleCards: "ICICI Bank Credit Cards (EMI only)",
    discountType: "percent", discountValue: 5, upTo: false,
    minSpend: 10000, maxBenefit: 12500, code: "",
    validFrom: "2026-10-01", validTill: "2026-12-31", emiOnly: true,
    scope: "bank", sourceType: "bank", timing: "", verified: true,
    sourceUrl: "https://www.icici.bank.in/campaigns/bonanza/index",
    lastVerified: CATALOGUE_VERIFIED_ON,
  },
  {
    id: "axis-mmt-emi-dec26",
    merchant: "MakeMyTrip",
    category: "Travel",
    title: "Flat 10% off domestic flights (EMI) with code AXISEMI",
    terms: "Axis Bank Credit Card EMI offers: domestic flights flat 10% instant discount up to ₹1,800, min ₹7,500, code AXISEMI; domestic hotels flat 12% up to ₹5,000, min ₹5,000; international flights flat 8% up to ₹5,000, min ₹10,000, code AXISINTEMI (international hotels/bus/holidays also listed in the T&Cs).",
    issuer: "Axis Bank",
    matchBanks: ["axis"],
    matchNetworks: [],
    eligibleCards: "Axis Bank Credit Cards (EMI only)",
    discountType: "percent", discountValue: 10, upTo: false,
    minSpend: 7500, maxBenefit: 1800, code: "AXISEMI",
    validFrom: "2026-12-01", validTill: "2026-12-31", emiOnly: true,
    scope: "bank", sourceType: "bank", timing: "", verified: true,
    sourceUrl: "https://www.axis.bank.in/docs/default-source/default-document-library/terms-and-conditions-for-makemytrip-offer-on-axis-bank-credit-cards-emi.pdf?sfvrsn=77ef005b_2",
    lastVerified: CATALOGUE_VERIFIED_ON,
  },
  {
    id: "axis-noise-dec26",
    merchant: "Noise",
    category: "Electronics",
    title: "10% sitewide discount with code NXADNETO10",
    terms: "Get 10% sitewide discount with Axis Bank Visa Credit Cards (Classic, Gold, Platinum, Signature, Rewards, Infinite; prepaid only) using voucher code NXADNETO10. Cap and minimum spend not stated in the T&Cs.",
    issuer: "Axis Bank",
    matchBanks: ["axis"],
    matchNetworks: ["Visa"],
    eligibleCards: "Axis Bank Visa Credit Cards (prepaid only)",
    discountType: "percent", discountValue: 10, upTo: false,
    minSpend: null, maxBenefit: null, code: "NXADNETO10",
    validFrom: null, validTill: "2026-12-31", emiOnly: false,
    scope: "bank", sourceType: "bank", timing: "", verified: true,
    sourceUrl: "https://www.axis.bank.in/docs/default-source/default-document-library/terms-and-conditions-for-noise-offer-on-axis-bank-visa-credit-cards.pdf?sfvrsn=cfd053c3_1",
    lastVerified: CATALOGUE_VERIFIED_ON,
  },
  {
    id: "kotak-district-dining-2027",
    merchant: "District Dining",
    category: "Food",
    title: "15% instant discount up to ₹750",
    terms: "15% instant discount up to ₹750 on minimum bill value of ₹3,000 via Kotak Mahindra Bank Select Credit Cards.",
    issuer: "Kotak Mahindra Bank",
    matchBanks: ["kotak"],
    matchNetworks: [],
    eligibleCards: "Kotak Mahindra Bank Select Credit Cards",
    discountType: "percent", discountValue: 15, upTo: false,
    minSpend: 3000, maxBenefit: 750, code: "",
    validFrom: null, validTill: "2027-03-31", emiOnly: false,
    scope: "card", matchCardKeywords: ["select"], sourceType: "bank", timing: "", verified: true,
    sourceUrl: "https://www.kotak.bank.in/en/offers/offers-app.html",
    lastVerified: CATALOGUE_VERIFIED_ON,
  },
  {
    id: "kotak-zepto-2027",
    merchant: "Zepto",
    category: "Groceries",
    title: "10% instant discount up to ₹125",
    terms: "10% instant discount up to ₹125 on minimum transaction of ₹999 using your eligible Kotak Credit Card.",
    issuer: "Kotak Mahindra Bank",
    matchBanks: ["kotak"],
    matchNetworks: [],
    eligibleCards: "Eligible Kotak Credit Cards",
    discountType: "percent", discountValue: 10, upTo: false,
    minSpend: 999, maxBenefit: 125, code: "",
    validFrom: null, validTill: "2027-03-31", emiOnly: false,
    scope: "bank", sourceType: "bank", timing: "", verified: true,
    sourceUrl: "https://www.kotak.bank.in/en/offers/offers-app.html",
    lastVerified: CATALOGUE_VERIFIED_ON,
  },
  {
    id: "kotak-pvr-bogo-dec26",
    merchant: "PVR INOX",
    category: "Entertainment",
    title: "Buy-one-get-one on movie tickets",
    terms: "BOGO on PVR Cards on Kotak Luxe & Insignia. Cap and minimum spend not stated on the offers listing.",
    issuer: "Kotak Mahindra Bank",
    matchBanks: ["kotak"],
    matchNetworks: [],
    eligibleCards: "Kotak Luxe & Insignia (PVR Cards)",
    discountType: "bogo", discountValue: 0, upTo: false,
    minSpend: null, maxBenefit: null, code: "",
    validFrom: null, validTill: "2026-12-31", emiOnly: false,
    scope: "card", matchCardKeywords: ["pvr", "luxe", "insignia"], sourceType: "bank", timing: "", verified: true,
    sourceUrl: "https://www.kotak.bank.in/en/offers/offers-app.html",
    lastVerified: CATALOGUE_VERIFIED_ON,
  },
  {
    id: "kotak-myntra-dec26",
    merchant: "Myntra",
    category: "Shopping",
    title: "10% off on orders above ₹3,500",
    terms: "Get 10% off on minimum purchase of ₹3,500 using Kotak credit card/EMI. Cap not stated on the offers listing.",
    issuer: "Kotak Mahindra Bank",
    matchBanks: ["kotak"],
    matchNetworks: [],
    eligibleCards: "Kotak Credit Cards / EMI",
    discountType: "percent", discountValue: 10, upTo: false,
    minSpend: 3500, maxBenefit: null, code: "",
    validFrom: null, validTill: "2026-12-20", emiOnly: false,
    scope: "bank", sourceType: "bank", timing: "", verified: true,
    sourceUrl: "https://www.kotak.bank.in/en/offers/offers-app.html",
    lastVerified: CATALOGUE_VERIFIED_ON,
  },
  {
    id: "amex-gola-sizzlers-dec26",
    merchant: "Gola Sizzlers",
    category: "Food",
    title: "Up to 20% discount on billing above ₹2,000",
    terms: "Get up to 20% discount on minimum billing of INR 2,000 at Gola Sizzlers with American Express Consumer, Corporate & Network Cards. Cap not stated on the offer page.",
    issuer: "American Express",
    matchBanks: ["amex", "american express"],
    matchNetworks: ["Amex"],
    eligibleCards: "American Express Consumer, Corporate & Network Cards",
    discountType: "percent", discountValue: 20, upTo: true,
    minSpend: 2000, maxBenefit: null, code: "",
    validFrom: "2026-07-20", validTill: "2026-12-31", emiOnly: false,
    scope: "bank", sourceType: "bank", timing: "", verified: true,
    sourceUrl: "https://www.americanexpress.com/en-in/benefits/amex-offers/dining/dining-offers.html",
    lastVerified: CATALOGUE_VERIFIED_ON,
  },
  {
    id: "amex-qmin-dec26",
    merchant: "Qmin (Taj hotels)",
    category: "Food",
    title: "25% instant discount, no cap, with code AMEX25",
    terms: "25% instant discount on Qmin delivery orders above ₹1,000 with American Express Platinum Cards (India-issued; network cards excluded). No capping on maximum discount per transaction. Use promo code AMEX25.",
    issuer: "American Express",
    matchBanks: ["amex", "american express"],
    matchNetworks: ["Amex"],
    eligibleCards: "American Express Platinum Cards (India-issued)",
    discountType: "percent", discountValue: 25, upTo: false,
    minSpend: 1000, maxBenefit: null, code: "AMEX25",
    validFrom: "2026-01-01", validTill: "2026-12-31", emiOnly: false,
    scope: "card", matchCardKeywords: ["platinum"], sourceType: "bank", timing: "", verified: true,
    sourceUrl: "https://www.americanexpress.com/content/dam/amex/in/benefits/Qmindelivery_Plat2026.pdf",
    lastVerified: CATALOGUE_VERIFIED_ON,
  },
  {
    id: "rupay-faasos-2027",
    merchant: "Faasos",
    category: "Food",
    title: "40% off up to ₹110 with code INFA40",
    terms: "Get 40% off up to ₹110 on orders above ₹199. Coupon code INFA40. Pay via RuPay Platinum, Select & EKAA cards only.",
    issuer: "RuPay",
    matchBanks: [],
    matchNetworks: ["RuPay"],
    eligibleCards: "RuPay Platinum, Select & EKAA cards only",
    discountType: "percent", discountValue: 40, upTo: false,
    minSpend: 199, maxBenefit: 110, code: "INFA40",
    validFrom: "2026-08-01", validTill: "2027-07-31", emiOnly: false,
    scope: "network", sourceType: "network", timing: "", verified: true,
    sourceUrl: "https://www.rupay.co.in/domestic-offers/faasos-domestic",
    lastVerified: CATALOGUE_VERIFIED_ON,
  },
  {
    id: "rupay-ixigo-2027",
    merchant: "ixigo",
    category: "Travel",
    title: "Flat 8% off flights up to ₹1,000 with code IXIADN",
    terms: "Get flat 8% off on flights, maximum discount ₹1,000 per transaction, no minimum booking amount. Coupon code IXIADN. Pay via RuPay Platinum, Select & EKAA cards only.",
    issuer: "RuPay",
    matchBanks: [],
    matchNetworks: ["RuPay"],
    eligibleCards: "RuPay Platinum, Select & EKAA cards only",
    discountType: "percent", discountValue: 8, upTo: false,
    minSpend: null, maxBenefit: 1000, code: "IXIADN",
    validFrom: "2026-08-01", validTill: "2027-07-31", emiOnly: false,
    scope: "network", sourceType: "network", timing: "", verified: true,
    sourceUrl: "https://www.rupay.co.in/domestic-offers/ixigo-domestic",
    lastVerified: CATALOGUE_VERIFIED_ON,
  },
  // ---- Added 18 Dec 2026: IndusInd, HSBC, RBL, Canara, Visa, AU, BOBCARD --
  {
    id: "indusind-zepto-dec26", merchant: "Zepto", category: "Groceries",
    title: "Flat ₹100 instant discount on orders of ₹999 or more",
    terms: "Flat ₹100 instant discount with code ZEPINDCC on Zepto website/app, once per card during the campaign. Eligible IndusInd Bank Credit Card full-swipe transactions. Cannot be combined with other promotions unless Zepto states otherwise.",
    issuer: "IndusInd Bank", matchBanks: ["indusind"], matchNetworks: [],
    eligibleCards: "IndusInd Bank Credit Cards (full swipe)",
    discountType: "flat", discountValue: 100, upTo: false,
    minSpend: 999, maxBenefit: 100, code: "ZEPINDCC",
    validFrom: "2026-12-01", validTill: "2026-12-31", emiOnly: false,
    scope: "bank", sourceType: "bank", timing: "", verified: true,
    sourceUrl: "https://www.indusind.bank.in/in/en/personal/offers/indusInd-bank-credit-card-offers/zepto-tnc.html",
    lastVerified: CATALOGUE_VERIFIED_ON,
  },
  {
    id: "indusind-amazon-emi-dec26", merchant: "Amazon", category: "Shopping",
    title: "10% instant discount on credit-card EMI transactions",
    terms: "10% instant discount on IndusInd Bank Credit Card EMI (tenure 6 months and above), min ₹5,000, headline cap ₹3,250; category caps are lower (₹500 Home/Kitchen/Furniture, ₹1,000 all categories) with extra flat discounts at higher thresholds — see official T&Cs. Once per card. COD and net banking excluded.",
    issuer: "IndusInd Bank", matchBanks: ["indusind"], matchNetworks: [],
    eligibleCards: "IndusInd Bank Credit Cards (EMI, 6 months & above)",
    discountType: "percent", discountValue: 10, upTo: false,
    minSpend: 5000, maxBenefit: 3250, code: "",
    validFrom: "2026-12-01", validTill: "2026-12-31", emiOnly: true,
    scope: "bank", sourceType: "bank", timing: "", verified: true,
    sourceUrl: "https://www.indusind.bank.in/in/en/personal/offers/indusInd-bank-credit-card-offers/amazon-tnc.html",
    lastVerified: CATALOGUE_VERIFIED_ON,
  },
  {
    id: "hsbc-taj-vijaysales-2026", merchant: "Vijay Sales", category: "Electronics",
    title: "20% off up to ₹10,000",
    terms: "20% off up to ₹10,000 on minimum transaction ₹25,000 at Vijay Sales stores and website, EMI and non-EMI, once per card per month (online/offline separately per T&Cs). Corporate, commercial, debit-card and net-banking payments excluded.",
    issuer: "HSBC", matchBanks: ["hsbc"], matchNetworks: [],
    eligibleCards: "Select HSBC Taj Credit Cards issued in India",
    discountType: "percent", discountValue: 20, upTo: false,
    minSpend: 25000, maxBenefit: 10000, code: "",
    validFrom: "2026-08-15", validTill: "2026-12-31", emiOnly: false,
    scope: "card", matchCardKeywords: ["taj"], sourceType: "bank", timing: "", verified: true,
    sourceUrl: "https://www.hsbc.co.in/content/dam/hsbc/in/documents/credit-cards/offers/vijay-sales-tnc-taj-credit-card.pdf",
    lastVerified: CATALOGUE_VERIFIED_ON,
  },
  {
    id: "hsbc-travelone-zomato-2026", merchant: "Zomato / District", category: "Food",
    title: "10% dining discount up to ₹1,000",
    terms: "10% dining discount up to ₹1,000 on minimum transaction ₹5,000 with code HSBCTODINING on Zomato/District app, once per card per calendar month. Same T&Cs: events 10% up to ₹1,000 (HSBCTOEVENTS), movies BOGO up to ₹200 (HSBCTOMOV).",
    issuer: "HSBC", matchBanks: ["hsbc"], matchNetworks: [],
    eligibleCards: "HSBC TravelOne Credit Card only",
    discountType: "percent", discountValue: 10, upTo: false,
    minSpend: 5000, maxBenefit: 1000, code: "HSBCTODINING",
    validFrom: "2024-12-20", validTill: "2026-12-31", emiOnly: false,
    scope: "card", matchCardKeywords: ["travelone", "travel one"], sourceType: "bank", timing: "", verified: true,
    sourceUrl: "https://www.hsbc.co.in/content/dam/hsbc/in/documents/credit-cards/travelone/zomato-tnc.pdf",
    lastVerified: CATALOGUE_VERIFIED_ON,
  },
  {
    id: "hsbc-taj-starbucks-2026", merchant: "Starbucks India", category: "Food",
    title: "50% off up to ₹150",
    terms: "50% off up to ₹150 with HSBC Taj Credit Card, no minimum transaction value, valid four times per card per month. E-wallet, debit-card, commercial and corporate-card payments excluded.",
    issuer: "HSBC", matchBanks: ["hsbc"], matchNetworks: [],
    eligibleCards: "HSBC Taj Credit Cardholders",
    discountType: "percent", discountValue: 50, upTo: false,
    minSpend: null, maxBenefit: 150, code: "",
    validFrom: "2026-01-01", validTill: "2026-12-31", emiOnly: false,
    scope: "card", matchCardKeywords: ["taj"], sourceType: "bank", timing: "", verified: true,
    sourceUrl: "https://www.hsbc.co.in/content/dam/hsbc/in/documents/credit-cards/taj/starbucks-tnc.pdf",
    lastVerified: CATALOGUE_VERIFIED_ON,
  },
  {
    id: "rbl-blinkit-dec26", merchant: "Blinkit", category: "Groceries",
    title: "Flat ₹150 off on orders above ₹1,499",
    terms: "Flat ₹150 off above ₹1,499 with code RBL150, once per user per month. Excludes gold/silver coins, gift cards, milk, tobacco, cigarettes and baby-needs products. Same T&Cs list flat ₹750 off above ₹5,999 with RBL750.",
    issuer: "RBL Bank", matchBanks: ["rbl"], matchNetworks: [],
    eligibleCards: "RBL Bank Credit Cards",
    discountType: "flat", discountValue: 150, upTo: false,
    minSpend: 1499, maxBenefit: 150, code: "RBL150",
    validFrom: "2026-12-01", validTill: "2026-12-31", emiOnly: false,
    scope: "bank", sourceType: "bank", timing: "", verified: true,
    sourceUrl: "https://webassets.rbl.bank.in/document/offer-pdfs/terms-offers-12-may-20.pdf",
    lastVerified: CATALOGUE_VERIFIED_ON,
  },
  {
    id: "canara-zomato-2026", merchant: "Zomato", category: "Food",
    title: "Flat ₹50 off on minimum transaction of ₹499",
    terms: "Flat ₹50 off on minimum transaction ₹499 with code CANARACC50, once per credit card per month, first 10,000 Canara credit-card customers per month. Corporate/commercial cards excluded. Start date not clearly stated on the source.",
    issuer: "Canara Bank", matchBanks: ["canara"], matchNetworks: [],
    eligibleCards: "All Canara Bank Credit Cards (Visa, Mastercard, RuPay)",
    discountType: "flat", discountValue: 50, upTo: false,
    minSpend: 499, maxBenefit: 50, code: "CANARACC50",
    validFrom: null, validTill: "2026-12-31", emiOnly: false,
    scope: "bank", sourceType: "bank", timing: "", verified: true,
    sourceUrl: "https://www.canarabank.bank.in:443/documents/20126/76819678/Zomato+offer+till+31+December+2026.pdf/a13fc967-b2e7-db42-2f06-a4fb6ee88fcd?t=1793973674684",
    lastVerified: CATALOGUE_VERIFIED_ON,
  },
  {
    id: "canara-bookmyshow-2026", merchant: "BookMyShow", category: "Entertainment",
    title: "Buy one movie ticket, get one free up to ₹100 + ₹50 off food/combos",
    terms: "Buy one movie ticket and get one free up to ₹100, plus flat ₹50 off food & combos. Minimum two tickets, once per calendar month per card, booked Friday–Sunday for shows any day, first 10,000 Canara customers per month. No promo code — select the Canara Bank Credit Card Offer at checkout. Corporate/debit cards excluded.",
    issuer: "Canara Bank", matchBanks: ["canara"], matchNetworks: [],
    eligibleCards: "Canara Bank Credit Cards (not corporate/debit)",
    discountType: "bogo", discountValue: 100, upTo: false,
    minSpend: null, maxBenefit: 100, code: "",
    validFrom: "2026-11-06", validTill: "2026-12-31", emiOnly: false,
    scope: "bank", sourceType: "bank", timing: "Book Fri–Sun", verified: true,
    sourceUrl: "https://www.canarabank.bank.in:443/documents/20126/76819678/BookMyShow+offer+till+31+December+2026.pdf/a4e6d98e-f03f-9511-f513-16ef717073ab?t=1793973689904",
    lastVerified: CATALOGUE_VERIFIED_ON,
  },
  {
    id: "canara-flipkarttravel-2026", merchant: "Flipkart Travel", category: "Travel",
    title: "Flat 15% off up to ₹2,000 on domestic flights",
    terms: "Flat 15% off up to ₹2,000 on domestic flights, min booking ₹5,000, code CANARACCDOM (EMI: CANARACCEMIDOM), every Sunday during the period, once per card per month. Select eligible BINs only; corporate, PM SVANidhi and micro credit cards excluded. International/hotel/bus constructs in the same T&Cs.",
    issuer: "Canara Bank", matchBanks: ["canara"], matchNetworks: [],
    eligibleCards: "Select Canara Bank Credit Cards (eligible BINs)",
    discountType: "percent", discountValue: 15, upTo: false,
    minSpend: 5000, maxBenefit: 2000, code: "CANARACCDOM",
    validFrom: "2026-11-15", validTill: "2026-12-31", emiOnly: false,
    scope: "bank", sourceType: "bank", timing: "Every Sunday", verified: true,
    sourceUrl: "https://www.canarabank.bank.in/documents/20126/1066084/Flipkart+Travel+till+31+december+2026.pdf/f345b180-7038-1f93-228d-1a0030a52552?t=1795424313980",
    lastVerified: CATALOGUE_VERIFIED_ON,
  },
  {
    id: "visa-gap-2026", merchant: "Gap", category: "Shopping",
    title: "10% discount up to ₹1,000 on Tap to Pay of ₹3,000 or more",
    terms: "10% discount up to ₹1,000 on Tap to Pay transactions of ₹3,000 or above at Gap outlets in India (card tap or mobile tap), once per card per month, no coupon code required. 10% tier applies from 1 Oct 2026.",
    issuer: "Visa", matchBanks: [], matchNetworks: ["Visa"],
    eligibleCards: "Visa Consumer Debit Card or Visa Consumer Platinum Credit Card",
    discountType: "percent", discountValue: 10, upTo: false,
    minSpend: 3000, maxBenefit: 1000, code: "",
    validFrom: "2026-05-24", validTill: "2026-12-31", emiOnly: false,
    scope: "network", sourceType: "network", timing: "Tap to Pay only", verified: true,
    sourceUrl: "https://www.visa.co.in/en_in/visa-offers-and-perks/gap/178900?search=A2B",
    lastVerified: CATALOGUE_VERIFIED_ON,
  },
  {
    id: "au-ixigo-emi-2026", merchant: "ixigo", category: "Travel",
    title: "Flat 12% off up to ₹1,500 on domestic flights (EMI)",
    terms: "Flat 12% off up to ₹1,500 on domestic flights, min booking ₹5,000, code IXIAUEMID, AU Bank Credit Card EMI only (3-month no-cost EMI also stated). Once per card per category per month. AU net banking, full-swipe and debit payments excluded. Start date not stated on source.",
    issuer: "AU Small Finance Bank", matchBanks: ["au small", "au bank"], matchNetworks: [],
    eligibleCards: "AU Bank Credit Cards (EMI only)",
    discountType: "percent", discountValue: 12, upTo: false,
    minSpend: 5000, maxBenefit: 1500, code: "IXIAUEMID",
    validFrom: null, validTill: "2026-12-31", emiOnly: true,
    scope: "bank", sourceType: "merchant", timing: "", verified: true,
    sourceUrl: "https://www.ixigo.com/offers/au-bank-emi",
    lastVerified: CATALOGUE_VERIFIED_ON,
  },
  {
    id: "bobcard-bigbasket", merchant: "BigBasket", category: "Groceries",
    title: "10% instant discount up to ₹250",
    terms: "10% instant discount up to ₹250 on minimum transaction ₹2,000, BOBCARD full payment, applicable 1st–25th of every month, once per card and once per user per month. BB Now: 10% up to ₹100 on ₹600+. Exclusions include baby food/formula, Paan Corner, coins and bars. No overall campaign end date stated on the official page.",
    issuer: "BOBCARD", matchBanks: ["baroda", "bobcard"], matchNetworks: [],
    eligibleCards: "BOBCARD Credit Cards (full payment)",
    discountType: "percent", discountValue: 10, upTo: false,
    minSpend: 2000, maxBenefit: 250, code: "",
    validFrom: null, validTill: null, emiOnly: false,
    scope: "bank", sourceType: "bank", timing: "1st–25th of every month", verified: true,
    sourceUrl: "https://www.bobcard.co.in/credit-card-offer/grocery/10-instant-discount-on-big-basket",
    lastVerified: CATALOGUE_VERIFIED_ON,
  },
  // --- Initial autonomous research cycle, verified 19 Dec 2026 -----------
  // (docs/RESEARCH_LOG.md). Only offers whose full terms fit this schema
  // without over-claiming were added; slab/product-wise offers verified in
  // the same cycle stay in the research queue until the schema can
  // represent them honestly.
  {
    id: "kotak-nykaa-2027", merchant: "Nykaa", category: "Shopping",
    title: "10% instant discount up to ₹500 (Nykaa app only)",
    terms: "10% instant discount on minimum transaction ₹4,000, maximum discount ₹500, on select retail Kotak Credit Cards (BIN-restricted list in official T&Cs; add-on cards valid). Nykaa App only — not desktop website. Once per card per month. Net Banking excluded; cancelled orders do not restore eligibility on the same card.",
    issuer: "Kotak Mahindra Bank", matchBanks: ["kotak"], matchNetworks: [],
    eligibleCards: "Select Kotak Mahindra Bank Credit Cards (eligible BINs)",
    discountType: "percent", discountValue: 10, upTo: false,
    minSpend: 4000, maxBenefit: 500, code: "",
    validFrom: "2026-10-23", validTill: "2027-03-31", emiOnly: false,
    scope: "bank", sourceType: "bank", timing: "Nykaa app only", verified: true,
    sourceUrl: "https://images.kotak.bank.in/bank/mailers/2026/files/Nykaa2026TnC.pdf",
    lastVerified: "2026-12-19", channel: "online", onlineOnly: true,
  },
  {
    id: "axis-pepperfry-dec26", merchant: "Pepperfry", category: "Home",
    title: "5% instant discount up to ₹11,000 with code PEPAD10K",
    terms: "5% instant discount up to ₹11,000 at pepperfry.com checkout with coupon code PEPAD10K (code mandatory), once per month, one transaction. Gift cards, gold coins and deal-priced products excluded; cannot be combined; cancelled orders consume the code. Corporate/commercial cards and RuPay-UPI excluded. Minimum spend and start date not stated in official terms.",
    issuer: "Axis Bank", matchBanks: ["axis"], matchNetworks: [],
    eligibleCards: "Axis Bank Credit and Debit Cards (not corporate/commercial)",
    discountType: "percent", discountValue: 5, upTo: false,
    minSpend: null, maxBenefit: 11000, code: "PEPAD10K",
    validFrom: null, validTill: "2026-12-31", emiOnly: false,
    scope: "bank", sourceType: "bank", timing: "", verified: true,
    sourceUrl: "https://www.axis.bank.in/docs/default-source/default-document-library/terms-and-conditions-for-pepperfry-offer-on-axis-bank-cards.pdf?sfvrsn=5a40806b_3",
    lastVerified: "2026-12-19", channel: "online", onlineOnly: true,
  },
  {
    id: "axis-tatacliq-emi-dec26", merchant: "Tata CLiQ", category: "Shopping",
    title: "12% instant discount up to ₹1,500 (EMI)",
    terms: "12% instant discount up to ₹1,500 on minimum transaction ₹10,000 on Tata CLiQ, Axis Bank Credit Card EMI transactions only, once per card per month. No promo code stated on the official offer page; start date not stated.",
    issuer: "Axis Bank", matchBanks: ["axis"], matchNetworks: [],
    eligibleCards: "Axis Bank Credit Cards (EMI only)",
    discountType: "percent", discountValue: 12, upTo: false,
    minSpend: 10000, maxBenefit: 1500, code: "",
    validFrom: null, validTill: "2026-12-31", emiOnly: true,
    scope: "bank", sourceType: "bank", timing: "", verified: true,
    sourceUrl: "https://www.axis.bank.in/offers/tata-cliq-offers/12-percent-instant-discount-up-to-inr-1500",
    lastVerified: "2026-12-19", channel: "online", onlineOnly: true,
  },
  {
    id: "hdfc-ajioluxe-emi-dec26", merchant: "AJIO LUXE", category: "Fashion",
    title: "10% instant discount up to ₹2,000 (EMI)",
    terms: "10% instant discount on Specified Products at luxe.ajio.com and the AJIO LUXE app, minimum order ₹10,000, maximum discount ₹2,000 per transaction, eligible HDFC Bank Credit Card EMI only, once per eligible card during the offer term. Excluded Products (as determined by AJIO LUXE) ineligible; cannot be combined; returns below minimum order value lose eligibility.",
    issuer: "HDFC Bank", matchBanks: ["hdfc"], matchNetworks: [],
    eligibleCards: "Eligible HDFC Bank Credit Cards (EMI only)",
    discountType: "percent", discountValue: 10, upTo: false,
    minSpend: 10000, maxBenefit: 2000, code: "",
    validFrom: "2026-12-01", validTill: "2026-12-31", emiOnly: true,
    scope: "bank", sourceType: "merchant", timing: "", verified: true,
    sourceUrl: "https://luxe.ajio.com/hdfc-emi",
    lastVerified: "2026-12-19", channel: "online", onlineOnly: true,
  },
  {
    id: "visa-tatacliq-luxury-dec26", merchant: "Tata CLiQ Luxury", category: "Fashion",
    title: "12% instant discount up to ₹2,500 with code VISATCL (Visa Infinite)",
    terms: "12% instant discount, minimum net transaction ₹10,000, maximum discount ₹2,500, Visa Infinite Credit Cards issued in India, full swipe only, code VISATCL, once per month, select products at luxury.tatacliq.com/app. Long brand exclusion list in official terms (incl. gift cards, Cartier, Bvlgari, Sabyasachi). EMI, Net Banking, COD and other Visa cards excluded; cannot be combined.",
    issuer: "Visa", matchBanks: [], matchNetworks: ["Visa"],
    eligibleCards: "Visa Infinite Credit Cards issued in India (full swipe only)",
    discountType: "percent", discountValue: 12, upTo: false,
    minSpend: 10000, maxBenefit: 2500, code: "VISATCL",
    validFrom: "2026-06-12", validTill: "2026-12-31", emiOnly: false,
    scope: "network", matchCardKeywords: ["infinite"], sourceType: "merchant", timing: "", verified: true,
    sourceUrl: "https://luxury.tatacliq.com/terms/visatcl",
    lastVerified: "2026-12-19", channel: "online", onlineOnly: true,
  },
  {
    id: "icici-oppo-emi-dec26", merchant: "Oppo", category: "Electronics",
    title: "7% instant discount up to ₹5,000 (EMI 6M+)",
    terms: "7% instant discount up to ₹5,000 on minimum purchase ₹20,000, ICICI Bank Credit Card EMI transactions of 6 months and above tenure only, eligible Oppo A/F/Reno/K series at selected stores. Amazon Pay ICICI, commercial/business and debit cards excluded; cannot be clubbed with other offers.",
    issuer: "ICICI Bank", matchBanks: ["icici"], matchNetworks: [],
    eligibleCards: "ICICI Bank Credit Cards (EMI, 6 months & above)",
    discountType: "percent", discountValue: 7, upTo: false,
    minSpend: 20000, maxBenefit: 5000, code: "",
    validFrom: "2026-08-26", validTill: "2026-12-31", emiOnly: true,
    scope: "bank", sourceType: "bank", timing: "", verified: true,
    sourceUrl: "https://www.icicibank.com/campaigns/bonanza/assets/images/Terms_and_Conditions.pdf",
    lastVerified: "2026-12-19", channel: "offline", offlineOnly: true,
  },

];

/** Local-date ISO (yyyy-mm-dd) — avoids the UTC off-by-one in IST mornings. */
export function localTodayISO(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * An offer is live when today is inside its stated window. A null end date
 * means the source did not state one — treated as live but flagged in the UI
 * as "no end date stated", never presented as open-ended.
 */
export function isCatalogueLive(offer: CatalogueOffer, today = localTodayISO()): boolean {
  if (offer.validFrom && today < offer.validFrom) return false;
  if (offer.validTill && today > offer.validTill) return false;
  return true;
}

/**
 * Verification status for display/filtering. Rules, in order:
 *  1. Past validTill => "expired" (date logic always wins, even over an
 *     explicit status — a stale "verified" must never survive its end date).
 *  2. An explicit `status` on the offer.
 *  3. Derived: sourceUrl + lastVerified (or verifiedOn) and not flagged
 *     verified:false => "verified"; otherwise "unverified".
 * All bundled offers derive "verified" inside their validity window.
 */
export function offerVerificationStatus(
  offer: Partial<CatalogueOffer> & { verifiedOn?: string },
  today = localTodayISO(),
): VerificationStatus {
  if (offer.validTill && today > offer.validTill) return "expired";
  if (offer.status) return offer.status;
  const verifiedOn = offer.lastVerified || offer.verifiedOn;
  if (offer.sourceUrl && verifiedOn && offer.verified !== false) return "verified";
  return "unverified";
}

export interface CardLike {
  bank?: string;
  network?: string;
  name?: string;
  type?: string;
}

/**
 * Card types an offer is restricted to, derived from its verified
 * eligibleCards wording. "Credit Cards" (and no debit mention) means a
 * debit card from the same bank must NOT match — bank-name matching alone
 * previously claimed credit-card offers for debit cards (audit P0).
 * Both/neither mentioned = unrestricted by type.
 */
export function offerCardTypes(offer: Pick<CatalogueOffer, "eligibleCards">): ("Credit" | "Debit")[] {
  const s = String(offer.eligibleCards ?? "").toLowerCase();
  const credit = /credit/.test(s);
  const debit = /debit/.test(s) && !/not[^.]*debit|no debit/.test(s);
  if (credit && !debit) return ["Credit"];
  if (debit && !credit) return ["Debit"];
  return ["Credit", "Debit"];
}

/**
 * Day/date-window restrictions stated in `timing` (e.g. "Every Sunday",
 * "Book Fri–Sun", "1st–25th of every month"). Unknown wording is treated
 * as unrestricted but must be shown in terms; known patterns are enforced
 * so the finder never counts a Sunday-only offer on a Tuesday.
 */
export function offerTimingAllows(offer: Pick<CatalogueOffer, "timing">, today = localTodayISO()): boolean {
  const t = String(offer.timing ?? "").toLowerCase();
  if (!t) return true;
  const d = new Date(`${today}T00:00:00`);
  const dow = d.getDay(); // 0 Sun .. 6 Sat
  if (/every sunday|sundays? only|on sundays/.test(t)) return dow === 0;
  if (/fri\s*[–-]\s*sun|friday to sunday/.test(t)) return dow === 5 || dow === 6 || dow === 0;
  const range = t.match(/(\d{1,2})(?:st|nd|rd|th)?\s*[–-]\s*(\d{1,2})(?:st|nd|rd|th)?\s*(?:of (?:every|the) month|monthly)/);
  if (range) { const day = d.getDate(); return day >= Number(range[1]) && day <= Number(range[2]); }
  return true;
}

/** Does this catalogue offer plausibly apply to one of the user's cards? */
export function catalogueMatchesCard(offer: CatalogueOffer, card: CardLike): boolean {
  const bank = String(card.bank ?? "").toLowerCase();
  const network = String(card.network ?? "").toLowerCase();
  const bankOk = offer.matchBanks.length === 0
    || offer.matchBanks.some((k) => bank.includes(k));
  const networkOk = offer.matchNetworks.length === 0
    || offer.matchNetworks.some((n) => network === n.toLowerCase());
  // Card-specific offers (e.g. PIXEL Play, Amex Platinum) also require the
  // card name to match, so they never appear for the wrong card.
  // Type restriction from verified eligibility wording (credit vs debit).
  const cardType = String(card.type ?? "");
  if ((cardType === "Credit" || cardType === "Debit") && !offerCardTypes(offer).includes(cardType)) return false;
  if (offer.matchCardKeywords && offer.matchCardKeywords.length > 0) {
    const name = String(card.name ?? "").toLowerCase();
    if (!offer.matchCardKeywords.some((k) => name.includes(k))) return false;
  }
  // RuPay/Amex network offers match on network alone; bank offers need the
  // bank, and the network too when the offer restricts it (e.g. Axis Visa).
  if (offer.matchBanks.length === 0) return networkOk;
  return bankOk && networkOk;
}
