-- ============================================================================
-- Migration: Goal chat reply threading
-- ============================================================================
--
-- Adds WhatsApp-style reply threading to `goal_chat_messages`. Each message
-- may carry an optional pointer to the message it's replying to, plus a
-- frozen-in-time snapshot of that message's body + author label + persona.
-- The snapshot is what we render on the bubble's reply quote — it survives
-- deletion of the original (so the quote keeps its context even if the
-- author deletes the original within the 5-minute unsend window).
--
-- Columns added (both nullable, safe additive change):
--   * reply_to_message_id UUID   — FK to goal_chat_messages.id, ON DELETE SET
--                                  NULL so deleting the original doesn't
--                                  cascade-delete replies; the snapshot still
--                                  renders.
--   * reply_to_snapshot   JSONB  — { body: text, sender_label: text,
--                                    persona: 'atlas' | 'solon' | null }.
--                                  Stored at send time. Body is trimmed to
--                                  300 chars client-side, but no DB-level
--                                  length check (jsonb is opaque).
--
-- The `goal_chat_fetch` RPC is updated to include these columns in its
-- response payload so the client can render the quote without an extra
-- round-trip.
--
-- Safe to re-run.
-- ============================================================================

ALTER TABLE goal_chat_messages
    ADD COLUMN IF NOT EXISTS reply_to_message_id UUID
        REFERENCES goal_chat_messages(id) ON DELETE SET NULL;

ALTER TABLE goal_chat_messages
    ADD COLUMN IF NOT EXISTS reply_to_snapshot JSONB;

COMMENT ON COLUMN goal_chat_messages.reply_to_message_id IS
    'FK to the message this one is replying to. Nullable. ON DELETE SET NULL '
    'so the reply persists even if the original is unsent.';

COMMENT ON COLUMN goal_chat_messages.reply_to_snapshot IS
    'Frozen snapshot of the target message: { body, sender_label, persona }. '
    'Rendered as the reply quote on the bubble — survives deletion of the '
    'original. Set by the client at send time.';

-- Index isn't strictly needed yet (we don't query *by* reply target on the
-- read path — the snapshot is on the row itself), but it makes "find all
-- replies to this message" cheap if we ever expose threading affordances.
CREATE INDEX IF NOT EXISTS idx_goal_chat_messages_reply_to
    ON goal_chat_messages (reply_to_message_id)
    WHERE reply_to_message_id IS NOT NULL;

-- ----------------------------------------------------------------------------
-- Extend goal_chat_fetch to surface the reply columns.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.goal_chat_fetch(p_goal_id uuid, p_before_ts timestamp with time zone DEFAULT NULL::timestamp with time zone)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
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
            m.reply_to_message_id, m.reply_to_snapshot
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
