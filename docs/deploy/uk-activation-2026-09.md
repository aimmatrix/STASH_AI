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
  `verify_jwt = false` for every function touched here is pinned in `supabase/config.toml`.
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
| **N1 (ship blocker)** | D16 removed the tracking (ATT) prompt, but the native config still declares tracking: `app.json` privacy manifest `NSPrivacyTracking: true` + the AppsFlyer `NSPrivacyTrackingDomains`, `NSUserTrackingUsageDescription`, and the `expo-tracking-transparency` plugin in `app.config.js`. On iOS 17+, requests to declared tracking domains are blocked unless ATT was granted, so AppsFlyer attribution from new installs is expected to stop (existing 2.2.6 binaries included, once the OTA lands). Declaring tracking and never asking is also a common App Review rejection. Choose: **(a)** stop declaring tracking in 2.2.7 (remove `NSPrivacyTracking`/`NSPrivacyTrackingDomains`, the usage string and the plugin, and update the App Store privacy answers), or **(b)** undo D16 (one line in `lib/appsflyer.ts`, see its header). `__tests__/appsflyerNativeGuard.test.ts` fails as soon as `app.json` says 2.2.7 until one is done. | (neither) | step 4.2 |
| N2 | Plan accounts see the runway card and widget tip under the plan card (two numbers on Home). W5 kept them (Phase 4 "one number" is out of scope). | both shown | Home |
| N3 | A free account's quick add still shows the **receipt** scan card, which opens the paywall (receipt scanning stays Pro), next to the free bank-app screenshot scan. Keep or remove? | kept | quick add |
| N4 | Sign off the W4 reminder departures and W6's "Bank sync ends {date}" note (BUILD_SPEC Appendix A.2) | built | reminders, Your accounts |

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
Then POST one screenshot (`PROBE_IMG` = a real bank-app screenshot; without it a 1x1 PNG
is sent, which must still return 200 with no rows and is refunded):
```bash
if [ -n "$PROBE_IMG" ]; then IMG_B64=$(base64 < "$PROBE_IMG" | tr -d '\n'); MIME=$(file -b --mime-type "$PROBE_IMG");
else IMG_B64='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg=='; MIME=image/png; fi
printf '{"action":"scan_transactions","payload":{"images":[{"data":"%s","mimeType":"%s"}],"currencyCode":"GBP","todayISO":"%s"}}' \
  "$IMG_B64" "$MIME" "$(date +%F)" > /tmp/stash-scan-probe.json
curl -sS -o /tmp/stash-scan-probe.out -w 'HTTP %{http_code}\n' -X POST \
  "$SUPABASE_URL/functions/v1/gemini-proxy" \
  -H "Authorization: Bearer $TOKEN" -H "apikey: $ANON_KEY" -H 'Content-Type: application/json' \
  --data-binary @/tmp/stash-scan-probe.json
head -c 600 /tmp/stash-scan-probe.out; echo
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
- Delete the probe user afterwards (dashboard → Authentication → Users).

### 2.5 On a spare simulator (never the demo sim; never sign out on it)
Confirm Metro serves this tree first: `lsof -a -p <metro-pid> -d cwd`. A fresh
onboarding scan works; a second attempt says "Your free scan has been used. Type it
instead." with no paywall.

Rollback: redeploy the previous gemini-proxy first, then the DROPs in the migration header.

---

## 3. Profile columns, internal flag, lifecycle (W4, W8, W10)

### 3.1 Apply `20260923100100_profiles_notification_state` (any time)
```sql
select column_name, data_type from information_schema.columns
 where table_schema = 'public' and table_name = 'profiles'
   and column_name in ('notification_state','notification_state_at','logging_reminder_minutes');  -- 3 rows
select column_name, privilege_type from information_schema.column_privileges
 where table_schema = 'public' and table_name = 'profiles' and grantee = 'authenticated'
   and column_name in ('notification_state','notification_state_at','logging_reminder_minutes');  -- 3 x UPDATE
```
The client swallows "column does not exist" until this is applied, so order against the
OTA does not matter.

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
Order matters. Applying 100300 under the old lifecycle-push fires `d2_no_aha` and
`email_d1_setup` at almost every new user.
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
3. Apply `20260923100300_lifecycle_activation_real_expense`.
4. Check (must happen before the promo ends, or no-expense users get the trial pitch from 1 Oct):
   ```sql
   select count(*) filter (where has_expense), count(*) from public.get_lifecycle_cohort(now(), false);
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
         tips-announce-email winback-monthly winback-adhoc-7d winback-feedback; do
  supabase functions deploy $f --project-ref inilmwnucqhxdnznlidt || break
done
```
`notify-split-bill-invite` and `splitbill-create` fail `deno check` with type errors that
were already on `599c205c` (unchanged files; see BUILD_SPEC Appendix A.2). They deploy
today with those errors; do not let the check block this loop.

### 3.5 Marketing site (same window)
Deploy `marketing-site/` (the new `log-today.html` plus the `vercel.json` and `_redirects`
rewrites; **no AASA change**) **from a copy outside git**: the `@gmial.com` author email
makes `vercel --prod` hang silently.
```bash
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
Follow `docs/deploy/ota-safety.md` exactly. Gate: step 2.4 has passed.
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
   - declining the full prompt after quiet permission shows the reminders-off banner from day 3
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
JSMCC starts. Watch `onboarding_step_viewed` (flow `v6_uk_spend`), `onboarding_spends_saved`,
`logging_reminder_set` and `notification_opened` in PostHog (project 156279).

---

## 6. Backlog email (W10): 8 Oct dry run, 9 Oct send (D7)
Needs 100200, 100300 and `20260923100500_no_expense_backlog_cohort` applied, and
adhoc-email redeployed with the `no_expense_backlog` campaign (step 3.4).
1. Apply `20260923100500_no_expense_backlog_cohort`. Verify:
   `select count(*) from public.get_no_expense_backlog(now());` (about 205 on 23 Sep, fewer as people log).
2. **8 Oct:** run `scripts/lifecycle/no-expense-backlog.sql` as-is (`dry_run` true), one
   statement at a time. Step 0 prints the per-chunk counts: each must be 100 or fewer
   (split a range at its midpoint if not). Review each response's `would_send`,
   `unconfirmed`, `suppressed` and `sample_copy` (about 197 expected in total).
3. **9 Oct:** change `'dry_run', true` to `'dry_run', false` in each chunk and run the
   chunks in order, reading each `net._http_response` before the next.
4. Verify:
   ```sql
   select count(*) from public.lifecycle_messages where touch_key = 'adhoc:no_expense_backlog:2026-10';
   ```
   The file's last query lists who in the backlog was not sent; re-running a chunk retries
   them (`once = true`, so nobody gets it twice).

---

## 7. 13 Oct: the week-1 number
Run `scripts/metrics/uk_activation_week1.sql` through MCP `execute_sql`, both statements,
with `{{SINCE}}` replaced. Compare against the 23 Sep baseline in its header: UK 26
sign-ups / 1 with 2+ days = 3.8% (all markets 251 / 5 / 3).

---

## 8. When 2.2.7 is the minimum build
- Add `"/log-today", "/log-today/*"` to the AASA file and redeploy the site, so email links
  open the app directly.
- Raise `min_supported_ios_build` in `public.app_config` (see
  `docs/deploy/reach-repair-2026-09-21.md` §6).

---

## Owed, not done in the build
- **W11 sim checks (BUILD_SPEC §6 W11 step 6)** were not run by the build agent: every one
  of them needs a new account or a sign-in on a simulator that writes to the prod database.
  On a spare sim, with Metro's cwd confirmed as this tree:
  - the new flow with Nothing yet, typed, and scan (before the gemini-proxy deploy the scan
    shows "Your free scan has been used. Type it instead.", no paywall)
  - kill and resume on the spend step
  - Apple or email sign-up auto-saves the plan
  - the reminder step in the quiet state
  - no username form after completion
  - day 0 has no popups and the Home card reads "a day"
  - no connect buttons in Your accounts
  - `stashai:///log-today` routes to the scanner or quick add
  - `/scan-expenses` spinner, lock and `from=log` states
- The release-device checks in W4 and W7 (step 4.1).
- Not built on purpose: the Phase 4 Home redesign, skipping the reminder on days already
  logged, a server kill switch on `*-auth-url`, renaming Profile "Connected accounts",
  Atlas chat coach marks, `?src=` and university links (D6, Appendix B), Android.
