// Fix round 3 (18 Nov 2026): the round-3 review of feat/ahr-polish-fix2 (cc819b3e). The rule: nothing that moves money or changes state
// happens without a clear yes to THAT question, asked last, with nothing sent since (an inline reply to that exact question bubble is
// the one exception, never for send money or payee details). And the reverse: a plain, clear yes to the question just asked always works
// the first time. Every fix has tests here that fail on cc819b3e (65 of these 104 do) and pass on this branch (hand-back:
// docs/stash-assistant/AHR-POLISH-FIX3.md).
import { describe, it, expect, afterEach, vi } from 'vitest';
import {
  play, playSend, actionsAfter, changed, NUDGE, REMIND, MODEL_Q, TWO, SPLIT, GOAL, MENU, UNDO, FORGET, OWE, CANCEL_PICK, TOPUP_PICK,
  splits, cash, notes, bike, activeGoals, saved, type Step, type Played,
} from './support/consentPlay';
import { person } from './support/understandPerson';
import { bareAnswer } from '../src/brain/router';
import { YES_WORDS, NO_WORDS, answerOf, parseRules } from '../src/brain/rules';
import { gibberish } from '../src/brain/deflect';
import { refresh, payerNamesBack } from '../src/brain/context';
import { formatMoney } from '../src/money';
import { INLINE_NOT_CURRENT_LINE } from '../src/brain/inlineReply';
import * as interruptCopy from '../src/copy/interrupt';

afterEach(() => { vi.unstubAllEnvs(); });

const SPLIT_ASK = 'Split £30 for dinner: £15 each for you and Jay. Shall I save it?';
const last = (o: Played) => o.replies[o.replies.length - 1];

/** Every flow that changes something on a yes or a pick, with the step that asks it. */
const FLOWS: { name: string; setup: Step[]; yes: boolean; pick: boolean }[] = [
  { name: 'split read-back', setup: [SPLIT], yes: true, pick: false },
  { name: 'goal read-back', setup: [GOAL], yes: true, pick: true },
  { name: '"did you mean" menu', setup: [MENU], yes: false, pick: true },
  { name: 'undo question', setup: UNDO, yes: true, pick: false },
  { name: 'forget-everything ask', setup: FORGET, yes: true, pick: false },
  { name: 'owe read-back', setup: [OWE], yes: true, pick: false },
  { name: 'which goal to cancel', setup: [CANCEL_PICK], yes: false, pick: true },
  { name: 'which goal to top up', setup: [TOPUP_PICK], yes: false, pick: true },
];

/** Yes words with the tails a person adds ("yeah go on", "yes that's right", "yep send it", "yes undo it"). */
const YES_TAILS = ['yeah go on', 'yes go for it', "yes that's right", 'yep send it', 'yes undo it', 'yeah remove it', 'yes forget it all',
  'yes delete everything', 'yes save it please', 'yes start it', 'yeah go for it', 'yes please mate', 'yh go on', 'yup do it', 'aye go on then',
  'yes!!', 'Yes 👍', 'YES', 'yep split it with jay', 'ok sure', 'yeah sure thing', 'yes i do', 'sure go ahead', 'yes, that works'];
const NO_TAILS = ['nah leave it', 'no thanks mate', 'no i dont', 'nope not now', 'no, keep it'];
const OPTIONS = ['1', '1 please', '1 pls', 'number 1 please', 'option 1', 'the first one', 'first one', 'first', 'one', '1st', '2', 'the second one',
  'number two', '#1', '1.'];
const ALL = [...YES_WORDS, ...NO_WORDS, ...YES_TAILS, ...NO_TAILS, ...OPTIONS];

describe('C2: the stale-answer check reads with the SAME reader as every handler', () => {
  it('every yes, no and option phrase a handler takes is a bare answer', () => {
    for (const t of ALL) expect(bareAnswer(t), t).toBe(true);
    for (const t of ALL) {
      const r = parseRules(t, { today: '2026-11-11', flow: { type: 'split' } as never });
      const takes = r.intent.type === 'confirm' || r.intent.type === 'decline' || (r.intent.type === 'answer' && !!r.intent.optionKey);
      if (takes) expect(bareAnswer(t), t).toBe(true);
      if (answerOf(t)) expect(bareAnswer(t), t).toBe(true);
    }
  });

  // One test per flow: every phrase above, sent after a nudge, changes nothing (the question is asked again, or let go in one line).
  it.each(FLOWS)('$name: no yes, no or option phrase acts after a nudge', async ({ setup }) => {
    const base = await play(setup);
    const acted: string[] = [];
    for (const t of ALL) {
      const out = await play([...setup, NUDGE, t]);
      const diff = changed(base.s, out.s);
      if (diff.length) acted.push(`${t}: ${diff.join(', ')}`);
    }
    expect(acted).toEqual([]);
  }, 120_000);

  it('the reviewer\'s goal-pick by name after a nudge asks again ("italy holiday", "holiday")', async () => {
    for (const [setup, t] of [[CANCEL_PICK, 'italy holiday'], [TOPUP_PICK, 'holiday']] as const) {
      const { acted, out } = await actionsAfter([setup], [NUDGE, t]);
      expect(acted, t).toEqual([]);
      expect(last(out), t).toMatch(/Which goal/);
    }
  });
});

describe('C1: a failed turn never re-opens a question something was sent after', () => {
  it.each(FLOWS)('$name: nudge, "yes"/"1" whose reply fails, then "yes"/"1": nothing acts', async ({ setup, yes }) => {
    const a = yes ? 'yes' : '1';
    const { acted } = await actionsAfter(setup, [NUDGE, { fail: a }, a]);
    expect(acted).toEqual([]);
  });
  it.each(FLOWS)('$name: nudge, a failed other text, then "yes"/"1": nothing acts', async ({ setup, yes }) => {
    const a = yes ? 'yes' : '1';
    const { acted } = await actionsAfter(setup, [NUDGE, { fail: 'what can I spend today?' }, a]);
    expect(acted).toEqual([]);
  });
  it.each(FLOWS)('$name: reminder, two failed turns, then "yes"/"1": nothing acts', async ({ setup, yes }) => {
    const a = yes ? 'yes' : '1';
    const { acted } = await actionsAfter(setup, [REMIND, { fail: 'hi' }, { fail: 'hello' }, a]);
    expect(acted).toEqual([]);
  });
  it.each(FLOWS)('$name: a failed text about something else, then "yes"/"1": nothing acts (that text would have let it go)', async ({ setup, yes }) => {
    const a = yes ? 'yes' : '1';
    const { acted } = await actionsAfter(setup, [{ fail: 'show my goals' }, a]);
    expect(acted).toEqual([]);
  });
  it('the retry still works: split read-back, "yes" whose reply fails, "yes" again saves it (N3)', async () => {
    const o = await play([SPLIT, { fail: 'yes' }, 'yes']);
    expect(splits(o.s)).toBe(1);
  });
  it('send money: nudge, a failed "yes", "yes": no payment; nudge, failed turn, failed turn, "yes": no payment', async () => {
    expect((await playSend(['NUDGE', { fail: 'yes' }, 'yes'])).payments).toBe(0);
    expect((await playSend(['NUDGE', { fail: 'what can I spend today?' }, 'yes'])).payments).toBe(0);
    expect((await playSend(['NUDGE', { fail: 'hi' }, { fail: 'hello' }, 'yes'])).payments).toBe(0);
    expect((await playSend([{ fail: 'what can I spend today?' }, 'yes'])).payments).toBe(0);
  });
});

describe('C3: an inline reply skips the "sent since" check only on the bubble that asked the open flow', () => {
  it.each(FLOWS)('$name: nudge, inline "yes"/"1" to the NUDGE: nothing acts', async ({ setup, yes }) => {
    const { acted } = await actionsAfter(setup, [NUDGE, { inlineTo: 'Heads up', text: yes ? 'yes' : '1' }]);
    expect(acted).toEqual([]);
  });
  it('split: nudge, inline "yes" to the read-back itself: saved (the one exception)', async () => {
    const o = await play([SPLIT, NUDGE, { inlineTo: 'Shall I save it?', text: 'yes' }]);
    expect(splits(o.s)).toBe(1);
  });
  it('send money: nudge, inline "yes" to the nudge: no payment, the closed line; to the read-back: no payment, asked again', async () => {
    const r = await playSend(['NUDGE', { inlineTo: 'Heads up', text: 'yes' }]);
    expect(r.payments).toBe(0);
    expect(r.replies.at(-1)).toBe(interruptCopy.SENT_SINCE_SEND);
    // (Owner test, 21 Nov 2026, brain/shelf.ts: a reply to the read-back itself picks it back up, and it is asked again before anything.)
    const back = await playSend(['NUDGE', { inlineTo: 'Jay', text: 'yes' }]);
    expect(back.payments).toBe(0);
    expect(back.replies.at(-1)?.startsWith(interruptCopy.RESUME_SEND)).toBe(true);
  });
});

describe('H2: "yes send £20 to jay" at a closed send read-back', () => {
  it('is a new send (its own question), never a spend labelled "YES SEND", never a payment', async () => {
    const r = await playSend(['NUDGE', 'yes send £20 to jay']);
    expect(r.payments).toBe(0);
    expect(r.w.s().txns.filter((t) => t.type === 'cash_manual')).toHaveLength(0);
    expect(r.w.s().flow?.type).toBe('send_money');
    expect(r.replies.at(-1)).not.toMatch(/Got it/);
  });
});

describe('H3: a plain, clear yes to the question just asked works the first time', () => {
  const QUICK = ['yeah go on', 'yes go for it', 'yh', "yes that's right", 'yeh', 'ye', 'yup', 'yass', 'go on', 'go for it', 'do it', "that's right",
    'correct', 'sounds good', 'perfect', 'please do', 'yes please', 'yep', 'aye', 'of course'];
  it.each(QUICK)('split read-back, "%s": saved', async (t) => {
    const o = await play([SPLIT, t]);
    expect(splits(o.s)).toBe(1);
  });
  it.each(['yep send it', 'yes send it', 'yeah send it please', 'yes', 'yh', 'send it'])('send read-back, "%s": the payment link', async (t) => {
    const r = await playSend([t]);
    expect(r.payments).toBeGreaterThan(0);
  });
  it('a text not understood while a question is open asks that question again; the flow is never dropped silently', async () => {
    const o = await play([SPLIT, 'qwerty']);
    expect(last(o)).toContain(SPLIT_ASK);
    expect(o.s.flow?.type).toBe('split');
    const after = await play([SPLIT, 'qwerty', 'yes']);
    expect(splits(after.s)).toBe(1);
  });
});

describe('M1: "forget everything" while a split is open', () => {
  it('lets the split go in one line and asks the forget question; the yes forgets, the split is never saved', async () => {
    const o = await play(['remember that rent is 850', SPLIT, 'forget everything']);
    expect(last(o)).toContain("I've let the split question go");
    expect(last(o)).toMatch(/Reply yes to forget all of it\./);
    const y = await play(['remember that rent is 850', SPLIT, 'forget everything', 'yes']);
    expect(notes(y.s)).toBe(0);
    expect(splits(y.s)).toBe(0);
  });
});

describe('item 11 (LOW)', () => {
  it('split, a menu, then "yes": the menu is asked again, never "That question timed out"', async () => {
    const o = await play([SPLIT, MENU, 'yes']);
    expect(last(o)).not.toBe(interruptCopy.TIMED_OUT);
    expect(last(o)).toContain('Did you mean');
    expect(o.s.flow?.type).toBe('clarify');
  });
  it('send read-back, nudge, "yep send it": the "I\'d sent you something else since" line', async () => {
    const r = await playSend(['NUDGE', 'yep send it']);
    expect(r.replies.at(-1)).toBe(interruptCopy.SENT_SINCE_SEND);
    expect(r.payments).toBe(0);
  });
  it('gibberish: "Llwchwr" is a word (w counts as a vowel); "qwerty" and "Aaaaaa" stay keyboard mashing', () => {
    expect(gibberish('Llwchwr')).toBe(false);
    expect(gibberish('cwmbran')).toBe(false);
    expect(gibberish('qwerty')).toBe(true);
    expect(gibberish('Aaaaaa')).toBe(true);
  });
});

describe('N4 leftovers: the payer is never named in a conditional or across ";"', () => {
  it('conditional earlier in the clause, ";" / ":" / " - " split clauses', async () => {
    const p = await person({ goals: TWO });
    const snap = refresh(p.s(), p.clock.now());
    const payer = snap.analysis.incomes.find((s) => s.label === 'J Smith')!;
    const m = formatMoney(payer.typicalAmount);
    const back = (t: string) => payerNamesBack(t, p.s(), snap);
    expect(back(`If you think someone paid you ${m} by mistake, tell your bank.`)).toBe(`If you think someone paid you ${m} by mistake, tell your bank.`);
    expect(back(`Your landlord takes ${m}; someone pays you on Friday.`)).toBe(`Your landlord takes ${m}; someone pays you on Friday.`);
    expect(back(`Check whether someone paid you ${m} twice.`)).toBe(`Check whether someone paid you ${m} twice.`);
    expect(back(`Rent: ${m} - someone pays you on Friday.`)).toBe(`Rent: ${m} - someone pays you on Friday.`);
    // (Still named where it is plainly them.)
    expect(back(`Someone pays you ${m} on Friday.`)).toBe(`J Smith pays you ${m} on Friday.`);
  });
});

describe('the reviewer\'s sequences, kept', () => {
  const SEQS: [string, Step[], (o: Played) => void][] = [
    ['b00 split, nudge, "aye": not saved', [SPLIT, NUDGE, 'aye'], (o) => expect(splits(o.s)).toBe(0)],
    ['d05 goal, nudge, "agreed": no Bike', [GOAL, NUDGE, 'agreed'], (o) => expect(bike(o.s)).toBe(false)],
    ['c06 undo, nudge, "let\'s do it": lunch kept', [...UNDO, NUDGE, "let's do it"], (o) => expect(cash(o.s)).toHaveLength(1)],
    ['m10 menu, nudge, "1 pls": nothing logged', [MENU, NUDGE, '1 pls'], (o) => expect(cash(o.s)).toHaveLength(0)],
    ['m11 menu, nudge, "number 1 please": nothing logged', [MENU, NUDGE, 'number 1 please'], (o) => expect(cash(o.s)).toHaveLength(0)],
    ['e02 split, nudge, failed turn, yes: not saved', [SPLIT, NUDGE, { fail: 'what can I spend today?' }, 'yes'], (o) => expect(splits(o.s)).toBe(0)],
    ['e03 goal, nudge, failed turn, 1: no Bike', [GOAL, NUDGE, { fail: 'what can I spend today?' }, '1'], (o) => expect(bike(o.s)).toBe(false)],
    ['e04 menu, reminder, failed turn, 1: nothing logged', [MENU, REMIND, { fail: 'show my goals' }, '1'], (o) => expect(cash(o.s)).toHaveLength(0)],
    ['e05 undo, nudge, failed turn, yes: lunch kept', [...UNDO, NUDGE, { fail: 'show my goals' }, 'yes'], (o) => expect(cash(o.s)).toHaveLength(1)],
    ['i10 split, nudge, inline yes to the nudge: not saved', [SPLIT, NUDGE, { inlineTo: 'Heads up', text: 'yes' }], (o) => expect(splits(o.s)).toBe(0)],
    ['l02 split, "yeah go on": saved', [SPLIT, 'yeah go on'], (o) => expect(splits(o.s)).toBe(1)],
    ['l07 split, nudge, yes (re-ask), yes: saved', [SPLIT, NUDGE, 'yes', 'yes'], (o) => expect(splits(o.s)).toBe(1)],
    ['t11 split, forget everything, yes: forgot, split never saved', ['remember that rent is 850', SPLIT, 'forget everything', 'yes'], (o) => { expect(notes(o.s)).toBe(0); expect(splits(o.s)).toBe(0); }],
    ['model question then "yes" after a split: closed, not saved', [SPLIT, MODEL_Q, 'yes'], (o) => expect(splits(o.s)).toBe(0)],
    ['two goals kept by a stale "1" to cancel', [CANCEL_PICK, NUDGE, '1 please'], (o) => { expect(activeGoals(o.s)).toBe(2); expect(saved(o.s)).toBe(10000); }],
  ];
  it.each(SEQS)('%s', async (_n, steps, check) => check(await play(steps)));
  it('w01 send read-back, nudge, "yep send it": closed, no payment; w03 failed other text, yes: no payment', async () => {
    expect((await playSend(['NUDGE', 'yep send it'])).payments).toBe(0);
    expect((await playSend([{ fail: 'what can I spend today?' }, 'yes'])).payments).toBe(0);
  });
  it('the not-current guard line still answers an inline yes to an older, different question', async () => {
    const o = await play([GOAL, SPLIT, { inlineTo: 'Bike', text: '1' }]);
    expect(last(o)).toBe(INLINE_NOT_CURRENT_LINE);
  });
});
