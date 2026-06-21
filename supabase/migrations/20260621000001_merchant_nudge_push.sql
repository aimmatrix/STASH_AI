-- ============================================================================
-- Migration: Merchant Nudge Push — dedup log + opt-out column + weekly cron
-- ============================================================================
-- Companion to supabase/functions/notify-merchant-nudge/index.ts.
-- Do NOT apply manually — Opus applies after review.
--
-- GOTCHA (verified 2026-06-21): the `current_setting('app.*')` GUCs below are
-- NOT actually configured in this project — they throw "unrecognized configuration
-- parameter" at cron runtime. Every LIVE notify-* cron in prod was manually
-- re-pointed with a HARDCODED base URL + Bearer secret (copied from a working
-- notify-* cron), NOT the current_setting form the migrations declare. So after
-- applying this migration you MUST re-point the live cron, e.g.:
--   SELECT cron.schedule('notify-merchant-nudge','0 18 * * 0',
--     replace(command,'notify-card-alerts','notify-merchant-nudge'))
--   FROM cron.job WHERE jobname='notify-card-alerts';
-- (kept as current_setting here only for parity with the sibling cron migrations
--  and to avoid committing the secret to the repo). The prod cron is already
--  re-pointed + verified (a manual run found 2 candidates and sent pushes).
-- ============================================================================

-- Dedup/send log (service-role only — RLS deny-all)
CREATE TABLE IF NOT EXISTS public.merchant_nudge_log (
  id       uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id  uuid        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  category text        NOT NULL,
  est_saving numeric   NOT NULL DEFAULT 0,
  sent_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_merchant_nudge_log_user_sent
    ON public.merchant_nudge_log(user_id, sent_at DESC);

ALTER TABLE public.merchant_nudge_log ENABLE ROW LEVEL SECURITY;
-- No client policies → only the service role (which bypasses RLS) can read/write.
-- This keeps the log server-internal; clients never query it directly.

-- Server-readable opt-out for the weekly push channel (default on = opted in)
ALTER TABLE public.profiles
    ADD COLUMN IF NOT EXISTS merchant_nudge_push_enabled boolean NOT NULL DEFAULT true;

-- NOTE: No GRANT UPDATE needed — this column is server-written only.
-- Clients set it via a future settings toggle → a dedicated RPC or policy.

-- ─── Weekly cron — Sunday 18:00 UTC ──────────────────────────────────────────
-- Mirrors the pattern in 20260514000001_notify_card_alerts_cron.sql exactly:
-- unschedule-first (idempotent), then schedule via pg_net.http_post.

CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

DO $$
BEGIN
    PERFORM cron.unschedule('notify-merchant-nudge');
EXCEPTION
    WHEN OTHERS THEN
        NULL;
END;
$$;

SELECT cron.schedule(
    'notify-merchant-nudge',
    '0 18 * * 0',
    $$
    SELECT net.http_post(
        url := current_setting('app.supabase_functions_base_url') || '/notify-merchant-nudge',
        headers := jsonb_build_object(
            'Content-Type', 'application/json',
            'Authorization', 'Bearer ' || current_setting('app.truelayer_cron_secret')
        ),
        body := jsonb_build_object(
            'job', 'notify-merchant-nudge',
            'scheduled_at', NOW()
        )
    ) AS request_id;
    $$
);
