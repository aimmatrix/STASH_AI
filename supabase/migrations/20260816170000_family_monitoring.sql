-- ═══════════════════════════════════════════════════════════════════════════
-- Family Monitoring — consent flow, parent-set spending limits, alert ledger
-- 2026-08-16
--
-- Design invariants:
--   • Parents NEVER get row-level access to a member's transactions. The only
--     cross-user read is get_family_spending_summary(), which returns
--     aggregate sums (week/month totals + per-category) and requires the
--     member's explicit consent (family_links.monitoring_consented_at).
--   • Same security posture as family_chores: tables carry SELECT-only RLS
--     scoped to link participants; ALL writes go through SECURITY DEFINER
--     RPCs; every function is revoked from PUBLIC/anon (anon inherits
--     EXECUTE via PUBLIC otherwise).
--   • "Spend" mirrors lib/transactionFilters.ts isCountableSpend: amount < 0,
--     excluding 'Manual Stash'/'Goal' internal transfers, 'Adjustment'
--     reconciliations, and linked-account credit-card repayments. Keep in
--     lockstep with that file and supabase/functions/_shared/familyLimits.ts.
--   • transactions rows carry NO currency column — amounts are in the row
--     owner's profiles.currency_code, so the summary reports the member's
--     home currency and limits are stored in it.
-- ═══════════════════════════════════════════════════════════════════════════

-- ── 1. Consent columns on family_links ─────────────────────────────────────
-- Pending request  = monitoring_requested_at NOT NULL AND consented NULL.
-- Monitoring active = link status 'active' AND monitoring_consented_at NOT NULL.

ALTER TABLE public.family_links
    ADD COLUMN IF NOT EXISTS monitoring_requested_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS monitoring_consented_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS monitoring_declined_at  TIMESTAMPTZ;

COMMENT ON COLUMN public.family_links.monitoring_consented_at IS
    'Member''s explicit consent to share spending SUMMARIES (aggregates only) with the parent. NULL = not sharing. Set/cleared only via monitoring RPCs.';
COMMENT ON COLUMN public.family_links.monitoring_declined_at IS
    'Set when the member declines a request or revokes sharing; request_family_monitoring enforces a re-ask cooldown against it so a parent cannot pester.';

-- ── 2. family_spending_limits ──────────────────────────────────────────────
-- One limit per (link, category); category NULL = overall spending.

CREATE TABLE IF NOT EXISTS public.family_spending_limits (
    id             UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    link_id        UUID        NOT NULL REFERENCES public.family_links(id) ON DELETE CASCADE,
    category       TEXT        CHECK (category IS NULL OR char_length(category) BETWEEN 1 AND 60),
    period         TEXT        NOT NULL CHECK (period IN ('weekly', 'monthly')),
    limit_amount   NUMERIC     NOT NULL CHECK (limit_amount > 0),
    currency_code  TEXT        NOT NULL DEFAULT 'GBP',
    created_by     UUID        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS family_spending_limits_link_category_uq
    ON public.family_spending_limits (link_id, COALESCE(category, '__overall__'));
CREATE INDEX IF NOT EXISTS family_spending_limits_link_idx
    ON public.family_spending_limits (link_id);

DROP TRIGGER IF EXISTS trg_family_spending_limits_set_updated_at ON public.family_spending_limits;
CREATE TRIGGER trg_family_spending_limits_set_updated_at
    BEFORE UPDATE ON public.family_spending_limits
    FOR EACH ROW
    EXECUTE FUNCTION public._set_updated_at();

ALTER TABLE public.family_spending_limits ENABLE ROW LEVEL SECURITY;

-- Both sides of the link may read (the member sees limits set on them).
DROP POLICY IF EXISTS "family_spending_limits_select_participants" ON public.family_spending_limits;
CREATE POLICY "family_spending_limits_select_participants" ON public.family_spending_limits
    FOR SELECT TO authenticated
    USING (EXISTS (
        SELECT 1 FROM public.family_links l
         WHERE l.id = family_spending_limits.link_id
           AND auth.uid() IN (l.parent_id, l.member_id)
    ));
-- No INSERT/UPDATE/DELETE policies — writes only via RPCs below.

-- ── 3. family_limit_alerts — cron dedup ledger ─────────────────────────────
-- The notify-family-limits cron INSERTs (limit_id, period_start, threshold)
-- before pushing; the UNIQUE constraint makes re-sends impossible.

CREATE TABLE IF NOT EXISTS public.family_limit_alerts (
    id            UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    limit_id      UUID        NOT NULL REFERENCES public.family_spending_limits(id) ON DELETE CASCADE,
    link_id       UUID        NOT NULL REFERENCES public.family_links(id) ON DELETE CASCADE,
    period_start  DATE        NOT NULL,
    threshold     SMALLINT    NOT NULL CHECK (threshold IN (80, 100)),
    sent_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (limit_id, period_start, threshold)
);

ALTER TABLE public.family_limit_alerts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "family_limit_alerts_select_participants" ON public.family_limit_alerts;
CREATE POLICY "family_limit_alerts_select_participants" ON public.family_limit_alerts
    FOR SELECT TO authenticated
    USING (EXISTS (
        SELECT 1 FROM public.family_links l
         WHERE l.id = family_limit_alerts.link_id
           AND auth.uid() IN (l.parent_id, l.member_id)
    ));
-- Writes: service role only (cron edge fn) — no policies needed, RLS blocks
-- authenticated writes and service_role bypasses RLS.

-- Strip Supabase's default table grants (same posture as family_chores):
-- without this, anon/authenticated keep TRUNCATE and REFERENCES, which are
-- NOT RLS-mediated. SELECT comes back for authenticated only; RLS scopes it.
REVOKE ALL ON public.family_spending_limits, public.family_limit_alerts FROM PUBLIC, anon, authenticated;
GRANT  SELECT ON public.family_spending_limits, public.family_limit_alerts TO authenticated;

-- ── 4. request_family_monitoring ───────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.request_family_monitoring(p_link_id UUID)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $fn$
DECLARE
    v_caller UUID := auth.uid();
    v_link   public.family_links%ROWTYPE;
BEGIN
    IF v_caller IS NULL THEN
        RETURN jsonb_build_object('error', 'not_authenticated');
    END IF;

    SELECT * INTO v_link FROM public.family_links WHERE id = p_link_id FOR UPDATE;
    IF NOT FOUND OR v_link.status <> 'active' THEN
        RETURN jsonb_build_object('error', 'link_not_found');
    END IF;
    IF v_link.parent_id <> v_caller THEN
        RETURN jsonb_build_object('error', 'not_authorized');
    END IF;
    IF v_link.monitoring_consented_at IS NOT NULL THEN
        RETURN jsonb_build_object('error', 'already_active');
    END IF;
    IF NOT public._family_parent_is_pro(v_caller) THEN
        RETURN jsonb_build_object('error', 'pro_required',
                                  'message', 'Family monitoring needs Stash Pro.');
    END IF;
    -- Anti-pestering cooldown: after a decline (or a member-initiated stop),
    -- the parent cannot re-ask for 72h. Tunable; the member always keeps the
    -- final say regardless.
    IF v_link.monitoring_declined_at IS NOT NULL
       AND v_link.monitoring_declined_at > now() - interval '72 hours' THEN
        RETURN jsonb_build_object('error', 'declined_recently');
    END IF;

    -- Idempotent: re-requesting just refreshes the timestamp.
    UPDATE public.family_links
       SET monitoring_requested_at = now()
     WHERE id = p_link_id;

    RETURN jsonb_build_object('success', true);
END;
$fn$;

-- ── 5. respond_family_monitoring ───────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.respond_family_monitoring(p_link_id UUID, p_accept BOOLEAN)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $fn$
DECLARE
    v_caller UUID := auth.uid();
    v_link   public.family_links%ROWTYPE;
BEGIN
    IF v_caller IS NULL THEN
        RETURN jsonb_build_object('error', 'not_authenticated');
    END IF;
    IF p_accept IS NULL THEN
        RETURN jsonb_build_object('error', 'invalid_response');
    END IF;

    SELECT * INTO v_link FROM public.family_links WHERE id = p_link_id FOR UPDATE;
    IF NOT FOUND OR v_link.status <> 'active' THEN
        RETURN jsonb_build_object('error', 'link_not_found');
    END IF;
    IF v_link.member_id <> v_caller THEN
        RETURN jsonb_build_object('error', 'not_authorized');
    END IF;
    IF v_link.monitoring_requested_at IS NULL THEN
        RETURN jsonb_build_object('error', 'no_pending_request');
    END IF;
    IF v_link.monitoring_consented_at IS NOT NULL THEN
        RETURN jsonb_build_object('error', 'already_active');
    END IF;

    IF p_accept THEN
        UPDATE public.family_links
           SET monitoring_consented_at = now(),
               monitoring_declined_at  = NULL
         WHERE id = p_link_id;
    ELSE
        UPDATE public.family_links
           SET monitoring_requested_at = NULL,
               monitoring_declined_at  = now()
         WHERE id = p_link_id;
    END IF;

    RETURN jsonb_build_object('success', true, 'accepted', p_accept);
END;
$fn$;

-- ── 6. stop_family_monitoring ──────────────────────────────────────────────
-- Either side can stop: the parent to tidy up, the member to revoke consent
-- at any time (their data, their exit — no Pro check on purpose).

CREATE OR REPLACE FUNCTION public.stop_family_monitoring(p_link_id UUID)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $fn$
DECLARE
    v_caller UUID := auth.uid();
    v_link   public.family_links%ROWTYPE;
BEGIN
    IF v_caller IS NULL THEN
        RETURN jsonb_build_object('error', 'not_authenticated');
    END IF;

    SELECT * INTO v_link FROM public.family_links WHERE id = p_link_id FOR UPDATE;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('error', 'link_not_found');
    END IF;
    IF v_caller NOT IN (v_link.parent_id, v_link.member_id) THEN
        RETURN jsonb_build_object('error', 'not_authorized');
    END IF;
    IF v_link.monitoring_requested_at IS NULL AND v_link.monitoring_consented_at IS NULL THEN
        RETURN jsonb_build_object('error', 'not_active');
    END IF;

    -- A member-initiated stop is a revocation — stamp the decline cooldown so
    -- the parent can't fire a re-request the same minute. A parent-initiated
    -- stop leaves it untouched.
    UPDATE public.family_links
       SET monitoring_requested_at = NULL,
           monitoring_consented_at = NULL,
           monitoring_declined_at  = CASE WHEN v_caller = v_link.member_id
                                          THEN now()
                                          ELSE monitoring_declined_at END
     WHERE id = p_link_id;

    -- Limits make no sense without monitoring; alerts cascade with them.
    DELETE FROM public.family_spending_limits WHERE link_id = p_link_id;

    RETURN jsonb_build_object('success', true);
END;
$fn$;

-- ── 7. set_family_spending_limit ───────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.set_family_spending_limit(
    p_link_id  UUID,
    p_category TEXT,
    p_period   TEXT,
    p_amount   NUMERIC
)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $fn$
DECLARE
    v_caller   UUID := auth.uid();
    v_link     public.family_links%ROWTYPE;
    v_category TEXT := NULLIF(TRIM(COALESCE(p_category, '')), '');
    v_currency TEXT;
    v_id       UUID;
BEGIN
    IF v_caller IS NULL THEN
        RETURN jsonb_build_object('error', 'not_authenticated');
    END IF;

    SELECT * INTO v_link FROM public.family_links WHERE id = p_link_id FOR UPDATE;
    IF NOT FOUND OR v_link.status <> 'active' THEN
        RETURN jsonb_build_object('error', 'link_not_found');
    END IF;
    IF v_link.parent_id <> v_caller THEN
        RETURN jsonb_build_object('error', 'not_authorized');
    END IF;
    IF v_link.monitoring_consented_at IS NULL THEN
        RETURN jsonb_build_object('error', 'not_consented');
    END IF;
    IF NOT public._family_parent_is_pro(v_caller) THEN
        RETURN jsonb_build_object('error', 'pro_required',
                                  'message', 'Family monitoring needs Stash Pro.');
    END IF;
    IF p_period IS NULL OR p_period NOT IN ('weekly', 'monthly') THEN
        RETURN jsonb_build_object('error', 'invalid_period');
    END IF;
    IF p_amount IS NULL OR p_amount <= 0 OR p_amount > 1000000 THEN
        RETURN jsonb_build_object('error', 'invalid_amount');
    END IF;
    IF v_category IS NOT NULL AND char_length(v_category) > 60 THEN
        RETURN jsonb_build_object('error', 'invalid_category');
    END IF;

    -- Limits live in the MEMBER's home currency — that is the currency their
    -- transaction amounts are denominated in (transactions carry no currency
    -- column), so comparisons need no FX.
    SELECT COALESCE(currency_code, 'GBP') INTO v_currency
      FROM public.profiles WHERE id = v_link.member_id;
    v_currency := COALESCE(v_currency, 'GBP');

    INSERT INTO public.family_spending_limits
        (link_id, category, period, limit_amount, currency_code, created_by)
    VALUES
        (p_link_id, v_category, p_period, ROUND(p_amount, 2), v_currency, v_caller)
    ON CONFLICT (link_id, COALESCE(category, '__overall__'))
    DO UPDATE SET period        = EXCLUDED.period,
                  limit_amount  = EXCLUDED.limit_amount,
                  currency_code = EXCLUDED.currency_code,
                  updated_at    = now()
    RETURNING id INTO v_id;

    -- New configuration ⇒ fresh alert state (a raised limit may re-cross 80%
    -- later and should alert again; a changed period changes the window).
    DELETE FROM public.family_limit_alerts WHERE limit_id = v_id;

    RETURN jsonb_build_object('success', true, 'limit_id', v_id);
END;
$fn$;

-- ── 8. remove_family_spending_limit ────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.remove_family_spending_limit(p_limit_id UUID)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $fn$
DECLARE
    v_caller UUID := auth.uid();
    v_parent UUID;
BEGIN
    IF v_caller IS NULL THEN
        RETURN jsonb_build_object('error', 'not_authenticated');
    END IF;

    SELECT l.parent_id INTO v_parent
      FROM public.family_spending_limits fsl
      JOIN public.family_links l ON l.id = fsl.link_id
     WHERE fsl.id = p_limit_id
     FOR UPDATE OF fsl;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('error', 'limit_not_found');
    END IF;
    IF v_parent <> v_caller THEN
        RETURN jsonb_build_object('error', 'not_authorized');
    END IF;

    DELETE FROM public.family_spending_limits WHERE id = p_limit_id;
    RETURN jsonb_build_object('success', true);
END;
$fn$;

-- ── 9. get_family_spending_summary ─────────────────────────────────────────
-- The ONLY cross-user read in the feature. Aggregates only — no transaction
-- rows, merchants, or descriptions ever leave this function.
-- Windows: ISO week (Monday start) and calendar month in the DB timezone
-- (UTC on Supabase). Client display and the cron sweep use the same
-- convention; boundary drift vs. the user's local midnight is accepted v1.

CREATE OR REPLACE FUNCTION public.get_family_spending_summary(p_link_id UUID)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $fn$
DECLARE
    v_caller      UUID := auth.uid();
    v_link        public.family_links%ROWTYPE;
    v_week_start  TIMESTAMPTZ := date_trunc('week', now());
    v_month_start TIMESTAMPTZ := date_trunc('month', now());
    v_currency    TEXT;
    v_result      JSONB;
BEGIN
    IF v_caller IS NULL THEN
        RETURN jsonb_build_object('error', 'not_authenticated');
    END IF;

    SELECT * INTO v_link FROM public.family_links WHERE id = p_link_id;
    IF NOT FOUND OR v_link.status <> 'active' THEN
        RETURN jsonb_build_object('error', 'link_not_found');
    END IF;
    IF v_link.parent_id <> v_caller THEN
        RETURN jsonb_build_object('error', 'not_authorized');
    END IF;
    IF v_link.monitoring_consented_at IS NULL THEN
        RETURN jsonb_build_object('error', 'not_consented');
    END IF;
    -- Pro is re-checked on the READ path too: a churned parent must not keep
    -- summaries flowing forever off a one-time gate at request time.
    IF NOT public._family_parent_is_pro(v_link.parent_id) THEN
        RETURN jsonb_build_object('error', 'pro_required',
                                  'message', 'Family monitoring needs Stash Pro.');
    END IF;

    SELECT COALESCE(currency_code, 'GBP') INTO v_currency
      FROM public.profiles WHERE id = v_link.member_id;
    v_currency := COALESCE(v_currency, 'GBP');

    WITH spend AS (
        SELECT COALESCE(NULLIF(TRIM(t.category), ''), 'Other') AS category,
               -t.amount AS spent,
               t.created_at
          FROM public.transactions t
         WHERE t.user_id = v_link.member_id
           AND t.created_at >= LEAST(v_week_start, v_month_start)
           AND t.amount < 0
           -- lockstep with lib/transactionFilters.ts isCountableSpend:
           AND COALESCE(t.category, '') NOT IN ('Manual Stash', 'Goal', 'Adjustment')
           AND NOT (
               t.bank_account_id IS NOT NULL
               AND (COALESCE(t.category, '') || ' ' || COALESCE(t.merchant, '') || ' ' || COALESCE(t.description, ''))
                   ~* '\ycredit[\s-]*card\s+(payment|repayment)\y|\ycard\s+repayment\y|\ypayment\s+to\s+(my\s+)?credit[\s-]*card\y'
           )
           -- lockstep with lib/transactionFilters.ts isForeignLinkedTxn: a
           -- linked-account row in another currency cannot be summed into a
           -- home-currency total (a €50 charge is NOT £50). Manual rows keep
           -- their default currency_code and are trusted as home-currency.
           AND NOT (
               t.bank_account_id IS NOT NULL
               AND t.currency_code IS NOT NULL
               AND upper(t.currency_code) <> upper(v_currency)
           )
    ),
    wk AS (
        SELECT category, SUM(spent) AS s FROM spend
         WHERE created_at >= v_week_start GROUP BY category
    ),
    mo AS (
        SELECT category, SUM(spent) AS s FROM spend
         WHERE created_at >= v_month_start GROUP BY category
    )
    SELECT jsonb_build_object(
        'currency_code', v_currency,
        'week', jsonb_build_object(
            'start',      to_char(v_week_start, 'YYYY-MM-DD'),
            'total',      COALESCE((SELECT ROUND(SUM(s), 2) FROM wk), 0),
            'categories', COALESCE((SELECT jsonb_object_agg(category, ROUND(s, 2)) FROM wk), '{}'::jsonb)
        ),
        'month', jsonb_build_object(
            'start',      to_char(v_month_start, 'YYYY-MM-DD'),
            'total',      COALESCE((SELECT ROUND(SUM(s), 2) FROM mo), 0),
            'categories', COALESCE((SELECT jsonb_object_agg(category, ROUND(s, 2)) FROM mo), '{}'::jsonb)
        )
    ) INTO v_result;

    RETURN v_result;
END;
$fn$;

-- ── 10. Unlink / re-link hygiene ───────────────────────────────────────────
-- Without these, monitoring consent + limits survive remove_family_link
-- (status flips to 'removed' but the row lives on) and silently RESURRECT
-- when join_family revives the same row via ON CONFLICT — restarting
-- summaries, limits, and alert pushes with no fresh consent handshake.
-- Both bodies below are the LIVE definitions (pulled 2026-08-16 via
-- pg_get_functiondef) with only the monitoring lines added. CREATE OR
-- REPLACE preserves their existing grants.

CREATE OR REPLACE FUNCTION public.remove_family_link(p_link_id uuid)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE
    v_caller UUID := auth.uid();
    v_link   RECORD;
BEGIN
    IF v_caller IS NULL THEN
        RETURN jsonb_build_object('error', 'not_authenticated', 'message', 'You must be signed in.');
    END IF;

    SELECT * INTO v_link FROM family_links WHERE id = p_link_id FOR UPDATE;
    IF NOT FOUND OR v_caller NOT IN (v_link.parent_id, v_link.member_id) THEN
        RETURN jsonb_build_object('error', 'not_authorized', 'message', 'That family link is not yours.');
    END IF;

    UPDATE family_chores
       SET status = 'cancelled'
     WHERE link_id = p_link_id
       AND status IN ('open', 'submitted');

    -- Unlinking ends monitoring entirely: consent does not outlive the link.
    UPDATE family_links
       SET status = 'removed',
           monitoring_requested_at = NULL,
           monitoring_consented_at = NULL,
           monitoring_declined_at  = NULL
     WHERE id = p_link_id;

    DELETE FROM family_spending_limits WHERE link_id = p_link_id;

    RETURN jsonb_build_object('success', true, 'link_id', p_link_id);
END;
$function$;

CREATE OR REPLACE FUNCTION public.join_family(p_code text)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE
    v_caller  UUID := auth.uid();
    v_inv     RECORD;
    v_parent  UUID;
    v_member  UUID;
    v_count   INT;
    v_link_id UUID;
BEGIN
    IF v_caller IS NULL THEN
        RETURN jsonb_build_object('error', 'not_authenticated', 'message', 'You must be signed in.');
    END IF;

    SELECT * INTO v_inv
      FROM family_invites
     WHERE invite_code = upper(trim(COALESCE(p_code, '')))
     FOR UPDATE;

    IF NOT FOUND OR v_inv.status <> 'pending' OR v_inv.expires_at <= now() THEN
        RETURN jsonb_build_object('error', 'invalid_code', 'message', 'That code is not valid any more.');
    END IF;

    IF v_inv.inviter_id = v_caller THEN
        RETURN jsonb_build_object('error', 'own_code', 'message', 'That is your own invite code.');
    END IF;

    IF v_inv.inviter_role = 'parent' THEN
        v_parent := v_inv.inviter_id;
        v_member := v_caller;
    ELSE
        v_parent := v_caller;
        v_member := v_inv.inviter_id;
    END IF;

    IF EXISTS (
        SELECT 1 FROM family_links
         WHERE status = 'active'
           AND ((parent_id = v_parent AND member_id = v_member)
             OR (parent_id = v_member AND member_id = v_parent))
    ) THEN
        RETURN jsonb_build_object('error', 'already_linked', 'message', 'You are already connected.');
    END IF;

    PERFORM 1 FROM profiles WHERE id = v_parent FOR UPDATE;

    SELECT count(*) INTO v_count
      FROM family_links
     WHERE parent_id = v_parent AND status = 'active';

    IF v_count >= 2 THEN
        RETURN jsonb_build_object(
            'error',   'member_limit',
            'message', 'That family already has 2 members linked.'
        );
    END IF;

    -- Reviving a removed row starts from a clean monitoring slate: consent
    -- given for a previous incarnation of the link never carries over.
    INSERT INTO family_links (parent_id, member_id, status)
    VALUES (v_parent, v_member, 'active')
    ON CONFLICT (parent_id, member_id)
    DO UPDATE SET status = 'active',
                  monitoring_requested_at = NULL,
                  monitoring_consented_at = NULL,
                  monitoring_declined_at  = NULL
    RETURNING id INTO v_link_id;

    UPDATE family_invites
       SET status      = 'accepted',
           accepted_by = v_caller
     WHERE id = v_inv.id;

    RETURN jsonb_build_object(
        'success',   true,
        'link_id',   v_link_id,
        'parent_id', v_parent,
        'member_id', v_member
    );
END;
$function$;

-- ── 11. Grants — anon inherits EXECUTE via PUBLIC, so revoke explicitly ─────

REVOKE ALL ON FUNCTION public.request_family_monitoring(UUID)                       FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.respond_family_monitoring(UUID, BOOLEAN)              FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.stop_family_monitoring(UUID)                          FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.set_family_spending_limit(UUID, TEXT, TEXT, NUMERIC)  FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.remove_family_spending_limit(UUID)                    FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_family_spending_summary(UUID)                     FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.request_family_monitoring(UUID)                      TO authenticated;
GRANT EXECUTE ON FUNCTION public.respond_family_monitoring(UUID, BOOLEAN)             TO authenticated;
GRANT EXECUTE ON FUNCTION public.stop_family_monitoring(UUID)                         TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_family_spending_limit(UUID, TEXT, TEXT, NUMERIC) TO authenticated;
GRANT EXECUTE ON FUNCTION public.remove_family_spending_limit(UUID)                   TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_family_spending_summary(UUID)                    TO authenticated;
