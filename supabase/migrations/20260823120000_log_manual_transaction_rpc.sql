-- log_manual_transaction — atomic idempotent manual-transaction logger.
--
-- STAGED 2026-08-23, NOT YET APPLIED. Kills the F1 bug class from the
-- idempotency review: with insert and wallet-adjust as two client calls, a
-- retry after a lost response cannot know whether the first attempt's
-- adjust ran, so any client-side choice (skip or re-run) drifts the wallet.
-- Here both happen in ONE transaction, and the adjust runs exactly when the
-- row was actually inserted.
--
-- Client rollout (ships WITH or AFTER this migration, never before):
--   lib/offlineQueue.ts flushQueue and the manual-expense submit paths call
--   this instead of insert + adjust_wallet_balance. The interim client
--   behaviour (dedup the row, still run the adjust) then goes away.
--
-- Facts this leans on (verified live 2026-08-23):
--   * UNIQUE INDEX idx_transactions_user_external_id (user_id, external_id)
--     WHERE external_id IS NOT NULL — the ON CONFLICT target.
--   * trg_on_transaction_insert only updates profiles.current_account_balance
--     (dead column); the VISIBLE wallet is manual_wallet_balance +
--     wallet_balance, moved by adjust_wallet_balance. This function inlines
--     that RPC's exact locking + NULL/NaN guards (live def pulled, not the
--     drifted local file).

CREATE OR REPLACE FUNCTION public.log_manual_transaction(
    p_user_id      uuid,
    p_amount       numeric,
    p_merchant     text,
    p_category     text,
    p_type         text,
    p_created_at   timestamptz,
    p_external_id  text,
    p_description  text DEFAULT NULL,
    p_bank_account_id uuid DEFAULT NULL,
    p_adjust_wallet   boolean DEFAULT true,
    OUT transaction_id uuid,
    OUT inserted       boolean,
    OUT new_wallet_balance numeric
)
RETURNS record
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
    IF NOT (current_user IN ('service_role', 'supabase_admin', 'postgres')
            OR (SELECT auth.uid()) = p_user_id) THEN
        RAISE EXCEPTION 'Not authorized';
    END IF;

    IF p_external_id IS NULL OR p_external_id = '' THEN
        RAISE EXCEPTION 'external_id is required';  -- idempotency is the point
    END IF;
    IF p_amount IS NULL OR NOT (p_amount = p_amount) THEN  -- NULL or NaN guard
        RAISE EXCEPTION 'Invalid amount';
    END IF;
    IF p_type NOT IN ('income', 'expense', 'transfer') THEN
        RAISE EXCEPTION 'Invalid type';
    END IF;

    INSERT INTO transactions
        (user_id, amount, merchant, category, type, created_at,
         external_id, description, bank_account_id)
    VALUES
        (p_user_id, p_amount, p_merchant, p_category, p_type,
         COALESCE(p_created_at, now()), p_external_id, p_description,
         p_bank_account_id)
    ON CONFLICT (user_id, external_id) WHERE external_id IS NOT NULL
    DO NOTHING
    RETURNING id INTO transaction_id;

    inserted := transaction_id IS NOT NULL;

    IF NOT inserted THEN
        -- Operation already applied in full by a prior attempt (row + any
        -- wallet adjust ran inside that attempt's transaction). Report the
        -- existing row; touch nothing.
        SELECT id INTO transaction_id FROM transactions
        WHERE user_id = p_user_id AND external_id = p_external_id;
        SELECT manual_wallet_balance INTO new_wallet_balance
        FROM profiles WHERE id = p_user_id;
        RETURN;
    END IF;

    -- Wallet adjust — manual (non-bank) money only, mirroring
    -- adjust_wallet_balance's live locking exactly. Expenses carry negative
    -- p_amount, so the delta is p_amount as-is.
    IF p_adjust_wallet AND p_bank_account_id IS NULL THEN
        PERFORM 1 FROM profiles WHERE id = p_user_id FOR UPDATE;
        IF NOT FOUND THEN
            RAISE EXCEPTION 'User profile not found';
        END IF;
        UPDATE profiles
        SET manual_wallet_balance = COALESCE(manual_wallet_balance, 0) + p_amount,
            wallet_balance        = COALESCE(wallet_balance, 0)        + p_amount
        WHERE id = p_user_id
        RETURNING manual_wallet_balance INTO new_wallet_balance;
    END IF;
END;
$function$;

-- PUBLIC execute leaks to anon (repo gotcha: anon inherits PUBLIC execute).
REVOKE EXECUTE ON FUNCTION public.log_manual_transaction(
    uuid, numeric, text, text, text, timestamptz, text, text, uuid, boolean
) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.log_manual_transaction(
    uuid, numeric, text, text, text, timestamptz, text, text, uuid, boolean
) TO authenticated, service_role;
