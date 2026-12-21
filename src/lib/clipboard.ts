// Clipboard + share helpers (moved verbatim from App.tsx; no behaviour change).
import { keyActionFeedback } from "./feedback";
import { shareOfferText } from "./logic";

export const copyText = async (text: string, toast: (m: string) => void, label = "Copied") => {
  try {
    await navigator.clipboard.writeText(text);
    keyActionFeedback("copy"); // sound/haptics only if user enabled them
    // Never echo the copied text in the toast: wallet codes/PINs stay masked.
    toast(label);
  } catch { toast("Couldn't copy — your browser blocked clipboard access"); }
};

/** Web Share API with clipboard fallback. Never shares wallet codes. */
export const shareOffer = async (
  offer: { merchant: string; title: string; code?: string; validTill?: string | null; expiry?: string | null; sourceUrl?: string },
  toast: (m: string) => void,
) => {
  const text = shareOfferText(offer);
  const nav = navigator as Navigator & { share?: (d: { title: string; text: string; url?: string }) => Promise<void> };
  if (nav.share) {
    try {
      await nav.share({ title: `${offer.merchant} offer`, text, url: offer.sourceUrl });
      toast("Offer shared");
      return;
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") { toast("Share cancelled"); return; }
      /* share failed — fall through to copy */
    }
  }
  await copyText(text, toast, "Offer copied to share");
};
