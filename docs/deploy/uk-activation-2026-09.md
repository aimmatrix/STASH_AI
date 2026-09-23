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
| **N1 (ship blocker for 2.2.7)** | D16 is decided: no tracking (ATT) prompt. As built, the prompt follows the **binary**: the app asks only on a binary at or below `LAST_TRACKING_DECLARED_NATIVE_VERSION` (`2.2.6`, `lib/appsflyer.ts`), whose native config declares tracking (on iOS 17+ requests to declared tracking domains are blocked unless ATT was granted, so the OTA to 2.2.6 keeps asking; those installs already answered at first launch, so no new pop-up). From 2.2.7 the app never asks, so **2.2.7 must stop declaring tracking**: the exact removals are in step 4.2. Asking without `NSUserTrackingUsageDescription` crashes iOS, which is why no build past 2.2.6 calls the ATT API. `__tests__/appsflyerNativeGuard.test.ts` fails as soon as `app.json` says 2.2.7 until all four removals are done. | removal built for 2.2.7 | step 4.2 |
| N2 | Plan accounts see the runway card and widget tip under the plan card (two numbers on Home). W5 kept them (Phase 4 "one number" is out of scope). | both shown | Home |
| N3 | A free account's quick add still shows the **receipt** scan card, which opens the paywall (receipt scanning stays Pro), next to the free bank-app screenshot scan. Keep or remove? | kept | quick add |
| N4 | Sign off the W4 reminder departures and W6's "Bank sync ends {date}" note (BUILD_SPEC Appendix A.2) | built | reminders, Your accounts |
| **D6 (before 1 Oct)** | Per-university / per-society source links (PLAN 0.6 `?src=`), for campus sharing from about 1 Oct. Not built: AppsFlyer OneLink matching without tracking is untested (Appendix B). As built, every campus sign-up counts as `organic`, so "double down on the sources whose students log" cannot be done per university. **Fallback with no new tech:** issue one creator code per university or society through the existing creator-code path (the save screen's `CreatorPromoCard` already records `acquisition_source` / `acquisition_ref`), named so the university is readable (e.g. `UCL1`), and read them from `creator_promo_redemptions`. | not built | campus sharing, step 7 |
| N5 | An existing account with a real session that never finished onboarding (28 pre-18 May accounts with no username, plus the "trapped" class) spends its one lifetime free scan on the onboarding spend step, so after onboarding the scanner is locked for it. Choose: **(a)** accept (built), or **(b)** a server-side onboarding allowance for accounts with `has_completed_onboarding = false` (a change to `consume_free_scan` before 100000 is applied). | (a) | the spend step |
| N6 | Per-IP ceiling on free scans (anonymous and real, non-Pro), keyed on a salted hash of the Cloudflare client IP (an IPv6 address counts as its /64, what one subscriber is given): **6 a minute and 120 an hour** per IP (was 40 an hour, anonymous only). It is checked **after** the free-scan allowance, so only a scan that is actually allowed uses the IP budget (a spent account's 402s cannot lock out everyone else behind a campus or carrier NAT), and a scan over the limit is refunded. The minute limit holds a script minting accounts to a trickle. Change the two numbers in `gemini-proxy` (`ai:scan:free-ip:*`) before step 2.3 if you want others. A 429 shows "Scanning is busy right now. Type it instead, or try again later." Optional secret `RATE_LIMIT_IP_SALT` (else derived from the service key). Not built: a global daily cap on free scans, or CAPTCHA on anonymous sign-ins (a Supabase Auth setting). | 6/min, 120/h | step 2.3 |

### 0.2 Merge the branch into main
The branch forked from `599c205c` and has `main` merged in up to `6ce968b6` (the
app-switcher privacy cover, 23 Sep; the vault changes are reconciled with it and gated on
the merged tree). It also has `origin/main` merged in up to `33ea5550` (AI brain v2,
23 Sep, merge `e3119318`; the overlaps are listed in that commit's message). So `main`
becomes a descendant of `origin/main` too. If the local `main` has not moved since, the
merge is a fast-forward.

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
Commit (or stash) that WIP in the main checkout first. The checkout also has an
**untracked** `docs/audits/posthog-deep-audit-2026-09-22/` folder that this branch commits
(byte-identical to the branch copy on 23 Sep). `git stash` without `-u` leaves untracked
files where they are, and the merge then stops with "untracked working tree files would be
overwritten". Move that one folder out of the way first (for example
`mv docs/audits/posthog-deep-audit-2026-09-22 /tmp/`), rather than a blanket
`git stash -u`, which could take another session's work in that checkout with it. Then
merge, then run the full gate from BUILD_SPEC §8 on the merged tree before any deploy or OTA.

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

### 2.3 Deploy the merged gemini-proxy (it replaces live v164, AI brain v2)
Decide N6 (the per-IP numbers) first.

**Live is v164, the AI brain v2 proxy.** It was deployed on 23 Sep 21:51 UTC from
`origin/main` `33ea5550`. On 23 Sep the downloaded source matched that commit's
`gemini-proxy/index.ts`, the 38 files it imports and `gemini-proxy/deno.json`
(40 files), byte for byte; re-checked 24 Sep. This deploy
**replaces v164**. So it must come from the **merged** tree: v164 plus W9 only (the
free-scan gate, `_shared/clientIp.ts`, and the Atlas knowledge lines, which now live
in `_shared/atlasPrompt.ts` behind `OPEN_BANKING_ENABLED`). A proxy from a tree without
AI brain v2 would silently roll Atlas, Solon, the Whisper and `simulate` back to the
old brain.

Before deploying, from the checkout you deploy from:
```bash
git merge-base --is-ancestor 33ea5550 HEAD && echo "AI brain v2 is in this tree"   # must print
supabase functions list --project-ref inilmwnucqhxdnznlidt | grep gemini-proxy      # expect VERSION 164
```
If live is past 164, someone deployed after this runbook was written. Download that
version (`supabase functions download gemini-proxy --use-api --workdir <scratch dir>`)
and diff it against this tree. Deploy only when every change in it is also here.

```bash
deno check --unstable supabase/functions/gemini-proxy/index.ts
supabase functions deploy gemini-proxy --project-ref inilmwnucqhxdnznlidt --use-api
```

**After the deploy, check both halves:**
1. W9: the anonymous scan probe in 2.4 (the hard gate).
2. v164's AI brain v2 behaviour, per `docs/deploy/ai-brain-v2-2026-09-23.md` §"Post-deploy
   checks". Run both `ai_calls` queries: `gemini-3.8-flash` on `atlas_chat`,
   `gemini-3.5-flash-lite` on `chat`, rare `fallback_used`, `parse_ok` nearly always
   true, and `claim_rewritten` whenever `claim_flag` fires with no card. Then run its
   three-message manual Atlas smoke test (the affordability verdict, the "3.5k on bolt"
   log card, the short "Hi"). Also ask Atlas "can I connect my bank account?". The
   answer must say bank linking is not available and name +, Scan or a statement
   import. It must never name TrueLayer or a "Connect a bank" button.
   `node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON scripts/ai-eval/run.mjs --dry-run`
   is free (no model calls). A live eval run costs money and is optional here.

If either half fails, roll back as in 2.5.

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
one row; see the migration header for why each column). **A demote alone does not hold:**
the promo top-up cron `promo-all-pro-topup-aug2026` runs every 10 minutes and its UPDATE
matches exactly a row with `referral_pro_until` null and `is_pro` false, so it makes the
row Pro again within 10 minutes. Pause the top-up for the check, and re-enable it as soon
as the free-path checks are done (this step, 2.5 and 4.1). New sign-ups are still made Pro
while it is paused (the `trg_promo_grant_on_signup` trigger); what waits is the top-up of
an existing row that loses its promo in the meantime, so keep the pause short.
```sql
-- 1. pause the promo top-up
select cron.alter_job((select jobid from cron.job where jobname = 'promo-all-pro-topup-aug2026'), active := false);
select jobname, active from cron.job where jobname = 'promo-all-pro-topup-aug2026';   -- false
-- 2. demote the probe
update public.profiles
   set referral_pro_until = null, is_pro = false,
       subscription_current_period_end = now() - interval '1 minute'
 where id = '<PROBE_UID>';
select is_pro, referral_pro_until from public.profiles where id = '<PROBE_UID>';  -- false, null
```
Re-enable the top-up when the free-path checks are over (never leave it paused overnight):
```sql
select cron.alter_job((select jobid from cron.job where jobname = 'promo-all-pro-topup-aug2026'), active := true);
select jobname, active from cron.job where jobname = 'promo-all-pro-topup-aug2026';   -- true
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
  -- real screenshot: used = 1, reset_at null. 1x1 PNG: used = 0.
  ```
  No row = the Pro path ran: the top-up re-promoted the probe (it was not paused, or it
  ran between the demote and the pause) or the demote never landed. Confirm the top-up
  shows `active = false`, re-run the demote, check `is_pro` is false, and POST again.
- Clean up: `rm -rf "$PROBE_DIR"; unset TOKEN SESSION PROBE_DIR`, then delete the probe user
  (dashboard → Authentication → Users). Re-enable the top-up (above) unless you go straight
  on to 2.5.

### 2.5 On a spare simulator (never the demo sim; never sign out on it)
Confirm Metro serves this tree first: `lsof -a -p <metro-pid> -d cwd`.
**Before 1 Oct the all-Pro promo makes every new account Pro, the anonymous onboarding
session included**, so without a demote every check below runs the Pro path and the scan
always works. To see the free path, **pause the promo top-up first (2.4)**, or it makes a
demoted row Pro again within 10 minutes, part-way through these checks. Then demote the
test accounts (prod writes on throwaway rows only; the same SQL as 2.4):
```sql
select jobname, active from cron.job where jobname = 'promo-all-pro-topup-aug2026';   -- false (paused)
-- the anonymous onboarding session (newest first; pick the one this sim just made)
select id, created_at from auth.users where is_anonymous order by created_at desc limit 3;
update public.profiles
   set referral_pro_until = null, is_pro = false,
       subscription_current_period_end = now() - interval '1 minute'
 where id in ('<ANON_ID>', '<TEST_ACCOUNT_ID>');
-- re-run right before each free-path check: false, null for both
select id, is_pro, referral_pro_until from public.profiles where id in ('<ANON_ID>', '<TEST_ACCOUNT_ID>');
```
Demote the anonymous id as soon as it exists (right after tapping Scan on the spend step
the first time, then scan again), and the real test account right after sign-up. If a
check shows the Pro path (the scan keeps working, no lock card), look at `is_pro` first:
true means the top-up ran; pause it, demote again and redo that check. Re-enable the
top-up (2.4) as soon as the free-path checks here and in 4.1 are done.
Expected once demoted: the onboarding scan works once; a second attempt says "Your free
scan has been used. Type it instead." with no paywall. Without a demote (Pro): the scan
always works and there is no "used" message. After 1 Oct a new account is not Pro, so
repeat this once on a fresh account then, before creator traffic, with no demote.

Rollback: redeploy the previous gemini-proxy first, then the DROPs in the migration header.
The previous gemini-proxy is **v164 = `origin/main` `33ea5550`**, not anything older.
Deploy it with `--use-api` from a separate worktree at that commit. That keeps AI brain
v2 live. Under v164 `scan_transactions` is Pro-only again: every free scan gets a 402. So
the app's free-scan offer fails until the merged proxy is back.

---

## 3. Profile columns, internal flag, lifecycle (W4, W8, W10)

### 3.1 Apply `20260923100100_profiles_notification_state` (before the 26 Sep OTA)
```sql
select column_name, data_type from information_schema.columns
 where table_schema = 'public' and table_name = 'profiles'
   and column_name in ('notification_state','notification_state_at','logging_reminder_minutes');  -- 3 rows
select column_name, privilege_type from information_schema.column_privileges
 where table_schema = 'public' and table_name = 'profiles' and grantee = 'authenticated'
   and privilege_type = 'UPDATE'
   and column_name in ('notification_state','notification_state_at','logging_reminder_minutes');  -- 3 rows
-- (without the privilege_type filter it also lists the table-level SELECT and INSERT
--  grants for each column, about 9 rows; that is not a failure)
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
`email_d1_setup` at almost every new user, and the new lifecycle-push needs 100450's
`has_expense` column. 100100 (3.1) and 100200 (3.2) must already be applied: the new cohort
reads `profiles.notification_state` (a device that said "Don't Allow" is not a push user)
and leaves out `is_internal` accounts; without them the CREATE in 100450 fails.

**The lifecycle cron is paused for this whole step** (it runs every hour and has no
preview of its own), and only re-enabled after you have read the dry-run list in step 5
(PLAN: "Emails and pushes: a dry-run list first. You fire them.").

**`email_d3_no_log` links to `/log-today` only for accounts created on or after
`LOG_TODAY_ROUTE_SIGNUPS_FROM`** (`supabase/functions/_shared/lifecycleTouches.ts`,
set to `2026-09-28T00:00:00Z` = the 26 Sep OTA plus two days); older accounts get the
site home, because their app may not have the route yet and the touch goes out once. If
the OTA (4.1) was published on another day, change that constant to the publish date plus
two days before deploying lifecycle-push below.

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

0. Pause the lifecycle cron and check it took:
   ```sql
   select cron.alter_job((select jobid from cron.job where jobname = 'lifecycle-push'), active := false);
   select jobname, active from cron.job where jobname = 'lifecycle-push';   -- false
   ```
1. Apply `20260923100400_lifecycle_messages_email_class`. Verify:
   ```sql
   select column_name from information_schema.columns
    where table_schema = 'public' and table_name = 'lifecycle_messages'
      and column_name in ('email_class','provider_message_id','opened_at','clicked_at');   -- 4 rows
   select tgname from pg_trigger where tgname = 'trg_lifecycle_messages_classify';
   select email_class, count(*) from public.lifecycle_messages where channel = 'email' group by 1;  -- no NULL row
   ```
2. Deploy the three functions. Note the live versions first; the loop stops at the first
   failed check **or** failed deploy:
   ```bash
   supabase functions list --project-ref inilmwnucqhxdnznlidt | grep -E 'lifecycle-push|lifecycle-unsubscribe|resend-webhook'   # note each VERSION
   for f in lifecycle-push lifecycle-unsubscribe resend-webhook; do
     deno check supabase/functions/$f/index.ts \
       && supabase functions deploy $f --project-ref inilmwnucqhxdnznlidt \
       || { echo "STOPPED at $f: fix it before step 3"; break; }      # deno check: add --unstable on Deno 1.x
   done
   supabase functions list --project-ref inilmwnucqhxdnznlidt | grep -E 'lifecycle-push|lifecycle-unsubscribe|resend-webhook'   # each VERSION up by one, UPDATED_AT now
   ```
   **Then prove the new lifecycle-push is the one answering, before 100450 goes on.** Run
   the step 5 preview now (the `net.http_post` and the first select). The new code reads
   `has_expense` fail-closed, so before 100450 it previews with the expense touches off.
   The response must carry `"dry_run": true`:
   ```sql
   select status_code, content::jsonb ->> 'dry_run' as dry_run from net._http_response where id = <request_id>;   -- 200, true
   ```
   No `dry_run` means the OLD function answered: it ignores the body, so that was a real
   run. With 100450 not yet applied it is the same run the paused hourly cron would have
   made (old code, old cohort), so nothing extra went out. **Stop there**: redeploy until
   this preview shows `true`. Under the old function, 100450 fires `d2_no_aha` and
   `email_d1_setup` at almost every new user.
3. Only after that `dry_run = true`: apply `20260923100450_lifecycle_activation_real_expense`
   (numbered 100300 before the cross-review: same SQL, new version, so it sorts after 100400).
4. Check (must happen before the promo ends, or no-expense users get the trial pitch from 1 Oct):
   ```sql
   select count(*) filter (where has_expense), count(*) from public.get_lifecycle_cohort(now(), false);
   select count(*) from public.get_lifecycle_cohort(now(), false) c
     join public.profiles p on p.id = c.user_id where p.is_internal;   -- 0
   select public.is_real_expense('expense', 'Food', false), public.is_real_expense('expense', 'Initial Setup', false);  -- t, f
   ```
5. **Preview, then fire.** Ask the new lifecycle-push for its dry run: the ids and touches
   that are due, with nothing claimed, sent or pruned (`utc_hour` 9 previews the morning
   slot `d1_log` uses; emails do not depend on the hour):
   ```sql
   select net.http_post(
     url := 'https://inilmwnucqhxdnznlidt.supabase.co/functions/v1/lifecycle-push',
     headers := jsonb_build_object('Content-Type','application/json','Authorization', public.cron_bearer('lifecycle-push')),
     body := jsonb_build_object('dry_run', true, 'utc_hour', 9),
     timeout_milliseconds := 120000) as request_id;
   -- then, by that request_id (re-run until the row exists). dry_run must be true: null
   -- means a real run answered (see step 2); stop and leave the cron paused.
   select status_code, content::jsonb ->> 'dry_run' as dry_run, content::jsonb -> 'cohort' as cohort,
          content::jsonb -> 'errors' as errors
     from net._http_response where id = <request_id>;
   select d->>'channel' as channel, d->>'touch' as touch, count(*)
     from net._http_response r, jsonb_array_elements((r.content::jsonb) -> 'due') d
    where r.id = <request_id> group by 1, 2 order by 1, 2;
   select d->>'user_id' as user_id, d->>'channel' as channel, d->>'touch' as touch
     from net._http_response r, jsonb_array_elements((r.content::jsonb) -> 'due') d
    where r.id = <request_id> order by 2, 3, 1;
   ```
   An email in the list still goes through the send gate (7-day cap, consent,
   suppression), so the real run can send fewer. When the list is what you expect,
   re-enable the cron; its next top of the hour sends it (pushes only in their hours):
   ```sql
   select cron.alter_job((select jobid from cron.job where jobname = 'lifecycle-push'), active := true);
   select jobname, active from cron.job where jobname = 'lifecycle-push';   -- true
   ```
   To hold instead, leave it paused: nothing is claimed, so nothing is lost.
6. **Resend** (same window): subscribe the webhook to `email.clicked` (plus `email.opened`
   only if you accept the pixel, D9) and turn on click tracking for the sending domain.
   A few days later:
   ```sql
   select count(*) filter (where provider_message_id is not null) as with_id,
          count(*) filter (where clicked_at is not null) as clicked, count(*)
   from public.lifecycle_messages where channel = 'email' and sent_at > now() - interval '3 days';
   ```

Rollback for each: the header of each migration file.

### 3.4 **1 Oct, after 10:30 UTC**: redeploy every other email-gate user
So they get the confirmed-address check and the 7-day cap (rows they write before this are
already classified by the 100400 trigger).

**Timing, pinned:** start this loop after 10:30 UTC on 1 Oct, once cron job
`winback-monthly` (`0 10 1 * *`) has run and its response is in
(`select status_code from net._http_response where created > '2026-10-01 10:00+00' order by created limit 5;`
or the function logs). The 1 Oct win-back then goes out under the gate that is live today
(no 7-day cap, so people who got the 28/30 Sep promo-expiry email still get it), and the
100400 trigger classifies its rows `marketing` either way. That is what D7 assumes: the
cap from the 1 Oct win-back lifts about 10:00 UTC on 8 Oct, so the 9 Oct backlog send is
not capped. If you would rather the cap and the confirmed-address check apply to the
win-back itself, redeploy `winback-monthly` alone before 09:30 UTC instead: then anyone
mailed on 30 Sep is skipped as `capped` on 1 Oct (D7's date does not change).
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
   or a sign-in, which writes to the prod database. **Before 1 Oct every new account (and
   the anonymous onboarding session) is Pro through the promo**, so the free path only
   shows after the demote in step 2.5, **with the promo top-up paused (2.4)** for as long
   as these checks run (it re-promotes a demoted row within 10 minutes). Run the
   free-path checks on a demoted account, confirm `is_pro = false` (2.5's select) before
   each one, and re-enable the top-up when they are done:
   - the new flow with Nothing yet, typed, and a scan. Not demoted (Pro): the scan always
     works. Demoted: after 2.3 the scan works once, then "Your free scan has been used.
     Type it instead."; before 2.3 that message at once. Never a paywall.
   - demoted, after the free scan is used: the lock card on `/scan-expenses`, no scan cards
     in quick add but the "Screenshot it with Pro" link, and a reminder tap opening quick add
   - kill and resume on the spend step, and kill on the scan review (the review reopens)
   - Apple or email sign-up auto-saves the plan
   - the reminder step in the quiet state; kill the app on the reminder step and reopen:
     Home, with the 8:30pm reminder scheduled
   - no username form after completion; then Profile → Referrals → invite on that account
     (no username yet): the "Pick a username" sheet opens, and saving goes straight on to
     the share sheet (closing it shares nothing, with no dead-end alert)
   - with Face ID enrolled on the sim (Features → Face ID → Enrolled): no "Unlock Stash AI"
     prompt or lock card from sign-up through the reminder step and Home, and none after
     background → foreground in the first 72h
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
   - tapping it from a killed app minutes later opens the scanner while the account is Pro
     (every new account before 1 Oct) or has its free scan, and quick add once a demoted
     account (2.5) has used it; never a paywall. For the demoted case, pause the top-up
     (2.4) and set the reminder a few minutes ahead (Profile → Notifications → Daily
     logging reminder) instead of waiting for 8:30pm, so the pause stays short; confirm
     `is_pro = false` just before the tap, and re-enable the top-up afterwards
   - the reminders-off banner is hidden for the first 72h, so check it on an account more
     than 3 days old: deny notifications in iOS Settings, reopen, and the banner shows
   - cold launch, background/foreground, sign-in/onboarding
5. Publish with the exact `npm run ota:publish -- <dir> "<msg>"` command `ota:prepare` printed.
6. Verify the served update id, channel, runtime and manifest `extra`; check a cold launch
   after the update applies and that a test event reaches Sentry.

### 4.2 **Submit native 2.2.7 by 26–27 Sep** via `/ship`, from the same commit
- **Stop declaring tracking (N1, D16).** 2.2.7 never shows the tracking prompt
  (`binaryDeclaresTracking` in `lib/appsflyer.ts` is false past 2.2.6), so in the same
  commit as the version bump remove exactly these four:
  1. `app.json` → `expo.ios.infoPlist.NSUserTrackingUsageDescription` (delete the key).
  2. `app.json` → `expo.ios.privacyManifests.NSPrivacyTracking`: set it to `false`.
  3. `app.json` → `expo.ios.privacyManifests.NSPrivacyTrackingDomains`
     (`["appsflyer.com", "appsflyersdk.com"]`): delete the key.
  4. `app.config.js` → the `'expo-tracking-transparency'` entry in `plugins` (and its
     comment). Leaving the plugin in writes a default usage string back into Info.plist.
  Leave `LAST_TRACKING_DECLARED_NATIVE_VERSION` at `'2.2.6'` and leave
  `NSPrivacyCollectedDataTypes` alone (every entry already says `Tracking: false`). The
  `expo-tracking-transparency` npm package can stay: nothing past 2.2.6 calls it, and a
  guard test fails if anything else starts to. Then update the App Store privacy answers:
  no data is used to track you. Gate: `npx jest __tests__/appsflyerNativeGuard.test.ts`
  passes with `app.json` at 2.2.7 (it fails until all four are gone). On the release
  device: no tracking prompt, and the install reaches AppsFlyer (its dashboard, or the
  `[AppsFlyer]` start log in a debug build).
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
Split the onboarding funnel by the `market_device` event property (a super property set
from the device's timezone and region at launch, so it is on pre-sign-up events too; the
person property `market` only exists after a real sign-up). "Which screen people quit
on" = `onboarding_step_viewed` by `step`, filtered to `market_device = uk` and
`flow_version = v6_uk_spend`. Source: person property `acquisition_source` (`creator`, or
`referral` set once on a granted referral; none = organic).

Phase 2's "a reminder scheduled for 70% or more of new sign-ups": run
`scripts/metrics/reminder_setup.sql` (`{{SINCE}}` = the OTA date) for the share with a
reminder and the notification permission mix, by market and sign-up day.

From 48h after the lifecycle deploy, read each lifecycle message's effect with
`scripts/metrics/lifecycle_message_effect.sql` through MCP `execute_sql` (`{{SINCE}}` =
the deploy date): sent, opened, clicked, and how many recipients logged a real expense
within 48 hours, by touch, channel and market (PLAN Phase 3's done-when). Push "opens"
are taps and live only in PostHog: read `lifecycle_push_tapped` broken down by `touch`
next to it.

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
   `unconfirmed`, `suppressed` and `sample_copy`. Every chunk's `net.http_post` returns a
   `request_id`; read that chunk's response with `where id = <request_id>` (the file has
   the query), never the newest row: other pg_net cron jobs write to the same table all
   hour. `would_send` lists ids and greetings only, no addresses.
3. **9 Oct, gate:** the email says "Update the app", so 2.2.7 must be live first:
   ```bash
   curl -s 'https://itunes.apple.com/lookup?id=6760971684&country=gb' | python3 -c 'import sys,json; print(json.load(sys.stdin)["results"][0]["version"])'   # 2.2.7 or later
   ```
   Anything older (2.2.7 still in review): hold the send.
4. **9 Oct:** change `'dry_run', true` to `'dry_run', false` in each chunk and run the
   chunks in order, reading each chunk's response by its `request_id` before the next.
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
  `supabase/functions/_shared/lifecycleTouches.ts`), set `LOG_TODAY_ROUTE_SIGNUPS_FROM`
  there to `1970-01-01T00:00:00Z` (every supported build now has the route), and redeploy
  lifecycle-push. Until then it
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
- **Anonymous onboarding users are never deleted.** Tapping Scan on the spend step mints an
  anonymous auth user; sign-up signs it out rather than converting it, so it stays behind
  with its profile row and free-scan and rate-limit rows (5 live on 23 Sep). The app no
  longer creates a RevenueCat customer, a last-active stamp or a timezone write for it.
  A retention job (service role: delete `auth.users` where `is_anonymous` and older than
  N days; `profiles` and `free_action_usage` rows cascade, `ai_calls` rows keep a null
  user, read-only check 23 Sep) is your call on N and is not built.
- Not built on purpose: the Phase 4 Home redesign, skipping the reminder on days already
  logged, a server kill switch on `*-auth-url`, renaming Profile "Connected accounts",
  Atlas chat coach marks, `?src=` and university links (D6, Appendix B), Android.
