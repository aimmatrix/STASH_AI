import { describe, expect, it } from 'vitest';
import { PERSONAS } from '../src/fixtures/personas';
import { analyse, usualWeekOf } from '../src/engine/analyse';
import { applyAnswer, matchFreeText, skipQuestion } from '../src/engine/answers';
import type { AnswerResult } from '../src/engine/answers';
import { planWeek } from '../src/engine/budget';
import { QUESTION_OPTION_KEYS } from '../src/types';
import type { Analysis, AnswerRule, IsoDay, PersonaId, Question, QuestionKind, Txn, TxnType } from '../src/types';

const ASOF = '2026-11-09';
const AT = '2026-11-09T09:30:00.000Z';
const IDS: PersonaId[] = ['sam', 'priya', 'jay', 'alex'];

function run(id: PersonaId, rules: AnswerRule[] = [], prior?: Question[]): Analysis {
  return analyse({ txns: PERSONAS[id].history(ASOF), asOf: ASOF, rules, prior });
}
function budgetOf(a: Analysis): number {
  return planWeek({ incomes: a.incomes, obligations: a.obligations, goals: [], today: ASOF, usualWeek: usualWeekOf(a) }).budget;
}
function find(a: Analysis, kind: QuestionKind, subjectIncludes: string): Question {
  const q = a.questions.find((x) => x.kind === kind && x.subjectId.includes(subjectIncludes));
  if (!q) throw new Error(`no ${kind} question for ${subjectIncludes}: ${a.questions.map((x) => x.id).join(', ')}`);
  return q;
}
function answer(a: Analysis, kind: QuestionKind, subjectIncludes: string, optionKey?: string, freeText?: string): AnswerResult {
  return applyAnswer({ analysis: a, questionId: find(a, kind, subjectIncludes).id, optionKey, freeText, at: AT });
}
function ok(r: AnswerResult) {
  if (!r.ok) throw new Error(`expected ok, got ${r.reason}`);
  return r;
}
/** The questions list the way the store keeps it after an answer. */
function withAnswered(a: Analysis, q: Question): Question[] {
  return a.questions.map((x) => (x.id === q.id ? q : x));
}

// A synthetic ledger for the kinds the personas do not cover.
let seq = 0;
function tx(date: IsoDay, amount: number, description: string, type: TxnType = 'card'): Txn {
  seq += 1;
  return { id: `a${seq}`, date, amount, description, type };
}
function synthBase(): Txn[] {
  const t: Txn[] = [];
  for (let m = 1; m <= 12; m++) {
    const month = m <= 10 ? m : m - 12;
    const date = m <= 10 ? `2026-${String(m).padStart(2, '0')}-25` : `2025-${String(m).padStart(2, '0')}-25`;
    void month;
    t.push(tx(date, 200000, 'ACME LTD SALARY', 'bacs'));
  }
  for (let d = 1; d < 360; d += 7) {
    t.push(tx(new Date(Date.UTC(2026, 10, 9) - d * 86400000).toISOString().slice(0, 10), -6000, 'TESCO STORES 3317'));
  }
  return t;
}
function synth(extra: Txn[], rules: AnswerRule[] = [], prior?: Question[]): Analysis {
  return analyse({ txns: [...synthBase(), ...extra], asOf: ASOF, rules, prior });
}

// ---------------------------------------------------------------------------

describe('answers -> rules (every kind and option)', () => {
  it('p2p_in: income / payback / something else', () => {
    const a = run('sam');
    const r1 = ok(answer(a, 'p2p_in', 'J SMITH', '1'));
    expect(r1.rules).toMatchObject([{ key: 'J SMITH', meaning: 'income' }]);
    expect(r1.note).toBe("I'll count J SMITH as income.");
    const r2 = ok(answer(a, 'p2p_in', 'J SMITH', '2'));
    expect(r2.rules).toMatchObject([{ key: 'J SMITH', meaning: 'payback' }]);
    expect(r2.note).toBe("I won't count J SMITH as income.");
    const r3 = ok(answer(a, 'p2p_in', 'J SMITH', '3'));
    expect(r3.rules).toMatchObject([{ key: 'J SMITH', meaning: 'ignore' }]);
    expect(r3.note).toBe("I won't count J SMITH as income.");
  });

  it('p2p_out: rent / payback / savings / something else', () => {
    const a = run('alex');
    expect(ok(answer(a, 'p2p_out', 'R JONES', '1')).rules).toMatchObject([{ key: 'R JONES', meaning: 'rent' }]);
    expect(ok(answer(a, 'p2p_out', 'R JONES', '1')).note).toBe("I'll keep setting £650 aside for R JONES.");
    expect(ok(answer(a, 'p2p_out', 'R JONES', '2')).rules).toMatchObject([{ key: 'R JONES', meaning: 'bill' }]);
    expect(ok(answer(a, 'p2p_out', 'R JONES', '3')).rules).toMatchObject([{ key: 'R JONES', meaning: 'savings' }]);
    expect(ok(answer(a, 'p2p_out', 'R JONES', '4')).rules).toMatchObject([{ key: 'R JONES', meaning: 'bill' }]);
  });

  it('amount_changed: both answers keep counting it', () => {
    const a = run('sam');
    for (const k of ['1', '2']) {
      const r = ok(answer(a, 'amount_changed', 'NETFLIX', k));
      expect(r.rules).toMatchObject([{ key: 'NETFLIX', meaning: 'bill' }]);
    }
    expect(ok(answer(a, 'amount_changed', 'NETFLIX', '1')).note).toBe("I'll plan on Netflix at £12.99 from now on.");
  });

  it('maybe_refund: refund -> ignore, income -> income', () => {
    const a = run('jay');
    expect(ok(answer(a, 'maybe_refund', 'ASOS', '1')).rules).toMatchObject([{ key: 'ASOS', meaning: 'ignore' }]);
    expect(ok(answer(a, 'maybe_refund', 'ASOS', '1')).note).toBe("I won't count the £45 as income.");
    expect(ok(answer(a, 'maybe_refund', 'ASOS', '2')).rules).toMatchObject([{ key: 'ASOS', meaning: 'income' }]);
  });

  it('variable_income: accept keeps the estimate, a different amount sets it', () => {
    const a = run('jay');
    const r1 = ok(answer(a, 'variable_income', 'ROOFOODS', '1'));
    expect(r1.rules).toMatchObject([{ key: 'ROOFOODS LTD', meaning: 'income' }]);
    expect(r1.note).toBe("I'll plan on £194 a week from Deliveroo.");
    const r2 = ok(answer(a, 'variable_income', 'ROOFOODS', '2', '£120'));
    expect(r2.rules).toMatchObject([{ key: 'ROOFOODS LTD', meaning: 'income', weeklyEstimate: 12000 }]);
    expect(r2.note).toBe("I'll plan on £120 a week from Deliveroo.");
  });

  it('few_sightings: regular -> bill (or income for a credit), one-off -> one_off', () => {
    const bill = synth([
      tx('2026-09-15', -3000, 'DIRECT DEBIT HARROW BOOKCLUB', 'direct_debit'),
      tx('2026-10-15', -3000, 'DIRECT DEBIT HARROW BOOKCLUB', 'direct_debit'),
    ]);
    const qb = bill.questions.find((q) => q.kind === 'few_sightings')!;
    const key = qb.subjectId;
    expect(ok(applyAnswer({ analysis: bill, questionId: qb.id, optionKey: '1', at: AT })).rules).toMatchObject([{ key, meaning: 'bill' }]);
    expect(ok(applyAnswer({ analysis: bill, questionId: qb.id, optionKey: '2', at: AT })).rules).toMatchObject([{ key, meaning: 'one_off' }]);

    const credit = synth([
      tx('2026-09-12', 15000, 'BACS CREDIT MARLOW TUTORING LTD', 'bacs'),
      tx('2026-10-12', 15000, 'BACS CREDIT MARLOW TUTORING LTD', 'bacs'),
    ]);
    const qc = credit.questions.find((q) => q.kind === 'few_sightings')!;
    expect(ok(applyAnswer({ analysis: credit, questionId: qc.id, optionKey: '1', at: AT })).rules).toMatchObject([{ key: qc.subjectId, meaning: 'income' }]);
  });

  it('missing_payment: cancelled -> ignore, still going -> bill', () => {
    const a = run('alex');
    expect(ok(answer(a, 'missing_payment', 'DISNEY', '1')).rules).toMatchObject([{ key: 'DISNEY PLUS', meaning: 'ignore' }]);
    expect(ok(answer(a, 'missing_payment', 'DISNEY', '2')).rules).toMatchObject([{ key: 'DISNEY PLUS', meaning: 'bill' }]);
    expect(ok(answer(a, 'missing_payment', 'DISNEY', '2')).note).toBe("I'll keep setting £7.99 aside for Disney+.");
  });

  it('duplicate_sub: keep both -> a bill rule for each, cancelling one -> no rule', () => {
    const a = run('priya');
    expect(ok(answer(a, 'duplicate_sub', 'SPOTIFY', '1')).rules).toMatchObject([
      { key: 'APPLE MUSIC', meaning: 'bill' }, { key: 'SPOTIFY', meaning: 'bill' },
    ]);
    const r = ok(answer(a, 'duplicate_sub', 'SPOTIFY', '2'));
    expect(r.rules).toEqual([]);
    expect(r.question.status).toBe('answered');
  });

  it('unknown_merchant: each option is a category rule', () => {
    const weekly: Txn[] = [];
    for (let k = 1; k <= 8; k++) weekly.push(tx(new Date(Date.UTC(2026, 10, 9) - ((k - 1) * 7 + 1) * 86400000).toISOString().slice(0, 10), -3000, 'QXZ WIDGETWORKS'));
    const a = synth(weekly);
    const q = a.questions.find((x) => x.kind === 'unknown_merchant')!;
    const cats = ['Food', 'Shopping', 'Bills', 'Other'];
    cats.forEach((c, i) => {
      const r = ok(applyAnswer({ analysis: a, questionId: q.id, optionKey: String(i + 1), at: AT }));
      expect(r.rules).toMatchObject([{ key: q.subjectId, meaning: 'category', category: c }]);
    });
    expect(ok(applyAnswer({ analysis: a, questionId: q.id, optionKey: '1', at: AT })).note).toBe("I'll put QXZ WIDGETWORKS under Food.");
  });

  it('large_one_off: one-off -> one_off, regular -> no rule', () => {
    const a = run('alex');
    const r1 = ok(answer(a, 'large_one_off', 'CURRYS', '1'));
    expect(r1.rules).toMatchObject([{ key: 'CURRYS', meaning: 'one_off' }]);
    expect(r1.note).toBe("I'll leave the £900 at CURRYS ONLINE out of your usual spending.");
    expect(ok(answer(a, 'large_one_off', 'CURRYS', '2')).rules).toEqual([]);
  });

  it('every option of every persona question is answerable and marks the question answered', () => {
    for (const id of IDS) {
      const a = run(id);
      for (const q of a.questions) {
        for (const o of q.options) {
          const r = applyAnswer({ analysis: a, questionId: q.id, optionKey: o.key, freeText: q.kind === 'variable_income' ? '£100 a week' : undefined, at: AT });
          expect(r.ok, `${q.id} option ${o.key}`).toBe(true);
          if (r.ok) {
            expect(r.question).toMatchObject({ id: q.id, status: 'answered', answer: o.key, answeredAt: AT });
            expect(r.note.length).toBeGreaterThan(5);
            expect(r.note.endsWith('.')).toBe(true);
          }
        }
      }
    }
  });
});

describe('rules list handling', () => {
  it('returns the FULL list: old rules plus the new ones', () => {
    const old: AnswerRule[] = [{ key: 'TESCO', meaning: 'category', category: 'Food' }];
    const a = run('sam', old);
    expect(ok(answer(a, 'p2p_in', 'J SMITH', '1')).rules).toMatchObject([...old, { key: 'J SMITH', meaning: 'income' }]);
  });

  it('does not duplicate a rule with the same key and meaning', () => {
    const a = run('sam');
    const first = ok(answer(a, 'p2p_in', 'J SMITH', '2'));
    const b = { ...a, rules: first.rules };
    const again = ok(applyAnswer({ analysis: b, questionId: find(a, 'p2p_in', 'J SMITH').id, optionKey: '2', at: AT }));
    expect(again.rules).toMatchObject([{ key: 'J SMITH', meaning: 'payback' }]);
  });

  it('does not touch the analysis it was given', () => {
    const a = run('sam');
    const before = JSON.stringify(a.rules) + JSON.stringify(a.questions);
    answer(a, 'p2p_in', 'J SMITH', '1');
    expect(JSON.stringify(a.rules) + JSON.stringify(a.questions)).toBe(before);
  });
});

describe('failure results', () => {
  it('unknown option', () => {
    const a = run('sam');
    const q = find(a, 'p2p_in', 'J SMITH');
    for (const bad of ['9', '0', 'x', '4']) {
      const r = applyAnswer({ analysis: a, questionId: q.id, optionKey: bad, at: AT });
      expect(r).toEqual({ ok: false, reason: 'unknown_option', question: q });
    }
  });

  it('unclear when there is nothing, or free text we cannot read', () => {
    const a = run('sam');
    const q = find(a, 'p2p_in', 'J SMITH');
    expect(applyAnswer({ analysis: a, questionId: q.id, at: AT })).toEqual({ ok: false, reason: 'unclear', question: q });
    expect(applyAnswer({ analysis: a, questionId: q.id, freeText: 'purple monkey dishwasher', at: AT })).toEqual({ ok: false, reason: 'unclear', question: q });
    expect(applyAnswer({ analysis: a, questionId: q.id, freeText: '', at: AT })).toEqual({ ok: false, reason: 'unclear', question: q });
  });

  it('a bare amount to a question that takes no amount is unclear', () => {
    const a = run('sam');
    const q = find(a, 'p2p_in', 'J SMITH');
    expect(applyAnswer({ analysis: a, questionId: q.id, freeText: '£150', at: AT }).ok).toBe(false);
  });

  it('need_amount flow: option 2 alone asks for an amount, then the amount completes it', () => {
    const a = run('jay');
    const q = find(a, 'variable_income', 'ROOFOODS');
    const first = applyAnswer({ analysis: a, questionId: q.id, optionKey: '2', at: AT });
    expect(first).toEqual({ ok: false, reason: 'need_amount', question: q });
    const second = applyAnswer({ analysis: a, questionId: q.id, optionKey: '2', freeText: 'about 150 a week', at: AT });
    expect(ok(second).rules).toMatchObject([{ key: 'ROOFOODS LTD', meaning: 'income', weeklyEstimate: 15000 }]);
    // Free text without a key: the amount alone is option 2.
    const third = applyAnswer({ analysis: a, questionId: q.id, freeText: '£150', at: AT });
    expect(ok(third).question.answer).toBe('2');
    expect(ok(third).rules).toMatchObject([{ key: 'ROOFOODS LTD', meaning: 'income', weeklyEstimate: 15000 }]);
    // Words that say "different" with no figure still need one.
    expect(applyAnswer({ analysis: a, questionId: q.id, freeText: 'a different amount', at: AT })).toMatchObject({ ok: false, reason: 'need_amount' });
  });

  it('a monthly figure is turned into a weekly one', () => {
    const a = run('jay');
    const r = ok(answer(a, 'variable_income', 'UBER', undefined, '£520 a month'));
    expect(r.rules[0].weeklyEstimate).toBe(Math.round((52000 * 12) / 52));
  });

  it('free text works for a normal question', () => {
    const a = run('alex');
    const r = ok(answer(a, 'p2p_out', 'R JONES', undefined, "it's my rent"));
    expect(r.rules).toMatchObject([{ key: 'R JONES', meaning: 'rent' }]);
    expect(r.question.answer).toBe('1');
  });

  it('throws on an id that is not in the analysis', () => {
    expect(() => applyAnswer({ analysis: run('sam'), questionId: 'q_nope', optionKey: '1', at: AT })).toThrow(/q_nope/);
  });
});

describe('skipQuestion', () => {
  it('marks the question skipped, leaves the rest alone, and does not mutate', () => {
    const q = run('sam').questions[0];
    const s = skipQuestion(q, AT);
    expect(s).toMatchObject({ id: q.id, status: 'skipped', prompt: q.prompt, options: q.options, answeredAt: AT });
    expect(q.status).toBe('queued');
    expect(s.answer).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------
// The loop the brain runs: answer, store rules + question state, analyse again
// ---------------------------------------------------------------------------

describe.each(IDS)('%s: answering every expected answer in turn', (id) => {
  const persona = PERSONAS[id];

  it('removes each subject, never re-asks it, never duplicates', () => {
    let a = run(id);
    let questions = a.questions;
    const startBudget = budgetOf(a);
    void startBudget;
    for (const e of persona.expected.answers) {
      const q = find({ ...a, questions }, e.kind, e.subjectIncludes);
      const r = ok(applyAnswer({ analysis: { ...a, questions }, questionId: q.id, optionKey: e.optionKey, freeText: q.kind === 'variable_income' && e.optionKey === '2' ? '£100 a week' : undefined, at: AT }));
      questions = withAnswered({ ...a, questions }, r.question);
      a = analyse({ txns: persona.history(ASOF), asOf: ASOF, rules: r.rules, prior: questions });
      questions = a.questions;

      const same = a.questions.filter((x) => x.id === q.id);
      expect(same, `${q.id} appears exactly once`).toHaveLength(1);
      expect(same[0].status, `${q.id} stays answered`).toBe('answered');
      expect(a.questions.filter((x) => x.subjectId === q.subjectId && x.status === 'queued')).toEqual([]);
      expect(new Set(a.questions.map((x) => x.id)).size).toBe(a.questions.length);
    }
    expect(a.questions.filter((q) => q.status === 'queued')).toEqual([]);

    // The same rules alone (no prior at all) also raise nothing for the answered subjects,
    // except those whose answer leaves no rule behind.
    const bare = analyse({ txns: persona.history(ASOF), asOf: ASOF, rules: a.rules });
    const noRule = new Set(a.questions.filter((q) => q.status === 'answered' && a.rules.every((r) => r.key !== q.subjectId)).map((q) => q.id));
    for (const q of bare.questions) expect(noRule.has(q.id), `${q.id} re-asked from rules alone`).toBe(true);
  });
});

describe('the weekly plan follows the answers', () => {
  it('Sam: J SMITH is income -> budget up by about £44; payback -> unchanged at £230', () => {
    const a = run('sam');
    expect(budgetOf(a)).toBe(23000);
    const income = analyse({ txns: PERSONAS.sam.history(ASOF), asOf: ASOF, rules: ok(answer(a, 'p2p_in', 'J SMITH', '1')).rules });
    expect(budgetOf(income)).toBe(27400);
    expect(budgetOf(income) - budgetOf(a)).toBe(4400);
    const payback = analyse({ txns: PERSONAS.sam.history(ASOF), asOf: ASOF, rules: ok(answer(a, 'p2p_in', 'J SMITH', '2')).rules });
    expect(budgetOf(payback)).toBe(23000);
    const other = analyse({ txns: PERSONAS.sam.history(ASOF), asOf: ASOF, rules: ok(answer(a, 'p2p_in', 'J SMITH', '3')).rules });
    expect(budgetOf(other)).toBe(23000);
  });

  it('Sam: Netflix answers keep the bills figure the same', () => {
    const a = run('sam');
    const b = analyse({ txns: PERSONAS.sam.history(ASOF), asOf: ASOF, rules: ok(answer(a, 'amount_changed', 'NETFLIX', '1')).rules });
    expect(budgetOf(b)).toBe(budgetOf(a));
    expect(b.obligations.find((o) => o.key === 'NETFLIX')).toMatchObject({ status: 'confirmed', counted: true });
  });

  it('Alex: Currys a one-off -> usual week drops by the Currys share, no more £199 Shopping', () => {
    const a = run('alex');
    const before = usualWeekOf(a);
    expect(a.spending.find((c) => c.category === 'Shopping')!.weeklyAverage).toBeGreaterThan(19000);
    const b = analyse({ txns: PERSONAS.alex.history(ASOF), asOf: ASOF, rules: ok(answer(a, 'large_one_off', 'CURRYS', '1')).rules });
    const after = usualWeekOf(b);
    expect(before - after).toBeGreaterThanOrEqual(11248);
    expect(before - after).toBeLessThanOrEqual(11252);
    const shopping = b.spending.find((c) => c.category === 'Shopping')!;
    expect(shopping.weeklyAverage).toBeLessThan(9000);
    expect(shopping.topMerchants.map((m) => m.label)).not.toContain('Currys');
    // The history itself is untouched: the Currys txn is still there, just not everyday spending.
    expect(b.txns.some((t) => t.description === 'CURRYS ONLINE')).toBe(true);
    // And "regular" keeps it in the usual week.
    const c = analyse({ txns: PERSONAS.alex.history(ASOF), asOf: ASOF, prior: withAnswered(a, ok(answer(a, 'large_one_off', 'CURRYS', '2')).question) });
    expect(usualWeekOf(c)).toBe(before);
  });

  it('Alex: R JONES answers keep it set aside; Disney+ cancelled / still going changes the bills figure only for still going', () => {
    const a = run('alex');
    const plan = (x: Analysis) => planWeek({ incomes: x.incomes, obligations: x.obligations, goals: [], today: ASOF, usualWeek: usualWeekOf(x) });
    const rent = analyse({ txns: PERSONAS.alex.history(ASOF), asOf: ASOF, rules: ok(answer(a, 'p2p_out', 'R JONES', '1')).rules });
    expect(plan(rent).obligationsWeekly).toBe(plan(a).obligationsWeekly);
    expect(rent.obligations.find((o) => o.key === 'R JONES')).toMatchObject({ status: 'confirmed', counted: true, kind: 'housing' });
    const cancelled = analyse({ txns: PERSONAS.alex.history(ASOF), asOf: ASOF, rules: ok(answer(a, 'missing_payment', 'DISNEY', '1')).rules });
    expect(plan(cancelled).obligationsWeekly).toBe(plan(a).obligationsWeekly);
    expect(cancelled.obligations.find((o) => o.key === 'DISNEY PLUS')).toMatchObject({ status: 'excluded', counted: false });
    const going = analyse({ txns: PERSONAS.alex.history(ASOF), asOf: ASOF, rules: ok(answer(a, 'missing_payment', 'DISNEY', '2')).rules });
    expect(plan(going).obligationsWeekly).toBe(plan(a).obligationsWeekly + 184);
    expect(going.obligations.find((o) => o.key === 'DISNEY PLUS')).toMatchObject({ status: 'confirmed', counted: true });
  });

  it('Jay: a different amount lowers the income the plan uses', () => {
    const a = run('jay');
    const plan = (x: Analysis) => planWeek({ incomes: x.incomes, obligations: x.obligations, goals: [], today: ASOF, usualWeek: usualWeekOf(x) });
    const r = ok(answer(a, 'variable_income', 'ROOFOODS', '2', '£100 a week'));
    const b = analyse({ txns: PERSONAS.jay.history(ASOF), asOf: ASOF, rules: r.rules });
    expect(b.incomes.find((s) => s.key === 'ROOFOODS LTD')).toMatchObject({ weeklyEstimate: 10000, status: 'confirmed', counted: true });
    expect(plan(a).incomeWeekly - plan(b).incomeWeekly).toBe(19404 - 10000);
  });

  it('Jay: K AHMED as income is counted; the ASOS answers do not move the plan', () => {
    const a = run('jay');
    const plan = (x: Analysis) => planWeek({ incomes: x.incomes, obligations: x.obligations, goals: [], today: ASOF, usualWeek: usualWeekOf(x) });
    const inc = analyse({ txns: PERSONAS.jay.history(ASOF), asOf: ASOF, rules: ok(answer(a, 'p2p_in', 'K AHMED', '1')).rules });
    expect(plan(inc).incomeWeekly).toBe(plan(a).incomeWeekly + 2520);
    for (const k of ['1', '2']) {
      const b = analyse({ txns: PERSONAS.jay.history(ASOF), asOf: ASOF, rules: ok(answer(a, 'maybe_refund', 'ASOS', k)).rules });
      expect(plan(b)).toEqual(plan(a));
      expect(usualWeekOf(b)).toBe(usualWeekOf(a)); // ASOS purchases still count as everyday spending
      expect(b.questions.some((q) => q.kind === 'maybe_refund')).toBe(false);
    }
  });

  it('Priya: both music services stay counted either way', () => {
    const a = run('priya');
    const keep = analyse({ txns: PERSONAS.priya.history(ASOF), asOf: ASOF, rules: ok(answer(a, 'duplicate_sub', 'SPOTIFY', '1')).rules });
    expect(budgetOf(keep)).toBe(budgetOf(a));
    expect(keep.questions.some((q) => q.kind === 'duplicate_sub')).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// matchFreeText
// ---------------------------------------------------------------------------

function fakeQ(kind: QuestionKind): Question {
  return {
    id: `q_${kind}_x`, kind, subjectId: 'X', prompt: 'X?', allowFreeText: true, impactWeekly: 0, status: 'queued',
    options: QUESTION_OPTION_KEYS[kind].map((o) => ({ key: o.key, label: o.meaning, effect: { type: 'none' as const } })),
  };
}

describe('matchFreeText', () => {
  const table: [QuestionKind, string, string][] = [
    // p2p_in
    ['p2p_in', 'salary', '1'],
    ['p2p_in', 'its my wages', '1'],
    ['p2p_in', 'Income', '1'],
    ['p2p_in', "it's from my work", '1'],
    ['p2p_in', 'mate paying me back', '2'],
    ['p2p_in', "he's paying me back for dinner", '2'],
    ['p2p_in', 'they owe me', '2'],
    ['p2p_in', 'Someone paying me back', '2'],
    ['p2p_in', 'a gift', '3'],
    ['p2p_in', 'birthday money', '3'],
    ['p2p_in', 'not income', '3'],
    ['p2p_in', 'something else', '3'],
    // (Fix round 5, H4: "dunno" is no longer option 3: a don't-know is never an option pick. See test/ahrPolishFix5Ask.spec.ts.)
    // p2p_out
    ['p2p_out', "it's my rent", '1'],
    ['p2p_out', 'rent', '1'],
    ['p2p_out', 'landlord', '1'],
    ['p2p_out', 'my share of the bills', '1'],
    ['p2p_out', 'paying my mate back', '2'],
    ['p2p_out', 'I owe him', '2'],
    ['p2p_out', 'savings', '3'],
    ['p2p_out', 'putting money aside', '3'],
    ['p2p_out', 'other', '4'],
    // amount_changed
    ['amount_changed', 'yes', '1'],
    ['amount_changed', 'yeah the price went up', '1'],
    ['amount_changed', 'they put the price up', '1'],
    ['amount_changed', 'no', '2'],
    ['amount_changed', 'it is a different plan now', '2'],
    ['amount_changed', 'something else', '2'],
    // maybe_refund
    ['maybe_refund', 'refund', '1'],
    ['maybe_refund', 'yes it was a refund', '1'],
    ['maybe_refund', 'I sent it back', '1'],
    ['maybe_refund', 'yep', '1'],
    ['maybe_refund', 'no', '2'],
    ['maybe_refund', 'not a refund, it was pay', '2'],
    // variable_income
    ['variable_income', 'yes', '1'],
    ['variable_income', 'yeah', '1'],
    ['variable_income', 'ok', '1'],
    ['variable_income', "that's fine", '1'],
    ['variable_income', 'sounds good', '1'],
    ['variable_income', 'no', '2'],
    ['variable_income', 'a different amount', '2'],
    ['variable_income', 'it should be higher', '2'],
    // few_sightings
    ['few_sightings', 'yes', '1'],
    ['few_sightings', "it's regular", '1'],
    ['few_sightings', 'every month', '1'],
    ['few_sightings', 'one off', '2'],
    ['few_sightings', 'just once', '2'],
    ['few_sightings', 'no', '2'],
    ['few_sightings', 'not regular', '2'],
    // missing_payment
    ['missing_payment', 'cancelled', '1'],
    ['missing_payment', 'I cancelled it', '1'],
    ['missing_payment', 'yes', '1'],
    ['missing_payment', 'canceled it in September', '1'],
    ['missing_payment', 'still going', '2'],
    ['missing_payment', 'no', '2'],
    ['missing_payment', "I haven't cancelled it", '2'],
    // duplicate_sub
    ['duplicate_sub', 'both', '1'],
    ['duplicate_sub', 'yes I use both', '1'],
    ['duplicate_sub', 'yes', '1'],
    ['duplicate_sub', "I'm cancelling one", '2'],
    ['duplicate_sub', 'no', '2'],
    ['duplicate_sub', 'not both', '2'],
    // unknown_merchant
    ['unknown_merchant', 'food', '1'],
    ['unknown_merchant', 'lunch', '1'],
    ['unknown_merchant', 'clothes', '2'],
    ['unknown_merchant', 'shopping', '2'],
    ['unknown_merchant', 'a bill', '3'],
    ['unknown_merchant', 'insurance', '3'],
    ['unknown_merchant', 'other', '4'],
    // large_one_off
    ['large_one_off', 'yes', '1'],
    ['large_one_off', 'one-off', '1'],
    ['large_one_off', 'a one off treat', '1'],
    ['large_one_off', 'no', '2'],
    ['large_one_off', 'not a one off', '2'],
    ['large_one_off', 'I buy there regularly', '2'],
  ];

  it('has at least 20 phrasings', () => expect(table.length).toBeGreaterThanOrEqual(20));

  it.each(table)('%s: %j -> option %s', (kind, text, key) => {
    expect(matchFreeText(fakeQ(kind), text)).toEqual({ optionKey: key });
  });

  it('reads a bare option number, with decoration', () => {
    const q = fakeQ('p2p_out');
    for (const [text, key] of [['1', '1'], ['2', '2'], [' 3 ', '3'], ['4.', '4'], ['option 2', '2'], ['#3', '3'], ['2)', '2']] as const) {
      expect(matchFreeText(q, text)).toEqual({ optionKey: key });
    }
    expect(matchFreeText(q, '5')).toBeNull(); // not an option
    expect(matchFreeText(fakeQ('p2p_in'), '4')).toBeNull();
  });

  it('variable_income reads money amounts as pence per week', () => {
    const q = fakeQ('variable_income');
    expect(matchFreeText(q, '£150')).toEqual({ amount: 15000 });
    expect(matchFreeText(q, '150 a week')).toEqual({ amount: 15000 });
    expect(matchFreeText(q, '£150.50 a week')).toEqual({ amount: 15050 });
    expect(matchFreeText(q, 'about £1,200 a month')).toEqual({ amount: Math.round((120000 * 12) / 52) });
    expect(matchFreeText(q, '£300 every fortnight')).toEqual({ amount: 15000 });
    expect(matchFreeText(q, '150')).toEqual({ amount: 15000 });
    expect(matchFreeText(q, '2')).toEqual({ optionKey: '2' }); // a lone digit is the option key
  });

  it('yes and no do not answer an open "what is it?" question', () => {
    for (const kind of ['p2p_in', 'p2p_out', 'unknown_merchant'] as const) {
      expect(matchFreeText(fakeQ(kind), 'yes')).toBeNull();
      expect(matchFreeText(fakeQ(kind), 'no')).toBeNull();
    }
  });

  it('an amount never answers a question that does not take one', () => {
    expect(matchFreeText(fakeQ('p2p_in'), '£150')).toBeNull();
  });

  it('returns null for nonsense and empty text', () => {
    for (const kind of Object.keys(QUESTION_OPTION_KEYS) as QuestionKind[]) {
      expect(matchFreeText(fakeQ(kind), '')).toBeNull();
      expect(matchFreeText(fakeQ(kind), '   ')).toBeNull();
      expect(matchFreeText(fakeQ(kind), 'purple monkey dishwasher')).toBeNull();
    }
  });
});
