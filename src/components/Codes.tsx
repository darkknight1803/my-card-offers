// Show-at-checkout codes, extracted from App.tsx. jsbarcode and
// @paulmillr/qr are checkout-only libraries, so both are dynamically
// imported inside effects: they ship as lazy chunks and never block
// first paint. The code text below always shows, even if a chunk fails.

import { useEffect, useRef, useState, type ReactNode } from "react";

/** Real Code128 barcode (JsBarcode) + QR code for show-at-checkout. */
export function Codes({ code }: { code: string }) {
  const svgRef = useRef<SVGSVGElement>(null);
  useEffect(() => {
    let cancelled = false;
    void import("jsbarcode").then((m) => {
      if (!cancelled && svgRef.current && code) {
        try { m.default(svgRef.current, code, { format: "CODE128", height: 90, width: 2.4, displayValue: false, margin: 8 }); } catch { /* text below still shows */ }
      }
    }).catch(() => { /* text below still shows */ });
    return () => { cancelled = true; };
  }, [code]);
  // undefined = QR chunk still loading (skeleton), null = encode failed.
  const [qr, setQr] = useState<ReactNode | null | undefined>(undefined);
  useEffect(() => {
    let cancelled = false;
    setQr(undefined);
    void import("@paulmillr/qr").then((m) => {
      if (cancelled) return;
      try {
        const raw = m.default(code || " ", "raw") as unknown as boolean[][];
        const n = raw.length;
        const rects: ReactNode[] = [];
        raw.forEach((row, y) => row.forEach((cell, x) => {
          if (cell) rects.push(<rect key={`${x}-${y}`} x={x} y={y} width={1.02} height={1.02} fill="#111111" />);
        }));
        setQr(<svg viewBox={`-2 -2 ${n + 4} ${n + 4}`} className="h-auto w-[min(13rem,72vw)] max-w-full" role="img" aria-label="QR code for checkout"><rect x={-2} y={-2} width={n + 4} height={n + 4} fill="#fff" />{rects}</svg>);
      } catch { setQr(null); }
    }).catch(() => { if (!cancelled) setQr(null); });
    return () => { cancelled = true; };
  }, [code]);
  return (
    <div className="flex min-w-0 flex-col items-center gap-5 rounded-[28px] border border-[var(--border)] bg-white px-4 py-6 shadow-[0_16px_40px_-22px_rgba(0,0,0,0.5)]">
      {qr === undefined
        ? <div className="skeleton aspect-square w-[min(13rem,72vw)] max-w-full rounded-[24px]" aria-label="Loading QR code" />
        : qr}
      <svg ref={svgRef} className="h-auto max-w-full rounded-[16px] bg-white" role="img" aria-label="Barcode for checkout" />
      <p className="max-w-full break-all rounded-full border-2 border-dashed border-[#D8D5CC] bg-[#F4F4F2] px-5 py-2.5 text-center font-['JetBrains_Mono',ui-monospace,monospace] text-lg font-bold tracking-widest text-[#111111] min-[480px]:text-xl">{code}</p>
    </div>
  );
}
