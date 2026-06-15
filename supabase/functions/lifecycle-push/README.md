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
