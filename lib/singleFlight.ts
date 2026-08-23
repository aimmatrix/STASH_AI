// lib/singleFlight.ts — one shared re-entry guard for mutation handlers.
//
// The codebase has ~10 bespoke versions of this (boolean flags, refs, Maps —
// see challengeStore, referral, subscription, useDashboardData…), and the two
// money-logging sheets guarded with `loading` STATE, which is async: a fast
// double-tap lands twice before the disabling re-render commits. A guard for
// a double-tap must claim synchronously, in the same JS tick as the first
// call — that's the whole job of this module.
//
// Two shapes, one mechanism:
//
//   const submit = makeSingleFlight(async () => { … });   // module/handler scope
//   submit(); submit();   // second call returns the FIRST call's promise
//
//   const guard = useSingleFlight();                       // component scope
//   <Pressable onPress={() => guard(() => handleSave())} />
//
// The claim clears in `finally`, so a failed attempt can be retried — this
// dedupes CONCURRENT invocations only. Cross-attempt idempotency (retry after
// a lost response) is the server's job: see lib/txnIdempotency.ts.

import { useRef } from 'react';

/** Wrap an async fn so concurrent calls share the first call's promise. */
export function makeSingleFlight<Args extends unknown[], R>(
    fn: (...args: Args) => Promise<R>,
): (...args: Args) => Promise<R> {
    let inFlight: Promise<R> | null = null;
    return (...args: Args) => {
        if (inFlight) return inFlight;
        inFlight = (async () => fn(...args))().finally(() => {
            inFlight = null;
        });
        return inFlight;
    };
}

/** Keyed variant for callers juggling several independent operations. */
export function makeKeyedSingleFlight<R>(): (key: string, fn: () => Promise<R>) => Promise<R> {
    const inFlight = new Map<string, Promise<R>>();
    return (key, fn) => {
        const existing = inFlight.get(key);
        if (existing) return existing;
        const p = (async () => fn())().finally(() => {
            inFlight.delete(key);
        });
        inFlight.set(key, p);
        return p;
    };
}

/**
 * Hook form: returns a stable guard. `guard(fn)` runs fn unless a previous
 * guarded call on this component is still in flight — in that case it returns
 * that call's promise and fn never runs. Ref-based: the claim happens in the
 * same tick as the tap, before any re-render.
 */
export function useSingleFlight(): <R>(fn: () => Promise<R>) => Promise<R> {
    const inFlightRef = useRef<Promise<unknown> | null>(null);
    const guardRef = useRef(<R,>(fn: () => Promise<R>): Promise<R> => {
        if (inFlightRef.current) return inFlightRef.current as Promise<R>;
        const p = (async () => fn())().finally(() => {
            inFlightRef.current = null;
        });
        inFlightRef.current = p;
        return p;
    });
    return guardRef.current;
}
