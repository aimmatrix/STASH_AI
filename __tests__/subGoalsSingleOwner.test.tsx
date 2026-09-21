/**
 * __tests__/subGoalsSingleOwner.test.tsx
 *
 * The goal detail screen used to mount THREE useSubGoals instances for one goal:
 * its own (app/(tabs)/goals/[id].tsx), plus one inside <SubGoalList> and one
 * inside <SubGoalBottomSheet> — both of which the screen renders in its own JSX,
 * zero levels of prop drilling away.
 *
 * That was not merely wasteful. supabase-js DEDUPES `channel()` BY TOPIC, so
 * instances 2 and 3 were handed instance 1's RealtimeChannel, appended their
 * bindings to it, and their `.subscribe()` silently no-opped because the channel
 * was no longer `closed`. The server then ACKed the join with fewer bindings than
 * the client held and realtime-js errored the whole channel ("mismatch between
 * server and client bindings for postgres changes"). Nothing passed a status
 * callback, so it failed silently: sub-goal realtime was DEAD, not tripled. And
 * the first instance to unmount called removeChannel on the shared object,
 * killing it for the others.
 *
 * Two independent guards, because they fail independently:
 *   1. the children no longer call the hook at all (the real fix — deletion);
 *   2. if two instances DO co-exist, their topics differ (the backstop, because
 *      nothing stops the same goal being pushed onto the stack twice).
 */

/** Every channel handed out, so the test can count topics and removals. */
const mockChannels: { topic: string; removed: boolean }[] = [];

jest.mock('../lib/supabase', () => ({
    supabase: {
        rpc: jest.fn(async () => ({ data: [], error: null })),
        // Mirrors RealtimeClient.channel(): DEDUPES BY TOPIC, handing the second
        // caller the first caller's object. Reproducing that is the whole point —
        // a mock returning a fresh channel per call passes the very bug this
        // file exists to catch.
        channel: jest.fn((topic: string) => {
            const existing = mockChannels.find((c) => c.topic === topic && !c.removed);
            const entry = existing ?? { topic, removed: false };
            if (!existing) mockChannels.push(entry);
            const ch: Record<string, unknown> = {};
            ch.on = () => ch;
            ch.subscribe = () => ch;
            ch.__entry = entry;
            return ch;
        }),
        // RealtimeClient._remove() filters by TOPIC, so one caller's removal
        // removes it for everyone sharing that topic.
        removeChannel: jest.fn((ch: { __entry?: { removed: boolean } }) => {
            if (ch?.__entry) ch.__entry.removed = true;
        }),
    },
}));

jest.mock('../lib/goals', () => ({
    emitGoalsChanged: jest.fn(),
    GOALS_CHANGED_EVENT: 'goals-changed',
}));

// Component edges that have nothing to do with subscriptions.
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('@gorhom/bottom-sheet', () => ({
    __esModule: true,
    default: ({ children }: { children?: unknown }) => children ?? null,
    BottomSheetScrollView: ({ children }: { children?: unknown }) => children ?? null,
}));
jest.mock('../components/BottomSheetTextInput', () => ({ BottomSheetTextInput: () => null }));
jest.mock('expo-haptics', () => ({
    notificationAsync: jest.fn(() => Promise.resolve()),
    NotificationFeedbackType: { Success: 'success' },
}));
jest.mock('../context/ProStatusContext', () => ({
    useProStatus: () => ({ isPro: true, openPaywall: jest.fn() }),
}));
jest.mock('../lib/subscription', () => ({ canCreateSubGoal: jest.fn(async () => true) }));
jest.mock('../lib/i18n/translationStore', () => ({
    translateUiString: (v: string) => v,
    getActiveTranslationLanguage: () => 'en',
    subscribeActiveLanguage: () => () => undefined,
}));

import { act, render, renderHook, waitFor } from '@testing-library/react-native';
import React from 'react';
import { SubGoalList } from '../components/SubGoalList';
import { SubGoalBottomSheet } from '../components/SubGoalBottomSheet';
import { useSubGoals } from '../hooks/useSubGoals';
import { supabase } from '../lib/supabase';

/**
 * The OLD `parentGoalId` prop, passed deliberately. Post-fix both components
 * ignore it. Pre-fix it is precisely what drove their own useSubGoals instance,
 * its RPC and its channel. Without it this test would go green against the
 * broken code, because `useSubGoals(undefined)` is guarded and subscribes to
 * nothing — a false green worth guarding against explicitly.
 */
const legacyProps: { parentGoalId: string } = { parentGoalId: 'goal-1' };

beforeEach(() => {
    jest.clearAllMocks();
    mockChannels.length = 0;
});

describe('sub-goal children are presentational', () => {
    it('SubGoalList neither fetches nor subscribes', async () => {
        render(<SubGoalList {...legacyProps} subGoals={[]} loading={false} />);
        await act(async () => {});

        expect(supabase.channel).not.toHaveBeenCalled();
        expect(supabase.rpc).not.toHaveBeenCalled();
    });

    it('SubGoalBottomSheet neither fetches nor subscribes', async () => {
        render(<SubGoalBottomSheet {...legacyProps} onCreate={jest.fn(async () => 'new-id')} />);
        await act(async () => {});

        // It only ever wanted `create`. Paying a round trip, an event listener
        // and a realtime subscription for a write function was the cheapest of
        // the three instances to delete.
        expect(supabase.channel).not.toHaveBeenCalled();
        expect(supabase.rpc).not.toHaveBeenCalled();
    });

    it('renders the rows it is handed without asking the network for them', async () => {
        const { getByText } = render(
            <SubGoalList
                {...legacyProps}
                subGoals={[{ sub_goal_id: 's1', name: 'Flights', target_amount: 400, current_amount: 120 }]}
                loading={false}
            />,
        );
        await act(async () => {});

        expect(getByText('Flights')).toBeTruthy();
        expect(supabase.rpc).not.toHaveBeenCalled();
    });
});

describe('sub-goal realtime survives two instances of one goal', () => {
    it('gives co-mounted instances distinct topics', async () => {
        // Two goal detail screens for the same id — a double tap on a goal card
        // pushes /(tabs)/goals/[id] twice and nothing dedupes it.
        renderHook(() => {
            useSubGoals('goal-1');
            useSubGoals('goal-1');
        });

        await waitFor(() => expect(mockChannels).toHaveLength(2));
        expect(mockChannels[0].topic).not.toBe(mockChannels[1].topic);
        expect(mockChannels.every((c) => c.topic.startsWith('sub-goals-goal-1-'))).toBe(true);
    });

    it('leaves the survivor subscribed when one instance unmounts', async () => {
        const { unmount } = renderHook(() => useSubGoals('goal-1'));
        const other = renderHook(() => useSubGoals('goal-1'));

        await waitFor(() => expect(mockChannels).toHaveLength(2));
        unmount();

        // Exactly one removed. Sharing a topic meant removeChannel took the
        // other screen's realtime down with it.
        await waitFor(() => expect(mockChannels.filter((c) => c.removed)).toHaveLength(1));
        expect(mockChannels.filter((c) => !c.removed)).toHaveLength(1);
        other.unmount();
    });
});
