import { buildForecastCardModel, type ForecastCardInputs } from '../lib/forecastCard';

// lib/incomeCadence → utils/paydayLogic → expo-calendar, which crashes on jest
// load without a mock (jest hoists this above the import; see
// __tests__/paydayLogic.test.ts for the idiom).
jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(),
    getCalendarsAsync: jest.fn(),
    getEventsAsync: jest.fn(),
    EntityTypes: { EVENT: 'event' },
}));

const NOW = new Date(2026, 7, 24, 10, 0); // 24 Aug 2026

function build(overrides: Partial<ForecastCardInputs>) {
    return buildForecastCardModel({
        profile: {},
        liquidCash: 500,
        hasLinkedAccounts: false,
        includePaydayIncome: false,
        homeCurrency: 'GBP',
        now: NOW,
        ...overrides,
    });
}

describe('buildForecastCardModel — gating', () => {
    it('returns null when the starting balance is unknown', () => {
        expect(build({ liquidCash: null })).toBeNull();
        expect(build({ liquidCash: Number.NaN })).toBeNull();
    });

    it('defaults to an 8-week horizon', () => {
        const model = build({});
        expect(model?.horizonDays).toBe(56);
        expect(model?.expectedSeries).toHaveLength(57);
    });
});

describe('buildForecastCardModel — spend rate and status', () => {
    it('spends the monthly budget daily and reports a confident runs-out', () => {
        const model = build({
            profile: { monthly_budget: 300 },
            liquidCash: 200,
        });
        // ~9.86/day → below zero around day 21.
        expect(model?.status).toBe('runs_out');
        expect(model?.zeroStart).not.toBeNull();
        expect(model?.zeroEnd).toEqual(model?.zeroStart);
        expect(model?.guaranteedSeries).toBeNull();
    });

    it('is ok when money outlasts the horizon', () => {
        const model = build({ profile: { monthly_budget: 100 }, liquidCash: 5000 });
        expect(model?.status).toBe('ok');
        expect(model?.zeroStart).toBeNull();
    });

    it('reports below_zero when already negative today', () => {
        const model = build({ liquidCash: -20 });
        expect(model?.status).toBe('below_zero');
        expect(model?.zeroStart).toEqual(new Date(2026, 7, 24));
    });

    it('with no budget the line only moves on scheduled events', () => {
        const model = build({
            liquidCash: 100,
            subscriptions: [
                { merchant: 'Netflix', amount: 15, cycle: 'monthly', billing_day: 1, next_billing_date: '2026-09-01' },
            ],
        });
        expect(model?.expectedSeries[1]).toBe(100);
        expect(model?.endExpected).toBeCloseTo(70); // Sep + Oct charges inside 56 days
    });
});

describe('buildForecastCardModel — payday income', () => {
    const salariedProfile = {
        monthly_budget: 600,
        monthly_income: 1200,
        pay_frequency: 'monthly',
        pay_day: 28,
    };

    it('manual-wallet paydays are confirmed — single track', () => {
        const model = build({
            profile: salariedProfile,
            liquidCash: 100,
            includePaydayIncome: true,
            hasLinkedAccounts: false,
        });
        expect(model?.guaranteedSeries).toBeNull();
        // Payday on the 28th rescues the balance before ~19.7/day drains it.
        expect(model?.status).toBe('ok');
    });

    it('linked-account paydays are expected — tracks split into a zone', () => {
        const model = build({
            profile: salariedProfile,
            liquidCash: 100,
            includePaydayIncome: true,
            hasLinkedAccounts: true,
        });
        expect(model?.guaranteedSeries).not.toBeNull();
        expect(model?.status).toBe('zone');
        expect(model?.zeroStart).not.toBeNull();
    });

    it('includePaydayIncome false leaves income out entirely', () => {
        const model = build({
            profile: salariedProfile,
            liquidCash: 100,
            includePaydayIncome: false,
        });
        expect(model?.guaranteedSeries).toBeNull();
        expect(model?.status).toBe('runs_out');
    });
});

describe('buildForecastCardModel — student framing', () => {
    it('frames loan-funded students around the next instalment', () => {
        const model = build({
            profile: { income_mode: 'student', monthly_budget: 300 },
            liquidCash: 640,
            includePaydayIncome: true, // student mode must override this
        });
        expect(model?.student).not.toBeNull();
        expect(model?.student?.instalmentDate).toEqual(new Date(2026, 8, 25));
        expect(model?.student?.term).toBe('autumn');
        // 24 Aug → 25 Sep = 32 days, padded horizon.
        expect(model?.horizonDays).toBe(46);
        expect(model?.student?.days).toBe(32);
        // No payday income injected for students.
        expect(model?.guaranteedSeries).toBeNull();
    });

    it('deducts committed bills before the instalment from the weekly figure', () => {
        const model = build({
            profile: { income_mode: 'student' },
            liquidCash: 640,
            subscriptions: [
                { merchant: 'Phone', amount: 20, cycle: 'monthly', billing_day: 1, next_billing_date: '2026-09-01' },
            ],
            obligations: [
                { name: 'Halls rent', total_amount: 300, frequency: 'monthly', next_due_date: '2026-09-10' },
            ],
        });
        // Spendable = 640 − 20 − 300 = 320 across 32 days → £70/week.
        expect(model?.student?.spendable).toBe(320);
        expect(model?.student?.perWeek).toBeCloseTo(70);
    });

    it('non-students get no student framing', () => {
        expect(build({ profile: { income_mode: 'salary' } })?.student).toBeNull();
    });
});

describe('buildForecastCardModel — upcoming hits', () => {
    it('lists scheduled events in date order, capped at 4', () => {
        const model = build({
            liquidCash: 5000,
            subscriptions: [
                { merchant: 'A', amount: 5, cycle: 'weekly', billing_day: 1, next_billing_date: '2026-08-26' },
            ],
            obligations: [
                { name: 'Rent', total_amount: 800, frequency: 'monthly', next_due_date: '2026-08-30' },
            ],
        });
        expect(model?.upcoming).toHaveLength(4);
        expect(model?.upcoming[0].label).toBe('A');
        expect(model?.upcoming[0].date).toEqual(new Date(2026, 7, 26));
        expect(model?.upcoming.map((u) => u.amount < 0).every(Boolean)).toBe(true);
    });
});
