// Entry point: bank history -> Analysis. INTERIM version written by the
// orchestrator so wave-2 work can integrate; WP5 replaces the body (adds
// questions and answer rules) and keeps these exported signatures.
import type { AnswerRule, Analysis, IsoDay, Pence, Question, Txn } from '../types';
import { diffDays } from '../clock';
import { categoriseAll } from './categorise';
import { detectIncome } from './income';
import { detectObligations } from './recurring';
import { spendingProfile, usualWeek } from './spending';

export interface AnalyseInput {
  txns: Txn[];
  asOf: IsoDay;
  rules?: AnswerRule[];
  prior?: Question[]; // persisted question state; statuses are carried over by question id
}

export function analyse(i: AnalyseInput): Analysis {
  const rules = i.rules ?? [];
  const txns = categoriseAll(i.txns.filter((t) => t.date < i.asOf || t.date === i.asOf), rules);
  const incomes = detectIncome(txns, i.asOf, rules);
  const incomeWeekly = incomes.filter((s) => s.counted).reduce((s, x) => s + x.weeklyEstimate, 0);
  const obligations = detectObligations(txns, i.asOf, { rules, incomeWeekly });
  const spending = spendingProfile(txns, obligations, i.asOf);
  const first = txns.reduce<IsoDay | undefined>((m, t) => (!m || t.date < m ? t.date : m), undefined);
  return {
    asOf: i.asOf,
    historyDays: first ? diffDays(first, i.asOf) : 0,
    txns,
    incomes,
    obligations,
    spending,
    questions: [],
    rules,
  };
}

/** Txn ids of every detected obligation payment (they never count as everyday spending). */
export function obligationTxnIds(a: Analysis): Set<string> {
  return new Set(a.obligations.flatMap((o) => o.txnIds));
}

/** Usual everyday spend per week, as used for `tight` and goal checks. */
export function usualWeekOf(a: Analysis): Pence {
  return usualWeek(a.txns, a.obligations, a.asOf);
}
