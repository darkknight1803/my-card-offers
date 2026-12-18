// ============================================================================
// gift-vault — Supabase Edge Function (Deno). NOT DEPLOYED YET.
//
// Server-side AES-256-GCM encryption for gift-card / coupon codes so the
// database only ever stores ciphertext. The key lives in Supabase secrets
// and never reaches the frontend:
//
//   supabase functions deploy gift-vault
//   supabase secrets set GIFT_VAULT_KEY=$(openssl rand -base64 32)
//
// Until deployed, the app keeps codes LOCAL-ONLY (never plaintext sync).
// Auth: caller must present a valid Supabase user JWT; the user id is the
// AES-GCM additional authenticated data, so one user's ciphertext cannot
// be decrypted under another user's identity. PINs are never accepted
// here — they stay on the device, always.
// Algorithm/encoding mirrors src/lib/giftVault.ts — keep in sync.
// ============================================================================

// deno-lint-ignore-file no-explicit-any
declare const Deno: any;

const enc = new TextEncoder();
const dec = new TextDecoder();
const b64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function vaultKey(): Promise<CryptoKey> {
  const raw = Deno.env.get("GIFT_VAULT_KEY");
  if (!raw) throw new Error("GIFT_VAULT_KEY secret not set");
  const bytes = unb64(raw);
  if (bytes.length !== 32) throw new Error("GIFT_VAULT_KEY must decode to 32 bytes");
  return crypto.subtle.importKey("raw", bytes, "AES-GCM", false, ["encrypt", "decrypt"]);
}

async function requireUser(req: Request): Promise<string> {
  const auth = req.headers.get("Authorization") ?? "";
  const url = Deno.env.get("SUPABASE_URL");
  const anon = Deno.env.get("SUPABASE_ANON_KEY");
  if (!auth.startsWith("Bearer ") || !url || !anon) throw new Error("unauthorized");
  const res = await fetch(`${url}/auth/v1/user`, {
    headers: { apikey: anon, Authorization: auth },
  });
  if (!res.ok) throw new Error("unauthorized");
  const user = await res.json();
  if (!user?.id) throw new Error("unauthorized");
  return user.id as string;
}

Deno.serve(async (req: Request) => {
  try {
    if (req.method !== "POST") return new Response("method not allowed", { status: 405 });
    const userId = await requireUser(req);
    const body = await req.json().catch(() => ({}));
    if ("pin" in body) return Response.json({ error: "PINs are never accepted server-side" }, { status: 400 });
    const key = await vaultKey();
    if (body.action === "encrypt") {
      const code = String(body.code ?? "");
      if (!code || code.length > 200) return Response.json({ error: "code required (max 200 chars)" }, { status: 400 });
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const ct = await crypto.subtle.encrypt(
        { name: "AES-GCM", iv, additionalData: enc.encode(userId) }, key, enc.encode(code),
      );
      return Response.json({ ciphertext: b64(new Uint8Array(ct)), iv: b64(iv) });
    }
    if (body.action === "decrypt") {
      const pt = await crypto.subtle.decrypt(
        { name: "AES-GCM", iv: unb64(String(body.iv ?? "")), additionalData: enc.encode(userId) },
        key, unb64(String(body.ciphertext ?? "")),
      );
      return Response.json({ code: dec.decode(pt) });
    }
    return Response.json({ error: "action must be encrypt or decrypt" }, { status: 400 });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "error";
    return Response.json({ error: msg }, { status: msg === "unauthorized" ? 401 : 500 });
  }
});
