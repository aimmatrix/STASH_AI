import { describe, expect, it } from 'vitest';
import { extractNumbers, guardReply } from '../src/brain/guard';
import type { ChatContext } from '../src/types';

const ctx: ChatContext = {
  profile: {
    userId: 'u_1', name: 'Sam', phone: '+447700900123', personaId: 'sam', tz: 'Europe/London',
    dailyReminders: false, paused: false, consentAt: '2026-11-09T09:00:00.000Z', joinedAt: '2026-11-09T09:00:00.000Z',
  },
  week: {
    weekStart: '2026-11-09', weekEnd: '2026-11-15', incomeWeekly: 49385, obligationsWeekly: 23884, goalsWeekly: 0, buffer: 2469,
    budget: 23000, available: 23000, prorated: false, countFrom: '2026-11-09', notCounted: [], billsThisWeek: [],
    tight: false, shortfall: false,
  },
  day: {
    date: '2026-11-09', spentBeforeToday: 0, spentToday: 0, allowanceToday: 3200, remainingWeek: 23000,
    daysLeftIncludingToday: 7, overToday: false, overWeek: false,
  },
  goals: [],
  allowedNumbers: ['£230', '£32', '£1,200', '£12.50', '£4.50', '£123', '£24', '£18.99'],
  recent: [],
};

function ok(reply: string) {
  const r = guardReply(reply, ctx);
  expect(r, reply).toMatchObject({ ok: true });
  return r;
}
function rejected(reply: string, reasonPart?: string) {
  const r = guardReply(reply, ctx);
  expect(r.ok, reply).toBe(false);
  if (!r.ok && reasonPart) expect(r.reason).toContain(reasonPart);
}

describe('guardReply: numbers', () => {
  it('rejects an invented figure', () => {
    rejected('You can spend £99 today.', 'number not in context');
    rejected('You have £231 left.', '£231');
    rejected('About 12.75 a day.', '12.75');
    rejected('That is 15% of your week.', '15%');
    rejected('You have 40 days.', '40');
  });

  it('accepts figures from the allowed list, in any formatting', () => {
    ok('You have £230 this week.');
    ok('You have £230.00 this week.');
    ok('You have 230 left.');
    ok('About £32 a day.');
    ok('That is £1,200.');
    ok('That is 1200.');
    ok('That is £1.2k.');
    ok('That coffee was £4.50.');
    ok('That coffee was 4.5.');
  });

  it('matches by value, not text: £12.50 and 12.5 are the same', () => {
    ok('Lunch was 12.50.');
    ok('Lunch was £12.5.');
  });

  it('lets counts the engine supplied through, but not small money or percentages', () => {
    // Task 4.3: a count is allowed because the engine gave it (days left, bills), never because it is small. This context gives 3 days and 2 bills.
    const counted = { ...ctx, day: { ...ctx.day, daysLeftIncludingToday: 3 }, week: { ...ctx.week, billsThisWeek: [
      { label: 'Rent', amount: 85000, due: '2026-11-10' }, { label: 'Gym', amount: 2500, due: '2026-11-11' },
    ] } };
    expect(guardReply('You have 3 days left, with 2 bills to come.', counted)).toMatchObject({ ok: true });
    ok('Seven days to go.');
    ok('That is 7 days.');
    rejected('You have 8 days left.');
    rejected('Spend £5 today.', '£5');
    rejected('That is 5% of it.', '5%');
    rejected('That is 3.5 a day.');
  });

  it('does not read times and dates as figures', () => {
    // Task 4.3: a date is allowed because the context supplied it, so this context lists the three the sentences use.
    const dated = { ...ctx, allowedDates: ['Mon 1 Dec', '14 March', 'March 2027'] };
    for (const r of ['Your rent goes out Mon 1 Dec.', 'I text at 8:30 each morning.', 'Rent goes out on 14 March.', 'Goal date is March 2027.']) {
      expect(guardReply(r, dated), r).toMatchObject({ ok: true });
    }
  });

  it('rejects spelled-out large numbers', () => {
    rejected('You have two hundred pounds left.');
  });

  it('pence suffix reads as money', () => {
    rejected('That was 50p.');
  });
});

describe('guardReply: shape and topics', () => {
  it('rejects empty replies', () => {
    rejected('', 'empty');
    rejected('   ', 'empty');
  });

  it('rejects more than one question mark', () => {
    rejected('Want to save? Or spend?', "more than one '?'");
    ok('Want to save?');
  });

  it('rejects replies over 600 characters', () => {
    rejected('a'.repeat(601), 'too long');
    ok('a'.repeat(600));
  });

  it.each([
    ['investing', 'You could try investing the rest.'],
    ['investing', 'Have you thought about an investment?'],
    ['crypto', 'Some people put it into crypto.'],
    ['crypto', 'Bitcoin has been up lately.'],
    ['loans', 'A loan could cover that.'],
    ['credit cards', 'Put it on a credit card.'],
    ['tax advice', 'For tax advice, ask an accountant.'],
    ['investment products', 'A pension might suit you.'],
    ['investment products', 'Try a cash ISA.'],
    ['investment products', 'Buy some stocks.'],
    ['investment products', 'Own some shares.'],
  ])('rejects mentions of %s', (_what, reply) => {
    rejected(reply);
  });

  it('rejects shame words from the copy checker', () => {
    rejected('You overspent today.');
    rejected('That was a bad idea.');
  });

  it('rejects broken values', () => {
    rejected('You have undefined left.');
  });

  it('returns the trimmed text when ok', () => {
    expect(ok('  You have £230.  ')).toEqual({ ok: true, text: 'You have £230.' });
  });
});

describe('extractNumbers', () => {
  it('reads the formats the spec lists', () => {
    const t = extractNumbers('£12, 12.50, 12%, 3 days, 1,200 and £1.2k');
    expect(t.map((x) => x.value)).toEqual([12, 12.5, 12, 3, 1200, 1200]);
    expect(t.map((x) => x.percent)).toEqual([false, false, true, false, false, false]);
    expect(t.map((x) => x.money)).toEqual([true, true, false, false, false, true]);
    expect(t.map((x) => x.plainCount)).toEqual([false, false, false, false, true, false]);
    expect(t[3].unit).toBe('day');
  });
});

describe('guard: adversarial formats (fresh review, 8 Nov)', () => {
  // Task 4.3: '3' is the days-to-go count, 'Mon 1 Dec' the date and 'today' the day the context supplies for the accepted sentences that use them.
  const ctx = { allowedNumbers: ['£230', '£32', '£12', '£4.50', '12', '3'], allowedDates: ['Mon 1 Dec', 'today'] } as unknown as Parameters<typeof guardReply>[1];
  const rejected = [
    'You could spend fifty pounds on that.',
    'Twenty-five quid is fine.',
    'That leaves _250_ for the week.',
    'You have GBP300 left.',
    'Try x300 next time.',
    'You have ٣٠٠ left.',
    'Spending 500 may be too much.',
    'That is 7 pounds a day.',
    'You have 1 000 left.',
    'About 32% of your week.',
    'That covers 230 days.',
    'You have £12m.',
    'A tenner a day is plenty.',
    'You could save 40 next week.',
  ];
  for (const r of rejected) it(`rejects: ${r}`, () => expect(guardReply(r, ctx).ok).toBe(false));
  const accepted = [
    'You have *£230* this week, about £32 a day.',
    'Lunch at £4.50 fits. You have £12 left today.',
    'That leaves 12 for today and 3 days to go.',
    'Rent goes out on Mon 1 Dec, the 1st.',
  ];
  for (const r of accepted) it(`accepts: ${r}`, () => expect(guardReply(r, ctx)).toMatchObject({ ok: true }));
});
