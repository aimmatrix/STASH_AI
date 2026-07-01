-- ============================================================================
-- Lifecycle cohort: require real last_active_at for dormancy classification
-- ============================================================================
-- CLAUDE: pull live pg_get_functiondef and merge before applying
-- (migration-divergence rule).
--
-- Inactivity win-back rungs must NOT treat created_at as a proxy for last open.
-- Onboarding drip (D0–D14) still keys off created_at via account_age_hours.
-- ============================================================================

DROP FUNCTION IF EXISTS public.get_lifecycle_cohort(timestamp with time zone, boolean);

CREATE FUNCTION public.get_lifecycle_cohort(
    p_now timestamp with time zone,
    p_include_dormant boolean DEFAULT false
)
RETURNS TABLE(
    user_id uuid,
    email text,
    language text,
    full_name text,
    nickname text,
    currency_symbol text,
    is_pro boolean,
    has_push boolean,
    activated boolean,
    account_age_hours double precision,
    days_inactive double precision
)
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO ''
AS $function$
    SELECT
        p.id AS user_id,
        CASE WHEN COALESCE(np.notify_lifecycle_email, true)
             THEN u.email::text
             ELSE NULL
        END AS email,
        p.language,
        p.full_name,
        p.nickname,
        p.currency_symbol,
        COALESCE(p.is_pro, false) AS is_pro,
        (
            COALESCE(np.notify_lifecycle, true)
            AND EXISTS (SELECT 1 FROM public.push_tokens pt WHERE pt.user_id = p.id)
        ) AS has_push,
        (
            COALESCE(p.atlas_messages_this_month, 0) > 0
            OR EXISTS (SELECT 1 FROM public.transactions tx WHERE tx.user_id = p.id)
        ) AS activated,
        EXTRACT(EPOCH FROM (p_now - p.created_at)) / 3600.0 AS account_age_hours,
        -- Dormancy ladder only: real last_active_at required. NULL → 0 (not dormant).
        CASE
            WHEN p.last_active_at IS NOT NULL
            THEN EXTRACT(EPOCH FROM (p_now - p.last_active_at)) / 86400.0
            ELSE 0
        END AS days_inactive
    FROM public.profiles p
    JOIN auth.users u ON u.id = p.id
    LEFT JOIN public.user_notification_prefs np ON np.user_id = p.id
    WHERE p.has_completed_onboarding = true
      AND (
            -- Onboarding drip cohort (UNCHANGED): first ~18 days since signup.
            p.created_at > p_now - interval '18 days'
            -- Dormant win-back cohort: must have a real last_active_at signal.
            OR (
                p_include_dormant
                AND p.last_active_at IS NOT NULL
                AND p.last_active_at < p_now - interval '2 days'
                AND p.last_active_at > p_now - interval '120 days'
            )
          )
      AND (
            COALESCE(np.notify_lifecycle, true) = true
            OR (COALESCE(np.notify_lifecycle_email, true) = true AND u.email IS NOT NULL)
          );
$function$;

REVOKE ALL ON FUNCTION public.get_lifecycle_cohort(timestamp with time zone, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_lifecycle_cohort(timestamp with time zone, boolean) TO service_role;
