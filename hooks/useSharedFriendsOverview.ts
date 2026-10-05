// hooks/useSharedFriendsOverview.ts
//
// ONE friends overview for everything on Home that reads it (the Friends tile
// and the friend-request card). useFriends gives every caller its own RPC
// stream and its own realtime channel; two of them on Home doubled both.
//
// A module-level store, one per signed-in user id, shared by every mount:
//   - ref-counted: the first mount opens ONE realtime channel and ONE AppState
//     listener and starts the first fetch; the last unmount closes both. The
//     cached numbers stay, so remounting Home shows them at once and refreshes
//     in the background.
//   - single-flight: a refresh while one is in flight sets a "rerun" flag, and
//     exactly one more fetch runs when the current one ends. Mount, SUBSCRIBED,
//     focus and realtime bursts coalesce, and responses can never land out of
//     order.
//   - per user: a different signed-in id resets the store, so the previous
//     user's friends are never shown, and `loaded` starts false again.
//   - the last unmount abandons a fetch still in flight; a remount starts a
//     fresh one and the stale answer is dropped.
//
// The channel topic is owned by this store alone (supabase.channel() dedupes by
// topic, so two consumers must never share one); it carries a counter so a
// remount can never pick up a channel that is still being removed.
//
// Same error semantics as useFriends: a failed load sets `error` and empties
// `data`. Friends screens that need their own list keep using useFriends.

import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { AppState, type NativeEventSubscription } from 'react-native';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import type { FriendsOverview } from './useFriends';

interface OverviewState {
    data: FriendsOverview;
    loading: boolean;
    error: string | null;
    /** True once a load has succeeded for this user, and it stays true across
     *  later refetches and failures (a failure shows through `error`). The tile
     *  says nothing about friends until this is true. */
    loaded: boolean;
}

const EMPTY: FriendsOverview = { friends: [], incoming_pending: [], outgoing_pending: [] };
const INITIAL: OverviewState = { data: EMPTY, loading: true, error: null, loaded: false };
/** Signed out: nothing to load, nothing pending. */
const SIGNED_OUT: OverviewState = { data: EMPTY, loading: false, error: null, loaded: false };

let storeUser: string | null = null;
let state: OverviewState = INITIAL;
/** True after a load succeeded and until one fails: only then does a refetch
 *  stay quiet (loading stays false) instead of flipping the tile back. */
let hasLoadedOk = false;
let refCount = 0;
let generation = 0;
let runPromise: Promise<void> | null = null;
let rerun = false;
let channelSeq = 0;
let channel: ReturnType<typeof supabase.channel> | null = null;
let appStateSub: NativeEventSubscription | null = null;
const listeners = new Set<() => void>();

function setState(next: OverviewState) {
    state = next;
    listeners.forEach((fn) => fn());
}

async function fetchOnce(gen: number): Promise<void> {
    if (!hasLoadedOk && !state.loading) setState({ ...state, loading: true });
    try {
        const { data: res, error: err } = await supabase.rpc('list_friends_overview');
        if (gen !== generation) return;
        if (err || !res) {
            hasLoadedOk = false;
            setState({ data: EMPTY, loading: false, error: err?.message ?? 'Could not load friends', loaded: state.loaded });
        } else if (res.error) {
            hasLoadedOk = false;
            setState({ data: EMPTY, loading: false, error: String(res.error), loaded: state.loaded });
        } else {
            hasLoadedOk = true;
            setState({
                data: {
                    friends: res.friends ?? [],
                    incoming_pending: res.incoming_pending ?? [],
                    outgoing_pending: res.outgoing_pending ?? [],
                },
                loading: false,
                error: null,
                loaded: true,
            });
        }
    } catch (e) {
        if (gen !== generation) return;
        hasLoadedOk = false;
        setState({ data: EMPTY, loading: false, error: e instanceof Error ? e.message : 'Network error', loaded: state.loaded });
    }
}

/** Fetch the overview. While one is in flight this only asks for one more run
 *  after it, and resolves once that run is done. */
function refreshOverview(): Promise<void> {
    // Nobody is mounted (a late callback from a channel being removed): do not
    // start a fetch nobody asked for, which a remount would then join.
    if (!storeUser || refCount === 0) return Promise.resolve();
    if (runPromise) {
        rerun = true;
        return runPromise;
    }
    const gen = generation;
    let mine: Promise<void> | null = null;
    mine = (async () => {
        try {
            do {
                rerun = false;
                await fetchOnce(gen);
            } while (rerun && gen === generation);
        } finally {
            if (runPromise === mine) runPromise = null;
        }
    })();
    runPromise = mine;
    return mine;
}

function openLive(uid: string) {
    // Callbacks can still arrive after removeChannel (or the AppState
    // unsubscribe) has begun, or after the user changed. Each one does nothing
    // unless this exact attachment is still live.
    const gen = generation;
    const live = () => gen === generation && storeUser === uid && refCount > 0;
    const onChange = () => { if (live()) void refreshOverview(); };
    channel = supabase
        .channel(`friend_requests_shared:${uid}:${++channelSeq}`)
        .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'friend_requests', filter: `sender_id=eq.${uid}` },
            onChange,
        )
        .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'friend_requests', filter: `recipient_id=eq.${uid}` },
            onChange,
        )
        .subscribe((status) => { if (status === 'SUBSCRIBED' && live()) void refreshOverview(); });
    appStateSub = AppState.addEventListener('change', (next) => {
        if (next === 'active' && live()) void refreshOverview();
    });
}

function closeLive() {
    if (channel) void supabase.removeChannel(channel);
    channel = null;
    appStateSub?.remove();
    appStateSub = null;
}

function resetFor(uid: string | null) {
    storeUser = uid;
    state = INITIAL;
    hasLoadedOk = false;
    generation++;
    runPromise = null;
    rerun = false;
    listeners.forEach((fn) => fn());
}

function attach(uid: string): () => void {
    if (storeUser !== uid) {
        closeLive();
        resetFor(uid);
        refCount = 0;
    }
    refCount++;
    if (refCount === 1) {
        openLive(uid);
        void refreshOverview();
    }
    return () => {
        // A detach from a user the store has moved on from has nothing to undo.
        if (storeUser !== uid) return;
        refCount = Math.max(0, refCount - 1);
        if (refCount === 0) {
            closeLive();
            // A fetch still in flight must not outlive the last mount: a
            // remount starts a fresh one (the cached numbers stay on screen
            // meanwhile) and the old answer is ignored by the generation check.
            generation++;
            runPromise = null;
            rerun = false;
        }
    };
}

function subscribe(onChange: () => void) {
    listeners.add(onChange);
    return () => { listeners.delete(onChange); };
}

/** Test-only: forget everything, as if the app had just started. */
export function resetSharedFriendsOverviewForTests() {
    closeLive();
    resetFor(null);
    refCount = 0;
    channelSeq = 0;
}

export function useSharedFriendsOverview() {
    const { user } = useAuth();
    const uid = user?.id ?? null;

    useEffect(() => (uid ? attach(uid) : undefined), [uid]);

    const getSnapshot = useCallback((): OverviewState => {
        if (!uid) return SIGNED_OUT;
        // Another user's cache is never shown, even for the render before attach.
        return storeUser === uid ? state : INITIAL;
    }, [uid]);
    const snap = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);

    return { data: snap.data, loading: snap.loading, error: snap.error, loaded: snap.loaded, refresh: refreshOverview };
}
