// Mini AI tab (Krish, 2026-12-22): one small floating "✦ AI" button
// anywhere in the app; tap opens a small chat tab in place — no
// separate page/website. Answers come from src/lib/miniAi.ts:
// the user's saved cards matched against the verified catalogue.
import { useEffect, useRef, useState } from "react";
import { ExternalLink, Send, Sparkles, X } from "lucide-react";
import type { CatalogueOffer } from "../data/catalogue";
import {
  answerMiniAi, miniAiDiscountLabel,
  type MiniAiAnswer, type MiniAiIntent,
} from "../lib/miniAi";
import { fmtDate } from "../lib/format";
import { copyText } from "../lib/clipboard";
import type { Rec } from "../lib/types";

interface Msg {
  id: number;
  role: "user" | "assistant";
  text: string;
  answer?: MiniAiAnswer;
}

const L = {
  en: {
    open: "Ask AI about your card offers",
    title: "AI Offer Finder",
    sub: "Your saved cards · verified catalogue",
    hello: "Ask anything — I'll check the cards you already own. Try a merchant, a bill, or an amount.",
    placeholder: "e.g. Swiggy ₹500 par best card?",
    send: "Send",
    close: "Close AI chat",
    chips: ["Bijli bill par best offer?", "Swiggy ₹500", "Amazon par kaun sa card?", "Travel offers"],
    matched: "Matched your card",
    possibly: "Possibly eligible — check terms",
    catalogue: "Add your card to check eligibility",
    save: (n: number) => `Save ₹${n.toLocaleString("en-IN")}`,
    shortfall: (n: number) => `Spend ₹${n.toLocaleString("en-IN")} more to unlock`,
    min: (n: number) => `Min ₹${n.toLocaleString("en-IN")}`,
    cap: (n: number) => `up to ₹${n.toLocaleString("en-IN")}`,
    till: (d: string) => `Till ${d}`,
    noEnd: "No end date stated",
    source: "Official source",
    verifiedOn: (d: string) => `Verified ${d}`,
    copy: "Copy code",
    copied: "Copied",
    view: "View offer",
    addCard: "Add my card",
    loading: "Offers are still loading — ek second, phir poochho.",
    unclear: "Merchant, category ya amount batao — jaise “Swiggy ₹500”, “bijli bill”, ya “travel offers”. Main tumhare saved cards se match karke dunga.",
    noCards: (n: number) => `Tumhara koi saved card nahi mila, isliye ye ${n} verified offer(s) bina personal match ke dikha raha hoon. Card add karte hi main exact eligibility check karunga.`,
    none: "Tumhare saved cards par is search ke liye koi verified live offer nahi mila. Main guess nahi karunga — merchant ya category badal ke try karo.",
    summary: (m: number, p: number) =>
      `${m} offer(s) tumhare card se exact match${p ? `, ${p} possibly eligible (terms check karna)` : ""}. Best pehle rakha hai.`,
    bestWhy: (card: string) => `Best: ${card} — sabse zyada pakki bachat isi par hai.`,
  },
  hi: {
    open: "अपने कार्ड ऑफ़र के बारे में AI से पूछें",
    title: "AI Offer Finder",
    sub: "आपके saved कार्ड · verified catalogue",
    hello: "कुछ भी पूछो — मैं तुम्हारे अपने कार्ड check करूँगा। Merchant, bill या amount बताओ।",
    placeholder: "जैसे Swiggy ₹500 पर best card?",
    send: "भेजें",
    close: "AI chat बंद करें",
    chips: ["बिजली bill पर best offer?", "Swiggy ₹500", "Amazon पर कौन सा card?", "Travel offers"],
    matched: "आपके कार्ड से match",
    possibly: "शायद eligible — terms देखें",
    catalogue: "Eligibility के लिए कार्ड जोड़ें",
    save: (n: number) => `₹${n.toLocaleString("en-IN")} बचत`,
    shortfall: (n: number) => `₹${n.toLocaleString("en-IN")} और खर्च पर मिलेगा`,
    min: (n: number) => `Min ₹${n.toLocaleString("en-IN")}`,
    cap: (n: number) => `₹${n.toLocaleString("en-IN")} तक`,
    till: (d: string) => `${d} तक`,
    noEnd: "अंतिम तारीख नहीं दी गई",
    source: "Official source",
    verifiedOn: (d: string) => `${d} को verified`,
    copy: "Code copy करें",
    copied: "Copied",
    view: "Offer देखें",
    addCard: "मेरा कार्ड जोड़ें",
    loading: "Offers load हो रहे हैं — एक second, फिर पूछो।",
    unclear: "Merchant, category या amount बताओ — जैसे “Swiggy ₹500”, “बिजली bill”, या “travel offers”। मैं तुम्हारे saved cards से match करके दूँगा।",
    noCards: (n: number) => `तुम्हारा कोई saved card नहीं मिला, इसलिए ये ${n} verified offer(s) बिना personal match के दिखा रहा हूँ। Card add करते ही exact eligibility check करूँगा।`,
    none: "तुम्हारे saved cards पर इस search के लिए कोई verified live offer नहीं मिला। मैं guess नहीं करूँगा — merchant या category बदलकर try करो।",
    summary: (m: number, p: number) =>
      `${m} offer(s) तुम्हारे card से exact match${p ? `, ${p} शायद eligible (terms check करना)` : ""}। Best पहले रखा है।`,
    bestWhy: (card: string) => `Best: ${card} — सबसे ज़्यादा पक्की बचत इसी पर है।`,
  },
};

export function MiniAiTab({ cards, catalogue, catalogueLoading, language, onOpenOffer, onAddCard }: {
  cards: Rec[];
  catalogue: CatalogueOffer[];
  catalogueLoading: boolean;
  language: string;
  onOpenOffer: (offer: { id: string; merchant: string }) => void;
  onAddCard: () => void;
}) {
  const t = language === "hi" ? L.hi : L.en;
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [copiedId, setCopiedId] = useState("");
  const intentRef = useRef<MiniAiIntent | null>(null);
  const idRef = useRef(0);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      inputRef.current?.focus({ preventScroll: true });
      const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
      window.addEventListener("keydown", onKey);
      return () => window.removeEventListener("keydown", onKey);
    }
  }, [open ]);
  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
  }, [msgs, open]);

  const ask = (raw: string) => {
    const q = raw.trim();
    if (!q) return;
    setInput("");
    const uid = ++idRef.current;
    if (catalogueLoading || !catalogue.length) {
      setMsgs((m) => [...m,
        { id: uid, role: "user", text: q },
        { id: uid + 0.5, role: "assistant", text: t.loading }]);
      return;
    }
    const answer = answerMiniAi(q, cards, catalogue, intentRef.current);
    intentRef.current = answer.intent;
    const text = answer.unclear ? t.unclear
      : !answer.results.length ? t.none
      : answer.ownedCards === 0 ? t.noCards(answer.results.length)
      : `${t.summary(answer.matchedCount, answer.possiblyCount)}${answer.best ? ` ${t.bestWhy(answer.best.cardLabel)}` : ""}`;
    setMsgs((m) => [...m,
      { id: uid, role: "user", text: q },
      { id: uid + 0.5, role: "assistant", text, answer: answer.unclear ? undefined : answer }]);
  };

  if (!open) {
    return (
      <button type="button" className="mini-ai-btn" aria-label={t.open}
        onClick={() => setOpen(true)}>
        <Sparkles size={18} aria-hidden /> AI
      </button>
    );
  }
  return (
    <section className="mini-ai-panel" role="dialog" aria-label={t.title}>
      <header className="mini-ai-head">
        <span className="mini-ai-mark" aria-hidden><Sparkles size={18} /></span>
        <span className="min-w-0 flex-1">
          <strong>{t.title}</strong>
          <small>{t.sub}</small>
        </span>
        <button type="button" className="mini-ai-close" aria-label={t.close}
          onClick={() => setOpen(false)}><X size={18} /></button>
      </header>
      <div className="mini-ai-list" ref={listRef}>
        <p className="mini-ai-bubble mini-ai-bubble--ai">{t.hello}</p>
        {msgs.map((m) => (
          <div key={m.id} className={m.role === "user" ? "mini-ai-row mini-ai-row--user" : "mini-ai-row"}>
            <p className={`mini-ai-bubble ${m.role === "user" ? "mini-ai-bubble--user" : "mini-ai-bubble--ai"}`}>{m.text}</p>
            {m.answer?.results.map((r) => (
              <article key={r.offer.id} className="mini-ai-card">
                <div className="mini-ai-card-top">
                  <span className={`mini-ai-status mini-ai-status--${r.status}`}>
                    {r.status === "matched" ? t.matched : r.status === "possibly" ? t.possibly : t.catalogue}
                  </span>
                  <strong className="mini-ai-discount">{miniAiDiscountLabel(r.offer)}</strong>
                </div>
                <p className="mini-ai-merchant">{r.offer.merchant}</p>
                <p className="mini-ai-offer-title">{r.offer.title}</p>
                <p className="mini-ai-meta">{r.cardLabel}</p>
                <p className="mini-ai-meta">
                  {[
                    r.saving != null && r.saving > 0 ? t.save(r.saving) + (r.estimated ? " (est.)" : "") : "",
                    r.shortfall > 0 ? t.shortfall(r.shortfall) : "",
                    r.offer.minSpend ? t.min(r.offer.minSpend) : "",
                    r.offer.maxBenefit ? t.cap(r.offer.maxBenefit) : "",
                    r.offer.validTill ? t.till(fmtDate(r.offer.validTill)) : t.noEnd,
                  ].filter(Boolean).join(" · ")}
                </p>
                <div className="mini-ai-actions">
                  <button type="button" onClick={() => { setOpen(false); onOpenOffer(r.offer); }}>
                    {t.view}
                  </button>
                  {r.offer.code && (
                    <button type="button" onClick={async () => {
                      await copyText(r.offer.code, () => undefined, t.copied);
                      setCopiedId(r.offer.id);
                      window.setTimeout(() => setCopiedId(""), 1600);
                    }}>{copiedId === r.offer.id ? t.copied : `${t.copy}: ${r.offer.code}`}</button>
                  )}
                  <a href={r.offer.sourceUrl} target="_blank" rel="noreferrer">
                    {t.source} <ExternalLink size={12} aria-hidden />
                  </a>
                </div>
                <p className="mini-ai-verified">{t.verifiedOn(fmtDate(r.offer.lastVerified))}</p>
              </article>
            ))}
            {m.answer && m.answer.ownedCards === 0 && m.answer.results.length > 0 && (
              <button type="button" className="mini-ai-add" onClick={() => { setOpen(false); onAddCard(); }}>
                {t.addCard}
              </button>
            )}
          </div>
        ))}
      </div>
      <div className="mini-ai-chips">
        {t.chips.map((c) => (
          <button key={c} type="button" onClick={() => ask(c)}>{c}</button>
        ))}
      </div>
      <form className="mini-ai-form" onSubmit={(e) => { e.preventDefault(); ask(input); }}>
        <input ref={inputRef} value={input} onChange={(e) => setInput(e.target.value)}
          placeholder={t.placeholder} aria-label={t.placeholder} maxLength={300} />
        <button type="submit" aria-label={t.send} disabled={!input.trim()}>
          <Send size={17} aria-hidden />
        </button>
      </form>
    </section>
  );
}
