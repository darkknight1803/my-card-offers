// ============================================================================
// offer-research — Supabase Edge Function (Deno) HARDENED SKELETON. NOT DEPLOYED YET.
//
// This is the server-side home for scheduled research cycles so they run
// without an open browser tab. It does nothing until the owner:
//   1. Runs supabase/migration-2026-12-research.sql in the SQL Editor.
//   2. Deploys:  supabase functions deploy offer-research
//   3. Sets secrets (NEVER in this repo):
//        supabase secrets set RESEARCH_CRON_SECRET=<random>
//        supabase secrets set AI_RESEARCH_API_KEY=<provider key>   (optional)
//      SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY are injected by Supabase.
//   4. Schedules it (Supabase pg_cron + pg_net, or any cron service) to POST
//      with header  x-research-secret: <RESEARCH_CRON_SECRET>.
//      Suggested cadence (configurable): discovery 6h, priority banks 12h,
//      reverify/merchant/gift 24h, expiry+duplicate audit daily,
//      full quality audit weekly. See docs/RESEARCH_ENGINE.md.
//
// Until then, Muse scheduled jobs run research cycles and push verified
// catalogue updates through Git. Do not claim this function runs autonomously
// before steps 1-4 are done and a research_runs row proves execution.
//
// Design rules enforced here:
//  * Queue claim with locking (locked_by/locked_at) — no duplicate runs.
//  * Retry with exponential backoff; per-domain rate limits; hard timeout.
//  * Deterministic validation gates publication (mirrors src/lib/research.ts
//    validateCandidate — keep the two in sync; the DB CHECK constraint
//    candidates_verified_evidence is the final backstop).
//  * AI/extraction may only produce CANDIDATES. Nothing unverified is ever
//    written to public.offers. Material changes stay pending for review.
//  * Respect robots/terms/rate limits of sources; no auth bypass, no
//    CAPTCHA defeat, no private-API scraping.
// ============================================================================

// deno-lint-ignore-file no-explicit-any
declare const Deno: any;

const BUDGET = {
  perDomainPerHour: 12,
  maxSearchesPerCycle: 60,
  maxCycleMinutes: 45,
  failureThreshold: 3,
  pauseHoursOnFailure: 12,
};
const backoffMs = (attempt: number) => Math.min(60_000, 1000 * 2 ** Math.max(0, attempt));
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** Constant-time secret comparison (no early-exit timing leak). */
function secretMatches(given: string | null, expected: string): boolean {
  if (!given || given.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= given.charCodeAt(i) ^ expected.charCodeAt(i);
  return diff === 0;
}
/** Per-domain request budget within one cycle (in-memory; DB pause state in
 *  research_sources.consecutive_failures/paused_until is the durable layer). */
const domainHits = new Map<string, number[]>();
function allowDomain(domain: string): boolean {
  const now = Date.now();
  const hits = (domainHits.get(domain) ?? []).filter((t) => t > now - 3_600_000);
  if (hits.length >= BUDGET.perDomainPerHour) return false;
  hits.push(now); domainHits.set(domain, hits); return true;
}

async function sb(path: string, init: RequestInit = {}): Promise<any> {
  const url = Deno.env.get("SUPABASE_URL");
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) throw new Error("Supabase env not configured");
  const res = await fetch(`${url}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: key, Authorization: `Bearer ${key}`,
      "Content-Type": "application/json", Prefer: "return=representation",
      ...(init.headers ?? {}),
    },
  });
  if (!res.ok) throw new Error(`Supabase ${res.status}: ${await res.text()}`);
  return res.status === 204 ? null : res.json();
}

/** Claim the oldest due job. The conditional PATCH (status=queued) is the
 *  lock: only one worker wins the row. */
async function claimJob(workerId: string): Promise<any | null> {
  // Preferred: atomic lease claim (priority order, crash-reclaimable) from
  // migration-2026-12-ultimate-research.sql. Falls back to conditional PATCH.
  try {
    const rpc = await sb("rpc/claim_research_job", {
      method: "POST", body: JSON.stringify({ p_worker: workerId, p_lease_seconds: 900 }),
    });
    if (rpc && rpc.id) return rpc;
    if (rpc === null) return null; // queue empty per DB
  } catch { /* RPC not installed yet — use fallback below */ }
  const due = await sb(
    `research_jobs?status=eq.queued&dead_letter=eq.false&run_after=lte.${new Date().toISOString()}&order=priority_score.desc,created_at.asc&limit=1`,
  );
  const job = due?.[0];
  if (!job) return null;
  const claimed = await sb(`research_jobs?id=eq.${job.id}&status=eq.queued`, {
    method: "PATCH",
    body: JSON.stringify({
      status: "running", locked_by: workerId,
      locked_at: new Date().toISOString(), attempts: (job.attempts ?? 0) + 1,
      updated_at: new Date().toISOString(),
    }),
  });
  return claimed?.length ? claimed[0] : null; // lost the race -> another worker owns it
}

/** Deterministic publication gate — mirrors validateCandidate(forPublish).
 *  Keep in sync with src/lib/research.ts. */
function validateForPublish(c: any, today: string): string[] {
  const errors: string[] = [];
  if (!c.merchant || !c.issuer || !c.title) errors.push("merchant/issuer/title required");
  if (!/^https:\/\/[^\s]+$/.test(c.source_url ?? "")) errors.push("official https source required");
  if (["percent", "cashbackPercent", "waiverPercent"].includes(c.discount_type)
    && !(c.discount_value > 0 && c.discount_value <= 100)) errors.push("percent out of range");
  if ((c.terms ?? "").length < 20) errors.push("full terms required");
  if ((c.eligible_cards ?? "").length < 4) errors.push("explicit eligibility required");
  if (!c.evidence) errors.push("evidence required");
  if (!c.last_verified) errors.push("last_verified required");
  if (!c.valid_till && !c.no_end_date_stated) errors.push("expiry or explicit no-end-date required");
  if (c.valid_till && c.valid_till < today) errors.push("already expired");
  if ((c.confidence ?? 0) < 0.7) errors.push("low confidence — human review");
  return errors;
}

/** One research cycle for a claimed job.
 *  TODO(owner/AI provider): plug discovery+extraction here — search official
 *  sources from research_sources, extract candidates, insert them as
 *  status='pending-verification' with evidence. This skeleton intentionally
 *  performs only the safe deterministic parts: expiry sweep + publish gate
 *  over already-verified candidates, so deploying it can never fabricate
 *  or auto-publish unverified offers. */
async function runCycle(job: any, runId: string): Promise<Record<string, number>> {
  const today = new Date().toISOString().slice(0, 10);
  const counts = { sourcesChecked: 0, discovered: 0, verified: 0, rejected: 0, duplicatesPrevented: 0, updated: 0 };

  // Expiry sweep: verified candidates past valid_till -> expired (history kept).
  const stale = await sb(
    `offer_candidates?status=eq.verified&valid_till=lt.${today}&select=id,valid_till,source_url`,
  );
  for (const c of stale ?? []) {
    await sb(`offer_candidates?id=eq.${c.id}`, {
      method: "PATCH",
      body: JSON.stringify({ status: "expired", updated_at: new Date().toISOString() }),
    });
    await sb("offer_history", {
      method: "POST",
      body: JSON.stringify({
        offer_id: c.id, candidate_id: c.id, change_type: "expired",
        changes: [{ field: "status", from: "verified", to: "expired" }],
        source_url: c.source_url ?? "", actor: "offer-research",
      }),
    });
    counts.updated++;
  }

  // Publish gate: only candidates already marked verified AND passing the
  // deterministic gate are upserted into public.offers. Material-change
  // candidates should be held at pending-verification by the extractor.
  const ready = await sb(
    "offer_candidates?status=eq.verified&published_offer_id=is.null&select=*",
  );
  for (const c of ready ?? []) {
    const errors = validateForPublish(c, today);
    if (errors.length) { counts.rejected++; continue; }
    const offerId = c.id.replace(/^cand-/, "research-");
    await sb("offers?on_conflict=id", {
      method: "POST",
      headers: { Prefer: "resolution=merge-duplicates,return=representation" },
      body: JSON.stringify({
        id: offerId, merchant: c.merchant, category: c.category, title: c.title,
        terms: c.terms, issuer: c.issuer, scope: c.scope,
        match_banks: c.match_banks, match_networks: c.match_networks,
        match_card_keywords: c.match_card_keywords, eligible_cards: c.eligible_cards,
        discount_type: c.discount_type, discount_value: c.discount_value,
        up_to: c.up_to, min_spend: c.min_spend, max_benefit: c.max_benefit,
        promo_code: c.promo_code, timing: c.timing, emi_only: c.emi_only,
        valid_from: c.valid_from, valid_till: c.valid_till,
        source_type: c.source_type, source_url: c.source_url,
        verified: true, last_verified: c.last_verified, status: "active",
        updated_at: new Date().toISOString(),
      }),
    });
    await sb(`offer_candidates?id=eq.${c.id}`, {
      method: "PATCH",
      body: JSON.stringify({ published_offer_id: offerId, updated_at: new Date().toISOString() }),
    });
    await sb("offer_history", {
      method: "POST",
      body: JSON.stringify({
        offer_id: offerId, candidate_id: c.id, change_type: "published",
        changes: [], source_url: c.source_url, actor: "offer-research",
      }),
    });
    counts.verified++;
  }
  void job; void runId; void allowDomain;
  return counts;
}

Deno.serve(async (req: Request) => {
  const secret = Deno.env.get("RESEARCH_CRON_SECRET");
  if (!secret || !secretMatches(req.headers.get("x-research-secret"), secret)) {
    return new Response(JSON.stringify({ error: "unauthorized" }), { status: 401 });
  }
  if (req.method !== "POST") return new Response("method not allowed", { status: 405 });
  // Budget/pause gate (research_budget singleton; absent table = defaults).
  try {
    const budget = (await sb("research_budget?id=eq.1&select=paused,daily_search_limit"))?.[0];
    if (budget?.paused) return Response.json({ ok: true, note: "research paused by owner" });
    if (budget?.daily_search_limit) {
      const today = new Date().toISOString().slice(0, 10);
      const runs = await sb(`research_runs?started_at=gte.${today}T00:00:00Z&select=searches_used`);
      const used = (runs ?? []).reduce((n: number, r: any) => n + (r.searches_used ?? 0), 0);
      if (used >= budget.daily_search_limit) {
        return Response.json({ ok: true, note: "daily search budget reached — resumes next cycle" });
      }
    }
  } catch { /* budget table not migrated yet; in-code BUDGET still applies */ }
  const workerId = `edge-${crypto.randomUUID().slice(0, 8)}`;
  const deadline = Date.now() + BUDGET.maxCycleMinutes * 60_000;
  const errors: string[] = [];
  let job: any = null;
  let run: any = null;
  try {
    job = await claimJob(workerId);
    if (!job) return Response.json({ ok: true, note: "no due jobs" });
    run = (await sb("research_runs", {
      method: "POST",
      body: JSON.stringify({ trigger: `edge:${job.kind}:${job.target || "all"}` }),
    }))?.[0];
    let counts: Record<string, number> | null = null;
    for (let attempt = 0; attempt < 3 && Date.now() < deadline; attempt++) {
      try { counts = await runCycle(job, run?.id); break; }
      catch (e) {
        errors.push(e instanceof Error ? e.message : String(e));
        if (attempt < 2) await sleep(backoffMs(attempt));
      }
    }
    if (!counts) throw new Error(errors.join("; ") || "cycle failed");
    await sb(`research_jobs?id=eq.${job.id}`, {
      method: "PATCH",
      body: JSON.stringify({ status: "done", locked_by: null, updated_at: new Date().toISOString() }),
    });
    await sb(`research_runs?id=eq.${run.id}`, {
      method: "PATCH",
      body: JSON.stringify({
        finished_at: new Date().toISOString(),
        sources_checked: counts.sourcesChecked, discovered: counts.discovered,
        verified: counts.verified, rejected: counts.rejected,
        duplicates_prevented: counts.duplicatesPrevented, updated: counts.updated,
        errors, summary: `job ${job.kind} ${job.target || ""} complete`,
      }),
    });
    return Response.json({ ok: true, job: job.id, counts });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (job) {
      const retry = (job.attempts ?? 0) < 3;
      await sb(`research_jobs?id=eq.${job.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          status: retry ? "queued" : "failed", dead_letter: !retry,
          locked_by: null, lease_expires_at: null, last_error: msg,
          run_after: new Date(Date.now() + backoffMs(job.attempts ?? 0)).toISOString(),
          updated_at: new Date().toISOString(),
        }),
      }).catch(() => {});
    }
    if (run) {
      await sb(`research_runs?id=eq.${run.id}`, {
        method: "PATCH",
        body: JSON.stringify({ finished_at: new Date().toISOString(), errors: [...errors, msg], summary: "failed" }),
      }).catch(() => {});
    }
    return new Response(JSON.stringify({ error: msg }), { status: 500 });
  }
});
