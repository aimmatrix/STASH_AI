-- ============================================================================
-- No-expense backlog email (adhoc-email campaign `no_expense_backlog`)
-- STAGED. Run through Supabase MCP execute_sql, one statement at a time.
-- ============================================================================
-- Who: public.get_no_expense_backlog(now()) — accounts at least 18 days old,
-- confirmed email, not internal, not opted out, not suppressed, and no real
-- expense ever (migration 20260923100500). The ids are computed INSIDE each
-- invoking statement, so anyone who logged an expense since the dry run drops
-- out by construction.
--
-- Needs: migrations 20260923100200, 20260923100300, 20260923100500 applied,
-- and adhoc-email redeployed with the `no_expense_backlog` campaign.
--
-- Dates (D7):
--   8 Oct  dry run: run everything below AS-IS (dry_run = true). Review each
--          response's would_send, unconfirmed, suppressed and sample_copy.
--   9 Oct  send: change 'dry_run', true to 'dry_run', false in each chunk and
--          run the chunks in order, reading each response before the next.
--          (103 of the ~200 get the 1 Oct win-back; the 7-day marketing cap
--          lifts 8 Oct 10:00 UTC, so sending on 9 Oct avoids 'capped' skips.)
--
-- Chunks are 100 ids (ordered by user_id, so offsets are stable across runs:
-- sending creates no transactions). adhoc-email sends in pairs with a 1.1s
-- pause: update_ios sent 32 in 23s on 22 Sep, so 100 is roughly 90s, inside
-- the edge function's 150s wall clock. pg_net's timeout is raised to 300s so
-- it never aborts a chunk mid-send. Add a chunk (offset 300, ...) if the count
-- is over 300.
-- An empty chunk is harmless: adhoc-email answers 400 user_ids_required.
--
-- Re-running a chunk is safe: the campaign sends with once = true, keyed on
-- touch_key 'adhoc:no_expense_backlog:2026-10'.
-- ============================================================================

-- ─── 0. How many (read-only) ────────────────────────────────────────────────
select count(*) from public.get_no_expense_backlog(now());

-- ─── 1. Chunk 1: offset 0 ───────────────────────────────────────────────────
select net.http_post(
  url := 'https://inilmwnucqhxdnznlidt.supabase.co/functions/v1/adhoc-email',
  headers := jsonb_build_object('Content-Type','application/json','Authorization', public.cron_bearer('adhoc-email')),
  body := jsonb_build_object('campaign','no_expense_backlog','dry_run',true,'user_ids',
    (select coalesce(jsonb_agg(user_id), '[]'::jsonb) from (select user_id from public.get_no_expense_backlog(now()) order by user_id limit 100 offset 0) s)),
  timeout_milliseconds := 300000);
-- then, once it has finished:
select status_code, content::text from net._http_response order by created desc limit 1;

-- ─── 2. Chunk 2: offset 100 ─────────────────────────────────────────────────
select net.http_post(
  url := 'https://inilmwnucqhxdnznlidt.supabase.co/functions/v1/adhoc-email',
  headers := jsonb_build_object('Content-Type','application/json','Authorization', public.cron_bearer('adhoc-email')),
  body := jsonb_build_object('campaign','no_expense_backlog','dry_run',true,'user_ids',
    (select coalesce(jsonb_agg(user_id), '[]'::jsonb) from (select user_id from public.get_no_expense_backlog(now()) order by user_id limit 100 offset 100) s)),
  timeout_milliseconds := 300000);
-- then, once it has finished:
select status_code, content::text from net._http_response order by created desc limit 1;

-- ─── 3. Chunk 3: offset 200 (the count was ~205 on 23 Sep) ──────────────────
select net.http_post(
  url := 'https://inilmwnucqhxdnznlidt.supabase.co/functions/v1/adhoc-email',
  headers := jsonb_build_object('Content-Type','application/json','Authorization', public.cron_bearer('adhoc-email')),
  body := jsonb_build_object('campaign','no_expense_backlog','dry_run',true,'user_ids',
    (select coalesce(jsonb_agg(user_id), '[]'::jsonb) from (select user_id from public.get_no_expense_backlog(now()) order by user_id limit 100 offset 200) s)),
  timeout_milliseconds := 300000);
-- then, once it has finished:
select status_code, content::text from net._http_response order by created desc limit 1;

-- ─── After the 9 Oct send (read-only) ───────────────────────────────────────
-- select count(*) from public.lifecycle_messages where touch_key = 'adhoc:no_expense_backlog:2026-10';
-- select count(*) filter (where clicked_at is not null) as clicked, count(*) as sent
-- from public.lifecycle_messages where touch_key = 'adhoc:no_expense_backlog:2026-10';
