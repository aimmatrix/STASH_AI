# Catch-up measurement

How we will know whether the catch-up journey works (`docs/strategy/engagement-retention-plan-2026-11-03.md` §3 and §6;
logging brief 4 Nov §2 and §8). Built 4 Nov 2026. **Read-only everywhere: no PostHog insight/dashboard writes, no database writes.**

| File | What |
|---|---|
| [`EVENTS.md`](EVENTS.md) | The new events, the helper signatures the UI and reminder slices call, and what counts as a completion |
| [`BASELINE-2026-11-04.md`](BASELINE-2026-11-04.md) | The dated "before" numbers from the existing expense-journey events and the ledger, and what could not be measured |
| [`queries/`](queries) | Every query, each with its source, event definition, exclusions, window and numerator/denominator in its header |
| [`run.mjs`](run.mjs) | A read-only HogQL runner (SELECT/WITH only; key from `POSTHOG_PERSONAL_API_KEY`, never printed) |

## The measures

1. **Primary outcome.** First completers who complete another deliberate catch-up on a different local day within 14 days ÷ first completers with a
   full 14-day window (`first_day <= today - 15`). From the durable table: `20_`. From events: `22_`. Immature cohorts are reported separately, never as failures.
2. **Companions, always shown beside it.** First completion ÷ all eligible exposed, and repeat completion ÷ all exposed (`22_`), so people blocked before saving
   cannot be hidden by good results among savers.
3. **First-use funnel.** Exposed → capture started → review reached → durable save → summary viewed → later catch-up (`10_`, then `22_`). Baseline twin: `11_`, `21_`.
4. **Splits** by platform, app version, cadence, first kind, access state and market (`20_`, `23_`). A group under 10 people is labelled `tiny` and gets counts only.
5. **Reminders** as separate observations: scheduled, responded, then completed (`24_`). **Health** of the measurement itself: `25_`. Read it first.

## Which query runs when

| Query | Source | Runs |
|---|---|---|
| `00_population_ids.sql`, `01_population_counts.sql` | Supabase | now |
| `11_firstuse_funnel_baseline.hogql`, `21_primary_outcome_baseline.hogql` | PostHog | now (pre-catch-up events) |
| `26_primary_outcome_db_proxy_baseline.sql` | Supabase | now (ledger proxy) |
| `10_`, `22_`, `23_`, `24_`, `25_*.hogql` | PostHog | once a build that emits the `catchup_*` events is live (verified to run today and return zero rows) |
| `20_primary_outcome_table.sql` | Supabase | **once `public.catchup_checkins` exists** (migration `20261104120000_catchup_checkins`, staged, not applied on 4 Nov) |

How `20_` was checked without the table: its logic ran against a synthetic fixture swapped in for the table (seven real account ids as owners, relative days; same-day
repeats, a 20-day gap, an undone repeat, an immature cohort and a no-spend repeat) and returned the expected 7 first completers, 6 full window, 2 repeated, 1 immature.
That fixture is not committed; recreate it by replacing `from public.catchup_checkins c` with a `VALUES` subquery.

## How to run

```bash
# 1. The real-user ids (a list of real people: keep the file OUTSIDE the repo)
supabase db query --linked -f docs/metrics/catch-up/queries/00_population_ids.sql \
  | python3 -c "import sys,json;t=sys.stdin.read();print(','.join(r['id'] for r in json.loads(t[t.index('{'):t.rindex('}')+1])['rows']))" > /tmp/real_ids.txt

# 2. A HogQL query (--from inclusive, --to exclusive, UTC; --env-file if there is no .env in the cwd)
node docs/metrics/catch-up/run.mjs docs/metrics/catch-up/queries/22_primary_outcome_hogql.hogql \
  --ids-file /tmp/real_ids.txt --from 2026-11-04 --to 2026-12-02

# 3. A Supabase query (edit the `params` CTE first: cohort_from = the flag-on date)
supabase db query --linked -f docs/metrics/catch-up/queries/20_primary_outcome_table.sql
```

`supabase db query` needs the project linked (`supabase/.temp/project-ref`); a fresh worktree has none. Never run `supabase db push` here.

## Counting rules (the traps)

- **Real user** = registered account that is not anonymous (`is_anonymous`), not `profiles.is_internal`, not the Alex Carter demo persona, not the internal email
  rule, not an `@stashai.app` email, and not id prefix `647b28e0` (the scripted-device account). The id list comes from `analytics.real_accounts`; PostHog queries match
  people through `person_distinct_ids`, so a pre-sign-in device merged into an account is counted once, as that account.
- **HogQL silently caps at 100 rows** unless a `LIMIT` is set: every query sets one. Coalesce every term in "real user" SQL (`null` drops rows silently).
- **Payers are RevenueCat only.** Nothing here reads `is_pro` or any subscription column; do not add payer splits from the database.
- **Production, non-emulator, analytics schema ≥ 2, app events** only; matured windows (shown/started more than 24 h ago) for funnels.
- **A distinct `operation_id` is one catch-up**; events can repeat, rows cannot. An undone fact is not a completion.
- **Local day, not UTC day**, everywhere: the table's `local_day`, or an event's timestamp plus its `utc_offset_min`. Day arithmetic is date arithmetic, so the 25 Oct clock
  change cannot shift a day.
- **Tiny groups are labelled**, and one person can be most of a group: quote the top person's share when it matters (see the baseline).
