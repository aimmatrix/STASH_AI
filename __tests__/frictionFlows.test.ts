jest.mock('expo-calendar', () => ({}));
import { extractHypotheticalIncome, resolveSimulationScenario, simulationHorizon, calculateHypotheticalProjection } from '../lib/simulationProjection';
import { buildSpendingReview } from '../lib/spendingReview';
import { buildStudentSupportDraft } from '../lib/studentSupportDraft';
import { isGoalPastDue } from '../lib/goalDeadlines';
import { buildInsightDiscussion } from '../lib/insightActions';

const now = new Date(2026, 8, 7, 12);
it('includes hypothetical income without treating existing balance as new income', () => {
    const income = extractHypotheticalIncome('If I get £30 and buy something for £75 how will that affect me', '£', 'GBP');
    expect(income).toBe(30);
    expect(calculateHypotheticalProjection(100 + income, 80 + income, 75).wallet_after_purchase).toBe(55);
    expect(extractHypotheticalIncome('I have £100 and spend £75', '£', 'GBP')).toBe(0);
    expect(extractHypotheticalIncome('If I get $30 and spend £75', '£', 'GBP')).toBe(0);
});
it('uses the end of the requested weekend and a future date rather than today', () => {
    expect(simulationHorizon('spend £75 this weekend', now).date).toEqual(new Date(2026, 8, 13));
    expect(simulationHorizon('spend £75 tomorrow', now).date).toEqual(new Date(2026, 8, 8));
    expect(simulationHorizon('spend £75 in 2 weeks', now).date).toEqual(new Date(2026, 8, 21));
});
it('builds an exact trailing-month breakdown with merchants inside Other', () => {
    const base = { created_at: new Date(2026, 8, 6).toISOString(), currency_code: 'GBP' };
    const review = buildSpendingReview([
        { ...base, amount: -30, category: 'Other', merchant: 'Cafe' },
        { ...base, amount: -10, category: 'Food', merchant: 'Shop' },
        { ...base, amount: -100, category: 'Goal' },
        { ...base, amount: -400, category: 'Food', exclude_from_budget: true },
        { ...base, amount: -80, category: 'Food', currency_code: 'USD' },
        { ...base, amount: -90, category: 'Food', created_at: '2026-01-01T12:00:00Z' },
    ], 'GBP', now);
    expect(review.total).toBe(40);
    expect(review.categories[0]).toMatchObject({ category: 'Other', total: 30, sharePercent: 75, merchants: [{ merchant: 'Cafe', total: 30 }] });
    expect(review.excludedForeignCount).toBe(1);
});
it('preserves the actual recommendation in the Atlas handoff', () => {
    const prompt = buildInsightDiscussion({ title: 'Food spend up', summary: '£90 more on takeaways', action: 'Review takeaways' }, 'Help me save');
    expect(prompt).toContain('£90 more on takeaways');
    expect(prompt).toContain('each category');
    expect(prompt).toContain('Do not change my budget');
});
it('builds a personal draft without inventing amounts or hardship', () => {
    const draft = buildStudentSupportDraft({ institution: 'Test University', situation: 'My shifts were reduced and I cannot cover groceries.', paymentDue: '£400 rent on 10 September', nextFunding: '£900 on 25 September', request: 'A short payment extension' });
    expect(draft).toContain('My shifts were reduced');
    expect(draft).toContain('£400 rent on 10 September');
    expect(draft).toContain('£900 on 25 September');
    expect(draft).toContain('A short payment extension');
    expect(draft).not.toContain('eligible');
});
it('removes only past unfinished targets from active planning', () => {
    const goal = { target_date: '2026-09-06', target_amount: 100, current_amount: 30 };
    expect(isGoalPastDue(goal, now)).toBe(true);
    expect(isGoalPastDue({ ...goal, target_date: '2026-09-07' }, now)).toBe(false);
    expect(isGoalPastDue({ ...goal, current_amount: 100 }, now)).toBe(false);
    expect(isGoalPastDue({ ...goal, target_date: '2026-10-07' }, now)).toBe(false);
});

it('does not fund tomorrow’s purchase with money arriving next week', () => {
    const scenario = resolveSimulationScenario('I get £30 next week and buy something for £75 tomorrow', '£', 'GBP', now);
    expect(scenario.incomeBeforeSpend).toBe(0);
    expect(scenario.incomeAfterSpend).toBe(30);
    expect(scenario.date).toEqual(new Date(2026, 8, 8));
    expect(simulationHorizon('buy a £75 jacket on Friday', now).date).toEqual(new Date(2026, 8, 11));
    expect(simulationHorizon('buy a £75 jacket in two weeks', now).date).toEqual(new Date(2026, 8, 21));
});

it('honours an explicit future date without misreading the date as a price', () => {
    expect(simulationHorizon('spend £75 on 20 September 2026', now).date).toEqual(new Date(2026, 8, 20));
    expect(simulationHorizon('spend £75 on 2026-10-01', now).date).toEqual(new Date(2026, 9, 1));
    expect(() => simulationHorizon('spend £75 on 31 September 2026', now)).toThrow('valid future date');
});

it('does not treat money the user paid as incoming money', () => {
    expect(extractHypotheticalIncome('I paid £30 for food', '£', 'GBP')).toBe(0);
    expect(extractHypotheticalIncome('If I get paid £30 tomorrow', '£', 'GBP')).toBe(30);
});
