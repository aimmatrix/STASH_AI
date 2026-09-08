import { reserveBills, type BillSchedule } from '../lib/billReserves';
import { deriveBalanceForecast } from '../lib/balanceForecast';
import { computeRunwayState } from '../lib/runway';

const now = new Date(2026, 8, 8, 12);
const end = new Date(2026, 9, 8);
const empty: BillSchedule = { subscriptions: [], obligations: [], planned: [] };

test('overdue subscription preserves its outstanding charge and original next-cycle anchor', () => {
    const schedule = { ...empty, subscriptions: [{ amount: 50, cycle: 'monthly', next_billing_date: '2026-09-01', billing_day: 1 }] };
    expect(reserveBills(schedule, 'GBP', end, now).reserved).toBe(100);
    expect(reserveBills(schedule, 'GBP', new Date(2026, 8, 30), now).reserved).toBe(50);
    expect(reserveBills(schedule, 'GBP', new Date(2026, 8, 7), now).reserved).toBe(0);
});

test('overdue recurring obligations remain reserved without moving the recurrence', () => {
    const schedule = { ...empty, obligations: [{ total_amount: 80, frequency: 'monthly', next_due_date: '2026-09-01' }] };
    expect(reserveBills(schedule, 'GBP', end, now).reserved).toBe(160);
});

test('overdue foreign, sample and inactive bills do not reserve home money', () => {
    const schedule = { ...empty, subscriptions: [
        { amount: 50, next_billing_date: '2026-09-01', currency_code: 'USD' },
        { amount: 50, next_billing_date: '2026-09-01', is_sample: true },
        { amount: 50, next_billing_date: '2026-09-01', is_active: false },
    ] };
    expect(reserveBills(schedule, 'GBP', end, now).reserved).toBe(0);
});

test('auto-billed rent affects the wallet once and leaves everyday allowance intact', () => {
    const tx = { id: 'rent', merchant: 'Rent', amount: -200, category: 'Housing', description: 'Rent – auto-billed subscription', created_at: new Date(2026, 8, 8, 10) };
    const reserve = reserveBills(empty, 'GBP', end, now, [tx]);
    expect(reserve.paidToday).toBe(200);
    const state = computeRunwayState({ runway: { id: 'r', starting_amount: 510, currency: 'GBP', start_date: '2026-09-08', end_date: '2026-10-08', status: 'active' }, transactions: [tx], now, billReserve: reserve });
    expect(state.remaining).toBe(310);
    expect(state.todaySafeToSpend).toBe(10);
});

test('a general subscription-category purchase is not mistaken for an auto-bill', () => {
    const tx = { id: 'x', merchant: 'Rent', amount: -200, category: 'Subscriptions', created_at: now };
    expect(reserveBills(empty, 'GBP', end, now, [tx]).paidToday).toBe(0);
});

test('reserves keep three-decimal currency precision', () => {
    expect(reserveBills({ ...empty, obligations: [{ total_amount: 1.234, frequency: 'once', next_due_date: '2026-09-09' }] }, 'OMR', end, now).reserved).toBe(1.234);
});

test('floating point residue does not claim the money ran out before funding', () => {
    const result = deriveBalanceForecast({ startingBalance: 0.3, dailySpendRate: 0.1, now, horizonDays: 3 });
    expect(result.zeroGuaranteed?.dayIndex).toBe(4);
    expect(result.points[3].guaranteed).toBe(0);
    expect(deriveBalanceForecast({ startingBalance: 0.299, dailySpendRate: 0.1, now, horizonDays: 3 }).zeroGuaranteed?.dayIndex).toBe(3);
});

test('an overdue BNPL charge consumes one remaining instalment rather than adding an extra', () => {
    const schedule = { ...empty, subscriptions: [{ amount: 50, cycle: 'weekly', next_billing_date: '2026-09-01', is_bnpl: true, bnpl_installment_count: 3, bnpl_installments_paid: 1 }] };
    expect(reserveBills(schedule, 'GBP', end, now).reserved).toBe(100);
});
