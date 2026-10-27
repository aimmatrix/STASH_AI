/**
 * Today's asleep card (botOnboarding): the bot named at sign-up stays on Today once Pro has
 * ended, asleep, with one line that opens the paywall. Nobody else sees it: not Pro users,
 * not people who never named a bot here, not a bot that was gone before Pro ended, and not
 * anyone while the flag is off or Pro status is still loading.
 */
import React from 'react';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { StashBotAsleepCard } from '../components/stashBot/StashBotAsleepCard';
import { rememberBotName } from '../lib/stashBot/botIdentity';
import { DEFAULT_LOOK } from '../lib/stashPet/catalog';

let mockFlag = true;
let mockPhase = 'not_in_pilot';
let mockPro = { viewerIsPro: false, proStatusLoading: false };
const mockOpenPaywall = jest.fn();
const mockSleep = jest.fn();
const mockSetName = jest.fn();
jest.mock('@react-navigation/native', () => ({
    useFocusEffect: (cb: () => void | (() => void)) => jest.requireActual<typeof import('react')>('react').useEffect(cb, [cb]),
}));
jest.mock('../lib/featureFlags', () => ({ isBotOnboardingEnabled: () => mockFlag }));
jest.mock('../context/accessValue', () => ({ useAccess: () => ({ phase: mockPhase }) }));
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1' } }) }));
jest.mock('../context/ProStatusContext', () => ({ useProStatus: () => ({ ...mockPro, openPaywall: mockOpenPaywall }) }));
jest.mock('../lib/stashPet/api', () => ({
    sleepStashPet: () => mockSleep(),
    syncStashPet: jest.fn(),
    saveStashLook: jest.fn(),
    setStashBotName: (...a: unknown[]) => mockSetName(...a),
}));

const pet = (over: Record<string, unknown> = {}) => ({ look: { ...DEFAULT_LOOK, colour: 'sky' }, dead: false, name: 'Pip', asleep: true, ...over });

beforeEach(async () => {
    jest.clearAllMocks();
    await AsyncStorage.clear();
    mockFlag = true;
    mockPhase = 'not_in_pilot';
    mockPro = { viewerIsPro: false, proStatusLoading: false };
    mockSleep.mockResolvedValue(pet());
});

it('shows the named bot asleep, and the line opens Pro', async () => {
    await rememberBotName('u1', 'Pip');
    const ui = render(<StashBotAsleepCard />);
    await waitFor(() => expect(ui.getByText('Pip is asleep')).toBeTruthy());
    expect(ui.getByText('Pro wakes it up.')).toBeTruthy();
    fireEvent.press(ui.getByTestId('stash-bot-asleep-card'));
    expect(mockOpenPaywall).toHaveBeenCalledWith('stash_bot_asleep');
    expect(mockSleep).toHaveBeenCalledTimes(1);
});

it('uses the name kept on the phone when the server has none yet', async () => {
    await rememberBotName('u1', 'Bix');
    mockSleep.mockResolvedValue(pet({ name: null }));
    const ui = render(<StashBotAsleepCard />);
    await waitFor(() => expect(ui.getByText('Bix is asleep')).toBeTruthy());
    // and the server gets the name it missed
    expect(mockSetName).toHaveBeenCalledWith('Bix');
});

it.each([
    ['Pro can use the bot', () => { mockPro = { viewerIsPro: true, proStatusLoading: false }; }],
    ['Pro status is still loading', () => { mockPro = { viewerIsPro: false, proStatusLoading: true }; }],
    ['the flag is off', () => { mockFlag = false; }],
])('shows nothing when %s', async (_label, arrange) => {
    await rememberBotName('u1', 'Pip');
    arrange();
    const ui = render(<StashBotAsleepCard />);
    await new Promise((r) => setTimeout(r, 20));
    expect(ui.queryByTestId('stash-bot-asleep-card')).toBeNull();
    expect(mockSleep).not.toHaveBeenCalled();
});

it('shows nothing for someone who never named a bot here', async () => {
    const ui = render(<StashBotAsleepCard />);
    await new Promise((r) => setTimeout(r, 20));
    expect(ui.queryByTestId('stash-bot-asleep-card')).toBeNull();
    expect(mockSleep).not.toHaveBeenCalled();
});

it.each([
    ['the bot was gone before Pro ended', pet({ dead: true })],
    ['the server has no stash_pet_sleep yet (or is offline)', null],
])('shows nothing when %s', async (_label, answer) => {
    await rememberBotName('u1', 'Pip');
    mockSleep.mockResolvedValue(answer);
    const ui = render(<StashBotAsleepCard />);
    await waitFor(() => expect(mockSleep).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 20));
    expect(ui.queryByTestId('stash-bot-asleep-card')).toBeNull();
});

it('stays out of sight while "Your free Pro has ended" is showing, but still puts the bot to sleep', async () => {
    await rememberBotName('u1', 'Pip');
    mockPhase = 'expired';
    const ui = render(<StashBotAsleepCard />);
    await waitFor(() => expect(mockSleep).toHaveBeenCalledTimes(1));
    await new Promise((r) => setTimeout(r, 20));
    expect(ui.queryByTestId('stash-bot-asleep-card')).toBeNull();
});
