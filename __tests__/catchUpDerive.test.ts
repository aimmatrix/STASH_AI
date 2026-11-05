/**
 * Check-in derivations: one credit per day, which kinds count, weekly progress,
 * today's state, no-spend rules. Pure; no storage or network.
 */
import {
    classifyReviewOutcome,
    claimsEndedBySpending,
    creditedDayCount,
    creditedDays,
    declaredNoSpendDates,
    isNoSpendOfferable,
    todayState,
    weekProgress,
} from '../lib/catchUp/derive';
import { CATCHUP_KINDS, type CatchUpKind, type LocalFact } from '../lib/catchUp/types';

let n = 0;
function fact(over: Partial<LocalFact> & { kind: CatchUpKind; local_day: string }): LocalFact {
    n++;
    const isNoSpend = over.kind === 'no_spend';
    return {
        operation_id: `catchup:test-${n}`,
        user_id: 'u1',
        time_zone: 'Europe/London',
        no_spend_date: isNoSpend ? over.local_day : null,
        scope: isNoSpend ? { v: 1, all_tracked: true } : null,
        linked_operation_id: null,
        captured_at: `${over.local_day}T12:00:00.000Z`,
        undone_at: null,
        superseded_at: null,
        sync: 'synced',
        ...over,
    };
}

describe('one credit per local day', () => {
    it('ten rows on one day are one day of credit', () => {
        const facts = Array.from({ length: 10 }, () => fact({ kind: 'expense_save', local_day: '2026-11-04' }));
        expect(creditedDayCount(facts)).toBe(1);
        expect(creditedDays(facts)).toEqual(['2026-11-04']);
    });

    it('a save, an import and a no-spend on the same day are still one day', () => {
        const facts = [
            fact({ kind: 'expense_save', local_day: '2026-11-04' }),
            fact({ kind: 'reviewed_import', local_day: '2026-11-04' }),
            fact({ kind: 'no_spend', local_day: '2026-11-04' }),
        ];
        expect(creditedDayCount(facts)).toBe(1);
    });

    it('importing ten expenses from last week on Sunday earns Sunday only, not seven days', () => {
        // The batch is ONE fact captured on Sunday; its ten transaction dates are not check-in days.
        const facts = [fact({ kind: 'reviewed_import', local_day: '2026-11-08' })];
        expect(creditedDays(facts)).toEqual(['2026-11-08']);
        const week = weekProgress(facts, '2026-11-08');
        expect(week.completedCount).toBe(1);
        expect(week.habitMet).toBe(true);
    });

    it('every kind earns credit; the list is closed (no balance check, no automatic import)', () => {
        expect([...CATCHUP_KINDS].sort()).toEqual(['expense_save', 'no_spend', 'reviewed_import', 'up_to_date']);
        for (const kind of CATCHUP_KINDS) {
            expect(creditedDayCount([fact({ kind, local_day: '2026-11-04' })])).toBe(1);
        }
    });
});

describe('undone, rejected and superseded facts', () => {
    it('an undone fact earns nothing; if another qualifies the day, the day stays', () => {
        const a = fact({ kind: 'expense_save', local_day: '2026-11-04', undone_at: '2026-11-04T13:00:00Z' });
        expect(creditedDayCount([a])).toBe(0);
        const b = fact({ kind: 'up_to_date', local_day: '2026-11-04' });
        expect(creditedDayCount([a, b])).toBe(1);
    });

    it('a fact the server refused earns nothing', () => {
        expect(creditedDayCount([fact({ kind: 'expense_save', local_day: '2026-11-04', sync: 'rejected' })])).toBe(0);
    });

    it('a superseded no-spend KEEPS its day of credit but is no longer a standing claim', () => {
        const f = fact({ kind: 'no_spend', local_day: '2026-11-04', superseded_at: '2026-11-04T18:00:00Z' });
        expect(creditedDayCount([f])).toBe(1);
        expect(declaredNoSpendDates([f])).toEqual([]);
    });
});

describe('weekly progress (Monday to Sunday, captured local days)', () => {
    it('lists seven days, marks completed ones, today and the future', () => {
        const facts = [
            fact({ kind: 'expense_save', local_day: '2026-11-02' }),
            fact({ kind: 'no_spend', local_day: '2026-11-04' }),
            fact({ kind: 'expense_save', local_day: '2026-10-30' }), // last week: not counted
            fact({ kind: 'expense_save', local_day: '2026-11-09' }), // next week: not counted
        ];
        const w = weekProgress(facts, '2026-11-04');
        expect(w.weekStart).toBe('2026-11-02');
        expect(w.weekEnd).toBe('2026-11-08');
        expect(w.days.map(d => d.day)).toHaveLength(7);
        expect(w.completedDays).toEqual(['2026-11-02', '2026-11-04']);
        expect(w.completedCount).toBe(2);
        expect(w.days.find(d => d.day === '2026-11-04')?.isToday).toBe(true);
        expect(w.days.find(d => d.day === '2026-11-05')?.isFuture).toBe(true);
        expect(w.days.find(d => d.day === '2026-11-03')?.isFuture).toBe(false);
    });

    it('the weekly habit is met by one catch-up and is separate from the daily count', () => {
        const one = weekProgress([fact({ kind: 'reviewed_import', local_day: '2026-11-06' })], '2026-11-08');
        expect(one.habitMet).toBe(true);
        expect(one.completedCount).toBe(1);
        expect(weekProgress([], '2026-11-08').habitMet).toBe(false);
    });

    it('a Sunday-night catch-up belongs to the week it was captured in, not the week that follows', () => {
        const sundayNight = fact({ kind: 'expense_save', local_day: '2026-11-08' });
        expect(weekProgress([sundayNight], '2026-11-08').completedDays).toEqual(['2026-11-08']);
        expect(weekProgress([sundayNight], '2026-11-09').completedDays).toEqual([]);
    });

    it('a week across the autumn clock change counts the 25-hour day once', () => {
        const facts = [
            fact({ kind: 'expense_save', local_day: '2026-10-24' }),
            fact({ kind: 'expense_save', local_day: '2026-10-25' }),
            fact({ kind: 'up_to_date', local_day: '2026-10-25' }),
        ];
        const w = weekProgress(facts, '2026-10-25');
        expect(w.completedDays).toEqual(['2026-10-24', '2026-10-25']);
    });

    it('travel: facts keep the day they were captured on, whatever zone the phone is in now', () => {
        // Captured 05 Nov in Auckland; the phone is back in London on 04 Nov. Week bucket follows the stored key.
        const f = fact({ kind: 'expense_save', local_day: '2026-11-05', time_zone: 'Pacific/Auckland' });
        expect(weekProgress([f], '2026-11-04').completedDays).toEqual(['2026-11-05']);
    });

    it('an invalid today gives an empty week, never a crash', () => {
        expect(weekProgress([], 'garbage').days).toEqual([]);
    });
});

describe('todayState', () => {
    const today = '2026-11-04';

    it('none when nothing counts', () => {
        expect(todayState([], today).status).toBe('none');
        expect(todayState([fact({ kind: 'expense_save', local_day: '2026-11-03' })], today).status).toBe('none');
    });

    it('checked_in with the kind for a synced real catch-up', () => {
        const f = fact({ kind: 'reviewed_import', local_day: today });
        expect(todayState([f], today)).toMatchObject({ status: 'checked_in', kind: 'reviewed_import', operationId: f.operation_id });
    });

    it('no_spend for a standing zero-spend claim', () => {
        const f = fact({ kind: 'no_spend', local_day: today });
        expect(todayState([f], today)).toMatchObject({ status: 'no_spend', kind: 'no_spend', noSpendSuperseded: false });
    });

    it('real spending beats a zero-spend claim the same day', () => {
        const claim = fact({ kind: 'no_spend', local_day: today });
        const spend = fact({ kind: 'expense_save', local_day: today });
        expect(todayState([claim, spend], today).status).toBe('checked_in');
        expect(todayState([claim, spend], today).kind).toBe('expense_save');
    });

    it('a superseded no-spend shows as checked in (credit kept) with the flag set', () => {
        const f = fact({ kind: 'no_spend', local_day: today, superseded_at: '2026-11-04T18:00:00Z' });
        expect(todayState([f], today)).toMatchObject({ status: 'checked_in', kind: 'no_spend', noSpendSuperseded: true });
    });

    it('queued when the only credit exists on this phone', () => {
        const f = fact({ kind: 'expense_save', local_day: today, sync: 'pending' });
        expect(todayState([f], today)).toMatchObject({ status: 'queued', kind: 'expense_save', operationId: f.operation_id });
        const ns = fact({ kind: 'no_spend', local_day: today, sync: 'pending' });
        expect(todayState([ns], today)).toMatchObject({ status: 'queued', kind: 'no_spend' });
    });

    it('synced beats queued; an undone fact is not today', () => {
        const queued = fact({ kind: 'expense_save', local_day: today, sync: 'pending' });
        const synced = fact({ kind: 'up_to_date', local_day: today });
        expect(todayState([queued, synced], today).status).toBe('checked_in');
        const undone = fact({ kind: 'expense_save', local_day: today, undone_at: '2026-11-04T11:00:00Z' });
        expect(todayState([undone], today).status).toBe('none');
    });
});

describe('no-spend rules', () => {
    it('a declaration is for its own date only, and later spending overrides it', () => {
        const wed = fact({ kind: 'no_spend', local_day: '2026-11-04', no_spend_date: '2026-11-04' });
        // Declared on Friday for Wednesday: credit lands on Friday (local_day), the claim is for Wednesday.
        const histWed = fact({ kind: 'no_spend', local_day: '2026-11-06', no_spend_date: '2026-11-04' });
        expect(declaredNoSpendDates([wed])).toEqual(['2026-11-04']);
        expect(creditedDays([histWed])).toEqual(['2026-11-06']);
        expect(declaredNoSpendDates([histWed])).toEqual(['2026-11-04']);
        // Known spending on that date wins even if no supersede write has arrived yet.
        expect(declaredNoSpendDates([wed], new Set(['2026-11-04']))).toEqual([]);
    });

    it('undone claims and rejected claims are not declared', () => {
        expect(declaredNoSpendDates([fact({ kind: 'no_spend', local_day: '2026-11-04', undone_at: '2026-11-04T11:00:00Z' })])).toEqual([]);
        expect(declaredNoSpendDates([fact({ kind: 'no_spend', local_day: '2026-11-04', sync: 'rejected' })])).toEqual([]);
    });

    it('does not offer a zero-spend claim on a date with known spending', () => {
        expect(isNoSpendOfferable('2026-11-04', new Set(['2026-11-04']))).toBe(false);
        expect(isNoSpendOfferable('2026-11-04', new Set())).toBe(true);
        expect(isNoSpendOfferable('nonsense', new Set())).toBe(false);
    });

    it('claimsEndedBySpending finds only the standing claim for that date', () => {
        const a = fact({ kind: 'no_spend', local_day: '2026-11-03' });
        const b = fact({ kind: 'no_spend', local_day: '2026-11-04' });
        const c = fact({ kind: 'no_spend', local_day: '2026-11-04', undone_at: '2026-11-04T09:00:00Z' });
        expect(claimsEndedBySpending([a, b, c], '2026-11-04').map(f => f.operation_id)).toEqual([b.operation_id]);
    });
});

describe('classifyReviewOutcome (partial batch credit, "all caught up")', () => {
    it('a full save is one credit and all caught up', () => {
        expect(classifyReviewOutcome({ foundRows: 10, savedRows: 10, duplicateRows: 0, unresolvedRows: 0 }))
            .toEqual({ kind: 'reviewed_import', allCaughtUp: true });
    });

    it('a partial save credits the day for what was durably saved but is NOT all caught up', () => {
        expect(classifyReviewOutcome({ foundRows: 10, savedRows: 6, duplicateRows: 0, unresolvedRows: 4 }))
            .toEqual({ kind: 'reviewed_import', allCaughtUp: false });
    });

    it('a duplicate-only review is an explicit "up to date", never an expense save', () => {
        expect(classifyReviewOutcome({ foundRows: 3, savedRows: 0, duplicateRows: 3, unresolvedRows: 0 }))
            .toEqual({ kind: 'up_to_date', allCaughtUp: true });
    });

    it('a scan with no rows, or nothing saved with rows unresolved, is not a completion', () => {
        expect(classifyReviewOutcome({ foundRows: 0, savedRows: 0, duplicateRows: 0, unresolvedRows: 0 }).kind).toBeNull();
        expect(classifyReviewOutcome({ foundRows: 4, savedRows: 0, duplicateRows: 1, unresolvedRows: 3 }).kind).toBeNull();
        expect(classifyReviewOutcome({ foundRows: 4, savedRows: 0, duplicateRows: 0, unresolvedRows: 4 }).kind).toBeNull();
    });

    it('row counts never multiply credit', () => {
        const small = [fact({ kind: 'reviewed_import', local_day: '2026-11-04' })];
        expect(creditedDayCount(small)).toBe(1); // one fact for 1 row or 500 rows
    });
});
