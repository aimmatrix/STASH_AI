// lib/avatarColor.ts
//
// Deterministic avatar background colour from a seed string (username, display
// name, etc.). Extracted from app/(tabs)/friends.tsx so the same palette is
// shared across surfaces (Friends list, AvatarPicker initials fallback, group
// chat avatars).

const PALETTE = [
    '#10B981',
    '#3B82F6',
    '#F59E0B',
    '#EF4444',
    '#8B5CF6',
    '#EC4899',
    '#06B6D4',
    '#F97316',
];

/**
 * Deterministic colour from a seed string. Same input → same output, so each
 * user's initials-tile keeps a stable hue across renders/sessions.
 */
export function avatarColor(seed: string): string {
    let h = 0;
    for (let i = 0; i < seed.length; i++) {
        h = (h * 31 + seed.charCodeAt(i)) & 0xff;
    }
    return PALETTE[h % PALETTE.length];
}

/**
 * First letter of the seed string, uppercased. Empty seed → "?".
 */
export function avatarInitial(seed: string): string {
    const trimmed = (seed ?? '').trim();
    if (!trimmed) return '?';
    return trimmed.charAt(0).toUpperCase();
}
