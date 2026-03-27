-- Add new columns for enhanced onboarding flow
ALTER TABLE profiles
ADD COLUMN IF NOT EXISTS age INTEGER,
ADD COLUMN IF NOT EXISTS gender TEXT, -- 'Male', 'Female', 'Non-binary', 'Prefer not to say'
ADD COLUMN IF NOT EXISTS living_situation TEXT, -- 'Rent', 'Own', 'With Parents', 'Nomad'
ADD COLUMN IF NOT EXISTS occupation TEXT,
ADD COLUMN IF NOT EXISTS dependents BOOLEAN DEFAULT false,
ADD COLUMN IF NOT EXISTS primary_goal TEXT; -- Ensure this exists (might already be there from previous intent logic)

-- Add comment to document the new columns
COMMENT ON COLUMN profiles.age IS 'User age for demographic insights';
COMMENT ON COLUMN profiles.gender IS 'User gender for demographic insights';
COMMENT ON COLUMN profiles.living_situation IS 'Housing situation for budget tailoring';
COMMENT ON COLUMN profiles.occupation IS 'Job title or detailed industry';
COMMENT ON COLUMN profiles.dependents IS 'Whether the user has financial dependents';
