// Generates supabase/seed.sql from the bundled catalogue data
// (src/data/catalogueData.ts + src/data/cardCatalog.ts; types/helpers in
// src/data/catalogue.ts) so the Supabase
// card_catalog / offers tables can be seeded with exactly what the app
// ships — no hand-copied rows, no invented offers, no user data, no PINs.
//
// Run: node scripts/generate-seed.mjs   (then paste supabase/seed.sql into
// the Supabase SQL Editor AFTER supabase/schema.sql). Idempotent: every
// insert is an upsert on the primary key, so re-running refreshes rows
// instead of duplicating them. Uses the typescript devDependency to
// transpile the data modules, same pattern as scripts/check.mjs.
import { readFileSync, writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import ts from "typescript";

const root = new URL("..", import.meta.url).pathname;
const tmp = mkdtempSync(join(tmpdir(), "mco-seed-"));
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

const { localTodayISO } = await import(pathToFileURL(join(tmp, "catalogue.mjs")).href);
const { CATALOGUE } = await import(pathToFileURL(join(tmp, "catalogueData.mjs")).href);
const { CARD_CATALOG } = await import(pathToFileURL(join(tmp, "cardCatalog.mjs")).href);

// --- SQL literal helpers ---------------------------------------------------
const str = (v) => (v == null ? "null" : `'${String(v).replace(/'/g, "''")}'`);
const num = (v) => (v == null || !Number.isFinite(Number(v)) ? "null" : String(Number(v)));
const bool = (v) => (v ? "true" : "false");
const textArray = (arr) =>
  !arr || arr.length === 0
    ? "'{}'::text[]"
    : `ARRAY[${arr.map((x) => str(x)).join(", ")}]::text[]`;

function upsert(table, columns, rows) {
  const updates = columns
    .filter((c) => c !== "id")
    .map((c) => `${c} = excluded.${c}`)
    .join(",\n    ");
  const chunks = [];
  for (let i = 0; i < rows.length; i += 50) {
    const values = rows.slice(i, i + 50).map((r) => `  (${r.join(", ")})`).join(",\n");
    chunks.push(
      `insert into public.${table} (${columns.join(", ")})\nvalues\n${values}\non conflict (id) do update set\n    ${updates};`,
    );
  }
  return chunks.join("\n\n");
}

const today = localTodayISO();

// --- card_catalog (columns per supabase/schema.sql) ------------------------
const cardColumns = [
  "id", "bank", "name", "type", "networks", "tier", "reward_type",
  "annual_fee", "placeholder",
];
const cardRows = CARD_CATALOG.map((c) => [
  str(c.id), str(c.bank), str(c.name), str(c.type), textArray(c.networks),
  str(c.tier), str(c.rewardType), num(c.annualFee), bool(c.placeholder),
]);

// --- offers (columns per supabase/schema.sql) ------------------------------
const offerColumns = [
  "id", "merchant", "category", "title", "terms", "issuer", "scope",
  "match_banks", "match_networks", "match_card_keywords", "eligible_cards",
  "discount_type", "discount_value", "up_to", "min_spend", "max_benefit",
  "promo_code", "timing", "emi_only", "valid_from", "valid_till",
  "source_type", "source_url", "verified", "last_verified", "status",
];
const offerRows = CATALOGUE.map((o) => [
  str(o.id), str(o.merchant), str(o.category), str(o.title), str(o.terms),
  str(o.issuer), str(o.scope), textArray(o.matchBanks),
  textArray(o.matchNetworks), textArray(o.matchCardKeywords ?? []),
  str(o.eligibleCards), str(o.discountType), num(o.discountValue),
  bool(o.upTo), num(o.minSpend), num(o.maxBenefit), str(o.code),
  str(o.timing), bool(o.emiOnly), str(o.validFrom), str(o.validTill),
  str(o.sourceType), str(o.sourceUrl), bool(o.verified),
  str(o.lastVerified),
  // Honest lifecycle at generation time; the app also hides expired
  // offers by date logic regardless of this column.
  str(o.validTill && o.validTill < today ? "expired" : "active"),
]);

const sql = `-- ============================================================================
-- My Card Offers — catalogue seed (GENERATED, do not edit by hand)
-- ----------------------------------------------------------------------------
-- Generated ${today} by scripts/generate-seed.mjs from
-- src/data/catalogueData.ts (${CATALOGUE.length} verified offers) and
-- src/data/cardCatalog.ts (${CARD_CATALOG.length} catalog cards).
-- Regenerate after catalogue changes:  node scripts/generate-seed.mjs
--
-- HOW TO RUN: Supabase dashboard -> SQL Editor -> paste -> Run, AFTER
-- supabase/schema.sql. Idempotent upserts on primary key: safe to re-run,
-- refreshes catalogue rows in place. Contains NO user data and NO PINs.
-- Offers keep their official source_url + last_verified; annual_fee stays
-- null where unverified (never guessed).
-- ============================================================================

begin;

${upsert("card_catalog", cardColumns, cardRows)}

${upsert("offers", offerColumns, offerRows)}

commit;
`;

writeFileSync(join(root, "supabase/seed.sql"), sql);
console.log(
  `supabase/seed.sql written: ${CARD_CATALOG.length} card_catalog rows, ${CATALOGUE.length} offers rows.`,
);
