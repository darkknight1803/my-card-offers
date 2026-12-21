// Route-level chunk (lazy-loaded from App).
import { Suspense, lazy } from "react";
const AdminPanel = lazy(() => import("./Admin").then((m) => ({ default: m.AdminPanel })));
import { Codes } from "./Codes";
import { Avatar, Empty, Field, Row, Sheet, Toggle, avatarInitials, btnDanger, btnGhost, btnPrimary, cardCls, chipCls, inputCls, labelCls } from "./ui";
import { isCatalogueLive, latestCatalogueVerifiedOn } from "../data/catalogue";
import { canonicalIssuers } from "../lib/landing";
import { keyActionFeedback } from "../lib/feedback";
import { CATEGORIES, fmtDate, hashColor, uid } from "../lib/format";
import { hashPin } from "../lib/logic";
import { validateBackup } from "../services/api";
import { isSupabaseConfigured } from "../services/supabase";
import { Bell, Calculator, Check, ChevronRight, Coins, Copy, Download, Gauge, Gift, Heart, HelpCircle, Landmark, Layers, Lock, LogOut, Receipt, Search, Settings, ShieldCheck, SlidersHorizontal, Sparkles, Star, Ticket, Trash2, TrendingUp, Upload, User, Wallet, X } from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import { InstallAppRow, CardDesignPreview, download, type AppCtx } from "../App";
import { copyText } from "../lib/clipboard";
import { money, plural } from "../lib/cardHelpers";
import type { NavTarget } from "../lib/routing";
import type { D, Rec } from "../lib/types";

export function HelpScreen({ ctx }: { ctx: AppCtx }) {
  const faqs: [string, string][] = [
    ["How do verified offers work?", "Offers in Discover were checked on official bank, network or merchant pages, with the source link and last-verified date on each card. It is a curated catalogue, not a live bank feed — always re-check the official page before paying."],
    ["What card details do you store?", "Only the last 4 digits, bank, card name, network and expiry you enter. Never a full card number, CVV or card PIN — the app never asks for them."],
    ["How does Best Card Finder rank options?", "It compares your active cards, verified offers, gift cards and coupons, applying stated caps and minimum spends. Guaranteed and estimated savings (\"up to\" discounts, reward-point values) are labelled separately."],
    ["Are gift card PINs synced?", "PIN stays on this device only — never synced. Gift codes sync only as AES-GCM ciphertext when the vault is available, otherwise they stay on this device. Codes are masked by default and auto-hide 15 seconds after you reveal them."],
    ["What does Not Verified mean?", "Benefits, fees or offers you entered yourself, or sample/popular cards, have not been checked against your bank. They are labelled Not Verified so you never mistake them for confirmed benefits."],
    ["An offer looks wrong or expired. What can I do?", "Use \"Report wrong/expired\" on the offer, or suggest a new offer from the Offers tab. Reports land in the admin review queue."],
  ];
  return (
    <div className="min-w-0 space-y-5 rounded-[28px] bg-[var(--bg)] p-3 font-[Manrope,system-ui,sans-serif] text-[var(--text)] min-[480px]:p-5">
      <header className="rounded-[24px] bg-[linear-gradient(135deg,#111111,#2B2B2B)] p-4 shadow-[0_16px_36px_-18px_rgba(0,0,0,0.8)] min-[480px]:p-5">
        <h1 className="page-title font-['Fraunces',Manrope,system-ui,sans-serif] font-extrabold tracking-tight text-white">{ctx.t("help")}</h1>
        <p className="mt-1 text-sm font-medium text-white/85">{ctx.t("tagline")}</p>
      </header>
      <section className={`${cardCls} panel-pad`} aria-label="Help and FAQ">
        <h2 className="mb-2 font-bold text-[var(--text)]">Frequently asked questions</h2>
        <div className="divide-y divide-[var(--border)]">
          {faqs.map(([q, a]) => (
            <details key={q} className="group py-3">
              <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 font-medium text-[var(--text)]">
                {q}
                <ChevronRight size={18} className="shrink-0 text-[var(--dim)] transition-transform group-open:rotate-90" />
              </summary>
              <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">{a}</p>
            </details>
          ))}
        </div>
      </section>
      <section className={`${cardCls} panel-pad`} aria-label="Support">
        <h2 className="mb-2 font-bold text-[var(--text)]">Support</h2>
        <div className="divide-y divide-[var(--border)]">
          <Row title={ctx.t("suggestOffer")} sub="Spotted an offer we don't list? Send it for verification"
            onClick={ctx.openSuggest} right={<ChevronRight size={18} className="text-[var(--dim)]" />} />
          <Row title="Browse verified offers" sub="Check the official page linked on each offer"
            onClick={() => ctx.goView("allOffers")} right={<ChevronRight size={18} className="text-[var(--dim)]" />} />
          <Row title={ctx.t("settingsProfile")} sub="Theme, language, privacy, your data and account"
            onClick={() => ctx.goView("profile")} right={<ChevronRight size={18} className="text-[var(--dim)]" />} />
        </div>
        <p className="mt-3 text-xs leading-relaxed text-[var(--dim)]">
          My Card Offers never asks for your full card number, CVV, card PIN or bank login.
          If anyone asks for those claiming to be us, do not share them.
        </p>
      </section>
    </div>
  );
}

export function ProfileScreen({ ctx, allRecords, onImport, onClearAll, onLockNow }: {
  ctx: AppCtx; allRecords: Rec[];
  onImport: (records: { id: string; kind: string; data: D }[], settings: D | null) => void;
  onClearAll: () => void; onLockNow: () => void;
}) {
  const s = ctx.settings;
  const [panel, setPanel] = useState<string | null>(null);
  const [newProfile, setNewProfile] = useState("");
  const [profileError, setProfileError] = useState("");
  const [showDesignPreview, setShowDesignPreview] = useState(
    () => typeof window !== "undefined" && window.location.hash === "#card-design-preview");
  useEffect(() => {
    const onHash = () => {
      if (window.location.hash === "#card-design-preview") setShowDesignPreview(true);
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);
  const [pin, setPin] = useState("");
  const [feedback, setFeedback] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const reminders: D = s.reminders ?? {};
  const setReminders = (patch: D) => ctx.patchSettings({ reminders: { ...reminders, ...patch } });

  const exportJSON = () => {
    // Privacy: a backup must never carry admin/app-lock password hashes.
    // Gift-card codes/PINs stay (that is the point of a backup) and the
    // toast warns to keep the file private.
    const { adminHash: _adminHash, ...safeSettings } = s as Record<string, unknown>;
    download("my-card-offers-backup.json", JSON.stringify({
      app: "my-card-offers", version: 2, exportedAt: new Date().toISOString(),
      records: allRecords.filter((r) => !r.deletedAt).map((r) => ({ id: r.id, kind: r.kind, data: r.data })),
      settings: { ...safeSettings,
        appLock: { ...((s.appLock as Record<string, unknown>) ?? {}), pinHash: "" } },
    }, null, 2), "application/json");
    ctx.toast("Backup downloaded — it contains gift-card codes/PINs, keep it private");
  };
  const exportCSV = () => {
    const rows = [["kind", "name", "detail", "bank", "category", "expiry", "status", "source", "sourceUrl"]];
    for (const r of allRecords.filter((x) => !x.deletedAt)) {
      rows.push([r.kind, r.data.merchant ?? r.data.brand ?? r.data.name ?? r.id, r.data.title ?? "", r.data.bank ?? "",
        r.data.category ?? "", r.data.expiry ?? "", r.data.status ?? "", r.data.source ?? "", r.data.sourceUrl ?? ""]);
    }
    // Neutralise spreadsheet formula injection: a cell starting with
    // =, +, -, @ (or tab/CR) is prefixed with an apostrophe (QA 2026-12-19).
    const csvCell = (c: unknown) => {
      const s = String(c);
      return `"${(/^[=+\-@\t\r]/.test(s) ? `'${s}` : s).replaceAll('"', '""')}"`;
    };
    download("my-card-offers.csv", rows.map((r) => r.map(csvCell).join(",")).join("\n"), "text/csv");
  };
  // Canonical issuers — same definition as Landing/Offers filter, so
  // this count matches "N banks & networks" everywhere (raw issuer
  // strings gave 47 vs canonical 33: counts drift).
  const sourceRows = canonicalIssuers(ctx.allCatalogue.map((o) => o.issuer))
    .map((issuer) => {
      const offers = ctx.allCatalogue.filter((o) =>
        canonicalIssuers([o.issuer]).includes(issuer));
      return { issuer, offers, live: offers.filter((o) => isCatalogueLive(o)).length,
        sourceUrl: offers.find((o) => o.sourceUrl)?.sourceUrl };
    });
  const seenSourceUrls = new Set<string>();

  return (
    <div className="min-w-0 space-y-5 rounded-[28px] bg-[var(--bg)] p-3 font-[Manrope,system-ui,sans-serif] text-[var(--text)] min-[480px]:p-5">
      <header className="page-header profile-page-header flex-wrap rounded-[24px] bg-[linear-gradient(135deg,#111111,#2B2B2B)] p-4 shadow-[0_16px_36px_-18px_rgba(0,0,0,0.8)] min-[480px]:p-5 flex flex-col items-stretch gap-3 min-[560px]:flex-row min-[560px]:flex-wrap min-[560px]:items-center min-[560px]:justify-between">
        <Avatar name={s.user?.name || ""} size={60} />
        <div className="min-w-0 flex-1">
          <h1 className="page-title font-['Fraunces',Manrope,system-ui,sans-serif] font-extrabold tracking-tight text-white">{s.user?.name || "Your wallet"}</h1>
          <p className="text-sm font-medium text-white/85">{ctx.cloud ? "Synced to your private Supabase account · no bank login" : "Stored only on this device · no bank login"}</p>
        </div>
        {s.sampleData && <span className={`${chipCls} demo-pill`}>Demo data</span>}
      </header>

      {/* My Card AI menu entry (discoverability fix) */}
      <section className={`${cardCls} panel-pad`} aria-label={ctx.t("offerAssistant")}>
        <button type="button" onClick={() => ctx.goView("offerAssistant")} aria-label={ctx.t("aiAssistantOpen")}
          className="ai-entry-profile flex min-h-11 w-full items-center gap-4 text-left">
          <span className="flex shrink-0 items-center justify-center rounded-[16px] bg-[linear-gradient(135deg,#111111,#2B2B2B)] text-white" style={{ width: 48, height: 48 }} aria-hidden><Sparkles size={24} /></span>
          <span className="min-w-0 flex-1">
            <span className="block font-bold text-[var(--text)]">{ctx.t("offerAssistant")} · {ctx.t("aiAddOffer")}</span>
            <span className="mt-0.5 block text-sm text-[var(--dim)]">{ctx.t("aiAssistantSub")}</span>
          </span>
          <ChevronRight size={20} className="shrink-0 text-[var(--accent)]" aria-hidden />
        </button>
      </section>

      {/* Explore menu: every section reachable on mobile too (audit fix) */}
      <section className={`${cardCls} panel-pad`} aria-label={ctx.t("exploreSections")}>
        <h2 className="font-bold text-[var(--text)]">{ctx.t("exploreSections")}</h2>
        <div className="profile-explore-menu mt-2 divide-y divide-[var(--border)]">
          {([
            ["gift", ctx.t("giftCards"), <Gift key="i" size={18} />],
            ["coupons", ctx.t("coupons"), <Ticket key="i" size={18} />],
            ["vouchers", ctx.t("vouchers"), <Ticket key="i" size={18} />],
            ["walletHistory", ctx.t("usedExpired"), <Receipt key="i" size={18} />],
            ["savedOffers", ctx.t("savedOffers"), <Heart key="i" size={18} />],
            ["finder", ctx.t("bestCardFinder"), <Search key="i" size={18} />],
            ["emi", ctx.t("emiCalculator"), <Calculator key="i" size={18} />],
            ["points", ctx.t("rewardPoints"), <Coins key="i" size={18} />],
            ["insights", ctx.t("cardInsights"), <Gauge key="i" size={18} />],
            ["notifications", ctx.t("notifications"), <Bell key="i" size={18} />],
            ["help", ctx.t("helpSupport"), <HelpCircle key="i" size={18} />],
          ] as [NavTarget, string, ReactNode][]).map(([target, label, icon]) => (
            <button key={target} type="button" onClick={() => ctx.goView(target)}
              className="flex min-h-11 w-full items-center gap-3 py-2.5 text-left font-medium text-[var(--text)]">
              <span className="text-[var(--accent)]">{icon}</span>
              <span className="min-w-0 flex-1">{label}</span>
              <ChevronRight size={18} className="text-[var(--dim)]" aria-hidden />
            </button>
          ))}
          {(ctx.cloud?.role === "admin" || !!s.adminHash) && (
            <button type="button" onClick={() => ctx.goView("admin")}
              className="flex min-h-11 w-full items-center gap-3 py-2.5 text-left font-medium text-[var(--text)]">
              <span className="text-[var(--accent)]"><ShieldCheck size={18} /></span>
              <span className="min-w-0 flex-1">{ctx.t("admin")}</span>
              <ChevronRight size={18} className="text-[var(--dim)]" aria-hidden />
            </button>
          )}
        </div>
      </section>

      <section className={`${cardCls} panel-pad`} aria-label={ctx.t("savingsAnalytics")}>
        <h2 className="flex items-center gap-2 font-bold text-[var(--text)]">
          <TrendingUp size={18} className="text-[var(--accent)]" /> {ctx.t("savingsAnalytics")}
        </h2>
        <p className="mt-1 text-sm text-[var(--dim)]">
          {money(ctx.savings.reduce((a, x) => a + Number(x.data.amount ?? 0), 0), ctx.cur, ctx.hideBal)}
          {" "}{ctx.t("realisedSavings")} · {ctx.savings.length} logged saving{ctx.savings.length === 1 ? "" : "s"}
        </p>
        <button type="button" className={`${btnGhost} mt-3 min-h-11`} onClick={() => ctx.goView("analytics")}>
          Open savings analytics <ChevronRight size={16} aria-hidden />
        </button>
      </section>

      <section id="family-profiles" className={`${cardCls} panel-pad scroll-mt-28`} aria-label="Family profiles">
        <h2 className="font-bold text-[var(--text)]">{ctx.t("familyProfiles")}</h2>
        <div className="mt-3 flex flex-wrap gap-2">
          {[...new Map(ctx.profiles.map((p) => [p.id, p] as const)).values()].map((p) => (
            <button key={p.id} type="button" aria-pressed={s.activeProfileId === p.id}
              onClick={() => { ctx.patchSettings({ activeProfileId: p.id }); ctx.toast(`Switched to ${p.data.name}`); }}
              className={`flex min-h-11 items-center gap-2 rounded-full border px-4 py-2.5 font-semibold ${s.activeProfileId === p.id ? "border-transparent bg-[linear-gradient(135deg,#111111,#2B2B2B)] text-white shadow-[0_8px_20px_-10px_rgba(0,0,0,0.8)] ring-2 ring-inset ring-white/40" : "border-[var(--border)] bg-[var(--surface)] text-[var(--dim)] hover:text-[var(--text)]"}`}>
              <span className="flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold text-white" style={{ background: p.data.color }}>{avatarInitials(String(p.data.name ?? ""))}</span>
              {p.data.name}
            </button>
          ))}
          {ctx.profiles.length === 0 && <p className="text-sm text-[var(--dim)]">No profiles yet — add one below.</p>}
        </div>
        <form className="mt-3 flex gap-2" onSubmit={(e) => {
          e.preventDefault();
          const name = newProfile.trim().replace(/\s+/g, " ");
          if (!name) { setProfileError("Enter a name for the family member."); return; }
          // Duplicate family profiles (case/spacing variants) would split
          // one person's cards across two identical-looking profiles.
          if (ctx.profiles.some((p) => String(p.data.name ?? "").trim().replace(/\s+/g, " ").toLowerCase() === name.toLowerCase())) {
            setProfileError(ctx.t("familyDuplicate"));
            return;
          }
          setProfileError("");
          ctx.save("profile", uid("profile"), { name, color: hashColor(name) });
          setNewProfile(""); ctx.toast("Profile added");
        }}>
          <input aria-label="New profile name" aria-invalid={!!profileError}
            aria-describedby={profileError ? "family-profile-error" : undefined}
            className={inputCls} placeholder="Add family member…" value={newProfile}
            onChange={(e) => { setNewProfile(e.target.value); setProfileError(""); }} />
          <button type="submit" className={btnGhost}>Add</button>
        </form>
        {profileError && <p id="family-profile-error" role="alert" className="mt-2 text-sm font-medium text-[var(--bad)]">{profileError}</p>}
        <Row title="Shared wallet" sub="Profiles see items marked shared"
          right={<Toggle label="Shared wallet" checked={!!s.sharedWallet} onChange={(v) => ctx.patchSettings({ sharedWallet: v })} />} />
      </section>

      <section className={`${cardCls} panel-pad`} aria-label="Appearance, language and currency">
        <h2 className="font-bold text-[var(--text)]">Appearance, language &amp; currency</h2>
        <div className="mt-3 grid gap-4 sm:grid-cols-3">
          <Field label="Theme">
            <select aria-label="Theme" className={inputCls} value={s.theme ?? "system"} onChange={(e) => ctx.patchSettings({ theme: e.target.value })}>
              <option value="system">System</option><option value="light">Light</option><option value="dark">Dark</option>
            </select>
          </Field>
          <Field label="Language">
            <select aria-label="Language" className={inputCls} value={s.language ?? "en"} onChange={(e) => ctx.patchSettings({ language: e.target.value })}>
              <option value="en">English</option><option value="hi">हिन्दी (Hindi)</option>
            </select>
            <span className="field-help block">{ctx.t("hindiPartialNote")}</span>
          </Field>
          <Field label="Currency">
            <select aria-label="Currency" className={inputCls} value="INR" onChange={() => ctx.patchSettings({ currency: "INR" })}>
              <option value="INR">₹ INR (Indian rupees)</option>
            </select>
            <span className="field-help block">{ctx.t("currencyInrNote")}</span>
          </Field>
        </div>
        <form className="mt-4 flex items-end gap-2" onSubmit={(e) => {
          e.preventDefault();
          const fd = new FormData(e.currentTarget);
          ctx.patchSettings({ user: { ...(s.user ?? {}), name: String(fd.get("name") ?? "") } });
          ctx.toast("Name saved");
        }}>
          <Field label="Your name"><input name="name" aria-label="Name" className={inputCls} defaultValue={s.user?.name ?? ""} /></Field>
          <button type="submit" className={btnPrimary}>Save</button>
        </form>
      </section>


      <section className={`${cardCls} panel-pad`} aria-label={ctx.t("personalisation")}>
        <h2 className="flex items-center gap-2 font-bold text-[var(--text)]">
          <SlidersHorizontal size={18} className="text-[var(--accent)]" /> {ctx.t("personalisation")}
        </h2>
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          <Field label={ctx.t("goldIntensity")}>
            <select aria-label={ctx.t("goldIntensity")} className={inputCls} value={ctx.prefs.goldIntensity}
              onChange={(e) => ctx.patchPrefs({ goldIntensity: e.target.value === "subtle" ? "subtle" : "standard" })}>
              <option value="standard">{ctx.t("goldStandard")}</option>
              <option value="subtle">{ctx.t("goldSubtle")}</option>
            </select>
          </Field>
          <Field label={ctx.t("defaultCategory")}>
            <select aria-label={ctx.t("defaultCategory")} className={inputCls} value={ctx.prefs.defaultCategory}
              onChange={(e) => ctx.patchPrefs({ defaultCategory: e.target.value })}>
              <option value="">Any</option>
              {[...new Set(CATEGORIES)].map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </Field>
        </div>
        <div className="divide-y divide-[var(--border)]">
          <Row title={ctx.t("soundEffects")} sub="Generated blips on copy, palette and quick-add. Off by default."
            right={<Toggle label={ctx.t("soundEffects")} checked={ctx.prefs.soundEnabled}
              onChange={(v) => { ctx.patchPrefs({ soundEnabled: v }); if (v) setTimeout(() => keyActionFeedback("open"), 50); }} />} />
          <Row title={ctx.t("hapticsLabel")} sub="Tiny vibration on key actions, where supported. Off by default."
            right={<Toggle label={ctx.t("hapticsLabel")} checked={ctx.prefs.hapticsEnabled}
              onChange={(v) => ctx.patchPrefs({ hapticsEnabled: v })} />} />
          <Row title={ctx.t("commandCentre")} sub="Show, hide and reorder dashboard widgets from the dashboard Customise button."
            right={<button type="button" className={btnGhost} onClick={() => ctx.go("home")}>{ctx.t("dashboard")}</button>} />
          <Row title="Notification status" sub="Expiry and bill reminders are managed in the Reminders section below."
            right={<span className={`${chipCls} bg-[var(--surface2)] text-[var(--dim)]`}>
              {reminders.browserPush ? "Browser on" : "In-app only"}
            </span>} />
        </div>
        <p className={`${labelCls} mt-4`}>{ctx.t("favouriteMerchants")}</p>
        {ctx.prefs.favouriteMerchants.length === 0
          ? <p className="text-sm text-[var(--dim)]">None yet — star a merchant in the finder and it will appear here and in search suggestions.</p>
          : (
            <div className="flex flex-wrap gap-2">
              {[...new Map(ctx.prefs.favouriteMerchants.map((m) => [m.trim().toLowerCase(), m] as const)).values()].map((m) => (
                <span key={m} className={`${chipCls} min-h-11 border border-[var(--border-strong)] px-3.5 text-[var(--text)]`}>
                  <Star size={14} fill="currentColor" className="text-[var(--warn)]" /> {m}
                  <button type="button" aria-label={`Remove ${m} from favourite merchants`}
                    className="ml-1 flex min-h-11 min-w-11 items-center justify-center text-[var(--dim)]"
                    onClick={() => ctx.patchPrefs({
                      favouriteMerchants: ctx.prefs.favouriteMerchants.filter((x) => x !== m),
                    })}><X size={14} /></button>
                </span>
              ))}
            </div>
          )}
        {ctx.prefs.favouriteCardIds.length > 0 && (
          <p className="mt-3 text-sm text-[var(--dim)]">
            {ctx.t("favouriteCard")}: {ctx.prefs.favouriteCardIds
              .map((id) => ctx.cardName(id)).join(", ")}
          </p>
        )}
      </section>

      <section className={`${cardCls} panel-pad`} aria-label="Privacy controls">
        <h2 className="flex items-center gap-2 font-bold text-[var(--text)]"><ShieldCheck size={18} className="text-[var(--accent)]" /> Privacy controls</h2>
        <div className="divide-y divide-[var(--border)]">
          <Row title={ctx.t("hideBalances")} sub={ctx.t("hideBalancesSub")}
            right={<Toggle label={ctx.t("hideBalances")} checked={!!s.hideBalances} onChange={(v) => ctx.patchSettings({ hideBalances: v })} />} />
          <Row title="Hide codes by default" sub="Tap the eye to reveal a gift card code"
            right={<Toggle label="Hide codes" checked={!!s.hideCodes} onChange={(v) => ctx.patchSettings({ hideCodes: v })} />} />
          <Row title={ctx.t("hideCardDetails")} sub="Mask even the last 4 digits on card designs"
            right={<Toggle label={ctx.t("hideCardDetails")} checked={!!s.hideCardDetails}
              onChange={(v) => ctx.patchSettings({ hideCardDetails: v })} />} />
          <Row title={ctx.t("introAnimation")} sub="Cinematic logo intro, once per session"
            right={<Toggle label={ctx.t("introAnimation")} checked={s.introEnabled !== false}
              onChange={(v) => ctx.patchSettings({ introEnabled: v })} />} />
          <Row title={ctx.t("cardDesignPreview")} sub="See every catalog card design for review"
            right={<button type="button" className={btnGhost} onClick={() => setShowDesignPreview(true)}>
              <Layers size={16} /> {ctx.t("cardDesignPreview")}
            </button>} />
          <Row title={ctx.t("landingPage")} sub="Revisit the public landing page"
            right={<button type="button" className={btnGhost} onClick={() => ctx.openLanding()}>
              <Sparkles size={16} /> {ctx.t("landingPage")}
            </button>} />
          <Row title="App lock (PIN)" sub={s.appLock?.enabled ? `On · auto-lock after ${s.appLock.autoLockMins} min` : "Off — local PIN, stored as a salted hash"}
            right={<Toggle label="App lock" checked={!!s.appLock?.enabled} onChange={(v) => {
              if (v && !s.appLock?.pinHash) { ctx.toast("Set a 4-digit PIN below first"); return; }
              ctx.patchSettings({ appLock: { ...s.appLock, enabled: v } });
            }} />} />
        </div>
        <form className="mt-3 flex flex-wrap items-end gap-2" onSubmit={async (e) => {
          e.preventDefault();
          if (!/^\d{4}$/.test(pin)) { ctx.toast("PIN must be 4 digits"); return; }
          const pinHash = await hashPin(pin);
          ctx.patchSettings({ appLock: { enabled: true, pinHash, autoLockMins: s.appLock?.autoLockMins ?? 5 } });
          setPin(""); ctx.toast("App lock PIN set");
        }}>
          <Field label="Set / change PIN"><input aria-label="App lock PIN" inputMode="numeric" maxLength={4} className={inputCls} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} placeholder="4 digits" /></Field>
          <Field label="Auto-lock (minutes)">
            <select aria-label="Auto-lock minutes" className={inputCls} value={s.appLock?.autoLockMins ?? 5}
              onChange={(e) => ctx.patchSettings({ appLock: { ...s.appLock, autoLockMins: Number(e.target.value) } })}>
              {[1, 5, 15, 30].map((m) => <option key={m} value={m}>{m} min</option>)}
            </select>
          </Field>
          <button type="submit" className={btnGhost}><Lock size={16} /> Set PIN</button>
          {s.appLock?.enabled && <button type="button" className={btnGhost} onClick={onLockNow}>Lock now</button>}
        </form>
        <p className="mt-2 text-xs text-[var(--dim)]">The PIN only locks this app on this device. It is not your bank/card PIN — never enter that anywhere here.</p>
      </section>

      <section className={`${cardCls} panel-pad`} aria-label="Reminders">
        <h2 className="flex items-center gap-2 font-bold text-[var(--text)]"><Bell size={18} className="text-[var(--accent)]" /> Reminders</h2>
        <p className="mt-1 text-sm text-[var(--dim)]">
          Reminders are generated on-device from your wallet and shown in the app. There is no email/SMS service —
          browser notifications (below) can alert you while the app is open or installed.
        </p>
        <div className="divide-y divide-[var(--border)]">
          <Row title="Browser notifications" sub={"Notification" in window ? `Permission: ${Notification.permission}` : "Not supported in this browser"}
            right={<Toggle label="Browser notifications" checked={!!reminders.browserPush} onChange={async (v) => {
              if (v && "Notification" in window) {
                const perm = await Notification.requestPermission().catch(() => "denied" as NotificationPermission);
                if (perm !== "granted") { ctx.toast("Notification permission was not granted"); return; }
              }
              setReminders({ browserPush: v });
            }} />} />
        </div>
        <div className="mt-3 grid gap-4 sm:grid-cols-3">
          <Field label="Remind before expiry">
            <select aria-label="Remind before expiry" className={inputCls} value={reminders.daysBefore ?? 3} onChange={(e) => setReminders({ daysBefore: Number(e.target.value) })}>
              {[1, 3, 7, 15].map((d) => <option key={d} value={d}>{d} day{d > 1 ? "s" : ""} before</option>)}
            </select>
          </Field>
          <Field label="Quiet hours start">
            <input aria-label="Quiet hours start" type="time" className={inputCls} value={reminders.quietStart ?? "22:00"} onChange={(e) => setReminders({ quietStart: e.target.value })} />
          </Field>
          <Field label="Quiet hours end">
            <input aria-label="Quiet hours end" type="time" className={inputCls} value={reminders.quietEnd ?? "07:00"} onChange={(e) => setReminders({ quietEnd: e.target.value })} />
          </Field>
        </div>
        <div className="divide-y divide-[var(--border)]">
          <Row title="Weekly digest" sub="In-app summary setting; email delivery needs the Supabase backend"
            right={<Toggle label="Weekly digest" checked={!!reminders.weeklyDigest} onChange={(v) => setReminders({ weeklyDigest: v })} />} />
          <Row title="Email reminders (setting only)" sub="Needs backend — nothing is emailed yet"
            right={<Toggle label="Email reminders setting" checked={!!reminders.email} onChange={(v) => setReminders({ email: v })} />} />
          <Row title="SMS reminders (setting only)" sub="Needs backend — nothing is texted yet"
            right={<Toggle label="SMS reminders setting" checked={!!reminders.sms} onChange={(v) => setReminders({ sms: v })} />} />
        </div>
        <p className={`${labelCls} mt-4`}>Remind me about</p>
        <div className="divide-y divide-[var(--border)]">
          {([
            ["offerExpiry", "Offer expiry"], ["couponExpiry", "Coupon expiry"], ["giftExpiry", "Gift card expiry"],
            ["cardExpiry", "Card expiry"], ["billDue", "Bill due date"],
          ] as const).map(([key, label]) => (
            <Row key={key} title={label}
              right={<Toggle label={label} checked={reminders.types?.[key] !== false}
                onChange={(v) => setReminders({ types: { ...reminders.types, [key]: v } })} />} />
          ))}
        </div>
      </section>

      <section className={`${cardCls} panel-pad`} aria-label="Verified offer sources">
        <h2 className="flex items-center gap-2 font-bold text-[var(--text)]"><Landmark size={18} className="text-[var(--accent)]" /> Verified offer sources</h2>
        <p className="mt-1 text-sm text-[var(--dim)]">
          No bank account is connected and nothing is auto-fetched. {ctx.allCatalogue.filter((o) => isCatalogueLive(o)).length} live verified offers
          ({ctx.catalogueSource === "supabase" ? "from Supabase" : `bundled, verified ${fmtDate(latestCatalogueVerifiedOn(ctx.allCatalogue))}`};
          {" "}{ctx.allCatalogue.length} catalogued in total, including expired).
        </p>
        <details className="mt-2">
          <summary className="flex min-h-11 cursor-pointer list-none items-center font-semibold text-[var(--accent)]">
            Show {sourceRows.length} issuers &amp; their official sources
          </summary>
          <div className="divide-y divide-[var(--border)]">
            {sourceRows.map(({ issuer, offers, live, sourceUrl }) => {
              const firstForUrl = !!sourceUrl && !seenSourceUrls.has(sourceUrl);
              if (sourceUrl) seenSourceUrls.add(sourceUrl);
              return (
                <Row key={issuer} title={issuer} sub={`${live} live of ${offers.length} catalogued`}
                  right={firstForUrl
                    ? <a href={sourceUrl} target="_blank" rel="noreferrer" className="flex min-h-11 items-center text-sm font-semibold text-[var(--accent)]">Source</a>
                    : <span className="text-xs text-[var(--dim)]">same source as above</span>} />
              );
            })}
          </div>
        </details>
      </section>

      <section className={`${cardCls} panel-pad`} aria-label="Your data">
        <h2 className="font-bold text-[var(--text)]">Your data</h2>
        <p className="mt-1 text-sm text-[var(--dim)]">Backups contain gift-card codes — store the file somewhere private.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" className={btnGhost} onClick={exportJSON}><Download size={16} /> Export JSON (backup)</button>
          <button type="button" className={btnGhost} onClick={exportCSV}><Download size={16} /> Export CSV</button>
          <label className={`${btnGhost} cursor-pointer`}>
            <Upload size={16} /> Import / restore
            <input type="file" accept="application/json" className="sr-only" aria-label="Import backup JSON"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (!f) return;
                try {
                  const { records, settings } = validateBackup(JSON.parse(await f.text()));
                  if (!window.confirm(`Replace your current wallet with this backup (${records.length} items)? This cannot be undone.`)) return;
                  onImport(records, settings);
                  ctx.toast(`Restored ${records.length} items`);
                } catch (err) {
                  ctx.toast(err instanceof Error ? err.message : "That file isn't a My Card Offers backup.");
                }
              }} />
          </label>
          <button type="button" className={btnGhost} onClick={() => setPanel("trash")}><Trash2 size={16} /> Recycle Bin ({ctx.trash.length})</button>
        </div>
        <div className="mt-4 border-t border-[var(--border)] pt-4">
          {!confirmDelete
            ? <button type="button" className="inline-flex min-h-11 items-center rounded-full border border-[#B42318]/60 bg-[#B42318]/10 px-4 py-2.5 font-bold text-[var(--bad)]" onClick={() => setConfirmDelete(true)}>
                {s.sampleData ? "Delete demo data & start fresh" : "Delete all data from this device"}
              </button>
            : (
              <div className="anim-pop flex flex-wrap items-center gap-2">
                <span className="text-sm font-medium text-[var(--text)]">Delete everything permanently?</span>
                <button type="button" className={btnDanger} onClick={onClearAll}>Yes, delete all</button>
                <button type="button" className={btnGhost} onClick={() => setConfirmDelete(false)}>Cancel</button>
              </div>
            )}
        </div>
      </section>

      <section className={`${cardCls} panel-pad`} aria-label="Account">
        <h2 className="flex items-center gap-2 font-bold text-[var(--text)]"><User size={18} className="text-[var(--accent)]" /> Account</h2>
        {ctx.account ? (
          <>
            <p className="mt-1 text-sm text-[var(--dim)]">
              Signed in as <strong className="text-[var(--text)]">{ctx.account.email}</strong>
              {ctx.cloud
                ? <> via Supabase{ctx.cloud.role === "admin" ? " (admin)" : ""} — wallet syncs to your private rows
                    {ctx.cloud.pending ? ` · ${plural(ctx.cloud.pending, "change", "changes")} queued` : ""}.</>
                : <> (local account on this device; wallet isolated per user).</>}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" className={btnGhost} onClick={() => ctx.logout()}><LogOut size={16} /> Log out</button>
              <button type="button" className="font-semibold text-[var(--bad)]"
                onClick={() => { if (window.confirm("Delete this account and all its data from this device?")) void (window as any).__mcoDeleteAccount?.(); }}>
                Delete account
              </button>
            </div>
          </>
        ) : (
          <>
            <p className="mt-1 text-sm text-[var(--dim)]">
              You're using the guest / demo wallet on this device. Log out to go to sign-in and create an account
              {isSupabaseConfigured ? " (Supabase sync or local-only)" : " with its own isolated wallet"},
              or keep using guest — everything works either way. Your wallet stays saved on this device.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" className={btnGhost} onClick={() => ctx.logout()}><LogOut size={16} /> Log out</button>
            </div>
          </>
        )}
      </section>

      <Suspense fallback={<div className="skeleton h-40 rounded-[24px]" aria-label="Loading admin" />}><AdminPanel ctx={ctx} /></Suspense>

      <section className={`${cardCls} panel-pad`} aria-label="Install app">
        <h2 className="font-bold text-[var(--text)]">Offline use</h2>
        <InstallAppRow ctx={ctx} />
        <p className="text-xs text-[var(--dim)]">Installed, the app shell and your wallet work offline; verified offers show their last-verified date so you know how fresh they are.</p>
      </section>

      <section className={`${cardCls} panel-pad`} aria-label="Help and about">
        <div className="divide-y divide-[var(--border)]">
          <Row title="Help & FAQ" onClick={() => setPanel("faq")} right={<ChevronRight size={18} className="text-[var(--dim)]" />} />
          <Row title="Send feedback" sub="Copies a message you can paste anywhere" onClick={() => setPanel("feedback")} right={<ChevronRight size={18} className="text-[var(--dim)]" />} />
          <Row title="About & data honesty" onClick={() => setPanel("about")} right={<ChevronRight size={18} className="text-[var(--dim)]" />} />
          <Row title="Privacy policy" onClick={() => setPanel("privacy")} right={<ChevronRight size={18} className="text-[var(--dim)]" />} />
          <Row title="Terms" onClick={() => setPanel("terms")} right={<ChevronRight size={18} className="text-[var(--dim)]" />} />
        </div>
      </section>

      {panel === "trash" && (
        <Sheet title="Recycle Bin" onClose={() => setPanel(null)}>
          <p className="mb-3 text-sm text-[var(--dim)]">Deleted items are permanently removed after 30 days.</p>
          {ctx.trash.length === 0 && <Empty icon={<Trash2 size={24} />} title="Recycle Bin is empty" sub="Deleted cards, offers and coupons will wait here." />}
          <div className="divide-y divide-[var(--border)]">
            {ctx.trash.map((r) => {
              const days = r.deletedAt ? Math.max(0, 30 - Math.floor((Date.now() - new Date(r.deletedAt).getTime()) / 86400000)) : 30;
              return (
                <Row key={r.id} title={r.data.merchant ?? r.data.brand ?? `${r.data.bank ?? ""} ${r.data.name ?? r.kind}`}
                  sub={`${r.kind} · ${days} days left to restore`}
                  right={(
                    <span className="flex gap-2">
                      <button type="button" className={btnGhost} onClick={() => { ctx.restore(r.id); ctx.toast("Restored"); }}>Restore</button>
                      <button type="button" aria-label="Delete forever" className={btnGhost} onClick={() => ctx.purge(r.id)}><Trash2 size={16} /></button>
                    </span>
                  )} />
              );
            })}
          </div>
        </Sheet>
      )}
      {panel === "faq" && (
        <Sheet title="Help & FAQ" onClose={() => setPanel(null)}>
          {[
            ["Do you store my full card number?", "Never. Only the last 4 digits, so you can recognise the card. No CVV, no card PIN."],
            ["Are the offers real?", `Yes — each catalogue offer was verified on an official bank/network/merchant page on ${fmtDate(latestCatalogueVerifiedOn(ctx.allCatalogue))}, with the source link on the offer. Banks can change offers, so re-check the official page before paying.`],
            ["Is my bank connected?", "No. There is no bank login or auto-fetch. Add your cards (last-4 only) and matching verified offers are picked out by bank/network."],
            ["How does 'Best card' work?", "It ranks your saved offers, verified offers matching your cards, and each card's everyday rewards %, applying min-spend and caps. EMI-only and 'up to' offers are labelled."],
            ["Where is my data?", "In this browser's local storage, and — if you sign in with Supabase — synced to your private rows there (row-level security). Export a JSON backup from Profile → Your data to move devices."],
            ["What happens when something expires?", "Expired catalogue offers are hidden automatically. Your saved items move to Used/Expired history, and reminders warn you beforehand."],
          ].map(([q, a]) => (
            <details key={q} className="border-b border-[var(--border)] py-3">
              <summary className="cursor-pointer font-semibold text-[var(--text)]">{q}</summary>
              <p className="mt-1 text-sm text-[var(--dim)]">{a}</p>
            </details>
          ))}
        </Sheet>
      )}
      {panel === "feedback" && (
        <Sheet title="Send feedback" onClose={() => setPanel(null)}>
          <form className="space-y-4" onSubmit={(e) => {
            e.preventDefault();
            if (!feedback.trim()) return;
            void copyText(`My Card Offers feedback: ${feedback.trim()}`, ctx.toast, "Feedback copied");
            setFeedback(""); setPanel(null);
          }}>
            <Field label="Your feedback">
              <textarea aria-label="Your feedback" className={inputCls} rows={5} value={feedback} onChange={(e) => setFeedback(e.target.value)} placeholder="What would make this better?" />
            </Field>
            <p className="text-xs text-[var(--dim)]">There is no server to send this to — it copies to your clipboard so you can paste it wherever you like.</p>
            <button type="submit" className={`${btnPrimary} w-full`}>Copy feedback</button>
          </form>
        </Sheet>
      )}
      {(panel === "about" || panel === "privacy" || panel === "terms") && (
        <Sheet title={panel === "about" ? "About" : panel === "privacy" ? "Privacy policy" : "Terms"} onClose={() => setPanel(null)}>
          <div className="space-y-3 text-sm leading-relaxed text-[var(--dim)]">
            {panel === "about" && <>
              <p>My Card Offers keeps your debit and credit card offers, gift cards and coupons in one place, reminds you before they expire, and tracks how much you save. Version 2.1.</p>
              <p>Real offers are a curated catalogue verified on official pages on {fmtDate(latestCatalogueVerifiedOn(ctx.allCatalogue))} — not a live bank feed. Wallet data stays on this device unless you sign in with Supabase, in which case it syncs to your private account rows.</p>
            </>}
            {panel === "privacy" && <>
              <p>Your wallet data belongs to you. In guest/local mode it stays in this browser; with Supabase sign-in it syncs to your private rows protected by row-level security. Card numbers are never collected — only last 4 digits, never CVV or card PIN. Gift card codes stay hidden until you reveal them, and are never shared by the Share button.</p>
              <p>Export or delete everything at any time from Profile → Your data. Backups contain gift-card codes, so keep them private.</p>
            </>}
            {panel === "terms" && <>
              <p>Offers are for information only; the bank's or merchant's terms at checkout are final. Always verify an offer on the official page before paying, especially EMI offers where fees/interest may apply.</p>
              <p>You are responsible for the accuracy of offers and codes you add manually.</p>
            </>}
          </div>
        </Sheet>
      )}
      {showDesignPreview && (
        <Sheet title={ctx.t("cardDesignPreview")} wide onClose={() => {
          setShowDesignPreview(false);
          if (window.location.hash === "#card-design-preview") {
            history.replaceState(null, "", window.location.pathname + window.location.search + "#profile");
          }
        }}>
          <CardDesignPreview ctx={ctx} />
        </Sheet>
      )}
    </div>
  );
}

/* ------------------------------------------------------------- onboarding */
