-- ============================================================================
-- Giveaway Option A: setup quests + streak bonuses + retention draw
-- (docs/GIVEAWAY_BTS_2026.md, extends 20260903100000_giveaway_bts_2026.sql)
-- ============================================================================
-- ADDITIVE. Every new point source is either ONE-TIME per user (quests,
-- streak milestones) or already daily-capped (daily_log), so the farm ceiling
-- per account rises by a fixed, small amount. Writes stay service-role /
-- trigger only; clients still only read their own ledger rows.
--
--   quest    +5 connect        a statement import or an active bank connection
--            +3 budget         profiles.monthly_budget > 0
--            +3 goal           an unarchived goal with a target_date
--            +3 notifications  a push token registered for the user
--            Awarded on STATE (not on the event) by giveaway_quests_sync, which
--            the giveaway edge function calls on every status/enter. Existing
--            users who already did the thing get it too — fair, and it removes
--            the "delete and redo it" farm.
--   streak   +3 / +5 / +8 when a run of CONSECUTIVE logged days first reaches
--            7 / 14 / 30 (giveaway_config.streak_bonuses). Once per milestone
--            for the whole giveaway: breaking and rebuilding a streak does not
--            pay twice.
--   retention draw  a second, smaller prize (giveaway_config.retention_prize)
--            drawn from daily_log rows logged AFTER the main window closes and
--            before retention_ends_at. Rows carry `phase` so the main ticket
--            space is frozen at ends_at by construction — nothing but a founder
--            adjustment can add a 'main' row after that instant — and `active`
--            can stay true through the retention window.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. Ledger: new sources + phase tag
-- ---------------------------------------------------------------------------
ALTER TABLE public.giveaway_points_ledger
    DROP CONSTRAINT IF EXISTS giveaway_points_ledger_source_check;
ALTER TABLE public.giveaway_points_ledger
    ADD CONSTRAINT giveaway_points_ledger_source_check
    CHECK (source IN ('entry', 'daily_log', 'referral_day', 'adjustment', 'quest', 'streak'));

-- 'main' = counts for the MacBook draw; 'retention' = counts for the second
-- draw only. Set by the trigger from giveaway_phase(now()); every other writer
-- (entry, quests, streak, adjustment) is main-only.
ALTER TABLE public.giveaway_points_ledger
    ADD COLUMN IF NOT EXISTS phase TEXT NOT NULL DEFAULT 'main'
    CHECK (phase IN ('main', 'retention'));

COMMENT ON COLUMN public.giveaway_points_ledger.dedupe_key IS
    'entry | daily:<day> | ref:<friend>:<day> | adj:<uuid> | quest:<code> | streak:<days>';

-- ---------------------------------------------------------------------------
-- 2. Config (all tunable live, no build needed)
-- ---------------------------------------------------------------------------
INSERT INTO public.giveaway_config (key, value) VALUES
    ('quest_points',       '{"connect": 5, "budget": 3, "goal": 3, "notifications": 3}'),
    ('streak_bonuses',     '{"7": 3, "14": 5, "30": 8}'),
    -- Ships DISABLED (JSON null). Enable at launch with e.g.
    --   UPDATE giveaway_config SET value = '"2026-11-11T00:00:00Z"' WHERE key = 'retention_ends_at';
    -- once the build that understands `phase` has real adoption: an old build
    -- in the retention window keeps showing "+1 today" against a frozen main
    -- total, which is a lie we would rather not tell.
    ('retention_ends_at',  'null'),
    ('retention_prize',    '"1 year of Stash Pro"')
ON CONFLICT (key) DO NOTHING;

-- ---------------------------------------------------------------------------
-- 3. Phase: which draw a point minted right now belongs to
-- ---------------------------------------------------------------------------
-- NULL when the giveaway is off or outside both windows. giveaway_is_live()
-- is kept unchanged (= phase 'main') for anything else that calls it.
CREATE OR REPLACE FUNCTION public.giveaway_phase(p_at TIMESTAMPTZ DEFAULT now())
RETURNS TEXT LANGUAGE sql STABLE SET search_path = '' AS $$
    SELECT CASE
        WHEN NOT COALESCE((SELECT value = 'true'::jsonb FROM public.giveaway_config WHERE key = 'active'), false) THEN NULL
        WHEN p_at >= COALESCE((SELECT (value #>> '{}')::timestamptz FROM public.giveaway_config WHERE key = 'starts_at'), 'infinity'::timestamptz)
         AND p_at <  COALESCE((SELECT (value #>> '{}')::timestamptz FROM public.giveaway_config WHERE key = 'ends_at'), '-infinity'::timestamptz)
            THEN 'main'
        WHEN p_at >= COALESCE((SELECT (value #>> '{}')::timestamptz FROM public.giveaway_config WHERE key = 'ends_at'), 'infinity'::timestamptz)
         AND p_at <  COALESCE((SELECT NULLIF(value, 'null'::jsonb) #>> '{}' FROM public.giveaway_config WHERE key = 'retention_ends_at')::timestamptz, '-infinity'::timestamptz)
            THEN 'retention'
        ELSE NULL
    END;
$$;
REVOKE ALL ON FUNCTION public.giveaway_phase(TIMESTAMPTZ) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.giveaway_phase(TIMESTAMPTZ) TO service_role;

-- ---------------------------------------------------------------------------
-- 4. Scores view: quest/streak sums, main-vs-retention split
-- ---------------------------------------------------------------------------
-- `points` keeps its meaning (tickets in the MAIN draw) so rank, leaderboard
-- and giveaway_pick_winner('seed') are unchanged; daily_points is now the
-- main-phase count only, and retention_points is the second draw's tickets.
CREATE OR REPLACE VIEW public.giveaway_scores AS
WITH eff AS (
    SELECT e.user_id, e.colour, e.entered_at, e.risk_score,
           CASE
               WHEN e.review_verdict = 'exclude' THEN 'excluded'
               WHEN e.review_verdict = 'clear'   THEN 'ok'
               ELSE e.risk_level
           END AS effective_level
    FROM public.giveaway_entries e
),
excluded AS (
    SELECT user_id FROM eff WHERE effective_level = 'excluded'
),
led AS (
    SELECT l.user_id,
           SUM(l.points) FILTER (WHERE l.source = 'entry')                              AS entry_points,
           SUM(l.points) FILTER (WHERE l.source = 'daily_log' AND l.phase = 'main')      AS daily_points,
           SUM(l.points) FILTER (WHERE l.source = 'daily_log' AND l.phase = 'retention') AS retention_points,
           SUM(l.points) FILTER (WHERE l.source = 'quest')                              AS quest_points,
           SUM(l.points) FILTER (WHERE l.source = 'streak')                             AS streak_points,
           SUM(l.points) FILTER (WHERE l.source = 'adjustment')                         AS adjustment_points,
           SUM(l.points) FILTER (WHERE l.source = 'referral_day'
                                   AND NOT EXISTS (SELECT 1 FROM excluded x WHERE x.user_id = l.ref_id)) AS referral_points,
           SUM(l.points) FILTER (WHERE l.source = 'referral_day'
                                   AND EXISTS (SELECT 1 FROM excluded x WHERE x.user_id = l.ref_id))     AS voided_referral_points,
           COUNT(DISTINCT l.ref_id) FILTER (WHERE l.source = 'referral_day'
                                   AND NOT EXISTS (SELECT 1 FROM excluded x WHERE x.user_id = l.ref_id)) AS friends_credited
    FROM public.giveaway_points_ledger l
    GROUP BY l.user_id
)
SELECT eff.user_id,
       eff.colour,
       eff.entered_at,
       eff.effective_level,
       eff.risk_score,
       p.age,
       -- Age policy unchanged: a KNOWN age below min_age cannot win; NULL/0 is
       -- unknown and is proven from the winner dossier before shipping.
       (eff.effective_level <> 'excluded'
        AND (p.age IS NULL OR p.age <= 0 OR p.age >= public.giveaway_cfg_int('min_age', 16))) AS eligible,
       COALESCE(led.entry_points, 0)::int           AS entry_points,
       COALESCE(led.daily_points, 0)::int           AS daily_points,
       COALESCE(led.referral_points, 0)::int        AS referral_points,
       COALESCE(led.voided_referral_points, 0)::int AS voided_referral_points,
       COALESCE(led.adjustment_points, 0)::int      AS adjustment_points,
       COALESCE(led.friends_credited, 0)::int       AS friends_credited,
       GREATEST(COALESCE(led.entry_points, 0) + COALESCE(led.daily_points, 0)
              + COALESCE(led.referral_points, 0) + COALESCE(led.adjustment_points, 0)
              + COALESCE(led.quest_points, 0) + COALESCE(led.streak_points, 0), 0)::int AS points,
       -- New columns must come AFTER every existing one: CREATE OR REPLACE
       -- VIEW may only append (42P16 "cannot change name of view column"
       -- otherwise — caught in the BEGIN/ROLLBACK dry run on live).
       COALESCE(led.quest_points, 0)::int           AS quest_points,
       COALESCE(led.streak_points, 0)::int          AS streak_points,
       COALESCE(led.retention_points, 0)::int       AS retention_points
FROM eff
JOIN public.profiles p ON p.id = eff.user_id
LEFT JOIN led ON led.user_id = eff.user_id;

-- CREATE OR REPLACE VIEW keeps existing grants, but restate the intent.
REVOKE ALL ON public.giveaway_scores FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.giveaway_scores TO service_role;

-- ---------------------------------------------------------------------------
-- 5. Transaction trigger: phase tag, streak milestone, main-only referral
-- ---------------------------------------------------------------------------
-- Live definition pulled 2026-09-03 and verified identical to the repo before
-- this replace. Blocks 1 and 2 are the original; block 1b is new.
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
-- 6. Quests: award on state, report state (service role only)
-- ---------------------------------------------------------------------------
-- Called by the giveaway edge function on every status/enter for the calling
-- user. Awards any newly-satisfied quest while the MAIN window is open and the
-- user is entered; always returns the current quest + streak picture so the
-- client renders ticks/CTAs from the server, never from its own rules.
--
--   { "phase": "main"|"retention"|null,
--     "quests": [ {"code","points","done","ready"} ... ],   -- done = awarded, ready = condition true now
--     "streak": { "current": n, "bonuses": {"7":3,...}, "earned": [7,14] } }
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
                         WHERE t.user_id = p_user_id AND t.source = 'statement_import')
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

-- ---------------------------------------------------------------------------
-- 7. Draw: same deterministic pick, now per phase
-- ---------------------------------------------------------------------------
-- Replaced (not overloaded): a second signature would leave the old 1-arg
-- function in place and make giveaway_pick_winner('seed') ambiguous to read.
-- giveaway_pick_winner('seed') still works via the default and is the MacBook
-- draw; giveaway_pick_winner('seed', 'retention') is the second draw over
-- retention_points. Both use the same eligibility (not excluded, age rule).
DROP FUNCTION IF EXISTS public.giveaway_pick_winner(TEXT);
CREATE OR REPLACE FUNCTION public.giveaway_pick_winner(p_seed TEXT, p_phase TEXT DEFAULT 'main')
RETURNS JSONB LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = 'public', 'pg_temp' AS $$
DECLARE
    v_total   bigint;
    v_ticket  bigint;
    v_winner  uuid;
    v_points  int;
    v_entries int;
BEGIN
    IF COALESCE(p_seed, '') = '' THEN RETURN jsonb_build_object('ok', false, 'status', 'seed_required'); END IF;
    IF p_phase NOT IN ('main', 'retention') THEN RETURN jsonb_build_object('ok', false, 'status', 'invalid_phase'); END IF;

    -- Different seed space per phase: the same published seed must not pick
    -- the same ticket index in both draws.
    WITH tickets AS (
        SELECT user_id,
               CASE WHEN p_phase = 'main' THEN points ELSE retention_points END AS pts
          FROM public.giveaway_scores WHERE eligible
    )
    SELECT COALESCE(SUM(pts), 0), COUNT(*) INTO v_total, v_entries FROM tickets WHERE pts > 0;
    IF v_total <= 0 THEN RETURN jsonb_build_object('ok', false, 'status', 'no_tickets', 'phase', p_phase); END IF;

    v_ticket := (('x' || substr(encode(extensions.digest(p_phase || ':' || p_seed, 'sha256'), 'hex'), 1, 12))::bit(48)::bigint) % v_total;

    SELECT user_id, pts INTO v_winner, v_points
      FROM (
          SELECT user_id, pts, SUM(pts) OVER (ORDER BY user_id) AS cum
            FROM (
                SELECT user_id,
                       CASE WHEN p_phase = 'main' THEN points ELSE retention_points END AS pts
                  FROM public.giveaway_scores WHERE eligible
            ) x
           WHERE pts > 0
      ) t
     WHERE cum > v_ticket
     ORDER BY cum
     LIMIT 1;

    RETURN jsonb_build_object(
        'ok', true, 'status', 'picked', 'phase', p_phase,
        'seed', p_seed, 'ticket', v_ticket, 'total_tickets', v_total,
        'eligible_entries', v_entries, 'winner_user_id', v_winner, 'winner_points', v_points
    );
END;
$$;
REVOKE ALL ON FUNCTION public.giveaway_pick_winner(TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.giveaway_pick_winner(TEXT, TEXT) TO service_role;

-- ---------------------------------------------------------------------------
-- 8. Entry: pin a NON-BLANK timezone
-- ---------------------------------------------------------------------------
-- Live 2026-09-03: 217 of 265 profiles have a NULL/empty timezone, so the
-- original pin was blank for most entrants and every day-key computation fell
-- through to the client-writable live profile (see the trigger note). Pin
-- Europe/London explicitly when the profile has nothing — giveaway_entries is
-- empty on live, so no backfill. Only the INSERT line changes; live definition
-- pulled and verified identical to the repo before this replace.
CREATE OR REPLACE FUNCTION public.giveaway_enter(p_user_id UUID, p_colour TEXT)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = 'public', 'pg_temp' AS $$
DECLARE
    v_active   boolean;
    v_colours  jsonb;
    v_new      boolean;
    v_tz       text;
    v_entry_tz text;
    v_ends     timestamptz;
    v_age      int;
    v_min_age  int;
BEGIN
    IF p_user_id IS NULL THEN RETURN jsonb_build_object('ok', false, 'status', 'unauthenticated'); END IF;
    SELECT value = 'true'::jsonb INTO v_active FROM public.giveaway_config WHERE key = 'active';
    IF NOT COALESCE(v_active, false) THEN RETURN jsonb_build_object('ok', false, 'status', 'inactive'); END IF;

    -- Entry BEFORE starts_at is allowed (pre-launch teaser); entry AFTER
    -- ends_at is not — that includes the whole retention window, where the
    -- edge function already returns {active:false} to non-entrants.
    SELECT (value #>> '{}')::timestamptz INTO v_ends FROM public.giveaway_config WHERE key = 'ends_at';
    IF v_ends IS NOT NULL AND now() >= v_ends THEN
        RETURN jsonb_build_object('ok', false, 'status', 'closed');
    END IF;

    SELECT value INTO v_colours FROM public.giveaway_config WHERE key = 'colours';
    IF v_colours IS NULL OR NOT (v_colours ? p_colour) THEN
        RETURN jsonb_build_object('ok', false, 'status', 'invalid_colour');
    END IF;

    SELECT p.timezone, p.age INTO v_tz, v_age FROM public.profiles p WHERE p.id = p_user_id;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('ok', false, 'status', 'profile_pending');
    END IF;

    v_min_age := public.giveaway_cfg_int('min_age', 16);
    IF v_age IS NOT NULL AND v_age > 0 AND v_age < v_min_age THEN
        RETURN jsonb_build_object('ok', false, 'status', 'underage');
    END IF;

    -- timezone is written on INSERT only; the DO UPDATE deliberately leaves it
    -- alone so a colour change never re-keys the user's days (M8).
    INSERT INTO public.giveaway_entries AS ge (user_id, colour, timezone)
    VALUES (p_user_id, p_colour, COALESCE(NULLIF(v_tz, ''), 'Europe/London'))
    ON CONFLICT (user_id) DO UPDATE SET colour = EXCLUDED.colour, updated_at = now()
    RETURNING (ge.xmax = 0), ge.timezone INTO v_new, v_entry_tz;

    INSERT INTO public.giveaway_points_ledger (user_id, day_key, source, dedupe_key, points, phase)
    VALUES (p_user_id, public.giveaway_day_key(now(), v_entry_tz),
            'entry', 'entry', public.giveaway_cfg_int('entry_points', 2), 'main')
    ON CONFLICT (user_id, dedupe_key) DO NOTHING;

    RETURN jsonb_build_object('ok', true, 'status', CASE WHEN v_new THEN 'entered' ELSE 'updated' END, 'colour', p_colour);
END;
$$;
REVOKE ALL ON FUNCTION public.giveaway_enter(UUID, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.giveaway_enter(UUID, TEXT) TO service_role;

NOTIFY pgrst, 'reload schema';
