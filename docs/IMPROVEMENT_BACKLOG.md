# Improvement Backlog (Quality Inspector)

Generated 2026-12-19 by `node scripts/quality-audit.mjs --write` from the bundled catalogue (222 offers). Ranked by severity × user/financial impact. Regenerate after each research cycle; do not hand-edit counts.

Quality issues: **126** (high 0 · medium 1 · low 125). High-severity issues must be zero before calling the catalogue clean.

## Ranked backlog

| # | Item | Severity | Count | Impact | Action |
|---|---|---|---|---|---|
| 1 | Zero-coverage banks/merchants | high | 25 | Users with those cards/merchants see nothing | Research: Diners Club, OneCard, Akasa Air, Amazon Pay, Burger King, Dell, DMart, Domino's… |
| 2 | Thin categories | medium | 2 | Weak Best Card Finder answers in these categories | Discover offers for: Education, Fuel |
| 3 | Expired records awaiting disposition | medium | 1 | Catalogue bloat; extension may be missed | Confirm withdrawn vs extended on official pages |
| 4 | Fields not stated in official terms | low | 121 | Finder treats as unknown (honest, less precise) | Recheck sources; never guess values |

## Coverage gaps

- Zero-coverage sources (25): Diners Club, OneCard, Akasa Air, Amazon Pay, Burger King, Dell, DMart, Domino's, H&M, IndiGo, IRCTC, JioMart, KFC, Max Fashion, McDonald's, Netflix, Pantaloons, Pizza Hut, Shoppers Stop, SmartBuy, Spotify, Westside, Woohoo, Zara, Zudio
- Thin categories (≤2 live): Education, Fuel

## Next research queue (priority-scored)

| Score | Band | Job | Target | Why |
|---|---|---|---|---|
| 50.8 | high | merchant | Myntra | priority-1 source, thin coverage (1), never checked |
| 50.8 | high | merchant | BigBasket | priority-1 source, thin coverage (1), never checked |
| 50.8 | high | merchant | Yatra | priority-1 source, thin coverage (2), never checked |
| 50.8 | high | merchant | Air India | priority-1 source, thin coverage (1), never checked |
| 50.8 | high | merchant | PVR INOX | priority-1 source, thin coverage (1), never checked |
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

## High/medium issues (detail)

- [medium] `sbi-lulu-dec26` (expiry): expired (auto-hidden; kept for history) → Confirm withdrawn vs extended on official page
