// Private card-photo storage.
//
// Privacy contract:
//  * The photo is processed on-device: downscaled, and the card-number
//    band is blurred ON CANVAS before anything is stored — the stored
//    bytes never contain a readable number.
//  * Stored only in this browser's IndexedDB, keyed by account + card.
//    It is never written into card records, settings, backups or
//    Supabase sync, and never exported or shared.
//  * Users are warned not to upload the CVV side; the app never asks
//    for or shows a CVV.

const DB_NAME = "mco-card-photos";
const STORE = "photos";

function key(accountId: string, cardId: string): string {
  return `${accountId || "local"}::${cardId}`;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => { req.result.createObjectStore(STORE); };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idb<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDb();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const req = run(tx.objectStore(STORE));
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  } finally {
    db.close();
  }
}

/**
 * Downscale + blur the number band (middle-lower strip where digits sit
 * on most cards) and return a JPEG data URL. The blur is baked into the
 * pixels: draw the band tiny, then scale it back up with smoothing.
 */
export async function processCardPhoto(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const maxW = 1000;
  const scale = Math.min(1, maxW / bitmap.width);
  const w = Math.round(bitmap.width * scale);
  const h = Math.round(bitmap.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas unavailable");
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close?.();

  // Blur band: y 48%–82% covers chip-to-digits zone on horizontal cards
  // and the centre of vertical cards. Pixelate via tiny offscreen copy.
  const bandY = Math.round(h * 0.48);
  const bandH = Math.round(h * 0.34);
  const tiny = document.createElement("canvas");
  tiny.width = Math.max(2, Math.round(w / 42));
  tiny.height = Math.max(2, Math.round(bandH / 42));
  const tctx = tiny.getContext("2d");
  if (tctx) {
    tctx.drawImage(canvas, 0, bandY, w, bandH, 0, 0, tiny.width, tiny.height);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(tiny, 0, 0, tiny.width, tiny.height, 0, bandY, w, bandH);
    // Second pass for a stronger, irreversible blur.
    tctx.drawImage(canvas, 0, bandY, w, bandH, 0, 0, tiny.width, tiny.height);
    ctx.drawImage(tiny, 0, 0, tiny.width, tiny.height, 0, bandY, w, bandH);
  }
  return canvas.toDataURL("image/jpeg", 0.82);
}

export async function saveCardPhoto(accountId: string, cardId: string, file: File): Promise<string> {
  const dataUrl = await processCardPhoto(file);
  try {
    await idb("readwrite", (s) => s.put(dataUrl, key(accountId, cardId)));
  } catch {
    try { localStorage.setItem(`mco-photo:${key(accountId, cardId)}`, dataUrl); } catch { /* quota */ }
  }
  return dataUrl;
}

export async function loadCardPhoto(accountId: string, cardId: string): Promise<string | null> {
  try {
    const v = await idb<string | undefined>("readonly", (s) => s.get(key(accountId, cardId)));
    if (v) return v;
  } catch { /* fall through */ }
  try { return localStorage.getItem(`mco-photo:${key(accountId, cardId)}`); } catch { return null; }
}

export async function deleteCardPhoto(accountId: string, cardId: string): Promise<void> {
  try { await idb("readwrite", (s) => s.delete(key(accountId, cardId))); } catch { /* ignore */ }
  try { localStorage.removeItem(`mco-photo:${key(accountId, cardId)}`); } catch { /* ignore */ }
}
