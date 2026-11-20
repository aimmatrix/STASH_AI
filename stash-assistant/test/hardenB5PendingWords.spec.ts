// Hardening B5 (UX-6, UX-7, UX-13). While a payment is pending (a record exists, not final), "cancel", "don't send it", "stop it", "cancel
// the payment" get the truth (nothing leaves the account without the person's approval at their bank), never the billing reply and never
// the opt-out. A bare "stop" stays the carrier opt-out. Near-yes words at the read-back keep it open once and ask for a plain YES; a second
// non-YES ends it with a line that says nothing was sent. The approval message says nothing is sent until it is approved.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DETAILS, LINK_URL, sendJay, world } from './support/sendWorld';
import * as copy from '../src/copy/sendMoney';

afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

/** A payment set up, its link out, and the bank not yet answered (no flush: the check is still waiting). */
async function pending() {
  const w = await world({ statuses: ['PAYMENT_STATUS_INPUT_NEEDED'], sleep: () => new Promise<void>(() => {}) });
  await w.say('send £20 to Jay');
  await w.say(DETAILS);
  expect(await w.say('YES')).toContain(LINK_URL);
  expect(w.s().sends?.[0].status).toBe('pending');
  return w;
}

describe('B5 / UX-6: cancel words while a payment is pending', () => {
  for (const t of ['cancel', 'Cancel!', "don't send it", 'dont send it', 'stop it', 'cancel the payment', 'stop the payment', 'cancel it']) {
    it(`"${t}": the nothing-moves line; not billing, not an opt-out`, async () => {
      const w = await pending();
      expect(await w.say(t)).toBe(copy.PENDING_NOTHING_MOVES);
      expect(w.s().profile.stopped).toBeFalsy();
      expect(w.s().profile.paused).toBeFalsy();
      expect(w.s().sends?.[0].status).toBe('pending');
    });
  }

  it('a bare "stop" is still the opt-out', async () => {
    const w = await pending();
    await w.say('stop');
    expect(w.s().profile.stopped).toBe(true);
  });

  it('no payment pending: "cancel" is the billing reply as before', async () => {
    const w = await world();
    await sendJay(w); // flushed: the payment is final
    expect(await w.say('cancel')).not.toBe(copy.PENDING_NOTHING_MOVES);
  });

  it('a pending record older than a day no longer takes the words', async () => {
    const w = await pending();
    w.at('2026-11-17', '13:00');
    expect(await w.say('cancel')).not.toBe(copy.PENDING_NOTHING_MOVES);
  });
});

// Fast transfer (owner, 20 Nov 2026): "ok", "sure", "go ahead" are a yes at the read-back (the bank approval is the consent); a yes said
// as a question ("ok?", "sure?") still gets the one plain-YES ask.
describe('B5 / UX-7: near-yes words at the read-back', () => {
  for (const t of ['ok', 'sure', 'go ahead', 'Okay', 'confirm', 'do it']) {
    it(`"${t}" sends, exactly as YES does`, async () => {
      const w = await world();
      await w.say('send £20 to Jay');
      await w.say(DETAILS);
      expect(await w.say(t)).toContain(LINK_URL);
      expect(w.s().flow).toBeUndefined();
    });
  }

  for (const t of ['ok?', 'sure?']) {
    it(`"${t}" keeps the read-back open once and asks for a plain YES; YES then sends`, async () => {
      const w = await world();
      await w.say('send £20 to Jay');
      await w.say(DETAILS);
      expect(await w.say(t)).toBe(copy.plainYes('£20', 'Jay Smith', '7729'));
      expect(w.s().flow).toMatchObject({ type: 'send_money', awaiting: 'confirm' });
      expect(w.paths()).toEqual([]);
      expect(await w.say('YES')).toContain(LINK_URL);
    });
  }

  it('a second doubtful yes ends it and says nothing was sent', async () => {
    const w = await world();
    await w.say('send £20 to Jay');
    await w.say(DETAILS);
    await w.say('ok?');
    expect(await w.say('sure?')).toBe(copy.CANCELLED);
    expect(w.s().flow).toBeUndefined();
    await w.say('YES');
    expect(w.paths()).toEqual([]);
  });

  it('the thread keeps the plain-YES question with the nickname only', async () => {
    const w = await world();
    await w.say('send £20 to Jay');
    await w.say(DETAILS);
    await w.say('ok?');
    expect(w.sent().at(-1)).toBe(copy.plainYes('£20', 'Jay', '7729'));
  });

  it('"no" still ends it at once', async () => {
    const w = await world();
    await w.say('send £20 to Jay');
    await w.say(DETAILS);
    expect(await w.say('no')).toBe(copy.CANCELLED);
  });
});

describe('B5 / UX-13: the approval message', () => {
  it('says nothing is sent until it is approved', async () => {
    const w = await world();
    const out = await sendJay(w);
    expect(out.at(-1)!.split('\n').slice(0, 2)).toEqual([`Tap to approve the £20 to Jay in your bank: ${LINK_URL}`, copy.NOTHING_UNTIL_APPROVED]);
  });

  it('the words', () => {
    expect(copy.plainYes('£20', 'Jay Smith', '7729')).toBe('To send it I need a plain YES. Reply YES to send £20 to Jay Smith (account ending 7729), or CANCEL.');
    // (Fast transfer: never "say send £20 to Jay": they just said it.)
    expect(copy.cancelledReadAsNo('£20', 'Jay')).toBe('OK, nothing sent.');
  });
});
