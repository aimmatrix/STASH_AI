-- Voice and Siri expenses never set transactions.currency_code, so every row
-- took the column default 'GBP'. For every non-GBP wallet (NGN is the largest
-- group) those expenses then dropped out of Atlas's spending review
-- (lib/spendingReview.ts) and money-plan matching, which skip other currencies.
--
-- Also refuse a third decimal place: transactions.amount keeps two, so an OMR
-- 1.234 used to store -1.23 while the wallet lost 1.234. The app's parser
-- already stops at two decimals; this keeps the database honest on its own.
--
-- Body = the live definition pulled 2026-09-22 (identical to
-- 20260921010000_fix_siri_expense_legacy_wallet_sync.sql) plus those two
-- changes. Forward-only; the client needs no change and works either side.
CREATE OR REPLACE FUNCTION public.log_siri_expense(
    p_request_id uuid,
    p_expected_user_id uuid,
    p_amount numeric,
    p_merchant text,
    p_category text,
    p_currency text
) RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
    v_user uuid := auth.uid();
    v_id uuid;
    v_currency text;
    v_factor numeric;
BEGIN
    IF v_user IS NULL OR v_user IS DISTINCT FROM p_expected_user_id THEN
        RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
    END IF;
    IF p_request_id IS NULL OR p_amount IS NULL OR p_amount::text IN ('NaN', 'Infinity', '-Infinity')
       OR p_amount <= 0 OR p_amount > 1000000
       OR p_merchant IS NULL OR length(btrim(p_merchant)) NOT BETWEEN 1 AND 120
       OR p_category IS NULL OR p_category NOT IN ('Food', 'Transport', 'Housing', 'Bills', 'Shopping', 'Entertainment', 'Health', 'Subscriptions', 'Other') THEN
        RAISE EXCEPTION 'Invalid expense';
    END IF;
    SELECT currency_code INTO v_currency FROM profiles WHERE id = v_user FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Profile unavailable'; END IF;
    IF p_currency IS NULL OR v_currency IS NULL OR upper(p_currency) <> upper(v_currency) THEN
        RAISE EXCEPTION 'Wallet currency changed';
    END IF;
    v_factor := CASE WHEN upper(v_currency) IN ('BIF','CLP','DJF','GNF','JPY','KMF','KRW','MGA','PYG','RWF','UGX','VND','VUV','XAF','XOF','XPF') THEN 1
                     WHEN upper(v_currency) IN ('BHD','IQD','JOD','KWD','LYD','OMR','TND') THEN 1000 ELSE 100 END;
    IF p_amount * v_factor <> trunc(p_amount * v_factor) OR p_amount * 100 <> trunc(p_amount * 100) THEN
        RAISE EXCEPTION 'Invalid currency precision';
    END IF;
    INSERT INTO transactions (user_id, amount, merchant, category, type, created_at, external_id, currency_code)
    VALUES (v_user, -p_amount, btrim(p_merchant), p_category, 'expense', now(), 'siri:' || p_request_id::text, upper(v_currency))
    ON CONFLICT (user_id, external_id) WHERE external_id IS NOT NULL DO NOTHING
    RETURNING id INTO v_id;
    IF v_id IS NULL THEN
        SELECT id INTO v_id FROM transactions WHERE user_id = v_user AND external_id = 'siri:' || p_request_id::text;
        RETURN v_id;
    END IF;
    UPDATE profiles
    SET manual_wallet_balance = COALESCE(manual_wallet_balance, wallet_balance, 0) - p_amount,
        wallet_balance = COALESCE(wallet_balance, manual_wallet_balance, 0) - p_amount
    WHERE id = v_user;
    RETURN v_id;
END;
$$;
REVOKE ALL ON FUNCTION public.log_siri_expense(uuid, uuid, numeric, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.log_siri_expense(uuid, uuid, numeric, text, text, text) TO authenticated;
