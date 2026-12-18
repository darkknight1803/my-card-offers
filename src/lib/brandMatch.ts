// Pure brand matching: normalise a merchant/bank/network string and resolve
// it against the central registry via names + aliases. Longest match wins;
// matching is token-boundary based so substrings never false-positive
// ("Maximum" does not match Max, "Bajio" does not match AJIO).
import { BRAND_REGISTRY, type BrandEntry, type BrandKind } from "../data/brandRegistry";

/** Lowercase, strip punctuation/apostrophes, collapse whitespace. */
export function normaliseBrandText(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/['’]/g, "")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

const squash = (s: string) => normaliseBrandText(s).replace(/ /g, "");

/** True when `needle` tokens appear as a contiguous run inside `hay` tokens. */
function tokenRun(hay: string[], needle: string[]): boolean {
  if (!needle.length || needle.length > hay.length) return false;
  outer: for (let i = 0; i + needle.length <= hay.length; i++) {
    for (let j = 0; j < needle.length; j++) if (hay[i + j] !== needle[j]) continue outer;
    return true;
  }
  return false;
}

interface Candidate { brand: BrandEntry; score: number }

function scoreBrand(input: string, brand: BrandEntry): number {
  const norm = normaliseBrandText(input);
  if (!norm) return 0;
  const tokens = norm.split(" ");
  const squashed = squash(input);
  let best = 0;
  const forms = [brand.brandName, brand.displayName, ...brand.aliases];
  for (const form of forms) {
    const f = normaliseBrandText(form);
    if (!f) continue;
    const fTokens = f.split(" ");
    if (f === norm) best = Math.max(best, 1000 + f.length); // exact name/alias
    else if (squash(form) === squashed) best = Math.max(best, 900 + f.length); // RelianceDigital
    else if (tokenRun(tokens, fTokens)) best = Math.max(best, 500 + f.length); // alias inside longer name
    else if (fTokens.length > 1 && tokenRun(fTokens, tokens) && norm.length >= 4) {
      // Input is a distinctive part of the brand name ("Reliance" alone is
      // NOT enough — require the input to cover a multi-char first token run
      // only when it is not a generic single word handled by aliases).
      best = Math.max(best, 0);
    }
  }
  return best;
}

/**
 * Resolve a free-text merchant/bank/network to a registry brand.
 * Returns null for unknown/inactive brands (caller renders initials fallback).
 */
export function matchBrand(
  input: string | null | undefined,
  opts?: { kind?: BrandKind; brands?: BrandEntry[] },
): BrandEntry | null {
  if (!input || !String(input).trim()) return null;
  const pool = (opts?.brands ?? BRAND_REGISTRY).filter(
    (x) => x.active && (!opts?.kind || x.kind === opts.kind),
  );
  let winner: Candidate | null = null;
  for (const brand of pool) {
    const score = scoreBrand(String(input), brand);
    if (score > 0 && (!winner || score > winner.score)) winner = { brand, score };
  }
  return winner?.brand ?? null;
}

export const merchantBrand = (name?: string | null, brands?: BrandEntry[]) =>
  matchBrand(name, { kind: "merchant", brands });
export const bankBrand = (name?: string | null, brands?: BrandEntry[]) =>
  matchBrand(name, { kind: "bank", brands });
export const networkBrand = (name?: string | null, brands?: BrandEntry[]) =>
  matchBrand(name, { kind: "network", brands });

/** Initials fallback for unknown merchants (never a broken image). */
export function brandFallbackInitials(name?: string | null): string {
  const words = normaliseBrandText(name ?? "").split(" ").filter(Boolean);
  if (!words.length) return "?";
  if (words.length === 1) return (words[0] ?? "?").slice(0, 2).toUpperCase();
  return words.slice(0, 2).map((w) => w[0]).join("").toUpperCase();
}
