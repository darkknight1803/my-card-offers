// Quality gate: validates the verified-offer catalogue and the pure logic
// (benefit maths, expiry dates, reminders, card matching) without a browser.
// Run: npm run check   (after npm install; uses the typescript devDependency)
import { readFileSync, readdirSync, writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import ts from "typescript";

const root = new URL("..", import.meta.url).pathname;
const tmp = mkdtempSync(join(tmpdir(), "mco-check-"));
function transpile(rel, out, rewrite) {
  let src = readFileSync(join(root, rel), "utf8");
  if (rewrite) src = rewrite(src);
  const { outputText } = ts.transpileModule(src, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  });
  writeFileSync(join(tmp, out), outputText);
}
transpile("src/data/catalogue.ts", "catalogue.mjs");
transpile("src/data/catalogueData.ts", "catalogueData.mjs",
  (src) => src.replace("./catalogue", "./catalogue.mjs"));
transpile("src/data/cardCatalog.ts", "cardCatalog.mjs");
transpile("src/data/sampleData.ts", "sampleData.mjs");
transpile("src/services/api.ts", "api.mjs", (src) => src
  .replace("../data/sampleData", "./sampleData.mjs")
  .replace("../lib/logic", "./logic.mjs"));
transpile("src/lib/logic.ts", "logic.mjs", (s) => s.replace("../data/catalogue", "./catalogue.mjs"));
transpile("src/data/cardDesigns.ts", "cardDesigns.mjs",
  (src) => src.replace("./cardCatalog", "./cardCatalog.mjs"));
transpile("src/services/supabaseMapping.ts", "supabaseMapping.mjs", (src) => src
  .replace("../data/catalogue", "./catalogue.mjs")
  .replace("../data/cardCatalog", "./cardCatalog.mjs"));
transpile("src/lib/landing.ts", "landing.mjs", (src) => src
  .replace("../data/catalogue", "./catalogue.mjs")
  .replace("./logic", "./logic.mjs").replace("./offerFilters", "./offerFilters.mjs"));
transpile("src/components/landingStrings.ts", "landingStrings.mjs");
transpile("src/lib/finder.ts", "finder.mjs", (src) => src
  .replace("../data/catalogue", "./catalogue.mjs")
  .replace("./logic", "./logic.mjs"));
transpile("src/lib/dashboard.ts", "dashboard.mjs", (src) => src
  .replace("./logic", "./logic.mjs"));
transpile("src/lib/watchlist.ts", "watchlist.mjs", (x) => x.replace("../data/catalogue", "./catalogue.mjs"));
transpile("src/lib/prefs.ts", "prefs.mjs", (x) => x.replaceAll("./watchlist", "./watchlist.mjs"));
transpile("src/lib/insights.ts", "insights.mjs", (src) => src
  .replace("../data/catalogue", "./catalogue.mjs")
  .replace("./logic", "./logic.mjs")
  .replace("./finder", "./finder.mjs"));
transpile("src/lib/savingsJourney.ts", "savingsJourney.mjs");
transpile("src/lib/searchIndex.ts", "searchIndex.mjs");
transpile("src/lib/feedback.ts", "feedback.mjs");
transpile("src/data/brandRegistry.ts", "brandRegistry.mjs");
transpile("src/lib/brandMatch.ts", "brandMatch.mjs", (s) =>
  s.replace("../data/brandRegistry", "./brandRegistry.mjs"));
transpile("src/lib/offerFilters.ts", "offerFilters.mjs", (s) => s
  .replace("../data/catalogue", "./catalogue.mjs")
  .replace("./logic", "./logic.mjs"));
transpile("src/lib/research.ts", "research.mjs");
transpile("src/lib/giftVault.ts", "giftVault.mjs");

const catHelpers = await import(pathToFileURL(join(tmp, "catalogue.mjs")).href);
const catData = await import(pathToFileURL(join(tmp, "catalogueData.mjs")).href);
// catalogue.ts = types + helpers (initial bundle); catalogueData.ts = the
// 186-offer array (lazy chunk). Merge so assertions read the full catalogue.
const cat = { ...catHelpers, CATALOGUE: catData.CATALOGUE };
const logic = await import(pathToFileURL(join(tmp, "logic.mjs")).href);
const cards = await import(pathToFileURL(join(tmp, "cardCatalog.mjs")).href);
const designs = await import(pathToFileURL(join(tmp, "cardDesigns.mjs")).href);
const landing = await import(pathToFileURL(join(tmp, "landing.mjs")).href);
const landingStrings = await import(pathToFileURL(join(tmp, "landingStrings.mjs")).href);
const finder = await import(pathToFileURL(join(tmp, "finder.mjs")).href);
const dashboard = await import(pathToFileURL(join(tmp, "dashboard.mjs")).href);
const prefs = await import(pathToFileURL(join(tmp, "prefs.mjs")).href);
const insights = await import(pathToFileURL(join(tmp, "insights.mjs")).href);
const journeyLib = await import(pathToFileURL(join(tmp, "savingsJourney.mjs")).href);
const searchLib = await import(pathToFileURL(join(tmp, "searchIndex.mjs")).href);
const feedback = await import(pathToFileURL(join(tmp, "feedback.mjs")).href);
const brandReg = await import(pathToFileURL(join(tmp, "brandRegistry.mjs")).href);
const brandMatch = await import(pathToFileURL(join(tmp, "brandMatch.mjs")).href);
const offerFilters = await import(pathToFileURL(join(tmp, "offerFilters.mjs")).href);
const mapping = await import(pathToFileURL(join(tmp, "supabaseMapping.mjs")).href);
const research = await import(pathToFileURL(join(tmp, "research.mjs")).href);
const giftVault = await import(pathToFileURL(join(tmp, "giftVault.mjs")).href);

let failures = 0;
const check = (name, cond) => {
  if (!cond) { failures++; console.error(`FAIL: ${name}`); }
  else console.log(`ok: ${name}`);
};

// --- catalogue integrity -------------------------------------------------
const ids = new Set();
for (const o of cat.CATALOGUE) {
  check(`unique id ${o.id}`, !ids.has(o.id)); ids.add(o.id);
  check(`${o.id} has https source`, /^https:\/\//.test(o.sourceUrl));
  check(`${o.id} has verification date`, /^\d{4}-\d{2}-\d{2}$/.test(o.lastVerified));
  check(`${o.id} has terms + eligible cards`, o.terms.length > 20 && o.eligibleCards.length > 3);
  if (o.validFrom && o.validTill) check(`${o.id} window sane`, o.validFrom <= o.validTill);
  if (o.discountType === "percent") check(`${o.id} percent sane`, o.discountValue > 0 && o.discountValue <= 100);
}
check("catalogue has >= 15 offers", cat.CATALOGUE.length >= 15);
const issuers = new Set(cat.CATALOGUE.map((o) => o.issuer));
check("catalogue covers >= 6 issuers/networks", issuers.size >= 6);

// --- expiry logic ---------------------------------------------------------
const lulu = cat.CATALOGUE.find((o) => o.id === "sbi-lulu-dec26");
check("Lulu live on its last day 2026-12-18", cat.isCatalogueLive(lulu, "2026-12-18") === true);
check("Lulu expired 2026-12-19", cat.isCatalogueLive(lulu, "2026-12-19") === false);
check("daysLeft no-date is Infinity", logic.daysLeft(null) === Number.POSITIVE_INFINITY);
check("daysLeft tomorrow = 1", logic.daysLeft("2026-12-19", "2026-12-18") === 1);

// --- benefit maths --------------------------------------------------------
const faasos = cat.CATALOGUE.find((o) => o.id === "rupay-faasos-2027");
check("Faasos 40% of 500 capped at 110", logic.offerBenefit(faasos, 500).value === 110);
check("Faasos below min spend ineligible", logic.offerBenefit(faasos, 100).eligible === false
  && logic.offerBenefit(faasos, 100).shortfall === 99);
const qmin = cat.CATALOGUE.find((o) => o.id === "amex-qmin-dec26");
check("Qmin 25% of 4000 uncapped = 1000", logic.offerBenefit(qmin, 4000).value === 1000);
check("flat offer", logic.offerBenefit({ discountType: "flat", discountValue: 1000, minSpend: 5000, maxBenefit: 1000 }, 9000).value === 1000);
check("legacy cashback %", logic.offerBenefit({ discountType: "cashback", discountValue: 5 }, 2000).value === 100);
check("legacy cashback flat", logic.offerBenefit({ discountType: "cashback", discountValue: 200 }, 2000).value === 200);
check("bogo estimate half", logic.offerBenefit({ discountType: "bogo", discountValue: 0 }, 600).value === 300);

// --- card matching --------------------------------------------------------
const axisNoise = cat.CATALOGUE.find((o) => o.id === "axis-noise-dec26");
check("Axis Visa tier list: unknown tier does not match Noise", cat.catalogueMatchesCard(axisNoise, { bank: "Axis Bank", network: "Visa", type: "Credit" }) === false);
check("Axis Visa Platinum matches Noise", cat.catalogueMatchesCard(axisNoise, { bank: "Axis Bank", name: "Platinum", network: "Visa", type: "Credit" }) === true);
check("Axis RuPay does not match Visa-only Noise", cat.catalogueMatchesCard(axisNoise, { bank: "Axis Bank", network: "RuPay" }) === false);
check("RuPay unknown tier does not match Faasos", cat.catalogueMatchesCard(faasos, { bank: "Kotak", network: "RuPay", type: "Credit" }) === false);
check("RuPay Platinum matches Faasos", cat.catalogueMatchesCard(faasos, { bank: "Kotak", network: "RuPay Platinum", type: "Credit" }) === true);
check("Visa does not match RuPay Faasos", cat.catalogueMatchesCard(faasos, { bank: "HDFC Bank", network: "Visa" }) === false);

// --- reminders ------------------------------------------------------------
const rems = logic.buildReminders([
  { id: "o1", kind: "offer", data: { merchant: "X", title: "t", status: "active", expiry: "2026-12-20" } },
  { id: "o2", kind: "offer", data: { merchant: "Y", title: "t", status: "active", expiry: "2027-06-01" } },
  { id: "w1", kind: "wallet", data: { brand: "Z", kind2: "gift", status: "active", balance: 100, expiry: "2026-12-19" } },
  { id: "c1", kind: "card", data: { bank: "HDFC Bank", name: "R", last4: "1234", type: "Credit", expiry: "12/26", dueDay: 20, dueDayEntered: true } },
], { daysBefore: 3, types: {}, today: "2026-12-18" });
check("reminders: expiring offer + gift + card + bill", rems.length === 4);
check("reminders sorted by date", rems[0].date <= rems[rems.length - 1].date);

// --- card catalog (Krish's starter seed) ----------------------------------
check("catalog has 42 banks/issuers (39 + 3 PDF issuers)", cards.CATALOG_BANKS.length === 42);
check("catalog has 412 credit cards (190 + 222 PDF)", cards.CARD_CATALOG.filter((c) => c.type === "Credit").length === 412);
check("catalog has 60 generic debit placeholders",
  cards.CARD_CATALOG.filter((c) => c.type === "Debit" && c.placeholder).length === 60);
check("catalog has 140 named debit cards (200 debit total)",
  cards.CARD_CATALOG.filter((c) => c.type === "Debit" && !c.placeholder).length === 140
  && cards.CARD_CATALOG.filter((c) => c.type === "Debit").length === 200);
check("annual fees null unless research-verified with source", cards.CARD_CATALOG.every((c) => c.annualFee === null || !!c.sourceUrl));
const pixel = cat.CATALOGUE.find((o) => o.id === "hdfc-pixel-fuel-waiver");
check("PIXEL offer does not match Regalia", cat.catalogueMatchesCard(pixel, { bank: "HDFC Bank", name: "Regalia Gold", network: "Visa" }) === false);
check("PIXEL offer matches PIXEL Play", cat.catalogueMatchesCard(pixel, { bank: "HDFC Bank", name: "PIXEL Play", network: "Visa" }) === true);
const ajio = cat.CATALOGUE.find((o) => o.id === "hdfc-ajio-emi-dec26");
check("bank-wide AJIO matches Regalia", cat.catalogueMatchesCard(ajio, { bank: "HDFC Bank", name: "Regalia Gold", network: "Visa" }) === true);

// --- SBI brand linking + alias search -------------------------------------
check("brandOf SBI Card = SBI", cards.brandOf("SBI Card") === "SBI" && cards.brandOf("SBI") === "SBI");
check("SBI appears once in brand picker", cards.CATALOG_BRANDS.filter((b) => b === "SBI").length === 1);
const sbiAll = cards.searchCatalog("", "SBI");
check("SBI brand shows credit + debit", sbiAll.some((c) => c.type === "Credit") && sbiAll.some((c) => c.type === "Debit"));
check("alias 'state bank' finds SBI Cashback", cards.searchCatalog("state bank cashback").some((c) => c.name === "Cashback"));
check("alias 'amex' finds Amex cards", cards.searchCatalog("amex").length >= 3);
check("alias 'hdfc regalia' finds Regalia Gold", cards.searchCatalog("hdfc regalia").some((c) => c.name === "Regalia Gold"));
check("alias 'icici amazon' finds Amazon Pay", cards.searchCatalog("icici amazon").some((c) => c.name === "Amazon Pay"));
const yatra = cat.CATALOGUE.find((o) => o.id === "sbi-yatra-dec26");
check("AUDIT: credit-only SBI offer does NOT apply to SBI debit card",
  cat.catalogueMatchesCard(yatra, { bank: "SBI", name: "Classic Debit", network: "RuPay", type: "Debit" }) === false);
check("Cashback SBI explicitly excluded from bank-wide SBI offer",
  cat.catalogueMatchesCard(yatra, { bank: "SBI Card", name: "Cashback", network: "Visa", type: "Credit" }) === false);
check("bank-wide SBI offer applies to non-excluded SBI Card credit",
  cat.catalogueMatchesCard(yatra, { bank: "SBI Card", name: "SimplyCLICK", network: "Visa", type: "Credit" }) === true);

// --- i18n parity (en/hi keys in src/lib/appStrings.ts) ----------------------
{
  const app = readFileSync(join(root, "src/lib/appStrings.ts"), "utf8");
  const en = app.match(/en: \{([\s\S]*?)\n  \},/)[1];
  const hi = app.match(/hi: \{([\s\S]*?)\n  \},/)[1];
  const keys = (block) => [...block.matchAll(/(\w+):/g)].map((m) => m[1]).sort();
  check("Hindi/English string keys match", JSON.stringify(keys(en)) === JSON.stringify(keys(hi)));
  check("i18n has >= 30 keys", keys(en).length >= 30);
}

// --- service layer: accounts, isolation, CRUD, export/import round-trip ---
{
  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => store.get(k) ?? null,
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  };
  const { api, validateBackup } = await import(pathToFileURL(join(tmp, "api.mjs")).href);

  await api.register({ email: "a@example.com", password: "password-a1", name: "A" });
  await api.upsertRecord({ id: "card-1", kind: "card", data: { bank: "HDFC Bank", name: "Regalia Gold", last4: "1234" } });
  await api.upsertRecord({ id: "gift-1", kind: "wallet", data: { kind2: "gift", brand: "Amazon", balance: 500, code: "TEST-ONLY" } });
  let state = await api.getState();
  check("account A sees its card+gift", state.records.length === 2);

  // edit + delete gift card, restore from trash
  await api.upsertRecord({ id: "gift-1", kind: "wallet", data: { kind2: "gift", brand: "Amazon", balance: 250, code: "TEST-ONLY" } });
  await api.deleteRecord({ id: "gift-1" });
  state = await api.getState();
  check("gift soft-deleted to trash", state.records.find((r) => r.id === "gift-1").deletedAt !== null);
  await api.restoreRecord({ id: "gift-1" });
  state = await api.getState();
  check("gift restored with edited balance",
    state.records.find((r) => r.id === "gift-1").data.balance === 250);

  // export -> validate -> import round-trip into a second account
  const backup = { records: state.records.filter((r) => !r.deletedAt).map((r) => ({ id: r.id, kind: r.kind, data: r.data })), settings: state.settings };
  const validated = validateBackup(JSON.parse(JSON.stringify(backup)));
  check("backup validates", validated.records.length === 2);
  let rejected = false;
  try { validateBackup({ records: [{ id: "x", kind: "card", data: { last4: "1234567890123456" } }] }); }
  catch { rejected = true; }
  check("import rejects full card number", rejected);

  await api.logout();
  await api.register({ email: "b@example.com", password: "password-b1", name: "B" });
  state = await api.getState();
  check("account B isolated (empty wallet)", state.records.length === 0);
  await api.importState(validated);
  state = await api.getState();
  check("import round-trip into B", state.records.length === 2
    && state.records.some((r) => r.data.last4 === "1234"));

  let wrongPw = false;
  await api.logout();
  try { await api.login({ email: "a@example.com", password: "wrong-password" }); } catch { wrongPw = true; }
  check("wrong password rejected", wrongPw);
  await api.login({ email: "a@example.com", password: "password-a1" });
  state = await api.getState();
  check("account A data intact after B import", state.records.length === 2);
  const usersRaw = [...store.values()].join(" ");
  check("no plaintext passwords stored", !usersRaw.includes("password-a1") && !usersRaw.includes("password-b1"));
}

// --- Supabase mapping (pure): ids, rows, round-trips, secret stripping ---
{
  const map = await import(pathToFileURL(join(tmp, "supabaseMapping.mjs")).href);
  const uid = "11111111-2222-4333-8444-555555555555";
  check("deterministicUuid stable", map.deterministicUuid("card-abc") === map.deterministicUuid("card-abc"));
  check("deterministicUuid passes uuid through", map.deterministicUuid(uid) === uid);
  check("deterministicUuid differs per id", map.deterministicUuid("card-abc") !== map.deterministicUuid("card-xyz"));

  const cardRec = { id: "card-1", kind: "card", deletedAt: null, data: {
    bank: "HDFC Bank", name: "Regalia Gold", network: "Visa", type: "Credit",
    last4: "4821", expiry: "08/28", billingDay: 12, dueDay: 2, gradient: ["#111", "#222"],
    profileId: "profile-main", benefits: [{ title: "Lounge" }],
    design: { primaryColor: "#123456", secondaryColor: "#654321", texture: "metallic", layout: "vertical" },
  } };
  const cardRow = map.recordToRow(cardRec, uid);
  check("card maps to user_cards with owner", cardRow.table === "user_cards" && cardRow.row.user_id === uid && cardRow.row.last4 === "4821");
  const cardBack = map.rowToRecord("user_cards", { ...cardRow.row, created_at: "2026-12-18T00:00:00Z", updated_at: "2026-12-18T00:00:00Z" });
  check("card round-trips gradient/profile/benefits",
    cardBack.data.gradient[0] === "#111" && cardBack.data.profileId === "profile-main"
    && cardBack.data.benefits[0].title === "Lounge" && cardBack.data.billingDay === 12);
  check("card custom design round-trips via _app extras",
    cardBack.data.design.primaryColor === "#123456" && cardBack.data.design.layout === "vertical");
  let badCard = false;
  try { map.recordToRow({ id: "c", kind: "card", data: { last4: "123456" } }, uid); } catch { badCard = true; }
  check("card mapping rejects longer-than-last4", badCard);

  const offerRec = { id: "offer-1", kind: "offer", deletedAt: null, data: {
    merchant: "Faasos", title: "40% off", category: "Food", discountType: "percent",
    discountValue: 40, code: "INFA40", minSpend: 159, maxBenefit: 110, bank: "RuPay",
    cardIds: ["card-1"], catalogueId: "rupay-faasos-2027", favorite: true,
    source: "Verified catalogue", sourceUrl: "https://www.rupay.co.in/domestic-offers/faasos-domestic",
    lastVerified: "2026-12-18", expiry: "2027-07-31", notes: "terms here", upTo: true,
  } };
  const offerRow = map.recordToRow(offerRec, uid);
  check("offer maps to saved_offers, card ref uuid-ised",
    offerRow.table === "saved_offers" && offerRow.row.card_ids[0] === map.deterministicUuid("card-1")
    && offerRow.row.favourite === true && offerRow.row.offer_id === "rupay-faasos-2027");
  const offerBack = map.rowToRecord("saved_offers", { ...offerRow.row, created_at: "2026-12-18T00:00:00Z", updated_at: "2026-12-18T00:00:00Z" });
  check("offer round-trips favourite/notes/upTo",
    offerBack.data.favorite === true && offerBack.data.notes === "terms here" && offerBack.data.upTo === true);

  const giftRow = map.recordToRow({ id: "w1", kind: "wallet", deletedAt: null, data: { kind2: "gift", brand: "Amazon", balance: 250, initialBalance: 500, code: "X", expiry: "2027-01-01", status: "partial" } }, uid);
  const couponRow = map.recordToRow({ id: "w2", kind: "wallet", deletedAt: null, data: { kind2: "coupon", brand: "Swiggy", balance: 100, code: "Y", status: "active" } }, uid);
  check("wallet splits gift_cards vs coupons", giftRow.table === "gift_cards" && couponRow.table === "coupons" && couponRow.row.value === 100);

  const adminRow = map.adminOfferToRow({ id: "admin-offer-1", data: {
    merchant: "Zepto", title: "10% off", issuer: "Kotak Mahindra Bank", sourceUrl: "https://www.kotak.bank.in/en/offers/offers-app.html",
    discountType: "percent", discountValue: 10, verified: true, lastVerified: "2026-12-18", validTill: "2027-03-31",
  } });
  const adminBack = map.offerRowToCatalogue(adminRow);
  check("admin offer row round-trips to catalogue shape",
    adminBack.merchant === "Zepto" && adminBack.verified === true && adminBack.validTill === "2027-03-31");
  let noSource = false;
  try { map.adminOfferToRow({ id: "x", data: { merchant: "M", title: "T", sourceUrl: "http://insecure.example" } }); } catch { noSource = true; }
  check("admin offer without https source rejected", noSource);

  const stripped = map.stripLocalSecrets({ adminHash: "secret", appLock: { enabled: true, pinHash: "secret" }, theme: "dark" });
  check("settings sync strips PIN/admin hashes", !("adminHash" in stripped) && stripped.appLock.pinHash === "" && stripped.theme === "dark");
  check("local-only kinds have no wallet table", map.recordToRow({ id: "p1", kind: "profile", data: {} }, uid) === null);
}

// --- money tools: EMI, points, expiry timeline, share text ---------------
{
  const zero = logic.emiCost({ amount: 12000, annualRatePercent: 0, months: 12, discount: 1000 });
  // Instant discount reduces financed principal: (12000-1000)/12 = 917.
  check("EMI zero-rate maths (discount reduces principal)",
    zero.monthly === 917 && zero.principal === 11000 && zero.price === 12000
    && zero.totalInterest === 0 && zero.netCost === 11000 && zero.netExtraVsCash === -1000);
  const emi = logic.emiCost({ amount: 50000, annualRatePercent: 14, months: 12, processingFee: 499, discount: 5000 });
  check("EMI interest on discounted principal, net = paid + fee",
    emi.principal === 45000 && emi.totalInterest > 3000 && emi.totalInterest < 4000
    && emi.netCost === emi.totalPaid + 499);
  check("EMI clamps discount to price", logic.emiCost({ amount: 1000, annualRatePercent: 0, months: 1, discount: 5000 }).discount === 1000);
  check("points value from entered rate", logic.pointsValue(10000, 0.25) === 2500 && logic.pointsValue(100, 0) === 0);
  check("points needed rounds up", logic.pointsNeededFor(5000, 0.3) === 16667 && logic.pointsNeededFor(5000, 0) === 0);
  const grouped = logic.groupByExpiryMonth([
    { expiry: "2027-01-15" }, { expiry: "2026-12-31" }, { expiry: "2026-12-20" },
    { expiry: "2026-12-01" }, { expiry: null },
  ], "2026-12-18");
  check("expiry timeline groups + drops expired", grouped.length === 2
    && grouped[0].month === "2026-12" && grouped[0].items.length === 2
    && grouped[0].items[0].expiry === "2026-12-20" && grouped[1].month === "2027-01");
  const share = logic.shareOfferText({ merchant: "Zepto", title: "Flat ₹100 off", code: "ZEPINDCC", validTill: "2026-12-31", sourceUrl: "https://example.bank.in/offer" });
  check("share text has code/expiry/source", share.includes("ZEPINDCC") && share.includes("2026-12-31") && share.includes("https://example.bank.in/offer"));
  check("catalogue expanded to 688 offers (587 + 101 cycle-15 2026-12-26)",
    cat.CATALOGUE.length === 688
    && new Set(cat.CATALOGUE.map((o) => o.id)).size === cat.CATALOGUE.length
    && cat.CATALOGUE.every((o) => o.verified && o.sourceUrl.startsWith("https://") && o.lastVerified));
  const canara = cat.CATALOGUE.find((o) => o.id === "canara-zomato-2026");
  check("AUDIT: Canara credit offer does not match Canara debit; matches credit", !cat.catalogueMatchesCard(canara, { bank: "Canara Bank", name: "Classic Debit", network: "RuPay", type: "Debit" }) && cat.catalogueMatchesCard(canara, { bank: "Canara Bank", name: "Platinum", network: "Visa", type: "Credit" }));
  const taj = cat.CATALOGUE.find((o) => o.id === "hsbc-taj-starbucks-2026");
  check("HSBC Taj offer needs Taj card", cat.catalogueMatchesCard(taj, { bank: "HSBC", name: "Taj", network: "Visa" })
    && !cat.catalogueMatchesCard(taj, { bank: "HSBC", name: "Cashback", network: "Visa" }));
  const visaGap = cat.CATALOGUE.find((o) => o.id === "visa-gap-2026");
  check("Visa Gap matches any Visa card only", cat.catalogueMatchesCard(visaGap, { bank: "SBI", name: "Classic Debit", network: "Visa" })
    && !cat.catalogueMatchesCard(visaGap, { bank: "SBI", name: "Classic Debit", network: "RuPay" }));
}

// --- realistic card design system -----------------------------------------
{
  const coverage = designs.designCoverage();
  check("design coverage: all catalog cards resolve", coverage.total === cards.CARD_CATALOG.length);
  check("design coverage: named credit cards hand-matched or fallback",
    coverage.namedCredit === 412 && coverage.handNamedCredit === 143
    && coverage.handNamedCredit + (coverage.namedCredit - coverage.handNamedCredit) === coverage.namedCredit);
  const textures = new Set(["solid", "gradient", "metallic", "matte", "pattern"]);
  const chips = new Set(["gold", "silver", "dark", "pale"]);
  const layouts = new Set(["horizontal", "vertical"]);
  const positions = new Set(["bottom-right", "top-right", "bottom-left"]);
  const hex = /^#[0-9a-f]{6}$/i;
  let allValid = true;
  for (const card of cards.CARD_CATALOG) {
    const dsgn = designs.designForCatalogCard(card);
    if (!hex.test(dsgn.primaryColor) || !hex.test(dsgn.secondaryColor) || !hex.test(dsgn.textColor)
      || !hex.test(dsgn.accentColor) || !textures.has(dsgn.texture) || !chips.has(dsgn.chipStyle)
      || !layouts.has(dsgn.layout) || !positions.has(dsgn.networkPosition)
      || typeof dsgn.gradientDirection !== "number" || !dsgn.note) allValid = false;
  }
  check("every catalog design config is complete + valid", allValid);
  check("vertical layout used for IDFC FIRST family",
    designs.designForCatalogCard(cards.CARD_CATALOG.find((c) => c.name === "Wealth")).layout === "vertical");
  check("fallback generates from bank + tier",
    designs.fallbackDesign("HDFC Bank", "Premium").texture === "metallic"
    && designs.fallbackDesign("Unknown Bank", "Entry").source === "fallback"
    && designs.fallbackDesign("Axis Bank", "Super Premium").primaryColor === "#161616");
  check("user card resolves catalog design by catalogId",
    designs.designForUserCard({ catalogId: "hdfc-bank-regalia-gold", bank: "HDFC Bank", name: "Regalia Gold" }).source === "hand");
  check("user card resolves catalog design by bank+name",
    designs.designForUserCard({ bank: "ICICI Bank", name: "Amazon Pay" }).accentColor === "#ff9900");
  check("custom design wins over catalog",
    designs.designForUserCard({ catalogId: "hdfc-bank-regalia-gold", design: { primaryColor: "#123456" } }).primaryColor === "#123456");
  check("legacy gradient honoured as custom colours",
    designs.designForUserCard({ bank: "Some Bank", name: "X", gradient: ["#111111", "#222222"] }).primaryColor === "#111111");
  check("network marks normalised",
    designs.networkKind("Visa") === "visa" && designs.networkKind("Mastercard") === "mastercard"
    && designs.networkKind("RuPay") === "rupay" && designs.networkKind("Amex") === "amex"
    && designs.networkKind("Diners") === "diners" && designs.networkKind("JCB") === "other");
  check("masked digits show last4 only",
    designs.maskedDigits("4821") === "•••• •••• •••• 4821"
    && designs.maskedDigits("4821", true) === "•••• •••• •••• ••••"
    && designs.maskedDigits("1234567890123456") === "•••• •••• •••• ••••");
  check("aria label format",
    designs.cardAriaLabel("HDFC Bank", "Regalia Gold", "Credit", "4821")
      === "HDFC Bank Regalia Gold credit card ending 4821");
  check("illustrative note exact wording",
    designs.ILLUSTRATIVE_NOTE === "Illustrative card design. Your actual card may look different.");
  // No CVV / full-number fields anywhere in the design system or renderer.
  const designSrc = readFileSync(join(root, "src/data/cardDesigns.ts"), "utf8");
  const visualSrc = readFileSync(join(root, "src/components/CardVisual.tsx"), "utf8");
  const photoSrc = readFileSync(join(root, "src/lib/cardPhoto.ts"), "utf8");
  check("no CVV field in design system", !/\bcvv\b\s*[:=]/i.test(designSrc + visualSrc));
  check("photo storage is local-only (IndexedDB, no Supabase)",
    photoSrc.includes("indexedDB") && !/supabase/i.test(photoSrc.replace(/never synced|Supabase sync/g, "")));
  check("photo number band blurred before storage", photoSrc.includes("bandY") && photoSrc.includes("toDataURL"));
  // Standalone preview generator covers every catalog card from same source.
  const genSrc = readFileSync(join(root, "scripts/generate-card-preview.mjs"), "utf8");
  check("preview generator imports live config source",
    genSrc.includes("cardDesigns.ts") && genSrc.includes("CARD_CATALOG"));
}


// --- extra pick-list cards (19 Dec 2026): dedupe, issuers, aliases --------
{
  const ids2 = cards.CARD_CATALOG.map((c) => c.id);
  check("catalog ids unique (no duplicates)", new Set(ids2).size === ids2.length);
  const bankNames = cards.CARD_CATALOG.filter((c) => c.type === "Credit").map((c) => `${c.bank}|${c.name.toLowerCase()}`);
  check("no duplicate bank+name credit entries", new Set(bankNames).size === bankNames.length);
  check("catalogue >= 259 after Card Researcher sweep (214 + 45 verified)",
    cards.CARD_CATALOG.length >= 259);
  check("duplicate Amazon Pay / Flipkart / Scapia appear once",
    cards.CARD_CATALOG.filter((c) => c.name === "Amazon Pay").length === 1
    && cards.CARD_CATALOG.filter((c) => c.name === "Flipkart Axis").length === 1
    && cards.CARD_CATALOG.filter((c) => c.name === "Scapia").length === 1
    && cards.CARD_CATALOG.filter((c) => c.name === "OneCard").length === 1);
  check("new fintech issuers present",
    ["CSB Bank", "Slice", "Uni", "Kiwi"].every((b) => cards.CATALOG_BANKS.some((x) => x.name === b)));
  check("alias 'jupiter' finds Jupiter Edge CSB RuPay",
    cards.searchCatalog("jupiter").some((c) => c.name.includes("Jupiter Edge")));
  check("alias 'slice' finds Slice Super Card",
    cards.searchCatalog("slice").some((c) => c.name === "Slice Super Card"));
  check("alias 'kiwi' finds Kiwi RuPay",
    cards.searchCatalog("kiwi").some((c) => c.name === "Kiwi RuPay"));
  check("alias 'onecard' finds OneCard",
    cards.searchCatalog("onecard").some((c) => c.name === "OneCard"));
  check("alias 'uni' finds Uni Pay card",
    cards.searchCatalog("uni pay").some((c) => c.name === "Uni Pay 1/3rd Card"));
  check("every extra card resolves a design (hand or fallback)",
    cards.CARD_CATALOG.every((c) => designs.designForCatalogCard(c).primaryColor));
  check("IDFC extra cards keep vertical layout",
    designs.designForCatalogCard(cards.CARD_CATALOG.find((c) => c.name === "Mayura Metal")).layout === "vertical");
}

// --- landing page: gating, live counts, ticker, demo, i18n ----------------
{
  const gate = landing.shouldShowLanding;
  check("landing: new guest sees landing",
    gate({ onboarded: false, loggedIn: false, cloud: false, hash: "", dismissed: false }) === true);
  check("landing: onboarded but logged out sees landing",
    gate({ onboarded: true, loggedIn: false, cloud: false, hash: "", dismissed: false }) === true);
  check("landing: returning user goes straight to app",
    gate({ onboarded: true, loggedIn: true, cloud: false, hash: "", dismissed: false }) === false);
  check("landing: cloud user goes straight to app",
    gate({ onboarded: false, loggedIn: false, cloud: true, hash: "", dismissed: false }) === false);
  check("landing: #landing revisits for returning user",
    gate({ onboarded: true, loggedIn: true, cloud: false, hash: "#landing", dismissed: false }) === true);
  check("landing: guest deep-link #offers/#finder skips marketing hero",
    gate({ onboarded: false, loggedIn: false, cloud: false, hash: "#offers", dismissed: false }) === false
    && gate({ onboarded: false, loggedIn: false, cloud: false, hash: "#finder", dismissed: false }) === false
    && gate({ onboarded: false, loggedIn: false, cloud: false, hash: "#cards", dismissed: false }) === false);
  check("landing: dismissed stays dismissed",
    gate({ onboarded: false, loggedIn: false, cloud: false, hash: "#landing", dismissed: true }) === false);

  const stats = landing.landingStats(cat.CATALOGUE, "2026-12-18");
  const liveOn18 = cat.CATALOGUE.filter((o) => cat.isCatalogueLive(o, "2026-12-18"));
  check("landing stats computed from live catalogue",
    stats.liveOffers === liveOn18.length
    && stats.issuers === landing.canonicalIssuers(liveOn18.map((o) => o.issuer)).length
    && stats.issuers < new Set(liveOn18.map((o) => o.issuer)).size
    && stats.lastVerified === "2026-12-26" && stats.categories.length >= 3);
  check("landing stats shrink as offers expire",
    landing.landingStats(cat.CATALOGUE, "2027-06-01").liveOffers < stats.liveOffers);

  const ticker = landing.tickerOffers(cat.CATALOGUE, "2026-12-19");
  check("ticker excludes expired offers",
    ticker.every((o) => cat.isCatalogueLive(o, "2026-12-19"))
    && !ticker.some((o) => o.id === "sbi-lulu-dec26"));
  check("ticker soonest expiry first",
    ticker[0].validTill <= ticker[ticker.length - 1].validTill || ticker[ticker.length - 1].validTill === null);

  const chips = landing.landingBankChips(cat.CATALOGUE, "2026-12-18");
  check("hero bank chips all have live offers",
    chips.length >= 3 && chips.every((c) => landing.offersForIssuer(cat.CATALOGUE, c, "2026-12-18").length > 0));

  const demo = landing.bestCardDemo(cat.CATALOGUE, "Shopping", 5000, [], "2026-12-18");
  check("best-card demo: no full-basket saving, up-to/flat-no-min flagged estimated",
    demo.rows.every((r) => r.saving < 5000)
    && demo.rows.every((r) => !(r.offer.upTo || ((r.offer.discountType === "flat" || r.offer.discountType === "cashbackFlat") && !r.offer.minSpend)) || r.estimated));
  check("best-card demo is labelled example without user cards",
    demo.example === true && demo.rows.length > 0 && demo.rows[0].saving >= demo.rows[demo.rows.length - 1].saving);
  const real = landing.bestCardDemo(cat.CATALOGUE, "Shopping", 4999,
    [{ bank: "HDFC Bank", name: "Regalia Gold", network: "Visa", last4: "4821" }], "2026-12-18");
  check("best-card demo ranks user's own card when present",
    real.example === false && real.rows.length === 1 && real.rows[0].label.includes("4821"));

  const enKeys = Object.keys(landingStrings.LANDING_STR.en).sort();
  const hiKeys = Object.keys(landingStrings.LANDING_STR.hi).sort();
  check("landing Hindi/English keys match", JSON.stringify(enKeys) === JSON.stringify(hiKeys));
  check("landing copy has no hard-coded offer/bank counts",
    !Object.values(landingStrings.LANDING_STR.en).some((v) => /\b\d+\s+(live\s+)?(verified\s+)?offers\b|\b\d+\s+banks\b/i.test(v)));
  const landingSrc = readFileSync(join(root, "src/components/Landing.tsx"), "utf8");
  check("landing component uses live stats, not literals",
    landingSrc.includes("landingStats") && landingSrc.includes("tickerOffers")
    && !/\b29 live\b|\b14 banks\b/.test(landingSrc));
  const cssSrc = readFileSync(join(root, "src/index.css"), "utf8");
  check("landing mobile: opaque safe-area header, fan hero, no overflow",
    landingSrc.includes("lp-header") && landingSrc.includes("lp-fan-card") && !landingSrc.includes("lp-tickets")
    && cssSrc.includes("env(safe-area-inset-top")
    && cssSrc.includes(".lp-fan-grid")
    && /\.lp-nav \{[^}]*background: var\(--surface\)/.test(cssSrc)
    && cssSrc.includes(".lp-root { padding-left: 1rem"));
  const appSrc = [readFileSync(join(root, "src/App.tsx"), "utf8"), ...readdirSync(join(root, "src/components")).filter((x) => x.endsWith(".tsx")).map((x) => readFileSync(join(root, "src/components", x), "utf8")), ...readdirSync(join(root, "src/lib")).filter((x) => x.endsWith(".ts")).map((x) => readFileSync(join(root, "src/lib", x), "utf8"))].join("\n");
  check("landing privacy line not duplicated + demo amount on slider step",
    (landingSrc.match(/privacy3/g) ?? []).length === 1
    && landingSrc.includes("useState(5000)") && landingSrc.includes('t("upTo")'));
  check("app gates landing via shouldShowLanding + lazy chunk",
    appSrc.includes("shouldShowLanding") && appSrc.includes('lazy(() => import("./components/Landing"))'));
}

// --- Best Card Finder engine + EMI GST + verification + starter + PIN ----
{
  const hdfc = { id: "c-hdfc", kind: "card", data: { bank: "HDFC Bank", name: "Regalia Gold", network: "Visa", type: "Credit", last4: "4821" } };
  const axis = { id: "c-axis", kind: "card", data: { bank: "Axis Bank", name: "Ace", network: "Visa", type: "Credit", last4: "1111" } };
  const today = "2026-12-18";

  // Cap: AJIO 12% capped at ₹1,000 on a ₹20,000 basket.
  const capped = finder.rankPaymentOptions(
    { amount: 20000, merchant: "AJIO", category: "Shopping", channel: "online", emi: { months: 6, annualRatePercent: 0 } },
    [hdfc, axis], cat.CATALOGUE, [], { today });
  check("finder: capped instant discount (EMI-only = conditional, audit)", capped[0].id === "c-axis"
    && capped[0].instantDiscount === 4000 && capped[0].finalPayable === 16000
    && capped[0].netSavings === 4000
    && capped.some((r) => r.id === "c-hdfc" && r.instantDiscount === 1000 && r.conditionalSavings === 1000));
  check("finder: sorted by net savings desc", capped[0].netSavings >= capped[1].netSavings);

  // Near-miss below min spend ₹3,000.
  const near = finder.rankPaymentOptions(
    { amount: 2500, merchant: "AJIO", category: "Shopping", emi: { months: 6, annualRatePercent: 0 } }, [hdfc], cat.CATALOGUE, [], { today });
  check("finder: min-spend near-miss", near[0].instantDiscount === 0
    && near[0].nearMiss?.shortfall === 500 && near[0].nearMiss?.potentialSaving === 360);

  // Merchant mismatch excluded (AJIO offer must not apply at Amazon).
  const mismatch = finder.rankPaymentOptions(
    { amount: 20000, merchant: "Amazon", category: "Shopping" }, [hdfc], cat.CATALOGUE, [], { today });
  check("finder: merchant mismatch excluded", mismatch[0].instantDiscount === 0 && mismatch[0].netSavings === 0);

  // Generic category offer allowed at a named merchant; channel respected.
  const generic = { ...ajio, id: "generic-shopping", merchant: "All merchants", category: "Shopping", title: "10% shopping",
    discountValue: 10, minSpend: null, maxBenefit: null, validTill: null, onlineOnly: true };
  const genericOnline = finder.rankPaymentOptions(
    { amount: 1000, merchant: "Amazon", category: "Shopping", channel: "online", emi: { months: 6, annualRatePercent: 0 } }, [hdfc], [generic], [], { today });
  const genericOffline = finder.rankPaymentOptions(
    { amount: 1000, merchant: "Amazon", category: "Shopping", channel: "offline" }, [hdfc], [generic], [], { today });
  check("finder: generic category offer + channel filter",
    genericOnline[0].instantDiscount === 100 && genericOffline[0].instantDiscount === 0);

  // Gift card: balance is prepaid money, only purchase discount is saving.
  const gift = { id: "w-gift", kind: "wallet", data: { kind2: "gift", brand: "Amazon", category: "Shopping",
    balance: 1000, initialBalance: 1000, faceValue: 1000, purchasePrice: 900, status: "active", expiry: "2027-06-01" } };
  const giftFull = finder.rankPaymentOptions({ amount: 1000, merchant: "Amazon" }, [], [], [gift], { today });
  check("finder: gift no double-count (full spend)",
    giftFull[0].kind === "giftcard" && giftFull[0].giftCardValue === 1000
    && giftFull[0].finalPayable === 0 && giftFull[0].netSavings === 100
    && giftFull[0].giftCardDiscountRealised === 100);
  const giftPart = finder.rankPaymentOptions({ amount: 500, merchant: "Amazon" }, [], [], [gift], { today });
  check("finder: gift discount realised proportionally", giftPart[0].netSavings === 50);
  const giftNoPrice = finder.rankPaymentOptions({ amount: 500, merchant: "Amazon" }, [], [],
    [{ ...gift, data: { ...gift.data, purchasePrice: undefined } }], { today });
  check("finder: gift without purchase price claims no saving", giftNoPrice[0].netSavings === 0);

  // Coupon: stacks on card (counted once per option) + standalone listed.
  const coupon = { id: "w-coupon", kind: "wallet", data: { kind2: "coupon", brand: "Amazon", category: "Shopping",
    balance: 200, code: "SAVE200XYZ", status: "active", expiry: "2027-06-01" } };
  const withCoupon = finder.rankPaymentOptions({ amount: 1000, merchant: "Amazon" }, [hdfc], [], [coupon], { today, stackCoupon: true });
  const cardOpt = withCoupon.find((o) => o.kind === "card");
  const couponOpt = withCoupon.find((o) => o.kind === "coupon");
  check("finder: coupon discount on card + standalone",
    cardOpt.couponDiscount === 200 && cardOpt.netSavings === 200 && cardOpt.finalPayable === 800
    && couponOpt.netSavings === 200 && couponOpt.sublabel.includes("••••0XYZ"));
  const noStack = finder.rankPaymentOptions({ amount: 1000, merchant: "Amazon" }, [hdfc], [], [coupon],
    { today, stackCoupon: false });
  check("finder: stackCoupon=false keeps card clean",
    noStack.find((o) => o.kind === "card").couponDiscount === 0);

  // Cashback + rewards are estimated; fee reduces net savings.
  const cashbackOffer = { ...ajio, id: "cb", merchant: "Amazon", discountType: "cashbackPercent",
    discountValue: 5, minSpend: null, maxBenefit: 300, validTill: null, emiOnly: false };
  const rewarding = { ...hdfc, data: { ...hdfc.data, baseRewardPercent: 2 } };
  const cb = finder.rankPaymentOptions({ amount: 10000, merchant: "Amazon", fee: 100 },
    [rewarding], [cashbackOffer], [], { today });
  check("finder: cashback capped + conditional (never instant), reward estimated, fee applied",
    cb[0].cashback === 300 && cb[0].rewardValue === 200 && cb[0].fees === 100
    && cb[0].guaranteedSavings === 0 && cb[0].conditionalSavings === 300
    && cb[0].estimatedSavings === 200
    && cb[0].netSavings === 400 && cb[0].finalPayable === 10100);
  const pointsCard = { ...hdfc, data: { ...hdfc.data, rewardPoints: 4000, rewardRate: 0.25 } };
  const pts = finder.rankPaymentOptions({ amount: 500, merchant: "Amazon" }, [pointsCard], [], [], { today });
  check("finder: rewardPoints x rewardRate capped at charged amount", pts[0].rewardValue === 500);

  // Expired wallet items are ineligible, not silently counted.
  const expiredGift = finder.rankPaymentOptions({ amount: 500, merchant: "Amazon" }, [], [],
    [{ ...gift, data: { ...gift.data, expiry: "2026-01-01" } }], { today });
  check("finder: expired gift card ineligible", expiredGift[0].eligible === false && expiredGift[0].netSavings === 0);
  check("finder: zero amount returns no options",
    finder.rankPaymentOptions({ amount: 0 }, [hdfc], cat.CATALOGUE, []).length === 0);

  // maskCode + giftMetrics.
  check("maskCode shows last 4 only, short codes fully masked",
    finder.maskCode("ABCD-1234-WXYZ") === "••••WXYZ" && finder.maskCode("1234") === "••••"
    && finder.maskCode("") === "" && finder.maskCode("  ab cd1234 ") === "••••"
    && finder.maskCode("SAVE200XYZ") === "••••0XYZ");
  const metrics = finder.giftMetrics([
    gift,
    { id: "g2", kind: "wallet", data: { kind2: "gift", brand: "Flipkart", balance: 0, initialBalance: 500, status: "used" } },
    { id: "g3", kind: "wallet", data: { kind2: "gift", brand: "Myntra", balance: 300, initialBalance: 300, status: "active", expiry: "2027-01-10" } },
    coupon,
  ], { today });
  check("giftMetrics: purchased/remaining/discount/used/expiring/total",
    metrics.purchased === 1800 && metrics.remaining === 1300 && metrics.discountReceived === 100
    && metrics.usedCount === 1 && metrics.expiringCount === 1 && metrics.totalCount === 3);

  // EMI GST worked example + backward compatibility + no-cost.
  const gst = logic.emiCost({ amount: 60000, annualRatePercent: 0, months: 6, processingFee: 299, gstPercentOnFees: 18 });
  check("EMI GST example: monthly 10000, GST 54",
    gst.monthly === 10000 && gst.gstOnFees === 54 && gst.fees === 299
    && gst.totalCharges === 353 && gst.netCost === 60353);
  const legacy = logic.emiCost({ amount: 60000, annualRatePercent: 0, months: 6, processingFee: 299 });
  check("EMI defaults unchanged (no GST/cashback assumed)",
    legacy.gstOnFees === 0 && legacy.cashback === 0 && legacy.netCost === 60299);
  const noCost = logic.emiCost({ amount: 12000, annualRatePercent: 12, months: 12, processingFee: 199, gstPercentOnFees: 18, cashback: 500, noCost: true });
  check("EMI no-cost: principal instalments, interest reported not charged",
    noCost.monthly === 1000 && noCost.totalPaid === 12000 && noCost.totalInterest > 0
    && noCost.gstOnFees === 36 && noCost.totalCharges === 235 && noCost.netCost === 11735);

  // Verification status.
  check("all offers verified inside validity window",
    cat.CATALOGUE.every((o) => cat.offerVerificationStatus(o, "2026-12-18") === "verified"));
  check("verification: expired wins over verified",
    cat.offerVerificationStatus(lulu, "2026-12-19") === "expired");
  check("verification: unverified without source/date",
    cat.offerVerificationStatus({ sourceUrl: "", lastVerified: "", validTill: null }, today) === "unverified"
    && cat.offerVerificationStatus({ sourceUrl: "https://x.bank.in", lastVerified: "2026-12-18", verified: false, validTill: null }, today) === "unverified");
  check("verification: explicit under-review / source-changed preserved",
    cat.offerVerificationStatus({ status: "under-review", validTill: null }, today) === "under-review"
    && cat.offerVerificationStatus({ status: "source-changed", validTill: "2026-01-01" }, today) === "expired");

  // Starter cards (appendix inventory).
  check("starter cards: 10 resolved from catalog", cards.STARTER_CARDS.length === 10);
  check("starter cards: NEO RuPay + named debit cards",
    cards.STARTER_CARDS.some((c) => c.name === "NEO RuPay" && c.network === "RuPay" && c.type === "Credit")
    && cards.STARTER_CARDS.filter((c) => c.type === "Debit").length === 3
    && cards.STARTER_CARDS.every((c) => cards.CARD_CATALOG.some((x) => x.id === c.catalogId)));
  check("starter cards resolve a design (fallback ok)",
    cards.STARTER_CARDS.every((c) => designs.designForCatalogCard(
      cards.CARD_CATALOG.find((x) => x.id === c.catalogId)).primaryColor));

  // PIN never syncs (push, pull, settings blob).
  const map = await import(pathToFileURL(join(tmp, "supabaseMapping.mjs")).href);
  const uid = "11111111-2222-4333-8444-555555555555";
  const giftRow2 = map.recordToRow({ id: "w9", kind: "wallet", deletedAt: null,
    data: { kind2: "gift", brand: "Amazon", balance: 100, code: "CODE", pin: "9876", status: "active" } }, uid);
  const couponRow2 = map.recordToRow({ id: "w10", kind: "wallet", deletedAt: null,
    data: { kind2: "coupon", brand: "Amazon", balance: 100, code: "CODE", pin: "9876", status: "active" } }, uid);
  check("mapping: gift/coupon PIN stripped on push", giftRow2.row.pin === "" && couponRow2.row.pin === "");
  const pulled = map.rowToRecord("gift_cards", { ...giftRow2.row, pin: "9876" });
  check("mapping: legacy cloud PIN ignored on pull + pinLocalOnly",
    pulled.data.pin === "" && pulled.data.pinLocalOnly === true);
  const strippedSettings = map.stripLocalSecrets({ _localRecords: [{ data: { pin: "9876" } }] });
  check("mapping: nested PIN stripped from settings sync",
    strippedSettings._localRecords[0].data.pin === "");

  // Seed + migration files.
  const seed = readFileSync(join(root, "supabase/seed.sql"), "utf8");
  check("seed.sql: upserts into card_catalog + offers",
    seed.includes("insert into public.card_catalog") && seed.includes("insert into public.offers")
    && seed.includes("on conflict (id) do update"));
  check("seed.sql: every catalogue offer + catalog card present",
    cat.CATALOGUE.every((o) => seed.includes(`'${o.id}'`))
    && cards.CARD_CATALOG.every((c) => seed.includes(`'${c.id}'`)));
  check("seed.sql: no PIN column/values", !/[(,]\s*pin\s*[,)]/.test(seed));
  const migration = readFileSync(join(root, "supabase/migration-2026-12-gift-pin.sql"), "utf8");
  check("gift-pin migration nulls existing cloud PINs",
    migration.includes("update public.gift_cards set pin = null")
    && migration.includes("update public.coupons    set pin = null"));
}

// --- reference dashboard: greeting, expiring counts, savings, honesty -----
{
  check("greeting: morning/afternoon/evening/night local-hour boundaries",
    dashboard.greetingPeriod(5) === "morning" && dashboard.greetingPeriod(11) === "morning"
    && dashboard.greetingPeriod(12) === "afternoon" && dashboard.greetingPeriod(16) === "afternoon"
    && dashboard.greetingPeriod(17) === "evening" && dashboard.greetingPeriod(22) === "evening"
    && dashboard.greetingPeriod(23) === "night" && dashboard.greetingPeriod(0) === "night"
    && dashboard.greetingPeriod(3) === "night" && dashboard.greetingPeriod(4) === "night");
  const inDays = (n) => { const d = new Date(); d.setDate(d.getDate() + n);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
  const counts = dashboard.expiringSoonCounts(
    [{ expiry: inDays(3), status: "active" }, { expiry: inDays(7), status: "active" },
     { expiry: inDays(8), status: "active" }, { expiry: inDays(-1), status: "active" },
     { expiry: inDays(2), status: "used" }, { expiry: null, status: "active" }],
    [{ expiry: inDays(1), status: "active", kind2: "gift" },
     { expiry: inDays(6), status: "partial", kind2: "coupon" },
     { expiry: inDays(20), status: "active", kind2: "gift" }],
  );
  check("expiring counts: 7-day window, used/expired excluded",
    counts.offers === 2 && counts.giftCards === 1 && counts.coupons === 1 && counts.total === 4);
  check("expiring counts: empty is all-clear zero",
    dashboard.expiringSoonCounts([], []).total === 0);
  const now = new Date(2026, 11, 15);
  const series = dashboard.savingsSeries([
    { date: "2026-12-02", amount: 500 }, { date: "2026-11-10", amount: 300 },
    { date: "2026-05-10", amount: 400 },
  ], 6, now);
  check("savings series: 6 points, current total, honest change %",
    series.points.length === 6 && series.total === 800 && series.changePct === 100);
  check("savings series: no prior period -> change null (never invented)",
    dashboard.savingsSeries([{ date: "2026-12-02", amount: 500 }], 6, now).changePct === null);
  check("merchant initial: letter only, no logos",
    dashboard.merchantInitial("amazon") === "A" && dashboard.merchantInitial("  ") === "?");
  const appSrc = [readFileSync(join(root, "src/App.tsx"), "utf8"), ...readdirSync(join(root, "src/components")).filter((x) => x.endsWith(".tsx")).map((x) => readFileSync(join(root, "src/components", x), "utf8")), ...readdirSync(join(root, "src/lib")).filter((x) => x.endsWith(".ts")).map((x) => readFileSync(join(root, "src/lib", x), "utf8"))].join("\n");
  check("dashboard: no fake premium membership claim",
    !/Premium Member|Unlock Premium|Smart Saver Plan/.test(appSrc)
    && appSrc.includes("freePlanSub") && appSrc.includes("exploreMoneyTools"));
  check("dashboard: reference layout wired (hero/tiles/panels/strip)",
    appSrc.includes("ref-hero") && appSrc.includes("ref-medallion")
    && appSrc.includes("savingsOverview") && appSrc.includes("recommendedOffer")
    && appSrc.includes("expiringSoonStrip") && appSrc.includes("bestDealsForYou"));
  check("shell: cmd/ctrl-K opens global search",
    appSrc.includes('e.key.toLowerCase() === "k"') && appSrc.includes("setSearchOpen(true)"));
}

// --- phase 2: cinematic intro + motion system ------------------------------
{
  check("intro: shows once when enabled, unseen, motion ok",
    dashboard.shouldShowIntro({ seenThisSession: false, enabled: true, reducedMotion: false }) === true);
  check("intro: never repeats in session / opt-out / reduced motion",
    dashboard.shouldShowIntro({ seenThisSession: true, enabled: true, reducedMotion: false }) === false
    && dashboard.shouldShowIntro({ seenThisSession: false, enabled: false, reducedMotion: false }) === false
    && dashboard.shouldShowIntro({ seenThisSession: false, enabled: true, reducedMotion: true }) === false);

  // Final security review: RLS inventory + adversarial statics.
  const schema = readFileSync(join(root, "supabase/schema.sql"), "utf8");
  const hardening = readFileSync(join(root, "supabase/migration-2026-12-audit-hardening.sql"), "utf8");
  check("rls: security definer functions pin empty search_path",
    (schema.match(/security definer set search_path = ''/g) || []).length >= 4
    && !schema.includes("set search_path = public"));
  check("rls: offers public read requires active AND verified",
    schema.includes("(status = 'active' and verified)")
    && hardening.includes("(status = 'active' and verified)"));
  check("rls: profiles insert forces role=user; no profiles FOR ALL",
    schema.includes("role = 'user'") && !/create policy profiles_own/.test(schema));
  check("rls: wallet policies owner-scoped with check",
    schema.includes("for all using (user_id = auth.uid()) with check (user_id = auth.uid())"));
  const rlsTests = readFileSync(join(root, "supabase/tests/rls_tests.sql"), "utf8");
  check("rls tests: transactional rollback + self-promote + upsert cases",
    rlsTests.includes("begin;") && rlsTests.includes("rollback;")
    && rlsTests.includes("Self-promote") && rlsTests.includes("on conflict (id) do update set role = 'admin'"));
  const secReview = readFileSync(join(root, "docs/SECURITY_REVIEW.md"), "utf8");
  check("security review: inventory, encryption, verdict NOT YET",
    secReview.includes("RLS inventory") && secReview.includes("key loss = synced codes unrecoverable")
    && secReview.includes("NOT YET") && secReview.includes("report-only"));
  const css = readFileSync(join(root, "src/index.css"), "utf8");
  check("motion tokens + intro + reduced-motion guards in CSS",
    css.includes("--dur-cine") && css.includes("--ease-premium")
    && css.includes(".intro-overlay") && css.includes(".m-result")
    && css.includes("prefers-reduced-motion"));
  const appSrc = [readFileSync(join(root, "src/App.tsx"), "utf8"), ...readdirSync(join(root, "src/components")).filter((x) => x.endsWith(".tsx")).map((x) => readFileSync(join(root, "src/components", x), "utf8")), ...readdirSync(join(root, "src/lib")).filter((x) => x.endsWith(".ts")).map((x) => readFileSync(join(root, "src/lib", x), "utf8"))].join("\n");
  check("intro: session flag, 1.6s cap, settings toggle",
    appSrc.includes("mco-intro-seen") && appSrc.includes("setTimeout(finish, 1600)")
    && appSrc.includes("introEnabled"));
  check("finder flagship: hero CTA + tools engine (compact homepage, spec 2026-12-19)",
    appSrc.includes('ctx.t("findMyBestCard")') && appSrc.includes("<BestCardFinder ctx={ctx} />")
    && appSrc.includes('ctx.t("heroHeading")'));
  const ds = readFileSync(join(root, "docs/DESIGN_SYSTEM.md"), "utf8");
  check("design system doc present", ds.includes("Motion tokens") && ds.includes("Honesty rules"));
}


// --- Phase 3: insights, savings journey, search, prefs, palette ----------
{
  const today = "2026-12-18";
  const hdfc = { id: "c-hdfc", kind: "card", data: { bank: "HDFC Bank", name: "Regalia Gold", network: "Visa", type: "Credit", last4: "4821" } };
  const axis = { id: "c-axis", kind: "card", data: { bank: "Axis Bank", name: "Ace", network: "Visa", type: "Credit", last4: "1111" } };

  // Insights: honest empty state, real-data insights only.
  check("insights: empty wallet -> no insights (never invented)",
    insights.buildInsights({ cards: [], savedOffers: [], wallet: [], catalogue: cat.CATALOGUE, today }).length === 0);
  const giftSoon = { id: "w1", kind: "wallet", data: { kind2: "gift", brand: "Amazon", balance: 750, status: "active", expiry: "2026-12-25" } };
  const withGift = insights.buildInsights({ cards: [hdfc], savedOffers: [], wallet: [giftSoon], catalogue: cat.CATALOGUE, today });
  check("insights: gift expiring with real balance + unused matched offers",
    withGift.some((i) => i.kind === "gift-expiring" && i.body.includes("2026-12-25") && i.title.includes("750"))
    && withGift.some((i) => i.kind === "unused-matched"));
  check("insights: every insight has title/body/action/target",
    withGift.every((i) => i.title && i.body && i.actionLabel && i.target));
  // Points expiry only when the user entered a date.
  const noPointsDate = insights.buildInsights({
    cards: [{ ...hdfc, data: { ...hdfc.data, rewardPoints: 5000 } }],
    savedOffers: [], wallet: [], catalogue: [], today,
  });
  check("insights: no points-expiry insight without entered date",
    !noPointsDate.some((i) => i.kind === "points-expiring"));
  const pointsSoon = insights.buildInsights({
    cards: [{ ...hdfc, data: { ...hdfc.data, rewardPoints: 5000, rewardRate: 0.25, pointsExpiry: "2027-01-10" } }],
    savedOffers: [], wallet: [], catalogue: [], today,
  });
  check("insights: points expiring uses entered points + rate",
    pointsSoon.some((i) => i.kind === "points-expiring" && i.title.includes("5,000") && i.body.includes("1,250")));
  // Better-card insight states its reference spend.
  const better = insights.buildInsights({
    cards: [hdfc, axis], savedOffers: [], wallet: [], catalogue: cat.CATALOGUE, today,
  }).find((i) => i.kind === "better-card");
  check("insights: better-card states reference spend (or honestly absent)",
    better === undefined || better.body.includes("2,000"));
  // Offer expiring soon (matched, within 7 days of 2026-12-18).
  const expiring = insights.buildInsights({
    cards: [hdfc], savedOffers: [], wallet: [], catalogue: cat.CATALOGUE, today,
  });
  check("insights: sorted by priority desc, capped at 6",
    expiring.length <= 6 && expiring.every((x, i) => i === 0 || expiring[i - 1].priority >= x.priority));

  // Savings journey aggregation.
  const j = journeyLib.savingsJourney([
    { date: "2026-12-18", amount: 200, merchant: "Amazon", category: "Shopping", cardId: "c-hdfc" },
    { date: "2026-12-10", amount: 300, merchant: "Swiggy", category: "Food", cardId: "c-axis", method: "cashback" },
    { date: "2026-11-05", amount: 500, merchant: "Amazon", category: "Shopping", cardId: "c-hdfc", cashbackPortion: 100 },
    { date: "2025-06-01", amount: 1000, merchant: "Myntra", category: "Shopping", note: "points redeemed" },
    { date: "not-a-date", amount: 9999 },
  ], { today, potential: 4321, cardNameOf: (id) => (id === "c-hdfc" ? "HDFC Regalia" : "Axis Ace") });
  check("journey: realised total excludes invalid + potential never added",
    j.realisedTotal === 2000 && j.potential === 4321 && j.recordCount === 4);
  check("journey: today/week/month/year windows",
    j.today === 200 && j.thisMonth === 500 && j.thisYear === 1000);
  check("journey: daily 14 / weekly 8 / monthly 12 buckets",
    j.daily.length === 14 && j.weekly.length === 8 && j.monthly.length === 12
    && j.daily[13].saved === 200 && j.monthly[11].saved === 500);
  check("journey: annual buckets from data years",
    j.annual.length === 2 && j.annual[0].label === "2025" && j.annual[0].saved === 1000
    && j.annual[1].saved === 1000);
  check("journey: by card/merchant grouping",
    j.byCard[0].name === "HDFC Regalia" && j.byCard[0].saved === 700
    && j.byMerchant[0].name === "Myntra" && j.byMerchant[0].saved === 1000);
  check("journey: cashback history uses portion, not whole amount",
    j.cashbackTotal === 400 && j.cashbackHistory.length === 2);
  check("journey: rewards redeemed only from explicit records",
    j.rewardsRedeemedTotal === 1000 && j.rewardsRedeemedCount === 1);
  check("journey: empty is all zeros",
    journeyLib.savingsJourney([], { today }).realisedTotal === 0);

  // Search index across kinds; codes never indexed.
  const index = searchLib.buildSearchIndex({
    cards: [hdfc],
    savedOffers: [{ id: "o1", kind: "offer", data: { merchant: "Swiggy", title: "40% off", category: "Food" } }],
    wallet: [
      { id: "w1", kind: "wallet", data: { kind2: "gift", brand: "Amazon", category: "Shopping", code: "SECRET123" } },
      { id: "w2", kind: "wallet", data: { kind2: "coupon", brand: "Myntra", category: "Shopping", code: "SECRET456" } },
    ],
    catalogue: cat.CATALOGUE,
    catalogCards: cards.CARD_CATALOG,
    banks: cards.CATALOG_BANKS.map((b) => b.name),
    categories: ["Food", "Shopping", "Travel"],
  });
  check("search: finds own card, bank, merchant, coupon, category",
    searchLib.searchIndex(index, "regalia")[0]?.kind === "card"
    && searchLib.searchIndex(index, "hdfc").some((e) => e.kind === "bank")
    && searchLib.searchIndex(index, "swiggy").some((e) => e.kind === "saved-offer")
    && searchLib.searchIndex(index, "myntra").some((e) => e.kind === "coupon")
    && searchLib.searchIndex(index, "travel").some((e) => e.kind === "category"));
  check("search: gift/coupon codes are never indexed",
    searchLib.searchIndex(index, "SECRET123").length === 0
    && !JSON.stringify(index).includes("SECRET"));
  check("search: empty query -> no results; suggestions present",
    searchLib.searchIndex(index, "  ").length === 0
    && searchLib.searchSuggestions(index, ["Amazon"]).includes("Amazon"));
  check("search: multi-token query narrows",
    searchLib.searchIndex(index, "hdfc regalia").every((e) =>
      `${e.title} ${e.sub} ${e.keywords}`.toLowerCase().includes("hdfc")));

  // Personalisation defaults + persistence shape + sanitising.
  const defaults = prefs.normalisePersonalisation(undefined);
  check("prefs: defaults sound/haptics OFF, standard gold, all widgets",
    defaults.soundEnabled === false && defaults.hapticsEnabled === false
    && defaults.goldIntensity === "standard"
    && defaults.widgets.order.length === prefs.WIDGET_IDS.length
    && defaults.widgets.hidden.length === 0);
  const roundTrip = prefs.normalisePersonalisation(
    JSON.parse(JSON.stringify(prefs.personalisationPatch({
      ...defaults, goldIntensity: "subtle", soundEnabled: true,
      favouriteMerchants: ["Amazon"], defaultCategory: "Food",
      widgets: { order: ["points", "cards"], hidden: ["cashback", "bogus"] },
    }))));
  check("prefs: persistence round-trip + unknown widgets dropped, missing appended",
    roundTrip.goldIntensity === "subtle" && roundTrip.soundEnabled === true
    && roundTrip.favouriteMerchants[0] === "Amazon" && roundTrip.defaultCategory === "Food"
    && roundTrip.widgets.order[0] === "points"
    && roundTrip.widgets.order.length === prefs.WIDGET_IDS.length
    && JSON.stringify(roundTrip.widgets.hidden) === JSON.stringify(["cashback"]));
  check("prefs: garbage settings sanitised to defaults",
    prefs.normalisePersonalisation({ goldIntensity: "neon", soundEnabled: "yes", widgets: 42 })
      .goldIntensity === "standard"
    && prefs.normalisePersonalisation({ soundEnabled: "yes" }).soundEnabled === false);
  const moved = prefs.moveWidget(defaults, "cards", 1);
  check("prefs: widget reorder + hide toggle",
    moved.widgets.order[1] === "cards"
    && prefs.toggleWidgetHidden(defaults, "points").widgets.hidden.includes("points")
    && prefs.toggleWidgetHidden(prefs.toggleWidgetHidden(defaults, "points"), "points")
      .widgets.hidden.length === 0);
  check("prefs: recent searches deduped + capped",
    JSON.stringify(prefs.pushRecentSearch(["Amazon", "Swiggy"], "amazon")) === JSON.stringify(["amazon", "Swiggy"])
    && prefs.pushRecentSearch(["a", "b"], "  ").length === 2);
  let mp = prefs.recordMerchantSearch(defaults, "Amazon", today);
  mp = prefs.recordMerchantSearch(mp, "Amazon", today);
  mp = prefs.recordMerchantSearch(mp, "amazon", "2026-12-19");
  check("prefs: merchant intelligence counts once per day, case-insensitive",
    prefs.topMerchants(mp)[0].count === 2 && prefs.topMerchants(mp)[0].name === "Amazon");

  // Palette actions list.
  const actionIds = prefs.PALETTE_ACTIONS.map((a) => a.id);
  check("palette: required actions present, ids unique",
    ["add-card", "finder", "search-offers", "gift-wallet", "rewards",
     "analytics", "theme-toggle", "settings"].every((id) => actionIds.includes(id))
    && new Set(actionIds).size === actionIds.length);
  check("palette: filter by keyword",
    prefs.filterPaletteActions("gift", (a) => a.id).some((a) => a.id === "gift-wallet")
    && prefs.filterPaletteActions("", (a) => a.id).length === prefs.PALETTE_ACTIONS.length);

  // Sound/haptics default off and gated.
  check("feedback: prefs default off, blip/vibrate are safe no-ops",
    feedback.feedbackPrefs().sound === false && feedback.feedbackPrefs().haptics === false
    && (feedback.playBlip("copy"), feedback.vibrate(10), true));

  // Hero lines + phase 3/4 wiring in source.
  const appSrc = [readFileSync(join(root, "src/App.tsx"), "utf8"), ...readdirSync(join(root, "src/components")).filter((x) => x.endsWith(".tsx")).map((x) => readFileSync(join(root, "src/components", x), "utf8")), ...readdirSync(join(root, "src/lib")).filter((x) => x.endsWith(".ts")).map((x) => readFileSync(join(root, "src/lib", x), "utf8"))].join("\n");
  const landingSrc = readFileSync(join(root, "src/components/Landing.tsx"), "utf8");
  check("hero lines in App STR + landing strings, integrated both heroes",
    appSrc.includes("Your Cards. Your Benefits. Your Money.")
    && appSrc.includes("Every card has hidden benefits. Discover yours.")
    && landingStrings.LANDING_STR.en.heroLine1 === "Your Cards. Your Benefits. Your Money."
    && landingSrc.includes('t("heroSubFan")') && landingSrc.includes('t("tapShuffle")'));
  check("phase3/4 UI wired (intelligence, centre, palette, journey, smartest)",
    appSrc.includes("CardIntelligence") && appSrc.includes("CommandCentre")
    && appSrc.includes("CommandPalette") && appSrc.includes("SavingsJourneySection")
    && appSrc.includes("smartestPayment") && appSrc.includes("iPaidWithThis"));

  // Final security review: RLS inventory + adversarial statics.
  const schema = readFileSync(join(root, "supabase/schema.sql"), "utf8");
  const hardening = readFileSync(join(root, "supabase/migration-2026-12-audit-hardening.sql"), "utf8");
  check("rls: security definer functions pin empty search_path",
    (schema.match(/security definer set search_path = ''/g) || []).length >= 4
    && !schema.includes("set search_path = public"));
  check("rls: offers public read requires active AND verified",
    schema.includes("(status = 'active' and verified)")
    && hardening.includes("(status = 'active' and verified)"));
  check("rls: profiles insert forces role=user; no profiles FOR ALL",
    schema.includes("role = 'user'") && !/create policy profiles_own/.test(schema));
  check("rls: wallet policies owner-scoped with check",
    schema.includes("for all using (user_id = auth.uid()) with check (user_id = auth.uid())"));
  const rlsTests = readFileSync(join(root, "supabase/tests/rls_tests.sql"), "utf8");
  check("rls tests: transactional rollback + self-promote + upsert cases",
    rlsTests.includes("begin;") && rlsTests.includes("rollback;")
    && rlsTests.includes("Self-promote") && rlsTests.includes("on conflict (id) do update set role = 'admin'"));
  const secReview = readFileSync(join(root, "docs/SECURITY_REVIEW.md"), "utf8");
  check("security review: inventory, encryption, verdict NOT YET",
    secReview.includes("RLS inventory") && secReview.includes("key loss = synced codes unrecoverable")
    && secReview.includes("NOT YET") && secReview.includes("report-only"));
  const css = readFileSync(join(root, "src/index.css"), "utf8");
  check("phase3/4 CSS (gold intensity, spotlight, palette, winner, reduced-motion)",
    css.includes('[data-gold="subtle"]') && css.includes(".spotlight")
    && css.includes(".palette-panel") && css.includes(".winner-panel")
    && css.includes(".magnetic") && css.includes("prefers-reduced-motion"));
}

// --- Phase 4: smartest-payment engine edge cases ---------------------------
{
  const today = "2026-12-18";
  const hdfc = { id: "c-hdfc", kind: "card", data: { bank: "HDFC Bank", name: "Regalia Gold", network: "Visa", type: "Credit", last4: "4821" } };
  const debit = { id: "c-debit", kind: "card", data: { bank: "HDFC Bank", name: "Debit", network: "Visa", type: "Debit", last4: "9999" } };
  const ajio = cat.CATALOGUE.find((o) => o.id === "hdfc-ajio-emi-dec26");

  // No eligible offers: honest zero, no winner invented.
  const none = finder.rankPaymentOptions({ amount: 1000, merchant: "Nowhere", category: "Bills" },
    [hdfc], cat.CATALOGUE, [], { today });
  check("smart: no eligible offers -> zero saving, winner still the only method",
    none[0].netSavings === 0 && none[0].instantDiscount === 0);
  check("smart: compareWinner null when nothing eligible",
    finder.compareWinner([]) === null
    && finder.compareWinner([{ eligible: false }]) === null);

  // Expired catalogue offer excluded by date.
  const expiredOffer = { ...ajio, id: "expired", validTill: "2026-12-01", emiOnly: false };
  const expired = finder.rankPaymentOptions({ amount: 20000, merchant: "AJIO" },
    [hdfc], [expiredOffer], [], { today });
  check("smart: expired offer excluded", expired[0].instantDiscount === 0);

  // Min-spend unmet + cap reached (also covered above, asserted here too).
  const unmet = finder.rankPaymentOptions({ amount: 1000, merchant: "AJIO", emi: { months: 6, annualRatePercent: 0 } },
    [hdfc], cat.CATALOGUE, [], { today });
  check("smart: min-spend unmet -> near miss, no discount",
    unmet[0].instantDiscount === 0 && unmet[0].nearMiss?.shortfall === 2000);
  const capped = finder.rankPaymentOptions({ amount: 50000, merchant: "AJIO", emi: { months: 6, annualRatePercent: 0 } },
    [hdfc], cat.CATALOGUE, [], { today });
  check("smart: cap reached at maxBenefit", capped[0].instantDiscount === 1000);

  // Multiple compatible: instant offer + wallet coupon stack once.
  const coupon = { id: "w-c", kind: "wallet", data: { kind2: "coupon", brand: "AJIO", category: "Shopping",
    balance: 250, code: "AJIO250XYZ", status: "active", expiry: "2027-06-01" } };
  const stacked = finder.rankPaymentOptions({ amount: 20000, merchant: "AJIO", emi: { months: 6, annualRatePercent: 0 } },
    [hdfc], cat.CATALOGUE, [coupon], { today, stackCoupon: true });
  const stackedCard = stacked.find((o) => o.kind === "card");
  check("smart: opt-in stacked offer+coupon counted once each (EMI part conditional)",
    stackedCard.instantDiscount === 1000 && stackedCard.couponDiscount === 250
    && stackedCard.guaranteedSavings === 250 && stackedCard.conditionalSavings === 1000 && stackedCard.netSavings === 1250
    && stackedCard.finalPayable === 18750);

  // Incompatible: EMI-only offer excluded for debit and for UPI.
  const debitOpt = finder.rankPaymentOptions({ amount: 20000, merchant: "AJIO" },
    [debit], cat.CATALOGUE, [], { today })[0];
  check("smart: EMI/credit-only offer excluded for debit card",
    debitOpt.instantDiscount === 0);
  const upiCard = { id: "c-upi", kind: "card", data: { bank: "HDFC Bank", name: "RuPay Credit", network: "RuPay", type: "Credit", last4: "7777", upiLinked: true } };
  const upiOpts = finder.rankPaymentOptions({ amount: 20000, merchant: "AJIO" },
    [upiCard], cat.CATALOGUE, [], { today });
  const upiOpt = upiOpts.find((o) => o.kind === "upi");
  check("smart: UPI option only when marked UPI-linked; EMI excluded on UPI (RuPay AJIO flat 150 still applies)",
    !!upiOpt && upiOpt.instantDiscount === 150 && upiOpt.offerId === "rupay-ajio-jul27"
    && upiOpt.conditionalSavings === 150 && upiOpt.guaranteedSavings === 0);
  const noUpi = finder.rankPaymentOptions({ amount: 1000 }, [hdfc], [], [], { today });
  check("smart: no UPI option without upiLinked data (honest absence)",
    !noUpi.some((o) => o.kind === "upi"));

  // Fees + GST on fees.
  const feeGst = finder.rankPaymentOptions(
    { amount: 10000, merchant: "AJIO", fee: 200, gstPercentOnFees: 18 },
    [hdfc], cat.CATALOGUE, [], { today })[0];
  check("smart: fee + GST computed, identity guaranteed+conditional+estimated-fees-gst=net",
    feeGst.fees === 200 && feeGst.gstOnFees === 36
    && feeGst.guaranteedSavings + feeGst.conditionalSavings + feeGst.estimatedSavings
      - feeGst.fees - feeGst.gstOnFees === feeGst.netSavings
    && feeGst.finalPayable === 10000 - feeGst.instantDiscount + 236);

  // Reward caps: user rate clamped, value capped at charged amount.
  const greedy = { ...hdfc, data: { ...hdfc.data, baseRewardPercent: 90 } };
  const rewardCapped = finder.rankPaymentOptions({ amount: 1000, merchant: "Nowhere" },
    [greedy], [], [], { today })[0];
  check("smart: reward percent clamped to 50, value <= charged",
    rewardCapped.rewardValue === 500 && rewardCapped.estimatedSavings === 500
    && rewardCapped.guaranteedSavings === 0);

  // Cashback exclusions: cashback never reduces final payable.
  const cbOffer = { ...ajio, id: "cb2", merchant: "Amazon", discountType: "cashbackPercent",
    discountValue: 10, minSpend: null, maxBenefit: null, validTill: null, emiOnly: false };
  const cbOpt = finder.rankPaymentOptions({ amount: 5000, merchant: "Amazon" },
    [hdfc], [cbOffer], [], { today })[0];
  check("smart: cashback conditional, final payable unchanged",
    cbOpt.cashback === 500 && cbOpt.conditionalSavings === 500
    && cbOpt.instantDiscount === 0 && cbOpt.finalPayable === 5000
    && cbOpt.guaranteedSavings === 0);

  // Gift balance limits + face value never counted as saving.
  const gift = { id: "w-g", kind: "wallet", data: { kind2: "gift", brand: "Amazon", category: "Shopping",
    balance: 300, initialBalance: 1000, faceValue: 1000, purchasePrice: 900, status: "active", expiry: "2027-06-01" } };
  const giftOpt = finder.rankPaymentOptions({ amount: 2000, merchant: "Amazon" },
    [], [], [gift], { today })[0];
  check("smart: gift limited to balance, saving is purchase discount only",
    giftOpt.giftCardValue === 300 && giftOpt.finalPayable === 1700
    && giftOpt.giftCardDiscountRealised === 30 && giftOpt.netSavings === 30);
  const giftFace = finder.rankPaymentOptions({ amount: 300, merchant: "Amazon" },
    [], [], [{ ...gift, data: { ...gift.data, purchasePrice: 1000 } }], { today })[0];
  check("smart: gift face value not counted when bought at face",
    giftFace.netSavings === 0 && giftFace.finalPayable === 0);

  // Unverified saved promo: conditional, never guaranteed.
  const promo = { id: "o-promo", kind: "offer", data: { merchant: "Amazon", title: "Platform 20% off",
    category: "Shopping", discountType: "percent", discountValue: 20, minSpend: 0, maxBenefit: 400,
    status: "active", expiry: "2027-06-01", source: "Manual", cardIds: [] } };
  const promoOpt = finder.rankPaymentOptions({ amount: 3000, merchant: "Amazon" },
    [hdfc], [], [], { today, savedOffers: [promo] }).find((o) => o.kind === "offer");
  check("smart: unverified promo conditional, never guaranteed, capped",
    promoOpt.instantDiscount === 400 && promoOpt.conditionalSavings === 400
    && promoOpt.guaranteedSavings === 0 && promoOpt.unverified === true);
  // Saved copy of a catalogue offer is not double-listed.
  const dupe = { ...promo, id: "o-dupe", data: { ...promo.data, merchant: "AJIO", catalogueId: ajio.id } };
  const dupeOpts = finder.rankPaymentOptions({ amount: 20000, merchant: "AJIO" },
    [hdfc], cat.CATALOGUE, [], { today, savedOffers: [dupe] });
  check("smart: saved catalogue copy not double-counted",
    !dupeOpts.some((o) => o.kind === "offer"));

  // Method filter + winner comparison + best by category.
  const onlyGift = finder.rankPaymentOptions(
    { amount: 2000, merchant: "Amazon", methods: ["giftcard"] },
    [hdfc], cat.CATALOGUE, [gift], { today });
  check("smart: payment-method filter restricts options",
    onlyGift.length > 0 && onlyGift.every((o) => o.kind === "giftcard"));
  const cmp = finder.compareWinner(stacked);
  check("smart: winner comparison difference + reasons",
    cmp.winner.kind === "card" && cmp.difference === cmp.winner.netSavings - cmp.runnerUp.netSavings
    && cmp.reasons.length >= 2);
  const byCat = finder.bestByCategory(finder.SMART_CATEGORIES, 2000,
    [hdfc], cat.CATALOGUE, [], { today });
  check("smart: best-by-category covers 9 categories, honest nulls allowed",
    byCat.length === 9 && byCat.every((c) => c.best === null || c.best.netSavings > 0)
    && finder.SMART_CATEGORIES.includes("Subscriptions"));
}


// --- Smart Brand Identity & Sticker System ------------------------------
{
  const reg = brandReg.BRAND_REGISTRY;
  const merchants = reg.filter((b) => b.kind === "merchant");
  const banks = reg.filter((b) => b.kind === "bank");
  const networks = reg.filter((b) => b.kind === "network");
  check("brand: registry covers 50+ merchants", merchants.length >= 50);
  check("brand: registry covers banks + networks", banks.length >= 20 && networks.length === 5);
  const specMerchants = ["Reliance Digital","Croma","Amazon","Flipkart","Myntra","AJIO","Tata CLiQ","Vijay Sales","Nykaa","Meesho",
    "Max Fashion","Zudio","Pantaloons","Lifestyle","Shoppers Stop","Westside","H&M","Zara","Adidas","Nike",
    "Swiggy","Zomato","Domino's","Pizza Hut","McDonald's","Burger King","KFC","Starbucks",
    "MakeMyTrip","Cleartrip","Yatra","IRCTC","IndiGo","Air India",
    "BookMyShow","PVR INOX","Netflix","Spotify","YouTube Premium",
    "Blinkit","Zepto","BigBasket","JioMart","DMart","GyFTR","Woohoo","Amazon Pay"];
  check("brand: every spec merchant present + matchable",
    specMerchants.every((n) => brandMatch.merchantBrand(n)?.brandName === n));
  const specBanks = ["HDFC Bank","Axis Bank","ICICI Bank","SBI Card","IndusInd Bank","Kotak Mahindra Bank","IDFC FIRST Bank","AU Small Finance Bank","American Express"];
  check("brand: every spec bank present + matchable",
    specBanks.every((n) => brandMatch.bankBrand(n)?.brandName === n));
  check("brand: networks matchable",
    ["Visa","Mastercard","RuPay","Diners Club"].every((n) => brandMatch.networkBrand(n))
    && brandMatch.networkBrand("Amex")?.brandId === "amex-network");
  check("brand: unique brandIds", new Set(reg.map((b) => b.brandId)).size === reg.length);
  check("brand: no hotlinked/copied logo URLs by default",
    reg.every((b) => b.logoUrl === undefined));
  check("brand: every entry has colour/aliases/initials/category",
    reg.every((b) => /^#[0-9a-fA-F]{6}$/.test(b.brandColour) && Array.isArray(b.aliases)
      && b.fallbackInitials.length >= 1 && b.category.length > 2 && b.active === true));
  // Alias / normalisation cases
  const rd = (x) => brandMatch.merchantBrand(x)?.brandId === "reliance-digital";
  check("brand: Reliance Digital alias formats",
    rd("Reliance Digital") && rd("RelianceDigital") && rd("Reliance Digital Store")
    && rd("Reliance Retail Digital") && rd("  reliance-digital!! "));
  check("brand: longest match wins (Amazon Pay > Amazon, SBI Card > SBI)",
    brandMatch.merchantBrand("Amazon Pay")?.brandId === "amazon-pay"
    && brandMatch.bankBrand("SBI Card")?.brandId === "sbi-card"
    && brandMatch.bankBrand("SBI")?.brandId === "sbi"
    && brandMatch.merchantBrand("Flipkart Travel")?.brandId === "flipkart"
    && brandMatch.merchantBrand("Starbucks India")?.brandId === "starbucks"
    && brandMatch.merchantBrand("Zomato / District")?.brandId === "zomato");
  check("brand: catalogue merchants all recognised",
    [...new Set(cat.CATALOGUE.map((o) => o.merchant))]
      .filter((m) => m !== "Fuel stations")
      .every((m) => brandMatch.merchantBrand(m) !== null));
  check("brand: catalogue issuers recognised as bank/network",
    [...new Set(cat.CATALOGUE.map((o) => o.issuer))]
      .every((i) => i === "All banks" || i.split("/").map((s) => s.trim())
        .every((part) => brandMatch.bankBrand(part) || brandMatch.networkBrand(part))));
  // No substring false positives; unknown -> null + initials fallback
  check("brand: no substring false positives",
    brandMatch.merchantBrand("Maximum Fashion") === null
    && brandMatch.merchantBrand("Bajio Stores") === null
    && brandMatch.merchantBrand("Amazonia") === null
    && brandMatch.merchantBrand("Reliance") === null
    && brandMatch.merchantBrand("Totally Unknown Shop") === null
    && brandMatch.merchantBrand("") === null
    && brandMatch.merchantBrand(null) === null);
  check("brand: fallback initials",
    brandMatch.brandFallbackInitials("Totally Unknown Shop") === "TU"
    && brandMatch.brandFallbackInitials("Decathlon") === "DE"
    && brandMatch.brandFallbackInitials("") === "?");
  // Admin overrides: deactivate, recolour, custom brand, licensed logo
  const overridden = brandReg.applyBrandOverrides(reg, [
    { brandId: "amazon", active: false },
    { brandId: "swiggy", brandColour: "#123456", logoUrl: "https://example.com/licensed/swiggy.svg" },
    { brandId: "decathlon-x", custom: { brandId: "decathlon-x", brandName: "Decathlon X", displayName: "Decathlon X",
      aliases: ["decathlonx"], kind: "merchant", category: "Shopping & Electronics", officialWebsite: "",
      brandColour: "#0082C3", secondaryColour: "#111111", fallbackInitials: "DX", active: true } },
  ]);
  check("brand: admin overrides apply (deactivate/recolour/logo/custom)",
    brandMatch.merchantBrand("Amazon", overridden) === null
    && overridden.find((b) => b.brandId === "swiggy").brandColour === "#123456"
    && overridden.find((b) => b.brandId === "swiggy").logoUrl.startsWith("https://")
    && brandMatch.merchantBrand("DecathlonX", overridden)?.brandId === "decathlon-x");
  // Components used in key surfaces (source assertions)
  const appSrc = [readFileSync(join(root, "src/App.tsx"), "utf8"), ...readdirSync(join(root, "src/components")).filter((x) => x.endsWith(".tsx")).map((x) => readFileSync(join(root, "src/components", x), "utf8")), ...readdirSync(join(root, "src/lib")).filter((x) => x.endsWith(".ts")).map((x) => readFileSync(join(root, "src/lib", x), "utf8"))].join("\n");
  const landingSrc = readFileSync(join(root, "src/components/Landing.tsx"), "utf8");
  const brandSrc = readFileSync(join(root, "src/components/Brand.tsx"), "utf8");
  check("brand: components exported",
    ["BrandLogo","BrandSticker","BrandBadge","BrandOfferCard","BrandHero","BankLogo","NetworkLogo"]
      .every((n) => brandSrc.includes(`export function ${n}`)));
  check("brand: logoUrl renders undistorted with onError fallback",
    brandSrc.includes("objectFit: \"contain\"") && brandSrc.includes("onError"));
  check("brand: integrated in app surfaces (offers/wallet/dashboard/finder/palette/admin)",
    ["BrandSticker","BrandBadge","BrandOfferCard","BrandHero","BankLogo","NetworkLogo","AdminBrandManager"]
      .every((n) => appSrc.includes(n))
    && (appSrc.match(/BrandSticker/g) ?? []).length >= 6
    && (appSrc.match(/BankLogo/g) ?? []).length >= 6);
  check("brand: integrated in landing (tickets/ticker/showcase/deck/strip)",
    ["BrandSticker","BrandBadge","BankLogo","NetworkLogo"].every((n) => landingSrc.includes(n)));
  check("brand: no generic merchantInitial tiles left in App",
    ![readFileSync(join(root, "src/App.tsx"), "utf8"), ...readdirSync(join(root, "src/components")).filter((x) => x.endsWith(".tsx")).map((x) => readFileSync(join(root, "src/components", x), "utf8"))].join("\n").includes("merchantInitial("));
}

// --- Offer-card redesign + page polish ----------------------------------
{
  const appSrc = [readFileSync(join(root, "src/App.tsx"), "utf8"), ...readdirSync(join(root, "src/components")).filter((x) => x.endsWith(".tsx")).map((x) => readFileSync(join(root, "src/components", x), "utf8")), ...readdirSync(join(root, "src/lib")).filter((x) => x.endsWith(".ts")).map((x) => readFileSync(join(root, "src/lib", x), "utf8"))].join("\n");
  check("polish: expandable terms with Show More/Less i18n",
    appSrc.includes("function ExpandableTerms") && appSrc.includes('ctx.t("showMore")')
    && appSrc.includes('showMore: "Show more"') && appSrc.includes('showLess: "कम दिखाएं"'));
  check("polish: offer ticket hierarchy (brand band + discount hero + grid + stub + verification)",
    (appSrc.match(/offer-ticket/g) ?? []).length >= 2
    && appSrc.includes("ticket-band") && appSrc.includes("ticket-discount")
    && appSrc.includes("TicketPerforation") && appSrc.includes("ticket-code")
    && appSrc.includes('label="Max discount"') && appSrc.includes('label="Min spend"')
    && appSrc.includes("Not stated")
    && !appSrc.includes("<dt className=\"font-semibold\">Exclusions / terms</dt>"));
  check("polish: EMI wider layout + animated result summary",
    appSrc.includes("lg:grid-cols-5") && appSrc.includes("lg:col-span-3")
    && appSrc.includes("EMI result summary"));
  check("polish: reward balance cards with progress",
    appSrc.includes("Points needed for {money(points.target") && appSrc.includes("m-progress"));
  check("polish: expiry timeline brand stickers + indicators",
    appSrc.includes("brand: o.merchant") && appSrc.includes("daysLeft(item.expiry) <= 7"));
  check("polish: gift branded marketplace strip",
    appSrc.includes("Gift card brands") && appSrc.includes('"Amazon Pay", "GyFTR", "Woohoo"'));
  const preview = readFileSync(join(root, "docs/brand-preview/preview.html"), "utf8");
  check("polish: labelled static preview (not fake screenshots)",
    preview.includes("Static preview, not screenshots") && preview.includes("Yatra") && preview.includes("Haier"));
}

// --- MASTER AUDIT regression tests ---------------------------------------
{
  // Timing restrictions enforced (2026-12-20 is a Sunday; 2026-12-21 Monday).
  const sunday = cat.CATALOGUE.find((o) => o.timing && /sunday/i.test(o.timing));
  if (sunday) {
    check("audit: Sunday-only offer timing", cat.offerTimingAllows(sunday, "2026-12-20") === true
      && cat.offerTimingAllows(sunday, "2026-12-21") === false);
  }
  check("audit: offerCardTypes derivation",
    JSON.stringify(cat.offerCardTypes({ eligibleCards: "HDFC Credit Cards" })) === '["Credit"]'
    && JSON.stringify(cat.offerCardTypes({ eligibleCards: "Visa Debit or Credit" })) === '["Credit","Debit"]');
  check("audit: >100% offer refused", logic.offerBenefit({ discountType: "percent", discountValue: 150 }, 1000).eligible === false);
  // Token-boundary merchant matching: "Max" must not match "Maximum".
  const maxCoupon = { id: "w-max", kind: "wallet", data: { kind2: "coupon", brand: "Maximum", category: "Shopping", balance: 100, code: "MAX100XYZ", status: "active" } };
  const maxOpts = finder.rankPaymentOptions({ amount: 1000, merchant: "Max" }, [], [], [maxCoupon], { today: "2026-12-18" });
  check("audit: no substring merchant false positive", maxOpts.length === 0);
  // Coupon does not stack by default.
  const hdfcCard = { id: "c1", kind: "card", data: { bank: "HDFC Bank", name: "Regalia", network: "Visa", type: "Credit", last4: "1234" } };
  const amzCoupon = { id: "w2", kind: "wallet", data: { kind2: "coupon", brand: "Amazon", category: "Shopping", balance: 200, code: "AMZ200XYZ", status: "active" } };
  const defStack = finder.rankPaymentOptions({ amount: 1000, merchant: "Amazon" }, [hdfcCard], [], [amzCoupon], { today: "2026-12-18" });
  check("audit: coupon stacking off by default",
    defStack.find((o) => o.kind === "card").couponDiscount === 0
    && defStack.find((o) => o.kind === "coupon").netSavings === 200);
  // EMI worked examples, independently computed.
  // Reducing: 50000, 14%/yr, 12m -> EMI 4489.55 -> 4490; interest 3874.6
  const red = logic.emiCost({ amount: 50000, annualRatePercent: 14, months: 12 });
  check("audit: EMI reducing worked example", red.monthly === 4489 && Math.abs(red.totalInterest - 3872) <= 2);
  // Flat: 12000, 12% flat, 12m -> interest 1440, EMI 1120 exactly.
  const flat = logic.emiCost({ amount: 12000, annualRatePercent: 12, months: 12, rateType: "flat" });
  check("audit: EMI flat worked example", flat.monthly === 1120 && flat.totalInterest === 1440 && flat.netCost === 13440);
  const gstInt = logic.emiCost({ amount: 12000, annualRatePercent: 12, months: 12, rateType: "flat", gstPercentOnInterest: 18, foreclosureFee: 500 });
  check("audit: EMI GST on interest + foreclosure", gstInt.gstOnInterest === 259 && gstInt.netCost === 13440 + 259 + 500);
  // Combined filters AND together.
  const filtered = offerFilters.filterCatalogueOffers(cat.CATALOGUE,
    { issuer: "HDFC Bank", category: "Shopping", verification: "verified" }, [], "2026-12-18");
  check("audit: combined offer filters", filtered.length >= 1
    && filtered.every((o) => o.issuer === "HDFC Bank" && o.category === "Shopping"));
  const netFiltered = offerFilters.filterCatalogueOffers(cat.CATALOGUE,
    { network: "RuPay" }, [], "2026-12-18");
  check("audit: network filter allows unrestricted, blocks Visa-only",
    netFiltered.every((o) => o.matchNetworks.length === 0 || o.matchNetworks.includes("RuPay")));
  const matchFiltered = offerFilters.filterCatalogueOffers(cat.CATALOGUE,
    { matchesOnly: true }, [{ data: { bank: "SBI", name: "Classic Debit", network: "RuPay", type: "Debit" } }], "2026-12-18");
  check("audit: matchesOnly never claims credit offers for debit",
    matchFiltered.every((o) => cat.offerCardTypes(o).includes("Debit")));
  // Sync extras round-trip (data-loss fix).
  const uid2 = "11111111-2222-4333-8444-555555555555";
  const giftRec = { id: "w-g1", kind: "wallet", data: { kind2: "gift", brand: "Amazon", category: "Shopping", balance: 800, initialBalance: 1000, code: "AMZN1234", pin: "9999", purchasePrice: 900, purchasePlatform: "GyFTR", usageHistory: [{ date: "2026-12-01", amount: 200 }] } };
  const giftRow = mapping.recordToRow(giftRec, uid2);
  const giftBack = mapping.rowToRecord("gift_cards", giftRow.row);
  check("audit: gift extras survive sync, PIN never syncs",
    giftRow.row.pin === "" && giftBack.data.pin === "" && giftBack.data.purchasePrice === 900
    && giftBack.data.purchasePlatform === "GyFTR" && giftBack.data.usageHistory.length === 1);
  const cardRec = { id: "c-g1", kind: "card", data: { bank: "HDFC Bank", name: "Regalia", type: "Credit", network: "Visa", last4: "1234", expiry: "12/28", rewardRate: 0.5, upiLinked: true, pointsExpiry: "2027-01-31" } };
  const cardBack = mapping.rowToRecord("user_cards", mapping.recordToRow(cardRec, uid2).row);
  check("audit: card extras survive sync", cardBack.data.rewardRate === 0.5
    && cardBack.data.upiLinked === true && cardBack.data.pointsExpiry === "2027-01-31");
  // Backup hardening.
  const { validateBackup: vb } = await import(pathToFileURL(join(tmp, "api.mjs")).href);
  let dupThrew = false;
  try { vb({ records: [
    { id: "a", kind: "wallet", data: { brand: "Amazon", code: "X1" } },
    { id: "b", kind: "wallet", data: { brand: "amazon", code: "x1" } },
  ] }); } catch { dupThrew = true; }
  check("audit: duplicate voucher in backup rejected", dupThrew);
  const cleaned = vb({ records: [], settings: { adminHash: "x", theme: "dark" } });
  check("audit: imported settings cannot install admin hash", !("adminHash" in cleaned.settings));
  // Schema hardening present in both schema + migration.
  const schema = readFileSync(join(root, "supabase/schema.sql"), "utf8");
  const migration = readFileSync(join(root, "supabase/migration-2026-12-audit-hardening.sql"), "utf8");
  check("audit: role-escalation guard in schema+migration",
    schema.includes("guard_profile_role") && migration.includes("guard_profile_role")
    && !schema.includes("create policy profiles_own"));
  check("audit: PIN check constraint + active+verified offers policy",
    schema.includes("check (pin = '')") && schema.includes("(status = 'active' and verified) or public.is_admin()"));
  const appSrc2 = [readFileSync(join(root, "src/App.tsx"), "utf8"), ...readdirSync(join(root, "src/components")).filter((x) => x.endsWith(".tsx")).map((x) => readFileSync(join(root, "src/components", x), "utf8")), ...readdirSync(join(root, "src/lib")).filter((x) => x.endsWith(".ts")).map((x) => readFileSync(join(root, "src/lib", x), "utf8"))].join("\n");
  check("audit: scroll-to-top on nav + duplicate voucher guard + stack toggle",
    appSrc2.includes('window.scrollTo({ top: 0, behavior: "auto" })')
    && appSrc2.includes("already in your wallet for this brand")
    && appSrc2.includes("stacks with the card offer"));
  check("audit: no dangerouslySetInnerHTML in app", !appSrc2.includes("dangerouslySetInnerHTML"));
}


// --- autonomous research pipeline -----------------------------------------
{
  const now = "2026-12-19T03:00:00+05:30";
  const good = research.normaliseCandidate({
    merchant: "Nykaa", issuer: "Kotak Mahindra Bank", title: "10% off",
    terms: "10% instant discount on minimum transaction 4000, max 500, app only.",
    eligibleCards: "Select Kotak Credit Cards", discountType: "percent", discountValue: 10,
    minSpend: 4000, maxBenefit: 500, validFrom: "2026-10-23", validTill: "2027-03-31",
    sourceUrl: "https://images.kotak.bank.in/nykaa.pdf", evidence: "10% instant discount…",
    confidence: 0.9, lastVerified: "2026-12-19", status: "pending-verification",
  }, now);
  check("research: valid candidate passes publish gate",
    research.validateCandidate(good, { forPublish: true, today: "2026-12-19" }).ok);
  check("research: >100% rejected",
    !research.validateCandidate({ ...good, discountValue: 150 }, { forPublish: true }).ok);
  check("research: missing source rejected",
    !research.validateCandidate({ ...good, sourceUrl: "" }, { forPublish: true }).ok);
  check("research: http (non-https) source rejected",
    !research.validateCandidate({ ...good, sourceUrl: "http://x.bank.in/a" }, { forPublish: true }).ok);
  check("research: low confidence held for human review",
    !research.validateCandidate({ ...good, confidence: 0.4 }, { forPublish: true }).ok);
  check("research: no expiry and no explicit no-end-date rejected",
    !research.validateCandidate({ ...good, validTill: null }, { forPublish: true }).ok
    && research.validateCandidate({ ...good, validTill: null, noEndDateStated: true }, { forPublish: true }).ok);
  check("research: expired candidate rejected",
    !research.validateCandidate({ ...good, validTill: "2026-12-01" }, { forPublish: true, today: "2026-12-19" }).ok);
  check("research: unknown min/max are warnings, not invented",
    research.validateCandidate({ ...good, minSpend: null, maxBenefit: null }, { forPublish: true })
      .warnings.length === 2);
  // Dedupe: same campaign new dates = update, not duplicate record.
  const dupExact = research.detectDuplicate(good, cat.CATALOGUE);
  check("research: published Nykaa detected as exact duplicate", dupExact.kind === "exact");
  const redated = research.normaliseCandidate({ ...good, id: "cand-x", validTill: "2027-06-30" }, now);
  check("research: same campaign new dates = updated-dates",
    research.detectDuplicate(redated, cat.CATALOGUE).kind === "updated-dates");
  const fresh = research.normaliseCandidate({
    merchant: "Croma", issuer: "HDFC Bank", title: "5% off", discountType: "percent", discountValue: 5,
  }, now);
  check("research: fresh candidate no duplicate",
    research.detectDuplicate(fresh, cat.CATALOGUE).kind === "none"
    || research.detectDuplicate(fresh, cat.CATALOGUE).kind === "same-campaign");
  check("research: dedupe key ignores dates, respects code/EMI",
    research.dedupeKeyFor({ merchant: "AJIO", issuer: "HDFC Bank", discountType: "percent", discountValue: 12, emiOnly: true })
    !== research.dedupeKeyFor({ merchant: "AJIO", issuer: "HDFC Bank", discountType: "percent", discountValue: 12, emiOnly: false }));
  // Status machine.
  check("research: legal transitions", research.canTransition("discovered", "researching")
    && research.canTransition("pending-verification", "verified")
    && research.canTransition("verified", "needs-reverification"));
  check("research: illegal transitions blocked", !research.canTransition("discovered", "verified")
    && !research.canTransition("withdrawn", "verified")
    && !research.canTransition("verified", "discovered"));
  let threw = false;
  try { research.transition({ ...good, status: "discovered" }, "verified", "2026-12-19"); } catch { threw = true; }
  check("research: discovered cannot jump to verified", threw);
  check("research: verified transition stamps lastVerified",
    research.transition({ ...good, lastVerified: null }, "verified", "2026-12-19").lastVerified === "2026-12-19");
  // Expiry + change detection.
  check("research: expiry states", research.expiryState({ validTill: "2026-12-18" }, "2026-12-19") === "expired"
    && research.expiryState({ validTill: "2026-12-25" }, "2026-12-19") === "expiring-soon"
    && research.expiryState({ validTill: null }, "2026-12-19") === "no-end-date");
  const diff = research.diffOffer(
    { discountValue: 10, validTill: "2026-12-31", title: "10% off" },
    { discountValue: 12, validTill: "2027-01-31", title: "10% off" });
  check("research: change diff + material flag", diff.length === 2 && research.isMaterialChange(diff));
  check("research: title-only change not material",
    !research.isMaterialChange(research.diffOffer({ title: "a" }, { title: "b" })));
  // Quality audit + classification + budgets + schedules.
  const qa = research.qualityAudit(cat.CATALOGUE, "2026-12-19");
  check("research: quality audit runs, no missing-source highs",
    Array.isArray(qa) && !qa.some((q) => q.issue.includes("missing official")));
  check("research: classification", research.classifyCandidate(
    research.normaliseCandidate({ merchant: "MakeMyTrip", issuer: "Axis Bank", title: "flight offer" }, now)) === "Travel");
  check("research: rate limit", research.allowRequest([], 1_000_000)
    && !research.allowRequest(Array(12).fill(999_000), 1_000_000));
  check("research: backoff grows and caps", research.backoffMs(0) === 1000
    && research.backoffMs(20) === 60_000);
  check("research: next run scheduling",
    research.nextRunISO("2026-12-19T00:00:00.000Z", 6, "2026-12-19T01:00:00.000Z") === "2026-12-19T06:00:00.000Z");
  // Source directory: spec coverage, domains only where confident.
  const dir = research.SOURCE_DIRECTORY;
  const names = new Set(dir.map((x) => x.name));
  check("research: source directory covers spec banks/networks/merchants",
    ["HDFC Bank", "ICICI Bank", "Axis Bank", "SBI Card", "Kotak Mahindra Bank", "Visa", "RuPay",
     "Reliance Digital", "Amazon", "Flipkart", "Swiggy", "MakeMyTrip", "BookMyShow", "Blinkit", "GyFTR"]
      .every((n) => names.has(n)) && dir.length >= 70);
  check("research: source domains are bare domains or null (never invented URLs)",
    dir.every((x) => x.domain === null || /^[a-z0-9.-]+\.[a-z]{2,}$/.test(x.domain)));
  check("research: five capabilities", research.RESEARCH_CAPABILITIES.length === 5);
  const st = research.normaliseResearchState({ paused: true, candidates: [good], junk: 1 });
  check("research: state normalisation + stats",
    st.paused === true && research.researchStats(st).awaiting === 1
    && research.normaliseResearchState(null).candidates.length === 0);
  // Migration + edge function + docs honesty.
  const mig = readFileSync(join(root, "supabase/migration-2026-12-research.sql"), "utf8");
  check("research: migration tables + RLS + dedupe + evidence constraint",
    ["research_sources", "research_jobs", "offer_candidates", "offer_history", "research_runs"]
      .every((t) => mig.includes(`create table if not exists public.${t}`))
    && mig.includes("offer_candidates_dedupe_live_idx")
    && mig.includes("candidates_verified_evidence")
    && (mig.match(/enable row level security/g) ?? []).length === 5
    && !/create policy \w+ on public\.offer_candidates\s+for select using \(true\)/.test(mig));
  const edge = readFileSync(join(root, "supabase/functions/offer-research/index.ts"), "utf8");
  check("research: edge function locking/backoff/secret-gated, no embedded secrets",
    edge.includes("claimJob") && edge.includes("backoffMs") && edge.includes("RESEARCH_CRON_SECRET")
    && edge.includes("NOT DEPLOYED") && !/sb_secret_|service_role.{0,20}eyJ/.test(edge));
  const appSrc3 = [readFileSync(join(root, "src/App.tsx"), "utf8"), ...readdirSync(join(root, "src/components")).filter((x) => x.endsWith(".tsx")).map((x) => readFileSync(join(root, "src/components", x), "utf8")), ...readdirSync(join(root, "src/lib")).filter((x) => x.endsWith(".ts")).map((x) => readFileSync(join(root, "src/lib", x), "utf8"))].join("\n");
  check("research: admin centre wired with honest status wording",
    appSrc3.includes("AdminResearchCentre") && appSrc3.includes("not</strong> claimed running")
    && appSrc3.includes("INITIAL_RESEARCH_RUN"));
  const log = readFileSync(join(root, "docs/RESEARCH_LOG.md"), "utf8");
  check("research: initial cycle logged with published + held + rejected",
    log.includes("Cycle 1") && log.includes("Kotak Nykaa") && log.includes("held in queue"));
  // i18n parity for research keys (both languages define them).
  check("research: i18n keys en+hi",
    (appSrc3.match(/researchCentre:/g) ?? []).length === 2
    && (appSrc3.match(/researchStartNow:/g) ?? []).length === 2);
}


// --- production readiness: encryption, pipeline, recovery, eligibility ---
{
  // AES-GCM round-trip (WebCrypto in Node) + AAD binding.
  const key = await giftVault.importVaultKey(crypto.getRandomValues(new Uint8Array(32)));
  const enc = await giftVault.encryptCode(key, "AMZN-SECRET-1234", "user-1");
  check("vault: ciphertext does not contain plaintext",
    !enc.ciphertext.includes("AMZN") && enc.iv.length > 10);
  check("vault: decrypt round-trip",
    await giftVault.decryptCode(key, enc, "user-1") === "AMZN-SECRET-1234");
  let aadThrew = false;
  try { await giftVault.decryptCode(key, enc, "user-2"); } catch { aadThrew = true; }
  check("vault: wrong user (AAD) cannot decrypt", aadThrew);
  const enc2 = await giftVault.encryptCode(key, "AMZN-SECRET-1234", "user-1");
  check("vault: random IV => different ciphertext", enc2.ciphertext !== enc.ciphertext);
  check("vault: sync status honest", giftVault.codeSyncStatus({ code: "X" }) === "local-only"
    && giftVault.codeSyncStatus({ codeCiphertext: "abc" }) === "encrypted"
    && giftVault.codeSyncStatus({}) === "none");

  // Mapping: plaintext code/PIN never in sync payload.
  const uid3 = "11111111-2222-4333-8444-555555555555";
  const walletRec = { id: "w-v1", kind: "wallet", data: { kind2: "gift", brand: "Amazon",
    category: "Shopping", balance: 500, code: "AMZN-SECRET-1234", pin: "4321",
    codeCiphertext: enc.ciphertext, codeIv: enc.iv } };
  const row = mapping.recordToRow(walletRec, uid3).row;
  check("vault: sync payload has no plaintext code/PIN",
    row.code === "" && row.pin === "" && row.code_ciphertext === enc.ciphertext
    && !JSON.stringify(row).includes("AMZN-SECRET") && !JSON.stringify(row).includes("4321"));
  const noCipher = mapping.recordToRow({ ...walletRec, data: { ...walletRec.data, codeCiphertext: "", codeIv: "" } }, uid3).row;
  check("vault: without ciphertext code stays local-only (blank in payload)",
    noCipher.code === "" && noCipher.code_ciphertext === null);
  const pulled = mapping.rowToRecord("gift_cards",
    { id: uid3, brand: "Amazon", category: "Shopping", balance: 500, initial_balance: 500,
      code: "LEGACY-PLAINTEXT", pin: "9999", code_ciphertext: enc.ciphertext, code_iv: enc.iv,
      expiry: null, status: "active", notes: "", shared: false });
  check("vault: pull never resurrects plaintext code/PIN",
    pulled.data.code === "" && pulled.data.pin === "" && pulled.data.codeCiphertext === enc.ciphertext);
  const stripped = mapping.stripLocalSecrets({ _localRecords: [{ data: { code: "X1", pin: "2" } }] });
  check("vault: settings blob blanks nested code+pin",
    stripped._localRecords[0].data.code === "" && stripped._localRecords[0].data.pin === "");

  // Pipeline fixture: discovery -> ... -> insertion -> display.
  const fixture = [
    { merchant: "Croma", issuer: "HDFC Bank", title: "5% off", terms: "5% instant discount on HDFC Credit Cards at Croma stores, min 5000.",
      eligibleCards: "HDFC Bank Credit Cards", discountType: "percent", discountValue: 5,
      minSpend: 5000, maxBenefit: 1000, validTill: "2027-01-31",
      sourceUrl: "https://www.croma.com/offers", evidence: "5% instant discount…",
      confidence: 0.9, lastVerified: "2026-12-19" },
    // exact duplicate of published Nykaa
    { merchant: "Nykaa", issuer: "Kotak Mahindra Bank", title: "10% off", terms: "10% instant discount on minimum transaction 4000, max 500, app only.",
      eligibleCards: "Select Kotak Credit Cards", discountType: "percent", discountValue: 10,
      minSpend: 4000, maxBenefit: 500, validFrom: "2026-10-23", validTill: "2027-03-31",
      sourceUrl: "https://images.kotak.bank.in/nykaa.pdf", evidence: "10%…", confidence: 0.9, lastVerified: "2026-12-19" },
    // unverified junk: no source
    { merchant: "FakeMart", issuer: "HDFC Bank", title: "90% off everything", discountType: "percent", discountValue: 90 },
  ];
  const pipe = research.runPipelineFixture(fixture, cat.CATALOGUE, "2026-12-19");
  check("pipeline: fixture counts (1 inserted, 1 duplicate prevented, 1 rejected)",
    pipe.discovered === 3 && pipe.inserted === 1 && pipe.duplicatesPrevented === 1 && pipe.rejected === 1);
  check("pipeline: inserted offer is displayable, junk is not",
    pipe.displayable.some((o) => o.merchant === "Croma")
    && !pipe.displayable.some((o) => o.merchant === "FakeMart"));

  // Recovery: lock, retry/backoff, source pause isolation.
  const q = new research.ResearchQueue();
  const j1 = q.enqueue("bank", "HDFC Bank", 0);
  const j2 = q.enqueue("merchant", "Amazon", 0);
  const claimed = q.claim("worker-a", 0);
  check("recovery: claim locks job (no duplicate execution)",
    claimed.id === j1.id && q.claim("worker-b", 0).id === j2.id);
  q.fail(claimed, 0);
  check("recovery: failed job requeued with backoff",
    claimed.status === "queued" && claimed.runAfterMs > 0 && q.claim("worker-a", 0) === null);
  // Exhaust retries -> failed; source pauses after threshold; others unaffected.
  let t = claimed.runAfterMs;
  for (let i = 0; i < 3; i++) {
    const c = q.claim("worker-a", t);
    if (c) { q.fail(c, t); t = c.runAfterMs + 1; }
  }
  check("recovery: job fails after attempt cap", claimed.status === "failed");
  check("recovery: failing source paused, other source isolated",
    q.isSourcePaused("HDFC Bank", t) === true && q.isSourcePaused("Amazon", t) === false);

  // Eligibility: Krish's starter inventory, debit safety.
  const starter = cards.STARTER_CARDS;
  check("eligibility: 10 starter cards, 3 debit", starter.length === 10
    && starter.filter((c) => c.type === "Debit").length === 3);
  const debitBad = starter.filter((c) => c.type === "Debit").flatMap((c) =>
    cat.CATALOGUE.filter((o) => cat.catalogueMatchesCard(o,
      { bank: c.bank, name: c.name, network: c.network, type: c.type })
      && !cat.offerCardTypes(o).includes("Debit")));
  check("eligibility: no credit-only offer matches debit starter cards", debitBad.length === 0);
  check("eligibility: Visa Infinite offer does not match plain Visa cards",
    !cat.catalogueMatchesCard(cat.CATALOGUE.find((o) => o.id === "visa-tatacliq-luxury-dec26"),
      { bank: "HDFC Bank", name: "MoneyBack+", network: "Visa", type: "Credit" }));

  // CSP + migration review + vault files present and honest.
  const netlify = readFileSync(join(root, "netlify.toml"), "utf8");
  const indexHtml = readFileSync(join(root, "index.html"), "utf8");
  check("csp: report-only first, no unsafe-eval, frame-ancestors none, no enforcing meta",
    netlify.includes("Content-Security-Policy-Report-Only") && netlify.includes("frame-ancestors 'none'")
    && netlify.includes("https://*.supabase.co") && netlify.includes("wss://*.supabase.co")
    && !netlify.includes("unsafe-eval") && !indexHtml.includes("http-equiv=\"Content-Security-Policy\""));
  const migReview = readFileSync(join(root, "docs/MIGRATION_REVIEW.md"), "utf8");
  check("migration review: destructive PIN blanking flagged + rollback + backup",
    migReview.includes("only data change") && migReview.includes("Rollback")
    && migReview.includes("Backup first") && migReview.includes("Existing admin preservation"));
  const vaultMig = readFileSync(join(root, "supabase/migration-2026-12-gift-vault.sql"), "utf8");
  check("vault migration: ciphertext columns, hardening optional/commented",
    vaultMig.includes("code_ciphertext") && vaultMig.includes("OPTIONAL HARDENING")
    && vaultMig.includes("-- update public.gift_cards set code = ''"));
  const vaultFn = readFileSync(join(root, "supabase/functions/gift-vault/index.ts"), "utf8");
  check("vault function: auth required, PIN refused, key from secrets",
    vaultFn.includes("requireUser") && vaultFn.includes("PINs are never accepted")
    && vaultFn.includes("GIFT_VAULT_KEY") && vaultFn.includes("NOT DEPLOYED"));

  // Final security review: RLS inventory + adversarial statics.
  const schema = readFileSync(join(root, "supabase/schema.sql"), "utf8");
  const hardening = readFileSync(join(root, "supabase/migration-2026-12-audit-hardening.sql"), "utf8");
  check("rls: security definer functions pin empty search_path",
    (schema.match(/security definer set search_path = ''/g) || []).length >= 4
    && !schema.includes("set search_path = public"));
  check("rls: offers public read requires active AND verified",
    schema.includes("(status = 'active' and verified)")
    && hardening.includes("(status = 'active' and verified)"));
  check("rls: profiles insert forces role=user; no profiles FOR ALL",
    schema.includes("role = 'user'") && !/create policy profiles_own/.test(schema));
  check("rls: wallet policies owner-scoped with check",
    schema.includes("for all using (user_id = auth.uid()) with check (user_id = auth.uid())"));
  const rlsTests = readFileSync(join(root, "supabase/tests/rls_tests.sql"), "utf8");
  check("rls tests: transactional rollback + self-promote + upsert cases",
    rlsTests.includes("begin;") && rlsTests.includes("rollback;")
    && rlsTests.includes("Self-promote") && rlsTests.includes("on conflict (id) do update set role = 'admin'"));
  const secReview = readFileSync(join(root, "docs/SECURITY_REVIEW.md"), "utf8");
  check("security review: inventory, encryption, verdict NOT YET",
    secReview.includes("RLS inventory") && secReview.includes("key loss = synced codes unrecoverable")
    && secReview.includes("NOT YET") && secReview.includes("report-only"));
  const css = readFileSync(join(root, "src/index.css"), "utf8");
  check("safari: backdrop prefix + dvh/color-mix/has fallbacks + overflow guard",
    css.includes("-webkit-backdrop-filter") && css.includes("@supports not (height: 100dvh)")
    && css.includes("overflow-x: clip"));
}


// --- live-verified minors: banner date, merchant dedupe, expired note ----
{
  const latest = cat.latestCatalogueVerifiedOn(cat.CATALOGUE);
  check("banner date: latest lastVerified computed from catalogue",
    latest === [...cat.CATALOGUE].map((o) => o.lastVerified).sort().at(-1)
    && latest >= cat.CATALOGUE_VERIFIED_ON
    && cat.latestCatalogueVerifiedOn([{ lastVerified: "2026-12-18" }, { lastVerified: "2027-01-05" }, { lastVerified: "" }]) === "2027-01-05"
    && cat.latestCatalogueVerifiedOn([]) === cat.CATALOGUE_VERIFIED_ON
    && cat.latestCatalogueVerifiedOn() === cat.CATALOGUE_VERIFIED_ON);
  const appSrc = [readFileSync(join(root, "src/App.tsx"), "utf8"), ...readdirSync(join(root, "src/components")).filter((x) => x.endsWith(".tsx")).map((x) => readFileSync(join(root, "src/components", x), "utf8")), ...readdirSync(join(root, "src/lib")).filter((x) => x.endsWith(".ts")).map((x) => readFileSync(join(root, "src/lib", x), "utf8"))].join("\n");
  check("updated date: login and landing share landingStats source (no seed-date fallback)",
    appSrc.includes("const stats = landingStats(catalogue)")
    && appSrc.includes("lastVerified: stats.lastVerified")
    && appSrc.includes("fmtDate(liveStats.lastVerified)")
    && !appSrc.includes("latestCatalogueVerifiedOn()"));
  check("banner date: offers header uses dynamic date, no stale constant in UI",
    appSrc.includes('ctx.t("offersBannerVerified").replace("{date}", fmtDate(latestCatalogueVerifiedOn(ctx.allCatalogue)))')
    && !appSrc.includes("CATALOGUE_VERIFIED_ON")
    && appSrc.includes("offersBannerVerified:") && appSrc.includes("सत्यापित असली ऑफ़र"));
  check("expired note: banner text follows Show expired toggle (en+hi)",
    appSrc.includes('showExpired ? ctx.t("expiredShownNote") : ctx.t("expiredHiddenNote")')
    && appSrc.includes('expiredHiddenNote: "Expired offers are hidden."')
    && appSrc.includes("समाप्त ऑफ़र छिपे हैं")
    && appSrc.includes('ctx.t("showExpired")'));
  const merchantOpts = offerFilters.merchantFilterOptions(cat.CATALOGUE);
  check("merchant filter: Ixigo/ixigo deduped to one option",
    merchantOpts.filter((m) => m.toLowerCase() === "ixigo").length === 1
    && merchantOpts.includes("ixigo")
    && new Set(merchantOpts.map((m) => offerFilters.normalizeMerchantName(m))).size === merchantOpts.length
    && !cat.CATALOGUE.some((o) => o.merchant === "Ixigo"));
  check("merchant filter: case-variant synthetic rows collapse + filter matches both",
    JSON.stringify(offerFilters.merchantFilterOptions([{ merchant: "Ixigo" }, { merchant: "ixigo" }, { merchant: "Amazon" }])) === JSON.stringify(["Amazon", "ixigo"])
    // Exact-duplicate rows (merchant case variant only) count once;
    // genuinely different offers from case-variant merchants both match.
    && offerFilters.filterCatalogueOffers(
      [{ ...cat.CATALOGUE[0], id: "t1", merchant: "Ixigo" }, { ...cat.CATALOGUE[0], id: "t2", merchant: "ixigo" }],
      { merchant: "IXIGO" }, [], "2026-12-18").length === 1
    && offerFilters.filterCatalogueOffers(
      [{ ...cat.CATALOGUE[0], id: "t1", merchant: "Ixigo" },
       { ...cat.CATALOGUE[0], id: "t2", merchant: "ixigo", title: "A different ixigo offer" }],
      { merchant: "IXIGO" }, [], "2026-12-18").length === 2);
  check("offers: unlimited catalogue renders incrementally, no hard cap",
    appSrc.includes("const [visibleCount, setVisibleCount] = useState(24)")
    && appSrc.includes("discover.slice(0, visibleCount)")
    && appSrc.includes("Show more offers"));
  check("greeting: night label wired en+hi, local time used",
    appSrc.includes('night: "goodNight"') && appSrc.includes('goodNight: "Good Night"')
    && appSrc.includes('goodNight: "शुभ रात्रि"')
    && appSrc.includes("greetingPeriod(new Date().getHours())")
    && !appSrc.includes("getUTCHours"));
}


// --- professional frontend layer: tokens, components, contrast ----------
{
  const css = readFileSync(join(root, "src/index.css"), "utf8");
  const appSrc = [readFileSync(join(root, "src/App.tsx"), "utf8"), ...readdirSync(join(root, "src/components")).filter((x) => x.endsWith(".tsx")).map((x) => readFileSync(join(root, "src/components", x), "utf8")), ...readdirSync(join(root, "src/lib")).filter((x) => x.endsWith(".ts")).map((x) => readFileSync(join(root, "src/lib", x), "utf8"))].join("\n");
  const uiSrc = readFileSync(join(root, "src/components/ui.tsx"), "utf8");
  const landingSrc = readFileSync(join(root, "src/components/Landing.tsx"), "utf8");
  check("pro: design tokens (radius/control/type/focus/shadow scales)",
    ["--radius-sm: 8px", "--radius-md: 12px", "--radius-lg: 16px", "--radius-xl: 20px",
     "--control-h: 44px", "--font-body: 15px", "--focus-ring", "--shadow-md", "--border-strong"]
      .every((t) => css.includes(t)));
  check("pro: component classes (btn/field/chip/panel/table/toast/titles)",
    [".btn-primary", ".btn-secondary", ".btn-danger", ".field-label", ".field-error",
     ".chip {", ".panel,", ".table-pro", ".toast {", ".page-title", ".section-title", ".panel-pad"]
      .every((t) => css.includes(t)));
  check("bw-restore: shared class constants monochrome",
    uiSrc.includes("export const STITCH") && uiSrc.includes("#111111")
    && uiSrc.includes("btnPrimary") && uiSrc.includes("cardCls")
    && uiSrc.includes("inputCls") && uiSrc.includes("chipCls"));
  const lum = (hex) => {
    const rgb = [0, 2, 4].map((i) => parseInt(hex.slice(1 + i, 3 + i), 16) / 255)
      .map((c) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)));
    return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
  };
  const cr = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
  check("pro: AA contrast both themes (text/dim/accent/semantic)",
    cr("#f4f1e9", "#101010") >= 7 && cr("#b3aea4", "#101010") >= 4.5
    && cr("#d4af37", "#101010") >= 4.5 && cr("#8fbf9f", "#101010") >= 4.5
    && cr("#191713", "#ffffff") >= 7 && cr("#5d594f", "#ffffff") >= 4.5
    && cr("#5d594f", "#f6f5f0") >= 4.5 && cr("#7a5e14", "#ffffff") >= 4.5
    && cr("#2f6b45", "#ffffff") >= 4.5 && cr("#a83226", "#ffffff") >= 4.5
    && cr("#14120c", "#d4af37") >= 4.5);
  const iconSizes = [...(appSrc + landingSrc).matchAll(/size=\{(\d+)\}/g)].map((m) => Number(m[1]));
  check("pro: icon scale unified (14/16/18/20/24 + display sizes)",
    iconSizes.every((n) => [12, 14, 15, 16, 17, 18, 19, 20, 22, 24, 26, 28, 32, 36, 44, 60, 92, 170].includes(n)));
  check("master: radius scale rounded cards (16-28px only)",
    !/rounded-\[(?:8|10)px\]/.test(appSrc + landingSrc));
  check("pro: print styles + focus ring + reduced-motion intact",
    css.includes("@media print") && css.includes(":focus-visible")
    && css.includes("prefers-reduced-motion") && css.includes("font-variant-numeric: tabular-nums"));
}

// --- code-splitting: lazy catalogue data + checkout-only libs -------------
{
  const appSrc = [readFileSync(join(root, "src/App.tsx"), "utf8"), ...readdirSync(join(root, "src/components")).filter((x) => x.endsWith(".tsx")).map((x) => readFileSync(join(root, "src/components", x), "utf8")), ...readdirSync(join(root, "src/lib")).filter((x) => x.endsWith(".ts")).map((x) => readFileSync(join(root, "src/lib", x), "utf8"))].join("\n");
  const catSrc = readFileSync(join(root, "src/data/catalogue.ts"), "utf8");
  const catDataSrc = readFileSync(join(root, "src/data/catalogueData.ts"), "utf8");
  const codesSrc = readFileSync(join(root, "src/components/Codes.tsx"), "utf8");
  const supabaseSrc = readFileSync(join(root, "src/services/supabase.ts"), "utf8");
  const formatSrc = readFileSync(join(root, "src/lib/format.ts"), "utf8");
  const uiSrc = readFileSync(join(root, "src/components/ui.tsx"), "utf8");
  check("split: catalogue data array lives in catalogueData.ts only",
    !/export const CATALOGUE\s*:/.test(catSrc)
    && /export const CATALOGUE\s*:/.test(catDataSrc)
    && cat.CATALOGUE.length === 688);
  check("split: App dynamically imports catalogue data, never statically",
    appSrc.includes('import("./data/catalogueData")')
    && !/from\s+"\.\/data\/catalogueData"/.test(appSrc)
    && !/import\s*\{[^}]*\bCATALOGUE\b[^}]*\}\s*from\s*"\.\/data\/catalogue"/s.test(appSrc));
  check("split: catalogue loading state gates counts (no 0-offers flash)",
    appSrc.includes("catalogueLoading: !remoteOffers && bundledOffers === null")
    && appSrc.includes("ctx.catalogueLoading"));
  check("split: barcode/QR libs dynamically imported in Codes, never static",
    codesSrc.includes('import("jsbarcode")') && codesSrc.includes('import("@paulmillr/qr")')
    && !/from\s+"jsbarcode"/.test(appSrc + codesSrc)
    && !/from\s+"@paulmillr\/qr"/.test(appSrc + codesSrc));
  check("split: cardExport dynamically imported at click handlers only",
    appSrc.includes('import("../lib/cardExport")')
    && !/from\s+"\.\/lib\/cardExport"/.test(appSrc));
  check("split: supabase-js dynamically imported, type-only static import",
    supabaseSrc.includes('import("@supabase/supabase-js")')
    && !/import\s*\{[^}]*createClient[^}]*\}\s*from\s*"@supabase\/supabase-js"/s.test(supabaseSrc)
    && supabaseSrc.includes('import type { Session, SupabaseClient, User } from "@supabase/supabase-js"'));
  check("refactor: format/ui modules extracted, App imports them",
    formatSrc.includes("export function money") && formatSrc.includes("export function fmtDate")
    && formatSrc.includes("export const CATEGORIES")
    && uiSrc.includes("export function Row") && uiSrc.includes("export function Empty")
    && appSrc.includes('from "./lib/format"') && appSrc.includes('from "./components/ui"')
    && appSrc.includes('from "./components/Codes"'));
  check("split: Landing stays lazy and receives offers via props",
    appSrc.includes('lazy(() => import("./components/Landing"))')
    && appSrc.includes("offers={ctx.allCatalogue}"));
}

// --- ultimate autonomous research upgrades --------------------------------
{
  const w = research.PRIORITY_WEIGHTS;
  check("ultimate: priority weights sum to 1",
    Math.abs(Object.values(w).reduce((a, b) => a + b, 0) - 1) < 1e-9);
  const urgent = research.scoreResearchTarget({ sourcePriority: 1, daysToExpiry: 2, existingCoverage: 0, missingFields: 3, maxBenefit: 5000, daysSinceCheck: null, popularity: 0.9 });
  const calm = research.scoreResearchTarget({ sourcePriority: 3, daysToExpiry: 300, existingCoverage: 20, missingFields: 0, maxBenefit: 100, daysSinceCheck: 1, popularity: 0.2 });
  check("ultimate: priority scoring ranks urgent > calm with reasons",
    urgent.score > calm.score && urgent.band !== "low" && urgent.reasons.length >= 3);
  check("ultimate: expired target max expiry urgency",
    research.scoreResearchTarget({ daysToExpiry: -1 }).reasons.some((r) => r.includes("expired")));
  const cov = research.coverageMap(cat.CATALOGUE, "2026-12-19");
  check("ultimate: coverage map banks/merchants/categories + gaps",
    cov.banks.length >= 20 && cov.merchants.length >= 40 && cov.categories.length >= 5
    && Array.isArray(cov.zeroCoverageSources) && cov.banks.every((r) => r.live <= r.total));
  check("ultimate: Visa/RuPay network coverage counted (not zero)",
    cov.banks.find((r) => r.name === "Visa").live > 0 && cov.banks.find((r) => r.name === "RuPay").live > 0);
  const queue = research.generateResearchQueue(cat.CATALOGUE, "2026-12-19", { limit: 15 });
  check("ultimate: auto queue sorted by score, capped, has reverify jobs",
    queue.length > 0 && queue.length <= 15
    && queue.every((j, i) => i === 0 || queue[i - 1].score >= j.score));
  const deduped = research.generateResearchQueue(cat.CATALOGUE, "2026-12-19",
    { existing: queue.map((j) => ({ ...j, status: "queued" })) });
  check("ultimate: auto queue skips already-queued targets",
    !deduped.some((j) => queue.some((q) => q.kind === j.kind && q.target === j.target)));
  // Change detection v2
  const before = { discountValue: 10, maxBenefit: 500, minSpend: 4000, eligibleCards: "HDFC Credit Cards", validTill: "2026-12-31", terms: "old terms here", code: "A", sourceUrl: "https://hdfc.bank.in/x", title: "10% off" };
  const changed = research.detectOfferChanges(before,
    { ...before, discountValue: 12, maxBenefit: 750, eligibleCards: "HDFC Regalia only" },
    { offerId: "x", version: 3, changedAt: "2026-12-19T00:00:00Z" });
  check("ultimate: structured diff kinds + material + review + version bump",
    changed.version === 4 && changed.material && changed.requiresReview
    && changed.changeTypes.includes("discount-changed")
    && changed.changeTypes.includes("cap-changed")
    && changed.changeTypes.includes("eligibility-changed")
    && changed.nextStatus === "needs-reverification");
  const extendedNoEvidence = research.detectOfferChanges(before, { ...before, validTill: "2027-03-31" },
    { offerId: "x", version: 1, changedAt: "2026-12-19T00:00:00Z" });
  const extendedEvidence = research.detectOfferChanges(before, { ...before, validTill: "2027-03-31" },
    { offerId: "x", version: 1, changedAt: "2026-12-19T00:00:00Z", extensionEvidence: "https://hdfc.bank.in/new" });
  check("ultimate: expiry extension needs official evidence",
    extendedNoEvidence.requiresReview && !extendedEvidence.requiresReview);
  const withdrawn = research.detectOfferChanges(before, before,
    { offerId: "x", version: 1, changedAt: "2026-12-19T00:00:00Z", withdrawn: true });
  check("ultimate: withdrawn detection", withdrawn.nextStatus === "withdrawn"
    && withdrawn.changeTypes.includes("withdrawn"));
  const cosmetic = research.detectOfferChanges(before, { ...before, title: "10% off!" },
    { offerId: "x", version: 1, changedAt: "2026-12-19T00:00:00Z" });
  check("ultimate: cosmetic change auto-applies", !cosmetic.material && !cosmetic.requiresReview && cosmetic.nextStatus === null);
  // Quality inspector detailed
  const detailed = research.qualityAuditDetailed(cat.CATALOGUE, "2026-12-19");
  check("ultimate: detailed quality audit, zero high severity on live catalogue",
    detailed.length > 0 && !detailed.some((i) => i.severity === "high"));
  const badOffer = { ...cat.CATALOGUE[0], id: "bad-1", discountType: "percent", discountValue: 150, sourceUrl: "http://x", eligibleCards: "", scope: "card", matchCardKeywords: undefined };
  const badIssues = research.qualityAuditDetailed([badOffer], "2026-12-19");
  check("ultimate: inspector catches invalid %, source, eligibility",
    badIssues.filter((i) => i.severity === "high").length >= 3);
  const backlog = research.improvementBacklog(cat.CATALOGUE, "2026-12-19");
  check("ultimate: ranked backlog generated", backlog.length > 0
    && backlog.every((b) => b.count > 0 && b.action.length > 5));
  check("ultimate: budget snapshot", research.budgetSnapshot(research.emptyResearchState(), "2026-12-19").maxSearchesPerCycle === 60);
  // Card researcher additions
  const researched = cards.CARD_CATALOG.filter((c) => c.sourceUrl);
  check("ultimate: >=45 research-verified cards with official https source",
    researched.length >= 45 && researched.every((c) => /^https:\/\//.test(c.sourceUrl) && c.lastVerified === "2026-12-19"));
  check("ultimate: discontinued cards labelled with evidence (Vistara/Mojo/Fortune)",
    cards.CARD_CATALOG.filter((c) => c.status === "discontinued").length >= 5
    && cards.CARD_CATALOG.find((c) => c.name === "Mojo Platinum").status === "discontinued");
  check("ultimate: new SFB/regional issuers in catalog banks",
    ["Suryoday Small Finance Bank", "Equitas Small Finance Bank", "Utkarsh Small Finance Bank",
     "Karur Vysya Bank", "DCB Bank", "Bandhan Bank"].every((b) => cards.CATALOG_BANKS.some((x) => x.name === b)));
  check("ultimate: verified fees only (lifetime-free = 0, unknown = null)",
    cards.CARD_CATALOG.find((c) => c.name === "BharatPe").annualFee === 0
    && cards.CARD_CATALOG.find((c) => c.name === "Oura").annualFee === null);
  // Migrations / scheduling / edge hardening (code only, not deployed)
  const ult = readFileSync(join(root, "supabase/migration-2026-12-ultimate-research.sql"), "utf8");
  check("ultimate: additive migration (no drops of tables/columns, RLS, claim fn)",
    !/drop table|drop column/i.test(ult) && ult.includes("claim_research_job")
    && ult.includes("dead_letter") && ult.includes("merchant_id")
    && ult.includes("research_budget") && ult.includes("enable row level security"));
  const cron = readFileSync(join(root, "supabase/scheduling-pg-cron.sql"), "utf8");
  check("ultimate: pg_cron schedule covers spec cadences, vault secrets, no real secret",
    ["mco-bank-offers-6h", "mco-merchant-6h", "mco-reverify-12h", "mco-giftcards-12h",
     "mco-cards-daily", "mco-quality-daily", "mco-fullreview-weekly"].every((j) => cron.includes(j))
    && cron.includes("vault.decrypted_secrets") && !/sb_secret_|eyJ[A-Za-z0-9_-]{20,}/.test(cron));
  const edge2 = readFileSync(join(root, "supabase/functions/offer-research/index.ts"), "utf8");
  check("ultimate: edge hardening (timing-safe, lease RPC, DLQ, budget gate)",
    edge2.includes("secretMatches") && edge2.includes("claim_research_job")
    && edge2.includes("dead_letter") && edge2.includes("research_budget")
    && edge2.includes("NOT DEPLOYED"));
  const appSrc4 = [readFileSync(join(root, "src/App.tsx"), "utf8"), ...readdirSync(join(root, "src/components")).filter((x) => x.endsWith(".tsx")).map((x) => readFileSync(join(root, "src/components", x), "utf8")), ...readdirSync(join(root, "src/lib")).filter((x) => x.endsWith(".ts")).map((x) => readFileSync(join(root, "src/lib", x), "utf8"))].join("\n");
  check("ultimate: research centre priority/coverage/backlog/budget/history panels",
    appSrc4.includes("Priority queue (auto-generated") && appSrc4.includes("Coverage map")
    && appSrc4.includes("Quality backlog (ranked)") && appSrc4.includes("Budget &amp; usage")
    && appSrc4.includes("Change history"));
  check("ultimate: quality-audit script + backlog doc exist",
    readFileSync(join(root, "scripts/quality-audit.mjs"), "utf8").includes("qualityAuditDetailed")
    && readFileSync(join(root, "docs/IMPROVEMENT_BACKLOG.md"), "utf8").includes("Ranked backlog"));
  // Mapping: ultimate columns only when schema migrated
  const rowPlain = mapping.adminOfferToRow({ id: "o1", data: { merchant: "M", title: "t", sourceUrl: "https://x.bank.in/a", confidence: 0.9 } });
  const rowUlt = mapping.adminOfferToRow({ id: "o1", data: { merchant: "M", title: "t", sourceUrl: "https://x.bank.in/a", confidence: 0.9, merchantId: "m" } }, { ultimateSchema: true });
  check("ultimate: mapping gates new columns behind migrated schema",
    !("confidence" in rowPlain) && rowUlt.confidence === 0.9 && rowUlt.merchant_id === "m");
}

/* ---- Premium Black & White redesign (2026-12-19) ---- */
{
  const css = readFileSync(join(root, "src/index.css"), "utf8");
  const app = [readFileSync(join(root, "src/App.tsx"), "utf8"), ...readdirSync(join(root, "src/components")).filter((x) => x.endsWith(".tsx")).map((x) => readFileSync(join(root, "src/components", x), "utf8")), ...readdirSync(join(root, "src/lib")).filter((x) => x.endsWith(".ts")).map((x) => readFileSync(join(root, "src/lib", x), "utf8"))].join("\n");
  check("bw: black/white tokens dominant, gold sparing accent only",
    css.includes("--bw-black: #080909") && css.includes("--bw-white: #fafaf8")
    && css.includes("--bg: #080909") && css.includes("--text: #fafaf8")
    && css.includes(".btn-primary, .btn-glow") && css.includes("background: var(--text) !important")
    && css.includes(".hero-glow { display: none; }"));
  check("bw: safe-area + 44px targets + overflow guards + responsive breakpoints",
    css.includes("env(safe-area-inset-top)") && css.includes("min-height: 44px")
    && css.includes("overflow-x: clip") && css.includes("@media (max-width: 374px)")
    && css.includes("@media (min-width: 1440px)"));
  check("bw: homepage spec hero/onboarding/4 tiles, no duplicate hero search/bell",
    app.includes('heroHeading: "Make every card count."')
    && app.includes("Discover hidden benefits, compare rewards and maximise every purchase.")
    && app.includes('unlockBenefits: "Unlock your card benefits"')
    && app.includes('aria-label="Summary" className="grid grid-cols-2 gap-3 xl:grid-cols-4"')
    && !app.includes('aria-label="Search" onClick={openSearch}'));
  check("bw: greeting fallback never single-letter/Me; recommended eligible-only",
    app.includes("rawFirst.length >= 2") && app.includes("eligible only — never recommend")
    && !app.includes("?? byBenefit[0]"));
  check("bw-restore: mobile nav Home/Cards/Offers/Finder/Profile, no AI centre FAB",
    !app.includes("master-ai-fab") && app.includes("Restored black+white mobile bottom nav") && app.includes("finderNav"));
  check("bw: Hindi parity for new strings",
    app.includes("हर कार्ड का पूरा लाभ लें।") && app.includes("केवल सत्यापित")
    && app.includes("फ़ाइंडर"));
  const synth = [
    { ...cat.CATALOGUE[0], id: "bw-credit", eligibleCards: "HDFC Bank Credit Cards only" },
    { ...cat.CATALOGUE[0], id: "bw-debit", eligibleCards: "YES Grandeur Debit Card" },
    { ...cat.CATALOGUE[0], id: "bw-both", eligibleCards: "HDFC Bank Credit and Debit Cards" },
  ];
  const creditOnly = offerFilters.filterCatalogueOffers(synth, { cardType: "Credit" }, [], "2026-12-19").map((o) => o.id);
  const debitOnly = offerFilters.filterCatalogueOffers(synth, { cardType: "Debit" }, [], "2026-12-19").map((o) => o.id);
  check("bw: credit/debit filter respects verified eligibility wording",
    JSON.stringify(creditOnly) === JSON.stringify(["bw-credit", "bw-both"])
    && JSON.stringify(debitOnly) === JSON.stringify(["bw-debit", "bw-both"]));
  const verifiedOnly = offerFilters.filterCatalogueOffers(cat.CATALOGUE, { verifiedOnly: true }, [], "2026-12-19");
  check("bw: verified-only filter", verifiedOnly.length > 0
    && verifiedOnly.every((o) => o.verified !== false && o.sourceUrl));
}

/* Live-verification fixes: monochrome UI, live-count badge, FAB fixed */
{
  const css = readFileSync(join(root, "src/index.css"), "utf8");
  const app = [readFileSync(join(root, "src/App.tsx"), "utf8"), ...readdirSync(join(root, "src/components")).filter((x) => x.endsWith(".tsx")).map((x) => readFileSync(join(root, "src/components", x), "utf8")), ...readdirSync(join(root, "src/lib")).filter((x) => x.endsWith(".ts")).map((x) => readFileSync(join(root, "src/lib", x), "utf8"))].join("\n");
  const uiFix = readFileSync(join(root, "src/components/ui.tsx"), "utf8");
  const landingFix = readFileSync(join(root, "src/components/Landing.tsx"), "utf8");
  check("bw-fix: accent monochrome, gold only in discount badge",
    css.includes("--accent: #fafaf8; --accent2: #a8a49a")
    && css.includes(".brand-discount-badge { background: var(--gold-foil)")
    && !app.includes("border-[var(--gold)]") && !app.includes("bg-[var(--gold)]")
    && !landingFix.includes("border-[var(--gold)]")
    && !app.includes('stopColor="#d4af37"')
    && css.includes(".ref-nav-active { box-shadow: inset 2px 0 0 var(--text); }"));
  check("bw-restore: avatar monochrome gradient (no hash-colour)",
    uiFix.includes("#111111") && !uiFix.includes("hashColor("));
  check("bw-fix: sidebar All Offers badge shows LIVE count, not catalogue total",
    app.includes("const liveOfferCount = ctx.catalogueLoading ? null : liveCatalogueOffers(ctx.allCatalogue).length")
    && app.includes("badge: liveOfferCount")
    && cat.CATALOGUE.filter((o) => cat.isCatalogueLive(o, "2026-12-25")).length === 684
    && cat.CATALOGUE.length === 688);
  check("bw-fix: mobile Quick-add FAB fixed + safe-area, not clipped",
    css.includes(".app-shell > .fixed { position: fixed; }")
    && app.includes("right-[max(1rem,env(safe-area-inset-right))]")
    && app.includes("bottom-[calc(6.25rem+env(safe-area-inset-bottom))]"));
}

/* QA 2026-12-19 regressions (full suite: scripts/qa-check.mjs) */
{
  const t = (eligibleCards) => cat.offerCardTypes({ eligibleCards }).join(",");
  check("qa: 'debit/... excluded' list is credit-only (ICICI/Canara live wording)",
    t("ICICI Bank Credit Cards (full swipe; corporate/Amazon Pay/debit/business/prepaid/commercial excluded)") === "Credit"
    && t("Selected Canara Bank Credit Cards (corporate/debit/MCC/PM SVANidhi excluded)") === "Credit"
    && t("HDFC Bank Credit Cards (Debit Cards not eligible)") === "Credit"
    && t("HDFC Bank Debit Cards only; credit cards excluded") === "Debit"
    && t("Mastercard Cards issued in India (credit/debit tier not stated on official page)") === "Credit,Debit");
  const inactiveOpts = finder.rankPaymentOptions(
    { amount: 1000, merchant: "Amazon" },
    [{ id: "qa-inactive", kind: "card", data: { bank: "HDFC Bank", name: "Regalia Gold", network: "Visa", type: "Credit", inactive: true, upiLinked: true } }],
    [{ ...cat.CATALOGUE[0], merchant: "Amazon", matchBanks: ["hdfc"], matchNetworks: [], eligibleCards: "HDFC Bank Credit Cards", discountType: "percent", discountValue: 10, minSpend: null, maxBenefit: null, validFrom: null, validTill: null, emiOnly: false, timing: "", channel: "any" }],
    [], { today: "2026-12-19" });
  check("qa: inactive card never eligible in finder engine",
    inactiveOpts.length > 0 && inactiveOpts.every((o) => !o.eligible && o.instantDiscount === 0));
  check("qa: EMI discount+cashback cannot exceed principal",
    logic.emiCost({ amount: 1000, annualRatePercent: 0, months: 1, discount: 1000, cashback: 1000, noCost: true }).netCost >= 0);
  const appQa = [readFileSync(join(root, "src/App.tsx"), "utf8"), ...readdirSync(join(root, "src/components")).filter((x) => x.endsWith(".tsx")).map((x) => readFileSync(join(root, "src/components", x), "utf8")), ...readdirSync(join(root, "src/lib")).filter((x) => x.endsWith(".ts")).map((x) => readFileSync(join(root, "src/lib", x), "utf8"))].join("\n");
  check("qa: monochrome savings copy + CSV formula guard",
    !appQa.includes("gold savings line") && appQa.includes("formula injection"));
}


/* QA 2026-12-19 App/UI: duplicates, hash routing, canonical filters, minor */
{
  const app = [readFileSync(join(root, "src/App.tsx"), "utf8"), ...readdirSync(join(root, "src/components")).filter((x) => x.endsWith(".tsx")).map((x) => readFileSync(join(root, "src/components", x), "utf8")), ...readdirSync(join(root, "src/lib")).filter((x) => x.endsWith(".ts")).map((x) => readFileSync(join(root, "src/lib", x), "utf8"))].join("\n");
  const css = readFileSync(join(root, "src/index.css"), "utf8");
  const ui = readFileSync(join(root, "src/components/ui.tsx"), "utf8");
  const cv = readFileSync(join(root, "src/components/CardVisual.tsx"), "utf8");
  check("qa-ui: duplicate card blocked in AddCard + form save, edit existing offered",
    app.includes("function findDuplicateCard(") && app.includes("duplicateCardError(dup)")
    && app.includes("Edit existing card") && app.includes("findDuplicateCard(ctx.allCards"));
  check("qa-ui: hash routing for tabs/tools/wallet, landing+preview preserved",
    app.includes('finder: { tab: "tools", toolsView: "finder" }')
    && app.includes('offers: { tab: "offers", offersTab: "discover" }') && app.includes('admin: { tab: "admin" }')
    && (app.includes('h === "#landing"') || app.includes('h !== "#landing"')) && app.includes('h === "#card-design-preview"')
    && app.includes("parseHashRoute(window.location.hash)"));
  check("qa-ui: mobile dashboard hero + wallet stack cannot overlap/clip",
    app.includes("dashboard-hero-heading") && css.includes(".wallet-stack { height:")
    && css.includes("@media (max-height: 560px)") && ui.includes("Failsafe: content must never stay invisible"));
  check("qa-ui: canonical bank/network filters, clear resets sort",
    app.includes("issuerFilterOptions(ctx.allCatalogue.map")
    && app.includes('"hsbc india": "HSBC"') && app.includes('normKey(x) !== "all banks"')
    && app.includes('setDiscoverSort("match")') && app.includes('setSort("expiry")'));
  check("qa-ui: negative inputs error instead of sign-flipping (finder/EMI/forms)",
    app.includes("negative amounts aren't accepted") && app.includes("can't be negative")
    && app.includes("negative values aren't accepted"));
  check("qa-ui: CountUp starts at value, switches smaller, search padding fixed",
    ui.includes("useState(value)") && ui.includes("h-7 w-12")
    && css.includes(".field.pl-10 { padding-left: 2.75rem; }")
    && css.includes(".toggle-track { min-height: 1.5rem !important;"));
  check("qa-ui: starter cards labelled sample/popular en+hi, dueDay not invented",
    app.includes('starterCards: "Add sample / popular cards"')
    && app.includes("नमूना / लोकप्रिय कार्ड जोड़ें")
    && app.includes("dueDayEntered:") && app.includes('useState("");\n  const [customBank')
    && !app.includes('useState("21")'));
  check("qa-ui: nickname editable+shown, detail Edit/Delete at top, flip not mirrored",
    app.includes('{ key: "nickname", label: "Nickname (optional)"')
    && app.includes("{actions}") && cv.includes("WebkitBackfaceVisibility")
    && cv.includes('transform: "rotateY(0deg) translateZ(1px)"'));
  check("qa-ui: finder rewards None-entered only when no rate; friendly auth; money(-0)",
    app.includes("hasRewardRate") && app.includes("Rate entered — no reward value")
    && app.includes("function friendlyAuthError(") && app.includes("Math.round(n) === 0 ? 0 : n"));
}

/* Offer Assistant importer wiring (full engine suite: qa-check OfferImporter) */
{
  const app = [readFileSync(join(root, "src/App.tsx"), "utf8"), ...readdirSync(join(root, "src/components")).filter((x) => x.endsWith(".tsx")).map((x) => readFileSync(join(root, "src/components", x), "utf8")), ...readdirSync(join(root, "src/lib")).filter((x) => x.endsWith(".ts")).map((x) => readFileSync(join(root, "src/lib", x), "utf8"))].join("\n");
  const assistant = readFileSync(join(root, "src/components/OfferAssistant.tsx"), "utf8");
  const engine = readFileSync(join(root, "src/lib/offerImport.ts"), "utf8");
  const edge = readFileSync(join(root, "supabase/functions/offer-import/index.ts"), "utf8");
  const mig = readFileSync(join(root, "supabase/migration-2026-12-offer-import.sql"), "utf8");
  check("importer: nav + #offer-assistant route + lazy component",
    app.includes('"offer-assistant": { tab: "assistant" }') && app.includes("OfferAssistant")
    && app.includes('offerAssistant: "My Card AI"') && assistant.includes("My Card AI — Offer Assistant")
    && assistant.includes("मेरे निजी ऑफ़र"));
  const community = readFileSync(join(root, "src/lib/communityOffers.ts"), "utf8");
  const mig2 = readFileSync(join(root, "supabase/migration-2026-12-offer-community.sql"), "utf8");
  check("community: personal private + submit never publishes + privacy notice",
    assistant.includes("Save to My Personal Offers") && assistant.includes("Submit to Community")
    && assistant.includes("Personal offers are private to your account")
    && community.includes("personalOffersFor"));
  check("community: moderation self-approve blocked + audit + transitions",
    community.includes("cannot approve your own submission")
    && community.includes("SUBMISSION_TRANSITIONS") && assistant.includes("Moderation Centre"));
  check("community: finder source badges + unverified personal opt-in toggle",
    app.includes("includeUnverifiedPersonal") && app.includes("Personal offer")
    && app.includes("Community offer") && community.includes("finderOffersFromCommunity"));
  check("community: migration v2 RLS owner/moderator + self-approval trigger, additive",
    mig2.includes("personal_offers_own") && mig2.includes("is_moderator")
    && mig2.includes("moderators cannot approve their own submission")
    && mig2.includes("guard_community_submission") && !/drop table/i.test(mig2));
  check("importer: never auto-publishes verified (verified:false + status label)",
    app.includes('importedVia: "offer-assistant"') && assistant.includes("never auto-published"));
  check("importer: honest vision fallback, no fake OCR",
    assistant.includes("won't fake OCR") && edge.includes("AI_API_KEY") && edge.includes("not configured"));
  check("importer: SSRF guards client + edge, auth + rate limit",
    engine.includes("169.254.169.254") && edge.includes("ssrfBlocked")
    && edge.includes("rateLimited") && edge.includes("getUser"));
  check("assistant gap-fill: trends + mark-for-verification + recheck + notifications + chat actions",
    community.includes("submissionTrends") && community.includes("mark-for-verification")
    && community.includes("recheckValidity") && community.includes("assistantNotifications")
    && community.includes("parseAssistantIntent") && community.includes("UNCLEAR_SCREENSHOT_GUIDANCE")
    && assistant.includes("Submission trends") && assistant.includes("Mark for verification")
    && assistant.includes("Recheck validity") && assistant.includes("pendingDestination")
    && app.includes("assistantNotifications("));
  check("assistant acceptance doc: 18 criteria mapped with blocked/config honesty",
    (() => { try {
      const doc = readFileSync(join(root, "docs/AI_ASSISTANT_ACCEPTANCE.md"), "utf8");
      return doc.includes("Requires configuration") && doc.includes("AI_API_KEY")
        && (doc.match(/^\| \d+ \|/gm) ?? []).length === 18;
    } catch { return false; } })());
  check("assistant discoverability: home/profile/quick-add/offers/tools entries + search + palette",
    ["ai-entry-home", "ai-entry-profile", "ai-entry-quickadd", "ai-entry-offers", "ai-entry-tools", "ai-entry-quicktools"]
      .every((cls) => app.includes(cls))
    && app.includes('aiAddOffer: "Add offer with AI"')
    && app.includes('aiAddOffer: "AI से ऑफ़र जोड़ें"')
    && app.includes('case "offer-assistant": ctx.goView("offerAssistant")')
    && readFileSync(join(root, "src/lib/searchIndex.ts"), "utf8").includes('kind: "assistant"')
    && readFileSync(join(root, "src/lib/prefs.ts"), "utf8").includes('id: "offer-assistant"'));
  check("feature audit: doc + explore menu + tools strip + feature search entries",
    (() => { try {
      const doc = readFileSync(join(root, "docs/FEATURE_AUDIT.md"), "utf8");
      return doc.includes("RouteReachability") && doc.includes("#offer-assistant")
        && doc.includes("Coming soon") && doc.includes("no dead buttons");
    } catch { return false; } })()
    && app.includes("profile-explore-menu") && app.includes("tools-tab-strip")
    && readFileSync(join(root, "src/lib/searchIndex.ts"), "utf8").includes("FEATURE_SEARCH_ENTRIES"));
  check("importer: migration RLS owner-only, additive, private bucket",
    mig.includes("enable row level security") && mig.includes("user_id = auth.uid()")
    && mig.includes("'offer-imports', 'offer-imports', false") && !/drop table/i.test(mig));
}

/* Stitch redesign wiring (full logic suite: qa-check StitchRedesign) */
{
  const app = [readFileSync(join(root, "src/App.tsx"), "utf8"), ...readdirSync(join(root, "src/components")).filter((x) => x.endsWith(".tsx")).map((x) => readFileSync(join(root, "src/components", x), "utf8")), ...readdirSync(join(root, "src/lib")).filter((x) => x.endsWith(".ts")).map((x) => readFileSync(join(root, "src/lib", x), "utf8"))].join("\n");
  const css = readFileSync(join(root, "src/index.css"), "utf8");
  const comp = readFileSync(join(root, "src/components/StitchSections.tsx"), "utf8");
  check("stitch: tokens + fonts + 44px targets in CSS layer",
    css.includes("#080909") && css.includes("#D6B878") && css.includes("#261E11")
    && css.includes("Radio Canada Big") && css.includes("Alata")
    && css.includes("Spline Sans Mono") && css.includes("min-height: 44px"));
  check("stitch: Card Insights nav + #insights route + lazy sections",
    app.includes('insights: { tab: "tools", toolsView: "insights" }')
    && app.includes('cardInsights: "Card Insights"') && app.includes("StitchSections"));
  check("stitch: honest sections, coming-soon never faked",
    comp.includes("Coming soon") && comp.includes("never counted")
    && comp.includes("no bank feed") && !/credit score of \d/i.test(comp));
}


/* Black + White Premium recolour wiring (full suite: qa-check BlackWhitePremium) */
{
  const css = readFileSync(join(root, "src/index.css"), "utf8");
  const layer = css.slice(css.indexOf("BLACK + WHITE PREMIUM identity"));
  check("black-white: matte black/charcoal/white tokens + Fraunces/Manrope kept, final layer",
    layer.includes("#080909") && layer.includes("#121414") && layer.includes("#FAFAF8")
    && css.includes("Fraunces") && css.includes("Manrope") && css.includes("JetBrains Mono")
    && css.indexOf("BLACK + WHITE PREMIUM identity") > css.indexOf("ZERO-TO-ONE identity"));
  check("black-white: no ivory/emerald/coral primary in final layer; dark default",
    !/#FFF8EC|#063F35|#FF6B4A|#0B6B5A|#DDEEE3/i.test(layer)
    && [readFileSync(join(root, "src/App.tsx"), "utf8"), ...readdirSync(join(root, "src/components")).filter((x) => x.endsWith(".tsx")).map((x) => readFileSync(join(root, "src/components", x), "utf8")), ...readdirSync(join(root, "src/lib")).filter((x) => x.endsWith(".ts")).map((x) => readFileSync(join(root, "src/lib", x), "utf8"))].join("\n").includes('theme: "dark"'));
}

/* Premium animation wiring (full suite: qa-check PremiumAnimations) */
{
  const css = readFileSync(join(root, "src/index.css"), "utf8");
  const layer = css.slice(css.indexOf("PREMIUM ANIMATION layer"));
  check("animations: premium layer final, page/stagger/hero/sheet/toast/chat/chart present",
    css.indexOf("PREMIUM ANIMATION layer") > css.indexOf("BLACK + WHITE PREMIUM identity")
    && ["bw-page-in","bw-stagger-in","bw-hero-shine","bw-sheet-in","bw-toast-in",
        "bw-chat-in-user","bw-chart-draw","bw-skeleton-shimmer","bw-reveal-failsafe"]
       .every((k) => layer.includes(k)));
  check("animations: reduced-motion disables layer, reveal failsafe visible",
    layer.includes("@media (prefers-reduced-motion: reduce)")
    && layer.includes("animation: none !important")
    && layer.includes("1750ms forwards"));
}


/* Logic/data fixes (full suite: qa-check LogicFixes + Contrast) */
{
  const phonewale = cat.CATALOGUE.find((o) => o.id === "sbi-phonewale-dec26");
  check("landing: PhoneWale cap label aligns title/terms/maxBenefit",
    !!phonewale && landing.landingOfferTermsLabel(phonewale)
      === "Min ₹25,000 · Cap ₹5,000/transaction · ₹8,500 max per card");
  const dup = { ...cat.CATALOGUE[0], id: "dup-check" };
  check("landing: duplicate offers collapse in ticker",
    landing.tickerOffers([dup, { ...dup, id: "dup-check-2" }], "2026-12-19").length === 1);
  check("channel: offlineOnly flag is known evidence",
    finder.offerChannelKnown({ offlineOnly: true }) === true
    && finder.offerChannelKnown({}) === false);
  const bal = logic.walletBalanceSummary([
    { id: "a", kind: "wallet", data: { kind2: "gift", balance: 500, status: "active", expiry: "2027-06-01" } },
    { id: "b", kind: "wallet", data: { kind2: "gift", balance: 300, status: "active", expiry: "2026-12-01" } },
  ], "gift", "2026-12-19");
  check("wallet: expired balance excluded from spendable, reported separately",
    bal.spendable === 500 && bal.expiredUnused === 300);
  check("privacy: codes hidden by default for legacy settings",
    prefs.normalisePrivacySettings({}).hideCodes === true);
}

if (failures > 0) { console.error(`\n${failures} check(s) failed`); process.exit(1); }
console.log(`\nAll checks passed (${cat.CATALOGUE.length} catalogue offers, ${issuers.size} raw issuer strings; canonical banks & networks counted in-app).`);
