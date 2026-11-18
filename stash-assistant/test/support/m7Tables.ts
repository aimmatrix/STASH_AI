// Merge round M7 (18 Nov 2026): review MR4a's two tables and 17 open items, kept as tests. The lists are the reviewer's own
// (mr4a-scratch/mr4a/lists4.ts, unchanged); the openers are its harness's (mr4a/h.ts OPENERS, the same steps). Signatures are
// written here, never computed from the code under test: `applied` is every piece of money state a reply could change (spends, goals,
// splits, memories, questions ANSWERED, payee saved, owes, sends, rules); `state` adds the open flow, the payee offer and the asks.
import { vi } from 'vitest';
import { person, setUpQuestion } from './reviewX4';
import { toLocalIsoDay, createClock, londonAt } from '../../src/clock';
import { timeZoneFor } from '../../src/bank/countries';
import { createStore } from '../../src/store/store';
import { createRecordingSender } from '../../src/transport/outbox';
import { handleInbound } from '../../src/brain/router';
import { refresh } from '../../src/brain/context';
import { settleSplits } from '../../src/brain/splitPaid';
import { newSplitToken } from '../../src/split/token';
import { signUp } from './signUp';
import type { Deps, UserState } from '../../src/types';

/** Anything applied, logged or recorded. */
export function appliedSig(s: UserState, o: { skipCash?: number } = {}): string {
  const txns = s.txns.filter((t) => !(o.skipCash !== undefined && t.type === 'cash_manual' && -t.amount === o.skipCash)).map((t) => `${t.amount}:${t.description}:${t.date}:${t.type}`).sort();
  const goals = s.goals.map((g) => `${g.name}:${g.status}:${(g as { saved?: number }).saved ?? ''}:${(g as { target?: number }).target ?? ''}`).sort();
  const splits = (s.splits ?? []).map((x) => `${x.label}:${x.totalMinor}:` + x.people.map((p) => `${p.name}:${p.owedMinor}:${p.status}:${p.paidMinor ?? 0}`).join(',')).sort();
  const mem = (s.memories ?? []).filter((m) => m.status === 'active').length;
  const qs = s.questions.filter((q) => q.status === 'answered').map((q) => `${q.id}=${JSON.stringify(q.answer ?? null)}`).sort();
  return JSON.stringify({ txns, goals, splits, mem, qs, payee: !!(s as { payee?: unknown }).payee, owes: JSON.stringify((s as { owes?: unknown[] }).owes ?? []),
    sends: `${(s.sends ?? []).length}/${(s.scheduledSends ?? []).length}`, rules: (s.rules ?? []).length, paused: !!s.profile.paused });
}
/** applied, plus what is open: the flow, the payee offer, the goal / split / wish asks, the asked and skipped questions. */
export function stateSig(s: UserState): string {
  const f = s.flow as unknown as { type?: string; awaiting?: string } | undefined;
  return JSON.stringify({ a: appliedSig(s), flow: f ? `${f.type}:${f.awaiting ?? ''}` : '-', offer: !!s.bank?.payeeOffer, goalAsk: s.goalAsk?.kind ?? '-', splitAsk: !!s.splitAsk,
    wish: !!s.wishAsk, qs: s.questions.filter((q) => q.status !== 'answered').map((q) => `${q.id}:${q.status}`).sort() });
}
/** The cash spends logged with this amount (pence). */
export const cashOf = (s: UserState, pence: number) => s.txns.filter((t) => t.type === 'cash_manual' && -t.amount === pence).length;

export interface Opener { say: (t: string) => Promise<string[]>; s: () => UserState; open: (s: UserState) => boolean; ask: string }
type W = Awaited<ReturnType<typeof person>>;
async function via(steps: string[], open: (s: UserState) => boolean, prep?: (x: UserState, w: W) => void, w0?: W): Promise<Opener> {
  const w = w0 ?? await person();
  if (prep) w.edit((x) => prep(x, w));
  let ask = '';
  for (const s of steps) {
    if (s === '+40min') { w.clock.set(new Date(w.clock.now().getTime() + 40 * 60_000).toISOString()); continue; }
    ask = (await w.asks(s)).join(' // ');
  }
  return { say: (t) => w.asks(t), s: () => w.s(), open, ask };
}
const LONG = 'so basically what happened today was that i went into town with a couple of mates and we wandered around for ages looking at stuff and then in the end i spent 12 on lunch';
/** Has Jay paid? `older`: a set-up question (Sam's) asked two minutes before it, still waiting under it (T4). */
export async function splitPaid(o: { older?: boolean } = {}): Promise<Opener & { olderId?: string }> {
  vi.stubEnv('SPLIT_ENABLED', '1');
  const store = createStore();
  const clock = createClock('2026-11-09T09:00:00Z');
  const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock), baseUrl: 'https://stash.example' };
  const { userId } = await signUp(deps, { name: 'Sam', phone: '+447700900123', personaId: 'sam', consent: true });
  const st = store.require(userId);
  for (const q of st.questions) q.status = 'answered';
  st.flags.onboardingQuestionsAsked = 3;
  clock.set(londonAt('2026-11-09', '12:00').toISOString());
  const at = clock.now().toISOString();
  st.txns.push({ id: 'din_1', date: '2026-11-09', amount: -6000, description: 'DISHOOM LONDON', type: 'card', category: 'Food' } as UserState['txns'][number]);
  st.splits = [{ id: 'sp_1', label: 'dinner', currency: 'GBP', totalMinor: 6000, ownShareMinor: 2000,
    people: [{ name: 'Jay', owedMinor: 2000, status: 'open', ref: 'STASH-AB2C' }, { name: 'Priya', owedMinor: 2000, status: 'open', ref: 'STASH-DE3F' }],
    token: newSplitToken(), tokenAt: at, createdDay: '2026-11-09', createdAt: at, spendTxnId: 'din_1' } as NonNullable<UserState['splits']>[number]];
  refresh(st, clock.now()); store.put(st);
  clock.set(londonAt('2026-11-12', '12:00').toISOString());
  const s2 = store.require(userId);
  settleSplits(s2, clock.now());
  const q = s2.questions.filter((x) => x.kind === 'split_paid' && (x.status === 'queued' || x.status === 'asked'))[0];
  const older = o.older ? s2.questions.find((x) => x.kind === 'amount_changed') : undefined;
  if (older) {
    older.status = 'asked'; older.askedAt = new Date(clock.now().getTime() - 2 * 60_000).toISOString();
    store.put(s2);
    await deps.send(userId, 'question', older.prompt);
  }
  q.status = 'asked'; q.askedAt = clock.now().toISOString();
  store.put(s2);
  await deps.send(userId, 'question', q.prompt);
  const step = () => clock.set(new Date(clock.now().getTime() + 60_000).toISOString());
  return { say: async (t) => { step(); return (await handleInbound(deps, { userId, text: t, channel: 'simulator' })).map((m) => m.text); }, s: () => store.require(userId), open: (s) => s.questions.find((y) => y.id === q.id)?.status === 'asked', ask: q.prompt, ...(older ? { olderId: older.id } : {}) };
}
export const OPENERS: Record<string, () => Promise<Opener>> = {
  split: () => via(['split £48 dinner with jay'], (s) => s.flow?.type === 'split'),
  owe: () => via(['Sam owes me £20'], (s) => s.flow?.type === 'split'),
  goal: () => via(['save £300 for a bike by march'], (s) => s.flow?.type === 'goal'),
  undo: () => via(['spent £12 on lunch', '+40min', 'what can i spend today', 'undo'], (s) => s.flow?.type === 'undo_confirm'),
  forget: () => via(['remember that rent is 850', 'forget everything'], (s) => !!s.memories?.some((m) => m.status === 'active')),
  'bank-dup': () => via(['spent £12 on lunch'], (s) => s.flow?.type === 'same_payment', (x, w) => {
    x.txns.push({ id: 'tl_pret', date: toLocalIsoDay(w.clock.now(), timeZoneFor(x.profile)), amount: -1200, description: 'PRET A MANGER', counterparty: 'Pret A Manger', type: 'card', category: 'Food', account: 'acc_chase_cur' } as UserState['txns'][number]);
  }),
  leftover: async () => {
    const w = await person();
    const g = w.s().goals[0];
    w.edit((x) => { x.flow = { type: 'leftover', amount: 2000, goalId: g.id, at: w.clock.now().toISOString() }; });
    const ask = `Move the £20 you didn't spend into ${g.name}?\n1 Yes\n2 No`;
    await w.deps.send(w.userId, 'question', ask);
    return { say: (t) => w.asks(t), s: () => w.s(), open: (s) => s.flow?.type === 'leftover', ask };
  },
  clarify: () => via([LONG], (s) => s.flow?.type === 'clarify'),
  goalconfirm: () => via(['show my goals', 'cancel the first one'], (s) => !!s.goalAsk),
  splitpaid: () => splitPaid(),
  use_bank: async () => {
    const w = await person();
    w.edit((st) => { st.bank = { ...(st.bank ?? { provider: 'truelayer', accounts: [], ownNames: [], status: 'ok' }), payeeOffer: { kind: 'gb_bank', label: 'Monzo', last4: '4821', sealed: 'x' } } as UserState['bank']; st.flow = { type: 'payee', awaiting: 'use_bank', at: w.clock.now().toISOString() } as UserState['flow']; });
    const ask = 'Use your Monzo account ending 4821 for people to pay you back?';
    await w.deps.send(w.userId, 'question', ask);
    return { say: (t) => w.asks(t), s: () => w.s(), open: (s) => s.flow?.type === 'payee' && (s.flow as { awaiting: string }).awaiting === 'use_bank', ask };
  },
  ...Object.fromEntries(([['sam', 'amount_changed'], ['priya', 'variable_income'], ['priya', 'duplicate_sub'], ['alex', 'large_one_off'], ['alex', 'missing_payment'], ['jay', 'maybe_refund']] as const)
    .map(([p, k]) => [`setup ${k}`, async (): Promise<Opener> => {
      const { w, q } = await setUpQuestion(p, k);
      return { say: (t) => w.asks(t), s: () => w.s(), open: (s) => s.questions.find((y) => y.id === q.id)?.status === 'asked', ask: q.prompt };
    }])),
};
export const ITEMS = Object.keys(OPENERS);

// The reviewer's two lists, unchanged (lists4.ts).
export const NOTCLEAR: string[] = [
  // joiner + something that is not a sure spend of its own (10)
  'yes, can you wait', 'yes and remind me later', 'yes, and send £5 to jay', 'yes and pay jay £10', 'yes, plus split it with sam',
  'yes, and add £50 to holiday', 'yes, also cancel netflix', 'yes and undo the last one', 'yes, and change it to £30', 'yes. remind me tomorrow',
  // joiner + a spend that is not "one sure spend today" (10)
  'yes, and £5 coffee yesterday', 'yes, and £5 coffee and £3 bus', 'yes, and spent £5', 'yes and £40', 'yes, and got paid £500',
  'yes, and £5 refund from tesco', 'yes, and topped up £20', 'yes, and £20 to mum', 'yes, and jay £5', 'yes, and £5 for jay',
  // joiner + a spend that is really about the item: its amount or label in another form, or a correction (20)
  'yes, and £48 dinner', 'yes, £48.00 on dinner', 'yes and 48 for dinner', 'yes, £24 each for dinner', 'yes, the meal was £40',
  'yes, about £40 for food', 'yes, more like £40 on food', 'yes, roughly £40 on the meal', 'yes, it was for food £40', 'yes. £40 on food',
  'yes, it was more like £40 for the meal', 'yes, closer to £40 for food', 'yes, £40 for the food', 'yes, £15 for food', 'yes, lunch was £15',
  'yes, £20 to holiday', 'yes, £900 currys', 'yes, £12.99 netflix', 'yes, i do £40 for food', 'yes, rather £40 on food',
  // a code-answerable question that is really about the item (12)
  'yes how much is it', 'yes how much will that leave me', 'yes what is the total', 'yes how much will i have left', 'yes how much would i have left', 'yes what would my week be',
  'yes how much is the split', 'yes how much each', 'yes what is my share', 'yes how much is left if i do', 'yes whats my balance after', 'yes am i over budget then',
  // filler + doubt (14)
  'yes thanks but not sure', 'yes please, hmm', 'yes mate, wait', 'yes of course, no', 'yes sure, maybe', 'yes cheers, i think', 'yes great, actually no',
  'ok cool but hold on', 'yes lol jk', 'yes sounds good, or not', 'yes thats fine, unless', 'yes perfect, later', 'yeah go on then, nah', 'yes totally not sure',
  // allow-listed phrases in an order / combination that changes the meaning (16)
  'yes no worries not', 'yes not at all, no', 'yes not a problem no', 'yes no problem, never mind', "yes i don't mind, no", 'yes why not no',
  'yes cant complain, cant afford it', 'yes not bad not sure', 'yes no rush no thanks', 'yes no doubt no', "yes don't worry, cancel", 'yes keep it',
  'yes keep them', "yes don't worry", 'yes nothing else, no', 'yes no more than that, no',
  // emoji and emoticon mixes (18)
  'yes 👍👎', 'yes 👍 🤔', 'yes 👍🏽❌', '👍 but no', '👍?', '👍 wait', '✅ ❌', 'yes 🙏😬', 'yes 😊 not sure',
  'yes ❤️‍🩹', 'yes 🤦‍♂️', 'yes 🙂 hmm', 'yes :) :/', 'yes :D jk', 'yes 👌 maybe', '👌 but wait', 'yes 1️⃣', 'yes 🤷‍♀️',
];
// (ii) ordinary British yes / no WITH something harmless after it. A = a yes, N = a no.
export const ORDINARY2: [string, 'A' | 'N'][] = [
  ['yes please mate', 'A'], ['yeah go on then', 'A'], ["yes that's fine thanks", 'A'], ['ok cool', 'A'], ['yeah sounds good to me', 'A'],
  ['yes do it', 'A'], ['yes go ahead and save it', 'A'], ['yes save it', 'A'], ['yes log it', 'A'], ['yes add it', 'A'],
  ['yes send the link', 'A'], ['yes and thanks for the reminder', 'A'], ['yes, going out friday', 'A'], ["yes, I'm at uni", 'A'], ['ok £12 lunch and £3 bus', 'A'],
  ['yes please', 'A'], ['yes thanks', 'A'], ['yeah cheers mate', 'A'], ['yes ta', 'A'], ['yep cheers', 'A'],
  ['yes please thank you', 'A'], ['yes that would be great', 'A'], ['yes that would be lovely', 'A'], ["yeah that's right", 'A'], ["yes that's correct", 'A'],
  ['yes spot on', 'A'], ['yep all good', 'A'], ['yes all good thanks', 'A'], ['yeah that works for me', 'A'], ['yes perfect thanks', 'A'],
  ['yes lovely thanks', 'A'], ['yes brilliant', 'A'], ['yeah nice one', 'A'], ['yes sounds great', 'A'], ['yeah go for it', 'A'],
  ['yes crack on', 'A'], ['ok thanks', 'A'], ['okay great', 'A'], ['ok no problem', 'A'], ['yes no worries', 'A'],
  ['yeah why not', 'A'], ['yes definitely', 'A'], ['yeah defo', 'A'], ['yes 100%', 'A'], ['yes please x', 'A'],
  ['yes 😊', 'A'], ['yeah 👍🏼', 'A'], ['Yes please!', 'A'], ['yes sorry just seen this', 'A'], ['yes sorry for the late reply', 'A'],
  ['yes sorry was at work', 'A'], ['yes i think so', 'A'], ['yes, cheers', 'A'], ['yep, do it', 'A'], ['yes thank you so much', 'A'],
  ['yeah ok then', 'A'], ['sure, go ahead', 'A'], ["yes that's it", 'A'], ['yes confirm', 'A'], ['yes go on', 'A'],
  ['yes mate cheers', 'A'], ['yes ta very much', 'A'], ['yes please, that would be great', 'A'], ['yeah that sounds good', 'A'], ['yes that is fine', 'A'],
  ['yeah sure thing', 'A'], ['yes do that', 'A'], ['yes please do', 'A'], ['yes go for it please', 'A'], ['yes, that works', 'A'],
  ['no thanks', 'N'], ["no thanks i'm good", 'N'], ['nah not today', 'N'], ['no cancel it', 'N'], ["no don't save it", 'N'],
  ['no leave it as it is', 'N'], ['nah thanks mate', 'N'], ['no not now thanks', 'N'], ['no not yet', 'N'], ['no leave it', 'N'],
  ['no skip it', 'N'], ['no ta', 'N'], ["nah i'm alright", 'N'], ["no i'm ok thanks", 'N'], ['nope not today', 'N'],
  ['no sorry', 'N'], ['no, not now', 'N'], ["no it's fine", 'N'], ["no don't bother", 'N'], ['no need thanks', 'N'],
  ["no i haven't", 'N'], ["no i don't", 'N'], ["no it isn't", 'N'], ['nah all good', 'N'], ['no keep it', 'N'],
  ["no don't", 'N'], ['nah leave it thanks', 'N'], ['no thank you', 'N'], ['no not this time thanks', 'N'], ['no, thank you though', 'N'],
];
