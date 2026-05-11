CREATE TABLE IF NOT EXISTS bank_account_balance_snapshots (
  id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  bank_account_id          UUID NOT NULL REFERENCES bank_accounts(id) ON DELETE CASCADE,
  user_id                  UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  snapshot_date            DATE NOT NULL DEFAULT CURRENT_DATE,
  balance_minor            BIGINT,
  available_balance_minor  BIGINT,
  credit_limit_minor       BIGINT,
  created_at               TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT bank_account_balance_snapshots_unique
    UNIQUE (bank_account_id, snapshot_date)
);

CREATE INDEX IF NOT EXISTS idx_balance_snapshots_user_date
  ON bank_account_balance_snapshots (user_id, snapshot_date DESC);

ALTER TABLE bank_account_balance_snapshots ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "balance_snapshots_owner_select" ON bank_account_balance_snapshots;
CREATE POLICY "balance_snapshots_owner_select"
  ON bank_account_balance_snapshots FOR SELECT TO authenticated
  USING (auth.uid() = user_id);
