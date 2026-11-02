-- 2 Nov 2026 app audit — three small server fixes (docs/audits/app-audit-2026-11-02.md).
--
-- 1. goal_contributions: the shared-goal ledger could be written directly.
--    The INSERT policy only checked contributor_id = auth.uid(), with no
--    membership check, so any signed-in user who knew a goal id (it comes back
--    from get_goal_preview_by_code to anyone holding an invite code, and ex-
--    members keep it) could add rows to that goal. The UPDATE policy had no
--    column limit, so a member could rewrite their own amount/withdrawn_amount.
--    Every real write goes through SECURITY DEFINER RPCs (add_shared_goal_
--    contribution, record_*_goal_*, withdraw_*_goal*, add_personal_goal_savings,
--    _family_move_money), which run as the owner and are unaffected. The only
--    direct client write is the sub-goal follow-up in app/(tabs)/goals/[id].tsx
--    (`.update({ sub_goal_id })`), so that one column stays writable.
--
-- 2. get_shared_goal_detail / get_shared_goal_withdrawals: the last display-
--    name fallback was the local part of the member's email address, shown to
--    every other member of the goal. Replace it with a neutral "Member". The
--    bodies are otherwise copied verbatim from the live definitions on
--    2 Nov 2026 (pg_get_functiondef).
--
-- 3. Unschedule the crons for features removed on 26-28 Oct: challenge-daily-
--    eval (hourly, still pushing to a /challenges route that no longer exists)
--    and summer-week-close (weekly, summer_participants is empty).

-- ── 1. Shared-goal ledger: RPC-only writes ──────────────────────────────────
REVOKE INSERT, UPDATE, DELETE ON public.goal_contributions FROM authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.goal_contributions FROM anon;
GRANT UPDATE (sub_goal_id) ON public.goal_contributions TO authenticated;

DROP POLICY IF EXISTS goal_contributions_insert ON public.goal_contributions;
-- goal_contributions_own_update stays: it still limits the sub_goal_id
-- follow-up to the caller's own rows.

-- ── 2. No email fragments as display names ──────────────────────────────────
CREATE OR REPLACE FUNCTION public.get_shared_goal_detail(p_goal_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    v_caller            UUID := auth.uid();
    v_goal              goals%ROWTYPE;
    v_caller_is_creator BOOLEAN;
    v_is_member         BOOLEAN;
    v_contributors      JSONB;
    v_contributions     JSONB;
BEGIN
    SELECT * INTO v_goal FROM goals WHERE id = p_goal_id AND is_shared = true;
    IF NOT FOUND THEN RETURN jsonb_build_object('error', 'goal_not_found'); END IF;

    v_caller_is_creator := (v_goal.user_id = v_caller);

    IF NOT v_caller_is_creator THEN
        SELECT EXISTS (
            SELECT 1 FROM goal_contributors WHERE goal_id = p_goal_id AND user_id = v_caller
        ) INTO v_is_member;
    ELSE
        v_is_member := true;
    END IF;

    IF NOT v_is_member THEN RETURN jsonb_build_object('error', 'not_a_member'); END IF;

    SELECT jsonb_agg(
        jsonb_build_object(
            'user_id', m.uid,
            'display_name', COALESCE(
                NULLIF(TRIM(p.nickname), ''),
                NULLIF(TRIM(p.full_name), ''),
                NULLIF(TRIM(u.raw_user_meta_data->>'full_name'), ''),
                NULLIF(TRIM(u.raw_user_meta_data->>'name'), ''),
                NULLIF(TRIM(p.username), ''),
                'Member'
            ),
            'is_creator', (m.uid = v_goal.user_id),
            'is_pro', COALESCE(p.is_pro, false),
            'is_verified', COALESCE(p.is_verified, false),
            'joined_at',  m.joined_at
        )
        ORDER BY (m.uid = v_goal.user_id) DESC, m.joined_at ASC NULLS FIRST
    )
    INTO v_contributors
    FROM (
        SELECT v_goal.user_id AS uid, v_goal.created_at AS joined_at
        UNION ALL
        SELECT user_id, joined_at FROM goal_contributors WHERE goal_id = p_goal_id
    ) AS m(uid, joined_at)
    JOIN auth.users u ON u.id = m.uid
    LEFT JOIN profiles p ON p.id = m.uid;

    SELECT jsonb_agg(
        jsonb_build_object(
            'id', c.id,
            'contributor_id', c.contributor_id,
            'display_name', COALESCE(
                NULLIF(TRIM(p.nickname), ''),
                NULLIF(TRIM(p.full_name), ''),
                NULLIF(TRIM(u.raw_user_meta_data->>'full_name'), ''),
                NULLIF(TRIM(u.raw_user_meta_data->>'name'), ''),
                NULLIF(TRIM(p.username), ''),
                'Member'
            ),
            'is_creator', (c.contributor_id = v_goal.user_id),
            'is_pro', COALESCE(p.is_pro, false),
            'is_verified', COALESCE(p.is_verified, false),
            'amount', c.amount,
            'source_amount', COALESCE(c.source_amount, c.amount),
            'source_currency', COALESCE(c.source_currency, v_goal.currency_code),
            'exchange_rate', COALESCE(c.exchange_rate, 1),
            'note', c.note,
            'created_at', c.created_at
        )
        ORDER BY c.created_at DESC
    )
    INTO v_contributions
    FROM goal_contributions c
    JOIN auth.users u ON u.id = c.contributor_id
    LEFT JOIN profiles p ON p.id = c.contributor_id
    WHERE c.goal_id = p_goal_id
      AND c.created_at >= COALESCE(v_goal.share_history_start_at, v_goal.created_at);

    RETURN jsonb_build_object(
        'goal', jsonb_build_object(
            'id', v_goal.id,
            'user_id', v_goal.user_id,
            'name', v_goal.name,
            'emoji', v_goal.emoji,
            'target_amount', v_goal.target_amount,
            'current_amount', v_goal.current_amount,
            'currency_code', v_goal.currency_code,
            'invite_code', v_goal.invite_code,
            'target_date', v_goal.target_date,
            'created_at', v_goal.created_at,
            'share_history_start_at', v_goal.share_history_start_at
        ),
        'contributors', COALESCE(v_contributors, '[]'::JSONB),
        'contributions', COALESCE(v_contributions, '[]'::JSONB),
        'caller_is_creator', v_caller_is_creator,
        'caller_id', v_caller
    );
END;
$function$;

CREATE OR REPLACE FUNCTION public.get_shared_goal_withdrawals(p_goal_id uuid)
 RETURNS TABLE(id uuid, withdrawer_id uuid, display_name text, is_creator boolean, amount numeric, created_at timestamp with time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
    WITH grouped AS (
        SELECT
            (array_agg(w.id ORDER BY w.id))[1] AS id,
            w.withdrawer_id,
            SUM(w.amount)                     AS amount,
            w.created_at,
            g.user_id                         AS goal_owner_id
        FROM goals g
        JOIN goal_withdrawals w ON w.goal_id = g.id
        WHERE g.id = p_goal_id
          AND g.is_shared = true
          AND w.payout_request_id IS NULL
          AND w.created_at >= COALESCE(g.share_history_start_at, g.created_at)
          AND (
                g.user_id = auth.uid()
                OR EXISTS (
                    SELECT 1 FROM goal_contributors gc
                     WHERE gc.goal_id = g.id AND gc.user_id = auth.uid()
                )
          )
        GROUP BY w.withdrawer_id, w.created_at, g.user_id
    )
    SELECT
        gr.id,
        gr.withdrawer_id,
        COALESCE(
            NULLIF(TRIM(p.nickname), ''),
            NULLIF(TRIM(p.full_name), ''),
            NULLIF(TRIM(u.raw_user_meta_data->>'full_name'), ''),
            NULLIF(TRIM(u.raw_user_meta_data->>'name'), ''),
            NULLIF(TRIM(p.username), ''),
            'Member'
        ) AS display_name,
        (gr.withdrawer_id = gr.goal_owner_id) AS is_creator,
        gr.amount,
        gr.created_at
    FROM grouped gr
    JOIN auth.users u ON u.id = gr.withdrawer_id
    LEFT JOIN profiles p ON p.id = gr.withdrawer_id
    ORDER BY gr.created_at DESC
    LIMIT 50;
$function$;

-- ── 3. Crons for removed features ───────────────────────────────────────────
SELECT cron.unschedule('challenge-daily-eval')
WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'challenge-daily-eval');

SELECT cron.unschedule('summer-week-close')
WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'summer-week-close');
