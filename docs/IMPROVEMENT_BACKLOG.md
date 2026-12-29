# Improvement Backlog (Quality Inspector)

Generated 2026-12-29 by `node scripts/quality-audit.mjs --write` from the bundled catalogue (768 offers). Ranked by severity × user/financial impact. Regenerate after each research cycle; do not hand-edit counts.

Quality issues: **625** (high 0 · medium 10 · low 615). High-severity issues must be zero before calling the catalogue clean.

## Ranked backlog

| # | Item | Severity | Count | Impact | Action |
|---|---|---|---|---|---|
| 1 | Zero-coverage banks/merchants | high | 19 | Users with those cards/merchants see nothing | Research: Diners Club, OneCard, Akasa Air, Amazon Pay, Burger King, DMart, H&M, IndiGo… |
| 2 | Expired records awaiting disposition | medium | 10 | Catalogue bloat; extension may be missed | Confirm withdrawn vs extended on official pages |
| 3 | Thin categories | medium | 2 | Weak Best Card Finder answers in these categories | Discover offers for: Education, Fuel |
| 4 | Fields not stated in official terms | low | 604 | Finder treats as unknown (honest, less precise) | Recheck sources; never guess values |

## Coverage gaps

- Zero-coverage sources (19): Diners Club, OneCard, Akasa Air, Amazon Pay, Burger King, DMart, H&M, IndiGo, IRCTC, McDonald's, Netflix, Pantaloons, Pizza Hut, SmartBuy, Spotify, Westside, Woohoo, Zara, Zudio
- Thin categories (≤2 live): Education, Fuel

## Next research queue (priority-scored)

| Score | Band | Job | Target | Why |
|---|---|---|---|---|
| 50.8 | high | merchant | Myntra | priority-1 source, thin coverage (1), never checked |
| 50.8 | high | merchant | BigBasket | priority-1 source, thin coverage (1), never checked |
| 50.8 | high | merchant | PVR INOX | priority-1 source, thin coverage (2), never checked |
| 50.8 | high | merchant | GyFTR | priority-1 source, thin coverage (2), never checked |
| 46.3 | normal | reverify | HDFC Bank | priority-1 source, expires in 7d |
| 46.3 | normal | reverify | SBI Card | priority-1 source, expires in 7d |
| 46.3 | normal | reverify | ICICI Bank | priority-1 source, expires in 7d |
| 46.3 | normal | reverify | Axis Bank | priority-1 source, expires in 7d |
| 46.3 | normal | reverify | Kotak Mahindra Bank | priority-1 source, expires in 7d |
| 46.3 | normal | reverify | American Express | priority-1 source, expires in 7d |
| 46.3 | normal | reverify | IndusInd Bank | priority-1 source, expires in 7d |
| 46.3 | normal | reverify | HSBC | priority-1 source, expires in 7d |
| 46.3 | normal | reverify | RBL Bank | priority-1 source, expires in 7d |
| 46.3 | normal | reverify | Canara Bank | priority-1 source, expires in 7d |
| 46.3 | normal | reverify | Visa | priority-1 source, expires in 7d |

## High/medium issues (detail)

- [medium] `sbi-lulu-dec26` (expiry): expired (auto-hidden; kept for history) → Confirm withdrawn vs extended on official page
- [medium] `kotak-myntra-dec26` (expiry): expired (auto-hidden; kept for history) → Confirm withdrawn vs extended on official page
- [medium] `bobcard-swiggy-dec26` (expiry): expired (auto-hidden; kept for history) → Confirm withdrawn vs extended on official page
- [medium] `sbi-cleartrip-flights-dec26` (expiry): expired (auto-hidden; kept for history) → Confirm withdrawn vs extended on official page
- [medium] `indusind-flipkart-dec26` (expiry): expired (auto-hidden; kept for history) → Confirm withdrawn vs extended on official page
- [medium] `idfc-ajio-debit-jan27` (expiry): expired (auto-hidden; kept for history) → Confirm withdrawn vs extended on official page
- [medium] `bob-debit-swiggy-instamart-dec26` (expiry): expired (auto-hidden; kept for history) → Confirm withdrawn vs extended on official page
- [medium] `axis-apple-reseller-dec26` (expiry): expired (auto-hidden; kept for history) → Confirm withdrawn vs extended on official page
- [medium] `federal-bigbasket-christmas-debit-dec26` (expiry): expired (auto-hidden; kept for history) → Confirm withdrawn vs extended on official page
- [medium] `federal-bigbasket-christmas-credit-dec26` (expiry): expired (auto-hidden; kept for history) → Confirm withdrawn vs extended on official page
