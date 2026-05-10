import {
    countSameCategoryOutflowsIn24hWindow,
    evaluatePreSpendRules,
    evaluateReactiveTxn,
    isSinglePurchaseOverSafeFraction,
    RULE_AMOUNT_FRACTION,
    RULE_VELOCITY_24H_COUNT,
} from '../lib/solon/impulseRules';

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
