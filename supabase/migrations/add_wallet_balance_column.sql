-- Add wallet_balance column to track initial liquidity
ALTER TABLE profiles 
ADD COLUMN IF NOT EXISTS wallet_balance NUMERIC DEFAULT 0;
