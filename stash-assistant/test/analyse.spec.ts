import { describe, expect, it } from 'vitest';
import { PERSONAS } from '../src/fixtures/personas';
import { analyse, obligationTxnIds, usualWeekOf } from '../src/engine/analyse';
import { categoriseAll } from '../src/engine/categorise';
import { detectIncome } from '../src/engine/income';
import { detectObligations } from '../src/engine/recurring';
import { spendingProfile } from '../src/engine/spending';
import type { AnswerRule, PersonaId } from '../src/types';

const ASOF = '2026-11-09';
const IDS: PersonaId[] = ['sam', 'priya', 'jay', 'alex'];
const hist = (id: PersonaId) => PERSONAS[id].history(ASOF);

describe('analyse', () => {
  it.each(IDS)('%s: returns detection, spending and questions together', (id) => {
    const a = analyse({ txns: hist(id), asOf: ASOF });
    expect(a.asOf).toBe(ASOF);
    expect(a.historyDays).toBeGreaterThan(300);
    expect(a.incomes.length).toBeGreaterThan(0);
    expect(a.obligations.length).toBeGreaterThan(0);
    expect(a.spending.length).toBeGreaterThan(0);
    expect(a.rules).toEqual([]);
    expect([...new Set(a.questions.map((q) => q.kind))].sort()).toEqual([...new Set(PERSONAS[id].expected.questionKinds)].sort());
    expect(a.txns.every((t) => t.category !== undefined)).toBe(true);
  });

  it('detection is unchanged from calling the detectors directly', () => {
    const a = analyse({ txns: hist('sam'), asOf: ASOF });
    const txns = categoriseAll(hist('sam'));
    const incomes = detectIncome(txns, ASOF);
    const incomeWeekly = incomes.filter((s) => s.counted).reduce((s, x) => s + x.weeklyEstimate, 0);
    const obligations = detectObligations(txns, ASOF, { incomeWeekly });
    expect(a.incomes).toEqual(incomes);
    expect(a.obligations).toEqual(obligations);
    expect(a.spending).toEqual(spendingProfile(txns, obligations, ASOF));
  });

  it('is deterministic and does not mutate its input', () => {
    const txns = hist('jay');
    const frozen = JSON.stringify(txns);
    const rules: AnswerRule[] = [{ key: 'K AHMED', meaning: 'payback' }];
    const a = analyse({ txns, asOf: ASOF, rules });
    const b = analyse({ txns, asOf: ASOF, rules });
    expect(a).toEqual(b);
    expect(JSON.stringify(txns)).toBe(frozen);
    expect(rules).toMatchObject([{ key: 'K AHMED', meaning: 'payback' }]);
  });

  it('ignores transactions after asOf', () => {
    const txns = [...hist('sam'), { id: 'future', date: '2026-12-01', amount: -99900, description: 'FUTURE SHOP', type: 'card' as const }];
    const a = analyse({ txns, asOf: ASOF });
    expect(a.txns.some((t) => t.id === 'future')).toBe(false);
  });

  it('carries prior question state by id', () => {
    const first = analyse({ txns: hist('sam'), asOf: ASOF });
    const prior = first.questions.map((q) => ({ ...q, status: 'asked' as const, askedAt: '2026-11-09T08:00:00.000Z' }));
    const again = analyse({ txns: hist('sam'), asOf: ASOF, prior });
    expect(again.questions.map((q) => q.status)).toEqual(['asked', 'asked']);
    expect(again.questions[0].askedAt).toBe('2026-11-09T08:00:00.000Z');
  });

  it('obligationTxnIds covers every detected obligation payment', () => {
    const a = analyse({ txns: hist('priya'), asOf: ASOF });
    const ids = obligationTxnIds(a);
    for (const o of a.obligations) for (const id of o.txnIds) expect(ids.has(id)).toBe(true);
    expect(ids.size).toBe(a.obligations.reduce((n, o) => n + o.txnIds.length, 0));
  });
});

describe('one-offs stay out of everyday spending', () => {
  const alex = (rules: AnswerRule[] = []) => analyse({ txns: hist('alex'), asOf: ASOF, rules });

  it("Alex's £900 Currys purchase inflates Shopping until it is called a one-off", () => {
    const before = alex();
    const after = alex([{ key: 'CURRYS', meaning: 'one_off' }]);
    const shopBefore = before.spending.find((c) => c.category === 'Shopping')!;
    const shopAfter = after.spending.find((c) => c.category === 'Shopping')!;
    expect(shopBefore.weeklyAverage).toBe(19944);
    expect(shopAfter.weeklyAverage).toBe(19944 - 11250);
    expect(usualWeekOf(before) - usualWeekOf(after)).toBe(11250);
    expect(shopAfter.topMerchants.map((m) => m.label)).not.toContain('Currys');
  });

  it('the analysis keeps the one-off txn itself', () => {
    expect(alex([{ key: 'CURRYS', meaning: 'one_off' }]).txns.some((t) => t.description === 'CURRYS ONLINE')).toBe(true);
  });

  it('only a one_off rule does this (other rules leave spending alone)', () => {
    const base = usualWeekOf(alex());
    for (const meaning of ['bill', 'income', 'payback', 'gift', 'rent', 'savings', 'ignore'] as const) {
      expect(usualWeekOf(alex([{ key: 'CURRYS', meaning }])), meaning).toBe(base);
    }
  });

  it('rule keys match by slug, not exact case', () => {
    expect(usualWeekOf(alex([{ key: 'currys', meaning: 'one_off' }]))).toBe(usualWeekOf(alex([{ key: 'CURRYS', meaning: 'one_off' }])));
  });

  it('usualWeekOf of an analysis without rules equals the profile total', () => {
    for (const id of IDS) {
      const a = analyse({ txns: hist(id), asOf: ASOF });
      expect(usualWeekOf(a)).toBe(a.spending.reduce((s, c) => s + c.weeklyAverage, 0));
    }
  });
});

describe('speed', () => {
  it('analyse() runs well under 50 ms per persona once warm (lenient bound: 150 ms)', () => {
    for (const id of IDS) analyse({ txns: hist(id), asOf: ASOF }); // warm up the JIT
    for (const id of IDS) {
      const txns = hist(id);
      const t0 = performance.now();
      analyse({ txns, asOf: ASOF });
      const ms = performance.now() - t0;
      expect(ms, `${id} took ${ms.toFixed(1)}ms`).toBeLessThan(150);
    }
  });
});
