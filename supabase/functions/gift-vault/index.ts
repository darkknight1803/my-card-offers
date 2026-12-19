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

const DEFAULT_ORIGINS = [
  "https://my-card-offers.vercel.app",
  "http://localhost:5173", "http://127.0.0.1:5173",
  "http://localhost:4173", "http://127.0.0.1:4173",
];
function corsHeaders(req: Request): Record<string, string> | null {
  const origin = req.headers.get("Origin");
  if (!origin) return {};
  const env = Deno.env.get("ALLOWED_ORIGINS");
  const allowed = env ? env.split(",").map((x: string) => x.trim()).filter(Boolean) : DEFAULT_ORIGINS;
  if (!allowed.includes(origin)) return null;
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
}

Deno.serve(async (req: Request) => {
  const cors = corsHeaders(req);
  if (cors === null) return Response.json({ error: "Origin not allowed" }, { status: 403 });
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const reply = (body: unknown, status = 200) =>
    Response.json(body, { status, headers: { ...cors, "Cache-Control": "no-store" } });
  try {
    if (req.method !== "POST") return reply({ error: "method not allowed" }, 405);
    if (Number(req.headers.get("content-length") ?? 0) > 8192) {
      return reply({ error: "request too large" }, 413);
    }
    const userId = await requireUser(req);
    const raw = await req.text();
    if (raw.length > 8192) return reply({ error: "request too large" }, 413);
    const body = JSON.parse(raw || "{}");
    if ("pin" in body) return reply({ error: "PINs are never accepted server-side" }, 400);
    const key = await vaultKey();
    if (body.action === "encrypt") {
      const code = String(body.code ?? "");
      if (!code || code.length > 200) return reply({ error: "code required (max 200 chars)" }, 400);
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const ct = await crypto.subtle.encrypt(
        { name: "AES-GCM", iv, additionalData: enc.encode(userId) }, key, enc.encode(code),
      );
      return reply({ ciphertext: b64(new Uint8Array(ct)), iv: b64(iv) });
    }
    if (body.action === "decrypt") {
      const ivBytes = unb64(String(body.iv ?? ""));
      const ctBytes = unb64(String(body.ciphertext ?? ""));
      if (ivBytes.length !== 12 || ctBytes.length < 17 || ctBytes.length > 512) {
        return reply({ error: "invalid ciphertext" }, 400);
      }
      const pt = await crypto.subtle.decrypt(
        { name: "AES-GCM", iv: ivBytes, additionalData: enc.encode(userId) },
        key, ctBytes,
      );
      return reply({ code: dec.decode(pt) });
    }
    return reply({ error: "action must be encrypt or decrypt" }, 400);
  } catch (e) {
    const msg = e instanceof Error ? e.message : "error";
    // Never leak internals (key/config detail) to the caller.
    return reply(
      { error: msg === "unauthorized" ? "unauthorized" : "vault operation failed" },
      msg === "unauthorized" ? 401 : 500,
    );
  }
});
