# Stash behaviour measurement v1: consolidated final design (analytics schema 2)

Status: DESIGN ONLY. Nothing in the repository, PostHog, Supabase or RevenueCat was changed.
Base: `the behaviour-intel worktree` @ origin/main f1dcad5b (clean).
Inputs: `design/platform.md`, `design/expense_contract.md`, `design/metrics.md`, the two adversarial reviews
(privacy_reliability, analyst_product) and `../evidence/2026-10-11/*.md`. Where this file and an input disagree, **this file wins**.
Line numbers are from f1dcad5b and were verified by the input designers or reviewers; re-locate by the quoted code if
they have drifted.

Labels: **[V]** verified in code/SDK; **[I]** inferred, needs a device or live check; **OWNER** only the owner may do it.

---

## 0. What v1 is (and is not)

**The founder's questions** (catalogue `questions` ids; every new event/property names at least one):

| Q | Question | Typical decision |
|---|---|---|
| Q0 | Can the data be trusted (coverage, environment, identity)? | Filters, cutover, release checks |
| Q1 | What are users trying to accomplish? | Which job to make first-class |
| Q2 | What do they do, in what order, from which entry points? | Keep/promote/delete entry points |
| Q3 | When (user-local time) and how often? | Reminder timing, habit design |
| Q4 | Where do they succeed, struggle, recover or leave? | What to fix (bug, UX, offline, server) |
| Q5 | Which features give repeat value, to whom? | Invest or cut |
| Q6 | What to fix next (blocked people × reach)? | Backlog order |
| Q7 | Did an improvement help? | Keep / iterate / roll back an OTA |

**Evidence classes, never blended:** `[OBS]` observed behaviour (events, DB rows), `[SELF]` self-reported (controlled
reason codes), `[HYP]` hypotheses (dashboard/brief text only; **never encoded as events or properties** — this is why
`logging_mode`, `recovered`, "frustrated" etc. do not exist).

**Smallest coherent system (v1):**
1. Platform: common context through `customAppProperties`, occurrence local time in `before_send`, one versioned
   catalogue with strict canonical validation and a legacy sanitiser that **never throws**, privacy fixes, the no-op
   client crash fix, identity fixes, closed `error_code` vocabulary.
2. Expense journeys: `expense_journey_started` / `expense_capture_result` / `expense_save_result` (non-durable only) /
   `expense_journey_ended` (the task row), `expense_record_changed`, `offline_record_resolved`,
   `offline_queue_discarded`, `balance_checkin_failed`, plus 4 additive properties on `transaction_logged`.
3. Self-report: ONE prompt mechanism (post-Quick-Expense-save card, disabled by default): `expense_log.intent` v1 and a
   once-per-account `account.discovery` v1.
4. Metrics: one weekly founder page (DB scorecard + 2 HogQL slices) and 2 PostHog dashboards (12 charts total):
   "Expense journeys" and "Measurement health".

**Explicitly out of v1** (later catalogue versions, each needs an owner + emitter): PostHog-only money tasks
(`money_task_completed` for budget/goal/pot/import-apply/plan), AI ladder (`ai_request_outcome`, `ai_reply_rated`),
client paywall journey (`paywall_opened`, `purchase_outcome`), `entitlement_state`, `home_variant`, registry `kinds`,
install activation A1, feature decision matrix, value linkage, habit segments, payday analysis, analytics opt-out UI
(OWNER/legal decision), the Atlas legacy "planned expense" surface (`addPlannedExpense`, low volume), the scanner
done-step feedback placement, `offline_queue_flushed`, `offline_dead_letter_restored`.

**Hard constraints honoured:** JS/TS only, OTA-safe, no new native dependency/vendor/service; nothing deployed,
published, migrated or messaged (server/SQL items are PREPARED files + OWNER actions); event names keep their historical
meaning (new canonical events + `legacy`/`legacy_changed` entries with explicit cutover); no feature removed; scan-bank-app
fast path, offline manual entry and the Pro promotion/expiry CTA preserved; analytics never blocks rendering, scanning,
saving, auth or purchases (fire-and-forget, never-throw, never awaited on a user path); no raw financial content.

---

## A. Versioned event catalogue (schema 2): every NEW or CHANGED event

Authoritative machine form: `lib/analyticsCatalogue.ts` (package P0) and the generated `docs/analytics/catalogue.json`.
`ANALYTICS_SCHEMA = 2`. Every event additionally carries the common context (§B); none of the names reserved in §B may
be sent as an event property.

### A.1 Shared value domains (one name, one meaning, everywhere)

| Domain | Values |
|---|---|
| `surface` (expense) | `quick_expense` `scanner` `voice` `siri_text` `atlas_proposal` `atlas_affordability` `statement_backfill` |
| `entry_point` | `home_fab` `feature_tour` `whats_new` `offline_fab` `weekly_recap` `first_wins` `plan_checkin` `plan_card` `audit` `whisper` `check_in_link` `check_in_redirect` `shake` `push_quick_add` `siri_or_widget` `voice_fallback` `home_daily_scan` `scan_gift` `atlas_roast_cta` `feature_tour_scan` `scan_again` `siri_dictation` `voice_direct` `shortcuts_automation` `atlas_proposal_card` `atlas_affordability_card` `statement_import_offer` `unknown` |
| `start_kind` | `user_open` `system_redirect` `system_offer` `commit_tap` |
| `input_method` | `typed` `receipt_scan` `screenshot_scan` `voice_dictation` `siri_text` `atlas_proposal` `atlas_affordability` `statement_import` |
| `stage` / `last_stage` | `entry` `form` `method_choice` `picking` `extracting` `review` `reconcile` `saving_local` `saving_server` `done` `gate_pro` `gate_offline` `gate_permission` `unavailable` |
| journey `outcome` | `saved` `partially_saved` `duplicates_only` `unconfirmed` `failed` `blocked` `abandoned` |
| save `outcome` | `server_confirmed` `local_queued` `mixed` `partial` `duplicates_only` `failed` `blocked` `cancelled` `unconfirmed` |
| capture `outcome` | `rows` `empty` `unparseable` `cancelled` `blocked` `error` |
| `cancel_point` | `method_choice` `permission` `picker` `camera` `recording` `background` `reconcile` |
| `block_reason` | `invalid_amount` `missing_name` `nothing_included` `offline_card_unavailable` `no_session` |
| `persistence` | ended: `server_confirmed` `local_queued` `mixed` `none` `unknown`; on `transaction_logged`: `server_confirmed` `local_queued` |
| `exit_via` | `close_button` `backdrop` `system_back` `header_back` `cancel_recording` `not_now` `switched_task` `unmount` `process_ended_background` `process_ended_foreground` `sign_out` `unknown` |
| `switched_to` | `add_money` `statement_import` `other` |
| `prefill_kind` | `none` `receipt` `recent_chip` `whisper` `plan_checkin` `other` |
| `category_choice` | `user` `auto` `prefill` |
| `corrected_fields` (list ≤5) | `amount` `name` `category` `date` `direction` |
| `direction` | `expense` `income` (record_changed adds `transfer` `unknown`) |
| `direction_mix` | `expense` `income` `mixed` |
| `image_source` | `library` `camera` `none` `unknown` |
| `response_shape` | `empty_text` `unparseable` `no_list` `list` `unknown` |
| `count_band` (every `*_band` count) | `0` `1` `2-5` `6-20` `21+` |
| `amount_band` (money; **always with `currency_iso`** on new/changed props) | `0` `<10` `10-50` `50-100` `100-500` `500+` |
| `currency_iso` | `/^[A-Z]{3}$/` via `currencyIso()` (`£`→GBP, `$`→USD, `€`→EUR, `₦`→NGN, 3 letters upper-cased; else omitted) |
| `log_delay` | `same_day` `1d` `2_7d` `8_30d` `31d_plus` `future` `unknown` (`logDelayBucket(dayKey, now)`, calendar-day arithmetic via `utils/calendarDays`) |
| `queue_age` | `lt_1m` `1_10m` `10_60m` `1_6h` `6_24h` `1_7d` `7d_plus` `unknown` |
| `net` | `online` `offline` `unknown` (from the in-memory cache fed by `NetworkProvider`; never a NetInfo call at capture) |
| `error_code` (closed) | generic: `network` `timeout` `offline` `auth` `permission` `not_found` `conflict` `constraint` `rate_limited` `pro_required` `server` `bad_request` `cancelled` `store_pending` `store_not_allowed` `store_unavailable` `store_already_owned` `store_ineligible` `store_problem` `store_config` `push_no_fcm` `push_permission` `parse` `unknown`; expense domain: `image_unreadable` `image_too_large` `too_many_pages` `receipt_unreadable` `empty` `unparseable` `parse_rejected` `mic_permission` `dictation_unavailable` `rpc_account_failed` `rpc_wallet_failed` `local_storage` `save_threw` `pending_spends` |
| `error_status` | int 100–599, only when an HTTP status existed |
| durations | integer ms 0–1,800,000, only `active_ms`, `form_ms`, `extract_ms` (no `duration_band` in v1) |
| ids | `journey_id`, `prompt_id`, `qk` = client `expo-crypto.randomUUID()` (`local_id` type); never a DB id, `external_id`, `localId`, voice `op.id`, Siri request id, account id |

`error_code` mapping (`errorCode(err)` in `lib/analyticsPolicy.ts`; first match wins; message text is only *inspected*
on device, never sent): HTTP status (400/422→`bad_request`, 401→`auth`, 402→`pro_required`, 403→`permission`,
404→`not_found`, 409→`conflict`, 429→`rate_limited`, ≥500→`server`; status also returned as `error_status`) → Postgres
code (`23505`→`conflict`, `23514`/other `23xxx`→`constraint`, `22xxx`/`42703`/`42P01`/`42883`→`bad_request`,
`42501`→`permission`, `PGRST301`→`auth`, `PGRST116`→`not_found`) → sentinels/messages (`PRO_REQUIRED`→`pro_required`,
`RATE_LIMIT`→`rate_limited`, `GEMINI_TIMEOUT`/`/timeout|timed out|AbortError/i`→`timeout`,
`AUTH_ERROR`→`auth`, `/network request failed|failed to fetch|fetch failed|ENOTFOUND|ECONN/i`→`network`,
`/FirebaseApp|FCM|google-services/i`→`push_no_fcm`) → `unknown`. `purchaseErrorCode(rcCode)` maps RevenueCat
`PURCHASES_ERROR_CODE` per platform.md §4.3 table. Expense domain codes are chosen by the caller
(`classifyExpenseError(err, domain?)` in `lib/expenseJourney.ts`), which delegates generic classes to `errorCode()`.

### A.2 Expense journey events (canonical, since 2, feature `transactions`)

Unit = **journey**: one user task "record this spending", from the first visible entry to one terminal outcome; it
survives hand-offs Quick Expense ⇄ Scanner ⇄ Voice. Attempt = one input-method try inside a journey
(`attempt_index`). Save try = one commit (`save_try`). No `event_key`, `attempt_id`, `flow_version`, `ev_v`,
`logging_mode`, `recovered`, `recovery_path`, `account_kind`, `split_after_save`, `balance_detected`, `pick_ms`,
`review_ms`, `save_ms`, `duration_ms`, `row_index`, `is_batch_item` (all removed by review).

| Event | Fires when (business condition) | Dedupe key (computed in analysis; not sent) | Supersedes / complements | Q (decision) |
|---|---|---|---|---|
| `expense_journey_started` | The user can SEE an expense surface for a new task (QE sheet first `shown`; scanner once access resolved; voice first `ready`; Atlas/Siri-text commit tap; backfill offer shown). Not re-fired on hand-off, vault re-show or remount within the same journey. | `journey_id` | Supersedes `log_sheet_opened` for "opened" counts (that event counts vault-hidden opens, EXP-06) | Q1 Q2 Q3 (which entry points deserve prominence; who retries after failure) |
| `expense_capture_result` | An assisted input attempt finished (receipt, screenshot, voice, Siri text): rows / empty / unparseable / cancelled / blocked / error | `(journey_id, attempt_index)` | Supersedes `expense_receipt_scanned` (success-only) for funnels | Q4 Q6 (client timeout, empty-vs-unparseable copy, permission copy) |
| `expense_save_result` | A save try resolved **non-durably** (`partial` `duplicates_only` `failed` `blocked` `cancelled` `unconfirmed`), or any save try flagged `concurrent:true` (then durable outcomes are sent too) | `(journey_id, save_try)` | New (EXP-08, EC-01) | Q4 Q6 Q7 (validation UX, durability fixes) |
| `expense_journey_ended` | Exactly once per journey at its terminal point; or reconstructed at the next launch (`reconstructed:true`, SDK `timestamp` = last activity) | per `journey_id`: prefer `reconstructed != true`, then earliest `timestamp` | **The task row.** Supersedes `transaction_logged` for "tasks completed" | Q1–Q7 (prioritisation across surfaces) |
| `expense_record_changed` | `editTransactionAmount` / `deleteTransaction` returned (success or failure) | SDK `uuid` (one per call) | Supersedes `transaction_log_undone` (toast only) for delete counts | Q4 Q5 (amount-entry UX, net vs gross logging) |
| `offline_record_resolved` | A queued row left the active queue: synced, already on server (23505), parked, removed by user | final state per `qk` = argMax(`timestamp`); `res_n` orders repeats (parked → restored → synced) | New (EXP-02) | Q4 Q6 (flush-on-foreground, getSession fix) |
| `offline_queue_discarded` | Queue/dead-letter rows destroyed: Profile sign-out, account deletion (both `AsyncStorage.clear()`), user cleared dead letter. Sent only when `pending+parked > 0` or the read failed | SDK `uuid` | New (critic §3.2); denominator = `sign_out` | Q6 (prioritise backlog B1) |
| `balance_checkin_failed` | A balance check-in save threw | SDK `uuid` | Complements `balance_checkin_saved` | Q4 (does the pending-queue gate block the habit) |

Properties (R = required, C = conditional, O = optional; all others are rejected at runtime):

**`expense_journey_started`**: R `journey_id` local_id; R `surface`; R `entry_point` (the journey's FIRST entry;
hand-offs never change it); R `start_kind` (QE `user_open` except `check_in_redirect`→`system_redirect`; scanner, voice
`user_open`; Siri text, Atlas `commit_tap`; backfill `system_offer`); R `net`; O `legacy_entry` (LogSheetEntry, QE
only); O `prefill_kind` ∈ {none, whisper, plan_checkin, other} (QE); O `host` ∈ {route, dashboard_modal} (backfill);
O `scan_access` ∈ {pro, free_left, locked, unknown} (scanner); O `prev_journey_outcome` (journey outcome enum),
O `prev_had_error` bool, O `prev_input_method` (input_method or `none`) — all three set iff ANY expense journey on ANY
surface ended ≤30 min before this start; the link is kept in the persisted journey store so it survives a relaunch.

**`expense_capture_result`**: R `journey_id`, R `attempt_index` int 1–20, R `surface`, R `input_method`
(receipt_scan | screenshot_scan | voice_dictation | siri_text), R `outcome` (capture), R `net`; C `error_code`
(+O `error_status`) when error|blocked; C `cancel_point` when cancelled; O `image_source`, `image_count` int 0–6,
`result_count_band`, `duplicate_count_band`, `low_conf_count_band` (confidence <0.6), `dropped_invalid_band`,
`response_shape`, `foreign_currency` bool (receipt), `source_date_delay` (log_delay of the receipt's printed date vs
today), `extract_ms`, `is_fallback` bool, `fallback_from` (input_method), `after_journey_end` bool.

**`expense_save_result`**: R `journey_id`, `attempt_index`, `save_try` int 1–50, `surface`, `input_method`,
`outcome` (save), `net`; C `block_reason` (blocked); C `error_code` (+O `error_status`) (failed|partial|unconfirmed);
C `cancel_point:'reconcile'` (cancelled); O `items_saved_band`, `items_queued_band`, `items_not_saved_band`,
`items_duplicate_band`, `balance_update_failed` bool, `concurrent` bool.

**`expense_journey_ended`**: R `journey_id`, `surface` (final), `surfaces_path` (code `^[a-z_]+(>[a-z_]+){0,3}$`, ≤100
chars), `entry_point`, `start_kind`, `outcome` (journey), `persistence`, `last_stage`, `attempt_count` int 0–20,
`save_try_count` int 0–50, `error_count` int 0–50 (observed capture+save errors in the journey), `active_ms`,
`background_count` int 0–100, `net`; C `exit_via` (+O `switched_to`) when outcome ∉ {saved, partially_saved,
duplicates_only}; C `error_code` (last) when failed|partially_saved|unconfirmed; O `methods_path` (same pattern),
`final_input_method`, `blocked_count` int 0–50, `items_saved_band`, `items_not_saved_band`, `items_duplicate_band`,
`items_queued` int 0–200 (exact: the durability denominator), `log_delay` (newest saved item), `log_delay_oldest`
(only when >1 item), `form_ms` (typed: journey start → Save), `corrected_fields` (list), `rows_excluded_band`,
`duplicates_included_band`, `category_choice`, `named` bool, `prefill_kind`, `direction_mix`, `suspended_count` int
0–100, `had_amount` bool, `had_name` bool (QE abandoned only), `balance_update_failed` bool, `net_fallback` bool,
`reconstructed` bool.

Journey outcome derivation (tracker, from its save tries): `saved` = every intended item durable
(server_confirmed/local_queued/mixed); `partially_saved` = some durable, some not; `duplicates_only` = last try wrote
nothing because all existed; `unconfirmed` = last try unknowable (voice `SiriSaveUnconfirmedError`, Siri timeout, QE
tail alive at process end); `failed` = ≥1 save try, nothing durable; `blocked` = nothing durable and `last_stage` is a
gate; `abandoned` = no save reached a write and the user left. **Persistence semantics:** `server_confirmed` = row
durable on the server (balance effect reported only by `balance_update_failed`); `local_queued` = durable in the local
queue; `mixed` = both.

**`expense_record_changed`**: R `action` ∈ {edit, delete}, R `surface` ∈ {activity_sheet, toast_undo, voice_undo,
atlas_card, unknown}, R `outcome` ∈ {saved, failed}, R `record_source` ∈ {manual, statement_scan, statement_import,
other, unknown}, R `direction` ∈ {expense, income, transfer, unknown}; O `fields` (list ⊆ {amount, name, category,
date, budget_exclusion, direction}), O `amount_change` ∈ {same, down_small (0.5–<1×), down_large (<0.5×), up_small
(>1–2×), up_large (>2×), decimal_slip (ratio within ±5% of 10, 100, 0.1, 0.01)}, O `record_age` (log_delay of the
row's date vs today), O `journey_id` (toast/voice undo), O `error_code`.

**`offline_record_resolved`**: R `origin` ∈ {qe_offline, qe_net_fallback, scanner_offline, scanner_retry,
scanner_rejected, pot_transfer_audit, legacy_unknown}, R `record_kind` ∈ {expense, income, transfer}, R `resolution` ∈
{synced, already_on_server, parked, removed_by_user}, R `res_n` int 1–20 (persisted counter on the queue item,
incremented per resolution, survives `restoreDeadLetter`), R `attempts` int 0–50, R `queue_age`, R `trigger` ∈
{netinfo, banner_retry, needs_attention_retry, bank_account_screen, balance_checkin, scanner_post_save, user, unknown};
C `park_reason` ∈ {rejected_permanent, max_attempts} and `error_code` (parked); O `qk` (absent for rows queued before
v2), O `journey_id`, O `input_method`.

**`offline_queue_discarded`**: R `reason` ∈ {sign_out, account_delete, user_cleared_dead_letter}, R `pending_band`,
R `parked_band`, R `read_ok` bool; O `oldest_pending_age` (queue_age).

**`balance_checkin_failed`**: R `source` (CheckInSource: plan_card, reminder, link, home_balance, accounts, scan — this
event's own meaning of `source`), R `error_code` (`pending_spends` for `PendingSpendsError`, else `errorCode()`).

### A.3 Platform and self-report events (canonical, since 2)

| Event | Fires when | Props | Dedupe | Q (decision) |
|---|---|---|---|---|
| `identity_reset` | Immediately BEFORE every `posthog.reset()` (after before-reset hooks ran) | R `cause` ∈ {user_sign_out, account_deleted, account_switch, server_or_expired} | SDK uuid | Q4 (forced sign-outs = friction), Q0 (person boundaries) |
| `account_deletion_result` | After `delete-user` returns, BEFORE local cleanup | R `outcome` ∈ {deleted, failed, unconfirmed_timeout}; O `error_code`, `error_status` | SDK uuid | Q4/Q5 churn by deletion; input to the deletion script |
| `analytics_delivery_issue` | At most once per process, first `background` after any drop/overflow/shed/policy failure | R `http_drops_band`, `overflow_band`, `shed_band`, `network_errors_band`, `policy_failures_band`, `queue_band` (count_band) | SDK uuid | Q0 (tune SDK config / investigate ingestion) |
| `feedback_prompt_shown` | The feedback card became visible | R `journey` ∈ {expense_log, account}, R `question` ∈ {intent, discovery}, R `question_v` int 1–9, R `placement` ∈ {post_expense_save}, R `prompt_id` local_id (per showing); O `journey_id` | `prompt_id` | Q1 [SELF] |
| `feedback_prompt_answered` | A chip was tapped | the five R props above + R `answer` ∈ union of codes (validated per question in code); O `journey_id` | `prompt_id` | Q1 (which jobs to make first-class), discovery split |
| `feedback_prompt_dismissed` | Not now / timeout / navigated / backgrounded / undo | the five R props + R `how` ∈ {not_now, ignored_timeout, navigated_away, backgrounded, undo} | `prompt_id` | response-rate denominator |

Answer codes: `expense_log.intent` v1 → `just_bought` `catching_up` `checking_left` `trying_app` `other`;
`account.discovery` v1 → `friend` `tiktok` `instagram` `creator` `search` `app_store_browse` `school_uni` `other`.
`ease` is not in v1. There is no `feedback_prompt_excluded`, `first_option`, `sr`, `font_scale_band`, `answer_ms_band`,
holdout or sampling in v1.

### A.3b Stash, the money pet (canonical, since 2; added 2026-10-16)

Points, stage and battery are server truth (`stash_pet_ledger`); these events say what people SAW and DID on
`app/stash.tsx`. Shared domains: stage ∈ {baby, kid, teen, grown}; battery ∈ {ok, low, glitch, critical, dead};
kind ∈ {shell, led, face, hat, top, neck, hand, back, bag, glasses, watch}.

| Event | Fires when | Props | Dedupe | Q (decision) |
|---|---|---|---|---|
| `stash_opened` | The Stash screen showed a pet state (once per visit) | R `stage`, R `battery`, R `points` (spendable) int 0–1,000,000; O `first` bool | SDK uuid | Q5 (is the pet a daily reason to open) |
| `stash_points_earned` | A sync paid out points, one per reason | R `reason` ∈ {welcome, daily_log, goal_deposit, week_under_budget, pro_daily, daily_goal, weekly_goal}, R `points` int 0–10,000 | SDK uuid | Q3/Q5 (earning rate vs prices; pro_daily = Pro's +5 for opening the app, added 2026-10-19; daily_goal / weekly_goal = Stash Bot goals, added 2026-10-19) |
| `stash_item_bought` | The server confirmed a purchase | R `kind`, R `item_id` code ≤24, R `cost_points` int 0–100,000, R `stage` (points, not money) | SDK uuid | Q5 (what people want; Pro-only candidates) |
| `stash_shared` | Share Stash Bot was tapped (Today row, or the locked invite piece) — added 2026-10-19 | R `has_invite_item` bool (already unlocked the Propeller cap) | SDK uuid | Q5 (does the invite reward drive sharing) |
| `stash_pro_item_tapped` | A user without Pro tapped a Pro-only piece; the paywall opens — added 2026-10-19 | R `kind`, R `item_id` code ≤24 | SDK uuid | Q5 (do Pro pieces pull free users to the paywall) |
| `stash_tab_opened` | A tab was tapped | R `tab` ∈ {today, wear, colour, face, light} | SDK uuid | Q2 |
| `stash_tapped` | Stash was tapped in 3D | R `part` ∈ {head, body, arm, antenna, slot, item, plant, leg} | SDK uuid | Q5 (do people play with it) |
| `stash_battery_state` | The screen saw the battery move to a new state | R `battery`, R `days` int 0–7 | SDK uuid | Q4/Q7 (drain, nudge recovery) |
| `stash_shut_down` | The screen first showed a shut-down pet | R `reboots` int 0–1,000 | SDK uuid | Q4 (is 7 days too harsh) |
| `stash_rebooted` | The server confirmed a reboot | R `points_lost` int 0–1,000,000, R `reboots` int 1–1,000 | SDK uuid | Q4/Q7 (do rebooted users return) |
| `stash_gym` | The server confirmed a gym session (25 points, once a day) | R `stage`, R `workout` ∈ {weights, bench, pilates, treadmill, star_jumps}, R `meals_out` int 0–200 (eating-out count, last 14 days) | SDK uuid | Q3/Q5 (do people work off the habit, and does eating out fall) |
| `stash_bot_nudge_shown` | The dashboard Stash Bot card showed a nudge (once per nudge per screen visit) | R `nudge` ∈ {log_today, hungry, bill_tomorrow, over_budget, goal_close, streak, late_night, hello}, R `reaction` ∈ {peekIn, wave, point, celebrate, worried, sleepy, nudge} | SDK uuid | Q5/Q7 (denominator for acting on nudges) |
| `stash_bot_nudge_tapped` | The nudge button on the dashboard Stash Bot card was tapped | R `nudge` ∈ {log_today, hungry, bill_tomorrow, over_budget, goal_close, streak, late_night, hello}, R `reaction` ∈ {peekIn, wave, point, celebrate, worried, sleepy, nudge} | SDK uuid | Q5/Q7 (which nudges get acted on: keep, reword or cut) |

### A.4 Legacy events: additive properties (meaning unchanged)

| Event | Status | Change | Who adds it |
|---|---|---|---|
| `transaction_logged` | legacy_changed (since 2) | Additive ONLY: `direction` (expense/income), `journey_id`, `currency_iso`, `persistence` (server_confirmed/local_queued). Privacy fix: `category` clamped to `constants/Categories.ts` `CATEGORY_NAMES`, else `'Other'` (custom/model categories). Legacy `currency`, `surface`, `entry`, `named`, `backdated` unchanged; scanner and Atlas rows still send no `surface`. | builder `Analytics.transactionLogged(props, extras?)` (P); call sites QE/Atlas/voice (E1), scanner (E2) |
| `log_sheet_opened` | legacy_changed | + `journey_id` | builder extras (P); QE (E1) |
| `expense_receipt_scanned` | legacy_changed | + `journey_id` | builder extras (P); receipt hook (E2) |
| `transaction_log_undone` | legacy_changed | + `journey_id` | builder extras (P); toast (E1) |
| `voice_expense_logged` | legacy_changed | + `journey_id` (never sum with `transaction_logged`) | direct track in `lib/voiceExpenseEffects.ts` (E1) |
| `statement_backfill_accepted` | legacy_changed | + `journey_id` | direct track in BankImportScreen (E2) |
| `balance_checkin_saved` | legacy_changed | + `difference_band` (amount_band of the correction) + `currency_iso` + `queue_flushed_first` bool | builder extras (P); `lib/balanceCheckInSave.ts` (E1) |

How dashboards treat `transaction_logged` after cutover: record volume only (`direction='expense'`), never tasks; do not
sum with `voice_expense_logged`; do not sum `transaction_log_undone` with `expense_record_changed`.

### A.5 Legacy events: privacy and code-path changes (CHANGELOG schema 2)

| kind | Event | Detail |
|---|---|---|
| removed_prop+added_prop | `goal_reserve_notice` | `reserved_per_day`, `required_per_day` → `reserved_per_day_band`, `required_per_day_band` + `currency_iso`. **`days_left` unchanged.** |
| removed_prop | `goal_invite_shared` | `invite_code` removed (builder takes no props) |
| removed_prop+added_prop | `product_discovery_view` | `query` → `query_source` ∈ {item_query, item_label, default}; `count` kept |
| removed_prop+added_prop | `account_deletion_survey`, `subscription_cancelled_survey` | `detail` → `has_detail` bool |
| removed_prop+added_prop | `bnpl_marked` | `provider` → `has_provider` bool |
| removed_prop | `checkin_opened` | `merchant` removed |
| removed_prop+added_prop | `checkin_advised` | `est_monthly_saving` → `est_monthly_saving_band` + `currency_iso` |
| removed_prop+added_prop | `checkin_error`, `push_token_register_failed` | raw `reason` → `error_code` (+ `error_status`) |
| semantics_fix | `referral_redeem_failed` | RPC-error branch sends `reason:'rpc_error'` + `error_code`; status branch unchanged |
| semantics_fix | `onboarding_offer` | when `action:'failed'`: `error_code` from `purchaseErrorCode`, no raw `reason` |
| removed_prop+added_prop | `selfclaim_finalized` | `unclaimed`, `unclaimed_total` → `*_band` + `currency_iso` |
| removed_prop+added_prop | `paywall_viewed` | `route` removed (passed `/join/CODE` through), `route_pattern` added (`normalizeScreenPath`); cutover `analytics_schema >= 2` |
| removed_prop | `scan_subscription_prompt_shown/_added/_date_fixed/_declined` | `merchant_hash` removed (reversible djb2; `Analytics.merchantHash` deleted) |
| removed_prop | `$autocapture` | `attr__testID` no longer captured (`propsToCapture: ['ph-label']`) |
| legacy_changed (privacy) | `transaction_logged` | `category` clamp (A.4) |
| added_prop | `sign_out` | `surface` ∈ {profile, delete_save_step, username_gate}, `clears_local_data` bool |
| code_path_fix | `sign_out` | now also fired by Profile sign-out (counts rise because missing data appears) |
| code_path_fix | `sign_up` | now fired by the onboarding email path (`markSignUpOnce('email')` after successful `signUp()`) |
| added_prop | client `subscription_started`, `free_trial_started` | `source:'client'`, `is_trial`, `period_type` (TRIAL/INTRO/NORMAL), `store` (RC Store), `environment` (sandbox/production, lowercase) |
| added | platform, expense and feedback events | A.2, A.3 |
| (not PostHog) | Sentry tag `ai_error_code` | `errorCode(error).error_code`, not the message (`lib/gemini_v2.ts:237`, callers `:250,:740,:744`) |

Server (PREPARED, OWNER deploys): `checkin_pushed` (`supabase/functions/atlas-checkin/index.ts:726-730`) drops
`merchant`, adds `source:'atlas_checkin'` and a deterministic `uuid`; capture gets a 5 s `AbortController` timeout.

### A.6 Versioning and cutover (one rule)

- `ANALYTICS_SCHEMA` is an integer bumped for any catalogue change; carried on every event as an app property.
  Bundles without it count as schema 1.
- **Never silently redefine:** a meaning change = a new canonical name; removal only as a privacy fix
  (`removed_prop`); code-path fixes are labelled; dashboards annotate the OTA date.
- **Cutover:** canonical PostHog charts include only persons sending `analytics_schema >= 2`. The headline switches in
  the first complete local week in which ≥80% of signed-in weekly active persons send it, computed **separately per
  `$os_name`** (OTAs are per runtime/appVersion). A platform that plateaus is shown as a "legacy-only population" row.
  Legacy events retire only by an OWNER decision ≥90 days after cutover. Legacy and v2 series are never chained.
- DB metrics: no v1/v2 dual-run; history is recomputed once under classification v2 and the date is annotated.

---

## B. Common context and occurrence time

### B.1 Static per-process context: `customAppProperties` (P, `lib/analyticsContext.ts` `buildAppProperties(base)`)

Set at client construction in `lib/posthog.ts`; lands on every message (custom, `$screen`, `$autocapture`, lifecycle,
`$identify`/`$set`); survives `reset()`; never `register()`ed. **Returns a superset of `base`** (must keep `$app_build`,
`$app_version`, `$locale`, `$timezone`, …; omitting `$app_build`/`$app_version` silently stops `Application
Installed/Updated`). On any throw returns `base` unchanged. Native modules are `require`d lazily inside `try`.

| Property | Source | Values |
|---|---|---|
| `$os_name` | `Platform.OS` | `iOS` / `Android` |
| `$os_version` | iOS `String(Platform.Version)`; Android `Platform.constants.Release` ?? `String(Platform.Version)` | e.g. `17.4` |
| `$is_emulator` | iOS: `require('expo-file-system/legacy').documentDirectory` contains `/CoreSimulator/`; Android: `Platform.constants.Fingerprint` starts `generic`/contains `emulator`, or `Model` matches `/sdk_gphone|Emulator|Android SDK built for/`; omitted when detection fails [I] | bool |
| `ota_update_id` | `Updates.updateId` (full uuid) | uuid / null |
| `ota_embedded` | `Updates.isEmbeddedLaunch` | bool |
| `ota_emergency` | `Updates.isEmergencyLaunch` | bool |
| `app_environment` | `__DEV__`→`development`; else `Updates.channel` ∈ {production, preview, development}; else `unknown` | enum |
| `analytics_schema` | `ANALYTICS_SCHEMA` | `2` |

Not added: `ota_runtime_version` (= `$app_version` under `runtimeVersion.policy: appVersion`), `ota_channel` (folded
into `app_environment`), device model, Pro status, git commit, `platform`, `env`, `schema_v`. The build environment is
never called `environment` (client purchase events need `environment` = sandbox/production).

**Reserved names** (dropped from caller props, counted as policy edits): every key starting `$`, the 8 names above,
`local_hour`, `local_dow`, `utc_offset_min`, `policy_edits`, `feature`, `feature_area`.

### B.2 Occurrence local time: `before_send` step `withOccurrenceContext` (P)

Computed from the SDK's own enqueue `timestamp` (a `Date` in `before_send`, `@posthog/core` `processBeforeEnqueue`
[V]), so it describes the same instant even for deferred/offline/reconstructed events:
`local_hour` = `d.getHours()` (0–23), `local_dow` = ISO 1=Mon…7=Sun, `utc_offset_min` = `-d.getTimezoneOffset()`.
Applied to every non-`$` event **and `$screen`**; skipped for `$autocapture`, `$identify`, `$set`, `$exception`,
`$create_alias`, `$groupidentify` and other `$` events. Builders never set these. Reconstructed events pass
`track(event, props, { timestamp })`, so their local time is the occurrence time. Tests set
`process.env.TZ = 'Europe/London'` in-file and assert offsets differ either side of 2026-10-25 01:00 UTC.

Expense dates are date-only: only `log_delay` buckets leave the device (QE: today→`same_day`, yesterday→`1d` straight
from the toggle; scanner/backfill/receipt: `logDelayBucket(dayKey)`), never the date.

### B.3 Network context

`net` comes from `getNetworkState()` (in-memory, `lib/analyticsBus.ts`), fed by one additive line in
`context/NetworkContext.tsx` calling `noteNetworkState(isOnline)` whenever `deriveOnline` changes (cold-start grace →
`unknown`). Only events whose spec lists `net` carry it.

### B.4 `before_send` pipeline (P; SDK runs each function fail-open, so each step catches its own errors)

`[ scrubLifecycleUrls (existing), autocaptureBackpressure, policyBackstop, withOccurrenceContext ]`
- `autocaptureBackpressure`: returns `null` for `$autocapture` when queue length ≥600 (counts `shed`).
- `policyBackstop`: non-`$` events only; inspects only non-`$` property keys; drops forbidden keys and nested objects;
  returns `{...event, properties}` so top-level `$set`/`$set_once` (e.g. `activated_at`) survive; on internal error
  returns `null` (fail closed) and counts `policyFailures`.
- No opt-out gate in v1 (opt-out is an OWNER decision; when approved its gate must fail closed).

### B.5 `track()` pipeline (P, `lib/analytics.ts`) — never throws in any runtime

`track(event, props?, options?: { timestamp?: Date })`:
1. test tap (`__setAnalyticsTestTap`) sees raw props (for the poison test);
2. canonical name → `validateCanonical` (drop unknown keys, drop bad values, record missing required);
3. name not canonical and not in `LEGACY_EVENTS` → still sent sanitised, `policy_edits+1`, violation `unknown_event`;
4. `sanitizeProps` (legacy rules; UUID-shaped values pass before any content rule);
5. `policy_edits` added when > 0; `featureProps(event)` stamped last;
6. `noteAnalyticsEvent(event, finalProps)` (ask/error registry, subscribers);
7. `posthog.capture(event, finalProps, timestamp ? { timestamp } : undefined)`.
Every violation is recorded as `{event, key, rule}` in the in-memory sink (`getPolicyViolations()` /
`resetPolicyViolations()`) and `console.error`ed under `__DEV__`. A jest `setupFilesAfterEnv` `afterEach` fails the test
if any violation whose `rule` starts with `canonical_` was recorded, then resets the sink. There is no throw branch.

Sanitiser rules (legacy; also a no-op backstop on canonical): reserved keys dropped; forbidden exact keys (platform.md
§3.4 list + `merchant_hash`); forbidden patterns (contact/credential keys with non-boolean values; money-word keys with
**numeric** values unless ending `_band|_bucket|_pct|_count`; any key ending `_hash` with a string value); exemptions
only `credit_health_resource_tapped.name`, `debt_resource_tapped.name`; nested objects dropped; arrays of ≤20
primitives kept; non-finite numbers dropped; string content: a value fully matching
`/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i` passes untouched; otherwise emails,
URLs, runs of ≥8 digits (single space/dash separators allowed) and `eyJ…` JWTs replace the whole value with
`'[redacted]'`; legacy strings truncated to 120 chars. Internal error → `{}` + `policy_edits` (fail closed).

---

## C. Privacy fixes with call sites (all client fixes ship in package P unless noted)

| # | Fix | Call site(s) |
|---|---|---|
| C1 | `goal_reserve_notice` bands + `currency_iso` inside the builder (optional `currency` param); `days_left` unchanged | `lib/analytics.ts:362-368`; caller `app/(tabs)/goals/new.tsx:481-487` passes `currencyCode` (`:470`) |
| C2 | `goal_invite_shared` no props | `lib/analytics.ts:371-372`; `app/(tabs)/goals/new.tsx:565` |
| C3 | `product_discovery_view {query_source, count}` | `lib/analytics.ts:1008-1009`; `app/assistant/[id].tsx:2956-2970` |
| C4 | exit surveys `{reason, has_detail, was_pro}` | `lib/analytics.ts:751-754`; `lib/exitSurvey.ts:46-59` |
| C5 | `bnpl_marked {has_provider}` | `lib/analytics.ts:1137-1138`; `components/QuickSubscriptionModal.tsx:229`, `components/SubscriptionCarousel.tsx:531` |
| C6 | `checkin_opened` drop merchant; `checkin_advised` saving band + `currency_iso` | `app/assistant/[id].tsx:3446-3450`, `:3258-3263` (currency `checkin.currency_code` `:3250`) |
| C7 | `selfclaim_finalized` bands + `currency_iso` | `app/split-bill/[id].tsx:746` |
| C8 | raw error text → `error_code`/`error_status` | `lib/notificationService.ts:170-172`; `app/assistant/[id].tsx:3277-3281`; `lib/referral.ts:343`; `components/onboarding/OfferStep.tsx:193`; `lib/subscription.ts:607-657` returns additive `errorCode` |
| C9 | Sentry `ai_error_code` tag = closed code | `lib/gemini_v2.ts:237,250,740,744` |
| C10 | autocapture `propsToCapture: ['ph-label']` | `lib/posthogAutocapture.ts:10` |
| C11 | `paywall_viewed.route` → `route_pattern` via `normalizeScreenPath`; delete `routePatternFrom` | `components/ProPaywallModal.tsx:100-107,199` |
| C12 | `merchant_hash` removed from all `scan_subscription_*`; delete `Analytics.merchantHash` | `components/ScanSubscriptionReconcile.tsx:185,206,248,285`; `lib/analytics.ts:1222-1229` |
| C13 | `transaction_logged.category` clamp | `lib/analytics.ts` `transactionLogged`; `lib/afterExpenseLogged.ts` `trackTransactionLogged` delegates to the builder (E1) |
| C14 | `checkin_pushed` merchant removed (server, PREPARED) | `supabase/functions/atlas-checkin/index.ts:492-520,726-730` (package S) |
| C15 | Person deletion for deleted accounts (PREPARED owner script) | `scripts/posthog/delete-deleted-persons.mjs` (package S), §D.6 |
| keep | `checkin_id`, `request_id` stay as pseudonymous join keys (now UUID-safe in the sanitiser) | — |

Guards: `__tests__/analyticsForbiddenKeys.test.ts` (static scan of every `track('…',{…})`, `emit(`, `Analytics.*`
output literal; runtime poison with TWO poison values — the PII-shaped string and the innocuous free text
`'Tesco Express Leeds birthday'` — asserted on builder output **before** sanitising via the test tap, outside the
reviewed exemptions; `SKIP_RUNTIME` pinned and ≤10). OWNER data items: GeoIP property filter, historic data, legal docs
(§G).

---

## D. Identity and reliability changes (package P unless noted)

### D.1 Identity lifecycle

| Transition | Change |
|---|---|
| Sign-in / token refresh | `identify(user.id, {$set_once:{first_seen_at: created_at}})` only when `posthog.getDistinctId() !== user.id` |
| Income mode | `setIncomeModeProperty`: fire-and-forget `posthog.ready().then(() => { if (posthog.getDistinctId() === user.id) setPersonProps({income_mode}) })`; never on anonymous; `identifyUser` no longer stamps `first_seen_at` |
| Onboarding email sign-up | `markSignUpOnce('email')` after a successful `signUp()` (`components/onboarding/plan/screens/SavePlanScreen.tsx:268-290`) |
| Every reset | `runBeforeResetHooks()` → `track('identity_reset', {cause})` → `posthog.reset()` → `afterAnalyticsReset()` (= `registerDeviceMarket()`). Cause from an in-memory note (`noteIdentityResetCause`, fresh ≤60 s), default `server_or_expired` |
| Account switch A→B (no SIGNED_OUT) | `prevSessionUserId` = user of the immediately preceding applied session; becomes `null` when `applySession(null)` runs or SIGNED_OUT is handled. Reset (cause `account_switch`) only when `prevSessionUserId != null` AND previous session not anonymous AND `next.id !== prevSessionUserId` AND `posthog.getDistinctId() === prevSessionUserId`. Tests: A→SIGNED_OUT→B = 1 reset; A→SIGNED_OUT→anonymous→B = 1; A→transient null→A = 0; anonymous→real = 0 |
| Profile sign-out | `_doSignOut(surface)`: `track('sign_out', {surface, clears_local_data: true})`; `noteIdentityResetCause('user_sign_out')`; **`void measureOfflineDiscard('sign_out')` on the line immediately before `await AsyncStorage.clear()`** (non-awaited; `getQueue`/`getDeadLetter` call `AsyncStorage.getItem` synchronously before their first await, and native AsyncStorage is FIFO [V], so the reads see pre-clear rows [I: release-device QA]). No awaited analytics read. What is cleared, the order, the alerts: unchanged |
| `AuthContext.signOut` | `sign_out{surface:'username_gate', clears_local_data:false}`, cause note |
| Account deletion | `account_deletion_result` after `delete-user` resolves and before `finalizeLocalCleanup` (`app/(tabs)/profile.tsx:509-516`); cause `account_deleted`; `void measureOfflineDiscard('account_delete')` before its `AsyncStorage.clear()` |
| Activation | unchanged code; first activation per person = `$set_once activated_at` or min timestamp of value events; `activated` documented legacy ("first value moment on this install since the last local clear") |

### D.2 Expense journey lifecycle across identity (package E1)

- `lib/expenseJourney.ts` registers a before-reset hook at module load: every open journey ends with
  `exit_via:'sign_out'` (outcome derived) BEFORE `identity_reset`/`reset()`; later `end()`s for them are no-ops.
- Launch recovery `recoverInterruptedExpenseJourneys(uid)`: waits `posthog.ready()`, requires
  `posthog.getDistinctId() === uid` (retry up to 3× at 2 s), else drops; discards stored journeys whose
  `last_activity_at` is >7 days old without emitting; skips stored journeys with `ended_at`; emits
  `expense_journey_ended{reconstructed:true}` with `track(…, {timestamp: new Date(last_activity_at)})`, outcome
  `unconfirmed` if `last_stage=saving_server`, else derived; `exit_via` `process_ended_background` /
  `process_ended_foreground`.
- Store `analytics:expense_journeys_v1` (AsyncStorage): debounced 500 ms for ordinary updates, **written immediately**
  on entering `saving_local`/`saving_server`, on AppState `background`, and in `end()` (set `ended_at` in memory, write
  the store, THEN capture). ≤10 open journeys (oldest end with `exit_via:'unknown'`). No amounts, names or dates stored.

### D.3 Reliability

- **No-op client (CORE-08):** explicit members (`debug`, `autocapture`, `capture`, `screen`, `identify`, `register`,
  `unregister`, `reset`, `setPersonProperties`, `alias`, `group`, `groupIdentify`, `optIn`, `optOut`,
  `setPersistedProperty`, `reloadFeatureFlags` → undefined; `flush`/`shutdown`/`ready` → resolved promise;
  `getDistinctId`/`getSessionId` → `''`; `getPersistedProperty`/`getFeatureFlag` → undefined; `isFeatureEnabled` →
  false; `on` → unsubscribe fn; `optedOut` true), wrapped in a `Proxy` returning a no-op for unknown members and
  `undefined` for `then`. Provider-level test with a throwing constructor.
- `screen()` wraps the SDK promise: `Promise.resolve(posthog.screen(...)).catch(() => {})`.
- Host default `host || 'https://eu.i.posthog.com'` (code constant, no env var; OWNER confirms ingest host).
- Delivery health (`lib/analyticsHealth.ts`): `posthog.on('error')` counts HTTP drops vs network errors; queue length
  via `getPersistedProperty('queue')?.length` (typeof-guarded); `analytics_delivery_issue` once per process. No SDK
  numeric config change in v1.
- Every analytics call on a product path is either a tracker method (never throws) or wrapped in
  `safeEmit(() => …)`, and placed AFTER the product's success step; a product `catch` is never the only guard.
  Fault-injection tests (E1/E2): `posthog.capture` throws, journey-store write rejects, `Crypto.randomUUID` throws →
  identical supabase insert/RPC calls, identical queue contents, no extra Alert, unchanged roundup sweep call.
- Scanner parse: `scanResponseShape(raw)` is a separate pure pass called in try/catch (default `unknown`); the
  existing `parseScanResult` is untouched (golden test over empty, non-JSON, truncated JSON, invalid rows, fenced block).

### D.4 Product defects (backlog; analytics only measures them, behaviour unchanged)

| ID | Defect | Measured by | Recommended fix |
|---|---|---|---|
| B1 | Profile sign-out / deletion `AsyncStorage.clear()` destroys unsynced queue + dead letter after `transaction_logged` fired | `offline_queue_discarded` ÷ `sign_out` | Bounded flush first; if rows remain, confirm "N expenses haven't synced"; clear user-scoped keys only, keep the queue keyed by user |
| B2 | Online QE shows "Saved" and closes before any durable write (EXP-07) | reconstructed `unconfirmed`, `last_stage saving_server` | Write-ahead: enqueue first, dequeue on success |
| B3 | Scanner save has no synchronous single-flight [I] | `expense_save_result.concurrent` | `useSingleFlight` around `handleSave` |
| B4 | Receipt date ignored | `source_date_delay` | Offer the receipt's day when not today |
| B5 | Offline queue read-modify-write without a lock (EXP-10) | `offline_record_resolved` gaps | Promise mutex |
| B6 | QE network fallback does not kick a flush | `queue_age` for `qe_net_fallback` | `void flushQueueSafe(...)` after fallback enqueue |
| B7 | Flush skipped silently when `auth.getUser()` fails | stuck `queue_age` | Use `getSession()` |
| B8 | Empty vs unparseable scan indistinguishable to users | capture `outcome` | Distinct copy |
| B9 | No client timeout on scan/statement calls | `extract_ms`, `timeout` | functions-js timeout <60 s |
| B10 | Offline sign-out clears storage, then `signOut()` fails (user stays signed in, wiped state) | `sign_out` without `identity_reset` | Sign out first (`scope:'local'` fallback), then clear |
| B11 | Profile sign-out skips RevenueCat `logOut` + notification cancel | — | Route through `AuthContext.signOut` |
| B12 | `AsyncStorage.clear()` re-arms per-install gates (PMF, first-days, rating) | `activated` re-fires | User-scoped gates |
| B13 | `check-env` lets native builds ship without PostHog token/host | — | Build gate (OWNER) |
| B14 | Trial-length `Math.ceil` over ms (DST) also drives reminders | — | `utils/calendarDays` |
| B15 | Privacy manifest/ATT library/subprocessor doc/policy wrong | — | Legal/OWNER |

### D.5 OTA safety

All changes are JS. Native modules used (`expo-updates`, `expo-file-system/legacy`, `expo-crypto`, NetInfo,
`expo-localization`, `react-native-purchases`) are in `package.json`; presence in the exact live 2.3.x iOS and Android
binaries must be confirmed before `npm run ota:prepare` (OWNER, §G). No new env vars. Gate with `npm run test:release`
and a release-device test; never bare `eas update`.

### D.6 Person deletion (PREPARED owner script, package S)

`scripts/posthog/delete-deleted-persons.mjs`, dry-run by default. A person is a candidate only if ALL hold: its
identify target (uuid v4 used as `$identify` distinct_id, person `first_seen_at` present) has no `auth.users` row;
positive deletion evidence exists (`account_deletion_result{outcome:'deleted'}` or `account_deletion_survey`); not
`is_internal`; last event ≥7 days old. Everyone else → manual-review list. Abort when the `auth.users` row count <0.9 ×
the previous run's count (stored locally), when candidates >10, or candidates >2% of identified persons. `--apply`
requires `--max=N`. Uses `POSTHOG_DELETE_API_KEY` (never loaded by read scripts). Writes an aggregate-only snapshot
(counts by reason, `$os_name`, tenure band) before deleting. Re-run weekly for late queued events.

---

## E. Feedback prompt (package F; disabled by default)

- **One mechanism.** Placement v1: a top card (`components/FeedbackPromptCard.tsx`, `FeedbackPromptHost`, mounted once
  in `app/_layout.tsx` next to `<ExpenseLoggedToast />`), absolute, `pointerEvents="box-none"`, never a `Modal` or
  `ScreenOverlay`, `ph-no-capture`. Trigger: `EXPENSE_LOGGED_EVENT` (online Quick Expense success; payload gains
  `journeyId`). Shown at **T+8 s** (after the 6 s toast and the 6.5 s review-ask slot). Offline/voice/Siri/Atlas/scan
  are not eligible in v1.
- **Question selection:** if `account.discovery` is enabled and the account has no `feedback_discovery_done_v1` nudge
  row → ask discovery (once per account lifetime; answered or "Not now" writes the row); else `expense_log.intent`.
- **Config:** `public.app_config` row `feedback_prompt_v1` (table + RLS exist; no migration). Read with a 1 h
  AsyncStorage cache + 3 s timeout; **fail closed** (missing row, error, timeout, bad shape = disabled); every field
  clamped to code floors.
  ```json
  { "enabled": false, "audience": "internal",
    "questions": { "expense_log.intent": { "enabled": true }, "account.discovery": { "enabled": true } },
    "min_account_age_hours": 72, "journey_cooldown_days": 14, "global_cooldown_days": 7, "max_asks_per_60d": 3 }
  ```
  Stages (OWNER SQL, PREPARED file `supabase/manual/feedback_prompt_v1.sql`, not a migration): 0 no row (dark) →
  1 `enabled:true, audience:'internal'` → 2 `audience:'all'`. Kill = `enabled:false`. No sampling, no holdout.
- **Eligibility (all must hold, else silently not shown):** config enabled for the question; signed-in, non-anonymous
  (`supabase.auth.getSession()`, never `getUser`); audience `internal` ⇒ `profiles.is_internal = true` (own cached read,
  fail closed); account age ≥ `min_account_age_hours`; no permanent stop (`feedback_prompt_stop_v1`); cooldowns and caps;
  no ask-exposure event in the last 30 min (bus `lastAskAt()`); no error in the last 5 min (bus `lastErrorAt()`); at
  display: AppState `active` ≥1 s, keyboard hidden, vault unlocked (`useVaultUnlocked()`), current route is a tab root,
  no busy surface (PromoBanner in countdown/expired/offer phase registers `noteBusySurface('promo_banner', true)`), no
  Undo, no new expense journey started since the trigger.
- **Hard floors (code; config can only make asks rarer):** ≤1 feedback ask per foreground session; never within 3 days
  of the previous one; never in a session that showed another ask; never after an error, while typing, during Undo, a
  purchase or a permission prompt.
- **Dismissal memory** (`@stashai:feedback_prompt_v1:<userId>`): answered → journey + global cooldown; Not now → global
  cooldown 30 days; 2 consecutive non-answers → 90 days; 3 lifetime Not now → `markNudgeSeen(uid,
  'feedback_prompt_stop_v1','dismissed')`. Both new nudge keys are **excluded from `resetAllNudges`** (Profile → App &
  security → Reset tips must never re-enable an opted-out prompt); tested.
- **UI/a11y:** equal-weight outlined chips (min 44 pt, wrap; stacked full-width at font scale ≥1.35), "Not now" quiet
  text button (never labelled "Done"), no filled button; RTL-safe (`marginStart/End`, `textAlign:'auto'`); screen reader:
  polite one-time announcement, focus not moved, header role, chip role button + hint; no auto-hide while a screen reader
  is on; sighted auto-hide 20 s → `dismissed{how:'ignored_timeout'}`; "Thanks." 1.5 s after answering; reduce motion =
  no animation. Copy via `translateUiString`, a new `constants/i18n/feedbackPromptStrings.ts` wired into
  `autoStrings.ts` (8 languages incl. Arabic), distinctive English sources only (no generic re-translation of "Other",
  "Done", "Not now" — reuse existing sources or use "Something else").
- **Reporting:** shown/answered/dismissed people and answer counts with n, response rate, labelled `[SELF]`,
  "established users only (≥72 h)"; never merged with observed counts; read only at ≥20 answers. New-user intent comes
  from the existing `onboarding_swipe_answered`.

---

## F. Metric definitions and dashboards

Base definitions are `design/metrics.md`; the following **replaces or amends** it. Sections not listed are deferred.

### F.1 Kept from metrics.md (with amendments)

| metrics.md § | Status in v1 |
|---|---|
| §0.1 ten rules, §0.3 statuses, minimum sizes | kept; the PROD rule is F.2 |
| §1.1 units/populations, POP labels | kept |
| §1.2 classification v2 R1–R8 + `V2_TASKS` CTE | kept, read-only SQL, no migration; the "PostHog-only sensitivity column" is **deleted** (DB is the only source for non-expense tasks in v1) |
| §1.3 cadence, §1.4 M0 WMTU new/retained/reactivated/churned | kept; **no v1/v2 dual-run** (recompute once); WMTU built from a (week × market) calendar so weeks with churners and 0 active users still print; `churned` printed only when `week_complete` |
| §1.5 S1 (A2.v2) | kept, but cohorts = **calendar-month sign-up cohorts** + rolling pooled 4-cohort figure with n/d and Wilson interval; weekly cohort rows are counts only; only cohorts whose window closed |
| §1.5 S2 install level, S3, S6, S7c, S8 | replaced by F.3/F.4; S2 account level kept |
| §1.5 S4, S5a/b/c | kept (S5a monthly cohorts) |
| §1.6.2 successful expense recording | replaced by F.3 durability |
| §2.1–2.5 time bases, active day, heatmaps, weekday/weekend | kept with F.3 timing split; L1 resolution only until users ≥100 |
| §2.6 habit segments, §2.9 payday, §3.x feature framework, §6.6 10k/100k scenarios | deferred |
| §5 corrections | only C1, C2, C3 (write safety), C6, C7 (paid vs trial), C11, C17; every other legacy tile gets only the description prefix `LEGACY since <date>: <reason>` |
| §6.1 analysis rules | kept; rule 9 amended (F.5) |
| §6.4 brief template, §6.5 founder weekly page | kept (field 8 amended, F.5) |

### F.2 Shared HogQL predicates (`scripts/posthog/lib.cjs`)

`APP` `properties.$lib = 'posthog-react-native'`; `REAL` not `is_internal`; `SIGNED_IN` person has `first_seen_at`;
`POP` internal / signed_in / anonymous_unlabelled; **`V2`** `ifNull(toInt(properties.analytics_schema),0) >= 2`;
**`PROD_V2`** `toString(properties.app_environment) = 'production' AND coalesce(toString(properties.$is_emulator),'false') != 'true'`;
**`PROD_ANY`** (legacy tiles) `coalesce(nullIf(toString(properties.app_environment),''),'pre_v2') IN ('production','pre_v2') AND coalesce(toString(properties.$is_emulator),'false') != 'true'`;
`LT` `addMinutes(toTimeZone(timestamp,'UTC'), toInt(properties.utc_offset_min))`; `CLOCK_OK` as metrics.md;
`RC_PROD` server billing truth. Canonical charts = `APP AND REAL AND V2 AND PROD_V2`. A jest test fails if any
`properties.<name>` referenced in `lib.cjs`, `launchQueries.cjs`, the new query builders or scorecard `*.hogql` is not in
`docs/analytics/catalogue.json` or the frozen `scripts/posthog/legacyPropertyKeys.json`.

### F.3 Expense journey metrics (PostHog, canonical)

- **Journey fold:** journeys started ≥24 h ago; terminal = first `expense_journey_ended` per `journey_id` preferring
  `reconstructed != true`, then earliest `timestamp`; none → `abandoned_unreported` (furthest stage from its capture and
  save events). Completion and abandonment comparisons use `start_kind = 'user_open'` only; backfill is reported as offer
  acceptance (accepted ÷ offered), Atlas as save success only.
- **Durability:** `durable` = terminal ∈ {saved, partially_saved} AND (`persistence = server_confirmed` OR every
  `offline_record_resolved` for that `journey_id` has final state (argMax timestamp per `qk`) ∈ {synced,
  already_on_server} within 7 days AND their count ≥ `items_queued`); `pending` = queued, unresolved, <7 days; `lost` =
  any final `parked`/`removed_by_user`, or unresolved at 7 days. Discards (`offline_queue_discarded`) are counted per
  sign-out, not joined to journeys.
- **Headline completion (user-weighted):** people with ≥1 durable journey ÷ people with ≥1 matured `user_open`
  journey; `pending` as its own column; flow-weighted figure is a secondary column next to the top person's share.
- **Assisted → typed fallback:** people whose `screenshot_scan`/`receipt_scan`/`voice_dictation` attempt ended
  error/empty/unparseable/cancelled, or who excluded rows, and then made a typed save — in-journey (`methods_path`) or
  the next journey within 30 min (`prev_*` fields); split by capture outcome and `error_code`; weighted by people.
- **Time to log:** median of per-person median `form_ms` (typed) and `active_ms` by `final_input_method`.
- **Timing:** journey starts (user_open), local day-part × weekday/weekend, user-normalised; **reminder-initiated** =
  `entry_point = push_quick_add` or a `notification_opened` ≤60 min before the start; else **self-initiated**; any
  reminder-timing decision reads only the self-initiated, expense-only, user-normalised view with counts. DB companion:
  `timing_v2.sql` splits DB expense tasks into "±60 min of the user's own `profiles.logging_reminder_minutes`" vs other,
  and excludes `balance_check_in` from the expense view (both reminders default to 20:30 [V]).
- **Logging delay:** unit = saved journey, `log_delay` (newest), by `final_input_method`, user-normalised. No row sums.
- **Reactivation trigger:** `entry_point` of the first expense journey after a ≥7 local-day gap, user-weighted.
- **Windows:** read PostHog week W−1 as `provisional` and re-read W−2 as final; failures/recoveries only when their
  window closed (`< now() − 24 h`); gate→paid only for gates `< now() − 7 days`.

### F.4 Measurement health

- **Coverage (S8a):** signed-in weekly active persons (non-resumed `$screen` or non-`$`, non-`Application *` events)
  sending `analytics_schema >= 2` ÷ all, per OS (`coalesce($os_name, if(toInt($app_build) >= 100, 'iOS', 'Android'))`
  [I: CORE-01 build-number ranges]) and per `ota_update_id`.
- **Population & environment:** persons/events by POP × `app_environment` × `$is_emulator`; persons with
  `analytics_delivery_issue`.
- **Reconciliation (S8b):** reported only after cutover: PostHog people with a durable `server_confirmed` expense journey
  vs DB accounts with expense-family strict-v2 tasks, same week (aggregates, printed side by side; no row-level join).
- **Privacy guard (D7.9 replaced):** generated from `catalogue.json` (canonical allowlist + legacy event keys +
  exemptions): flag only keys outside that set, numeric values on keys not typed int/band, and non-UUID strings >40
  chars on keys not typed `local_id`.

### F.5 Did it help (rule 9 amended)

The bundle split (`ota_update_id`, new vs old concurrently) is used **only** for journey-conditional metrics
(completion, `form_ms`, error rate, fallback rate per started `user_open` journey). Retention, return and WMTU effects are
read by calendar before/after (≥2 complete local weeks each side) or difference-in-differences against the platform or
market that did not get the OTA (`fallbackToCacheTimeout: 0` means a new bundle runs only from the second cold start, so
new-bundle users are selected for opening the app). Brief template field 8 states this.

### F.6 Deliverables (package D; ≤12 PostHog charts)

**Dashboard "Stash v2 · Expense journeys"** (9): J1 completion by `entry_point` (user-weighted, F.3); J2 outcome fold
by `surface` × `final_input_method`; J3 failures by `error_code` (capture + save); J4 assisted→typed fallback; J5
offline durability + discards per sign-out; J6 time to log; J7 when (local time, self vs reminder); J8 logging delay;
J9 reactivation trigger.
**Dashboard "Stash v2 · Measurement health"** (3): H1 coverage per OS + `ota_update_id`; H2 population/environment +
delivery issues + PostHog-side durable-journey people; H3 privacy guard.
**Weekly founder page** (`render.ts`): DB `weekly_money_task_users_v2.sql`, `activation_v2.sql`,
`value_retention_v2.sql`, `timing_v2.sql`; HogQL slices `expense_journeys_v2.hogql`, `measurement_coverage_v2.hogql`;
RevenueCat from the OWNER export; metrics.md §6.5 template.
**Script safety:** C1 (pure `parseSetupArgs`, no default write), C2 (project filters only with `--project-filters`), C3
(managed marker), C6/C7, C11, C17 (availability from `scripts/posthog/featureAvailability.json`).
**Reference reducers:** `scripts/posthog/expenseMetrics.cjs` implements F.3 folds in plain JS and is tested on fixture
streams (reconstructed+real end, parked→restored→synced via `res_n`, concurrent save, abandoned_unreported, heavy-user
weighting, closed windows).

### F.7 Volume (real per-journey counts, custom events excluding taps)

Typed online save: `log_sheet_opened`, `expense_journey_started`, `transaction_logged`, `expense_journey_ended` (4;
+`activated` once, +`quick_expense_category_suggested` sometimes; `expense_save_result` only on failure). Offline typed:
the same 4 + later `offline_record_resolved` (5). Screenshot scan of N rows: started + `expense_capture_result` + ended +
N × `transaction_logged` (+`expense_save_result` on failure). Backfill: started + ended + `statement_backfill_accepted`.

---

## G. OWNER actions (separate from local work; nothing here is done by any package)

1. Review/approve this design, classification v2 (R1–R8), WMTU v2 headline, A2.v2 monthly cohorts, the cutover rule.
2. Before any OTA: confirm `expo-updates`, `expo-file-system/legacy`, `expo-crypto` are in the live 2.3.x iOS and
   Android binaries; run `npm run test:release`; check the served-manifest ancestry rule; `npm run ota:prepare` /
   `ota:publish` only (never bare `eas update`); release-device QA (G.1).
3. PostHog: after D lands, `node scripts/posthog/setup.mjs --dry-run`, then `--apply`; decide separately on
   `--apply --project-filters`; add `app_environment = production AND $is_emulator != true` to the project's test-account
   filter.
4. PostHog GeoIP: ingestion property filter dropping `$geoip_city_name`, `$geoip_postal_code`, `$geoip_latitude`,
   `$geoip_longitude` (+ `$initial_*`), keep country; update `PRIVACY_POLICY.md`. Fallback (OTA) `disableGeoip: true`.
5. Historic sensitive values already in PostHog (invite codes, merchants, exact amounts, survey text, testIDs): leave or
   delete (data-management request); no client change can fix them.
6. Deploy the prepared `atlas-checkin` change (confirm whether the function/cron is live first).
7. Feedback prompt: run `supabase/manual/feedback_prompt_v1.sql` stage by stage with the service role (0 → 1 internal →
   2 all) after device QA (iOS/Android, VoiceOver/TalkBack, Arabic, large text); kill = `enabled:false`.
8. Person deletion: create `POSTHOG_DELETE_API_KEY` (person-write scope), run the script weekly as dry-run, then
   `--apply --max=N`; confirm PostHog persons-API parameters first.
9. Decide analytics opt-out (Profile → Privacy switch) with legal review; decide whether server billing events respect it.
10. Legal: subprocessors doc (raw uuid, no Sentry user), iOS privacy manifest/ATT, policy deletion promise and GeoIP.
11. Supply `revenue.json` (RevenueCat) and `store_downloads.json` weekly; flag the App Review demo account internal
    (`mark-internal.mjs` dry-run then `--apply`).
12. Backlog decisions B1–B15 (D.4), notably B1 (sign-out data loss) and B2 (optimistic QE save).
13. Confirm the PostHog ingest host (EU) and B13 build gate.

### G.1 Release-device QA checklist (OWNER, PostHog Live events on an internal device)

| Check | Expected |
|---|---|
| `$os_name` / `$os_version` / `$is_emulator` | present; `false` on a phone, `true` on a simulator |
| `ota_update_id` / `app_environment` / `analytics_schema` | the published update id / `production` / `2` |
| `local_hour` / `utc_offset_min` | match the phone clock / 60 in BST, 0 after 25 Oct |
| `elements_chain` | no `attr__testID` |
| Lifecycle | `Application Opened/Installed/Updated` still arrive with `$app_version` |
| `goal_reserve_notice` | bands + `currency_iso` only |
| Profile sign-out with 1 queued + 1 parked expense | `offline_queue_discarded{pending_band:'1', parked_band:'1', read_ok:true}` then `sign_out{surface:'profile'}` then `identity_reset{cause:'user_sign_out'}` (the only real check of the AsyncStorage FIFO assumption) |
| QE typed save online | `log_sheet_opened` → `expense_journey_started` → `transaction_logged{journey_id,direction,currency_iso,persistence}` → `expense_journey_ended{saved}` |
| Scan bank app | one journey, `surfaces_path quick_expense>scanner`, N × `transaction_logged`, one ended |
| Feedback prompt | not shown while the config row is absent |

---

## H. Cross-package API contracts (verbatim in every spec that uses them)

### H.1 CONTRACT-P0 (lib/analyticsPolicy.ts, lib/analyticsBus.ts, lib/analyticsCatalogue.ts — owned by P0)

```ts
// lib/analyticsPolicy.ts — pure; imports only utils/calendarDays
export type CountBand = '0' | '1' | '2-5' | '6-20' | '21+';
export function countBand(n: number): CountBand;              // NaN/negative -> '0'
export type AmountBand = '0' | '<10' | '10-50' | '50-100' | '100-500' | '500+';
export function amountBand(n: number): AmountBand;            // abs value; identical to lib/analytics.ts today
export function currencyIso(codeOrSymbol: string | null | undefined): string | undefined; // '£'->'GBP','$'->'USD','€'->'EUR','₦'->'NGN', /^[A-Za-z]{3}$/ -> upper; else undefined
export type LogDelay = 'same_day' | '1d' | '2_7d' | '8_30d' | '31d_plus' | 'future' | 'unknown';
export function logDelayBucket(expenseDayKey: string | null | undefined, now?: Date): LogDelay; // dayKey 'YYYY-MM-DD'
export type QueueAge = 'lt_1m' | '1_10m' | '10_60m' | '1_6h' | '6_24h' | '1_7d' | '7d_plus' | 'unknown';
export function queueAgeBucket(ms: number | null | undefined): QueueAge;
export const ERROR_CODES: readonly [...generic, ...expenseDomain]; export type ErrorCode = typeof ERROR_CODES[number];
export function errorCode(err: unknown): { error_code: ErrorCode; error_status?: number };
export function purchaseErrorCode(rcCode: unknown): ErrorCode;
export function isUuid(v: unknown): v is string;
export function sanitizeProps(event: string, props: Record<string, unknown> | undefined): { props: Record<string, unknown>; edits: number };
export function safeEmit(fn: () => void): void;               // try { fn() } catch { record violation 'emit_threw' }
export type PolicyViolation = { event: string; key: string; rule: string };
export function recordPolicyViolation(v: PolicyViolation): void;
export function getPolicyViolations(): readonly PolicyViolation[];
export function resetPolicyViolations(): void;

// lib/analyticsBus.ts — pure, in-memory, no imports
export type NetState = 'online' | 'offline' | 'unknown';
export function noteNetworkState(isOnline: boolean | null | undefined): void;
export function getNetworkState(): NetState;
export const ASK_EXPOSURE_EVENTS: readonly string[];   // review_prompt_requested, pmf_survey_shown, notif_preprompt_shown, paywall_viewed, pro_welcome_shown, feature_tour_shown, whats_new_shown, weekly_sts_intro_shown, retention_save_shown, atlas_memory_prompt_shown, coach_style_prompt_shown, roast_prompt_shown, promo_offer_shown, scan_subscription_prompt_shown, checkin_gate_shown, signup_prompt_viewed, scan_gift_shown, onboarding_offer
export function noteAnalyticsEvent(event: string, props: Readonly<Record<string, unknown>>): void; // called by track(); never throws
export function subscribeAnalyticsEvents(fn: (event: string, props: Readonly<Record<string, unknown>>) => void): () => void;
export function lastAskAt(): number | null;            // ms epoch of the last ASK_EXPOSURE_EVENTS event
export function lastErrorAt(): number | null;          // last event with an error_code prop or a name ending _failed/_error
export function noteBusySurface(name: string, visible: boolean): void;
export function isAnyBusySurfaceVisible(): boolean;
export function registerBeforeResetHook(fn: () => void): () => void;
export function runBeforeResetHooks(): void;           // each hook in its own try/catch
export function __resetAnalyticsBusForTests(): void;

// lib/analyticsCatalogue.ts
export const ANALYTICS_SCHEMA = 2;
export type CanonicalEventName = keyof typeof CANONICAL_EVENTS;
export const CANONICAL_EVENTS: { readonly [name: string]: CanonicalSpec };  // exactly final_design.md §A.2/A.3
export const LEGACY_EVENTS: readonly string[];          // frozen list of names in source at f1dcad5b
export function isCanonicalEvent(name: string): boolean;
export function validateCanonical(event: string, props: Record<string, unknown> | undefined): { props: Record<string, unknown>; edits: number }; // records 'canonical_*' violations
// Value-domain constants (`as const`, values exactly §A.1) and their types (`typeof X[number]`):
// SURFACES->ExpenseSurface, ENTRY_POINTS->EntryPoint, START_KINDS->StartKind, INPUT_METHODS->InputMethod,
// STAGES->Stage, JOURNEY_OUTCOMES->JourneyOutcome, SAVE_OUTCOMES->SaveOutcome, CAPTURE_OUTCOMES->CaptureOutcome,
// CANCEL_POINTS->CancelPoint, BLOCK_REASONS->BlockReason, EXIT_VIA->ExitVia, CORRECTED_FIELDS->CorrectedField,
// QUEUE_ORIGINS->QueueOrigin (7 values incl. 'legacy_unknown'), FLUSH_TRIGGERS->FlushTrigger,
// RESOLUTIONS->Resolution, FEEDBACK_JOURNEYS->FeedbackJourney, FEEDBACK_QUESTIONS->FeedbackQuestion,
// INTENT_ANSWERS->IntentAnswer, DISCOVERY_ANSWERS->DiscoveryAnswer, DISMISS_HOW->DismissHow.
// ERROR_CODES / ErrorCode live in lib/analyticsPolicy.ts (values exactly §A.1, generic then expense domain).
```

### H.2 CONTRACT-P (lib/analytics.ts — owned by P)

```ts
export type AnalyticsProps = Record<string, unknown>;
export function track(event: string, properties?: AnalyticsProps, options?: { timestamp?: Date }): void; // never throws
export function emit<E extends CanonicalEventName>(event: E, properties: AnalyticsProps, options?: { timestamp?: Date }): void; // = track
export { amountBand } from './analyticsPolicy';
export interface ExpenseLegacyExtras {
  journey_id?: string;
  direction?: 'expense' | 'income';
  currency_iso?: string | null;      // passed through currencyIso(); omitted when undefined
  persistence?: 'server_confirmed' | 'local_queued';
}
Analytics.transactionLogged(props: { category; amount; currency?; surface?; entry?; named?; backdated? }, extras?: ExpenseLegacyExtras): void; // category clamped to CATEGORY_NAMES else 'Other'
Analytics.logSheetOpened(props: { entry: LogSheetEntry }, extras?: { journey_id?: string }): void;
Analytics.transactionLogUndone(props: { entry: LogSheetEntry }, extras?: { journey_id?: string }): void;
Analytics.expenseReceiptScanned(p: { surface: 'quick_expense' | 'log_sheet' }, extras?: { journey_id?: string }): void;
Analytics.balanceCheckInSaved(props: { direction: 'down' | 'up' | 'same'; source: CheckInSource }, extras?: { difference_band?: AmountBand; currency_iso?: string | null; queue_flushed_first?: boolean }): void;
// Extras are spread after the legacy props; keys with undefined values are not sent.
```

### H.3 CONTRACT-E1 (lib/expenseJourney.ts, lib/offlineQueue.ts, lib/expenseLoggedEvents.ts, lib/quickExpenseEvents.ts — owned by E1)

```ts
// lib/expenseJourney.ts — every export is synchronous for the caller and never throws
export function beginExpenseJourney(o: {
  surface: ExpenseSurface; startKind: StartKind; userId: string | null;
  entryPoint?: EntryPoint;            // omitted -> consumes noteExpenseEntryPoint (TTL 15 s) else 'unknown'
  legacyEntry?: LogSheetEntry; prefillKind?: 'none' | 'whisper' | 'plan_checkin' | 'other';
  host?: 'route' | 'dashboard_modal'; scanAccess?: 'pro' | 'free_left' | 'locked' | 'unknown';
  deferStart?: boolean;               // true -> mint/continue but do not emit started until handle.start()
}): JourneyHandle;                    // a fresh hand-off (TTL 15 s) to this surface CONTINUES that journey (no started event)
export function noteExpenseEntryPoint(ep: EntryPoint): void;
export function handoffExpenseJourney(h: JourneyHandle, to: ExpenseSurface): void;
export interface JourneyHandle {
  readonly id: string; readonly surface: ExpenseSurface;
  start(): void;                      // emits expense_journey_started once; no-op if continued or already started
  stage(s: Stage): void;              // immediate store write for saving_local/saving_server
  suspended(): void; dirty(p: { hadAmount: boolean; hadName: boolean }): void;
  beginAttempt(method: InputMethod, o?: { isFallback?: boolean; fallbackFrom?: InputMethod }): AttemptHandle;
  currentAttempt(): AttemptHandle | null;
  end(o?: { outcome?: JourneyOutcome; exitVia?: ExitVia; switchedTo?: 'add_money' | 'statement_import' | 'other' }): void; // idempotent
  isEnded(): boolean;
}
export interface AttemptHandle {
  readonly index: number; readonly method: InputMethod;
  captureResult(p: CaptureResultInput): void;   // emits expense_capture_result (assisted methods only)
  beginSave(): SaveTry;                          // concurrent = another save of this journey is in flight
}
export interface SaveTry { readonly n: number; readonly concurrent: boolean; result(p: SaveResultInput): void; }
export interface CaptureResultInput {
  outcome: 'rows' | 'empty' | 'unparseable' | 'cancelled' | 'blocked' | 'error';
  errorCode?: ErrorCode; errorStatus?: number; cancelPoint?: CancelPoint;
  imageSource?: 'library' | 'camera' | 'none' | 'unknown'; imageCount?: number;
  resultCount?: number; duplicateCount?: number; lowConfCount?: number; droppedInvalid?: number;
  responseShape?: 'empty_text' | 'unparseable' | 'no_list' | 'list' | 'unknown';
  foreignCurrency?: boolean; sourceDateDelay?: LogDelay; extractMs?: number; afterJourneyEnd?: boolean;
}
export interface SaveResultInput {
  outcome: 'server_confirmed' | 'local_queued' | 'mixed' | 'partial' | 'duplicates_only' | 'failed' | 'blocked' | 'cancelled' | 'unconfirmed';
  blockReason?: BlockReason; errorCode?: ErrorCode; errorStatus?: number; cancelPoint?: 'reconcile';
  items?: { saved?: number; queued?: number; notSaved?: number; duplicate?: number };
  balanceUpdateFailed?: boolean; netFallback?: boolean;
  logDelayNewest?: LogDelay; logDelayOldest?: LogDelay; formMs?: number;
  correctedFields?: CorrectedField[]; rowsExcluded?: number; duplicatesIncluded?: number;
  categoryChoice?: 'user' | 'auto' | 'prefill'; named?: boolean;
  prefillKind?: 'none' | 'receipt' | 'recent_chip' | 'whisper' | 'plan_checkin' | 'other';
  directionMix?: 'expense' | 'income' | 'mixed';
}   // durable outcomes fold into the journey (no event unless concurrent); others emit expense_save_result
export function classifyExpenseError(err: unknown, domain?: ErrorCode): { error_code: ErrorCode; error_status?: number };
export function recoverInterruptedExpenseJourneys(uid: string): Promise<void>;
export function __resetExpenseJourneysForTests(): void;

// lib/offlineQueue.ts additions (QueueOrigin, FlushTrigger, InputMethod are the P0 catalogue types)
// OfflineTransaction gains: analytics?: { qk: string; jid?: string; origin: Exclude<QueueOrigin, 'legacy_unknown'>; input_method?: InputMethod; res_n?: number }
// flushQueue / flushQueueSafe opts gain: trigger?: FlushTrigger
export function measureOfflineDiscard(reason: 'sign_out' | 'account_delete'): void; // starts getQueue()/getDeadLetter() synchronously; emits when resolved; never awaited, never throws

// lib/expenseLoggedEvents.ts: ExpenseLoggedEvent gains `journeyId?: string`
// lib/quickExpenseEvents.ts: QuickExpenseOpenOptions gains `entryPoint?: EntryPoint`
```

### H.4 CONTRACT-F (components/FeedbackPromptCard.tsx — owned by F)

```ts
export function FeedbackPromptHost(): React.ReactElement | null;  // mount once at the root, next to <ExpenseLoggedToast />; renders null when nothing to show
```

---

## I. Work packages (strictly disjoint file ownership; see the StructuredOutput for full specs)

| ID | Title | Depends on | Notes |
|---|---|---|---|
| P0 | Analytics foundations (pure): policy, bus, catalogue, feature registry | — | Runs first; small and pure; everything else imports it |
| P | Platform runtime: track pipeline, posthog client/context/health, identity, privacy call sites, jest violation gate | P0 | Soft compile deps on E1 (`measureOfflineDiscard`, `noteExpenseEntryPoint`) |
| E1 | Expense journey tracker + QE/voice/Siri/Atlas/offline/edit-delete/check-in instrumentation, root layout + Home entry points | P0 | Soft compile deps on P (builder extras) and F (`FeedbackPromptHost` mount) |
| E2 | Scanner, receipt and statement-backfill instrumentation | P0, E1 | Soft compile dep on P (builder extras) |
| D | Dashboards, scorecard SQL/HogQL, reference reducers, setup.mjs safety | P0 | Reads `docs/analytics/catalogue.json` |
| F | Feedback prompt (dark): config, eligibility, card, i18n, nudge keys, PromoBanner busy flag | P0 | Soft compile dep on E1 (`journeyId` payload) |
| S | Prepared server/owner files: atlas-checkin capture, feedback config SQL, person-deletion script | — | Nothing deployed |

Assembled, self-contained specs (contract blocks byte-identical across packages; ownership checked disjoint):
`(session work-package specs, not kept)` (source: `specs/*.md`, `specs/meta.json`, `specs/build.cjs`).

Integration gate (lead, after all packages): `npx tsc --noEmit` (0 errors), full `npx jest` (all suites green, including
the canonical-violation `afterEach`), `git diff package.json` empty, then OWNER release steps (§G).

---

## J. Review items not applied as written (with reason)

1. **Keep `money_task_completed` for DB-invisible tasks** (privacy blocker, partial): not shipped in v1 — no emitter or
   owner exists (analyst blocker); the DB stays the only source for non-expense tasks; a later catalogue version may add it.
2. **Feedback `journey` enum with `scan_done` / `purpose` v1** (privacy major, partial): the single platform mechanism is
   adopted; the scanner done-step placement is deferred (design principles: that step already has a primary action and
   secondary actions; ~1 account/month), so `scan_done_purpose` codes are not in v1.
3. **"Move the discovery question to a later catalogue version"** (privacy major): rejected in favour of the analyst's
   `account.discovery` v1 — "how users discover Stash" has no other answerable source; it uses the same single,
   disabled-by-default mechanism, once per account.
4. **Global jest `afterEach` failing on ANY violation** (privacy major, narrowed): fails on `canonical_*` violations
   only. Legacy-sanitiser edits can be tripped by existing suites that no package owns, and no package may edit unowned
   files; legacy leaks are covered by the static guard and the two-value poison test.
5. **Per-band batch row counts (`rows_same_day`…)** (privacy major): rejected for the analyst's journey-unit
   `log_delay`/`log_delay_oldest`; the row-summing D3.3 query is deleted.
6. **Rename `flow_version` → `expense_flow_v`** (privacy major): moot — `flow_version` deleted (analyst); Q7 uses
   `ota_update_id`.
7. **Scanner `row_index` from reviewed-list position** (privacy major): moot — `row_index` and `event_key` are not
   sent; `transaction_logged` fires once per inserted row (`handledIds` already prevents re-emission).
8. **`offline_queue_flushed` only-with-progress + hourly aggregate** (privacy minor): moot — event deleted (analyst).
9. **Resolution key `${qk}:res:${res_n}`** (privacy major, partial): `res_n` is sent as a property; no `event_key`
   (privacy minor + analyst); final state = argMax(timestamp) per `qk`.
10. **`optOutGate` fail-closed** (privacy minor, deferred): there is no opt-out code in v1 (OWNER/legal decision); the
    `policyBackstop` half is applied, and the rule is recorded for when opt-out ships.
11. **"Throw only when `JEST_WORKER_ID`"** (analyst minor): superseded by the privacy major item — never throw in any
    runtime; the violations sink + jest gate replace it.
12. **`ota_runtime_version` in the PROD/context list** (privacy blocker text): dropped per analyst minor (equals
    `$app_version` under the appVersion runtime policy).
13. **S8b DB side over v2 senders' ids**: the review's alternative is used — S8b is reported only after cutover, as
    side-by-side aggregates, avoiding a row-level identity join.
14. **Atlas legacy planned-expense journey** (expense contract §5.6): dropped from v1 scope (smallest system; low
    volume); its legacy `transaction_logged` is unchanged.
