// Production readiness (23 Nov 2026), review 04:
//  R4-3  "can I afford X" keeps to the same bank-balance cap as "what can I spend today", so the two answers never disagree.
//  R4-4  a £0 week with nothing spent is explained in the today and afford lines, never "You've used all of this week's amount".
import { describe, expect, it } from 'vitest';
import * as copy from '../src/copy/messages';
import * as afford from '../src/copy/afford';
import type { DayState, UserState } from '../src/types';

const day = (o: Partial<DayState> = {}): DayState => ({
  date: '2026-11-10', spentBeforeToday: 0, spentToday: 0, allowanceToday: 0, remainingWeek: 0, daysLeftIncludingToday: 6, overToday: false, overWeek: false, ...o,
});
const ZERO = 'Your week is £0 for now: your bills come to more than I can see coming in. Text "why" to see how I worked it out.';

describe('R4-3: the afford answer keeps to the money in their current accounts', () => {
  const withBalance = async (current: number) => {
    const { chat } = await import('./support/chat');
    const w = await chat({ switches: ['BALANCE_ENABLED'] });
    const st = w.s();
    st.bank = {
      provider: 'truelayer', status: 'ok', ownNames: [], lastSyncAt: w.clock.now().toISOString(), balanceAt: w.clock.now().toISOString(),
      accounts: [{ id: 'a1', type: 'TRANSACTION', name: 'Current', balance: current, currency: 'GBP' }],
    } as unknown as UserState['bank'];
    w.store.put(st);
    return w;
  };

  it('£50 in the current account: "what can I spend today" and "can I afford a £120 coat" agree', async () => {
    const w = await withBalance(5000);
    const today = (await w.say('what can I spend today'))[0];
    expect(today).toMatch(/Your current accounts have £50, so I've kept to that\./);
    const coat = (await w.say('can I afford a £120 coat?'))[0];
    expect(coat).not.toMatch(/would leave you/);
    expect(coat).toMatch(/£50/);
    expect(coat).toMatch(/Your current accounts have £50, so I've kept to that\.$/);
  });

  it('a £20 lunch that fits the balance still fits, and the line says the balance', async () => {
    const w = await withBalance(5000);
    const out = (await w.say('can I afford a £20 lunch?'))[0];
    expect(out).toMatch(/^A £20 lunch fits: you've got £\d+ left today\. It would leave you \*£30\* for the rest of the week/);
    expect(out).toMatch(/Your current accounts have £50, so I've kept to that\.$/);
  });

  it('plenty in the bank: the reply is as before, with no balance line', async () => {
    const w = await withBalance(500000);
    const out = (await w.say('can I afford a £20 lunch?'))[0];
    expect(out).not.toMatch(/current accounts/);
  });
});

describe('R4-4: a £0 week with nothing spent', () => {
  it('the today line explains it, as weekStatus does', () => {
    expect(copy.spendToday({ day: day() })).toBe(ZERO);
    expect(copy.todayLine(day())).toBe(ZERO);
    expect(copy.todayLine(day())).not.toMatch(/used all/);
  });
  it('the afford line explains it too', () => {
    const out = afford.afford({ amount: 3000, label: 'top', remainingWeek: 0, daysLeft: 6, leftToday: 0, spentWeek: 0 });
    expect(out).toBe('Your week is £0 for now: your bills come to more than I can see coming in, so a £30 top would be on top. Text "why" to see how I worked it out.');
    expect(out).not.toMatch(/used all/);
  });
  it('a week used up by spending still says so', () => {
    expect(copy.spendToday({ day: day({ spentBeforeToday: 23000 }) })).toContain("You've used all of this week's amount");
    expect(afford.afford({ amount: 3000, label: 'top', remainingWeek: 0, daysLeft: 6, spentWeek: 23000 })).toMatch(/^You've used all of this week's amount/);
  });
  it('a £0 from a balance cap is left to the cap\'s own line', () => {
    expect(copy.spendToday({ day: day(), capped: true })).toContain('*£0 to spend today.*');
  });
});

describe('R8-5: the "other day" line gives an example in the person\'s own money', () => {
  it('GBP keeps "£5"; naira, US and Canada get their own example, never a £', async () => {
    const { withCurrency } = await import('../src/money');
    expect(copy.notASpend('other_day', { amount: 1200 })).toContain('"spent £5 on lunch on Monday"');
    for (const cur of ['NGN', 'USD', 'CAD'] as const) {
      const line = withCurrency(cur, () => copy.notASpend('other_day', { amount: 1200 }));
      expect(line, cur).not.toContain('£');
    }
  });
});
