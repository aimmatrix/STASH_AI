// Merge round M6 (18 Nov 2026): review MR3a's two tables, kept as tests (the reviewer's lists, its 15 open items and its expectations,
// unchanged: test/support/m6Lists.ts). Unlike the M4 tables, the state signature is the WHOLE money state, so an extra spend, a goal
// change, a new split or a new flow fails a cell too (MR3a section 7: finding 5 passed because extra spends were ignored).
import { person, setUpQuestion } from './reviewX4';
import { toLocalIsoDay } from '../../src/clock';
import { timeZoneFor } from '../../src/bank/countries';
import type { UserState } from '../../src/types';

/** Everything a reply could change: every spend, every goal's money, splits, memories, every question's answer, payee, the open flow. */
export function moneySig(s: UserState): string {
  const cash = s.txns.filter((t) => t.type === 'cash_manual').map((t) => `${-t.amount}:${t.description}`).sort();
  const goals = s.goals.map((g) => `${g.name}:${g.status}:${(g as { saved?: number }).saved ?? ''}:${(g as { target?: number }).target ?? ''}`).sort();
  // (Each split by its people's names, shares and states: never its random link token.)
  const splits = (s.splits ?? []).map((x) => ((x as { people?: { name: string; owedMinor?: number; status?: string }[] }).people ?? []).map((p) => `${p.name}:${p.owedMinor}:${p.status}`).join(',')).sort();
  const mem = (s.memories ?? []).filter((m) => m.status === 'active').length;
  const qs = s.questions.map((q) => `${q.id}:${q.status === 'answered' ? `answered=${JSON.stringify(q.answer ?? null)}` : 'open'}`).sort();
  const payee = `${!!(s as { payee?: unknown }).payee}/${!!s.bank?.payeeOffer}`;
  return JSON.stringify({ cash, goals, splits, mem, qs, payee, txns: s.txns.length });
}

export interface Opener { say: (t: string) => Promise<string[]>; s: () => UserState; open: (s: UserState) => boolean; flow: string | undefined }
async function via(steps: string[], open: (s: UserState) => boolean, prep?: (x: UserState, w: Awaited<ReturnType<typeof person>>) => void): Promise<Opener> {
  const w = await person();
  if (prep) w.edit((x) => prep(x, w));
  for (const s of steps) {
    if (s === '+40min') { w.clock.set(new Date(w.clock.now().getTime() + 40 * 60_000).toISOString()); continue; }
    await w.ask(s);
  }
  return { say: (t) => w.asks(t), s: () => w.s(), open, flow: w.s().flow?.type };
}
/** MR3a's 15 open items (mr3a/run.ts), the same steps. */
export const OPENERS: Record<string, () => Promise<Opener>> = {
  split: () => via(['split £48 dinner with jay'], (s) => s.flow?.type === 'split'),
  owe: () => via(['Sam owes me £20'], (s) => s.flow?.type === 'split'),
  goal: () => via(['save £300 for a bike by march'], (s) => s.flow?.type === 'goal'),
  undo: () => via(['spent £12 on lunch', '+40min', 'what can i spend today', 'undo'], (s) => s.flow?.type === 'undo_confirm'),
  forget: () => via(['remember that rent is 850', 'forget everything'], () => false),
  'bank-dup': () => via(['spent £12 on lunch'], (s) => s.flow?.type === 'same_payment', (x, w) => {
    x.txns.push({ id: 'tl_pret', date: toLocalIsoDay(w.clock.now(), timeZoneFor(x.profile)), amount: -1200, description: 'PRET A MANGER', counterparty: 'Pret A Manger', type: 'card', category: 'Food', account: 'acc_chase_cur' } as UserState['txns'][number]);
  }),
  leftover: async () => {
    const w = await person();
    const g = w.s().goals[0];
    w.edit((x) => { x.flow = { type: 'leftover', amount: 2000, goalId: g.id, at: w.clock.now().toISOString() }; });
    await w.deps.send(w.userId, 'question', `Move the £20 you didn't spend into ${g.name}?\n1 Yes\n2 No`);
    return { say: (t) => w.asks(t), s: () => w.s(), open: (s) => s.flow?.type === 'leftover', flow: 'leftover' };
  },
  correction: () => via(['spent £12 on lunch', 'how much is left this week', 'no it was £15'], (s) => s.flow?.type === 'redo'),
  use_bank: async () => {
    const w = await person();
    w.edit((st) => { st.bank = { ...(st.bank ?? { provider: 'truelayer', accounts: [], ownNames: [], status: 'ok' }), payeeOffer: { kind: 'gb_bank', label: 'Monzo', last4: '4821', sealed: 'x' } } as UserState['bank']; st.flow = { type: 'payee', awaiting: 'use_bank', at: w.clock.now().toISOString() } as UserState['flow']; });
    await w.deps.send(w.userId, 'question', 'Use your Monzo account ending 4821 for people to pay you back?');
    return { say: (t) => w.asks(t), s: () => w.s(), open: (s) => s.flow?.type === 'payee' && (s.flow as { awaiting: string }).awaiting === 'use_bank', flow: 'payee' };
  },
  ...Object.fromEntries(([['sam', 'amount_changed'], ['priya', 'variable_income'], ['priya', 'duplicate_sub'], ['alex', 'large_one_off'], ['alex', 'missing_payment'], ['jay', 'maybe_refund']] as const)
    .map(([p, k]) => [`setup ${k}`, async (): Promise<Opener> => {
      const { w, q } = await setUpQuestion(p, k);
      return { say: (t) => w.asks(t), s: () => w.s(), open: (s) => s.questions.find((y) => y.id === q.id)?.status === 'asked', flow: undefined };
    }])),
};

/** The forget-everything ask takes only the strict yes: these texts forget (written out, never computed from the code under test). */
export const FORGETS = new Set(['yes', 'Yes', 'YES', 'yes!', 'yes.', 'yes 👍', 'yes 👍🏽']);

/** A no applied at use_bank leaves the offer and asks how to be paid; a yes keeps the offered account. Read off the state. */
export function payeeAwaiting(s: UserState): string {
  return s.flow?.type === 'payee' ? (s.flow as { awaiting: string }).awaiting : '-';
}
