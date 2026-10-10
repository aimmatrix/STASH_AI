-- recovered from production schema_migrations on 2026-10-10 UTC
-- project inilmwnucqhxdnznlidt; version 20260722095721; name points_lockdown_public_execute_grant; statements array length 1, joined with newlines

-- Prior migration revoked EXECUTE "from anon" directly, but anon never had a
-- direct grant — CREATE FUNCTION implicitly grants EXECUTE to PUBLIC, and anon
-- inherits through that, so the revoke was a no-op (confirmed live via
-- has_function_privilege). The fix is to revoke from PUBLIC itself; the
-- explicit `grant ... to authenticated` in the original migration is a
-- separate direct grant that survives this and keeps the client RPCs working.
revoke execute on function public.points_daily_checkin() from public;
revoke execute on function public.points_first_statement_import() from public;
revoke execute on function public.points_redeem(text) from public;
