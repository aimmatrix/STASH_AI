-- ═══════════════════════════════════════════════════════════════════════════
-- Catch-up check-in facts (slice F, durable foundation) — 4 Nov 2026
--
-- NOT APPLIED. Staged only. Do not run `supabase db push` in this repo (221 local
-- migrations have no remote row). Apply this ONE file, by name, in the authorised
-- release workflow (MCP apply_migration, name `catchup_checkins`), then confirm it
-- is live by NAME: `select to_regclass('public.catchup_checkins')` and the four
-- policies / the trigger below.
--
-- Purely additive: a new table, one trigger function, nothing existing is
-- altered. Old clients never read or write it, so they are unaffected whether
-- or not it is applied. The client (lib/catchUp/, flag `catchUpPilot`, default
-- off) treats a missing table as "keep the fact queued and retry", so shipping
-- the client before this migration loses nothing.
--
-- ROLLBACK (only if no client has written facts you need to keep; DESTROYS them):
--     DROP TABLE IF EXISTS public.catchup_checkins;
--     DROP FUNCTION IF EXISTS public.catchup_checkins_keep_state();
--
-- What this table is: a user-owned log of DELIBERATE catch-up activity. It is
-- not the money ledger. A no-spend fact never creates a transaction and never
-- moves a balance. Progress (days / weeks) is DERIVED from these rows; there is
-- no server-incremented streak. Spec: docs/strategy/logging-habit-plan-
-- 2026-11-03.md §2 and §4; contract: docs/implementation/catch-up/CONTRACT.md.
--
-- Write shape (the client MUST match this; see __tests__/catchUpMigrationContract.test.ts):
--   • INSERT  — `upsert(row, { onConflict: 'user_id,operation_id', ignoreDuplicates: true })`
--               i.e. ON CONFLICT DO NOTHING. Needs INSERT only. Never DO UPDATE:
--               authenticated has column-level UPDATE that excludes id/user_id, so a
--               DO UPDATE upsert fails 42501 exactly like the profiles upsert
--               (env_profiles_client_upsert_42501_column_grants).
--   • UPDATE  — `update({ undone_at | superseded_at }).eq('user_id', …).eq(…)`.
--               Only those two columns are writable.
--   • DELETE  — not possible. Undo is `undone_at`, never a delete, so a retry or a
--               second device can always see what happened.
-- ═══════════════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS public.catchup_checkins (
    id                  uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
    -- Owner. Defaults to the caller; RLS pins it to auth.uid() on every write.
    user_id             uuid        NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
    -- Client-minted, stable across retries, offline replay and devices
    -- (lib/catchUp/ids.ts: 'catchup:<uuid>'). The idempotency key.
    operation_id        text        NOT NULL CHECK (char_length(operation_id) BETWEEN 8 AND 80),
    kind                text        NOT NULL CHECK (kind IN ('expense_save', 'reviewed_import', 'up_to_date', 'no_spend')),
    -- The local calendar day the person did this, in the zone it happened in,
    -- captured on the phone and preserved through offline replay. This is the
    -- day that earns credit (one credit per day however many rows exist).
    local_day           date        NOT NULL,
    -- IANA zone the day was computed in (informational; local_day is authoritative).
    time_zone           text        NOT NULL CHECK (char_length(time_zone) BETWEEN 1 AND 64),
    -- no_spend only: the ONE date being declared (usually = local_day; a
    -- historical declaration names a single earlier date and still earns credit
    -- on local_day only). Null for every other kind.
    no_spend_date       date,
    -- no_spend only: readable scope of the claim (which accounts/cash it covers).
    -- Small JSON object, never amounts or merchants.
    scope               jsonb,
    -- The transactions.external_id of the expense this check-in came from, when
    -- there is one. Plain text on purpose: the transaction can sync later, or
    -- never (a no-spend has none), and must never be blocked by this table.
    linked_operation_id text        CHECK (linked_operation_id IS NULL OR char_length(linked_operation_id) BETWEEN 1 AND 120),
    captured_at         timestamptz NOT NULL,
    -- Reversal by the person (undo). Monotone: once set it is never cleared.
    undone_at           timestamptz,
    -- Spending for no_spend_date arrived later. The day KEEPS its honest credit;
    -- only the zero-spend claim stops being valid. Monotone like undone_at.
    superseded_at       timestamptz,
    created_at          timestamptz NOT NULL DEFAULT now(),

    CONSTRAINT catchup_checkins_owner_op_key UNIQUE (user_id, operation_id),
    -- no_spend carries a date + scope; nothing else may.
    CONSTRAINT catchup_checkins_no_spend_shape CHECK (
        (kind = 'no_spend' AND no_spend_date IS NOT NULL AND scope IS NOT NULL)
        OR (kind <> 'no_spend' AND no_spend_date IS NULL AND scope IS NULL)
    ),
    CONSTRAINT catchup_checkins_scope_object CHECK (
        scope IS NULL OR (jsonb_typeof(scope) = 'object' AND octet_length(scope::text) <= 2048)
    ),
    -- A local day in any real zone is within a day of the UTC date of the
    -- instant. Blocks nonsense days; the client's clock is otherwise trusted
    -- (credit is a habit signal, not entitlement or money).
    CONSTRAINT catchup_checkins_day_near_capture CHECK (
        local_day BETWEEN ((captured_at AT TIME ZONE 'UTC')::date - 1) AND ((captured_at AT TIME ZONE 'UTC')::date + 1)
    )
);

COMMENT ON TABLE public.catchup_checkins IS
    'User-owned catch-up check-in facts (expense_save | reviewed_import | up_to_date | no_spend). Progress is derived from these rows; never a money ledger. A no_spend row creates no transaction and moves no balance. Written by the app (lib/catchUp), insert-once by (user_id, operation_id); undo = undone_at, supersession = superseded_at, never DELETE.';
COMMENT ON COLUMN public.catchup_checkins.operation_id IS
    'Client-minted idempotency key, unique per owner. Retries, offline replay and a second device all resolve to the same row.';
COMMENT ON COLUMN public.catchup_checkins.local_day IS
    'Captured local calendar day (in time_zone). Earns at most one day of credit however many rows share it.';
COMMENT ON COLUMN public.catchup_checkins.no_spend_date IS
    'no_spend only: the single date declared as no spending across the accounts/cash in scope. Null otherwise.';
COMMENT ON COLUMN public.catchup_checkins.superseded_at IS
    'Set when real spending for no_spend_date arrived later. Keeps the day''s credit; ends only the zero-spend claim.';

-- Hot paths: "this person's recent days" and "which no-spend claim covers date D".
CREATE INDEX IF NOT EXISTS catchup_checkins_user_day_idx
    ON public.catchup_checkins (user_id, local_day DESC);
CREATE INDEX IF NOT EXISTS catchup_checkins_user_no_spend_idx
    ON public.catchup_checkins (user_id, no_spend_date)
    WHERE kind = 'no_spend';

-- ── Row level security ─────────────────────────────────────────────────────
ALTER TABLE public.catchup_checkins ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS catchup_checkins_select_own ON public.catchup_checkins;
CREATE POLICY catchup_checkins_select_own ON public.catchup_checkins
    FOR SELECT TO authenticated
    USING (user_id = auth.uid());

-- A new fact is born live: never already undone or superseded.
DROP POLICY IF EXISTS catchup_checkins_insert_own ON public.catchup_checkins;
CREATE POLICY catchup_checkins_insert_own ON public.catchup_checkins
    FOR INSERT TO authenticated
    WITH CHECK (user_id = auth.uid() AND undone_at IS NULL AND superseded_at IS NULL);

-- The owner may only touch their own rows; WHICH columns is the grant below.
DROP POLICY IF EXISTS catchup_checkins_update_own ON public.catchup_checkins;
CREATE POLICY catchup_checkins_update_own ON public.catchup_checkins
    FOR UPDATE TO authenticated
    USING (user_id = auth.uid())
    WITH CHECK (user_id = auth.uid());

-- No DELETE policy: with RLS on and no policy, deletes match nothing; the
-- REVOKE below also removes the privilege.

-- ── Grants (column-level, like atlas_checkins / profiles) ──────────────────
-- Supabase's default privileges hand anon and authenticated everything on a new
-- public table, so strip it first and grant back exactly what the client does.
REVOKE ALL ON public.catchup_checkins FROM PUBLIC;
REVOKE ALL ON public.catchup_checkins FROM anon;
REVOKE ALL ON public.catchup_checkins FROM authenticated;

GRANT SELECT ON public.catchup_checkins TO authenticated;
-- id, created_at, undone_at, superseded_at are deliberately NOT insertable.
GRANT INSERT (user_id, operation_id, kind, local_day, time_zone, no_spend_date, scope, linked_operation_id, captured_at)
    ON public.catchup_checkins TO authenticated;
-- Only these two columns can ever change, and only on the caller's own rows.
GRANT UPDATE (undone_at, superseded_at) ON public.catchup_checkins TO authenticated;
-- service_role keeps full access (RLS bypass) for support and analytics jobs.
GRANT ALL ON public.catchup_checkins TO service_role;

-- ── Monotone state ─────────────────────────────────────────────────────────
-- Undo / supersede are idempotent and cannot be reversed by a replayed or
-- crafted write: once undone_at / superseded_at is set it stays as first set.
CREATE OR REPLACE FUNCTION public.catchup_checkins_keep_state()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
    NEW.undone_at := COALESCE(OLD.undone_at, NEW.undone_at);
    NEW.superseded_at := COALESCE(OLD.superseded_at, NEW.superseded_at);
    RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.catchup_checkins_keep_state() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS catchup_checkins_keep_state ON public.catchup_checkins;
CREATE TRIGGER catchup_checkins_keep_state
    BEFORE UPDATE ON public.catchup_checkins
    FOR EACH ROW EXECUTE FUNCTION public.catchup_checkins_keep_state();
