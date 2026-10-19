// Pro on Stash Bot: +5 the first time the app is opened each day.
//   - useStashPet collects it after the sync and shows it as an earn event (once).
//   - useStashProDaily collects it on app open, at most one call per day, and puts
//     the new balance in the pet screen's cache. Free users never call the server.
import { act, renderHook, waitFor } from '@testing-library/react-native';
import { DEFAULT_LOOK } from '../lib/stashPet/catalog';
import { NO_HABITS } from '../lib/stashPet/habits';
import type { StashPetState } from '../lib/stashPet/api';

let mockIsPro = true;
const mockStore = new Map<string, string>();
const mockSync = jest.fn();
const mockClaim = jest.fn();
jest.mock('@react-native-async-storage/async-storage', () => ({
    __esModule: true,
    default: {
        getItem: jest.fn(async (key: string) => mockStore.get(key) ?? null),
        setItem: jest.fn(async (key: string, value: string) => { mockStore.set(key, value); }),
    },
}));
jest.mock('@react-navigation/native', () => ({
    useFocusEffect: (effect: () => void) => require('react').useEffect(effect, [effect]),
}));
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1' } }) }));
jest.mock('../context/ProStatusContext', () => ({ useProStatus: () => ({ viewerIsPro: mockIsPro, proStatusLoading: false }) }));
jest.mock('../lib/stashPet/demoServer', () => ({ STASH_PET_DEMO: false }));
jest.mock('../lib/stashPet/api', () => ({
    syncStashPet: () => mockSync(),
    claimProDaily: () => mockClaim(),
    fetchStashPrices: async () => null,
    fetchStashGoals: async () => null, // goals not live: the screen shows the old earn rows
}));
import { useStashPet } from '../hooks/useStashPet';
import { useStashProDaily } from '../hooks/useStashProDaily';

const state = (extra: Partial<StashPetState> = {}): StashPetState => ({
    balance: 100, lifetime: 100, stage: 'baby', look: DEFAULT_LOOK, dead: false,
    daysSinceLog: 0, life: 'ok', owned: [], loggedToday: true, goalToday: false,
    reboots: 0, habits: NO_HABITS, earned: 0, events: [], created: false, today: '2026-10-19', ...extra,
});

beforeEach(() => {
    mockIsPro = true; mockStore.clear();
    mockSync.mockReset(); mockSync.mockResolvedValue({ ok: true, value: state({ earned: 10, events: [{ reason: 'daily_log', points: 10 }] }) });
    mockClaim.mockReset(); mockClaim.mockResolvedValue({ ok: true, claimed: true, points: 5, state: state({ balance: 105, lifetime: 105 }) });
});

describe('useStashPet', () => {
    it('adds the Pro +5 to what the sync paid, and marks it done', async () => {
        const hook = renderHook(() => useStashPet());
        await waitFor(() => expect(hook.result.current.loading).toBe(false));
        const s = hook.result.current.state!;
        expect(s.balance).toBe(105);
        expect(s.earned).toBe(15);
        expect(s.events).toEqual([{ reason: 'daily_log', points: 10 }, { reason: 'pro_daily', points: 5 }]);
        expect(s.proToday).toBe(true);
    });

    it('marks it done without a second payout when it was already collected', async () => {
        mockClaim.mockResolvedValue({ ok: true, claimed: false, points: 0, state: state({ balance: 105 }) });
        const hook = renderHook(() => useStashPet());
        await waitFor(() => expect(hook.result.current.loading).toBe(false));
        expect(hook.result.current.state).toMatchObject({ earned: 10, proToday: true });
        expect(hook.result.current.state!.events.some((e) => e.reason === 'pro_daily')).toBe(false);
    });

    it('never asks for it without Pro, and still shows the sync when the server says no', async () => {
        mockIsPro = false;
        const free = renderHook(() => useStashPet());
        await waitFor(() => expect(free.result.current.loading).toBe(false));
        expect(mockClaim).not.toHaveBeenCalled();
        free.unmount();
        mockIsPro = true;
        mockClaim.mockResolvedValue({ ok: false, reason: 'unavailable' });
        const pro = renderHook(() => useStashPet());
        await waitFor(() => expect(pro.result.current.loading).toBe(false));
        expect(pro.result.current.state).toMatchObject({ balance: 100, earned: 10 });
    });
});

describe('useStashProDaily', () => {
    it('collects once a day on open and updates the cached pet', async () => {
        mockStore.set('stash_pet_state_v1:u1', JSON.stringify(state()));
        const first = renderHook(() => useStashProDaily());
        await waitFor(() => expect(mockClaim).toHaveBeenCalledTimes(1));
        await waitFor(() => expect(JSON.parse(mockStore.get('stash_pet_state_v1:u1')!)).toMatchObject({ balance: 105, proToday: true }));
        first.unmount();
        renderHook(() => useStashProDaily());
        await act(async () => { await new Promise((r) => setTimeout(r, 10)); });
        expect(mockClaim).toHaveBeenCalledTimes(1); // already answered today
    });

    it('asks again on the next open when there is no pet yet, and never for a free user', async () => {
        mockClaim.mockResolvedValue({ ok: false, reason: 'no_pet' });
        const a = renderHook(() => useStashProDaily());
        await waitFor(() => expect(mockClaim).toHaveBeenCalledTimes(1));
        a.unmount();
        const b = renderHook(() => useStashProDaily());
        await waitFor(() => expect(mockClaim).toHaveBeenCalledTimes(2));
        b.unmount();
        mockIsPro = false; mockClaim.mockClear(); mockStore.clear();
        renderHook(() => useStashProDaily());
        await act(async () => { await new Promise((r) => setTimeout(r, 10)); });
        expect(mockClaim).not.toHaveBeenCalled();
    });
});
