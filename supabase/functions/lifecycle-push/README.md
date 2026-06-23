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
- Touches are **windowed by account age**, so rolling this out does NOT backfill the
  whole sequence to existing users — a 10-day-old account only matches the D8–D14
  win-back, never the D0 intro.
- Push touches (habit only, **zero promo** in week 1): `d0_intro`, `d0_solon`,
  `d1_audit`, `d2_no_aha` (only if not activated), `d6_checkin`, `d8_winback`.
- Email touches (gated on `RESEND_API_KEY`): `email_welcome`, `email_d1_setup`,
  `email_d3_trial` (free users — the one promo, email channel only), `email_d7_invite`,
  `email_d14_winback` (not activated).
- Copy lives in `../_shared/lifecycleTouches.ts`, localized by `profiles.language`
  with an English fallback. English is authoritative; add locales there (the current
  recent cohort is 100% English/null, so this is a low-priority follow-up).

## Go-live runbook (do NOT deploy ahead of the client release — see coupling)

1. **Secrets** (Supabase → Edge Functions → Secrets). `TRUELAYER_CRON_SECRET` is
   already set (shared cron secret). Optional:
   - `RESEND_API_KEY` — enables the email arm (until set, email is a no-op).
   - `LIFECYCLE_EMAIL_FROM` — defaults to `Stash <hello@stash.astraai.co.uk>`; must be
     a **domain you've verified in Resend**.
   - `LIFECYCLE_UNSUB_SECRET` — HMAC key for unsubscribe links; falls back to
     `TRUELAYER_CRON_SECRET` if unset (fine).

2. **Deploy both functions with `verify_jwt = false`** (they do their own auth —
   `lifecycle-push` checks the cron Bearer secret, `lifecycle-unsubscribe` is a public
   signed mail link). This matches every `notify-*` function; pg_cron sends a non-JWT
   Bearer, so a JWT gate would 401 it before it runs.

3. **Schedule the hourly cron** (run as SQL — uses the literal shared secret, same as
   `notify-card-alerts`; keep it out of git):

   ```sql
   select cron.schedule(
     'lifecycle-push', '0 * * * *',
     $$
     select net.http_post(
       url := 'https://inilmwnucqhxdnznlidt.supabase.co/functions/v1/lifecycle-push',
       headers := jsonb_build_object(
         'Content-Type','application/json',
         'Authorization','Bearer <SAME_SECRET_AS_notify-card-alerts>'
       ),
       body := jsonb_build_object('job','lifecycle-push','scheduled_at', now())
     ) as request_id;
     $$
   );
   ```

4. **Smoke test** once before relying on the cron:
   ```sh
   curl -X POST https://inilmwnucqhxdnznlidt.supabase.co/functions/v1/lifecycle-push \
     -H "Authorization: Bearer <cron_secret>"
   ```
   Expect `{ cohort, push_sent, email_sent, skipped, email_enabled, errors }`. Then
   check the `lifecycle_messages` table for the claimed sends.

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
