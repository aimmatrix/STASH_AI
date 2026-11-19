// Live findings L6 to L9 (19 Nov 2026, real iMessage): small wording. L6 "Forward the next message to Jay." was followed by two bubbles
// (iMessage shows the words and the link apart); L7 a stray "Yes," led a comparison answer; L8 "£7.40 at someone" for a payee the model
// saw masked; L9 "That's £1,692 over, no stress." dismissed a large overshoot.
import { describe, expect, it } from 'vitest';
import { savedLine } from '../src/copy/split';
import { comparisonReply, type MoneyFacts } from '../src/brain/openChat';
import { noSomeonePayee } from '../src/brain/context';
import { overTail, SMALL_OVER_SHARE, weekStatus } from '../src/copy/replies';
import type { DayState, WeekPlan } from '../src/types';

describe('L6: the forward line names both bubbles', () => {
  it('one person and several', () => {
    expect(savedLine({ people: [{ name: 'Jay', owedMinor: 2400 }], currency: 'GBP' })).toBe('Split saved: Jay owes you £24.\n\nForward the next message and its link to Jay.');
    expect(savedLine({ people: [{ name: 'Jay', owedMinor: 2000 }, { name: 'Priya', owedMinor: 2000 }], currency: 'GBP' })).toMatch(/Forward the next message and its link to them\.$/);
  });
});

describe('L7: a yes or no only answers a question that asked one', () => {
  const f = { compare: { month: [1_587_000, 243_900], week: [5000, 4000], monthByCat: {}, weekByCat: {} } } as unknown as MoneyFacts;
  it('"how does that compare to last month": the figures alone', () => {
    const out = comparisonReply('and how does that compare to last month', f)!;
    expect(out).toMatch(/^£15,870 on everyday spending this month so far\. That's £13,431 more than the same days last month \(£2,439\)\./);
  });
  it('"am I spending more than last month?" still gets its yes', () => {
    expect(comparisonReply('am i spending more than last month?', f)).toMatch(/^Yes, £15,870/);
    expect(comparisonReply('spending less than last month?', f)).toMatch(/^No, £15,870/);
  });
});

describe('L8: a payee seen only as "someone" is said as a payment', () => {
  it.each([
    ['The last spend I have for you is £7.99 for someone, which was today.', 'The last spend I have for you is a £7.99 payment, which was today.'],
    ['• £1,400 to someone on Thu 12 Nov', '• A £1,400 payment on Thu 12 Nov'],
    ['• someone £7.40', '• A payment, £7.40'],
    ['• £7.50 someone', '• £7.50, a payment'],
    ['You spent £7.40 at someone on Tuesday.', 'You spent £7.40 on Tuesday.'],
    ['You also have another payment from someone of £200 expected on Wed 9 Dec.', 'You also have another payment of £200 expected on Wed 9 Dec.'],
  ])('%s', (input, want) => { expect(noSomeonePayee(input)).toBe(want); });
  it('leaves any other "someone" as written, and never changes a figure', () => {
    for (const t of ['If someone sends you £200 by mistake, tell me.', 'Someone owes you £15.', 'No one here.']) expect(noSomeonePayee(t)).toBe(t);
    const t = '• someone £7.40\n• £1,400 to someone on Thu 12 Nov';
    expect(noSomeonePayee(t).match(/£[\d,.]+/g)).toEqual(t.match(/£[\d,.]+/g));
  });
});

describe('L9: "no stress" only for a small overshoot (a fifth of the week)', () => {
  const plan = (available: number) => ({ available, prorated: false } as unknown as WeekPlan);
  const day = (remainingWeek: number, spent: number) => ({ remainingWeek, spentBeforeToday: spent, spentToday: 0, daysLeftIncludingToday: 3 } as unknown as DayState);
  it('the share is a fifth', () => { expect(SMALL_OVER_SHARE).toBe(0.2); expect(overTail(4600, 23000)).toBe(', no stress'); expect(overTail(4700, 23000)).toBe(" this week's amount"); });
  it('£32 over a £230 week keeps it; £1,692 over £1,410 says the figure plainly', () => {
    expect(weekStatus({ day: day(-3200, 26200), plan: plan(23000) })).toBe("*£262 of £230 spent* this week. That's £32 over, no stress. Next week starts fresh on Monday.");
    expect(weekStatus({ day: day(-169_200, 310_200), plan: plan(141_000) })).toBe("*£3,102 of £1,410 spent* this week. That's £1,692 over this week's amount. Next week starts fresh on Monday.");
  });
});
