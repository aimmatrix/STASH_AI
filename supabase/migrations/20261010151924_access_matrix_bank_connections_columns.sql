-- Access matrix 2026-10, part 5: keep bank-token ciphertext out of client reach.
--
-- Workstream S2 (docs/security/access-matrix-2026-10.md). APPLIED to production 2026-10-10. Based on the LIVE state pulled
-- 2026-10-10 (bank_connections.md): anon and authenticated hold TABLE-level SELECT, so every column,
-- including access_token_ciphertext and refresh_token_ciphertext, is selectable by the owner's client
-- (RLS limits rows to the owner; anon matches no policy), and the table is in supabase_realtime with
-- all 19 columns. 0 of 18 rows have ciphertext today, so this is preventive.
--
-- A column-level REVOKE alone would do nothing: a table-level grant covers every column and a column
-- revoke only removes column-level grants. So: revoke the table privileges, then grant SELECT on the
-- columns clients actually read.
--
-- Readers checked (grep across lines, every .from('bank_connections'), embedded bank_connections(...)
-- selects and .select() with no args):
--   hooks/useBankConnections.ts  explicit 14-column select + a realtime subscription (user_id filter)
--   lib/banking/enableBanking.ts select('provider')
--   embedded in bank_accounts selects: bank_connections(institution_name),
--     (provider, institution_name, institution_logo_url), and the edge functions' !inner(institution_name, status)
--   no client uses select('*') or select() on this table.
--   Every ciphertext reader (truelayer-sync, truelayer-cron-sync, truelayer-disconnect and the
--   *-callback / plaid-exchange writers) uses the service-role client, which keeps full access.
-- Granted columns = the 14 the app reads. Withheld: access_token_ciphertext, refresh_token_ciphertext,
-- token_expires_at, last_sync_cursor, provider_connection_id.
--
-- Realtime: a client DOES subscribe (useBankConnections), so the table stays published, now with a
-- column list that matches the grant (PG15+). ALTER PUBLICATION ... SET TABLE would replace the whole
-- publication, so the table is dropped and re-added instead. The app ignores the payload and just
-- refetches, so it keeps working; check the realtime channel on a device after applying.
--
-- The dead owner INSERT/UPDATE/DELETE policies are left alone (no grants exist, so they never apply).
--
-- Apply by NAME with the Supabase MCP apply_migration after owner approval; never
-- `supabase db push`. Rollback: docs/security/rollback-access-matrix-2026-10.sql (part 5).

begin;

revoke all on table public.bank_connections from anon, authenticated;

grant select (
    id, user_id, provider, institution_id, institution_name, institution_logo_url,
    status, last_error, last_error_at, consent_expires_at, last_synced_at,
    sync_in_progress, created_at, updated_at
) on table public.bank_connections to authenticated;

do $$
begin
    if current_setting('server_version_num')::int < 150000 then
        raise notice 'bank_connections realtime column list skipped: needs PostgreSQL 15 or newer';
        return;
    end if;
    if exists (
        select 1 from pg_publication_tables
         where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'bank_connections'
    ) then
        alter publication supabase_realtime drop table public.bank_connections;
    end if;
    alter publication supabase_realtime add table public.bank_connections (
        id, user_id, provider, institution_id, institution_name, institution_logo_url,
        status, last_error, last_error_at, consent_expires_at, last_synced_at,
        sync_in_progress, created_at, updated_at
    );
end
$$;

commit;
