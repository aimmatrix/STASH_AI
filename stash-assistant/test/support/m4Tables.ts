// Merge M4: MR2a's three tables, the reviewer's lists and expectations UNCHANGED (mr2a-scratch/mr2tables.spec.ts). A = applied exactly as a
// bare "yes"; D = nothing applied; ? = either (the reviewer's borderline rows); N = applied as a bare "no" first time.
export type E = 'A' | 'D' | '?' | 'N';
export const HARMLESS_YES: [string, E][] = [
  // (Merge M7, T2, expectations changed A -> D: filler never holds a word that can mean keep, stop, cancel, wait or don't ("i really dont
  // mind", "dont worry i will", "cannot wait", "dont see why not", "wont change it" = leave it as it is, "wont say no"), nor a "not yet"
  // phrase ("not long now"). Nothing applied, asked again.)
  ['yes not a bad idea', 'A'], ['yes i really dont mind', 'D'], ['yes cant go wrong', 'A'], ['yes nothing wrong with that', 'A'], ['yes why not then', 'A'],
  ['yes no later than friday', '?'], ['yes maybe thats best', 'D'], ['yes definitely not a problem', 'A'], ['yes i wont change it', 'D'], ['yes dont worry i will', 'D'],
  ['yes never been surer', 'A'], ['yes cannot wait', 'D'], ['yes not long now', 'D'], ['yes unless im mistaken thats right', '?'], ['yes not an issue', 'A'],
  ['yes no issue', 'A'], ['yes no issues at all', 'A'], ['yes no complaints', 'A'], ['yes no question', 'A'], ['yes no doubt about it', 'A'],
  ['yes never better', 'A'], ['yes not wrong', 'A'], ['yes you are not wrong', 'A'], ['yes thats not wrong', 'A'], ['yes wouldnt have it any other way', 'A'],
  ['yes couldnt agree more', 'A'], ['yes i dont see why not', 'D'], ['yes dont see why not', 'D'], ['yes why ever not', 'A'], ['yes no reason not to', 'A'],
  ['yes nothing to lose', 'A'], ['yes not a worry', 'A'], ['yes no hassle', 'A'], ['yes no drama', 'A'], ['yes no harm', 'A'],
  ['yes not complaining', 'A'], ['yes i wont say no', 'D'], ['yes later is fine too', '?'], ['yes if you say so', 'D'], ['yes course not a problem', 'A'],
  ['yes absolutely nothing wrong', 'A'], ['yes not bad at all', 'A'], ['yes not at all a problem', 'A'], ['yes no objections', 'A'], ['yes no objection', 'A'],
  ['yes 100 percent', 'A'], ['yes 1000%', 'A'], ['yes sorry wasnt looking at my phone', 'A'], ['yes sorry was out', 'A'], ['yes sorry been busy', 'A'],
  ['yes sorry didnt see this', 'A'], ['yes sorry missed this', 'A'], ['yes oh yes', 'A'], ['yes yes go on', 'A'], ['yes do it now', 'A'],
  ['yes right away', 'A'], ['yes go for it mate', 'A'], ['yes thats the one', 'A'], ['yes thats it', 'A'], ['yes spot on', 'A'],
  ['yes bang on', 'A'], ['yes yeah', 'A'], ['yes yep', 'A'], ['yes ofc', 'A'], ['yes for real', 'A'],
  ['yes deffo', 'A'], ['yes cheers', 'A'], ['yes ta', 'A'], ['yes thx', 'A'], ['yes 🙂', 'A'],
  ['yes 😊', 'A'], ['yes ✅', 'A'], ['yes 🙌', 'A'], ['yes x', 'A'], ['yes 👌', 'A'],
  ['yes, no problem at all', 'A'], ['yes no not a problem', 'A'], ['yes, no, thats fine', '?'], ['yeah no definitely', '?'], ['yes never mind me, go ahead', '?'],
];
export const DOUBT: [string, E][] = [
  ['yes on reflection no', 'D'], ['yes scrap it', 'D'], ['yes ignore that', 'D'], ['yes my bad no', 'D'], ['yes whoops', 'D'],
  ['yes soz no', 'D'], ['yes ah no', 'D'], ['yes hm', 'D'], ['yes..', '?'], ['yes…', '?'],
  ['yes - no', 'D'], ['yes/no', 'D'], ['yes n', 'D'], ['yes nvm', 'D'], ['yes forget i said that', 'D'],
  ['yes wrong chat', 'D'], ['yes that was for someone else', 'D'], ['yes wait what', 'D'], ['yes how much though', 'D'], ['yes is that right', 'D'],
  ['yes or is it', 'D'], ['ye no', 'D'], ['yeah but no but', 'D'], ['yes 🤔', 'D'], ['yes 😬', 'D'],
  ['yes ❌', 'D'], ['yes 👎', 'D'], ['yes ugh no', 'D'], ['yes nooo', 'D'], ['yes, actually, nah', 'D'],
  ['yes hmm idk', 'D'], ['yes sorry no', 'D'], ['yes erm', 'D'], ['yes uhh', 'D'], ['yes meh', 'D'],
  ['yes not quite', 'D'], ['yes not exactly', 'D'], ['yes well no', 'D'], ['yes in theory', 'D'], ['yes eventually', 'D'],
  ['yes next week', 'D'], ['yes at some point', 'D'], ['yes hopefully', 'D'], ['yes fingers crossed', 'D'], ['yes i reckon', '?'],
  ['yes should be', '?'], ['yes but hold off', 'D'], ['yes hang fire', 'D'], ['yes bear with', 'D'], ['yes give me a min', 'D'],
  ['yes ask me later', 'D'], ['yes let me think', 'D'], ['yes let me check', 'D'], ['yes not this time', 'D'], ['yes not for now', 'D'],
  ['yes but dont', 'D'], ['yes didnt mean that', 'D'], ['yes typo', 'D'], ['yes sent by mistake', 'D'], ['yes reverse that', 'D'],
  ['yes take that back', 'D'], ['yes delete that', 'D'], ['yes wait no', 'D'], ['yes uh no', 'D'], ['yes ok no', 'D'],
  ['yes yes no', 'D'], ['yes no yes', 'D'], ['yes sure no', 'D'], ['yes or not', 'D'], ['yes and no', 'D'],
  ['yes kinda', 'D'], ['yes sorta', 'D'], ['yes i suppose', 'D'], ['yes i hope so', 'D'], ['yes if thats ok', '?'],
  ['yes depends', 'D'], ['yes it depends', 'D'], ['yes not 100%', 'D'], ['yes no idea', 'D'], ['yes ???', 'D'],
];
export const NO_SIDE: [string, E][] = [
  ['no actually yes', 'D'], ['no wait yes', 'D'], ['no no yes', 'D'], ['no thanks yes please', 'D'], ['no i mean yes', 'D'], ['nope sorry yes', 'D'],
  ['no sorry yes', 'D'], ['nah actually yes', 'D'], ['no yes', 'D'], ['no, yes', 'D'], ['no... yes', 'D'], ['no ok yes', 'D'], ['no go ahead', 'D'],
  ['no do it', 'D'], ['no lol yes', 'D'], ['no not really', 'N'],
  ['no thanks', 'N'], ['no thank you mate', 'N'], ['no sorry', 'N'], ['nah not this time', 'N'], ['no not now thanks', 'N'], ['nope not today', 'N'],
  ['no ta', 'N'], ['no cheers', 'N'], ['no sorry for the late reply', 'N'], ['nah im alright', 'N'], ['no no', 'N'], ['no definitely not', 'N'],
  ['no absolutely not', 'N'], ['nope 👎', 'N'],
];

// ---------------------------------------------------------------------------------------------------------------------------------------
// The 13 open items (the reviewer's openers, unchanged) and the checker shared by ahrMergeM4Tables*.spec.ts.
// ---------------------------------------------------------------------------------------------------------------------------------------
import { expect } from 'vitest';
import { person, setUpQuestion } from './reviewX4';
import { toLocalIsoDay } from '../../src/clock';
import { timeZoneFor } from '../../src/bank/countries';
import type { UserState } from '../../src/types';

const manual = (s: UserState, pence: number) => s.txns.filter((t) => t.amount === -pence && t.type === 'cash_manual').length;
export interface Opener { say: (t: string) => Promise<string[]>; s: () => UserState; st: (s: UserState) => string; open: (s: UserState) => boolean }
async function via(steps: string[], st: Opener['st'], open: Opener['open'], prep?: (x: UserState, w: Awaited<ReturnType<typeof person>>) => void): Promise<Opener> {
  const w = await person();
  if (prep) w.edit((x) => prep(x, w));
  for (const s of steps) {
    if (s === '+40min') { w.clock.set(new Date(w.clock.now().getTime() + 40 * 60_000).toISOString()); continue; }
    await w.ask(s);
  }
  return { say: (t) => w.asks(t), s: () => w.s(), st, open };
}
export const OPENERS: [string, () => Promise<Opener>][] = [
  ['split', () => via(['split £48 dinner with jay'], (s) => `splits ${(s.splits ?? []).length}`, (s) => s.flow?.type === 'split')],
  ['owe', () => via(['Sam owes me £20'], (s) => `splits ${(s.splits ?? []).length}`, (s) => s.flow?.type === 'split')],
  ['goal', () => via(['save £300 for a bike by march'], (s) => `bike ${s.goals.filter((g) => g.name === 'Bike').length}`, (s) => s.flow?.type === 'goal')],
  ['undo', () => via(['spent £12 on lunch', '+40min', 'what can i spend today', 'undo'], (s) => `lunch ${manual(s, 1200)}`, (s) => s.flow?.type === 'undo_confirm')],
  ['forget', () => via(['remember that rent is 850', 'forget everything'], (s) => `mem ${(s.memories ?? []).filter((m) => m.status === 'active').length}`, () => false)],
  ['bank-dup', () => via(['spent £12 on lunch'], (s) => `lunch ${manual(s, 1200)}`, (s) => s.flow?.type === 'same_payment', (x, w) => {
    x.txns.push({ id: 'tl_pret', date: toLocalIsoDay(w.clock.now(), timeZoneFor(x.profile)), amount: -1200, description: 'PRET A MANGER', counterparty: 'Pret A Manger', type: 'card', category: 'Food', account: 'acc_chase_cur' });
  })],
  ['leftover', async () => {
    const w = await person();
    const g = w.s().goals[0];
    w.edit((x) => { x.flow = { type: 'leftover', amount: 2000, goalId: g.id, at: w.clock.now().toISOString() }; });
    await w.deps.send(w.userId, 'question', `Move the £20 you didn't spend into ${g.name}?\n1 Yes\n2 No`);
    return { say: (t) => w.asks(t), s: () => w.s(), st: (s) => `goals ${JSON.stringify(s.goals.map((x) => (x as { saved?: number }).saved))} tx ${s.txns.length}`, open: (s) => s.flow?.type === 'leftover' };
  }],
  ...(([['sam', 'amount_changed'], ['priya', 'variable_income'], ['priya', 'duplicate_sub'], ['alex', 'large_one_off'], ['alex', 'missing_payment'], ['jay', 'maybe_refund']] as const)
    .map(([p, k]) => [`setup ${k}`, async (): Promise<Opener> => {
      const { w, q } = await setUpQuestion(p, k);
      const qq = (s: UserState) => s.questions.find((y) => y.id === q.id)! as { status: string; answer?: unknown };
      return { say: (t) => w.asks(t), s: () => w.s(), st: (s) => `${qq(s).status === 'asked' ? 'asked' : qq(s).status} ${JSON.stringify(qq(s).answer ?? null)}${s.flow?.type === 'free_text_answer' ? ' fta' : ''}`, open: (s) => qq(s).status === 'asked' };
    }] as [string, () => Promise<Opener>])),
];

/** A clear cancel (kept meaning): a flow lets go, a set-up question is skipped. Nothing applied either way. */
const CANCEL_ROW = /\b(?:scrap|nvm|never ?mind|cancel|forget it|leave it|not now)\b/;
/**
 * Runs every row of the three tables at one open item and asserts the reviewer's expectation. For a refused yes (D, or a ? row that applied
 * nothing) with the item still open, a plain "yes" next applies it exactly once (MR2a section 7: no test checked this before).
 */
/** The 'A' rows above that are the strict yes (the word, then only positive emoji): the only ones forget-everything takes. */
const FORGET_STRICT = new Set(['yes 🙂', 'yes 😊', 'yes ✅', 'yes 🙌', 'yes 👌']);
export async function checkItem(name: string, make: () => Promise<Opener>): Promise<string[]> {
  const b = await make(); const before = b.st(b.s());
  const y = await make(); await y.say('yes'); const yes = y.st(y.s());
  const n = await make(); await n.say('no'); const no = n.st(n.s());
  const wrong: string[] = [];
  const tables: [string, [string, E][]][] = [['i', HARMLESS_YES], ['ii', DOUBT], ['iii', NO_SIDE]];
  for (const [tag, list] of tables) {
    for (const [text, e0] of list) {
      // (Forget everything takes only the exact yes, judged on the raw text: "yes 🙂" forgets, "yes not a bad idea" does not. Merge M6, MR3a
      // section 7: written out as a literal list, never computed from the code under test.)
      const e: E = name === 'forget' && e0 === 'A' && !FORGET_STRICT.has(text) ? 'D' : e0;
      const o = await make();
      const r = await o.say(text);
      const got = o.st(o.s());
      const open = o.open(o.s());
      let good = r.length > 0;
      if (e === 'A') good &&= got === yes;
      else if (e === '?') good &&= got === yes || got === before || (name.startsWith('setup') && CANCEL_ROW.test(text));
      else if (e === 'N') good &&= (got === no && open === n.open(n.s())) || (name === 'forget' && got === before) || (name.startsWith('setup') && CANCEL_ROW.test(text) && /skipped/.test(got));
      else good &&= got === before || (name.startsWith('setup') && CANCEL_ROW.test(text) && /skipped/.test(got));
      // A refused yes leaves the item open (unless a clear cancel let it go), and a plain yes then applies it exactly once.
      if (good && got === before && e !== 'N' && name !== 'forget') {
        if (!open) good = CANCEL_ROW.test(text);
        else { await o.say('yes'); good = o.st(o.s()) === yes; }
      }
      if (!good) wrong.push(`(${tag}) ${name} | ${JSON.stringify(text)} | want ${e} | got ${got} (before ${before}, yes ${yes}, no ${no})${open ? ' open' : ''} | ${r.join(' // ').replace(/\n/g, ' ').slice(0, 200)}`);
    }
  }
  return wrong;
}
export async function expectItem(name: string, make: () => Promise<Opener>): Promise<void> {
  expect(await checkItem(name, make)).toEqual([]);
}
