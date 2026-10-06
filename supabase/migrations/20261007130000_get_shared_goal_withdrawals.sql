-- Let every member of a shared (group) goal see when someone withdraws.
--
-- Today a withdrawal only lowers goals.current_amount and writes a row to
-- goal_withdrawals, whose RLS is SELECT-own-rows only. Deposits are visible to
-- the group (get_shared_goal_detail + the goal chat), withdrawals are not, so the
-- pot just drops with no explanation. A negative goal_contributions row is not an
-- option (goal_contributions_amount_check: amount > 0, see
-- fix_shared_goal_withdraw_negative_contribution_insert.sql).
--
-- This adds a read-only SECURITY DEFINER RPC instead of loosening RLS on
-- goal_withdrawals (which carries exchange rates and payout links). It returns
-- the minimum needed to say "<name> withdrew <amount>":
--   * one row per withdrawal. withdraw_shared_goal_contribution writes one
--     goal_withdrawals row per contribution slice it consumes, all stamped with the
--     same now(), so slices are grouped on (withdrawer_id, created_at) and summed.
--     amount is in the goal's currency, like goal_contributions.amount.
--   * members only (goal creator or a goal_contributors row), non-members get an
--     empty set, matching how get_shared_goal_detail gates the caller.
--   * the same history window as get_shared_goal_detail: nothing from before
--     share_history_start_at (or goal creation), so a late joiner does not see
--     money moves that happened before they were let in.
--   * payout rows (payout_request_id set) are excluded: that flow has its own
--     meaning and is not a member taking their own money back.
--
-- Purely additive: older app versions never call it.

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

-- New functions get PUBLIC execute by default; keep this authenticated-only like
-- the other member RPCs (see 20260906140000_restore_service_only_rpc_grants).
REVOKE ALL ON FUNCTION public.get_shared_goal_withdrawals(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_shared_goal_withdrawals(uuid) TO authenticated, service_role;
