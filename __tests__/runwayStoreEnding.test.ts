/**
 * lib/runwayStore: what is written when a stretch ends. 'unknown' is stored as
 * outcome NULL (runways.outcome is CHECK made_it | ran_out; a client-side
 * 'unknown' would be a silent 23514), and a result is only ever filled into a
 * NULL, never overwritten.
 */
import { closeRunway, recordEndedOutcome, resolveExpiredRunway } from '../lib/runwayStore';
import type { RunwayRecord } from '../lib/runway';

const mockUpdates: { payload: Record<string, unknown>; filters: [string, unknown][] }[] = [];

jest.mock('../lib/supabase', () => ({
    supabase: {
        from: () => ({
            update: (payload: Record<string, unknown>) => {
                const rec = { payload, filters: [] as [string, unknown][] };
                mockUpdates.push(rec);
                const chain: Record<string, unknown> = {};
                chain.eq = (col: string, v: unknown) => { rec.filters.push([`eq:${col}`, v]); return chain; };
                chain.is = (col: string, v: unknown) => { rec.filters.push([`is:${col}`, v]); return chain; };
                chain.then = (resolve: (v: unknown) => unknown) => resolve({ error: null });
                return chain;
            },
        }),
    },
}));
jest.mock('@react-native-async-storage/async-storage', () => ({
    getItem: jest.fn(() => Promise.resolve(null)), setItem: jest.fn(() => Promise.resolve()),
}));
jest.mock('../lib/billScheduleStore', () => ({ fetchBillSchedule: jest.fn() }));

const runway = { id: 'rw-s', currency: 'GBP' } as RunwayRecord;
beforeEach(() => { mockUpdates.length = 0; });

describe('runwayStore ending writes', () => {
    it('stores unknown as status completed + outcome NULL', async () => {
        await expect(resolveExpiredRunway(runway, 'unknown')).resolves.toBe('unknown');
        expect(mockUpdates[0].payload).toEqual({ status: 'completed', outcome: null });
    });

    it.each(['made_it', 'ran_out'] as const)('stores %s as-is', async (result) => {
        await expect(resolveExpiredRunway(runway, result)).resolves.toBe(result);
        expect(mockUpdates[0].payload).toEqual({ status: 'completed', outcome: result });
    });

    it('never writes an outcome other than made_it | ran_out | null', async () => {
        for (const r of ['unknown', 'made_it', 'ran_out'] as const) await resolveExpiredRunway(runway, r);
        for (const u of mockUpdates) expect([null, 'made_it', 'ran_out']).toContain(u.payload.outcome);
    });

    it('an abandoned runway carries no outcome', async () => {
        await closeRunway('rw-s', 'abandoned', 'made_it');
        expect(mockUpdates[0].payload).toEqual({ status: 'abandoned', outcome: null });
    });

    it('recordEndedOutcome only fills a NULL on a completed row', async () => {
        await recordEndedOutcome('rw-s', 'ran_out');
        expect(mockUpdates[0].payload).toEqual({ outcome: 'ran_out' });
        expect(mockUpdates[0].filters).toEqual(expect.arrayContaining([
            ['eq:id', 'rw-s'], ['eq:status', 'completed'], ['is:outcome', null],
        ]));
    });
});
