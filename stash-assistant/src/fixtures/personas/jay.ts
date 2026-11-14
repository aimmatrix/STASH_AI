// Jay, 31, gig worker. PLAN.md section 1.1.
import type { IsoDay, Persona } from '../../types';
import { diffDays, weekStartOf } from '../../clock';
import {
  amazon, definePersona, eats, lit, onDayOfMonth, onWeekday, randInt, rngFor, shell,
  type Draft, type DayCtx, type EverydayCategory,
} from '../generate';

/** Two "dry weeks" a year (every 26th week, from a fixed Monday): no payouts at all. */
function isDryWeek(weekStart: IsoDay): boolean {
  const weeks = Math.round(diffDays('2000-01-03', weekStart) / 7); // 2000-01-03 is a Monday
  return ((weeks % 26) + 26) % 26 === 7;
}

/** A payout week is skipped in a dry week, or with probability `p`, decided per week. */
function payoutMissing(seed: number, day: IsoDay, salt: string, p: number): boolean {
  const weekStart = weekStartOf(day);
  if (isDryWeek(weekStart)) return true;
  return rngFor(seed, `${salt}|${weekStart}`)() < p;
}

function recurring(ctx: DayCtx): Draft[] {
  const out: Draft[] = [];
  const { day, seed } = ctx;
  if (onWeekday(day, 2) && !payoutMissing(seed, day, 'deliveroo-miss', 1 / 6)) {
    out.push({
      amount: randInt(ctx.rng('deliveroo-pay'), 9000, 52000),
      description: 'ROOFOODS LTD', type: 'bacs', counterparty: 'ROOFOODS LTD',
    });
  }
  if (onWeekday(day, 3) && !payoutMissing(seed, day, 'uber-miss', 1 / 5)) {
    out.push({
      amount: randInt(ctx.rng('uber-pay'), 9000, 40000),
      description: 'UBER BV', type: 'bacs', counterparty: 'UBER BV',
    });
  }
  if (onDayOfMonth(day, 2)) out.push({ amount: -6800, description: 'ADMIRAL INSURANCE', type: 'direct_debit' });
  if (onDayOfMonth(day, 22)) out.push({ amount: -2500, description: 'VODAFONE LTD', type: 'direct_debit' });
  return out;
}

/**
 * Anchored to endDay (ctx.anchor):
 * - Klarna: 6 payments of £33, 14 days apart, the first 56 days before the anchor
 *   (anchor-56, -42, -28, -14, 0, +14), so 4 are in history(anchor) and 2 come after it.
 * - K AHMED: £300 twice, 150 and 60 days before the anchor.
 * - ASOS: a £45 purchase 21 days before the anchor, refunded (a card credit) 10 days before.
 */
function anchored(ctx: DayCtx): Draft[] {
  const out: Draft[] = [];
  const since = diffDays(ctx.anchor, ctx.day); // days after the anchor (negative = before)
  const k = (since + 56) / 14;
  if (Number.isInteger(k) && k >= 0 && k <= 5) {
    out.push({ amount: -3300, description: 'KLARNA*ASOS', type: 'card' });
  }
  if (since === -150 || since === -60) {
    out.push({ amount: 30000, description: 'K AHMED', type: 'faster_payment', counterparty: 'K AHMED' });
  }
  if (since === -21) out.push({ amount: -4500, description: 'ASOS.COM', type: 'card' });
  if (since === -10) out.push({ amount: 4500, description: 'ASOS.COM', type: 'card' });
  return out;
}

const categories: EverydayCategory[] = [
  {
    category: 'Food', weekly: 5000, items: [
      { description: lit('GREGGS PLC'), weight: 2.5, min: 250, max: 650 },
      { description: lit('MCDONALDS'), weight: 2, min: 450, max: 950 },
      { description: lit('COSTA COFFEE'), weight: 1.5, min: 290, max: 520 },
      { description: lit('TESCO STORES 3317'), weight: 1.5, min: 400, max: 2400 },
      { description: lit('LIDL GB LONDON'), weight: 1, min: 500, max: 1900 },
      { description: lit('NANDOS'), weight: 0.3, min: 1300, max: 2400 },
      { description: eats(), weight: 0.3, min: 1400, max: 2800 },
    ],
  },
  {
    category: 'Transport', weekly: 4200, items: [
      { description: shell(), weight: 1, min: 2500, max: 6500 },
    ],
  },
  {
    category: 'Shopping', weekly: 1600, items: [
      { description: amazon(), weight: 3, min: 600, max: 3000 },
      { description: lit('ARGOS'), weight: 0.5, min: 1200, max: 3500 },
    ],
  },
  {
    category: 'Entertainment', weekly: 1400, items: [
      { description: lit('WETHERSPOON'), weight: 2, min: 800, max: 2200 },
      { description: lit('STEAM GAMES'), weight: 1, min: 499, max: 1999 },
    ],
  },
  {
    category: 'Health', weekly: 600, items: [
      { description: lit('BOOTS'), weight: 1, min: 300, max: 1200 },
      { description: lit('SUPERDRUG'), weight: 1, min: 300, max: 1100 },
    ],
  },
  {
    category: 'Other', weekly: 1200, items: [
      { description: lit('CASH WITHDRAWAL'), weight: 1, min: 1000, max: 4000, roundTo: 1000, type: 'atm' },
    ],
  },
];

export const jay: Persona = definePersona({
  id: 'jay',
  name: 'Jay',
  age: 31,
  blurb: 'Gig worker: Deliveroo and Uber, pay varies',
  seed: 3303,
  everyday: [
    { description: 'GREGGS PLC', category: 'Food', amount: -420 },
    { description: 'MCDONALDS', category: 'Food', amount: -690 },
    { description: 'COSTA COFFEE', category: 'Food', amount: -360 },
    { description: 'TESCO STORES 3317', category: 'Food', amount: -1350 },
    { description: 'SHELL 4417', category: 'Transport', amount: -4500 },
    { description: 'AMAZON.CO.UK*9XK', category: 'Shopping', amount: -1699 },
    { description: 'WETHERSPOON', category: 'Entertainment', amount: -1500 },
    { description: 'BOOTS', category: 'Health', amount: -600 },
  ],
  expected: {
    incomes: [
      { keyIncludes: 'ROOFOODS', cadence: 'weekly', pattern: 'irregular', kind: 'gig', counted: true },
      { keyIncludes: 'UBER BV', cadence: 'weekly', pattern: 'irregular', kind: 'gig', counted: true },
      { keyIncludes: 'K AHMED', cadence: 'irregular', pattern: 'irregular', kind: 'person', counted: false },
    ],
    obligations: [
      { keyIncludes: 'ADMIRAL', cadence: 'monthly', kind: 'bill', amount: 6800 },
      { keyIncludes: 'VODAFONE', cadence: 'monthly', kind: 'bill', amount: 2500 },
      { keyIncludes: 'KLARNA', cadence: 'fortnightly', kind: 'debt', amount: 3300 },
    ],
    questionKinds: ['variable_income', 'p2p_in', 'maybe_refund'],
    answers: [
      { kind: 'variable_income', subjectIncludes: 'ROOFOODS', optionKey: '1', note: 'plan on the quieter Deliveroo weeks' },
      { kind: 'variable_income', subjectIncludes: 'UBER', optionKey: '1', note: 'plan on the quieter Uber weeks' },
      { kind: 'p2p_in', subjectIncludes: 'K AHMED', optionKey: '2', note: 'K AHMED is paying me back' },
      { kind: 'maybe_refund', subjectIncludes: 'ASOS', optionKey: '1', note: 'the ASOS credit is a refund' },
    ],
  },
}, {
  recurring,
  anchored,
  categories,
  anchoredDescriptions: ['KLARNA*ASOS', 'K AHMED', 'ASOS.COM'],
});
