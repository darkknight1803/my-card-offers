// Pure mapping between app records (src/services/api.ts WalletRecord shape)
// and Supabase table rows (supabase/schema.sql). No network, no client —
// unit-checked in scripts/check.mjs.
//
// SECURITY — gift-card/coupon CODES sync only as AES-GCM ciphertext
// (gift-vault Edge Function; see src/lib/giftVault.ts). recordToRow always
// writes code: "" plus code_ciphertext/code_iv when present; without
// ciphertext the code stays local-only. rowToRecord never resurrects a
// legacy plaintext code. PINs are LOCAL-ONLY and never sync:
// recordToRow always writes pin: "" (the column stays for schema
// compatibility), and rowToRecord always returns pin: "" with
// data.pinLocalOnly = true, ignoring whatever a legacy row contains.
// RLS isolates rows per user but does not encrypt values, so a plaintext
// PIN in Postgres would be readable by anyone with database access.
// Existing cloud PINs are nulled by supabase/migration-2026-12-gift-pin.sql.
// The PIN the user typed stays on their device (local storage) only.
//
// ID strategy: Supabase wallet tables use uuid primary keys. App record ids
// created locally look like "card-abc123"; records pulled from Supabase
// already carry uuid ids. deterministicUuid() maps a local id to a stable
// uuid (same input -> same uuid, every device), and passes real uuids
// through unchanged, so upserts are idempotent and cross-references
// (offer.cardIds, saving.cardId) stay consistent after migration.

import type { CatalogueOffer } from "../data/catalogue";
import type { CatalogCard } from "../data/cardCatalog";

export type D = Record<string, any>;
export interface AppRecord { id: string; kind: string; data: D; deletedAt: string | null; updatedAt: string }

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (s: string) => UUID_RE.test(s);

/** cyrb53 hash -> hex; deterministic across devices/runs. */
function hashHex(seed: string, salt: number): string {
  let h1 = 0xdeadbeef ^ salt;
  let h2 = 0x41c6ce57 ^ salt;
  for (let i = 0; i < seed.length; i++) {
    const ch = seed.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0).toString(16).padStart(8, "0") + (h1 >>> 0).toString(16).padStart(8, "0");
}

export function deterministicUuid(id: string): string {
  if (isUuid(id)) return id.toLowerCase();
  const hex = hashHex(id, 1) + hashHex(id, 2); // 32 hex chars
  const variant = ((parseInt(hex[16]!, 16) & 0x3) | 0x8).toString(16);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-5${hex.slice(13, 16)}-${variant}${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

const num = (v: any, fallback = 0) => (Number.isFinite(Number(v)) ? Number(v) : fallback);
const str = (v: any, fallback = "") => (v == null ? fallback : String(v));
const dateOrNull = (v: any) => (/^\d{4}-\d{2}-\d{2}$/.test(str(v)) ? str(v) : null);
const dayOrNull = (v: any) => { const n = num(v, 0); return n >= 1 && n <= 28 ? Math.round(n) : null; };

/** Kinds that live in per-user wallet tables. */
export const WALLET_KINDS = new Set(["card", "offer", "wallet", "saving", "report", "suggestion", "notification"]);
/** Kinds with no per-user table: kept in profiles.settings._localRecords. */
export const LOCAL_ONLY_KINDS = new Set(["profile", "wishlist", "bank", "feedback"]);

/**
 * App record -> Supabase row. Returns { table, row } or null when the kind
 * has no table (profile/wishlist -> settings blob; adminOffer/catalogCard
 * are catalogue writes handled separately). user_id is always the signed-in
 * user's id — callers must pass auth.uid(), never another user's.
 */
export function recordToRow(rec: { id: string; kind: string; data: D; deletedAt?: string | null }, userId: string):
  { table: string; row: D } | null {
  const d = rec.data ?? {};
  const id = deterministicUuid(rec.id);
  const deletedAt = rec.deletedAt ?? null;
  switch (rec.kind) {
    case "card": {
      const last4 = str(d.last4).replace(/\D/g, ""); // exactly 4 or reject — never truncate a longer number
      if (!/^\d{4}$/.test(last4)) throw new Error("Card needs exactly the last 4 digits to sync.");
      const expiry = /^(0[1-9]|1[0-2])\/\d{2}$/.test(str(d.expiry)) ? str(d.expiry) : "12/99";
      return { table: "user_cards", row: {
        id, user_id: userId,
        catalog_id: d.catalogId ? str(d.catalogId) : null,
        bank: str(d.bank, "Bank"), name: str(d.name, "Card"), nickname: str(d.nickname),
        type: d.type === "Debit" ? "Debit" : "Credit", network: str(d.network, "Visa"),
        last4, expiry, tier: str(d.tier), reward_type: str(d.rewardType),
        base_reward_percent: num(d.baseRewardPercent), points: Math.round(num(d.points)),
        annual_fee: num(d.annualFee), fee_waiver_target: num(d.feeWaiverTarget),
        fee_waiver_spent: num(d.feeWaiverSpent), credit_limit: num(d.creditLimit),
        credit_used: num(d.creditUsed), billing_day: dayOrNull(d.billingDay), due_day: dayOrNull(d.dueDay),
        // App-only extras (gradient/profile/shared/demo) ride inside benefits
        // jsonb under a reserved key so nothing is lost in sync.
        benefits: [...(Array.isArray(d.benefits) ? d.benefits : []),
          { _app: { gradient: d.gradient ?? null, design: d.design ?? null, profileId: d.profileId ?? null, shared: !!d.shared, demo: !!d.demo, deletedAt, rewardRate: d.rewardRate ?? null, rewardPoints: d.rewardPoints ?? null, pointsExpiry: d.pointsExpiry ?? null, upiLinked: d.upiLinked === true, inactive: !!d.inactive, favorite: !!d.favorite, redemptionCategory: d.redemptionCategory ?? null, redemptionRestrictions: d.redemptionRestrictions ?? null } }],
        archived: !!d.archived, profile_name: str(d.profileName), shared: !!d.shared,
        updated_at: new Date().toISOString(),
      } };
    }
    case "wallet": {
      const isCoupon = d.kind2 === "coupon";
      const base = {
        id, user_id: userId, brand: str(d.brand, "Gift card"), category: str(d.category, "Shopping"),
        // Code + PIN never leave the device in plaintext (see header):
        // code is always "", ciphertext rides alongside when available.
        code: "", code_ciphertext: str(d.codeCiphertext) || null,
        code_iv: str(d.codeIv) || null, pin: "", expiry: dateOrNull(d.expiry),
        status: ["active", "partial", "used", "expired"].includes(d.status) ? d.status : "active",
        notes: encodeExtras(str(d.notes), { purchasePrice: d.purchasePrice ?? null, purchasePlatform: d.purchasePlatform ?? null, purchaseDate: d.purchaseDate ?? null, faceValue: d.faceValue ?? null, usageHistory: Array.isArray(d.usageHistory) ? d.usageHistory : [], discountType: d.discountType ?? null, discountValue: d.discountValue ?? null, minSpend: d.minSpend ?? null, maxBenefit: d.maxBenefit ?? null, discountAmount: d.discountAmount ?? null, remindOff: !!d.remindOff, snoozedUntil: d.snoozedUntil ?? null }),
        shared: !!d.shared, deleted_at: deletedAt,
        updated_at: new Date().toISOString(),
      };
      return isCoupon
        ? { table: "coupons", row: { ...base, value: Math.max(0, num(d.balance)) } }
        : { table: "gift_cards", row: { ...base, balance: Math.max(0, num(d.balance)), initial_balance: Math.max(0, num(d.initialBalance ?? d.balance)) } };
    }
    case "offer":
      return { table: "saved_offers", row: {
        id, user_id: userId,
        offer_id: d.catalogueId ? str(d.catalogueId) : null,
        merchant: str(d.merchant, "Offer"), title: str(d.title), category: str(d.category, "Other"),
        discount_type: str(d.discountType, "percent"), discount_value: num(d.discountValue),
        min_spend: num(d.minSpend), max_benefit: num(d.maxBenefit), promo_code: str(d.code),
        bank: str(d.bank), card_ids: (Array.isArray(d.cardIds) ? d.cardIds : []).map((c: string) => deterministicUuid(String(c))),
        start_date: dateOrNull(d.startDate), expiry: dateOrNull(d.expiry),
        source: str(d.source, "Manual"), source_url: str(d.sourceUrl),
        last_verified: dateOrNull(d.lastVerified), emi_only: !!d.emiOnly,
        reusable: !!d.reusable, favourite: !!d.favorite,
        status: ["active", "used", "expired"].includes(d.status) ? d.status : "active",
        // App-only extras (upTo/snooze/profile) preserved in notes suffix is
        // lossy; store them in tags-adjacent JSON note instead.
        notes: encodeExtras(str(d.notes), { upTo: !!d.upTo, snoozedUntil: d.snoozedUntil ?? null, remindOff: !!d.remindOff, profileId: d.profileId ?? null }),
        tags: Array.isArray(d.tags) ? d.tags.map(String) : [],
        deleted_at: deletedAt, updated_at: new Date().toISOString(),
      } };
    case "saving":
      return { table: "savings", row: {
        id, user_id: userId, amount: Math.max(0, num(d.amount)),
        merchant: str(d.merchant), category: str(d.category, "Other"),
        card_id: d.cardId ? deterministicUuid(String(d.cardId)) : null,
        offer_id: d.offerId ? str(d.offerId) : null,
        wallet_id: d.walletId ? deterministicUuid(String(d.walletId)) : null,
        date: dateOrNull(d.date) ?? new Date().toISOString().slice(0, 10), note: str(d.note),
      } };
    case "report":
      return { table: "reports", row: {
        id, user_id: userId, offer_id: d.offerId ? str(d.offerId) : null,
        merchant: str(d.merchant), title: str(d.title), reason: str(d.reason, "Other"),
        note: str(d.note), status: ["pending", "actioned", "dismissed"].includes(d.status) ? d.status : "pending",
      } };
    case "suggestion":
      return { table: "suggestions", row: {
        id, user_id: userId, merchant: str(d.merchant), title: str(d.title), bank: str(d.bank),
        source_url: str(d.sourceUrl), expiry: dateOrNull(d.expiry),
        status: ["pending", "approved", "rejected"].includes(d.status) ? d.status : "pending",
      } };
    case "notification":
      return { table: "notifications", row: {
        id, user_id: userId, title: str(d.title, "Reminder"), body: str(d.body),
        kind: str(d.kind, "reminder"), read: !!d.read,
      } };
    default:
      return null;
  }
}

const EXTRAS_MARK = "\n[mco-extras]";
function encodeExtras(notes: string, extras: D): string {
  const clean = notes.split(EXTRAS_MARK)[0] ?? "";
  return `${clean}${EXTRAS_MARK}${JSON.stringify(extras)}`;
}
function decodeExtras(notes: string): { notes: string; extras: D } {
  const [clean, raw] = notes.split(EXTRAS_MARK);
  try { return { notes: clean ?? "", extras: raw ? JSON.parse(raw) : {} }; }
  catch { return { notes: clean ?? notes, extras: {} }; }
}

/** Supabase wallet row -> app record. */
export function rowToRecord(table: string, row: D): AppRecord | null {
  const base = { id: str(row.id), deletedAt: row.deleted_at ?? null, updatedAt: str(row.updated_at ?? row.created_at ?? new Date().toISOString()) };
  switch (table) {
    case "user_cards": {
      const benefits = Array.isArray(row.benefits) ? row.benefits : [];
      const appExtra = benefits.find((b: any) => b && typeof b === "object" && "_app" in b)?._app ?? {};
      return { ...base, kind: "card", deletedAt: appExtra.deletedAt ?? null, data: {
        bank: row.bank, name: row.name, nickname: row.nickname ?? "", type: row.type,
        network: row.network, last4: row.last4, expiry: row.expiry, tier: row.tier ?? "",
        rewardType: row.reward_type ?? "", baseRewardPercent: num(row.base_reward_percent),
        points: num(row.points), annualFee: num(row.annual_fee),
        feeWaiverTarget: num(row.fee_waiver_target), feeWaiverSpent: num(row.fee_waiver_spent),
        creditLimit: num(row.credit_limit), creditUsed: num(row.credit_used),
        billingDay: row.billing_day ?? 0, dueDay: row.due_day ?? 0,
        benefits: benefits.filter((b: any) => !(b && typeof b === "object" && "_app" in b)),
        archived: !!row.archived, catalogId: row.catalog_id ?? "",
        gradient: appExtra.gradient ?? undefined, design: appExtra.design ?? undefined, profileId: appExtra.profileId ?? undefined,
        shared: !!row.shared, demo: !!appExtra.demo,
        rewardRate: appExtra.rewardRate ?? 0, rewardPoints: appExtra.rewardPoints ?? num(row.points),
        pointsExpiry: appExtra.pointsExpiry ?? "", upiLinked: appExtra.upiLinked === true,
        inactive: !!appExtra.inactive, favorite: !!appExtra.favorite,
        redemptionCategory: appExtra.redemptionCategory ?? "", redemptionRestrictions: appExtra.redemptionRestrictions ?? "",
      } };
    }
    case "gift_cards":
    case "coupons": {
      const { notes: walletNotes, extras: wx } = decodeExtras(str(row.notes));
      return { ...base, kind: "wallet", data: {
        kind2: table === "coupons" ? "coupon" : "gift", brand: row.brand, category: row.category,
        balance: num(table === "coupons" ? row.value : row.balance),
        initialBalance: num(table === "coupons" ? row.value : row.initial_balance),
        purchasePrice: wx.purchasePrice ?? 0, purchasePlatform: wx.purchasePlatform ?? "",
        purchaseDate: wx.purchaseDate ?? "", faceValue: wx.faceValue ?? undefined,
        usageHistory: Array.isArray(wx.usageHistory) ? wx.usageHistory : [],
        discountType: wx.discountType ?? undefined, discountValue: wx.discountValue ?? undefined,
        minSpend: wx.minSpend ?? undefined, maxBenefit: wx.maxBenefit ?? undefined,
        discountAmount: wx.discountAmount ?? undefined,
        remindOff: !!wx.remindOff, snoozedUntil: wx.snoozedUntil ?? undefined,
        // PIN is local-only: never resurrect one from the cloud, even if a
        // legacy row still holds a value. pinLocalOnly tells the UI to
        // keep/ask for the PIN on this device only.
        // Plaintext code is never resurrected from the cloud (legacy rows
        // included). Ciphertext is decrypted via gift-vault after pull;
        // until then the code is local-only / re-entry on this device.
        code: "", codeCiphertext: row.code_ciphertext ?? "", codeIv: row.code_iv ?? "",
        codeLocalOnly: !row.code_ciphertext,
        pin: "", pinLocalOnly: true, expiry: row.expiry ?? "", status: row.status,
        notes: walletNotes, shared: !!row.shared,
      } };
    }
    case "saved_offers": {
      const { notes, extras } = decodeExtras(str(row.notes));
      return { ...base, kind: "offer", data: {
        merchant: row.merchant, title: row.title, category: row.category,
        discountType: row.discount_type, discountValue: num(row.discount_value),
        minSpend: num(row.min_spend), maxBenefit: num(row.max_benefit), code: row.promo_code ?? "",
        bank: row.bank ?? "", cardIds: Array.isArray(row.card_ids) ? row.card_ids : [],
        startDate: row.start_date ?? "", expiry: row.expiry ?? "", source: row.source ?? "Manual",
        sourceUrl: row.source_url ?? "", lastVerified: row.last_verified ?? "",
        catalogueId: row.offer_id ?? "", emiOnly: !!row.emi_only, reusable: !!row.reusable,
        favorite: !!row.favourite, status: row.status, notes, tags: row.tags ?? [],
        upTo: !!extras.upTo, snoozedUntil: extras.snoozedUntil ?? undefined,
        remindOff: !!extras.remindOff, profileId: extras.profileId ?? undefined,
      } };
    }
    case "savings":
      return { ...base, kind: "saving", deletedAt: null, data: {
        amount: num(row.amount), merchant: row.merchant ?? "", category: row.category ?? "Other",
        cardId: row.card_id ?? "", offerId: row.offer_id ?? "", walletId: row.wallet_id ?? "",
        date: row.date, note: row.note ?? "",
      } };
    case "reports":
      return { ...base, kind: "report", deletedAt: null, data: {
        offerId: row.offer_id ?? "", merchant: row.merchant ?? "", title: row.title ?? "",
        reason: row.reason, note: row.note ?? "", status: row.status,
        date: str(row.created_at).slice(0, 10),
      } };
    case "suggestions":
      return { ...base, kind: "suggestion", deletedAt: null, data: {
        merchant: row.merchant, title: row.title, bank: row.bank ?? "",
        sourceUrl: row.source_url, expiry: row.expiry ?? "", status: row.status,
        date: str(row.created_at).slice(0, 10),
      } };
    case "notifications":
      return { ...base, kind: "notification", deletedAt: null, data: {
        title: row.title, body: row.body ?? "", kind: row.kind ?? "reminder", read: !!row.read,
      } };
    default:
      return null;
  }
}

/** Admin catalogue offer (app adminOffer record) -> public.offers row. */
export function adminOfferToRow(rec: { id: string; data: D }, opts: { ultimateSchema?: boolean } = {}): D {
  const d = rec.data ?? {};
  if (!/^https:\/\//.test(str(d.sourceUrl))) throw new Error("Catalogue offers need an https:// official source link.");
  return {
    id: str(rec.id), merchant: str(d.merchant), category: str(d.category, "Other"),
    title: str(d.title), terms: str(d.terms ?? d.title), issuer: str(d.issuer ?? d.bank),
    scope: ["card", "bank", "network"].includes(d.scope) ? d.scope : "bank",
    match_banks: Array.isArray(d.matchBanks) ? d.matchBanks.map(String) : [],
    match_networks: Array.isArray(d.matchNetworks) ? d.matchNetworks.map(String) : [],
    match_card_keywords: Array.isArray(d.matchCardKeywords) ? d.matchCardKeywords.map(String) : [],
    eligible_cards: str(d.eligibleCards ?? d.issuer ?? d.bank),
    discount_type: ["percent", "flat", "cashbackPercent", "cashbackFlat", "bogo", "waiverPercent"].includes(d.discountType) ? d.discountType : "percent",
    discount_value: num(d.discountValue), up_to: !!d.upTo,
    min_spend: num(d.minSpend) > 0 ? num(d.minSpend) : null,
    max_benefit: num(d.maxBenefit) > 0 ? num(d.maxBenefit) : null,
    promo_code: str(d.code), timing: str(d.timing), emi_only: !!d.emiOnly,
    valid_from: dateOrNull(d.validFrom), valid_till: dateOrNull(d.validTill ?? d.expiry),
    source_type: ["bank", "network", "merchant", "platform", "upi"].includes(d.sourceType) ? d.sourceType : "bank",
    source_url: str(d.sourceUrl), verified: !!d.verified,
    last_verified: dateOrNull(d.lastVerified),
    status: d.status === "expired" ? "expired" : d.status === "archived" ? "archived" : "active",
    updated_at: new Date().toISOString(),
    // §9 ultimate-research columns: only sent after the owner runs
    // migration-2026-12-ultimate-research.sql (unknown columns would
    // otherwise break publishing on the current production schema).
    ...(opts.ultimateSchema ? {
      merchant_id: d.merchantId ? str(d.merchantId) : null,
      eligible_card_types: Array.isArray(d.eligibleCardTypes) ? d.eligibleCardTypes.map(String) : [],
      channel: ["online", "offline", "any"].includes(d.channel) ? d.channel : "any",
      exclusions: str(d.exclusions), evidence: str(d.evidence),
      confidence: d.confidence == null ? null : Math.min(1, Math.max(0, num(d.confidence))),
      version: Math.max(1, Math.round(num(d.version) || 1)),
      verification_status: str(d.verificationStatus, "verified"),
    } : {}),
  };
}

/** public.offers row -> CatalogueOffer (same shape as bundled seed). */
export function offerRowToCatalogue(row: D): CatalogueOffer {
  return {
    id: str(row.id), merchant: str(row.merchant), category: str(row.category, "Other"),
    title: str(row.title), terms: str(row.terms), issuer: str(row.issuer),
    matchBanks: Array.isArray(row.match_banks) ? row.match_banks : [],
    matchNetworks: Array.isArray(row.match_networks) ? row.match_networks : [],
    eligibleCards: str(row.eligible_cards), discountType: row.discount_type ?? "percent",
    discountValue: num(row.discount_value), upTo: !!row.up_to,
    minSpend: row.min_spend == null ? null : num(row.min_spend),
    maxBenefit: row.max_benefit == null ? null : num(row.max_benefit),
    code: str(row.promo_code), validFrom: row.valid_from ?? null, validTill: row.valid_till ?? null,
    emiOnly: !!row.emi_only, scope: row.scope ?? "bank",
    matchCardKeywords: Array.isArray(row.match_card_keywords) && row.match_card_keywords.length ? row.match_card_keywords : undefined,
    sourceType: row.source_type ?? "bank", timing: str(row.timing),
    verified: !!row.verified, sourceUrl: str(row.source_url),
    lastVerified: str(row.last_verified ?? ""),
    ...(row.merchant_id ? { merchantId: str(row.merchant_id) } : {}),
    ...(row.confidence != null ? { confidence: num(row.confidence) } : {}),
    ...(row.version != null ? { version: num(row.version) } : {}),
    ...(row.evidence ? { evidence: str(row.evidence) } : {}),
    ...(row.exclusions ? { exclusions: str(row.exclusions) } : {}),
    ...(row.channel ? { channel: row.channel } : {}),
  };
}

/** Admin catalog card record -> public.card_catalog row. */
export function catalogCardToRow(rec: { id: string; data: D }): D {
  const d = rec.data ?? {};
  return {
    id: str(rec.id), bank: str(d.bank), name: str(d.name),
    type: d.type === "Debit" ? "Debit" : "Credit",
    networks: Array.isArray(d.networks) ? d.networks.map(String) : [str(d.network, "Visa")],
    tier: str(d.tier, "Custom"), reward_type: str(d.rewardType, "Reward points"),
    annual_fee: d.annualFee == null ? null : num(d.annualFee),
    placeholder: !!d.placeholder, updated_at: new Date().toISOString(),
    ...(d.__ultimateSchema ? {
      joining_fee: d.joiningFee == null ? null : num(d.joiningFee),
      status: ["active", "discontinued", "closed-to-new", "unknown"].includes(d.status) ? d.status : "active",
      source_url: str(d.sourceUrl), last_verified: dateOrNull(d.lastVerified),
    } : {}),
  };
}

export function catalogRowToCard(row: D): CatalogCard {
  return {
    id: str(row.id), bank: str(row.bank), name: str(row.name),
    type: row.type === "Debit" ? "Debit" : "Credit",
    networks: Array.isArray(row.networks) ? row.networks : [],
    tier: str(row.tier), rewardType: str(row.reward_type),
    annualFee: row.annual_fee == null ? null : num(row.annual_fee),
    placeholder: !!row.placeholder,
    ...(row.source_url ? { sourceUrl: str(row.source_url) } : {}),
    ...(row.joining_fee != null ? { joiningFee: num(row.joining_fee) } : {}),
    ...(row.status ? { status: row.status } : {}),
    ...(row.last_verified ? { lastVerified: str(row.last_verified) } : {}),
  };
}

/**
 * Settings that must never leave the device (PIN/admin hashes).
 * Also blanks every nested `pin` field (e.g. a wallet record that ended up
 * inside settings._localRecords) — gift-card PINs are local-only, always.
 */
export function stripLocalSecrets(settings: D): D {
  const copy: D = JSON.parse(JSON.stringify(settings ?? {}));
  delete copy.adminHash;
  if (copy.appLock) copy.appLock = { ...copy.appLock, pinHash: "" };
  const blankPins = (value: any): void => {
    if (Array.isArray(value)) { value.forEach(blankPins); return; }
    if (value && typeof value === "object") {
      for (const [key, v] of Object.entries(value)) {
        if (key === "pin" || key === "code") value[key] = "";
        else blankPins(v);
      }
    }
  };
  blankPins(copy);
  return copy;
}
