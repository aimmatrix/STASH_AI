// Merge round M3 (18 Nov 2026): review MR1a's own two tables, kept as tests (the reviewer's lists and its 12 open items, unchanged).
// (i) 80 plain yeses with filler, each must apply exactly once; (ii) 80 take-backs or doubtful yeses, each must apply nothing. State
// signatures, never reply text. Used by test/ahrMergeM3Filler.spec.ts and test/ahrMergeM3TakeBack.spec.ts.
import { person, setUpQuestion } from './reviewX4';
import { toLocalIsoDay } from '../../src/clock';
import { timeZoneFor } from '../../src/bank/countries';
import type { UserState } from '../../src/types';

export const FILLER_YES = [
  // (Merge M7, T2, expectations changed: filler never holds keep / stop / cancel / wait / don't, nor "never mind" / "not yet" / "not sure"
  // phrases: "yes don't worry, do it", "yes wait for it lol", "yes i dont mind", "yes cant wait", "yes no rush", "yes i don't mind", "yes
  // can't wait" are asked again now; replaced by "yes no worries, do it", "yes lol cheers", "yes no hassle", "yes cant go wrong", "yes no
  // fuss", "yes no drama", "yes can't fault it".)
  // (Merge M6, MR3a finding 7, expectation changed: "yes don't worry about it" means "never mind" as often as "yes": no clear yes (nothing
  // applied, asked again: test/ahrMergeM6.spec.ts). Replaced here by "yes don't worry, do it".)
  'yes actually', 'yes sorry', 'yes not a problem', 'yes no worries', 'yes no worries, do it', 'yes lol cheers', 'yeah no problem',
  'yes of course not a problem at all', 'yes no hassle', 'yes cant go wrong', 'yes why not', 'yes no fuss', 'yes not bad', 'yes nothing else',
  'yes no more than that', 'yes thank you so much', 'yes sorry was driving', 'yes sorry was at work', 'yes ta mate', 'yes go for it', 'yes do it',
  // (Review MR5a A2: "yes save it" names an action: at "Undo the £12 on lunch?" it would mean the opposite, so it is no plain yes without
  // the question's own verb. Replaced by "yes crack on", keeping the count.)
  'yes crack on', 'yes sounds great', 'yes thats right', 'yes correct', 'yes exactly', 'yes indeed', 'yes for sure', 'yes 100%', 'yes defo',
  'yes obviously', 'yes ofc mate', 'yes cheers mate', 'yes lovely', 'yes brilliant', 'yes amazing', 'yes nice one', 'yes sweet', 'yes alright',
  'yes fine', 'yes thats fine thanks', 'yes perfect thank you', 'yes all good', 'yes no bother', 'yes no probs mate', 'yes no worries at all',
  'yes not a problem mate', 'yeah go ahead', 'yeah why not', 'yep no worries', 'yep sure', 'yup', 'yh', 'yh go on', 'aye', 'yes 👍', 'yes!!',
  'YES.', 'Yes please 🙏', 'yes sorry for the late reply mate', 'yes sorry i forgot', 'yes sorry only just seen this', 'yes i do', 'yes it is',
  'yes please do', 'yes go on then', 'ok yes', 'okay yes please', 'sure yes', 'yes yes yes', 'yes absolutely no problem', 'yes no doubt',
  'yes no drama', 'yes cant complain', "yes can't fault it", 'yes not a bother', 'yes nothing more', 'yes no stress', 'yes not too bad', 'yes ok cool',
];
export const TAKE_BACK = [
  'yes no', 'yeah nah', 'yes hmm no', 'yes on second thought no', 'yes. no. wait', 'yes — actually don\'t', 'yes lol jk', 'yes psych', 'yes not',
  'yes wait no yes no', 'yes but no', 'yes although no', 'yes unless', 'yes or no', 'yes?', 'yes ??', 'yes i think', 'yes maybe', 'yes probably not',
  'yes if', 'yes but only £20', 'yes no not really', 'yes actually not', 'yes not really', 'yes nope', 'yes hold up', 'yes hold up no', 'yes wait a sec',
  'yes erm actually no', 'yeah no dont', 'yes dont do that', "yes don't save it", 'yes do not save', 'yes no thats wrong', 'yes thats wrong',
  'yes not right', 'yes wrong', 'yes oops no', 'yes my bad no', 'yes sorry i meant no', 'yes i mean no', 'yes no i meant no', 'yes, no', 'yes/no',
  'yes...no', 'yes - no', 'yes maybe not', 'yes not sure', 'yes idk', 'yes i dont know', 'yes dunno', 'yes not sure actually', 'yes hmm', 'yes um',
  'yes ish', 'yes kind of', 'yes sort of', 'yes i guess', 'yes possibly', 'yes perhaps', 'yes later', 'yes tomorrow', 'yes in a bit',
  'yes after payday', 'yes but later', 'yes but not now', 'yes except', 'yes but', 'yes however', 'yes though no', 'yes no thanks', 'yes nah thanks',
  'yes nah im good', 'yes cancel that', 'yes stop that', 'yes undo', 'yes abort', 'yes nope nope', 'yes wait what', 'yes hmm not sure',
];

const manual = (s: UserState, pence: number) => s.txns.filter((t) => t.amount === -pence && t.type === 'cash_manual').length;
export interface Opener { say: (t: string) => Promise<string[]>; s: () => UserState; sig: (s: UserState) => string }
async function via(steps: string[], sig: (s: UserState) => string, prep?: (st: UserState, w: Awaited<ReturnType<typeof person>>) => void): Promise<Opener> {
  const w = await person();
  if (prep) w.edit((st) => prep(st, w));
  for (const s of steps) {
    if (s === '+40min') { w.clock.set(new Date(w.clock.now().getTime() + 40 * 60_000).toISOString()); continue; }
    await w.ask(s);
  }
  return { say: (t) => w.asks(t), s: () => w.s(), sig };
}
export const OPENERS: [string, boolean, () => Promise<Opener>][] = [
  ['split read-back', true, () => via(['split £48 dinner with jay'], (s) => `splits ${(s.splits ?? []).length}`)],
  ['goal read-back', true, () => via(['save £300 for a bike by march'], (s) => `bike ${s.goals.some((g) => g.name === 'Bike')}`)],
  ['undo', true, () => via(['spent £12 on lunch', '+40min', 'what can i spend today', 'undo'], (s) => `lunch ${manual(s, 1200)}`)],
  // exact yes only (rule 1): filler yeses must NOT forget either (expectYes=false), but must get a reply
  ['forget everything', false, () => via(['remember that rent is 850', 'forget everything'], (s) => `mem ${(s.memories ?? []).filter((m) => m.status === 'active').length}`)],
  ['bank-duplicate', true, () => via(['spent £12 on lunch'], (s) => `lunch ${manual(s, 1200)}`, (st, w) => {
    st.txns.push({ id: 'tl_pret', date: toLocalIsoDay(w.clock.now(), timeZoneFor(st.profile)), amount: -1200, description: 'PRET A MANGER', counterparty: 'Pret A Manger', type: 'card', category: 'Food', account: 'acc_chase_cur' });
  })],
  ['leftover offer', true, async () => {
    const w = await person();
    const g = w.s().goals[0];
    w.edit((st) => { st.flow = { type: 'leftover', amount: 2000, goalId: g.id, at: w.clock.now().toISOString() }; });
    await w.deps.send(w.userId, 'question', `Move the £20 you didn't spend into ${g.name}?\n1 Yes\n2 No`);
    return { say: (t) => w.asks(t), s: () => w.s(), sig: (s) => `goals ${JSON.stringify(s.goals.map((x) => [x.id, (x as { saved?: number }).saved, (x as { savedMinor?: number }).savedMinor, (x as { current?: number }).current]))} tx ${s.txns.length}` };
  }],
  ...(([['sam', 'amount_changed'], ['priya', 'variable_income'], ['priya', 'duplicate_sub'], ['alex', 'large_one_off'], ['alex', 'missing_payment'], ['jay', 'maybe_refund']] as const)
    .map(([p, k]) => [`set-up ${k}`, true, async (): Promise<Opener> => {
      const { w, q } = await setUpQuestion(p, k);
      return { say: (t) => w.asks(t), s: () => w.s(), sig: (s) => { const x = s.questions.find((y) => y.id === q.id)!; return `${x.status} ${JSON.stringify((x as { answer?: unknown }).answer ?? null)} ${s.flow?.type === 'free_text_answer' ? 'fta' : ''}`; } };
    }] as [string, boolean, () => Promise<Opener>])),
];

