import {
    countSameCategoryOutflowsIn24hWindow,
    evaluatePreSpendRules,
    evaluateReactiveTxn,
    isSinglePurchaseOverSafeFraction,
    RULE_AMOUNT_FRACTION,
    RULE_VELOCITY_24H_COUNT,
} from '../lib/solon/impulseRules';

describe('F6 — over-budget always trips the amount rule', () => {
    const now = new Date('2026-05-10T14:00:00.000Z');

    it('isSinglePurchaseOverSafeFraction returns true when safeToSpendToday is exactly 0', () => {
        expect(isSinglePurchaseOverSafeFraction(10, 0)).toBe(true);
    });

    it('isSinglePurchaseOverSafeFraction returns true when safeToSpendToday is negative', () => {
        expect(isSinglePurchaseOverSafeFraction(10, -5)).toBe(true);
    });

    it('evaluatePreSpendRules flags critical with an "already past" reason when safeToSpendToday <= 0', () => {
        const r = evaluatePreSpendRules(10, 'Shopping', {
            safeToSpendToday: 0,
            recentOutflows: [],
            now,
        });
        expect(r.shouldFlag).toBe(true);
        expect(r.severity).toBe('critical');
        expect(r.reason.toLowerCase()).toContain('already past');
    });

    it('evaluatePreSpendRules stays critical when safeToSpendToday is negative', () => {
        const r = evaluatePreSpendRules(10, 'Shopping', {
            safeToSpendToday: -5,
            recentOutflows: [],
            now,
        });
        expect(r.shouldFlag).toBe(true);
        expect(r.severity).toBe('critical');
        expect(r.reason.toLowerCase()).toContain('already past');
    });

    it('evaluateReactiveTxn hits amount_vs_safe with a critical, finite-free reason when safeToSpendThatDay <= 0', () => {
        const hits = evaluateReactiveTxn({
            transactionId: 't-over',
            absAmount: 10,
            category: 'Shopping',
            createdAt: now,
            safeToSpendThatDay: 0,
            windowOutflows: [],
        });
        const hit = hits.find((h) => h.ruleCode === 'amount_vs_safe');
        expect(hit).toBeDefined();
        expect(hit?.severity).toBe('critical');
        expect(hit?.reason).not.toMatch(/Infinity|NaN/);
        expect(hit?.reason.toLowerCase()).toContain('already gone');
    });
});

describe('Solon impulse rules', () => {
    const now = new Date('2026-05-10T14:00:00.000Z');

    it('flags 3+ same-category outflows inside 24h (reactive)', () => {
        const category = 'Shopping';
        const createdAt = now;
        const windowOutflows = [
            { createdAt: new Date('2026-05-10T10:00:00.000Z'), category, amount: -10 },
            { createdAt: new Date('2026-05-10T11:00:00.000Z'), category, amount: -15 },
            { createdAt: new Date('2026-05-10T13:00:00.000Z'), category, amount: -20 },
        ];
        const hits = evaluateReactiveTxn({
            transactionId: 't3',
            absAmount: 20,
            category,
            createdAt,
            safeToSpendThatDay: 100,
            windowOutflows,
        });
        const v = hits.find((h) => h.ruleCode === 'velocity_24h');
        expect(v).toBeDefined();
        expect(v?.ruleCode).toBe('velocity_24h');
    });

    it('does not flag velocity when same category is spaced beyond 24h', () => {
        const category = 'Food';
        const createdAt = now;
        const windowOutflows = [
            { createdAt: new Date('2026-05-08T10:00:00.000Z'), category, amount: -5 },
            { createdAt: new Date('2026-05-09T10:00:00.000Z'), category, amount: -5 },
            { createdAt: new Date('2026-05-10T10:00:00.000Z'), category, amount: -5 },
        ];
        const hits = evaluateReactiveTxn({
            transactionId: 't',
            absAmount: 5,
            category,
            createdAt,
            safeToSpendThatDay: 200,
            windowOutflows,
        });
        expect(hits.find((h) => h.ruleCode === 'velocity_24h')).toBeUndefined();
    });

    it('flags single purchase over 30% of safe-to-spend (pre-spend)', () => {
        const r = evaluatePreSpendRules(50, 'Shopping', {
            safeToSpendToday: 100,
            recentOutflows: [],
            now,
        });
        expect(r.shouldFlag).toBe(true);
        expect(r.reason).toMatch(/50%/);
        expect(r.severity).toBe('warn');
    });

    it('amount rule uses RULE_AMOUNT_FRACTION threshold', () => {
        expect(isSinglePurchaseOverSafeFraction(30, 100, RULE_AMOUNT_FRACTION)).toBe(false);
        expect(isSinglePurchaseOverSafeFraction(30.01, 100, RULE_AMOUNT_FRACTION)).toBe(true);
    });

    it('pre-spend velocity counts proposed spend as additional same-category tap', () => {
        const history = [
            { createdAt: new Date('2026-05-10T12:00:00.000Z'), category: 'Food', amount: -8 },
            { createdAt: new Date('2026-05-10T13:00:00.000Z'), category: 'Food', amount: -9 },
        ];
        const r = evaluatePreSpendRules(7, 'Food', { safeToSpendToday: 500, recentOutflows: history, now });
        expect(r.shouldFlag).toBe(true);
        expect(r.reason.toLowerCase()).toContain('3rd');
    });

    it('countSameCategoryOutflowsIn24hWindow uses (start, end] bounds', () => {
        const end = new Date('2026-05-10T15:00:00.000Z');
        const history = [
            { createdAt: new Date('2026-05-09T14:59:59.000Z'), category: 'A', amount: -1 },
            { createdAt: new Date('2026-05-09T15:00:01.000Z'), category: 'A', amount: -1 },
        ];
        const n = countSameCategoryOutflowsIn24hWindow('A', end, history);
        expect(n).toBe(1);
    });

    it('exports velocity threshold for docs parity', () => {
        expect(RULE_VELOCITY_24H_COUNT).toBe(3);
    });
});

describe('nearest HIGH event — a purchase weighed against a fixed date', () => {
    const now = new Date('2026-05-10T14:00:00.000Z');
    const event = { name: 'Reading Fest', daysAway: 24, perWeek: 15, remaining: 60 };

    it('flags a purchase worth half a week of the event, even inside safe-to-spend', () => {
        const r = evaluatePreSpendRules(20, 'Shopping', {
            safeToSpendToday: 400, // comfortable — the amount rule stays silent
            recentOutflows: [],
            now,
            nearestHighEvent: event,
        });

        expect(r.shouldFlag).toBe(true);
        expect(r.reason).toContain('Reading Fest');
        expect(r.reason).toContain('24 days');
        // An event alone is a nudge, not a klaxon.
        expect(r.severity).toBe('caution');
    });

    it('prices the purchase in weeks of the event', () => {
        const r = evaluatePreSpendRules(45, 'Shopping', {
            safeToSpendToday: 400,
            recentOutflows: [],
            now,
            nearestHighEvent: event,
        });
        expect(r.reason).toContain("3 weeks' saving");
    });

    it('stays quiet below half a week of saving', () => {
        const r = evaluatePreSpendRules(6, 'Coffee', {
            safeToSpendToday: 400,
            recentOutflows: [],
            now,
            nearestHighEvent: event,
        });
        expect(r.shouldFlag).toBe(false);
    });

    it('stays quiet for a funded event, a passed one, or one beyond the horizon', () => {
        const cases = [
            { ...event, remaining: 0, perWeek: 0 },
            { ...event, daysAway: -1 },
            { ...event, daysAway: 120 },
        ];
        cases.forEach((nearestHighEvent) => {
            const r = evaluatePreSpendRules(50, 'Shopping', {
                safeToSpendToday: 400,
                recentOutflows: [],
                now,
                nearestHighEvent,
            });
            expect(r.shouldFlag).toBe(false);
        });
    });

    it('does not soften a purchase that already trips the amount rule', () => {
        const r = evaluatePreSpendRules(80, 'Shopping', {
            safeToSpendToday: 100,
            recentOutflows: [],
            now,
            nearestHighEvent: event,
        });
        expect(r.severity).toBe('critical');
        expect(r.reason).toContain('Reading Fest');
    });

    it('changes nothing for callers that pass no event', () => {
        const r = evaluatePreSpendRules(20, 'Shopping', {
            safeToSpendToday: 400,
            recentOutflows: [],
            now,
        });
        expect(r.shouldFlag).toBe(false);
    });
});
