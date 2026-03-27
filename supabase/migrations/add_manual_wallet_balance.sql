-- Add manual_wallet_balance column to track user-managed spendable cash.
-- This becomes the single source of truth for "money available to spend or stash".
-- Seed it from the existing wallet_balance so no data is lost.
ALTER TABLE profiles
ADD COLUMN IF NOT EXISTS manual_wallet_balance NUMERIC DEFAULT 0;

-- Copy existing wallet_balance into the new column for all users
UPDATE profiles
SET manual_wallet_balance = COALESCE(wallet_balance, 0)
WHERE manual_wallet_balance = 0 AND wallet_balance IS NOT NULL AND wallet_balance <> 0;
