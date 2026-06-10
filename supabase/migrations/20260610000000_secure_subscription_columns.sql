-- 20260610000000_secure_subscription_columns.sql
--
-- SECURITY FIX (audit 2026-06-10) — CRITICAL.
-- profiles.is_pro and the subscription_* columns were client-writable: the
-- column-level GRANT UPDATE list (20260514023625_lock_username_columns_v2.sql)
-- included is_pro / subscription_status / subscription_current_period_end /
-- subscription_tier / subscription_expires_at for BOTH `authenticated` and
-- `anon`, while the profiles UPDATE RLS policy is plain owner-row
-- (auth.uid() = id). So any signed-in user could run:
--
--     supabase.from('profiles').update({
--       is_pro: true,
--       subscription_status: 'active',
--       subscription_current_period_end: '2099-01-01',
--     }).eq('id', myUserId)
--
-- and get permanent free Pro — requireProUser (_shared/auth.ts) trusts exactly
-- these columns, so every Pro-gated edge function unlocks, and the nightly
-- reconcile-stale-pro cron only checks period_end (also attacker-controlled).
--
-- These columns are SERVER-OWNED. Only the RevenueCat webhook (service_role)
-- and the reconcile-stale-pro cron (postgres) may write them. This trigger
-- enforces that at the row level: for client roles (authenticated / anon) it
-- silently restores the protected columns to their stored values, so a tampered
-- client write becomes a NO-OP rather than an error — which keeps the
-- currently-deployed client's redundant entitlement write working without
-- error spam (the webhook remains the authoritative writer).
--
-- Defense-in-depth: this guards the columns even if a future migration
-- re-adds them to GRANT UPDATE (which is exactly how this bug was introduced —
-- the grant was copy-pasted across two migrations).
--
-- Rollback:
--   DROP TRIGGER IF EXISTS trg_guard_profile_entitlement ON public.profiles;
--   DROP FUNCTION IF EXISTS public.guard_profile_entitlement_columns();

CREATE OR REPLACE FUNCTION public.guard_profile_entitlement_columns()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  -- current_user reflects the PostgREST-set role: 'authenticated'/'anon' for
  -- client calls, 'service_role' for the webhook, 'postgres'/cron role for the
  -- reconcile job. Only client roles are restricted.
  IF current_user IN ('authenticated', 'anon') THEN
    NEW.is_pro                          := OLD.is_pro;
    NEW.subscription_status             := OLD.subscription_status;
    NEW.subscription_current_period_end := OLD.subscription_current_period_end;
    NEW.subscription_tier               := OLD.subscription_tier;
    NEW.subscription_expires_at         := OLD.subscription_expires_at;
  END IF;
  RETURN NEW;
END;
$$;

-- Fires before the existing trg_seed_balance_on_onboarding_complete (alpha
-- order: 'g' < 's'); the two triggers touch disjoint columns so there is no
-- interaction.
DROP TRIGGER IF EXISTS trg_guard_profile_entitlement ON public.profiles;
CREATE TRIGGER trg_guard_profile_entitlement
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_profile_entitlement_columns();
