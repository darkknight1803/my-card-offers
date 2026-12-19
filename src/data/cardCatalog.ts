// Card catalog seed supplied by Krish (starter catalog 18 Dec 2026 +
// extra pick-list cards 19 Dec 2026):
// "Card names/networks are for pick-lists only; verify variants against each
// bank site. Users can add custom cards. Contains no offers."
// Normalised: "SBI Card" and "American Express" added as issuers (credit
// cards reference them); generic debit tiers (Classic / Platinum /
// Signature-Premium per bank) are pick-list PLACEHOLDERS, not verified
// product names — flagged with placeholder: true and labelled in the UI.
// Annual fees are null (not individually verified) — UI shows "—".
// No bank logos (trademark) — gradient + initials only.

export interface CatalogBank {
  name: string;
  /** Brand grouping: "SBI" (debit) and "SBI Card" (credit) share brand SBI
   *  so users find every SBI card in one place; bank-wide offers whose
   *  matchBanks contains "sbi" apply to both. */
  brand: string;
  keywords: string[];
  /** Search aliases, e.g. "state bank", "amex", "hdfc". */
  aliases: string[];
  gradient: [string, string];
}

const BRANDS: Record<string, string> = { "SBI": "SBI", "SBI Card": "SBI" };
const ALIASES: Record<string, string[]> = {
  "HDFC Bank": ["hdfc", "hdfc bank"],
  "SBI": ["sbi", "state bank", "state bank of india"],
  "SBI Card": ["sbi", "sbi card", "state bank", "state bank of india"],
  "ICICI Bank": ["icici", "icici bank"],
  "Axis Bank": ["axis", "axis bank"],
  "Kotak Mahindra Bank": ["kotak", "kotak mahindra"],
  "Yes Bank": ["yes", "yes bank"],
  "IDFC FIRST Bank": ["idfc", "idfc first"],
  "AU Small Finance Bank": ["au", "au bank", "au small finance"],
  "RBL Bank": ["rbl"],
  "IndusInd Bank": ["indusind"],
  "Punjab National Bank": ["pnb", "punjab national"],
  "Bank of Baroda": ["bob", "bobcard", "bank of baroda", "baroda"],
  "Canara Bank": ["canara"],
  "Union Bank of India": ["union bank", "ubi"],
  "Bank of India": ["boi", "bank of india"],
  "Federal Bank": ["federal", "scapia", "onecard"],
  "Standard Chartered": ["stanchart", "standard chartered", "scb"],
  "HSBC": ["hsbc"],
  "IDBI Bank": ["idbi"],
  "Indian Bank": ["indian bank"],
  "American Express": ["amex", "american express"],
  "CSB Bank": ["csb", "csb bank", "jupiter"],
  "Slice": ["slice"],
  "Uni": ["uni", "uni cards", "uni pay"],
  "Kiwi": ["kiwi"],
  "Suryoday Small Finance Bank": ["suryoday"],
};

export interface CatalogCard {
  id: string;
  bank: string;
  name: string;
  type: "Credit" | "Debit";
  networks: string[];
  tier: string;
  rewardType: string;
  annualFee: number | null;
  /** True for generic debit-tier pick-list placeholders. */
  placeholder?: boolean;
  /** Official issuer source when the card was research-verified (2026-12-19
   *  Card Researcher sweep). Absent = pick-list name only, unverified. */
  sourceUrl?: string;
  joiningFee?: number | null;
  /** discontinued/closed-to-new only with official evidence; holders keep
   *  the card in their wallet, it is simply labelled. */
  status?: "active" | "discontinued" | "closed-to-new";
  lastVerified?: string;
}

const GRADIENTS: Record<string, [string, string]> = {
  "HDFC Bank": ["#1e1b4b", "#6d28d9"], "SBI": ["#0f766e", "#134e4a"], "SBI Card": ["#0f766e", "#115e59"],
  "ICICI Bank": ["#7c2d12", "#ea580c"], "Axis Bank": ["#831843", "#be185d"],
  "Kotak Mahindra Bank": ["#7f1d1d", "#dc2626"], "Yes Bank": ["#0c4a6e", "#0284c7"],
  "IDFC FIRST Bank": ["#713f12", "#ca8a04"], "AU Small Finance Bank": ["#581c87", "#a855f7"],
  "RBL Bank": ["#14532d", "#16a34a"], "IndusInd Bank": ["#3f3f46", "#18181b"],
  "Punjab National Bank": ["#831843", "#9d174d"], "Bank of Baroda": ["#9a3412", "#f97316"],
  "Canara Bank": ["#155e75", "#0891b2"], "Union Bank of India": ["#1e40af", "#60a5fa"],
  "Bank of India": ["#78350f", "#d97706"], "Federal Bank": ["#1e3a8a", "#3b82f6"],
  "Standard Chartered": ["#14532d", "#22c55e"], "HSBC": ["#7f1d1d", "#ef4444"],
  "IDBI Bank": ["#134e4a", "#14b8a6"], "Indian Bank": ["#365314", "#84cc16"],
  "American Express": ["#064e3b", "#10b981"],
  "CSB Bank": ["#2a1454", "#6d28d9"], "Slice": ["#111111", "#3a3a3a"],
  "Uni": ["#0f766e", "#04241f"], "Kiwi": ["#16a34a", "#052e16"],
};
const KEYWORDS: Record<string, string[]> = {
  "HDFC Bank": ["hdfc"], "SBI": ["sbi"], "SBI Card": ["sbi"], "ICICI Bank": ["icici"],
  "Axis Bank": ["axis"], "Kotak Mahindra Bank": ["kotak"], "Yes Bank": ["yes bank", "yesbank"],
  "IDFC FIRST Bank": ["idfc"], "AU Small Finance Bank": ["au small", "au bank"], "RBL Bank": ["rbl"],
  "IndusInd Bank": ["indusind"], "Punjab National Bank": ["pnb", "punjab national"],
  "Bank of Baroda": ["bob", "bank of baroda", "baroda", "bobcard"], "Canara Bank": ["canara"],
  "Union Bank of India": ["union bank"], "Bank of India": ["bank of india", "boi"],
  "Federal Bank": ["federal"], "Standard Chartered": ["standard chartered", "stanchart"],
  "HSBC": ["hsbc"], "IDBI Bank": ["idbi"], "Indian Bank": ["indian bank"],
  "American Express": ["amex", "american express"],
  "CSB Bank": ["csb", "jupiter"], "Slice": ["slice"], "Uni": ["uni"], "Kiwi": ["kiwi"],
  "Suryoday Small Finance Bank": ["suryoday"],
  "Unity Small Finance Bank": ["unity", "bharatpe"],
  "Equitas Small Finance Bank": ["equitas"],
  "ESAF Small Finance Bank": ["esaf"],
  "Utkarsh Small Finance Bank": ["utkarsh"],
  "Ujjivan Small Finance Bank": ["ujjivan"],
  "Jana Small Finance Bank": ["jana"],
  "Capital Small Finance Bank": ["capital small"],
  "Shivalik Small Finance Bank": ["shivalik"],
  "Karur Vysya Bank": ["kvb", "karur vysya"],
  "Bandhan Bank": ["bandhan"],
  "DCB Bank": ["dcb"],
  "Telangana State Co-operative Apex Bank": ["tgcab", "telangana apex"],
};

export const CATALOG_BANKS: CatalogBank[] = [
  { name: "HDFC Bank", brand: BRANDS["HDFC Bank"] ?? "HDFC Bank", keywords: KEYWORDS["HDFC Bank"] ?? [], aliases: ALIASES["HDFC Bank"] ?? [], gradient: GRADIENTS["HDFC Bank"] ?? ["#1e1b4b", "#6d28d9"] },
  { name: "SBI", brand: BRANDS["SBI"] ?? "SBI", keywords: KEYWORDS["SBI"] ?? [], aliases: ALIASES["SBI"] ?? [], gradient: GRADIENTS["SBI"] ?? ["#1e1b4b", "#6d28d9"] },
  { name: "SBI Card", brand: BRANDS["SBI Card"] ?? "SBI Card", keywords: KEYWORDS["SBI Card"] ?? [], aliases: ALIASES["SBI Card"] ?? [], gradient: GRADIENTS["SBI Card"] ?? ["#1e1b4b", "#6d28d9"] },
  { name: "ICICI Bank", brand: BRANDS["ICICI Bank"] ?? "ICICI Bank", keywords: KEYWORDS["ICICI Bank"] ?? [], aliases: ALIASES["ICICI Bank"] ?? [], gradient: GRADIENTS["ICICI Bank"] ?? ["#1e1b4b", "#6d28d9"] },
  { name: "Axis Bank", brand: BRANDS["Axis Bank"] ?? "Axis Bank", keywords: KEYWORDS["Axis Bank"] ?? [], aliases: ALIASES["Axis Bank"] ?? [], gradient: GRADIENTS["Axis Bank"] ?? ["#1e1b4b", "#6d28d9"] },
  { name: "Kotak Mahindra Bank", brand: BRANDS["Kotak Mahindra Bank"] ?? "Kotak Mahindra Bank", keywords: KEYWORDS["Kotak Mahindra Bank"] ?? [], aliases: ALIASES["Kotak Mahindra Bank"] ?? [], gradient: GRADIENTS["Kotak Mahindra Bank"] ?? ["#1e1b4b", "#6d28d9"] },
  { name: "Yes Bank", brand: BRANDS["Yes Bank"] ?? "Yes Bank", keywords: KEYWORDS["Yes Bank"] ?? [], aliases: ALIASES["Yes Bank"] ?? [], gradient: GRADIENTS["Yes Bank"] ?? ["#1e1b4b", "#6d28d9"] },
  { name: "IDFC FIRST Bank", brand: BRANDS["IDFC FIRST Bank"] ?? "IDFC FIRST Bank", keywords: KEYWORDS["IDFC FIRST Bank"] ?? [], aliases: ALIASES["IDFC FIRST Bank"] ?? [], gradient: GRADIENTS["IDFC FIRST Bank"] ?? ["#1e1b4b", "#6d28d9"] },
  { name: "AU Small Finance Bank", brand: BRANDS["AU Small Finance Bank"] ?? "AU Small Finance Bank", keywords: KEYWORDS["AU Small Finance Bank"] ?? [], aliases: ALIASES["AU Small Finance Bank"] ?? [], gradient: GRADIENTS["AU Small Finance Bank"] ?? ["#1e1b4b", "#6d28d9"] },
  { name: "RBL Bank", brand: BRANDS["RBL Bank"] ?? "RBL Bank", keywords: KEYWORDS["RBL Bank"] ?? [], aliases: ALIASES["RBL Bank"] ?? [], gradient: GRADIENTS["RBL Bank"] ?? ["#1e1b4b", "#6d28d9"] },
  { name: "IndusInd Bank", brand: BRANDS["IndusInd Bank"] ?? "IndusInd Bank", keywords: KEYWORDS["IndusInd Bank"] ?? [], aliases: ALIASES["IndusInd Bank"] ?? [], gradient: GRADIENTS["IndusInd Bank"] ?? ["#1e1b4b", "#6d28d9"] },
  { name: "Punjab National Bank", brand: BRANDS["Punjab National Bank"] ?? "Punjab National Bank", keywords: KEYWORDS["Punjab National Bank"] ?? [], aliases: ALIASES["Punjab National Bank"] ?? [], gradient: GRADIENTS["Punjab National Bank"] ?? ["#1e1b4b", "#6d28d9"] },
  { name: "Bank of Baroda", brand: BRANDS["Bank of Baroda"] ?? "Bank of Baroda", keywords: KEYWORDS["Bank of Baroda"] ?? [], aliases: ALIASES["Bank of Baroda"] ?? [], gradient: GRADIENTS["Bank of Baroda"] ?? ["#1e1b4b", "#6d28d9"] },
  { name: "Canara Bank", brand: BRANDS["Canara Bank"] ?? "Canara Bank", keywords: KEYWORDS["Canara Bank"] ?? [], aliases: ALIASES["Canara Bank"] ?? [], gradient: GRADIENTS["Canara Bank"] ?? ["#1e1b4b", "#6d28d9"] },
  { name: "Union Bank of India", brand: BRANDS["Union Bank of India"] ?? "Union Bank of India", keywords: KEYWORDS["Union Bank of India"] ?? [], aliases: ALIASES["Union Bank of India"] ?? [], gradient: GRADIENTS["Union Bank of India"] ?? ["#1e1b4b", "#6d28d9"] },
  { name: "Bank of India", brand: BRANDS["Bank of India"] ?? "Bank of India", keywords: KEYWORDS["Bank of India"] ?? [], aliases: ALIASES["Bank of India"] ?? [], gradient: GRADIENTS["Bank of India"] ?? ["#1e1b4b", "#6d28d9"] },
  { name: "Federal Bank", brand: BRANDS["Federal Bank"] ?? "Federal Bank", keywords: KEYWORDS["Federal Bank"] ?? [], aliases: ALIASES["Federal Bank"] ?? [], gradient: GRADIENTS["Federal Bank"] ?? ["#1e1b4b", "#6d28d9"] },
  { name: "Standard Chartered", brand: BRANDS["Standard Chartered"] ?? "Standard Chartered", keywords: KEYWORDS["Standard Chartered"] ?? [], aliases: ALIASES["Standard Chartered"] ?? [], gradient: GRADIENTS["Standard Chartered"] ?? ["#1e1b4b", "#6d28d9"] },
  { name: "HSBC", brand: BRANDS["HSBC"] ?? "HSBC", keywords: KEYWORDS["HSBC"] ?? [], aliases: ALIASES["HSBC"] ?? [], gradient: GRADIENTS["HSBC"] ?? ["#1e1b4b", "#6d28d9"] },
  { name: "IDBI Bank", brand: BRANDS["IDBI Bank"] ?? "IDBI Bank", keywords: KEYWORDS["IDBI Bank"] ?? [], aliases: ALIASES["IDBI Bank"] ?? [], gradient: GRADIENTS["IDBI Bank"] ?? ["#1e1b4b", "#6d28d9"] },
  { name: "Indian Bank", brand: BRANDS["Indian Bank"] ?? "Indian Bank", keywords: KEYWORDS["Indian Bank"] ?? [], aliases: ALIASES["Indian Bank"] ?? [], gradient: GRADIENTS["Indian Bank"] ?? ["#1e1b4b", "#6d28d9"] },
  { name: "American Express", brand: BRANDS["American Express"] ?? "American Express", keywords: KEYWORDS["American Express"] ?? [], aliases: ALIASES["American Express"] ?? [], gradient: GRADIENTS["American Express"] ?? ["#1e1b4b", "#6d28d9"] },
  { name: "CSB Bank", brand: BRANDS["CSB Bank"] ?? "CSB Bank", keywords: KEYWORDS["CSB Bank"] ?? [], aliases: ALIASES["CSB Bank"] ?? [], gradient: GRADIENTS["CSB Bank"] ?? ["#1e1b4b", "#6d28d9"] },
  { name: "Slice", brand: BRANDS["Slice"] ?? "Slice", keywords: KEYWORDS["Slice"] ?? [], aliases: ALIASES["Slice"] ?? [], gradient: GRADIENTS["Slice"] ?? ["#1e1b4b", "#6d28d9"] },
  { name: "Uni", brand: BRANDS["Uni"] ?? "Uni", keywords: KEYWORDS["Uni"] ?? [], aliases: ALIASES["Uni"] ?? [], gradient: GRADIENTS["Uni"] ?? ["#1e1b4b", "#6d28d9"] },
  { name: "Kiwi", brand: BRANDS["Kiwi"] ?? "Kiwi", keywords: KEYWORDS["Kiwi"] ?? [], aliases: ALIASES["Kiwi"] ?? [], gradient: GRADIENTS["Kiwi"] ?? ["#1e1b4b", "#6d28d9"] },
  { name: "Suryoday Small Finance Bank", brand: BRANDS["Suryoday Small Finance Bank"] ?? "Suryoday Small Finance Bank", keywords: KEYWORDS["Suryoday Small Finance Bank"] ?? [], aliases: ALIASES["Suryoday Small Finance Bank"] ?? [], gradient: GRADIENTS["Suryoday Small Finance Bank"] ?? ["#1e1b4b", "#6d28d9"] },
  { name: "Unity Small Finance Bank", brand: BRANDS["Unity Small Finance Bank"] ?? "Unity Small Finance Bank", keywords: KEYWORDS["Unity Small Finance Bank"] ?? [], aliases: ALIASES["Unity Small Finance Bank"] ?? [], gradient: GRADIENTS["Unity Small Finance Bank"] ?? ["#1e1b4b", "#6d28d9"] },
  { name: "Equitas Small Finance Bank", brand: BRANDS["Equitas Small Finance Bank"] ?? "Equitas Small Finance Bank", keywords: KEYWORDS["Equitas Small Finance Bank"] ?? [], aliases: ALIASES["Equitas Small Finance Bank"] ?? [], gradient: GRADIENTS["Equitas Small Finance Bank"] ?? ["#1e1b4b", "#6d28d9"] },
  { name: "ESAF Small Finance Bank", brand: BRANDS["ESAF Small Finance Bank"] ?? "ESAF Small Finance Bank", keywords: KEYWORDS["ESAF Small Finance Bank"] ?? [], aliases: ALIASES["ESAF Small Finance Bank"] ?? [], gradient: GRADIENTS["ESAF Small Finance Bank"] ?? ["#1e1b4b", "#6d28d9"] },
  { name: "Utkarsh Small Finance Bank", brand: BRANDS["Utkarsh Small Finance Bank"] ?? "Utkarsh Small Finance Bank", keywords: KEYWORDS["Utkarsh Small Finance Bank"] ?? [], aliases: ALIASES["Utkarsh Small Finance Bank"] ?? [], gradient: GRADIENTS["Utkarsh Small Finance Bank"] ?? ["#1e1b4b", "#6d28d9"] },
  { name: "Ujjivan Small Finance Bank", brand: BRANDS["Ujjivan Small Finance Bank"] ?? "Ujjivan Small Finance Bank", keywords: KEYWORDS["Ujjivan Small Finance Bank"] ?? [], aliases: ALIASES["Ujjivan Small Finance Bank"] ?? [], gradient: GRADIENTS["Ujjivan Small Finance Bank"] ?? ["#1e1b4b", "#6d28d9"] },
  { name: "Jana Small Finance Bank", brand: BRANDS["Jana Small Finance Bank"] ?? "Jana Small Finance Bank", keywords: KEYWORDS["Jana Small Finance Bank"] ?? [], aliases: ALIASES["Jana Small Finance Bank"] ?? [], gradient: GRADIENTS["Jana Small Finance Bank"] ?? ["#1e1b4b", "#6d28d9"] },
  { name: "Capital Small Finance Bank", brand: BRANDS["Capital Small Finance Bank"] ?? "Capital Small Finance Bank", keywords: KEYWORDS["Capital Small Finance Bank"] ?? [], aliases: ALIASES["Capital Small Finance Bank"] ?? [], gradient: GRADIENTS["Capital Small Finance Bank"] ?? ["#1e1b4b", "#6d28d9"] },
  { name: "Shivalik Small Finance Bank", brand: BRANDS["Shivalik Small Finance Bank"] ?? "Shivalik Small Finance Bank", keywords: KEYWORDS["Shivalik Small Finance Bank"] ?? [], aliases: ALIASES["Shivalik Small Finance Bank"] ?? [], gradient: GRADIENTS["Shivalik Small Finance Bank"] ?? ["#1e1b4b", "#6d28d9"] },
  { name: "Karur Vysya Bank", brand: BRANDS["Karur Vysya Bank"] ?? "Karur Vysya Bank", keywords: KEYWORDS["Karur Vysya Bank"] ?? [], aliases: ALIASES["Karur Vysya Bank"] ?? [], gradient: GRADIENTS["Karur Vysya Bank"] ?? ["#1e1b4b", "#6d28d9"] },
  { name: "Bandhan Bank", brand: BRANDS["Bandhan Bank"] ?? "Bandhan Bank", keywords: KEYWORDS["Bandhan Bank"] ?? [], aliases: ALIASES["Bandhan Bank"] ?? [], gradient: GRADIENTS["Bandhan Bank"] ?? ["#1e1b4b", "#6d28d9"] },
  { name: "DCB Bank", brand: BRANDS["DCB Bank"] ?? "DCB Bank", keywords: KEYWORDS["DCB Bank"] ?? [], aliases: ALIASES["DCB Bank"] ?? [], gradient: GRADIENTS["DCB Bank"] ?? ["#1e1b4b", "#6d28d9"] },
  { name: "Telangana State Co-operative Apex Bank", brand: BRANDS["Telangana State Co-operative Apex Bank"] ?? "Telangana State Co-operative Apex Bank", keywords: KEYWORDS["Telangana State Co-operative Apex Bank"] ?? [], aliases: ALIASES["Telangana State Co-operative Apex Bank"] ?? [], gradient: GRADIENTS["Telangana State Co-operative Apex Bank"] ?? ["#1e1b4b", "#6d28d9"] },
];

const c = (
  bank: string, name: string, type: "Credit" | "Debit",
  networks: string[], tier: string, rewardType: string, placeholder = false,
): CatalogCard => ({
  id: `${bank}-${name}`.toLowerCase().replace(/\+/g, "-plus").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""),
  bank, name, type, networks, tier, rewardType, annualFee: null,
  ...(placeholder ? { placeholder: true } : {}),
});

const rc = (
  bank: string, name: string, type: "Credit" | "Debit", networks: string[],
  tier: string, sourceUrl: string,
  extra: Partial<CatalogCard> = {},
): CatalogCard => ({
  ...c(bank, name, type, networks, tier, "Reward points (not verified)"),
  sourceUrl, lastVerified: "2026-12-19", status: "active", ...extra,
});

export const CARD_CATALOG: CatalogCard[] = [
  c("HDFC Bank", "Infinia", "Credit", ["Visa"], "Super Premium", "Reward points"),
  c("HDFC Bank", "Diners Club Black", "Credit", ["Diners"], "Super Premium", "Reward points"),
  c("HDFC Bank", "Regalia Gold", "Credit", ["Visa", "Mastercard"], "Premium", "Reward points"),
  c("HDFC Bank", "Millennia", "Credit", ["Mastercard", "Visa"], "Mid", "Cashback"),
  c("HDFC Bank", "MoneyBack+", "Credit", ["Mastercard", "Visa"], "Entry", "Reward points"),
  c("HDFC Bank", "Swiggy HDFC", "Credit", ["Mastercard"], "Co-brand", "Cashback"),
  c("HDFC Bank", "Tata Neu Infinity", "Credit", ["Visa", "RuPay"], "Co-brand", "NeuCoins"),
  c("SBI Card", "Cashback", "Credit", ["Visa"], "Mid", "Cashback"),
  c("SBI Card", "SimplyCLICK", "Credit", ["Visa"], "Entry", "Reward points"),
  c("SBI Card", "SimplySAVE", "Credit", ["Visa", "Mastercard", "RuPay"], "Entry", "Reward points"),
  c("SBI Card", "Elite", "Credit", ["Visa"], "Premium", "Reward points"),
  c("SBI Card", "BPCL SBI Card", "Credit", ["Visa", "RuPay"], "Co-brand", "Fuel rewards"),
  c("SBI Card", "Air India Signature", "Credit", ["Visa"], "Co-brand", "Travel points"),
  c("ICICI Bank", "Amazon Pay", "Credit", ["Visa"], "Co-brand", "Cashback"),
  c("ICICI Bank", "Coral", "Credit", ["Visa", "Mastercard", "RuPay"], "Entry", "Reward points"),
  c("ICICI Bank", "Sapphiro", "Credit", ["Visa", "Mastercard"], "Premium", "Reward points"),
  c("ICICI Bank", "Rubyx", "Credit", ["Visa", "Mastercard"], "Mid", "Reward points"),
  c("Axis Bank", "Flipkart Axis", "Credit", ["Mastercard"], "Co-brand", "Cashback"),
  c("Axis Bank", "Ace", "Credit", ["Visa"], "Mid", "Cashback"),
  c("Axis Bank", "Magnus", "Credit", ["Visa", "Mastercard"], "Premium", "EDGE points"),
  c("Axis Bank", "Airtel Axis", "Credit", ["Mastercard"], "Co-brand", "Cashback"),
  c("Axis Bank", "My Zone", "Credit", ["Visa"], "Entry", "EDGE points"),
  c("Kotak Mahindra Bank", "League Platinum", "Credit", ["Visa"], "Entry", "Reward points"),
  c("Kotak Mahindra Bank", "Myntra Kotak", "Credit", ["Visa"], "Co-brand", "Cashback"),
  c("Yes Bank", "First Preferred", "Credit", ["Visa"], "Mid", "Reward points"),
  c("IDFC FIRST Bank", "Wealth", "Credit", ["Visa"], "Mid", "Reward points"),
  c("IDFC FIRST Bank", "Select", "Credit", ["Visa"], "Mid", "Reward points"),
  c("IDFC FIRST Bank", "Millennia", "Credit", ["Visa"], "Entry", "Reward points"),
  c("AU Small Finance Bank", "LIT", "Credit", ["Visa"], "Entry", "Reward points"),
  c("AU Small Finance Bank", "Altura", "Credit", ["Visa", "RuPay"], "Entry", "Reward points"),
  c("RBL Bank", "ShopRite", "Credit", ["Mastercard"], "Entry", "Reward points"),
  c("IndusInd Bank", "Legend", "Credit", ["Visa"], "Premium", "Reward points"),
  c("IndusInd Bank", "Tiger", "Credit", ["Visa"], "Premium", "Reward points"),
  c("American Express", "Membership Rewards", "Credit", ["Amex"], "Mid", "MR points"),
  c("American Express", "SmartEarn", "Credit", ["Amex"], "Entry", "Reward points"),
  c("American Express", "Platinum Travel", "Credit", ["Amex"], "Premium", "MR points"),
  c("Standard Chartered", "Ultimate", "Credit", ["Visa"], "Premium", "Reward points"),
  c("HSBC", "Cashback", "Credit", ["Visa"], "Mid", "Cashback"),
  c("Federal Bank", "Scapia", "Credit", ["Visa"], "Co-brand", "Coins"),
  c("Bank of Baroda", "BOBCARD ONE", "Credit", ["Visa"], "Mid", "Reward points"),
  // Extra pick-list cards supplied by Krish (19 Dec 2026): names for
  // pick-lists only — verify networks, variants and availability on each
  // issuer site; some may be discontinued or renamed. No offers inside,
  // annual fees null (unverified), reward type is a generic label only.
  c("HDFC Bank", "Diners Club Privilege", "Credit", ["Diners"], "Premium", "Reward points"),
  c("HDFC Bank", "Freedom", "Credit", ["Mastercard"], "Entry", "Reward points"),
  c("HDFC Bank", "Pixel Play", "Credit", ["Visa"], "Mid", "Reward points"),
  c("HDFC Bank", "Pixel Go", "Credit", ["Visa"], "Entry", "Reward points"),
  c("HDFC Bank", "IndianOil HDFC", "Credit", ["Visa", "RuPay"], "Co-brand", "Fuel rewards"),
  c("HDFC Bank", "Marriott Bonvoy HDFC", "Credit", ["Visa"], "Premium", "Travel points"),
  c("HDFC Bank", "Tata Neu Plus", "Credit", ["Visa", "RuPay"], "Co-brand", "NeuCoins"),
  c("HDFC Bank", "Shoppers Stop HDFC", "Credit", ["Mastercard"], "Co-brand", "Reward points"),
  c("HDFC Bank", "Paytm HDFC Bank", "Credit", ["Visa"], "Co-brand", "Reward points"),
  c("HDFC Bank", "Regalia", "Credit", ["Visa", "Mastercard"], "Premium", "Reward points"),
  c("SBI Card", "Prime", "Credit", ["Visa"], "Premium", "Reward points"),
  c("SBI Card", "Pulse", "Credit", ["Visa"], "Premium", "Reward points"),
  c("SBI Card", "Aurum", "Credit", ["Visa"], "Super Premium", "Reward points"),
  c("SBI Card", "IRCTC SBI Card Premier", "Credit", ["Visa"], "Co-brand", "Travel rewards"),
  c("SBI Card", "Myntra SBI Card", "Credit", ["Visa"], "Co-brand", "Cashback"),
  c("SBI Card", "Titan SBI Card", "Credit", ["Visa"], "Co-brand", "Reward points"),
  c("SBI Card", "Apollo SBI Card", "Credit", ["Visa"], "Co-brand", "Reward points"),
  c("SBI Card", "Yatra SBI Card", "Credit", ["Visa"], "Co-brand", "Travel points"),
  c("SBI Card", "Reliance SBI Card", "Credit", ["Visa"], "Co-brand", "Reward points"),
  c("SBI Card", "Paytm SBI Card", "Credit", ["Visa"], "Co-brand", "Reward points"),
  c("SBI Card", "Lifestyle Home Centre SBI Card", "Credit", ["Visa"], "Co-brand", "Reward points"),
  c("ICICI Bank", "Platinum Chip", "Credit", ["Visa"], "Entry", "Reward points"),
  c("ICICI Bank", "Emeralde Private Metal", "Credit", ["Visa"], "Super Premium", "Reward points"),
  c("ICICI Bank", "MakeMyTrip ICICI", "Credit", ["Mastercard"], "Co-brand", "Travel points"),
  c("ICICI Bank", "HPCL Super Saver", "Credit", ["Visa"], "Co-brand", "Fuel rewards"),
  c("ICICI Bank", "Manchester United Platinum", "Credit", ["Visa"], "Co-brand", "Reward points"),
  c("ICICI Bank", "Adani One ICICI", "Credit", ["Visa"], "Co-brand", "Travel points"),
  c("ICICI Bank", "Times Black ICICI", "Credit", ["Visa"], "Super Premium", "Reward points"),
  c("ICICI Bank", "Instant Platinum", "Credit", ["Visa"], "Entry", "Reward points"),
  c("ICICI Bank", "Emirates Skywards", "Credit", ["Mastercard"], "Co-brand", "Travel points"),
  c("Axis Bank", "Atlas", "Credit", ["Visa"], "Premium", "Travel points"),
  c("Axis Bank", "Reserve", "Credit", ["Visa"], "Super Premium", "Reward points"),
  c("Axis Bank", "Privilege", "Credit", ["Visa"], "Premium", "Reward points"),
  c("Axis Bank", "Select", "Credit", ["Visa"], "Premium", "Reward points"),
  c("Axis Bank", "Neo", "Credit", ["Visa"], "Entry", "Reward points"),
  c("Axis Bank", "Samsung Axis Signature", "Credit", ["Visa"], "Co-brand", "Cashback"),
  c("Axis Bank", "Samsung Axis Infinite", "Credit", ["Visa"], "Premium", "Cashback"),
  c("Axis Bank", "Horizon", "Credit", ["Visa"], "Premium", "Travel points"),
  c("Axis Bank", "IndianOil Axis", "Credit", ["Visa", "RuPay"], "Co-brand", "Fuel rewards"),
  c("Axis Bank", "Rewards", "Credit", ["Visa"], "Mid", "Reward points"),
  c("Axis Bank", "Buzz", "Credit", ["Visa"], "Entry", "Reward points"),
  c("Axis Bank", "Pride Platinum", "Credit", ["Visa"], "Mid", "Reward points"),
  c("Kotak Mahindra Bank", "White Reserve", "Credit", ["Visa"], "Super Premium", "Reward points"),
  c("Kotak Mahindra Bank", "Royale Signature", "Credit", ["Visa"], "Premium", "Reward points"),
  rc("Kotak Mahindra Bank", "Mojo Platinum", "Credit", ["Visa"], "Mid", "https://www.kotak.bank.in/en/personal-banking/cards/credit-cards/mojo-platinum-credit-card/value-chart.html", { status: "discontinued" }),
  c("Kotak Mahindra Bank", "811 #DreamDifferent", "Credit", ["Visa"], "Entry", "Reward points"),
  c("Kotak Mahindra Bank", "IndiGo Kotak 6E Rewards", "Credit", ["Visa"], "Co-brand", "Travel points"),
  c("Kotak Mahindra Bank", "PVR Kotak Platinum", "Credit", ["Visa"], "Co-brand", "Reward points"),
  c("Kotak Mahindra Bank", "Zen Signature", "Credit", ["Visa"], "Premium", "Reward points"),
  c("Yes Bank", "Marquee", "Credit", ["Visa"], "Super Premium", "Reward points"),
  c("Yes Bank", "First Exclusive", "Credit", ["Visa"], "Premium", "Reward points"),
  c("Yes Bank", "Paisa Save", "Credit", ["RuPay"], "Entry", "Cashback"),
  c("Yes Bank", "Elite", "Credit", ["Mastercard"], "Premium", "Reward points"),
  c("Yes Bank", "Select", "Credit", ["Visa"], "Mid", "Reward points"),
  c("IDFC FIRST Bank", "WOW", "Credit", ["Visa"], "Mid", "Reward points"),
  c("IDFC FIRST Bank", "Classic", "Credit", ["Visa"], "Entry", "Reward points"),
  c("IDFC FIRST Bank", "Power", "Credit", ["Visa"], "Mid", "Fuel rewards"),
  c("IDFC FIRST Bank", "Mayura Metal", "Credit", ["Visa"], "Super Premium", "Reward points"),
  c("IDFC FIRST Bank", "Ashva Metal", "Credit", ["Visa"], "Super Premium", "Reward points"),
  c("AU Small Finance Bank", "Zenith", "Credit", ["Visa"], "Premium", "Reward points"),
  c("AU Small Finance Bank", "Zenith+", "Credit", ["Visa"], "Super Premium", "Reward points"),
  c("AU Small Finance Bank", "Vetta", "Credit", ["Visa"], "Premium", "Reward points"),
  c("AU Small Finance Bank", "Altura Plus", "Credit", ["Visa"], "Mid", "Reward points"),
  c("AU Small Finance Bank", "Ixigo AU", "Credit", ["Visa"], "Co-brand", "Travel points"),
  c("RBL Bank", "Platinum Maxima", "Credit", ["Mastercard"], "Mid", "Reward points"),
  c("RBL Bank", "Insignia Preferred Banking", "Credit", ["Visa"], "Super Premium", "Reward points"),
  c("RBL Bank", "World Safari", "Credit", ["Mastercard"], "Premium", "Travel points"),
  c("RBL Bank", "Play", "Credit", ["Mastercard"], "Entry", "Reward points"),
  c("RBL Bank", "IndianOil XTRA", "Credit", ["Mastercard"], "Co-brand", "Fuel rewards"),
  c("RBL Bank", "Bajaj Finserv SuperCard", "Credit", ["Mastercard"], "Co-brand", "Reward points"),
  c("RBL Bank", "Icon", "Credit", ["Mastercard"], "Premium", "Reward points"),
  c("IndusInd Bank", "Platinum Aura Edge", "Credit", ["Visa"], "Mid", "Reward points"),
  c("IndusInd Bank", "Pioneer Heritage", "Credit", ["Visa"], "Super Premium", "Reward points"),
  c("IndusInd Bank", "EazyDiner IndusInd", "Credit", ["Visa"], "Co-brand", "Reward points"),
  c("IndusInd Bank", "Iconia", "Credit", ["Amex"], "Premium", "Reward points"),
  c("IndusInd Bank", "Celesta", "Credit", ["Amex"], "Premium", "Reward points"),
  c("IndusInd Bank", "Nexxt", "Credit", ["Mastercard"], "Mid", "Reward points"),
  c("American Express", "Platinum Charge", "Credit", ["Amex"], "Super Premium", "Reward points"),
  c("American Express", "Gold Charge", "Credit", ["Amex"], "Premium", "Reward points"),
  c("American Express", "Platinum Reserve", "Credit", ["Amex"], "Premium", "Reward points"),
  c("Standard Chartered", "Smart", "Credit", ["Visa"], "Entry", "Reward points"),
  c("Standard Chartered", "Super Value Titanium", "Credit", ["Mastercard"], "Mid", "Reward points"),
  c("Standard Chartered", "DigiSmart", "Credit", ["Visa"], "Entry", "Reward points"),
  c("Standard Chartered", "Platinum Rewards", "Credit", ["Visa"], "Mid", "Reward points"),
  c("Standard Chartered", "EaseMyTrip", "Credit", ["Visa"], "Co-brand", "Travel points"),
  c("Standard Chartered", "Visa Infinite", "Credit", ["Visa"], "Premium", "Reward points"),
  c("HSBC", "Premier", "Credit", ["Mastercard"], "Premium", "Reward points"),
  c("HSBC", "Visa Platinum", "Credit", ["Visa"], "Mid", "Reward points"),
  c("HSBC", "Live+", "Credit", ["Visa"], "Mid", "Cashback"),
  c("HSBC", "TravelOne", "Credit", ["Mastercard"], "Premium", "Travel points"),
  c("HSBC", "Smart Value", "Credit", ["Visa"], "Entry", "Reward points"),
  c("Federal Bank", "Signet", "Credit", ["Visa"], "Mid", "Reward points"),
  c("Federal Bank", "Celesta", "Credit", ["Visa"], "Premium", "Reward points"),
  c("Federal Bank", "Imperio", "Credit", ["Visa"], "Mid", "Reward points"),
  c("Federal Bank", "OneCard", "Credit", ["Visa"], "Co-brand", "Reward points"),
  c("Bank of Baroda", "BOBCARD Eterna", "Credit", ["Visa"], "Premium", "Reward points"),
  c("Bank of Baroda", "BOBCARD Premier", "Credit", ["Visa"], "Premium", "Reward points"),
  c("Bank of Baroda", "BOBCARD Easy", "Credit", ["Visa"], "Entry", "Reward points"),
  c("Bank of Baroda", "BOBCARD Varunah", "Credit", ["Visa"], "Premium", "Reward points"),
  c("Bank of Baroda", "BOBCARD Select", "Credit", ["Visa"], "Mid", "Reward points"),
  c("Punjab National Bank", "Platinum", "Credit", ["Visa"], "Mid", "Reward points"),
  c("Punjab National Bank", "Select", "Credit", ["Visa"], "Premium", "Reward points"),
  c("Punjab National Bank", "RuPay Platinum", "Credit", ["RuPay"], "Mid", "Reward points"),
  c("CSB Bank", "Jupiter Edge CSB Bank RuPay", "Credit", ["RuPay"], "Co-brand", "Cashback"),
  c("Slice", "Slice Super Card", "Credit", ["Visa"], "Co-brand", "Reward points"),
  c("Uni", "Uni Pay 1/3rd Card", "Credit", ["Visa"], "Co-brand", "Reward points"),
  c("Kiwi", "Kiwi RuPay", "Credit", ["RuPay"], "Co-brand", "Cashback"),
  // Appendix starter inventory (master spec): cards the owner holds.
  // Names for pick-lists only — benefits/fees NOT verified (annualFee null,
  // generic reward label); verify variants/networks on each bank site.
  c("HDFC Bank", "Business Regalia", "Credit", ["Visa", "Mastercard"], "Premium", "Reward points (not verified)"),
  c("HDFC Bank", "BizPower", "Credit", ["Visa", "Mastercard"], "Mid", "Reward points (not verified)"),
  c("Axis Bank", "NEO RuPay", "Credit", ["RuPay"], "Entry", "Reward points (not verified)"),
  c("IndusInd Bank", "Signature Legend", "Credit", ["Visa"], "Premium", "Reward points (not verified)"),
  // Named debit cards from the same appendix (not placeholders).
  c("IndusInd Bank", "Platinum Plus Debit", "Debit", ["Visa", "Mastercard", "RuPay"], "Mid", "Reward points (not verified)"),
  c("HDFC Bank", "Millennia Debit", "Debit", ["Visa", "Mastercard", "RuPay"], "Mid", "Reward points (not verified)"),
  c("HDFC Bank", "Women Advantage Debit", "Debit", ["Visa", "Mastercard", "RuPay"], "Entry", "Reward points (not verified)"),

  // Card Researcher sweep 2026-12-19: verified on official issuer pages /
  // press releases / exchange filings (sourceUrl per card). Fees only where
  // the official source stated them; benefits NOT verified (generic label).
  rc("Suryoday Small Finance Bank", "RuPay Platinum Secured", "Credit", ["RuPay"], "Entry", "https://suryoday.bank.in/press-release/ssfb-launches-secured-credit-card-backed-by-fixed-deposits/", { joiningFee: 0, annualFee: 0 }),
  rc("Suryoday Small Finance Bank", "RuPay Select Secured", "Credit", ["RuPay"], "Premium", "https://suryoday.bank.in/press-release/ssfb-launches-secured-credit-card-backed-by-fixed-deposits/", { joiningFee: 0, annualFee: 0 }),
  rc("Unity Small Finance Bank", "BharatPe", "Credit", ["RuPay"], "Co-brand", "https://unity.bank.in/personal-banking/cards/credit-card/usfb-bharatpe-credit-card", { joiningFee: 0, annualFee: 0 }),
  rc("AU Small Finance Bank", "KOSMO", "Credit", ["RuPay"], "Co-brand", "https://www.au.bank.in/bn/pdfs/press-release/2025/au-small-finance-bank-partners-with-kiwi-for-credit-on-upi-launches-au-kosmo-credit-card---18th-september-2025.pdf", { annualFee: 0 }),
  rc("AU Small Finance Bank", "CA Metal", "Credit", [], "Premium", "https://www.au.bank.in/pdfs/press-release/2025/au-small-finance-bank-launches-exclusive-banking-program-for-chartered-accountants-in-partnership-with-icai---2nd-december-2025.pdf", { joiningFee: 0, annualFee: 0 }),
  rc("AU Small Finance Bank", "Paytm AU", "Credit", ["RuPay"], "Co-brand", "https://www.au.bank.in/gu/pdfs/press-release/2026/Press-Release_AU-Small-inance-Bank-and-Paytm-partner-to-launch-Indias-first-Family-Lounge-Access-RuPay-Credit-Card.pdf", { joiningFee: 0, annualFee: 0 }),
  rc("AU Small Finance Bank", "Zaggle Retail", "Credit", ["Visa", "RuPay"], "Co-brand", "https://www.au.bank.in/bn/pdfs/press-release/2026/Press-Release-AU--Bank-and-zaggle-Launch-Co-Branded-Credit-Car-9th-July-2026.pdf"),
  rc("AU Small Finance Bank", "CheQ AU", "Credit", ["Visa", "RuPay"], "Co-brand", "https://www.au.bank.in/bn/pdfs/press-release/2026/Press-Release-CheQ-and-AU-Small-Finance-Bank-launch-Indias-First-Co-branded-LED-Credit-Card.pdf", { annualFee: 499 }),
  rc("Equitas Small Finance Bank", "Tiga", "Credit", [], "Entry", "https://credithub.equitas.bank.in/CreditHub/Onboarding/Process"),
  rc("Equitas Small Finance Bank", "Selfe", "Credit", [], "Mid", "https://credithub.equitas.bank.in/CreditHub/Onboarding/Process", { joiningFee: 0, annualFee: 1000 }),
  rc("Equitas Small Finance Bank", "PowerMiles", "Credit", [], "Premium", "https://credithub.equitas.bank.in/CreditHub/Onboarding/Process", { joiningFee: 5000, annualFee: 5000 }),
  rc("ESAF Small Finance Bank", "INORI RuPay Platinum", "Credit", ["RuPay"], "Mid", "https://nsearchives.nseindia.com/corporate/ESAFSFB_28082024192125_SEIntimationLaunchofCreditCard.pdf"),
  rc("Utkarsh Small Finance Bank", "Wish", "Credit", [], "Entry", "https://www.utkarsh.bank.in/personal/cards/credit-card/wish-credit-card", { joiningFee: 0, annualFee: 0 }),
  rc("Utkarsh Small Finance Bank", "SmartGen", "Credit", [], "Entry", "https://www.utkarsh.bank.in/personal/cards/credit-card/smartgen", { joiningFee: 0, annualFee: 199 }),
  rc("Ujjivan Small Finance Bank", "International RuPay Select Debit", "Debit", ["RuPay"], "Premium", "https://www.ujjivansfb.bank.in/press-release/Launches-International-RuPay-Select-Debit-Card-jul-03-2025"),
  rc("Jana Small Finance Bank", "RuPay Select Debit", "Debit", ["RuPay"], "Premium", "https://www.jana.bank.in/debit-cards/rupay-debit-card/"),
  rc("Capital Small Finance Bank", "Classic Debit", "Debit", ["RuPay"], "Entry", "https://www.capital.bank.in/assets/downloads/Capital_Bank_Classic_Debit_Card_User_Guide.pdf", { annualFee: 149 }),
  rc("Shivalik Small Finance Bank", "RuPay Platinum Debit", "Debit", ["RuPay"], "Mid", "https://shivalik.bank.in/service/debit-cards"),
  rc("Karur Vysya Bank", "Oura", "Credit", ["Visa"], "Mid", "https://www.kvb.bank.in/personal/cards/kvb-credit-cards/kvb-credit-card/"),
  rc("Karur Vysya Bank", "Samara", "Credit", ["Visa"], "Premium", "https://www.kvb.bank.in/personal/cards/kvb-credit-cards/kvb-credit-card/"),
  rc("Karur Vysya Bank", "Alturas", "Credit", ["Visa"], "Super Premium", "https://www.kvb.bank.in/personal/cards/kvb-credit-cards/kvb-credit-card/"),
  rc("Karur Vysya Bank", "Eternis", "Credit", ["Visa"], "Super Premium", "https://www.kvb.bank.in/personal/cards/kvb-credit-cards/kvb-credit-card/"),
  rc("DCB Bank", "PayLess Select", "Credit", ["RuPay"], "Mid", "https://www.dcb.bank.in/personal/cards/secured-card/dcb-payless-select-card", { joiningFee: 0 }),
  rc("DCB Bank", "PayLess Platinum", "Credit", ["RuPay"], "Mid", "https://www.dcb.bank.in/blog-details/smart-spending-with-a-secured-credit-card"),
  rc("Yes Bank", "novio", "Credit", [], "Entry", "https://www.yes.bank.in/personal-banking/yes-individual/cards/credit-cards/novio-credit-card", { joiningFee: 0, annualFee: 0 }),
  rc("Telangana State Co-operative Apex Bank", "RuPay Select Debit", "Debit", ["RuPay"], "Premium", "https://tgcab.bank.in/news-and-events/rupay-select-debit-card-launch-at-tgcab"),
  rc("Bank of Baroda", "bob Bhoomi RuPay Select Debit", "Debit", ["RuPay"], "Premium", "https://bankofbaroda.bank.in/digital-products/cards/debit-cards/rupay-select-debit-card", { joiningFee: 500, annualFee: 500 }),
  rc("Axis Bank", "Google Pay Flex", "Credit", ["RuPay"], "Co-brand", "https://www.axis.bank.in/docs/default-source/press-releases/google-pay-17-12-25.pdf"),
  rc("Axis Bank", "super.money RuPay", "Credit", ["RuPay"], "Co-brand", "https://www.axis.bank.in/about-us/press-releases/axis-bank-super-money-launch-rupay-powered-cashback-credit-card"),
  rc("Axis Bank", "Scapia Axis", "Credit", ["Mastercard", "RuPay"], "Co-brand", "https://www.axis.bank.in/docs/default-source/press-releases/axis-bank-and-scapia-launch-03-09-2026.pdf", { joiningFee: 0, annualFee: 0 }),
  rc("Axis Bank", "IndiGo Axis", "Credit", ["RuPay", "Visa"], "Co-brand", "https://www.axis.bank.in/about-us/press-releases/unlock-more-with-every-swipe-axis-bank-and-indigo-unveil-co-branded-credit-cards-to-redefine-travel-and-lifestyle-experiences"),
  rc("Axis Bank", "IndiGo Axis Premium", "Credit", ["RuPay", "Visa"], "Premium", "https://www.axis.bank.in/about-us/press-releases/unlock-more-with-every-swipe-axis-bank-and-indigo-unveil-co-branded-credit-cards-to-redefine-travel-and-lifestyle-experiences"),
  rc("IndusInd Bank", "CRED RuPay", "Credit", ["RuPay"], "Co-brand", "https://www.indusind.bank.in/in/en/about-us/mediabrand/FY/2025-2026/September/launch-of-cred-indusInd-bank-rupay-credit-card.html", { joiningFee: 0 }),
  rc("IDFC FIRST Bank", "IndiGo IDFC FIRST", "Credit", ["Mastercard", "RuPay"], "Co-brand", "https://www.idfcfirst.bank.in/content/dam/idfcfirstbank/pdf/news-media/press-release/Press-Release-IDFC-FIRST-18-Aug-2025.pdf", { joiningFee: 4999 }),
  rc("IDFC FIRST Bank", "FIRST EA₹N", "Credit", ["RuPay"], "Entry", "https://www.idfcfirst.bank.in/content/dam/IDFCFirstBank/PDF/MITC-Document-Customer.pdf", { joiningFee: 499, annualFee: 499 }),
  rc("Indian Bank", "Indian Bank One", "Credit", ["Visa", "RuPay"], "Co-brand", "https://indianbank.bank.in/documents/d/guest/indian-bank-launches-the-indian-bank-one-co-branded-credit-card-a-tech-enabled-credit-card-powered-by-visa-and-rupay"),
  rc("Federal Bank", "Fed StarBiz", "Credit", ["RuPay", "Visa"], "Business", "https://www.federal.bank.in/documents/10180/1124395406/Federal%20Bank%20in%20collaboration%20with%20NPCI%20and%20Visa%20Launches%20Fed%20StarBiz%20-%20Credit%20Card%20Linked%20to%20ODCC%20Accounts"),
  rc("Punjab National Bank", "PNB Zaggle Twin", "Credit", ["Visa", "RuPay"], "Co-brand", "https://pnb.bank.in/downloadprocess.aspx?fid=0AQ4aFMwvPKYGqoppwmBwQ=="),
  rc("SBI Card", "IndiGo SBI Card", "Credit", ["Mastercard", "RuPay"], "Co-brand", "https://nsearchives.nseindia.com/corporate/SBICARDS_25092025123444_SEFilingPressRelease.pdf", { joiningFee: 1499, annualFee: 1499 }),
  rc("SBI Card", "IndiGo SBI Card ELITE", "Credit", ["Mastercard", "RuPay"], "Premium", "https://nsearchives.nseindia.com/corporate/SBICARDS_25092025123444_SEFilingPressRelease.pdf", { joiningFee: 4999, annualFee: 4999 }),
  rc("SBI Card", "Flipkart SBI Card", "Credit", [], "Co-brand", "https://www.sbicard.com/sbi-card-en/assets/docs/pdf/who-we-are/notices/SBICards-Earnings-Call-Transcript-Q2-FY26.pdf"),
  // Discontinued / closed to new sourcing — official evidence; existing
  // holders may still hold these, so they stay pickable but labelled.
  rc("Axis Bank", "Vistara", "Credit", [], "Mid", "https://www.axis.bank.in/cards/credit-card/axis-bank-vistara-credit-card", { status: "discontinued" }),
  rc("Axis Bank", "Vistara Signature", "Credit", [], "Premium", "https://www.axis.bank.in/cards/credit-card/axis-bank-vistara-signature-credit-card", { status: "discontinued" }),
  rc("Axis Bank", "Vistara Infinite", "Credit", [], "Super Premium", "https://www.axis.bank.in/cards/credit-card/axis-bank-vistara-infinite-credit-card", { status: "discontinued" }),
  rc("Kotak Mahindra Bank", "Fortune Gold", "Credit", [], "Mid", "https://www.kotak.bank.in/en/personal-banking/cards/credit-cards/mojo-platinum-credit-card/value-chart.html", { status: "discontinued" }),
  // Generic debit tiers per bank — pick-list placeholders, not verified products.
  c("HDFC Bank", "Classic Debit", "Debit", ["Visa", "Mastercard", "RuPay"], "Entry", "Reward points", true),
  c("HDFC Bank", "Platinum Debit", "Debit", ["Visa", "Mastercard", "RuPay"], "Mid", "Reward points", true),
  c("HDFC Bank", "Signature / Premium Debit", "Debit", ["Visa", "Mastercard", "RuPay"], "Premium", "Reward points", true),
  c("SBI", "Classic Debit", "Debit", ["Visa", "Mastercard", "RuPay"], "Entry", "Reward points", true),
  c("SBI", "Platinum Debit", "Debit", ["Visa", "Mastercard", "RuPay"], "Mid", "Reward points", true),
  c("SBI", "Signature / Premium Debit", "Debit", ["Visa", "Mastercard", "RuPay"], "Premium", "Reward points", true),
  c("ICICI Bank", "Classic Debit", "Debit", ["Visa", "Mastercard", "RuPay"], "Entry", "Reward points", true),
  c("ICICI Bank", "Platinum Debit", "Debit", ["Visa", "Mastercard", "RuPay"], "Mid", "Reward points", true),
  c("ICICI Bank", "Signature / Premium Debit", "Debit", ["Visa", "Mastercard", "RuPay"], "Premium", "Reward points", true),
  c("Axis Bank", "Classic Debit", "Debit", ["Visa", "Mastercard", "RuPay"], "Entry", "Reward points", true),
  c("Axis Bank", "Platinum Debit", "Debit", ["Visa", "Mastercard", "RuPay"], "Mid", "Reward points", true),
  c("Axis Bank", "Signature / Premium Debit", "Debit", ["Visa", "Mastercard", "RuPay"], "Premium", "Reward points", true),
  c("Kotak Mahindra Bank", "Classic Debit", "Debit", ["Visa", "Mastercard", "RuPay"], "Entry", "Reward points", true),
  c("Kotak Mahindra Bank", "Platinum Debit", "Debit", ["Visa", "Mastercard", "RuPay"], "Mid", "Reward points", true),
  c("Kotak Mahindra Bank", "Signature / Premium Debit", "Debit", ["Visa", "Mastercard", "RuPay"], "Premium", "Reward points", true),
  c("Yes Bank", "Classic Debit", "Debit", ["Visa", "Mastercard", "RuPay"], "Entry", "Reward points", true),
  c("Yes Bank", "Platinum Debit", "Debit", ["Visa", "Mastercard", "RuPay"], "Mid", "Reward points", true),
  c("Yes Bank", "Signature / Premium Debit", "Debit", ["Visa", "Mastercard", "RuPay"], "Premium", "Reward points", true),
  c("IDFC FIRST Bank", "Classic Debit", "Debit", ["Visa", "Mastercard", "RuPay"], "Entry", "Reward points", true),
  c("IDFC FIRST Bank", "Platinum Debit", "Debit", ["Visa", "Mastercard", "RuPay"], "Mid", "Reward points", true),
  c("IDFC FIRST Bank", "Signature / Premium Debit", "Debit", ["Visa", "Mastercard", "RuPay"], "Premium", "Reward points", true),
  c("AU Small Finance Bank", "Classic Debit", "Debit", ["Visa", "Mastercard", "RuPay"], "Entry", "Reward points", true),
  c("AU Small Finance Bank", "Platinum Debit", "Debit", ["Visa", "Mastercard", "RuPay"], "Mid", "Reward points", true),
  c("AU Small Finance Bank", "Signature / Premium Debit", "Debit", ["Visa", "Mastercard", "RuPay"], "Premium", "Reward points", true),
  c("RBL Bank", "Classic Debit", "Debit", ["Visa", "Mastercard", "RuPay"], "Entry", "Reward points", true),
  c("RBL Bank", "Platinum Debit", "Debit", ["Visa", "Mastercard", "RuPay"], "Mid", "Reward points", true),
  c("RBL Bank", "Signature / Premium Debit", "Debit", ["Visa", "Mastercard", "RuPay"], "Premium", "Reward points", true),
  c("IndusInd Bank", "Classic Debit", "Debit", ["Visa", "Mastercard", "RuPay"], "Entry", "Reward points", true),
  c("IndusInd Bank", "Platinum Debit", "Debit", ["Visa", "Mastercard", "RuPay"], "Mid", "Reward points", true),
  c("IndusInd Bank", "Signature / Premium Debit", "Debit", ["Visa", "Mastercard", "RuPay"], "Premium", "Reward points", true),
  c("Punjab National Bank", "Classic Debit", "Debit", ["Visa", "Mastercard", "RuPay"], "Entry", "Reward points", true),
  c("Punjab National Bank", "Platinum Debit", "Debit", ["Visa", "Mastercard", "RuPay"], "Mid", "Reward points", true),
  c("Punjab National Bank", "Signature / Premium Debit", "Debit", ["Visa", "Mastercard", "RuPay"], "Premium", "Reward points", true),
  c("Bank of Baroda", "Classic Debit", "Debit", ["Visa", "Mastercard", "RuPay"], "Entry", "Reward points", true),
  c("Bank of Baroda", "Platinum Debit", "Debit", ["Visa", "Mastercard", "RuPay"], "Mid", "Reward points", true),
  c("Bank of Baroda", "Signature / Premium Debit", "Debit", ["Visa", "Mastercard", "RuPay"], "Premium", "Reward points", true),
  c("Canara Bank", "Classic Debit", "Debit", ["Visa", "Mastercard", "RuPay"], "Entry", "Reward points", true),
  c("Canara Bank", "Platinum Debit", "Debit", ["Visa", "Mastercard", "RuPay"], "Mid", "Reward points", true),
  c("Canara Bank", "Signature / Premium Debit", "Debit", ["Visa", "Mastercard", "RuPay"], "Premium", "Reward points", true),
  c("Union Bank of India", "Classic Debit", "Debit", ["Visa", "Mastercard", "RuPay"], "Entry", "Reward points", true),
  c("Union Bank of India", "Platinum Debit", "Debit", ["Visa", "Mastercard", "RuPay"], "Mid", "Reward points", true),
  c("Union Bank of India", "Signature / Premium Debit", "Debit", ["Visa", "Mastercard", "RuPay"], "Premium", "Reward points", true),
  c("Bank of India", "Classic Debit", "Debit", ["Visa", "Mastercard", "RuPay"], "Entry", "Reward points", true),
  c("Bank of India", "Platinum Debit", "Debit", ["Visa", "Mastercard", "RuPay"], "Mid", "Reward points", true),
  c("Bank of India", "Signature / Premium Debit", "Debit", ["Visa", "Mastercard", "RuPay"], "Premium", "Reward points", true),
  c("Federal Bank", "Classic Debit", "Debit", ["Visa", "Mastercard", "RuPay"], "Entry", "Reward points", true),
  c("Federal Bank", "Platinum Debit", "Debit", ["Visa", "Mastercard", "RuPay"], "Mid", "Reward points", true),
  c("Federal Bank", "Signature / Premium Debit", "Debit", ["Visa", "Mastercard", "RuPay"], "Premium", "Reward points", true),
  c("Standard Chartered", "Classic Debit", "Debit", ["Visa", "Mastercard", "RuPay"], "Entry", "Reward points", true),
  c("Standard Chartered", "Platinum Debit", "Debit", ["Visa", "Mastercard", "RuPay"], "Mid", "Reward points", true),
  c("Standard Chartered", "Signature / Premium Debit", "Debit", ["Visa", "Mastercard", "RuPay"], "Premium", "Reward points", true),
  c("HSBC", "Classic Debit", "Debit", ["Visa", "Mastercard", "RuPay"], "Entry", "Reward points", true),
  c("HSBC", "Platinum Debit", "Debit", ["Visa", "Mastercard", "RuPay"], "Mid", "Reward points", true),
  c("HSBC", "Signature / Premium Debit", "Debit", ["Visa", "Mastercard", "RuPay"], "Premium", "Reward points", true),
  c("IDBI Bank", "Classic Debit", "Debit", ["Visa", "Mastercard", "RuPay"], "Entry", "Reward points", true),
  c("IDBI Bank", "Platinum Debit", "Debit", ["Visa", "Mastercard", "RuPay"], "Mid", "Reward points", true),
  c("IDBI Bank", "Signature / Premium Debit", "Debit", ["Visa", "Mastercard", "RuPay"], "Premium", "Reward points", true),
  c("Indian Bank", "Classic Debit", "Debit", ["Visa", "Mastercard", "RuPay"], "Entry", "Reward points", true),
  c("Indian Bank", "Platinum Debit", "Debit", ["Visa", "Mastercard", "RuPay"], "Mid", "Reward points", true),
  c("Indian Bank", "Signature / Premium Debit", "Debit", ["Visa", "Mastercard", "RuPay"], "Premium", "Reward points", true),
];

export function bankGradient(bank: string): [string, string] {
  const b = CATALOG_BANKS.find((x) => x.keywords.some((k) => bank.toLowerCase().includes(k)));
  return b?.gradient ?? ["#1e1b4b", "#6d28d9"];
}

/** Brand for an issuer name, e.g. brandOf("SBI Card") === "SBI". */
export function brandOf(bank: string): string {
  return BRANDS[bank] ?? bank;
}

/** Unique brands for the bank picker (SBI appears once, covering debit+credit). */
export const CATALOG_BRANDS: string[] = [...new Set(CATALOG_BANKS.map((b) => b.brand))];

/**
 * Autocomplete search over the catalog: matches card name, bank, brand and
 * aliases (e.g. "state bank", "amex", "hdfc regalia", "sbi cashback").
 * Optionally restricted to one brand.
 */
export function searchCatalog(query: string, brand?: string, extra: CatalogCard[] = []): CatalogCard[] {
  const q = query.trim().toLowerCase();
  const all = [...CARD_CATALOG, ...extra];
  return all.filter((card) => {
    if (brand && brand !== "Other" && brandOf(card.bank) !== brand) return false;
    if (!q) return true;
    const bankEntry = CATALOG_BANKS.find((b) => b.name === card.bank);
    const haystack = [
      card.bank, brandOf(card.bank), card.name, card.type, card.tier,
      ...(bankEntry?.aliases ?? []), ...(bankEntry?.keywords ?? []),
    ].join(" ").toLowerCase();
    return q.split(/\s+/).every((token) => haystack.includes(token));
  });
}

export interface StarterCard {
  bank: string;
  name: string;
  type: "Credit" | "Debit";
  /** First listed network in the catalog (user can change it when adding). */
  network: string;
  /** Catalog id this starter resolves to. */
  catalogId: string;
}

/**
 * The owner's initial card inventory (master-spec appendix), resolved from
 * CARD_CATALOG so onboarding/starter flows can offer one-tap adds.
 * Editable sample/user data only — no benefits are asserted for these
 * cards; unknown benefits stay "Not Verified" in the UI.
 */
const STARTER_SPECS: { bank: string; name: string }[] = [
  { bank: "Axis Bank", name: "Flipkart Axis" },
  { bank: "ICICI Bank", name: "Amazon Pay" },
  { bank: "HDFC Bank", name: "Business Regalia" },
  { bank: "HDFC Bank", name: "BizPower" },
  { bank: "HDFC Bank", name: "MoneyBack+" },
  { bank: "Axis Bank", name: "NEO RuPay" },
  { bank: "IndusInd Bank", name: "Signature Legend" },
  { bank: "IndusInd Bank", name: "Platinum Plus Debit" },
  { bank: "HDFC Bank", name: "Millennia Debit" },
  { bank: "HDFC Bank", name: "Women Advantage Debit" },
];

export const STARTER_CARDS: StarterCard[] = STARTER_SPECS.flatMap((spec) => {
  const card = CARD_CATALOG.find((c) => c.bank === spec.bank && c.name === spec.name);
  return card
    ? [{ bank: card.bank, name: card.name, type: card.type, network: card.networks[0] ?? "Visa", catalogId: card.id }]
    : [];
});
