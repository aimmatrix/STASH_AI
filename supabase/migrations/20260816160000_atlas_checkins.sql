-- ═══════════════════════════════════════════════════════════════════════════
-- Atlas Check-ins — weekly recurring-habit detection + one push into Atlas chat
-- 2026-08-16
--
-- STAGED ONLY. Do NOT apply manually — apply after review, then re-point the
-- cron (see the GOTCHA block at the bottom of this file).
--
-- Companion to:
--   supabase/functions/atlas-checkin/index.ts        (weekly cron)
--   supabase/functions/_shared/atlasCheckinDetect.ts (pure detection)
--
-- Design invariants:
--   • Rows are CREATED BY THE SERVER ONLY (service role). There is deliberately
--     no INSERT policy or INSERT grant for `authenticated` — a client that
--     could mint check-ins could mint push-worthy state for itself.
--   • The client OWNS the lifecycle after that: it flips status and writes the
--     items/advice it collects in the Atlas conversation. That is a column-level
--     GRANT UPDATE plus an RLS policy — per the project's profiles column-grant
--     gotcha, RLS alone is not enough, the grant is what makes a column writable.
--   • anon gets nothing. Supabase's default privileges hand anon a seat on new
--     public tables, and anon also inherits EXECUTE via PUBLIC — so revoke
--     explicitly rather than assuming.
--   • This feature SHARES the merchant-nudge opt-out
--     (profiles.merchant_nudge_push_enabled) and the merchant-nudge 28-day
--     cooldown ledger (merchant_nudge_log). Both directions: atlas-checkin
--     suppresses itself on a recent merchant_nudge_log row, and writes one after
--     sending so notify-merchant-nudge suppresses itself in turn. One "here's
--     something about your spending" push per user per 28 days, system-wide.
-- ═══════════════════════════════════════════════════════════════════════════

-- ── 1. atlas_checkins ──────────────────────────────────────────────────────
-- One row per check-in offered to a user. `items` / `advice` / `est_monthly_saving`
-- are filled in by the client as the Atlas conversation progresses.

CREATE TABLE IF NOT EXISTS public.atlas_checkins (
    id                  UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id             UUID        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    -- Grouping key from atlasCheckinDetect (lowercased canonical brand, e.g. 'tesco').
    merchant            TEXT        NOT NULL,
    -- Display name for the same brand, e.g. 'Tesco'.
    merchant_label      TEXT        NOT NULL,
    cadence             TEXT        NOT NULL CHECK (cadence IN ('weekly', 'biweekly', 'monthly')),
    avg_amount          NUMERIC     NOT NULL,
    -- transactions rows carry no currency column; amounts are in the row owner's
    -- profiles.currency_code, which is snapshotted here so old check-ins still
    -- render correctly if the user later switches currency.
    currency_code       TEXT        NOT NULL,
    monthly_estimate    NUMERIC     NOT NULL,
    occurrences         INT         NOT NULL,
    status              TEXT        NOT NULL DEFAULT 'pending'
                                    CHECK (status IN ('pending', 'opened', 'answered', 'advised', 'dismissed')),
    -- What the user told Atlas they actually buy on this habit.
    items               JSONB,
    -- What Atlas suggested back.
    advice              JSONB,
    est_monthly_saving  NUMERIC,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.atlas_checkins IS
    'Weekly "Atlas noticed something" check-ins. Inserted by the atlas-checkin cron (service role only); the owning user advances status and writes items/advice from the client.';
COMMENT ON COLUMN public.atlas_checkins.merchant IS
    'Lowercased canonical brand key from _shared/atlasCheckinDetect.ts (normalizeMerchant output, lowercased). Stable grouping key, not for display.';
COMMENT ON COLUMN public.atlas_checkins.currency_code IS
    'Snapshot of profiles.currency_code at send time — avg_amount / monthly_estimate are in this currency.';

-- Hot paths: "does this user have an open check-in?" and "most recent first".
CREATE INDEX IF NOT EXISTS atlas_checkins_user_status_idx
    ON public.atlas_checkins (user_id, status);
CREATE INDEX IF NOT EXISTS atlas_checkins_user_created_idx
    ON public.atlas_checkins (user_id, created_at DESC);

-- Standard updated_at trigger (public._set_updated_at lives in
-- 20260307020000_fix_rls_gaps_2.sql; same wiring as family_spending_limits).
DROP TRIGGER IF EXISTS trg_atlas_checkins_set_updated_at ON public.atlas_checkins;
CREATE TRIGGER trg_atlas_checkins_set_updated_at
    BEFORE UPDATE ON public.atlas_checkins
    FOR EACH ROW
    EXECUTE FUNCTION public._set_updated_at();

-- ── 2. RLS + grants ────────────────────────────────────────────────────────

ALTER TABLE public.atlas_checkins ENABLE ROW LEVEL SECURITY;

-- Read your own check-ins.
DROP POLICY IF EXISTS "atlas_checkins_select_own" ON public.atlas_checkins;
CREATE POLICY "atlas_checkins_select_own" ON public.atlas_checkins
    FOR SELECT TO authenticated
    USING (user_id = auth.uid());

-- Advance your own check-in (status / items / advice / est_monthly_saving).
-- WITH CHECK repeats the owner test so a row can never be re-homed to another user.
DROP POLICY IF EXISTS "atlas_checkins_update_own" ON public.atlas_checkins;
CREATE POLICY "atlas_checkins_update_own" ON public.atlas_checkins
    FOR UPDATE TO authenticated
    USING (user_id = auth.uid())
    WITH CHECK (user_id = auth.uid());

-- NO insert policy and NO delete policy for authenticated — inserts come from
-- the atlas-checkin cron under the service role, which bypasses RLS.

-- Start from zero, then hand back exactly what the client needs. Supabase's
-- default privileges would otherwise leave anon/PUBLIC holding grants on a new
-- public table (RLS would still gate rows, but there is no reason to rely on
-- that alone).
REVOKE ALL ON TABLE public.atlas_checkins FROM PUBLIC;
REVOKE ALL ON TABLE public.atlas_checkins FROM anon;
-- Supabase default privileges also hand `authenticated` table-wide UPDATE on
-- new public tables, which would subsume the column-level grant below — revoke
-- first so the column list is the whole write surface.
REVOKE ALL ON TABLE public.atlas_checkins FROM authenticated;

GRANT SELECT ON TABLE public.atlas_checkins TO authenticated;
-- Column-level: the ONLY columns a client may write. Detection fields
-- (merchant, cadence, avg_amount, occurrences, monthly_estimate…) stay
-- server-owned, so a user cannot rewrite what Atlas "noticed".
GRANT UPDATE (status, items, advice, est_monthly_saving)
    ON TABLE public.atlas_checkins TO authenticated;

GRANT ALL ON TABLE public.atlas_checkins TO service_role;

-- ── 3. Weekly cron ─────────────────────────────────────────────────────────
-- Sunday 19:00 UTC — deliberately ONE HOUR AFTER notify-merchant-nudge
-- (Sun 18:00, 20260621000001_merchant_nudge_push.sql). Both crons share the
-- merchant_nudge_log 28-day cooldown, so running second means the already-live
-- merchant nudge keeps priority for any user eligible for both.
--
-- Mirrors 20260621000001_merchant_nudge_push.sql exactly: unschedule-first
-- (idempotent), then schedule via pg_net.http_post.

CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

DO $$
BEGIN
    PERFORM cron.unschedule('atlas-checkin');
EXCEPTION
    WHEN OTHERS THEN
        NULL;
END;
$$;

SELECT cron.schedule(
    'atlas-checkin',
    '0 19 * * 0',
    $$
    SELECT net.http_post(
        url := current_setting('app.supabase_functions_base_url') || '/atlas-checkin',
        headers := jsonb_build_object(
            'Content-Type', 'application/json',
            'Authorization', 'Bearer ' || current_setting('app.truelayer_cron_secret')
        ),
        body := jsonb_build_object(
            'job', 'atlas-checkin',
            'scheduled_at', NOW()
        )
    ) AS request_id;
    $$
);

-- ═══════════════════════════════════════════════════════════════════════════
-- GOTCHA — MANUAL RE-POINT REQUIRED AFTER `db push` (known, not optional)
--
-- The `current_setting('app.*')` GUCs above are NOT configured in this project.
-- At cron runtime they raise "unrecognized configuration parameter", so the job
-- reports success (pg_cron only records that net.http_post was QUEUED) while
-- nothing is ever sent. Every live notify-* cron in prod was manually re-pointed
-- to a HARDCODED functions URL + Bearer secret, copied from a working sibling
-- job. The current_setting form is kept here only for parity with the sibling
-- migrations and to keep the secret out of the repo.
--
-- So after applying this migration, run (as the DB owner):
--
--   SELECT cron.schedule('atlas-checkin', '0 19 * * 0',
--     replace(command, 'notify-merchant-nudge', 'atlas-checkin'))
--   FROM cron.job WHERE jobname = 'notify-merchant-nudge';
--
-- Then verify the real HTTP status — `succeeded` in cron.job_run_details does
-- NOT mean the function answered 200:
--
--   SELECT status_code, content FROM net._http_response ORDER BY created DESC LIMIT 5;
--
-- ORDERING — CLIENT FIRST, THEN THE SWITCH:
--   Do NOT set ATLAS_CHECKIN_ENABLED=true until the app build that carries the
--   `atlas_checkin` push-routing (union member + tap case in app/_layout.tsx)
--   is live on the stores. Older builds no-op gracefully on the tap, but every
--   push sent to them is a wasted (and confusing) notification.
--
-- Also required before the feature does anything (kill switch is OFF by default):
--   supabase secrets set ATLAS_CHECKIN_ENABLED=true
--   supabase secrets set POSTHOG_PROJECT_API_KEY=<key>   -- else the server-side
--     'checkin_pushed' funnel event is a silent no-op (same var revenuecat-webhook uses)
--   supabase secrets set ATLAS_CHECKIN_CRON_SECRET=<same secret the cron sends>
--     (atlas-checkin falls back to TRUELAYER_CRON_SECRET via _shared/cronAuth.ts,
--      so copying a sibling job's Bearer works without setting a new secret)
-- ═══════════════════════════════════════════════════════════════════════════
