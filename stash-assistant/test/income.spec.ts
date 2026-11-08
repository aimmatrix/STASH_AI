import { describe, expect, it } from 'vitest';
import { detectIncome } from '../src/engine/income';
import { addMonthsClamped, lastWorkingDayOfMonth } from '../src/engine/cadence';
import { addDays } from '../src/clock';
import type { AnswerRule, IsoDay, Txn, TxnType } from '../src/types';

const ASOF = '2026-11-09'; // a Monday

let n = 0;
const tx = (date: IsoDay, amount: number, description: string, type: TxnType, counterparty?: string): Txn => ({
  id: `i${++n}`, date, amount, description, type, counterparty,
});
const every = (start: IsoDay, step: number, count: number) => Array.from({ length: count }, (_, i) => addDays(start, step * i));
const find = (streams: ReturnType<typeof detectIncome>, includes: string) => streams.find((s) => s.key.includes(includes));

/** 12 monthly salaries on the last working day, the last one on 30 Oct 2026. */
function salary(amount = 214000, description = 'ACME LTD SALARY'): Txn[] {
  return Array.from({ length: 12 }, (_, i) =>
    tx(lastWorkingDayOfMonth(addMonthsClamped('2025-11-15', i)), amount, description, 'bacs'));
}

describe('salary', () => {
  it('monthly fixed salary is counted with the 8.1 weekly estimate', () => {
    const s = find(detectIncome(salary(), ASOF), 'ACME')!;
    expect(s).toMatchObject({
      id: 'inc_acme_ltd', key: 'ACME LTD', kind: 'salary', cadence: 'monthly', pattern: 'fixed',
      typicalAmount: 214000, weeklyEstimate: 49385, status: 'assumed', counted: true,
    });
    expect(s.confidence).toBe(1);
    expect(s.label).toBe('Salary from ACME LTD');
    expect(s.txnIds).toHaveLength(12);
    expect(s.nextExpected).toBe('2026-11-30');
    expect(s.reasons.join(' ')).toMatch(/last working day/i);
  });

  it('four-weekly salary is four_weekly, 13 a year', () => {
    const txns = every('2025-11-14', 28, 13).map((d) => tx(d, 305000, 'NORTHWIND PLC SALARY', 'bacs'));
    const s = find(detectIncome(txns, ASOF), 'NORTHWIND')!;
    expect(s).toMatchObject({ kind: 'salary', cadence: 'four_weekly', pattern: 'fixed', weeklyEstimate: 76250, counted: true });
    expect(s.nextExpected).toBe('2026-11-13'); // 16 Oct + 28
  });

  it('an employer on bacs with a fixed monthly amount and no SALARY word is still salary', () => {
    const pay = Array.from({ length: 10 }, (_, i) => tx(addMonthsClamped('2026-01-25', i), 150000, 'ZETA LTD', 'bacs'));
    expect(find(detectIncome(pay, ASOF), 'ZETA')!.kind).toBe('salary');
  });

  it('a salary that has stopped is asked about, not counted', () => {
    const old = salary().slice(0, 8); // last payment 2026-06-30
    const s = find(detectIncome(old, ASOF), 'ACME')!;
    expect(s.status).toBe('needs_answer');
    expect(s.counted).toBe(false);
    expect(s.reasons.join(' ')).toContain('stopped');
    expect(s.nextExpected).toBeUndefined();
  });
});

describe('wages: variable pay', () => {
  it('fortnightly variable café pay uses the 25th percentile', () => {
    const amounts = [14000, 26000, 18000, 22000];
    const dates = every('2025-12-05', 14, 24); // last 2026-10-23
    const txns = dates.map((d, i) => tx(d, amounts[i % 4], 'BEAN THERE CAFE LTD', 'bacs'));
    const s = find(detectIncome(txns, ASOF), 'BEAN THERE')!;
    expect(s).toMatchObject({ kind: 'wages', cadence: 'fortnightly', pattern: 'variable', status: 'assumed', counted: true });
    expect(s.typicalAmount).toBe(20000);
    // P25 of six each of 14k/18k/22k/26k = 17,000; fortnightly = 26 a year
    expect(s.weeklyEstimate).toBe(8500);
    expect(s.confidence).toBeGreaterThanOrEqual(0.8);
  });
});

describe('gig income', () => {
  const gigTxns = (description: string, amounts: [number, number]) =>
    every('2026-05-22', 7, 24).map((d, i) => tx(d, amounts[i % 2], description, 'bacs', description));

  it('irregular gig pay is counted at the conservative estimate', () => {
    const s = find(detectIncome(gigTxns('ROOFOODS LTD', [10000, 30000]), ASOF), 'ROOFOODS')!;
    expect(s).toMatchObject({ kind: 'gig', cadence: 'weekly', pattern: 'irregular', status: 'assumed', counted: true });
    // median of the last 12 weekly totals (6 x 10k, 6 x 30k) = 20,000, times 0.9
    expect(s.weeklyEstimate).toBe(18000);
    expect(s.label).toBe('Deliveroo');
  });

  it('a gig payer below 0.8 confidence is still counted (otherwise a gig worker gets 0)', () => {
    // payouts 3 then 9 days apart: median 6 days is "weekly" but only half the gaps fit the band
    const dates = Array.from({ length: 24 }, (_, i) => addDays('2026-06-17', 12 * Math.floor(i / 2) + (i % 2 ? 3 : 0)));
    const txns = dates.map((d, i) => tx(d, i % 2 ? 30000 : 10000, 'UBER BV', 'bacs', 'UBER BV'));
    const s = find(detectIncome(txns, ASOF), 'UBER BV')!;
    expect(s.confidence).toBeLessThan(0.8);
    expect(s).toMatchObject({ kind: 'gig', pattern: 'irregular', status: 'assumed', counted: true });
    expect(s.reasons.join(' ')).toMatch(/low end/);
  });

  it('zero weeks pull the irregular estimate down', () => {
    // paid in only 3 of the last 12 weeks -> median weekly total is 0
    const dates = [...every('2026-03-06', 7, 10), '2026-09-18', '2026-10-09', '2026-10-30'];
    const txns = dates.map((d, i) => tx(d, i % 2 ? 30000 : 10000, 'UBER BV', 'bacs', 'UBER BV'));
    const s = find(detectIncome(txns, ASOF), 'UBER BV')!;
    expect(s.kind).toBe('gig');
    expect(s.counted).toBe(true);
    expect(s.weeklyEstimate).toBe(0);
  });
});

describe('student loan', () => {
  const slc = [tx('2026-01-12', 100000, 'SLC STUDENT FINANCE', 'bacs'), tx('2026-04-06', 100000, 'SLC STUDENT FINANCE', 'bacs'), tx('2026-09-14', 100000, 'SLC STUDENT FINANCE', 'bacs')];

  it('is termly, counted, spread over the weeks until the next payment', () => {
    const s = find(detectIncome(slc, ASOF), 'SLC')!;
    expect(s).toMatchObject({ kind: 'student_loan', cadence: 'termly', status: 'assumed', counted: true, label: 'Student loan' });
    expect(s.nextExpected).toBe('2027-01-12');
    // 14 Sep -> 12 Jan is 120 days = 17 weeks
    expect(s.weeklyEstimate).toBe(Math.round(100000 / 17));
  });
});

describe('people', () => {
  it('family on a regular standing order is an allowance: counted, not capped at 0.6', () => {
    const txns = every('2026-06-05', 7, 22).map((d) => tx(d, 5000, 'MUM', 'standing_order', 'MUM'));
    const s = find(detectIncome(txns, ASOF), 'MUM')!;
    expect(s).toMatchObject({ kind: 'allowance', cadence: 'weekly', pattern: 'fixed', weeklyEstimate: 5000, status: 'assumed', counted: true });
    expect(s.confidence).toBeGreaterThan(0.6);
  });

  it('other people are never counted until answered, and capped at 0.6', () => {
    const txns = Array.from({ length: 9 }, (_, i) => tx(addMonthsClamped('2026-02-11', i), 20000, 'J SMITH', 'faster_payment', 'J SMITH'));
    const s = find(detectIncome(txns, ASOF), 'J SMITH')!;
    expect(s).toMatchObject({ kind: 'person', cadence: 'monthly', pattern: 'fixed', status: 'needs_answer', counted: false });
    expect(s.confidence).toBeLessThanOrEqual(0.6);
    expect(s.weeklyEstimate).toBeGreaterThan(0); // so the question knows its impact
  });

  it('two payments from a person still make a stream, with no cycle assumed', () => {
    const txns = [tx('2026-06-12', 30000, 'K AHMED', 'faster_payment', 'K AHMED'), tx('2026-09-10', 30000, 'K AHMED', 'faster_payment', 'K AHMED')];
    const s = find(detectIncome(txns, ASOF), 'K AHMED')!;
    expect(s).toMatchObject({ kind: 'person', cadence: 'irregular', pattern: 'irregular', counted: false, status: 'needs_answer' });
  });

  it('a single payment from a person is kept so it can be asked about; a single company credit is not', () => {
    const txns = [
      tx('2026-10-01', 15000, 'R JONES', 'faster_payment'),
      tx('2026-10-02', 99900, 'RANDOM CO LTD', 'bacs'),
    ];
    const out = detectIncome(txns, ASOF);
    expect(find(out, 'R JONES')).toBeDefined();
    expect(find(out, 'RANDOM')).toBeUndefined();
  });
});

describe('exclusions', () => {
  it('own transfers, refunds and card credits are not income', () => {
    const txns = [
      ...Array.from({ length: 4 }, (_, i) => tx(addMonthsClamped('2026-07-05', i), 50000, 'FROM SAVINGS', 'transfer_own')),
      ...Array.from({ length: 4 }, (_, i) => tx(addMonthsClamped('2026-07-06', i), 4500, 'ASOS.COM', 'refund')),
      ...Array.from({ length: 4 }, (_, i) => tx(addMonthsClamped('2026-07-07', i), 4500, 'ARGOS', 'card')),
    ];
    expect(detectIncome(txns, ASOF)).toEqual([]);
  });

  it('debits are ignored', () => {
    expect(detectIncome(Array.from({ length: 6 }, (_, i) => tx(addMonthsClamped('2026-05-05', i), -5000, 'J SMITH', 'faster_payment')), ASOF)).toEqual([]);
  });
});

describe('answer rules', () => {
  const smith = Array.from({ length: 9 }, (_, i) => tx(addMonthsClamped('2026-02-11', i), 20000, 'J SMITH', 'faster_payment', 'J SMITH'));

  it('meaning income confirms and counts, with an optional weekly override', () => {
    const rules: AnswerRule[] = [{ key: 'J SMITH', meaning: 'income', weeklyEstimate: 3000 }];
    const s = find(detectIncome(smith, ASOF, rules), 'J SMITH')!;
    expect(s).toMatchObject({ status: 'confirmed', counted: true, weeklyEstimate: 3000 });
  });

  it.each(['payback', 'gift', 'ignore', 'one_off'] as const)('meaning %s excludes it', (meaning) => {
    const s = find(detectIncome(smith, ASOF, [{ key: 'J SMITH', meaning }]), 'J SMITH')!;
    expect(s).toMatchObject({ status: 'excluded', counted: false });
  });

  it('rule keys match case-insensitively', () => {
    const s = find(detectIncome(smith, ASOF, [{ key: 'j smith', meaning: 'income' }]), 'J SMITH')!;
    expect(s.status).toBe('confirmed');
  });
});

describe('ids and ordering', () => {
  it('ids are stable across runs and counted streams come first', () => {
    const txns = [...salary(), ...Array.from({ length: 9 }, (_, i) => tx(addMonthsClamped('2026-02-11', i), 20000, 'J SMITH', 'faster_payment'))];
    const a = detectIncome(txns, ASOF);
    const b = detectIncome([...txns].reverse(), ASOF);
    expect(a.map((s) => s.id)).toEqual(['inc_acme_ltd', 'inc_j_smith']);
    expect(b.map((s) => s.id)).toEqual(a.map((s) => s.id));
    expect(a[0].counted).toBe(true);
  });
});
