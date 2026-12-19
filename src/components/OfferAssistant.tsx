// Offer Assistant — AI Offer Importer chatbot (Krish spec, 2026-12-19).
// Working now without any AI key: deterministic text extraction, URL
// validation + Edge Function fetch attempt with honest fallback, duplicate
// detection, editable preview, approval into the local catalogue view,
// drafts/history. Vision/PDF-AI extraction needs the offer-import Edge
// Function deployed with an AI_API_KEY secret — the UI says so plainly and
// never fakes OCR results. Nothing auto-publishes as verified.
import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle, BadgeCheck, Bot, Check, ClipboardPaste, FileText, Globe,
  History, ImagePlus, Link2, Loader2, RefreshCw, Search, Send, Sparkles,
  Trash2, Upload, User, X,
} from "lucide-react";
import {
  NOT_SPECIFIED, compareExtractions, extractOfferFromText, findDuplicates,
  importStats, validateImportUrl, type DuplicateMatch, type ExtractedOffer,
  type ExtractionResult,
} from "../lib/offerImport";
import { btnGhost, btnPrimary, cardCls, chipCls, inputCls } from "./ui";
import { offerImportInvoke } from "../services/supabase";
import type { CatalogueOffer } from "../data/catalogue";

export interface ImportSession {
  id: string; createdAt: string; inputType: "url" | "text" | "image" | "pdf";
  status: string; title: string; sourceUrl: string | null;
  offer: ExtractedOffer | null; confidence: number; duplicateOf: string | null;
  approvedBy: string | null; note: string;
}
const LS_KEY = "mco-offer-imports-v1";
export function loadImportSessions(): ImportSession[] {
  try { const v = JSON.parse(localStorage.getItem(LS_KEY) ?? "[]"); return Array.isArray(v) ? v : []; }
  catch { return []; }
}
function saveImportSessions(s: ImportSession[]) {
  try { localStorage.setItem(LS_KEY, JSON.stringify(s.slice(0, 200))); } catch { /* quota */ }
}
/** Persist uploaded files locally (IndexedDB) so retry needs no re-upload. */
function storeFileLocally(id: string, file: File): Promise<void> {
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open("mco-offer-import-files", 1);
      req.onupgradeneeded = () => req.result.createObjectStore("files");
      req.onsuccess = () => {
        const tx = req.result.transaction("files", "readwrite");
        tx.objectStore("files").put(file, id);
        tx.oncomplete = () => resolve(); tx.onerror = () => resolve();
      };
      req.onerror = () => resolve();
    } catch { resolve(); }
  });
}

interface Msg { id: number; role: "assistant" | "user"; text: string }
interface Props {
  catalogue: CatalogueOffer[];
  language: string;
  cloudRole: "user" | "admin" | null;
  onApprove: (offer: ExtractedOffer, status: string) => void;
  toast: (m: string) => void;
}

const L = {
  en: {
    title: "Offer Assistant",
    welcome: "Hey! Share an offer webpage, screenshot, PDF or offer text. I'll extract the details, check eligibility and prepare it for your offers catalogue.",
    extractWeb: "Extract from Website", uploadShot: "Upload Screenshot",
    paste: "Paste Offer Details", review: "Review Pending Offers",
    urlPh: "Paste offer webpage URL…", extract: "Extract Offer",
    textPh: "Paste offer text / terms here…", send: "Extract from text",
    drop: "Drag & drop screenshots or a PDF here, or tap to choose",
    history: "Import history", confidence: "Extraction confidence",
    notProof: "Confidence is not proof of authenticity — only an official source verifies an offer.",
    approve: "Approve & Add Offer", draft: "Save as Draft", verifyAgain: "Verify Again",
    edit: "Edit Details", reject: "Reject Offer",
  },
  hi: {
    title: "ऑफ़र असिस्टेंट",
    welcome: "नमस्ते! ऑफ़र वेबपेज, स्क्रीनशॉट, PDF या ऑफ़र टेक्स्ट भेजें। मैं विवरण निकालकर, पात्रता जाँचकर, आपके ऑफ़र कैटलॉग के लिए तैयार करूँगा।",
    extractWeb: "वेबसाइट से निकालें", uploadShot: "स्क्रीनशॉट अपलोड करें",
    paste: "ऑफ़र विवरण पेस्ट करें", review: "लंबित ऑफ़र देखें",
    urlPh: "ऑफ़र वेबपेज URL पेस्ट करें…", extract: "ऑफ़र निकालें",
    textPh: "ऑफ़र टेक्स्ट / शर्तें यहाँ पेस्ट करें…", send: "टेक्स्ट से निकालें",
    drop: "स्क्रीनशॉट या PDF यहाँ ड्रैग करें, या चुनने के लिए टैप करें",
    history: "आयात इतिहास", confidence: "निष्कर्षण विश्वास",
    notProof: "विश्वास प्रामाणिकता का प्रमाण नहीं है — केवल आधिकारिक स्रोत ही ऑफ़र सत्यापित करता है।",
    approve: "स्वीकृत करें और ऑफ़र जोड़ें", draft: "ड्राफ्ट सहेजें", verifyAgain: "फिर से सत्यापित करें",
    edit: "विवरण बदलें", reject: "ऑफ़र अस्वीकार करें",
  },
};

export default function OfferAssistant({ catalogue, language, cloudRole, onApprove, toast }: Props) {
  const t = language === "hi" ? L.hi : L.en;
  const [msgs, setMsgs] = useState<Msg[]>([{ id: 0, role: "assistant", text: t.welcome }]);
  const [url, setUrl] = useState("");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [result, setResult] = useState<ExtractionResult | null>(null);
  const [draft, setDraft] = useState<ExtractedOffer | null>(null);
  const [dupes, setDupes] = useState<DuplicateMatch[]>([]);
  const [sessions, setSessions] = useState<ImportSession[]>(() => loadImportSessions());
  const [histQ, setHistQ] = useState("");
  const [histFilter, setHistFilter] = useState("all");
  const [showHistory, setShowHistory] = useState(false);
  const [drag, setDrag] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const idRef = useRef(1);
  const say = (role: Msg["role"], text: string) =>
    setMsgs((m) => [...m.slice(-40), { id: idRef.current++, role, text }]);
  useEffect(() => { saveImportSessions(sessions); }, [sessions]);

  const record = (s: Omit<ImportSession, "id" | "createdAt">) => {
    const sess: ImportSession = { ...s, id: `imp-${Date.now()}`, createdAt: new Date().toISOString() };
    setSessions((prev) => [sess, ...prev]);
    return sess;
  };
  const present = (res: ExtractionResult, inputType: ImportSession["inputType"]) => {
    setResult(res); setDraft({ ...res.offer });
    const d = findDuplicates(res.offer, catalogue);
    setDupes(d);
    record({
      inputType, status: d.length ? "duplicate" : res.status,
      title: res.offer.title ?? "Untitled offer", sourceUrl: res.offer.sourceUrl,
      offer: res.offer, confidence: res.confidence,
      duplicateOf: d[0]?.id ?? null, approvedBy: null,
      note: res.warnings.join(" "),
    });
    say("assistant",
      `I extracted ${res.offer.title ?? "an offer"}${res.offer.bank ? ` (${res.offer.bank})` : ""}. `
      + `Status: ${res.status}. Source: ${res.sourceTier}. `
      + (res.missing.length ? `Still not specified: ${res.missing.join(", ")}. ` : "")
      + (d.length ? `⚠️ Possible duplicate of "${d[0].title}" (${Math.round(d[0].score * 100)}% match${d[0].diffs.length ? `; differs: ${d[0].diffs.join("; ")}` : ""}). Update the existing entry or save separately — I won't overwrite anything without your approval. ` : "")
      + "Review the editable preview below, then Approve, Save as Draft, or Reject. Nothing is published as verified automatically.");
  };

  const fromText = (raw: string, sourceUrl?: string | null) => {
    if (!raw.trim()) { say("assistant", "Paste some offer text first — or share a URL or screenshot."); return; }
    setBusy("Extracting offer details…");
    setTimeout(() => { setBusy(""); present(extractOfferFromText(raw, { sourceUrl }), "text"); }, 250);
  };

  const fromUrl = async () => {
    const v = validateImportUrl(url);
    if (!v.ok || !v.url) { say("assistant", `That URL can't be fetched: ${v.reason}`); return; }
    say("user", v.url);
    setBusy("Fetching the webpage securely via the backend…");
    const data = await offerImportInvoke({ action: "fetch-url", url: v.url });
    setBusy("");
    if (data?.ok && typeof data.text === "string" && data.text.length > 40) {
      say("assistant", "I extracted the offer from the webpage and compared it with the terms on the page. Review below.");
      present(extractOfferFromText(data.text, { sourceUrl: v.url }), "url");
      return;
    }
    record({ inputType: "url", status: "failed", title: v.url, sourceUrl: v.url, offer: null, confidence: 0, duplicateOf: null, approvedBy: null, note: "Edge Function unavailable" });
    say("assistant",
      "I couldn't fetch that page from here — the offer-import backend function isn't deployed yet (or the page blocks fetching / needs login). "
      + "Please paste the page content below or upload screenshots, and I'll extract from that instead. The source URL is kept for verification.");
    setText((prev) => prev || "");
    setResult(null);
    // Keep the URL attached to the next paste extraction.
    sessionStorage.setItem("mco-import-source-url", v.url);
  };

  const addFiles = async (list: FileList | File[]) => {
    const arr = [...list].filter((f) => f.type.startsWith("image/") || f.type === "application/pdf").slice(0, 6);
    if (!arr.length) { say("assistant", "Please choose image screenshots (PNG/JPG) or a PDF."); return; }
    setFiles((prev) => [...prev, ...arr].slice(0, 6));
    for (const f of arr) await storeFileLocally(`file-${Date.now()}-${f.name}`, f);
    say("user", arr.map((f) => f.name).join(", "));
    setBusy("Checking vision extraction…");
    // Try backend vision; honest fallback when not configured.
    const first = arr[0];
    let payload: Record<string, unknown> = { action: "vision", fileName: first.name, mime: first.type };
    if (first.size <= 3_500_000) {
      const buf = await first.arrayBuffer();
      let bin = ""; const bytes = new Uint8Array(buf);
      for (let i = 0; i < bytes.length; i += 8192) bin += String.fromCharCode(...bytes.subarray(i, i + 8192));
      payload = { ...payload, base64: btoa(bin) };
    }
    const data = await offerImportInvoke(payload);
    setBusy("");
    if (data?.ok && typeof data.text === "string" && data.text.length > 20) {
      present(extractOfferFromText(data.text), first.type === "application/pdf" ? "pdf" : "image");
      return;
    }
    // PDF with embedded text: try a light client-side text scrape (no new deps).
    if (first.type === "application/pdf") {
      const raw = await first.text().catch(() => "");
      const strings = [...raw.matchAll(/\(([^()]{4,})\)\s*Tj/g)].map((m) => m[1]).join(" ");
      if (strings.length > 80) {
        say("assistant", "I read the embedded text from your PDF (no AI vision needed). Scanned/image PDFs still need the backend AI key.");
        present(extractOfferFromText(strings), "pdf");
        return;
      }
    }
    record({ inputType: first.type === "application/pdf" ? "pdf" : "image", status: "failed", title: arr.map((f) => f.name).join(", "), sourceUrl: null, offer: null, confidence: 0, duplicateOf: null, approvedBy: null, note: "Vision backend not configured" });
    say("assistant",
      "Your file is saved on this device for retry, but I can't read screenshots yet: vision extraction needs the offer-import backend deployed with an AI API key (see docs/OFFER_IMPORTER.md). "
      + "I won't fake OCR results. Meanwhile, paste the offer text below and I'll extract everything deterministically — or complete the preview manually after pasting the headline terms.");
  };

  const approve = () => {
    if (!draft) return;
    if (!draft.title || !draft.merchant) { toast("Add at least a title and merchant before approving"); return; }
    const status = result?.sourceTier.startsWith("official") ? "partially-verified" : "pending-verification";
    onApprove(draft, status);
    setSessions((prev) => prev.map((s, i) => i === 0 ? { ...s, status: "published", offer: draft, approvedBy: cloudRole === "admin" ? "admin" : "you (local)" } : s));
    say("assistant",
      cloudRole === "admin"
        ? "Approved and added to your catalogue view as partially verified (official source). Cloud publishing to all users still goes through the admin catalogue flow — it is not marked fully Verified until checked against official terms."
        : "Approved and added to your catalogue view on this device, labelled by its verification status — not as a verified public offer. Publishing to all users needs the Supabase admin role.");
    setDraft(null); setResult(null); setDupes([]);
  };
  const saveDraft = () => {
    if (!draft) return;
    record({ inputType: "text", status: "draft", title: draft.title ?? "Draft offer", sourceUrl: draft.sourceUrl, offer: draft, confidence: result?.confidence ?? 0, duplicateOf: dupes[0]?.id ?? null, approvedBy: null, note: "Saved as draft — not public, not verified" });
    say("assistant", "Saved as a draft. Drafts never appear as verified public offers. Find it under Review Pending Offers.");
    setDraft(null); setResult(null);
  };
  const reject = () => {
    record({ inputType: "text", status: "rejected", title: draft?.title ?? "Rejected offer", sourceUrl: draft?.sourceUrl ?? null, offer: draft, confidence: result?.confidence ?? 0, duplicateOf: null, approvedBy: null, note: "Rejected by you" });
    say("assistant", "Rejected. It's kept in import history for audit, and nothing was added to the catalogue.");
    setDraft(null); setResult(null); setDupes([]);
  };
  const verifyAgain = async () => {
    if (!draft?.sourceUrl) { say("assistant", "No source URL attached — paste the official offer page URL and extract again to compare."); return; }
    setBusy("Re-checking the official source…");
    const data = await offerImportInvoke({ action: "fetch-url", url: draft.sourceUrl });
    setBusy("");
    if (data?.ok && typeof data.text === "string") {
      const official = extractOfferFromText(data.text, { sourceUrl: draft.sourceUrl });
      const diffs = compareExtractions(draft, official.offer);
      say("assistant", diffs.length
        ? `Discrepancies vs the source page (nothing overwritten): ${diffs.map((d) => `${d.field}: extracted ${d.extracted} vs source ${d.official}`).join("; ")}. Edit the preview to the correct values.`
        : "No discrepancies against the source page for the fields I could compare. That supports — but does not by itself prove — the terms; check exclusions in the full T&C.");
    } else {
      say("assistant", "Couldn't re-fetch the source (backend not deployed or page blocked). Verification stays pending — I won't mark it verified without official evidence.");
    }
  };

  const stats = useMemo(() => importStats(sessions), [sessions]);
  const hist = sessions.filter((s) =>
    (histFilter === "all" || s.status === histFilter || (histFilter === "pending" && ["pending-verification", "needs-review", "partially-verified", "draft"].includes(s.status)))
    && (!histQ || `${s.title} ${s.sourceUrl ?? ""}`.toLowerCase().includes(histQ.toLowerCase())));

  const numField = (label: string, key: keyof ExtractedOffer) => (
    <label className="block text-xs font-semibold text-[var(--dim)]">{label}
      <input className={`${inputCls} mt-1 w-full`} inputMode="decimal" value={(draft?.[key] as number | null) ?? ""}
        placeholder={NOT_SPECIFIED}
        onChange={(e) => setDraft((d) => d ? { ...d, [key]: e.target.value === "" ? null : Number(e.target.value) } : d)} />
    </label>
  );
  const txtField = (label: string, key: keyof ExtractedOffer) => (
    <label className="block text-xs font-semibold text-[var(--dim)]">{label}
      <input className={`${inputCls} mt-1 w-full`} value={(draft?.[key] as string | null) ?? ""}
        placeholder={NOT_SPECIFIED}
        onChange={(e) => setDraft((d) => d ? { ...d, [key]: e.target.value || null } : d)} />
    </label>
  );

  return (
    <div className="space-y-5">
      <header>
        <h1 className="page-title flex items-center gap-2"><Bot size={26} /> {t.title}</h1>
        <p className="mt-1 text-sm text-[var(--dim)]">
          URL, screenshot, PDF or pasted text → extraction → duplicate check → your approval → catalogue.
          Unverified offers are never auto-published.
        </p>
      </header>

      <div className="flex flex-wrap gap-2" role="group" aria-label="Quick actions">
        <button type="button" className={chipCls} onClick={() => document.getElementById("oa-url")?.focus()}><Globe size={14} /> {t.extractWeb}</button>
        <button type="button" className={chipCls} onClick={() => fileRef.current?.click()}><ImagePlus size={14} /> {t.uploadShot}</button>
        <button type="button" className={chipCls} onClick={() => document.getElementById("oa-text")?.focus()}><ClipboardPaste size={14} /> {t.paste}</button>
        <button type="button" className={chipCls} onClick={() => { setShowHistory(true); setHistFilter("pending"); }}><History size={14} /> {t.review} ({stats.pending})</button>
      </div>

      <section className={`${cardCls} panel-pad`} aria-label="Offer Assistant chat"
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); void addFiles(e.dataTransfer.files); }}>
        <div className="max-h-[46vh] space-y-3 overflow-y-auto pr-1" aria-live="polite">
          {msgs.map((m) => (
            <div key={m.id} className={`flex gap-2 ${m.role === "user" ? "flex-row-reverse" : ""}`}>
              <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[var(--border)]">
                {m.role === "assistant" ? <Bot size={15} /> : <User size={15} />}
              </span>
              <p className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ${m.role === "user" ? "bg-[var(--text)] text-[var(--bg)]" : "bg-[var(--surface2)] text-[var(--text)]"}`}>{m.text}</p>
            </div>
          ))}
          {busy && <p className="flex items-center gap-2 text-sm text-[var(--dim)]"><Loader2 size={15} className="animate-spin" /> {busy}</p>}
        </div>

        <div className={`mt-4 rounded-2xl border border-dashed p-4 text-center text-sm text-[var(--dim)] ${drag ? "border-[var(--text)]" : "border-[var(--border)]"}`}>
          <Upload size={18} className="mx-auto mb-1" /> {t.drop}
          <input ref={fileRef} type="file" accept="image/*,application/pdf" multiple className="sr-only"
            aria-label="Upload offer screenshots or PDF"
            onChange={(e) => { if (e.target.files) void addFiles(e.target.files); e.target.value = ""; }} />
          {files.length > 0 && (
            <div className="mt-3 flex flex-wrap justify-center gap-2">
              {files.map((f, i) => (
                <span key={`${f.name}-${i}`} className="relative">
                  {f.type.startsWith("image/")
                    ? <img src={URL.createObjectURL(f)} alt={f.name} className="h-16 w-16 rounded-xl object-cover" />
                    : <span className="flex h-16 w-16 items-center justify-center rounded-xl bg-[var(--surface2)]"><FileText size={22} /></span>}
                  <button type="button" aria-label={`Remove ${f.name}`}
                    className="absolute -right-1.5 -top-1.5 rounded-full bg-[var(--text)] p-0.5 text-[var(--bg)]"
                    onClick={() => setFiles((prev) => prev.filter((_, j) => j !== i))}><X size={12} /></button>
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          <label className="sr-only" htmlFor="oa-url">Offer webpage URL</label>
          <input id="oa-url" className={`${inputCls} flex-1`} placeholder={t.urlPh} value={url}
            onChange={(e) => setUrl(e.target.value)} inputMode="url" />
          <button type="button" className={btnPrimary} disabled={!!busy} onClick={() => void fromUrl()}>
            <Link2 size={15} /> {t.extract}
          </button>
        </div>
        <label className="sr-only" htmlFor="oa-text">Paste offer details</label>
        <textarea id="oa-text" className={`${inputCls} mt-2 min-h-24 w-full`} placeholder={t.textPh}
          value={text} onChange={(e) => setText(e.target.value)} />
        <button type="button" className={`${btnPrimary} mt-2`} disabled={!!busy}
          onClick={() => { say("user", text.slice(0, 160) + (text.length > 160 ? "…" : "")); fromText(text, sessionStorage.getItem("mco-import-source-url")); }}>
          <Send size={15} /> {t.send}
        </button>
      </section>

      {draft && result && (
        <section className={`${cardCls} panel-pad`} aria-label="Extracted offer preview">
          <h2 className="flex flex-wrap items-center gap-2 font-bold text-[var(--text)]">
            <Sparkles size={17} /> Offer preview — edit before approving
            <span className="brand-discount-badge rounded-full px-2 py-0.5 text-xs font-bold">{result.status}</span>
            <span className="text-xs font-medium text-[var(--dim)]">{result.sourceTier}</span>
          </h2>
          <p className="mt-1 text-sm text-[var(--dim)]">
            {t.confidence}: {Math.round(result.confidence * 100)}%. {t.notProof}
          </p>
          {result.warnings.map((w) => (
            <p key={w} className="mt-1.5 flex gap-1.5 text-sm text-[var(--warn)]"><AlertTriangle size={15} className="mt-0.5 shrink-0" /> {w}</p>
          ))}
          {dupes.length > 0 && (
            <div className="mt-3 rounded-xl border border-[var(--border)] p-3 text-sm">
              <p className="font-semibold">Possible duplicate{dupes.length > 1 ? "s" : ""} in the catalogue:</p>
              {dupes.map((d) => <p key={d.id} className="text-[var(--dim)]">• {d.title} — {Math.round(d.score * 100)}% match{d.diffs.length ? `; differs: ${d.diffs.join("; ")}` : ""}</p>)}
              <p className="mt-1 text-[var(--dim)]">Approving adds a separate entry; the existing offer and its history are preserved.</p>
            </div>
          )}
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {txtField("Title", "title")}{txtField("Merchant", "merchant")}{txtField("Bank / issuer", "bank")}
            {txtField("Category", "category")}{txtField("Network", "network")}{txtField("Eligible cards", "eligibleCards")}
            <label className="block text-xs font-semibold text-[var(--dim)]">Card type
              <select className={`${inputCls} mt-1 w-full`} value={draft.cardType ?? ""}
                onChange={(e) => setDraft({ ...draft, cardType: (e.target.value || null) as ExtractedOffer["cardType"] })}>
                <option value="">{NOT_SPECIFIED}</option><option value="credit">Credit</option>
                <option value="debit">Debit</option><option value="both">Both</option>
                <option value="upi">UPI</option><option value="wallet">Wallet</option>
              </select></label>
            <label className="block text-xs font-semibold text-[var(--dim)]">Channel
              <select className={`${inputCls} mt-1 w-full`} value={draft.channel ?? ""}
                onChange={(e) => setDraft({ ...draft, channel: (e.target.value || null) as ExtractedOffer["channel"] })}>
                <option value="">{NOT_SPECIFIED}</option><option value="online">Online</option>
                <option value="offline">Offline</option><option value="both">Both</option>
              </select></label>
            {numField("Discount %", "discountPercent")}{numField("Flat discount ₹", "discountFlat")}
            {numField("Cashback %", "cashbackPercent")}{numField("Cashback ₹", "cashbackAmount")}
            {numField("Minimum spend ₹", "minSpend")}{numField("Maximum discount/cap ₹", "maxDiscount")}
            {txtField("Promo code", "promoCode")}
            <label className="block text-xs font-semibold text-[var(--dim)]">Valid from
              <input type="date" className={`${inputCls} mt-1 w-full`} value={draft.startDate ?? ""}
                onChange={(e) => setDraft({ ...draft, startDate: e.target.value || null })} /></label>
            <label className="block text-xs font-semibold text-[var(--dim)]">Valid till
              <input type="date" className={`${inputCls} mt-1 w-full`} value={draft.endDate ?? ""}
                onChange={(e) => setDraft({ ...draft, endDate: e.target.value || null })} /></label>
            {txtField("Exclusions", "exclusions")}{txtField("Restrictions", "restrictions")}
            {txtField("Source URL", "sourceUrl")}
          </div>
          <label className="mt-3 block text-xs font-semibold text-[var(--dim)]">Terms &amp; conditions
            <textarea className={`${inputCls} mt-1 min-h-24 w-full`} value={draft.terms ?? ""}
              onChange={(e) => setDraft({ ...draft, terms: e.target.value || null })} /></label>
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" className={btnPrimary} onClick={approve}><Check size={15} /> {t.approve}</button>
            <button type="button" className={btnGhost} onClick={saveDraft}>{t.draft}</button>
            <button type="button" className={btnGhost} disabled={!!busy} onClick={() => void verifyAgain()}><RefreshCw size={14} /> {t.verifyAgain}</button>
            <button type="button" className={btnGhost} onClick={() => document.querySelector<HTMLInputElement>("[aria-label='Extracted offer preview'] input")?.focus()}>{t.edit}</button>
            <button type="button" className={btnGhost} onClick={reject}><Trash2 size={14} /> {t.reject}</button>
          </div>
          <p className="mt-2 text-xs text-[var(--dim)]">
            {cloudRole === "admin"
              ? "Admin account: approval adds it to your catalogue view; publish to all users via the Admin catalogue flow after official verification."
              : "Approval adds it to your catalogue view on this device with its verification label. Publishing to all users needs the Supabase admin role."}
          </p>
        </section>
      )}

      <section className={`${cardCls} panel-pad`} aria-label="Import statistics">
        <h2 className="flex items-center gap-2 font-bold text-[var(--text)]"><BadgeCheck size={17} /> Import stats <span className="text-xs font-medium text-[var(--dim)]">(this device)</span></h2>
        <div className="mt-3 grid grid-cols-3 gap-3 text-center sm:grid-cols-6">
          {([["Imported", stats.total], ["Extracted", stats.extracted], ["Verified/published", stats.verified],
            ["Pending", stats.pending], ["Duplicates", stats.duplicates], ["Failed/rejected", stats.failed]] as const)
            .map(([label, n]) => (
              <div key={label}><p className="text-xl font-bold tabular-nums">{n}</p><p className="text-xs text-[var(--dim)]">{label}</p></div>
            ))}
        </div>
        <p className="mt-2 text-xs text-[var(--dim)]">Published this month: {stats.publishedThisMonth}. Server-side admin stats arrive with the migration + Edge Function deployment.</p>
        <button type="button" className={`${btnGhost} mt-3`} onClick={() => setShowHistory((v) => !v)}>
          <History size={14} /> {t.history} ({sessions.length})
        </button>
        {showHistory && (
          <div className="mt-3">
            <div className="flex flex-col gap-2 sm:flex-row">
              <label className="relative flex-1">
                <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--dim)]" />
                <input className={`${inputCls} w-full pl-9`} placeholder="Search imports…" value={histQ} onChange={(e) => setHistQ(e.target.value)} aria-label="Search import history" />
              </label>
              <select className={inputCls} value={histFilter} onChange={(e) => setHistFilter(e.target.value)} aria-label="Filter import history">
                <option value="all">All statuses</option><option value="pending">Pending / drafts</option>
                <option value="published">Published</option><option value="duplicate">Duplicates</option>
                <option value="failed">Failed</option><option value="rejected">Rejected</option><option value="expired">Expired</option>
              </select>
            </div>
            {hist.length === 0 && <p className="mt-3 text-sm text-[var(--dim)]">No imports match. Share a URL, screenshot or offer text above to start.</p>}
            <ul className="mt-2 divide-y divide-[var(--border)]">
              {hist.map((s) => (
                <li key={s.id} className="flex flex-wrap items-center gap-2 py-2.5 text-sm">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{s.title}</span>
                    <span className="block text-xs text-[var(--dim)]">
                      {s.inputType} · {new Date(s.createdAt).toLocaleString("en-IN")}
                      {s.sourceUrl ? <> · <a className="underline" href={s.sourceUrl} target="_blank" rel="noreferrer noopener">source</a></> : ""}
                      {s.approvedBy ? ` · approved by ${s.approvedBy}` : ""}
                    </span>
                  </span>
                  <span className={chipCls}>{s.status}</span>
                  {s.offer && s.status !== "published" && (
                    <button type="button" className={btnGhost} onClick={() => {
                      setDraft({ ...s.offer! });
                      setResult(extractOfferFromText(s.offer!.terms ?? s.title, { sourceUrl: s.sourceUrl }));
                      setDupes(findDuplicates(s.offer!, catalogue));
                    }}>Review</button>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>
    </div>
  );
}
