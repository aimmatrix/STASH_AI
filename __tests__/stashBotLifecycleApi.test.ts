jest.mock('expo-crypto', () => ({ randomUUID: () => 'test-request' }));
/**
 * stash_bot_lifecycle (owner rules 3 Nov 2026): switched off, dying with a 48-hour spare
 * window, 3 spares per account. The app only reads what the server says; an older server
 * without these keys must read as "nothing new", never as dying or switched off.
 */
const mockRpc = jest.fn();
jest.mock('../lib/supabase', () => ({ supabase: { rpc: (...a: unknown[]) => mockRpc(...a), from: jest.fn() } }));

import { insertSpareBattery, parseState } from '../lib/stashPet/api';

beforeEach(() => mockRpc.mockReset());

describe('parseState: lifecycle', () => {
    it('reads an older server as nothing new', () => {
        const s = parseState({ balance: 10, lifetime: 10, dead: false, days_since_log: 2, asleep: false });
        expect(s).toMatchObject({ switchedOff: false, dying: false, canUseSpare: false, offDiesAt: null, rescueUntil: null, diedReason: null, lifecycleEvents: [] });
        expect(s?.sparesLeft).toBeUndefined();
    });

    it('reads a dying bot with its rescue window', () => {
        const s = parseState({
            dead: false, days_since_log: 7, dying: true, can_use_spare: true, spares_left: 2,
            rescue_until: '2026-11-05T00:00:00+00:00', lifecycle_events: [{ reason: 'dying', rescue_until: 'x' }, { reason: 'nope' }],
        });
        expect(s).toMatchObject({ dying: true, canUseSpare: true, sparesLeft: 2, rescueUntil: '2026-11-05T00:00:00+00:00' });
        expect(s?.lifecycleEvents).toEqual([{ reason: 'dying', cause: undefined }]);
        // Payout events never carry lifecycle notices.
        expect(s?.events).toEqual([]);
    });

    it('reads a switched-off bot and its deadline', () => {
        const s = parseState({ dead: false, asleep: true, switched_off: true, off_dies_at: '2026-11-17T10:00:00+00:00' });
        expect(s).toMatchObject({ asleep: true, switchedOff: true, offDiesAt: '2026-11-17T10:00:00+00:00', dying: false });
    });

    it('never shows a dead bot as dying or rescuable', () => {
        const s = parseState({ dead: true, dying: true, can_use_spare: true, died_reason: 'battery' });
        expect(s).toMatchObject({ dead: true, dying: false, canUseSpare: false, diedReason: 'battery' });
    });

    it('clamps the spare count and drops bad dates', () => {
        expect(parseState({ spares_left: 9, rescue_until: 'soon', died_reason: 'other' })).toMatchObject({ sparesLeft: 3, rescueUntil: null, diedReason: null });
    });
});

describe('insertSpareBattery', () => {
    it('returns the rescued state', async () => {
        mockRpc.mockResolvedValue({ data: { ok: true, spares_left: 2, dead: false, dying: false, spares_left_: 0, days_since_log: 0 }, error: null });
        const r = await insertSpareBattery();
        expect(mockRpc).toHaveBeenCalledWith('stash_pet_use_spare', undefined);
        expect(r).toMatchObject({ ok: true, alreadyRescued: false, state: { dying: false, sparesLeft: 2, daysSinceLog: 0 } });
    });

    it('a second tap reads as already rescued', async () => {
        mockRpc.mockResolvedValue({ data: { ok: true, already_rescued: true, spares_left: 2 }, error: null });
        await expect(insertSpareBattery()).resolves.toMatchObject({ ok: true, alreadyRescued: true });
    });

    it.each(['too_late', 'no_spare', 'pro_required', 'not_dying', 'shut_down'])('passes on %s with the latest state', async (error) => {
        mockRpc.mockResolvedValue({ data: { ok: false, error, dead: error === 'shut_down' }, error: null });
        const r = await insertSpareBattery();
        expect(r).toMatchObject({ ok: false, reason: error });
        expect(r.ok === false && r.state).toBeTruthy();
    });

    it('reads an older server (no such function) as unavailable, not a death', async () => {
        mockRpc.mockResolvedValue({ data: null, error: { code: 'PGRST202', message: 'Could not find the function' } });
        await expect(insertSpareBattery()).resolves.toEqual({ ok: false, reason: 'unavailable' });
    });

    it('reads a network failure as offline', async () => {
        mockRpc.mockRejectedValue(new Error('Network request failed'));
        await expect(insertSpareBattery()).resolves.toEqual({ ok: false, reason: 'offline' });
    });
});
