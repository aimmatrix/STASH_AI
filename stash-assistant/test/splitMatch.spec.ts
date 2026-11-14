// Task 11.4, the pure rules: which share a credit pays (engine/splitMatch.ts), the nudge timing ported from
// _shared/splitReminderLogic.ts at 1b789c56, and how an answer to a split_paid question is read (engine/answers.ts).
import { describe, expect, it } from 'vitest';
import {
  decodeSplitAsk, encodeSplitAsk, isNudgeDue, matchCredit, MAX_NUDGES, nameAgreement, nudgeDue, refInText, SPLIT_MATCH_DAYS,
  type CreditIn, type OpenShare, type SplitAsk,
} from '../src/engine/splitMatch';
import { matchFreeText, YES_NO_KINDS } from '../src/engine/answers';
import { nextQuestion } from '../src/engine/questions';
import { QUESTION_OPTION_KEYS, type Question } from '../src/types';
import * as copy from '../src/copy/splitPaid';
import { checkMessage } from '../src/copy/format';

const DAY = '2026-11-09';
const share = (o: Partial<OpenShare> = {}): OpenShare => ({
  splitId: 'sp_1', ref: 'STASH-AB2C', name: 'Jay', owedMinor: 2000, leftMinor: 2000, createdDay: DAY, createdAt: `${DAY}T12:00:00.000Z`, spendKnown: true, ...o,
});
const priya = (o: Partial<OpenShare> = {}) => share({ ref: 'STASH-DE3F', name: 'Priya', ...o });
// Re-review 3: a bank transfer the engine reads as from a person, unless a test says otherwise.
const credit = (o: Partial<CreditIn> = {}): CreditIn => ({ amount: 2000, date: DAY, text: 'JAY OKAFOR', payer: 'JAY OKAFOR', transfer: true, person: true, ...o });

describe('a reference in the bank text', () => {
  it('with or without the dash or a space, any case, as a whole word', () => {
    for (const t of ['STASH-AB2C', 'J OKAFOR STASH-AB2C', 'stash ab2c dinner', 'REF STASHAB2C', 'stash-ab2c.']) expect(refInText(t, 'STASH-AB2C'), t).toBe(true);
    for (const t of ['STASH-AB2CD', 'XSTASH-AB2C', 'STASH-AB2', 'AB2C', 'STASH--AB2C', '']) expect(refInText(t, 'STASH-AB2C'), t).toBe(false);
    expect(refInText('STASH-AB2C', 'not a ref')).toBe(false);
  });
});

describe('the payer name against the first name', () => {
  it('full, initial only, or none', () => {
    expect(nameAgreement('JAY OKAFOR', 'Jay')).toBe('full');
    expect(nameAgreement('OKAFOR JAY', 'jay')).toBe('full');
    expect(nameAgreement('MR JAY O', 'Jay')).toBe('full');
    expect(nameAgreement('J OKAFOR', 'Jay')).toBe('initial');
    expect(nameAgreement('JAYDEN OKAFOR', 'Jay')).toBe('none'); // a longer name is not the same name
    expect(nameAgreement('MUM', 'Jay')).toBe('none');
    expect(nameAgreement('JAY OKAFOR', '')).toBe('none');
  });
});

describe('SURE: only a reference with the exact amount, or one exact amount with the full first name', () => {
  it('the reference and the exact amount left, whatever the name', () => {
    const m = matchCredit(credit({ text: 'J OKAFOR STASH-AB2C', payer: 'J OKAFOR' }), [share(), priya()]);
    expect(m).toEqual({ kind: 'sure', share: share() });
  });
  it('the reference with what is LEFT (a part already paid)', () => {
    const s = share({ leftMinor: 1000 });
    expect(matchCredit(credit({ amount: 1000, text: 'STASH-AB2C', payer: 'SOMEONE' }), [s])).toEqual({ kind: 'sure', share: s });
  });
  it('exactly one open share of that amount, and a person-shaped bank name has the first name: SURE (run 8, owner answer 146, replacing N3)', () => {
    const s = share();
    expect(matchCredit(credit(), [s, priya({ leftMinor: 1500, owedMinor: 1500 })])).toEqual({ kind: 'sure', share: s });
  });
});

describe('NOT SURE: asks, never guesses', () => {
  it('two £20 shares and one £20 credit asks (about the name that agrees best)', () => {
    expect(matchCredit(credit({ text: 'J OKAFOR', payer: 'J OKAFOR' }), [priya(), share()])).toMatchObject({ kind: 'ask', why: 'two', share: { name: 'Jay' } });
    // Even with the full name: two shares of that amount is never sure.
    expect(matchCredit(credit(), [share(), share({ splitId: 'sp_2', ref: 'STASH-GH4J', createdAt: `${DAY}T13:00:00.000Z` })])).toMatchObject({ kind: 'ask', why: 'two', share: { splitId: 'sp_1' } });
  });
  it('a name that does not agree, or only an initial', () => {
    expect(matchCredit(credit({ text: 'J OKAFOR', payer: 'J OKAFOR' }), [share()])).toMatchObject({ kind: 'ask', why: 'name' });
    expect(matchCredit(credit({ text: 'MUM', payer: 'MUM' }), [share()])).toMatchObject({ kind: 'ask', why: 'name' });
  });
  it('a part amount from someone whose name agrees', () => {
    expect(matchCredit(credit({ amount: 1000 }), [share()])).toMatchObject({ kind: 'ask', why: 'part' });
    expect(matchCredit(credit({ amount: 1000, payer: 'J OKAFOR', text: 'J OKAFOR' }), [share()])).toMatchObject({ kind: 'ask', why: 'part' });
  });
  it('a reference with the wrong amount (more or less than left)', () => {
    expect(matchCredit(credit({ amount: 2500, text: 'STASH-AB2C' }), [share()])).toMatchObject({ kind: 'ask', why: 'ref_amount' });
    expect(matchCredit(credit({ amount: 500, text: 'STASH-AB2C' }), [share()])).toMatchObject({ kind: 'ask', why: 'ref_amount' });
  });
  it('the split had a spend that can no longer be found: never sure, by reference or by name (11.1 reviewer note)', () => {
    const lost = share({ spendKnown: false });
    expect(matchCredit(credit({ text: 'STASH-AB2C' }), [lost])).toMatchObject({ kind: 'ask', why: 'spend_lost' });
    expect(matchCredit(credit(), [lost])).toMatchObject({ kind: 'ask', why: 'spend_lost' });
  });
});

describe('not a share at all: the normal money-in rules', () => {
  it('an amount alone, with no name, never matches a smaller part', () => {
    expect(matchCredit(credit({ amount: 1000, payer: 'MUM', text: 'MUM' }), [share()])).toEqual({ kind: 'none' });
  });
  it('more than any share, with no reference', () => {
    expect(matchCredit(credit({ amount: 2500 }), [share()])).toEqual({ kind: 'none' });
  });
  it('a credit from before the split was made, or more than SPLIT_MATCH_DAYS after it', () => {
    expect(matchCredit(credit({ date: '2026-11-08' }), [share()])).toEqual({ kind: 'none' });
    expect(SPLIT_MATCH_DAYS).toBe(30);
    expect(matchCredit(credit({ date: '2026-12-09' }), [share()])).toEqual({ kind: 'sure', share: share() }); // (146: the name and amount agree)
    expect(matchCredit(credit({ date: '2026-12-10' }), [share()])).toEqual({ kind: 'none' });
  });
  it('nothing left to pay, no shares, or money out', () => {
    expect(matchCredit(credit(), [share({ leftMinor: 0 })])).toEqual({ kind: 'none' });
    expect(matchCredit(credit(), [])).toEqual({ kind: 'none' });
    expect(matchCredit(credit({ amount: -2000 }), [share()])).toEqual({ kind: 'none' });
  });
});

describe('nudge timing, ported from splitReminderLogic.ts', () => {
  const created = '2026-11-09T12:00:00.000Z';
  const at = (days: number) => Date.parse(created) + days * 86_400_000;
  it('first after 3 days, then every 7, at most 3', () => {
    expect(isNudgeDue({ now: at(2.99), createdAt: created, lastSentAt: null, sentCount: 0 })).toBe(false);
    expect(isNudgeDue({ now: at(3), createdAt: created, lastSentAt: null, sentCount: 0 })).toBe(true);
    const last = new Date(at(3)).toISOString();
    expect(isNudgeDue({ now: at(9.99), createdAt: created, lastSentAt: last, sentCount: 1 })).toBe(false);
    expect(isNudgeDue({ now: at(10), createdAt: created, lastSentAt: last, sentCount: 1 })).toBe(true);
    expect(MAX_NUDGES).toBe(3);
    expect(isNudgeDue({ now: at(400), createdAt: created, lastSentAt: last, sentCount: 3 })).toBe(false);
    expect(isNudgeDue({ now: at(400), createdAt: 'nonsense', lastSentAt: null, sentCount: 0 })).toBe(false);
  });
  it('one share at a time, the oldest bill first', () => {
    const a = { splitId: 'sp_new', ref: 'STASH-AB2C', createdAt: '2026-11-05T12:00:00.000Z', nudges: 0 };
    const b = { splitId: 'sp_old', ref: 'STASH-DE3F', createdAt: '2026-11-01T12:00:00.000Z', nudges: 0 };
    expect(nudgeDue([a, b], at(0))?.splitId).toBe('sp_old');
    expect(nudgeDue([{ ...b, nudges: 3 }], at(30))).toBeUndefined();
  });
});

describe('the question record', () => {
  const ask: SplitAsk = { t: 'match', s: 'sp_1', r: 'STASH-AB2C', name: 'Jay', label: 'dinner', cur: 'GBP', owed: 2000, left: 2000, key: 'split_paid:match:c1', c: 'c1', amt: 2000, payer: 'J OKAFOR', why: 'name', net: true };
  it('round-trips; anything else reads as no record (and marks nothing)', () => {
    expect(decodeSplitAsk(encodeSplitAsk(ask))).toEqual(ask);
    for (const s of ['J OKAFOR', 'split:', 'split:{', 'split:{"t":"other"}', 'split:{"t":"match","s":"x","r":"y","name":"n","key":"k","owed":1,"left":1}']) expect(decodeSplitAsk(s), s).toBeNull();
  });
  it('the words: one question mark, no banned word, to the penny', () => {
    expect(copy.matchPrompt(ask)).toBe("£20 came in from J OKAFOR. Is this from Jay? I'll mark it paid."); // run 8 task 17.1
    expect(copy.matchPrompt({ ...ask, why: 'spend_lost' })).toBe('£20 came in from J OKAFOR. Is that Jay\'s £20 for dinner?');
    expect(copy.matchPrompt({ ...ask, amt: 1050 })).toBe('£10.50 came in from J OKAFOR. Is that part of Jay\'s £20 for dinner?');
    expect(copy.claimPrompt(ask)).toBe("Jay says they've paid the £20 for dinner. Has it arrived?");
    expect(copy.nudgePrompt({ ...ask, label: 'gig' })).toBe('Has Jay paid the £20 for the gig?');
    expect(copy.cameIn({ name: 'Jay', amount: 2000, label: 'dinner', currency: 'GBP' })).toBe("Jay's £20 for dinner came in.");
    for (const t of [copy.matchPrompt(ask), copy.claimPrompt(ask), copy.nudgePrompt(ask), copy.answerNote(ask, true), copy.answerNote(ask, false),
      copy.answerNote({ ...ask, t: 'nudge', fwd: 'Dinner, £20. Pay me here: https://x.example/s/t/STASH-AB2C' }, false)]) {
      expect(checkMessage(t, 'question'), t).toEqual([]);
    }
    // A yes with nothing to net says nothing about spending.
    expect(copy.answerNote({ ...ask, net: false, why: 'spend_lost' }, true)).toBe("I've marked Jay's £20 for dinner as paid.");
    // Run 8 task 17.1: a yes to "Is this from Jay?" from a name that does not agree also says it is remembered.
    expect(copy.answerNote({ ...ask, net: false }, true)).toBe("I've marked Jay's £20 for dinner as paid. Next time J OKAFOR pays, I'll know it's Jay.");
    expect(copy.answerNote(ask, true)).toMatch(/comes off your spending/);
  });
});

describe('reading the answer', () => {
  const q = (): Question => ({
    id: 'q_split_paid_x', kind: 'split_paid', subjectId: 'split:{}', prompt: 'Has Jay paid the £20?', allowFreeText: true, impactWeekly: 0, status: 'asked',
    options: QUESTION_OPTION_KEYS.split_paid.map((k) => ({ key: k.key, label: k.meaning, effect: { type: 'none' } })),
  });
  it('a plain yes is a repayment; a no, "not yet", "hasn\'t" leave it open; anything else is not understood', () => {
    expect(YES_NO_KINDS.has('split_paid')).toBe(true);
    for (const t of ['yes', 'yep', 'yes they did', 'paid', 'it has', "it's arrived", 'came in', "they've paid", '1']) expect(matchFreeText(q(), t), t).toEqual({ optionKey: '1' });
    for (const t of ['no', 'nope', 'not yet', "hasn't", "they haven't paid", 'not paid', 'something else', 'still waiting', '2']) expect(matchFreeText(q(), t), t).toEqual({ optionKey: '2' });
    for (const t of ['maybe', 'what?', 'jay', 'I think so possibly']) expect(matchFreeText(q(), t), t).toBeNull();
    // Rework round 1: a yes with a part word or an amount is not a plain yes.
    for (const t of ['yes some of it', 'yes partly', 'yes 10', 'yes half of it', 'yeah most of it', 'yes, he paid me back half', 'yes but not all']) expect(matchFreeText(q(), t), t).toBeNull();
  });
  it('is never picked as a question on its own, only to ride a message (carry)', () => {
    const waiting = { ...q(), status: 'queued' as const };
    expect(nextQuestion([waiting])).toBeUndefined();
    expect(nextQuestion([waiting], { carry: true })?.id).toBe(waiting.id);
  });
});
