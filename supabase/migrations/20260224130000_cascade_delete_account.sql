-- ============================================================================
-- Migration: Cascade Delete — Account & Orphan Data Fix
-- ============================================================================
--
-- Establishes a single clean cascade chain so that deleting one row from
-- auth.users wipes every piece of user data in the correct order:
--
--   auth.users
--     └── profiles                  ON DELETE CASCADE  (root)
--           ├── transactions         ON DELETE CASCADE
--           ├── pots                 ON DELETE CASCADE
--           ├── obligations          ON DELETE CASCADE  (already correct)
--           ├── recurring_payments   ON DELETE CASCADE  (already correct)
--           ├── user_badges          ON DELETE CASCADE  (already correct)
--           ├── transaction_rules    ON DELETE CASCADE  (re-pointed from auth.users)
--           ├── category_budgets     ON DELETE CASCADE  (re-pointed from auth.users)
--           ├── conversations        ON DELETE CASCADE  (re-pointed from auth.users)
--           ├── waitlist             ON DELETE CASCADE  (re-pointed from auth.users)
--           └── feature_votes        ON DELETE CASCADE  (re-pointed from auth.users)
--
-- Also creates: delete_user_account() RPC callable from the mobile app.
-- ============================================================================


-- ============================================================================
-- HELPER FUNCTION: _rewire_fk
--
-- Dynamically finds the existing FK on (table, column), drops it, then
-- re-adds it pointing to the given target with ON DELETE CASCADE.
-- Using dynamic lookup avoids hardcoding auto-generated constraint names
-- (Postgres generates "{table}_{col}_fkey" but this can vary).
-- ============================================================================

CREATE OR REPLACE FUNCTION _rewire_fk(
    p_table           TEXT,    -- table to alter (public schema assumed)
    p_column          TEXT,    -- FK column on that table
    p_target          TEXT,    -- schema-qualified target, e.g. 'public.profiles'
    p_constraint_name TEXT     -- desired name for the replacement constraint
)
RETURNS void
LANGUAGE plpgsql
AS $$
DECLARE
    v_old_constraint TEXT;
BEGIN
    -- Find the name of the existing FK on this (table, column)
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

    -- Drop it if found (LIMIT 1 is safe: a column can only have one FK in practice)
    IF v_old_constraint IS NOT NULL THEN
        EXECUTE format(
            'ALTER TABLE public.%I DROP CONSTRAINT %I',
            p_table, v_old_constraint
        );
    END IF;

    -- Add the new constraint pointing to the correct target with CASCADE
    EXECUTE format(
        'ALTER TABLE public.%I '
        'ADD CONSTRAINT %I '
        'FOREIGN KEY (%I) REFERENCES %s(id) ON DELETE CASCADE',
        p_table, p_constraint_name, p_column, p_target
    );
END;
$$;


-- ============================================================================
-- STEP 1: profiles → auth.users  (root of the entire cascade chain)
--
-- Supabase usually creates this during project setup, but we ensure CASCADE
-- is explicitly set. The dynamic lookup handles whatever constraint name
-- Supabase chose at creation time.
-- ============================================================================

DO $$
DECLARE
    v_old TEXT;
BEGIN
    SELECT tc.constraint_name
    INTO   v_old
    FROM   information_schema.table_constraints  tc
    JOIN   information_schema.key_column_usage   kcu
        ON  tc.constraint_name = kcu.constraint_name
        AND tc.table_schema    = kcu.table_schema
    WHERE  tc.constraint_type = 'FOREIGN KEY'
      AND  tc.table_schema    = 'public'
      AND  tc.table_name      = 'profiles'
      AND  kcu.column_name    = 'id'
    LIMIT 1;

    IF v_old IS NOT NULL THEN
        EXECUTE format('ALTER TABLE public.profiles DROP CONSTRAINT %I', v_old);
    END IF;

    ALTER TABLE public.profiles
        ADD CONSTRAINT profiles_id_fkey
        FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE;
END;
$$;


-- ============================================================================
-- STEP 2: Rewire all user-data tables → public.profiles(id) ON DELETE CASCADE
--
-- Every table is wrapped in an existence check so the migration is safe to
-- run regardless of which prior migrations have been applied to this instance.
-- ============================================================================

DO $$
DECLARE
    -- List every (table, desired_constraint_name) pair that must cascade from profiles.
    -- Keyed as table_name → constraint_name.
    tables TEXT[][] := ARRAY[
        -- Core financial (originally referenced profiles; ensuring CASCADE)
        ARRAY['transactions',       'transactions_user_id_fkey'],
        ARRAY['pots',               'pots_user_id_fkey'],
        ARRAY['obligations',        'obligations_user_id_fkey'],
        ARRAY['recurring_payments', 'recurring_payments_user_id_fkey'],
        ARRAY['user_badges',        'user_badges_user_id_fkey'],
        -- Rules & budgets (originally referenced auth.users → re-pointed to profiles)
        ARRAY['transaction_rules',  'transaction_rules_user_id_fkey'],
        ARRAY['category_budgets',   'category_budgets_user_id_fkey'],
        -- Comms & social (originally referenced auth.users → re-pointed to profiles)
        ARRAY['conversations',      'conversations_user_id_fkey'],
        ARRAY['waitlist',           'waitlist_user_id_fkey'],
        ARRAY['feature_votes',      'feature_votes_user_id_fkey'],
        -- Optional tables (guarded)
        ARRAY['chat_history',       'chat_history_user_id_fkey'],
        ARRAY['goals',              'goals_user_id_fkey']
    ];
    rec TEXT[];
BEGIN
    FOREACH rec SLICE 1 IN ARRAY tables
    LOOP
        -- Skip tables that don't exist yet on this instance
        IF NOT EXISTS (
            SELECT 1 FROM information_schema.tables
            WHERE  table_schema = 'public'
              AND  table_name   = rec[1]
        ) THEN
            RAISE NOTICE 'Skipping % — table does not exist', rec[1];
            CONTINUE;
        END IF;

        PERFORM _rewire_fk(rec[1], 'user_id', 'public.profiles', rec[2]);
        RAISE NOTICE 'Rewired %.user_id → profiles(id) ON DELETE CASCADE', rec[1];
    END LOOP;
END;
$$;


-- ============================================================================
-- STEP 3: Drop the temporary helper (not needed at runtime)
-- ============================================================================

DROP FUNCTION _rewire_fk(TEXT, TEXT, TEXT, TEXT);


-- ============================================================================
-- STEP 4: delete_user_account() RPC
--
-- Callable by any signed-in user from the mobile app:
--   await supabase.rpc('delete_user_account')
--
-- Deletes the calling user's row from auth.users.
-- The cascade chain established above then automatically wipes:
--   profiles → transactions, pots, obligations, recurring_payments,
--              user_badges, transaction_rules, category_budgets,
--              conversations, waitlist, feature_votes
--
-- Security:
--   SECURITY DEFINER  — runs as the function owner (postgres) which has
--                       permission to DELETE from auth.users.
--   auth.uid()        — always the caller's own ID; a user can never delete
--                       another user's account, even if they supply a
--                       different UUID.
--   REVOKE from anon  — unauthenticated callers are blocked at the grant level.
-- ============================================================================

CREATE OR REPLACE FUNCTION delete_user_account()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
    v_uid UUID;
BEGIN
    -- auth.uid() is set by Supabase from the JWT of the calling session.
    -- It is NULL if the function is somehow invoked without a valid JWT.
    v_uid := auth.uid();

    IF v_uid IS NULL THEN
        RAISE EXCEPTION
            'delete_user_account: caller is not authenticated. '
            'This function must be called with a valid user session.';
    END IF;

    -- Single DELETE — the cascade chain handles every child table.
    DELETE FROM auth.users WHERE id = v_uid;

    -- If no row was deleted the user was already gone; not an error.
END;
$$;

-- Only authenticated users can call this; explicitly block anon & public
GRANT   EXECUTE ON FUNCTION delete_user_account() TO authenticated;
REVOKE  EXECUTE ON FUNCTION delete_user_account() FROM anon, public;

COMMENT ON FUNCTION delete_user_account() IS
    'Permanently and irreversibly deletes the calling user''s account and all '
    'associated data via ON DELETE CASCADE. '
    'Chain: auth.users → profiles → transactions, pots, obligations, '
    'recurring_payments, user_badges, transaction_rules, category_budgets, '
    'conversations, waitlist, feature_votes. '
    'Must be called by a signed-in user (auth.uid() is used internally; '
    'the caller cannot delete another user''s account).';
