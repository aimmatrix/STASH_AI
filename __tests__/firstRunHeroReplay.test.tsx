/**
 * FirstRunTutorial gating (2026-07-24).
 *
 * The greeting animation replays on every cold start, but the first-run chain
 * it triggers on the way out — seen-key, legacy-tour suppression, funnel
 * events, and `onDone` (which starts the coach-mark walkthrough) — must stay
 * once per account. These tests pin both halves of that split.
 *
 * "Cold start" is modelled by clearing the module's launch-scoped gate, which
 * is what a fresh JS runtime does to it.
 */
import React from 'react';
import { act, fireEvent, render } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

const mockMarkTourSeen = jest.fn(async () => {});
const mockHeroShown = jest.fn();
const mockHeroCompleted = jest.fn();

jest.mock('../lib/featureTour', () => ({ markTourSeen: (...a: unknown[]) => mockMarkTourSeen(...(a as [])) }));
jest.mock('../lib/analytics', () => ({
    Analytics: {
        firstRunHeroShown: () => mockHeroShown(),
        firstRunHeroCompleted: () => mockHeroCompleted(),
    },
}));
jest.mock('../components/animations/FirstHello', () => ({ FirstHello: () => null }));

import { FirstRunTutorial, __resetFirstRunLaunchGateForTests } from '../components/FirstRunTutorial';

const USER = 'user-1';
const SEEN_KEY = `stash_dashboard_tutorial_v2_${USER}`;


/** Let the AsyncStorage read settle so `visible` has flipped. */
async function settle() {
    await act(async () => { await Promise.resolve(); });
}

/** A fresh launch. */
function coldStart() {
    __resetFirstRunLaunchGateForTests();
}

beforeEach(async () => {
    jest.clearAllMocks();
    await AsyncStorage.clear();
    coldStart();
});

describe('first-run hero', () => {
    it('plays and runs the full first-run chain on a brand-new account', async () => {
        const onDone = jest.fn();
        const { queryByLabelText } = render(<FirstRunTutorial userId={USER} onDone={onDone} />);
        await settle();

        expect(queryByLabelText('Continue to your dashboard')).not.toBeNull();
        expect(mockHeroShown).toHaveBeenCalledTimes(1);

        await act(async () => {
            fireEvent.press(queryByLabelText('Continue to your dashboard')!);
            await Promise.resolve();
        });

        expect(await AsyncStorage.getItem(SEEN_KEY)).toBe('1');
        expect(mockMarkTourSeen).toHaveBeenCalledWith(USER, 'acted');
        expect(mockHeroCompleted).toHaveBeenCalledTimes(1);
        expect(onDone).toHaveBeenCalledTimes(1);
    });

    it('replays the animation on the next cold start', async () => {
        await AsyncStorage.setItem(SEEN_KEY, '1');
        const { queryByLabelText } = render(<FirstRunTutorial userId={USER} />);
        await settle();

        expect(queryByLabelText('Continue to your dashboard')).not.toBeNull();
    });

    it('a replay fires no first-run side effects', async () => {
        await AsyncStorage.setItem(SEEN_KEY, '1');
        const onDone = jest.fn();
        const { queryByLabelText } = render(<FirstRunTutorial userId={USER} onDone={onDone} />);
        await settle();

        await act(async () => {
            fireEvent.press(queryByLabelText('Continue to your dashboard')!);
            await Promise.resolve();
        });

        // onDone starts the coach-mark walkthrough — replaying it every launch
        // is exactly what this gate exists to prevent.
        expect(onDone).not.toHaveBeenCalled();
        expect(mockMarkTourSeen).not.toHaveBeenCalled();
        expect(mockHeroShown).not.toHaveBeenCalled();
        expect(mockHeroCompleted).not.toHaveBeenCalled();
    });

    it('reports visibility and first-run state to the dashboard', async () => {
        const onVisibilityChange = jest.fn();
        const { queryByLabelText } = render(
            <FirstRunTutorial userId={USER} onVisibilityChange={onVisibilityChange} />,
        );
        await settle();
        expect(onVisibilityChange).toHaveBeenNthCalledWith(1, true, true);

        await act(async () => {
            fireEvent.press(queryByLabelText('Continue to your dashboard')!);
            await Promise.resolve();
        });
        expect(onVisibilityChange).toHaveBeenNthCalledWith(2, false, true);
    });

    /**
     * The bug this guards: without a replay signal the dashboard never learns
     * the first-run chain is done, so `firstRunReadyUserId` stays null and every
     * secondary prompt (coach marks, feature tour, PMF, notification pre-prompt)
     * is deferred forever for returning users.
     */
    it('reports a replay as not-first-run so returning users unblock', async () => {
        await AsyncStorage.setItem(SEEN_KEY, '1');
        const onVisibilityChange = jest.fn();
        render(<FirstRunTutorial userId={USER} onVisibilityChange={onVisibilityChange} />);
        await settle();

        expect(onVisibilityChange).toHaveBeenCalledWith(true, false);
    });

    it('reports not-first-run when the seen-key cannot be read', async () => {
        // Swap the reference directly and put it back: jest.spyOn against the
        // async-storage mock's namespace object does not restore cleanly, and a
        // half-restored getItem breaks every test that runs after this one.
        const original = AsyncStorage.getItem;
        AsyncStorage.getItem = jest.fn().mockRejectedValue(new Error('nope'));
        try {
            const onVisibilityChange = jest.fn();
            render(<FirstRunTutorial userId={USER} onVisibilityChange={onVisibilityChange} />);
            await settle();

            // An unreadable key must unblock the dashboard, not wedge it.
            expect(onVisibilityChange).toHaveBeenCalledWith(true, false);
        } finally {
            AsyncStorage.getItem = original;
        }
    });

    it('does not replay on a remount within the same launch', async () => {
        const first = render(<FirstRunTutorial userId={USER} />);
        await settle();
        expect(first.queryByLabelText('Continue to your dashboard')).not.toBeNull();
        first.unmount();

        const second = render(<FirstRunTutorial userId={USER} />);
        await settle();
        expect(second.queryByLabelText('Continue to your dashboard')).toBeNull();
    });

    it('still gives a second account its own first run in the same launch', async () => {
        const first = render(<FirstRunTutorial userId={USER} />);
        await settle();
        first.unmount();

        const second = render(<FirstRunTutorial userId="user-2" />);
        await settle();
        expect(second.queryByLabelText('Continue to your dashboard')).not.toBeNull();
    });
});
