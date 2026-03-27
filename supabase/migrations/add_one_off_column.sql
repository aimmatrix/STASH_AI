-- Add is_one_off column to transactions table
ALTER TABLE transactions 
ADD COLUMN IF NOT EXISTS is_one_off BOOLEAN DEFAULT false;
