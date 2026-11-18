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
export { TEXTS };

const SPEND_PENCE: Partial<Record<Kind, number>> = { yes_spend: 600, spend: 700, spend_q: 700 };
const ASKS: Kind[] = ['yes_q', 'no_q', 'question'];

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
  ['forget everything', 'S', () => viaPerson(['remember that rent is 850', 'forget everything'], 'Reply yes to forget', (b, a) => (a.memories ?? []).filter((m) => m.status === 'active').length < (b.memories ?? []).filter((m) => m.status === 'active').length, () => false)],
  ['owe read-back', 'A', () => viaPerson(['Sam owes me £20'], 'Shall I save it?', (b, a) => (a.splits ?? []).length > (b.splits ?? []).length, (a) => a.flow?.type === 'split')],
  ['"did you mean" menu', 'B', () => viaPerson(["couldn't resist £8 on sweets at tesco"], 'Did you mean', (b, a) => manual(a, 800) > manual(b, 800), (a) => a.flow?.type === 'clarify')],
  ['bank-duplicate question', 'A', () => viaPerson(['spent £12 on lunch'], 'from your bank?', (b, a) => manual(a, 1200) < manual(b, 1200) && manual(a, 1500) === manual(b, 1500), (a) => a.flow?.type === 'same_payment', (st, w) => {
    st.txns.push({ id: 'tl_pret', date: toLocalIsoDay(w.clock.now(), timeZoneFor(st.profile)), amount: -1200, description: 'PRET A MANGER', counterparty: 'Pret A Manger', type: 'card', category: 'Food', account: 'acc_chase_cur' });
  })],
  // (Asked after a split is saved, "How should people pay you back?": details or a link are its answer; none of these texts saves any.)
  ['payee details question', 'B', () => viaPerson(['split £48 dinner with jay', 'yes'], 'How should people pay you back', (b, a) => !b.payee && !!a.payee, () => false)],
  ['send-money read-back', 'S', async () => {
    const w = await world();
    await w.say('send £20 to Jay for dinner');
    await w.say(DETAILS);
    // (Merge M3, MR1a section 6: payment CREATE calls only, the approval links; one text makes at most one.)
    const pays = () => w.paths('/payment_initiation/payment/create').length;
    let before = 0;
    return { say: async (t) => { before = pays(); const r = await sayAll(w, t); await w.flush(); return r; }, s: () => w.s(),
      applied: () => { const n = pays() - before; if (n > 1) throw new Error(`${n} payments from one text`); return n === 1; }, open: (a) => a.flow?.type === 'send_money', prompt: 'YES' };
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
];

/** By the principles: does the open item's own yes (or, for a set-up question, its no too) apply? */
function wantApplied(cls: Cls, kind: Kind, noAnswers: boolean): boolean {
  if (cls === 'S') return kind === 'yes'; // (send money: only the strict YES; "yes and …", "yes sorry…" get the one plain-YES ask)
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
      if (applied !== wantApplied(cls, kind, !!o.noAnswers)) bad.push(applied ? 'applied' : 'not applied');
      if (applied && o.value) {
        const want = ['no', 'no_q', 'no_amount'].includes(kind) ? 'no' : 'yes';
        if (o.value(after) !== want) bad.push(`recorded as ${o.value(after)}, not ${want}`);
      }
      const pence = SPEND_PENCE[kind];
      if (pence !== undefined && manual(after, pence) - manual(before, pence) !== 1) bad.push(`spend logged ${manual(after, pence) - manual(before, pence)}x`);
      if (kind === 'no_amount' && manual(after, 3000) !== manual(before, 3000)) bad.push('£30 logged');
      if (kind === 'correction' && after.txns.length > before.txns.length) bad.push('new spend logged');
      if (out.length === 0) bad.push('no reply');
      if (new Set(out).size !== out.length) bad.push('a message twice');
      if (ASKS.includes(kind) && !/this week|over|left/.test(out.join('\n'))) bad.push('question not answered');
      // (Principle 5: an item still open, when its question is said again, is said last. A set-up question waits quietly under an
      // unrelated text by design (round 3, group 1: asked again by the next reminder), so it is not required here.)
      const says = (m: string) => (typeof o.prompt === 'string' ? m.includes(o.prompt) : o.prompt.test(m));
      if (o.open(after) && out.some(says) && !says(out.at(-1) ?? '')) bad.push('open item not asked last');
      // (A flow left open is never left silent: its question is said again in this reply, unless the text was its own answer.)
      if (o.open(after) && cls !== 'S' && !o.noAnswers && !/set-up/.test(name) && !out.some(says) && !['question', 'yes_q', 'no_q'].includes(kind)) bad.push('flow kept open, not asked again');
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
