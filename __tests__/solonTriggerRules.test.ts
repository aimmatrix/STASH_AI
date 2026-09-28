/**
 * __tests__/solonTriggerRules.test.ts
 *
 * F6 — unit coverage for the pure `evaluateRules` export of lib/solonTrigger.ts
 * (the reactive 4-rule evaluator: amount, velocity, category_overrun, late_night).
 * Supabase and the notification service are mocked so importing the module
 * (which also exports the DB-backed evaluateTransactionForSolon) never touches
 * real I/O — evaluateRules itself is pure and takes no supabase/notification
 * dependency, but the module-level imports still need to resolve.
 */

jest.mock('../lib/supabase', () => ({
    supabase: {
        from: jest.fn(),
        rpc: jest.fn(),
        auth: { getUser: jest.fn() },
    },
}));

jest.mock('../lib/notificationService', () => ({
    scheduleSolonFlagNotification: jest.fn().mockResolvedValue(undefined),
}));

// lib/solon/loadSpendContext → lib/wallet → lib/offlineQueue pulls in
// AsyncStorage/NetInfo natives; mock the one export used so this pure-logic
// test file doesn't need to load them (mirrors __tests__/wallet.test.ts).
jest.mock('../lib/offlineQueue', () => ({
    enqueue: jest.fn().mockResolvedValue(undefined),
}));

// lib/solon/loadSpendContext also pulls in utils/payCycle → utils/paydayLogic
// → expo-calendar, which crashes expo-modules-core's NativeModulesProxy setup
// under jest (native-only proxy, no device). This test only needs the pure
// evaluateRules export, not loadSolonSpendContext itself — mock the nearest
// lib to sidestep the whole native chain.
jest.mock('../lib/solon/loadSpendContext', () => ({
    loadSolonSpendContext: jest.fn(),
}));

import { evaluateRules, type SolonEvalContext } from '../lib/solonTrigger';

function baseCtx(overrides: Partial<SolonEvalContext> = {}): SolonEvalContext {
    return {
        transactionId: 't1',
        amount: 10,
        category: 'Shopping',
        merchant: 'Test Store',
        // Local-time constructor (not a 'Z' UTC string) — the late-night rule
        // reads ctx.createdAt.getHours() in LOCAL time, so this must stay
        // deterministic across whatever timezone the test runner is in.
        createdAt: new Date(2026, 4, 10, 14, 0, 0), // 14:00 local — not late-night
        safeToSpendToday: 100,
        monthCategorySpend: 0,
        monthlyHistoricalCategoryAvg: 0,
        weekCategoryTxnCount: 0,
        ...overrides,
    };
}

describe('evaluateRules — amount rule severity mapping', () => {
    it('maps a 0.5 ratio to warn', () => {
        // 50/100 = 0.5 ratio; >= 0.3 fraction trips the rule, severity 0.45<=r<0.6 → warn.
        const r = evaluateRules(baseCtx({ amount: 50, safeToSpendToday: 100 }));
        expect(r).not.toBeNull();
        expect(r!.tripped).toContain('amount');
        expect(r!.topRule).toBe('amount');
        expect(r!.severity).toBe('warn');
    });

    it('maps a 0.7 ratio to critical', () => {
        const r = evaluateRules(baseCtx({ amount: 70, safeToSpendToday: 100 }));
        expect(r).not.toBeNull();
        expect(r!.topRule).toBe('amount');
        expect(r!.severity).toBe('critical');
    });

    it('maps a 0.35 ratio to caution', () => {
        const r = evaluateRules(baseCtx({ amount: 35, safeToSpendToday: 100 }));
        expect(r).not.toBeNull();
        expect(r!.topRule).toBe('amount');
        expect(r!.severity).toBe('caution');
    });
});

describe('evaluateRules — topRule priority', () => {
    it('amount beats late_night when both trip', () => {
        const r = evaluateRules(
            baseCtx({
                amount: 70,
                safeToSpendToday: 100,
                createdAt: new Date(2026, 4, 10, 23, 0, 0), // 23:00 local — late-night
                category: 'Shopping', // in LATE_NIGHT_CATEGORIES
            }),
        );
        expect(r).not.toBeNull();
        expect(r!.tripped).toEqual(expect.arrayContaining(['amount', 'late_night']));
        expect(r!.topRule).toBe('amount');
    });

    it('late_night alone trips with severity caution', () => {
        const r = evaluateRules(
            baseCtx({
                amount: 1, // far below the amount threshold
                safeToSpendToday: 1000,
                createdAt: new Date(2026, 4, 10, 23, 30, 0), // 23:30 local
                category: 'Entertainment',
            }),
        );
        expect(r).not.toBeNull();
        expect(r!.tripped).toEqual(['late_night']);
        expect(r!.topRule).toBe('late_night');
        expect(r!.severity).toBe('caution');
    });
});

describe('evaluateRules — velocity-only context', () => {
    it('topRule is velocity with severityForVelocity scale when only velocity trips', () => {
        const r = evaluateRules(
            baseCtx({
                amount: 1,
                safeToSpendToday: 1000,
                weekCategoryTxnCount: 3, // >= RULE_VELOCITY_24H_COUNT (3), < 4 → caution
            }),
        );
        expect(r).not.toBeNull();
        expect(r!.tripped).toEqual(['velocity']);
        expect(r!.topRule).toBe('velocity');
        expect(r!.severity).toBe('caution');
    });

    it('velocity severity escalates to warn at count 4 and critical at count 5+', () => {
        const warnResult = evaluateRules(
            baseCtx({ amount: 1, safeToSpendToday: 1000, weekCategoryTxnCount: 4 }),
        );
        expect(warnResult!.severity).toBe('warn');

        const criticalResult = evaluateRules(
            baseCtx({ amount: 1, safeToSpendToday: 1000, weekCategoryTxnCount: 5 }),
        );
        expect(criticalResult!.severity).toBe('critical');
    });
});

describe('evaluateRules — over-budget amount rule (past today\'s safe number)', () => {
    it('safeToSpendToday <= 0 with amount > 0 trips the amount rule with the over-budget reason', () => {
        const r = evaluateRules(baseCtx({ amount: 10, safeToSpendToday: 0 }));
        expect(r).not.toBeNull();
        expect(r!.tripped).toContain('amount');
        expect(r!.summaryReason.toLowerCase()).toContain("past today's safe number");
    });

    it('negative safeToSpendToday also trips the amount rule', () => {
        const r = evaluateRules(baseCtx({ amount: 10, safeToSpendToday: -20 }));
        expect(r).not.toBeNull();
        expect(r!.tripped).toContain('amount');
        expect(r!.summaryReason.toLowerCase()).toContain("past today's safe number");
    });
});

describe('evaluateRules — no rule trips', () => {
    it('returns null when nothing is above threshold', () => {
        const r = evaluateRules(baseCtx({ amount: 1, safeToSpendToday: 1000 }));
        expect(r).toBeNull();
    });
});

describe('shouldPushSolonFlag (launch review 2026-09-27: no "Heads up" push for free or new accounts)', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { shouldPushSolonFlag, SOLON_PUSH_MIN_ACTIVE_DAYS } = require('../lib/solonTrigger') as typeof import('../lib/solonTrigger');

    it('pushes only for an established Pro account', () => {
        expect(shouldPushSolonFlag({ isPro: true, established: true })).toBe(true);
        expect(shouldPushSolonFlag({ isPro: false, established: true })).toBe(false);
        expect(shouldPushSolonFlag({ isPro: true, established: false })).toBe(false);
        expect(shouldPushSolonFlag({ isPro: false, established: false })).toBe(false);
    });

    it('waits two weeks of active days, well past the five-day quiet period', () => {
        expect(SOLON_PUSH_MIN_ACTIVE_DAYS).toBe(14);
    });
});
