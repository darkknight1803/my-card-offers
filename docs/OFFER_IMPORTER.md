# AI Offer Importer — "Offer Assistant"

Chatbot at **#offer-assistant** (sidebar: Tools → Offer Assistant).
Workflow: input → extraction → structuring → validation → duplicate check →
editable preview → your approval → catalogue. **Nothing auto-publishes as
verified; unknown fields stay null / "Not specified", never guessed.**

## Working now (no AI key, no deploy)
- Chat UI: welcome, quick actions (Extract from Website / Upload Screenshot /
  Paste Offer Details / Review Pending Offers), drag-and-drop multi-image/PDF
  upload with previews, URL input, paste-text, progress, errors/retry,
  Hindi key strings, mobile + desktop, black/white design.
- Deterministic extraction (`src/lib/offerImport.ts`): title, bank, merchant,
  network, card type (credit/debit/both/UPI/wallet, exclusion wording wins),
  variants, category, channel, %/flat/cashback/reward/voucher, promo code,
  min/max spend, cap, dates, days, uses, limits, EMI, exclusions, source —
  each with per-field confidence + missing list. HTML/script stripped;
  prompt-injection text neutralised (input is data, never instructions).
- Verification model: source tiers (official bank/merchant/network >
  authorised partner > other), statuses Extracted / Pending Verification /
  Verified / Partially Verified / Needs Review / Rejected / Expired / Draft.
  Confidence ≠ proof. Discrepancies vs source are flagged, never overwritten.
- Duplicate detection vs the catalogue (source URL, merchant, bank, code,
  validity, title) with diffs; approving adds a separate entry, existing
  offer/history preserved.
- Editable preview + Approve & Add / Save as Draft / Verify Again / Edit /
  Reject. Approval adds to your catalogue view labelled by verification
  status (`verified: false`); drafts/pending never show as verified public.
- Import history + stats on-device (sessions in localStorage, uploaded files
  in IndexedDB for retry), search/filter, review pending.
- PDF with embedded text: light client-side text extraction (no new deps).
- URL validation client-side (SSRF rules mirrored from the backend).

## Needs backend deploy (code ready, NOT deployed)
`supabase/functions/offer-import/index.ts`:
- Authenticated users only, 20 imports/min/user rate limit.
- `fetch-url`: SSRF guard (private/localhost/metadata blocked, http/https
  only, ≤3 redirects re-validated, 10 s timeout, 2 MB cap, no JS execution),
  HTML→text sanitisation.
- `vision` / `ai-text`: AI extraction **only if** `AI_API_KEY` secret is set;
  otherwise returns a clear "not configured" error — never fake OCR.
- Deploy: `supabase functions deploy offer-import`
- Secrets: `supabase secrets set AI_API_KEY=...` (+ optional `AI_MODEL`,
  `AI_API_URL` for OpenAI-compatible providers). Keys live only in Supabase
  secrets, never in frontend code or the repo.

Until deployed, URL fetch and screenshot vision fall back honestly in the UI
to paste-content / manual completion, with the source URL kept.

## Database (code only — owner approval + backup before running)
`supabase/migration-2026-12-offer-import.sql`: additive
`offer_import_sessions / _sources / _drafts / _audit`, FKs, indexes, RLS
owner-only (admin read for review; only admin may mark published), private
`offer-imports` Storage bucket (signed URLs). Published offers still live in
the existing offers table — no competing catalogue. Cloud publishing to all
users remains gated on the Supabase admin role.

## Tests
`npm run test:qa` → OfferImporter section (13 checks): bank/merchant text,
credit-only exclusion wording, debit-only, expired, missing dates/benefit,
malicious script + prompt injection, SSRF/invalid URLs, duplicate match,
conflicting 10% vs 5%, flat+both, stats. Plus `npm run check`, `tsc`, build.

## Limitations (honest)
- No AI API key available in this environment: screenshot/small-print vision
  and scanned PDFs cannot be read until the Edge Function + key are deployed.
- URL fetching requires the Edge Function (browser CORS/SSRF safety);
  login-walled or bot-blocked pages need screenshots/paste.
- History/stats are on-device until the migration is run; server admin
  dashboard aggregates come with it.
- Extraction is deterministic pattern matching — complex slab tables land in
  Terms for human review; confidence guides review, it does not verify.
