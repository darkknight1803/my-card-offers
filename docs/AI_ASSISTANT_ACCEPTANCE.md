# My Card AI — Acceptance Checklist (Krish master prompt, Part 22)

Gap audit + fill, 2026-12-19. Status vocabulary: **Implemented** (in the
repo), **Tested** (automated check actually run), **Blocked** (cannot be
done from here), **Requires configuration** (owner deploy/keys/roles),
**Requires approval** (owner must approve before it runs on production).

Evidence baseline: importer `e7ea4db`, personal/community/moderation
`f84f491`, extraction quirks `48795ac`, Stitch design layer `94ea9cc`;
this gap-fill is local until the parent batches the push. Automated
evidence: `npm run test:qa` **273/273** (OfferImporter 16,
CommunityOffers 24), `npm run check`, `npx tsc --noEmit`, `npm run build`
— all run for this change; see the delivery report for exact output.
Live extraction was verified on Vercel earlier (HDFC/Amazon test offer);
no new live claim is made for this local gap-fill.

| # | Criterion | Status | Evidence / honest limit |
| --- | --- | --- | --- |
| 1 | Every authenticated user can open My Card AI | Implemented, Tested (wiring) | `#offer-assistant` route + lazy `OfferAssistant`, quick actions, Hindi key strings; check.mjs nav/route assertion. Guest/local also works on-device; cloud identity scopes private data when signed in. |
| 2 | Users can submit offer URLs | Implemented; server fetch Requires configuration | Client SSRF validation (`validateImportUrl`, QA-locked: localhost/private/metadata/file blocked). Actual page fetch is the `offer-import` Edge Function (SSRF guard, redirects re-validated, timeout/size caps, auth + 20/min rate limit) — code ready, **not deployed**; UI falls back honestly to paste/screenshot and keeps the source URL. |
| 3 | Users can upload screenshots and PDFs | Implemented; vision Requires configuration | Drag-drop + camera/gallery (`capture="environment"`), JPG/PNG/WEBP/PDF, multi-file previews, IndexedDB retry store, embedded-text PDF read client-side. Screenshot/small-print vision needs Edge Function deploy + `AI_API_KEY` secret (optional `AI_MODEL`/`AI_API_URL`); until then no fake OCR, and unclear-screenshot guidance is shown. |
| 4 | AI extracts offer information accurately | Implemented (deterministic), Tested; vision Blocked on key | `extractOfferFromText`: full field set, per-field confidence, missing = null/"Not specified", injection/HTML stripped; QA covers bank/debit/flat/expired/missing/malicious cases + Krish's live test text. Accuracy of vision extraction is **not tested** — no AI key in this environment. |
| 5 | Users can edit extracted data | Implemented | Editable preview (title/merchant/bank/type/channel/benefits/cap/min/code/dates/exclusions/source/terms) before any save/submit; manual add uses the same preview. |
| 6 | Users can save offers privately | Implemented, Tested (logic) | Save to My Personal Offers under owner key; edit/delete/source/status/manually-checked (never upgrades official verification); QA isolation + manual-check invariant. Cross-device sync Requires configuration + approval (run migrations). |
| 7 | Users can submit offers to the community | Implemented, Tested (logic) | Submit to Community from preview **and** chat ("Add to community" acts); status workflow Submitted/Under Review/Needs More Info/Approved/Rejected/Duplicate/Withdrawn; QA transitions/info round-trip/withdraw. |
| 8 | Personal offers remain private | Implemented, Tested (logic); DB enforcement Requires approval | Listing helpers filter strictly by owner (QA: other user sees nothing, notifications owner-scoped). Migration v2 RLS: `personal_offers_own` owner-only incl. no admin read — code only, owner runs it after backup. |
| 9 | Duplicate detection works | Implemented, Tested | Anchor rule (merchant/code/source match required; no cross-merchant warnings), diffs shown, save-personal-copy / submit-as-update / cancel; never auto-overwrites. QA duplicate + cross-merchant cases. |
| 10 | Official verification distinguished from extraction | Implemented, Tested | Source tiers, statuses incl. Partially Verified/Needs Review/Expired, confidence ≠ proof copy, discrepancy flagging (`compareExtractions`, 10% vs 5% QA), recheck validity (expiry vs today + source-tier re-eval, expired auto-label, verified-without-official-source → Needs Review; recheck never auto-verifies). |
| 11 | Admin moderation works | Implemented, Tested (logic); production Requires configuration | Moderation Centre: stats, 14-day submission trends (by current status, labelled), submitter/source/session/screenshot references, missing-info list, approve/reject-with-reason/request-info/edit-approve/flag-duplicate/**mark-for-verification**, audit log, self-approval blocked in logic + DB trigger. Signed-in non-admins never see it; signed-out queue is a labelled on-device demo until migrations + moderator role are live. |
| 12 | Only approved offers enter the shared catalogue | Implemented, Tested (logic) | Submissions never publish directly (insert-only-as-`submitted` in migration; Finder includes approved only, QA-locked); approved offers carry verification label, `verified: false` unless moderator-verified. |
| 13 | Best Card Finder handles personal/community correctly | Implemented, Tested | Source badges (catalogue/community/personal), unverified personal opt-in toggle only, always conditional/never guaranteed, exact credit/debit wording preserved (QA: counts for credit, never debit). |
| 14 | Users can track their submissions | Implemented | My AI Offers: contribution stats, per-submission status/progress, info-request response, withdraw, recheck; in-app notifications on moderation status changes + personal offers expiring soon (real local events, owner-scoped, QA-locked). Email/SMS/push-to-closed-app: Blocked (no backend sender). |
| 15 | RLS prevents unauthorised access | Implemented as code; **not tested** against a live DB; Requires approval | Migrations v1+v2: owner-only personal/imports, own-submission read, moderator-only review/publish, guard triggers (immutable ownership, legal transitions, self-approval block), private `offer-imports` bucket owner-prefix policies. No Supabase staging here — static check.mjs assertions only; owner must back up, run, and verify with `supabase/tests/rls_tests.sql` + adversarial accounts before claiming enforcement. |
| 16 | Existing app features continue working | Tested (automated regression) | Full QA suite 273/273 across Finder/Eligibility/EMI/Rewards/Filters/DataQuality/I18nA11y/Security/CoreQA/OfferImporter/CommunityOffers/StitchRedesign + `npm run check` + build. No Playwright/device E2E available here — browser regression beyond the earlier live extraction check is **not tested** for this change. |
| 17 | Mobile and desktop experiences work | Implemented; device test Blocked here | Mobile-first responsive chat/preview/dashboard/moderation, bottom nav, safe-area, 44px targets, black/white + champagne-gold accent (Stitch tokens). No physical iPhone/Android or Safari test was run for this change. |
| 18 | Important workflows have automated tests | Implemented, Tested | `scripts/qa-check.mjs` OfferImporter (16) + CommunityOffers (24, incl. trends/mark-for-verification/recheck/notifications/chat intents/unclear guidance) + check.mjs wiring/RLS/acceptance assertions. Integration/Playwright/RLS-live tests: Blocked (no browser binaries, no staging DB). |

## Gap-fill delivered in this change

- Moderation trends (14-day, by current status), submitter/source/import
  session/screenshot-reference/missing-info detail, mark-for-verification.
- In-app notifications: personal offer expiring soon + moderation status
  changes, merged into the existing Reminders sheet (tap → Offer
  Assistant), owner-scoped, read-state via existing reminder ids.
- Recheck validity for personal + community offers (expiry vs today,
  source-tier re-evaluation, expired auto-label in lists/moderation).
- Chat intents: "Save this offer" → destination prompt with tappable
  choices; "Add to community" / "Save privately" act from chat (with
  title/merchant guard); unclear/blurry screenshot guidance in chat,
  upload fallback, and low-confidence image/PDF extraction.
- This acceptance checklist.

## Still requires owner configuration / approval (unchanged, not claimed)

1. Deploy `offer-import` Edge Function + set `AI_API_KEY` (vision + URL
   fetch). 2. Back up Supabase, approve and run both offer migrations,
   assign moderator role, verify RLS adversarially. 3. Add
   `VITE_SUPABASE_ANON_KEY` on Vercel + Auth redirects for cloud sync.
   No production DB was touched by this change; nothing was pushed.
