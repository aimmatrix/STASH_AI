// Alex, 34, mixed: four-weekly salary, mortgage, a few oddities. PLAN.md section 1.1.
import type { Persona } from '../../types';
import { addDays, diffDays } from '../../clock';
import {
  amazon, definePersona, eats, everyNDays, latestMonthlyOnOrBefore, lit, onDayOfMonth, shell, uberTrip,
  type Draft, type DayCtx, type EverydayCategory,
} from '../generate';

/** Fixed Friday the four-weekly salary is counted from (2026-10-30 is a Friday). */
const SALARY_ANCHOR = '2026-10-30';

function recurring(ctx: DayCtx): Draft[] {
  const out: Draft[] = [];
  const { day } = ctx;
  if (everyNDays(day, SALARY_ANCHOR, 28)) {
    out.push({ amount: 305000, description: 'NORTHWIND PLC SALARY', type: 'bacs', counterparty: 'NORTHWIND PLC' });
  }
  if (onDayOfMonth(day, 1)) out.push({ amount: -112000, description: 'NATIONWIDE MORTGAGE', type: 'direct_debit' });
  if (onDayOfMonth(day, 2)) out.push({ amount: -65000, description: 'R JONES', type: 'standing_order', counterparty: 'R JONES' });
  if (onDayOfMonth(day, 9)) out.push({ amount: -3200, description: 'VIRGIN MEDIA', type: 'direct_debit' });
  if (onDayOfMonth(day, 14)) out.push({ amount: -11000, description: 'OCTOPUS ENERGY', type: 'direct_debit' });
  return out;
}

/**
 * Anchored to endDay (ctx.anchor):
 * - THE AA MEMBERSHIP: once, 150 days before (a yearly bill with one sighting).
 * - CURRYS ONLINE: once, 42 days before (a large one-off).
 * - DISNEY PLUS: £7.99 on the 11th of each month until the latest 11th that is at least
 *   60 days before the anchor, so the last payment is 60 to 90 days before it.
 */
function anchored(ctx: DayCtx): Draft[] {
  const out: Draft[] = [];
  const since = diffDays(ctx.anchor, ctx.day);
  if (since === -150) out.push({ amount: -15900, description: 'THE AA MEMBERSHIP', type: 'card' });
  if (since === -42) out.push({ amount: -90000, description: 'CURRYS ONLINE', type: 'card' });
  if (onDayOfMonth(ctx.day, 11) && ctx.day <= latestMonthlyOnOrBefore(11, addDays(ctx.anchor, -60))) {
    out.push({ amount: -799, description: 'DISNEY PLUS', type: 'card' });
  }
  return out;
}

const categories: EverydayCategory[] = [
  {
    category: 'Food', weekly: 10500, items: [
      { description: lit('TESCO STORES 3317'), weight: 3, min: 800, max: 6500 },
      { description: lit('SAINSBURYS S/MKTS'), weight: 2, min: 800, max: 5500 },
      { description: lit('PRET A MANGER'), weight: 2.5, min: 450, max: 1200 },
      { description: lit('NANDOS'), weight: 1.2, min: 1800, max: 4200 },
      { description: lit('COSTA COFFEE'), weight: 1.2, min: 320, max: 620 },
      { description: eats(), weight: 1.5, min: 1800, max: 4800 },
      { description: lit('MCDONALDS'), weight: 0.3, min: 500, max: 1100 },
    ],
  },
  {
    category: 'Transport', weekly: 5500, items: [
      { description: lit('TRAINLINE.COM'), weight: 1, min: 2500, max: 9500 },
      { description: shell(), weight: 1.5, min: 3500, max: 8500 },
      { description: lit('TFL TRAVEL CH'), weight: 2, min: 300, max: 900 },
      { description: uberTrip(), weight: 0.7, min: 900, max: 2800 },
    ],
  },
  {
    category: 'Shopping', weekly: 6200, items: [
      { description: amazon(), weight: 4, min: 900, max: 6500 },
      { description: lit('ARGOS'), weight: 0.7, min: 2000, max: 9000 },
      { description: lit('ASOS.COM'), weight: 1.2, min: 2500, max: 8500 },
      { description: lit('PRIMARK'), weight: 0.4, min: 1500, max: 5000 },
    ],
  },
  {
    category: 'Entertainment', weekly: 4500, items: [
      { description: lit('ODEON CINEMAS'), weight: 1, min: 1200, max: 2800 },
      { description: lit('STEAM GAMES'), weight: 0.7, min: 799, max: 5999 },
      { description: lit('WETHERSPOON'), weight: 1.5, min: 1200, max: 4500 },
    ],
  },
  {
    category: 'Health', weekly: 1500, items: [
      { description: lit('BOOTS'), weight: 1.5, min: 500, max: 3000 },
      { description: lit('SUPERDRUG'), weight: 1, min: 400, max: 2500 },
    ],
  },
  {
    category: 'Other', weekly: 2000, items: [
      { description: lit('CASH WITHDRAWAL'), weight: 1, min: 2000, max: 5000, roundTo: 1000, type: 'atm' },
    ],
  },
];

export const alex: Persona = definePersona({
  id: 'alex',
  name: 'Alex',
  age: 34,
  blurb: 'Paid every four weeks, has a mortgage',
  seed: 4404,
  everyday: [
    { description: 'TESCO STORES 3317', category: 'Food', amount: -3400 },
    { description: 'SAINSBURYS S/MKTS', category: 'Food', amount: -2600 },
    { description: 'PRET A MANGER', category: 'Food', amount: -780 },
    { description: 'NANDOS', category: 'Food', amount: -2900 },
    { description: 'UBER *EATS 5M7P', category: 'Food', amount: -3100 },
    { description: 'TRAINLINE.COM', category: 'Transport', amount: -5400 },
    { description: 'SHELL 2086', category: 'Transport', amount: -5600 },
    { description: 'AMAZON.CO.UK*4TB', category: 'Shopping', amount: -2800 },
    { description: 'WETHERSPOON', category: 'Entertainment', amount: -2400 },
    { description: 'BOOTS', category: 'Health', amount: -1300 },
  ],
  expected: {
    incomes: [
      { keyIncludes: 'NORTHWIND', cadence: 'four_weekly', pattern: 'fixed', kind: 'salary', counted: true },
    ],
    obligations: [
      { keyIncludes: 'NATIONWIDE', cadence: 'monthly', kind: 'housing', amount: 112000 },
      { keyIncludes: 'OCTOPUS', cadence: 'monthly', kind: 'bill', amount: 11000 },
      { keyIncludes: 'VIRGIN', cadence: 'monthly', kind: 'bill', amount: 3200 },
      { keyIncludes: 'R JONES', cadence: 'monthly', kind: 'other', amount: 65000 },
    ],
    questionKinds: ['p2p_out', 'large_one_off', 'missing_payment'],
    answers: [
      { kind: 'p2p_out', subjectIncludes: 'R JONES', optionKey: '1', note: 'R JONES is rent or bills' },
      { kind: 'large_one_off', subjectIncludes: 'CURRYS', optionKey: '1', note: 'Currys was a one-off' },
      { kind: 'missing_payment', subjectIncludes: 'DISNEY', optionKey: '1', note: 'Disney+ was cancelled' },
    ],
  },
}, {
  recurring,
  anchored,
  categories,
  anchoredDescriptions: ['THE AA MEMBERSHIP', 'CURRYS ONLINE', 'DISNEY PLUS'],
});
