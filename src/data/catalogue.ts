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
}

export const CATALOGUE_VERIFIED_ON = "2026-12-18";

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
    merchant: "Ixigo",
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

export interface CardLike {
  bank?: string;
  network?: string;
  name?: string;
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
  if (offer.matchCardKeywords && offer.matchCardKeywords.length > 0) {
    const name = String(card.name ?? "").toLowerCase();
    if (!offer.matchCardKeywords.some((k) => name.includes(k))) return false;
  }
  // RuPay/Amex network offers match on network alone; bank offers need the
  // bank, and the network too when the offer restricts it (e.g. Axis Visa).
  if (offer.matchBanks.length === 0) return networkOk;
  return bankOk && networkOk;
}
