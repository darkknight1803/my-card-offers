// Sound + haptics (Phase 3) — OFF by default, settings-gated, generated
// with WebAudio (no audio assets) and navigator.vibrate where supported.
// Wired to a few key actions only: copy confirmation, command-palette
// selection, quick-add. Never plays without an explicit user toggle.

export interface FeedbackPrefs { sound: boolean; haptics: boolean }

let prefs: FeedbackPrefs = { sound: false, haptics: false };
let audioCtx: AudioContext | null = null;

export function setFeedbackPrefs(next: FeedbackPrefs): void {
  prefs = { sound: next.sound === true, haptics: next.haptics === true };
}

export function feedbackPrefs(): FeedbackPrefs {
  return { ...prefs };
}

type BlipKind = "copy" | "select" | "open";
const NOTES: Record<BlipKind, [number, number]> = {
  copy: [880, 1318],   // soft two-note confirm
  select: [660, 990],
  open: [523, 784],
};

/** Short generated blip; silent unless sound is enabled in settings. */
export function playBlip(kind: BlipKind = "select"): void {
  if (!prefs.sound || typeof window === "undefined") return;
  try {
    const AC = window.AudioContext
      ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    audioCtx ??= new AC();
    if (audioCtx.state === "suspended") void audioCtx.resume();
    const [a, b] = NOTES[kind];
    const t0 = audioCtx.currentTime;
    [a, b].forEach((freq, i) => {
      const osc = audioCtx!.createOscillator();
      const gain = audioCtx!.createGain();
      osc.type = "sine";
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, t0 + i * 0.07);
      gain.gain.exponentialRampToValueAtTime(0.06, t0 + i * 0.07 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + i * 0.07 + 0.16);
      osc.connect(gain).connect(audioCtx!.destination);
      osc.start(t0 + i * 0.07);
      osc.stop(t0 + i * 0.07 + 0.18);
    });
  } catch { /* audio is best-effort decoration */ }
}

/** Tiny vibration; no-op unless haptics are enabled and supported. */
export function vibrate(pattern: number | number[] = 12): void {
  if (!prefs.haptics || typeof navigator === "undefined") return;
  try { navigator.vibrate?.(pattern); } catch { /* unsupported */ }
}

/** Combined key-action feedback (each channel still independently gated). */
export function keyActionFeedback(kind: BlipKind = "select"): void {
  playBlip(kind);
  vibrate(kind === "copy" ? [10, 40, 10] : 12);
}
