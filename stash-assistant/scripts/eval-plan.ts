// npm run eval:plan
// Task 12.1's accuracy check for the category plan (src/engine/categoryPlan.ts). OFFLINE: fixtures only, no network, no model,
// no key read, nothing stored. For the four demo people (src/fixtures/personas) and the plan fixtures (src/fixtures/planHistories:
// a lumpy fortnightly shopper, a gig worker in naira, a thin three-week history) it prints the plan built today and backtestPlan's
// score over the last 4 and the last 20 full weeks: the median error per category-week and the share within 20%, beside the naive
// "mean of all weeks" plan scored on the same category-weeks. Each build chooses its methods only on weeks before the window scored.
// The 4-week score is shown but is noise on synthetic weeks (about 20 category-weeks); the 20-week score is the bar.
import { fileURLToPath } from 'node:url';
import { analyse, obligationTxnIds, usualWeekOf } from '../src/engine/analyse';
import { planWeek } from '../src/engine/budget';
import {
  BACKTEST_LONG_WEEKS, BACKTEST_WEEKS, backtestPlan, buildCategoryPlan, type BacktestScore, type CategoryPlanBuild, type PlanBacktest,
} from '../src/engine/categoryPlan';
import { PERSONA_LIST } from '../src/fixtures/personas';
import { PLAN_FIXTURES } from '../src/fixtures/planHistories';
import { formatIn } from '../src/money';
import type { CurrencyCode, IsoDay, Txn } from '../src/types';

/** The demo people are read on the same Monday as test/detection.personas.spec.ts. */
export const EVAL_PLAN_AS_OF: IsoDay = '2026-11-09';

export interface EvalPlanRow {
  id: string;
  label: string;
  currency: CurrencyCode;
  weeklyFigure: number;
  build: CategoryPlanBuild;
  /** Scored over the last BACKTEST_WEEKS (4) weeks: shown, noisy. */
  short: PlanBacktest;
  /** Scored over the last BACKTEST_LONG_WEEKS (20) weeks: the accuracy bar. */
  long: PlanBacktest;
}

function rowFor(id: string, label: string, currency: CurrencyCode, history: Txn[], asOf: IsoDay): EvalPlanRow {
  const a = analyse({ txns: history, asOf });
  const week = planWeek({ incomes: a.incomes, obligations: a.obligations, goals: [], today: asOf, usualWeek: usualWeekOf(a) });
  const common = { txns: a.txns, obligationTxnIds: obligationTxnIds(a), today: asOf, currency, rules: a.rules };
  const build = buildCategoryPlan({ ...common, weeklyFigure: week.budget });
  const short = backtestPlan({ ...common, weeks: BACKTEST_WEEKS });
  const long = backtestPlan({ ...common, weeks: BACKTEST_LONG_WEEKS });
  return { id, label, currency, weeklyFigure: week.budget, build, short, long };
}

/** Every row of the table, in a fixed order: the four demo people, then the plan fixtures. Deterministic. */
export function evalPlan(): EvalPlanRow[] {
  const rows: EvalPlanRow[] = [];
  for (const p of PERSONA_LIST) rows.push(rowFor(p.id, `${p.name}: ${p.blurb}`, 'GBP', p.history(EVAL_PLAN_AS_OF), EVAL_PLAN_AS_OF));
  for (const f of PLAN_FIXTURES) rows.push(rowFor(f.id, f.label, f.currency, f.history(), f.asOf));
  return rows;
}

const pct = (s: number | null): string => (s === null ? '-' : `${Math.round(s * 100)}%`);
const err = (c: CurrencyCode, s: BacktestScore): string => (s.medianErrorMinor === null ? '-' : formatIn(c, s.medianErrorMinor));

function statusText(r: EvalPlanRow): string {
  const b = r.build;
  if (b.plan.status === 'need_more_history') return `need more history (${b.plan.basis.weeks} wk, ${b.weeksNeeded} more)`;
  if (b.plan.status === 'over') return `over by ${formatIn(r.currency, b.overByMinor)}`;
  if (b.plan.status === 'no_history') return 'no history';
  return `ready, ${b.plan.targets.length} targets${b.plan.spareMinor ? `, ${formatIn(r.currency, b.plan.spareMinor)} spare` : ''}`;
}

export function formatEvalPlan(rows: EvalPlanRow[]): string {
  const head = [
    'fixture', 'week', 'plan today',
    '4w cells', '4w engine', '4w naive', '4w eng 20%', '4w naive 20%',
    '20w weeks', '20w cells', '20w engine', '20w naive', '20w ratio', '20w eng 20%', '20w naive 20%',
  ];
  const ratio = (b: PlanBacktest): string => (b.engine.medianErrorMinor === null || !b.naive.medianErrorMinor
    ? '-' : (b.engine.medianErrorMinor / b.naive.medianErrorMinor).toFixed(2));
  const body = rows.map((r) => [
    r.id, formatIn(r.currency, r.weeklyFigure), statusText(r),
    String(r.short.engine.cells), err(r.currency, r.short.engine), err(r.currency, r.short.naive),
    pct(r.short.engine.withinShare), pct(r.short.naive.withinShare),
    String(r.long.scoredWeeks), String(r.long.engine.cells), err(r.currency, r.long.engine), err(r.currency, r.long.naive), ratio(r.long),
    pct(r.long.engine.withinShare), pct(r.long.naive.withinShare),
  ]);
  const lines = [head, ...body];
  const widths = head.map((_, n) => Math.max(...lines.map((l) => l[n].length)));
  const fmt = (l: string[]) => `| ${l.map((c, n) => c.padEnd(widths[n])).join(' | ')} |`;
  return [fmt(head), `|${widths.map((w) => '-'.repeat(w + 2)).join('|')}|`, ...body.map(fmt)].join('\n');
}

function main(): number {
  const rows = evalPlan();
  console.log(`Category plan accuracy (backtestPlan: the last ${BACKTEST_WEEKS} and ${BACKTEST_LONG_WEEKS} full weeks before ${EVAL_PLAN_AS_OF}, each built from the weeks before it;`);
  console.log('methods chosen only on weeks before the window scored). Error = median |forecast of a usual week - what was spent| per');
  console.log('category-week. Naive = mean of all weeks, same category-weeks. Ratio = engine / naive. The 4-week columns are noise.');
  console.log(formatEvalPlan(rows));
  return 0;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) process.exit(main());
