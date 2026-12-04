// Security run S6.3: the scam warning (SCAM_GUARD_ENABLED=1). One line added to the normal reply (never its own message, never instead
// of it), rules only, whole phrases, at most SCAM_LINE_PER_DAY a day per person. Through the real router with a fake bank; no model.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { handleInbound } from '../src/brain/router';
import { SCAM_LINE_PER_DAY, SCAM_PATTERNS, scamLineFor, scamPatternOf } from '../src/brain/scamGuard';
import { londonAt } from '../src/clock';
import { checkMessage } from '../src/copy/format';
import * as sec from '../src/copy/security';
import { bankWorld } from './support/fakeBank';

const START = londonAt('2026-11-16', '10:00').toISOString();
const DAY = 24 * 60 * 60 * 1000;
type Env = Record<string, string>;
afterEach(() => { vi.unstubAllEnvs(); });

/** One message per pattern (the brief's six shapes), each a whole phrase someone being scammed might send. */
const SCAM_MESSAGES: [pattern: string, text: string][] = [
  ['safe_account', 'they said I need to move my money to a safe account'],
  ['safe_account', 'Should I transfer my savings into a secure account?'],
  ['bank_move', 'my bank told me to move my money'],
  ['bank_move', 'the fraud team asked me to transfer all my savings'],
  ['gift_cards', 'he asked me to buy gift cards'],
  ['gift_cards', 'they want me to pay in itunes cards'],
  ['code', 'someone asked for my code'],
  ['code', 'the bank wants my one-time code'],
  ['release_fee', 'I have to pay a fee to release my parcel'],
  ['release_fee', 'they want me to pay a release fee'],
  ['official_pay', 'the police called and I need to pay'],
  ['official_pay', 'HMRC rang and said I owe tax'],
];

/**
 * Ordinary sentences that use the words and get NO line (fail-safe: unsure means say nothing). Listed in the phase report as accepted
 * behaviour: "safe account", "gift card" or "code" alone never trigger it.
 */
const ORDINARY_NO_LINE = [
  'I keep my savings in a safe account at Monzo',
  'my savings are in a safe account',
  'is a safe account a good idea for an emergency fund',
  'I bought a gift card for my sister',
  'spent £20 on a gift card',
  'the waiter asked for my postcode',
  'the shop asked for my discount code',
  'my bank called about my new card',
  'I paid the parking fee',
  'the police called about my stolen bike',
  'my bank said my money is safe',
];

/**
 * Accepted limits the other way: ordinary sentences that DO get the line, because they have the scam's own shape. Listed in the report;
 * the owner may narrow a pattern (owner question C1). The line is advice, adds nothing else, and goes at most once a day.
 */
const ORDINARY_GET_LINE = [
  'I moved my savings to a secure account at Monzo',    // a real move between their own accounts, worded like the scam
  'my nan asked me to buy gift cards for the grandkids', // a family errand
  'the amazon driver asked for my code',                // a delivery PIN
  'my bank told me to move my money into a fixed saver', // real bank advice
  'the police called about the burglary and I need to pay for a new lock',
];

async function world(env: Env) {
  vi.unstubAllEnvs();
  for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v);
  const w = await bankWorld({ clock: 'virtual', start: START });
  /** Each world answers under its own switches (process.env is shared: set them again before every turn). */
    const say = async (text: string) => {
      vi.unstubAllEnvs();
      for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v);
      return (await handleInbound(w.deps, { userId: w.userId, text, channel: 'whatsapp' })).map((m) => m.text);
    };
  return { ...w, say };
}

describe('S6.3 the patterns (rules only, whole phrases)', () => {
  it('every pattern has a message, and each message matches its own pattern', () => {
    expect(new Set(SCAM_MESSAGES.map(([p]) => p))).toEqual(new Set(Object.keys(SCAM_PATTERNS)));
    for (const [p, t] of SCAM_MESSAGES) expect(scamPatternOf(t), t).toBe(p);
  });

  it('ordinary sentences with the words get nothing (accepted limits, listed in the report)', () => {
    for (const t of ORDINARY_NO_LINE) expect(scamPatternOf(t), t).toBeNull();
  });

  it('accepted limits the other way: these ordinary sentences have the scam\'s shape and DO get the line (listed in the report)', () => {
    for (const t of ORDINARY_GET_LINE) expect(scamPatternOf(t), t).not.toBeNull();
  });

  it('the line itself is plain: no question mark, no banned word', () => {
    expect(checkMessage(sec.SCAM_LINE, 'reply')).toEqual([]);
  });
});

describe('S6.3 through the router: one line on the normal reply, once a day', () => {
  // (Second pass, 4 Dec 2026: the warning LEADS the reply. It was its last line, under whatever the reply said.)
  it.each(SCAM_MESSAGES)('%s: "%s" leads the reply with the line (the reply is otherwise exactly the base reply)', async (_p, text) => {
    const base = await world({});
    const on = await world({ SCAM_GUARD_ENABLED: '1' });
    const b = await base.say(text);
    const got = await on.say(text);
    expect(got.length).toBe(b.length); // never a message of its own
    expect(got[0]).toBe(`${sec.SCAM_LINE}\n${b[0]}`);
    expect(got.slice(1)).toEqual(b.slice(1));
    expect(on.store.require(on.userId).flags.scamLine?.count).toBe(1);
  });

  it('a written answer that returns early carries the warning too, and the hold starts (second pass, 4 Dec 2026)', async () => {
    const base = await world({});
    const on = await world({ SCAM_GUARD_ENABLED: '1' });
    const text = 'send £50 to my safe account';
    const b = await base.say(text);
    const got = await on.say(text);
    expect(got).toEqual([`${sec.SCAM_LINE}\n${b[0]}`, ...b.slice(1)]);
    expect(on.store.require(on.userId).flags.scamHold?.at).toBe(on.clock.now().toISOString());
    expect(base.store.require(base.userId).flags.scamHold).toBeUndefined();
  });

  it(`at most ${SCAM_LINE_PER_DAY} a day per person: a second scam message the same day gets the base reply; the next day, the line again`, async () => {
    const base = await world({});
    const on = await world({ SCAM_GUARD_ENABLED: '1' });
    const [first, second, third] = [SCAM_MESSAGES[2]![1], SCAM_MESSAGES[4]![1], SCAM_MESSAGES[8]![1]];
    expect((await on.say(first)).join('\n')).toContain(sec.SCAM_LINE);
    await base.say(first);
    expect(await on.say(second)).toEqual(await base.say(second));
    for (const w of [on, base]) w.setNow(new Date(w.clock.now().getTime() + DAY).toISOString());
    const next = await on.say(third);
    expect(next[0]).toBe(`${sec.SCAM_LINE}\n${(await base.say(third))[0]}`);
  });

  it('switch off (unset, 0, true): scamLineFor is null and the router answers exactly as the base', async () => {
    const base = await world({});
    for (const v of ['0', 'true']) {
      const off = await world({ SCAM_GUARD_ENABLED: v });
      expect(scamLineFor(off.store.require(off.userId), SCAM_MESSAGES[0]![1], off.clock.now(), { SCAM_GUARD_ENABLED: v })).toBeNull();
      for (const [, t] of SCAM_MESSAGES.slice(0, 4)) expect(await off.say(t), t).toEqual(await base.say(t));
      expect(off.store.require(off.userId).flags.scamLine).toBeUndefined();
    }
  });

  it('an ordinary message with the switch on gets exactly the base reply', async () => {
    const base = await world({});
    const on = await world({ SCAM_GUARD_ENABLED: '1' });
    for (const t of ORDINARY_NO_LINE.slice(0, 4)) expect(await on.say(t), t).toEqual(await base.say(t));
  });
});
