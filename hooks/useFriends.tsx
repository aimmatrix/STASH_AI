// hooks/useFriends.tsx
//
// Friends data + mutations. One overview fetch returns three lists (friends,
// incoming pending, outgoing pending); mutations refetch the overview so the
// UI stays in sync without optimistic plumbing.
//
// Shared through a provider, for the same reason GoalsProvider exists: this
// used to be a per-screen hook, so every consumer owned a private copy. There
// were up to three live at once — each of the four split-bill screens calls
// useFriends() AND renders <FriendPicker>, which called it again zero levels of
// prop drilling away, and the Friends tab never unmounts once visited, so it
// was a permanent third.
//
// The duplicate RPC was real. The duplicate SUBSCRIPTION was not, and the truth
// is worse: supabase-js dedupes channel() BY TOPIC, and this topic is keyed on
// the viewer's own id, so it collides for ANY two concurrent mounts rather than
// only two instances of one screen. The second consumer was handed the FIRST
// one's RealtimeChannel, appended its bindings to that shared object, and its
// subscribe() no-opped because the channel was no longer 'closed'. The server
// then ACKed the join with fewer bindings than the client held, which
// realtime-js treats as fatal ("mismatch between server and client bindings for
// postgres changes"), and it errored the channel. So two mounted consumers
// meant NO friend-request realtime at all, not two refetches — and whichever
// consumer unmounted first called removeChannel on the shared object, killing
// it for the one still on screen.

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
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
 * Who asked for a friends refetch — decides which spinner (if any) it may
 * drive. 'initial' owns `loading` (the list skeleton and FriendPicker's
 * spinner), 'refresh' owns `refreshing` (the Friends tab's RefreshControl),
 * 'background' owns nothing and stays invisible. Realtime wakeups, AppState
 * foregrounds and post-mutation refetches are all background.
 */
export type FriendsFetchMode = 'initial' | 'refresh' | 'background';

/**
 * The full friends data layer. Instantiated exactly once by `FriendsProvider`
 * and shared through context.
 *
 * `enabled` exists so the fallback instance inside `useFriends()` can sit inert
 * when a provider is present. Hooks cannot be called conditionally, so the
 * fallback is always constructed; this flag stops it doing any work.
 */
function useFriendsStore(enabled: boolean) {
    const { user } = useAuth();
    const [data, setData] = useState<FriendsOverview>(EMPTY);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const refresh = useCallback(async (mode: FriendsFetchMode = 'background') => {
        if (!enabled) return; // Inert fallback instance — a provider is supplying the real one.
        if (!user?.id) {
            setData(EMPTY);
            setLoading(false);
            setRefreshing(false);
            return;
        }
        // Only the caller that owns a spinner may raise one. This mattered less
        // when every screen had a private copy; now that the instance is shared,
        // an unmoded refetch would drive the Friends tab's RefreshControl and
        // every open FriendPicker's spinner from a realtime wakeup. A realtime
        // wakeup driving a RefreshControl mid-inset is the freeze already fixed
        // in useDashboardData and useGoals — see 039f45bb, which tagged the
        // split-bill fetches for exactly this reason.
        if (mode === 'initial') setLoading(true);
        if (mode === 'refresh') setRefreshing(true);
        try {
            const { data: res, error: err } = await supabase.rpc('list_friends_overview');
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
            setError(e instanceof Error ? e.message : 'Network error');
            setData(EMPTY);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [enabled, user?.id]);

    // Initial load (and reload on account switch — `refresh` is keyed on the
    // user id, so this re-runs when the signed-in account changes).
    useEffect(() => {
        void refresh('initial');
    }, [refresh]);

    // Realtime — keep the friends list in sync without forcing a manual
    // pull-to-refresh. Subscribes to changes on `friend_requests` rows where
    // the current user is either the sender (so we see acceptances of our
    // outgoing requests) or the recipient (so we see incoming requests land
    // and any accept/decline we ourselves perform).
    useEffect(() => {
        if (!enabled || !user?.id) return;
        const channel = supabase
            .channel(`friend_requests_overview:${user.id}`)
            .on(
                'postgres_changes',
                {
                    event: '*',
                    schema: 'public',
                    table: 'friend_requests',
                    filter: `sender_id=eq.${user.id}`,
                },
                () => { void refresh(); },
            )
            .on(
                'postgres_changes',
                {
                    event: '*',
                    schema: 'public',
                    table: 'friend_requests',
                    filter: `recipient_id=eq.${user.id}`,
                },
                () => { void refresh(); },
            )
            // A status callback is what makes the failure above visible at all:
            // without one nothing throws and nothing logs, the list just stops
            // updating. The SUBSCRIBED refetch closes the gap between the last
            // fetch and the join.
            .subscribe((status) => {
                if (status === 'SUBSCRIBED') void refresh();
                if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
                    console.warn(`[useFriends] realtime ${status}`);
                }
            });
        return () => {
            void supabase.removeChannel(channel);
        };
    }, [enabled, user?.id, refresh]);

    useEffect(() => {
        if (!enabled) return;
        const subscription = AppState.addEventListener('change', state => {
            if (state === 'active') void refresh();
        });
        return () => subscription.remove();
    }, [enabled, refresh]);

    return { data, loading, refreshing, error, refresh };
}

export type FriendsApi = ReturnType<typeof useFriendsStore>;

const FriendsContext = createContext<FriendsApi | null>(null);

/**
 * Owns the single shared friends instance. Mount once, above anything that
 * reads friends.
 *
 * A root-mounted provider never unmounts, so unlike the old per-screen
 * instances its state does not die with the screen on sign-out. It does not
 * need its own auth listener for that: every piece of work here is keyed on
 * `user?.id` from AuthContext, which already nulls on SIGNED_OUT and changes on
 * an account switch, so the next account cannot be shown the previous one's
 * friends. Keyed on the id, not the `user` object — AuthContext re-issues that
 * object on every TOKEN_REFRESHED.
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
