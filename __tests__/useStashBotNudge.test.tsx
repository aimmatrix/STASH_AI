import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import { useStashBotNudge } from '../hooks/useStashBotNudge';
import { loadNudgeHistory } from '../lib/stashBot/nudgeHistory';
import type { StashPetState } from '../lib/stashPet/api';

// jest.mock calls below are hoisted above these imports by babel-jest.
process.env.TZ = 'Europe/London';

let mockUserId: string | null = 'u1';
let mockGoals: { id: string; name: string; current_amount: number; target_amount: number; completed_at?: string | null }[] = [];
let mockTile: { data: unknown; ageMs: number } | null = null;
const mockEmit = jest.fn();
jest.mock('@react-navigation/native', () => ({
    useFocusEffect: (effect: () => void) => jest.requireActual<typeof import('react')>('react').useEffect(effect, [effect]),
}));
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: mockUserId ? { id: mockUserId } : null }) }));
jest.mock('../hooks/useGoals', () => ({ useGoals: () => ({ goals: mockGoals }) }));
jest.mock('../lib/analytics', () => ({ emit: (...a: unknown[]) => mockEmit(...a) }));
jest.mock('../lib/loggingStreak', () => ({ getLoggingStreak: async () => 0 }));
jest.mock('../lib/tileCache', () => ({ getCachedTile: async () => mockTile }));
jest.mock('../lib/stashPet/demoServer', () => ({ STASH_PET_DEMO: false }));

/** Tuesday 20 October 2026, 12:00 London. */
const NOW = new Date(2026, 9, 20, 12).getTime();

const pet = (extra: Partial<StashPetState> = {}): StashPetState => ({
    balance: 0, lifetime: 0, stage: 'baby', look: { colour: 'mint', led: 'green', face: 'smile', wear: {} }, dead: false,
    daysSinceLog: 0, life: 'ok', owned: [], loggedToday: true, goalToday: false, reboots: 0, habits: null,
    earned: 0, events: [], created: false, ...extra,
});

beforeEach(async () => {
    mockUserId = 'u1'; mockGoals = []; mockTile = null; mockEmit.mockReset();
    await AsyncStorage.clear();
    jest.spyOn(Date, 'now').mockReturnValue(NOW);
});
afterEach(() => jest.restoreAllMocks());

it('says nothing without a pet', async () => {
    const { result } = renderHook(() => useStashBotNudge());
    await act(async () => {});
    expect(result.current.nudge).toBeNull();
});

it('uses the caller\'s pet, records one show per visit and a tap, and fires both events', async () => {
    const source = { pet: pet({ loggedToday: false }), seed: 5, mood: 'happy' as const };
    const { result } = renderHook(() => useStashBotNudge(source));
    await waitFor(() => expect(result.current.nudge?.analyticsKey).toBe('log_today'));
    const first = result.current.nudge;
    act(() => { result.current.markShown(); result.current.markShown(); });
    expect(mockEmit).toHaveBeenCalledTimes(1);
    expect(mockEmit).toHaveBeenCalledWith('stash_bot_nudge_shown', { nudge: 'log_today', reaction: 'nudge' });
    act(() => result.current.markTapped());
    expect(mockEmit).toHaveBeenLastCalledWith('stash_bot_nudge_tapped', { nudge: 'log_today', reaction: 'nudge' });
    // Still on screen: it does not cap itself away.
    expect(result.current.nudge).toBe(first);
    await waitFor(async () => {
        const h = await loadNudgeHistory('u1', NOW);
        expect(h.shown.map((e) => e.id)).toEqual(['log_today']);
        expect(h.tapped.map((e) => e.id)).toEqual(['log_today']);
    });
});

it('a dead bot shows nothing', async () => {
    const { result } = renderHook(() => useStashBotNudge({ pet: pet({ dead: true, life: 'dead' }) }));
    await act(async () => {});
    expect(result.current.nudge).toBeNull();
});

it('falls back to the cached pet and bot, the shared goals and the cached bills tile', async () => {
    await AsyncStorage.setItem('stash_pet_state_v1:u1', JSON.stringify(pet()));
    await AsyncStorage.setItem('stash_bot_mind_v1:u1', JSON.stringify({ seed: 9, feelings: { mood: 'sulking' } }));
    mockTile = { ageMs: 1000, data: { subscriptions: { dueThisCycle: [{ id: 's1', name: 'Spotify', amountMinor: 999, nextBillingDate: '2026-10-21', billingDay: 21 }] } } };
    mockGoals = [{ id: 'g1', name: 'Car', current_amount: 950, target_amount: 1000 }];
    const { result } = renderHook(() => useStashBotNudge());
    await waitFor(() => expect(result.current.nudge?.analyticsKey).toBe('bill_tomorrow'));
    expect(result.current.nudge?.cta?.route).toBe('/billing');
});

it('ignores a stale bills tile and passes budgets through', async () => {
    mockTile = { ageMs: 2 * 86_400_000, data: { subscriptions: { dueThisCycle: [{ id: 's1', name: 'Spotify', amountMinor: 999, nextBillingDate: '2026-10-21', billingDay: 21 }] } } };
    const { result } = renderHook(() => useStashBotNudge({ pet: pet(), budgets: [{ category: 'Groceries', spent: 120, limit: 100 }] }));
    await waitFor(() => expect(result.current.nudge?.analyticsKey).toBe('over_budget'));
});

it('keys on the user id: another account starts from its own history', async () => {
    const source = { pet: pet({ loggedToday: false }), seed: 5 };
    const { result, rerender } = renderHook(() => useStashBotNudge(source));
    await waitFor(() => expect(result.current.nudge?.analyticsKey).toBe('log_today'));
    act(() => result.current.markTapped());
    mockUserId = 'u2';
    rerender({});
    await waitFor(() => expect(result.current.nudge?.analyticsKey).toBe('log_today'));
    expect((await loadNudgeHistory('u2', NOW)).tapped).toEqual([]);
});
