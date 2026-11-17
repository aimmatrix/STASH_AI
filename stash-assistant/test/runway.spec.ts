// Task 13.2: "This has to last until...": the runway engine (a port of the app's runwayDailyFigure), the copy, and the rules-only turn.
// No router, no network, no model. Sentences are read with "today" = Tuesday 10 Nov 2026 unless a test says otherwise.
import { describe, expect, it } from 'vitest';
import { runwayAnswer, runwayDailyFigure, isRealDay, MAX_RUNWAY_DAYS, type Runway, type RunwaySpend } from '../src/engine/runway';
import { readRunwayDay, readRunwaySentence, runwayOn, runwayTurn } from '../src/brain/runwayTurn';
import { runwayAskAmount, runwayAskDate, runwayAskPast, runwayDayLabel, runwayLine } from '../src/copy/runway';
import { BANNED_WORDS, checkMessage } from '../src/copy/format';
import { withCurrency } from '../src/money';
import { FEATURE_FLAGS } from '../src/features';
import type { CurrencyCode, UserState } from '../src/types';

const TUE_10_NOV = new Date('2026-11-10T10:00:00.000Z');
const LONDON = 'Europe/London';
const LAGOS = 'Africa/Lagos';
/** A state that throws if anything is written to it: the turn must never store or change anything. */
const FROZEN = Object.freeze({}) as UserState;

function turn(text: string, opts: { now?: Date; tz?: string; currency?: CurrencyCode } = {}): string | null {
  const r = runwayTurn(FROZEN, text, { now: opts.now ?? TUE_10_NOV, timeZone: opts.tz ?? LONDON, currency: opts.currency ?? 'GBP' });
  return r ? r.reply : null;
}

describe('runway engine (port of runwayDailyFigure, minor units)', () => {
  const base: Runway = { startingAmount: 12_000, currency: 'GBP', startDay: '2026-11-10', endDay: '2026-11-15' };

  it('spreads the money over today and the end day, both counted', () => {
    const f = runwayDailyFigure(base, [], TUE_10_NOV, LONDON);
    expect(f).toMatchObject({ daysLeft: 6, totalDays: 6, dayIndex: 1, todaySafeToSpend: 2_000, remaining: 12_000 });
  });

  it('is over (null) once today is after the end day, and for days that do not parse', () => {
    expect(runwayDailyFigure(base, [], new Date('2026-11-16T10:00:00Z'), LONDON)).toBeNull();
    expect(runwayDailyFigure({ ...base, endDay: '2026-02-31' }, [], TUE_10_NOV, LONDON)).toBeNull();
    expect(runwayDailyFigure({ ...base, startDay: 'soon' }, [], TUE_10_NOV, LONDON)).toBeNull();
    expect(runwayDailyFigure({ ...base, startingAmount: -1 }, [], TUE_10_NOV, LONDON)).toBeNull();
  });

  it("drains today's allowance with today's spend and floors at 0", () => {
    const spends: RunwaySpend[] = [{ amount: -500, at: TUE_10_NOV }];
    expect(runwayDailyFigure(base, spends, TUE_10_NOV, LONDON)?.todaySafeToSpend).toBe(1_500);
    const big: RunwaySpend[] = [{ amount: -9_000, at: TUE_10_NOV }];
    expect(runwayDailyFigure(base, big, TUE_10_NOV, LONDON)?.todaySafeToSpend).toBe(0);
  });

  it("re-spreads what is left on a later day, ignores money in and spends before the start", () => {
    const wed = new Date('2026-11-11T10:00:00Z');
    const spends: RunwaySpend[] = [
      { amount: -2_400, at: TUE_10_NOV },
      { amount: +5_000, at: TUE_10_NOV }, // money in: not counted
      { amount: -7_700, at: new Date('2026-11-09T10:00:00Z') }, // before the start: not counted
    ];
    const f = runwayDailyFigure(base, spends, wed, LONDON);
    // 12000 - 2400 = 9600 over 5 days left (Wed..Sun)
    expect(f).toMatchObject({ daysLeft: 5, dayIndex: 2, remaining: 9_600, todaySafeToSpend: 1_920 });
  });

  it('counts a top-up only once its day has come', () => {
    const r: Runway = { ...base, topups: [{ amount: 6_000, day: '2026-11-12' }, { amount: -5, day: '2026-11-10' }] };
    expect(runwayDailyFigure(r, [], TUE_10_NOV, LONDON)?.remaining).toBe(12_000);
    expect(runwayDailyFigure(r, [], new Date('2026-11-12T10:00:00Z'), LONDON)?.remaining).toBe(18_000);
  });

  it("reads 'today' and each spend's day in the person's zone, not UTC", () => {
    // 23:30 UTC on Fri 6 Nov is already Sat 7 Nov in Lagos (UTC+1) but still Fri 6 Nov in London (UTC+0).
    const lateFri = new Date('2026-11-06T23:30:00Z');
    const r: Runway = { startingAmount: 10_000, currency: 'GBP', startDay: '2026-11-06', endDay: '2026-11-08' };
    expect(runwayDailyFigure(r, [], lateFri, LONDON)).toMatchObject({ daysLeft: 3, dayIndex: 1 });
    expect(runwayDailyFigure(r, [], lateFri, LAGOS)).toMatchObject({ daysLeft: 2, dayIndex: 2 });
    // a spend at 23:30 UTC belongs to the Lagos day (Sat 7th), so it drains Saturday's allowance, not Friday's
    const spend: RunwaySpend[] = [{ amount: -1_000, at: lateFri }];
    expect(runwayDailyFigure(r, spend, lateFri, LAGOS)?.todaySafeToSpend).toBe(4_000);
  });

  it('counts days across a month end and across both clock changes by calendar day, never by hours', () => {
    // 28 Feb 2027 -> 2 Mar 2027 (not a leap year): 28, 1, 2 = 3 days. 2028 is a leap year: 28, 29, 1, 2 = 4.
    expect(runwayAnswer(9_000, 'GBP', '2027-03-02', new Date('2027-02-28T12:00:00Z'), LONDON)?.days).toBe(3);
    expect(runwayAnswer(9_000, 'GBP', '2028-03-02', new Date('2028-02-28T12:00:00Z'), LONDON)?.days).toBe(4);
    // Autumn clock change (Sun 25 Oct 2026, a 25-hour day): Sat 24th -> Wed 28th = 5 days.
    expect(runwayAnswer(10_000, 'GBP', '2026-10-28', new Date('2026-10-24T12:00:00Z'), LONDON)).toMatchObject({ days: 5, perDay: 2_000 });
    // Spring clock change (Sun 28 Mar 2027, a 23-hour day): Fri 26th -> Tue 30th = 5 days.
    expect(runwayAnswer(10_000, 'GBP', '2027-03-30', new Date('2027-03-26T12:00:00Z'), LONDON)).toMatchObject({ days: 5, perDay: 2_000 });
    // Same days from a clock one hour before the change took effect, in the zone's own day (00:30 BST on the 25th is already the 25th).
    expect(runwayAnswer(10_000, 'GBP', '2026-10-28', new Date('2026-10-24T23:30:00Z'), LONDON)?.days).toBe(4);
  });

  it('rounds the day figure DOWN to what is shown (never promises more) and keeps pence under the show-minor threshold', () => {
    expect(runwayAnswer(10_000, 'GBP', '2026-11-12', TUE_10_NOV, LONDON)?.perDay).toBe(3_300); // 33.33 -> 33
    expect(runwayAnswer(9_999, 'GBP', '2026-11-12', TUE_10_NOV, LONDON)?.perDay).toBe(3_300); // 33.33 -> 33
    expect(runwayAnswer(10_190, 'GBP', '2026-11-12', TUE_10_NOV, LONDON)?.perDay).toBe(3_300); // 33.97 -> 33, never 34
    expect(runwayAnswer(4_500, 'GBP', '2026-11-16', TUE_10_NOV, LONDON)?.perDay).toBe(642); // 6.428: pence kept, never rounded up to 643
    expect(runwayAnswer(2_550, 'GBP', '2026-11-13', TUE_10_NOV, LONDON)?.perDay).toBe(637); // 637.5: down, not 638
    // naira: whole naira (round_step 100 kobo)
    expect(runwayAnswer(2_000_000, 'NGN', '2026-11-28', TUE_10_NOV, LAGOS)).toMatchObject({ days: 19, perDay: 105_200 });
  });

  it('refuses a day in the past, a non-day, a zero or fractional amount, and a runway over a year long', () => {
    expect(runwayAnswer(10_000, 'GBP', '2026-11-09', TUE_10_NOV, LONDON)).toBeNull();
    expect(runwayAnswer(10_000, 'GBP', '2026-13-01', TUE_10_NOV, LONDON)).toBeNull();
    expect(runwayAnswer(0, 'GBP', '2026-11-15', TUE_10_NOV, LONDON)).toBeNull();
    expect(runwayAnswer(10.5, 'GBP', '2026-11-15', TUE_10_NOV, LONDON)).toBeNull();
    expect(runwayAnswer(10_000, 'GBP', '2028-01-01', TUE_10_NOV, LONDON)).toBeNull();
    expect(MAX_RUNWAY_DAYS).toBe(366);
  });

  it('isRealDay is calendar-true', () => {
    expect(isRealDay('2028-02-29')).toBe(true);
    expect(isRealDay('2027-02-29')).toBe(false);
    expect(isRealDay('2026-4-1')).toBe(false);
  });
});

describe('the day a phrase names', () => {
  const T = '2026-11-10'; // Tuesday
  const day = (s: string) => readRunwayDay(s, T);
  it('weekdays are the next one, and say so when two readings are possible', () => {
    expect(day('friday')).toEqual({ kind: 'day', day: '2026-11-13' });
    expect(day('on fri')).toEqual({ kind: 'day', day: '2026-11-13' });
    expect(day('monday')).toEqual({ kind: 'day', day: '2026-11-16' });
    expect(day('this friday')).toEqual({ kind: 'day', day: '2026-11-13' });
    expect(day('tuesday')).toEqual({ kind: 'ambiguous' }); // today's own weekday: today or a week away
    expect(day('this tuesday')).toEqual({ kind: 'day', day: '2026-11-10' });
    expect(day('next monday')).toEqual({ kind: 'day', day: '2026-11-16' }); // Monday is behind Tuesday in the week: the coming one
    expect(day('next friday')).toEqual({ kind: 'ambiguous' }); // this Friday or the one after?
    expect(day('next tuesday')).toEqual({ kind: 'day', day: '2026-11-17' });
  });
  it('a bare ordinal is this month while still to come, else next month; a missing day asks', () => {
    expect(day('the 15th')).toEqual({ kind: 'day', day: '2026-11-15' });
    expect(day('the 10th')).toEqual({ kind: 'day', day: '2026-11-10' });
    expect(day('the 3rd')).toEqual({ kind: 'day', day: '2026-12-03' });
    expect(day('the 31st')).toEqual({ kind: 'ambiguous' }); // November has 30 days
    expect(day('the 0th')).toEqual({ kind: 'none' });
    expect(day('friday the 20th')).toEqual({ kind: 'day', day: '2026-11-20' });
    expect(day('friday the 21st')).toEqual({ kind: 'ambiguous' }); // the 21st is a Saturday: which did they mean?
  });
  it('a day and month: this year, next year only when soon, a day already gone is past', () => {
    expect(day('5 dec')).toEqual({ kind: 'day', day: '2026-12-05' });
    expect(day('dec 5th')).toEqual({ kind: 'day', day: '2026-12-05' });
    expect(day('the 30th of november')).toEqual({ kind: 'day', day: '2026-11-30' });
    expect(day('5 nov')).toEqual({ kind: 'past' });
    expect(day('5 nov 2026')).toEqual({ kind: 'past' });
    expect(readRunwayDay('3 jan', '2026-12-20')).toEqual({ kind: 'day', day: '2027-01-03' });
    expect(readRunwayDay('3 jan', '2026-11-10')).toEqual({ kind: 'day', day: '2027-01-03' }); // 54 days on: soon enough to be next year
    expect(readRunwayDay('3 mar', '2026-11-10')).toEqual({ kind: 'past' }); // 113 days on next year: more likely a day already gone
  });
  it('numeric days are day first', () => {
    expect(day('28/11')).toEqual({ kind: 'day', day: '2026-11-28' });
    expect(day('1/12/2026')).toEqual({ kind: 'day', day: '2026-12-01' });
    expect(day('1/12/26')).toEqual({ kind: 'day', day: '2026-12-01' });
    expect(day('28/13')).toEqual({ kind: 'none' });
    expect(day('2/2')).toEqual({ kind: 'day', day: '2027-02-02' }); // before 10 Nov this year, 84 days away next year: soon
  });
  it('today, tomorrow, the end of the month, a payday phrase; payday alone is no day', () => {
    expect(day('today')).toEqual({ kind: 'day', day: '2026-11-10' });
    expect(day('tomorrow')).toEqual({ kind: 'day', day: '2026-11-11' });
    expect(day('yesterday')).toEqual({ kind: 'past' });
    expect(day('the end of the month')).toEqual({ kind: 'day', day: '2026-11-30' });
    expect(day('payday on the 28th')).toEqual({ kind: 'day', day: '2026-11-28' });
    expect(day('my next payday on friday')).toEqual({ kind: 'day', day: '2026-11-13' });
    expect(day('i get paid on the 25th')).toEqual({ kind: 'day', day: '2026-11-25' });
    expect(day('payday')).toEqual({ kind: 'none' });
    expect(day('the weekend')).toEqual({ kind: 'none' });
    expect(day('')).toEqual({ kind: 'none' });
  });
});

describe('the sentence table: texts that answer', () => {
  // [text, currency, expected reply]. Today = Tue 10 Nov 2026 (London).
  const ANSWERS: [string, CurrencyCode, string][] = [
    ["I've got £120 until the 15th", 'GBP', "That's about £20 a day until Sun 15 Nov (6 days). Your weekly amount stays as it is."],
    ['£80 has to last till Friday', 'GBP', "That's about £20 a day until Fri 13 Nov (4 days). Your weekly amount stays as it is."],
    ['I have ₦20,000 to last me until payday on the 28th', 'NGN', "That's about ₦1,052 a day until Sat 28 Nov (19 days). Your weekly amount stays as it is."],
    ["I've only got £45 left till Monday", 'GBP', "That's about £6.42 a day until Mon 16 Nov (7 days). Your weekly amount stays as it is."],
    ['£300 needs to last until the end of the month', 'GBP', "That's about £14 a day until Mon 30 Nov (21 days). Your weekly amount stays as it is."],
    ["I've got £60 to last till tomorrow", 'GBP', "That's about £30 a day until Wed 11 Nov (2 days). Your weekly amount stays as it is."],
    ['we have £200 to last until 5 Dec', 'GBP', "That's about £7.69 a day until Sat 5 Dec (26 days). Your weekly amount stays as it is."],
    ['I need £50 to last until Sunday', 'GBP', "That's about £8.33 a day until Sun 15 Nov (6 days). Your weekly amount stays as it is."],
    ['£90 must last till 1/12', 'GBP', "That's about £4.09 a day until Tue 1 Dec (22 days). Your weekly amount stays as it is."],
    ["I'm left with £35 until Friday", 'GBP', "That's about £8.75 a day until Fri 13 Nov (4 days). Your weekly amount stays as it is."],
    ['£120 will have to last until next Monday', 'GBP', "That's about £17 a day until Mon 16 Nov (7 days). Your weekly amount stays as it is."],
    ["Ok so I've got £150 until payday on Friday the 20th", 'GBP', "That's about £13 a day until Fri 20 Nov (11 days). Your weekly amount stays as it is."],
    ["I've got £100 till the 3rd", 'GBP', "That's about £4.16 a day until Thu 3 Dec (24 days). Your weekly amount stays as it is."],
    ['my £75 has to last me till 20th Nov, thanks', 'GBP', "That's about £6.81 a day until Fri 20 Nov (11 days). Your weekly amount stays as it is."],
    ['I have 90 quid to last until Saturday', 'GBP', "That's about £18 a day until Sat 14 Nov (5 days). Your weekly amount stays as it is."],
    ['Hey Stash, I only have £25.50 to get me through to Friday', 'GBP', "That's about £6.37 a day until Fri 13 Nov (4 days). Your weekly amount stays as it is."],
    ["I've got £40 until today", 'GBP', "That's about £40 for today, Tue 10 Nov."],
    ["i've got £500 to spend until the 28th", 'GBP', "That's about £26 a day until Sat 28 Nov (19 days). Your weekly amount stays as it is."],
    ['I have £1,200 to last till Dec 20th', 'GBP', "That's about £29 a day until Sun 20 Dec (41 days). Your weekly amount stays as it is."],
  ];
  it.each(ANSWERS)('%s', (text, currency, expected) => {
    const r = turn(text, { currency, tz: currency === 'NGN' ? LAGOS : LONDON });
    expect(r).toBe(expected);
  });

  it('every answer is the figure and the one "sum only" line, under the house limits, with no question mark and no banned word', () => {
    for (const [text, currency, expected] of ANSWERS) {
      const r = turn(text, { currency, tz: currency === 'NGN' ? LAGOS : LONDON });
      expect(r, text).toBe(expected);
      expect(checkMessage(r as string, 'reply'), text).toEqual([]);
      expect(r).not.toContain('?');
      // the figure, then "Your weekly amount stays as it is." (16 Nov 2026); a one-day answer ("for today") is the figure alone
      expect((r as string).match(/\. /g) ?? []).toHaveLength(/ for today, /.test(r as string) ? 0 : 1);
      expect((r as string).length).toBeLessThanOrEqual(120);
    }
  });

  it('"£X left till D" is read with a subject or with "only"', () => {
    expect(turn('I have £95 left till 28/11')).toBe("That's about £5 a day until Sat 28 Nov (19 days). Your weekly amount stays as it is.");
    expect(turn('only £95 left till the 28th')).toBe("That's about £5 a day until Sat 28 Nov (19 days). Your weekly amount stays as it is.");
  });

  it('a day wording reads the same however it is written', () => {
    const a = turn("I've got £120 until the 15th");
    for (const t of ["I've got £120 till the 15th", "ive got £120 til the 15th", "I've got £120 until 15th", "I've got £120 until Sunday", "we've got £120 until the 15th.", 'I’ve got £120 until the 15th!', "I've got 120 quid until the 15th", "I've got £120 until 15/11"]) {
      expect(turn(t), t).toBe(a);
    }
  });

  it('a day straight after "until" is not mistaken for the end of a range of amounts', () => {
    expect(turn("I've got £120 till 5 Dec")).toBe("That's about £4.61 a day until Sat 5 Dec (26 days). Your weekly amount stays as it is.");
    expect(turn("I've got £120 until 28th")).toBe("That's about £6.31 a day until Sat 28 Nov (19 days). Your weekly amount stays as it is.");
    expect(turn("I've got £120 until 5-8 Dec")).toBe(runwayAskDate(12_000)); // a range of days is not a day: ask, never pick one
  });

  it('run 8, question 168: the full date always (the month even in this month), and the year when it is another year', () => {
    expect(runwayDayLabel('2026-11-15', '2026-11-10')).toBe('Sun 15 Nov');
    expect(runwayDayLabel('2026-12-03', '2026-11-10')).toBe('Thu 3 Dec');
    expect(runwayDayLabel('2027-01-03', '2026-12-20')).toBe('Sun 3 Jan 2027');
  });
});

describe('the sentence table: texts that must NOT answer (null: the router reads them as before)', () => {
  const NOT: string[] = [
    'spent £120 until I got bored',
    "I've got £120 in savings",
    'last friday I spent £80',
    '£80 lasted me till Friday',
    '£120 until the 15th', // no "I have" or "has to last": not a statement
    'I got paid £120 until the 15th',
    'how long will £80 last till Friday?',
    'can £80 last until Friday',
    "I don't have £120 until Friday",
    "I haven't got £120 until the 15th",
    'my mum has £120 until the 15th',
    '£80 had to last till Friday',
    "I'll spend £120 until the 15th",
    "if I've got £120 until the 15th",
    "I've got £120 and £50 until the 15th",
    "I've got £12 on lunch until later",
    'this has to last until Friday',
    'the sale has to last until Friday',
    "I've got 120 until the 15th", // a bare number is not an amount
    "I've got £120 until the 15th?", // a question
    "I've got ₦20,000 until Friday", // the other currency on a pound account (the router has its own line)
    'I spent £80 last week and it has to last',
    'paid £120 rent till the 15th',
    "I've got £120 for groceries",
    'bought lunch for £12 until Friday',
    "I won't have £120 until Friday",
    'what can I spend a day if I have £120 until the 15th',
    "he's got £120 until the 15th",
    'I got £120 from mum until Friday',
    '',
    'hello',
  ];
  it.each(NOT)('%s', (text) => {
    expect(turn(text)).toBeNull();
  });

  it('a sentence of ours is never read as a spend: the turn returns only a reply and the state is untouched (frozen)', () => {
    // FROZEN throws on any write in strict mode: nothing is logged, stored or changed.
    for (const t of ["I've got £120 until the 15th", '£80 has to last till Friday', "I've got £120 until payday", '£80 has to last']) {
      const r = turn(t);
      expect(r).not.toBeNull();
      expect(Object.keys(FROZEN)).toEqual([]);
    }
  });

  it('the other currency is not read here, whichever way round', () => {
    expect(turn("I've got £120 until Friday", { currency: 'NGN', tz: LAGOS })).toBeNull();
    expect(turn("I've got ₦20,000 until Friday", { currency: 'NGN', tz: LAGOS })).not.toBeNull();
  });
});

describe('asks: no day, a day gone, an unclear day, an unreadable amount', () => {
  it('an amount with no day asks one short question and shows how to say it', () => {
    const want = runwayAskDate(8_000);
    expect(turn('£80 has to last')).toBe(want);
    expect(turn('I have £80 to last me')).toBe(want);
    expect(turn('£80 has to last the week')).toBe(want);
    expect(turn('£80 has to last 10 days')).toBe(want);
    expect(turn('£80 has to last until')).toBe(want);
    expect(want).toBe('Until which day should the £80 last? Say it like "I\'ve got £80 until the 15th".');
  });
  it('payday with no date asks, and so does "until I get paid"', () => {
    expect(turn("I've got £120 until payday")).toBe(runwayAskDate(12_000));
    expect(turn("I've got £120 until I get paid")).toBe(runwayAskDate(12_000));
    expect(turn('£120 has to last until my next payday')).toBe(runwayAskDate(12_000));
  });
  it('a day in the past asks', () => {
    const want = runwayAskPast(8_000);
    expect(turn('£80 has to last till 5 Nov')).toBe(want);
    expect(turn('£80 has to last till yesterday')).toBe(want);
    expect(turn("I've got £80 until 3/11")).toBe(want);
    expect(turn("I've got £80 until 5 Nov 2026")).toBe(want);
    expect(want).toBe('That day has already passed. Which day should the £80 last until? Say it like "I\'ve got £80 until the 15th".');
  });
  it('a day that could be two asks instead of guessing', () => {
    expect(turn('£80 has to last till Tuesday')).toBe(runwayAskDate(8_000)); // today is a Tuesday
    expect(turn('£80 has to last till next Friday')).toBe(runwayAskDate(8_000));
    expect(turn("I've got £80 until the 31st")).toBe(runwayAskDate(8_000)); // November has 30 days
    expect(turn("I've got £80 until Friday the 21st")).toBe(runwayAskDate(8_000)); // the 21st is a Saturday
  });
  it('a day more than a year away asks', () => {
    expect(turn('£80 has to last until 15 Nov 2028')).toBe(runwayAskDate(8_000));
  });
  it('an amount that cannot be read whole asks for it, and "my money" with no figure asks too', () => {
    expect(turn("I've got £ 1 500 until the 15th")).toBe(runwayAskAmount());
    expect(turn("I've got £1.5 m until the 15th")).toBe(runwayAskAmount()); // a scale word we did not take: never read as £1.50
    expect(turn('my money has to last till Friday')).toBe(runwayAskAmount());
    expect(turn('my cash needs to last until the 28th')).toBe(runwayAskAmount());
  });
  it('a bare range or two amounts says nothing (the router asks its own question)', () => {
    expect(turn("I've got £100-150 until the 15th")).toBeNull();
    expect(turn("I've got £100 or £150 until the 15th")).toBeNull();
  });
  it('every ask is one question, one "?", no banned word', () => {
    for (const q of [runwayAskDate(8_000), runwayAskPast(8_000), runwayAskAmount()]) {
      expect(checkMessage(q, 'question'), q).toEqual([]);
      expect(q.match(/\?/g)).toHaveLength(1);
    }
    withCurrency('NGN', () => {
      for (const q of [runwayAskDate(2_000_000), runwayAskPast(2_000_000), runwayAskAmount()]) {
        expect(checkMessage(q, 'question'), q).toEqual([]);
        expect(q.match(/\?/g)).toHaveLength(1);
      }
    });
  });
});

describe('every ask quotes an example the turn itself reads (a bare "£120 until the 15th" would be read as a spend)', () => {
  const quoted = (ask: string): string => {
    const m = /"([^"]+)"/.exec(ask);
    expect(m, ask).not.toBeNull();
    return (m as RegExpExecArray)[1];
  };
  const asks = (currency: CurrencyCode): { name: string; text: string }[] =>
    withCurrency(currency, () => {
      const big = currency === 'NGN' ? 2_000_050 : 12_050;
      return [
        { name: 'date', text: runwayAskDate(big) },
        { name: 'past', text: runwayAskPast(big) },
        { name: 'amount', text: runwayAskAmount() },
      ];
    });
  for (const currency of ['GBP', 'NGN'] as const) {
    const tz = currency === 'NGN' ? LAGOS : LONDON;
    for (const { name, text } of asks(currency)) {
      it(`${currency} ${name}: the quoted example answers with a figure`, () => {
        const example = quoted(text);
        expect(example).toMatch(/^I've got /);
        expect(example).toContain(currency === 'NGN' ? '₦' : '£');
        const reply = turn(example, { currency, tz });
        expect(reply, example).not.toBeNull();
        expect(reply as string).toMatch(/a day until|for today/);
        // the same reading on other days of the month, including after the 15th (rolls to next month) and on it (one day)
        for (const now of ['2026-11-01T10:00:00Z', '2026-11-15T10:00:00Z', '2026-11-20T10:00:00Z', '2026-12-31T10:00:00Z']) {
          expect(turn(example, { currency, tz, now: new Date(now) }), `${example} @${now}`).toMatch(/a day until|for today/);
        }
      });
    }
  }
  it('the asked amount is echoed exactly (£120.50 is not £121), in the question and in the example', () => {
    const t = withCurrency('GBP', () => runwayAskDate(12_050));
    expect(t).toBe('Until which day should the £120.50 last? Say it like "I\'ve got £120.50 until the 15th".');
    expect(turn("I've got £120.50 until the 15th")).toMatch(/^That's about £20 a day until Sun 15 Nov \(6 days\)\. Your weekly amount stays as it is\.$/);
    expect(withCurrency('NGN', () => runwayAskPast(2_000_000))).toBe('That day has already passed. Which day should the ₦20,000 last until? Say it like "I\'ve got ₦20,000 until the 15th".');
  });
});

describe('time zone and clock changes through the whole turn', () => {
  it('uses the person\'s own day: 23:30 UTC on Fri 6 Nov is already Saturday in Lagos', () => {
    const lateFri = new Date('2026-11-06T23:30:00Z');
    // "till Sunday": London today = Fri 6th -> Sun 8th = 3 days; Lagos today = Sat 7th -> Sun 8th = 2 days.
    expect(turn('£90 has to last till Sunday', { now: lateFri, tz: LONDON })).toBe("That's about £30 a day until Sun 8 Nov (3 days). Your weekly amount stays as it is.");
    expect(turn('£90 has to last till Sunday', { now: lateFri, tz: LAGOS })).toBe("That's about £45 a day until Sun 8 Nov (2 days). Your weekly amount stays as it is.");
  });
  it('a weekday said on that weekday in Lagos but a different day in London depends on the zone', () => {
    const lateFri = new Date('2026-11-06T23:30:00Z');
    expect(turn('£90 has to last till Friday', { now: lateFri, tz: LONDON })).toBe(runwayAskDate(9_000)); // Friday in London: today or a week away
    expect(turn('£90 has to last till Friday', { now: lateFri, tz: LAGOS })).toBe("That's about £12 a day until Fri 13 Nov (7 days). Your weekly amount stays as it is."); // Saturday in Lagos: next Friday is 6 days on, 7 counting both ends
  });
  it('across the autumn clock change: 5 days from Sat 24 Oct to Wed 28 Oct', () => {
    const sat = new Date('2026-10-24T12:00:00Z');
    expect(turn('£100 has to last till Wednesday', { now: sat })).toBe("That's about £20 a day until Wed 28 Oct (5 days). Your weekly amount stays as it is.");
    expect(turn('£100 has to last till the 28th', { now: sat })).toBe("That's about £20 a day until Wed 28 Oct (5 days). Your weekly amount stays as it is.");
  });
  it('across the spring clock change and a month end', () => {
    const fri = new Date('2027-03-26T12:00:00Z');
    expect(turn('£100 has to last till the 30th', { now: fri })).toBe("That's about £20 a day until Tue 30 Mar (5 days). Your weekly amount stays as it is.");
    expect(turn("I've got £90 until 2 Mar", { now: new Date('2027-02-28T12:00:00Z') })).toBe("That's about £30 a day until Tue 2 Mar (3 days). Your weekly amount stays as it is.");
    // the 31st said on the 30th of a 30-day month rolls over a month end: 30 Apr -> 1 May
    expect(turn('£40 has to last till the 1st', { now: new Date('2027-04-30T09:00:00Z') })).toBe("That's about £20 a day until Sat 1 May (2 days). Your weekly amount stays as it is.");
  });
  it('a year end: 20 Dec to "3 Jan" is next January', () => {
    expect(turn('£150 has to last until 3 Jan', { now: new Date('2026-12-20T12:00:00Z') })).toBe("That's about £10 a day until Sun 3 Jan 2027 (15 days). Your weekly amount stays as it is.");
  });
  it('an unknown time zone says nothing', () => {
    expect(turn("I've got £120 until the 15th", { tz: 'Mars/Olympus' })).toBeNull();
  });
});

describe('copy', () => {
  it('the answer line names today as one day (with its date, run 8), and a figure under a pound as "under"', () => {
    withCurrency('GBP', () => {
      expect(runwayLine({ perDay: 4_000, days: 1, amount: 4_000, endDay: '2026-11-10' }, '2026-11-10')).toBe("That's about £40 for today, Tue 10 Nov.");
      expect(runwayLine({ perDay: 0, days: 40, amount: 3_000, endDay: '2026-12-20' }, '2026-11-10')).toBe("That's under £1 a day until Sun 20 Dec (40 days). Your weekly amount stays as it is.");
    });
  });
});

describe('feature flag', () => {
  it('run 8, question 167: is RUNWAY_ENABLED, off unless exactly "1"; CATEGORY_PLAN_ENABLED alone no longer turns it on', () => {
    expect(FEATURE_FLAGS).toContain('RUNWAY_ENABLED');
    expect(runwayOn({})).toBe(false);
    expect(runwayOn({ RUNWAY_ENABLED: '0' })).toBe(false);
    expect(runwayOn({ RUNWAY_ENABLED: 'true' })).toBe(false);
    expect(runwayOn({ RUNWAY_ENABLED: ' 1' })).toBe(false);
    expect(runwayOn({ RUNWAY_ENABLED: '1' })).toBe(true);
    expect(runwayOn({ CATEGORY_PLAN_ENABLED: '1' })).toBe(false);
    expect(runwayOn({ CATEGORY_PLAN_ENABLED: '1', RUNWAY_ENABLED: '1' })).toBe(true);
  });
  it('no banned word sneaks into the copy files', () => {
    const all = [runwayAskDate(1_000), runwayAskPast(1_000), runwayAskAmount(), runwayLine({ perDay: 1_000, days: 3, amount: 3_000, endDay: '2026-11-12' }, '2026-11-10')].join(' ').toLowerCase();
    for (const w of BANNED_WORDS) expect(all.includes(w.toLowerCase()), w).toBe(false);
  });
});

describe('readRunwaySentence', () => {
  it('returns the read, not a reply', () => {
    expect(readRunwaySentence("I've got £120 until the 15th", '2026-11-10')).toEqual({ kind: 'ok', amount: 12_000, endDay: '2026-11-15' });
    expect(readRunwaySentence('£80 has to last', '2026-11-10')).toEqual({ kind: 'ask_date', amount: 8_000 });
    expect(readRunwaySentence('I have ₦20,000 to last me until payday on the 28th', '2026-11-10', 'NGN')).toEqual({ kind: 'ok', amount: 2_000_000, endDay: '2026-11-28' });
    expect(readRunwaySentence('hello', '2026-11-10')).toBeNull();
  });
});
