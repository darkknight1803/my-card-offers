# Autonomous Offer Research Engine

Accuracy first. Coverage second. Automation third. **Never sacrifice accuracy
for volume.** No offer is ever invented; unknowns are recorded as
"not stated in official terms", never guessed.

## What runs today (truthful status)

| Piece | Status |
|---|---|
| Deterministic pipeline (`src/lib/research.ts`) | ✅ In app, unit-checked |
| Admin **AI Research Centre** (queue, review, history, controls) | ✅ In app, local-first state |
| Verified catalogue updates via **Muse scheduled jobs** | ✅ Set up by the main agent; cycles research official sources and push verified updates through Git → Netlify |
| Supabase tables (`supabase/migration-2026-12-research.sql`) | 📦 Ready — owner must run the migration |
| Supabase Edge Function (`supabase/functions/offer-research/`) | 📦 Ready — owner must deploy + set secrets + schedule |
| Server-side autonomous cycles in Supabase | ⛔ Not running until the two steps above are done and a `research_runs` row proves execution |

The app never claims server jobs run before they do. The Research Centre
labels capabilities "Scheduled (Muse)" until the Edge Function is deployed.

## Architecture

```
Official sources (bank / network / merchant pages)
        │  discovery + extraction (AI may assist; evidence required)
        ▼
offer_candidates  ── status machine ──►  pending-verification
        │  deterministic gate: validateCandidate(forPublish)
        │  + duplicate detection + material-change review
        ▼
verified ──► public.offers (active-only public read) ──► app catalogue
        │
        └──► offer_history (every change: field, from, to, source, actor)
research_jobs (queue + locking) · research_runs (logs/counts/errors)
research_sources (directory, per-domain failure/pause tracking)
```

- **AI/researchers** do: search-query generation, extraction, merchant
  identification, classification, change spotting.
- **Deterministic code** (`src/lib/research.ts`) does: normalisation, dedupe
  keys, duplicate detection, validation, status transitions, expiry,
  change diffs, quality audit, budgets/rate limits, publication.
- **Database backstops**: unique live `dedupe_key`, percent sanity, and the
  `candidates_verified_evidence` CHECK — a `verified` row without https
  source, terms, eligibility, evidence, last-verified date and expiry (or
  explicit no-end-date) cannot exist.
- **RLS**: all research tables are admin-only. Candidates have **no public
  read** — unverified offers cannot leak. The Edge Function uses the
  service role from Supabase secrets, never from the browser.

## Verification policy

Statuses: `discovered → researching → pending-verification → verified`,
plus `needs-reverification`, `expired`, `withdrawn`, `rejected`
(transition guard in `research.ts`; illegal jumps throw).

A candidate publishes only when **all** hold: official https source, full
terms (≥20 chars), explicit eligible cards, evidence snippet,
last-verified date, expiry date or explicit "no end date stated",
confidence ≥ 0.7, sane discount (percent 1–100), not already expired,
no unresolved duplicate. Material changes (eligibility, discount,
min/max, expiry, EMI, code) go to human review — never silent overwrite.
Eligibility is never inferred from a bank name alone; uncertain card
eligibility stays in the queue, not in recommendations.

Source hierarchy: (1) official bank/network/merchant pages and T&Cs;
(2) authorised partners (GyFTR, Woohoo, SmartBuy, bank portals);
(3) secondary sources for **discovery only** — they never verify.
Respect robots/terms/rate limits; no auth bypass, no CAPTCHA defeat,
no private-API scraping. Gift-card research uses public/authorised
links only; no checkout is claimed without approved partner access.

## Schedules (configurable in Research Centre state / job rows)

| Cycle | Default cadence |
|---|---|
| Discovery (new offers) | every 6 h |
| Priority bank offers | every 12 h |
| Reverify active offers | every 24 h |
| Merchant promotions | every 24 h |
| Gift-card discounts | every 24 h |
| Expiry + duplicate audit | daily |
| Full catalogue quality audit | weekly |

Budget controls (`DEFAULT_BUDGET`): 12 requests/domain/hour, 60 searches
per cycle, 45-minute cycle cap, pause a source 12 h after 3 consecutive
failures, exponential backoff, job locking against duplicate execution.

## The five capabilities

AI Offer Hunter (discovery) · AI Offer Verifier (official-source checks) ·
AI Offer Updater (changed terms/expiry) · AI Card Researcher (new cards —
benefits verified only from official docs, variants kept separate) ·
AI Quality Inspector (duplicates, missing terms, stale records).
All five surface in the admin Research Centre with honest status labels.

## Owner deploy steps (Supabase server mode)

1. Supabase SQL Editor → run `supabase/migration-2026-12-research.sql`
   (after `schema.sql`; also run the audit-hardening + gift-PIN migrations
   if not done). Safe/idempotent; deletes nothing.
2. Install Supabase CLI, link the project, then:
   `supabase functions deploy offer-research`
3. Secrets (never commit): `supabase secrets set RESEARCH_CRON_SECRET=<random>`
   and optionally `AI_RESEARCH_API_KEY=<provider key>`.
4. Schedule POSTs to the function with header `x-research-secret`
   (pg_cron + pg_net, or any cron service) at the cadences above,
   inserting `research_jobs` rows for each cycle kind.
5. Verify: a `research_runs` row with `finished_at` set, then flip the
   Research Centre status wording. Until then Muse scheduled jobs are
   the autonomous path.

## Muse cron alternative (current)

Scheduled Muse jobs run the same cycle: research official sources →
extract candidates with evidence → deterministic validation/dedupe →
publish verified offers into `src/data/catalogue.ts` → checks → Git push →
Netlify deploy → log the cycle in `docs/RESEARCH_LOG.md`. Low-risk verified
updates publish automatically; unverified/material changes wait for review;
no purchases, no messages, no external commitments, ever.

## Ultimate system upgrades (2026-12-19)

Implemented in code (not deployed to Supabase — owner steps below):

- **Priority scoring** (`scoreResearchTarget`, weights sum to 1): source
  importance, expiry proximity, popularity, coverage gap, missing data,
  potential value, staleness, failure history → 0–100 score + band + reasons.
- **Coverage map + auto queue** (`coverageMap`, `generateResearchQueue`):
  banks/networks/merchants/categories with live counts; queue generated from
  zero/thin coverage + expiring-within-14-days issuers, deduplicated against
  already-queued jobs, highest priority first.
- **Structured change detection** (`detectOfferChanges`): discount / cap /
  min-spend / eligibility / expiry / exclusions / code / channel / withdrawn /
  source / cosmetic classification, version records with field diffs.
  Material changes require review; **expiry extension without official
  evidence always requires review**.
- **Quality Inspector** (`qualityAuditDetailed`, `improvementBacklog`,
  `scripts/quality-audit.mjs` → `docs/IMPROVEMENT_BACKLOG.md`): duplicates
  (sibling campaigns distinguished), sources, eligibility over-claim,
  invalid values, expired, freshness; ranked backlog.
- **Card Researcher**: catalogue expanded with research-verified cards
  (official issuer source per card, fees only when stated, discontinued
  labelled with evidence). See RESEARCH_LOG cycle entry.
- **AI Research Centre**: priority queue, coverage map, ranked backlog,
  budget/usage panel, change history — local state, server-dependent
  controls labelled as such.
- **Additive migration** `supabase/migration-2026-12-ultimate-research.sql`:
  merchants table, §9 offer fields (merchant_id, eligible types, channel,
  exclusions, evidence, confidence, version, verification_status), card
  joining_fee/status/source, job idempotency/lease/priority/DLQ/budget,
  run usage/cost, history versioning, `research_budget` singleton,
  atomic `claim_research_job()` (service-role only). No drops, no user-data
  changes, no widened public policies.
- **Scheduling** `supabase/scheduling-pg-cron.sql`: pg_cron + pg_net,
  staggered 6h (bank/merchant/expiry), 12h (reverify/gift-cards), daily
  (cards/merchants/quality/broken-links), weekly full review; Vault secrets;
  per-slot idempotency keys; pause via `research_budget.paused`.
- **Edge Function hardening**: timing-safe secret compare, POST-only,
  budget/pause gate, lease RPC claim with fallback, dead-letter on final
  failure, per-domain budget helper. Still **not deployed**.

### Owner setup to go server-autonomous (exact steps)

1. Back up Supabase. Run, in order: `schema.sql` (done), audit-hardening,
   gift-pin, `migration-2026-12-research.sql`,
   `migration-2026-12-ultimate-research.sql`. Verify RLS tests.
2. `supabase functions deploy offer-research`; set secrets
   `RESEARCH_CRON_SECRET` (+ optional AI provider key) via
   `supabase secrets set` — never in repo/chat/frontend.
3. Enable `pg_cron` + `pg_net`; create Vault secrets `research_cron_secret`
   and `project_url`; run `supabase/scheduling-pg-cron.sql`.
4. Seed `research_sources` from `SOURCE_DIRECTORY`; optionally run
   `supabase/seed.sql` (259 cards + catalogue offers at generation time).
5. Verify: `cron.job` rows active, a `research_runs` row with
   `finished_at`, candidates admin-only (anon read returns nothing).
   Only then claim server autonomy. Until then Muse scheduled cycles
   are the executing path and the UI says so.
6. External dependencies still needed for full extraction: AI/search API
   key (budget-capped in `research_budget`), GyFTR partner approval for
   any purchase integration (research links only until then).
