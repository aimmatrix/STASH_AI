/**
 * Screen dwell time, kept free of native imports so it can be unit tested.
 * `app/_layout.tsx` feeds it route changes and AppState changes and passes in
 * the emit side effect (Analytics.screenTime).
 *
 * One clock runs for the screen on top while the app is in the foreground:
 * - enter(path): closes the previous screen ('navigate') and starts the clock.
 * - background(): closes the current screen ('background') and stops the clock.
 * - foreground(): restarts the clock on the same screen (background -> active).
 * A stretch under MIN_MS is dropped (tab flicks, redirects); one over MAX_MS
 * is clamped (a phone left open on a screen).
 */

export type ScreenEndedBy = 'navigate' | 'background';

export interface ScreenTimeEvent {
    screen: string;
    duration_ms: number;
    ended_by: ScreenEndedBy;
}

export const SCREEN_TIME_MIN_MS = 300;
export const SCREEN_TIME_MAX_MS = 30 * 60 * 1000;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// Routes whose second segment is a person's handle or an invite code, not an id.
// 'web-audit' carries a money-check code that lets whoever holds it read that
// audit; a code made only of letters would slip past looksLikeId below.
const HANDLE_PARENTS = new Set(['add-friend', 'join', 'join-challenge', 'join-goal', 'join-split', 'web-audit']);

// A route word: letters, digits, '_', '-' and the (group) parentheses.
const ROUTE_WORD = /^[A-Za-z0-9_()-]+$/;

function looksLikeId(segment: string): boolean {
    if (UUID.test(segment)) return true;
    if (/^\d+$/.test(segment)) return true;
    if (/^[0-9a-f]{8,}$/i.test(segment)) return true;
    // A run of four or more digits (a year, a phone tail, an order number).
    if (/\d{4}/.test(segment)) return true;
    // Mixed tokens such as a nanoid or short code: has a digit and is long.
    return segment.length >= 6 && /\d/.test(segment);
}

/**
 * Pathname with dynamic segments replaced by ':id' (or ':code' under invite /
 * add-friend routes), so `/goals/3f2a...` and `/join/AB12CD` roll up. Query and
 * hash are dropped. Anything unusable becomes '/'.
 */
export function normalizeScreenPath(pathname: string | null | undefined): string {
    if (!pathname || typeof pathname !== 'string') return '/';
    const clean = pathname.split(/[?#]/)[0];
    const segments = clean.split('/').filter(Boolean);
    if (segments.length === 0) return '/';
    // Decode first: `/%61dd-friend/alice.smith` must match its parent the same
    // way `/add-friend/alice.smith` does. A segment that fails to decode, or
    // still carries '@' or '%' afterwards, is never emitted (it becomes ':id').
    const decoded = segments.map((segment) => {
        try {
            return decodeURIComponent(segment);
        } catch {
            return null;
        }
    });
    const out = decoded.map((s, i) => {
        if (i === 1 && decoded[0] !== null && HANDLE_PARENTS.has(decoded[0].toLowerCase())) return ':code';
        if (s === null || s.includes('@') || s.includes('%')) return ':id';
        if (looksLikeId(s)) return ':id';
        // Only plain route words leave the device.
        return ROUTE_WORD.test(s) ? s : ':id';
    });
    return `/${out.join('/')}`;
}

export interface ScreenTimer {
    enter(pathname: string): void;
    background(): void;
    foreground(): void;
}

export function createScreenTimer(deps: {
    now: () => number;
    emit: (event: ScreenTimeEvent) => void;
}): ScreenTimer {
    let screen: string | null = null;
    let startedAt: number | null = null;
    let inForeground = true;

    const close = (endedBy: ScreenEndedBy) => {
        if (screen === null || startedAt === null) return;
        const elapsed = deps.now() - startedAt;
        startedAt = null;
        if (!Number.isFinite(elapsed) || elapsed < SCREEN_TIME_MIN_MS) return;
        try {
            deps.emit({
                screen,
                duration_ms: Math.round(Math.min(elapsed, SCREEN_TIME_MAX_MS)),
                ended_by: endedBy,
            });
        } catch {
            // Analytics must never crash the app.
        }
    };

    return {
        enter(pathname) {
            close('navigate');
            screen = normalizeScreenPath(pathname);
            startedAt = inForeground ? deps.now() : null;
        },
        background() {
            if (!inForeground) return;
            inForeground = false;
            close('background');
        },
        foreground() {
            if (inForeground) return;
            inForeground = true;
            if (screen !== null) startedAt = deps.now();
        },
    };
}
