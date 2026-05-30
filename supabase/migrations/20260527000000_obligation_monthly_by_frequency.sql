-- Fix monthly_needed: honour billing frequency (per-cycle amount), not only
-- total_amount / months_until_due. A £240/month bill must show £240/mo even
-- when the next due date is months away.

CREATE OR REPLACE FUNCTION obligation_monthly_needed(
    p_total_amount  NUMERIC,
    p_frequency     TEXT,
    p_next_due_date DATE
)
RETURNS NUMERIC
LANGUAGE sql
STABLE
SET search_path = public
AS $$
    WITH months AS (
        SELECT GREATEST(
            0,
            (
                EXTRACT(YEAR  FROM AGE(p_next_due_date, CURRENT_DATE))::INTEGER * 12
              + EXTRACT(MONTH FROM AGE(p_next_due_date, CURRENT_DATE))::INTEGER
            )
        )::NUMERIC AS m
    ),
    sinking AS (
        SELECT ROUND(
            p_total_amount / GREATEST(1, (SELECT m FROM months)),
            2
        ) AS v
    ),
    freq AS (
        SELECT ROUND(
            CASE p_frequency
                WHEN 'weekly'      THEN p_total_amount * 52.0 / 12.0
                WHEN 'monthly'     THEN p_total_amount
                WHEN 'quarterly'   THEN p_total_amount / 3.0
                WHEN 'semi_annual' THEN p_total_amount / 6.0
                ELSE NULL
            END,
            2
        ) AS v
    )
    SELECT CASE
        WHEN p_frequency = 'yearly' THEN (SELECT v FROM sinking)
        WHEN (SELECT v FROM freq) IS NULL THEN (SELECT v FROM sinking)
        ELSE GREATEST((SELECT v FROM freq), (SELECT v FROM sinking))
    END;
$$;

COMMENT ON FUNCTION obligation_monthly_needed(NUMERIC, TEXT, DATE) IS
    'Monthly set-aside for one obligation. Recurring cycles use per-cycle amount; yearly bills sink toward next_due_date.';

CREATE OR REPLACE FUNCTION calculate_monthly_obligation_need(p_user_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
    v_obligations   JSONB;
    v_total_monthly NUMERIC;
    v_currency      TEXT;
BEGIN
    SELECT
        COALESCE(
            jsonb_agg(
                jsonb_build_object(
                    'id',                o.id,
                    'name',              o.name,
                    'total_amount',      o.total_amount,
                    'currency_code',     o.currency_code,
                    'frequency',         o.frequency,
                    'next_due_date',     o.next_due_date,
                    'associated_pot_id', o.associated_pot_id,
                    'months_until_due',
                        GREATEST(0,
                            (
                                EXTRACT(YEAR  FROM AGE(o.next_due_date, CURRENT_DATE))::INTEGER * 12
                              + EXTRACT(MONTH FROM AGE(o.next_due_date, CURRENT_DATE))::INTEGER
                            )
                        ),
                    'monthly_needed',
                        obligation_monthly_needed(o.total_amount, o.frequency, o.next_due_date),
                    'is_urgent',
                        o.next_due_date <= (CURRENT_DATE + INTERVAL '30 days')
                )
                ORDER BY o.next_due_date ASC
            ),
            '[]'::jsonb
        ),
        COALESCE(
            SUM(obligation_monthly_needed(o.total_amount, o.frequency, o.next_due_date)),
            0
        ),
        (
            SELECT currency_code
            FROM   obligations
            WHERE  user_id  = p_user_id
              AND  is_active = TRUE
            GROUP  BY currency_code
            ORDER  BY COUNT(*) DESC
            LIMIT  1
        )
    INTO v_obligations, v_total_monthly, v_currency
    FROM obligations o
    WHERE o.user_id  = p_user_id
      AND o.is_active = TRUE;

    RETURN jsonb_build_object(
        'total_monthly_needed', ROUND(v_total_monthly, 2),
        'currency_code',        COALESCE(v_currency, 'GBP'),
        'calculated_at',        NOW(),
        'obligations',          v_obligations
    );
END;
$$;

GRANT EXECUTE ON FUNCTION obligation_monthly_needed(NUMERIC, TEXT, DATE) TO authenticated;
GRANT EXECUTE ON FUNCTION calculate_monthly_obligation_need(UUID) TO authenticated;
