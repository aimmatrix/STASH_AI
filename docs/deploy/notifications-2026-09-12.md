# Notifications: why users stopped getting them, and what ships how (2026-09-12)

## Ground truth (live DB + PostHog, 12 Sep)
- 46 users active in the last 14 days. Early cohort (signed up before 1 Jul): 24 active,
  15 with a push token, 13 fresh (<14d) — tokens are fine — and **0 server pushes in 30 days**.
- New cohort (signed up after 25 Aug): 22 active, **1** with a push token.
- 79 of 92 new users had exactly one active day (PostHog). Session 1 is the only shot.
- `push_token_register_failed` has fired 0 times ever: registration works when reached.
- Cron run summaries (net._http_response): lifecycle-push `cohort 28, push_sent 0`;
  notify-runway-daily `skipped: flag_off` every hour; card alerts `checked 0`.
- day-0/day-1 lifecycle touches last sent 3-4 Jul — the week the dashboard prompt
  became a "secondary prompt" behind the modal gate (commits a48ff3eb / 5120a3e0).

## Fault A — new users never reach the OS permission ask (CLIENT, fixed here)
The dashboard `NotificationPrePrompt` was one 2.5s timer that checked the modal
gate once and gave up, racing the roast invite (1.8s), coach card (2.2s) and the
native Pro-welcome modal. No analytics existed, so nobody saw it losing.
Fix (commit on main): `notifPromptPending` — eligibility is decided once, every
other secondary prompt yields to it, and it shows at the first free moment after
hero + walkthrough, re-evaluated on every modal-state change. Events:
`notif_preprompt_shown`, `notif_preprompt_action{enable|dismiss}`,
`notif_permission_result{status}`. Also `refreshPushTokenIfGranted` on app
foreground (6h throttle) so a grant made via the reminder editors' raw OS prompt
registers a token without waiting for a cold start.
Sim-verified on a fresh account: hero → walkthrough → pre-prompt (≤6s) → OS dialog →
Allow → token row written → roast invite after. All 3 events landed in PostHog.

### Ship it — JS only, so an OTA reaches every 2.2.4 install
2.2.4 is the live store version and app.json is 2.2.4 (runtimeVersion policy = appVersion).
```
# from a CLEAN checkout of the pushed commit — the working tree also carries the
# uncommitted scanner/statement_scan work whose migration is not live yet
git stash -u          # or use a fresh worktree of origin/main
eas update --channel production --message "notif ask is first-run step + token self-heal"
git stash pop
```
Watch after 24h: PostHog `notif_preprompt_shown` vs `notif_permission_result`,
and `select count(*) from push_tokens where created_at > now() - interval '1 day'`.

## Fault B — early users have tokens but the server sends them nothing (SERVER, staged)
Steady state after day 15 has no server touch at all:
- lifecycle-push drip ends at 360h (d8_winback), and the inactivity ladder
  (inactive_2d/7d/21d) is behind `INACTIVITY_PUSH_ENABLED` (off).
- notify-runway-daily (morning "days of money left" push) shipped dormant behind
  `RUNWAY_DAILY_PUSH_ENABLED` — the cron already runs hourly and no-ops.
- notify-card-alerts / large-transaction / family need linked data most users lack.
Local notifications (daily check-in 20:30, weekly summary) only get scheduled on days
the app is opened, so they don't reach someone who has drifted.

Both switches below send real pushes to real users. User fires, not Claude.
```
# Option 1 (recommended first): morning runway push for users with a plan
supabase secrets set RUNWAY_DAILY_PUSH_ENABLED=true --project-ref inilmwnucqhxdnznlidt
# Option 2: dormant-user win-back ladder (2d / 7d / 21d since last open)
supabase secrets set INACTIVITY_PUSH_ENABLED=true --project-ref inilmwnucqhxdnznlidt
```
Secrets are read per invocation — no redeploy. Verify next hour:
`select created, left(content,200) from net._http_response order by created desc limit 10;`
(runway row should stop saying flag_off; lifecycle row shows `inactivity_enabled: true`).
Rollback = `supabase secrets unset <NAME>`.

## Side finding (not fixed): email sign-up returns 500
`POST /auth/v1/signup` with an email+password returned
`{"code":500,"error_code":"unexpected_failure","msg":"Error sending confirmation email"}`
on 12 Sep 01:22Z. Confirm-email is on and the SMTP/Resend send failed. auth.users
shows no sign-ups of any provider since 6 Sep. Check Auth → SMTP settings and the
Resend quota (the friend-request email hit a Resend 429 daily cap on 10 Sep).
