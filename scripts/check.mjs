// Quality gate: validates the verified-offer catalogue and the pure logic
// (benefit maths, expiry dates, reminders, card matching) without a browser.
// Run: npm run check   (after npm install; uses the typescript devDependency)
import { readFileSync, writeFileSync, mkdtempSync } from "node:fs";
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
transpile("src/data/cardCatalog.ts", "cardCatalog.mjs");
transpile("src/data/sampleData.ts", "sampleData.mjs");
transpile("src/services/api.ts", "api.mjs", (src) => src
  .replace("../data/sampleData", "./sampleData.mjs")
  .replace("../lib/logic", "./logic.mjs"));
transpile("src/lib/logic.ts", "logic.mjs", (s) => s.replace("../data/catalogue", "./catalogue.mjs"));

const cat = await import(pathToFileURL(join(tmp, "catalogue.mjs")).href);
const logic = await import(pathToFileURL(join(tmp, "logic.mjs")).href);
const cards = await import(pathToFileURL(join(tmp, "cardCatalog.mjs")).href);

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
check("Axis Visa matches Noise", cat.catalogueMatchesCard(axisNoise, { bank: "Axis Bank", network: "Visa" }) === true);
check("Axis RuPay does not match Visa-only Noise", cat.catalogueMatchesCard(axisNoise, { bank: "Axis Bank", network: "RuPay" }) === false);
check("RuPay any bank matches Faasos", cat.catalogueMatchesCard(faasos, { bank: "Kotak", network: "RuPay" }) === true);
check("Visa does not match RuPay Faasos", cat.catalogueMatchesCard(faasos, { bank: "HDFC Bank", network: "Visa" }) === false);

// --- reminders ------------------------------------------------------------
const rems = logic.buildReminders([
  { id: "o1", kind: "offer", data: { merchant: "X", title: "t", status: "active", expiry: "2026-12-20" } },
  { id: "o2", kind: "offer", data: { merchant: "Y", title: "t", status: "active", expiry: "2027-06-01" } },
  { id: "w1", kind: "wallet", data: { brand: "Z", kind2: "gift", status: "active", balance: 100, expiry: "2026-12-19" } },
  { id: "c1", kind: "card", data: { bank: "HDFC Bank", name: "R", last4: "1234", type: "Credit", expiry: "12/26", dueDay: 20 } },
], { daysBefore: 3, types: {}, today: "2026-12-18" });
check("reminders: expiring offer + gift + card + bill", rems.length === 4);
check("reminders sorted by date", rems[0].date <= rems[rems.length - 1].date);

// --- card catalog (Krish's starter seed) ----------------------------------
check("catalog has 22 banks/issuers", cards.CATALOG_BANKS.length === 22);
check("catalog has 40 named credit cards", cards.CARD_CATALOG.filter((c) => c.type === "Credit").length === 40);
check("catalog has 60 generic debit placeholders",
  cards.CARD_CATALOG.filter((c) => c.type === "Debit" && c.placeholder).length === 60);
check("annual fees unverified = null", cards.CARD_CATALOG.every((c) => c.annualFee === null));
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
check("bank-wide SBI offer applies to SBI debit bank name",
  cat.catalogueMatchesCard(yatra, { bank: "SBI", name: "Classic Debit", network: "RuPay" }) === true);
check("bank-wide SBI offer applies to SBI Card credit",
  cat.catalogueMatchesCard(yatra, { bank: "SBI Card", name: "Cashback", network: "Visa" }) === true);

// --- i18n parity (en/hi keys in App.tsx) -----------------------------------
{
  const app = readFileSync(join(root, "src/App.tsx"), "utf8");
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

if (failures > 0) { console.error(`\n${failures} check(s) failed`); process.exit(1); }
console.log(`\nAll checks passed (${cat.CATALOGUE.length} catalogue offers, ${issuers.size} issuers).`);
