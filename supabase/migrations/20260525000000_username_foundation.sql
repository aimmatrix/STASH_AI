-- ============================================================================
-- Username foundation
-- ============================================================================
-- Converts the pre-existing profiles.username TEXT column into a citext UNIQUE
-- column with a format CHECK constraint, adds the cooldown anchor column, and
-- ships two SECURITY DEFINER RPCs that own all username validation. The
-- onboarding gate (client-side) and the Profile-screen change sheet both call
-- the same RPCs — the database is the source of truth.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS citext;

-- Defensive backfill: NULL out anything that won't survive the new CHECK.
UPDATE profiles
   SET username = NULL
 WHERE username IS NOT NULL
   AND username !~ '^[A-Za-z0-9_]{3,20}$';

-- Change column type to citext. citext gives us case-insensitive UNIQUE for
-- free without forcing the application to lowercase before every lookup.
ALTER TABLE profiles
    ALTER COLUMN username TYPE CITEXT USING username::citext;

-- Add the format CHECK. NULL values pass trivially (the column has no NOT NULL constraint).
-- Use DO block so it is idempotent (constraint may already exist from a prior partial run).
DO $$ BEGIN
    ALTER TABLE profiles
        ADD CONSTRAINT profiles_username_format CHECK (
            username IS NULL OR username ~ '^[A-Za-z0-9_]{3,20}$'
        );
EXCEPTION WHEN duplicate_object THEN
    NULL; -- already exists, nothing to do
END $$;

-- Add UNIQUE (case-insensitive because the column is citext).
-- Use a partial unique index so multiple users with NULL usernames don't
-- collide (regular UNIQUE on Postgres already allows multiple NULLs, but the
-- partial index makes the intent explicit and stays compatible with future
-- soft-deletion patterns where username could be set back to NULL).
CREATE UNIQUE INDEX IF NOT EXISTS profiles_username_unique
    ON profiles (username)
    WHERE username IS NOT NULL;

ALTER TABLE profiles
    ADD COLUMN IF NOT EXISTS username_last_changed_at TIMESTAMPTZ;

COMMENT ON COLUMN profiles.username IS
    'Public handle. citext for case-insensitive UNIQUE. NULL until the user passes the onboarding gate.';
COMMENT ON COLUMN profiles.username_last_changed_at IS
    'Timestamp of the most recent username CHANGE (not initial set). NULL until first change. Anchors the 7-day cooldown.';

-- Reserved-name guard.
CREATE TABLE IF NOT EXISTS username_reserved (
    name CITEXT PRIMARY KEY
);
INSERT INTO username_reserved (name) VALUES
    ('admin'), ('administrator'), ('support'), ('help'),
    ('stash'), ('stashai'), ('stash_ai'), ('system'),
    ('abuse'), ('billing'), ('root'), ('null'),
    ('undefined'), ('anonymous'), ('mod'), ('moderator'),
    ('api'), ('www')
ON CONFLICT DO NOTHING;

ALTER TABLE username_reserved ENABLE ROW LEVEL SECURITY;
-- No SELECT/INSERT/UPDATE/DELETE policies declared on purpose.
-- The lookup is only consumed by SECURITY DEFINER RPCs, which bypass RLS.

-- ============================================================================
-- check_username_available — pure read, used for the live keystroke check
-- ============================================================================

CREATE OR REPLACE FUNCTION check_username_available(p_username TEXT)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_caller UUID := auth.uid();
    v_clean TEXT := trim(coalesce(p_username, ''));
BEGIN
    IF v_caller IS NULL THEN
        RETURN jsonb_build_object('available', false, 'reason', 'unauthenticated');
    END IF;

    IF v_clean !~ '^[A-Za-z0-9_]{3,20}$' THEN
        RETURN jsonb_build_object('available', false, 'reason', 'invalid');
    END IF;

    IF EXISTS (SELECT 1 FROM username_reserved WHERE name = v_clean::citext) THEN
        RETURN jsonb_build_object('available', false, 'reason', 'reserved');
    END IF;

    IF EXISTS (
        SELECT 1 FROM profiles
         WHERE username = v_clean::citext
           AND id <> v_caller
    ) THEN
        RETURN jsonb_build_object('available', false, 'reason', 'taken');
    END IF;

    RETURN jsonb_build_object('available', true);
END;
$$;

COMMENT ON FUNCTION check_username_available(TEXT) IS
    'Live availability check for the username form. Returns { available, reason? } where reason is one of unauthenticated|invalid|reserved|taken.';

GRANT EXECUTE ON FUNCTION check_username_available(TEXT) TO authenticated;

-- ============================================================================
-- set_username — validates + writes. Owns the cooldown rule.
-- ============================================================================

CREATE OR REPLACE FUNCTION set_username(p_username TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_caller UUID := auth.uid();
    v_clean TEXT := trim(coalesce(p_username, ''));
    v_existing TEXT;
    v_last_changed TIMESTAMPTZ;
    v_retry_after TIMESTAMPTZ;
BEGIN
    IF v_caller IS NULL THEN
        RETURN jsonb_build_object('ok', false, 'code', 'unauthenticated', 'message', 'Sign in first.');
    END IF;

    IF v_clean !~ '^[A-Za-z0-9_]{3,20}$' THEN
        RETURN jsonb_build_object('ok', false, 'code', 'invalid', 'message', 'Use 3–20 letters, numbers, or underscores.');
    END IF;

    IF EXISTS (SELECT 1 FROM username_reserved WHERE name = v_clean::citext) THEN
        RETURN jsonb_build_object('ok', false, 'code', 'reserved', 'message', 'That name is reserved — pick another.');
    END IF;

    SELECT username, username_last_changed_at
      INTO v_existing, v_last_changed
      FROM profiles
     WHERE id = v_caller
     FOR UPDATE;

    -- Defensive: if the caller has no profiles row (orphaned auth user), fail
    -- loudly rather than silently no-op.
    IF NOT FOUND THEN
        RETURN jsonb_build_object('ok', false, 'code', 'unauthenticated', 'message', 'Profile not found.');
    END IF;

    -- No-op: setting the same name should always succeed without burning the
    -- cooldown window. Case-insensitive compare via citext.
    IF v_existing IS NOT NULL AND v_existing::citext = v_clean::citext THEN
        RETURN jsonb_build_object('ok', true);
    END IF;

    -- Cooldown only applies after the FIRST change. v_last_changed IS NULL
    -- means the user has never changed (either no username yet, or set once
    -- in onboarding and never changed since) — both of those are free.
    IF v_last_changed IS NOT NULL AND v_last_changed + interval '7 days' > now() THEN
        v_retry_after := v_last_changed + interval '7 days';
        RETURN jsonb_build_object(
            'ok', false,
            'code', 'cooldown',
            'message', 'You can change your username again on ' || to_char(v_retry_after, 'Mon DD, YYYY') || '.',
            'retry_after', v_retry_after
        );
    END IF;

    BEGIN
        UPDATE profiles
           SET username = v_clean::citext,
               -- Stamp ONLY on a true change. Initial set (v_existing IS NULL)
               -- leaves last_changed NULL so the user gets one free change
               -- immediately after onboarding.
               username_last_changed_at = CASE WHEN v_existing IS NULL THEN username_last_changed_at ELSE now() END
         WHERE id = v_caller;
    EXCEPTION WHEN unique_violation THEN
        RETURN jsonb_build_object('ok', false, 'code', 'taken', 'message', 'Already taken — try another.');
    END;

    RETURN jsonb_build_object('ok', true);
END;
$$;

COMMENT ON FUNCTION set_username(TEXT) IS
    'Validates and sets the caller''s username. Enforces format, reserved-name list, uniqueness, and the 7-day cooldown rule (first change after onboarding is free).';

GRANT EXECUTE ON FUNCTION set_username(TEXT) TO authenticated;
