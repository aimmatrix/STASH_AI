/**
 * components/friends/friendsTokens.ts
 *
 * Design tokens for the Friends surface. Kept as a local module — same
 * approach as components/chat/chatTokens.ts, since the rest of the app still
 * uses inline hex and a full token refactor is out of scope — but the VALUES
 * are no longer local inventions: as of 2026-09-21 they are the app's own
 * palette, so this surface cannot drift a shade away from every other tab
 * again. See the note on `bg` below.
 */

export const F = {
    // Foundation. Rebased 2026-09-21 onto the palette the rest of the app
    // already uses (app/(tabs)/index.tsx and app/(tabs)/profile.tsx: screen
    // #111827, card #1F2937, divider #374151 — the Tailwind gray-900/800/700
    // family). The Friends surface previously carried its own near-black set,
    // which read as a visibly darker screen than every other tab; the
    // redesign's flatter layout exposed far more bare background and made the
    // mismatch obvious. Values here must stay in step with that palette rather
    // than drifting again.
    bg: '#111827',           // screen background — same as every other tab
    surface: '#1F2937',      // cards, search field, sheets
    surfaceRaised: '#263244', // incoming-request card: sits above a card
    surfacePressed: '#263244', // row pressed state
    surfaceToast: '#374151',  // toast, neutral "try again" button
    surfaceChip: '#374151',   // clear-search button

    // Borders.
    borderSubtle: '#374151',  // separators, search field idle
    borderStrong: '#4B5563',  // outline buttons (decline / cancel)
    hairline: 'rgba(255,255,255,0.08)',

    // Text. Contrast measured against bg #111827:
    //   textPrimary 16.4:1 · textSecondary 7.0:1 · textTertiary 3.7:1.
    // textTertiary passes for icons and non-text UI but NOT for small text —
    // status lines use textSecondary.
    textPrimary: '#F9FAFB',
    textSecondary: '#9CA3AF',
    textTertiary: '#6B7280',   // chevrons, icon glyphs
    textQuaternary: '#4B5563', // empty-state glyphs, separator dots

    // Brand emerald. 6.9:1 on the new background.
    accent: '#10B981',
    onAccent: '#05070B',       // text/icons sitting on an emerald fill
    accentSoft: 'rgba(16,185,129,0.14)',

    // Status. gold 10.6:1 · danger 6.4:1 on the new background.
    gold: '#FBBF24',           // Pro, and "you owe"
    danger: '#F87171',         // destructive text / icons
    dangerFill: '#EF4444',     // destructive button fill
    dangerSoft: 'rgba(248,113,113,0.14)',
    neutralChip: 'rgba(148,164,178,0.12)',

    // Scrims.
    scrim: 'rgba(3,5,8,0.60)',
    scrimStrong: 'rgba(3,5,8,0.70)',
} as const;

export const RADIUS = {
    row: 18,
    card: 16,
    button: 12,
    buttonLg: 15,
    sheet: 26,
    dialog: 24,
    avatar: 15,
    avatarSm: 13,
    badge: 6,
    chip: 9,
    pill: 999,
} as const;

export const SPACING = {
    screenX: 20,
    rowGap: 10,
    sectionGap: 22,
    cardPad: 14,
} as const;

/**
 * Minimum touch target. The design calls for >= 44px on every interactive
 * element; where a control is visually smaller than this we pad it out with
 * hitSlop rather than growing the pixels.
 */
export const HIT = 44;

/**
 * Motion timings, in ms. The design uses two curves: a springy overshoot for
 * press feedback, and a decelerating ease for entrances and expansions.
 */
export const MOTION = {
    press: 120,
    enter: 300,
    sheet: 320,
    fade: 200,
    toastDuration: 2200,
    searchDebounce: 200,
    shimmer: 1300,
} as const;

/** Press-feedback scale factors, per the design's `style-active` states. */
export const PRESS_SCALE = {
    row: 0.985,
    button: 0.95,
    iconButton: 0.88,
    chip: 0.94,
} as const;

// ── Relative time ───────────────────────────────────────────────────────────

/**
 * "just now" / "5m" / "3h" / "2d" / "4w" — the compact form the design uses in
 * request rows ("Requested 2d ago"). Deliberately not Intl.RelativeTimeFormat:
 * Hermes does not guarantee it on device, and these strings feed the app's
 * source-string translation layer, which needs stable literals.
 *
 * Returns the bare quantity; callers wrap it in a translated sentence.
 */
export function relativeShort(iso: string | null | undefined): string | null {
    if (!iso) return null;
    const then = new Date(iso).getTime();
    if (!isFinite(then)) return null;
    const secs = Math.max(0, Math.floor((Date.now() - then) / 1000));
    if (secs < 60) return 'just now';
    const mins = Math.floor(secs / 60);
    if (mins < 60) return `${mins}m`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours}h`;
    const days = Math.floor(hours / 24);
    if (days < 7) return `${days}d`;
    const weeks = Math.floor(days / 7);
    if (weeks < 52) return `${weeks}w`;
    return `${Math.floor(days / 365)}y`;
}
