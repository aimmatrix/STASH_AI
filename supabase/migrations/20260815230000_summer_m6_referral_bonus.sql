-- ============================================================================
-- Summer Challenge — M6: referral points trigger + budget-bonus seed
-- ============================================================================
-- Referral hook (spec §referral): when a referred user's redemption stamps
-- referral_reward_granted_at (NULL→set on the REFEREE's profiles row, with
-- referred_by = the referrer), the referrer earns +referral_points toward the
-- board, capped at referral_week_cap per Europe/London week.
--
-- This is a NEW trigger BESIDE trg_notify_referral_reward — the notify
-- trigger is untouched. And unlike the notify path, this one must NEVER be
-- able to break the redemption RPC: the whole body is wrapped in an
-- exception guard that degrades to a warning. A missed +8 is a support
-- ticket; a failed redemption is a broken signup.

INSERT INTO summer_config (key, value) VALUES
    ('budget_bonus_points', '20')
ON CONFLICT (key) DO NOTHING;

CREATE OR REPLACE FUNCTION public.summer_referral_award()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_day     TEXT;
    v_week    TEXT;
    v_start   TEXT;
    v_end     TEXT;
    v_squad   UUID;
    v_pts     INT;
    v_cap     INT;
    v_current INT;
    v_award   INT;
BEGIN
    -- Same firing condition as the notify trigger: first grant only.
    IF OLD.referral_reward_granted_at IS NOT NULL
       OR NEW.referral_reward_granted_at IS NULL
       OR NEW.referred_by IS NULL THEN
        RETURN NEW;
    END IF;

    BEGIN
        IF COALESCE((SELECT value FROM summer_config WHERE key = 'active'), 'false'::jsonb) <> 'true'::jsonb THEN
            RETURN NEW;
        END IF;

        v_day  := to_char((now() AT TIME ZONE 'Europe/London')::date, 'YYYY-MM-DD');
        -- date_trunc('week') is ISO — Monday, matching weekKeyFor().
        v_week := to_char(date_trunc('week', (now() AT TIME ZONE 'Europe/London')::date)::date, 'YYYY-MM-DD');
        v_start := (SELECT value #>> '{}' FROM summer_config WHERE key = 'season_start');
        v_end   := (SELECT value #>> '{}' FROM summer_config WHERE key = 'season_end');
        IF v_start IS NULL OR v_end IS NULL OR v_day < v_start OR v_day > v_end THEN
            RETURN NEW;
        END IF;

        -- Referrer must be an active (unbanned) participant. Squad members'
        -- referral points carry their squad_id so squad boards benefit too.
        SELECT squad_id INTO v_squad
        FROM summer_participants
        WHERE user_id = NEW.referred_by
          AND (banned_until IS NULL OR banned_until < now());
        IF NOT FOUND THEN
            RETURN NEW;
        END IF;

        v_pts := COALESCE((SELECT (value)::int FROM summer_config WHERE key = 'referral_points'), 8);
        v_cap := COALESCE((SELECT (value)::int FROM summer_config WHERE key = 'referral_week_cap'), 40);

        SELECT COALESCE(SUM(points), 0) INTO v_current
        FROM summer_points_ledger
        WHERE user_id = NEW.referred_by
          AND week_key = v_week
          AND source = 'referral';

        v_award := LEAST(v_pts, GREATEST(v_cap - v_current, 0));
        IF v_award > 0 THEN
            INSERT INTO summer_points_ledger (
                user_id, squad_id, day_key, week_key, source, ref_id, points
            ) VALUES (
                NEW.referred_by, v_squad, v_day, v_week, 'referral', NEW.id, v_award
            );
        END IF;
    EXCEPTION WHEN OTHERS THEN
        RAISE WARNING 'summer_referral_award skipped for referee %: %', NEW.id, SQLERRM;
    END;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_summer_referral_award ON profiles;
CREATE TRIGGER trg_summer_referral_award
    AFTER UPDATE OF referral_reward_granted_at ON profiles
    FOR EACH ROW EXECUTE FUNCTION public.summer_referral_award();
