# PostHog feature-usage setup

`setup.mjs` configures PostHog project **156279** on `https://eu.posthog.com` so we can
see which app features people actually use — and which nobody touches.

It is **idempotent**: dashboards and insights are matched by exact name, so re-running
reuses the dashboards and PATCHes the existing insights in place. Safe to run any time
the feature registry changes.

## Run it

```bash
# key from process.env, or a KEY=VALUE line in .env at the repo root
export POSTHOG_PERSONAL_API_KEY=phx_...

node scripts/posthog/setup.mjs             # apply everything, print a summary + URLs
node scripts/posthog/setup.mjs --dry-run   # print the plan + the HogQL for insight #1, no writes, no key needed
node scripts/posthog/setup.mjs --verify    # read-only: run every HogQL query, print row counts (+ first rows for #1/#15)
node scripts/posthog/setup.mjs --report    # no writes: print "what should we cut" tables to the terminal
```

Overrides: `POSTHOG_HOST` (default `https://eu.posthog.com`), `POSTHOG_PROJECT_ID`
(default `156279`). The key is never printed.

## What it creates

`--verify` and `--report` never write anything — they only POST to the query endpoint.

**Project settings** — our internal/test-account filter is *merged* onto the project's existing `test_account_filters` (deduped on key + type + operator + value, so re-runs are no-ops and UI-added filters survive)
: the person filter `is_internal` is not `true`, plus `test_account_filters_default_checked: true`.
The older `email` not-regex filter, if the project still has it, is left alone. Every HogQL
query *also* filters inline, because HogQL insights don't always honour the project filter:
`person_id NOT IN (SELECT id FROM persons WHERE toString(properties.is_internal) = 'true')`.
It keys on the person's current flag, so events sent before the flag was set are dropped too,
and it never reads `email`.

**Where `is_internal` comes from.** `profiles.is_internal` (migration
`20260923100200_profiles_is_internal.sql`, seeded from the old email rule plus the QA
domains and the owner/QA ids; clients cannot write it) is the source of truth. The app stamps
it on the person at every launch (`lib/analyticsTraits.ts`, alongside `market`), and
`mark-internal.mjs` backfills persons who have not opened the app since:

```bash
node scripts/posthog/mark-internal.mjs --ids-file ids.txt           # dry run (default): print what would be sent
SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... \
  node scripts/posthog/mark-internal.mjs                            # dry run, ids = profiles where is_internal
node scripts/posthog/mark-internal.mjs --ids-file ids.txt --apply   # POST $set is_internal=true to /batch/
```

It needs `POSTHOG_PROJECT_TOKEN` (env or `.env`) and posts to `POSTHOG_HOST` (default
`https://eu.i.posthog.com`). Neither key is ever printed.

**New test accounts are NOT flagged automatically.** The migration's seed `UPDATE` runs
once; no trigger or job sets `is_internal` afterwards. A QA, sim-verify, `@example.com` or
company-domain account created after the migration is applied counts as a real user in
every dashboard, in `scripts/metrics/uk_activation_week1.sql` and in the backlog cohort
until the seed is re-run. The old email filter caught these by itself; the flag does not.
So whenever new test accounts exist (the spare-sim onboarding runs, the W11 sim checks),
re-run the seed first.

Run order:
1. Apply the migration (first time only).
2. Re-run the seed: the `update public.profiles p set is_internal = true …` statement at
   the end of `supabase/migrations/20260923100200_profiles_is_internal.sql`, copied
   verbatim, through MCP `execute_sql`. It is idempotent (`and not p.is_internal`) and
   only ever sets the flag. A new test account that matches none of its rules (another
   email, or an anonymous account with no email) needs its id added by hand:
   `update public.profiles set is_internal = true where id = '<uuid>';`.
3. `mark-internal.mjs` dry run, then `--apply`.
4. `setup.mjs --dry-run`, apply, `--verify`.

Every HogQL query scans **custom events plus `$screen` only**
(`not startsWith(event, '$') or event = '$screen'`), so PostHog's own `$app_opened`,
`$identify`, `$feature_flag_called` etc. can't inflate reach. "Unmapped events" excludes
all `$`-prefixed events, so an empty table there means the registry is complete.

**Dashboard: Feature usage — reach** (pinned)

1. Unique users by feature (30d) — HogQL table: feature, area, unique_users,
   pct_of_active_users, events_per_user, unique_users_prev_30d, delta. Every feature in
   the registry appears, even at zero users.
2. Feature reach by week — weekly unique users broken down by the `feature` event
   property, 90d. Only fills for post-build events (see below).
3. Screen reach (30d) — `$screen_name`, unique_users, views, views_per_user, top 100.
4. Low-reach features (<5% of active users, 30d) — the cut list.
5. Feature area reach (30d) — the same data rolled up to the 15 areas.

**Dashboard: Feature usage — depth & retention**

6. Weekly retention (all users) — first-time weekly retention on `$screen`, 8 weeks.
7. Retention by first-week feature — for users first seen 14–60 days ago: per feature used
   in their first 7 days, users and % who came back in days 8–30, plus an `ALL` baseline row.
8. Activation funnel — `onboarding_started → onboarding_completed → activated → transaction_logged`.
9. Monetisation funnel — `paywall_viewed → free_trial_started → subscription_started`.
10. AI features funnel — `atlas_chat_opened → atlas_message_sent`.
11. Solon funnel — `solon_free_call_offered → solon_free_call_taken → solon_call_started`.
12. Feature stickiness (DAU/MAU by feature, 30d).

**Dashboard: Product health**

13. DAU / WAU / MAU — daily trend, 30d.
14. Events per active user per day — HogQL, daily.
15. Unmapped events (feature = other) — any row means `lib/analyticsFeatures.json` is stale.

**Dashboard: What sells — gates → paywall → paid** (pinned) — which features push people to
the paywall and which of those actually convert. Read weekly after the free-Pro promo ends
on 1 Oct 2026.

16. Pro gate hits by feature (30d) — unique users who hit a Pro gate, broken down by `gated_feature`, bar chart.
17. Paywall views by trigger (30d) — unique users who viewed the paywall, broken down by `trigger`, bar chart.
18. Paywall → trial → paid, by trigger (30d) — funnel `paywall_viewed → free_trial_started → subscription_started`, broken down by `trigger`.
19. Paid conversions by product (90d) — weekly `subscription_started` count, broken down by `product_id`.
20. Feature → gate → paywall → paid table (30d) — HogQL table, one row per `gated_feature` seen in `pro_gate_viewed`: gate_users, paywall_users, trial_users, paid_users (the latter three matched back by the paywall's `trigger` property, not by person), and paid_rate = paid_users / gate_users.
21. Promo-expiry banner → Keep Pro → paid (30d) — funnel `promo_expiry_banner_shown → promo_expiry_keep_pro_tapped → paywall_viewed → subscription_started`.

## How the feature mapping works

`lib/analyticsFeatures.json` is the single source of truth. The client stamps `feature` and
`feature_area` on every event and `$screen`, but only from the next app build onward — so
every HogQL query derives the feature as:

```
coalesce(<registry-gated properties.feature>, <event-name map>, <$screen_name prefix map>, 'other')
```

`properties.feature` is not trusted raw: historical rows put free text there (e.g.
`pro_gate_viewed` sent `'Solon call'`), so it is passed through
`transform(value, FEATURE_LIST, FEATURE_LIST, '')` and only used when it is an id the
registry actually knows. Otherwise the coalesce falls through to the maps.

Both maps are generated from the JSON at runtime by `featureExpr()` in `lib.cjs`, using the
same longest-prefix-wins semantics as `featureForScreen()` in `lib/analyticsFeatures.ts`.
Add an event or route to the JSON, re-run the script, and the dashboards follow.

`lib.cjs` holds the pure helpers (feature/screen SQL generation, the internal-account filter
and `$set` batch, `.env` parsing) and is unit tested by `__tests__/posthogSetupLib.test.ts`.
