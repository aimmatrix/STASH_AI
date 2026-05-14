# Username Foundation — Design Spec

**Date:** 2026-05-14
**Sub-project:** 1 of 5 in the Friends/Social workstream
**Status:** Approved for plan

## Why this exists

We're adding social features to Stash AI: a Friends tab, friend-based invites for shared goals and split bills, and the ability to find people by name instead of pasting invite links. None of that is possible until every account has a stable, unique handle. This sub-project lays that foundation:

1. Every user picks a username before they can use the app.
2. That username is unique, follows a strict format, and can only be changed once every 7 days.
3. The change UX surfaces availability and suggestions live so users never hit a dead-end "taken" wall.

This is the smallest possible slice that unblocks Friends, shared-goal invites, and split-bill invites.

## Scope

### In scope
- New `profiles.username` (citext) and `profiles.username_last_changed_at` columns.
- Server-side validation (format, reserved words, uniqueness, cooldown) via two Postgres RPCs.
- A client-side validation/availability/suggestion library (`lib/username.ts`).
- An onboarding-gate Modal that blocks app usage until a username is set.
- A username-change row in the Profile screen with cooldown handling.
- Unit tests for client-side validation + suggestion generation.
- Backfill is **not** required — existing users hit the gate on next launch.

### Out of scope (deferred to later sub-projects)
- Friends tab, search, requests (sub-project 2).
- Shared-goal/split-bill add-by-friend (sub-projects 3–4).
- Push notifications (sub-project 5).
- Username history / "claim back your old name" features.
- Username verification ticks, custom URLs, etc.

## Decisions

| Decision | Choice |
|---|---|
| Format | `^[A-Za-z0-9_]{3,20}$`, case-insensitive uniqueness |
| Display | Stored as typed, queried case-insensitively (citext) |
| Cooldown | 7 days from last change; the **initial set during onboarding does not start the clock** — the first change after onboarding is allowed immediately, but every change after that starts a fresh 7-day window |
| Gate strictness | Hard gate — non-dismissable full-screen modal, only escape is sign-out |
| Collision UX | Live availability check (400 ms debounce) + 3 suggestions on collision |

## Schema

### Migration `20260525000000_username_foundation.sql`

Adds two columns + a check constraint + a small reserved-name lookup table:

```sql
CREATE EXTENSION IF NOT EXISTS citext;

ALTER TABLE profiles
    ADD COLUMN IF NOT EXISTS username CITEXT UNIQUE
        CONSTRAINT profiles_username_format CHECK (
            username IS NULL OR username ~ '^[A-Za-z0-9_]{3,20}$'
        ),
    ADD COLUMN IF NOT EXISTS username_last_changed_at TIMESTAMPTZ;

COMMENT ON COLUMN profiles.username IS
    'Public handle. Case-insensitive uniqueness via citext. NULL until the user passes the onboarding gate.';

COMMENT ON COLUMN profiles.username_last_changed_at IS
    'Timestamp of the most recent username CHANGE (not initial set). NULL until first change. Anchors the 7-day cooldown.';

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
```

### RPCs

Both `SECURITY DEFINER` with `SET search_path = public`. Both `GRANT EXECUTE ... TO authenticated`.

**`check_username_available(p_username TEXT) RETURNS JSONB`**

Pure read. Used for the live keystroke-debounced availability hint. Returns:

```json
{ "available": true }
{ "available": false, "reason": "invalid"   }   // fails format regex
{ "available": false, "reason": "reserved"  }   // hits username_reserved
{ "available": false, "reason": "taken"     }   // someone else has it
```

**`set_username(p_username TEXT) RETURNS JSONB`**

Validates → writes. Returns:

```json
{ "ok": true }
{ "ok": false, "code": "invalid",  "message": "..." }
{ "ok": false, "code": "reserved", "message": "..." }
{ "ok": false, "code": "taken",    "message": "..." }
{ "ok": false, "code": "cooldown", "message": "...", "retry_after": "2026-05-21T..." }
{ "ok": false, "code": "unauthenticated", "message": "..." }
```

Logic:
1. `auth.uid()` must be non-null.
2. Trim. Format-validate against the regex (defense in depth, even though the CHECK constraint would catch it).
3. Check `username_reserved`.
4. If the caller already has `profiles.username IS NOT NULL` AND `now() - username_last_changed_at < interval '7 days'` (when `username_last_changed_at IS NOT NULL`), return cooldown error with the unlock date.
5. Attempt the update. On `unique_violation`, return `taken`.
6. On success: if the caller's previous `username IS NULL` (this is an initial set), leave `username_last_changed_at` NULL. Otherwise, stamp it to `now()`.
7. Return `{ ok: true }`.

The "first change after onboarding is free" rule falls out naturally: at that point `username_last_changed_at IS NULL`, so the cooldown check at step 4 is skipped. The update writes the new username and stamps the timestamp. From then on, step 4 enforces 7 days.

## Client library — `lib/username.ts`

A single file, exporting four functions. No JSX, no hooks — purely the data plumbing so it's trivially unit-testable.

```ts
export type FormatError = 'too_short' | 'too_long' | 'bad_chars';
export type AvailabilityReason = 'invalid' | 'reserved' | 'taken';

export function validateUsernameFormat(input: string):
    | { ok: true }
    | { ok: false, reason: FormatError };

export async function checkUsernameAvailable(input: string): Promise<
    | { available: true }
    | { available: false, reason: AvailabilityReason }
    | { available: false, reason: 'network_error' }
>;

export async function setUsername(input: string): Promise<
    | { ok: true }
    | { ok: false, code: 'invalid' | 'reserved' | 'taken' | 'cooldown' | 'unauthenticated' | 'network_error', message?: string, retry_after?: string }
>;

export function suggestUsernames(desired: string): string[]; // 3 ideas
```

**Suggestion strategy** (pure, deterministic, no network):
1. `<base>_<NN>` where `NN` is a 2-digit number derived from the user's id (stable per user, so refreshing the gate doesn't reshuffle).
2. `<base>_<year>` (e.g., `john_2026`).
3. A single vowel→digit swap (`o`→`0`, `i`→`1`, `e`→`3`), first match only.

The caller (the form component) then calls `checkUsernameAvailable` on each suggestion in parallel and renders the first three that come back `available: true`. If fewer than three are free, the missing slots are hidden.

## Onboarding gate — `components/UsernameGate.tsx`

Mounted once in `app/_layout.tsx` immediately after `AuthContext` is provided. It owns no app-level navigation logic; it simply renders a `<Modal>` over the entire tree when the gate should be up.

### Render rules

```
if !user                  → return null  (auth flow handles)
if profile is loading     → return null  (avoid flicker)
if user && profile.username
                          → return null  (gate satisfied)
otherwise                 → render the gate Modal
```

### Modal

- `presentationStyle="fullScreen"`, `animationType="slide"`, `onRequestClose={() => {}}` (no-op so Android back doesn't dismiss).
- Heading: **"Pick a username"**.
- Subtext: **"This is how friends will find you on Stash AI. You can change it later, but only once every 7 days."**
- A single `TextInput`, prefix `@` rendered as a static label inside the input row.
- Status row beneath, swapping between five visual states:
  1. Empty input → muted hint `Choose something 3–20 chars`.
  2. Format invalid → red, exact reason (`Too short — needs 3+ characters`, `Too long — keep it under 20`, `Only letters, numbers, and underscores`).
  3. Checking → subtle spinner + `Checking…`.
  4. Available → green ✓ + `Available`.
  5. Taken → red ✗ + `Already taken` + a row of up to 3 suggestion chips. Tapping a chip replaces the input value and re-runs the check.
- **Continue** button: disabled until status is "available". On press: call `setUsername`; on success, AuthContext refetches profile, gate unmounts; on `taken` race, drop back to state 5 with a `Just got taken — try another` toast.
- **Sign out** link at the bottom (the only escape hatch).

### Debouncing

A `useEffect` watching the input value runs `validateUsernameFormat` synchronously (gates the network call) and then schedules `checkUsernameAvailable` 400 ms later. A ref-tracked request token prevents stale results from overwriting newer ones if the user keeps typing.

## Profile change UX

In `app/(tabs)/profile.tsx`, add a "Username" row above the existing display-name row, showing `@<username>` and a chevron. Tapping it opens a half-sheet (`Modal presentationStyle="pageSheet"`) that mounts the **same** username form component used by the gate — parameterized via a `mode: 'onboarding' | 'change'` prop.

### Change mode differences

- Has a Cancel button.
- Computes `cooldownUnlocksAt = username_last_changed_at + 7 days`.
- If `cooldownUnlocksAt > now()`:
  - Input is `editable={false}` and shows the current `@username` value.
  - Subtext below: `You can change your username again on <Mon DD, YYYY>` (formatted with the user's locale).
  - Continue button is hidden; only Cancel.
- Otherwise: behaves exactly like the onboarding form except the success path closes the half-sheet instead of unmounting a gate.

## Error and edge cases

| Case | Behavior |
|---|---|
| User types a username, sees ✓, hits Continue, but someone else won the race | Server returns `taken`. Form swaps to the "taken + suggestions" state with a `Just got taken — try another` toast. |
| `check_username_available` network error | Show subtle `Couldn't check availability — tap Continue to try` text. Continue button stays enabled (server is the source of truth). |
| User signs out from inside the gate | Standard sign-out flow. Gate disappears with auth state. |
| Existing user with `username IS NULL` on first launch after deploy | Gate appears on next launch. No backfill, no manual intervention needed. |
| User backgrounds the app mid-flow | State is local to the modal, not persisted. Reopening shows an empty field, which is fine. |
| Cooldown active but a malicious user calls `set_username` directly | RPC returns `cooldown`. CHECK constraint + RLS still block any direct UPDATE that bypasses the RPC. |
| Reserved word entered | Server returns `reserved`. Form shows `That name is reserved — pick another` (no suggestions; encourages a fresh try). |

## Testing

### Unit tests — `__tests__/username.test.ts`
- `validateUsernameFormat`: each boundary (empty, 2 chars, 3 chars, 20 chars, 21 chars, space, dot, hyphen, `@`, leading underscore, all-numeric).
- `suggestUsernames`: deterministic output for a fixed input. At least one suggestion always differs structurally from the input.
- `checkUsernameAvailable` + `setUsername` are RPC wrappers; mock the supabase client and assert correct payload + result shape on each branch.

### Migration test
- Apply the migration via `apply_migration`.
- Verify `INSERT INTO profiles ... username='ab'` fails with the CHECK constraint.
- Verify `INSERT ... username='dupe'` twice fails the second time with `unique_violation`.
- Verify `set_username('admin')` returns `reserved`.

### Manual preview tests
1. **New user onboarding**: sign up → gate appears → type 2 chars (red), type 3 valid chars (green) → Continue → gate vanishes.
2. **Existing user**: log in as an account with `username = NULL` → gate appears → complete flow.
3. **Change flow**: open Profile → tap Username → set a new value → success → re-open Profile → tap Username → field is disabled with the correct unlock date.
4. **Collision suggestions**: type a name that exists in the test data → suggestion chips appear → tap a chip → input updates and revalidates.

## Files to change / create

| Path | Action |
|---|---|
| `supabase/migrations/20260525000000_username_foundation.sql` | new |
| `lib/username.ts` | new |
| `components/UsernameGate.tsx` | new |
| `app/_layout.tsx` | edit (mount `<UsernameGate />`) |
| `app/(tabs)/profile.tsx` | edit (add Username row + change sheet) |
| `__tests__/username.test.ts` | new |
| `context/AuthContext.tsx` | edit if needed (expose `username` on the in-memory profile + a `refreshProfile` method) |

## Open questions

None at this point — every decision in the table is locked. If anything surfaces during implementation it'll be flagged in the plan.
