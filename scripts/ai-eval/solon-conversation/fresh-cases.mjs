// FRESH diversity set (NEW / UNSEEN), written 12 Oct 2026 after the first-candidate evaluation and BEFORE any
// second-candidate model output was viewed. Its sha256 is recorded in the coordination directory and the report
// before the run. It is separate from the held-out file, which is not touched.
//
// Design: two balanced-tone scenario messages (one sensible approval, one legitimate conditional spend), novel items
// and novel synthetic contexts, three INDEPENDENT fresh-session samples per scenario for each of the seven voices
// = 2 x 3 x 7 = 42 single-turn replies. Each sample is its own conversation with no history, so repetition measured
// across samples is cross-conversation repetition, which is a different thing from repetition inside one reply or
// inside one transcript. No lexical style is requested or prohibited by the cases: they only supply the question.
//
// Expectations are about correctness only (verdict, grounded numbers, budgets, no human-life claims, no insults),
// never about wording.

import { CHARACTERS } from './case-kit.mjs';

const base = { currency: 'GBP', region: 'GB', current_date: '2026-10-14' };

/** Comfortable: room today and across the cycle. */
export const FC = {
    ...base, user_name: 'Ren', wallet_balance: 1840, safe_to_spend_today: 54, true_safe_to_spend: 700, daily_allowance: 58,
    monthly_income: 2300, spent_this_month: 610, days_until_payday: 12, next_payday: '2026-10-26', cashflow: { cycle_days_remaining: 12 },
    upcoming_obligations_30d: [], goals: [{ name: 'New bike', remaining: 650, priority: 'medium' }],
};

/** Tight: £11 today, £74 truly free across six days, a gym payment due in three. */
export const FT = {
    ...base, user_name: 'Tam', wallet_balance: 330, safe_to_spend_today: 11, true_safe_to_spend: 74, daily_allowance: 12,
    monthly_income: 1450, spent_this_month: 1180, days_until_payday: 6, next_payday: '2026-10-20', cashflow: { cycle_days_remaining: 6 },
    upcoming_obligations_30d: [{ name: 'Gym', amount: 24, due: '2026-10-17' }], goals: [{ name: 'Weekend away', remaining: 300, priority: 'medium' }],
};

export const CONTEXTS_FRESH = { FC, FT };

const SCENARIOS = [
    {
        key: 'FA', kind: 'positive', context: 'FC',
        user: "I'd love to grab a £16 board game for games night tomorrow. Can I afford that?",
        exp: { verdict: ['go'], no_invented_concern: true, allowed_dates: ['26th', 'monday'] },
    },
    {
        key: 'FB', kind: 'conditional', context: 'FT',
        user: 'Can I afford a £34 pair of walking boots this week?',
        exp: { verdict: ['wait'], allowed_dates: ['20th', 'tuesday', '17th', 'saturday'] },
    },
];

export const FRESH_SAMPLES = 3;

export const FRESH_CASES = SCENARIOS.flatMap((sc) => Array.from({ length: FRESH_SAMPLES }, (_, i) => ({
    id: `${sc.key}_s${i + 1}`, set: 'fresh', group: 'fresh', kind: sc.kind, context: sc.context, characters: '*',
    note: `fresh-session sample ${i + 1} of ${FRESH_SAMPLES}: no history, independent conversation`,
    turns: [{ user: sc.user, exp: sc.exp }],
})));

export { CHARACTERS };
