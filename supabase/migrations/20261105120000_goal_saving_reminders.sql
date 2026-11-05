-- ═══════════════════════════════════════════════════════════════════════════
-- Goal saving reminders: default-on push reminders for accepted goal plans
-- 2026-11-05
--
-- Apply BY NAME through MCP apply_migration (name: goal_saving_reminders), never
-- `supabase db push` (local migrations without a remote row). Release order (details in
-- docs/plans/goals-saving-reminders-contract.md):
--   1. this migration
--   2. deploy supabase/functions/goal-saving-reminders (verify_jwt=false, declared in config.toml).
--      It ships DORMANT: it does nothing until the secret GOAL_SAVING_REMINDERS_ENABLED='true'.
--   3. 20261105120100_goal_saving_reminders_cron.sql (the hourly job), only after step 2
--   4. the client OTA (toggle + notification routing)
--   5. set GOAL_SAVING_REMINDERS_ENABLED=true
--
-- Additive and backward compatible. No existing function signature changes and no
-- existing column changes meaning.
--
-- WHY A SEPARATE COLUMN (the old-client rule)
--   goal_plans.reminders is CHECK ('in_app','off') and every shipped client writes it
--   through save_goal_plan (always 'in_app' unless the user chose off). If the new push
--   preference lived in `reminders`, an old client re-saving a plan would silently
--   overwrite a user's choice. So the push preference is its own column,
--   goal_plans.push_reminders, which save_goal_plan never lists in its INSERT or its
--   ON CONFLICT DO UPDATE SET, so an old-client save leaves it untouched. It is changed
--   only by set_goal_plan_push_reminders below, which does not touch `revision`, so an
--   old client's optimistic-revision save never conflicts with a push toggle.
--   The sender treats reminders = 'off' OR push_reminders = false as off.
--
-- Existing plans: DEFAULT true means every existing active plan whose reminders is
-- 'in_app' becomes push-eligible (the owner decision is default-on), and existing
-- explicit offs are preserved by the backfill. The sender is dormant until its flag is
-- set, so the client can introduce the capability visibly BEFORE the first push.
--
-- Rollback (nothing else depends on these until the client ships):
--   select cron.unschedule('goal-saving-reminders');
--   select cron.unschedule('prune-goal-reminder-deliveries');
--   drop function if exists public.set_goal_plan_push_reminders(uuid, boolean);
--   drop table if exists public.goal_reminder_deliveries;
--   alter table public.user_notification_prefs drop column if exists notify_goal_reminders;
--   alter table public.goal_plans drop column if exists push_reminders;
-- ═══════════════════════════════════════════════════════════════════════════

-- ── 1. Per-plan push preference ─────────────────────────────────────────────
-- The backfill runs ONLY in the run that adds the column. A re-run must never re-read
-- reminders = 'off' written later by an old client and flip a push choice the user made
-- through set_goal_plan_push_reminders (the sender already treats reminders = 'off' as off).
DO $backfill$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'goal_plans' AND column_name = 'push_reminders'
    ) THEN
        ALTER TABLE public.goal_plans ADD COLUMN push_reminders boolean NOT NULL DEFAULT true;
        -- Respect every existing explicit off.
        UPDATE public.goal_plans SET push_reminders = false WHERE reminders = 'off';
    END IF;
END
$backfill$;

COMMENT ON COLUMN public.goal_plans.push_reminders IS
    'Phone reminder preference for this plan. Written ONLY by set_goal_plan_push_reminders(); '
    'save_goal_plan never touches it, so older clients cannot corrupt it. The sender treats '
    'reminders = ''off'' OR push_reminders = false as off. Default true.';

-- ── 2. Toggle RPC ───────────────────────────────────────────────────────────
-- Owner-only (auth.uid()), same style as set_goal_plan_snooze. Changes no money and no
-- schedule, and does NOT bump or require `revision`.
--   p_on = true : push on. If the plan was explicitly 'off' (older client or earlier choice),
--                 reminders is set back to 'in_app' as well, because turning reminders on
--                 is an explicit user action and the sender would otherwise still skip it.
--   p_on = false: push off. `reminders` is left alone so the in-app due state is unaffected.
CREATE OR REPLACE FUNCTION public.set_goal_plan_push_reminders(p_goal_id uuid, p_on boolean)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE v_uid uuid := auth.uid(); v_plan goal_plans%ROWTYPE;
BEGIN
    IF v_uid IS NULL THEN RETURN jsonb_build_object('error', 'not_authenticated'); END IF;
    IF p_on IS NULL THEN RETURN jsonb_build_object('error', 'invalid_value'); END IF;
    IF NOT public.is_goal_member(p_goal_id) THEN RETURN jsonb_build_object('error', 'goal_not_found'); END IF;
    UPDATE goal_plans
    SET push_reminders = p_on,
        reminders      = CASE WHEN p_on AND reminders = 'off' THEN 'in_app' ELSE reminders END,
        updated_at     = now()
    WHERE goal_id = p_goal_id AND user_id = v_uid AND status = 'active'
    RETURNING * INTO v_plan;
    IF NOT FOUND THEN RETURN jsonb_build_object('error', 'plan_not_found'); END IF;
    RETURN jsonb_build_object('success', true, 'plan', to_jsonb(v_plan));
END;
$function$;

-- PUBLIC execute leaks to anon (repo gotcha). Authenticated + service_role only.
REVOKE ALL ON FUNCTION public.set_goal_plan_push_reminders(uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_goal_plan_push_reminders(uuid, boolean) TO authenticated, service_role;

-- ── 3. Per-user master switch ───────────────────────────────────────────────
-- Same shape as notify_split_reminder / notify_app_update (table-level grants already
-- cover new columns). A missing user_notification_prefs row means "on".
ALTER TABLE public.user_notification_prefs
    ADD COLUMN IF NOT EXISTS notify_goal_reminders boolean NOT NULL DEFAULT true;

COMMENT ON COLUMN public.user_notification_prefs.notify_goal_reminders IS
    'When false, suppress every goal saving reminder push (goal-saving-reminders) for this user. Default true.';

-- ── 4. Delivery log (service role only) ─────────────────────────────────────
-- One row per (user, period_key). period_key is the user's LOCAL date (profiles.timezone,
-- default Europe/London) as 'YYYY-MM-DD', so it is both the once-a-day frequency cap and
-- the retry dedupe. The sender claims the row with INSERT ... ON CONFLICT DO NOTHING
-- BEFORE it sends and only sends if the claim inserted. Status:
--   claimed   = claimed, send not finished (also what a crash mid-send leaves behind)
--   sent      = Expo accepted at least one ticket
--   failed    = Expo answered and rejected every ticket
--   uncertain = Expo's answer was lost (network/HTTP failure); the push may or may not have
--               gone. NEVER resent: the unique key blocks it for the rest of the local day.
CREATE TABLE IF NOT EXISTS public.goal_reminder_deliveries (
    id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id    uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
    period_key text NOT NULL,
    goal_ids   uuid[] NOT NULL DEFAULT '{}',
    status     text NOT NULL DEFAULT 'claimed' CHECK (status IN ('claimed', 'sent', 'failed', 'uncertain')),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT goal_reminder_deliveries_user_period_key UNIQUE (user_id, period_key)
);

COMMENT ON TABLE public.goal_reminder_deliveries IS
    'Dedupe + delivery state for goal saving reminder pushes: one row per (user, local date). '
    'goal-saving-reminders inserts (claims) before sending and skips on conflict; it never resends '
    'an uncertain or claimed row. Holds goal ids only, never names or amounts. Service role only.';

CREATE INDEX IF NOT EXISTS goal_reminder_deliveries_created_idx
    ON public.goal_reminder_deliveries (created_at);

ALTER TABLE public.goal_reminder_deliveries ENABLE ROW LEVEL SECURITY;
-- No client policies: only the service role (which bypasses RLS) reads/writes.
REVOKE ALL ON public.goal_reminder_deliveries FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.goal_reminder_deliveries TO service_role;

-- ── 5. Cron: the nightly prune only ─────────────────────────────────────────
-- The hourly sender is scheduled by 20261105120100_goal_saving_reminders_cron.sql, applied
-- AFTER the function is deployed: a job that calls a function that isn't there records a
-- failed cron_http_calls row every hour, and each one becomes an ops alert.
CREATE EXTENSION IF NOT EXISTS pg_cron;

-- 60 days of history is plenty to answer "did this user get it?".
SELECT cron.unschedule('prune-goal-reminder-deliveries')
WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'prune-goal-reminder-deliveries');

SELECT cron.schedule(
    'prune-goal-reminder-deliveries',
    '55 3 * * *',
    $cron$ delete from public.goal_reminder_deliveries where created_at < now() - interval '60 days'; $cron$
);

NOTIFY pgrst, 'reload schema';
