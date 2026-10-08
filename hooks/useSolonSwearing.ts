/**
 * hooks/useSolonSwearing.ts
 *
 * One shared, in-memory copy of "Let Solon swear"
 * (profiles.solon_swearing_confirmed_at, see lib/solonSwearing.ts), so the
 * Solon chat sheet and the call sheet agree without each refetching. Loaded
 * once per signed-in user; written optimistically with rollback.
 *
 * Simpler than useCoachIntensity on purpose: it is one switch, and the switch
 * is disabled while a write is in flight, so there is never a queued pick.
 * Turning it ON writes now() — the caller only does that after the user said
 * "Yes, I'm 18+". Turning it OFF writes NULL. Writes are `update().eq('id')`,
 * never an upsert (a profiles upsert from the client is a 42501 here).
 *
 * The server reads the column itself; this hook only keeps the UI honest. A
 * failed read leaves the switch off and "not loaded", and the next mount
 * retries; a missing column (migration not applied) reads the same way.
 */

import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { Alert } from 'react-native';
import { track } from '@/lib/analytics';
import { translateUiString } from '@/lib/i18n/translationStore';
import { isSwearingOn, SOLON_SWEAR_SAVE_ERROR } from '@/lib/solonSwearing';
import { supabase } from '@/lib/supabase';

type State = {
    userId: string | null;
    on: boolean;
    loaded: boolean;
    saving: boolean;
};

const INITIAL: State = { userId: null, on: false, loaded: false, saving: false };

let state: State = INITIAL;
const listeners = new Set<() => void>();
let loadPromise: Promise<void> | null = null;
// Bumped by every reset (sign-out): a read or write that finishes after one belongs to a dead session.
let generation = 0;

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

/** Test seam + sign-out reset (context/AuthContext.tsx). */
export function resetSolonSwearingStore() {
    generation += 1;
    state = INITIAL;
    loadPromise = null;
    listeners.forEach((l) => l());
}

/** Read the column once per user. Never throws. */
export async function loadSolonSwearing(userId: string): Promise<void> {
    if (state.userId === userId && state.loaded) return;
    if (loadPromise && state.userId === userId) return loadPromise;
    if (state.userId !== userId) emit({ ...INITIAL, userId });
    const gen = generation;
    const run = async (): Promise<void> => {
        try {
            const { data, error } = await supabase
                .from('profiles')
                .select('solon_swearing_confirmed_at')
                .eq('id', userId)
                .maybeSingle();
            if (error) throw error;
            // Signed out, switched account, or the user flipped the switch while we read: keep theirs.
            if (gen !== generation || state.userId !== userId || state.saving) return;
            const value = (data as { solon_swearing_confirmed_at?: unknown } | null)?.solon_swearing_confirmed_at;
            emit({ ...state, on: isSwearingOn(value), loaded: true });
        } catch {
            // Stays off and not loaded; the next mount retries.
        } finally {
            loadPromise = null;
        }
    };
    loadPromise = run();
    return loadPromise;
}

/**
 * Turn swearing on (only after the 18+ answer) or off. Resolves `true` once
 * stored. A failed write restores the previous value, shows one alert, and
 * resolves `false`. A call while another write is in flight is ignored.
 */
export async function setSolonSwearing(userId: string, on: boolean): Promise<boolean> {
    if (state.userId === userId && state.saving) return false;
    const prev = state.userId === userId ? state.on : false;
    const gen = generation;
    emit({ ...state, userId, on, saving: true });
    let failure: string | null = null;
    try {
        const { error } = await supabase
            .from('profiles')
            .update({ solon_swearing_confirmed_at: on ? new Date().toISOString() : null })
            .eq('id', userId);
        if (error) failure = error.message || 'write failed';
    } catch (e) {
        failure = e instanceof Error ? (e.message || 'write failed') : String(e);
    }
    if (gen !== generation || state.userId !== userId) return false;
    if (failure !== null) {
        if (__DEV__) console.warn('[solonSwearing] write failed', failure);
        emit({ ...state, on: prev, saving: false });
        Alert.alert(translateUiString(SOLON_SWEAR_SAVE_ERROR));
        return false;
    }
    emit({ ...state, on, loaded: true, saving: false });
    try { track('solon_swearing_set', { on }); } catch { /* best-effort */ }
    return true;
}

export function useSolonSwearing(userId: string | null | undefined): {
    on: boolean;
    loaded: boolean;
    saving: boolean;
    setOn: (on: boolean) => Promise<boolean>;
} {
    const snap = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);

    // Keyed on the id, never the auth `user` object (a token refresh would refire it).
    useEffect(() => {
        if (userId) void loadSolonSwearing(userId);
    }, [userId]);

    const setOn = useCallback(
        (on: boolean) => (userId ? setSolonSwearing(userId, on) : Promise.resolve(false)),
        [userId],
    );

    const mine = userId != null && snap.userId === userId;
    return {
        on: mine ? snap.on : false,
        loaded: mine ? snap.loaded : false,
        saving: mine ? snap.saving : false,
        setOn,
    };
}
