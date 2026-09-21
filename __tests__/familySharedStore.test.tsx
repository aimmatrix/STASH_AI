/**
 * __tests__/familySharedStore.test.tsx
 *
 * Regression coverage for the shared family store (hooks/useFamily.tsx).
 *
 * `useFamily` used to be a plain per-screen hook, so every consumer owned a
 * private copy. Three screens call it — app/family/index.tsx (the hub),
 * app/family/chore/[id].tsx and app/family/monitor/[linkId].tsx — and all three
 * live under app/family/_layout.tsx, a plain <Stack>. Pushing a chore or a
 * monitor screen does NOT unmount the hub, so opening either one put two
 * instances on the topic `family-chores-${userId}`. That does not give you two
 * subscriptions, it gives you none:
 *
 *   supabase-js dedupes `channel()` by topic (RealtimeClient.channel() returns
 *   the existing channel for a topic it already holds), so the second instance
 *   received the SAME RealtimeChannel object and appended its four bindings to
 *   it. Its `subscribe()` was a no-op — subscribe() is wrapped in
 *   `if (this.state == CHANNEL_STATES.closed)` and the channel was already
 *   joining. The join payload had been snapshotted with only the first
 *   instance's four bindings, so the server ACKed four while the client now
 *   held eight; the reconciliation loop in `joinPush.receive('ok')` hits
 *   `undefined`, calls unsubscribe(), sets state to 'errored' and fires
 *   CHANNEL_ERROR "mismatch between server and client bindings for postgres
 *   changes". Nothing here passes a status callback to `.subscribe()`, so it
 *   failed COMPLETELY SILENTLY: realtime was dead, not doubled. Separately,
 *   whichever screen closed first called `removeChannel` on the shared object
 *   and tore realtime down for the screen still mounted.
 *
 * The store is now mounted once by `FamilyProvider` (app/family/_layout.tsx)
 * and these tests pin the properties that fix depends on.
 */

/** Which user id AuthContext currently reports. */
const mockUser: { current: string | null } = { current: 'parent-a' };
/** Every channel handed out, so the test can count and drive them. */
const mockChannels: { topic: string; handlers: (() => void)[]; removed: boolean }[] = [];

jest.mock('../lib/supabase', () => ({
    supabase: {
        // Mirrors RealtimeClient.channel(): it DEDUPES BY TOPIC and hands the
        // second caller the first caller's channel object. Reproducing that
        // here is the whole point — a mock that returned a fresh channel per
        // call would quietly pass the very bug this file exists to catch.
        channel: jest.fn((topic: string) => {
            const existing = mockChannels.find((c) => c.topic === topic && !c.removed);
            const entry = existing ?? { topic, handlers: [] as (() => void)[], removed: false };
            if (!existing) mockChannels.push(entry);
            const ch: Record<string, unknown> = {};
            ch.on = (_evt: string, _filter: unknown, cb: () => void) => { entry.handlers.push(cb); return ch; };
            ch.subscribe = () => ch;
            ch.__entry = entry;
            return ch;
        }),
        // RealtimeClient._remove() filters by TOPIC, so removing one caller's
        // handle removes it for every caller sharing that topic.
        removeChannel: jest.fn((ch: { __entry?: { removed: boolean } }) => {
            if (ch?.__entry) ch.__entry.removed = true;
        }),
    },
}));

jest.mock('../context/AuthContext', () => ({
    useAuth: () => ({ user: mockUser.current ? { id: mockUser.current } : null }),
}));

jest.mock('../lib/notificationService', () => ({
    setAppBadgeCount: jest.fn(async () => undefined),
}));

jest.mock('../lib/family', () => ({
    // Fresh objects per call, exactly as a real round trip returns: handing
    // every caller the same array would make the object-identity assertions
    // below pass even with a private store per screen.
    fetchFamilyLinks: jest.fn(async () => mockLinks.current.map((l: FamilyLink) => ({ ...l }))),
    fetchFamilyChores: jest.fn(async () => mockChores.current.map((c: FamilyChore) => ({ ...c }))),
    countActionable: jest.fn(() => 0),
}));

import { act, render, waitFor } from '@testing-library/react-native';
import React from 'react';
import { FamilyProvider, useFamily, type FamilyApi } from '../hooks/useFamily';
import { fetchFamilyChores, fetchFamilyLinks, type FamilyChore, type FamilyLink } from '../lib/family';
import { supabase } from '../lib/supabase';

const linkRow = (id: string): FamilyLink => ({
    id,
    parentId: 'parent-a',
    memberId: 'kid-1',
    status: 'active',
    createdAt: '2026-09-01T00:00:00Z',
    monitoringRequestedAt: null,
    monitoringConsentedAt: null,
    myRole: 'parent',
    counterpart: { id: 'kid-1', name: 'Sam', avatarUrl: null },
});

const choreRow = (id: string, linkId: string): FamilyChore => ({
    id,
    linkId,
    createdBy: 'parent-a',
    assigneeId: 'kid-1',
    kind: 'chore',
    title: 'Tidy the kitchen',
    note: null,
    rewardAmount: 5,
    rewardCurrency: 'GBP',
    destination: 'wallet',
    goalId: null,
    status: 'open',
    proofPath: null,
    proofSubmittedAt: null,
    declineReason: null,
    decidedAt: null,
    createdAt: '2026-09-01T00:00:00Z',
});

const mockLinks: { current: FamilyLink[] } = { current: [] };
const mockChores: { current: FamilyChore[] } = { current: [] };

/** The live value each mounted consumer last rendered with. */
const seen: Record<string, FamilyApi> = {};

function Consumer({ id }: { id: string }) {
    seen[id] = useFamily();
    return null;
}

const linkFetches = () => (fetchFamilyLinks as jest.Mock).mock.calls.length;
const channelCalls = () => (supabase.channel as jest.Mock).mock.calls.length;

beforeEach(() => {
    jest.clearAllMocks();
    mockChannels.length = 0;
    for (const k of Object.keys(seen)) delete seen[k];
    mockUser.current = 'parent-a';
    mockLinks.current = [linkRow('link-1')];
    mockChores.current = [choreRow('chore-1', 'link-1')];
});

/**
 * The defect itself, pinned so the mock above stays honest. These assertions
 * describe what the app did BEFORE the provider existed: rendering consumers
 * without a provider gives each one its own private store, which is exactly
 * what three per-screen `useFamily()` calls used to do.
 */
describe('family store — the shape the provider exists to prevent', () => {
    it('collapses two provider-less instances onto one channel object', async () => {
        render(
            <>
                <Consumer id="hub" />
                <Consumer id="chore" />
            </>,
        );

        await waitFor(() => expect(seen.hub.links).toHaveLength(1));

        // Two instances, two channel() calls — but supabase-js hands both the
        // SAME channel object, so the bindings pile up on one channel that only
        // ever joined with the first instance's four. Server ACKs 4, client
        // holds 8, realtime-js errors the channel and realtime dies silently.
        expect(channelCalls()).toBe(2);
        expect(mockChannels).toHaveLength(1);
        expect(mockChannels[0].handlers).toHaveLength(8);
    });

    it('lets one provider-less instance tear realtime down for the other', async () => {
        const { rerender } = render(
            <>
                <Consumer id="hub" />
                <Consumer id="chore" />
            </>,
        );
        await waitFor(() => expect(seen.hub.links).toHaveLength(1));

        // The pushed chore screen closes; the hub is still mounted underneath.
        rerender(<><Consumer id="hub" /></>);

        expect(mockChannels[0].removed).toBe(true);
    });
});

describe('family store — one instance, many screens', () => {
    it('fetches once no matter how many screens are mounted', async () => {
        render(
            <FamilyProvider>
                <Consumer id="hub" />
                <Consumer id="chore" />
                <Consumer id="monitor" />
            </FamilyProvider>,
        );

        await waitFor(() => expect(seen.hub.links).toHaveLength(1));

        // Pre-fix this was one full pass PER screen: three copies of every
        // family_links read plus every family_chores read, on every open of a
        // chore or a monitor screen.
        expect(linkFetches()).toBe(1);
        expect((fetchFamilyChores as jest.Mock).mock.calls).toHaveLength(1);
    });

    it('opens exactly one realtime channel with exactly its own four bindings', async () => {
        render(
            <FamilyProvider>
                <Consumer id="hub" />
                <Consumer id="chore" />
                <Consumer id="monitor" />
            </FamilyProvider>,
        );

        await waitFor(() => expect(mockChannels).toHaveLength(1));

        // One call, not one deduped object: three calls on the same topic would
        // still leave mockChannels at length 1, so the call count is the
        // assertion that actually discriminates.
        expect(channelCalls()).toBe(1);
        expect(mockChannels[0].topic).toBe('family-chores-parent-a');
        // family_chores INSERT + UPDATE, family_links by parent_id + member_id.
        // Eight here would mean the join ACK will fail binding reconciliation.
        expect(mockChannels[0].handlers).toHaveLength(4);
    });

    it('hands every screen the identical rows', async () => {
        render(
            <FamilyProvider>
                <Consumer id="hub" />
                <Consumer id="chore" />
                <Consumer id="monitor" />
            </FamilyProvider>,
        );

        await waitFor(() => expect(seen.hub.links).toHaveLength(1));

        // Same object, not merely equal: the hub's chore list, the open chore
        // and the monitor screen cannot drift apart or show a chore in a state
        // the screen behind it has already moved past.
        expect(seen.chore.links).toBe(seen.hub.links);
        expect(seen.monitor.links).toBe(seen.hub.links);
        expect(seen.chore.chores).toBe(seen.hub.chores);
        expect(seen.monitor.chores).toBe(seen.hub.chores);
    });

    it('keeps realtime alive when a pushed screen closes', async () => {
        const { rerender } = render(
            <FamilyProvider>
                <Consumer id="hub" />
                <Consumer id="chore" />
            </FamilyProvider>,
        );
        await waitFor(() => expect(mockChannels).toHaveLength(1));

        // The chore screen is popped; the hub underneath stays mounted.
        rerender(
            <FamilyProvider>
                <Consumer id="hub" />
            </FamilyProvider>,
        );

        // Pre-fix the closing screen called removeChannel on the SHARED channel
        // object and silently killed live chore updates for the hub.
        expect(mockChannels[0].removed).toBe(false);
        expect(supabase.removeChannel).not.toHaveBeenCalled();
    });

    it('still drives a refetch from the one surviving channel', async () => {
        render(
            <FamilyProvider>
                <Consumer id="hub" />
                <Consumer id="chore" />
            </FamilyProvider>,
        );
        await waitFor(() => expect(seen.hub.links).toHaveLength(1));
        const before = linkFetches();

        // A chore INSERT arrives. The whole point of the fix is that this event
        // still reaches a live channel and still refreshes both screens at once.
        act(() => { mockChannels[0].handlers[0](); });

        await waitFor(() => expect(linkFetches()).toBe(before + 1), { timeout: 2000 });
        expect(seen.chore.chores).toBe(seen.hub.chores);
    });

    it('unsubscribes when the whole family stack unmounts', async () => {
        const { unmount } = render(
            <FamilyProvider>
                <Consumer id="hub" />
            </FamilyProvider>,
        );
        await waitFor(() => expect(mockChannels).toHaveLength(1));

        // app/family is a root-level route, not a tab, so leaving Family
        // unmounts the provider — the store must not leak a live channel.
        unmount();

        expect(mockChannels[0].removed).toBe(true);
    });

    it('still works for a screen rendered with no provider above it', async () => {
        render(<Consumer id="solo" />);

        // The context fallback keeps isolated renders (unit tests, harnesses)
        // behaving exactly as they did before the provider existed.
        await waitFor(() => expect(seen.solo.links).toHaveLength(1));
        expect(seen.solo.myRole).toBe('parent');
        expect(channelCalls()).toBe(1);
    });
});
