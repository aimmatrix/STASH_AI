import { describe, expect, it } from 'vitest';
import { PERSONAS } from '../src/fixtures/personas';
import { detectIncome } from '../src/engine/income';
import { detectObligations } from '../src/engine/recurring';
import { categorise, categoriseAll } from '../src/engine/categorise';
import { spendingProfile } from '../src/engine/spending';
import { isDiscretionarySpend } from '../src/engine/filters';
import type { IncomeStream, Obligation, PersonaId } from '../src/types';

const ASOF = '2026-11-09';
const IDS: PersonaId[] = ['sam', 'priya', 'jay', 'alex'];

function analyse(id: PersonaId) {
  const txns = categoriseAll(PERSONAS[id].history(ASOF));
  const incomes = detectIncome(txns, ASOF);
  const incomeWeekly = incomes.filter((i) => i.counted).reduce((s, i) => s + i.weeklyEstimate, 0);
  const obligations = detectObligations(txns, ASOF, { incomeWeekly });
  return { txns, incomes, obligations, incomeWeekly };
}
const inc = (list: IncomeStream[], includes: string) => list.find((i) => i.key.includes(includes));
const obl = (list: Obligation[], includes: string) => list.find((o) => o.key.includes(includes));
const sumWeekly = (list: Obligation[]) => list.filter((o) => o.counted).reduce((s, o) => s + o.weeklyEquivalent, 0);

describe('every persona matches its own expected analysis', () => {
  it.each(IDS)('%s: incomes', (id) => {
    const { incomes } = analyse(id);
    for (const e of PERSONAS[id].expected.incomes) {
      const found = inc(incomes, e.keyIncludes);
      expect(found, `income ${e.keyIncludes}`).toBeDefined();
      expect({ cadence: found!.cadence, pattern: found!.pattern, kind: found!.kind, counted: found!.counted }, e.keyIncludes)
        .toEqual({ cadence: e.cadence, pattern: e.pattern, kind: e.kind, counted: e.counted });
    }
  });

  it.each(IDS)('%s: obligations', (id) => {
    const { obligations } = analyse(id);
    for (const e of PERSONAS[id].expected.obligations) {
      const found = obl(obligations, e.keyIncludes);
      expect(found, `obligation ${e.keyIncludes}`).toBeDefined();
      expect({ cadence: found!.cadence, kind: found!.kind, amount: found!.amount }, e.keyIncludes)
        .toEqual({ cadence: e.cadence, kind: e.kind, amount: e.amount });
    }
  });

  it.each(IDS)('%s: nothing is categorised as an unknown merchant', (id) => {
    const { txns } = analyse(id);
    const unknown = txns.filter((t) => t.amount < 0 && t.type === 'card' && categorise(t).confidence < 0.9);
    expect(unknown.map((t) => t.description)).toEqual([]);
  });
});

describe('Sam, salaried', () => {
  const { incomes, obligations, txns } = analyse('sam');

  it('ACME salary is counted at 49,385 a week; J SMITH is not counted', () => {
    expect(incomes.map((i) => i.key)).toEqual(['ACME LTD', 'J SMITH']);
    expect(inc(incomes, 'ACME')).toMatchObject({
      kind: 'salary', cadence: 'monthly', pattern: 'fixed', typicalAmount: 214000, weeklyEstimate: 49385, counted: true,
    });
    expect(inc(incomes, 'J SMITH')).toMatchObject({ kind: 'person', counted: false, status: 'needs_answer' });
  });

  it('obligations are exactly the six, all monthly and counted, summing to 23,884 a week', () => {
    expect(obligations.map((o) => o.label).sort()).toEqual(['Apple Music', 'Council tax', 'Netflix', 'PureGym', 'Rent', 'Three']);
    expect(Object.fromEntries(obligations.map((o) => [o.label, o.amount]))).toEqual({
      Rent: 85000, 'Council tax': 11800, PureGym: 2499, Three: 1800, Netflix: 1299, 'Apple Music': 1099,
    });
    expect(obligations.every((o) => o.cadence === 'monthly' && o.counted)).toBe(true);
    expect(sumWeekly(obligations)).toBe(23884);
    expect(PERSONAS.sam.expected.welcome?.obligationsWeekly).toBe(23884);
    expect(PERSONAS.sam.expected.welcome?.incomeWeekly).toBe(49385);
  });

  it('Netflix is the latest price; everyday merchants are not obligations', () => {
    expect(obl(obligations, 'NETFLIX')!.amount).toBe(1299);
    expect(obligations.some((o) => /\b(?:TESCO|TFL|SAINSBURYS)\b/.test(o.key))).toBe(false);
  });

  it('spending profile is discretionary only', () => {
    const profile = spendingProfile(txns, obligations, ASOF);
    expect(profile.length).toBeGreaterThan(2);
    expect(profile[0].category).toBe('Food');
    const ids = new Set(obligations.flatMap((o) => o.txnIds));
    expect(txns.filter((t) => ids.has(t.id) && isDiscretionarySpend(t, ids))).toEqual([]);
    expect(profile.some((c) => c.category === 'Housing' || c.category === 'Subscriptions')).toBe(false);
  });
});

describe('Priya, student', () => {
  const { incomes, obligations } = analyse('priya');

  it('student loan, allowance and café wages are all counted', () => {
    expect(inc(incomes, 'SLC')).toMatchObject({ kind: 'student_loan', cadence: 'termly', counted: true });
    expect(inc(incomes, 'MUM')).toMatchObject({ kind: 'allowance', cadence: 'weekly', pattern: 'fixed', weeklyEstimate: 5000, counted: true, status: 'assumed' });
    expect(inc(incomes, 'BEAN THERE')).toMatchObject({ kind: 'wages', cadence: 'fortnightly', pattern: 'variable', counted: true });
    expect(incomes.filter((i) => i.counted)).toHaveLength(3);
  });

  it('rent is quarterly at 12,692 a week; the app subscriptions are weekly and monthly', () => {
    expect(obl(obligations, 'STUDENT HALLS')).toMatchObject({ cadence: 'quarterly', amount: 165000, weeklyEquivalent: 12692 });
    expect(obl(obligations, 'SPOTIFY')).toMatchObject({ cadence: 'monthly', amount: 599 });
    expect(obl(obligations, 'APPLE MUSIC')).toMatchObject({ cadence: 'monthly', amount: 599 });
    expect(obl(obligations, 'DUOLINGO')).toMatchObject({ cadence: 'weekly', amount: 299 });
    expect(obl(obligations, 'GIFFGAFF')).toMatchObject({ cadence: 'monthly', amount: 1000 });
    expect(obligations).toHaveLength(5);
  });
});

describe('Jay, gig worker', () => {
  const { incomes, obligations } = analyse('jay');

  it('Deliveroo and Uber are weekly, irregular, counted at a conservative figure; K AHMED is not counted', () => {
    for (const k of ['ROOFOODS', 'UBER BV']) {
      const s = inc(incomes, k)!;
      expect(s).toMatchObject({ kind: 'gig', cadence: 'weekly', pattern: 'irregular', counted: true, status: 'assumed' });
      expect(s.weeklyEstimate).toBeGreaterThan(0);
      expect(s.weeklyEstimate).toBeLessThan(s.typicalAmount); // below a typical payout
    }
    expect(inc(incomes, 'K AHMED')).toMatchObject({ kind: 'person', counted: false, status: 'needs_answer' });
    expect(incomes).toHaveLength(3);
  });

  it('insurance, phone and Klarna', () => {
    expect(obl(obligations, 'ADMIRAL')).toMatchObject({ label: 'Car insurance', amount: 6800, cadence: 'monthly', kind: 'bill' });
    expect(obl(obligations, 'VODAFONE')).toMatchObject({ amount: 2500, cadence: 'monthly', kind: 'bill' });
    expect(obl(obligations, 'KLARNA')).toMatchObject({ label: 'Klarna', amount: 3300, cadence: 'fortnightly', kind: 'debt', counted: true });
    expect(obligations).toHaveLength(3);
  });

  it('the ASOS refund is not income', () => {
    expect(incomes.some((i) => i.key.includes('ASOS'))).toBe(false);
  });
});

describe('Alex, mixed income', () => {
  const { incomes, obligations } = analyse('alex');

  it('salary is four-weekly, not monthly', () => {
    expect(incomes).toHaveLength(1);
    expect(inc(incomes, 'NORTHWIND')).toMatchObject({ kind: 'salary', cadence: 'four_weekly', pattern: 'fixed', counted: true, weeklyEstimate: 76250 });
  });

  it('mortgage, energy and broadband are counted; R JONES is a counted question', () => {
    expect(obl(obligations, 'NATIONWIDE')).toMatchObject({ label: 'Mortgage', amount: 112000, kind: 'housing', cadence: 'monthly', counted: true });
    expect(obl(obligations, 'OCTOPUS')).toMatchObject({ label: 'Energy', amount: 11000, cadence: 'monthly', counted: true });
    expect(obl(obligations, 'VIRGIN')).toMatchObject({ label: 'Broadband', amount: 3200, cadence: 'monthly', counted: true });
    expect(obl(obligations, 'R JONES')).toMatchObject({ amount: 65000, cadence: 'monthly', kind: 'other', status: 'needs_answer', counted: true });
  });

  it('Disney+ is returned as stopped and not counted; no AA, no Currys', () => {
    const d = obl(obligations, 'DISNEY')!;
    expect(d).toMatchObject({ status: 'needs_answer', counted: false });
    expect(d.reasons.join(' ')).toContain('stopped');
    expect(obligations.some((o) => /AA|CURRYS/.test(o.key))).toBe(false);
    expect(obligations).toHaveLength(5);
  });
});
