// Generates PWA PNG icons at build time (no binary assets in the repo).
// Pure Node: minimal PNG encoder + pixel drawing matching public/icon.svg.
import { deflateSync } from "node:zlib";
import { writeFileSync } from "node:fs";

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}
function png(size, pixel) {
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) {
    const row = y * (size * 4 + 1);
    raw[row] = 0; // filter: none
    for (let x = 0; x < size; x++) {
      const [r, g, b, a] = pixel(x / size, y / size);
      const i = row + 1 + x * 4;
      raw[i] = r; raw[i + 1] = g; raw[i + 2] = b; raw[i + 3] = a;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6; // 8-bit RGBA
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw, { level: 9 })), chunk("IEND", Buffer.alloc(0)),
  ]);
}
const INDIGO = [67, 56, 202, 255], WHITE = [255, 255, 255, 255], AMBER = [245, 158, 11, 255], CLEAR = [0, 0, 0, 0];
function inRounded(x, y, x0, y0, x1, y1, r) {
  if (x < x0 || x > x1 || y < y0 || y > y1) return false;
  const cx = Math.min(Math.max(x, x0 + r), x1 - r), cy = Math.min(Math.max(y, y0 + r), y1 - r);
  return (x - cx) ** 2 + (y - cy) ** 2 <= r * r || (x >= x0 + r && x <= x1 - r) || (y >= y0 + r && y <= y1 - r);
}
function draw(maskable) {
  return (x, y) => {
    const pad = maskable ? 0.1 : 0;
    const u = (x - pad) / (1 - 2 * pad), v = (y - pad) / (1 - 2 * pad);
    const bg = maskable ? INDIGO : inRounded(x, y, 0, 0, 1, 1, 0.22) ? INDIGO : CLEAR;
    if (u < 0 || u > 1 || v < 0 || v > 1) return bg;
    if ((u - 0.73) ** 2 + (v - 0.63) ** 2 <= 0.07 ** 2) return AMBER;
    if (inRounded(u, v, 0.14, 0.30, 0.86, 0.74, 0.08)) {
      return v >= 0.40 && v <= 0.49 ? INDIGO : WHITE;
    }
    return bg;
  };
}
for (const [file, size, maskable] of [
  ["public/icon-192.png", 192, false],
  ["public/icon-512.png", 512, false],
  ["public/icon-maskable-512.png", 512, true],
  ["public/apple-touch-icon.png", 180, false],
]) writeFileSync(new URL(`../${file}`, import.meta.url), png(size, draw(maskable)));
console.log("PWA icons generated");
