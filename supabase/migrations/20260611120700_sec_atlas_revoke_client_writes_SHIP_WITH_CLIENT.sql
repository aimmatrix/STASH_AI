-- ⚠️ DO NOT APPLY TO PROD AHEAD OF THE pro-tier CLIENT RELEASE.
-- Revokes the client's ability to write the Atlas quota counters directly, which
-- closes the "reset my own quota → unlimited free AI" bypass. The CURRENTLY LIVE
-- app (v2.0.0) still writes these columns directly in incrementAtlasCount; revoking
-- ahead of the new client would make that write fail and the free cap stop counting
-- (fail-open). The pro-tier client repoints incrementAtlasCount to the
-- consume_atlas_message() RPC (migration 20260611120500, already applied), so this
-- revocation must land together with that client binary.
REVOKE UPDATE (atlas_messages_this_month, atlas_messages_reset_at)
    ON public.profiles FROM authenticated, anon;
