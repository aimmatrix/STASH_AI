# Monthly spending forecast regression backtest — 20 September 2026

The independent forecast stress suite passes **18 tests**, including **216 held-out monthly forecasts across nine synthetic households** and output-safety checks across another 60 varied histories. No real accounts, bank transactions, or production writes were used.

## Reproduce

```sh
FORECAST_BACKTEST_REPORT=1 npm test -- --runInBand __tests__/spendingForecastStress.test.ts
npx eslint __tests__/spendingForecastStress.test.ts
```

Both commands passed on 20 September 2026. The first prints the per-household results as JSON. The model under test is `supabase/functions/_shared/spendingForecast.ts`; this suite does not mock it.

## Method

Each held-out prediction receives only monthly observations before its target month. The comparator is the arithmetic mean of the immediately preceding three observed monthly totals. This measures the predictive value of the new model against a rolling-three baseline; it is not an end-to-end comparison of every legacy budget rule.

Each household contributes 24 forecasts. Stable, noisy, rising, falling, step-change and exceptional-expense histories start evaluation after 12 observations. Seasonal histories start after 24 observations. Calendar months begin in January 2022. The model may internally restrict its training window; the test still supplies all available earlier observations.

Noise comes from a deterministic linear congruential generator seeded with `20260920`. It does not repeat each year, so the noisy stable benchmark cannot accidentally become a perfectly repeated annual pattern. Seasonal prices follow a fixed January–December pattern of `600, 550, 650, 600, 650, 700, 850, 700, 650, 700, 800, 1400`. Inflation adds 10 currency units per month; the noisy seasonal case adds twice the seeded noise. Exact history generation is in the test file.

## Results

MAE is mean absolute error in the same currency units as the input. A smaller value is better. Coverage is the fraction of actual held-out amounts inside the returned uncertainty band.

| Synthetic household | Forecast MAE | Rolling-three MAE | Band coverage |
| --- | ---: | ---: | ---: |
| Stable spending | 0.00 | 0.00 | 100% |
| Noisy stable spending | 19.71 | 19.54 | 100% |
| Gradually rising spending | 0.00 | 30.00 | 100% |
| Gradually falling spending | 0.00 | 40.00 | 100% |
| Sustained higher living costs | 25.00 | 25.00 | 91.7% |
| Occasional unmarked exceptional expenses | 150.00 | 300.00 | 91.7% |
| Annual seasonal spending | 0.00 | 186.11 | 100% |
| Annual seasonality with inflation | 0.00 | 186.11 | 100% |
| Noisy annual seasonality with inflation | 44.04 | 184.92 | 91.7% |

Across these equally weighted histories, forecast MAE is approximately **26.53**, against **107.96** for the rolling-three average: **75.4% lower error on this synthetic benchmark**. Values are aggregated from the displayed, rounded household MAEs. The noisy stable household is slightly worse, by 0.17 per month, and the step-change household ties the baseline. The result is not a claim that the model always improves every household.

## Failures found and retested

1. **Sparse calendar trend:** January 100, April 400 and July 700 initially produced an August estimate of 400. The model treated the gaps as a reason to discard the trend. The corrected model uses elapsed calendar months for a coherent sparse trend and keeps sparse evidence low-confidence. The regression requires an August estimate between 750 and 850.
2. **New rise after a long stable period:** twelve months at 300 followed by 450 and 600 initially predicted 450. The recent six-month fit and selection rule missed the emerging pattern. A coherent recent-three fallback and tied-error selection now pass the required 650–850 range.
3. **New decline after a long stable period:** twelve months at 900 followed by 750 and 600 initially predicted 750. The same fix passes the required 350–550 range.

Additional tests verify a three-month 300/450/600 rise, stable spending, sustained step changes, outlier resistance, nonnegative falling forecasts, observed zero versus absent months, stale-history confidence, seasonal learning, annual inflation, target/future-observation exclusion, input immutability, ordering, and finite nonnegative uncertainty bands across varied histories.

## Interpretation and limits

These are deterministic development regression histories, not an untouched real-world evaluation set. They deliberately include learnable linear and annual patterns; zero error on those patterns does not establish perfect real-world prediction. The model and its fixes were developed with these scenarios available.

The returned bands are practical uncertainty ranges, not statistically calibrated confidence intervals. Their observed coverage here does not establish a particular coverage rate in production.

A sudden spending jump or exceptional purchase cannot generally be predicted from a previously stable series alone. Such months still incur errors; improved robustness mostly avoids carrying one exceptional expense into several later budgets. More observations can support trend or annual-pattern recognition, but do not guarantee steadily declining error when a person's circumstances change.

The test supplies completed monthly totals. Whether transactions are assigned correctly to months and categories, whether missing import history is identified, and whether recommendations respect income and committed costs belong to integration and budget-allocation tests. A spending forecast is an estimate of likely spending, not permission to spend or an affordability check.
