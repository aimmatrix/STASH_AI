-- Recent Activity needs two different notions of time:
--   created_at  = when the financial event happened (may be backdated/imported)
--   recorded_at = when Stash actually recorded the row
--
-- Ordering only by created_at made same-day/date-only rows ambiguous. The app
-- then reversed ties, which could put an older wallet adjustment above a
-- transaction logged afterwards. Capture insertion time on the database clock
-- so ordering no longer depends on client clocks or an unspecified SQL tie.

ALTER TABLE public.transactions
    ADD COLUMN IF NOT EXISTS recorded_at timestamptz;

-- Preserve the best chronology available for existing rows. Adding the column
-- with the volatile default first would stamp every historical row with the
-- migration time and destroy their relative order.
UPDATE public.transactions
SET recorded_at = created_at::timestamptz
WHERE recorded_at IS NULL;

ALTER TABLE public.transactions
    ALTER COLUMN recorded_at SET DEFAULT clock_timestamp(),
    ALTER COLUMN recorded_at SET NOT NULL;

CREATE INDEX IF NOT EXISTS idx_transactions_user_recorded_at
    ON public.transactions (user_id, recorded_at DESC);

COMMENT ON COLUMN public.transactions.recorded_at IS
    'Database-clock time when the row was recorded. Used for deterministic Recent Activity ordering; created_at remains the financial event date.';

-- Append recorded_at LAST so CREATE OR REPLACE keeps every existing view
-- column in place. Pot/goal snapshots are retained for compatibility, although
-- the app filters them because their rows are entities rather than activities.
CREATE OR REPLACE VIEW public.user_activity_feed AS
 SELECT transactions.user_id,
    transactions.amount,
    transactions.merchant AS description,
    transactions.category,
    transactions.created_at,
    'transaction'::text AS type,
    transactions.id,
    transactions.recorded_at
   FROM public.transactions
UNION ALL
 SELECT pots.user_id,
    pots.amount_locked AS amount,
    'Moved to Pot: '::text || pots.name AS description,
    'Savings'::text AS category,
    pots.created_at,
    'pot'::text AS type,
    pots.id,
    pots.created_at AS recorded_at
   FROM public.pots
UNION ALL
 SELECT goals.user_id,
    goals.current_amount AS amount,
    'Saved for Goal: '::text || goals.name AS description,
    'Goal'::text AS category,
    goals.created_at,
    'goal'::text AS type,
    goals.id,
    goals.created_at AS recorded_at
   FROM public.goals;

-- CREATE OR REPLACE resets view options. Restore the RLS boundary in the same
-- migration (see 20260706090000_restore_activity_feed_security_invoker.sql).
ALTER VIEW public.user_activity_feed SET (security_invoker = true);
REVOKE ALL ON public.user_activity_feed FROM anon;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER
    ON public.user_activity_feed FROM authenticated;

-- Set the tracked balance and write its ledger row atomically. The transaction
-- row is type=transfer because this RPC already moves the wallet; allowing the
-- balance trigger to treat it as income/expense would apply the delta twice.
CREATE OR REPLACE FUNCTION public.set_manual_wallet_balance_with_adjustment(
    p_user_id uuid,
    p_new_balance numeric,
    p_description text DEFAULT 'Manual Balance Adjustment'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_old_balance numeric;
    v_difference numeric;
    v_recorded_at timestamptz := clock_timestamp();
    v_transaction_id uuid;
BEGIN
    IF auth.uid() IS NULL OR auth.uid() <> p_user_id THEN
        RAISE EXCEPTION 'Not authorized';
    END IF;

    IF p_new_balance IS NULL OR p_new_balance < 0 THEN
        RAISE EXCEPTION 'Wallet balance must be zero or greater';
    END IF;

    SELECT COALESCE(manual_wallet_balance, wallet_balance, 0)
      INTO v_old_balance
      FROM public.profiles
     WHERE id = p_user_id
     FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Profile not found';
    END IF;

    v_difference := p_new_balance - v_old_balance;

    IF v_difference = 0 THEN
        RETURN jsonb_build_object(
            'new_balance', p_new_balance,
            'difference', 0,
            'recorded_at', v_recorded_at
        );
    END IF;

    UPDATE public.profiles
       SET manual_wallet_balance = p_new_balance,
           wallet_balance = p_new_balance
     WHERE id = p_user_id;

    INSERT INTO public.transactions (
        user_id,
        amount,
        merchant,
        category,
        is_one_off,
        type,
        created_at,
        recorded_at
    ) VALUES (
        p_user_id,
        v_difference,
        COALESCE(NULLIF(btrim(p_description), ''), 'Manual Balance Adjustment'),
        'Adjustment',
        false,
        'transfer',
        v_recorded_at,
        v_recorded_at
    )
    RETURNING id INTO v_transaction_id;

    RETURN jsonb_build_object(
        'new_balance', p_new_balance,
        'difference', v_difference,
        'transaction_id', v_transaction_id,
        'recorded_at', v_recorded_at
    );
END;
$$;

REVOKE ALL ON FUNCTION public.set_manual_wallet_balance_with_adjustment(uuid, numeric, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_manual_wallet_balance_with_adjustment(uuid, numeric, text)
    TO authenticated, service_role;

