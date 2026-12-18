declare module "*.css";

// jsbarcode ships no TypeScript types.
declare module "jsbarcode" {
  const JsBarcode: (
    element: string | SVGSVGElement | HTMLCanvasElement | HTMLImageElement,
    text: string,
    options?: Record<string, unknown>,
  ) => void;
  export default JsBarcode;
}
