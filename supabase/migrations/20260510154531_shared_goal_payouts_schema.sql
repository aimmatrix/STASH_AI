ALTER TABLE goals ADD COLUMN IF NOT EXISTS currency_code TEXT;
UPDATE goals g SET currency_code = COALESCE(NULLIF(TRIM(p.currency_code), ''), 'GBP') FROM profiles p WHERE g.user_id = p.id AND (g.currency_code IS NULL OR TRIM(g.currency_code) = '');
UPDATE goals SET currency_code = 'GBP' WHERE currency_code IS NULL;

ALTER TABLE goal_contributions
    ADD COLUMN IF NOT EXISTS source_amount NUMERIC,
    ADD COLUMN IF NOT EXISTS source_currency TEXT,
    ADD COLUMN IF NOT EXISTS exchange_rate NUMERIC;

UPDATE goal_contributions c SET source_amount = COALESCE(source_amount, c.amount), exchange_rate = COALESCE(NULLIF(exchange_rate, 0), 1), source_currency = COALESCE(NULLIF(TRIM(source_currency), ''), COALESCE(NULLIF(TRIM(p.currency_code), ''), 'GBP')) FROM profiles p WHERE c.contributor_id = p.id AND (c.source_amount IS NULL OR c.source_currency IS NULL OR c.exchange_rate IS NULL);
UPDATE goal_contributions SET source_amount = COALESCE(source_amount, amount), exchange_rate = COALESCE(NULLIF(exchange_rate, 0), 1), source_currency = COALESCE(NULLIF(TRIM(source_currency), ''), 'GBP') WHERE source_amount IS NULL OR source_currency IS NULL OR exchange_rate IS NULL;

ALTER TABLE goal_contributions ALTER COLUMN source_amount SET NOT NULL, ALTER COLUMN source_currency SET NOT NULL, ALTER COLUMN exchange_rate SET NOT NULL;
ALTER TABLE goal_contributions DROP CONSTRAINT IF EXISTS goal_contributions_exchange_rate_chk;
ALTER TABLE goal_contributions ADD CONSTRAINT goal_contributions_exchange_rate_chk CHECK (exchange_rate > 0);

CREATE TABLE IF NOT EXISTS goal_payout_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    goal_id UUID NOT NULL REFERENCES goals(id) ON DELETE CASCADE,
    initiator_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    status TEXT NOT NULL CHECK (status IN ('pending','approved','declined','cancelled')),
    total_amount NUMERIC NOT NULL CHECK (total_amount >= 0),
    currency TEXT NOT NULL,
    decliner_id UUID NULL REFERENCES auth.users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    resolved_at TIMESTAMPTZ NULL,
    notifications_sent JSONB NOT NULL DEFAULT '{}'::jsonb
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_goal_payout_requests_one_pending_per_goal ON goal_payout_requests (goal_id) WHERE status = 'pending';
CREATE INDEX IF NOT EXISTS idx_goal_payout_requests_goal_id ON goal_payout_requests (goal_id, created_at DESC);

ALTER TABLE goal_withdrawals DROP CONSTRAINT IF EXISTS goal_withdrawals_payout_request_id_fkey;
ALTER TABLE goal_withdrawals ADD CONSTRAINT goal_withdrawals_payout_request_id_fkey FOREIGN KEY (payout_request_id) REFERENCES goal_payout_requests(id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS goal_payout_responses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    payout_request_id UUID NOT NULL REFERENCES goal_payout_requests(id) ON DELETE CASCADE,
    member_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    response TEXT NOT NULL CHECK (response IN ('pending','accepted','declined')),
    responded_at TIMESTAMPTZ NULL,
    UNIQUE (payout_request_id, member_id)
);
CREATE INDEX IF NOT EXISTS idx_goal_payout_responses_request ON goal_payout_responses (payout_request_id);
CREATE INDEX IF NOT EXISTS idx_goal_payout_responses_member ON goal_payout_responses (member_id);

ALTER TABLE goal_payout_requests ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "goal_payout_requests_select_member" ON goal_payout_requests;
CREATE POLICY "goal_payout_requests_select_member" ON goal_payout_requests FOR SELECT TO authenticated USING (
    EXISTS (SELECT 1 FROM goals g WHERE g.id = goal_payout_requests.goal_id AND g.user_id = auth.uid())
    OR EXISTS (SELECT 1 FROM goal_contributors gc WHERE gc.goal_id = goal_payout_requests.goal_id AND gc.user_id = auth.uid())
);

ALTER TABLE goal_payout_responses ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "goal_payout_responses_select_self_or_owner" ON goal_payout_responses;
CREATE POLICY "goal_payout_responses_select_self_or_owner" ON goal_payout_responses FOR SELECT TO authenticated USING (
    member_id = auth.uid()
    OR EXISTS (SELECT 1 FROM goal_payout_requests r JOIN goals g ON g.id = r.goal_id WHERE r.id = goal_payout_responses.payout_request_id AND g.user_id = auth.uid())
);

GRANT SELECT ON goal_payout_requests TO authenticated;
GRANT SELECT ON goal_payout_responses TO authenticated;