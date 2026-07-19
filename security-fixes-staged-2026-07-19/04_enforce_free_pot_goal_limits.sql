-- Fix (revenue, HIGH): free-tier pot/goal caps were enforced ONLY client-side
-- (lib/subscription.ts FREE_LIMITS = { pots: 3, goals: 3 }). The actual writes
-- are direct client INSERTs to `pots`/`goals` with owner-only RLS and no count
-- limit, so a free user could POST straight to PostgREST and create unlimited
-- pots/goals. This mirrors the existing server gate
-- 20260530150000_obligations_insert_pro_only.sql.
--
-- Pro users (is_pro = true) are unlimited. Free users are capped at 3 each,
-- counting rows they OWN. Existing rows over the cap are grandfathered (the
-- BEFORE INSERT trigger only blocks NEW inserts). Keep the cap in sync with
-- lib/subscription.ts FREE_LIMITS if you change it there.

-- ── pots ─────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.enforce_free_pot_limit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public', 'pg_temp'
AS $$
DECLARE
  v_is_pro boolean;
  v_count  integer;
BEGIN
  SELECT COALESCE(is_pro, false) INTO v_is_pro FROM profiles WHERE id = NEW.user_id;
  IF COALESCE(v_is_pro, false) THEN
    RETURN NEW;
  END IF;
  SELECT COUNT(*) INTO v_count FROM pots WHERE user_id = NEW.user_id;
  IF v_count >= 3 THEN
    RAISE EXCEPTION 'free_limit_reached'
      USING HINT = 'Free plan is limited to 3 pots. Upgrade to Pro for unlimited.';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_free_pot_limit ON public.pots;
CREATE TRIGGER trg_enforce_free_pot_limit
  BEFORE INSERT ON public.pots
  FOR EACH ROW EXECUTE FUNCTION public.enforce_free_pot_limit();

-- ── goals ────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.enforce_free_goal_limit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public', 'pg_temp'
AS $$
DECLARE
  v_is_pro boolean;
  v_count  integer;
BEGIN
  SELECT COALESCE(is_pro, false) INTO v_is_pro FROM profiles WHERE id = NEW.user_id;
  IF COALESCE(v_is_pro, false) THEN
    RETURN NEW;
  END IF;
  SELECT COUNT(*) INTO v_count FROM goals WHERE user_id = NEW.user_id;
  IF v_count >= 3 THEN
    RAISE EXCEPTION 'free_limit_reached'
      USING HINT = 'Free plan is limited to 3 goals. Upgrade to Pro for unlimited.';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_free_goal_limit ON public.goals;
CREATE TRIGGER trg_enforce_free_goal_limit
  BEFORE INSERT ON public.goals
  FOR EACH ROW EXECUTE FUNCTION public.enforce_free_goal_limit();
