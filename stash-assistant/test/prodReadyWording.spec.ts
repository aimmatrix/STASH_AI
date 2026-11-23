// Production-readiness build (23 Nov 2026), Builder E: the wording fixes R8-4, R8-7 / R3-15, R8-11 / R7-6, R8-13 and R8-16.
import { describe, expect, it } from 'vitest';
import { withCurrency } from '../src/money';
import type { DayState } from '../src/types';
import { dailyReminder, overAlert } from '../src/copy/messages';
import { categoryStatus } from '../src/copy/plan';
import * as sec from '../src/copy/security';
import { findOff, findQuotaUsed } from '../src/copy/find';
import { banksList } from '../src/copy/banks';
import { moneyBackLine } from '../src/copy/ask';
import { checkMessage } from '../src/copy/format';

const gbp = <T>(fn: () => T): T => withCurrency('GBP', fn);
const day = (o: Partial<DayState>): DayState => ({
  date: '2026-11-12', spentBeforeToday: 0, spentToday: 0, allowanceToday: 3200, remainingWeek: 23000,
  daysLeftIncludingToday: 4, overToday: false, overWeek: false, ...o,
});

describe('R8-4: "No stress" on the unprompted over messages only for a small overshoot (a fifth of the week)', () => {
  it('the week gone by £1,692: the figure said plainly, no "No stress"', () => {
    // Week £230: spent £1,922, so £1,692 past it.
    const text = gbp(() => overAlert({ day: day({ spentBeforeToday: 42200, spentToday: 150000, remainingWeek: -169200, overWeek: true, overToday: true }), tomorrow: null }));
    expect(text).toBe("You've gone £1,692 past this week's £230.\nNext week starts fresh on Monday.");
  });

  it('the week gone by £12: still "No stress, it happens."', () => {
    const text = gbp(() => overAlert({ day: day({ spentBeforeToday: 20000, spentToday: 4200, remainingWeek: -1200, overWeek: true, overToday: true }), tomorrow: null }));
    expect(text).toBe("You've gone £12 past this week's £230. No stress, it happens.\nNext week starts fresh on Monday.");
  });

  it("today's £500 on a £20 day: no \"No stress\"; £15 over a £32 day in a £230 week keeps it", () => {
    const big = gbp(() => overAlert({ day: day({ spentToday: 50000, allowanceToday: 2000, remainingWeek: -27000 + 30000, overToday: true }), tomorrow: null }));
    expect(big).toMatch(/^Heads up: today's £500 is £480 over your £20 for today\.\n/);
    const small = gbp(() => overAlert({ day: day({ spentBeforeToday: 0, spentToday: 4700, allowanceToday: 3200, remainingWeek: 18300, overToday: true }), tomorrow: null }));
    expect(small).toMatch(/^Heads up: today's £47 is £15 over your £32 for today\. No stress\.\n/);
  });

  it('the morning text: yesterday £480 over says it plainly; £15 over keeps "No stress"', () => {
    const base = { name: 'Sam', billsSoon: [], today: '2026-11-12' as const };
    const big = gbp(() => dailyReminder({ ...base, day: day({ spentBeforeToday: 50000, remainingWeek: -27000 }), heldOver: { spent: 50000, allowance: 2000 } }));
    expect(big).toContain("Yesterday you spent £500, £480 over your £20. Today's amount already takes it into account.");
    expect(big).not.toMatch(/no stress/i);
    const small = gbp(() => dailyReminder({ ...base, day: day({ spentBeforeToday: 4700, remainingWeek: 18300 }), heldOver: { spent: 4700, allowance: 3200 } }));
    expect(small).toContain("Yesterday you spent £47, £15 over your £32. No stress, today's amount already takes it into account.");
  });

  it('a category over by more than a fifth of its target: no "No stress"; a little over keeps it', () => {
    expect(gbp(() => categoryStatus({ category: 'Food', spent: 6500, limit: 5200 }))).toBe('Food: £65 of £52 this week, £13 over.');
    expect(gbp(() => categoryStatus({ category: 'Food', spent: 5600, limit: 5200 }))).toBe('Food: £56 of £52 this week, £4 over. No stress.');
  });
});

describe('R8-7 / R3-15: the privacy answers never say "only you"', () => {
  it('the data summary and "who can see my data"', () => {
    const summary = sec.dataSummary(['our messages'], { removeBank: true, hasBank: true, export: false });
    expect(summary).toContain('Never sold, and nobody else using Stash can see it.');
    expect(summary).not.toMatch(/only you/i);
    expect(sec.SAFETY_DATA_SAFE).toBe("Nobody else using Stash can see it. It's stored encrypted, never sold, and you can delete it any time by texting DELETE MY DATA.");
  });

  it('the AI-training line makes no promise about the AI provider', () => {
    expect(sec.SAFETY_AI_TRAINING).toBe("No. We don't use your messages or bank data to train AI.");
  });
});

describe('R8-11 / R7-6: a "try again" line says when', () => {
  it('no bare "try again later" is left in these lines', () => {
    for (const l of [sec.LOCK_UNAVAILABLE, sec.DORMANT_TRY_LATER, sec.PRIVATE_LOCKED_LATER, findOff()]) {
      expect(l).not.toMatch(/try again later/i);
      expect(l).toMatch(/in a few minutes|tomorrow/);
      expect(checkMessage(l, 'reply')).toEqual([]);
    }
    expect(sec.LOCK_UNAVAILABLE).toBe("I can't set that up just now. Ask me again in a few minutes.");
    expect(sec.PRIVATE_LOCKED_LATER).toBe("That's private, and I can't open it just now. Ask me again in a few minutes.");
    expect(sec.DORMANT_TRY_LATER).toBe("It's been a while and I can't confirm it's you just now. Try again in a few minutes, or email support@stashai.co.uk.");
  });

  it('shop search off (the service ceiling included) says tomorrow, like the personal limit does', () => {
    expect(findOff()).toBe('Shop search is off for now. Ask me again tomorrow, and everything else still works.');
    expect(findQuotaUsed()).toMatch(/tomorrow/);
  });
});

describe('R8-13: a bank that needs reconnecting says what to do', () => {
  it('the closing line only when a bank needs it, before the balances hint', () => {
    expect(banksList([{ label: 'Monzo', working: true, accounts: 2 }])).toBe('Your banks:\n\n• Monzo: 2 accounts, working');
    expect(banksList([{ label: 'Monzo', working: true, accounts: 2 }, { label: 'Barclays', working: false, accounts: 1 }]))
      .toBe('Your banks:\n\n• Monzo: 2 accounts, working\n• Barclays: 1 account, needs reconnecting\n\nText "reconnect" and I\'ll send a new link.');
    expect(banksList([{ label: 'Barclays', working: false, accounts: 1 }], { accountsAnswer: true }))
      .toBe('Your banks:\n\n• Barclays: 1 account, needs reconnecting\n\nText "reconnect" and I\'ll send a new link.\nText "my accounts" to see each balance.');
  });
});

describe('R8-16: one word for one thing, no minus sign in a text', () => {
  it('"pay-back" everywhere in the NOT ME replies', () => {
    for (const l of [sec.NOT_ME_DONE, sec.NOT_ME_DONE_SEND]) {
      expect(l).toContain('a waiting pay-back change');
      expect(l).not.toMatch(/\bpayback\b/);
    }
  });

  it('"Money back £5", not "Money back -£5"', () => {
    expect(gbp(() => moneyBackLine('£5'))).toBe('Money back £5');
  });
});
