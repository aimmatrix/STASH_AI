// hooks/useFriends.tsx
//
// Friends data + mutations. One overview RPC returns three lists (friends,
// incoming pending, outgoing pending); mutations refetch the overview so the
// UI stays in sync without optimistic plumbing.
//
// SHARED, NOT PER-SCREEN. `FriendsProvider` mounts the single instance from the
// root layout and `useFriends()` reads it. Two instances are co-mounted by
// default, no navigation required: `components/FriendPicker` calls this hook,
// and every screen that renders a FriendPicker (split-bill create/scan/iou/edit,
// challenges/new, the goal and challenge invite sheets) calls it too. The
// Friends tab calls it as well, and Expo Router tabs never unmount, so it is
// live alongside every pushed consumer. As a per-screen hook that meant N copies
// of the same RPC AND a dead realtime channel — see the channel effect below for
// why "two subscriptions" was really "none".

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';

export interface FriendRow {
    request_id: string;
    user_id: string;
    username: string;
    full_name: string | null;
    nickname?: string | null;
    avatar_url?: string | null;
    /** Whether this friend has active Stash Pro (drives the Pro badge). */
    is_pro?: boolean | null;
    /** Whether this friend is a verified/official account (drives the FOUNDER badge). */
    is_verified?: boolean | null;
}

export interface PendingRow extends FriendRow {
    created_at: string;
}

export interface FriendsOverview {
    friends: FriendRow[];
    incoming_pending: PendingRow[];
    outgoing_pending: PendingRow[];
}

const EMPTY: FriendsOverview = { friends: [], incoming_pending: [], outgoing_pending: [] };

/**
 * Why a fetch is happening. Only a user pull may drive `refreshing`, and only
 * the first load of an account may drive `loading`; realtime wakeups, the
 * post-SUBSCRIBE catch-up and app foregrounds are silent. A background pass
 * driving the Friends tab's RefreshControl flips its `refreshing` prop while
 * the ScrollView contentInset is still animating, which wedges the inset and
 * reads as a frozen screen — the defect already fixed in useDashboardData and
 * useGoals.
 */
type FriendsFetchMode = 'initial' | 'refresh' | 'background';

/**
 * The one friends instance. Mounted once by `FriendsProvider`; every screen
 * reads it through `useFriends` below.
 *
 * `enabled` is for the no-provider fallback only — an inert instance fetches
 * nothing, opens no channel and listens to nothing.
 */
function useFriendsStore(enabled: boolean) {
    const { user } = useAuth();
    /**
     * The account this store belongs to. Read from AuthContext rather than an
     * async `supabase.auth.getUser()`, so it is already resolved at render time
     * and keys the realtime channel deterministically. It is the `id` string,
     * not the user object: AuthContext re-issues that object on every
     * TOKEN_REFRESHED, and depending on it would rebuild the channel hourly.
     */
    const userId = user?.id ?? null;

    const [data, setData] = useState<FriendsOverview>(EMPTY);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [error, setError] = useState<string | null>(null);

    /**
     * Bumped whenever the account changes. A pass that was already in flight
     * was issued under the PREVIOUS account's token, so without this its late
     * reply would write that account's friend list back over the cleared
     * state — for a beat, the new user would be looking at someone else's
     * friends and pending requests.
     */
    const fetchGenerationRef = useRef(0);
    /**
     * The account every fetch reads. `undefined` = not resolved yet, which is
     * distinct from `null` = signed out, so the effect below can tell a first
     * resolution from a real account change.
     *
     * Fetches read this REF rather than the `userId` they closed over, because
     * the single-flight chain can outlive the account that started it: a queued
     * follow-up runs inside the chain of the pass that queued it, so a closure
     * capture would re-issue the OLD account's read and — being the current
     * generation by then — write it straight back over the cleared state.
     */
    const accountRef = useRef<string | null | undefined>(undefined);

    // Single-flight coordination — see `fetchAll` below.
    const inFlightRef = useRef<Promise<void> | null>(null);
    const rerunRef = useRef(false);
    const userRefreshRef = useRef(false);

    const runFetch = useCallback(async (mode: FriendsFetchMode) => {
        if (!enabled) return; // Inert fallback — a provider owns the real instance.

        // Everything below writes state only while this pass is still the
        // current account's pass. See fetchGenerationRef.
        const generation = fetchGenerationRef.current;
        const isStale = () => fetchGenerationRef.current !== generation;

        if (!accountRef.current) {
            setData(EMPTY);
            setError(null);
            setLoading(false);
            return;
        }

        // `refreshing` is owned by fetchAll for the whole coalesced chain, so
        // nothing in here touches it.
        if (mode === 'initial') setLoading(true);
        try {
            const { data: res, error: err } = await supabase.rpc('list_friends_overview');
            if (isStale()) return;
            if (err || !res) {
                setError(err?.message ?? 'Could not load friends');
                setData(EMPTY);
            } else if (res.error) {
                setError(String(res.error));
                setData(EMPTY);
            } else {
                setError(null);
                setData({
                    friends: res.friends ?? [],
                    incoming_pending: res.incoming_pending ?? [],
                    outgoing_pending: res.outgoing_pending ?? [],
                });
            }
        } catch (e) {
            if (isStale()) return;
            setError(e instanceof Error ? e.message : 'Network error');
            setData(EMPTY);
        } finally {
            if (!isStale()) setLoading(false);
        }
    }, [enabled]);

    /**
     * Single-flight wrapper. Overlapping callers join the pass already in
     * flight; a request that arrives mid-pass queues exactly ONE capped
     * follow-up, so the spinner is raised once and lowered when the whole chain
     * drains rather than flipping per caller. Now that a single instance serves
     * the Friends tab, every FriendPicker and the add-friend screen at once, an
     * un-serialised fetch would let one screen's pull and another's realtime
     * wakeup interleave.
     */
    const fetchAll = useCallback((mode: FriendsFetchMode = 'background'): Promise<void> => {
        if (!enabled) return Promise.resolve();

        if (mode === 'refresh' && !userRefreshRef.current) {
            userRefreshRef.current = true;
            setRefreshing(true);
        }

        if (inFlightRef.current) {
            rerunRef.current = true;
            return inFlightRef.current;
        }

        // The rerun flag and the in-flight handle are cleared in the SAME
        // synchronous block, so there is no window in which a caller can set
        // `rerunRef` against a chain that has already stopped reading it.
        const chain = (async () => {
            try {
                await runFetch(mode);
                for (let extra = 0; extra < 2 && rerunRef.current; extra += 1) {
                    rerunRef.current = false;
                    await runFetch('background');
                }
            } finally {
                rerunRef.current = false;
                inFlightRef.current = null;
                if (userRefreshRef.current) {
                    userRefreshRef.current = false;
                    setRefreshing(false);
                }
            }
        })();

        inFlightRef.current = chain;
        return chain;
    }, [enabled, runFetch]);

    /**
     * Account changes. The provider is mounted at the ROOT and never unmounts,
     * so — unlike the old per-screen hook, whose state died with the screen —
     * nothing else would drop the previous account's rows on sign-out.
     *
     * AuthContext is the single source of truth for this. Registering a second
     * `onAuthStateChange` listener here would not just duplicate it, it would
     * disagree with it: AuthContext deliberately does NOT adopt the session a
     * password reset establishes (see its recovery guard), and a raw listener
     * would treat that session as an account change and fetch under it.
     *
     * Declared BEFORE the mount fetch below so `accountRef` is already current
     * the first time anything reads it.
     */
    useEffect(() => {
        const prev = accountRef.current;
        accountRef.current = userId;
        // Not resolved yet — the mount fetch below is already handling it.
        if (prev === undefined) return;
        // A token refresh is not an account change; only an id change counts.
        if (prev === userId) return;

        fetchGenerationRef.current += 1; // Invalidate anything in flight.
        setData(EMPTY);
        setError(null);
        setLoading(userId !== null);
        if (userId) void fetchAll('initial');
    }, [userId, fetchAll]);

    useEffect(() => { void fetchAll('initial'); }, [fetchAll]);

    /**
     * Realtime — keep the friends list in sync without forcing a manual
     * pull-to-refresh. Subscribes to changes on `friend_requests` rows where
     * the current user is either the sender (so we see acceptances of our
     * outgoing requests) or the recipient (so we see incoming requests land
     * and any accept/decline we ourselves perform).
     *
     * Exactly ONE channel for the whole app, because this store is mounted
     * once. It used to be per-consumer, and supabase-js dedupes `channel()` by
     * topic: a second consumer received the SAME RealtimeChannel object,
     * appended its own bindings to it, and its `subscribe()` was a no-op
     * because the channel was no longer `closed`. The server then acknowledged
     * the join with fewer bindings than the client held, which realtime-js
     * treats as a fatal "mismatch between server and client bindings" and
     * errors the channel — silently, since nothing passed a status callback for
     * CHANNEL_ERROR. Two mounted consumers meant NO realtime at all, not two
     * subscriptions. Worse, whichever consumer unmounted first called
     * `removeChannel` on the shared object and tore realtime down for the one
     * still mounted. A FriendPicker inside a split-bill screen put two
     * instances in ONE render tree, so this was the default state, not an edge
     * case.
     */
    useEffect(() => {
        if (!enabled || !userId) return;
        const channel = supabase
            .channel(`friend_requests_overview:${userId}`)
            .on(
                'postgres_changes',
                {
                    event: '*',
                    schema: 'public',
                    table: 'friend_requests',
                    filter: `sender_id=eq.${userId}`,
                },
                () => { void fetchAll('background'); },
            )
            .on(
                'postgres_changes',
                {
                    event: '*',
                    schema: 'public',
                    table: 'friend_requests',
                    filter: `recipient_id=eq.${userId}`,
                },
                () => { void fetchAll('background'); },
            )
            // Catch-up for anything that changed between the mount fetch and
            // the join completing. Silent: the user did not ask for it.
            // CHANNEL_ERROR / TIMED_OUT are warned about because the failure
            // this whole file exists to prevent is SILENT: nothing throws and
            // nothing logs, the list just stops updating. If a second owner
            // ever reappears, this is what says so.
            .subscribe((status) => {
                if (status === 'SUBSCRIBED') void fetchAll('background');
                if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
                    console.warn(`[useFriends] realtime ${status}`);
                }
            });
        return () => {
            void supabase.removeChannel(channel);
        };
    }, [enabled, userId, fetchAll]);

    useEffect(() => {
        if (!enabled) return;
        const subscription = AppState.addEventListener('change', state => {
            if (state === 'active') void fetchAll('background');
        });
        return () => subscription.remove();
    }, [enabled, fetchAll]);

    /** A user pull. The only caller allowed to raise the spinner. */
    const refresh = useCallback(() => fetchAll('refresh'), [fetchAll]);

    return useMemo(
        () => ({ data, loading, refreshing, error, refresh }),
        [data, loading, refreshing, error, refresh],
    );
}

export type FriendsApi = ReturnType<typeof useFriendsStore>;

const FriendsContext = createContext<FriendsApi | null>(null);

/**
 * Owns the single shared friends instance. Mount once, above anything that
 * reads friends — the Friends tab reads it for the whole session, and every
 * FriendPicker reads it the moment a split-bill or invite screen opens.
 */
export function FriendsProvider({ children }: { children: React.ReactNode }) {
    const value = useFriendsStore(true);
    return <FriendsContext.Provider value={value}>{children}</FriendsContext.Provider>;
}

/**
 * Reads the shared friends instance.
 *
 * Falls back to a private instance when no provider is mounted, so components
 * rendered in isolation (unit tests, storybook-style harnesses) keep working
 * exactly as they did before. In the app the provider is always present, so the
 * fallback stays inert and costs nothing.
 */
export function useFriends(): FriendsApi {
    const shared = useContext(FriendsContext);
    const fallback = useFriendsStore(shared === null);
    return shared ?? fallback;
}

export type FindUserRelationship =
    | 'none' | 'friends' | 'pending_sent' | 'pending_received' | 'rejected_sent';

export interface FindUserResult {
    found: boolean;
    reason?: 'unauthenticated' | 'invalid' | 'not_found' | 'self';
    user?: {
        id: string;
        username: string;
        full_name: string | null;
        nickname?: string | null;
        avatar_url?: string | null;
        is_pro?: boolean | null;
        is_verified?: boolean | null;
    };
    relationship?: FindUserRelationship;
    request_id?: string;
}

export async function findUserByUsername(username: string): Promise<FindUserResult> {
    try {
        const { data, error } = await supabase.rpc('find_user_by_username', { p_username: username });
        if (error || !data) return { found: false, reason: 'not_found' };
        return data as FindUserResult;
    } catch {
        return { found: false, reason: 'not_found' };
    }
}

export interface UserSearchHit {
    user_id: string;
    username: string;
    /** User's chosen display nickname, when set. Searchable + shown in the dropdown. */
    nickname?: string | null;
    full_name: string | null;
    avatar_url?: string | null;
    /** Whether this user has active Stash Pro (drives the Pro badge). */
    is_pro?: boolean | null;
    /** Whether this user is a verified/official account (drives the FOUNDER badge). */
    is_verified?: boolean | null;
    relationship: FindUserRelationship;
    request_id: string | null;
}

export interface UserSearchResult {
    /** False when the lookup itself failed, as opposed to succeeding with no matches. */
    ok: boolean;
    hits: UserSearchHit[];
}

/**
 * Prefix search over usernames and nicknames. Distinguishes "the search failed"
 * from "the search found nobody" so the UI can offer a retry instead of
 * claiming the person doesn't exist.
 */
export async function searchUsers(prefix: string, limit = 8): Promise<UserSearchResult> {
    if (!prefix.trim()) return { ok: true, hits: [] };
    try {
        const { data, error } = await supabase.rpc('search_users_by_prefix', { p_prefix: prefix, p_limit: limit });
        if (error || !data) return { ok: false, hits: [] };
        const rows = (data as { results?: UserSearchHit[] }).results;
        return { ok: true, hits: Array.isArray(rows) ? rows : [] };
    } catch {
        return { ok: false, hits: [] };
    }
}

/**
 * Back-compat wrapper that collapses a failed search into an empty list.
 * Prefer `searchUsers` in new code.
 */
export async function searchUsersByPrefix(prefix: string, limit = 8): Promise<UserSearchHit[]> {
    const { hits } = await searchUsers(prefix, limit);
    return hits;
}

export type SendFriendRequestCode =
    | 'unauthenticated' | 'invalid_username' | 'not_found' | 'self'
    | 'already_friends' | 'already_pending' | 'network_error';

export interface SendFriendRequestResult {
    ok: boolean;
    code?: SendFriendRequestCode;
    request_id?: string;
    result?: 'sent' | 'accepted_reciprocal';
}

export async function sendFriendRequest(username: string): Promise<SendFriendRequestResult> {
    try {
        const { data, error } = await supabase.rpc('send_friend_request', { p_username: username });
        if (error || !data) return { ok: false, code: 'network_error' };
        const result = data as SendFriendRequestResult;

        // Fire-and-forget push to the recipient. We don't `await` so the UI
        // stays snappy and an Expo Push outage can't block the in-app flow.
        // The edge function double-checks sender_id === auth.uid and skips
        // anything that isn't `pending`, so we can't spam from here.
        if (result.ok && result.request_id && result.result === 'sent') {
            supabase.functions.invoke('notify-friend-request', {
                body: { request_id: result.request_id },
            }).catch(() => { /* push is best-effort */ });
        }

        return result;
    } catch {
        return { ok: false, code: 'network_error' };
    }
}

export async function respondToFriendRequest(requestId: string, accept: boolean): Promise<{ ok: boolean; code?: string }> {
    try {
        const { data, error } = await supabase.rpc('respond_to_friend_request', { p_request_id: requestId, p_accept: accept });
        if (error || !data) return { ok: false, code: 'network_error' };
        const result = data as { ok: boolean; code?: string };

        // Fire-and-forget push to the sender so they're told immediately
        // (and get an in-app banner if they have the app open). The edge
        // function double-checks the row is `accepted` and the caller is
        // the recipient, so we can't spam from here.
        if (result.ok && accept) {
            supabase.functions.invoke('notify-friend-accepted', {
                body: { request_id: requestId },
            }).catch(() => { /* push is best-effort */ });
        }

        return result;
    } catch {
        return { ok: false, code: 'network_error' };
    }
}

export async function cancelFriendRequest(requestId: string): Promise<{ ok: boolean; code?: string }> {
    try {
        const { data, error } = await supabase.rpc('cancel_friend_request', { p_request_id: requestId });
        if (error || !data) return { ok: false, code: 'network_error' };
        return data as { ok: boolean; code?: string };
    } catch {
        return { ok: false, code: 'network_error' };
    }
}

export async function removeFriend(friendUserId: string): Promise<{ ok: boolean; code?: string }> {
    try {
        const { data, error } = await supabase.rpc('remove_friend', { p_friend_user_id: friendUserId });
        if (error || !data) return { ok: false, code: 'network_error' };
        return data as { ok: boolean; code?: string };
    } catch {
        return { ok: false, code: 'network_error' };
    }
}
