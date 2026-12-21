// Supabase wiring (env-driven, optional).
//
// The app is local-first: with no VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY
// everything runs on-device exactly as before. When both are set, email +
// Google sign-in use Supabase Auth and the signed-in user's wallet syncs to
// the tables in supabase/schema.sql (Row Level Security = per-user
// isolation). The anon key is a public client key; the service-role key and
// database password must NEVER be used in this frontend.

import type { Session, SupabaseClient, User } from "@supabase/supabase-js";
import type { CatalogueOffer } from "../data/catalogue";
import type { CatalogCard } from "../data/cardCatalog";
import {
  LOCAL_ONLY_KINDS, adminOfferToRow, catalogCardToRow, catalogRowToCard,
  deterministicUuid, offerRowToCatalogue, recordToRow, rowToRecord, stripLocalSecrets,
  type AppRecord, type D,
} from "./supabaseMapping";

const env: Record<string, string | undefined> =
  (typeof import.meta !== "undefined" && (import.meta as any).env) || {};
const SUPABASE_URL = (env.VITE_SUPABASE_URL ?? "").trim();
const SUPABASE_ANON_KEY = (env.VITE_SUPABASE_ANON_KEY ?? "").trim();

export const isSupabaseConfigured =
  /^https:\/\/.+\.supabase\.co\/?$/.test(SUPABASE_URL) && SUPABASE_ANON_KEY.length > 20
  && !SUPABASE_ANON_KEY.includes("your-anon");

// The supabase-js client library is a lazy chunk: it is dynamically
// imported on first use (App calls cloudSession/onCloudAuthChange on
// mount when configured, so auth/OAuth-redirect handling still starts
// immediately — just off the initial-paint path). When Supabase is not
// configured the chunk is never downloaded at all.
let clientPromise: Promise<SupabaseClient> | null = null;
function supabase(): Promise<SupabaseClient | null> {
  if (!isSupabaseConfigured) return Promise.resolve(null);
  clientPromise ??= import("@supabase/supabase-js").then(({ createClient }) =>
    createClient(SUPABASE_URL.replace(/\/$/, ""), SUPABASE_ANON_KEY, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
    }));
  return clientPromise;
}

export interface CloudProfile {
  id: string; email: string; displayName: string; role: "user" | "admin";
  language: string; currency: string; theme: string; settings: D;
}

function friendly(error: { message?: string } | null, fallback: string): Error {
  const msg = error?.message ?? fallback;
  if (/provider is not enabled|Unsupported provider/i.test(msg)) {
    return new Error("That sign-in provider isn't enabled yet in the Supabase dashboard (Authentication → Providers).");
  }
  if (/Invalid login credentials/i.test(msg)) return new Error("Email or password is incorrect.");
  if (/Email not confirmed/i.test(msg)) return new Error("Confirm your email first — check your inbox for the Supabase confirmation link.");
  if (/already registered|already exists/i.test(msg)) return new Error("An account with this email already exists. Log in instead.");
  if (/row-level security|permission denied|violates/i.test(msg)) {
    return new Error("Supabase blocked that write (row-level security). Admin catalogue writes need the admin role; wallet rows must belong to your account.");
  }
  return new Error(msg);
}

/* ------------------------------------------------------------------- auth */
export async function cloudSession(): Promise<Session | null> {
  const sb = await supabase(); if (!sb) return null;
  const { data } = await sb.auth.getSession();
  return data.session;
}

export function onCloudAuthChange(cb: (user: User | null) => void): () => void {
  if (!isSupabaseConfigured) return () => undefined;
  let unsubscribe: (() => void) | null = null;
  let cancelled = false;
  void supabase().then((sb) => {
    if (!sb) return;
    const { data } = sb.auth.onAuthStateChange((_event, session) => cb(session?.user ?? null));
    if (cancelled) data.subscription.unsubscribe();
    else unsubscribe = () => data.subscription.unsubscribe();
  });
  return () => { cancelled = true; unsubscribe?.(); };
}

export async function cloudSignUp(email: string, password: string, name: string):
  Promise<{ user: User | null; needsEmailConfirm: boolean }> {
  const sb = await supabase(); if (!sb) throw new Error("Supabase is not configured (.env).");
  if (password.length < 8) throw new Error("Password must be at least 8 characters.");
  const { data, error } = await sb.auth.signUp({
    email: email.trim().toLowerCase(), password,
    options: { data: { full_name: name.trim() }, emailRedirectTo: window.location.origin },
  });
  if (error) throw friendly(error, "Could not create the account.");
  return { user: data.user, needsEmailConfirm: !data.session };
}

export async function cloudSignIn(email: string, password: string): Promise<User> {
  const sb = await supabase(); if (!sb) throw new Error("Supabase is not configured (.env).");
  const { data, error } = await sb.auth.signInWithPassword({
    email: email.trim().toLowerCase(), password,
  });
  if (error || !data.user) throw friendly(error, "Could not sign in.");
  return data.user;
}

export async function cloudSignInGoogle(): Promise<void> {
  const sb = await supabase(); if (!sb) throw new Error("Supabase is not configured (.env).");
  const { error } = await sb.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: window.location.origin },
  });
  if (error) throw friendly(error, "Google sign-in failed to start.");
}

export async function cloudSignOut(): Promise<void> {
  const sb = await supabase(); if (!sb) return;
  await sb.auth.signOut();
}

export async function fetchCloudProfile(userId: string): Promise<CloudProfile | null> {
  const sb = await supabase(); if (!sb) return null;
  const { data, error } = await sb.from("profiles").select("*").eq("id", userId).maybeSingle();
  if (error) throw friendly(error, "Could not load your profile.");
  if (!data) return null;
  return {
    id: data.id, email: data.email ?? "", displayName: data.display_name ?? "",
    role: data.role === "admin" ? "admin" : "user",
    language: data.language ?? "en", currency: data.currency ?? "INR",
    theme: data.theme ?? "system", settings: (data.settings ?? {}) as D,
  };
}

/* -------------------------------------------------------------- catalogue */
export interface RemoteCatalogue { offers: CatalogueOffer[]; cards: CatalogCard[] }

export async function fetchRemoteCatalogue(): Promise<RemoteCatalogue> {
  const sb = await supabase();
  if (!sb) return { offers: [], cards: [] };
  const [offersRes, cardsRes] = await Promise.all([
    sb.from("offers").select("*").neq("status", "archived"),
    sb.from("card_catalog").select("*"),
  ]);
  if (offersRes.error) throw friendly(offersRes.error, "Could not load offers from Supabase.");
  if (cardsRes.error) throw friendly(cardsRes.error, "Could not load the card catalog from Supabase.");
  return {
    offers: (offersRes.data ?? []).map(offerRowToCatalogue),
    cards: (cardsRes.data ?? []).map(catalogRowToCard),
  };
}

/* ------------------------------------------------------------ wallet sync */
const WALLET_TABLES = ["user_cards", "gift_cards", "coupons", "saved_offers", "savings", "reports", "suggestions", "notifications"];

export interface CloudWallet { records: AppRecord[]; settings: D; profile: CloudProfile | null }

export async function pullCloudWallet(user: User): Promise<CloudWallet> {
  const sb = await supabase(); if (!sb) throw new Error("Supabase is not configured (.env).");
  const profile = await fetchCloudProfile(user.id);
  const results = await Promise.all(
    WALLET_TABLES.map((t) => sb.from(t).select("*").eq("user_id", user.id)),
  );
  const records: AppRecord[] = [];
  results.forEach((res, i) => {
    if (res.error) throw friendly(res.error, `Could not load ${WALLET_TABLES[i]} from Supabase.`);
    for (const row of res.data ?? []) {
      const rec = rowToRecord(WALLET_TABLES[i]!, row as D);
      if (rec) records.push(rec);
    }
  });
  // Decrypt gift/coupon codes via gift-vault. If the function is not
  // deployed/reachable, codes stay blank here and the local copy (merge in
  // App) remains authoritative — never a plaintext fallback.
  for (const rec of records) {
    if (rec.kind === "wallet" && rec.data.codeCiphertext && rec.data.codeIv) {
      const plain = await giftVaultDecrypt(rec.data.codeCiphertext, rec.data.codeIv);
      if (plain) { rec.data.code = plain; rec.data.codeLocalOnly = false; }
    }
  }
  const settings: D = { ...(profile?.settings ?? {}) };
  const localOnly: AppRecord[] = Array.isArray(settings._localRecords) ? settings._localRecords : [];
  delete settings._localRecords;
  return { records: [...records, ...localOnly], settings, profile };
}

type OutboxOp =
  | { type: "upsert"; record: { id: string; kind: string; data: D; deletedAt: string | null } }
  | { type: "purge"; kind: string; id: string }
  | { type: "settings"; settings: D };

const outboxKey = (userId: string) => `my-card-offers:outbox:${userId}`;
function readOutbox(userId: string): OutboxOp[] {
  try { const p = JSON.parse(localStorage.getItem(outboxKey(userId)) ?? "[]"); return Array.isArray(p) ? p : []; }
  catch { return []; }
}
function writeOutbox(userId: string, ops: OutboxOp[]) {
  localStorage.setItem(outboxKey(userId), JSON.stringify(ops.slice(-200)));
}
export const pendingSyncCount = (userId: string) => readOutbox(userId).length;

async function applyOp(user: User, role: "user" | "admin", op: OutboxOp): Promise<void> {
  const sb = await supabase(); if (!sb) throw new Error("Supabase is not configured (.env).");
  if (op.type === "settings") {
    const s = stripLocalSecrets(op.settings);
    const { error } = await sb.from("profiles").update({
      display_name: s.user?.name ?? undefined,
      language: s.language === "hi" ? "hi" : "en",
      currency: s.currency ?? "INR", theme: s.theme ?? "system",
      settings: s, updated_at: new Date().toISOString(),
    }).eq("id", user.id);
    if (error) throw friendly(error, "Could not save settings to Supabase.");
    return;
  }
  if (op.type === "purge") {
    if (op.kind === "wallet") {
      // Gift card vs coupon is not known from the id alone; delete from both
      // (only one can match, RLS scopes both to this user).
      for (const t of ["gift_cards", "coupons"]) {
        const { error } = await sb.from(t).delete().eq("id", deterministicUuid(op.id)).eq("user_id", user.id);
        if (error) throw friendly(error, "Could not delete from Supabase.");
      }
      return;
    }
    const table = tableForKind(op.kind, op.id);
    if (!table) return;
    const query = sb.from(table).delete();
    const { error } = table === "offers" || table === "card_catalog"
      ? await query.eq("id", op.id)
      : await query.eq("id", deterministicUuid(op.id)).eq("user_id", user.id);
    if (error) throw friendly(error, "Could not delete from Supabase.");
    return;
  }
  const rec = op.record;
  if (rec.kind === "adminOffer") {
    if (role !== "admin") throw new Error("Only an admin account can publish catalogue offers to Supabase.");
    const { error } = await sb.from("offers").upsert(adminOfferToRow(rec));
    if (error) throw friendly(error, "Could not publish the catalogue offer.");
    return;
  }
  if (rec.kind === "catalogCard") {
    if (role !== "admin") throw new Error("Only an admin account can edit the shared card catalog.");
    const { error } = await sb.from("card_catalog").upsert(catalogCardToRow(rec));
    if (error) throw friendly(error, "Could not save the catalog card.");
    return;
  }
  if (LOCAL_ONLY_KINDS.has(rec.kind)) return; // carried in settings._localRecords
  // Gift/coupon code: encrypt server-side before sync. If gift-vault is
  // unavailable the code simply does not sync (local-only) — the rest of
  // the record still does. Plaintext is never sent as a fallback.
  let effectiveRec = rec;
  if (rec.kind === "wallet" && rec.data.code && !rec.data.codeCiphertext) {
    const enc = await giftVaultEncrypt(String(rec.data.code));
    if (enc) effectiveRec = { ...rec, data: { ...rec.data, codeCiphertext: enc.ciphertext, codeIv: enc.iv } };
  }
  const mapped = recordToRow(effectiveRec, user.id);
  if (!mapped) return;
  // Reports/suggestions: RLS lets owners insert and admins update; an owner
  // re-upserting their own pending row is an UPDATE the policy may reject,
  // so insert-or-ignore for non-admins, update for admins.
  if ((mapped.table === "reports" || mapped.table === "suggestions") && role !== "admin") {
    const { error } = await sb.from(mapped.table).upsert(mapped.row, { ignoreDuplicates: true });
    if (error) throw friendly(error, "Could not send that to the admin review queue.");
    return;
  }
  if (mapped.table === "user_cards" && mapped.row.catalog_id) {
    // catalog_id FK: only keep it if that catalog row exists remotely.
    const { data } = await sb.from("card_catalog").select("id").eq("id", mapped.row.catalog_id).maybeSingle();
    if (!data) mapped.row.catalog_id = null;
  }
  if (mapped.table === "saved_offers" && mapped.row.offer_id) {
    const { data } = await sb.from("offers").select("id").eq("id", mapped.row.offer_id).maybeSingle();
    if (!data) mapped.row.offer_id = null; // snapshot fields still carry the offer
  }
  if (mapped.table === "savings" && mapped.row.card_id) {
    const { data } = await sb.from("user_cards").select("id").eq("id", mapped.row.card_id).eq("user_id", user.id).maybeSingle();
    if (!data) mapped.row.card_id = null;
  }
  const { error } = await sb.from(mapped.table).upsert(mapped.row);
  if (error) throw friendly(error, `Could not sync ${rec.kind} to Supabase.`);
}

function tableForKind(kind: string, _id: string): string | null {
  switch (kind) {
    case "card": return "user_cards";
    case "offer": return "saved_offers";
    case "saving": return "savings";
    case "report": return "reports";
    case "suggestion": return "suggestions";
    case "notification": return "notifications";
    case "adminOffer": return "offers";
    case "catalogCard": return "card_catalog";
    case "wallet": return null; // gift vs coupon unknown at purge time; handled by caller data
    default: return null;
  }
}

/** Queue + try to flush one op. Throws only when queued for later retry. */
export async function pushCloudOp(user: User, role: "user" | "admin", op: OutboxOp): Promise<void> {
  try {
    await applyOp(user, role, op);
  } catch (err) {
    writeOutbox(user.id, [...readOutbox(user.id), op]);
    throw err;
  }
}

export async function flushOutbox(user: User, role: "user" | "admin"): Promise<{ sent: number; remaining: number }> {
  const ops = readOutbox(user.id);
  const remaining: OutboxOp[] = [];
  let sent = 0;
  for (const op of ops) {
    try { await applyOp(user, role, op); sent++; }
    catch { remaining.push(op); }
  }
  writeOutbox(user.id, remaining);
  return { sent, remaining: remaining.length };
}

/** Upload a whole local wallet (migration / import) record by record. */
export async function pushCloudWallet(
  user: User, role: "user" | "admin",
  records: { id: string; kind: string; data: D; deletedAt: string | null }[],
  settings: D,
): Promise<{ pushed: number; failed: string[] }> {
  const failed: string[] = [];
  let pushed = 0;
  // Cards first so saved_offers/savings references resolve.
  const order = ["card", "wallet", "offer", "saving", "report", "suggestion", "notification", "adminOffer", "catalogCard"];
  const sorted = [...records].sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind));
  for (const record of sorted) {
    if (LOCAL_ONLY_KINDS.has(record.kind)) continue;
    try { await applyOp(user, role, { type: "upsert", record }); pushed++; }
    catch (err) { failed.push(`${record.kind} ${record.id}: ${err instanceof Error ? err.message : "failed"}`); }
  }
  const localOnly = records.filter((r) => LOCAL_ONLY_KINDS.has(r.kind));
  try {
    await applyOp(user, role, { type: "settings", settings: { ...settings, _localRecords: localOnly } });
  } catch (err) {
    failed.push(`settings: ${err instanceof Error ? err.message : "failed"}`);
  }
  return { pushed, failed };
}

/** Delete every cloud wallet row for this user (auth user itself needs the
 *  service-role/admin API, so the account row remains until dashboard deletion). */
export async function clearCloudWallet(user: User): Promise<void> {
  const sb = await supabase(); if (!sb) return;
  for (const table of WALLET_TABLES) {
    const { error } = await sb.from(table).delete().eq("user_id", user.id);
    if (error) throw friendly(error, `Could not clear ${table}.`);
  }
  writeOutbox(user.id, []);
}

/* ---------------------------------------------------------- gift vault */
/** Encrypt a gift/coupon code via the gift-vault Edge Function.
 *  Returns null when not deployed/reachable — caller keeps code local-only. */
export async function giftVaultEncrypt(code: string): Promise<{ ciphertext: string; iv: string } | null> {
  const sb = await supabase(); if (!sb || !code) return null;
  try {
    const { data, error } = await sb.functions.invoke("gift-vault", { body: { action: "encrypt", code } });
    if (error || !data?.ciphertext || !data?.iv) return null;
    return { ciphertext: data.ciphertext, iv: data.iv };
  } catch { return null; }
}
export async function giftVaultDecrypt(ciphertext: string, iv: string): Promise<string | null> {
  const sb = await supabase(); if (!sb || !ciphertext || !iv) return null;
  try {
    const { data, error } = await sb.functions.invoke("gift-vault", { body: { action: "decrypt", ciphertext, iv } });
    if (error || typeof data?.code !== "string") return null;
    return data.code;
  } catch { return null; }
}

/* ---------------------------------------------------------- offer importer */
/** Call the offer-import Edge Function (URL fetch / AI vision extraction).
 *  Returns null when not deployed/reachable — caller falls back honestly to
 *  paste-text / manual completion. No AI key ever reaches the frontend. */
export async function offerImportInvoke(body: Record<string, unknown>): Promise<Record<string, any> | null> {
  const sb = await supabase(); if (!sb) return null;
  try {
    const { data, error } = await sb.functions.invoke("offer-import", { body });
    if (error || !data || typeof data !== "object") return null;
    return data as Record<string, any>;
  } catch { return null; }
}

export async function cloudResetPassword(email: string): Promise<void> {
  const sb = await supabase(); if (!sb) throw new Error("Supabase is not configured (.env).");
  const { error } = await sb.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
    redirectTo: window.location.origin,
  });
  if (error) throw friendly(error, "Could not send the reset email.");
}
