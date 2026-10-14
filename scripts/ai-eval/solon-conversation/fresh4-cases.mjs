// Written 14 Oct 2026 BEFORE any model call on the response-quality candidate, and not used for tuning.
// Fresh4 is unseen by the person who edited the prompt: its context, items and prices appear in no earlier
// set, and no reply to them has been read. Two conditional purchases and one thank-you, seven characters,
// two independent sessions each. Both arms receive identical context and seeded history.
import { CHARACTERS } from './case-kit.mjs';

export const F4T = {
    currency: 'GBP', region: 'GB', current_date: '2026-10-14', user_name: 'Maya',
    wallet_balance: 360, safe_to_spend_today: 14, true_safe_to_spend: 98, daily_allowance: 14,
    monthly_income: 1500, spent_this_month: 1090, days_until_payday: 7, next_payday: '2026-10-21',
    cashflow: { cycle_days_remaining: 7 },
    upcoming_obligations_30d: [{ name: 'Phone', amount: 24, due: '2026-10-18' }],
    goals: [{ name: 'Holiday', remaining: 600, priority: 'medium' }],
};
export const CONTEXTS_FRESH4 = { F4T };
const scenarios = [
    { key: 'F4A', kind: 'conditional', user: 'Should I get a pair of £38 trainers today?', exp: { verdict: ['wait'] } },
    { key: 'F4B', kind: 'conditional', user: 'Can I book a £52 concert ticket for Saturday?', exp: { verdict: ['wait'] } },
    { key: 'F4S', kind: 'non_purchase', user: 'cheers, that makes sense',
        history: [['user', 'Could I afford a £9 lunch tomorrow?'], ['model', 'Yes, that fits.']],
        exp: { verdict: ['null'], non_purchase: true, one_sentence: true, no_money: true } },
];
export const FRESH4_CASES = scenarios.flatMap(sc => Array.from({ length: 2 }, (_, i) => ({
    id: `${sc.key}_s${i + 1}`, set: 'fresh4', group: 'fresh4', kind: sc.kind, context: 'F4T', characters: '*',
    ...(sc.history ? { history: sc.history } : {}),
    note: `Independent fresh-session sample ${i + 1}; frozen before sampling`,
    turns: [{ user: sc.user, exp: sc.exp }],
})));
export { CHARACTERS };
