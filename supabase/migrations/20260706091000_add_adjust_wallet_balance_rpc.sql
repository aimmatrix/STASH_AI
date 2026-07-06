-- Applied to prod 2026-07-06 (via MCP apply_migration, same content).
--
-- Atomic wallet-balance delta. Replaces the read-then-write in
-- lib/transactionEdit.ts (applyWalletAmountEdit / delete reversal), which had a
-- lost-update race: a concurrent round-up sweep (transfer_to_pot) could
-- interleave between the client's balance read and its absolute write,
-- clobbering one of the two deltas. This applies the delta in a single locked
-- UPDATE, matching the transfer_to_pot pattern (auth guard + FOR UPDATE + both
-- wallet columns kept in lockstep).
CREATE OR REPLACE FUNCTION public.adjust_wallet_balance(
    p_user_id uuid,
    p_delta   numeric,
    OUT new_wallet_balance numeric
)
RETURNS numeric
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
    IF NOT (current_user IN ('service_role', 'supabase_admin', 'postgres')
            OR (SELECT auth.uid()) = p_user_id) THEN
        RAISE EXCEPTION 'Not authorized';
    END IF;

    IF p_delta IS NULL OR NOT (p_delta = p_delta) THEN  -- NULL or NaN guard
        RAISE EXCEPTION 'Invalid delta';
    END IF;

    PERFORM 1 FROM profiles WHERE id = p_user_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'User profile not found';
    END IF;

    UPDATE profiles
    SET
        manual_wallet_balance = COALESCE(manual_wallet_balance, 0) + p_delta,
        wallet_balance        = COALESCE(wallet_balance, 0)        + p_delta
    WHERE  id = p_user_id
    RETURNING manual_wallet_balance INTO new_wallet_balance;
END;
$function$;

REVOKE ALL ON FUNCTION public.adjust_wallet_balance(uuid, numeric) FROM anon;
GRANT EXECUTE ON FUNCTION public.adjust_wallet_balance(uuid, numeric) TO authenticated, service_role;
