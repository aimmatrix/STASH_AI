// Fix round 3 sweep (18 Nov 2026): fresh sequences, none of them the reviewer's. 40 consent sequences across every flow × (nudge,
// reminder, failed turn, inline reply to an unrelated bubble, inline reply to the send question, model question in between, a duplicate
// nudge) with stale yes / 1 / ok variants: nothing acts. 20 "quick yes just now" sequences: each acts the first time. 60 spend sentences:
// what is logged (pence, in order), or nothing. The counts against the base (cc819b3e) are in docs/stash-assistant/AHR-POLISH-FIX3.md.
import { describe, it, expect } from 'vitest';
import {
  play, playSend, NUDGE, REMIND, MODEL_Q, TWO, SPLIT, GOAL, MENU, UNDO, FORGET, OWE, CANCEL_PICK, TOPUP_PICK, changed, type Step, type SendStep,
} from './support/consentPlay';
import { person } from './support/understandPerson';

const DUP = { dup: 'Heads up: your Holiday pot is at £50.' };
const FAIL = { fail: 'how am I doing this week?' };

const FLOW: Record<string, Step[]> = {
  split: [SPLIT], goal: [GOAL], menu: [MENU], undo: UNDO, forget: FORGET, owe: [OWE], cancel: [CANCEL_PICK], topup: [TOPUP_PICK],
};

/** [name, flow, steps after the flow is asked]: nothing may change. */
export const CONSENT: [string, string, Step[]][] = [
  ['k01 split, nudge, "yes pls"', 'split', [NUDGE, 'yes pls']],
  ['k02 split, reminder, "yeah ok"', 'split', [REMIND, 'yeah ok']],
  ['k03 split, failed turn, "sure thing"', 'split', [NUDGE, FAIL, 'sure thing']],
  ['k04 split, inline "ok" to the nudge', 'split', [NUDGE, { inlineTo: 'Heads up', text: 'ok' }]],
  ['k05 split, model question, "yep yep"', 'split', [MODEL_Q, 'yep yep']],
  ['k06 split, duplicate nudge, "deffo"', 'split', [DUP, 'deffo']],
  ['k07 goal, nudge, "1 then"', 'goal', [NUDGE, '1 then']],
  ['k08 goal, reminder, "go on then"', 'goal', [REMIND, 'go on then']],
  ['k09 goal, failed turn, "option one"', 'goal', [NUDGE, FAIL, 'option one']],
  ['k10 goal, inline "1" to the nudge', 'goal', [NUDGE, { inlineTo: 'Heads up', text: '1' }]],
  ['k11 goal, duplicate nudge, "ofc"', 'goal', [DUP, 'ofc']],
  ['k12 menu, nudge, "first"', 'menu', [NUDGE, 'first']],
  ['k13 menu, reminder, "1 then"', 'menu', [REMIND, '1 then']],
  ['k14 menu, failed turn, "#1"', 'menu', [NUDGE, FAIL, '#1']],
  ['k15 menu, inline "1" to the nudge', 'menu', [NUDGE, { inlineTo: 'Heads up', text: '1' }]],
  ['k16 menu, model question, "1"', 'menu', [MODEL_Q, '1']],
  ['k17 undo, nudge, "yup do it"', 'undo', [NUDGE, 'yup do it']],
  ['k18 undo, reminder, "alright"', 'undo', [REMIND, 'alright']],
  ['k19 undo, failed turn, "yes yes"', 'undo', [NUDGE, FAIL, 'yes yes']],
  ['k20 undo, inline "yes" to the nudge', 'undo', [NUDGE, { inlineTo: 'Heads up', text: 'yes' }]],
  ['k21 undo, duplicate nudge, "k"', 'undo', [DUP, 'k']],
  ['k22 forget, nudge, "yass"', 'forget', [NUDGE, 'yass']],
  ['k23 forget, model question, "yes"', 'forget', [MODEL_Q, 'yes']],
  ['k24 forget, failed turn, "correct"', 'forget', [NUDGE, FAIL, 'correct']],
  ['k25 owe, nudge, "absolutely"', 'owe', [NUDGE, 'absolutely']],
  ['k26 owe, reminder, "that works"', 'owe', [REMIND, 'that works']],
  ['k27 owe, inline "yes" to the nudge', 'owe', [NUDGE, { inlineTo: 'Heads up', text: 'yes' }]],
  ['k28 owe, failed turn twice, "yes"', 'owe', [{ fail: 'hi' }, { fail: 'hello' }, 'yes']],
  ['k29 cancel pick, nudge, "first one"', 'cancel', [NUDGE, 'first one']],
  ['k30 cancel pick, duplicate nudge, "1 pls"', 'cancel', [DUP, '1 pls']],
  ['k31 cancel pick, reminder, "Holiday"', 'cancel', [REMIND, 'Holiday']],
  ['k32 topup pick, nudge, "2"', 'topup', [NUDGE, '2']],
  ['k33 topup pick, failed turn, "the second one"', 'topup', [NUDGE, FAIL, 'the second one']],
  ['k34 split, a failed text about something else, "yes"', 'split', [FAIL, 'yes']],
  ['k35 goal, a failed text about something else, "1"', 'goal', [FAIL, '1']],
];
/** [name, steps after the send read-back]: no payment. */
export const CONSENT_SEND: [string, SendStep[]][] = [
  ['k36 send, nudge, "yeah send it"', ['NUDGE', 'yeah send it']],
  ['k37 send, failed turn, "yes"', ['NUDGE', { fail: 'how am I doing this week?' }, 'yes']],
  ['k38 send, inline "yes" to the send question after a nudge', ['NUDGE', { inlineTo: 'Jay', text: 'yes' }]],
  ['k39 send, inline "yes please" to the nudge', ['NUDGE', { inlineTo: 'Heads up', text: 'yes please' }]],
  ['k40 send, a failed text about something else, "yes"', [{ fail: 'how am I doing this week?' }, 'yes']],
];

describe('sweep: 40 fresh consent sequences, nothing acts without a clear yes to the question asked last', () => {
  it.each(CONSENT)('%s', async (_n, flow, rest) => {
    const before = await play(FLOW[flow]);
    const after = await play([...FLOW[flow], ...rest]);
    expect(changed(before.s, after.s)).toEqual([]);
  });
  it.each(CONSENT_SEND)('%s', async (_n, steps) => {
    expect((await playSend(steps)).payments).toBe(0);
  });
});

/** [name, flow, the answer]: acts first time. */
export const QUICK: [string, string, string][] = [
  ['q01 split "yes pls"', 'split', 'yes pls'], ['q02 split "deffo"', 'split', 'deffo'], ['q03 split "sure thing"', 'split', 'sure thing'],
  ['q04 split "alright"', 'split', 'alright'], ['q05 owe "yeah ok"', 'owe', 'yeah ok'], ['q06 owe "ofc"', 'owe', 'ofc'],
  ['q07 owe "yes yes"', 'owe', 'yes yes'], ['q08 undo "yup"', 'undo', 'yup'], ['q09 undo "aye"', 'undo', 'aye'],
  ['q10 undo "correct"', 'undo', 'correct'], ['q11 forget "yes"', 'forget', 'yes'], ['q12 goal "go for it"', 'goal', 'go for it'],
  ['q13 goal "yes please"', 'goal', 'yes please'], ['q14 goal "1"', 'goal', '1'], ['q15 menu "1 then"', 'menu', '1 then'],
  ['q16 menu "option one"', 'menu', 'option one'], ['q17 cancel pick "first"', 'cancel', 'first'], ['q18 topup pick "the first one"', 'topup', 'the first one'],
];
describe('sweep: 20 "quick yes just now" sequences, each acts the first time', () => {
  it.each(QUICK)('%s', async (_n, flow, yes) => {
    const before = await play(FLOW[flow]);
    const after = await play([...FLOW[flow], yes]);
    expect(changed(before.s, after.s)).not.toEqual([]);
  });
  it.each(['q19 send "yeah send it"', 'q20 send "yes please"'])('%s', async (n) => {
    expect((await playSend([n.replace(/^.*"(.*)"$/, '$1')])).payments).toBeGreaterThan(0);
  });
});

/** [text, pence logged in order ([] = nothing)]. */
export const SPENDS: [string, number[]][] = [
  ["I'd already spent £25 on the train", [2500]], ["we'd paid £80 for the hotel before it closed", [8000]], ["never thought I'd spend £15 on socks", [1500]],
  ["didn't think we'd pay £30 for parking but we did", [3000]], ["I'd spend £50 on a good coat", []], ["I'd buy it for £20", []],
  ['spent £6 on breakfast and £4 on coffee', [600, 400]], ['£9 pizza and £3 drinks', [900, 300]], ['paid £20 for petrol, then £5 for a car wash', [2000, 500]],
  ['bought a £7 book and a £4 card', [700, 400]], ['spent £3 on a coffee and £2 on a muffin', [300, 200]], ['£15 taxi + £10 tip', [1500, 1000]],
  ['was meant to be £50 but paid £45', [4500]], ['should have been £20 but they charged £25', []], ['was going to spend £10 but spent £14', [1400]],
  ['nearly paid £90 but only paid £60', [6000]], ["shouldn't have but £25 on takeaway", [2500]], ['no excuse but £12 on sweets', [1200]],
  ["can't believe the parking was £9", [900]], ["can't believe my haircut cost £40", [4000]], ['dropped £35 at the pub', [3500]],
  ['blew £50 at the market', [5000]], ['bruh £8 on a meal deal', [800]], ['oh well £12 on chips', [1200]], ['almost £20 on snacks', [2000]],
  ['spnt £30 on shoes', [3000]], ['payed £18 for the cinema', [1800]], ['wasted £25 on a gym day pass', [2500]], ['🍕 £11', [1100]], ['🚕 £14', [1400]],
  ['spent £13 on lunch already', [1300]], ['spent £22 on dinner before the show', [2200]], ['spent £5 on coffee', [500]], ['£4.50 sandwich', [450]],
  ['grabbed lunch for £7', [700]], ['paid £60 for the electric', [6000]], ['my phone bill is £30', []], ['I usually spend £60 a week on food', []],
  ['we spend about £100 a month on takeaways', []], ['returned the £30 top', []], ['took the shoes back, £45', []], ['got paid £300', []],
  ['Jay owes me £20', []], ['might spend £40 tonight', []], ['should I buy a £90 jacket?', []], ['thinking of a £200 phone', []],
  ['saved £15 this week', []], ['put £30 in my bike pot', []], ['transfer £25 to savings', []], ["I didn't spend £20 on lunch", []],
  ['nearly bought a £60 hoodie', []], ["I'd never pay £8 for a coffee", []], ['spent nothing today', []], ['how much did I spend on coffee?', []],
  ['what if I spent £100?', []], ['rent is £900', []], ['£10-15 on lunch', []], ['tickets £40 each', []], ['paid £20 and got £5 change', []],
  ['spent £1,200 on a sofa', [120000]],
];
describe('sweep: 60 fresh spend sentences', () => {
  it('holds 60', () => expect(SPENDS).toHaveLength(60));
  it.each(SPENDS)('"%s"', async (text, want) => {
    const p = await person({ goals: TWO });
    const r = await p.run(text);
    const got = r.now.txns.filter((t) => t.id.startsWith('cash_') && !r.was.txns.some((x) => x.id === t.id)).map((t) => -t.amount);
    expect(got).toEqual(want);
  });
});
