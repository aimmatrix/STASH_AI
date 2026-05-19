
-- Drop old restrictive check constraints
ALTER TABLE profiles DROP CONSTRAINT IF EXISTS profiles_currency_code_check;
ALTER TABLE profiles DROP CONSTRAINT IF EXISTS profiles_currency_symbol_check;

-- Add new constraints covering all supported currencies
ALTER TABLE profiles ADD CONSTRAINT profiles_currency_code_check
  CHECK (currency_code = ANY (ARRAY['USD','CAD','EUR','NGN','GBP','AED','TRY']));

ALTER TABLE profiles ADD CONSTRAINT profiles_currency_symbol_check
  CHECK (currency_symbol = ANY (ARRAY['$','€','₦','£','CA$','د.إ','₺']));
