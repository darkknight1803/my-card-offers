// Offer Assistant — AI Offer Importer chatbot (Krish spec, 2026-12-19).
// Working now without any AI key: deterministic text extraction, URL
// validation + Edge Function fetch attempt with honest fallback, duplicate
// detection, editable preview, approval into the local catalogue view,
// drafts/history. Vision/PDF-AI extraction needs the offer-import Edge
// Function deployed with an AI_API_KEY secret — the UI says so plainly and
// never fakes OCR results. Nothing auto-publishes as verified.
import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle, BadgeCheck, Bot, Camera, Check, ClipboardPaste, FileText, Globe,
  History, ImagePlus, Link2, Loader2, Lock, MessageCircleQuestion, PenLine,
  RefreshCw, Search, Send, ShieldCheck, Sparkles, Trash2, Upload, User, Users, X,
} from "lucide-react";
import {
  NOT_SPECIFIED, compareExtractions, extractOfferFromText, findDuplicates,
  importStats, validateImportUrl, type DuplicateMatch, type ExtractedOffer,
  type ExtractionResult,
} from "../lib/offerImport";
import {
  LS_MODLOGS, LS_PERSONAL, LS_SUBMISSIONS, UNCLEAR_SCREENSHOT_GUIDANCE,
  answerAssistantQuestion, contributionStats, finderOffersFromCommunity,
  findPersonalSaveDuplicates, isOfferExpired, isSelfModeration,
  loadCommunitySubmissions, loadModerationLogs,
  loadPersonalOffers, moderateSubmission, moderationStats, parseAssistantIntent,
  personalOffersFor, personalStats, recheckPersonalOffer, recheckSubmission,
  setManuallyChecked, submissionToRow, submissionTrends, submissionsFor,
  submitterTransition,
  type CommunitySubmission, type ModerationAction, type ModerationLogEntry,
  type PersonalOffer, type UserCardLike,
} from "../lib/communityOffers";
import { emptyOffer } from "../lib/offerImport";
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
  /** Owner identity for private data: cloud user id/email or guest-local. */
  userKey?: string;
  userCards?: UserCardLike[];
  isAdmin?: boolean;
  onApprove: (offer: ExtractedOffer, status: string) => void;
  toast: (m: string) => void;
}
function saveList(key: string, v: unknown[]) {
  try { localStorage.setItem(key, JSON.stringify(v.slice(0, 300))); } catch { /* quota */ }
}
void finderOffersFromCommunity; void submissionToRow;

const L = {
  en: {
    title: "My Card AI — Offer Assistant",
    welcome: "Welcome to My Card AI! Share any bank or merchant offer through a screenshot, website URL, PDF or text. I'll extract the offer details, check eligibility, detect duplicates and help you save it.",
    extractWeb: "Extract from Website", uploadShot: "Upload Screenshot",
    paste: "Paste Offer Details", review: "Import History", personal: "My Personal Offers", community: "Community Submissions", manual: "Add Manually", ask: "Ask about this offer…", savePersonal: "Save to My Personal Offers", submitCommunity: "Submit to Community", privacy: "Personal offers are private to your account. Community submissions are reviewed by authorised moderators before becoming publicly available.", myAiOffers: "My AI Offers", moderation: "Moderation Centre",
    urlPh: "Paste offer webpage URL…", extract: "Extract Offer",
    textPh: "Paste offer text / terms here…", send: "Extract from text",
    drop: "Drag & drop screenshots or a PDF here, or tap to choose",
    history: "Import history", confidence: "Extraction confidence",
    notProof: "Confidence is not proof of authenticity — only an official source verifies an offer.",
    approve: "Approve & Add Offer", draft: "Save as Draft", verifyAgain: "Verify Again",
    edit: "Edit Details", reject: "Reject Offer",
  },
  hi: {
    title: "My Card AI — ऑफ़र असिस्टेंट",
    welcome: "नमस्ते! ऑफ़र वेबपेज, स्क्रीनशॉट, PDF या ऑफ़र टेक्स्ट भेजें। मैं विवरण निकालकर, पात्रता जाँचकर, आपके ऑफ़र कैटलॉग के लिए तैयार करूँगा।",
    extractWeb: "वेबसाइट से निकालें", uploadShot: "स्क्रीनशॉट अपलोड करें",
    paste: "ऑफ़र विवरण पेस्ट करें", review: "आयात इतिहास", personal: "मेरे निजी ऑफ़र", community: "समुदाय सबमिशन", manual: "मैन्युअल जोड़ें", ask: "इस ऑफ़र के बारे में पूछें…", savePersonal: "मेरे निजी ऑफ़र में सहेजें", submitCommunity: "समुदाय को भेजें", privacy: "निजी ऑफ़र केवल आपके खाते के लिए हैं। समुदाय सबमिशन सार्वजनिक होने से पहले अधिकृत मॉडरेटर द्वारा समीक्षित होते हैं।", myAiOffers: "मेरे AI ऑफ़र", moderation: "मॉडरेशन केंद्र",
    urlPh: "ऑफ़र वेबपेज URL पेस्ट करें…", extract: "ऑफ़र निकालें",
    textPh: "ऑफ़र टेक्स्ट / शर्तें यहाँ पेस्ट करें…", send: "टेक्स्ट से निकालें",
    drop: "स्क्रीनशॉट या PDF यहाँ ड्रैग करें, या चुनने के लिए टैप करें",
    history: "आयात इतिहास", confidence: "निष्कर्षण विश्वास",
    notProof: "विश्वास प्रामाणिकता का प्रमाण नहीं है — केवल आधिकारिक स्रोत ही ऑफ़र सत्यापित करता है।",
    approve: "स्वीकृत करें और ऑफ़र जोड़ें", draft: "ड्राफ्ट सहेजें", verifyAgain: "फिर से सत्यापित करें",
    edit: "विवरण बदलें", reject: "ऑफ़र अस्वीकार करें",
  },
};

export default function OfferAssistant({ catalogue, language, cloudRole, userKey = "guest-local", userCards = [], isAdmin = false, onApprove, toast }: Props) {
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
  const [section, setSection] = useState<"chat" | "mine" | "moderation">("chat");
  const [personal, setPersonal] = useState<PersonalOffer[]>(() => loadPersonalOffers());
  const [submissions, setSubmissions] = useState<CommunitySubmission[]>(() => loadCommunitySubmissions());
  const [modLogs, setModLogs] = useState<ModerationLogEntry[]>(() => loadModerationLogs());
  const [question, setQuestion] = useState("");
  const [personalQ, setPersonalQ] = useState("");
  const [pendingDestination, setPendingDestination] = useState(false);
  // Preview destinations are independent: saving personally must not
  // destroy the preview before a community submit (and vice versa).
  // A destination is "done" only for the exact draft snapshot saved;
  // editing the preview re-enables it (duplicate checks still guard).
  const [savedSnapshots, setSavedSnapshots] = useState<{ personal?: string; community?: string }>({});
  const [duplicateConfirmFor, setDuplicateConfirmFor] = useState<string | null>(null);
  const [currentSessionId, setCurrentSessionId] = useState<string | null>(null);
  const [editingPersonalId, setEditingPersonalId] = useState<string | null>(null);
  const moderatorId = isAdmin ? `admin:${userKey}` : userKey; // demo = own identity, never a fake second person
  const [infoDraft, setInfoDraft] = useState<Record<string, string>>({});
  const [reasonDraft, setReasonDraft] = useState<Record<string, string>>({});
  const canModerate = isAdmin || cloudRole === null; // local demo queue when signed out
  useEffect(() => { saveList(LS_PERSONAL, personal); }, [personal]);
  useEffect(() => { saveList(LS_SUBMISSIONS, submissions); }, [submissions]);
  useEffect(() => { saveList(LS_MODLOGS, modLogs); }, [modLogs]);
  const [drag, setDrag] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const idRef = useRef(1);
  const say = (role: Msg["role"], text: string) =>
    setMsgs((m) => [...m.slice(-40), { id: idRef.current++, role, text }]);
  useEffect(() => { saveImportSessions(sessions); }, [sessions]);

  const record = (s: Omit<ImportSession, "id" | "createdAt">) => {
    const sess: ImportSession = { ...s, id: `imp-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, createdAt: new Date().toISOString() };
    setSessions((prev) => [sess, ...prev]);
    return sess;
  };
  /** Move the current import session to its outcome status instead of
   *  recording a second session for the same preview (stats stay 1:1). */
  const updateSession = (id: string | null, status: string, note?: string) => {
    if (!id) return;
    setSessions((prev) => prev.map((x) => x.id === id
      ? { ...x, status, ...(note ? { note } : {}) } : x));
  };
  const resetPreviewState = () => {
    setSavedSnapshots({}); setDuplicateConfirmFor(null); setPendingDestination(false);
  };
  const closePreview = () => {
    setDraft(null); setResult(null); setDupes([]); resetPreviewState();
    setCurrentSessionId(null); setEditingPersonalId(null);
  };
  const draftSnapshot = draft ? JSON.stringify(draft) : "";
  const personalSaved = !!draft && savedSnapshots.personal === draftSnapshot;
  const communitySaved = !!draft && savedSnapshots.community === draftSnapshot;
  const present = (res: ExtractionResult, inputType: ImportSession["inputType"]) => {
    setResult(res); setDraft({ ...res.offer }); resetPreviewState(); setEditingPersonalId(null);
    const d = findPersonalSaveDuplicates(res.offer, catalogue, personal, userKey);
    setDupes(d);
    const sess = record({
      inputType, status: d.length ? "duplicate" : res.status,
      title: res.offer.title ?? "Untitled offer", sourceUrl: res.offer.sourceUrl,
      offer: res.offer, confidence: res.confidence,
      duplicateOf: d[0]?.id ?? null, approvedBy: null,
      note: res.warnings.join(" "),
    });
    setCurrentSessionId(sess.id);
    say("assistant",
      `I extracted ${res.offer.title ?? "an offer"}${res.offer.bank ? ` (${res.offer.bank})` : ""}. `
      + `Status: ${res.status}. Source: ${res.sourceTier}. `
      + (res.missing.length ? `Still not specified: ${res.missing.join(", ")}. ` : "")
      + (d.length ? `⚠️ Possible duplicate of "${d[0].title}" (${d[0].source === "personal" ? "your personal offers" : "catalogue"}, ${Math.round(d[0].score * 100)}% match${d[0].diffs.length ? `; differs: ${d[0].diffs.join("; ")}` : ""}). Saving a personal copy will ask you to confirm first — I won't overwrite anything without your approval. ` : "")
      + ((inputType === "image" || inputType === "pdf") && res.confidence < 0.55
        ? `${UNCLEAR_SCREENSHOT_GUIDANCE} ` : "")
      + "Review the editable preview below, then save privately and/or submit to the community (both are possible from the same preview), save as draft, or reject. Nothing is published as verified automatically.");
  };

  const fromText = (raw: string, sourceUrl?: string | null) => {
    if (!raw.trim()) { say("assistant", "Paste some offer text first — or share a URL or screenshot."); return; }
    setBusy("Extracting offer details…");
    setTimeout(() => { setBusy(""); present(extractOfferFromText(raw, { sourceUrl }), "text"); }, 250);
  };

  const fromUrl = async () => {
    const v = validateImportUrl(url);
    if (!v.ok || !v.url) {
      // A rejected URL is still an import attempt: record it as failed so
      // Import stats / history increment instead of silently swallowing it.
      // The raw invalid URL is kept only as a title, never as a link.
      if (url.trim()) record({ inputType: "url", status: "failed", title: `Invalid URL: ${url.trim().slice(0, 80)}`, sourceUrl: null, offer: null, confidence: 0, duplicateOf: null, approvedBy: null, note: v.reason ?? "Invalid URL" });
      say("assistant", `That URL can't be fetched: ${v.reason} This attempt is recorded in Import history as failed.`);
      return;
    }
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
      + "I won't fake OCR results. Meanwhile, paste the offer text below and I'll extract everything deterministically — or complete the preview manually after pasting the headline terms. "
      + UNCLEAR_SCREENSHOT_GUIDANCE);
  };

  const verificationOf = () => result?.status === "expired" ? "expired" as const
    : result?.sourceTier.startsWith("official") ? "partially-verified" as const
    : "pending-verification" as const;
  const savePersonal = (force = false) => {
    if (!draft) return;
    if (!draft.title || !draft.merchant) { toast("Add at least a title and merchant before saving"); return; }
    if (personalSaved) { toast("Already saved to My Personal Offers from this preview"); return; }
    // Fresh duplicate check at save time (the preview may have been
    // edited): catalogue AND own personal offers. A match blocks the
    // first save and needs explicit confirmation — never a silent copy.
    const d = findPersonalSaveDuplicates(draft, catalogue, personal, userKey,
      { excludePersonalId: editingPersonalId });
    setDupes(d);
    if (d.length && !force && duplicateConfirmFor !== draftSnapshot) {
      setDuplicateConfirmFor(draftSnapshot);
      say("assistant",
        `⚠️ Not saved yet — this looks like a duplicate of "${d[0].title}" (${d[0].source === "personal" ? "already in your personal offers" : "already in the catalogue"}, ${Math.round(d[0].score * 100)}% match${d[0].diffs.length ? `; differs: ${d[0].diffs.join("; ")}` : ""}). `
        + "Tap “Save personal copy anyway” in the preview to confirm, edit the details, or close the preview. Nothing was overwritten.");
      document.getElementById("oa-manual-form")?.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    const now = new Date().toISOString();
    setPersonal((prev) => [{
      id: `po-${Date.now()}`, ownerKey: userKey, offer: draft,
      verificationStatus: verificationOf(), manuallyChecked: false,
      sourceSessionId: currentSessionId ?? sessions[0]?.id ?? null, createdAt: now, updatedAt: now,
    }, ...prev]);
    setSavedSnapshots((prev) => ({ ...prev, personal: draftSnapshot }));
    setDuplicateConfirmFor(null); setPendingDestination(false);
    updateSession(currentSessionId, "saved-personal", "Saved to My Personal Offers (private)");
    say("assistant", "Saved to My Personal Offers — private to your account, with its verification label. It will not appear in anyone else's account or the public catalogue. Unverified personal offers join Best Card Finder only if you opt in there, and never as guaranteed savings."
      + (communitySaved ? "" : " The preview stays open — you can still submit this same offer to the Community, or close the preview."));
  };
  const submitCommunity = () => {
    if (!draft) return;
    if (!draft.title || !draft.merchant) { toast("Add at least a title and merchant before submitting"); return; }
    if (communitySaved) { toast("Already submitted to the Community from this preview"); return; }
    const now = new Date().toISOString();
    const catalogueDupes = findDuplicates(draft, catalogue);
    const isDupe = catalogueDupes.length > 0 && catalogueDupes[0].score >= 0.75;
    setSubmissions((prev) => [{
      id: `cs-${Date.now()}`, submittedBy: userKey, offer: draft,
      verificationStatus: verificationOf(),
      status: isDupe ? "duplicate" : "submitted",
      duplicateOf: catalogueDupes[0]?.id ?? null, duplicateDiffs: catalogueDupes[0]?.diffs ?? [],
      reviewReason: isDupe ? "Matches an existing catalogue offer — submit as an update with changed terms, or save a personal copy." : null,
      reviewedBy: null, infoRequest: null, infoResponse: null,
      sourceSessionId: currentSessionId ?? sessions[0]?.id ?? null,
      sourceFiles: files.map((f) => f.name),
      createdAt: now, updatedAt: now,
    }, ...prev]);
    setSavedSnapshots((prev) => ({ ...prev, community: draftSnapshot }));
    setPendingDestination(false);
    updateSession(currentSessionId, isDupe ? "duplicate" : "submitted-community",
      isDupe ? "Marked duplicate of an existing catalogue offer" : "Submitted to the Community for moderation");
    say("assistant", (isDupe
      ? "This looks like a duplicate of an existing catalogue offer, so it is marked Duplicate instead of entering moderation. Save a personal copy, or edit the changed terms and submit as a possible update — the existing offer is never overwritten automatically."
      : "Submitted to the community for review. It will appear in the shared catalogue only after a moderator approves it — submissions never publish directly. Track progress under Community Submissions.")
      + (personalSaved ? "" : " The preview stays open — you can still save this same offer to My Personal Offers, or close the preview."));
  };
  const askQuestion = () => {
    if (!question.trim()) return;
    const q = question.trim();
    say("user", q);
    setQuestion("");
    const intent = parseAssistantIntent(q);
    // Chat actions actually act (never claim success without doing it):
    // "Add to community" submits, "save privately" saves, bare "Save this
    // offer" asks for the destination with tappable choices.
    if (intent === "submit-community" && draft) {
      if (!draft.title || !draft.merchant) {
        say("assistant", "Before I submit it, add at least a title and merchant in the preview below — then say “Add to community” again.");
        return;
      }
      submitCommunity();
      return;
    }
    if (intent === "save-personal" && draft) {
      if (!draft.title || !draft.merchant) {
        say("assistant", "Before I save it, add at least a title and merchant in the preview below — then say “Save privately” again.");
        return;
      }
      savePersonal();
      return;
    }
    setPendingDestination(intent === "save" && !!draft);
    say("assistant", answerAssistantQuestion(q, { draft, catalogue, personal, ownerKey: userKey, userCards }));
  };
  const recheckPersonal = (x: PersonalOffer) => {
    const { personal: next, result } = recheckPersonalOffer(x);
    setPersonal((prev) => prev.map((y) => y.id === x.id ? next : y));
    toast(`Rechecked: ${result.label}. ${result.notes.join(" ")}`);
  };
  const recheckSub = (x: CommunitySubmission) => {
    const { submission: next, result } = recheckSubmission(x);
    setSubmissions((prev) => prev.map((y) => y.id === x.id ? next : y));
    toast(`Rechecked: ${result.label} (source: ${result.sourceTier}). ${result.notes.join(" ")}`);
  };
  const manualAdd = () => {
    const o = emptyOffer();
    setDraft(o); resetPreviewState(); setCurrentSessionId(null); setEditingPersonalId(null);
    setResult({ offer: o, fieldConfidence: {}, confidence: 0, missing: ["title", "bank", "merchant", "cardType", "endDate", "benefit value"],
      warnings: ["Manual entry — unverified until checked against an official source."], status: "needs-review", sourceTier: "unknown", sanitisedText: "" });
    setDupes([]);
    say("assistant", "Manual entry: fill the preview (bank/merchant/SMS/email/targeted offers welcome), then save privately or submit to the community. Leave unknown fields blank — they stay “Not specified”.");
    // The preview form renders below the chat — bring it into view and
    // focus its first field instead of leaving the user at the top.
    window.setTimeout(() => {
      const form = document.getElementById("oa-manual-form");
      form?.scrollIntoView({ behavior: "smooth", block: "start" });
      form?.querySelector<HTMLInputElement>("input")?.focus({ preventScroll: true });
    }, 80);
  };
  const applyModeration = (sub: CommunitySubmission, action: ModerationAction) => {
    // Demo/guest moderation uses the user's own identity, so approving
    // your own submission is blocked exactly as in production.
    const res = moderateSubmission(sub, action, moderatorId, { reason: reasonDraft[sub.id], editedOffer: draft ?? undefined });
    if (!res.ok) { toast(res.error ?? "Moderation action refused"); return; }
    setSubmissions((prev) => prev.map((x) => x.id === sub.id ? res.submission : x));
    if (res.log) setModLogs((prev) => [res.log!, ...prev]);
    // Keep import stats in step, unless the same preview was also saved
    // personally (that outcome must not be relabelled failed/rejected).
    const sess = sessions.find((x) => x.id === res.submission.sourceSessionId);
    if (sess && sess.status !== "saved-personal") {
      if (res.submission.status === "approved") updateSession(sess.id, "published", "Approved by moderator — in the shared catalogue");
      else if (res.submission.status === "rejected") updateSession(sess.id, "rejected", "Rejected in moderation");
      else if (res.submission.status === "duplicate") updateSession(sess.id, "duplicate", "Flagged duplicate in moderation");
    }
    if (res.submission.status === "approved") {
      onApprove(res.submission.offer, res.submission.verificationStatus);
      toast("Approved — added to the shared catalogue view with its verification label");
    } else toast(`Submission ${res.submission.status}`);
  };
  const applySubmitter = (sub: CommunitySubmission, action: "withdraw" | "respond-info") => {
    const res = submitterTransition(sub, action, userKey, { response: infoDraft[sub.id] });
    if (!res.ok) { toast(res.error ?? "Action refused"); return; }
    setSubmissions((prev) => prev.map((x) => x.id === sub.id ? res.submission : x));
    if (res.log) setModLogs((prev) => [res.log!, ...prev]);
    toast(action === "withdraw" ? "Submission withdrawn" : "Response sent — back in the moderation queue");
  };
  const saveDraft = () => {
    if (!draft) return;
    if (currentSessionId) updateSession(currentSessionId, "draft", "Saved as draft — not public, not verified");
    else record({ inputType: "text", status: "draft", title: draft.title ?? "Draft offer", sourceUrl: draft.sourceUrl, offer: draft, confidence: result?.confidence ?? 0, duplicateOf: dupes[0]?.id ?? null, approvedBy: null, note: "Saved as draft — not public, not verified" });
    say("assistant", "Saved as a draft. Drafts never appear as verified public offers. Find it under Review Pending Offers.");
    closePreview();
  };
  const reject = () => {
    if (currentSessionId) updateSession(currentSessionId, "rejected", "Rejected by you");
    else record({ inputType: "text", status: "rejected", title: draft?.title ?? "Rejected offer", sourceUrl: draft?.sourceUrl ?? null, offer: draft, confidence: result?.confidence ?? 0, duplicateOf: null, approvedBy: null, note: "Rejected by you" });
    say("assistant", "Rejected. It's kept in import history for audit, and nothing was added to the catalogue.");
    closePreview();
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
  const hist = [...new Map(sessions.map((x) => [x.id, x] as const)).values()].filter((s) =>
    (histFilter === "all" || s.status === histFilter || (histFilter === "pending" && ["extracted", "pending-verification", "needs-review", "partially-verified", "draft", "duplicate"].includes(s.status)))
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
    <div className="min-w-0 space-y-5 rounded-[28px] bg-[var(--bg)] p-3 font-[Inter,system-ui,sans-serif] text-[var(--text)] min-[480px]:p-5">
      <header className="oa-header page-header flex flex-wrap items-center gap-2 rounded-[24px] bg-[linear-gradient(135deg,#4338CA,#7C3AED)] p-4 shadow-[0_16px_36px_-18px_rgba(67,56,202,0.8)] min-[480px]:p-5">
        <div className="oa-header-text w-full min-w-0 flex flex-wrap items-center gap-2">
          <h1 className="page-title flex w-full min-w-0 items-center gap-2 font-['Plus_Jakarta_Sans',Inter,system-ui,sans-serif] font-extrabold tracking-tight text-white"><Bot size={28} className="shrink-0" /> <span className="min-w-0">{t.title}</span></h1>
          <p className="oa-subtitle mt-1 w-full text-sm font-medium leading-relaxed text-white/85">
            URL, screenshot, PDF or pasted text → extraction → duplicate check → save privately or
            submit to the community. Unverified offers are never auto-published.
          </p>
        </div>
      </header>

      <div className="flex flex-wrap gap-2" role="group" aria-label="Quick actions">
        <button type="button" className={`${chipCls} min-h-11 border border-[var(--border-strong)] bg-[var(--surface)] px-4`} onClick={() => { const el = document.getElementById("oa-url"); el?.scrollIntoView({ behavior: "smooth", block: "center" }); el?.focus({ preventScroll: true }); }}><Globe size={14} /> {t.extractWeb}</button>
        <button type="button" className={`${chipCls} min-h-11 border border-[var(--border-strong)] bg-[var(--surface)] px-4`} onClick={() => fileRef.current?.click()}><ImagePlus size={14} /> {t.uploadShot}</button>
        <button type="button" className={`${chipCls} min-h-11 border border-[var(--border-strong)] bg-[var(--surface)] px-4`} onClick={() => { const el = document.getElementById("oa-text"); el?.scrollIntoView({ behavior: "smooth", block: "center" }); el?.focus({ preventScroll: true }); }}><ClipboardPaste size={14} /> {t.paste}</button>
        <button type="button" className={`${chipCls} min-h-11 border border-[var(--border-strong)] bg-[var(--surface)] px-4`} onClick={manualAdd}><PenLine size={14} /> {t.manual}</button>
        <button type="button" className={`${chipCls} min-h-11 border border-[var(--border-strong)] bg-[var(--surface)] px-4`} onClick={() => { setShowHistory(true); setHistFilter("all"); window.setTimeout(() => document.getElementById("oa-import-stats")?.scrollIntoView({ behavior: "smooth", block: "start" }), 60); }}><History size={14} /> {t.review} ({sessions.length})</button>
      </div>

      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Offer Assistant sections">
        {([["chat", language === "hi" ? "आयात / चैट" : "Import / Chat"], ["mine", t.myAiOffers], ...(canModerate ? [["moderation", t.moderation] as const] : [])] as const).map(([key, label]) => (
          <button key={key} type="button" role="tab" aria-selected={section === key}
            className={`oa-section-tab inline-flex min-h-11 flex-1 basis-[calc(50%-0.25rem)] items-center justify-center rounded-full border px-4 text-xs font-semibold min-[560px]:basis-auto ${section === key ? "oa-section-tab-active border-transparent bg-[linear-gradient(135deg,#4338CA,#7C3AED)] text-white ring-2 ring-inset ring-white/40" : "border-[var(--border-strong)] bg-[var(--surface)] text-[var(--accent)] hover:text-[var(--text)]"}`}
            onClick={() => setSection(key)}>{label}</button>
        ))}
      </div>
      {section === "chat" && (<>
      <section className={`${cardCls} panel-pad`} aria-label="Offer Assistant chat"
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); void addFiles(e.dataTransfer.files); }}>
        <div className="max-h-[46vh] space-y-3 overflow-y-auto pr-1" aria-live="polite">
          {msgs.map((m) => (
            <div key={m.id} className={`flex gap-2 ${m.role === "user" ? "anim-chat-user flex-row-reverse" : "anim-chat-assistant"}`}>
              <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[var(--border)]">
                {m.role === "assistant" ? <Bot size={16} /> : <User size={16} />}
              </span>
              <p className={`max-w-[85%] rounded-[24px] px-3.5 py-2.5 text-sm leading-relaxed ${m.role === "user" ? "bg-[linear-gradient(135deg,#4338CA,#7C3AED)] text-white" : "bg-[var(--surface2)] text-[var(--text)]"}`}>{m.text}</p>
            </div>
          ))}
          {busy && <p className="anim-chat-assistant flex items-center gap-2 text-sm text-[var(--dim)]"><Loader2 size={16} className="animate-spin" /> {busy} <span className="typing-dots" aria-hidden><span /><span /><span /></span></p>}
          {pendingDestination && draft && (
            <div className="flex flex-wrap gap-2 pl-9" role="group" aria-label="Save destination">
              <button type="button" className={btnPrimary} disabled={personalSaved} onClick={() => savePersonal()}>
                <Lock size={14} /> {personalSaved ? "Saved to My Personal Offers ✓" : t.savePersonal}</button>
              <button type="button" className={btnGhost} disabled={communitySaved} onClick={submitCommunity}>
                <Users size={14} /> {communitySaved ? "Submitted to Community ✓" : t.submitCommunity}</button>
            </div>
          )}
        </div>

        <div className={`mt-4 rounded-[24px] border border-dashed p-4 text-center text-sm text-[var(--dim)] ${drag ? "border-[var(--accent)]" : "border-[var(--border)]"}`}>
          <Upload size={18} className="mx-auto mb-1" /> {t.drop}
          <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp,application/pdf" capture="environment" multiple className="sr-only"
            aria-label="Upload offer screenshots or PDF"
            onChange={(e) => { if (e.target.files) void addFiles(e.target.files); e.target.value = ""; }} />
          {files.length > 0 && (
            <div className="mt-3 flex flex-wrap justify-center gap-2">
              {files.map((f, i) => (
                <span key={`${f.name}-${i}`} className="relative">
                  {f.type.startsWith("image/")
                    ? <img src={URL.createObjectURL(f)} alt={f.name} className="h-16 w-16 rounded-[20px] object-cover" />
                    : <span className="flex h-16 w-16 items-center justify-center rounded-[20px] bg-[var(--surface2)]"><FileText size={24} /></span>}
                  <button type="button" aria-label={`Remove ${f.name}`}
                    className="absolute -right-1.5 -top-1.5 flex min-h-6 min-w-6 items-center justify-center rounded-full bg-[#FF6B5E] p-0.5 text-[#131A3A]"
                    onClick={() => setFiles((prev) => prev.filter((_, j) => j !== i))}><X size={14} /></button>
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          <label className="sr-only" htmlFor="oa-url">Offer webpage URL</label>
          <input id="oa-url" className={`${inputCls} min-w-0 flex-1`} placeholder={t.urlPh} value={url}
            onChange={(e) => setUrl(e.target.value)} inputMode="url" />
          <button type="button" className={btnPrimary} disabled={!!busy} onClick={() => void fromUrl()}>
            <Link2 size={16} /> {t.extract}
          </button>
        </div>
        <label className="sr-only" htmlFor="oa-text">Paste offer details</label>
        <textarea id="oa-text" className={`${inputCls} mt-2 min-h-24 w-full`} placeholder={t.textPh}
          value={text} onChange={(e) => setText(e.target.value)} />
        <button type="button" className={`${btnPrimary} mt-2`} disabled={!!busy}
          onClick={() => { say("user", text.slice(0, 160) + (text.length > 160 ? "…" : "")); fromText(text, sessionStorage.getItem("mco-import-source-url")); }}>
          <Send size={16} /> {t.send}
        </button>
        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          <label className="sr-only" htmlFor="oa-ask">{t.ask}</label>
          <input id="oa-ask" className={`${inputCls} min-w-0 flex-1`} placeholder={t.ask} value={question}
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") askQuestion(); }} />
          <button type="button" className={btnGhost} onClick={askQuestion}>
            <MessageCircleQuestion size={16} /> Ask
          </button>
          <button type="button" className={btnGhost} onClick={() => fileRef.current?.click()}>
            <Camera size={16} /> Camera / gallery
          </button>
        </div>
      </section>

      {draft && result && (
        <section id="oa-manual-form" className={`${cardCls} panel-pad anim-section scroll-mt-28`} aria-label="Extracted offer preview">
          <h2 className="flex flex-wrap items-center gap-2 font-bold text-[var(--text)]">
            <Sparkles size={18} /> Offer preview — edit before approving
            <span className="brand-discount-badge rounded-full px-2 py-0.5 text-xs font-bold">{result.status}</span>
            <span className="text-xs font-medium text-[var(--dim)]">{result.sourceTier}</span>
          </h2>
          <p className="mt-1 text-sm text-[var(--dim)]">
            {t.confidence}: {Math.round(result.confidence * 100)}%. {t.notProof}
          </p>
          {result.warnings.map((w) => (
            <p key={w} className="mt-1.5 flex gap-1.5 text-sm text-[var(--warn)]"><AlertTriangle size={16} className="mt-0.5 shrink-0" /> {w}</p>
          ))}
          {dupes.length > 0 && (
            <div className="mt-3 rounded-[20px] border border-[var(--border-strong)] bg-[var(--surface2)] p-3 text-sm text-[var(--text)]" role="alert">
              <p className="font-semibold">Possible duplicate{dupes.length > 1 ? "s" : ""}:</p>
              {dupes.map((d) => <p key={`${d.source}-${d.id}`} className="text-[var(--dim)]">• {d.title} — {d.source === "personal" ? "your personal offers" : "catalogue"}, {Math.round(d.score * 100)}% match{d.diffs.length ? `; differs: ${d.diffs.join("; ")}` : ""}</p>)}
              <p className="mt-1 text-[var(--dim)]">Saving a personal copy is blocked until you confirm below; the existing offer and its history are preserved either way.</p>
              {duplicateConfirmFor === draftSnapshot && !personalSaved && (
                <div className="mt-2 flex flex-wrap gap-2">
                  <button type="button" className={btnPrimary} onClick={() => savePersonal(true)}>
                    Save personal copy anyway</button>
                  <button type="button" className={btnGhost} onClick={() => setDuplicateConfirmFor(null)}>
                    Cancel — keep editing</button>
                </div>
              )}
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
            <button type="button" className={btnPrimary} disabled={personalSaved} onClick={() => savePersonal()}><Lock size={16} /> {personalSaved ? "Saved to My Personal Offers ✓" : t.savePersonal}</button>
            <button type="button" className={btnPrimary} disabled={communitySaved} onClick={submitCommunity}><Users size={16} /> {communitySaved ? "Submitted to Community ✓" : t.submitCommunity}</button>
            <button type="button" className={btnGhost} onClick={closePreview}>Done — close preview</button>
            <button type="button" className={btnGhost} onClick={saveDraft}>{t.draft}</button>
            <button type="button" className={btnGhost} disabled={!!busy} onClick={() => void verifyAgain()}><RefreshCw size={14} /> {t.verifyAgain}</button>
            <button type="button" className={btnGhost} onClick={reject}><Trash2 size={14} /> {t.reject}</button>
          </div>
          <p className="mt-2 flex gap-1.5 text-xs text-[var(--dim)]"><Lock size={14} className="mt-0.5 shrink-0" /> {t.privacy}</p>
        </section>
      )}


      </>)}
      {section === "mine" && (() => {
        const ps = personalStats(personal, userKey);
        const cs = contributionStats(submissions, userKey);
        const mine = personalOffersFor(personal, userKey)
          .filter((x) => !personalQ || `${x.offer.title ?? ""} ${x.offer.merchant ?? ""} ${x.offer.bank ?? ""}`.toLowerCase().includes(personalQ.toLowerCase()));
        const mySubs = submissionsFor(submissions, userKey);
        return (
          <section className={`${cardCls} panel-pad`} aria-label="My AI Offers">
            <h2 className="font-bold text-[var(--text)]">{t.myAiOffers}</h2>
            <p className="mt-1 text-sm text-[var(--dim)]">{t.privacy} Stored on this device under your account key until the Supabase migration is run.</p>
            <div className="mt-3 grid grid-cols-1 gap-3 text-center min-[400px]:grid-cols-2 sm:grid-cols-4">
              {([["Personal offers", ps.total], ["Verified", ps.verified], ["Unverified", ps.unverified], ["Expired", ps.expired]] as const)
                .map(([label, n]) => <div key={label} className="rounded-[16px] bg-[var(--surface2)] px-2 py-3"><p className="text-xl font-bold tabular-nums text-[var(--text)]">{n}</p><p className="text-xs font-semibold text-[var(--dim)]">{label}</p></div>)}
            </div>
            <h3 className="mt-5 font-semibold">{t.personal}</h3>
            <input className={`${inputCls} mt-2 w-full`} placeholder="Search personal offers…" value={personalQ}
              onChange={(e) => setPersonalQ(e.target.value)} aria-label="Search personal offers" />
            {mine.length === 0 && <p className="mt-2 text-sm text-[var(--dim)]">No personal offers yet — extract one in chat or add manually.</p>}
            <ul className="mt-2 divide-y divide-[var(--border)]">
              {mine.map((x) => (
                <li key={x.id} className="py-3 text-sm">
                  <p className="font-medium">{x.offer.title ?? "Untitled"} <span className={chipCls}>{x.verificationStatus}</span>
                    {isOfferExpired(x.offer) && <span className={chipCls}>Expired</span>}
                    {x.manuallyChecked && <span className={chipCls}>manually checked</span>}</p>
                  <p className="text-xs text-[var(--dim)]">{x.offer.merchant ?? "—"} · {x.offer.bank ?? "—"} · valid till {x.offer.endDate ?? "not specified"}
                    {x.offer.sourceUrl ? <> · <a className="underline" href={x.offer.sourceUrl} target="_blank" rel="noreferrer">source</a></> : ""}</p>
                  <div className="mt-1.5 flex flex-wrap gap-2">
                    <button type="button" className={btnGhost} onClick={() => {
                      setSection("chat"); setDraft({ ...x.offer }); resetPreviewState();
                      setEditingPersonalId(x.id); setCurrentSessionId(null);
                      setDupes(findPersonalSaveDuplicates(x.offer, catalogue, personal, userKey, { excludePersonalId: x.id }));
                      setResult({ offer: x.offer, fieldConfidence: {}, confidence: 0, missing: [], warnings: ["Editing a personal offer — saving creates an updated copy; delete the old one if you don't want both."], status: x.verificationStatus, sourceTier: "unknown", sanitisedText: x.offer.terms ?? "" });
                    }}>Edit</button>
                    <button type="button" className={btnGhost} onClick={() => recheckPersonal(x)}>
                      <RefreshCw size={14} /> Recheck validity</button>
                    <button type="button" className={btnGhost} onClick={() => setPersonal((prev) => prev.map((y) => y.id === x.id ? setManuallyChecked(y, !y.manuallyChecked) : y))}>
                      {x.manuallyChecked ? "Unmark checked" : "Mark manually checked"}</button>
                    <button type="button" className={btnGhost} onClick={() => setPersonal((prev) => prev.filter((y) => y.id !== x.id))}>
                      <Trash2 size={14} /> Delete</button>
                  </div>
                  <p className="mt-1 text-xs text-[var(--dim)]">Manual check never changes official verification status.</p>
                </li>
              ))}
            </ul>
            <h3 className="mt-5 font-semibold">{t.community} ({cs.total})</h3>
            <p className="text-xs text-[var(--dim)]">Pending {cs.pending} · Approved {cs.approved} · Rejected {cs.rejected} · Needs info {cs.needsInfo} · Duplicate {cs.duplicate} · Withdrawn {cs.withdrawn}</p>
            {mySubs.length === 0 && <p className="mt-2 text-sm text-[var(--dim)]">No community submissions yet.</p>}
            <ul className="mt-2 divide-y divide-[var(--border)]">
              {mySubs.map((x) => (
                <li key={x.id} className="py-3 text-sm">
                  <p className="font-medium">{x.offer.title ?? "Untitled"} <span className={chipCls}>{x.status}</span> <span className={chipCls}>{x.verificationStatus}</span>
                    {isOfferExpired(x.offer) && <span className={chipCls}>Expired</span>}</p>
                  <p className="text-xs text-[var(--dim)]">Submitted {new Date(x.createdAt).toLocaleString("en-IN")}
                    {x.reviewReason ? ` · Moderator: ${x.reviewReason}` : ""}
                    {x.infoRequest ? ` · Info requested: ${x.infoRequest}` : ""}</p>
                  {x.status === "needs-more-info" && (
                    <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                      <input className={`${inputCls} min-w-0 flex-1`} placeholder="Your response to the moderator…"
                        value={infoDraft[x.id] ?? ""} onChange={(e) => setInfoDraft({ ...infoDraft, [x.id]: e.target.value })}
                        aria-label="Response to moderator" />
                      <button type="button" className={btnPrimary} onClick={() => applySubmitter(x, "respond-info")}>Send response</button>
                    </div>
                  )}
                  <div className="mt-2 flex flex-wrap gap-2">
                    <button type="button" className={btnGhost} onClick={() => recheckSub(x)}>
                      <RefreshCw size={14} /> Recheck validity</button>
                    {["submitted", "under-review", "needs-more-info"].includes(x.status) && (
                      <button type="button" className={btnGhost} onClick={() => applySubmitter(x, "withdraw")}>Withdraw</button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        );
      })()}
      {section === "moderation" && canModerate && (() => {
        const ms = moderationStats(submissions);
        const queue = submissions.filter((x) => ["submitted", "under-review", "needs-more-info"].includes(x.status));
        return (
          <section className={`${cardCls} panel-pad`} aria-label="Moderation Centre">
            <h2 className="flex items-center gap-2 font-bold text-[var(--text)]"><ShieldCheck size={18} /> {t.moderation}</h2>
            <p className="mt-1 text-sm text-[var(--dim)]">
              {isAdmin ? "Admin moderation queue (this device until the Supabase migration + RLS are live)."
                : "Local demo queue — on this device only, not real community moderation. Signed-in non-admin users never see this; production moderation is moderator-only via RLS."}
              {" "}You cannot approve your own submission.
            </p>
            <div className="mt-3 grid grid-cols-2 gap-3 text-center min-[480px]:grid-cols-4 sm:grid-cols-7">
              {([["Total", ms.total], ["Pending", ms.pending], ["Needs info", ms.needsInfo], ["Approved", ms.approved], ["Rejected", ms.rejected], ["Duplicates", ms.duplicate], ["Withdrawn", ms.withdrawn]] as const)
                .map(([label, n]) => <div key={label} className="rounded-[16px] bg-[var(--surface2)] px-2 py-3"><p className="text-xl font-bold tabular-nums text-[var(--text)]">{n}</p><p className="text-xs font-semibold text-[var(--dim)]">{label}</p></div>)}
            </div>
            {(() => {
              const trends = submissionTrends(submissions, 14);
              const max = Math.max(1, ...trends.map((d) => d.total));
              return (
                <div className="mt-4" aria-label="Submission trends, last 14 days">
                  <h3 className="font-semibold">Submission trends <span className="text-xs font-medium text-[var(--dim)]">(created per day, last 14 days, by current status — this device)</span></h3>
                  <ul className="mt-2 space-y-1">
                    {trends.map((d) => (
                      <li key={d.date} className="flex items-center gap-2 text-xs">
                        <span className="w-20 shrink-0 tabular-nums text-[var(--dim)]">{d.date.slice(5)}</span>
                        <span className="h-3 rounded-full bg-[linear-gradient(90deg,#4338CA,#7C3AED)]" style={{ width: `${Math.round((d.total / max) * 45)}%`, minWidth: d.total ? 6 : 0 }} />
                        <span className="tabular-nums font-semibold">{d.total}</span>
                        <span className="text-[var(--dim)]">
                          {Object.entries(d.byStatus).filter(([, n]) => n > 0)
                            .map(([k, n]) => `${k.replace(/-/g, " ")} ${n}`).join(" · ")}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })()}
            {queue.length === 0 && <p className="mt-3 text-sm text-[var(--dim)]">Queue is empty — no submissions awaiting review.</p>}
            <ul className="mt-2 divide-y divide-[var(--border)]">
              {queue.map((x) => (
                <li key={x.id} className="py-3 text-sm">
                  <p className="font-medium">{x.offer.title ?? "Untitled"} <span className={chipCls}>{x.status}</span> <span className={chipCls}>{x.verificationStatus}</span>
                    {x.demo && <span className={chipCls}>demo</span>}</p>
                  <p className="text-xs text-[var(--dim)]">Submitter: {x.submittedBy} · submitted {new Date(x.createdAt).toLocaleString("en-IN")} · {x.offer.merchant ?? "—"} · {x.offer.bank ?? "—"} · valid till {x.offer.endDate ?? "not specified"}
                    {isOfferExpired(x.offer) ? " · Expired" : ""}
                    {x.offer.sourceUrl ? <> · source: <a className="underline" href={x.offer.sourceUrl} target="_blank" rel="noreferrer">{x.offer.sourceName ?? x.offer.sourceUrl}</a></> : " · no source URL"}
                    {x.sourceSessionId ? ` · import session ${x.sourceSessionId}` : ""}
                    {x.duplicateOf ? ` · duplicate match ${x.duplicateOf}${x.duplicateDiffs.length ? ` (${x.duplicateDiffs.join("; ")})` : ""}` : ""}</p>
                  <p className="mt-1 text-xs text-[var(--dim)]">
                    Uploaded screenshots/files: {x.sourceFiles?.length
                      ? `${x.sourceFiles.join(", ")} (references only — files stay in the submitter's private storage until the migration + bucket policies are live)`
                      : "none attached"}
                    {" · "}Missing information: {[
                      !x.offer.bank && "bank", !x.offer.merchant && "merchant",
                      !x.offer.cardType && "card type", !x.offer.endDate && "end date",
                      x.offer.discountPercent === null && x.offer.discountFlat === null
                        && x.offer.cashbackPercent === null && x.offer.cashbackAmount === null && "benefit value",
                      x.offer.minSpend === null && "minimum spend",
                      !x.offer.sourceUrl && "source URL",
                    ].filter(Boolean).join(", ") || "none of the key fields"}
                  </p>
                  {isSelfModeration(x, moderatorId) && (
                    <p className="mt-1 flex gap-1.5 text-xs text-[var(--warn)]"><AlertTriangle size={14} className="mt-0.5 shrink-0" />
                      Your own submission — approval is blocked{isAdmin ? "" : " in the demo queue too"}; an independent moderator must review it.</p>
                  )}
                  {x.offer.terms && <p className="mt-1 line-clamp-3 text-xs text-[var(--dim)]">{x.offer.terms}</p>}
                  {x.infoResponse && <p className="mt-1 text-xs">Submitter response: {x.infoResponse}</p>}
                  <input className={`${inputCls} mt-2 w-full`} placeholder="Reason (required for reject / request info)…"
                    value={reasonDraft[x.id] ?? ""} onChange={(e) => setReasonDraft({ ...reasonDraft, [x.id]: e.target.value })}
                    aria-label="Moderation reason" />
                  <div className="mt-2 flex flex-wrap gap-2">
                    <button type="button" className={btnGhost} onClick={() => applyModeration(x, "start-review")}>Start review</button>
                    <button type="button" className={btnPrimary} disabled={isSelfModeration(x, moderatorId)} onClick={() => applyModeration(x, "approve")}><Check size={14} /> Approve</button>
                    <button type="button" className={btnGhost} disabled={isSelfModeration(x, moderatorId)} onClick={() => applyModeration(x, "edit-approve")}>Edit &amp; approve (uses preview edits)</button>
                    <button type="button" className={btnGhost} onClick={() => applyModeration(x, "request-info")}>Request info</button>
                    <button type="button" className={btnGhost} onClick={() => applyModeration(x, "mark-for-verification")}>Mark for verification</button>
                    <button type="button" className={btnGhost} onClick={() => recheckSub(x)}><RefreshCw size={14} /> Recheck validity</button>
                    <button type="button" className={btnGhost} onClick={() => applyModeration(x, "flag-duplicate")}>Flag duplicate</button>
                    <button type="button" className={btnGhost} onClick={() => applyModeration(x, "reject")}>Reject</button>
                  </div>
                </li>
              ))}
            </ul>
            {modLogs.length > 0 && (
              <>
                <h3 className="mt-5 font-semibold">Audit log</h3>
                <ul className="mt-1 space-y-1 text-xs text-[var(--dim)]">
                  {modLogs.slice(0, 20).map((l) => (
                    <li key={l.id}>{new Date(l.createdAt).toLocaleString("en-IN")} · {l.action} · {l.previousStatus ?? "—"} → {l.newStatus} · by {l.moderatorId}{l.reason ? ` · ${l.reason}` : ""}</li>
                  ))}
                </ul>
              </>
            )}
          </section>
        );
      })()}

      <section id="oa-import-stats" className={`${cardCls} panel-pad scroll-mt-28`} aria-label="Import statistics">
        <h2 className="flex items-center gap-2 font-bold text-[var(--text)]"><BadgeCheck size={18} /> Import stats <span className="text-xs font-medium text-[var(--dim)]">(this device)</span></h2>
        <div className="mt-3 grid grid-cols-2 gap-3 text-center min-[480px]:grid-cols-4 sm:grid-cols-7">
          {([["Imported", stats.total], ["Extracted", stats.extracted], ["Verified/published", stats.verified],
            ["Pending", stats.pending], ["Duplicates", stats.duplicates], ["Rejected", stats.rejected], ["Failed", stats.failed]] as const)
            .map(([label, n]) => (
              <div key={label} className="rounded-[16px] bg-[var(--surface2)] px-2 py-3"><p className="text-xl font-bold tabular-nums text-[var(--text)]">{n}</p><p className="text-xs font-semibold text-[var(--dim)]">{label}</p></div>
            ))}
        </div>
        <p className="mt-2 text-xs text-[var(--dim)]">Published this month: {stats.publishedThisMonth}. Server-side admin stats arrive with the migration + Edge Function deployment.</p>
        <button type="button" className={`${btnGhost} mt-3`} onClick={() => setShowHistory((v) => !v)}>
          <History size={14} /> {t.history} ({sessions.length})
        </button>
        {showHistory && (
          <div className="mt-3">
            <div className="flex flex-col gap-2 sm:flex-row">
              <label className="relative min-w-0 flex-1">
                <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--dim)]" />
                <input className={`${inputCls} w-full pl-9`} placeholder="Search imports…" value={histQ} onChange={(e) => setHistQ(e.target.value)} aria-label="Search import history" />
              </label>
              <select className={inputCls} value={histFilter} onChange={(e) => setHistFilter(e.target.value)} aria-label="Filter import history">
                <option value="all">All statuses</option><option value="pending">Pending / drafts</option>
                <option value="published">Published</option><option value="duplicate">Duplicates</option>
                <option value="saved-personal">Saved personal</option><option value="submitted-community">Submitted to community</option>
                <option value="failed">Failed</option><option value="rejected">Rejected</option><option value="expired">Expired</option>
              </select>
            </div>
            {hist.length === 0 && <p className="mt-3 text-sm text-[var(--dim)]">No imports match. Share a URL, screenshot or offer text above to start.</p>}
            <ul className="mt-2 divide-y divide-[var(--border)]">
              {hist.map((s) => (
                <li key={s.id} className="flex flex-wrap items-center gap-2 py-2.5 text-sm">
                  <span className="min-w-0 flex-1">
                    <span className="block break-words [overflow-wrap:anywhere] font-medium">{s.title}</span>
                    <span className="block text-xs text-[var(--dim)]">
                      {s.inputType} · {new Date(s.createdAt).toLocaleString("en-IN")}
                      {s.sourceUrl ? <> · <a className="underline" href={s.sourceUrl} target="_blank" rel="noreferrer">source</a></> : ""}
                      {s.approvedBy ? ` · approved by ${s.approvedBy}` : ""}
                    </span>
                  </span>
                  <span className={chipCls}>{s.status}</span>
                  {s.status === "failed" && (
                    <button type="button" className={btnGhost} onClick={() => {
                      setSection("chat");
                      if (s.sourceUrl) { setUrl(s.sourceUrl); say("assistant", "Retry ready — tap Extract Offer, or paste the page content/screenshot if fetching is still blocked. Your earlier upload is kept on this device."); }
                      else say("assistant", "Retry: re-upload the screenshot/PDF or paste the offer text — vision needs the backend AI key, text extraction works now.");
                    }}>Retry</button>
                  )}
                  {!["published", "rejected", "failed"].includes(s.status) && (
                    <button type="button" className={btnGhost} onClick={() => {
                      updateSession(s.id, "rejected", "Rejected from import history");
                      if (currentSessionId === s.id) closePreview();
                      say("assistant", `Rejected "${s.title}" from import history. Nothing was added to the catalogue; the record stays here for audit.`);
                    }}><Trash2 size={14} /> {t.reject}</button>
                  )}
                  {s.offer && s.status !== "published" && s.status !== "rejected" && (
                    <button type="button" className={btnGhost} onClick={() => {
                      setDraft({ ...s.offer! }); resetPreviewState();
                      setCurrentSessionId(s.id); setEditingPersonalId(null);
                      setResult(extractOfferFromText(s.offer!.terms ?? s.title, { sourceUrl: s.sourceUrl }));
                      setDupes(findPersonalSaveDuplicates(s.offer!, catalogue, personal, userKey));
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
