-- ============================================================================
-- STAGED — DO NOT APPLY WITHOUT EXPLICIT GO (goal-section audit 2026-07-18)
--
-- Ship-together constraint: apply this in the same release window as the
-- client build that passes p_force from lib/wallet.ts withdrawFromPot after
-- the MathWithdrawChallenge. Applying it ahead of that client is safe-but-
-- stricter: older clients withdrawing from a LOCKED pot get a clean error
-- instead of a silent bypass (unlocked pots are unaffected).
--
-- 1. withdraw_from_pot: enforce pots.lock_until server-side. Today the lock
--    is client-side only (lib/wallet.ts pre-check) — any authenticated caller
--    hitting the RPC directly bypasses the entire commitment-device feature.
--    p_force (explicit, default false) preserves the legitimate post-math-
--    challenge unlock path; the lock remains friction, not custody.
--    The old 3-arg overload MUST be dropped: with it left in place, 3-arg
--    calls would keep resolving to the unlocked version.
--
-- 2. respond_to_goal_invite: add the same free-tier shared-goal limit that
--    join_shared_goal already enforces. Without it, a free user can accept
--    unlimited friend invites and bypass the 1-shared-goal paywall.
--    The check runs BEFORE the invite row is flipped to 'accepted', so a
--    blocked accept leaves the invite pending (retryable after upgrade).
--    Both functions live-pulled from prod 2026-07-18 before editing.
-- ============================================================================

-- ─── 1. withdraw_from_pot with lock enforcement ─────────────────────────────

DROP FUNCTION IF EXISTS public.withdraw_from_pot(uuid, uuid, numeric);

CREATE OR REPLACE FUNCTION public.withdraw_from_pot(
    p_user_id uuid,
    p_pot_id  uuid,
    p_amount  numeric,
    p_force   boolean DEFAULT false,
    OUT new_wallet_balance numeric,
    OUT new_pot_amount     numeric,
    OUT actual_amount      numeric
)
RETURNS record
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_amount_locked numeric;
    v_lock_until    timestamptz;
BEGIN
    IF NOT (current_user IN ('service_role', 'supabase_admin', 'postgres')
            OR (SELECT auth.uid()) = p_user_id) THEN
        RAISE EXCEPTION 'Not authorized';
    END IF;

    SELECT amount_locked, lock_until
    INTO   v_amount_locked, v_lock_until
    FROM   pots
    WHERE  id = p_pot_id
      AND  user_id = p_user_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Pot not found or access denied';
    END IF;

    IF NOT p_force AND v_lock_until IS NOT NULL AND v_lock_until > now() THEN
        RAISE EXCEPTION 'pot_locked'
            USING HINT = 'Pot is locked; pass p_force after the unlock challenge.';
    END IF;

    actual_amount := LEAST(p_amount, v_amount_locked);

    IF actual_amount <= 0 THEN
        RAISE EXCEPTION 'Pot is empty';
    END IF;

    UPDATE pots
    SET    amount_locked = amount_locked - actual_amount
    WHERE  id = p_pot_id
    RETURNING amount_locked INTO new_pot_amount;

    UPDATE profiles
    SET
        manual_wallet_balance = manual_wallet_balance + actual_amount,
        wallet_balance        = wallet_balance        + actual_amount
    WHERE  id = p_user_id
    RETURNING manual_wallet_balance INTO new_wallet_balance;
END;
$function$;

REVOKE ALL ON FUNCTION public.withdraw_from_pot(uuid, uuid, numeric, boolean) FROM anon;
GRANT EXECUTE ON FUNCTION public.withdraw_from_pot(uuid, uuid, numeric, boolean)
    TO authenticated, service_role;

-- ─── 2. respond_to_goal_invite with free-tier limit ─────────────────────────

CREATE OR REPLACE FUNCTION public.respond_to_goal_invite(p_invite_id uuid, p_accept boolean)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_caller UUID := auth.uid();
    v_inv RECORD;
    v_is_pro BOOLEAN;
    v_joined_count INT;
BEGIN
    IF v_caller IS NULL THEN RETURN jsonb_build_object('ok', false, 'code', 'unauthenticated'); END IF;
    SELECT * INTO v_inv FROM goal_invites WHERE id = p_invite_id FOR UPDATE;
    IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'code', 'not_found'); END IF;
    IF v_inv.recipient_id <> v_caller THEN RETURN jsonb_build_object('ok', false, 'code', 'not_recipient'); END IF;
    IF v_inv.status <> 'pending' THEN RETURN jsonb_build_object('ok', false, 'code', 'not_pending'); END IF;

    -- Free-tier limit, mirrored from join_shared_goal. Checked before the
    -- status flip so a blocked accept leaves the invite pending.
    IF p_accept THEN
        SELECT is_pro INTO v_is_pro FROM profiles WHERE id = v_caller;

        IF NOT COALESCE(v_is_pro, false) THEN
            SELECT COUNT(*) INTO v_joined_count
              FROM goal_contributors gc
              JOIN goals g ON g.id = gc.goal_id
             WHERE gc.user_id = v_caller AND g.is_shared = true;

            IF v_joined_count >= 1 THEN
                RETURN jsonb_build_object('ok', false, 'code', 'free_tier_limit',
                    'message', 'Free accounts can join 1 shared goal. Upgrade to Pro for unlimited shared goals.');
            END IF;
        END IF;
    END IF;

    UPDATE goal_invites SET status = CASE WHEN p_accept THEN 'accepted' ELSE 'declined' END, updated_at = now() WHERE id = p_invite_id;
    IF p_accept THEN
        INSERT INTO goal_contributors (goal_id, user_id, joined_at) VALUES (v_inv.goal_id, v_caller, now()) ON CONFLICT (goal_id, user_id) DO NOTHING;
        UPDATE goals SET is_shared = true WHERE id = v_inv.goal_id AND is_shared IS DISTINCT FROM true;
    END IF;
    RETURN jsonb_build_object('ok', true, 'result', CASE WHEN p_accept THEN 'accepted' ELSE 'declined' END, 'goal_id', v_inv.goal_id);
END;
$function$;
