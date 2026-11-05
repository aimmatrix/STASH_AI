# Goal saving reminders: backend contract

Status: files written 5 November 2026, NOT applied, NOT deployed. Companion to
`goals-saving-plan-2026-11-05.md` section 4.

Files: `supabase/migrations/20261105120000_goal_saving_reminders.sql`,
`supabase/functions/goal-saving-reminders/index.ts`,
`supabase/functions/_shared/goalSavingReminders.ts` (pure rules, jest-tested),
`__tests__/goalSavingReminders.test.ts`, `scripts/audit/goal-saving-reminders-smoke.mjs`.

## Database

| Object | Detail |
| --- | --- |
| `goal_plans.push_reminders boolean not null default true` | Phone-reminder preference for one plan. Written ONLY by the RPC below. `save_goal_plan` never lists it, so old clients cannot overwrite it. Backfilled `false` where `reminders = 'off'`, in the migration run that adds the column only (a re-run never re-backfills). |
| `set_goal_plan_push_reminders(p_goal_id uuid, p_on boolean) returns jsonb` | SECURITY DEFINER, `search_path = public, pg_temp`, owner only via `auth.uid()` + `is_goal_member`. Does not touch or require `revision`. EXECUTE granted to `authenticated` and `service_role`, revoked from `PUBLIC` and `anon`. |
| `user_notification_prefs.notify_goal_reminders boolean not null default true` | Optional per-user master switch. A missing prefs row means on. |
| `goal_reminder_deliveries` | `unique (user_id, period_key)`, `status in ('claimed','sent','failed','uncertain')`, `goal_ids uuid[]` (ids only, no names or amounts). RLS on, no client policies, no client grants. |
| Crons | `goal-saving-reminders` at `5 * * * *` via `cron_http_post('goal-saving-reminders','goal-saving-reminders',30000)`, in its own migration `20261105120100_goal_saving_reminders_cron.sql`, applied only after the function is deployed (a job calling a missing function alerts hourly); `prune-goal-reminder-deliveries` at `55 3 * * *` (60 days), in the schema migration. Both unschedule-if-exists first, so the migration re-runs cleanly. |

`save_goal_plan`'s signature is unchanged.

### RPC result shape

Success: `{ success: true, plan: <goal_plans row as json> }`.
Errors (returned, not raised): `not_authenticated`, `invalid_value`, `goal_not_found`, `plan_not_found`.

Behaviour of `p_on`:

- `true`: `push_reminders = true`. If the plan had `reminders = 'off'` it is set back to `'in_app'` too, because turning reminders on is an explicit user action and the sender would otherwise still skip the plan. `revision` is not bumped, so the client should update its cached plan from the returned row.
- `false`: `push_reminders = false`. `reminders` is left alone, so the in-app due state is unaffected.

The sender treats `reminders = 'off'` OR `push_reminders = false` as off.

## What gets sent

One bundled push per user per LOCAL day, in the user's local 09:00 to 09:59 (`profiles.timezone`, empty or invalid means `Europe/London`).

- Title (English): "Time to record your savings". Body: "You have a saving planned today. Tap to record it." or "You have N savings planned today. Tap to record them." Localised for ar, de, es, fr, it, nl, tr from `profiles.language`, English otherwise. No goal names, no amounts.
- Payload: `{ "type": "goal_saving_reminder", "goalIds": string[], "periodKey": "YYYY-MM-DD" }`. `goalIds` is sorted and capped at 20; `periodKey` is the user's local date.
- `push_tickets.source_fn = 'goal-saving-reminders'`.

A goal is included when: plan `status = 'active'`, `reminders <> 'off'`, `push_reminders = true`, goal not archived and not complete (completed_at, or saved >= target), the plan's user still owns the goal or is still a contributor, not snoozed (`snoozed_until` before local today), due today, master switch on, user has a push token, and the period's recorded contributions are below the plan amount.

Due today: weekly and fortnightly step from `first_due_date`; monthly re-anchors each month to the `first_due_date` day clamped to month end (31st fires 28 Feb, 30 Apr, ...); `when_paid` only when the user's own pay settings say today is payday (`pay_frequency`, `next_payday`, `pay_day`, `working_days_only`). Irregular or unknown income never gets a reminder. A payday is never invented.

Suppression: the user's own positive contributions whose local date falls from the day after the previous due date through today sum to at least the plan amount.

An account the access pilot would refuse (`access_enforced_users`) gets no reminder: the tap would only meet `access_required`. If that check fails the run carries on, and the database still refuses the write.

Scope for v1: personal AND shared goals (the plan is the user's own commitment either way); membership loss stops the reminder. Only the user's own contributions count toward suppression.

## What the client must do

1. Toggle: call `supabase.rpc('set_goal_plan_push_reminders', { p_goal_id, p_on })`. Never write `push_reminders` or `reminders` directly. Copy the returned `plan` into local state (no revision change).
2. Master switch (optional UI): update `user_notification_prefs.notify_goal_reminders` the way the other notification toggles do (`app/profile/notifications.tsx`).
3. Show "Reminders on" with a visible off control. Request OS notification permission in the context of plan setup. With permission denied, say so and keep the in-app due state.
4. Route a tapped push whose `data.type === 'goal_saving_reminder'`: with one id in `goalIds`, open the record-savings review sheet for `goalIds[0]`; with several, open the goals list. Re-read current goal and plan state on open. A tap never records money. If the goal is complete, gone, or no longer accessible, fall back to the goals list.
5. Treat `goalIds` as a hint only (ids may be stale by the time the app opens).

## Release order

1. Apply `20261105120000_goal_saving_reminders.sql` by NAME through MCP `apply_migration` (name `goal_saving_reminders`). Never `supabase db push`. Safe alone: everything is additive and nothing calls the function yet.
2. Deploy `supabase/functions/goal-saving-reminders` (`verify_jwt = false`, declared in `config.toml`). It ships DORMANT: until the secret `GOAL_SAVING_REMINDERS_ENABLED` is exactly `true` every authorised call returns `{ skipped: 'flag_off' }` and sends nothing.
3. Apply `20261105120100_goal_saving_reminders_cron.sql` by NAME (`goal_saving_reminders_cron`), only after step 2. A job calling a missing function records a failed call every hour, and each one becomes an ops alert.
4. Ship the client (toggle + notification routing). An OTA is only possible if the shipped native runtime allows it; check per `docs/deploy/ota-safety.md`.
5. Apply `20261105120200_goal_saving_server_guards.sql` by NAME (`goal_saving_server_guards`), with or after step 4. It adds server refusals `goal_complete` and `insufficient_balance` to `record_personal_goal_saving`; an older app shows those as a general failure.
6. Set `GOAL_SAVING_REMINDERS_ENABLED=true`. Existing active plans with reminders on then become push-eligible by default (owner decision).

Rollback: set the flag to anything else (instant), or unschedule the cron. The SQL rollback is in the migration header.

## Old-client behaviour

- Old clients keep writing `reminders` ('in_app' or 'off') through `save_goal_plan`. That never changes `push_reminders`, and a plan an old client sets to `reminders = 'off'` stops receiving pushes even though `push_reminders` is still true.
- A push toggle never bumps `revision`, so an old client's optimistic-revision save does not conflict.
- Old clients receiving the push have no `goal_saving_reminder` route; the tap simply opens the app. The copy still makes sense without routing.
- Because delivery is default-on, an old-client user with a push token and an active plan WILL receive reminders once step 6 happens and can only stop them from a client that has the toggle, or the OS notification settings. Hence step 4 before step 6.

## Delivery guarantees and limits

- Claim before send: `INSERT ... ON CONFLICT DO NOTHING` on `(user_id, period_key)`. Only a successful claim sends. The row ends `sent` (Expo accepted a ticket), `failed` (Expo rejected every ticket), or `uncertain` (the answer was lost). Nothing ever resends a claimed, failed, or uncertain row, so a user gets at most one reminder per local day and "exactly once" is not promised. A crash mid-send leaves `claimed`, which also blocks a resend.
- If the log table or a column is missing the function sends nothing.
- Cron runs hourly at :05; the local-hour gate plus the claim mean each user is considered once a day, including half-hour and 45-minute zones.
- A user on DST changeover days still gets exactly one in-window run (tested). A local 09:xx that never exists in a zone would skip that day; none of the common zones do this.

## Open risks

- Timezone: on 3 Sep 2026, 217 of 265 profiles had no `timezone`. Those users get Europe/London 09:00, which is wrong for any non-UK user until the client writes a timezone. A client change to store the device timezone on `profiles` would fix this.
- Payday knowledge: `when_paid` only fires from the user's profile pay settings; `next_payday` is often stale, so weekly/fortnightly use whole steps from it, and monthly uses `pay_day`.
- Shared goals: reminders go to every member who has their own plan; there is no shared-goal-level reminder.
- Anonymous users: not filtered specially; they need a push token and an active plan to be reached.
