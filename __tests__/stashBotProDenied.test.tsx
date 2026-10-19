/* eslint-disable @typescript-eslint/no-require-imports */
import { act, renderHook } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { StashPetState } from '../lib/stashPet/api';

import { useStashBot } from '../hooks/useStashBot';
const mockAsk = jest.fn();
const mockSoul = jest.fn();
let mockUserId = 'pro-user';
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { id: mockUserId } }) }));
jest.mock('../lib/stashPet/demoServer', () => ({ STASH_PET_DEMO: false }));
jest.mock('../lib/stashBot/api', () => ({
    askBot: (...args: unknown[]) => mockAsk(...args),
    fetchBotSoul: () => mockSoul(),
    askEulogy: jest.fn().mockResolvedValue(null),
}));
jest.mock('@react-navigation/native', () => ({
    useFocusEffect: (effect: () => void) => require('react').useEffect(effect, [effect]),
}));
jest.mock('../lib/i18n/translationStore', () => ({
    getActiveTranslationLanguage: () => 'en', translateUiString: (s: string) => s,
}));


// Only the fields the mind reads; the pet hook itself is tested separately.
const pet = { dead: false, reboots: 0 } as StashPetState;
beforeEach(async () => {
    jest.useFakeTimers();
    await AsyncStorage.clear();
    mockUserId = 'pro-user';
    mockAsk.mockReset();
    mockAsk.mockResolvedValue({ ok: false, error: 'pro_required' });
    mockSoul.mockResolvedValue({ ok: false, error: 'unavailable' });
});
afterEach(() => jest.useRealTimers());

it('a 402 produces no bubble/callback or retries, even after more loud events', async () => {
    const onSay = jest.fn();
    const hook = renderHook(() => useStashBot(pet, onSay));
    await act(async () => {});
    await act(async () => { jest.advanceTimersByTime(1500); });
    expect(mockAsk).toHaveBeenCalledTimes(1);
    expect(hook.result.current.say).toBeNull();
    expect(hook.result.current.thinking).toBe(false);
    expect(onSay).not.toHaveBeenCalled();
    act(() => { hook.result.current.record('log'); hook.result.current.record('poke'); });
    await act(async () => { jest.advanceTimersByTime(120000); });
    expect(mockAsk).toHaveBeenCalledTimes(1);
    expect(onSay).not.toHaveBeenCalled();
    const saved = JSON.parse((await AsyncStorage.getItem('stash_bot_mind_v1:pro-user'))!);
    expect(saved.pending).toEqual([]);
    expect(saved.unsent).toEqual([]);
});

it('does not carry an account denial into the next signed-in account', async () => {
    const hook = renderHook(() => useStashBot(pet));
    await act(async () => {});
    await act(async () => { jest.advanceTimersByTime(1500); });
    expect(mockAsk).toHaveBeenCalledTimes(1);
    mockUserId = 'other-user';
    hook.rerender({});
    await act(async () => {});
    await act(async () => { jest.advanceTimersByTime(1500); });
    expect(mockAsk).toHaveBeenCalledTimes(2);
});
