/**
 * __tests__/commitmentInventory.test.ts
 *
 * Review 2026-10-28, finding 4: both safe-to-spend paths reserve from ONE
 * reconciled inventory (lib/commitmentInventory.ts). These pin the two ways that
 * can go wrong:
 *   - double counting: a bill held in two tables (a recurring_payments companion
 *     of a subscription, a BNPL badge row, a bill typed in twice, a pot-funded
 *     bill whose money already left the wallet) must be reserved once;
 *   - omission: a bill held only in a table one path used to skip must reach
 *     that path's reserve.
 * Plus parity: the plan path's subscription walk equals the engine's.
 */

jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(),
    getCalendarsAsync: jest.fn(),
    getEventsAsync: jest.fn(),
    EntityTypes: { EVENT: 'event' },
}));

import {
    commitmentOccurrences,
    normalizeCadence,
    reconcileCommitments,
    subscriptionCommitments,
    type CommitmentSources,
    type InventorySubscriptionRow,
} from '../lib/commitmentInventory';
import { deriveSafeToSpend } from '../lib/safeToSpend';
import type { PlannedCashflow } from '../lib/plannedCashflows';

// 22 October 2026, local noon.
const NOW = new Date(2026, 9, 22, 12, 0, 0);
const day = (y: number, m: number, d: number) => new Date(y, m - 1, d);
const FROM = day(2026, 10, 22);
const UNTIL = day(2026, 11, 22); // exclusive

const empty = (over: Partial<CommitmentSources> = {}): CommitmentSources => ({
    recurring: [], obligations: [], pots: [], planned: [], ...over,
});

const sub = (over: Partial<InventorySubscriptionRow> = {}): InventorySubscriptionRow => ({
    id: 's1', name: 'Netflix', merchant: 'Netflix', amount: 10.99, cycle: 'monthly',
    billing_day: 25, next_billing_date: '2026-10-25', is_active: true, is_sample: false,
    currency_code: null, is_bnpl: false, ...over,
});

const planned = (over: Partial<PlannedCashflow> = {}): PlannedCashflow => ({
    id: 'p1', label: 'Rent', direction: 'expense', source: 'rent', amount: 500,
    currency_code: 'GBP', due_date: '2026-10-30', status: 'planned', ...over,
});

/** Everything the plan path reserves in the window: subscriptions + inventory. */
function planReserve(sources: CommitmentSources, subs: InventorySubscriptionRow[]) {
    const inv = reconcileCommitments(sources, subs, { homeCurrency: 'GBP', now: NOW });
    const occ = commitmentOccurrences(
        [...subscriptionCommitments(subs, 'GBP').commitments, ...inv.commitments], inv.funding, FROM, UNTIL);
    return { inv, occ, total: Math.round(occ.reduce((s, o) => s + o.amount, 0) * 100) / 100 };
}

describe('double counting: a bill held in two tables is reserved once', () => {
    it('a bank-import recurring_payments companion of a subscription is not reserved again', () => {
        const { inv, occ, total } = planReserve(empty({
            recurring: [{ id: 'r1', name: 'Netflix', amount: 10.99, frequency: 'monthly', next_due_date: '2026-10-25', source: 'ai_detected' }],
        }), [sub()]);
        expect(inv.commitments).toHaveLength(0);
        expect(inv.excluded).toEqual([{ id: 'recurring_payment:r1', reason: 'subscription_companion' }]);
        expect(occ).toHaveLength(1);
        expect(total).toBe(10.99);
    });

    it('the Stash Pro companion row is the Pro subscription, not a second bill', () => {
        const { total } = planReserve(empty({
            recurring: [{ id: 'r1', name: 'Stash AI Pro', amount: 3.99, frequency: 'monthly', next_due_date: '2026-11-01', source: 'stash_pro' }],
        }), [sub({ name: 'Stash AI Pro', merchant: 'Stash AI Pro', amount: 3.99, billing_day: 1, next_billing_date: '2026-11-01' })]);
        expect(total).toBe(3.99);
    });

    it('a finite BNPL plan reserves only its remaining installments, never its open-ended badge row', () => {
        // Weekly £25, 4 installments, 3 paid: one left — though the window holds 5 weeks.
        const { occ, total } = planReserve(empty({
            recurring: [{ id: 'r1', name: 'Klarna Shoes', amount: 25, frequency: 'weekly', next_due_date: '2026-10-24', source: 'manual', is_bnpl: true }],
        }), [sub({ name: 'Klarna Shoes', merchant: 'Klarna Shoes', amount: 25, cycle: 'weekly', next_billing_date: '2026-10-24',
            is_bnpl: true, bnpl_installment_count: 4, bnpl_installments_paid: 3 })]);
        expect(occ).toHaveLength(1);
        expect(total).toBe(25);
    });

    it('a companion whose subscription was cancelled is not resurrected from the legacy table', () => {
        const { inv, total } = planReserve(empty({
            recurring: [{ id: 'r1', name: 'Spotify', amount: 11.99, frequency: 'monthly', next_due_date: '2026-06-03', source: 'ai_detected' }],
        }), [sub({ name: 'Spotify', merchant: 'Spotify', is_active: false })]);
        expect(inv.commitments).toHaveLength(0);
        expect(total).toBe(0);
    });

    it('a standalone legacy row with the same name as an active subscription is a proven shadow', () => {
        const { total } = planReserve(empty({
            recurring: [{ id: 'r1', name: '  netflix ', amount: 10.99, frequency: 'monthly', next_due_date: '2026-10-25', source: null }],
        }), [sub()]);
        expect(total).toBe(10.99);
    });

    it('an obligation typed in again for an existing subscription is dropped; a different bill of the same name is kept', () => {
        const same = planReserve(empty({
            obligations: [{ id: 'o1', name: 'Netflix', total_amount: 10.99, currency_code: 'GBP', frequency: 'monthly', next_due_date: '2026-10-25', is_active: true }],
        }), [sub()]);
        expect(same.inv.excluded).toEqual([{ id: 'obligation:o1', reason: 'duplicate_of_subscription' }]);
        expect(same.total).toBe(10.99);

        const different = planReserve(empty({
            obligations: [{ id: 'o1', name: 'Netflix', total_amount: 120, currency_code: 'GBP', frequency: 'yearly', next_due_date: '2026-11-10', is_active: true }],
        }), [sub()]);
        expect(different.total).toBe(130.99);
    });

    it('a planned one-off that IS the subscription charge (same amount, within 3 days) is dropped', () => {
        const dup = planReserve(empty({ planned: [planned({ label: 'Netflix', amount: 10.99, due_date: '2026-10-27' })] }), [sub()]);
        expect(dup.total).toBe(10.99);
        const apart = planReserve(empty({ planned: [planned({ label: 'Netflix', amount: 10.99, due_date: '2026-11-05' })] }), [sub()]);
        expect(apart.total).toBe(21.98);
    });

    it('a pot-funded bill reserves only what its pot does not already hold', () => {
        const ob = { id: 'o1', name: 'Car insurance', total_amount: 400, currency_code: 'GBP', frequency: 'yearly', next_due_date: '2026-11-15', is_active: true, associated_pot_id: 'pot1' };
        const part = planReserve(empty({ obligations: [ob], pots: [{ id: 'pot1', amount_locked: 300, currency_code: 'GBP' }] }), []);
        expect(part.occ).toEqual([expect.objectContaining({ amount: 100, funded: 300, due: '2026-11-15' })]);
        const full = planReserve(empty({ obligations: [ob], pots: [{ id: 'pot1', amount_locked: 500, currency_code: 'GBP' }] }), []);
        expect(full.total).toBe(0);
        // Convert rescales pot amounts and leaves their tag: the tag is not evidence.
        const staleTag = planReserve(empty({ obligations: [ob], pots: [{ id: 'pot1', amount_locked: 500, currency_code: 'EUR' }] }), []);
        expect(staleTag.total).toBe(0);
    });

    it('one pot shared by two bills is spent once, on the earliest occurrences first', () => {
        const { occ } = planReserve(empty({
            obligations: [
                { id: 'late', name: 'Water', total_amount: 60, currency_code: 'GBP', frequency: 'quarterly', next_due_date: '2026-11-20', is_active: true, associated_pot_id: 'pot1' },
                { id: 'early', name: 'Council tax', total_amount: 150, currency_code: 'GBP', frequency: 'monthly', next_due_date: '2026-11-01', is_active: true, associated_pot_id: 'pot1' },
            ],
            pots: [{ id: 'pot1', amount_locked: 180, currency_code: 'GBP' }],
        }), []);
        expect(occ).toEqual([expect.objectContaining({ name: 'Water', amount: 30, funded: 30 })]);
    });
});

describe('omission: every table reaches the reserve', () => {
    it('obligations, standalone legacy rows and planned expenses are all inventoried', () => {
        const { inv, total } = planReserve(empty({
            recurring: [{ id: 'r1', name: 'Gym', amount: 30, frequency: 'monthly', next_due_date: '2026-11-02', source: 'manual' }],
            obligations: [{ id: 'o1', name: 'Phone', total_amount: 20, currency_code: 'GBP', frequency: 'monthly', next_due_date: '2026-11-05', is_active: true }],
            planned: [planned()],
        }), []);
        expect(inv.commitments.map(c => c.source).sort()).toEqual(['obligation', 'planned_cashflow', 'recurring_payment']);
        expect(total).toBe(550);
    });

    it('the standard engine now reserves an obligation and a planned expense it used to skip', () => {
        const inventory = reconcileCommitments(empty({
            obligations: [{ id: 'o1', name: 'Phone', total_amount: 20, currency_code: 'GBP', frequency: 'monthly', next_due_date: '2026-10-28', is_active: true }],
            planned: [planned({ due_date: '2026-10-30', amount: 500 })],
        }), [], { homeCurrency: 'GBP', now: NOW });
        const base = {
            profile: { monthly_income: 2000, monthly_budget: 900, currency_code: 'GBP', pay_frequency: 'monthly', pay_day: 1,
                next_payday: '2026-11-01', working_days_only: false, stretch_horizon_days: 30, manual_wallet_balance: 2000 },
            transactions: [], totalLocked: 0, walletBalance: 2000, now: NOW, homeCurrency: 'GBP', subscriptions: [],
        } as const;
        const without = deriveSafeToSpend({ ...base } as any);
        const withInv = deriveSafeToSpend({ ...base, commitments: inventory } as any);
        expect(without.upcomingBillsReserve).toBe(0);
        expect(withInv.upcomingBillsReserve).toBe(520);
        expect(withInv.upcomingBills).toEqual([
            { name: 'Phone', amount: 20, due: '2026-10-28' },
            { name: 'Rent', amount: 500, due: '2026-10-30' },
        ]);
        expect(withInv.dailyAllowance).toBeLessThan(without.dailyAllowance);
    });

    it('a recorded or cancelled planned expense is no longer reserved; an unpaid overdue one is held today', () => {
        const { occ } = planReserve(empty({ planned: [
            planned({ id: 'paid', status: 'recorded', transaction_id: 't1' }),
            planned({ id: 'gone', status: 'cancelled' }),
            planned({ id: 'late', label: 'Deposit', amount: 80, due_date: '2026-10-15' }),
        ] }), []);
        expect(occ).toEqual([expect.objectContaining({ name: 'Deposit', amount: 80, due: '2026-10-22' })]);
    });
});

describe('cadence and walking', () => {
    it('an overdue bill stays held once on today (as the runway does), without piling up missed months', () => {
        const { occ } = planReserve(empty({
            obligations: [{ id: 'o1', name: 'Phone', total_amount: 20, currency_code: 'GBP', frequency: 'monthly', next_due_date: '2026-05-05', is_active: true }],
            recurring: [{ id: 'r1', name: 'Deposit', amount: 70, frequency: null, next_due_date: '2026-10-01', source: 'manual' }],
        }), []);
        expect(occ.map(o => `${o.name} ${o.due}`).sort()).toEqual(['Deposit 2026-10-22', 'Phone 2026-10-22', 'Phone 2026-11-05']);
    });

    it('a pot-funded overdue bill is netted on its held occurrence first', () => {
        const { occ } = planReserve(empty({
            obligations: [{ id: 'o1', name: 'Rent', total_amount: 500, currency_code: 'GBP', frequency: 'monthly', next_due_date: '2026-10-01', is_active: true, associated_pot_id: 'pot1' }],
            pots: [{ id: 'pot1', amount_locked: 500 }],
        }), []);
        expect(occ).toEqual([expect.objectContaining({ due: '2026-11-01', amount: 500 })]);
    });

    it('quarterly and semi-annual bills step 3 and 6 months, keeping their day', () => {
        const inv = reconcileCommitments(empty({ obligations: [
            { id: 'q', name: 'Water', total_amount: 60, currency_code: 'GBP', frequency: 'quarterly', next_due_date: '2026-01-31', is_active: true },
            { id: 'h', name: 'Boiler', total_amount: 90, currency_code: 'GBP', frequency: 'semi_annual', next_due_date: '2026-04-30', is_active: true },
        ] }), [], { homeCurrency: 'GBP', now: NOW });
        const occ = commitmentOccurrences(inv.commitments, inv.funding, day(2026, 1, 1), day(2027, 1, 1));
        expect(occ.filter(o => o.name === 'Water').map(o => o.due)).toEqual(['2026-01-31', '2026-04-30', '2026-07-31', '2026-10-31']);
        expect(occ.filter(o => o.name === 'Boiler').map(o => o.due)).toEqual(['2026-04-30', '2026-10-30']);
    });

    it('normalises every frequency spelling; an unknown one is a single payment', () => {
        expect(normalizeCadence('Fortnightly', 'once')).toBe('biweekly');
        expect(normalizeCadence('annual', 'once')).toBe('yearly');
        expect(normalizeCadence('semi-annual', 'once')).toBe('semi_annual');
        expect(normalizeCadence('every so often', 'once')).toBe('once');
    });

    it('a tagged foreign legacy row is converted with a known rate and flagged without one', () => {
        const sources = empty({ recurring: [{ id: 'r1', name: 'Domain', amount: 10, currency_code: 'USD', frequency: 'yearly', next_due_date: '2026-11-01', source: 'manual' }] });
        const withRate = reconcileCommitments(sources, [], { homeCurrency: 'GBP', rates: new Map([['USD', 0.8]]), now: NOW });
        expect(withRate.commitments[0].amount).toBe(8);
        const noRate = reconcileCommitments(sources, [], { homeCurrency: 'GBP', now: NOW });
        expect(noRate.excluded).toEqual([{ id: 'recurring_payment:r1', reason: 'needs_exchange_rate' }]);
    });

    it('an obligation is read in the home currency whatever its tag (Convert rescales it and keeps the tag)', () => {
        // GBP → NGN with Convert: £100 became 200,000 still tagged GBP. Converting again would reserve ~400M.
        const inv = reconcileCommitments(empty({ obligations: [{ id: 'o1', name: 'Rent', total_amount: 200000, currency_code: 'GBP',
            frequency: 'monthly', next_due_date: '2026-11-01', is_active: true }] }), [], { homeCurrency: 'NGN', rates: new Map([['GBP', 2000]]), now: NOW });
        expect(inv.commitments[0].amount).toBe(200000);
    });
});

describe('parity: the plan path walks subscriptions exactly as the engine does', () => {
    const rows: InventorySubscriptionRow[] = [
        sub(),
        sub({ id: 's2', name: 'Gym', merchant: 'Gym', amount: 8, cycle: 'weekly', billing_day: null, next_billing_date: '2026-10-20' }),
        sub({ id: 's3', name: 'Klarna', merchant: 'Klarna', amount: 40, cycle: 'biweekly', next_billing_date: '2026-10-23',
            is_bnpl: true, bnpl_installment_count: 4, bnpl_installments_paid: 2 }),
        sub({ id: 's4', name: 'Domain', merchant: 'Domain', amount: 12, cycle: 'yearly', billing_day: 31, next_billing_date: '2025-10-31' }),
        sub({ id: 's5', name: 'Sample', merchant: 'Sample', amount: 99, is_sample: true }),
        sub({ id: 's6', name: 'Old', merchant: 'Old', amount: 5, is_active: false }),
    ];

    it('same occurrences, same amounts, same dates', () => {
        // Stretch mode reserves over [today, today + horizon): 31 days = FROM → UNTIL.
        const engine = deriveSafeToSpend({
            profile: { monthly_income: 0, monthly_budget: 0, currency_code: 'GBP', pay_frequency: 'irregular',
                next_payday: null, stretch_horizon_days: 31, manual_wallet_balance: 1000, income_mode: 'irregular' },
            transactions: [], totalLocked: 0, walletBalance: 1000, now: NOW, homeCurrency: 'GBP', subscriptions: rows,
        } as any);
        const plan = commitmentOccurrences(subscriptionCommitments(rows, 'GBP').commitments, {}, FROM, UNTIL)
            .map(o => ({ name: o.name, amount: o.amount, due: o.due }));
        const key = (b: { name: string; due: string }) => `${b.due} ${b.name}`;
        expect(engine.upcomingBills?.length).toBeGreaterThan(0);
        expect([...plan].sort((a, b) => key(a).localeCompare(key(b))))
            .toEqual([...(engine.upcomingBills ?? [])].sort((a, b) => key(a).localeCompare(key(b))));
    });
});

describe('one bill in two of the user\'s own tables (budget review 2026-10-30)', () => {
    it('an obligation typed in again as a standalone recurring row or a planned one-off is reserved once', () => {
        const { inv, total } = planReserve(empty({
            obligations: [{ id: 'o1', name: 'Rent', total_amount: 500, currency_code: 'GBP', frequency: 'monthly', next_due_date: '2026-10-30', is_active: true, associated_pot_id: null }],
            recurring: [{ id: 'r1', name: 'rent', amount: 500, frequency: 'monthly', next_due_date: '2026-10-30', source: 'manual' }],
            planned: [planned({ id: 'p1', label: 'Rent', amount: 500, due_date: '2026-10-31' })],
        }), []);
        expect(inv.commitments.map(c => c.id)).toEqual(['obligation:o1']);
        expect(inv.excluded).toEqual(expect.arrayContaining([
            { id: 'recurring_payment:r1', reason: 'duplicate_commitment' },
            { id: 'planned_cashflow:p1', reason: 'duplicate_commitment' },
        ]));
        expect(total).toBe(500);
    });

    it('a different amount under the same name is kept: not proven to be the same bill', () => {
        const { inv } = planReserve(empty({
            obligations: [{ id: 'o1', name: 'Rent', total_amount: 500, currency_code: 'GBP', frequency: 'monthly', next_due_date: '2026-10-30', is_active: true }],
            recurring: [{ id: 'r1', name: 'Rent', amount: 450, frequency: 'monthly', next_due_date: '2026-10-30', source: 'manual' }],
        }), []);
        expect(inv.commitments.map(c => c.id).sort()).toEqual(['obligation:o1', 'recurring_payment:r1']);
    });

    it('rounds converted bills and pot allocations in the home currency\'s minor unit (OMR: 3 decimals)', () => {
        const inv = reconcileCommitments(empty({
            recurring: [{ id: 'r1', name: 'Cloud', amount: 4.99, frequency: 'monthly', next_due_date: '2026-11-02', currency_code: 'GBP', source: 'manual' }],
            obligations: [{ id: 'o1', name: 'Water', total_amount: 12.345, currency_code: 'OMR', frequency: 'monthly', next_due_date: '2026-11-03', is_active: true, associated_pot_id: 'pot1' }],
            pots: [{ id: 'pot1', amount_locked: 2.001 }],
        }), [], { homeCurrency: 'OMR', rates: new Map([['GBP', 0.4937]]), now: NOW });
        expect(inv.commitments.find(c => c.id === 'recurring_payment:r1')?.amount).toBe(2.464); // 4.99 × 0.4937 = 2.463563
        const occ = commitmentOccurrences(inv.commitments, inv.funding, FROM, UNTIL, 'OMR');
        expect(occ.find(o => o.commitmentId === 'obligation:o1')).toMatchObject({ amount: 10.344, funded: 2.001 });
    });
});
