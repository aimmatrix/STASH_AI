# Username Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add unique, format-validated usernames to every Stash AI account with a non-dismissable onboarding gate, a 7-day change cooldown, and a live availability check with collision suggestions.

**Architecture:** Server-side truth lives in two SECURITY DEFINER Postgres RPCs (`check_username_available`, `set_username`) that enforce format, reserved-names, uniqueness, and cooldown. A thin pure-function library (`lib/username.ts`) wraps the RPCs and owns format validation + suggestion generation so it's trivially testable. A single `<UsernameGate />` component mounted in `app/_layout.tsx` blocks the app with a fullScreen Modal whenever the signed-in user's profile has `username IS NULL`. The Profile screen's existing primitive username UI is replaced with a half-sheet that reuses the same form component but adds cooldown handling.

**Tech Stack:** Postgres (citext extension), Supabase RPCs, React Native + Expo Router, AuthContext (existing), Jest for unit tests.

**Pre-existing state to be aware of:**
- `profiles.username` already exists as plain `TEXT NULL`, unconstrained. The migration converts it to `CITEXT UNIQUE` with a CHECK constraint.
- `app/(tabs)/profile.tsx` already has a primitive Username section (lines 718–764) that writes directly to the column without validation. Task 8 deletes it and replaces it with the new flow.
- `context/AuthContext.tsx` does not expose `username` on its current shape. Task 5 adds it.

---

## File map

| Path | Action | Responsibility |
|---|---|---|
| `supabase/migrations/20260525000000_username_foundation.sql` | create | Upgrade `profiles.username` to citext+unique, add `username_last_changed_at`, add `username_reserved` table, define `check_username_available` and `set_username` RPCs |
| `lib/username.ts` | create | Pure validation, suggestion generator, RPC wrappers |
| `__tests__/username.test.ts` | create | Unit tests for format + suggestions + RPC-wrapper branch behavior (with mocked supabase) |
| `context/AuthContext.tsx` | edit | Track `username` on the in-memory profile and expose a `refreshProfile()` method |
| `components/UsernameGate.tsx` | create | Fullscreen non-dismissable Modal for first-set; reused as the form body for the Profile-screen change sheet |
| `components/ChangeUsernameSheet.tsx` | create | Half-sheet wrapper that hosts the form component in change mode with cooldown handling |
| `app/_layout.tsx` | edit | Mount `<UsernameGate />` once after the AuthContext provider |
| `app/(tabs)/profile.tsx` | edit | Delete the existing primitive Username section. Add a "Username" tap-row above display-name that opens `ChangeUsernameSheet` |

---

## Task 1: Migration — upgrade schema and add RPCs

**Files:**
- Create: `supabase/migrations/20260525000000_username_foundation.sql`

The pre-existing `profiles.username TEXT` column has zero rows that violate the new format constraint in production, BUT during local testing we may have set values that do. The migration handles this defensively by NULL-ing any row whose value doesn't pass the regex BEFORE adding the constraint.

- [ ] **Step 1: Write the migration file**

```sql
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

-- Add the format CHECK. nullable rows (column is NOT NULL-free) pass trivially.
ALTER TABLE profiles
    ADD CONSTRAINT profiles_username_format CHECK (
        username IS NULL OR username ~ '^[A-Za-z0-9_]{3,20}$'
    );

-- Add UNIQUE (case-insensitive because the column is citext).
-- Use a partial unique index so multiple users with NULL usernames don't
-- collide (regular UNIQUE on Postgres allows multiple NULLs anyway, but this
-- index is explicit and lets us add WHERE username IS NOT NULL later if we
-- want to e.g. allow soft-deletion).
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

    -- No-op if the user is "changing" to the same name (case-insensitive).
    IF v_existing IS NOT NULL AND v_existing::citext = v_clean::citext THEN
        RETURN jsonb_build_object('ok', true);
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
```

- [ ] **Step 2: Apply the migration via Supabase MCP**

Use the `mcp__8cc36abe-e87d-42dc-a942-ddc4e3db3cd1__apply_migration` tool with:
- `project_id`: `inilmwnucqhxdnznlidt`
- `name`: `username_foundation`
- `query`: the SQL from step 1

Expected: `{"success":true}`

- [ ] **Step 3: Smoke-test the constraint and RPCs via SQL**

Use the `mcp__8cc36abe-e87d-42dc-a942-ddc4e3db3cd1__execute_sql` tool to run:

```sql
-- Constraint rejects bad format
DO $$ BEGIN
    BEGIN
        UPDATE profiles SET username = 'ab' WHERE id = (SELECT id FROM profiles LIMIT 1);
        RAISE EXCEPTION 'CHECK constraint failed to reject "ab"';
    EXCEPTION WHEN check_violation THEN
        -- expected
    END;
END $$;

-- Reserved-name guard
SELECT check_username_available('admin') AS should_be_reserved;

-- Invalid format
SELECT check_username_available('ab') AS should_be_invalid;

-- Cleanup: leave no stray test rows
SELECT 1;
```

Expected: the first DO block runs without raising (anonymous block swallows the check_violation), the second returns `{"available": false, "reason": "reserved"}`, third returns `{"available": false, "reason": "invalid"}`.

- [ ] **Step 4: Commit**

```bash
git add supabase/migrations/20260525000000_username_foundation.sql
git commit -m "feat(usernames): schema + RPCs (citext, format check, 7-day cooldown)"
```

---

## Task 2: Pure format validator + unit tests

**Files:**
- Create: `lib/username.ts` (just the validator + types — other functions land in later tasks)
- Create: `__tests__/username.test.ts`

- [ ] **Step 1: Write the failing test for `validateUsernameFormat`**

```typescript
// __tests__/username.test.ts
import { validateUsernameFormat } from '../lib/username';

describe('validateUsernameFormat', () => {
    test('accepts 3-char alphanumeric', () => {
        expect(validateUsernameFormat('abc')).toEqual({ ok: true });
    });
    test('accepts 20-char alphanumeric', () => {
        expect(validateUsernameFormat('a'.repeat(20))).toEqual({ ok: true });
    });
    test('accepts underscores', () => {
        expect(validateUsernameFormat('jane_doe_42')).toEqual({ ok: true });
    });
    test('accepts leading underscore', () => {
        expect(validateUsernameFormat('_user')).toEqual({ ok: true });
    });
    test('accepts all-digits', () => {
        expect(validateUsernameFormat('12345')).toEqual({ ok: true });
    });
    test('rejects 2 chars as too_short', () => {
        expect(validateUsernameFormat('ab')).toEqual({ ok: false, reason: 'too_short' });
    });
    test('rejects empty as too_short', () => {
        expect(validateUsernameFormat('')).toEqual({ ok: false, reason: 'too_short' });
    });
    test('rejects 21 chars as too_long', () => {
        expect(validateUsernameFormat('a'.repeat(21))).toEqual({ ok: false, reason: 'too_long' });
    });
    test('rejects spaces as bad_chars', () => {
        expect(validateUsernameFormat('jane doe')).toEqual({ ok: false, reason: 'bad_chars' });
    });
    test('rejects dots as bad_chars', () => {
        expect(validateUsernameFormat('jane.doe')).toEqual({ ok: false, reason: 'bad_chars' });
    });
    test('rejects hyphens as bad_chars', () => {
        expect(validateUsernameFormat('jane-doe')).toEqual({ ok: false, reason: 'bad_chars' });
    });
    test('rejects @ as bad_chars', () => {
        expect(validateUsernameFormat('@jane')).toEqual({ ok: false, reason: 'bad_chars' });
    });
    test('trims whitespace before validating', () => {
        expect(validateUsernameFormat('  jane  ')).toEqual({ ok: true });
    });
});
```

- [ ] **Step 2: Run test, verify it fails**

```bash
npx jest __tests__/username.test.ts
```

Expected: FAIL with "Cannot find module '../lib/username'"

- [ ] **Step 3: Implement `lib/username.ts` minimal**

```typescript
// lib/username.ts
//
// Username validation, availability checking, suggestion generation, and the
// set-username writer. Pure functions live up top; Supabase-backed wrappers
// land below. Server is the source of truth for format, reserved names,
// uniqueness, and cooldown — these client-side helpers are UX polish only.

export type FormatError = 'too_short' | 'too_long' | 'bad_chars';

export type FormatResult =
    | { ok: true }
    | { ok: false; reason: FormatError };

const USERNAME_FORMAT_RE = /^[A-Za-z0-9_]{3,20}$/;

export function validateUsernameFormat(input: string): FormatResult {
    const trimmed = input.trim();
    if (trimmed.length < 3) return { ok: false, reason: 'too_short' };
    if (trimmed.length > 20) return { ok: false, reason: 'too_long' };
    if (!USERNAME_FORMAT_RE.test(trimmed)) return { ok: false, reason: 'bad_chars' };
    return { ok: true };
}
```

- [ ] **Step 4: Run tests, verify they pass**

```bash
npx jest __tests__/username.test.ts
```

Expected: 13 passing.

- [ ] **Step 5: Commit**

```bash
git add lib/username.ts __tests__/username.test.ts
git commit -m "feat(usernames): format validator + unit tests"
```

---

## Task 3: Suggestion generator

**Files:**
- Modify: `lib/username.ts` (append `suggestUsernames`)
- Modify: `__tests__/username.test.ts` (append tests)

- [ ] **Step 1: Write the failing tests**

Append to `__tests__/username.test.ts`:

```typescript
import { suggestUsernames } from '../lib/username';

describe('suggestUsernames', () => {
    test('returns 3 suggestions for a typical name', () => {
        const out = suggestUsernames('john', 'abc-uuid');
        expect(out).toHaveLength(3);
    });
    test('all suggestions pass the format regex', () => {
        const out = suggestUsernames('jane', 'abc-uuid');
        for (const s of out) {
            expect(s).toMatch(/^[A-Za-z0-9_]{3,20}$/);
        }
    });
    test('is deterministic for the same user id', () => {
        const a = suggestUsernames('john', 'fixed-user-id');
        const b = suggestUsernames('john', 'fixed-user-id');
        expect(a).toEqual(b);
    });
    test('produces different suggestions per user id', () => {
        const a = suggestUsernames('john', 'user-1');
        const b = suggestUsernames('john', 'user-2');
        // At least one suggestion must differ (the id-anchored one).
        expect(a).not.toEqual(b);
    });
    test('appends 2-digit number derived from user id as first suggestion', () => {
        const [first] = suggestUsernames('john', 'fixed-user-id');
        expect(first).toMatch(/^john_\d{2}$/);
    });
    test('appends current year as second suggestion', () => {
        const [, second] = suggestUsernames('john', 'any');
        const year = new Date().getFullYear();
        expect(second).toBe(`john_${year}`);
    });
    test('vowel-to-digit swap as third suggestion when a swappable vowel exists', () => {
        const [, , third] = suggestUsernames('john', 'any');
        // 'o' -> '0'
        expect(third).toBe('j0hn');
    });
    test('falls back to underscore-suffix when no swappable vowel', () => {
        const [, , third] = suggestUsernames('xyz', 'any');
        // no vowels — falls back to '<base>_x'
        expect(third).toBe('xyz_x');
    });
    test('truncates over-long base before suffixing', () => {
        const longBase = 'a'.repeat(20);
        const out = suggestUsernames(longBase, 'fixed-user-id');
        for (const s of out) {
            expect(s.length).toBeLessThanOrEqual(20);
        }
    });
});
```

- [ ] **Step 2: Run tests, verify they fail**

```bash
npx jest __tests__/username.test.ts
```

Expected: 9 new tests fail with "suggestUsernames is not a function".

- [ ] **Step 3: Implement `suggestUsernames`**

Append to `lib/username.ts`:

```typescript
function hashToTwoDigits(seed: string): string {
    // Stable, non-cryptographic 8-bit hash → 2-digit decimal.
    let h = 0;
    for (let i = 0; i < seed.length; i++) {
        h = ((h * 31) + seed.charCodeAt(i)) & 0xff;
    }
    return String(h % 100).padStart(2, '0');
}

const VOWEL_SWAP: Record<string, string> = { a: '4', e: '3', i: '1', o: '0' };

/**
 * Generates 3 deterministic suggestion candidates for a desired username.
 * Caller is responsible for calling checkUsernameAvailable on each.
 *
 * Strategy:
 *  1. `<base>_<NN>` where NN is hashed from userId (stable per user).
 *  2. `<base>_<year>` using the current year.
 *  3. Vowel→digit swap (first swappable vowel only). If no swappable vowel,
 *     falls back to `<base>_x`.
 *
 * Each suggestion is truncated to fit the 20-char max.
 */
export function suggestUsernames(desired: string, userId: string): string[] {
    const base = desired.trim().toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 20);
    const truncatedBase = base.slice(0, 16); // leave room for "_NN" or "_YYYY"

    const s1 = `${truncatedBase.slice(0, 17)}_${hashToTwoDigits(userId)}`;
    const s2 = `${truncatedBase.slice(0, 15)}_${new Date().getFullYear()}`;

    let s3: string;
    let swapped = base;
    let didSwap = false;
    for (let i = 0; i < base.length && !didSwap; i++) {
        const swap = VOWEL_SWAP[base[i]];
        if (swap) {
            swapped = base.slice(0, i) + swap + base.slice(i + 1);
            didSwap = true;
        }
    }
    if (didSwap) {
        s3 = swapped.slice(0, 20);
    } else {
        s3 = `${truncatedBase.slice(0, 18)}_x`;
    }

    return [s1.slice(0, 20), s2.slice(0, 20), s3.slice(0, 20)];
}
```

- [ ] **Step 4: Run tests, verify they pass**

```bash
npx jest __tests__/username.test.ts
```

Expected: 22 passing total.

- [ ] **Step 5: Commit**

```bash
git add lib/username.ts __tests__/username.test.ts
git commit -m "feat(usernames): suggestion generator with deterministic, format-safe output"
```

---

## Task 4: RPC wrappers (checkUsernameAvailable + setUsername)

**Files:**
- Modify: `lib/username.ts` (append two async wrappers)
- Modify: `__tests__/username.test.ts` (append tests with mocked supabase)

Tests use a manual mock of `../lib/supabase` so they run offline. The wrappers must call `supabase.rpc(name, params)` and map the JSONB response into the strict TS types.

- [ ] **Step 1: Write the failing tests**

Append to `__tests__/username.test.ts`:

```typescript
import { checkUsernameAvailable, setUsername } from '../lib/username';
import { supabase } from '../lib/supabase';

jest.mock('../lib/supabase', () => ({
    supabase: {
        rpc: jest.fn(),
    },
}));

const rpc = supabase.rpc as jest.Mock;

beforeEach(() => {
    rpc.mockReset();
});

describe('checkUsernameAvailable', () => {
    test('returns available:true when server says so', async () => {
        rpc.mockResolvedValueOnce({ data: { available: true }, error: null });
        const res = await checkUsernameAvailable('jane');
        expect(rpc).toHaveBeenCalledWith('check_username_available', { p_username: 'jane' });
        expect(res).toEqual({ available: true });
    });
    test('maps taken response', async () => {
        rpc.mockResolvedValueOnce({ data: { available: false, reason: 'taken' }, error: null });
        const res = await checkUsernameAvailable('jane');
        expect(res).toEqual({ available: false, reason: 'taken' });
    });
    test('maps reserved response', async () => {
        rpc.mockResolvedValueOnce({ data: { available: false, reason: 'reserved' }, error: null });
        expect(await checkUsernameAvailable('admin')).toEqual({ available: false, reason: 'reserved' });
    });
    test('maps invalid response', async () => {
        rpc.mockResolvedValueOnce({ data: { available: false, reason: 'invalid' }, error: null });
        expect(await checkUsernameAvailable('ab')).toEqual({ available: false, reason: 'invalid' });
    });
    test('returns network_error on rpc error', async () => {
        rpc.mockResolvedValueOnce({ data: null, error: { message: 'boom' } });
        expect(await checkUsernameAvailable('jane')).toEqual({ available: false, reason: 'network_error' });
    });
    test('returns network_error on thrown rejection', async () => {
        rpc.mockRejectedValueOnce(new Error('offline'));
        expect(await checkUsernameAvailable('jane')).toEqual({ available: false, reason: 'network_error' });
    });
});

describe('setUsername', () => {
    test('returns ok:true on success', async () => {
        rpc.mockResolvedValueOnce({ data: { ok: true }, error: null });
        const res = await setUsername('jane');
        expect(rpc).toHaveBeenCalledWith('set_username', { p_username: 'jane' });
        expect(res).toEqual({ ok: true });
    });
    test('maps cooldown response with retry_after', async () => {
        rpc.mockResolvedValueOnce({
            data: { ok: false, code: 'cooldown', message: 'Try later.', retry_after: '2026-05-21T00:00:00Z' },
            error: null,
        });
        const res = await setUsername('jane');
        expect(res).toEqual({
            ok: false,
            code: 'cooldown',
            message: 'Try later.',
            retry_after: '2026-05-21T00:00:00Z',
        });
    });
    test('maps taken / invalid / reserved / unauthenticated codes', async () => {
        for (const code of ['taken', 'invalid', 'reserved', 'unauthenticated'] as const) {
            rpc.mockResolvedValueOnce({ data: { ok: false, code, message: code }, error: null });
            const res = await setUsername('jane');
            expect(res).toMatchObject({ ok: false, code });
        }
    });
    test('returns network_error on rpc error', async () => {
        rpc.mockResolvedValueOnce({ data: null, error: { message: 'boom' } });
        expect(await setUsername('jane')).toMatchObject({ ok: false, code: 'network_error' });
    });
});
```

- [ ] **Step 2: Run tests, verify they fail**

```bash
npx jest __tests__/username.test.ts
```

Expected: New tests fail with "checkUsernameAvailable is not a function" / "setUsername is not a function".

- [ ] **Step 3: Implement the wrappers**

Append to `lib/username.ts`:

```typescript
import { supabase } from './supabase';

export type AvailabilityReason = 'invalid' | 'reserved' | 'taken' | 'unauthenticated' | 'network_error';

export type AvailabilityResult =
    | { available: true }
    | { available: false; reason: AvailabilityReason };

export async function checkUsernameAvailable(input: string): Promise<AvailabilityResult> {
    try {
        const { data, error } = await supabase.rpc('check_username_available', { p_username: input });
        if (error || !data) return { available: false, reason: 'network_error' };
        if (data.available === true) return { available: true };
        return { available: false, reason: (data.reason ?? 'network_error') as AvailabilityReason };
    } catch {
        return { available: false, reason: 'network_error' };
    }
}

export type SetUsernameCode = 'invalid' | 'reserved' | 'taken' | 'cooldown' | 'unauthenticated' | 'network_error';

export type SetUsernameResult =
    | { ok: true }
    | {
        ok: false;
        code: SetUsernameCode;
        message?: string;
        retry_after?: string;
    };

export async function setUsername(input: string): Promise<SetUsernameResult> {
    try {
        const { data, error } = await supabase.rpc('set_username', { p_username: input });
        if (error || !data) {
            return { ok: false, code: 'network_error', message: error?.message ?? 'Network error' };
        }
        if (data.ok === true) return { ok: true };
        return {
            ok: false,
            code: (data.code ?? 'network_error') as SetUsernameCode,
            message: data.message,
            retry_after: data.retry_after,
        };
    } catch (err) {
        return { ok: false, code: 'network_error', message: err instanceof Error ? err.message : 'Network error' };
    }
}
```

- [ ] **Step 4: Run tests, verify they pass**

```bash
npx jest __tests__/username.test.ts
```

Expected: all tests in the file pass.

- [ ] **Step 5: Commit**

```bash
git add lib/username.ts __tests__/username.test.ts
git commit -m "feat(usernames): RPC wrappers for check_available + set_username"
```

---

## Task 5: AuthContext — expose username + refreshProfile

**Files:**
- Modify: `context/AuthContext.tsx`

AuthContext currently fetches `has_completed_onboarding` from `profiles` after sign-in. We need to also fetch `username` and expose it, and add a `refreshProfile()` method that the gate / change sheet can call after `setUsername` succeeds.

- [ ] **Step 1: Read the existing profile-fetch path**

Inspect `context/AuthContext.tsx` for the spot where `has_completed_onboarding` is loaded from `profiles` (search for `profiles` and `has_completed_onboarding`). The new fetch must select `username` too in the same call, and the result must be stored in state.

- [ ] **Step 2: Extend the context type**

Add to `AuthContextType`:

```typescript
type AuthContextType = {
    // ...existing fields...
    username: string | null;
    refreshProfile: () => Promise<void>;
};
```

- [ ] **Step 3: Add state + the loader update**

Inside `AuthProvider`:

```typescript
const [username, setUsername] = useState<string | null>(null);

const loadProfile = useCallback(async (userId: string) => {
    const { data } = await supabase
        .from('profiles')
        .select('has_completed_onboarding, username')
        .eq('id', userId)
        .single();
    setHasCompletedOnboarding(!!data?.has_completed_onboarding);
    setUsername(data?.username ?? null);
}, []);

const refreshProfile = useCallback(async () => {
    if (!user?.id) return;
    await loadProfile(user.id);
}, [user?.id, loadProfile]);
```

Replace the existing inline profile fetch in the sign-in/session-restore path with `loadProfile(userId)`.

On sign-out, also `setUsername(null)`.

- [ ] **Step 4: Pass `username` and `refreshProfile` through the provider value**

```typescript
return (
    <AuthContext.Provider value={{
        // ...existing fields...
        username,
        refreshProfile,
    }}>
        {children}
    </AuthContext.Provider>
);
```

- [ ] **Step 5: TypeScript check**

```bash
npx tsc --noEmit --skipLibCheck
```

Expected: exits 0.

- [ ] **Step 6: Run the full test suite**

```bash
npx jest --silent
```

Expected: 244 + 22 (username) passing.

- [ ] **Step 7: Commit**

```bash
git add context/AuthContext.tsx
git commit -m "feat(auth): expose username + refreshProfile on AuthContext"
```

---

## Task 6: UsernameGate component (the form body)

**Files:**
- Create: `components/UsernameGate.tsx`

This component renders the actual form (input, status row, suggestion chips, Continue button, Sign-out link). It does NOT decide when to mount — that's the next task's job in `app/_layout.tsx`. Mode is parameterized so the same component is reused in change mode (Task 8) without duplication.

- [ ] **Step 1: Create the component file**

```typescript
// components/UsernameGate.tsx
//
// Username form used in two surfaces:
//   - mode='onboarding': mounted full-screen behind a non-dismissable Modal
//     by the app-level mounting in app/_layout.tsx.
//   - mode='change':     mounted inside a half-sheet by ChangeUsernameSheet
//     when the user taps Username on the Profile screen.
//
// The component itself has no Modal wrapper — it's just the form. Mounting is
// the caller's responsibility.

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useAuth } from '../context/AuthContext';
import {
    checkUsernameAvailable,
    setUsername as setUsernameRpc,
    suggestUsernames,
    validateUsernameFormat,
    type AvailabilityResult,
    type FormatResult,
} from '../lib/username';

type Status =
    | { kind: 'empty' }
    | { kind: 'invalid'; reason: 'too_short' | 'too_long' | 'bad_chars' }
    | { kind: 'checking' }
    | { kind: 'available' }
    | { kind: 'taken'; suggestions: string[] }
    | { kind: 'reserved' }
    | { kind: 'network_error' };

const FORMAT_MESSAGES: Record<'too_short' | 'too_long' | 'bad_chars', string> = {
    too_short: 'Too short — needs 3+ characters',
    too_long: 'Too long — keep it under 20',
    bad_chars: 'Only letters, numbers, and underscores',
};

interface Props {
    mode: 'onboarding' | 'change';
    onSuccess?: () => void;
    onCancel?: () => void;
    onSignOut?: () => void;
}

export function UsernameForm({ mode, onSuccess, onCancel, onSignOut }: Props) {
    const { user, refreshProfile } = useAuth();
    const [value, setValue] = useState('');
    const [status, setStatus] = useState<Status>({ kind: 'empty' });
    const [submitting, setSubmitting] = useState(false);
    const requestToken = useRef(0);

    // Live validate + debounce-check
    useEffect(() => {
        const trimmed = value.trim();
        if (!trimmed) {
            setStatus({ kind: 'empty' });
            return;
        }
        const formatRes: FormatResult = validateUsernameFormat(trimmed);
        if (!formatRes.ok) {
            setStatus({ kind: 'invalid', reason: formatRes.reason });
            return;
        }
        setStatus({ kind: 'checking' });
        const token = ++requestToken.current;
        const timer = setTimeout(async () => {
            const res: AvailabilityResult = await checkUsernameAvailable(trimmed);
            if (token !== requestToken.current) return; // stale
            if (res.available) {
                setStatus({ kind: 'available' });
            } else if (res.reason === 'taken') {
                const ideas = suggestUsernames(trimmed, user?.id ?? 'anon');
                setStatus({ kind: 'taken', suggestions: ideas });
            } else if (res.reason === 'reserved') {
                setStatus({ kind: 'reserved' });
            } else if (res.reason === 'invalid') {
                // Server's stricter than client (unlikely but possible). Treat as bad_chars.
                setStatus({ kind: 'invalid', reason: 'bad_chars' });
            } else {
                setStatus({ kind: 'network_error' });
            }
        }, 400);
        return () => clearTimeout(timer);
    }, [value, user?.id]);

    const canSubmit = status.kind === 'available' && !submitting;

    const handleSubmit = useCallback(async () => {
        const trimmed = value.trim();
        if (!trimmed) return;
        setSubmitting(true);
        const res = await setUsernameRpc(trimmed);
        setSubmitting(false);
        if (res.ok) {
            await refreshProfile();
            onSuccess?.();
            return;
        }
        if (res.code === 'taken') {
            const ideas = suggestUsernames(trimmed, user?.id ?? 'anon');
            setStatus({ kind: 'taken', suggestions: ideas });
        } else if (res.code === 'reserved') {
            setStatus({ kind: 'reserved' });
        } else if (res.code === 'invalid') {
            setStatus({ kind: 'invalid', reason: 'bad_chars' });
        } else {
            setStatus({ kind: 'network_error' });
        }
    }, [value, refreshProfile, onSuccess, user?.id]);

    const handlePickSuggestion = useCallback((s: string) => setValue(s), []);

    return (
        <View style={styles.container}>
            <Text style={styles.heading}>{mode === 'onboarding' ? 'Pick a username' : 'Change username'}</Text>
            <Text style={styles.subtext}>
                This is how friends will find you on Stash AI. You can change it later, but only once every 7 days.
            </Text>

            <View style={styles.inputRow}>
                <Text style={styles.prefix}>@</Text>
                <TextInput
                    value={value}
                    onChangeText={setValue}
                    autoCapitalize="none"
                    autoCorrect={false}
                    maxLength={20}
                    placeholder="yourname"
                    placeholderTextColor="#6B7280"
                    style={styles.input}
                    accessibilityLabel="Username"
                    editable={!submitting}
                />
            </View>

            <StatusRow status={status} onPickSuggestion={handlePickSuggestion} />

            <Pressable
                onPress={handleSubmit}
                disabled={!canSubmit}
                style={[styles.continueBtn, !canSubmit && styles.continueBtnDisabled]}
                accessibilityRole="button"
                accessibilityLabel={mode === 'onboarding' ? 'Continue' : 'Save username'}
            >
                {submitting ? <ActivityIndicator color="#000000" /> : (
                    <Text style={styles.continueText}>{mode === 'onboarding' ? 'Continue' : 'Save'}</Text>
                )}
            </Pressable>

            {mode === 'change' && onCancel ? (
                <Pressable onPress={onCancel} style={styles.cancelBtn} accessibilityRole="button" accessibilityLabel="Cancel">
                    <Text style={styles.cancelText}>Cancel</Text>
                </Pressable>
            ) : null}

            {mode === 'onboarding' && onSignOut ? (
                <Pressable onPress={onSignOut} style={styles.signOutBtn} accessibilityRole="button" accessibilityLabel="Sign out">
                    <Text style={styles.signOutText}>Sign out</Text>
                </Pressable>
            ) : null}
        </View>
    );
}

function StatusRow({ status, onPickSuggestion }: { status: Status; onPickSuggestion: (s: string) => void }) {
    if (status.kind === 'empty') {
        return <Text style={styles.statusMuted}>Choose something 3–20 chars</Text>;
    }
    if (status.kind === 'invalid') {
        return <Text style={styles.statusError}>{FORMAT_MESSAGES[status.reason]}</Text>;
    }
    if (status.kind === 'checking') {
        return (
            <View style={styles.statusRow}>
                <ActivityIndicator size="small" color="#9CA3AF" />
                <Text style={styles.statusMuted}>Checking…</Text>
            </View>
        );
    }
    if (status.kind === 'available') {
        return <Text style={styles.statusOk}>✓ Available</Text>;
    }
    if (status.kind === 'reserved') {
        return <Text style={styles.statusError}>That name is reserved — pick another</Text>;
    }
    if (status.kind === 'network_error') {
        return <Text style={styles.statusMuted}>Couldn't check availability — tap Save to try anyway</Text>;
    }
    // taken
    return (
        <View>
            <Text style={styles.statusError}>✗ Already taken</Text>
            <View style={styles.suggestionRow}>
                {status.suggestions.map((s) => (
                    <Pressable
                        key={s}
                        onPress={() => onPickSuggestion(s)}
                        style={styles.suggestionChip}
                        accessibilityRole="button"
                        accessibilityLabel={`Use suggestion ${s}`}
                    >
                        <Text style={styles.suggestionText}>{s}</Text>
                    </Pressable>
                ))}
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        padding: 24,
        gap: 16,
        backgroundColor: '#0A0A0A',
        flex: 1,
    },
    heading: {
        fontSize: 24,
        fontWeight: '700',
        color: '#FFFFFF',
        fontFamily: 'Inter_700Bold',
    },
    subtext: {
        fontSize: 14,
        color: '#9CA3AF',
        fontFamily: 'Inter_400Regular',
        lineHeight: 20,
    },
    inputRow: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#1F2937',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#2D3748',
        paddingHorizontal: 12,
        paddingVertical: 10,
        gap: 4,
    },
    prefix: {
        fontSize: 16,
        color: '#9CA3AF',
        fontFamily: 'Inter_500Medium',
    },
    input: {
        flex: 1,
        fontSize: 16,
        color: '#FFFFFF',
        fontFamily: 'Inter_500Medium',
    },
    statusRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    statusMuted: {
        fontSize: 13,
        color: '#9CA3AF',
        fontFamily: 'Inter_400Regular',
    },
    statusOk: {
        fontSize: 13,
        color: '#10B981',
        fontFamily: 'Inter_600SemiBold',
    },
    statusError: {
        fontSize: 13,
        color: '#EF4444',
        fontFamily: 'Inter_500Medium',
    },
    suggestionRow: {
        flexDirection: 'row',
        gap: 8,
        marginTop: 8,
        flexWrap: 'wrap',
    },
    suggestionChip: {
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: '#10B981',
        backgroundColor: 'rgba(16,185,129,0.12)',
    },
    suggestionText: {
        fontSize: 13,
        color: '#10B981',
        fontFamily: 'Inter_600SemiBold',
    },
    continueBtn: {
        backgroundColor: '#10B981',
        borderRadius: 12,
        paddingVertical: 14,
        alignItems: 'center',
        marginTop: 8,
    },
    continueBtnDisabled: {
        opacity: 0.5,
    },
    continueText: {
        fontSize: 16,
        fontWeight: '700',
        color: '#000000',
        fontFamily: 'Inter_700Bold',
    },
    cancelBtn: {
        alignItems: 'center',
        paddingVertical: 12,
    },
    cancelText: {
        fontSize: 14,
        color: '#9CA3AF',
        fontFamily: 'Inter_500Medium',
    },
    signOutBtn: {
        alignItems: 'center',
        paddingVertical: 12,
        marginTop: 'auto',
    },
    signOutText: {
        fontSize: 14,
        color: '#EF4444',
        fontFamily: 'Inter_500Medium',
    },
});
```

- [ ] **Step 2: Run TypeScript**

```bash
npx tsc --noEmit --skipLibCheck
```

Expected: exits 0.

- [ ] **Step 3: Commit**

```bash
git add components/UsernameGate.tsx
git commit -m "feat(usernames): UsernameForm component with live availability + suggestions"
```

---

## Task 7: Mount the gate Modal in `app/_layout.tsx`

**Files:**
- Modify: `app/_layout.tsx`

- [ ] **Step 1: Find the AuthProvider mount point**

Look in `app/_layout.tsx` for where `<AuthProvider>` wraps the navigator. The gate sits *inside* that provider so it can read `useAuth()`.

- [ ] **Step 2: Add the gate component inline (small wrapper)**

At the top of `app/_layout.tsx` (with other imports):

```typescript
import { Modal, View } from 'react-native';
import { useAuth } from '../context/AuthContext';
import { UsernameForm } from '../components/UsernameGate';
```

Then add a small inline wrapper near the bottom of the file (export remains the same default-export):

```typescript
function UsernameGateMount() {
    const { user, isLoading, username, signOut } = useAuth();
    if (isLoading || !user) return null;
    if (username) return null;
    return (
        <Modal
            visible
            animationType="slide"
            presentationStyle="fullScreen"
            onRequestClose={() => { /* non-dismissable */ }}
        >
            <View style={{ flex: 1, backgroundColor: '#0A0A0A' }}>
                <UsernameForm mode="onboarding" onSignOut={signOut} />
            </View>
        </Modal>
    );
}
```

- [ ] **Step 3: Render the mount inside the AuthProvider tree**

Find the JSX that the default export returns. After the `<Stack>` (or whatever the root navigator is) but still *inside* `<AuthProvider>`, add:

```jsx
<UsernameGateMount />
```

The mount is a sibling of the navigator so the navigator is still alive in the background, but the Modal covers it.

- [ ] **Step 4: TypeScript check + tests**

```bash
npx tsc --noEmit --skipLibCheck && npx jest --silent
```

Expected: both exit 0, 266 tests pass (244 + 22).

- [ ] **Step 5: Manual smoke test in preview**

Reload the preview server (it's already running). Open the dashboard. If the current preview-logged-in user has `username IS NOT NULL`, the gate doesn't appear — fine. If a different account with NULL username is opened, the fullscreen Modal appears immediately with "Pick a username". Sign-out from the gate signs out cleanly.

- [ ] **Step 6: Commit**

```bash
git add app/_layout.tsx
git commit -m "feat(usernames): mount non-dismissable gate in root layout"
```

---

## Task 8: Replace primitive Username section in Profile with ChangeUsernameSheet

**Files:**
- Create: `components/ChangeUsernameSheet.tsx`
- Modify: `app/(tabs)/profile.tsx`

The existing Username section (lines ~718–764 + the related state, save handler, and helpers at lines 133-136, 194 select, 460-490) is replaced. The new row simply shows `@username` and a chevron; tapping opens the new half-sheet.

- [ ] **Step 1: Create `components/ChangeUsernameSheet.tsx`**

```typescript
// components/ChangeUsernameSheet.tsx
//
// Half-sheet shown from the Profile screen. Hosts UsernameForm in 'change'
// mode. If the user is still inside the 7-day cooldown, renders a read-only
// summary with the unlock date instead of the form.

import React from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { UsernameForm } from './UsernameGate';

interface Props {
    visible: boolean;
    onClose: () => void;
    currentUsername: string | null;
    /** ISO string of when the cooldown ends (null = no cooldown active). */
    cooldownUnlocksAt: string | null;
}

function formatUnlockDate(iso: string): string {
    try {
        const d = new Date(iso);
        return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
    } catch {
        return iso;
    }
}

export function ChangeUsernameSheet({ visible, onClose, currentUsername, cooldownUnlocksAt }: Props) {
    const inCooldown = !!cooldownUnlocksAt && new Date(cooldownUnlocksAt).getTime() > Date.now();

    return (
        <Modal
            visible={visible}
            animationType="slide"
            presentationStyle="pageSheet"
            onRequestClose={onClose}
        >
            <View style={styles.container}>
                <View style={styles.headerRow}>
                    <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Close">
                        <Text style={styles.closeText}>Close</Text>
                    </Pressable>
                </View>

                {inCooldown ? (
                    <View style={styles.cooldownBox}>
                        <Text style={styles.heading}>Username</Text>
                        <Text style={styles.currentUsername}>@{currentUsername ?? ''}</Text>
                        <Text style={styles.cooldownText}>
                            You can change your username again on {formatUnlockDate(cooldownUnlocksAt!)}.
                        </Text>
                    </View>
                ) : (
                    <UsernameForm mode="change" onSuccess={onClose} onCancel={onClose} />
                )}
            </View>
        </Modal>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#0A0A0A',
    },
    headerRow: {
        flexDirection: 'row',
        justifyContent: 'flex-end',
        padding: 16,
    },
    closeText: {
        color: '#10B981',
        fontSize: 16,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    cooldownBox: {
        padding: 24,
        gap: 12,
    },
    heading: {
        fontSize: 24,
        fontWeight: '700',
        color: '#FFFFFF',
        fontFamily: 'Inter_700Bold',
    },
    currentUsername: {
        fontSize: 18,
        color: '#10B981',
        fontFamily: 'Inter_600SemiBold',
    },
    cooldownText: {
        fontSize: 14,
        color: '#9CA3AF',
        fontFamily: 'Inter_400Regular',
        lineHeight: 20,
    },
});
```

- [ ] **Step 2: Update `AuthContext` to expose `usernameLastChangedAt`**

In `context/AuthContext.tsx` (edited in Task 5), extend the profile fetch to also pull `username_last_changed_at`:

```typescript
// inside loadProfile
const { data } = await supabase
    .from('profiles')
    .select('has_completed_onboarding, username, username_last_changed_at')
    .eq('id', userId)
    .single();
setHasCompletedOnboarding(!!data?.has_completed_onboarding);
setUsername(data?.username ?? null);
setUsernameLastChangedAt(data?.username_last_changed_at ?? null);
```

Plus the new state + context field:

```typescript
const [usernameLastChangedAt, setUsernameLastChangedAt] = useState<string | null>(null);
// add to context type: usernameLastChangedAt: string | null;
// add to provider value
```

On sign-out, also `setUsernameLastChangedAt(null)`.

- [ ] **Step 3: Modify `app/(tabs)/profile.tsx`**

Delete lines that handle the old Username UI:
- The `username`, `usernameDraft`, `usernameSaving`, `usernameError` state declarations (around line 133-136).
- The `username` field added to the `select` call (around line 194).
- The `uname` assignment from `data` (around line 209).
- The `handleSaveUsername` function and the `normalised` block (around lines 460-490).
- The entire Username `<View style={styles.section}>...</View>` block in JSX (around lines 718-764).

Then near the other state declarations:

```typescript
const { username, usernameLastChangedAt } = useAuth();
const [usernameSheetVisible, setUsernameSheetVisible] = useState(false);
const cooldownUnlocksAt = usernameLastChangedAt
    ? new Date(new Date(usernameLastChangedAt).getTime() + 7 * 24 * 60 * 60 * 1000).toISOString()
    : null;
```

Replace the deleted section with a tap row above the existing display-name input (look for the "Profile · subtitle" header rendering):

```jsx
<View style={styles.section}>
    <Pressable
        onPress={() => setUsernameSheetVisible(true)}
        style={profileStyles.usernameRow}
        accessibilityRole="button"
        accessibilityLabel="Change username"
    >
        <View style={{ flex: 1 }}>
            <Text style={styles.label}>Username</Text>
            <Text style={profileStyles.usernameValue}>
                {username ? `@${username}` : 'Not set'}
            </Text>
        </View>
        <Text style={profileStyles.usernameChevron}>›</Text>
    </Pressable>
</View>

<ChangeUsernameSheet
    visible={usernameSheetVisible}
    onClose={() => setUsernameSheetVisible(false)}
    currentUsername={username}
    cooldownUnlocksAt={cooldownUnlocksAt}
/>
```

Add the new styles to a sibling `StyleSheet.create` at the bottom of the file (do not modify the existing one, to keep the diff focused — name it `profileStyles`):

```typescript
const profileStyles = StyleSheet.create({
    usernameRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingVertical: 12,
    },
    usernameValue: {
        fontSize: 16,
        color: '#10B981',
        fontFamily: 'Inter_600SemiBold',
    },
    usernameChevron: {
        fontSize: 22,
        color: '#9CA3AF',
    },
});
```

Add the import: `import { ChangeUsernameSheet } from '../../components/ChangeUsernameSheet';`

- [ ] **Step 4: TypeScript check**

```bash
npx tsc --noEmit --skipLibCheck
```

Expected: exits 0. If `username` referenced anywhere else in `profile.tsx` was deleted from state but still used, fix the reference (it should now come from `useAuth()`).

- [ ] **Step 5: Run the full test suite**

```bash
npx jest --silent
```

Expected: 266 passing.

- [ ] **Step 6: Manual preview test**

Reload preview. Sign in with an account that has a username. Open Profile → tap Username → half-sheet opens with the form. Type a new username → see ✓ when available → tap Save → sheet closes → row updates to the new value. Tap Username again → cooldown screen with "You can change your username again on <date>".

- [ ] **Step 7: Commit**

```bash
git add components/ChangeUsernameSheet.tsx app/(tabs)/profile.tsx context/AuthContext.tsx
git commit -m "feat(usernames): replace profile UI with cooldown-aware change sheet"
```

---

## Task 9: End-to-end manual verification

**Files:** none — verification only.

- [ ] **Step 1: Verify the gate path**

In Supabase SQL editor (via execute_sql MCP), pick a test user and `UPDATE profiles SET username = NULL, username_last_changed_at = NULL WHERE id = '<test-user-id>'`. Reload the preview. The fullscreen username gate must appear. Type 2 chars → red `Too short`. Type 3 valid chars → green ✓ within ~500 ms. Continue → gate vanishes.

- [ ] **Step 2: Verify the collision suggestion path**

In SQL: `UPDATE profiles SET username = 'testtaken' WHERE id = '<a-different-user-id>'`. Back in the form, type `testtaken` — should see red ✗ + 3 suggestion chips. Tap a chip → input updates → green ✓.

- [ ] **Step 3: Verify the cooldown path**

After setting a username via the gate, immediately go to Profile → Username → tap. The form is open (first change is free). Save a new value. Re-open → field is disabled, "You can change your username again on <date 7 days out>".

- [ ] **Step 4: Verify reserved-name rejection**

Reset the user's username to NULL. In the gate, type `admin` → red `That name is reserved — pick another`. Try `stash` → same.

- [ ] **Step 5: Reset test data**

```sql
UPDATE profiles SET username = '<original>', username_last_changed_at = NULL WHERE id = '<test-user-id>';
DELETE FROM profiles WHERE username = 'testtaken' AND id = '<a-different-user-id>';
```

Or leave the test data — your call.

- [ ] **Step 6: Log to OpenWolf**

Append to `.wolf/memory.md`:

```
| HH:MM | username foundation shipped: schema + RPCs + lib + gate + change sheet | many | E2E verified in preview | ~12000 |
```

---

## Self-review

**Spec coverage:**
- Schema (citext, format CHECK, cooldown col, reserved table) — Task 1
- `check_username_available` RPC — Task 1
- `set_username` RPC with first-change-free rule — Task 1 (Step 3, CASE clause in UPDATE)
- `validateUsernameFormat` — Task 2
- `suggestUsernames` — Task 3
- `checkUsernameAvailable`, `setUsername` wrappers — Task 4
- AuthContext exposes `username` + `refreshProfile` — Task 5
- AuthContext also exposes `usernameLastChangedAt` (needed for Profile cooldown UI) — Task 8 step 2 (this is a small spec gap — added in plan)
- `UsernameForm` with all 5 status states + sign-out — Task 6
- Mount gate in `_layout.tsx` — Task 7
- Profile-screen change row with cooldown — Task 8
- Unit tests for format + suggestions + RPC wrappers — Tasks 2, 3, 4
- Manual preview verification — Task 9

**Placeholder scan:** no TBDs, no "implement later", every code step shows complete code.

**Type consistency:** `validateUsernameFormat` returns `{ ok: true } | { ok: false, reason: FormatError }`, used identically in `UsernameForm`. `checkUsernameAvailable` returns `AvailabilityResult` with `reason: AvailabilityReason`, mapped 1:1 from server reason strings (`invalid`, `reserved`, `taken`, `unauthenticated`, `network_error`). `setUsername` returns `SetUsernameResult` with `code: SetUsernameCode`. All call sites in `UsernameForm` match.

**Cooldown column threading:** the spec listed AuthContext as "edit if needed" — the plan upgrades that to a required edit and also adds `username_last_changed_at` to the exposed state (Task 8, Step 2). This is necessary so the Profile cooldown UI works without a second profile fetch.

No remaining gaps.
