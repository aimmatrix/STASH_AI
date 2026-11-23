// Production readiness build (23 Nov 2026), Builder B: the numbers (reviews/04-numbers.md R4-2, R4-5, R4-6, R4-12).
import { describe, expect, it } from 'vitest';
import { detectIncome } from '../src/engine/income';
import { detectCadence, detectSemiMonthly, lastWorkingDayOfMonth, moveToPreviousWorkingDay } from '../src/engine/cadence';
import { goalReviewsBefore, proposeGoal, weeksUntil } from '../src/engine/goals';
import { goalPace, nextPayOf } from '../src/brain/openChat';
import { addDays } from '../src/clock';
import { createStore } from '../src/store/store';
import { createClock, londonAt } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { signUp } from './support/signUp';
import { fireDue } from '../src/scheduler/scheduler';
import type { Deps, Goal, IncomeStream, IsoDay, Obligation, Snapshot, Txn } from '../src/types';

let n = 0;
const pay = (date: IsoDay, amount = 200000, description = 'ACME INC PAYROLL SALARY'): Txn => ({ id: `p${++n}`, date, amount, description, type: 'bacs' });
const pad = (x: number) => String(x).padStart(2, '0');
/** The months Jun to Nov 2026, each as [year, month]. */
const MONTHS: [number, number][] = [[2026, 6], [2026, 7], [2026, 8], [2026, 9], [2026, 10], [2026, 11]];

describe('R4-2: pay twice a month is its own cadence (24 a year), real fortnightly pay is still fortnightly', () => {
  it('the 1st and the 15th (weekends paid the Friday before), six months: semi_monthly, x24, next pay on the next date', () => {
    const dates = MONTHS.flatMap(([y, m]) => [1, 15].map((d) => moveToPreviousWorkingDay(`${y}-${pad(m)}-${pad(d)}` as IsoDay)))
      .filter((d) => d <= '2026-11-16');
    const s = detectIncome(dates.map((d) => pay(d)), '2026-11-23').find((x) => x.key.includes('ACME'))!;
    expect(s.cadence).toBe('semi_monthly');
    expect(s.daysOfMonth).toEqual([1, 15]);
    expect(s.weeklyEstimate).toBe(Math.round((200000 * 24) / 52)); // £923, not £1,000
    expect(s.nextExpected).toBe('2026-12-01'); // a Tuesday; never last + 14 (the 29th)
    expect(s.counted).toBe(true);
  });

  it('the 15th and the last working day, six months: semi_monthly with the last day as 31', () => {
    const dates = MONTHS.flatMap(([y, m]) => [moveToPreviousWorkingDay(`${y}-${pad(m)}-15` as IsoDay), lastWorkingDayOfMonth(`${y}-${pad(m)}-01` as IsoDay)])
      .filter((d) => d <= '2026-11-16');
    const s = detectIncome(dates.map((d) => pay(d, 150000, 'GLOBEX LLC PAYROLL')), '2026-11-17').find((x) => x.key.includes('GLOBEX'))!;
    expect(s.cadence).toBe('semi_monthly');
    expect(s.daysOfMonth).toEqual([15, 31]);
    expect(s.nextExpected).toBe('2026-11-30'); // the last working day of November (a Monday)
    expect(s.weeklyEstimate).toBe(Math.round((150000 * 24) / 52));
  });

  it('real fortnightly pay (every 14 days, drifting through the month), six months: still fortnightly, x26', () => {
    const dates = Array.from({ length: 13 }, (_, i) => addDays('2026-06-05', 14 * i));
    expect(detectSemiMonthly(dates)).toBeUndefined();
    const s = detectIncome(dates.map((d) => pay(d, 100000, 'INITECH LTD SALARY')), '2026-11-23').find((x) => x.key.includes('INITECH'))!;
    expect(s.cadence).toBe('fortnightly');
    expect(s.weeklyEstimate).toBe(50000);
    expect(s.nextExpected).toBe(addDays(dates.at(-1)!, 14));
  });

  it('fortnightly starting on the 1st (two pays in most months) is still fortnightly', () => {
    const dates = Array.from({ length: 13 }, (_, i) => addDays('2026-06-01', 14 * i));
    expect(detectCadence(dates, { semiMonthly: true }).cadence).toBe('fortnightly');
  });

  it('bills never read as twice a month (only income asks for it)', () => {
    const dates = MONTHS.flatMap(([y, m]) => [`${y}-${pad(m)}-01`, `${y}-${pad(m)}-15`] as IsoDay[]);
    expect(detectCadence(dates).cadence).not.toBe('semi_monthly');
    expect(detectCadence(dates, { semiMonthly: true }).cadence).toBe('semi_monthly');
  });
});

describe('R4-5: one week count for a goal (the Sunday reviews before its date)', () => {
  const income = (weeklyEstimate: number): IncomeStream => ({
    id: 'inc', key: 'ACME', label: 'Salary', kind: 'salary', cadence: 'monthly', pattern: 'fixed',
    typicalAmount: weeklyEstimate * 4, weeklyEstimate, txnIds: [], confidence: 0.95, status: 'confirmed', counted: true, reasons: [],
  });
  const ob = (weeklyEquivalent: number): Obligation => ({
    id: 'o', key: 'RENT', label: 'Rent', kind: 'housing', category: 'Housing', cadence: 'monthly', amount: weeklyEquivalent * 4,
    weeklyEquivalent, txnIds: [], confidence: 0.95, status: 'confirmed', counted: true, reasons: [],
  });

  it('"£600 by 23 Dec" asked on Mon 30 Nov: three Sunday reviews, £200 a week, and on track the next day', () => {
    expect(goalReviewsBefore('2026-11-30', '2026-12-23')).toBe(3); // 6, 13, 20 Dec
    const p = proposeGoal({ name: 'Laptop', target: 60000, targetDate: '2026-12-23', today: '2026-11-30', incomes: [income(100000)], obligations: [ob(20000)], goals: [], usualWeek: 30000 });
    expect(p.weeks).toBe(3);
    expect(p.weeklyContribution).toBe(20000);
    const goal = { target: 60000, saved: 0, weeklyContribution: p.weeklyContribution, targetDate: '2026-12-23' as IsoDay };
    const pace = goalPace(goal, '2026-12-01')!;
    expect(pace.onTrack).toBe(true);
    expect(pace.projected).toBe(60000);
  });

  it('a date on a Sunday does not count that Sunday; a past date is 0 (and the proposal spreads over at least 1)', () => {
    expect(goalReviewsBefore('2026-11-23', '2026-12-06')).toBe(1); // only 29 Nov
    expect(goalReviewsBefore('2026-11-29', '2026-12-06')).toBe(1); // that Sunday itself
    expect(goalReviewsBefore('2026-11-23', '2026-11-20')).toBe(0);
    expect(weeksUntil('2026-11-23', '2026-11-24')).toBe(1);
  });
});

describe('R4-6: "when do I get paid" names their pay, not a flatmate\'s transfer', () => {
  const stream = (o: Partial<IncomeStream>): IncomeStream => ({
    id: o.key ?? 'x', key: 'X', label: 'X', kind: 'salary', cadence: 'monthly', pattern: 'fixed', typicalAmount: 200000, weeklyEstimate: 46000,
    txnIds: [], confidence: 0.9, status: 'assumed', counted: true, reasons: [], ...o,
  });
  it('the counted salary on the 28th beats a person (not counted) due sooner, on the 25th', () => {
    const snap = { today: '2026-11-23', analysis: { incomes: [
      stream({ key: 'J SMITH', label: 'J Smith', kind: 'person', status: 'needs_answer', counted: false, typicalAmount: 40000, nextExpected: '2026-11-25' }),
      stream({ key: 'GIGS', label: 'Gig payouts', kind: 'gig', status: 'needs_answer', counted: false, typicalAmount: 3000, nextExpected: '2026-11-24' }),
      stream({ key: 'ACME', label: 'Salary from ACME', nextExpected: '2026-11-28' }),
    ] } } as unknown as Snapshot;
    expect(nextPayOf(snap)).toEqual({ label: 'Salary from ACME', on: '2026-11-28', amount: 200000 });
  });
  it('with no counted pay, the soonest money in is still named', () => {
    const snap = { today: '2026-11-23', analysis: { incomes: [
      stream({ key: 'J SMITH', label: 'J Smith', kind: 'person', status: 'needs_answer', counted: false, typicalAmount: 40000, nextExpected: '2026-12-03' }),
    ] } } as unknown as Snapshot;
    expect(nextPayOf(snap)?.label).toBe('J Smith');
  });
});

describe('R4-12: the Sunday top-up never takes a goal past its target', () => {
  it('£980 of £1,000 at £50 a week: saved £1,000 and done', async () => {
    const store = createStore();
    const clock = createClock('2026-11-09T09:00:00Z');
    const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock) };
    const { userId } = await signUp(deps, { name: 'Sam', phone: '+447700900123', personaId: 'sam', consent: true });
    const s = store.require(userId);
    for (const q of s.questions) q.status = 'answered';
    s.goals = [{ id: 'g', name: 'Italy', target: 100000, saved: 98000, weeklyContribution: 5000, status: 'active', createdAt: '2026-11-01T00:00:00Z' } as Goal];
    store.put(s);
    await fireDue(deps, userId, londonAt('2026-11-15', '18:00'));
    const g = store.require(userId).goals[0];
    expect(g.saved).toBe(100000);
    expect(g.status).toBe('done');
  });
});
