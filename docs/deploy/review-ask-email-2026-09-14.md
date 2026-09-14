# Review-ask email — runbook

Built 2026-09-14. One edge function, human-fired once (not cron'd). Asks users who have been active in the last 30 days to leave an App Store rating, with a one-tap link straight into Apple's write-a-review sheet.

## What it does

`supabase/functions/review-ask-email/index.ts` sends to the cohort from `get_review_ask_cohort` (migration `20260914030000_review_ask_cohort.sql`):

- `last_active_at` within the last N days (default 30, override with `{"days": N}`)
- account at least 7 days old (`p_min_account_age_days`) — skips anyone still mid-onboarding
- `has_completed_onboarding = true`, has an email, marketing consent (`notify_lifecycle_email`), not on the suppression list

Unlike `get_winback_cohort`, payers are **not** excluded — a happy Pro subscriber is exactly who you want a five-star review from.

The CTA links to `https://apps.apple.com/app/id6760971684?action=write-review` (same constant as the in-app fallback in `lib/reviewPrompt.ts`) — `action=write-review` opens Apple's rating sheet directly, not just the app page. Android has no equivalent link wired up; this is iOS-only by design (see decision below).

Compliance (suppression check, consent, signed unsubscribe link, `List-Unsubscribe` header) all comes from the shared `sendRawProductEmail` gate — nothing custom here.

## Deploy (does nothing until fired)

```bash
supabase functions deploy review-ask-email --use-api
```

`verify_jwt = false` is declared in `supabase/config.toml`; a plain deploy keeps it. The migration must be applied first (`get_review_ask_cohort` must exist before the function's first RPC call).

## Fire it (user-owned — sends real email to real users)

**Dry run first** (reports recipient count, sends nothing):
```sql
select net.http_post(
  url := 'https://inilmwnucqhxdnznlidt.supabase.co/functions/v1/review-ask-email',
  headers := jsonb_build_object(
    'Content-Type', 'application/json',
    'Authorization', public.cron_bearer('review-ask-email')
  ),
  body := '{"dry_run":true}'::jsonb
);
-- then read the response:
select status_code, content from net._http_response order by id desc limit 1;
```

**Preview to your own inbox** (bypasses the broadcast guard, sends only to you): body `{"only_user_id":"<your uuid>"}` — repeatable, clears its own dedupe row each time so you can iterate on copy.

**Broadcast** (sends to everyone in the cohort): body `{}` (or `{"days":30}` to be explicit).

Refuses to send twice (`promo_announce_log` id `email_review_ask_app_store_v1`); `{"force":true}` overrides — per-user dedupe (`lifecycle_messages`, touch_key `review_ask:app_store_v1`) still applies underneath, so a forced re-run only reaches users who errored last time, never a repeat ask to someone who already got it.

## Known limitation

There is no server-side signal for "already left a review" — Apple doesn't expose that. The in-app native prompt (`lib/reviewPrompt.ts`) tracks "acted" locally per install only. So a user who already rated 5 stars from the in-app prompt could still receive this email once. Acceptable for a one-shot send; would need revisiting before making this recurring.

## Cleanup

This is a one-time ask. After it's fired and confirmed sent, there's nothing to schedule or maintain — the edge function and migration can stay in place (harmless if never called again) or be archived later.
