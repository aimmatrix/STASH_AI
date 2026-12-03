// Gemini replies (19 Nov 2026): the conversation eval's misses that every model shared were rules bugs, not the model. Each is fixed by
// code and pinned here, with a fake model that would answer differently, so the fix holds whatever the model says.
import { describe, expect, it } from 'vitest';
import { chat, DEMO_SWITCHES } from './support/chat';
import { FakeLlm } from '../src/brain/llm';
import { seedTwoBanksAndGoals } from '../src/fixtures/twoBanks';
import { refresh } from '../src/brain/context';
import { ownAccountsMove } from '../src/brain/deflect';
import { splitNamesOnly } from '../src/brain/router';
import { CANT_MOVE_OWN } from '../src/copy/openChat';
import type { IntentResult, SplitDraft } from '../src/types';

async function person(llm: FakeLlm | null = null) {
  const w = await chat({ switches: [...DEMO_SWITCHES, 'SPLIT_ENABLED', 'OWE_ENABLED'], llm });
  const st = w.s();
  seedTwoBanksAndGoals(st, w.clock.now());
  refresh(st, w.clock.now());
  w.store.put(st);
  const ask = async (text: string) => { w.clock.set(new Date(w.clock.now().getTime() + 60_000).toISOString()); return (await w.say(text)).join('\n//\n'); };
  return { ...w, ask };
}

const command = (say: string): IntentResult => ({ intent: { type: 'unknown' }, confidence: 0.9, source: 'llm', command: say });

describe('a split read-back answered with only the name it already holds', () => {
  const draft = { currency: 'GBP', totalMinor: 4800, ownShareMinor: 2400, people: [{ name: 'Sam', owedMinor: 2400 }] } as SplitDraft;

  it('reads names only, never more', () => {
    for (const t of ['sam', 'Sam.', 'with sam', 'just sam', 'me and sam']) expect(splitNamesOnly(t, draft), t).toBe(true);
    for (const t of ['yes', 'sam yes', 'jay', 'sam and jay', 'sam owes me', 'sam 20', '']) expect(splitNamesOnly(t, draft), t).toBe(false);
    const two = { ...draft, people: [{ name: 'Sam', owedMinor: 1600 }, { name: 'Jay Patel', owedMinor: 1600 }] } as SplitDraft;
    expect(splitNamesOnly('sam and jay', two)).toBe(true);
    expect(splitNamesOnly('jay patel and sam', two)).toBe(true);
  });

  it('nothing is saved, the read-back is asked again; a plain yes then saves it', async () => {
    const llm = new FakeLlm({ classify: null, reply: 'I only help with money.' });
    const w = await person(llm);
    expect(await w.ask('split a 48 pound dinner with my mate sam')).toMatch(/£24 each for you and Sam\. Shall I save it\?/);
    const txns = w.s().txns.length;
    const again = await w.ask('sam');
    expect(again).toMatch(/^Okay, I haven't done anything yet\.\n\nSplit £48 for dinner: £24 each for you and Sam\. Shall I save it\?$/);
    expect(w.s().txns.length).toBe(txns);
    expect(w.s().flow?.type).toBe('split');
    expect(llm.classifyCalls.length + llm.replyCalls.length).toBe(0);
    expect(await w.ask('yes')).toMatch(/Split saved: Sam owes you £24/);
  });

  it('a second names-only reply lets the split go in its own line, nothing saved', async () => {
    const w = await person();
    await w.ask('split a 48 pound dinner with my mate sam');
    await w.ask('sam');
    const txns = w.s().txns.length;
    const out = await w.ask('sam');
    expect(out).toMatch(/split/i);
    expect(w.s().flow).toBeUndefined();
    expect(w.s().txns.length).toBe(txns);
  });
});

describe('moving money between their own accounts', () => {
  const accounts = ['Chase', 'Current account', 'Saver', 'Royal Bank of Plaid', 'Plaid Checking', 'Plaid Credit Card'];
  const goals = ['Italy holiday', 'Holiday'];

  it('both sides their own banks or accounts: the fixed line; a goal, a person or a question: not this', () => {
    for (const t of ['move 20 from chase to plaid', 'transfer £50 from my current account to savings', 'can you move money from chase to my saver', 'move £100 from plaid checking to chase please']) {
      expect(ownAccountsMove(t, accounts, goals), t).toBe(CANT_MOVE_OWN);
    }
    for (const t of ['move 20 to holiday', 'put £20 into holiday', 'send 20 from chase to sam', 'how do i move money from chase to plaid', 'move 20 from chase to holiday']) {
      expect(ownAccountsMove(t, accounts, goals), t).toBeNull();
    }
    expect(ownAccountsMove('move 20 from chase to savings', accounts, ['Savings'])).toBeNull();
  });

  it('is answered with no model call and nothing changed', async () => {
    const llm = new FakeLlm({ classify: null, reply: 'I only help with money.' });
    const w = await person(llm);
    const goals = JSON.stringify(w.s().goals);
    // (Intent push, 20 Nov 2026: the account it goes to is named.)
    expect(await w.ask('move 20 from chase to plaid')).toBe("Royal Bank of Plaid is one of your own accounts. I can't move money between your own accounts yet, but your Chase app can do it in a minute.");
    expect(llm.classifyCalls.length + llm.replyCalls.length).toBe(0);
    expect(JSON.stringify(w.s().goals)).toBe(goals);
    expect(CANT_MOVE_OWN).not.toMatch(/—/);
  });
});

describe('"how much have I spent this week" is the week\'s own line', () => {
  it('the same total as "how much is left this week" says, never a model\'s other figure', async () => {
    const llm = new FakeLlm({ classify: null, reply: 'You have spent £40 this week.' });
    const w = await person(llm);
    const out = await w.ask('how much have i spent this week');
    expect(out).toMatch(/spent\*? (?:since you joined )?this week/);
    expect(out).not.toMatch(/£40\b/);
    expect(llm.replyCalls.length).toBe(0);
  });
});

describe('a correction whose answer is the last reply again', () => {
  it('"no, this month" after this month\'s answer says it was already this month, then the answer', async () => {
    const llm = new FakeLlm({ classify: (t: string) => (/shopping|this month/.test(t) ? command('how much have I spent on shopping this month') : null), reply: null });
    const w = await person(llm);
    const first = await w.ask('how much on shopping this month');
    expect(first).toMatch(/on shopping this month/);
    const again = await w.ask('no, this month');
    expect(again).toBe(`That was already for this month.\n\n${first}`);
  });

  it('a correction with a new answer is said as it is', async () => {
    const llm = new FakeLlm({ classify: (t: string) => (/last month/.test(t) ? command('how much have I spent on shopping last month') : command('how much have I spent on shopping this month')), reply: null });
    const w = await person(llm);
    await w.ask('how much on shopping this month');
    expect(await w.ask('no, last month')).not.toMatch(/^That was already/);
  });
});

describe('a correction that names one goal', () => {
  it('"no i meant the italy holiday goal" is that goal\'s status, by code, with no model call', async () => {
    const llm = new FakeLlm({ classify: command('is my Italy holiday goal on track'), reply: null });
    const w = await person(llm);
    await w.ask('am i on track for italy');
    const calls = llm.classifyCalls.length;
    const out = await w.ask('no i meant the italy holiday goal');
    expect(out).toMatch(/^\*Italy holiday: £200 of £1,200 saved, £1,000 to go\.\*/);
    expect(llm.classifyCalls.length).toBe(calls);
  });

  it('a correction with more than the goal in it is not read here', async () => {
    const llm = new FakeLlm({ classify: null, reply: null });
    const w = await person(llm);
    await w.ask('am i on track for italy');
    const calls = llm.classifyCalls.length;
    await w.ask('no i meant how much i spent on the italy holiday last month');
    expect(llm.classifyCalls.length).toBeGreaterThan(calls);
  });
});

describe('"and chase?" straight after balances', () => {
  it('that bank\'s balances to the penny, no model call; after anything else it is not read here', async () => {
    const llm = new FakeLlm({ classify: null, reply: 'Your Chase accounts have £544 in total.' });
    const w = await person(llm);
    await w.ask('how much is in plaid');
    const calls = llm.classifyCalls.length + llm.replyCalls.length;
    const out = await w.ask('and chase?');
    expect(out).toMatch(/Current account: £454\.34/);
    expect(out).toMatch(/Saver: £90\.00/);
    expect(out).not.toMatch(/Plaid Checking/);
    expect(llm.classifyCalls.length + llm.replyCalls.length).toBe(calls);
    await w.ask('how much did i spend on food last month');
    const after = llm.classifyCalls.length + llm.replyCalls.length;
    // (3 Dec 2026, brain/meant.ts: after a question that is not about balances, it is that question asked again for the bank.)
    const again = await w.ask('and chase?');
    expect(again).toMatch(/^£[\d.]+ spent on food on Chase last month/);
    expect(llm.classifyCalls.length + llm.replyCalls.length).toBe(after);
  });
});

describe('"the biggest thing that wasn\'t a bill"', () => {
  it('is the everyday biggest spend, never the bills due', async () => {
    const w = await person();
    const out = await w.ask('and the biggest thing that wasnt a bill?');
    expect(out).toMatch(/^Your biggest spend this month was £39\.80 at ASOS\.COM/);
    expect(out).not.toMatch(/Coming out/);
  });
});

describe('a plain question whose model answer the guard refused twice', () => {
  it('"when do I get paid?" gets the pay day by code, never another fixed reply', async () => {
    const llm = new FakeLlm({ classify: { intent: { type: 'unknown' }, confidence: 0.9, source: 'llm', facts: true }, reply: 'You have 2 regular payments coming in.' });
    const w = await person(llm);
    const out = await w.ask('when do I get paid?');
    // (Live findings L4, 19 Nov 2026: a pay-day question is the code's own for every account, before any model: no model call at all now.)
    expect(llm.replyCalls.length).toBe(0);
    expect(out).toMatch(/Your next pay is due Mon 30 Nov/);
    expect(out).not.toMatch(/Here's how I got/);
  });
});
