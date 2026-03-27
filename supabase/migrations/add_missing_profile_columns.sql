-- Add missing column for payday tracking
ALTER TABLE profiles 
ADD COLUMN IF NOT EXISTS last_income_processed_at TIMESTAMPTZ;

-- Add currency_symbol column if it doesn't exist (just in case)
ALTER TABLE profiles
ADD COLUMN IF NOT EXISTS currency_symbol TEXT DEFAULT '$';
