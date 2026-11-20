// Live test (17 Nov, Terra R7): "what did I spend today" sent while a payment read-back waited got only "OK, nothing sent." and the
// question was lost. A new message at the read-back still ends it (nothing sent, nothing at Plaid) and is then answered as usual.
// Answers to the read-back ("no", "cancel", "ok", "yes but £10") behave as before.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DETAILS, say, world } from './support/sendWorld';

afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

const atReadBack = async () => {
  const w = await world();
  await w.say('send £20 to Jay for dinner');
  expect(await w.say(DETAILS)).toMatch(/^Send £20 to Jay Smith/);
  return w;
};

describe('a new message at the read-back', () => {
  it('ends the payment with one line and answers the question too', async () => {
    const w = await atReadBack();
    const out = await say(w, 'what did I spend today');
    expect(out[0]).toBe('OK, nothing sent.');
    expect(out.length).toBeGreaterThan(1);
    expect(out.slice(1).join('\n')).not.toMatch(/nothing sent/);
    expect(w.s().flow).toBeUndefined();
  });

  it('a new send is read as a new send', async () => {
    const w = await atReadBack();
    const out = await say(w, 'send £5 to Sam');
    expect(out[0]).toBe('OK, nothing sent.');
    expect(out.slice(1).join('\n')).toMatch(/Sam/);
  });

  it('a YES afterwards sets nothing up', async () => {
    const w = await atReadBack();
    await say(w, 'what did I spend today');
    expect(await w.say('YES')).not.toMatch(/Tap to approve/);
  });

  // (Fast transfer, 20 Nov 2026: "yes but £10" now reads £10 back instead; see test/fastTransfer.spec.ts.)
  for (const answer of ['no', 'cancel', 'no not now', 'dont send it']) {
    it(`"${answer}" still just ends it with one line`, async () => {
      const w = await atReadBack();
      const out = await say(w, answer);
      expect(out).toHaveLength(1);
      expect(out[0]).toMatch(/^OK, nothing sent\./);
    });
  }

  it('"ok?" still asks once for a plain YES ("ok" is a yes since fast transfer)', async () => {
    const w = await atReadBack();
    expect(await w.say('ok?')).toMatch(/^To send it I need a plain YES/);
  });
});
