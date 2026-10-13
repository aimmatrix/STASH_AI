# Expense-logging journey: measurement contract v1 and instrumentation plan

Design only. Nothing in the repository was changed. I read the code at `the behaviour-intel worktree` (origin/main f1dcad5b, clean) and the audit notes `../evidence/2026-10-11/expense_capture.md`, `expense_manual.md`, `critic.md`, `live.md` §D and `_findings_index.md`.

Labels:
- **[V]**: verified in code at the cited `path:line`.
- **[I]**: inferred from the code, not observed at runtime.

Every path below is relative to the repo root.

---

## 0. Scope, outcome and constraints

**The decision this contract supports.** For each way of logging an expense, it shows the founder:
- what the user was trying to do;
- how they got there;
- when it happened (local time);
- whether the task ended with a record that is really stored (and where);
- where the user struggled or recovered;
- whether they came back.

It also gives one task-level row per attempt, so that "did fix X help?" can be read from completion rate, time to log and recovery rate by `flow_version`.

**What it is**:
- 4 canonical journey events;
- 2 record-mutation events;
- 4 offline-queue events;
- 1 balance-correction failure event;
- 2 self-reported feedback events, disabled by default;
- additive properties on 7 existing events.

All of it is JS/TS, safe to ship by OTA, and needs no migration or new vendor. The only new storage is two local AsyncStorage keys used by analytics.

**Data classes.** Every property in this contract belongs to one class:

| class | meaning | examples |
|---|---|---|
| observed | an actual state transition, emitted where it happened | `expense_save_result.outcome`, `offline_record_resolved.resolution` |
| derived | computed on the device from observed facts by a documented, versioned rule | `logging_mode`, `recovered`, journey `outcome`, `exit_via` for reconstructed endings |
| self_reported | what the user said, from fixed reason codes only | `expense_feedback_given.reason_code` |
| hypothesis | interpretation that lives only in dashboards, never in events | "immediate = logged in the moment" |

**Out of scope.** These paths exist but are not expense logging. They are not instrumented here:
- **B2, split-bill receipt** (`app/split-bill/scan.tsx`): writes `splitbill-create`, not `transactions`.
- **B3, receipt in an Atlas check-in** (`app/assistant/[id].tsx:3301-3340`): writes only the check-in answer.
- **D, connected-bank sync**: a server writer, and new linking is off by flag (`app.config.js:76-82`).
- **Statement "apply to plan"** (`components/BankImportScreen.tsx:1439-1688`): budgets and subscriptions belong to another contract. Only its **backfill into Recent Activity** is covered here.
- **Add cash / income** (`components/AddCashModal.tsx`): the same contract can be reused later with `direction:'income'` (§5.10).
- **Onboarding spends** (`components/onboarding/plan/PlanOnboardingFlow.tsx:895-920`): already fully measured by `onboarding_spend_scan_*` and `onboarding_spends_saved` (EC-20 ok). They are complementary here and not part of the canonical journey set in v1.

---

## 1. Journey map, one table per surface (only paths that exist)

Each row is a stage, in order:
- **Entry**: what started the journey.
- **Method**: how the record is entered.
- **Input**: image selection or typing.
- **Extract**: OCR / AI / parser.
- **Review**: the user checks or corrects.
- **Save attempt**: the user commits.
- **Durable result**: local queue, or server confirmation.
- **Recovery / completion**: what follows.

### 1.1 Quick Expense, the one typed form
File: `components/QuickExpenseModal.tsx` (root-mounted overlay, `app/_layout.tsx:602`) and `components/ExpenseEntry.tsx`.

| stage | what happens | code |
|---|---|---|
| Entry | `requestQuickExpenseOpen` / `noteQuickExpenseOpen` carry the legacy `LogSheetEntry`. The callers are listed in the entry list below this table | `lib/quickExpenseEvents.ts:46-62` |
| Open | The `visible` effect resets the form and takes the options and the prefill. The sheet is SHOWN only when `visible && !suspended`; the vault can hold it hidden | `QuickExpenseModal.tsx:147,225-263` [V] |
| Method | Typed (default). The tiles: "Scan bank app" (hands off to Scanner), "Scan receipt" (in-sheet prefill, Pro), "Speak it" (hands off to Voice, iOS new builds only) | `ExpenseEntry.tsx:166-176`; handlers `QuickExpenseModal.tsx:775,783-795,798` |
| Input | Amount (required). Optional: name, category (auto-suggested after a 250 ms debounce), today/yesterday, account, "split with others". Recent chips and the whisper / plan prefill can fill fields | `:309-364`, `:247-261` |
| Extract (receipt only) | `scan_receipt_items`, held for at least 1.6 s. Prefills the merchant and the total. The receipt date is ignored. A foreign currency leaves the amount blank | `hooks/useReceiptExpense.ts:80-136` [V] |
| Review | The same form. The user edits the prefilled fields | |
| Save attempt | `guardSave(saveExpense)`, a synchronous single-flight | `:698-699`, `:376` |
| Blocked | Invalid amount (Alert); no user (silent); offline with a card selected (Alert) | `:380-384`, `:410-416` [V] |
| Durable (offline) | `enqueue` to `@stashai_offline_queue`, then "Saved", then close | `:418-449` [V] |
| Durable (online) | **Optimistic.** "Saved" and close come FIRST (`:470-482`). Then the background tail: insert, then the balance RPC, then success (`:629-645`). A network error on a wallet row falls back to the queue (`:526-560`). Other failures give an Alert "Tap Quick Expense to retry" (`:583-620,688-691`). Nothing is durable until the insert lands (EXP-07) | [V] |
| Recovery / completion | Online success: `ExpenseLoggedToast` with Undo (`:632`). Queued saves: no toast. Failure: the user must reopen the sheet, which starts a NEW open | [V] |

Entry callers:
- Home FAB and the feature-tour / What's New "log" CTA, all as `home` (`app/(tabs)/index.tsx:2150,4190,4202`)
- `offline` (`:2743`)
- `weekly_recap` (`:2237`)
- `first_wins` (`:2992`)
- `plan_checkin` (`:2358`)
- `audit` (`app/(tabs)/audit.tsx:589`)
- `whisper` (`components/AIWhisper.tsx:312`)
- `check_in`, both a link (`components/BalanceCheckInModal.tsx:102`) and an automatic redirect (`:149`)
- `shake` (`app/_layout.tsx:862`)
- `push` (`:904`)
- `siri_widget`, which covers the Siri Shortcut, the widget and the voice-screen "Type an expense" fallback (`app/_layout.tsx:972,1309`, `app/quick-expense.tsx:12`)
- `scanner` (dead: `app/scan-expenses.tsx:158`)

### 1.2 Screenshot scanner `/scan-expenses` (path A)
File: `app/scan-expenses.tsx`, `lib/scanTransactions.ts`.

| stage | what happens | code |
|---|---|---|
| Entry | Live routes in:<ul><li>Quick Expense "Scan bank app", a hand-off (`QuickExpenseModal.tsx:794`)</li><li>Home "Daily Scan" pill, hidden on Focused Home (`app/(tabs)/index.tsx:3702`)</li><li>Scan-gift "use" (`:1637`)</li><li>Atlas Roast CTA (`app/assistant/[id].tsx:4043`)</li><li>Feature-tour slide route (`app/(tabs)/index.tsx:1296-1310`)</li><li>"Scan more" on the done step (`app/scan-expenses.tsx:889`)</li></ul>The `?from=log` hand-in is dead code | [V] |
| Gate | Access spinner, then `ProGate scanReceipts` (lock card once the free scan is spent) | `:457,499-504` |
| Method | "Choose Screenshots" (library) or "Or photograph a paper statement" (StashCamera; its library escape hatch can still return library photos) | `:535,539`; `components/StashCamera.tsx:196,313-316` |
| Input | Offline block Alert (`:181-184`). Camera cancel (`:205`). Picker cancel or empty (`:212`). At most 6 images | [V] |
| Extract | `scan_transactions`, with no client timeout. Duplicate flags come from up to 200 history rows. **An empty result and an unparseable reply both return `[]`** | `lib/scanTransactions.ts:170-203`; `lib/scanParsing.ts:130-150` |
| Extract result | Rows go to review (`:234-242`). Zero rows give the "No transactions found" Alert and a return to pick (`:225-233`). An error gives the Alert "Scan failed"; `PRO_REQUIRED` opens the paywall (`:243-263`) | [V] |
| Review | Per row: include, name, direction, amount, category, account, date. Bulk "Pay everything from". Duplicates are excluded by default. Low-confidence rows show a strip | `:576-771` |
| Save attempt | `handleSave` validates. Then the subscription reconcile sheet may run. Then `commitSave`. **There is no synchronous single-flight.** The button only disables once `step==='saving'` renders [I] | `:331-397,753-760` |
| Durable | Per row: insert (`source:'statement_scan'`), then the account RPC (rollback if it fails), else a wallet aggregate. Any failing row goes to the offline queue as `queued` / `rejected` / `failed`. Offline means every row is queued. `handledIds` makes a retry skip rows already handled | `lib/scanTransactions.ts:339-565` [V] |
| Recovery / completion | The done step shows the counts. "Saved, but your balance didn't update". Then Match-my-bank (balance correction), Split, Close, Scan more. A save that throws returns to review, and a retry skips handled rows | `:308-327,773-895` |
| Exits | Header back (`:484`); the "statement instead" cross-link to `/import` (`:552`); Close (`:881`) | [V] |

### 1.3 Receipt into Quick Expense (path B)
This lives entirely inside §1.1 (surface `quick_expense`). The method is `receipt_scan`.

Stages, in order:
1. **Method choice.** A Pro check runs first. A non-Pro user gets the upsell sheet (`useReceiptExpense.ts:139-145`). A Pro user gets an Alert: Take photo / Choose from library / Cancel. The Cancel button has no handler (`:146-151`).
2. **Permission.** If denied, an Alert offers Settings (`:84-93`).
3. **Picker or camera.** A cancel returns empty (`:96`).
4. **Extraction.** Success fires `expense_receipt_scanned` and prefills the fields (`:103-119`). Failure: `PRO_REQUIRED` opens the sheet (`:125-129`); anything else shows the Alert "Couldn't read that receipt" (`:130-133`).
5. **Review and save** follow the Quick Expense rows. Nothing marks the saved row as receipt-prefilled (EC-08).

### 1.4 Voice `/voice-expense` (iOS, native module required)
File: `app/voice-expense.tsx`, `lib/siriActions.ts`.

| stage | what happens | code |
|---|---|---|
| Entry | Quick Expense "Speak it", a hand-off (`QuickExpenseModal.tsx:775`); Siri "Stash it" → `/siri-action` → `/voice-expense?requestId=` (auto-starts with a one-use grant, `:207-211`) | [V] |
| Gate | Readiness: signed in, onboarded, vault unlocked (`:72-73`). No `ExpenseDictation` module means "needs the latest iPhone build", plus "Type an expense" (`:231-233`) | |
| Input | `start()` → native dictation, with one random `op.id` per recording (`:141-145`). Mic or speech permission errors show inline (`:213-214`) | |
| Extract | On-device parse plus a category lookup (`lib/siriActions.ts:116-118`) | |
| Save | RPC `log_siri_expense`, idempotent on `op.id`, 55 s deadline. **No offline queue**: a transport error becomes "uncertain" | `lib/siriActions.ts:119-153`; `app/voice-expense.tsx:149-162` |
| Durable | Server only. The phases end as `saved` / `error` / `uncertain` | `:163-181` |
| Recovery / completion | Undo via `deleteTransaction` (`:187-205`); "Try speaking again"; "Type an expense instead", which goes to `/quick-expense` (`:254`) | |
| Exits | Cancel recording (`:82-94`); backgrounding cancels (`:116`); Close goes Home (`:220,224`); unmount (`:117-128`) | |

### 1.5 Siri text intent (Shortcuts automation, surface `siri_text`)
File: `app/siri-action.tsx`.
- `performSiriAction(request,…)` runs once per request id and is joined across remounts (`:134-145`).
- The reply is spoken through `finish`.
- There is no review UI, and the same RPC is used as in §1.4.
- The timeout fallback is "could not confirm" (`:153-159`).

### 1.6 Atlas
Two log surfaces share `logProposedItems` (`components/chat/ActionProposalCard.tsx:150-196`, the `log_manual_transaction` RPC, atomic and idempotent on `local:<reference>`):
- **Proposal card** "Log", 1..N items, `runLog` (`:353-371`).
- **Affordability card** "Log {amount}", 1 item (`components/chat/AffordabilityResultCard.tsx:72-97`).

A partial failure says "Logged {done} of {total}. Try again to finish". A retry reuses the references.

There is also a **legacy planned expense** surface: `addPlannedExpense` (`app/assistant/[id].tsx:1809-1858`) does a direct insert with no balance RPC. A 23505 shows "Already added".

### 1.7 Statement backfill into Recent Activity (bulk import)
File: `components/BankImportScreen.tsx`. It is hosted at the `/import` route (`acceptWebAudit` true, `app/(tabs)/import.tsx:26`) or in the dashboard pageSheet modal (`app/(tabs)/index.tsx:4026-4040`, `acceptWebAudit` false).

Stages:
1. **Offer.** After an analysis, `backfillStatus` becomes `'offer'` (`:716-717`). The card says "Add to Recent Activity" / "Not now" (`:2157-2183`).
2. **Save.** `handleBackfillActivity` dedupes against the user's own rows by local day, signed amount and merchant. It inserts in chunks of 50 with `source:'statement_import'` and no `external_id` (`:1351-1437`).
3. **Outcome.** Success fires `statement_backfill_accepted {inserted, skipped}`. Failure shows the Alert "Could not add history" and returns to the offer.

### 1.8 Offline queue sync (after the journey)
Files: `lib/offlineQueue.ts`, `lib/offlineEvents.ts`.

- **Writers**:
  - Quick Expense, offline and network fallback (`components/QuickExpenseModal.tsx:430,543`)
  - Scanner (`lib/scanTransactions.ts:391`)
  - Pot-transfer audit rows (`lib/wallet.ts:104`)
- **Flush triggers**:
  - NetInfo comes back online (`startAutoSync`, `:675-704`, wired at `app/_layout.tsx:726`)
  - Banner retry (`components/OfflineBanner.tsx:213`)
  - Needs-attention retry (`app/profile/needs-attention.tsx:91`)
  - Bank-account screen (`app/bank-account/[id].tsx:216`)
  - Balance check-in pre-flight (`lib/balanceCheckInSave.ts:80`)
  - Scanner after a save (`lib/scanTransactions.ts:555`)
- **Row outcomes**:
  - synced (`:619`)
  - already on the server, the 23505 path (`:589`)
  - transient failure with backoff (`:497`)
  - parked, permanent or after the attempt cap (`:480,489`)
  - skipped: other user (`:511`), backoff (`:518`), no auth user (the whole flush, `:464-470`, because `getUser` is a network call)
- **Restore**: once per new build (`app/_layout.tsx:722`), or by the user (`needs-attention.tsx:90`). The user can also remove a parked row (`:102`).
- **Destroyed** by Profile sign-out and account deletion, both through `AsyncStorage.clear()` (`app/(tabs)/profile.tsx:423,512`). Nothing warns the user and nothing flushes first.

### 1.9 After the record exists: edit, delete, undo
- **Edit**: `editTransactionAmount` (`lib/transactionEdit.ts:203-344`). Callers: `components/EditTransactionSheet.tsx:91` and `components/chat/ActionProposalCard.tsx:460`.
- **Delete**: `deleteTransaction` (`:351-421`). Callers:
  - `EditTransactionSheet.tsx:123`
  - the toast Undo (`components/ExpenseLoggedToast.tsx:180`)
  - the voice Undo (`app/voice-expense.tsx:193`)
  - the Atlas card (`ActionProposalCard.tsx:445`)
- Both functions read the old row first: amount, type, source, created_at, merchant, category. That read is what makes field-change flags possible without sending contents.

### 1.10 Balance correction (a separate behaviour, not an expense journey)
- **Sheet**: `components/BalanceCheckInModal.tsx`, plus the scanner's "Match my bank" (`app/scan-expenses.tsx:417-432`).
- **Save**: `lib/balanceCheckInSave.ts:73-118`. It flushes the queue first and throws `PendingSpendsError` if rows are still pending. Then the RPC writes an `Adjustment` transfer row. Then `balance_checkin_saved`.
- **Label**: `labelCheckInSpend` turns the row into an expense and fires `balance_checkin_labelled` (`:125-146`).

---

## 2. Measurement model

### 2.1 Units and identifiers
None of these is a database id. All are random UUIDs minted by the analytics layer.

| unit | id | minted | lifetime |
|---|---|---|---|
| **Journey**: one user task, "record this spending", from the first visible entry to one terminal outcome | `journey_id` | When the surface first becomes visible to the user: the Quick Expense sheet `shown`; the Scanner mount; Voice when it first becomes `ready`; the Atlas / Siri-text / backfill tap or offer | It survives hand-offs Quick Expense ⇄ Scanner ⇄ Voice. It ends exactly once |
| **Attempt**: one genuine try with one input method inside a journey | `attempt_id`, plus `attempt_index` (1..n) | Each new method try: receipt method tap, scanner pick, voice recording, the typed form (attempt 1 when no other method was tried first). A typed save after a failed capture starts a new attempt with `is_fallback:true` | |
| **Save try**: one commit of an attempt's reviewed data | `save_try` (1..n) | Each Save tap that passes the single-flight claim. A retry after a failure on the same reviewed data increments it | |
| **Record**: one stored transaction row | Not sent. The legacy per-row event `transaction_logged` carries `journey_id` + `row_index` instead | | |
| **Queue item**: one row in the offline queue | `qk`, a random analytics key persisted on the item (`analytics.qk`) | At `enqueue` | Until synced, parked-and-removed, or discarded |

**Logical event key (`event_key`).** Every new event carries a deterministic string. Analysts dedupe with `argMin(timestamp)` per `event_key`.

| event | `event_key` |
|---|---|
| journey started | `${journey_id}:start` |
| capture result | `${journey_id}:cap:${attempt_index}` |
| save result | `${journey_id}:save:${attempt_index}:${save_try}` |
| journey ended | `${journey_id}:end` |
| `transaction_logged` | `${journey_id}:row:${row_index}` |
| offline row resolution | `${qk}:res` |
| edit / delete | `${op_id}:edit` / `${op_id}:del` (`op_id` random per call) |

Why the key is still needed even though the SDK already dedupes resends:
- The SDK stamps one `uuid` per captured event and keeps it across retries, so network retransmission is already deduped [V `@posthog/core` capture options].
- `event_key` covers **application-level** re-emission: a remount, a reconstruction at launch, a replay.
- The tracker also prevents re-emission: it keeps `ended` in memory and in the persisted store, so a second `end()` is a no-op.

**Never sent**: `external_id`, `localId`, voice `op.id` / Siri request id, transaction ids, account ids. Each of them joins PostHog to money rows.

### 2.2 Outcome taxonomy

**`expense_save_result.outcome`**: one per save try.

| value | condition (business rule) |
|---|---|
| `server_confirmed` | Every item the try sent is on the server with its balance effect applied: insert ok and the RPC ok (Quick Expense), or the scanner `inserted == requested` with no queued / rejected / failed rows, or the voice RPC returned an id |
| `local_queued` | Every item is durable in the local queue (Quick Expense offline or network fallback; scanner offline) |
| `mixed` | Every item is durable, some on the server and some queued (scanner) |
| `partial` | At least one item is durable and at least one is not (rejected-and-parked locally, failed, or thrown mid-batch) |
| `duplicates_only` | Nothing new was written because every item already existed. Atlas `inserted:false`; legacy planned-expense 23505; backfill `inserted 0, skipped > 0` |
| `failed` | Nothing durable. A server, RPC or local-storage failure. `error_code` is required |
| `blocked` | A validation or gate stopped the try before any write. `block_reason` is required |
| `cancelled` | The user backed out after Save, before any write (scanner reconcile Cancel) |
| `unconfirmed` | A write was sent and its result is unknowable: voice `SiriSaveUnconfirmedError`, the Siri timeout, or a Quick Expense tail that was still running when the process ended (reconstructed) |

**`expense_journey_ended.outcome`**: exactly one per journey. Derived from the save tries.

| value | rule |
|---|---|
| `saved` | Every intended item is durable (`server_confirmed`, `local_queued` or `mixed`) |
| `partially_saved` | The final state has some items durable and some not |
| `duplicates_only` | The last save try was `duplicates_only` and nothing was written |
| `unconfirmed` | The last save try was `unconfirmed` |
| `failed` | At least one save try happened, nothing is durable, and the journey ended |
| `blocked` | No durable item, and `last_stage` is a gate: `gate_pro`, `gate_offline`, `gate_permission` or `unavailable` |
| `abandoned` | No save reached a write, and the user left. See `exit_via` |

**`persistence`** on the journey end: `server_confirmed | local_queued | mixed | none | unknown`. Later sync is reported separately by `offline_record_resolved`, joined on `journey_id`.

**`exit_via`** is required when the outcome is not `saved` / `partially_saved` / `duplicates_only`:

| class (dashboard) | values |
|---|---|
| explicit cancel | `close_button`, `backdrop`, `system_back`, `header_back`, `cancel_recording`, `not_now` |
| navigated away | `switched_task` (plus `switched_to: add_money \| statement_import \| other`), `unmount` |
| backgrounded | `process_ended_background`: reconstructed at the next launch, and the last known AppState was background |
| unknown | `process_ended_foreground` (crash / reload / OTA reload), `sign_out`, `unknown` |

A hand-off (Quick Expense → Scanner or Voice, Voice → Quick Expense) is **not** an exit. The journey continues and `surfaces_path` records it.

### 2.3 Logging delay and logging mode (derived, day-level, computed on the device)
- `logging_delay_bucket` = `calendarDaysBetweenKeys(expenseDayKey, localDayKey(now))` (`utils/calendarDays.ts:60`), so it is safe across daylight-saving changes. The values are `d0 | d1 | d2_7 | d8_30 | d31_plus | unknown`.
  - The expense date never leaves the device. Only the bucket does.
  - Quick Expense uses the day toggle directly: `today`→`d0`, `yesterday`→`d1`. It does not recompute from the synthetic `now−24h`.
- Batches send `oldest_delay_bucket` and `newest_delay_bucket` in place of a single bucket.
- `logging_mode` is a rule. The rule is versioned with `ev_v`, and the first match wins:
  1. `bulk_import`: the statement backfill surface.
  2. `backfill`: any saved item has a delay ≥ `d1`.
  3. `same_day_catch_up`: every item is `d0` AND (more than one item, OR `input_method = screenshot_scan`, because a bank-app list is by nature after the fact).
  4. `immediate`: a single `d0` item through typed, receipt, voice, Siri text or Atlas.
- This is a **derived** class. Dashboards must label `immediate` as "same day, single item, direct entry". Purchase time is not observable.
- The receipt's own printed date gives the optional `source_date_delay_bucket` on the receipt capture result. It is the only real signal of the gap between purchase and logging. Quick Expense currently ignores that date (backlog B4).

### 2.4 Time, duration, network, version
- **Local time**:
  - `local_hour` 0–23
  - `local_dow` 1–7, ISO, Monday = 1
  - `utc_offset_min`, `-new Date().getTimezoneOffset()`
  - These are computed **at capture** on every event in this contract. If the core contract adds them globally inside `track()`, the expense builders must not add them twice.
  - A reconstructed event (§5.1) uses the stored last-activity context, and passes `timestamp: new Date(last_activity_at)` through the SDK capture options (`PostHogCaptureOptions.timestamp`, `node_modules/@posthog/core/dist/types.d.ts:233-238` [V]). That keeps the occurrence time right.
- **Durations** are integer ms, capped at 1 800 000 (the same cap as `screen_time`).
  - `pick_ms`: method tap → images ready
  - `extract_ms`: request → response
  - `review_ms`: review shown → Save
  - `form_ms`: journey start → Save (typed)
  - `save_ms`: Save → outcome
  - `duration_ms`: journey wall time
  - `active_ms`: journey time in the foreground, from AppState
  - `background_count`; `suspended_count` (Quick Expense hidden behind the vault)
- **`net`**: `online | offline`, as the app believed it when it acted (`useNetwork().isOnline`, debounced 3.5 s, `context/NetworkContext.tsx:32`). `net_fallback:true` marks a save that took the online path, failed on network, and fell back to the queue.
- **`flow_version`**, per surface: `qe.v1`, `scan.v1`, `voice.v1`, `siri_text.v1`, `atlas_log.v1`, `atlas_planned.v1`, `backfill.v1`.
  - Constants live in `lib/expenseJourney.ts`.
  - Bump one whenever that surface's UX changes. Record each bump in the catalogue (§4.3).
  - This is how "did the improvement help" is read.
- **`ev_v: 1`**: the contract schema version. It is present on every new event and on every additive legacy property set. When present, it marks new JS.

### 2.5 Batch semantics
- One scanner save of N rows produces:
  - 1 `expense_save_result` (count bands);
  - 1 `expense_journey_ended` (one task outcome);
  - the legacy N × `transaction_logged`, one per inserted row, each carrying `is_batch_item:true`, `batch_size_band` and the same `journey_id`.
- An Atlas multi-item log produces the same shape.
- The statement backfill produces 1 save result and 1 end, and **no** `transaction_logged`. This keeps the historical meaning: backfill never fired it.
- Rows are counted once across save tries. The tracker keeps a per-attempt `Set` of row keys already counted, mirroring `handledIds` (`lib/scanTransactions.ts:404-405`).

---

## 3. Event contract (catalogue v1)

### 3.1 Catalogue

| event | status | class | fires (business condition) | supersedes / complements |
|---|---|---|---|---|
| `expense_journey_started` | canonical | observed | The user can see an expense-logging surface for a new task (§2.1). It does not fire again on hand-off | Supersedes `log_sheet_opened` for "opened" counts. That event counts vault-hidden opens (EXP-06) |
| `expense_capture_result` | canonical | observed | An assisted input method finished one attempt: rows, empty, unparseable, cancelled, blocked or error. Methods: receipt, screenshot, voice | Supersedes `expense_receipt_scanned` (success only, EC-08) for funnels. Complements `scan_upsell_tapped`, `pro_gate_viewed`, `paywall_viewed` |
| `expense_save_result` | canonical | observed | One save try resolved: durable, failed, blocked, cancelled, duplicate or unconfirmed | New (EC-01, EXP-08) |
| `expense_journey_ended` | canonical | derived from observed | Exactly once per journey, at its terminal point. Or reconstructed at the next launch for journeys left open | **The task-level event.** Supersedes `transaction_logged` for "tasks completed" |
| `expense_record_edited` | canonical | observed | `editTransactionAmount` returned, on success or failure | New (EXP-01) |
| `expense_record_deleted` | canonical | observed | `deleteTransaction` returned, on success or failure | Supersedes `transaction_log_undone` (toast only) for delete counts |
| `offline_record_resolved` | canonical | observed | A queued row left the active queue: synced, already on the server, parked, or removed by the user | New (EXP-02) |
| `offline_queue_flushed` | canonical | observed | A flush ran with ≥1 row queued, or was skipped for lack of an auth user | New |
| `offline_queue_discarded` | canonical | observed | Queue or dead-letter rows destroyed: Profile sign-out, account deletion, or the user cleared the dead letter. Fires even at 0 for the two `AsyncStorage.clear()` paths, so a rate can be computed | New (critic §3.2) |
| `offline_dead_letter_restored` | canonical | observed | Parked rows put back on the queue: new build or user | New |
| `balance_checkin_failed` | canonical | observed | A balance check-in save threw | Complements `balance_checkin_saved` |
| `expense_feedback_shown` / `expense_feedback_given` | canonical, **flag off** | self_reported | §5.11 | New |
| `transaction_logged` | **legacy** (per row) | observed | Unchanged call sites and timing. Additive properties are listed in §4 | — |
| `log_sheet_opened` | legacy | observed | Unchanged. Additive `journey_id`, `ev_v` | → `expense_journey_started` |
| `expense_receipt_scanned` | legacy | observed | Unchanged. Additive `journey_id`, `attempt_id`, `ev_v` | → `expense_capture_result` |
| `transaction_log_undone` | legacy | observed | Unchanged. Additive `journey_id`, `ev_v` | → `expense_record_deleted` |
| `voice_expense_logged` | legacy companion | observed | Unchanged. Additive `journey_id`, `ev_v`. **Never sum it with `transaction_logged`** | — |
| `statement_backfill_accepted` | complementary | observed | Unchanged. Additive `journey_id`, `ev_v` | Task metric → `expense_journey_ended` (surface `statement_backfill`) |
| `balance_checkin_saved` | complementary | observed | Unchanged. Additive `difference_band`, `queue_flushed_first`, `ev_v` | — |
| `onboarding_spends_saved` | complementary | observed | Unchanged | Onboarding stays outside canonical journeys in v1 |

Every new event is registered under feature `transactions` in `lib/analyticsFeatures.json`. Without that, `__tests__/analyticsFeatures.test.ts:109-111` fails.

### 3.2 Shared value domains
- **`surface`**: `quick_expense | scanner | voice | siri_text | atlas_proposal | atlas_affordability | atlas_planned | statement_backfill`.
- **`entry_point`**: new. It does not replace the legacy `entry`. Values by surface:
  - Quick Expense: `home_fab | feature_tour | whats_new | offline_fab | weekly_recap | first_wins | plan_checkin | audit | whisper | check_in_link | check_in_redirect | shake | push_quick_add | siri_or_widget | voice_fallback`.
    - `voice_fallback` applies only when no hand-off state survived.
    - The Siri Shortcut and the widget share one native URL (`targets/widget/index.swift:541`), so they cannot be split without a native change. They stay as one value.
  - Scanner: `home_daily_scan | scan_gift | atlas_roast_cta | feature_tour_scan | scan_again`.
  - Voice: `siri_dictation | voice_direct`.
  - `shortcuts_automation`.
  - Atlas: `atlas_proposal_card | atlas_affordability_card | atlas_planned_card`.
  - Backfill: `statement_import_offer`.
  - `unknown`.
  - The rule: `entry_point` is the journey's FIRST entry. A hand-off does not change it.
- **`surfaces_path`**: an ordered `>`-joined list of surfaces visited, at most 4. Example: `quick_expense>scanner`.
- **`input_method`**: `typed | receipt_scan | screenshot_scan | voice_dictation | siri_text | atlas_proposal | atlas_affordability | atlas_planned | statement_import`.
- **`image_source`**: `library | camera | mixed | file | none | unknown`. `camera` can include StashCamera's library escape hatch, unless the optional `CapturedShot.origin` addition in §5.3 is made.
- **`stage` / `last_stage`**: `entry | form | method_choice | picking | extracting | review | reconcile | saving_local | saving_server | done | gate_pro | gate_offline | gate_permission | unavailable`.
- **`error_code`**: a fixed enum from `classifyExpenseError()`. It never carries the message.

  | `error_code` | when |
  |---|---|
  | `network` | the message matches `network` or `failed to fetch` |
  | `timeout` | `GEMINI_TIMEOUT`, 504, or a client deadline |
  | `rate_limited` | `RATE_LIMIT`, 429 |
  | `pro_required` | |
  | `auth` | `AUTH_ERROR`, `PGRST301`, 42501 |
  | `server_config` | |
  | `image_too_large` | |
  | `too_many_pages` | |
  | `image_unreadable` | |
  | `receipt_unreadable` | |
  | `empty` | |
  | `unparseable` | |
  | `permission_denied` | |
  | `mic_permission` | |
  | `dictation_unavailable` | |
  | `parse_rejected` | voice parser `SiriInputError` |
  | `db_duplicate` | 23505 |
  | `db_constraint` | 23xxx |
  | `db_data` | 22xxx |
  | `db_undefined` | 42703, 42P01, 42883 |
  | `rpc_account_failed` | |
  | `rpc_wallet_failed` | |
  | `server_rejected` | |
  | `local_storage` | |
  | `save_threw` | |
  | `unknown` | anything else |

  Optional: `sqlstate_class` (two characters, for example `23`).
- **`recovery_path`**: `retry | fix_input | upgrade | open_settings | wait_for_network | none | unknown`. A static map from `error_code`, for example `network`→`wait_for_network` and `pro_required`→`upgrade`.
- **`block_reason`**: `invalid_amount | missing_name | nothing_included | offline_card_unavailable | no_session | concurrent_save`.
- **Count bands** (`*_band`): `0 | 1 | 2-5 | 6-10 | 11-25 | 26+`. `image_count` is an exact integer from 0 to 6.
- **`queue_age_bucket`** (queued_at → now): `lt_1m | 1_10m | 10_60m | 1_6h | 6_24h | 1_7d | 7d_plus`.

### 3.3 Event specifications

Every event below also carries the common block:
- `ev_v`
- `event_key`
- `local_hour`, `local_dow`, `utc_offset_min`
- the `feature` / `feature_area` that `track()` adds

#### `expense_journey_started`
- **Required**: `journey_id`, `surface`, `entry_point`, `flow_version`, `net`.
- **Optional**:
  - `legacy_entry`: the `LogSheetEntry`, Quick Expense only.
  - `prefill_kind`: `none | whisper | plan_checkin | other`, Quick Expense only.
  - `host`: `route | dashboard_modal`, backfill only.
  - `prev_journey_id` and `follows_failed_journey` (boolean): set when this journey starts within 10 minutes of a journey on the same surface family that ended `failed`, `blocked` or `unconfirmed`. This is in-memory linkage.
  - `scan_access`: `pro | free_left | locked | unknown`, scanner only.
- **Questions**:
  - Q1 (what they try);
  - Q2 (entry points, order);
  - Q3 (when).
- **Decision**: which entry points deserve prominence. Which "tried again after failure" journeys to target.

#### `expense_capture_result`
- **Required**: `journey_id`, `attempt_id`, `attempt_index`, `surface`, `input_method`, `outcome` (`rows | empty | unparseable | cancelled | blocked | error`).
- **Conditional**:
  - `error_code` and `recovery_path`, if the outcome is `error` or `blocked`;
  - `cancel_point` (`method_choice | permission | picker | camera | recording | background`), if `cancelled`.
- **Optional**:
  - `image_source`, `image_count`
  - `result_count_band`: rows extracted
  - `rows_dropped_invalid_band`: rows the model returned that failed validation, from the §5.3 addition
  - `duplicate_count_band`, `low_conf_count_band` (confidence below 0.6)
  - `balance_detected` (boolean), scanner
  - `foreign_currency` (boolean), receipt
  - `source_date_delay_bucket`, receipt
  - `pick_ms`, `extract_ms`, `net`
  - `is_fallback` / `fallback_from`
  - `after_journey_end` (boolean): the read finished after the sheet had closed
- **Questions**:
  - Q4: where they struggle, extraction quality;
  - Q6: fix next.
- **Decisions**:
  - client timeout;
  - "empty vs unparseable" prompt work;
  - permission copy;
  - receipt-date support.

#### `expense_save_result`
- **Required**: `journey_id`, `attempt_id`, `attempt_index`, `save_try`, `surface`, `input_method`, `outcome` (§2.2), `net`.
- **Conditional**:
  - `block_reason`, if `blocked`;
  - `error_code`, `recovery_path`, optional `sqlstate_class`, if `failed`, `partial` or `unconfirmed`;
  - `cancel_point:'reconcile'`, if `cancelled`.
- **Counts**:
  - `items_requested_band`
  - `items_server_band`, `items_queued_band`, `items_rejected_band`, `items_failed_band`
  - `items_duplicate_band`, `items_dedupe_skipped_band` (backfill)
- **Shape**:
  - `direction_mix`: `expense | income | mixed`
  - `account_kind`: `wallet | manual_account | mixed`
  - `category_choice`: `user | auto | prefill`, Quick Expense
  - `named` (boolean), Quick Expense
  - `split_after_save` (boolean), Quick Expense
- **Corrections** (field flags only, never contents):
  - `corr_amount`, `corr_name`, `corr_category`, `corr_date`, `corr_direction` (booleans; any reviewed item changed against the extracted or prefilled value)
  - `rows_corrected_band`, `rows_excluded_band` (user excluded non-duplicates), `duplicates_included_band` (user overrode a duplicate flag)
  - `prefill_kind`: `none | receipt | recent_chip | whisper | plan_checkin`
- **Time**:
  - `logging_delay_bucket`, or `oldest_delay_bucket` + `newest_delay_bucket` for batches
  - `logging_mode`
  - `form_ms` | `review_ms`, `save_ms`
- **Flags**:
  - `net_fallback`;
  - `balance_update_failed` (scanner `walletUpdateFailed`; Quick Expense balance-RPC rollback);
  - `concurrent` (a second save began while one was in flight; measures backlog B3).
- **Questions**:
  - Q4: struggle / recover;
  - Q6: what to fix;
  - Q7: did it help.
- **Decisions**:
  - validation UX;
  - extraction accuracy work by field;
  - durability fixes.

#### `expense_journey_ended`
- **Required**:
  - `journey_id`, `surface` (final), `surfaces_path`, `entry_point`, `flow_version`
  - `outcome` (§2.2), `persistence`, `last_stage`
  - `attempt_count`, `save_try_count`, `duration_ms`, `active_ms`, `background_count`
- **Conditional**:
  - `exit_via` (+ `switched_to`) when not saved;
  - `error_code_last` when failed, partial or unconfirmed.
- **Optional**:
  - `methods_path`: the ordered `>`-joined input methods, at most 4. Example: `receipt_scan>typed`.
  - `final_input_method`
  - `recovered` (boolean, derived): an earlier capture or save in this journey failed, and the journey ended `saved` or `partially_saved`.
  - `blocked_count`
  - the item count bands, as on the save result
  - `logging_mode`, the delay bucket(s)
  - `suspended_count`
  - `had_amount`, `had_name`: Quick Expense abandoned only. Booleans saying whether the form held input.
  - `reconstructed` (boolean)
  - `prev_journey_id`
- **Questions**: all of Q1 to Q7. This is the row that dashboards count.
- **Decision**: prioritisation across surfaces.

#### `expense_record_edited`
- **Required**:
  - `op_id`, `surface` (`activity_sheet | atlas_card | unknown`), `outcome` (`saved | failed`)
  - `record_source` (`manual | statement_scan | statement_import | unknown`, from the row read at `lib/transactionEdit.ts:215-240`)
  - `direction` (`expense | income | transfer`)
- **Field flags**: `f_amount`, `f_name`, `f_category`, `f_date`, `f_budget_exclusion`, `f_direction_flip`.
- **Optional**:
  - `amount_change`: `same | down_small` (0.5 to under 1×) `| down_large` (under 0.5×) `| up_small` (over 1 to 2×) `| up_large` (over 2×) `| decimal_slip` (ratio within ±5% of 10, 100, 0.1 or 0.01).
  - `record_age_bucket`: the delay bucket of the row's event date against today.
  - `error_code`.
- **Questions**: Q4 (corrections after the fact) and Q6.
- **Decision**: amount-entry UX (decimal slips); the accuracy of auto-categorisation.

#### `expense_record_deleted`
- **Required**: `op_id`, `surface` (`activity_sheet | toast_undo | voice_undo | atlas_card | unknown`), `outcome`, `record_source`, `direction`.
- **Optional**: `record_age_bucket`, `journey_id` (toast and voice Undo know it), `error_code`.
- **Questions**: Q4 (regret / undo) and Q5 (net value).
- **Decision**: net logging versus gross logging. Which surfaces produce mistakes.

#### `offline_record_resolved`
- **Required**:
  - `qk`
  - `origin`: `qe_offline | qe_net_fallback | scanner_offline | scanner_retry | scanner_rejected | pot_transfer_audit | legacy_unknown`
  - `record_kind`: `expense | income | transfer`
  - `resolution`: `synced | already_on_server | parked | removed_by_user`
  - `attempts` (integer)
  - `queue_age_bucket`
  - `trigger`: `netinfo | banner_retry | needs_attention_retry | bank_account_screen | balance_checkin | scanner_post_save | user | unknown`
- **Conditional**: `park_reason` (`rejected_permanent | max_attempts`) and `error_code` / `sqlstate_class`, if `parked`.
- **Optional**: `journey_id`, `input_method`.
- **Questions**: Q4 and Q6. Did offline saves reach the server, and how fast?
- **Decision**: flush-on-foreground; the `getSession` fix (backlog B7); the queue lock (B5).

#### `offline_queue_flushed`
- **Required**:
  - `trigger`
  - `result`: `ran | no_auth_user`
  - `pending_before`: an integer capped at 100
  - `synced`, `failed`, `parked`, `skipped_backoff`, `skipped_other_user` (integers)
  - `duration_ms`
- **Rule**: only when the queue was non-empty.
- **Question**: Q6. **Decision**: whether the sync engine is stuck.

#### `offline_queue_discarded`
- **Required**:
  - `reason`: `sign_out | account_delete | user_cleared_dead_letter`
  - `pending_band`, `parked_band`
  - `oldest_pending_age_bucket` (nullable)
  - `read_ok` (boolean)
- **Question**: Q6. **Decision**: prioritise backlog B1 (sign-out data loss).

#### `offline_dead_letter_restored`
- **Required**: `trigger` (`new_build | user`) and `count_band`.

#### `balance_checkin_failed`
- **Required**:
  - `source`: the `CheckInSource`
  - `error_code`: `pending_spends | network | rpc | validation | unknown`
- **Decision**: whether the pending-queue gate blocks the habit.

#### `expense_feedback_shown` / `expense_feedback_given`
- **Required**: `journey_id`, `prompt_id` (`scan_done_purpose.v1`), `journey_outcome`. The `given` event adds `reason_code` (§5.11).
- **Class**: self_reported. It is never merged into observed metrics.

### 3.4 Property-to-question map (justification that each property supports a named question and a decision)

| founder question | properties that answer it | decision it supports |
|---|---|---|
| Q1 What are users trying to accomplish? | `entry_point`, `surface`, `input_method`, `logging_mode`, `items_requested_band`, feedback `reason_code` (self-reported) | Which jobs (log one, catch up, import history) to optimise first |
| Q2 What do they do, in what order, via which entry points? | `entry_point`, `surfaces_path`, `methods_path`, `attempt_index`, `is_fallback`, event order per `journey_id` | Where entry points and hand-offs lead; which tiles to keep |
| Q3 When (local) and how often? | `local_hour`, `local_dow`, `utc_offset_min`, `logging_delay_bucket`, `source_date_delay_bucket`, journeys per person per local day | Reminder timing; catch-up features |
| Q4 Where do they succeed, struggle, recover or leave? | `outcome`s, `error_code`, `block_reason`, `cancel_point`, `exit_via`, `last_stage`, `recovered`, `corr_*`, durations, `active_ms`, `background_count`, `concurrent`, the `f_*` edit flags | What to fix in each stage |
| Q5 Which features give repeat value for whom? | Saved `expense_journey_ended` by person over local days × `final_input_method` × `entry_point`; deletes (net) | Invest in or cut methods |
| Q6 What to fix next? | `error_code` × journeys affected; `offline_*`; `balance_update_failed`; `unconfirmed` / reconstructed counts | Ranked defect list |
| Q7 Did an improvement help? | `flow_version`, `ev_v`, completion rate, `active_ms`, recovery rate, before and after | Keep or roll back |

---

## 4. Migrating `transaction_logged`

### 4.1 Additive properties (the historical properties and the call sites stay unchanged)
Current properties: `category`, `amount_band`, `currency` (a symbol OR an ISO code), `surface?`, `entry?`, `named?`, `backdated?` (`lib/analytics.ts:294-316`; `lib/afterExpenseLogged.ts:32-39`) [V].

| new property | domain | set where | why |
|---|---|---|---|
| `ev_v` | 1 | all new call sites | Marks new JS (cutover filter) |
| `direction` | `expense \| income` | all | Fixes EXP-03 / EC-02: scanner and Atlas income rows are counted as logs |
| `currency_code` | ISO 4217, uppercase | all. Quick Expense: `useCurrency().currencyCode`. Scanner: `currencyCode` (already a parameter, `lib/scanTransactions.ts:342`). Atlas legacy: `useCurrency()`. Voice / Atlas: they already pass ISO | Fixes EXP-12 / EC-18 cheaply. `currency` stays as it is (legacy, mixed) |
| `journey_id`, `attempt_id`, `event_key` | §2.1 | all | Joins the row to its task |
| `input_method` | §3.2 | all | Method; replaces nothing |
| `entry_point` | §3.2 | all | Fixes mislabelled `entry`, which stays unchanged |
| `is_batch_item`, `batch_size_band`, `row_index` | bool / band / int | scanner, Atlas multi-item | Batch semantics |
| `persistence` | `server_confirmed \| local_queued` | all. Quick Expense offline and fallback → `local_queued` | Fixes EXP-02 "queued counted as logged" with no property |
| `record_source` | `manual \| statement_scan` | all | Reconciles with DB `transactions.source` |
| `logging_delay_bucket` | §2.3 | all | Q3 |
| `prefill_kind` | §3.3 | Quick Expense | Attributes a receipt → save conversion (EC-08) |

**`surface` is not changed.** The scanner and Atlas-legacy rows keep sending no `surface`. Adding `surface:'scanner'` would silently redefine "no surface". `input_method` is the new canonical method property.

### 4.2 How dashboards treat it
- **`transaction_logged` = legacy per-row "record created through a logging surface"**:
  - It includes income rows from the scanner and Atlas.
  - It includes Quick Expense rows that were only queued.
  - It excludes queued scanner rows.
  - It excludes backfill, onboarding, payday and check-in rows.
  - Use it only for record volume, and after cutover filter it on `direction='expense'`.
- **Task metrics come from `expense_journey_ended`. Never from `transaction_logged`.**
  - Completion rate = ended `outcome IN (saved, partially_saved)` / started.
  - `duplicates_only` is reported separately.
  - Logged days per person = distinct local days with a saved journey end.
- Do not sum `transaction_logged` + `voice_expense_logged`. Do not sum `transaction_log_undone` + `expense_record_deleted`.
- Durable truth for a queued journey = `persistence='local_queued'` AND every `offline_record_resolved` row for that `journey_id` has `resolution IN (synced, already_on_server)`.

### 4.3 Versioned catalogue and cutover
- **Where it lives**: as entries in the shared catalogue (the core contract decides the file). Each entry has `name`, `status`, `class`, `since_ev_v`, `superseded_by`, `semantics`, `flow_versions`.
- **Cutover date D** = the day the OTA carrying contract v1 is published to production. The founder publishes it; this design does not.
- **From D**:
  - Canonical metrics are computed **only over persons who sent ≥1 event with `ev_v` in the window**. This is the coverage filter: old binaries (below 2.2.4, which cannot take an OTA) and old JS never send these events (LIVE-04).
  - Legacy charts keep their old definitions and get an annotation at D.
  - The two series are never spliced into one line.
- **Retiring legacy events**: only through a catalogue v2, and not earlier than D + 90 days.
- **Every `flow_version` bump** is a catalogue line: date, surface, what changed.

---

## 5. Insertion plan

### 5.1 Shared modules (new, JS-only)

**`lib/expenseJourney.ts`** contains the tracker, the hand-off, the classifiers and the recovery. Rules for every exported function:
- It is synchronous for the caller and never throws (`try/catch` inside).
- Its persistence is fire-and-forget.
- It never awaits on the UI path.

```ts
beginExpenseJourney(o: { surface; entryPoint; legacyEntry?; host?; prefillKind?; net }): JourneyHandle
//   consumes a fresh hand-off first (TTL 15 s): when present, CONTINUES that journey
//   (same journey_id; appends to surfaces_path; does not emit started)
noteExpenseEntryPoint(ep)            // call right before router.push from scanner entry sites (TTL 15 s)
handoffExpenseJourney(h, toSurface)  // marks state 'handoff' so the closing surface does not end it
JourneyHandle: {
  id, ctx(): ExpenseEventContext,    // { journey_id, attempt_id?, input_method?, entry_point, surface, flow_version }
  beginAttempt(inputMethod, { isFallback? }): AttemptHandle,
  stage(s: Stage), suspended(), dirty(hadAmount, hadName),
  end(o: { outcome?; exitVia?; switchedTo? })   // idempotent; outcome derived when omitted
}
AttemptHandle: { id, index, captureResult(p), beginSave(): SaveTry | null /* null = concurrent */, }
SaveTry: { n, result(p) }            // emits expense_save_result, folds counts into the journey
classifyExpenseError(err) -> { error_code, sqlstate_class?, recovery_path }   // pure
loggingDelayBucket(dayKey, now?), countBand(n), queueAgeBucket(ms), localTimeContext(d?)  // pure
recoverInterruptedExpenseJourneys(): Promise<void>   // call once at startup
```

**State and storage:**
- An in-memory `Map<journey_id, JourneyState>`.
- Mirrored, debounced at 500 ms, to AsyncStorage `analytics:expense_journeys_v1`.
- At most 10 open journeys; the oldest are evicted as reconstructed `unknown`.
- State fields:
  - ids, surface, path, entry, `flow_version`
  - stage, attempt and save counters, counted row keys
  - item counts, last error code
  - timestamps (`started_at`, `last_activity_at`, `last_utc_offset_min`)
  - `active_ms`, `last_fg_at`, `in_background`
  - `runtime_id` (a random id per JS runtime)
  - `uid`: the local user id, never sent; used to drop journeys that belong to another account
- **No amounts, names or dates are stored.**

**AppState:** one module-level `AppState.addEventListener`, added lazily when the first journey opens. It accumulates `active_ms`, counts `background`, and sets `in_background`.

**Recovery at launch:** for every stored journey whose `runtime_id` differs from the current runtime and whose `uid` matches the current session user, emit `expense_journey_ended` with:
- `reconstructed: true`;
- `timestamp = last_activity_at` (capture options) and local context from storage;
- the outcome: `unconfirmed` if `stage = saving_server`, else a derived outcome;
- `exit_via`: `process_ended_background` if `in_background`, else `process_ended_foreground`.

Then delete the stored journeys. Journeys stored under a different user are dropped silently.

**`lib/expenseEvents.ts`** holds the typed builders for §3.3 and a **fail-closed sanitizer**:
- It keeps only allowlisted keys.
- It keeps enum values only if they are in their domain, numbers only if finite and capped, booleans as booleans, and strings only if they are UUIDs, enum values or `event_key` patterns.
- It drops anything else.

This addresses CORE-19 for this contract.

There is also `trackAt(event, props, occurredAt)` in `lib/analytics.ts`. It is `posthog.capture(event, {...props, ...featureProps(event)}, { timestamp })` inside a try/catch, used for reconstructed events. The no-op client accepts and ignores the third argument (`lib/posthog.ts:43-64`) [V].

**Never emit inside a React state updater.** That is the existing `quick_expense_category_suggested` pitfall (EXP-18).

### 5.2 Quick Expense: `components/QuickExpenseModal.tsx`

| stage → event | where | data available there | pitfalls |
|---|---|---|---|
| Prepare the journey; add `journey_id` to the legacy `log_sheet_opened` | The `visible` effect `:225-263`, right after `takeQuickExpenseOpenOptions()` (`:242`). Store `journeyRef.current = prepare(...)` (no started event yet). Pass `journey_id` into `Analytics.logSheetOpened` at `:245` | `entryRef.current`. Additive `QuickExpenseOpenOptions.entryPoint`. The prefill from `takeQuickExpensePrefill()` (`:247`) gives `prefill_kind` | `visible` can be true while vault-suspended (`:147`), so do NOT emit started here. The modal stays mounted all session, so reset the refs per open |
| `expense_journey_started` | The `shown` effect `:265-271`: the first `shown===true` for this open → `begin…()`. Later `shown` toggles call `suspended()` | `isOnline` | Fires once per open. Re-shows after a vault unlock must not re-emit (guard on a ref) |
| Prefill snapshot (local only) | `onResult` `:203-207` → `prefillRef={kind:'receipt', name, amountText}`; `pickRecentMerchant` `:348` → `recent_chip`; prefill at `:247-261` → `whisper` / `plan_checkin` | values held in memory only, compared at save, **never sent** | |
| Receipt capture → `expense_capture_result` | `hooks/useReceiptExpense.ts`: add optional `journey?: () => JourneyHandle \| null` to the hook options (`:63-67`). Hook points: `run` non-Pro `:141-145` (blocked `pro_required`); `capture` start `:80` → `beginAttempt('receipt_scan')`; permission denied `:84-93` (blocked `permission_denied`); `images.length===0` `:96` (cancelled `picker`); success `:103` (rows, `foreign_currency`, `source_date_delay_bucket` from `receipt.date`, `extract_ms`); catch `:122-133` (`classifyExpenseError`); add `onPress` to the Cancel button `:148` (cancelled `method_choice`) | `mode` → `image_source` camera / library; `images.length`; `started` (`:98`) | `busy.current` (`:82`) already stops double capture. Mark `after_journey_end` if the sheet closed mid-read. Legacy `expense_receipt_scanned` `:103` gets `journey_id` / `attempt_id` |
| Typed attempt | In `saveExpense` `:376`: if the journey has no current attempt, or the last capture did not produce a prefill that is now being saved, call `beginAttempt('typed', {isFallback: lastCaptureFailed})`. A receipt-prefilled save keeps the receipt attempt | | Runs inside the `guardSave` single-flight (`:698-699`), so each event fires once per claim |
| Blocked → `expense_save_result{blocked}` | `:380-383` `invalid_amount`; `:384` `no_session`; `:410-416` `offline_card_unavailable` | | Alerts stay unchanged |
| Offline durable → save result `local_queued` + `transaction_logged` (+ additive) + end `saved` | After `await enqueue(...)` succeeds `:430`, at the existing event `:437`. `enqueue` receives `analytics:{qk, jid, origin:'qe_offline', input_method}` on the `OfflineTransaction` | `saveCategory`, `categoryTouched`, `named`, `backdated` (day), `selectedBankAccountId` | The catch at `:450-452` → save result `failed` (`local_storage`). The journey stays open |
| Online: mark saving | Before `await showSaved()` at `:481`: `journey.stage('saving_server')`, so `handleClose()` at `:482` is not read as abandonment. Put `journeyId` / `attemptId` / `saveTry` / `formMs` into `OnlineExpense` (`:117-133`, additive) | | The tail outlives the open. It must use the snapshot ctx, never `journeyRef` (the next open overwrites it) |
| Online success | `:629-645`: save result `server_confirmed` + `transaction_logged` (+ additive) + end `saved`. Add `journeyId` to `emitExpenseLogged` (`lib/expenseLoggedEvents.ts:13-21`, additive) so that Undo can carry it | `expenseSnapshot` | |
| Network fallback | `tryOfflineFallback` `:530-560`, after `enqueue`: save result `local_queued` with `net_fallback:true` + legacy event `:545` + end `saved`; origin `qe_net_fallback` | | |
| 23505 dedupe | `:581`, `:686`: save result `server_confirmed` (`dedupe_hit` folded into `items_duplicate_band '1'`) + end `saved`. No `transaction_logged` (unchanged) | | |
| Failures | `:583-586` (insert), `:599-603` (account RPC rollback → `rpc_account_failed`, `balance_update_failed`), `:616-620` (`rpc_wallet_failed`), `:688-691` (thrown): save result `failed` + end `failed` (the sheet is already closed) | `error` object → `classifyExpenseError` | The next open within 10 min gets `prev_journey_id` / `follows_failed_journey` |
| Exits | Change `handleClose` `:366` to `handleClose(exitVia?)`. Callers:<ul><li>X `:750` → `close_button`</li><li>backdrop `:709` → `backdrop`</li><li>`onRequestClose` `:706` → `system_back`</li><li>Add money `:736` → `switched_task` / `add_money`</li><li>after save → none</li></ul>Hand-offs:<ul><li>`onSpeakExpense` `:775` → `handoffExpenseJourney(h,'voice')` before the close</li><li>`onScanBankApp` `:793-794` → hand-off `'scanner'`</li></ul>`end()` ignores closes while the stage is `saving_*`, `handoff` or `ended` | `merchant`, `amount` → `had_name` / `had_amount` booleans | Locked scan card `:784-790` → `captureResult({input_method:'screenshot_scan', outcome:'blocked', error_code:'pro_required'})`. The journey continues |

Entry-point wiring (all additive `entryPoint` on the open options; the legacy `entry` is unchanged):

| site | `entryPoint` |
|---|---|
| `app/(tabs)/index.tsx:2150` | `home_fab` |
| `:4190` | `feature_tour` |
| `:4202` | `whats_new` (pass a different callback; today all three use `handleOpenBottomSheet`) |
| `:2743` | `offline_fab` |
| `components/BalanceCheckInModal.tsx:102` | `check_in_link` |
| `:149` | `check_in_redirect` |
| `app/_layout.tsx:862` | `shake` |
| `:904` | `push_quick_add` |
| `:972`, `:1309`, `app/quick-expense.tsx:12` | `siri_or_widget`, unless a voice hand-off is pending (then the journey simply continues) |
| others | mapped 1:1 from `entry` |

### 5.3 Scanner: `app/scan-expenses.tsx`, `lib/scanTransactions.ts`, `lib/scanParsing.ts`

| stage → event | where | data | pitfalls |
|---|---|---|---|
| Journey begin or continue | A mount effect: `begin({surface:'scanner', entryPoint: taken note ?? 'unknown'})`. A Quick Expense hand-off continues the journey | `access.isPro`, `freeLeft` → `scan_access` | **StrictMode / remount**: end in cleanup through `setTimeout(0)`, cancelled if the effect re-runs (the dev double-invoke). A real remount = a new journey (no hand-off). The scanner entry sites call `noteExpenseEntryPoint`: `app/(tabs)/index.tsx:3702` `home_daily_scan`, `:1637` `scan_gift`, `app/assistant/[id].tsx:4043` `atlas_roast_cta`, `:1296-1310` route `/scan-expenses` → `feature_tour_scan` |
| Gate stage | When `ProGate` renders the lock (`scanOpen` false after access resolves, `:460`): `stage('gate_pro')` | | `pro_gate_viewed` stays as it is |
| Attempt + capture result | `handlePickAndScan` `:179` → `beginAttempt('screenshot_scan')` (one per call). Outcomes:<ul><li>offline `:181-184` → blocked `offline`</li><li>camera cancel `:205` → cancelled `camera`</li><li>picker empty `:212` → cancelled `picker` (skip if `leavingRef`)</li><li>`:225` zero rows → `empty` / `unparseable` from the new `responseShape`</li><li>success `:234-242` → `rows` with bands</li><li>catch `:243-263` → `classifyExpenseError` (`pro_required` → blocked)</li></ul>`stage('picking')` before the picker; `stage('extracting')` at `:218`; `stage('review')` at `:241` | `source`, `picked.length`, `scanned[]` (duplicate, confidence), `balance` | Snapshot the originals at `:234` in a ref `Map<row.id,{merchant,amount,direction,category,dateISO}>`. In memory only |
| Review → save | `handleSave` `:331`:<ul><li>`beginSave()` (null → `concurrent:true` on that try's result; behaviour unchanged)</li><li>validation `:339`, `:343` → blocked `invalid_amount` / `missing_name`</li><li>compute the `corr_*` / `rows_*` flags against the snapshot</li><li>`stage('reconcile')` at `:388`</li><li>`cancelReconcile` `:434` → save result `cancelled`</li></ul> | `rows`, `includedRows`, `insertedIds` | Do not emit in `updateRow` (a state updater) |
| Durable result | `commitSave` `:288`: pass `analytics: ctx` in `ApplyOptions` (additive). Success `:308` → save result from `applied` (`inserted` / `queued` / `rejected` / `failed`, `walletUpdateFailed`, delay buckets computed from `prepared[].dateISO`) + end. Catch `:322-327` → save result `failed` (`save_threw`, with the items already counted in `progress`); the journey stays open | `ApplyResult` (`lib/scanTransactions.ts:225-256`) | Rows counted once by `row.id` across tries |
| Per-row legacy | `lib/scanTransactions.ts:500` adds the additive properties from `options.analytics`: `direction:row.direction`, `row_index`, `is_batch_item`, `batch_size_band(rows.length)`, `logging_delay_bucket(row.dateISO)`, `record_source:'statement_scan'`, `persistence:'server_confirmed'` | `row`, `currencyCode` | Still fires before the wallet aggregate (unchanged) |
| Queue meta | `queueRow` `:367-402`: add `analytics:{qk, jid, origin: offline ? 'scanner_offline' : permanent ? 'scanner_rejected' : 'scanner_retry'}` | | |
| Exits | Header back `:484` → `end({exitVia:'header_back'})`; cross-link `:552` → `switched_task` / `statement_import`; unmount → `unmount`; Close `:881` after done → no-op (already ended); `resetForAnotherScan` `:399` → new journey `scan_again` | | Done-step actions (Match bank → `balance_checkin_saved{source:'scan'}`; Split) are post-completion and stay unchanged |
| Extraction quality (analytics-only lib addition) | `lib/scanParsing.ts`: export a pure `scanResponseShape(raw)` → `empty_text \| unparseable \| no_list \| list` and the dropped-invalid count. `ScanOutcome` (`lib/scanTransactions.ts:156-160`) gains `responseShape`, `droppedInvalid` | | The product path is unchanged (rows still `[]`) |
| Optional | `components/StashCamera.tsx:154,264`: `CapturedShot.origin?: 'camera'\|'library'`, so that `image_source` can be `mixed` | | |

### 5.4 Voice: `app/voice-expense.tsx` (+ ctx plumbing)

| stage → event | where | pitfalls |
|---|---|---|
| Begin / continue | The first time `ready` is true: an effect keyed on `ready`. A Quick Expense hand-off continues the journey. `requestId` → `siri_dictation`, else `voice_direct`. `!ExpenseDictation` (`:231`) → `stage('unavailable')` | Never-ready mounts (vault never unlocked) are not journeys |
| Attempt | `start()` `:141` → `beginAttempt('voice_dictation')`, with its own `attempt_id`. Do **not** send `op.id` | One attempt per recording; guarded by `operation.current` (`:142`) |
| Capture + save | Success `:163-169` → `captureResult(rows, extract_ms)` + `save.result('server_confirmed')` + `end('saved')`. Catch `:170-181`: `SiriSaveUnconfirmedError` → save `unconfirmed`; `SiriInputError` → capture `error` `parse_rejected`, or `mic_permission` when the screen's own regex (`:213-214`) matches | `current(op)` gates UI only. Emit regardless of `current`, because the outcome is real even if the screen moved on |
| Legacy events | Thread an optional `ctx` through `performSiriAction(..., source, ctx?)` (`lib/siriActions.ts:82-87`) → `afterVoiceExpenseLogged(userId, saved, source, ctx?)` (`lib/voiceExpenseEffects.ts:16`) → `afterExpenseLogged(..., ctx?)` → `trackTransactionLogged({...props, ...ctx})` (`lib/afterExpenseLogged.ts:32,52`) | Additive optional parameters; the other callers are unaffected |
| Cancel | `cancel` `:82-94`: if not saving → capture `cancelled` (`cancel_point: recording`); if saving → save `unconfirmed`. Background `:116` → `cancel_point: background` | |
| Exits | Close / `goHome` `:220,224` → `end(close_button)`. "Type an expense instead" `:254` and "Type an expense" `:233` → `handoffExpenseJourney(h,'quick_expense')` before `router.replace` (Quick Expense then continues with `is_fallback`, `fallback_from:'voice_dictation'`). Unmount cleanup `:117-128` → `end(unmount)` | |
| Undo | `:193` → `deleteTransaction({..., analytics:{surface:'voice_undo', journeyId}})` | |

### 5.5 Siri text: `app/siri-action.tsx`
- At operation creation (`:137-145`), add a module-level `Map<requestId, journey_id>`. That map also joins remounts, so a new `performSiriAction` for the same id reuses the journey.
- Begin `{surface:'siri_text', entryPoint:'shortcuts_automation'}` there.
- Resolve the outcome in `.then` / `.catch` (`:147-149`):
  - `saved` → server_confirmed;
  - `SiriSaveUnconfirmedError` → unconfirmed;
  - `SiriInputError` → capture `parse_rejected`.
- The timeout fallback (`:153-159`) → `unconfirmed`.
- Only `request.action === 'expense'` is a journey.

### 5.6 Atlas
- **`logProposedItems`** (`components/chat/ActionProposalCard.tsx:150-196`):
  - Add optional `analytics?: ExpenseEventContext`.
  - Count `inserted:false` rows as `duplicates` in the returned object (additive).
  - Pass ctx into `afterExpenseLogged` / `trackTransactionLogged`, with `row_index`, `is_batch_item` and `direction`.
- **Callers**:
  - `runLog` `:353-371`: begin `{surface:'atlas_proposal', entryPoint:'atlas_proposal_card'}`. Use a per-card in-memory map keyed by `proposalRef`, so a retry tap = the same journey with `save_try+1`. Then emit the save result (server_confirmed / partial / duplicates_only / failed).
  - End the journey when the result is `done`. A `partial` or `failed` result keeps the journey open, because the card offers "Try again". The card's unmount cleanup then ends it as `partially_saved` / `failed` with `exit_via:'unmount'`.
  - `AffordabilityResultCard.handleLog` `:72-97`: the same, with surface `atlas_affordability`. `inFlightRef` already guards it.
- **Legacy `addPlannedExpense`** (`app/assistant/[id].tsx:1809-1858`): one journey per tap (`atlas_planned`). 23505 → `duplicates_only`. Line `:1841` gains the additive properties, including `currency_code`.

### 5.7 Statement backfill: `components/BankImportScreen.tsx`
- **Begin**: an effect on `backfillStatus` changing to `'offer'`, once per analysis result. `{surface:'statement_backfill', entryPoint:'statement_import_offer', host: acceptWebAudit?'route':'dashboard_modal'}`.
- **Save**: `handleBackfillActivity` `:1351` → `beginAttempt('statement_import')` + `beginSave()`.
  - Success `:1427-1429` → result `server_confirmed` (or `duplicates_only` when `inserted===0 && skipped>0`), with `items_server_band(inserted)`, `items_dedupe_skipped_band(skipped)`, oldest/newest delay buckets from `itemizedLines[].date`, `logging_mode:'bulk_import'` → end.
  - Catch `:1430-1433` → `failed`; the journey stays open.
- **Exits**: "Not now" `:2176` → `end(not_now)`; unmount, or `backfillStatus` reset to `'none'` (`:614`, `:1179`) → `end(unmount)`.
- The legacy `statement_backfill_accepted` at `:1429` gains `journey_id`.

### 5.8 Offline queue: `lib/offlineQueue.ts`
| point | change | event |
|---|---|---|
| `OfflineTransaction` (`:28-91`) | Additive `analytics?: { qk: string; jid?: string; origin: QueueOrigin; input_method?: InputMethod }`. The insert payload is built field by field (`:526-544`), so this is **never sent to the DB** [V]. `restoreDeadLetter` spreads the row (`:222-223`), so it survives a restore | — |
| `lib/wallet.ts:104` enqueue | `analytics:{qk, origin:'pot_transfer_audit'}` | — |
| `flushQueue` signature (`:445-449`) | Additive `opts.trigger`. `startAutoSync` passes `'netinfo'` (`:688`). `flushQueueSafe` passes it through. Callers pass their trigger (§1.8 list) | — |
| No auth user `:464-470` | Before returning | `offline_queue_flushed{result:'no_auth_user', pending_before}` |
| Synced `:619` / 23505 `:589` | **After** `dequeue` resolves | `offline_record_resolved{resolution: synced \| already_on_server, attempts, queue_age_bucket}` |
| Parked `handleFailure` `:480,489` | After `park` | `…resolved{parked, park_reason, error_code}` |
| End of flush `:638` | When `queue.length>0` | `offline_queue_flushed{result:'ran', counts, duration_ms}` (track `skipped_backoff` / `skipped_other_user` locally at `:511,518`) |
| `removeParked` `:272` | After removal | `…resolved{removed_by_user}` |
| `clearDeadLetter` `:262` | Read the count first | `offline_queue_discarded{user_cleared_dead_letter}` |
| `restoreDeadLetter` `:214` | Additive `trigger` parameter. `restoreDeadLetterOnNewBuild` passes `'new_build'`; needs-attention `'user'` | `offline_dead_letter_restored` |

Pitfalls:
- All emits are inside the existing try blocks, or wrapped. Never `await` the analytics.
- Rows queued before this release have no `analytics.qk`. They emit `origin:'legacy_unknown'` with no `qk` / `event_key`.
- Do not use `localId` as a key, because it equals the DB `external_id` suffix.

### 5.9 Sign-out discard measurement (measure only; behaviour unchanged)
- **Where**: `app/(tabs)/profile.tsx` `_doSignOut` `:418-433`, and `performAccountDeletion`'s `finalizeLocalCleanup` `:510-517`.
- **What**: on the line just before `await AsyncStorage.clear()`, call `void measureOfflineDiscard(reason)`. Do **not** await it.
  - `measureOfflineDiscard` starts `Promise.all([getQueue(), getDeadLetter()])` synchronously.
  - It emits `offline_queue_discarded` when that read resolves.
- **Why the read sees the rows before they are wiped**:
  - `getItem` calls the native `multiGet` synchronously inside its promise executor (`node_modules/@react-native-async-storage/async-storage/src/AsyncStorage.native.ts:59-75`) [V].
  - The native module runs requests in FIFO order: iOS uses a serial dispatch queue (`ios/RNCAsyncStorage.mm:210-218`), Android a `SerialExecutor` (`android/.../AsyncStorageModule.java:64`) [V].
  - So the two reads are dispatched before `clear()` and see the pre-clear rows [I: verify once on a device].
- **Use `getItem`, never `AsyncStorage.multiGet`.** `multiGet` is batched through `setImmediate` (`AsyncStorage.native.ts:255-262`) [V], so it would run after the clear.
- **If the ordering assumption fails**, the event reports `read_ok:false` / `0`. That is an undercount, and it never blocks sign-out.
- **The PostHog queue survives `AsyncStorage.clear()`.** The SDK persists through expo-file-system when that is installed: `buildOptimisticAsyncStorage` prefers `OptionalExpoFileSystem` (`node_modules/posthog-react-native/dist/native-deps.js`), and `expo-file-system ~19.0.21` is in `package.json:52` [V]. This corrects expense_manual §0, which assumed AsyncStorage.

### 5.10 Edit / delete: `lib/transactionEdit.ts`
- **API**: add an optional `analytics?: { surface; journeyId? }` to `editTransactionAmount` (`:203`) and `deleteTransaction` (`:351`).
- **Edit**: emit just before each `return` in `editTransactionAmount`. Compute from the row already read (`:215-240`) against `opts`:
  - `f_amount` = `newSignedAmount !== row.amount`
  - `f_name` = `opts.merchant !== undefined && opts.merchant !== row.merchant`
  - `f_category`, `f_date` (`opts.createdAt !== undefined`), `f_budget_exclusion`, `f_direction_flip` (`patch.type` set)
  - `amount_change` band from `|new| / |old|`
  - `record_source`, `direction`, `record_age_bucket(row.created_at)`
- **Delete**: emit just before each `return` in `deleteTransaction` (`:351-421`), with `record_source` and `direction` from the row read at `:355-361`.
- **Callers that pass a surface**:
  - `EditTransactionSheet.tsx:91,123` → `activity_sheet`
  - `ExpenseLoggedToast.tsx:180` → `toast_undo` + `logged.journeyId`
  - `voice-expense.tsx:193` → `voice_undo`
  - `ActionProposalCard.tsx:445,460` → `atlas_card`
- The legacy `transaction_log_undone` (`ExpenseLoggedToast.tsx:188`) gains `journey_id`.
- **Add cash (income)** can reuse the whole tracker later: surface `add_cash`, method `typed`, `direction:'income'`, at `components/AddCashModal.tsx:136-273`. That is not in v1.

### 5.11 Balance correction (separate behaviour)
- `lib/balanceCheckInSave.ts:117`: `balance_checkin_saved` gains:
  - `difference_band` = `amountBand(result.amount)`. The correction size is the signal of "how much went unlogged".
  - `queue_flushed_first` (boolean: the pending-queue branch at `:79-82` ran).
  - `ev_v`.
- `components/BalanceCheckInModal.tsx` catch (the `PendingSpendsError` / network branch around `:195-199`): `balance_checkin_failed`.
- The check-in → Quick Expense redirects are measured by the Quick Expense `entry_point` values `check_in_link` and `check_in_redirect`.
- **Exclude** check-in adjustments from every expense task metric.

### 5.12 Self-reported purpose (flag `EXPENSE_FEEDBACK_ENABLED = false`)
- **Placement, v1**: only the scanner done step, below the result, once per journey, and only when the outcome is `saved` or `partially_saved`.
  - Never on Quick Expense: it closes on Save, and the toast holds Undo.
  - Never on any error, permission, payment or typing state.
  - Never on a reconstructed journey.
- **The prompt**: one row of chips with a "Skip" link. Answering is optional, and nothing waits on it.
- **`reason_code`** (`scan_done_purpose.v1`): `log_today | catch_up_recent_days | import_older_history | match_my_balance | just_trying_it | skip`.
- **Events**: `expense_feedback_shown` when the chips render; `expense_feedback_given` on a tap.
- **No free text in v1.**

---

## 6. Synthetic fixture journeys (for `__tests__/expenseJourney.fixtures.test.ts`)

**Harness**:
- Mock `lib/posthog` capture.
- Fake timers, with `TZ=Europe/London` set inside the file.
- Feed the scripted calls into the tracker.
- Assert the exact event sequence.
- Assert the totals from a pure reducer in `__tests__/helpers/expenseMetrics.ts`:

  | total | meaning |
  |---|---|
  | `journeys` | distinct `journey_id` with started |
  | `tasks_completed` | ended in saved or partially_saved |
  | `records_logged` | `transaction_logged` rows |
  | `server_records` | |
  | `queued_records` | |
  | `abandoned` | |
  | `recovered` | |

- Every fixture also asserts that no emitted value contains a fixture amount, merchant, date or DB id. This is the privacy guard.

| # | Script | Expected events, in order | Expected totals |
|---|---|---|---|
| F1 Manual success (online) | Home FAB → type 4.50 "Greggs" → Save → tail ok | `log_sheet_opened`(+jid) → `expense_journey_started{surface:quick_expense, entry_point:home_fab}` → `expense_save_result{attempt 1 typed, save_try 1, server_confirmed, logging_delay_bucket d0, logging_mode immediate, category_choice auto}` → `transaction_logged{direction expense, persistence server_confirmed, input_method typed, currency_code GBP}` → `expense_journey_ended{saved, server_confirmed, attempt_count 1, save_try_count 1}` | journeys 1, tasks_completed 1, records_logged 1, server_records 1 |
| F2 Scan with correction, then success | Quick Expense (`home_fab`) → Scan bank app (hand-off) → pick 3 images → 7 rows (1 dup) → user fixes 1 amount, 1 category, excludes 1 non-dup → Save | started(`quick_expense`) → [no second started] → `expense_capture_result{screenshot_scan, rows, result_count_band 6-10, duplicate_count_band 1, image_count 3}` → 5 × `transaction_logged{is_batch_item, row_index 0..4, batch_size_band 2-5}`, emitted inside the insert loop → `expense_save_result{server_confirmed, corr_amount true, corr_category true, rows_corrected_band 2-5, rows_excluded_band 1, items_server_band 2-5}` → `ended{saved, surfaces_path quick_expense>scanner, logging_mode same_day_catch_up when every row is d0, else backfill}` | journeys 1, tasks_completed 1, records_logged 5 (NOT 5 tasks) |
| F3 Capture failure, then manual recovery (same journey) | Quick Expense → Scan receipt (library) → "Couldn't read" → type amount → Save | started → `capture_result{receipt_scan, attempt 1, error, receipt_unreadable, recovery_path retry}` → `save_result{attempt 2 typed, is_fallback true}` → `transaction_logged{prefill_kind none}` → `ended{saved, methods_path receipt_scan>typed, recovered true}` | journeys 1, completed 1, recovered 1, records 1 |
| F3b Voice failure → typed (hand-off) | Speak it → parse rejected → "Type an expense instead" → Save | started(`quick_expense`) → `capture_result{voice_dictation, error, parse_rejected}` → `save_result{typed, is_fallback, fallback_from voice_dictation}` → `transaction_logged` → `ended{saved, surfaces_path quick_expense>voice>quick_expense, recovered true}` | journeys 1 (not 2), completed 1 |
| F3c Scanner failure, then a new Quick Expense (cross-journey) | Daily Scan pill → `rate_limited` → header back → within 5 min Home FAB → Save | J1: started{scanner, `home_daily_scan`} → `capture_result{error, rate_limited, recovery_path retry}` → `ended{outcome abandoned, exit_via header_back, last_stage picking, error_code_last rate_limited}`. J2: started{quick_expense, home_fab, prev_journey_id J1, follows_failed_journey false} → `save_result{server_confirmed}` → `transaction_logged` → `ended{saved}` | journeys 2, completed 1, abandoned 1. The dashboard counts J1→J2 as a cross-journey recovery through `prev_journey_id` |
| F4 Cancellation | Push quick-add → type amount → X | started{`push_quick_add`} → `ended{abandoned, exit_via close_button, last_stage form, had_amount true, had_name false}` | journeys 1, completed 0, abandoned 1, records 0 |
| F5a Interrupted, then resumed | Quick Expense open → background 40 s (the vault re-locks, so the sheet is suspended) → foreground → unlock → Save | started (once, not again on re-show) → `save_result` → `transaction_logged` → `ended{saved, background_count 1, suspended_count 1, active_ms ≈ duration_ms − 40 000}` | journeys 1, completed 1 |
| F5b Interrupted, process ended (scanner) | Extraction in flight → background → kill → next launch | session 1: started, `capture` not emitted. Launch: `ended{reconstructed true, outcome abandoned, exit_via process_ended_background, last_stage extracting, timestamp = last_activity_at}` | journeys 1, completed 0 |
| F5c Optimistic tail lost | Quick Expense Save online → kill before insert resolves → launch | started → [no save result] → launch: `ended{reconstructed, outcome unconfirmed, last_stage saving_server}` | completed 0, unconfirmed 1 (measures EXP-07) |
| F6 Offline save, then sync | Offline → Save → reconnect after 2 h | started{net offline} → `save_result{local_queued}` → `transaction_logged{persistence local_queued}` → `ended{saved, local_queued}` … → `offline_record_resolved{qk, jid, origin qe_offline, synced, attempts 0, queue_age_bucket 1_6h, trigger netinfo}` → `offline_queue_flushed{ran, synced 1}` | completed 1, queued_records 1, later synced 1. Variant: the insert returns 23514 → `resolved{parked, rejected_permanent, db_constraint}` |
| F7 Multi-item import | (a) Statement offer → Add to Recent Activity: 40 lines, 6 duplicates. (b) Atlas proposal with 3 items | (a) started{statement_backfill, host dashboard_modal} → `save_result{server_confirmed, items_server_band 26+, items_dedupe_skipped_band 6-10, logging_mode bulk_import}` → `statement_backfill_accepted{inserted 34, skipped 6}` → `ended{saved}`; **0 × `transaction_logged`**. (b) started{atlas_proposal} → 3 × `transaction_logged{is_batch_item}` → `save_result{server_confirmed, items_server_band 2-5}` → `ended{saved}` | (a) tasks 1, records_logged 0. (b) tasks 1, records 3 |
| F8 Duplicate retry | (a) Scanner save throws after 3 of 5 rows → retry. (b) Atlas 3-item proposal: try 1 logs 1 of 3 ("Logged 1 of 3. Try again") → retry with the same references. (c) Atlas legacy planned-expense card tapped again a week later ("Already added"). (d) Queue flush where the row already landed | (a) `save_result{save_try 1, failed, save_threw, items_server_band 2-5}` + 3 × `transaction_logged` → `save_result{save_try 2, server_confirmed, items_server_band 2-5}` + 2 × `transaction_logged` → `ended{saved, save_try_count 2}`. (b) `save_result{save_try 1, partial, items_server_band 1, items_failed_band 2-5}` + 1 × `transaction_logged` → `save_result{save_try 2, server_confirmed, items_server_band 2-5, items_duplicate_band 1}` + 2 × `transaction_logged` → `ended{saved, save_try_count 2, recovered true}`. (c) a NEW journey: started{atlas_planned} → `save_result{duplicates_only}` → `ended{duplicates_only}`; 0 × `transaction_logged`. (d) `resolved{already_on_server}`; no `transaction_logged` | (a) records 5 (not 8), tasks 1. (b) records 3 (not 4), tasks 1. (c) records 0, tasks 0, duplicates_only 1. (d) records unchanged |
| F9 Sign-out discard | 2 pending + 1 parked → Profile Sign out | `offline_queue_discarded{sign_out, pending_band 2-5, parked_band 1, read_ok true}` | discarded journeys flagged via the reducer join |
| F10 Concurrent scanner save | Two `handleSave` calls in the same tick | The second `save_result{concurrent:true}`. The test documents the current behaviour and does not change it | measures backlog B3 |

F3c deliberately shows the rule: `failed` needs a save try; a capture error followed by leaving is `abandoned` with `error_code_last`.

---

## 7. Product defects found (backlog: measure now, fix separately)

| id | defect | evidence | recommended fix | measured by |
|---|---|---|---|---|
| B1 | Profile sign-out and account deletion run `AsyncStorage.clear()`, which destroys unsynced queued expenses and the dead letter after `transaction_logged` / `activated` already fired | `app/(tabs)/profile.tsx:423,512`; `lib/offlineQueue.ts:97-107` [V] | Before the clear: if pending + parked > 0, try `flushQueueSafe`, then warn "N expenses haven't synced". Or clear selectively and keep the queue keys (flush already skips other users' rows, `:511`) | `offline_queue_discarded` |
| B2 | Online Quick Expense shows "Saved" and closes before any durable write | `QuickExpenseModal.tsx:470-490` [V] | Enqueue first and dequeue on success, or ship the staged atomic `log_manual_transaction` path | Reconstructed `unconfirmed` with `last_stage saving_server` |
| B3 | The scanner save has no synchronous single-flight. A same-frame double tap can run `applyScannedTransactions` twice, minting different `external_id`s per row (duplicate rows) | `app/scan-expenses.tsx:331-397`; `lib/scanTransactions.ts:404-406` [I] | `useSingleFlight` around `handleSave` | `expense_save_result.concurrent` |
| B4 | The receipt date is ignored: an old receipt is saved as today | `QuickExpenseModal.tsx:203` [V] | Offer the receipt's day when it is not today | `source_date_delay_bucket` |
| B5 | Offline queue read-modify-write without a lock (EXP-10) | `lib/offlineQueue.ts:134-160,330-349` [V] | A module-level promise mutex | Phase 2: a launch-time reconciliation of watched `qk` values gives `offline_record_resolved{resolution:'unaccounted'}` |
| B6 | The Quick Expense network fallback does not kick a flush | `QuickExpenseModal.tsx:530-560` vs `lib/scanTransactions.ts:549-556` [V] | `void flushQueueSafe(...)` after the fallback enqueue | `queue_age_bucket` by origin `qe_net_fallback` |
| B7 | A flush is skipped silently when `auth.getUser()` fails, because it is a network call | `lib/offlineQueue.ts:464-470` [V] | Use `getSession()` for identity | `offline_queue_flushed{no_auth_user}` |
| B8 | An empty scan and an unparseable reply are indistinguishable to users and to support | `lib/scanParsing.ts:130-150` [V] | Different copy for unparseable ("try clearer screenshots") | `capture_result.outcome` |
| B9 | There is no client timeout on scan / statement function calls | `lib/functionAuth.ts:70-85` [V] | Pass the functions-js timeout (under 60 s) | `extract_ms` p95, `timeout` |

---

## 8. Tests and guards to add (in the implementation phase)
- **`__tests__/expenseJourney.test.ts`**:
  - Tracker idempotency: a double `end()`; a hand-off does not end; a StrictMode double mount yields 1 journey.
  - The derived outcome table (§2.2).
  - `loggingDelayBucket` across the Oct/Mar daylight-saving changes, with `TZ` set in the file (per the `env_dst_ceil_day_count` gotcha).
  - `classifyExpenseError` for every sentinel.
  - Recovery at launch: other `runtime_id`, `uid` mismatch dropped, `timestamp` option passed.
- **`__tests__/expenseEventsPrivacy.test.ts`**: every builder's output keys ⊆ the allowlist; values within their domains; the sanitizer drops unknown keys and free strings.
- **`__tests__/expenseJourney.fixtures.test.ts`**: §6.
- **Update the exact-shape expectations** that the additive properties change:
  - `__tests__/transactionLoggedSurface.test.ts`, which asserts `toEqual` on the props;
  - `__tests__/analyticsPrivacy.test.ts`;
  - `__tests__/afterExpenseLogged.test.ts`;
  - the offline-queue suites, where `analytics` meta must not reach the insert payload: assert the `insert` argument has no `analytics` key.
- **Register** the new events in `lib/analyticsFeatures.json` (feature `transactions`).

---

## 9. Dependencies on the other contracts
- **Core**:
  - If `local_hour` / `local_dow` / `utc_offset_min` and the OTA update id / runtime version / environment are added globally in `track()`, the expense builders only add `ev_v` + `event_key`.
  - Otherwise `lib/expenseEvents.ts` adds the local context itself.
  - The core contract also owns the no-op client fix (CORE-08). This contract only needs `posthog.capture` to accept a third argument.
- **Identity**: B1's sign-out path also lacks `sign_out` (ID-07). `offline_queue_discarded` gives a sign-out denominator in the meantime.
- **Dashboards**: compute canonical metrics with the coverage filter (§4.3), and label `logging_mode` as derived.
