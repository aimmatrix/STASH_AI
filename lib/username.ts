// lib/username.ts
//
// Username validation, availability checking, suggestion generation, and the
// set-username writer. Pure functions live up top; Supabase-backed wrappers
// land below. Server is the source of truth for format, reserved names,
// uniqueness, and cooldown — these client-side helpers are UX polish only.

export type FormatError = 'too_short' | 'too_long' | 'bad_chars';

export type FormatResult =
    | { ok: true; value: string }
    | { ok: false; reason: FormatError };

export const USERNAME_MIN_LENGTH = 3;
export const USERNAME_MAX_LENGTH = 20;

// Character class only — length is enforced by the explicit guards below so
// there's one source of truth for min/max bounds.
const USERNAME_CHARS_RE = /^[A-Za-z0-9_]+$/;

export function validateUsernameFormat(input: string): FormatResult {
    const trimmed = input.trim();
    if (trimmed.length < USERNAME_MIN_LENGTH) return { ok: false, reason: 'too_short' };
    if (trimmed.length > USERNAME_MAX_LENGTH) return { ok: false, reason: 'too_long' };
    if (!USERNAME_CHARS_RE.test(trimmed)) return { ok: false, reason: 'bad_chars' };
    return { ok: true, value: trimmed };
}
