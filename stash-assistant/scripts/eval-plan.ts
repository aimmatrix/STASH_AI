// npm run eval:plan
// Task 12.1's accuracy check for the category plan (src/engine/categoryPlan.ts). OFFLINE: fixtures only, no network, no model,
// no key read, nothing stored. For the four demo people (src/fixtures/personas) and the plan fixtures (src/fixtures/planHistories:
// a lumpy fortnightly shopper, a gig worker in naira, a thin three-week history) it prints the plan built today and backtestPlan's
// score over the last 4, the last 6 (run 8, question 173: the owner's "at least 6 weeks") and the last 20 full weeks: the median error per category-week and the share within 20%, beside the naive
// "mean of all weeks" plan scored on the same category-weeks. Each build chooses its methods only on weeks before the window scored.
// One table is one draw, and one draw is luck either way (task 12.1 review): so it also prints a multi-draw summary, the 20-week
// engine / naive ratio over many draws of each fixture (the lumpy shopper and the gig worker with other seeds, the demo people on
// seven Mondays), and for the lumpy shopper the two results that hold on every draw (the next 4 weeks, and Shopping, whose one-off
// spike is set aside).
import { fileURLToPath } from 'node:url';
import { analyse, obligationTxnIds, usualWeekOf } from '../src/engine/analyse';
import { planWeek } from '../src/engine/budget';
import {
  BACKTEST_LONG_WEEKS, BACKTEST_MID_WEEKS, BACKTEST_WEEKS, backtestPlan, buildCategoryPlan, type BacktestScore, type CategoryPlanBuild, type PlanBacktest,
} from '../src/engine/categoryPlan';
import { PERSONA_LIST } from '../src/fixtures/personas';
import { GIG_SEED, LUMPY_SEED, PLAN_FIXTURES, gigWorkerWith, lumpyShopperWith } from '../src/fixtures/planHistories';
import { formatIn } from '../src/money';
import { addDays } from '../src/clock';
import type { CurrencyCode, IsoDay, PlanCategory, Txn } from '../src/types';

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
  /** Scored over the last BACKTEST_MID_WEEKS (6) weeks (run 8, question 173). */
  mid: PlanBacktest;
  /** Scored over the last BACKTEST_LONG_WEEKS (20) weeks. */
  long: PlanBacktest;
}

function rowFor(id: string, label: string, currency: CurrencyCode, history: Txn[], asOf: IsoDay): EvalPlanRow {
  const a = analyse({ txns: history, asOf });
  const week = planWeek({ incomes: a.incomes, obligations: a.obligations, goals: [], today: asOf, usualWeek: usualWeekOf(a) });
  const common = { txns: a.txns, obligationTxnIds: obligationTxnIds(a), today: asOf, currency, rules: a.rules };
  const build = buildCategoryPlan({ ...common, weeklyFigure: week.budget });
  const short = backtestPlan({ ...common, weeks: BACKTEST_WEEKS });
  const mid = backtestPlan({ ...common, weeks: BACKTEST_MID_WEEKS });
  const long = backtestPlan({ ...common, weeks: BACKTEST_LONG_WEEKS });
  return { id, label, currency, weeklyFigure: week.budget, build, short, mid, long };
}

function backtestsFor(history: Txn[], asOf: IsoDay, currency: CurrencyCode): { short: PlanBacktest; long: PlanBacktest } {
  const a = analyse({ txns: history, asOf });
  const common = { txns: a.txns, obligationTxnIds: obligationTxnIds(a), today: asOf, currency, rules: a.rules };
  return { short: backtestPlan({ ...common, weeks: BACKTEST_WEEKS }), long: backtestPlan({ ...common, weeks: BACKTEST_LONG_WEEKS }) };
}

// ---- many draws ------------------------------------------------------------------------------------------------------------------

/** The other seeds each seeded fixture is drawn with, besides its default. */
export const LUMPY_DRAW_SEEDS: readonly number[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
export const GIG_DRAW_SEEDS: readonly number[] = [1, 2, 3, 4, 5, 6, 7, 8];
/** The demo people are drawn on seven consecutive Mondays ending EVAL_PLAN_AS_OF. */
export const PERSONA_DRAW_MONDAYS: readonly IsoDay[] = Array.from({ length: 7 }, (_, k) => addDays(EVAL_PLAN_AS_OF, -7 * (6 - k)));

/** One category's error over a window: the median and the mean of its cells, engine and naive. */
export interface CategoryError { engine: number; naive: number; engineMean: number; naiveMean: number }

/** One category's error over a window (null when it has no cells). */
function categoryError(b: PlanBacktest, category: PlanCategory): CategoryError | null {
  const cells = b.weeks.flatMap((w) => w.engine.map((c, n) => ({ c, naive: w.naive[n] }))).filter((x) => x.c.category === category);
  if (cells.length === 0) return null;
  const med = (xs: number[]) => {
    const s = [...xs].sort((p, q) => p - q);
    const m = Math.floor(s.length / 2);
    return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
  };
  const avg = (xs: number[]) => xs.reduce((t, x) => t + x, 0) / xs.length;
  return {
    engine: med(cells.map((x) => x.c.errorMinor)), naive: med(cells.map((x) => x.naive.errorMinor)),
    engineMean: avg(cells.map((x) => x.c.errorMinor)), naiveMean: avg(cells.map((x) => x.naive.errorMinor)),
  };
}

const ratioOf = (b: PlanBacktest): number | null =>
  (b.engine.medianErrorMinor === null || !b.naive.medianErrorMinor ? null : b.engine.medianErrorMinor / b.naive.medianErrorMinor);

export interface PlanDraw {
  fixture: string;
  /** 'seed 7101' or 'Monday 2026-11-09'. */
  draw: string;
  /** 20-week engine / naive median error (null when nothing was scored). */
  ratio20: number | null;
  /** 4-week engine and naive median errors. */
  engine4: number | null;
  naive4: number | null;
  /** Shopping's own error over the 4 and the 20 weeks (null when Shopping was never a plan category). */
  shopping4: CategoryError | null;
  shopping20: CategoryError | null;
}

function drawOf(fixture: string, draw: string, history: Txn[], asOf: IsoDay, currency: CurrencyCode): PlanDraw {
  const { short, long } = backtestsFor(history, asOf, currency);
  return {
    fixture, draw, ratio20: ratioOf(long), engine4: short.engine.medianErrorMinor, naive4: short.naive.medianErrorMinor,
    shopping4: categoryError(short, 'Shopping'), shopping20: categoryError(long, 'Shopping'),
  };
}

/** Every draw, in a fixed order. Deterministic. */
export function evalPlanDraws(): PlanDraw[] {
  const draws: PlanDraw[] = [];
  for (const p of PERSONA_LIST) {
    for (const monday of PERSONA_DRAW_MONDAYS) draws.push(drawOf(p.id, `Monday ${monday}`, p.history(monday), monday, 'GBP'));
  }
  for (const seed of [LUMPY_SEED, ...LUMPY_DRAW_SEEDS]) {
    const f = lumpyShopperWith(seed);
    draws.push(drawOf(f.id, `seed ${seed}`, f.history(), f.asOf, f.currency));
  }
  for (const seed of [GIG_SEED, ...GIG_DRAW_SEEDS]) {
    const f = gigWorkerWith(seed);
    draws.push(drawOf(f.id, `seed ${seed}`, f.history(), f.asOf, f.currency));
  }
  return draws;
}

export interface DrawSummary {
  fixture: string;
  draws: number;
  /** Over the draws: the median, worst (highest) and best (lowest) 20-week engine / naive ratio. */
  medianRatio: number;
  worstRatio: number;
  bestRatio: number;
  /** The share of draws where the engine's 20-week error is at or under the naive plan's. */
  atOrUnderShare: number;
}

/** One row per fixture, then 'all' (every draw of every fixture pooled). */
export function summariseDraws(draws: readonly PlanDraw[]): DrawSummary[] {
  const out: DrawSummary[] = [];
  for (const fixture of [...new Set(draws.map((d) => d.fixture)), 'all']) {
    const ratios = draws.filter((d) => (fixture === 'all' || d.fixture === fixture) && d.ratio20 !== null)
      .map((d) => d.ratio20 as number).sort((a, b) => a - b);
    if (ratios.length === 0) continue;
    const m = Math.floor(ratios.length / 2);
    out.push({
      fixture,
      draws: ratios.length,
      medianRatio: ratios.length % 2 ? ratios[m] : (ratios[m - 1] + ratios[m]) / 2,
      worstRatio: ratios[ratios.length - 1],
      bestRatio: ratios[0],
      atOrUnderShare: ratios.filter((r) => r <= 1).length / ratios.length,
    });
  }
  return out;
}

export function formatDrawSummary(summary: readonly DrawSummary[], draws: readonly PlanDraw[]): string {
  const head = ['fixture', 'draws', 'median 20w ratio', 'worst', 'best', 'engine <= naive'];
  const body = summary.map((s) => [
    s.fixture, String(s.draws), s.medianRatio.toFixed(2), s.worstRatio.toFixed(2), s.bestRatio.toFixed(2), `${Math.round(s.atOrUnderShare * 100)}%`,
  ]);
  const lines = [head, ...body];
  const widths = head.map((_, n) => Math.max(...lines.map((l) => l[n].length)));
  const fmt = (l: string[]) => `| ${l.map((c, n) => c.padEnd(widths[n])).join(' | ')} |`;
  const lumpy = draws.filter((d) => d.fixture === 'lumpy');
  const next4 = lumpy.filter((d) => d.engine4 !== null && d.naive4 !== null && d.engine4 < d.naive4).length;
  const under = (pick: (d: PlanDraw) => boolean) => lumpy.filter(pick).length;
  const s4 = under((d) => d.shopping4 !== null && d.shopping4.engine < d.shopping4.naive);
  const s20mean = under((d) => d.shopping20 !== null && d.shopping20.engineMean < d.shopping20.naiveMean);
  const s20median = under((d) => d.shopping20 !== null && d.shopping20.engine < d.shopping20.naive);
  return [
    fmt(head), `|${widths.map((w) => '-'.repeat(w + 2)).join('|')}|`, ...body.map(fmt),
    `Lumpy shopper, next 4 weeks: engine under naive on ${next4} of ${lumpy.length} draws.`,
    `Lumpy shopper, Shopping (one-off spike set aside): engine under naive on ${s4} of ${lumpy.length} draws over the next 4 weeks;`,
    `  over 20 weeks on ${s20mean} of ${lumpy.length} by mean error, ${s20median} of ${lumpy.length} by median error.`,
  ].join('\n');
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
    '6w weeks', '6w cells', '6w engine', '6w naive', '6w ratio', '6w eng 20%', '6w naive 20%',
    '20w weeks', '20w cells', '20w engine', '20w naive', '20w ratio', '20w eng 20%', '20w naive 20%',
  ];
  const ratio = (b: PlanBacktest): string => (b.engine.medianErrorMinor === null || !b.naive.medianErrorMinor
    ? '-' : (b.engine.medianErrorMinor / b.naive.medianErrorMinor).toFixed(2));
  const body = rows.map((r) => [
    r.id, formatIn(r.currency, r.weeklyFigure), statusText(r),
    String(r.short.engine.cells), err(r.currency, r.short.engine), err(r.currency, r.short.naive),
    pct(r.short.engine.withinShare), pct(r.short.naive.withinShare),
    String(r.mid.scoredWeeks), String(r.mid.engine.cells), err(r.currency, r.mid.engine), err(r.currency, r.mid.naive), ratio(r.mid),
    pct(r.mid.engine.withinShare), pct(r.mid.naive.withinShare),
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
  console.log(`Category plan accuracy (backtestPlan: the last ${BACKTEST_WEEKS}, ${BACKTEST_MID_WEEKS} and ${BACKTEST_LONG_WEEKS} full weeks before ${EVAL_PLAN_AS_OF}, each built from the weeks before it;`);
  console.log('methods chosen only on weeks before the window scored). Error = median |forecast of a usual week - what was spent| per');
  console.log('category-week. Naive = mean of all weeks, same category-weeks. Ratio = engine / naive. The 4-week columns are noise.');
  console.log(formatEvalPlan(rows));
  const draws = evalPlanDraws();
  console.log('');
  console.log(`Many draws (20-week engine / naive ratio; lumpy: seeds ${LUMPY_SEED}, ${LUMPY_DRAW_SEEDS.join(', ')}; gig: seeds ${GIG_SEED}, ${GIG_DRAW_SEEDS.join(', ')};`);
  console.log(`the demo people on the Mondays ${PERSONA_DRAW_MONDAYS[0]} to ${PERSONA_DRAW_MONDAYS[PERSONA_DRAW_MONDAYS.length - 1]}):`);
  console.log(formatDrawSummary(summariseDraws(draws), draws));
  return 0;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) process.exit(main());
