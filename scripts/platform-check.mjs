// Deterministic platform checks (Finder gaps, SSRF/source-tier, Hindi
// parity, notification decisions, SEO generation). Complements
// scripts/check.mjs + scripts/qa-check.mjs; run: node scripts/platform-check.mjs
import { readFileSync, writeFileSync, mkdtempSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import ts from "typescript";

const root = new URL("..", import.meta.url).pathname;
const tmp = mkdtempSync(join(tmpdir(), "mco-platform-"));
function transpile(rel, out, rewrite) {
  let src = readFileSync(join(root, rel), "utf8");
  if (rewrite) src = rewrite(src);
  writeFileSync(join(tmp, out), ts.transpileModule(src, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  }).outputText);
}
transpile("src/data/catalogue.ts", "catalogue.mjs");
transpile("src/lib/logic.ts", "logic.mjs", (s) => s.replace("../data/catalogue", "./catalogue.mjs"));
transpile("src/lib/finder.ts", "finder.mjs", (s) => s
  .replace("../data/catalogue", "./catalogue.mjs").replace("./logic", "./logic.mjs"));
transpile("src/lib/offerImport.ts", "offerImport.mjs");
transpile("src/lib/notifications.ts", "notifications.mjs");
transpile("src/lib/hindiStrings.ts", "hindiStrings.mjs");
const finder = await import(pathToFileURL(join(tmp, "finder.mjs")).href);
const logic = await import(pathToFileURL(join(tmp, "logic.mjs")).href);
const oi = await import(pathToFileURL(join(tmp, "offerImport.mjs")).href);
const notif = await import(pathToFileURL(join(tmp, "notifications.mjs")).href);
const hindi = await import(pathToFileURL(join(tmp, "hindiStrings.mjs")).href);
const seo = await import(pathToFileURL(join(root, "scripts/generate-seo-pages.mjs")).href);

let pass = 0, fail = 0;
const check = (name, ok) => { console.log(`${ok ? "ok" : "FAIL"}: ${name}`); ok ? pass++ : fail++; };
const TODAY = "2026-12-19";
const card = (id, data = {}) => ({ id, kind: "card", deletedAt: null,
  data: { bank: "HDFC Bank", name: "Regalia", type: "Credit", network: "Visa", last4: "1234", ...data } });
const offer = (over = {}) => ({ id: "o1", merchant: "Amazon", category: "Shopping",
  title: "10% off", terms: "10% instant discount, terms apply here.", issuer: "HDFC Bank",
  matchBanks: ["hdfc"], matchNetworks: [], eligibleCards: "HDFC Bank Credit Cards",
  discountType: "percent", discountValue: 10, upTo: false, minSpend: 1000, maxBenefit: 500,
  code: "", validFrom: "2026-12-01", validTill: "2026-12-31", emiOnly: false, scope: "bank",
  sourceType: "bank", timing: "", verified: true, channel: "online",
  sourceUrl: "https://www.hdfcbank.com/offers", lastVerified: TODAY, ...over });

/* Finder gaps fixed 2026-12-19 */
{
  const gift = { id: "g1", kind: "wallet", deletedAt: null,
    data: { kind2: "gift", brand: "Amazon", balance: 2000, minSpend: 5000, status: "active" } };
  const below = finder.rankPaymentOptions({ amount: 3000, merchant: "Amazon" }, [], [], [gift], { today: TODAY });
  check("finder: gift card below min-spend is near-miss, not eligible",
    below[0].eligible === false && below[0].nearMiss?.shortfall === 2000 && below[0].netSavings === 0);
  const above = finder.rankPaymentOptions({ amount: 6000, merchant: "Amazon" }, [], [], [gift], { today: TODAY });
  check("finder: gift card at/above min-spend usable, face value not a saving",
    above[0].eligible === true && above[0].giftCardValue === 2000 && above[0].netSavings === 0);
}
{
  const dup = card("c1", { baseRewardPercent: 2 });
  const out = finder.rankPaymentOptions({ amount: 1000 }, [dup, dup], [], [], { today: TODAY });
  check("finder: duplicate card records produce one option", out.length === 1);
  const expired = finder.rankPaymentOptions({ amount: 1000 },
    [card("c2", { expiry: "11/26", baseRewardPercent: 5 })], [], [], { today: TODAY });
  check("finder: expired card never recommended (reward included)",
    expired[0].eligible === false && expired[0].rewardValue === 0);
  const thisMonth = finder.rankPaymentOptions({ amount: 1000 },
    [card("c3", { expiry: "12/26", baseRewardPercent: 5 })], [], [], { today: TODAY });
  check("finder: card expiring this month still usable", thisMonth[0].eligible === true);
}
{
  const bad = { id: "w1", kind: "wallet", deletedAt: null,
    data: { kind2: "coupon", brand: "Amazon", balance: 500, expiry: "31-12-2026", status: "active" } };
  const out = finder.rankPaymentOptions({ amount: 1000, merchant: "Amazon" }, [], [], [bad], { today: TODAY });
  check("finder: malformed expiry is not counted as usable", out[0].eligible === false);
  const redeemed = { ...bad, id: "w2", data: { ...bad.data, expiry: "2027-01-31", status: "redeemed" } };
  const out2 = finder.rankPaymentOptions({ amount: 1000, merchant: "Amazon" }, [], [], [redeemed], { today: TODAY });
  check("finder: redeemed coupon excluded", out2[0].eligible === false);
}
{
  // Percent coupon stacked on a card: applies after instant discount.
  const coupon = { id: "cp1", kind: "wallet", deletedAt: null,
    data: { kind2: "coupon", brand: "Amazon", discountType: "percent", discountValue: 10,
      minSpend: 500, maxBenefit: 10000, status: "active" } };
  const out = finder.rankPaymentOptions({ amount: 10000, merchant: "Amazon", channel: "online" },
    [card("c1")], [offer({ maxBenefit: 5000 })], [coupon], { today: TODAY, stackCoupon: true });
  const opt = out.find((o) => o.kind === "card");
  check("finder: stacked percent coupon computed on post-instant base (10% of 9000=900)",
    opt.instantDiscount === 1000 && opt.couponDiscount === 900);
}
{
  const promo = { id: "p1", kind: "offer", deletedAt: null,
    data: { merchant: "Amazon", title: "EMI promo", discountType: "percent", discountValue: 10,
      minSpend: 1000, maxBenefit: 5000, emiOnly: true, verified: true, channel: "online",
      eligibleCards: "Credit Cards, 6 months & above", terms: "EMI only, 6 months & above tenure." } };
  const short = finder.rankPaymentOptions({ amount: 10000, merchant: "Amazon", channel: "online",
    emi: { months: 3, annualRatePercent: 15 } }, [card("c1")], [], [], { today: TODAY, savedOffers: [promo] });
  check("finder: saved EMI promo below stated tenure excluded",
    short.find((o) => o.kind === "offer")?.eligible === false);
  const ok = finder.rankPaymentOptions({ amount: 10000, merchant: "Amazon", channel: "online",
    emi: { months: 12, annualRatePercent: 15 } }, [card("c1")], [], [], { today: TODAY, savedOffers: [promo] });
  const opt = ok.find((o) => o.kind === "offer");
  check("finder: saved EMI promo nets EMI cost like catalogue offers",
    opt.eligible === true && opt.netSavings < opt.instantDiscount
    && opt.reasons.some((r) => r.includes("EMI cost netted")));
}
check("logic: daysLeft malformed date is NaN, timestamp date-part accepted",
  Number.isNaN(logic.daysLeft("2026-02-31", TODAY)) && logic.daysLeft("2026-12-20T10:00:00Z", TODAY) === 1);
check("logic: negative cap/min clamped, >100% refused",
  logic.offerBenefit({ discountType: "percent", discountValue: 150 }, 1000).value === 0
  && logic.offerBenefit({ discountType: "flat", discountValue: 100, minSpend: -5, maxBenefit: -1 }, 1000).value === 100);

/* SSRF / source tier */
check("ssrf: CGNAT, metadata, trailing-dot localhost, non-standard port blocked",
  !oi.validateImportUrl("http://100.64.1.1/").ok
  && !oi.validateImportUrl("http://169.254.169.254/").ok
  && !oi.validateImportUrl("http://localhost./").ok
  && !oi.validateImportUrl("https://example.com:8443/").ok
  && !oi.validateImportUrl("https://user:pass@example.com/").ok
  && oi.validateImportUrl("https://www.hdfcbank.com/offers").ok);
check("source tier: spoofed hosts never official",
  oi.classifySourceTier("https://hdfcbank.evil.example/offers", "HDFC Bank", null) === "other"
  && oi.classifySourceTier("https://evil-hdfcbank.example/", "HDFC Bank", null) === "other"
  && oi.classifySourceTier("https://www.hdfcbank.com/offers", "HDFC Bank", null) === "official-bank"
  && oi.classifySourceTier("https://offers.amazon.in/x", null, "Amazon") === "official-merchant"
  && oi.classifySourceTier("https://amazon.evil.example/", null, "Amazon") === "other"
  && oi.classifySourceTier("http://www.hdfcbank.com/offers", "HDFC Bank", null) === "other");

/* Hindi parity */
check("hindi: en/hi platform keys match, fallback + plural forms",
  JSON.stringify(Object.keys(hindi.PLATFORM_STR.en).sort())
    === JSON.stringify(Object.keys(hindi.PLATFORM_STR.hi).sort())
  && hindi.platformStr("hi", "verifiedOffer").length > 0
  && hindi.expiresInDays("hi", 0) !== hindi.expiresInDays("hi", 5)
  && hindi.expiresInDays("en", 1) === "Expires tomorrow");

/* Notifications: honest channels, dedupe, quiet hours, retry */
{
  const event = { kind: "gift-expiry", subjectId: "g1", eventDate: "2026-12-20",
    title: "Gift card expiring", body: "Expires tomorrow" };
  const now = new Date(2026, 11, 19, 12, 0);
  const d = notif.decideNotification("u1", event,
    { channels: { "web-push": true, email: true, sms: true, "local-browser": true } }, now);
  check("notifications: unconfigured push/email/sms never returned as sendable",
    d.action === "send-in-app" && !d.channels.includes("web-push")
    && !d.channels.includes("email") && !d.channels.includes("sms")
    && d.channels.includes("in-app"));
  const dup = notif.decideNotification("u1", event, {}, now, new Set([d.dedupeKey]));
  check("notifications: dedupe key blocks duplicate delivery", dup.action === "skip");
  const quiet = notif.decideNotification("u1", event,
    { channels: { "local-browser": true }, quietFrom: "22:00", quietTo: "07:00" },
    new Date(2026, 11, 19, 23, 30));
  check("notifications: quiet hours defer, never drop", quiet.action === "defer-quiet-hours");
  check("notifications: retry backoff capped with dead-letter ceiling",
    notif.retryDelayMs(0) === 60000 && notif.retryDelayMs(4) === 960000 && notif.retryDelayMs(5) === null);
  check("notifications: capability table is honest (no sender claimed)",
    notif.CHANNEL_CAPABILITY["web-push"].configured === false
    && notif.CHANNEL_CAPABILITY.email.configured === false
    && notif.CHANNEL_CAPABILITY.sms.configured === false);
}

/* SEO generation from real catalogue into a temp dir */
{
  const out = mkdtempSync(join(tmpdir(), "mco-seo-out-"));
  const result = await seo.generateSeoPages({ root, outDir: out, today: TODAY });
  const sitemap = readFileSync(join(out, "sitemap.xml"), "utf8");
  const hub = readFileSync(join(out, "offers/index.html"), "utf8");
  check(`seo: pages generated (${result.pages} pages, ${result.offers} live offers)`,
    result.pages > 50 && result.offers > 100 && result.banks > 10
    && result.merchants > 20 && result.categories >= 5);
  check("seo: sitemap lists generated pages, no hash routes",
    sitemap.includes("/offers/banks/") && sitemap.includes("/offers/merchants/")
    && sitemap.includes("/offers/categories/") && !sitemap.includes("#offers"));
  check("seo: hub has canonical, source links, no fake ratings",
    hub.includes('rel="canonical" href="https://my-card-offers.vercel.app/offers/"')
    && hub.includes("Official source") && !/aggregateRating|ratingValue/.test(hub));
  check("seo: expired offers excluded from generation",
    seo.liveVerifiedOffers([offer({ validTill: "2026-12-18" }), offer({ id: "o2" })], TODAY).length === 1
    && existsSync(join(out, "offers/banks/hdfc-bank/index.html")));
}

console.log(`\nPLATFORM TOTAL: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
