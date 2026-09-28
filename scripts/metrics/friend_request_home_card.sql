-- Friend-request Home card: does answering from Home change anything?
-- READ-ONLY. Run through Supabase MCP execute_sql (project inilmwnucqhxdnznlidt).
--
-- Replace {{SINCE}} with the moment the card went live, quoted, e.g.
-- '2026-10-01 10:00+00': the first real `friend_request_card_shown` in PostHog
-- (never a request_id of 'sim', which is the 2026-09-28 simulator check).
--
-- Per request, not per period: a request counts once it is 7 days old, and
-- its outcome is "answered within 7 days" (accepted or declined). Periods by
-- creation date would credit an old request the card finally got answered to
-- the baseline, and a request younger than 7 days cannot have stranded yet.
--
-- Baseline on 2026-09-28 (real people on both sides, profiles.is_internal
-- excluded): 8 requests ever, 5 answered, 3 still pending after 19 to 50 days.
-- Last real request: 9 Sep. About two a month.
--
-- What the DB cannot say: WHERE a request was answered. That is PostHog,
-- `friend_request_responded` broken down by `source` ('home_card' |
-- 'friends_screen'), joined to this table by request_id to drop internal
-- accounts. Rows the sender withdrew (cancel_friend_request) or a friend later
-- removed (remove_friend) are deleted, so they are missing from both periods.
--
-- Decision rule, written before the data:
--   * Fewer than 5 real requests in `after` that are 7+ days old: too thin to
--     call. Keep the card (it is invisible when nothing is pending) and look
--     again in 4 weeks.
--   * Otherwise REMOVE it if fewer than 2 of those requests were answered from
--     the card (PostHog source = 'home_card'); KEEP it if 2 or more were.
--   * Either way, compare answered_within_7d / eligible after vs before. A
--     drop means requests strand more since the Friends tab left the bar (same
--     change, 2026-09-28), whatever the card does: say so.

with r as (
  select fr.*,
         case when fr.created_at >= {{SINCE}}::timestamptz then 'after' else 'before' end as period,
         fr.created_at <= now() - interval '7 days' as eligible
  from public.friend_requests fr
  join public.profiles rp on rp.id = fr.recipient_id
  join public.profiles sp on sp.id = fr.sender_id
  where not coalesce(rp.is_internal, false)
    and not coalesce(sp.is_internal, false)
)
select period,
       count(*)                                                          as requests,
       count(*) filter (where eligible)                                  as eligible_7d_old,
       count(*) filter (where eligible and status in ('accepted', 'rejected')
                          and updated_at - created_at <= interval '7 days') as answered_within_7d,
       count(*) filter (where eligible and status = 'rejected')          as declined,
       count(*) filter (where eligible and status = 'pending')           as still_pending,
       round((percentile_cont(0.5) within group (
               order by extract(epoch from (updated_at - created_at)) / 3600)
             filter (where status in ('accepted', 'rejected')))::numeric, 1) as median_hours_to_answer
from r
group by period
order by period desc;
