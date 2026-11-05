/**
 * lib/checkIns.ts — durable, user-owned check-in facts (never transactions).
 * Run with a London zone so the 26 Oct clock change is exercised by default.
 */
process.env.TZ = 'Europe/London';

const mockStorage: Record<string, string> = {};
jest.mock('@react-native-async-storage/async-storage', () => ({
    __esModule: true,
    default: {
        getItem: jest.fn(async (key: string) => mockStorage[key] ?? null),
        setItem: jest.fn(async (key: string, value: string) => { mockStorage[key] = value; }),
        removeItem: jest.fn(async (key: string) => { delete mockStorage[key]; }),
    },
}));

interface ServerRow {
    user_id: string;
    op_id: string;
    kind: string;
    credit_day: string;
    target_day: string | null;
    time_zone: string;
    captured_at: string;
    undone_at: string | null;
}
const mockServer: { rows: ServerRow[]; online: boolean; selectError: boolean } = { rows: [], online: true, selectError: false };
const mockCalls: { op: string; table: string; payload?: unknown; opts?: unknown }[] = [];

jest.mock('../lib/supabase', () => ({
    supabase: {
        from: (table: string) => ({
            upsert: async (payload: any, opts: unknown) => {
                mockCalls.push({ op: 'upsert', table, payload, opts });
                if (!mockServer.online) return { error: { message: 'Network request failed' } };
                if (!mockServer.rows.some((r) => r.user_id === payload.user_id && r.op_id === payload.op_id)) {
                    mockServer.rows.push({ undone_at: null, ...payload });
                }
                return { error: null };
            },
            update: (payload: any) => {
                mockCalls.push({ op: 'update', table, payload });
                const filters: Record<string, string> = {};
                const builder: any = {
                    eq: (col: string, val: string) => { filters[col] = val; return builder; },
                    then: (resolve: (v: unknown) => void) => {
                        if (!mockServer.online) return resolve({ error: { message: 'Network request failed' } });
                        for (const r of mockServer.rows) {
                            if (r.user_id === filters.user_id && r.op_id === filters.op_id) r.undone_at = payload.undone_at;
                        }
                        return resolve({ error: null });
                    },
                };
                return builder;
            },
            select: () => {
                const filters: Record<string, string> = {};
                const builder: any = {
                    eq: (col: string, val: string) => { filters[col] = val; return builder; },
                    or: () => builder,
                    then: (resolve: (v: unknown) => void) => {
                        if (!mockServer.online || mockServer.selectError) return resolve({ data: null, error: { message: 'offline' } });
                        return resolve({ data: mockServer.rows.filter((r) => r.user_id === filters.user_id), error: null });
                    },
                };
                return builder;
            },
        }),
    },
}));

import { DeviceEventEmitter } from 'react-native';
import {
    CHECKIN_CHANGED_EVENT,
    checkInsStorageKey,
    clearCheckInsForUser,
    declaredNoSpendDays,
    flushPendingCheckIns,
    hasCheckedInOn,
    loadCheckInFacts,
    recordCheckIn,
    undoCheckIn,
    type CheckInFact,
} from '../lib/checkIns';

const A = 'user-a';
const B = 'user-b';
const NOW = new Date(2026, 9, 28, 20, 30); // 28 Oct 2026 20:30 local
const wide = { fromDay: '2026-01-01', toDay: '2026-12-31' };

const stored = (userId: string): any[] => JSON.parse(mockStorage[checkInsStorageKey(userId)] ?? '[]');

beforeEach(() => {
    for (const k of Object.keys(mockStorage)) delete mockStorage[k];
    mockServer.rows = [];
    mockServer.online = true;
    mockServer.selectError = false;
    mockCalls.length = 0;
    DeviceEventEmitter.removeAllListeners(CHECKIN_CHANGED_EVENT);
});

describe('recordCheckIn', () => {
    it('persists locally first, then marks synced when the server accepts it', async () => {
        const order: string[] = [];
        const orig = mockServer.rows.push.bind(mockServer.rows);
        mockServer.rows.push = (...r: ServerRow[]) => { order.push(`server:${stored(A).length}`); return orig(...r); };
        const fact = await recordCheckIn({ userId: A, kind: 'expense_saved', now: NOW });
        expect(order).toEqual(['server:1']); // the local row existed before the server insert
        expect(fact.syncState).toBe('synced');
        expect(fact.creditDay).toBe('2026-10-28');
        expect(fact.targetDay).toBeNull();
        expect(fact.undoneAt).toBeNull();
        expect(stored(A)[0].syncState).toBe('synced');
        expect(mockServer.rows).toHaveLength(1);
        const call = mockCalls.find((c) => c.op === 'upsert')!;
        expect(call.table).toBe('logging_checkins');
        expect(call.opts).toEqual({ onConflict: 'user_id,op_id', ignoreDuplicates: true });
        expect(call.payload).toMatchObject({ user_id: A, op_id: fact.opId, kind: 'expense_saved', credit_day: '2026-10-28' });
    });

    it('keeps the fact local (and does not throw) when the server fails', async () => {
        mockServer.online = false;
        const fact = await recordCheckIn({ userId: A, kind: 'scan_reviewed', now: NOW });
        expect(fact.syncState).toBe('local');
        expect(stored(A)).toHaveLength(1);
        expect(stored(A)[0].syncState).toBe('local');
        expect(mockServer.rows).toHaveLength(0);
    });

    it('records a time zone and the capture instant', async () => {
        const fact = await recordCheckIn({ userId: A, kind: 'up_to_date', now: NOW });
        expect(fact.timeZone).toBe('Europe/London');
        expect(fact.capturedAt).toBe(NOW.toISOString());
    });

    it('is idempotent for a repeated opId and keeps same-day duplicates of a kind as rows', async () => {
        const first = await recordCheckIn({ userId: A, kind: 'expense_saved', opId: 'op-1', now: NOW });
        const again = await recordCheckIn({ userId: A, kind: 'expense_saved', opId: 'op-1', now: NOW });
        expect(again.opId).toBe(first.opId);
        expect(stored(A)).toHaveLength(1);
        await recordCheckIn({ userId: A, kind: 'expense_saved', now: NOW });
        const facts = await loadCheckInFacts(A, wide);
        expect(facts).toHaveLength(2);
        expect(hasCheckedInOn(facts, '2026-10-28')).toBe(true);
    });

    it('serialises quick back-to-back check-ins without losing any', async () => {
        mockServer.online = false;
        await Promise.all([
            recordCheckIn({ userId: A, kind: 'expense_saved', now: NOW }),
            recordCheckIn({ userId: A, kind: 'balance_checked', now: NOW }),
            recordCheckIn({ userId: A, kind: 'up_to_date', now: NOW }),
        ]);
        expect(stored(A)).toHaveLength(3);
    });

    describe('no_spend validation', () => {
        it('rejects a missing or malformed target', async () => {
            await expect(recordCheckIn({ userId: A, kind: 'no_spend', now: NOW })).rejects.toThrow(/targetDay/);
            await expect(recordCheckIn({ userId: A, kind: 'no_spend', targetDay: '2026-02-30', now: NOW })).rejects.toThrow(/targetDay/);
            await expect(recordCheckIn({ userId: A, kind: 'no_spend', targetDay: '2026-10-27T10:00', now: NOW })).rejects.toThrow(/targetDay/);
            expect(stored(A)).toHaveLength(0);
        });

        it('rejects a future target but accepts today and past days', async () => {
            await expect(recordCheckIn({ userId: A, kind: 'no_spend', targetDay: '2026-10-29', now: NOW })).rejects.toThrow(/future/);
            const today = await recordCheckIn({ userId: A, kind: 'no_spend', targetDay: '2026-10-28', now: NOW });
            const past = await recordCheckIn({ userId: A, kind: 'no_spend', targetDay: '2026-10-20', now: NOW });
            expect(today.targetDay).toBe('2026-10-28');
            expect(past.targetDay).toBe('2026-10-20');
            expect(past.creditDay).toBe('2026-10-28'); // credit is the day performed, not the declared day
        });

        it('ignores targetDay for other kinds', async () => {
            const fact = await recordCheckIn({ userId: A, kind: 'expense_saved', targetDay: '2026-10-01', now: NOW });
            expect(fact.targetDay).toBeNull();
        });
    });
});

describe('undoCheckIn', () => {
    it('undo after sync reaches the server', async () => {
        const fact = await recordCheckIn({ userId: A, kind: 'no_spend', targetDay: '2026-10-27', now: NOW });
        const undone = await undoCheckIn(A, fact.opId, NOW);
        expect(undone?.undoneAt).toBe(NOW.toISOString());
        expect(mockServer.rows[0].undone_at).toBe(NOW.toISOString());
        expect(stored(A)[0].undoPending).toBe(false);
    });

    it('undo before sync is queued and reaches the server on flush, after the insert', async () => {
        mockServer.online = false;
        const fact = await recordCheckIn({ userId: A, kind: 'no_spend', targetDay: '2026-10-27', now: NOW });
        const undone = await undoCheckIn(A, fact.opId, NOW);
        expect(undone?.undoneAt).not.toBeNull();
        expect(undone?.syncState).toBe('local');
        expect(mockServer.rows).toHaveLength(0);

        mockServer.online = true;
        expect(await flushPendingCheckIns(A)).toBe(1);
        expect(mockServer.rows).toHaveLength(1);
        expect(mockServer.rows[0].undone_at).toBe(NOW.toISOString());
        const ops = mockCalls.map((c) => c.op);
        expect(ops.indexOf('upsert')).toBeLessThan(ops.lastIndexOf('update'));
    });

    it('a failed undo after sync stays pending and replays', async () => {
        const fact = await recordCheckIn({ userId: A, kind: 'expense_saved', now: NOW });
        mockServer.online = false;
        await undoCheckIn(A, fact.opId, NOW);
        expect(mockServer.rows[0].undone_at).toBeNull();
        expect(stored(A)[0].undoPending).toBe(true);
        mockServer.online = true;
        await flushPendingCheckIns(A);
        expect(mockServer.rows[0].undone_at).toBe(NOW.toISOString());
        expect(stored(A)[0].undoPending).toBe(false);
    });

    it('returns null for an unknown op and never touches another user\'s fact', async () => {
        const fact = await recordCheckIn({ userId: A, kind: 'expense_saved', now: NOW });
        expect(await undoCheckIn(B, fact.opId)).toBeNull();
        expect(stored(A)[0].undoneAt).toBeNull();
    });
});

describe('flushPendingCheckIns', () => {
    it('is idempotent by op_id: flushing twice, or after a lost response, never duplicates', async () => {
        mockServer.online = false;
        const fact = await recordCheckIn({ userId: A, kind: 'expense_saved', now: NOW });
        // the server saw the insert but the response was lost: the row already exists
        mockServer.rows.push({ user_id: A, op_id: fact.opId, kind: 'expense_saved', credit_day: '2026-10-28', target_day: null, time_zone: 'Europe/London', captured_at: NOW.toISOString(), undone_at: null });
        mockServer.online = true;
        expect(await flushPendingCheckIns(A)).toBe(1);
        expect(await flushPendingCheckIns(A)).toBe(0);
        expect(mockServer.rows).toHaveLength(1);
        expect(stored(A)[0].syncState).toBe('synced');
    });

    it('stays pending while offline and returns 0', async () => {
        mockServer.online = false;
        await recordCheckIn({ userId: A, kind: 'expense_saved', now: NOW });
        expect(await flushPendingCheckIns(A)).toBe(0);
        expect(stored(A)[0].syncState).toBe('local');
    });

    it('replays only the given user\'s queue', async () => {
        mockServer.online = false;
        await recordCheckIn({ userId: A, kind: 'expense_saved', now: NOW });
        await recordCheckIn({ userId: B, kind: 'balance_checked', now: NOW });
        mockServer.online = true;
        mockCalls.length = 0;
        await flushPendingCheckIns(A);
        expect(mockServer.rows.map((r) => r.user_id)).toEqual([A]);
        expect(stored(B)[0].syncState).toBe('local');
        expect(mockCalls.every((c) => (c.payload as any)?.user_id !== B)).toBe(true);
    });

    it('ignores facts in storage that belong to a different user id', async () => {
        mockStorage[checkInsStorageKey(A)] = JSON.stringify([
            { opId: 'x', userId: B, kind: 'expense_saved', creditDay: '2026-10-28', targetDay: null, timeZone: 'UTC', capturedAt: NOW.toISOString(), undoneAt: null, syncState: 'local' },
        ]);
        expect(await flushPendingCheckIns(A)).toBe(0);
        expect(mockServer.rows).toHaveLength(0);
    });
});

describe('loadCheckInFacts', () => {
    it('server wins on synced rows, local pending is kept, and a queued local undo still stands', async () => {
        const a = await recordCheckIn({ userId: A, kind: 'expense_saved', now: NOW });
        mockServer.online = false;
        await recordCheckIn({ userId: A, kind: 'up_to_date', now: NOW });
        const b = (await loadCheckInFacts(A, wide)).find((f) => f.kind === 'expense_saved')!;
        await undoCheckIn(A, b.opId, NOW);
        mockServer.online = true;
        mockServer.rows[0].time_zone = 'Europe/Paris'; // server-side value differs from local
        const facts = await loadCheckInFacts(A, wide);
        expect(facts).toHaveLength(2);
        const server = facts.find((f) => f.opId === a.opId)!;
        expect(server.timeZone).toBe('Europe/Paris');
        expect(server.undoneAt).not.toBeNull(); // pending undo is not lost to the stale server row
        expect(facts.find((f) => f.kind === 'up_to_date')!.syncState).toBe('local');
    });

    it('restores synced history after a reinstall and falls back to local on a server error', async () => {
        mockServer.rows.push({ user_id: A, op_id: 'srv-1', kind: 'no_spend', credit_day: '2026-10-28', target_day: '2026-10-26', time_zone: 'Europe/London', captured_at: NOW.toISOString(), undone_at: null });
        const facts = await loadCheckInFacts(A, wide);
        expect(facts.map((f) => f.opId)).toEqual(['srv-1']);
        expect(facts[0].syncState).toBe('synced');
        mockServer.selectError = true;
        expect((await loadCheckInFacts(A, wide)).map((f) => f.opId)).toEqual(['srv-1']); // cached locally
    });

    it('filters by creditDay or targetDay and does not return another user\'s rows', async () => {
        await recordCheckIn({ userId: A, kind: 'no_spend', targetDay: '2026-10-20', now: NOW });
        await recordCheckIn({ userId: B, kind: 'expense_saved', now: NOW });
        expect(await loadCheckInFacts(A, { fromDay: '2026-10-19', toDay: '2026-10-21' })).toHaveLength(1); // by target
        expect(await loadCheckInFacts(A, { fromDay: '2026-10-28', toDay: '2026-10-28' })).toHaveLength(1); // by credit
        expect(await loadCheckInFacts(A, { fromDay: '2026-10-22', toDay: '2026-10-27' })).toHaveLength(0);
        expect((await loadCheckInFacts(A, wide)).every((f) => f.userId === A)).toBe(true);
    });
});

describe('derived helpers', () => {
    const fact = (over: Partial<CheckInFact>): CheckInFact => ({
        opId: 'o', userId: A, kind: 'expense_saved', creditDay: '2026-10-28', targetDay: null,
        timeZone: 'Europe/London', capturedAt: NOW.toISOString(), undoneAt: null, syncState: 'synced', ...over,
    });

    it('declaredNoSpendDays returns live no_spend targets only', () => {
        const days = declaredNoSpendDays([
            fact({ opId: '1', kind: 'no_spend', targetDay: '2026-10-25' }),
            fact({ opId: '2', kind: 'no_spend', targetDay: '2026-10-26', undoneAt: NOW.toISOString() }),
            fact({ opId: '3', kind: 'expense_saved', targetDay: '2026-10-27' }),
            fact({ opId: '4', kind: 'no_spend', targetDay: '2026-10-25' }),
        ]);
        expect([...days]).toEqual(['2026-10-25']);
    });

    it('hasCheckedInOn ignores undone facts and counts no_spend by the day performed', () => {
        expect(hasCheckedInOn([fact({ undoneAt: NOW.toISOString() })], '2026-10-28')).toBe(false);
        expect(hasCheckedInOn([fact({ kind: 'no_spend', targetDay: '2026-10-20' })], '2026-10-28')).toBe(true);
        expect(hasCheckedInOn([fact({ kind: 'no_spend', targetDay: '2026-10-20' })], '2026-10-20')).toBe(false);
    });
});

describe('local day key and time zone', () => {
    it('uses the local calendar day across the 26 Oct clock change, not the UTC date', async () => {
        // 00:30 BST on 25 Oct is 23:30 UTC on the 24th: toISOString().slice(0,10) would say 24th.
        const earlyBst = new Date(2026, 9, 25, 0, 30);
        expect(earlyBst.toISOString().slice(0, 10)).toBe('2026-10-24');
        const a = await recordCheckIn({ userId: A, kind: 'expense_saved', now: earlyBst });
        expect(a.creditDay).toBe('2026-10-25');
        // 23:30 GMT on 26 Oct (the 25-hour day) stays the 26th; the next local midnight is the 27th.
        const lateGmt = new Date(2026, 9, 26, 23, 30);
        expect((await recordCheckIn({ userId: A, kind: 'up_to_date', now: lateGmt })).creditDay).toBe('2026-10-26');
        const nextDay = new Date(2026, 9, 27, 0, 15);
        expect((await recordCheckIn({ userId: A, kind: 'up_to_date', now: nextDay })).creditDay).toBe('2026-10-27');
    });

    it('lets a no_spend for today pass at 00:30 BST even though UTC is still yesterday', async () => {
        const earlyBst = new Date(2026, 9, 25, 0, 30);
        const fact = await recordCheckIn({ userId: A, kind: 'no_spend', targetDay: '2026-10-25', now: earlyBst });
        expect(fact.targetDay).toBe('2026-10-25');
    });
});

describe('events and cleanup', () => {
    it('emits CHECKIN_CHANGED_EVENT after record, undo and a flush that changed something', async () => {
        const seen: unknown[] = [];
        DeviceEventEmitter.addListener(CHECKIN_CHANGED_EVENT, (e) => seen.push(e));
        mockServer.online = false;
        const fact = await recordCheckIn({ userId: A, kind: 'expense_saved', now: NOW });
        expect(seen.length).toBeGreaterThanOrEqual(1);
        expect(seen.every((e) => (e as any).userId === A)).toBe(true);
        const afterRecord = seen.length;
        await undoCheckIn(A, fact.opId, NOW);
        expect(seen.length).toBeGreaterThan(afterRecord);
        const afterUndo = seen.length;
        await flushPendingCheckIns(A); // still offline: nothing changed
        expect(seen.length).toBe(afterUndo);
        mockServer.online = true;
        await flushPendingCheckIns(A);
        expect(seen.length).toBeGreaterThan(afterUndo);
    });

    it('clearCheckInsForUser removes only that account\'s local facts and emits', async () => {
        await recordCheckIn({ userId: A, kind: 'expense_saved', now: NOW });
        await recordCheckIn({ userId: B, kind: 'expense_saved', now: NOW });
        const seen: unknown[] = [];
        DeviceEventEmitter.addListener(CHECKIN_CHANGED_EVENT, (e) => seen.push(e));
        await clearCheckInsForUser(A);
        expect(mockStorage[checkInsStorageKey(A)]).toBeUndefined();
        expect(stored(B)).toHaveLength(1);
        expect(seen).toEqual([{ userId: A }]);
    });

    it('clearCheckInsForUser keeps unsynced facts and queued undos for that account', async () => {
        const synced = await recordCheckIn({ userId: A, kind: 'expense_saved', now: NOW });
        mockServer.online = false;
        const pending = await recordCheckIn({ userId: A, kind: 'up_to_date', now: NOW });
        await undoCheckIn(A, synced.opId, NOW);
        await clearCheckInsForUser(A);
        const left = stored(A).map((f: { opId: string }) => f.opId).sort();
        expect(left).toEqual([synced.opId, pending.opId].sort());
    });
});
