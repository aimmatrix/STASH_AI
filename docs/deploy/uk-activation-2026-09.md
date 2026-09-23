# UK student activation: go-live runbook (2026-09)

Branch `feat/uk-activation-2026-09` (worktree `STASH_AI-uk-activation`), based on
`599c205c` (= `main` on 23 Sep). Spec: `docs/audits/posthog-deep-audit-2026-09-22/BUILD_SPEC.md`
(§2 decisions, §7 migrations, §9 the user's steps, Appendix A deviations). Plan:
`PLAN.md` in the same folder.

**Nothing in this branch has been applied, deployed, published or sent.** Every step
below is yours to fire. The build agents only ran read-only SELECTs against the live
database.

Standing rules for every step:
- Migrations are applied **by name** through MCP `apply_migration` (or pasted into the
  dashboard SQL editor). **Never `supabase db push`**: 221 local migrations have no
  remote row, so a push replays history against prod.
- Functions deploy with `supabase functions deploy <name> --project-ref inilmwnucqhxdnznlidt`.
  Each one gets the `verify_jwt` value pinned in `supabase/config.toml`: `false` for every
  function deployed below except `notify-friend-request`, `notify-split-bill-invite` and
  `splitbill-create`, which are pinned `true` (matching live). A function with no block
  there falls back to `verify_jwt = true`, so never redeploy an unpinned one from this
  runbook (`winback-adhoc-7d` is unpinned, live `false`, and deliberately not redeployed).
- OTA only through `npm run ota:prepare` / `npm run ota:publish` (`docs/deploy/ota-safety.md`).
  Never bare `eas update`, never `source .env`.
- Verification SQL is read-only; run it through MCP `execute_sql` (project
  `inilmwnucqhxdnznlidt`).

---

## 0. Before anything: decisions and the merge

### 0.1 Decisions still open (§2 and new ones from the build)
| # | Question | Default built | Where it bites |
|---|---|---|---|
| D0 | `fallbackToCacheTimeout` for 2.2.7 | unchanged (0) | the `/ship` step (4.2) |
| D7 | Backlog email date | Thu 9 Oct | step 6 |
| D9 | Record email opens (tracking pixel) or clicks only | clicks only | Resend setting, step 3.3 |
| **N1 (ship blocker for 2.2.7)** | D16 removed the tracking (ATT) prompt, but the native config still declares tracking: `app.json` privacy manifest `NSPrivacyTracking: true` + the AppsFlyer `NSPrivacyTrackingDomains`, `NSUserTrackingUsageDescription`, and the `expo-tracking-transparency` plugin in `app.config.js`. On iOS 17+, requests to declared tracking domains are blocked unless ATT was granted. The OTA does not change this for fresh 2.2.6 installs: their first launch runs the embedded bundle, which still shows the prompt (§0.1, D16). It bites the **2.2.7 build**, where no launch ever asks: AppsFlyer attribution from 2.2.7 installs is expected to stop, and declaring tracking without asking is a common App Review rejection. Choose: **(a)** stop declaring tracking in 2.2.7 (remove `NSPrivacyTracking`/`NSPrivacyTrackingDomains`, the usage string and the plugin, and update the App Store privacy answers), or **(b)** undo D16 (one line in `lib/appsflyer.ts`, see its header). `__tests__/appsflyerNativeGuard.test.ts` fails as soon as `app.json` says 2.2.7 until one is done. | (neither) | step 4.2 |
| N2 | Plan accounts see the runway card and widget tip under the plan card (two numbers on Home). W5 kept them (Phase 4 "one number" is out of scope). | both shown | Home |
| N3 | A free account's quick add still shows the **receipt** scan card, which opens the paywall (receipt scanning stays Pro), next to the free bank-app screenshot scan. Keep or remove? | kept | quick add |
| N4 | Sign off the W4 reminder departures and W6's "Bank sync ends {date}" note (BUILD_SPEC Appendix A.2) | built | reminders, Your accounts |
| **D6 (before 1 Oct)** | Per-university / per-society source links (PLAN 0.6 `?src=`), for campus sharing from about 1 Oct. Not built: AppsFlyer OneLink matching without tracking is untested (Appendix B). As built, every campus sign-up counts as `organic`, so "double down on the sources whose students log" cannot be done per university. **Fallback with no new tech:** issue one creator code per university or society through the existing creator-code path (the save screen's `CreatorPromoCard` already records `acquisition_source` / `acquisition_ref`), named so the university is readable (e.g. `UCL1`), and read them from `creator_promo_redemptions`. | not built | campus sharing, step 7 |
| N5 | An existing account with a real session that never finished onboarding (28 pre-18 May accounts with no username, plus the "trapped" class) spends its one lifetime free scan on the onboarding spend step, so after onboarding the scanner is locked for it. Choose: **(a)** accept (built), or **(b)** a server-side onboarding allowance for accounts with `has_completed_onboarding = false` (a change to `consume_free_scan` before 100000 is applied). | (a) | the spend step |
| N6 | Per-IP ceiling on free scans (anonymous and real, non-Pro), keyed on a salted hash of the Cloudflare client IP: **6 a minute and 120 an hour** per IP (was 40 an hour, anonymous only). Campus Wi-Fi and carrier NAT put many students behind one IP; the minute limit holds a script minting accounts to a trickle. Change the two numbers in `gemini-proxy` (`ai:scan:free-ip:*`) before step 2.3 if you want others. A 429 shows "Scanning is busy right now. Type it instead, or try again later." Optional secret `RATE_LIMIT_IP_SALT` (else derived from the service key). | 6/min, 120/h | step 2.3 |

### 0.2 Merge the branch into main
The branch sits on `599c205c`. If `main` has not moved, the merge is a fast-forward.

The `STASH_AI-main` checkout has **uncommitted** work that is not on this branch:
`components/plan/PlanWeekCard.tsx`, `components/plan/PlanHomeSection.tsx`,
`components/RunwayWidget.tsx`, `lib/analyticsFeatures.json` (the `/dev-shopping-stress`
route) plus the shopping files, `AGENTS.md` and `app/(tabs)/goals/new.tsx`. On 23 Sep
the diff of the first four applied cleanly onto this branch's HEAD
(`git apply --check` per file). Things to know when you land it:
- `PlanWeekCard.tsx`: main's WIP adds `showAddSpend` and renames the button label
  "Add a spend" → "Add expense". W5 changed only the hero text (the "a day" copy,
  l104–120). No overlapping hunk.
- `PlanHomeSection.tsx`: main's WIP passes `showAddSpend={false}`. The branch does not
  touch this file.
- `RunwayWidget.tsx`: main's WIP adds secondary CTA styles. The branch does not touch it.
- `lib/analyticsFeatures.json`: main's WIP adds `/dev-shopping-stress` at the end of the
  internal-routes list; W0's additions are elsewhere in the file.
Commit (or stash) that WIP in the main checkout first, then merge, then run the full
gate from BUILD_SPEC §8 on the merged tree before any deploy or OTA.

Check the merged tree did not change dependencies:
```bash
git diff --quiet 599c205c -- package.json package-lock.json && echo "deps unchanged"
```

**Between the merge and step 3.3.1, deploy nothing that imports `_shared/email.ts` and run
no "apply everything outstanding" or "deploy everything" pass** (no `/deploy` sweep).
Apply the migrations one by one, by name, in the order below. The lifecycle cohort
migration is numbered `20260923100450` so it sorts after 100400, but nothing in a bulk
pass waits for the new lifecycle-push deploy it needs. An email-gate function redeployed
before 100400 no longer fails every marketing send (a missing `email_class` column reads
as "not capped" and is logged), but it runs without the 7-day cap until 100400 lands.

---

## 1. 24–25 Sep: checks before anything is live
1. **Scanner test on real UK bank screenshots** (Monzo, Starling, Revolut, Santander,
   HSBC, NatWest, Lloyds, Barclays, Nationwide) with a Pro test account on today's
   scanner. Note which banks read cleanly.
2. **Gemini API tier and retention.** Confirm which tier the key is on and whether
   prompts are retained: the onboarding privacy line promises screenshots are not kept.

---

## 2. Free scan (W9): migration 100000, then gemini-proxy

### 2.1 Execute the SQL in PGlite first (required)
```bash
SCRATCH=$(mktemp -d)
npm install --prefix "$SCRATCH" --ignore-scripts @electric-sql/pglite
REQUIRE_SQL_SMOKE=1 PGLITE_MODULE="$SCRATCH/node_modules/@electric-sql/pglite/dist/index.js" \
  npx jest __tests__/freeScanAllowanceMigration.test.ts
```
PASS means every test passed and **0 skipped**. Do not apply on a skip.

### 2.2 Apply `20260923100000_free_scan_allowance` (name `free_scan_allowance`)
Verify:
```sql
select version, name from supabase_migrations.schema_migrations where name = 'free_scan_allowance';
select public.free_scan_cap();   -- 1
select p.oid::regprocedure::text, p.proacl::text
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname in ('free_scan_cap','consume_free_scan','refund_free_scan','get_free_scan_allowance');
-- consume/refund: postgres + service_role only.
-- get_free_scan_allowance and free_scan_cap: postgres + service_role + authenticated (no anon, no PUBLIC).
```

### 2.3 Deploy gemini-proxy
Decide N6 (the per-IP numbers) first.
```bash
deno check supabase/functions/gemini-proxy/index.ts   # add --unstable on Deno 1.x
supabase functions deploy gemini-proxy --project-ref inilmwnucqhxdnznlidt
```

### 2.4 Hard gate: the anonymous scan probe must return 200
**Do not publish the OTA or submit 2.2.7 until this passes.** Full script with
comments: the header of `supabase/migrations/20260923100000_free_scan_allowance.sql`.
```bash
export SUPABASE_URL=https://inilmwnucqhxdnznlidt.supabase.co
export ANON_KEY=<anon/publishable key from the dashboard or MCP get_publishable_keys; not from .env>
SESSION=$(curl -sS -X POST "$SUPABASE_URL/auth/v1/signup" \
  -H "apikey: $ANON_KEY" -H 'Content-Type: application/json' -d '{"data":{}}')
TOKEN=$(printf '%s' "$SESSION" | python3 -c 'import sys,json; print(json.load(sys.stdin)["access_token"])')
PROBE_UID=$(printf '%s' "$SESSION" | python3 -c 'import sys,json; print(json.load(sys.stdin)["user"]["id"])')
echo "probe user: $PROBE_UID"
```
**Before 1 Oct only:** the all-Pro promo makes the probe account Pro, so it would pass on
the Pro path and prove nothing. Demote the throwaway probe row first (a prod write on that
one row; see the migration header for why each column):
```sql
update public.profiles
   set referral_pro_until = null, is_pro = false,
       subscription_current_period_end = now() - interval '1 minute'
 where id = '<PROBE_UID>';
select is_pro, referral_pro_until from public.profiles where id = '<PROBE_UID>';  -- false, null
```
Then POST one screenshot. The 1x1 PNG sent when `PROBE_IMG` is unset is enough for the
gate: it must return 200 with no rows, and is refunded. `PROBE_IMG` is optional and only
adds an extraction check; use a made-up or test-account screenshot, never your own
banking. Everything is written to a private temp dir that the clean-up step deletes.
```bash
PROBE_DIR=$(mktemp -d)
if [ -n "$PROBE_IMG" ]; then IMG_B64=$(base64 < "$PROBE_IMG" | tr -d '\n'); MIME=$(file -b --mime-type "$PROBE_IMG");
else IMG_B64='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg=='; MIME=image/png; fi
printf '{"action":"scan_transactions","payload":{"images":[{"data":"%s","mimeType":"%s"}],"currencyCode":"GBP","todayISO":"%s"}}' \
  "$IMG_B64" "$MIME" "$(date +%F)" > "$PROBE_DIR/probe.json"; unset IMG_B64
curl -sS -o "$PROBE_DIR/probe.out" -w 'HTTP %{http_code}\n' -X POST \
  "$SUPABASE_URL/functions/v1/gemini-proxy" \
  -H "Authorization: Bearer $TOKEN" -H "apikey: $ANON_KEY" -H 'Content-Type: application/json' \
  --data-binary @"$PROBE_DIR/probe.json"
head -c 600 "$PROBE_DIR/probe.out"; echo
```
- **PASS = HTTP 200.** 503 `quota_check_unavailable` = migration not applied. 402
  "Pro subscription required" = the old gemini-proxy is still live.
- With a real screenshot, a second identical POST must return 402
  `{"error":"free_scan_used","code":"pro_required"}`.
- Ledger (proves the free path ran; the Pro path never writes a row):
  ```sql
  select used, reset_at from public.free_action_usage
   where user_id = '<PROBE_UID>' and action = 'scan_free_lifetime';
  -- real screenshot: used = 1, reset_at null. 1x1 PNG: used = 0. No row = Pro path, redo after 1 Oct.
  ```
- Clean up: `rm -rf "$PROBE_DIR"; unset TOKEN SESSION PROBE_DIR`, then delete the probe user
  (dashboard → Authentication → Users).

### 2.5 On a spare simulator (never the demo sim; never sign out on it)
Confirm Metro serves this tree first: `lsof -a -p <metro-pid> -d cwd`. A fresh
onboarding scan works; a second attempt says "Your free scan has been used. Type it
instead." with no paywall.

Rollback: redeploy the previous gemini-proxy first, then the DROPs in the migration header.

---

## 3. Profile columns, internal flag, lifecycle (W4, W8, W10)

### 3.1 Apply `20260923100100_profiles_notification_state` (before the 26 Sep OTA)
```sql
select column_name, data_type from information_schema.columns
 where table_schema = 'public' and table_name = 'profiles'
   and column_name in ('notification_state','notification_state_at','logging_reminder_minutes');  -- 3 rows
select column_name, privilege_type from information_schema.column_privileges
 where table_schema = 'public' and table_name = 'profiles' and grantee = 'authenticated'
   and column_name in ('notification_state','notification_state_at','logging_reminder_minutes');  -- 3 x UPDATE
```
**Apply this before the 26 Sep OTA** (a gate in step 4.1). Until it exists, every profile
write of the new columns fails. The app now re-sends the stored reminder time on each
Home visit, so a reminder saved in that gap reaches `logging_reminder_minutes` later, but
do not rely on that.

### 3.2 `20260923100200_profiles_is_internal` (count first, then apply)
Count the seed (read-only, expect about 17):
```sql
select count(*)
from public.profiles p join auth.users u on u.id = p.id
where lower(u.email) ~ '(ammadatu|matrixm\.u123|greenlanter|ammad04|ammadmt|^testing@|@example\.com)'
   or lower(u.email) ~ '(@example\.com$|@stashai-qa\.test$|^simverify|^aimmatrix)'
   or lower(u.email) ~ '@(stashai|astraai)\.co\.uk$'
   or u.id in ('73d332d3-fa1c-4d4a-a58a-245857dde35a','9dd6c1e2-a756-40f2-9029-095690f49cf9',
               '1bee8f7b-8c6d-4ee6-9afe-d222950f4dfd','742ac0fd-0d94-43b5-8c7d-52c95d5515ed',
               '8f74438b-8b92-4635-b293-00e6943c8225');
```
Apply (name `profiles_is_internal`). It also creates `public.is_internal_email()` and the
`trg_mark_internal_account` trigger **on `auth.users`**, which flags new accounts whose
email matches the rule (it only ever sets the flag and never fails the auth write).
Verify:
```sql
select count(*) from public.profiles where is_internal;   -- same number as the count above
select tgname from pg_trigger where tgrelid = 'auth.users'::regclass and tgname = 'trg_mark_internal_account';
```
A test account with any other address (or none) is flagged by hand:
`update public.profiles set is_internal = true where id = '<uuid>';`

### 3.3 Lifecycle: **27 or 29 Sep** (not the 28/30 promo-expiry days), before 1 Oct
Order matters. Applying 100450 under the old lifecycle-push fires `d2_no_aha` and
`email_d1_setup` at almost every new user. 100200 (3.2) must already be applied: the
cohort leaves out `is_internal` accounts.

**Hard gate first: the marketing site with `/log-today` is live (3.5).** The new
lifecycle-push links `email_d3_no_log` to `https://stashai.co.uk/log-today`, which 404s
today. Each touch goes out once per user, and the first hourly run after the deploy mails
everyone already in the day-3 window, so a run against a 404 can never be re-sent.
Deploy the site first, and do not continue until:
```bash
curl -s -o /dev/null -w '%{http_code}\n' https://stashai.co.uk/log-today       # 200
curl -sS https://stashai.co.uk/log-today | grep -c 'Open Stash'                   # >= 1
```

**The 28 and 30 Sep promo-expiry pushes.** Once lifecycle-push is live, `d1_log` goes out
every morning 08:00–10:59 UTC to accounts 20–44h old with nothing logged. On 28 and 30 Sep
fire promo-expiry **after 11:00 UTC** so nobody gets both the same morning (PLAN: nothing
stacked on those pushes). Going live on 29 Sep leaves only the 30 Sep send to time.

Execute 100450 and 100500 in PGlite first, as in 2.1 (PASS = 0 skipped):
```bash
REQUIRE_SQL_SMOKE=1 PGLITE_MODULE="$SCRATCH/node_modules/@electric-sql/pglite/dist/index.js" \
  npx jest __tests__/lifecycleMigrations.test.ts
```

1. Apply `20260923100400_lifecycle_messages_email_class`. Verify:
   ```sql
   select column_name from information_schema.columns
    where table_schema = 'public' and table_name = 'lifecycle_messages'
      and column_name in ('email_class','provider_message_id','opened_at','clicked_at');   -- 4 rows
   select tgname from pg_trigger where tgname = 'trg_lifecycle_messages_classify';
   select email_class, count(*) from public.lifecycle_messages where channel = 'email' group by 1;  -- no NULL row
   ```
2. Deploy the three functions:
   ```bash
   for f in lifecycle-push lifecycle-unsubscribe resend-webhook; do
     deno check supabase/functions/$f/index.ts || break      # add --unstable on Deno 1.x
     supabase functions deploy $f --project-ref inilmwnucqhxdnznlidt
   done
   ```
3. Apply `20260923100450_lifecycle_activation_real_expense` (numbered 100300 before the
   cross-review: same SQL, new version, so it sorts after 100400).
4. Check (must happen before the promo ends, or no-expense users get the trial pitch from 1 Oct):
   ```sql
   select count(*) filter (where has_expense), count(*) from public.get_lifecycle_cohort(now(), false);
   select count(*) from public.get_lifecycle_cohort(now(), false) c
     join public.profiles p on p.id = c.user_id where p.is_internal;   -- 0
   select public.is_real_expense('expense', 'Food', false), public.is_real_expense('expense', 'Initial Setup', false);  -- t, f
   ```
5. **Resend** (same window): subscribe the webhook to `email.clicked` (plus `email.opened`
   only if you accept the pixel, D9) and turn on click tracking for the sending domain.
   A few days later:
   ```sql
   select count(*) filter (where provider_message_id is not null) as with_id,
          count(*) filter (where clicked_at is not null) as clicked, count(*)
   from public.lifecycle_messages where channel = 'email' and sent_at > now() - interval '3 days';
   ```

Rollback for each: the header of each migration file.

### 3.4 **1 Oct**, after the 30 Sep promo-expiry send: redeploy every other email-gate user
So they get the confirmed-address check and the 7-day cap (rows they write before this are
already classified by the 100400 trigger):
```bash
for f in adhoc-email delete-user finish-signup-email notify-friend-request notify-split-bill-invite \
         promo-announce-email review-ask-email revenuecat-webhook send-account-email splitbill-create \
         tips-announce-email winback-monthly winback-feedback; do
  supabase functions deploy $f --project-ref inilmwnucqhxdnznlidt || break
done
```
`winback-adhoc-7d` is left out on purpose: it is a one-off that has already sent, and it
has no `supabase/config.toml` block, so a plain deploy would switch it to
`verify_jwt = true` and the gateway would reject its cron bearer with 401.
`notify-split-bill-invite` and `splitbill-create` fail `deno check` with type errors that
were already on `599c205c` (unchanged files; see BUILD_SPEC Appendix A.2). They deploy
today with those errors; do not let the check block this loop.

### 3.5 Marketing site (**before 3.3**: it is that step's gate)
Deploy `marketing-site/` (the new `log-today.html` plus the `vercel.json` and `_redirects`
rewrites; **no AASA change**) **from a copy outside git**: the `@gmial.com` author email
makes `vercel --prod` hang silently.
```bash
curl -s -o /dev/null -w '%{http_code}\n' https://stashai.co.uk/log-today       # 200
curl -sS https://stashai.co.uk/log-today | grep -c 'Open Stash'        # >= 1
curl -sS https://stashai.co.uk/.well-known/apple-app-site-association | grep -c log-today   # 0 in this release
```

### 3.6 PostHog internal filter (after 3.2)
```bash
node scripts/posthog/mark-internal.mjs            # dry run (ids = profiles where is_internal; needs SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY)
node scripts/posthog/mark-internal.mjs --apply
node scripts/posthog/setup.mjs --dry-run
node scripts/posthog/setup.mjs
node scripts/posthog/setup.mjs --verify
```
Check that your own usage disappears from the dashboards.

---

## 4. The app

### 4.1 **26 Sep: OTA to runtime 2.2.6** (while `app.json` still says 2.2.6)
Follow `docs/deploy/ota-safety.md` exactly. Gates: step 2.4 has passed, 3.1 (100100) is
applied, and **the W11 simulator checks (step 0 below) have passed on this commit.**

0. **W11 simulator checks** (BUILD_SPEC §6 W11 step 6; §8: "done" means these pass). On a
   spare simulator, never the demo sim and never signing out on a shared one, with Metro's
   cwd confirmed as this tree (`lsof -a -p <metro-pid> -d cwd`). Each needs a new account
   or a sign-in, which writes to the prod database:
   - the new flow with Nothing yet, typed, and a scan (after 2.3 the scan works once;
     before it, "Your free scan has been used. Type it instead.", no paywall)
   - kill and resume on the spend step, and kill on the scan review (the review reopens)
   - Apple or email sign-up auto-saves the plan
   - the reminder step in the quiet state; kill the app on the reminder step and reopen:
     Home, with the 8:30pm reminder scheduled
   - no username form after completion
   - day 0 has no popups and the Home card reads "a day"
   - no connect buttons in Your accounts
   - `stashai:///log-today` routes to the scanner or quick add
   - `/scan-expenses` spinner, lock and `from=log` states
   - quick add: type a merchant, background the app, come back through Face ID: the
     draft is still there
1. Confirm the live store version is still 2.2.6 (pass `&country=`):
   ```bash
   curl -s 'https://itunes.apple.com/lookup?id=6760971684&country=gb' | python3 -c 'import sys,json; print(json.load(sys.stdin)["results"][0]["version"])'
   grep '"version"' app.json    # "2.2.6"
   ```
2. `npm run test:release`
3. `npm run ota:prepare -- --platform ios`. Do **not** source a local `.env`: production
   values come from EAS. It never publishes.
4. Test the candidate on a compatible **release device**:
   - quiet notification permission with no pop-up in onboarding; no Photos or tracking prompt
   - the 8:30pm reminder arrives
   - tapping it from a killed app minutes later opens quick add or the scanner (never a paywall)
   - the reminders-off banner is hidden for the first 72h, so check it on an account more
     than 3 days old: deny notifications in iOS Settings, reopen, and the banner shows
   - cold launch, background/foreground, sign-in/onboarding
5. Publish with the exact `npm run ota:publish -- <dir> "<msg>"` command `ota:prepare` printed.
6. Verify the served update id, channel, runtime and manifest `extra`; check a cold launch
   after the update applies and that a test event reaches Sentry.

### 4.2 **Submit native 2.2.7 by 26–27 Sep** via `/ship`, from the same commit
- Resolve **N1** (tracking declaration) first: `npx jest __tests__/appsflyerNativeGuard.test.ts`
  must pass with `app.json` at 2.2.7.
- Decide **D0** before building.
- The version bump is its own commit, after the OTA.
- ASC "Submit for Review" needs your login ("Add for Review" only creates a draft).
- Confirm with the iTunes lookup above once it is live.
Fresh installs from 1 Oct run the embedded bundle on first launch (§0.1), so without
2.2.7 creator traffic gets today's onboarding.

---

## 5. 1 Oct: watch
JSMCC starts. Watch `onboarding_started` / `onboarding_completed` and `onboarding_step_viewed`
(all with `flow_version = v6_uk_spend`), `onboarding_spends_saved`, `logging_reminder_set`
and `notification_opened` in PostHog (project 156279). The 8:30pm reminder is local, so
its only signal is `notification_opened` with `kind = logging_reminder` (taps, not logs).

From 48h after the lifecycle deploy, read each lifecycle message's effect with
`scripts/metrics/lifecycle_message_effect.sql` through MCP `execute_sql` (`{{SINCE}}` =
the deploy date): sent, opened, clicked, and how many recipients logged a real expense
within 48 hours, by touch, channel and market (PLAN Phase 3's done-when).

---

## 6. Backlog email (W10): 8 Oct dry run, 9 Oct send (D7)
Needs 100200, 100450 and `20260923100500_no_expense_backlog_cohort` applied, and
adhoc-email redeployed with the `no_expense_backlog` campaign (step 3.4).
1. Apply `20260923100500_no_expense_backlog_cohort`. Verify:
   `select count(*) from public.get_no_expense_backlog(now());`. Do not compare it with a
   fixed number: the same rule read live gave 220 on 23 Sep (before `is_internal`), and it
   grows daily as accounts pass 18 days and shrinks as people log. Use today's count.
2. **8 Oct:** run `scripts/lifecycle/no-expense-backlog.sql` as-is (`dry_run` true), one
   statement at a time. Step 0 prints the per-chunk counts: each must be 100 or fewer
   (split a range at its midpoint if not). Review each response's `would_send`,
   `would_be_capped` (another marketing email inside the 7-day cap; the 1 Oct win-back's
   cap lifts on 8 Oct around 10:00 UTC, so it should be empty by 9 Oct), `opted_out`,
   `unconfirmed`, `suppressed` and `sample_copy`.
3. **9 Oct, gate:** the email says "Update the app", so 2.2.7 must be live first:
   ```bash
   curl -s 'https://itunes.apple.com/lookup?id=6760971684&country=gb' | python3 -c 'import sys,json; print(json.load(sys.stdin)["results"][0]["version"])'   # 2.2.7 or later
   ```
   Anything older (2.2.7 still in review): hold the send.
4. **9 Oct:** change `'dry_run', true` to `'dry_run', false` in each chunk and run the
   chunks in order, reading each `net._http_response` before the next.
5. Verify:
   ```sql
   select count(*) from public.lifecycle_messages where touch_key = 'adhoc:no_expense_backlog:2026-10';
   ```
   The file's last query lists who in the backlog was not sent; re-running a chunk retries
   them (`once = true`, so nobody gets it twice).

---

## 7. 13 Oct: the week-1 number
Run `scripts/metrics/uk_activation_week1.sql` through MCP `execute_sql`, both statements,
with `{{SINCE}}` replaced. Compare against the 23 Sep baseline in its header: UK 26
sign-ups / 1 with 2+ days = 3.8% (all markets 251 / 5 / 3). Then
`scripts/metrics/lifecycle_message_effect.sql` for which messages were followed by a log
(the backlog email's row is `adhoc:no_expense_backlog:2026-10`).

---

## 8. When 2.2.7 is the minimum build
- Add `"/log-today", "/log-today/*"` to the AASA file and redeploy the site, so email links
  open the app directly.
- In the same change, point `email_d14_winback` at `/log-today` too (`EMAIL_CTA_PATHS` in
  `supabase/functions/lifecycle-push/index.ts`) and redeploy lifecycle-push. Until then it
  links to the site home: its audience reaches back to accounts on 2.2.5, whose binary has
  no `log-today` route and shows "This screen doesn't exist." for it.
- Raise `min_supported_ios_build` in `public.app_config` (see
  `docs/deploy/reach-repair-2026-09-21.md` §6).

---

## Owed, not done in the build
- **W11 sim checks** were not run by the build agents (each needs a new account or a
  sign-in on a simulator that writes to the prod database). They are now step 4.1.0, a
  gate on the OTA.
- The release-device checks in W4 and W7 (step 4.1).
- `analyze-bank-statement` still keys its IP rate limit on the raw first `x-forwarded-for`
  hop (pre-existing; this runbook does not deploy it). gemini-proxy now uses
  `_shared/clientIp.ts` (hashed, forgery-resistant); move analyze-bank-statement to it the
  next time it ships.
- Not built on purpose: the Phase 4 Home redesign, skipping the reminder on days already
  logged, a server kill switch on `*-auth-url`, renaming Profile "Connected accounts",
  Atlas chat coach marks, `?src=` and university links (D6, Appendix B), Android.
