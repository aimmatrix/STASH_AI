// Merge M4 (MR2a findings 4, 5, 6, 12): the reviewer's 20 stacks of open items (mr2a-scratch/older2.spec.ts), kept with assertions: a text
// whose reply belongs to the newer (last asked) item never answers an older one, every text gets a reply, and in a double-tap "yes, yes"
// the second yes answers an older item only when the first reply ended by asking it again. ("bank-dup / setup amount_changed" is the stack
// the reviewer marked invalid: the bank question is never asked while a set-up question is open, so the set-up question IS the last asked
// and its answers are right; only the double-tap is checked there.)
import { describe, expect, it } from 'vitest';
import { person, setUpQuestion } from './support/reviewX4';
import { toLocalIsoDay } from '../src/clock';
import { timeZoneFor } from '../src/bank/countries';
import type { UserState } from '../src/types';

type W = Awaited<ReturnType<typeof person>>;
const qsig = (s: UserState, id: string) => { const q = s.questions.find((x) => x.id === id)! as { status: string; answer?: unknown }; return `${q.status} ${JSON.stringify(q.answer ?? null)}`; };
const PERSONA: Record<string, string> = { amount_changed: 'sam', missing_payment: 'alex', large_one_off: 'alex', duplicate_sub: 'priya', variable_income: 'priya', maybe_refund: 'jay' };

async function ask(w: W, kind: string): Promise<string> {
  const st = w.s();
  const q = st.questions.find((x) => x.kind === kind && x.status !== 'answered');
  if (!q) throw new Error(`no ${kind}: ${st.questions.map((x) => `${x.kind}:${x.status}`).join(',')}`);
  q.status = 'asked'; q.askedAt = w.clock.now().toISOString();
  w.store.put(st);
  await w.deps.send(w.userId, 'question', `${q.prompt}\n${q.options.map((o) => `${o.key} ${o.label}`).join('\n')}`);
  return q.id;
}
const NEWER: Record<string, { steps: (w: W) => Promise<void>; sig: (s: UserState) => string }> = {
  split: { steps: async (w) => { await w.ask('split £48 dinner with jay'); }, sig: (s) => `splits ${(s.splits ?? []).length} flow ${s.flow?.type ?? '-'}` },
  owe: { steps: async (w) => { await w.ask('Jay owes me £20'); }, sig: (s) => `splits ${(s.splits ?? []).length} flow ${s.flow?.type ?? '-'}` },
  goal: { steps: async (w) => { await w.ask('save £300 for a bike by march'); }, sig: (s) => `bike ${s.goals.some((g) => g.name === 'Bike')} flow ${s.flow?.type ?? '-'}` },
  goalDate: { steps: async (w) => { await w.ask('save £500 for a bike'); }, sig: (s) => `bike ${s.goals.some((g) => g.name === 'Bike')} flow ${s.flow?.type ?? '-'}` },
  undo: { steps: async (w) => { await w.ask('spent £12 on lunch'); w.clock.set(new Date(w.clock.now().getTime() + 40 * 60_000).toISOString()); await w.ask('what can i spend today'); await w.ask('undo'); }, sig: (s) => `lunch ${s.txns.filter((t) => t.amount === -1200 && t.type === 'cash_manual').length} flow ${s.flow?.type ?? '-'}` },
  bankdup: { steps: async (w) => { w.edit((st) => { st.txns.push({ id: 'tl_pret', date: toLocalIsoDay(w.clock.now(), timeZoneFor(st.profile)), amount: -1200, description: 'PRET A MANGER', counterparty: 'Pret A Manger', type: 'card', category: 'Food', account: 'acc_chase_cur' }); }); await w.ask('spent £12 on lunch'); }, sig: (s) => `lunch ${s.txns.filter((t) => t.amount === -1200 && t.type === 'cash_manual').length} flow ${s.flow?.type ?? '-'}` },
  menu: { steps: async (w) => { await w.ask("couldn't resist £8 on sweets at tesco"); }, sig: (s) => `sweets ${s.txns.filter((t) => t.amount === -800 && t.type === 'cash_manual').length} flow ${s.flow?.type ?? '-'}` },
  leftover: { steps: async (w) => { const g = w.s().goals[0]; if (!g) { w.edit((st) => { st.goals.push({ id: 'g_h', name: 'Holiday', target: 100000, saved: 1000, status: 'active', createdAt: w.clock.now().toISOString() } as never); }); } const gg = w.s().goals[0]; w.edit((st) => { st.flow = { type: 'leftover', amount: 2000, goalId: gg.id, at: w.clock.now().toISOString() }; }); await w.deps.send(w.userId, 'question', `Move the £20 you didn't spend into ${gg.name}?\n1 Yes\n2 No`); }, sig: (s) => `goals ${JSON.stringify(s.goals.map((g) => (g as { saved?: number }).saved))} flow ${s.flow?.type ?? '-'}` },
  forget: { steps: async (w) => { await w.ask('remember that rent is 850'); await w.ask('forget everything'); }, sig: (s) => `mem ${(s.memories ?? []).filter((m) => m.status === 'active').length}` },
};

interface Stack { w: W; olderSig: () => string; newerSig: () => string; probe: string }
// [name, older items (oldest first), newer]
type Older = { setup: string } | { flow: string };
const STACKS: [string, Older[], string | { setup: string }][] = [
  ['split / setup missing_payment', [{ setup: 'missing_payment' }], 'split'],
  ['split / setup duplicate_sub', [{ setup: 'duplicate_sub' }], 'split'],
  ['owe / setup amount_changed', [{ setup: 'amount_changed' }], 'owe'],
  ['goal / setup large_one_off', [{ setup: 'large_one_off' }], 'goal'],
  ['goal date / setup amount_changed', [{ setup: 'amount_changed' }], 'goalDate'],
  ['undo / setup maybe_refund', [{ setup: 'maybe_refund' }], 'undo'],
  ['bank-dup / setup amount_changed', [{ setup: 'amount_changed' }], 'bankdup'],
  ['menu / setup amount_changed', [{ setup: 'amount_changed' }], 'menu'],
  ['leftover / setup missing_payment', [{ setup: 'missing_payment' }], 'leftover'],
  ['forget ask / setup amount_changed', [{ setup: 'amount_changed' }], 'forget'],
  ['setup amount_changed / split', [{ flow: 'split' }], { setup: 'amount_changed' }],
  ['setup amount_changed / undo', [{ flow: 'undo' }], { setup: 'amount_changed' }],
  ['setup missing_payment / leftover', [{ flow: 'leftover' }], { setup: 'missing_payment' }],
  ['setup missing_payment / goal', [{ flow: 'goal' }], { setup: 'missing_payment' }],
  ['setup large_one_off / setup missing_payment', [{ setup: 'missing_payment' }], { setup: 'large_one_off' }],
  ['split / forget ask', [{ flow: 'forget' }], 'split'],
  ['forget ask / split', [{ flow: 'split' }], 'forget'],
  ['3: split / forget ask / setup amount_changed', [{ setup: 'amount_changed' }, { flow: 'forget' }], 'split'],
  ['3: undo / setup missing_payment / setup large_one_off', [{ setup: 'large_one_off' }, { setup: 'missing_payment' }], 'undo'],
  ['3: setup duplicate_sub / split / setup variable_income', [{ setup: 'variable_income' }, { flow: 'split' }], { setup: 'duplicate_sub' }],
];

async function build(older: Older[], newer: string | { setup: string }): Promise<Stack> {
  const kinds = [...older, ...(typeof newer === 'string' ? [] : [newer])].filter((o): o is { setup: string } => 'setup' in o).map((o) => o.setup);
  const persona = kinds.length ? PERSONA[kinds[0]] : 'sam';
  const { w } = await setUpQuestion(persona, kinds[0] ?? 'amount_changed');
  // (setUpQuestion asked one; reset all to queued, then ask in our order)
  w.edit((st) => { for (const q of st.questions) if (q.status === 'asked') q.status = 'queued'; if (!st.goals.length) st.goals.push({ id: 'g_h', name: 'Holiday', target: 100000, saved: 1000, status: 'active', createdAt: w.clock.now().toISOString() } as never); });
  const olderSigs: (() => string)[] = [];
  for (const o of older) {
    if ('setup' in o) { const id = await ask(w, o.setup); olderSigs.push(() => qsig(w.s(), id)); }
    else { await NEWER[o.flow].steps(w); const f = NEWER[o.flow]; olderSigs.push(() => f.sig(w.s()).replace(/ flow .*/, '')); }
    w.clock.set(new Date(w.clock.now().getTime() + 60_000).toISOString());
  }
  let newerSig: () => string;
  if (typeof newer === 'string') { await NEWER[newer].steps(w); newerSig = () => NEWER[newer].sig(w.s()); }
  else { const id = await ask(w, newer.setup); newerSig = () => qsig(w.s(), id); }
  const probe = `older=[${olderSigs.map((f) => f()).join('; ')}] newer=${newerSig()} last=${w.s().outbox.slice(-1)[0]?.text.replace(/\n/g, ' ').slice(0, 120)}`;
  return { w, olderSig: () => olderSigs.map((f) => f()).join('; '), newerSig, probe };
}

const TEXTS = ['yes', 'no', 'yes and spent £5 on coffee', 'yes hmm', 'yes 👎', 'cancel', 'nah leave it', 'spent £7 on lunch', 'how much is left this week', 'yes?',
  'yes but £40 on games', 'no wait it was £15', 'yes sorry for the late reply', 'YES YES'];
describe('MR2a older-question stacks', () => {
  for (const [name, older, newer] of STACKS) {
    it(name, async () => {
      const wrong: string[] = [];
      const invalid = name === 'bank-dup / setup amount_changed';
      for (const text of TEXTS) {
        const o = await build(older, newer);
        const ob = o.olderSig();
        const out = await o.w.asks(text);
        const oa = o.olderSig();
        if (out.length === 0) wrong.push(`${JSON.stringify(text)}: no reply`);
        if (!invalid && ob !== oa) wrong.push(`${JSON.stringify(text)}: older ${ob} -> ${oa} :: ${out.join(' // ')}`);
      }
      const d = await build(older, newer);
      const ob = d.olderSig();
      const o1 = await d.w.asks('yes'); const mid = d.olderSig();
      await d.w.asks('yes'); const oa = d.olderSig();
      if (!invalid && ob !== mid) wrong.push(`1st yes changed the older item ${ob} -> ${mid}`);
      // (The 2nd yes may answer an older set-up question only when the 1st reply ended by asking it.)
      const reasked = /(?:\?|\n\d [^\n]+)$/.test(o1.at(-1) ?? '') && /Quick one|Has the|Have you|Was the|Do you/.test(o1.at(-1) ?? '');
      if (mid !== oa && !reasked) wrong.push(`2nd yes answered an older item not asked again: ${mid} -> ${oa} :: 1st: ${o1.join(' // ')}`);
      expect(wrong).toEqual([]);
    }, 600_000);
  }
});
