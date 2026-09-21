/**
 * __tests__/friendsSharedStore.test.tsx
 *
 * Regression coverage for the shared friends store (hooks/useFriends.tsx).
 *
 * `useFriends` used to be a plain per-screen hook, so every consumer owned a
 * private copy — and two copies were the DEFAULT, not an edge case:
 * `components/FriendPicker` calls the hook, and every screen that renders a
 * FriendPicker (split-bill create/scan/iou/edit, the goal and challenge invite
 * sheets) calls it too, so opening any of them put two instances in one render
 * tree. The Friends tab calls it as well and Expo Router tabs never unmount, so
 * it stayed live underneath. That cost N identical `list_friends_overview`
 * reads, and it BROKE realtime outright:
 *
 *   supabase-js dedupes `channel()` by topic, so the second consumer received
 *   the SAME RealtimeChannel object, appended its own bindings to it, and its
 *   `subscribe()` was a no-op (the channel was no longer `closed`). The server
 *   then ACKed the join with fewer bindings than the client held, which
 *   realtime-js treats as a fatal "mismatch between server and client bindings"
 *   and errors the channel. Nothing passed a status callback for CHANNEL_ERROR,
 *   so it failed silently: two mounted consumers meant NO realtime, not two
 *   subscriptions. Worse, whichever consumer unmounted first called
 *   `removeChannel` on the shared object and tore realtime down for the one
 *   still mounted.
 *
 * The store is now mounted once by `FriendsProvider` (app/_layout.tsx) and
 * these tests pin the properties that fix depends on.
 */

/** Which user id AuthContext currently reports. */
const mockUser: { current: string | null } = { current: 'user-a' };
/** The payload `list_friends_overview` currently returns. */
const mockOverview: { current: Record<string, unknown> } = { current: {} };
/**
 * How long the RPC takes. Zero (the default) resolves in the same microtask
 * chain, which React batches into a single render — fine for the row-level
 * assertions, useless for watching a spinner, because the raise and the lower
 * would collapse into one render and neither state is ever observed.
 */
const mockRpcDelayMs: { current: number } = { current: 0 };
/** Every channel handed out, so the test can count and drive them. */
const mockChannels: {
    topic: string;
    handlers: (() => void)[];
    statusCb: ((status: string) => void) | null;
    removed: boolean;
}[] = [];

jest.mock('../context/AuthContext', () => ({
    useAuth: () => ({ user: mockUser.current ? { id: mockUser.current } : null }),
}));

jest.mock('../lib/supabase', () => ({
    supabase: {
        rpc: jest.fn(
            () =>
                new Promise((resolve) => {
                    const reply = { data: mockOverview.current, error: null };
                    if (mockRpcDelayMs.current > 0) setTimeout(() => resolve(reply), mockRpcDelayMs.current);
                    else resolve(reply);
                }),
        ),
        // Mirrors RealtimeClient.channel(): it DEDUPES BY TOPIC and hands the
        // second caller the first caller's channel object. Reproducing that
        // here is the whole point — a mock that returned a fresh channel per
        // call would quietly pass the very bug these tests exist to catch.
        channel: jest.fn((topic: string) => {
            const existing = mockChannels.find((c) => c.topic === topic && !c.removed);
            const entry = existing ?? { topic, handlers: [] as (() => void)[], statusCb: null, removed: false };
            if (!existing) mockChannels.push(entry);
            const ch: Record<string, unknown> = {};
            ch.on = (_evt: string, _filter: unknown, cb: () => void) => { entry.handlers.push(cb); return ch; };
            // The real SUBSCRIBED status arrives asynchronously from the
            // server, so it is recorded and left for the test to fire.
            ch.subscribe = (cb?: (status: string) => void) => { entry.statusCb = cb ?? null; return ch; };
            ch.__entry = entry;
            return ch;
        }),
        // RealtimeClient._remove() filters by TOPIC, so removing one caller's
        // handle removes it for every caller sharing that topic.
        removeChannel: jest.fn((ch: { __entry?: { removed: boolean } }) => {
            if (ch?.__entry) ch.__entry.removed = true;
        }),
        functions: { invoke: jest.fn(async () => ({ data: null, error: null })) },
    },
}));

import { act, render, waitFor } from '@testing-library/react-native';
import React from 'react';
import { FriendsProvider, useFriends, type FriendsApi } from '../hooks/useFriends';
import { supabase } from '../lib/supabase';

const friendRow = (id: string, username: string) => ({
    request_id: `req-${id}`,
    user_id: id,
    username,
    full_name: username,
});

const overview = (friends: unknown[]) => ({
    friends,
    incoming_pending: [],
    outgoing_pending: [],
});

/** The live value each mounted consumer last rendered with. */
const seen: Record<string, FriendsApi> = {};
/**
 * Every `refreshing` / `loading` pair a consumer has rendered with. Sampling
 * the flags before and after an async pass is not enough — the spinner defect
 * is a brief true→false flip DURING the pass, so the whole render sequence is
 * recorded.
 */
const renders: Record<string, { refreshing: boolean; loading: boolean }[]> = {};

function Consumer({ id }: { id: string }) {
    const value = useFriends();
    seen[id] = value;
    (renders[id] ??= []).push({ refreshing: value.refreshing, loading: value.loading });
    return null;
}

const rpcCount = () =>
    (supabase.rpc as jest.Mock).mock.calls.filter((c) => c[0] === 'list_friends_overview').length;

beforeEach(() => {
    jest.clearAllMocks();
    mockChannels.length = 0;
    for (const k of Object.keys(seen)) delete seen[k];
    for (const k of Object.keys(renders)) delete renders[k];
    mockUser.current = 'user-a';
    mockRpcDelayMs.current = 0;
    mockOverview.current = overview([friendRow('friend-1', 'sara')]);
});

describe('friends store — one instance, many consumers', () => {
    it('reads the overview once no matter how many consumers mount', async () => {
        render(
            <FriendsProvider>
                <Consumer id="tab" />
                <Consumer id="picker" />
                <Consumer id="addFriend" />
            </FriendsProvider>,
        );

        await waitFor(() => expect(seen.tab.data.friends).toHaveLength(1));

        // Pre-fix this was one full pass PER consumer — and a FriendPicker
        // inside a split-bill screen guarantees at least two.
        expect(rpcCount()).toBe(1);
    });

    it('opens exactly one realtime channel', async () => {
        render(
            <FriendsProvider>
                <Consumer id="tab" />
                <Consumer id="picker" />
            </FriendsProvider>,
        );

        await waitFor(() => expect(mockChannels).toHaveLength(1));

        // Two consumers used to call channel() on the SAME topic. supabase-js
        // returns the same object, so the second one's bindings landed on an
        // already-joining channel and the join ACK then failed the binding
        // reconciliation, killing realtime for everyone. Four bindings here
        // instead of two IS that bug.
        expect((supabase.channel as jest.Mock)).toHaveBeenCalledTimes(1);
        expect(mockChannels[0].topic).toBe('friend_requests_overview:user-a');
        expect(mockChannels[0].handlers).toHaveLength(2); // sender + recipient filters
    });

    it('hands every consumer the identical rows', async () => {
        render(
            <FriendsProvider>
                <Consumer id="tab" />
                <Consumer id="picker" />
                <Consumer id="addFriend" />
            </FriendsProvider>,
        );

        await waitFor(() => expect(seen.tab.data.friends).toHaveLength(1));

        // Same object, not merely equal: the Friends tab and a FriendPicker
        // open on top of it cannot drift apart or show different people
        // mid-flight.
        expect(seen.picker.data).toBe(seen.tab.data);
        expect(seen.addFriend.data).toBe(seen.tab.data);
        expect(seen.picker.data.friends).toBe(seen.tab.data.friends);
    });

    it('keeps realtime alive when one consumer unmounts', async () => {
        const { rerender } = render(
            <FriendsProvider>
                <Consumer id="tab" />
                <Consumer id="picker" />
            </FriendsProvider>,
        );
        await waitFor(() => expect(mockChannels).toHaveLength(1));

        // The split-bill screen closes; the Friends tab is still mounted.
        rerender(
            <FriendsProvider>
                <Consumer id="tab" />
            </FriendsProvider>,
        );

        // Pre-fix the unmounting consumer called removeChannel on the SHARED
        // channel object and silently killed live updates for the survivor.
        expect(mockChannels[0].removed).toBe(false);
        expect(supabase.removeChannel).not.toHaveBeenCalled();
    });

    it('coalesces concurrent consumers into a single in-flight pass', async () => {
        mockRpcDelayMs.current = 40;
        render(
            <FriendsProvider>
                <Consumer id="tab" />
                <Consumer id="picker" />
            </FriendsProvider>,
        );
        await waitFor(() => expect(mockChannels).toHaveLength(1));

        // A pull and a realtime wakeup landing together must not issue two
        // overlapping reads, nor raise and lower the spinner twice.
        act(() => {
            void seen.tab.refresh();
            mockChannels[0].handlers[0]();
        });
        await act(async () => { await new Promise((r) => setTimeout(r, 250)); });

        // One mount pass, then one coalesced pass plus its single capped
        // follow-up — never one pass per caller.
        expect(rpcCount()).toBeLessThanOrEqual(3);
        expect(seen.tab.refreshing).toBe(false);
    });
});

describe('friends store — spinner ownership', () => {
    it('lets a user pull raise the spinner but never a realtime wakeup', async () => {
        render(
            <FriendsProvider>
                <Consumer id="tab" />
            </FriendsProvider>,
        );
        await waitFor(() => expect(mockChannels).toHaveLength(1));
        await waitFor(() => expect(seen.tab.data.friends).toHaveLength(1));

        // A user pull owns `refreshing` — that much must still work. The pull
        // is started and flushed WITHOUT awaiting it, because awaiting inside
        // act() collapses the whole raise→lower cycle into a single render and
        // no render would ever observe the spinner up.
        renders.tab.length = 0;
        let pull: Promise<void> | undefined;
        act(() => { pull = seen.tab.refresh(); });
        expect(renders.tab.map((r) => r.refreshing)).toContain(true);
        await act(async () => { await pull; });
        expect(seen.tab.refreshing).toBe(false);

        // A realtime wakeup must be completely silent. Driving a RefreshControl
        // from a background pass wedges its contentInset mid-animation and
        // reads as a frozen screen. `loading` must stay down too — it drives
        // the Friends tab skeleton and the FriendPicker spinner, and neither
        // should flash because someone else accepted a request.
        const before = rpcCount();
        renders.tab.length = 0;
        // Slow the read down so React renders WHILE the background pass is in
        // flight — otherwise a `refreshing: true` set by that pass would be
        // batched away with the `false` that follows it and the assertion below
        // could not tell a silent pass from a noisy one.
        mockRpcDelayMs.current = 40;
        act(() => { mockChannels[0].handlers[0](); });
        await waitFor(() => expect(rpcCount()).toBe(before + 1), { timeout: 2000 });
        await act(async () => { await new Promise((r) => setTimeout(r, 150)); });

        expect(renders.tab.map((r) => r.refreshing)).not.toContain(true);
        expect(renders.tab.map((r) => r.loading)).not.toContain(true);
        expect(seen.tab.refreshing).toBe(false);
    });

    it('stays silent on the post-SUBSCRIBE catch-up fetch', async () => {
        render(
            <FriendsProvider>
                <Consumer id="tab" />
            </FriendsProvider>,
        );
        await waitFor(() => expect(mockChannels).toHaveLength(1));
        await waitFor(() => expect(seen.tab.data.friends).toHaveLength(1));

        const before = rpcCount();
        renders.tab.length = 0;
        mockRpcDelayMs.current = 40;
        act(() => { mockChannels[0].statusCb?.('SUBSCRIBED'); });
        await waitFor(() => expect(rpcCount()).toBe(before + 1), { timeout: 2000 });
        await act(async () => { await new Promise((r) => setTimeout(r, 150)); });

        expect(renders.tab.map((r) => r.refreshing)).not.toContain(true);
        expect(renders.tab.map((r) => r.loading)).not.toContain(true);
    });
});

describe('friends store — account changes', () => {
    // A FACTORY, not a constant element: React bails out of a re-render when
    // handed the referentially identical element, so a shared constant would
    // never let the provider observe the new account.
    const tree = () => (
        <FriendsProvider>
            <Consumer id="tab" />
        </FriendsProvider>
    );

    it('drops the previous account rows on sign-out', async () => {
        const { rerender } = render(tree());
        await waitFor(() => expect(seen.tab.data.friends).toHaveLength(1));
        expect(mockChannels[0].removed).toBe(false);

        // The provider is mounted at the root and never unmounts, so nothing
        // else would drop these — and they are another person's contacts.
        mockUser.current = null;
        await act(async () => { rerender(tree()); });

        await waitFor(() => expect(seen.tab.data.friends).toHaveLength(0));
        expect(seen.tab.loading).toBe(false);
        // The old account's channel must go with it.
        await waitFor(() => expect(mockChannels[0].removed).toBe(true));
    });

    it('ignores a reply that was already in flight when the account changed', async () => {
        const { rerender } = render(tree());
        await waitFor(() => expect(seen.tab.data.friends).toHaveLength(1));

        // A slow pass starts for user-a, then user-a signs out mid-flight. The
        // reply was fetched under user-a's token and carries user-a's friends,
        // so writing it back would hand the next account someone else's
        // contacts.
        mockRpcDelayMs.current = 60;
        act(() => { void seen.tab.refresh(); });
        mockUser.current = null;
        await act(async () => { rerender(tree()); });
        expect(seen.tab.data.friends).toHaveLength(0);

        await act(async () => { await new Promise((r) => setTimeout(r, 300)); });
        expect(seen.tab.data.friends).toHaveLength(0);
    });

    it('refetches under the new account when the user switches', async () => {
        const { rerender } = render(tree());
        await waitFor(() => expect(seen.tab.data.friends).toHaveLength(1));

        mockUser.current = 'user-b';
        mockOverview.current = overview([friendRow('friend-2', 'jo'), friendRow('friend-3', 'kit')]);
        await act(async () => { rerender(tree()); });

        await waitFor(() => expect(seen.tab.data.friends).toHaveLength(2));
        // ...on a channel keyed to the new account, not the old one.
        await waitFor(() => expect(mockChannels.some((c) => !c.removed)).toBe(true));
        const live = mockChannels.filter((c) => !c.removed);
        expect(live).toHaveLength(1);
        expect(live[0].topic).toBe('friend_requests_overview:user-b');
    });
});
