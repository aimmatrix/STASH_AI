# Catch-up reminders: one reminder policy (slice R)

Status: **built and tested locally; flag `catchUpPilot` OFF; nothing deployed, no server sender changed.**
Branch `feat/catchup-reminders`, on `feat/catchup-foundation` (`59de72d0`, `origin/main` `810cd4a3`).
Spec: `docs/strategy/logging-habit-plan-2026-11-03.md` (4 November brief §5, §9) and `engagement-retention-plan-2026-11-03.md` §7. Foundation API: `CONTRACT.md`.

With the flag off, every reminder behaves exactly as on `origin/main`. This slice adds nothing a flag-off user can see (pinned by a request-for-request snapshot in `__tests__/catchUpReminderScheduling.test.ts`).

## What the pilot does

One habit schedule: **daily, weekly (a chosen weekday + time) or off.** The cue is generic ("Anything to add from today?" / "Time for your weekly catch-up"). **No money amount appears in any reminder** (a slot is scheduled up to 14 days ahead; lock-screen money is out of scope). Strings are in `constants/i18n/catchUpReminderStrings.ts` for all 7 non-English languages, registered in `autoStrings.ts`, guarded by `__tests__/catchUpReminderI18n.test.ts`.

### Where the preference lives (unchanged place, extra optional fields)

`AsyncStorage` key `logging-reminder:v1:<userId>` (the existing one). Existing shape `{ enabled, hour, minute, source }` is untouched; the pilot adds optional fields only:

| Field | Meaning |
|---|---|
| `cadence?: 'daily' \| 'weekly'` | absent = daily (today's behaviour). **Off is `enabled: false`, never a third value**, so every existing "off" is already off. |
| `weekday?: 1..7` | ISO, 1 = Monday ... 7 = Sunday (the Monday-Sunday week the check-in facts use). Only read when weekly. Default Sunday. |
| `purposeNotice?: 'pending' \| 'seen'` | `pending` = an existing reminder was migrated and the person has not been told yet. |

The profile's `reminder_minutes` mirror is unchanged (time only). **No `profiles` write was added** (no upsert, no new column). Flag off ignores the new fields and re-writes nothing new.

### Migration of an existing reminder (first pilot restore)

`restoreLoggingReminder` -> `syncCatchUpReminderSlots` (pilot only):

- **Enabled** reminder: keeps its hour/minute, becomes `cadence: 'daily'`, gets `purposeNotice: 'pending'`. Old-payload slots (balance reminder, `data.v` 3, or the legacy repeating `daily-log:<uid>`) are cancelled and replaced in one reschedule.
- **Explicit off**: untouched. Nothing is written or scheduled. Never re-enabled.
- **No stored reminder**: nothing is created (the sign-up default and "Remind me" paths create it exactly as before, now with catch-up words).
- **No deliverable permission**: nothing is touched, nothing throws; logging is unaffected.
- A save by the person (`saveLoggingReminder`, the settings screen, the sheet) is a choice: `purposeNotice: 'seen'`, and a plain re-save keeps a stored weekly choice.
- Reversible: flag off again -> the next restore sees `data.v` 4 slots as stale and rebuilds the balance reminder at the same time.

**The changed purpose is made visible once** by `components/reminders/CatchUpReminderChangeNotice.tsx`: "Your reminder now asks about spending" + the schedule + **Keep it** (primary) / **Turn it off** (quiet). It is self-loading and renders nothing unless pilot + enabled + `pending`. Keep it = `acknowledgeCatchUpPurposeNotice`; Turn it off = `turnOffCatchUpReminder` (explicit off, notice done).
**Integration needed (slice J):** mount `<CatchUpReminderChangeNotice />` as a quiet card on Home (not a modal; it must yield to the existing prompt arbitration). It is not mounted anywhere yet because Home files belong to another slice. Until it is mounted, a migrated person still sees the new words on the notification itself and on the settings screen.

### Slots, payloads, suppression

Identifier (unchanged): `daily-log:<userId>:<YYYY-MM-DD>` of the slot's local day, so cancellation, owner gating in `notificationTap` and `reminderOwner` need no change. One-off DATE triggers; daily = next 14 days, weekly = next 8 occurrences. iOS keeps at most 64 pending, so this stays far below it.

| | balance reminder (flag off) | catch-up reminder (pilot) |
|---|---|---|
| `data.action` | `scan_expenses` | `catch_up` |
| `data.v` | `3` | `4` (+ `data.cadence: 'daily' \| 'weekly'`) |
| tap routes to | balance check-in (`openLog`) | Home `?catchUp=1` (below) |

A slot **should exist** iff its time is still to come and no durable qualifying check-in covers it:
- daily: today's slot is left out when `useCatchUpStatus().today.status !== 'none'` (read from the on-device facts via `loadState` + `todayState`, the same derivation the hook uses; no network).
- weekly: the slot that falls in the current Monday-Sunday week is left out when `week.habitMet`. Future weeks are unaffected.
- **A balance check-in never suppresses a pilot slot.** In the pilot `cancelTodaysLoggingReminder` (still called by the balance check-in save and by `QuickExpenseModal`) no longer cancels blind; it re-reads the facts.
- **Undo before the slot's time** brings the slot back (the next re-evaluation schedules the missing slot). **After the slot's time has passed nothing is scheduled** (no burst).

Re-evaluation (`syncCatchUpReminderSlots`, serialised with every other schedule change) runs: on every Home focus (existing `restoreLoggingReminder` call), when the facts change (`hooks/useCatchUpReminderSync`, listens to `CATCHUP_CHANGED_EVENT` for the signed-in user id), and when the app returns to the foreground. It converges the OS schedule on the wanted slots (schedule the missing, cancel the surplus) and rebuilds everything when any slot's version, cadence, words, sound or **fire time** is stale. That last check is how a time-zone change, a DST shift, a changed time and a language change reach the schedule. Wall-clock times are built from local calendar parts, so 20:30 stays 20:30 across the Europe/London clock changes (28 Mar 2027, 25 Oct 2026; pinned in `__tests__/catchUpReminder.test.ts`).

`hooks/useCatchUpReminderSync` is mounted in `app/_layout.tsx` (`RootLayoutNav`).

### Tap routing and the `?catchUp=1` parameter (for slice J)

`lib/notificationTap.ts` now has route kind `catch_up` for `data.action === 'catch_up'`. Everything else routes as before: `scan_expenses`, `log_today`, `streak_reminder` -> balance check-in; so a balance-reminder notification **delivered after** the pilot started (scheduled earlier) still opens the check-in safely. The once-gate (identifier + delivery date), owner gate (another account's `daily-log:<uid>` opens nothing), held-until-sign-in behaviour and cold-start de-duplication are the existing ones and apply to the new payload; tests in `__tests__/catchUpReminderTap.test.ts`.

`app/_layout.tsx` `openCatchUpEntry()` (the new optional `TapDeps.openCatchUp`):
- pilot on: `router.navigate({ pathname: '/(tabs)', params: { catchUp: '1' } })`. **Home must read the `catchUp` search param (`useLocalSearchParams`) and open the catch-up sheet once, then clear/ignore the param** (a warm tap while already on Home re-sets the param; consume it once per tap, not on every render). The sheet then follows the CONTRACT's order of operations.
- pilot off at tap time (a pilot payload delivered, then the flag withdrawn): falls back to the balance check-in (`openLogEntry`).
- navigation failure: quick add (`notificationTap`'s existing failure fallback). Never a paywall.
- `notification_opened` is tracked by the existing path with `kind: 'logging_reminder'`, `action: 'catch_up'`, `destination: 'catch_up'`.

Until J reads the param, a tap simply lands on Home. That is safe.

### The choice UI

- `components/plan/ReminderChoiceSheet.tsx` (pilot only): Every day / Once a week / Off (shared chips, `components/reminders/CatchUpScheduleChoice.tsx`), weekday chips when weekly, the big time, **and a summary line ("Every Wednesday at 8:30 pm") visible before confirming.** One primary action: "Set reminder" (or "Turn reminders off" when Off is selected). Never "Done". The flag-off sheet renders exactly as before and calls `onSet(time)` with one argument.
- Home's existing handler calls `setFirstUseReminder(userId, time)` with the time only. The sheet therefore also **stages** the pick (`lib/plan/pilotReminderStage.ts`, 30-second life, consumed once) so it reaches the scheduler without Home changing; Home can forward the second `onSet` argument instead when J integrates (`setFirstUseReminder(userId, time, schedule)` accepts it). `setFirstUseReminder` returns outcome `'off'` for an Off pick (asks for no permission); Home's existing mapping treats anything but `'set'` as "answered".
- `app/logging-reminder.tsx` (settings screen) in the pilot: switch relabelled "Remind me to catch up", the same daily/weekly chips + weekday when on, the resulting schedule line, and copy that says it skips a time you have already caught up. Flag off: unchanged.

### Edge cases

- **Permission denied** never blocks logging: scheduling is best-effort and never throws into a save path; a denied device schedules nothing and keeps the stored preference.
- **Logout**: `AuthContext.signOut` already calls `cancelAllScheduledNotificationsAsync`; `cancelLoggingRemindersFor(userId)` is the per-user form. A reminder from another account, delivered before a sign-out, opens nothing (existing owner gate). Facts are per account on device already.
- **Quiet hours**: the current reminder code has none (the time is the user's own choice) and none was added. Server senders have their own hour gates (below).
- **No** extra Sunday rescue push, **no** new streak-loss nudge, **no** new lifecycle drip, no cross-sender cap built.
- **Legacy streak-protect push** (`scheduleStreakReminder`, 19:00 after a >=3-day streak): in the pilot it is **not scheduled while the catch-up reminder is on** (and a pending one is cancelled), so the person has one habit schedule. Someone whose reminder is off keeps their own `notify_streak_reminder` choice. This is the one behaviour this slice changes for the pilot outside the reminder itself; flag it in review (see open questions).

### Analytics call points (not wired)

`// ANALYTICS(catch-up):` comments mark: `reminder_scheduled { cadence, slots }` (in `reconcilePilotWindow`, scheduled, not delivered), `reminder_purpose_notice { action: 'keep' | 'turn_off' }` (the notice). The tap is already tracked by `notification_opened`. Enums/counts only; never amounts, merchants or dates. Scheduling, provider acceptance and tap response stay separate observations.

## Sender map (everything that can notify a person)

Local (scheduled on the device with `expo-notifications`; cancelled by sign-out's `cancelAllScheduledNotificationsAsync`):

| Sender | File | When | Pilot |
|---|---|---|---|
| **Logging reminder** (this slice) | `lib/loggingReminder.ts` | user-chosen time, 14 daily / 8 weekly one-offs | catch-up words, daily/weekly/off |
| One-off 20:30 check-in (`daily_checkin`) | `lib/notificationService.ts` `scheduleDailyCheckInReminder`, called from Home (`app/(tabs)/index.tsx`) | only accounts with **no stored logging reminder**; replaced when one is saved | **unchanged (still balance words)**: see open questions |
| Streak-protect (`streak_reminder`) | `notificationService.scheduleStreakReminder`, from `lib/loggingStreak.ts` | 19:00 next day after a log with streak >= 3; `notify_streak_reminder` pref | not scheduled while the catch-up reminder is on |
| Weekly summary | `notificationService.scheduleWeeklySummaryNotification` | weekly | unchanged |
| Payday / hourly-hours / goal reached / trial ending / rating / budget warning / bank tx / solon flag | `notificationService` (`ID.*`) | event-driven or fixed | unchanged |
| Bill reminders | `lib/obligationNotifications.ts` | 09:00 local, 7/3/1/0 days before due, per obligation (`obligation_reminder_<id>_<lead>`) | unchanged. Requested alerts, **outside** any cap |
| Subscription / card-due reminders | `lib/subscriptionNotifications.ts` | 48 h / 24 h before a charge | unchanged. Requested alerts |
| Free-Pro period notes | `lib/access/accessNotifications.ts` | day 7, ends-in-3-days, last day, ended (no amounts, no allowance) | unchanged. Service notices |
| In-app chat notifier | `hooks/useInAppChatNotifier.ts` | a goal-chat message while the app is open | unchanged |

Remote (Expo push from Supabase functions; **none changed**): `lifecycle-push` (D0-D14 drip + win-back; hourly cron, one push touch per run, daytime-gated, claimed in `lifecycle_messages`; also sends email), `notify-runway-daily` (dormant behind `RUNWAY_DAILY_PUSH_ENABLED`, local 08:00-10:59 gate, one per user per local day via `runway_daily_push_log`), `notify-merchant-nudge` (weekly, <= 1 per ~28 days via `merchant_nudge_log`), `notify-app-update` (daily), `notify-friend-request-reminder` (daily, once at 48 h), `notify-split-reminder` (daily), `notify-card-payments` (daily), `notify-card-alerts`, `notify-large-transaction` (5-minute cron), `notify-family-limits`, `notify-chore`, `notify-referral`, `notify-friend-request`, `notify-friend-accepted`, `notify-goal-invite` / `-contribution` / `-payout` / `-chat-message`, `notify-split-bill-invite`, `notify-challenge-invite`, `challenge-daily-eval`, `payday-autosave`, `personality-engine`, `atlas-checkin`, `summer-week-close`, `promo-announce`, `promo-expiry`, `adhoc-push` (human-fired named campaigns), the split-bill functions (`splitbill-*`), and `stash-bot-mind` (bot care; confirm what it sends before the cap is designed). Win-back email functions (`winback-*`, `free-ending-email`, `review-ask-email`) are email, not push.

### How a future 1/day, 5/week engagement cap could coordinate (design only, nothing built)

Classify first, cap second:
1. **Essential / requested** (never counted, never suppressed): bill and subscription/card reminders, free-Pro period notices, social and money-movement notices the person is a party to (friend requests, split invites, goal contributions, payouts, chore/family), security. These are in the table above; the cap must not touch them.
2. **Chosen habit**: the logging reminder. A user-chosen recurring reminder is recorded as its own preference and is **not** counted against the discretionary budget (retention plan §7).
3. **Discretionary engagement** (counted): `lifecycle-push` (drip and win-back), `notify-runway-daily` if ever enabled, `notify-merchant-nudge`, `notify-app-update`, the legacy streak-protect, weekly summary, `adhoc-push`, any future value/Sunday push.

Arbitration needs one writer both sides can read. The device cannot see what the server sent and the server cannot see local schedules, so the practical design is: **the server owns the ledger.** A single table (e.g. `engagement_send_log (user_id, local_date, sender, class, sent_at)`) written *before* each discretionary server send (the existing claim-before-send pattern already used by `lifecycle_messages`, `runway_daily_push_log`, `merchant_nudge_log`) and a shared `_shared/engagementBudget.ts` check (<= 1 per user local day, <= 5 in the trailing 7 local days, evaluated in the person's `profiles.timezone`). Local discretionary sends (streak-protect, weekly summary) either move server-side or are reported to the ledger when they fire, which they cannot do reliably from a killed app, so **they stay off for any cohort the cap protects**. The chosen habit reminder is read-only to the ledger (it is the person's explicit choice) but a discretionary server send is skipped on a local day the habit slot is due, so a person never gets two prompts for the same moment. Per the brief: if local/remote arbitration cannot guarantee the budget, ship one mechanism and keep extra senders off for the cohort. Priority on collision: requested alerts > chosen habit reminder > discretionary. Not implemented here.

## Verification

`__tests__/catchUpReminder.test.ts` (pure slots, DST, words), `catchUpReminderScheduling.test.ts` (flag-off snapshot, migration, off stays off, weekly, suppression, undo before/after, travel, language, permission, logout, streak push), `catchUpReminderTap.test.ts` (routing, old payloads, cold start once, owner, fallbacks), `catchUpReminderUi.test.tsx` (sheet flag-off unchanged and pilot, notice), `catchUpReminderSync.test.tsx` (hook inert / user-id keyed, off pick, staged pick), `catchUpReminderI18n.test.ts`. Existing reminder suites (`loggingReminder`, `notificationTap`, `reminderI18n`, `firstUseDoneCard`, ...) pass unchanged.

Not verified here: a real device. Scheduling was exercised against a mocked `expo-notifications` only. Before any pilot: on a release-signed iPhone and Android device check that a migrated reminder fires once at the old time with the new words, that a check-in suppresses it and an undo restores it, that a weekly slot fires on the chosen day across a clock change, and that a cold-start tap lands on Home with `?catchUp=1`. No test push was sent to any device.

## Open questions

1. **Legacy 20:30 one-off (`daily_checkin`)** for accounts with no stored logging reminder still uses the balance words in the pilot. Make it catch-up words too (a copy change in `scheduleDailyCheckInReminder`), or leave it as the "existing account" D4 default? Not changed here.
2. **Streak-protect suppression** while the catch-up reminder is on: confirm this is wanted (brief: "no separate streak-loss nudge") or limit the pilot to leaving it alone.
3. **Mount the change notice and consume `?catchUp=1`** in the Home slice (J). The notice and param contract are ready.
4. **Pre-prompt copy** (`components/NotificationPrePrompt.tsx`: "One nudge each evening / Keeps your safe-to-spend right") still describes the old reminder; its preview words follow `reminderWords()`, which is catch-up in the pilot. The surrounding lines are not mine to change here.
5. `stash-bot-mind` and any bot-care push need classifying before a cap (plan §12E, decision 6).
