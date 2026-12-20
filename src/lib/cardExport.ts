// Export/share a card image (PNG) drawn on canvas from the design
// config — digits always masked (last-4 only, or fully masked in
// privacy mode), illustrative-design note included. No photo is ever
// exported. No external library.

import { ILLUSTRATIVE_NOTE, maskedDigits, type CardDesignConfig } from "../data/cardDesigns";

export interface CardExportInput {
  design: CardDesignConfig;
  bank: string; name: string; network: string; type?: string;
  last4?: string; expiry?: string; nickname?: string;
  hideDetails?: boolean;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export async function renderCardPng(input: CardExportInput): Promise<Blob> {
  const vertical = input.design.layout === "vertical";
  const W = vertical ? 638 : 1011;   // 85.6 × 54 mm at ~300 dpi
  const H = vertical ? 1011 : 638;
  const canvas = document.createElement("canvas");
  canvas.width = W; canvas.height = H + 64; // room for the note strip
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas unavailable");
  const d = input.design;

  ctx.fillStyle = "#0a0a0a";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const pad = 28;
  const cw = W - pad * 2;
  const ch = H - pad * 2;
  const grad = ctx.createLinearGradient(pad, pad, pad + cw, pad + ch);
  grad.addColorStop(0, d.primaryColor);
  grad.addColorStop(1, d.secondaryColor);
  roundRect(ctx, pad, pad, cw, ch, 44);
  ctx.fillStyle = d.texture === "solid" || d.texture === "matte" ? d.primaryColor : grad;
  ctx.fill();
  ctx.save();
  roundRect(ctx, pad, pad, cw, ch, 44);
  ctx.clip();
  // Gloss
  const gloss = ctx.createRadialGradient(pad + cw * 0.72, pad + ch * 0.12, 40, pad + cw * 0.72, pad + ch * 0.12, cw * 0.75);
  gloss.addColorStop(0, "rgba(255,255,255,.20)");
  gloss.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = gloss;
  ctx.fillRect(pad, pad, cw, ch);
  // Accent arc
  ctx.strokeStyle = d.accentColor;
  ctx.globalAlpha = 0.5;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(pad - 30, pad + ch * 0.96);
  ctx.quadraticCurveTo(pad + cw * 0.5, pad + ch * 0.3, pad + cw + 30, pad + ch * 0.74);
  ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.restore();

  const tx = pad + 56;
  ctx.fillStyle = d.textColor;
  ctx.textBaseline = "top";
  ctx.font = "600 30px Manrope, system-ui, sans-serif";
  ctx.globalAlpha = 0.92;
  ctx.fillText(input.bank.toUpperCase(), tx, pad + 48);
  ctx.globalAlpha = 1;
  ctx.font = "600 52px Georgia, 'Fraunces', serif";
  ctx.fillText(input.name, tx, pad + 92);
  if (input.nickname) {
    ctx.font = "400 28px Manrope, system-ui, sans-serif";
    ctx.globalAlpha = 0.78;
    ctx.fillText(input.nickname, tx, pad + 156);
    ctx.globalAlpha = 1;
  }

  // Chip
  const chipY = pad + ch * (vertical ? 0.34 : 0.42);
  const chipGrad = ctx.createLinearGradient(tx, chipY, tx + 104, chipY + 76);
  chipGrad.addColorStop(0, "#f5e7c1"); chipGrad.addColorStop(0.55, "#d4af37"); chipGrad.addColorStop(1, "#9a7b24");
  roundRect(ctx, tx, chipY, 104, 76, 14);
  ctx.fillStyle = chipGrad;
  ctx.fill();
  ctx.strokeStyle = "rgba(0,0,0,.4)"; ctx.lineWidth = 2; ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(tx, chipY + 26); ctx.lineTo(tx + 104, chipY + 26);
  ctx.moveTo(tx, chipY + 50); ctx.lineTo(tx + 104, chipY + 50);
  ctx.moveTo(tx + 34, chipY); ctx.lineTo(tx + 34, chipY + 76);
  ctx.moveTo(tx + 70, chipY); ctx.lineTo(tx + 70, chipY + 76);
  ctx.stroke();

  // Digits (masked) + expiry + network
  const digitsY = pad + ch - (vertical ? 210 : 150);
  ctx.fillStyle = d.textColor;
  ctx.font = "500 42px ui-monospace, Menlo, monospace";
  ctx.fillText(maskedDigits(input.last4 ?? "", input.hideDetails), tx, digitsY);
  if (input.expiry) {
    ctx.font = "400 27px Manrope, system-ui, sans-serif";
    ctx.globalAlpha = 0.82;
    ctx.fillText(`VALID THRU  ${input.hideDetails ? "••/••" : input.expiry}`, tx, digitsY + 58);
    ctx.globalAlpha = 1;
  }
  ctx.font = "italic 800 48px Manrope, system-ui, sans-serif";
  ctx.textAlign = "right";
  ctx.fillText(input.network.toUpperCase(), pad + cw - 56, pad + ch - 108);
  ctx.textAlign = "left";

  // Illustrative note strip
  ctx.fillStyle = "#b8b2a4";
  ctx.font = "400 24px Manrope, system-ui, sans-serif";
  ctx.fillText(ILLUSTRATIVE_NOTE, pad + 8, H + 18);

  return new Promise((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("PNG export failed"))), "image/png");
  });
}

export async function downloadCardPng(input: CardExportInput): Promise<void> {
  const blob = await renderCardPng(input);
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${input.bank}-${input.name}-card.png`.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/** Share the masked card image via Web Share (files) with download fallback. */
export async function shareCardPng(input: CardExportInput): Promise<"shared" | "downloaded"> {
  const blob = await renderCardPng(input);
  const file = new File([blob], "my-card.png", { type: "image/png" });
  const nav = navigator as Navigator & {
    canShare?: (d: { files: File[] }) => boolean;
    share?: (d: { files: File[]; title: string; text: string }) => Promise<void>;
  };
  if (nav.canShare?.({ files: [file] }) && nav.share) {
    await nav.share({
      files: [file],
      title: `${input.bank} ${input.name}`,
      text: `${input.bank} ${input.name} — ${ILLUSTRATIVE_NOTE}`,
    });
    return "shared";
  }
  await downloadCardPng(input);
  return "downloaded";
}
