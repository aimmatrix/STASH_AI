import { buildSpendingReview, completeSpendingBreakdown, selectSpendingReview } from '../lib/spendingReview';

const now = new Date(2026, 8, 9, 12);
const rows = [
    { amount: -60, category: 'Food', merchant: 'Tesco', created_at: new Date(2026, 6, 1, 0).toISOString() },
    { amount: -30, category: 'Other', merchant: 'Cafe', created_at: new Date(2026, 7, 20).toISOString() },
    { amount: -10, category: 'Entertainment', merchant: 'Cinema', created_at: new Date(2026, 8, 8).toISOString() },
    { amount: -500, category: 'Food', created_at: new Date(2026, 5, 30).toISOString() },
];

it('completes a three-month review instead of leaving the screenshot introduction', () => {
    const recent = buildSpendingReview(rows, 'GBP', now);
    const history = buildSpendingReview(rows, 'GBP', now, 3);
    const question = 'Review my spending over the last three months. Give each category amount and share.';
    const selected = selectSpendingReview(question, recent, history);
    expect(selected?.total).toBe(100);
    const reply = completeSpendingBreakdown("Let's break it down.", question, selected);
    expect(reply).toContain('last 3 calendar months (current month so far)');
    expect(reply).toContain('Food: £60.00 (60.0%)');
    expect(reply).toContain('Cafe: £30.00');
    expect(reply).toContain('an estimate, not a guaranteed saving');
    expect(reply).toContain('Your budget has not been changed');
});

it('keeps a 30-day request on its own period and does not substitute it for missing history', () => {
    const recent = buildSpendingReview(rows, 'GBP', now);
    expect(selectSpendingReview('Break down my spending', recent)?.total).toBe(40);
    expect(selectSpendingReview('Break down the last 3 months', recent)).toBeUndefined();
    expect(completeSpendingBreakdown('Original', 'Break down the last 3 months', recent)).toBe('Original');
});

it('leaves unrelated replies alone', () => {
    expect(completeSpendingBreakdown('Hello', 'Hi', buildSpendingReview(rows, 'GBP', now))).toBe('Hello');
});
