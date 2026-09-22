-- APPLIED to live 2026-09-23 on the user's go, as migration 20260922234020
-- transactions_currency_stamp_trigger. Verified afterwards: default is NULL,
-- trigger enabled, authenticated cannot EXECUTE the function, and a
-- rolled-back probe insert for an NGN profile was stamped NGN.
--
-- Why: the client fix (lib/walletCurrency.ts) only reaches users with a new
-- bundle, never reaches binaries that can't take an OTA, and doesn't touch the
-- server writers that also omit transactions.currency_code (live, 2026-09-22):
--   RPCs  apply_pot_stash, _family_move_money (x2), set_manual_wallet_balance_
--         with_adjustment, log_manual_transaction, bill_subscription,
--         atlas_apply_plan_action
--   edge  notify-goal-payout (goal refund rows)
-- Each of those rows takes the 'GBP' default today. With this, "not given"
-- means "the owner's wallet currency" (or, on a linked bank account, that
-- account's currency) for every writer at once. Writers that set the column
-- (log_siri_expense, the bank syncs, the split ledger, the fixed client) are
-- untouched. A stale value a writer sends explicitly is kept, by design.
--
-- Pulled live before writing (2026-09-22): currency_code is text, nullable,
-- DEFAULT 'GBP', no CHECK; bank_accounts.currency is text NOT NULL; BEFORE
-- INSERT trigger trg_apply_transaction_rules never touches currency_code
-- (and fires first: triggers run in name order); no function in public has
-- "currency" in its name.
--
-- Order: this first, then scripts/backfill_transactions_currency_code_
-- 2026-09-22.sql (run 2026-09-23: 592 rows re-tagged), so nothing re-creates
-- mis-tagged rows behind it.
--
-- Rollback:
--   ALTER TABLE public.transactions ALTER COLUMN currency_code SET DEFAULT 'GBP';
--   DROP TRIGGER IF EXISTS trg_stamp_transaction_currency_code ON public.transactions;
--   DROP FUNCTION IF EXISTS public.stamp_transaction_currency_code();

BEGIN;

CREATE OR REPLACE FUNCTION public.stamp_transaction_currency_code()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
    v_code text;
BEGIN
    -- The writer said which currency: keep it.
    IF NEW.currency_code IS NOT NULL AND btrim(NEW.currency_code) <> '' THEN
        RETURN NEW;
    END IF;
    -- A row on a linked (open-banking) account is in the provider's currency.
    IF NEW.bank_account_id IS NOT NULL THEN
        SELECT upper(btrim(b.currency)) INTO v_code
        FROM public.bank_accounts b
        WHERE b.id = NEW.bank_account_id AND NOT b.is_manual;
    END IF;
    -- Everything else is wallet money (lib/walletCurrency.ts isWalletCurrencyTxn).
    IF v_code IS NULL OR v_code !~ '^[A-Z]{3}$' THEN
        SELECT upper(btrim(p.currency_code)) INTO v_code
        FROM public.profiles p
        WHERE p.id = NEW.user_id;
    END IF;
    NEW.currency_code := CASE WHEN v_code ~ '^[A-Z]{3}$' THEN v_code ELSE 'GBP' END;
    RETURN NEW;
END;
$$;

-- Trigger-only: not callable over the API.
REVOKE ALL ON FUNCTION public.stamp_transaction_currency_code() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_stamp_transaction_currency_code ON public.transactions;
CREATE TRIGGER trg_stamp_transaction_currency_code
    BEFORE INSERT ON public.transactions
    FOR EACH ROW EXECUTE FUNCTION public.stamp_transaction_currency_code();

-- Must ship with the trigger: while the default is 'GBP', an omitted column
-- arrives as 'GBP' and the trigger cannot tell it was never given.
ALTER TABLE public.transactions ALTER COLUMN currency_code DROP DEFAULT;

COMMIT;

-- Verify after applying, from real traffic (no probe rows needed): every row
-- recorded since should match its owner's wallet, bank-account rows aside.
--   SELECT t.currency_code, upper(p.currency_code) AS wallet, count(*)
--   FROM public.transactions t JOIN public.profiles p ON p.id = t.user_id
--   WHERE t.recorded_at > now() - interval '1 day' AND t.bank_account_id IS NULL
--   GROUP BY 1, 2 ORDER BY 3 DESC;
