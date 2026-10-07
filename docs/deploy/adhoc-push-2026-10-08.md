# One-off pushes, 8 Oct 2026

Two pushes, sent by hand. Nothing here is a cron.

| Campaign | Who | Projected 7 Oct | Copy | Tap lands on |
|---|---|---|---|---|
| `no_log` | Finished onboarding, never logged an expense or balance check-in, 2+ days old, no daily reminder | 41 | **Your first log takes 10 seconds** / Tell Stash what you spent today and see how much you have a day. | Quick add |
| `stuck_onboarding` | Never finished onboarding, 1+ day old | 3 | **We miss you** / Finish setting up Stash in about a minute and see how much you have a day. | Onboarding (the route guard sends an unfinished account there) |

Both skip internal accounts, `notify_lifecycle = false`, `notification_state = 'denied'`,
anyone with no push token, and anyone who got any lifecycle push in the last 72 hours.
English copy only. Push has no marketing-email cap, so the 30-day campaign cap does not apply.
Why a push and not the email: every one of the 215 never-logged accounts got a campaign
email inside the last 30 days, so `adhoc-email`'s `no_expense_backlog` would skip all of them
until 27 Oct. Most of the 19 people who quit onboarding this fortnight are anonymous
(no email, no token), so only 3 can be reached.

No client change, no OTA.

## 1. Stage (inert until step 3)
1. Apply migration `20261008090000_adhoc_push_cohorts` by name through MCP `apply_migration`.
   Check: `select count(*) from public.get_push_no_log_cohort(now());` and
   `select count(*) from public.get_push_stuck_onboarding_cohort(now());`. Use today's numbers,
   not the table above.
2. Deploy `adhoc-push` (`verify_jwt = false`, in `supabase/config.toml`).
   Check it is ACTIVE with `list_edge_functions`.

## 2. Dry run (any hour; sends and claims nothing)
```sql
select net.http_post(
  url := 'https://inilmwnucqhxdnznlidt.supabase.co/functions/v1/adhoc-push',
  headers := jsonb_build_object('Content-Type','application/json','Authorization', public.cron_bearer('adhoc-push')),
  body := jsonb_build_object('campaign','no_log','dry_run',true)
) as request_id;
```
Run it again with `'campaign','stuck_onboarding'`. Read each answer by its own request id,
never the newest row (other pg_net jobs write to the same table):
```sql
select status_code, content from net._http_response where id = <request_id>;
```
Check `cohort`, `would_send`, `no_token` and `copy`.

## 3. Send (08:00 to 20:59 UTC only; a send outside it answers `skipped: quiet_hours`)
Same two statements with `'dry_run', false`. Each user is claimed in `lifecycle_messages`
(channel `push`, touch key `adhoc_push:<campaign>:2026-10`) before it goes out, so re-running a
campaign never sends twice. A total send failure releases the claims.

## 4. Verify
```sql
select touch_key, count(*) from public.lifecycle_messages
where touch_key in ('adhoc_push:no_log:2026-10','adhoc_push:stuck_onboarding:2026-10')
group by 1;
```
Taps show in PostHog as `lifecycle:adhoc_push:no_log:2026-10` and
`lifecycle:adhoc_push:stuck_onboarding:2026-10`. Whether a log followed within a day:
`scripts/metrics/lifecycle_message_effect.sql` (change its touch key list).
