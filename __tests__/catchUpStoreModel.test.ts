/** Pure reducers behind the on-device check-in record. */
import {
    applyRecord, applySupersede, applyUndo, emptyState, markOpAttempt, markOpDone, markOpRejected,
    mergeServerFacts, normalizeFact, parseState, pruneState, CACHE_RETENTION_DAYS,
} from '../lib/catchUp/storeModel';
import type { CatchUpFact } from '../lib/catchUp/types';

const U = 'aaaaaaaa-0000-4000-8000-000000000001';
const NOW = new Date('2026-11-04T10:00:00Z');
const fact = (over: Partial<CatchUpFact> = {}): CatchUpFact => ({
    operation_id: 'catchup:model-1', user_id: U, kind: 'expense_save', local_day: '2026-11-04', time_zone: 'Europe/London',
    no_spend_date: null, scope: null, linked_operation_id: null, captured_at: '2026-11-04T09:00:00.000Z',
    undone_at: null, superseded_at: null, ...over,
});
const noSpend = (over: Partial<CatchUpFact> = {}) => fact({
    operation_id: 'catchup:model-ns', kind: 'no_spend', no_spend_date: '2026-11-04', scope: { v: 1, all_tracked: true }, ...over,
});

describe('record', () => {
    it('is write-ahead: a pending fact and a record op', () => {
        const r = applyRecord(emptyState(U), fact(), NOW);
        expect(r.duplicate).toBe(false);
        expect(r.state.facts).toMatchObject([{ operation_id: 'catchup:model-1', sync: 'pending' }]);
        expect(r.state.ops).toMatchObject([{ id: 'record:catchup:model-1', type: 'record', user_id: U }]);
    });

    it('the same operation id changes nothing (returns the same state object)', () => {
        const once = applyRecord(emptyState(U), fact(), NOW);
        const twice = applyRecord(once.state, fact(), NOW);
        expect(twice.duplicate).toBe(true);
        expect(twice.state).toBe(once.state);
    });

    it('one standing no-spend claim per date', () => {
        const a = applyRecord(emptyState(U), noSpend(), NOW);
        const b = applyRecord(a.state, noSpend({ operation_id: 'catchup:model-ns2' }), NOW);
        expect(b.duplicate).toBe(true);
        expect(b.state.facts).toHaveLength(1);
        const other = applyRecord(a.state, noSpend({ operation_id: 'catchup:model-ns3', no_spend_date: '2026-11-03' }), NOW);
        expect(other.duplicate).toBe(false);
    });
});

describe('undo and supersede', () => {
    it('undo marks the fact and queues one undo op after the record op', () => {
        const rec = applyRecord(emptyState(U), fact(), NOW).state;
        const u = applyUndo(rec, 'catchup:model-1', NOW);
        expect(u.found).toBe(true);
        expect(u.state.facts[0].undone_at).toBe(NOW.toISOString());
        expect(u.state.ops.map(o => o.id)).toEqual(['record:catchup:model-1', 'undo:catchup:model-1']);
        expect(applyUndo(u.state, 'catchup:model-1', NOW).state.ops).toHaveLength(2);
    });

    it('supersede marks only the standing claim for that date and keeps it undone-free', () => {
        const rec = applyRecord(emptyState(U), noSpend(), NOW).state;
        const s = applySupersede(rec, '2026-11-04', NOW);
        expect(s.affected).toBe(1);
        expect(s.state.facts[0]).toMatchObject({ undone_at: null, superseded_at: NOW.toISOString() });
        expect(applySupersede(s.state, '2026-11-04', NOW).affected).toBe(0);
        expect(applySupersede(rec, '2026-11-03', NOW).affected).toBe(0);
    });
});

describe('server merge', () => {
    const row = (over: Record<string, unknown> = {}) => ({ ...fact(), ...over });

    it('is a monotone union: undone/superseded keep the earliest value from either side', () => {
        let s = applyRecord(emptyState(U), fact(), NOW).state;
        s = applyUndo(s, 'catchup:model-1', new Date('2026-11-04T11:00:00Z')).state;
        const merged = mergeServerFacts(s, [row({ undone_at: '2026-11-04T10:30:00.000Z' })], NOW);
        expect(merged.facts[0].undone_at).toBe('2026-11-04T10:30:00.000Z');
        const stale = mergeServerFacts(s, [row({ undone_at: null })], NOW);
        expect(stale.facts[0].undone_at).toBe('2026-11-04T11:00:00.000Z'); // a stale read cannot un-undo
    });

    it('a fact the server has is synced and its record op is done; unknown pending facts stay pending', () => {
        let s = applyRecord(emptyState(U), fact(), NOW).state;
        s = applyRecord(s, fact({ operation_id: 'catchup:model-2' }), NOW).state;
        const merged = mergeServerFacts(s, [row()], NOW);
        expect(merged.facts.find(f => f.operation_id === 'catchup:model-1')?.sync).toBe('synced');
        expect(merged.facts.find(f => f.operation_id === 'catchup:model-2')?.sync).toBe('pending');
        expect(merged.ops.map(o => o.id)).toEqual(['record:catchup:model-2']);
        expect(merged.fetched_at).toBe(NOW.toISOString());
    });

    it('drops rows for another owner, invalid rows and unknown kinds instead of guessing', () => {
        const merged = mergeServerFacts(emptyState(U), [
            row({ user_id: 'someone-else', operation_id: 'catchup:other-1' }),
            row({ operation_id: 'catchup:bad-kind', kind: 'balance_check' }),
            row({ operation_id: 'catchup:bad-day', local_day: '2026-02-30' }),
            row({ operation_id: 'short' }),
            { garbage: true }, null,
            row({ operation_id: 'catchup:good-1' }),
        ], NOW);
        expect(merged.facts.map(f => f.operation_id)).toEqual(['catchup:good-1']);
    });

    it('prunes synced facts past the retention window but never pending work', () => {
        const old = '2026-01-01T00:00:00.000Z';
        let s = applyRecord(emptyState(U), fact({ operation_id: 'catchup:old-pending', captured_at: old, local_day: '2026-01-01' }), NOW).state;
        s = { ...s, facts: [...s.facts, { ...fact({ operation_id: 'catchup:old-synced', captured_at: old, local_day: '2026-01-01' }), sync: 'synced' as const }] };
        const pruned = pruneState(s, NOW);
        expect(pruned.facts.map(f => f.operation_id)).toEqual(['catchup:old-pending']);
        expect(CACHE_RETENTION_DAYS).toBeGreaterThanOrEqual(63); // covers the 8-week follow-up
    });
});

describe('op outcomes', () => {
    it('done: a record op leaves the queue and its fact becomes synced', () => {
        const s = applyRecord(emptyState(U), fact(), NOW).state;
        const done = markOpDone(s, 'record:catchup:model-1');
        expect(done.ops).toHaveLength(0);
        expect(done.facts[0].sync).toBe('synced');
    });

    it('attempt: counts only when asked, keeps the op queued', () => {
        const s = applyRecord(emptyState(U), fact(), NOW).state;
        const a = markOpAttempt(s, 'record:catchup:model-1', NOW, { message: 'x', countAttempt: true });
        expect(a.ops[0]).toMatchObject({ attempts: 1, lastAttemptAt: NOW.toISOString(), lastError: 'x' });
        const b = markOpAttempt(a, 'record:catchup:model-1', NOW, { countAttempt: false });
        expect(b.ops[0].attempts).toBe(1);
    });

    it('rejected: parks the op, the fact earns nothing, and its undo is dropped', () => {
        let s = applyRecord(emptyState(U), fact(), NOW).state;
        s = applyUndo(s, 'catchup:model-1', NOW).state;
        const r = markOpRejected(s, 'record:catchup:model-1', 'violates check');
        expect(r.facts[0].sync).toBe('rejected');
        expect(r.ops).toHaveLength(0);
        expect(r.rejected).toHaveLength(1);
    });
});

describe('parse', () => {
    it('corrupt or foreign JSON is empty, never a throw', () => {
        expect(parseState('{nope', U)).toEqual(emptyState(U));
        expect(parseState(null, U)).toEqual(emptyState(U));
        expect(parseState(JSON.stringify({ v: 1, user_id: 'x', facts: [fact()], ops: [] }), U)).toEqual(emptyState(U));
        expect(parseState(JSON.stringify({ v: 2, user_id: U }), U)).toEqual(emptyState(U));
    });

    it('round-trips a real state', () => {
        const s = applyRecord(emptyState(U), noSpend(), NOW).state;
        expect(parseState(JSON.stringify(s), U)).toEqual(s);
    });

    it('normalizeFact refuses a no-spend without its date', () => {
        expect(normalizeFact({ ...fact(), kind: 'no_spend', no_spend_date: null }, U)).toBeNull();
    });
});
