/**
 * lib/plan/firstUseScan.ts: where scanned rows sit against the balance the
 * plan started from. History before that day is already in the balance; rows
 * after it are new; rows ON that day are asked about, never guessed.
 */
process.env.TZ = 'Europe/London';

const mockRecover = jest.fn();
const mockReadLocal = jest.fn();
const mockLastCheckIn = jest.fn();
jest.mock('../lib/plan/planRecovery', () => ({ recoverPlanHome: (id: string) => mockRecover(id) }));
jest.mock('../lib/plan/planHome', () => ({ readPlanHome: () => mockReadLocal() }));
jest.mock('../lib/balanceCheckIn', () => ({ fetchLastCheckInAt: (id: string) => mockLastCheckIn(id) }));

import { ANCHOR_READ_DEADLINE_MS, alreadyCountedIds, firstUseOutcome, loadBalanceAnchor, pickAnchor, splitByAnchor } from '../lib/plan/firstUseScan';

describe('pickAnchor', () => {
    it('is the plan save, on the local day', () => {
        expect(pickAnchor({ at: '2026-10-23T22:30:00.000Z', amount: 500 }, null)).toEqual({
            day: '2026-10-23', at: '2026-10-23T22:30:00.000Z', amount: 500, source: 'plan',
        });
        // 23:30 UTC in winter London is still the 23rd; 23:30 UTC in summer is the next local day.
        expect(pickAnchor({ at: '2026-07-01T23:30:00.000Z', amount: null }, null)?.day).toBe('2026-07-02');
    });
    it('a later balance check-in re-anchors (it set the wallet absolutely); an earlier one does not', () => {
        expect(pickAnchor({ at: '2026-10-23T10:00:00.000Z', amount: 500 }, '2026-10-25T09:00:00.000Z'))
            .toMatchObject({ day: '2026-10-25', source: 'check_in', amount: null });
        expect(pickAnchor({ at: '2026-10-23T10:00:00.000Z', amount: 500 }, '2026-10-01T09:00:00.000Z'))
            .toMatchObject({ day: '2026-10-23', source: 'plan', amount: 500 });
    });
    it('nothing to anchor on is null, and unreadable times are ignored', () => {
        expect(pickAnchor(null, null)).toBeNull();
        expect(pickAnchor({ at: 'not a date', amount: 1 }, null)).toBeNull();
    });
});

describe('splitByAnchor and the same-day question', () => {
    const rows = [
        { id: 'a', dateISO: '2026-10-20' }, { id: 'b', dateISO: '2026-10-23' },
        { id: 'c', dateISO: '2026-10-23' }, { id: 'd', dateISO: '2026-10-24' },
    ];
    const split = splitByAnchor(rows, '2026-10-23');
    it('places each row by its date', () => {
        expect(split).toEqual({ before: ['a'], sameDay: ['b', 'c'], after: ['d'] });
    });
    it('nothing may be saved until the anchor-day rows are placed', () => {
        expect(alreadyCountedIds(split, null)).toBeNull();
        expect([...alreadyCountedIds(split, true)!]).toEqual(['a', 'b', 'c']);
        expect([...alreadyCountedIds(split, false)!]).toEqual(['a']);
    });
    it('with no anchor-day rows there is no question', () => {
        expect([...alreadyCountedIds(splitByAnchor([rows[0], rows[3]], '2026-10-23'), null)!]).toEqual(['a']);
    });
});

describe('firstUseOutcome', () => {
    it('names what the save did to the balance', () => {
        expect(firstUseOutcome({ inserted: 3, queued: 0, alreadyCounted: 3 })).toEqual({ kind: 'history_only', count: 3 });
        expect(firstUseOutcome({ inserted: 2, queued: 1, alreadyCounted: 1 })).toEqual({ kind: 'history_and_new', history: 1, added: 2 });
        expect(firstUseOutcome({ inserted: 1, queued: 0, alreadyCounted: 0 })).toEqual({ kind: 'new_only', count: 1 });
        expect(firstUseOutcome({ inserted: 0, queued: 0, alreadyCounted: 0 })).toBeNull();
    });
});

describe('loadBalanceAnchor', () => {
    const marker = {
        userId: 'u1', endDate: '2026-11-06', dateMode: 'date', savedAt: '2026-10-25T10:00:00.000Z',
        flow: 'vnext', openingBalance: 500, openingBalanceAt: '2026-10-23T09:00:00.000Z',
    };
    beforeEach(() => {
        jest.useRealTimers();
        mockRecover.mockReset().mockResolvedValue(marker);
        mockReadLocal.mockReset().mockResolvedValue(null);
        mockLastCheckIn.mockReset().mockResolvedValue(null);
    });

    it('anchors on when the balance was stated, not on a later save (Home date change, late save)', async () => {
        await expect(loadBalanceAnchor('u1')).resolves.toMatchObject({ day: '2026-10-23', amount: 500, source: 'plan' });
    });

    it('falls back to the save time when this device never knew the balance time', async () => {
        const { openingBalanceAt: _omit, ...older } = marker;
        mockRecover.mockResolvedValue(older);
        await expect(loadBalanceAnchor('u1')).resolves.toMatchObject({ day: '2026-10-25' });
    });

    it('a slow server read settles on this phone\'s marker within the deadline', async () => {
        jest.useFakeTimers();
        mockRecover.mockReturnValue(new Promise(() => {}));
        mockReadLocal.mockResolvedValue(marker);
        const pending = loadBalanceAnchor('u1');
        await jest.advanceTimersByTimeAsync(ANCHOR_READ_DEADLINE_MS + 1);
        await expect(pending).resolves.toMatchObject({ day: '2026-10-23' });
        jest.useRealTimers();
    });

    it('another account\'s marker on this phone is never used', async () => {
        mockRecover.mockRejectedValue(new Error('offline'));
        mockReadLocal.mockResolvedValue({ ...marker, userId: 'someone-else' });
        await expect(loadBalanceAnchor('u1')).resolves.toBeNull();
    });
});
