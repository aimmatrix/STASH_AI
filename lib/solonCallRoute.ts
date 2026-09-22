/**
 * One place that opens the Solon call screen. `/solon-call` is pushed from the
 * chat, dashboard, assistant, lifecycle pushes and Siri; a double tap (or a push
 * arriving mid-call) used to mount a SECOND call screen over the first, and the
 * first one's unmount then tore down the recorder the second was using.
 */

let mountedCalls = 0;
// A tap pushes before the screen mounts, so two taps ~200ms apart both saw
// "nothing mounted". Hold the door from push until mount (or a short timeout
// if the push never lands, e.g. a paywall intercepts it).
let pushInFlightUntil = 0;
export const SOLON_CALL_PUSH_SETTLE_MS = 1_500;

/** Called by the call screen on mount. Returns the matching unmount. */
export function markSolonCallMounted(): () => void {
    mountedCalls += 1;
    pushInFlightUntil = 0;
    let done = false;
    return () => {
        if (done) return;
        done = true;
        mountedCalls = Math.max(0, mountedCalls - 1);
    };
}

export function isSolonCallMounted(): boolean {
    return mountedCalls > 0 || Date.now() < pushInFlightUntil;
}

export type SolonCallPath = '/solon-call' | '/solon-call?freeCall=1';

export function solonCallPath(isFreeCall: boolean): SolonCallPath {
    return isFreeCall ? '/solon-call?freeCall=1' : '/solon-call';
}

/**
 * Push the call screen unless one is already mounted. Returns whether it pushed
 * so callers can skip side effects (haptics, analytics) on the ignored tap.
 */
export function pushSolonCall(push: (path: SolonCallPath) => void, isFreeCall: boolean): boolean {
    if (isSolonCallMounted()) return false;
    pushInFlightUntil = Date.now() + SOLON_CALL_PUSH_SETTLE_MS;
    push(solonCallPath(isFreeCall));
    return true;
}

/** Test seam. */
export function resetSolonCallMounts(): void {
    mountedCalls = 0;
    pushInFlightUntil = 0;
}
