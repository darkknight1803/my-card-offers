// Realistic card design system — code-rendered card faces, no images.
//
// Legal/accuracy: every design here is an original colour/pattern
// approximation built from config (colours, gradient, texture, layout).
// No official card images or bank logos are copied or embedded; the bank
// name is rendered as styled text and network marks are simple text/SVG
// renditions. UI must show: "Illustrative card design. Your actual card
// may look different."
//
// This module is pure data + logic (no React) so scripts/check.mjs and
// scripts/generate-card-preview.mjs can import the exact same configs
// the app renders — the standalone preview can never drift.

import { CARD_CATALOG, type CatalogCard } from "./cardCatalog";

export type CardTexture = "solid" | "gradient" | "metallic" | "matte" | "pattern";
export type ChipStyle = "gold" | "silver" | "dark" | "pale";
export type CardLayout = "horizontal" | "vertical";
export type NetworkPosition = "bottom-right" | "top-right" | "bottom-left";
export type CardPattern =
  | "none" | "waves" | "rings" | "stripes" | "dots" | "diagonal" | "tiger" | "grid" | "arc";
export type DesignTier = "Entry" | "Mid" | "Premium" | "Super Premium" | "Co-brand";

export interface CardDesignConfig {
  primaryColor: string;
  secondaryColor: string;
  /** CSS gradient angle in degrees. */
  gradientDirection: number;
  texture: CardTexture;
  pattern: CardPattern;
  textColor: string;
  chipStyle: ChipStyle;
  layout: CardLayout;
  accentColor: string;
  networkPosition: NetworkPosition;
  tier: DesignTier;
  /** "hand" = matched to the real card's colour scheme; "fallback" = generated. */
  source: "hand" | "fallback" | "custom";
  /** Short human summary for the review preview, e.g. "matte black, gold foil". */
  note: string;
}

export const ILLUSTRATIVE_NOTE =
  "Illustrative card design. Your actual card may look different.";

/** Bank brand colours (public brand colour approximations, not logos). */
export const BANK_BRAND_COLORS: Record<string, { primary: string; secondary: string; accent: string }> = {
  "HDFC Bank": { primary: "#004c8f", secondary: "#002a52", accent: "#e31837" },
  "SBI": { primary: "#1b4f9c", secondary: "#0d2c5c", accent: "#00b2a9" },
  "SBI Card": { primary: "#1b4f9c", secondary: "#0d2c5c", accent: "#00b2a9" },
  "ICICI Bank": { primary: "#7a1f2b", secondary: "#4a0f18", accent: "#f58220" },
  "Axis Bank": { primary: "#97144d", secondary: "#5c0b30", accent: "#e8b4c8" },
  "Kotak Mahindra Bank": { primary: "#c8102e", secondary: "#7a0a1e", accent: "#ffffff" },
  "Yes Bank": { primary: "#005eb8", secondary: "#003a73", accent: "#e31837" },
  "IDFC FIRST Bank": { primary: "#9d1d27", secondary: "#5f1016", accent: "#f5c518" },
  "AU Small Finance Bank": { primary: "#5b2c83", secondary: "#371a52", accent: "#f26522" },
  "RBL Bank": { primary: "#00539f", secondary: "#00305e", accent: "#e31837" },
  "IndusInd Bank": { primary: "#6e2b25", secondary: "#3f1712", accent: "#c9a24b" },
  "Punjab National Bank": { primary: "#7a1f2b", secondary: "#4a0f18", accent: "#f5c518" },
  "Bank of Baroda": { primary: "#e85d1f", secondary: "#9c3a0e", accent: "#1b4f9c" },
  "Canara Bank": { primary: "#00549f", secondary: "#00305e", accent: "#ffcb05" },
  "Union Bank of India": { primary: "#00549f", secondary: "#00305e", accent: "#e31837" },
  "Bank of India": { primary: "#1b4f9c", secondary: "#0d2c5c", accent: "#f58220" },
  "Federal Bank": { primary: "#004b8d", secondary: "#002a52", accent: "#f5c518" },
  "Standard Chartered": { primary: "#0072aa", secondary: "#003a5c", accent: "#38d200" },
  "HSBC": { primary: "#db0011", secondary: "#8f000b", accent: "#ffffff" },
  "IDBI Bank": { primary: "#00857c", secondary: "#004f4a", accent: "#f58220" },
  "Indian Bank": { primary: "#1b4f9c", secondary: "#0d2c5c", accent: "#f58220" },
  "American Express": { primary: "#2e77bc", secondary: "#16456e", accent: "#ffffff" },
  "CSB Bank": { primary: "#3b1470", secondary: "#170838", accent: "#c4b5fd" },
  "Slice": { primary: "#1c1c1c", secondary: "#000000", accent: "#ffffff" },
  "Uni": { primary: "#0f766e", secondary: "#04241f", accent: "#5eead4" },
  "Kiwi": { primary: "#16a34a", secondary: "#052e16", accent: "#bbf7d0" },
};

const GOLD = "#d4af37";
const IVORY = "#f7f3e9";

function d(
  primaryColor: string, secondaryColor: string,
  opts: Partial<CardDesignConfig> & { note: string },
): CardDesignConfig {
  return {
    primaryColor, secondaryColor,
    gradientDirection: opts.gradientDirection ?? 135,
    texture: opts.texture ?? "gradient",
    pattern: opts.pattern ?? "none",
    textColor: opts.textColor ?? IVORY,
    chipStyle: opts.chipStyle ?? "gold",
    layout: opts.layout ?? "horizontal",
    accentColor: opts.accentColor ?? GOLD,
    networkPosition: opts.networkPosition ?? "bottom-right",
    tier: opts.tier ?? "Mid",
    source: "hand",
    note: opts.note,
  };
}

/**
 * Hand-matched colour schemes for every named catalog credit card,
 * approximated from each card's real-world colourway (colours/patterns
 * only — no artwork, logos or images copied).
 */
export const HAND_DESIGNS: Record<string, CardDesignConfig> = {
  // HDFC Bank
  "hdfc-bank-infinia": d("#1a1a1a", "#000000", { texture: "metallic", accentColor: GOLD, tier: "Super Premium", note: "matte black metal, gold foil accents" }),
  "hdfc-bank-diners-club-black": d("#101010", "#2b2b2b", { texture: "metallic", chipStyle: "silver", accentColor: "#c0c0c0", tier: "Super Premium", note: "black metal, silver detailing" }),
  "hdfc-bank-regalia-gold": d("#8a6d2f", "#3d2f10", { texture: "metallic", pattern: "arc", tier: "Premium", note: "antique gold metallic, dark bronze edge" }),
  "hdfc-bank-millennia": d("#2563eb", "#2B2B2B", { pattern: "waves", accentColor: "#93c5fd", tier: "Mid", note: "blue-to-violet gradient, wave pattern" }),
  "hdfc-bank-moneyback-plus": d("#0b3d91", "#061f4d", { pattern: "diagonal", accentColor: "#7dd3fc", tier: "Entry", note: "deep HDFC blue, diagonal sheen" }),
  "hdfc-bank-swiggy-hdfc": d("#fc8019", "#7a3403", { pattern: "dots", accentColor: "#ffffff", tier: "Co-brand", note: "Swiggy orange co-brand" }),
  "hdfc-bank-tata-neu-infinity": d("#2b1055", "#0f0524", { texture: "metallic", pattern: "rings", accentColor: "#a78bfa", tier: "Co-brand", note: "deep Tata Neu purple, ring motif" }),
  // SBI Card
  "sbi-card-cashback": d("#7dd3fc", "#1d6fb8", { textColor: "#06283d", chipStyle: "pale", accentColor: "#ffffff", tier: "Mid", note: "pale sky blue fading to SBI blue" }),
  "sbi-card-simplyclick": d("#1b4f9c", "#0d2c5c", { pattern: "waves", accentColor: "#00b2a9", tier: "Entry", note: "SBI blue with teal wave" }),
  "sbi-card-simplysave": d("#0e7a5f", "#064734", { pattern: "diagonal", accentColor: "#a7f3d0", tier: "Entry", note: "green everyday-spend design" }),
  "sbi-card-elite": d("#141414", "#000000", { texture: "metallic", pattern: "grid", tier: "Premium", note: "black elite metal, gold chip" }),
  "sbi-card-bpcl-sbi-card": d("#f5c518", "#1b4f9c", { textColor: "#10243e", pattern: "diagonal", accentColor: "#1b4f9c", tier: "Co-brand", note: "BPCL yellow into SBI blue" }),
  "sbi-card-air-india-signature": d("#c8102e", "#5c0a18", { pattern: "arc", accentColor: GOLD, tier: "Co-brand", note: "Air India red, gold arc" }),
  // ICICI Bank
  "icici-bank-amazon-pay": d("#131921", "#232f3e", { pattern: "arc", accentColor: "#ff9900", tier: "Co-brand", note: "Amazon near-black, orange smile arc" }),
  "icici-bank-coral": d("#e4572e", "#8f2b12", { pattern: "waves", accentColor: "#ffd9c7", tier: "Entry", note: "coral orange-red gradient" }),
  "icici-bank-sapphiro": d("#1e3a5f", "#0a1626", { texture: "metallic", chipStyle: "silver", accentColor: "#9fc5e8", tier: "Premium", note: "sapphire navy metallic, silver chip" }),
  "icici-bank-rubyx": d("#7a1226", "#3d0713", { texture: "metallic", pattern: "rings", accentColor: "#f2a7bb", tier: "Mid", note: "ruby maroon metallic" }),
  // Axis Bank
  "axis-bank-flipkart-axis": d("#2874f0", "#0b3d91", { pattern: "diagonal", accentColor: "#ffe500", tier: "Co-brand", note: "Flipkart blue, yellow accent" }),
  "axis-bank-ace": d("#101828", "#000000", { texture: "metallic", pattern: "arc", tier: "Mid", note: "near-black with gold arc" }),
  "axis-bank-magnus": d("#4a0e18", "#1c040a", { texture: "metallic", pattern: "grid", tier: "Premium", note: "burgundy metal, gold detailing" }),
  "axis-bank-airtel-axis": d("#e40000", "#5c0000", { pattern: "arc", accentColor: "#ffffff", tier: "Co-brand", note: "Airtel red co-brand" }),
  "axis-bank-my-zone": d("#2B2B2B", "#db2777", { pattern: "waves", accentColor: "#fbcfe8", tier: "Entry", note: "violet-to-pink youth gradient" }),
  // Kotak
  "kotak-mahindra-bank-league-platinum": d("#c7ccd4", "#7d8590", { texture: "metallic", textColor: "#1c2330", chipStyle: "silver", accentColor: "#c8102e", tier: "Entry", note: "platinum silver metallic, Kotak red accent" }),
  "kotak-mahindra-bank-myntra-kotak": d("#ff3f6c", "#a4133c", { pattern: "dots", accentColor: "#ffffff", tier: "Co-brand", note: "Myntra pink co-brand" }),
  // Yes Bank / IDFC FIRST (vertical card family)
  "yes-bank-first-preferred": d("#0a2a5e", "#04142e", { texture: "metallic", pattern: "diagonal", accentColor: "#7dd3fc", tier: "Mid", note: "deep Yes blue metallic" }),
  "idfc-first-bank-wealth": d("#111111", "#000000", { texture: "metallic", layout: "vertical", tier: "Premium", note: "vertical black metal, gold foil" }),
  "idfc-first-bank-select": d("#3a3f47", "#14171c", { texture: "metallic", layout: "vertical", chipStyle: "silver", accentColor: "#d7dde6", tier: "Mid", note: "vertical graphite metal" }),
  "idfc-first-bank-millennia": d("#9d1d27", "#4d0d13", { layout: "vertical", pattern: "arc", accentColor: "#f5c518", tier: "Entry", note: "vertical IDFC maroon-red" }),
  // AU / RBL / IndusInd
  "au-small-finance-bank-lit": d("#1b1035", "#3b1470", { pattern: "dots", accentColor: "#c084fc", tier: "Entry", note: "dark violet with lit-dot pattern" }),
  "au-small-finance-bank-altura": d("#5b2c83", "#2a1245", { pattern: "waves", accentColor: "#f26522", tier: "Entry", note: "AU purple, orange accent" }),
  "rbl-bank-shoprite": d("#00539f", "#00294f", { pattern: "diagonal", accentColor: "#7dd3fc", tier: "Entry", note: "RBL blue shopping card" }),
  "indusind-bank-legend": d("#161616", "#000000", { texture: "metallic", pattern: "arc", tier: "Premium", note: "black legend metal, gold arc" }),
  "indusind-bank-tiger": d("#1a120b", "#000000", { texture: "pattern", pattern: "tiger", accentColor: "#f58220", tier: "Premium", note: "black with orange tiger stripes" }),
  // American Express
  "american-express-membership-rewards": d("#0e6b4f", "#06382a", { pattern: "grid", chipStyle: "pale", accentColor: "#bfe3d2", tier: "Mid", note: "classic Amex green" }),
  "american-express-smartearn": d("#2e77bc", "#123c63", { pattern: "waves", accentColor: "#bfe0f5", tier: "Entry", note: "Amex blue" }),
  "american-express-platinum-travel": d("#d9dde3", "#9aa3ad", { texture: "metallic", textColor: "#23272e", chipStyle: "silver", accentColor: "#5b6470", tier: "Premium", note: "platinum silver metal" }),
  // Standard Chartered / HSBC / Federal / BOBCARD
  "standard-chartered-ultimate": d("#0b0f14", "#000000", { texture: "metallic", pattern: "diagonal", accentColor: "#38d200", tier: "Premium", note: "black metal, StanChart green edge" }),
  "hsbc-cashback": d("#ffffff", "#e8e8e8", { texture: "matte", textColor: "#1a1a1a", chipStyle: "pale", accentColor: "#db0011", pattern: "diagonal", tier: "Mid", note: "white card, HSBC red diagonal" }),
  "federal-bank-scapia": d("#0c1a1a", "#000000", { texture: "metallic", pattern: "rings", accentColor: "#2dd4bf", tier: "Co-brand", note: "black travel card, teal rings" }),
  "bank-of-baroda-bobcard-one": d("#f26522", "#7a2c08", { pattern: "arc", accentColor: "#ffd9c7", tier: "Mid", note: "Bank of Baroda orange" }),
  // Extra pick-list cards (19 Dec 2026) — hand-matched colourways
  "hdfc-bank-diners-club-privilege": d("#123a6d", "#071a33", { texture: "metallic", chipStyle: "silver", accentColor: "#c0c0c0", tier: "Premium", note: "Diners deep blue, silver detailing" }),
  "hdfc-bank-freedom": d("#1d6fb8", "#0b3d91", { pattern: "waves", accentColor: "#7dd3fc", tier: "Entry", note: "HDFC blue freedom design" }),
  "hdfc-bank-pixel-play": d("#2B2B2B", "#db2777", { pattern: "dots", accentColor: "#fbcfe8", tier: "Mid", note: "Pixel playful violet-pink gradient" }),
  "hdfc-bank-pixel-go": d("#2563eb", "#06b6d4", { pattern: "dots", accentColor: "#a5f3fc", tier: "Entry", note: "Pixel Go blue-cyan gradient" }),
  "hdfc-bank-indianoil-hdfc": d("#f58220", "#8a3c05", { pattern: "arc", accentColor: "#ffffff", tier: "Co-brand", note: "IndianOil orange co-brand" }),
  "hdfc-bank-marriott-bonvoy-hdfc": d("#1c1c22", "#000000", { texture: "metallic", accentColor: "#c9a24b", tier: "Premium", note: "Marriott dark premium, gold accent" }),
  "hdfc-bank-tata-neu-plus": d("#4c1d95", "#1e0a45", { pattern: "rings", accentColor: "#c4b5fd", tier: "Co-brand", note: "Tata Neu purple (Plus tier)" }),
  "hdfc-bank-shoppers-stop-hdfc": d("#111111", "#3a3a3a", { pattern: "diagonal", accentColor: "#e8e8e8", tier: "Co-brand", note: "Shoppers Stop black retail card" }),
  "hdfc-bank-paytm-hdfc-bank": d("#002e6e", "#00b9f1", { pattern: "waves", accentColor: "#ffffff", tier: "Co-brand", note: "Paytm navy into sky blue" }),
  "hdfc-bank-regalia": d("#5b4a8a", "#241a45", { texture: "metallic", pattern: "arc", accentColor: "#d4af37", tier: "Premium", note: "Regalia violet premium" }),
  "sbi-card-prime": d("#1b2a4a", "#050b18", { texture: "metallic", pattern: "diagonal", accentColor: "#d4af37", tier: "Premium", note: "SBI Prime deep navy premium" }),
  "sbi-card-pulse": d("#0f766e", "#04241f", { pattern: "waves", accentColor: "#5eead4", tier: "Premium", note: "SBI Pulse teal health card" }),
  "sbi-card-aurum": d("#141414", "#000000", { texture: "metallic", pattern: "arc", accentColor: "#d4af37", tier: "Super Premium", note: "Aurum black metal, gold foil" }),
  "sbi-card-irctc-sbi-card-premier": d("#1b4f9c", "#c8102e", { pattern: "diagonal", accentColor: "#ffffff", tier: "Co-brand", note: "IRCTC blue into railway red" }),
  "sbi-card-myntra-sbi-card": d("#ff3f6c", "#a4133c", { pattern: "dots", accentColor: "#ffffff", tier: "Co-brand", note: "Myntra pink co-brand" }),
  "sbi-card-titan-sbi-card": d("#2b2118", "#0d0906", { texture: "metallic", accentColor: "#d4af37", tier: "Co-brand", note: "Titan dark bronze watch-brand card" }),
  "sbi-card-apollo-sbi-card": d("#0072bc", "#003a63", { pattern: "waves", accentColor: "#bfe0f5", tier: "Co-brand", note: "Apollo healthcare blue" }),
  "sbi-card-yatra-sbi-card": d("#e4002b", "#6d0015", { pattern: "arc", accentColor: "#ffffff", tier: "Co-brand", note: "Yatra travel red" }),
  "sbi-card-reliance-sbi-card": d("#00549f", "#00294f", { pattern: "diagonal", accentColor: "#7dd3fc", tier: "Co-brand", note: "Reliance blue retail card" }),
  "sbi-card-paytm-sbi-card": d("#002e6e", "#00b9f1", { pattern: "waves", accentColor: "#ffffff", tier: "Co-brand", note: "Paytm navy into sky blue" }),
  "sbi-card-lifestyle-home-centre-sbi-card": d("#8a5a2b", "#3d270e", { pattern: "diagonal", accentColor: "#f5e7c1", tier: "Co-brand", note: "warm home-retail bronze" }),
  "icici-bank-platinum-chip": d("#c7ccd4", "#7d8590", { texture: "metallic", textColor: "#1c2330", chipStyle: "silver", accentColor: "#f58220", tier: "Entry", note: "platinum silver metallic" }),
  "icici-bank-emeralde-private-metal": d("#0b3d2e", "#02120c", { texture: "metallic", pattern: "arc", accentColor: "#d4af37", tier: "Super Premium", note: "Emeralde deep green metal, gold edge" }),
  "icici-bank-makemytrip-icici": d("#e63b2e", "#7a1408", { pattern: "arc", accentColor: "#ffd9c7", tier: "Co-brand", note: "MakeMyTrip red travel card" }),
  "icici-bank-hpcl-super-saver": d("#00549f", "#e31837", { pattern: "diagonal", accentColor: "#ffffff", tier: "Co-brand", note: "HPCL blue-red fuel card" }),
  "icici-bank-manchester-united-platinum": d("#c8102e", "#4a0505", { pattern: "stripes", accentColor: "#f5c518", tier: "Co-brand", note: "Manchester United red" }),
  "icici-bank-adani-one-icici": d("#0a2a5e", "#020d24", { texture: "metallic", accentColor: "#d4af37", tier: "Co-brand", note: "Adani One deep navy, gold accent" }),
  "icici-bank-times-black-icici": d("#0a0a0a", "#000000", { texture: "metallic", pattern: "grid", accentColor: "#e9d8a6", tier: "Super Premium", note: "Times Black matte black metal" }),
  "icici-bank-instant-platinum": d("#d9dde3", "#9aa3ad", { texture: "metallic", textColor: "#23272e", chipStyle: "silver", accentColor: "#f58220", tier: "Entry", note: "instant platinum silver" }),
  "icici-bank-emirates-skywards": d("#8a1220", "#2e0409", { texture: "metallic", accentColor: "#d4af37", tier: "Co-brand", note: "Emirates deep red, gold accent" }),
  "axis-bank-atlas": d("#1a1a2e", "#05050f", { texture: "metallic", pattern: "rings", accentColor: "#d4af37", tier: "Premium", note: "Atlas dark travel metal" }),
  "axis-bank-reserve": d("#101010", "#000000", { texture: "metallic", pattern: "arc", accentColor: "#d4af37", tier: "Super Premium", note: "Reserve black metal, gold foil" }),
  "axis-bank-privilege": d("#3d0a24", "#14030c", { texture: "metallic", accentColor: "#e8b4c8", tier: "Premium", note: "Axis Privilege deep burgundy-plum" }),
  "axis-bank-select": d("#2a2a2e", "#0a0a0c", { texture: "metallic", chipStyle: "silver", accentColor: "#d7dde6", tier: "Premium", note: "Axis Select charcoal metal" }),
  "axis-bank-neo": d("#97144d", "#db2777", { pattern: "waves", accentColor: "#fbcfe8", tier: "Entry", note: "Axis Neo magenta gradient" }),
  "axis-bank-samsung-axis-signature": d("#1428a0", "#050f45", { pattern: "diagonal", accentColor: "#93c5fd", tier: "Co-brand", note: "Samsung blue co-brand" }),
  "axis-bank-samsung-axis-infinite": d("#0a1440", "#000000", { texture: "metallic", accentColor: "#93c5fd", tier: "Premium", note: "Samsung Infinite deep navy metal" }),
  "axis-bank-horizon": d("#0e3a5c", "#04182b", { pattern: "arc", accentColor: "#7dd3fc", tier: "Premium", note: "Horizon sky-navy travel card" }),
  "axis-bank-indianoil-axis": d("#f58220", "#7a3403", { pattern: "arc", accentColor: "#ffffff", tier: "Co-brand", note: "IndianOil orange co-brand" }),
  "axis-bank-rewards": d("#97144d", "#4a0a28", { pattern: "diagonal", accentColor: "#e8b4c8", tier: "Mid", note: "Axis burgundy rewards card" }),
  "kotak-mahindra-bank-white-reserve": d("#f4f1ea", "#cfc8b8", { texture: "metallic", textColor: "#1c1a14", chipStyle: "pale", accentColor: "#b8912f", tier: "Super Premium", note: "White Reserve ivory-white metal, gold edge" }),
  "kotak-mahindra-bank-royale-signature": d("#2b0a12", "#000000", { texture: "metallic", accentColor: "#d4af37", tier: "Premium", note: "Royale dark maroon-black, gold foil" }),
  "kotak-mahindra-bank-mojo-platinum": d("#7a0a1e", "#2e030c", { texture: "metallic", chipStyle: "silver", accentColor: "#f2a7bb", tier: "Mid", note: "Kotak Mojo deep red platinum" }),
  "kotak-mahindra-bank-811-dreamdifferent": d("#c8102e", "#5c0a18", { pattern: "dots", accentColor: "#ffffff", tier: "Entry", note: "Kotak 811 red digital card" }),
  "kotak-mahindra-bank-indigo-kotak-6e-rewards": d("#1a2a7a", "#050d33", { pattern: "arc", accentColor: "#7dd3fc", tier: "Co-brand", note: "IndiGo indigo-blue co-brand" }),
  "kotak-mahindra-bank-pvr-kotak-platinum": d("#1a1a1a", "#4a0a18", { pattern: "diagonal", accentColor: "#f5c518", tier: "Co-brand", note: "PVR cinema black-red" }),
  "kotak-mahindra-bank-zen-signature": d("#243028", "#0a0f0c", { texture: "metallic", pattern: "rings", accentColor: "#d4af37", tier: "Premium", note: "Zen calm dark green-grey metal" }),
  "yes-bank-marquee": d("#0d0d10", "#000000", { texture: "metallic", pattern: "arc", accentColor: "#d4af37", tier: "Super Premium", note: "Marquee black metal, gold foil" }),
  "yes-bank-first-exclusive": d("#061c3d", "#010814", { texture: "metallic", accentColor: "#7dd3fc", tier: "Premium", note: "Yes First deep navy exclusive" }),
  "yes-bank-paisa-save": d("#005eb8", "#e31837", { pattern: "diagonal", accentColor: "#ffffff", tier: "Entry", note: "Yes Paisa Save blue-red" }),
  "yes-bank-elite": d("#1c1c22", "#000000", { texture: "metallic", chipStyle: "silver", accentColor: "#d7dde6", tier: "Premium", note: "Yes Elite dark metal" }),
  "yes-bank-select": d("#0a3a6e", "#02182e", { pattern: "waves", accentColor: "#7dd3fc", tier: "Mid", note: "Yes Select blue" }),
  "idfc-first-bank-wow": d("#1a1a1a", "#000000", { layout: "vertical", texture: "metallic", accentColor: "#f5c518", tier: "Mid", note: "WOW black secured card, gold accent" }),
  "idfc-first-bank-classic": d("#9d1d27", "#4d0d13", { layout: "vertical", pattern: "arc", accentColor: "#f5c518", tier: "Entry", note: "vertical IDFC maroon-red classic" }),
  "idfc-first-bank-power": d("#8a5a00", "#3d2700", { layout: "vertical", pattern: "diagonal", accentColor: "#f5e7c1", tier: "Mid", note: "Power fuel bronze-gold, vertical" }),
  "idfc-first-bank-mayura-metal": d("#0b3d4a", "#02141a", { layout: "vertical", texture: "metallic", pattern: "rings", accentColor: "#d4af37", tier: "Super Premium", note: "Mayura peacock-teal metal, vertical" }),
  "idfc-first-bank-ashva-metal": d("#2b2118", "#000000", { layout: "vertical", texture: "metallic", pattern: "arc", accentColor: "#d4af37", tier: "Super Premium", note: "Ashva dark bronze metal, vertical" }),
  "au-small-finance-bank-zenith": d("#141414", "#000000", { texture: "metallic", pattern: "arc", accentColor: "#d4af37", tier: "Premium", note: "Zenith black metal, gold foil" }),
  "au-small-finance-bank-zenith-plus": d("#1c1030", "#000000", { texture: "metallic", pattern: "rings", accentColor: "#d4af37", tier: "Super Premium", note: "Zenith+ black-violet metal" }),
  "au-small-finance-bank-vetta": d("#2a1245", "#0d0518", { texture: "metallic", accentColor: "#f26522", tier: "Premium", note: "Vetta deep AU purple metal" }),
  "au-small-finance-bank-altura-plus": d("#7a3aa0", "#371a52", { pattern: "waves", accentColor: "#f26522", tier: "Mid", note: "Altura Plus AU purple" }),
  "au-small-finance-bank-ixigo-au": d("#e63b2e", "#7a1408", { pattern: "arc", accentColor: "#ffd9c7", tier: "Co-brand", note: "ixigo travel red-orange" }),
  "rbl-bank-platinum-maxima": d("#c7ccd4", "#7d8590", { texture: "metallic", textColor: "#1c2330", chipStyle: "silver", accentColor: "#00539f", tier: "Mid", note: "platinum silver metallic" }),
  "rbl-bank-insignia-preferred-banking": d("#0d0d10", "#000000", { texture: "metallic", pattern: "arc", accentColor: "#d4af37", tier: "Super Premium", note: "Insignia black metal, gold foil" }),
  "rbl-bank-world-safari": d("#123524", "#04120b", { texture: "metallic", pattern: "rings", accentColor: "#d4af37", tier: "Premium", note: "World Safari deep green travel metal" }),
  "rbl-bank-play": d("#6d28d9", "#db2777", { pattern: "dots", accentColor: "#fbcfe8", tier: "Entry", note: "Play violet-pink entertainment gradient" }),
  "rbl-bank-indianoil-xtra": d("#f58220", "#7a3403", { pattern: "arc", accentColor: "#ffffff", tier: "Co-brand", note: "IndianOil orange fuel card" }),
  "rbl-bank-bajaj-finserv-supercard": d("#00549f", "#00294f", { pattern: "diagonal", accentColor: "#7dd3fc", tier: "Co-brand", note: "Bajaj Finserv blue SuperCard" }),
  "rbl-bank-icon": d("#1c1c22", "#000000", { texture: "metallic", chipStyle: "silver", accentColor: "#d7dde6", tier: "Premium", note: "RBL Icon dark metal" }),
  "indusind-bank-platinum-aura-edge": d("#d9dde3", "#9aa3ad", { texture: "metallic", textColor: "#23272e", chipStyle: "silver", accentColor: "#6e2b25", tier: "Mid", note: "platinum aura silver" }),
  "indusind-bank-pioneer-heritage": d("#241a10", "#000000", { texture: "metallic", pattern: "arc", accentColor: "#d4af37", tier: "Super Premium", note: "Pioneer Heritage dark bronze metal" }),
  "indusind-bank-eazydiner-indusind": d("#c8102e", "#5c0a18", { pattern: "dots", accentColor: "#ffd9c7", tier: "Co-brand", note: "EazyDiner dining red" }),
  "indusind-bank-iconia": d("#1c1c22", "#000000", { texture: "metallic", accentColor: "#d4af37", tier: "Premium", note: "Iconia black Amex-network metal" }),
  "indusind-bank-celesta": d("#2a2a3a", "#0a0a14", { texture: "metallic", chipStyle: "silver", accentColor: "#d7dde6", tier: "Premium", note: "Celesta dark slate Amex-network card" }),
  "indusind-bank-nexxt": d("#3a3f47", "#101216", { texture: "metallic", pattern: "grid", chipStyle: "silver", accentColor: "#7dd3fc", tier: "Mid", note: "Nexxt graphite interactive card" }),
  "american-express-platinum-charge": d("#d9dde3", "#8a929c", { texture: "metallic", textColor: "#23272e", chipStyle: "silver", accentColor: "#5b6470", tier: "Super Premium", note: "Amex Platinum Charge silver metal" }),
  "american-express-gold-charge": d("#c9a24b", "#7a5c14", { texture: "metallic", textColor: "#2b1f05", accentColor: "#5c430a", tier: "Premium", note: "Amex Gold Charge gold metal" }),
  "american-express-platinum-reserve": d("#e3e6ea", "#a8b0b8", { texture: "metallic", textColor: "#23272e", chipStyle: "silver", accentColor: "#5b6470", tier: "Premium", note: "Platinum Reserve pale silver" }),
  "standard-chartered-smart": d("#0072aa", "#003a5c", { pattern: "waves", accentColor: "#38d200", tier: "Entry", note: "StanChart blue smart card" }),
  "standard-chartered-super-value-titanium": d("#5b6470", "#23272e", { texture: "metallic", chipStyle: "silver", accentColor: "#38d200", tier: "Mid", note: "titanium grey metallic" }),
  "standard-chartered-digismart": d("#0a2a4a", "#38d200", { pattern: "dots", accentColor: "#ffffff", tier: "Entry", note: "DigiSmart navy into StanChart green" }),
  "standard-chartered-platinum-rewards": d("#c7ccd4", "#7d8590", { texture: "metallic", textColor: "#1c2330", chipStyle: "silver", accentColor: "#0072aa", tier: "Mid", note: "platinum silver metallic" }),
  "standard-chartered-easemytrip": d("#00a8e8", "#00549f", { pattern: "arc", accentColor: "#ffffff", tier: "Co-brand", note: "EaseMyTrip sky-blue travel card" }),
  "standard-chartered-visa-infinite": d("#101828", "#000000", { texture: "metallic", pattern: "diagonal", accentColor: "#d4af37", tier: "Premium", note: "Visa Infinite near-black metal" }),
  "hsbc-premier": d("#2b0a12", "#000000", { texture: "metallic", accentColor: "#e8b4c8", tier: "Premium", note: "HSBC Premier dark maroon-black" }),
  "hsbc-visa-platinum": d("#e8e8e8", "#b8bcc2", { texture: "metallic", textColor: "#1a1a1a", chipStyle: "silver", accentColor: "#db0011", pattern: "diagonal", tier: "Mid", note: "HSBC white-platinum, red accent" }),
  "hsbc-live-plus": d("#ffffff", "#e8e8e8", { texture: "matte", textColor: "#1a1a1a", chipStyle: "pale", accentColor: "#db0011", pattern: "diagonal", tier: "Mid", note: "HSBC Live+ white, red diagonal" }),
  "hsbc-travelone": d("#1a1a2e", "#db0011", { pattern: "arc", accentColor: "#ffffff", tier: "Premium", note: "TravelOne dark navy into HSBC red" }),
  "hsbc-smart-value": d("#db0011", "#5c000b", { pattern: "diagonal", accentColor: "#ffffff", tier: "Entry", note: "HSBC red value card" }),
  "federal-bank-celesta": d("#0a2a5e", "#020d24", { texture: "metallic", pattern: "rings", accentColor: "#f5c518", tier: "Premium", note: "Federal Celesta deep navy premium" }),
  "federal-bank-imperio": d("#004b8d", "#001f3d", { pattern: "waves", accentColor: "#f5c518", tier: "Mid", note: "Federal Imperio blue" }),
  "federal-bank-onecard": d("#2b2b30", "#000000", { texture: "metallic", pattern: "diagonal", chipStyle: "silver", accentColor: "#d7dde6", tier: "Co-brand", note: "OneCard dark metal gradient" }),
  "bank-of-baroda-bobcard-eterna": d("#1c1c22", "#000000", { texture: "metallic", pattern: "arc", accentColor: "#f26522", tier: "Premium", note: "Eterna black premium, orange edge" }),
  "bank-of-baroda-bobcard-premier": d("#3d270e", "#120a02", { texture: "metallic", accentColor: "#d4af37", tier: "Premium", note: "BOBCARD Premier dark bronze" }),
  "bank-of-baroda-bobcard-easy": d("#f26522", "#9c3a0e", { pattern: "waves", accentColor: "#ffd9c7", tier: "Entry", note: "BOBCARD Easy Baroda orange" }),
  "bank-of-baroda-bobcard-select": d("#9c3a0e", "#3d1502", { pattern: "diagonal", accentColor: "#f5c518", tier: "Mid", note: "BOBCARD Select deep orange-brown" }),
  "punjab-national-bank-platinum": d("#c7ccd4", "#7d8590", { texture: "metallic", textColor: "#1c2330", chipStyle: "silver", accentColor: "#f5c518", tier: "Mid", note: "PNB platinum silver" }),
  "punjab-national-bank-select": d("#4a0f18", "#14030c", { texture: "metallic", accentColor: "#f5c518", tier: "Premium", note: "PNB Select deep maroon premium" }),
  "punjab-national-bank-rupay-platinum": d("#d9dde3", "#9aa3ad", { texture: "metallic", textColor: "#23272e", chipStyle: "silver", accentColor: "#f58220", tier: "Mid", note: "RuPay platinum silver" }),
  "csb-bank-jupiter-edge-csb-bank-rupay": d("#1a1033", "#6d28d9", { pattern: "rings", accentColor: "#c4b5fd", tier: "Co-brand", note: "Jupiter deep violet edge card" }),
  "slice-slice-super-card": d("#111111", "#3a3a3a", { texture: "metallic", pattern: "diagonal", chipStyle: "silver", accentColor: "#ffffff", tier: "Co-brand", note: "Slice black super card" }),
  "uni-uni-pay-1-3rd-card": d("#0f766e", "#04241f", { pattern: "waves", accentColor: "#5eead4", tier: "Co-brand", note: "Uni teal pay-later card" }),
  "kiwi-kiwi-rupay": d("#16a34a", "#052e16", { pattern: "dots", accentColor: "#bbf7d0", tier: "Co-brand", note: "Kiwi green RuPay card" }),
};

export function normalizeTier(tier: string): DesignTier {
  const t = tier.toLowerCase();
  if (t.includes("super")) return "Super Premium";
  if (t.includes("premium")) return "Premium";
  if (t.includes("co-brand") || t.includes("cobrand")) return "Co-brand";
  if (t.includes("mid")) return "Mid";
  return "Entry";
}

function shade(hex: string, factor: number): string {
  const n = hex.replace("#", "");
  const v = [0, 2, 4].map((i) => {
    const c = parseInt(n.slice(i, i + 2), 16);
    return Math.max(0, Math.min(255, Math.round(factor < 1 ? c * factor : c + (255 - c) * (factor - 1))));
  });
  return `#${v.map((c) => c.toString(16).padStart(2, "0")).join("")}`;
}

/** Auto-generated design from bank brand colour + tier (fallback path). */
export function fallbackDesign(bank: string, tierRaw: string, type: "Credit" | "Debit" = "Credit"): CardDesignConfig {
  const brand = BANK_BRAND_COLORS[bank] ?? { primary: "#334155", secondary: "#0f172a", accent: GOLD };
  const tier = normalizeTier(tierRaw);
  const base: CardDesignConfig = {
    primaryColor: brand.primary, secondaryColor: brand.secondary,
    gradientDirection: 135, texture: "gradient", pattern: "waves",
    textColor: IVORY, chipStyle: "gold", layout: "horizontal",
    accentColor: brand.accent, networkPosition: "bottom-right",
    tier, source: "fallback",
    note: `generated from ${bank} brand colour · ${tier} tier`,
  };
  switch (tier) {
    case "Super Premium":
      return { ...base, primaryColor: "#161616", secondaryColor: "#000000", texture: "metallic", pattern: "arc", accentColor: GOLD, note: `generated super-premium black metal (${bank})` };
    case "Premium":
      return { ...base, primaryColor: shade(brand.primary, 0.45), secondaryColor: "#0a0a0a", texture: "metallic", pattern: "diagonal", accentColor: GOLD, note: `generated premium dark metallic (${bank})` };
    case "Co-brand":
      return { ...base, primaryColor: shade(brand.primary, 1.15), texture: "pattern", pattern: "dots", note: `generated co-brand vivid (${bank})` };
    case "Mid":
      return { ...base, primaryColor: shade(brand.primary, 0.8), note: `generated mid-tier (${bank})` };
    default:
      return { ...base, primaryColor: shade(brand.primary, 1.1), secondaryColor: shade(brand.secondary, 1.2), pattern: type === "Debit" ? "diagonal" : "waves" };
  }
}

/** Design for a catalog card: hand-matched if available, else fallback. */
export function designForCatalogCard(card: CatalogCard): CardDesignConfig {
  return HAND_DESIGNS[card.id] ?? fallbackDesign(card.bank, card.tier, card.type);
}

export interface UserCardDesignInput {
  bank?: string; name?: string; network?: string; type?: string;
  catalogId?: string; tier?: string;
  design?: Partial<CardDesignConfig> | null;
  gradient?: [string, string] | null;
}

/**
 * Design for a user's saved card. Priority: user's custom design →
 * catalog hand design (by catalogId, then bank+name match) → fallback
 * from bank brand colour + tier. Stored legacy gradient is honoured as
 * the custom colours when no design config exists.
 */
export function designForUserCard(data: UserCardDesignInput): CardDesignConfig {
  if (data.design && data.design.primaryColor) {
    return { ...fallbackDesign(data.bank ?? "", data.tier ?? "Mid"), ...data.design, source: "custom" };
  }
  const byId = data.catalogId ? CARD_CATALOG.find((c) => c.id === data.catalogId) : undefined;
  const byName = !byId && data.bank && data.name
    ? CARD_CATALOG.find((c) => c.bank.toLowerCase() === data.bank!.toLowerCase()
        && c.name.toLowerCase() === data.name!.toLowerCase())
    : undefined;
  const catalogCard = byId ?? byName;
  if (catalogCard) return designForCatalogCard(catalogCard);
  const fb = fallbackDesign(data.bank ?? "", data.tier ?? "Mid", data.type === "Debit" ? "Debit" : "Credit");
  if (Array.isArray(data.gradient) && data.gradient[0] && data.gradient[1]) {
    return { ...fb, primaryColor: data.gradient[0], secondaryColor: data.gradient[1], source: "custom", note: "your chosen colours" };
  }
  return fb;
}

/** Build a custom design from user picks (add/edit custom card flow). */
export function customDesign(pick: {
  primaryColor: string; secondaryColor: string;
  gradientDirection?: number; texture?: CardTexture; layout?: CardLayout;
}): CardDesignConfig {
  return {
    primaryColor: pick.primaryColor, secondaryColor: pick.secondaryColor,
    gradientDirection: pick.gradientDirection ?? 135,
    texture: pick.texture ?? "gradient", pattern: "waves",
    textColor: IVORY, chipStyle: "gold", layout: pick.layout ?? "horizontal",
    accentColor: GOLD, networkPosition: "bottom-right",
    tier: "Mid", source: "custom", note: "your custom design",
  };
}

export type NetworkKind = "visa" | "mastercard" | "rupay" | "amex" | "diners" | "other";
export function networkKind(network: string): NetworkKind {
  const n = network.toLowerCase();
  if (n.includes("visa")) return "visa";
  if (n.includes("master")) return "mastercard";
  if (n.includes("rupay")) return "rupay";
  if (n.includes("amex") || n.includes("american express")) return "amex";
  if (n.includes("diners")) return "diners";
  return "other";
}

/** Masked digits line. Only last-4 ever exists in the app. */
export function maskedDigits(last4: string, hideDetails = false): string {
  const tail = /^\d{4}$/.test(last4 ?? "") ? last4 : "••••";
  return hideDetails ? "•••• •••• •••• ••••" : `•••• •••• •••• ${tail}`;
}

export function cardAriaLabel(bank: string, name: string, type: string, last4: string): string {
  return `${bank} ${name} ${type.toLowerCase()} card ending ${/^\d{4}$/.test(last4 ?? "") ? last4 : "unknown"}`;
}

/** Coverage stats for reporting/tests. */
export function designCoverage(): { total: number; hand: number; fallback: number; namedCredit: number; handNamedCredit: number } {
  let hand = 0;
  for (const c of CARD_CATALOG) if (HAND_DESIGNS[c.id]) hand++;
  const named = CARD_CATALOG.filter((c) => c.type === "Credit" && !c.placeholder);
  return {
    total: CARD_CATALOG.length, hand, fallback: CARD_CATALOG.length - hand,
    namedCredit: named.length,
    handNamedCredit: named.filter((c) => HAND_DESIGNS[c.id]).length,
  };
}
