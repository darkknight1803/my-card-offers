// Generates the standalone card-design preview page Krish reviews before
// any push: every catalog card rendered from the SAME design configs the
// app uses (src/data/cardDesigns.ts + src/data/cardCatalog.ts are
// transpiled and imported here — no hand-copied data, so no drift).
//
// Run: node scripts/generate-card-preview.mjs [output.html]
// Default output: ../card-design-preview.html (next to the repo folder).

import { readFileSync, writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import ts from "typescript";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const out = process.argv[2] ?? join(root, "..", "card-design-preview.html");
const tmp = mkdtempSync(join(tmpdir(), "mco-preview-"));

function transpile(rel, name, rewrite) {
  let src = readFileSync(join(root, rel), "utf8");
  if (rewrite) src = rewrite(src);
  const { outputText } = ts.transpileModule(src, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  });
  writeFileSync(join(tmp, name), outputText);
}
transpile("src/data/cardCatalog.ts", "cardCatalog.mjs");
transpile("src/data/cardDesigns.ts", "cardDesigns.mjs",
  (s) => s.replace("./cardCatalog", "./cardCatalog.mjs"));

const { CARD_CATALOG } = await import(pathToFileURL(join(tmp, "cardCatalog.mjs")).href);
const designs = await import(pathToFileURL(join(tmp, "cardDesigns.mjs")).href);
const { designForCatalogCard, designCoverage, maskedDigits, ILLUSTRATIVE_NOTE } = designs;

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => (
  { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]
));

function patternCss(design) {
  const c = design.accentColor;
  switch (design.pattern) {
    case "waves": return `background-image:repeating-radial-gradient(circle at 110% 120%, transparent 0 34px, ${c}26 34px 36px);`;
    case "rings": return `background-image:repeating-radial-gradient(circle at 92% 4%, transparent 0 26px, ${c}33 26px 28px);`;
    case "diagonal":
    case "stripes": return `background-image:repeating-linear-gradient(115deg, transparent 0 44px, ${c}1f 44px 58px);`;
    case "dots": return `background-image:radial-gradient(${c}40 2px, transparent 2.6px);background-size:27px 26px;`;
    case "tiger": return `background-image:repeating-linear-gradient(100deg, transparent 0 26px, ${c}66 26px 34px, transparent 34px 62px);`;
    case "grid": return `background-image:linear-gradient(${c}1a 1px, transparent 1px),linear-gradient(90deg, ${c}1a 1px, transparent 1px);background-size:32px 34px;`;
    case "arc": return `background-image:radial-gradient(120% 90% at 50% 130%, transparent 62%, ${c}59 63%, transparent 66%);`;
    default: return "";
  }
}

function networkHtml(network, color) {
  const n = network.toLowerCase();
  if (n.includes("master")) {
    return `<svg viewBox="0 0 52 32" class="net-svg"><circle cx="20" cy="16" r="13" fill="#eb001b"/><circle cx="34" cy="16" r="13" fill="#f79e1b" fill-opacity=".85"/></svg>`;
  }
  if (n.includes("diners")) {
    return `<span class="net-diners"><svg viewBox="0 0 44 28" class="net-svg"><circle cx="16" cy="14" r="11" fill="none" stroke="${color}" stroke-width="2.4"/><circle cx="29" cy="14" r="11" fill="${color}" fill-opacity=".28" stroke="${color}" stroke-width="2.4"/></svg>Diners Club</span>`;
  }
  if (n.includes("visa")) return `<span class="net-visa">VISA</span>`;
  if (n.includes("rupay")) return `<span class="net-rupay">RuPay</span>`;
  if (n.includes("amex")) return `<span class="net-amex">AMEX</span>`;
  return `<span class="net-visa">${esc(network)}</span>`;
}

function cardHtml(card) {
  const design = designForCatalogCard(card);
  const vertical = design.layout === "vertical";
  const bg = design.texture === "solid" || design.texture === "matte"
    ? design.primaryColor
    : `linear-gradient(${design.gradientDirection}deg, ${design.primaryColor}, ${design.secondaryColor})`;
  const chipColors = {
    gold: "#f5e7c1,#d4af37,#9a7b24", silver: "#f4f6f8,#c7ccd4,#8a929c",
    dark: "#4a4a4a,#262626,#101010", pale: "#fdf6dd,#e9d8a6,#c9b478",
  }[design.chipStyle];
  return `<figure class="cell">
  <div class="card${vertical ? " vertical" : ""}" role="img"
    aria-label="${esc(card.bank)} ${esc(card.name)} ${card.type.toLowerCase()} card"
    style="background:${bg};color:${design.textColor}">
    <div class="pattern" style="${patternCss(design)}"></div>
    ${design.texture === "metallic" ? '<div class="metallic"></div>' : ""}
    <div class="gloss"></div>
    <div class="face">
      <div class="top">
        <div class="bankwrap"><div class="bank">${esc(card.bank)}</div><div class="name">${esc(card.name)}</div></div>
        ${design.networkPosition === "top-right"
          ? networkHtml(card.networks[0], design.textColor)
          : `<span class="type" style="border-color:${design.accentColor}">${card.type}</span>`}
      </div>
      <div class="chiprow">
        <span class="chip" style="background:linear-gradient(145deg,${chipColors})"></span>
        <svg viewBox="0 0 24 24" class="contactless" fill="none" stroke="${design.textColor}" stroke-width="2" stroke-linecap="round"><path d="M6 8.5a5 5 0 0 1 0 7"/><path d="M9.5 6a8.5 8.5 0 0 1 0 12"/><path d="M13 3.5a12 12 0 0 1 0 17"/></svg>
      </div>
      <div class="bottom">
        <div><div class="digits">${maskedDigits("1234")}</div><div class="expiry">VALID THRU&nbsp;&nbsp;12/28</div></div>
        ${design.networkPosition !== "top-right" ? networkHtml(card.networks[0], design.textColor) : ""}
      </div>
    </div>
  </div>
  <figcaption>
    <strong>${esc(card.bank)} ${esc(card.name)}</strong>
    <span>${card.type} · ${esc(card.networks.join(" / "))} · ${esc(card.tier)}${card.placeholder ? " · placeholder" : ""}</span>
    <span class="note">${design.source === "hand" ? "Hand-matched" : "Auto-generated"} — ${esc(design.note)}</span>
    <span class="meta">${design.texture} · ${design.pattern} pattern · ${design.layout} · chip ${design.chipStyle} · ${design.primaryColor} → ${design.secondaryColor}</span>
  </figcaption>
</figure>`;
}

const coverage = designCoverage();
const byBank = new Map();
for (const card of CARD_CATALOG) {
  if (!byBank.has(card.bank)) byBank.set(card.bank, []);
  byBank.get(card.bank).push(card);
}

const sections = [...byBank.entries()].map(([bank, cards]) => `
<section>
  <h2>${esc(bank)} <span>${cards.length} card${cards.length > 1 ? "s" : ""}</span></h2>
  <div class="grid">${cards.map(cardHtml).join("\n")}</div>
</section>`).join("\n");

const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>My Card Offers — Card design preview (${coverage.total} catalog cards)</title>
<style>
  *{box-sizing:border-box} body{margin:0;background:#000;color:#f7f3e9;font-family:Inter,system-ui,sans-serif;padding:28px 20px 60px}
  header{max-width:1180px;margin:0 auto 8px} h1{font-family:Georgia,serif;font-size:34px;margin:0 0 8px}
  .sub{color:#b8b2a4;line-height:1.6;max-width:760px} .gold{color:#d4af37}
  section{max-width:1180px;margin:34px auto 0} h2{font-family:Georgia,serif;font-size:24px;border-bottom:1px solid #2b2820;padding-bottom:8px}
  h2 span{font-family:Inter,system-ui,sans-serif;font-size:13px;color:#b8b2a4;font-weight:400}
  .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:26px 22px;margin-top:20px;align-items:start}
  .cell{margin:0} figcaption{display:flex;flex-direction:column;gap:2px;margin-top:10px;font-size:13px;color:#b8b2a4}
  figcaption strong{color:#f7f3e9;font-size:14px} .note{color:#e9d8a6} .meta{font-size:11.5px;opacity:.75}
  .card{position:relative;aspect-ratio:85.6/54;border-radius:18px;overflow:hidden;box-shadow:0 24px 44px -20px rgba(0,0,0,.8),inset 0 1px 0 rgba(255,255,255,.18)}
  .card.vertical{aspect-ratio:54/85.6;width:56%;margin:0 auto}
  .pattern,.metallic,.gloss{position:absolute;inset:0;pointer-events:none}
  .metallic{background:linear-gradient(115deg,transparent 30%,rgba(255,255,255,.14) 45%,transparent 60%),linear-gradient(0deg,rgba(0,0,0,.28),transparent 45%)}
  .gloss{background:radial-gradient(420px circle at 72% 14%,rgba(255,255,255,.2),transparent 46%)}
  .face{position:relative;height:100%;display:flex;flex-direction:column;justify-content:space-between;padding:6% 6.5%}
  .top,.bottom{display:flex;justify-content:space-between;align-items:flex-start;gap:12px}
  .bottom{align-items:flex-end}
  .bank{font-size:11px;font-weight:700;letter-spacing:.18em;text-transform:uppercase;opacity:.92}
  .name{font-family:Georgia,serif;font-size:19px;font-weight:600;line-height:1.15;margin-top:3px}
  .type{font-size:10px;font-weight:600;letter-spacing:.14em;text-transform:uppercase;border:1px solid;border-radius:999px;padding:4px 10px;white-space:nowrap}
  .chiprow{display:flex;align-items:center;gap:12px}
  .chip{width:44px;height:32px;border-radius:6px;box-shadow:inset 0 0 0 1px rgba(0,0,0,.35);position:relative}
  .chip:after{content:"";position:absolute;inset:33% 0;border-top:1.5px solid rgba(0,0,0,.35);border-bottom:1.5px solid rgba(0,0,0,.35)}
  .contactless{width:22px;height:22px;opacity:.85}
  .digits{font-family:ui-monospace,Menlo,monospace;font-size:15px;letter-spacing:.16em;white-space:nowrap;text-shadow:0 1px 2px rgba(0,0,0,.35)}
  .expiry{font-size:10.5px;opacity:.8;margin-top:5px;letter-spacing:.08em}
  .net-visa{font-weight:800;font-style:italic;letter-spacing:.14em;font-size:18px}
  .net-rupay{font-weight:800;font-style:italic;font-size:18px;border-bottom:3px solid #f58220}
  .net-amex{font-weight:800;letter-spacing:.22em;font-size:14px;border:1.6px solid currentColor;border-radius:4px;padding:3px 7px 3px 9px}
  .net-diners{display:inline-flex;align-items:center;gap:6px;font-size:12px;font-weight:600}
  .net-svg{width:46px;height:auto;display:block}
  footer{max-width:1180px;margin:44px auto 0;color:#b8b2a4;font-size:13px;line-height:1.7;border-top:1px solid #2b2820;padding-top:16px}
</style></head><body>
<header>
  <p class="gold" style="letter-spacing:.3em;font-size:11px;text-transform:uppercase">My Card Offers · Review preview</p>
  <h1>Card design preview</h1>
  <p class="sub">All <strong>${coverage.total} catalog cards</strong> rendered in code from the design configs in
  <code>src/data/cardDesigns.ts</code> — ${coverage.handNamedCredit}/${coverage.namedCredit} named credit cards hand-matched to their real
  colour schemes; the rest (incl. debit tier placeholders) auto-generated from bank brand colour + tier.
  Hand-matched total across the catalog: ${coverage.hand}; auto-generated: ${coverage.fallback}.
  No card images or bank logos are used; bank names are styled text and network marks are simple renditions.</p>
  <p class="sub"><em>${ILLUSTRATIVE_NOTE}</em></p>
</header>
${sections}
<footer>Generated by <code>scripts/generate-card-preview.mjs</code> from the same config source the app renders
(src/data/cardDesigns.ts + src/data/cardCatalog.ts), so this page cannot drift from the app.
Digits shown are a masked sample (•••• 1234). Nothing here is pushed or deployed — for Krish's review.</footer>
</body></html>`;

writeFileSync(out, html);
console.log(`Wrote ${out}`);
console.log(`Catalog cards: ${coverage.total} · hand-matched: ${coverage.hand} · fallback: ${coverage.fallback} · named credit hand-matched: ${coverage.handNamedCredit}/${coverage.namedCredit}`);
