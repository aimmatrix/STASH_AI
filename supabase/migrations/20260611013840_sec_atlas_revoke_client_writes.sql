-- recovered from production schema_migrations on 2026-10-10 UTC
-- project inilmwnucqhxdnznlidt; version 20260611013840; name sec_atlas_revoke_client_writes; statements array length 1, joined with newlines

REVOKE UPDATE (atlas_messages_this_month, atlas_messages_reset_at)
    ON public.profiles FROM authenticated, anon;
