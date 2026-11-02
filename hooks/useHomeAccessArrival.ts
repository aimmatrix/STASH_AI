// hooks/useHomeAccessArrival.ts
//
// Home's side of the 14-day free Pro start (BUILD-SPEC H1/H2; GAP O-G05, O-G06,
// P-G06, P-G07, P-G14). Home runs this once; the access provider
// (context/AccessContext.tsx) owns the facts, this owns WHEN Home acts on them.
//
//  · Open the start notice (/access/start) once per app session while the
//    automatic start is armed (`access.autoStartArmed`: eligible, or a member
//    who has not started, starts on, no failed attempt this session) — and only
//    while Home is focused, the app is active and no other dashboard modal is
//    up. Losing any of those just waits: the effect re-runs on focus, on the app
//    coming back and when a modal closes, so the notice never opens over the
//    scanner, a half-typed expense or another prompt.
//  · `access:offer-autoshown:v1:<id>` is stamped only when the notice has
//    reached a terminal state (the start worked, was refused, or failed), never
//    for a notice that could not show or was cut short. It labels the next
//    opening ("home_retry"); an account that is still armed is retried once per
//    session either way, so nobody is left unstarted behind a stale stamp.
//  · Re-read access once on the first Home arrival for this account on this
//    device (the answer asked for during the Save screen may have been a slow
//    "store country unknown"). The provider retries a pending answer by itself
//    (3 s, 10 s, 30 s, on reconnect); this is only the arrival nudge.
//  · `holdUpsells` is true while the answer that decides whether a start is
//    offered is not final or the start is about to open: the plan Pro card,
//    the scan-gift popup and the notification pre-prompt wait, so Home never
//    carries two Pro messages in the first minute.
//  · Nothing opens while a launch takeover (the legacy username form) is up or
//    deciding (lib/access/launchTakeoverHold): it paints over every route, and
//    opening the notice starts the 14 days, so it would start out of sight.
//
// useLandingAccessArrival (below) is the same opening for a launch that lands
// somewhere other than Home (lib/access/accessLandingRoutes): one automatic
// opening per account per session between the two, whichever screen gets there.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import type { AccessValue } from '../context/accessValue';
import { isCalmLandingRoute } from '../lib/access/accessLandingRoutes';
import { isLaunchTakeoverUp, useLaunchTakeoverUp } from '../lib/access/launchTakeoverHold';

/** After the arrival conditions hold, give Home a beat to paint its number before the notice covers it. */
export const ARRIVAL_DELAY_MS = 900;
/** The same, on the visit that says "Plan saved.": let the drawn check finish first. */
export const SAVED_NOTICE_ARRIVAL_DELAY_MS = 1600;

export const arrivalStampKey = (userId: string) => `access:offer-autoshown:v1:${userId}`;
export const arrivalReadKey = (userId: string) => `access:home-arrival-read:v1:${userId}`;

type ArrivalAccess = Pick<AccessValue, 'enabled' | 'phase' | 'autoStartArmed' | 'startPending' | 'openStart' | 'refresh'>;

/**
 * True while Home must not add a second Pro message: the first read is running,
 * a "not decided yet" answer is being asked again, or the start is armed and its
 * notice is about to open (pure; the pilot being off holds nothing).
 */
export function holdsUpsells(access: Pick<ArrivalAccess, 'enabled' | 'phase' | 'startPending' | 'autoStartArmed'>): boolean {
    return access.enabled && (access.phase === 'loading' || access.startPending || access.autoStartArmed);
}

/**
 * Foreground, as far as the OS says. Only an explicit background or inactive state
 * (the app switcher, a system sheet, the lock screen) blocks the notice; a state
 * the platform has not reported yet is treated as foreground, and the change
 * listener corrects it the moment it reports.
 */
function isAppActive(): boolean {
    const state = AppState.currentState as string | null | undefined;
    return state !== 'background' && state !== 'inactive';
}

/** Accounts whose start notice already opened in this app session (one automatic opening each). */
const openedThisSession = new Set<string>();
/** Accounts whose arrival re-read already ran in this app session. */
const refreshedThisSession = new Set<string>();

/** Claim this session's one automatic opening for the account (Home or a landing screen). False if it is taken. */
function claimArrivalOpening(userId: string): boolean {
    if (openedThisSession.has(userId)) return false;
    openedThisSession.add(userId);
    return true;
}

/** Tests only: forget this session's openings. */
export function resetHomeArrivalSession(): void {
    openedThisSession.clear();
    refreshedThisSession.clear();
}

export interface HomeAccessArrivalInput {
    userId: string | null | undefined;
    access: ArrivalAccess;
    isFocused: boolean;
    /** Home's own blocking-modal check, read live when the timer fires. */
    hasBlockingModal: () => boolean;
    delayMs?: number;
}

export function useHomeAccessArrival({ userId, access, isFocused, hasBlockingModal, delayMs = ARRIVAL_DELAY_MS }: HomeAccessArrivalInput): { holdUpsells: boolean } {
    const accessRef = useRef(access);
    accessRef.current = access;
    const focusedRef = useRef(isFocused);
    focusedRef.current = isFocused;
    const blockingRef = useRef(hasBlockingModal);
    blockingRef.current = hasBlockingModal;
    const openedForRef = useRef<string | null>(null);

    // Re-arm when the app comes back to the foreground (the timer below never fires in the background).
    const [appActive, setAppActive] = useState(isAppActive);
    useEffect(() => {
        const sub = AppState.addEventListener('change', (next) => setAppActive(next !== 'background' && next !== 'inactive'));
        return () => sub.remove();
    }, []);

    const enabled = access.enabled;
    const armed = access.autoStartArmed;
    const takeoverUp = useLaunchTakeoverUp();

    // First arrival: ask the server again once, in case the Save screen's read was a not-decided-yet answer.
    useEffect(() => {
        if (!userId || !enabled || !isFocused || refreshedThisSession.has(userId)) return;
        refreshedThisSession.add(userId);
        void (async () => {
            const done = await AsyncStorage.getItem(arrivalReadKey(userId)).catch(() => null);
            if (done) return;
            await AsyncStorage.setItem(arrivalReadKey(userId), String(Date.now())).catch(() => {});
            await accessRef.current.refresh();
        })().catch(() => { /* the provider's own retries still run */ });
    }, [userId, enabled, isFocused]);

    // The automatic opening.
    useEffect(() => {
        if (!userId || !armed || !isFocused || !appActive || takeoverUp || openedThisSession.has(userId)) return;
        if (blockingRef.current()) return; // re-runs when any dashboard modal opens or closes
        let cancelled = false;
        let timer: ReturnType<typeof setTimeout> | null = null;
        void AsyncStorage.getItem(arrivalStampKey(userId)).catch(() => null).then((seen) => {
            if (cancelled) return;
            timer = setTimeout(() => {
                if (cancelled || openedThisSession.has(userId)) return;
                const now = accessRef.current;
                if (!now.autoStartArmed) return;
                if (!focusedRef.current || !isAppActive() || blockingRef.current() || isLaunchTakeoverUp()) return;
                if (!claimArrivalOpening(userId)) return;
                openedForRef.current = userId;
                now.openStart(seen ? 'home_retry' : 'home_first_visit');
            }, delayMs);
        });
        return () => {
            cancelled = true;
            if (timer) clearTimeout(timer);
        };
    }, [userId, armed, isFocused, appActive, takeoverUp, hasBlockingModal, delayMs]);

    // Terminal state: no longer armed after Home opened the notice (started, refused or failed).
    useEffect(() => {
        const opened = openedForRef.current;
        if (!opened || armed) return;
        openedForRef.current = null;
        // Another account signed in meanwhile: that is not this notice finishing.
        if (opened !== userId) return;
        void AsyncStorage.setItem(arrivalStampKey(opened), String(Date.now())).catch(() => {});
    }, [armed, userId]);

    return { holdUpsells: holdsUpsells({ enabled, phase: access.phase, startPending: access.startPending, autoStartArmed: armed }) };
}

/** A landing screen waits a little longer than Home: the route must hold still before the notice covers it. */
export const LANDING_ARRIVAL_DELAY_MS = 1500;

export interface LandingAccessArrivalInput {
    userId: string | null | undefined;
    access: Pick<AccessValue, 'autoStartArmed' | 'openStart'>;
    /** expo-router segments of the current route. */
    segments: readonly string[];
    /** Something root-level owns the screen: the vault is locked, the splash is up, a quick-add sheet is open. */
    busy: boolean;
    delayMs?: number;
}

/**
 * The start notice for a launch that does not land on Home (stream I). Opens it
 * once per session (shared with Home) when the automatic start is armed, the
 * current route is a calm, read-only screen (isCalmLandingRoute), the route has
 * held still for `delayMs`, the app is active, nothing root-level is up and no
 * launch takeover is showing. Home is never a landing route here: it runs
 * useHomeAccessArrival with its own dashboard-modal check. Same terminal stamp
 * as Home, so the next opening is labelled a retry.
 */
export function useLandingAccessArrival({ userId, access, segments, busy, delayMs = LANDING_ARRIVAL_DELAY_MS }: LandingAccessArrivalInput): void {
    const accessRef = useRef(access);
    accessRef.current = access;
    const busyRef = useRef(busy);
    busyRef.current = busy;
    const openedForRef = useRef<string | null>(null);
    const takeoverUp = useLaunchTakeoverUp();

    const [appActive, setAppActive] = useState(isAppActive);
    useEffect(() => {
        const sub = AppState.addEventListener('change', (next) => setAppActive(next !== 'background' && next !== 'inactive'));
        return () => sub.remove();
    }, []);

    const armed = access.autoStartArmed;
    const calm = isCalmLandingRoute(segments);
    // Any navigation restarts the wait: the notice only covers a screen someone has stopped on.
    const routeKey = segments.join('/');

    useEffect(() => {
        if (!userId || !armed || !calm || busy || !appActive || takeoverUp || openedThisSession.has(userId)) return;
        let cancelled = false;
        let timer: ReturnType<typeof setTimeout> | null = null;
        void AsyncStorage.getItem(arrivalStampKey(userId)).catch(() => null).then((seen) => {
            if (cancelled) return;
            timer = setTimeout(() => {
                if (cancelled) return;
                const now = accessRef.current;
                if (!now.autoStartArmed || !isAppActive() || busyRef.current || isLaunchTakeoverUp()) return;
                if (!claimArrivalOpening(userId)) return;
                openedForRef.current = userId;
                now.openStart(seen ? 'landing_retry' : 'landing_first_visit');
            }, delayMs);
        });
        return () => {
            cancelled = true;
            if (timer) clearTimeout(timer);
        };
    }, [userId, armed, calm, routeKey, busy, appActive, takeoverUp, delayMs]);

    useEffect(() => {
        const opened = openedForRef.current;
        if (!opened || armed) return;
        openedForRef.current = null;
        if (opened !== userId) return;
        void AsyncStorage.setItem(arrivalStampKey(opened), String(Date.now())).catch(() => {});
    }, [armed, userId]);
}
