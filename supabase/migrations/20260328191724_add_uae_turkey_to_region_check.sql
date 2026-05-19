
ALTER TABLE profiles DROP CONSTRAINT profiles_region_check;
ALTER TABLE profiles ADD CONSTRAINT profiles_region_check 
  CHECK (region = ANY (ARRAY[
    'United States'::text,
    'Canada'::text,
    'Nigeria'::text,
    'Europe'::text,
    'United Kingdom'::text,
    'UAE'::text,
    'Turkey'::text
  ]));
