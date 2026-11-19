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
    expect(await w.ask('move 20 from chase to plaid')).toBe(CANT_MOVE_OWN);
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
