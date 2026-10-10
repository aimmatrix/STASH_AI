# Weekly scorecard

Definitions: `docs/metrics/definitions.md`. Links and how each shows up: `docs/growth/campaign-links-2026-10.md`.
Why attribution was empty: `docs/metrics/attribution-findings-2026-10.md`.

## One-time setup (owner / main session, in order)

1. Apply `supabase/migrations/20261011090000_profiles_acquisition_attribution.sql` **by name** through MCP
   `apply_migration` (name `profiles_acquisition_attribution`). Never `supabase db push`.
2. Apply `supabase/migrations/20261011090100_analytics_canonical_views.sql` the same way
   (name `analytics_canonical_views`). Read-only views in a new `analytics` schema; nothing existing changes.
3. Run `population_reconcile.sql` and compare with the reconciliation in the migration header (312 / 26 / 286 / 5 / 18 / 263 / 268).
4. Run the first `.hogql` once each (they were written without PostHog access): send any HogQL error back via REQUESTS.md.

## Each week

Run every file below and save its rows as JSON in one folder (`2026-10-12/`). Supabase files take no
parameters. HogQL files take `{{FROM}}` (a Monday, inclusive) and `{{TO}}` (the next Monday, exclusive): run
one ISO week per call (per-person aggregates over longer windows time out, and results cap at 100 rows unless
`LIMIT` is set; the files set it). Name a slice `<query>.<FROM>.json`; the renderer concatenates slices.

| File | Source | Output name |
|---|---|---|
| `population_reconcile.sql` | Supabase | `population_reconcile.json` |
| `acquisition_accounts.sql` | Supabase | `acquisition_accounts.json` |
| `anonymous_sessions.sql` | Supabase | `anonymous_sessions.json` |
| `funnel_registered.sql` | Supabase | `funnel_registered.json` |
| `returning_weekly_value.sql` | Supabase | `returning_weekly_value.json` |
| `value_retention_w4.sql` | Supabase | `value_retention_w4.json` |
| `measurement_coverage.sql` | Supabase | `measurement_coverage.json` |
| `acquisition_first_opens.hogql` | PostHog | `acquisition_first_opens.<FROM>.json` |
| `funnel_prelogin.hogql` | PostHog | `funnel_prelogin.<FROM>.json` |
| `consulted_plan.hogql` | PostHog | `consulted_plan.<FROM>.json` |
| `health_internal_flag.hogql` | PostHog | `health_internal_flag.<FROM>.json` |
| `health_release_reach.hogql` | PostHog | `health_release_reach.<FROM>.json` |
| `health_failures.hogql` | PostHog | `health_failures.<FROM>.json` |

From the owner (optional; missing = "pending", never zero): `store_downloads.json`
(`[{week_start, store, market, campaign, downloads}]` from App Store Connect / Play Console),
`revenue.json` (the S1 payer report: `{as_of, source, paying_subscriptions, mrr_gbp, proceeds_28d_gbp, trials_active, ..., unreconciled, notes}`),
`health_manual.json` (`{crash_free_sessions: {value, note}, failed_money_writes, purchase_failures, job_outcomes, cash_spend_gbp}`).

Then:

```bash
node scripts/ops/scorecard/render.ts 2026-10-12 --as-of 2026-10-12 > scorecard-2026-10-12.md
```

Node 22.18+ runs the `.ts` file directly. `__tests__/fixtures/scorecard/` is a complete synthetic example of every input.

## Checks

* `npx jest __tests__/scorecardRender.test.ts __tests__/scorecardQueries.test.ts __tests__/installAttribution*.test.ts`
* `views-smoke.mjs` runs both migrations and every `.sql` file in PGlite against a made-up cast (it needs
  `@electric-sql/pglite`, deliberately not a dependency; see the header for the one-line install). It is the only
  test of the SQL; re-run it after any change to a view or a query.
