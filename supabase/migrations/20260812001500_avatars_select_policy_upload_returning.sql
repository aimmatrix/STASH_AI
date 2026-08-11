-- Avatar uploads started failing ~2026-08-11 20:32 UTC ("new row violates
-- row-level security policy") when the hosted storage-api upgraded itself:
-- its upload write now reads the inserted row back under the CALLER's role
-- (INSERT ... RETURNING), and under RLS that requires the new row to pass a
-- SELECT policy. 'avatars' was the only bucket with an INSERT policy but no
-- SELECT policy — it is a PUBLIC bucket, reads go through the public URL, so
-- nobody ever needed one until tonight. Every other bucket (goal-chat,
-- chore proofs, split-bill) already has SELECT and kept working.
--
-- The bucket is public, so this policy exposes nothing new.
--
-- Applied to live 2026-08-12 as version 20260812... via MCP apply_migration
-- (ledger name: avatars_select_policy_upload_returning); this file is the
-- repo-side record.
CREATE POLICY avatars_authenticated_select ON storage.objects
    FOR SELECT TO authenticated
    USING (bucket_id = 'avatars');
