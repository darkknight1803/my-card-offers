// ============================================================================
// Indexable static SEO pages from the REAL bundled catalogue.
// ----------------------------------------------------------------------------
// The app itself is a hash-routed SPA (one indexable URL). This generator
// emits crawlable static pages at build time into dist/:
//   /offers/                          hub linking every group below
//   /offers/banks/<slug>/             live verified offers per issuer
//   /offers/merchants/<slug>/         live verified offers per merchant
//   /offers/categories/<slug>/        live verified offers per category
// plus a generated dist/sitemap.xml (root + every page above).
//
// Honesty rules: only verified offers live on the build date
// (validFrom <= today <= validTill, or no end date stated) are listed;
// every offer shows issuer, eligible cards, min/cap/code when stated,
// validity, last-verified date, terms and the official source link.
// Nothing is invented: no ratings, no counts beyond the listed offers,
// no "live feed" claim — pages state the catalogue verification date
// and tell readers to re-check the official page. /seo.js hides offers
// that expire after the build so a stale deploy never presents an
// expired offer as current to a JS-enabled visitor; a rebuild (daily
// research deploy) refreshes the static HTML itself.
//
// Runs automatically from vite.config.ts (closeBundle) and standalone:
//   node scripts/generate-seo-pages.mjs [--out dist] [--today yyyy-mm-dd]
// ============================================================================
import { mkdirSync, writeFileSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import ts from "typescript";

export const SITE = "https://my-card-offers.vercel.app";

const esc = (v) => String(v ?? "")
  .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
  .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
export const slugify = (v) => String(v ?? "").toLowerCase()
  .normalize("NFKD").replace(/[̀-ͯ]/g, "")
  .replace(/&/g, " and ").replace(/['’]/g, "")
  .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "offers";
const inr = (v) => `₹${Number(v).toLocaleString("en-IN")}`;

async function loadCatalogue(root) {
  const tmp = mkdtempSync(join(tmpdir(), "mco-seo-"));
  const transpile = (rel, out, rewrite) => {
    let src = readFileSync(join(root, rel), "utf8");
    if (rewrite) src = rewrite(src);
    writeFileSync(join(tmp, out), ts.transpileModule(src, {
      compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
    }).outputText);
  };
  transpile("src/data/catalogue.ts", "catalogue.mjs");
  transpile("src/data/catalogueData.ts", "catalogueData.mjs",
    (src) => src.replace("./catalogue", "./catalogue.mjs"));
  const { CATALOGUE } = await import(pathToFileURL(join(tmp, "catalogueData.mjs")).href);
  const { localTodayISO } = await import(pathToFileURL(join(tmp, "catalogue.mjs")).href);
  return { CATALOGUE, localTodayISO };
}

export function liveVerifiedOffers(catalogue, today) {
  return catalogue.filter((o) => o && o.verified === true
    && (!o.validFrom || o.validFrom <= today)
    && (!o.validTill || o.validTill >= today)
    && /^https:\/\//.test(o.sourceUrl ?? ""));
}

/** Group offers; slug collisions get a numeric suffix, never overwrite. */
export function groupOffers(offers, keyOf) {
  const groups = new Map();
  const usedSlugs = new Map();
  for (const offer of offers) {
    const name = String(keyOf(offer) ?? "").trim();
    if (!name) continue;
    if (!groups.has(name)) {
      let slug = slugify(name);
      if (usedSlugs.has(slug) && usedSlugs.get(slug) !== name) {
        let n = 2;
        while (usedSlugs.has(`${slug}-${n}`)) n++;
        slug = `${slug}-${n}`;
      }
      usedSlugs.set(slug, name);
      groups.set(name, { name, slug, offers: [] });
    }
    groups.get(name).offers.push(offer);
  }
  for (const g of groups.values()) {
    g.offers.sort((a, b) => String(a.validTill ?? "9999-12-31").localeCompare(String(b.validTill ?? "9999-12-31"))
      || a.merchant.localeCompare(b.merchant));
    g.lastVerified = g.offers.map((o) => o.lastVerified).filter(Boolean).sort().at(-1) ?? "";
  }
  return [...groups.values()].sort((a, b) => b.offers.length - a.offers.length || a.name.localeCompare(b.name));
}

function offerCard(o) {
  const facts = [
    o.minSpend != null ? `Minimum spend ${inr(o.minSpend)}` : "Minimum spend not stated on source",
    o.maxBenefit != null ? `Maximum benefit ${inr(o.maxBenefit)}` : null,
    o.code ? `Code ${o.code}` : null,
    o.emiOnly ? "EMI transactions only" : null,
    o.validTill ? `Valid till ${o.validTill}` : "No end date stated on source",
    `Last verified ${o.lastVerified}`,
  ].filter(Boolean);
  return `<article class="offer" data-valid-till="${esc(o.validTill ?? "")}">
<h3>${esc(o.merchant)} — ${esc(o.title)}</h3>
<p class="meta">${esc(o.issuer)} · ${esc(o.category)} · Eligible: ${esc(o.eligibleCards)}</p>
<p>${facts.map(esc).join(" · ")}</p>
<p class="terms">${esc(o.terms)}</p>
<p><a href="${esc(o.sourceUrl)}" rel="noopener noreferrer" target="_blank">Official source — re-check before paying</a></p>
</article>`;
}

const STYLE = `body{font-family:system-ui,-apple-system,'Segoe UI',sans-serif;background:#080909;color:#FAFAF8;margin:0;line-height:1.6}
main{max-width:56rem;margin:0 auto;padding:2.5rem 1.25rem}h1{font-size:2rem;line-height:1.2}
a{color:#FAFAF8}.offer{border:1px solid #2a2a2a;border-radius:1rem;padding:1rem 1.25rem;margin:1rem 0}
.meta{color:#B8B6B0}.terms{color:#d8d6d0}nav{display:flex;flex-wrap:wrap;gap:.75rem;margin:1.5rem 0}
nav a{border:1px solid #2a2a2a;border-radius:999px;padding:.35rem .9rem;text-decoration:none}
footer{color:#B8B6B0;margin-top:3rem;font-size:.9rem}`;

function page({ title, description, canonical, heading, intro, offers, links, today }) {
  const itemList = {
    "@context": "https://schema.org", "@type": "ItemList",
    name: heading, numberOfItems: offers.length,
    itemListElement: offers.slice(0, 50).map((o, i) => ({
      "@type": "ListItem", position: i + 1,
      name: `${o.merchant} — ${o.title}`, url: o.sourceUrl,
    })),
  };
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}" />
<link rel="canonical" href="${esc(canonical)}" />
<meta name="robots" content="index, follow" />
<meta property="og:type" content="website" />
<meta property="og:site_name" content="My Card Offers" />
<meta property="og:title" content="${esc(title)}" />
<meta property="og:description" content="${esc(description)}" />
<meta property="og:url" content="${esc(canonical)}" />
<meta property="og:image" content="${SITE}/icon-512.png" />
<meta name="twitter:card" content="summary" />
<link rel="icon" href="/icon.svg" type="image/svg+xml" />
<style>${STYLE}</style>
<script type="application/ld+json">${JSON.stringify(itemList).replace(/</g, "\\u003c")}</script>
<script src="/seo.js" defer></script>
</head>
<body>
<main>
<p><a href="/">My Card Offers</a> · <a href="/offers/">All verified offers</a></p>
<h1>${esc(heading)}</h1>
<p>${esc(intro)}</p>
<p class="meta"><span data-live-count>${offers.length}</span> verified offer${offers.length === 1 ? "" : "s"} listed, checked on official bank, card-network or merchant pages. Catalogue snapshot generated ${esc(today)}; offers can change or be withdrawn — always re-check the official source before paying. Last-4 digits only in the app, no bank login.</p>
<nav aria-label="Browse offers">${links.map((l) => `<a href="${esc(l.href)}">${esc(l.label)}</a>`).join("")}</nav>
${offers.map(offerCard).join("\n")}
<p data-all-expired hidden>All offers on this page have expired since it was generated. Open the app for the current verified catalogue.</p>
<footer><p><a href="/#offers">Open My Card Offers</a> · <a href="/#finder">Best-card finder</a> · Verified offers with official source, terms, expiry and last-verified date. Hindi + English.</p></footer>
</main>
</body>
</html>
`;
}

export async function generateSeoPages({ root, outDir, today }) {
  const { CATALOGUE, localTodayISO } = await loadCatalogue(root);
  const day = today ?? localTodayISO();
  const offers = liveVerifiedOffers(CATALOGUE, day);
  const banks = groupOffers(offers, (o) => o.issuer);
  const merchants = groupOffers(offers, (o) => o.merchant);
  const categories = groupOffers(offers, (o) => o.category);
  const sections = [
    { dir: "banks", label: "Bank", groups: banks,
      heading: (g) => `${g.name} card offers in India`,
      intro: (g) => `Verified ${g.name} credit and debit card offers, each with eligible cards, terms, expiry and the official source link.` },
    { dir: "merchants", label: "Merchant", groups: merchants,
      heading: (g) => `${g.name} card offers in India`,
      intro: (g) => `Verified bank-card offers at ${g.name}, each with eligible cards, terms, expiry and the official source link.` },
    { dir: "categories", label: "Category", groups: categories,
      heading: (g) => `${g.name} card offers in India`,
      intro: (g) => `Verified ${g.name.toLowerCase()} offers for Indian bank cards, each with eligible cards, terms, expiry and the official source link.` },
  ];
  const urls = [{ loc: `${SITE}/`, lastmod: day, priority: "1.0" },
    { loc: `${SITE}/offers/`, lastmod: day, priority: "0.9" }];
  const write = (rel, html) => {
    const path = join(outDir, rel);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, html);
  };
  const hubLinks = sections.flatMap((s) => s.groups.slice(0, 40)
    .map((g) => ({ href: `/offers/${s.dir}/${g.slug}/`, label: `${g.name} (${g.offers.length})` })));
  write("offers/index.html", page({
    title: "Verified card offers in India by bank, merchant and category — My Card Offers",
    description: "Browse verified Indian bank card offers by bank, merchant and category — official source, terms, expiry and last-verified date on every offer.",
    canonical: `${SITE}/offers/`,
    heading: "Verified card offers in India",
    intro: "Every offer below was checked on an official bank, card-network or merchant page. Pick a bank, merchant or category, or open the app to match offers to your own cards (last 4 digits only).",
    offers: [...offers].sort((a, b) => String(a.validTill ?? "9999").localeCompare(String(b.validTill ?? "9999"))).slice(0, 60),
    links: hubLinks, today: day,
  }));
  let pages = 1;
  for (const section of sections) {
    for (const g of section.groups) {
      const rel = `offers/${section.dir}/${g.slug}/index.html`;
      const siblings = section.groups.filter((x) => x !== g).slice(0, 24)
        .map((x) => ({ href: `/offers/${section.dir}/${x.slug}/`, label: x.name }));
      write(rel, page({
        title: `${section.heading(g)} — verified, with terms & expiry | My Card Offers`,
        description: `${g.offers.length} verified ${g.name} offer${g.offers.length === 1 ? "" : "s"} for Indian cards with eligible cards, minimum spend, caps, expiry, last-verified date and official source links.`,
        canonical: `${SITE}/offers/${section.dir}/${g.slug}/`,
        heading: section.heading(g), intro: section.intro(g),
        offers: g.offers, links: siblings, today: day,
      }));
      urls.push({ loc: `${SITE}/offers/${section.dir}/${g.slug}/`,
        lastmod: g.lastVerified || day, priority: section.dir === "merchants" ? "0.6" : "0.8" });
      pages++;
    }
  }
  const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<!-- Generated at build time by scripts/generate-seo-pages.mjs from the
     real verified catalogue. Hash routes are app states and are not listed. -->
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `  <url>\n    <loc>${esc(u.loc)}</loc>\n    <lastmod>${esc(u.lastmod)}</lastmod>\n    <priority>${u.priority}</priority>\n  </url>`).join("\n")}
</urlset>
`;
  writeFileSync(join(outDir, "sitemap.xml"), sitemap);
  return { pages, offers: offers.length, banks: banks.length,
    merchants: merchants.length, categories: categories.length, urls: urls.length, today: day };
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  const root = new URL("..", import.meta.url).pathname;
  const args = process.argv.slice(2);
  const opt = (name, fallback) => {
    const i = args.indexOf(name);
    return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
  };
  const outDir = join(root, opt("--out", "dist"));
  const result = await generateSeoPages({ root, outDir, today: opt("--today", undefined) });
  console.log(`SEO pages: ${result.pages} pages, ${result.offers} live verified offers, `
    + `${result.banks} banks, ${result.merchants} merchants, ${result.categories} categories, `
    + `sitemap ${result.urls} URLs -> ${outDir}`);
}
