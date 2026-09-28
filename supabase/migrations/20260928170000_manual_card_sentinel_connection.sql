-- ensure_manual_bank_connection is meant to return the user's "Manual cards"
-- connection, but it returned their OLDEST manual connection of any kind. A
-- user whose first manual connection was a named bank ("Barclays", from
-- ensure_manual_bank_connection_for_institution) would get a new manual card
-- filed under that bank, shown with its name, and hidden or emptied along
-- with it. Still reachable from components/StatementAccountPicker.tsx and the
-- Manual{Credit,Debit}CardForm create paths.
--
-- Now it looks up the sentinel by its own provider_connection_id
-- ('manual:<user id>'), which the unique index on (provider,
-- provider_connection_id) makes exact. Every existing sentinel on prod
-- (checked 2026-09-28) carries that id and institution_id 'manual'. The insert
-- goes through ON CONFLICT so a revoked sentinel is reactivated and two
-- concurrent calls can't raise a unique violation.
-- Body is the live definition (pulled 2026-09-28) with only the lookup and the
-- insert changed; CREATE OR REPLACE keeps the grants (authenticated,
-- service_role).

CREATE OR REPLACE FUNCTION public.ensure_manual_bank_connection(p_user_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    v_caller UUID := auth.uid();
    v_connection_id UUID;
BEGIN
    IF v_caller IS NULL OR v_caller <> p_user_id THEN
        RAISE EXCEPTION 'not_authenticated';
    END IF;

    SELECT id
      INTO v_connection_id
      FROM bank_connections
     WHERE user_id = p_user_id
       AND provider = 'manual'
       AND provider_connection_id = 'manual:' || p_user_id::TEXT
       AND status <> 'revoked';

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
        'manual:' || p_user_id::TEXT,
        'manual',
        'Manual cards',
        NULL,
        'active',
        false,
        NULL
    )
    ON CONFLICT (provider, provider_connection_id)
        DO UPDATE SET status = 'active'
    RETURNING id INTO v_connection_id;

    RETURN v_connection_id;
END;
$function$;
