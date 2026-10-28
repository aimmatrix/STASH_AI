# Weekly Safe to Spend: audit and build brief (28 October 2026)

Audited on `origin/main` @ad044b6e. The design is in `docs/design/weekly-safe-to-spend.md`.
Built on `feat/weekly-sts-pace`. Nothing is published.

## What the feature is today

The home hero shows one number: what is left to spend this week (Monday to Sunday, or
up to payday). The daily engine (`lib/safeToSpend.ts`) still decides how much money may
be spent. `lib/weeklySafeToSpend.ts` takes the engine's pool and works out a weekly
allowance that stays fixed for the week, so money not spent on Monday is still there on Friday.
The same figure feeds the hero, the account pages, the widget, Siri, the statement PDF
and Atlas/Solon.

## Audit

### Checked and correct

| Area | Result |
| --- | --- |
| The allowance stays the same while you spend | Correct. With pool P over n days, e days of the week gone and S spent, the rate is (P+S)/(n+e). Spending x makes it (P−x+S+x)/(n−1+e+1), which is the same rate. |
| Carry-over | Correct. An overspend comes out of the pool and is spread over the rest of the cycle. Nothing needs to remember last week. |
| Bills | Correct. Tracked subscription and auto-billed charges are reserved, not counted as spend. A bill that posts mid-week does not drain the ring. |
| Payday mid-week, paid weekly, stretch mode | Correct. The week ends at payday. For weekly pay the week is the pay cycle. Stretch mode rolls its horizon. |
| Offline spend | Correct. `addWeeklySpend` lowers `left` and raises `spent` by the same amount, so the ring's total stays put. |
| Clock change (DST) | Correct. Day counts use `calendarDaysBetween`, and `daysUntilPayday` uses calendar components. |
| 11 Oct review items | Landed on main: monthly→weekly is 52/12, and a null `pay_day` is no longer read as day 1. One item never landed (F2 below). |

### Findings

| # | Severity | Finding | Status |
| --- | --- | --- | --- |
| F1 | Medium, every user, every week | **The ring turns amber late in every week, even when you are on pace.** The colour compares what is left with the *whole week's* allowance and turns amber below 40%. A user spending exactly evenly has 2/7 = 29% left on Saturday morning, so the hero said "tight" every Friday evening and weekend while the line underneath said "About £30 a day until Sunday", which is their normal amount. The daily hero never had this problem because a day has nothing to pace against. The widget uses the same colour rule. | **Fixed** |
| F2 | Low–medium | **A row dated after today drained today's money.** `deriveSafeToSpend` counted every row from the start of today onwards, including future-dated rows (a scheduled entry, or a bank row with a future booking date). The 11 Oct review fixed this locally, but the fix never reached main. | **Fixed** |
| F3 | Low (by design) | The week's allowance is fixed only while nothing else changes. Editing the wallet, adding a bill or getting a refund moves the "of £X/week" figure mid-week without saying why. The total is honest, but nothing explains the change. | Proposed (P3) |
| F4 | Info | The shipped native widget picks its colour from the fill fraction. After this OTA the hero is calm on an on-pace Saturday, but the shipped widget still shows amber until the next native build. The shipped widget is no worse than today, but the two will disagree on late-week days until then. | Needs a build |

## What was built

**B1: The colour follows pace** (`weekPaceBase` in `lib/weeklySafeToSpend.ts`).
The colour now compares `left` with what an even week would have left at this point
(total × days left ÷ days in the week). The ring's *fill* still drains against the whole
week, so the picture does not change, only the colour. Thresholds stay at 40% and 15%,
as the design specifies.

- On the first day of the week the result is identical to before. Later in the week
  the pace base is smaller than the total, so **the colour can only get calmer, never
  harsher**. That protects the existing layout and adds no new warnings.
- Example: Saturday, £60 left of £210 (two normal days) is now green, where it used to be amber.
  Thursday, £40 left of £210 (£10 a day against a normal £30) is still amber.
- This applies to the hero, the account pages (same rule) and the amount's text colour.
- Widget: the snapshot carries a new `toneFraction` field, which `targets/widget/index.swift` reads
  in the next native build. Older snapshots and the shipped widget fall back to `ringFraction`.
- `weekDays` is optional on `WeeklySafeToSpend`. A dashboard snapshot cached before it existed
  keeps the old whole-week colour rule.

**B2: Rows dated after today do not count yet** (`lib/safeToSpend.ts`).
Rows dated after the end of today are left out. The cut is at the end of today, not at
`now`, so an expense the server stamped a few seconds ahead of the phone's clock still counts.
`lib/safeToSpendTrend.ts` used to rely on seeing today's posted bill when it rebuilt
yesterday (B6). It now stamps those rows at yesterday's last instant, so it keeps
exactly what it meant.

Tests: `__tests__/weeklySafeToSpendPace.test.ts` (new),
`__tests__/balanceHeaderWeekly.test.tsx` (the "tight" case is now a genuinely tight
Thursday, plus an on-pace Saturday and a cached-snapshot case), and
`__tests__/widgetSnapshot.test.ts` (toneFraction).

**B3: The Monday result** (`lastWeekResult` in `lib/weeklySafeToSpend.ts`).
On the first day of a Monday-to-Sunday week, the line under the ring says how last week
ended, in place of the average-a-day line: "You kept £18 last week" or "Last week went
£12 over". It shows for that one day only and still opens "Why this number".
No storage is needed. The dashboard already rebuilds yesterday like-for-like for the trend
arrow (`lib/safeToSpendTrend.ts`). On a Monday that rebuild's `weekly.left` *is* last
week's result, so yesterday is derived once (`deriveYesterday`) and feeds both the arrow and this line.

- The line is hidden when last week ended at payday (a new cycle starts afresh, so nothing
  carries), when last week had no allowance, when the result is within £1 either way, when this
  week is already at £0 or over (the "Next week starts at" line matters more then), on
  account pages, for runway and plan heroes, when the balance is hidden, and on dashboard
  snapshots cached before this existed.
- Two new sentences, translated into all 8 languages, in
  `constants/i18n/weeklySafeToSpendStrings.ts`.
- The line is also hidden when last week was shorter than four days (payday on a Saturday
  or Sunday leaves a one- or two-day stub), and an unlogged Sunday is counted at the usual
  pace, the same as every other unlogged day (see S1).

## Stress test (28 Oct, Sonnet agent)

`__tests__/weeklyStsStress.test.ts` covers 55 scenarios: 20,000 generated figures for
invariants, whole-week simulations (monthly, weekly and biweekly pay, payday mid-week or on
Monday, stretch mode, planned high and low days, nothing logged, a bill posting mid-week),
the Monday line (refunds, foreign rows, future rows, a new account, JPY, a £7 budget), the
autumn clock change in Europe/London, and the hero's render states. It found:

| # | Finding | Fix |
| --- | --- | --- |
| S1 | **Users who log nothing were told "You kept £29 last week" every Monday.** Rebuilding Sunday made Sunday "today", and the engine only assumes the usual pace for unlogged days before today. Most budget users log nothing, so most would have seen a made-up line. | `lastWeekFromYesterday` (`lib/safeToSpendTrend.ts`) takes Sunday's assumed pace off when today's result marks Sunday as unlogged. |
| S2 | **A planned big day earlier in the week read as overspending** once it had passed. Its spend stayed in "spent", but only the rest of the week kept the plan's extra allowance. A user who spent exactly £100 on a planned Saturday saw "Over this week" on Sunday and "Last week went £42 over" on Monday. This existed before this branch. | `buildWeeklyFigure` gets `pastPlanned`: each planned day already gone replaces one ordinary day in the week's allowance. The daily figures are unchanged. Two plan tests that said "a plan for yesterday changes nothing" now check that for the daily figures and leave the weekly figure to the new rule. |
| S3 | When payday was a Sunday, "last week" was a one-day stub and the line still spoke about it. | The four-day minimum above. |
| S4 | Found on the simulator: **stretch mode users (no regular payday, often students) never got a Monday line**, because the yesterday rebuild was switched off for stretch (the trend arrow doesn't apply there). | Yesterday is now rebuilt in stretch mode too, and the arrow still ignores it. Stretch mode assumes nothing for unlogged days, so the line only shows if something was spent against last week. Otherwise a non-logger would read "You kept £96". |

Still open from the stress test: the £1 floor is not scaled to the budget (on a £7-a-month
budget, "over" can never show). A short first week of a cycle (Thu–Sun) is described as
"last week", which is accurate but not labelled as shorter.

## Simulator check (28 Oct, iPhone 17 Pro, this branch on Metro)

- Wednesday, real clock: the hero read "£95.01 left this week" with a calm green ring and "About £19.00 a day until Sunday".
- With the clock temporarily set to Mon 26 Oct (in `hooks/useDashboardData.ts`, reverted afterwards):
  - The week reset to £96.58, at about £13.80 a day.
  - A forced value rendered as "You kept **£18.40** last week" with its chevron, on one line, in the style of the average line.
  - With the real value, this account (stretch mode, nothing logged) correctly showed no line, after S4.
- Not seen on the simulator: the "over" wording, Arabic (right to left) and the largest text size.

## What would make it better next (ranked)

**P1: A Sunday look-ahead, using an existing string.** On the last day the line says "Last day
of this week", which does not help. While the cycle continues, show "Next week starts at
£X" instead (the string is already translated in all 8 languages). X = what is left
of the pool if today's `left` is spent, spread the same way as the over-budget case. This
is cautious, because spending less only raises it.

**P2: Explain why the week moved.** When the "of £X/week" figure changes mid-week (wallet
edited, bill added), the "Why this number" sheet gets one line: "Your week changed from £210
to £190 because Netflix (£15.99) was added." This needs Monday's allowance stored
locally per week.

**P3: Owner decision on the amber threshold.** Judged by pace, 40% means "you can
spend under 40% of your normal daily amount", so £17.50 a day against a normal £30 is
still green. If you would rather warn earlier, 60% on pace is the natural line. That
would also make Monday stricter than it was. B1 keeps 40% as specified.

**P4: Measure it.** Before building more, check in PostHog how often "Why this number"
is opened and whether weekly-hero users come back in week 2 more than daily-hero users
(runway and plan users are the natural comparison group).

## Release notes

- JS only, iOS 2.3.5 OTA candidate. The branch is cut from `origin/main` @ad044b6e, which
  descends from the live head 14a45527. Before preparing an OTA, check the served
  manifest's commit again, because another session may have published since.
- The widget colour (F4) needs the next native build (`targets/widget/index.swift`
  passes a syntax check with `swiftc -parse`; it has not been built).
- Checked on a simulator only, not on a release device. Check on a compatible device
  (ideally on a Monday) before any OTA.
