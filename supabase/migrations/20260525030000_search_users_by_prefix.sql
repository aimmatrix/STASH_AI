-- ============================================================================
-- search_users_by_prefix — typeahead for the Friends search
-- ============================================================================
-- Returns up to 8 matches whose username starts with the given prefix
-- (case-insensitive, citext). Each row carries the relationship state with
-- the caller so the dropdown can render the right action (Add / Pending /
-- Friends / Requested you). Excludes the caller themselves.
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

    -- Require at least one character. Don't validate full format here — the
    -- typeahead can fire on 1-2 chars (we only show users whose username
    -- contains valid chars anyway, because the column has a CHECK constraint).
    IF length(v_clean) < 1 THEN
        RETURN jsonb_build_object('results', '[]'::jsonb);
    END IF;

    -- Cap input length to avoid pathological queries. Allow up to 20 (the
    -- username max). citext LIKE handles case-insensitivity for free.
    v_clean := substring(v_clean, 1, 20);

    -- ESCAPE the % and _ wildcards in the prefix so a user typing "_" or "%"
    -- doesn't get an unexpected match. citext supports LIKE with escape clause.
    v_clean := replace(replace(v_clean, '\', '\\'), '%', '\%');
    v_clean := replace(v_clean, '_', '\_');

    WITH matches AS (
        SELECT p.id, p.username, p.full_name
          FROM profiles p
         WHERE p.username IS NOT NULL
           AND p.id <> v_caller
           AND p.username LIKE (v_clean || '%')::citext ESCAPE '\'
         ORDER BY p.username::text ASC
         LIMIT v_limit
    ),
    enriched AS (
        SELECT
            m.id,
            m.username,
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
    'Returns up to N users whose username starts with the given prefix (case-insensitive). Each row carries the relationship status with the caller so the Friends search dropdown can render the right action.';

GRANT EXECUTE ON FUNCTION search_users_by_prefix(TEXT, INT) TO authenticated;
