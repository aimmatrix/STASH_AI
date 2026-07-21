/**
 * components/friends/friendsTokens.ts
 *
 * Design tokens for the redesigned Friends surface, lifted from the
 * "Friends Redesign" design doc. Kept local to the friends surface — same
 * approach as components/chat/chatTokens.ts, since the rest of the app still
 * uses inline hex and a full token refactor is out of scope.
 *
 * Also houses the small presentation helpers the surface needs (relative
 * "2d ago" labels for pending requests).
 */

export const F = {
    // Foundation.
    bg: '#0A0E15',           // screen background
    surface: '#12161F',      // rows, search field, result cards
    surfaceRaised: '#151A23', // incoming-request card, confirm dialog
    surfaceSunken: '#10141C', // requests accordion container
    surfacePressed: '#151B24', // row pressed state
    surfaceToast: '#1B2129',  // toast, neutral "try again" button
    surfaceChip: '#1E2530',   // clear-search button

    // Borders.
    borderSubtle: '#1A212C',  // search field, idle
    borderStrong: '#262E3A',  // outline buttons (decline / cancel)
    hairline: 'rgba(255,255,255,0.06)',
    hairlineFaint: 'rgba(255,255,255,0.05)',

    // Text.
    textPrimary: '#F5F7FA',
    textSecondary: '#9AA4B2',
    textTertiary: '#6B7480',   // usernames, section eyebrows
    textQuaternary: '#3A424F', // empty-state glyphs, separator dots

    // Brand emerald.
    accent: '#10B981',
    onAccent: '#05070B',       // text/icons sitting on an emerald fill
    accentSoft: 'rgba(16,185,129,0.12)',

    // Status.
    gold: '#FBBF24',           // Pro
    danger: '#F87171',         // destructive text / icons
    dangerFill: '#EF4444',     // destructive button fill
    dangerSoft: 'rgba(248,113,113,0.12)',
    neutralChip: 'rgba(148,164,178,0.10)', // "Pending" chip

    // Scrims.
    scrim: 'rgba(3,5,8,0.60)',
    scrimStrong: 'rgba(3,5,8,0.70)',
} as const;

export const RADIUS = {
    row: 18,
    card: 16,
    button: 12,
    buttonLg: 15,
    accordion: 20,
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
    accordion: 350,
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
