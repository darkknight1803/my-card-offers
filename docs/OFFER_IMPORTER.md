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

## v2 — Personal Offers + Community Contribution + Moderation (2026-12-19)
Branding: **My Card AI — Offer Assistant**. Quick actions add My Personal
Offers / Community Submissions / Import History / Add Manually; camera/gallery
upload (`capture="environment"`, JPG/PNG/WEBP/PDF). Deterministic chat Q&A
(`src/lib/communityOffers.ts`): eligibility vs the user's saved cards
("Is this applicable to my BizPower?") citing extracted fields — unknown
stays unknown, never assumed from bank name; explain terms; duplicate query;
save-destination prompt.

- **Personal Offers**: save private under the owner's key (cloud user id/email
  or guest-local), edit/delete/source/verification status, manual add
  (bank/merchant/SMS/email/targeted), search/filter in **My AI Offers**.
  "Manually checked" is a personal flag only — it never changes official
  verification status. Listing helpers filter strictly by owner.
- **Community submissions**: Submit → Submitted / Under Review / Needs More
  Info / Approved / Rejected / Duplicate / Withdrawn, with progress tracking,
  withdraw, and respond-to-info-request. Submissions never publish directly;
  high-confidence duplicates are marked Duplicate with diffs (save a personal
  copy or submit changed terms as an update; existing offer never overwritten).
- **Moderation Centre**: admin-gated (signed-in non-admins never see it;
  signed-out/local shows a clearly labelled on-device demo queue). Stats,
  submission detail (source, extracted terms, verification, duplicate match),
  approve / reject-with-reason / request-info / edit-and-approve /
  flag-duplicate, audit log. **Self-approval is blocked** in logic and by a
  database trigger. Approved offers enter the shared catalogue view with
  their verification label via the existing admin catalogue path.
- **Best Card Finder**: personal/community/catalogue source badges; approved
  community offers included; verified personal included; unverified personal
  only behind an explicit opt-in toggle and always conditional, never
  guaranteed. Exact credit/debit wording is preserved in conversion so a
  credit-only personal offer never matches a debit card (QA-locked; this also
  fixed a catalogue type-parser edge: "Credit Cards only. Debit cards
  excluded." now parses credit-only).
- **My AI Offers dashboard**: personal stats (total/verified/unverified/
  expired), contribution stats, import history with retry for failed imports.
- Privacy notice shown at preview: "Personal offers are private to your
  account. Community submissions are reviewed by authorised moderators
  before becoming publicly available."

### Database v2 (code only)
`supabase/migration-2026-12-offer-community.sql`: additive `personal_offers`,
`community_offer_submissions`, `offer_moderation_logs`, indexes, RLS
(personal strictly owner-only incl. no admin read; submissions owner-read +
moderator review; insert only as self in `submitted` status so direct
publishing is impossible), guard triggers (immutable ownership, legal
transitions only, moderator-only review, self-approval blocked, manual-check
cannot upgrade verification), private bucket owner-prefix object policies.
Client sync mapping (`personalOfferToRow`/`submissionToRow`) never asserts an
owner — `auth.uid()` defaults + RLS own that. Until the owner runs both
migrations, personal/submission data is on-device (localStorage, per-owner
filtered) and moderation is a local queue — labelled as such in the UI.

### Tests v2
`npm run test:qa` → CommunityOffers section (18 checks): eligibility Q&A
(credit eligible / debit refused / unknown stays unknown), chat save/duplicate
answers, personal isolation, manual-check invariant, transition legality,
self-approval block, reject-reason requirement, info-request round trip,
withdraw rules, Finder source handling (default vs opt-in, conditional never
guaranteed, debit exclusion), stats, sync-mapping owner safety. Plus
`npm run check` wiring/RLS assertions, `tsc`, build.

### Still requires owner configuration
AI vision + server URL fetch (Edge Function deploy + `AI_API_KEY`), running
both migrations for cross-device personal offers / real community moderation,
and moderator role assignment in Supabase. None of these are claimed working
until deployed and verified.

## v3 — Gap-fill vs master prompt (2026-12-19)
Full mapping: `docs/AI_ASSISTANT_ACCEPTANCE.md` (18 criteria →
implemented/tested/blocked/requires-configuration, with evidence).

- **Moderation**: 14-day submission trends (created per day, broken down
  by current status — labelled as such), submitter/submitted-at/source/
  import-session/screenshot-file references (names only; files stay in
  private storage until migration + bucket policies are live),
  missing-information list, and **Mark for verification** (queues under
  review + verification status Needs Review + audit log; terminal states
  refused; approves nothing).
- **Notifications**: in-app Reminders now include personal offers
  expiring soon and moderation status changes on the owner's own
  submissions (`assistantNotifications`, owner-scoped, real local events
  only; tap opens the Offer Assistant). No email/SMS/closed-app push.
- **Recheck validity**: personal/community/moderation "Recheck validity"
  re-evaluates expiry vs today + source tier; expired offers auto-label
  Expired in lists; a Verified label without an official source drops to
  Needs Review; a recheck never upgrades anything to Verified.
- **Chat actions**: "Save this offer" prompts for the destination with
  tappable Save privately / Submit to Community choices; "Add to
  community" and "Save privately" act directly from chat (title/merchant
  guard first); blurry/unclear-screenshot guidance in chat, upload
  fallback, and low-confidence image/PDF extraction.
- Tests: QA CommunityOffers 18 → 24 checks; total suite 273/273.
