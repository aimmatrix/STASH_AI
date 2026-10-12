# 08 · Event catalogue (analytics schema 2)

Stash AI behaviour intelligence handoff, document 8. Written 2026-10-12 for Ammad.

**Status.** Built and tested locally only, in the worktree `STASH_AI-behaviour-intel` (branch
`feat/behaviour-intelligence-2026-10`, base f1dcad5b, uncommitted). TypeScript reports 0 errors and the full Jest
suite passes. Nothing is committed, deployed, published, applied or sent. **None of the new events or properties
below exists in PostHog until an OTA or store build reaches people.** The PostHog personal API key in the local
`.env` was rejected with 403 on 2026-10-12, so no HogQL tile has been run live
([evidence](evidence/2026-10-12-v2-query-validation.md)).

**Where this comes from.** This page is read from the code, not copied from the design:

- `lib/analyticsCatalogue.ts`: the machine form (events, properties, changelog);
- `docs/analytics/catalogue.json`: the same thing as plain JSON, generated from it. On 12 Oct
  `npx jest __tests__/analyticsCatalogue.test.ts` passed 34 of 34, including the test named "matches the committed
  file", so the two agree. That test compares with the file on disk; neither file is committed yet;
- the emitters: `lib/expenseJourney.ts`, `lib/offlineQueue.ts`, `context/AuthContext.tsx`,
  `app/(tabs)/profile.tsx`, `lib/analyticsHealth.ts`, `components/FeedbackPromptCard.tsx` and their call sites.

The design record is `design/final_design.md` (§A, §B), with `design/expense_contract.md`, `design/metrics.md` and
`design/platform.md`. Where the code does something different, **the code wins**. Each case is listed in
[section 9](#9-where-the-code-differs-from-the-design).

Line numbers are for the branch's working tree on 12 Oct. If they move, search for the quoted name.

---

## 1. How to read this

### Event status

| Status | Meaning | Where |
|---|---|---|
| **canonical** | A new event with a strict list of allowed properties and typed values. Anything else is dropped before sending. There are 14. | `CANONICAL_EVENTS`, `lib/analyticsCatalogue.ts:370-686` |
| **legacy** | An event name that was already in the code at f1dcad5b. Its meaning is frozen. Apart from the changes in section 6.2 and the CHANGELOG, it only gets the general privacy filter. There are 305. The list may only get shorter. | `LEGACY_EVENTS`, `lib/analyticsCatalogue.ts:814-1120` |
| **legacy_changed** | A legacy event that gains extra properties. Its meaning does not change. There are 7. | `LEGACY_CHANGED`, `lib/analyticsCatalogue.ts:1209-1270` |
| **server** | Sent by Supabase edge functions, not the app. Listed for reference only. There are 10. | `SERVER_EVENTS`, `lib/analyticsCatalogue.ts:1129-1180` |
| not catalogued | Any other name. It is still sent, after the privacy filter, but it carries `policy_edits` and is recorded as an `unknown_event` violation. A Jest test fails if such a name appears as a literal in a `track`, `emit` or `posthog.capture` call in `lib`, `app`, `components` or `hooks`. | `lib/analytics.ts:187-194` |

### Evidence class

Each canonical event says what kind of evidence it is (`evidence`, `lib/analyticsCatalogue.ts:354`).

| Class | Meaning | Events |
|---|---|---|
| `observed` | Something the person did, seen by the app | the expense events, `balance_checkin_failed`, `account_deletion_result` |
| `exposure` | Something was shown to the person | `feedback_prompt_shown` |
| `self_reported` | The person told us | `feedback_prompt_answered`, `feedback_prompt_dismissed` |
| `system` | The app or SDK did something, not the person | `offline_record_resolved`, `offline_queue_discarded`, `identity_reset`, `analytics_delivery_issue` |

Never treat a `self_reported` answer as observed behaviour, or the reverse.

### The questions each event serves

From `QUESTIONS`, `lib/analyticsCatalogue.ts:41-59`.

| Id | Question | Decision it feeds |
|---|---|---|
| Q0 | Can the data be trusted (coverage, environment, identity)? | Filters, cutover, release checks |
| Q1 | What are users trying to accomplish? | Which job to make first-class |
| Q2 | What do they do, in what order, from which entry points? | Keep, promote or delete entry points |
| Q3 | When (user-local time) and how often? | Reminder timing, habit design |
| Q4 | Where do they succeed, struggle, recover or leave? | What to fix (bug, UX, offline, server) |
| Q5 | Which features give repeat value, to whom? | Invest or cut |
| Q6 | What to fix next (blocked people × reach)? | Backlog order |
| Q7 | Did an improvement help? | Keep, iterate or roll back an OTA |

### Property columns

- **Req**: R = required. The validator records a missing one as a `canonical_missing_required` violation, and
  Jest fails on it. C = conditional: the emitter sends it only in the case named. O = optional. In the code, C and O
  are the same thing (no `req` flag, `lib/analyticsCatalogue.ts:343-349`). The emitter decides when to send a C
  property.
- **Types**:
  - `enum`: one value from a fixed list.
  - `list`: several values from a fixed list, duplicates removed.
  - `bool`: true or false.
  - `int a–b`: a whole number in that range.
  - `uuid`: a client-made id (`local_id`). It must be shaped like a uuid (`isUuid`, `lib/analyticsPolicy.ts:334-339`),
    so a numeric id or an external-id string is dropped. The check cannot tell a phone-made uuid from a database
    uuid; it is the emitters that only pass ids they made themselves.
  - `code`: a short string checked against a pattern.
- **Bands**:
  - every `*_band` on a canonical event is a count band: `0`, `1`, `2-5`, `6-20`, `21+` (`countBand`,
    `lib/analyticsPolicy.ts:27`);
  - money bands (used only on legacy events here) are `0`, `<10`, `10-50`, `50-100`, `100-500`, `500+` (`amountBand`,
    `lib/analyticsPolicy.ts:42`);
  - `log_delay` is `same_day`, `1d`, `2_7d`, `8_30d`, `31d_plus`, `future`, `unknown`, counted in local calendar
    days (`lib/analyticsPolicy.ts:79-95`). The date itself is never sent;
  - `queue_age` is `lt_1m`, `1_10m`, `10_60m`, `1_6h`, `6_24h`, `1_7d`, `7d_plus`, `unknown`
    (`lib/analyticsPolicy.ts:100-109`).
- **`error_code`** always comes from a closed list of 38 codes (`ERROR_CODES`, `lib/analyticsPolicy.ts:114-155`).
  Error text is only looked at on the phone and is never sent. `error_status` is an HTTP status from 100 to 599, sent
  only when one existed.

---

## 2. Context on every event

### 2.1 App properties (`customAppProperties`)

`buildAppProperties(base)` (`lib/analyticsContext.ts:128-148`) is passed to the PostHog client as
`customAppProperties` (`lib/posthog.ts:42`). PostHog then stamps these on every message: custom events, `$screen`,
`$autocapture`, lifecycle events, `$identify` and `$set`. They are never `register()`ed, so `posthog.reset()` cannot
clear them and an OTA never carries the old bundle's values. The function keeps every SDK property it is given
(`$app_build`, `$app_version` and others). If anything throws, it returns the SDK's own properties unchanged.

| Property | Values | How it is worked out |
|---|---|---|
| `$os_name` | `iOS`, `Android` | `Platform.OS` |
| `$os_version` | e.g. `17.4` | iOS `Platform.Version`; Android `Platform.constants.Release` |
| `$is_emulator` | bool; left out when unknown | iOS: the documents folder path contains `/CoreSimulator/`. Android: the build fingerprint or model looks like an emulator (`lib/analyticsContext.ts:79-100`) |
| `ota_update_id` | uuid or null | `expo-updates` `updateId` |
| `ota_embedded` | bool | `isEmbeddedLaunch` |
| `ota_emergency` | bool | `isEmergencyLaunch` |
| `app_environment` | `development`, `production`, `preview`, `unknown` | `__DEV__` gives `development`; otherwise the update channel if it is one of the three; otherwise `unknown` |
| `analytics_schema` | `2` | `ANALYTICS_SCHEMA`, `lib/analyticsCatalogue.ts:37`. A bundle without it counts as schema 1 |

The build environment is called `app_environment`, never `environment`, because client purchase events already use
`environment` for sandbox or production.

### 2.2 Occurrence time (`before_send`)

`withOccurrenceContext` (`lib/analyticsContext.ts:246-266`) adds the local time **when the event happened**. It uses
the SDK's own enqueue timestamp. So an event queued offline, or a journey end rebuilt at the next launch, keeps its
real local time.

| Property | Values |
|---|---|
| `local_hour` | 0–23 |
| `local_dow` | 1 = Monday … 7 = Sunday |
| `utc_offset_min` | minutes ahead of UTC (BST 60, GMT 0) |

It is added to every event whose name does not start with `$`, and to `$screen`. It is never added to
`$autocapture`, `$identify`, `$set` or any other `$` event.

### 2.3 Added by `track()` itself

`track()` (`lib/analytics.ts:178-211`) adds two more things:

- `policy_edits`: the number of policy edits. That is each property dropped, redacted or cut, plus one for each
  missing required property on a canonical event, plus one for a name that is not catalogued. It is only present
  when that number is above 0.
- `feature` and `feature_area`: from the feature registry, `lib/analyticsFeatures.json`. They are stamped last, so a
  caller can never override them.

The canonical events map to these features and areas:

| Feature (area) | Events |
|---|---|
| `transactions` (core) | the 8 expense, queue and check-in events |
| `auth` (activation) | `identity_reset`, `account_deletion_result` |
| `surveys` (engagement) | the 3 feedback events |
| `profile` (settings) | `analytics_delivery_issue` |

`net` (`online`, `offline`, `unknown`) is **not** common context. Only events that list it in their spec carry it.
It is read from an in-memory value that `context/NetworkContext.tsx:47` keeps up to date
(`lib/analyticsBus.ts:34-40`).

### 2.4 What happens before sending, in order

1. `track()` (`lib/analytics.ts:178-211`):
   - the test tap (tests only);
   - the canonical allowlist, or `unknown_event` for a name that is not catalogued;
   - the privacy filter;
   - `policy_edits`, then `feature` and `feature_area`;
   - the in-process bus;
   - `posthog.capture`.

   It never throws and is never awaited.
2. The SDK's `before_send` steps (`BEFORE_SEND`, `lib/analyticsContext.ts:269-274`):
   - drop launch URLs;
   - shed `$autocapture` once the queue holds 600 events;
   - the privacy backstop (section 8.4);
   - occurrence time.

---

## 3. The 14 canonical events at a glance

| Event | Evidence | Fires when (short) | Dedupe key | Q |
|---|---|---|---|---|
| `expense_journey_started` | observed | an expense surface is first visible for a new task | `journey_id` | Q1 Q2 Q3 |
| `expense_capture_result` | observed | a receipt, screenshot, voice or Siri-text attempt finished | `journey_id` + `attempt_index` | Q4 Q6 |
| `expense_save_result` | observed | a save try did not end durably, or ran at the same time as another | `journey_id` + `save_try` | Q4 Q6 Q7 |
| `expense_journey_ended` | observed | once per journey, at its end (or rebuilt at next launch) | `journey_id` (see 4.4) | Q1–Q7 |
| `expense_record_changed` | observed | an edit or delete of a transaction returned | event uuid | Q4 Q5 |
| `offline_record_resolved` | system | a queued row left the offline queue | `journey_id` + `qk` (see 4.6) | Q4 Q6 |
| `offline_queue_discarded` | system | queued or parked rows were destroyed | event uuid | Q6 |
| `balance_checkin_failed` | observed | a balance check-in save threw | event uuid | Q4 |
| `identity_reset` | system | just before PostHog forgets the person | event uuid | Q4 Q0 |
| `account_deletion_result` | observed | account deletion answered, failed or timed out | event uuid | Q4 Q5 |
| `analytics_delivery_issue` | system | first background after the SDK lost events | event uuid | Q0 |
| `feedback_prompt_shown` | exposure | the feedback card became visible | `prompt_id` | Q1 |
| `feedback_prompt_answered` | self_reported | a chip was tapped | `prompt_id` | Q1 |
| `feedback_prompt_dismissed` | self_reported | the card went away unanswered | `prompt_id` | Q1 |

Dedupe keys are worked out in analysis. None is sent as its own property. They come from the design table
(`design/final_design.md` §A.2, §A.3); only the two in sections 4.4 and 4.6 are written into the query code so far.

### Shared value lists

These are used by the expense events (`lib/analyticsCatalogue.ts:64-232`):

| Domain | Values |
|---|---|
| `surface` | `quick_expense` `scanner` `voice` `siri_text` `atlas_proposal` `atlas_affordability` `statement_backfill` |
| `entry_point` | `home_fab` `feature_tour` `whats_new` `offline_fab` `weekly_recap` `first_wins` `plan_checkin` `plan_card` `audit` `whisper` `check_in_link` `check_in_redirect` `shake` `push_quick_add` `siri_or_widget` `voice_fallback` `home_daily_scan` `scan_gift` `atlas_roast_cta` `feature_tour_scan` `scan_again` `siri_dictation` `voice_direct` `shortcuts_automation` `atlas_proposal_card` `atlas_affordability_card` `statement_import_offer` `unknown` |
| `start_kind` | `user_open` `system_redirect` `system_offer` `commit_tap` |
| `input_method` | `typed` `receipt_scan` `screenshot_scan` `voice_dictation` `siri_text` `atlas_proposal` `atlas_affordability` `statement_import` |
| `stage` / `last_stage` | `entry` `form` `method_choice` `picking` `extracting` `review` `reconcile` `saving_local` `saving_server` `done` `gate_pro` `gate_offline` `gate_permission` `unavailable` |
| journey `outcome` | `saved` `partially_saved` `duplicates_only` `unconfirmed` `failed` `blocked` `abandoned` |
| save `outcome` | `server_confirmed` `local_queued` `mixed` `partial` `duplicates_only` `failed` `blocked` `cancelled` `unconfirmed` |
| capture `outcome` | `rows` `empty` `unparseable` `cancelled` `blocked` `error` |
| `exit_via` | `close_button` `backdrop` `system_back` `header_back` `cancel_recording` `not_now` `switched_task` `unmount` `process_ended_background` `process_ended_foreground` `sign_out` `unknown` |

---

## 4. Expense events

One **journey** is one task: "record this spending". It runs from the first visible expense surface to one
outcome. It survives hand-offs between Quick Expense, the scanner and voice. Inside a journey:

- an **attempt** is one input method;
- a **save try** is one commit.

The tracker is `lib/expenseJourney.ts`. Every call to it is synchronous and wrapped so it never throws. It never
stores or sends an amount, name, merchant or date.

### 4.1 `expense_journey_started`

**When it fires (as built).** The first time the person can see the surface for a new task
(`start()`, `lib/expenseJourney.ts:790-821`). It does not fire again for a hand-off, a vault re-show or a remount
of the same journey.

| Surface | Fires when | `start_kind` / `entry_point` | Code |
|---|---|---|---|
| Quick Expense | the sheet is first drawn (`shown`), not when it is opened behind the vault | `user_open`, or `system_redirect` for `check_in_redirect`; entry from the caller or from the legacy `entry` | `components/QuickExpenseModal.tsx:345-353`, `:359-367` |
| Scanner | once Pro or free-scan access has been worked out | `user_open`; entry noted by the button that led there (≤15 s old), else `unknown` | `app/scan-expenses.tsx:284-289`, `:774-778` |
| Voice | when the screen is first ready to use | `user_open`; `siri_dictation` if opened by Siri, else `voice_direct` | `app/voice-expense.tsx:133-138`, `:196-202` |
| Siri text | the Shortcuts request is handled | `commit_tap`, `shortcuts_automation` | `app/siri-action.tsx:64-71` |
| Atlas proposal card | the user taps to log it | `commit_tap`, `atlas_proposal_card` | `components/chat/ActionProposalCard.tsx:450` |
| Atlas affordability card | the user taps to log it | `commit_tap`, `atlas_affordability_card` | `components/chat/AffordabilityResultCard.tsx:94` |
| Statement backfill | the "add this history" offer is shown | `system_offer`, `statement_import_offer` | `components/BankImportScreen.tsx:1845-1858` |

| Property | Type | Req | Values / notes |
|---|---|---|---|
| `journey_id` | uuid | R | made on the phone (`expo-crypto`); never a database id |
| `surface` | enum | R | `surface` list |
| `entry_point` | enum | R | the journey's **first** entry; hand-offs never change it |
| `start_kind` | enum | R | see table above |
| `net` | enum | R | `online` `offline` `unknown` |
| `legacy_entry` | enum | O | Quick Expense only: `home` `plan_card` `weekly_recap` `offline` `shake` `push` `siri_widget` `whisper` `check_in` `plan_checkin` `scanner` `first_wins` `audit` `unknown` |
| `prefill_kind` | enum | O | Quick Expense only: `none` `whisper` `plan_checkin` `other` |
| `host` | enum | O | backfill only: `route` `dashboard_modal` |
| `scan_access` | enum | O | scanner only: `pro` `free_left` `locked` `unknown` |
| `prev_journey_outcome` | enum | O | journey outcome of the previous journey. Only when the **same account** ended a journey on any surface 30 min or less before this start |
| `prev_had_error` | bool | O | same rule |
| `prev_input_method` | enum | O | `input_method` or `none`; same rule |

The link rule is at `lib/expenseJourney.ts:799-802`. The last ended journey is also saved in AsyncStorage and read
back when the tracker loads (`:342-344`, `:1262-1266`), so the link can survive a relaunch.

**Decision it informs.** Which entry points deserve prominence, and who retries after a failure. It replaces
`log_sheet_opened` for "opened" counts, because that legacy event also counts opens hidden behind Face ID (audit
EXP-06, `evidence/2026-10-11/findings-index.md:99`).

### 4.2 `expense_capture_result`

**When it fires.** An assisted attempt finished: receipt, screenshot, voice dictation or Siri text. It fires once
per attempt; the first call wins (`captureResult()`, `lib/expenseJourney.ts:711-751`). Typed, Atlas and statement
import attempts never send it.

Examples from the code:

- The scanner sends `blocked` + `offline` when offline (`app/scan-expenses.tsx:354`). It sends `blocked` +
  `pro_required` at the Pro gate (`:461`, `:470`). It sends `cancelled` at `camera` or `picker` (`:382`, `:392`).
- The receipt hook sends `blocked` + `permission` (`hooks/useReceiptExpense.ts:127`). It sends `cancelled` at
  `picker` or `method_choice` (`:132`, `:212`).
- Voice sends `cancelled` at `recording` or `background` when the screen lets go before the save was sent
  (`app/voice-expense.tsx:57-68`).

| Property | Type | Req | Values / notes |
|---|---|---|---|
| `journey_id` | uuid | R | |
| `attempt_index` | int 1–20 | R | which attempt in the journey |
| `surface` | enum | R | |
| `input_method` | enum | R | `receipt_scan` `screenshot_scan` `voice_dictation` `siri_text` |
| `outcome` | enum | R | `rows` `empty` `unparseable` `cancelled` `blocked` `error` |
| `net` | enum | R | |
| `error_code` | enum | C | when `error` or `blocked` |
| `error_status` | int 100–599 | C | with `error_code`, when an HTTP status existed |
| `cancel_point` | enum | C | when `cancelled`: `method_choice` `permission` `picker` `camera` `recording` `background` `reconcile` |
| `image_source` | enum | O | `library` `camera` `none` `unknown` |
| `image_count` | int 0–6 | O | |
| `result_count_band` | band | O | rows found |
| `duplicate_count_band` | band | O | rows that already exist |
| `low_conf_count_band` | band | O | low-confidence rows |
| `dropped_invalid_band` | band | O | rows thrown away as invalid |
| `response_shape` | enum | O | `empty_text` `unparseable` `no_list` `list` `unknown` |
| `foreign_currency` | bool | O | receipt in another currency |
| `source_date_delay` | log_delay | O | how old the receipt's printed date is |
| `extract_ms` | int 0–1,800,000 | O | extraction time |
| `is_fallback` | bool | O | sent only as `true` |
| `fallback_from` | enum | O | `input_method` the person fell back from |
| `after_journey_end` | bool | O | sent only as `true` |

An `error` adds 1 to the journey's `error_count`. A `blocked` adds 1 to its `blocked_count`.

**Decision it informs.** The client timeout, the copy for "empty" versus "unreadable", and the permission copy. For
funnels it replaces `expense_receipt_scanned`, which only fires on success. It answers audit EC-01: the scanner had no
funnel events (`evidence/2026-10-11/findings-index.md:65`).

### 4.3 `expense_save_result`

**When it fires.** A save try resolved **without** a durable result: `partial`, `duplicates_only`, `failed`,
`blocked`, `cancelled` or `unconfirmed`. It also fires for **any** save try flagged `concurrent: true` (another try
of the same journey had not finished), and then durable results are sent too (`lib/expenseJourney.ts:670-695`).

**A normal successful save sends no `expense_save_result`.** That success only shows in `expense_journey_ended`.

**Rule: a failed save that already stored items is `partial`.** If the emitter reports `failed` but some items were
already saved on the server or queued offline, the tracker changes it to `partial` (`lib/expenseJourney.ts:632-636`).
Those rows are real, so the try is not a plain failure. It still counts as an error, and the journey then ends
`partially_saved`, unless a later try in the same journey ends durably or finds the rest already there
(`duplicates_only`); then it ends `saved`. Three places use this:

- the scanner batch that throws part-way (`app/scan-expenses.tsx:584-590`);
- the statement backfill that throws after inserting some rows (`components/BankImportScreen.tsx:1478-1486`);
- the Quick Expense online save whose insert failed while its write-ahead copy stayed in the offline queue
  (`components/QuickExpenseModal.tsx`, `failedSave`). It reports `failed` with one queued item, so it is `partial`
  with its `error_code`, and the journey ends `partially_saved` with `persistence` `local_queued`. The row is
  not lost: the queue flush completes it later and sends `offline_record_resolved` with origin `qe_write_ahead`.
  Only when the local write itself failed (nothing queued) is it a plain `failed`.

Other examples:

- **Quick Expense** sends `blocked` for `invalid_amount`, `no_session` and `offline_card_unavailable`
  (`components/QuickExpenseModal.tsx:561`, `:565`, `:600`). It sends `failed` + `local_storage` when the offline
  write fails (`:650`). Its online save writes the row to the offline queue (origin `qe_write_ahead`) before the
  sheet shows "Saved" and takes it off once the server has it, so a successful online save still ends `saved` /
  `server_confirmed` and sends no `offline_record_resolved`; a network failure keeps that queued row and ends `saved` /
  `local_queued` with `net_fallback: true`.
- **The scanner** sends `blocked` for `nothing_included`, `invalid_amount` and `missing_name`
  (`app/scan-expenses.tsx:600`, `:614`, `:619`). It sends `cancelled` at `reconcile` (`:728`).
- **Atlas** sends `duplicates_only`, `partial` or `failed` (`components/chat/ActionProposalCard.tsx:249-266`).
- **Voice and Siri** send `unconfirmed` or `failed` (section 4.8).

| Property | Type | Req | Values / notes |
|---|---|---|---|
| `journey_id` | uuid | R | |
| `attempt_index` | int 1–20 | R | the attempt this save belongs to |
| `save_try` | int 1–50 | R | which commit in the journey |
| `surface` | enum | R | |
| `input_method` | enum | R | any of the 8 |
| `outcome` | enum | R | save outcome list |
| `net` | enum | R | |
| `block_reason` | enum | C | when `blocked`: `invalid_amount` `missing_name` `nothing_included` `offline_card_unavailable` `no_session` |
| `error_code` | enum | C | when `failed`, `partial` or `unconfirmed`, if the emitter knows it |
| `error_status` | int 100–599 | C | with `error_code`, when an HTTP status existed |
| `cancel_point` | enum | C | when `cancelled`: only `reconcile` |
| `items_saved_band` | band | O | sent when the emitter passed that count |
| `items_queued_band` | band | O | same |
| `items_not_saved_band` | band | O | same |
| `items_duplicate_band` | band | O | same |
| `balance_update_failed` | bool | O | sent only as `true` |
| `concurrent` | bool | O | sent only as `true` |

**Decision it informs.** Validation UX and durability fixes. It covers audit EXP-08 (validation and failure were not
measured, `evidence/2026-10-11/findings-index.md:101`).

### 4.4 `expense_journey_ended`: the task row

**When it fires.** Exactly once per journey (`finishJourney`, `lib/expenseJourney.ts:555-584`). That happens in
one of these cases:

- **The surface ends it.** For example close, back, unmount, or the save completing.
- **A hand-off is not picked up within 15 s.** It ends with `exit_via: unknown`
  (`lib/expenseJourney.ts:1012-1032`).
- **A new journey starts while 10 are already open.** The least recently active one ends with
  `exit_via: unknown` (`:932-937`).
- **Just before every identity reset.** Every open journey ends with `exit_via: sign_out`, under the person it
  started with (`:1134-1150`).
- **At the next launch, for a journey the app never finished.** It is rebuilt with `reconstructed: true` and
  timestamped at its last activity (`runRecovery`, `:1193-1239`, called from `app/_layout.tsx:585`). This only
  happens for the same account, for a journey that was visible, and when it was idle 7 days or less. PostHog must
  also already be identified as that account: the code checks 3 times, 2 s apart. If any of these fails, the journey
  is dropped without an event.

Two rules stop an early end:

- While a hand-off is fresh, or while a save is still running at `saving_local` / `saving_server`, an `end()` call
  without an outcome is ignored. So is one from a surface the journey has since moved on from (`:883-896`).
- A journey that was never visible sends nothing (`:559-565`).

| Property | Type | Req | Values / notes |
|---|---|---|---|
| `journey_id` | uuid | R | |
| `surface` | enum | R | the **final** surface |
| `surfaces_path` | code ≤100 | R | e.g. `quick_expense>scanner`; at most 4 hops (the first and the latest three) |
| `entry_point` | enum | R | the first entry |
| `start_kind` | enum | R | |
| `outcome` | enum | R | journey outcome (table below) |
| `persistence` | enum | R | `server_confirmed` `local_queued` `mixed` `none`. `unknown` is allowed but the code never sends it |
| `last_stage` | enum | R | the stage the journey was in when it ended: the last one a surface set, not the furthest. It can move back (a scanner save that throws returns to `review`, `app/scan-expenses.tsx:591`) |
| `attempt_count` | int 0–20 | R | |
| `save_try_count` | int 0–50 | R | |
| `error_count` | int 0–50 | R | capture errors plus failed, partial and unconfirmed saves |
| `active_ms` | int 0–1,800,000 | R | time in the foreground |
| `background_count` | int 0–100 | R | times the app went to the background |
| `net` | enum | R | always `unknown` on a rebuilt end |
| `exit_via` | enum | C | when the outcome is not `saved`, `partially_saved` or `duplicates_only`, **and on every rebuilt end** (`process_ended_background` / `_foreground`); default `unknown` |
| `switched_to` | enum | C | only with `exit_via: switched_task`: `add_money` `statement_import` `other` |
| `error_code` | enum | C | the last error, when the outcome is `failed`, `partially_saved` or `unconfirmed` |
| `methods_path` | code ≤100 | O | e.g. `voice_dictation>typed` |
| `final_input_method` | enum | O | |
| `blocked_count` | int 0–50 | O | only when above 0 |
| `items_saved_band` | band | O | only if there was at least one save try |
| `items_not_saved_band` | band | O | same |
| `items_duplicate_band` | band | O | same |
| `items_queued` | int 0–200 | O | exact count, for durability; same condition |
| `log_delay` | log_delay | O | the newest saved item |
| `log_delay_oldest` | log_delay | O | only when more than one item was saved or queued |
| `form_ms` | int 0–1,800,000 | O | typed: journey start to the Save tap |
| `corrected_fields` | list ≤5 | O | `amount` `name` `category` `date` `direction` |
| `rows_excluded_band` | band | O | |
| `duplicates_included_band` | band | O | |
| `category_choice` | enum | O | `user` `auto` `prefill` |
| `named` | bool | O | |
| `prefill_kind` | enum | O | `none` `receipt` `recent_chip` `whisper` `plan_checkin` `other` |
| `direction_mix` | enum | O | `expense` `income` `mixed` |
| `suspended_count` | int 0–100 | O | times the vault hid the sheet again; only when above 0 |
| `had_amount` | bool | O | only when the outcome is `abandoned` |
| `had_name` | bool | O | only when the outcome is `abandoned` |
| `balance_update_failed` | bool | O | sent only as `true` |
| `net_fallback` | bool | O | sent only as `true` |
| `reconstructed` | bool | O | sent only as `true` |

**How the outcome is worked out** (`deriveOutcome`, `lib/expenseJourney.ts:451-473`). Only save tries that reached a
write count. `blocked` and `cancelled` tries never wrote.

| Outcome | When |
|---|---|
| `unconfirmed` | the last try was still in flight at `saving_server` when the journey closed, or the last write was `unconfirmed` |
| `saved` | the last write was durable (`server_confirmed`, `local_queued`, `mixed`); or it was `duplicates_only` after an earlier durable or `partial` write |
| `partially_saved` | the last write was `partial`; or it failed after an earlier durable or `partial` write |
| `duplicates_only` | the last write found everything already there, and nothing earlier was durable or partial |
| `failed` | at least one write, nothing durable or partial |
| `blocked` | no write, and the journey's stage at the end is a gate (`gate_pro`, `gate_offline`, `gate_permission`, `unavailable`) |
| `abandoned` | no write, and the stage at the end is not a gate |

`persistence` is `mixed` when items are both on the server and in the offline queue
(`lib/expenseJourney.ts:475-480`). `server_confirmed` means the row is on the server. Whether the balance changed is
reported only by `balance_update_failed`.

**Dedupe.** One terminal row per `journey_id`: prefer a row that is not rebuilt, then the earliest timestamp
(`TERMINAL_KEY`, `scripts/posthog/expenseJourneyQueries.cjs:44`, used at `:133`).

**Decision it informs.** Priorities across all expense surfaces. **This is the task row.** It replaces
`transaction_logged` for "tasks completed".

### 4.5 `expense_record_changed`

**When it fires.** Once per call to `editTransactionAmount` or `deleteTransaction`, just before it returns, whether
it worked or not (`noteRecordChanged`, `lib/transactionEdit.ts:78-105`; the functions start at `:290` and `:460`).

| `surface` | Where |
|---|---|
| `activity_sheet` | `components/EditTransactionSheet.tsx:100`, `:124` |
| `toast_undo` | `components/ExpenseLoggedToast.tsx:181` |
| `voice_undo` | `app/voice-expense.tsx:313` |
| `atlas_card` | `components/chat/ActionProposalCard.tsx:545`, `:566` |
| `unknown` | any other caller |

| Property | Type | Req | Values / notes |
|---|---|---|---|
| `action` | enum | R | `edit` `delete` |
| `surface` | enum | R | table above |
| `outcome` | enum | R | `saved` `failed` |
| `record_source` | enum | R | `manual` `statement_scan` `statement_import` `other` `unknown` |
| `direction` | enum | R | `expense` `income` `transfer` `unknown`. An edit uses the row's type; a delete uses the sign of the stored amount |
| `fields` | list ≤6 | O | `amount` `name` `category` `date` `budget_exclusion` `direction` |
| `amount_change` | enum | O | see below |
| `record_age` | log_delay | O | edits only: how old the row's stored date (`created_at`, read before the edit) is, in local calendar days |
| `journey_id` | uuid | O | toast and voice undo |
| `error_code` | enum | O | on failure |

`amount_change` compares the new size with the old one (`lib/transactionEdit.ts:56-68`):

- `same`;
- `decimal_slip`: new ÷ old is within 5% of 10, 100, 0.1 or 0.01;
- `down_large`: below 0.5×;
- `down_small`: 0.5× up to 1×;
- `up_small`: above 1× up to 2×;
- `up_large`: above 2×, or the old amount was 0.

**Decision it informs.** Amount-entry UX, and whether people log net or gross. It replaces `transaction_log_undone`
(toast only) for delete counts. Never add the two together.

### 4.6 `offline_record_resolved`

**When it fires.** A queued row leaves the active offline queue. There are four ways:

| `resolution` | When | Code |
|---|---|---|
| `synced` | the flush inserted it | `lib/offlineQueue.ts:764` |
| `already_on_server` | the insert hit 23505 (the row was already there) | `:733` |
| `parked` | the server rejected the row itself (`rejected_permanent`), or 5 attempts failed (`max_attempts`) | `:622`, `:632` |
| `removed_by_user` | Remove in the Needs attention list | `:402-418`, called from `app/profile/needs-attention.tsx:102` |

Only enums, counts and client uuids are sent: never the amount, merchant, date, `localId` or `external_id`
(`noteResolved`, `lib/offlineQueue.ts:163-186`).

| Property | Type | Req | Values / notes |
|---|---|---|---|
| `origin` | enum | R | `qe_offline` `qe_net_fallback` `qe_write_ahead` (a Quick Expense row queued before its online save began; it only reaches a flush when the live save did not finish) `scanner_offline` `scanner_retry` `scanner_rejected` `pot_transfer_audit` `legacy_unknown` (rows queued before schema 2) |
| `record_kind` | enum | R | `expense` `income` `transfer` |
| `resolution` | enum | R | table above |
| `res_n` | int 1–20 | R | counts each time this row has been resolved; kept through park and restore. Rows queued before schema 2 carry no analytics block, so they always send 1 (`lib/offlineQueue.ts:153-156`, `:617-618`) |
| `attempts` | int 0–50 | R | failed flush attempts |
| `queue_age` | enum | R | time in the queue |
| `trigger` | enum | R | `netinfo` `banner_retry` `needs_attention_retry` `bank_account_screen` `balance_checkin` `scanner_post_save` `user` `unknown` |
| `park_reason` | enum | C | when parked: `rejected_permanent` `max_attempts` |
| `error_code` | enum | C | when parked |
| `qk` | uuid | O | the row's client key; missing on rows queued before schema 2 |
| `journey_id` | uuid | O | |
| `input_method` | enum | O | |

**Dedupe.** The final state per `journey_id` + `qk` is the row with the highest `res_n`, then the latest timestamp
(`RESOLUTION_KEY`, `scripts/posthog/expenseJourneyQueries.cjs:47`, grouped at `:186-195`).

**Decision it informs.** Flushing on foreground and the session fix. It answers audit EXP-02: queued expenses
counted as logged even if later parked (`evidence/2026-10-11/findings-index.md:93`).

### 4.7 `offline_queue_discarded`

**When it fires.** When queued or parked rows are destroyed. It is sent only when pending + parked is above 0, or
when the read itself failed.

- **Profile sign-out.** `measureOfflineDiscard('sign_out')` runs on the line before `AsyncStorage.clear()`
  (`app/(tabs)/profile.tsx:430-431`). Its reads are started before the clear, so they see the rows about to be lost
  (`lib/offlineQueue.ts:206-234`).
- **Account deletion cleanup**: `app/(tabs)/profile.tsx:521-522`.
- **The user clears the dead letter**: `clearDeadLetter`, `lib/offlineQueue.ts:380-395`. Here it is sent only when
  parked rows existed; a failed read sends nothing. **No screen calls `clearDeadLetter` today**, so
  `user_cleared_dead_letter` cannot fire yet.

The username-gate sign-out (`context/AuthContext.tsx:833-859`) clears some caches and drafts but never calls
`AsyncStorage.clear()` or touches the offline queue, so it never sends this event.

| Property | Type | Req | Values / notes |
|---|---|---|---|
| `reason` | enum | R | `sign_out` `account_delete` `user_cleared_dead_letter` |
| `pending_band` | band | R | rows still waiting to sync |
| `parked_band` | band | R | rows given up on |
| `read_ok` | bool | R | `false` means the read failed (both bands are then `0`) |
| `oldest_pending_age` | queue_age | O | |

**Decision it informs.** How urgent backlog B1 is: Profile sign-out wiping unsynced expenses. Use `sign_out` events
as the denominator.

### 4.8 Voice and Siri: classifying a failure by stage

A failed voice or Siri-text save is classified by **how far the request got** and **which error class it threw**.
The words of the error are never used for this. This is `classifySiriFailure`, `lib/expenseJourney.ts:1058-1094`.

The stages come from `performSiriAction`, which notes each one in an analytics-only callback
(`lib/siriActions.ts:131-139`):

- `parsing`: just before the words are parsed;
- `parsed`: after parsing;
- `save_sent`: just before the database call.

| How far it got | Error | Reported as |
|---|---|---|
| any stage | `SiriSaveUnconfirmedError` (the write may have gone through) | save try `unconfirmed` |
| `save_sent` | `SiriInputError` asking the person to sign in | save `failed`, `permission` |
| `save_sent` | `SiriInputError` about the currency changing | save `failed`, `conflict` |
| `save_sent` | any other `SiriInputError` | save `failed`, `server` |
| `save_sent` | any other error | save `failed`, its `errorCode()` |
| `parsing` | `SiriInputError` (the parser rejected the words) | capture `error`, `parse_rejected` |
| `parsed`, before the database call | `SiriInputError` (the liveness check) | capture `error`, `auth` |
| before parsing | `SiriInputError` about currency or subscriptions (the wallet read) | capture `error`, `network` |
| before parsing | `SiriInputError` about unlock or sign in | capture `error`, `auth` |
| before parsing | other `SiriInputError` | capture `error`, `unknown` |
| before `save_sent` | not a `SiriInputError` | capture `error`, its `errorCode()` |

The `SiriInputError` messages after `save_sent` come from `refusalReply` (`lib/siriActions.ts:74-80`):

- Postgres `42501` or a `PGRST3…` code gives the "sign in" reply;
- a message mentioning currency gives the "currency changed" reply;
- any other refused write gives the generic "could not save" reply;
- an error `refusalReply` does not recognise becomes `SiriSaveUnconfirmedError` (`:151-154`).

Extra rules on the screens:

- **Voice, microphone.** A capture error whose message matches the microphone or speech-permission prompt is sent as
  `mic_permission` (`app/voice-expense.tsx:77`, `:294-299`).
- **Voice, screen already let go.** If the screen let go of a sent save (Cancel, background or Close), the save was
  already reported `unconfirmed` (`:57-68`). A rejection that arrives later only closes the journey (`:285-286`).
- **Voice, 55 s deadline.** If the deadline is hit after the write was sent (`save_sent`), the save is reported
  `unconfirmed` with `error_code: timeout`. If it is hit earlier (still reading or parsing), nothing was written: it
  is a capture error `timeout` and the journey ends without a save try (`app/voice-expense.tsx`, the
  `SiriSaveUnconfirmedError` branches of `start()`'s catch; `classifySiriFailure` in `lib/expenseJourney.ts`).
- **Siri expiry.** If a Siri request's journey is still open when the request expires, it ends: as an `unconfirmed`
  save with `timeout` when the write had been sent, otherwise as a capture error `timeout` (the expiry timer in
  `app/siri-action.tsx`).
- **Success.** Both surfaces send capture `rows` and save `server_confirmed`, then end the journey
  (`app/voice-expense.tsx:255-257`, `app/siri-action.tsx:77-79`).

Why it matters: a rejected sentence (a copy or parser problem) is separated from a refused write (a session or
server problem). Before this, any `SiriInputError` would have been read as "the parser rejected the words".

---

## 5. Platform and self-report events

### 5.1 `balance_checkin_failed`

**When it fires.** A balance check-in save threw (`components/BalanceCheckInModal.tsx:201`).

| Property | Type | Req | Values / notes |
|---|---|---|---|
| `source` | enum | R | this event's own meaning: `plan_card` `reminder` `link` `home_balance` `accounts` `scan` |
| `error_code` | enum | R | `pending_spends` when offline spends must sync first (`PendingSpendsError`), else from `errorCode()` (`classifyExpenseError`, `lib/expenseJourney.ts:1045-1056`) |

**Decision it informs.** Whether the "pending spends" rule blocks the check-in habit. Read it next to the legacy
`balance_checkin_saved`.

### 5.2 `identity_reset`

**When it fires.** Just before `posthog.reset()`, inside `resetAnalyticsIdentity` (`context/AuthContext.tsx:83-107`).
The before-reset hooks run first, so open journeys have already ended with `exit_via: sign_out`.

It is sent **only when PostHog held an identified person**: the distinct id differs from the anonymous id. When
that cannot be told, it counts as identified (`:59-68`, `:84`, `:92`). The catalogue's own `fires_on` text
(`lib/analyticsCatalogue.ts:599`) still says "before every reset"; the emitter is what decides. Resets happen:

- on `SIGNED_OUT` from a real account. Leaving an anonymous session never resets (`:556-565`);
- on an account switch A → B without a sign-out (`:385-401`).

| Property | Type | Req | Values / notes |
|---|---|---|---|
| `cause` | enum | R | `user_sign_out`, `account_deleted`, `account_switch`, `server_or_expired` |

How the cause is chosen: the code reads a note made 60 s or less before the reset (`lib/analyticsContext.ts:280-307`).

- `user_sign_out`: noted by Profile (`app/(tabs)/profile.tsx:425`) and by the username gate
  (`context/AuthContext.tsx:836`).
- `account_deleted`: noted at `app/(tabs)/profile.tsx:562` and `:568`.
- `account_switch`: noted at `context/AuthContext.tsx:399`.
- `server_or_expired`: there was no fresh note. This is the forced sign-out to watch.

**Decision it informs.** Forced sign-outs are friction: fix the session refresh. It also marks person boundaries
(Q0).

### 5.3 `account_deletion_result`

**When it fires.** After the `delete-user` function answers or the 30 s timeout passes, and before local cleanup
(`app/(tabs)/profile.tsx:529-583`). It is sent as the account being deleted.

| Property | Type | Req | Values / notes |
|---|---|---|---|
| `outcome` | enum | R | `deleted`, `failed`, `unconfirmed_timeout` |
| `error_code` | enum | O | on `failed` |
| `error_status` | int 100–599 | O | on `failed` |

**Decision it informs.** Churn by deletion. It is also an input to the prepared person-deletion script.

### 5.4 `analytics_delivery_issue`

**When it fires.** At most once per app process, on the first move to the background after the SDK lost events
(`lib/analyticsHealth.ts:83-102`, `:150-157`). A loss is any of these:

- **HTTP drop:** an HTTP error on a `/batch` request. The SDK then deletes that batch. Failures on other requests
  (for example feature flags) do not count.
- **Overflow:** an event was added to a full queue of 1000.
- **Shed:** `$autocapture` was dropped because the queue held 600 or more.
- **Policy failure:** the privacy backstop failed and dropped an event.

Network errors are reported in the event, but on their own they never trigger it, because the SDK keeps that batch.

| Property | Type | Req |
|---|---|---|
| `http_drops_band` | band | R |
| `overflow_band` | band | R |
| `shed_band` | band | R |
| `network_errors_band` | band | R |
| `policy_failures_band` | band | R |
| `queue_band` | band | R |

**Decision it informs.** Tune the SDK settings, or look into ingestion (Q0).

### 5.5 Feedback prompt: `feedback_prompt_shown`, `_answered`, `_dismissed`

**Off by default.** Nothing shows and nothing is sent unless you create the `app_config` row `feedback_prompt_v1`
(`components/FeedbackPromptCard.tsx:1-8`, `lib/feedbackPrompt.ts:32`). The row must have `enabled: true`, an
`audience` of `internal` or `all`, and a `questions` object with at least one question switched on. Any shape error
leaves it off (`clampConfig`, `lib/feedbackPrompt.ts:167-205`). Even then, eligibility rules apply, for example an
account at least 72 hours old, cooldowns, and at most 3 asks in 60 days (`decideFeedbackPrompt`,
`lib/feedbackPrompt.ts:570-626`).

When it is on:

- **Trigger.** Only an **online** Quick Expense save can trigger it. `emitExpenseLogged` is only called from
  `components/QuickExpenseModal.tsx:867`, after the row and the balance are both committed.
- **Timing.** The check runs 8 s later (`lib/feedbackPrompt.ts:104`).
- **Which question.** "How did you first hear about Stash?" comes first, once per account; after that, "What were you
  doing just now?". Each is asked only if it is switched on in the config (`lib/feedbackPrompt.ts:556-559`).

| Event | Fires when | Code |
|---|---|---|
| `feedback_prompt_shown` | the card's first visible frame for this showing | `components/FeedbackPromptCard.tsx:551-560` |
| `feedback_prompt_answered` | a chip is tapped. Only after `shown`, and only with that question's codes | `:575-588` |
| `feedback_prompt_dismissed` | the card goes away unanswered, after `shown` | `:296-303` |

The reasons a card is dismissed (`how`):

- `not_now`: the person tapped Not now;
- `ignored_timeout`: 20 s passed. This only applies when no screen reader is on;
- `navigated_away`: the route changed, or another sheet opened;
- `backgrounded`: the app went to the background;
- `undo`: the expense was undone.

| Property | Type | Req | Values / notes |
|---|---|---|---|
| `journey` | enum | R | `expense_log`, `account` |
| `question` | enum | R | `intent`, `discovery` |
| `question_v` | int 1–9 | R | both questions are version 1 today |
| `placement` | enum | R | only `post_expense_save` |
| `prompt_id` | uuid | R | one per showing |
| `journey_id` | uuid | O | on shown and answered |
| `answer` | enum | R on answered | either question's codes (table below) |
| `how` | enum | R on dismissed | `not_now` `ignored_timeout` `navigated_away` `backgrounded` `undo` |

| Question (v1) | Answer codes |
|---|---|
| `expense_log.intent` | `just_bought` `catching_up` `checking_left` `trying_app` `other` |
| `account.discovery` | `friend` `tiktok` `instagram` `creator` `search` `app_store_browse` `school_uni` `other` |

**Decision it informs.** Which jobs to make first-class, and how people find Stash. `shown` and `dismissed` are the
denominators for the response rate.

---

## 6. Legacy events and what changed

### 6.1 The frozen list

The 305 legacy names (`lib/analyticsCatalogue.ts:814-1120`) are every literal event name the source scan found in
`lib`, `app`, `components` and `hooks` at f1dcad5b, plus:

- the CoachMarks names built at runtime (`atlas_history_coachmark_*`, `atlas_persona_coachmark_*`);
- `feature_nudge_shown`.

Their meaning never changes. They pass through the privacy filter (section 8), plus the additive and privacy changes
listed below. A new event must be canonical.

### 6.2 Legacy events with added properties (`LEGACY_CHANGED`)

| Event | Added | Notes |
|---|---|---|
| `transaction_logged` | `direction`, `journey_id`, `currency_iso`, `persistence` | `category` is now limited to the built-in names in `constants/Categories.ts`, else `Other` (`lib/analytics.ts:353-355`). `currency`, `surface`, `entry`, `named` and `backdated` are unchanged. Scanner and Atlas rows still send no `surface` |
| `log_sheet_opened` | `journey_id` | |
| `expense_receipt_scanned` | `journey_id` | |
| `transaction_log_undone` | `journey_id` | never add to `expense_record_changed` |
| `voice_expense_logged` | `journey_id` | never add to `transaction_logged` |
| `statement_backfill_accepted` | `journey_id` | |
| `balance_checkin_saved` | `difference_band`, `currency_iso`, `queue_flushed_first` | money banded, with its currency |

**How to read `transaction_logged` after cutover.** It counts records, not tasks. Filter `direction = 'expense'`.
Never add it to `voice_expense_logged`: voice and Siri send both for one expense (audit EXP-04,
`evidence/2026-10-11/findings-index.md:96`).

`currency_iso` is a 3-letter ISO code. `£` becomes GBP, `$` USD, `€` EUR and `₦` NGN. Anything else that is not
3 letters is left out (`currencyIso`, `lib/analyticsPolicy.ts:60-68`).

### 6.3 Server events (for reference)

| Event | Sent by |
|---|---|
| `trial_started`, `subscription_started`, `subscription_renewed`, `trial_converted`, `subscription_cancelled`, `subscription_refunded`, `subscription_expired`, `subscription_billing_issue`, `subscription_product_changed` | `revenuecat-webhook` (`supabase/functions/_shared/revenueCatAnalytics.ts`, `source: 'revenuecat_webhook'`) |
| `checkin_pushed` | `atlas-checkin` after a delivered push |

The app also sends its own `subscription_started` and `free_trial_started`. In schema 2 these carry
`source: 'client'` (`lib/analytics.ts:954-974`). Billing truth is the server's events and RevenueCat.

---

## 7. CHANGELOG for schema 2

From `CHANGELOG`, `lib/analyticsCatalogue.ts:1280-1476`. It has 41 entries: one `added` entry for each of the 14
canonical events, plus 27 others. Those 27 are changes to existing app events, one server event (`checkin_pushed`)
and one Sentry tag (`ai_error_code`). `added_props` and `removed_props` are machine-readable on every entry. The 7
`LEGACY_CHANGED` entries (section 6.2) are a separate list.

### 7.1 Privacy removals (a value replaced by a band, a yes/no, or nothing)

| Event | Change |
|---|---|
| `goal_reserve_notice` | `reserved_per_day`, `required_per_day` → `reserved_per_day_band`, `required_per_day_band` + `currency_iso`. `days_left` unchanged |
| `goal_invite_shared` | `invite_code` removed |
| `product_discovery_view` | `query` → `query_source` (`item_query`, `item_label`, `default`); `count` kept |
| `account_deletion_survey`, `subscription_cancelled_survey` | `detail` → `has_detail` bool |
| `bnpl_marked` | `provider` → `has_provider` bool |
| `checkin_opened` | `merchant` removed |
| `checkin_advised` | `est_monthly_saving` → `est_monthly_saving_band` + `currency_iso` |
| `checkin_error`, `push_token_register_failed` | raw `reason` → `error_code` (+ `error_status`) |
| `selfclaim_finalized` | `unclaimed`, `unclaimed_total` → `unclaimed_band`, `unclaimed_total_band` + `currency_iso` |
| `paywall_viewed` | `route` removed (it let `/join/CODE` through); `route_pattern` added. Use only `analytics_schema >= 2` |
| `scan_subscription_prompt_shown`, `_added`, `_date_fixed`, `_declined` | `merchant_hash` removed (it was a reversible hash) |
| `$autocapture` | `attr__testID` no longer captured; only `ph-label` (`lib/posthogAutocapture.ts:13`) |
| `transaction_logged` | `category` limited to the built-in names, else `Other` |

### 7.2 Meaning and code-path fixes

| Event | Kind | Change |
|---|---|---|
| `referral_redeem_failed` | semantics_fix | the RPC-error branch sends `reason: 'rpc_error'` + `error_code`; the status branch is unchanged |
| `onboarding_offer` | semantics_fix | on `action: 'failed'`, `error_code` comes from `purchaseErrorCode`; no raw reason |
| `sign_out` | code_path_fix | Profile sign-out now sends it too (`app/(tabs)/profile.tsx:423`). **Counts rise because missing data appears**, not because more people sign out |
| `sign_up` | code_path_fix | the onboarding email path now sends it (`components/onboarding/plan/screens/SavePlanScreen.tsx:289`) |

### 7.3 Added properties on existing events

| Event | Added |
|---|---|
| `sign_out` | `surface` (`profile`, `delete_save_step`, `username_gate`) and `clears_local_data` bool |
| `subscription_started`, `free_trial_started` (app) | `source: 'client'`, `is_trial`, `period_type` (`TRIAL`, `INTRO`, `NORMAL`), `store`, `environment` (`sandbox`, `production`) |

### 7.4 Outside the app bundle

| Item | Change | State |
|---|---|---|
| `checkin_pushed` (server) | `merchant` dropped; `source: 'atlas_checkin'` added; the capture gets a deterministic event uuid and a 5 s timeout (`supabase/functions/atlas-checkin/index.ts`, uncommitted) | **prepared only, not deployed**; deploying it is your call |
| Sentry tag `ai_error_code` | the closed `error_code`, not the message (`lib/gemini_v2.ts:240`) | not a PostHog event |

### 7.5 Cutover rule

From `design/final_design.md` §A.6, as built in the shared query filters:

- **Which events count.** Canonical charts only count app events with `analytics_schema >= 2` from a production,
  non-emulator build, and not from a person flagged internal (`canonicalFilterSql`, `scripts/posthog/lib.cjs:438-445`,
  `:463-470`, `:501-503`).
- **When the headline switches.** The design says: in the first complete local week in which at least 80% of
  signed-in weekly active people send schema 2. This is checked **separately for iOS and Android**, because OTAs
  are per runtime. As built, the H1 tile labels each week `cutover-ready` at 80% or more, `partial coverage` below
  that, and `insufficient sample` below 20 people. Its weeks are Monday-start weeks of the event timestamp, not each
  person's local week, and the latest complete week is marked `provisional`
  (`scripts/posthog/expenseJourneyQueries.cjs:717-731`). You read off the first `cutover-ready` week per OS.
- **Never chain.** Legacy and v2 series are never joined into one line.
- **Meanings never change.** A new meaning gets a new name. Removing a property happens only as a privacy fix.
  Code-path fixes are labelled; mark the OTA date on the dashboards.
- **Retiring legacy events.** Only by your decision, and at least 90 days after cutover.

---

## 8. Reserved and forbidden names, and the privacy filter

### 8.1 Reserved names (only the platform sets them)

The reserved names are:

- every key starting with `$`;
- `ota_update_id`, `ota_embedded`, `ota_emergency`, `app_environment`, `analytics_schema`;
- `local_hour`, `local_dow`, `utc_offset_min`;
- `policy_edits`, `feature`, `feature_area`.

(`RESERVED_PROP_NAMES`, `lib/analyticsPolicy.ts:428-446`.)

If a caller passes one, it is dropped and counted as a `reserved_key` edit.

### 8.2 Forbidden keys

`FORBIDDEN_KEYS` (`lib/analyticsPolicy.ts:449-510`) is 60 exact names, in these groups:

- **Free text:** `description`, `note`, `notes`, `memo`, `detail`, `details`, `comment`, `query`, `search`,
  `search_query`, `item`, `item_query`, `item_label`, `prompt`, `message`, `text`, `content`, `transcript`,
  `ocr_text`, `raw_text`, `title`.
- **Merchants and people:** `merchant`, `merchant_name`, `merchant_key`, `merchant_hash`, `payee`, `counterparty`,
  `name`, `first_name`, `last_name`, `full_name`, `display_name`, `username`, `nickname`.
- **Contact details:** `email`, `phone`, `address`, `postcode`.
- **Codes and secrets:** `invite_code`, `referral_code`, `join_code`, `offer_code`, `token`, `password`, `iban`,
  `account_number`, `sort_code`, `card_number`, `cvv`.
- **Money:** `amount`, `price`, `balance`, `unclaimed`, `unclaimed_total`, `est_monthly_saving`, `reserved_per_day`,
  `required_per_day`, `target_amount`, `salary`, `hourly_rate`.

Patterns, judged on the key **and** the value (`FORBIDDEN_KEY_PATTERNS`, `:522-526`):

- a key containing email, phone, iban, password, token, card_number, sort_code or account_number, unless the value
  is a yes/no (`has_email: true` is fine);
- a money word (amount, price, balance, saving, savings, salary, income) carrying a **number**, unless the key ends
  in `_band`, `_bucket`, `_pct` or `_count`;
- any key ending `_hash` with a string value.

Only two reviewed exceptions exist (`LEGACY_EXEMPTIONS`, `:529-532`): `name` on `credit_health_resource_tapped` and
on `debt_resource_tapped`. Both are static resource names.

### 8.3 How the filter treats legacy events

`sanitizeProps` (`lib/analyticsPolicy.ts:592-679`) checks each key in this order:

1. An `undefined` value is skipped silently. Nothing would be sent, so it is not an edit.
2. A reserved key is dropped.
3. A reviewed exemption is kept (a string over 120 characters is cut).
4. A forbidden key or pattern is dropped.
5. `null` and yes/no values are kept.
6. A number that is not finite is dropped.
7. A string:
   - a value shaped like a uuid passes untouched;
   - an email, a URL, a run of 8 or more digits, or a JWT in the first 512 characters replaces the **whole value**
     with `[redacted]`;
   - otherwise it is cut to 120 characters.
8. A list is kept if it has 20 or fewer simple values (each string checked as above). Otherwise it is dropped.
9. A nested object, a Date or a Map is dropped.
10. Anything else (a function, a symbol) is dropped.

Each drop, redaction or cut is one edit and one recorded violation. If the filter itself fails, it sends `{}` (it
fails closed).

**Canonical events go through this filter too**, after the allowlist (`lib/analytics.ts:186-196`). On valid canonical
properties it changes nothing; a test checks that.

### 8.4 The backstop for direct captures

`activated` and `sign_up` are captured directly, because they need `$set_once` (`setOnceCaptureProps`,
`lib/analytics.ts:1494-1516`; captures at `:1532` and `:1563`). They still go through `sanitizeProps`. The `before_send` backstop (`policyBackstop`, `lib/analyticsContext.ts:202-237`)
also checks every non-`$` event:

- forbidden keys and nested objects are dropped (a list of simple values stays);
- keys starting with `$`, such as `$set_once`, and the two reviewed exemptions stay;
- if the backstop errors, the event is dropped and counted as a policy failure.

### 8.5 Names a canonical spec may never use

`FORBIDDEN_CANONICAL_PROP_NAMES` (`lib/analyticsCatalogue.ts:700-720`) lists synonyms and names that review
removed:

- `entry`, `logging_delay_bucket`, `currency_code`;
- `ev_v`, `event_key`, `attempt_id`, `flow_version`, `flow_id`, `schema_v`;
- `env`, `platform`;
- `duration_ms`, `duration_band`;
- `recovered`, `logging_mode`, `method`, `failure_class`, `row_index`, `is_batch_item`.

A test fails if a canonical spec uses one.

---

## 9. Where the code differs from the design

In every case below, the code is what ships, so the code wins.

1. **A failed save that already stored items is `partial`.** `design/expense_contract.md:891` (F8a) shows a
   scanner batch that throws after 3 of 5 rows as `failed`. The tracker reports it as `partial`
   (`lib/expenseJourney.ts:632-636`), and the journey as `partially_saved` unless a retry saves the rest.
2. **Voice and Siri failures are classified by stage.** `design/expense_contract.md:752` and `:764` say any
   `SiriInputError` is a capture `parse_rejected`. The code separates rejected words, the liveness check, the wallet
   read and a refused write (section 4.8).
3. **`errorCode()` recognises more error shapes than the §A.1 list.** These are a failed Supabase function fetch
   (classified by its inner cause, `timeout` or `network`), a relay error (`server`), `ATLAS_QUOTA`
   (`rate_limited`), `SERVICE_UNAVAILABLE` / `SERVER_CONFIG` (`server`) and a `NETWORK` code (`network`)
   (`lib/analyticsPolicy.ts:212-271`). Otherwise most AI scan, voice and Siri failures would read `unknown`.
4. **`identity_reset` is sent only when PostHog held an identified person.** §A.3 says "before every reset", and so
   does the catalogue's `fires_on` text (`lib/analyticsCatalogue.ts:599`). The code skips the event when no one was
   identified, and never resets when an anonymous session ends (`context/AuthContext.tsx:59-68`, `:556-565`).
5. **The previous-journey link only joins journeys of the same account.** §A.2 says "any expense journey on any
   surface". The code also requires the same user id (`lib/expenseJourney.ts:799-802`).
6. **Rebuilt journey ends have extra conditions.** The design (`design/final_design.md:396-401`) already has the
   7-day limit and the check that PostHog is identified as the signed-in account. The code also requires the stored
   journey to belong to that same account and to have been visible. Otherwise it is dropped without an event
   (`lib/expenseJourney.ts:1172-1239`). A rebuilt end always carries `exit_via` and `net: unknown`, even when it
   saved (`:505`, `:522`).
7. **The final queue state reads `res_n` first.** The design says "argMax(timestamp)"
   (`design/final_design.md:850`). The query takes the highest `res_n`, then the latest timestamp
   (`scripts/posthog/expenseJourneyQueries.cjs:47`).
8. **The forbidden-synonym list is a different list.** The code list (`lib/analyticsCatalogue.ts:700-720`) does not
   contain `recovery_path`, `account_kind`, `split_after_save`, `balance_detected`, `pick_ms`, `review_ms` or
   `save_ms`, which §A.2 lists as removed (`design/final_design.md:116-118`). They still cannot be sent on a
   canonical event, because the allowlist drops any unlisted key (`lib/analyticsCatalogue.ts:781-783`). The code
   list also has names that the §A.2 sentence does not: `entry`, `method`, `flow_id` and `failure_class` (names from
   `design/metrics.md`), `platform`, `env` and `schema_v` (which §B.1 says are not added, `final_design.md:289`),
   plus `currency_code`, `logging_delay_bucket` and `duration_band`.
9. **The cutover check needs a minimum sample, and its weeks are not local weeks.** H1 shows `insufficient sample`
   below 20 people per OS (`scripts/posthog/expenseJourneyQueries.cjs:729`); §A.6 has no minimum. §A.6 also says
   "first complete local week", but H1 groups by Monday-start weeks of the event timestamp
   (`expenseJourneyQueries.cjs:692`, `:700`, `:723`).

---

## 10. Tests that keep the catalogue honest

| Guard | What it fails on | Where |
|---|---|---|
| **Canonical drift gate** | after **every** Jest test: any violation whose rule starts `canonical_` (unknown key, bad value, missing required key, validator error). Legacy filter edits are cleared but do not fail | `jest.afterEnv.js:14-19`, wired in `jest.preset.js:15` |
| Catalogue integrity | not exactly the 14 events; a property, flag, type or range that differs from the golden map; a missing question or decision; a reserved or synonym name; `local_id` on a key that is not `*_id` or `qk`; an event missing from the feature registry | `__tests__/analyticsCatalogue.test.ts:353` |
| Source scan | any literal `track`, `emit` or `posthog.capture` name in `lib`, `app`, `components` or `hooks` that is neither canonical nor legacy | same file, `:643` |
| Validator behaviour | what `validateCanonical` drops and records | same file, `:725` |
| Generated JSON | `docs/analytics/catalogue.json` differs from `buildCatalogueJson()` | same file, `:897` |
| Forbidden keys, static | any `track` or `emit` call in `lib`, `app`, `components`, `hooks`, `context` passing a forbidden key or pattern | `__tests__/analyticsForbiddenKeys.test.ts:357` |
| **Poison test** | see below | same file, `:604` |
| Pipeline | the order of `track()`, `policy_edits`, the feature stamp last, timestamps, never throwing | `__tests__/analyticsTrackPipeline.test.ts` |
| Feature registry | an event not registered, or registered but never sent; a direct `posthog.capture` outside `lib/analytics.ts` | `__tests__/analyticsFeatures.test.ts:107` |
| Save-path safety | an analytics call on an expense save path that is not wrapped, or is awaited, or is imported eagerly | `__tests__/expenseAnalyticsStaticGuard.test.ts`, `__tests__/scanAnalyticsStaticGuard.test.ts` |
| Dashboard property names | a query reading a property the catalogue does not know | `__tests__/posthogPropertyNames.test.ts` |

How the poison test works:

- Every `Analytics.*` builder, `markActivatedOnce`, `markSignUpOnce`, and one valid instance of each canonical event
  is called with input that carries every forbidden key. One builder is skipped, with its reason
  (`setOnboardingFlowVariant`, which sends no event; `SKIP_RUNTIME`, `__tests__/analyticsForbiddenKeys.test.ts:471`).
- Money keys read as `1234.56`. Every other key reads as a tagged string, run twice: once PII-shaped and once as
  ordinary words.
- It fails if a forbidden key, a nested object, an exact amount, a value containing `@`, `://`, a run of 8 or more
  digits or a JWT, a string longer than 120 characters, or any content from a forbidden key reaches
  `posthog.capture`. It also checks each builder's own output before the filter runs.

---

## 11. How to add or change an event

Work through this in order. The tests above enforce most of it.

1. **Decide whether it is new.** A new meaning gets a new canonical name. Never redefine an existing name. The legacy
   list only gets shorter. Removing a property is only allowed as a privacy fix, recorded in `CHANGELOG`.
2. **Write the catalogue entry** in `CANONICAL_EVENTS` (`lib/analyticsCatalogue.ts:370`):
   - `status`, `since`, `evidence`, `questions` (at least one Q), `decision`, `fires_on`, and `props`;
   - reuse the shared value lists;
   - no reserved, forbidden or synonym names;
   - `local_id` only on `*_id` or `qk`;
   - money only as a band, with `currency_iso`.
3. **Register the feature.** Add the event to `events` in `lib/analyticsFeatures.json`.
4. **Write the emitter.**
   - Use `emit()` (`lib/analytics.ts:217`), so a misspelt name fails to compile.
   - On a product path, wrap the call in `safeEmit()` and never await it.
   - Modules on a save path load `lib/analytics` lazily.
   - Send only what the spec lists.
5. **Update the tests.**
   - In `__tests__/analyticsCatalogue.test.ts`, add the event to the pinned name list in the first integrity test
     (`:356-371`; `NAMES` itself is read from the catalogue) and to the golden map `EXPECTED_PROPS`. That test pins
     exactly 14 events today. An event-local value list also goes in `EXPECTED_INLINE_ENUMS`.
   - Add emitter tests for when it fires and with what.
   - If the emitter is on a save path, add the file to the static guards.
6. **Bump `ANALYTICS_SCHEMA`** (`lib/analyticsCatalogue.ts:37`) for any catalogue change. To go to 3 you also need
   to:
   - widen the literal types `since: 2` (`:353`) and `schema: 2` (`:1200`);
   - update the `toBe(2)` checks in `__tests__/analyticsCatalogue.test.ts:355`, `:592` and `:919`, and the
     `since: 2` check at `:414`.
7. **Record changes to existing events** in `LEGACY_CHANGED` or `CHANGELOG`, with exact `added_props` and
   `removed_props`. If the new properties should reach dashboards, add the names to
   `scripts/posthog/legacyPropertyKeys.json`.
8. **Regenerate the JSON.** The test writes `docs/analytics/catalogue.json` when the variable is set.

```bash
UPDATE_CATALOGUE_JSON=1 npx jest __tests__/analyticsCatalogue.test.ts
```

**9. Run the gates.** First the type check:

```bash
npx tsc --noEmit
```

Then the full suite:

```bash
npx jest
```

**10. Dashboards.** Add or change tiles in `scripts/posthog/expenseJourneyQueries.cjs` and
`scripts/posthog/setup.mjs`. Keep `__tests__/expenseJourneyQueries.test.ts` and
`__tests__/posthogPropertyNames.test.ts` green. Then print the plan. This needs no key, uses no network and writes
nothing (`scripts/posthog/setup.mjs:5`):

```bash
node scripts/posthog/setup.mjs --dry-run
```

Once you have a valid PostHog personal API key, check the tiles read-only with
`node scripts/posthog/setup.mjs --verify`. Only after `--verify` passes, and only if you approve the write, run it
with `--apply`.

**11. Release.** Ship through `npm run ota:prepare` and `npm run ota:publish`, per runtime, after the release checks
in `docs/deploy/ota-safety.md`, and only when you decide to publish. The event exists only once that bundle reaches
people. Mark the OTA date on the dashboards, and wait for cutover per OS before reading the headline.

---

## 12. What this catalogue cannot tell you yet

- **Anything live.** No new event has been received, because no build carries them. The v2 tiles have never run
  against PostHog (key rejected with 403 on 12 Oct). Once the key is replaced, 0 rows is expected until the OTA; an
  error is not.
- **The feedback answers.** They stay empty until you turn on `feedback_prompt_v1`.
- **`user_cleared_dead_letter`.** It is wired, but no screen calls `clearDeadLetter`.
- **`checkin_pushed` without the merchant.** This needs the prepared `atlas-checkin` change to be deployed. The
  code at the base commit f1dcad5b still sends `merchant`; the deployed copy was not inspected for this page.
- **History.** Legacy events before the OTA are not rewritten or backfilled. Old and new series are never joined.
