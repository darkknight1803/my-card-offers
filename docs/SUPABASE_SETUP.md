# Supabase setup — manual steps for the owner

The app is local-first: it runs fully on-device with no backend. These steps
turn on real accounts + cross-device sync for the production site
<https://my-card-offers.netlify.app>. Everything here is done by hand in the
Supabase / Netlify dashboards — no code change is needed, and **no secret
ever goes into the repo or the frontend**.

> **Golden rule:** the frontend only ever gets the **publishable (anon)
> key**. Row Level Security (RLS) is what protects the data. Never put the
> `service_role` key or the database password in `.env`, Netlify env vars
> for this frontend, git, or chat.

## 1. Create / open the project

1. Go to <https://supabase.com> → your My Card Offers project (or create
   one; region **Mumbai / `ap-south-1`** for India).
2. Keep the project ref handy — it is the `<project-ref>` in
   `https://<project-ref>.supabase.co`.

## 2. Run the schema (once)

1. **SQL Editor → New query**.
2. Paste the whole of [`supabase/schema.sql`](../supabase/schema.sql) →
   **Run**. Expect success with no rows returned.
3. It creates 11 tables — `profiles`, `card_catalog`, `offers`,
   `user_cards`, `gift_cards`, `coupons`, `saved_offers`, `savings`,
   `reports`, `suggestions`, `notifications` — with RLS on every table, an
   admin role (`profiles.role`), a last-4-only CHECK constraint on
   `user_cards`, and anti-spam limits (20 reports+suggestions/day/user).
   It is safe to re-run: tables use `create table if not exists`.

## 3. Seed the catalogue (optional, idempotent)

The bundled 114 verified offers and 214-card catalog keep working as the
fallback, so seeding is optional. To serve them from Supabase instead:

1. **SQL Editor → New query** → paste [`supabase/seed.sql`](../supabase/seed.sql)
   → **Run**.
2. The seed is **idempotent** (upserts on conflict): running it again
   refreshes rows instead of duplicating them, so it is also how you push
   catalogue updates later.
3. Behaviour: when `offers` / `card_catalog` are non-empty the app reads
   from Supabase and labels the source in the UI; empty or unreachable
   tables fall back to the bundled seed automatically.

## 4. Gift-card PIN migration (optional, one-time)

Gift-card PINs are **local-only and never synced** — they stay on the
device that entered them. If an earlier build ever synced a PIN to the
cloud, null those values out:

1. **SQL Editor → New query** → paste the gift-PIN-nulling migration in
   `supabase/` (the migration file alongside `schema.sql` / `seed.sql`) →
   **Run**.
2. This only clears stored PIN values in `gift_cards` / `coupons`; it does
   not delete rows, codes or balances. PINs on users' devices are
   unaffected and keep working locally.

## 5. Auth URL configuration (required for production login)

**Authentication → URL Configuration:**

- **Site URL:** `https://my-card-offers.netlify.app`
- **Redirect URLs:** add
  - `https://my-card-offers.netlify.app`
  - `http://localhost:5173` (local dev)

Without this, confirmation / OAuth redirects land on the wrong origin.

## 6. Enable the Email provider

**Authentication → Providers → Email:** enable it.

- Decide on **"Confirm email"**: recommended **on** for public launch.
  The app handles the confirm-then-log-in flow either way.

## 7. Google provider (optional)

1. In Google Cloud Console, create an OAuth client (Web application).
2. Add the Supabase callback as an authorised redirect URI:
   `https://<project-ref>.supabase.co/auth/v1/callback`
3. **Authentication → Providers → Google** in Supabase: enable it and paste
   the Google client ID + secret **there** (never in this repo).
4. Until this is done, the app's Google button shows an honest error —
   nothing is faked.

## 8. First sign-up, then make yourself admin

1. Open <https://my-card-offers.netlify.app> and sign up with your email
   (confirm via the email link if confirmation is on). A trigger creates
   your `profiles` row automatically. First cloud sign-in offers to upload
   an existing on-device wallet.
2. **SQL Editor** → run (with your real email):

   ```sql
   update public.profiles set role = 'admin' where email = 'you@example.com';
   ```

3. Sign out and back in. Profile → Admin now publishes offers/catalog
   cards to all users, and reports/suggestions from signed-in users land
   in your review queue. Admin writes are enforced by RLS
   (`public.is_admin()`), not just hidden in the UI.

## 9. Verify Row Level Security

Quick checks in the **SQL Editor** / **Table Editor**:

```sql
-- RLS is on for every table (all rows should show rowsecurity = true):
select tablename, rowsecurity from pg_tables
where schemaname = 'public' order by tablename;

-- Policies exist per table:
select tablename, policyname, cmd from pg_policies
where schemaname = 'public' order by tablename, policyname;
```

Then sanity-check as a user: sign in with a second (non-admin) account and
confirm it sees only its own wallet, cannot see your rows, and cannot
write to `offers` / `card_catalog`. Catalogue tables are world-readable by
design; wallet tables are `user_id = auth.uid()` for every operation.

## 10. Environment variables (Netlify + local)

The app activates Supabase purely from two **public** env vars:

| Variable | Value | Where to get it |
|---|---|---|
| `VITE_SUPABASE_URL` | `https://<project-ref>.supabase.co` | Supabase → Project Settings → API |
| `VITE_SUPABASE_ANON_KEY` | publishable / anon key | Supabase → Project Settings → API |

- **Netlify:** Site settings → Environment variables → add both, then
  redeploy. (Deploys come from GitHub `main`; see README "Deploy".)
- **Local:** copy `.env.example` to `.env`, fill in the same two values,
  restart `npm run dev`. `.env` is gitignored — never commit it.
- **Never** use the `service_role` key here. If a key ever leaks, rotate
  it in Project Settings → API; the anon key is safe to expose only
  because RLS is on (step 9).

## 11. Rate limiting (recommended before public launch)

- Supabase dashboard: set Auth + API rate limits (suggested auth
  10/min/IP).
- SQL already caps submission spam (20 reports+suggestions/day/user).
- Put the site behind the host/CDN rate limit for public launch.

## Day-to-day behaviour once configured

- Local storage is the offline cache; every change saves locally first,
  then syncs. Failures queue in an outbox, retry on next sign-in, and are
  shown in the UI — never silent.
- PIN / admin-password hashes and gift-card PINs never leave the device.
- Deleting your account in-app removes your cloud wallet rows; removing
  the auth user itself is a dashboard action (Authentication → Users),
  because that needs the service-role key by design.

## Automatic offer discovery — future architecture (spec §18)

**Not implemented.** There is no crawler, scraper or auto-publish path, and
the UI never claims otherwise: the catalogue is curated manually (Admin
panel or `src/data/catalogue.ts`), every offer carrying its official
source link, terms and last-verified date.

If/when it is built, it must be a **backend** process — the frontend
cannot do this honestly. The intended shape:

1. **Discover:** a scheduled backend job (e.g. Supabase Edge Function on a
   cron, or a small worker) checks official sources only — bank offer
   pages, card-network pages, merchant offer pages.
2. **Extract + retain source:** parse candidate offers, always keeping the
   official source URL and fetch timestamp. Never invent details or URLs.
3. **Dedupe / diff:** compare against `public.offers`; flag new offers,
   changed terms and changed expiry instead of overwriting silently.
4. **Verification queue:** candidates land in a review queue (extending
   today's `suggestions` / admin review flow) with a status such as
   `under_review` / `source_changed`.
5. **Publish only after verification:** an admin verifies against the
   official page; only then does the offer become public with a fresh
   `last_verified` date. Expired offers keep hiding by date logic.

Until that exists, freshness is a manual workflow: verify on the official
page → add/update in Admin (or re-run the idempotent seed) → users report
wrong/expired offers into the same review queue.
