# Goals: help people take the next saving step

Status: revised proposal, 5 November 2026. Planning only; no app, database, notification, or release changes.

## Decisions already made

- Goal reminders default on, with a visible way to turn them off and device permission respected.
- Keep secondary goal tools under **More goal options**, rather than removing them.
- Leave round-ups untouched until Stash handles real money.

## What this revision changes

The first plan focused on creation, tidier screens, and payday notifications. The stronger version connects an achievable plan to a first recorded contribution, a timely return, and an easy adjustment when circumstances change. Existing goals need this journey too.

Reviewed remote main at `810cd4a3b3d612958ba47273c740e29eb50b720c`, verified against the remote on 5 November. The shared checkout is on a different branch with unrelated edits; it was not used as the implementation baseline. Source review is not evidence of which app version users currently run.

Corrections to the earlier review:

- Budget-aware amounts, finish projections, checkpoints, hardship states, and plan impact previews already exist in the goal coach. Reuse them instead of introducing a second planner.
- Goal detail already styles several secondary actions quietly and hides a duplicate Add savings button in some states. The remaining work is consolidation and clearer hierarchy, not replacing uniformly competing buttons.
- `goal_plans.reminders` currently accepts only `in_app` or `off`. Push requires an explicit preference/schema design, compatible client handling, a scheduler, delivery records, and routing. It is not just one new function.
- “Save £18 every payday” and “Move £12 to Laptop” imply money movement. Stash currently records savings and changes tracked balances; it does not perform that bank transfer.
- The earlier approximate all-time repeat-contribution count is not a measured first-30-days retention rate. Treat the historical usage snapshot as a lead, not a validated baseline or proof of why people stop.

## The proposed experience

### 1. Choose a manageable plan

After creating a goal, show a compact plan proposal using the existing coach. Save the goal first so declining or failing plan setup never loses it. Offer the same proposal when opening an existing goal without a plan; do not force setup on every visit.

Show the amount, cadence, first date, conditional finish date, reminder status, and effect on the dashboard spending figure before acceptance. Primary action: **Use this plan**. Secondary text action: **Set up later**. Supporting copy: “Stash tracks your savings. No money moves.”

Default to the known pay schedule where appropriate. Keep weekly, fortnightly, monthly, and irregular-income options. Do not treat the existing unscheduled `when_paid` value as a dated payday schedule. If payday is unknown, let the person choose a date or keep the plan unscheduled; never invent an income event.

Separate “needed to reach your date” from “estimated room in your budget.” Reuse the existing allowance for bills, everyday spending, other goals, and a buffer. Show the resulting later date when the requested pace does not fit. With insufficient evidence, ask for a chosen amount and say affordability has not been checked. Do not substitute an arbitrary percentage of income.

Existing plans keep their agreed amounts and dates. Do not silently enrol existing unplanned goals or rewrite a plan as a side effect of a new suggestion.

### 2. Make recording savings consistent

Use one contribution flow and mutation contract from the list, detail, and notification entry points. Reuse the personal-goal path's request-id protection, while preserving shared-goal membership, currency, withdrawal, and permission rules.

The action **Record £18 saved** opens a review sheet; it does not immediately write a contribution. Show the entered amount and currency, goal-currency equivalent when needed, and tracked wallet effect. Keep an editable amount. Explain that the user is recording money already set aside outside Stash. Confirm with **Record savings**.

Prefill the remaining scheduled amount, capped at the goal remainder; take partial contributions into account. For a different source currency, convert and show both amounts rather than relabelling the plan amount. Do not make a positive suggestion when the goal is complete.

Preserve existing access rules. Check whether users are prevented from recording by expired access, write errors, or currency failures before attributing every abandoned attempt to low motivation. A savings reminder must not promise a one-tap action that the recipient cannot access.

Record once after a confirmed response; preserve the draft and request id after an uncertain response. Distinguish money recorded at goal creation from a new contribution, and avoid deducting an existing saved balance from the wallet again.

### 3. One useful next step, depending on the situation

Keep saved amount, target, remaining amount, and plan summary together near the top. Let the existing coach choose the main action:

| Situation | Dominant action |
| --- | --- |
| No plan, room available or unknown | Set up a saving plan / Choose an amount |
| Scheduled contribution due | Record £X saved |
| Budget looks too tight | Adjust plan |
| Goal date passed | Review plan and date |
| Contribution just recorded | Success acknowledgement; no immediate demand for more |
| Goal complete | Completion acknowledgement; no saving demand |

Keep manual recording reachable as a quiet alternative when setup or adjustment is primary. Put priority, retention, sharing, sub-goals, and other management tools under **More goal options** with a descriptive summary. Keep selected settings and their financial effects visible where they affect a decision. Keep access to history and corrections discoverable.

Merge duplicate activity presentations without losing contribution details, withdrawals, or undo access. For a distant goal, reuse the existing small checkpoint suggestion: a reachable saved total can be more useful than waiting for 25% of a large target. Do not introduce another milestone system.

### 4. Include the return visit in the first useful release

Build default-on reminders alongside the improved contribution journey, before optional milestone embellishments or weekly sweeps. Default payday-aligned plans to payday reminders; other scheduled plans use their agreed dates. Unscheduled plans cannot receive a reliable payday reminder without a known date or income event.

Show **Reminders on · next [date]** before accepting a plan, with a clear off control. When phone notifications are unavailable, state that plainly and retain the in-app due state. Request OS permission in the context of plan setup, rather than interrupting unrelated work.

For existing plans, introduce the new capability visibly. Preserve explicit off choices and snoozes. Do not reinterpret an older client's `in_app` write as permission to overwrite a new push preference; define an additive, backward-compatible preference and migration policy.

Notify only for eligible, active, accessible, unfinished goals with something left to record for the relevant period. Suppress a reminder after a sufficient contribution, during snooze, or after membership loss. Re-read current state when opening the notification. A tap opens review; it never records money by itself.

Prevent scheduler retries from repeatedly submitting the same reminder with a durable unique key for the user and reminder period, plus delivery state. Handle uncertain provider responses explicitly; do not promise exactly-once phone delivery. Bundle several goals due together into one notification and apply a per-user frequency cap, so creating more goals does not multiply interruptions. Use local dates and daylight-saving-safe scheduling. Default lock-screen copy should avoid exposing private goal names or amounts; show specifics after opening the app.

### 5. Make changing course easy

Offer a smaller amount or a later start/date in the existing adjustment sheet. Never raise a planned contribution automatically to make up missed periods. Base a suggested finish date on the chosen sustainable schedule. Only say “At your recent pace” when a documented evidence window supports it; a single deposit or no history is not a reliable observed pace.

Separate **Skip this reminder** from **Change my plan**. The current snooze hides prompts but does not release reserved budget. Do not call that a financial pause. If a later version adds a true pause, it must show the change to spending availability, resume date, and projected finish before confirmation.

## Delivery order and boundaries

1. Verify the baseline, entry-point failures, current live schema, and reminder eligibility. Agree the recording and preference contracts.
2. Unify recording, integrate the existing coach into creation and existing goals, and simplify detail states.
3. Add default-on reminders and a correct review-sheet destination. Validate this with step 2 as one complete saving-and-return journey.
4. Improve overdue-date recovery and bring existing checkpoint feedback into the consolidated flow.

Keep weekly “leftover sweep” out of this first release. Underspending is not necessarily spare cash: logging may be incomplete or bills still outstanding. Any later suggestion needs fresh evidence, all commitments considered, clear tracking-only language, and confirmation.

Defer bank-transfer matching to the banking project. Matching an observed transfer is assistance with recording, not automatic saving; avoid duplicating transactions or debiting the tracked wallet twice. No round-up, pot-lock, or unrelated legacy-goal cleanup in this scope. Consolidate an older form only where necessary to make entry points use the same flow, preserving existing data compatibility.

The likely delivery has app and backend parts, but OTA eligibility must be checked against the shipped native runtime. No release is authorised by this plan.

## Measurement and acceptance

Measure **repeat recorded saving**, not actual bank saving until a reliable bank signal exists. Primary measure: among goals receiving a first new confirmed contribution after exposure, the share receiving another on a different local date within 45 days. Report monthly and faster schedules separately, with mature observation windows and sample sizes; label irregular schedules separately. This avoids penalising monthly plans or counting two taps on one day as a habit.

Track the accompanying funnel: eligible goal viewed → plan accepted → first confirmed contribution → second distinct-day contribution. Separate newly created goals from existing goals, and capture write refusals and errors. Deduplicate requests and exclude starting balances and fully reversed contributions. Use minimal analytics metadata; do not send private goal names or financial notes.

Guardrails: creation abandonment, reminder opt-outs, repeated notification submissions, duplicate ledger effects, contribution errors, and plan acceptance when the budget has no room. Use the small initial cohort to investigate individual funnel breaks; do not claim causal uplift from a few extra deposits.

Before implementation is accepted, verify:

- One visible primary action in default, empty, loading, error, offline, expanded, tight-budget, overdue, and completed states; VoiceOver, large text, keyboard reachability, all supported languages and RTL.
- No money is recorded by plan acceptance, a reminder, or tapping a notification. Plan reservation and tracked wallet effects are explained before their respective confirmations.
- Same result from every contribution entry point, including retry after a lost response, partial contributions, FX, shared membership changes, withdrawals, and stale goal totals.
- Two goals cannot both be recommended the same uncommitted budget without recalculation; accepted amounts remain user-controlled.
- Reminder off/snooze persists, old-client writes cannot corrupt new preferences, month-end paydays and timezone boundaries work, and completed or inaccessible goals are suppressed.
- After recording, the app shows the confirmed total and useful next date/checkpoint without immediately asking for another contribution.

No runtime tests were run for this revision: it changes only the plan. Implementation must use a clean checkout from a freshly verified base and follow the project's release gates.

## Source anchors

- `lib/goalCoach/capacity.ts`, `coach.ts`, `schedule.ts`, `money.ts`: affordability, state selection, schedule, spending impact.
- `components/goalCoach/GoalPlanSheet.tsx`: existing plan choices, checkpoint, in-app reminder toggle, and snooze semantics.
- `lib/goalCoach/types.ts`, `lib/goalPlans.ts`, `supabase/migrations/20261008220034_goal_plans.sql`: current preference contract and atomic personal contribution RPC.
- `app/(tabs)/goals/[id].tsx`, `index.tsx`, `hooks/useGoals.tsx`: entry points, hierarchy, FX review, access gating, and recording differences.
- `docs/design/interaction-principles.md`, `docs/design/PRINCIPLES.md`: disclosure, visible consequences, and one-primary-action requirements.
