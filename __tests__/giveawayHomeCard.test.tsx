// __tests__/giveawayHomeCard.test.tsx
//
// The home card is the giveaway's only permanent surface, so its two states
// have to be unambiguous: "you haven't entered" must never look like "you have
// zero points", and today's ticket line drives the daily habit the whole
// mechanic rests on.

import { fireEvent, render } from '@testing-library/react-native';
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

jest.mock('@shopify/react-native-skia', () => {
    const { View } = require('react-native');
    return { __esModule: true, Canvas: View, Circle: View, Blur: () => null };
});

jest.mock('../lib/i18n/translationStore', () => ({
    getActiveTranslationLanguage: () => 'en',
    subscribeActiveLanguage: () => () => undefined,
    translateUiString: (value: string) => value,
}));

jest.mock('../lib/supabase', () => ({ supabase: {} }));

import { GiveawayHomeCard } from '../components/giveaway/GiveawayHomeCard';
import type { GiveawayStatus } from '../lib/giveaway';

function status(over: Partial<GiveawayStatus> = {}): GiveawayStatus {
    return {
        active: true,
        starts_at: '2026-09-04T23:00:00Z',
        ends_at: new Date(Date.now() + 2.2 * 86_400_000).toISOString(),
        prize: 'MacBook Neo',
        colours: ['silver', 'blush', 'indigo', 'citrus'],
        entered: false,
        colour: null,
        entered_at: null,
        points: { total: 0, entry: 0, daily: 0, referral: 0, quests: 0, streak: 0 },
        day_key: '2026-09-15',
        today_logged: false,
        rank: null,
        participants: 812,
        referral: { code: 'ABC', friends_credited: 0, points_per_friend: 1, points_cap: 50 },
        age_eligible: true,
        min_age: 16,
        entry_points: 2,
        daily_points: 1,
        phase: 'main',
        quests: [],
        streak: { current: 0, bonuses: {}, earned: [] },
        retention: { ends_at: null, prize: null, points: 0 },
        ...over,
    };
}

const entered = (over: Partial<GiveawayStatus> = {}) => status({
    entered: true,
    colour: 'indigo',
    entered_at: '2026-09-15T09:00:00Z',
    points: { total: 9, entry: 2, daily: 5, referral: 2, quests: 0, streak: 0 },
    rank: 37,
    ...over,
});

describe('GiveawayHomeCard — not entered', () => {
    beforeEach(() => {
        jest.useFakeTimers().setSystemTime(new Date('2026-09-01T12:00:00Z'));
    });
    afterEach(() => {
        jest.useRealTimers();
    });

    it('sells the entry instead of showing a zero score', () => {
        const onPickColour = jest.fn();
        const { getByText, getByTestId, queryByText } = render(
            <GiveawayHomeCard status={status()} onPress={jest.fn()} onPickColour={onPickColour} onInvite={jest.fn()} />,
        );
        expect(getByText('MacBook Neo giveaway')).toBeTruthy();
        expect(getByText('Pick your colour to enter')).toBeTruthy();
        expect(queryByText('points')).toBeNull();
        expect(getByText('Starts 5th September · Ends 1st October at 12am UK time')).toBeTruthy();

        fireEvent.press(getByTestId('giveaway-home-pick'));
        expect(onPickColour).toHaveBeenCalled();
    });
});

describe('GiveawayHomeCard — entered', () => {
    it('shows points, rank, colour and the invite pill', () => {
        const onPress = jest.fn();
        const onInvite = jest.fn();
        const { getByText, getByTestId } = render(
            <GiveawayHomeCard status={entered()} onPress={onPress} onPickColour={jest.fn()} onInvite={onInvite} />,
        );
        expect(getByText('9')).toBeTruthy();
        expect(getByText('points')).toBeTruthy();
        expect(getByText('#37 of 812')).toBeTruthy();
        expect(getByTestId('giveaway-home-swatch')).toBeTruthy();
        expect(getByText('Invite friends · +1 each')).toBeTruthy();

        fireEvent.press(getByTestId('giveaway-home-invite'));
        expect(onInvite).toHaveBeenCalled();

        fireEvent.press(getByTestId('giveaway-home-card'));
        expect(onPress).toHaveBeenCalled();
    });

    it('switches today\'s line once the day is logged', () => {
        jest.useFakeTimers().setSystemTime(new Date('2026-09-20T12:00:00Z'));
        const open = render(
            <GiveawayHomeCard status={entered()} onPress={jest.fn()} onPickColour={jest.fn()} onInvite={jest.fn()} />,
        );
        expect(open.getByText('Log a spend today for +1')).toBeTruthy();
        expect(open.queryByText("Today's ticket earned ✓")).toBeNull();

        const done = render(
            <GiveawayHomeCard
                status={entered({ today_logged: true })}
                onPress={jest.fn()}
                onPickColour={jest.fn()}
                onInvite={jest.fn()}
            />,
        );
        expect(done.getByText("Today's ticket earned ✓")).toBeTruthy();
        expect(done.queryByText('Log a spend today for +1')).toBeNull();
        jest.useRealTimers();
    });

    it('does not ask for a log before the window opens', () => {
        jest.useFakeTimers().setSystemTime(new Date('2026-09-01T12:00:00Z'));
        const { getByText, queryByText } = render(
            <GiveawayHomeCard status={entered()} onPress={jest.fn()} onPickColour={jest.fn()} onInvite={jest.fn()} />,
        );
        expect(getByText('Daily tickets start 5th September')).toBeTruthy();
        expect(queryByText('Log a spend today for +1')).toBeNull();
        expect(getByText('Starts 5th September')).toBeTruthy();
        jest.useRealTimers();
    });
});
