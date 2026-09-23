-- ============================================================================
-- No-expense backlog email (adhoc-email campaign `no_expense_backlog`)
-- STAGED. Run through Supabase MCP execute_sql, one statement at a time.
-- ============================================================================
-- Who: public.get_no_expense_backlog(now()), i.e. accounts at least 18 days
-- old with a confirmed email, not internal, not opted out, not suppressed, and
-- no real expense ever (migration 20260923100500). The ids are computed INSIDE
-- each invoking statement, so anyone who logged an expense, unsubscribed or
-- bounced since the dry run drops out by construction.
--
-- Needs: migrations 20260923100200, 20260923100450, 20260923100500 applied,
-- and adhoc-email redeployed with the `no_expense_backlog` campaign.
--
-- Dates (D7):
--   8 Oct  dry run: run everything below AS-IS (dry_run = true). Review each
--          response's would_send, would_be_capped, opted_out, unconfirmed,
--          suppressed and sample_copy. would_send already leaves out the
--          capped and opted-out ids, as the real send would.
--   9 Oct  gate: 2.2.7 is live (runbook §6: the iTunes lookup says 2.2.7+),
--          because the email says "Update the app". Otherwise hold.
--          send: change 'dry_run', true to 'dry_run', false in each chunk and
--          run the chunks in order, reading each response (by its
--          request_id) before the next.
--          (103 of the ~200 get the 1 Oct win-back; the 7-day marketing cap
--          lifts 8 Oct 10:00 UTC, so sending on 9 Oct avoids 'capped' skips.)
--
-- Chunks are FIXED user_id ranges (quarters of the uuid space), not
-- OFFSET pages. The list is live: between chunks a recipient can bounce
-- (resend-webhook adds a suppression), unsubscribe (notify_lifecycle_email =
-- false) or log an expense, and each of those removes them from
-- get_no_expense_backlog(). With OFFSET paging every later id would then move
-- up a place and the ids that crossed a page boundary would never be sent.
-- A range's members depend only on their own id, so someone dropping out only
-- shrinks their own range; nobody moves between chunks.
-- Auth user ids are random (v4), so the quarters are roughly equal: 45 / 55 /
-- 57 / 65 on 23 Sep (before the is_internal exclusion).
--
-- Each chunk must be 100 ids or fewer. adhoc-email sends in pairs with a 1.1s
-- pause: update_ios sent 32 in 23s on 22 Sep, so 100 is roughly 90s, inside
-- the edge function's 150s wall clock. pg_net's timeout is raised to 300s so
-- it never aborts a chunk mid-send. There is deliberately NO `limit`: a limit
-- would silently drop the overflow. If step 0 shows a chunk over 100, split
-- that range at its midpoint (e.g. '40000000-…' to '60000000-…' and
-- '60000000-…' to '80000000-…') and run the halves as two chunks.
-- An empty chunk is harmless: adhoc-email answers 400 user_ids_required.
--
-- Re-running a chunk is safe: the campaign sends with once = true, keyed on
-- touch_key 'adhoc:no_expense_backlog:2026-10'. So is re-running one after a
-- timeout: anyone already sent comes back as already_sent.
-- ============================================================================

-- ─── 0. How many, per chunk (read-only). Each must be <= 100. ───────────────
select case
         when user_id < '40000000-0000-0000-0000-000000000000' then 1
         when user_id < '80000000-0000-0000-0000-000000000000' then 2
         when user_id < 'c0000000-0000-0000-0000-000000000000' then 3
         else 4
       end as chunk,
       count(*)
from public.get_no_expense_backlog(now())
group by 1 order by 1;

-- ─── 1. Chunk 1: user_id below 40000000-… ───────────────────────────────────
select net.http_post(
  url := 'https://inilmwnucqhxdnznlidt.supabase.co/functions/v1/adhoc-email',
  headers := jsonb_build_object('Content-Type','application/json','Authorization', public.cron_bearer('adhoc-email')),
  body := jsonb_build_object('campaign','no_expense_backlog','dry_run',true,'user_ids',
    (select coalesce(jsonb_agg(user_id order by user_id), '[]'::jsonb)
       from public.get_no_expense_backlog(now())
      where user_id < '40000000-0000-0000-0000-000000000000')),
  timeout_milliseconds := 300000) as request_id;
-- then read THIS chunk's response by the request_id the call returned (other
-- pg_net cron jobs write to the same table all hour). No row yet = still
-- running (about 90s for 100 ids): re-run the read until it appears.
select status_code, timed_out, error_msg, content::text
from net._http_response where id = <request_id>;

-- ─── 2. Chunk 2: 40000000-… up to 80000000-… ────────────────────────────────
select net.http_post(
  url := 'https://inilmwnucqhxdnznlidt.supabase.co/functions/v1/adhoc-email',
  headers := jsonb_build_object('Content-Type','application/json','Authorization', public.cron_bearer('adhoc-email')),
  body := jsonb_build_object('campaign','no_expense_backlog','dry_run',true,'user_ids',
    (select coalesce(jsonb_agg(user_id order by user_id), '[]'::jsonb)
       from public.get_no_expense_backlog(now())
      where user_id >= '40000000-0000-0000-0000-000000000000'
        and user_id <  '80000000-0000-0000-0000-000000000000')),
  timeout_milliseconds := 300000) as request_id;
-- then read THIS chunk's response by the request_id the call returned (other
-- pg_net cron jobs write to the same table all hour). No row yet = still
-- running (about 90s for 100 ids): re-run the read until it appears.
select status_code, timed_out, error_msg, content::text
from net._http_response where id = <request_id>;

-- ─── 3. Chunk 3: 80000000-… up to c0000000-… ────────────────────────────────
select net.http_post(
  url := 'https://inilmwnucqhxdnznlidt.supabase.co/functions/v1/adhoc-email',
  headers := jsonb_build_object('Content-Type','application/json','Authorization', public.cron_bearer('adhoc-email')),
  body := jsonb_build_object('campaign','no_expense_backlog','dry_run',true,'user_ids',
    (select coalesce(jsonb_agg(user_id order by user_id), '[]'::jsonb)
       from public.get_no_expense_backlog(now())
      where user_id >= '80000000-0000-0000-0000-000000000000'
        and user_id <  'c0000000-0000-0000-0000-000000000000')),
  timeout_milliseconds := 300000) as request_id;
-- then read THIS chunk's response by the request_id the call returned (other
-- pg_net cron jobs write to the same table all hour). No row yet = still
-- running (about 90s for 100 ids): re-run the read until it appears.
select status_code, timed_out, error_msg, content::text
from net._http_response where id = <request_id>;

-- ─── 4. Chunk 4: c0000000-… and above ───────────────────────────────────────
select net.http_post(
  url := 'https://inilmwnucqhxdnznlidt.supabase.co/functions/v1/adhoc-email',
  headers := jsonb_build_object('Content-Type','application/json','Authorization', public.cron_bearer('adhoc-email')),
  body := jsonb_build_object('campaign','no_expense_backlog','dry_run',true,'user_ids',
    (select coalesce(jsonb_agg(user_id order by user_id), '[]'::jsonb)
       from public.get_no_expense_backlog(now())
      where user_id >= 'c0000000-0000-0000-0000-000000000000')),
  timeout_milliseconds := 300000) as request_id;
-- then read THIS chunk's response by the request_id the call returned (other
-- pg_net cron jobs write to the same table all hour). No row yet = still
-- running (about 90s for 100 ids): re-run the read until it appears.
select status_code, timed_out, error_msg, content::text
from net._http_response where id = <request_id>;

-- ─── After the 9 Oct send (read-only) ───────────────────────────────────────
-- select count(*) from public.lifecycle_messages where touch_key = 'adhoc:no_expense_backlog:2026-10';
-- select count(*) filter (where clicked_at is not null) as clicked, count(*) as sent
-- from public.lifecycle_messages where touch_key = 'adhoc:no_expense_backlog:2026-10';
--
-- Who in the backlog did NOT get it (capped, send_failed, or crossed the
-- 18-day line after their chunk ran). Re-running a chunk retries them:
-- select b.user_id
-- from public.get_no_expense_backlog(now()) b
-- where not exists (select 1 from public.lifecycle_messages m
--                   where m.user_id = b.user_id and m.channel = 'email'
--                     and m.touch_key = 'adhoc:no_expense_backlog:2026-10')
-- order by b.user_id;
