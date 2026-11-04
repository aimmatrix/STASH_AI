// lib/catchUpDeepLink.ts
//
// The reminder slice routes a notification tap to Home with `?catchUp=1`. Home opens the catch-up sheet on it,
// ONCE per tap: the gate below remembers that this arrival was handled, so a re-render, a refocus or a late
// "ready" cannot open the sheet again, and Home clears the param so the same URL is not still sitting there.
//
// A deep link carries no user id and no data: it only asks Home to open the sheet for the signed-in account.
// Pure (no React, no router) so the once-only rule is tested on its own.

export const CATCHUP_ROUTE_PARAM = 'catchUp';

/**
 * Where a catch-up reminder tap goes: Home with the param Home's hook reads. ONE definition, used by the tap handler
 * (app/_layout.tsx) and read back by hooks/useCatchUpDeepLink, so the two cannot drift apart.
 */
export function catchUpRouteTarget(): { pathname: '/(tabs)'; params: { catchUp: '1' } } {
    return { pathname: '/(tabs)', params: { [CATCHUP_ROUTE_PARAM]: '1' } as { catchUp: '1' } };
}

/** The same target as a URL, for the rare navigation failure that falls back to the linking layer. */
export const CATCHUP_FALLBACK_URL = `stashai:///(tabs)?${CATCHUP_ROUTE_PARAM}=1`;

/** The raw route param ('1', or the first of several) means "open the catch-up sheet". */
export function wantsCatchUp(param: string | string[] | null | undefined): boolean {
    const value = Array.isArray(param) ? param[0] : param;
    return value === '1';
}

export interface CatchUpParamGate {
    /**
     * True exactly once per arrival: the first time the param is present AND the sheet can open.
     * While the param is present but not yet openable it stays pending (the tap is not lost);
     * once the param is gone the gate re-arms for the next tap.
     */
    take: (param: string | string[] | null | undefined, canOpen: boolean) => boolean;
}

export function createCatchUpParamGate(): CatchUpParamGate {
    let handled = false;
    return {
        take(param, canOpen) {
            if (!wantsCatchUp(param)) {
                handled = false;
                return false;
            }
            if (handled || !canOpen) return false;
            handled = true;
            return true;
        },
    };
}
