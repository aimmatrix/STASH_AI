-- ============================================================================
-- Migration: Goal-chat attachments (image + file uploads)
-- ============================================================================
--
-- Adds an `attachments` jsonb column to goal_chat_messages so a message can
-- carry one or more uploaded images/files, and a private storage bucket
-- (`goal-chat-attachments`) scoped to goal members via RLS.
--
-- Attachment shape (one object per uploaded file):
--   {
--     "path":   "<goal_id>/<uuid>.<ext>",  -- storage object path (for signed URL)
--     "type":   "image" | "file",
--     "name":   "receipt.pdf",              -- original filename (file display)
--     "mime":   "image/jpeg",
--     "size":   12345,                       -- bytes
--     "width":  1200,                        -- image only (aspect ratio)
--     "height": 800                          -- image only
--   }
--
-- Storage objects are namespaced by goal id (first path segment) so a single
-- membership predicate (is_goal_member) gates read/write. Bucket is PRIVATE —
-- the client renders images via short-lived signed URLs, so a leaked URL does
-- not grant standing access (this is a finance app; chat attachments may be
-- receipts/statements).
--
-- Based on the LIVE goal_chat_fetch definition (pulled via pg_get_functiondef)
-- — the committed migration file had drifted and did not select the AI / reply
-- columns. This re-creates it with those columns PRESERVED plus `attachments`.
--
-- Safe to re-run.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. attachments column + guards
-- ----------------------------------------------------------------------------
ALTER TABLE goal_chat_messages
    ADD COLUMN IF NOT EXISTS attachments JSONB NOT NULL DEFAULT '[]'::jsonb;

COMMENT ON COLUMN goal_chat_messages.attachments IS
    'Array of uploaded attachment descriptors {path,type,name,mime,size,width,height}. '
    'Files live in the private goal-chat-attachments storage bucket under <goal_id>/.';

-- attachments must be a JSON array, at most 10 items.
ALTER TABLE goal_chat_messages DROP CONSTRAINT IF EXISTS goal_chat_messages_attachments_check;
ALTER TABLE goal_chat_messages ADD CONSTRAINT goal_chat_messages_attachments_check
    CHECK (jsonb_typeof(attachments) = 'array' AND jsonb_array_length(attachments) <= 10);

-- Relax the body length check: a message may have an EMPTY body when it carries
-- at least one attachment (image/file with no caption). Text-only messages
-- still require 1..2000 chars.
ALTER TABLE goal_chat_messages DROP CONSTRAINT IF EXISTS goal_chat_messages_body_check;
ALTER TABLE goal_chat_messages ADD CONSTRAINT goal_chat_messages_body_check
    CHECK (
        (length(body) BETWEEN 1 AND 2000)
        OR (length(body) = 0 AND jsonb_array_length(attachments) > 0)
    );

-- ----------------------------------------------------------------------------
-- 2. goal_chat_fetch — re-create from LIVE def, adding m.attachments to the
--    returned row. Everything else is byte-for-byte the live behaviour.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.goal_chat_fetch(
    p_goal_id    UUID,
    p_before_ts  TIMESTAMPTZ DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_caller     UUID := auth.uid();
    v_is_member  BOOLEAN;
    v_is_pro     BOOLEAN;
    v_limit      INT;
    v_capped     BOOLEAN := FALSE;
    v_total      INT;
    v_messages   JSONB;
BEGIN
    SELECT EXISTS (
        SELECT 1 FROM goals
        WHERE id = p_goal_id
          AND (
              user_id = v_caller
              OR id IN (SELECT goal_id FROM goal_contributors WHERE user_id = v_caller)
          )
    ) INTO v_is_member;

    IF NOT v_is_member THEN
        RETURN jsonb_build_object('messages', '[]'::jsonb, 'capped', FALSE);
    END IF;

    SELECT COALESCE(p.is_pro, FALSE) INTO v_is_pro
    FROM profiles p
    WHERE p.id = v_caller;

    IF v_is_pro THEN
        v_limit  := 200;
        v_capped := FALSE;
    ELSE
        v_limit := 50;
        SELECT COUNT(*) INTO v_total
        FROM (
            SELECT 1 FROM goal_chat_messages m
            WHERE m.goal_id = p_goal_id
            LIMIT 51
        ) probe;
        v_capped := (v_total > 50);
    END IF;

    SELECT COALESCE(jsonb_agg(row_to_json(t)::jsonb ORDER BY t.created_at DESC), '[]'::jsonb)
    INTO v_messages
    FROM (
        SELECT
            m.id, m.goal_id, m.sender_id, m.body, m.created_at,
            m.ai_persona, m.invoked_by_user_id,
            m.reply_to_message_id, m.reply_to_snapshot,
            m.attachments
        FROM goal_chat_messages m
        WHERE m.goal_id = p_goal_id
          AND (p_before_ts IS NULL OR m.created_at < p_before_ts)
          AND (
              v_is_pro
              OR m.id IN (
                  SELECT m2.id FROM goal_chat_messages m2
                  WHERE m2.goal_id = p_goal_id
                  ORDER BY m2.created_at DESC
                  LIMIT 50
              )
          )
        ORDER BY m.created_at DESC
        LIMIT v_limit
    ) t;

    RETURN jsonb_build_object('messages', v_messages, 'capped', v_capped);
END;
$function$;

GRANT EXECUTE ON FUNCTION goal_chat_fetch(UUID, TIMESTAMPTZ) TO authenticated;

-- ----------------------------------------------------------------------------
-- 3. Private storage bucket for chat attachments
-- ----------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public)
VALUES ('goal-chat-attachments', 'goal-chat-attachments', false)
ON CONFLICT (id) DO NOTHING;

-- SELECT: any member of the goal whose id is the first path segment.
-- The regex guard avoids a uuid-cast error on any malformed object name.
DROP POLICY IF EXISTS "goal_chat_attach_select" ON storage.objects;
CREATE POLICY "goal_chat_attach_select"
    ON storage.objects
    FOR SELECT
    TO authenticated
    USING (
        bucket_id = 'goal-chat-attachments'
        AND (storage.foldername(name))[1] ~* '^[0-9a-f-]{36}$'
        AND public.is_goal_member(((storage.foldername(name))[1])::uuid)
    );

-- INSERT: members can upload into their goal's folder; uploader owns the object.
DROP POLICY IF EXISTS "goal_chat_attach_insert" ON storage.objects;
CREATE POLICY "goal_chat_attach_insert"
    ON storage.objects
    FOR INSERT
    TO authenticated
    WITH CHECK (
        bucket_id = 'goal-chat-attachments'
        AND owner = auth.uid()
        AND (storage.foldername(name))[1] ~* '^[0-9a-f-]{36}$'
        AND public.is_goal_member(((storage.foldername(name))[1])::uuid)
    );

-- DELETE: uploader can remove their own objects (mirrors the message unsend).
DROP POLICY IF EXISTS "goal_chat_attach_delete" ON storage.objects;
CREATE POLICY "goal_chat_attach_delete"
    ON storage.objects
    FOR DELETE
    TO authenticated
    USING (
        bucket_id = 'goal-chat-attachments'
        AND owner = auth.uid()
    );
