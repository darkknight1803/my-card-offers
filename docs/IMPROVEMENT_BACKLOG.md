# Improvement Backlog (Quality Inspector)

Generated 2027-01-01 by `node scripts/quality-audit.mjs --write` from the bundled catalogue (837 offers). Ranked by severity × user/financial impact. Regenerate after each research cycle; do not hand-edit counts.

Quality issues: **1019** (high 0 · medium 376 · low 643). High-severity issues must be zero before calling the catalogue clean.

## Ranked backlog

| # | Item | Severity | Count | Impact | Action |
|---|---|---|---|---|---|
| 1 | Zero-coverage banks/merchants | high | 25 | Users with those cards/merchants see nothing | Research: Diners Club, OneCard, Punjab National Bank, Akasa Air, Amazon Pay, Burger King, Dell, DMart… |
| 2 | Expired records awaiting disposition | medium | 376 | Catalogue bloat; extension may be missed | Confirm withdrawn vs extended on official pages |
| 3 | Thin categories | medium | 1 | Weak Best Card Finder answers in these categories | Discover offers for: Education |
| 4 | Fields not stated in official terms | low | 630 | Finder treats as unknown (honest, less precise) | Recheck sources; never guess values |

## Coverage gaps

- Zero-coverage sources (25): Diners Club, OneCard, Punjab National Bank, Akasa Air, Amazon Pay, Burger King, Dell, DMart, FirstCry, H&M, IndiGo, IRCTC, KFC, McDonald's, Meesho, Netflix, Pantaloons, Pizza Hut, SmartBuy, Spotify, Starbucks, Westside, Woohoo, Zara, Zudio
- Thin categories (≤2 live): Education

## Next research queue (priority-scored)

| Score | Band | Job | Target | Why |
|---|---|---|---|---|
| 50.8 | high | merchant | Myntra | priority-1 source, thin coverage (1), never checked |
| 50.8 | high | merchant | Flipkart | priority-1 source, thin coverage (1), never checked |
| 50.8 | high | merchant | BigBasket | priority-1 source, thin coverage (1), never checked |
| 50.8 | high | merchant | Air India | priority-1 source, thin coverage (1), never checked |
| 50.8 | high | merchant | PVR INOX | priority-1 source, thin coverage (1), never checked |
| 50.8 | high | merchant | GyFTR | priority-1 source, thin coverage (2), never checked |
| 46.3 | normal | reverify | SBI Card | priority-1 source, expires in 7d |
| 46.3 | normal | reverify | BOBCARD | priority-1 source, expires in 7d |
| 46.3 | normal | reverify | SBI / Axis Bank / HDFC Bank / Kotak Mahindra Bank / Yes Bank / American Express | priority-1 source, expires in 7d |
| 46.3 | normal | reverify | ICICI Bank | priority-1 source, expires in 7d |
| 46.3 | normal | reverify | Standard Chartered India | priority-1 source, expires in 7d |
| 46.3 | normal | reverify | American Express | priority-1 source, expires in 7d |
| 46.3 | normal | reverify | Mastercard | priority-1 source, expires in 7d |
| 46.3 | normal | reverify | Kotak Mahindra Bank | priority-1 source, expires in 7d |
| 46.3 | normal | reverify | Federal Bank | priority-1 source, expires in 7d |

## High/medium issues (detail)

- [medium] `hdfc-airindia-emi-dec26` (expiry): expired (auto-hidden; kept for history) → Confirm withdrawn vs extended on official page
- [medium] `sbi-yatra-dec26` (expiry): expired (auto-hidden; kept for history) → Confirm withdrawn vs extended on official page
- [medium] `sbi-lulu-dec26` (expiry): expired (auto-hidden; kept for history) → Confirm withdrawn vs extended on official page
- [medium] `sbi-haier-dec26` (expiry): expired (auto-hidden; kept for history) → Confirm withdrawn vs extended on official page
- [medium] `icici-mmt-emi-2026` (expiry): expired (auto-hidden; kept for history) → Confirm withdrawn vs extended on official page
- [medium] `icici-reliance-digital-2026` (expiry): expired (auto-hidden; kept for history) → Confirm withdrawn vs extended on official page
- [medium] `axis-mmt-emi-dec26` (expiry): expired (auto-hidden; kept for history) → Confirm withdrawn vs extended on official page
- [medium] `axis-noise-dec26` (expiry): expired (auto-hidden; kept for history) → Confirm withdrawn vs extended on official page
- [medium] `kotak-pvr-bogo-dec26` (expiry): expired (auto-hidden; kept for history) → Confirm withdrawn vs extended on official page
- [medium] `kotak-myntra-dec26` (expiry): expired (auto-hidden; kept for history) → Confirm withdrawn vs extended on official page
- [medium] `amex-gola-sizzlers-dec26` (expiry): expired (auto-hidden; kept for history) → Confirm withdrawn vs extended on official page
- [medium] `amex-qmin-dec26` (expiry): expired (auto-hidden; kept for history) → Confirm withdrawn vs extended on official page
- [medium] `indusind-zepto-dec26` (expiry): expired (auto-hidden; kept for history) → Confirm withdrawn vs extended on official page
- [medium] `indusind-amazon-emi-dec26` (expiry): expired (auto-hidden; kept for history) → Confirm withdrawn vs extended on official page
- [medium] `hsbc-taj-vijaysales-2026` (expiry): expired (auto-hidden; kept for history) → Confirm withdrawn vs extended on official page
- [medium] `hsbc-travelone-zomato-2026` (expiry): expired (auto-hidden; kept for history) → Confirm withdrawn vs extended on official page
- [medium] `hsbc-taj-starbucks-2026` (expiry): expired (auto-hidden; kept for history) → Confirm withdrawn vs extended on official page
- [medium] `canara-zomato-2026` (expiry): expired (auto-hidden; kept for history) → Confirm withdrawn vs extended on official page
- [medium] `canara-bookmyshow-2026` (expiry): expired (auto-hidden; kept for history) → Confirm withdrawn vs extended on official page
- [medium] `canara-flipkarttravel-2026` (expiry): expired (auto-hidden; kept for history) → Confirm withdrawn vs extended on official page
- [medium] `visa-gap-2026` (expiry): expired (auto-hidden; kept for history) → Confirm withdrawn vs extended on official page
- [medium] `au-ixigo-emi-2026` (expiry): expired (auto-hidden; kept for history) → Confirm withdrawn vs extended on official page
- [medium] `axis-pepperfry-dec26` (expiry): expired (auto-hidden; kept for history) → Confirm withdrawn vs extended on official page
- [medium] `axis-tatacliq-emi-dec26` (expiry): expired (auto-hidden; kept for history) → Confirm withdrawn vs extended on official page
- [medium] `hdfc-ajioluxe-emi-dec26` (expiry): expired (auto-hidden; kept for history) → Confirm withdrawn vs extended on official page
- [medium] `icici-oppo-emi-dec26` (expiry): expired (auto-hidden; kept for history) → Confirm withdrawn vs extended on official page
- [medium] `visa-intune-dec26` (expiry): expired (auto-hidden; kept for history) → Confirm withdrawn vs extended on official page
- [medium] `visa-paytm-metro-dec26` (expiry): expired (auto-hidden; kept for history) → Confirm withdrawn vs extended on official page
- [medium] `hdfc-kaya-emi-dec26` (expiry): expired (auto-hidden; kept for history) → Confirm withdrawn vs extended on official page
- [medium] `hdfc-philips-versuni-emi-dec26` (expiry): expired (auto-hidden; kept for history) → Confirm withdrawn vs extended on official page
- [medium] `hdfc-my-nori-emi-dec26` (expiry): expired (auto-hidden; kept for history) → Confirm withdrawn vs extended on official page
- [medium] `hdfc-tatacliq-fashion-dec26` (expiry): expired (auto-hidden; kept for history) → Confirm withdrawn vs extended on official page
- [medium] `icici-vivo-emi-dec26` (expiry): expired (auto-hidden; kept for history) → Confirm withdrawn vs extended on official page
- [medium] `icici-zepto-emi-dec26` (expiry): expired (auto-hidden; kept for history) → Confirm withdrawn vs extended on official page
- [medium] `axis-apple-direct-dec26` (expiry): expired (auto-hidden; kept for history) → Confirm withdrawn vs extended on official page
- [medium] `axis-lenovo-emi-dec26` (expiry): expired (auto-hidden; kept for history) → Confirm withdrawn vs extended on official page
- [medium] `axis-paytm-travel-emi-dec26` (expiry): expired (auto-hidden; kept for history) → Confirm withdrawn vs extended on official page
- [medium] `axis-abhibus-dec26` (expiry): expired (auto-hidden; kept for history) → Confirm withdrawn vs extended on official page
- [medium] `axis-max-dec26` (expiry): expired (auto-hidden; kept for history) → Confirm withdrawn vs extended on official page
- [medium] `sbi-phonewale-dec26` (expiry): expired (auto-hidden; kept for history) → Confirm withdrawn vs extended on official page
- [medium] `sbi-nothing-dec26` (expiry): expired (auto-hidden; kept for history) → Confirm withdrawn vs extended on official page
- [medium] `sbi-oppo-dec26` (expiry): expired (auto-hidden; kept for history) → Confirm withdrawn vs extended on official page
- [medium] `kotak-tatacliq-dec26` (expiry): expired (auto-hidden; kept for history) → Confirm withdrawn vs extended on official page
- [medium] `kotak-income-tax-dec26` (expiry): expired (auto-hidden; kept for history) → Confirm withdrawn vs extended on official page
- [medium] `kotak-firstcry-dec26` (expiry): expired (auto-hidden; kept for history) → Confirm withdrawn vs extended on official page
- [medium] `indusind-paytm-dec26` (expiry): expired (auto-hidden; kept for history) → Confirm withdrawn vs extended on official page
- [medium] `indusind-agoda-emi-dec26` (expiry): expired (auto-hidden; kept for history) → Confirm withdrawn vs extended on official page
- [medium] `indusind-makemytrip-emi-dec26` (expiry): expired (auto-hidden; kept for history) → Confirm withdrawn vs extended on official page
- [medium] `yes-paytm-bills-dec26` (expiry): expired (auto-hidden; kept for history) → Confirm withdrawn vs extended on official page
- [medium] `yes-marquee-bookmyshow-bogo-dec26` (expiry): expired (auto-hidden; kept for history) → Confirm withdrawn vs extended on official page
- [medium] `federal-swiggy-dec26` (expiry): expired (auto-hidden; kept for history) → Confirm withdrawn vs extended on official page
- [medium] `federal-eazydiner-dec26` (expiry): expired (auto-hidden; kept for history) → Confirm withdrawn vs extended on official page
- [medium] `bobcard-swiggy-dec26` (expiry): expired (auto-hidden; kept for history) → Confirm withdrawn vs extended on official page
- [medium] `bobcard-lg-emi-dec26` (expiry): expired (auto-hidden; kept for history) → Confirm withdrawn vs extended on official page
- [medium] `canara-amazon-fashion-dec26` (expiry): expired (auto-hidden; kept for history) → Confirm withdrawn vs extended on official page
- [medium] `canara-amazon-fresh-dec26` (expiry): expired (auto-hidden; kept for history) → Confirm withdrawn vs extended on official page
- [medium] `hsbc-taj-eazydiner-2026` (expiry): expired (auto-hidden; kept for history) → Confirm withdrawn vs extended on official page
- [medium] `hsbc-travelone-adanione-dutyfree-2026` (expiry): expired (auto-hidden; kept for history) → Confirm withdrawn vs extended on official page
- [medium] `visa-qatar-airways-2026` (expiry): expired (auto-hidden; kept for history) → Confirm withdrawn vs extended on official page
- [medium] `visa-meesho-platinum-debit-2026` (expiry): expired (auto-hidden; kept for history) → Confirm withdrawn vs extended on official page
