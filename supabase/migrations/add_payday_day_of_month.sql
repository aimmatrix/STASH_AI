-- Add payday_day_of_month to profiles
ALTER TABLE profiles
ADD COLUMN IF NOT EXISTS payday_day_of_month INTEGER;
