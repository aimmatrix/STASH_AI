# 07 · Feature matrix: what each feature can tell us

> **Status, 12 Oct 2026.** The new measurement is **implemented in this branch** (`feat/behaviour-intelligence-2026-10`,
> worktree `STASH_AI-behaviour-intel`) and tested locally only: not committed, not deployed, no OTA. **It collects data
> only after an OTA/build reaches users.** No PostHog setting or dashboard, Supabase object or edge function has been
> changed. The prepared dashboards, feedback prompt and server change each need your own apply/deploy step. The
> "after this branch" notes were re-checked against the final code on 12 Oct; where the code differs from
> `final_design.md`, they follow the code.

**What this is.** For each feature people can reach in Stash: who can use it, what we record at each step from
"could use it" to "did it again", what this branch changes, how often the feature is naturally used, where the
feature registry books it wrongly, and which conclusions the data cannot support. For the numbers themselves, see
`04-baseline-2026-10-11.md`. For privacy and identity, see `03-privacy-identity-data-quality.md`.

**Code references** are repo-relative `path:line` at origin/main `f1dcad5b` (the branch base). Branch edits may move
them; re-find them by the code.

**Labels**

| Label | Meaning |
|---|---|
| **[OBS]** | Observed: a live number, or a code fact with a `path:line` |
| **[SELF]** | Self-reported: what a person told us (survey or swipe answers) |
| **[HYP]** | Hypothesis: my reading or a proposal. Check before acting |

**Live numbers.** "PH 30d" = PostHog HogQL, pulled 2026-10-11 about 17:00 UTC, last 30 days, persons not flagged
internal, written `events / persons`. "PH 90d" is the same over 90 days. "DB" = Supabase SELECT-only SQL on
2026-10-11, real accounts (not internal, not anonymous). A PostHog person is an install that merges into an account
at sign-in. It is not an account. "Not internal" still includes anonymous devices and store-review devices. Below 20
people, read counts, not rates.

**Three kinds of zero. Never mix them.**
- **Missing data**: we do not record it, so a zero means nothing.
- **No observed use**: we record it, and nobody did it in the window.
- **Feature unavailable**: people cannot reach it (flag off, wrong platform, old build, no entry point).

---

## Read this first

- **No feature can be judged on reach today.** Almost nothing records who *could* use a feature: no Pro state, flag,
  Home variant or quota is a person or super property. Only two Atlas events carry `is_pro`, and the Focused Home
  variant can only be derived from `$app_version` (GATE-1). Today's reach dashboards also count screen views, app
  resumes and "shown" events as use (DASH-1, D04). [OBS]
- **Many zeros mean "feature unavailable", not "no use".** Challenges have no entry point. Connected banks are
  switched off. Voice expense needs an iPhone on the newest build, and only internal use has been seen. Android has
  no push tokens at all. Focused Home slots exist only on 2.3.3+ binaries. Atlas check-in pushes have never arrived in
  PostHog in 90 days. [OBS]
- **Several features have no completion event at all**: setting a budget, the statement-import "apply" step,
  shopping lists, net worth, joining a group goal, goals created from Atlas, and almost every edit or delete
  (expenses included: only the toast Undo is recorded). In PostHog these are missing data. [OBS]
- **Several completion events mean less than their names.** `atlas_message_sent` means a reply arrived.
  `solon_call_started` means the call screen opened. `onboarding_completed` means the plan-save call returned.
  `referral_redeemed` means "linked". `subscription_started` includes trials, and showed 0 events in 90 days although
  4 real accounts gained a Pro subscription marker in that time (paid or trial; critic §3.4). [OBS]
- **This branch rebuilds expense-logging measurement end to end** for the main input methods (typed, receipt,
  screenshot, voice, Siri text, Atlas cards, statement backfill): failures, offline durability, edits and deletes. It
  also adds OS, OTA bundle and environment to every event, and local time to custom events and screen views. It adds
  no ladder for other features, and it does not fix the registry mis-bookings in §6.
- **Make no removal decision from reach.** Low reach can be low eligibility, low discovery or a mis-booked registry
  rule. §7 says how to tell them apart.

---

## 1. The ladder

| Step | Means | Never counts as this step |
|---|---|---|
| **Eligible** | Could use it: platform, build, flag, Pro or quota, required data, feature exists | People the feature cannot reach |
| **Exposed** | Saw an entry point while the screen was visible | Impressions fired from a hidden tab |
| **Opened** | Opened the feature | App resumes, redirects, "feature unavailable" landings |
| **Started** | First real input or action | Opening alone |
| **Completed** | The feature's value step, saved where saving applies | Taps, "shown" events |
| **Repeated** | Completed in at least 2 of the last 4 periods of the feature's own cadence | Two completions in one period |

This is the design's ladder (`design/metrics.md` §3.1). The ladder dashboard and the registry `kinds` it needs are
**deferred out of v1** (`final_design.md` §0). After this branch you still read it by hand from the events below.

**Codes in the matrix:** **Y** an event that means this step · **P** a proxy with known errors · **N** nothing
recorded · **D** only the database can tell · **–** does not apply.

---

## 2. Facts that apply to every row

**Eligibility is not recorded.** `FeatureUnavailable` emits no event, and a gated route still sends a `$screen`
stamped with the gated feature (`components/FeatureUnavailable.tsx:17-48`, GATE-1). No `is_pro`, flag, Home variant
or quota is a person or super property. App code makes no PostHog feature-flag calls; the only `getFeatureFlag` /
`isFeatureEnabled` are stubs in the no-op fallback client (`lib/posthog.ts:49-51`). The one region gate is the UK tax
card, which is off anyway; `market` (person, after sign-in) and `market_device` (super property) let you split by
market (`lib/analyticsTraits.ts:86-125`). Notification permission is the one eligibility person property
(`notification_state`). [OBS]
- *After this branch (prepared):* every event carries `$os_name`, `$os_version`, `$is_emulator`, `ota_update_id`,
  `app_environment` and `analytics_schema` (`final_design.md` §B.1). Platform and build gates become countable. Pro
  state (`entitlement_state`) and Home variant (`home_variant`) are deferred.

**Today's dashboards count exposure as use.** Feature reach maps every `$screen` (including `resumed:true`) and 70 of
the 310 registry events whose names end `_shown/_viewed/_opened/_offered` to features (`scripts/posthog/lib.cjs:150-159`).
The base filter lets `Application *` lifecycle and server events in (`lib.cjs:133-135`). Its 30-day "active users"
denominator was 275 persons, 72 of them web Lab visitors [OBS PH 30d]. The 29 Sep digest printed "Remove: pots / tax
/ debt_help / complaints" from reach alone (`docs/insights/digest-2026-09-29.md:41-44`).
- *After this branch (prepared):* when you run `setup.mjs --apply`, old tiles get a `LEGACY` description and the
  "Unmapped events" tile counts app events only, with server and web events in their own tile (C11). The digest
  rules change when you next run the digest from this code: it prints "Low reach (not a removal signal)", marks
  switched-off features `unavailable` (from the new `scripts/posthog/featureAvailability.json`: tax, complaints,
  credit health, debt help, summer challenge, bank linking, giveaway), and tags small samples using the feature's own
  user count. That file does not mark challenges off (they share the live `friends_challenges` entry), and it has
  no entry for voice on Android or Android push, so read those by hand. The
  exposed/opened/used split of reach (C4) is not in v1.

**Hidden tabs can fire impressions.** Home and Chat stay mounted after their first visit. `roast_prompt_shown`,
`coach_style_prompt_shown`, `notif_preprompt_shown`, `pmf_survey_shown`, `home_slot_shown` and most Home card
impressions are not tied to the screen being visible (EXPO-1) [OBS], so they can fire while another screen is in
front [HYP: not yet seen on a device]. Unchanged by this branch.

**An event exists only for people whose app sends it.** `screen_time` reaches 1 of 85 persons on the 2.2.6 binary
but 16 of 17 on 2.3.3 [OBS PH 30d]. `$app_version` is the native binary, not the JS bundle, so today you cannot tell
which bundle someone ran.
- *After this branch:* `ota_update_id` is on every event. v2 charts count only people sending `analytics_schema >= 2`
  and switch over, per OS, once ≥80% of signed-in weekly active people send it (`final_design.md` §A.6).

**Feature and instrumentation age.** These events were first seen between 27 Sep and 10 Oct, so short history is
not decline [OBS PH 90d, first seen, any person]: `log_sheet_opened`, `balance_checkin_*`, `first_home_visit`
(27 Sep); `notification_opened` (28 Sep); `screen_time` (30 Sep); `onboarding_swipe_answered`, `onboarding_drop_off`
(3 Oct); `logging_reminder_set` (4 Oct); `weekly_sts_intro_shown` (6 Oct); `onboarding_offer`, `scan_gift_shown`,
`home_slot_shown` (8 Oct); `attribution_recorded` (10 Oct). Server billing events in their current form date from the
webhook deploy on 10 Oct. The push send log (`push_tickets`) starts on 11 Oct.

**Tiny and lopsided populations.** 8 internal persons sent about half of all app events, and 131 of 203 not-internal
app persons (65%) were never identified, that is, never signed in on that install [OBS PH 30d]. One person can be a
whole signal: `runway_topup` is 22 events from 1 person.

**The registry's existing mappings are not changed by this branch.** `lib/analyticsFeatures.json` maps each event
and route prefix to one feature. This branch only adds mappings for its 14 new events; no existing line changes
(diff against f1dcad5b). The errors in §6 remain.

---

## 3. Summary matrix

Ladder order: **E**ligible · e**X**posed · **O**pened · **S**tarted · **C**ompleted · **R**epeated.

| Feature | Who can use it | Ladder today | After this branch | Cadence |
|---|---|---|---|---|
| Onboarding | New installs, swipe flow | P·Y·Y·Y·P·– | Email sign-ups fire `sign_up`; dev and emulator separable | One-off |
| Home | All; Focused Home on 2.3.3+ | P·P·P·P·–·– | Expense tasks carry their Home entry point | Daily |
| Expense logging (typed) | All signed-in | Y·P·P·N·P·P | Y·P·Y·P·Y·Y | Daily–weekly |
| Other expense methods | Varies (§4.3) | Mostly N/P | Rebuilt (§4.3) | Daily–weekly |
| Statement import | 1 free, then Pro | N·N·P·P·P·D | Backfill offer tracked; apply still N | Monthly / one-off |
| Connected banks | Off for new links | Unavailable | Unchanged | – |
| Budgets and planning | All | Y·P·P·N·N·D | Unchanged in PostHog | Weekly plan, monthly budget |
| Goals | 3 free | P·P·P·N·P·D | Privacy fixes; DB rules v2 | Monthly |
| Pots | 3 free | P·N·P·N·P·D | DB rules v2 | Monthly |
| Group goals | Shared goals | P·N·P·P·P·P | Invite code no longer sent | Monthly [HYP for chat] |
| Atlas chat | 5 free messages / 24 h | P·P·Y·N·P·P | Log cards tracked; requests still N | Ad hoc |
| Solon voice | Pro or 1 free call | N·P·P·P·P·P | OS split only | Ad hoc |
| Other AI surfaces | Varies (§4.11) | Mostly N/P | Privacy fixes only | Varies |
| Split bill | All; receipt scan Pro | Y·N·P·P·Y·P | One privacy fix | Ad hoc [HYP] |
| Challenges | No entry point | Unavailable | Unchanged | – |
| Shopping lists | All, via Atlas only | Y·N·P·N·N·N | Unchanged | Weekly [HYP] |
| Net worth | Pro only | N·N·P·–·N·N | Unchanged | Monthly [HYP] |
| Runway | All; history Pro | Y·P·P·N·Y·P | Unchanged | Daily while active [HYP] |
| Notifications | iOS with permission | P·N·P·–·N·N | Error codes, local time, reminder split | Daily |
| Referral | All | Y·N·P·P·P·– | One error code | One-off [HYP] |
| Pro, paywall, purchase | Non-Pro (not recorded) | N·P·P·N·P·P | Client events labelled; RevenueCat-based tiles | One-off; renewals monthly |
| Profile and settings | All | Mixed | Sign-out, reset, deletion events | One-off / ad hoc [HYP] |

Cadences without [HYP] come from the design (`design/metrics.md` §1.3 and §3.3, kept by `final_design.md` §F.1).

---

## 4. Feature by feature

### 4.1 Onboarding

**Who can use it.** New installs. The swipe flow is the default (`app.config.js:117`), and every onboarding event
carries `flow_variant` and `flow_version` (`lib/analytics.ts:25-33`). Events before sign-up go to the device's
anonymous person and merge at sign-in (`context/AuthContext.tsx:261-273`). [OBS]

- **Eligible: P.** `flow_variant` says which flow. App Review devices, simulators and dev builds cannot be separated.
- **Exposed: Y.** `onboarding_step_viewed`, one per screen change (`PlanOnboardingFlow.tsx:345-356`).
- **Opened: Y.** `onboarding_started`, fresh drafts only (`:240-243`).
- **Started: Y.** `onboarding_step_completed` on forward moves (`:358-368`); `onboarding_swipe_answered` [SELF].
- **Completed: P.** `onboarding_completed` fires when the plan-save call returns, even if nothing was saved, and a
  save failure emits nothing (`:906-923`, ONB-1). Email sign-ups through onboarding almost never fire `sign_up`
  (`SavePlanScreen.tsx:268-290`, ID-01).
- **Repeated: –.** One-off. Its real outcome is first-week activity (`04-baseline`, §4).
- `onboarding_drop_off` fires on every backgrounding, not on a final exit (`:369-376`).

**Live** [OBS PH 30d]: `onboarding_started` 132/124 · `onboarding_step_viewed` 645/119 · `signup_prompt_viewed` 38/17 ·
`onboarding_completed` 15/13 · `onboarding_drop_off` 49/26 · `onboarding_swipe_answered` 110/12. `sign_up` 13 (Apple 8,
Google 5, email 0) against DB 12 real accounts created (Apple 6, Google 5, email 1).

**After this branch (prepared).** The onboarding email path fires `sign_up` after a successful sign-up.
`$is_emulator` and `app_environment` let you drop simulators and dev builds; store-review devices stay unlabelled.
`onboarding_completed`, drop-off and save failure are unchanged. Install-level activation (A1) is deferred.

**Cadence.** One-off.

**Registry.** `activated` and `first_home_visit` are booked to onboarding (`lib/analyticsFeatures.json:89-90`).
`activated` is per install and re-fires after a Profile sign-out or account deletion, which wipe local storage
(ACT-1).

**Do not conclude.** "124 people started onboarding" includes store-review and anonymous devices. Today's completion
percentage divides 30-day completions by 30-day step viewers without joining them, and its "biggest step loss"
compares different branches (D18).

### 4.2 Home

**Who can use it.** Every signed-in account. Focused Home shows only on native binaries 2.3.3 and later
(`lib/homeFocused.ts:11-54`). A first-days quiet period hides some prompts (`app/(tabs)/index.tsx:537`,
`components/AIWhisper.tsx:278`). [OBS]

- **Eligible: P.** The Focused Home gate reads the native version, and `$app_version` is the native version, so
  `$app_version` ≥ 2.3.3 identifies it outside dev builds (GATE-1). Quiet-period state is not recorded.
- **Exposed: P.** Four impressions check that Home is visible (`scan_gift_shown`, `feature_tour_shown`,
  `whats_new_shown`, `weekly_sts_intro_shown`); the rest do not (EXPO-1).
- **Opened: P.** `dashboard_viewed` on every Home focus (`app/(tabs)/index.tsx:1749`); `$screen /` includes resumes.
- **Started: P.** Card taps: some explicit `*_tapped` events, otherwise autocapture. Only 6.9% of taps carry a
  readable label [OBS PH 30d].
- **Completed: –.** Home has no value of its own. Judge it by tasks started from Home. Today only Quick Expense events
  (`log_sheet_opened`, `transaction_logged`) carry an `entry`, and the feature tour and What's New are mislabelled
  `home` (EXP-05).

**Live** [OBS PH 30d]: `dashboard_viewed` 616/169 · `whats_new_shown` 44/21 · `first_wins_card_shown` 42/23 (re-fires on
every cold start, `components/FirstWinsCard.tsx:105`) · `feature_tour_shown` 17/9 · `aha_cta_shown` 20/20 → `aha_cta_tapped`
1/1 · `scan_gift_shown` 3/3 → `scan_gift_used` 1/1 · `home_slot_shown` 0 not-internal (internal only, since 8 Oct).

**After this branch (prepared).** Every expense journey records its first entry point (`home_fab`, `feature_tour`,
`whats_new`, `plan_checkin`, `first_wins`, `weekly_recap`, `offline_fab`, `home_daily_scan`, `scan_gift`,
`feature_tour_scan`; `plan_card` is in the list, but nothing passes it today). "Home card → expense saved" becomes measurable, for expenses only. No `home_variant`, no
visibility fixes.

**Cadence.** Daily.

**Registry.** `plan_day_*`, `comeback_*` and `sts_why_atlas_opened` are booked to dashboard
(`lib/analyticsFeatures.json:166-172`). `copy_mode_active`, which fires on every launch, is booked to budgets (`:135`).

**Do not conclude.** High Home reach is app opening, not value. Zero Focused Home slots among people on older
binaries is "feature unavailable".

### 4.3 Expense logging, by method

**Who can use it.** Every signed-in account. Today the main completion event is `transaction_logged` (voice adds
`voice_expense_logged`; check-ins have their own events). It mixes expense and income. It fires at the local save
for offline expenses, and once per row for scans (income rows included). It carries a `surface` only on 2.3.x JS,
and it misses edits and deletes (EXP-03, EC-02, LIVE-09). The DB is the better record, but `transactions.source`
cannot tell the methods apart (SN-10). [OBS]

| Method | Who can use it | Today | After this branch (prepared) |
|---|---|---|---|
| Quick Expense, typed | All | Open: `log_sheet_opened` (also counts opens hidden behind Face ID, EXP-06). Done: `transaction_logged`. "Saved" shows before any server write (EXP-07). Failures: none | Journey start and end with outcome, `persistence` (server or queued), time to log (`form_ms`), logging delay, corrected fields, prefill kind. Non-durable saves get `expense_save_result`. Abandons record `had_amount` |
| Receipt → Quick Expense | Pro only (`hooks/useReceiptExpense.ts:139-145`) | `expense_receipt_scanned` = the read worked, not that it was saved. Failures: none. No link to the save | Capture result (rows / empty / error / blocked / cancelled, `error_code`, `foreign_currency`, receipt-date gap). Save linked by `prefill_kind:'receipt'` |
| Screenshot scan (bank app or paper photo) | 1 free scan, then Pro | No start, result, failure or review event (EC-01). N × `transaction_logged` with no `surface` | Capture result (`empty` vs `unparseable`, library vs camera), save result, items saved / queued / not saved, one journey per task |
| Voice dictation | iOS, newest build only (`app/voice-expense.tsx:231-233`) | `transaction_logged{surface:'dictation'}` plus `voice_expense_logged` (never add the two). Failures, mic denial, cancels: none | A `voice` journey started by `user_open`, entry `voice_direct`, or `siri_dictation` when "Hey Siri" opened it. Capture result including `mic_permission` and `parse_rejected`; `unconfirmed` saves; `last_stage:'unavailable'` when the dictation module is missing (`dictation_unavailable` is in the code list but nothing sends it). The legacy `surface` stays `dictation` |
| Siri text (Shortcuts automation) | iOS | `transaction_logged{surface:'siri'}` (`lib/siriActions.ts:86,153`) | Journey `siri_text`, entry `shortcuts_automation`, started by a commit tap, so it sits outside the `user_open` comparisons (J1, J7). The legacy `surface` stays `siri` |
| Atlas log card, affordability card | Atlas users | `transaction_logged` with `atlas_proposal` / `atlas_affordability` on insert | Journey (commit tap) with partial, failed and duplicates-only outcomes; a partial save ends `partially_saved`, which counts as saved |
| Offline queue | Anyone offline | Logged at the local save. Sync, parking, and loss at sign-out: none (EXP-02, critic §3.2) | `offline_record_resolved` (synced, parked, removed); `offline_queue_discarded` when sign-out or deletion destroys unsynced rows |
| Edit, delete, undo | All | Only the toast Undo (`transaction_log_undone`, EXP-01) | `expense_record_changed` (edit or delete, where, an `amount_change` band including "decimal slip") |
| Balance check-in | All | `balance_checkin_opened` (only when drawn), `_saved`, `_labelled`. Failures: none | `balance_checkin_failed{error_code}` (incl. `pending_spends`); saved gets `difference_band` and `currency_iso` |
| Add cash, income, payday credit | All | No event (EXP-09) | Unchanged |
| Quick Subscription | All | `subscription_detected`, which also fires for Quick Expense auto-adds (EXP-14) | Unchanged (`bnpl_marked` sends `has_provider`, not the text) |
| Atlas "add planned expense" (old path) | Atlas | `transaction_logged` with no `surface` and a currency symbol | Unchanged (out of v1) |

**Ladder for typed logging.** Today **Y·P·P·N·P·P**: the Home button has no exposure event, the open count includes
Face ID-hidden opens, nothing marks the first input, and the "done" event can fire before the save is durable.
After this branch **Y·P·Y·P·Y·Y**: a durable-save outcome per task, repeat by person and week.

**Live** [OBS]: PH 30d `transaction_logged` 45/7, of which 21 with `surface:'quick_expense'`, 1 `atlas_proposal`, and 23
events from 2 persons with no surface · `log_sheet_opened` 33/8 · `log_sheet_scan_tapped` 11/4 · `balance_checkin_opened`
29/9, `_saved` 15/8, `_labelled` 3/3. PH 90d `voice_expense_logged` and `expense_receipt_scanned`: 0 not-internal (internal
only, 2 events / 1 person each). DB 30d: logged spend 43 rows / 8 accounts; one account holds 27 of the 56 manual
expense rows; screenshot-scan rows 9 from 1 account; balance corrections 25 from 12 accounts (critic §3.5).

**After this branch, also.** `transaction_logged` gains `direction`, `journey_id`, `currency_iso` and `persistence`;
scanner rows still carry no `surface`. A [SELF] card ("What were you doing just now?") is prepared for after online
Quick Expense saves, for accounts at least 72 hours old, **disabled by default** until you stage the config row with
`supabase/manual/feedback_prompt_v1.sql`. Dashboards J1–J9 are prepared for you to apply; none of their HogQL has run
live yet (the PostHog key was rejected on 12 Oct).

**Cadence.** Daily to weekly; judge it weekly (`design/metrics.md` §1.3).

**Registry.** All booked to `transactions`, except: `/log-today` → scanner, though it opens the balance check-in
(`lib/analyticsFeatures.json:625`, `app/log-today.tsx:41`); `/siri-action` → transactions for every Siri action,
including safe-to-spend and calling Solon (`:633`); CSV export `statement_exported` → scanner (`:125`).

**Do not conclude.** PostHog events are about half the DB rows, and PostHog sees 6–7 loggers against 8–9 accounts in
the DB in 30 days (`04-baseline` §3). Likely causes: old bundles without `surface`, save paths that never fire the
event, and the two internal flags not matching [HYP]. Zero voice use mixes "feature unavailable" (Android, older
builds) with no use. Zero receipt use behind a Pro gate, with few Pro users, is low eligibility before it is low
interest [HYP].

### 4.4 Statement import ("Money Scan")

**Who can use it.** One free statement analysis, then Pro (`supabase/functions/analyze-bank-statement/freeScan.ts:25`;
the client comment saying 3 is stale, `components/BankImportScreen.tsx:899-901`). CSV-only uploads are parsed without
AI. [OBS]

- **Eligible: N.** The free allowance is not recorded.
- **Exposed: N.** The Home "Scan Statement" pill is autocapture only; the Subscriptions-carousel nudge sends nothing.
- **Opened: P.** `$screen /import` for the route. The Home modal sends no `$screen`
  (`app/(tabs)/index.tsx:4026-4040`, EC-11).
- **Started: P.** `statement_scan_started` (`BankImportScreen.tsx:909`). Client file-read failures leave it with no
  outcome (EC-05).
- **Completed: P.** `statement_scan_completed` = analysis returned. `statement_backfill_accepted` = history added.
  **Apply** (subscriptions, budgets) sends nothing on success, failure or cancel (`:1439-1688`, EC-03).
- **Repeated: D.** DB `statement_import` rows.
- **Failure:** `statement_scan_failed` includes the 402 free-scan wall, which is a gate, not a failure (EC-06).

**Live** [OBS]: PH 30d `statement_scan_started` 6/1, `_completed` 6/1, `statement_backfill_accepted` 2/1 (90d: 9/3, 9/3,
4/3). `statement_scan_failed`: 0 events in 90 days from anyone. Onboarding statement scan `smart_import_started` 7/3,
with no outcome event. DB 30d: 211 expense and 27 income `statement_import` rows, all from 1 account.

**After this branch (prepared).** The backfill offer becomes an expense journey (`statement_backfill`, a system
offer: accepted, duplicates only, or "Not now"), and that journey records whether it ran on the route or in the Home
modal (`host`). Scan and apply events are untouched. The 402 wall still counts in `statement_scan_failed`, and the
Home modal still has no `$screen`.

**Cadence.** Monthly or one-off.

**Registry.** `smart_import_completed` (`lib/analyticsFeatures.json:124`) lost its emitter on 7 Sep (commit
`2f4ced12`); last seen 6 Sep, 26/19 in PH 90d. Any trend shows a false drop to zero (EC-04). `web_audit_handoff` →
scanner (`:349`).

**Do not conclude.** This is one person in 30 days. DB strict money actions are 75% scan-import rows from 2 accounts
(critic §3.5), so "actions per user" measures import size, not behaviour.

### 4.5 Connected banks

**Feature unavailable for new links.** `openBanking`, `bankLinking`, `enableBanking`, `saltEdge` and `plaid` are all
false (`app.config.js:77-95`); provider routes show "feature unavailable". Existing connections still list and
disconnect, and still sync on Home focus (at most every 5 minutes), pull-to-refresh, the sync button and an hourly
cron (EC-09). [OBS]

- **Every step: N.** No client or server event; only `$screen` on `/connected-accounts` and provider routes. Synced
  rows are stored as `source='manual'` (`supabase/functions/_shared/ebTransactionImport.ts:151-163`).

**Live** [OBS DB]: all 306 bank-sync rows (`eb_` / `tl_`) belong to internal accounts (critic §3.6).

**After this branch (prepared).** No events. DB classification v2 (rule R7) always excludes bank-sync rows from money
tasks, which closes the risk that deleting an account relabels them as deliberate actions.

**Registry.** `bank_linking` has 0 events, and `/net-worth` is booked here (`lib/analyticsFeatures.json:577`).

**Also untracked:** creating, editing and deleting manual bank accounts and cards (critic §2).

**Do not conclude.** Nothing about demand for bank linking.

### 4.6 Budgets and planning

**Who can use it.** Everyone: budget editing on Home, weekly plan and Safe to Spend, "Your money dates"
(`/money-plan`), the calendar (Header icon), spend plans from Atlas. The simulator is Pro
(`components/SimulationScreen.tsx:177`). [OBS]

- **Eligible: Y.**
- **Exposed: P.** `budget_rebalance_shown` (per appearance, not visibility-checked), `weekly_sts_intro_shown`.
- **Opened: P.** `$screen /money-plan`, `/calendar`. The budget editor is a modal with no screen, and `budget_viewed`
  has no emitter (`lib/analytics.ts:834`).
- **Started: N.**
- **Completed: N in PostHog.** `components/EditBudgetModal.tsx`, `components/plan/*` and `app/money-plan.tsx` contain
  no analytics (COV-1). **D:** weekly plan (latest save only), spend plans and goal plans. Budget limits keep no
  history (`design/metrics.md` §1.2).
- **Repeated: D**, latest save only for weekly plans (SN-12).

**Live** [OBS]: PH 30d `budget_rebalance_shown` 9/2 (internal 206/3), `budget_rebalance_reviewed` 1/1;
`weekly_sts_intro_shown` 10/6; `plan_day_created` 0 events in 90 days from anyone. DB 30d strict actions: 1 spend plan,
1 goal plan (critic §3.5).

**After this branch (prepared).** No PostHog change (`money_task_completed` is deferred). DB v2 counts `plan` tasks,
still latest-save only.

**Cadence.** Weekly plan: weekly. Budgets: monthly.

**Registry.** Budgets reach is inflated by `copy_mode_active` (every launch, every signed-in user;
`hooks/useIncomeMode.ts:151-159`; registry `:135`), 211/60 [OBS PH 30d]. Also booked to budgets: Pots screen views
(`/spending`, `:449`), the `/two` redirect to chat (`:453`), the AI simulator (`/simulator`, `:629`), Atlas
`affordability_check` (`:133`) and the `income_mode_changed` setting (`:134`). `/money-plan` goes to calendar (`:377`).

**Do not conclude.** "Budgets reaches nearly every active user" is `copy_mode_active`. Setting a budget is missing
data, not no use.

### 4.7 Goals and pots

**Who can use it.** Goals: 3 free, sub-goals Pro (`lib/subscription.ts:1138-1143`, `:1185-1199`). Pots: 3 free; the
Pots screen is off the tab bar and reached from Home (`app/(tabs)/_layout.tsx:86-88`). [OBS]

**Goals**
- **Eligible: P.** A first goal is open to all; the limit state is not recorded.
- **Exposed: P.** `goal_coach_shown`, once per goal per session.
- **Opened: P.** `$screen /goals…`.
- **Started: N.**
- **Completed: P.** `goal_created` fires from the main form only. Goals made from Atlas or the simulator
  (`components/GoalBottomSheet.tsx:164`) or by Atlas `create_goal` send nothing (critic §2). A dated goal fires both
  `goal_created` and `event_created`, so never add them. Contributions: `goal_savings_added` after server success.
  Deletes: none.
- **Repeated: D** (goal contributions).

**Pots**
- **Eligible P · Exposed N · Opened P** (`$screen /spending`, booked to budgets) **· Started N.**
- **Completed: P.** `pot_created`; `pot_deposited` and `pot_withdrawn` after server success. Refunds when a pot is
  deleted send nothing, and `pot_early_withdraw` mixes intent and success (critic §4).
- **Repeated: D** (`pot_move`).

**Live** [OBS]: PH 30d `goal_created` 16/9 vs DB 12 goals from 8 real creators. The gap cannot be reconciled because of
hard deletes, unflagged persons and the double event (critic §2). `goal_savings_added` 10/7 vs DB 12 rows / 8 accounts;
`event_created` 9/5; `goal_priority_set` 13/7; `goal_plan_accepted` 2/1. Pots: `pot_created` 2/1 (90d 7/4);
`pot_deposited` and `pot_withdrawn` 0 events in 90 days from anyone; DB 30d strict pot moves 3, from 1 account.

**After this branch (prepared).** `goal_reserve_notice` sends bands and `currency_iso` instead of exact amounts;
`goal_invite_shared` no longer sends the invite code. DB v2: client goal withdrawals count (R2); removed-member refunds
(R3) and pot-delete refunds (R6) are excluded; round-up sweeps are excluded from task counts (R8). Goals created by
Atlas, and all deletes, stay invisible.

**Cadence.** Monthly, around payday. A monthly saver is idle 3 weeks in 4 (`design/metrics.md` §1.3).

**Registry.** Pots screen `/spending` → budgets (`lib/analyticsFeatures.json:449`). Atlas `save_plan_created` → goals
(`:152`).

**Do not conclude.** The 29 Sep digest's "pots reached 3 people … remove it" missed Pots screen views (booked to
budgets), came from reach alone, and had no small-sample tag (dashboards §4, MAP-1). A monthly saver also looks idle
on any weekly chart.

### 4.8 Group goals

**Who can use it.** Any goal can be shared; people join with a code or link; full group-chat history is Pro
(`lib/subscription.ts:1185-1199`). [OBS]

- **Eligible: P.**
- **Exposed: N.**
- **Opened: P.** `$screen /goal-chat/:id` and `/join-goal/:code`, both booked to goals.
- **Started: P.** `goal_invite_shared` fires on the tap, before the share sheet, and today sends the raw invite code
  (GM-22).
- **Completed: P.** Creation: `goal_created{is_shared}`. **Joining: no event** (`components/JoinGoalSheet.tsx`,
  `app/join-goal/[code].tsx`). Contributions: `goal_savings_added{is_shared}`. Asking @atlas or @solon in the group
  chat: no event, only `halal_search_shown` (`app/goal-chat/[id].tsx:740`).
- **Repeated: P** (contributions).

**Live** [OBS PH 90d]: `goal_invite_shared` 0 events from anyone. The shared/not-shared split of `goal_created` was not
pulled.

**After this branch (prepared).** The invite code is no longer sent. No join or AI-summon events.

**Cadence.** Monthly contributions; chat ad hoc [HYP].

**Registry.** `/goal-chat` → goals (`lib/analyticsFeatures.json:541`) hides the AI summons from the AI area.
`halal_search_shown` from goal chat is booked to atlas_chat (`:333`). `/join` → referral (`:561`), although
`app/join/[code].tsx` is the landing route for goal, split and challenge invites (`lib/inviteLinks.ts`).

**Do not conclude.** No data says whether invites turn into members.

### 4.9 Atlas chat

**Who can use it.** Signed-in accounts. Free: 5 messages per rolling 24 hours; Pro: unlimited
(`lib/subscription.ts:681-700`). [OBS]

- **Eligible: P.** Quota state is not recorded; Pro state rides only on `atlas_message_sent` and
  `affordability_check` (`lib/analytics.ts:500`, `:1006`).
- **Exposed: P.** The Chat tab, `aha_cta_shown` (once per install), coach chips.
- **Opened: Y.** `atlas_chat_opened`, once per screen mount (`app/assistant/[id].tsx:1864`).
- **Started: N.** Nothing fires on send. `atlas_message_sent` fires after the reply is saved (`:3019`);
  `atlas_reply_received` (`:2720`) fires earlier on the same success path.
- **Completed: P.** A reply arrived (successes only). Thumbs up/down go to Supabase `ai_feedback`, not PostHog
  (`lib/aiFeedback.ts:64-110`). Actions: log cards (`transaction_logged`), contribute to goal (`goal_savings_added`),
  `affordability_check`. Create goal or pot, update budget, planned bill, category budget, and edit/delete proposals
  send nothing (`components/chat/ActionProposalCard.tsx:386-406`).
- **Repeated: P.** Messages per person per week.
- **Failure: N.** Errors, timeouts, network failures and "Stop waiting" send nothing (AI-1). `chat_retry_tapped`
  records only the retry. Quota refusals are the exception: the client gate fires `atlas_limit_reached` (0 events in
  90 days from anyone), and a server quota refusal opens the paywall (`paywall_viewed{trigger:'atlas_limit'}`).

**Live** [OBS PH 30d]: `atlas_chat_opened` 59/23 · `atlas_message_sent` 70/16 · `atlas_reply_received` 69/15 ·
`chat_retry_tapped` 4/1. Server: `ai_calls` logs each model attempt since 2 Sep, with model time but no cost (AIOPS-1).

**After this branch (prepared).** Log and affordability cards become expense journeys with save outcomes (partial,
failed, duplicates only). Privacy: `product_discovery_view` sends `query_source`, not the user's query; check-in
fixes; the Sentry `ai_error_code` tag becomes a fixed code. Request, failure, latency and rating events
(`ai_request_outcome`, `ai_reply_rated`) are deferred.

**Cadence.** Ad hoc. The free quota makes it a tool, not a habit by itself (`design/metrics.md` §1.3).

**Registry.** `affordability_check` → budgets (`lib/analyticsFeatures.json:133`); `save_plan_created` → goals (`:152`).
Solon's text chat uses `atlas_*` names with `persona:'solon'` (`lib/analytics.ts:499-511`). `/simulator`,
`/goal-chat`, `/region-tax-chat` and `/profile/atlas-memory` are booked outside the AI area (MAP-1).

**Do not conclude.** "16 people sent messages" means 16 got a reply. A failing Atlas would look like low interest.
`activated` can be triggered by a single Atlas reply (ACT-1); how often it is was not re-measured.

### 4.10 Solon voice

**Who can use it.** Pro, or one free call (`lib/subscription.ts:789`). [OBS]

- **Eligible: N.** Free-call state is not recorded; `is_free_call` rides only on the start event.
- **Exposed: P.** `solon_free_call_badge_shown` (Chat tab, once per mount, `app/(tabs)/chat.tsx:336-349`);
  `solon_free_call_offered` (only in Solon's text chat on the assistant screen, SOLON-1).
- **Opened: P.** `solon_call_started` fires when the call screen mounts, before any turn, and also counts as
  activation (`app/solon-call.tsx:1021-1023`).
- **Started: P.** `turns ≥ 1` on `solon_call_ended`.
- **Completed: P.** `solon_call_ended{turns, duration_sec, end_reason, error_count}` fires only when the screen
  unmounts (`:1106-1113`), so it is probably lost if the app is killed mid-call (SOLON-2) [HYP].
- **Repeated: P.**

**Live** [OBS]: PH 30d `solon_call_started` 6/5, `solon_call_ended` 6/5 (90d 16/11, 15/10) ·
`solon_free_call_badge_shown` 24/16 · `solon_free_call_offered` 1/1 · `solon_free_call_taken` 1/1 · `solon_character_set`
25/6. `solon_call_blocked`: 0 events in 90 days from anyone.

**After this branch (prepared).** Unchanged, apart from OS and bundle on every event.

**Cadence.** Ad hoc.

**Registry.** The `/solon-` rule also catches the dev-only `/solon-bench` (`lib/analyticsFeatures.json:641`). Solon
tone settings (`coach_style_*`, `solon_swearing_set`) are booked to profile (`:82-84`). The current "Solon funnel"
starts at `solon_free_call_offered`, which fires only in Solon's text chat, so people who take the call from Home or
the Chat tab drop out (SOLON-1).

**Do not conclude.** "Calls started" means call screens opened. Check `turns`.

### 4.11 Other AI surfaces

| Surface | Gate | What we record [OBS PH 30d unless stated] | Main gap |
|---|---|---|---|
| Roast | Needs enough logged spending | `roast_prompt_shown` 21/19 (not visibility-checked), `roast_opened` 16/9, `roast_too_thin` 10/8, `roast_level_chosen` 1/1, `roast_completed` 1/1 | "Too thin" = too little logged spending (`app/assistant/[id].tsx:3885-3887`) |
| AIWhisper "Ask Atlas" | Hidden in first days | `aha_cta_shown` 20/20 → `aha_cta_tapped` 1/1 | Shown once per install, not visibility-checked |
| Atlas check-ins | Server flag `ATLAS_CHECKIN_ENABLED`; weekly cron whose settings the migration says are not configured | Client `checkin_*` 0 not-internal in 90d (internal only, 17 Aug). `checkin_pushed` never seen in 90d | Off, or missing key; code cannot tell which (`supabase/functions/atlas-checkin/index.ts:189-192`) |
| Goal coach note | Only when worth fetching | `goal_coach_shown` 2/1, `goal_coach_fallback` 1/1 | No success event; `goal_coach_feedback` has no caller |
| Simulator | Pro; entry from the Chat tab | Only `$screen /simulator` (booked to budgets) | No events |
| Atlas memory settings | None | `atlas_memory_prompt_shown/_answered` 1/1 (prompt in chat) | Settings screen sends nothing (`app/profile/atlas-memory.tsx`) |
| Affordability, product discovery, find money | Atlas | PH 90d `affordability_check` 3/3, `product_discovery_view` 3/3 (neither seen from anyone since 5 Sep); PH 30d `atlas_find_money_used` 3/3 | Query text is sent today (fixed in this branch) |
| Region tax chat | Off (`app/region-tax-chat.tsx:731`) | Nothing | A deep link still sends `$screen` booked to tax |

**After this branch (prepared).** Privacy fixes for product discovery and check-ins only. A server change to
`checkin_pushed` (no merchant, a fixed event id, a 5-second timeout) is prepared for you to deploy.

**Cadence.** Check-ins weekly (cron `0 19 * * 0`). Roast one-off or ad hoc [HYP]. Goal coach monthly, with goals
[HYP]. Simulator ad hoc [HYP].

**Do not conclude.** Low Roast completion is mostly "not enough data yet": 8 people got "too thin" against 9 who
opened it [OBS counts; HYP reading]. Zero check-ins means unavailable or missing data until the cron and key are
confirmed.

### 4.12 Split bill

**Who can use it.** Everyone; always in navigation (`lib/featureGates.ts:59`): the Profile "Split bills" row
(`app/(tabs)/profile.tsx:785`), Friends, and the scanner's "Split it" step (`app/scan-expenses.tsx:865-868`). Receipt
scanning inside split is Pro (`app/split-bill/scan.tsx:744`), under the same gate key as the expense receipt upsell
(`lib/proUpsell.ts:23-24`). Server 402s go to `/upgrade` and lose which feature asked (GM-08). [OBS]

- **Eligible: Y.**
- **Exposed: N.** Entry rows send no impression; the Profile row is autocapture `profile.split-bills`.
- **Opened: P.** `$screen /split-bill…`, `settle_sheet_opened`.
- **Started: P.** `split_items_created` (scan path only).
- **Completed: Y.** `split_bill_created`, `iou_created`, `split_finalized`, `selfclaim_bill_created` and
  `selfclaim_finalized`, all after server success.
  `settle_submitted` is intent in the settle sheet but success in the cash path (critic §3.10). Delete and
  mark-unpaid send nothing.
- **Repeated: P.**

**Live** [OBS PH 90d]: `split_bill_created`, `split_items_created`, `split_finalized`: 0 not-internal (internal only).
`iou_created` 2/1; `settle_sheet_opened` 5/2; `settle_submitted` 1/1.

**After this branch (prepared).** `selfclaim_finalized` sends bands and currency instead of exact amounts. Nothing
else.

**Cadence.** Ad hoc, when a shared cost happens [HYP].

**Do not conclude.** Zero completions is "no observed use" among real people. With no exposure event you cannot tell
whether nobody found it or people found it and left.

### 4.13 Challenges

**Feature unavailable.** There is no in-app entry point, an explicit product call (`app/(tabs)/friends.tsx:10-13`),
and `useChallengesAvailable()` returns false (`hooks/useChallengesAvailable.ts:3`). Routes still work from an invite
link. Events exist for create, join, leave, day result and complete, after server success
(`hooks/useChallenges.ts:198-231`). [OBS]

**Live** [OBS PH 90d]: 0 not-internal challenge events; internal only (`challenge_created` 3 events / 1 person, 29 Jul).

**After this branch.** Unchanged.

**Cadence.** Daily during a time-boxed challenge [HYP].

**Registry.** Challenges share `friends_challenges` with friends.

**Do not conclude.** Anything. Nobody can reach it.

### 4.14 Shopping lists

**Who can use it.** Anyone, but the only entry is a header button in Atlas chat, Atlas persona only
(`app/assistant/[id].tsx:4873`). No gate. [OBS]

- **Eligible Y · Exposed N · Opened P** (`$screen /shopping-lists`; autocapture `atlas.shopping-lists`) **· Started N
  · Completed N** (no analytics in `lib/shopping*.ts`, `hooks/useShoppingLists.ts`, `app/shopping-lists/*`) **·
  Repeated N.**

**Live** [OBS PH 90d]: only older binaries' screen names were counted: `/shopping-lists/:uuid` 32 events / 3 persons, 31
of them internal. Newer binaries send `:id` and were not in that count.

**After this branch.** Unchanged.

**Cadence.** Weekly, with shopping trips [HYP].

**Registry.** `shopping_lists` has 0 events. The `/shopping-lists/[id]` rule never matches a real path
(`lib/analyticsFeatures.json:649`); harmless because `/shopping-lists` catches it.

**Do not conclude.** With one hidden entry point, low use is a discovery question first.

### 4.15 Net worth and runway

**Net worth.** Pro only: non-Pro people see only the gate (`app/net-worth.tsx:287`). The Home tile appears only when
there is something to show (`app/(tabs)/index.tsx:2941-2947`). [OBS]
- **Eligible N** (Pro not recorded) **· Exposed N** (no tile impression; autocapture `home.net-worth`) **· Opened P**
  (`$screen /net-worth`, booked to bank linking; non-Pro also fire `pro_gate_viewed{gated_feature:'netWorth'}`)
  **· Started – · Completed N · Repeated N.**

**Runway.** Free to create; history is Pro (`app/runway.tsx:352-372`). Entries: Home pill and widget, Pots, calendar,
First Wins. [OBS]
- **Eligible: Y.**
- **Exposed: P.** `runway_widget_viewed`, once per mount, not visibility-checked.
- **Opened: P.** `$screen /runway`.
- **Started: N.**
- **Completed: Y.** `runway_created` (two surfaces, no property says which), `runway_topup`, `runway_completed`,
  `runway_abandoned`.
- **Repeated: P.**

**Live** [OBS PH 30d]: `runway_widget_viewed` 29/6 · `runway_created` 5/5 · `runway_topup` 22/1 · `runway_completed` 1/1 ·
`runway_abandoned` 1/1. Net-worth screen counts were not pulled.

**After this branch.** Unchanged.

**Cadence.** Net worth monthly [HYP]. Runway daily to weekly while one is running [HYP].

**Registry.** `/net-worth` → bank_linking (`lib/analyticsFeatures.json:577`), so net-worth visits look like bank
linking while Open Banking is off.

**Do not conclude.** Net worth's eligible population is Pro users only. Twenty-two top-ups is one person.

### 4.16 Notifications

**Who can use it.** iOS users who allowed notifications and have a push token. **Android push is unavailable**: there
is no FCM config in the repo, and all 63 not-internal users with push tokens are on iOS [OBS DB].

- **Eligible: P.** Person property `notification_state` (`lib/notificationPermission.ts:179`); no platform on events.
- **Exposed: N.** A send is not an exposure, and delivery is never measured. `push_tickets` starts on 11 Oct and has
  no user id or touch key. `lifecycle_messages` means "Expo accepted". There is no received listener (GM-04).
- **Opened: P.** `notification_opened`. In 90 days (not-internal), `kind` was unknown on 4 of 10 opens and
  `destination` was the placeholder `typed` on 7 of 10. Many push types route nowhere (GM-13). Lifecycle taps also
  fire `lifecycle_push_tapped` with a different key (GM-14).
- **Started: –.**
- **Completed: N.** Nothing links an open to a task; only a time window can.
- **Repeated: N.**
- **Permission:** `notif_preprompt_shown` (Home, not visibility-checked) → `notif_preprompt_action` →
  `notif_permission_result`, with two vocabularies for `status` (`granted` vs `full`); other prompt surfaces send
  nothing (GM-15).
- **Settings:** `logging_reminder_set`. Category toggles are saved to `user_notification_prefs` with no event
  (`app/profile/notifications.tsx:281-319`).

**Live** [OBS PH 30d]: `notif_preprompt_shown` 32/27 → `notif_preprompt_action` 24/22 (enable or dismiss) ·
`notif_permission_result` 8/8 · `notification_opened` 10/7 · `logging_reminder_set` 9/8 · `push_token_register_failed` 15/4.

**After this branch (prepared).** `push_token_register_failed` sends an `error_code` (including `push_no_fcm`), not raw
text. Opens carry `local_hour` and `local_dow`. The expense dashboard splits reminder-started from self-started
journeys (entry `push_quick_add`, or a `notification_opened` up to 60 minutes before; chart J7).
`notification_opened` itself is unchanged.

**Cadence.** Daily (the logging reminder and balance check-in both default to 20:30). Permission: one-off.

**Registry.** Notifications are split across two features: `notification_opened`, `logging_reminder_set` and
`lifecycle_push_tapped` → nudges (`lib/analyticsFeatures.json:313-315`); `notif_*` and `push_token_register_failed` →
profile (`:340-343`).

**Do not conclude.** An Android open rate is "unavailable", not zero. There is no per-send open rate before 11 Oct.
"Did something within 30 minutes" in today's tile counts auto-fired events such as `dashboard_viewed`, so it is
likely near 100% by construction (D20) [HYP].

### 4.17 Referral

**Who can use it.** Everyone: Profile "Invite friends" (`app/(tabs)/profile.tsx:808`), codes typed at sign-up,
add-friend links. [OBS]

- **Eligible Y · Exposed N.**
- **Opened: P.** `referral_link_opened` only when the add-friend screen mounts (`app/add-friend/[username].tsx:51-58`);
  the root link handler stores `?ref` silently.
- **Started: P.** `referral_link_shared` on the share result (on Android this counts sheet opens, GM-21) [HYP];
  `referral_code_entered`.
- **Completed: P.** `referral_redeemed` means "linked and offered a trial", not rewarded.
  `referral_referrer_rewarded` lands on the referee's person, not the referrer's (GM-20). The truth is the
  `referral_redemptions` table, which never reaches PostHog.
- **Repeated: –.**

**Live** [OBS PH 90d]: `referral_code_entered` 13/10 · `referral_redeemed` 3/3 · `referral_link_opened` 1/1 ·
`referral_link_shared` 3/2 (internal 6/3; 0 not-internal in the last 30 days). PH 30d `creator_code_redeemed` 1/1.

**After this branch (prepared).** `referral_redeem_failed` sends an `error_code` on its RPC-error branch (the status
branch is unchanged). A [SELF] question "How did you first hear about Stash?" is prepared, once per account,
**disabled by default**. It uses the same post-save card as the expense question, so only people who save an online
Quick Expense on an account at least 72 hours old can see it.

**Cadence.** One-off per person [HYP].

**Registry.** `/join` → referral (`lib/analyticsFeatures.json:561`), although `app/join/[code].tsx` is the landing
route for goal, split and challenge invites.

**Do not conclude.** A referrer's success cannot be read from the referrer's PostHog person.

### 4.18 Pro, paywall and purchases

**Who can use it.** Anyone not on Pro, but Pro state is not a person or super property, and server-side Pro grants
(promo, win-back, gift days and similar) send no PostHog event. Only some client events hint at where Pro came from
(`referral_redeemed{reward_days}`, `creator_code_redeemed`, `retention_grant_result`) (GM-12). [OBS]

- **Eligible: N.**
- **Exposed: P.** `pro_gate_viewed` fires when a gate renders, once per mount; `gated_feature` can fall back to a
  display title (`components/ProGate.tsx:55-61`). Also `promo_expiry_banner_shown`, `promo_offer_shown`.
- **Opened: P.** `paywall_viewed` fires only after RevenueCat offerings load, so fast closes are lost, and it cannot
  say whether a trial was offered (GM-07). `trigger` was set on 17 of 46 views [OBS PH 90d]. The onboarding offer
  never fires it.
- **Started: N.** Only autocapture `paywall.purchase`: 0 taps in 90 days.
- **Completed: P.** Client `subscription_started` includes trials, had 0 events in 90 days from anyone, and was last
  seen on 29 Jun. Server RevenueCat events arrive: in an older format before 10 Oct (no `source` or
  `environment`; earliest in the 90-day pull 14 Aug), in their current form since the webhook deploy on 10 Oct. DB
  `stash_pro` markers include trials (critic §3.4). RevenueCat is the payer truth.
- **Repeated: P.** `subscription_renewed` (server; the first one arrived on 10 Oct).
- **Failure: N.** Cancel, failure and pending return silently on the main paywall (GM-06).

**Live** [OBS]: PH 30d `paywall_viewed` 19/10 (90d 46/28) · `pro_gate_viewed` 8/4 · `promo_expiry_banner_shown` 60/23 →
`promo_expiry_keep_pro_tapped` 3/3 · server `subscription_renewed` 1/1, `subscription_expired` 2/2,
`subscription_billing_issue` 2/2. PH 90d `onboarding_offer`: 3 views and 2 "not now". `pro_welcome_shown` 79/70 in 90d,
all for existing Pro (`trigger:'backfill'`), not purchases. DB: 2 real accounts with paid store evidence (seen
10–11 Oct); 4 real accounts gained a `stash_pro` marker in 90 days, trials included.

**After this branch (prepared).** Client `subscription_started` and `free_trial_started` gain `source:'client'`,
`is_trial`, `period_type`, `store` and `environment`. `paywall_viewed` sends a `route_pattern`. `onboarding_offer`
failures send an `error_code`. Prepared tiles: paid vs trial starts from RevenueCat production events, and a
person-joined gate → paywall → paid table (C6, C7). Still deferred: `paywall_opened`, `purchase_outcome`,
`entitlement_state`.

**Cadence.** Purchase one-off; renewals monthly or yearly.

**Registry.** `complaint_paywall_hit` and `scan_upsell_tapped` → pro_paywall. Server `subscription_started` and
`subscription_cancelled` share names with registered client events, so they are booked to pro_paywall. The other
server billing events (`subscription_renewed`, `_expired`, `_billing_issue`, `trial_started` and the rest) are not
in the registry and land in the "Unmapped events" tile (D13) until the prepared C11 tile change is applied.

**Do not conclude.** Zero `subscription_started` is not zero purchases. "Paid conversions" tiles count trials, and
the "Paid conversions by product" tile counts client and server events twice once both fire (D01, SN-01).

### 4.19 Profile and settings

**Recorded** [OBS PH 30d]: `coach_style_set` 26/10 · `income_mode_changed` 8/8 · `halal_pref_changed` 3/3 ·
`shake_to_log_toggled` 3/2 · `solon_swearing_set` 1/1 · `faq_opened` 1/1. PH 90d `account_deletion_survey` 24/23; it fires
before the delete call, so these are attempts.

**Missing data** [OBS]:
- Profile "Sign out" fires no `sign_out` (`app/(tabs)/profile.tsx:418-433`): PH 90d `sign_out` 2/2 vs `sign_in` 58/54.
- Whether an account deletion succeeded.
- Currency switch with "Convert", which rewrites every past amount (`context/CurrencyContext.tsx:356-366`, `:463`).
- Income settings, notification categories, Atlas memory toggles.
- Transaction rules (0 real users have any [OBS DB]).
- Manual accounts and cards.

**After this branch (prepared).** Profile sign-out fires `sign_out{surface, clears_local_data}`. Every PostHog reset
of a signed-in person is preceded by `identity_reset{cause}`. `account_deletion_result{outcome}` records the server answer.
`offline_queue_discarded` fires when sign-out or deletion destroys unsynced expenses. Exit surveys send
`has_detail`, not the text. `analytics_delivery_issue` reports dropped batches. An analytics opt-out switch is your
and legal's decision, not in v1.

**Cadence.** One-off or ad hoc [HYP].

**Registry.** `/profile` also catches `/profile/atlas-memory` (`lib/analyticsFeatures.json:445`). Solon tone and
notification prompts land here.

**Do not conclude.** Sign-out counts before the OTA are missing data.

---

## 5. Switched off, hidden, or without an entry point

| Feature | State | Why | How it shows in data |
|---|---|---|---|
| Tax (incl. tax chat), complaints, credit health, debt help | Off | `offThesisFeatures: false` (`app.config.js:104`; `lib/featureGates.ts:26-33`) | Deep links still send a `$screen` stamped with the feature; `uk_tax_card_hidden` can fire on non-UK devices that still hold an old "seen" flag (0 events in 90 days) |
| Summer challenge | Off | `summerChallenge: false` (`app.config.js:100`) | As above |
| Giveaway | Off | `giveaway: false` (`:114`) plus a server switch | Internal-only events, 2–4 Sep |
| Open banking and providers | Off for new links | Five flags false (`:77-95`) | `$screen` only; old connections still sync |
| Family, money personality, auto-save | Hidden from navigation; routes work | `unprovenNav: false` (`:107`; `lib/featureGates.ts:36-61`) | `money_personality_viewed` 9/5 in PH 90d, last 6 Sep; `auto_save_opened` internal only |
| Challenges | No entry point | `app/(tabs)/friends.tsx:10-13`; `hooks/useChallengesAvailable.ts:3` | Internal-only events |
| Voice expense | iOS, newest build | `app/voice-expense.tsx:231-233` | Internal-only events |
| Android push | No FCM config | 0 Android push tokens [OBS DB] | Likely the source of repeated `push_token_register_failed` [HYP: the event has no platform today] |
| Focused Home slots | Native 2.3.3+ only | `lib/homeFocused.ts:11-54` | `home_slot_shown` internal only |
| Dev-only routes | `/solon-bench` is dev-only but matches `/solon-` | `app/solon-bench.tsx:61-66` | Could add Solon reach from a deep link |

`lib/featureGates.ts:15-17` already says: delete only after ≥300 monthly active users and 8 weeks of feature-stamped
events show a feature is genuinely unused. A switched-off feature can never pass that test, because nobody can reach
it. Treat every row here as "unavailable", never as a removal candidate.

---

## 6. Registry mapping errors (not fixed by this branch)

| Rule or event (`lib/analyticsFeatures.json`) | Booked to | What it really is | Effect |
|---|---|---|---|
| `/spending` (`:449`) | budgets | The Pots screen | Pots reach shows as budgets |
| `/two` (`:453`) | budgets | A redirect to chat | Redirects count as budgets |
| `/simulator` (`:629`) | budgets | AI simulator (Pro) | AI use shows as budgets |
| `copy_mode_active` (`:135`) | budgets | System event on every launch | Budgets reach ≈ all active users |
| `affordability_check` (`:133`) | budgets | Atlas answer | AI use shows as budgets |
| `income_mode_changed` (`:134`) | budgets | A setting | Settings show as budgets |
| `/goal-chat` (`:541`) | goals | Group chat with AI summons | AI summons hidden |
| `save_plan_created` (`:152`) | goals | Atlas save plan | AI use shows as goals |
| `/region-tax-chat` (`:613`) | tax | AI chat, switched off | Unavailable looks like use |
| `/profile` (`:445`) | profile | Also Atlas memory settings | AI settings show as profile |
| `/net-worth` (`:577`) | bank_linking | Net worth (Pro) | Looks like bank linking while it is off |
| `/log-today` (`:625`) | scanner | Opens the balance check-in | Check-ins show as scanning |
| `statement_exported` (`:125`) | scanner | CSV export | Export shows as scanning |
| `/siri-action` (`:633`) | transactions | Every Siri action, incl. safe-to-spend and calling Solon | Non-expense Siri use shows as logging |
| `/join` (`:561`) | referral | Landing route for goal, split and challenge invites | Invites show as referral |
| `/solon-` (`:641`) | solon_voice | Also the dev-only `/solon-bench` | Possible false Solon reach |
| `notification_opened`, `logging_reminder_set`, `lifecycle_push_tapped` (`:313-315`) vs `notif_*`, `push_token_register_failed` (`:340-343`) | nudges vs profile | One feature, notifications | Split across two features |
| `coach_style_*`, `solon_swearing_set` (`:82-84`) | profile | Solon tone | AI settings show as profile |
| `halal_search_shown` (`:333`) | atlas_chat | Also fired from goal chat | Group-goal AI shows as Atlas |
| `smart_import_completed` (`:124`), `budget_viewed` (`:130`), `goal_coach_feedback` (`:151`) | various | No caller in the app | A false drop or a permanent zero |
| `subscription_cancelled` (`:262`) | pro_paywall | The client builder has no caller; only the server webhook sends this name | Server cancellations are booked as paywall use |
| `feature_nudge_shown` (`:368`) | nudges | No emitter now (last seen 30 Aug); hidden by the test's allowlist (TEST-1) | A false drop, then a permanent zero |
| `uk_tax_card_hidden` (`:322`) | tax | Fires on non-UK devices with an old flag while tax is off (DASH-1) | Unavailable looks like use |
| `/shopping-lists/[id]` (`:649`) | shopping_lists | Never matches a real path | Harmless |
| Server billing events (except `subscription_started` / `_cancelled`), `checkin_pushed`, web `lab_*` | none | Not app events | Fill the "Unmapped events" tile until C11 is applied |

Features with no events at all, only screens: calendar, shopping lists, family, bank linking. The registry has no
event "kinds", so no dashboard can separate exposure from use.

---

## 7. What not to conclude, and how to tell things apart

**Rule 1. No removal from reach.** Low reach can mean low eligibility, low discovery, a mis-booked rule (§6) or a
monthly feature read on a weekly window. The design allows "consider retiring" only with an evidence pack over two
blocks and a reversible first step (`design/metrics.md` §3.5); that decision matrix is not in v1.

**Rule 2. Weight by people, not events.** One person made all 22 runway top-ups. One account holds 48% of manual
expense rows. Two accounts make 75% of strict money actions [OBS].

**Rule 3. Below 20 people, read counts, not rates.** That is almost every feature today.

**Rule 4. Judge each feature in its own cadence.** A monthly saver looks churned on a weekly chart.

**Rule 5. Never add twin events:** `transaction_logged` + `voice_expense_logged`; `goal_created` + `event_created`;
client + server `subscription_started`; `transaction_log_undone` + `expense_record_changed`.

**Rule 6. Compare like with like across bundles.** After the OTA, use `ota_update_id` and `analytics_schema`; never
chain a legacy series onto a v2 series (`final_design.md` §A.6).

### Low eligibility vs low adoption

*Question:* could these people use it at all?
- **Roast:** 8 people hit "too thin" against 9 who opened it (PH 30d). That is mostly a data requirement, not
  disinterest [HYP].
- **Net worth:** Pro only. With few Pro users, low use is expected [HYP].
- **Receipt scan:** Pro only. Voice: iOS and newest build only. Android push: impossible.
- *Today* you cannot count the eligible group for any Pro- or quota-gated feature. *After this branch*, platform and
  build become countable (`$os_name`, `ota_update_id`); Pro state does not.

### Low discovery vs low interest after exposure

*Question:* did people see it, and did those who saw it act?
- You need an exposure event that fires only when the entry point is visible, plus an open or start. Few features
  have both today. Pairs from the same component [OBS PH 30d]: AIWhisper `aha_cta_shown` 20 people →
  `aha_cta_tapped` 1; scan gift shown 3 → used 1; notification pre-prompt shown 27 → acted 22 (enable *or* dismiss);
  promo-expiry banner 23 → "Keep Pro" 3. Of these, only the scan gift's impression is known to be visibility-checked;
  the AIWhisper and pre-prompt impressions are not (EXPO-1), so their exposure can be over-counted. All are below or
  near the 20-person floor.
- **No exposure event at all:** split bill, shopping lists, net worth tile, statement import nudge, referral,
  budgets editor. For these, a zero cannot separate "nobody found it" from "found it and left".
- *After this branch*, expense journeys record the entry point they started from, so you can compare entry points
  by opens and saves (user-weighted completion by entry, chart J1). Seeing an entry point is still not recorded, so
  discovery stays unmeasured even for expenses.

### Setup difficulty vs poor repeat value

*Question:* do people fail to finish the first time, or finish and not come back?
- You need start → complete (setup) and complete → repeat in the feature's cadence.
- Setup failures are invisible today for onboarding saves, budgets, goals, statement apply, scans, receipts, voice
  and Atlas replies. A feature that fails at setup currently looks like one nobody wants.
- Repeat is readable today only where completions are recorded over time: in the DB for expenses, check-ins, goal
  contributions, pot moves and plans (latest save only); in PostHog for runway top-ups and Atlas replies; renewals
  from RevenueCat (PostHog server events only since 10 Oct).
- *After this branch*, each main expense method gets both halves: failures by `error_code`, abandonment, fallback
  from scan or voice to typing (chart J4), durability, and repeat by person and week. Add cash, income, Quick
  Subscription, the old Atlas planned-expense path and all other features stay as they are.

### Missing data vs no observed use vs unavailable, at a glance

| Example | Kind |
|---|---|
| Budget set, statement apply, group-goal join, Atlas-created goal, Profile sign-out, any edit or delete other than the expense toast Undo (until the OTA, for expenses) | Missing data |
| `split_bill_created` among real people; `atlas_limit_reached`; `deep_link_opened`; `pot_deposited` in 90 days | No observed use |
| Challenges, connected banks, tax and the other off features, Android push, voice on Android or old builds, Focused Home slots on old binaries | Feature unavailable |
| `checkin_pushed` never seen | Unavailable or missing data; code cannot tell which |
| `smart_import_completed` after 6 Sep | Missing data (emitter deleted), not a drop in use |

---

## Sources

- Audit notes (2026-10-11), in `evidence/2026-10-11/`: `features_ai.md` (registry, gates, ladder per
  surface), `dashboards.md`, `live.md` and its raw inventories `evidence/2026-10-11/out/a1_inventory30.jsonl` and `evidence/2026-10-11/out/a5_inventory90.jsonl`
  (PostHog HogQL, not-internal), `expense_capture.md`, `expense_manual.md`, `growth_money.md`, `core.md`, `identity.md`,
  `server_native.md`, `critic.md` (Supabase SQL and HogQL aggregates); findings and skeptic verdicts in
  `findings-index.md` (where a verdict was "partly", the corrected text was used).
- Design: `design/final_design.md` (wins), `design/metrics.md` §0.3, §1.2, §1.3, §3, §5 (where kept by the final
  design). Feedback question wording: `lib/feedbackPrompt.ts`.
- Code: `lib/analyticsFeatures.json`, `lib/featureGates.ts`, `app.config.js:77-117`, `lib/homeFocused.ts`,
  `lib/subscription.ts`, `hooks/useChallengesAvailable.ts`, `app/(tabs)/friends.tsx`, `app/log-today.tsx`,
  `app/net-worth.tsx`, `app/(tabs)/_layout.tsx`, `app/join/[code].tsx`, `lib/inviteLinks.ts`,
  `lib/analyticsTraits.ts` and the files cited above, at `f1dcad5b`. The "after this branch" notes were re-checked on
  12 Oct against the final working tree (`app/voice-expense.tsx`, `app/siri-action.tsx`, `lib/expenseJourney.ts`,
  `lib/analyticsCatalogue.ts`, `scripts/posthog/featureAvailability.json`, `scripts/posthog/setup.mjs`).
