// Hardening B4 (DAT-4, DAT-12): a total in pounds over a rolling 24 hours (SEND_MONEY_DAY_MAX, default £500) beside the count, a lower cap
// for a payee saved under 24 hours ago (SEND_MONEY_NEW_PAYEE_MAX, default £100), the count over a rolling 24 hours (never a calendar day
// the person can move with their time zone), and one start-up line naming any send-money limit that is not the default.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DETAILS, sendJay, world, type World } from './support/sendWorld';
import { sendMoneyDayMaxMinor, sendMoneyLimitNote, sendMoneyNewPayeeMaxMinor } from '../src/features';
import * as copy from '../src/copy/sendMoney';

afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

/** Jay saved two days ago (no longer new), with no payments in the last 24 hours. */
async function oldJay(w: World): Promise<void> {
  await sendJay(w, 'send £20 to Jay');
  const s = w.s();
  const twoDays = new Date(w.deps.clock.now().getTime() - 2 * 86_400_000).toISOString();
  s.sendPayees![0].at = twoDays as never;
  for (const r of s.sends ?? []) r.at = twoDays as never;
  w.deps.store.put(s);
}

async function pay(w: World, words: string): Promise<string> {
  const back = await w.say(words);
  if (!back.startsWith('Send ')) return back;
  const out = await w.say('YES');
  await w.flush();
  return out;
}

describe('B4: the settings', () => {
  it('SEND_MONEY_DAY_MAX and SEND_MONEY_NEW_PAYEE_MAX: whole pounds, a typo keeps the default', () => {
    expect(sendMoneyDayMaxMinor({})).toBe(50_000);
    expect(sendMoneyDayMaxMinor({ SEND_MONEY_DAY_MAX: '300' })).toBe(30_000);
    expect(sendMoneyNewPayeeMaxMinor({})).toBe(10_000);
    expect(sendMoneyNewPayeeMaxMinor({ SEND_MONEY_NEW_PAYEE_MAX: '50' })).toBe(5_000);
    for (const v of ['', '0', '1.5', '-1', 'lots', '1e3', '10001']) {
      expect(sendMoneyDayMaxMinor({ SEND_MONEY_DAY_MAX: v }), v).toBe(50_000);
      expect(sendMoneyNewPayeeMaxMinor({ SEND_MONEY_NEW_PAYEE_MAX: v }), v).toBe(10_000);
    }
  });

  it('the start-up line names only the limits that are not the default, names and values only', () => {
    expect(sendMoneyLimitNote({})).toBeNull();
    expect(sendMoneyLimitNote({ SEND_MONEY_MAX: '250', SEND_MONEY_PER_DAY: '3' })).toBeNull();
    expect(sendMoneyLimitNote({ SEND_MONEY_MAX: '1000', SEND_MONEY_DAY_MAX: '2000', SEND_MONEY_PER_DAY: '10', SEND_MONEY_NEW_PAYEE_MAX: '100' }))
      .toBe('Send money limits not at their defaults: SEND_MONEY_MAX=1000, SEND_MONEY_PER_DAY=10, SEND_MONEY_DAY_MAX=2000');
  });
});

describe('B4: a new payee', () => {
  it('over £100 to someone new is refused before any detail is asked, with the limit stated', async () => {
    const w = await world();
    expect(await w.say('send £150 to Jay')).toBe(copy.newPayeeCap('£100'));
    expect(w.s().flow).toBeUndefined();
    expect(w.paths()).toEqual([]);
  });

  it('£100 to someone new goes; a second payment to them inside their first day may not take the total past £100', async () => {
    const w = await world();
    await w.say('send £80 to Jay');
    await w.say(DETAILS);
    await w.say('YES');
    await w.flush();
    expect(await w.say('send £30 to Jay')).toBe(copy.newPayeeCap('£100'));
    expect(await pay(w, 'send £20 to Jay')).toContain('Tap to approve');
    // A day after they were saved, the usual limits apply.
    w.at('2026-11-17', '13:00');
    expect(await w.say('send £150 to Jay')).toMatch(/^Send £150 to Jay Smith/);
  });

  it('SEND_MONEY_NEW_PAYEE_MAX changes the cap', async () => {
    const w = await world({ env: { SEND_MONEY_NEW_PAYEE_MAX: '50' } });
    expect(await w.say('send £60 to Jay')).toBe(copy.newPayeeCap('£50'));
  });
});

describe('B4: the total over 24 hours', () => {
  it('£500 in total: the payment that would pass it is refused with what is left', async () => {
    const w = await world({ env: { SEND_MONEY_PER_DAY: '10' } });
    await oldJay(w);
    expect(await pay(w, 'send £250 to Jay')).toContain('Tap to approve');
    expect(await pay(w, 'send £200 to Jay')).toContain('Tap to approve');
    expect(await w.say('send £60 to Jay')).toBe(copy.dayTotalCap('£500', '£50'));
    expect(await pay(w, 'send £50 to Jay')).toContain('Tap to approve');
    expect(await w.say('send £1 to Jay')).toBe(copy.dayTotalCap('£500', '£0'));
  });

  it('checked again at the YES', async () => {
    const w = await world({ env: { SEND_MONEY_DAY_MAX: '300' } });
    await oldJay(w);
    expect(await w.say('send £200 to Jay')).toMatch(/^Send £200/);
    // Meanwhile another £200 went (as from a second read-back).
    const s = w.s();
    s.sends = [...(s.sends ?? []), { id: 'x', paymentId: 'p-x', amountMinor: 20_000, day: '2026-11-16', at: w.deps.clock.now().toISOString(), status: 'pending' }] as never;
    w.deps.store.put(s);
    expect(await w.say('YES')).toBe(copy.dayTotalCap('£300', '£100'));
  });

  it('a payment that did not go through does not count toward the total', async () => {
    const w = await world();
    await oldJay(w);
    const s = w.s();
    s.sends = [...(s.sends ?? []), { id: 'x', paymentId: 'p-x', amountMinor: 45_000, day: '2026-11-16', at: w.deps.clock.now().toISOString(), status: 'not_sent' }] as never;
    w.deps.store.put(s);
    expect(await w.say('send £100 to Jay')).toMatch(/^Send £100/);
  });

  it('rolling: 23 hours later the earlier payments still count; 25 hours later they do not', async () => {
    const w = await world();
    await oldJay(w);
    await pay(w, 'send £250 to Jay');
    await pay(w, 'send £250 to Jay');
    w.at('2026-11-17', '11:00');
    expect(await w.say('send £10 to Jay')).toBe(copy.dayTotalCap('£500', '£0'));
    w.at('2026-11-17', '13:30');
    expect(await w.say('send £10 to Jay')).toMatch(/^Send £10/);
  });
});

describe('B4 / DAT-12: the count is a rolling 24 hours', () => {
  it('3 payments, then a new calendar day (as a time-zone change would make) does not open a fourth', async () => {
    const w = await world();
    await oldJay(w);
    for (let i = 0; i < 3; i++) expect(await pay(w, 'send £5 to Jay')).toContain('Tap to approve');
    expect(await w.say('send £5 to Jay')).toBe(copy.dailyCap(3));
    w.at('2026-11-17', '00:30'); // the next calendar day, 12 hours on
    expect(await w.say('send £5 to Jay')).toBe(copy.dailyCap(3));
    w.at('2026-11-17', '12:30');
    expect(await w.say('send £5 to Jay')).toMatch(/^Send £5/);
  });

  it('the words state the limit', () => {
    expect(copy.dailyCap(3)).toBe("That's 3 payments in the last 24 hours, the most I can send. Try again later.");
    expect(copy.newPayeeCap('£100')).toContain('£100');
    expect(copy.dayTotalCap('£500', '£50')).toContain('£500');
  });
});
