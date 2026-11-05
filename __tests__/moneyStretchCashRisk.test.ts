import {
    assessCashRisk,
    buildStretchPreview,
    type DatedBill,
    type ObservedPace,
} from '../lib/moneyStretch';

const today = new Date(2026, 10, 5, 12, 0);
const arrives = '2026-11-19';

const pace = (perDay: number): ObservedPace => ({
    known: true, perDay, perDayMinor: Math.round(perDay * 100), coveredDays: 14, windowDays: 14,
    longestCoveredRun: 14, totalSpent: perDay * 14,
});
const unknownPace: ObservedPace = { known: false, reason: 'not_enough_coverage', coveredDays: 3, longestCoveredRun: 3 };

function risk(over: {
    cash?: number; bills?: number; kept?: number; billList?: DatedBill[]; pace?: ObservedPace;
    fresh?: boolean; margin?: number; arrives?: string | null;
} = {}) {
    const moneyArrives = over.arrives === undefined ? arrives : over.arrives;
    const preview = moneyArrives
        ? buildStretchPreview({
            cash: over.cash ?? 240, billsBeforeEnd: over.bills ?? 60, keptAside: over.kept ?? 40,
            today, moneyArrives, currencyCode: 'GBP',
        })
        : null;
    return assessCashRisk({
        preview, pace: over.pace ?? pace(14), cashFresh: over.fresh ?? true, today, moneyArrives,
        bills: over.billList ?? [{ date: '2026-11-07', amount: 60 }], marginDays: over.margin,
    });
}

describe('assessCashRisk', () => {
    it('unknown: no date, no cash, stale cash', () => {
        expect(risk({ arrives: null })).toEqual({ kind: 'unknown', reason: 'no_date' });
        expect(assessCashRisk({ preview: null, pace: pace(10), cashFresh: true, today, moneyArrives: arrives, bills: [] }))
            .toEqual({ kind: 'unknown', reason: 'no_cash' });
        expect(risk({ fresh: false })).toEqual({ kind: 'unknown', reason: 'stale_cash' });
        // A money date that is not in the future reads as "no date".
        expect(risk({ arrives: '2026-11-05' })).toMatchObject({ kind: 'unknown', reason: 'no_date' });
    });

    it('fresh cash but unknown pace returns the preview and NO run-out date', () => {
        const r = risk({ pace: unknownPace });
        expect(r.kind).toBe('unknown');
        if (r.kind !== 'unknown') return;
        expect(r.reason).toBe('pace_unknown');
        expect(r.preview?.perDay).toBe(10);
        expect('runOutDate' in r).toBe(false);
    });

    it('stale cash never returns a preview', () => {
        expect(risk({ fresh: false, pace: unknownPace })).not.toHaveProperty('preview');
    });

    it('at_risk: £14/day pace against a £10/day plan runs out 15 Nov (4 days short)', () => {
        const r = risk();
        expect(r.kind).toBe('at_risk');
        if (r.kind !== 'at_risk') return;
        expect(r.runOutDateKey).toBe('2026-11-15');
        expect(r.daysShort).toBe(4);
        expect(r.perDay).toBe(10);
        expect(r.currentPace).toBe(14);
        expect(r.gapPerDay).toBe(4);
    });

    it('ok when the pace is at or below the plan', () => {
        expect(risk({ pace: pace(10) })).toEqual({ kind: 'ok' });
        expect(risk({ pace: pace(8) })).toEqual({ kind: 'ok' });
    });

    it('the margin is configurable: a 2-day shortfall is ok at 2, at_risk at 1', () => {
        const base = { pace: pace(11), billList: [] as DatedBill[] };
        expect(risk(base)).toEqual({ kind: 'ok' }); // 140 / 11 = 12.7 days: 2 days short
        const strict = risk({ ...base, margin: 1 });
        expect(strict.kind).toBe('at_risk');
        if (strict.kind === 'at_risk') expect(strict.daysShort).toBe(2);
    });

    it('a dated early bill runs out earlier than the same bill dated on the last day', () => {
        const early = risk({ margin: 0, billList: [{ date: '2026-11-07', amount: 60 }] });
        const late = risk({ margin: 0, billList: [{ date: '2026-11-18', amount: 60 }] });
        expect(early.kind).toBe('at_risk');
        expect(late.kind).toBe('at_risk');
        if (early.kind !== 'at_risk' || late.kind !== 'at_risk') return;
        expect(early.runOutDateKey).toBe('2026-11-15');
        expect(late.runOutDateKey).toBe('2026-11-18');
    });

    it('an early big bill is not hidden by an average: bill on day 2 empties the pool', () => {
        // £100 cash, £90 bill on 6 Nov, 14 days, tiny pace: the average (£10 left) looks ok at £0.50/day
        // only if the pool is not drained first; day 1 balance 100 - 0.5 - 90 - 0.5 stays positive, so ok.
        const ok = risk({ cash: 100, bills: 90, kept: 0, pace: pace(0.5), billList: [{ date: '2026-11-06', amount: 90 }] });
        expect(ok).toEqual({ kind: 'ok' });
        const risky = risk({ cash: 100, bills: 90, kept: 0, pace: pace(1), billList: [{ date: '2026-11-06', amount: 90 }] });
        expect(risky.kind).toBe('at_risk');
        if (risky.kind === 'at_risk') expect(risky.runOutDateKey).toBe('2026-11-15');
    });

    it('overdue bills are due today; bills after the covered window are ignored', () => {
        const overdue = risk({ margin: 0, billList: [{ date: '2026-11-01', amount: 60 }] });
        const after = risk({ margin: 0, bills: 0, billList: [{ date: '2026-11-25', amount: 999 }] });
        expect(overdue.kind).toBe('at_risk');
        expect(after).toEqual({ kind: 'ok' }); // £200 pool, £14 a day for 14 days = 196
    });

    it('bills not listed with a date are treated as due today (never hide a gap)', () => {
        const r = risk({ billList: [] });
        expect(r.kind).toBe('at_risk');
        if (r.kind === 'at_risk') expect(r.runOutDateKey).toBe('2026-11-15');
    });

    it('shortfall: bills exceed cash, even with no pace', () => {
        const r = risk({ cash: 50, pace: unknownPace });
        expect(r).toMatchObject({ kind: 'shortfall', gap: 10, keptAsideCausesGap: false });
    });

    it('shortfall caused only by money kept aside is flagged as such', () => {
        const r = risk({ cash: 80 });
        expect(r).toMatchObject({ kind: 'shortfall', gap: 20, keptAsideCausesGap: true });
    });

    it('a shortfall on stale cash is not asserted', () => {
        expect(risk({ cash: 50, fresh: false })).toMatchObject({ kind: 'unknown', reason: 'stale_cash' });
    });
});
