# 05 · Weekly review: a 30-minute improvement loop

> **Status, 12 Oct 2026.** This is a process and a set of templates. Nothing is scheduled and nothing runs on its own.
> The new measurement (expense journey events, `analytics_schema`, `ota_update_id`, `app_environment`, `$os_name`,
> `local_hour`) is **implemented in this branch** (`feat/behaviour-intelligence-2026-10`, worktree
> `STASH_AI-behaviour-intel`) and tested locally only: not committed, not deployed, no OTA. **It collects data only
> after an OTA/build reaches users.** No PostHog setting or dashboard, Supabase object or edge function has been
> changed. The v2 DB scorecard already runs on existing data (first read-only run 12 Oct: `04-baseline-2026-10-11.md`
> §12). The PostHog side does not: no v2 HogQL has run live, because the PostHog personal API key was rejected (403)
> on 12 Oct. Until an OTA reaches users, much of step 1 will answer "evidence gap". That is the correct answer, not a
> failure of the review.

**Labels used throughout**

| Label | Meaning |
|---|---|
| **[OBS]** | Observed: a live number (PostHog HogQL or Supabase SQL) or a code fact (`path:line`) |
| **[SELF]** | Self-reported: what a person told us through a fixed answer list |
| **[HYP]** | Hypothesis: our explanation. Never stored as an event or property |

Three kinds of absence are never merged:

- **Missing data:** the app never sends it.
- **No observed use:** it can be sent, but zero or almost zero happened.
- **Feature unavailable:** this person, platform or build cannot do it.

Live numbers below were pulled on 2026-10-11. PostHog figures are non-internal persons and Supabase figures are real
accounts, unless stated otherwise. The rules come from the v1 measurement design. Where the final design and the
earlier metrics design differ, the final design wins.

---

## The 30 minutes at a glance

| Step | Min | You leave with |
|---|---|---|
| 1. Health and release coverage | 5 | The charts you may read this week, and the ones you may not |
| 2. Outcomes and cohorts | 5 | The headline in three lines |
| 3. Largest credible loss | 4 | One named loss, with a people count |
| 4. Inspect journey and feedback | 5 | Where it breaks, and for whom |
| 5. Classify | 2 | One class |
| 6. Prioritise | 3 | A ranked shortlist |
| 7. Choose 1–3 improvements | 3 | Briefs with guardrails |
| 8. Measure what shipped | 3 | Keep, iterate or revert for each running brief |

**When:** Monday after 12:00 UTC. By then last week is complete in every user's time zone. Read PostHog week W−1 as
*provisional* and re-read W−2 as *final*. Late data is real: custom events arrive at p50 5 s and p99 81 s, but `$screen`
has a p99 of about 2 days and lifecycle events about 6 days [OBS, PostHog, 30 days].

**Inputs**

| Input | Today | Once this branch lands and the owner applies it |
|---|---|---|
| DB scorecard | `scripts/ops/scorecard/*.sql` + `render.ts` (v1 definitions) | v2 files in this branch, read by the same `render.ts`: `weekly_money_task_users_v2.sql`, `activation_v2.sql`, `value_retention_v2.sql`, `timing_v2.sql`. They run today on existing data (first run 12 Oct) |
| PostHog slices | existing scorecard `.hogql` files | `expense_journeys_v2.hogql`, `measurement_coverage_v2.hogql` (one UTC ISO week per run; not yet run live) |
| Dashboards | existing launch dashboards (some tiles mislead: exposure counted as use, trials counted as paid) | "Stash v2 · Expense journeys" (J1–J9) and "Stash v2 · Measurement health" (H1–H3). They exist only after the owner runs `setup.mjs --dry-run`, then `--verify` (needs a valid personal API key), then `--apply` |
| Revenue | RevenueCat export `revenue.json` (owner) | same. If missing the cell says `pending`, never 0 |

---

## Step 1. Can this week's data be trusted? (5 min)

Check these in order.

| Check | Healthy | If not |
|---|---|---|
| **Privacy guard** (H3): keys outside the catalogue, numbers on keys that should be bands, long strings | 0 rows | **Stop.** Treat it as an incident |
| **Coverage** (H1): signed-in weekly active people sending `analytics_schema ≥ 2`, per `$os_name` and per `ota_update_id` | ≥ 80% on that platform | That platform's v2 journey charts are `partial coverage`. Use the DB scorecard only |
| **Population and environment** (H2): `app_environment = production`, `$is_emulator` not true, internal and anonymous shares | Canonical charts filtered `APP AND REAL AND V2 AND PROD_V2` | Don't read any chart that lacks these filters |
| **Delivery** (H2): people with `analytics_delivery_issue` | No rise beyond the noise rule (step 2) | Treat any journey drop as possible data loss first |
| **Reconciliation** (after cutover only): PostHog people with a durable `server_confirmed` expense journey vs DB accounts with expense-family tasks, same week, printed side by side | Between 0.9 and 1.1. `render.ts` applies this band (from the earlier metrics design; the final design set none) | Mark every PostHog journey chart that week `partial coverage` (`render.ts` does this) |
| **Releases** this week: a new `ota_update_id` or binary | Annotated on the charts | Don't compare journey metrics week on week across it. Use step 8 |
| **Definition change** (classification v2, cutover) | Annotated | Never chain old and new series into one line |
| **Owner inputs** (`revenue.json`, store downloads) | Present | `pending` |

**Rules that stop the review**

1. Any privacy-guard row: stop the product review and spend the session on the incident.
2. After cutover (a platform has reached 80% coverage): if coverage then falls below 80% on every platform that had
   cut over, or reconciliation falls outside 0.9–1.1, or delivery issues are rising, spend the session on
   measurement repair, not product changes. You cannot rank losses you cannot see.
3. Before cutover (today), low coverage does not stop the review. PostHog journey charts are simply an evidence gap,
   and the review runs on the DB scorecard.
4. Otherwise carry on, with the list of untrusted charts written at the top of the week's report.

**Where things stand today** [OBS]

- v2 coverage is **0%**. No bundle in users' hands sends `analytics_schema` yet. Every v2 journey chart is an evidence
  gap until an OTA reaches people.
- **No OS, emulator or environment marker** exists on any app event. `$os` is null on all 21,720 non-internal app
  events in 30 days because `expo-device` is not installed [OBS, PostHog + code]. This is missing data. The platform can
  only be guessed from build numbers. [HYP] Dev builds and simulators probably write into the production project:
  the local `.env` has PostHog token and host lines (values not read), Expo loads `.env` for the app config, and
  nothing marks dev traffic.
- **`$app_version` is the native binary, not the JS bundle,** so OTA reach cannot be measured today (missing data).
- **Internal traffic is about half of app events:** 8 internal people sent 21,878 app events, against 21,713 from 203
  other people [OBS, PostHog, 30 days]. Any chart without the internal filter is half your own testing.
- **Most app people are never identified:** 131 of 203 (65%) non-internal app people in 30 days never identified
  (signed in) [OBS, PostHog].
- **Legacy expense events undercount:** PostHog saw 22 typed or Atlas `transaction_logged` events from 6 people,
  against 43 logged-spend rows from 8 accounts in the DB [OBS, PostHog + Supabase, 30 days]. Use the DB for counts.

So today the review runs on the DB scorecard plus code-level findings. PostHog journey questions stay "evidence gap"
until coverage passes 80% on a platform.

---

## Step 2. Outcome scorecard and cohort changes (5 min)

Read only these, in this order. The source is Supabase unless stated and the unit is the account.

| Read | Short definition | Note |
|---|---|---|
| **WMTU**: new / retained / reactivated / churned | Accounts with ≥ 1 strict money task in the local ISO week | `churned` only once the week is complete |
| **Returning WMTU** | Retained + reactivated | The headline sub-number |
| **L28 money-task users** | ≥ 1 task in the last 28 complete local days | Stops monthly jobs (pots, imports) reading as churn |
| **Activation (A2.v2)** | First money task within 7 local days of sign-up | Calendar-month cohorts, plus the last 4 cohorts pooled with n/d and a Wilson interval. Closed windows only |
| **W4 and L28 retention** | Task on days 22–28; block-to-block L28 | Mature cohorts only |
| **Expense loggers and depth** | Typed-expense loggers, and those on 2+ local days in the week | Imports on their own row. The file prints 2+ days, not the design's 1 / 2–3 / 4+ bands |
| **Money** | RevenueCat subs, MRR, new paid, trials | RevenueCat only. Never `is_pro`, `subscription_*` or `stash_pro` (which also marks trials) |
| **Deletions** | `account_deletion_survey` people, printed beside retention | Deleted accounts leave DB denominators, so DB rates read high |

**How to read a change**

- A count change a → b is **noise** unless |a − b| > 2·√(a + b). For example 8 → 14 is noise (6 < 9.4).
- A rate with a denominator under 20 prints counts only, status `insufficient sample`.
- Read a threshold (for example W4 ≥ 15%) only at ≥ 50 fully observed accounts.
- A trend needs 3 complete periods in the same direction.
- A cell under 5 people prints `<5`.

**Scale today** [OBS, Supabase, 30 days]

- 12 real accounts were created.
- 43 logged-spend rows came from 8 accounts. One account holds 27 of the 56 manual expense rows (48%).
- There were 328 strict money actions, of which 247 (75%) were scan-import rows from 2 accounts.
- First v2 scorecard, 12 Oct (`04-baseline-2026-10-11.md` §12): WMTU 2 to 7 accounts in each complete local week
  since 24 Aug; L28 15 accounts; A2.v2 14 of 120 (Jun–Sep sign-ups pooled); W4 1 of 226 mature sign-ups.

At this scale, read people counts and never actions per user. Expect most rate cells to say `insufficient sample`.

**Survivorship** [OBS, PostHog + Supabase, 90 days]: 24 `account_deletion_survey` events from 23 people, against 52
real sign-ups. These are deletion *attempts*, because the survey fires before the server call. They are still frequent
enough that DB retention reads too high.

---

## Step 3. The largest credible loss of user value (4 min)

**Value** is a persisted money task. Opens, screens, taps and anything `*_shown` are never value.

A **loss** means eligible people set out to do a money task and did not end with it durably saved, or lost it
afterwards. Count people, not events.

**Where losses show up** (v2, once coverage passes)

- **J1 completion by entry point:** people with a matured `user_open` journey but no durable one. `pending` (queued,
  under 7 days old) is its own column, not a loss.
- **J3 failures** by `error_code`.
- **J4 assisted → typed fallback:** a scan or voice attempt failed, then the person typed it.
- **J5 offline durability:** rows parked or still unresolved at 7 days, plus discards per sign-out.
- **DB:** churned WMTU and activation non-completers.

Compare like with like:

- Completion is read for `start_kind = user_open` only.
- Statement backfill is read as offer acceptance.
- Atlas is read as save success only.

**A loss is credible only if all of these hold**

1. Its source passed step 1.
2. It involves ≥ 5 people.
3. It passes the noise rule or repeats in two consecutive weeks.
4. A release, a definition change, internal traffic or one heavy account does not explain it. If one account carries
   more than 25% of the volume, say so.
5. It is about value, not exposure.
6. The feature was available to those people.

**A loss that looks real but is not credible yet** [OBS, PostHog, 30 days]: Home `log_sheet_opened` 30 opens from 7
people, then `transaction_logged` 18 events from 4 people. It is tempting to call this "3 of 7 Home openers didn't
log", but the reading fails on three counts:

- `log_sheet_opened` also counts opens hidden behind the Face ID vault.
- `transaction_logged` is a legacy event: it also fires for saves that are only queued offline (with no flag saying
  so), mixes in income and fires once per scan row.
- The rate's denominator (7 people) is below the floor of 20, and 4 people is below the 5-person cell floor.

Record it as an evidence gap. J1 answers it after cutover.

Pick **one** loss. If nothing is credible, this week's "loss" is the biggest evidence gap.

---

## Step 4. Inspect the affected journey and feedback (5 min)

For the chosen loss, work through these in order.

1. **Where it stops:** `last_stage`, `exit_via`, `surfaces_path`, `methods_path`, `attempt_count`, `error_code` and
   `background_count` on `expense_journey_ended`.
2. **For whom:** `$os_name`, `ota_update_id`, `entry_point`, `net` (offline?), first-week vs established, and market.
   Use at most two dimensions at once.
3. **When:** local day-part, weekday or weekend. Separate reminder-initiated starts (`entry_point = push_quick_add`,
   or a `notification_opened` ≤ 60 min before) from self-initiated ones.
4. **What came just before:** `prev_journey_outcome` and `prev_had_error` show whether this was a retry within 30 min
   of a failure.
5. **What people said [SELF]:** use the feedback card (`expense_log.intent`) only if it is enabled. It is shown only
   after an online Quick Expense save, to accounts at least 72 h old, so it says nothing about first-day users or
   other surfaces. Read it only at ≥ 20 answers and print the response rate. The card is **disabled by default**:
   with no config row it is "control disabled", not "nobody answered". Other [SELF] sources are the
   onboarding swipe answers (new-user intent) and exit-survey reason codes. Never merge [SELF] with [OBS] counts, and
   never extrapolate to people who did not answer.
6. **Walk it yourself:** run the journey on an internal phone with a release build and watch PostHog Live events,
   using the release-device checklist. Many gaps show on the first try.

Do not open individual people's money data. Everything this step needs is aggregate.

---

## Step 5. Classify (2 min)

Ask these questions in order and **stop at the first yes**. Evidence comes first, because a loss you cannot see
properly cannot be fixed with confidence.

1. **Evidence gap.** Can the data see it at all?
2. **Eligibility.** Could these people do it?
3. **Reliability.** Did the system fail?
4. **Usability.** They started and no system error happened, but they could not or did not finish.
5. **Discoverability.** They were eligible and never started.

How to tell the classes apart. The field names are prepared in this branch and carry data only after the OTA.

| Class | What it looks like in the data | Usual response |
|---|---|---|
| **Evidence gap** | The event or property is never sent; coverage < 80%; reconciliation outside 0.9–1.1; a legacy event with the wrong meaning; sample below floor; a release or definition change explains it | Instrument, fix the filter, or wait |
| **Eligibility** | `last_stage` is `gate_pro`, `gate_offline`, `gate_permission` or `unavailable` (a missing dictation module shows here; `dictation_unavailable` is in the code list but nothing sends it); `error_code` is `pro_required`, `mic_permission` or `push_no_fcm`; `block_reason = offline_card_unavailable`; `scan_access = locked`; a flag is off or the platform or build can't do it | A policy decision (gate, copy, platform), not a bug fix |
| **Reliability** | Capture `outcome = error`; save `failed`, `partial` or `unconfirmed` (a `partial` save still ends the journey `partially_saved`, which J1 counts as saved); journey `failed` or `unconfirmed`; `offline_record_resolved` = `parked`; `offline_queue_discarded`; `balance_checkin_failed`; reconstructed `unconfirmed` at `saving_server`; `error_code` such as `network`, `timeout`, `server`, `auth` or `parse` | Fix the failing class first |
| **Usability** | save `outcome = blocked` with `block_reason` `invalid_amount`, `missing_name` or `nothing_included`; `abandoned` with `had_amount` true (Quick Expense) and `exit_via` `close_button`, `backdrop`, `system_back` or `header_back` at `form`, `review` or `reconcile`; frequent `corrected_fields`; `expense_record_changed{amount_change:'decimal_slip'}`; typed fallback after a `cancelled` scan; long `form_ms` | Remove a step, prefill, clearer copy or defaults |
| **Discoverability** | Few eligible people start; starts concentrated on one `entry_point`; completion once started at or above peers | Move or label the entry point |

**Cases that need a closer look**

- **Scan `empty` vs `unparseable`:** either the model failed (reliability) or the image was wrong (usability). Today
  users see the same message for both (backlog B8). Check `response_shape` and `image_source`, then reproduce.
- **`abandoned_unreported`** (no end event): either the app was killed or data is missing. Investigate before
  classifying.
- **The 402 free-scan wall** is a gate (eligibility), not a failure, even though the legacy `statement_scan_failed`
  counts it as one.

**The three absence types, with real examples** [OBS]

| Type | Example (11 Oct 2026) |
|---|---|
| **Missing data** | Profile sign-out sends no `sign_out` (worked example below); no `$os` on any app event |
| **No observed use** | 0 real users have transaction rules, although the rules engine exists in the DB; 0 "Payday auto-save" rows in 90 days [Supabase]; 0 `paywall.purchase` taps in 90 days [PostHog] |
| **Feature unavailable** | Android push: 63 non-internal users have push tokens, all iOS and none Android [Supabase]; the Android build has no FCM config. Tax, complaints, credit health, debt help, summer challenge and open banking are gated off (`lib/featureGates.ts:26-33`, `app.config.js:77`, `app.config.js:104`) |

---

## Step 6. Prioritise (3 min)

> **Priority = (affected eligible people per week × severity × confidence × benefit) ÷ effort/cost**

These are working scales, for ordering the shortlist rather than for precision.

| Factor | 1 | 2 | 3 |
|---|---|---|---|
| **Severity** | Slowed; needed a retry or workaround | Task blocked | Money record lost or wrong without the person knowing |
| **Benefit** | Other journeys | Core expense path, established users | Core expense path in the first week (activation) |
| **Effort/cost** | OTA-safe JS, about a day | Several days, or device QA across many states | Native build, store review, server deploy, legal or owner action |

**Confidence:**

- **1:** [OBS] v2 data that passed step 1 and repeated across two weeks.
- **0.5:** [OBS] seen once, legacy data, or code-verified with no live count.
- **0.25:** [HYP] or [SELF] only.

**Rules**

- Count people, not events, and only eligible people.
- When the people count is missing data, the item cannot be scored as a product fix. It goes on the evidence-gap list
  instead, ranked by severity ÷ the cost of measuring it.
- Below 5 people, write `<5` and use 4 for ordering.
- On a tie, prefer the reversible change, then the one that also closes an evidence gap.

---

## Step 7. Choose 1–3 improvements (3 min)

- Choose **one to three**, never more, and change one thing per journey per release. Otherwise a readout cannot tell
  which change did what.
- Every change gets the improvement brief (below) **before** release.
- **Guardrails** that always apply:
  - returning WMTU;
  - durable completion (no rise in `failed` or `unconfirmed`);
  - offline durability;
  - the scan-bank-app fast path, offline manual entry and the Pro promotion/expiry CTA still work;
  - analytics never blocks rendering, scanning, saving, sign-in or purchases;
  - the privacy guard stays at 0 rows.
- UI changes meet `docs/design/PRINCIPLES.md`: one primary action, and delete before you add.
- OTA changes follow the OTA safety process: `npm run ota:prepare` / `ota:publish`, `npm run test:release` and a
  release-device test, never a bare `eas update`. Preparing a fix does not authorise publishing it.

---

## Step 8. Measure after shipping (3 min per running brief)

**The OTA bundle-split caveat.** Read this before any OTA readout.

- `fallbackToCacheTimeout: 0` (`app.json:11`): a new bundle downloads in the background and runs only from the
  **next cold start**. So people on the new bundle are selected for having opened the app again, and early updaters are
  more engaged anyway.
- `runtimeVersion` policy `appVersion` (`app.json:6-8`): an OTA reaches only the binary version it was published for.
  iOS and Android run different binaries, so their coverage can differ; read each `$os_name` separately.

Therefore:

- Use the new-vs-old `ota_update_id` split **only for journey-conditional metrics**: completion per started `user_open`
  journey, `form_ms`, error rate and fallback rate. Match the two groups on prior-week value days.
- Read retention, return and WMTU by **calendar before/after**, with ≥ 2 complete local weeks on each side. The
  alternative is a **difference-in-differences** against the platform or market that did not get the OTA.
- A server-only change has no bundle split. Read it before/after.

**Observation windows**

| Metric | Earliest read | Minimum sample |
|---|---|---|
| Journey completion, errors, fallback, `form_ms` | Journeys ≥ 24 h old; failures once their window has closed | ≥ 30 exposed accounts per arm for a verdict, else `directional` |
| Offline durability | 7 days after the queued save | Denominator ≥ 20 queued saves for a rate |
| Activation (A2.v2) | 7 local days after each member's sign-up | Counts and a Wilson interval; thresholds only at ≥ 50 |
| Retention, WMTU, return | 2 complete local weeks each side | Noise rule on counts |
| Gate → paid | Gates older than 7 days | RevenueCat truth |
| [SELF] answers | — | ≥ 20 answers, shown with the response rate |

**Decision rule** (write it into the brief before release)

- **Keep:** the primary outcome moved the expected way beyond noise (the count rule, or outside the baseline's
  Wilson 95% interval for a rate) and no guardrail worsened beyond noise.
- **Iterate:** right direction, but within noise or only `directional`.
- **Revert:** any guardrail worsened beyond noise, a new data-loss signal appeared, or a privacy-guard row appeared.
- **Inconclusive at the readout date:** extend once, by the same window. Then record "no detectable effect at this
  scale" and move on. Repeated peeking turns noise into findings.

---

## Feature decision matrix (by hand, not automated)

v1 does not compute feature verdicts. Registry `kinds`, value linkage and the automated matrix are deferred. Use this
table by hand when a question about a whole feature comes up.

- **Compare with peers of the same cadence** and live status, using their quartiles rather than fixed percentages:
  - Weekly: expense logging, the weekly plan.
  - Monthly: goals, pots, budgets, statement import.
  - Ad hoc: Atlas, Solon.

  The only absolute numbers are the sample floors.
- **Two blocks.** A verdict needs the same pattern in two consecutive blocks: 4 weeks each, or 8 weeks for monthly
  features. Until then the verdict is "collect evidence".
- **Use means completion.** Exposure, opens and starts never count as use.

| Verdict | Pattern | Floor | Typical action |
|---|---|---|---|
| **Improve reliability** | Failures are the biggest loss between start and completion, or the failure share is in the peers' top quartile | ≥ 20 starts | Fix the failing class |
| **Simplify** | Completed ÷ started is in the bottom quartile; abandonment, not failure, dominates and is concentrated at one step | ≥ 20 starts | Remove a step, prefill, better default |
| **Improve discovery** | Exposed ÷ eligible is in the bottom quartile, while opened ÷ exposed and completed ÷ started are at or above median | ≥ 30 eligible, ≥ 10 exposed | Move or label the entry point |
| **Deepen value** | Completed ÷ started at or above median; repeated ÷ completed in the bottom quartile for its cadence | ≥ 10 completers with closed repeat windows | Add the next step after first use |
| **Investigate** | Signals conflict, exposure is not instrumented, coverage < 80%, or a recent release changed the flow | — | Inspect the journey, reproduce it, read [SELF] |
| **Maintain** | No step in the bottom quartile; repeat at or above median | Floors met | Leave alone and monitor |
| **Consider retiring** | Live for ≥ 2 blocks; exposed ≥ 30; started ÷ exposed **and** repeated ÷ completed both in the bottom quartile; no segment where it ranks in the top half; nothing depends on it; maintenance cost recorded | As listed | Owner decision on an evidence pack. First a reversible step (hide or move) with a pre-registered readout; never retire on reach alone |
| **Unavailable** | Not live for that population | — | No verdict |

**There are no automatic deletion rules.** The old digest rule (`scripts/posthog/digestRules.cjs:95-100`) printed
"Remove" for complaints, debt help, tax and pots using reach and age alone
(`docs/insights/digest-2026-09-29.md:41-44`). None of the four had the evidence for that verdict:

- Complaints, debt help and tax are gated off (`lib/featureGates.ts:26-33`, `app.config.js:104`). That is feature
  unavailable, not no use.
- Pots was measured with its screen booked to budgets in the feature map, so its reach was understated.
- The small-sample tag used the 30-day active-user count rather than the feature's own users, so "0 people" lines
  were never flagged as small samples.

**Today** [OBS]: most feature ladders cannot be computed. Home impression events are not tied to screen focus, so
exposure is unreliable, and v2 coverage is 0%. Most features therefore sit at "investigate" or "unavailable".

---

## Templates

### Insight template

```markdown
### Insight: <one line in plain words>
- Observation: <what happened>                          Evidence: [OBS] / [SELF] / [HYP]
- Absence type, if any: missing data / no observed use / feature unavailable / n.a.
- Population and denominator: <who; n/d; real accounts or signed-in persons; internal excluded>
- Period: <local ISO weeks or dates; complete or provisional>
- Source and query: <Supabase file or HogQL name, run date>
- Confidence and limitations: <low / medium / high, because …: coverage, sample, heavy account, release mix>
- Plausible explanations: <2–3, each marked [HYP]>
- Next validation step: <the cheapest check that could prove this wrong>
- Recommended decision: <fix / instrument / wait / no action>; revisit on <date>
```

### Improvement brief template

Fill this sentence exactly:

> For [population], [evidence] suggests [problem]. We hypothesise [change] will improve [specific outcome] from
> [verified baseline] toward [justified target], without worsening [guardrails]. Evaluate using [method], after
> [required observation/sample]. If the evidence is inconclusive, [next step].

Then add four lines underneath:

- Exposure definition (`ota_update_id`, release date, or accounts created after release).
- Readout date.
- Decision rule (keep / iterate / revert, from step 8).
- Result, filled in at readout.

The **verified baseline** must be a measured number with its date and source. If you don't have one, the brief is not
ready: measure first.

### Founder weekly report template

A template only; nothing is scheduled.

```markdown
# Stash week <ISO week, dates>   (data as of <Mon 12:00 UTC>; health: <green / amber: untrusted charts>)

## Most important changes
- <metric>: <a → b> (<noise / signal>), <source, date>
- …

## Three evidence-backed opportunities
1. <loss>: <people/week>, class <…>, confidence <…>, evidence <[OBS] / [SELF]>, brief <link, or "not ready: baseline missing">
2. …
3. …

## Known blind spots
- <missing data / partial coverage / insufficient sample / pending owner input>

## Next action
- <one thing, who, by when>
```

---

## Worked example: one pass through the loop

> **EXAMPLE.** The observation is real (11 Oct 2026). The choices are illustrative and need the owner's decision.

**Step 1, health.** v2 coverage is 0%, so PostHog journey charts can't be read. Only legacy events and code are
available.

**Step 3, candidate loss.** Sign-outs look extremely rare [OBS, PostHog HogQL, 90 days to 2026-10-11]:

| Event | Non-internal | Internal |
|---|---|---|
| `sign_out` | 2 events / 2 people | 3 events / 1 person |
| `sign_in` | 58 events / 54 people | 127 events / 7 people |

**Step 4, inspect the journey** [OBS, code]

- The Profile "Sign out" button runs `_doSignOut` (`app/(tabs)/profile.tsx:418-433`). It clears AsyncStorage (`:423`)
  and then calls `supabase.auth.signOut()`.
- The `sign_out` event exists only in `AuthContext.signOut` (`context/AuthContext.tsx:741`; builder
  `lib/analytics.ts:210`), which this button never calls.
- The same `AsyncStorage.clear()` deletes the offline queue and its dead-letter list (`lib/offlineQueue.ts:97-98`).
- A Quick Expense saved offline has already sent `transaction_logged` and `activated` at enqueue
  (`components/QuickExpenseModal.tsx:437-440`). If it is still unsynced at sign-out, it is gone.
- Account deletion runs the same clear (`app/(tabs)/profile.tsx:512`).
- Corroboration [OBS, PostHog, 90 days]: `activated` fired twice for 3 non-internal people and once for 46. That is
  consistent with the same clear wiping the per-install flag.

**Step 5, classify.** This is an **evidence gap** first. The sign-out count is missing data, not "people rarely sign
out". Underneath it sits a **reliability** defect (backlog B1: unsynced expenses destroyed on sign-out) whose size is
unknown.

**Step 6, prioritise.**

- The people count is missing data, so the product fix cannot be scored yet.
- As an evidence gap it ranks high: severity 3 (a possible silent loss of money records) at low cost. The measurement
  is already prepared in this branch: `sign_out{surface:'profile'}`, `identity_reset{cause}` and
  `offline_queue_discarded`. It still needs an OTA before it collects anything.

**Step 7, choose.** Brief A ships the measurement. Brief B, the fix, waits for a baseline.

**The insight, filled in**

```markdown
### Insight: Profile sign-outs are invisible, and they may delete unsynced expenses
- Observation: sign_out 2 events / 2 people vs sign_in 58 / 54 (non-internal). The Profile button never sends sign_out
  and clears the offline queue.                       Evidence: [OBS] PostHog + code
- Absence type: missing data (sign_out from Profile is never sent)
- Population and denominator: non-internal PostHog persons; no valid denominator for sign-outs exists yet
- Period: 90 days to 2026-10-11 (complete)
- Source and query: PostHog HogQL event counts, run 2026-10-11; app/(tabs)/profile.tsx:418-433,
  context/AuthContext.tsx:741, lib/offlineQueue.ts:97-98
- Confidence and limitations: high that sign-outs are unrecorded (code path); unknown how many expenses are lost
  (missing data)
- Plausible explanations: [HYP] most sign-outs use the Profile button; [HYP] few people sign out with unsynced rows
- Next validation step: release-device check with one queued and one parked expense, then Profile sign-out
- Recommended decision: instrument (already prepared); hold the product fix until a baseline exists. Revisit 2 weeks
  after the OTA reaches ≥ 80% of a platform
```

**Brief A, filled in**

> For signed-in people who sign out from Profile, a `sign_out` / `sign_in` count of 2 vs 58 (90 days, non-internal,
> PostHog, 11 Oct 2026) and the code path at `app/(tabs)/profile.tsx:418-433` suggest that Profile sign-outs are never
> recorded and that unsynced offline expenses are deleted without trace. We hypothesise shipping the prepared sign-out
> measurement (`sign_out{surface:'profile'}`, `identity_reset{cause:'user_sign_out'}`, `offline_queue_discarded`) will
> improve the share of Profile sign-outs that are recorded from 0 (the button sends nothing, by code) toward one
> `sign_out` (any `surface`) for every `identity_reset{cause:'user_sign_out'}` on v2 bundles (in this branch all
> three sign-out paths, `profile`, `delete_save_step` and `username_gate`, note this cause), without worsening
> sign-out itself (same clearing order, same alerts, no added wait), crash-free sessions or the privacy guard. Evaluate
> using the release-device check (one queued and one parked expense, then Profile sign-out, expecting, in this order,
> `sign_out{surface:'profile'}`, `offline_queue_discarded{pending_band:'1', parked_band:'1', read_ok:true}` and
> `identity_reset{cause:'user_sign_out'}`), then live counts per `$os_name` on v2 bundles, after two complete local
> weeks at ≥ 80% coverage on that platform. If the evidence is inconclusive, repeat the device check on the other
> platform and count `sign_out` without `identity_reset` (the offline sign-out failure, B10) before trusting the ratio.

**Brief B (the B1 fix): not ready.**

- Its baseline (`offline_queue_discarded{reason:'sign_out'}` ÷ `sign_out{clears_local_data:true}`, that is, the
  share of storage-clearing sign-outs that destroyed unsynced rows) is missing data today. The discard event is sent
  only when rows existed or the read failed, so the ratio is a direct loss rate.
- Write it once Brief A has produced a measured rate with a denominator of at least 20 sign-outs. Below that, report
  counts only.
- Do not invent a target before then.

**How this week's report would read** (blind spots only)

- No OS, environment or OTA bundle on events. v2 coverage is 0% until an OTA reaches users.
- Expense failures, abandonment and offline sync outcomes are not instrumented on live bundles.
- Sign-outs from Profile are not recorded, and the possible loss of unsynced expenses is unmeasured.
- Client `subscription_started` has had 0 events in 90 days, while 4 real accounts gained a Pro billing marker (which
  can also mean a trial). Payer truth is RevenueCat.

### A second, shorter example: the weighting trap

```markdown
### Insight: "Money actions" measure two people's imports, not behaviour
- Observation: 328 strict money actions in 30 days; 247 (75%) were scan-import rows from 2 accounts. The rest:
  money_out 34 / 5 accounts, balance_correction 25 / 12, goal_contribution 10 / 7, money_in 7 / 3,
  pot_move 3 / 1, plans 2                                Evidence: [OBS] Supabase
- Absence type: n.a.
- Population and denominator: real accounts; denominator = strict actions (task-weighted)
- Period: 30 days to 2026-10-11
- Source and query: Supabase SQL over the canonical money-action view (`analytics.money_action_candidates`, strict),
  run 2026-10-11
- Confidence and limitations: high for the counts; one account's statement imports alone wrote 238 rows in 30 days
- Plausible explanations: [HYP] one-off history backfills when people first try import
- Next validation step: re-run with classification v2 batching (one task per 5-minute import batch) and print the
  top account's share
- Recommended decision: never report "actions per user"; read people-weighted WMTU, which a single import cannot
  inflate; show a concentration warning whenever one account is > 25% of a task-weighted view
```
