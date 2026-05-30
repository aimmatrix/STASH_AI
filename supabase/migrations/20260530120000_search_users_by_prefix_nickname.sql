-- ============================================================================
-- search_users_by_prefix — also match on NICKNAME (Friends search by nickname)
-- ============================================================================
-- Extends the typeahead so users can be found by their chosen nickname as well
-- as their @username. username is citext (case-insensitive LIKE); nickname is
-- plain TEXT, so it's matched with ILIKE. We still require a non-null username
-- and return it on every row, because send_friend_request takes a username.
-- The result now also carries `nickname` so the dropdown can show it.
-- ============================================================================

CREATE OR REPLACE FUNCTION search_users_by_prefix(p_prefix TEXT, p_limit INT DEFAULT 8)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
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

    -- Cap input length. Nicknames go up to 30 chars, usernames to 20, so cap at 30.
    v_clean := substring(v_clean, 1, 30);

    -- ESCAPE the % and _ wildcards so a user typing "_" / "%" can't broaden the
    -- match. Both citext LIKE and ILIKE honour the ESCAPE clause.
    v_clean := replace(replace(v_clean, '\', '\\'), '%', '\%');
    v_clean := replace(v_clean, '_', '\_');

    WITH matches AS (
        SELECT p.id, p.username, p.nickname, p.full_name
          FROM profiles p
         WHERE p.username IS NOT NULL          -- always need a username to send a request to
           AND p.id <> v_caller
           AND (
                 p.username LIKE (v_clean || '%')::citext ESCAPE '\'
              OR (p.nickname IS NOT NULL AND p.nickname ILIKE (v_clean || '%') ESCAPE '\')
               )
         -- Surface username-prefix matches first, then nickname-only matches.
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
$$;

COMMENT ON FUNCTION search_users_by_prefix(TEXT, INT) IS
    'Returns up to N users whose username OR nickname starts with the given prefix (case-insensitive). Each row carries username, nickname and the relationship status with the caller so the Friends search dropdown can render the right action and display the nickname.';

GRANT EXECUTE ON FUNCTION search_users_by_prefix(TEXT, INT) TO authenticated;
