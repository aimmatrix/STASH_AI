
CREATE TABLE IF NOT EXISTS feature_waitlist (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL,
  feature_key text NOT NULL,
  created_at timestamptz DEFAULT now(),
  UNIQUE(user_id, feature_key)
);

ALTER TABLE feature_waitlist ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage their own waitlist entries"
  ON feature_waitlist
  FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);
