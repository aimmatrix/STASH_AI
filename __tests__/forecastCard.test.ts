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

describe('buildForecastCardModel — bills come out of the budget, not on top of it', () => {
    it('subtracts the monthly-ized subscription total from the daily rate (no double count)', () => {
        const model = build({
            profile: { monthly_budget: 300 },
            liquidCash: 500,
            subscriptions: [
                { merchant: 'Phone', amount: 65, cycle: 'monthly', billing_day: 1, next_billing_date: '2026-09-01' },
            ],
        });
        // Daily rate uses the discretionary £235, while the £65 still lands on 1 Sep.
        expect(model?.expectedSeries[1]).toBeCloseTo(500 - 235 / 30.437, 5);
        const billingDay = model?.upcoming.find((u) => u.label === 'Phone');
        expect(billingDay?.amount).toBe(-65);
    });

    it('never goes below a zero daily rate when subscriptions exceed the budget', () => {
        const model = build({
            profile: { monthly_budget: 50 },
            liquidCash: 500,
            subscriptions: [
                { merchant: 'Rent-ish', amount: 400, cycle: 'monthly', billing_day: 1, next_billing_date: '2026-09-01' },
            ],
        });
        expect(model?.expectedSeries[1]).toBe(500);
    });
});

describe('buildForecastCardModel — payday income', () => {
    const salariedProfile = {
        monthly_budget: 600,
        monthly_income: 1200,
        pay_frequency: 'monthly',
        pay_day: 28,
    };

    it('manual-wallet paydays are predictions too — receipt of income is not guaranteed', () => {
        const model = build({
            profile: salariedProfile,
            liquidCash: 100,
            includePaydayIncome: true,
            hasLinkedAccounts: false,
        });
        expect(model?.guaranteedSeries).not.toBeNull();
        // Payday on the 28th rescues the balance before ~19.7/day drains it.
        expect(model?.status).toBe('zone');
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

    // With no budget the daily rate is 0, so payday jumps are the ONLY movement
    // in expectedSeries — day indices where the series rises are paydays.
    const paydayJumps = (series: number[]) => {
        const jumps: { day: number; amount: number }[] = [];
        for (let i = 1; i < series.length; i += 1) {
            if (series[i] > series[i - 1]) jumps.push({ day: i, amount: series[i] - series[i - 1] });
        }
        return jumps;
    };

    it('weekly earners with an anchor get every weekly payday across the horizon', () => {
        const model = build({
            profile: { pay_frequency: 'weekly', next_payday: '2026-08-25', monthly_income: 1040 },
            liquidCash: 100,
            includePaydayIncome: true,
        });
        const jumps = paydayJumps(model!.expectedSeries);
        // 25 Aug then every 7 days through the 56-day horizon (ends 19 Oct).
        expect(jumps).toHaveLength(8);
        expect(jumps[0].amount).toBeCloseTo(1040 / 4.333, 2);
    });

    it('never emits the same salary twice when a configured payday and its working-day shift collide', () => {
        const model = build({
            profile: {
                pay_day: 29,
                next_payday: '2026-08-29', // a Saturday
                working_days_only: true,
                pay_frequency: 'monthly',
                monthly_income: 1000,
            },
            liquidCash: 100,
            includePaydayIncome: true,
        });
        const jumps = paydayJumps(model!.expectedSeries);
        expect(jumps.length).toBe(2); // Aug + Sep inside 56 days — never 3
        for (let i = 1; i < jumps.length; i += 1) {
            expect(jumps[i].day - jumps[i - 1].day).toBeGreaterThanOrEqual(14);
        }
    });

    it('uses the monthly-normalized amount when a weekly earner has no anchor (monthly fallback cadence)', () => {
        const model = build({
            profile: { pay_frequency: 'weekly', monthly_income: 1300 },
            liquidCash: 100,
            includePaydayIncome: true,
        });
        const jumps = paydayJumps(model!.expectedSeries);
        expect(jumps.length).toBeGreaterThan(0);
        // Dates fall back to a monthly schedule, so the amount must be the
        // monthly figure — not the per-week £300 injected once a month.
        expect(jumps[0].amount).toBeCloseTo(1300, 5);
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
    const buildStudent = (overrides: Partial<ForecastCardInputs>) => build({ plannedCashflows: [{ id: 'funding', label: 'Maintenance', direction: 'income', source: 'student_finance', amount: null, currency_code: 'GBP', due_date: '2026-09-25', status: 'planned' }], ...overrides });
    it('frames loan-funded students around the next instalment', () => {
        const model = buildStudent({
            profile: { income_mode: 'student', monthly_budget: 300 },
            liquidCash: 640,
            includePaydayIncome: true, // student mode must override this
        });
        expect(model?.student).not.toBeNull();
        expect(model?.student?.instalmentDate).toEqual(new Date(2026, 8, 25));
        expect(model?.student?.term).toBe('custom');
        // 24 Aug → 25 Sep = 32 days, padded horizon.
        expect(model?.horizonDays).toBe(46);
        expect(model?.student?.days).toBe(32);
        // No payday income injected for students.
        expect(model?.guaranteedSeries).toBeNull();
    });

    it('deducts committed bills before the instalment from the weekly figure', () => {
        const model = buildStudent({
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
        expect(buildStudent({ profile: { income_mode: 'salary' } })?.student).toBeNull();
    });

    // deriveIncomeMode gives `job` precedence over `student_loan`, so a student
    // with a part-time job is stored as mode 'salary'. Most students work, so
    // the framing must key off the raw tag too — the calendar's Runway and
    // rent-retiming strips already do, and this keeps the card consistent.
    it('frames a working student (mode salary + student_loan tag)', () => {
        const model = buildStudent({
            profile: { income_mode: 'salary', income_sources: ['job', 'student_loan'] },
            liquidCash: 640,
        });
        expect(model?.student).not.toBeNull();
        expect(model?.student?.instalmentDate).toEqual(new Date(2026, 8, 25));
    });

    it('still frames a student whose tag is present but mode is unset', () => {
        expect(
            buildStudent({ profile: { income_mode: 'unset', income_sources: ['student_loan'] } })?.student,
        ).not.toBeNull();
    });

    it('a salaried user with no loan tag is untouched', () => {
        expect(
            buildStudent({ profile: { income_mode: 'salary', income_sources: ['job', 'side_hustle'] } })?.student,
        ).toBeNull();
    });

    it('ignores junk income_sources shapes', () => {
        expect(buildStudent({ profile: { income_mode: 'salary', income_sources: 'student_loan' } })?.student).toBeNull();
        expect(buildStudent({ profile: { income_mode: 'salary', income_sources: null } })?.student).toBeNull();
    });

    it('covers the full span to a far instalment — committed bills beyond 120 days still count', () => {
        // Explicit 25 Sep instalment is 147 days away; horizon 161.
        const model = buildForecastCardModel({
            profile: { income_mode: 'student' },
            plannedCashflows: [{ id: 'autumn', label: 'Funding', direction: 'income', source: 'student_finance', amount: null, currency_code: 'GBP', due_date: '2026-09-25', status: 'planned' }],
            liquidCash: 3640,
            subscriptions: null,
            obligations: [
                { name: 'Rent', total_amount: 600, frequency: 'monthly', next_due_date: '2026-05-10' },
            ],
            hasLinkedAccounts: false,
            includePaydayIncome: false,
            homeCurrency: 'GBP',
            now: new Date(2026, 4, 1, 9, 0),
        });
        expect(model?.horizonDays).toBe(161);
        expect(model?.expectedSeries).toHaveLength(162);
        // Five rents (May..Sep 10) land before 25 Sep — all must be committed.
        expect(model?.student?.spendable).toBe(3640 - 5 * 600);
        expect(model?.student?.days).toBe(147);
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

it('does not count a manually planned wage and the profile payday twice', () => {
    const model = build({
        profile: { monthly_income: 1200, pay_frequency: 'monthly', pay_day: 28 },
        includePaydayIncome: true,
        plannedCashflows: [{ id: 'wages', label: 'August pay', direction: 'income', source: 'wages', amount: 1100, currency_code: 'GBP', due_date: '2026-08-28', status: 'planned' }],
    });
    expect(model!.expectedSeries[4] - model!.expectedSeries[3]).toBe(1100);
    expect(model!.guaranteedSeries![4]).toBe(500);
});
it('keeps unrelated income alongside a profile payday on the same date', () => {
    const model = build({
        profile: { monthly_income: 1200, pay_frequency: 'monthly', pay_day: 28 },
        includePaydayIncome: true,
        plannedCashflows: [{ id: 'gift', label: 'Family', direction: 'income', source: 'family', amount: 100, currency_code: 'GBP', due_date: '2026-08-28', status: 'planned' }],
    });
    expect(model!.expectedSeries[4] - model!.expectedSeries[3]).toBe(1300);
});
it('does not lower projected spending for a subscription with an unusable billing date', () => {
    const model = build({ profile: { monthly_budget: 300 }, subscriptions: [{ amount: 100, next_billing_date: 'invalid' }] });
    expect(model!.expectedSeries[1]).toBeCloseTo(500 - 300 / 30.437);
});

it('does not charge budgeted recurring obligations twice', () => {
    const model = build({ profile: { monthly_budget: 300 }, obligations: [{ name: 'Rent', total_amount: 150, frequency: 'monthly', next_due_date: '2026-09-01' }] });
    expect(model!.expectedSeries[1]).toBeCloseTo(500 - 150 / 30.437);
    expect(model!.upcoming.find(hit => hit.label === 'Rent')?.amount).toBe(-150);
});
