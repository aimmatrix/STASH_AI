# Draft push for people still on 2.2.6 (NOT SENT)

Status 2026-10-10: **drafted, nothing sent, nothing deployed.** Sending needs the owner's go and a small send path
(below). Counts in this note are from the 10 Oct audit; re-run `scripts/ops/sql/cohort-2-2-6-update-push.sql` first.

## Why a push and not an OTA or the wall

- 2.2.6 (iOS build 131) cannot be reached from `main` by OTA and does not contain the update wall. Detail and evidence in
  `docs/ops/build-runtime-map.md`.
- It does contain the one thing a server can drive: **a push whose `data.type` is `app_update` opens the App Store
  listing** when tapped (`app/_layout.tsx` at `ef0e13a0`, line 372, `Linking.openURL('https://apps.apple.com/app/id6760971684')`).
  It also has the dashboard banner, but that needs the app to be opened, and none of the 20 people on 2.2.6 in the last
  30 days opened it in the last 7.
- The daily `notify-app-update` job already sends an `app_update` push once per store version to anyone whose recorded
  version is behind, so the 2.2.6 group has been told "Update available" at 2.3.0, 2.3.1 and 2.3.2 and has not moved.
  **A fourth push with the same words is not worth sending.** This draft changes the reason and the ask.

## Who

iOS accounts with a push token whose `profiles.app_version = '2.2.6'`, not anonymous, not internal, not opted out of
update pushes (`user_notification_prefs.notify_app_update`). The audit counted about 60 token holders on 2.2.6; the
profile count is smaller (20 active in 30 days) because tokens outlive activity. Query 1 of the cohort script gives the
real numbers per version. People whose version was never recorded cannot be targeted by build and are out of scope.

## The message

| Field | Value |
|---|---|
| title | `Your Stash needs an update` |
| body | `Fixes since September never reached this version. Updating takes about a minute and keeps your data as it is.` |
| `data` | `{ "type": "app_update", "store_version": "<live store version>" }` |
| sound | default |
| language | English. The existing sender falls back to English for any language without a translation; add translated copy next to `APP_UPDATE_PUSH_COPY` in `supabase/functions/_shared/appVersion.ts` if the cohort turns out not to be English-speaking |
| when | 10:00-18:00 UK time, inside `isPushSendableHour` (08:00-20:59 UTC); one push per person, ever |

Why these words: it states the true reason (they are missing fixes), says what happens (a minute, data unchanged) and
makes no promise about features. It does not say "important", "urgent" or "last chance", and it does not mention a
paywall or promotion. It is one discretionary push, so it must not go on a day the same people already got a lifecycle
or app-update push (the daily `notify-app-update` job at 10:30 UTC would send the generic copy first if it still had
this person unclaimed for the current store version; see the ordering note below).

## How it would be sent (does not exist yet, about half a day)

The existing `adhoc-push` function already has a dry-run mode, a cohort function, a once-only claim in
`lifecycle_messages` and `sendPushAndReconcile`. Its two campaigns only send `type: 'lifecycle'` with a target of `log`
or `dashboard`, which 2.2.6 cannot turn into "open the store". Three changes make a third campaign work:

1. `supabase/functions/_shared/adhocPush.ts`: add campaign `update_226` with a `dataType: 'app_update'` field
   (default `'lifecycle'` for the existing two), the copy above, and touch key `adhoc_push:update_226:2026-10`.
2. `supabase/functions/adhoc-push/index.ts`: when `dataType` is `app_update`, send `data: { type: 'app_update', store_version }`
   instead of the lifecycle payload. Fetch `store_version` the same way `notify-app-update` does (iTunes lookup, `country=gb`).
3. A cohort RPC `get_push_ios_226_cohort(p_now)` (SECURITY DEFINER, service_role only, like `get_push_no_log_cohort`):
   the query in the cohort script, minus the aggregation.

Then: deploy `adhoc-push`, call it with `dry_run: true` and read `would_send`, and only then call it for real. The owner
decides the real call.

**Ordering note.** `notify-app-update` records a claim per person per store version in `app_update_nudge_log`. If this
campaign sends first, also insert the same claim (store version = the live one) so the 10:30 job does not send the
generic copy to the same person the same day. If the generic copy has already gone out today, wait a day.

## What to watch after it is sent

- `lifecycle_messages` / Expo receipts for delivery (receipt sweep runs hourly in `lifecycle-push`).
- `scripts/ops/sql/version-report.sql`, query 1: the 2.2.6 row should fall and 2.3.x rise within a few days.
- Do not judge by taps alone: people who update from the store listing do not report back until they open the new build.

## Not in this draft

No email, no Android (no store-version lookup there and only 2 Android accounts were active in 30 days), no raising of
`min_supported_ios_build` (it cannot affect build 131).
