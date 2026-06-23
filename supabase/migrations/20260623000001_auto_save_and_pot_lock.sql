-- Migration: Phase 2 — Pot locking + auto-save rules (roundups + payday sweep).
-- Do NOT apply manually — Opus applies after review.
-- ============================================================================

-- 1) Pot locking — self-imposed friction (client-writable via existing pots owner RLS).
ALTER TABLE public.pots ADD COLUMN IF NOT EXISTS lock_until timestamptz;

-- 2) auto_save_rules — per-user roundup + payday-sweep config.
CREATE TABLE IF NOT EXISTS public.auto_save_rules (
  id                 uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id            uuid        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  kind               text        NOT NULL CHECK (kind IN ('roundup','payday_sweep')),
  enabled            boolean     NOT NULL DEFAULT true,
  destination_pot_id uuid        REFERENCES public.pots(id) ON DELETE SET NULL,
  round_to           numeric,            -- roundup: nearest unit (e.g. 1.00)
  min_expense        numeric,            -- roundup: ignore expenses below this
  sweep_mode         text        CHECK (sweep_mode IN ('fixed','topup_to')),  -- payday_sweep
  sweep_amount       numeric,            -- payday_sweep: amount (fixed) or target (topup_to)
  last_run_at        timestamptz,        -- payday_sweep dedupe
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, kind)
);

CREATE INDEX IF NOT EXISTS idx_auto_save_rules_user
    ON public.auto_save_rules(user_id);

ALTER TABLE public.auto_save_rules ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS auto_save_rules_select_own ON public.auto_save_rules;
CREATE POLICY auto_save_rules_select_own
    ON public.auto_save_rules FOR SELECT TO authenticated
    USING (auth.uid() = user_id);

DROP POLICY IF EXISTS auto_save_rules_insert_own ON public.auto_save_rules;
CREATE POLICY auto_save_rules_insert_own
    ON public.auto_save_rules FOR INSERT TO authenticated
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS auto_save_rules_update_own ON public.auto_save_rules;
CREATE POLICY auto_save_rules_update_own
    ON public.auto_save_rules FOR UPDATE TO authenticated
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS auto_save_rules_delete_own ON public.auto_save_rules;
CREATE POLICY auto_save_rules_delete_own
    ON public.auto_save_rules FOR DELETE TO authenticated
    USING (auth.uid() = user_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.auto_save_rules TO authenticated;

CREATE OR REPLACE FUNCTION public.touch_auto_save_rules_updated_at()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_auto_save_rules_updated_at ON public.auto_save_rules;
CREATE TRIGGER trg_auto_save_rules_updated_at
    BEFORE UPDATE ON public.auto_save_rules
    FOR EACH ROW EXECUTE FUNCTION public.touch_auto_save_rules_updated_at();

-- 3) apply_pot_stash — server-callable pot stash used by the payday cron.
--
-- DESIGN (Opus, verified against prod + lib/wallet.ts::moveMoneyToPot):
-- This is the SERVER-SIDE equivalent of the client moveMoneyToPot. It must
-- behave IDENTICALLY to a user manually stashing, so it:
--   (a) reuses the canonical SECURITY DEFINER primitive transfer_to_pot
--       (locks the profile row, requires manual_wallet_balance >= amount or
--        RAISEs 'Insufficient funds', deducts BOTH manual_wallet_balance and
--        wallet_balance, adds to pots.amount_locked, validates pot ownership).
--       transfer_to_pot's own auth check permits service_role/postgres, so it
--       is safe to invoke from here (this fn runs as its definer).
--   (b) inserts the SAME 'Manual Stash' audit transaction moveMoneyToPot does:
--       amount = -p_amount, category 'Manual Stash', is_one_off false, and
--       NO explicit `type` (relies on the NOT NULL DEFAULT 'expense', which is
--       exactly what moveMoneyToPot's insert does). Do NOT set type here —
--       matching moveMoneyToPot keeps current_account_balance accounting
--       identical to the app's own pot-stash path.
-- Returns { success, ... } — on insufficient funds returns success:false so the
-- cron can skip the user gracefully (never overdraws a wallet).
CREATE OR REPLACE FUNCTION public.apply_pot_stash(
    p_user_id  uuid,
    p_pot_id   uuid,
    p_amount   numeric,
    p_label    text DEFAULT 'Auto-save'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
    v_new_wallet numeric;
    v_new_pot    numeric;
BEGIN
    IF p_amount IS NULL OR p_amount <= 0 THEN
        RETURN jsonb_build_object('success', false, 'error', 'bad_amount');
    END IF;

    -- (a) Atomic wallet->pot move via the proven primitive (funds + ownership
    --     checks + dual-balance deduction live inside transfer_to_pot).
    BEGIN
        SELECT t.new_wallet_balance, t.new_pot_amount
          INTO v_new_wallet, v_new_pot
        FROM public.transfer_to_pot(p_user_id, p_pot_id, p_amount) AS t;
    EXCEPTION WHEN OTHERS THEN
        -- e.g. 'Insufficient funds', 'Pot not found or access denied'
        RETURN jsonb_build_object('success', false, 'error', SQLERRM);
    END;

    -- (b) Audit transaction — EXACT shape of moveMoneyToPot (no `type`).
    INSERT INTO transactions (user_id, amount, merchant, category, is_one_off, created_at)
    VALUES (p_user_id, -p_amount, p_label, 'Manual Stash', false, now());

    RETURN jsonb_build_object('success', true, 'new_wallet_balance', v_new_wallet, 'new_pot_amount', v_new_pot);
END;
$$;

REVOKE ALL ON FUNCTION public.apply_pot_stash(uuid, uuid, numeric, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.apply_pot_stash(uuid, uuid, numeric, text) TO authenticated, service_role;

-- 4) Cron for payday-autosave (daily 06:00 UTC).
--    Mirrors 20260621000001_merchant_nudge_push.sql exactly.
--    GOTCHA: current_setting GUCs are not configured in this project; the live
--    cron must be re-pointed with a hardcoded URL+secret after applying (see
--    merchant_nudge_push.sql header for the re-point pattern).
CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

DO $$
BEGIN
    PERFORM cron.unschedule('payday-autosave');
EXCEPTION
    WHEN OTHERS THEN NULL;
END;
$$;

SELECT cron.schedule(
    'payday-autosave',
    '0 6 * * *',
    $$
    SELECT net.http_post(
        url     := current_setting('app.supabase_functions_base_url') || '/payday-autosave',
        headers := jsonb_build_object(
            'Content-Type', 'application/json',
            'Authorization', 'Bearer ' || current_setting('app.truelayer_cron_secret')
        ),
        body    := jsonb_build_object(
            'job',          'payday-autosave',
            'scheduled_at', NOW()
        )
    ) AS request_id;
    $$
);
