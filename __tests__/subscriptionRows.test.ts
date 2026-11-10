/**
 * __tests__/subscriptionRows.test.ts
 *
 * Coverage for lib/subscriptionRows.ts — the display maths behind the
 * Subscriptions list on the calendar screen.
 *
 * The countdown ("2d", "Due today"), the urgency threshold that colours it, and
 * the currency rule for store-billed rows are all things a user reads as fact,
 * so they are pinned here rather than left to the component.
 */

// subscriptionRows reaches paydayLogic for date parsing, which imports
// expo-calendar and blows up loading expo-modules-core under jest.
jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(),
    getCalendarsAsync: jest.fn(),
    getEventsAsync: jest.fn(),
    EntityTypes: { EVENT: 'event' },
}));

import { STASH_PRO_NAME } from '../lib/proFeatures';
import type { Subscription } from '../lib/subscriptionDetector';
import { buildSubscriptionRows, URGENT_DAYS } from '../lib/subscriptionRows';

function sub(over: Partial<Subscription> & { id: string }): Subscription {
    return {
        user_id: 'u1',
        merchant: 'NETFLIX.COM',
        amount: 16,
        category: 'Entertainment',
        billing_day: 22,
        cycle: 'monthly',
        next_billing_date: '2026-07-22',
        is_active: true,
        created_at: '2026-01-01T00:00:00Z',
        ...over,
    } as Subscription;
}

const NOW = new Date(2026, 6, 20); // Monday 20 July 2026

describe('buildSubscriptionRows', () => {
    it('counts down the days to the next bill', () => {
        const [row] = buildSubscriptionRows([sub({ id: 'a', next_billing_date: '2026-07-22' })], 'GBP', NOW);
        expect(row.daysLabel).toBe('{count} days');
        expect(row.daysLeft).toBe(2);
    });

    it('says "Tomorrow" for one day, never Intl\'s "1 day" / Hermes\'s "2 day"', () => {
        const [row] = buildSubscriptionRows([sub({ id: 'a', next_billing_date: '2026-07-21' })], 'GBP', NOW, 'en');
        expect(row.daysLabel).toBe('Tomorrow');
        expect(row.daysLeft).toBe(1);
        const [later] = buildSubscriptionRows([sub({ id: 'b', next_billing_date: '2026-07-30' })], 'GBP', NOW, 'de');
        expect(later.daysLabel).toBe('{count} days');
        expect(later.daysLeft).toBe(10);
    });

    it('counts calendar days across the October clock change', () => {
        // 25 Oct 2026 is 25 hours long in the UK. From 00:30 that day to a bill on the 26th is
        // 24.5 hours, which ms / day rounds up to 2; it is 1 calendar day ("Tomorrow").
        const tz = process.env.TZ;
        process.env.TZ = 'Europe/London';
        try {
            // Guard: the clock really changes in this zone (jest otherwise runs in UTC).
            expect(new Date(2026, 9, 24).getTimezoneOffset()).not.toBe(new Date(2026, 9, 26).getTimezoneOffset());
            const justAfterMidnight = new Date(2026, 9, 25, 0, 30);
            const [row] = buildSubscriptionRows([sub({ id: 'a', next_billing_date: '2026-10-26' })], 'GBP', justAfterMidnight);
            expect(row.daysLeft).toBe(1);
            expect(row.daysLabel).toBe('Tomorrow');
        } finally {
            process.env.TZ = tz;
        }
    });

    it('says "Due today" on the billing day and for anything overdue', () => {
        const [today] = buildSubscriptionRows([sub({ id: 'a', next_billing_date: '2026-07-20' })], 'GBP', NOW);
        const [past] = buildSubscriptionRows([sub({ id: 'b', next_billing_date: '2026-07-18' })], 'GBP', NOW);

        expect(today.daysLabel).toBe('Due today');
        expect(past.daysLabel).toBe('Due today');
    });

    it('flags a bill as urgent only inside the threshold', () => {
        const at = new Date(NOW.getTime() + URGENT_DAYS * 24 * 60 * 60 * 1000);
        const beyond = new Date(NOW.getTime() + (URGENT_DAYS + 1) * 24 * 60 * 60 * 1000);
        const iso = (d: Date) =>
            `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

        const [onThreshold] = buildSubscriptionRows([sub({ id: 'a', next_billing_date: iso(at) })], 'GBP', NOW);
        const [outside] = buildSubscriptionRows([sub({ id: 'b', next_billing_date: iso(beyond) })], 'GBP', NOW);

        expect(onThreshold.urgent).toBe(true);
        expect(outside.urgent).toBe(false);
    });

    it('maps each billing cycle to its suffix', () => {
        const rows = buildSubscriptionRows(
            [
                sub({ id: 'w', cycle: 'weekly' }),
                sub({ id: 'b', cycle: 'biweekly' }),
                sub({ id: 'm', cycle: 'monthly' }),
                sub({ id: 'y', cycle: 'yearly' }),
            ],
            'GBP',
            NOW,
        );

        const suffix = (id: string) => rows.find((r) => r.id === id)?.cycleSuffix;
        expect(suffix('w')).toBe('/wk');
        expect(suffix('b')).toBe('/2wk');
        expect(suffix('m')).toBe('/mo');
        expect(suffix('y')).toBe('/yr');
    });

    it("keeps a store-billed row's own currency and falls back otherwise", () => {
        // Relabelling a $6.99 App Store charge as £6.99 would misstate the price.
        const rows = buildSubscriptionRows(
            [
                sub({ id: 'store', currency_code: 'USD' }),
                sub({ id: 'tracked', currency_code: null }),
            ],
            'GBP',
            NOW,
        );

        expect(rows.find((r) => r.id === 'store')?.currency).toBe('USD');
        expect(rows.find((r) => r.id === 'tracked')?.currency).toBe('GBP');
    });

    it("badges the user's own Stash Pro plan and nothing else", () => {
        const rows = buildSubscriptionRows(
            [sub({ id: 'pro', merchant: STASH_PRO_NAME }), sub({ id: 'other', merchant: 'SPOTIFY PREM' })],
            'GBP',
            NOW,
        );

        expect(rows.find((r) => r.id === 'pro')?.isPro).toBe(true);
        expect(rows.find((r) => r.id === 'other')?.isPro).toBe(false);
    });

    it('orders by the soonest bill', () => {
        const rows = buildSubscriptionRows(
            [
                sub({ id: 'late', next_billing_date: '2026-08-13' }),
                sub({ id: 'soon', next_billing_date: '2026-07-21' }),
                sub({ id: 'mid', next_billing_date: '2026-08-03' }),
            ],
            'GBP',
            NOW,
        );

        expect(rows.map((r) => r.id)).toEqual(['soon', 'mid', 'late']);
    });

    it('keeps undated rows, sorted last, with no countdown', () => {
        const rows = buildSubscriptionRows(
            [
                sub({ id: 'undated', next_billing_date: null as never, billing_day: 9 }),
                sub({ id: 'dated', next_billing_date: '2026-07-22' }),
            ],
            'GBP',
            NOW,
        );

        expect(rows.map((r) => r.id)).toEqual(['dated', 'undated']);

        const undated = rows.find((r) => r.id === 'undated')!;
        expect(undated.daysLabel).toBeNull();
        expect(undated.urgent).toBe(false);
        expect(undated.dateLabel).toBe('Day 9');
    });

    it('formats the billing date for display', () => {
        const [row] = buildSubscriptionRows([sub({ id: 'a', next_billing_date: '2026-08-03' })], 'GBP', NOW);
        expect(row.dateLabel).toBe('Aug 3');
    });

    it('carries the paying account name when the subscription was imported from a statement', () => {
        const [named] = buildSubscriptionRows(
            [sub({ id: 'a', source_account_name: 'Monzo' })],
            'GBP',
            NOW,
        );
        const [blank] = buildSubscriptionRows([sub({ id: 'b' })], 'GBP', NOW);

        expect(named.accountName).toBe('Monzo');
        expect(blank.accountName).toBeNull();
    });
});
