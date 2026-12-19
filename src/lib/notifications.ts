// ============================================================================
// Notification architecture — pure decision logic, NO sender.
// ----------------------------------------------------------------------------
// Honesty contract (baseline §11): today the app delivers IN-APP alerts
// only (Home/Reminders/digest computed on-device) plus a local browser
// Notification when the user granted permission. There is NO web-push
// subscription/VAPID sender, NO email sender and NO SMS sender behind
// this module, and nothing here may be described as delivered by those
// channels. This file is the tested decision layer a future sender
// (docs/NOTIFICATIONS_ARCHITECTURE.md + the optional, not-yet-run
// supabase/migration-2026-12-platform-prep.sql outbox) must reuse so
// dedupe, quiet hours, preference and retry rules are decided once,
// deterministically, instead of inside a cron job.
// ============================================================================

export type NotificationKind =
  | "offer-expiry" | "gift-expiry" | "coupon-expiry" | "card-expiry"
  | "bill-due" | "watchlist-new" | "watchlist-expiring" | "weekly-digest"
  | "personal-offer-expiry" | "moderation-status";

export type DeliveryChannel = "in-app" | "local-browser" | "web-push" | "email" | "sms";

/** What is actually wired today. A channel flips to true only when a
 *  sender is deployed AND a delivery log proves it — never by settings UI. */
export const CHANNEL_CAPABILITY: Record<DeliveryChannel, { configured: boolean; note: string }> = {
  "in-app": { configured: true, note: "Computed on-device from real wallet/catalogue data." },
  "local-browser": { configured: true, note: "Browser Notification API, only after user permission; no server push." },
  "web-push": { configured: false, note: "No VAPID keys, subscription store or push sender deployed." },
  email: { configured: false, note: "No email sender/domain configured; digest setting is in-app only." },
  sms: { configured: false, note: "No SMS provider configured." },
};

export interface NotificationPrefs {
  /** Per-kind opt-in; absent = default on for expiry kinds, off for digest. */
  kinds?: Partial<Record<NotificationKind, boolean>>;
  /** Channels the user opted into (capability still gates delivery). */
  channels?: Partial<Record<DeliveryChannel, boolean>>;
  /** Local quiet hours "HH:MM" 24h; may wrap midnight (22:00–07:00). */
  quietFrom?: string;
  quietTo?: string;
  /** Days before the event date to first remind (clamped 0–30). */
  leadDays?: number;
  /** Hard opt-out of everything except in-app (unsubscribe). */
  unsubscribed?: boolean;
}

export interface NotificationEvent {
  kind: NotificationKind;
  /** Stable id of the thing expiring/due (offer/record id). */
  subjectId: string;
  /** ISO yyyy-mm-dd the event is about (expiry / due date). */
  eventDate: string;
  title: string;
  body: string;
}

const DAY_MS = 86_400_000;
const isoDay = (v: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(v);

/**
 * Deterministic idempotency/dedupe key: same user + kind + subject +
 * event date + lead bucket always yields the same key, so a retried or
 * duplicated scheduler run cannot double-send. The bucket is the number
 * of whole days before the event, so "7 days before" and "1 day before"
 * are distinct, intentional reminders.
 */
export function notificationDedupeKey(
  userId: string, event: NotificationEvent, daysBeforeEvent: number,
): string {
  const bucket = Math.max(0, Math.floor(daysBeforeEvent));
  return ["mco", userId || "guest", event.kind, event.subjectId, event.eventDate, `d${bucket}`]
    .map((x) => String(x).replace(/[^a-zA-Z0-9._-]/g, "-"))
    .join(":");
}

export function isQuietTime(now: Date, prefs: NotificationPrefs): boolean {
  const parse = (v?: string): number | null => {
    const m = /^(\d{1,2}):(\d{2})$/.exec(v ?? "");
    if (!m) return null;
    const mins = Number(m[1]) * 60 + Number(m[2]);
    return Number(m[1]) <= 23 && Number(m[2]) <= 59 ? mins : null;
  };
  const from = parse(prefs.quietFrom);
  const to = parse(prefs.quietTo);
  if (from === null || to === null || from === to) return false;
  const cur = now.getHours() * 60 + now.getMinutes();
  return from < to ? cur >= from && cur < to : cur >= from || cur < to;
}

export type NotificationDecision =
  | { action: "send-in-app"; channels: DeliveryChannel[]; dedupeKey: string; daysBeforeEvent: number }
  | { action: "defer-quiet-hours" | "skip"; reason: string; dedupeKey: string; daysBeforeEvent: number };

/**
 * Decide one event at one moment. Pure: same inputs, same decision.
 * Rules: invalid/past events skip; outside the lead window skip; kind
 * opt-out skips; unsubscribed keeps in-app only; quiet hours defer
 * (never drop) non-in-app channels; unconfigured channels are never
 * returned as sendable, however the prefs are set.
 */
export function decideNotification(
  userId: string,
  event: NotificationEvent,
  prefs: NotificationPrefs,
  now: Date,
  alreadySentKeys: ReadonlySet<string> = new Set(),
): NotificationDecision {
  const todayISO = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const daysBeforeEvent = isoDay(event.eventDate)
    ? Math.round((Date.parse(`${event.eventDate}T00:00:00Z`) - Date.parse(`${todayISO}T00:00:00Z`)) / DAY_MS)
    : Number.NaN;
  const dedupeKey = notificationDedupeKey(userId, event, Number.isFinite(daysBeforeEvent) ? daysBeforeEvent : 0);
  const skip = (reason: string): NotificationDecision =>
    ({ action: "skip", reason, dedupeKey, daysBeforeEvent });
  if (!isoDay(event.eventDate) || !Number.isFinite(daysBeforeEvent)) return skip("invalid event date");
  if (daysBeforeEvent < 0) return skip("event already passed");
  const lead = Math.min(30, Math.max(0, Math.floor(prefs.leadDays ?? 7)));
  if (daysBeforeEvent > lead) return skip(`outside ${lead}-day lead window`);
  const kindDefault = event.kind !== "weekly-digest";
  if ((prefs.kinds?.[event.kind] ?? kindDefault) === false) return skip("kind opted out");
  if (alreadySentKeys.has(dedupeKey)) return skip("duplicate (dedupe key already delivered)");

  const wanted: DeliveryChannel[] = (Object.keys(CHANNEL_CAPABILITY) as DeliveryChannel[])
    .filter((ch) => CHANNEL_CAPABILITY[ch].configured)
    .filter((ch) => ch === "in-app" || (!prefs.unsubscribed && prefs.channels?.[ch] === true));
  if (wanted.length > 1 && isQuietTime(now, prefs)) {
    return {
      action: "defer-quiet-hours",
      reason: "quiet hours: in-app now, other channels after quiet hours end",
      dedupeKey, daysBeforeEvent,
    };
  }
  return { action: "send-in-app", channels: wanted, dedupeKey, daysBeforeEvent };
}

/** Retry policy for a future sender: exponential backoff, capped, with a
 *  hard attempt ceiling after which the outbox row is dead-lettered —
 *  a failing provider must never retry (or bill) forever. */
export function retryDelayMs(attempt: number): number | null {
  const n = Math.floor(attempt);
  if (!Number.isFinite(n) || n < 0) return null;
  if (n >= 5) return null; // dead-letter after 5 attempts
  return Math.min(3_600_000, 60_000 * 2 ** n); // 1m, 2m, 4m, 8m, 16m
}

/** Group events into one digest per kind, soonest first, deduped by
 *  subject+date — the weekly digest is a view over real events, never
 *  a separately invented list. */
export function digestGroups(events: NotificationEvent[]): Map<NotificationKind, NotificationEvent[]> {
  const seen = new Set<string>();
  const out = new Map<NotificationKind, NotificationEvent[]>();
  for (const e of [...events].sort((a, b) => a.eventDate.localeCompare(b.eventDate))) {
    const key = `${e.kind}|${e.subjectId}|${e.eventDate}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.set(e.kind, [...(out.get(e.kind) ?? []), e]);
  }
  return out;
}
