# Notifications architecture — honest state + sender-ready design

Date: 2026-12-19. Status labels: **COMPLETED** (in code, tested),
**PREPARED** (code/migration written, not deployed/run),
**NOT DONE** (needs owner/provider decisions).

## What actually delivers today — COMPLETED

- **In-app alerts**: watchlist new/expiring, Home/Reminders, weekly
  digest view, expiry/bill reminders — computed on-device from real
  wallet/catalogue data (`src/lib/watchlist.ts`, `src/lib/logic.ts`).
- **Local browser Notification**: shown only when the user granted
  browser permission and enabled it. This is not server push; nothing
  arrives when the app/browser is closed.

## What does NOT exist — NOT DONE (do not claim otherwise)

- No web-push subscription flow, VAPID keys, or push sender.
- No email sender, sending domain, or unsubscribe endpoint.
- No SMS provider.
- No delivery logs, because nothing is sent server-side.

Settings labelled weekly digest / email / SMS are in-app/settings-only
and must stay labelled that way until a sender is deployed and a
delivery row proves a real send.

## Prepared in this phase — PREPARED (code only)

- `src/lib/notifications.ts` — pure, tested decision layer:
  `CHANNEL_CAPABILITY` (push/email/SMS `configured: false`, so no code
  path can return them as sendable), deterministic dedupe keys
  (user+kind+subject+event-date+lead-bucket), lead-window, per-kind
  opt-out, unsubscribe (in-app only), quiet-hours defer (never drop),
  retry backoff with a 5-attempt dead-letter ceiling, digest grouping.
  Covered by `scripts/platform-check.mjs`.
- `supabase/migration-2026-12-platform-prep.sql` — **not run**; owner
  approval + backup required. Adds `notification_preferences`,
  `push_subscriptions` (owner-only RLS; endpoint is a capability URL),
  and `notification_deliveries` outbox whose
  `unique(user_id, dedupe_key, channel)` constraint is the
  duplicate-send guard. Users can read their delivery history; only a
  future service-role sender writes rows, so clients cannot fake
  "sent" records.

## Sender design (when owner approves a provider)

1. Scheduler (pg_cron → Edge Function, same pattern as research)
   computes due events server-side from synced wallet/catalogue rows,
   applying `decideNotification` rules (port, don't re-decide).
2. Insert outbox rows first (`on conflict do nothing` = dedupe), then
   claim `queued` rows with a lease, send, mark `sent`/`failed` with
   `retryDelayMs` backoff; 5th failure → `dead`.
3. Web push: generate VAPID keypair (secret in Supabase secrets,
   public key in frontend env), subscription UI with explicit opt-in,
   handle 404/410 by deleting the subscription.
4. Email: verified sending domain (SPF/DKIM/DMARC), one-click
   unsubscribe that sets `notification_preferences.unsubscribed`,
   bounce/complaint webhooks marking the address suppressed.
5. SMS: only with a DLT-registered sender/template in India; cost and
   consent review first. Lowest priority.
6. Verification before any "notifications work" claim: a real device
   receives a push with the app closed, a delivery row shows `sent`,
   a duplicate scheduler run produces no second message, quiet hours
   and unsubscribe are honoured end-to-end.
