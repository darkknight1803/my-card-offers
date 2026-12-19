// Follow / watchlist UI: Home alert section + weekly digest view,
// also shown inside Reminders. In-app only by design — no push,
// email or SMS is sent, and the copy says so plainly.
import { BellRing, CalendarClock, Eye, Newspaper, Sparkles, X } from "lucide-react";
import { useMemo, useState } from "react";
import type { AppCtx } from "../App";
import type { CatalogueOffer } from "../data/catalogue";
import { fmtDate, todayISO } from "../lib/format";
import { daysLeft } from "../lib/logic";
import { toggleFollow, watchlistAlerts, type FollowKind } from "../lib/watchlist";
import { btnGhost, cardCls, chipCls } from "./ui";

function OfferRow({ offer, ctx, badge }: { offer: CatalogueOffer; ctx: AppCtx; badge?: string }) {
  const left = offer.validTill ? daysLeft(offer.validTill) : null;
  return (
    <button type="button" onClick={() => ctx.goViewOffer(offer)}
      aria-label={`${offer.merchant} — ${offer.title}`}
      className="flex min-h-11 w-full items-center gap-3 py-2.5 text-left">
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium text-[var(--text)]">
          {offer.merchant} — {offer.title}
        </span>
        <span className="block text-xs text-[var(--dim)]">
          {offer.issuer} · {offer.category}
          {offer.validTill
            ? ` · ${left === 0 ? "expires today" : left === 1 ? "1 day left" : `${left} days left`} (${fmtDate(offer.validTill)})`
            : " · no end date stated"}
        </span>
      </span>
      {badge && <span className={chipCls}>{badge}</span>}
    </button>
  );
}

export function WatchlistSection({ ctx, compact = false }: { ctx: AppCtx; compact?: boolean }) {
  const follows = ctx.prefs.follows;
  const [digestOpen, setDigestOpen] = useState(false);
  const alerts = useMemo(
    () => watchlistAlerts(ctx.allCatalogue, follows, todayISO()),
    [ctx.allCatalogue, follows],
  );
  const unfollow = (kind: FollowKind, value: string) =>
    ctx.patchPrefs({ follows: toggleFollow(follows, kind, value, todayISO()) });

  if (follows.length === 0) {
    if (compact) return null;
    return (
      <section aria-label={ctx.t("watchlist")} className={`${cardCls} panel-pad watchlist-section`}>
        <h2 className="flex items-center gap-2 text-lg font-bold text-[var(--text)]">
          <Eye size={18} className="text-[var(--accent)]" /> {ctx.t("watchlist")}
        </h2>
        <p className="mt-1 text-sm text-[var(--dim)]">{ctx.t("noFollowsYet")}</p>
        <button type="button" className={`${btnGhost} mt-3 min-h-11`} onClick={() => ctx.go("offers")}>
          {ctx.t("browseOffers")}
        </button>
      </section>
    );
  }

  const alertCount = alerts.newOffers.length + alerts.expiring.length;
  return (
    <section aria-label={ctx.t("watchlist")} className={`${cardCls} panel-pad watchlist-section`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-lg font-bold text-[var(--text)]">
          <BellRing size={18} className="text-[var(--accent)]" /> {ctx.t("watchlist")}
          {alertCount > 0 && <span className={chipCls}>{alertCount}</span>}
        </h2>
        <button type="button" className={`${btnGhost} min-h-11`} aria-expanded={digestOpen}
          onClick={() => setDigestOpen(!digestOpen)}>
          <Newspaper size={16} /> {ctx.t("weeklyDigest")}
        </button>
      </div>
      <p className="mt-1 text-sm text-[var(--dim)]">{ctx.t("watchlistSub")}</p>

      <div className="mt-3 flex flex-wrap gap-2" aria-label={ctx.t("following")}>
        {follows.map((f) => (
          <span key={`${f.kind}:${f.value}`} className={`${chipCls} inline-flex min-h-11 items-center gap-1.5`}>
            {f.value}
            <button type="button" aria-label={`${ctx.t("unfollow")} ${f.value}`}
              className="flex min-h-11 min-w-11 items-center justify-center"
              onClick={() => unfollow(f.kind, f.value)}>
              <X size={14} />
            </button>
          </span>
        ))}
      </div>

      {alerts.newOffers.length > 0 && (
        <div className="mt-4">
          <h3 className="flex items-center gap-2 font-bold text-[var(--text)]">
            <Sparkles size={16} className="text-[var(--accent)]" /> {ctx.t("newForYou")} ({alerts.newOffers.length})
          </h3>
          <div className="divide-y divide-[var(--border)]">
            {alerts.newOffers.slice(0, 5).map((o) => (
              <OfferRow key={o.id} offer={o} ctx={ctx} badge={ctx.t("newBadge")} />
            ))}
          </div>
        </div>
      )}

      {alerts.expiring.length > 0 && (
        <div className="mt-4">
          <h3 className="flex items-center gap-2 font-bold text-[var(--text)]">
            <CalendarClock size={16} className="text-[var(--accent)]" /> {ctx.t("expiringFollowed")} ({alerts.expiring.length})
          </h3>
          <div className="divide-y divide-[var(--border)]">
            {alerts.expiring.slice(0, 5).map((o) => <OfferRow key={o.id} offer={o} ctx={ctx} />)}
          </div>
        </div>
      )}

      {alertCount === 0 && (
        <p className="mt-3 text-sm text-[var(--dim)]">{ctx.t("watchlistQuiet")}</p>
      )}

      {digestOpen && (
        <div className="watchlist-digest mt-4 rounded-2xl bg-[var(--surface2)] p-4">
          <h3 className="font-bold text-[var(--text)]">{ctx.t("weeklyDigest")}</h3>
          <p className="mt-0.5 text-xs text-[var(--dim)]">{ctx.t("digestSub")}</p>
          {alerts.digestBest.length > 0 && (
            <>
              <h4 className="mt-3 text-sm font-bold text-[var(--text)]">{ctx.t("bestFollowed")}</h4>
              <div className="divide-y divide-[var(--border)]">
                {alerts.digestBest.map((o) => <OfferRow key={`best-${o.id}`} offer={o} ctx={ctx} />)}
              </div>
            </>
          )}
          {alerts.digestExpiring.length > 0 && (
            <>
              <h4 className="mt-3 text-sm font-bold text-[var(--text)]">{ctx.t("expiringSoon")}</h4>
              <div className="divide-y divide-[var(--border)]">
                {alerts.digestExpiring.map((o) => <OfferRow key={`exp-${o.id}`} offer={o} ctx={ctx} />)}
              </div>
            </>
          )}
          {alerts.followedLive.length === 0 && (
            <p className="mt-2 text-sm text-[var(--dim)]">{ctx.t("watchlistQuiet")}</p>
          )}
        </div>
      )}
      <p className="mt-3 text-xs text-[var(--dim)]">{ctx.t("inAppOnlyNote")}</p>
    </section>
  );
}
