-- ============================================================================
-- Migration: Shared-goal payout consent + shared withdrawals (spec §1.3+, Q3–Q5)
-- ============================================================================
-- Implements:
--   • goal_payout_requests / goal_payout_responses
--   • FK goal_withdrawals.payout_request_id → goal_payout_requests
--   • Currency provenance on goal_contributions (if missing) + add_shared_goal_contribution
--   • goals.currency_code snapshot support (if missing)
--   • withdraw_shared_contribution, initiate_goal_payout, respond_to_goal_payout,
--     cancel_goal_payout, remove_goal_contributor
--   • get_shared_goal_detail contribution fields for payout UI
-- ============================================================================

-- ── 0. goals.currency_code (multi-currency goals) ─────────────────────────────

ALTER TABLE goals
    ADD COLUMN IF NOT EXISTS currency_code TEXT;

UPDATE goals g
   SET currency_code = COALESCE(NULLIF(TRIM(p.currency_code), ''), 'GBP')
  FROM profiles p
 WHERE g.user_id = p.id
   AND (g.currency_code IS NULL OR TRIM(g.currency_code) = '');

UPDATE goals
   SET currency_code = 'GBP'
 WHERE currency_code IS NULL;


-- ── 1. goal_contributions — frozen-rate provenance ─────────────────────────-

ALTER TABLE goal_contributions
    ADD COLUMN IF NOT EXISTS source_amount NUMERIC,
    ADD COLUMN IF NOT EXISTS source_currency TEXT,
    ADD COLUMN IF NOT EXISTS exchange_rate NUMERIC;

UPDATE goal_contributions c
   SET source_amount = COALESCE(source_amount, c.amount),
       exchange_rate = COALESCE(NULLIF(exchange_rate, 0), 1),
       source_currency = COALESCE(NULLIF(TRIM(source_currency), ''),
           COALESCE(NULLIF(TRIM(p.currency_code), ''), 'GBP'))
  FROM profiles p
 WHERE c.contributor_id = p.id
   AND (c.source_amount IS NULL OR c.source_currency IS NULL OR c.exchange_rate IS NULL);

UPDATE goal_contributions
   SET source_amount = COALESCE(source_amount, amount),
       exchange_rate = COALESCE(NULLIF(exchange_rate, 0), 1),
       source_currency = COALESCE(NULLIF(TRIM(source_currency), ''), 'GBP')
 WHERE source_amount IS NULL OR source_currency IS NULL OR exchange_rate IS NULL;

ALTER TABLE goal_contributions
    ALTER COLUMN source_amount SET NOT NULL,
    ALTER COLUMN source_currency SET NOT NULL,
    ALTER COLUMN exchange_rate SET NOT NULL;

ALTER TABLE goal_contributions
    DROP CONSTRAINT IF EXISTS goal_contributions_exchange_rate_chk;

ALTER TABLE goal_contributions
    ADD CONSTRAINT goal_contributions_exchange_rate_chk CHECK (exchange_rate > 0);


-- ── 2. goal_payout_requests ───────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS goal_payout_requests (
    id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    goal_id        UUID NOT NULL REFERENCES goals(id) ON DELETE CASCADE,
    initiator_id   UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    status         TEXT NOT NULL CHECK (
                       status IN ('pending', 'approved', 'declined', 'cancelled')
                   ),
    total_amount   NUMERIC NOT NULL CHECK (total_amount >= 0),
    currency       TEXT    NOT NULL,
    decliner_id    UUID NULL REFERENCES auth.users(id) ON DELETE SET NULL,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
    resolved_at    TIMESTAMPTZ NULL,
    notifications_sent JSONB NOT NULL DEFAULT '{}'::jsonb
);

COMMENT ON TABLE goal_payout_requests IS
    'Group payout consent flow at 100%% shared goals. Mutations via SECURITY DEFINER RPCs only.';

CREATE UNIQUE INDEX IF NOT EXISTS uq_goal_payout_requests_one_pending_per_goal
    ON goal_payout_requests (goal_id)
    WHERE status = 'pending';

CREATE INDEX IF NOT EXISTS idx_goal_payout_requests_goal_id
    ON goal_payout_requests (goal_id, created_at DESC);


-- ── 3. Attach FK from goal_withdrawals ───────────────────────────────────────

ALTER TABLE goal_withdrawals
    DROP CONSTRAINT IF EXISTS goal_withdrawals_payout_request_id_fkey;

ALTER TABLE goal_withdrawals
    ADD CONSTRAINT goal_withdrawals_payout_request_id_fkey
    FOREIGN KEY (payout_request_id)
    REFERENCES goal_payout_requests(id)
    ON DELETE SET NULL;


-- ── 4. goal_payout_responses ─────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS goal_payout_responses (
    id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    payout_request_id  UUID NOT NULL REFERENCES goal_payout_requests(id) ON DELETE CASCADE,
    member_id          UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    response           TEXT NOT NULL CHECK (
                           response IN ('pending', 'accepted', 'declined')
                       ),
    responded_at       TIMESTAMPTZ NULL,
    UNIQUE (payout_request_id, member_id)
);

CREATE INDEX IF NOT EXISTS idx_goal_payout_responses_request
    ON goal_payout_responses (payout_request_id);

CREATE INDEX IF NOT EXISTS idx_goal_payout_responses_member
    ON goal_payout_responses (member_id);


-- ── 5. RLS ────────────────────────────────────────────────────────────────────

ALTER TABLE goal_payout_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "goal_payout_requests_select_member" ON goal_payout_requests;

CREATE POLICY "goal_payout_requests_select_member"
    ON goal_payout_requests
    FOR SELECT
    TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM goals g
             WHERE g.id = goal_payout_requests.goal_id
               AND g.user_id = auth.uid()
        )
        OR EXISTS (
            SELECT 1 FROM goal_contributors gc
             WHERE gc.goal_id = goal_payout_requests.goal_id
               AND gc.user_id = auth.uid()
        )
    );

ALTER TABLE goal_payout_responses ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "goal_payout_responses_select_self_or_owner" ON goal_payout_responses;

CREATE POLICY "goal_payout_responses_select_self_or_owner"
    ON goal_payout_responses
    FOR SELECT
    TO authenticated
    USING (
        member_id = auth.uid()
        OR EXISTS (
            SELECT 1
              FROM goal_payout_requests r
              JOIN goals g ON g.id = r.goal_id
             WHERE r.id = goal_payout_responses.payout_request_id
               AND g.user_id = auth.uid()
        )
    );

GRANT SELECT ON goal_payout_requests TO authenticated;
GRANT SELECT ON goal_payout_responses TO authenticated;


-- ── 6. add_shared_goal_contribution (currency-aware) ─────────────────────────

CREATE OR REPLACE FUNCTION add_shared_goal_contribution(
    p_goal_id          UUID,
    p_amount           NUMERIC,
    p_note             TEXT DEFAULT NULL,
    p_source_amount    NUMERIC DEFAULT NULL,
    p_source_currency  TEXT DEFAULT NULL,
    p_exchange_rate    NUMERIC DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_caller          UUID    := auth.uid();
    v_goal            goals%ROWTYPE;
    v_is_member       BOOLEAN := false;
    v_new_total       NUMERIC;
    v_contribution_id UUID;
    v_src_amt         NUMERIC;
    v_src_cur         TEXT;
    v_rate            NUMERIC;
BEGIN
    IF v_caller IS NULL THEN
        RETURN jsonb_build_object('error', 'not_authenticated');
    END IF;

    SELECT *
      INTO v_goal
      FROM goals
     WHERE id        = p_goal_id
       AND is_shared = true;

    IF NOT FOUND THEN
        RETURN jsonb_build_object(
            'error',   'goal_not_found',
            'message', 'Shared goal not found.'
        );
    END IF;

    IF v_goal.user_id = v_caller THEN
        v_is_member := true;
    ELSE
        SELECT EXISTS (
            SELECT 1 FROM goal_contributors
             WHERE goal_id = p_goal_id AND user_id = v_caller
        ) INTO v_is_member;
    END IF;

    IF NOT v_is_member THEN
        RETURN jsonb_build_object(
            'error',   'not_a_member',
            'message', 'You are not a contributor of this goal.'
        );
    END IF;

    IF p_amount IS NULL OR p_amount <= 0 THEN
        RETURN jsonb_build_object(
            'error',   'invalid_amount',
            'message', 'Contribution amount must be greater than zero.'
        );
    END IF;

    IF EXISTS (
        SELECT 1 FROM goal_payout_requests r
         WHERE r.goal_id = p_goal_id AND r.status = 'pending'
    ) THEN
        RETURN jsonb_build_object(
            'error',   'pending_payout',
            'message', 'Contributions are frozen while a group payout is pending.'
        );
    END IF;

    v_src_amt := COALESCE(p_source_amount, p_amount);
    v_rate    := COALESCE(p_exchange_rate, 1);

    IF v_src_amt IS NULL OR v_src_amt <= 0 THEN
        RETURN jsonb_build_object(
            'error',   'invalid_source_amount',
            'message', 'Source amount must be greater than zero.'
        );
    END IF;

    IF v_rate IS NULL OR v_rate <= 0 THEN
        RETURN jsonb_build_object(
            'error',   'invalid_exchange_rate',
            'message', 'Exchange rate must be greater than zero.'
        );
    END IF;

    SELECT COALESCE(NULLIF(TRIM(p_source_currency), ''),
                    NULLIF(TRIM(currency_code), ''),
                    'GBP')
      INTO v_src_cur
      FROM profiles
     WHERE id = v_caller;

    v_src_cur := COALESCE(NULLIF(TRIM(v_src_cur), ''), 'GBP');

    IF p_source_currency IS NOT NULL AND TRIM(p_source_currency) <> '' THEN
        v_src_cur := UPPER(TRIM(p_source_currency));
    END IF;

    UPDATE goals
       SET current_amount = current_amount + p_amount
     WHERE id = p_goal_id
    RETURNING current_amount INTO v_new_total;

    INSERT INTO goal_contributions (
        goal_id,
        contributor_id,
        amount,
        note,
        source_amount,
        source_currency,
        exchange_rate
    )
    VALUES (
        p_goal_id,
        v_caller,
        p_amount,
        p_note,
        v_src_amt,
        v_src_cur,
        v_rate
    )
    RETURNING id INTO v_contribution_id;

    RETURN jsonb_build_object(
        'success',             true,
        'new_total',           v_new_total,
        'contribution_amount', p_amount,
        'goal_id',             p_goal_id,
        'contribution_id',     v_contribution_id
    );
END;
$$;

COMMENT ON FUNCTION add_shared_goal_contribution(UUID, NUMERIC, TEXT, NUMERIC, TEXT, NUMERIC) IS
    'Shared goal contribution with optional frozen FX provenance (defaults: caller profile currency, rate=1).';

DROP FUNCTION IF EXISTS add_shared_goal_contribution(UUID, NUMERIC, TEXT);

GRANT EXECUTE ON FUNCTION add_shared_goal_contribution(UUID, NUMERIC, TEXT, NUMERIC, TEXT, NUMERIC)
    TO authenticated;


-- ── 7. get_shared_goal_detail — extended contributions ────────────────────────

CREATE OR REPLACE FUNCTION get_shared_goal_detail(p_goal_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_caller            UUID := auth.uid();
    v_goal              goals%ROWTYPE;
    v_caller_is_creator BOOLEAN;
    v_is_member         BOOLEAN;
    v_contributors      JSONB;
    v_contributions     JSONB;
BEGIN
    IF v_caller IS NULL THEN
        RETURN jsonb_build_object('error', 'not_authenticated');
    END IF;

    SELECT *
      INTO v_goal
      FROM goals
     WHERE id        = p_goal_id
       AND is_shared = true;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('error', 'goal_not_found');
    END IF;

    v_caller_is_creator := (v_goal.user_id = v_caller);

    IF NOT v_caller_is_creator THEN
        SELECT EXISTS (
            SELECT 1 FROM goal_contributors
             WHERE goal_id = p_goal_id AND user_id = v_caller
        ) INTO v_is_member;
    ELSE
        v_is_member := true;
    END IF;

    IF NOT v_is_member THEN
        RETURN jsonb_build_object('error', 'not_a_member');
    END IF;

    SELECT jsonb_agg(
        jsonb_build_object(
            'user_id',      m.uid,
            'display_name', COALESCE(
                                NULLIF(TRIM(u.raw_user_meta_data->>'full_name'), ''),
                                NULLIF(TRIM(u.raw_user_meta_data->>'name'), ''),
                                SPLIT_PART(u.email, '@', 1)
                            ),
            'is_creator',   (m.uid = v_goal.user_id),
            'joined_at',    m.joined_at
        )
        ORDER BY (m.uid = v_goal.user_id) DESC, m.joined_at ASC NULLS FIRST
    )
    INTO v_contributors
    FROM (
        SELECT v_goal.user_id     AS uid,
               v_goal.created_at  AS joined_at
        UNION ALL
        SELECT user_id, joined_at
          FROM goal_contributors
         WHERE goal_id = p_goal_id
    ) AS m(uid, joined_at)
    JOIN auth.users u ON u.id = m.uid;

    SELECT jsonb_agg(
        jsonb_build_object(
            'id',              c.id,
            'contributor_id',  c.contributor_id,
            'display_name',    COALESCE(
                                   NULLIF(TRIM(u.raw_user_meta_data->>'full_name'), ''),
                                   NULLIF(TRIM(u.raw_user_meta_data->>'name'), ''),
                                   SPLIT_PART(u.email, '@', 1)
                               ),
            'is_creator',      (c.contributor_id = v_goal.user_id),
            'amount',          c.amount,
            'source_amount',   c.source_amount,
            'source_currency', c.source_currency,
            'exchange_rate',   c.exchange_rate,
            'withdrawn_amount',        COALESCE(c.withdrawn_amount, 0),
            'withdrawn_source_amount', COALESCE(c.withdrawn_source_amount, 0),
            'fully_withdrawn_at',      c.fully_withdrawn_at,
            'note',            c.note,
            'created_at',      c.created_at
        )
        ORDER BY c.created_at DESC
    )
    INTO v_contributions
    FROM goal_contributions c
    JOIN auth.users u ON u.id = c.contributor_id
    WHERE c.goal_id    = p_goal_id
      AND c.created_at >= COALESCE(v_goal.share_history_start_at, v_goal.created_at);

    RETURN jsonb_build_object(
        'goal', jsonb_build_object(
            'id',                      v_goal.id,
            'user_id',                 v_goal.user_id,
            'name',                    v_goal.name,
            'emoji',                   v_goal.emoji,
            'target_amount',           v_goal.target_amount,
            'current_amount',          v_goal.current_amount,
            'currency_code',           COALESCE(v_goal.currency_code, 'GBP'),
            'invite_code',             v_goal.invite_code,
            'target_date',             v_goal.target_date,
            'created_at',              v_goal.created_at,
            'share_history_start_at',  v_goal.share_history_start_at
        ),
        'contributors',       COALESCE(v_contributors,  '[]'::JSONB),
        'contributions',      COALESCE(v_contributions, '[]'::JSONB),
        'caller_is_creator',  v_caller_is_creator,
        'caller_id',          v_caller
    );
END;
$$;

GRANT EXECUTE ON FUNCTION get_shared_goal_detail(UUID) TO authenticated;


-- ── 8. Internal: mixed source currencies for a user on a goal ─────────────────

CREATE OR REPLACE FUNCTION _goal_member_mixed_source_currencies(p_goal_id UUID, p_uid UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SET search_path = public
AS $$
    SELECT COALESCE(
        (
            SELECT COUNT(*) FROM (
                SELECT DISTINCT c.source_currency
                  FROM goal_contributions c
                 WHERE c.goal_id = p_goal_id
                   AND c.contributor_id = p_uid
                   AND COALESCE(c.withdrawn_amount, 0) < c.amount
            ) d
        ),
        0
    ) > 1;
$$;


-- ── 9. withdraw_shared_contribution ───────────────────────────────────────────

CREATE OR REPLACE FUNCTION withdraw_shared_contribution(
    p_goal_id          UUID,
    p_source_amount    NUMERIC DEFAULT NULL,
    p_contribution_id  UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_caller    UUID := auth.uid();
    v_goal      goals%ROWTYPE;
    v_is_member BOOLEAN := false;
    v_contrib   goal_contributions%ROWTYPE;
    v_avail_src NUMERIC;
    v_need_src  NUMERIC;
    v_taken_src NUMERIC := 0;
    v_rem_goal  NUMERIC;
    v_rem_src   NUMERIC;
    v_take_src     NUMERIC;
    v_take_goal    NUMERIC;
    v_new_total    NUMERIC;
    v_cur          TEXT;
    v_goal_reduced NUMERIC := 0;
BEGIN
    IF v_caller IS NULL THEN
        RETURN jsonb_build_object('error', 'not_authenticated');
    END IF;

    SELECT * INTO v_goal FROM goals WHERE id = p_goal_id AND is_shared = true;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('error', 'goal_not_found', 'message', 'Shared goal not found.');
    END IF;

    IF v_goal.user_id = v_caller THEN
        v_is_member := true;
    ELSE
        SELECT EXISTS (
            SELECT 1 FROM goal_contributors WHERE goal_id = p_goal_id AND user_id = v_caller
        ) INTO v_is_member;
    END IF;

    IF NOT v_is_member THEN
        RETURN jsonb_build_object('error', 'not_a_member');
    END IF;

    IF EXISTS (
        SELECT 1 FROM goal_payout_requests r WHERE r.goal_id = p_goal_id AND r.status = 'pending'
    ) THEN
        RETURN jsonb_build_object(
            'error',   'pending_payout',
            'message', 'Withdrawals are blocked while a group payout is pending.'
        );
    END IF;

    IF _goal_member_mixed_source_currencies(p_goal_id, v_caller) THEN
        RETURN jsonb_build_object(
            'error',   'mixed_source_currencies',
            'message', 'Use per-contribution undo — mixed wallet currencies on this goal.'
        );
    END IF;

    SELECT MAX(source_currency)
      INTO v_cur
      FROM goal_contributions
     WHERE goal_id = p_goal_id
       AND contributor_id = v_caller
       AND COALESCE(withdrawn_amount, 0) < amount;

    v_cur := COALESCE(v_cur,
        (SELECT COALESCE(NULLIF(TRIM(currency_code), ''), 'GBP') FROM profiles WHERE id = v_caller),
        'GBP');


    -- ── Specific-row mode ────────────────────────────────────────────────────
    IF p_contribution_id IS NOT NULL THEN
        SELECT * INTO v_contrib
          FROM goal_contributions
         WHERE id = p_contribution_id
           AND goal_id = p_goal_id
           AND contributor_id = v_caller
           FOR UPDATE;

        IF NOT FOUND THEN
            RETURN jsonb_build_object('error', 'contribution_not_found');
        END IF;

        v_rem_goal := v_contrib.amount - COALESCE(v_contrib.withdrawn_amount, 0);
        IF v_rem_goal <= 0 THEN
            RETURN jsonb_build_object('error', 'already_withdrawn');
        END IF;

        v_rem_src := v_rem_goal / v_contrib.exchange_rate;

        UPDATE goal_contributions
           SET withdrawn_amount        = amount,
               withdrawn_source_amount = source_amount,
               fully_withdrawn_at      = now()
         WHERE id = v_contrib.id;

        INSERT INTO goal_withdrawals (
            goal_id, withdrawer_id, contribution_id,
            amount, source_amount, source_currency, exchange_rate, payout_request_id, note
        ) VALUES (
            p_goal_id, v_caller, v_contrib.id,
            v_rem_goal, v_rem_src, v_contrib.source_currency, v_contrib.exchange_rate,
            NULL, NULL
        );

        UPDATE goals SET current_amount = current_amount - v_rem_goal WHERE id = p_goal_id
        RETURNING current_amount INTO v_new_total;

        RETURN jsonb_build_object(
            'success',                  true,
            'refunded_source_amount',   v_rem_src,
            'refunded_source_currency', v_contrib.source_currency,
            'new_total',                v_new_total
        );
    END IF;


    -- ── Free-amount mode (FIFO, source currency input) ───────────────────────
    IF p_source_amount IS NULL OR p_source_amount <= 0 THEN
        RETURN jsonb_build_object('error', 'invalid_amount');
    END IF;

    SELECT COALESCE(
               SUM(
                   (amount - COALESCE(withdrawn_amount, 0))
                   / exchange_rate
               ),
               0
           )
      INTO v_avail_src
      FROM goal_contributions
     WHERE goal_id = p_goal_id
       AND contributor_id = v_caller
       AND COALESCE(withdrawn_amount, 0) < amount;

    IF p_source_amount > v_avail_src THEN
        RETURN jsonb_build_object(
            'error',     'insufficient_balance',
            'available', v_avail_src
        );
    END IF;

    v_need_src := p_source_amount;

    FOR v_contrib IN
        SELECT *
          FROM goal_contributions
         WHERE goal_id = p_goal_id
           AND contributor_id = v_caller
           AND COALESCE(withdrawn_amount, 0) < amount
         ORDER BY created_at ASC
           FOR UPDATE
    LOOP
        EXIT WHEN v_taken_src >= v_need_src;

        v_rem_goal := v_contrib.amount - COALESCE(v_contrib.withdrawn_amount, 0);
        v_rem_src  := v_rem_goal / v_contrib.exchange_rate;
        v_take_src := LEAST(v_rem_src, v_need_src - v_taken_src);
        v_take_goal := v_take_src * v_contrib.exchange_rate;

        IF COALESCE(v_contrib.withdrawn_amount, 0) + v_take_goal >= v_contrib.amount THEN
            UPDATE goal_contributions
               SET withdrawn_amount        = amount,
                   withdrawn_source_amount = source_amount,
                   fully_withdrawn_at      = now()
             WHERE id = v_contrib.id;
        ELSE
            UPDATE goal_contributions
               SET withdrawn_amount        = COALESCE(withdrawn_amount, 0) + v_take_goal,
                   withdrawn_source_amount = COALESCE(withdrawn_source_amount, 0) + v_take_src
             WHERE id = v_contrib.id;
        END IF;

        INSERT INTO goal_withdrawals (
            goal_id, withdrawer_id, contribution_id,
            amount, source_amount, source_currency, exchange_rate, payout_request_id, note
        ) VALUES (
            p_goal_id, v_caller, v_contrib.id,
            v_take_goal, v_take_src, v_contrib.source_currency, v_contrib.exchange_rate,
            NULL, NULL
        );

        v_taken_src     := v_taken_src + v_take_src;
        v_goal_reduced  := v_goal_reduced + v_take_goal;
    END LOOP;

    UPDATE goals
       SET current_amount = current_amount - v_goal_reduced
     WHERE id = p_goal_id
    RETURNING current_amount INTO v_new_total;

    RETURN jsonb_build_object(
        'success',                  true,
        'refunded_source_amount',   v_taken_src,
        'refunded_source_currency', v_cur,
        'new_total',                v_new_total
    );
END;
$$;

COMMENT ON FUNCTION withdraw_shared_contribution(UUID, NUMERIC, UUID) IS
    'Per-member shared-goal withdraw before 100%%. FIFO slices using frozen exchange_rate; '
    'input amount is in the caller''s source_currency pool.';

GRANT EXECUTE ON FUNCTION withdraw_shared_contribution(UUID, NUMERIC, UUID) TO authenticated;


-- ── 10. initiate_goal_payout ──────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION initiate_goal_payout(p_goal_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_caller    UUID := auth.uid();
    v_goal      goals%ROWTYPE;
    v_req_id    UUID;
    v_ccy       TEXT;
    v_count     INT;
BEGIN
    IF v_caller IS NULL THEN
        RETURN jsonb_build_object('error', 'not_authenticated');
    END IF;

    SELECT * INTO v_goal FROM goals WHERE id = p_goal_id FOR UPDATE;
    IF NOT FOUND OR COALESCE(v_goal.is_shared, false) IS DISTINCT FROM true THEN
        RETURN jsonb_build_object('error', 'goal_not_found');
    END IF;

    IF v_goal.user_id <> v_caller THEN
        RETURN jsonb_build_object('error', 'not_creator');
    END IF;

    IF COALESCE(v_goal.current_amount, 0) < COALESCE(v_goal.target_amount, 0) THEN
        RETURN jsonb_build_object('error', 'goal_not_complete');
    END IF;

    IF EXISTS (
        SELECT 1 FROM goal_payout_requests r
         WHERE r.goal_id = p_goal_id AND r.status = 'pending'
    ) THEN
        RETURN jsonb_build_object('error', 'pending_exists');
    END IF;

    v_ccy := COALESCE(NULLIF(TRIM(v_goal.currency_code), ''), 'GBP');

    INSERT INTO goal_payout_requests (
        goal_id,
        initiator_id,
        status,
        total_amount,
        currency
    )
    VALUES (
        p_goal_id,
        v_caller,
        'pending',
        COALESCE(v_goal.current_amount, 0),
        v_ccy
    )
    RETURNING id INTO v_req_id;

    INSERT INTO goal_payout_responses (payout_request_id, member_id, response, responded_at)
    VALUES (v_req_id, v_goal.user_id, 'accepted', now());

    INSERT INTO goal_payout_responses (payout_request_id, member_id, response, responded_at)
    SELECT v_req_id, gc.user_id, 'pending', NULL
      FROM goal_contributors gc
     WHERE gc.goal_id = p_goal_id;

    SELECT COUNT(*)::INT INTO v_count FROM goal_payout_responses WHERE payout_request_id = v_req_id;

    RETURN jsonb_build_object(
        'success',      true,
        'request_id',   v_req_id,
        'member_count', v_count
    );
END;
$$;

GRANT EXECUTE ON FUNCTION initiate_goal_payout(UUID) TO authenticated;


-- ── 11. respond_to_goal_payout ────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION respond_to_goal_payout(p_request_id UUID, p_accept BOOLEAN)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_caller         UUID := auth.uid();
    v_req            goal_payout_requests%ROWTYPE;
    v_resp           goal_payout_responses%ROWTYPE;
    v_uid            UUID;
    v_pending        INT;
    v_row            goal_contributions%ROWTYPE;
    v_rem_goal       NUMERIC;
    v_rem_src        NUMERIC;
    v_refunds        JSONB := '[]'::JSONB;
    v_sum_src        NUMERIC;
    v_sum_cur        TEXT;
BEGIN
    IF v_caller IS NULL THEN
        RETURN jsonb_build_object('error', 'not_authenticated');
    END IF;

    SELECT * INTO v_req FROM goal_payout_requests WHERE id = p_request_id FOR UPDATE;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('error', 'request_not_found');
    END IF;

    IF v_req.status <> 'pending' THEN
        RETURN jsonb_build_object('error', 'request_already_resolved');
    END IF;

    SELECT * INTO v_resp
      FROM goal_payout_responses
     WHERE payout_request_id = p_request_id
       AND member_id = v_caller
       FOR UPDATE;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('error', 'not_participant');
    END IF;

    IF v_resp.response <> 'pending' THEN
        RETURN jsonb_build_object('error', 'already_responded');
    END IF;

    IF NOT p_accept THEN
        UPDATE goal_payout_responses
           SET response = 'declined', responded_at = now()
         WHERE id = v_resp.id;

        UPDATE goal_payout_requests
           SET status = 'declined',
               decliner_id = v_caller,
               resolved_at = now()
         WHERE id = p_request_id;

        RETURN jsonb_build_object(
            'success',    true,
            'resolution', 'declined'
        );
    END IF;

    UPDATE goal_payout_responses
       SET response = 'accepted', responded_at = now()
     WHERE id = v_resp.id;

    SELECT COUNT(*) INTO v_pending
      FROM goal_payout_responses
     WHERE payout_request_id = p_request_id
       AND response = 'pending';

    IF v_pending > 0 THEN
        RETURN jsonb_build_object(
            'success',             true,
            'resolution',          'pending',
            'remaining_responders', v_pending
        );
    END IF;

    -- ── All accepted — settle payout ─────────────────────────────────────────
    FOR v_uid IN
        SELECT member_id FROM goal_payout_responses WHERE payout_request_id = p_request_id
    LOOP
        IF _goal_member_mixed_source_currencies(v_req.goal_id, v_uid) THEN
            RETURN jsonb_build_object('error', 'mixed_source_currencies', 'user_id', v_uid);
        END IF;

        SELECT COALESCE(
                   SUM(
                       (amount - COALESCE(withdrawn_amount, 0))
                       / exchange_rate
                   ),
                   0
               ),
               MAX(source_currency)
          INTO v_sum_src, v_sum_cur
          FROM goal_contributions
         WHERE goal_id = v_req.goal_id
           AND contributor_id = v_uid
           AND COALESCE(withdrawn_amount, 0) < amount;

        IF v_sum_src > 0 THEN
            v_refunds := v_refunds || jsonb_build_array(
                jsonb_build_object(
                    'user_id',          v_uid,
                    'source_amount',    v_sum_src,
                    'source_currency',  COALESCE(v_sum_cur, 'GBP')
                )
            );
        END IF;

        FOR v_row IN
            SELECT *
              FROM goal_contributions
             WHERE goal_id = v_req.goal_id
               AND contributor_id = v_uid
               AND COALESCE(withdrawn_amount, 0) < amount
             ORDER BY created_at ASC
               FOR UPDATE
        LOOP
            v_rem_goal := v_row.amount - COALESCE(v_row.withdrawn_amount, 0);
            v_rem_src  := v_rem_goal / v_row.exchange_rate;

            UPDATE goal_contributions
               SET withdrawn_amount        = amount,
                   withdrawn_source_amount = source_amount,
                   fully_withdrawn_at      = now()
             WHERE id = v_row.id;

            INSERT INTO goal_withdrawals (
                goal_id, withdrawer_id, contribution_id,
                amount, source_amount, source_currency, exchange_rate,
                payout_request_id, note
            ) VALUES (
                v_req.goal_id, v_uid, v_row.id,
                v_rem_goal, v_rem_src, v_row.source_currency, v_row.exchange_rate,
                p_request_id, 'group payout'
            );
        END LOOP;
    END LOOP;

    UPDATE goals
       SET current_amount = 0
     WHERE id = v_req.goal_id;

    UPDATE goal_payout_requests
       SET status = 'approved',
           resolved_at = now()
     WHERE id = p_request_id;

    RETURN jsonb_build_object(
        'success',    true,
        'resolution', 'completed',
        'refunds',    v_refunds
    );
END;
$$;

GRANT EXECUTE ON FUNCTION respond_to_goal_payout(UUID, BOOLEAN) TO authenticated;


-- ── 12. cancel_goal_payout ────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION cancel_goal_payout(p_request_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_caller UUID := auth.uid();
    v_req    goal_payout_requests%ROWTYPE;
BEGIN
    IF v_caller IS NULL THEN
        RETURN jsonb_build_object('error', 'not_authenticated');
    END IF;

    SELECT * INTO v_req FROM goal_payout_requests WHERE id = p_request_id FOR UPDATE;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('error', 'request_not_found');
    END IF;

    IF v_req.initiator_id <> v_caller THEN
        RETURN jsonb_build_object('error', 'not_creator');
    END IF;

    IF v_req.status <> 'pending' THEN
        RETURN jsonb_build_object('error', 'request_already_resolved');
    END IF;

    UPDATE goal_payout_requests
       SET status = 'cancelled',
           resolved_at = now()
     WHERE id = p_request_id;

    RETURN jsonb_build_object('success', true);
END;
$$;

GRANT EXECUTE ON FUNCTION cancel_goal_payout(UUID) TO authenticated;


-- ── 13. remove_goal_contributor ───────────────────────────────────────────────

CREATE OR REPLACE FUNCTION remove_goal_contributor(p_goal_id UUID, p_user_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_caller    UUID := auth.uid();
    v_goal      goals%ROWTYPE;
    v_row       goal_contributions%ROWTYPE;
    v_rem_goal  NUMERIC;
    v_rem_src   NUMERIC;
    v_total_src NUMERIC := 0;
    v_cur       TEXT;
BEGIN
    IF v_caller IS NULL THEN
        RETURN jsonb_build_object('error', 'not_authenticated');
    END IF;

    SELECT * INTO v_goal FROM goals WHERE id = p_goal_id FOR UPDATE;
    IF NOT FOUND OR COALESCE(v_goal.is_shared, false) IS DISTINCT FROM true THEN
        RETURN jsonb_build_object('error', 'goal_not_found');
    END IF;

    IF v_goal.user_id <> v_caller THEN
        RETURN jsonb_build_object('error', 'not_creator');
    END IF;

    IF p_user_id = v_goal.user_id THEN
        RETURN jsonb_build_object('error', 'cannot_remove_creator');
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM goal_contributors WHERE goal_id = p_goal_id AND user_id = p_user_id
    ) THEN
        RETURN jsonb_build_object('error', 'not_a_member');
    END IF;

    IF EXISTS (
        SELECT 1 FROM goal_payout_requests r WHERE r.goal_id = p_goal_id AND r.status = 'pending'
    ) THEN
        RETURN jsonb_build_object(
            'error',   'pending_payout',
            'message', 'Cancel the pending payout before removing a member.'
        );
    END IF;

    IF _goal_member_mixed_source_currencies(p_goal_id, p_user_id) THEN
        RETURN jsonb_build_object('error', 'mixed_source_currencies');
    END IF;

    SELECT MAX(source_currency)
      INTO v_cur
      FROM goal_contributions
     WHERE goal_id = p_goal_id
       AND contributor_id = p_user_id
       AND COALESCE(withdrawn_amount, 0) < amount;

    v_cur := COALESCE(v_cur,
        (SELECT COALESCE(NULLIF(TRIM(currency_code), ''), 'GBP') FROM profiles WHERE id = p_user_id),
        'GBP');

    FOR v_row IN
        SELECT *
          FROM goal_contributions
         WHERE goal_id = p_goal_id
           AND contributor_id = p_user_id
           AND COALESCE(withdrawn_amount, 0) < amount
         ORDER BY created_at ASC
           FOR UPDATE
    LOOP
        v_rem_goal := v_row.amount - COALESCE(v_row.withdrawn_amount, 0);
        v_rem_src  := v_rem_goal / v_row.exchange_rate;
        v_total_src := v_total_src + v_rem_src;

        UPDATE goal_contributions
           SET withdrawn_amount        = amount,
               withdrawn_source_amount = source_amount,
               fully_withdrawn_at      = now()
         WHERE id = v_row.id;

        INSERT INTO goal_withdrawals (
            goal_id, withdrawer_id, contribution_id,
            amount, source_amount, source_currency, exchange_rate,
            payout_request_id, note
        ) VALUES (
            p_goal_id, p_user_id, v_row.id,
            v_rem_goal, v_rem_src, v_row.source_currency, v_row.exchange_rate,
            NULL, 'auto-refund (member removed)'
        );

        UPDATE goals SET current_amount = current_amount - v_rem_goal WHERE id = p_goal_id;
    END LOOP;

    IF v_total_src > 0 THEN
        INSERT INTO transactions (
            user_id,
            amount,
            merchant,
            category,
            created_at
        )
        VALUES (
            p_user_id,
            v_total_src,
            'Refunded from ' || COALESCE(NULLIF(TRIM(v_goal.name), ''), 'Goal'),
            'Goal',
            now()
        );
    END IF;

    DELETE FROM goal_contributors WHERE goal_id = p_goal_id AND user_id = p_user_id;

    RETURN jsonb_build_object(
        'success',                  true,
        'refunded_source_amount',   v_total_src,
        'refunded_source_currency', v_cur
    );
END;
$$;

GRANT EXECUTE ON FUNCTION remove_goal_contributor(UUID, UUID) TO authenticated;

