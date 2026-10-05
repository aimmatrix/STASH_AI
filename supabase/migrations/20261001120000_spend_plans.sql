-- ═══════════════════════════════════════════════════════════════════════════
-- Safe-to-spend plans: bigger days and comebacks
-- 2026-10-01
--
-- STAGED, NOT APPLIED. Apply BY NAME through MCP apply_migration
-- (name: spend_plans), never `supabase db push` (221 local migrations have no
-- remote row). Order: apply this migration, deploy gemini-proxy, then ship the
-- app OTA (docs/design/sts-plans-2026-10-01.md, "Release").
--
-- What it is: one small table that holds
--   • a BIG DAY  — "I'm going out tonight, I can spend £30 instead of £10". The
--     engine (lib/safeToSpend.ts, plannedDays) lifts that day's number and spreads
--     the cost across the other days until payday; and
--   • a COMEBACK — after overspending, the per-day number that gets the user back
--     to payday, tracked day by day (lib/spendPlans.ts comebackProgress).
-- The client reads active rows (lib/spendPlansLoader.ts: a MISSING TABLE reads as no
-- plans, so a client running before this migration is applied just sees none; any
-- other read failure fails CLOSED like the rest of the safe-to-spend inputs) and
-- writes through lib/spendPlanStore.ts.
--
-- Design invariants:
--   • Own rows only. RLS on, select/insert/update/delete for `authenticated` on
--     rows where user_id = auth.uid(). anon gets nothing.
--   • This is a NEW table, so plain insert/update from the client is fine: the
--     profiles upsert 42501 trap (a column-level grant missing) does not apply.
--     The grants below are table-wide for `authenticated`, by design.
--   • One ACTIVE big day per user per date (partial unique index). Re-planning a
--     date is an UPDATE of that row. PostgREST upsert cannot target a partial
--     index, so the client does select-then-update/insert and retries a 23505.
--   • At most ONE ACTIVE comeback per user (partial unique index), started through
--     public.start_spend_comeback in a single transaction: it closes the older one
--     and inserts the new one together, and a retry of the same start returns the
--     row that already exists. A comeback that is still RUNNING is never closed by a
--     late start (a stale sheet, a second device): the call returns that running row
--     unchanged and the client shows its tracker. A concurrent second start loses with
--     a 23505, which the client reads as "already started".
--   • Money columns are NUMERIC(16,3) so a 3-decimal currency (OMR) keeps its baisa;
--     the client rounds to the currency's minor unit before writing and caps the
--     amount per currency (1,000,000; NGN 100,000,000). The CHECK below is the
--     widest of those caps.
--   • `amount` is overloaded by kind: big_day = what they can spend that day;
--     comeback = how far over they went. `daily_amount` is the comeback's deal (the
--     plan-less per-day pace at start; the replay's pool is daily_amount × days) and,
--     on a big day, a COPY of the other days' number at creation. `normal_daily` is a
--     copy too. The copies are for display only; nothing recomputes from them.
--   • A plan in another currency than the user's home currency is ignored by the
--     engine (currency_code is the home currency at creation).
--   • A comeback must have a real range: CHECK spend_plans_comeback_range_check
--     (kind <> 'comeback' OR (ends_on IS NOT NULL AND ends_on >= day)), so a direct
--     insert cannot create one with ends_on NULL or before its first day (23514).
--     start_spend_comeback validates the same range first and raises 22023.
--   • Nothing is ever deleted by the app: cancelling is status 'cancelled',
--     finishing is 'done'.
-- ═══════════════════════════════════════════════════════════════════════════

-- ── 1. spend_plans ─────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.spend_plans (
    id            UUID          PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id       UUID          NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
    kind          TEXT          NOT NULL CHECK (kind IN ('big_day', 'comeback')),
    -- big_day: the planned day. comeback: its first day.
    day           DATE          NOT NULL,
    -- comeback: its last day (the day before payday). big_day: NULL.
    ends_on       DATE,
    -- big_day: what they can spend that day. comeback: how far over they went.
    amount        NUMERIC(16,3) NOT NULL CHECK (amount >= 0 AND amount <= 100000000),
    -- comeback: the per-day number at start (the deal). big_day: the other days'
    -- number at creation (copy only).
    daily_amount  NUMERIC(16,3),
    -- The day's number before the plan (copy only).
    normal_daily  NUMERIC(16,3),
    label         TEXT          CHECK (label IS NULL OR char_length(label) <= 60),
    -- Home currency at creation; plans in another currency are ignored.
    currency_code TEXT          NOT NULL,
    source        TEXT          NOT NULL DEFAULT 'manual' CHECK (source IN ('manual', 'atlas', 'toast', 'hero')),
    status        TEXT          NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'done', 'cancelled')),
    created_at    TIMESTAMPTZ   NOT NULL DEFAULT now(),
    updated_at    TIMESTAMPTZ   NOT NULL DEFAULT now(),
    -- A comeback always has a real range: ends_on set and not before its first day. The
    -- RPC below checks this first for a friendly error; this makes a direct insert or
    -- update obey it too (23514). big_day rows are unconstrained (ends_on is NULL).
    CONSTRAINT spend_plans_comeback_range_check
        CHECK (kind <> 'comeback' OR (ends_on IS NOT NULL AND ends_on >= day))
);

COMMENT ON TABLE public.spend_plans IS
    'Safe-to-spend plans: a planned bigger day (kind big_day) or a comeback after an overspend (kind comeback). Own rows only; read by the client loader, written by lib/spendPlanStore.ts.';
COMMENT ON COLUMN public.spend_plans.amount IS
    'big_day: what the user can spend that day. comeback: how far over their number they went.';
COMMENT ON COLUMN public.spend_plans.daily_amount IS
    'comeback: the plan-less per-day pace at start (the deal; the replay pool is daily_amount x days). big_day: the other days'' number at creation (display copy only).';

-- One ACTIVE big day per user per date: re-planning a date updates the row.
CREATE UNIQUE INDEX IF NOT EXISTS spend_plans_one_active_big_day
    ON public.spend_plans (user_id, day)
    WHERE kind = 'big_day' AND status = 'active';

-- The loader's read: this user's ACTIVE rows from the last ~40 days.
CREATE INDEX IF NOT EXISTS spend_plans_user_status_day_idx
    ON public.spend_plans (user_id, status, day);

-- At most ONE ACTIVE comeback per user: "the" comeback is the only active one, so a
-- second concurrent start cannot leave two (it loses with a 23505).
CREATE UNIQUE INDEX IF NOT EXISTS spend_plans_one_active_comeback
    ON public.spend_plans (user_id)
    WHERE kind = 'comeback' AND status = 'active';

-- Standard updated_at trigger (public._set_updated_at lives in
-- 20260307020000_fix_rls_gaps_2.sql; same wiring as atlas_checkins).
DROP TRIGGER IF EXISTS trg_spend_plans_set_updated_at ON public.spend_plans;
CREATE TRIGGER trg_spend_plans_set_updated_at
    BEFORE UPDATE ON public.spend_plans
    FOR EACH ROW
    EXECUTE FUNCTION public._set_updated_at();

-- ── 2. RLS + grants ────────────────────────────────────────────────────────

ALTER TABLE public.spend_plans ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "spend_plans_select_own" ON public.spend_plans;
CREATE POLICY "spend_plans_select_own" ON public.spend_plans
    FOR SELECT TO authenticated
    USING (user_id = auth.uid());

DROP POLICY IF EXISTS "spend_plans_insert_own" ON public.spend_plans;
CREATE POLICY "spend_plans_insert_own" ON public.spend_plans
    FOR INSERT TO authenticated
    WITH CHECK (user_id = auth.uid());

-- WITH CHECK repeats the owner test so a row can never be re-homed to another user.
DROP POLICY IF EXISTS "spend_plans_update_own" ON public.spend_plans;
CREATE POLICY "spend_plans_update_own" ON public.spend_plans
    FOR UPDATE TO authenticated
    USING (user_id = auth.uid())
    WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "spend_plans_delete_own" ON public.spend_plans;
CREATE POLICY "spend_plans_delete_own" ON public.spend_plans
    FOR DELETE TO authenticated
    USING (user_id = auth.uid());

-- Start from zero, then hand back exactly what the client needs. Supabase's
-- default privileges would otherwise leave anon / PUBLIC holding grants on a new
-- public table (RLS would still gate the rows, but nothing should rely on that
-- alone), and an explicit GRANT is what makes a column writable for a client.
REVOKE ALL ON TABLE public.spend_plans FROM PUBLIC;
REVOKE ALL ON TABLE public.spend_plans FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.spend_plans TO authenticated;

-- ── 3. start_spend_comeback ────────────────────────────────────────────────
--
-- Starting a comeback is "close the older active one, add this one", and it must be
-- ONE transaction: done as two client calls, a lost second call leaves two active
-- comebacks (and the partial unique index above would then refuse the new row).
-- SECURITY INVOKER: it runs as the caller, so RLS (own rows only) still applies and
-- there is no privilege to escape; auth.uid() is the only user it ever touches.
--
--   • An active comeback that already starts on p_day is returned UNCHANGED (a retry
--     after a lost response, or a double tap, is a no-op).
--   • An active comeback that is RUNNING is returned UNCHANGED too, whatever p_day is.
--     The offer is always for TOMORROW, so p_day - 1 is the caller's local today, and
--     "running" means the comeback covers that day (day <= p_day - 1 <= ends_on). It is
--     derived from p_day, never from the server clock (the server's day is not the
--     user's day). Without this, a sheet that was open across an overspend elsewhere, or
--     a second device, could close a comeback the user is in the middle of and replace it
--     with a fresh one; the client sees a different `day` come back and shows the tracker
--     instead of claiming a new start.
--   • Otherwise every other active comeback of the caller (in practice one that has
--     finished and is awaiting its morning-after line) becomes 'done' and the new row is
--     inserted and returned. Two concurrent starts for different days race on the unique
--     index: the loser gets a 23505, which lib/spendPlanStore.ts reads as "already
--     started" and answers with the winner's row.

CREATE OR REPLACE FUNCTION public.start_spend_comeback(
    p_day           date,
    p_ends_on       date,
    p_amount        numeric,
    p_daily_amount  numeric,
    p_normal_daily  numeric,
    p_currency_code text,
    p_source        text
)
RETURNS public.spend_plans
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
    v_uid uuid := auth.uid();
    v_row public.spend_plans;
BEGIN
    IF v_uid IS NULL THEN
        RAISE EXCEPTION 'not signed in' USING ERRCODE = '28000';
    END IF;
    IF p_day IS NULL OR p_ends_on IS NULL OR p_ends_on < p_day THEN
        RAISE EXCEPTION 'the comeback days are not a valid range' USING ERRCODE = '22023';
    END IF;

    SELECT * INTO v_row
      FROM public.spend_plans
     WHERE user_id = v_uid
       AND kind = 'comeback'
       AND status = 'active'
       AND day = p_day
     ORDER BY created_at DESC
     LIMIT 1;
    IF FOUND THEN
        RETURN v_row;
    END IF;

    -- A RUNNING comeback (it covers the caller's local today, which is p_day - 1) is never
    -- closed here: hand it back as it is and let the client show its tracker.
    SELECT * INTO v_row
      FROM public.spend_plans
     WHERE user_id = v_uid
       AND kind = 'comeback'
       AND status = 'active'
       AND day <> p_day
       AND day <= p_day - 1
       AND ends_on >= p_day - 1
     ORDER BY day DESC, created_at DESC
     LIMIT 1;
    IF FOUND THEN
        RETURN v_row;
    END IF;

    UPDATE public.spend_plans
       SET status = 'done'
     WHERE user_id = v_uid
       AND kind = 'comeback'
       AND status = 'active';

    INSERT INTO public.spend_plans (
        user_id, kind, day, ends_on, amount, daily_amount, normal_daily, label, currency_code, source, status
    ) VALUES (
        v_uid, 'comeback', p_day, p_ends_on, p_amount, p_daily_amount, p_normal_daily, NULL,
        p_currency_code, COALESCE(p_source, 'manual'), 'active'
    )
    RETURNING * INTO v_row;

    RETURN v_row;
END;
$$;

COMMENT ON FUNCTION public.start_spend_comeback(date, date, numeric, numeric, numeric, text, text) IS
    'Starts the caller''s comeback in one transaction: closes their other active comebacks and inserts this one; an active comeback already starting on p_day, or one that is running (covers p_day - 1, the caller''s local today), is returned unchanged.';

REVOKE ALL ON FUNCTION public.start_spend_comeback(date, date, numeric, numeric, numeric, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.start_spend_comeback(date, date, numeric, numeric, numeric, text, text) TO authenticated;
