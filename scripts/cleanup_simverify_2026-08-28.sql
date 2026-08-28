-- Prod cleanup after the 8-item polish batch sim-verification pass (2026-08-27/28).
-- STAGED, NOT RUN. Review, then execute yourself.
--
-- Background: the verification walk ran against the real app, and the sim's
-- logged-in account writes to PROD. Two residues were left behind. Only the
-- first is worth acting on.

-- ===========================================================================
-- 1. Orphan test signup  — RECOMMENDED
-- ===========================================================================
-- Created while verifying Item 5 (confirm-email "already used" screen). Never
-- confirmed its email, never signed in, owns no financial data:
--     profiles 1 · transactions 0 · goals 0 · pots 0
-- public.profiles.profiles_id_fkey is ON DELETE CASCADE, so removing the auth
-- row removes the profile with it — no second statement needed.

-- Dry run first — expect exactly 1 row, email_confirmed_at and
-- last_sign_in_at both NULL:
SELECT id, email, created_at, email_confirmed_at, last_sign_in_at
FROM auth.users
WHERE email = 'simverify.20260828@gmail.com';

-- Then, if that is what you see:
-- DELETE FROM auth.users WHERE email = 'simverify.20260828@gmail.com';


-- ===========================================================================
-- 2. £10 test income on the marketing demo account  — RECOMMEND LEAVING IT
-- ===========================================================================
-- Alex Carter / 73d332d3-fa1c-4d4a-a58a-245857dde35a, added while verifying
-- Item 1 (add-money odometer + confetti):
--     txn 7717b7ba-8082-4265-a664-1ff689964889 · £10.00 income · 2026-08-27 12:36Z
--
-- NOTE: an earlier handoff recorded this as "+£50". That is wrong — the ledger
-- shows a single £10 income in the verification window. Corrected here.
--
-- Why leave it: the demo wallet is £20,165.88, so £10 is 0.05% and invisible in
-- any screenshot. And the balance trigger is INSERT-only — deleting the row does
-- NOT reverse the balance (see the "Balance edit delta" gotcha). Reversing
-- properly means a row delete AND a hand-adjustment of manual_wallet_balance,
-- i.e. hand-editing a money column on the account used for marketing shots.
-- That is more risk than the £10 is worth.
--
-- If you do want it gone, BOTH statements are required, in this order:
-- DELETE FROM public.transactions WHERE id = '7717b7ba-8082-4265-a664-1ff689964889';
-- UPDATE public.profiles
--    SET manual_wallet_balance = manual_wallet_balance - 10.00
--  WHERE id = '73d332d3-fa1c-4d4a-a58a-245857dde35a';

-- Verify after:
-- SELECT id, full_name, manual_wallet_balance FROM public.profiles
-- WHERE id = '73d332d3-fa1c-4d4a-a58a-245857dde35a';
