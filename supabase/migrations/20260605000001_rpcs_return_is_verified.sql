-- Surface profiles.is_verified through every SECURITY DEFINER RPC that already
-- returns is_pro, so the VerifiedBadge ("FOUNDER" pill) renders for OTHER users
-- (friends, group members, chat authors, contributors), not just the viewer's
-- own profile.
--
-- Each function below is the LIVE definition (pulled via pg_get_functiondef on
-- 2026-06-05 to avoid regressing prod — see "Supabase migration divergence"),
-- with one additive change: is_verified added next to every is_pro the function
-- returns to the client. No behaviour, gating, or signature is otherwise touched.
--
-- NOT modified (they only GATE on the caller's is_pro, never return it):
--   create_sub_goal, update_sub_goal, join_shared_goal, goal_chat_fetch.

-- ── list_friends_overview ────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.list_friends_overview()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    v_caller UUID := auth.uid();
    v_friends JSONB;
    v_incoming JSONB;
    v_outgoing JSONB;
BEGIN
    IF v_caller IS NULL THEN
        RETURN jsonb_build_object('error', 'unauthenticated');
    END IF;

    SELECT COALESCE(jsonb_agg(
        jsonb_build_object(
            'request_id', fr.id,
            'user_id', other.id,
            'username', other.username,
            'full_name', other.full_name,
            'nickname', other.nickname,
            'avatar_url', other.avatar_url,
            'is_pro', COALESCE(other.is_pro, false),
            'is_verified', COALESCE(other.is_verified, false)
        )
        ORDER BY other.username::text
    ), '[]'::jsonb)
      INTO v_friends
      FROM friend_requests fr
      JOIN profiles other ON other.id = CASE
          WHEN fr.sender_id = v_caller THEN fr.recipient_id
          ELSE fr.sender_id
      END
     WHERE fr.status = 'accepted'
       AND (fr.sender_id = v_caller OR fr.recipient_id = v_caller);

    SELECT COALESCE(jsonb_agg(
        jsonb_build_object(
            'request_id', fr.id,
            'user_id', sender.id,
            'username', sender.username,
            'full_name', sender.full_name,
            'nickname', sender.nickname,
            'avatar_url', sender.avatar_url,
            'is_pro', COALESCE(sender.is_pro, false),
            'is_verified', COALESCE(sender.is_verified, false),
            'created_at', fr.created_at
        )
        ORDER BY fr.created_at DESC
    ), '[]'::jsonb)
      INTO v_incoming
      FROM friend_requests fr
      JOIN profiles sender ON sender.id = fr.sender_id
     WHERE fr.status = 'pending' AND fr.recipient_id = v_caller;

    SELECT COALESCE(jsonb_agg(
        jsonb_build_object(
            'request_id', fr.id,
            'user_id', recipient.id,
            'username', recipient.username,
            'full_name', recipient.full_name,
            'nickname', recipient.nickname,
            'avatar_url', recipient.avatar_url,
            'is_pro', COALESCE(recipient.is_pro, false),
            'is_verified', COALESCE(recipient.is_verified, false),
            'created_at', fr.created_at
        )
        ORDER BY fr.created_at DESC
    ), '[]'::jsonb)
      INTO v_outgoing
      FROM friend_requests fr
      JOIN profiles recipient ON recipient.id = fr.recipient_id
     WHERE fr.status = 'pending' AND fr.sender_id = v_caller;

    RETURN jsonb_build_object(
        'friends', v_friends,
        'incoming_pending', v_incoming,
        'outgoing_pending', v_outgoing
    );
END;
$function$;

-- ── find_user_by_username ────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.find_user_by_username(p_username text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    v_caller UUID := auth.uid();
    v_clean TEXT := trim(coalesce(p_username, ''));
    v_user RECORD;
    v_request_status TEXT;
    v_request_id UUID;
    v_is_outgoing BOOLEAN;
BEGIN
    IF v_caller IS NULL THEN RETURN jsonb_build_object('found', false, 'reason', 'unauthenticated'); END IF;
    IF v_clean !~ '^[A-Za-z0-9_]{3,20}$' THEN RETURN jsonb_build_object('found', false, 'reason', 'invalid'); END IF;
    SELECT id, username, full_name, is_pro, is_verified INTO v_user FROM profiles WHERE username = v_clean::citext LIMIT 1;
    IF v_user.id IS NULL THEN RETURN jsonb_build_object('found', false, 'reason', 'not_found'); END IF;
    IF v_user.id = v_caller THEN RETURN jsonb_build_object('found', false, 'reason', 'self'); END IF;
    SELECT id, status, sender_id = v_caller INTO v_request_id, v_request_status, v_is_outgoing
      FROM friend_requests
     WHERE (sender_id = v_caller AND recipient_id = v_user.id) OR (sender_id = v_user.id AND recipient_id = v_caller)
     ORDER BY updated_at DESC LIMIT 1;
    RETURN jsonb_build_object('found', true,
        'user', jsonb_build_object(
            'id', v_user.id,
            'username', v_user.username,
            'full_name', v_user.full_name,
            'is_pro', COALESCE(v_user.is_pro, false),
            'is_verified', COALESCE(v_user.is_verified, false)
        ),
        'relationship', CASE
            WHEN v_request_status IS NULL THEN 'none'
            WHEN v_request_status = 'accepted' THEN 'friends'
            WHEN v_request_status = 'pending' AND v_is_outgoing THEN 'pending_sent'
            WHEN v_request_status = 'pending' AND NOT v_is_outgoing THEN 'pending_received'
            WHEN v_request_status = 'rejected' AND v_is_outgoing THEN 'rejected_sent'
            ELSE 'none' END,
        'request_id', v_request_id);
END;
$function$;

-- ── search_users_by_prefix ───────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.search_users_by_prefix(p_prefix text, p_limit integer DEFAULT 8)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    v_caller UUID := auth.uid();
    v_clean TEXT := trim(coalesce(p_prefix, ''));
    v_limit INT := LEAST(GREATEST(coalesce(p_limit, 8), 1), 20);
    v_results JSONB;
BEGIN
    IF v_caller IS NULL THEN
        RETURN jsonb_build_object('results', '[]'::jsonb);
    END IF;

    IF length(v_clean) < 1 THEN
        RETURN jsonb_build_object('results', '[]'::jsonb);
    END IF;

    v_clean := substring(v_clean, 1, 30);

    v_clean := replace(replace(v_clean, '\', '\\'), '%', '\%');
    v_clean := replace(v_clean, '_', '\_');

    WITH matches AS (
        SELECT p.id, p.username, p.nickname, p.full_name, p.is_pro, p.is_verified
          FROM profiles p
         WHERE p.username IS NOT NULL
           AND p.id <> v_caller
           AND (
                 p.username LIKE (v_clean || '%')::citext ESCAPE '\'
              OR (p.nickname IS NOT NULL AND p.nickname ILIKE (v_clean || '%') ESCAPE '\')
               )
         ORDER BY (p.username LIKE (v_clean || '%')::citext ESCAPE '\') DESC,
                  p.username::text ASC
         LIMIT v_limit
    ),
    enriched AS (
        SELECT
            m.id,
            m.username,
            m.nickname,
            m.full_name,
            m.is_pro,
            m.is_verified,
            fr.id AS request_id,
            fr.status AS request_status,
            (fr.sender_id = v_caller) AS is_outgoing
          FROM matches m
          LEFT JOIN LATERAL (
              SELECT id, status, sender_id
                FROM friend_requests
               WHERE (sender_id = v_caller AND recipient_id = m.id)
                  OR (sender_id = m.id AND recipient_id = v_caller)
               ORDER BY updated_at DESC
               LIMIT 1
          ) fr ON true
    )
    SELECT COALESCE(jsonb_agg(
        jsonb_build_object(
            'user_id', id,
            'username', username,
            'nickname', nickname,
            'full_name', full_name,
            'is_pro', COALESCE(is_pro, false),
            'is_verified', COALESCE(is_verified, false),
            'relationship', CASE
                WHEN request_status IS NULL THEN 'none'
                WHEN request_status = 'accepted' THEN 'friends'
                WHEN request_status = 'pending' AND is_outgoing THEN 'pending_sent'
                WHEN request_status = 'pending' AND NOT is_outgoing THEN 'pending_received'
                ELSE 'none'
            END,
            'request_id', request_id
        )
        ORDER BY username::text ASC
    ), '[]'::jsonb)
      INTO v_results
      FROM enriched;

    RETURN jsonb_build_object('results', v_results);
END;
$function$;

-- ── get_member_profiles ──────────────────────────────────────────────────────
-- RETURNS TABLE: adding the is_verified OUT column changes the return type, which
-- CREATE OR REPLACE cannot do ("cannot change return type of existing function"),
-- so we DROP first. Safe: the function is only called by name via supabase.rpc()
-- from the client — nothing in the DB depends on it.
DROP FUNCTION IF EXISTS public.get_member_profiles(uuid[]);
CREATE OR REPLACE FUNCTION public.get_member_profiles(p_user_ids uuid[])
 RETURNS TABLE(id uuid, nickname text, username text, full_name text, email_prefix text, avatar_url text, is_pro boolean, is_verified boolean)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
    IF p_user_ids IS NULL OR cardinality(p_user_ids) = 0 THEN
        RETURN;
    END IF;

    RETURN QUERY
    SELECT
        p.id,
        p.nickname::text,
        p.username::text,
        p.full_name::text,
        CASE
            WHEN au.email IS NOT NULL AND position('@' in au.email) > 1
                THEN split_part(au.email, '@', 1)
            ELSE NULL
        END::text AS email_prefix,
        p.avatar_url::text,
        COALESCE(p.is_pro, false) AS is_pro,
        COALESCE(p.is_verified, false) AS is_verified
    FROM profiles p
    LEFT JOIN auth.users au ON au.id = p.id
    WHERE p.id = ANY(p_user_ids);
END;
$function$;

-- DROP above wiped the function's ACL; restore the original EXECUTE grants
-- (proacl was anon/authenticated/service_role + PUBLIC). PUBLIC is re-granted by
-- default on CREATE; we re-add the explicit role grants to match the prior ACL.
GRANT EXECUTE ON FUNCTION public.get_member_profiles(uuid[]) TO anon, authenticated, service_role;

-- ── get_shared_goal_detail ───────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.get_shared_goal_detail(p_goal_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    v_caller            UUID := auth.uid();
    v_goal              goals%ROWTYPE;
    v_caller_is_creator BOOLEAN;
    v_is_member         BOOLEAN;
    v_contributors      JSONB;
    v_contributions     JSONB;
BEGIN
    SELECT * INTO v_goal FROM goals WHERE id = p_goal_id AND is_shared = true;
    IF NOT FOUND THEN RETURN jsonb_build_object('error', 'goal_not_found'); END IF;

    v_caller_is_creator := (v_goal.user_id = v_caller);

    IF NOT v_caller_is_creator THEN
        SELECT EXISTS (
            SELECT 1 FROM goal_contributors WHERE goal_id = p_goal_id AND user_id = v_caller
        ) INTO v_is_member;
    ELSE
        v_is_member := true;
    END IF;

    IF NOT v_is_member THEN RETURN jsonb_build_object('error', 'not_a_member'); END IF;

    SELECT jsonb_agg(
        jsonb_build_object(
            'user_id', m.uid,
            'display_name', COALESCE(
                NULLIF(TRIM(p.nickname), ''),
                NULLIF(TRIM(p.full_name), ''),
                NULLIF(TRIM(u.raw_user_meta_data->>'full_name'), ''),
                NULLIF(TRIM(u.raw_user_meta_data->>'name'), ''),
                NULLIF(TRIM(p.username), ''),
                SPLIT_PART(u.email, '@', 1)
            ),
            'is_creator', (m.uid = v_goal.user_id),
            'is_pro', COALESCE(p.is_pro, false),
            'is_verified', COALESCE(p.is_verified, false),
            'joined_at',  m.joined_at
        )
        ORDER BY (m.uid = v_goal.user_id) DESC, m.joined_at ASC NULLS FIRST
    )
    INTO v_contributors
    FROM (
        SELECT v_goal.user_id AS uid, v_goal.created_at AS joined_at
        UNION ALL
        SELECT user_id, joined_at FROM goal_contributors WHERE goal_id = p_goal_id
    ) AS m(uid, joined_at)
    JOIN auth.users u ON u.id = m.uid
    LEFT JOIN profiles p ON p.id = m.uid;

    SELECT jsonb_agg(
        jsonb_build_object(
            'id', c.id,
            'contributor_id', c.contributor_id,
            'display_name', COALESCE(
                NULLIF(TRIM(p.nickname), ''),
                NULLIF(TRIM(p.full_name), ''),
                NULLIF(TRIM(u.raw_user_meta_data->>'full_name'), ''),
                NULLIF(TRIM(u.raw_user_meta_data->>'name'), ''),
                NULLIF(TRIM(p.username), ''),
                SPLIT_PART(u.email, '@', 1)
            ),
            'is_creator', (c.contributor_id = v_goal.user_id),
            'is_pro', COALESCE(p.is_pro, false),
            'is_verified', COALESCE(p.is_verified, false),
            'amount', c.amount,
            'source_amount', COALESCE(c.source_amount, c.amount),
            'source_currency', COALESCE(c.source_currency, v_goal.currency_code),
            'exchange_rate', COALESCE(c.exchange_rate, 1),
            'note', c.note,
            'created_at', c.created_at
        )
        ORDER BY c.created_at DESC
    )
    INTO v_contributions
    FROM goal_contributions c
    JOIN auth.users u ON u.id = c.contributor_id
    LEFT JOIN profiles p ON p.id = c.contributor_id
    WHERE c.goal_id = p_goal_id
      AND c.created_at >= COALESCE(v_goal.share_history_start_at, v_goal.created_at);

    RETURN jsonb_build_object(
        'goal', jsonb_build_object(
            'id', v_goal.id,
            'user_id', v_goal.user_id,
            'name', v_goal.name,
            'emoji', v_goal.emoji,
            'target_amount', v_goal.target_amount,
            'current_amount', v_goal.current_amount,
            'currency_code', v_goal.currency_code,
            'invite_code', v_goal.invite_code,
            'target_date', v_goal.target_date,
            'created_at', v_goal.created_at,
            'share_history_start_at', v_goal.share_history_start_at
        ),
        'contributors', COALESCE(v_contributors, '[]'::JSONB),
        'contributions', COALESCE(v_contributions, '[]'::JSONB),
        'caller_is_creator', v_caller_is_creator,
        'caller_id', v_caller
    );
END;
$function$;
