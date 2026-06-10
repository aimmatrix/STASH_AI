-- 20260610000001_enforce_pro_for_shared_goals.sql
--
-- SECURITY FIX (audit 2026-06-10) — HIGH.
-- "Shared goals" is a Stash Pro feature, but creation was gated ONLY in the UI
-- (app/(tabs)/goals/new.tsx shows a paywall on the toggle). The goals INSERT
-- RLS is just owner-row (auth.uid() = user_id) with no is_pro predicate — and
-- there are two OR'd permissive INSERT policies — so a tampered client or a
-- direct insert with the bundled anon key could create is_shared=true goals for
-- free and unlock the whole shared-goal surface (group chat, invites).
--
-- A BEFORE INSERT OR UPDATE trigger is the robust chokepoint: it enforces
-- regardless of which permissive policy admitted the row, and it also blocks
-- flipping an existing goal to is_shared=true via UPDATE. The entitlement check
-- mirrors _shared/auth.ts::requireProUser (is_pro + active-ish status +
-- period_end in the future) so it does NOT re-introduce the stale-Pro hole.
-- Editing an ALREADY-shared goal is never blocked (so a since-lapsed owner can
-- still manage goals they created).
--
-- Rollback:
--   DROP TRIGGER IF EXISTS trg_enforce_pro_for_shared_goal ON public.goals;
--   DROP FUNCTION IF EXISTS public.enforce_pro_for_shared_goal();

CREATE OR REPLACE FUNCTION public.enforce_pro_for_shared_goal()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_is_pro      boolean;
  v_period_end  timestamptz;
  v_status      text;
BEGIN
  -- Only gate the moment a goal BECOMES shared (created shared, or flipped
  -- false -> true). Plain edits to an existing shared goal pass straight through.
  IF NEW.is_shared IS TRUE AND (TG_OP = 'INSERT' OR OLD.is_shared IS DISTINCT FROM TRUE) THEN
    -- Server-trusted writers (service_role, cron/postgres) bypass the check.
    IF current_user IN ('authenticated', 'anon') THEN
      SELECT p.is_pro, p.subscription_current_period_end, p.subscription_status
        INTO v_is_pro, v_period_end, v_status
        FROM public.profiles p
        WHERE p.id = NEW.user_id;

      IF NOT (
        COALESCE(v_is_pro, FALSE)
        AND (v_status IS NULL OR v_status IN ('active', 'trialing', 'past_due'))
        AND (v_period_end IS NULL OR v_period_end > now())
      ) THEN
        RAISE EXCEPTION 'pro_required: shared goals require an active Stash Pro subscription'
          USING ERRCODE = 'check_violation';
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_pro_for_shared_goal ON public.goals;
CREATE TRIGGER trg_enforce_pro_for_shared_goal
  BEFORE INSERT OR UPDATE ON public.goals
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_pro_for_shared_goal();
