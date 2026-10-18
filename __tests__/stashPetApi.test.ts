jest.mock('expo-crypto', () => ({ randomUUID: () => 'test-request' }));
/**
 * Stash's server calls: the app only reads what stash_pet_* returns. A missing
 * function (the migration not live yet) must read as 'unavailable', not a crash.
 */
const mockRpc = jest.fn();
jest.mock('../lib/supabase', () => ({ supabase: { rpc: (...a: unknown[]) => mockRpc(...a), from: jest.fn() } }));

import { buyStashItem, parseState, syncStashPet, stashGym } from '../lib/stashPet/api';

beforeEach(() => mockRpc.mockReset());

describe('parseState', () => {
    it('shapes the server state for the screen', () => {
        const s = parseState({
            balance: 130, lifetime: 1130, stage: 'teen', dead: false, days_since_log: 4,
            look: { shell: 'black', led: 'pink', face: 'heart', wear: { hat: 'crown' } },
            owned: ['shell:black', 3], logged_today: false, goal_today: true, reboots: 0, earned: 20,
            events: [{ reason: 'goal_deposit', points: 20 }, null], created: false,
        });
        expect(s).toMatchObject({ balance: 130, stage: 'teen', life: 'glitch', daysSinceLog: 4, owned: ['shell:black'], goalToday: true, earned: 20 });
        expect(s?.look).toEqual({ colour: 'black', led: 'pink', face: 'heart', wear: { hat: 'crown' } });
        expect(s?.events).toEqual([{ reason: 'goal_deposit', points: 20 }]);
    });

    it('treats shut down as dead whatever the day count', () => {
        expect(parseState({ dead: true, days_since_log: 2, lifetime: 0 })?.life).toBe('dead');
        expect(parseState('nope')).toBeNull();
    });

    it('never shows a negative balance', () => {
        expect(parseState({ balance: -5, lifetime: -1 })).toMatchObject({ balance: 0, lifetime: 0, stage: 'baby' });
    });
});

describe('server calls', () => {
    it('reads a missing function as unavailable', async () => {
        mockRpc.mockResolvedValue({ data: null, error: { code: 'PGRST202', message: 'Could not find the function' } });
        await expect(syncStashPet()).resolves.toEqual(expect.objectContaining({ ok: false, error: 'unavailable' }));
    });

    it('reads a network failure as offline', async () => {
        mockRpc.mockRejectedValue(new Error('Network request failed'));
        await expect(syncStashPet()).resolves.toEqual(expect.objectContaining({ ok: false, error: 'offline' }));
    });

    it('passes the shortfall through when points run out', async () => {
        mockRpc.mockResolvedValue({ data: { ok: false, error: 'not_enough_points', short_by: 40 }, error: null });
        await expect(buyStashItem('shell:gold')).resolves.toEqual({ ok: false, reason: 'not_enough_points', shortBy: 40 });
        expect(mockRpc).toHaveBeenCalledWith('stash_pet_buy', { p_item_key: 'shell:gold' });
    });
});


it('uses the idempotent workout endpoint and falls back only when it is missing', async () => {
    mockRpc.mockResolvedValueOnce({ error: { code: 'PGRST202' } }).mockResolvedValueOnce({ data: { ok: true, balance: 75 }, error: null });
    expect((await stashGym()).ok).toBe(true);
    expect(mockRpc.mock.calls).toEqual([['stash_pet_workout', { p_request_id: 'test-request' }], ['stash_pet_gym', undefined]]);
    mockRpc.mockClear(); mockRpc.mockRejectedValueOnce(new Error('Network request failed'));
    expect(await stashGym()).toMatchObject({ ok: false, reason: 'offline' });
    expect(mockRpc).toHaveBeenCalledTimes(1);
});
