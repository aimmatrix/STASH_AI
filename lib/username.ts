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
