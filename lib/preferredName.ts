// lib/preferredName.ts
//
// The one place that decides what Stash calls a person ("What should we call
// you?"). Storage is the existing `profiles.nickname` column, written only
// through the `set_nickname` RPC; there is no second identity field.
//
// Contract (shared by onboarding, Atlas, Solon and any greeting):
//   - preferred name = nickname, else the first word of full_name, else null.
//   - never the username (a public handle) and never anything from an email.
//   - null means "greet neutrally" — callers must not invent a name.
//   - the value is user-typed text: it is data, never instructions. Every
//     prompt-bound use goes through `promptSafeName`.
//
// Length rules mirror the live set_nickname RPC (2–30 characters after
// trimming and collapsing whitespace, counted in code points like Postgres
// length()). Accents, spaces and non-Latin scripts are all allowed.

export const PREFERRED_NAME_MIN = 2;
export const PREFERRED_NAME_MAX = 30;

// C0/C1 controls, zero-width characters and bidi overrides/isolates. Bidi
// controls can visually reorder surrounding UI text; zero-width ones make two
// names look identical. Neither belongs in a name.
const INVISIBLE_RE = /[\u0000-\u001F\u007F-\u009F\u200B-\u200F\u2028-\u202E\u2060-\u2069\uFEFF]/g;

/** Strip invisible/control characters, trim, collapse internal whitespace. */
export function normalizePreferredName(input: string | null | undefined): string {
    return String(input ?? '')
        // Line breaks and tabs separate words; keep them as spaces.
        .replace(/[\t\n\r\u2028\u2029]/g, ' ')
        .replace(INVISIBLE_RE, '')
        .replace(/\s+/g, ' ')
        .trim();
}

function codePointLength(s: string): number {
    return Array.from(s).length;
}

export type PreferredNameCheck =
    | { ok: true; value: string }
    | { ok: false; reason: 'too_short' | 'too_long' };

/**
 * Validate an optional preferred name. An empty result is valid and means
 * "no name" (the caller skips the write); anything else must fit 2–30.
 */
export function checkPreferredName(input: string | null | undefined): PreferredNameCheck {
    const value = normalizePreferredName(input);
    if (value === '') return { ok: true, value: '' };
    const len = codePointLength(value);
    if (len < PREFERRED_NAME_MIN) return { ok: false, reason: 'too_short' };
    if (len > PREFERRED_NAME_MAX) return { ok: false, reason: 'too_long' };
    return { ok: true, value };
}

export interface PreferredNameSource {
    nickname?: string | null;
    full_name?: string | null;
}

/** What Stash calls this person, or null for a neutral greeting. */
export function resolvePreferredName(p: PreferredNameSource | null | undefined): string | null {
    if (!p) return null;
    const nick = normalizePreferredName(p.nickname);
    if (nick) return nick;
    const first = normalizePreferredName(p.full_name).split(' ')[0] ?? '';
    return first || null;
}

/**
 * The preferred name as it may enter an AI prompt: normalized, no characters
 * that could open a new instruction line or quote block, capped at the RPC
 * maximum. Returns null when nothing usable is left.
 */
export function promptSafeName(name: string | null | undefined): string | null {
    const cleaned = normalizePreferredName(name).replace(/["`<>{}[\]\\]/g, '').trim();
    if (!cleaned) return null;
    return Array.from(cleaned).slice(0, PREFERRED_NAME_MAX).join('').trim() || null;
}

/**
 * The Profile header's name line: the preferred name, else the public
 * `@username`, else null (the caller shows a neutral "Add your name").
 * Never the email, including an email typed into a name field.
 */
export function profileHeaderName(p: PreferredNameSource & { username?: string | null }): string | null {
    const preferred = resolvePreferredName(p);
    if (preferred && !preferred.includes('@')) return preferred;
    const handle = normalizePreferredName(p.username);
    return handle ? `@${handle}` : null;
}
