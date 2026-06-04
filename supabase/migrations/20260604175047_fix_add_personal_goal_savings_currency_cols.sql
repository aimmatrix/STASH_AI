-- Personal-goal "Add Savings" (goal-detail screen) was aborting with a
-- not-null violation (SQLSTATE 23502) on every save.
--
-- Root cause: add_personal_goal_savings INSERTed into goal_contributions
-- WITHOUT the NOT NULL columns source_amount / source_currency /
-- exchange_rate (all three are NOT NULL with no default). The function even
-- computes v_source_currency from profiles.currency_code but never uses it in
-- the INSERT, so Postgres rejected the row and rolled back the whole save (the
-- user saw an "Add Savings" failure).
--
-- For a personal goal the contributor currency == the goal currency, so the
-- contribution is a 1:1 record: source_amount = p_amount,
-- source_currency = v_source_currency (already computed in the body),
-- exchange_rate = 1. Body is otherwise reproduced verbatim from
-- pg_get_functiondef; only the INSERT INTO goal_contributions line changed.
CREATE OR REPLACE FUNCTION public.add_personal_goal_savings(p_goal_id uuid, p_amount numeric)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE v_caller UUID := auth.uid(); v_goal goals%ROWTYPE; v_new_total NUMERIC; v_contribution_id UUID; v_source_currency TEXT;
BEGIN
    IF v_caller IS NULL THEN RETURN jsonb_build_object('error','not_authenticated'); END IF;
    IF p_amount IS NULL OR p_amount <= 0 THEN RETURN jsonb_build_object('error','invalid_amount','message','Saving amount must be greater than zero.'); END IF;
    SELECT * INTO v_goal FROM goals WHERE id = p_goal_id AND user_id = v_caller AND COALESCE(is_shared,false) = false;
    IF NOT FOUND THEN RETURN jsonb_build_object('error','goal_not_found','message','Personal goal not found or not owned by you.'); END IF;
    SELECT COALESCE(NULLIF(currency_code,''),'USD') INTO v_source_currency FROM profiles WHERE id = v_caller;
    v_source_currency := COALESCE(v_source_currency,'USD');
    UPDATE goals SET current_amount = COALESCE(current_amount,0) + p_amount WHERE id = p_goal_id RETURNING current_amount INTO v_new_total;
    INSERT INTO goal_contributions (goal_id, contributor_id, amount, note, source_amount, source_currency, exchange_rate) VALUES (p_goal_id, v_caller, p_amount, NULL, p_amount, v_source_currency, 1) RETURNING id INTO v_contribution_id;
    RETURN jsonb_build_object('success',true,'new_total',v_new_total,'contribution_id',v_contribution_id,'source_currency',v_source_currency,'goal_reached',v_new_total >= v_goal.target_amount AND COALESCE(v_goal.current_amount,0) < v_goal.target_amount);
END;
$function$;
