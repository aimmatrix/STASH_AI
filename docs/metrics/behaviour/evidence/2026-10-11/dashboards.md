# Dashboards, queries and metric definitions: what they claim vs what they imply

Scope: scripts/posthog/* (setup, lib, launchQueries, digest, digestRules, client, mark-internal), __tests__/posthogSetupLib.test.ts,
scripts/ops/scorecard/* (README, every .sql/.hogql, render.ts, views-smoke.mjs), scripts/metrics/*.sql,
docs/metrics/definitions.md, docs/metrics/attribution-findings-2026-10.md, docs/analytics-feature-monitoring.md,
docs/insights/README.md, docs/insights/digest-2026-09-29.md.

Code read ONLY from the clean worktree `the behaviour-intel worktree` (HEAD f1dcad5b, `git status` clean before and after).
All refs below are repo-relative `path:line` in that worktree. Nothing was run against PostHog or Supabase; no file in the repo was changed.
The 2026-10-09 audit (STASH_AI-main/docs/audits/full-system-audit-2026-10-09/REPORT.md) was used only as leads; each lead used is re-checked in code below.

Legend: **[V]** = verified in code. **[I]** = inferred (reasoning or PostHog/ClickHouse behaviour not checked against the live project). **[L]** = lead from the dated audit, status given.
"missing data" (we never collect it), "no observed use" (collected, zero), "feature unavailable" (users cannot reach it) are kept separate throughout.

---

## 0. Executive summary (what matters most)

1. **`subscription_started` is not "paid"** [V]. The client fires it on every successful store purchase, including free trials
   (components/ProPaywallModal.tsx:415-430, components/onboarding/OfferStep.tsx:154-168), and the RevenueCat webhook code on main also emits it
   for every INITIAL_PURCHASE including trials and sandbox (supabase/functions/_shared/revenueCatAnalytics.ts:90-96, environment is only a
   property, :24-30,:50). Tiles named "Paid conversions by product", the sell table's `paid_users`/`paid_rate` and both monetisation funnels
   read it as paid. When the webhook is deployed every in-app purchase is captured twice (client + server) and `math: 'total'`
   (scripts/posthog/setup.mjs:564) double counts. [I: webhook deployment state not verified here.]
2. **Funnel step order is structurally broken for trials** [V code order, I PostHog evaluation]: code fires `subscription_started`
   BEFORE `free_trial_started` (ProPaywallModal.tsx:422 then :438; OfferStep.tsx:158 then :169), but both funnels are
   `paywall_viewed → free_trial_started → subscription_started` (setup.mjs:444-446, :552-558). A trial buyer's step 3 precedes step 2, and a
   non-trial buyer never fires step 2, so the last step is near zero by construction.
3. **Feature "use" = exposure** [V]. Feature reach, low-reach/remove lists, one-and-done, "most used features" and week-1 lift map
   screen views (including foreground resumes, app/_layout.tsx:1202) and 70 of 310 registry events whose names end in
   `_shown/_viewed/_opened/_offered` to features (lib/analyticsFeatures.json; lib.cjs:150-159). The dated digest's "nudges 43% of active
   people", "pro_paywall users came back 1.6x", "roast used by 27%" are exposure counts (docs/insights/digest-2026-09-29.md:14,32-33,45).
4. **"Remove" rule cannot tell "feature unavailable" from "no observed use"** [V]: classifyUnused uses only reach % and first-seen age
   (scripts/posthog/digestRules.cjs:95-100). No flag, Pro-gate, market or route-reachability input exists. It printed "Remove: pots / tax /
   debt_help / complaints" (digest-2026-09-29.md:41-44) and the n used for the small-sample tag is the 30-day ACTIVE-user count, not the feature's
   users (digestRules.cjs:176-194, :271), so "0 people" findings are never tagged small sample.
5. **Three incompatible "activation / logged" definitions** [V]: (a) PostHog `activated` = first of: any Atlas message, merely opening the
   Solon call screen, onboarding-batch spends, quick expense, goal, check-in (lib/analytics.ts:1247-1264; app/solon-call.tsx:1021-1023;
   app/assistant/[id].tsx:3023; components/onboarding/plan/PlanOnboardingFlow.tsx:917); (b) `public.is_real_expense()` used by
   scripts/metrics/* (migration 20260923100450:133-135), which COUNTS auto-billed subscription rows inserted on app open
   (lib/subscriptionBilling.ts:29-37; migration 20260908140000:44-46); (c) the scorecard's strict money action
   (supabase/migrations/20261010152821_analytics_canonical_views.sql:225-281), which excludes them. docs/insights/README.md:92-93 names (b) the
   north star while docs/metrics/definitions.md names (c) the primary measure.
6. **Strict "deliberate" money action includes an automatic cron write** [V]: payday-autosave → `apply_pot_stash` inserts category
   'Manual Stash', type 'transfer', no external_id (supabase/functions/payday-autosave/index.ts:330-335;
   supabase/migrations/20260811200000_allow_transfer_transaction_type.sql:153-154) → `pot_move` with `excluded_reason` NULL
   (analytics_canonical_views.sql:220,225-242,280). definitions.md:77 says pot_move comes only from PotBottomSheet and round-ups.
7. **`sign_up` is never fired for the onboarding e-mail sign-up path** [V]: SavePlanScreen e-mail sign-up does not call markSignUpOnce
   (components/onboarding/plan/screens/SavePlanScreen.tsx:267-286); the fallback `trackSignUpIfNew` only fires when first sign-in is within 60 s of
   creation (lib/analytics.ts:1309-1320), which e-mail confirmation defeats (app/(auth)/signup.tsx:81-83 says so). Scorecard 2a "Signed up"
   undercounts, and definitions.md:131-133 / render.ts:334 present "finished onboarding" BEFORE sign-up although `onboarding_completed` fires only
   after the post-sign-up plan save (PlanOnboardingFlow.tsx:906-920).
8. **Internal / non-user filtering is weaker than claimed** [V+I]: every dashboard keeps persons with no `is_internal` property
   (lib.cjs:175-177), i.e. pre-login anonymous devices, App Review/test-farm installs and internal devices before sign-in — the scorecard itself
   says unlabelled is "NOT assumed real" (scripts/ops/scorecard/health_internal_flag.hogql:8-10). The scorecard HogQL reads
   `person.properties.is_internal` on events, which (if the project uses person-on-events, [I]) is the value at event time, so install events
   are almost always unlabelled and "internal-flagged" removal does little.
9. **Server-side events make people "active"** [V code, I deployment]: `checkin_pushed` (supabase/functions/atlas-checkin/index.ts:726-730) and
   RevenueCat events (`subscription_renewed`, `trial_started`, `subscription_expired`, ...) are custom events not in the registry, so they pass the
   base filter (lib.cjs:133-135), count persons as active in every reach denominator / DAU / stickiness, and fill the "Unmapped events" tile whose
   README says any row means the registry is stale. `checkin_pushed` also carries a merchant key (:728), contradicting definitions.md:202.
10. **setup.mjs defaults to WRITE** [V]: any argument other than `--dry-run`, `--report`, `--verify` (typo, `--help`, or `--only=` alone)
    runs apply, which PATCHes project test-account settings and creates/PATCHes insights (setup.mjs:40-46, :846). docs/analytics-feature-monitoring.md:60
    wrongly says `--verify` applies first.

---

## 1. Scripts: CLI flags, writes vs reads

### 1.1 scripts/posthog/setup.mjs
- Mode parse [V] setup.mjs:40-46: `--dry-run` > `--report` > `--verify` > default `apply`. **No unknown-flag guard**: `--help`, `--verfiy`,
  `-n`, or `--only=Launch` WITHOUT `--verify` all run **apply** (writes). `--only=<substr>` is read only inside verify (setup.mjs:846-857).
- Key: `POSTHOG_PERSONAL_API_KEY` from env or repo `.env` (setup.mjs:38; lib.cjs:463-471). Host `POSTHOG_HOST` from process.env only, default
  `https://eu.posthog.com` (setup.mjs:36); project `POSTHOG_PROJECT_ID` default 156279 (:37).
- `--dry-run` [V]: `dryRun()` never calls `requireKey()` and makes no HTTP call (setup.mjs:710-737) → **no key needed** (prints "MISSING").
  It does read lib/analyticsFeatures.json and lib/solonCharacter.ts at module load (setup.mjs:48-49; lib.cjs:473-493) and throws if the
  character list cannot be parsed. Prints plan + HogQL of "Unique users by feature" + first launch insight (README:17 only mentions #1).
- `--verify` [V]: requires key; only `runHogQL` (POST `/api/projects/:id/query/`) per HogQL insight (setup.mjs:840-873; client.mjs:49-54).
  **Writes nothing to dashboards/insights/settings.** (A query POST is logged/cached server-side by PostHog — not a config write.) Prints row
  counts; prints first 10 rows for 4 named insights (setup.mjs:849-854), not "#1/#15" as README:18 says. Exit code 1 on any failure.
  Non-HogQL insights (Trends/Funnels/Retention) are NOT verified at all.
- `--report` [V]: requires key; runs 3 HogQL queries read-only (setup.mjs:739-756).
- **apply (default)** [V] — WRITES:
  1. GET project, then **PATCH project** `test_account_filters` (merged, deduped) + `test_account_filters_default_checked: true`
     (setup.mjs:764-772; lib.cjs:192-197). Always PATCHes even when unchanged. `default_checked: true` changes the default for every insight in
     the project, not just these.
  2. Dashboards matched by exact name; **POST** create if absent (setup.mjs:781-797). Existing dashboard descriptions are never updated.
  3. Insights matched by **exact name across the whole project** (`/insights/?limit=500`, paginated) → **PATCH** query/description/dashboards
     of any insight with that name, or **POST** a new one (setup.mjs:800-823). Generic names ("Activation funnel", "Monetisation funnel",
     "DAU / WAU / MAU", "Weekly retention (all users)") would overwrite a same-named insight someone else built.
  4. Launch dashboard only: **PATCH** text tiles, **PATCH** every planned tile layout, **PATCH** pinned=true (setup.mjs:672-706). Never deletes.
- Description-length guard (≤400) before any write (setup.mjs:617-627).

### 1.2 scripts/posthog/digest.mjs — read-only [V]
- Flags: `--out <file>` only (digest.mjs:32-38); everything else ignored. Needs key (exits 1 without) (:39-42).
- 16 HogQL queries via POST /query/, 3 at a time (:49-87). Exit 2 on any query failure, failures listed in output (:120).
- Writes only the local markdown file when `--out` (:113-116).

### 1.3 scripts/posthog/mark-internal.mjs — dry-run by default [V]
- Flags: `--ids-file <path>|--ids-file=<path>`, `--apply`, `--dry-run`, `--help/-h`; unknown flag → error, `--apply`+`--dry-run` → error
  (mark-internal.mjs:43-61). Safe parse, unlike setup.mjs.
- Dry run (default): reads ids from file or from Supabase REST `profiles?is_internal=eq.true` with the service-role key (read-only GET,
  :77-108); prints counts and the event shape with the id redacted (:140-149). No PostHog write.
- `--apply`: POST `${POSTHOG_HOST}/batch/` with `$set is_internal=true` per id, chunks of 100 (:151-164; lib.cjs:230-240). Only ever sets true.
- Host: `POSTHOG_HOST` read from env **or .env**, default `https://eu.i.posthog.com` (:134). Same variable name that the app uses for the ingest host
  (app.config.js:56) and that setup.mjs/digest.mjs use for the **management API host** (setup.mjs:36; digest.mjs:28). If someone exports `.env`
  (the OTA routine does `set -a; source .env`), setup/digest would call the ingest host for `/api/projects/...` [I: fails loudly, not silently].

### 1.4 scripts/ops/scorecard/render.ts — local only [V]
- `node scripts/ops/scorecard/render.ts <folder> [--as-of YYYY-MM-DD]`; reads JSON files, writes markdown to stdout (render.ts:585-595). No network.
- Folder = first arg not starting with `--` (:586); passing `--as-of X` before the folder makes the as-of value the folder [V, low].

### 1.5 scripts/ops/scorecard/views-smoke.mjs — local PGlite only [V]
- Runs the two migrations + every scorecard `.sql` in an in-memory PGlite (views-smoke.mjs:1-11, :200-212). Value assertions on query output
  only run while `now()` is between 2026-09-30 and 2026-12-01 (:214); after that the script still prints "all checks passed" with those checks
  silently skipped. HogQL files are never exercised; each is marked "NOT YET RUN" (e.g. acquisition_first_opens.hogql:4-5).

### 1.6 scripts/metrics/*.sql and scorecard *.sql — read-only SELECTs [V]
All are single (or 3, uk_activation_week1) SELECT statements run by hand through MCP execute_sql. `{{SINCE}}` placeholders in
friend_request_home_card.sql:35, lifecycle_message_effect.sql:51, reminder_setup.sql:52, uk_activation_week1.sql:81/115/149.

### 1.7 README vs code mismatches [V]
| Claim | Where | Code |
|---|---|---|
| `--verify` "apply, then run every query" | docs/analytics-feature-monitoring.md:60 | read-only (setup.mjs:839-873; README:18,27 agree with code) |
| `--only=` | only docs/analytics-feature-monitoring.md:62 | not in scripts/posthog/README.md; alone it triggers apply |
| reach dashboard has 5 insights | README:76-83 | 7 (adds two Solon character tables, setup.mjs:386-399) |
| health dashboard 13-15 | README:96-100 | 5 (adds "Reminder → check-in", "App version of signed-in people", setup.mjs:493-506) |
| "15 areas" | README:83 | registry has 16 areas |
| "~33 feature ids" | docs/analytics-feature-monitoring.md:11 | 40 features |
| internal = "dev/test emails" | docs/analytics-feature-monitoring.md:25 | `is_internal` person flag (lib.cjs:175-177) |
| `$app_opened` etc. "can't inflate reach" | README:69-72; __tests__/posthogSetupLib.test.ts:160 | RN SDK lifecycle events are named `Application Opened/Became Active/Backgrounded/Installed/Updated` (no `$`), pass the base filter and map to feature `platform` |
| verify prints "first rows for #1/#15" | README:18 | 4 named insights (setup.mjs:849-854) |

---

## 2. Shared building blocks (semantics every tile inherits)

- **Internal filter** [V] `person_id NOT IN (SELECT id FROM persons WHERE toString(properties.is_internal)='true')` (lib.cjs:175-177): current
  person flag. Keeps every person WITHOUT the property: anonymous pre-login devices that never sign in, App Review / US test-farm installs,
  internal devices before an internal account signs in on them (sign-out calls `posthog.reset()`, new anonymous person:
  context/AuthContext.tsx:460-471). The app only stamps the flag after a real sign-in (lib/analyticsTraits.ts:86-99). The audit's 108 internal and 95
  US-anonymous persons [L, not re-counted] are therefore partly in every "real" chart. Project-level filter used by Trends/Funnels/Retention
  (`filterTestAccounts: true`) is the same flag (`is_not ['true']`, lib.cjs:33-38) plus any legacy email filter; the app never sends email
  (AuthContext.tsx:270-273) so an email filter matches nothing new [I].
- **Base event filter** [V] `(not startsWith(event,'$') or event='$screen')` (lib.cjs:133-135). Includes SDK lifecycle events (named
  `Application …`, SDK: node_modules/posthog-react-native/dist/posthog-rn.js `captureAppLifecycleEvents`, enabled because lib/posthog.ts:21-33
  does not disable it) and **any server-side custom event** (atlas-checkin `checkin_pushed`, RevenueCat webhook events). "Active user" in
  reach tiles = anyone with an app open OR a server event about them.
- **Feature mapping** [V] coalesce(registry-gated `properties.feature`, event-name map, `$screen_name` prefix map, 'other')
  (lib.cjs:150-159). Client stamps `feature` from the event name (lib/analytics.ts:125) and screen (lib/analytics.ts:150-156). Consequences:
  a `$screen` view of a route = "used the feature"; `$screen` also fires on every return from background (app/_layout.tsx:1202, `resumed:true`),
  so Home and the last screen get extra "views"/"use". 70 of 310 registry events are exposure-named (counted with a suffix regex over
  lib/analyticsFeatures.json): e.g. `solon_free_call_badge_shown`/`solon_free_call_offered` → solon_voice, `paywall_viewed`/`pro_gate_viewed` →
  pro_paywall, `feature_tour_shown`/`whats_new_shown`/`notification_opened` → nudges, `goal_coach_shown` → goals, `runway_widget_viewed` → runway,
  `scan_gift_shown` → scanner, `friend_request_card_shown` → friends_challenges, `dashboard_viewed` (fires on every Home focus,
  app/(tabs)/index.tsx:1749) → dashboard, `roast_opened` (strip renders unconditionally; setup.mjs:396 says it is "that surface exposure") → roast.
- **Screen normalisation** [V] launchQueries.cjs:47-63 (mirror of lib/screenTimer.ts) — fine for historical raw paths; the app already sends
  normalised names (lib/analytics.ts:149).
- **`$screen_name` on taps** [V]: SDK `screen()` does `registerForSession({$screen_name})` (posthog-rn.js `screen` implementation), so
  `$autocapture` rows carry the last screen of the session — the tap tiles' screen column is sound while the session lasts.
- **Row caps** [I]: HogQL API returns 100 rows unless LIMIT set (scorecard README:19-20 says so). Unlimited setup/launch queries
  (feature reach 40 rows, stickiness, retention, onboarding steps) stay under 100 today; onboarding steps (flows × steps) is the closest.
- **Time zone** [I]: HogQL `toDate`, `toStartOfWeek`, Retention weeks use the PostHog project time zone (not checked). Supabase files use the
  account's own zone (scorecard) or UTC days (weekly_digest.sql:9-10, reminder_setup.sql:37).
- **Event time** [V]: client events keep capture time through the offline queue (SDK); RC webhook events are dated at the store event time
  (revenueCatAnalytics.ts:148-164); `checkin_pushed` has no timestamp (ingest time). DB metrics use `recorded_at` = store/flush time
  (definitions.md:61-65): an expense queued offline lands in the week it synced, not the week it happened (deliberate trade-off, low).

---

## 3. PostHog dashboards built by setup.mjs (every tile)

Unit legend: P = PostHog person (an install, merged on identify; a reinstall is a new person), E = events.

### Dashboard "Feature usage — reach" (pinned)
1. **Unique users by feature (30d)** — lib.cjs:313-361 + setup.mjs:68. Q: how many people touched each registry feature.
   Num `uniq(pid)` per feature in 30d; denom `active_users` = uniq persons with any base event in 30d (:344-348). Unit P. Also `events_per_user`
   (events ÷ users, heavy-user dominated and depends on how many events a feature emits: scanner fires `transaction_logged` per row,
   lib/scanTransactions.ts:500), prev-30d and delta. Window rolling now()-30d. Internal: flag filter only. Misleads: exposure = use (§2);
   denominator includes unlabelled anonymous/App-Review persons and server-only persons; `platform` ≈100% because `Application Opened` maps to it.
   docs/analytics-feature-monitoring.md:41 tells readers "high reach + low events_per_user = find and abandon" — not a valid inference.
2. **Feature reach by week** — Trends, all events, math dau, breakdown event prop `feature`, 90d weekly (setup.mjs:354-366). Only rows from
   track()/screen() carry `feature`; `$autocapture`, lifecycle and server events land in "none". Unit P per week.
3. **Screen reach (30d)** — setup.mjs:73-86. uniq persons, views, views/user per normalised screen; views include foreground resumes.
4. **Low-reach features (<5%, 30d)** — the reach SQL filtered (setup.mjs:70-71). The "cut list"; inherits all of #1 plus availability blindness (§6.2).
5. **Feature area reach (30d)** — setup.mjs:88-107. Same denominator as #1.
6. **Solon characters — picks (90d)** — setup.mjs:122-156. Persons per character, current character (argMax), % of picker openers.
   Sound unit (people). `pct_of_openers` numerator includes people who set a character without opening the picker in window (not joined).
7. **Solon characters — open → change rate (90d)** — setup.mjs:169-191. Per (person, source) folding; if `solon_character_set.source`
   differs from the picker's `source` for the same act, `changed_after_opening` is undercounted [I; sources not compared].

### Dashboard "Feature usage — depth & retention"
8. **Weekly retention (all users)** — RetentionQuery first-time, `$screen`→`$screen`, 8 weeks (setup.mjs:408-425). Return = any screen
   view incl. a resume → "opened the app again", not value retention. Includes unlabelled/anonymous persons. Weeks in project TZ [I].
9. **Retention by first-week feature** — lib.cjs:368-429. Cohort: first base event 14-60 days ago (:384-385). "Returned" = any base event
   in days 7-30 (:407). **Immature cohort counted as churn** [V]: people first seen 14-30 days ago have not lived their full day-30 window,
   yet count as not returned; with arrivals concentrated after the late-Sep launch this depresses the ALL baseline and features adopted by
   recent cohorts. Feature-in-week-1 includes exposure events; a return can be a server event or a push-driven app open.
10. **Activation funnel** — Funnel `onboarding_started → onboarding_completed → activated → transaction_logged`, 30d, project test filter
    (setup.mjs:433-442, :326-335). Problems [V]: `activated` fires once per install (AsyncStorage) on the first of many actions, including
    opening the Solon call screen (app/solon-call.tsx:1021-1023), any Atlas message (app/assistant/[id].tsx:3023), and the onboarding batch
    (PlanOnboardingFlow.tsx:917) — the last is what definitions.md:93 excludes as `onboarding_entry`. Step 4 must come after step 3, so for
    someone whose first value was a quick expense (QuickExpenseModal.tsx:437 then :440) step 4 means a SECOND logged expense.
    `transaction_logged` misses most money entry paths (only Quick Expense :437/:545/:635, scan rows lib/scanTransactions.ts:500 incl. income rows,
    Atlas affordability app/assistant/[id].tsx:1841, voice/Atlas lib/afterExpenseLogged.ts:33,60; not Add-cash, balance check-in, goals,
    onboarding spends). Quick Expense offline/fallback paths fire on local queueing, not server success (:437,:545). docs/insights/README.md:23-24
    itself says PostHog misses most loggers. [L] audit "activated mostly an Atlas message (46%)" — consistent with code.
11. **Monetisation funnel** — `paywall_viewed → free_trial_started → subscription_started` (setup.mjs:443-447). See §0.1/§0.2: final step
    near zero by construction; "subscription_started" includes trials; onboarding offer purchases never fire `paywall_viewed`
    (OfferStep.tsx:154-169) so they are invisible here.
12. **AI features funnel** — `atlas_chat_opened → atlas_message_sent` (setup.mjs:448-452). Opened = view (app/assistant/[id].tsx:1864),
    sent = intent (:3019). OK as a view→intent funnel.
13. **Solon funnel** — `solon_free_call_offered → solon_free_call_taken → solon_call_started` (setup.mjs:453-462). Offered is an exposure in
    Atlas chat only (app/assistant/[id].tsx:1140) while "taken" also fires from Home and Chat tab (app/(tabs)/index.tsx:2414,
    app/(tabs)/chat.tsx:378) → people taking it from Home without the Atlas offer drop out at step 1. `solon_call_started` fires on screen
    mount (attempt), not on reaching the agent.
14. **Feature stickiness (DAU/MAU by feature, 30d)** — setup.mjs:195-218. `sum(dau)/30` ÷ monthly persons; exposure features
    (dashboard, nudges, platform) look "habitual" because they fire on every open; divides by 30 for features younger than 30 days.

### Dashboard "Product health"
15. **DAU / WAU / MAU** — Trends on ALL events (event null) (setup.mjs:478-492): includes `$identify`, `$set`, `$feature_flag_called`,
    lifecycle, and server-side events → people who only received a RevenueCat renewal or a `checkin_pushed` count as active [V code / I deploy].
16. **Reminder → check-in (7d / 30d)** — setup.mjs:263-285. Per-step persons, not a joined funnel. Step 1 `notification_opened` with
    action `scan_expenses` is shared by the logging reminder (lib/loggingReminder.ts:140) AND the daily balance check-in push
    (lib/notificationService.ts:611). Steps 4/5 are labelled "any source" but the `multiIf` order assigns reminder-sourced rows to 2/3 first,
    so 4/5 are "non-reminder sources" [V].
17. **App version of signed-in people, by week** — setup.mjs:289-308. "Signed-in" proxy = `person.properties.first_seen_at` (set_once at
    identify, AuthContext.tsx:271-273). Description "OTAs only reach 2.3.x" (setup.mjs:503) is a dated statement.
18. **Events per active user per day** — setup.mjs:220-232. events ÷ persons; dominated by noisy auto-fired events ([L] audit lists
    dashboard_layout_mode_applied etc.).
19. **Unmapped events (feature = other)** — setup.mjs:234-256. Server-only events (`checkin_pushed`, `subscription_renewed`, `trial_started`,
    `trial_converted`, `subscription_expired`, `subscription_refunded`, `subscription_billing_issue`, `subscription_product_changed`) are not in
    the registry [V] → rows here do not mean "registry stale"; __tests__/analyticsFeatures.test.ts only scans client track() literals.

### Dashboard "What sells — gates → paywall → paid" (pinned)
20. **Pro gate hits by feature (30d)** — Trends dau, breakdown `gated_feature` (setup.mjs:529-539). Exposure: ProGate fires on render
    (components/ProGate.tsx:56-61); `gated_feature` falls back to the free-text title when `featureKey` is absent (:56).
21. **Paywall views by trigger (30d)** — Trends dau by `trigger` (setup.mjs:540-550). Exposure, once per modal mount
    (ProPaywallModal.tsx:189-205). [L] audit: historical rows mostly lacked trigger — not re-checkable without data.
22. **Paywall → trial → paid, by trigger (30d)** — see #11.
23. **Paid conversions by product (90d)** — Trends `subscription_started` math **total** (events) weekly by `product_id` (setup.mjs:560-571).
    Not "paid": includes trials; counts events (client + server duplicates once the webhook capture is live; sandbox purchases unless
    filtered on `environment`). [L] audit "last client subscription_started 29 Jun although payers on 9 Sep / 3 Oct": consistent with the client
    only firing in two in-app purchase branches (ProPaywallModal.tsx:415-430, OfferStep.tsx:154-168); offer-code / store-side purchases never fire.
24. **Feature → gate → paywall → paid table (30d)** — lib.cjs:249-305. `gate_users` by `gated_feature`, `paywall_users/trial_users/paid_users`
    by `trigger` = same string, **not joined by person** (:247-248 says so) — yet `paid_rate = paid_users / gate_users` (:297) is presented as a
    conversion. ProGate opens the paywall with `featureKey ?? 'pro_gate'` (ProGate.tsx:104) while its gate event uses `featureKey ?? feature ??
    title` (:56) → free-text gates can never match. Any non-gate surface that opens the paywall with a feature-id trigger is credited to that
    feature. Four chained LEFT JOINs on `feature` (:298-302) multiply rows; `uniq()` keeps counts right but a LEFT-JOIN miss in ClickHouse
    yields a default (zero) UUID, not NULL, which `uniq` counts as 1 — the repo itself warns of exactly this (setup.mjs:164-167) [I: not run] →
    features with zero paywall/trial/paid rows may show 1/1/1 and a non-zero paid_rate.
25. **Promo-expiry banner → Keep Pro → paid (30d)** — funnel (setup.mjs:579-589). Banner = exposure (components/PromoBanner.tsx:229), tap =
    intent (:255), then `paywall_viewed` (trigger 'promo_expiry'), then `subscription_started` (trials included). Promo ended 1 Oct; 30-day window.

### Dashboard "Launch — what students do (start here)" (pinned) — launchQueries.cjs, same SQL feeds digest.mjs
26. **Time on screen (14d)** — launchQueries.cjs:216-279. Derived duration = gap to next `$screen`/`Application Backgrounded` in the same
    `$session_id`, capped 600 s, last view of a session dropped (:245-254); sessions that carry `screen_time` use it instead, including
    background-ended views (:255-262; lib/analytics.ts:966-969). Mixing methods by build means the share of time shifts with OTA adoption, not
    behaviour; single-screen sessions contribute nothing in derived mode. Resume `$screen` events split one visit into two views.
27. **Sessions per week (last 4 weeks)** — launchQueries.cjs:287-323. "≥ 2 real events" (:303) but lifecycle events (`Application Opened`,
    `Became Active`, `Backgrounded`) are not in NON_ACTIVITY (:190-198) → open+background counts as a session. Active people here =
    people with such a session — a different population from the headline's (`headlineSql`, :329-340); the digest prints both side by side.
28. **Top screens by people (14d vs prior 14d)** — :345-365. OK; views include resumes.
29. **Top events by people (14d)** — :368-402. Custom events only; mixes exposure, intent and success events in one ranking (digest
    "Most common actions: dashboard_viewed, onboarding_started, onboarding_step_viewed", digest-2026-09-29.md:15 — none is an action).
30. **Tap hotspots (14d)** — :419-432. Unit taps (E) and people; fine.
31. **Rage taps (14d)** — :440-472. 3 taps within 2 s on same person+screen+label; bursts counted once. Fine; label quality depends on ph-label.
32. **Taps per screen view (14d)** — :475-493. Denominator views includes resumes.
33. **Features under 5% of active users (30d)** — :501-509 (same as #4).
34. **Onboarding step drop-off (30d)** — :550-596. Per flow_version, persons per step ÷ persons who saw any step of that flow; steps branch
    (acknowledged). The extra `onboarding_completed` row (:586-594) divides 30-day completions by 30-day step-viewers → unjoined; can exceed
    100%; digest prints it as "% of people who started it" (digestRules.cjs:373-376; digest-2026-09-29.md:22).
35. **Registered screens nobody opened (30d)** — :599-631. "Zero views" conflates callback/deep-link-only routes, flag-off and
    Pro-only routes with "no use" (digest-2026-09-29.md:20 lists bank-callback routes).
36. **Week-1 feature use vs coming back** — :640-651 over #9's SQL; inherits immature cohort + exposure-as-use; digest's "Double down"
    (digestRules.cjs:121-127) is a correlation of exposure with general activity.
37. **Push, email and links to app (28d)** — :658-695. `did_something_within_30m` = any custom event (except opens and screen_time) within 30 min
    — includes auto-fired events on open (`dashboard_viewed`, nudges shown) → near-100% by construction [I]. Per person, not per open.
38. **Exit screens (14d)** — :704-737. Session's last `$screen`; landing screen of single-screen sessions counts as exit.
39. **One-and-done features (30d)** — :740-769. Days with any feature event; exposure features inflate both reach and one-day share.
    Its `pct_of_active_users` denominator (custom-without-`Application` + `$screen`, :749-756) differs from the reach tiles' (base filter).

---

## 4. Digest (digest.mjs + digestRules.cjs) and the dated digest

- Headline mixes populations [V]: "Active people" (headlineSql) vs "Sessions per person/median session/sessions" (sessions with ≥2 events)
  (digestRules.cjs:288-300).
- Remove/too_new/never_seen (digestRules.cjs:95-100, :171-195): no availability input; `n = activeUsers` so the small-sample tag never fires for
  tiny features. In digest-2026-09-29.md:41-44 "pots reached 3 people … remove it" carries no small-sample tag.
- Improve rule excludes only onboarding/auth/platform/other/pro_paywall (digestRules.cjs:39); exposure-heavy features (nudges, roast,
  dashboard) are not excluded, so "roast used by 27% … 90% one day" (digest-2026-09-29.md:45) is an exposure finding.
- Helping: "Baseline: 10% of new people came back" (digest-2026-09-29.md:30) uses the immature cohort (§3 #9).
- Onboarding: "34 finished (55% of people who started)" (digest-2026-09-29.md:22) is the unjoined ratio (§3 #34); "biggest step-to-step loss"
  (digestRules.cjs:134-145) compares adjacent rows of a branching flow.
- Touchpoints: "Most opened message … 100% did something within 30 minutes" (digest-2026-09-29.md:34) — n=1 and "did something" includes
  auto-fired events.

---

## 5. Scorecard (scripts/ops/scorecard) and definitions.md

### 5.1 What definitions.md defines (succinct) and the SQL that implements it
| Definition (definitions.md) | Implementation | Match? |
|---|---|---|
| Rules: every rate shows n/d, cohort, market, build/flow, window; immature ≠ failure; labels not filters; `unknown`/`pending` are answers (:8-14) | render.ts:146-151 `rate()`, immature flags :251-257,:324-330,:352-358,:436-441 | Mostly yes. Exception: render.ts:407 hides weeks/markets where both strict and lenient are 0 — a real zero shows as absence |
| Populations: downloads, first opens (PostHog `Application Installed`), anonymous sessions, registered = `analytics.real_accounts` (:20-25) | views :58-188; population_reconcile.sql | Yes. First opens: a returning user installing on a new phone and signing in merges into the existing person, so first opens include returning users [I from identify flow AuthContext.tsx:271] |
| Deliberate persisted money action = `money_action_candidates.counts_strict`, time = `recorded_at`, local ISO weeks/days (:57-65) | analytics_canonical_views.sql:201-283 | Mostly. **Gap**: payday auto-save cron rows (`Manual Stash`, `transfer`, no external_id) count strict (§0.6). `spend_plans`/`goal_plans` use created_at/accepted_at (DB time, fine) |
| What counts / excluded tables (:69-94) | :215-242 | `pot_move` source list (:77) omits payday-autosave; `money_in` claimed `external_id local:…` (:71) but SQL counts any non-excluded income |
| Duplicates cannot inflate (unique (user_id, external_id); measures count distinct user-weeks/days) (:96-97) | weekly_value_activity groups by user/week (:293-299) | Yes for scorecard. Not true for PostHog tiles using event `count()` |
| Returning weekly value user = real account with strict action this local ISO week AND an earlier week (:117-127) | views :304-308 + returning_weekly_value.sql:13-46 | Yes. Earlier week = any week since account start (unbounded look-back). Week grid generated in UTC, joined on local Monday dates (fine); `week_complete` computed in UTC |
| Consulted plan: `$screen` of /money-plan, /runway, / ; persons not accounts; never added to value (:125-127) | consulted_plan.hogql:15-28; render.ts:451-466 | Yes, but rows are split by event-time `is_internal`/`has_market`, and render sums `uniq` persons across those rows → a person who signs in mid-week is counted twice [I: depends on person-on-events mode] |
| Anonymous funnel: first open → started → finished onboarding → saw sign-up prompt → signed up; denominator every first open; internal-flagged removed (:131-134) | funnel_prelogin.hogql:16-55; render.ts:312-337 | **Order wrong** for the live flow: sign-up prompt and sign-up precede `onboarding_completed` (PlanOnboardingFlow.tsx:354 vs :920). `sign_up` missing for onboarding e-mail sign-ups (§0.7). Internal removal uses event-time label on install events (§0.8) |
| Registered funnel: first value = strict action on local days 0-6; repetition ≥2 local days (:135-145) | funnel_registered.sql:15-56 | Yes (closed_7d `today_local >= signup_date + 7`, :34). Build/platform split = CURRENT `profiles.app_version`/platform (:16; value_retention_w4.sql:11) → survivorship bias (retained users update, churned stay on old builds) |
| Week-4 value retention: strict action days 22-28 (:147-150) | value_retention_w4.sql:28-34 (`today_local > signup_date + 28`) | Yes |
| Maturity (:152-158) | as above + render.ts | Yes |
| Acquisition ratio never shown as conversion (:160-164) | render.ts:255 prints `rate(all - internal, dl)` as "n/d (x%)" | Presented as a percentage; "internal" subtraction ≈ 0 because install events carry no flag [I] |
| Revenue: RevenueCat only (:166-170) | render.ts:470-489 (owner file) | Yes; but PostHog "Paid conversions" tiles contradict it (§3 #23) |
| Failed money writes not instrumented (:171-174) | health_failures.hogql:5-9; render.ts:553 | Yes. `$exception` only "if enabled" — not verified here |
| Privacy: nothing in analytics carries an amount, merchant, … (:200-205) | — | **Contradicted**: `checkin_pushed` sends `merchant: candidate.merchantKey` (supabase/functions/atlas-checkin/index.ts:726-730); RC webhook sends price (revenueCatAnalytics.ts:6-10 calls it a deliberate exception) |

No "activation" definition exists in definitions.md. "Activation" appears elsewhere with three different meanings (§0.5):
PostHog `activated` (lib/analytics.ts:1240-1264), `is_real_expense` day-0 / 2+ days (scripts/metrics/uk_activation_week1.sql:1-4,82-94;
weekly_digest.sql:83-127, labelled "NORTH STAR" at :115,:120), and the scorecard's strict first value (definitions.md:135-137).

### 5.2 Scorecard query by query
- population_reconcile.sql — rollup of `analytics.account_labels` (:12-23). Unit account. Fine.
- acquisition_accounts.sql — registered accounts by local sign-up week/market/source (:10-22). Window uses UTC `date_trunc('week', now())`
  but cohort weeks are local (edge weeks partial). Fine otherwise.
- anonymous_sessions.sql — anonymous auth users by UTC week (:6-12). Fine.
- funnel_registered.sql — see 5.1.
- returning_weekly_value.sql — see 5.1; lenient computed separately (:22-31,40-41).
- value_retention_w4.sql — see 5.1.
- measurement_coverage.sql — coverage by sign-up month (:5-17). Fine.
- acquisition_first_opens.hogql — `Application Installed` per person per week (:33-45) LEFT JOIN latest `attribution_recorded` within
  FROM..TO+7d (:20-32). `is_internal` = argMax of event-time person property on install events (:39) ≈ always '' [I]. SDK fires Installed
  only when no persisted InstalledAppBuild; `reset()` keeps it (posthog-rn.js reset), so sign-out does not create a fake install [V].
- funnel_prelogin.hogql — not an ordered funnel: each step counted independently within FROM..TO+7d (:28-50), so ordering issues do not
  corrupt counts, only the presentation. `signed_up` undercount (§0.7). flow_version from `onboarding_started` only (:34).
- consulted_plan.hogql — see 5.1. Screen names raw (fine: no ids on those routes).
- health_failures.hogql — counts `push_token_register_failed` (lib/notificationService.ts:170), `statement_scan_failed`
  (components/BankImportScreen.tsx:1002,1075), `referral_redeem_failed` (lib/referral.ts:343,361), `$exception`.
- health_internal_flag.hogql — `Application Opened` persons by event-time `is_internal`/`has_market` (:14-24); summing persons across label
  rows double counts people whose label changed during the week [I].
- health_release_reach.hogql — `$app_version` native version; OTA invisible (acknowledged :4-5); render sums persons across builds and
  labels (render.ts:532-539, acknowledged for builds only).

### 5.3 scripts/metrics
- weekly_digest.sql — real users = non-anonymous, non-internal (:53-66). "Real expense" = inline `is_real_expense` (:68-76): counts
  **auto-billed subscriptions** (category 'Subscriptions', type default 'expense', inserted on app open: lib/subscriptionBilling.ts:29-37,128;
  migration 20260908140000:44-46) and split-ledger rows [I for split]. Affects WAU loggers (:130-133), retention proxy (:199-208), day-0 and
  "north star" 2+ days (:93-127), dormant pool (:246-265), logged_48h after messages (:216-217). UTC 7-day windows (:51,:70-72). AI usage counts every
  `ai_calls` row incl. failures in totals (:156-175). "Saved things" counts rows created incl. onboarding-created ones (:177-197).
- uk_activation_week1.sql — same `is_real_expense` (:82-86), Europe/London fallback zone (:64), 7-day maturity by created_at < now-7d (:81).
  Hard-coded account UUIDs in a comment (:22-24) [privacy hygiene].
- lifecycle_message_effect.sql — logged_48h via `is_real_expense` (:59-67): a push that brings someone to open the app can trigger a
  subscription auto-bill → counted as "logged within 48h" → message effect overstated [V mechanism, I magnitude]. Opens 0 because
  provider_message_id is mostly NULL (weekly_digest.sql:43-47).
- reminder_setup.sql — `logging_reminder_minutes` re-sent on each Home visit (:15-18), so "with_reminder" ≈ "opened the app since the OTA".
- friend_request_home_card.sql — per-request outcome within 7 days using `updated_at - created_at` (:46-47); any later update to the row
  moves the answer time [I].

---

## 6. Cross-cutting: missing data vs no observed use vs feature unavailable

### 6.1 Missing data (never collected / lost)
- `sign_up` for onboarding e-mail sign-ups (§0.7). `transaction_logged` for most money entry paths (§3 #10). Client `subscription_started` for any
  purchase outside the two in-app purchase branches (§3 #23). OS on events [L audit, not re-checked]. OTA bundle on events (health_release_reach.hogql:4-5).
- Notification delivery for local reminders (setup.mjs:261-262 acknowledges). Email opens (weekly_digest.sql:43-47).

### 6.2 Feature unavailable (cannot be reached) — no dashboard knows
- No query reads feature flags, Pro gating, market limits or which routes are callback-only. "Remove" and "Registered screens nobody opened"
  treat them as unused (digestRules.cjs:95-100; launchQueries.cjs:599-631; digest-2026-09-29.md:20,41-44,50-53).

### 6.3 No observed use
- Only valid where the feature was reachable for the people in the denominator AND the denominator excludes non-users (unlabelled anonymous
  / App Review persons, server-only persons). Neither holds today (§2).

---

## 7. Leads from the dated audit, re-checked
| Audit claim | Status |
|---|---|
| `activated` mostly one Atlas message | Consistent with code: any Atlas message activates (app/assistant/[id].tsx:3023); also Solon screen mount and onboarding batch |
| `transaction_logged` undercounts loggers | Consistent: limited emitters (§3 #10) |
| client `subscription_started` stopped 29 Jun while payers exist | Plausible from code: only two client emitters; webhook capture is on main (revenueCatAnalytics.ts:90-96) — deployment unverified |
| 108 internal + 95 US-anonymous persons dilute charts | Mechanism confirmed: dashboards filter only `is_internal='true'` (lib.cjs:175-177); counts not re-checked |
| "22 returning weekly users" not comparable | definitions.md:122-123 and returning_weekly_value.sql:7-8 agree |
| anonymous sessions counted as accounts | Fixed in scorecard views (analytics_canonical_views.sql:74-79); scripts/metrics already filter `is_anonymous` |

---

## 8. Verified OK
- mark-internal.mjs dry-run default, strict arg parsing, never prints ids/keys (mark-internal.mjs:43-61,140-154).
- digest.mjs read-only; setup `--verify`/`--report` read-only; `--dry-run` needs no key and makes no network call.
- Scorecard maturity: closed_7d / closed_w4 per account in its own zone (funnel_registered.sql:34; value_retention_w4.sql:29); renderer marks
  immature cohorts and in-progress weeks; anonymous and registered funnels kept separate; market kept as a label.
- Feature property is registry-gated so historical free-text `feature` values cannot leak (lib.cjs:122-126; test posthogSetupLib.test.ts:127-142).
- Screen-path normalisation removes ids/handles/codes before any output (launchQueries.cjs:47-63; digestRules.cjs:158-162).
- Strict money action correctly excludes setup balance, auto-billed subscriptions, split ledger, inferred payday income, bank-sync and onboarding batch
  (analytics_canonical_views.sql:225-242) — the one automatic writer it misses is payday auto-save.

## 9. Open questions (need live access; not done in this read-only phase)
1. PostHog project time zone and week-start day (affects every HogQL day/week bucket and RetentionQuery).
2. Person-on-events mode for project 156279: does `person.properties.is_internal` on events return event-time or current values?
3. Does HogQL in this project run LEFT JOIN with `join_use_nulls=0` (zero-UUID on miss)? Run the sell table once and compare a gated feature with
   no paywall rows.
4. Are revenuecat-webhook PostHog capture and atlas-checkin `checkin_pushed` deployed, and with POSTHOG_PROJECT_API_KEY set?
5. How do PostHog funnels order two steps captured in the same JS tick (subscription_started vs free_trial_started)?
6. Has mark-internal.mjs `--apply` ever been run? How many 30-day persons are unlabelled?
7. Do any real users have payday auto-save rules (impact of §0.6)?
