-- ============================================================================
-- Migration: Multi-currency Shared Goals
-- ============================================================================

-- 1. goals.currency_code
ALTER TABLE goals
    ADD COLUMN IF NOT EXISTS currency_code TEXT NOT NULL DEFAULT 'GBP';

COMMENT ON COLUMN goals.currency_code IS
    'ISO 4217 currency code the goal is denominated in. Set from the creator''s '
    'profile at create time. All target_amount / current_amount values are in '
    'this currency. Contributors from other regions enter in their own currency '
    'and the app converts on submission.';

UPDATE goals g
   SET currency_code = COALESCE(p.currency_code, 'GBP')
  FROM profiles p
 WHERE p.id = g.user_id
   AND g.currency_code = 'GBP';

-- 2. goal_contributions source-currency fields
ALTER TABLE goal_contributions
    ADD COLUMN IF NOT EXISTS source_amount   NUMERIC,
    ADD COLUMN IF NOT EXISTS source_currency TEXT,
    ADD COLUMN IF NOT EXISTS exchange_rate   NUMERIC;

COMMENT ON COLUMN goal_contributions.amount IS
    'Contribution amount IN THE GOAL''S CURRENCY (after conversion). This is '
    'what is added to goals.current_amount.';

COMMENT ON COLUMN goal_contributions.source_amount IS
    'What the contributor actually typed, in their own currency at submit time. '
    'Display this when source_currency != goal currency_code so the contributor '
    'can recognise their own entry.';

COMMENT ON COLUMN goal_contributions.source_currency IS
    'ISO 4217 currency code the contributor entered the amount in. May differ '
    'from goals.currency_code for cross-region groups.';

COMMENT ON COLUMN goal_contributions.exchange_rate IS
    'Conversion rate used at submit time: source_amount * exchange_rate ≈ amount. '
    'Frozen at submit time so historical contributions don''t shift if rates move.';

UPDATE goal_contributions c
   SET source_amount   = c.amount,
       source_currency = g.currency_code,
       exchange_rate   = 1
  FROM goals g
 WHERE g.id = c.goal_id
   AND c.source_amount IS NULL;

-- 3. add_shared_goal_contribution RPC
CREATE OR REPLACE FUNCTION add_shared_goal_contribution(
    p_goal_id          UUID,
    p_amount           NUMERIC,
    p_note             TEXT      DEFAULT NULL,
    p_source_amount    NUMERIC   DEFAULT NULL,
    p_source_currency  TEXT      DEFAULT NULL,
    p_exchange_rate    NUMERIC   DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_caller            UUID    := auth.uid();
    v_goal              goals%ROWTYPE;
    v_is_member         BOOLEAN := false;
    v_new_total         NUMERIC;
    v_contribution_id   UUID;
    v_source_amount     NUMERIC;
    v_source_currency   TEXT;
    v_exchange_rate     NUMERIC;
BEGIN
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
        RETURN jsonb_build_object('error', 'not_a_member', 'message', 'You are not a contributor of this goal.');
    END IF;

    IF p_amount IS NULL OR p_amount <= 0 THEN
        RETURN jsonb_build_object('error', 'invalid_amount', 'message', 'Contribution amount must be greater than zero.');
    END IF;

    v_source_currency := COALESCE(NULLIF(UPPER(TRIM(p_source_currency)), ''), v_goal.currency_code);
    v_source_amount   := COALESCE(p_source_amount, p_amount);
    v_exchange_rate   := COALESCE(p_exchange_rate, 1);

    IF v_exchange_rate <= 0 THEN
        RETURN jsonb_build_object('error', 'invalid_rate', 'message', 'Exchange rate must be positive.');
    END IF;
    IF v_source_amount <= 0 THEN
        RETURN jsonb_build_object('error', 'invalid_amount', 'message', 'Source amount must be positive.');
    END IF;

    UPDATE goals SET current_amount = current_amount + p_amount
     WHERE id = p_goal_id RETURNING current_amount INTO v_new_total;

    INSERT INTO goal_contributions (
        goal_id, contributor_id, amount, note,
        source_amount, source_currency, exchange_rate
    )
    VALUES (
        p_goal_id, v_caller, p_amount, p_note,
        v_source_amount, v_source_currency, v_exchange_rate
    )
    RETURNING id INTO v_contribution_id;

    RETURN jsonb_build_object(
        'success', true,
        'new_total', v_new_total,
        'contribution_amount', p_amount,
        'goal_id', p_goal_id,
        'goal_currency', v_goal.currency_code,
        'source_amount', v_source_amount,
        'source_currency', v_source_currency,
        'exchange_rate', v_exchange_rate,
        'contribution_id', v_contribution_id
    );
END;
$$;

COMMENT ON FUNCTION add_shared_goal_contribution(UUID, NUMERIC, TEXT, NUMERIC, TEXT, NUMERIC) IS
    'Atomically increments goals.current_amount (in goal currency) and logs a '
    'goal_contributions row with full currency provenance (source_amount/currency/rate). '
    'Backwards compatible: source_* params default to NULL and are treated as '
    'same-currency (source = goal currency, rate = 1). '
    'Caller must be the goal creator or a joined contributor.';

GRANT EXECUTE ON FUNCTION add_shared_goal_contribution(UUID, NUMERIC, TEXT, NUMERIC, TEXT, NUMERIC) TO authenticated;

-- 4. get_shared_goal_detail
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
    SELECT * INTO v_goal FROM goals WHERE id = p_goal_id AND is_shared = true;
    IF NOT FOUND THEN RETURN jsonb_build_object('error', 'goal_not_found'); END IF;

    v_caller_is_creator := (v_goal.user_id = v_caller);

    IF NOT v_caller_is_creator THEN
        SELECT EXISTS (
            SELECT 1 FROM goal_contributors WHERE goal_id = p_goal_id AND user_id = v_caller
        ) INTO v_is_member;
    ELSE
        v_is_member := true;
    END IF;

    IF NOT v_is_member THEN RETURN jsonb_build_object('error', 'not_a_member'); END IF;

    SELECT jsonb_agg(
        jsonb_build_object(
            'user_id', m.uid,
            'display_name', COALESCE(
                NULLIF(TRIM(u.raw_user_meta_data->>'full_name'), ''),
                NULLIF(TRIM(u.raw_user_meta_data->>'name'), ''),
                SPLIT_PART(u.email, '@', 1)
            ),
            'is_creator', (m.uid = v_goal.user_id),
            'joined_at',  m.joined_at
        )
        ORDER BY (m.uid = v_goal.user_id) DESC, m.joined_at ASC NULLS FIRST
    )
    INTO v_contributors
    FROM (
        SELECT v_goal.user_id AS uid, v_goal.created_at AS joined_at
        UNION ALL
        SELECT user_id, joined_at FROM goal_contributors WHERE goal_id = p_goal_id
    ) AS m(uid, joined_at)
    JOIN auth.users u ON u.id = m.uid;

    SELECT jsonb_agg(
        jsonb_build_object(
            'id', c.id,
            'contributor_id', c.contributor_id,
            'display_name', COALESCE(
                NULLIF(TRIM(u.raw_user_meta_data->>'full_name'), ''),
                NULLIF(TRIM(u.raw_user_meta_data->>'name'), ''),
                SPLIT_PART(u.email, '@', 1)
            ),
            'is_creator', (c.contributor_id = v_goal.user_id),
            'amount', c.amount,
            'source_amount', COALESCE(c.source_amount, c.amount),
            'source_currency', COALESCE(c.source_currency, v_goal.currency_code),
            'exchange_rate', COALESCE(c.exchange_rate, 1),
            'note', c.note,
            'created_at', c.created_at
        )
        ORDER BY c.created_at DESC
    )
    INTO v_contributions
    FROM goal_contributions c
    JOIN auth.users u ON u.id = c.contributor_id
    WHERE c.goal_id = p_goal_id
      AND c.created_at >= COALESCE(v_goal.share_history_start_at, v_goal.created_at);

    RETURN jsonb_build_object(
        'goal', jsonb_build_object(
            'id', v_goal.id,
            'user_id', v_goal.user_id,
            'name', v_goal.name,
            'emoji', v_goal.emoji,
            'target_amount', v_goal.target_amount,
            'current_amount', v_goal.current_amount,
            'currency_code', v_goal.currency_code,
            'invite_code', v_goal.invite_code,
            'target_date', v_goal.target_date,
            'created_at', v_goal.created_at,
            'share_history_start_at', v_goal.share_history_start_at
        ),
        'contributors', COALESCE(v_contributors, '[]'::JSONB),
        'contributions', COALESCE(v_contributions, '[]'::JSONB),
        'caller_is_creator', v_caller_is_creator,
        'caller_id', v_caller
    );
END;
$$;

GRANT EXECUTE ON FUNCTION get_shared_goal_detail(UUID) TO authenticated;

-- 5. get_goal_preview_by_code
CREATE OR REPLACE FUNCTION get_goal_preview_by_code(p_invite_code TEXT)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_goal goals%ROWTYPE;
    v_percent NUMERIC;
BEGIN
    SELECT * INTO v_goal FROM goals
     WHERE invite_code = UPPER(TRIM(p_invite_code)) AND is_shared = true;

    IF NOT FOUND THEN RETURN jsonb_build_object('error', 'not_found'); END IF;

    IF v_goal.target_amount IS NULL OR v_goal.target_amount = 0 THEN
        v_percent := 0;
    ELSE
        v_percent := LEAST(ROUND((v_goal.current_amount / v_goal.target_amount) * 100), 100);
    END IF;

    RETURN jsonb_build_object(
        'goal_id', v_goal.id,
        'name', v_goal.name,
        'emoji', v_goal.emoji,
        'target_amount', v_goal.target_amount,
        'current_amount', v_goal.current_amount,
        'currency_code', v_goal.currency_code,
        'percent_complete', v_percent
    );
END;
$$;

GRANT EXECUTE ON FUNCTION get_goal_preview_by_code(TEXT) TO authenticated;

-- 6. join_shared_goal
CREATE OR REPLACE FUNCTION join_shared_goal(p_invite_code TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_caller        UUID := auth.uid();
    v_goal          goals%ROWTYPE;
    v_is_pro        BOOLEAN;
    v_joined_count  INT;
BEGIN
    SELECT * INTO v_goal FROM goals
     WHERE invite_code = UPPER(TRIM(p_invite_code)) AND is_shared = true;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('error', 'invalid_code',
            'message', 'No shared goal found for that code. Double-check and try again.');
    END IF;

    IF v_goal.user_id = v_caller THEN
        RETURN jsonb_build_object('error', 'own_goal',
            'message', 'This is your own goal — you''re already the creator.',
            'goal_id', v_goal.id);
    END IF;

    IF EXISTS (SELECT 1 FROM goal_contributors WHERE goal_id = v_goal.id AND user_id = v_caller) THEN
        RETURN jsonb_build_object('error', 'already_member',
            'message', 'You''re already contributing to this goal.',
            'goal_id', v_goal.id, 'goal_name', v_goal.name, 'goal_emoji', v_goal.emoji,
            'target_amount', v_goal.target_amount, 'current_amount', v_goal.current_amount,
            'goal_currency', v_goal.currency_code);
    END IF;

    SELECT is_pro INTO v_is_pro FROM profiles WHERE id = v_caller;

    IF NOT COALESCE(v_is_pro, false) THEN
        SELECT COUNT(*) INTO v_joined_count
          FROM goal_contributors gc
          JOIN goals g ON g.id = gc.goal_id
         WHERE gc.user_id = v_caller AND g.is_shared = true;

        IF v_joined_count >= 1 THEN
            RETURN jsonb_build_object('error', 'free_tier_limit',
                'message', 'Free accounts can join 1 shared goal. Upgrade to Pro for unlimited shared goals.');
        END IF;
    END IF;

    INSERT INTO goal_contributors (goal_id, user_id) VALUES (v_goal.id, v_caller);

    RETURN jsonb_build_object('success', true,
        'goal_id', v_goal.id, 'goal_name', v_goal.name, 'goal_emoji', v_goal.emoji,
        'target_amount', v_goal.target_amount, 'current_amount', v_goal.current_amount,
        'goal_currency', v_goal.currency_code);
END;
$$;

GRANT EXECUTE ON FUNCTION join_shared_goal(TEXT) TO authenticated;