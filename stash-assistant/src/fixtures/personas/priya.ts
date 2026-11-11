// Priya, 20, student. PLAN.md section 1.1.
import type { Persona } from '../../types';
import {
  alnum, amazon, definePersona, eats, everyNDays, lit, mdIs, onDayOfMonth, onWeekday, randInt,
  type Draft, type DayCtx, type EverydayCategory,
} from '../generate';

/** Fixed Thursday the fortnightly café pay is counted from (2026-10-29 is a Thursday). */
const CAFE_ANCHOR = '2026-10-29';

function recurring(ctx: DayCtx): Draft[] {
  const out: Draft[] = [];
  const { day } = ctx;
  // Student loan: three a year, same days every year.
  if (mdIs(day, 9, 23)) out.push({ amount: 310000, description: 'SLC STUDENT FINANCE', type: 'bacs', counterparty: 'SLC' });
  if (mdIs(day, 1, 6) || mdIs(day, 4, 21)) {
    out.push({ amount: 290000, description: 'SLC STUDENT FINANCE', type: 'bacs', counterparty: 'SLC' });
  }
  // Parents: a family allowance every Friday.
  if (onWeekday(day, 5)) out.push({ amount: 5000, description: 'MUM', type: 'standing_order', counterparty: 'MUM' });
  // Café job: every other Thursday, £140 to £260.
  if (everyNDays(day, CAFE_ANCHOR, 14)) {
    out.push({
      amount: randInt(ctx.rng('cafe-pay'), 14000, 26000),
      description: 'BEAN THERE CAFE LTD', type: 'bacs', counterparty: 'BEAN THERE CAFE LTD',
    });
  }
  // Halls rent: quarterly.
  if (mdIs(day, 3, 1) || mdIs(day, 6, 1) || mdIs(day, 9, 1) || mdIs(day, 12, 1)) {
    out.push({ amount: -165000, description: 'STUDENT HALLS LTD RENT', type: 'standing_order', counterparty: 'STUDENT HALLS LTD' });
  }
  if (onDayOfMonth(day, 12)) {
    out.push({ amount: -599, description: `SPOTIFY P${alnum(ctx.rng('spotify-ref'), 5)}`, type: 'card' });
  }
  if (onDayOfMonth(day, 18)) out.push({ amount: -599, description: 'APPLE.COM/BILL', type: 'card', counterparty: 'Apple Music' });
  if (onWeekday(day, 1)) out.push({ amount: -299, description: 'DUOLINGO', type: 'card' });
  if (onDayOfMonth(day, 8)) out.push({ amount: -1000, description: 'GIFFGAFF', type: 'direct_debit' });
  return out;
}

const categories: EverydayCategory[] = [
  {
    category: 'Food', weekly: 4000, items: [
      { description: lit('TESCO STORES 3317'), weight: 2, min: 300, max: 1800 },
      { description: lit('LIDL GB LONDON'), weight: 2, min: 400, max: 1600 },
      { description: lit('GREGGS PLC'), weight: 2, min: 250, max: 600 },
      { description: lit('COSTA COFFEE'), weight: 1, min: 290, max: 480 },
      { description: lit('MCDONALDS'), weight: 1.2, min: 400, max: 800 },
      { description: lit('PRET A MANGER'), weight: 0.5, min: 380, max: 800 },
      { description: eats(), weight: 1, min: 1200, max: 2400 },
    ],
  },
  {
    category: 'Transport', weekly: 1400, items: [
      { description: lit('TFL TRAVEL CH'), weight: 3, min: 200, max: 600 },
      { description: lit('TRAINLINE.COM'), weight: 0.4, min: 1500, max: 3800 },
    ],
  },
  {
    category: 'Shopping', weekly: 1800, items: [
      { description: lit('PRIMARK'), weight: 1.5, min: 800, max: 2500 },
      { description: lit('ASOS.COM'), weight: 1, min: 1500, max: 3500 },
      { description: amazon(), weight: 2, min: 500, max: 2200 },
    ],
  },
  {
    category: 'Entertainment', weekly: 2000, items: [
      { description: lit('WETHERSPOON'), weight: 2, min: 500, max: 1800 },
      { description: lit('ODEON CINEMAS'), weight: 1, min: 700, max: 1100 },
      { description: lit('STEAM GAMES'), weight: 1, min: 399, max: 1999 },
    ],
  },
  {
    category: 'Health', weekly: 600, items: [
      { description: lit('BOOTS'), weight: 1, min: 300, max: 1000 },
      { description: lit('SUPERDRUG'), weight: 1, min: 300, max: 1000 },
    ],
  },
  {
    category: 'Other', weekly: 600, items: [
      { description: lit('CASH WITHDRAWAL'), weight: 1, min: 1000, max: 2000, roundTo: 1000, type: 'atm' },
    ],
  },
];

export const priya: Persona = definePersona({
  id: 'priya',
  name: 'Priya',
  age: 20,
  blurb: 'Student: loan, parents and a café job',
  seed: 2202,
  everyday: [
    { description: 'GREGGS PLC', category: 'Food', amount: -380 },
    { description: 'LIDL GB LONDON', category: 'Food', amount: -1100 },
    { description: 'COSTA COFFEE', category: 'Food', amount: -350 },
    { description: 'MCDONALDS', category: 'Food', amount: -620 },
    { description: 'TFL TRAVEL CH', category: 'Transport', amount: -380 },
    { description: 'PRIMARK', category: 'Shopping', amount: -1500 },
    { description: 'AMAZON.CO.UK*7QD', category: 'Shopping', amount: -1299 },
    { description: 'WETHERSPOON', category: 'Entertainment', amount: -1100 },
    { description: 'BOOTS', category: 'Health', amount: -550 },
  ],
  expected: {
    incomes: [
      { keyIncludes: 'SLC', cadence: 'termly', pattern: 'fixed', kind: 'student_loan', counted: true },
      { keyIncludes: 'MUM', cadence: 'weekly', pattern: 'fixed', kind: 'allowance', counted: true },
      { keyIncludes: 'BEAN THERE', cadence: 'fortnightly', pattern: 'variable', kind: 'wages', counted: true },
    ],
    obligations: [
      { keyIncludes: 'STUDENT HALLS', cadence: 'quarterly', kind: 'housing', amount: 165000 },
      { keyIncludes: 'SPOTIFY', cadence: 'monthly', kind: 'subscription', amount: 599 },
      { keyIncludes: 'APPLE', cadence: 'monthly', kind: 'subscription', amount: 599 },
      { keyIncludes: 'DUOLINGO', cadence: 'weekly', kind: 'subscription', amount: 299 },
      { keyIncludes: 'GIFFGAFF', cadence: 'monthly', kind: 'bill', amount: 1000 },
    ],
    questionKinds: ['variable_income', 'duplicate_sub'],
    answers: [
      { kind: 'variable_income', subjectIncludes: 'BEAN THERE', optionKey: '1', note: 'plan on the quieter café weeks' },
      { kind: 'duplicate_sub', subjectIncludes: 'SPOTIFY', optionKey: '1', note: 'keep both music services' },
    ],
  },
}, {
  recurring,
  anchored: () => [],
  categories,
  anchoredDescriptions: [],
});
