/* eslint-disable @typescript-eslint/no-require-imports */
/**
 * The bot page, stash_bot_lifecycle (owner rules 3 Nov 2026): a dying bot offers one primary
 * action, "Use spare battery", explains the spare before the tap, and never shows the gravestone.
 * A dead bot's gravestone says why it shut down.
 */
import React from 'react';
import { act, fireEvent, render } from '@testing-library/react-native';

import StashScreen from '../app/stash';
import { parseState } from '../lib/stashPet/api';

jest.mock('../lib/supabase', () => ({ supabase: { rpc: jest.fn(), from: jest.fn() } }));
jest.mock('expo-haptics', () => ({ notificationAsync: jest.fn(async () => {}), NotificationFeedbackType: { Success: 'success' } }));
const mockRouter = { replace: jest.fn(), navigate: jest.fn() };
const mockInsertSpare = jest.fn();
let mockState: ReturnType<typeof parseState> = null;
const mockPet = jest.fn(() => ({
    state: mockState, previous: null, loading: false, error: null, insertSpare: mockInsertSpare, reboot: jest.fn(),
    buy: jest.fn(), saveLook: jest.fn(), gym: jest.fn(), acknowledgeSize: jest.fn(), priceOf: () => 0, minStageOf: () => 'baby',
    refresh: jest.fn(), goals: null, claimGoal: jest.fn(), refreshGoals: jest.fn(),
}));
jest.mock('expo-router', () => ({ useRouter: () => mockRouter }));
jest.mock('../context/ProStatusContext', () => ({ useProStatus: () => ({ viewerIsPro: true, proStatusLoading: false, openPaywall: jest.fn() }) }));
jest.mock('../lib/stashPet/demoServer', () => ({ STASH_PET_DEMO: false }));
jest.mock('../hooks/useStashPet', () => ({ useStashPet: () => mockPet() }));
jest.mock('../hooks/useBotName', () => ({ useBotName: (name?: string | null) => name ?? 'Stash Bot' }));
jest.mock('../hooks/useStashBot', () => ({ useStashBot: () => ({ soul: null, record: jest.fn(), tomb: null }) }));
jest.mock('../components/stashPet/StashScene', () => {
    const R = require('react');
    return { StashScene: R.forwardRef(() => null) };
});
jest.mock('../components/Text', () => ({ Text: require('react-native').Text }));
jest.mock('../components/Pressable', () => ({ Pressable: require('react-native').Pressable }));
jest.mock('../components/ui/Disclosure', () => ({ Disclosure: () => null }));
jest.mock('../lib/analytics', () => ({ track: jest.fn() }));
jest.mock('../lib/i18n/translationStore', () => ({
    translateUiString: (s: string) => s,
    fillTokens: (s: string, vars: Record<string, string>) => Object.entries(vars || {}).reduce((acc, [k, v]) => acc.split(k).join(v), s),
}));
jest.mock('../lib/quickExpenseEvents', () => ({ requestQuickExpenseOpen: jest.fn() }));
jest.mock('../lib/referral', () => ({ shareStashBotInvite: jest.fn(async () => false) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }) }));

const base = { balance: 120, lifetime: 300, stage: 'baby', look: {}, owned: [], reboots: 0, name: 'Pip' };

beforeEach(() => { jest.clearAllMocks(); });

it('a dying bot: one primary action, the spare explained, no gravestone', async () => {
    mockState = parseState({ ...base, dead: false, days_since_log: 6, dying: true, can_use_spare: true, spares_left: 2, rescue_until: new Date(Date.now() + 30 * 3600e3).toISOString() });
    mockInsertSpare.mockResolvedValue({ ok: true });
    const ui = render(<StashScreen />);
    await act(async () => {});
    expect(ui.getAllByText('Use spare battery').length).toBe(1);
    expect(ui.getByText(/Pip ran out of battery\. Use a spare by/)).toBeTruthy();
    expect(ui.getByTestId('stash-spare-card')).toBeTruthy();
    expect(ui.getByText('2 of 3')).toBeTruthy();
    expect(ui.getByText(/After 3 spares, every shutdown is final/)).toBeTruthy();
    expect(ui.queryByText(/Here lies/)).toBeNull();
    expect(ui.queryByText('Start a new Stash Bot')).toBeNull();
    await act(async () => { fireEvent.press(ui.getByText('Use spare battery')); });
    expect(mockInsertSpare).toHaveBeenCalledTimes(1);
});

it('day 6 with a spare waiting says it runs out of battery, not that it dies for good', async () => {
    mockState = parseState({ ...base, dead: false, days_since_log: 6, spares_left: 3, spared_this_life: false });
    const ui = render(<StashScreen />);
    await act(async () => {});
    expect(ui.getByText('Log today, or Pip runs out of battery tomorrow.')).toBeTruthy();
    expect(ui.queryByText('Use spare battery')).toBeNull();
});

it('an older server (no spare keys) keeps the old warning', async () => {
    mockState = parseState({ ...base, dead: false, days_since_log: 6 });
    const ui = render(<StashScreen />);
    await act(async () => {});
    expect(ui.getByText('Log today or Stash Bot dies tomorrow. If it dies, it’s gone for good.')).toBeTruthy();
});

it('the gravestone says a switched-off bot ran out its 14 days, and when spares are all used', async () => {
    mockState = parseState({ ...base, dead: true, days_since_log: 7, died_reason: 'switched_off', spares_left: 0 });
    const ui = render(<StashScreen />);
    await act(async () => {});
    expect(ui.getByText(/switched off for 14 days after Pro ended/)).toBeTruthy();
    expect(ui.getByText(/All 3 spare batteries on this account are used/)).toBeTruthy();
    expect(ui.getByText('Here lies Pip')).toBeTruthy();
});
