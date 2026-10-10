-- Access matrix 2026-10, part 6 (follow-up): explicit guards for the functions whose bodies arrived after part 1.
--
-- Workstream S2 (docs/security/access-matrix-2026-10.md). APPLIED to production 2026-10-10. Based on the LIVE definitions in
-- s2-security/followup/ (pulled 2026-10-10). Each function is the live body with the one change named above it.
--
-- What the follow-up pull showed: all 31 requested functions bind a user id to auth.uid() correctly, and NONE refuses an
-- anonymous session. Part 2's trigger already keeps anonymous identities out of family_links, so the family functions
-- could not complete a link; this part makes them refuse up front with the error shape each already uses, and fixes
-- the four findings that are not about anonymity but sit in the same functions:
--   * search_users_by_prefix / find_user_by_username / get_member_profiles let an anonymous session read the user
--     directory (full_name, is_pro, is_verified, avatar). Anonymous sessions now get what a missing session gets.
--     (A signed-in account can still search the directory: that is the add-a-friend feature.)
--   * is_member_of_goal(goal, user) answered for any user id (all callers pass the caller); it now answers only for the caller.
--   * transfer_to_pot accepted a negative amount, which moves pot money back into the wallet and skips withdraw_from_pot's
--     pot lock, and a NULL amount, which blanked both balances.
-- Left alone on purpose: reverse_split_payments (a NULL uid is allowed for service callers; safe because anon has no EXECUTE,
-- and an anonymous identity can no longer own a bill after part 2), adjust_wallet_balance (any delta on the caller's own
-- wallet is the balance-edit feature), the money functions (own uid, own data) and the free-try trio (service role only;
-- consume_free_try already refuses anonymous ids from part 1, so begin_free_audit answers 'used' and the edge function's
-- existing 'used' -> 402 mapping applies).
--
-- CREATE OR REPLACE keeps each function's owner and ACL. Apply by NAME with the Supabase MCP apply_migration after owner
-- approval; never `supabase db push`. Rollback: docs/security/rollback-access-matrix-2026-10.sql (part 6).

begin;

-- request_family_link: refuses anonymous sessions, same error shape as a missing session
CREATE OR REPLACE FUNCTION public.request_family_link(p_counterpart uuid, p_role text, p_relationship text DEFAULT NULL::text, p_request_monitoring boolean DEFAULT false, p_consent_monitoring boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    v_caller  UUID := auth.uid();
    v_parent  UUID;
    v_member  UUID;
    v_count   INT;
    v_link_id UUID;
    v_req_at  TIMESTAMPTZ;
    v_cons_at TIMESTAMPTZ;
BEGIN
    IF v_caller IS NULL THEN
        RETURN jsonb_build_object('error', 'not_authenticated', 'message', 'You must be signed in.');
    END IF;

    -- ADDED 2026-10-10 (access matrix follow-up): family features are between real accounts.
    IF coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) THEN
        RETURN jsonb_build_object('error', 'not_authenticated', 'message', 'You must be signed in.');
    END IF;

    IF p_counterpart IS NULL OR p_counterpart = v_caller THEN
        RETURN jsonb_build_object('error', 'self', 'message', 'You cannot add yourself as family.');
    END IF;

    IF p_role IS NULL OR p_role NOT IN ('parent', 'member') THEN
        RETURN jsonb_build_object('error', 'invalid_role', 'message', 'Invalid role.');
    END IF;

    IF p_relationship IS NOT NULL AND p_relationship NOT IN
        ('parent', 'guardian', 'grandparent', 'child', 'sibling', 'partner', 'other') THEN
        RETURN jsonb_build_object('error', 'invalid_relationship', 'message', 'Invalid relationship.');
    END IF;

    -- Friendship is the trust boundary. No friendship, no request — this is
    -- what stops a stranger cold-adding an arbitrary user id as "family".
    IF NOT are_users_friends(v_caller, p_counterpart) THEN
        RETURN jsonb_build_object('error', 'not_friends', 'message', 'You can only add friends as family.');
    END IF;

    IF p_role = 'parent' THEN
        v_parent := v_caller;
        v_member := p_counterpart;
    ELSE
        v_parent := p_counterpart;
        v_member := v_caller;
    END IF;

    IF EXISTS (
        SELECT 1 FROM family_links
         WHERE status = 'active'
           AND ((parent_id = v_parent AND member_id = v_member)
             OR (parent_id = v_member AND member_id = v_parent))
    ) THEN
        RETURN jsonb_build_object('error', 'already_linked', 'message', 'You are already connected.');
    END IF;

    IF EXISTS (
        SELECT 1 FROM family_links
         WHERE status = 'pending'
           AND ((parent_id = v_parent AND member_id = v_member)
             OR (parent_id = v_member AND member_id = v_parent))
    ) THEN
        RETURN jsonb_build_object('error', 'already_pending', 'message', 'There is already a pending request between you.');
    END IF;

    -- Same cap + serialization as join_family. Soft here (the pair could race
    -- other joins while pending) — respond_family_link re-checks on accept.
    PERFORM 1 FROM profiles WHERE id = v_parent FOR UPDATE;

    SELECT count(*) INTO v_count
      FROM family_links
     WHERE parent_id = v_parent AND status = 'active';

    IF v_count >= 2 THEN
        RETURN jsonb_build_object('error', 'member_limit', 'message', 'That family already has 2 members linked.');
    END IF;

    -- Monitoring seed: consent can only come from the member, and a member
    -- offering it implies the request marker too.
    IF p_role = 'member' AND p_consent_monitoring THEN
        v_req_at  := now();
        v_cons_at := now();
    ELSIF p_role = 'parent' AND p_request_monitoring THEN
        v_req_at  := now();
        v_cons_at := NULL;
    END IF;

    -- Reviving a removed row starts from a clean slate, same as join_family.
    INSERT INTO family_links (parent_id, member_id, status, relationship, requested_by,
                              monitoring_requested_at, monitoring_consented_at, monitoring_declined_at)
    VALUES (v_parent, v_member, 'pending', p_relationship, v_caller, v_req_at, v_cons_at, NULL)
    ON CONFLICT (parent_id, member_id)
    DO UPDATE SET status                  = 'pending',
                  relationship            = EXCLUDED.relationship,
                  requested_by            = EXCLUDED.requested_by,
                  created_at              = now(),
                  monitoring_requested_at = EXCLUDED.monitoring_requested_at,
                  monitoring_consented_at = EXCLUDED.monitoring_consented_at,
                  monitoring_declined_at  = NULL
    RETURNING id INTO v_link_id;

    RETURN jsonb_build_object('success', true, 'link_id', v_link_id);
END;
$function$;

-- respond_family_link: refuses anonymous sessions, same error shape as a missing session
CREATE OR REPLACE FUNCTION public.respond_family_link(p_link_id uuid, p_accept boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    v_caller UUID := auth.uid();
    v_link   RECORD;
    v_count  INT;
BEGIN
    IF v_caller IS NULL THEN
        RETURN jsonb_build_object('error', 'not_authenticated', 'message', 'You must be signed in.');
    END IF;

    -- ADDED 2026-10-10 (access matrix follow-up): family features are between real accounts.
    IF coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) THEN
        RETURN jsonb_build_object('error', 'not_authenticated', 'message', 'You must be signed in.');
    END IF;

    SELECT * INTO v_link
      FROM family_links
     WHERE id = p_link_id
     FOR UPDATE;

    IF NOT FOUND OR v_link.status <> 'pending' THEN
        RETURN jsonb_build_object('error', 'invalid_request', 'message', 'That request is no longer open.');
    END IF;

    IF v_caller <> v_link.parent_id AND v_caller <> v_link.member_id THEN
        RETURN jsonb_build_object('error', 'not_participant', 'message', 'Not your request.');
    END IF;

    IF NOT p_accept THEN
        -- Decline (counterpart) or cancel (requester) — the pending row
        -- disappears and the pair_uniq slot frees up.
        DELETE FROM family_links WHERE id = v_link.id;
        RETURN jsonb_build_object('success', true, 'declined', true);
    END IF;

    -- Only the counterpart can turn a request into a live link.
    IF v_link.requested_by IS NOT NULL AND v_caller = v_link.requested_by THEN
        RETURN jsonb_build_object('error', 'own_request', 'message', 'Waiting for them to accept.');
    END IF;

    -- Authoritative cap check, same lock discipline as join_family.
    PERFORM 1 FROM profiles WHERE id = v_link.parent_id FOR UPDATE;

    SELECT count(*) INTO v_count
      FROM family_links
     WHERE parent_id = v_link.parent_id AND status = 'active';

    IF v_count >= 2 THEN
        RETURN jsonb_build_object('error', 'member_limit', 'message', 'That family already has 2 members linked.');
    END IF;

    UPDATE family_links
       SET status = 'active'
     WHERE id = v_link.id;

    RETURN jsonb_build_object(
        'success',   true,
        'link_id',   v_link.id,
        'parent_id', v_link.parent_id,
        'member_id', v_link.member_id,
        'monitoring_active', v_link.monitoring_consented_at IS NOT NULL
    );
END;
$function$;

-- request_family_money: refuses anonymous sessions, same error shape as a missing session
CREATE OR REPLACE FUNCTION public.request_family_money(p_link_id uuid, p_amount numeric, p_currency text, p_destination text, p_goal_id uuid, p_note text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    v_caller   UUID := auth.uid();
    v_link     RECORD;
    v_dest     TEXT := lower(trim(COALESCE(p_destination, 'wallet')));
    v_currency TEXT;
    v_goal     RECORD;
    v_chore_id UUID;
BEGIN
    IF v_caller IS NULL THEN
        RETURN jsonb_build_object('error', 'not_authenticated', 'message', 'You must be signed in.');
    END IF;

    -- ADDED 2026-10-10 (access matrix follow-up): family features are between real accounts.
    IF coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) THEN
        RETURN jsonb_build_object('error', 'not_authenticated', 'message', 'You must be signed in.');
    END IF;

    SELECT * INTO v_link FROM family_links WHERE id = p_link_id;
    IF NOT FOUND OR v_link.status <> 'active' OR v_link.member_id <> v_caller THEN
        RETURN jsonb_build_object('error', 'not_authorized', 'message', 'You cannot ask this family for money.');
    END IF;

    IF p_amount IS NULL OR p_amount <= 0 THEN
        RETURN jsonb_build_object('error', 'invalid_amount', 'message', 'Amount must be greater than zero.');
    END IF;

    IF v_dest NOT IN ('wallet', 'goal') THEN
        RETURN jsonb_build_object('error', 'invalid_destination', 'message', 'Destination must be wallet or goal.');
    END IF;

    SELECT COALESCE(NULLIF(upper(trim(COALESCE(p_currency, ''))), ''),
                    NULLIF(TRIM(currency_code), ''),
                    'GBP')
      INTO v_currency
      FROM profiles
     WHERE id = v_caller;
    v_currency := COALESCE(NULLIF(v_currency, ''), 'GBP');

    IF v_dest = 'goal' THEN
        IF p_goal_id IS NULL THEN
            RETURN jsonb_build_object('error', 'invalid_goal', 'message', 'Pick one of your goals.');
        END IF;

        SELECT * INTO v_goal
          FROM goals
         WHERE id = p_goal_id AND user_id = v_caller;

        IF NOT FOUND THEN
            RETURN jsonb_build_object('error', 'invalid_goal', 'message', 'That goal is not yours.');
        END IF;

        v_currency := COALESCE(NULLIF(TRIM(v_goal.currency_code), ''), v_currency);
    END IF;

    INSERT INTO family_chores (
        link_id, created_by, assignee_id, kind,
        title, note, reward_amount, reward_currency,
        destination, goal_id, status
    )
    VALUES (
        p_link_id, v_caller, v_caller, 'request',
        'Money request', NULLIF(TRIM(COALESCE(p_note, '')), ''), p_amount, v_currency,
        v_dest, CASE WHEN v_dest = 'goal' THEN p_goal_id ELSE NULL END, 'open'
    )
    RETURNING id INTO v_chore_id;

    RETURN jsonb_build_object('success', true, 'chore_id', v_chore_id);
END;
$function$;

-- send_family_money: refuses anonymous sessions, same error shape as a missing session
CREATE OR REPLACE FUNCTION public.send_family_money(p_link_id uuid, p_amount numeric, p_currency text, p_destination text, p_goal_id uuid, p_note text, p_source_amount numeric DEFAULT NULL::numeric, p_source_currency text DEFAULT NULL::text, p_exchange_rate numeric DEFAULT NULL::numeric)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    v_caller   UUID := auth.uid();
    v_link     RECORD;
    v_goal     RECORD;
    v_dest     TEXT := lower(trim(COALESCE(p_destination, 'wallet')));
    v_goal_id  UUID := NULL;
    v_currency TEXT;
    v_src_amt  NUMERIC;
    v_src_cur  TEXT;
    v_rate     NUMERIC;
    v_parent_cur TEXT;
    v_chore_id UUID;
    v_title    CONSTANT TEXT := 'Gift';
BEGIN
    IF v_caller IS NULL THEN
        RETURN jsonb_build_object('error', 'not_authenticated', 'message', 'You must be signed in.');
    END IF;

    -- ADDED 2026-10-10 (access matrix follow-up): family features are between real accounts.
    IF coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) THEN
        RETURN jsonb_build_object('error', 'not_authenticated', 'message', 'You must be signed in.');
    END IF;

    SELECT * INTO v_link FROM family_links WHERE id = p_link_id;
    IF NOT FOUND OR v_link.status <> 'active' OR v_link.parent_id <> v_caller THEN
        RETURN jsonb_build_object('error', 'not_authorized', 'message', 'You cannot send money to this family.');
    END IF;

    IF NOT _family_parent_is_pro(v_caller) THEN
        RETURN jsonb_build_object('error', 'pro_required', 'message', 'Family Chores is a Pro feature.');
    END IF;

    IF p_amount IS NULL OR p_amount <= 0 THEN
        RETURN jsonb_build_object('error', 'invalid_amount', 'message', 'Amount must be greater than zero.');
    END IF;

    IF v_dest NOT IN ('wallet', 'goal') THEN
        RETURN jsonb_build_object('error', 'invalid_destination', 'message', 'Destination must be wallet or goal.');
    END IF;

    SELECT COALESCE(NULLIF(upper(trim(COALESCE(p_currency, ''))), ''),
                    NULLIF(TRIM(currency_code), ''),
                    'GBP')
      INTO v_currency
      FROM profiles
     WHERE id = v_caller;
    v_currency := COALESCE(NULLIF(v_currency, ''), 'GBP');

    IF v_dest = 'goal' THEN
        IF p_goal_id IS NULL THEN
            RETURN jsonb_build_object('error', 'invalid_goal', 'message', 'Pick a goal to send this to.');
        END IF;

        SELECT * INTO v_goal
          FROM goals
         WHERE id = p_goal_id AND user_id = v_link.member_id;

        IF NOT FOUND THEN
            RETURN jsonb_build_object('error', 'invalid_goal', 'message', 'That goal does not belong to this family member.');
        END IF;

        v_goal_id  := p_goal_id;
        v_currency := COALESCE(NULLIF(TRIM(v_goal.currency_code), ''), v_currency);
    END IF;
    v_currency := upper(v_currency);

    SELECT NULLIF(upper(TRIM(COALESCE(currency_code, ''))), '')
      INTO v_parent_cur
      FROM profiles
     WHERE id = v_link.parent_id;
    v_parent_cur := COALESCE(v_parent_cur, 'GBP');

    IF p_exchange_rate IS NULL AND v_currency <> v_parent_cur THEN
        RETURN jsonb_build_object(
            'error',           'fx_required',
            'message',         'This gift is in a different currency. Retry with an exchange rate.',
            'reward_currency', v_currency,
            'parent_currency', v_parent_cur
        );
    END IF;

    v_src_amt := COALESCE(p_source_amount, p_amount);
    v_rate    := COALESCE(p_exchange_rate, 1);
    v_src_cur := COALESCE(NULLIF(upper(trim(COALESCE(p_source_currency, ''))), ''), v_currency);

    IF v_src_amt IS NULL OR v_src_amt <= 0 THEN
        RETURN jsonb_build_object('error', 'invalid_source_amount', 'message', 'Source amount must be greater than zero.');
    END IF;

    IF v_rate IS NULL OR v_rate <= 0 THEN
        RETURN jsonb_build_object('error', 'invalid_exchange_rate', 'message', 'Exchange rate must be greater than zero.');
    END IF;

    INSERT INTO family_chores (
        link_id, created_by, assignee_id, kind,
        title, note, reward_amount, reward_currency,
        destination, goal_id, status, decided_at
    )
    VALUES (
        p_link_id, v_caller, v_link.member_id, 'gift',
        v_title, NULLIF(TRIM(COALESCE(p_note, '')), ''), p_amount, v_currency,
        v_dest, v_goal_id, 'approved', now()
    )
    RETURNING id INTO v_chore_id;

    PERFORM _family_move_money(
        v_link.parent_id,
        v_link.member_id,
        p_amount,
        v_currency,
        v_dest,
        v_goal_id,
        v_src_amt,
        v_src_cur,
        v_rate,
        v_title
    );

    RETURN jsonb_build_object(
        'success',     true,
        'chore_id',    v_chore_id,
        'destination', v_dest,
        'amount',      p_amount,
        'currency',    v_currency
    );
END;
$function$;

-- request_family_monitoring: refuses anonymous sessions, same error shape as a missing session
CREATE OR REPLACE FUNCTION public.request_family_monitoring(p_link_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    v_caller UUID := auth.uid();
    v_link   public.family_links%ROWTYPE;
BEGIN
    IF v_caller IS NULL THEN
        RETURN jsonb_build_object('error', 'not_authenticated');
    END IF;

    -- ADDED 2026-10-10 (access matrix follow-up): family features are between real accounts.
    IF coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) THEN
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
$function$;

-- respond_family_monitoring: refuses anonymous sessions, same error shape as a missing session
CREATE OR REPLACE FUNCTION public.respond_family_monitoring(p_link_id uuid, p_accept boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    v_caller UUID := auth.uid();
    v_link   public.family_links%ROWTYPE;
BEGIN
    IF v_caller IS NULL THEN
        RETURN jsonb_build_object('error', 'not_authenticated');
    END IF;

    -- ADDED 2026-10-10 (access matrix follow-up): family features are between real accounts.
    IF coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) THEN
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
$function$;

-- set_family_chore_task: refuses anonymous sessions, same error shape as a missing session
CREATE OR REPLACE FUNCTION public.set_family_chore_task(p_chore_id uuid, p_title text, p_note text, p_reward_amount numeric)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    v_caller   UUID := auth.uid();
    v_chore    RECORD;
    v_link     RECORD;
    v_goal     RECORD;
    v_title    TEXT := TRIM(COALESCE(p_title, ''));
    v_dest     TEXT;
    v_goal_id  UUID;
    v_currency TEXT;
BEGIN
    IF v_caller IS NULL THEN
        RETURN jsonb_build_object('error', 'not_authenticated', 'message', 'You must be signed in.');
    END IF;

    -- ADDED 2026-10-10 (access matrix follow-up): family features are between real accounts.
    IF coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) THEN
        RETURN jsonb_build_object('error', 'not_authenticated', 'message', 'You must be signed in.');
    END IF;

    SELECT * INTO v_chore FROM family_chores WHERE id = p_chore_id FOR UPDATE;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('error', 'not_found', 'message', 'That request no longer exists.');
    END IF;

    SELECT * INTO v_link FROM family_links WHERE id = v_chore.link_id;
    IF NOT FOUND OR v_link.status <> 'active' OR v_link.parent_id <> v_caller THEN
        RETURN jsonb_build_object('error', 'not_authorized', 'message', 'Only the parent can do this.');
    END IF;

    IF NOT _family_parent_is_pro(v_caller) THEN
        RETURN jsonb_build_object('error', 'pro_required', 'message', 'Family Chores is a Pro feature.');
    END IF;

    IF v_chore.kind <> 'request' OR v_chore.status <> 'open' THEN
        RETURN jsonb_build_object('error', 'invalid_state', 'message', 'This request can no longer be changed.');
    END IF;

    IF v_title = '' OR char_length(v_title) > 200 THEN
        RETURN jsonb_build_object('error', 'invalid_title', 'message', 'Give the chore a name (1–200 characters).');
    END IF;

    IF p_reward_amount IS NULL OR p_reward_amount <= 0 THEN
        RETURN jsonb_build_object('error', 'invalid_amount', 'message', 'Reward must be greater than zero.');
    END IF;

    SELECT COALESCE(NULLIF(TRIM(currency_code), ''), 'GBP')
      INTO v_currency
      FROM profiles
     WHERE id = v_caller;
    v_currency := upper(COALESCE(NULLIF(v_currency, ''), 'GBP'));

    v_dest    := v_chore.destination;
    v_goal_id := v_chore.goal_id;

    IF v_dest = 'goal' AND v_goal_id IS NOT NULL THEN
        SELECT * INTO v_goal
          FROM goals
         WHERE id = v_goal_id AND user_id = v_chore.assignee_id;

        IF FOUND THEN
            v_currency := upper(COALESCE(NULLIF(TRIM(v_goal.currency_code), ''), v_currency));
        ELSE
            v_dest    := 'wallet';
            v_goal_id := NULL;
        END IF;
    ELSIF v_dest = 'goal' THEN
        v_dest := 'wallet';
    END IF;

    UPDATE family_chores
       SET kind            = 'chore',
           title           = v_title,
           note            = NULLIF(TRIM(COALESCE(p_note, '')), ''),
           reward_amount   = p_reward_amount,
           reward_currency = v_currency,
           destination     = v_dest,
           goal_id         = v_goal_id
     WHERE id = p_chore_id;

    RETURN jsonb_build_object(
        'success',     true,
        'chore_id',    p_chore_id,
        'destination', v_dest,
        'currency',    v_currency
    );
END;
$function$;

-- set_family_spending_limit: refuses anonymous sessions, same error shape as a missing session
CREATE OR REPLACE FUNCTION public.set_family_spending_limit(p_link_id uuid, p_category text, p_period text, p_amount numeric)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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

    -- ADDED 2026-10-10 (access matrix follow-up): family features are between real accounts.
    IF coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) THEN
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
$function$;

-- stop_family_monitoring: refuses anonymous sessions, same error shape as a missing session
CREATE OR REPLACE FUNCTION public.stop_family_monitoring(p_link_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    v_caller UUID := auth.uid();
    v_link   public.family_links%ROWTYPE;
BEGIN
    IF v_caller IS NULL THEN
        RETURN jsonb_build_object('error', 'not_authenticated');
    END IF;

    -- ADDED 2026-10-10 (access matrix follow-up): family features are between real accounts.
    IF coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) THEN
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
$function$;

-- submit_family_chore_proof: refuses anonymous sessions, same error shape as a missing session
CREATE OR REPLACE FUNCTION public.submit_family_chore_proof(p_chore_id uuid, p_proof_path text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    v_caller UUID := auth.uid();
    v_chore  RECORD;
    v_path   TEXT := TRIM(COALESCE(p_proof_path, ''));
BEGIN
    IF v_caller IS NULL THEN
        RETURN jsonb_build_object('error', 'not_authenticated', 'message', 'You must be signed in.');
    END IF;

    -- ADDED 2026-10-10 (access matrix follow-up): family features are between real accounts.
    IF coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) THEN
        RETURN jsonb_build_object('error', 'not_authenticated', 'message', 'You must be signed in.');
    END IF;

    SELECT * INTO v_chore FROM family_chores WHERE id = p_chore_id FOR UPDATE;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('error', 'not_found', 'message', 'That chore no longer exists.');
    END IF;

    IF v_chore.assignee_id <> v_caller THEN
        RETURN jsonb_build_object('error', 'not_authorized', 'message', 'This chore is not yours.');
    END IF;

    IF v_chore.kind <> 'chore' OR v_chore.status NOT IN ('open', 'submitted') THEN
        RETURN jsonb_build_object('error', 'invalid_state', 'message', 'This chore is not waiting for proof.');
    END IF;

    IF v_path = '' THEN
        RETURN jsonb_build_object('error', 'invalid_proof', 'message', 'Upload a photo first.');
    END IF;

    IF v_path NOT LIKE p_chore_id::text || '/%' THEN
        RETURN jsonb_build_object('error', 'invalid_proof', 'message', 'That photo does not belong to this chore.');
    END IF;

    UPDATE family_chores
       SET proof_path         = v_path,
           proof_submitted_at = now(),
           status             = 'submitted'
     WHERE id = p_chore_id;

    RETURN jsonb_build_object('success', true, 'chore_id', p_chore_id);
END;
$function$;

-- search_users_by_prefix: anonymous sessions get an empty list (they could enumerate the user directory by prefix)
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
    IF v_caller IS NULL OR coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) THEN
        RETURN jsonb_build_object('results', '[]'::jsonb);
    END IF;

    IF length(v_clean) < 1 THEN
        RETURN jsonb_build_object('results', '[]'::jsonb);
    END IF;

    v_clean := substring(v_clean, 1, 30);

    v_clean := replace(replace(v_clean, '\', '\\'), '%', '\%');
    v_clean := replace(v_clean, '_', '\_');

    WITH matches AS (
        SELECT p.id, p.username, p.nickname, p.full_name, p.avatar_url, p.is_pro, p.is_verified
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
            m.avatar_url,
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
            'avatar_url', avatar_url,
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

-- find_user_by_username: anonymous sessions cannot look up users (full_name, is_pro, is_verified)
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
    IF v_caller IS NULL OR coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) THEN RETURN jsonb_build_object('found', false, 'reason', 'unauthenticated'); END IF;
    IF NOT public.username_matches_format(v_clean) THEN RETURN jsonb_build_object('found', false, 'reason', 'invalid'); END IF;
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

-- get_member_profiles: anonymous sessions get no rows
CREATE OR REPLACE FUNCTION public.get_member_profiles(p_user_ids uuid[])
 RETURNS TABLE(id uuid, nickname text, username text, avatar_url text, is_pro boolean, is_verified boolean)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
    -- ADDED 2026-10-10 (access matrix follow-up): no profile data for anonymous sessions.
    IF coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) THEN
        RETURN;
    END IF;

    IF p_user_ids IS NULL OR cardinality(p_user_ids) = 0 THEN
        RETURN;
    END IF;

    RETURN QUERY
    SELECT
        p.id,
        p.nickname::text,
        p.username::text,
        p.avatar_url::text,
        COALESCE(p.is_pro, false)      AS is_pro,
        COALESCE(p.is_verified, false) AS is_verified
    FROM profiles p
    WHERE p.id = ANY(p_user_ids);
END;
$function$;

-- is_member_of_goal: answers only for the caller (it was a membership oracle for any user id)
CREATE OR REPLACE FUNCTION public.is_member_of_goal(p_goal_id uuid, p_user_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
    SELECT EXISTS (
        SELECT 1 FROM goals
        WHERE id = p_goal_id
          AND (
              user_id = p_user_id
              OR id IN (SELECT goal_id FROM goal_contributors WHERE user_id = p_user_id)
          )
    ) AND (auth.uid() IS NULL OR p_user_id = auth.uid());
$function$;

-- transfer_to_pot: refuses NULL and negative amounts
CREATE OR REPLACE FUNCTION public.transfer_to_pot(p_user_id uuid, p_pot_id uuid, p_amount numeric, OUT new_wallet_balance numeric, OUT new_pot_amount numeric)
 RETURNS record
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    v_current_balance numeric;
    v_rows            int;
BEGIN
    IF NOT ((coalesce(auth.role(),'') = 'service_role' OR (session_user IN ('postgres','supabase_admin') AND current_setting('role',true) IN ('none','postgres','supabase_admin')))
            OR coalesce((SELECT auth.uid()) = p_user_id,false)) THEN
        RAISE EXCEPTION 'Not authorized';
    END IF;

    -- ADDED 2026-10-10 (access matrix follow-up): a negative amount ran the transfer backwards, moving pot money back to
    -- the wallet without withdraw_from_pot's lock_until / pot_locked guard; a NULL amount blanked both balances.
    -- 0 stays allowed. The app already refuses amount <= 0 before calling (lib/wallet.ts moveMoneyToPot).
    IF p_amount IS NULL OR p_amount < 0 THEN
        RAISE EXCEPTION 'Invalid amount';
    END IF;

    SELECT manual_wallet_balance
    INTO   v_current_balance
    FROM   profiles
    WHERE  id = p_user_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'User profile not found';
    END IF;

    IF v_current_balance < p_amount THEN
        RAISE EXCEPTION 'Insufficient funds';
    END IF;

    UPDATE profiles
    SET
        manual_wallet_balance = manual_wallet_balance - p_amount,
        wallet_balance        = wallet_balance        - p_amount
    WHERE  id = p_user_id
    RETURNING manual_wallet_balance INTO new_wallet_balance;

    UPDATE pots
    SET    amount_locked = amount_locked + p_amount
    WHERE  id = p_pot_id
      AND  user_id = p_user_id
    RETURNING amount_locked INTO new_pot_amount;

    GET DIAGNOSTICS v_rows = ROW_COUNT;
    IF v_rows = 0 THEN
        RAISE EXCEPTION 'Pot not found or access denied';
    END IF;
END;
$function$;

commit;
