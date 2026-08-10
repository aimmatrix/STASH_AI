-- Statement-import backfill support (2026-08-10)
--
-- Adds transactions.source so rows backfilled from an uploaded bank statement
-- can be told apart from live-logged ones. Backfilled rows must be
-- balance-neutral: the user's real-world balance already reflects them, so the
-- balance trigger skips them, and the points trigger skips them so a re-import
-- can't farm the daily transaction-logging points cap.
--
-- Trigger function bodies below were pulled from LIVE prod (pg_get_functiondef)
-- on 2026-08-10 and re-created verbatim plus the source guard — do not edit
-- them from older local migration copies.

ALTER TABLE public.transactions
    ADD COLUMN IF NOT EXISTS source text NOT NULL DEFAULT 'manual';

ALTER TABLE public.transactions
    DROP CONSTRAINT IF EXISTS transactions_source_check;
ALTER TABLE public.transactions
    ADD CONSTRAINT transactions_source_check
    CHECK (source IN ('manual', 'statement_import'));

-- ── Balance trigger: skip statement imports ─────────────────────────────────
CREATE OR REPLACE FUNCTION public.update_balance_on_transaction()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
    -- Backfilled statement rows are history the user's balance already
    -- reflects — applying them would double-count.
    IF COALESCE(NEW.source, 'manual') = 'statement_import' THEN
        RETURN NEW;
    END IF;

    IF NEW.type = 'income' THEN
        -- Money arrived: add to balance
        UPDATE profiles
           SET current_account_balance = current_account_balance + ABS(NEW.amount)
         WHERE id = NEW.user_id;

    ELSIF NEW.type = 'expense' THEN
        -- Money left: subtract from balance
        UPDATE profiles
           SET current_account_balance = current_account_balance - ABS(NEW.amount)
         WHERE id = NEW.user_id;

    -- type = 'transfer': no balance change.
    -- Transfers move money between pots/accounts — the app handles both legs.
    END IF;

    RETURN NEW;
END;
$function$;

-- ── Points trigger: skip statement imports ──────────────────────────────────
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
