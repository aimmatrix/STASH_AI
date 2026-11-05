import { buildStretchPreview } from '../lib/moneyStretch';

const today = new Date(2026, 10, 5, 12, 0);
const arrives = new Date(2026, 10, 19);

describe('buildStretchPreview', () => {
    it('fixture: 5 Nov, money 19 Nov, £240 cash, £60 bills, £40 kept aside = 14 days, £140, £10/day', () => {
        const p = buildStretchPreview({ cash: 240, billsBeforeEnd: 60, keptAside: 40, today, moneyArrives: arrives, currencyCode: 'GBP' });
        expect(p.kind).toBe('plan');
        if (p.kind !== 'plan') return;
        expect(p.days).toBe(14);
        expect(p.available).toBe(240);
        expect(p.bills).toBe(60);
        expect(p.keptAside).toBe(40);
        expect(p.spendable).toBe(140);
        expect(p.perDay).toBe(10);
        expect(p.remainder).toBe(0);
        expect(p.lastCoveredDayKey).toBe('2026-11-18');
        expect(p.lastCoveredDay.getDate()).toBe(18);
    });

    it('accepts a YYYY-MM-DD money date', () => {
        const p = buildStretchPreview({ cash: 140, billsBeforeEnd: 0, keptAside: 0, today, moneyArrives: '2026-11-19', currencyCode: 'GBP' });
        expect(p.kind === 'plan' && p.days).toBe(14);
    });

    it('rounds per-day DOWN and keeps the remainder in the pot', () => {
        const p = buildStretchPreview({ cash: 100, billsBeforeEnd: 0, keptAside: 0, today, moneyArrives: '2026-11-12', currencyCode: 'GBP' });
        expect(p.kind).toBe('plan');
        if (p.kind !== 'plan') return;
        expect(p.days).toBe(7);
        expect(p.perDay).toBe(14.28);
        expect(p.remainder).toBe(0.04);
        expect(p.perDay * p.days + p.remainder).toBeCloseTo(100, 10);
    });

    it('JPY (0 decimals): whole yen, remainder in yen', () => {
        const p = buildStretchPreview({ cash: 1000, billsBeforeEnd: 0, keptAside: 0, today, moneyArrives: '2026-11-08', currencyCode: 'JPY', minorUnitFactor: 1 });
        expect(p.kind).toBe('plan');
        if (p.kind !== 'plan') return;
        expect(p.days).toBe(3);
        expect(p.perDay).toBe(333);
        expect(p.remainder).toBe(1);
    });

    it('KWD (3 decimals): fils precision', () => {
        const p = buildStretchPreview({ cash: 10, billsBeforeEnd: 0, keptAside: 0, today, moneyArrives: '2026-11-08', currencyCode: 'KWD', minorUnitFactor: 1000 });
        expect(p.kind).toBe('plan');
        if (p.kind !== 'plan') return;
        expect(p.perDay).toBe(3.333);
        expect(p.perDayMinor).toBe(3333);
        expect(p.remainder).toBe(0.001);
    });

    it('OMR (3 decimals, built in)', () => {
        const p = buildStretchPreview({ cash: 10, billsBeforeEnd: 0, keptAside: 0, today, moneyArrives: '2026-11-08', currencyCode: 'OMR' });
        expect(p.kind === 'plan' && p.perDay).toBe(3.333);
    });

    it('bills above the cash is an essentials shortfall of bills - cash, with no perDay', () => {
        const p = buildStretchPreview({ cash: 50, billsBeforeEnd: 60, keptAside: 40, today, moneyArrives: arrives, currencyCode: 'GBP' });
        expect(p.kind).toBe('shortfall');
        if (p.kind !== 'shortfall') return;
        expect(p.shortfall).toBe(10);
        expect(p.keptAsideCausesGap).toBe(false);
        expect('perDay' in p).toBe(false);
    });

    it('a gap caused only by kept-aside money says so', () => {
        const p = buildStretchPreview({ cash: 80, billsBeforeEnd: 60, keptAside: 40, today, moneyArrives: arrives, currencyCode: 'GBP' });
        expect(p.kind).toBe('shortfall');
        if (p.kind !== 'shortfall') return;
        expect(p.shortfall).toBe(20);
        expect(p.keptAsideCausesGap).toBe(true);
    });

    it('exactly zero spendable is a shortfall, not a £0 plan', () => {
        const p = buildStretchPreview({ cash: 100, billsBeforeEnd: 60, keptAside: 40, today, moneyArrives: arrives, currencyCode: 'GBP' });
        expect(p.kind).toBe('shortfall');
    });

    it('known £0 cash with no bills is a shortfall too', () => {
        const p = buildStretchPreview({ cash: 0, billsBeforeEnd: 0, keptAside: 0, today, moneyArrives: arrives, currencyCode: 'GBP' });
        expect(p.kind).toBe('shortfall');
    });

    it('rejects a money date that is not after today, and junk input', () => {
        expect(buildStretchPreview({ cash: 100, billsBeforeEnd: 0, keptAside: 0, today, moneyArrives: '2026-11-05', currencyCode: 'GBP' }))
            .toEqual({ kind: 'invalid', reason: 'no_covered_days' });
        expect(buildStretchPreview({ cash: NaN, billsBeforeEnd: 0, keptAside: 0, today, moneyArrives: arrives, currencyCode: 'GBP' }))
            .toEqual({ kind: 'invalid', reason: 'bad_input' });
        expect(buildStretchPreview({ cash: 1, billsBeforeEnd: 0, keptAside: 0, today, moneyArrives: 'nonsense', currencyCode: 'GBP' }))
            .toEqual({ kind: 'invalid', reason: 'bad_input' });
    });
});

describe('dailyCeiling (the hero\'s own budget cap)', () => {
    const rich = { cash: 5000, billsBeforeEnd: 0, keptAside: 0, today: new Date(2026, 10, 5, 12), moneyArrives: '2026-11-25', currencyCode: 'GBP' };

    it('£5,000 over 20 days under a £360/month budget is £11.83 a day, the rest staying in the pot', () => {
        const p = buildStretchPreview({ ...rich, dailyCeiling: (360 * 12) / 365 });
        expect(p).toMatchObject({ kind: 'plan', days: 20, perDay: 11.83, perDayMinor: 1183, capped: true });
        expect(p.kind === 'plan' && p.remainder).toBe(4763.4);
    });
    it('does not apply when absent, null, zero or above what the cash allows', () => {
        for (const dailyCeiling of [undefined, null, 0, 300]) {
            expect(buildStretchPreview({ ...rich, dailyCeiling })).toMatchObject({ perDay: 250, capped: false });
        }
    });
});
