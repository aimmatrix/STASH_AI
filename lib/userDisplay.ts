// lib/userDisplay.ts
//
// Shared display-name resolver. Nickname is the user's freely-chosen handle —
// when set, it takes precedence over every other identifier we have
// (full_name, name, username, email-prefix). All UI surfaces that render a
// user's name should route through `resolveDisplayName` so a nickname change
// propagates everywhere without per-surface refactors.

export interface DisplayableProfile {
    nickname?: string | null;
    username?: string | null;
    full_name?: string | null;
    name?: string | null;
    email?: string | null;
}

/**
 * Resolve the best display name for a profile.
 *
 * Priority: nickname → username → full_name → name → email-prefix → fallback.
 * Username is preferred over full_name because it's the user's chosen handle,
 * whereas full_name is often the auto-detected legal name from sign-up that
 * the user may not want shown in social surfaces.
 *
 * Empty / whitespace-only values are skipped so they don't shadow valid
 * lower-priority fields.
 */
export function resolveDisplayName(
    p: DisplayableProfile | null | undefined,
    fallback = 'Someone',
): string {
    if (!p) return fallback;
    const tryFields: (string | null | undefined)[] = [
        p.nickname,
        p.username,
        p.full_name,
        p.name,
        p.email?.split('@')[0],
    ];
    for (const v of tryFields) {
        if (v && String(v).trim()) return String(v).trim();
    }
    return fallback;
}

/** First-token-only variant for compact UIs like chat bubbles. */
export function resolveFirstName(
    p: DisplayableProfile | null | undefined,
    fallback = 'Someone',
): string {
    return resolveDisplayName(p, fallback).split(/\s+/)[0];
}
