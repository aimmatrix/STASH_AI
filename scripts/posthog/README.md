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

node scripts/posthog/setup.mjs --dry-run   # print the plan, no key, no network, no writes
node scripts/posthog/setup.mjs --verify    # read-only: run every HogQL tile once, print row counts (--only=<name> for one)
node scripts/posthog/setup.mjs --report    # read-only: print "what should we cut" tables to the terminal
node scripts/posthog/setup.mjs --apply     # WRITES: create/update the managed dashboards and insights, print URLs
node scripts/posthog/setup.mjs --apply --project-filters   # also merges the is_internal test-account filter (project-wide)
```

Exactly one mode is required. With no flag, or an unknown or misspelt flag, the script prints this usage
and exits 2 without touching PostHog (analytics schema 2, 2026-10; before that, no flag meant "apply").
`--apply` only updates insights it manages (their description carries a managed marker); a same-named
insight someone made by hand is left alone. The project-wide test-account filter is only changed with
`--project-filters`.

Overrides: `POSTHOG_HOST` (default `https://eu.posthog.com`), `POSTHOG_PROJECT_ID`
(default `156279`). The key is never printed.

## What it creates

`--verify` and `--report` never write anything — they only POST to the query endpoint.

**Project settings (only with `--apply --project-filters`)** — our internal/test-account filter is *merged* onto the project's existing `test_account_filters` (deduped on key + type + operator + value, so re-runs are no-ops and UI-added filters survive)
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

**New test accounts are flagged by a trigger, by email only.** After the migration,
`trg_mark_internal_account` (on `auth.users`) applies the same email rule as the seed,
`public.is_internal_email()`, whenever an account is created or gets an email: QA,
sim-verify, `@example.com` and company-domain accounts are internal from sign-up. It only
ever sets the flag. It does not know ids, so an internal account with any other address,
or none (an anonymous test account), still counts as a real user in every dashboard, in
`scripts/metrics/uk_activation_week1.sql` and in the backlog cohort until it is flagged by
hand.

Run order:
1. Apply the migration (first time only; it seeds the existing accounts and adds the trigger).
2. Only for a test account the email rule can't see: flag it by hand, through MCP
   `execute_sql`: `update public.profiles set is_internal = true where id = '<uuid>';`.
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

**Dashboard: Launch — what students do (start here)** (pinned, id 982022) — six questions, each headed by a
markdown text tile; read top to bottom. Built from `launchQueries.cjs`, so `digest.mjs` runs the same SQL (on a
narrower population, see "The weekly digest").
Tap-based tiles use `$autocapture`; the tap "element" is the app's `ph-label` (`tab.home`, `paywall.purchase`)
when the chain has one (lowercase, dotted), else the first meaningful component name, else `(unlabelled)`.
Screen paths are normalised (`/goals/<uuid>` -> `/goals/:id`).

- **A. Where they spend time** — 22. Time on screen (14d; from the gap to the next `$screen` /
  `Application Backgrounded` in the same session, capped at 10 min, last row dropped; sessions that carry the
  app's `screen_time` event use that instead). 23. Sessions per week (four rolling 7-day windows).
- **B. What they do** — 24. Top screens by people, 14d vs prior 14d. 25. Top custom events by people, with feature and area.
- **C. What they tap** — 26. Tap hotspots. 27. Rage taps (3+ taps, same person + screen + element, within 2s;
  a run counts once). 28. Taps per screen view.
- **D. What they don't do** — 29. Features under 5% of active people (the reach SQL, filtered). 30. Onboarding step
  drop-off per `flow_version` (steps branch, so read it as reach, not a strict funnel). 31. Registered routes
  with zero views in 30d.
- **E. What helps** — 32. Week-1 feature use vs coming back, with `vs_baseline`. 33. Push / email / link -> app from
  `notification_opened` / `deep_link_opened` (nearly empty until the release that adds attribution ships to phones).
- **F. What's not helping** — 34. Exit screens (share of sessions ending on X vs X's share of views).
  35. One-and-done features (one active day vs two or more, 30d).

Text tiles are matched on re-run by their first line, layouts are rewritten every run (one full-width tile per
row, in plan order), and nothing is ever deleted or unpinned.

**"Retention by first-week feature" SQL** now maps features only over the 14-60 day cohort (the old version mapped
every event first and overran PostHog's ~10s query limit). Same output columns.

## The weekly digest

```bash
node scripts/posthog/digest.mjs                        # markdown to stdout
node scripts/posthog/digest.mjs --out digest.md        # markdown to a file
```

Read-only (only POSTs HogQL). Needs `POSTHOG_PERSONAL_API_KEY`. Runs the dashboard's queries and writes headline
numbers (active people, sessions per person, median session, active people by region, week over week) plus five
short sections: Doing, Not doing, Clicking / rage taps, Helping, Fix / Remove / Improve. Counts only, never ids or
emails; any number backed by fewer than 10 people is tagged "small sample". Exit code 2 = some queries failed (listed
in the file); the heavy retention query can time out when PostHog is busy, so re-run before reading a gap.

**Population (`lib.cjs` `digestPopulationSql`).** The digest and the launch dashboard tiles count the same people;
the other dashboards still filter on `is_internal` only. It keeps app events (`$lib = posthog-react-native`, so no web Lab), production or
pre-v2 builds (no development or emulator events), non-internal people, and drops **store test devices**: persons whose
app events all come from US IP addresses, active on one day only, who never signed in (no `$identify` or `$set`).
Those are App Review and Play pre-launch devices; they made a release week read as a 39% drop (15 Oct 2026,
`docs/insights/behaviour-report-2026-10-15.md` §0). The headline says how many were left out. A US person who signs
in or comes back on a second day always counts. The rule reads event GeoIP, so it stops matching if GeoIP is dropped
at ingestion.

Rules (all in `digestRules.cjs` `RULES`, unit tested in `__tests__/posthogDigest.test.ts`):
- **Remove**: under 5% of active people and first seen 30+ days ago (younger = "too new", never used = "check it is live").
- **Fix**: rapid taps from 3+ people on one element, or a screen where sessions end at 2x or more of its view share.
- **Improve**: 20%+ reach but 70%+ of users used it on one day only (onboarding, sign-in, paywall excluded by design).
- **Double down**: week-1 users came back at 2x or more the baseline rate.

## Files

`setup.mjs` (dashboards), `digest.mjs` (weekly markdown), `client.mjs` (shared HTTP), `lib.cjs` (registry -> SQL,
internal filter, shared reach + retention SQL), `launchQueries.cjs` (launch dashboard SQL + plan),
`digestRules.cjs` (digest rules + formatting), `mark-internal.mjs`.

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
