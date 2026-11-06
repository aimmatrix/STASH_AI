/* eslint-disable @typescript-eslint/no-require-imports */
// The room layout: Stash Bot stays on screen, the panel says one thing, three doors open
// sheets under it. New bots get it first; existing bots keep their screen until the flag.
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { DEFAULT_LOOK } from '../lib/stashPet/catalog';
import { NO_HABITS } from '../lib/stashPet/habits';

import StashScreen from '../app/stash';
import { FEATURE_FLAGS } from '../constants/featureFlags';

jest.mock('expo-haptics', () => ({ selectionAsync: jest.fn(async () => {}), impactAsync: jest.fn(async () => {}), notificationAsync: jest.fn(async () => {}) }));
jest.mock('expo-router', () => ({ useRouter: () => ({ replace: jest.fn(), back: jest.fn(), navigate: jest.fn() }) }));
jest.mock('../context/ProStatusContext', () => ({ useProStatus: () => ({ viewerIsPro: true, proStatusLoading: false, openPaywall: jest.fn() }) }));
jest.mock('../lib/stashPet/demoServer', () => ({ STASH_PET_DEMO: false }));
const mockState = {
    balance: 105, lifetime: 105, stage: 'baby', look: DEFAULT_LOOK, dead: false,
    daysSinceLog: 0, life: 'ok', owned: [], loggedToday: false, goalToday: false,
    reboots: 0, habits: NO_HABITS, earned: 0, events: [], created: false, today: '2026-10-26',
};
jest.mock('../hooks/useStashPet', () => ({
    useStashPet: () => ({
        state: mockState, previous: null, loading: false, error: null, goals: null,
        buy: jest.fn(), saveLook: jest.fn(), reboot: jest.fn(), gym: jest.fn(), acknowledgeSize: jest.fn(),
        priceOf: (key: string) => (key.endsWith(':bow') ? 100 : 0), minStageOf: () => 'baby', refresh: jest.fn(), claimGoal: jest.fn(), refreshGoals: jest.fn(),
    }),
}));
const mockBot = {
    soul: { voice: 'sunshine' }, feelings: { mood: 'happy', love: 80 }, say: { text: 'Psst. Log a coffee.', at: 1 },
    memories: [], thinking: false, tomb: null, record: jest.fn(),
};
jest.mock('../hooks/useBotName', () => ({ useBotName: (name?: string | null) => name ?? null }));
jest.mock('../hooks/useStashBot', () => ({ useStashBot: () => mockBot }));
jest.mock('../components/stashPet/StashScene', () => ({
    canShowStash3D: () => false,
    StashScene: require('react').forwardRef(() => null),
}));
jest.mock('../components/Text', () => ({ Text: require('react-native').Text }));
jest.mock('../components/Pressable', () => ({ Pressable: require('react-native').Pressable }));
jest.mock('../components/ui/Disclosure', () => ({ Disclosure: () => null }));
jest.mock('../lib/analytics', () => ({ track: jest.fn() }));
jest.mock('../lib/i18n/translationStore', () => ({ translateUiString: (s: string) => s, fillTokens: (s: string) => s }));
jest.mock('../lib/quickExpenseEvents', () => ({ requestQuickExpenseOpen: jest.fn() }));
jest.mock('../lib/referral', () => ({ shareStashBotInvite: jest.fn(async () => false) }));
jest.mock('../lib/stashBot/words', () => ({ memoryLabel: () => '', moodName: () => 'Happy', personalityName: () => 'Ray of sunshine', roman: (n: number) => String(n) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 24, right: 0, bottom: 20, left: 0 }) }));
jest.mock('@react-native-async-storage/async-storage', () => ({ __esModule: true, default: { getItem: jest.fn(async () => null), setItem: jest.fn(async () => {}) } }));


const onWindow = (width: number, height: number) =>
    jest.spyOn(jest.requireActual('react-native'), 'useWindowDimensions').mockReturnValue({ width, height, scale: 3, fontScale: 1 });
const flags = FEATURE_FLAGS as { stashBotRoomForEveryone: boolean };
afterEach(() => {
    jest.restoreAllMocks();
    flags.stashBotRoomForEveryone = false;
    Object.assign(mockState, { created: false, life: 'ok', loggedToday: false });
});

async function open() {
    render(<StashScreen />);
    await act(async () => {});
}

describe('Stash Bot room layout', () => {
    it('leaves an existing bot on the screen it knows', async () => {
        onWindow(390, 844);
        await open();
        expect(screen.getByRole('tab', { name: 'Today' })).toBeTruthy();
        expect(screen.queryByTestId('stash-room-doors')).toBeNull();
    });

    it('gives a brand-new bot the room: one line, three doors, one button', async () => {
        onWindow(390, 844);
        mockState.created = true;
        await open();
        expect(screen.getByTestId('stash-room-doors')).toBeTruthy();
        expect(screen.getByText('Psst. Log a coffee.')).toBeTruthy();
        expect(screen.queryByRole('tab', { name: 'Today' })).toBeNull();
        expect(screen.getByText('Log today’s spending')).toBeTruthy();
        expect(screen.getByText('+10')).toBeTruthy();
    });

    it('keeps a wide screen on the two-pane layout', async () => {
        onWindow(904, 640);
        flags.stashBotRoomForEveryone = true;
        await open();
        expect(screen.queryByTestId('stash-room-doors')).toBeNull();
    });

    it('opens each door under Stash Bot and closes back to the room', async () => {
        onWindow(390, 844);
        flags.stashBotRoomForEveryone = true;
        await open();
        const stageHome = StyleSheet.flatten(screen.getByTestId('stash-stage').props.style).height;
        for (const [door, title] of [['Earn', 'Earn Stash Bucks'], ['Gym', 'Gym'], ['Dress up', 'Dress up']]) {
            fireEvent.press(screen.getByRole('button', { name: door }));
            expect(screen.getByRole('header', { name: title })).toBeTruthy();
            expect(StyleSheet.flatten(screen.getByTestId('stash-stage').props.style).height).toBeLessThan(stageHome);
            fireEvent.press(screen.getByRole('button', { name: 'Close' }));
            expect(screen.getByTestId('stash-room-doors')).toBeTruthy();
        }
    });

    it('hides Play where there is no 3D bot to play with', async () => {
        onWindow(390, 844);
        flags.stashBotRoomForEveryone = true;
        await open();
        expect(screen.queryByRole('button', { name: 'Play' })).toBeNull();
    });

    it('moves what the old list held into About', async () => {
        onWindow(390, 844);
        flags.stashBotRoomForEveryone = true;
        await open();
        fireEvent.press(screen.getByRole('button', { name: 'Stash Bot, Baby' }));
        expect(screen.getByText('What Stash Bot picked up')).toBeTruthy();
        expect(screen.getByText('What Stash Bot remembers')).toBeTruthy();
        expect(screen.getByText('Share Stash Bot')).toBeTruthy();
    });

    it('shows the battery warning only when something is wrong', async () => {
        onWindow(390, 844);
        flags.stashBotRoomForEveryone = true;
        await open();
        expect(screen.queryByText('Stash Bot is sleepy. Log today to charge it.')).toBeNull();
        screen.unmount();
        mockState.life = 'low';
        await open();
        expect(screen.getByText('Stash Bot is sleepy. Log today to charge it.')).toBeTruthy();
    });

    it('drops an unpaid try-on when Dress up closes', async () => {
        onWindow(390, 844);
        flags.stashBotRoomForEveryone = true;
        await open();
        fireEvent.press(screen.getByRole('button', { name: 'Dress up' }));
        fireEvent.press(screen.getAllByRole('button').find((b) => /^Bow,/.test(b.props.accessibilityLabel ?? ''))!);
        expect(screen.getByText(/^Buy /)).toBeTruthy();
        fireEvent.press(screen.getByRole('button', { name: 'Close' }));
        expect(screen.queryByText(/^Buy /)).toBeNull();
    });
});
