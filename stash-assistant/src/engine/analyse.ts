// Entry point: bank history -> Analysis (detection + questions). Pure and fast:
// it runs on every message.
//
// Answer rules are re-applied on every run. Anything the user called a
// one-off (rule meaning 'one_off') is kept out of the everyday spending
// profile and the usual week, so a £900 Currys purchase never inflates
// "what you usually spend".
import type { AnswerRule, Analysis, IsoDay, Pence, Question, Txn } from '../types';
import { diffDays } from '../clock';
import { categoriseAll } from './categorise';
import { detectIncome } from './income';
import { resolveMoves } from './moves';
import { matchRefunds } from './refunds';
import { normaliseKey, slugKey } from './normalise';
import { buildQuestions } from './questions';
import { detectObligations } from './recurring';
import { spendingProfile, usualWeek } from './spending';

export interface AnalyseInput {
  txns: Txn[];
  asOf: IsoDay;
  rules?: AnswerRule[];
  prior?: Question[]; // persisted question state; statuses are carried over by question id
  /** The chat asks one question for all the pay that changes a lot (engine/questions.ts mergeVariableIncome). */
  mergeVariableIncome?: boolean;
  /** PEOPLE_MONEY_ENABLED=1 (engine/income.ts PEOPLE_MONEY_RULE): money from people is asked about, and planned, together. */
  peopleMoney?: boolean;
}

/** Money-out txns whose payee the user has called a one-off. */
function withoutOneOffs(txns: Txn[], rules: AnswerRule[]): Txn[] {
  const oneOffs = rules.filter((r) => r.meaning === 'one_off' && r.direction !== 'in');
  if (!oneOffs.length) return txns;
  // A rule that names its txns removes exactly those; a legacy rule (no ids) removes the payee.
  const ids = new Set(oneOffs.flatMap((r) => r.txnIds ?? []));
  const keys = new Set(oneOffs.filter((r) => !r.txnIds?.length).map((r) => slugKey(r.key)));
  return txns.filter((t) => t.amount >= 0 || (!ids.has(t.id) && !keys.has(slugKey(normaliseKey(t)))));
}

export function analyse(i: AnalyseInput): Analysis {
  const rules = i.rules ?? [];
  // Moves between the user's own accounts and a card's own payments are told apart first (engine/moves.ts), and a refund is matched to its purchase (engine/refunds.ts).
  const txns = categoriseAll(matchRefunds(resolveMoves(i.txns.filter((t) => t.date <= i.asOf), i.asOf, rules)), rules);
  const incomes = detectIncome(txns, i.asOf, rules, i.peopleMoney ? { peopleMoney: true } : {});
  const incomeWeekly = incomes.filter((s) => s.counted).reduce((s, x) => s + x.weeklyEstimate, 0);
  const obligations = detectObligations(txns, i.asOf, { rules, incomeWeekly });
  const spending = spendingProfile(withoutOneOffs(txns, rules), obligations, i.asOf);
  const first = txns.reduce<IsoDay | undefined>((m, t) => (!m || t.date < m ? t.date : m), undefined);
  const questions = buildQuestions({ txns, incomes, obligations, spending, asOf: i.asOf, rules, ...(i.mergeVariableIncome ? { mergeVariableIncome: true } : {}), ...(i.peopleMoney ? { peopleMoney: true } : {}) }, i.prior);
  return {
    asOf: i.asOf,
    historyDays: first ? diffDays(first, i.asOf) : 0,
    txns,
    incomes,
    obligations,
    spending,
    questions,
    rules,
  };
}

/**
 * Txn ids of obligation payments that are set aside or still in question (they
 * never count as everyday spending). An obligation the user has taken out
 * ('excluded') no longer hides its payments: they count as spending again.
 */
export function obligationTxnIds(a: Analysis): Set<string> {
  return new Set(a.obligations.filter((o) => o.status !== 'excluded').flatMap((o) => o.txnIds));
}

/** Usual everyday spend per week, as used for `tight` and goal checks. One-offs are left out. */
export function usualWeekOf(a: Analysis): Pence {
  return usualWeek(withoutOneOffs(a.txns, a.rules), a.obligations, a.asOf);
}
