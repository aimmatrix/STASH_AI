// The speech bubble's seed (lib/screenSeeds.ts) is this phone's last line from the bot.
// It goes only when the bot really reboots, not when the pet first arrives after a
// paint without it.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, renderHook } from '@testing-library/react-native';
import { newFeelings } from '../supabase/functions/_shared/stashBotMind';
import { primeStashBotMind, useStashBot } from '../hooks/useStashBot';
import type { StashPetState } from '../lib/stashPet/api';

jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'user-a' } }) }));
jest.mock('@react-navigation/native', () => ({ useFocusEffect: () => {} }));
jest.mock('../lib/stashPet/demoServer', () => ({ STASH_PET_DEMO: false }));
// The server never answers here, so only the seed can show.
jest.mock('../lib/stashBot/api', () => ({ fetchBotSoul: () => new Promise(() => {}), askBot: jest.fn(), askEulogy: jest.fn(async () => null) }));

const pet = (reboots: number) => ({ reboots, dead: false }) as unknown as StashPetState;

beforeEach(async () => {
    await AsyncStorage.clear();
    const now = Date.now();
    const saved = {
        seed: 7, lifeNo: 2, bornAt: now, feelings: newFeelings(now), memories: [], pending: [], unsent: [],
        say: { text: 'Hello again', move: 'none', sceneMood: 'happy', at: now },
        lastSeenAt: now, lastCallAt: 0, calls: { day: '2026-11-10', n: 0 }, tomb: null,
    };
    await AsyncStorage.setItem('stash_bot_mind_v1:user-a', JSON.stringify(saved));
    await primeStashBotMind('user-a');
});

it('keeps the seed when the pet arrives after the first paint, and drops it on a real reboot', async () => {
    const { result, rerender } = renderHook(({ p }: { p: StashPetState | null }) => useStashBot(p), { initialProps: { p: null as StashPetState | null } });
    expect(result.current.say?.text).toBe('Hello again');

    rerender({ p: pet(1) }); // this life is the seed's own (lifeNo 2)
    expect(result.current.say?.text).toBe('Hello again');
    await act(async () => {});
    expect(result.current.say?.text).toBe('Hello again');

    rerender({ p: pet(2) }); // rebooted: a different bot
    await act(async () => {});
    expect(result.current.say).toBeNull();
});
