// hooks/useFriends.ts
//
// Friends data + mutations. One overview fetch returns three lists (friends,
// incoming pending, outgoing pending); mutations refetch the overview so the
// UI stays in sync without optimistic plumbing.

import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { trackFriendRequestSent, type FriendRequestSendSource } from '../lib/friendsTracking';
import { useInstanceTopic } from '../lib/realtimeTopic';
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

export function useFriends() {
    const { user } = useAuth();
    const [data, setData] = useState<FriendsOverview>(EMPTY);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    // Only the latest request may touch state: refreshes overlap (mount, realtime,
    // app resume, after a mutation) and an older response can land last.
    const latest = useRef(0);

    const refresh = useCallback(async () => {
        const seq = ++latest.current;
        if (!user?.id) {
            setData(EMPTY);
            setLoading(false);
            return;
        }
        setLoading(true);
        try {
            const { data: res, error: err } = await supabase.rpc('list_friends_overview');
            if (seq !== latest.current) return;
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
            if (seq !== latest.current) return;
            setError(e instanceof Error ? e.message : 'Network error');
            setData(EMPTY);
        } finally {
            if (seq === latest.current) setLoading(false);
        }
    }, [user?.id]);

    useEffect(() => {
        void refresh();
    }, [refresh]);

    // Realtime — keep the friends list in sync without forcing a manual
    // pull-to-refresh. Subscribes to changes on `friend_requests` rows where
    // the current user is either the sender (so we see acceptances of our
    // outgoing requests) or the recipient (so we see incoming requests land
    // and any accept/decline we ourselves perform).
    // Per-instance: split-bill screens call this AND render a FriendPicker that calls it too.
    const realtimeTopic = useInstanceTopic(`friend_requests_overview:${user?.id ?? ''}`);
    useEffect(() => {
        if (!user?.id) return;
        const channel = supabase
            .channel(realtimeTopic)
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
            .subscribe((status) => { if (status === 'SUBSCRIBED') void refresh(); });
        return () => {
            void supabase.removeChannel(channel);
        };
    }, [user?.id, refresh, realtimeTopic]);

    useEffect(() => {
        const subscription = AppState.addEventListener('change', state => {
            if (state === 'active') void refresh();
        });
        return () => subscription.remove();
    }, [refresh]);

    return { data, loading, error, refresh };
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

export async function sendFriendRequest(
    username: string,
    context: { source: FriendRequestSendSource },
): Promise<SendFriendRequestResult> {
    try {
        const { data, error } = await supabase.rpc('send_friend_request', { p_username: username });
        if (error || !data) return { ok: false, code: 'network_error' };
        const result = data as SendFriendRequestResult;
        if (result.ok) trackFriendRequestSent(context.source, result.result === 'accepted_reciprocal' ? 'accepted_reciprocal' : 'sent');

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

/** Where a friend request was answered. The Home card is on trial: this is
 *  how we tell whether it gets answers the Friends screen wouldn't have. */
export type FriendRequestResponseSource = 'home_card' | 'friends_screen';

/** Hours since a request was sent, one decimal; null when the date is bad. */
export function friendRequestAgeHours(createdAt: string | null | undefined, now: number = Date.now()): number | null {
    const sent = createdAt ? Date.parse(createdAt) : NaN;
    if (!Number.isFinite(sent)) return null;
    return Math.max(0, Math.round(((now - sent) / 3_600_000) * 10) / 10);
}

/** The request no longer exists to answer: already answered (not_pending) or
 *  withdrawn by the sender, which deletes the row (not_found). */
export function isFriendRequestGone(code: string | undefined): boolean {
    return code === 'not_pending' || code === 'not_found';
}

export async function respondToFriendRequest(
    requestId: string,
    accept: boolean,
    context: { source: FriendRequestResponseSource; createdAt?: string | null },
): Promise<{ ok: boolean; code?: string }> {
    try {
        const { data, error } = await supabase.rpc('respond_to_friend_request', { p_request_id: requestId, p_accept: accept });
        if (error || !data) return { ok: false, code: 'network_error' };
        const result = data as { ok: boolean; code?: string };

        if (result.ok) {
            try {
                // Lazy require, not a static import: lib/analytics pulls in
                // posthog-react-native, and every screen and test that imports
                // this hook would load it just to answer a request.
                // eslint-disable-next-line @typescript-eslint/no-require-imports
                const { Analytics } = require('../lib/analytics') as typeof import('../lib/analytics');
                Analytics.friendRequestResponded({
                    request_id: requestId,
                    accepted: accept,
                    source: context.source,
                    request_age_hours: friendRequestAgeHours(context.createdAt),
                });
            } catch {
                // best-effort; analytics must never break answering a request
            }
        }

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
