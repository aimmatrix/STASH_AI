-- 20260610000002_stale_pro_rpc_guards.sql
--
-- FIX (audit 2026-06-10) — MEDIUM (systemic stale-Pro).
-- create_sub_goal and goal_chat_fetch gated Pro features on a BARE
-- `is_pro` read, with no subscription_status / subscription_current_period_end
-- check. When a RevenueCat EXPIRATION webhook is missed (a documented recurring
-- failure mode), is_pro stays true past the period end, so a lapsed user keeps
-- creating sub-goals and reading the full 200-row chat history. This mirrors the
-- canonical _shared/auth.ts::requireProUser definition (is_pro + active-ish
-- status + period_end in the future) so the gate matches the rest of the app.
--
-- Bodies are reproduced verbatim from the live definitions (pulled via
-- pg_get_functiondef on 2026-06-10); only the entitlement check changed.
-- NOTE: the obligations INSERT policy was NOT touched — its live policy is plain
-- owner-row (auth.uid() = user_id) with no is_pro predicate, so there is nothing
-- to stale-guard there.

CREATE OR REPLACE FUNCTION public.create_sub_goal(p_parent_goal_id uuid, p_name text, p_target_amount numeric DEFAULT NULL::numeric)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    v_caller        UUID := auth.uid();
    v_is_pro        BOOLEAN;
    v_parent_owner  UUID;
    v_parent_emoji  TEXT;
    v_parent_curr   TEXT;
    v_parent_parent UUID;
    v_new_id        UUID;
    v_name          TEXT := btrim(coalesce(p_name, ''));
BEGIN
    IF v_caller IS NULL THEN
        RAISE EXCEPTION 'auth_required' USING ERRCODE = 'P0001';
    END IF;

    IF v_name = '' THEN
        RAISE EXCEPTION 'validation_failed: name required' USING ERRCODE = 'P0001';
    END IF;

    IF p_target_amount IS NOT NULL AND p_target_amount < 0 THEN
        RAISE EXCEPTION 'validation_failed: target_amount must be >= 0' USING ERRCODE = 'P0001';
    END IF;

    -- Full Pro check (mirrors requireProUser): not just is_pro, but an active-ish
    -- status and an unexpired period — so a stale is_pro can't bypass the gate.
    SELECT (
        COALESCE(is_pro, FALSE)
        AND (subscription_status IS NULL OR subscription_status IN ('active', 'trialing', 'past_due'))
        AND (subscription_current_period_end IS NULL OR subscription_current_period_end > now())
    ) INTO v_is_pro FROM profiles WHERE id = v_caller;
    IF NOT v_is_pro THEN
        RAISE EXCEPTION 'pro_required' USING ERRCODE = 'P0001';
    END IF;

    SELECT user_id, emoji, currency_code, parent_goal_id
    INTO v_parent_owner, v_parent_emoji, v_parent_curr, v_parent_parent
    FROM goals WHERE id = p_parent_goal_id;

    IF v_parent_owner IS NULL THEN
        RAISE EXCEPTION 'goal_not_found' USING ERRCODE = 'P0001';
    END IF;
    IF v_parent_parent IS NOT NULL THEN
        RAISE EXCEPTION 'validation_failed: parent is itself a sub-goal' USING ERRCODE = 'P0001';
    END IF;
    IF NOT is_member_of_goal(p_parent_goal_id, v_caller) THEN
        RAISE EXCEPTION 'forbidden' USING ERRCODE = 'P0001';
    END IF;

    INSERT INTO goals (
        user_id, parent_goal_id, name, emoji, target_amount, current_amount,
        currency_code, is_shared
    )
    VALUES (
        v_parent_owner,
        p_parent_goal_id,
        v_name,
        v_parent_emoji,
        p_target_amount,
        0,
        v_parent_curr,
        FALSE
    )
    RETURNING id INTO v_new_id;

    RETURN v_new_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.goal_chat_fetch(p_goal_id uuid, p_before_ts timestamp with time zone DEFAULT NULL::timestamp with time zone)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    v_caller     UUID := auth.uid();
    v_is_member  BOOLEAN;
    v_is_pro     BOOLEAN;
    v_limit      INT;
    v_capped     BOOLEAN := FALSE;
    v_total      INT;
    v_messages   JSONB;
BEGIN
    SELECT EXISTS (
        SELECT 1 FROM goals
        WHERE id = p_goal_id
          AND (
              user_id = v_caller
              OR id IN (SELECT goal_id FROM goal_contributors WHERE user_id = v_caller)
          )
    ) INTO v_is_member;

    IF NOT v_is_member THEN
        RETURN jsonb_build_object('messages', '[]'::jsonb, 'capped', FALSE);
    END IF;

    -- Full Pro check (mirrors requireProUser) so a stale is_pro can't unlock the
    -- 200-row history after the subscription has lapsed.
    SELECT (
        COALESCE(p.is_pro, FALSE)
        AND (p.subscription_status IS NULL OR p.subscription_status IN ('active', 'trialing', 'past_due'))
        AND (p.subscription_current_period_end IS NULL OR p.subscription_current_period_end > now())
    ) INTO v_is_pro
    FROM profiles p
    WHERE p.id = v_caller;

    IF v_is_pro THEN
        v_limit  := 200;
        v_capped := FALSE;
    ELSE
        v_limit := 50;
        SELECT COUNT(*) INTO v_total
        FROM (
            SELECT 1 FROM goal_chat_messages m
            WHERE m.goal_id = p_goal_id
            LIMIT 51
        ) probe;
        v_capped := (v_total > 50);
    END IF;

    SELECT COALESCE(jsonb_agg(row_to_json(t)::jsonb ORDER BY t.created_at DESC), '[]'::jsonb)
    INTO v_messages
    FROM (
        SELECT
            m.id, m.goal_id, m.sender_id, m.body, m.created_at,
            m.ai_persona, m.invoked_by_user_id,
            m.reply_to_message_id, m.reply_to_snapshot,
            m.attachments
        FROM goal_chat_messages m
        WHERE m.goal_id = p_goal_id
          AND (p_before_ts IS NULL OR m.created_at < p_before_ts)
          AND (
              v_is_pro
              OR m.id IN (
                  SELECT m2.id FROM goal_chat_messages m2
                  WHERE m2.goal_id = p_goal_id
                  ORDER BY m2.created_at DESC
                  LIMIT 50
              )
          )
        ORDER BY m.created_at DESC
        LIMIT v_limit
    ) t;

    RETURN jsonb_build_object('messages', v_messages, 'capped', v_capped);
END;
$function$;
