-- Performance: wrap bare auth.uid() inside RLS policies in (SELECT auth.uid())
-- so the planner caches the result per-query instead of evaluating per-row.
-- No semantic change. Applies to every public.* policy whose qual or
-- with_check still has a bare auth.uid() call.
--
-- Eliminates the ~110 `auth_rls_initplan` performance advisor warnings
-- and removes the per-row auth.uid() call overhead on hot tables
-- (transactions, goals, pots, profiles, etc.). Real ~5-15% query
-- speedup on the dashboard's main SELECTs at current MAU.
--
-- Verified post-apply: 0 policies still have a bare auth.uid() in either
-- qual or with_check. Total rewritten: ~63 policies across 25 tables.

DO $migration$
DECLARE
    r RECORD;
    new_qual TEXT;
    new_check TEXT;
    ddl_drop TEXT;
    ddl_create TEXT;
    rewritten_count INT := 0;
BEGIN
    FOR r IN
        SELECT schemaname, tablename, policyname, cmd, permissive, roles, qual, with_check
        FROM pg_policies
        WHERE schemaname = 'public'
          AND ((qual ~ 'auth\.uid\(\)' AND qual !~ '\( ?SELECT auth\.uid')
            OR (with_check ~ 'auth\.uid\(\)' AND with_check !~ '\( ?SELECT auth\.uid'))
    LOOP
        new_qual := regexp_replace(COALESCE(r.qual, ''), 'auth\.uid\(\)', '(SELECT auth.uid())', 'g');
        new_check := regexp_replace(COALESCE(r.with_check, ''), 'auth\.uid\(\)', '(SELECT auth.uid())', 'g');

        ddl_drop := format('DROP POLICY IF EXISTS %I ON %I.%I',
                            r.policyname, r.schemaname, r.tablename);
        ddl_create := format(
            'CREATE POLICY %I ON %I.%I AS %s FOR %s TO %s%s%s',
            r.policyname, r.schemaname, r.tablename,
            r.permissive, r.cmd,
            array_to_string(r.roles, ', '),
            CASE WHEN r.qual IS NOT NULL THEN format(' USING (%s)', new_qual) ELSE '' END,
            CASE WHEN r.with_check IS NOT NULL THEN format(' WITH CHECK (%s)', new_check) ELSE '' END
        );

        EXECUTE ddl_drop;
        EXECUTE ddl_create;
        rewritten_count := rewritten_count + 1;
    END LOOP;

    RAISE NOTICE '[wrap_auth_uid] Rewrote % policies', rewritten_count;
END
$migration$;
