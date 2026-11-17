// Hardening B1 (DAT-1, DAT-7): every new person to pay is named in the reply that goes out when they are saved, with PASSKEY_ENABLED on
// or off, and NOT ME is a rule in the chat (no passkey, no model): it removes anyone saved to pay in the last 12 hours, drops a read-back
// waiting for its YES, and says what it removed. With nothing recent it says so plainly.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DETAILS, LINK_URL, say, sendJay, world, type World } from './support/sendWorld';
import { PASSKEY_TRUST_MS } from '../src/lock/strength';
import * as copy from '../src/copy/sendMoney';

afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

const NOTICE = "I've saved Jay as someone you can pay. Not you? Reply NOT ME.";
const modelCalls = (w: World): number => w.llm.replyCalls.length + w.llm.classifyCalls.length;

describe('B1: the new-payee notice, PASSKEY_ENABLED off', () => {
  it('a new payee: its time is kept and the approval reply ends with the notice naming them', async () => {
    const w = await world();
    const out = await sendJay(w);
    expect(out.at(-1)!.endsWith(NOTICE)).toBe(true);
    expect(out.at(-1)).toContain(LINK_URL);
    expect(w.s().sendPayees).toHaveLength(1);
    expect(w.s().sendPayees![0].at).toBe(w.deps.clock.now().toISOString());
  });

  it('a saved payee reused gets no notice', async () => {
    const w = await world();
    await sendJay(w);
    await w.say('send £5 to Jay');
    const out = await w.say('YES');
    expect(out).not.toContain('Not you?');
  });
});

describe('B1: NOT ME as a rule, PASSKEY_ENABLED off', () => {
  it('removes the payee saved in the last 12 hours, says who, never asks the model; the next send asks for details again', async () => {
    const w = await world();
    await sendJay(w);
    const calls = modelCalls(w);
    const out = await w.say('NOT ME');
    expect(out).toContain(copy.notMeRemoved(['Jay']));
    expect(out).not.toMatch(/private mode/i);
    expect(w.s().sendPayees ?? []).toHaveLength(0);
    expect(modelCalls(w)).toBe(calls);
    expect(await w.say('send £20 to Jay')).toMatch(/^What's Jay's sort code/);
  });

  it('a payment already handed to the bank stays as it is, and the reply says nothing moves without approval', async () => {
    const w = await world({ statuses: ['PAYMENT_STATUS_INPUT_NEEDED'], sleep: () => new Promise<void>(() => {}) });
    await w.say('send £20 to Jay');
    await w.say(DETAILS);
    await w.say('YES'); // not flushed: the payment is still pending
    const out = await w.say('not me');
    expect(out).toContain(copy.notMeRemoved(['Jay']));
    expect(out).toContain(copy.PENDING_NOTHING_MOVES);
    expect(w.s().sends?.[0].status).toBe('pending');
  });

  it('drops a read-back waiting for its YES: the YES that follows sets nothing up', async () => {
    const w = await world();
    await w.say('send £20 to Jay');
    await w.say(DETAILS);
    expect(w.s().flow?.type).toBe('send_money');
    expect(await w.say("that wasn't me")).toBe(copy.NOT_ME_FLOW_ONLY);
    expect(w.s().flow).toBeUndefined();
    await w.say('YES');
    expect(w.paths()).toEqual([]);
  });

  it('nothing recent: one plain line, nothing removed, no model', async () => {
    const w = await world();
    await sendJay(w);
    w.at('2026-11-17', '09:00'); // 21 hours later: Jay is no longer new
    const calls = modelCalls(w);
    expect(await w.say('not me')).toBe(copy.NOT_ME_NOTHING);
    expect(w.s().sendPayees).toHaveLength(1);
    expect(modelCalls(w)).toBe(calls);
  });

  it('a payee exactly 12 hours old or with no time kept is never removed', async () => {
    const w = await world();
    await sendJay(w);
    const s = w.s();
    s.sendPayees![0].at = new Date(w.deps.clock.now().getTime() - PASSKEY_TRUST_MS).toISOString() as never;
    w.deps.store.put(s);
    expect(await w.say('not me')).toBe(copy.NOT_ME_NOTHING);
    delete w.s().sendPayees![0].at;
    expect(await w.say('not me')).toBe(copy.NOT_ME_NOTHING);
    expect(w.s().sendPayees).toHaveLength(1);
  });

  it('send money off: NOT ME still gets a plain, true line, never the model', async () => {
    const w = await world({ env: { SEND_MONEY_ENABLED: '' } });
    const calls = modelCalls(w);
    expect(await w.say('NOT ME')).toBe(copy.NOT_ME_NOTHING_GENERAL);
    expect(modelCalls(w)).toBe(calls);
  });

  it('the words are short and end with a next step', () => {
    for (const line of [copy.notMeRemoved(['Jay', 'Mum']), copy.NOT_ME_FLOW_ONLY, copy.NOT_ME_NOTHING, copy.NOT_ME_NOTHING_GENERAL, copy.newPayeeNotice('Jay')]) {
      expect(line.length).toBeLessThan(200);
      expect((line.match(/\?/g) ?? []).length).toBeLessThanOrEqual(1);
    }
    expect(copy.notMeRemoved(['Jay', 'Mum'])).toBe("Done. I've removed Jay and Mum from the people you can pay.");
  });
});

// The same rule reached with PASSKEY_ENABLED=1 when the passkey NOT ME found nothing (no notice in its window, nothing it could cancel).
describe('B1: PASSKEY_ENABLED on', () => {
  it('the notice is the same line, and NOT ME with nothing recent is the plain line, not the model', async () => {
    const w = await world({ env: { PASSKEY_ENABLED: '1' } });
    const out = await sendJay(w);
    expect(out.at(-1)!.endsWith(NOTICE)).toBe(true);
    w.at('2026-11-18', '09:00');
    const calls = modelCalls(w);
    expect(await say(w, 'not me')).toEqual([copy.NOT_ME_NOTHING]);
    expect(modelCalls(w)).toBe(calls);
  });
});
