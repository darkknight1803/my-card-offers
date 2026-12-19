-- ============================================================================
-- 24/7 RESEARCH SCHEDULING — Supabase pg_cron + pg_net (OWNER RUNS MANUALLY)
-- ----------------------------------------------------------------------------
-- NOT executed by Muse. Prerequisites (docs/RESEARCH_ENGINE.md):
--   1. Backup, then run schema.sql, audit-hardening, gift-pin,
--      migration-2026-12-research.sql, migration-2026-12-ultimate-research.sql
--   2. Deploy Edge Function:  supabase functions deploy offer-research
--   3. Secrets (never commit): RESEARCH_CRON_SECRET, optional AI key.
--      Store the same secret in Vault for pg_net (step below).
--   4. Enable extensions pg_cron + pg_net (Dashboard → Database → Extensions,
--      or the create extension lines below if your role permits).
-- Schedules are STAGGERED (UTC; IST = UTC+5:30) and only INSERT queue rows +
-- ping the Edge Function — the function claims with a lease, so overlapping
-- pings can never double-run a job. Idempotency keys are per-slot.
-- To pause everything: update public.research_budget set paused = true;
-- (Edge Function checks it) and/or select cron.unschedule(jobname) ...
-- ============================================================================

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- Store secrets in Vault ONCE (replace placeholders in SQL Editor only;
-- never commit real values):
--   select vault.create_secret('<RESEARCH_CRON_SECRET>', 'research_cron_secret');
--   select vault.create_secret('https://<PROJECT_REF>.supabase.co', 'project_url');

create or replace function public.enqueue_research(p_kind text, p_target text, p_priority numeric)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.research_budget where id = 1 and paused) then return; end if;
  insert into public.research_jobs (kind, target, priority_score, idempotency_key)
  values (p_kind, p_target, p_priority,
          p_kind || ':' || p_target || ':' || to_char(now() at time zone 'utc', 'YYYY-MM-DD-HH24'))
  on conflict (idempotency_key) where idempotency_key is not null do nothing;
  perform net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url')
           || '/functions/v1/offer-research',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-research-secret', (select decrypted_secret from vault.decrypted_secrets
                            where name = 'research_cron_secret')),
    body := jsonb_build_object('kind', p_kind, 'target', p_target));
end $$;
revoke all on function public.enqueue_research(text, text, numeric) from public, anon, authenticated;

-- Spec §10 schedule (staggered minutes to avoid thundering herd):
select cron.schedule('mco-bank-offers-6h',    '7 */6 * * *',  $$select public.enqueue_research('bank','',80)$$);
select cron.schedule('mco-merchant-6h',       '17 */6 * * *', $$select public.enqueue_research('merchant','',75)$$);
select cron.schedule('mco-expiry-6h',         '27 */6 * * *', $$select public.enqueue_research('expiry','',90)$$);
select cron.schedule('mco-reverify-12h',      '37 */12 * * *',$$select public.enqueue_research('reverify','',85)$$);
select cron.schedule('mco-giftcards-12h',     '47 */12 * * *',$$select public.enqueue_research('gift-cards','',60)$$);
select cron.schedule('mco-cards-daily',       '13 1 * * *',   $$select public.enqueue_research('cards','',55)$$);       -- 06:43 IST
select cron.schedule('mco-merchants-daily',   '23 1 * * *',   $$select public.enqueue_research('merchants','',50)$$);   -- 06:53 IST
select cron.schedule('mco-quality-daily',     '33 2 * * *',   $$select public.enqueue_research('quality','',65)$$);     -- 08:03 IST
select cron.schedule('mco-brokenlinks-daily', '43 2 * * *',   $$select public.enqueue_research('broken-links','',45)$$);
select cron.schedule('mco-fullreview-weekly', '53 3 * * 0',   $$select public.enqueue_research('full-review','',70)$$); -- Sun 09:23 IST

-- Verify after setup (owner): select jobname, schedule, active from cron.job
-- where jobname like 'mco-%';  and watch public.research_runs for finished rows.
-- Unschedule example: select cron.unschedule('mco-bank-offers-6h');
