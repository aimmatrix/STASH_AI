-- Custom display name for the manual money balance.
--
-- The manual balance has always been labelled a hardcoded "Wallet", which
-- confuses users who are actually tracking a real bank account by hand
-- (Monzo, GTBank, ...). components/BankNameSheet.tsx asks once where the
-- money lives; lib/walletName.ts persists the answer here and the label
-- replaces "Wallet" across the UI (AddCashModal, DebtPaymentSheet,
-- scan-expenses). NULL = keep the translated "Wallet" default.
--
-- The client caps input at 40 chars (lib/walletName.ts); the CHECK below is
-- a wider server-side backstop so a bad client can't stuff a paragraph in.
--
-- GOTCHA (see memory: profiles column-grant): profiles has COLUMN-LEVEL UPDATE
-- grants for `authenticated` (table-level UPDATE is intentionally withheld so
-- entitlement columns stay server-only). A new client-writable column therefore
-- needs an explicit GRANT UPDATE (col) or client writes fail with
-- "permission denied for table profiles". SELECT is table-level, so the new
-- column is automatically readable. RLS already scopes updates to the owner's
-- own row, and the entitlement-guard trigger only touches
-- is_pro/subscription_*/is_verified, so it does not interfere with this column.

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS wallet_display_name text
    CONSTRAINT wallet_display_name_length CHECK (char_length(wallet_display_name) <= 80);

GRANT UPDATE (wallet_display_name) ON public.profiles TO authenticated;
