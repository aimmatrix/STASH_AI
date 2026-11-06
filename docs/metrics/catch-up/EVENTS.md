# Catch-up analytics: events and helper signatures

Status: built 4 Nov 2026 on `feat/catchup-measurement`; wired to the journey on `feat/catchup-pilot-wire` through `lib/catchUpTelemetry.ts` (the adapter). Not shipped. The UI and reminder slices call the
helpers in `lib/catchUpAnalytics.ts`; nothing else should call `track()` for a catch-up.

**One funnel, not two.** The save itself stays the existing expense journey (`expense_journey_started` /
`expense_save_result` / `expense_journey_ended`). The catch-up adds the questions the journey cannot answer (was it
offered, which way did they choose, did a durable completion follow, did they see the summary, will they come back) and
joins the journey by `catchup_id`. Every event is **canonical** in `lib/analyticsCatalogue.ts` (so `docs/analytics/catalogue.json`,
`lib/analyticsFeatures.json` and the jest catalogue gate all know it) and goes through `track()`, which validates it.

## Rules every helper keeps

- **Never throws, never blocks.** Synchronous, fire-and-forget, a `try/catch` around everything including the analytics
  client. Do not `await` them and do not put them in a `catch` you rely on; they cannot fail a save.
- **Approved values only.** Enums, booleans, count bands, bounded ints and client uuids. No amount, merchant, date,
  screenshot, bank detail, email, note or free text. Each helper builds its property bag key by key, so extra fields on the
  argument are never read. An **invalid required value drops the event** (and records a `catchup_bad_value` policy
  violation that the jest gate and dev console show); an invalid optional value is omitted.
- **Retries count once.** `catchUpCompleted`, `catchUpSynced`, `catchUpUndone` dedupe by `operationId`; `catchUpShown` by
  `catchUpId`; `catchUpMethodSelected` by (`catchUpId`, method). In memory, per JS runtime, cleared on sign-out. Call
  `catchUpCompleted` once, when the completion is first recorded locally, and `catchUpSynced` when a queued one is later
  confirmed. **Never call `catchUpCompleted` from an offline-queue replay.** The queries also count distinct
  `operation_id`, so a missed dedupe after a restart is a data-quality flag, not a wrong number.
- **Identity.** Ids are client uuids. `operation_id` is the durable fact's own id (`catchup:<uuid>`, `lib/catchUp/ids.ts`)
  with the prefix **removed** in the event: the privacy sanitiser redacts any string with a long digit run unless it is a bare
  uuid. Join the two worlds on `'catchup:' || operation_id`. Pass either form to the helpers; they send the bare uuid.

## Helpers (`lib/catchUpAnalytics.ts`)

```ts
newCatchUpId(): string | undefined                 // one per catch-up offer; every helper no-ops without an id
newCatchUpOperationId(): string | undefined        // 'catchup:<uuid>'; prefer lib/catchUp's mintCatchUpOperationId

catchUpShown({ catchUpId, surface, firstUse, cadence, hasDraft? })
catchUpMethodSelected({ catchUpId, method, firstUse, surface?, switched? })
catchUpCompleted({ catchUpId, operationId, kind, method, persistence, firstCompletion, cadence,
                   itemsSaved?, logDelay?, elapsedMs?, journeyId? })
catchUpSynced({ operationId, kind, catchUpId?, queuedForMs? })
catchUpUndone({ operationId, kind, persistence, catchUpId? })
catchUpSummaryViewed({ afterCompletion, catchUpId?, firstCompletion? })
catchUpReminderScheduled({ cadence, outcome, source, previousCadence?, firstOffer? })
catchUpReminderResponse({ cadence, response })
```

| Type | Values |
|---|---|
| `CatchUpSurface` | `home` `reminder` `summary` `settings` `link` `other` `unknown` |
| `CatchUpMethod` | `scan` `manual` `import` `no_spend` `up_to_date` |
| `CatchUpKind` (the fact kinds) | `expense_save` `reviewed_import` `up_to_date` `no_spend` |
| `CatchUpCadence` | `daily` `weekly` `off` `unset` (never chosen) |
| `CatchUpPersistence` | `local_queued` (offline queue only) · `server_confirmed` (the server has it) |
| `CatchUpReminderSource` | `after_first_catchup` `settings` `migration` `other` |
| `CatchUpReminderOutcome` | `scheduled` `cancelled` `permission_denied` `suppressed_after_completion` `failed` |
| `CatchUpReminderResponse` | `tapped` `dismissed` `received_foreground` |

`persistence` reuses the existing vocabulary (one name, one meaning): `server_confirmed` is the brief's "server synced". If a
new surface, source or outcome is needed, add it to the constant in `lib/analyticsCatalogue.ts` (the value must exist in the
catalogue or the helper drops the event), update the golden map in `__tests__/analyticsCatalogue.test.ts`, and regenerate
`docs/analytics/catalogue.json` with `UPDATE_CATALOGUE_JSON=1 npx jest __tests__/analyticsCatalogue.test.ts`.

### Which helper, when

| Moment | Call |
|---|---|
| The catch-up offer becomes visible (Home slot, reminder landing, summary, settings) | `catchUpShown`, once per `catchUpId` |
| The person picks scan / manual / import / "Nothing today" / "All spending added" | `catchUpMethodSelected` (for scan, manual, import it also notes the id so the next expense journey is stamped `catchup_id`; no extra wiring) |
| A completion is durably recorded locally or confirmed | `catchUpCompleted` with the fact's `operation_id`, `persistence` = how it is durable right now, `journeyId` = `JourneyHandle.id` if an expense journey saved it |
| A queued completion is later confirmed by the server | `catchUpSynced` (the completion event is not repeated) |
| The person undoes it | `catchUpUndone` with the persistence at that moment |
| The money summary becomes visible | `catchUpSummaryViewed`; `afterCompletion: true` only when it opened straight after a completion |
| A reminder schedule is set, cancelled, blocked, suppressed by a completion, or fails | `catchUpReminderScheduled` |
| A reminder is tapped, dismissed, or arrives with the app open | `catchUpReminderResponse` |

**Not completions, so no `catchUpCompleted`:** opening the sheet, cancelling a picker, a scan that found no rows, a failed
write, a balance check, a background bank/Apple Pay/subscription import, a duplicate-only review that the person did not confirm
as "already up to date". A partial save reports what succeeded elsewhere (`expense_save_result`) and does not claim a catch-up.

### Joining the expense journey

`beginExpenseJourney({ ..., catchUpId })` accepts the id explicitly. Without it the id noted by `catchUpMethodSelected` (or
`noteExpenseCatchUp(id)` from `lib/expenseJourney.ts`) is used if it is under 15 s old, once. The id is then stamped as an
optional `catchup_id` on that journey's `expense_journey_started`, non-durable/concurrent `expense_save_result` and
`expense_journey_ended` (including a reconstructed end at next launch), and survives a surface hand-off. Journeys with no
catch-up carry no `catchup_id` key at all: existing queries and dashboards are unchanged.

## Events

All carry the platform stamps (`analytics_schema`, `ota_update_id`, local time, `feature`). `R` = required, `O` = optional.

| Event | Fires | Properties |
|---|---|---|
| `catchup_shown` | The offer is visible; once per catch-up | `catchup_id` R, `surface` R, `first_use` R, `cadence` R, `net` R (auto), `has_draft` O |
| `catchup_method_selected` | A way chosen; once per (catch-up, method) | `catchup_id` R, `catchup_method` R, `first_use` R, `surface` O, `switched` O |
| `catchup_completed` | A deliberate catch-up is durably recorded; once per `operation_id` | `catchup_id` R, `operation_id` R, `kind` R, `catchup_method` R, `persistence` R, `first_completion` R, `cadence` R, `net` R (auto), `items_saved_band` O, `log_delay` O, `elapsed_ms` O (auto from `catchup_shown` if omitted), `journey_id` O |
| `catchup_synced` | A `local_queued` completion is server-confirmed | `operation_id` R, `kind` R, `catchup_id` O, `queue_age` O (bucket) |
| `catchup_undone` | A completion is reversed | `operation_id` R, `kind` R, `persistence` R, `catchup_id` O |
| `catchup_summary_viewed` | The money summary is visible | `after_completion` R, `catchup_id` O, `first_completion` O |
| `catchup_reminder_scheduled` | A schedule changed or was evaluated (local scheduling only) | `cadence` R, `outcome` R, `source` R, `previous_cadence` O, `first_offer` O |
| `catchup_reminder_response` | A reminder was tapped, dismissed or arrived in-app | `cadence` R, `response` R |
| `expense_journey_started` / `expense_save_result` / `expense_journey_ended` (existing) | unchanged | + `catchup_id` O |

`first_use` and `first_completion` are the caller's view (this account had no completed catch-up before). The readout queries recompute
"first" from the data, so a caller that cannot tell (a second device) may send its best guess. `items_saved_band` is `0 / 1 / 2-5 / 6-20 / 21+`,
`log_delay` is the existing calendar-day bucket (`same_day`, `1d`, `2_7d`, ...; pass the bucket from `logDelayBucket`, never a date),
`elapsed_ms` is clamped to 0–30 min and includes time spent in the bank app.

## How the journey calls them (`lib/catchUpTelemetry.ts`)

The sheet, recorder and controller call the adapter, never `track()`. It mints **one `catchUpId` per visit/round** (keyed by the
visit's operation id), reads first-use and cadence from this phone (the reminder preference and the stored facts), and applies the
table above: `catchUpCompleted` once, only for a durable result with nothing unresolved (a partial batch and a retry send
nothing), `persistence` = `server_confirmed` when the write reached the server else `local_queued`, `catchUpSynced` when the
foundation's pending count falls to zero **and** the fact is stored as synced (a parked/refused fact is not "confirmed"), and
`catchUpUndone` with the persistence at that moment. A save with no offer open (a plain Add expense) still reports one completion
under its own `catchUpId`. The operation id sent is the uuid inside the fact's id (a typed spend's `catchup:x:<uuid>` included, so
that one does not join the table on `'catchup:' || operation_id`; join it on the uuid). `journey_id` and `log_delay` are not sent yet.

## What these events deliberately do not do

- Provider acceptance and delivery of a *remote* push (Expo tickets and receipts) are a server-side log, not these client events.
  `catchup_reminder_scheduled` is local scheduling and never means the notification was shown.
- No streak, "days in a row" or reward event: progress is derived from the durable facts, not from analytics.
- No amounts, balances, merchant or category names, bank names, screenshots, free text or transaction dates, ever.
