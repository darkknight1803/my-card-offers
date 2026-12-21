// Real category photographs (Unsplash, free-to-use licence) used as the
// visual background on offer cards / detail hero. These are CATEGORY
// photos only — never merchant offer artwork. Attribution kept here
// and in docs/BRAND_SYSTEM.md, not shown in the UI (Krish, 2026-12-21).
// Direct images.unsplash.com
// URLs, each verified reachable (HTTP 200) on 2026-12-21. If an image
// fails to load the card falls back to the brand-colour gradient + icon.
const u = (id: string) =>
  `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=900&q=80`;

export const CATEGORY_IMAGES: Record<string, string> = {
  Travel: u("1436491865332-7a61a109cc05"),
  Food: u("1504674900247-0877df9cc836"),
  Shopping: u("1483985988355-763728e1935b"),
  Fashion: u("1445205170230-053b83016050"),
  Groceries: u("1542838132-92c53300491e"),
  Entertainment: u("1489599849927-2ee91cede3ba"),
  Electronics: u("1496181133206-80ce9b88a853"),
  Home: u("1586023492125-27b2c045efd7"),
  Fuel: u("1615829386703-e2bb66a7cb7d"),
  Health: u("1544161515-4ab6ce6db874"),
  Bills: u("1554224155-6726b3ff858f"),
  Subscriptions: u("1593359677879-a4bb92f829d1"),
  Education: u("1503676260728-1c00da094a0b"),
  Other: u("1556742049-0cfed4f6a45d"),
};

export function categoryImage(category: string): string {
  return CATEGORY_IMAGES[category] ?? CATEGORY_IMAGES.Other!;
}
