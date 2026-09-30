/**
 * hooks/useCoachIntensity.ts
 *
 * One shared, in-memory copy of profiles.coach_intensity ("Solon's style":
 * Gentle / Balanced / Roast me, plus the legacy stored 'direct', which the new
 * UI never writes) so the dashboard card, the Profile row and the
 * Solon chat sheet always agree without each refetching. Loaded once per
 * signed-in user, written optimistically with rollback — the same shape as
 * hooks/useSolonCharacter.ts.
 *
 * The server (gemini-proxy) reads the column itself; this hook only keeps the
 * UI honest. Writes are `update().eq('id')`, never an upsert (a profiles
 * upsert from the client is a 42501 in this project).
 *
 * LAST PICK WINS. The Solon chat's Style segments stay tappable while a write
 * is in flight, so a quick Gentle -> Roast me must not lose the second tap.
 * One write runs at a time; a pick made meanwhile is remembered (the newest
 * one only: earlier queued picks are coalesced away), shown at once, and
 * written right after the in-flight write if it differs from what that write
 * stored. So a double tap is at most two writes, and the DB ends on the last
 * pick. A failed write rolls back to the last level KNOWN to be stored and
 * drops whatever was still queued (one alert, not one per tap).
 *
 * `setCoachIntensity` takes one of the three CHOICES (never the legacy
 * 'direct') and resolves `true` once THIS call's level has been written (by its
 * own write, or the one it coalesced into), or immediately when it is already
 * the stored level. A stored legacy 'direct' never equals a choice, so any tap
 * on a card row writes: there is no no-op tap against 'direct'. It resolves
 * `false` if the write never happens: it failed, a later pick replaced it, or
 * the store was reset (sign-out).
 * The two card callers lock their rows while `saving` is set, so they can
 * never be replaced and close on `true`; the chat segments fire and forget.
 */

import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { Alert } from 'react-native';
import { track } from '@/lib/analytics';
import {
    COACH_STYLE_SAVE_ERROR,
    DEFAULT_COACH_INTENSITY,
    normalizeCoachIntensity,
    type CoachIntensity,
    type CoachIntensityChoice,
    type CoachIntensitySource,
} from '@/lib/coachIntensity';
import { translateUiString } from '@/lib/i18n/translationStore';
import { supabase } from '@/lib/supabase';

type State = {
    userId: string | null;
    /**
     * What the UI shows: the newest pick while a write is pending, else what is
     * stored (which can be the legacy 'direct', ticked nowhere).
     */
    level: CoachIntensity;
    /** True once `level` is known to match the DB (read, or successfully written). */
    loaded: boolean;
    /**
     * The newest level picked but not yet stored (in flight or queued), or
     * null when nothing is pending. The card locks its rows while this is set
     * and rings the row that will end up ticked.
     */
    saving: CoachIntensityChoice | null;
};

const INITIAL: State = { userId: null, level: DEFAULT_COACH_INTENSITY, loaded: false, saving: null };

type Pick = { level: CoachIntensityChoice; source: CoachIntensitySource };
type Waiter = { level: CoachIntensityChoice; resolve: (ok: boolean) => void };

/** The one write loop that is running: a write in flight plus at most one queued pick. */
type Pump = {
    userId: string;
    /** `generation` when it started; a sign-out reset makes it stale. */
    generation: number;
    /** The last level known to be in the DB: where a failed write rolls back to. */
    stored: CoachIntensity;
    /** The write in flight. */
    writing: Pick;
    /** The newest pick made while `writing` was in flight; earlier ones are dropped. */
    queued: Pick | null;
    waiters: Waiter[];
};

let state: State = INITIAL;
const listeners = new Set<() => void>();
let loadPromise: Promise<void> | null = null;
let pump: Pump | null = null;
// Bumped by every reset (sign-out). A write that finishes after one belongs to
// a dead session: it emits nothing, queues nothing and tracks nothing.
let generation = 0;
// Bumped when a write starts. A profile read that started BEFORE a write must
// not land its stale value over the user's fresh pick.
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

/** Resolve every waiter whose level was just written; keep the rest waiting. */
function resolveWritten(p: Pump, written: CoachIntensityChoice) {
    const rest: Waiter[] = [];
    for (const w of p.waiters) {
        if (w.level === written) w.resolve(true);
        else rest.push(w);
    }
    p.waiters = rest;
}

/** Whoever is still waiting was never written: failed, replaced, or reset. */
function dropWaiters(p: Pump) {
    const left = p.waiters;
    p.waiters = [];
    left.forEach((w) => w.resolve(false));
}

/** Test seam + sign-out reset (context/AuthContext.tsx). Also drops the write queue. */
export function resetCoachIntensityStore() {
    generation += 1;
    const dead = pump;
    pump = null;
    state = INITIAL;
    loadPromise = null;
    writeEpoch = 0;
    listeners.forEach((l) => l());
    // After the state reset, so a caller resuming on `false` sees a clean store.
    if (dead) dropWaiters(dead);
}

/** Read the column once per user. Never throws; a failed read stays "not loaded" so the next mount retries. */
export async function loadCoachIntensity(userId: string): Promise<void> {
    if (state.userId === userId && state.loaded) return;
    if (loadPromise && state.userId === userId) return loadPromise;
    const same = state.userId === userId;
    emit({
        userId,
        level: same ? state.level : DEFAULT_COACH_INTENSITY,
        loaded: false,
        saving: same ? state.saving : null,
    });
    const epochAtStart = writeEpoch;
    // Declared before the async body runs so the finally block can compare
    // against it; the assignment below happens before the first await resolves.
    let thisLoad: Promise<void> | null = null;
    const run = async (): Promise<void> => {
        try {
            const { data, error } = await supabase
                .from('profiles')
                .select('coach_intensity')
                .eq('id', userId)
                .maybeSingle();
            if (error) throw error;
            if (state.userId !== userId) return; // user changed mid-flight
            // The user picked something while we were reading: their pick is
            // already in state and on its way to the DB. Keep it; the write's
            // own outcome decides `loaded`.
            if (writeEpoch !== epochAtStart || state.saving !== null) return;
            emit({ ...state, level: normalizeCoachIntensity(data?.coach_intensity), loaded: true });
        } catch {
            // Leave `loaded` false: the card still shows the default, and the
            // next mount tries again. A tap on the default is then a real
            // write rather than a no-op against an unknown stored value.
        } finally {
            if (loadPromise === thisLoad) loadPromise = null;
        }
    };
    thisLoad = run();
    loadPromise = thisLoad;
    return thisLoad;
}

/** One `update().eq('id')`. Never throws: a rejected call is a failed write, so the loop cannot wedge. */
async function writeLevel(userId: string, level: CoachIntensityChoice): Promise<string | null> {
    try {
        const { error } = await supabase
            .from('profiles')
            .update({ coach_intensity: level })
            .eq('id', userId);
        return error ? (error.message || 'write failed') : null;
    } catch (e) {
        return e instanceof Error ? (e.message || 'write failed') : String(e);
    }
}

/** Drain the pump: write, then write the newest queued pick if it differs, until nothing is pending. */
async function runPump(p: Pump): Promise<void> {
    for (;;) {
        writeEpoch += 1;
        const { level, source } = p.writing;
        const failure = await writeLevel(p.userId, level);

        // Signed out (or swapped account) while the write was in flight: the
        // session is gone, so no state, no follow-up write, no event, no alert.
        if (p.generation !== generation) {
            dropWaiters(p);
            return;
        }

        if (failure !== null) {
            if (__DEV__) console.warn('[coachIntensity] write failed', failure);
            if (pump === p) pump = null;
            if (state.userId === p.userId) {
                // Back to the last level known to be stored, whatever was picked since.
                emit({ ...state, level: p.stored, saving: null });
                Alert.alert(translateUiString(COACH_STYLE_SAVE_ERROR));
            }
            dropWaiters(p);
            return;
        }

        p.stored = level;
        const queued = p.queued;
        p.queued = null;
        // A queued pick equal to what was just written needs no second write.
        const followUp = queued !== null && queued.level !== level ? queued : null;
        if (state.userId === p.userId) {
            emit(followUp
                // The newest pick stays shown and `saving` stays on it.
                ? { ...state, loaded: true }
                : { ...state, level, loaded: true, saving: null });
        }
        if (followUp === null && pump === p) pump = null;
        try { track('coach_style_set', { level, source }); } catch { /* best-effort */ }
        resolveWritten(p, level);
        if (followUp === null) {
            dropWaiters(p); // anyone left was replaced by a later pick and never written
            return;
        }
        p.writing = followUp;
    }
}

/**
 * Pick the level; the latest pick wins (see the header). Resolves as described
 * there. Never throws; a failed write restores the last stored value, shows
 * one short alert, and resolves `false`. Picking the value that is already
 * stored, with nothing pending, is a successful no-op: nothing is written and
 * no event fires.
 */
export function setCoachIntensity(
    userId: string,
    next: CoachIntensityChoice,
    source: CoachIntensitySource,
): Promise<boolean> {
    const running = pump;
    if (running) {
        // One account per session (sign-out resets); ignore a stray other id.
        if (running.userId !== userId) return Promise.resolve(false);
        running.queued = { level: next, source };
        if (state.userId === userId) emit({ ...state, level: next, saving: next });
        return new Promise<boolean>((resolve) => { running.waiters.push({ level: next, resolve }); });
    }
    const same = state.userId === userId;
    const prev = same ? state.level : DEFAULT_COACH_INTENSITY;
    if (same && prev === next && state.loaded) return Promise.resolve(true);
    const p: Pump = {
        userId,
        generation,
        stored: prev,
        writing: { level: next, source },
        queued: null,
        waiters: [],
    };
    pump = p;
    const done = new Promise<boolean>((resolve) => { p.waiters.push({ level: next, resolve }); });
    emit({ userId, level: next, loaded: same ? state.loaded : false, saving: next });
    runPump(p).catch(() => {
        // Defensive: nothing in the loop should throw, but a wedged pump would
        // lock every card row for the rest of the session.
        if (pump === p) pump = null;
        if (p.generation === generation && state.userId === p.userId) {
            emit({ ...state, level: p.stored, saving: null });
        }
        dropWaiters(p);
    });
    return done;
}

export function useCoachIntensity(userId: string | null | undefined): {
    level: CoachIntensity;
    loaded: boolean;
    /** The newest level picked but not yet stored, or null. */
    saving: CoachIntensityChoice | null;
    /** Latest pick wins; resolves `true` once this level has been written. */
    setLevel: (next: CoachIntensityChoice, source: CoachIntensitySource) => Promise<boolean>;
} {
    const snap = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);

    // Keyed on the id, never the auth `user` object: a token refresh hands out
    // a new object and would refire this.
    useEffect(() => {
        if (userId) void loadCoachIntensity(userId);
    }, [userId]);

    const setLevel = useCallback(
        (next: CoachIntensityChoice, source: CoachIntensitySource) =>
            userId ? setCoachIntensity(userId, next, source) : Promise.resolve(false),
        [userId],
    );

    const mine = userId != null && snap.userId === userId;
    return {
        level: mine ? snap.level : DEFAULT_COACH_INTENSITY,
        loaded: mine ? snap.loaded : false,
        saving: mine ? snap.saving : null,
        setLevel,
    };
}
