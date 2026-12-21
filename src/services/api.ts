// ============================================================================
// LOCAL STORAGE SERVICE LAYER (local-first cache + offline mode)
// ----------------------------------------------------------------------------
// Every screen talks to the functions below, which persist the wallet in
// this browser's localStorage. With Supabase configured (see
// src/services/supabase.ts) the signed-in user's wallet also syncs to their
// private Supabase rows; this layer remains the offline cache. There is NO
// bank connection. Real offers come from the curated, source-linked
// catalogue in `src/data/catalogue.ts` or, when configured, the same
// catalogue published to Supabase by an admin — never fetched from banks.
// ============================================================================

import { buildSeed } from "../data/sampleData";
import { hashPin, verifyPin } from "../lib/logic";

export interface WalletRecord {
  id: string;
  kind: string; // card | offer | wallet | saving | profile | wishlist
  data: Record<string, any>;
  deletedAt: string | null;
  updatedAt: string;
}

// Per-user isolation: each local account (and the guest wallet) has its own
// records/settings keys. Passwords are stored only as salted SHA-256 hashes
// in the users registry — never plaintext. This is a local-only account
// system; production multi-device accounts use Supabase Auth (see
// supabase/schema.sql and README "Supabase backend (optional, later)").
const USERS_KEY = "my-card-offers:users";
const SESSION_KEY = "my-card-offers:session";
const LEGACY_DB_KEY = "my-card-offers:records";
const LEGACY_SETTINGS_KEY = "my-card-offers:settings";

export interface LocalUser { id: string; email: string; name: string; passHash: string; createdAt: string }
interface Session { userId: string; loggedIn: boolean }

function readUsers(): LocalUser[] {
  try { const p = JSON.parse(localStorage.getItem(USERS_KEY) ?? "[]"); return Array.isArray(p) ? p : []; } catch { return []; }
}
function writeUsers(u: LocalUser[]) { localStorage.setItem(USERS_KEY, JSON.stringify(u)); }
export function readSession(): Session {
  try {
    const p = JSON.parse(localStorage.getItem(SESSION_KEY) ?? "null");
    if (p && typeof p.userId === "string") return { userId: p.userId, loggedIn: p.loggedIn !== false };
  } catch { /* fall through */ }
  return { userId: "guest", loggedIn: true };
}
function writeSession(s: Session) { localStorage.setItem(SESSION_KEY, JSON.stringify(s)); }
function dbKey() { return `my-card-offers:u:${readSession().userId}:records`; }
function settingsKey() { return `my-card-offers:u:${readSession().userId}:settings`; }

/** One-time migration of the v1/v2 single-wallet keys into the guest wallet. */
function migrateLegacy() {
  const legacyRecords = localStorage.getItem(LEGACY_DB_KEY);
  if (legacyRecords != null && localStorage.getItem("my-card-offers:u:guest:records") == null) {
    localStorage.setItem("my-card-offers:u:guest:records", legacyRecords);
  }
  const legacySettings = localStorage.getItem(LEGACY_SETTINGS_KEY);
  if (legacySettings != null && localStorage.getItem("my-card-offers:u:guest:settings") == null) {
    localStorage.setItem("my-card-offers:u:guest:settings", legacySettings);
  }
  localStorage.removeItem(LEGACY_DB_KEY);
  localStorage.removeItem(LEGACY_SETTINGS_KEY);
}
const TRASH_RETENTION_DAYS = 30;
const KNOWN_KINDS = new Set(["card", "offer", "wallet", "saving", "profile", "wishlist", "notification", "bank", "feedback", "adminOffer", "report", "suggestion", "catalogCard"]);

function readRecords(): WalletRecord[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(dbKey()) ?? "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch { return []; }
}
function writeRecords(records: WalletRecord[]) {
  localStorage.setItem(dbKey(), JSON.stringify(records));
}
function readSettings(): Record<string, any> | null {
  try { return JSON.parse(localStorage.getItem(settingsKey()) ?? "null"); } catch { return null; }
}

/** Permanently drop Recycle Bin items older than the retention window. */
function purgeExpiredTrash(records: WalletRecord[]): WalletRecord[] {
  const cutoff = Date.now() - TRASH_RETENTION_DAYS * 86400000;
  return records.filter((r) => !r.deletedAt || new Date(r.deletedAt).getTime() >= cutoff);
}

/**
 * Strip non-https URL fields anywhere in imported data (QA 2026-12-19):
 * a crafted backup could otherwise plant a `javascript:` sourceUrl that
 * later renders as a clickable href. Official source/logo links are
 * https-only everywhere else in the app, so imports follow the same rule.
 */
const URL_KEYS = new Set(["sourceUrl", "logoUrl", "imageUrl", "url", "href", "link", "website", "source_url"]);
function sanitizeImportedUrls(value: unknown, depth = 0): void {
  if (!value || typeof value !== "object" || depth > 12) return;
  if (Array.isArray(value)) { value.forEach((v) => sanitizeImportedUrls(v, depth + 1)); return; }
  const obj = value as Record<string, any>;
  for (const key of Object.keys(obj)) {
    // Prototype-pollution keys at ANY depth, not just the record top level.
    if (key === "__proto__" || key === "constructor" || key === "prototype") {
      delete obj[key];
    } else if (URL_KEYS.has(key)
      && typeof obj[key] === "string" && obj[key] && !/^https:\/\//i.test(obj[key])) {
      delete obj[key];
    } else {
      sanitizeImportedUrls(obj[key], depth + 1);
    }
  }
}

/** Validate an imported backup before it can replace the wallet. */
export function validateBackup(parsed: unknown): { records: { id: string; kind: string; data: Record<string, any> }[]; settings: Record<string, any> | null } {
  if (!parsed || typeof parsed !== "object") throw new Error("Backup is not a JSON object.");
  const p = parsed as Record<string, any>;
  if (!Array.isArray(p.records)) throw new Error("Backup has no records list.");
  if (p.records.length > 5000) throw new Error("Backup has too many records; refusing to import.");
  if (JSON.stringify(p).length > 10_000_000) throw new Error("Backup is too large; refusing to import.");
  const seen = new Set<string>();
  const seenVouchers = new Set<string>();
  const records = p.records.map((r: any, i: number) => {
    if (!r || typeof r.id !== "string" || !r.id || r.id.length > 128 || typeof r.kind !== "string" || !KNOWN_KINDS.has(r.kind)
      || !r.data || typeof r.data !== "object" || Array.isArray(r.data)) {
      throw new Error(`Record ${i + 1} in the backup is malformed.`);
    }
    if (seen.has(r.id)) throw new Error(`Backup contains a duplicate record id (${r.id}).`);
    seen.add(r.id);
    // Safety: a card record must never carry a full card number / CVV.
    if (r.kind === "card") {
      const digits = String(r.data.last4 ?? "").replace(/\D/g, "");
      if (digits.length > 4) throw new Error("Backup card record contains more than last-4 digits; refusing to import.");
      for (const k of ["cvv", "cardNumber", "number", "pan", "fullNumber", "card_number", "pin"]) delete r.data[k];
    }
    // Duplicate voucher/gift-card codes in one backup = double-counted money.
    if (r.kind === "wallet" && r.data.code) {
      const key = `${String(r.data.brand ?? "").trim().toLowerCase()}|${String(r.data.code).trim().toUpperCase()}`;
      if (seenVouchers.has(key)) throw new Error("Backup contains a duplicate gift-card/coupon code; refusing to import.");
      seenVouchers.add(key);
    }
    // No prototype-pollution keys from imported JSON.
    for (const k of ["__proto__", "constructor", "prototype"]) delete r.data[k];
    sanitizeImportedUrls(r.data);
    return { id: r.id, kind: r.kind, data: r.data };
  });
  const settings = p.settings && typeof p.settings === "object" && !Array.isArray(p.settings)
    ? p.settings as Record<string, any> : null;
  if (settings) {
    // Imported settings must not silently install an admin password or
    // app-lock the user did not set on this device.
    delete settings.adminHash;
    if (settings.appLock) settings.appLock = { ...settings.appLock, pinHash: "" };
    for (const k of ["__proto__", "constructor", "prototype"]) delete settings[k];
    sanitizeImportedUrls(settings);
  }
  return { records, settings };
}

export const api = {
  /** All records + settings from this device. */
  async getState(): Promise<{ records: WalletRecord[]; settings: Record<string, any> | null }> {
    migrateLegacy();
    const records = purgeExpiredTrash(readRecords());
    writeRecords(records);
    return { records, settings: readSettings() };
  },

  /** Create or update one record. */
  async upsertRecord(args: { id: string; kind: string; data: Record<string, any> }) {
    const records = readRecords();
    const now = new Date().toISOString();
    const existing = records.find((r) => r.id === args.id);
    if (existing) {
      existing.kind = args.kind;
      existing.data = args.data;
      existing.deletedAt = null;
      existing.updatedAt = now;
    } else {
      records.push({ id: args.id, kind: args.kind, data: args.data, deletedAt: null, updatedAt: now });
    }
    writeRecords(records);
    return { ok: true };
  },

  /** Soft-delete into the Recycle Bin (auto-purged after 30 days). */
  async deleteRecord(args: { id: string }) {
    const records = readRecords();
    const rec = records.find((r) => r.id === args.id);
    if (rec) rec.deletedAt = new Date().toISOString();
    writeRecords(records);
    return { ok: true };
  },

  async restoreRecord(args: { id: string }) {
    const records = readRecords();
    const rec = records.find((r) => r.id === args.id);
    if (rec) rec.deletedAt = null;
    writeRecords(records);
    return { ok: true };
  },

  async purgeRecord(args: { id: string }) {
    writeRecords(readRecords().filter((r) => r.id !== args.id));
    return { ok: true };
  },

  async saveSettings(args: { settings: Record<string, any> }) {
    localStorage.setItem(settingsKey(), JSON.stringify(args.settings));
    return { ok: true };
  },

  /** Replace everything with a validated imported backup. */
  async importState(args: {
    records: { id: string; kind: string; data: Record<string, any> }[];
    settings: Record<string, any> | null;
  }) {
    const { records, settings } = validateBackup(args);
    const now = new Date().toISOString();
    writeRecords(records.map((r) => ({ ...r, deletedAt: null, updatedAt: now })));
    if (settings) localStorage.setItem(settingsKey(), JSON.stringify(settings));
    return { ok: true, count: records.length };
  },

  /** Delete ALL wallet data from this device — every local namespace
   *  (guest + local accounts + cloud cache), remembered email, card
   *  photos, personal/community offer stores, votes, outbox and finder
   *  session inputs. The old version cleared only the current namespace,
   *  so "Delete all data from this device" silently left other accounts'
   *  wallets behind (privacy bug, live QA 2026-12-21). */
  async clearAll() {
    const keys: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && (k.startsWith("my-card-offers:") || k.startsWith("mco-"))) keys.push(k);
    }
    keys.forEach((k) => localStorage.removeItem(k));
    try { sessionStorage.removeItem("mco-finder-inputs"); } catch { /* ignore */ }
    writeSession({ userId: "guest", loggedIn: false });
    return { ok: true };
  },

  /* ---------------- local accounts (per-user isolation) ---------------- */
  session() { migrateLegacy(); return readSession(); },
  currentUser(): { id: string; email: string; name: string } | null {
    const { userId } = readSession();
    if (userId === "guest") return null;
    const u = readUsers().find((x) => x.id === userId);
    return u ? { id: u.id, email: u.email, name: u.name } : null;
  },
  async register(args: { email: string; password: string; name: string }) {
    migrateLegacy();
    const email = args.email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Enter a valid email address.");
    if (args.password.length < 8) throw new Error("Password must be at least 8 characters.");
    const users = readUsers();
    if (users.some((u) => u.email === email)) throw new Error("An account with this email already exists on this device. Log in instead.");
    const user: LocalUser = {
      id: `user-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
      email, name: args.name.trim(), passHash: await hashPin(args.password),
      createdAt: new Date().toISOString(),
    };
    users.push(user); writeUsers(users);
    // Claim the guest wallet into the new account (move, not copy) so
    // registering never strands guest cards/offers in an empty account
    // (guest-wipe bug, live QA 2026-12-21). A demo-only guest wallet is
    // NOT claimed into a real account — it stays in guest, untouched.
    const guest = api.localSnapshot("guest");
    const guestReal = guest.records.filter((r) => !r.deletedAt && r.data?.demo !== true);
    let claimed = 0;
    if (guestReal.some((r) => r.kind !== "profile")) {
      const keepIds = new Set(guestReal.map((r) => r.id));
      const moved = guest.records.filter((r) => keepIds.has(r.id) || r.deletedAt);
      localStorage.setItem(`my-card-offers:u:${user.id}:records`, JSON.stringify(moved));
      localStorage.setItem(`my-card-offers:u:${user.id}:settings`, JSON.stringify({
        ...(guest.settings ?? {}), onboarded: true, sampleData: false,
        user: { ...(guest.settings?.user ?? {}), name: user.name || guest.settings?.user?.name || "", email },
      }));
      localStorage.removeItem("my-card-offers:u:guest:records");
      localStorage.removeItem("my-card-offers:u:guest:settings");
      claimed = guestReal.filter((r) => r.kind !== "profile").length;
    }
    writeSession({ userId: user.id, loggedIn: true });
    return { ok: true, claimed, user: { id: user.id, email: user.email, name: user.name } };
  },
  async login(args: { email: string; password: string }) {
    migrateLegacy();
    const email = args.email.trim().toLowerCase();
    const user = readUsers().find((u) => u.email === email);
    if (!user || !(await verifyPin(args.password, user.passHash))) {
      throw new Error("Email or password is incorrect for accounts on this device.");
    }
    writeSession({ userId: user.id, loggedIn: true });
    return { ok: true, user: { id: user.id, email: user.email, name: user.name } };
  },
  async logout() {
    const s = readSession();
    writeSession({ userId: s.userId, loggedIn: false });
    return { ok: true };
  },
  /** Switch the local cache namespace to a Supabase user's wallet. */
  useCloudNamespace(userId: string) {
    migrateLegacy();
    writeSession({ userId: `supa:${userId}`, loggedIn: true });
  },
  /** Records+settings of a local namespace, for migration to Supabase. */
  localSnapshot(userId: string): { records: WalletRecord[]; settings: Record<string, any> | null } {
    try {
      const records = JSON.parse(localStorage.getItem(`my-card-offers:u:${userId}:records`) ?? "[]");
      const settings = JSON.parse(localStorage.getItem(`my-card-offers:u:${userId}:settings`) ?? "null");
      return { records: Array.isArray(records) ? records : [], settings };
    } catch { return { records: [], settings: null }; }
  },
  /** All local namespaces that hold wallet records (guest + local accounts). */
  localNamespacesWithData(): { userId: string; label: string; count: number }[] {
    migrateLegacy();
    const out: { userId: string; label: string; count: number }[] = [];
    const guest = api.localSnapshot("guest");
    const guestLive = guest.records.filter((r) => !r.deletedAt && r.kind !== "profile");
    if (guestLive.length) out.push({ userId: "guest", label: "Guest wallet on this device", count: guestLive.length });
    for (const u of readUsers()) {
      const snap = api.localSnapshot(u.id);
      const live = snap.records.filter((r) => !r.deletedAt && r.kind !== "profile");
      if (live.length) out.push({ userId: u.id, label: `Local account ${u.email}`, count: live.length });
    }
    return out;
  },
  /** Replace the current namespace cache with pulled/merged cloud state. */
  async replaceState(args: { records: WalletRecord[]; settings: Record<string, any> }) {
    writeRecords(args.records);
    localStorage.setItem(settingsKey(), JSON.stringify(args.settings));
    return { ok: true };
  },
  async continueAsGuest() {
    migrateLegacy();
    writeSession({ userId: "guest", loggedIn: true });
    return { ok: true };
  },
  /** Enter the guest wallet WITHOUT wiping it: existing guest records,
   *  profile, settings and demo flag are preserved; only onboarded is
   *  set and a display name filled in when none exists. The old flow
   *  spread the PREVIOUS account's settings over the guest namespace
   *  and overwrote profile-main (guest-wipe + cross-account leak). */
  async prepareGuest(name = "") {
    migrateLegacy();
    writeSession({ userId: "guest", loggedIn: true });
    const records = readRecords();
    const prev = readSettings() ?? {};
    const profiles = records.filter((r) => r.kind === "profile" && !r.deletedAt);
    let activeProfileId = typeof prev.activeProfileId === "string"
      && profiles.some((p) => p.id === prev.activeProfileId)
      ? prev.activeProfileId : profiles[0]?.id;
    if (!activeProfileId) {
      activeProfileId = "profile-main";
      records.push({ id: activeProfileId, kind: "profile",
        data: { name: name.trim() || "Me", color: "#111111" },
        deletedAt: null, updatedAt: new Date().toISOString() });
      writeRecords(records);
    }
    const prevName = String(prev.user?.name ?? "").trim();
    localStorage.setItem(settingsKey(), JSON.stringify({
      ...prev, onboarded: true,
      sampleData: prev.sampleData === true,
      activeProfileId,
      user: { ...(prev.user ?? {}), name: prevName || name.trim() },
    }));
    return { ok: true, preserved: records.filter((r) => !r.deletedAt && r.kind !== "profile").length };
  },
  /** Delete the current account and all of its data from this device. */
  async deleteAccount() {
    const { userId } = readSession();
    localStorage.removeItem(`my-card-offers:u:${userId}:records`);
    localStorage.removeItem(`my-card-offers:u:${userId}:settings`);
    // Privacy cleanup: remembered email, this account's card photos,
    // migration flag, cloud outbox and finder session inputs must not
    // survive account deletion on a shared device.
    localStorage.removeItem("mco-remember-email");
    localStorage.removeItem(`my-card-offers:migration-dismissed:${userId.replace(/^supa:/, "")}`);
    localStorage.removeItem(`my-card-offers:outbox:${userId.replace(/^supa:/, "")}`);
    const photoPrefix = `mco-photo:${userId}:`;
    const photoKeys: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k?.startsWith(photoPrefix)) photoKeys.push(k);
    }
    photoKeys.forEach((k) => localStorage.removeItem(k));
    try { sessionStorage.removeItem("mco-finder-inputs"); } catch { /* ignore */ }
    if (userId !== "guest") writeUsers(readUsers().filter((u) => u.id !== userId));
    writeSession({ userId: "guest", loggedIn: false });
    return { ok: true };
  },

  /**
   * Load the clearly-labelled DEMO wallet (sample cards/gift card only —
   * no fake offers; real offers always come from the verified catalogue).
   * PRESERVES existing data: if the wallet already holds live records,
   * nothing is cleared or overwritten and seeded:false is returned so the
   * UI can warn instead of claiming the demo loaded. Trash is kept, and
   * existing preferences (language/theme/hide-balances/name) survive.
   */
  async seedDemo() {
    const existing = readRecords();
    const liveExisting = existing.filter((r) => !r.deletedAt);
    if (liveExisting.some((r) => r.data?.demo === true)) {
      return { ok: true, seeded: false, reason: "already-demo" as const };
    }
    if (liveExisting.length > 0) {
      return { ok: true, seeded: false, reason: "existing-data" as const };
    }
    const { records, settings } = buildSeed();
    const now = new Date().toISOString();
    const keptTrash = existing.filter((r) => r.deletedAt
      && !records.some((s) => s.id === r.id));
    writeRecords([
      ...keptTrash,
      ...records.map((r) => ({ ...r, deletedAt: null, updatedAt: now })),
    ]);
    const prev = readSettings() ?? {};
    localStorage.setItem(settingsKey(), JSON.stringify({
      ...settings, ...prev,
      // Demo flags win; every preference the user already chose
      // (language/theme/privacy/reminders/follows) is preserved.
      sampleData: true, onboarded: true, activeProfileId: "profile-demo",
      user: { ...(settings.user as object), ...(prev.user ?? {}),
        name: prev.user?.name || "Demo" },
    }));
    return { ok: true, seeded: true, reason: "seeded" as const };
  },
};
