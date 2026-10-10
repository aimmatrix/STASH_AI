-- recovered from production schema_migrations on 2026-10-10 UTC
-- project inilmwnucqhxdnznlidt; version 20261006233900; name get_shared_goal_withdrawals; statements array length 1, joined with newlines

CREATE OR REPLACE FUNCTION public.get_shared_goal_withdrawals(p_goal_id uuid)
RETURNS TABLE (
    id            uuid,
    withdrawer_id uuid,
    display_name  text,
    is_creator    boolean,
    amount        numeric,
    created_at    timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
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
            SPLIT_PART(u.email, '@', 1)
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

COMMENT ON FUNCTION public.get_shared_goal_withdrawals(uuid) IS
    'Member-visible withdrawal events for a shared goal (one row per withdrawal, goal currency). Powers "<name> withdrew <amount>" in the goal history and group chat.';

REVOKE ALL ON FUNCTION public.get_shared_goal_withdrawals(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_shared_goal_withdrawals(uuid) TO authenticated, service_role;
