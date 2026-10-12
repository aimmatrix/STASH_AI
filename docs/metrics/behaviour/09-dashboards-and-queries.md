# 09 · Dashboards and queries

> **Status, 12 Oct 2026.** Implemented and tested locally only, on branch `feat/behaviour-intelligence-2026-10`
> (worktree `STASH_AI-behaviour-intel`, base f1dcad5b, uncommitted). `tsc` reports 0 errors and the full jest suite is
> green. Nothing has been committed, deployed, published, applied or sent. No PostHog dashboard, insight or project
> setting has been created or changed. The new events exist only after an OTA or build reaches users, so until then
> J1–J9 and H3 are empty by design. H1 and H2 still return rows (they also count people on old bundles), and the three
> v2 money tiles on "What sells" read events that already exist (section 5.2).
>
> The PostHog personal API key in the local `.env` was **rejected with 403 on 12 Oct**, so no HogQL ran live. The four
> scorecard SQL files did run, read-only, on the live Supabase DB
> (`evidence/2026-10-12-v2-query-validation.md`).
>
> This page follows the code. Where the design record (`design/final_design.md`, `design/metrics.md`) says something
> else, the code wins. Section 10 lists each of those places.

## In one minute

- **Two new dashboards are ready to create:** "Stash v2 · Expense journeys" (J1–J9) and "Stash v2 · Measurement health"
  (H1–H3). They appear in PostHog only after you run `setup.mjs --apply`.
- **Read H1 first every week.** The J tiles are not split by OS. Until H1 says `cutover-ready` for every OS, they see
  only part of the users, or none.
- **38 old tiles keep their names and queries.** Once `--apply` runs, their descriptions start with "LEGACY". The
  corrections with new logic: paid is now separate from trial (new v2 money tiles beside the old ones), the
  gate → paid funnel (a new person-joined v2 tile), the digest's "remove" rule, the unmapped-events tile (app events
  only) and the setup script's write safety. Exposure counted as use, immature cohorts and the unjoined onboarding %
  are **labelled, not fixed**.
- **The weekly founder page** is section 7 of `render.ts`. It reads four DB files and two HogQL slices. Before the
  `safe_tz` fix, three of the DB files hit the 2-minute timeout. After it, those three ran in about 15 s each in
  validation. The fixed WMTU file also completed, but its time was not recorded.
- **First job:** replace the PostHog API key. Nothing on the PostHog side can be checked until you do.

---

## 1. Running the PostHog setup safely

All commands run from the repo root of the worktree (`STASH_AI-behaviour-intel`).

### 1.1 The four modes

You must pass exactly one mode. With no flag, an unknown or misspelt flag, or two modes, the script prints the usage
and exits with code 2 before it reads the key or touches the network (`scripts/posthog/lib.cjs:529-546`,
`scripts/posthog/setup.mjs:65-70`). Before this branch, a typo fell through to a write (the audit's finding 10,
`evidence/2026-10-11/dashboards.md:62-64`).

| Mode | Needs a key | Network | Writes |
|---|---|---|---|
| `--dry-run` | No | None | Nothing |
| `--verify [--only=<name>]` | Yes | POSTs queries to `/api/projects/156279/query/` | Nothing |
| `--report` | Yes | Three queries | Nothing |
| `--apply [--project-filters]` | Yes | Reads, then writes | Dashboards and insights. Also the project's test-account filter, but only with `--project-filters` |

- `--dry-run` prints the plan: every dashboard and tile, tagged `[LEGACY]`, `[v2]` or `[changed]`, followed by the
  HogQL for three tiles (`setup.mjs:1035-1079`). It reads `lib/analyticsFeatures.json`, `lib/solonCharacter.ts` and
  `docs/analytics/catalogue.json` from disk. On 12 Oct it printed 7 dashboards: "12 v2 tiles on 2 v2 dashboards
  (12 built), 3 v2 tiles on legacy dashboards, 38 LEGACY-prefixed tiles, 2 changed tiles".
- `--verify` runs every HogQL tile once (41 of them) and prints row counts (`setup.mjs:1202-1237`). It cannot check the
  14 Trends, Funnel and Retention tiles, because they are not HogQL. That includes two of the three new v2 money
  tiles. `--only=<text>` runs only the tiles whose name contains that text, ignoring case (`lib.cjs:543`,
  `setup.mjs:1219-1221`).
- `--report` prints three "what should we cut" tables (`setup.mjs:1081-1098`). The first two (feature reach and low
  reach) use **legacy** reach semantics, so they count exposure as use. Do not cut a feature on them. The third is the
  unmapped-events list.

### 1.2 What `--apply` writes, and what it never does

It writes (`setup.mjs:1100-1200`):

1. **Dashboards.** It matches each dashboard by exact name. A dashboard that is missing is created with its
   description and pin.
2. **Insights.** It matches each insight by exact name. A **managed** insight is PATCHed (query, description,
   dashboards). If no managed insight exists, a new one is created.
3. **The launch dashboard's layout.** It creates or refreshes the text headings, lays the tiles out in reading order,
   and pins the dashboard (`setup.mjs:988-1022`).

It never deletes a dashboard, insight or tile. It never edits the description of a dashboard that already exists. It
refuses to start when any description would exceed PostHog's 400 characters (`setup.mjs:922-933`), or when the H3
query cannot be built because `docs/analytics/catalogue.json` is missing (`setup.mjs:936-943`).

There is no undo command. If you ever want the new dashboards gone, delete them by hand in PostHog. The legacy ones
keep working whatever you do.

### 1.3 `--project-filters`

The project's "filter out test accounts" setting applies to **every** insight in the project, including ones you build
by hand. Plain `--apply` only reads it and reports one of two things: `is_internal filter present (not touched)`, or
`MISSING (not touched: re-run with --apply --project-filters to merge it)` (`setup.mjs:1124-1133`).

With `--project-filters`, the script **merges** one person filter, `is_internal` is not `true`, onto whatever filters
are already there. It also sets "filter test accounts" to on by default. It never removes the old email filter or any
filter added in the UI, and a re-run changes nothing (`lib.cjs:192-197`, `setup.mjs:1112-1123`).

Every HogQL tile handles internal people itself: it filters them out (`lib.cjs:175-177`), or, in H2's population rows,
labels them. So the v2 HogQL tiles do not depend on this setting. The two non-HogQL v2 money tiles (one Trends, one
Funnel) do: they use PostHog's "filter test accounts", which is this setting (`setup.mjs:398-407`, `:714`).

The design also asks you to add `app_environment = production AND $is_emulator != true` to that project filter
(`final_design.md:625-627`). The script does **not** do that. It is a manual step for you to decide on.

### 1.4 The managed marker

Every description the script writes ends with ` [managed: scripts/posthog]` (`lib.cjs:551`, `:568-571`). An insight is
treated as "managed", and so can be overwritten, only if it sits on one of the plan's dashboards or its description
ends with that marker (`lib.cjs:558-565`). If someone made an insight with the same name elsewhere, the script leaves
it alone, prints a warning and creates a new insight beside it (`setup.mjs:1171-1176`).

One catch: an insight you add by hand **to one of the plan's dashboards** counts as managed. If it also has the same
name as a planned tile, `--apply` will overwrite it.

### 1.5 The API key must be replaced first

On 12 Oct, all 41 HogQL tiles failed with `403 authentication_failed`. A single-tile retry failed the same way
(`evidence/2026-10-12-v2-query-validation.md` §1). The same key worked for the 11 Oct evidence pull, so it has most
likely been revoked or rotated in PostHog. The run read it from `STASH_AI-main/.env`. The same key is also in the
`.env` files of `STASH_AI-latest` and `STASH_AI-233-store-names`.

What to do (owner):

1. In PostHog (EU, project 156279), create a new personal API key. `--verify` and `--report` only run queries.
   `--apply` also needs permission to write dashboards and insights. `--project-filters` also changes a project
   setting. For the first run, the least access that lets queries run is enough.
2. Put it in your shell as `POSTHOG_PERSONAL_API_KEY`, or in the git-ignored `.env` at the root of the checkout whose
   `setup.mjs` you run. The script checks the shell first, then that `.env` (`lib.cjs:680-688`, `setup.mjs:48`, `:80`).
   This worktree has no `.env`. Never paste the key into chat or a tracked file. The scripts never print it.
3. Replace or delete the dead key in the three `.env` files above, so nothing keeps using it.

### 1.6 Safe order

Step 1: the plan. This needs no key, makes no network call and writes nothing.

```bash
node scripts/posthog/setup.mjs --dry-run
```

Step 2: once the new key is in your shell, the read-only check. Before the OTA, expect 0 rows from J1–J9 and H3.
H1 returns rows with 0 v2 senders, H2 always returns rows, and the v2 gate funnel can return rows because it reads
events that already exist. An error is never expected.

```bash
node scripts/posthog/setup.mjs --verify
```

Step 3, when you decide to create the dashboards: run `node scripts/posthog/setup.mjs --apply`. It writes, and it
prints a summary with every URL. Only if that summary says the `is_internal` filter is MISSING, and you want every
insight in the project to exclude internal people by default, run `node scripts/posthog/setup.mjs --apply
--project-filters`.

---

## 2. How to read any v2 tile

### 2.1 The filters

The macros are built in one place (`lib.cjs:437-518`) and shared by the tiles, the scorecard slices and the tests.

| Macro | Meaning |
|---|---|
| APP | Sent by the app SDK (`$lib = posthog-react-native`). No server or web Lab events |
| REAL | The person is not currently flagged `is_internal` |
| V2 | The event came from a bundle that sends `analytics_schema >= 2` |
| PROD_V2 | `app_environment = production` and not an emulator |
| SIGNED_IN | The person has `first_seen_at`, which is set once when the app identifies them at sign-in (`lib.cjs:447-450`). A filter only in H1; H2 uses the same test as a label |
| PROD_ANY | Production, or a pre-v2 bundle that cannot say. Used only in H1's denominator |

The J tiles and H3 read **canonical events only**: APP and REAL and V2 and PROD_V2 (`lib.cjs:501-503`). Two
consequences:

- They are **not** limited to signed-in people. A person with schema-2 events who has not signed in counts.
- REAL relies on the `is_internal` person flag. An internal phone that has not signed in is unlabelled, so it counts
  as real (audit finding 8, `evidence/2026-10-11/dashboards.md:53-57`). Sign in to an internal account before you QA a
  release build.

`app_environment` is `development` for dev bundles. Otherwise it is the OTA channel (`production`, `preview` or
`development`), or `unknown` when the channel is missing or is none of those (`lib/analyticsContext.ts:47`,
`:138-142`). A production build that reports `unknown` drops out of every canonical chart. H2 shows whether that is
happening.

### 2.2 Windows and maturity

- **Dashboard window:** journeys that started 1–29 days ago, which is 28 matured days (`expenseJourneyQueries.cjs:33`,
  `:61-63`). The last 24 hours are never counted, because those journeys may still end.
- **Lookups:** once a journey is in the window, its end, sync and failure events are read up to now
  (`expenseJourneyQueries.cjs:69-71`, `:77-91`).
- **Tests:** a test fails if any tile ever counts an open window (`__tests__/expenseJourneyQueries.test.ts:77-92`).
- **The PostHog date picker does nothing on HogQL tiles.** Every window is fixed in the SQL (`setup.mjs:384-389`).

### 2.3 Weighting

The headline rates are **user-weighted**: people, not journeys. Where it helps, the flow-weighted figure
(journeys) and the heaviest person's share sit beside the headline. A tile labelled "user-normalised" gives each person
a total weight of 1, spread across their rows.

### 2.4 What zero, unavailable, small and not-applicable look like

| You see | It means |
|---|---|
| **No rows at all** | Nothing matured and canonical was collected (J1–J9, H3). Before the OTA this is the expected state. It is **not** a measured zero. Check H1: if v2 senders are 0, the data is unavailable, not absent. |
| `ok` | Big enough to read. Rate tiles (J1, J4, J6, H1 and the v2 gate funnel): at least 20 in the denominator (`lib.cjs:496-498`). Count tiles (J3, J7, J8, J9): at least 5 people in the row |
| `zero (measured)` | At least 20 in the denominator and the numerator is 0 (J1, J4 and the v2 gate funnel only) |
| `insufficient sample` | Under 20 in the denominator (J1, J4, J6, H1 and the v2 gate funnel). **J1, J4 and H1 still fill in the rate column, and J6 its medians. Do not read them.** The gate funnel leaves `paid_rate` empty (`lib.cjs:638`) |
| `<5 people` | Fewer than 5 people in the row (J3, J7, J8, J9). This is a label only: the real count is still shown |
| `partial coverage` / `cutover-ready` | H1 only: under 80% / at least 80% of that OS's active people send schema 2. `cutover-ready` also needs at least 20 people |
| `provisional` | H1 only: the latest complete week. Re-read it a week later as `final` |
| `unavailable` | No v2 tile prints this word. The status builder supports it, but no tile passes an availability input (`lib.cjs:496-498`). Unavailability shows as empty tiles plus H1 coverage below 80% |
| Not applicable | A column that has no meaning on that row: J6 `median_form_ms_typed` on non-typed rows. Ignore whatever it shows there |

The minimum sizes come from `design/metrics.md:64-80`: a cell needs at least 5 people, a rate at least 20 in its
denominator, a cohort threshold at least 50 fully observed accounts, and a before/after verdict at least 30 accounts
per arm.

---

## 3. Dashboard "Stash v2 · Expense journeys" (J1–J9)

Pinned. The dashboard description says to read it only after "Measurement health" says coverage is trustworthy
(`setup.mjs:837-864`). Every J description ends with "Canonical events only (app, real person, analytics_schema 2,
production device)" (`setup.mjs:832`, `:885`).

**The fold, shared by J1, J2, J5 and H2** (`expenseJourneyQueries.cjs:96-250`):

- A journey's **terminal** is its first `expense_journey_ended`. A real end beats a reconstructed one; after that, the
  earliest wins (`:44`).
- A journey with no end becomes `abandoned_unreported`. It also gets the furthest stage it reached: `saving`, `capture`
  or `entry`.
- **Durability:**
  - `durable` = saved or partially saved, and either server confirmed, or queued with no row lost and at least
    max(`items_queued`, 1) queued rows synced within 7 days of the start.
  - `pending` = queued, nothing lost, started less than 7 days ago.
  - `lost` = a row was parked or removed, or the journey is still unresolved at 7 days.
  - `unknown` = saved, but persistence is neither server confirmed nor queued (`none`, `unknown` or not sent).
  - `not_saved` = everything else.
- A queued row's final state is the one with the highest `res_n` (the device's own order), then the latest
  (`:47`, `:184-211`).

### J1 · Completion by entry point (user-weighted, 28d)

`expenseJourneyQueries.cjs:282-305`. Reference reducer: `expenseMetrics.cjs:210-248`.

- **Question:** of the people who opened an expense flow, how many ended up with an expense that is safely stored?
  Which entry points work?
- **Definition:** people with at least one durable journey ÷ people who started at least one. There is one row per
  first `entry_point`, plus an `(all)` row. Columns: `people`, `people_durable`, `people_pending`,
  `completion_user_weighted`, `journeys`, `journeys_durable`, `completion_flow_weighted`, `top_person_share`, `status`.
- **Filters:** canonical, and `start_kind = user_open` only. That covers Quick Expense (except check-in redirects),
  the scanner and voice. It excludes Siri text and Atlas (`commit_tap`) and statement backfill (`system_offer`)
  (`final_design.md:133-135`).
- **Window:** journeys started 1–29 days ago.
- **Weighting:** user-weighted headline, with the flow-weighted rate and the heaviest person's share beside it.
- **Read it as:** the share of people who got an expense stored. `people_pending` are still syncing (under 7 days);
  they are not failures. When the flow rate differs a lot from the user rate, `top_person_share` usually explains why:
  one heavy logger is moving the flow figure.
- **Caveats:**
  - A person counts under every entry point they used, so the entry rows do not add up to `(all)`.
  - `lost` at 7 days also catches a phone that stayed offline. It does not prove the row was deleted.
- **Decision:** which entry points to promote on Home, and which to fix (`design/metrics.md:855`).
- **Empty / zero / small:** no rows means nothing collected yet (check H1). Under 20 people in a row it shows
  `insufficient sample`. At least 20 people with none durable shows `zero (measured)`.

### J2 · Journey outcomes by surface × input method (28d)

`:308-322`. Reducer: `foldJourneys`, `expenseMetrics.cjs:124-164`.

- **Question:** how does each journey end, on which screen and with which input method? How far did the unreported
  ones get?
- **Definition:** every matured journey, folded to one outcome. Columns: `start_kind`, `surface` (the end's surface,
  or the start's for an unreported journey), `final_input_method` (`(none)` when not reported), `outcome` (including
  `abandoned_unreported`), `furthest_stage`, `journeys`, `people`.
- **Filters:** canonical, all start kinds (`start_kind` is a column).
- **Window:** journeys started 1–29 days ago.
- **Weighting:** rows count journeys (flow), with people beside them.
- **Read it as:** where things go wrong. Many `abandoned_unreported` at `entry` means people open the flow and leave.
  At `saving`, something broke during the save.
- **Caveats:**
  - Compare completion or abandonment on `user_open` rows only (the tile description says so).
  - An unreported end can also be a phone that never relaunched. At the next launch the app reconstructs the end
    (`reconstructed:true`) for the same signed-in person, unless the journey was idle for over 7 days
    (`lib/expenseJourney.ts:1172-1178`).
  - The table is capped at 500 rows.
- **Decision:** which capture method should be the default path (`design/metrics.md:876`), and where the fix list
  starts.
- **Empty / zero / small:** there is no status column. A combination with no journeys has no row.

### J3 · Capture and save failures by error code (closed 28d)

`:325-360`. There is no reducer; the SQL text is tested (`__tests__/expenseJourneyQueries.test.ts:132`).

- **Question:** what fails, how often, for how many people, and did they still save?
- **Definition:** failed captures (`error`, `blocked`, `empty`, `unparseable`) and non-durable save results (`failed`,
  `partial`, `unconfirmed`, `blocked`). They are grouped by step × input method × outcome × code. The code is the
  `error_code`, else `blocked:<block_reason>`, else `(none)`. `journeys_saved_after` counts those journeys whose
  terminal is saved or partially saved.
- **Filters:** canonical, all start kinds.
- **Window:** failure events from 1–29 days ago, never the last 24 h. The journey's end is looked up to now.
- **Weighting:** rows are sorted by people, with events and journeys beside them.
- **Read it as:** `people` is how many were hit. `journeys_saved_after ÷ journeys` splits annoyances (recovered in the
  same journey) from losses.
- **Caveats:**
  - Cancelled captures are not counted here. J4 covers cancelled screenshot, receipt and voice captures; a cancelled
    Siri capture is in neither.
  - `unconfirmed` means the app could not tell whether the save landed, not that it failed.
  - One journey can produce several failure events.
- **Decision:** the order of the reliability backlog, and whether a failure is an annoyance or a loss
  (`design/metrics.md:1150`, `:1157`).
- **Empty / zero / small:** rows under 5 people are labelled `<5 people`. No rows means "no failures" only once H1
  shows coverage and J2 shows journeys.

### J4 · Assisted → typed fallback (people, 28d)

`:369-454`. Reducer: `fallbackPeople`, `expenseMetrics.cjs:282-338`.

- **Question:** when a screenshot, receipt or voice attempt fails, do people rescue it by typing, or give up?
- **Definition:** two kinds of row.
  - `in_journey` rows: the journey's first screenshot, receipt or voice capture that ended `error`, `empty`,
    `unparseable` or `cancelled`, plus journeys that excluded scanned rows. "Typed after" means the journey saved and
    `methods_path` shows `typed` somewhere after the assisted method.
  - `next_journey` rows: journeys whose final method was assisted and that did not save, or that reported an error
    (`expenseJourneyQueries.cjs:404-409`). "Typed after" means a later journey whose `prev_*` fields name that failure
    saved by typing. Those fields are set only when the earlier journey ended 30 minutes or less before
    (`final_design.md:137-139`).
- **Filters:** canonical, journeys started 1–29 days ago, all start kinds.
- **Weighting:** people, split by method, failure and (for in-journey rows) error code.
- **Read it as:** a high `typed_after_rate` means scan or voice fails but people persist: it costs them time, not the
  expense. A low rate means the failure loses the expense.
- **Caveats:**
  - `next_journey` matches on person, method and outcome, not the exact journey.
  - `blocked` captures (for example the Pro gate) are not in J4.
- **Decision:** which capture method should be the default path, and scan extraction quality
  (`design/metrics.md:876`, `:884`).
- **Empty / zero / small:** `insufficient sample` under 20 failed people, `zero (measured)` when at least 20 failed
  and none typed after.

### J5 · Offline durability and queue discards (28d)

`:460-511`. Reducer: `journeyDurability`, `expenseMetrics.cjs:175-200`.

- **Question:** do expenses saved offline reach the server, and how many are thrown away at sign-out?
- **Definition:**
  - **Saved journeys:** by kind (`server_confirmed`, `queued` = `local_queued` or `mixed`, or other) × state
    (`durable`, `pending`, `lost`, `unknown`), with people and journeys. Rows the server refused at save time (origin
    `scanner_rejected`) are not counted as lost; the journey already reported them as not saved (`:205`).
  - **Queue discards:** `offline_queue_discarded` by reason (`sign_out`, `account_delete`,
    `user_cleared_dead_letter`). Columns: events, people, discards that held rows, and the number of `sign_out`
    events.
- **Filters:** canonical.
- **Window:** journeys started 1–29 days ago. Discards and sign-outs from 1–29 days ago.
- **Weighting:** people and journeys side by side.
- **Read it as:** any `lost` people, or any `sign_out` or `account_delete` discard with rows, are expenses people
  believe they logged that we do not have. A `user_cleared_dead_letter` discard is the person's own choice.
- **Caveats:**
  - Discards are not joined to journeys (`final_design.md:554-555`).
  - `sign_outs` counts events, not people, and it is shown only when at least one discard row exists.
  - A sync more than 7 days after the start does not make a journey durable.
- **Decision:** whether to prioritise the sign-out queue fix and the foreground flush (`design/metrics.md:899`;
  backlog B1).
- **Empty / zero / small:** there is no status column. With nothing queued you see only `server_confirmed` rows. With
  no discards there are no discard rows.

### J6 · Time to log (median of per-person medians, 28d)

`:514-546`. Reducer: `timeToLog`, `expenseMetrics.cjs:348-373`.

- **Question:** how long does logging take with each method?
- **Definition:** saved journeys with a reported `active_ms`, grouped by final input method. For each person the tile
  takes the median `active_ms`, and the median `form_ms` (typed journeys only), then the median across people.
  - `active_ms` is foreground time in the journey (`lib/expenseJourney.ts:406`, `:494`; `design/expense_contract.md:301`).
  - `form_ms` runs from the journey start to Save (`final_design.md:160`).
- **Filters:** canonical, journeys started 1–29 days ago.
- **Weighting:** user-weighted (median of per-person medians), so one heavy user cannot set the figure.
- **Read it as:** how long the typical person takes to log, per method.
- **Caveats:**
  - Durations are capped at 30 minutes (`final_design.md:98`; `lib/expenseJourney.ts:158`).
  - Without AppState, `active_ms` falls back to wall time since the start (`lib/expenseJourney.ts:433`).
- **Decision:** speed targets for the fast path, and whether prefill or recent chips save time
  (`design/metrics.md:921`).
- **Empty / zero / small:** `insufficient sample` under 20 people per method. `median_form_ms_typed` has no meaning on
  non-typed rows (not applicable).

### J7 · When journeys start: local time, self vs reminder (28d)

`:554-601`. Reducer: `timingSplit`, `expenseMetrics.cjs:392-441`.

- **Question:** at what local time do people start logging, and was it prompted?
- **Definition:** `user_open` journey starts by local day-part (00-05, 06-11, 12-17, 18-23) × weekday/weekend.
  - Local time is the event's UTC time plus the device's offset at that moment.
  - If that hour does not match the device's wall clock (±1 h), the start goes into `(time unknown)`
    (`lib.cjs:478-485`).
  - A start is "reminder" when the entry point is `push_quick_add`, or when the same person opened a notification 60
    minutes or less before. Every other start is "self".
- **Filters:** canonical, journeys started 1–29 days ago.
- **Weighting:** user-normalised. Each person's starts weigh 1 in total.
- **Read it as:** when the typical person logs.
- **Caveats:**
  - Any notification counts, not only logging reminders.
  - Both reminders default to 20:30, so a peak at 18-23 can simply be the reminder (`timing_v2.sql:13`,
    `lib/loggingReminder.ts:52`).
  - Reminder-timing decisions read the **self** rows only (`final_design.md:562-566`).
- **Decision:** the default reminder hour, and when to schedule the weekly plan prompt (`design/metrics.md:988`).
- **Empty / zero / small:** rows under 5 people are labelled `<5 people`.

### J8 · Logging delay of saved journeys (28d)

`:604-630`. There is no reducer.

- **Question:** do people log on the day they spend, or catch up later?
- **Definition:** for saved journeys, `log_delay` of the **newest** saved item (`same_day`, `1d`, `2_7d`, `8_30d`,
  `31d_plus`, `future`, `unknown`), by final input method.
- **Filters:** canonical, journeys started 1–29 days ago.
- **Weighting:** user-normalised within each method. Each person weighs 1 per method, so shares add up to 1 within a
  method. The unit is the saved journey; rows are never summed into item counts.
- **Read it as:** a large `same_day` share means logging happens in the moment. Large `2_7d` and above means weekly
  catch-up.
- **Caveats:** a scan of old receipts that includes one recent item reads `same_day`, because the oldest item is not
  used. `design/metrics.md` counted expense rows; the final design and the code count journeys
  (`final_design.md:567`).
- **Decision:** whether to push "log now" reminders, or embrace weekly catch-up via scans (`design/metrics.md:1015`).
- **Empty / zero / small:** rows under 5 people are labelled `<5 people`. A missing delay shows as `unknown`.

### J9 · Reactivation trigger (first journey after ≥7 local days, 28d)

`:638-677`. Reducer: `reactivationTriggers`, `expenseMetrics.cjs:450-472`.

- **Question:** what brought lapsed people back to logging?
- **Definition:** for each person, the entry point of their first journey in the window whose previous journey start
  was 7 or more local days earlier. There is one row per entry point, with `people` and `share_of_reactivated`.
- **Filters:** canonical. The history is schema-2 journey starts from the last 120 days.
- **Window:** journeys started 1–29 days ago.
- **Weighting:** user-weighted (one entry point per person).
- **Read it as:** which route (push, Home button, Siri and so on) brings people back.
- **Caveats:** history counts only schema-2 bundles, so a person whose earlier logging was on an old bundle looks
  "first ever" and is **not** counted. J9 is therefore empty until the OTA has been out for more than 8 days, and
  thin for weeks after that.
- **Decision:** which reminders to keep, re-time or route to the right screen (`design/metrics.md:1124`).
- **Empty / zero / small:** rows under 5 people are labelled `<5 people`. Empty early on is by construction.

---

## 4. Dashboard "Stash v2 · Measurement health" (H1–H3)

Pinned. Read it first every week (`setup.mjs:865-879`).

### H1 · Schema-2 coverage per OS and OTA update (8 weeks)

`expenseJourneyQueries.cjs:686-748`. Reducer: `coverage`, `expenseMetrics.cjs:497-535`.

- **Question:** can the v2 charts be trusted this week, per platform?
- **Definition:**
  - **Denominator:** signed-in, non-internal app persons who did something real that week. That means a `$screen`
    that is not a foreground resume, or a custom event that is not SDK lifecycle (`:53-54`). Production or pre-v2
    bundles, no emulators.
  - **Numerator:** those of them who sent canonical schema-2 events.
  - **OS:** `$os_name`, else the native build number (100 and above is iOS), else `unknown`. It is never guessed
    (`lib.cjs:510-518`).
  - **Rows:** per OS and `all`, with a coverage rate. Then a `bundle split` row per `ota_update_id`, which shows
    counts only. Persons who did not send schema 2 show as `(pre-v2 bundle)`.
- **Window:** the last 8 complete UTC weeks (Monday start). The latest of them is `provisional`.
- **Weighting:** persons.
- **Read it as:** `cutover-ready` (80% or more, with at least 20 persons) means the v2 headline can switch for that OS.
  `render.ts` uses the first **final** week that passes (`render.ts:659-675`).
- **Caveats:**
  - A new OTA bundle runs only from the second cold start (`fallbackToCacheTimeout: 0`, `app.json:11`), so new-bundle
    users are selected for opening the app.
  - Use the per-OTA rows only for journey metrics: completion, `form_ms`, error and fallback rates. Never use them for
    retention (`final_design.md:587-591`).
  - The `all` row includes `unknown`.
- **Decision:** the cutover date, and whether an OTA has to be published per runtime to lift coverage
  (`design/metrics.md:1289`).
- **Empty / zero / small:**
  - Before the OTA: `partial coverage` at 0 v2 senders (`insufficient sample` under 20 persons).
  - No rows means no signed-in activity at all.

### H2 · Population, environment and delivery health (7 closed days)

`:756-796`.

- **Question:** who and what is in the data: internal, signed-in or anonymous; production, preview or dev; real phone
  or emulator? Are events being lost?
- **Definition:** three sections.
  1. App persons and events that did something real, by population label (`internal`, `signed_in`,
     `anonymous_unlabelled`) × `app_environment` (`pre_v2` for old bundles) × `$is_emulator`. These rows include
     **all** bundles and populations: labels, not filters (`lib.cjs:453-460`).
  2. Persons and events with `analytics_delivery_issue` (canonical).
  3. People with a durable `server_confirmed` journey (canonical). This is the PostHog side of the PostHog-vs-DB
     check (S8b).
- **Window:** 7 closed days (8 days ago up to 24 h ago).
- **Read it as:**
  - Large `anonymous_unlabelled` or `internal` rows tell you how much the legacy tiles are polluted.
  - Production traffic under `unknown` environment means the channel is missing, so those people are absent from
    every J tile.
  - Any delivery issue is worth a look.
- **Caveats:** the S8b row means something only after cutover on every platform (`render.ts:935-950`).
- **Decision:** whether the journey charts are trustworthy this week, and the mark-internal backfill
  (`design/metrics.md:1295`, `:1302`).
- **Empty / zero / small:** there is no status column. The delivery-issue and S8b rows always print, at 0 when nothing
  happened, so H2 is never empty.

### H3 · Privacy guard (7 closed days)

`:827-946`, generated from `docs/analytics/catalogue.json`. The JS mirror is `privacyGuardIssues` (`:873-893`).

- **Question:** is any schema-2 production event sending something the catalogue does not allow?
- **Definition:** one row per (event, property, issue), with event and person **counts only**. A value is never
  selected. The issues are:
  - `removed_key`: a key the catalogue changelog removed from a legacy event has come back.
  - `unlisted_key`: a key that a **canonical** event does not list.
  - `number_on_untyped_key`: a number on a key not typed as an integer. For legacy events, this means a money-word key
    without a `_band`, `_bucket`, `_pct` or `_count` suffix.
  - `long_string_on_non_id_key`: a non-UUID string over 40 characters on a key that is neither a local id nor
    documented as longer.
- **Filters:** the canonical filter, so legacy events sent by schema-2 production bundles are checked too. `$` events
  and `$` keys are excluded.
- **Window:** 7 closed days.
- **Read it as:** **any row is a bug.** Fix the code that sends it before reading anything else.
- **Caveats:**
  - Legacy events get no unlisted-key check, because the catalogue does not list every key they send
    (`:819-826`).
  - Historic sensitive values sent before schema 2 are not in scope. They are a separate owner decision
    (`final_design.md:630-631`).
- **Decision:** a privacy fix, in the next OTA.
- **Empty / zero / small:** no rows is the good state, but only once H1 shows schema-2 traffic. Before the OTA, empty
  proves nothing.

---

## 5. Old dashboards: LEGACY, changed and corrected tiles

### 5.1 What the LEGACY prefix means

Each of the 38 tiles that predate schema 2 (24 on the four feature dashboards, 14 on the launch dashboard) keeps its
name and query. In the plan, its description starts with the text below. PostHog shows it only after `--apply`; until
then the old descriptions are unchanged.

`LEGACY (pre analytics_schema 2 semantics): <reason>. See "<the v2 view to read instead>".`

The old text follows, shortened if needed to fit 400 characters (`lib.cjs:578-588`, `setup.mjs:756-804`). If a tile is
neither LEGACY, changed nor v2, the script refuses to run (`setup.mjs:811-828`), so a renamed tile cannot lose its
warning.

### 5.2 Corrected in code

The new v2 tiles sit beside the old ones. The old tiles stay, with the LEGACY prefix.

| Problem | Before | Now | Why |
|---|---|---|---|
| Paid vs trial (C7) | "Paid conversions" and both monetisation funnels counted every `subscription_started`, trials included, from client and server together | New `v2 · Paid and trial starts by product (RevenueCat, production)`: people per week with a server start (`revenuecat_webhook`, production, NORMAL or INTRO), with production `trial_started` as a separate series, from 10 Oct (`setup.mjs:686-718`) | Trials are not revenue, and one purchase could count twice (`evidence/2026-10-11/dashboards.md:19-25`). Webhook v60, which sends `source` and `environment`, was deployed on 10 Oct at 16:30 UTC, before this branch (`evidence/2026-10-11/live.md:226-238`) |
| Client purchase funnel (C7) | `paywall_viewed → free_trial_started → subscription_started`. The middle step fires after the last, so the last step was near zero by construction | New `v2 · Paywall → store purchase or trial (client-reported), by trigger`: two steps, the second limited to app-SDK events that are not from the webhook (`setup.mjs:719-742`) | Step order was broken. The description says the last step includes trials and is never a payer count |
| Unjoined gate → paid ratio (C6) | Gates, paywalls and purchases matched only by the `trigger` text, then divided, with trials counted as paid (`lib.cjs:249-305`) | New `v2 · Feature → gate → paywall → paid (person-joined, 30d)`: gate 7–37 days ago, that feature's paywall within 1 day, a RevenueCat production trial or paid start within 7 days, joined by person. Trials and paid are separate columns. `paid_rate` is NULL under 20 gate people (`lib.cjs:601-646`) | A ratio of two unjoined populations is not a conversion rate, and a missed join could invent counts |
| Server and web events read as registry gaps (C11) | "Unmapped events" included webhook and web Lab events | That tile now reads app events only. A new tile, "Server and web events (not app; not a registry gap)", shows the rest (`setup.mjs:591-606`) | A row in "Unmapped" should mean the registry is stale, nothing else |
| Digest "remove" rule (C17) | Under 5% reach and not new meant "Remove", whether or not the feature was even live. The small-sample tag used all active users as n | `low_reach`, labelled "not a removal signal". Features that are not live (`giveaway`, `summer_challenge`, `debt_help`, `credit_health`, `complaints`, `tax`, `bank_linking`) get "Not live" and are never judged. n is now the feature's own people (`digestRules.cjs:99-105`, `:182-213`, `:283-305`; `scripts/posthog/featureAvailability.json`) | The digest told you to remove pots, tax, debt help and complaints (`evidence/2026-10-11/dashboards.md:33-37`). Retiring a feature is a decision, not a threshold |
| Write safety (C1–C3) | Any typo wrote. Every apply changed the project-wide filter. A same-named insight anywhere was overwritten | Section 1 | — |

### 5.3 Labelled only, not fixed

These tiles still compute what they always did. Once `--apply` runs, their LEGACY descriptions tell you why not to
trust them. The final design
deferred their v2 replacements (`final_design.md:530`). The corrected tiles that `design/metrics.md:1397-1465` proposed
(for example "v2 · Feature reach: exposed, opened, used" and "v2 · Value retention (money tasks)") **were not built**.

| Problem | Affected tiles | Where the trustworthy view is now |
|---|---|---|
| Exposure counted as use (C4): screen views, foreground resumes and `_shown`/`_viewed` events count as "use" | Feature reach, low reach, area reach, stickiness, events per user, launch top events, under 5%, one-and-done | No PostHog view of feature use exists in v1. Expense logging is measured by the J tiles. Other money tasks are measured in the DB scorecard (WMTU, section 6) |
| Unlabelled persons counted as real (C5) | Solon tiles, screen reach, most launch tiles | H2 shows the population mix |
| Immature cohorts (C8, C21) | "Retention by first-week feature", "Launch · Week-1 feature use vs coming back" | The scorecard SQL counts an account only once its own window has closed (section 6) |
| Unjoined onboarding % (C16) | "Launch · Onboarding step drop-off" can pass 100% | None in PostHog yet |
| Presence as activity (C10, C20) | DAU/WAU/MAU, launch sessions | H1 uses the activity filter. WMTU is the value headline |

The digest (`digest.mjs`) still runs the launch queries, so its "most used features" and week-1 lift lines still count
exposure. Only its low-reach wording, its availability check and the sample size behind a low-reach finding changed.

---

## 6. The weekly founder page and its queries

### 6.1 What feeds it

`render.ts` section 7 reads these files from one folder (`render.ts:120-144`):

| File | Source | Save as |
|---|---|---|
| `weekly_money_task_users_v2.sql` | Supabase | `weekly_money_task_users_v2.json` |
| `activation_v2.sql` | Supabase | `activation_v2.json` |
| `value_retention_v2.sql` | Supabase | `value_retention_v2.json` |
| `timing_v2.sql` | Supabase | `timing_v2.json` |
| `expense_journeys_v2.hogql` | PostHog, one UTC week per run | `expense_journeys_v2.<Monday>.json` |
| `measurement_coverage_v2.hogql` | PostHog, one UTC week per run | `measurement_coverage_v2.<Monday>.json` |
| `revenue.json` | You, from RevenueCat | `revenue.json` |

Weekly slices are joined together automatically (`render.ts:147-161`). A file can be a plain array of row objects or
PostHog's `{columns, results}` (`render.ts:74-95`). A missing file prints `pending`, never 0.

`scripts/ops/scorecard/README.md` still lists only the v1 files. The v2 list lives in `render.ts` and on this page.

### 6.2 The four DB files

All four start with the same `V2_TASKS` block, byte for byte. It reclassifies
`analytics.money_action_candidates` with rules R1–R7, and a test pins the match (`scorecardQueries.test.ts:132-140`).
Each file is a single `WITH … SELECT`. They need migration `20261010152821` (the `analytics` views); `timing_v2.sql`
also needs `20260923100100` (`timing_v2.sql:1-2`). Both are in the base commit, not this branch, and the views already
exist on the live DB: the 12 Oct run read `analytics.real_accounts` (268 rows).

- **`weekly_money_task_users_v2.sql`** (WMTU, the headline). One row per local ISO week × market (uk, ng, other,
  unknown). The calendar starts at the later of 24 Aug 2026 and the current week minus 11 weeks.
  - **Core columns:** `wmtu` (= new + retained + reactivated), `returning_wmtu` (= retained + reactivated) and
    `churned_users`. Churned stays NULL until `week_complete`, which is Monday 12:00 UTC after the week.
  - **Also:** the lenient count, uncertain accounts, the expense family, typed loggers, typed on 2+ days, and statement
    imports (`weekly_money_task_users_v2.sql:1-18`, `:139-157`).
- **`activation_v2.sql`** (A2.v2). The share of accounts with a first strict money task on local days 0–6 after
  sign-up.
  - Monthly cohorts are the read. Weekly cohorts (11 weeks) are counts only.
  - An account enters `eligible_7d` only once its own 7 days are over. The rest are `immature_7d`
    (`activation_v2.sql:1-12`, `:80-110`).
- **`value_retention_v2.sql`**. Three metrics:
  - `w4`: a task on local days 22–28 after sign-up, by sign-up month, for accounts whose own day 28 is over.
  - `l28`: accounts with a task in the last 28 complete local days.
  - `s5b`: of the accounts active 29–56 days ago, those also active in the last 28 (`value_retention_v2.sql:1-12`).
- **`timing_v2.sql`**. Strict tasks in each account's local time over the last 28 complete local days, by day-part ×
  weekday/weekend, user-normalised.
  - The `expense` view is expenses and imports only, without balance check-ins. The `all_tasks` view has every strict
    task. Scan batches count as one task, and round-up sweeps are dropped (R8).
  - It is split into tasks within 60 minutes (either side) of the account's **own** reminder time, other times, and
    accounts with no reminder time. From `profiles` it reads only the id and that one column (`timing_v2.sql:1-16`,
    `:69-72`, `:110-113`).

None of the four selects a merchant, amount, email or name. A test enforces it (`scorecardQueries.test.ts:158-175`).

### 6.3 The two HogQL slices

Both are generated by the same builders as the tiles, and a test keeps the file text identical to the builder
(`scorecardQueries.test.ts:197-202`). `{{FROM}}` is a Monday (inclusive) and `{{TO}}` the next Monday (exclusive), in
UTC.

- **`expense_journeys_v2.hogql`:** user-weighted completion and durability per OS plus `all`, the heaviest person's
  journeys, the PostHog side of S8b, and the journeys started in the last 24 h that are not folded yet. A week that
  ended less than 7 days before the read is `provisional` (`expenseJourneyQueries.cjs:956-1001`).
- **`measurement_coverage_v2.hogql`:** H1's coverage for one week, per OS plus `all` and per `ota_update_id`
  (`:1004-1028`).

Neither has been run live. Both are blocked by the 403.

### 6.4 Running them read-only

**SQL:** paste each file into the Supabase SQL editor, or run it through Supabase MCP `execute_sql`. The 12 Oct run
used MCP `execute_sql`, as `postgres`, with the default 2-minute statement timeout. Save the rows as a JSON array under
the names above. Never use `supabase db push`; none of this needs a migration.

**HogQL**, once a valid key is in your shell: one week per call. Make the output folder first. This example is the week
of 5 Oct, saved into `2026-10-12/`:

```bash
sed -e '/^--/d' -e 's/{{FROM}}/2026-10-05/g' -e 's/{{TO}}/2026-10-12/g' scripts/ops/scorecard/expense_journeys_v2.hogql | jq -Rs '{query: {kind: "HogQLQuery", query: .}}' | curl -sf -X POST "https://eu.posthog.com/api/projects/156279/query/" -H "Authorization: Bearer $POSTHOG_PERSONAL_API_KEY" -H "Content-Type: application/json" --data @- -o 2026-10-12/expense_journeys_v2.2026-10-05.json
```

It only calls the query endpoint, which is the same call `--verify` makes (`scripts/posthog/client.mjs:49-54`). Repeat
it for `measurement_coverage_v2.hogql` with the output name changed. Then render (it needs Node 22.18 or later, which
runs `.ts` directly; `render.ts:4-8`):

```bash
node scripts/ops/scorecard/render.ts 2026-10-12 --as-of 2026-10-12 > scorecard-2026-10-12.md
```

Put the folder **first**. The script takes the first argument that does not start with `--` as the folder
(`render.ts:972`). With `--as-of` first, the date would be read as the folder.

### 6.5 Run time after the `safe_tz` fix

`analytics.safe_tz()` costs about 54 ms a call and is never inlined. The files used to select `m.*` from the
candidates view, which called it twice for each of 1,050 rows (`evidence/2026-10-12-v2-query-validation.md` §2).

| File | As first written | After the fix |
|---|---|---|
| `weekly_money_task_users_v2.sql` | ≈112 s, 93% of the 120 s limit | Completed. The time was not recorded |
| `activation_v2.sql` | Timeout (>120 s) | ≈14.5 s in validation |
| `value_retention_v2.sql` | Timeout | ≈15.1 s |
| `timing_v2.sql` | Timeout | ≈14.3 s |

The fix lists the view columns by name and reads `analytics.real_accounts` once, through a materialised CTE. That
means `safe_tz` runs once per account, not once per row. The ≈15 s times were measured on validation copies with
those two changes and the logic otherwise unchanged. The fixed files then completed with the same numbers, but their
own run times were not recorded (§2 and §8 of the evidence). A test now fails if
a file calls the view with `m.*` or reads `real_accounts` twice (`scorecardQueries.test.ts:142-156`).

### 6.6 What the page prints (7a–7g)

**Rules** (`render.ts:604-651`):

- A rate under 20 in its denominator prints `n/d` only, as `insufficient sample`.
- From 20 it prints `n/d (x%, 95% CI a–b%)`. A zero numerator is `zero (measured)`. A zero denominator is `n/a`.
- Week-over-week changes are `noise` unless |a − b| > 2·√(a + b).
- Timing cells under 5 accounts print `<5`.
- A PostHog week stays `provisional` until 14 days after its Monday.

**The sections** (`render.ts:694-952`):

- **7a The page:**
  - Health is green only when the coverage slices are present and every OS has cut over (`render.ts:715-718`).
  - It then prints the WMTU headline with new, retained, back and stopped; returning WMTU with noise or signal; and
    L28.
  - A2.v2 is pooled over the last 4 closed sign-up months. A month is closed when no member is inside the window and
    the month's last day plus 7 has passed.
  - Then W4 for mature cohorts, S5b, RevenueCat money, expense logging depth and journey completion, and the top
    expense time cell.
  - Five lines are left for you to fill in at the review: top friction, feature verdicts, what people told us,
    readouts, and decisions.
- **7b WMTU table:** the `all` row always prints (0 is a measured zero). Market rows with no tasks and no churn are
  hidden.
- **7c A2.v2 monthly rows:** a month that is still open prints "so far" and `immature`. Weekly rows are counts only.
- **7d W4 by sign-up month, L28 and S5b.**
- **7e Expense journeys** per week × OS, marked `partial coverage` where that week's coverage slice
  (`measurement_coverage_v2`) is under 80% for that OS (`render.ts:678-684`).
- **7f Timing cells.**
- **7g Coverage per OS,** cutover lines, and S8b:
  - S8b compares PostHog people with a durable server-confirmed journey against DB accounts with an expense-family
    task, as side-by-side totals.
  - It prints only once every OS has cut over, for the latest final week.
  - A ratio outside 0.9–1.1 prints `partial coverage` on the S8b row, with a note that every PostHog journey chart for
    that week is partial coverage. The 7e rows themselves are not re-marked (`render.ts:935-950`).

The page header still says "Primary measure: returning weekly value users (section 4a)" (`render.ts:962`). That is
the v1 text. The v2 headline is WMTU in section 7, and it is waiting for your approval (`final_design.md:621`).

### 6.7 The first live read (12 Oct, read-only)

From `evidence/2026-10-12-v2-query-validation.md` §3–§6 and §8. All markets are summed. Every weekly cell is under 20
accounts, so read counts, not rates.

| Measure | Value |
|---|---|
| WMTU, week of 5 Oct (complete) | 7: 2 new, 2 retained, 3 reactivated; 4 churned; returning 5 |
| A2.v2, Jun–Sep sign-ups pooled | 14/120 (11.7%, 95% CI ≈ 7.1–18.6%) |
| W4, mature cohorts Apr–Aug | 1/226 (0.4%) |
| L28 money-task users | 15 of 268 real accounts (lenient 24) |
| S5b | 4/10: insufficient sample |
| Expense timing | 5 accounts, 33 tasks: insufficient sample |

---

## 7. Validation status

| Check | Ran live? | Result |
|---|---|---|
| `setup.mjs --dry-run` | Local, no network (12 Oct) | Plan as in section 1.1, 12 v2 tiles built |
| `setup.mjs --verify` (41 HogQL tiles, 13 of them v2) | Tried 12 Oct, ≈11:10–11:40 UTC | 41/41 failed with 403. **No HogQL evaluated** |
| Trends, Funnel and Retention tiles (14, including two v2 money tiles) | No | `--verify` cannot check them. They are checked only by opening them after `--apply` |
| `setup.mjs --apply` / `--project-filters` | No | Nothing written to PostHog |
| `expense_journeys_v2.hogql`, `measurement_coverage_v2.hogql` | No | Blocked by the 403. Written without PostHog access |
| WMTU v2 SQL | Yes, read-only | OK as first written (≈112 s). The fixed file also completed |
| Activation, retention and timing v2 SQL | Yes, read-only | Timed out as first written. Completed after the fix (≈15 s for the validation copies) |
| `views-smoke.mjs` (PGlite) | No | Needs `@electric-sql/pglite`, which is deliberately not a dependency. It would not catch timeouts |
| `render.ts` | Local only | Unit-tested on synthetic inputs. An empty folder renders every section-7 data line as `pending`; the five review lines stay blank to fill in, and S8b says it is not reported before cutover (checked 12 Oct) |
| Jest: setup, digest, queries, reducers, scorecard | Local | 6 suites, 287 tests pass (12 Oct). The full suite is green |
| Reducer ↔ HogQL equivalence | No | By review plus text tests. No test runs the HogQL on the fixtures, because there is no ClickHouse locally |

**Next, in order:** get a new key; run `--verify` (expect 0 rows on J1–J9 and H3, rows on H1 with 0 v2 senders,
rows on H2, and no errors); run the two `.hogql` slices once; then decide on `--apply`. After the OTA, check the first release device against the QA list in
`03-privacy-identity-data-quality.md` §10.

---

## 8. Privacy and minimum aggregation for any troubleshooting view

These rules apply to any ad-hoc query, notebook or one-off tile you build while chasing a problem.

1. **Aggregates only.** Count people and events. Never select property values. H3 is the pattern: it checks a value's
   type, length and UUID shape inside the query, but outputs only keys, issues and counts, never the value
   (`expenseJourneyQueries.cjs:917-945`).
2. **Minimum sizes** (`design/metrics.md:77-80`):
   - Show a cell only at 5 or more people.
   - Print a rate only at 20 or more in the denominator.
   - Read a cohort threshold only at 50 or more fully observed accounts.
   - Give a before/after verdict only at 30 or more accounts per arm; below that it is "directional".
   - Note what the existing outputs do: the dashboards **label** small cells (`<5 people`) but still print the count,
     and `render.ts` masks to `<5` only in the timing cells and the 7a timing line (`render.ts:644`, `:791`,
     `:909-911`). Mask by hand before you share anything outside the founder page.
3. **Person ids are identities.** For a signed-in person, the PostHog `distinct_id` **is** the Supabase user id
   (`lib.cjs:226-229`), so a list of person ids is a list of accounts.
   - Never export one.
   - Never paste one into chat, a doc or Slack.
   - Never join PostHog persons to DB rows. PostHog vs DB comparisons are side-by-side totals only
     (`final_design.md:579-580`).
4. **No money detail.** Never select a merchant, amount, email or name. The scorecard tests enforce this for the v2 SQL
   (`scorecardQueries.test.ts:158-175`). Old PostHog events already hold some sensitive values (invite codes, merchants,
   exact amounts, survey text). Do not query them; that clean-up is your separate decision (`final_design.md:630-631`).
5. **Two dimensions at most** per breakdown (`design/metrics.md:1628`), and always set a `LIMIT`. HogQL returns 100
   rows unless told otherwise (`scripts/ops/scorecard/README.md:19-20`), and every v2 HogQL tile sets one
   (`expenseJourneyQueries.test.ts:72-75`).
6. **Labels, not silent filters.** Keep the population and environment visible (H2), so internal, anonymous and dev
   traffic can be seen rather than quietly mixed in (`design/metrics.md:40-42`).
7. **To see one journey, walk it yourself.** Use an internal phone with a release build and PostHog Live events. Do not
   look up a real user (`05-weekly-review.md:212-215`).

---

## 9. Reference reducers: the executable definition

`scripts/posthog/expenseMetrics.cjs` re-implements the journey metrics in plain JavaScript over arrays of
PostHog-shaped events. It has no network, no dependencies and never changes its input (`:1-13`). It is the definition
you can actually run: when a number on a tile looks wrong, build the smallest event stream that reproduces it and
compare it with the reducer's output.

| Reducer | Mirrors | Pinned by `__tests__/expenseMetrics.test.ts` |
|---|---|---|
| `terminalOf`, `foldJourneys` (`:87-164`) | The fold: J2, and J1/J5 input | A real end beats an earlier reconstructed one. An all-reconstructed journey takes the earliest end. No end after 24 h becomes `abandoned_unreported` with its stage. Under 24 h it is left out (`:108-151`) |
| `journeyDurability` (`:175-200`) | The durability rule (J1, J5) | Parked then synced via `res_n` is durable. `res_n` beats a clock set back. Parked only is lost. Pending under 7 days becomes lost at 7. A late sync is not durable. `items_queued` must be met. A row refused at save time is not a loss (`:153-218`) |
| `completionByEntry` (`:210-248`) | J1 | People, not journeys. A concurrent second save does not double count. Pending has its own column. Under 20 is `insufficient sample`. System redirects are excluded (`:220-275`) |
| `fallbackPeople` (`:282-338`) | J4 | In-journey fallback through `methods_path`, including `typed>receipt_scan>typed`. Next-journey fallback through `prev_*` (`:277-332`) |
| `timeToLog` (`:348-373`) | J6 | Median of per-person medians. Only the J6 population (`:387-415`) |
| `timingSplit` (`:392-441`) | J7 | Push and notification ≤60 min count as reminder; 90 min counts as self. A suspect clock goes to time unknown. Matured only. User-normalised (`:334-384`) |
| `reactivationTriggers` (`:450-472`) | J9 | First journey after a gap of 7 or more local days, once per person (`:417-434`) |
| `coverage` (`:497-535`) | H1 | Per-OS coverage that excludes internal, emulator and dev builds (`:436-460`) |

- **Fixtures validate.** Every canonical fixture event is also run through the catalogue validator and must pass
  with zero edits, so the fixtures cannot drift from what the app is allowed to send (`expenseMetrics.test.ts:97-104`).
- **Time zone.** The tests run in `Europe/London`, so a bug at the 25 Oct clock change would show
  (`expenseMetrics.test.ts:12-15`).
- **Not covered by a reducer:** J3, J8, H2 and J5's discard rows. J3 and H2 have their own SQL text tests; J8 has only
  the checks every v2 tile gets: canonical filter, `LIMIT`, no open window (`expenseJourneyQueries.test.ts:67-92`,
  `:132-137`, `:182-187`).
- **H3's JS mirror** is `privacyGuardIssues`, tested against the catalogue (`expenseJourneyQueries.test.ts:190-300`).
- **Persons vs installs:** the reducers group by `distinct_id`, while the HogQL groups by merged `person_id`. They
  agree on the fixtures, but a person who used two installs before identifying counts once in PostHog and twice in a
  fixture built that way.
- **No windows in J9's reducer:** `reactivationTriggers` takes no `now` and applies no window. The HogQL limits it to
  journeys started 1–29 days ago, against 120 days of history.

To run the checks locally:

```bash
npx jest __tests__/expenseMetrics.test.ts __tests__/expenseJourneyQueries.test.ts __tests__/scorecardQueries.test.ts __tests__/scorecardRender.test.ts __tests__/posthogSetupLib.test.ts __tests__/posthogDigest.test.ts
```

---

## 10. Where the code differs from the design (the code wins)

| Topic | Design says | Code does |
|---|---|---|
| LEGACY prefix | `LEGACY since <date>: <reason>` (`final_design.md:530`, `design/metrics.md:1340`) | `LEGACY (pre analytics_schema 2 semantics): <reason>. See "<view>".` (`lib.cjs:578-588`) |
| Number of v2 charts | "≤12 PostHog charts" (`final_design.md:593`) | 12 on the two v2 dashboards, plus 3 v2 tiles on "What sells" (`setup.mjs:677-742`) |
| A queued row's final state | Latest timestamp per `qk` (`final_design.md:551-554`) | Highest `res_n`, then latest. Rows refused at save time are not lost. Durable needs max(`items_queued`, 1) synced (`expenseJourneyQueries.cjs:47`, `:204-205`, `:242`) |
| Person-joined gate funnel (C6) | Gates in the last 30 days; `paywall_opened` or `paywall_viewed`; free-text gates labelled `paywall join unavailable` (`design/metrics.md:1414-1419`, `:1436-1438`) | Gates 7–37 days ago, so every 7-day purchase window has closed; `paywall_viewed` only; plus a status column; no `paywall join unavailable` label (`lib.cjs:601-646`) |
| Client purchase funnel step 2 (C7) | `source` is not set (`design/metrics.md:1446-1447`) | `$lib = posthog-react-native` AND `source` is not `revenuecat_webhook` (`setup.mjs:723-737`) |
| H3 privacy guard | Keys outside canonical + legacy keys + exemptions; long strings unless typed `local_id` (`final_design.md:581-583`) | Unlisted-key check on canonical events only; removed keys added; long strings also allowed on keys whose catalogue `maxLen` > 40 (`expenseJourneyQueries.cjs:819-866`) |
| OS of an old event | `coalesce($os_name, build ≥ 100 ? iOS : Android)` (`final_design.md:575`) | `unknown` when there is no build number either; never guessed (`lib.cjs:510-518`) |
| v2 reach, value-retention and presence tiles (C4, C8, C10) | Specified (`design/metrics.md:1397-1465`) | Not built. The final design deferred them (`final_design.md:530`) |
| `render.ts --as-of` before the folder (C25) | Fix proposed (`design/metrics.md:1565`) | Not applied. Put the folder first (`render.ts:972`) |
| Logging delay unit | Expense rows (`design/metrics.md:1014`) | Saved journeys, newest item, as the final design amended (`final_design.md:567`) |

---

## Sources

- **Code:**
  - `scripts/posthog/setup.mjs`, `lib.cjs`, `expenseJourneyQueries.cjs`, `expenseMetrics.cjs`, `digestRules.cjs`,
    `digest.mjs`, `featureAvailability.json`, `client.mjs`
  - `scripts/ops/scorecard/*_v2.sql`, `*_v2.hogql`, `render.ts`
  - `lib/analyticsContext.ts`, `lib/expenseJourney.ts`, `lib/loggingReminder.ts`, `docs/analytics/catalogue.json`
- **Tests:** `__tests__/posthogSetupLib.test.ts`, `posthogDigest.test.ts`, `expenseJourneyQueries.test.ts`,
  `expenseMetrics.test.ts`, `scorecardQueries.test.ts`, `scorecardRender.test.ts`
- **Evidence:** `docs/metrics/behaviour/evidence/2026-10-12-v2-query-validation.md`;
  `docs/metrics/behaviour/evidence/2026-10-11/dashboards.md`, `live.md`
- **Design:** `docs/metrics/behaviour/design/final_design.md` §F–G, `metrics.md` §0, §4, §5, `expense_contract.md`
