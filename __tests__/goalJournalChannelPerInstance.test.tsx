/**
 * __tests__/goalJournalChannelPerInstance.test.tsx
 *
 * Regression cover for the "two screens on one realtime topic = realtime is
 * DEAD, not doubled" class (same bug as commits 039f45bb / 5003fdb6, here for
 * `app/goal-journal/[id].tsx`).
 *
 * `supabase.channel(topic)` DEDUPES BY TOPIC: `RealtimeClient.channel()` does
 * `getChannels().find(c => c.topic === 'realtime:' + topic)` and hands a later
 * caller the EXISTING channel. So two journal screens for one goal got ONE
 * channel: the second appended its `.on()` bindings to the shared object and
 * its `.subscribe()` no-opped, because `subscribe()`'s body is wrapped in
 * `if (this.state == CHANNEL_STATES.closed)` and the channel was already
 * joining/joined. The server then ACKed the join with fewer bindings than the
 * client held, the reconciliation loop in `joinPush.receive('ok')` hit
 * undefined, called `unsubscribe()` and errored the channel — silently, since
 * nothing passed a status callback. And the first screen to unmount called
 * `removeChannel(shared)`, which `_remove` filters BY TOPIC, killing realtime
 * for the screen still on display.
 *
 * Two instances of this screen for one goalId can co-mount: `router.push` has
 * no dedupe and `components/Pressable.tsx` has no double-tap guard, so a double
 * tap on any control that pushes `/goal-journal/${goalId}` mounts the route
 * twice for one id (pushed from `app/(tabs)/goals/[id].tsx` and
 * `app/goal-chat/[id].tsx`).
 *
 * The mock below reproduces dedupe-by-topic and the `closed`-guarded
 * `subscribe()` faithfully, so these tests FAIL against the pre-fix screen
 * rather than passing vacuously.
 */

import React from 'react';
// `/pure` = the same API WITHOUT the auto-cleanup afterEach. Two screens are
// mounted at once here, which is the whole point, and RTL's automatic cleanup
// hangs for the full hook timeout when it has to tear down two live trees
// (measured: 5s+ auto vs 14ms unmounting each by hand). Each test unmounts what
// it opened via the afterEach below instead.
import { render } from '@testing-library/react-native/pure';

// ---------- expo-router: both instances land on the SAME goal id ----------
jest.mock('expo-router', () => ({
    useLocalSearchParams: () => ({ id: 'goal-1' }),
    useRouter: () => ({ back: jest.fn(), push: jest.fn() }),
}));

// components/ui/ActionButtons -> expo-clipboard / expo-haptics ->
// expo-modules-core, which explodes at load under jest (known project gotcha).
// Stub the native leaves.
jest.mock('expo-clipboard', () => ({
    setStringAsync: jest.fn().mockResolvedValue(true),
    getStringAsync: jest.fn().mockResolvedValue(''),
}));
jest.mock('expo-haptics', () => ({
    impactAsync: jest.fn().mockResolvedValue(undefined),
    notificationAsync: jest.fn().mockResolvedValue(undefined),
    selectionAsync: jest.fn().mockResolvedValue(undefined),
    ImpactFeedbackStyle: { Light: 'light', Medium: 'medium', Heavy: 'heavy' },
    NotificationFeedbackType: { Success: 'success', Warning: 'warning', Error: 'error' },
}));

jest.mock('../context/AuthContext', () => ({
    useAuth: () => ({ user: { id: 'me' } }),
}));

// Loading chrome only, and orthogonal to the channel. Not required for these
// tests to pass — it is here purely for suite hygiene: its shimmer's
// reduce-motion observer resolves after the render returns, and the resulting
// unact()ed-update warnings are 54 console.error blocks / 1.7k lines of output
// per run of this file.
jest.mock('../components/skeletons/JournalSkeleton', () => {
    const { View } = jest.requireActual('react-native');
    return { __esModule: true, default: () => <View testID="journal-skeleton" /> };
});

// Pulls in expo-document-picker / expo-image-picker, which explode at load
// under jest. Nothing here touches the attachment paths.
jest.mock('../lib/journalAttachments', () => ({
    deleteJournalAttachment: jest.fn(),
    pickJournalFile: jest.fn(),
    pickJournalImage: jest.fn(),
    uploadJournalAttachment: jest.fn(),
}));

// ---------- supabase, with realtime-js's real dedupe semantics ----------
interface FakeChannel {
    topic: string;
    state: 'closed' | 'joining';
    bindingCount: number;
    /** Times subscribe() actually RAN (vs being swallowed by the closed-guard). */
    subscribeRan: number;
    statusCallback: ((status: string) => void) | null;
    on: (...args: unknown[]) => FakeChannel;
    subscribe: (cb?: (status: string) => void) => FakeChannel;
}

/** Live channels, keyed by topic — stands in for RealtimeClient.channels. */
const mockChannelsByTopic = new Map<string, FakeChannel>();
/** Every topic string passed to supabase.channel(), in call order. */
const mockRequestedTopics: string[] = [];
/** Distinct channel OBJECTS handed out (identity, not topic). */
const mockHandedOut: FakeChannel[] = [];

const mockMakeChannel = (topic: string): FakeChannel => {
    const ch: FakeChannel = {
        topic,
        state: 'closed',
        bindingCount: 0,
        subscribeRan: 0,
        statusCallback: null,
        on(...args: unknown[]) {
            // realtime-js appends bindings to the shared object unconditionally.
            void args;
            ch.bindingCount += 1;
            return ch;
        },
        subscribe(cb?: (status: string) => void) {
            // RealtimeChannel.subscribe() is wrapped in
            // `if (this.state == CHANNEL_STATES.closed) { ... }` — a second
            // caller on an already-joining channel is a SILENT no-op.
            if (ch.state !== 'closed') return ch;
            ch.state = 'joining';
            ch.subscribeRan += 1;
            ch.statusCallback = cb ?? null;
            return ch;
        },
    };
    return ch;
};

jest.mock('../lib/supabase', () => {
    // Chainable read builder: `.from().select().eq().maybeSingle()` and any
    // awaited shape resolve to an empty row.
    const builder: any = new Proxy(
        {},
        {
            get(_t, prop) {
                if (prop === 'then') {
                    return (resolve: (v: unknown) => unknown) => resolve({ data: null, error: null });
                }
                return () => builder;
            },
        },
    );
    return {
        supabase: {
            from: () => builder,
            channel: (topic: string) => {
                mockRequestedTopics.push(topic);
                // RealtimeClient.channel(): find-by-topic, return the EXISTING one.
                const existing = mockChannelsByTopic.get(topic);
                if (existing) {
                    mockHandedOut.push(existing);
                    return existing;
                }
                const created = mockMakeChannel(topic);
                mockChannelsByTopic.set(topic, created);
                mockHandedOut.push(created);
                return created;
            },
            removeChannel: (ch: FakeChannel) => {
                // RealtimeClient._remove() filters BY TOPIC.
                mockChannelsByTopic.delete(ch.topic);
            },
        },
    };
});

// Imported after the mocks so the screen picks them up.
import GoalJournalScreen from '../app/goal-journal/[id]';

const JOURNAL_TOPICS = () => mockRequestedTopics.filter((t) => t.startsWith('goal-journal-'));

/** Every render goes through `mount()` so the afterEach can tear it all down. */
const mounted: { unmount: () => void }[] = [];
const mount = () => {
    const result = render(<GoalJournalScreen />);
    mounted.push(result);
    return result;
};

beforeEach(() => {
    mockChannelsByTopic.clear();
    mockRequestedTopics.length = 0;
    mockHandedOut.length = 0;
});

afterEach(() => {
    while (mounted.length) mounted.pop()!.unmount();
});

describe('goal-journal realtime channel is per screen instance', () => {
    it('gives two co-mounted screens for one goal two DISTINCT topics', () => {
        mount();
        mount();

        const topics = JOURNAL_TOPICS();
        expect(topics).toHaveLength(2);
        // Pre-fix both were exactly `goal-journal-goal-1`.
        expect(new Set(topics).size).toBe(2);
        for (const t of topics) expect(t.startsWith('goal-journal-goal-1-')).toBe(true);
    });

    it('gives each screen its OWN channel whose subscribe() actually runs', () => {
        mount();
        mount();

        // Distinct objects — pre-fix the second call was handed the first's.
        expect(new Set(mockHandedOut).size).toBe(2);
        // Both joins really happened. Pre-fix the second subscribe() hit the
        // closed-guard and returned silently, so this was 1 across the shared
        // channel, and the server/client binding counts then diverged.
        expect(mockHandedOut.map((c) => c.subscribeRan)).toEqual([1, 1]);
        // One screen's bindings never land on another screen's channel.
        expect(mockHandedOut.map((c) => c.bindingCount)).toEqual([1, 1]);
    });

    it('leaves the surviving screen subscribed when the other unmounts', () => {
        const first = mount();
        mount();

        first.unmount();
        mounted.splice(mounted.indexOf(first), 1);

        // removeChannel filters by topic; pre-fix that one shared topic was the
        // second screen's only channel, so backing out of one killed the other.
        expect(mockChannelsByTopic.size).toBe(1);
        const survivor = [...mockChannelsByTopic.values()][0];
        expect(survivor.state).toBe('joining');
    });

    it('warns on CHANNEL_ERROR / TIMED_OUT instead of failing silently', () => {
        const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
        mount();

        const channel = mockHandedOut[0];
        // The silence is what let this class hide in the first place.
        expect(channel.statusCallback).toBeInstanceOf(Function);

        channel.statusCallback!('CHANNEL_ERROR');
        channel.statusCallback!('TIMED_OUT');
        expect(warn).toHaveBeenCalledTimes(2);
        expect(warn.mock.calls.map((c) => String(c[0]))).toEqual([
            expect.stringContaining('CHANNEL_ERROR'),
            expect.stringContaining('TIMED_OUT'),
        ]);

        warn.mockRestore();
    });
});
