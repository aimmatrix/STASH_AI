# Weekly spending and budget builder review — 11 October 2026

Implemented locally. No production update or database migration was performed.

## Corrected calculations and behavior

| Finding | Change |
| --- | --- |
| £100 left for two days displayed £350/week | The plan amount covers min(7, days remaining), capped by the remaining money. Date preview, builder, reveal, save screen, explanation sheet and Home agree. Short periods say “remaining”. |
| Monthly category limits divided by four funded only 48 weeks | Shared conversion is now monthly × 12 ÷ 52. Dashboard, editor, weekly recap, recap cap conversion and demo limits use that convention. Saved monthly limits are unchanged. |
| Period allocations converted to monthly rates could lose a penny through floating-point multiplication | Conversion uses integer numerator/denominator before flooring. Stored monthly rates round down; tiny conservative rate-conversion differences are expected. |
| Home reserved only one occurrence of a recurring bill | Known weekly, fortnightly, monthly and yearly schedules reserve each occurrence through the end date, preserving month-end billing days. Unknown schedules and finite BNPL rows establish only the next known payment. |
| Foreign recurring amounts were treated as the same amount in the wallet currency | Home withholds an estimate when a due recurring payment requires currency conversion. Invalid recurring amounts/dates also withhold it. |
| Changing money kept aside overwrote custom category edits | Automatic regeneration applies only while a starter style is selected. Custom amounts survive reserve edits; an unaffordable draft cannot be accepted. |
| Spending-based builder and comparison bars did not fetch budget exclusions | Both reads now include exclude_from_budget. The pure audit also filters excluded purchases/refunds, nonfinite amounts and foreign linked transactions. |
| Rent obligations could be reserved in Housing and again in Bills | Converted obligations are separated into Housing/Bills floors before the existing needs-first budget calculation. |
| Advice claimed every discretionary cut had gone to savings | Advice now states the actual savings allocation, unallocated buffer and any shortfall against dated goals. |
| Autumn DST could add an extra day until payday | Payday distance uses calendar components. An explicitly null pay_day no longer becomes day 1. |
| Future transactions could drain today's safe-to-spend | The shared daily derivation excludes transactions after its reference time. |
| Invalid plan inputs could create NaN/misleading estimates | Invalid dates, reserves and counted payment amounts produce no estimate. Home turns that into its unavailable state. |

The weekly-plan rule is:

    remaining = wallet balance − money kept aside − counted unpaid payments
    amount = floor(remaining × min(7, days remaining) ÷ days remaining)

A negative remaining amount produces a shortfall, not a spending allowance. Amounts are floored to whole currency units. Payment commitments due on the end date remain reserved, preserving the existing conservative boundary rule. Future income is not anticipated.

## User explanation and interaction review

Home now identifies its rolling seven-day window instead of implying a Monday-reset envelope. A shorter window explicitly says it ends with the plan. Money kept aside stays visible beneath the amount. “How this is worked out” expands the current wallet balance, reserved payments, kept-aside money and remainder; collapsed content is absent from accessibility navigation and the trigger announces its expanded state.

The builder retains one primary “Use this budget” action, blocks invalid/overallocated drafts, and preserves manual edits. Unknown bills stay labelled before bills. Existing loading, missing, shortfall, unavailable and expired branches remain intact. Monetary headline rows can wrap at larger text sizes. Pro placement and dashboard expense actions were not changed. No new competing primary action was introduced.

## Verification

- 475 tests passed across 23 affected suites, including calculation, persistence, hook, builder, recap and screen tests.
- Conservation checked across every plan length from 1 to 365 days with bills and protected money.
- A separate Europe/London run passed 87 tests, including the autumn DST regression and short-period/disclosure screens.
- TypeScript no-emit check passed.
- Diff whitespace check passed.
- Targeted ESLint passed after removing an existing unused category constant.

## Boundaries and release checks

These are estimates from tracked information, not a guarantee that every commitment is known. The weekly Home plan still uses the manual wallet and its recurring_payments/planned_cashflows sources. This review does not unify those with every linked-bank balance or subscriptions/obligations source. Unknown recurrence and finite BNPL schedules need explicit dated payments for installments beyond the next known one. Stale unpaid recurring dates remain conservatively reserved and should be corrected when already paid. Foreign recurring payments currently require review/conversion rather than producing a blended-currency estimate.

Category weekly budgets describe an annualised spending pace; they are not a bill-by-bill cash-flow forecast. Existing users will see a lower weekly pace for the same saved monthly limit, with the formula explained on the card. Previously saved onboarding category rates are not migrated automatically. Penny-based plan storage is unchanged; support for arbitrary currency minor units across the entire onboarding flow was not redesigned.

Screen behavior was checked with component tests and source review. Native visual layout, VoiceOver, largest Dynamic Type settings, and a compatible release-device walkthrough still need verification before any production release. The repository's OTA preparation, release tests and device gates remain required for publication.
