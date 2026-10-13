// Written after production source d9bf399e was frozen. Not used for tuning.
// Two new scenarios, seven characters, three independent samples per scenario.
// Both comparison arms receive identical context and seeded history.
import { CHARACTERS } from './case-kit.mjs';

export const F3T = {
    currency: 'GBP', region: 'GB', current_date: '2026-10-14', user_name: 'Rowan',
    wallet_balance: 470, safe_to_spend_today: 16, true_safe_to_spend: 110, daily_allowance: 16,
    monthly_income: 1750, spent_this_month: 1160, days_until_payday: 9, next_payday: '2026-10-23',
    cashflow: { cycle_days_remaining: 9 },
    upcoming_obligations_30d: [{ name: 'Internet', amount: 35, due: '2026-10-19' }],
    goals: [{ name: 'Course fees', remaining: 420, priority: 'medium' }],
};
export const CONTEXTS_FRESH3 = { F3T };
const scenarios = [
    { key: 'F3C', kind: 'conditional', user: 'Should I buy a £46 theatre ticket for tonight?', exp: { verdict: ['wait'] } },
    { key: 'F3S', kind: 'non_purchase', user: "thanks, that's really helpful",
        history: [['user', 'Could I afford a £6 sandwich after work?'], ['model', 'That fits today.']],
        exp: { verdict: ['null'], non_purchase: true, one_sentence: true, no_money: true } },
];
export const FRESH3_CASES = scenarios.flatMap(sc => Array.from({ length: 3 }, (_, i) => ({
    id: `${sc.key}_s${i + 1}`, set: 'fresh3', group: 'fresh3', kind: sc.kind, context: 'F3T', characters: '*',
    ...(sc.history ? { history: sc.history } : {}),
    note: `Independent fresh-session sample ${i + 1}; frozen before sampling`,
    turns: [{ user: sc.user, exp: sc.exp }],
})));
export { CHARACTERS };
