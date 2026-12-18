// ============================================================================
// API SERVICE LAYER — MOCK IMPLEMENTATION
// ----------------------------------------------------------------------------
// Every screen in the app talks to the backend ONLY through the functions
// below. They are currently MOCK functions backed by localStorage and the
// sample data in `src/data/sampleData.ts`, so the frontend runs standalone.
//
// To connect a real backend later, replace each function body with a
// `fetch()` call to your API (keeping the same names, arguments and return
// shapes). No UI code needs to change. Example:
//
//   async getState() {
//     const res = await fetch("/api/state");
//     return res.json();
//   }
// ============================================================================

import { buildSeed } from "../data/sampleData";

export interface WalletRecord {
  id: string;
  kind: string; // card | offer | wallet | saving | notification | profile | wishlist | bank
  data: Record<string, any>;
  deletedAt: string | null;
  updatedAt: string;
}

const DB_KEY = "my-card-offers:records";
const SETTINGS_KEY = "my-card-offers:settings";

function readRecords(): WalletRecord[] {
  try { return JSON.parse(localStorage.getItem(DB_KEY) ?? "[]"); } catch { return []; }
}
function writeRecords(records: WalletRecord[]) {
  localStorage.setItem(DB_KEY, JSON.stringify(records));
}
function readSettings(): Record<string, any> | null {
  try { return JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? "null"); } catch { return null; }
}

export const api = {
  // MOCK: returns all records + settings. Real backend: GET /api/state
  async getState(): Promise<{ records: WalletRecord[]; settings: Record<string, any> | null }> {
    return { records: readRecords(), settings: readSettings() };
  },

  // MOCK: create or update one record. Real backend: PUT /api/records/:id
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

  // MOCK: soft-delete into the Recycle Bin. Real backend: DELETE /api/records/:id
  async deleteRecord(args: { id: string }) {
    const records = readRecords();
    const rec = records.find((r) => r.id === args.id);
    if (rec) rec.deletedAt = new Date().toISOString();
    writeRecords(records);
    return { ok: true };
  },

  // MOCK: restore from Recycle Bin. Real backend: POST /api/records/:id/restore
  async restoreRecord(args: { id: string }) {
    const records = readRecords();
    const rec = records.find((r) => r.id === args.id);
    if (rec) rec.deletedAt = null;
    writeRecords(records);
    return { ok: true };
  },

  // MOCK: permanent delete. Real backend: DELETE /api/records/:id?purge=true
  async purgeRecord(args: { id: string }) {
    writeRecords(readRecords().filter((r) => r.id !== args.id));
    return { ok: true };
  },

  // MOCK: save settings blob. Real backend: PUT /api/settings
  async saveSettings(args: { settings: Record<string, any> }) {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(args.settings));
    return { ok: true };
  },

  // MOCK: replace everything with an imported backup. Real backend: POST /api/import
  async importState(args: {
    records: { id: string; kind: string; data: Record<string, any> }[];
    settings: Record<string, any> | null;
  }) {
    const now = new Date().toISOString();
    writeRecords(args.records.map((r) => ({ ...r, deletedAt: null, updatedAt: now })));
    if (args.settings) localStorage.setItem(SETTINGS_KEY, JSON.stringify(args.settings));
    return { ok: true, count: args.records.length };
  },

  // MOCK: delete account / start fresh. Real backend: DELETE /api/account
  async clearAll() {
    localStorage.removeItem(DB_KEY);
    localStorage.removeItem(SETTINGS_KEY);
    return { ok: true };
  },

  // MOCK: seed the realistic sample wallet (no-op if data exists).
  // Real backend: this endpoint would not exist in production.
  async seedDemo() {
    if (readRecords().length > 0) return { ok: true, seeded: false };
    const { records, settings } = buildSeed();
    const now = new Date().toISOString();
    writeRecords(records.map((r) => ({ ...r, deletedAt: null, updatedAt: now })));
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    return { ok: true, seeded: true };
  },
};
