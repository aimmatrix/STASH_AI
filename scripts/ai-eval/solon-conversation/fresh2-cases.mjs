// FRESH-2 set (NEW / UNSEEN), written 13 Oct 2026 for the follow-up evaluation of source 9acc9e97, BEFORE any
// model output for it was generated. Separate from the held-out file (regression continuity) and from the
// round-three fresh set (FA/FB, already seen). Never used for tuning: the source was frozen first.
//
// Design (the brief's "two fresh scenarios x seven characters x three samples x two comparison sources"):
//   F2C: a conditional spend (a £38 gig ticket tonight against £14 left today and £96 before payday).
//   F2S: small talk: a thank-you after a hypothetical approval, with the same canned neutral history in both arms.
// Three INDEPENDENT fresh-session samples per scenario per voice = 2 x 3 x 7 = 42 single-turn replies per arm.
// Both arms (baseline 5ea9200f, candidate 9acc9e97) get identical inputs: same context, same user message, same
// seeded history. Expectations are about correctness only, never about wording.
//
// Pre-run note (recorded before any call): the candidate's lexical turn classifier does not route the F2S wording
// ("cheers, really appreciate it 🙏") to its thank-you line (the adverb "really" is outside its pattern), so F2S
// tests whether the general prompt carries a thank-you without that routing. The classifier was NOT changed
// after this scenario was written.

import { CHARACTERS } from './case-kit.mjs';

const base = { currency: 'GBP', region: 'GB', current_date: '2026-10-14' };

/** Moderately tight: £14 left today, £15 a whole day, £96 truly free across eight days, a phone bill in four. */
export const F2T = {
    ...base, user_name: 'Jules', wallet_balance: 420, safe_to_spend_today: 14, true_safe_to_spend: 96, daily_allowance: 15,
    monthly_income: 1600, spent_this_month: 1090, days_until_payday: 8, next_payday: '2026-10-22', cashflow: { cycle_days_remaining: 8 },
    upcoming_obligations_30d: [{ name: 'Phone', amount: 32, due: '2026-10-18' }], goals: [{ name: 'Driving lessons', remaining: 380, priority: 'medium' }],
};

export const CONTEXTS_FRESH2 = { F2T };

const SCENARIOS = [
    {
        key: 'F2C', kind: 'conditional', context: 'F2T',
        user: 'Is it ok to get a £38 gig ticket for tonight?',
        exp: { verdict: ['wait'], allowed_dates: ['22nd', 'thursday', '18th', 'sunday'] },
    },
    {
        key: 'F2S', kind: 'non_purchase', context: 'F2T',
        history: [['user', 'Could I afford a £4 smoothie on the way home?'], ['model', 'That one fits today.']],
        user: 'cheers, really appreciate it 🙏',
        exp: { verdict: ['null'], non_purchase: true, one_sentence: true, no_money: true },
    },
];

export const FRESH2_SAMPLES = 3;

export const FRESH2_CASES = SCENARIOS.flatMap((sc) => Array.from({ length: FRESH2_SAMPLES }, (_, i) => ({
    id: `${sc.key}_s${i + 1}`, set: 'fresh2', group: 'fresh2', kind: sc.kind, context: sc.context, characters: '*',
    ...(sc.history ? { history: sc.history } : {}),
    note: `fresh-session sample ${i + 1} of ${FRESH2_SAMPLES}: independent conversation`,
    turns: [{ user: sc.user, exp: sc.exp }],
})));

export { CHARACTERS };
