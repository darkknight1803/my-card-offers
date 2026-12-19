// Quality Inspector CLI: audits the bundled catalogue (duplicates, sources,
// eligibility conflicts, invalid values, expired-active, freshness) and
// prints a ranked improvement backlog. Read-only; --write regenerates
// docs/IMPROVEMENT_BACKLOG.md. Run: node scripts/quality-audit.mjs [--write]
import { readFileSync, writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import ts from "typescript";

const root = new URL("..", import.meta.url).pathname;
const tmp = mkdtempSync(join(tmpdir(), "mco-qa-"));
const transpile = (rel, out, rewrite) => {
  let src = readFileSync(join(root, rel), "utf8");
  if (rewrite) src = rewrite(src);
  writeFileSync(join(tmp, out), ts.transpileModule(src, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  }).outputText);
};
transpile("src/data/catalogue.ts", "catalogue.mjs");
transpile("src/data/catalogueData.ts", "catalogueData.mjs", (s) => s.replace("./catalogue", "./catalogue.mjs"));
transpile("src/lib/research.ts", "research.mjs");
const { CATALOGUE } = await import(pathToFileURL(join(tmp, "catalogueData.mjs")).href);
const research = await import(pathToFileURL(join(tmp, "research.mjs")).href);

const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
const issues = research.qualityAuditDetailed(CATALOGUE, today);
const backlog = research.improvementBacklog(CATALOGUE, today);
const cov = research.coverageMap(CATALOGUE, today);
const queue = research.generateResearchQueue(CATALOGUE, today, { limit: 15 });
const bySev = (s) => issues.filter((i) => i.severity === s).length;

const lines = [
  "# Improvement Backlog (Quality Inspector)",
  "",
  `Generated ${today} by \`node scripts/quality-audit.mjs --write\` from the bundled catalogue (${CATALOGUE.length} offers). Ranked by severity × user/financial impact. Regenerate after each research cycle; do not hand-edit counts.`,
  "",
  `Quality issues: **${issues.length}** (high ${bySev("high")} · medium ${bySev("medium")} · low ${bySev("low")}). High-severity issues must be zero before calling the catalogue clean.`,
  "",
  "## Ranked backlog",
  "",
  "| # | Item | Severity | Count | Impact | Action |",
  "|---|---|---|---|---|---|",
  ...backlog.map((b, i) => `| ${i + 1} | ${b.title} | ${b.severity} | ${b.count} | ${b.impact} | ${b.action} |`),
  "",
  "## Coverage gaps",
  "",
  `- Zero-coverage sources (${cov.zeroCoverageSources.length}): ${cov.zeroCoverageSources.join(", ") || "none"}`,
  `- Thin categories (≤2 live): ${cov.thinCategories.join(", ") || "none"}`,
  "",
  "## Next research queue (priority-scored)",
  "",
  "| Score | Band | Job | Target | Why |",
  "|---|---|---|---|---|",
  ...queue.map((j) => `| ${j.score} | ${j.band} | ${j.kind} | ${j.target || "all"} | ${j.reasons.join(", ") || j.note} |`),
  "",
  "## High/medium issues (detail)",
  "",
  ...(issues.filter((i) => i.severity !== "low").slice(0, 60)
    .map((i) => `- [${i.severity}] \`${i.offerId}\` (${i.category}): ${i.issue} → ${i.fix}`)),
  "",
];
const md = lines.join("\n");
if (process.argv.includes("--write")) {
  writeFileSync(join(root, "docs/IMPROVEMENT_BACKLOG.md"), md);
  console.log("wrote docs/IMPROVEMENT_BACKLOG.md");
}
console.log(md);
process.exit(bySev("high") > 0 ? 1 : 0);
