// Say it how you like (owner, 20 Nov 2026: "it can't pick up intent… certain actions it doesn't even perform when it should").
// brain/actionWords.ts rewrites the everyday wording of an action into the one sentence that action reads, by rules, before any handler;
// and checks the classifier's ACTIONS sentence for a wording the rules missed. Every test here runs with no real model.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { chat, DEMO_SWITCHES } from './support/chat';
import { FakeLlm } from '../src/brain/llm';
import { checkActionSay, readActionWords, typedAmounts, amountWords } from '../src/brain/actionWords';
import { CLASSIFY_PROMPT } from '../src/brain/prompt';
import type { UserState } from '../src/types';

const SWITCHES = [...DEMO_SWITCHES, 'REQUESTS_ENABLED', 'SEND_LATER_ENABLED', 'CATEGORY_PLAN_ENABLED'];
// (Intent push, 20 Nov 2026: no bank that can pay is said with the offer to add one; a yes sends the link.)
const NEEDS_BANK = 'To send money I need your UK bank linked first. Want me to send you a link? It takes about a minute.';

afterEach(() => { vi.unstubAllEnvs(); });

/** A signed-up person with the demo switches, optionally a Holiday goal. */
async function person(o: { goal?: boolean; llm?: FakeLlm } = {}) {
  const w = await chat({ switches: SWITCHES, ...(o.llm ? { llm: o.llm } : {}) });
  if (o.goal) { await w.say('save £600 for holiday by 1 March'); await w.say('yes'); }
  return w;
}

const read = (s: UserState, text: string) => readActionWords(text, { state: s, now: new Date('2026-11-10T12:00:00Z'), today: '2026-11-10' });

describe('amounts as people type them', () => {
  it('reads tenners, quid and spoken numbers, never a range', () => {
    expect(amountWords('a tenner')).toBe(1000);
    expect(amountWords('fiver')).toBe(500);
    expect(amountWords('20 quid')).toBe(2000);
    expect(amountWords('twenty pounds')).toBe(2000);
    expect(amountWords('twenty five quid')).toBe(2500);
    expect(amountWords('a hundred quid')).toBe(10000);
    expect(amountWords('£5.50')).toBe(550);
    expect(amountWords('2,50')).toBeNull();
    expect([...typedAmounts('can u send jay a tenner and sam 5')]).toEqual(expect.arrayContaining([1000, 500]));
  });
});

describe('everyday wording becomes the action sentence', () => {
  const CASES: [string, string][] = [
    ['can you send £20 to Jay please', 'send £20 to jay'],
    ['pls send 20 quid to jay', 'send £20 to jay'],
    ['I need to send Jay £20', 'send £20 to jay'],
    ['give Jay £20', 'send £20 to jay'],
    ['send jay a tenner', 'send £10 to jay'],
    ['send twenty pounds to jay', 'send £20 to jay'],
    ['pay back jay 15', 'pay jay back £15'],
    ['I owe Jay £20 can you pay him', 'send £20 to jay'],
    ['hey stash send £20 to jay for pizza', 'send £20 to jay for pizza'],
    ['ask Jay for £20', 'request £20 from jay'],
    ['get £20 off Jay', 'request £20 from jay'],
    ['charge jay £20 for tickets', 'request £20 from jay for tickets'],
    ['can you ask jay to pay me 20', 'request £20 from jay'],
    ['send jay a request for £20', 'request £20 from jay'],
    ['jay owes me £20 can you request it', 'request £20 from jay'],
    ['request money from jay', 'create a request from jay'],
    ['me and jay split £60', 'split £60 with jay'],
    ['share the £60 bill with Jay', 'split £60 with jay'],
    ['split the bill with jay, it was £60', 'split £60 with jay'],
    ['set up a savings pot for christmas £300', 'save £300 for christmas'],
    ['make a goal for a new phone £700', 'save £700 for new phone'],
    ['i wanna put money aside for a trip', 'I want to save for trip'],
    ['track £40 petrol', 'spent £40 on petrol'],
    ['add 12 for lunch', 'spent £12 on lunch'],
    ['record 5.50 coffee', 'spent £5.50 on coffee'],
    ['grabbed lunch for 12', 'spent £12 on lunch'],
    ['blew 30 on drinks last night', 'spent £30 on drinks last night'],
    ['logged £8 for parking', 'spent £8 on parking'],
    ['just dropped 25 on a haircut', 'spent £25 on haircut'],
    ['send over £30 to jay', 'send £30 to jay'],
    ['bung jay a fiver', 'send £5 to jay'],
    ['me and sam are splitting £30', 'split £30 with sam'],
    ['request a tenner from jay', 'request £10 from jay'],
    ['note that i spent 12 on food', 'i spent 12 on food'],
    ['remove that spend', 'undo'],
    ['that was wrong, take it off', 'undo'],
    ['can you text me every morning', 'daily on'],
    ["don't message me every day", 'daily off'],
    ['stop messaging me for a week', 'pause'],
    ['take a break', 'pause'],
    ['send me my payment link', 'show my pay QR'],
    ['list my saved people', 'my payees'],
    ['delete jay from payees', 'remove jay from my payees'],
  ];
  it.each(CASES)('%s -> %s', async (text, sentence) => {
    const w = await person();
    expect(read(w.s(), text)?.sentence).toBe(sentence);
  });

  it('a goal top-up names the goal they have', async () => {
    const w = await person({ goal: true });
    expect(read(w.s(), 'top up holiday by 20')?.sentence).toBe('add £20 to holiday');
    expect(read(w.s(), 'i saved £20 for the holiday')?.sentence).toBe('add £20 to holiday');
    // (Already the sentence: nothing to change.)
    expect(read(w.s(), 'add £20 to holiday')).toBeNull();
  });

  it('a person named with no amount asks for the amount', async () => {
    const w = await person();
    expect(read(w.s(), 'i want to send money to jay')).toEqual({ kind: 'send_ask', sentence: '', name: 'Jay' });
  });

  it('a weekly budget figure is recognised so it gets an honest answer', async () => {
    const w = await person();
    for (const t of ['set my weekly budget to £200', 'lower my budget', 'can I change my budget', 'i want to spend max £200 a week', 'budget £50 a week on food']) {
      expect(read(w.s(), t)?.kind).toBe('budget');
    }
  });
});

describe('never rewritten (read exactly as before)', () => {
  const NEVER = [
    "don't send jay £20",
    'what if i paid jay £20',
    'my wife said pay jay £20',
    'transfer £30 from current to savings',
    'move £20 from oakbridge to fernway',
    'send £20 to savings',
    'pay rent £600',
    '40-47-84 31927729 Jay Smith',
    'add 12 for lunch?',
    'spent 12 on lunch',
    'send £20 to jay',
    'request £20 from jay',
  ];
  it.each(NEVER)('%s', async (text) => {
    const w = await person();
    expect(read(w.s(), text)).toBeNull();
  });

  it('a goal name is never a person to pay or ask', async () => {
    const w = await person({ goal: true });
    expect(read(w.s(), 'can you send £20 to holiday')).toBeNull();
    expect(read(w.s(), 'ask holiday for £20')).toBeNull();
  });

  it('money into a goal is never logged as spending', async () => {
    const w = await person({ goal: true });
    expect(read(w.s(), 'add 20 for holiday')).toBeNull();
  });
});

describe('through the router: the action happens', () => {
  it('a polite send is the same as "send £20 to Jay" (no retyping)', async () => {
    const w = await person();
    const canonical = await w.say('send £20 to Jay');
    for (const t of ['can you send £20 to Jay please', 'pls send 20 quid to jay', 'give Jay £20', 'I owe Jay £20 can you pay him']) {
      expect(await w.say(t)).toEqual(canonical);
    }
    expect(canonical.join(' ')).toBe(NEEDS_BANK);
  });

  it('"ask Jay for £20" is a request, never a spend', async () => {
    const w = await person();
    const before = w.s().txns.length;
    const out = (await w.say('ask Jay for £20')).join(' ');
    expect(out).not.toMatch(/Got it, £20/);
    expect(out).toMatch(/£20 request/);
    expect(w.s().txns.length).toBe(before);
  });

  it('"me and Jay split £60" asks to save the split, logs nothing', async () => {
    const w = await person();
    const before = w.s().txns.length;
    expect((await w.say('me and jay split £60')).join(' ')).toBe('Split £60: £30 each for you and Jay. Shall I save it?');
    expect(w.s().txns.length).toBe(before);
  });

  it('"send money to Jay" says it needs a bank before asking how much', async () => {
    const w = await person();
    expect((await w.say('send money to jay')).join(' ')).toBe(NEEDS_BANK);
    expect(w.s().sendAsk).toBeUndefined();
  });

  it('"set my weekly budget to £200" gets an honest line, never "£200 on weekly budget"', async () => {
    const w = await person();
    const out = (await w.say('set my weekly budget to £200')).join(' ');
    expect(out).toMatch(/^Your weekly amount is (?:£[\d,]+, )?worked out from your (?:pay|money in) and (?:your )?bills/); // (merge of PRs #366-#368: the figure is said too)
    expect(out).not.toMatch(/on weekly budget/);
  });

  it('"save jay\'s bank details" says how a person is saved, never opens a savings goal', async () => {
    const w = await person();
    // (Fast transfer, 20 Nov 2026: a payee can be saved without paying; with no bank that can pay, that is said plainly.)
    expect((await w.say("save jay's bank details")).join(' ')).toMatch(/^Sending money needs a linked UK bank first\.|^What's Jay's sort code/);
    expect(w.s().flow?.type).not.toBe('goal');
  });

  it('"remove that spend" undoes the last spend', async () => {
    const w = await person();
    await w.say('spent 12 on lunch');
    w.clock.set(new Date(w.clock.now().getTime() + 60_000).toISOString());
    expect((await w.say('remove that spend')).join(' ')).toMatch(/^Removed: £12 on lunch/);
  });
});

describe("the classifier's ACTIONS sentence", () => {
  const ctx = (s: UserState) => ({ state: s, now: new Date('2026-11-10T12:00:00Z'), today: '2026-11-10' as const });

  it('is listed in the classify prompt', () => {
    expect(CLASSIFY_PROMPT).toContain('"send {amount} to {name}"');
    expect(CLASSIFY_PROMPT).toContain('"request {amount} from {name}"');
  });

  it('is taken only with figures and names they typed', async () => {
    const w = await person();
    const s = w.s();
    expect(checkActionSay('send £20 to Jay', 'yo sort jay out with 20 quid', ctx(s))?.sentence).toBe('send £20 to jay');
    expect(checkActionSay('send £50 to Jay', 'yo sort jay out with 20 quid', ctx(s))).toBeNull(); // a figure they never typed
    expect(checkActionSay('send £20 to Priya', 'yo sort jay out with 20 quid', ctx(s))).toBeNull(); // a name they never typed
    expect(checkActionSay('send £20 to Jay', "don't sort jay out with 20 quid", ctx(s))).toBeNull(); // a negation
    expect(checkActionSay('request £15 from Sam for pizza', 'sam needs to cough up 15 for the pizza', ctx(s))?.sentence).toBe('request £15 from sam for pizza');
    expect(checkActionSay('split £90 with Jay and Sam', 'dinner was 90, jay and sam are in on it', ctx(s))?.sentence).toBe('split £90 with jay and sam');
    expect(checkActionSay('delete my account', 'get rid of everything', ctx(s))).toBeNull(); // not an action shape
  });

  it('runs the action for a wording the rules missed, with no second model call', async () => {
    const llm = new FakeLlm({
      classify: (text) => (/cough up/.test(text) ? { intent: { type: 'unknown' }, confidence: 0.9, source: 'llm', command: 'request £15 from Sam for pizza' } : null),
      reply: null,
      structured: null,
    });
    const w = await person({ llm });
    const before = w.s().txns.length;
    const out = (await w.say('sam needs to cough up 15 for the pizza')).join(' ');
    expect(out).toMatch(/£15 request/);
    expect(w.s().txns.length).toBe(before);
    expect(llm.classifyCalls.length).toBe(1);
  });

  it('a model sentence with a figure they never typed is not acted on', async () => {
    const llm = new FakeLlm({
      classify: () => ({ intent: { type: 'unknown' }, confidence: 0.95, source: 'llm', command: 'send £200 to Jay' }),
      reply: null,
      structured: null,
    });
    const w = await person({ llm });
    const out = (await w.say('sort jay out with 20 quid')).join(' ');
    expect(out).not.toMatch(/£200/);
    expect(w.s().flow?.type).not.toBe('send_money');
  });
});

describe('with a linked UK bank (test/support/sendWorld)', () => {
  it('a polite send gets the same read-back as "send £20 to Jay", and nothing is set up before YES', async () => {
    const { world, sendJay } = await import('./support/sendWorld');
    const w = await world({ env: { REQUESTS_ENABLED: '1', SPLIT_ENABLED: '1' } });
    await sendJay(w);
    const plain = await w.say('send £20 to Jay');
    await w.say('no');
    const polite = await w.say('hey stash can you send jay 20 quid please');
    expect(polite).toBe(plain);
    expect(polite).toMatch(/Reply YES/);
    expect(w.s().flow?.type).toBe('send_money');
  });

  it('"delete jay from payees" asks YES before removing a saved person', async () => {
    const { world, sendJay } = await import('./support/sendWorld');
    const w = await world();
    await sendJay(w);
    expect(await w.say('delete jay from payees')).toBe('Remove Jay Smith (account ending 7729) from the people you can pay? Reply YES.');
    expect(w.s().sendPayees).toHaveLength(1);
  });
});
