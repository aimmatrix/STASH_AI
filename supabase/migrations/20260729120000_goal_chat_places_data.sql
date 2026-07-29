-- Group-chat Nearby: persist the venue card alongside the AI message.
--
-- The card is rendered EXCLUSIVELY from this payload (never from the model's
-- prose), and an @atlas reply in a shared goal chat is read by every member —
-- so the venues have to live on the row, not in the asking device's memory.
-- Same jsonb-blob shape as reply_to_snapshot / attachments.
--
-- Contract: supabase/functions/gemini-proxy/nearby.ts::NearbyPlacesData,
-- validated client-side by lib/nearbyTypes.ts::normalizeNearbyPlacesData.
--
-- Column-level grants are not needed here: goal_chat_messages carries
-- table-level INSERT/SELECT for `authenticated`, so a new column inherits them
-- (unlike public.profiles, which is column-scoped).

BEGIN;

ALTER TABLE public.goal_chat_messages
    ADD COLUMN IF NOT EXISTS places_data jsonb;

COMMENT ON COLUMN public.goal_chat_messages.places_data IS
    'Nearby venue card payload (NearbyPlacesData) for an AI reply that ran a Places search. NULL for every other message.';

-- goal_chat_fetch projects an explicit column list, so the new field is
-- invisible to the client until it is added here. Body is otherwise unchanged
-- from the live definition (pulled 2026-07-29).
CREATE OR REPLACE FUNCTION public.goal_chat_fetch(
    p_goal_id uuid,
    p_before_ts timestamp with time zone DEFAULT NULL::timestamp with time zone
)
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

    SELECT (
        COALESCE(p.is_pro, FALSE)
        AND (p.subscription_status IS NULL OR p.subscription_status IN ('active', 'trialing', 'past_due'))
        AND (p.subscription_current_period_end IS NULL OR p.subscription_current_period_end > now())
    ) INTO v_is_pro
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
            m.attachments,
            m.places_data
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

COMMIT;
