# Feature usage monitoring (PostHog)

How we know which features people use, which they don't, and what to cut.

PostHog project: `156279` on `https://eu.posthog.com` (org Astra AI).

## How it works

1. Every custom event goes through `track()` in `lib/analytics.ts`; every screen view goes through `screen()` in the same file (called from `app/_layout.tsx` on route change).
2. Both stamp two properties from the registry in `lib/analyticsFeatures.json`:
   - `feature` — one of ~33 feature ids (`pots`, `atlas_chat`, `split_bill`, ...)
   - `feature_area` — the group it belongs to (`core`, `save`, `ai`, `social`, ...)
3. `scripts/posthog/setup.mjs` builds the dashboards in PostHog from that same registry. For events captured before this shipped, the HogQL derives the feature from the event name / screen path, so history is covered too.
4. `__tests__/analyticsFeatures.test.ts` fails the build when a new event or screen is not in the registry, so the dashboards cannot silently go stale.

## Dashboards

| Dashboard | Answers |
|---|---|
| Feature usage — reach | Which features do active users touch in 30 days, and which are under 5% (cut candidates). Screen reach. Reach by area. |
| Feature usage — depth & retention | Do users who touch feature X in week 1 come back more than baseline. Activation, monetisation, Atlas and Solon funnels. Stickiness (DAU/MAU) per feature. |
| Launch — what students do (start here) | The six launch questions on one page: where time goes, what people do, what they tap (incl. rage taps), what they skip (unused features, onboarding drop-off), what brings them back, and where sessions end. Pinned. |
| Product health | DAU/WAU/MAU, events per active user, and an "unmapped events" table that should stay empty. |

Internal accounts (dev/test emails) are excluded via the project-level test-account filter the script sets, and again inside every HogQL query.

## Weekly digest

```bash
node scripts/posthog/digest.mjs --out digest.md   # read-only; plain-English markdown
```

Headline numbers (active people, sessions per person, median session, week over week), then Doing / Not doing / Clicking and rage taps / Helping / Fix-Remove-Improve, each finding one line with its number and a suggestion. Numbers backed by fewer than 10 people say "small sample". Rules and thresholds live in `scripts/posthog/digestRules.cjs`.

## Reading it: the cut/keep loop

Once a fortnight:

1. Open "Feature usage — reach". Sort by `pct_of_active_users`.
2. Anything under 5% for two consecutive reads that is not brand new goes on the cut list. Check "Retention by first-week feature" first: a low-reach feature with high returned_pct is a hidden gem to promote, not cut.
3. Anything with high reach but low `events_per_user` is a feature people find and abandon. Look at its funnel before redesigning.
4. Check "Unmapped events". If it is non-empty, the registry is behind the code: fix `lib/analyticsFeatures.json` and re-run the script.

## Adding a feature or event

1. Add the `Analytics.xyz` method in `lib/analytics.ts`.
2. Add the event name to `events` in `lib/analyticsFeatures.json` (and a new feature id + area if it is a new feature). New screens get a prefix rule in `screens`.
3. Run `npx jest __tests__/analyticsFeatures.test.ts`.
4. Re-run the setup script so the historical-mapping SQL in the dashboards knows the new event:

```bash
POSTHOG_PERSONAL_API_KEY=phx_... node scripts/posthog/setup.mjs
```

## Script modes

```bash
node scripts/posthog/setup.mjs --dry-run   # plan only
node scripts/posthog/setup.mjs             # create/update dashboards + test-account filter
node scripts/posthog/setup.mjs --verify    # apply, then run every query and print row counts
node scripts/posthog/setup.mjs --report    # no writes: print reach, low-reach and unmapped tables
node scripts/posthog/setup.mjs --verify --only=Launch   # check just the launch dashboard's queries
```

The key needs scopes `insight:write`, `dashboard:write`, `project:write`, `query:read`. It is read from `POSTHOG_PERSONAL_API_KEY` in the environment or `.env`. Never commit it.

## Caveats

- `feature` on the wire only exists from the build that includes this change. Trends insights that break down by the `feature` property (not HogQL) fill in from that build onward; the HogQL tables cover history.
- Exact amounts never reach PostHog (see `amountBand` in `lib/analytics.ts`). Feature stamping adds no new personal data.
- Payers and MRR still come from RevenueCat, not from PostHog subscription events.
