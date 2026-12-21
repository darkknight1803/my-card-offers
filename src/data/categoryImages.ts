// Real offer photographs (Unsplash, free-to-use licence) used as the
// visual background on offer cards / detail hero. Photos are matched to
// the offer itself — merchant + title keywords first (flight, hotel,
// bus, burger, pizza, phone, fashion…), category photo as fallback.
// Never merchant offer artwork. Attribution kept here and in
// docs/BRAND_SYSTEM.md, not shown in the UI (Krish, 2026-12-21).
// Direct images.unsplash.com URLs, each verified reachable (HTTP 200)
// on 2026-12-21. If an image fails to load the card falls back to the
// brand-colour gradient + icon.
const u = (id: string) =>
  `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=900&q=80`;

export const CATEGORY_IMAGES: Record<string, string> = {
  Travel: u("1436491865332-7a61a109cc05"),
  Food: u("1504674900247-0877df9cc836"),
  Shopping: u("1483985988355-763728e1935b"),
  Fashion: u("1445205170230-053b83016050"),
  Groceries: u("1542838132-92c53300491e"),
  Entertainment: u("1489599849927-2ee91cede3ba"),
  Electronics: u("1496181133206-80ce9b88a853"),
  Home: u("1586023492125-27b2c045efd7"),
  Fuel: u("1615829386703-e2bb66a7cb7d"),
  Health: u("1544161515-4ab6ce6db874"),
  Bills: u("1554224155-6726b3ff858f"),
  Subscriptions: u("1593359677879-a4bb92f829d1"),
  Education: u("1503676260728-1c00da094a0b"),
  Other: u("1556742049-0cfed4f6a45d"),
};

export function categoryImage(category: string): string {
  return CATEGORY_IMAGES[category] ?? CATEGORY_IMAGES.Other!;
}

/** Offer-specific photos, keyed by what the offer is actually for. */
export const OFFER_IMAGES = {
  flight: u("1436491865332-7a61a109cc05"),
  hotel: u("1566073771259-6a8506099945"),
  bus: u("1544620347-c4fd4a3d5957"),
  train: u("1474487548417-781cb71495f3"),
  cab: u("1449965408869-eaa3f722e40d"),
  car: u("1494976388531-d1058494cdd8"),
  burger: u("1568901346375-23c9450c58cd"),
  pizza: u("1513104890138-7c749659a591"),
  biryani: u("1589302168068-964664d93dc0"),
  coffee: u("1495474472287-4d71bcdd2085"),
  dessert: u("1551024506-0bccd828d307"),
  dining: u("1414235077428-338989a2e8c0"),
  grocery: u("1540420773420-3366772f4999"),
  phone: u("1511707171634-5f897ff02aa9"),
  laptop: u("1496181133206-80ce9b88a853"),
  tv: u("1593359677879-a4bb92f829d1"),
  headphones: u("1505740420928-5e560c06d30e"),
  earbuds: u("1590658268037-6bf12165a8df"),
  smartwatch: u("1579586337278-3befd40fd17a"),
  watch: u("1523275335684-37898b6baf30"),
  shoes: u("1542291026-7eec264c27ff"),
  fashion: u("1445205170230-053b83016050"),
  beauty: u("1596462502278-27bfdc403348"),
  perfume: u("1541643600914-78b084683601"),
  sunglasses: u("1572635196237-14b3f281503f"),
  eyewear: u("1574258495973-f010dfbb5371"),
  handbag: u("1584917865442-de89df76afd3"),
  jewellery: u("1515562141207-7a88fb7ce338"),
  cinema: u("1489599849927-2ee91cede3ba"),
  gaming: u("1606813907291-d86efa9b94db"),
  furniture: u("1555041469-a586c61ea9bc"),
  kitchen: u("1556911220-bff31c812dba"),
  cookware: u("1585515320310-259814833e62"),
  health: u("1576091160399-112ba8d25d1d"),
  fitness: u("1534438327276-14e5300c3a48"),
  gift: u("1549465220-1a8b9238cd48"),
  insurance: u("1450101499163-c8848c66ca85"),
  shopping: u("1483985988355-763728e1935b"),
} as const;

type OfferImageKey = keyof typeof OFFER_IMAGES;

/* Ordered rules: first match wins. Specific product/merchant signals
   beat generic category words, so a Cleartrip hotel offer shows a
   hotel, a Swiggy burger offer a burger, an Apple phone offer a phone. */
const RULES: [RegExp, OfferImageKey][] = [
  [/burger|mcdonald|burger king|kfc|fried chicken/, "burger"],
  [/pizza|domino|pizza hut/, "pizza"],
  [/biryani|behrouz/, "biryani"],
  [/coffee|starbucks|cafe|café/, "coffee"],
  [/cake|dessert|ice ?cream|bakery|sweet/, "dessert"],
  [/hotel|stay|resort|oyo|treebo|fabhotel/, "hotel"],
  [/flight|airline|air india|indigo|spicejet|akasa|vistara/, "flight"],
  [/\bbus\b|redbus|abhibus/, "bus"],
  [/train|railway|irctc|metro/, "train"],
  [/\bcab\b|taxi|uber|ola\b|rapido/, "cab"],
  [/iphone|smartphone|mobile phone|galaxy|pixel|oneplus|redmi|realme|vivo|oppo|phonewale|kore|poojara|digi1|go mobile|guru mobile/, "phone"],
  [/laptop|macbook|notebook computer/, "laptop"],
  [/television|\btv\b|oled|qled/, "tv"],
  [/headphone|headset/, "headphones"],
  [/earbud|airpod|earphone|neckband/, "earbuds"],
  [/smart ?watch|apple watch/, "smartwatch"],
  [/\bwatch\b|titan|fastrack|fossil/, "watch"],
  [/shoe|sneaker|footwear|nike|adidas|puma|bata|metro shoes/, "shoes"],
  [/perfume|fragrance|deodorant/, "perfume"],
  [/sunglass/, "sunglasses"],
  [/eyewear| spectacles|lenskart|eyeglass/, "eyewear"],
  [/handbag|\bbag\b|backpack|luggage|suitcase|american tourister|safari/, "handbag"],
  [/jewel|diamond|gold\b|tanishq|kalyan|inayat|caratlane/, "jewellery"],
  [/lipstick|makeup|cosmetic|skincare|beauty|nykaa|mamaearth|wow skin/, "beauty"],
  [/movie|cinema|bookmyshow|pvr|inox|district|ticket.*film|film.*ticket/, "cinema"],
  [/gaming|playstation|xbox|game\b/, "gaming"],
  [/furniture|sofa|pepperfry|urban ladder|wakefit|mattress/, "furniture"],
  [/kitchen|cookware|prestige|pigeon|hawkins|mixer|grinder|air fryer/, "cookware"],
  [/fridge|refrigerator|washing machine|air conditioner|\bac\b|appliance|lg\b|samsung.*home/, "kitchen"],
  [/eazydiner|dining|restaurant|dine|buffet/, "dining"],
  [/swiggy|zomato|eatsure|oven story|faasos|food order|food delivery/, "biryani"],
  [/zepto|blinkit|bigbasket|instamart|grocery|groceries|dmart|d-mart|fresh/, "grocery"],
  [/ajio|myntra|fashion|clothing|apparel|zudio|westside|pantaloons|lifestyle stores|shoppers stop|max fashion|meesho/, "fashion"],
  [/apollo|pharmacy|medicine|health|hospital|diagnostic|lab test|toothsi|doconline|arigato/, "health"],
  [/gym|fitness|cult\.fit|curefit|yoga/, "fitness"],
  [/gift card|gift voucher|gyftr|woohoo/, "gift"],
  [/insurance|term plan|policy/, "insurance"],
  [/cleartrip|makemytrip|yatra|ixigo|goibibo|easemytrip|travel|trip|holiday|vacation/, "flight"],
  [/croma|reliance digital|vijay sales|electronics|gadget/, "phone"],
  [/amazon|flipkart|tata cliq|shopping|sale\b/, "shopping"],
  [/\bcar\b|automobile|ev charging|eco mobility/, "car"],
];

export interface OfferImageInput {
  id?: string | null;
  merchant?: string | null;
  title?: string | null;
  category?: string | null;
}

/* Duplicate-photo variety: neighbouring offers that resolve to the same
   base photo (e.g. many Swiggy/biryani or flight cards) rotate through
   focal-crop variants of that same verified Unsplash photo, chosen by a
   stable hash of the offer id — grid and detail agree, no new/unverified
   image URLs, and offers without an id keep the base photo. */
const PHOTO_VARIANTS = [
  "",
  "&crop=focalpoint&fp-x=0.28&fp-y=0.42",
  "&crop=focalpoint&fp-x=0.72&fp-y=0.58",
  "&crop=focalpoint&fp-x=0.5&fp-y=0.3",
] as const;
export function photoVariant(url: string, seed?: string | null): string {
  if (!seed) return url;
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return url + PHOTO_VARIANTS[h % PHOTO_VARIANTS.length];
}

/** Photo for one offer: merchant/title match, else its category photo. */
export function offerImage(offer: OfferImageInput): string {
  const hay = `${offer.merchant ?? ""} ${offer.title ?? ""}`.toLowerCase();
  for (const [re, key] of RULES) if (re.test(hay)) return photoVariant(OFFER_IMAGES[key], offer.id);
  return photoVariant(categoryImage(offer.category ?? "Other"), offer.id);
}
