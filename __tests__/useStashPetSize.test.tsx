import { act, renderHook, waitFor } from '@testing-library/react-native';
import { DEFAULT_LOOK } from '../lib/stashPet/catalog';
import { NO_HABITS } from '../lib/stashPet/habits';
import type { StashPetState } from '../lib/stashPet/api';

let mockUserId = 'a';
const mockStore = new Map<string, string>();
const mockRead = jest.fn(async (key: string) => mockStore.get(key) ?? null);
const mockSync = jest.fn();
const mockGym = jest.fn();
jest.mock('@react-native-async-storage/async-storage', () => ({
    __esModule: true,
    default: {
        getItem: (key: string) => mockRead(key),
        setItem: jest.fn(async (key: string, value: string) => { mockStore.set(key, value); }),
    },
}));
jest.mock('@react-navigation/native', () => ({
    useFocusEffect: (effect: () => void) => require('react').useEffect(effect, [effect]),
}));
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { id: mockUserId } }) }));
jest.mock('../context/ProStatusContext', () => ({ useProStatus: () => ({ viewerIsPro: false }) }));
jest.mock('../lib/stashPet/demoServer', () => ({ STASH_PET_DEMO: false }));
jest.mock('../lib/stashPet/api', () => ({
    syncStashPet: () => mockSync(),
    fetchStashPrices: async () => null,
    fetchStashGoals: async () => null, // goals not live: the screen shows the old earn rows
    stashGym: () => mockGym(),
}));
import { __resetStashPetSeedsForTests, useStashPet } from '../hooks/useStashPet';

const state = (extra: Partial<StashPetState> = {}): StashPetState => ({
    balance: 100, lifetime: 1200, stage: 'teen', look: DEFAULT_LOOK, dead: false,
    daysSinceLog: 0, life: 'ok', owned: [], loggedToday: true, goalToday: false,
    reboots: 0, habits: { ...NO_HABITS, mealsOut: 30 }, earned: 0, events: [], created: false,
    today: '2026-10-17', ...extra,
});

beforeEach(() => {
    mockUserId = 'a'; mockStore.clear(); mockRead.mockReset(); __resetStashPetSeedsForTests();
    mockRead.mockImplementation(async key => mockStore.get(key) ?? null);
    mockSync.mockReset(); mockSync.mockResolvedValue({ ok: true, value: state() });
    mockGym.mockReset();
});

it('retains the daily size limit across refreshes and screen remounts', async () => {
    const first = renderHook(() => useStashPet());
    await waitFor(() => expect(first.result.current.loading).toBe(false));
    expect(first.result.current.state?.bodySize?.stage).toBe(1);
    await act(() => first.result.current.refresh());
    expect(first.result.current.state?.bodySize?.stage).toBe(1);
    first.unmount();
    const reopened = renderHook(() => useStashPet());
    await waitFor(() => expect(reopened.result.current.loading).toBe(false));
    expect(reopened.result.current.state?.bodySize?.stage).toBe(1);
    mockSync.mockResolvedValue({ ok: true, value: state({ today: '2026-10-18' }) });
    await act(() => reopened.result.current.refresh());
    expect(reopened.result.current.state?.bodySize?.stage).toBe(2);
});

it('waits for the saved size before syncing, even with slow storage', async () => {
    let finishRead!: (raw: string) => void;
    mockRead.mockImplementationOnce(() => new Promise(resolve => { finishRead = resolve; }));
    const hook = renderHook(() => useStashPet());
    expect(mockSync).not.toHaveBeenCalled();
    await act(async () => finishRead(JSON.stringify(state({ bodySize: { stage: 2, changedOn: '2026-10-17' } }))));
    await waitFor(() => expect(hook.result.current.loading).toBe(false));
    expect(hook.result.current.state?.bodySize?.stage).toBe(2);
});

it('keeps each account’s size separate', async () => {
    mockStore.set('stash_pet_state_v1:a', JSON.stringify(state({ bodySize: { stage: 3, changedOn: '2026-10-17' } })));
    const hook = renderHook(() => useStashPet());
    await waitFor(() => expect(hook.result.current.state?.bodySize?.stage).toBe(3));
    mockUserId = 'b';
    mockSync.mockResolvedValue({ ok: true, value: state({ habits: NO_HABITS }) });
    hook.rerender({});
    await waitFor(() => expect(hook.result.current.state?.bodySize?.stage).toBe(0));
    expect(JSON.parse(mockStore.get('stash_pet_state_v1:a')!).bodySize.stage).toBe(3);
});

it('lets a successful workout reduce size one step today', async () => {
    mockStore.set('stash_pet_state_v1:a', JSON.stringify(state({ bodySize: { stage: 3, changedOn: '2026-10-17' } })));
    const hook = renderHook(() => useStashPet());
    await waitFor(() => expect(hook.result.current.loading).toBe(false));
    mockGym.mockResolvedValue({ ok: true, state: state({ habits: { ...NO_HABITS, mealsOut: 15, gymWeek: 1 } }) });
    await act(() => hook.result.current.gym());
    expect(hook.result.current.state?.bodySize?.stage).toBe(2);
});


it('resets visual size when Stash is rebooted to a baby', async () => {
    mockStore.set('stash_pet_state_v1:a', JSON.stringify(state({ bodySize: { stage: 3, changedOn: '2026-10-17' } })));
    const hook = renderHook(() => useStashPet());
    await waitFor(() => expect(hook.result.current.loading).toBe(false));
    mockSync.mockResolvedValue({ ok: true, value: state({ stage: 'baby', lifetime: 0, reboots: 1 }) });
    await act(() => hook.result.current.refresh());
    expect(hook.result.current.state?.bodySize?.stage).toBe(0);
});

it('keeps an unseen size change across visits and acknowledges only the matching final size', async () => {
    mockStore.set('stash_pet_state_v1:a', JSON.stringify(state({ bodySize: { stage: 1, seenStage: 1, changedOn: '2026-10-16' } })));
    const first = renderHook(() => useStashPet());
    await waitFor(() => expect(first.result.current.loading).toBe(false));
    expect(first.result.current.state?.bodySize).toMatchObject({ stage: 2, seenStage: 1 });
    first.unmount();
    const second = renderHook(() => useStashPet());
    await waitFor(() => expect(second.result.current.loading).toBe(false));
    expect(second.result.current.state?.bodySize).toMatchObject({ stage: 2, seenStage: 1 });
    act(() => second.result.current.acknowledgeSize(3));
    expect(second.result.current.state?.bodySize?.seenStage).toBe(1);
    act(() => second.result.current.acknowledgeSize(2));
    expect(second.result.current.state?.bodySize?.seenStage).toBe(2);
    second.unmount();
    const third = renderHook(() => useStashPet());
    await waitFor(() => expect(third.result.current.loading).toBe(false));
    expect(third.result.current.state?.bodySize).toMatchObject({ stage: 2, seenStage: 2 });
});

it('waits for enough fitness progress before making a workout shrink Stash', async () => {
    mockSync.mockResolvedValue({ ok: true, value: state({ habits: { ...NO_HABITS, mealsOut: 15, gymEffort: 0 } }) });
    mockStore.set('stash_pet_state_v1:a', JSON.stringify(state({ bodySize: { stage: 3, seenStage: 3, changedOn: '2026-10-17' } })));
    const hook = renderHook(() => useStashPet());
    await waitFor(() => expect(hook.result.current.loading).toBe(false));
    for (const effort of [4, 10, 12]) {
        mockGym.mockResolvedValue({ ok: true, state: state({ habits: { ...NO_HABITS, mealsOut: 15, gymEffort: effort } }) });
        await act(() => hook.result.current.gym());
        expect(hook.result.current.state?.bodySize?.stage).toBe(effort < 12 ? 3 : 2);
    }
    expect(hook.result.current.state?.bodySize?.seenStage).toBe(3);
});
