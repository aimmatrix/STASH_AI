# v2 query validation: read-only run on 2026-10-12

**READ-ONLY VALIDATION, 2026-10-12 (approx. 11:10–11:40 UTC).** Nothing was created, updated, deleted, migrated
or published. PostHog: `node scripts/posthog/setup.mjs --verify` only (it POSTs to `/api/projects/156279/query/`
and nothing else; every write path is inside `apply()` / `syncTiles()`, which `--verify` never calls).
Supabase (project `inilmwnucqhxdnznlidt`): MCP `execute_sql` running SELECT / WITH / EXPLAIN only, as `postgres`
with the default `statement_timeout = 2min`. Aggregates only: no user ids, emails, merchants or amounts appear here.
Branch: `feat/behaviour-intelligence-2026-10` (base f1dcad5b), uncommitted working tree.

All four `*_v2.sql` files were read in full first. Each is one pure `WITH … SELECT` statement: no DDL or DML, and
no function with side effects (`generate_series`, `date_bin`, `date_trunc`, `now()`, and `analytics.safe_tz()`
through the views: STABLE, it reads `pg_catalog.pg_timezone_names`).

---

## 1. PostHog: `setup.mjs --verify` (41 HogQL tiles)

| Result | Tiles |
|---|---|
| OK | 0 |
| FAIL `403 authentication_failed` ("Personal API key found in request Authorization header is invalid") | 41 of 41, including all 13 v2 tiles (J1–J9, H1–H3, and "v2 · Feature → gate → paywall → paid") |

- The key was read from `STASH_AI-main/.env` into the environment of that one command only, and was never printed.
  The same key, unchanged since 19 Sep (the same hash in the `STASH_AI-latest` and `STASH_AI-233-store-names`
  `.env` files), worked for the 2026-10-11 evidence pull. A single-tile retry (`--only='j1 completion'`) at
  11:13 UTC returned the same 403. The key has most likely been revoked or rotated in PostHog.
- **No HogQL was evaluated.** The v2 tiles and the two scorecard slices (`expense_journeys_v2.hogql`,
  `measurement_coverage_v2.hogql`) are still **unvalidated live**. Re-run `setup.mjs --verify` (and each `.hogql`
  file for one ISO week) once the owner issues a valid personal API key. New v2 events are not live yet, so J1–J9
  and H3 should return 0 rows; an error is not expected. (Correction, same day: H1, H2 and the v2 tiles on "What
  sells" read events or people that already exist, so they return rows before the update; see
  09-dashboards-and-queries.md.)

## 2. Supabase scorecard files

| File | As written | Run time | Rows |
|---|---|---|---|
| `weekly_money_task_users_v2.sql` | OK | ≈112 s (timed with the same body and a summary select): **93% of the 120 s timeout** | 32 (8 weeks × 4 markets) |
| `activation_v2.sql` | **ERROR 57014: statement timeout** (context: SQL function `safe_tz`) | > 120 s | none |
| `value_retention_v2.sql` | **ERROR 57014: statement timeout** (context: `safe_tz`) | > 120 s | none |
| `timing_v2.sql` | **ERROR 57014: statement timeout** (context: `safe_tz`) | > 120 s | none |

**Cause (measured):** `analytics.safe_tz()` costs about **54 ms per call** (307 calls in 16.4 s; it scans
`pg_timezone_names` and has `SET search_path`, so it is never inlined). The shared `cand` CTE selects `m.*` from
`analytics.money_action_candidates`. That makes the view compute `action_local_date` and `week_start` for each of
the 1,050 candidate rows, with about 2 `safe_tz` calls per row. The `accts`/`zones` CTEs also call it once for each
`r.tz_effective` they reference. Selecting the needed view columns explicitly takes 17 ms. Validation variants that
list `cand` columns explicitly and materialize `analytics.real_accounts` once (`ra as materialized (…)`), with the
logic otherwise unchanged, ran in **14.5 s** (activation), **15.1 s** (retention) and **14.3 s** (timing). The
numbers in sections 4–6 come from those variants. They are labelled VARIANT and the files were not changed.

Live sizes: `analytics.real_accounts` = 268, `analytics.money_action_candidates` = 1,050 rows.

## 3. WMTU v2 (`weekly_money_task_users_v2.sql`, as written; first v2 baseline)

All markets summed. `complete` per the file's Monday-12:00-UTC rule (the run was before 12:00 UTC on 12 Oct, so the
week of 5 Oct was still incomplete).

| Local ISO week | Complete | WMTU | New | Retained | Reactivated | Churned | Returning | Lenient | Expense-family accts |
|---|---|---|---|---|---|---|---|---|---|
| 2026-08-24 | yes | 2 | 1 | 0 | 1 | 1 | 1 | 2 | 0 |
| 2026-08-31 | yes | 7 | 5 | 0 | 2 | 2 | 2 | 8 | 2 |
| 2026-09-07 | yes | 3 | 0 | 2 | 1 | 5 | 3 | 3 | 2 |
| 2026-09-14 | yes | 3 | 1 | 2 | 0 | 1 | 2 | 9 | 1 |
| 2026-09-21 | yes | 5 | 3 | 1 | 1 | 2 | 2 | 6 | 2 |
| 2026-09-28 | yes | 6 | 3 | 1 | 2 | 4 | 3 | 7 | 2 |
| 2026-10-05 | no (in progress at run time) | 7 | 2 | 2 | 3 | pending | 5 | 9 | 4 |
| 2026-10-12 | no | 1 | 0 | 1 | 0 | pending | 1 | 1 | 1 |

Totals over the 8 weeks: WMTU 34, lenient 45, expense-family 14, uncertain accounts 0. Identity checks hold in
every row: WMTU = new + retained + reactivated, and WMTU(W−1) = retained + churned.

## 4. Activation A2.v2 (VARIANT of `activation_v2.sql`)

Monthly sign-up cohorts, all markets summed (45 rows returned: 24 month rows, 21 week rows).

| Sign-up month | Sign-ups | Eligible (7 d closed) | Immature | First task ≤ 7 d | Lenient |
|---|---|---|---|---|---|
| 2026-04 | 19 | 19 | 0 | 3 | 6 |
| 2026-05 | 118 | 118 | 0 | 12 | 14 |
| 2026-06 | 70 | 70 | 0 | 7 | 10 |
| 2026-07 | 6 | 6 | 0 | 0 | 0 |
| 2026-08 | 13 | 13 | 0 | 2 | 2 |
| 2026-09 | 31 | 31 | 0 | 5 | 13 |
| 2026-10 | 5 | 1 | 4 | 1 | 1 |

Rolling pooled figure over the last 4 closed months (Jun–Sep), as `render.ts` would compute it: **14/120 (11.7%,
95% Wilson CI ≈ 7.1–18.6%)**; lenient 25/120. Weekly cohorts (11 weeks) are counts only: 21 (cohort × market) rows,
1–15 sign-ups per cell.

## 5. Value retention (VARIANT of `value_retention_v2.sql`)

| Metric | Members | Eligible | Immature | Achieved | Lenient |
|---|---|---|---|---|---|
| W4, closed cohorts Apr–Aug 2026 | 226 | 226 | 0 | 1 | 2 |
| W4, Sep 2026 cohort | 31 | 24 | 7 | 0 | 0 |
| W4, Oct 2026 cohort | 5 | 0 | 5 | 0 | 0 |
| L28 money-task users (14 Sep–11 Oct) | 268 | 268 | 0 | **15** | 24 |
| S5b cadence-adjusted (task 29–56 d ago → task in last 28 d) | 268 | 10 | 0 | 4 | n/a |

W4 for mature cohorts: 1/226 (0.4%, CI ≈ 0.1–2.5%). S5b: 4/10 (insufficient sample). L28 by market: ng 6/113,
other 7/53, uk 2/35, unknown 0/67.

## 6. Timing (VARIANT of `timing_v2.sql`), last 28 complete local days

| View | Accounts in window | Tasks | Cells returned |
|---|---|---|---|
| expense (expense + expense_import; check-ins excluded; R8 sweeps dropped) | 5 | 33 | 9 |
| all_tasks | 15 | 79 | 17 |

- Expense view, user-normalised share by cell (all reminder splits summed): weekend 18–23 **35.9%**, weekday 18–23
  28.6%, weekday 12–17 20.5%, weekday 00–05 7.3%, weekend 00–05 5.9%, weekend 12–17 1.8%. Five accounts in total,
  so `insufficient sample`.
- Reminder split, all_tasks: 34 tasks with no reminder time reported, 40 at other times, 5 within 60 min of the
  account's own reminder (at most 3 accounts; the cells may share one).

## 7. Not run

- `expense_journeys_v2.hogql`, `measurement_coverage_v2.hogql`: blocked by the PostHog 403 (section 1).
- `views-smoke.mjs`: not run (needs `@electric-sql/pglite`). It would not catch the timeouts anyway, because PGlite
  holds a handful of rows.

## 8. Follow-up after the fixes (2026-10-12, lead session)

All four `*_v2.sql` files were changed so `analytics.safe_tz()` runs once per account (named view columns plus
a materialised `analytics.real_accounts` CTE); see the comment at the top of each `cand` CTE. The fixer
re-ran `activation_v2.sql`, `value_retention_v2.sql` and `timing_v2.sql` read-only on the live DB: all three
completed with the numbers in sections 4–6.

`weekly_money_task_users_v2.sql` (the fixed file, summed across the four market rows in a wrapper SELECT, no
other change) also completed read-only through Supabase MCP `execute_sql`. Accounts, strict classification v2:

| Local week (Mon) | Complete | WMTU | New | Retained | Reactivated | Churned | Returning (ret + react) | Expense family | Typed expense | Typed on 2+ days | Statement import | Lenient WMTU |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 24 Aug | yes | 2 | 1 | 0 | 1 | 1 | 1 | 0 | 0 | 0 | 0 | 2 |
| 31 Aug | yes | 7 | 5 | 0 | 2 | 2 | 2 | 2 | 1 | 1 | 1 | 8 |
| 7 Sep | yes | 3 | 0 | 2 | 1 | 5 | 3 | 2 | 2 | 2 | 0 | 3 |
| 14 Sep | yes | 3 | 1 | 2 | 0 | 1 | 2 | 1 | 1 | 1 | 1 | 9 |
| 21 Sep | yes | 5 | 3 | 1 | 1 | 2 | 2 | 2 | 2 | 0 | 1 | 6 |
| 28 Sep | yes | 6 | 3 | 1 | 2 | 4 | 3 | 2 | 2 | 0 | 0 | 7 |
| 5 Oct | yes | 7 | 2 | 2 | 3 | 4 | 5 | 4 | 4 | 1 | 1 | 9 |
| 12 Oct | no (in progress) | 1 | 0 | 1 | 0 | — | 1 | 1 | 1 | 0 | 0 | 1 |

Every cell is under 20 accounts: read counts, not rates. The week of 5 Oct was still in progress in sections
4–6 above and is complete here.
