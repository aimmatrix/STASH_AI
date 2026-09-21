# Reach + repair — runbook (2026-09-21)

Source: `docs/audits/user-behavior-2026-09-21/REPORT.md`. Two one-off emails and a
server-driven minimum-build wall. Nothing here runs on a schedule; every send is
fired by a human, dry-run first.

What ships:
- `supabase/functions/adhoc-email` — named campaigns to an explicit id list.
- `scripts/email/build-cohort.mjs` — builds the `update_ios` id list from PostHog.
- `supabase/migrations/20260921120000_app_config_min_supported_build.sql` — `app_config`
  table + seed `min_supported_ios_build = 129`.
- `lib/appUpdate.ts` + `components/UpdateAvailableBanner.tsx` — blocking "Update Stash"
  wall when the native build is below the minimum. Native code path: reaches users
  only from the **2.2.7 native build** onward (older builds cannot receive it — that is
  the whole point of the email).

## 0. Preconditions

- `RESEND_API_KEY`, `LIFECYCLE_UNSUB_SECRET` (or `TRUELAYER_CRON_SECRET`) and
  `LIFECYCLE_EMAIL_FROM` are already set on the project (the 17 Sep win-back used them).
- `public.cron_bearer(name)` exists in prod (verified 2026-09-21) and `pg_net` is enabled.

## 1. Deploy the function (you fire)

```bash
supabase functions deploy adhoc-email --project-ref inilmwnucqhxdnznlidt
```

`verify_jwt = false` comes from `supabase/config.toml`; the bearer is the derived cron
token, not a JWT.

## 2. Invoke pattern (SQL editor or the Supabase MCP)

The bearer never leaves the database:

```sql
select net.http_post(
  url     := 'https://inilmwnucqhxdnznlidt.supabase.co/functions/v1/adhoc-email',
  headers := jsonb_build_object('Content-Type', 'application/json',
                                'Authorization', public.cron_bearer('adhoc-email')),
  body    := '{"campaign":"crash_apology","dry_run":true}'::jsonb,
  -- pg_net defaults to 5 s and would abort a real send mid-flight
  -- (see 20260909001855_tips_email_oneshot.sql for the same trap).
  timeout_milliseconds := 300000
);
-- a few seconds later:
select status_code, content::text
from net._http_response order by created desc limit 1;
```

Cron truth is `net._http_response`, not the SQL editor's "success".

## 3. Preview in your own inbox (repeatable)

```json
{"campaign":"crash_apology","only_user_id":"9dd6c1e2-a756-40f2-9029-095690f49cf9"}
{"campaign":"update_ios","only_user_id":"9dd6c1e2-a756-40f2-9029-095690f49cf9"}
```

Previews are accepted for internal accounts ONLY (owner, demo, QA ids hardcoded in the
function); any other id returns `preview_internal_only`. They clear their own once-guard
row, so you can re-send while iterating on copy. To read the payer paragraph, run the
campaign as a `dry_run` and look at `sample_copy` — the first sendable recipient's copy —
or temporarily add your own id to `PAYER_USER_IDS` in a preview deploy.

## 4. Crash apology (6 people, transactional class)

1. `{"campaign":"crash_apology","dry_run":true}` → expect `would_send` = 6, `unconfirmed` = [],
   `suppressed` = [], `already_sent` = [].
2. `{"campaign":"crash_apology"}` → expect `results.sent = 6`.
3. Verify: `select user_id, sent_at from lifecycle_messages where touch_key = 'adhoc:crash_apology:2026-09';`

Recipients are fixed in the function: rimisuleiman4, syruplovingmaryam, daberennankwocha,
zabdullahi228, dikkojunaid21 (payer), jd8b6sttg2 (payer).

## 5. Update-your-app (iOS builds < 2.2.4, marketing class)

1. Build the list (reads `POSTHOG_PERSONAL_API_KEY` from `.env`):

   ```bash
   node scripts/email/build-cohort.mjs            # defaults: 60 days, max build 128
   ```

   Writes `scripts/email/out/update_ios-<date>.json` (git-ignored) with `dry_run: true`.
   2026-09-21 run: 48 ids. Expect a handful to resolve as `missing` (deleted accounts) or
   `unconfirmed` (anonymous sessions) — the function drops those.
2. Paste the file as the `body` of the SQL above → read `would_send`, `sample_copy`.
3. Flip `"dry_run": false` (or remove it) and send. Batches of 2 with a 1.1 s pause: 54
   recipients ≈ 30 s, inside the edge-function timeout.
4. Verify: `select count(*) from lifecycle_messages where touch_key = 'adhoc:update_ios:2026-09';`

Do NOT re-run the script and send again the same month: the once-guard would skip
everyone anyway, but a widened `--days` would sweep in accounts the audit marked HOLD.

## 6. `app_config` migration (you apply — never `supabase db push`)

Apply the migration via the dashboard SQL editor or the MCP `apply_migration`, then:

```sql
select key, value from public.app_config;            -- min_supported_ios_build → 129
set role anon; select value from public.app_config where key = 'min_supported_ios_build'; reset role;
```

Raising the floor later is one statement, no release:

```sql
update public.app_config set value = '131'::jsonb, updated_at = now() where key = 'min_supported_ios_build';
```

Only raise it to a build that is already live in the App Store, and only after the
2.2.7 wall has shipped — before that the row is read by nobody.

## 7. Rollback

- Emails: none possible; the once-guard prevents duplicates on a re-run.
- Wall: `update public.app_config set value = '0'::jsonb where key = 'min_supported_ios_build';`
  turns it off for every client within the 1-hour cache window (`isBuildBlocked` fails open on 0); a
  walled device re-checks on every foreground, so it is released without a reinstall.
- Dev clients and simulators never wall (`__DEV__` short-circuits the floor read).
