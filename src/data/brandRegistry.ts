// ============================================================================
// SMART BRAND IDENTITY REGISTRY
// ----------------------------------------------------------------------------
// Central registry of merchants, banks and card networks recognised by
// My Card Offers. LEGAL APPROACH (binding): no official logo artwork is
// downloaded, hotlinked, copied or AI-generated. Brands render as premium
// TEXT-BASED wordmark stickers — the brand name in its recognisable brand
// colour(s) on a refined tile (nominative identification, same approach as
// CardVisual). `logoUrl` exists so an admin can later attach an OFFICIALLY
// LICENSED asset; when present it renders undistorted with alt text and an
// onError fallback to the wordmark (never a broken image). By default every
// logoUrl is undefined — see docs/BRAND_SYSTEM.md.
// ============================================================================

export type BrandKind = "merchant" | "bank" | "network";

export interface BrandEntry {
  brandId: string;
  brandName: string;
  /** Short wordmark shown on the sticker tile. */
  displayName: string;
  aliases: string[];
  kind: BrandKind;
  category: string;
  officialWebsite: string;
  brandColour: string;
  secondaryColour: string;
  fallbackInitials: string;
  /** Only for officially licensed assets added by an admin. */
  logoUrl?: string;
  active: boolean;
}

/** Admin override persisted in settings (local; Supabase-ready shape). */
export interface BrandOverride {
  brandId: string;
  aliases?: string[];
  category?: string;
  brandColour?: string;
  secondaryColour?: string;
  logoUrl?: string;
  active?: boolean;
  /** Present for admin-added brands not in the bundled registry. */
  custom?: Omit<BrandEntry, "logoUrl"> & { logoUrl?: string };
}

const b = (
  brandId: string, brandName: string, displayName: string, aliases: string[],
  kind: BrandKind, category: string, officialWebsite: string,
  brandColour: string, secondaryColour: string, fallbackInitials: string,
): BrandEntry => ({
  brandId, brandName, displayName, aliases, kind, category, officialWebsite,
  brandColour, secondaryColour, fallbackInitials, active: true,
});

export const BRAND_REGISTRY: BrandEntry[] = [
  b("reliance-digital", "Reliance Digital", "Reliance Digital", ["reliancedigital", "reliance digital store", "reliance retail digital", "reliance digital india"], "merchant", "Shopping & Electronics", "https://www.reliancedigital.in", "#E42529", "#003DA5", "RD"),
  b("croma", "Croma", "Croma", ["croma store", "tata croma"], "merchant", "Shopping & Electronics", "https://www.croma.com", "#00B9A3", "#111111", "CR"),
  b("amazon", "Amazon", "amazon", ["amazon india", "amazon.in", "amazon shopping"], "merchant", "Shopping & Electronics", "https://www.amazon.in", "#FF9900", "#131921", "AM"),
  b("flipkart", "Flipkart", "Flipkart", ["flipkart india", "flipkart travel", "flipkart shopping"], "merchant", "Shopping & Electronics", "https://www.flipkart.com", "#2874F0", "#FFE500", "FL"),
  b("myntra", "Myntra", "Myntra", ["myntra fashion"], "merchant", "Shopping & Electronics", "https://www.myntra.com", "#FF3F6C", "#282C3F", "MY"),
  b("ajio", "AJIO", "AJIO", ["ajio fashion", "ajio.com"], "merchant", "Shopping & Electronics", "https://www.ajio.com", "#2C4152", "#D5A419", "AJ"),
  b("tata-cliq", "Tata CLiQ", "Tata CLiQ", ["tatacliq", "tata cliq fashion", "tata cliq luxury"], "merchant", "Shopping & Electronics", "https://www.tatacliq.com", "#DA1F2D", "#111111", "TC"),
  b("vijay-sales", "Vijay Sales", "Vijay Sales", ["vijaysales"], "merchant", "Shopping & Electronics", "https://www.vijaysales.com", "#ED1C24", "#00539B", "VS"),
  b("nykaa", "Nykaa", "Nykaa", ["nykaa fashion", "nykaa beauty"], "merchant", "Shopping & Electronics", "https://www.nykaa.com", "#FC2779", "#111111", "NY"),
  b("meesho", "Meesho", "Meesho", [], "merchant", "Shopping & Electronics", "https://www.meesho.com", "#9F2089", "#F43397", "ME"),
  b("max-fashion", "Max Fashion", "Max", ["max", "max fashion india"], "merchant", "Fashion", "https://www.maxfashion.in", "#E4002B", "#111111", "MF"),
  b("zudio", "Zudio", "Zudio", [], "merchant", "Fashion", "https://www.zudio.com", "#111111", "#F5C518", "ZU"),
  b("pantaloons", "Pantaloons", "Pantaloons", [], "merchant", "Fashion", "https://www.pantaloons.com", "#00A651", "#111111", "PA"),
  b("lifestyle", "Lifestyle", "Lifestyle", ["lifestyle stores"], "merchant", "Fashion", "https://www.lifestylestores.com", "#E31837", "#111111", "LI"),
  b("shoppers-stop", "Shoppers Stop", "Shoppers Stop", ["shoppersstop"], "merchant", "Fashion", "https://www.shoppersstop.com", "#111111", "#C9A227", "SS"),
  b("westside", "Westside", "Westside", ["westside tata"], "merchant", "Fashion", "https://www.westside.com", "#111111", "#FFFFFF", "WE"),
  b("hm", "H&M", "H&M", ["h and m", "hennes mauritz", "hm india"], "merchant", "Fashion", "https://www2.hm.com/en_in", "#E50010", "#FFFFFF", "HM"),
  b("zara", "Zara", "ZARA", ["zara india"], "merchant", "Fashion", "https://www.zara.com/in", "#111111", "#FFFFFF", "ZA"),
  b("adidas", "Adidas", "adidas", ["adidas india"], "merchant", "Fashion", "https://www.adidas.co.in", "#111111", "#FFFFFF", "AD"),
  b("nike", "Nike", "Nike", ["nike india"], "merchant", "Fashion", "https://www.nike.com/in", "#111111", "#FF6B00", "NI"),
  b("swiggy", "Swiggy", "Swiggy", ["swiggy instamart", "swiggy food"], "merchant", "Food & Dining", "https://www.swiggy.com", "#FC8019", "#282C3F", "SW"),
  b("zomato", "Zomato", "Zomato", ["zomato district", "zomato india"], "merchant", "Food & Dining", "https://www.zomato.com", "#E23744", "#111111", "ZO"),
  b("dominos", "Domino's", "Domino's", ["dominos", "dominos pizza", "domino's pizza"], "merchant", "Food & Dining", "https://www.dominos.co.in", "#006491", "#E31837", "DO"),
  b("pizza-hut", "Pizza Hut", "Pizza Hut", ["pizzahut"], "merchant", "Food & Dining", "https://www.pizzahut.co.in", "#EE3124", "#111111", "PH"),
  b("mcdonalds", "McDonald's", "McDonald's", ["mcdonalds", "mcdonald's india", "mcd"], "merchant", "Food & Dining", "https://www.mcdonaldsindia.com", "#FFC72C", "#DA291C", "MC"),
  b("burger-king", "Burger King", "Burger King", ["burgerking", "bk india"], "merchant", "Food & Dining", "https://www.burgerking.in", "#D62300", "#F5EBDC", "BK"),
  b("kfc", "KFC", "KFC", ["kfc india", "kentucky fried chicken"], "merchant", "Food & Dining", "https://online.kfc.co.in", "#E4002B", "#111111", "KF"),
  b("starbucks", "Starbucks", "Starbucks", ["starbucks india", "starbucks coffee", "tata starbucks"], "merchant", "Food & Dining", "https://www.starbucks.in", "#00704A", "#1E3932", "ST"),
  b("makemytrip", "MakeMyTrip", "MakeMyTrip", ["makemytrip india", "mmt"], "merchant", "Travel", "https://www.makemytrip.com", "#E74C3C", "#0A2239", "MA"),
  b("cleartrip", "Cleartrip", "Cleartrip", [], "merchant", "Travel", "https://www.cleartrip.com", "#E46D1F", "#111111", "CL"),
  b("yatra", "Yatra", "Yatra", ["yatra.com"], "merchant", "Travel", "https://www.yatra.com", "#EA2330", "#111111", "YA"),
  b("irctc", "IRCTC", "IRCTC", ["irctc rail", "indian railways catering"], "merchant", "Travel", "https://www.irctc.co.in", "#1D4E9E", "#F26522", "IR"),
  b("indigo", "IndiGo", "IndiGo", ["indigo airlines", "6e"], "merchant", "Travel", "https://www.goindigo.in", "#001B94", "#00AEEF", "IN"),
  b("air-india", "Air India", "Air India", ["airindia"], "merchant", "Travel", "https://www.airindia.com", "#DA0E29", "#5C0632", "AI"),
  b("bookmyshow", "BookMyShow", "BookMyShow", ["book my show", "bms"], "merchant", "Entertainment", "https://in.bookmyshow.com", "#C4242B", "#1F2533", "BO"),
  b("pvr-inox", "PVR INOX", "PVR INOX", ["pvr", "inox", "pvr cinemas", "inox movies"], "merchant", "Entertainment", "https://www.pvrcinemas.com", "#E31837", "#111111", "PI"),
  b("netflix", "Netflix", "Netflix", ["netflix india"], "merchant", "Entertainment", "https://www.netflix.com/in", "#E50914", "#141414", "NE"),
  b("spotify", "Spotify", "Spotify", ["spotify india"], "merchant", "Entertainment", "https://www.spotify.com/in-en", "#1DB954", "#191414", "SP"),
  b("youtube-premium", "YouTube Premium", "YouTube Premium", ["youtube", "yt premium"], "merchant", "Entertainment", "https://www.youtube.com/premium", "#FF0000", "#282828", "YP"),
  b("blinkit", "Blinkit", "Blinkit", ["blinkit grocery"], "merchant", "Grocery", "https://blinkit.com", "#F8CB46", "#256E1B", "BL"),
  b("zepto", "Zepto", "Zepto", ["zepto grocery"], "merchant", "Grocery", "https://www.zeptonow.com", "#5D2E8C", "#FF3278", "ZE"),
  b("bigbasket", "BigBasket", "bigbasket", ["big basket", "bb daily"], "merchant", "Grocery", "https://www.bigbasket.com", "#84C225", "#5E9400", "BI"),
  b("jiomart", "JioMart", "JioMart", ["jio mart"], "merchant", "Grocery", "https://www.jiomart.com", "#0A2885", "#E42529", "JI"),
  b("dmart", "DMart", "DMart", ["d mart", "avenue supermarts"], "merchant", "Grocery", "https://www.dmartindia.com", "#1B7A43", "#F26522", "DM"),
  b("gyftr", "GyFTR", "GyFTR", ["gyftr gift cards"], "merchant", "Gift Card Platforms", "https://www.gyftr.com", "#6C2BD9", "#111111", "GY"),
  b("woohoo", "Woohoo", "Woohoo", ["woohoo gift cards", "woohoo cards"], "merchant", "Gift Card Platforms", "https://www.woohoo.in", "#E4007C", "#111111", "WO"),
  b("amazon-pay", "Amazon Pay", "amazon pay", ["amazonpay"], "merchant", "Gift Card Platforms", "https://www.amazon.in/amazonpay", "#FF9900", "#131921", "AP"),
  b("faasos", "Faasos", "Faasos", ["faasos wraps"], "merchant", "Food & Dining", "https://www.faasos.com", "#F5A623", "#3B2314", "FA"),
  b("gap", "Gap", "GAP", ["gap india"], "merchant", "Fashion", "https://www.gap.com", "#00205B", "#FFFFFF", "GA"),
  b("haier", "Haier", "Haier", ["haier india"], "merchant", "Shopping & Electronics", "https://www.haier.com/in", "#005BAC", "#FFFFFF", "HA"),
  b("ixigo", "ixigo", "ixigo", ["ixigo trains", "ixigo flights"], "merchant", "Travel", "https://www.ixigo.com", "#EC5B24", "#111111", "IX"),
  b("lulu", "Lulu Hypermarket", "Lulu", ["lulu", "lulu mall", "lulu hypermarket india"], "merchant", "Grocery", "https://www.luluhypermarket.in", "#007A33", "#F5C518", "LH"),
  b("noise", "Noise", "Noise", ["noise wearables", "gonoise"], "merchant", "Shopping & Electronics", "https://www.gonoise.com", "#111111", "#00C2A8", "NO"),
  b("district", "District", "District", ["district dining", "district by zomato"], "merchant", "Entertainment", "https://www.district.in", "#6D28D9", "#111111", "DI"),
  b("qmin", "Qmin", "Qmin", ["qmin taj", "qmin taj hotels", "taj qmin"], "merchant", "Food & Dining", "https://www.qmin.in", "#8A6D2F", "#111111", "QM"),
  b("taj", "Taj Hotels", "Taj", ["taj", "taj hotels resorts", "tajhotels"], "merchant", "Travel", "https://www.tajhotels.com", "#8A6D2F", "#111111", "TH"),
  b("gola-sizzlers", "Gola Sizzlers", "Gola Sizzlers", [], "merchant", "Food & Dining", "", "#B3541E", "#111111", "GS"),
  b("ajio-luxe", "AJIO LUXE", "AJIO LUXE", ["ajio luxe", "luxe ajio"], "merchant", "Fashion", "https://luxe.ajio.com", "#111111", "#D5A419", "AL"),
  b("pepperfry", "Pepperfry", "Pepperfry", ["pepperfry.com"], "merchant", "Shopping & Electronics", "https://www.pepperfry.com", "#E65100", "#111111", "PE"),
  b("oppo", "Oppo", "OPPO", ["oppo india"], "merchant", "Shopping & Electronics", "https://www.oppo.com/in", "#046A38", "#FFFFFF", "OP"),
  b("decathlon", "Decathlon", "Decathlon", ["decathlon india"], "merchant", "Shopping & Electronics", "https://www.decathlon.in", "#0082C3", "#FFEA28", "DE"),
  b("hdfc-bank", "HDFC Bank", "HDFC", ["hdfc", "hdfcbank"], "bank", "Bank", "https://www.hdfcbank.com", "#004C8F", "#ED232A", "HB"),
  b("axis-bank", "Axis Bank", "Axis", ["axis", "axisbank"], "bank", "Bank", "https://www.axisbank.com", "#97144D", "#AE275F", "AB"),
  b("icici-bank", "ICICI Bank", "ICICI", ["icici", "icicibank"], "bank", "Bank", "https://www.icicibank.com", "#F37E20", "#AE282E", "IB"),
  b("sbi-card", "SBI Card", "SBI Card", ["sbi card", "sbicard"], "bank", "Bank", "https://www.sbicard.com", "#22409A", "#00B9F1", "SC"),
  b("sbi", "SBI", "SBI", ["state bank", "state bank of india", "sbi bank"], "bank", "Bank", "https://sbi.co.in", "#22409A", "#00B9F1", "SB"),
  b("indusind-bank", "IndusInd Bank", "IndusInd", ["indusind", "indusindbank"], "bank", "Bank", "https://www.indusind.com", "#A6192E", "#6B1220", "IB"),
  b("kotak", "Kotak Mahindra Bank", "Kotak", ["kotak", "kotak mahindra", "kotak bank"], "bank", "Bank", "https://www.kotak.com", "#ED1C24", "#0033A0", "KM"),
  b("idfc-first", "IDFC FIRST Bank", "IDFC FIRST", ["idfc", "idfc first", "idfc bank"], "bank", "Bank", "https://www.idfcfirstbank.com", "#9E1B32", "#F26522", "IF"),
  b("au-bank", "AU Small Finance Bank", "AU Bank", ["au", "au bank", "au small finance", "au sfb"], "bank", "Bank", "https://www.aubank.in", "#5E2590", "#ED1C24", "AS"),
  b("american-express", "American Express", "Amex", ["amex", "american express india"], "bank", "Bank", "https://www.americanexpress.com/in", "#006FCF", "#002663", "AE"),
  b("yes-bank", "Yes Bank", "YES Bank", ["yes", "yesbank"], "bank", "Bank", "https://www.yesbank.in", "#00518F", "#E31837", "YB"),
  b("rbl-bank", "RBL Bank", "RBL", ["rbl", "rblbank"], "bank", "Bank", "https://www.rblbank.com", "#8A1538", "#C9A227", "RB"),
  b("pnb", "Punjab National Bank", "PNB", ["pnb", "punjab national"], "bank", "Bank", "https://www.pnbindia.in", "#7A1E2B", "#F5A623", "PN"),
  b("bank-of-baroda", "Bank of Baroda", "Bank of Baroda", ["bob", "bank of baroda", "baroda"], "bank", "Bank", "https://www.bankofbaroda.in", "#F26522", "#E31837", "BO"),
  b("bobcard", "BOBCARD", "BOBCARD", ["bobcard", "bob cards"], "bank", "Bank", "https://www.bobcard.co.in", "#F26522", "#7A1E2B", "BO"),
  b("canara-bank", "Canara Bank", "Canara", ["canara", "canarabank"], "bank", "Bank", "https://canarabank.com", "#0072BC", "#FDB913", "CB"),
  b("union-bank", "Union Bank of India", "Union Bank", ["union bank", "ubi", "unionbank"], "bank", "Bank", "https://www.unionbankofindia.co.in", "#00539B", "#E31837", "UB"),
  b("bank-of-india", "Bank of India", "Bank of India", ["boi", "bankofindia"], "bank", "Bank", "https://bankofindia.co.in", "#F26522", "#00539B", "BO"),
  b("federal-bank", "Federal Bank", "Federal Bank", ["federal", "federalbank"], "bank", "Bank", "https://www.federalbank.co.in", "#00539B", "#F5A623", "FB"),
  b("standard-chartered", "Standard Chartered", "StanChart", ["stanchart", "scb", "standard chartered bank"], "bank", "Bank", "https://www.sc.com/in", "#0473EA", "#38D200", "SC"),
  b("hsbc", "HSBC", "HSBC", ["hsbc india", "hsbc bank"], "bank", "Bank", "https://www.hsbc.co.in", "#DB0011", "#111111", "HS"),
  b("idbi-bank", "IDBI Bank", "IDBI", ["idbi", "idbibank"], "bank", "Bank", "https://www.idbibank.in", "#F26522", "#007A33", "IB"),
  b("indian-bank", "Indian Bank", "Indian Bank", ["indianbank"], "bank", "Bank", "https://www.indianbank.in", "#00539B", "#F5A623", "IB"),
  b("csb-bank", "CSB Bank", "CSB", ["csb", "csbbank", "jupiter"], "bank", "Bank", "https://www.csb.co.in", "#5E2590", "#F26522", "CB"),
  b("slice", "Slice", "slice", ["slice card"], "bank", "Bank", "https://sliceit.com", "#111111", "#7C5CFF", "SL"),
  b("uni", "Uni", "Uni", ["uni cards", "uni pay"], "bank", "Bank", "https://www.uni.club", "#0F766E", "#111111", "UN"),
  b("kiwi", "Kiwi", "Kiwi", ["kiwi card", "gokiwi"], "bank", "Bank", "https://gokiwi.in", "#16A34A", "#052E16", "KI"),
  b("visa", "Visa", "VISA", ["visa card"], "network", "Card network", "https://www.visa.co.in", "#1A1F71", "#F7B600", "VI"),
  b("mastercard", "Mastercard", "Mastercard", ["master card", "mc"], "network", "Card network", "https://www.mastercard.co.in", "#EB001B", "#F79E1B", "MA"),
  b("rupay", "RuPay", "RuPay", ["rupay card", "npci rupay"], "network", "Card network", "https://www.rupay.co.in", "#097939", "#F26522", "RU"),
  b("amex-network", "Amex", "AMEX", ["amex network"], "network", "Card network", "https://www.americanexpress.com/in", "#006FCF", "#002663", "AM"),
  b("diners", "Diners Club", "Diners", ["diners", "diners club international"], "network", "Card network", "https://www.dinersclub.com", "#004A97", "#B8C9E8", "DC"),
];

export const BRAND_CATEGORIES = [...new Set(BRAND_REGISTRY.map((x) => x.category))].sort();

/** Merge admin overrides/custom brands over the bundled registry (pure). */
export function applyBrandOverrides(
  registry: BrandEntry[], overrides: BrandOverride[] | undefined | null,
): BrandEntry[] {
  if (!overrides?.length) return registry;
  const byId = new Map(registry.map((x) => [x.brandId, { ...x }]));
  for (const o of overrides) {
    if (o.custom) byId.set(o.custom.brandId, { ...o.custom, ...(o.logoUrl ? { logoUrl: o.logoUrl } : {}) });
    const cur = byId.get(o.brandId);
    if (!cur) continue;
    if (o.aliases) cur.aliases = o.aliases;
    if (o.category) cur.category = o.category;
    if (o.brandColour) cur.brandColour = o.brandColour;
    if (o.secondaryColour) cur.secondaryColour = o.secondaryColour;
    if (o.logoUrl !== undefined) cur.logoUrl = o.logoUrl || undefined;
    if (o.active !== undefined) cur.active = o.active;
  }
  return [...byId.values()];
}

