# UK student improvements — implementation notes

Implemented against the UK student product audit dated 5 September 2026.

## Student-facing changes

- Money dates lets students enter each funding and rent instalment, including unequal or summer payments. Income amounts can remain unknown. Dates are validated; no national loan dates are assumed. Regular wages continue through existing income settings.
- Runway reserves scheduled rent, bills and one-off commitments before dividing cash across the remaining days. The dashboard and AI use the active Runway allowance. Failed reads prevent an unreserved AI fallback.
- Starting a Runway prefills current liquid cash and the next entered funding date. Purchases and funding already included in its opening cash are not counted again.
- Matching a planned payment to an existing transaction releases its reservation without creating another ledger entry. Deleted matches restore the reservation. Pending overdue rent remains reserved and appears on the first projected chart day.
- Onboarding saves recurring commitments to the calendar's subscriptions source and termly/yearly rent as dated instalments. Explicit student funding is separate from wages.
- Dashboard entry points expose Money dates, housemate bill splitting and Student support. Support includes a university support search, official guidance links and an editable accommodation enquiry that can be copied.
- Recognised student profiles are not scored against a savings percentage. The first practical score action is free, including in the rendered paywall component.
- The dormant Runway notification remains disabled by default. Its copy directs users to the live plan rather than quoting a potentially stale allowance.

## Database rollout required

Apply `supabase/migrations/20260905120000_planned_cashflows.sql` before releasing this client. It creates owner-scoped planned payments, validates linked-transaction ownership and prevents matching one transaction twice. It also recovers weekly/monthly commitments saved by old onboarding, respecting existing subscriptions and active obligations.

The migration has **not** been applied to a database in this task. Missing schema intentionally produces an unavailable state rather than treating reservations as zero. The old onboarding conflated termly/yearly rent and guessed dates, so those legacy dates are not automatically migrated: students should confirm each instalment in Money dates.

## Validation

- Full Jest run: **289 suites, 5,589 tests passed** (`--runInBand --forceExit`; the test environment retains open handles).
- TypeScript: `tsc --noEmit --pretty false` passed.
- Focused ESLint checks: no errors. Existing array-style warnings remain in the assistant screen.
- Expo iOS bundle export passed. This is a JavaScript/native asset bundle check, not a simulator/device interaction test or signed Xcode build.
- `git diff --check` passed.
- Financial regressions include £3,000 / 100 days with £2,000 rent = £10/day, paid/overdue rent, deleted matches, distant instalments, wages alongside student funding, unknown funding amounts, strict dates and free student score actions.

No deployment or notification activation was performed. Existing unrelated dashboard refresh and splash-screen edits were preserved.
