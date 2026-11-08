// Regressions for defects found by the fresh review on 8 Nov 2026.
import { describe, expect, it } from 'vitest';
import type { Txn } from '../src/types';
import { addDays } from '../src/clock';
import { analyse, obligationTxnIds, usualWeekOf } from '../src/engine/analyse';
import { applyAnswer } from '../src/engine/answers';
import { detectCadence } from '../src/engine/cadence';
import { isPersonToPerson } from '../src/engine/normalise';

const asOf = '2026-11-11';
const monthsBack = (k: number, dom: string) => {
  const d = new Date(Date.UTC(2026, 10 - k, 1));
  return `${d.toISOString().slice(0, 8)}${dom}`;
};
function salary(txns: Txn[]) {
  for (let k = 1; k <= 11; k++) txns.push({ id: `s${k}`, date: monthsBack(k, '25'), amount: 200000, description: 'ACME LTD SALARY', type: 'bacs' });
}

describe('answers keep money in and money out apart', () => {
  it('"paying me back" about credits FROM J SMITH leaves the £650 TO J SMITH set aside', () => {
    const txns: Txn[] = [];
    salary(txns);
    for (let k = 1; k <= 11; k++) {
      txns.push({ id: `o${k}`, date: monthsBack(k, '03'), amount: -65000, description: 'J SMITH', counterparty: 'J SMITH', type: 'standing_order' });
      txns.push({ id: `i${k}`, date: monthsBack(k, '10'), amount: 20000, description: 'J SMITH', counterparty: 'J SMITH', type: 'faster_payment' });
    }
    const a = analyse({ txns, asOf });
    const q = a.questions.find((x) => x.kind === 'p2p_in')!;
    const r = applyAnswer({ analysis: a, questionId: q.id, optionKey: '2', at: `${asOf}T10:00:00Z` });
    if (!r.ok) throw new Error('answer failed');
    const b = analyse({ txns, asOf, rules: r.rules, prior: a.questions.map((x) => (x.id === q.id ? r.question : x)) });
    const out = b.obligations.find((o) => o.key === 'J SMITH')!;
    expect(out.counted).toBe(true);
    expect(b.questions.some((x) => x.kind === 'p2p_out' && x.status !== 'answered')).toBe(true);
  });
});

describe('an excluded payment counts as spending again', () => {
  it('obligationTxnIds leaves out obligations the user took out', () => {
    const a = analyse({ txns: [], asOf });
    const fake = { ...a, obligations: [{ status: 'excluded', txnIds: ['x1'] }, { status: 'assumed', txnIds: ['x2'] }] } as unknown as typeof a;
    expect([...obligationTxnIds(fake)]).toEqual(['x2']);
  });
});

describe('a one-off answer removes only that purchase', () => {
  it('£900 at Amazon as a one-off keeps the everyday Amazon spending in the usual week', () => {
    const txns: Txn[] = [];
    salary(txns);
    for (let d = 3; d <= 84; d += 3) txns.push({ id: `a${d}`, date: addDays(asOf, -d), amount: -2500, description: 'AMAZON.CO.UK*2K4', type: 'card' });
    txns.push({ id: 'big', date: addDays(asOf, -20), amount: -90000, description: 'AMAZON.CO.UK*9ZZ', type: 'card' });
    const a = analyse({ txns, asOf });
    const q = a.questions.find((x) => x.kind === 'large_one_off')!;
    expect(q).toBeDefined();
    const r = applyAnswer({ analysis: a, questionId: q.id, optionKey: '1', at: `${asOf}T10:00:00Z` });
    if (!r.ok) throw new Error('answer failed');
    const b = analyse({ txns, asOf, rules: r.rules });
    expect(usualWeekOf(b)).toBeGreaterThan(5000); // ~£58/week of everyday Amazon stays
    expect(usualWeekOf(b)).toBeLessThan(usualWeekOf(a));
  });
});

describe('people whose names contain a shop name are people', () => {
  for (const name of ['R COSTA', 'LEON SMITH', 'D GREGGSON', 'J BOLT']) {
    it(name, () => expect(isPersonToPerson({ id: 'x', date: asOf, amount: 20000, description: name, counterparty: name, type: 'faster_payment' })).toBe(true));
  }
  it('LEON SMITH money in is asked about, not counted', () => {
    const txns: Txn[] = [];
    salary(txns);
    for (let k = 1; k <= 11; k++) txns.push({ id: `l${k}`, date: monthsBack(k, '10'), amount: 20000, description: 'LEON SMITH', counterparty: 'LEON SMITH', type: 'faster_payment' });
    const a = analyse({ txns, asOf });
    const s = a.incomes.find((x) => x.key === 'LEON SMITH')!;
    expect(s.counted).toBe(false);
    expect(a.questions.some((q) => q.kind === 'p2p_in' && q.subjectId === 'LEON SMITH')).toBe(true);
  });
});

describe('two month-end paydays read as monthly, not four-weekly', () => {
  it('30 Jan + 27 Feb -> monthly (x12, conservative)', () => {
    expect(detectCadence(['2026-01-30', '2026-02-27']).cadence).toBe('monthly');
  });
  it('three 28-day gaps still read as four-weekly', () => {
    expect(detectCadence(['2026-01-02', '2026-01-30', '2026-02-27', '2026-03-27']).cadence).toBe('four_weekly');
  });
});

// Found in the browser pass (8 Nov): a long jump with Jay.
import { releaseStaleQuestion } from '../src/brain/context';
import { PERSONAS } from '../src/fixtures/personas';
import type { Question, UserState } from '../src/types';

describe('an ignored question never blocks new ones and is never asked twice', () => {
  it('asked over a day ago -> skipped; asked recently -> still pending', () => {
    const q = (id: string, askedAt: string) => ({ id, status: 'asked', askedAt }) as Question;
    const state = { questions: [q('old', '2026-11-09T09:00:00Z'), q('new', '2026-11-11T08:00:00Z')] } as unknown as UserState;
    expect(releaseStaleQuestion(state, new Date('2026-11-11T09:00:00Z'))).toBe(true);
    expect(state.questions.map((x) => x.status)).toEqual(['skipped', 'asked']);
  });
});

describe('"yes, plan on that" pins the amount they agreed to', () => {
  it('Jay accepts £194 for Deliveroo: the rule carries that weekly figure', () => {
    const a = analyse({ txns: PERSONAS.jay.history('2026-11-09'), asOf: '2026-11-09' });
    const q = a.questions.find((x) => x.kind === 'variable_income' && x.subjectId.includes('ROOFOODS'))!;
    const stream = a.incomes.find((s) => s.key === q.subjectId)!;
    const r = applyAnswer({ analysis: a, questionId: q.id, optionKey: '1', at: '2026-11-09T09:00:00Z' });
    if (!r.ok) throw new Error('answer failed');
    expect(r.rules.at(-1)).toMatchObject({ meaning: 'income', weeklyEstimate: stream.weeklyEstimate, direction: 'in' });
  });
});
