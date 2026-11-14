// Sam, 26, salaried. PLAN.md section 1.1.
import type { IsoDay, Persona } from '../../types';
import { addDays, daysInMonth } from '../../clock';
import {
  amazon, definePersona, eats, latestMonthlyOnOrBefore, lit, monthIndex, onDayOfMonth, rngFor, uberTrip,
  type Draft, type DayCtx, type EverydayCategory,
} from '../generate';


// Ported from utils/payCycle.ts @ 33eef132
/** UK payroll convention: a payday landing on a weekend is paid on the
 *  preceding Friday. Weekends only (getDay 0/6): no bank holidays here. */
function moveToPreviousWorkingDay(date: Date): Date {
  const result = new Date(date);
  while (result.getDay() === 0 || result.getDay() === 6) {
    result.setDate(result.getDate() - 1);
  }
  return result;
}

/** Last working day (Mon-Fri) of the month, as an IsoDay. */
function lastWorkingDayOfMonth(year: number, month: number): IsoDay {
  const last = new Date(year, month - 1, daysInMonth(year, month));
  const p = moveToPreviousWorkingDay(last);
  return `${p.getFullYear()}-${String(p.getMonth() + 1).padStart(2, '0')}-${String(p.getDate()).padStart(2, '0')}`;
}

const NETFLIX_OLD = -1099;
const NETFLIX_NEW = -1299; // +18%: the amount_changed question

/** J SMITH pays Sam back in 9 of every 12 months; months with monthIndex % 4 === 3 are skipped (the
 * most recent two months before 9 Nov 2026 both pay, so the stream is live). */
function jSmithPays(seed: number, day: IsoDay): boolean {
  if (monthIndex(day) % 4 === 3) return false;
  const dom = 9 + Math.floor(rngFor(seed, `jsmith-day|${monthIndex(day)}`)() * 3); // 9th, 10th or 11th
  return onDayOfMonth(day, dom);
}

function recurring(ctx: DayCtx): Draft[] {
  const out: Draft[] = [];
  if (ctx.day === lastWorkingDayOfMonth(ctx.y, ctx.m)) {
    out.push({ amount: 214000, description: 'ACME LTD SALARY', type: 'bacs', counterparty: 'ACME LTD' });
  }
  if (ctx.d === 1) {
    out.push({ amount: -85000, description: 'LANDLORD LTD RENT', type: 'standing_order', counterparty: 'LANDLORD LTD' });
    out.push({ amount: -11800, description: 'LBH COUNCIL TAX', type: 'direct_debit' });
  }
  if (ctx.d === 3) out.push({ amount: -2499, description: 'PUREGYM LTD', type: 'direct_debit' });
  if (ctx.d === 5) out.push({ amount: -1099, description: 'APPLE.COM/BILL', type: 'card', counterparty: 'Apple Music' });
  if (jSmithPays(ctx.seed, ctx.day)) {
    out.push({ amount: 20000, description: 'J SMITH', type: 'faster_payment', counterparty: 'J SMITH' });
  }
  if (ctx.d === 15) out.push({ amount: -1800, description: 'THREE MOBILE', type: 'direct_debit' });
  if (ctx.d === 20) {
    // The most recent 4 Netflix payments before the anchor are at the new price.
    const last = latestMonthlyOnOrBefore(20, addDays(ctx.anchor, -1));
    const back = monthIndex(last) - monthIndex(ctx.day);
    out.push({ amount: back < 4 ? NETFLIX_NEW : NETFLIX_OLD, description: 'NETFLIX.COM', type: 'card' });
  }
  return out;
}

const categories: EverydayCategory[] = [
  {
    category: 'Food', weekly: 4800, items: [
      { description: lit('TESCO STORES 3317'), weight: 3, min: 450, max: 3400 },
      { description: lit('SAINSBURYS S/MKTS'), weight: 1.2, min: 500, max: 2600 },
      { description: lit('LIDL GB LONDON'), weight: 1, min: 600, max: 2200 },
      { description: lit('PRET A MANGER'), weight: 2.5, min: 380, max: 950 },
      { description: lit('GREGGS PLC'), weight: 1.5, min: 250, max: 640 },
      { description: lit('COSTA COFFEE'), weight: 1.2, min: 290, max: 540 },
      { description: lit('NANDOS'), weight: 0.6, min: 1400, max: 2600 },
      { description: lit('MCDONALDS'), weight: 0.6, min: 450, max: 950 },
      { description: eats(), weight: 1, min: 1500, max: 3300 },
    ],
  },
  {
    category: 'Transport', weekly: 4200, items: [
      { description: lit('TFL TRAVEL CH'), weight: 8, min: 280, max: 780 },
      { description: lit('TRAINLINE.COM'), weight: 0.7, min: 1800, max: 4500 },
      { description: uberTrip(), weight: 1.3, min: 800, max: 1900 },
    ],
  },
  {
    category: 'Shopping', weekly: 2800, items: [
      { description: amazon(), weight: 4, min: 600, max: 3500 },
      { description: lit('PRIMARK'), weight: 1, min: 1200, max: 3500 },
      { description: lit('ARGOS'), weight: 0.6, min: 1500, max: 4500 },
      { description: lit('ASOS.COM'), weight: 1, min: 2000, max: 4500 },
    ],
  },
  {
    category: 'Entertainment', weekly: 1700, items: [
      { description: lit('ODEON CINEMAS'), weight: 1, min: 1000, max: 1500 },
      { description: lit('STEAM GAMES'), weight: 1, min: 499, max: 2999 },
      { description: lit('WETHERSPOON'), weight: 3, min: 700, max: 2800 },
    ],
  },
  {
    category: 'Health', weekly: 800, items: [
      { description: lit('BOOTS'), weight: 2, min: 300, max: 1400 },
      { description: lit('SUPERDRUG'), weight: 1, min: 300, max: 1100 },
    ],
  },
  {
    category: 'Other', weekly: 1000, items: [
      { description: lit('CASH WITHDRAWAL'), weight: 1, min: 1000, max: 4000, roundTo: 1000, type: 'atm' },
    ],
  },
];

export const sam: Persona = definePersona({
  id: 'sam',
  name: 'Sam',
  age: 26,
  blurb: 'Salaried, pays rent',
  seed: 1101,
  everyday: [
    { description: 'PRET A MANGER', category: 'Food', amount: -650 },
    { description: 'GREGGS PLC', category: 'Food', amount: -380 },
    { description: 'TESCO STORES 3317', category: 'Food', amount: -1850 },
    { description: 'COSTA COFFEE', category: 'Food', amount: -340 },
    { description: 'UBER *EATS 8H2K', category: 'Food', amount: -2200 },
    { description: 'TFL TRAVEL CH', category: 'Transport', amount: -580 },
    { description: 'UBER *TRIP 3K9F', category: 'Transport', amount: -1400 },
    { description: 'AMAZON.CO.UK*2H7', category: 'Shopping', amount: -1999 },
    { description: 'WETHERSPOON', category: 'Entertainment', amount: -1450 },
    { description: 'BOOTS', category: 'Health', amount: -650 },
  ],
  expected: {
    incomes: [
      { keyIncludes: 'ACME', cadence: 'monthly', pattern: 'fixed', kind: 'salary', counted: true },
      { keyIncludes: 'J SMITH', cadence: 'monthly', pattern: 'fixed', kind: 'person', counted: false },
    ],
    obligations: [
      { keyIncludes: 'LANDLORD', cadence: 'monthly', kind: 'housing', amount: 85000 },
      { keyIncludes: 'COUNCIL TAX', cadence: 'monthly', kind: 'bill', amount: 11800 },
      { keyIncludes: 'PUREGYM', cadence: 'monthly', kind: 'subscription', amount: 2499 },
      { keyIncludes: 'THREE', cadence: 'monthly', kind: 'bill', amount: 1800 },
      { keyIncludes: 'APPLE', cadence: 'monthly', kind: 'subscription', amount: 1099 },
      { keyIncludes: 'NETFLIX', cadence: 'monthly', kind: 'subscription', amount: 1299 },
    ],
    questionKinds: ['p2p_in', 'amount_changed'],
    answers: [
      { kind: 'p2p_in', subjectIncludes: 'J SMITH', optionKey: '2', note: 'J SMITH is paying me back' },
      { kind: 'amount_changed', subjectIncludes: 'NETFLIX', optionKey: '1', note: 'Netflix price went up' },
    ],
    welcome: { incomeWeekly: 49385, obligationsWeekly: 23884, budget: 23000 },
  },
}, {
  recurring,
  anchored: () => [],
  categories,
  anchoredDescriptions: ['NETFLIX.COM'],
});
