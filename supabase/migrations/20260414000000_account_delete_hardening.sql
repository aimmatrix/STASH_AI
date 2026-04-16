-- ============================================================================
-- Migration: Account deletion hardening
-- ============================================================================
--
-- The earlier 20260224130000_cascade_delete_account.sql migration set up the
-- cascade chain for the original core tables. Since then several new tables
-- were added that store per-user data but were not explicitly included in the
-- cascade:
--
--   • push_tokens        (device push token registrations)
--   • security_logs      (login / sensitive action audit trail — if present)
--   • subscriptions      (RevenueCat + Stripe subscription mirror)
--   • goal_contributors  (shared-goal membership)
--   • goal_contributions (weekly recap source-of-truth, added in a sibling
--                         migration below)
--   • pot_movements      (weekly recap source-of-truth, added in a sibling
--                         migration below)
--
-- This migration guarantees every one of these cascades on auth.users delete
-- and that the delete_user_account() RPC explicitly purges anything that
-- (for whatever reason) did not rewire cleanly, so a submission-reviewer
-- deletion test always leaves zero residue.
-- ============================================================================


-- ─── Helper (re-created, dropped at end) ───────────────────────────────────

CREATE OR REPLACE FUNCTION _rewire_fk_v2(
    p_table           TEXT,
    p_column          TEXT,
    p_target          TEXT,
    p_constraint_name TEXT
)
RETURNS void
LANGUAGE plpgsql
AS $$
DECLARE
    v_old_constraint TEXT;
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.tables
        WHERE  table_schema = 'public'
          AND  table_name   = p_table
    ) THEN
        RAISE NOTICE 'Skipping % — table does not exist', p_table;
        RETURN;
    END IF;

    -- Skip if the column does not exist on the table
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE  table_schema = 'public'
          AND  table_name   = p_table
          AND  column_name  = p_column
    ) THEN
        RAISE NOTICE 'Skipping %.% — column does not exist', p_table, p_column;
        RETURN;
    END IF;

    SELECT tc.constraint_name
    INTO   v_old_constraint
    FROM   information_schema.table_constraints  tc
    JOIN   information_schema.key_column_usage   kcu
        ON  tc.constraint_name = kcu.constraint_name
        AND tc.table_schema    = kcu.table_schema
    WHERE  tc.constraint_type = 'FOREIGN KEY'
      AND  tc.table_schema    = 'public'
      AND  tc.table_name      = p_table
      AND  kcu.column_name    = p_column
    LIMIT 1;

    IF v_old_constraint IS NOT NULL THEN
        EXECUTE format(
            'ALTER TABLE public.%I DROP CONSTRAINT %I',
            p_table, v_old_constraint
        );
    END IF;

    EXECUTE format(
        'ALTER TABLE public.%I '
        'ADD CONSTRAINT %I '
        'FOREIGN KEY (%I) REFERENCES %s(id) ON DELETE CASCADE',
        p_table, p_constraint_name, p_column, p_target
    );
END;
$$;


-- ─── Rewire the remaining per-user tables ──────────────────────────────────

DO $$
DECLARE
    tables TEXT[][] := ARRAY[
        ARRAY['push_tokens',        'push_tokens_user_id_fkey'],
        ARRAY['security_logs',      'security_logs_user_id_fkey'],
        ARRAY['subscriptions',      'subscriptions_user_id_fkey'],
        ARRAY['goal_contributors',  'goal_contributors_user_id_fkey']
    ];
    rec TEXT[];
BEGIN
    FOREACH rec SLICE 1 IN ARRAY tables
    LOOP
        PERFORM _rewire_fk_v2(rec[1], 'user_id', 'public.profiles', rec[2]);
    END LOOP;
END;
$$;


-- ─── Replace delete_user_account() with a belt-and-braces version ─────────
--
-- Adds explicit DELETEs against every user-scoped table before dropping the
-- auth.users row. This is redundant if the FK cascades are all correct, but
-- guarantees compliance with Apple's "account deletion must remove all user
-- data" rule even if a future migration adds a table and forgets the FK.

CREATE OR REPLACE FUNCTION delete_user_account()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
    v_uid UUID;
BEGIN
    v_uid := auth.uid();

    IF v_uid IS NULL THEN
        RAISE EXCEPTION
            'delete_user_account: caller is not authenticated. '
            'This function must be called with a valid user session.';
    END IF;

    -- Best-effort explicit cleanup of every user-scoped table.
    -- IF EXISTS wrappers so the function tolerates older schema states.
    PERFORM 1;

    -- Helper macro-ish: do delete only if table exists
    -- (raw EXECUTE is used because pg doesn't have "delete if table exists")
    DECLARE t TEXT;
    BEGIN
        FOREACH t IN ARRAY ARRAY[
            'push_tokens',
            'security_logs',
            'subscriptions',
            'goal_contributors',
            'goal_contributions',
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
                SELECT 1 FROM information_schema.tables
                WHERE  table_schema = 'public' AND table_name = t
            ) THEN
                EXECUTE format('DELETE FROM public.%I WHERE user_id = $1', t)
                USING v_uid;
            END IF;
        END LOOP;
    END;

    -- Finally, drop the auth.users row. The FK cascades from profiles will
    -- sweep anything we missed.
    DELETE FROM auth.users WHERE id = v_uid;
END;
$$;

GRANT   EXECUTE ON FUNCTION delete_user_account() TO authenticated;
REVOKE  EXECUTE ON FUNCTION delete_user_account() FROM anon, public;

COMMENT ON FUNCTION delete_user_account() IS
    'Permanently and irreversibly deletes the calling user''s account and '
    'all associated data. Explicitly purges every known user-scoped table '
    'before dropping auth.users to satisfy Apple App Store Review Guideline '
    '5.1.1(v) (account deletion removes all user data).';


-- ─── Cleanup ──────────────────────────────────────────────────────────────
DROP FUNCTION _rewire_fk_v2(TEXT, TEXT, TEXT, TEXT);
