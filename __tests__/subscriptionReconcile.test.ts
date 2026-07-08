// __tests__/subscriptionReconcile.test.ts
//
// Pure-logic tests for the scan → subscription reconcile decision layer.
// lib/subscriptionReconcile imports only lib/scanParsing (also pure), so no
// native-module mocking is needed.

jest.mock('../lib/supabase', () => ({ supabase: {} }));

import {
    billingDateMatches,
    classifyScannedSubscription,
    dayOfMonthFromISO,
    findMatchingSubscription,
    merchantsMatchReconcile,
    type ReconcileSubscription,
} from '../lib/subscriptionReconcile';
import {
    clampNextBillingDateToFuture,
    getNextCycleDate,
    shouldSkipAdvanceForCharge,
} from '../lib/subscriptionCycle';

function sub(partial: Partial<ReconcileSubscription> = {}): ReconcileSubscription {
    return {
        id: 'id',
        merchant: 'Netflix',
        amount: 9.99,
        billing_day: 9,
        cycle: 'monthly',
        next_billing_date: '2026-07-09T12:00:00.000Z',
        ...partial,
    };
}

describe('dayOfMonthFromISO', () => {
    it('returns the day of month, timezone-stable', () => {
        expect(dayOfMonthFromISO('2026-06-09')).toBe(9);
        expect(dayOfMonthFromISO('2026-06-30')).toBe(30);
        expect(dayOfMonthFromISO('2026-01-01')).toBe(1);
    });
});

describe('billingDateMatches', () => {
    it('monthly: matches within ±2 days of billing_day', () => {
        expect(billingDateMatches(sub({ cycle: 'monthly', billing_day: 9 }), '2026-06-09')).toBe(true);
        expect(billingDateMatches(sub({ cycle: 'monthly', billing_day: 9 }), '2026-06-11')).toBe(true);
        expect(billingDateMatches(sub({ cycle: 'monthly', billing_day: 9 }), '2026-06-20')).toBe(false);
    });

    it('monthly: wraps around the month boundary (1st ≈ 30th)', () => {
        expect(billingDateMatches(sub({ cycle: 'monthly', billing_day: 1 }), '2026-06-30')).toBe(true);
    });

    it('weekly: matches when the weekday lines up with next_billing_date', () => {
        // 2026-07-09 and 2026-06-25 are both Thursdays.
        expect(billingDateMatches(sub({ cycle: 'weekly', next_billing_date: '2026-07-09T12:00:00Z' }), '2026-06-25')).toBe(true);
        // 2026-06-22 is a Monday — three days off Thursday.
        expect(billingDateMatches(sub({ cycle: 'weekly', next_billing_date: '2026-07-09T12:00:00Z' }), '2026-06-22')).toBe(false);
    });

    it('treats an unusable anchor as matching (never nag on bad data)', () => {
        expect(billingDateMatches(sub({ cycle: 'weekly', next_billing_date: 'not-a-date' }), '2026-06-22')).toBe(true);
    });
});

describe('findMatchingSubscription', () => {
    const subs = [sub({ id: 's1', merchant: 'Netflix' }), sub({ id: 's2', merchant: 'Spotify' })];

    it('matches exactly, case/space-insensitive', () => {
        expect(findMatchingSubscription('  netflix ', subs)?.id).toBe('s1');
    });
    it('matches on containment either direction', () => {
        expect(findMatchingSubscription('Netflix.com', subs)?.id).toBe('s1');
    });
    it('returns null when nothing matches', () => {
        expect(findMatchingSubscription('Tesco', subs)).toBeNull();
    });
});

describe('merchantsMatchReconcile', () => {
    it('matches Netflix.com against Netflix', () => {
        expect(merchantsMatchReconcile('Netflix.com', 'Netflix')).toBe(true);
    });
});

describe('clampNextBillingDateToFuture', () => {
    const now = new Date('2026-07-01T15:00:00');

    it('clamps a 6-week-old monthly charge to a future billing date', () => {
        const charge = new Date('2026-05-20T12:00:00');
        const next = clampNextBillingDateToFuture(charge, 'monthly', 20, now);
        expect(next.getTime()).toBeGreaterThan(now.getTime());
        expect(next.getDate()).toBe(20);
    });

    it('clamps a 2-year-old yearly charge to a future billing date', () => {
        const charge = new Date('2024-06-15T12:00:00');
        const next = clampNextBillingDateToFuture(charge, 'yearly', 15, now);
        expect(next.getTime()).toBeGreaterThan(now.getTime());
        expect(next.getFullYear()).toBeGreaterThanOrEqual(2026);
    });
});

describe('shouldSkipAdvanceForCharge', () => {
    it('skips when next_billing_date already advanced past the charge cycle', () => {
        const tracked = sub({
            cycle: 'monthly',
            billing_day: 9,
            next_billing_date: '2026-08-09T12:00:00.000Z',
        });
        expect(shouldSkipAdvanceForCharge(tracked, '2026-06-09')).toBe(true);
    });

    it('allows advance when next_billing_date still equals the charge cycle', () => {
        const expected = getNextCycleDate(new Date('2026-06-09T12:00:00'), 'monthly', 9);
        const tracked = sub({
            cycle: 'monthly',
            billing_day: 9,
            next_billing_date: expected.toISOString(),
        });
        expect(shouldSkipAdvanceForCharge(tracked, '2026-06-09')).toBe(false);
    });
});

describe('classifyScannedSubscription', () => {
    const subs = [sub({ id: 's1', merchant: 'Netflix', billing_day: 9, cycle: 'monthly' })];

    it("returns 'add' when the merchant is not tracked", () => {
        expect(classifyScannedSubscription({ merchant: 'Disney+', dateISO: '2026-06-09' }, subs).action).toBe('add');
    });

    it("returns 'match' when tracked and the date lines up", () => {
        expect(classifyScannedSubscription({ merchant: 'Netflix', dateISO: '2026-06-09' }, subs).action).toBe('match');
    });

    it("returns 'mismatch' with the matched sub when tracked but the date is off", () => {
        const res = classifyScannedSubscription({ merchant: 'Netflix', dateISO: '2026-06-22' }, subs);
        expect(res.action).toBe('mismatch');
        expect(res.match?.id).toBe('s1');
    });
});
