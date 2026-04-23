-- ============================================================================
-- Migration: Fix delete_user_account cleanup paths
-- ============================================================================
--
-- Why this exists:
--   The hardening version of delete_user_account() assumed every user-scoped
--   table used a `user_id` column. Shared-goal contribution rows use
--   `contributor_id` instead, which caused account deletion to fail with
--   `column "user_id" does not exist` before the auth.users row was removed.
--   This version deletes per-table using the correct key columns and explicitly
--   removes goals owned by the user so shared group goals are cleaned up before
--   the final auth.users delete.
-- ============================================================================

CREATE OR REPLACE FUNCTION delete_user_account()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
    v_uid UUID;
    t     TEXT;
BEGIN
    v_uid := auth.uid();

    IF v_uid IS NULL THEN
        RAISE EXCEPTION
            'delete_user_account: caller is not authenticated. '
            'This function must be called with a valid user session.';
    END IF;

    -- Tables keyed by user_id
    FOREACH t IN ARRAY ARRAY[
        'push_tokens',
        'security_logs',
        'subscriptions',
        'goal_contributors',
        'pot_movements',
        'transactions',
        'pots',
        'obligations',
        'recurring_payments',
        'user_badges',
        'transaction_rules',
        'category_budgets',
        'conversations',
        'waitlist',
        'feature_votes',
        'chat_history',
        'goals'
    ]
    LOOP
        IF EXISTS (
            SELECT 1
            FROM information_schema.columns
            WHERE table_schema = 'public'
              AND table_name = t
              AND column_name = 'user_id'
        ) THEN
            EXECUTE format('DELETE FROM public.%I WHERE user_id = $1', t)
            USING v_uid;
        END IF;
    END LOOP;

    -- Tables keyed differently
    IF EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'goal_contributions'
          AND column_name = 'contributor_id'
    ) THEN
        EXECUTE 'DELETE FROM public.goal_contributions WHERE contributor_id = $1'
        USING v_uid;
    END IF;

    -- Finally delete the auth.users row so the remaining FK cascades run.
    DELETE FROM auth.users WHERE id = v_uid;
END;
$$;

GRANT EXECUTE ON FUNCTION delete_user_account() TO authenticated;
REVOKE EXECUTE ON FUNCTION delete_user_account() FROM anon, public;

COMMENT ON FUNCTION delete_user_account() IS
    'Deletes the calling user''s account and associated data using the correct '
    'key columns for each table, including shared-goal contributions and owned '
    'group goals, before removing auth.users.';
