# Backend design — local-first, Supabase wired (env-driven)

## Today (local mode, fully working)

- `src/services/api.ts` is the only data seam. UI code never touches
  storage directly.
- Local accounts: users registry in `localStorage`
  (`my-card-offers:users`) with salted SHA-256 password hashes — never
  plaintext. Each account (and the guest wallet) has isolated keys:
  `my-card-offers:u:<userId>:records` / `:settings`. Switching accounts
  switches namespaces; no account can read another's records through the
  app. (This is device-local isolation, not a security boundary against
  someone with full device/browser access — that is what the backend is
  for, and the UI says so.)
- Admin panel is local-password protected (salted hash in settings).
  Reports/suggestions/admin offers/catalog additions are local records.
- Offers catalogue and card catalog ship in code
  (`src/data/catalogue.ts`, `src/data/cardCatalog.ts`).

## Supabase (wired in code; activates with env vars)

`supabase/schema.sql` creates: `profiles` (with `role` user/admin),
`card_catalog`, `offers`, `user_cards`, `gift_cards`, `coupons`,
`saved_offers`, `savings`, `reports`, `suggestions`, `notifications`.

- **Per-user isolation:** Row Level Security on every table. Wallet tables:
  `user_id = auth.uid()` for all operations. Catalogue/offers:
  world-readable, admin-only writes (`public.is_admin()`).
  Reports/suggestions: insert/read own, admins read/update all.
- **Last-4 only, enforced in SQL:** `user_cards.last4 ~ '^[0-9]{4}$'`;
  no columns exist for full number/CVV/PIN.
- **Auth:** Supabase Email + Google (`src/services/supabase.ts`). A
  trigger auto-creates the `profiles` row on signup; the app reads
  `profiles.role` for admin gating. Google button is enabled when env
  vars are set and errors honestly until the provider is enabled in the
  dashboard. Local accounts remain as a clearly-labelled fallback.
- **Sync:** localStorage is the offline cache (per-user namespaces,
  cloud users under `supa:<uid>`). Mutations save locally, then push via
  `src/services/supabaseMapping.ts` row mapping; failures queue in a
  per-user outbox and surface in the UI. First sign-in offers to upload
  an existing guest/local wallet. PIN/admin hashes are stripped before
  settings sync. Catalogue reads prefer Supabase `offers`/`card_catalog`
  when non-empty, else the bundled verified seed (labelled in UI).
- **Rate limiting:** dashboard Auth/API limits (suggested auth 10/min/IP)
  + SQL anti-spam trigger (20 reports+suggestions/day/user) + CDN limit
  in front of the site at public launch.
- **Secrets:** only the anon (public) key ships to the browser; RLS is the
  protection. Service-role key never leaves the server/dashboard.

## Service-layer mapping (local → Supabase)

| `api.ts` today | Supabase equivalent |
|---|---|
| `getState()` | select own rows from wallet tables + profile settings |
| `upsertRecord/deleteRecord/restore/purge` | insert/update/soft-delete on the mapped table |
| `saveSettings` | update `profiles.settings` |
| `register/login/logout` | `supabase.auth.signUp/signInWithPassword/signOut` (+ Google OAuth) |
| `importState/clearAll/deleteAccount` | bulk insert / delete own rows / delete auth user (admin API) |
| catalogue constants | select from `offers` / `card_catalog` (public read) |
| admin records | `offers` writes + `reports`/`suggestions` updates (admin RLS) |

Implemented as described above; export/import JSON also syncs when
signed in. Account deletion clears cloud wallet rows in-app; deleting
the auth user needs the dashboard/service-role key by design.
