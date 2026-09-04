-- ============================================================================
-- Giveaway launch hardening (2026-09-04 audit, docs/GIVEAWAY_BTS_2026.md)
-- ============================================================================
-- Three closes found in the pre-launch cheat audit. All additive; the
-- giveaway functions are the live definitions (pulled 2026-09-04 and verified
-- identical to migration 20260904100000) with one-line changes each.
--
-- 1. profiles: BEFORE INSERT guard. `authenticated` holds table-level DELETE
--    and INSERT on profiles under the "Users manage own profile" policy, so a
--    user can DELETE their own row and INSERT it again with any column set —
--    referred_by (self-referral: +1 giveaway point per logged day for 5 days,
--    plus the referral ring), referral_reward_granted_at, and every
--    entitlement column (free Pro once the promo grant lapses). The UPDATE
--    path has had guard_profile_entitlement_columns since the referral
--    system shipped; the INSERT path had nothing. Same column list, reset to
--    the column defaults. Named so it sorts BEFORE trg_promo_grant_on_signup
--    (triggers fire alphabetically), so the promo still applies afterwards.
-- 2. giveaway_on_transaction_insert: refuse referral credit when the referee
--    IS the referrer (belt for any row inserted before guard 1).
-- 3. giveaway_quests_sync: the "Import a statement or link a bank" quest now
--    also counts rows the statement SCANNER writes (source='statement_scan',
--    tagged by lib/scanTransactions.ts from this build). Live had ZERO
--    'statement_import' rows across 267 profiles: the scanner — the main
--    import path, and the whole of statement-first onboarding — inserted
--    untagged ('manual') rows, so the quest was unreachable for anyone who
--    had not linked a bank.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. profiles INSERT guard
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.guard_profile_insert_columns()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = 'public', 'pg_temp' AS $$
BEGIN
    -- Mirrors guard_profile_entitlement_columns (BEFORE UPDATE). Server-side
    -- writers (handle_new_user, redeem_referral, the edge functions) run as
    -- postgres / service_role and are untouched.
    IF current_user IN ('authenticated', 'anon') THEN
        NEW.is_pro                          := false;
        NEW.subscription_status             := 'inactive';
        NEW.subscription_current_period_end := NULL;
        NEW.subscription_tier               := 'free';
        NEW.subscription_expires_at         := NULL;
        NEW.solon_free_call_used            := false;
        NEW.solon_free_call_used_at         := NULL;
        NEW.referral_pro_until              := NULL;
        NEW.referred_by                     := NULL;
        NEW.referral_reward_granted_at      := NULL;
        NEW.complaint_free_used             := false;
        NEW.complaint_free_used_at          := NULL;
        NEW.points_pro_until                := NULL;
        NEW.family_pro_until                := NULL;
        NEW.retention_pro_until             := NULL;
        NEW.retention_granted_at            := NULL;
        NEW.retention_reason                := NULL;
    END IF;
    RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.guard_profile_insert_columns() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_a_guard_profile_insert ON public.profiles;
CREATE TRIGGER trg_a_guard_profile_insert
    BEFORE INSERT ON public.profiles
    FOR EACH ROW EXECUTE FUNCTION public.guard_profile_insert_columns();

-- ---------------------------------------------------------------------------
-- 2. Transaction trigger: no self-referral credit
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.giveaway_on_transaction_insert()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = 'public', 'pg_temp' AS $$
DECLARE
    v_actor        uuid := auth.uid();
    v_phase        text;
    v_tz           text;
    v_day          text;
    v_streak       int;
    v_bonuses      jsonb;
    v_bonus        int;
    v_referrer     uuid;
    v_ref_granted  timestamptz;
    v_start        timestamptz;
    v_referee_days int;
    v_ref_earned   int;
BEGIN
    -- Independent subtransactions on purpose (see the original migration): a
    -- failure in the streak or referral block must never undo the logger's
    -- own daily point.

    -- ── Block 1: the logger's own daily point ───────────────────────────────
    BEGIN
        IF COALESCE(NEW.source, 'manual') = 'statement_import' THEN RETURN NEW; END IF;
        IF COALESCE(NEW.type, 'expense') = 'transfer' THEN RETURN NEW; END IF;
        IF COALESCE(NEW.category, '') = 'Goal' OR COALESCE(NEW.amount, 0) = 0 THEN RETURN NEW; END IF;
        IF v_actor IS NULL OR v_actor <> NEW.user_id THEN RETURN NEW; END IF;

        -- 'main' or 'retention'; NULL = off / outside both windows.
        v_phase := public.giveaway_phase(now());
        IF v_phase IS NULL THEN RETURN NEW; END IF;

        -- Day key from the timezone PINNED on the entry ONLY. The original
        -- fell back to the live profile timezone, which authenticated can
        -- UPDATE at will — with streak milestones now paying out, flipping
        -- between UTC+14 and UTC-11 around midnight would back-fill a missed
        -- day and keep a "consecutive" run that was actually broken. The pin
        -- is written with a London default by giveaway_enter (below), and
        -- giveaway_day_key falls back to London for any blank.
        SELECT ge.timezone INTO v_tz
          FROM public.giveaway_entries ge WHERE ge.user_id = NEW.user_id;
        IF NOT FOUND THEN RETURN NEW; END IF;   -- not entered
        v_day := public.giveaway_day_key(now(), v_tz);

        INSERT INTO public.giveaway_points_ledger (user_id, day_key, source, dedupe_key, points, phase)
        VALUES (NEW.user_id, v_day, 'daily_log', 'daily:' || v_day, public.giveaway_cfg_int('daily_points', 1), v_phase)
        ON CONFLICT (user_id, dedupe_key) DO NOTHING;
        IF NOT FOUND THEN RETURN NEW; END IF;   -- already earned today
    EXCEPTION WHEN OTHERS THEN
        RAISE WARNING 'giveaway daily point skipped for %: %', NEW.user_id, SQLERRM;
        RETURN NEW;
    END;

    -- Streaks and referral credit belong to the MacBook draw only. The
    -- retention draw is daily_log rows, nothing else.
    IF v_phase <> 'main' THEN RETURN NEW; END IF;

    -- ── Block 1b: streak milestone bonus (once per milestone) ───────────────
    BEGIN
        -- Length of the run of consecutive logged days ending today. Ordering
        -- the user's day keys newest-first, the k-th row (0-based) is exactly
        -- k days back for as long as the run is unbroken; (back - k) is
        -- non-decreasing, so counting rows where they are equal is the run.
        SELECT COUNT(*) INTO v_streak
          FROM (
              SELECT (v_day::date - d.day_key::date) AS back,
                     ROW_NUMBER() OVER (ORDER BY d.day_key DESC) - 1 AS rn
                FROM public.giveaway_points_ledger d
               WHERE d.user_id = NEW.user_id AND d.source = 'daily_log' AND d.day_key <= v_day
          ) s
         WHERE s.back = s.rn;

        SELECT value INTO v_bonuses FROM public.giveaway_config WHERE key = 'streak_bonuses';
        IF v_bonuses IS NOT NULL AND jsonb_typeof(v_bonuses) = 'object' AND v_bonuses ? v_streak::text THEN
            v_bonus := NULLIF(v_bonuses ->> v_streak::text, '')::int;
            IF COALESCE(v_bonus, 0) > 0 THEN
                INSERT INTO public.giveaway_points_ledger (user_id, day_key, source, dedupe_key, points, phase)
                VALUES (NEW.user_id, v_day, 'streak', 'streak:' || v_streak::text, v_bonus, 'main')
                ON CONFLICT (user_id, dedupe_key) DO NOTHING;
            END IF;
        END IF;
    EXCEPTION WHEN OTHERS THEN
        RAISE WARNING 'giveaway streak bonus skipped for %: %', NEW.user_id, SQLERRM;
    END;

    -- ── Block 2: referral credit to the REFERRER ────────────────────────────
    BEGIN
        SELECT referred_by, referral_reward_granted_at INTO v_referrer, v_ref_granted
          FROM public.profiles WHERE id = NEW.user_id;
        IF v_referrer IS NULL OR v_ref_granted IS NULL THEN RETURN NEW; END IF;
        -- A profile row can be re-inserted by its own user (table-level INSERT
        -- grant); the BEFORE INSERT guard below now strips referred_by on that
        -- path, and this is the belt for any row that predates it.
        IF v_referrer = NEW.user_id THEN RETURN NEW; END IF;
        SELECT (value #>> '{}')::timestamptz INTO v_start FROM public.giveaway_config WHERE key = 'starts_at';
        IF v_start IS NULL OR v_ref_granted < v_start THEN RETURN NEW; END IF;
        IF NOT EXISTS (SELECT 1 FROM public.giveaway_entries WHERE user_id = v_referrer) THEN RETURN NEW; END IF;

        SELECT COUNT(*) INTO v_referee_days FROM public.giveaway_points_ledger
         WHERE user_id = NEW.user_id AND source = 'daily_log';
        IF v_referee_days > public.giveaway_cfg_int('referral_days', 5) THEN RETURN NEW; END IF;

        SELECT COALESCE(SUM(points), 0) INTO v_ref_earned FROM public.giveaway_points_ledger
         WHERE user_id = v_referrer AND source = 'referral_day';
        IF v_ref_earned >= public.giveaway_cfg_int('referral_points_cap', 50) THEN RETURN NEW; END IF;

        INSERT INTO public.giveaway_points_ledger (user_id, day_key, source, ref_id, dedupe_key, points, phase)
        VALUES (v_referrer, v_day, 'referral_day', NEW.user_id,
                'ref:' || NEW.user_id::text || ':' || v_day,
                public.giveaway_cfg_int('referral_day_points', 1), 'main')
        ON CONFLICT (user_id, dedupe_key) DO NOTHING;
    EXCEPTION WHEN OTHERS THEN
        RAISE WARNING 'giveaway referral credit skipped for %: %', NEW.user_id, SQLERRM;
    END;

    RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.giveaway_on_transaction_insert() FROM PUBLIC, anon, authenticated;
-- Trigger binding unchanged (trg_giveaway_on_transaction_insert).

-- ---------------------------------------------------------------------------
-- 3. Quests: scanned statements count for "connect"
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.giveaway_quests_sync(p_user_id UUID)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = 'public', 'pg_temp' AS $$
DECLARE
    v_phase     text := public.giveaway_phase(now());
    v_entered   boolean;
    v_tz        text;
    v_day       text;
    v_anchor    text;
    v_points    jsonb;
    v_bonuses   jsonb;
    v_code      text;
    v_ready     boolean;
    v_pts       int;
    v_quests    jsonb := '[]'::jsonb;
    v_streak    int := 0;
    v_earned    jsonb;
BEGIN
    IF p_user_id IS NULL THEN
        RETURN jsonb_build_object('phase', v_phase, 'quests', '[]'::jsonb,
                                  'streak', jsonb_build_object('current', 0, 'bonuses', '{}'::jsonb, 'earned', '[]'::jsonb));
    END IF;

    -- Pinned entry timezone only (same reasoning as the trigger); blank →
    -- London inside giveaway_day_key. Not-entered users get London too, which
    -- only affects the display anchor — nothing is awarded for them.
    SELECT ge.timezone INTO v_tz FROM public.giveaway_entries ge WHERE ge.user_id = p_user_id;
    v_entered := FOUND;
    v_day := public.giveaway_day_key(now(), v_tz);

    SELECT value INTO v_points FROM public.giveaway_config WHERE key = 'quest_points';
    IF v_points IS NULL OR jsonb_typeof(v_points) <> 'object' THEN
        v_points := '{"connect": 5, "budget": 3, "goal": 3, "notifications": 3}'::jsonb;
    END IF;

    -- Fixed order = display order. Each check is scoped to p_user_id
    -- explicitly because SECURITY DEFINER bypasses RLS.
    FOREACH v_code IN ARRAY ARRAY['connect', 'budget', 'goal', 'notifications'] LOOP
        v_ready := CASE v_code
            WHEN 'connect' THEN
                EXISTS (SELECT 1 FROM public.transactions t
                         WHERE t.user_id = p_user_id AND t.source IN ('statement_import', 'statement_scan'))
                OR EXISTS (SELECT 1 FROM public.bank_connections b
                            WHERE b.user_id = p_user_id AND b.status = 'active')
            WHEN 'budget' THEN
                EXISTS (SELECT 1 FROM public.profiles p
                         WHERE p.id = p_user_id AND COALESCE(p.monthly_budget, 0) > 0)
            WHEN 'goal' THEN
                EXISTS (SELECT 1 FROM public.goals g
                         WHERE g.user_id = p_user_id AND g.target_date IS NOT NULL AND g.archived_at IS NULL)
            WHEN 'notifications' THEN
                EXISTS (SELECT 1 FROM public.push_tokens k WHERE k.user_id = p_user_id)
            ELSE false
        END;
        v_pts := COALESCE(NULLIF(v_points ->> v_code, '')::int, 0);

        IF v_ready AND v_entered AND v_phase = 'main' AND v_pts > 0 THEN
            INSERT INTO public.giveaway_points_ledger (user_id, day_key, source, dedupe_key, points, phase)
            VALUES (p_user_id, v_day, 'quest', 'quest:' || v_code, v_pts, 'main')
            ON CONFLICT (user_id, dedupe_key) DO NOTHING;
        END IF;

        v_quests := v_quests || jsonb_build_object(
            'code',   v_code,
            'points', v_pts,
            'done',   EXISTS (SELECT 1 FROM public.giveaway_points_ledger l
                               WHERE l.user_id = p_user_id AND l.dedupe_key = 'quest:' || v_code),
            'ready',  v_ready
        );
    END LOOP;

    -- Streak for display: the run ending today, or ending yesterday when today
    -- is not logged yet (so a live streak does not read as 0 before the day's
    -- first spend). Same formula as the trigger.
    IF v_entered THEN
        v_anchor := CASE WHEN EXISTS (SELECT 1 FROM public.giveaway_points_ledger l
                                       WHERE l.user_id = p_user_id AND l.dedupe_key = 'daily:' || v_day)
                         THEN v_day ELSE to_char(v_day::date - 1, 'YYYY-MM-DD') END;
        SELECT COUNT(*) INTO v_streak
          FROM (
              SELECT (v_anchor::date - d.day_key::date) AS back,
                     ROW_NUMBER() OVER (ORDER BY d.day_key DESC) - 1 AS rn
                FROM public.giveaway_points_ledger d
               WHERE d.user_id = p_user_id AND d.source = 'daily_log' AND d.day_key <= v_anchor
          ) s
         WHERE s.back = s.rn;
    END IF;

    SELECT value INTO v_bonuses FROM public.giveaway_config WHERE key = 'streak_bonuses';
    IF v_bonuses IS NULL OR jsonb_typeof(v_bonuses) <> 'object' THEN v_bonuses := '{}'::jsonb; END IF;

    SELECT COALESCE(jsonb_agg(substr(l.dedupe_key, 8)::int ORDER BY substr(l.dedupe_key, 8)::int), '[]'::jsonb)
      INTO v_earned
      FROM public.giveaway_points_ledger l
     WHERE l.user_id = p_user_id AND l.source = 'streak';

    RETURN jsonb_build_object(
        'phase',  v_phase,
        'quests', v_quests,
        'streak', jsonb_build_object('current', COALESCE(v_streak, 0), 'bonuses', v_bonuses, 'earned', v_earned)
    );
END;
$$;
REVOKE ALL ON FUNCTION public.giveaway_quests_sync(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.giveaway_quests_sync(UUID) TO service_role;

NOTIFY pgrst, 'reload schema';
