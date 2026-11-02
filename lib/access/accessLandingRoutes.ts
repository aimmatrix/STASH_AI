// lib/access/accessLandingRoutes.ts
//
// Where the 14-day start notice may open when Home is NOT the landing screen
// (stream I, 2 Nov 2026). Home opens it itself (hooks/useHomeAccessArrival),
// with its own dashboard-modal check. A launch that lands somewhere else — a
// notification tap into Spending, a deep link to the runway, another tab —
// used to wait until the person happened to open Home, and the people this is
// for open the app for seconds at a time.
//
// Pure and allow-listed on purpose: the notice is a full-screen modal route,
// so it may only cover screens a person reads, never one they type into
// (chat, quick add, scan, import, sign-up) or one that is itself an offer
// (upgrade, promo, customer centre). Anything not listed waits for Home or a
// listed screen, exactly as before.

/** Tab screens (segments ['(tabs)', name]) the notice may cover. Home ('index') is excluded: it opens the notice itself. */
const CALM_TABS = new Set(['spending', 'calendar', 'goals', 'friends', 'profile']);

/** Root stack screens (segments [name]) a person only reads. */
const CALM_STACK = new Set(['runway', 'net-worth', 'cashflow', 'money-plan', 'obligations', 'debts']);

/** Is this route one where the start notice may open on arrival (Home aside)? */
export function isCalmLandingRoute(segments: readonly string[]): boolean {
    const [group, route] = segments;
    if (!group) return false;
    if (group === '(tabs)') {
        // goals/[id], goals/new… are deeper than the list itself.
        if (route === 'goals') return segments.length === 2 || segments[2] === 'index';
        return segments.length === 2 && !!route && CALM_TABS.has(route);
    }
    return segments.length === 1 && CALM_STACK.has(group);
}

/** Is this Home, which runs its own arrival (hooks/useHomeAccessArrival)? */
export function isHomeRoute(segments: readonly string[]): boolean {
    return segments[0] === '(tabs)' && (segments.length === 1 || segments[1] === 'index');
}
