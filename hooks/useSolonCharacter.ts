/**
 * hooks/useSolonCharacter.ts
 *
 * One shared, in-memory copy of profiles.solon_character so the Roast Me
 * sheet, the Solon chat header, the call screen and the Profile row all agree
 * without each refetching. Loaded once per signed-in user, written
 * optimistically with rollback (the same idiom as the coaching-style row in
 * app/(tabs)/profile.tsx).
 *
 * The server (gemini-proxy, tts-stream) reads the column itself; this hook
 * only keeps the UI honest and hands the id to TTS requests.
 */

import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { Analytics } from '@/lib/analytics';
import {
    DEFAULT_SOLON_CHARACTER,
    normalizeSolonCharacter,
    type SolonCharacter,
    type SolonCharacterSource,
} from '@/lib/solonCharacter';
import { supabase } from '@/lib/supabase';

type State = { userId: string | null; character: SolonCharacter; loaded: boolean };

let state: State = { userId: null, character: DEFAULT_SOLON_CHARACTER, loaded: false };
const listeners = new Set<() => void>();
let loadPromise: Promise<void> | null = null;
// Bumped on every write. A profile read that started BEFORE a write must not
// land its stale value over the user's fresh pick (cold-start into the chat,
// pick a character while the first select is still in flight).
let writeEpoch = 0;

function emit(next: State) {
    state = next;
    listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
}

function getSnapshot() {
    return state;
}

/** Test seam + sign-out reset. */
export function resetSolonCharacterStore() {
    state = { userId: null, character: DEFAULT_SOLON_CHARACTER, loaded: false };
    loadPromise = null;
    writeEpoch = 0;
}

/** Shared by the hook and the Siri call entry point, which primes the greeting. */
export async function loadSolonCharacter(userId: string): Promise<void> {
    if (state.userId === userId && state.loaded) return;
    if (loadPromise && state.userId === userId) return loadPromise;
    emit({ userId, character: state.userId === userId ? state.character : DEFAULT_SOLON_CHARACTER, loaded: false });
    const epochAtStart = writeEpoch;
    // Declared before the async body runs so the finally block can compare
    // against it; the assignment below happens before the first await resolves.
    let thisLoad: Promise<void> | null = null;
    const run = async (): Promise<void> => {
        try {
            const { data, error } = await supabase
                .from('profiles')
                .select('solon_character')
                .eq('id', userId)
                .maybeSingle();
            if (error) throw error;
            if (state.userId !== userId) return; // user changed mid-flight
            if (writeEpoch !== epochAtStart) {
                // The user picked something while we were reading; their pick
                // is already in state and on its way to the DB. Keep it.
                emit({ ...state, loaded: true });
                return;
            }
            emit({ userId, character: normalizeSolonCharacter(data?.solon_character), loaded: true });
        } catch {
            if (state.userId === userId) emit({ ...state, loaded: true });
        } finally {
            if (loadPromise === thisLoad) loadPromise = null;
        }
    };
    thisLoad = run();
    loadPromise = thisLoad;
    return thisLoad;
}

/**
 * Write the character. Resolves once the row is written (or rolled back) so a
 * caller that fires a prompt next — the roast — can await it and be sure the
 * server reads the new value. Never throws; on failure the previous value is
 * restored and `false` is returned.
 */
export async function setSolonCharacter(
    userId: string,
    next: SolonCharacter,
    source: SolonCharacterSource,
): Promise<boolean> {
    const prev = state.userId === userId ? state.character : DEFAULT_SOLON_CHARACTER;
    if (prev === next && state.loaded) return true;
    writeEpoch += 1;
    emit({ userId, character: next, loaded: true });
    const { error } = await supabase
        .from('profiles')
        .update({ solon_character: next })
        .eq('id', userId);
    if (error) {
        if (__DEV__) console.warn('[solonCharacter] write failed', error.message);
        if (state.userId === userId) emit({ userId, character: prev, loaded: true });
        return false;
    }
    try { Analytics.solonCharacterSet({ character: next, source }); } catch { /* best-effort */ }
    return true;
}

export function useSolonCharacter(userId: string | null | undefined): {
    character: SolonCharacter;
    loaded: boolean;
    setCharacter: (next: SolonCharacter, source: SolonCharacterSource) => Promise<boolean>;
} {
    const snap = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);

    useEffect(() => {
        if (userId) void loadSolonCharacter(userId);
    }, [userId]);

    const setCharacter = useCallback(
        (next: SolonCharacter, source: SolonCharacterSource) =>
            userId ? setSolonCharacter(userId, next, source) : Promise.resolve(false),
        [userId],
    );

    const mine = userId != null && snap.userId === userId;
    return {
        character: mine ? snap.character : DEFAULT_SOLON_CHARACTER,
        loaded: mine ? snap.loaded : false,
        setCharacter,
    };
}

/** Non-hook read for imperative call sites (TTS options builders). */
export function currentSolonCharacter(userId?: string | null): SolonCharacter {
    if (userId && state.userId !== userId) return DEFAULT_SOLON_CHARACTER;
    return state.character;
}
