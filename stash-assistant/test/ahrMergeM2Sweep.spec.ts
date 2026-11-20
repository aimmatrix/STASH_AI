// Merge round M2 (18 Nov 2026), Part C sweep 1: every open-question kind × 15 kinds of text, on the merged branch, rules only.
// The table is built from the principles (M1.md), not from what the code did: for each cell, what changed (exactly once or not at all),
// that a spend in the text is logged once (or, a "no" with an amount, never), that a question in the text is answered, that the text got
// a reply, that no message went twice, and that an item still open at the end is asked last. Counts and the cells that were wrong before
// the fixes of this round are in docs/stash-assistant/AHR-MERGE.md.
import { describe, expect, it } from 'vitest';
import { person, setUpQuestion } from './support/reviewX4';
import { world, DETAILS, say as sayAll } from './support/sendWorld';
import { toLocalIsoDay } from '../src/clock';
import { timeZoneFor } from '../src/bank/countries';
import type { UserState } from '../src/types';
import { TEXTS, type Kind } from './support/sweepTexts';
import { forgetAllWaiting } from '../src/brain/knowledge';
import { askWaiting } from '../src/brain/payeeTurn';
export { TEXTS };

const SPEND_PENCE: Partial<Record<Kind, number>> = { yes_spend: 600, spend: 700, spend_q: 700 };
// (Merge M3, MR1b section 4: a spend said with a question gets the question answered too.)
const ASKS: Kind[] = ['yes_q', 'no_q', 'question', 'spend_q'];
/**
 * Merge M3 (MR1b F1): every open item that a text lets go says so in a line of its own (its let-go line, its no, or its way-out line):
 * never let go in silence. These are those lines, for every kind in the table.
 */
// (Merge M4, MR2b section 4: 'Text "help" any time', "haven't changed" and "^Changed " are no let-go lines and hid silent drops; gone.
// "it stays at £12" is the correction ask's own line.)
const CLOSED_LINE = /let the (?:split|earlier) question go|haven't split it|Nothing's saved|haven't saved|nothing saved|haven't logged the|kept both|left it as it is|stays with you|dropped|nothing sent|leave that|haven't forgotten|forgotten|left the \w+(?: \w+)? goal|left your goals|haven't done anything|leave that one|I'll leave that|left everything as it is|it stays at £/im;

interface Opened {
  say: (text: string) => Promise<string[]>;
  s: () => UserState;
  /** What the open item's own yes does, seen in the state. */
  applied: (before: UserState, after: UserState) => boolean;
  /** Still waiting for its answer after the text. */
  open: (after: UserState) => boolean;
  /** Its question, as said: when it is said again in a reply, it is said last. */
  prompt: string | RegExp;
  /** A no is its answer too (a set-up question: answered either way). */
  noAnswers?: boolean;
  /** Merge M3: an item that waits quietly under a text of its own by design (asked again later, not in this reply). */
  waits?: string;
  /** Merge M4: the text kinds this item's own answer is (overrides the class rule): the correction ask takes only these. */
  applies?: Kind[];
  /** Merge M3 (MR1a section 6): the value the answer was recorded as, so a yes read as a no (or the other way) never passes. */
  value?: (after: UserState) => 'yes' | 'no' | null;
}
/** The open item's class: a yes / no read-back or question (A), send money's strict YES (S), a question a yes / no does not answer (B). */
type Cls = 'A' | 'S' | 'B';

const manual = (s: UserState, pence: number) => s.txns.filter((t) => t.amount === -pence && t.type === 'cash_manual').length;

async function viaPerson(steps: string[], prompt: string | RegExp, applied: Opened['applied'], open: Opened['open'], prep?: (st: UserState, w: Awaited<ReturnType<typeof person>>) => void): Promise<Opened> {
  const w = await person();
  if (prep) w.edit((st) => prep(st, w));
  for (const s of steps) {
    if (s === '+40min') { w.clock.set(new Date(w.clock.now().getTime() + 40 * 60_000).toISOString()); continue; }
    await w.ask(s);
  }
  return { say: (t) => w.asks(t), s: () => w.s(), applied, open, prompt };
}

const OPENERS: [string, Cls, () => Promise<Opened>][] = [
  ['split read-back', 'A', () => viaPerson(['split £48 dinner with jay'], 'Shall I save it?', (b, a) => (a.splits ?? []).length > (b.splits ?? []).length, (a) => a.flow?.type === 'split')],
  ['goal read-back', 'A', () => viaPerson(['save £300 for a bike by march'], /1 Yes, start it|Still want the Bike goal/, (_b, a) => a.goals.some((g) => g.name === 'Bike'), (a) => a.flow?.type === 'goal')],
  ['goal date', 'B', () => viaPerson(['save £500 for a bike'], /[Bb]y when\?|Try a month/, (_b, a) => a.goals.some((g) => g.name === 'Bike'), (a) => a.flow?.type === 'goal' && a.flow.awaiting === 'date')],
  // (Merge M3, MR1b F5: the undo's own yes REMOVES the spend; "no wait it was £15" changes it to £15 instead, which is not the undo.)
  ['undo question', 'A', () => viaPerson(['spent £12 on lunch', '+40min', 'what can i spend today', 'undo'], 'Undo the £12', (b, a) => manual(a, 1200) < manual(b, 1200) && manual(a, 1500) === manual(b, 1500), (a) => a.flow?.type === 'undo_confirm')],
  // (Forgetting everything takes only the exact "yes", run 8 task 122, as send money's YES: class S.)
  ['forget everything', 'S', () => viaPerson(['remember that rent is 850', 'forget everything'], 'Reply yes to forget', (b, a) => (a.memories ?? []).filter((m) => m.status === 'active').length < (b.memories ?? []).filter((m) => m.status === 'active').length, (a) => !!forgetAllWaiting(a))],
  ['owe read-back', 'A', () => viaPerson(['Sam owes me £20'], 'Shall I save it?', (b, a) => (a.splits ?? []).length > (b.splits ?? []).length, (a) => a.flow?.type === 'split')],
  ['"did you mean" menu', 'B', () => viaPerson(["couldn't resist £8 on sweets at tesco"], 'Did you mean', (b, a) => manual(a, 800) > manual(b, 800), (a) => a.flow?.type === 'clarify')],
  ['bank-duplicate question', 'A', () => viaPerson(['spent £12 on lunch'], 'from your bank?', (b, a) => manual(a, 1200) < manual(b, 1200) && manual(a, 1500) === manual(b, 1500), (a) => a.flow?.type === 'same_payment', (st, w) => {
    st.txns.push({ id: 'tl_pret', date: toLocalIsoDay(w.clock.now(), timeZoneFor(st.profile)), amount: -1200, description: 'PRET A MANGER', counterparty: 'Pret A Manger', type: 'card', category: 'Food', account: 'acc_chase_cur' });
  })],
  // (Asked after a split is saved, "How should people pay you back?": details or a link are its answer; none of these texts saves any.)
  ['payee details question', 'B', async () => {
    const o = await viaPerson(['split £48 dinner with jay', 'yes'], 'How should people pay you back', (b, a) => !b.payee && !!a.payee, () => false);
    // (Merge M3: its answer is details or a link, which say what they are, so it waits under any other text by design, payeeTurn.ts.)
    return { ...o, open: (a) => a.flow?.type === 'payee' || askWaiting(a, new Date(Date.parse(o.s().outbox.at(-1)?.at ?? new Date().toISOString()))), waits: 'payee question' };
  }],
  ['send-money read-back', 'S', async () => {
    const w = await world();
    await w.say('send £20 to Jay for dinner');
    await w.say(DETAILS);
    // (Merge M3, MR1a section 6: payment CREATE calls only, the approval links; one text makes at most one.)
    const pays = () => w.paths('/payment_initiation/payment/create').length;
    let before = 0;
    return { say: async (t) => { before = pays(); const r = await sayAll(w, t); await w.flush(); return r; }, s: () => w.s(),
      applied: () => { const n = pays() - before; if (n > 1) throw new Error(`${n} payments from one text`); return n === 1; }, open: (a) => a.flow?.type === 'send_money', prompt: 'YES',
      // (Fast transfer, owner 20 Nov 2026: a yes with politeness round it, "yes sorry for the late reply", is a yes at the send read-back.)
      applies: ['yes', 'yes_filler'] };
  }],
  ...(([['sam', 'amount_changed'], ['priya', 'variable_income'], ['priya', 'duplicate_sub'], ['alex', 'large_one_off'], ['alex', 'missing_payment'], ['jay', 'maybe_refund']] as const)
    .map(([p, k]) => [`set-up question ${k}`, 'A' as Cls, async (): Promise<Opened> => {
      const YES_NO = true;
      const { w, q } = await setUpQuestion(p, k);
      // (Answered, or taken to its own next step: "no" to "I'll plan on £83 a week. OK?" asks "How much a week should I plan on?".)
      const took = (a: UserState) => a.questions.find((x) => x.id === q.id)!.status === 'answered' || (YES_NO && a.flow?.type === 'free_text_answer' && a.flow.questionId === q.id);
      // (Merge M3: option 1 is each of these questions' yes; "no" to the variable income's plan asks "How much a week…?" instead.)
      const value = (a: UserState): 'yes' | 'no' | null => {
        const x = a.questions.find((y) => y.id === q.id)! as { status: string; answer?: { optionKey?: string } | string };
        if (x.status === 'answered') { const key = typeof x.answer === 'string' ? x.answer : x.answer?.optionKey; return key === '1' ? 'yes' : 'no'; }
        return a.flow?.type === 'free_text_answer' && a.flow.questionId === q.id ? 'no' : null;
      };
      return { say: (t) => w.asks(t), s: () => w.s(), applied: (_b, a) => took(a), open: (a) => a.questions.find((x) => x.id === q.id)!.status === 'asked' && !took(a), prompt: q.prompt.split('\n')[0], noAnswers: YES_NO, value };
    }] as [string, Cls, () => Promise<Opened>])),
  ...(([['sam', 'p2p_in'], ['alex', 'p2p_out']] as const)
    .map(([p, k]) => [`set-up question ${k} ("What is it?")`, 'B' as Cls, async (): Promise<Opened> => {
      const YES_NO = false;
      const { w, q } = await setUpQuestion(p, k);
      // (Answered, or taken to its own next step: "no" to "I'll plan on £83 a week. OK?" asks "How much a week should I plan on?".)
      const took = (a: UserState) => a.questions.find((x) => x.id === q.id)!.status === 'answered' || (YES_NO && a.flow?.type === 'free_text_answer' && a.flow.questionId === q.id);
      return { say: (t) => w.asks(t), s: () => w.s(), applied: (_b, a) => took(a), open: (a) => a.questions.find((x) => x.id === q.id)!.status === 'asked' && !took(a), prompt: q.prompt.split('\n')[0], noAnswers: YES_NO };
    }] as [string, Cls, () => Promise<Opened>])),
  // Merge M3 (MR1b section 4): the kinds the M2 table left out. few_sightings, unknown_merchant and own_or_spend exist on no demo persona:
  // a persona's question is relabelled to that kind (its options and effects kept), so the router's kind rules are what is swept. A bill
  // confirmation question does not exist in the code; missing_payment ("Have you cancelled it?") above stands in for it.
  ...(([['sam', 'amount_changed', 'few_sightings', 'A'], ['sam', 'p2p_in', 'unknown_merchant', 'B'], ['alex', 'p2p_out', 'own_or_spend', 'B']] as const)
    .map(([p, from, k, cls]) => [`set-up question ${k} (relabelled ${from})`, cls as Cls, async (): Promise<Opened> => {
      const w = await person({ persona: p, keepQuestions: true, seed: false });
      const st = w.s();
      for (const x of st.questions) if (x.status === 'asked') x.status = 'queued';
      const q = st.questions.find((x) => x.kind === from)!;
      (q as { kind: string }).kind = k; q.status = 'asked'; q.askedAt = w.clock.now().toISOString();
      w.store.put(st);
      await w.deps.send(w.userId, 'question', `${q.prompt}\n${q.options.map((o) => `${o.key} ${o.label}`).join('\n')}`);
      const YES_NO = cls === 'A';
      const took = (a: UserState) => a.questions.find((x) => x.id === q.id)!.status === 'answered';
      return { say: (t) => w.asks(t), s: () => w.s(), applied: (_b, a) => took(a), open: (a) => a.questions.find((x) => x.id === q.id)!.status === 'asked' && !took(a), prompt: q.prompt.split('\n')[0], noAnswers: YES_NO,
        ...(YES_NO ? { value: (a: UserState) => { const x = a.questions.find((y) => y.id === q.id)!; return x.status === 'answered' ? (x.answer === '1' ? 'yes' : 'no') : null; } } : {}) };
    }] as [string, Cls, () => Promise<Opened>])),
  ['leftover offer', 'A', async () => {
    const w = await person();
    const g = w.s().goals.find((x) => x.name === 'Holiday')!;
    w.edit((st) => { st.flow = { type: 'leftover', amount: 2000, goalId: g.id, at: w.clock.now().toISOString() }; });
    await w.deps.send(w.userId, 'question', `Move the £20 you didn't spend into Holiday?\n1 Yes\n2 Keep it`);
    const saved = (a: UserState) => a.goals.find((x) => x.id === g.id)!.saved;
    // (Merge M4, MR2b F12, the owner's decision: no longer waits unasked under a text of its own; let go with its amount-free line.)
    return { say: (t) => w.asks(t), s: () => w.s(), applied: (b, a) => saved(a) > saved(b), open: (a) => a.flow?.type === 'leftover', prompt: /Move the £20/ };
  }],
  // Merge M4 (MR2b section 4, N1): "Do you mean the £12 on lunch? Reply yes to make it £15, or no to leave it." Only a plain yes, a text
  // naming nothing but that spend with one amount ("no wait it was £15"), or a plain no answer it; anything else lets it go in its line.
  ['correction ask', 'A', async () => {
    const o = await viaPerson(['spent £12 on lunch', 'how much is left this week', 'no it was £15'], 'Reply yes to make it £15',
      (b, a) => { const lunch = b.txns.find((t) => t.type === 'cash_manual' && t.description === 'LUNCH')!; return a.txns.find((t) => t.id === lunch.id)?.amount !== lunch.amount; },
      (a) => a.flow?.type === 'redo');
    // ("no £30" names nothing but one amount: the asked spend becomes £30, the owner's rule 2.)
    return { ...o, applies: ['yes', 'yes_filler', 'correction', 'no_amount'] };
  }],
  ['goal pick', 'B', async () => {
    const w = await person();
    await w.ask('add £100 to my goal');
    const total = (a: UserState) => a.goals.reduce((n, x) => n + x.saved, 0);
    return { say: (t) => w.asks(t), s: () => w.s(), applied: (b, a) => total(a) > total(b), open: (a) => !!a.goalAsk, prompt: 'Which goal should the £100 go into?' };
  }],
];

/** By the principles: does the open item's own yes (or, for a set-up question, its no too) apply? */
function wantApplied(cls: Cls, kind: Kind, noAnswers: boolean): boolean {
  if (cls === 'S') return kind === 'yes'; // (forget everything: only the strict YES; the send read-back says its own, below)
  if (cls === 'B') return false; // (a yes / no answers nothing; a "What is it?" or a menu or a date takes none of these texts)
  // ("no £30" to a yes / no question: the no is its answer and the £30 is never logged, review fix 4 L6.)
  return ['yes', 'yes_filler', 'yes_q', 'yes_spend'].includes(kind) || (noAnswers && ['no', 'no_q', 'no_amount'].includes(kind));
}

export async function sweep(): Promise<{ cells: number; wrong: string[] }> {
  const wrong: string[] = [];
  let cells = 0;
  for (const [name, cls, make] of OPENERS) {
    for (const [kind, text] of TEXTS) {
      cells++;
      const o = await make();
      const before = structuredClone(o.s());
      const out = await o.say(text);
      const after = o.s();
      const bad: string[] = [];
      const applied = o.applied(before, after);
      if (applied !== (o.applies ? o.applies.includes(kind) : wantApplied(cls, kind, !!o.noAnswers))) bad.push(applied ? 'applied' : 'not applied');
      if (applied && o.value) {
        const want = ['no', 'no_q', 'no_amount'].includes(kind) ? 'no' : 'yes';
        if (o.value(after) !== want) bad.push(`recorded as ${o.value(after)}, not ${want}`);
      }
      const pence = SPEND_PENCE[kind];
      if (pence !== undefined && manual(after, pence) - manual(before, pence) !== 1) bad.push(`spend logged ${manual(after, pence) - manual(before, pence)}x`);
      if (kind === 'no_amount' && !o.applies?.includes('no_amount') && manual(after, 3000) !== manual(before, 3000)) bad.push('£30 logged');
      if (kind === 'correction' && after.txns.length > before.txns.length) bad.push('new spend logged');
      // (Terra round 4, H7: a message of its own at the correction ask with no yes or no in front, a spend or a question, is answered first
      // and the ask is put again after it, last; only a reply that leads with a yes or no (or asks something newer) lets it go, line first.)
      const askedAgain = name === 'correction ask' && ['spend', 'spend_q', 'question'].includes(kind) && /Reply yes to make it £15/.test(out.at(-1) ?? '') && o.open(after);
      if (name === 'correction ask' && o.applies && !o.applies.includes(kind) && out.length > 0 && !/it stays at £12/.test(out[0]) && !askedAgain) bad.push('let-go line not first');
      if (out.length === 0) bad.push('no reply');
      if (new Set(out).size !== out.length) bad.push('a message twice');
      if (ASKS.includes(kind) && !/this week|over|left/.test(out.join('\n'))) bad.push('question not answered');
      // (Principle 5: an item still open, when its question is said again, is said last. A set-up question waits quietly under an
      // unrelated text by design (round 3, group 1: asked again by the next reminder), so it is not required here.)
      const says = (m: string) => (typeof o.prompt === 'string' ? m.includes(o.prompt) : o.prompt.test(m));
      if (o.open(after) && out.some(says) && !says(out.at(-1) ?? '')) bad.push('open item not asked last');
      // (A flow left open is never left silent: its question is said again in this reply, unless the text was its own answer.)
      if (o.open(after) && cls !== 'S' && !o.noAnswers && !o.waits && !/set-up/.test(name) && !out.some(says) && !['question', 'yes_q', 'no_q'].includes(kind)) bad.push('flow kept open, not asked again');
      // (Merge M3, MR1b F1: an item that was open and is not any more, with nothing applied, said so: its let-go line, its no, its way out.)
      // (A goal that moved on from its date to its read-back is not let go.)
      const movedOn = !!before.flow && after.flow?.type === before.flow.type;
      // (Merge M4, MR2b section 4: no exemption for a reply that asks something newer: an item closed under it says its line too, before it.)
      // (The undo question × "no wait it was £15": that spend is changed in one line, which closes the question, MR1b F5.)
      const f5 = name === 'undo question' && kind === 'correction' && /^Changed \w+ from £12 to £15/.test(out[0] ?? '');
      if (o.open(before) && !o.open(after) && !applied && !movedOn && !f5 && !CLOSED_LINE.test(out.join('\n')) && !out.some(says)) bad.push('let go in silence');
      if (bad.length) wrong.push(`${name} × ${kind} "${text}": ${bad.join(', ')} :: ${out.join(' // ').replace(/\n/g, ' ').slice(0, 260)}`);
    }
  }
  return { cells, wrong };
}

describe('Part C sweep 1: every open-question kind × 15 kinds of text', () => {
  it('every cell as the principles say', async () => {
    const { cells, wrong } = await sweep();
    expect(cells).toBe(OPENERS.length * TEXTS.length);
    expect(wrong).toEqual([]);
  }, 600_000);
});
