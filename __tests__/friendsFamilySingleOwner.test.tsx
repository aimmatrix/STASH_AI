/**
 * __tests__/friendsFamilySingleOwner.test.tsx
 *
 * Regression cover for the "two consumers on one realtime topic = realtime is
 * DEAD, not doubled" class, for useFriends and useFamily. Same bug as 039f45bb
 * (split bills), 5003fdb6 (sub-goals) and 56555549 (goal journal).
 *
 * Both of these were worse than the goal screens. Their topics are keyed on the
 * VIEWER'S OWN id — `friend_requests_overview:${user.id}` and
 * `family-chores-${userId}` — not on a route param, so any two concurrent
 * mounts collide rather than only two instances of one screen. And both had
 * co-mounted consumers on the DEFAULT path, needing no double tap:
 *
 *  - useFriends: each of the four split-bill screens calls useFriends() AND
 *    renders <FriendPicker>, which called it again zero levels of prop drilling
 *    away; the Friends tab never unmounts once visited, so it was a permanent
 *    third consumer.
 *  - useFamily: app/family/index.tsx pushes to family/chore/[id] and
 *    family/monitor/[linkId], and a push does not unmount the parent.
 *
 * `supabase.channel(topic)` DEDUPES BY TOPIC, so the second consumer was handed
 * the first's RealtimeChannel, appended bindings to that shared object, and its
 * subscribe() no-opped (its body is wrapped in `if (state == closed)`). The
 * server then ACKed the join with fewer bindings than the client held and
 * realtime-js errored the channel. Whichever consumer unmounted first then
 * called removeChannel on the shared object, killing it for the others.
 *
 * The fix is a single owner: a root-mounted provider, as GoalsProvider already
 * does. These tests pin the invariants that follow from that, with a supabase
 * mock that reproduces dedupe-by-topic faithfully so a regression cannot hide.
 */

import React from 'react';
// `/pure` = the same API WITHOUT the auto-cleanup afterEach. These tests mount
// several consumers at once and tear them down by hand; RTL's automatic cleanup
// hangs for the full hook timeout on multiple live trees.
import { act, render } from '@testing-library/react-native/pure';
import { Text } from 'react-native';

jest.mock('../context/AuthContext', () => ({
    useAuth: () => ({ user: { id: 'me' } }),
}));

jest.mock('../lib/notificationService', () => ({
    setAppBadgeCount: jest.fn().mockResolvedValue(undefined),
}));

const mockFetchFamilyLinks = jest.fn().mockResolvedValue([]);
const mockFetchFamilyChores = jest.fn().mockResolvedValue([]);
jest.mock('../lib/family', () => ({
    fetchFamilyLinks: (...a: unknown[]) => mockFetchFamilyLinks(...a),
    fetchFamilyChores: (...a: unknown[]) => mockFetchFamilyChores(...a),
    countActionable: () => 0,
}));

// ---------- supabase, with realtime-js's real dedupe semantics ----------
interface FakeChannel {
    topic: string;
    state: 'closed' | 'joining';
    bindingCount: number;
    /** Times subscribe() actually RAN (vs being swallowed by the closed-guard). */
    subscribeRan: number;
    on: (...args: unknown[]) => FakeChannel;
    subscribe: (cb?: (status: string) => void) => FakeChannel;
}

/** Live channels, keyed by topic — stands in for RealtimeClient.channels. */
const mockChannelsByTopic = new Map<string, FakeChannel>();
/** Every topic passed to supabase.channel(), in call order (dupes included). */
const mockRequestedTopics: string[] = [];
const mockRpc = jest.fn().mockResolvedValue({
    data: { friends: [], incoming_pending: [], outgoing_pending: [] },
    error: null,
});

jest.mock('../lib/supabase', () => ({
    supabase: {
        rpc: (...a: unknown[]) => mockRpc(...a),
        channel: (topic: string) => {
            mockRequestedTopics.push(topic);
            // RealtimeClient.channel(): find-by-topic, return the EXISTING one.
            const existing = mockChannelsByTopic.get(topic);
            if (existing) return existing;
            const ch: FakeChannel = {
                topic,
                state: 'closed',
                bindingCount: 0,
                subscribeRan: 0,
                on() {
                    ch.bindingCount += 1;
                    return ch;
                },
                subscribe() {
                    // RealtimeChannel.subscribe() is wrapped in
                    // `if (this.state == CHANNEL_STATES.closed)` — a second
                    // caller on an already-joining channel is a SILENT no-op.
                    if (ch.state !== 'closed') return ch;
                    ch.state = 'joining';
                    ch.subscribeRan += 1;
                    return ch;
                },
            };
            mockChannelsByTopic.set(topic, ch);
            return ch;
        },
        // RealtimeClient._remove() filters BY TOPIC.
        removeChannel: (ch: FakeChannel) => {
            mockChannelsByTopic.delete(ch.topic);
        },
    },
}));

// Imported after the mocks so the hooks pick them up.
import { FriendsProvider, useFriends } from '../hooks/useFriends';
import { FamilyProvider, useFamily } from '../hooks/useFamily';

const FriendsConsumer = () => {
    const { data } = useFriends();
    return <Text>{`friends:${data.friends.length}`}</Text>;
};

/**
 * Publishes the live api so a test can call refresh(), and logs the spinner
 * flags on EVERY render. Reading the flags mid-await instead would race
 * React's commit — the render that carries `refreshing: true` lands when the
 * update flushes, not when setRefreshing is called.
 */
let latestFriendsApi: ReturnType<typeof useFriends> | null = null;
const renderLog: { loading: boolean; refreshing: boolean }[] = [];
const FriendsProbe = () => {
    const api = useFriends();
    latestFriendsApi = api;
    renderLog.push({ loading: api.loading, refreshing: api.refreshing });
    return null;
};
const FamilyConsumer = () => {
    const { chores } = useFamily();
    return <Text>{`chores:${chores.length}`}</Text>;
};

const mounted: { unmount: () => void }[] = [];
const mount = (ui: React.ReactElement) => {
    const result = render(ui);
    mounted.push(result);
    return result;
};

beforeEach(() => {
    mockChannelsByTopic.clear();
    mockRequestedTopics.length = 0;
    mockRpc.mockClear();
    mockFetchFamilyLinks.mockClear();
    mockFetchFamilyChores.mockClear();
});

afterEach(() => {
    while (mounted.length) mounted.pop()!.unmount();
});

describe('useFriends has one owner', () => {
    it('opens ONE channel for three co-mounted consumers', () => {
        mount(
            <FriendsProvider>
                <FriendsConsumer />
                <FriendsConsumer />
                <FriendsConsumer />
            </FriendsProvider>,
        );

        // Pre-fix this was three channel() calls on one topic: three consumers,
        // one shared object, two silently-swallowed subscribes, dead realtime.
        expect(mockRequestedTopics).toEqual(['friend_requests_overview:me']);
        expect(mockChannelsByTopic.size).toBe(1);
        const channel = mockChannelsByTopic.get('friend_requests_overview:me')!;
        expect(channel.subscribeRan).toBe(1);
        // Two `.on()` bindings, not six — the server ACKs what the client holds.
        expect(channel.bindingCount).toBe(2);
    });

    it('fetches the overview once, not once per consumer', () => {
        mount(
            <FriendsProvider>
                <FriendsConsumer />
                <FriendsConsumer />
                <FriendsConsumer />
            </FriendsProvider>,
        );

        expect(mockRpc).toHaveBeenCalledTimes(1);
        expect(mockRpc).toHaveBeenCalledWith('list_friends_overview');
    });

    it('keeps the channel alive when one consumer unmounts', () => {
        const Host = ({ showSecond }: { showSecond: boolean }) => (
            <FriendsProvider>
                <FriendsConsumer />
                {showSecond ? <FriendsConsumer /> : null}
            </FriendsProvider>
        );
        const view = mount(<Host showSecond />);

        view.rerender(<Host showSecond={false} />);

        // The provider owns the channel, so a consumer going away cannot take
        // realtime with it. Pre-fix the first consumer to unmount called
        // removeChannel on the object the others were sharing.
        expect(mockChannelsByTopic.has('friend_requests_overview:me')).toBe(true);
        expect(mockChannelsByTopic.get('friend_requests_overview:me')!.state).toBe('joining');
    });
});

describe('useFamily has one owner', () => {
    it('opens ONE channel for three co-mounted consumers', () => {
        mount(
            <FamilyProvider>
                <FamilyConsumer />
                <FamilyConsumer />
                <FamilyConsumer />
            </FamilyProvider>,
        );

        expect(mockRequestedTopics).toEqual(['family-chores-me']);
        expect(mockChannelsByTopic.size).toBe(1);
        const channel = mockChannelsByTopic.get('family-chores-me')!;
        expect(channel.subscribeRan).toBe(1);
        // Four `.on()` bindings, not twelve.
        expect(channel.bindingCount).toBe(4);
    });

    it('keeps the channel alive when one consumer unmounts', () => {
        const Host = ({ showSecond }: { showSecond: boolean }) => (
            <FamilyProvider>
                <FamilyConsumer />
                {showSecond ? <FamilyConsumer /> : null}
            </FamilyProvider>
        );
        const view = mount(<Host showSecond />);

        view.rerender(<Host showSecond={false} />);

        expect(mockChannelsByTopic.has('family-chores-me')).toBe(true);
        expect(mockChannelsByTopic.get('family-chores-me')!.state).toBe('joining');
    });
});

describe('only the caller that owns a spinner raises one', () => {
    /**
     * The instance is shared app-wide now, so an unmoded refetch would drive
     * the Friends tab's RefreshControl and every open FriendPicker's spinner
     * from a realtime wakeup. A realtime wakeup driving a RefreshControl
     * mid-inset is the dashboard-freeze class already fixed in useDashboardData
     * and useGoals, so sharing the instance without tagging the fetches would
     * have traded one bug for a worse one.
     */
    const mountProbe = async () => {
        // render() must not be called inside act() — RTL already acts
        // internally and reads .root afterwards. Mount, then flush.
        mount(
            <FriendsProvider>
                <FriendsProbe />
            </FriendsProvider>,
        );
        await act(async () => {});
        return latestFriendsApi!;
    };

    afterEach(() => {
        latestFriendsApi = null;
        renderLog.length = 0;
    });

    it('settles with both spinners down after the initial load', async () => {
        await mountProbe();
        expect(latestFriendsApi!.loading).toBe(false);
        expect(latestFriendsApi!.refreshing).toBe(false);
    });

    it('a background refetch raises NEITHER spinner', async () => {
        const api = await mountProbe();
        renderLog.length = 0;

        let settle: (v: unknown) => void = () => {};
        mockRpc.mockImplementationOnce(() => new Promise((res) => { settle = res; }));

        let inFlight: Promise<void>;
        await act(async () => { inFlight = api.refresh(); });

        // This is the path realtime, AppState foreground and every
        // post-mutation refresh() take. No commit may carry either spinner —
        // checked while the fetch is still open, which is when a spinner would
        // be up if one were raised at all.
        expect(renderLog.some((r) => r.loading || r.refreshing)).toBe(false);

        await act(async () => {
            settle({ data: { friends: [], incoming_pending: [], outgoing_pending: [] }, error: null });
            await inFlight;
        });
        expect(latestFriendsApi!.loading).toBe(false);
        expect(latestFriendsApi!.refreshing).toBe(false);
    });

    /**
     * Holds the RPC open so the in-flight render actually commits. Awaiting an
     * already-resolved fetch inside one act() batch coalesces raise and lower
     * into a single commit, and the spinner state under test is never observed.
     */
    const pullWithPendingRpc = async (mode: 'refresh' | 'initial') => {
        const api = await mountProbe();
        renderLog.length = 0;

        let settle: (v: unknown) => void = () => {};
        mockRpc.mockImplementationOnce(() => new Promise((res) => { settle = res; }));

        let inFlight: Promise<void>;
        await act(async () => { inFlight = api.refresh(mode); });
        const duringFetch = [...renderLog];

        await act(async () => {
            settle({ data: { friends: [], incoming_pending: [], outgoing_pending: [] }, error: null });
            await inFlight;
        });
        return duringFetch;
    };

    it('a user pull raises refreshing, never the skeleton', async () => {
        const duringFetch = await pullWithPendingRpc('refresh');

        // The RefreshControl spins...
        expect(duringFetch).toContainEqual({ loading: false, refreshing: true });
        // ...and the list skeleton never does, so the friends already on screen
        // (and every open FriendPicker) are left alone.
        expect(duringFetch.some((r) => r.loading)).toBe(false);
        expect(latestFriendsApi!.refreshing).toBe(false);
    });

    it('an initial load raises the skeleton, never the RefreshControl', async () => {
        const duringFetch = await pullWithPendingRpc('initial');

        expect(duringFetch).toContainEqual({ loading: true, refreshing: false });
        expect(duringFetch.some((r) => r.refreshing)).toBe(false);
        expect(latestFriendsApi!.loading).toBe(false);
    });
});

describe('the bug this prevents, still reproducible on the providerless path', () => {
    /**
     * Without a provider every consumer falls back to its OWN enabled store —
     * which is exactly what the pre-fix hook was for every consumer, always.
     * Pinning it here does two jobs: it proves the mock above reproduces
     * dedupe-by-topic faithfully rather than passing the fixed code vacuously,
     * and it is the reason FriendsProvider must stay mounted in app/_layout.tsx
     * rather than being left to individual screens.
     */
    it('three providerless consumers share one dead channel', () => {
        mount(
            <>
                <FriendsConsumer />
                <FriendsConsumer />
                <FriendsConsumer />
            </>,
        );

        // Three calls, one topic: the 2nd and 3rd were handed the 1st's object.
        expect(mockRequestedTopics).toEqual([
            'friend_requests_overview:me',
            'friend_requests_overview:me',
            'friend_requests_overview:me',
        ]);
        expect(mockChannelsByTopic.size).toBe(1);

        const channel = mockChannelsByTopic.get('friend_requests_overview:me')!;
        // Six bindings on the shared object, but only ONE subscribe actually
        // ran — the other two hit the closed-guard and returned silently. The
        // server ACKs the join holding two bindings while the client holds six,
        // and realtime-js errors the whole channel. This is the silent death.
        expect(channel.bindingCount).toBe(6);
        expect(channel.subscribeRan).toBe(1);
    });

    it('and the first to unmount takes realtime away from the others', () => {
        const Host = ({ showFirst }: { showFirst: boolean }) => (
            <>
                {showFirst ? <FriendsConsumer /> : null}
                <FriendsConsumer />
            </>
        );
        const view = mount(<Host showFirst />);
        expect(mockChannelsByTopic.has('friend_requests_overview:me')).toBe(true);

        view.rerender(<Host showFirst={false} />);

        // removeChannel filters by topic, so the survivor's channel is gone too.
        expect(mockChannelsByTopic.has('friend_requests_overview:me')).toBe(false);
    });
});

describe('the fallback instance stays inert when a provider is mounted', () => {
    it('does not let a consumer open a second channel or refetch', () => {
        // useFriends() constructs a private fallback store on every call
        // (hooks cannot be called conditionally). If `enabled` ever stopped
        // gating it, each consumer would be back to its own channel + RPC —
        // which is the original bug wearing a provider.
        mount(
            <FriendsProvider>
                <FriendsConsumer />
                <FriendsConsumer />
            </FriendsProvider>,
        );

        expect(mockRequestedTopics).toHaveLength(1);
        expect(mockRpc).toHaveBeenCalledTimes(1);
    });
});
