// __tests__/giveawayEntryCard.test.tsx
//
// The entry card is the only place a user can join the giveaway, and it is the
// one surface that writes: a mispicked colour or a swallowed error is a support
// ticket the founder can't reconstruct. These cover the four states that matter
// — the grid, the disabled-until-picked button, the success handoff, and the
// inline (never Alert) error.

import { fireEvent, render, waitFor } from '@testing-library/react-native';
import React from 'react';

jest.mock('expo-constants', () => ({ __esModule: true, default: { expoConfig: { version: '9.9.9' } } }));
jest.mock('expo-localization', () => ({
    getLocales: () => [{ languageTag: 'en-GB' }],
    getCalendars: () => [{ timeZone: 'Europe/London' }],
}));
jest.mock('expo-secure-store', () => ({
    getItemAsync: jest.fn(() => Promise.resolve(null)),
    setItemAsync: jest.fn(() => Promise.resolve()),
    AFTER_FIRST_UNLOCK: 'afterFirstUnlock',
}));

jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));

jest.mock('../lib/i18n/translationStore', () => ({
    getActiveTranslationLanguage: () => 'en',
    subscribeActiveLanguage: () => () => undefined,
    translateUiString: (value: string) => value,
}));

// Reduced motion on: the success pop settles immediately, so assertions see the
// final state rather than a frame mid-spring.
jest.mock('react-native-reanimated', () => {
    const { View } = require('react-native');
    return {
        __esModule: true,
        default: { View, createAnimatedComponent: () => View },
        useReducedMotion: () => true,
        useSharedValue: (v: number) => ({ value: v }),
        useAnimatedStyle: () => ({}),
        withSpring: (v: number) => v,
    };
});

jest.mock('expo-haptics', () => ({
    impactAsync: jest.fn(() => Promise.resolve()),
    selectionAsync: jest.fn(() => Promise.resolve()),
    notificationAsync: jest.fn(() => Promise.resolve()),
    ImpactFeedbackStyle: { Light: 'light', Medium: 'medium', Heavy: 'heavy' },
    NotificationFeedbackType: { Success: 'success' },
}));

jest.mock('../lib/supabase', () => ({ supabase: {} }));
jest.mock('../lib/analytics', () => ({
    Analytics: { giveawayEntered: jest.fn() },
    track: jest.fn(),
}));

const mockEnter = jest.fn();
jest.mock('../lib/giveaway', () => ({
    ...jest.requireActual('../lib/giveaway'),
    enterGiveaway: (colour: string) => mockEnter(colour),
    fetchGiveawayStatus: jest.fn(),
}));

import { Analytics } from '../lib/analytics';
import { GiveawayEntryCard } from '../components/giveaway/GiveawayEntryCard';
import type { GiveawayStatus } from '../lib/giveaway';

function status(over: Partial<GiveawayStatus> = {}): GiveawayStatus {
    return {
        active: true,
        starts_at: '2026-09-14T00:00:00Z',
        ends_at: new Date(Date.now() + 2.2 * 86_400_000).toISOString(),
        prize: 'MacBook Neo',
        colours: ['silver', 'blush', 'indigo', 'citrus'],
        entered: false,
        colour: null,
        entered_at: null,
        points: { total: 0, entry: 0, daily: 0, referral: 0 },
        day_key: '2026-09-15',
        today_logged: false,
        rank: null,
        participants: 812,
        referral: { code: 'ABC', friends_credited: 0, points_per_friend: 1, points_cap: 50 },
        age_eligible: true,
        min_age: 16,
        entry_points: 2,
        daily_points: 1,
        ...over,
    };
}

beforeEach(() => {
    mockEnter.mockReset();
    (Analytics.giveawayEntered as jest.Mock).mockClear();
});

describe('GiveawayEntryCard', () => {
    it('renders all four colour swatches', () => {
        const { getByTestId } = render(
            <GiveawayEntryCard visible status={status()} onEntered={jest.fn()} onDismiss={jest.fn()} />,
        );
        for (const colour of ['silver', 'blush', 'indigo', 'citrus']) {
            expect(getByTestId(`giveaway-swatch-${colour}`)).toBeTruthy();
        }
    });

    it('keeps the primary action inert until a colour is picked', () => {
        const { getByTestId, getByText } = render(
            <GiveawayEntryCard visible status={status()} onEntered={jest.fn()} onDismiss={jest.fn()} />,
        );
        expect(getByText('Choose a colour')).toBeTruthy();
        fireEvent.press(getByTestId('giveaway-enter'));
        expect(mockEnter).not.toHaveBeenCalled();

        fireEvent.press(getByTestId('giveaway-swatch-indigo'));
        expect(getByText('Enter with Indigo')).toBeTruthy();
    });

    it('enters with the picked colour and hands the new status back', async () => {
        const next = status({ entered: true, colour: 'blush', points: { total: 2, entry: 2, daily: 0, referral: 0 } });
        mockEnter.mockResolvedValue(next);
        const onEntered = jest.fn();
        const { getByTestId } = render(
            <GiveawayEntryCard visible status={status()} onEntered={onEntered} onDismiss={jest.fn()} />,
        );

        fireEvent.press(getByTestId('giveaway-swatch-blush'));
        fireEvent.press(getByTestId('giveaway-enter'));

        await waitFor(() => expect(mockEnter).toHaveBeenCalledWith('blush'));
        expect(Analytics.giveawayEntered).toHaveBeenCalledWith({ colour: 'blush', first_time: true });
        await waitFor(() => expect(getByTestId('giveaway-success')).toBeTruthy());
        await waitFor(() => expect(onEntered).toHaveBeenCalledWith(next), { timeout: 3000 });
    });

    it('shows the thrown message inline instead of an Alert', async () => {
        mockEnter.mockRejectedValue(new Error('Giveaway is closed'));
        const { getByTestId } = render(
            <GiveawayEntryCard visible status={status()} onEntered={jest.fn()} onDismiss={jest.fn()} />,
        );

        fireEvent.press(getByTestId('giveaway-swatch-citrus'));
        fireEvent.press(getByTestId('giveaway-enter'));

        await waitFor(() => expect(getByTestId('giveaway-error')).toHaveTextContent('Giveaway is closed'));
    });

    it('dismisses on Maybe later', () => {
        const onDismiss = jest.fn();
        const { getByTestId } = render(
            <GiveawayEntryCard visible status={status()} onEntered={jest.fn()} onDismiss={onDismiss} />,
        );
        fireEvent.press(getByTestId('giveaway-later'));
        expect(onDismiss).toHaveBeenCalled();
    });
});
