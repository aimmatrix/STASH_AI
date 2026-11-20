// Live iMessage test, 17 Nov 2026 (owner screenshot): four replies that read the person wrong.
//   "003618 162629178"                    -> "It's 8 digits." (said what it wanted, not that theirs had too many)
//   "Jay test send £3"                    -> logged as spending "£3 on jay test send"
//   "I want to buy my mom a handbag £30"  -> "I couldn't read that limit."
//   "My limit is £80"                     -> "Thanks. I haven't counted £80 as spending."
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DETAILS, world, type World } from './support/sendWorld';
import { followUpFind, readFindSentence } from '../src/brain/findTurn';
import { readSendSentence } from '../src/brain/sendMoneyTurn';
import { deflection } from '../src/brain/deflect';

afterEach(() => { vi.unstubAllEnvs(); });

async function sayAll(w: World, t: string): Promise<string> {
  w.deps.clock.set(new Date(w.deps.clock.now().getTime() + 30_000).toISOString());
  const n = w.sent().length;
  await w.say(t);
  await w.flush();
  return w.sent().slice(n).join('\n');
}

async function withJayTest(env: Record<string, string> = {}): Promise<World> {
  const w = await world({ env: { SEND_LATER_ENABLED: '1', ...env } });
  await sayAll(w, 'send £20 to Jay test for dinner');
  await sayAll(w, DETAILS);
  await sayAll(w, 'YES');
  return w;
}

describe('send money', () => {
  it('an account number with the wrong length says what UK numbers look like and asks again', async () => {
    const w = await withJayTest();
    await sayAll(w, 'send £3 to Muhammad in 1 minute');
    expect(await sayAll(w, '003618 162629178')).toBe("Got the sort code 00-36-18. That account number doesn't look right though: UK account numbers are 8 digits. Can you check it?");
  });

  it('"Jay test send £3" after a refused account number is a send to the saved Jay test, never logged', async () => {
    const w = await withJayTest();
    await sayAll(w, 'send £3 to Muhammad in 1 minute');
    await sayAll(w, '003618 162629178');
    const txns = w.s().txns.length;
    const out = await sayAll(w, 'Jay test send £3');
    expect(out).toContain('£3');
    expect(out).toContain('Reply YES');
    expect(out).not.toMatch(/Got it|on jay test send/);
    expect(w.s().txns.length).toBe(txns);
  });

  it('"send £3 to Jay test" after a refused account number is read as a new send', async () => {
    const w = await withJayTest();
    await sayAll(w, 'send £3 to Muhammad');
    await sayAll(w, '003618 162629178');
    const out = await sayAll(w, 'send £3 to Jay test');
    expect(out).toContain('Reply YES');
    expect(out).not.toContain('To pay Jay');
  });

  it('a send with no one named is never spending', async () => {
    const w = await withJayTest();
    for (const t of ['send £3', 'just send £3']) {
      const txns = w.s().txns.length;
      expect(await sayAll(w, t)).toBe('To pay someone, say "send £3 to" and their name.');
      expect(w.s().txns.length).toBe(txns);
    }
  });

  it('reads the name first, then send', () => {
    expect(readSendSentence('Jay test send £3')).toEqual({ amountMinor: 300, currency: 'GBP', name: 'Jay Test' });
    expect(readSendSentence('Muhammad, send £20 for dinner')).toEqual({ amountMinor: 2000, currency: 'GBP', name: 'Muhammad', reason: 'dinner' });
    for (const t of ['just send £3', 'ok send £3', 'I send £3', 'Jay pay £3', 'can you send £3', 'then send £3']) expect(readSendSentence(t)).toBeNull();
    vi.stubEnv('SEND_MONEY_ENABLED', '1');
    expect(deflection('ok then transfer £10')).toBe('To pay someone, say "send £10 to" and their name.');
  });
});

describe('shopping', () => {
  const read = (t: string) => readFindSentence(t, { names: [], currency: 'GBP', country: 'GB' });

  it('one bare amount at the end of a find is its limit', () => {
    for (const [t, max] of [['I want to buy my mom a handbag £30', 3000], ['find an air fryer, £60', 6000], ['find a kettle - £25', 2500]] as const) {
      const r = read(t);
      expect(r?.kind).toBe('search');
      if (r?.kind === 'search') expect(r.request.priceMax).toEqual({ minor: max, inclusive: true });
    }
    // Two amounts, or one after a word the limit reader owns, are not guessed at.
    expect(read('find a phone case £5 and a charger £10')).toEqual({ kind: 'skip', reason: 'unclear_amount' });
  });

  it('a limit on its own just after a find searches the same item with it', async () => {
    const w = await world({ env: { SEARCH_ENABLED: '1' } });
    await sayAll(w, 'I want to buy my mom a handbag £30');
    expect(w.s().findFollow?.phrase).toBe('my mom a handbag');
    const s = w.s();
    const now = w.deps.clock.now();
    expect(followUpFind(s, 'My limit is £80', now)).toBe('find my mom a handbag up to £80');
    expect(followUpFind(s, 'under £50', now)).toBe('find my mom a handbag under £50');
    expect(followUpFind(s, '£50 tops', now)).toBe('find my mom a handbag up to £50');
    expect(followUpFind(s, '£80', now)).toBeNull(); // a bare amount is only the answer when Stash asked for the limit
    expect(followUpFind(s, 'coffee £3', now)).toBeNull();
    const txns = w.s().txns.length;
    const out = await sayAll(w, 'My limit is £80');
    expect(out).not.toMatch(/haven't counted|Got it/);
    expect(w.s().txns.length).toBe(txns);
    // Half an hour later it is a plain message again.
    expect(followUpFind(s, 'My limit is £80', new Date(now.getTime() + 31 * 60_000))).toBeNull();
  });

  it('a bare amount answers "I couldn\'t read that limit"', async () => {
    const w = await world({ env: { SEARCH_ENABLED: '1' } });
    expect(await sayAll(w, 'find a handbag £ 30')).toContain("couldn't read that limit");
    expect(followUpFind(w.s(), '£80', w.deps.clock.now())).toBe('find a handbag up to £80');
  });


});
