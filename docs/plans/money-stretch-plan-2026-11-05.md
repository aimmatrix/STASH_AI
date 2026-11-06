# Money Stretch: a plan that helps people reach their next money date

Revised 5 November 2026. **Planning only; no application changes or release.**

## 1. What we should maximise

Maximise the number of people who understand what they can spend, take a useful
action, and reach their chosen date with essentials covered. Retention and paid
conversion should follow demonstrated usefulness; pop-up acceptance alone is not
success.

The product promise is: **“Know what is left after bills, what you can spend today,
and what to change if it will not last.”** This serves irregular earners,
students living on a lump sum, and salaried users approaching payday.

The highest-value first release combines a trustworthy fixed-date calculation,
a useful low-money/budget offer, and a simple way to keep the information current.
Push campaigns, new settings and elaborate history come later.

## 2. Evidence and corrections to the original plan

Code reviewed at `origin/main` commit `810cd4a3b3d612958ba47273c740e29eb50b720c`.
`git ls-remote origin refs/heads/main` matched that commit during this review.
The shared checkout is older and contains unrelated edits; implementation must
start from a verified base. Repository code does not prove deployed behaviour.

The previous session reported the following from a read-only production query
on 5 November. They are retained as **provisional baseline counts**, not re-queried
in this review:

- 27 of 289 accounts were classified as stretch users; 8 of the last 12 sign-ups
  were classified that way. Classification is not evidence of choosing the feature.
- 2 of 27 logged in the preceding 14 days; 14 had budgets and 11 had `next_payday`
  populated. A populated date is not necessarily a future or confirmed date.
- 16 runways: 1 `made_it`, 9 abandoned, 6 active, including 5 past their end.
  A completion row does not establish that its finish screen was seen.
- No linked bank accounts were reported among those 27 users.

These small samples justify fixing the experience, not claims about causation or
that daily reminders failed. Reconcile account exclusions and date windows with
`docs/audits/user-behaviour-2026-11-02/` before setting a baseline dashboard.

The code review changes several assumptions in the previous plan:

1. **The rolling-horizon defect is real in the stretch branch.**
   `lib/safeToSpend.ts` divides cash by the saved horizon again every day. With
   no other constraints, a 30-day rolling guide declines by `(29/30)^n` when
   followed. A fixed end date removes that particular decay.
2. **Expired plans do not universally fall back to a rolling figure.**
   `lib/heroFigure.ts` already returns zero for an expired plan when that plan
   owns the hero. Test source selection and legacy paths before claiming an
   expiry regression or replacing that guard.
3. **The three calculations are not interchangeable.** Runway counts its end day;
   onboarding `computePlan` uses the date difference without that extra day.
   Runway also estimates spending on unlogged days. Share a defined calculation
   contract, not a blind substitution of `lib/runway.ts` everywhere.
4. **Comeback is not a ready-made stretch recovery engine.**
   `lib/planSheetState.ts` explicitly excludes stretch and active-runway accounts.
   Reuse its interaction pattern and fresh-load guards; extend compatibility
   deliberately before relying on it for recovery.
5. **Budget alerts already distinguish periods.** `hooks/useDashboardData.ts`
   compares everyday categories against weekly limits and bill-like categories
   against monthly limits. A universal monthly 80% rule would contradict the UI.
6. **Runway already closes on read.** `hooks/useRunway.ts` resolves expired rows.
   The missing work is durable closure when absent and an honest outcome when
   spending information is incomplete, not another copy of the same on-read fix.
7. **Push deduplication already exists in source.** `notify-runway-daily` has a
   default-off flag, local-time gate and a database claim per user/day. Reuse the
   pattern; verify deployed configuration before calling that channel active.

## 3. The experience: notice, understand, act, adjust, finish

### Notice a problem at a useful moment

Evaluate after a successful bank refresh, a saved or corrected expense, a balance
check-in, a budget edit, and a foreground refresh. Server evaluation is needed
for bank-linked users who have not opened the app; client evaluation alone cannot
provide background detection. A low balance in one account must not imply the
whole household cash position is low.

Use a quiet Home row for early category warnings. Reserve an automatic bottom
sheet for a fresh, actionable total-cash risk with enough evidence, or a budget
threshold the user has explicitly asked to be alerted about. Do not interrupt
scanning, saving an expense, onboarding, another sheet or an existing recovery.

### Show a plan the person can check before accepting

Illustrative fixture: it is 5 November; the user confirms new money on
19 November, so the current money covers 5–18 November: 14 spending days.
There is £240 cash, £60 of unpaid bills and £40 the user wants to keep aside.
No lower budget ceiling applies; spending and bills are up to date.

> **Make your money last to 19 November**
> £140 for everyday spending · £10 a day for 14 days
> £240 available − £60 bills − £40 kept aside
> At your recent £14/day pace, that covers about 10 days.
> **[ Start my £10-a-day plan ]**
> Change details · Not now

Show the target date, available accounts/cash, bills, kept-aside amount and last
balance update before the primary action. “Change details” reveals editable
inputs. The £140 includes everyday essentials such as food and travel unless
those costs have explicitly been reserved; do not call all of it spare money.
Say “allowed for in this plan”, not “already set aside” unless money was actually
moved. Starting a plan does not move money or change category budgets.

If date or balance is missing, the sole primary action becomes **Choose a date**
or **Update my balance**. Offer “I'm not sure” with a visible, editable review
date; do not pretend it is a payday. Do not silently write a rolling horizon into
`next_payday`, including on migration or expiry.

### Make the next action achievable

After acceptance, show one current allowance, the date and a quiet progress row.
Keep the existing daily/weekly presentation appropriate to the user's setup;
one source of truth does not require making every screen daily. Today's amount
must decrease by today's eligible spending, not by spending divided by days left.
A smaller purchase should never make the user work out the effect themselves.

Offer at most one specific adjustment supported by their own recent spending:
“For a £14 weekly gap, one fewer £14 takeaway would cover it.” Use only a
user-confirmed flexible category, show the period and arithmetic, and allow
“Not realistic”. Never promise the whole gap is solved by a smaller saving.
When a cheaper replacement is needed, estimate the net saving after its cost;
skipping a £14 takeaway does not save £14 if the replacement meal costs £4.
Do not label necessities or a category merely large in value as a “leak”.

The calculation and suggestion should work without AI. Solon may explain the
same computed facts, but cannot invent savings, balances or a different allowance.

### Make keeping the plan current easy

Keep **Scan bank app** as the expense fast path; preserve offline manual entry.
Importing a transaction screenshot does not automatically verify a balance or
complete the spending history. A balance check-in and a transaction import are
different evidence. Offer a short balance check-in when that is the missing input.

After a real income receipt, update the cash once and keep the existing end date
by default. Offer **Keep this date** as the primary action, with **Change date**
secondary if relevant. A refund, transfer, duplicate import or corrected balance
must not start a new income period or reset progress. Do not count expected income
as received money. If the expected date arrives without payment, show that the
plan needs review rather than silently rolling it forward.

### Recover and finish without blame

Overspending updates the current plan; it does not create a second competing
stretch. Explain the remaining change, e.g. “£12 extra today means £1 less on each
of the next 12 days,” only when those numbers are true and other inputs unchanged.
Preserve planned larger spending days and user budget constraints. Extend the
existing recovery engine only after its stretch/runway exclusions are addressed.

At the end, separate **period ended**, **outcome known** and **summary seen**.
With complete evidence, show the recorded result and distinguish initial money
from top-ups. With missing evidence, say “Your plan ended. Check your balance to
see how it went.” Never infer success or failure from inactivity or an assumed
unlogged-day expense. Show a run-out date only if the history establishes it.
Offer **Plan my next stretch** as the primary action. A goal contribution is a
secondary, explicit choice and must not move money automatically.

## 4. Detection rules that match the user's situation

Thresholds below are **initial pilot hypotheses**, not proven optimal settings.
All comparisons use the same snapshot, currency, timezone and budget period as
the dashboard. Merge simultaneous reasons into one offer.

### Total cash risk

Require known current spendable cash, a confirmed target, known commitments and
a usable spending history. Calculate future everyday spending against money
remaining **after** unpaid commitments and protected money. Simulate dated bill
obligations too; a period-average figure must not hide an earlier payment gap.

Initial trigger: estimated cash coverage ends more than two calendar days before
the target, and there is a practical change to review. The “two days” threshold
is configurable for the pilot. A confirmed bill shortfall bypasses that margin
and routes to the shortfall state, even without a spending history.

Use the last 14 complete calendar days where available, with at least seven
consecutive sufficiently covered days. Include confirmed zero-spend days; never
average only days with transactions. Exclude transfers, duplicate imports,
reserved bill payments and other non-everyday entries consistently. Account for
refunds without turning them into regular income. Do not silently discard a real
large expense to improve the forecast; explain a one-off or ask about it.

Proposed freshness gate for automatic forecasts: balance synced/confirmed within
24 hours, transaction coverage through the previous local day, and no unresolved
sync error. Validate provider posting latency in the pilot. A timestamp or one
manual entry alone cannot prove completeness. Fresh balance without sufficient
history can support an amount-to-date plan, but not “you run out on Tuesday”.
Never use today's safe-to-spend target as a substitute for observed spending pace.

### Budget threshold

Initial category signal: at least 80% of the relevant limit used **and** spending
is at least 15 percentage points ahead of elapsed period time. Require at least
two full days left in a weekly period or five in a monthly period. Use the
existing period helper's convention, including how it counts today.

- £40 of a £50 weekly category by Wednesday: 80% used versus 3/7 elapsed; show
  “£10 left for this week” with **Review this budget**. Do not call this a cash crisis.
- 80% used on day 18 of a 30-day month: eligible if that budget really is monthly.
- 80% used on day 28: no pace alert. A category at/over 100% with time left can
  show a factual review row, even when the pace rule does not apply.
- Rent paid near the beginning of a month is not an overspending pace signal.
  Keep scheduled bills outside discretionary pace triggers; reconcile them as bills.

A category-only issue reviews that category within the existing plan. A
whole-money stretch is offered only when the cash assessment also supports it.
Never change a salaried user's income mode or payday to fit a category warning.

Later, under **Alert preferences**, allow an explicit balance threshold and an
80%/90%/100% budget threshold. Explain whether a balance threshold covers one
account or all spending money. Trigger on a threshold crossing, with hysteresis
and the same notification cap. Do not add setup decisions to the first release.

### Too little money for essentials

If required bills or the user's stated minimum food/travel needs cannot be covered,
show the amount of the gap and **Review essential costs**. Distinguish a bills
shortfall from money voluntarily protected for a goal. The user can review that
choice; the app must not release protected money automatically.

Do not prescribe an impossible daily amount, suggest skipping necessities, or
claim reducing discretionary spending will solve a gap it cannot cover. Offer
relevant support as a quiet link, localized to the user's country. For UK users,
MoneyHelper's budget and bill-support resources are suitable starting points.
This essentials-first approach is consistent with its
[irregular-income guidance](https://www.moneyhelper.org.uk/en/everyday-money/budgeting/how-to-budget-for-an-irregular-income)
and [budget planner](https://www.moneyhelper.org.uk/en/everyday-money/budgeting/budget-planner).

## 5. One calculation contract, with explicit date and cash rules

Build a versioned period snapshot that all surfaces consume: period identity,
source, start date, last covered day, expected income date (if any), currency,
timezone, cash/balance timestamps, commitments, protected money, budget limits,
today's spending, confidence and revision. Keep expected income and a chosen
review date separate. Persist only authoritative inputs; derive the amounts.

- **Date contract:** new “money arrives on 19 November” periods cover through
  18 November. “Cover spending through 19 November” includes that date. Store
  the last covered day explicitly; label it clearly. Existing Runway inclusive
  dates and onboarding dates must retain their meaning through adapters.
  The date arrival itself never creates cash. Test payments on the boundary.
- **Amount contract:** start-of-day spendable cash, less unpaid bills in the
  covered window (including overdue obligations), less applicable protected
  money, divided by remaining covered days. Apply existing budget ceilings,
  planned-day adjustments and goal-reserve rules once. Today's everyday spend
  drains today's allowance pound-for-pound. Recalculate after material input
  corrections; do not freeze a stale allowance for the whole day.
- **Reconciliation:** preserve the bank/manual distinction. A synced bank
  balance and transactions through that same instant must not be deducted twice;
  manual expenses already reduce the wallet. Do not copy Runway's immutable-pot
  accounting onto a live bank balance. Reconcile early and late bill payments by
  occurrence so a paid bill is not both spent and still reserved.
- **Accounts:** reuse `deriveLiquidCash` eligibility: visible home-currency
  transaction accounts and known manual wallet, not savings, credit limits or
  foreign-currency funds. Check that manually entered bank money is not counted
  again when that account is linked. Known £0 and unknown are different states.
  Review negative balances and provider overdraft/available-balance semantics.
- **Rounding:** work in currency minor units, round spending limits down and
  keep the remainder in the pot. Carry the same values into totals, widgets,
  assistant context and server responses. Use calendar-day helpers, not elapsed
  hours divided by 24; persist an explicit timezone for server evaluation.
- **Missing data:** retain conservative unlogged-day handling where required,
  but distinguish estimates from observed outcomes. A fresh reconciled balance
  must not also be reduced by guessed historical spending already reflected in it.
- **Ownership:** establish one active whole-money period per user. The current
  resolver gives Runway precedence and has special vNext plan rules; inventory
  conflicts before migration. Do not choose “active plan first” casually. Retain
  source IDs, dates and history; ask the user when conflicting intents cannot be
  resolved. Category review never creates a second whole-money owner.

The “same amount tomorrow” promise holds only with complete information,
unchanged bills/constraints, no new income and spending exactly today's allowance,
within rounding tolerance. Show why it changes when those assumptions change.

## 6. Prompt policy and all the states we must support

One automatic offer per period, shared across both triggers and devices. **Not
now** dismisses it for that period immediately; remove the contradictory original
rule requiring two dismissals despite allowing only one offer. Keep manual access.
For weekly budget periods, also enforce a rolling seven-day cap on automatic
Money Stretch offers. Date edits, top-ups and app reinstalls must not bypass it.

An active stretch gets an update within its own surface, never another start
sheet. An active Comeback takes precedence over a new offer. Essential shortfalls
remain visible inline even when promotional prompts are suppressed. Use
`ScreenOverlay` and the existing overlay coordination; never stack sheets.

Push is phase two, opt-in and off by default during validation. At most one push
for an unseen offer; suppress after in-app display, dismissal, acceptance or risk
resolution. Recompute eligibility before dispatch. Use a durable unique claim,
period/reason revisions and explicit retry policy; do not promise exactly-once
external delivery. Choose one device per user where possible. Send in the user's
local morning only with a known timezone; otherwise retain the in-app row.

Replace the equivalent generic category warning for users handled by this policy.
Do not remove unrelated alerts. Weekly/finish updates share a cap of two Money
Stretch pushes per rolling seven days, at least 48 hours apart; coalesce competing
messages and coordinate with existing reminders. Never put balances on the lock
screen by default. A deep link reloads current state; it cannot activate a plan.

State requirements from `docs/design/interaction-principles.md`:

- **Default/active:** one allowance, visible date and calculation basis; one
  action relevant to the task. Preserve compact shortcuts and eligible Pro banner.
- **Empty/uncertain:** ask for the missing balance/date/bills; allow “not sure”
  without a false precise forecast. Bills deferred must remain visibly excluded.
- **Loading:** no £0 flash, premature risk alert or enabled stale Start button.
- **Error:** preserve entered choices and show one retry action; a fetch failure
  is not zero money, no bills or permission to show a fallback plan.
- **Offline:** preserve dated cached information and manual expense saving;
  disable scanning and automatic risk offers. Never silently activate a plan on
  reconnect from an outdated preview; review changed numbers first.
- **Expanded:** account scope, selected date, bills and protected money stay
  visible; optional fields live in a named disclosure without losing drafts.
- **Accessibility:** screen-reader focus enters/exits the sheet correctly;
  dates and currency are spoken clearly; large text, keyboard and RTL retain the
  primary action. No colour-only risk signal. Cover the app's eight languages.

Remaining hierarchy check for the device pilot: the Pro banner and the new risk
row both occupy valuable Home space. Keep the established banner, make the row a
neutral navigation affordance, and verify scanning stays easy to find. Do not add
another prominent filled Home button to solve discovery.

## 7. Implementation sequence and scope

### A. Establish the truth and fix the calculation

Inventory the active period owners, date semantics, actual reminder deployment
and data freshness fields. Replay anonymised/manual fixtures; confirm failures
before patching. Implement a common period adapter and fixed-date stretch maths,
expiry states and parity checks. Add measurement from this phase.

Primary code: `lib/safeToSpend.ts`, `lib/safeToSpendInputs.ts`, `lib/heroFigure.ts`,
`lib/runway.ts`, `lib/runwayStore.ts`, `lib/plan/planMath.ts`,
`lib/plan/planPersist.ts`, `hooks/usePlanWeek.ts`, `utils/calendarDays.ts`.
Also audit horizon readers in dashboard, affordability, chat context, exports,
`cashflow-summary`, `gemini-proxy` shared context and purchase checks.

### B. Ship the smallest complete in-app experience

Add eligibility, the preview/accept flow, one supported adjustment, current-plan
recovery, balance/date review and honest end state. Start on the existing
onboarding/Runway surfaces; consolidate duplicate entry points only once they
lead to the same model. Preserve existing users' layout behind a flag. Do not
wait for push or a new AI service to deliver value.

Primary integration points: `hooks/useDashboardData.ts`, `lib/budgetPeriod.ts`,
`lib/planSheetState.ts`, `lib/spendPlans.ts`, `components/ComebackSheet.tsx`,
Runway setup/widget/finale, Home source resolution and expense/check-in flows.

### C. Pilot, then add background delivery

Recruit 5–10 consenting users through an owner-approved process, covering manual,
bank-linked, salaried and irregular use. Test comprehension immediately and follow
one full chosen period. With very low new-sign-up traffic, include existing users
who opt in; a new-accounts-only rollout may teach us nothing for weeks.

After the core passes, add server expiry/summary persistence and push claims,
suppression and routing. A sweep may mark a period ended; it cannot fabricate an
outcome. Reuse the existing push and timezone helpers. Keep old clients compatible
with additive schema changes and gate new states by supported client version.

### D. Expand only when useful

Consider personal alert thresholds, recurring income confirmation, stretch history
and deeper suggestions after the pilot. Avoid daily streaks, aggressive reminders,
a second chat-led setup or forced bank linking. These do not repair the core value.

Planning allowance: A roughly 3–5 engineering days; B 4–6; C's backend/delivery
work 2–4 after the pilot, plus localization, device testing and review. The pilot
itself takes at least a full chosen period. These are provisional ranges, not a
release promise; bank reconciliation or migration gaps require re-estimation.

Use separate flags for calculation changes, offers and push. Correctness fixes
must not be held back merely to preserve an experimental control group. Deploy
backward-compatible server support before enabling clients; rollback a feature
flag without deleting recorded periods. Follow the then-current
`docs/deploy/ota-safety.md`, release tests and compatible release-device checks.
Do not assume all work is OTA-compatible or use an old commit as a release gate.
Publishing needs a separate request.

## 8. Validation: what must be true before rollout

1. £140 over 14 covered days gives £10/day; spend £10 each day and the following
   day's allowance stays £10. Spend £4 and today's remaining allowance is £6.
2. Ending-day boundaries, next-money-day bills, same-day targets, month/year
   changes, DST and opposite-offset timezones agree across client and server.
3. Expiry never silently extends a horizon, creates income or loses the previous
   summary; missing history produces an unknown outcome.
4. A bill paid early, on time or late is counted once. Wallet spend, bank refresh,
   pending/posted transitions, duplicate scans, refunds and account transfers do
   not inflate or double-reduce the available amount.
5. Known zero, negative cash, unknown balance, savings, foreign accounts,
   protected goals and an actual essentials shortfall produce distinct results.
6. Weekly Wednesday and monthly day-18 examples trigger the right budget review;
   month day 28 and routine rent payments do not. Category risk alone does not
   claim cash will run out.
7. Incomplete history cannot produce a precise run-out prediction or success;
   daily allowance is never treated as observed pace.
8. Accept refreshes the snapshot; if money/date changed, show the revised preview
   before commitment. Double taps and concurrent devices create one active period.
9. Dismissal, acceptance, active recovery, simultaneous triggers, date edits and
   retries respect the shared cap. No failed database claim sends a push.
10. Today, tomorrow, weekly totals, widget, Why sheet and Solon agree on the same
    snapshot. A week's display covers at most seven remaining days, not seven
    days beyond the period's end.
11. On device, people can explain the allowance, protected bills, date and next
    action without coaching in default, error, offline and large-text states.

Extend relevant existing suites: `safeToSpend*`, `runway*`, `planMath`,
`planPersist*`, `planSheetState`, `budgetPeriod`, `comebackSheet`,
`runwayDailyPush` and the plan stress tests. Add migration/idempotency and
cross-runtime fixtures where current suites lack coverage. This document-only
review does not constitute those implementation tests passing.

## 9. Measure usefulness, then retention and revenue

Instrument eligibility → offer seen → accepted → first useful action → period
ended → outcome verified → summary seen → next period started. Track suppression
reasons too, so “no offers” can be distinguished from a broken integration.

Recommended events: `stretch_offer_eligible`, `stretch_offer_shown`,
`stretch_offer_dismissed`, `stretch_offer_accepted`, `stretch_period_started`,
`stretch_action_completed`, `stretch_period_updated`, `stretch_period_ended`,
`stretch_outcome_verified`, `stretch_summary_viewed`, `stretch_push_sent` and
`stretch_push_opened`. Version schemas; dedupe against existing runway events.
Properties should identify source, period type, trigger, confidence and app
version, not raw balances, transactions or merchant details in analytics.

Primary outcome: **verified periods reaching their target with essentials covered
/ all ended accepted periods**. Also report verification coverage and outcomes
among verified periods separately; missing outcomes must not disappear from the
denominator or be labelled failures. Report top-ups separately and do not call
leftover cash “money saved by Stash”.

Verification requires reconciled cash and commitment evidence through the period
end, or an explicit user check-in confirming the outcome. Track those methods
separately. A positive closing balance alone cannot prove that essential payments
were made; a late payment or newly discovered bill can revise the outcome.

Supporting measures: time to understand/start, acceptance among eligible viewers,
confirmed check-ins or reconciled imports, return to an active plan within seven
days, next-period starts, and trial-to-paid conversion among eligible users.
A bank-linked user need not log manually to get value. Compare like-for-like
cohorts over time; salaried users are not a causal control for irregular earners.

Proposed pilot gates: at least 4 of 5 participants can explain the amount and next
action unaided; zero known material calculation errors, duplicate activations or
false success messages; at least 3 of the first 5 starters complete a useful
follow-up action. Review every dismissed or incorrect alert. These are product
learning gates, not statistically significant growth claims. Extend the pilot if
outcomes are unknown; do not force 100% future dates by inventing dates for users.

Keep core recovery help outside an extra upsell inside the urgent offer. Existing
trial/access rules remain in force; the original “core stays free” suggestion is
not an approved change to entitlements. Paid history and deeper guidance can be
considered after demonstrated value, with clear pricing in the existing Pro
surface. Preserve the visible eligible Pro promotion/expiry CTA near Home's top.

## Recommended decisions for the build brief

- Use **Make it last** for the action and plain money/date language on the hero.
- Deliver fixed-date accuracy plus a complete in-app offer before push campaigns.
- Treat a budget warning and an actual cash shortfall as different situations.
- Ask for confirmation when information is missing; never manufacture certainty.
- Consolidate calculation ownership before removing existing entry points.
- Keep optional thresholds and deeper monetisation out of the first release.

This review updates the plan only. Production counts, deployed function settings,
provider data freshness and the actual user journey still need the verification
specified above before implementation or rollout claims.
