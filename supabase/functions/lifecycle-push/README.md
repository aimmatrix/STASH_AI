# lifecycle-push — server-driven D0–D14 drip (growth plan §6)

Server lifecycle onboarding + win-back sequence, built on the **existing Expo-Push
+ pg_cron stack** (no OneSignal, no native rebuild). Push is live-ready; the email
arm (Resend) is **inert until you provide a key**.

## What's already done (this branch)

- **DB migration `20260615000000_lifecycle_push.sql` is APPLIED to prod** (additive,
  secret-free): `lifecycle_messages` dedupe log, `get_lifecycle_cohort(p_now)` cohort
  function, and `user_notification_prefs.notify_lifecycle` / `notify_lifecycle_email`
  opt-out columns.
- Edge functions written (NOT deployed): `lifecycle-push`, `lifecycle-unsubscribe`.
- Client wired: lifecycle push-tap routing + `lifecycle_push_tapped` analytics in
  `app/_layout.tsx`; immediate push-token registration on opt-in in
  `app/(tabs)/index.tsx`; local weekly summary gated to accounts > 15 days so it
  never double-sends with the server's `d6_checkin`.
- `tsc` clean · `eslint` clean on app files · `jest` green (817, incl. 19 new) ·
  cohort function dry-run verified on live data · app cold-start sim-verified.

## How it works

- Designed for an **hourly** cron. Each run pulls the cohort (onboarded users < 18
  days old, not opted out), then per user sends **one** due push (windowed by account
  age, daytime-UTC-gated, deduped via `lifecycle_messages`) and any due emails.
- **Dry run:** POST `{"dry_run": true}` (optionally `"utc_hour": 9` to preview a push
  slot) with the cron bearer and it returns `due`: user ids, channel and touch key for
  everything that would go out, with nothing claimed, sent or pruned. The cron's own body
  (`job`, `scheduled_at`) never sets it. Runbook: docs/deploy/uk-activation-2026-09.md 3.3.
- Touches are **windowed by account age**, so rolling this out does NOT backfill the
  whole sequence to existing users — a 10-day-old account only matches the D8–D14
  win-back, never the D0 intro.
- Push touches (habit only, **zero promo** in week 1, **quiet first days**):
  `d1_log` (20–44h, nothing logged yet, sent only 08:00–10:59 UTC so it never stacks
  with the 8:30pm logging reminder; "Log what you spent.", never "yesterday", because
  quick add dates an entry now; tap target `log`),
  `d1_audit` (has logged an expense AND is Pro: a free account's audit tab is an
  upgrade card), `d6_checkin` and `d8_winback` (both only for people who have logged:
  their copy talks about the week's and Atlas's view of their spending; the inactivity
  rung `inactive_21d` likewise). `d0_intro`, `d0_solon` and `d2_no_aha` were removed in
  the UK activation build (D15).
- Email touches (gated on `RESEND_API_KEY`), one sequence per audience, each email
  at least 7 days after the last so the marketing cap never starves one:

  | Audience | 68–96h | 264–312h | 336–420h |
  |---|---|---|---|
  | Never logged, never asked Atlas (`not_activated`) | `email_d3_no_log` | — | `email_d14_winback` |
  | Logging, free (`has_expense`, `not_pro`) | `email_d3_trial` (the one promo) | `email_d7_invite` | — |
  | Logging, Pro (`has_expense`) | — | `email_d7_invite` | — |

  `email_d3_no_log` and `email_d14_winback` ask for a first log. `email_d3_no_log`'s CTA
  is `https://stashai.co.uk/log-today`; `email_d14_winback` keeps the site home until
  2.2.7 is the minimum build (older binaries have no `log-today` route; runbook §8).
  `email_d3_trial` talks about the daily number and logging (English only until it is
  re-translated). `email_d14_winback`'s old "Atlas noticed a few
  things in your spending" copy was replaced because its audience has no spending,
  and it is English-only until a translation is checked against that. `email_d7_invite`
  keeps its historical key but now starts at day 11 and needs `has_expense`: at
  168–216h it sat entirely inside the cap from the day-3 email (sent at 68–96h, cap
  held until 236–264h), so it could never send. `lifecyclePush.test.ts` walks every
  pair of email touches against the cap. The welcome is send-account-email's
  `email:welcome` only; the drip's `email_welcome` and `email_d1_setup` were
  removed (D8).
- `no_expense` / `has_expense` read the cohort's `has_expense` column (migration
  `20260923100450`). Until it is applied the column is missing and every touch that
  needs it stays off (fail closed).
- Email goes through `../_shared/email.ts` (`sendRawProductEmail`, `claimed: true`):
  suppression, consent, confirmed address, the **7-day marketing cap**
  (`../_shared/emailPolicy.ts`), signed unsubscribe link, a Resend `touch` tag, and
  the provider message id that `resend-webhook` matches opens/clicks against.
  `email:welcome` is exempt from the cap, and so are the retired `email_welcome` and
  `email_d1_setup` rows, so people who got them from the old drip just before the
  deploy still get their day-3 email. A `capped`, `send_failed`, `disabled` or
  `no_unsubscribe` result releases the claim so a later hourly run can retry. A
  `suppressed`, `opted_out`, `unconfirmed` or `unsendable` result keeps the claim (the
  touch is spent) but clears its `email_class`, so it neither holds the 7-day cap nor
  counts as a send. The cohort leaves out `profiles.is_internal` accounts. Any
  gate lookup that fails (suppression, consent, confirmation, cap) is `send_failed`,
  never `suppressed`/`opted_out`, so a flaky read never spends a touch.
- Copy lives in `../_shared/lifecycleTouches.ts`, localized by `profiles.language`
  with an English fallback. English is authoritative; add locales there (the current
  recent cohort is 100% English/null, so this is a low-priority follow-up).

## Go-live runbook (do NOT deploy ahead of the client release — see coupling)

1. **Secrets** (Supabase → Edge Functions → Secrets). `TRUELAYER_CRON_SECRET` is
   already set (shared cron secret). Optional:
   - `RESEND_API_KEY` — enables the email arm (until set, email is a no-op).
   - `LIFECYCLE_EMAIL_FROM` — defaults to `Stash <hello@stashai.co.uk>`; must be
     a **domain you've verified in Resend**.
   - `LIFECYCLE_UNSUB_SECRET` — HMAC key for unsubscribe links; falls back to
     `TRUELAYER_CRON_SECRET` if unset (fine).

2. **Deploy both functions with `verify_jwt = false`** (they do their own auth —
   `lifecycle-push` checks the cron Bearer secret, `lifecycle-unsubscribe` is a public
   signed mail link). This matches every `notify-*` function; pg_cron sends a non-JWT
   Bearer, so a JWT gate would 401 it before it runs.

3. **Schedule the hourly cron** (run as SQL). The bearer is derived per function by
   `public.cron_bearer('lifecycle-push')` (migration `20260906130000_per_function_cron_bearers`),
   so no secret is written into the job. The live job already has this shape:

   ```sql
   select cron.schedule(
     'lifecycle-push', '0 * * * *',
     $$
     select net.http_post(
       url := 'https://inilmwnucqhxdnznlidt.supabase.co/functions/v1/lifecycle-push',
       headers := jsonb_build_object(
         'Content-Type','application/json',
         'Authorization', public.cron_bearer('lifecycle-push')
       ),
       body := jsonb_build_object('job','lifecycle-push','scheduled_at', now())
     ) as request_id;
     $$
   );
   ```

4. **Smoke test** once before relying on the cron, from SQL (the bearer never leaves
   the database):
   ```sql
   select net.http_post(
     url := 'https://inilmwnucqhxdnznlidt.supabase.co/functions/v1/lifecycle-push',
     headers := jsonb_build_object('Content-Type','application/json',
                                   'Authorization', public.cron_bearer('lifecycle-push')),
     body := '{}'::jsonb, timeout_milliseconds := 120000);
   -- then:
   select status_code, content::text from net._http_response order by created desc limit 1;
   ```
   Expect `{ cohort, push_sent, email_sent, email_results, skipped, email_enabled, errors }`.
   Then check the `lifecycle_messages` table for the claimed sends.

## UK activation deploy order (2026-09)

0. **`deno check` first.** W10 could not run it (no `deno` on that machine), and
   `tsconfig.json` excludes `supabase/functions/**`, so jest only type-checks the
   pure `_shared/emailPolicy.ts` and `_shared/lifecycleTouches.ts`. The W11 gate
   (2026-09-23) ran it with Deno 1.30.3 (`--unstable`, which that version needs
   for `Deno.serve`, TypeScript 4.9): all five functions below passed, including
   `resend-webhook`. A newer Deno ships newer TS lib types, so re-run it with the
   Deno you deploy with. `_shared/email.ts` is the gate for every product email, so before deploying run
   `for f in lifecycle-push adhoc-email resend-webhook lifecycle-unsubscribe send-account-email; do deno check supabase/functions/$f/index.ts; echo "$f exit=$?"; done`
   and stop on any non-zero exit. A stand-in check (tsc 5.9 strict with a Deno
   shim, 2026-09-23) passed every file above except one error that is **already on
   main**: `resend-webhook` `verifySignature`'s `crypto.subtle.importKey('raw',
   keyBytes, …)` is TS2769 (`Uint8Array<ArrayBufferLike>` is not a `BufferSource`
   under TS ≥ 5.7 lib types). If `deno check` reports it too, type `decodeSecret`'s
   return as `Uint8Array<ArrayBuffer>`.
1. Apply `20260923100400_lifecycle_messages_email_class` (additive: `email_class`,
   `provider_message_id`, `opened_at`, `clicked_at`, the classify trigger, backfill).
2. Deploy `lifecycle-push`, `lifecycle-unsubscribe` and `resend-webhook`
   (all `verify_jwt = false`).
3. Only then apply `20260923100450_lifecycle_activation_real_expense`. Applied under
   the OLD `lifecycle-push`, its stricter `activated` would fire `d2_no_aha` and
   `email_d1_setup` at almost every new user.
4. Check: `select count(*) filter (where has_expense), count(*) from public.get_lifecycle_cohort(now(), false);`

## Inactivity win-back ladder (re-engagement — added 2026-06-22)

A second push family layered on the SAME pipeline (no new cron/fn/table): when an
**established** user goes quiet, send an encouraging *"don't give up on your budget"*
nudge. Keyed on **days since last app open**, not account age.

- **Touches** (`INACTIVITY_TOUCHES` in `../_shared/lifecycleTouches.ts`):
  `inactive_2d` (2–7d idle → dashboard), `inactive_7d` (7–21d → dashboard),
  `inactive_21d` (21–120d → audit). Bands are mutually exclusive; account-age floor
  of 18 days keeps them strictly *after* the onboarding drip (no overlap, no
  double-send). Localized in all 8 languages.
- **Trigger data:** `profiles.last_active_at`, written by the debounced
  `lib/lastActive.ts` client writer (on login + every foreground, throttled 6h).
  Needs the `GRANT UPDATE (last_active_at)` column grant (migration handles it).
- **Re-arms per dormancy episode:** the `trg_clear_inactivity_claims` trigger wipes a
  user's `inactive_*` claims when they re-open the app, so a later lapse fires the
  ladder again (raw `lifecycle_messages` dedupe alone would fire it once per lifetime).
- **DB migration `20260622000000_inactivity_winback_push.sql` is APPLIED to prod**
  (`last_active_at` + grant + backfill, `get_lifecycle_cohort` gains a
  `p_include_dormant` arg + `days_inactive` col, the re-arm trigger). With the flag
  off it returns **exactly** the old onboarding rows (verified live: 49 → 49).

### Kill-switch + go-live (OFF by default)

The ladder is **dark** until you flip `INACTIVITY_PUSH_ENABLED`. It's gated at BOTH
layers: the cohort SQL only widens to dormant users when `p_include_dormant=true`, AND
`selectDueTouches` only includes the touches when `includeInactivity=true`. The edge fn
drives both from the one env flag.

1. **Ship the client** (EAS build) so `touchLastActive()` starts writing real
   `last_active_at`. Until then the backfill (`last_sign_in_at`) **overstates dormancy**
   — flipping the flag early would nudge recently-active users.
2. **Redeploy `lifecycle-push`** (`verify_jwt=false`) so it reads `INACTIVITY_PUSH_ENABLED`
   and passes `p_include_dormant`. (The currently-deployed v5 is safe meanwhile — a
   1-arg cohort call resolves to the new fn with dormant OFF.)
3. **Wait ~3–5 days** for genuine opens to accumulate.
4. **Enable:** set edge-fn secret `INACTIVITY_PUSH_ENABLED=true`. Watch the run summary
   (`inactivity_enabled`, `push_sent`) and `lifecycle_messages` for `inactive_*` keys.
   To pause, unset it — the feature goes dark again with no redeploy.

## Coupling (read before deploying)

The client release **gates the local weekly summary to accounts > 15 days** so the
server owns the week-1 check-in. Deploy `lifecycle-push` + the cron **at or just
before** the client release reaches users — otherwise brand-new users get neither the
local nor the server weekly check-in during the gap. (Push native changes are *none*
— Path B — so this can ship as a normal app update; no `eas build` is required for the
push arm itself.)

## Known limitations / follow-ups

- **No per-user timezone** (we don't store one). Time-sensitive sends are gated to
  08:00–20:59 UTC (UK/EU-daytime). A tz column + tz-aware send window is the upgrade.
- **Localized copy** is English-only today (fallback covers all locales). Fill
  `_shared/lifecycleTouches.ts` per language to localize push/email.
- **Stale Expo tokens** aren't pruned from `push_tokens` (same as the other `notify-*`
  functions). Receipt-checking is a separate hardening task.
