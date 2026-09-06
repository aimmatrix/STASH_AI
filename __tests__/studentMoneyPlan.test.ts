import { buildForecastCardModel } from '../lib/forecastCard';
import { reserveBills, type BillSchedule } from '../lib/billReserves';
import { computeRunwayState, findUnclaimedIncome, type RunwayRecord } from '../lib/runway';
import { nextFundingDate, planDate, plannedIncomeEvents, type PlannedCashflow } from '../lib/plannedCashflows';
import { computeStatementScore } from '../lib/statementScore';
import { buildScoreBreakdown } from '../lib/scoreBreakdown';
import { auditFromCategoryAverages } from '../lib/spendingAudit';

jest.mock('expo-calendar', () => ({ EntityTypes: { EVENT: 'event' } }));
const now = new Date(2026, 8, 5, 12);
const runway: RunwayRecord = { id: 'r', starting_amount: 3000, currency: 'GBP', start_date: '2026-09-05', end_date: '2026-12-13', status: 'active', topups: [] };
const rent: PlannedCashflow = { id: 'rent', label: 'Rent', direction: 'expense', source: 'rent', amount: 2000, due_date: '2026-09-10', currency_code: 'GBP', status: 'planned' };
const loan: PlannedCashflow = { ...rent, id: 'loan', label: 'Maintenance', direction: 'income', source: 'student_finance', amount: 3000, due_date: '2026-12-14' };
const schedule = (planned = [rent]): BillSchedule => ({ subscriptions: [], obligations: [], planned });

test('£3,000 across 100 days with £2,000 rent leaves £10/day, consistently with the calendar', () => {
    const reserve = reserveBills(schedule(), 'GBP', new Date(2026, 11, 13), now);
    const state = computeRunwayState({ runway, now, billReserve: reserve });
    expect(state.reservedForBills).toBe(2000);
    expect(state.dailyAllowance).toBe(10);
    const model = buildForecastCardModel({ profile: { income_mode: 'student' }, plannedCashflows: [rent, loan], liquidCash: 3000, hasLinkedAccounts: false, includePaydayIncome: false, homeCurrency: 'GBP', now });
    expect(model?.student?.perDay).toBe(state.dailyAllowance);
    expect(model?.student?.spendable).toBe(1000);
});

test('matching rent releases its reserve without deducting the payment twice today', () => {
    const transaction = { id: 'paid', amount: -2000, currency_code: 'GBP', created_at: new Date(2026, 8, 5, 10) };
    const bills = schedule([{ ...rent, status: 'recorded', transaction_id: 'paid' }]);
    const state = computeRunwayState({ runway, now, transactions: [transaction], billReserve: reserveBills(bills, 'GBP', new Date(2026, 11, 13), now, [transaction]) });
    expect(state.remaining).toBe(1000);
    expect(state.reservedForBills).toBe(0);
    expect(state.todaySafeToSpend).toBe(10);
});

test('overdue and due-today rent stays reserved; cancelled rent is released', () => {
    expect(reserveBills(schedule([{ ...rent, due_date: '2026-09-01' }]), 'GBP', new Date(2026, 11, 13), now).reserved).toBe(2000);
    expect(reserveBills(schedule([{ ...rent, due_date: '2026-09-05' }]), 'GBP', new Date(2026, 11, 13), now).reserved).toBe(2000);
    expect(reserveBills(schedule([{ ...rent, status: 'cancelled' }]), 'GBP', new Date(2026, 11, 13), now).reserved).toBe(0);
});

test('a deleted matched transaction restores the reservation instead of losing the bill', () => {
    expect(reserveBills(schedule([{ ...rent, status: 'recorded', transaction_id: null }]), 'GBP', new Date(2026, 11, 13), now).reserved).toBe(2000);
});

test('reserves unequal instalments beyond the chart horizon and excludes other currencies', () => {
    const bills = schedule([rent, { ...rent, id: 'later', amount: 700, due_date: '2027-04-05' }, { ...rent, id: 'foreign', currency_code: 'EUR' }]);
    expect(reserveBills(bills, 'GBP', new Date(2027, 4, 5), now).reserved).toBe(2700);
});

test('recurring subscriptions and obligations are reserved once per occurrence', () => {
    const bills = { ...schedule([]), subscriptions: [{ merchant: 'Phone', amount: 10, cycle: 'monthly', next_billing_date: '2026-09-05', currency_code: 'GBP' }], obligations: [{ name: 'Travel', total_amount: 20, frequency: 'weekly', next_due_date: '2026-09-06', currency_code: 'GBP' }] };
    expect(reserveBills(bills, 'GBP', new Date(2026, 8, 12), now).reserved).toBe(30);
});

test('selecting student finance never removes the declared wage events', () => {
    const model = buildForecastCardModel({ profile: { income_mode: 'salary', income_sources: ['job', 'student_loan'], monthly_income: 600, income_amount: 600, next_payday: '2026-09-07', pay_day: 7, pay_frequency: 'monthly' }, plannedCashflows: [loan], liquidCash: 1200, hasLinkedAccounts: true, includePaydayIncome: true, homeCurrency: 'GBP', now });
    expect(model?.upcoming.some(e => e.amount === 600 && e.date.getDate() === 7)).toBe(true);
});

test('no national payment dates are guessed for an unscheduled student', () => {
    const model = buildForecastCardModel({ profile: { income_mode: 'student' }, liquidCash: 1200, hasLinkedAccounts: false, includePaydayIncome: false, homeCurrency: 'GBP', now });
    expect(model?.student).toBeNull();
    expect(model?.upcoming).toEqual([]);
});

test('SAAS-style dated monthly payments and changed loan dates follow the user schedule', () => {
    expect(nextFundingDate([{ ...loan, due_date: '2026-09-07' }, { ...loan, id: 'oct', due_date: '2026-10-07' }], 'GBP', now)).toEqual(new Date(2026, 8, 7));
    expect(nextFundingDate([{ ...loan, due_date: '2026-10-12' }], 'GBP', now)).toEqual(new Date(2026, 9, 12));
    expect(plannedIncomeEvents([{ ...loan, amount: null }], 'GBP')).toEqual([]);
    expect(plannedIncomeEvents([loan], 'GBP')[0].confidence).toBe('expected');
});

test('opening cash already includes purchases and income before the plan was created', () => {
    const created = { ...runway, created_at: new Date(2026, 8, 5, 11).toISOString() };
    const transactions = [{ id: 'earlier', amount: -50, created_at: new Date(2026, 8, 5, 10) }, { id: 'funding', amount: 3000, created_at: new Date(2026, 8, 5, 9) }];
    const state = computeRunwayState({ runway: created, now, transactions });
    expect(state.spent).toBe(0); expect(state.spentToday).toBe(0);
    expect(findUnclaimedIncome(transactions, created, new Set(), now)).toEqual([]);
});

test('invalid dates never roll over into another month', () => {
    expect(planDate('2027-02-29')).toBeNull();
    expect(planDate('2026-04-31')).toBeNull();
    expect(planDate('2028-02-29')).not.toBeNull();
});

test('students are not scored against a savings percentage and receive a free useful action', () => {
    const score = computeStatementScore({ studentContext: true, audit: auditFromCategoryAverages([{ category: 'Housing', monthly_average: 1000 }], { income: 900 }), subscriptionsMonthly: 0, subscriptionCount: 0, duplicateGroupCount: 0, currencySymbol: '£' });
    expect(score.components.savings).toBeNull();
    expect(score.weights.savings).toBe(0);
    expect(score.watchOut.some(r => /saved|buffer|hot/.test(r.text))).toBe(false);
    const breakdown = buildScoreBreakdown(score);
    expect(breakdown.free?.text).toMatch(/funding dates/);
    expect(breakdown.lockedGroups.flatMap(g => g.rows)).not.toContain(breakdown.free?.text);
    expect(breakdown.lockedCount + 1).toBe(breakdown.total);
});

 test('overdue unpaid rent is included in the chart, not just the allowance', () => {
    const model = buildForecastCardModel({ profile: { income_mode: 'student' }, plannedCashflows: [{ ...rent, due_date: '2026-09-01' }, loan], liquidCash: 3000, hasLinkedAccounts: false, includePaydayIncome: false, homeCurrency: 'GBP', now });
    expect(model?.student?.spendable).toBe(1000);
    expect(model?.expectedSeries[1]).toBe(990);
});
