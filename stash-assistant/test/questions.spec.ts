import { describe, expect, it } from 'vitest';
import { PERSONAS } from '../src/fixtures/personas';
import { analyse } from '../src/engine/analyse';
import { buildQuestions, nextQuestion, questionId } from '../src/engine/questions';
import { QUESTION_OPTION_KEYS } from '../src/types';
import type { AnswerRule, IsoDay, PersonaId, Question, QuestionKind, Txn, TxnType } from '../src/types';

const ASOF = '2026-11-09';
const IDS: PersonaId[] = ['sam', 'priya', 'jay', 'alex'];

function run(id: PersonaId, rules: AnswerRule[] = [], prior?: Question[]) {
  return analyse({ txns: PERSONAS[id].history(ASOF), asOf: ASOF, rules, prior });
}

// ---------------------------------------------------------------------------
// Synthetic ledgers for the cases no persona covers
// ---------------------------------------------------------------------------

let seq = 0;
function tx(date: IsoDay, amount: number, description: string, type: TxnType = 'card', counterparty?: string): Txn {
  seq += 1;
  return { id: `x${seq}`, date, amount, description, type, ...(counterparty ? { counterparty } : {}) };
}
/** The same day-of-month for each of the 12 months before ASOF (Nov 2025 .. Oct 2026). */
function monthly(day: number, amount: number, description: string, type: TxnType, count = 12, counterparty?: string): Txn[] {
  const out: Txn[] = [];
  for (let k = 0; k < count; k++) {
    const m = 10 - k; // Oct 2026 going back
    const year = m >= 1 ? 2026 : m >= -11 ? 2025 : 2024;
    const month = m >= 1 ? m : m + 12;
    out.push(tx(`${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`, amount, description, type, counterparty));
  }
  return out;
}
/** A steady salary and weekly Tesco shop so the budget maths has something to work with. */
function base(): Txn[] {
  const t = monthly(25, 200000, 'ACME LTD SALARY', 'bacs', 12);
  for (let d = 0; d < 360; d += 7) {
    const date = new Date(Date.UTC(2026, 10, 8) - d * 86400000).toISOString().slice(0, 10);
    t.push(tx(date, -6000, 'TESCO STORES 3317'));
  }
  return t;
}
const synth = (extra: Txn[], rules: AnswerRule[] = [], prior?: Question[]) =>
  analyse({ txns: [...base(), ...extra], asOf: ASOF, rules, prior });
const kinds = (qs: Question[]): QuestionKind[] => qs.map((q) => q.kind);

// ---------------------------------------------------------------------------

describe('questionId', () => {
  it('is stable and slugged', () => {
    expect(questionId('p2p_in', 'J SMITH')).toBe('q_p2p_in_j_smith');
    expect(questionId('duplicate_sub', 'APPLE MUSIC+SPOTIFY')).toBe('q_duplicate_sub_apple_music_spotify');
    expect(questionId('large_one_off', 'CURRYS')).toBe(questionId('large_one_off', 'CURRYS'));
  });
});

describe('personas raise exactly their expected questions', () => {
  it.each(IDS)('%s: the set of kinds matches', (id) => {
    const a = run(id);
    const got = a.questions.map((q) => q.kind);
    expect([...new Set(got)].sort()).toEqual([...new Set(PERSONAS[id].expected.questionKinds)].sort());
  });

  it.each(IDS)('%s: ranked by impact, ties by kind then id', (id) => {
    const { questions } = run(id);
    const sorted = [...questions].sort((a, b) => b.impactWeekly - a.impactWeekly || a.kind.localeCompare(b.kind) || a.id.localeCompare(b.id));
    expect(questions.map((q) => q.id)).toEqual(sorted.map((q) => q.id));
    expect(nextQuestion(questions)?.id).toBe(questions[0].id);
  });

  it.each(IDS)('%s: ids unique, all queued, one per subject, well formed', (id) => {
    const { questions } = run(id);
    expect(new Set(questions.map((q) => q.id)).size).toBe(questions.length);
    for (const q of questions) {
      expect(q.status).toBe('queued');
      expect(q.id).toBe(questionId(q.kind, q.subjectId));
      expect(q.prompt.endsWith('?')).toBe(true);
      expect(q.prompt.match(/\?/g)?.length).toBe(1);
      expect(q.prompt.length).toBeLessThan(165);
      expect(q.allowFreeText).toBe(true);
      expect(q.impactWeekly).toBeGreaterThanOrEqual(0);
      expect(Number.isInteger(q.impactWeekly)).toBe(true);
      expect(q.options.map((o) => o.key)).toEqual(QUESTION_OPTION_KEYS[q.kind].map((o) => o.key));
      for (const o of q.options) expect(o.label.length).toBeGreaterThan(0);
    }
  });

  it('Sam: Netflix and J SMITH, J SMITH first', () => {
    const { questions } = run('sam');
    expect(questions.map((q) => q.id)).toEqual(['q_p2p_in_j_smith', 'q_amount_changed_netflix']);
    expect(questions[0].prompt).toBe('You get about £200 from J SMITH most months. What is it?');
    expect(questions[0].options.map((o) => o.label)).toEqual(['Part of my income', 'Someone paying me back', 'Something else']);
    expect(questions[0].impactWeekly).toBe(4615);
    expect(questions[1].prompt).toBe('Netflix went from £10.99 to £12.99. Has the price gone up?');
  });

  it('Priya: café pay and the two music services', () => {
    const { questions } = run('priya');
    expect(questions.map((q) => q.id)).toEqual(['q_variable_income_bean_there_cafe_ltd', 'q_duplicate_sub_apple_music_spotify']);
    expect(questions[1].subjectId).toBe('APPLE MUSIC+SPOTIFY');
    expect(questions[1].prompt).toBe('You pay for Apple Music and Spotify. Do you use both?');
  });

  it('Jay: Deliveroo, Uber, K AHMED and the ASOS credit', () => {
    const { questions } = run('jay');
    expect(questions.map((q) => q.kind)).toEqual(['variable_income', 'variable_income', 'p2p_in', 'maybe_refund']);
    expect(questions[0].prompt).toBe("Your Deliveroo pay changes a lot, so I'll plan on £194 a week (your quieter weeks). OK?"); // task 6.3: two sentences
    expect(questions[1].prompt).toContain('Your Uber pay');
    expect(questions[2].subjectId).toBe('K AHMED');
    expect(questions[3].prompt).toBe('ASOS.COM paid you £45. Was it a refund?');
  });

  it('Alex: R JONES, Currys and Disney+', () => {
    const { questions } = run('alex');
    expect(questions.map((q) => q.kind)).toEqual(['p2p_out', 'large_one_off', 'missing_payment']);
    expect(questions[0].prompt).toBe("What's the £650 to R JONES each month?");
    expect(questions[1].prompt).toBe('Was the £900 at CURRYS ONLINE a one-off?');
    expect(questions[2].prompt).toBe("Disney+ (£7.99) hasn't gone out since 11 Aug. Have you cancelled it?");
  });

  it('option effects point at real streams and obligations', () => {
    for (const id of IDS) {
      const a = run(id);
      for (const q of a.questions) {
        for (const o of q.options) {
          const e = o.effect;
          if (e.type === 'set_income_status' || e.type === 'set_income_weekly') expect(a.incomes.some((s) => s.id === e.streamId)).toBe(true);
          if (e.type === 'set_obligation_status') expect(a.obligations.some((x) => x.id === e.obligationId)).toBe(true);
          if (e.type === 'mark_one_off') for (const tid of e.txnIds) expect(a.txns.some((t) => t.id === tid)).toBe(true);
        }
      }
    }
  });

  it('familiar, uncertain-free personas never ask about cash withdrawals', () => {
    for (const id of IDS) expect(run(id).questions.some((q) => q.kind === 'unknown_merchant')).toBe(false);
  });
});

describe('answered subjects are never asked again', () => {
  it('a rule on the subject removes the question', () => {
    const a = run('sam', [{ key: 'J SMITH', meaning: 'payback' }, { key: 'NETFLIX', meaning: 'bill' }]);
    expect(a.questions).toEqual([]);
  });

  it('rule keys match by slug, not exact case', () => {
    const a = run('alex', [{ key: 'r jones', meaning: 'rent' }]);
    expect(a.questions.map((q) => q.kind)).toEqual(['large_one_off', 'missing_payment']);
  });
});

describe('prior state', () => {
  it('carries asked status and askedAt, refreshes the prompt', () => {
    const first = run('sam').questions;
    const prior = first.map((q) => (q.kind === 'p2p_in' ? { ...q, prompt: 'stale', status: 'asked' as const, askedAt: '2026-11-09T09:00:00.000Z' } : q));
    const again = run('sam', [], prior).questions;
    const j = again.find((q) => q.kind === 'p2p_in')!;
    expect(j.status).toBe('asked');
    expect(j.askedAt).toBe('2026-11-09T09:00:00.000Z');
    expect(j.prompt).toBe('You get about £200 from J SMITH most months. What is it?');
    expect(nextQuestion(again)?.kind).toBe('amount_changed');
  });

  it('answered and skipped stay after the live ones and are not duplicated or re-asked', () => {
    const first = run('sam').questions;
    const prior: Question[] = first.map((q) =>
      q.kind === 'p2p_in'
        ? { ...q, status: 'answered', answer: '2', answeredAt: '2026-11-09T09:05:00.000Z' }
        : { ...q, status: 'skipped', answeredAt: '2026-11-09T09:06:00.000Z' });
    const again = run('sam', [], prior).questions;
    expect(again.map((q) => `${q.id}:${q.status}`).sort()).toEqual([
      'q_amount_changed_netflix:skipped', 'q_p2p_in_j_smith:answered',
    ]);
    expect(nextQuestion(again)).toBeUndefined();
  });

  it('answered history comes after queued even when the answered one has bigger impact', () => {
    const first = run('sam').questions;
    const prior: Question[] = first.map((q) => (q.kind === 'p2p_in' ? { ...q, status: 'answered', answer: '1', answeredAt: 'x' } : q));
    const again = run('sam', [], prior).questions;
    expect(again.map((q) => q.status)).toEqual(['queued', 'answered']);
  });

  it('keeps answered history even when the subject no longer raises anything', () => {
    const prior: Question[] = [{
      id: 'q_p2p_in_old_friend', kind: 'p2p_in', subjectId: 'OLD FRIEND', prompt: 'x?', options: [], allowFreeText: true,
      impactWeekly: 100, status: 'answered', answer: '1', answeredAt: 'x',
    }];
    const a = run('sam', [], prior);
    expect(a.questions.map((q) => q.id)).toEqual(['q_p2p_in_j_smith', 'q_amount_changed_netflix', 'q_p2p_in_old_friend']);
  });

  it('drops a stale queued question whose subject no longer raises anything', () => {
    const prior: Question[] = [{
      id: 'q_p2p_in_old_friend', kind: 'p2p_in', subjectId: 'OLD FRIEND', prompt: 'x?', options: [], allowFreeText: true,
      impactWeekly: 100, status: 'asked', askedAt: 'y',
    }];
    expect(run('sam', [], prior).questions.map((q) => q.id)).not.toContain('q_p2p_in_old_friend');
  });
});

describe('nextQuestion', () => {
  it('returns the highest-impact queued question, skipping asked ones', () => {
    const mk = (id: string, impact: number, status: Question['status']): Question =>
      ({ id, kind: 'p2p_in', subjectId: id, prompt: '?', options: [], allowFreeText: true, impactWeekly: impact, status });
    expect(nextQuestion([mk('a', 10, 'queued'), mk('b', 50, 'queued'), mk('c', 90, 'asked'), mk('d', 99, 'answered')])?.id).toBe('b');
    expect(nextQuestion([mk('c', 90, 'asked')])).toBeUndefined();
    expect(nextQuestion([])).toBeUndefined();
  });
});

describe('few_sightings (exactly two sightings of a possible cycle, not a person)', () => {
  const twice = [
    tx('2026-09-15', -3000, 'DIRECT DEBIT HARROW BOOKCLUB', 'direct_debit'),
    tx('2026-10-15', -3000, 'DIRECT DEBIT HARROW BOOKCLUB', 'direct_debit'),
  ];

  it('asks about a bill seen twice', () => {
    const q = synth(twice).questions.find((x) => x.kind === 'few_sightings');
    expect(q).toBeDefined();
    expect(q!.subjectId).toContain('HARROW');
    expect(q!.prompt).toMatch(/^I've only seen the £30 to .+ twice\. Is it a regular payment\?$/);
    expect(q!.options.map((o) => o.key)).toEqual(['1', '2']);
    expect(q!.impactWeekly).toBeGreaterThan(0);
  });

  it('asks about an income seen twice', () => {
    const q = synth([
      tx('2026-09-12', 15000, 'BACS CREDIT MARLOW TUTORING LTD', 'bacs'),
      tx('2026-10-12', 15000, 'BACS CREDIT MARLOW TUTORING LTD', 'bacs'),
    ]).questions.find((x) => x.kind === 'few_sightings');
    expect(q).toBeDefined();
    expect(q!.prompt).toMatch(/from MARLOW TUTORING LTD twice/);
  });

  it('does not ask about three sightings, or about a person', () => {
    const three = [tx('2026-08-15', -3000, 'DIRECT DEBIT HARROW BOOKCLUB', 'direct_debit'), ...twice];
    expect(kinds(synth(three).questions)).not.toContain('few_sightings');
    const person = [
      tx('2026-09-15', -3000, 'FASTER PAYMENT TO T WILSON', 'faster_payment', 'T WILSON'),
      tx('2026-10-15', -3000, 'FASTER PAYMENT TO T WILSON', 'faster_payment', 'T WILSON'),
    ];
    expect(kinds(synth(person).questions)).not.toContain('few_sightings');
  });

  it('is gone once the user has answered it', () => {
    const q = synth(twice).questions.find((x) => x.kind === 'few_sightings')!;
    expect(kinds(synth(twice, [{ key: q.subjectId, meaning: 'bill' }]).questions)).not.toContain('few_sightings');
  });
});

describe('amount_changed', () => {
  const netflix = (amounts: number[]) => amounts.map((a, k) => tx(`2026-${String(k + 5).padStart(2, '0')}-20`, -a, 'NETFLIX.COM', 'card'));

  it('asks when the latest differs by more than 15%', () => {
    const q = synth(netflix([1099, 1099, 1099, 1099, 1299, 1299])).questions.find((x) => x.kind === 'amount_changed');
    expect(q?.prompt).toBe('Netflix went from £10.99 to £12.99. Has the price gone up?');
    expect(q?.impactWeekly).toBe(46);
  });

  it('does not ask for a rise of 15% or less', () => {
    expect(kinds(synth(netflix([1099, 1099, 1099, 1099, 1199, 1199])).questions)).not.toContain('amount_changed');
  });

  it('asks about a drop, in words that fit', () => {
    const q = synth(netflix([1299, 1299, 1299, 1299, 999, 999])).questions.find((x) => x.kind === 'amount_changed');
    expect(q?.prompt).toBe('Netflix went from £12.99 to £9.99. Has the price gone down?');
    expect(q?.options[0].label).toBe('Yes, the price went down');
  });

  it('does not ask about bills that always swing (energy-style)', () => {
    const swing = [6000, 14000, 5000, 15000, 7000, 16000].map((a, k) => tx(`2026-${String(k + 5).padStart(2, '0')}-12`, -a, 'DIRECT DEBIT OCTOPUS ENERGY', 'direct_debit'));
    expect(kinds(synth(swing).questions)).not.toContain('amount_changed');
  });
});

describe('maybe_refund', () => {
  it('asks for a card credit from a merchant paid in the 60 days before it', () => {
    const q = synth([
      tx('2026-09-20', -7000, 'ZARA 0412'),
      tx('2026-10-20', 4000, 'ZARA 0412'),
    ]).questions.find((x) => x.kind === 'maybe_refund');
    expect(q?.prompt).toBe('ZARA paid you £40. Was it a refund?');
  });

  it('does not ask when the merchant was last paid more than 60 days before', () => {
    const qs = synth([tx('2026-07-01', -7000, 'ZARA 0412'), tx('2026-10-20', 4000, 'ZARA 0412')]).questions;
    expect(kinds(qs)).not.toContain('maybe_refund');
  });

  it('does not ask for a credit from a merchant never paid, or an old credit', () => {
    expect(kinds(synth([tx('2026-10-20', 4000, 'ZARA 0412')]).questions)).not.toContain('maybe_refund');
    const old = synth([tx('2026-05-01', -7000, 'ZARA 0412'), tx('2026-05-20', 4000, 'ZARA 0412')]).questions;
    expect(kinds(old)).not.toContain('maybe_refund');
  });

  it('one question for several credits from the same merchant', () => {
    const qs = synth([
      tx('2026-09-20', -7000, 'ZARA 0412'),
      tx('2026-10-01', 2000, 'ZARA 0412'),
      tx('2026-10-20', 4000, 'ZARA 0412'),
    ]).questions.filter((x) => x.kind === 'maybe_refund');
    expect(qs).toHaveLength(1);
    expect(qs[0].prompt).toContain('£40');
  });
});

describe('unknown_merchant', () => {
  const weekly = (desc: string, amount: number, weeks: number): Txn[] => {
    const out: Txn[] = [];
    for (let k = 1; k <= weeks; k++) {
      out.push(tx(new Date(Date.UTC(2026, 10, 9) - ((k - 1) * 7 + 1) * 86400000).toISOString().slice(0, 10), -amount, desc));
    }
    return out;
  };

  it('asks about an unrecognised merchant that is at least 5% of everyday spend', () => {
    const q = synth(weekly('QXZ WIDGETWORKS', 3000, 8)).questions.find((x) => x.kind === 'unknown_merchant');
    expect(q).toBeDefined();
    expect(q!.prompt).toMatch(/^You spend about £30 a week at QXZ WIDGETWORKS and I can't tell what it is\./);
    expect(q!.options.map((o) => o.label)).toEqual(['Food', 'Shopping', 'Bills', 'Other']);
    expect(q!.options[1].effect).toEqual({ type: 'recategorise', key: q!.subjectId, category: 'Shopping' });
    expect(q!.impactWeekly).toBe(3000);
  });

  it('ignores an unrecognised merchant under 5%', () => {
    expect(kinds(synth(weekly('QXZ WIDGETWORKS', 100, 3)).questions)).not.toContain('unknown_merchant');
  });

  it('ignores known merchants and cash withdrawals however large', () => {
    const cash = weekly('CASH WITHDRAWAL', 9000, 8).map((t) => ({ ...t, type: 'atm' as const }));
    expect(kinds(synth([...cash, ...weekly('COSTA COFFEE', 9000, 8)]).questions)).not.toContain('unknown_merchant');
  });

  it('stops asking once a category rule exists', () => {
    const q = synth(weekly('QXZ WIDGETWORKS', 3000, 8)).questions.find((x) => x.kind === 'unknown_merchant')!;
    const after = synth(weekly('QXZ WIDGETWORKS', 3000, 8), [{ key: q.subjectId, meaning: 'category', category: 'Shopping' }]);
    expect(kinds(after.questions)).not.toContain('unknown_merchant');
  });
});

describe('large_one_off', () => {
  it('asks about a debit over 25% of monthly income in the last 90 days', () => {
    const q = synth([tx('2026-10-10', -60000, 'BIGSHOP DIRECT')]).questions.find((x) => x.kind === 'large_one_off');
    expect(q?.prompt).toBe('Was the £600 at BIGSHOP DIRECT a one-off?');
    expect(q?.impactWeekly).toBe(Math.round(60000 / 52));
  });

  it('says "to" for a payment to someone', () => {
    const q = synth([tx('2026-10-10', -70000, 'FASTER PAYMENT TO S PATEL', 'faster_payment', 'S PATEL')]).questions.find((x) => x.kind === 'large_one_off');
    expect(q?.prompt).toBe('Was the £700 to S PATEL a one-off?');
  });

  it('does not ask at or below the threshold, or when older than 90 days', () => {
    expect(kinds(synth([tx('2026-10-10', -50000, 'BIGSHOP DIRECT')]).questions)).not.toContain('large_one_off');
    expect(kinds(synth([tx('2026-07-01', -90000, 'BIGSHOP DIRECT')]).questions)).not.toContain('large_one_off');
  });

  it('never asks about an obligation payment or a cash withdrawal', () => {
    const rent = monthly(1, -85000, 'STANDING ORDER LANDLORD LTD', 'standing_order');
    expect(kinds(synth(rent).questions)).not.toContain('large_one_off');
    expect(kinds(synth([tx('2026-10-10', -80000, 'CASH WITHDRAWAL', 'atm')]).questions)).not.toContain('large_one_off');
  });
});

describe('duplicate_sub', () => {
  it('asks about two video services too', () => {
    const q = synth([...monthly(20, -1099, 'NETFLIX.COM', 'card', 6), ...monthly(11, -799, 'DISNEY PLUS', 'card', 6)])
      .questions.find((x) => x.kind === 'duplicate_sub');
    expect(q?.subjectId).toBe('DISNEY PLUS+NETFLIX');
    expect(q?.prompt).toBe('You pay for Disney+ and Netflix. Do you use both?');
  });

  it('does not ask about a music service and a video service', () => {
    const qs = synth([...monthly(20, -1099, 'NETFLIX.COM', 'card', 6), ...monthly(11, -599, 'SPOTIFY', 'card', 6)]).questions;
    expect(kinds(qs)).not.toContain('duplicate_sub');
  });

  it('asks again only when no rule covers both', () => {
    const subs = [...monthly(20, -1099, 'NETFLIX.COM', 'card', 6), ...monthly(11, -799, 'DISNEY PLUS', 'card', 6)];
    const both = synth(subs, [{ key: 'NETFLIX', meaning: 'bill' }, { key: 'DISNEY PLUS', meaning: 'bill' }]);
    expect(kinds(both.questions)).not.toContain('duplicate_sub');
  });
});

describe('buildQuestions called directly', () => {
  it('works from detection output and a prior list', () => {
    const a = run('alex');
    const direct = buildQuestions(
      { txns: a.txns, incomes: a.incomes, obligations: a.obligations, spending: a.spending, asOf: ASOF, rules: [] },
    );
    expect(direct.map((q) => q.id)).toEqual(a.questions.map((q) => q.id));
  });
});
