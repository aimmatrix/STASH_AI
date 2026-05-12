-- ============================================================================
-- Manual bank accounts — one manual bank_connections row per institution brand
-- ============================================================================
-- Cards continue using ensure_manual_bank_connection(user_id). Cash accounts use
-- ensure_manual_bank_connection_for_institution(user_id, institution_display_name)
-- so Halifax vs Barclays get distinct connections with correct institution_name.
-- ============================================================================

CREATE OR REPLACE FUNCTION ensure_manual_bank_connection_for_institution(
    p_user_id UUID,
    p_institution_name TEXT
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_caller UUID := auth.uid();
    v_connection_id UUID;
    v_name TEXT := trim(both from coalesce(p_institution_name, ''));
BEGIN
    IF v_caller IS NULL OR v_caller <> p_user_id THEN
        RAISE EXCEPTION 'not_authenticated';
    END IF;

    IF length(v_name) = 0 THEN
        RAISE EXCEPTION 'institution_name_required';
    END IF;

    SELECT id
      INTO v_connection_id
      FROM bank_connections
     WHERE user_id = p_user_id
       AND provider = 'manual'
       AND institution_name = v_name
       AND status <> 'revoked'
     ORDER BY created_at ASC
     LIMIT 1;

    IF v_connection_id IS NOT NULL THEN
        RETURN v_connection_id;
    END IF;

    INSERT INTO bank_connections (
        user_id,
        provider,
        provider_connection_id,
        institution_id,
        institution_name,
        institution_logo_url,
        status,
        sync_in_progress,
        last_synced_at
    )
    VALUES (
        p_user_id,
        'manual',
        'manual:' || p_user_id::TEXT || ':' || md5(v_name),
        'manual:' || lower(regexp_replace(v_name, '\s+', '_', 'g')),
        v_name,
        NULL,
        'active',
        false,
        NULL
    )
    RETURNING id INTO v_connection_id;

    RETURN v_connection_id;
END;
$$;

COMMENT ON FUNCTION ensure_manual_bank_connection_for_institution(UUID, TEXT) IS
    'Returns or creates a manual bank_connections row scoped to a display institution name (multi-bank manual tracking).';

GRANT EXECUTE ON FUNCTION ensure_manual_bank_connection_for_institution(UUID, TEXT) TO authenticated;
