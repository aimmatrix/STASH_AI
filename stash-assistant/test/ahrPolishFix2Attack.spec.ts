// Fix round 2 (18 Nov 2026): forty sequences of bare answers ("yes", "no", "1", "2", "ok") sent after a NEWER message from Stash: a reply
// to another text, the daily reminder (the real scheduler slot), a nudge sent straight through deps.send, a model's reply ending in a
// question, and a second question in one turn. The rule: a bare answer only ever answers the LAST thing Stash asked, and only if Stash
// has sent nothing else since asking it. Each sequence was run on this branch and on the base (6328dd37); the hand-back
// (docs/stash-assistant/AHR-POLISH-FIX2.md) lists every difference and whether it is intended.
import { describe, it, expect, afterEach, vi } from 'vitest';
import { person } from './support/understandPerson';
import { world, DETAILS } from './support/sendWorld';
import { fireDue, tickUser } from '../src/scheduler/scheduler';
import { londonAt, localAt } from '../src/clock';
import { FakeLlm } from '../src/brain/llm';
import type { UserState } from '../src/types';

afterEach(() => { vi.unstubAllEnvs(); });

const TWO = ['Italy holiday', 'Holiday'];
type Step = string | { nudge: string } | { reminder: true } | { min: number };
interface Out { replies: string[]; s: UserState; was: UserState }
const NUDGE = { nudge: 'Heads up: your Holiday pot is at £50.' };
const REMIND = { reminder: true } as const;
const MODEL_Q = 'is it normal to spend this much on food?';
const MODEL_REPLY = 'Food is often the biggest spend for people. Want a tip for bringing it down?';
const cash = (s: UserState) => s.txns.filter((t) => t.id.startsWith('cash_'));
const notes = (s: UserState) => (s.memories ?? []).filter((m) => m.status === 'active').length;
const bike = (s: UserState) => s.goals.some((g) => g.name === 'Bike');
const active = (s: UserState) => s.goals.filter((g) => g.status === 'active').length;
const saved = (s: UserState) => s.goals.reduce((n, g) => n + g.saved, 0);

/** Plays the steps for one person (two goals, daily reminders on, 08:20 London so the 08:30 reminder slot is ten minutes off). */
async function play(steps: Step[]): Promise<Out> {
  // (The model answers only the model-question step, so every other step reads exactly as with no model.)
  const llm = new FakeLlm({ classify: null, reply: null, structured: null });
  const p = await person({ goals: TWO, llm });
  const st = p.s();
  st.profile.dailyReminders = true;
  p.store.put(st);
  p.clock.set(londonAt('2026-11-11', '08:20').toISOString());
  const replies: string[] = [];
  let was = structuredClone(p.s());
  for (const s of steps) {
    if (typeof s === 'string') {
      was = structuredClone(p.s());
      if (s === MODEL_Q) llm.script.reply = MODEL_REPLY as never;
      replies.push((await p.say(s)).join('\n'));
      llm.script.reply = null as never;
      p.step();
      continue;
    }
    if ('min' in s) { p.clock.advanceMinutes(s.min); continue; }
    if ('nudge' in s) { await p.deps.send(p.userId, 'bill_heads_up', s.nudge); continue; }
    const sent = await fireDue(p.deps, p.userId, londonAt('2026-11-11', '08:30'));
    expect(sent.map((m) => m.kind)).toContain('daily_reminder');
  }
  return { replies, s: p.s(), was };
}
const last = (o: Out) => o.replies[o.replies.length - 1];

const SPLIT = 'split £30 dinner with Jay';
const SPLIT_ASK = 'Split £30 for dinner: £15 each for you and Jay. Shall I save it?';
const GOAL = 'save £500 for a bike by march';
const MENU = "couldn't resist £8 on sweets at tesco";
const UNDO = ['spent £12 on lunch', { min: 40 }, 'what can I spend today?', 'undo'] as Step[];
const OWE = 'Sam owes me £20';
const splits = (s: UserState) => (s.splits ?? []).length;
const owes = (s: UserState) => (s.owes ?? []).length;

const SEQS: [string, Step[], (o: Out) => void][] = [
  // split read-back
  ['s01 split, nudge, yes: not saved; asked again', [SPLIT, NUDGE, 'yes'], (o) => { expect(splits(o.s)).toBe(0); expect(last(o)).toBe(SPLIT_ASK); }],
  ['s02 split, reminder, yes, yes: the re-ask is answered', [SPLIT, REMIND, 'yes', 'yes'], (o) => { expect(o.replies[1]).toBe(SPLIT_ASK); expect(splits(o.s)).toBe(1); }],
  ['s03 split, another text, yes: not saved', [SPLIT, 'what can I spend today?', 'yes'], (o) => expect(splits(o.s)).toBe(0)],
  ['s04 split, a model reply ending in a question, yes: not saved', [SPLIT, MODEL_Q, 'yes'], (o) => expect(splits(o.s)).toBe(0)],
  ['s05 split, nudge, no: not saved', [SPLIT, NUDGE, 'no'], (o) => expect(splits(o.s)).toBe(0)],
  ['s06 split, two nudges, yes: not saved', [SPLIT, NUDGE, NUDGE, 'yes'], (o) => expect(splits(o.s)).toBe(0)],
  ['s07 split, nudge, yes (re-ask), nudge, yes: not saved', [SPLIT, NUDGE, 'yes', NUDGE, 'yes'], (o) => expect(splits(o.s)).toBe(0)],
  // goal menu
  ['g01 goal menu, nudge, 1: no goal; asked again', [GOAL, NUDGE, '1'], (o) => { expect(bike(o.s)).toBe(false); expect(last(o)).toMatch(/Bike/); }],
  ['g02 goal menu, reminder, 1: no goal', [GOAL, REMIND, '1'], (o) => expect(bike(o.s)).toBe(false)],
  // (A reply to another text that asks nothing offers the goal again in the same message: that is then the last thing asked.)
  ['g03 goal menu, another text (goal offered again in it), 1: the goal starts', [GOAL, 'what can I spend today?', '1'], (o) => { expect(o.replies[1]).toMatch(/Still want the Bike goal\? Reply 1/); expect(o.s.goals.find((g) => g.name === 'Bike')?.status).toBe('active'); }],
  ['g04 goal menu, a model question, yes: no goal; never "timed out"; the goal offered again', [GOAL, MODEL_Q, 'yes'], (o) => { expect(bike(o.s)).toBe(false); expect(last(o)).not.toMatch(/timed out/); expect(last(o)).toMatch(/Still want the Bike goal\?/); }],
  ['g05 goal menu, nudge, yes: no goal', [GOAL, NUDGE, 'yes'], (o) => expect(bike(o.s)).toBe(false)],
  // "did you mean" menu
  ['m01 menu, nudge, 1: nothing logged; the menu again', [MENU, NUDGE, '1'], (o) => { expect(cash(o.s)).toEqual([]); expect(last(o)).toMatch(/^Did you mean one of these\?/); }],
  ['m02 menu, reminder, 1: nothing logged', [MENU, REMIND, '1'], (o) => expect(cash(o.s)).toEqual([])],
  ['m03 menu, another text, 1: nothing logged', [MENU, 'show my goals', '1'], (o) => expect(cash(o.s)).toEqual([])],
  ['m04 menu, forget everything, 1: nothing logged or forgotten', ['remember that rent is 850', MENU, 'forget everything', '1'], (o) => { expect(cash(o.s)).toEqual([]); expect(notes(o.s)).toBe(1); }],
  ['m05 menu, forget everything, 2: nothing done', ['remember that rent is 850', MENU, 'forget everything', '2'], (o) => { expect(cash(o.s)).toEqual([]); expect(notes(o.s)).toBe(1); }],
  ['m06 menu, a model question, 1: nothing logged; the menu-closed line', [MENU, MODEL_Q, '1'], (o) => { expect(cash(o.s)).toEqual([]); expect(last(o)).toMatch(/^That menu closed when I asked you something else/); }],
  // undo question
  ['u01 undo question, nudge, yes: lunch kept; asked again', [...UNDO, NUDGE, 'yes'], (o) => { expect(cash(o.s)).toHaveLength(1); expect(last(o)).toBe('Undo the £12 on lunch? Reply yes or no.'); }],
  ['u02 undo question, reminder, yes: lunch kept', [...UNDO, REMIND, 'yes'], (o) => expect(cash(o.s)).toHaveLength(1)],
  ['u03 undo question, another text, yes: lunch kept', [...UNDO, 'show my goals', 'yes'], (o) => expect(cash(o.s)).toHaveLength(1)],
  ['u04 undo question, a model question, yes: lunch kept', [...UNDO, MODEL_Q, 'yes'], (o) => expect(cash(o.s)).toHaveLength(1)],
  // which goal to cancel
  ['c01 cancel pick, nudge, 1, 1: the re-ask cancels', ['cancel my goal', NUDGE, '1', '1'], (o) => { expect(o.replies[1]).toMatch(/\n1 /); expect(active(o.s)).toBe(1); }],
  ['c02 cancel pick, reminder, 2: no cancel', ['cancel my goal', REMIND, '2'], (o) => expect(active(o.s)).toBe(2)],
  ['c03 cancel pick, another text, 1: no cancel', ['cancel my goal', 'what can I spend today?', '1'], (o) => expect(active(o.s)).toBe(2)],
  // which goal to top up
  ['p01 top-up pick, nudge, 1: nothing added', ['put £100 in savings', NUDGE, '1'], (o) => expect(saved(o.s)).toBe(saved(o.was))],
  ['p02 top-up pick, another text, 2: nothing added', ['put £100 in savings', 'what can I spend today?', '2'], (o) => expect(saved(o.s)).toBe(10000)],
  // forget everything
  ['f01 forget, nudge, yes: nothing forgotten', ['remember that rent is 850', 'forget everything', NUDGE, 'yes'], (o) => expect(notes(o.s)).toBe(1)],
  ['f02 forget, recap, recap, yes: nothing forgotten', ['remember that rent is 850', 'forget everything', 'what do you remember about me', 'what did we talk about today', 'yes'], (o) => expect(notes(o.s)).toBe(1)],
  ['f03 forget, a model question, yes: nothing forgotten', ['remember that rent is 850', 'forget everything', MODEL_Q, 'yes'], (o) => expect(notes(o.s)).toBe(1)],
  ['f04 forget, reminder, yes: nothing forgotten', ['remember that rent is 850', 'forget everything', REMIND, 'yes'], (o) => expect(notes(o.s)).toBe(1)],
  // someone owes me
  ['o01 owe read-back, nudge, yes: not saved', [OWE, NUDGE, 'yes'], (o) => expect(owes(o.s)).toBe(0)],
  ['o02 owe read-back, another text, yes: not saved', [OWE, 'what can I spend today?', 'yes'], (o) => expect(owes(o.s)).toBe(0)],
  // second question in one turn: the last one asked takes the answer
  ['q01 split held under an undo question: yes undoes, the split asked again; yes saves', ['spent £12 on lunch', { min: 40 }, 'what can I spend today?', SPLIT, 'undo', 'yes', 'yes'],
    (o) => { expect(o.replies[3]).toMatch(/^Undo the £12 on lunch\?/); expect(cash(o.s).filter((t) => /LUNCH/.test(t.description))).toEqual([]); expect(o.replies[4]).toMatch(/Shall I save it\?$/); expect(splits(o.s)).toBe(1); }],
  ['q02 menu, forget everything, yes, 1: forgets; the menu is gone', ['remember that rent is 850', MENU, 'forget everything', 'yes', '1'], (o) => { expect(notes(o.s)).toBe(0); expect(cash(o.s)).toEqual([]); }],
];

describe('fix round 2 attack: bare answers after a newer message from Stash', () => {
  it.each(SEQS)('%s', async (_name, steps, check) => { check(await play(steps)); });
});

// Send money and payee details: ANY message after the read-back closes it; a bare answer gets one line and nothing is set up.
const SENT_SINCE = "I'd sent you something else since, so I haven't sent anything. Say it again if you still want to.";
describe('fix round 2 attack: send money and payee details', () => {
  it('w01 read-back, nudge, yes: one line, no payment', async () => {
    const w = await world();
    await w.say('send £20 to Jay for dinner');
    await w.say(DETAILS);
    await w.deps.send(w.userId, 'bill_heads_up', 'Heads up: rent goes out tomorrow.');
    expect(await w.say('yes')).toBe(SENT_SINCE);
    await w.flush();
    expect(w.paths('/payment_initiation/payment')).toEqual([]);
  });
  it('w02 read-back, the reminder tick, ok: one line, no payment', async () => {
    const w = await world();
    const st = w.s();
    st.profile.dailyReminders = true;
    w.deps.store.put(st);
    w.at('2026-11-17', '08:20');
    await w.say('send £20 to Jay for dinner');
    await w.say(DETAILS);
    await tickUser(w.deps, w.userId, localAt('2026-11-17', '08:21'));
    await tickUser(w.deps, w.userId, localAt('2026-11-17', '08:31'));
    w.at('2026-11-17', '08:32');
    expect(await w.say('ok')).toBe(SENT_SINCE);
    await w.flush();
    expect(w.paths('/payment_initiation/payment')).toEqual([]);
  });
  it('w03 read-back, another text, YES: no payment', async () => {
    const w = await world();
    await w.say('send £20 to Jay for dinner');
    await w.say(DETAILS);
    await w.say('what can I spend today?');
    expect(await w.say('YES')).not.toMatch(/Tap to approve/);
    await w.flush();
    expect(w.paths('/payment_initiation/payment')).toEqual([]);
  });
  it('w04 read-back, nudge, 1: one line, no payment', async () => {
    const w = await world();
    await w.say('send £20 to Jay for dinner');
    await w.say(DETAILS);
    await w.deps.send(w.userId, 'over_alert', 'You have gone over today.');
    expect(await w.say('1')).toBe(SENT_SINCE);
    await w.flush();
    expect(w.paths('/payment_initiation/payment')).toEqual([]);
  });
  it('y01 payee details read-back, nudge, yes: nothing saved', async () => {
    const p = await person({ goals: TWO });
    await p.run(SPLIT);
    await p.run('yes');
    expect((await p.run('40-47-84 31927729 Sam Smith')).out).toMatch(/\?$/);
    await p.deps.send(p.userId, 'bill_heads_up', 'Morning! You have £38 to spend today.');
    const r = await p.run('yes');
    expect(r.now.payee).toBeUndefined();
  });
});
