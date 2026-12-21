// Route-level chunk: Admin panel + AI Research Centre + brand manager.
// Lazy-loaded from App; research pipeline (src/lib/research.ts) ships only here.
import { useState } from "react";
import { Download, ExternalLink, Lock, Plus, Search, ShieldCheck, Sparkles, Trash2, Upload } from "lucide-react";
import { BrandBadge, BrandOfferCard, BrandSticker, NetworkLogo } from "./Brand";
import { Field, Row, Sheet, btnGhost, btnPrimary, cardCls, chipCls, inputCls } from "./ui";
import { CATEGORIES, fmtDate, todayISO, uid } from "../lib/format";
import { CARD_CATALOG, CATALOG_BANKS } from "../data/cardCatalog";
import { isCatalogueLive, offerVerificationStatus, type CatalogueOffer } from "../data/catalogue";
import { hashPin, verifyPin } from "../lib/logic";
import type { BrandEntry, BrandOverride } from "../data/brandRegistry";
import {
  RESEARCH_CAPABILITIES, SOURCE_DIRECTORY, budgetSnapshot, candidateToAdminOffer,
  coverageMap, emptyResearchState, generateResearchQueue, improvementBacklog,
  nextRunISO, normaliseCandidate, normaliseResearchState, qualityAudit, researchStats,
  transition, validateCandidate, type OfferCandidate, type ResearchJob, type ResearchState,
} from "../lib/research";
import { GenericForm, download, type AppCtx } from "../App";
import type { D, Rec } from "../lib/types";

export function AdminPanel({ ctx }: { ctx: AppCtx }) {
  const cloudAdmin = ctx.cloud?.role === "admin";
  const [unlocked, setUnlocked] = useState(false);
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<Rec | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [importMsg, setImportMsg] = useState("");
  const adminHash: string = ctx.settings.adminHash ?? "";

  const unlock = async () => {
    if (password.length < 8) { setError("Admin password must be at least 8 characters."); return; }
    if (!adminHash) {
      ctx.patchSettings({ adminHash: await hashPin(password) });
      setUnlocked(true); setPassword("");
      ctx.toast("Admin password set for this device");
      return;
    }
    if (await verifyPin(password, adminHash)) { setUnlocked(true); setPassword(""); setError(""); }
    else setError("Wrong admin password.");
  };

  if (!unlocked && !cloudAdmin) {
    return (
      <section className={`${cardCls} panel-pad`} aria-label="Admin panel">
        <h2 className="flex items-center gap-2 font-bold text-[var(--text)]"><Lock size={18} className="text-[var(--accent)]" /> Device admin (local)</h2>
        <p className="mt-1 text-sm text-[var(--dim)]">
          {ctx.cloud
            ? "Your Supabase account is not an admin, so catalogue publishing is locked. The local password below only manages offers on this device."
            : adminHash ? "Enter the admin password for this device." : "Set an admin password for this device to manage offers and reviews."}
          {" "}Publishing to all users needs the Supabase admin role (see README).
        </p>
        <div className="mt-3 flex flex-wrap items-end gap-2">
          <Field label="Admin password">
            <input aria-label="Admin password" type="password" className={inputCls} value={password}
              onChange={(e) => setPassword(e.target.value)} placeholder="At least 8 characters" />
          </Field>
          <button type="button" className={btnPrimary} onClick={() => void unlock()}>{adminHash ? "Unlock" : "Set password & open"}</button>
        </div>
        {error && <p role="alert" className="mt-2 text-sm font-medium text-[var(--bad)]">{error}</p>}
      </section>
    );
  }

  const pendingReports = ctx.reports.filter((r) => r.data.status === "pending");
  const pendingSuggestions = ctx.suggestions.filter((r) => r.data.status === "pending");

  const importOffers = async (file: File) => {
    try {
      const text = await file.text();
      let rows: D[] = [];
      if (file.name.toLowerCase().endsWith(".csv")) {
        const [head, ...lines] = text.trim().split(/\r?\n/);
        const cols = (head ?? "").split(",").map((c) => c.trim());
        rows = lines.filter(Boolean).map((line) => {
          const vals = line.split(",").map((v) => v.trim().replace(/^"|"$/g, ""));
          return Object.fromEntries(cols.map((c, i) => [c, vals[i] ?? ""]));
        });
      } else {
        const parsed = JSON.parse(text);
        rows = Array.isArray(parsed) ? parsed : parsed.offers;
        if (!Array.isArray(rows)) throw new Error("JSON must be a list of offers or { offers: [...] }");
      }
      let added = 0;
      for (const r of rows) {
        if (!r.merchant || !r.title || !/^https:\/\//.test(String(r.sourceUrl ?? ""))) continue;
        ctx.save("adminOffer", uid("admin-offer"), {
          merchant: r.merchant, title: r.title, category: r.category ?? "Other",
          issuer: r.issuer ?? r.bank ?? "", terms: r.terms ?? r.title,
          discountType: r.discountType ?? "percent", discountValue: Number(r.discountValue) || 0,
          minSpend: Number(r.minSpend) || 0, maxBenefit: Number(r.maxBenefit) || 0,
          code: r.code ?? "", validFrom: r.validFrom ?? r.startDate ?? "",
          validTill: r.validTill ?? r.expiry ?? "", sourceUrl: r.sourceUrl,
          sourceType: r.sourceType ?? "bank", scope: r.scope ?? "bank", timing: r.timing ?? "",
          emiOnly: r.emiOnly === true || r.emiOnly === "true",
          verified: r.verified === true || r.verified === "true",
          lastVerified: r.lastVerified ?? todayISO(), status: "active",
        });
        added++;
      }
      setImportMsg(`Imported ${added} of ${rows.length} rows (rows without merchant/title/https source were skipped).`);
    } catch (err) {
      setImportMsg(err instanceof Error ? err.message : "Import failed — check the file format.");
    }
  };

  return (
    <section className={`${cardCls} panel-pad`} aria-label="Admin panel">
      <div className="flex flex-col items-stretch gap-3 min-[560px]:flex-row min-[560px]:items-center min-[560px]:justify-between">
        <h2 className="flex items-center gap-2 font-bold text-[var(--text)]"><ShieldCheck size={18} className="text-[var(--accent)]" /> Device admin (local)</h2>
        {!cloudAdmin && <button type="button" className={btnGhost} onClick={() => setUnlocked(false)}>Lock admin</button>}
      </div>
      <p className="mt-1 text-sm text-[var(--dim)]">
        {cloudAdmin
          ? "Supabase admin: offers and catalog cards you save publish to all users; reports/suggestions from signed-in users land in the review queue."
          : "Local admin for this device. Offers you add appear in Verified offers (labelled Unverified until you mark them verified)." }
      </p>

      <h3 className="mt-5 font-bold text-[var(--text)]">Review queue ({pendingReports.length + pendingSuggestions.length})</h3>
      {pendingReports.length + pendingSuggestions.length === 0 && <p className="text-sm text-[var(--dim)]">Nothing waiting for review.</p>}
      <div className="divide-y divide-[var(--border)]">
        {pendingReports.map((r) => (
          <Row key={r.id} title={`Report: ${r.data.merchant}`} leading={<BrandBadge name={String(r.data.merchant)} kind="merchant" brands={ctx.brands} showName={false} />} sub={`${r.data.reason} · ${r.data.title}${r.data.note ? ` · ${r.data.note}` : ""}`}
            right={(
              <span className="flex gap-2">
                <button type="button" className={btnGhost} onClick={() => {
                  // Expire the reported offer locally if it is an admin offer;
                  // catalogue offers are hidden via an expiry override record.
                  const target = ctx.adminOffers.find((o) => o.id === r.data.offerId);
                  if (target) ctx.save("adminOffer", target.id, { ...target.data, validTill: "2000-01-01", status: "expired" });
                  ctx.save("report", r.id, { ...r.data, status: "actioned" });
                  ctx.toast(target ? "Offer expired" : "Report actioned — catalogue fix needs a data update");
                }}>Expire offer</button>
                <button type="button" className={btnGhost} onClick={() => ctx.save("report", r.id, { ...r.data, status: "dismissed" })}>Dismiss</button>
              </span>
            )} />
        ))}
        {pendingSuggestions.map((r) => (
          <Row key={r.id} title={`Suggestion: ${r.data.merchant}`} leading={<BrandBadge name={String(r.data.merchant)} kind="merchant" brands={ctx.brands} showName={false} />} sub={`${r.data.title} · ${r.data.bank} · ${r.data.sourceUrl}`}
            right={(
              <span className="flex gap-2">
                <button type="button" className={btnGhost} onClick={() => {
                  ctx.save("adminOffer", uid("admin-offer"), {
                    merchant: r.data.merchant, title: r.data.title, category: "Other",
                    issuer: r.data.bank, terms: r.data.title, discountType: "percent", discountValue: 0,
                    minSpend: 0, maxBenefit: 0, code: "", validFrom: "", validTill: r.data.expiry ?? "",
                    sourceUrl: r.data.sourceUrl, sourceType: "bank", scope: "bank", timing: "",
                    emiOnly: false, verified: false, lastVerified: todayISO(), status: "active",
                  });
                  ctx.save("suggestion", r.id, { ...r.data, status: "approved" });
                  ctx.toast("Approved as Unverified — edit it to add terms and verify");
                }}>Approve</button>
                <button type="button" className={btnGhost} onClick={() => ctx.save("suggestion", r.id, { ...r.data, status: "rejected" })}>Reject</button>
              </span>
            )} />
        ))}
      </div>

      {(() => {
        const queue = ctx.allCatalogue.filter((o) => {
          const st = String(offerVerificationStatus(o)).toLowerCase();
          return !(st.includes("verif") && !st.includes("un") && !st.includes("review") && !st.includes("pending")) && !st.includes("expir");
        });
        const expired = ctx.allCatalogue.filter((o) => !isCatalogueLive(o));
        return (
          <>
            <h3 className="mt-5 font-bold text-[var(--text)]">Verification queue ({queue.length})</h3>
            <p className="mt-1 text-sm text-[var(--dim)]">
              Offers that are unverified or under review. Admin-added offers can be verified here;
              bundled catalogue entries need a data update in code. Reports and suggestions are in
              the review queue above.
            </p>
            {queue.length === 0 && <p className="py-2 text-sm text-[var(--dim)]">Everything live is verified.</p>}
            <div className="divide-y divide-[var(--border)]">
              {queue.map((o) => {
                const rec = ctx.adminOffers.find((r) => r.id === o.id);
                return (
                  <Row key={o.id} title={`${o.merchant} — ${o.title}`} leading={<BrandBadge name={o.merchant} kind="merchant" brands={ctx.brands} showName={false} />}
                    sub={`${o.issuer} · ${String(offerVerificationStatus(o))} · last verified ${o.lastVerified ? fmtDate(o.lastVerified) : "not stated"}`}
                    right={rec ? (
                      <span className="flex gap-2">
                        <button type="button" className={btnGhost} onClick={() => {
                          ctx.save("adminOffer", rec.id, { ...rec.data, verified: true, lastVerified: todayISO() });
                          ctx.toast("Offer marked verified");
                        }}>Approve / verify</button>
                        <button type="button" className={btnGhost} onClick={() => {
                          ctx.save("adminOffer", rec.id, { ...rec.data, validTill: "2000-01-01", status: "expired" });
                          ctx.toast("Offer rejected (expired)");
                        }}>Reject</button>
                      </span>
                    ) : <span className={`${chipCls} bg-[var(--surface2)] text-[var(--dim)]`}>Bundled catalogue</span>} />
                );
              })}
            </div>
            <h3 className="mt-5 font-bold text-[var(--text)]">Expired offers ({expired.length})</h3>
            {expired.length === 0 && <p className="py-2 text-sm text-[var(--dim)]">No expired offers in the catalogue.</p>}
            <div className="divide-y divide-[var(--border)]">
              {expired.slice(0, 20).map((o) => (
                <Row key={o.id} title={`${o.merchant} — ${o.title}`} leading={<BrandBadge name={o.merchant} kind="merchant" brands={ctx.brands} showName={false} />}
                  sub={`${o.issuer} · till ${o.validTill ? fmtDate(o.validTill) : "not stated"}`}
                  right={<span className={`${chipCls} bg-red-500/15 text-[var(--bad)]`}>Expired</span>} />
              ))}
            </div>
            {expired.length > 20 && <p className="py-2 text-xs text-[var(--dim)]">+{expired.length - 20} more expired offers.</p>}
          </>
        );
      })()}

      <h3 className="mt-5 font-bold text-[var(--text)]">Admin offers ({ctx.adminOffers.length})</h3>
      <div className="mt-2 flex flex-wrap gap-2">
        <button type="button" className={btnPrimary} onClick={() => { setEditing(null); setShowForm(true); }}><Plus size={16} /> Add offer</button>
        <label className={`${btnGhost} cursor-pointer`}>
          <Upload size={16} /> Import CSV/JSON
          <input type="file" accept=".csv,.json,application/json,text/csv" className="sr-only" aria-label="Import offers CSV or JSON"
            onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void importOffers(f); }} />
        </label>
        <button type="button" className={btnGhost} onClick={() => download("offers-catalogue.json",
          JSON.stringify(ctx.allCatalogue, null, 2), "application/json")}>
          <Download size={16} /> Export catalogue JSON
        </button>
      </div>
      {importMsg && <p className="mt-2 text-sm text-[var(--dim)]">{importMsg}</p>}
      <p className="mt-1 text-xs text-[var(--dim)]">CSV columns: merchant,title,category,issuer,discountType,discountValue,minSpend,maxBenefit,code,validFrom,validTill,sourceUrl,sourceType,scope,timing,emiOnly,verified</p>
      <div className="divide-y divide-[var(--border)]">
        {ctx.adminOffers.map((r) => (
          <Row key={r.id} title={`${r.data.merchant} — ${r.data.title}`} leading={<BrandBadge name={String(r.data.merchant)} kind="merchant" brands={ctx.brands} showName={false} />}
            sub={`${r.data.issuer} · ${r.data.verified ? `Verified ${fmtDate(r.data.lastVerified)}` : "Unverified"} · till ${r.data.validTill ? fmtDate(r.data.validTill) : "not stated"}`}
            right={(
              <span className="flex gap-2">
                <button type="button" className={btnGhost} onClick={() => ctx.save("adminOffer", r.id,
                  { ...r.data, verified: !r.data.verified, lastVerified: todayISO() })}>
                  {r.data.verified ? "Unverify" : "Verify"}
                </button>
                <button type="button" className={btnGhost} onClick={() => { setEditing(r); setShowForm(true); }}>Edit</button>
                <button type="button" className={btnGhost} onClick={() => ctx.save("adminOffer", r.id,
                  { ...r.data, validTill: "2000-01-01", status: "expired" })}>Expire</button>
                <button type="button" aria-label={`Delete ${r.data.merchant} admin offer`} className={btnGhost} onClick={() => ctx.remove(r)}><Trash2 size={16} /></button>
              </span>
            )} />
        ))}
        {ctx.adminOffers.length === 0 && <p className="py-2 text-sm text-[var(--dim)]">No admin-added offers yet. The built-in verified catalogue ships in code.</p>}
      </div>

      <AdminResearchCentre ctx={ctx} />

      <AdminBrandManager ctx={ctx} />

      <h3 className="mt-5 font-bold text-[var(--text)]">Card catalog</h3>
      <p className="text-sm text-[var(--dim)]">
        {CATALOG_BANKS.length} banks/issuers · {CARD_CATALOG.length} seed cards
        ({CARD_CATALOG.filter((c) => !c.placeholder).length} named credit + {CARD_CATALOG.filter((c) => c.placeholder).length} generic debit placeholders)
        {ctx.catalogCards.length > 0 ? ` · ${ctx.catalogCards.length} admin-added` : ""}.
      </p>
      <AdminCatalogForm ctx={ctx} />

      {showForm && (
        <Sheet title={editing ? "Edit admin offer" : "Add admin offer"} onClose={() => setShowForm(false)} wide>
          <AdminOfferForm ctx={ctx} rec={editing ?? undefined} onClose={() => setShowForm(false)} />
        </Sheet>
      )}
    </section>
  );
}

/** AI Research Centre (admin only). Local-first research state persisted in
 *  settings.researchState; shape mirrors supabase/migration-2026-12-research.sql
 *  so it can sync to offer_candidates/research_jobs/research_runs once the
 *  owner deploys the migration + Edge Function. Until then Muse scheduled
 *  jobs run cycles and push verified catalogue updates — statuses below say
 *  so truthfully; nothing here claims a server job ran. */
const INITIAL_RESEARCH_RUN = {
  id: "run-2026-12-19-initial", startedAt: "2026-12-19T02:58:00+05:30",
  finishedAt: "2026-12-19T03:30:00+05:30", trigger: "initial-cycle (Muse research)",
  sourcesChecked: 18, discovered: 18, verified: 6, rejected: 5,
  duplicatesPrevented: 0, updated: 6, errors: [] as string[],
  summary: "13 new offers verified on official pages; 6 published to catalogue (schema-safe), 7 slab/product-wise + 5 incomplete held in queue. See docs/RESEARCH_LOG.md.",
};
const INITIAL_CANDIDATES: [string, string, string, string][] = [
  // merchant, issuer, title, sourceUrl — verified on official page but held:
  // slab/product-wise terms or missing fields the schema cannot state honestly yet.
  ["Apple", "ICICI Bank", "Instant cashback up to ₹15,000 (product-wise slabs) — held: slab schema needed", "https://www.icicibank.com/campaigns/bonanza/assets/images/Terms_and_Conditions.pdf"],
  ["Google Pixel", "ICICI Bank", "Instant discount up to ₹10,000 (product-wise slabs) — held: slab schema needed", "https://www.icicibank.com/campaigns/bonanza/assets/images/Terms_and_Conditions.pdf"],
  ["OnePlus", "ICICI Bank", "Up to ₹4,000 instant discount — held: min spend not stated, up-to flat would over-claim", "https://www.icicibank.com/campaigns/bonanza/assets/images/Terms_and_Conditions.pdf"],
  ["PhoneWale Ltd", "SBI Card", "Up to ₹8,500 instant discount (slabs) — held: slab schema needed", "https://www.sbicard.com/en/personal/offer/phonewale-dec26.page"],
  ["Bajaj Electronics", "SBI Card", "Up to ₹20,000 EMI instant discount (slabs) — held: slab schema needed", "https://www.sbicard.com/en/personal/offer/bajaj-electronics-dec26.page"],
  ["Big C Mobiles", "SBI Card", "Up to ₹10,000 instant discount (slabs) — held: slab schema needed", "https://www.sbicard.com/en/personal/offer/big-c-mobiles-dec26.page"],
  ["Apple", "Axis Bank", "Instant cashback up to ₹15,000 (product-wise) — held: slab schema needed", "https://www.axis.bank.in/docs/default-source/default-document-library/terms-and-conditions-for-apple-offer-on-axis-bank-cards.pdf"],
  ["ixigo", "Kotak Mahindra Bank", "EMI cashback up to ₹5,000 — held: %/slabs/min spend not in official T&C extract", "https://www.kotak.bank.in/en/offers/offers-app.html"],
  ["Yatra", "Kotak Mahindra Bank", "EMI instant discount up to ₹7,000 — held: %/slabs/min spend not confirmed", "https://www.kotak.bank.in/en/offers/offers-app.html"],
  ["Tata CLiQ Fashion", "HDFC Bank", "12% instant discount, MOV ₹3,000 — held: max cap/code/frequency unconfirmed", "https://www.hdfc.bank.in/ps/offers/tata-cliq-fashion-12-instant-discount-on-mov-of-rs-3000-1005352"],
  ["Amazon", "HDFC Bank", "EASYEMI instant discount up to ₹3,500 — held: %/min spend/tenure unconfirmed", "https://www.hdfc.bank.in/ps/offers/retail-stores/amazon"],
  ["Tata CLiQ", "Kotak Mahindra Bank", "12.5% instant discount — held: listing truncated, Fashion/Luxury split unclear", "https://www.kotak.bank.in/en/offers/offers-app.html"],
];
function seededResearchState(): ResearchState {
  const base = emptyResearchState();
  return {
    ...base,
    candidates: INITIAL_CANDIDATES.map(([merchant, issuer, title, sourceUrl]) =>
      normaliseCandidate({
        merchant, issuer, title, sourceUrl, status: "pending-verification",
        evidence: "Verified on official page 2026-12-19; held for schema/missing-field reasons — see docs/RESEARCH_LOG.md.",
        confidence: 0.8, discoveredAt: "2026-12-19T03:00:00+05:30",
      }, "2026-12-19T03:00:00+05:30")),
    runs: [INITIAL_RESEARCH_RUN],
    banksResearched: ["HDFC Bank", "ICICI Bank", "Axis Bank", "SBI Card", "Kotak Mahindra Bank"],
    merchantsResearched: ["Amazon", "Flipkart", "Myntra", "AJIO", "Tata CLiQ", "Nykaa", "Pepperfry", "Yatra", "Air India"],
    lastRunAt: INITIAL_RESEARCH_RUN.finishedAt,
  };
}

function AdminResearchCentre({ ctx }: { ctx: AppCtx }) {
  const stored = ctx.settings.researchState;
  const state: ResearchState = stored ? normaliseResearchState(stored) : seededResearchState();
  const [bankTarget, setBankTarget] = useState("HDFC Bank");
  const [merchantTarget, setMerchantTarget] = useState("Amazon");
  const [evidenceId, setEvidenceId] = useState<string | null>(null);
  const save = (next: ResearchState) => ctx.patchSettings({ researchState: next });
  const stats = researchStats(state);
  const liveVerified = ctx.allCatalogue.filter((o) => o.verified && isCatalogueLive(o)).length;
  const quality = qualityAudit(ctx.allCatalogue, todayISO());
  const nextRun = state.paused ? null
    : nextRunISO(state.lastRunAt, state.schedule.discoveryHours, new Date().toISOString());
  const queue = (kind: ResearchJob["kind"], target: string, note: string) => {
    if (state.paused) { ctx.toast(ctx.t("researchPausedNote")); return; }
    const job: ResearchJob = {
      id: uid("job"), kind, target, status: "queued",
      queuedAt: new Date().toISOString(), note,
    };
    save({ ...state, jobs: [job, ...state.jobs].slice(0, 50) });
    ctx.toast(`Queued: ${kind}${target ? ` — ${target}` : ""}. Muse scheduled cycle / Edge Function will run it; nothing is published unverified.`);
  };
  const review = (c: OfferCandidate, approve: boolean) => {
    if (!approve) {
      save({ ...state, candidates: state.candidates.map((x) => x.id === c.id
        ? { ...x, status: "rejected" as const, rejectionReason: "Rejected in Research Centre" } : x) });
      ctx.toast("Candidate rejected — kept in history, never published");
      return;
    }
    const v = validateCandidate(c, { forPublish: true, today: todayISO() });
    if (!v.ok) { ctx.toast(`Cannot publish yet: ${v.errors.join("; ")}`); return; }
    const verified = transition(c, "verified", todayISO());
    ctx.save("adminOffer", uid("admin-offer"), candidateToAdminOffer(verified));
    save({ ...state, candidates: state.candidates.map((x) => x.id === c.id ? verified : x) });
    ctx.toast("Verified offer published to catalogue");
  };
  const statTiles: [string, number][] = [
    ["Discovered", stats.discovered],
    [ctx.t("researchVerifiedLive"), liveVerified],
    [ctx.t("researchAwaiting"), stats.awaiting],
    ["Needs recheck", stats.needsRecheck],
    ["Expired", stats.expired + ctx.allCatalogue.filter((o) => !isCatalogueLive(o)).length],
    ["Rejected", stats.rejected],
    [ctx.t("researchDuplicates"), stats.duplicatesPrevented],
    ["Banks researched", stats.banksResearched],
    ["Merchants researched", stats.merchantsResearched],
    ["Quality issues", quality.length],
  ];
  return (
    <div className="mt-6 border-t border-[var(--border)] pt-5">
      <h3 className="flex items-center gap-2 font-bold text-[var(--text)]">
        <Sparkles size={18} className="text-[var(--accent)]" /> {ctx.t("researchCentre")}
      </h3>
      <p className="mt-1 text-sm text-[var(--dim)]">
        Accuracy first: candidates publish only after official-source verification.
        Research cycles run via Muse scheduled jobs today; the Supabase Edge Function
        (<span className="font-mono text-xs">supabase/functions/offer-research</span>) is ready
        for owner deploy — server jobs are <strong>not</strong> claimed running until then.
      </p>
      <div className="mt-3 grid grid-cols-1 gap-2 min-[400px]:grid-cols-2 sm:grid-cols-5">
        {statTiles.map(([label, value]) => (
          <div key={label} className="rounded-[20px] border border-[var(--border)] bg-[var(--surface2)] p-3">
            <div className="text-xl font-bold tabular-nums text-[var(--text)]">{value}</div>
            <div className="text-xs text-[var(--dim)]">{label}</div>
          </div>
        ))}
      </div>
      <p className="mt-2 text-xs text-[var(--dim)]">
        {ctx.t("researchLastRun")}: {state.lastRunAt ? new Date(state.lastRunAt).toLocaleString("en-IN") : "never"}
        {" · "}{ctx.t("researchNextRun")}: {nextRun ? new Date(nextRun).toLocaleString("en-IN") : "paused"}
        {" · "}Schedule: discovery {state.schedule.discoveryHours}h · priority banks {state.schedule.priorityBankHours}h
        · reverify {state.schedule.reverifyHours}h · quality audit {state.schedule.qualityAuditDays}d
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" className={btnPrimary} onClick={() => queue("discovery", "", "Manual start from Research Centre")}>
          {ctx.t("researchStartNow")}
        </button>
        <button type="button" className={btnGhost} onClick={() => {
          save({ ...state, paused: !state.paused });
          ctx.toast(state.paused ? "Scheduled research resumed" : ctx.t("researchPausedNote"));
        }}>{state.paused ? ctx.t("researchResume") : ctx.t("researchPause")}</button>
        <button type="button" className={btnGhost} onClick={() => {
          save({ ...state, candidates: state.candidates.map((c) =>
            c.status === "verified" ? { ...c, status: "needs-reverification" as const } : c) });
          queue("reverify", "", "Reverify all active offers");
        }}>{ctx.t("researchReverifyAll")}</button>
      </div>
      <div className="mt-3 flex flex-wrap items-end gap-2">
        <Field label={ctx.t("researchBank")}>
          <select aria-label={ctx.t("researchBank")} className={inputCls} value={bankTarget}
            onChange={(e) => setBankTarget(e.target.value)}>
            {SOURCE_DIRECTORY.filter((s) => s.kind === "bank").map((s) =>
              <option key={s.id} value={s.name}>{s.name}</option>)}
          </select>
        </Field>
        <button type="button" className={btnGhost} onClick={() => queue("bank", bankTarget, "Targeted bank research")}>
          {ctx.t("researchQueue")}
        </button>
        <Field label={ctx.t("researchMerchant")}>
          <select aria-label={ctx.t("researchMerchant")} className={inputCls} value={merchantTarget}
            onChange={(e) => setMerchantTarget(e.target.value)}>
            {SOURCE_DIRECTORY.filter((s) => s.kind === "merchant" || s.kind === "platform").map((s) =>
              <option key={s.id} value={s.name}>{s.name}</option>)}
          </select>
        </Field>
        <button type="button" className={btnGhost} onClick={() => queue("merchant", merchantTarget, "Targeted merchant research")}>
          {ctx.t("researchQueue")}
        </button>
      </div>
      <div className="mt-4 grid gap-2 sm:grid-cols-2">
        {RESEARCH_CAPABILITIES.map((cap) => (
          <div key={cap.id} className="rounded-[20px] border border-[var(--border)] p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-[var(--text)]">{cap.name}</span>
              <span className={`${chipCls} ${state.paused ? "bg-[var(--surface2)] text-[var(--dim)]" : "bg-[var(--good)]/10 text-[var(--good)]"}`}>
                {state.paused ? "Paused" : "Scheduled (Muse)"}
              </span>
            </div>
            <p className="mt-1 text-xs text-[var(--dim)]">{cap.role}</p>
          </div>
        ))}
      </div>
      {state.jobs.length > 0 && (
        <>
          <h4 className="mt-4 font-semibold text-[var(--text)]">Job queue ({state.jobs.length})</h4>
          <div className="divide-y divide-[var(--border)]">
            {state.jobs.slice(0, 10).map((j) => (
              <Row key={j.id} title={`${j.kind}${j.target ? ` — ${j.target}` : ""}`}
                sub={`${j.status} · queued ${new Date(j.queuedAt).toLocaleString("en-IN")} · ${j.note}`} />
            ))}
          </div>
        </>
      )}
      <h4 className="mt-4 font-semibold text-[var(--text)]">
        {ctx.t("researchAwaiting")} ({stats.awaiting})
      </h4>
      {stats.awaiting === 0 && <p className="py-2 text-sm text-[var(--dim)]">Queue is clear.</p>}
      <div className="divide-y divide-[var(--border)]">
        {state.candidates.filter((c) => ["discovered", "researching", "pending-verification", "needs-reverification"].includes(c.status)).map((c) => (
          <div key={c.id} className="py-2">
            <Row title={`${c.merchant} — ${c.title}`}
              leading={<BrandBadge name={c.merchant} kind="merchant" brands={ctx.brands} showName={false} />}
              sub={`${c.issuer} · ${c.status} · confidence ${Math.round(c.confidence * 100)}%`}
              right={(
                <span className="flex flex-wrap gap-2">
                  <button type="button" className={btnGhost}
                    onClick={() => setEvidenceId(evidenceId === c.id ? null : c.id)}>
                    {ctx.t("researchEvidence")}
                  </button>
                  <button type="button" className={btnGhost} onClick={() => review(c, true)}>{ctx.t("researchApprove")}</button>
                  <button type="button" className={btnGhost} onClick={() => review(c, false)}>{ctx.t("researchReject")}</button>
                </span>
              )} />
            {evidenceId === c.id && (
              <div className="ml-2 mt-1 rounded-[20px] bg-[var(--surface2)] p-3 text-xs text-[var(--dim)]">
                <p>{c.evidence || "No evidence recorded."}</p>
                {c.sourceUrl && <a className="mt-1 inline-flex items-center gap-1 text-[var(--accent)] underline"
                  href={c.sourceUrl} target="_blank" rel="noreferrer">
                  Official source <ExternalLink size={14} /></a>}
                <p className="mt-1">Publish gate: {validateCandidate(c, { forPublish: true, today: todayISO() }).errors.join("; ") || "passes"}</p>
              </div>
            )}
          </div>
        ))}
      </div>
      {(() => {
        const cov = coverageMap(ctx.allCatalogue, todayISO());
        const autoQueue = generateResearchQueue(ctx.allCatalogue, todayISO(), { limit: 10, existing: state.jobs });
        const backlog = improvementBacklog(ctx.allCatalogue, todayISO());
        const budget = budgetSnapshot(state, todayISO());
        const history = state.history ?? [];
        return (<>
          <h4 className="mt-4 font-semibold text-[var(--text)]">Priority queue (auto-generated from coverage gaps)</h4>
          <p className="text-xs text-[var(--dim)]">Scored by source importance, expiry proximity, popularity, coverage gap, missing data, value and staleness. Queueing is local until the Edge Function is deployed — server execution is not claimed.</p>
          <div className="divide-y divide-[var(--border)]">
            {autoQueue.map((j) => (
              <Row key={j.id} title={`${j.score} · ${j.band} — ${j.kind}: ${j.target || "all"}`}
                sub={j.note}
                right={<button type="button" className={btnGhost} onClick={() => queue(j.kind, j.target, j.note)}>{ctx.t("researchQueue")}</button>} />
            ))}
            {autoQueue.length === 0 && <p className="py-2 text-sm text-[var(--dim)]">No gaps above threshold.</p>}
          </div>
          <h4 className="mt-4 font-semibold text-[var(--text)]">Coverage map</h4>
          <p className="text-xs text-[var(--dim)]">
            Zero-coverage sources ({cov.zeroCoverageSources.length}): {cov.zeroCoverageSources.join(", ") || "none"}
            {" · "}Thin categories: {cov.thinCategories.join(", ") || "none"}
          </p>
          <div className="mt-2 grid gap-2 sm:grid-cols-3">
            {([["Banks / networks", cov.banks], ["Merchants", cov.merchants], ["Categories", cov.categories]] as const).map(([label, rows]) => (
              <div key={label} className="rounded-[20px] border border-[var(--border)] p-3">
                <div className="text-xs font-semibold uppercase tracking-wide text-[var(--dim)]">{label}</div>
                {rows.slice(0, 6).map((r) => (
                  <div key={r.name} className="flex justify-between py-0.5 text-xs">
                    <span className="text-[var(--text)]">{r.name}</span>
                    <span className={`tabular-nums ${r.gap ? "text-[var(--bad)]" : "text-[var(--dim)]"}`}>{r.live} live</span>
                  </div>
                ))}
              </div>
            ))}
          </div>
          <h4 className="mt-4 font-semibold text-[var(--text)]">Quality backlog (ranked)</h4>
          <div className="divide-y divide-[var(--border)]">
            {backlog.map((b) => (
              <Row key={b.title} title={`${b.severity} — ${b.title} (${b.count})`} sub={`${b.impact}. ${b.action}`} />
            ))}
            {backlog.length === 0 && <p className="py-2 text-sm text-[var(--dim)]">No backlog items.</p>}
          </div>
          <h4 className="mt-4 font-semibold text-[var(--text)]">Budget &amp; usage</h4>
          <p className="text-xs text-[var(--dim)]">
            Searches today (local runs): {budget.searchesUsedToday} · per-cycle cap {budget.maxSearchesPerCycle}
            {" · "}per-domain/hour {budget.perDomainPerHour} · cycle cap {budget.maxCycleMinutes} min
            {" · "}runs today {budget.runsToday} · failed runs {budget.failedRuns}
            {" · "}{budget.paused ? "paused" : "active"}. Server usage appears here only after the
            Edge Function is deployed and research_runs rows exist.
          </p>
          <h4 className="mt-4 font-semibold text-[var(--text)]">Change history ({history.length})</h4>
          {history.length === 0 && <p className="py-2 text-sm text-[var(--dim)]">No versioned changes recorded yet — material changes will appear here with field-level diffs and review flags.</p>}
          <div className="divide-y divide-[var(--border)]">
            {history.slice(0, 10).map((h, i) => (
              <Row key={`${h.offerId}-${h.version}-${i}`}
                title={`${h.offerId} v${h.version} — ${h.summary}`}
                sub={`${new Date(h.changedAt).toLocaleString("en-IN")} · ${h.actor}${h.requiresReview ? " · REQUIRES REVIEW" : ""} · ${h.changes.map((c) => `${c.field}: ${String(c.from)} → ${String(c.to)}`).join("; ")}`} />
            ))}
          </div>
        </>);
      })()}
      <h4 className="mt-4 font-semibold text-[var(--text)]">{ctx.t("researchHistory")}</h4>
      {state.runs.length === 0 && <p className="py-2 text-sm text-[var(--dim)]">No research runs recorded yet.</p>}
      <div className="divide-y divide-[var(--border)]">
        {state.runs.map((r) => (
          <Row key={r.id} title={r.trigger}
            sub={`${new Date(r.startedAt).toLocaleString("en-IN")} · sources ${r.sourcesChecked} · discovered ${r.discovered} · verified ${r.verified} · rejected ${r.rejected} · duplicates prevented ${r.duplicatesPrevented}${r.errors.length ? ` · errors: ${r.errors.join("; ")}` : ""} — ${r.summary}`} />
        ))}
      </div>
    </div>
  );
}

/** Admin brand registry: add/edit/deactivate brands, aliases, colours,
 *  licensed logo URL, sticker preview. Overrides persist in settings
 *  (local + settings sync; shape is Supabase-ready — see BRAND_SYSTEM.md).
 *  Only reachable inside the unlocked admin panel. */
function AdminBrandManager({ ctx }: { ctx: AppCtx }) {
  const [query, setQuery] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState({ name: "", aliases: "", category: "Shopping & Electronics", colour: "#2B2B2B", logoUrl: "", active: true });
  const overrides: BrandOverride[] = Array.isArray(ctx.settings.brandOverrides) ? ctx.settings.brandOverrides : [];
  const saveOverrides = (next: BrandOverride[]) => ctx.patchSettings({ brandOverrides: next });
  const list = ctx.brands.filter((b) =>
    !query.trim() || `${b.brandName} ${b.aliases.join(" ")} ${b.category} ${b.kind}`.toLowerCase().includes(query.trim().toLowerCase()));
  const startEdit = (b: BrandEntry) => {
    setEditingId(b.brandId);
    setForm({
      name: b.brandName, aliases: b.aliases.join(", "), category: b.category,
      colour: b.brandColour, logoUrl: b.logoUrl ?? "", active: b.active,
    });
  };
  const submit = () => {
    const name = form.name.trim();
    if (!name) { ctx.toast("Brand name is required"); return; }
    if (form.logoUrl.trim() && !/^https:\/\//.test(form.logoUrl.trim())) {
      ctx.toast("Licensed logo URL must start with https://"); return;
    }
    const aliases = form.aliases.split(",").map((a) => a.trim()).filter(Boolean);
    if (editingId) {
      const existing = ctx.brands.find((b) => b.brandId === editingId);
      const isCustom = overrides.some((o) => o.brandId === editingId && o.custom);
      const patch: BrandOverride = {
        brandId: editingId, aliases, category: form.category,
        brandColour: form.colour, logoUrl: form.logoUrl.trim(), active: form.active,
        ...(isCustom && existing ? {
          custom: { ...existing, brandName: name, displayName: name, aliases, category: form.category, brandColour: form.colour, active: form.active },
        } : {}),
      };
      saveOverrides([...overrides.filter((o) => o.brandId !== editingId), patch]);
      ctx.toast(`Brand updated: ${name}`);
    } else {
      const brandId = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || uid("brand");
      if (ctx.brands.some((b) => b.brandId === brandId)) { ctx.toast("That brand already exists — edit it instead"); return; }
      const custom: BrandEntry = {
        brandId, brandName: name, displayName: name, aliases, kind: "merchant",
        category: form.category, officialWebsite: "", brandColour: form.colour,
        secondaryColour: "var(--text)",
        fallbackInitials: name.split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase(),
        active: form.active,
      };
      saveOverrides([...overrides, { brandId, custom, logoUrl: form.logoUrl.trim() || undefined }]);
      ctx.toast(`Brand added: ${name}`);
    }
    setEditingId(null);
    setForm({ name: "", aliases: "", category: "Shopping & Electronics", colour: "#2B2B2B", logoUrl: "", active: true });
  };
  const previewBrand: BrandEntry = {
    brandId: "preview", brandName: form.name.trim() || "Your Brand",
    displayName: form.name.trim() || "Your Brand", aliases: [], kind: "merchant",
    category: form.category, officialWebsite: "", brandColour: form.colour,
    secondaryColour: "var(--text)", fallbackInitials: "YB",
    logoUrl: /^https:\/\//.test(form.logoUrl.trim()) ? form.logoUrl.trim() : undefined,
    active: form.active,
  };
  return (
    <div aria-label={ctx.t("brandRegistry")}>
      <h3 className="mt-5 font-bold text-[var(--text)]">
        {ctx.t("brandRegistry")} ({ctx.brands.length})
      </h3>
      <p className="mt-1 text-sm text-[var(--dim)]">{ctx.t("brandLicenceNote")}</p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <Field label={ctx.t("brandName")}>
          <input aria-label={ctx.t("brandName")} className={inputCls} value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Decathlon" />
        </Field>
        <Field label={ctx.t("brandAliases")}>
          <input aria-label={ctx.t("brandAliases")} className={inputCls} value={form.aliases}
            onChange={(e) => setForm({ ...form, aliases: e.target.value })} placeholder="decathlon india, decathlon store" />
        </Field>
        <Field label={ctx.t("brandCategory")}>
          <input aria-label={ctx.t("brandCategory")} className={inputCls} value={form.category}
            onChange={(e) => setForm({ ...form, category: e.target.value })} />
        </Field>
        <Field label={ctx.t("brandColour")}>
          <span className="flex items-center gap-2">
            <input aria-label={ctx.t("brandColour")} type="color" className="h-11 w-14 shrink-0 rounded-[20px] border border-[var(--border)] bg-transparent"
              value={/^#[0-9a-fA-F]{6}$/.test(form.colour) ? form.colour : "#2B2B2B"}
              onChange={(e) => setForm({ ...form, colour: e.target.value })} />
            <input aria-label={`${ctx.t("brandColour")} hex`} className={inputCls} value={form.colour}
              onChange={(e) => setForm({ ...form, colour: e.target.value })} />
          </span>
        </Field>
        <Field label={ctx.t("brandLogoUrl")}>
          <input aria-label={ctx.t("brandLogoUrl")} className={inputCls} value={form.logoUrl}
            onChange={(e) => setForm({ ...form, logoUrl: e.target.value })} placeholder="https://… (licensed asset only)" />
        </Field>
        <div className="flex items-end gap-3 pb-1">
          <label className="flex items-center gap-2 text-sm font-medium text-[var(--text)]">
            <input type="checkbox" className="h-5 w-5 accent-[var(--accent)]" checked={form.active}
              onChange={(e) => setForm({ ...form, active: e.target.checked })} />
            {ctx.t("brandActive")}
          </label>
          <button type="button" className={btnPrimary} onClick={submit}>
            <Plus size={16} /> {editingId ? ctx.t("save") : ctx.t("addBrand")}
          </button>
          {editingId && (
            <button type="button" className={btnGhost} onClick={() => setEditingId(null)}>Cancel</button>
          )}
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-3" aria-label={ctx.t("brandPreview")}>
        <span className="text-xs font-semibold uppercase tracking-wide text-[var(--dim)]">{ctx.t("brandPreview")}</span>
        <BrandSticker brand={previewBrand} size="lg" />
        <BrandOfferCard merchant={previewBrand.brandName} headline="10% instant discount (preview)"
          discountLabel="10% OFF" bank="HDFC Bank" verificationLabel={ctx.t("verified")} verified
          brands={[...ctx.brands, previewBrand]} className="w-full max-w-[280px]" />
      </div>
      <div className="relative mt-4">
        <Search size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--dim)]" />
        <input aria-label={ctx.t("searchBrands")} className={`${inputCls} pl-10`} placeholder={ctx.t("searchBrands")}
          value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>
      <div className="max-h-[420px] divide-y divide-[var(--border)] overflow-y-auto">
        {list.map((b) => (
          <Row key={b.brandId} title={b.brandName}
            sub={`${b.kind} · ${b.category} · ${b.aliases.join(", ") || "no aliases"}${b.active ? "" : " · inactive"}`}
            leading={b.kind === "network"
              ? <NetworkLogo brand={b} size="sm" />
              : <BrandBadge brand={b} showName={false} />}
            right={(
              <span className="flex gap-2">
                <button type="button" className={btnGhost} onClick={() => startEdit(b)}>Edit</button>
                <button type="button" className={btnGhost} aria-pressed={b.active}
                  onClick={() => {
                    saveOverrides([...overrides.filter((o) => o.brandId !== b.brandId),
                      { ...(overrides.find((o) => o.brandId === b.brandId) ?? { brandId: b.brandId }), active: !b.active }]);
                    ctx.toast(`${b.brandName} ${b.active ? "deactivated" : "activated"}`);
                  }}>
                  {b.active ? "Deactivate" : "Activate"}
                </button>
              </span>
            )} />
        ))}
        {list.length === 0 && <p className="py-2 text-sm text-[var(--dim)]">No brands match that search.</p>}
      </div>
    </div>
  );
}

function AdminCatalogForm({ ctx }: { ctx: AppCtx }) {
  const [bank, setBank] = useState(CATALOG_BANKS[0]?.name ?? "");
  const [name, setName] = useState("");
  const [type, setType] = useState("Credit");
  const [network, setNetwork] = useState("Visa");
  return (
    <form className="mt-3 grid grid-cols-1 gap-3 min-[480px]:grid-cols-2 sm:grid-cols-4" onSubmit={(e) => {
      e.preventDefault();
      if (!name.trim()) return;
      ctx.save("catalogCard", uid("catalog-card"), {
        bank, name: name.trim(), type, networks: [network], tier: "Custom", rewardType: "Reward points",
      });
      setName(""); ctx.toast("Catalog card added — it now appears in Add card");
    }}>
      <Field label="Bank">
        <select aria-label="Catalog bank" className={inputCls} value={bank} onChange={(e) => setBank(e.target.value)}>
          {CATALOG_BANKS.map((b) => <option key={b.name}>{b.name}</option>)}
        </select>
      </Field>
      <Field label="Card name"><input aria-label="Catalog card name" className={inputCls} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Regalia" /></Field>
      <Field label="Type">
        <select aria-label="Catalog card type" className={inputCls} value={type} onChange={(e) => setType(e.target.value)}>
          <option>Credit</option><option>Debit</option>
        </select>
      </Field>
      <div className="flex items-end gap-2">
        <Field label="Network">
          <select aria-label="Catalog network" className={inputCls} value={network} onChange={(e) => setNetwork(e.target.value)}>
            {["Visa", "Mastercard", "RuPay", "Amex", "Diners"].map((n) => <option key={n}>{n}</option>)}
          </select>
        </Field>
        <button type="submit" className={btnGhost}>Add</button>
      </div>
    </form>
  );
}

function AdminOfferForm({ ctx, rec, onClose }: { ctx: AppCtx; rec?: Rec; onClose: () => void }) {
  const d = rec?.data ?? {};
  const [verified, setVerified] = useState<boolean>(!!d.verified);
  const [emiOnly, setEmiOnly] = useState<boolean>(!!d.emiOnly);
  return (
    <GenericForm submitLabel={rec ? "Save offer" : "Add offer"}
      initial={{
        merchant: d.merchant ?? "", title: d.title ?? "", category: d.category ?? "Shopping",
        issuer: d.issuer ?? "", discountType: d.discountType ?? "percent",
        discountValue: d.discountValue ?? 10, minSpend: d.minSpend ?? 0, maxBenefit: d.maxBenefit ?? 0,
        code: d.code ?? "", validFrom: d.validFrom ?? "", validTill: d.validTill ?? "",
        sourceUrl: d.sourceUrl ?? "", sourceType: d.sourceType ?? "bank", scope: d.scope ?? "bank",
        timing: d.timing ?? "", terms: d.terms ?? "", eligibleCards: d.eligibleCards ?? "",
      }}
      fields={[
        { key: "merchant", label: "Merchant" },
        { key: "category", label: "Category", options: CATEGORIES },
        { key: "title", label: "Offer title" },
        { key: "issuer", label: "Bank / network / platform" },
        { key: "discountType", label: "Discount type", options: [["percent", "Percentage off"], ["flat", "Flat amount off (₹)"], ["cashbackPercent", "Cashback (%)"], ["cashbackFlat", "Cashback (flat ₹)"], ["bogo", "Buy one get one"], ["waiverPercent", "Fee waiver (%)"]] },
        { key: "discountValue", label: "Discount value", type: "number", optional: true, step: "0.1" },
        { key: "minSpend", label: "Min spend (0 = none)", type: "number", optional: true },
        { key: "maxBenefit", label: "Max benefit (0 = no cap)", type: "number", optional: true },
        { key: "code", label: "Promo code", optional: true },
        { key: "validFrom", label: "Valid from", type: "date", optional: true },
        { key: "validTill", label: "Valid till", type: "date", optional: true },
        { key: "sourceUrl", label: "Official source link" },
        { key: "sourceType", label: "Source type", options: [["bank", "Bank"], ["network", "Card network"], ["merchant", "Merchant"], ["platform", "Platform"], ["upi", "UPI / wallet"]] },
        { key: "scope", label: "Applies to", options: [["bank", "All cards of the bank"], ["card", "Specific card"], ["network", "Network-wide"]] },
        { key: "timing", label: "Days / timing", optional: true, placeholder: "e.g. Weekends only" },
        { key: "eligibleCards", label: "Eligible cards", optional: true },
        { key: "terms", label: "Terms", optional: true },
      ]}
      extra={(
        <div className="flex flex-wrap gap-4">
          <label className="flex items-center gap-2 text-sm font-medium text-[var(--text)]">
            <input type="checkbox" className="h-5 w-5 accent-[var(--accent)]" checked={verified} onChange={(e) => setVerified(e.target.checked)} />
            Verified against official source today
          </label>
          <label className="flex items-center gap-2 text-sm font-medium text-[var(--text)]">
            <input type="checkbox" className="h-5 w-5 accent-[var(--accent)]" checked={emiOnly} onChange={(e) => setEmiOnly(e.target.checked)} />
            EMI only
          </label>
        </div>
      )}
      onSubmit={(v) => {
        if (!/^https:\/\//.test(String(v.sourceUrl))) return "Official source link must start with https://";
        if (v.validFrom && v.validTill && v.validTill < v.validFrom) return "Valid-till is before valid-from.";
        ctx.save("adminOffer", rec?.id ?? uid("admin-offer"), {
          ...d, ...v, verified, emiOnly, status: "active",
          lastVerified: verified ? todayISO() : (d.lastVerified ?? todayISO()),
          matchBanks: [String(v.issuer).toLowerCase().split(" ")[0] ?? ""],
          matchNetworks: v.scope === "network" ? [String(v.issuer)] : [],
        });
        ctx.toast(rec ? "Admin offer updated" : "Admin offer added");
        onClose(); return null;
      }} />
  );
}
