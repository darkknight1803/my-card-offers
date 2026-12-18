// Gift-card code encryption helpers (AES-GCM, WebCrypto).
//
// Threat model: RLS isolates rows per user but does not encrypt values.
// Anyone with database access (dashboard, backup, leaked service key)
// could read plaintext gift codes. So codes sync ONLY as ciphertext
// produced server-side by the gift-vault Edge Function (key in Supabase
// secrets, never in the frontend). If the function is unreachable, the
// code stays LOCAL-ONLY — plaintext is never synced as a fallback.
// PINs are stricter still: local-only always, never encrypted or synced.
//
// This module holds the pure crypto primitives shared by tests; the Edge
// Function carries its own copy (Deno) — keep algorithm/encoding in sync:
// AES-256-GCM, 12-byte random IV, AAD = user id, base64 ciphertext/IV.

const enc = new TextEncoder();
const dec = new TextDecoder();

export function bytesToBase64(bytes: Uint8Array): string {
  let bin = "";
  bytes.forEach((b) => { bin += String.fromCharCode(b); });
  return btoa(bin);
}
export function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export async function importVaultKey(rawKey: Uint8Array): Promise<CryptoKey> {
  if (rawKey.length !== 32) throw new Error("Gift vault key must be 32 bytes (AES-256)");
  return crypto.subtle.importKey("raw", rawKey as BufferSource, "AES-GCM", false, ["encrypt", "decrypt"]);
}

export interface EncryptedCode { ciphertext: string; iv: string }

export async function encryptCode(key: CryptoKey, plaintext: string, aad: string): Promise<EncryptedCode> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv: iv as BufferSource, additionalData: enc.encode(aad) as BufferSource },
    key, enc.encode(plaintext) as BufferSource,
  );
  return { ciphertext: bytesToBase64(new Uint8Array(ct)), iv: bytesToBase64(iv) };
}

export async function decryptCode(key: CryptoKey, payload: EncryptedCode, aad: string): Promise<string> {
  const pt = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: base64ToBytes(payload.iv) as BufferSource, additionalData: enc.encode(aad) as BufferSource },
    key, base64ToBytes(payload.ciphertext) as BufferSource,
  );
  return dec.decode(pt);
}

/** Sync status shown honestly in the wallet UI. */
export type CodeSyncStatus = "encrypted" | "local-only" | "none";
export function codeSyncStatus(d: {
  code?: string; codeCiphertext?: string; codeLocalOnly?: boolean;
}): CodeSyncStatus {
  if (d.codeCiphertext) return "encrypted";
  if (d.code) return "local-only";
  return "none";
}
