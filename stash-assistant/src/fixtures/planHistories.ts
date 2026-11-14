// Fixture histories for the category plan's accuracy check (task 12.1, `npm run eval:plan`, test/categoryPlan.spec.ts).
// Deterministic (the persona generator's seeded PRNG, generate.ts rngFor), no I/O, no clock. Each history ends the day before
// its `asOf` (a Monday), like Persona.history(endDay).
//  - lumpy: a fortnightly big shop, a one-off sofa, a three-week bank gap and a calmer last few months (GBP);
//  - gig: a Lagos ride-hailing driver whose spending follows a good or a slow week (NGN);
//  - thin: three full weeks of data and two days before them (GBP).
import type { CurrencyCode, IsoDay, Txn, TxnType, Category } from '../types';
import { addDays, diffDays, weekdayOf, weekStartOf } from '../clock';
import { randInt, rngFor, type Rng } from './generate';

export interface PlanFixture {
  id: string;
  label: string;
  currency: CurrencyCode;
  asOf: IsoDay;
  history(): Txn[];
}

/** The seeds the fixtures use by default (the published eval:plan table). Another seed is another draw of the same person. */
export const LUMPY_SEED = 7101;
export const GIG_SEED = 7202;

const AS_OF: IsoDay = '2026-11-09';

type Row = { amount: number; description: string; type?: TxnType; category?: Category; counterparty?: string };

function build(prefix: string, from: IsoDay, to: IsoDay, day: (d: IsoDay, rng: (salt: string) => Rng) => Row[], seed: number): Txn[] {
  const out: Txn[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const rows = day(d, (salt) => rngFor(seed, `${d}|${salt}`));
    rows.forEach((r, n) => {
      const t: Txn = { id: `${prefix}-${d}-${n + 1}`, date: d, amount: r.amount, description: r.description, type: r.type ?? 'card' };
      if (r.category) t.category = r.category;
      if (r.counterparty) t.counterparty = r.counterparty;
      out.push(t);
    });
  }
  return out;
}

/** n draws: how many of something today, with a mean of `rate`. */
function countOf(rng: Rng, rate: number): number {
  let n = Math.floor(rate);
  if (rng() < rate - n) n++;
  return n;
}

// ---- the lumpy fortnightly shopper (GBP) ---------------------------------------------------------------------------------------

const LUMPY_FROM: IsoDay = addDays(AS_OF, -7 * 30); // 30 weeks
const LUMPY_GAP: [IsoDay, IsoDay] = [addDays(AS_OF, -7 * 14), addDays(AS_OF, -7 * 11 - 1)]; // three weeks with no data at all
const LUMPY_CALMER_FROM: IsoDay = addDays(AS_OF, -7 * 10); // a cheaper life for the last ten weeks
const LUMPY_SOFA: IsoDay = addDays(AS_OF, -7 * 6 + 2);
const LUMPY_SHOP_ANCHOR: IsoDay = addDays(AS_OF, -2); // a Saturday: the big shop is every other Saturday

/** The lumpy shopper drawn with `seed` (the same story beats: gap, sofa, calmer months; other amounts and days). */
export const lumpyShopperWith = (seed: number): PlanFixture => ({
  id: 'lumpy', label: 'Lumpy fortnightly shopper', currency: 'GBP', asOf: AS_OF,
  history: () => build('lumpy', LUMPY_FROM, addDays(AS_OF, -1), (d, rng) => {
    if (d >= LUMPY_GAP[0] && d <= LUMPY_GAP[1]) return [];
    const calm = d >= LUMPY_CALMER_FROM;
    const rows: Row[] = [];
    const dom = Number(d.slice(8, 10));
    if (dom === 28) rows.push({ amount: 210000, description: 'ACME LTD SALARY', type: 'bacs', counterparty: 'ACME LTD' });
    if (dom === 1) rows.push({ amount: -72500, description: 'OPENRENT LETTINGS RENT', type: 'direct_debit' });
    if (dom === 12) rows.push({ amount: -1500, description: 'VODAFONE LTD', type: 'direct_debit' });
    const r = rng('day');
    if (diffDays(d, LUMPY_SHOP_ANCHOR) % 14 === 0) rows.push({ amount: -randInt(r, 8200, 10400), description: 'TESCO STORES 3317' });
    for (let k = countOf(r, 0.45); k > 0; k--) rows.push({ amount: -randInt(r, 280, 690), description: 'COSTA COFFEE' });
    if (weekdayOf(d) <= 5) for (let k = countOf(r, 0.8); k > 0; k--) rows.push({ amount: -randInt(r, 280, 820), description: 'TFL TRAVEL CH' });
    for (let k = countOf(r, calm ? 0.16 : 0.42); k > 0; k--) rows.push({ amount: -randInt(r, 900, calm ? 2600 : 4400), description: 'AMAZON.CO.UK*K2P' });
    if (weekdayOf(d) === 6 && r() < (calm ? 0.3 : 0.5)) rows.push({ amount: -randInt(r, 1200, 2600), description: 'ODEON CINEMAS' });
    if (weekdayOf(d) === 5 && r() < (calm ? 0.35 : 0.6)) rows.push({ amount: -randInt(r, 1400, 3200), description: 'WETHERSPOON' });
    if (d === LUMPY_SOFA) rows.push({ amount: -64900, description: 'IKEA LTD' });
    return rows;
  }, seed),
});
export const lumpyShopper: PlanFixture = lumpyShopperWith(LUMPY_SEED);

// ---- the gig worker (NGN) ------------------------------------------------------------------------------------------------------

const GIG_FROM: IsoDay = addDays(AS_OF, -7 * 26);
/** How busy a week was (0.5 slow to 1.5 good): pay, fuel, food out and nights out all follow it. */
function gigWeekFactor(d: IsoDay, seed: number): number {
  return 0.5 + rngFor(seed, `week|${weekStartOf(d)}`)();
}
const NAIRA = 100; // kobo in a naira

/** The gig worker drawn with `seed` (which weeks are busy, and every amount). */
export const gigWorkerWith = (seed: number): PlanFixture => ({
  id: 'gig', label: 'Gig worker, Lagos (NGN)', currency: 'NGN', asOf: AS_OF,
  history: () => build('gig', GIG_FROM, addDays(AS_OF, -1), (d, rng) => {
    const f = gigWeekFactor(d, seed);
    const rows: Row[] = [];
    const r = rng('day');
    if (weekdayOf(d) === 2) {
      rows.push({ amount: Math.round(f * 120_000) * NAIRA, description: 'BOLT OPERATIONS PAYOUT', type: 'bacs', counterparty: 'BOLT OPERATIONS' });
    }
    if (Number(d.slice(8, 10)) === 5) rows.push({ amount: -15_000 * NAIRA, description: 'DSTV SUBSCRIPTION', type: 'direct_debit' });
    for (let k = countOf(r, 0.55 * f); k > 0; k--) {
      rows.push({ amount: -randInt(r, 9_000, 18_000) * NAIRA, description: 'POS TOTALENERGIES IKEJA', category: 'Transport' });
    }
    if (weekdayOf(d) === 6) rows.push({ amount: -randInt(r, 14_000, 26_000) * NAIRA, description: 'POS SHOPRITE LEKKI', category: 'Food' });
    for (let k = countOf(r, 0.5 + 0.3 * f); k > 0; k--) {
      rows.push({ amount: -randInt(r, 2_500, 6_500) * NAIRA, description: 'POS CHICKEN REPUBLIC', category: 'Food' });
    }
    if (weekdayOf(d) >= 5 && r() < 0.15 * f) rows.push({ amount: -randInt(r, 6_000, 15_000) * NAIRA, description: 'FILMHOUSE CINEMA LEKKI', category: 'Entertainment' });
    if (r() < 0.12) rows.push({ amount: -randInt(r, 5_000, 30_000) * NAIRA, description: 'JUMIA NIGERIA', category: 'Shopping' });
    if (r() < 0.25) rows.push({ amount: -randInt(r, 1_000, 3_000) * NAIRA, description: 'MTN AIRTIME VTU', category: 'Bills' });
    return rows;
  }, seed),
});
export const gigWorker: PlanFixture = gigWorkerWith(GIG_SEED);

// ---- the thin history (GBP) ----------------------------------------------------------------------------------------------------

export const thinHistory: PlanFixture = {
  id: 'thin', label: 'Thin: three weeks', currency: 'GBP', asOf: AS_OF,
  history: () => build('thin', addDays(AS_OF, -7 * 3 - 2), addDays(AS_OF, -1), (d, rng) => {
    const r = rng('day');
    const rows: Row[] = [];
    if (weekdayOf(d) === 6) rows.push({ amount: -randInt(r, 3500, 5200), description: 'SAINSBURYS S/MKTS' });
    for (let k = countOf(r, 0.6); k > 0; k--) rows.push({ amount: -randInt(r, 300, 700), description: 'PRET A MANGER' });
    if (weekdayOf(d) <= 5 && r() < 0.6) rows.push({ amount: -randInt(r, 280, 600), description: 'TFL TRAVEL CH' });
    return rows;
  }, 7303),
};

export const PLAN_FIXTURES: PlanFixture[] = [lumpyShopper, gigWorker, thinHistory];
