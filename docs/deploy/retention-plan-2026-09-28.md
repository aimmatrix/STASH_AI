# Retention plan: what is done, what you fire (28 Sep 2026)

Executes `docs/audits/retention-dau-plan-2026-09-27/PLAN.md`. Branch
`feat/retention-plan-2026-09-28` in `../STASH_AI-retention` (off origin/main 68661133).
Commits: `f9ff328f` (email cap, check-in counts, inactivity-push skip), `9c92156f` (live
assetlinks fingerprint), `5487a45f` (S3 reminder), `5136424b` (D3 quiet days),
`f6a67a3a` (M5 screen on resume), `2cbd3825` (S4 one primary action), `466b48ff`
(M3/M4 PostHog insights). Nothing below has touched prod unless it says so.

## Your three steps (the only ones Claude's guard won't run)

State at 27 Sep 23:35 UTC: the tips cron is off; `lifecycle-push` is live on its old version
(v42) with its cron ON; 100400 is applied; `winback-monthly` v12 is live; the OTA is prepared.
**One command does the site and the functions, with a check after each:**
`cd /Users/ammad/Downloads/Projects/STASH_AI-retention && git pull --ff-only && bash scripts/deploy/retention-owner-2026-09-28.sh`
> **Superseded again 2026-09-28:** publish `ota-nLyDgZ` (main ec661c9d) instead:
> everything in `ota-wY9ikJ` plus the promo-end £3.99 offer card and offer screen (live from
> 1 Oct; see `docs/deploy/promo-end-offer-2026-09-28.md`). From `../STASH_AI-promo-offer`:
> `npm run ota:publish -- '/Users/ammad/Downloads/Projects/STASH_AI-promo-offer/dist/ota-nLyDgZ' '<release message>'`
> Do NOT publish `ota-x9NyzZ`, `ota-wY9ikJ`, `ota-yu2LuF` or `ota-ThSmzt`.
>
> **Superseded 2026-09-28 ~01:40 BST:** a newer candidate, `ota-wY9ikJ`, was prepared from
> origin/main 7cac0864. It is 10061eb9 (everything below plus the logging pass) plus the Q4
> monetisation commits: family plan removed, yearly button leads with the 7-day trial,
> referral free-week invitation, Apple Search Ads attribution. Publish THAT one instead,
> from `../STASH_AI-q4` (the receipt is tied to that checkout), after the device check:
> `npm run ota:publish -- '/Users/ammad/Downloads/Projects/STASH_AI-q4/dist/ota-wY9ikJ' '<release message>'`
> Runtime 2.3.0 only: no package, app.json or native change since build 140 (097f23a2).

**The OTA is one separate command, from the logging-pass worktree:** its candidate (from
10061eb9) contains everything here plus the logging pass. The exact `ota:publish` line is
in `docs/deploy/logging-pass-2026-09-28.md`, run from `../STASH_AI-logging`. Claude's
candidate `ota-QyzzvN` (1953ec76) was deleted on 28 Sep so the older bundle can't be
published by mistake. It no longer pauses the cron: until 100450 is applied, the
new lifecycle-push reads `has_expense` fail-closed, so it sends fewer touches than today.
Claude pauses the cron itself when it does the dry run. The same steps by hand, from
`/Users/ammad/Downloads/Projects/STASH_AI-retention` (on main, clean):

```bash
# 1. Site: needed before 1 Oct 20:00 UTC. That's when the first 28-Sep sign-ups hit their
#    day-3 email, the only people linked to /log-today.
rm -rf /tmp/site && rsync -a --exclude .git marketing-site/ /tmp/site/ && mkdir -p /tmp/site/.vercel \
  && cp ../STASH_AI-main/marketing-site/.vercel/project.json /tmp/site/.vercel/ && (cd /tmp/site && vercel --prod --yes)
curl -s -o /dev/null -w '%{http_code}\n' https://stashai.co.uk/log-today     # 200

# 2. Lifecycle functions (pause the cron first, in SQL:
#    select cron.alter_job((select jobid from cron.job where jobname='lifecycle-push'), active := false);)
for f in lifecycle-push lifecycle-unsubscribe resend-webhook adhoc-email; do
  supabase functions deploy $f --project-ref inilmwnucqhxdnznlidt --use-api || break
done

# 3. OTA: from ../STASH_AI-logging, using the exact line in docs/deploy/logging-pass-2026-09-28.md
```
After step 2, tell Claude "functions deployed". It can do the rest of §3.3 through the
Supabase MCP, which the guard allows: the dry run must show `dry_run: true`, then it applies
100450 and 100500, runs the cohort checks and the preview list, and re-enables the cron.
Don't apply 100450 while the old lifecycle-push is live: it would fire d2_no_aha and
email_d1_setup at almost every new user. To let Claude run the three commands itself
instead, add Bash allow rules for `vercel --prod`, `supabase functions deploy` and
`npm run ota:publish` in your Claude Code settings.

**A1 creator-code probe (27 Sep 23:34 UTC):** `redeem_creator_promo_screened` ran end to end
for internal account 647b28e0 and was rolled back (no rows left). It answered
`already_pro` because of the all-Pro promo. Re-run the same probe after 1 Oct 04:00 UTC,
once the promo-end reconcile has removed promo Pro and JSMCC has started. Expect
`pending`/`confirmed`. Then do one real redemption in the app.

## Already done

| Item | What happened |
|---|---|
| M1 | PostHog: `is_internal` set on the 18 `profiles.is_internal` persons (`mark-internal.mjs --apply`, 18/18 sent); `setup.mjs` merged the `is_internal` test-account filter and refreshed 4 dashboards / 23 insights. "DAU / WAU / MAU" now leaves internal accounts out. The owner's anonymous (never signed-in) devices are not covered |
| M3/M4 | Two insights on the "Product health" dashboard (applied): "Reminder → check-in (7d / 30d)" and "App version of signed-in people, by week" (week of 21 Sep: 2.3.x 4, 2.2.6 22, older 2) |
| M5 | `onboarding_step_viewed` back-nav bug was already fixed on main (7a6b3044). `$screen` now also fires on background → active (`resumed: true`), in f6a67a3a; reaches users with the OTA |
| A2 (check) | Nothing reads `?src=`/utm anywhere (app, site). Creators are attributed by their code (`acquisition_source: 'creator'`, `acquisition_ref: <code>` on the PostHog person). Site download links are bare App Store URLs |
| A6 | Confirmed: nothing to do |
| S1 (check) | No package/app.json/ios/android change since the build-140 commit 097f23a2, so an OTA from this branch is runtime-2.3.0 compatible |
| Drift check | Live `lifecycle-push` = 8cd09cd1, `lifecycle-unsubscribe` = 1fd8dd79, `resend-webhook` = 4c11de8f, `adhoc-email` = 02ccec7b, `winback-monthly` = HEAD. No live-only hotfix is lost by deploying HEAD |
| Site drift | The live `assetlinks.json` carried an upload-key fingerprint that was never committed. Now committed (9c92156f), so a site deploy from this branch keeps it |

Code in f9ff328f (jest: emailPolicy, lifecyclePush, lifecycleMigrations green; PGlite
smoke green with `REQUIRE_SQL_SMOKE=1`):
- **D1/D2**: every marketing email except the new-user drip (`email_d*`) is a *campaign*.
  A campaign is refused (`capped`) if the person got another campaign in the last 30 days.
  The 7-day cap on all marketing mail is unchanged. The 1 Oct win-back therefore skips
  everyone who got `pro_ending` / `finish_setup_pro` on 27 Sep; they're eligible again
  from 1 Nov. The 9 Oct no-expense backlog send (runbook §6) will also skip them until 27 Oct.
- **S2/M2**: migrations 100450 and 100500 (both still unapplied) count a balance check-in
  (`merchant = 'Balance check-in'`, new `public.is_balance_checkin`) as logging. `d1_log` and
  `email_d3_no_log` stop nagging people who checked in, and the backlog leaves them out.
- **D4**: `get_lifecycle_cohort` returns `has_daily_reminder`
  (`profiles.logging_reminder_minutes IS NOT NULL`). `inactive_2d` and `inactive_7d` skip
  those users. Unknown counts as "no reminder", so 2.2.6 users get the same pushes as today.

## You fire, in this order

Claude's permission guard refused production deploys, so these are staged, not run.

**0. Land the code.** Done by Claude if the gate was green: see the handoff for the pushed
SHA. Edge functions and migrations still need steps 1–3 to go live. The app changes need
the OTA (step 5).

**1. Marketing site** (runbook uk-activation §3.5; this gates step 2). Deploy from a copy
outside git, because the `@gmial.com` author email makes `vercel --prod` hang:
```bash
rm -rf /tmp/site && rsync -a --exclude .git ../STASH_AI-retention/marketing-site/ /tmp/site/
mkdir -p /tmp/site/.vercel && cp marketing-site/.vercel/project.json /tmp/site/.vercel/
(cd /tmp/site && vercel --prod --yes)
curl -s -o /dev/null -w '%{http_code}\n' https://stashai.co.uk/log-today                         # 200
curl -sS https://stashai.co.uk/.well-known/assetlinks.json | grep -c 'A5:0F:17'                   # 1
```

**D2 is live (done 27 Sep 23:24 UTC, at the owner's request).** Migration
`lifecycle_messages_email_class` (100400) is applied: 4 columns, the classify trigger, and
all 1,022 email rows classified (1,010 marketing, 12 transactional). `winback-monthly` is
version 12, deployed from origin/main 626c2163; the live index.ts, email.ts and
emailPolicy.ts are byte-identical to main. The cron-path dry run returned 200,
`dry_run: true`, cohort 0 (the promo is still on). Estimate for the 1 Oct 10:00 run: 120
people qualify once the promo ends, and all 120 got a campaign email in the last 30 days, so
it sends **0** ('capped' writes no row, so they stay eligible for 1 Nov). A 9 Oct backlog
send would cap its recipients until about 8 Nov, so they'd miss the 1 Nov win-back too.
Because 100400 is already applied, skip step 1 of §3.3 below, and leave `winback-monthly`
out of the deploy loop.

**2. Lifecycle** (uk-activation §3.3, steps 0–5). Do it on 29 Sep: the §3.3 note says not on
the 28th or 30th, the promo-expiry push days. Two differences from that runbook:
- also deploy `winback-monthly` and `adhoc-email` in the same loop (D1/D2). They must be live
  before **1 Oct 09:30 UTC**, when the win-back cron fires at 10:00;
- apply `20260923100500_no_expense_backlog_cohort` right after 100450.

`deno` is not installed on this Mac. Either `brew install deno` for the `deno check` lines, or
skip them: the Supabase CLI bundles on deploy.
```bash
for f in lifecycle-push lifecycle-unsubscribe resend-webhook adhoc-email; do
  supabase functions deploy $f --project-ref inilmwnucqhxdnznlidt || break
done
```
Migrations are applied by name through MCP `apply_migration`, never `supabase db push`:
`lifecycle_messages_email_class` (100400) goes before the deploy, and
`lifecycle_activation_real_expense` (100450) + `no_expense_backlog_cohort` (100500) go after
the `dry_run = true` check. Extra check after 100450:
```sql
select count(*) filter (where has_expense), count(*) filter (where has_daily_reminder), count(*)
  from public.get_lifecycle_cohort(now(), true);
```
Read the dry-run list (§3.3 step 5), then re-enable the `lifecycle-push` cron yourself.

**3. Stray cron: DONE 27 Sep 23:30 UTC** (`tips-announce-email-oneshot` set inactive). It was:
```sql
select cron.alter_job(47, active := false);
```

**4. A1 before the first creator post (1 Oct).**
- Cold launch 2.3.0 on a real device (owed since 24 Sep).
- The anonymous scan probe passed on 24 Sep. Re-run it (uk-activation §2.4) only if
  gemini-proxy has been redeployed since.
- Creator redeem path: `creator_promo_attempts` and `creator_promo_redemptions` are both 0,
  so the path has never run. `JSMCC` has `starts_at` 1 Oct 00:00 UTC. Eligibility needs an
  account under 30 days old with a confirmed email. This probe rolls itself back:
  ```sql
  do $$ declare r jsonb; begin
    r := public.redeem_creator_promo_screened('<fresh test account uuid>'::uuid, 'JSMCC', 'gift', 'v1',
           repeat('a', 64), repeat('b', 64), null);
    raise exception 'PROBE (rolled back): %', r;
  end $$;
  ```
  Before 1 Oct, expect a not-started answer. After 1 Oct, expect `pending`/`confirmed`. Then
  do one real redemption in the app with a fresh account.

**5. S1 OTA: publish the logging pass's candidate** (superseded: publish `ota-nLyDgZ` from `../STASH_AI-promo-offer`, see the note at the top). It was prepared from origin/main
10061eb9, which contains cd97759f (first session), 25bd4e68 (check-in), every commit here,
the wallet check-in (1953ec76) and the logging pass. The directory and the exact command are
in `docs/deploy/logging-pass-2026-09-28.md`, run from `../STASH_AI-logging` (the receipt
hashes that checkout's config, so a publish from anywhere else stops). Then do the
ota-safety step 6 checks: served update ID, runtime 2.3.0, a cold launch on TestFlight 140
(plan student: no Add expense button until checked in; anyone: tapping the balance opens
the check-in), and a Sentry test event. Rollback target: the group currently served
(74f40be9). Rolling back also leaves duplicate reminders for up to two weeks (see S3).

**6. 4 Oct: version mix (M4).** Run this HogQL query (PostHog, or
`scratchpad/hogql.sh`-style curl). On 27 Sep it returned 2.2.6: 42, 2.3.0: 7. Those counts
include never-signed-in installs, so the identified-only share will differ:
```sql
select v, count() from (select person_id, argMax(properties.$app_version, timestamp) v from events
 where timestamp > now() - interval 7 day and properties.$lib = 'posthog-react-native'
   and notEmpty(toString(person.properties.first_seen_at))
   and person_id not in (select id from persons where toString(properties.is_internal) = 'true')
 group by person_id) group by v order by count() desc
```
If more than half are still on 2.2.6, send one push to the old-version token holders:
"Update for the 5-second daily check-in." Never OTA to runtime 2.2.6.

**7. A2/A3 attribution for your own videos.** Use App Store Connect campaign links
(App Analytics → Campaigns: `https://apps.apple.com/app/apple-store/id6760971684?pt=<your provider token>&ct=<video>&mt=8`),
one `ct` per post. Creators keep using their code. Nothing to build.

**8. A5.** App Store first screenshot + subtitle say "£X a day until your loan" (needs your ASC login).

## App changes in the OTA (all JS-only, all committed)

- **S3** (5487a45f): the daily reminder is now 14 one-off reminders, one per day
  (`daily-log:<uid>:<date>`). Today's is skipped once you've checked in, and saving a
  check-in cancels it. The old repeating reminder is cancelled once. Tap routing reads the
  owner from the dated id. **Rollback note:** rolling this OTA back leaves up to 14 dated
  slots next to the re-added daily trigger, so two reminders a day for up to two weeks.
- **D3** (5136424b): roast, what's new, feature tour, weekly recap, bank-name sheet,
  giveaway, coach-style, shake prompt, dashboard hints and the Pro-welcome backfill wait
  for `useInQuietDays()`: under 72h OR fewer than 5 active days. PMF and the review ask
  already did.
- **S4** (2cbd3825): a plan student sees no floating "Add expense" until today's check-in;
  "Update balance" is the one primary action and "Add a spend" sits under it. Not
  sim-checked (needs a plan-student account); check it in the TestFlight run.
- **M5** (f6a67a3a): `$screen` on return from the background.

**Your call (S4 for everyone else):** people who onboarded before the plan flow (the
Apr–May core) have no check-in on Home. Only the reminder tap opens it. Options:
(a) point the hero's wallet-balance edit at the check-in sheet (one entry point instead of
two; recommended), or (b) leave Home as is and rely on the reminder.
