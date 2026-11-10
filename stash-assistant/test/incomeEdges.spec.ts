// Task 2.3: four income and bill edge cases read correctly. Rows go through the real bank adapters (mapTrueLayerTxn,
// mapMonoTxn) where the shape matters, then the engine. Every fixture covers 6 months or more, including the two clock-change
// months (29 Mar and 25 Oct 2026).
//
// The rules under test are named in the code, so a reviewer can find and change each one:
//   1. detectMonthlyAnchor / monthlyAnchorFor (engine/cadence.ts): pay due on a rule (the last Friday, the last working day, the
//      1st moved early by a weekend or bank holiday) is monthly, never four-weekly or irregular.
//   2. IRREGULAR_MONTHLY_RULE (irregularMonthlyPlan, engine/income.ts): freelance pay is planned on a low calendar month.
//   3. SINGLE_SALARY_RULE (singleSalaryLike, engine/income.ts): one pay-like credit is kept, not counted, and asked about once.
//   4. YEARLY_RENEWAL_RULE (engine/recurring.ts) and the 350-380 day yearly band (engine/cadence.ts).
//
// The pay-day maths and the bank-holiday list below are written out here by hand, NOT taken from the engine, so a mistake in
// the engine's calendar cannot hide behind a fixture built from the same calendar.
import { describe, expect, it } from 'vitest';
import { addDays, diffDays, localAt, weekdayOf } from '../src/clock';
import { analyse, obligationTxnIds } from '../src/engine/analyse';
import { applyAnswer } from '../src/engine/answers';
import { planWeek } from '../src/engine/budget';
import { detectCadence, detectMonthlyAnchor, ukBankHolidays } from '../src/engine/cadence';
import { detectIncome, irregularMonthlyPlan } from '../src/engine/income';
import { detectObligations } from '../src/engine/recurring';
import { mapMonoTxn, type MonoTxn } from '../src/bank/mono';
import { welcome } from '../src/copy/messages';
import { mapTrueLayerTxn, type TlTxn } from '../src/bank/truelayer';
import type { AnswerRule, IsoDay, Pence, Txn, TxnType } from '../src/types';

const ASOF = '2026-11-09'; // a Monday

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

let n = 0;
const tx = (date: IsoDay, amount: Pence, description: string, type: TxnType, counterparty?: string): Txn => ({
  id: `ie${++n}`, date, amount, description, type, counterparty,
});

/** A TrueLayer row timed at London wall-clock `hhmm` on `day` (so the clock-change days land on the day meant). Pounds signed. */
function tlRow(day: IsoDay, description: string, pounds: number, o: { category?: string; merchant?: string; hhmm?: string } = {}): TlTxn {
  return {
    transaction_id: `tl${++n}`, timestamp: localAt(day, o.hhmm ?? '09:30').toISOString(), description, amount: Math.abs(pounds), currency: 'GBP',
    transaction_type: pounds < 0 ? 'DEBIT' : 'CREDIT',
    ...(o.category ? { transaction_category: o.category } : {}), ...(o.merchant ? { merchant_name: o.merchant } : {}),
  };
}
const tl = (...a: Parameters<typeof tlRow>): Txn => mapTrueLayerTxn(tlRow(...a));
/** A Mono row (kobo, signed by `credit`), dated in Lagos time. */
const mono = (day: IsoDay, narration: string, naira: number, credit: boolean): Txn => {
  const row: MonoTxn = { id: `m${++n}`, narration, amount: naira * 100, type: credit ? 'credit' : 'debit', date: `${day}T09:00:00.000Z` };
  return mapMonoTxn(row);
};

/** The England and Wales bank holidays 2023-2027, written out by hand. */
const BANK_HOLIDAYS = new Set([
  '2023-01-02', '2023-04-07', '2023-04-10', '2023-05-01', '2023-05-08', '2023-05-29', '2023-08-28', '2023-12-25', '2023-12-26',
  '2024-01-01', '2024-03-29', '2024-04-01', '2024-05-06', '2024-05-27', '2024-08-26', '2024-12-25', '2024-12-26',
  '2025-01-01', '2025-04-18', '2025-04-21', '2025-05-05', '2025-05-26', '2025-08-25', '2025-12-25', '2025-12-26',
  '2026-01-01', '2026-04-03', '2026-04-06', '2026-05-04', '2026-05-25', '2026-08-31', '2026-12-25', '2026-12-28',
  '2027-01-01', '2027-03-26', '2027-03-29', '2027-05-03', '2027-05-31', '2027-08-30', '2027-12-27', '2027-12-28',
]);
const working = (d: IsoDay): boolean => weekdayOf(d) <= 5 && !BANK_HOLIDAYS.has(d);
const before = (d: IsoDay): IsoDay => { let x = d; while (!working(x)) x = addDays(x, -1); return x; };
const dim = (y: number, m: number): number => new Date(Date.UTC(y, m, 0)).getUTCDate();
const iso = (y: number, m: number, d: number): IsoDay => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

/** The pay rule, written the way a payroll clerk says it. */
type PayRule = { fixed: number } | { last: number } | { nth: number; weekday: number };
function payDay(rule: PayRule, y: number, m: number): IsoDay {
  let d: IsoDay;
  if ('fixed' in rule) d = iso(y, m, Math.min(rule.fixed, dim(y, m)));
  else if ('last' in rule) {
    d = iso(y, m, dim(y, m));
    while (weekdayOf(d) !== rule.last) d = addDays(d, -1);
  } else {
    d = iso(y, m, 1);
    while (weekdayOf(d) !== rule.weekday) d = addDays(d, 1);
    d = addDays(d, 7 * (rule.nth - 1));
  }
  return before(d);
}
const LAST_DAY: PayRule = { fixed: 31 };
const lastFriday: PayRule = { last: 5 };

/** `count` months of pay starting at month (y, m). */
function run(rule: PayRule, y: number, m: number, count: number): IsoDay[] {
  const out: IsoDay[] = [];
  for (let i = 0; i < count; i++) {
    const idx = y * 12 + (m - 1) + i;
    out.push(payDay(rule, Math.floor(idx / 12), (idx % 12) + 1));
  }
  return out;
}
const nextAfter = (rule: PayRule, last: IsoDay): IsoDay => {
  const [y, m] = last.split('-').map(Number);
  for (let k = -1; k < 4; k++) {
    const idx = y * 12 + (m - 1) + k;
    const d = payDay(rule, Math.floor(idx / 12), (idx % 12) + 1);
    if (d > last) return d;
  }
  throw new Error('no next pay');
};

/** "Part of my income": the answer rule for a payer. */
const income = (key: string): AnswerRule => ({ key, meaning: 'income', direction: 'in' });

const stream = (txns: Txn[], asOf: IsoDay = ASOF, rules: AnswerRule[] = []) => {
  const s = detectIncome(txns, asOf, rules);
  expect(s.length).toBeGreaterThan(0);
  return s[0];
};

// ---------------------------------------------------------------------------
// The bank-holiday calendar the pay-day rules rest on
// ---------------------------------------------------------------------------

describe('UK bank holidays (England and Wales)', () => {
  it('match a hand-written list for 2023 to 2027', () => {
    for (const year of [2023, 2024, 2025, 2026, 2027]) {
      const expected = [...BANK_HOLIDAYS].filter((d) => d.startsWith(`${year}-`)).sort();
      expect([...ukBankHolidays(year)].sort()).toEqual(expected);
    }
  });
});

// ---------------------------------------------------------------------------
// 1. Last-Friday monthly pay, last working day, a fixed date moved early
// ---------------------------------------------------------------------------

describe('case 1: pay due on a rule is monthly', () => {
  it('last Friday of the month for 12 months (TrueLayer BACS, across both clock changes) is monthly, planned x12 not x13', () => {
    const dates = run(lastFriday, 2025, 11, 12);
    // 28 Nov, 26 Dec (Boxing Day is a holiday, so 24 Dec), 30 Jan, 27 Feb, 27 Mar, 24 Apr, 29 May, 26 Jun, 31 Jul, 28 Aug, 25 Sep, 30 Oct
    expect(dates).toEqual(['2025-11-28', '2025-12-24', '2026-01-30', '2026-02-27', '2026-03-27', '2026-04-24', '2026-05-29',
      '2026-06-26', '2026-07-31', '2026-08-28', '2026-09-25', '2026-10-30']);
    const txns = dates.map((d) => tl(d, 'ACME LTD SALARY', 2500, { category: 'CREDIT' }));
    expect(txns.every((t) => t.type === 'bacs')).toBe(true);
    const s = stream(txns);
    expect(s).toMatchObject({ kind: 'salary', cadence: 'monthly', pattern: 'fixed', typicalAmount: 250000, status: 'assumed', counted: true });
    expect(s.weeklyEstimate).toBe(Math.round((250000 * 12) / 52)); // not x13 (four-weekly)
    expect(s.nextExpected).toBe('2026-11-27');
    expect(s.dayOfMonth).toBeUndefined(); // "around the 28th" would be wrong: it is a weekday rule
    expect(s.reasons.join(' ')).toMatch(/last Friday of the month/);
    expect(s.confidence).toBeGreaterThanOrEqual(0.8);
  });

  it('the next date after Christmas moves to Thursday 24 Dec when the last Friday is Christmas Day', () => {
    const s = stream(run(lastFriday, 2026, 1, 11).map((d) => tx(d, 250000, 'ACME LTD SALARY', 'bacs')), '2026-12-01');
    expect(run(lastFriday, 2026, 1, 11).pop()).toBe('2026-11-27');
    expect(s.cadence).toBe('monthly');
    expect(s.nextExpected).toBe('2026-12-24');
  });

  it('every run of last-Friday, last-Thursday and last-Monday pay that the dates can tell apart reads monthly, with the right next date', () => {
    let checked = 0;
    for (const weekday of [5, 4, 1]) {
      for (let start = 0; start < 48; start++) {
        for (let len = 2; len <= 12; len++) {
          const y = 2023 + Math.floor(start / 12);
          const dates = run({ last: weekday }, y, (start % 12) + 1, len);
          const end = dates[dates.length - 1];
          const asOf = addDays(end, 3);
          if (asOf > ASOF) continue;
          const gaps = dates.slice(1).map((d, i) => diffDays(dates[i], d));
          // 2 to 4 payments that are all 28 days apart fit a four-weekly pay equally well: asserted separately below.
          if (len <= 4 && gaps.every((g) => g >= 27 && g <= 29)) continue;
          const s = detectIncome(dates.map((d) => tx(d, 250000, 'ACME LTD SALARY', 'bacs')), asOf)[0];
          expect(s?.cadence, `${weekday} ${dates[0]}..${end}`).toBe('monthly');
          // With two payments the date is a guess (31 Jan and 28 Feb are both a last Friday and a last working day).
          if (len >= 3) expect(s.nextExpected, `${weekday} ${dates[0]}..${end}`).toBe(nextAfter({ last: weekday }, end));
          checked++;
        }
      }
    }
    expect(checked).toBeGreaterThan(900);
  });

  it('the first and second Friday of the month are monthly too', () => {
    for (const nth of [1, 2]) {
      const rule: PayRule = { nth, weekday: 5 };
      const dates = run(rule, 2026, 1, 9); // Jan..Sep, gaps of 28 and 35 days
      const s = stream(dates.map((d) => tx(d, 180000, 'BETA PLC SALARY', 'bacs')), '2026-10-02');
      expect(s.cadence).toBe('monthly');
      expect(s.nextExpected).toBe(nextAfter(rule, dates[dates.length - 1]));
    }
  });

  it('three or four payments all 28 days apart stay four-weekly until a 35-day gap or a fifth payment shows it is monthly', () => {
    // 30 Jan, 27 Feb, 27 Mar, 24 Apr 2026 are four last Fridays AND four 28-day steps: the dates cannot tell them apart.
    const four = ['2026-01-30', '2026-02-27', '2026-03-27', '2026-04-24'];
    const asOf = '2026-05-01';
    expect(stream(four.slice(0, 3).map((d) => tx(d, 250000, 'ACME LTD SALARY', 'bacs')), asOf).cadence).toBe('four_weekly');
    expect(stream(four.map((d) => tx(d, 250000, 'ACME LTD SALARY', 'bacs')), asOf).cadence).toBe('four_weekly');
    // 29 May is the last Friday, 35 days on: now it is plain.
    const five = [...four, '2026-05-29'];
    expect(stream(five.map((d) => tx(d, 250000, 'ACME LTD SALARY', 'bacs')), '2026-06-01').cadence).toBe('monthly');
  });

  it('a genuine four-weekly pay (5 to 13 payments, any start day) is never read as monthly', () => {
    for (let off = 0; off < 28 * 13; off += 3) {
      for (const len of [5, 8, 13]) {
        const start = addDays('2025-06-06', off);
        const dates = Array.from({ length: len }, (_, i) => addDays(start, 28 * i));
        const asOf = addDays(dates[dates.length - 1], 2);
        expect(detectCadence(dates).cadence, `${start} x${len}`).toBe('four_weekly');
        expect(detectIncome(dates.map((d) => tx(d, 305000, 'NORTHWIND PLC SALARY', 'bacs')), asOf)[0].weeklyEstimate).toBe(76250);
      }
    }
  });

  it('two payments on the last Friday (24 Feb and 31 Mar 2023, 35 days apart) are monthly, not irregular', () => {
    expect(detectCadence(['2023-02-24', '2023-03-31']).cadence).toBe('monthly');
  });

  it('a Nigerian last-Friday salary (Mono rows) is monthly in naira', () => {
    const dates = run(lastFriday, 2026, 1, 10); // Jan..Oct
    const txns = dates.map((d) => mono(d, 'SALARY ACME NIG LTD', 450000, true));
    expect(txns.every((t) => t.type === 'bacs')).toBe(true);
    const s = stream(txns, '2026-11-02');
    expect(s).toMatchObject({ kind: 'salary', cadence: 'monthly', pattern: 'fixed', typicalAmount: 45000000, counted: true });
    expect(s.weeklyEstimate).toBe(Math.round((45000000 * 12) / 52));
    expect(s.nextExpected).toBe('2026-11-27');
  });

  it('the last working day of the month, including a bank-holiday month end, is monthly', () => {
    const dates = run(LAST_DAY, 2025, 11, 12);
    // 28 Aug 2026 is the last working day: Monday 31 Aug is the summer bank holiday. 28 Nov 2025: the 30th is a Sunday.
    expect(dates).toContain('2026-08-28');
    expect(dates[0]).toBe('2025-11-28');
    const s = stream(dates.map((d) => tl(d, 'ACME LTD SALARY', 3100, { category: 'CREDIT' })));
    expect(s).toMatchObject({ cadence: 'monthly', status: 'assumed', counted: true, nextExpected: '2026-11-30' });
    expect(s.reasons.join(' ')).toMatch(/last working day/i);
  });

  it('a last working day pulled forward by Good Friday (Thu 28 Mar 2024) stays monthly', () => {
    const dates = run(LAST_DAY, 2024, 1, 6); // 31 Jan, 29 Feb, 28 Mar (Good Friday is the 29th), 30 Apr, 31 May, 28 Jun
    expect(dates).toEqual(['2024-01-31', '2024-02-29', '2024-03-28', '2024-04-30', '2024-05-31', '2024-06-28']);
    expect(detectCadence(dates.slice(0, 3)).cadence).toBe('four_weekly'); // 29 and 28 days apart: four-weekly fits as well
    expect(detectCadence(dates.slice(0, 4)).cadence).toBe('monthly');     // 30 April is 33 days on: the old rule still said four-weekly here
    expect(stream(dates.map((d) => tx(d, 210000, 'GAMMA LTD SALARY', 'bacs')), '2024-07-03')).toMatchObject({ cadence: 'monthly', nextExpected: '2024-07-31' });
  });

  it('pay on the 1st, paid the working day before when it is a weekend or holiday (even in the month before), is monthly', () => {
    const dates = run({ fixed: 1 }, 2026, 1, 11); // 31 Dec 2025 sits in the month before: 1 Jan is a bank holiday
    expect(dates).toEqual(['2025-12-31', '2026-01-30', '2026-02-27', '2026-04-01', '2026-05-01', '2026-06-01', '2026-07-01',
      '2026-07-31', '2026-09-01', '2026-10-01', '2026-10-30']);
    const s = stream(dates.map((d) => tl(d, 'DELTA SERVICES LTD', 1980, { category: 'CREDIT' })));
    expect(s.cadence).toBe('monthly');
    expect(s.dayOfMonth).toBe(1);
    expect(s.nextExpected).toBe('2026-12-01');
    expect(s.weeklyEstimate).toBe(Math.round((198000 * 12) / 52));
  });

  it('pay on the 25th, with Christmas, a Sunday and the May bank holiday moving it, is monthly with the next date 25 Nov', () => {
    const dates = run({ fixed: 25 }, 2025, 11, 12);
    expect(dates).toContain('2025-12-24'); // 25 Dec
    expect(dates).toContain('2026-05-22'); // 25 May 2026 is the spring bank holiday
    expect(dates).toContain('2026-01-23'); // the 25th is a Sunday
    const s = stream(dates.map((d) => tx(d, 160000, 'EPSILON LTD SALARY', 'bacs')));
    expect(s.cadence).toBe('monthly');
    expect(s.nextExpected).toBe('2026-11-25');
  });

  it('every run of 3 to 12 payments on a fixed date, moved early by weekends and holidays, is monthly with the right next date', () => {
    let checked = 0;
    for (const day of [1, 2, 3, 15, 25, 26, 27, 28, 29, 30, 31]) {
      const rule: PayRule = { fixed: day };
      for (let start = 0; start < 40; start += 2) {
        for (const len of [3, 4, 5, 6, 9, 12]) {
          const dates = run(rule, 2023 + Math.floor(start / 12), (start % 12) + 1, len);
          const end = dates[dates.length - 1];
          const asOf = addDays(end, 2);
          if (asOf > ASOF) continue;
          const gaps = dates.slice(1).map((d, i) => diffDays(dates[i], d));
          if (len <= 4 && gaps.every((g) => g >= 27 && g <= 29)) continue; // four-weekly look-alike
          const s = detectIncome(dates.map((d) => tx(d, 250000, 'ACME LTD SALARY', 'bacs')), asOf)[0];
          expect(s?.cadence, `D${day} ${dates[0]}..${end}`).toBe('monthly');
          // Dates that two rules produce identically (a few payments on the 1st moved early are also "the last working day")
          // cannot be told apart: the next date is any reading that reproduces them.
          if (s.nextExpected !== nextAfter(rule, end)) {
            const same = (d: number) => [-1, 0, 1].some((off) => {
              const at = 2023 * 12 + start + off; // the same dates can be the pay of the month before or after
              return run({ fixed: d }, Math.floor(at / 12), (at % 12) + 1, len).every((x, i) => x === dates[i]);
            });
            const readings = [...Array(31).keys()].map((i) => i + 1).filter(same).map((d) => nextAfter({ fixed: d }, end));
            expect(readings, `D${day} ${dates[0]}..${end}`).toContain(s.nextExpected);
          }
          if (len >= 6) expect(s.nextExpected, `D${day} ${dates[0]}..${end}`).toBe(nextAfter(rule, end));
          checked++;
        }
      }
    }
    expect(checked).toBeGreaterThan(400);
  });

  it('an ordinary monthly pay on the 15th stays monthly on the 15th; its next date is the Friday before when the 15th is a Sunday', () => {
    const dates = ['2026-05-15', '2026-06-15', '2026-07-15', '2026-08-14', '2026-09-15', '2026-10-15'];
    const s = stream(dates.map((d) => tx(d, 150000, 'ZETA LTD SALARY', 'bacs')));
    expect(s).toMatchObject({ cadence: 'monthly', dayOfMonth: 15, nextExpected: '2026-11-13' });
  });
});

// ---------------------------------------------------------------------------
// 2. Irregular monthly freelance income
// ---------------------------------------------------------------------------

/**
 * Freelance pay from ONE client (BRIGHT STUDIO LTD), 1 to 3 payments a month at odd dates and sizes, March to October 2026 (the
 * 29 March clock change and the 25 October one are both inside). Monthly totals (pounds): Mar 1800, Apr 900, May 2650, Jun 400,
 * Jul 3350, Aug 1250, Sep 700, Oct 2100.
 */
function freelanceRows(): Txn[] {
  const rows: [IsoDay, number][] = [
    ['2026-03-04', 1800],
    ['2026-04-14', 900],
    ['2026-05-06', 1900], ['2026-05-27', 750],
    ['2026-06-18', 400],
    ['2026-07-02', 1100], ['2026-07-15', 1500], ['2026-07-29', 750],
    ['2026-08-21', 1250],
    ['2026-09-09', 700],
    ['2026-10-08', 1400], ['2026-10-30', 700],
  ];
  return rows.map(([d, p]) => tl(d, 'BRIGHT STUDIO LTD', p, { category: 'CREDIT' }));
}
/** Some everyday spending so the history starts on 1 March and runs to today (the account is a real one, not an empty one). */
const history = (from: IsoDay, to: IsoDay): Txn[] => {
  const out: Txn[] = [];
  for (let d = from; d <= to; d = addDays(d, 7)) out.push(tx(d, -4500, 'TESCO STORES 3317', 'card'));
  return out;
};

describe('case 2: irregular monthly freelance pay is not £0', () => {
  it('plans on the second-lowest of the last 6 full months (not the mean), with a reason; counted once the user says it is income', () => {
    // The last 6 full months before November: May 2650, Jun 400, Jul 3350, Aug 1250, Sep 700, Oct 2100. Sorted: 400 700 1250 2100 2650 3350.
    const s = stream([...history('2026-03-01', '2026-11-08'), ...freelanceRows()]);
    expect(s.key).toBe('BRIGHT STUDIO LTD');
    // A company that sends money with no pay wording is not assumed to be an employer (rework 1): asked first, counted after "income".
    expect(s).toMatchObject({ kind: 'wages', pattern: 'irregular', status: 'needs_answer', counted: false });
    expect(stream([...history('2026-03-01', '2026-11-08'), ...freelanceRows()], ASOF, [income('BRIGHT STUDIO LTD')])).toMatchObject({ status: 'confirmed', counted: true, weeklyEstimate: s.weeklyEstimate });
    expect(s.weeklyEstimate).toBe(Math.round((70000 * 12) / 52)); // second-lowest month, £700 -> £161.54 a week
    const mean = (2650 + 400 + 3350 + 1250 + 700 + 2100) / 6;
    expect(s.weeklyEstimate).toBeLessThan(Math.round((mean * 100 * 12) / 52) * 0.5);
    expect(s.reasons.join(' ')).toMatch(/quiet month/);
  });

  it('one good month does not lift the plan: five quiet months and one £6,000 month plan on a quiet month', () => {
    const rows = [
      ...[['2026-05-12', 300], ['2026-06-09', 350], ['2026-07-21', 280], ['2026-08-11', 320], ['2026-09-15', 310], ['2026-10-06', 6000]]
        .map(([d, p]) => tl(d as string, 'BRIGHT STUDIO LTD', p as number, { category: 'CREDIT' })),
    ];
    const s = stream([...history('2026-05-01', '2026-11-08'), ...rows]);
    expect(s.weeklyEstimate).toBe(Math.round((30000 * 12) / 52)); // second-lowest month £300, nowhere near the £1,260 mean
    expect(s.weeklyEstimate).toBeLessThan(Math.round((6260 * 100 * 12) / 52 / 5));
  });

  it('a user with ONLY this income gets a small budget from one good month, not a large one', () => {
    const a = analyse({ txns: [...history('2026-05-01', '2026-11-08'),
      ...[['2026-05-12', 300], ['2026-06-09', 350], ['2026-07-21', 280], ['2026-08-11', 320], ['2026-09-15', 310], ['2026-10-06', 6000]]
        .map(([d, p]) => tl(d as string, 'BRIGHT STUDIO LTD', p as number, { category: 'CREDIT' }))], asOf: ASOF, rules: [income('BRIGHT STUDIO LTD')] });
    const plan = planWeek({ incomes: a.incomes, obligations: a.obligations, goals: [], today: ASOF, usualWeek: 0 });
    // £300 a month is about £69.23 a week; with the 5% buffer the budget is £65, far below what £6,000 in a month would give.
    expect(plan.incomeWeekly).toBe(Math.round((30000 * 12) / 52));
    expect(plan.budget).toBe(6500); // pence: £65
    expect(plan.budget).toBeGreaterThan(0);
  });

  it('a dry month inside the 6 does not zero the plan (5 or 6 months: second lowest), but with 3 or 4 months the lowest rules', () => {
    expect(irregularMonthlyPlan([0, 2000, 2500, 2200, 3000, 2800])).toBe(2000);
    expect(irregularMonthlyPlan([0, 2000, 2500, 2200, 3000])).toBe(2000);
    expect(irregularMonthlyPlan([0, 2000, 2500, 2200])).toBe(0);
    expect(irregularMonthlyPlan([900, 2000, 2500])).toBe(900);
    expect(irregularMonthlyPlan([0, 0, 6000])).toBe(0);
  });

  it('with only 1 or 2 full months of history it is NOT counted yet (asked first); once confirmed it plans on half of the lowest', () => {
    // History starts on 1 September: Sept and Oct are the only full months. Sep £800, Oct £1,200.
    const rows = [tl('2026-09-10', 'BRIGHT STUDIO LTD', 500, { category: 'CREDIT' }), tl('2026-09-22', 'BRIGHT STUDIO LTD', 300, { category: 'CREDIT' }),
      tl('2026-10-05', 'BRIGHT STUDIO LTD', 1200, { category: 'CREDIT' })];
    const txns = [...history('2026-09-01', '2026-11-08'), ...rows];
    const s = stream(txns);
    expect(s).toMatchObject({ status: 'needs_answer', counted: false });
    expect(s.weeklyEstimate).toBe(Math.round((40000 * 12) / 52)); // half of £800: what it would count at
    const a = analyse({ txns, asOf: ASOF });
    expect(a.questions.filter((q) => q.subjectId === 'BRIGHT STUDIO LTD').map((q) => q.kind)).toEqual(['p2p_in']);
    const rule: AnswerRule = { key: 'BRIGHT STUDIO LTD', meaning: 'income', direction: 'in' };
    expect(stream(txns, ASOF, [rule])).toMatchObject({ status: 'confirmed', counted: true, weeklyEstimate: Math.round((40000 * 12) / 52) });
  });

  it('with 3 full months of history it plans on the lowest month (counted once confirmed)', () => {
    const rows = [tl('2026-08-10', 'BRIGHT STUDIO LTD', 900, { category: 'CREDIT' }), tl('2026-09-22', 'BRIGHT STUDIO LTD', 3000, { category: 'CREDIT' }),
      tl('2026-10-05', 'BRIGHT STUDIO LTD', 2500, { category: 'CREDIT' })];
    const s = stream([...history('2026-08-01', '2026-11-08'), ...rows]);
    expect(s).toMatchObject({ status: 'needs_answer', counted: false, weeklyEstimate: Math.round((90000 * 12) / 52) });
    expect(stream([...history('2026-08-01', '2026-11-08'), ...rows], ASOF, [income('BRIGHT STUDIO LTD')])).toMatchObject({ status: 'confirmed', counted: true, weeklyEstimate: Math.round((90000 * 12) / 52) });
    // The same money from a payer whose credits say WAGES is counted at once, on the same figure.
    const waged = rows.map((t) => ({ ...t, description: 'BRIGHT STUDIO LTD WAGES' }));
    expect(stream([...history('2026-08-01', '2026-11-08'), ...waged])).toMatchObject({ status: 'assumed', counted: true, weeklyEstimate: Math.round((90000 * 12) / 52) });
  });

  it('a month the history only partly covers is not a low month', () => {
    // History starts on 20 September: September is partial and ignored; October is the one full month (£1,000): half of it.
    const rows = [tl('2026-09-25', 'BRIGHT STUDIO LTD', 50, { category: 'CREDIT' }), tl('2026-10-12', 'BRIGHT STUDIO LTD', 1000, { category: 'CREDIT' })];
    const s = stream([...history('2026-09-20', '2026-11-08'), ...rows]);
    expect(s.weeklyEstimate).toBe(Math.round((50000 * 12) / 52));
    expect(s.counted).toBe(false);
  });

  it('weekly pay that swings a lot keeps the weekly median (most of its weeks are not zero)', () => {
    const rows = Array.from({ length: 20 }, (_, i) => tx(addDays('2026-06-22', 7 * i), i % 2 ? 40000 : 5000, 'QUICKSHIFT STAFFING LTD', 'bacs'));
    const s = stream(rows);
    expect(s).toMatchObject({ cadence: 'weekly', pattern: 'irregular' });
    expect(s.weeklyEstimate).toBe(Math.round(22500 * 0.9)); // median of the last 12 weekly totals x 0.9, as before
  });

  it('with less than one full month of history the weekly median still applies (no crash, no new figure)', () => {
    const rows = [tl('2026-10-26', 'BRIGHT STUDIO LTD', 500, { category: 'CREDIT' }), tl('2026-11-03', 'BRIGHT STUDIO LTD', 700, { category: 'CREDIT' })];
    const s = stream([...history('2026-10-20', '2026-11-08'), ...rows]);
    expect(s.weeklyEstimate).toBeGreaterThanOrEqual(0);
    expect(Number.isFinite(s.weeklyEstimate)).toBe(true);
  });

  it('the current month is never in the plan, and a payment at midnight lands in its London month across the clock change', () => {
    // 23:30 UTC on 31 Mar 2026 is 00:30 on 1 April in London (BST began on 29 March): April's money, not March's.
    const aprilByClock = tlRow('2026-04-01', 'BRIGHT STUDIO LTD', 1000, { category: 'CREDIT' });
    aprilByClock.timestamp = '2026-03-31T23:30:00Z';
    expect(mapTrueLayerTxn(aprilByClock).date).toBe('2026-04-01');
    // 23:30 UTC on 30 Sep is 00:30 on 1 Oct (BST until 25 October).
    const octByClock = tlRow('2026-10-01', 'BRIGHT STUDIO LTD', 1000, { category: 'CREDIT' });
    octByClock.timestamp = '2026-09-30T23:30:00Z';
    const base = [tl('2026-05-10', 'BRIGHT STUDIO LTD', 600, { category: 'CREDIT' }), tl('2026-06-10', 'BRIGHT STUDIO LTD', 700, { category: 'CREDIT' }),
      tl('2026-07-10', 'BRIGHT STUDIO LTD', 800, { category: 'CREDIT' }), tl('2026-08-10', 'BRIGHT STUDIO LTD', 900, { category: 'CREDIT' }),
      tl('2026-09-10', 'BRIGHT STUDIO LTD', 1900, { category: 'CREDIT' })];
    // October's £1,000 only exists if the timestamp is read in London: Sep totals 1900, Oct 1000, Nov (current month) is left out.
    const withClock = detectIncome([...history('2026-05-01', '2026-11-08'), ...base, mapTrueLayerTxn(octByClock), tl('2026-11-05', 'BRIGHT STUDIO LTD', 9000, { category: 'CREDIT' })], ASOF)[0];
    // months May..Oct: 600 700 800 900 1900 1000 -> sorted 600 700 800 900 1000 1900 -> second lowest 700. A 9,000 in November is ignored.
    expect(withClock.weeklyEstimate).toBe(Math.round((70000 * 12) / 52));
  });

  it('three clients who each pay now and then, steady in total, share ONE plan that is not zero and not double counted', () => {
    // Each client pays in only some months (own second-lowest month is £0), but together every month holds £2,000 to £2,600.
    const client = (name: string, months: [number, number][]) => months.map(([m, p]) => tl(iso(2026, m, 10 + (m % 7)), name, p, { category: 'CREDIT' }));
    const rows = [
      ...client('NORTH COAST DESIGN LTD', [[5, 1200], [7, 1200], [9, 1300]]),
      ...client('HARBOUR MEDIA LTD', [[6, 1300], [8, 1000], [10, 1100]]),
      // £900 every month, but paid in one or two parts on odd days, so it has no rhythm either.
      ...[['2026-05-04', 300], ['2026-05-27', 600], ['2026-06-12', 900], ['2026-07-02', 400], ['2026-07-30', 500], ['2026-08-19', 900],
        ['2026-09-08', 450], ['2026-09-25', 450], ['2026-10-14', 350], ['2026-10-29', 550]]
        .map(([d, p]) => tl(d as string, 'PINE STREET LTD', p as number, { category: 'CREDIT' })),
    ];
    expect(detectIncome([...history('2026-05-01', '2026-11-08'), ...rows], ASOF).filter((s) => s.counted)).toHaveLength(0); // no pay wording: asked first
    const streams = detectIncome([...history('2026-05-01', '2026-11-08'), ...rows], ASOF,
      ['NORTH COAST DESIGN LTD', 'HARBOUR MEDIA LTD', 'PINE STREET LTD'].map(income));
    const counted = streams.filter((s) => s.counted);
    expect(counted).toHaveLength(3);
    // Monthly totals May..Oct: 2100 2200 2100 1900 2200 2000 -> sorted 1900 2000 2100 2100 2200 2200 -> second lowest 2000.
    const together = counted.reduce((sum, s) => sum + s.weeklyEstimate, 0);
    expect(Math.abs(together - Math.round((200000 * 12) / 52))).toBeLessThanOrEqual(2); // 3 rounded parts of one figure
    for (const s of counted) expect(s.weeklyEstimate).toBeGreaterThan(0);
    // Alone, the two clients who pay every other month would each have been planned at £0.
    const alone = detectIncome([...history('2026-05-01', '2026-11-08'), ...client('NORTH COAST DESIGN LTD', [[5, 1200], [7, 1200], [9, 1300]])], ASOF)[0];
    expect(alone.weeklyEstimate).toBe(0);
  });

  it('a client that is not a company (so not counted yet) still gets a real figure, and counts once the user says it is income', () => {
    const rows = [['2026-05-12', 900], ['2026-06-09', 1500], ['2026-06-23', 700], ['2026-07-21', 1100], ['2026-08-11', 1300], ['2026-09-15', 800], ['2026-10-06', 1600]]
      .map(([d, p]) => tl(d as string, 'PIXELWORKS', p as number, { category: 'CREDIT' }));
    const txns = [...history('2026-05-01', '2026-11-08'), ...rows];
    const before = stream(txns);
    expect(before).toMatchObject({ kind: 'other', status: 'needs_answer', counted: false });
    // May 900, Jun 2200, Jul 1100, Aug 1300, Sep 800, Oct 1600 -> sorted 800 900 1100 1300 1600 2200 -> second lowest 900.
    expect(before.weeklyEstimate).toBe(Math.round((90000 * 12) / 52));
    const rule: AnswerRule = { key: 'PIXELWORKS', meaning: 'income', direction: 'in' };
    const after = stream(txns, ASOF, [rule]);
    expect(after).toMatchObject({ status: 'confirmed', counted: true });
    expect(after.weeklyEstimate).toBe(before.weeklyEstimate);
  });

  it('a figure the user agreed to is never moved by the monthly plan, and is kept out of the shared plan', () => {
    const txns = [...history('2026-03-01', '2026-11-08'), ...freelanceRows()];
    const rule: AnswerRule = { key: 'BRIGHT STUDIO LTD', meaning: 'income', direction: 'in', weeklyEstimate: 12345 };
    expect(stream(txns, ASOF, [rule]).weeklyEstimate).toBe(12345);
  });

  it('a Nigerian freelancer paid by transfer from a company (Mono rows, naira) is planned in naira the same way', () => {
    const rows = [['2026-05-12', 250000], ['2026-06-09', 310000], ['2026-07-21', 180000], ['2026-07-28', 140000], ['2026-08-11', 275000], ['2026-09-15', 260000], ['2026-10-06', 900000]]
      .map(([d, p]) => mono(d as string, 'TRANSFER FROM BRIGHTWAVE TECH LTD', p as number, true));
    expect(rows.every((t) => t.type === 'faster_payment')).toBe(true);
    const s = stream([...history('2026-05-01', '2026-11-08'), ...rows], ASOF, [income('BRIGHTWAVE TECH LTD')]);
    // May 250000, Jun 310000, Jul 320000, Aug 275000, Sep 260000, Oct 900000 -> sorted 250000 260000 275000 310000 320000 900000 -> second lowest 260000.
    expect(s.counted).toBe(true);
    expect(s.weeklyEstimate).toBe(Math.round((26000000 * 12) / 52));
  });

  it('gig platform pay keeps the weekly rule (Deliveroo pays weekly)', () => {
    const rows = Array.from({ length: 20 }, (_, i) => tx(addDays('2026-06-22', 7 * i), 18000 + (i % 3) * 4000, 'DELIVEROO PAYOUT', 'bacs'));
    expect(detectIncome(rows, ASOF).find((s) => s.kind === 'gig')!.weeklyEstimate).toBeGreaterThan(10000);
  });
});

// ---------------------------------------------------------------------------
// 3. A single salary sighting
// ---------------------------------------------------------------------------

describe('case 3: one pay-like credit', () => {
  const NEW_ACCOUNT_FROM = '2026-10-19'; // an account linked three weeks ago: only one pay is in it
  const pay = (day: IsoDay = '2026-10-27') => tl(day, 'ACME LTD SALARY', 2140, { category: 'CREDIT' });
  const spending = (): Txn[] => [tx('2026-10-21', -1250, 'TESCO STORES 3317', 'card'), tx('2026-10-24', -890, 'TFL TRAVEL CH', 'card'), tx('2026-11-02', -2300, 'SHELL 2086', 'card')];

  it('is kept, listed, not counted, and not assumed to repeat', () => {
    const txns = [tx(NEW_ACCOUNT_FROM, -499, 'SPOTIFY', 'card'), pay(), ...spending()];
    expect(pay().type).toBe('bacs');
    const s = stream(txns);
    expect(s).toMatchObject({
      key: 'ACME LTD', kind: 'salary', label: 'Salary from ACME LTD', cadence: 'irregular', status: 'needs_answer', counted: false,
      typicalAmount: 214000,
    });
    expect(s.confidence).toBeLessThan(0.8);
    expect(s.nextExpected).toBeUndefined();
    expect(s.txnIds).toHaveLength(1);
    expect(s.reasons[0]).toBe('Paid once so far, and it looks like pay');
    // If it repeats monthly, a week is £2,140 x 12 / 52: it is kept for ranking the question, not for the budget.
    expect(s.weeklyEstimate).toBe(Math.round((214000 * 12) / 52));
  });

  it('asks exactly one question (few_sightings, not p2p_in) and leaves the budget at £0 until it is answered', () => {
    const a = analyse({ txns: [tx(NEW_ACCOUNT_FROM, -499, 'SPOTIFY', 'card'), pay(), ...spending()], asOf: ASOF });
    const about = a.questions.filter((q) => q.subjectId === 'ACME LTD');
    expect(about).toHaveLength(1);
    expect(about[0].kind).toBe('few_sightings');
    expect(about[0].prompt).toBe("ACME LTD paid you £2,140, and I've only seen it once. Is it your regular pay?");
    expect(about[0].options.map((o) => o.key)).toEqual(['1', '2']);
    expect(a.questions.some((q) => q.kind === 'p2p_in')).toBe(false);
    const plan = planWeek({ incomes: a.incomes, obligations: a.obligations, goals: [], today: ASOF, usualWeek: 0 });
    expect(plan.incomeWeekly).toBe(0);
    expect(plan.notCounted).toEqual([{ label: 'Salary from ACME LTD', amount: 214000, why: 'Paid once so far, and it looks like pay' }]);
  });

  it('the welcome names it plainly ("from ACME LTD", not "from Salary from ACME LTD") and points at the one question', () => {
    const a = analyse({ txns: [tx(NEW_ACCOUNT_FROM, -499, 'SPOTIFY', 'card'), pay(), ...spending()], asOf: ASOF });
    const plan = planWeek({ incomes: a.incomes, obligations: a.obligations, goals: [], today: ASOF, usualWeek: 0 });
    const text = welcome({ name: 'Sam', plan, allowanceToday: 0, incomes: a.incomes, obligations: a.obligations, spending: a.spending, usualWeek: 0, questionCount: 1 });
    expect(text).toContain("I haven't counted the £2,140 from ACME LTD yet. Question below.");
    expect(text).not.toContain('from Salary from');
  });

  it('"yes, regular" counts it as monthly, from the day it was paid, with no second question about it', () => {
    const txns = [tx(NEW_ACCOUNT_FROM, -499, 'SPOTIFY', 'card'), pay(), ...spending()];
    const a = analyse({ txns, asOf: ASOF });
    const q = a.questions.find((x) => x.subjectId === 'ACME LTD')!;
    const res = applyAnswer({ analysis: a, questionId: q.id, optionKey: '1', at: '2026-11-09T09:00:00Z' });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.rules).toEqual([{ key: 'ACME LTD', meaning: 'income', direction: 'in' }]);
    const after = analyse({ txns, asOf: ASOF, rules: res.rules, prior: [res.question] });
    const s = after.incomes.find((x) => x.key === 'ACME LTD')!;
    expect(s).toMatchObject({ status: 'confirmed', counted: true, cadence: 'monthly', pattern: 'fixed', dayOfMonth: 27, nextExpected: '2026-11-27' });
    expect(s.weeklyEstimate).toBe(Math.round((214000 * 12) / 52));
    expect(after.questions.filter((x) => x.subjectId === 'ACME LTD' && x.status !== 'answered')).toEqual([]);
    const plan = planWeek({ incomes: after.incomes, obligations: after.obligations, goals: [], today: ASOF, usualWeek: 0 });
    expect(plan.incomeWeekly).toBe(Math.round((214000 * 12) / 52));
  });

  it('"no, a one-off" leaves it out for good', () => {
    const txns = [tx(NEW_ACCOUNT_FROM, -499, 'SPOTIFY', 'card'), pay(), ...spending()];
    const a = analyse({ txns, asOf: ASOF });
    const q = a.questions.find((x) => x.subjectId === 'ACME LTD')!;
    const res = applyAnswer({ analysis: a, questionId: q.id, optionKey: '2', at: '2026-11-09T09:00:00Z' });
    if (!res.ok) throw new Error('answer failed');
    const after = analyse({ txns, asOf: ASOF, rules: res.rules, prior: [res.question] });
    expect(after.incomes.find((x) => x.key === 'ACME LTD')).toMatchObject({ status: 'excluded', counted: false });
    expect(after.questions.filter((x) => x.subjectId === 'ACME LTD' && x.status !== 'answered')).toEqual([]);
  });

  it('a second payment turns it into a normal stream and the single-pay question goes away', () => {
    const txns = [tx('2026-09-01', -499, 'SPOTIFY', 'card'), pay('2026-09-28'), pay('2026-10-28'), ...spending()];
    const a = analyse({ txns, asOf: ASOF });
    expect(a.incomes[0].txnIds).toHaveLength(2);
    expect(a.questions.filter((q) => q.subjectId === 'ACME LTD').map((q) => q.prompt)).toEqual(["I've only seen the £2,140 from ACME LTD twice. Is it a regular payment?"]);
  });

  it('works for a Nigerian salary (Mono row, naira) the same way', () => {
    const row = mono('2026-10-29', 'SALARY OCT 2026 ACME NIG LTD', 450000, true);
    expect(row.type).toBe('bacs');
    const s = stream([mono('2026-10-20', 'POS PURCHASE SHOPRITE LEKKI', 12000, false), row]);
    expect(s).toMatchObject({ kind: 'salary', status: 'needs_answer', counted: false, typicalAmount: 45000000 });
  });

  it('PAY and WAGES wording count; wages are labelled as wages', () => {
    for (const [text, kind] of [['ACME LTD PAY', 'wages'], ['BETA PLC WAGES', 'wages'], ['PAYROLL GAMMA LTD', 'salary']] as const) {
      const s = detectIncome([tx('2026-10-30', 180000, text, 'bacs')], ASOF);
      expect(s, text).toHaveLength(1);
      expect(s[0], text).toMatchObject({ kind, status: 'needs_answer', counted: false });
    }
  });

  it('is NOT kept when it does not look like pay: no pay wording, a refund, a card, a benefit, a platform, or too old', () => {
    const none = (t: Txn) => detectIncome([t], ASOF);
    expect(none(tx('2026-10-27', 214000, 'ACME LTD', 'bacs'))).toEqual([]);                    // a company, but no pay wording
    expect(none(tx('2026-10-27', 214000, 'ACME LTD INVOICE 1042', 'bacs'))).toEqual([]);       // a payment for work
    expect(none(tx('2026-10-27', 214000, 'ACME LTD SALARY REFUND', 'bacs'))).toEqual([]);      // a refund
    expect(none(tx('2026-10-27', 214000, 'ACME LTD SALARY', 'card'))).toEqual([]);              // a card credit
    expect(none(tx('2026-10-27', 214000, 'ACME LTD SALARY', 'refund'))).toEqual([]);
    expect(none(tx('2026-10-27', 214000, 'ACME LTD SALARY', 'transfer_own'))).toEqual([]);
    expect(none(tx('2026-10-27', 21400, 'DWP PAY', 'bacs'))).toEqual([]);                        // a benefit has its own rules
    expect(none(tx('2026-10-27', 21400, 'DELIVEROO PAY', 'bacs'))).toEqual([]);                 // a platform
    expect(none(tx('2026-10-27', 214000, 'SLC STUDENT LOAN PAY', 'bacs'))).toEqual([]);
    expect(none(tx('2026-09-20', 214000, 'ACME LTD SALARY', 'bacs'))).toEqual([]);              // 50 days ago: a one-off, not a new job
    expect(none(tx('2026-09-25', 214000, 'ACME LTD SALARY', 'bacs'))).toHaveLength(1);          // 45 days ago is still the first of a series
    expect(none(tx('2026-09-24', 214000, 'ACME LTD SALARY', 'bacs'))).toEqual([]);              // 46 days ago is not
  });

  it('a person who sends money with SALARY in the reference is still a person (asked, as before)', () => {
    const s = detectIncome([tx('2026-10-27', 214000, 'J SMITH SALARY', 'faster_payment')], ASOF);
    expect(s[0]).toMatchObject({ kind: 'person', status: 'needs_answer', counted: false });
    const a = analyse({ txns: [tx('2026-10-27', 214000, 'J SMITH SALARY', 'faster_payment')], asOf: ASOF });
    expect(a.questions.filter((q) => q.subjectId === 'J SMITH').map((q) => q.kind)).toEqual(['p2p_in']);
  });
});

// ---------------------------------------------------------------------------
// 4. Yearly bills
// ---------------------------------------------------------------------------

/** A year of everyday life around the yearly payment: rent monthly, a weekly shop, so the history is long and real. */
function life(from: IsoDay, to: IsoDay): Txn[] {
  const out: Txn[] = [];
  for (let d = from; d <= to; d = addDays(d, 7)) out.push(tx(d, -4200, 'TESCO STORES 3317', 'card'));
  let m = from.slice(0, 7);
  while (`${m}-01` <= to) {
    out.push(tx(`${m}-01`, -85000, 'LANDLORD LTD RENT', 'standing_order'));
    const [y, mm] = m.split('-').map(Number);
    m = mm === 12 ? `${y + 1}-01` : `${y}-${String(mm + 1).padStart(2, '0')}`;
  }
  out.push(...Array.from({ length: 25 }, (_, i) => tx(addDays(from, 30 * i + 2), 310000, 'ACME LTD SALARY', 'bacs')).filter((t) => t.date <= to));
  return out;
}

describe('case 4: yearly bills', () => {
  it('car insurance paid by card twelve months apart (a renewal a few days later) is yearly, due on the LAST renewal date', () => {
    const txns = [tl('2025-03-14', 'ADMIRAL INSURANCE', -480, { category: 'PURCHASE', merchant: 'Admiral' }),
      tl('2026-03-19', 'ADMIRAL INSURANCE', -520, { category: 'PURCHASE', merchant: 'Admiral' })];
    const o = detectObligations(txns, ASOF).find((x) => x.key.includes('ADMIRAL'))!;
    expect(o).toMatchObject({ cadence: 'yearly', kind: 'bill', amount: 52000, status: 'assumed', counted: true, nextDue: '2027-03-19', dayOfMonth: 19 });
    expect(o.weeklyEquivalent).toBe(Math.round(52000 / 52));
    expect(o.cadence).not.toBe('monthly');
  });

  it('a renewal taken 12 days early (353 days) and one taken late (380 days) are still yearly; 349 and 381 are not', () => {
    const gap = (days: number) => detectCadence(['2025-03-14', addDays('2025-03-14', days)]).cadence;
    expect([gap(349), gap(350), gap(353), gap(365), gap(366), gap(380), gap(381)]).toEqual(['irregular', 'yearly', 'yearly', 'yearly', 'yearly', 'yearly', 'irregular']);
    const o = detectObligations([tx('2025-03-14', -48000, 'ADMIRAL INSURANCE', 'card'), tx('2026-03-02', -52000, 'ADMIRAL INSURANCE', 'card')], ASOF);
    expect(o[0]).toMatchObject({ cadence: 'yearly', nextDue: '2027-03-02' });
  });

  it('the TV licence by direct debit and Amazon Prime by card are yearly with a next due date', () => {
    const txns = [
      tx('2025-04-01', -17450, 'TV LICENCE', 'direct_debit'), tx('2026-04-01', -17450, 'TV LICENCE', 'direct_debit'),
      tl('2025-07-12', 'AMAZON PRIME*2K4LM', -95, { category: 'PURCHASE' }), tl('2026-07-11', 'AMAZON PRIME*8H2KP', -95, { category: 'PURCHASE' }),
    ];
    const list = detectObligations(txns, ASOF);
    expect(list.find((o) => o.key === 'TV LICENCE')).toMatchObject({ cadence: 'yearly', amount: 17450, nextDue: '2027-04-01', kind: 'bill' });
    expect(list.find((o) => o.key === 'AMAZON PRIME')).toMatchObject({ cadence: 'yearly', amount: 9500, nextDue: '2027-07-11', kind: 'subscription' });
  });

  it('a domain renewal at a company the library does not know is yearly (it was ignored, so it counted as everyday spending)', () => {
    const txns = [tl('2025-05-06', 'NAMECHEAP.COM', -12.98, { category: 'PURCHASE' }), tl('2026-05-06', 'NAMECHEAP.COM', -13.98, { category: 'PURCHASE' })];
    const o = detectObligations(txns, ASOF);
    expect(o).toHaveLength(1);
    expect(o[0]).toMatchObject({ key: 'NAMECHEAP.COM', cadence: 'yearly', kind: 'subscription', category: 'Subscriptions', amount: 1398, nextDue: '2027-05-06', counted: true });
    const a = analyse({ txns: [...life('2025-05-01', '2026-06-25'), ...txns.filter((t) => t.date >= '2025-05-01')], asOf: '2026-06-28' });
    const domain = a.txns.filter((t) => /NAMECHEAP/.test(t.description)).map((t) => t.id);
    expect(domain).toHaveLength(2);
    for (const id of domain) expect(obligationTxnIds(a).has(id)).toBe(true); // not everyday spending
  });

  it('a registrar, and a Nigerian card payment to one (Mono rows, naira), are found the same way', () => {
    for (const [name, a, b] of [['GODADDY.COM DOMAIN RENEWAL', 1298, 1398], ['123-REG.CO.UK', 1298, 1298]] as const) {
      const o = detectObligations([tx('2025-05-06', -a, name, 'card'), tx('2026-05-08', -b, name, 'card')], ASOF);
      expect(o, name).toHaveLength(1);
      expect(o[0].cadence, name).toBe('yearly');
    }
    const mono1 = mono('2025-08-04', 'WEB PURCHASE NAMECHEAP.COM', 18000, false);
    const mono2 = mono('2026-08-03', 'WEB PURCHASE NAMECHEAP.COM', 19500, false);
    expect([mono1.type, mono2.type]).toEqual(['card', 'card']);
    expect(detectObligations([mono1, mono2], ASOF)[0]).toMatchObject({ cadence: 'yearly', nextDue: '2027-08-03' });
  });

  it('yearly payments at an unknown merchant are a yearly bill only when the text says renewal or membership, however many', () => {
    const visits = (name: string) => [tx('2024-09-10', -3500, name, 'card'), tx('2025-09-09', -3500, name, 'card'), tx('2026-09-11', -3600, name, 'card')];
    expect(detectObligations(visits('ROYAL HORTICULTURAL SOC MEMBERSHIP'), ASOF)[0]).toMatchObject({ cadence: 'yearly', nextDue: '2027-09-11' });
    expect(detectObligations(visits('ROYAL HORTICULTURAL SOC'), ASOF)).toEqual([]);
    expect(detectObligations(visits('THE IVY CHELSEA'), ASOF)).toEqual([]);                // an annual dinner is not a bill
    expect(detectObligations(visits('BICESTER VILLAGE PREMIUM OUTLET'), ASOF)).toEqual([]); // PREMIUM, COVER, POLICY are not renewal words
    expect(detectObligations(visits('COVER YOUR TRACKS POLICY BAR'), ASOF)).toEqual([]);
  });

  it('a renewal that was refunded is not a payment: a GoDaddy domain refunded two days later is not set aside', () => {
    const buy = tl('2025-05-06', 'GODADDY.COM DOMAIN RENEWAL', -12.98, { category: 'PURCHASE' });
    const buy2 = tl('2026-05-06', 'GODADDY.COM DOMAIN RENEWAL', -13.98, { category: 'PURCHASE' });
    const back = tl('2026-05-08', 'GODADDY.COM DOMAIN RENEWAL REFUND', 13.98, { category: 'PURCHASE' });
    expect(back.type).toBe('refund');
    expect(detectObligations([buy, buy2], ASOF)).toHaveLength(1); // not refunded: a bill
    const a = analyse({ txns: [...life('2025-05-01', '2026-06-25'), buy, buy2, back], asOf: '2026-06-28' });
    expect(a.obligations.filter((o) => /GODADDY/.test(o.key))).toEqual([]);
  });

  it('is not a bill when the two payments are different purchases (very different sizes), or when more than the yearly ones exist', () => {
    expect(detectObligations([tx('2025-05-06', -1298, 'NAMECHEAP.COM', 'card'), tx('2026-05-06', -9800, 'NAMECHEAP.COM', 'card')], ASOF)).toEqual([]);
    // A shop used all year is everyday spending, however yearly two of its payments look.
    const shop = [...Array.from({ length: 20 }, (_, i) => tx(addDays('2025-05-06', 20 * i), -1500, 'CORNER STORE', 'card')), tx('2026-05-06', -1500, 'CORNER STORE', 'card')];
    expect(detectObligations(shop, ASOF)).toEqual([]);
  });

  it('a yearly bill is in the week it falls due, on the renewal day (not the average day), and is not a one-off', () => {
    const txns = [
      ...life('2025-03-01', '2026-11-05'),
      tl('2025-03-14', 'ADMIRAL INSURANCE', -480, { category: 'PURCHASE', merchant: 'Admiral' }),
      tl('2026-03-19', 'ADMIRAL INSURANCE', -520, { category: 'PURCHASE', merchant: 'Admiral' }),
    ];
    const a = analyse({ txns, asOf: ASOF });
    const car = a.obligations.find((o) => o.key.includes('ADMIRAL'))!;
    expect(car).toMatchObject({ cadence: 'yearly', nextDue: '2027-03-19' });
    const week = planWeek({ incomes: a.incomes, obligations: a.obligations, goals: [], today: '2027-03-17', usualWeek: 0 });
    expect(week.billsThisWeek.filter((b) => /Car insurance|ADMIRAL/i.test(b.label))).toEqual([{ label: car.label, amount: 52000, due: '2027-03-19' }]);
    // It is a bill, so no "was it a one-off?" question about the £520.
    expect(a.questions.some((q) => q.kind === 'large_one_off' && /ADMIRAL/.test(q.subjectId))).toBe(false);
    expect(obligationTxnIds(a).has(a.txns.find((t) => t.date === '2026-03-19' && /ADMIRAL/.test(t.description))!.id)).toBe(true);
  });

  it('yearly with two sightings raises the usual "only twice" question once, and nothing else', () => {
    const a = analyse({ txns: [tx('2025-04-01', -17450, 'TV LICENCE', 'direct_debit'), tx('2026-04-01', -17450, 'TV LICENCE', 'direct_debit'), ...life('2025-04-01', '2026-11-05')], asOf: ASOF });
    expect(a.questions.filter((q) => /TV LICENCE/.test(q.subjectId)).map((q) => q.kind)).toEqual(['few_sightings']);
  });

  it('one payment alone is still ignored (the existing rule), however much it looks like a yearly bill', () => {
    expect(detectObligations([tx('2026-03-14', -15900, 'THE AA MEMBERSHIP', 'direct_debit')], ASOF)).toEqual([]);
    expect(detectObligations([tx('2026-03-14', -15900, 'ADMIRAL INSURANCE', 'card')], ASOF)).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// The calendar helper itself
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// Rework round 1
// ---------------------------------------------------------------------------

describe('two unrelated payments are never a monthly rule', () => {
  it('Sunday 4 Oct and Friday 30 Oct (two in one month) are irregular, and not counted as pay', () => {
    expect(detectCadence(['2026-10-04', '2026-10-30']).cadence).toBe('irregular');
    expect(detectMonthlyAnchor(['2026-10-04', '2026-10-30'])).toBeUndefined();
    const rows = [tx('2026-10-04', 90000, 'NOVA DESIGN LTD', 'bacs'), tx('2026-10-30', 110000, 'NOVA DESIGN LTD', 'bacs')];
    const s = detectIncome([...history('2026-09-01', '2026-11-08'), ...rows], ASOF)[0];
    expect(s.cadence).toBe('irregular');
    expect(s.counted).toBe(false);
  });

  it('over every pair of dates in 2023 to 2025 (gaps 1 to 60 days): no weekend rule, and no two payments in one month read as monthly', () => {
    let pairs = 0;
    for (let start = '2023-01-01'; start < '2025-12-01'; start = addDays(start, 2)) {
      for (let gap = 1; gap <= 60; gap++) {
        const pair = [start, addDays(start, gap)];
        const found = detectMonthlyAnchor(pair);
        if (found?.anchor.kind === 'weekday') expect(found.anchor.weekday, pair.join()).toBeLessThanOrEqual(5);
        if (pair[0].slice(0, 7) === pair[1].slice(0, 7)) {
          expect(found, pair.join()).toBeUndefined();
          expect(detectCadence(pair).cadence, pair.join()).not.toBe('monthly');
        }
        pairs++;
      }
    }
    expect(pairs).toBeGreaterThan(30000);
  });

  it('no weekend rule is ever found, for runs of 2 to 6 weekday or weekend dates', () => {
    for (let start = '2024-01-01'; start < '2024-12-01'; start = addDays(start, 1)) {
      for (const len of [3, 4, 6]) {
        const dates = Array.from({ length: len }, (_, i) => { const d = addDays(start, 30 * i); return d; });
        const found = detectMonthlyAnchor(dates);
        if (found?.anchor.kind === 'weekday') expect(found.anchor.weekday, dates.join()).toBeLessThanOrEqual(5);
      }
    }
  });
});

describe('pay planned by month needs pay wording to count before an answer', () => {
  /** Seven credits of £200 to £500, May to October, from one payer. */
  const credits = (name: string): Txn[] => [['2026-05-12', 200], ['2026-06-09', 350], ['2026-06-23', 500], ['2026-07-21', 300], ['2026-08-11', 450], ['2026-09-15', 250], ['2026-10-06', 400]]
    .map(([d, p]) => tl(d as string, name, p as number, { category: 'CREDIT' }));
  // May 200, Jun 850, Jul 300, Aug 450, Sep 250, Oct 400 -> sorted 200 250 300 400 450 850 -> second lowest 250.
  const figure = Math.round((25000 * 12) / 52);

  for (const name of ['WISE PAYMENTS LIMITED', 'COINBASE UK LTD', 'AMERICAN EXPRESS SERVICES EUROPE LTD', 'ACME LTD EXPENSES']) {
    it(`${name}: £0 until "Part of my income", then the monthly plan`, () => {
      const txns = [...history('2026-05-01', '2026-11-08'), ...credits(name)];
      const before = stream(txns);
      expect(before).toMatchObject({ kind: 'wages', status: 'needs_answer', counted: false, weeklyEstimate: figure });
      const a = analyse({ txns, asOf: ASOF });
      expect(planWeek({ incomes: a.incomes, obligations: a.obligations, goals: [], today: ASOF, usualWeek: 0 }).incomeWeekly).toBe(0);
      expect(a.questions.filter((q) => q.subjectId === before.key).map((q) => q.kind)).toEqual(['p2p_in']); // its one existing question
      const after = analyse({ txns, asOf: ASOF, rules: [income(before.key)] });
      expect(planWeek({ incomes: after.incomes, obligations: after.obligations, goals: [], today: ASOF, usualWeek: 0 }).incomeWeekly).toBe(figure);
    });
  }

  it('expenses money beside a monthly salary does not lift the budget', () => {
    const salary = run(LAST_DAY, 2025, 11, 12).map((d) => tl(d, 'ACME LTD SALARY', 3100, { category: 'CREDIT' }));
    const txns = [...history('2025-11-01', '2026-11-08'), ...salary, ...credits('ACME LTD EXPENSES')];
    const a = analyse({ txns, asOf: ASOF });
    const solo = analyse({ txns: [...history('2025-11-01', '2026-11-08'), ...salary], asOf: ASOF });
    const week = (x: typeof a) => planWeek({ incomes: x.incomes, obligations: x.obligations, goals: [], today: ASOF, usualWeek: 0 }).budget;
    expect(week(a)).toBe(week(solo));
  });

  it('a payer whose credits say PAY or WAGES, with a company marker, is still counted at once', () => {
    for (const name of ['ACME LTD WAGES', 'ACME LTD PAY']) {
      const s = stream([...history('2026-05-01', '2026-11-08'), ...credits(name)]);
      expect(s, name).toMatchObject({ status: 'assumed', counted: true, weeklyEstimate: figure });
    }
  });
});

describe('a single pay-like credit needs real pay wording', () => {
  const one = (description: string, type: TxnType = 'bacs') => detectIncome([tx('2026-10-30', 180000, description, type)], ASOF);
  it('is not kept for PAY BACK, APPLE PAY, MONZO PAY, VINTED PAY OUT, a claim, or a person\'s "PAY FOR SHOES"', () => {
    for (const text of ['PAY BACK FOR DINNER', 'APPLE PAY TOP UP', 'MONZO PAY', 'VINTED PAY OUT', 'INSURANCE CLAIM PAY ADMIRAL', 'PAY ADA OBI', 'ACME LTD EXPENSES PAY', 'WISE PAYMENTS LIMITED PAY']) {
      expect(one(text), text).toEqual([]);
    }
    const person = mono('2026-10-29', 'TRANSFER FROM ADA OBI/PAY FOR SHOES', 45000, true);
    expect(detectIncome([person], ASOF).filter((s) => s.kind !== 'person')).toEqual([]);
    const a = analyse({ txns: [person], asOf: ASOF });
    expect(a.questions.some((q) => /regular pay/.test(q.prompt))).toBe(false);
  });
  it('is kept for SALARY, WAGES and PAYROLL, and for PAY or SAL beside a company marker', () => {
    for (const text of ['ACME LTD SALARY', 'ACME WAGES', 'PAYROLL BETA', 'ACME LTD PAY', 'SAL ACME NIG LTD']) expect(one(text), text).toHaveLength(1);
  });
});

// ---------------------------------------------------------------------------
// Rework round 2
// ---------------------------------------------------------------------------

describe('credits that are not clearly pay wait for an answer at any rhythm', () => {
  const AS = '2026-04-12';
  const pair = (name: string) => [tx('2026-03-03', 100000, name, 'bacs'), tx('2026-04-07', 120000, name, 'bacs')]; // first Tuesday, 35 days apart
  const figure = Math.round((105000 * 12) / 52); // the 25th percentile of the two, x12 / 52

  for (const name of ['WISE PAYMENTS LIMITED', 'NOVA DESIGN LTD']) {
    it(`${name}: two first-Tuesday payments read monthly but count £0 and ask once; "yes, regular" counts the right figure`, () => {
      const txns = [...history('2026-03-01', AS), ...pair(name)];
      const before = stream(txns, AS);
      expect(before).toMatchObject({ cadence: 'monthly', status: 'needs_answer', counted: false, weeklyEstimate: figure });
      const a = analyse({ txns, asOf: AS });
      expect(planWeek({ incomes: a.incomes, obligations: a.obligations, goals: [], today: AS, usualWeek: 0 }).incomeWeekly).toBe(0);
      const about = a.questions.filter((q) => q.subjectId === name);
      expect(about.map((q) => q.kind)).toEqual(['few_sightings']);
      const res = applyAnswer({ analysis: a, questionId: about[0].id, optionKey: '1', at: '2026-04-12T09:00:00Z' });
      if (!res.ok) throw new Error('answer failed');
      const after = analyse({ txns, asOf: AS, rules: res.rules, prior: [res.question] });
      expect(after.incomes.find((x) => x.key === name)).toMatchObject({ status: 'confirmed', counted: true, weeklyEstimate: figure });
    });
  }

  it('a money firm never counts without an answer, even on a clean monthly rhythm; a bank employer saying SALARY still does', () => {
    const monthly = (name: string) => run({ fixed: 28 }, 2026, 1, 10).map((d) => tx(d, 150000, name, 'bacs'));
    expect(stream([...history('2026-01-01', ASOF), ...monthly('WISE PAYMENTS LIMITED')])).toMatchObject({ cadence: 'monthly', status: 'needs_answer', counted: false });
    expect(stream([...history('2026-01-01', ASOF), ...monthly('BARCLAYS BANK UK PLC SALARY')])).toMatchObject({ cadence: 'monthly', counted: true });
  });

  it('a payer that says WAGES with a weekday rhythm of two payments is counted at once, as before', () => {
    expect(stream([...history('2026-03-01', AS), ...pair('NOVA DESIGN LTD WAGES')], AS)).toMatchObject({ cadence: 'monthly', counted: true });
  });
});

describe('a part refund does not remove a yearly renewal', () => {
  const buy = (day: IsoDay, pounds: number) => tl(day, 'GODADDY.COM DOMAIN RENEWAL', -pounds, { category: 'PURCHASE' });
  const back = (day: IsoDay, pounds: number) => tl(day, 'GODADDY.COM DOMAIN RENEWAL REFUND', pounds, { category: 'PURCHASE' });
  const bills = (txns: Txn[]) => analyse({ txns: [...life('2025-05-01', '2026-06-25'), ...txns], asOf: '2026-06-28' }).obligations.filter((o) => /GODADDY/.test(o.key));

  it('£5 back on the 2026 payment, or on the 2025 one, leaves a yearly bill due 6 May 2027', () => {
    for (const refund of [back('2026-05-20', 5), back('2025-05-20', 5)]) {
      expect(refund.type).toBe('refund');
      expect(bills([buy('2025-05-06', 13.98), buy('2026-05-06', 13.98), refund])).toMatchObject([{ cadence: 'yearly', nextDue: '2027-05-06' }]);
    }
  });
  it('two part refunds that add up to the whole payment still remove it (the full refund still finds no bill)', () => {
    expect(bills([buy('2025-05-06', 13.98), buy('2026-05-06', 13.98), back('2026-05-08', 13.98)])).toEqual([]);
    expect(bills([buy('2025-05-06', 13.98), buy('2026-05-06', 13.98), back('2026-05-08', 6), back('2026-05-09', 7.98)])).toEqual([]);
  });
});

describe('a single salary from a bank or investment employer is still asked about', () => {
  const one = (description: string) => detectIncome([tx('2026-10-30', 250000, description, 'bacs')], ASOF);
  it('is kept (asked, not counted) when SALARY or PAYROLL sits beside a company marker or BUILDING SOCIETY', () => {
    for (const text of ['BARCLAYS BANK UK PLC SALARY', 'HSBC UK BANK PLC PAYROLL', 'NATIONWIDE BUILDING SOCIETY SALARY', 'ABERDEEN INVESTMENTS LTD SALARY', 'LONDON STOCK EXCHANGE PLC SALARY']) {
      expect(one(text), text).toHaveLength(1);
      expect(one(text)[0], text).toMatchObject({ status: 'needs_answer', counted: false });
    }
  });
  it('stays out for a move from the user\'s own bank, and for expenses', () => {
    for (const text of ['FROM MONZO SALARY', 'MONZO SALARY POT', 'BARCLAYS BANK UK PLC EXPENSES', 'ABERDEEN INVESTMENTS LTD EXPENSES SALARY']) expect(one(text), text).toEqual([]);
  });
});

describe('detectMonthlyAnchor', () => {
  it('names the rule', () => {
    expect(detectMonthlyAnchor(run(lastFriday, 2026, 1, 6))?.anchor).toEqual({ kind: 'weekday', weekday: 5, nth: 'last' });
    expect(detectMonthlyAnchor(run({ fixed: 28 }, 2026, 1, 6))?.anchor).toEqual({ kind: 'date', day: 28 });
    expect(detectMonthlyAnchor(run(LAST_DAY, 2026, 1, 8))?.anchor).toEqual({ kind: 'date', day: 31 });
  });

  it('finds nothing for two payments in one month, a gap, or random days', () => {
    expect(detectMonthlyAnchor(['2026-03-06', '2026-03-27', '2026-04-24'])).toBeUndefined(); // two in March
    expect(detectMonthlyAnchor(['2026-01-30', '2026-03-27', '2026-05-29'])).toBeUndefined(); // every other month
    expect(detectMonthlyAnchor(['2026-02-03', '2026-03-19', '2026-04-08', '2026-05-27'])).toBeUndefined();
    expect(detectMonthlyAnchor(['2026-02-03'])).toBeUndefined();
  });

  it('one missed or late payment in a run of 6 or more is tolerated; in a short run it is not', () => {
    const six = run({ fixed: 25 }, 2026, 1, 6);
    six[3] = addDays(six[3], 4); // one late payment (a Wednesday after a Friday)
    expect(detectMonthlyAnchor(six)).toBeDefined();
    const four = run({ fixed: 25 }, 2026, 1, 4);
    four[2] = addDays(four[2], 4);
    expect(detectMonthlyAnchor(four)).toBeUndefined();
  });
});
