-- ============================================================================
-- Migration: Goal-journal attachments (documents, tickets, booking confirmations)
-- ============================================================================
--
-- The shared per-goal journal (`goal_journals.blocks` jsonb) gains a new block
-- type `file` that references an uploaded document or image. Files live in a
-- PRIVATE storage bucket (`goal-journal-attachments`) scoped to goal members
-- via RLS — the exact same model as goal-chat-attachments
-- (20260604000000_goal_chat_attachments.sql).
--
-- No table change is needed: a `file` block is just another element of the
-- existing `blocks` jsonb array. Block shape for an attachment:
--   {
--     "id":   "b-...",                       -- client React key
--     "type": "file",
--     "content": "Flight ticket",            -- optional caption / label
--     "attachment": {
--        "path":   "<goal_id>/<key>.<ext>",  -- storage object path (signed URL)
--        "type":   "image" | "file",
--        "name":   "BA-2412.pdf",
--        "mime":   "application/pdf",
--        "size":   12345,                     -- bytes
--        "width":  1200, "height": 800        -- image only (aspect ratio)
--     }
--   }
--
-- Objects are namespaced by goal id (first path segment) so the single
-- membership predicate (public.is_goal_member) gates read/write. Bucket is
-- PRIVATE — the client renders via short-lived signed URLs, so a leaked URL
-- does not grant standing access (this is a finance app; journal docs may be
-- tickets, bookings, statements).
--
-- Reuses public.is_goal_member(uuid) created with the chat-attachments bucket.
-- Safe to re-run.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- Private storage bucket for journal attachments
-- ----------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public)
VALUES ('goal-journal-attachments', 'goal-journal-attachments', false)
ON CONFLICT (id) DO NOTHING;

-- SELECT: any member of the goal whose id is the first path segment.
-- The regex guard avoids a uuid-cast error on any malformed object name.
DROP POLICY IF EXISTS "goal_journal_attach_select" ON storage.objects;
CREATE POLICY "goal_journal_attach_select"
    ON storage.objects
    FOR SELECT
    TO authenticated
    USING (
        bucket_id = 'goal-journal-attachments'
        AND (storage.foldername(name))[1] ~* '^[0-9a-f-]{36}$'
        AND public.is_goal_member(((storage.foldername(name))[1])::uuid)
    );

-- INSERT: members can upload into their goal's folder; uploader owns the object.
DROP POLICY IF EXISTS "goal_journal_attach_insert" ON storage.objects;
CREATE POLICY "goal_journal_attach_insert"
    ON storage.objects
    FOR INSERT
    TO authenticated
    WITH CHECK (
        bucket_id = 'goal-journal-attachments'
        AND owner = auth.uid()
        AND (storage.foldername(name))[1] ~* '^[0-9a-f-]{36}$'
        AND public.is_goal_member(((storage.foldername(name))[1])::uuid)
    );

-- DELETE: uploader can remove their own objects.
DROP POLICY IF EXISTS "goal_journal_attach_delete" ON storage.objects;
CREATE POLICY "goal_journal_attach_delete"
    ON storage.objects
    FOR DELETE
    TO authenticated
    USING (
        bucket_id = 'goal-journal-attachments'
        AND owner = auth.uid()
    );
