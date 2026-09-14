import {
    deriveBalanceForecast,
    parseForecastDate,
    type BalanceForecastInputs,
    type ForecastSubscription,
} from '../lib/balanceForecast';

// Fixed local "today" — Monday 24 Aug 2026.
const NOW = new Date(2026, 7, 24, 14, 30);

function forecast(overrides: Partial<BalanceForecastInputs>) {
    return deriveBalanceForecast({
        startingBalance: 0,
        dailySpendRate: 0,
        now: NOW,
        homeCurrency: 'GBP',
        ...overrides,
    });
}

function localDate(y: number, m: number, d: number): Date {
    return new Date(y, m, d);
}

describe('parseForecastDate', () => {
    it('reads DB date strings by their leading YYYY-MM-DD', () => {
        const parsed = parseForecastDate('2026-09-01');
        expect(parsed).toEqual(localDate(2026, 8, 1));
    });

    it('takes the leading date off timestamp strings (date-only column rule)', () => {
        const parsed = parseForecastDate('2026-09-01T00:00:00+00:00');
        expect(parsed).toEqual(localDate(2026, 8, 1));
    });

    it('keeps Date instances on their local day', () => {
        const parsed = parseForecastDate(new Date(2026, 8, 1, 23, 45));
        expect(parsed).toEqual(localDate(2026, 8, 1));
    });

    it('returns null for junk', () => {
        expect(parseForecastDate('not a date')).toBeNull();
        expect(parseForecastDate(null)).toBeNull();
        expect(parseForecastDate(undefined)).toBeNull();
    });
});

describe('deriveBalanceForecast — steady spend', () => {
    it('declines linearly and crosses zero the day the balance goes below zero', () => {
        const result = forecast({ startingBalance: 95, dailySpendRate: 10, horizonDays: 30 });
        // Day 9 ends at 5, day 10 at -5.
        expect(result.points[9].expected).toBeCloseTo(5);
        expect(result.points[10].expected).toBeCloseTo(-5);
        expect(result.zeroExpected?.dayIndex).toBe(10);
        expect(result.zeroGuaranteed?.dayIndex).toBe(10);
        expect(result.isConfident).toBe(true);
    });

    it('an exact-zero day does not count as running out', () => {
        const result = forecast({ startingBalance: 100, dailySpendRate: 10, horizonDays: 30 });
        expect(result.points[10].expected).toBeCloseTo(0);
        expect(result.zeroExpected?.dayIndex).toBe(11);
    });

    it('day 0 is the untouched snapshot', () => {
        const result = forecast({ startingBalance: 42, dailySpendRate: 99, horizonDays: 7 });
        expect(result.points[0].expected).toBe(42);
        expect(result.points[0].guaranteed).toBe(42);
        expect(result.points[0].events).toEqual([]);
    });

    it('a negative starting balance crosses on day 0', () => {
        const result = forecast({ startingBalance: -5, dailySpendRate: 0 });
        expect(result.zeroExpected?.dayIndex).toBe(0);
        expect(result.zeroGuaranteed?.dayIndex).toBe(0);
        expect(result.isConfident).toBe(true);
        expect(result.zeroZone?.start.dayIndex).toBe(0);
    });

    it('never crossing yields no zone', () => {
        const result = forecast({ startingBalance: 1000, dailySpendRate: 1, horizonDays: 30 });
        expect(result.zeroExpected).toBeNull();
        expect(result.zeroGuaranteed).toBeNull();
        expect(result.zeroZone).toBeNull();
        expect(result.isConfident).toBe(true);
        expect(result.endExpected).toBeCloseTo(970);
    });
});

describe('deriveBalanceForecast — subscriptions', () => {
    const monthlySub: ForecastSubscription = {
        merchant: 'Netflix',
        amount: 15,
        cycle: 'monthly',
        billing_day: 1,
        next_billing_date: '2026-09-01',
    };

    it('lands a monthly subscription on its billing day with a labelled event', () => {
        const result = forecast({ startingBalance: 100, subscriptions: [monthlySub], horizonDays: 40 });
        const day = result.points.find((p) => p.dateKey === '2026-09-01');
        expect(day?.events).toEqual([
            { kind: 'subscription', label: 'Netflix', amount: -15 },
        ]);
        expect(day?.expected).toBeCloseTo(85);
        const october = result.points.find((p) => p.dateKey === '2026-10-01');
        expect(october?.expected).toBeCloseTo(70);
    });

    it('clamps a 31st billing day into shorter months', () => {
        const result = forecast({
            startingBalance: 500,
            subscriptions: [
                { merchant: 'Rent-ish', amount: 100, cycle: 'monthly', billing_day: 31, next_billing_date: '2026-08-31' },
            ],
            horizonDays: 70,
        });
        const keys = result.points.filter((p) => p.events.length > 0).map((p) => p.dateKey);
        expect(keys).toEqual(['2026-08-31', '2026-09-30', '2026-10-31']);
    });

    it('projects weekly subscriptions repeatedly', () => {
        const result = forecast({
            startingBalance: 100,
            subscriptions: [
                { merchant: 'Beer fund', amount: 5, cycle: 'weekly', billing_day: 1, next_billing_date: '2026-08-25' },
            ],
            horizonDays: 28,
        });
        const hits = result.points.filter((p) => p.events.length > 0);
        expect(hits).toHaveLength(4);
        expect(result.endExpected).toBeCloseTo(80);
    });

    it('caps BNPL at the remaining installments', () => {
        const result = forecast({
            startingBalance: 100,
            subscriptions: [
                {
                    merchant: 'Klarna',
                    amount: 20,
                    cycle: 'monthly',
                    billing_day: 5,
                    next_billing_date: '2026-09-05',
                    is_bnpl: true,
                    bnpl_installment_count: 4,
                    bnpl_installments_paid: 2,
                },
            ],
            horizonDays: 120,
        });
        const hits = result.points.filter((p) => p.events.length > 0);
        expect(hits).toHaveLength(2);
        expect(result.endExpected).toBeCloseTo(60);
    });

    it('skips a charge dated today (assumed already reflected in the balance)', () => {
        const result = forecast({
            startingBalance: 100,
            subscriptions: [
                { merchant: 'Gym', amount: 30, cycle: 'monthly', billing_day: 24, next_billing_date: '2026-08-24' },
            ],
            horizonDays: 40,
        });
        expect(result.points.find((p) => p.dateKey === '2026-08-24')?.events).toEqual([]);
        expect(result.points[0].events).toEqual([]);
        const september = result.points.find((p) => p.dateKey === '2026-09-24');
        expect(september?.events).toHaveLength(1);
        expect(result.endExpected).toBeCloseTo(70);
    });

    it('rolls a stale next_billing_date forward without emitting past charges', () => {
        const result = forecast({
            startingBalance: 100,
            subscriptions: [
                { merchant: 'Spotify', amount: 10, cycle: 'monthly', billing_day: 10, next_billing_date: '2026-06-10' },
            ],
            horizonDays: 30,
        });
        const hits = result.points.filter((p) => p.events.length > 0).map((p) => p.dateKey);
        expect(hits).toEqual(['2026-09-10']);
    });

    it('ignores inactive, sample, foreign-currency, and junk-amount rows', () => {
        const base = { cycle: 'monthly', billing_day: 1, next_billing_date: '2026-09-01' };
        const result = forecast({
            startingBalance: 100,
            subscriptions: [
                { ...base, merchant: 'inactive', amount: 10, is_active: false },
                { ...base, merchant: 'sample', amount: 10, is_sample: true },
                { ...base, merchant: 'foreign', amount: 10, currency_code: 'USD' },
                { ...base, merchant: 'junk', amount: 'abc' },
                { ...base, merchant: 'zero', amount: 0 },
                { ...base, merchant: 'kept', amount: 10, currency_code: 'gbp' },
            ],
            horizonDays: 14,
        });
        const day = result.points.find((p) => p.dateKey === '2026-09-01');
        expect(day?.events).toEqual([{ kind: 'subscription', label: 'kept', amount: -10 }]);
    });

    it('skips own-currency rows entirely when the home currency is unknown', () => {
        const result = forecast({
            startingBalance: 100,
            homeCurrency: null,
            subscriptions: [
                { merchant: 'priced', amount: 10, cycle: 'monthly', billing_day: 1, next_billing_date: '2026-09-01', currency_code: 'GBP' },
            ],
            horizonDays: 14,
        });
        expect(result.points.every((p) => p.events.length === 0)).toBe(true);
    });
});

describe('deriveBalanceForecast — obligations', () => {
    it('lands a quarterly obligation once inside a 60-day horizon', () => {
        const result = forecast({
            startingBalance: 2000,
            obligations: [
                { name: 'Car insurance', total_amount: 300, frequency: 'quarterly', next_due_date: '2026-09-03' },
            ],
            horizonDays: 60,
        });
        const hits = result.points.filter((p) => p.events.length > 0);
        expect(hits).toHaveLength(1);
        expect(hits[0].dateKey).toBe('2026-09-03');
        expect(hits[0].events[0]).toEqual({ kind: 'obligation', label: 'Car insurance', amount: -300 });
    });

    it('repeats a monthly obligation with day-of-month anchoring', () => {
        const result = forecast({
            startingBalance: 5000,
            obligations: [
                { name: 'Rent', total_amount: 800, frequency: 'monthly', next_due_date: '2026-08-31' },
            ],
            horizonDays: 70,
        });
        const keys = result.points.filter((p) => p.events.length > 0).map((p) => p.dateKey);
        expect(keys).toEqual(['2026-08-31', '2026-09-30', '2026-10-31']);
        expect(result.endExpected).toBeCloseTo(5000 - 2400);
    });

    it('respects is_active and foreign currency on obligations', () => {
        const result = forecast({
            startingBalance: 100,
            obligations: [
                { name: 'off', total_amount: 50, frequency: 'monthly', next_due_date: '2026-09-01', is_active: false },
                { name: 'foreign', total_amount: 50, frequency: 'monthly', next_due_date: '2026-09-01', currency_code: 'EUR' },
            ],
            horizonDays: 14,
        });
        expect(result.points.every((p) => p.events.length === 0)).toBe(true);
    });
});

describe('deriveBalanceForecast — income and the honest zone', () => {
    it('expected income splits the tracks and produces a zero zone', () => {
        const result = forecast({
            startingBalance: 50,
            dailySpendRate: 10,
            incomeEvents: [
                { date: '2026-08-28', amount: 100, label: 'Payday', confidence: 'expected' },
            ],
            horizonDays: 30,
        });
        // Guaranteed: 50/10 → below zero on day 6.
        expect(result.zeroGuaranteed?.dayIndex).toBe(6);
        // Expected: +100 on day 4 → 110 at day 4 → below zero on day 16.
        expect(result.zeroExpected?.dayIndex).toBe(16);
        expect(result.zeroZone).toEqual({ start: result.zeroGuaranteed, end: result.zeroExpected });
        expect(result.isConfident).toBe(false);
    });

    it('confirmed income lands on both tracks and keeps the forecast confident', () => {
        const result = forecast({
            startingBalance: 50,
            dailySpendRate: 10,
            incomeEvents: [
                { date: '2026-08-28', amount: 100, label: 'Payday', confidence: 'confirmed' },
            ],
            horizonDays: 30,
        });
        expect(result.zeroGuaranteed?.dayIndex).toBe(16);
        expect(result.zeroExpected?.dayIndex).toBe(16);
        expect(result.isConfident).toBe(true);
        const payday = result.points.find((p) => p.dateKey === '2026-08-28');
        expect(payday?.events).toEqual([
            { kind: 'income', label: 'Payday', amount: 100, confirmed: true },
        ]);
    });

    it('drops income dated today, in the past, or past the horizon', () => {
        const result = forecast({
            startingBalance: 10,
            incomeEvents: [
                { date: '2026-08-24', amount: 100, confidence: 'confirmed' },
                { date: '2026-08-01', amount: 100, confidence: 'confirmed' },
                { date: '2027-01-01', amount: 100, confidence: 'confirmed' },
            ],
            horizonDays: 30,
        });
        expect(result.endExpected).toBe(10);
    });

    it('ignores non-positive income amounts', () => {
        const result = forecast({
            startingBalance: 10,
            incomeEvents: [
                { date: '2026-08-28', amount: 0, confidence: 'confirmed' },
                { date: '2026-08-28', amount: -50, confidence: 'confirmed' },
                { date: '2026-08-28', amount: Number.NaN, confidence: 'confirmed' },
            ],
            horizonDays: 14,
        });
        expect(result.endExpected).toBe(10);
    });
});

describe('deriveBalanceForecast — guard rails', () => {
    it('clamps the horizon into [7, 180]', () => {
        expect(forecast({ horizonDays: 1 }).points).toHaveLength(8);
        expect(forecast({ horizonDays: 500 }).points).toHaveLength(181);
        expect(forecast({}).points).toHaveLength(61);
    });

    it('treats junk starting balance and spend rate as zero', () => {
        const result = forecast({
            startingBalance: Number.NaN,
            dailySpendRate: Number.NEGATIVE_INFINITY,
            horizonDays: 7,
        });
        expect(result.points[0].expected).toBe(0);
        expect(result.endExpected).toBe(0);
    });

    it('tracks the minimum of the expected path', () => {
        const result = forecast({
            startingBalance: 100,
            dailySpendRate: 10,
            incomeEvents: [{ date: '2026-09-05', amount: 500, confidence: 'confirmed' }],
            horizonDays: 30,
        });
        // Lowest point is day 11 (100 − 110 − wait for income on day 12).
        expect(result.minExpected).toBeCloseTo(-10);
        expect(result.zeroExpected?.dayIndex).toBe(11);
        expect(result.endExpected).toBeCloseTo(100 - 300 + 500);
    });
});

it('projects biweekly obligations every fourteen days', () => {
    const forecast = deriveBalanceForecast({ startingBalance: 500, dailySpendRate: 0, horizonDays: 30,
        now: new Date(2026, 8, 1), obligations: [{ name: 'Repayment', total_amount: 40, frequency: 'biweekly', next_due_date: '2026-09-02' }] });
    expect(forecast.points.flatMap(point => point.events)).toHaveLength(3);
    expect(forecast.endExpected).toBe(380);
});
it('uses a finite horizon for malformed input', () => {
    const forecast = deriveBalanceForecast({ startingBalance: 100, dailySpendRate: 1, horizonDays: NaN });
    expect(forecast.points).toHaveLength(61);
    expect(forecast.endExpected).toBe(40);
});

it('rejects impossible calendar dates instead of moving bills into a different month', () => {
    expect(parseForecastDate('2026-02-31')).toBeNull();
    expect(parseForecastDate('2026-13-01')).toBeNull();
});
