// Hardening B2 (DAT-2): "remove Jay", "forget Jay", "delete payee Jay", "remove Jay from my payees" remove a saved person to pay after a
// YES, and say so. Several accounts under the name: the "Which Jay?" list first. Rules only, never a model.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { sendJay, world, type World } from './support/sendWorld';
import * as copy from '../src/copy/sendMoney';

afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

const ASK = 'Remove Jay Smith (account ending 7729) from the people you can pay? Reply YES.';
const modelCalls = (w: World): number => w.llm.replyCalls.length + w.llm.classifyCalls.length;

describe('B2: removing a saved person to pay', () => {
  for (const words of ['remove Jay', 'forget Jay', 'delete payee Jay', 'remove Jay from my payees', 'Please remove jay.']) {
    it(`"${words}": asks once, removes on YES, says so; the next send asks for the details again`, async () => {
      const w = await world();
      await sendJay(w);
      const calls = modelCalls(w);
      expect(await w.say(words)).toBe(ASK);
      expect(w.s().sendPayees).toHaveLength(1);
      expect(await w.say('YES')).toBe(copy.payeeRemoved('Jay', '7729'));
      expect(w.s().sendPayees ?? []).toHaveLength(0);
      expect(modelCalls(w)).toBe(calls);
      expect(await w.say('send £20 to Jay')).toMatch(/^What's Jay's sort code/);
    });
  }

  it('no keeps the payee and says so; nothing is removed', async () => {
    const w = await world();
    await sendJay(w);
    expect(await w.say('forget Jay')).toBe(ASK);
    expect(await w.say('no')).toBe(copy.payeeKept('Jay'));
    expect(w.s().sendPayees).toHaveLength(1);
    expect(w.s().flow).toBeUndefined();
  });

  it('the thread keeps the question without the holder name', async () => {
    const w = await world();
    await sendJay(w);
    await w.say('remove Jay');
    expect(w.sent().at(-1)).toBe('Remove Jay (account ending 7729) from the people you can pay? Reply YES.');
  });

  it('several accounts under the name: "Which Jay?" first, then the question for the one picked', async () => {
    const w = await world();
    await sendJay(w);
    await w.say('send £5 to Jay');
    await w.say('04-00-04 87654321 Jay Smith'); // a second account under the same name
    await w.say('YES');
    await w.flush();
    expect(w.s().sendPayees).toHaveLength(2);
    const which = await w.say('remove Jay');
    expect(which).toBe('Which Jay? Reply with a number:\n1. Account ending 7729\n2. Monzo account ending 4321');
    expect(await w.say('2')).toBe('Remove Jay Smith (Monzo account ending 4321) from the people you can pay? Reply YES.');
    expect(await w.say('yes')).toBe(copy.payeeRemoved('Jay', '4321'));
    expect(w.s().sendPayees).toHaveLength(1);
  });

  it('no one saved by that name: "forget Jay" is read as usual; "delete payee Jay" says there is no such payee', async () => {
    const w = await world();
    expect(await w.say('delete payee Jay')).toBe(copy.noSuchPayee('Jay'));
    expect(w.s().flow).toBeUndefined();
    const out = await w.say('forget Jay');
    expect(out).not.toBe(copy.noSuchPayee('Jay'));
  });

  it('not a payee: "forget it" and "remove bank" are never read as removing someone', async () => {
    const w = await world();
    await sendJay(w);
    for (const t of ['forget it', 'remove bank', 'delete my data']) {
      expect(await w.say(t), t).not.toMatch(/people you can pay/);
      expect(w.s().sendPayees, t).toHaveLength(1);
    }
  });

  it('a YES after the question never sets up a payment', async () => {
    const w = await world();
    await sendJay(w);
    const made = w.paths().length;
    await w.say('remove Jay');
    await w.say('YES');
    expect(w.paths()).toHaveLength(made);
  });
});
