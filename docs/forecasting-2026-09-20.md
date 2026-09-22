# Forward budget forecasts — 20 September 2026

## Verified behavior

The iPhone 17 Pro simulator (iOS 26.4, local development bundle) ran the actual
shared learning and budget engines against isolated dummy histories:

| History | Recent average | Upcoming estimate | Suggested budget |
| --- | ---: | ---: | ---: |
| June £300, July £450, August £600 | £450 | September £750 | Food £750 |
| 36 months: £100 ordinary months, £600 each December | £100 | December £600 | Food £600 |

Both scenarios retain £450 savings and cover £1,000 Housing plus £200 Bills within
£3,000 income. The trend has medium confidence and an estimated £450–£1,050 range;
the seasonal example has high confidence and a £540–£660 range. These ranges are
heuristic uncertainty bands, not calibrated probabilities or guarantees.

Open `stashai://dev-budget-stress` in the local development build. Advance the
history twice for the rising case, then choose **Test annual seasonality**. The
fixture calculates locally and never saves budgets or dummy account transactions.

## Model and integration

- Historical averages remain intact for personality and drift calculations.
  Budget proposals consume separate, month-specific forecast metadata.
- Monthly totals come from up to 36 completed calendar months. The current
  partial month and future transactions cannot leak into the training history.
  Existing transaction exclusions, one-off markers and home-currency filtering
  remain in effect.
- A robust level estimate resists isolated spikes. Coherent recent trends use a
  robust line to extrapolate one month forward. Slopes use calendar distance;
  missing months are not zeros. Emerging trends can replace an older stable level.
- Seasonal estimates use the same month last year plus a robust year-over-year
  level adjustment. They require at least 24 contiguous observed months and an
  improvement over simpler models on at least six held-out comparisons.
- Model choice is checked with walk-forward predictions that only see earlier
  months. Confidence grows with successful held-out evidence; sparse history stays
  low-confidence. See [independent synthetic backtests](forecast-backtest-2026-09-20.md).
- Income-only observed months can establish zero category spending. Missing
  global months remain missing. Dormant old categories do not silently become
  fresh recurring budgets.
- Forecasts are persisted separately in an optional JSONB column and parsed
  defensively. Stale or malformed metadata falls back to the historical baseline.
- Existing flexible budgets change gradually when forecast confidence is low.
  Known fixed obligations remain protected. A forecast is expected spending,
  not an affordability promise: discretionary limits may be lower, and
  unaffordable essential costs are explicitly surfaced.
- Returning to the dashboard rereads learned forecasts without requiring a
  remount. Late responses after blur are ignored, and suggestion snoozes remain
  effective until their expiry, including delayed persistence.
- Transaction history is paginated by timestamp and ID instead of silently
  stopping at 6,000 rows. Baselines are upserted before stale categories are
  pruned, so a failed forecast write retains prior usable data.

## Validation and limits

Final verification: **257 tests passed across 15 suites**, full TypeScript
checking passed, focused ESLint passed, and `git diff --check` passed.

The rising and seasonal cases pass in both native simulator and integration
tests. Independent stress tests cover rising/falling patterns, newly emerging
habits, sparse/stale history, outliers, real zeroes, target leakage, seasonal
inflation and noisy histories. The benchmark uses 216 held-out synthetic
forecasts, plus 60 additional varied-history checks; it is development evidence,
not proof of accuracy on unseen real households. Unannounced life changes,
irregular spending and moving-calendar events remain hard to predict.

Monthly history is the learning unit: completed months refine the forward
estimate; adding transactions to an incomplete month does not treat that partial
month as a complete observation. The current implementation forecasts the next
budget month from complete history, not an unlimited multi-year spending path.

The displayed forecast and budget explain uncertainty without competing primary
actions. Default, low-confidence, stale-data and constrained-income states have
component coverage; simulator checks verified the rising and seasonal populated
states. Full screen-reader traversal and all device/font combinations were not
rerun for this follow-up.

## Rollout boundary

No production changes were published. Deployment must apply
`supabase/migrations/20260920000000_spending_baseline_forecasts.sql` before the
updated `personality-engine`, then recompute user baselines to populate forecasts.
The app changes also need the normal release process. Until the updated backend
and client are deployed, existing production payloads keep the legacy fallback.

The edge wrapper and additive migration were reviewed locally; no live Supabase
deployment was executed, and Deno is unavailable in this environment. Paging,
persistence failure behavior, client parsing and proposal integration were tested
through their shared TypeScript helpers.
