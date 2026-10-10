# Ops visibility and release reach (S4, 10 Oct 2026)

Branch `feat/ops-visibility`, off `origin/main` 6b7f9c0a. Source evidence: the 10 Oct production snapshot in
`stash-data-2026-10/s4-ops/` and the 9-10 Oct audit (sections 6.7, 12.2, 12.4, 12.5). **Nothing here is applied,
deployed or published.** The order for whoever does that is at the end.

## 1. Background job outcomes

### The problem in one line

For an `http_post` cron job, `cron.job_run_details` says "succeeded" the moment pg_net *queues* the call. The real
answer lives in `net._http_response`, which pg_net empties after 6 hours and which has no key back to the job. A repeat
of the 6 Sep incident (every scheduled function answering 401 for days) would show nothing.

### What the migration does (`20261010150000_cron_http_outcomes.sql`)

1. `public.cron_http_post(job, fn, timeout_ms, body)` makes the same call the jobs made (same URL, per-function bearer,
   body) and also stores the request id in `public.cron_http_calls`. That id is the missing key, so a response is tied to
   its job exactly instead of being guessed from the minute and the body shape.
2. The 16 active HTTP jobs are rewritten to call it. Schedules are untouched. The old command of each is kept in
   `public.cron_http_job_backup`. A job that is missing, or no longer posts straight to its function, is skipped, so
   re-running the migration changes nothing.
3. Hourly job `ops-collect-cron-http-outcomes` (:50) copies each response into `cron_http_calls` before the 6 h limit,
   copies failed SQL cron runs into `cron_sql_failures` (before the 7-day prune), and sends **one Expo push to the owner
   devices in `ops_alert_recipients`** if anything new failed (any non-2xx, timeout, connection error, or a response that
   never arrived). Each failure is announced once.
4. `public.cron_http_status_counts` gives per-job, per-day, per-status counts. Service role only.
5. `public.send_ops_test_alert()` proves the owner is reachable.

### Why Expo push is the channel

It is the cheapest channel that already exists: `push_tokens` and exp.host are what every `notify-*` function uses, the
Expo send needs no credential, and a SQL-to-exp.host call does not depend on the edge runtime being healthy, which is
exactly what is being watched. No new vendor, no new edge function, no email domain reputation at stake. Two owner
accounts are seeded into `ops_alert_recipients` (the two ids `adhoc-email` already treats as owner). If neither has a
push token the failure is still recorded and the alert log says `recipients = 0`; the reachability check below catches
that before it matters.

Not covered, deliberately: a function that returns 200 but did nothing useful (`{"skipped":"flag_off"}` is 200), and an
edge function failing on an *app* call rather than a cron call (the 402s from `net-worth`, below).

### Timeouts

`personality-engine` took 5.8 s and `lifecycle-push` up to 4.9 s (7 s per the audit) against pg_net's 5 s default, and
every edge call cold-boots. Both are raised to **30 s**. `summer-week-close` already had 30 s. A pg_net timeout only
abandons the wait: the function keeps running, so before this a slow run looked like a failure and a success at once.
Every other job keeps 5 s; none is near it (largest observed: `notify-large-transaction` max 2.1 s).

### All HTTP cron jobs

| Job | Schedule (UTC) | Timeout before → after | Function and what it serves | Note |
|---|---|---|---|---|
| truelayer-sync-all | daily 05:00 | 5 s → 5 s | `truelayer-cron-sync`: daily TrueLayer bank sync | The only TrueLayer connection is revoked; candidate to unschedule (audit 12.5) |
| notify-large-transaction | every 30 min | 5 s → 5 s | Push for large outflows | 29 alerts ever sent; the function header still says "every 5 minutes" |
| notify-card-payments | daily 14:00 | 5 s → 5 s | Credit-card minimum-payment reminders | |
| notify-card-alerts | hourly :00 | 5 s → 5 s | Card alerts: utilisation, price rises, overdue | |
| **lifecycle-push** | hourly :00 | 5 s → **30 s** | D0-D14 lifecycle and win-back drip (push + email); also sweeps Expo receipts | Slowest user-facing cron |
| notify-merchant-nudge | Sundays 18:00 | 5 s → 5 s | Weekly "smart swap" merchant push, max once per 28 days per person | |
| **personality-engine** | daily 03:15 | 5 s → **30 s** | Money personality recompute for active Pro users, drift push | 5.8 s observed |
| payday-autosave | daily 06:00 | 5 s → 5 s | Sweeps a set amount into a pot on payday | |
| notify-runway-daily | hourly :10 | 5 s → 5 s | Morning runway push (flag off) | See section 2 |
| challenge-daily-eval | hourly :25 | 5 s → 5 s | Group challenge day evaluation (flag off) | Also a no-op every hour |
| summer-week-close | Sundays 23:05 | 30 s → 30 s | Summer challenge weekly close | Campaign ended; body `{}` preserved |
| notify-family-limits | hourly :20 | 5 s → 5 s | Family spending-limit alerts | |
| winback-monthly | 1st of month 10:00 | 5 s → 5 s | "Why did you stop?" email to dormant users | |
| notify-split-reminder | daily 10:20 | 5 s → 5 s | Split-bill settle-up reminders | |
| notify-app-update | daily 10:30 | 5 s → 5 s | "Update available" push, once per store version per person | |
| notify-friend-request-reminder | daily 10:40 | 5 s → 5 s | 48 h friend-request reminder (push + email) | |
| tips-announce-email-oneshot | 9 Sep 12:00 (inactive) | 300 s | One-shot email | Left untouched |

The 12 SQL-only jobs (goal chat summariser every 2 min, large purges, `reconcile-stale-pro`, points decay and so on) are
covered by the `cron_sql_failures` check only. Job 28 `prune-net-http-response` (deletes rows older than 2 days) is
redundant: pg_net's own 6 h TTL always wins. Leave it; it is harmless.

### Checks before and after applying

Before: `select jobid, jobname, active, schedule from cron.job where command like '%net.http_post%' order by jobid;`
should list the 16 names above as active. After, wait for the next top of the hour, then
`select job, timeout_ms, status_code, outcome from public.cron_http_calls order by requested_at desc limit 20;`
(`status_code` fills in on the next :50 run, or run `select public.collect_cron_http_outcomes();`).
**Reachability:** `select public.send_ops_test_alert();` must return `sent_to >= 1` and the owner's phone must show
"Stash ops: test alert". `sent_to = 0` means neither owner account has a push token: open the app on the owner phone and retry.

### Rollback

Each rewritten job's previous command is in `public.cron_http_job_backup`. To undo, call `cron.alter_job` for each backup
row with its `old_command`, then `cron.unschedule('ops-collect-cron-http-outcomes')`. The new tables can stay. Nothing
else depends on the wrapper.

## 2. notify-runway-daily: gate and dedupe (recommendation: add both, keep the schedule)

Today the job fires hourly at :10, the function returns `{"skipped":"flag_off"}` every time, and it has **no hour gate and
no per-user dedupe**. Flipping `RUNWAY_DAILY_PUSH_ENABLED` would push every user with an active runway 24 times a day.

**Recommendation: fix the function and leave the cron as it is**, rather than unscheduling. The hourly cadence is what
makes a per-user *local* morning possible (every time zone gets a run inside its own 08:00-10:59), which is the product
intent in the file header. Unscheduling would save 24 no-op calls a day but leave the same trap for whoever re-schedules
it. If the owner decides the runway push is not worth keeping (7 people have ever used runways), unscheduling is one
statement and the guards are harmless.

Implemented:

- **Hour gate** (`_shared/runwayDailyPush.ts`): a user is only pushed in runs that land in their local 08:00-10:59
  (`profiles.timezone`; none stored means UTC, as everywhere else server-side). The first run in the window sends; the
  other two are retries.
- **Dedupe** (`20261010150100_runway_daily_push_log.sql`): one push per user per local calendar day, claimed in
  `runway_daily_push_log` (unique `user_id, local_date`) *before* sending. A claim is deleted only when Expo rejected
  every message, so a total failure retries next hour inside the window. **If the table is missing the function sends
  nothing** (fails closed), so deploying it before the migration is safe but useless.
- One runway per user (the newest), and one push per user rather than per runway.
- Still dormant: the flag check is unchanged and still runs after authentication.

Before the flag is ever flipped, two things this change does **not** do: there is still no per-user opt-out toggle
(plan section 9 asks for "a working opt-out" for discretionary pushes), and there is no check against other pushes the
same person got that day. Both belong with the decision to switch it on.

## 3. Sentry

### Changed (`lib/sentry.ts`, JavaScript only)

- **Simulators and emulators get their own environment.** A Release bundle on a simulator used to report as
  `production`: 66 of the 74 events in the last 14 days (89%) and the whole of GA-F. Sentry's native device context says
  `simulator: true` before `beforeSend` runs, so the event is re-labelled `simulator`. Real devices stay `production`;
  dev builds stay `development` (and are disabled). Alert rules and "new issue" notifications that filter on
  `environment:production` then only see real devices.
- **A scrubbing exception no longer drops the event.** Before: `beforeSend` returned `null` if scrubbing threw, so 38
  launch-crash events on 16-20 Sep were lost while the crash was being diagnosed. Now it builds a new event from fields
  that cannot hold user content: release, build, level, environment, device/OS/app context, exception *type*, stack
  frames (file, function, line) and string tags, marked `scrub_failed: true` with the message
  `[event content dropped: scrubber failed]`. Messages, exception text, breadcrumbs, request, user and extra are
  left behind. If even that fails, a bare marker event is sent. It never returns `null`. Breadcrumbs and transactions
  still fail closed (a dropped breadcrumb or transaction costs nothing a crash report needs).
- Tests: `sentryEnvironmentAndScrub` (new), plus an assertion in `sentryBootstrapGuard`. `sentryReleaseTest` is unchanged
  and passes.

### Verify on a Release build before trusting it

On a Release build on the simulator, use the hidden Sentry check; the event should arrive with environment `simulator`.
On a real device it should arrive as `production`. The unit tests prove the logic, not that the native layer sets
`simulator` on every device.

### Old issues the owner should resolve "in next release" (not changed by me)

Resolving "in the next release" means a later sighting in a newer release shows up as a regression instead of an
"ongoing" old issue, and the new-issue alert fires. No issue has ever been resolved, so none of these can alert today.

| Issue | Title | Why | Action |
|---|---|---|---|
| REACT-NATIVE-GA-8 | `Cannot read property 'supabase' of undefined` | 16-21 Sep launch crash class (`eas update` dropped `.env`), fixed, silent 19 days | **Resolve in next release** |
| REACT-NATIVE-GA-9 | `Missing EXPO_PUBLIC_SUPABASE_ANON_KEY` (fatal) | Same incident | **Resolve in next release** |
| REACT-NATIVE-GA-2 | `[envCheck] Missing REQUIRED environment variables` | Same incident; the guard worked as designed | **Resolve in next release** |
| REACT-NATIVE-GA-A | `Internal server error` (`mapProxyHttpError`) | `gemini-proxy` 500s of 17-18 Sep, fixed | **Resolve in next release** |
| REACT-NATIVE-GA-J | `crypto.getRandomValues() not supported` (Android, fatal) | The polyfill fix is merged (PR #62) but the OTA is prepared, not published | **Leave open until that OTA is live and a cold launch is verified, then resolve in next release** |
| REACT-NATIVE-GA-F | `getValueWithKeyAsync has failed` (53 events) | 100% simulator SecureStore noise | Archive / ignore (it will not recur as `production` once this ships) |
| REACT-NATIVE-GA-D | same error | 13 of 14 simulator | Archive / ignore |
| REACT-NATIVE-GA-C, GA-7 | `FunctionsFetchError` | App backgrounded mid-request; SDK transport noise | Archive / ignore |
| REACT-NATIVE-GA-B, GA-H | manual diagnostics | Created by the hidden Sentry check, not real errors | Delete (audit 12.2) |
| REACT-NATIVE-GA-G | `Edge Function returned a non-2xx` (`mapProxyHttpError`) | 4 events from internal Android builds, still plausible | Leave open |
| REACT-NATIVE-GA-E | `WatchdogTermination` | One real-device event on 2.3.1, 1 Oct | Leave open; resolve if it does not recur |

Owner-side Sentry settings this branch cannot do: an issue alert for new/regressed issues scoped to
`environment:production`, a crash-free-sessions alert, and cron monitors. Plan section 9 asks that "an alert reaches the
owner" be *verified*: trigger the hidden check on a real device and confirm the email.

## 4. App-update reach

- `scripts/ops/sql/version-report.sql`: people per version and platform over 30 days (anonymous and internal excluded,
  counts only), how many sit on a runway that is still being published to, and how complete the version column is.
- `docs/ops/build-runtime-map.md`: each build, its OTA runtime, what update surfaces it has, and why 2.2.6 is out of
  reach for an OTA from `main`.
- **Soft update prompt** (`components/SoftUpdatePrompt.tsx`, `lib/softUpdatePrompt.ts`, wired into Home): one dismissible
  prompt per store release, "A new version of Stash is ready" with "Update now" (App Store / Google Play) and "Not now".
  Behind every other prompt and the quiet first days, stamped when shown, through `ScreenOverlay`, translated in all 7
  languages, with no new event (`lib/analytics.ts` is owned by another session, so use the autocapture labels
  `soft-update.update` / `soft-update.later` or ask for a `softUpdateShown` event).
  - **iOS** compares the installed version with the store lookup the banner already uses. **Android needs one row**: an
    `app_config` key `latest_android_version` holding the version string live on Google Play (for example `"2.3.2"`),
    set by hand when a version reaches Production. No row, no prompt. Android is 2 of the last 30 days' accounts.
  - It ships by OTA, so it reaches only builds that still receive one, one runtime at a time (see the map). It is
    additive: the existing dashboard banner stays as the quiet, persistent route.
- **2.2.6** cannot be reached from `main` by OTA. The only server-driven surface its binary has that can ask for an update
  is a push with `data.type = 'app_update'` (opens the App Store). A draft is in `docs/ops/update-push-2-2-6.md`.
  **Not sent.**

## 5. Other findings worth the owner's attention

- `net-worth` answered 402 (Pro required) on 19 of 24 calls and `enablebanking-sync` 3 of 3, logged as ERROR. The app
  calls them for free users. A client-side gate would remove the noise from every dashboard.
- `lib/sentry.ts` environment is relabelled only for builds that contain this change; old simulator events stay in
  `production` history.
- 5 accounts report 2.3.3 although it is not in a store: internal or simulator builds write to the production database
  and to production Sentry. Version counts must exclude them (`version-report.sql` flags "ahead of the store").

## What the main session must apply or deploy, in order

1. **Review and merge the PR** (nothing below happens by merging).
2. **Apply `20261010150100_runway_daily_push_log`** by name (small, inert until the function is deployed).
3. **Apply `20261010150000_cron_http_outcomes`** by name. Run the "before" check, then the "after" checks, including
   `send_ops_test_alert()` and the owner confirming the push arrived. If `sent_to = 0`, fix the owner token first.
4. **Deploy `notify-runway-daily`** (after step 2). The flag stays off.
5. **Sentry, the soft update prompt and the Android config row ride the next OTA or build**, through
   `npm run ota:prepare` and `npm run ota:publish` and the compatible-device test in `docs/deploy/ota-safety.md`,
   one runtime and one platform at a time. Not prepared or published here. Set `latest_android_version` only when an
   Android version is actually live on Production.
6. **Owner-side:** resolve/archive the Sentry issues in section 3, add the production-scoped alert rule, verify the
   alert reaches the phone, and decide on the 2.2.6 push (the send path is half a day of work, described in its doc).
