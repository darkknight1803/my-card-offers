// ============================================================================
// SMART BRAND IDENTITY REGISTRY
// ----------------------------------------------------------------------------
// Central registry of merchants, banks and card networks recognised by
// My Card Offers. LEGAL APPROACH (binding): nominative identification only.
// No logo artwork is downloaded, copied, stored in this repo or AI-generated.
// Each brand pill shows the brand's own favicon, loaded at runtime directly
// from its OFFICIAL domain (`https://<official-host>/favicon.ico`, derived
// from `officialWebsite` by `brandFaviconUrl` below) beside the brand name —
// the same identification a browser tab makes. Brands whose registry website
// is the ISSUER's offer page rather than their own domain (see
// NO_OWN_DOMAIN) get no favicon, so a merchant never wears a bank's logo.
// Any image error falls back to the text wordmark sticker (never a broken
// image). `logoUrl` remains for an admin-attached OFFICIALLY LICENSED asset,
// which wins over the favicon. See docs/BRAND_SYSTEM.md.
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
  b("intune", "Intune", "Intune", ["intune fashion", "intune stores"], "merchant", "Fashion", "", "#111111", "#F5C518", "IN"),
  b("paytm", "Paytm", "Paytm", ["paytm metro", "paytm.com", "paytm travel", "paytm bills"], "merchant", "Travel", "https://www.paytm.com", "#002E6E", "#00B9F1", "PT"),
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
  b("abhibus", "AbhiBus", "AbhiBus", ["abhi bus"], "merchant", "Travel", "https://www.abhibus.com", "#E31837", "#111111", "AB"),
  b("adanione", "AdaniOne", "AdaniOne", ["adani one"], "merchant", "Travel", "https://www.adanione.com", "#00539B", "#00A651", "AO"),
  b("agoda", "Agoda", "Agoda", [], "merchant", "Travel", "https://www.agoda.com", "#5392F9", "#FF567D", "AG"),
  b("apple", "Apple", "Apple", ["apple india", "apple store"], "merchant", "Shopping & Electronics", "https://www.apple.com/in", "#111111", "#555555", "AP"),
  b("avis", "Avis", "Avis", ["avis india"], "merchant", "Travel", "https://www.avis.co.in", "#D4002A", "#111111", "AV"),
  b("bajaj-electronics", "Bajaj Electronics", "Bajaj Electronics", [], "merchant", "Shopping & Electronics", "https://www.bajajelectronics.com", "#00539B", "#F26522", "BE"),
  b("big-c-mobiles", "Big C Mobiles", "Big C", [], "merchant", "Shopping & Electronics", "https://www.bigcmobiles.com", "#E31837", "#F5C518", "BC"),
  b("bloom-hotels", "Bloom Hotels", "Bloom", ["bloom hotel"], "merchant", "Travel", "https://www.staybloom.com", "#F5C518", "#111111", "BL"),
  b("duty-free", "Duty Free Shopping", "Duty Free", ["duty free"], "merchant", "Shopping & Electronics", "", "#111111", "#C9A227", "DF"),
  b("eazydiner", "EazyDiner", "EazyDiner", [], "merchant", "Food & Dining", "https://www.eazydiner.com", "#E31837", "#111111", "ED"),
  b("firstcry", "FirstCry", "FirstCry", ["first cry"], "merchant", "Shopping & Electronics", "https://www.firstcry.com", "#E4007C", "#00A651", "FC"),
  b("google-pixel", "Google Pixel", "Pixel", ["pixel", "google store"], "merchant", "Shopping & Electronics", "https://store.google.com/in", "#4285F4", "#EA4335", "GP"),
  b("hp", "HP", "HP", ["hewlett packard", "hp india"], "merchant", "Shopping & Electronics", "https://www.hp.com/in-en", "#0096D6", "#111111", "HP"),
  b("hyrox", "HYROX", "HYROX", [], "merchant", "Entertainment", "https://hyrox.com", "#111111", "#F5C518", "HY"),
  b("igp", "IGP", "IGP", ["igp.com"], "merchant", "Shopping & Electronics", "https://www.igp.com", "#E4007C", "#111111", "IG"),
  b("income-tax", "Income Tax Portal", "Income Tax", ["incometax", "e-filing"], "merchant", "Bills", "https://www.incometax.gov.in", "#00539B", "#F26522", "IT"),
  b("interflora", "Interflora", "Interflora", ["interflora india"], "merchant", "Shopping & Electronics", "https://www.interflora.in", "#7A1F3D", "#111111", "IN"),
  b("kaya", "Kaya", "Kaya", ["kaya clinic"], "merchant", "Health", "https://www.kaya.in", "#8A6D3B", "#111111", "KA"),
  b("lg", "LG", "LG", ["lg india"], "merchant", "Shopping & Electronics", "https://www.lg.com/in", "#A50034", "#111111", "LG"),
  b("lenovo", "Lenovo", "Lenovo", ["lenovo india"], "merchant", "Shopping & Electronics", "https://www.lenovo.com/in", "#E2231A", "#111111", "LE"),
  b("lunch-box", "Lunch Box", "Lunch Box", [], "merchant", "Food & Dining", "", "#F26522", "#111111", "LB"),
  b("my-nori", "My Nori", "My Nori", [], "merchant", "Health", "", "#111111", "#C9A227", "MN"),
  b("nothing", "Nothing", "Nothing", ["nothing phone"], "merchant", "Shopping & Electronics", "https://in.nothing.tech", "#111111", "#D71921", "NO"),
  b("oneplus", "OnePlus", "OnePlus", ["one plus"], "merchant", "Shopping & Electronics", "https://www.oneplus.in", "#EB0028", "#111111", "OP"),
  b("philips-versuni", "Philips Versuni", "Philips", ["philips", "versuni"], "merchant", "Shopping & Electronics", "https://www.philips.co.in", "#0B5ED7", "#111111", "PH"),
  b("phonewale", "PhoneWale", "PhoneWale", [], "merchant", "Shopping & Electronics", "https://www.phonewale.com", "#F26522", "#111111", "PW"),
  b("qatar-airways", "Qatar Airways", "Qatar Airways", [], "merchant", "Travel", "https://www.qatarairways.com/en-in", "#5C0632", "#8A1538", "QA"),
  b("samsung", "Samsung", "Samsung", ["samsung india"], "merchant", "Shopping & Electronics", "https://www.samsung.com/in", "#1428A0", "#111111", "SA"),
  b("tattva", "Tattva Wellness Spa", "Tattva", ["tattva wellness"], "merchant", "Health", "https://www.tattvaspa.com", "#0F766E", "#C9A227", "TA"),
  b("levis-kids", "Levi's Kids", "Levi's Kids", ["levis kids", "levi's"], "merchant", "Fashion", "https://www.levi.in", "#C41230", "#111111", "LK"),
  b("the-pant-project", "The Pant Project", "Pant Project", ["pant project"], "merchant", "Fashion", "https://thepantproject.com", "#111111", "#C9A227", "PP"),
  b("clovia", "Clovia", "Clovia", [], "merchant", "Fashion", "https://www.clovia.com", "#E4007C", "#111111", "CL"),
  b("nnnow", "NNNOW", "NNNOW", ["nnnow.com"], "merchant", "Fashion", "https://www.nnnow.com", "#111111", "#F26522", "NN"),
  b("utkarsh-bank", "Utkarsh Small Finance Bank", "Utkarsh Bank", ["utkarsh", "utkarsh bank"], "bank", "Bank", "https://www.utkarsh.bank.in", "#00539B", "#F26522", "UT"),
  b("equitas-bank", "Equitas Small Finance Bank", "Equitas Bank", ["equitas", "equitas bank"], "bank", "Bank", "https://www.equitasbank.com", "#7A1F3D", "#F5C518", "EQ"),
  b("vivo", "vivo", "vivo", ["vivo india"], "merchant", "Shopping & Electronics", "https://www.vivo.com/in", "#415FFF", "#111111", "VI"),
  b("healthkart", "HealthKart", "HealthKart", [], "merchant", "Health", "https://www.healthkart.com", "#00B5B5", "#111111", "HK"),
  b("netmeds", "Netmeds", "Netmeds", ["netmeds pharmacy"], "merchant", "Health", "https://www.netmeds.com", "#00A9A5", "#0B3D5C", "NM"),
  b("apollo-247", "Apollo 24|7", "Apollo 24|7", ["apollo 247", "apollo247"], "merchant", "Health", "https://www.apollo247.com", "#007A87", "#F26522", "A2"),
  b("pharmeasy", "PharmEasy", "PharmEasy", ["pharmeasy diagnostics", "pharm easy"], "merchant", "Health", "https://pharmeasy.in", "#10847E", "#0B3D5C", "PE"),
  b("orange-health", "Orange Health", "Orange Health", ["orangehealth"], "merchant", "Health", "https://www.orangehealth.in", "#F26522", "#111111", "OH"),
  b("upgrad", "upGrad", "upGrad", ["up grad"], "merchant", "Education", "https://www.upgrad.com", "#E01E37", "#111111", "UG"),
  b("amazon-prime", "Amazon Prime", "Prime", ["prime video", "amazon prime voucher"], "merchant", "Entertainment", "https://www.amazon.in/prime", "#00A8E1", "#131921", "PR"),
  b("jiohotstar", "JioHotstar", "JioHotstar", ["hotstar", "jio hotstar"], "merchant", "Entertainment", "https://www.hotstar.com", "#0F1014", "#1F80E0", "JH"),
  b("more-retail", "More", "More", ["more retail", "more supermarket"], "merchant", "Grocery", "https://www.moreretail.in", "#E42529", "#FFC72C", "MO"),
  b("utility-bills", "Utility bill payments", "Bills", ["utility bills", "bill payments"], "merchant", "Bills", "", "#334155", "#D4AF37", "BL"),
  b("grocery-merchants", "Grocery merchants", "Groceries", ["grocery"], "merchant", "Grocery", "", "#14532D", "#D4AF37", "GR"),
  b("dbs-bank", "DBS Bank India", "DBS", ["dbs", "dbs bank", "digibank"], "bank", "Bank", "https://www.dbs.bank.in", "#E31837", "#111111", "DB"),
  b("apollo-pharmacy", "Apollo Pharmacy", "Apollo Pharmacy", ["apollo"], "merchant", "Health", "https://www.apollopharmacy.in", "#007A87", "#F26522", "AP"),
  b("imagicaa", "Imagicaa", "Imagicaa", [], "merchant", "Entertainment", "https://www.imagicaaworld.com", "#7B2D8B", "#F5C518", "IM"),
  b("udchalo", "UdChalo", "udChalo", ["ud chalo"], "merchant", "Travel", "https://www.udchalo.com", "#0B4F8C", "#F26522", "UC"),
  b("ifb", "IFB", "IFB", [], "merchant", "Home", "https://www.ifbappliances.com", "#C8102E", "#111111", "IF"),
  b("hisense", "Hisense", "Hisense", [], "merchant", "Shopping & Electronics", "https://www.hisense-india.com", "#009B9B", "#111111", "HS"),
  b("emirates", "Emirates", "Emirates", [], "merchant", "Travel", "https://www.emirates.com/in", "#D71920", "#C9A227", "EK"),
  b("digi1", "DIGI1 Electronics", "DIGI1", ["digi1 electronics"], "merchant", "Shopping & Electronics", "https://www.sbicard.com", "#111111", "#E42529", "D1"),
  b("poojara-telecom", "Poojara Telecom", "Poojara", ["poojara"], "merchant", "Shopping & Electronics", "https://www.sbicard.com", "#00539B", "#F5C518", "PT"),
  b("lot-mobiles", "LOT Mobiles", "LOT Mobiles", ["lot"], "merchant", "Shopping & Electronics", "https://www.lotmobiles.com", "#E42529", "#111111", "LM"),
  b("go-mobile", "Go Mobile", "Go Mobile", [], "merchant", "Shopping & Electronics", "https://www.sbicard.com", "#00A651", "#111111", "GM"),
  b("cleartax", "ClearTax", "ClearTax", ["cleartax.in"], "merchant", "Finance", "https://cleartax.in", "#2E7CF6", "#111111", "CT"),
  b("trident-hotels", "Trident Hotels", "Trident", ["trident"], "merchant", "Travel", "https://www.tridenthotels.com", "#8C6A2F", "#111111", "TH"),
  b("the-leela", "The Leela", "The Leela", ["leela"], "merchant", "Travel", "https://www.theleela.com", "#6B1F3C", "#C9A227", "LE"),
  b("lilavati-hospital", "Lilavati Hospital", "Lilavati", ["lilavati"], "merchant", "Health", "https://www.lilavatihospital.com", "#00539B", "#00B5B5", "LH"),
  b("tata-steel-aashiyana", "Tata Steel Aashiyana", "Aashiyana", ["aashiyana", "tata steel"], "merchant", "Home", "https://aashiyana.tatasteel.com", "#003DA5", "#E42529", "TS"),
  b("acer", "Acer", "acer", [], "merchant", "Shopping & Electronics", "https://www.acer.com/in-en", "#83B81A", "#111111", "AC"),
  b("panasonic", "Panasonic", "Panasonic", [], "merchant", "Shopping & Electronics", "https://www.panasonic.com/in", "#0041C0", "#111111", "PA"),
  b("banyan-tree-gallery", "Banyan Tree Gallery", "Banyan Tree", ["banyan tree"], "merchant", "Shopping & Electronics", "https://essentials.banyantree.com", "#2F5D3A", "#C9A227", "BT"),
  b("dropbox", "Dropbox", "Dropbox", [], "merchant", "Software", "https://www.dropbox.com", "#0061FF", "#111111", "DB"),
  b("sonyliv", "SonyLIV", "SonyLIV", [], "merchant", "Entertainment", "https://www.sonyliv.com", "#111111", "#E42529", "SL"),
  b("swiss-belhotel", "Swiss-Belhotel International", "Swiss-Belhotel", ["swiss-belhotel", "swiss belhotel"], "merchant", "Travel", "https://www.swiss-belhotel.com", "#8C1D2F", "#C9A227", "SB"),
  b("tresmode", "Tresmode", "Tresmode", [], "merchant", "Fashion", "https://tresmode.com", "#111111", "#C9A227", "TM"),
  b("courtly", "Courtly", "Courtly", ["courtly pickleball"], "merchant", "Entertainment", "https://specials.priceless.com", "#1F7A4D", "#111111", "CO"),
  b("goibibo", "Goibibo", "goibibo", [], "merchant", "Travel", "https://www.goibibo.com", "#F26522", "#00539B", "GO"),
  b("kent-ro", "Kent RO", "Kent", ["kent ro", "kent"], "merchant", "Home", "https://www.kent.co.in", "#00539B", "#00A651", "KE"),
  b("native-urban-company", "Native by Urban Company", "Native", ["native", "urban company native"], "merchant", "Home", "https://www.urbancompany.com", "#111111", "#00B5B5", "NA"),
  b("whoop", "WHOOP", "WHOOP", ["whoop.in"], "merchant", "Health", "https://whoop.in", "#111111", "#00B9A3", "WH"),
  b("elivaas", "ELIVAAS", "ELIVAAS", ["elivaas"], "merchant", "Travel", "https://www.elivaas.com", "#1F4D3A", "#C9A227", "EL"),
  b("hotels-com", "Hotels.com", "Hotels.com", ["hotels.com"], "merchant", "Travel", "https://in.hotels.com", "#D32F2F", "#111111", "HC"),
  b("postcard-hotels", "The Postcard Hotels", "Postcard", ["postcard hotels", "the postcard"], "merchant", "Travel", "https://www.postcardresorts.com", "#6B1F3C", "#C9A227", "PC"),
  b("easemytrip", "EaseMyTrip", "EaseMyTrip", ["easemytrip.com"], "merchant", "Travel", "https://www.easemytrip.com", "#F26522", "#00539B", "EM"),
  b("jk-bank", "J&K Bank", "J&K Bank", ["j&k bank", "jammu and kashmir bank", "jk bank"], "bank", "Bank", "https://www.jkbank.com", "#00539B", "#E42529", "JK"),
  b("south-indian-bank", "South Indian Bank", "SIB", ["south indian bank", "sib"], "bank", "Bank", "https://www.southindianbank.bank.in", "#8C1D2F", "#C9A227", "SI"),
  b("bcbg", "BCBG", "BCBG", ["bcbg"], "merchant", "Fashion", "https://www.bcbg.com", "#111111", "#C9A227", "BC"),
  b("klikk", "KLIKK", "KLIKK", ["klikk"], "merchant", "Shopping", "https://www.hdfc.bank.in", "#111111", "#C9A227", "KL"),
  b("the-tea-trove", "The Tea Trove", "The Tea Trove", ["the tea trove"], "merchant", "Food", "https://www.hdfc.bank.in", "#111111", "#C9A227", "TT"),
  b("head-turners", "Head Turners", "Head Turners", ["head turners"], "merchant", "Health", "https://www.hdfc.bank.in", "#111111", "#C9A227", "HT"),
  b("calcutta-chai-co", "Calcutta Chai Co.", "Calcutta Chai Co.", ["calcutta chai co."], "merchant", "Food", "https://www.hdfc.bank.in", "#111111", "#C9A227", "CC"),
  b("doconline", "DocOnline", "DocOnline", ["doconline"], "merchant", "Health", "https://www.axis.bank.in", "#111111", "#C9A227", "DO"),
  b("kore-mobiles", "Kore Mobiles", "Kore Mobiles", ["kore mobiles"], "merchant", "Shopping & Electronics", "https://www.sbicard.com", "#111111", "#C9A227", "KM"),
  b("kbm-electronics", "KBM Electronics", "KBM Electronics", ["kbm electronics"], "merchant", "Shopping & Electronics", "https://www.sbicard.com", "#111111", "#C9A227", "KB"),
  b("gujarat-mobile", "Gujarat Mobile", "Gujarat Mobile", ["gujarat mobile"], "merchant", "Shopping & Electronics", "https://www.sbicard.com", "#111111", "#C9A227", "GM"),
  b("toothsi", "Toothsi", "Toothsi", ["toothsi"], "merchant", "Health", "https://www.indusind.bank.in", "#111111", "#C9A227", "TS"),
  b("fabhotels", "FabHotels", "FabHotels", ["fabhotels"], "merchant", "Travel", "https://www.fabhotels.com", "#111111", "#C9A227", "FH"),
  b("sandoz", "Sandoz", "Sandoz", ["sandoz"], "merchant", "Food", "https://www.americanexpress.com", "#111111", "#C9A227", "SZ"),
  b("the-oberoi", "The Oberoi", "The Oberoi", ["the oberoi"], "merchant", "Travel", "https://www.oberoihotels.com", "#111111", "#C9A227", "OB"),
  b("armani-caffe", "Armani Caffe", "Armani Caffe", ["armani caffe"], "merchant", "Food", "https://www.americanexpress.com", "#111111", "#C9A227", "AC"),
  b("massive-restaurants", "Massive Restaurants", "Massive Restaurants", ["massive restaurants"], "merchant", "Food", "https://www.americanexpress.com", "#111111", "#C9A227", "MR"),
  b("first-fiddle", "First Fiddle Restaurants", "First Fiddle Restaurants", ["first fiddle restaurants"], "merchant", "Food", "https://www.americanexpress.com", "#111111", "#C9A227", "FF"),
  b("olive-bar-kitchen", "Olive Bar & Kitchen", "Olive Bar & Kitchen", ["olive bar & kitchen"], "merchant", "Food", "https://www.americanexpress.com", "#111111", "#C9A227", "OL"),
  b("shangri-la", "Shangri-La New Delhi", "Shangri-La New Delhi", ["shangri-la new delhi"], "merchant", "Travel", "https://www.shangri-la.com", "#111111", "#C9A227", "SL"),
  b("bandhan-bank", "Bandhan Bank", "Bandhan Bank", ["bandhan bank"], "bank", "Bank", "https://bandhan.bank.in", "#111111", "#C9A227", "BB"),
  b("arigato-healthcare", "Arigato Healthcare", "Arigato Healthcare", ["arigato healthcare"], "merchant", "Health", "https://www.visa.co.in", "#111111", "#C9A227", "AH"),
  b("indian-overseas-bank", "Indian Overseas Bank", "Indian Overseas Bank", ["indian overseas bank"], "bank", "Bank", "https://www.iob.bank.in", "#111111", "#C9A227", "IO"),
  b("mastercard-golf", "Mastercard APAC Golf", "Mastercard APAC Golf", ["mastercard apac golf"], "merchant", "Entertainment", "https://specials.priceless.com", "#111111", "#C9A227", "MG"),
  b("nnoni", "Nnoni", "Nnoni", ["nnoni"], "merchant", "Shopping", "https://www.hdfc.bank.in", "#111111", "#C9A227", "NN"),
  b("dr-pauls", "Dr.Pauls", "Dr.Pauls", ["dr pauls", "drpauls"], "merchant", "Health", "https://www.hdfc.bank.in", "#111111", "#C9A227", "DP"),
  b("vishal-furnishings", "Vishal Furnishings", "Vishal Furnishings", ["vishal furnishings"], "merchant", "Home", "https://www.hdfc.bank.in", "#111111", "#C9A227", "VF"),
  b("ganpati-mobiles", "Ganpati Mobiles", "Ganpati Mobiles", ["ganpati mobiles"], "merchant", "Shopping & Electronics", "https://www.sbicard.com", "#111111", "#C9A227", "GM"),
  b("surat-diamond", "Surat Diamond", "Surat Diamond", ["surat diamond"], "merchant", "Shopping", "https://suratdiamond.com", "#111111", "#C9A227", "SD"),
  b("fnp", "FnP", "FnP", ["fnp", "ferns n petals", "ferns and petals"], "merchant", "Shopping", "https://www.bobcard.co.in", "#111111", "#C9A227", "FP"),
  b("hongs-kitchen", "Hong's Kitchen", "Hong's Kitchen", ["hongs kitchen", "hong kitchen"], "merchant", "Food", "https://www.visa.co.in", "#111111", "#C9A227", "HK"),
  b("titan", "Titan", "Titan", ["titan"], "merchant", "Fashion", "https://www.titan.co.in", "#111111", "#C9A227", "TI"),
  b("eatsure", "EatSure", "EatSure", ["eatsure"], "merchant", "Food", "https://www.visa.co.in", "#111111", "#C9A227", "ES"),
  b("behrouz-biryani", "Behrouz Biryani", "Behrouz Biryani", ["behrouz biryani", "behrouz"], "merchant", "Food", "https://www.visa.co.in", "#111111", "#C9A227", "BB"),
  b("oven-story", "Oven Story", "Oven Story", ["oven story"], "merchant", "Food", "https://www.ovenstory.in", "#111111", "#C9A227", "OS"),
  b("inayat-diamonds", "Inayat Diamonds", "Inayat Diamonds", ["inayat diamonds"], "merchant", "Shopping", "https://www.icici.bank.in", "#111111", "#C9A227", "ID"),
  b("guru-mobile", "Guru Mobile", "Guru Mobile", ["guru mobile", "guru mobiles"], "merchant", "Shopping & Electronics", "https://www.sbicard.com", "#111111", "#C9A227", "GM"),
  b("eco-mobility", "Eco Mobility", "Eco Mobility", ["eco mobility"], "merchant", "Travel", "https://www.kotak.bank.in", "#111111", "#C9A227", "EM"),
  b("being-iban", "Being Iban", "Being Iban", ["being iban"], "merchant", "Fashion", "https://www.hdfc.bank.in", "#111111", "#C9A227", "BI"),
  b("jbl", "JBL", "JBL", ["jbl"], "merchant", "Shopping & Electronics", "https://www.bobcard.co.in", "#111111", "#C9A227", "JB"),
  b("et-prime", "ET Prime", "ET Prime", ["et prime"], "merchant", "Subscriptions", "https://www.rupay.co.in", "#111111", "#C9A227", "ET"),
  b("wall-street-journal", "Wall Street Journal", "Wall Street Journal", ["wall street journal", "wsj"], "merchant", "Subscriptions", "https://www.wsj.com", "#111111", "#C9A227", "WS"),
  b("andhra-pradesh-state-cooperative-bank", "Andhra Pradesh State Cooperative Bank", "APCOB", ["andhra pradesh state cooperative bank", "apcob"], "bank", "Bank", "https://in.bookmyshow.com", "#111111", "#C9A227", "AP"),
  b("deutsche-bank", "Deutsche Bank", "Deutsche Bank", ["deutsche bank", "deutsche"], "bank", "Bank", "https://www.deutsche.bank.in", "#0018A8", "#111111", "DB"),
  b("sbm-bank", "SBM Bank", "SBM Bank", ["sbm bank", "sbm"], "bank", "Bank", "https://in.bookmyshow.com", "#111111", "#C9A227", "SB"),
  b("dcb-bank", "DCB Bank", "DCB Bank", ["dcb bank", "dcb"], "bank", "Bank", "https://in.bookmyshow.com", "#111111", "#C9A227", "DC"),
  b("aldo", "ALDO", "ALDO", ["aldo"], "merchant", "Fashion", "https://www.hdfc.bank.in", "#111111", "#C9A227", "AL"),
  b("labbuddy", "LabBuddy", "LabBuddy", ["labbuddy"], "merchant", "Health", "https://www.hdfc.bank.in", "#111111", "#C9A227", "LB"),
  b("cordelia-cruises", "Cordelia Cruises", "Cordelia Cruises", ["cordelia cruises", "cordelia"], "merchant", "Travel", "https://www.icici.bank.in", "#111111", "#C9A227", "CC"),
  b("paul-john-hotel", "The Paul John Hotel & Resorts", "Paul John", ["paul john", "the paul john hotel"], "merchant", "Travel", "https://www.icici.bank.in", "#111111", "#C9A227", "PJ"),
  b("comet", "Comet", "Comet", ["comet footwear"], "merchant", "Fashion", "https://www.icici.bank.in", "#111111", "#C9A227", "CO"),
  b("urban-ladder", "Urban Ladder", "Urban Ladder", ["urban ladder"], "merchant", "Home", "https://www.icici.bank.in", "#111111", "#C9A227", "UL"),
  b("wearkatha", "WearKatha", "WearKatha", ["wearkatha"], "merchant", "Fashion", "https://www.icici.bank.in", "#111111", "#C9A227", "WK"),
  b("onesky", "OneSky", "OneSky", ["onesky esim", "onesky"], "merchant", "Travel", "https://www.icici.bank.in", "#111111", "#C9A227", "OS"),
  b("b-new-mobiles", "B NEW Mobiles", "B NEW Mobiles", ["b new mobiles", "bnew mobiles"], "merchant", "Shopping & Electronics", "https://www.sbicard.com", "#111111", "#C9A227", "BN"),
  b("johor-specialist-hospital", "Johor Specialist Hospital", "Johor Specialist", ["johor specialist hospital"], "merchant", "Health", "https://www.visa.co.in", "#111111", "#C9A227", "JS"),
  b("senco-gold-diamonds", "Senco Gold & Diamonds", "Senco", ["senco gold", "senco gold & diamonds", "senco"], "merchant", "Shopping", "https://www.bobcard.co.in", "#111111", "#C9A227", "SG"),
  b("nandilath-g-mart", "Nandilath G Mart", "Nandilath G Mart", ["nandilath g mart", "nandilath"], "merchant", "Shopping & Electronics", "https://www.sbicard.com", "#111111", "#C9A227", "NG"),
  b("eagle-electronics", "Eagle Electronics", "Eagle Electronics", ["eagle electronics"], "merchant", "Shopping & Electronics", "https://www.sbicard.com", "#111111", "#C9A227", "EE"),
  b("confirmtkt", "ConfirmTkt", "ConfirmTkt", ["confirmtkt", "confirm tkt"], "merchant", "Travel", "https://www.hdfc.bank.in", "#111111", "#C9A227", "CT"),
  b("justa-hotels", "Justa Hotels", "Justa Hotels", ["justa hotels", "justa"], "merchant", "Travel", "https://www.icici.bank.in", "#111111", "#C9A227", "JH"),
  b("ember", "Ember", "Ember", ["ember cookware"], "merchant", "Shopping", "https://www.icici.bank.in", "#111111", "#C9A227", "EM"),
  b("vergo", "Vergo", "Vergo", ["vergo"], "merchant", "Shopping", "https://www.icici.bank.in", "#111111", "#C9A227", "VE"),
  b("fitelo", "Fitelo", "Fitelo", ["fitelo"], "merchant", "Health", "https://www.icici.bank.in", "#111111", "#C9A227", "FI"),
  b("bombay-shaving-company", "Bombay Shaving Company", "Bombay Shaving", ["bombay shaving company", "bombay shaving"], "merchant", "Shopping", "https://www.visa.co.in", "#111111", "#C9A227", "BS"),
  b("zouk", "Zouk", "Zouk", ["zouk"], "merchant", "Fashion", "https://www.visa.co.in", "#111111", "#C9A227", "ZO"),
  b("hoi", "HOI", "HOI", ["hoi", "hoi delhi airport", "hoi hyderabad airport"], "merchant", "Food", "https://www.visa.co.in", "#111111", "#C9A227", "HO"),
  b("wow-skin-science", "Wow Skin Science", "Wow Skin", ["wow skin science", "wow skin"], "merchant", "Shopping", "https://www.visa.co.in", "#111111", "#C9A227", "WS"),
  b("colorbar", "Colorbar", "Colorbar", ["colorbar"], "merchant", "Shopping", "https://www.visa.co.in", "#111111", "#C9A227", "CB"),
  b("clayco", "ClayCo", "ClayCo", ["clayco"], "merchant", "Shopping", "https://www.visa.co.in", "#111111", "#C9A227", "CC"),
  b("nua", "Nua", "Nua", ["nua"], "merchant", "Health", "https://www.visa.co.in", "#111111", "#C9A227", "NU"),
  b("vaaree", "Vaaree", "Vaaree", ["vaaree"], "merchant", "Home", "https://www.visa.co.in", "#111111", "#C9A227", "VA"),
  b("a-o-smith", "A.O. Smith", "A.O. Smith", ["a.o. smith"], "merchant", "Shopping", "https://www.axis.bank.in", "#111111", "#C9A227", "AO"),
  b("ather", "Ather", "Ather", ["ather"], "merchant", "Shopping", "https://www.axis.bank.in", "#111111", "#C9A227", "A"),
  b("bata", "Bata", "Bata", ["bata"], "merchant", "Shopping", "https://www.axis.bank.in", "#111111", "#C9A227", "B"),
  b("bonito-designs", "Bonito Designs", "Bonito Designs", ["bonito designs"], "merchant", "Shopping", "https://www.axis.bank.in", "#111111", "#C9A227", "BD"),
  b("bosch", "Bosch", "Bosch", ["bosch"], "merchant", "Shopping", "https://www.axis.bank.in", "#111111", "#C9A227", "B"),
  b("bose", "Bose", "Bose", ["bose"], "merchant", "Shopping", "https://www.axis.bank.in", "#111111", "#C9A227", "B"),
  b("canon", "Canon", "Canon", ["canon"], "merchant", "Shopping", "https://www.axis.bank.in", "#111111", "#C9A227", "C"),
  b("cathay-pacific", "Cathay Pacific", "Cathay Pacific", ["cathay pacific"], "merchant", "Shopping", "https://www.axis.bank.in", "#111111", "#C9A227", "CP"),
  b("chicago-pizza", "Chicago Pizza", "Chicago Pizza", ["chicago pizza"], "merchant", "Shopping", "https://www.axis.bank.in", "#111111", "#C9A227", "CP"),
  b("colorplus", "ColorPlus", "ColorPlus", ["colorplus"], "merchant", "Shopping", "https://www.axis.bank.in", "#111111", "#C9A227", "C"),
  b("daikin", "Daikin", "Daikin", ["daikin"], "merchant", "Shopping", "https://www.axis.bank.in", "#111111", "#C9A227", "D"),
  b("dell", "Dell", "Dell", ["dell"], "merchant", "Shopping", "https://www.axis.bank.in", "#111111", "#C9A227", "D"),
  b("durian", "Durian", "Durian", ["durian"], "merchant", "Shopping", "https://www.axis.bank.in", "#111111", "#C9A227", "D"),
  b("dyson", "Dyson", "Dyson", ["dyson"], "merchant", "Shopping", "https://www.axis.bank.in", "#111111", "#C9A227", "D"),
  b("electrolux", "Electrolux", "Electrolux", ["electrolux"], "merchant", "Shopping", "https://www.axis.bank.in", "#111111", "#C9A227", "E"),
  b("eureka-forbes", "Eureka Forbes", "Eureka Forbes", ["eureka forbes"], "merchant", "Shopping", "https://www.axis.bank.in", "#111111", "#C9A227", "EF"),
  b("ferns-n-petals", "Ferns N Petals", "Ferns N Petals", ["ferns n petals"], "merchant", "Shopping", "https://www.axis.bank.in", "#111111", "#C9A227", "FN"),
  b("grt-jewellers", "GRT Jewellers", "GRT Jewellers", ["grt jewellers"], "merchant", "Shopping", "https://www.axis.bank.in", "#111111", "#C9A227", "GJ"),
  b("gehna", "Gehna", "Gehna", ["gehna"], "merchant", "Shopping", "https://www.axis.bank.in", "#111111", "#C9A227", "G"),
  b("giva", "Giva", "Giva", ["giva"], "merchant", "Shopping", "https://www.axis.bank.in", "#111111", "#C9A227", "G"),
  b("godrej-appliances", "Godrej Appliances", "Godrej Appliances", ["godrej appliances", "godrej"], "merchant", "Shopping", "https://www.axis.bank.in", "#111111", "#C9A227", "GA"),
  b("hul-pureit", "HUL (Pureit)", "HUL (Pureit)", ["hul (pureit)", "pureit"], "merchant", "Shopping", "https://www.axis.bank.in", "#111111", "#C9A227", "HP"),
  b("hamleys", "Hamleys", "Hamleys", ["hamleys"], "merchant", "Shopping", "https://www.axis.bank.in", "#111111", "#C9A227", "H"),
  b("homecentre", "HomeCentre", "HomeCentre", ["homecentre"], "merchant", "Shopping", "https://www.axis.bank.in", "#111111", "#C9A227", "H"),
  b("hush-puppies", "Hush Puppies", "Hush Puppies", ["hush puppies"], "merchant", "Shopping", "https://www.axis.bank.in", "#111111", "#C9A227", "HP"),
  b("jack-jones", "Jack & Jones", "Jack & Jones", ["jack & jones"], "merchant", "Shopping", "https://www.axis.bank.in", "#111111", "#C9A227", "JJ"),
  b("joyalukkas", "Joyalukkas", "Joyalukkas", ["joyalukkas"], "merchant", "Shopping", "https://www.axis.bank.in", "#111111", "#C9A227", "J"),
  b("l-occitane", "L'Occitane", "L'Occitane", ["l'occitane"], "merchant", "Shopping", "https://www.axis.bank.in", "#111111", "#C9A227", "LO"),
  b("lionsgate-play", "Lionsgate Play", "Lionsgate Play", ["lionsgate play"], "merchant", "Shopping", "https://www.axis.bank.in", "#111111", "#C9A227", "LP"),
  b("lloyd", "Lloyd", "Lloyd", ["lloyd"], "merchant", "Shopping", "https://www.axis.bank.in", "#111111", "#C9A227", "L"),
  b("marshall", "Marshall", "Marshall", ["marshall"], "merchant", "Shopping", "https://www.axis.bank.in", "#111111", "#C9A227", "M"),
  b("motorola", "Motorola", "Motorola", ["motorola"], "merchant", "Shopping", "https://www.axis.bank.in", "#111111", "#C9A227", "M"),
  b("muscleblaze", "MuscleBlaze", "MuscleBlaze", ["muscleblaze"], "merchant", "Shopping", "https://www.axis.bank.in", "#111111", "#C9A227", "M"),
  b("only", "ONLY", "ONLY", ["only"], "merchant", "Shopping", "https://www.axis.bank.in", "#111111", "#C9A227", "O"),
  b("originate", "Originate", "Originate", ["originate"], "merchant", "Shopping", "https://www.axis.bank.in", "#111111", "#C9A227", "O"),
  b("raymond", "Raymond", "Raymond", ["raymond"], "merchant", "Shopping", "https://www.axis.bank.in", "#111111", "#C9A227", "R"),
  b("realme", "Realme", "Realme", ["realme"], "merchant", "Shopping", "https://www.axis.bank.in", "#111111", "#C9A227", "R"),
  b("selected", "SELECTED", "SELECTED", ["selected"], "merchant", "Shopping", "https://www.axis.bank.in", "#111111", "#C9A227", "S"),
  b("snitch", "SNITCH", "SNITCH", ["snitch"], "merchant", "Shopping", "https://www.axis.bank.in", "#111111", "#C9A227", "S"),
  b("saffronstays", "SaffronStays", "SaffronStays", ["saffronstays"], "merchant", "Shopping", "https://www.axis.bank.in", "#111111", "#C9A227", "S"),
  b("sony", "Sony", "Sony", ["sony"], "merchant", "Shopping", "https://www.axis.bank.in", "#111111", "#C9A227", "S"),
  b("tcl", "TCL", "TCL", ["tcl"], "merchant", "Shopping", "https://www.axis.bank.in", "#111111", "#C9A227", "T"),
  b("the-wall-street-journal", "The Wall Street Journal", "The Wall Street Journal", ["the wall street journal"], "merchant", "Shopping", "https://www.axis.bank.in", "#111111", "#C9A227", "TW"),
  b("toshiba", "Toshiba", "Toshiba", ["toshiba"], "merchant", "Shopping", "https://www.axis.bank.in", "#111111", "#C9A227", "T"),
  b("united-colors-of-benetton", "United Colors of Benetton", "United Colors of Benetton", ["united colors of benetton"], "merchant", "Shopping", "https://www.axis.bank.in", "#111111", "#C9A227", "UC"),
  b("voltas", "Voltas", "Voltas", ["voltas"], "merchant", "Shopping", "https://www.axis.bank.in", "#111111", "#C9A227", "V"),
  b("whirlpool", "Whirlpool", "Whirlpool", ["whirlpool"], "merchant", "Shopping", "https://www.axis.bank.in", "#111111", "#C9A227", "W"),
  b("xiaomi", "Xiaomi", "Xiaomi", ["xiaomi"], "merchant", "Shopping", "https://www.axis.bank.in", "#111111", "#C9A227", "X"),
  b("alaya-stays", "Alaya Stays", "Alaya Stays", ["alaya stays"], "merchant", "Shopping", "https://www.icici.bank.in", "#111111", "#C9A227", "AS"),
  b("asus", "Asus", "Asus", ["asus"], "merchant", "Shopping", "https://www.indusind.bank.in", "#111111", "#C9A227", "A"),
  b("ben-sherman", "Ben Sherman", "Ben Sherman", ["ben sherman"], "merchant", "Shopping", "https://www.hdfc.bank.in", "#111111", "#C9A227", "BS"),
  b("bookmark", "Bookmark", "Bookmark", ["bookmark"], "merchant", "Shopping", "https://www.icici.bank.in", "#111111", "#C9A227", "B"),
  b("cuminco", "Cuminco", "Cuminco", ["cuminco"], "merchant", "Shopping", "https://www.icici.bank.in", "#111111", "#C9A227", "C"),
  b("faber", "Faber", "Faber", ["faber"], "merchant", "Shopping", "https://www.indusind.bank.in", "#111111", "#C9A227", "F"),
  b("haus-kinder", "Haus & Kinder", "Haus & Kinder", ["haus & kinder"], "merchant", "Shopping", "https://www.icici.bank.in", "#111111", "#C9A227", "HK"),
  b("hazel-kitchenware", "Hazel Kitchenware", "Hazel Kitchenware", ["hazel kitchenware"], "merchant", "Shopping", "https://www.icici.bank.in", "#111111", "#C9A227", "HK"),
  b("hero", "Hero", "Hero", ["hero"], "merchant", "Shopping", "https://www.indusind.bank.in", "#111111", "#C9A227", "H"),
  b("inspl", "INSPL", "INSPL", ["inspl"], "merchant", "Shopping", "https://www.icici.bank.in", "#111111", "#C9A227", "I"),
  b("inaya-accessories", "Inaya Accessories", "Inaya Accessories", ["inaya accessories"], "merchant", "Shopping", "https://www.icici.bank.in", "#111111", "#C9A227", "IA"),
  b("indiafilings", "IndiaFilings", "IndiaFilings", ["indiafilings"], "merchant", "Shopping", "https://www.icici.bank.in", "#111111", "#C9A227", "I"),
  b("inglot", "Inglot", "Inglot", ["inglot"], "merchant", "Shopping", "https://www.hdfc.bank.in", "#111111", "#C9A227", "I"),
  b("interior-company", "Interior Company", "Interior Company", ["interior company"], "merchant", "Shopping", "https://www.icici.bank.in", "#111111", "#C9A227", "IC"),
  b("kitchenore", "KitchenOre", "KitchenOre", ["kitchenore"], "merchant", "Shopping", "https://www.icici.bank.in", "#111111", "#C9A227", "K"),
  b("lifecell", "Lifecell", "Lifecell", ["lifecell"], "merchant", "Shopping", "https://www.icici.bank.in", "#111111", "#C9A227", "L"),
  b("manoj-mobiles", "Manoj Mobiles", "Manoj Mobiles", ["manoj mobiles"], "merchant", "Shopping", "https://www.sbicard.com", "#111111", "#C9A227", "MM"),
  b("meradoc", "MeraDoc", "MeraDoc", ["meradoc"], "merchant", "Shopping", "https://www.icici.bank.in", "#111111", "#C9A227", "M"),
  b("microsoft", "Microsoft", "Microsoft", ["microsoft"], "merchant", "Shopping", "https://www.indusind.bank.in", "#111111", "#C9A227", "M"),
  b("mobiliti-world", "Mobiliti World", "Mobiliti World", ["mobiliti world"], "merchant", "Shopping", "https://www.sbicard.com", "#111111", "#C9A227", "MW"),
  b("myg", "MyG", "MyG", ["myg"], "merchant", "Shopping", "https://www.federal.bank.in", "#111111", "#C9A227", "M"),
  b("nikon", "Nikon", "Nikon", ["nikon"], "merchant", "Shopping", "https://www.indusind.bank.in", "#111111", "#C9A227", "N"),
  b("nomad", "Nomad", "Nomad", ["nomad"], "merchant", "Shopping", "https://www.icici.bank.in", "#111111", "#C9A227", "N"),
  b("onida", "Onida", "Onida", ["onida"], "merchant", "Shopping", "https://www.indusind.bank.in", "#111111", "#C9A227", "O"),
  b("reliance-trends", "Reliance Trends", "Reliance Trends", ["reliance trends"], "merchant", "Shopping", "https://www.federal.bank.in", "#111111", "#C9A227", "RT"),
  b("river-mobility", "River Mobility", "River Mobility", ["river mobility"], "merchant", "Shopping", "https://www.indusind.bank.in", "#111111", "#C9A227", "RM"),
  b("tvs-iqube", "TVS iQube", "TVS iQube", ["tvs iqube"], "merchant", "Shopping", "https://www.indusind.bank.in", "#111111", "#C9A227", "TI"),
  b("taxbuddy", "TaxBuddy", "TaxBuddy", ["taxbuddy"], "merchant", "Shopping", "https://www.icici.bank.in", "#111111", "#C9A227", "T"),
  b("visa2fly", "Visa2Fly", "Visa2Fly", ["visa2fly"], "merchant", "Shopping", "https://www.icici.bank.in", "#111111", "#C9A227", "V"),
  b("bath-body-works", "Bath & Body Works", "Bath & Body Works", ["bath & body works"], "merchant", "Shopping", "https://www.hdfc.bank.in", "#111111", "#C9A227", "BB"),
  b("charles-keith", "Charles & Keith", "Charles & Keith", ["charles & keith"], "merchant", "Shopping", "https://www.hdfc.bank.in", "#111111", "#C9A227", "CK"),
  b("r-and-b", "R&B", "R&B", ["r&b"], "merchant", "Shopping", "https://www.hdfc.bank.in", "#111111", "#C9A227", "RB"),
  b("sahu-agencies", "Sahu Agencies", "Sahu Agencies", ["sahu agencies"], "merchant", "Shopping", "https://www.sbicard.com", "#111111", "#C9A227", "SA"),
  b("bhatia-mobile", "Bhatia Mobile", "Bhatia Mobile", ["bhatia mobile"], "merchant", "Shopping", "https://www.sbicard.com", "#111111", "#C9A227", "BM"),
  b("fonebox-retail", "FoneBox Retail", "FoneBox Retail", ["fonebox retail"], "merchant", "Shopping", "https://www.sbicard.com", "#111111", "#C9A227", "FB"),
  b("mobile-centre", "Mobile Centre", "Mobile Centre", ["mobile centre"], "merchant", "Shopping", "https://www.sbicard.com", "#111111", "#C9A227", "MC"),
  b("flixbus", "FlixBus", "FlixBus", ["flixbus"], "merchant", "Shopping", "https://www.kotak.bank.in", "#111111", "#C9A227", "FX"),
  b("bangkok-hospital-phuket", "Bangkok Hospital Phuket", "Bangkok Hospital Phuket", ["bangkok hospital phuket"], "merchant", "Shopping", "https://www.visa.co.in", "#111111", "#C9A227", "BH"),
  b("akbar-travels", "Akbar Travels", "Akbar Travels", ["akbar travels"], "merchant", "Shopping", "https://www.icici.bank.in", "#111111", "#C9A227", "AT"),
  b("benq", "BenQ", "BenQ", ["benq"], "merchant", "Shopping", "https://www.icici.bank.in", "#111111", "#C9A227", "B"),
  b("blue-star", "Blue Star", "Blue Star", ["blue star"], "merchant", "Shopping", "https://www.icici.bank.in", "#111111", "#C9A227", "BS"),
  b("bytepe", "BytePe", "BytePe", ["bytepe"], "merchant", "Shopping", "https://www.icici.bank.in", "#111111", "#C9A227", "B"),
  b("caratlane", "CaratLane", "CaratLane", ["caratlane"], "merchant", "Shopping", "https://www.icici.bank.in", "#111111", "#C9A227", "C"),
  b("carrier-midea", "Carrier Midea", "Carrier Midea", ["carrier midea"], "merchant", "Shopping", "https://www.icici.bank.in", "#111111", "#C9A227", "CM"),
  b("duroflex", "Duroflex", "Duroflex", ["duroflex"], "merchant", "Shopping", "https://www.icici.bank.in", "#111111", "#C9A227", "D"),
  b("furniselan", "Furniselan", "Furniselan", ["furniselan"], "merchant", "Shopping", "https://www.icici.bank.in", "#111111", "#C9A227", "F"),
  b("liebherr", "Liebherr", "Liebherr", ["liebherr"], "merchant", "Shopping", "https://www.icici.bank.in", "#111111", "#C9A227", "L"),
  b("lumio", "Lumio", "Lumio", ["lumio"], "merchant", "Shopping", "https://www.icici.bank.in", "#111111", "#C9A227", "L"),
  b("nasher-miles", "Nasher Miles", "Nasher Miles", ["nasher miles"], "merchant", "Shopping", "https://www.icici.bank.in", "#111111", "#C9A227", "NM"),
  b("nespresso", "Nespresso", "Nespresso", ["nespresso"], "merchant", "Shopping", "https://www.icici.bank.in", "#111111", "#C9A227", "N"),
  b("nilkamal", "Nilkamal", "Nilkamal", ["nilkamal"], "merchant", "Shopping", "https://www.icici.bank.in", "#111111", "#C9A227", "N"),
  b("pickyourtrail", "PickYourTrail", "PickYourTrail", ["pickyourtrail"], "merchant", "Shopping", "https://www.icici.bank.in", "#111111", "#C9A227", "P"),
  b("redcliffe-labs", "Redcliffe Labs", "Redcliffe Labs", ["redcliffe labs"], "merchant", "Shopping", "https://www.icici.bank.in", "#111111", "#C9A227", "RL"),
  b("sharp", "Sharp", "Sharp", ["sharp"], "merchant", "Shopping", "https://www.icici.bank.in", "#111111", "#C9A227", "S"),
  b("sleepycat", "Sleepycat", "Sleepycat", ["sleepycat"], "merchant", "Shopping", "https://www.icici.bank.in", "#111111", "#C9A227", "S"),
  b("sleepyhead", "Sleepyhead", "Sleepyhead", ["sleepyhead"], "merchant", "Shopping", "https://www.icici.bank.in", "#111111", "#C9A227", "S"),
  b("solara-home", "Solara Home", "Solara Home", ["solara home"], "merchant", "Shopping", "https://www.icici.bank.in", "#111111", "#C9A227", "SH"),
  b("toshiba-midea", "Toshiba Midea", "Toshiba Midea", ["toshiba midea"], "merchant", "Shopping", "https://www.icici.bank.in", "#111111", "#C9A227", "TM"),
  b("redbus", "redBus", "redBus", ["redbus"], "merchant", "Shopping", "https://www.axis.bank.in", "#111111", "#C9A227", "R"),
  b("victorias-secret", "Victoria's Secret", "Victoria's Secret", ["victoria's secret"], "merchant", "Fashion", "https://offers.smartbuy.hdfc.bank.in", "#111111", "#C9A227", "VS"),
  b("nike-kids", "Nike Kids", "Nike Kids", ["nike kids"], "merchant", "Fashion", "https://offers.smartbuy.hdfc.bank.in", "#111111", "#C9A227", "NK"),
  b("kunchals", "Kunchals", "Kunchals", ["kunchals"], "merchant", "Shopping", "https://www.hdfc.bank.in", "#111111", "#C9A227", "K"),
  b("haute-sauce", "Haute Sauce", "Haute Sauce", ["haute sauce"], "merchant", "Fashion", "https://www.kotak.bank.in", "#111111", "#C9A227", "HS"),
  b("curated-dining", "Curated Dining", "Curated Dining", ["curated dining"], "merchant", "Food", "https://www.sbicard.com", "#111111", "#C9A227", "CD"),
  b("talabat", "Talabat", "Talabat", ["talabat"], "merchant", "Food", "https://www.sbicard.com", "#111111", "#C9A227", "T"),
  b("jetpac", "Jetpac", "Jetpac", ["jetpac"], "merchant", "Travel", "https://www.hsbc.co.in", "#111111", "#C9A227", "J"),
  b("truefitt-and-hill", "Truefitt & Hill", "Truefitt & Hill", ["truefitt & hill"], "merchant", "Health", "https://www.americanexpress.com", "#111111", "#C9A227", "TH"),
  b("my-pooja-box", "My Pooja Box", "My Pooja Box", ["my pooja box"], "merchant", "Shopping", "https://www.utkarsh.bank.in", "#111111", "#C9A227", "MP"),
  b("apollo-hospitals", "Apollo Hospitals", "Apollo Hospitals", ["apollo hospitals"], "merchant", "Health", "https://www.utkarsh.bank.in", "#111111", "#C9A227", "AH"),
  b("airalo", "Airalo", "Airalo", ["airalo"], "merchant", "Travel", "https://www.utkarsh.bank.in", "#111111", "#C9A227", "A"),
  b("zee5", "ZEE5", "ZEE5", ["zee5"], "merchant", "Entertainment", "https://bankofbaroda.bank.in", "#111111", "#C9A227", "Z"),
  b("classpass", "ClassPass", "ClassPass", ["classpass"], "merchant", "Health", "https://www.visa.co.in", "#111111", "#C9A227", "CP"),
  b("visa-meet-and-assist", "Visa Meet & Assist", "Visa Meet & Assist", ["visa meet & assist"], "merchant", "Travel", "https://www.visa.co.in", "#111111", "#C9A227", "VM"),
  b("sephora", "Sephora", "Sephora", ["sephora"], "merchant", "Shopping", "https://www.esaf.bank.in", "#111111", "#C9A227", "S"),
  b("hitachi", "Hitachi", "Hitachi", ["hitachi"], "merchant", "Electronics", "https://www.bobcard.co.in", "#111111", "#C9A227", "H"),
  b("infinix", "Infinix", "Infinix", ["infinix"], "merchant", "Electronics", "https://www.bobcard.co.in", "#111111", "#C9A227", "I"),
  b("livpure", "Livpure", "Livpure", ["livpure"], "merchant", "Electronics", "https://www.bobcard.co.in", "#111111", "#C9A227", "L"),
  b("bosch-and-siemens", "Bosch and Siemens", "Bosch and Siemens", ["bosch and siemens"], "merchant", "Electronics", "https://www.bobcard.co.in", "#111111", "#C9A227", "BS"),
  b("voltas-voltas-beko", "Voltas & Voltas Beko", "Voltas & Voltas Beko", ["voltas & voltas beko"], "merchant", "Electronics", "https://www.bobcard.co.in", "#111111", "#C9A227", "V"),
  b("pos-online-merchants", "POS & online merchants", "POS & online merchants", ["pos & online merchants"], "merchant", "Shopping", "https://www.hsbc.co.in", "#111111", "#C9A227", "POS"),
  b("lovable", "Lovable", "Lovable", ["lovable"], "merchant", "Fashion", "https://www.esaf.bank.in", "#111111", "#C9A227", "L"),
  b("swarovski", "Swarovski", "Swarovski", ["swarovski"], "merchant", "Fashion", "https://www.esaf.bank.in", "#111111", "#C9A227", "S"),
  b("versace", "Versace", "Versace", ["versace"], "merchant", "Fashion", "https://www.esaf.bank.in", "#111111", "#C9A227", "V"),
  b("michael-kors", "Michael Kors", "Michael Kors", ["michael kors"], "merchant", "Fashion", "https://www.esaf.bank.in", "#111111", "#C9A227", "MK"),
  b("diesel", "Diesel", "Diesel", ["diesel"], "merchant", "Fashion", "https://www.esaf.bank.in", "#111111", "#C9A227", "D"),
  b("emporio-armani", "Emporio Armani", "Emporio Armani", ["emporio armani"], "merchant", "Fashion", "https://www.esaf.bank.in", "#111111", "#C9A227", "EA"),
  b("coach", "Coach", "Coach", ["coach"], "merchant", "Fashion", "https://www.esaf.bank.in", "#111111", "#C9A227", "C"),
  b("bugatti", "Bugatti", "Bugatti", ["bugatti"], "merchant", "Fashion", "https://www.esaf.bank.in", "#111111", "#C9A227", "B"),
  b("uspa", "USPA", "USPA", ["uspa"], "merchant", "Fashion", "https://www.esaf.bank.in", "#111111", "#C9A227", "US"),
  b("kiro-beauty", "Kiro Beauty", "Kiro Beauty", ["kiro beauty"], "merchant", "Shopping", "https://www.esaf.bank.in", "#111111", "#C9A227", "KB"),
  b("mokobara", "Mokobara", "Mokobara", ["mokobara"], "merchant", "Fashion", "https://www.esaf.bank.in", "#111111", "#C9A227", "M"),
  b("cahoot", "Cahoot", "Cahoot", ["cahoot"], "merchant", "Fashion", "https://www.kotak.bank.in", "#111111", "#C9A227", "C"),
  b("jimmy-sales", "Jimmy Sales", "Jimmy Sales", ["jimmy sales"], "merchant", "Electronics", "https://www.sbicard.com", "#111111", "#C9A227", "JS"),
  b("pittappillil-agencies", "Pittappillil Agencies", "Pittappillil Agencies", ["pittappillil agencies"], "merchant", "Electronics", "https://www.sbicard.com", "#111111", "#C9A227", "PA"),
  b("pee-safe", "Pee Safe", "Pee Safe", ["pee safe"], "merchant", "Health", "https://www.hdfc.bank.in", "#111111", "#C9A227", "PS"),
  b("babyshop", "Babyshop", "Babyshop", ["babyshop"], "merchant", "Shopping", "https://www.hdfc.bank.in", "#111111", "#C9A227", "BS"),
  b("bakingo", "Bakingo", "Bakingo", ["bakingo"], "merchant", "Food", "https://www.hdfc.bank.in", "#111111", "#C9A227", "B"),
  b("wonderchef", "Wonderchef", "Wonderchef", ["wonderchef"], "merchant", "Home", "https://www.hdfc.bank.in", "#111111", "#C9A227", "W"),
  b("healing-hands-clinic", "Healing Hands Clinic", "Healing Hands Clinic", ["healing hands clinic"], "merchant", "Health", "https://www.iob.bank.in", "#111111", "#C9A227", "HH"),
  b("awfis", "Awfis", "Awfis", ["awfis"], "merchant", "Shopping", "https://www.iob.bank.in", "#111111", "#C9A227", "A"),
  b("ospree-duty-free", "Ospree Duty Free", "Ospree Duty Free", ["ospree duty free", "duty free shopping"], "merchant", "Travel", "https://www.rbl.bank.in", "#111111", "#C9A227", "OD"),
  b("biba", "Biba", "Biba", ["biba"], "merchant", "Fashion", "https://www.hdfc.bank.in", "#111111", "#C9A227", "BI"),
  b("mothercare", "Mothercare", "Mothercare", ["mothercare"], "merchant", "Fashion", "https://www.hdfc.bank.in", "#111111", "#C9A227", "MC"),
  b("isharya", "Isharya", "Isharya", ["isharya"], "merchant", "Fashion", "https://www.hdfc.bank.in", "#111111", "#C9A227", "IS"),
  b("just-watches", "Just Watches", "Just Watches", ["just watches"], "merchant", "Shopping", "https://www.hdfc.bank.in", "#111111", "#C9A227", "JW"),
  b("city-union-bank", "City Union Bank", "City Union Bank", ["city union bank", "city union"], "bank", "Bank", "https://in.bookmyshow.com", "#111111", "#C9A227", "CU"),
  b("telangana-state-cooperative-apex-bank", "Telangana State Cooperative Apex Bank", "Telangana Apex Bank", ["telangana state cooperative apex bank", "telangana apex"], "bank", "Bank", "https://in.bookmyshow.com", "#111111", "#C9A227", "TA"),
  b("realtooth", "Realtooth", "Realtooth", ["realtooth"], "merchant", "Health", "https://www.hdfc.bank.in", "#111111", "#C9A227", "RT"),
  b("airbnb", "Airbnb", "Airbnb", ["airbnb"], "merchant", "Travel", "https://www.hdfc.bank.in", "#111111", "#C9A227", "AB"),
  b("international-pos-merchants", "International POS merchants", "International POS merchants", ["international pos merchants"], "merchant", "Travel", "https://www.hsbc.bank.in", "#111111", "#C9A227", "POS"),
  b("electronic-paradise", "Electronic Paradise", "Electronic Paradise", ["electronic paradise"], "merchant", "Electronics", "https://www.sbicard.com", "#111111", "#C9A227", "EP"),
  b("metro-cash-carry", "Metro Cash & Carry", "Metro Cash & Carry", ["metro cash & carry", "metro cash and carry"], "merchant", "Groceries", "https://www.visa.co.in", "#111111", "#C9A227", "MC"),
  b("centro", "Centro", "Centro", ["centro"], "merchant", "Shopping", "https://www.visa.co.in", "#111111", "#C9A227", "CE"),
  b("iocl", "IOCL", "IOCL", ["iocl", "indian oil"], "merchant", "Fuel", "https://www.visa.co.in", "#111111", "#C9A227", "IO"),
  b("pngs", "PNGS", "PNGS", ["pngs"], "merchant", "Shopping", "https://www.icici.bank.in", "#111111", "#C9A227", "PN"),
  b("poorvika-mobiles", "Poorvika Mobiles", "Poorvika Mobiles", ["poorvika mobiles", "poorvika"], "merchant", "Electronics", "https://www.sbicard.com", "#111111", "#C9A227", "PM"),
  b("hero-motorbikes", "Hero Motorbikes", "Hero Motorbikes", ["hero motorbikes"], "merchant", "Shopping", "https://www.kotak.bank.in", "#111111", "#C9A227", "HM"),
  b("river-cash", "River Cash", "River Cash", ["river cash"], "merchant", "Shopping", "https://www.kotak.bank.in", "#111111", "#C9A227", "RC"),
  b("v-guard", "V-Guard", "V-Guard", ["v-guard", "vguard"], "merchant", "Electronics", "https://www.dbs.bank.in", "#111111", "#C9A227", "VG"),
  b("akbar-holidays", "Akbar Holidays", "Akbar Holidays", ["akbar holidays"], "merchant", "Travel", "https://www.rbl.bank.in", "#111111", "#C9A227", "AH"),
  b("rentenpe", "RentenPe", "RentenPe", ["rentenpe"], "merchant", "Bills", "https://www.rbl.bank.in", "#111111", "#C9A227", "RP"),
];

export const BRAND_CATEGORIES = [...new Set(BRAND_REGISTRY.map((x) => x.category))].sort();

/**
 * Brands with no domain of their own in the registry: `officialWebsite` is
 * empty, a generic category, or the issuing bank/network's offer page
 * (audited 2026-12-20 — e.g. Klikk/Kore Mobiles/Sandoz offers live on
 * HDFC/SBI Card/Amex pages). Deriving a favicon for these would show the
 * WRONG company's logo, so they keep the text wordmark sticker.
 */
export const NO_OWN_DOMAIN: ReadonlySet<string> = new Set([
  // No website / generic categories.
  "intune", "gola-sizzlers", "duty-free", "lunch-box", "my-nori",
  "utility-bills", "grocery-merchants",
  // SBI Card offer-page merchants.
  "digi1", "poojara-telecom", "go-mobile", "kore-mobiles", "kbm-electronics",
  "gujarat-mobile", "ganpati-mobiles",
  // HDFC Bank offer-page merchants.
  "klikk", "the-tea-trove", "head-turners", "calcutta-chai-co", "nnoni",
  "dr-pauls", "vishal-furnishings",
  // Other issuer/network offer-page merchants.
  "doconline", "toothsi", "sandoz", "armani-caffe", "massive-restaurants",
  "first-fiddle", "olive-bar-kitchen", "arigato-healthcare", "hongs-kitchen",
  "fnp", "courtly", "mastercard-golf", "eatsure", "behrouz-biryani",
  "inayat-diamonds", "guru-mobile", "eco-mobility", "being-iban", "jbl",
  "et-prime", "andhra-pradesh-state-cooperative-bank",
  "aldo", "labbuddy", "cordelia-cruises", "paul-john-hotel", "comet",
  "urban-ladder", "wearkatha", "onesky", "b-new-mobiles",
  "johor-specialist-hospital", "senco-gold-diamonds", "dcb-bank", "sbm-bank",
  "nandilath-g-mart", "eagle-electronics", "confirmtkt", "justa-hotels",
  "ember", "vergo", "fitelo", "bombay-shaving-company", "zouk", "hoi",
  "wow-skin-science", "colorbar", "clayco", "nua", "vaaree",
  // Axis Bank offer-page merchants (wordmark-only).
  "a-o-smith", "ather", "bata", "bonito-designs", "bosch", "bose", "canon", "cathay-pacific", "chicago-pizza", "colorplus", "daikin", "dell", "durian", "dyson", "electrolux", "eureka-forbes", "ferns-n-petals", "grt-jewellers", "gehna", "giva", "godrej-appliances", "hul-pureit", "hamleys", "homecentre", "hush-puppies", "jack-jones", "joyalukkas", "l-occitane", "lionsgate-play", "lloyd", "marshall", "motorola", "muscleblaze", "only", "originate", "raymond", "realme", "selected", "snitch", "saffronstays", "sony", "tcl", "the-wall-street-journal", "toshiba", "united-colors-of-benetton", "voltas", "whirlpool", "xiaomi", "redbus",
  // Cycle 13 issuer-page merchants (wordmark-only).
  // Cycle 14 issuer-page merchants (wordmark-only).
  "bath-body-works", "charles-keith", "r-and-b", "sahu-agencies", "bhatia-mobile", "fonebox-retail", "mobile-centre", "flixbus", "bangkok-hospital-phuket", "akbar-travels", "benq", "blue-star", "bytepe", "caratlane", "carrier-midea", "duroflex", "furniselan", "liebherr", "lumio", "nasher-miles", "nespresso", "nilkamal", "pickyourtrail", "redcliffe-labs", "sharp", "sleepycat", "sleepyhead", "solara-home", "toshiba-midea",
  "alaya-stays", "asus", "ben-sherman", "bookmark", "cuminco", "faber", "haus-kinder", "hazel-kitchenware", "hero", "inspl", "inaya-accessories", "indiafilings", "inglot", "interior-company", "kitchenore", "lifecell", "manoj-mobiles", "meradoc", "microsoft", "mobiliti-world", "myg", "nikon", "nomad", "onida", "reliance-trends", "river-mobility", "tvs-iqube", "taxbuddy", "visa2fly",
  "victorias-secret", "nike-kids", "kunchals", "haute-sauce", "curated-dining", "talabat", "jetpac", "truefitt-and-hill", "my-pooja-box", "apollo-hospitals", "airalo", "zee5", "classpass", "visa-meet-and-assist", "sephora", "hitachi", "infinix", "livpure", "bosch-and-siemens", "voltas-voltas-beko", "pos-online-merchants",
  // Cycle 16 issuer-page merchants (wordmark-only).
  "babyshop", "pee-safe", "pittappillil-agencies", "jimmy-sales", "cahoot", "mokobara", "kiro-beauty", "uspa", "bugatti", "coach", "emporio-armani", "diesel", "michael-kors", "versace", "swarovski", "lovable",
  // Cycle 17 issuer-page merchants (wordmark-only).
  "bakingo", "wonderchef", "healing-hands-clinic", "awfis", "ospree-duty-free", "international-pos-merchants",
  // Cycle 18 issuer-page merchants (wordmark-only).
  "biba", "mothercare", "isharya", "just-watches", "city-union-bank", "telangana-state-cooperative-apex-bank",
  // Cycle 19 issuer-page merchants (wordmark-only).
  "realtooth", "airbnb",
  // Cycle 20 issuer-page merchants (wordmark-only).
  "electronic-paradise", "metro-cash-carry", "centro", "iocl",
  // Cycle 21 issuer-page merchants (wordmark-only).
  "pngs", "poorvika-mobiles", "hero-motorbikes", "river-cash", "v-guard",
  "akbar-holidays", "rentenpe",
]);

/**
 * Official-domain favicon for a brand, e.g. Flipkart →
 * https://www.flipkart.com/favicon.ico, HDFC Bank →
 * https://www.hdfcbank.com/favicon.ico. Returns undefined when the brand
 * has no own domain (wordmark fallback) or the website is not https.
 * Nothing is stored locally; the browser loads it from the brand itself.
 */
export function brandFaviconUrl(entry: BrandEntry | null | undefined): string | undefined {
  if (!entry || NO_OWN_DOMAIN.has(entry.brandId)) return undefined;
  try {
    const url = new URL(entry.officialWebsite);
    if (url.protocol !== "https:" || !url.hostname.includes(".")) return undefined;
    return `https://${url.hostname}/favicon.ico`;
  } catch {
    return undefined;
  }
}

/** Logo image to render: admin licensed asset first, else official favicon. */
export function brandLogoSrc(entry: BrandEntry | null | undefined): string | undefined {
  return entry?.logoUrl || brandFaviconUrl(entry);
}

/**
 * Original-logo candidates for a brand, best first (Krish, 2026-12-21):
 * the brand's own apple-touch-icon (large, clear) from its official
 * domain, then the precomposed variant, then a 128px official-domain
 * icon via Google's favicon service (verified 200 for Flipkart, Myntra,
 * Swiggy, Zomato, Amazon, Cleartrip, AJIO, MakeMyTrip, BookMyShow,
 * Zepto, Blinkit, Nykaa, Croma on 2026-12-21; Clearbit's logo service
 * no longer resolves), then the plain favicon. The component advances
 * on image error and falls back to the text wordmark only when every
 * candidate fails. Nothing is copied or stored.
 */
export function brandLogoCandidates(entry: BrandEntry | null | undefined): string[] {
  if (!entry || NO_OWN_DOMAIN.has(entry.brandId)) return [];
  try {
    const url = new URL(entry.officialWebsite);
    if (url.protocol !== "https:" || !url.hostname.includes(".")) return [];
    const host = url.hostname;
    const bare = host.replace(/^www\./, "");
    return [
      `https://${host}/apple-touch-icon.png`,
      `https://${host}/apple-touch-icon-precomposed.png`,
      `https://www.google.com/s2/favicons?domain=${bare}&sz=128`,
      `https://${host}/favicon.ico`,
    ];
  } catch {
    return [];
  }
}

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

