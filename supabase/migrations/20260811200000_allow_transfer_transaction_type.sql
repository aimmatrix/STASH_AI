-- Pot transfers: allow transactions.type = 'transfer' (2026-08-11)
--
-- lib/wallet.ts stamps every pot audit row with `type: 'transfer'`
-- (moveMoneyToPot / withdrawFromPot / returnPotFundsToWallet), but
-- transactions_type_check only permitted ('income','expense'). Every one of
-- those inserts has been rejected with 23514 since 2026-06-29 — the timestamp
-- of the last 'Manual Stash' row in prod.
--
-- No money was lost: the balance move runs through transfer_to_pot and
-- committed normally. Only the audit row was refused. But
-- insertAuditTransactionWithFallback hands the rejected row to the offline
-- queue, and lib/offlineQueue.ts::flushQueue has no attempt cap — it retries
-- the same doomed insert on every reconnect forever. That is what surfaces as
-- a permanently stuck "1 expense needs attention · Tap to retry" banner.
--
-- 'transfer' was always the intended third value: update_balance_on_transaction
-- already carries an explicit "type = 'transfer': no balance change" branch.
-- Only the CHECK was never widened to match the app.
--
-- Widening the constraint lets the queued rows land on the next flush, so the
-- stuck banners drain and self-clear with no client release. The three function
-- changes below keep that influx from lighting up subsystems that have never
-- seen a 'transfer' row before.
--
-- Function bodies were pulled from LIVE prod (pg_get_functiondef) on
-- 2026-08-11 and re-created verbatim plus the transfer guards — do not edit
-- them from older local migration copies.

ALTER TABLE public.transactions
    DROP CONSTRAINT IF EXISTS transactions_type_check;
ALTER TABLE public.transactions
    ADD CONSTRAINT transactions_type_check
    CHECK (type IN ('income', 'expense', 'transfer'));

-- ── Points trigger: internal transfers earn nothing ─────────────────────────
-- Moving money between the wallet and a pot is not "logging a transaction".
-- Without this guard, stashing £1 into a pot and pulling it back out farms the
-- 5-per-day transaction_logged cap. 'Goal' — the other internal-transfer
-- category — was already excluded; 'transfer' closes the matching hole for
-- pots, which reopens the moment the CHECK above starts admitting these rows.
CREATE OR REPLACE FUNCTION public.points_on_transaction_insert()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
    v_actor uuid := auth.uid();
    v_today_count integer;
begin
    -- Backfilled statement rows are historical records, not live logging —
    -- no points, or a re-import could farm the daily cap.
    if coalesce(new.source, 'manual') = 'statement_import' then
        return new;
    end if;
    -- Wallet ↔ pot moves are internal transfers, not user activity.
    if coalesce(new.type, 'expense') = 'transfer' then
        return new;
    end if;
    if v_actor is null or v_actor <> new.user_id then
        return new;
    end if;
    if coalesce(new.category, '') = 'Goal' or coalesce(new.amount, 0) = 0 then
        return new;
    end if;

    select count(*) into v_today_count
      from public.point_events
     where user_id = new.user_id
       and event_type = 'transaction_logged'
       and created_at >= date_trunc('day', now() at time zone 'utc') at time zone 'utc';

    if v_today_count < 5 then
        perform public.points_award(new.user_id, 'transaction_logged', 2, 'txn:' || new.id::text);
    end if;

    return new;
exception when others then
    return new;
end;
$function$;

-- ── Solon velocity scan: ignore internal transfers ──────────────────────────
-- lib/transactionFilters.ts states the contract: internal-transfer rows
-- ('Manual Stash', 'Goal') must be excluded from Solon reactive scans. This
-- scan matched on `amount < 0` alone, so three pot stashes inside a day would
-- raise "Three or more Manual Stash purchases within 24 hours". The guard goes
-- on both the flagged row and the 24h counter, or the count still sees them.
CREATE OR REPLACE FUNCTION public.solon_run_reactive_velocity_scan_sql()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE inserted_count INTEGER := 0;
BEGIN
    INSERT INTO solon_flags (user_id, transaction_id, rule_code, severity, reason, status)
    SELECT t.user_id, t.id, 'velocity_24h', 'warn',
        format('Three or more %s purchases within 24 hours.', COALESCE(t.category, 'Other')),
        'active'
    FROM transactions t
    WHERE t.amount < 0 AND t.created_at >= now() - interval '7 days'
      AND COALESCE(t.type, 'expense') <> 'transfer'
      AND COALESCE(t.category, 'Other') NOT IN ('Manual Stash', 'Goal')
      AND NOT EXISTS (
          SELECT 1 FROM solon_flags f
           WHERE f.user_id = t.user_id AND f.transaction_id = t.id
             AND f.rule_code = 'velocity_24h' AND f.status = 'active')
      AND (SELECT COUNT(*)::INTEGER FROM transactions t2
            WHERE t2.user_id = t.user_id
              AND COALESCE(t2.category, 'Other') = COALESCE(t.category, 'Other')
              AND t2.amount < 0
              AND COALESCE(t2.type, 'expense') <> 'transfer'
              AND COALESCE(t2.category, 'Other') NOT IN ('Manual Stash', 'Goal')
              AND t2.created_at <= t.created_at
              AND t2.created_at >= t.created_at - interval '24 hours') >= 3;
    GET DIAGNOSTICS inserted_count = ROW_COUNT;
    RETURN inserted_count;
END;
$function$;

-- ── Server-side auto-save: stamp pot stashes as transfers ───────────────────
-- apply_pot_stash (payday-autosave cron → supabase/functions/payday-autosave)
-- omitted `type` entirely, so the insert fell through to the column default
-- 'expense'. update_balance_on_transaction then subtracted the stash from
-- current_account_balance on top of the transfer_to_pot move, and the row read
-- as spending to every type-aware consumer — the exact double-count
-- lib/transactionFilters.ts warns about. The client path has always intended
-- 'transfer'; this brings the RPC in line so both paths write identical rows.
--
-- Dormant in prod today: the payday-autosave cron fires daily at 06:00 but no
-- user currently has an enabled payday_sweep rule with a destination pot, so
-- this corrects the path before it is next switched on.
CREATE OR REPLACE FUNCTION public.apply_pot_stash(p_user_id uuid, p_pot_id uuid, p_amount numeric, p_label text DEFAULT 'Auto-save'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_new_wallet numeric;
  v_new_pot    numeric;
BEGIN
  IF p_amount IS NULL OR p_amount <= 0 THEN
    RETURN jsonb_build_object('success', false, 'error', 'bad_amount');
  END IF;
  BEGIN
    SELECT t.new_wallet_balance, t.new_pot_amount INTO v_new_wallet, v_new_pot
    FROM public.transfer_to_pot(p_user_id, p_pot_id, p_amount) AS t;
  EXCEPTION WHEN OTHERS THEN
    RETURN jsonb_build_object('success', false, 'error', SQLERRM);
  END;
  INSERT INTO transactions (user_id, amount, merchant, category, is_one_off, created_at, type)
    VALUES (p_user_id, -p_amount, p_label, 'Manual Stash', false, now(), 'transfer');
  RETURN jsonb_build_object('success', true, 'new_wallet_balance', v_new_wallet, 'new_pot_amount', v_new_pot);
END;
$function$;
