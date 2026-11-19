// Live findings L2 (19 Nov 2026, real iMessage): "spent 20 on shoes" then "no i meant 30" got "I'm not sure what you mean." while
// "actually it was 30" worked. The plain correction words now reach the SAME path (router.ts correct() / fixItem), only with nothing
// open; with a question, read-back or ask open they are read exactly as before (the before / after hunt table, docs/stash-assistant).
import { describe, expect, it } from 'vitest';
import { person } from './support/reviewX4';
import { FakeLlm } from '../src/brain/llm';
import { meantCorrection, parseCorrection } from '../src/brain/rules';

const SHOES = (s: { txns: { amount: number; description: string; type: string }[] }) => s.txns.filter((t) => t.type === 'cash_manual').map((t) => -t.amount);

describe('the reader', () => {
  it('reads the plain forms as an amount said as a fix', () => {
    expect(meantCorrection('no i meant 30')).toEqual({ type: 'amount', to: 3000, explicit: true });
    expect(meantCorrection('I meant £30')).toEqual({ type: 'amount', to: 3000, explicit: true });
    expect(meantCorrection('i meant 30 not 20')).toEqual({ type: 'amount', to: 3000, from: 2000, explicit: true });
    for (const t of ['no sorry i meant 30', 'meant 30', 'no 30', 'no, 30', 'no. 30', 'nope 30', 'no sorry 30', 'nah £30'])
      expect(meantCorrection(t), t).toMatchObject({ type: 'amount', to: 3000, explicit: true });
    for (const t of ['no', 'no thanks', 'i meant last week', 'no i meant the italy holiday goal', 'no 30 on lunch', 'i meant 30 quid on lunch', 'no 1', 'no 2', 'i meant 1', 'no 1 2', ''])
      expect(meantCorrection(t), t).toBeNull();
  });
  it('the forms parseCorrection already read are unchanged (and are still read there first)', () => {
    for (const t of ['sorry 30', 'make it 30', 'make that 30', 'it was 30 not 20', '30 not 20', 'actually it was 30'])
      expect(parseCorrection(t, '2026-11-19'), t).toMatchObject({ type: 'amount', to: 3000 });
  });
});

describe('in the chat, straight after a spend: the same path as "actually it was 30"', () => {
  const FORMS = ['no i meant 30', 'i meant 30', 'sorry 30', 'make it 30', 'make that 30', 'it was 30 not 20', '30 not 20', 'no 30', 'actually it was 30'];
  it.each(FORMS)('"%s" changes the shoes to £30, no model, no second spend', async (t) => {
    const llm = new FakeLlm({ classify: null, reply: 'Changed it for you.' });
    const w = await person({ llm });
    await w.ask('spent 20 on shoes');
    const out = await w.ask(t);
    expect(out).toMatch(/^Changed shoes from £20 to £30\./);
    expect(SHOES(w.s())).toEqual([3000]);
    expect(llm.classifyCalls.length + llm.replyCalls.length).toBe(0);
  });

  it('when the spend is not the last thing, the same yes / no ask as "actually it was 30" (nothing changed until yes)', async () => {
    for (const t of ['no i meant 30', 'actually it was 30']) {
      const w = await person();
      await w.ask('spent 20 on shoes');
      await w.ask('how much is left this week');
      const out = await w.ask(t);
      expect(out, t).toMatch(/Do you mean the £20 on shoes\? Reply yes to make it £30, or no to leave it\./);
      expect(SHOES(w.s())).toEqual([2000]);
      expect(await w.ask('yes')).toMatch(/Changed shoes from £20 to £30/);
    }
  });

  it('with something open, "no 30" is read as before: never a change to the shoes', async () => {
    const w = await person();
    await w.ask('spent 20 on shoes');
    expect(await w.ask('split £48 dinner with jay')).toMatch(/Shall I save it\?/);
    await w.ask('no 30');
    expect(SHOES(w.s())[0]).toBe(2000);
    const g = await person();
    await g.ask('spent 20 on shoes');
    await g.ask('save £300 for a bike by march');
    await g.ask('i meant 30');
    expect(SHOES(g.s())).toEqual([2000]);
  });
});
