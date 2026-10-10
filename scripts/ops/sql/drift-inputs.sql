-- Snapshot of the production migration ledger for scripts/ops/drift-check.ts.
-- READ-ONLY: one SELECT, no statements text (nothing secret or bulky), no user data.
--
-- Run it against the production project (Supabase MCP execute_sql, or the SQL editor)
-- and save the single `inputs` value to a JSON file. Then add the edge functions,
-- i.e. the list_edge_functions result as a `functions` array (slug, version, status,
-- verify_jwt), to the same file:
--
--   { "captured_at": "...", "migrations": [ {version, name}, ... ], "functions": [ {slug, version, status, verify_jwt}, ... ] }
--
-- Then: node scripts/ops/drift-check.ts --input <that file>
-- (docs/ops/migration-drift-2026-10.md has the full run book.)

select json_build_object(
    'captured_at', to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
    'migrations', (
        select coalesce(json_agg(json_build_object('version', version, 'name', name) order by version, name), '[]'::json)
        from supabase_migrations.schema_migrations
    )
) as inputs;
