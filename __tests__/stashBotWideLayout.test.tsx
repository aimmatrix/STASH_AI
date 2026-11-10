/* eslint-disable @typescript-eslint/no-require-imports */
// Stash Bot on a wide screen (an unfolded foldable, an iPad): Stash Bot on the left half
// with its name, growth line and (on Today) its speech bubble under it; the tabs, the shop
// and the earn rows on the right half. Phones and large text keep the stacked layout.
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { DEFAULT_LOOK } from '../lib/stashPet/catalog';
import { NO_HABITS } from '../lib/stashPet/habits';

import StashScreen from '../app/stash';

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
        priceOf: () => 100, minStageOf: () => 'baby', refresh: jest.fn(), claimGoal: jest.fn(), refreshGoals: jest.fn(),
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
jest.mock('../lib/i18n/translationStore', () => ({ translateUiString: (s: string) => s, fillTokens: (s: string) => s, getActiveTranslationLanguage: () => 'en' }));
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'user-a' } }) }));
jest.mock('@react-navigation/native', () => ({ useIsFocused: () => true }));
jest.mock('../lib/quickExpenseEvents', () => ({ requestQuickExpenseOpen: jest.fn() }));
jest.mock('../lib/referral', () => ({ shareStashBotInvite: jest.fn(async () => false) }));
jest.mock('../lib/stashBot/words', () => ({ memoryLabel: () => '', moodName: () => 'Happy', personalityName: () => 'Ray of sunshine', roman: (n: number) => String(n) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 24, right: 0, bottom: 20, left: 0 }) }));
jest.mock('@react-native-async-storage/async-storage', () => ({ __esModule: true, default: { getItem: jest.fn(async () => null), setItem: jest.fn(async () => {}) } }));

const onWindow = (width: number, height: number, fontScale = 1) =>
    jest.spyOn(jest.requireActual('react-native'), 'useWindowDimensions').mockReturnValue({ width, height, scale: 3, fontScale });
afterEach(() => jest.restoreAllMocks());

const flat = (id: string) => StyleSheet.flatten(screen.getByTestId(id).props.style) ?? {};
const has = (id: string, text: string) => screen.getByTestId(id).findAll((n: ReturnType<typeof screen.getByTestId>) => n.props.children === text).length > 0;
const inStage = (text: string) => has('stash-stage', text);
const inPanel = (text: string) => has('stash-panel', text);

async function open() {
    render(<StashScreen />);
    await act(async () => {});
}

describe('Stash Bot on a wide screen', () => {
    it('puts Stash Bot on the left half and the tabs on the right half of an unfolded foldable', async () => {
        onWindow(904, 640);
        await open();
        expect(flat('stash-stage').width).toBe(452);
        expect(inStage('Stash Bot')).toBe(true);
        expect(inPanel('Stash Bot')).toBe(false);
        expect(inPanel('Today')).toBe(true);
        expect(inPanel('Dress up')).toBe(true);
    });

    it('shows the speech bubble under Stash Bot on Today, and keeps the shop on the right in Dress up', async () => {
        onWindow(904, 640);
        await open();
        expect(inStage('Psst. Log a coffee.')).toBe(true);
        expect(inPanel('Psst. Log a coffee.')).toBe(false);
        fireEvent.press(screen.getByText('Dress up'));
        await act(async () => {});
        expect(inStage('Psst. Log a coffee.')).toBe(false);
        expect(inPanel('Hats')).toBe(true);
        expect(inStage('Stash Bot')).toBe(true);
    });

    it('keeps the stacked phone layout on a phone and at large text sizes', async () => {
        onWindow(390, 844);
        await open();
        expect(flat('stash-stage').width).toBeUndefined();
        expect(inStage('Stash Bot')).toBe(false);
        expect(inPanel('Stash Bot')).toBe(true);
        expect(inPanel('Psst. Log a coffee.')).toBe(true);
        screen.unmount();

        onWindow(904, 640, 2);
        await open();
        expect(inPanel('Stash Bot')).toBe(true);
        expect(inStage('Stash Bot')).toBe(false);
    });
});
