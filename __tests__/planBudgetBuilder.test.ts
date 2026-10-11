import { categoryBudgetTotal, categoryTrackingLimits, isStarterAmounts, suggestCategoryBudget } from '../lib/plan/planBudgetBuilder';
import { weeklyFromMonthly } from '../lib/budgetPeriod';

test.each(['balanced', 'essentials', 'social'] as const)('%s split allocates every penny of the available spending money', style => {
    const amounts = suggestCategoryBudget(370.13, style);
    expect(categoryBudgetTotal(amounts)).toBe(370.13);
    expect(Object.values(amounts).every(amount => amount >= 0)).toBe(true);
});
test('the chosen preference actually changes the suggestion', () => {
    const balanced = suggestCategoryBudget(400);
    const essentials = suggestCategoryBudget(400, 'essentials');
    const social = suggestCategoryBudget(400, 'social');
    expect(essentials.Food + essentials.Transport).toBeGreaterThan(balanced.Food + balanced.Transport);
    expect(social.Entertainment).toBeGreaterThan(balanced.Entertainment);
});
test('there is no fabricated spending money when bills use the balance', () => {
    expect(categoryBudgetTotal(suggestCategoryBudget(0))).toBe(0);
    expect(categoryBudgetTotal(suggestCategoryBudget(-30))).toBe(0);
});
test('saving a two-week split gives the category tracker the same weekly allowance', () => {
    const amounts = suggestCategoryBudget(400);
    const limits = categoryTrackingLimits(amounts, [], 14);
    expect(weeklyFromMonthly(limits.Food)).toBe(amounts.Food / 2);
    const weeklyTotal = Object.values(limits).reduce((total, limit) => total + weeklyFromMonthly(limit), 0);
    expect(weeklyTotal).toBeCloseTo(200, 2);
    expect(weeklyTotal).toBeLessThanOrEqual(200);
});
test('dated bills are tracked under canonical categories alongside everyday spending', () => {
    const limits = categoryTrackingLimits(suggestCategoryBudget(400), [
        { id: 'rent', name: 'Room', kind: 'rent', source: 'manual', amount: 300, due: '2026-09-20' },
        { id: 'phone', name: 'Phone', kind: 'bill', source: 'manual', amount: 30, due: '2026-09-21' },
    ], 14);
    expect(limits.Housing).toBe(600);
    expect(limits.Bills).toBe(60);
    expect(limits.Savings).toBeUndefined();
});
test('penny amounts survive the rate conversion without floating point loss', () => {
    const limits = categoryTrackingLimits({ Food: 0.29, Transport: 0, Entertainment: 0, Other: 0 }, [], 28);
    expect(limits.Food).toBe(0.31);
    expect(weeklyFromMonthly(limits.Food) * 4).toBeLessThanOrEqual(0.29);
});
test.each([null, {}, { Food: 1, Transport: 2, Entertainment: 3, Other: -1 }, { Food: 1, Transport: 2, Entertainment: 3, Other: NaN }, { Food: 1, Transport: 2, Entertainment: 3, Other: 4, Unknown: 5 }])('rejects corrupt or incomplete allocations', value => {
    expect(isStarterAmounts(value)).toBe(false);
});
