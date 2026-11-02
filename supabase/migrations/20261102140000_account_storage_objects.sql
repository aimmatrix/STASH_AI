-- account_storage_objects: every storage object a user owns, for delete-user.
--
-- Account deletion only removed avatars/<uid>/*. Uploads in buckets keyed by a
-- goal, bill or chore id (payment proofs, chore photos, attachments) were left
-- behind because the function could not find them by path. storage.objects
-- records the uploader in `owner`, so list by that. delete-user decides what
-- to erase (supabase/functions/delete-user/storageErase.ts) and removes the
-- files through the Storage API, never by deleting storage.objects rows.
--
-- Service role only: it reveals object names for any user id.

CREATE OR REPLACE FUNCTION public.account_storage_objects(p_user uuid)
RETURNS TABLE(bucket_id text, name text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT o.bucket_id, o.name
      FROM storage.objects o
     WHERE o.owner = p_user
        OR o.owner_id = p_user::text;
$$;

REVOKE ALL ON FUNCTION public.account_storage_objects(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.account_storage_objects(uuid) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.account_storage_objects(uuid) TO service_role;
