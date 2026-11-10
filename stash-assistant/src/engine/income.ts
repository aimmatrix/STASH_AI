// Detect income streams from credits (PLAN.md 8.1). Pure: asOf is passed in.
//
// Kinds: salary, wages, allowance (family standing order, counted, not capped),
// student_loan (termly), gig, benefit, person (other P2P, never counted until
// answered), other.
// Status: confidence >= 0.8 -> assumed + counted. Otherwise needs_answer and not
// counted, EXCEPT gig/wages income, which is counted at its conservative
// estimate (a gig worker would otherwise get 0). Person income is never counted
// until answered. Answer rules override everything.
import { OCCURRENCES_PER_YEAR } from '../types';
import type { AnswerRule, IncomeStream, IsoDay, Pence, Txn } from '../types';
import { addDays, diffDays, formatDayMonth, weekStartOf } from '../clock';
import { lookupMerchant } from '../fixtures/merchants';
import {
  cadenceWords, coefficientOfVariation, confidenceScore, dayOfMonthOf, detectCadence, isLastWorkingDayPattern,
  isStopped, median, modeOrMedian, nextOnOrAfter, percentile,
} from './cadence';
import { isFamilyKey, isPersonToPerson, normaliseKey, slugKey, titleCaseKey } from './normalise';
import { provisionalTreatment } from './uncertain';

const STUDENT_LOAN = /\b(?:SLC|STUDENT LOAN|STUDENT FINANCE)\b/;
const GIG = /ROOFOODS|DELIVEROO|UBER BV|JUST EAT|STUART|\bBOLT\b|AMAZON FLEX|\bEVRI\b|\bDPD\b/;
// 'PIP' is a benefit only beside DWP or standing alone: 'PIP JONES' is a person.
const BENEFIT = /\b(?:DWP|HMRC|UNIVERSAL CREDIT|CHILD BENEFIT)\b|^PIP$/;
const EMPLOYER = /\b(?:LTD|LIMITED|PLC|LLP|INC)\b/;
const SALARY_WORDS = /\b(?:SALARY|PAYROLL)\b/i;

const NOT_INCOME_RULES = new Set<AnswerRule['meaning']>(['payback', 'gift', 'ignore', 'one_off']);

function ruleFor(key: string, rules: AnswerRule[]): AnswerRule | undefined {
  const slug = slugKey(key);
  let found: AnswerRule | undefined;
  for (const r of rules) {
    if (slugKey(r.key) !== slug || r.direction === 'out') continue;
    if (r.meaning === 'income' || NOT_INCOME_RULES.has(r.meaning)) found = r;
  }
  return found;
}

function mostly(txns: Txn[], pred: (t: Txn) => boolean): boolean {
  return txns.filter(pred).length * 2 > txns.length;
}

/** Median of the last 12 full weekly totals (zero weeks included) times 0.9. */
function irregularWeekly(streamTxns: Txn[], historyStart: IsoDay, asOf: IsoDay): Pence {
  const thisWeek = weekStartOf(asOf);
  const totals: number[] = [];
  for (let k = 1; k <= 12; k++) {
    const start = addDays(thisWeek, -7 * k);
    if (start < historyStart) continue;
    const end = addDays(start, 6);
    let sum = 0;
    for (const t of streamTxns) if (t.date >= start && t.date <= end) sum += t.amount;
    totals.push(sum);
  }
  return Math.round(median(totals) * 0.9);
}

const TERMLY_CYCLE_DAYS = 400;

/** Month-of-year -> day-of-month of the most recent payment in each month. */
function termlyCycle(days: IsoDay[], lastSeen: IsoDay): Map<number, number> {
  const cycle = new Map<number, number>();
  for (const d of days) {
    if (diffDays(d, lastSeen) > TERMLY_CYCLE_DAYS) continue;
    cycle.set(Number(d.slice(5, 7)), dayOfMonthOf(d));
  }
  return cycle;
}

/** The first payment strictly after `day` that the Sep/Jan/Apr-style cycle expects. */
function nextTermlyAfter(cycle: Map<number, number>, day: IsoDay): IsoDay | undefined {
  if (cycle.size < 3) return undefined;
  const y = Number(day.slice(0, 4));
  let best: IsoDay | undefined;
  for (const year of [y, y + 1]) {
    for (const [month, dom] of cycle) {
      const dim = new Date(Date.UTC(year, month, 0)).getUTCDate();
      const cand = `${year}-${String(month).padStart(2, '0')}-${String(Math.min(dom, dim)).padStart(2, '0')}`;
      if (cand > day && (!best || cand < best)) best = cand;
    }
  }
  return best;
}

export function detectIncome(txns: Txn[], asOf: IsoDay, rules: AnswerRule[] = []): IncomeStream[] {
  const all = txns.filter((t) => t.date <= asOf);
  const historyStart = all.reduce<IsoDay>((min, t) => (t.date < min ? t.date : min), asOf);

  const groups = new Map<string, Txn[]>();
  for (const t of all) {
    if (t.amount <= 0) continue;
    if (t.type === 'transfer_own' || t.type === 'refund') continue;
    if (t.type === 'card') continue; // a card credit is a merchant refund, not income
    const key = normaliseKey(t);
    if (!key) continue;
    const list = groups.get(key);
    if (list) list.push(t);
    else groups.set(key, [t]);
  }

  const streams: IncomeStream[] = [];
  for (const [key, list] of groups) {
    const g = [...list].sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
    const p2p = mostly(g, isPersonToPerson);
    if (g.length < 2 && !p2p) continue; // a single credit is not a stream (unless it is a person)

    const dates = g.map((t) => t.date);
    const amounts = g.map((t) => t.amount);
    const lastSeen = dates[dates.length - 1];
    const latest = g[g.length - 1].amount;
    let cad = detectCadence(dates, { keyHint: key });
    // Two payments from a person are not a cycle: ask about them, do not project them.
    if (p2p && !isFamilyKey(key) && g.length < 3) cad = { ...cad, cadence: 'irregular', regularity: 0 };
    const cv = coefficientOfVariation(amounts);
    const typicalAmount = Math.round(median(amounts));
    const info = lookupMerchant(key) ?? lookupMerchant(g[g.length - 1].description);
    const family = p2p && isFamilyKey(key);
    const regularCadence = cad.cadence !== 'irregular';

    // --- kind ---
    let kind: IncomeStream['kind'];
    const salaryWord = g.some((t) => SALARY_WORDS.test(t.description));
    if (STUDENT_LOAN.test(key) || info?.kind === 'student_loan') kind = 'student_loan';
    else if (info?.kind === 'gig' || GIG.test(key)) kind = 'gig';
    else if (!p2p && (info?.kind === 'benefit' || BENEFIT.test(key))) kind = 'benefit';
    else if (family && regularCadence) kind = 'allowance';
    else if (p2p) kind = 'person';
    else if (salaryWord) kind = 'salary';
    else if (EMPLOYER.test(key)) {
      const fixed = cv < 0.05 && (cad.cadence === 'monthly' || cad.cadence === 'four_weekly');
      kind = fixed && g.every((t) => t.type === 'bacs') ? 'salary' : 'wages';
    } else kind = 'other';

    // --- pattern ---
    // Gig pay is irregular by nature: a weekly payout with missed weeks has a
    // wider spread than the per-payment CV shows, so only a fixed amount is 'fixed'.
    let pattern: IncomeStream['pattern'] =
      cad.cadence === 'irregular' ? 'irregular' : cv < 0.05 ? 'fixed' : cv <= 0.35 ? 'variable' : 'irregular';
    if (kind === 'gig' && pattern === 'variable') pattern = 'irregular';

    // --- timing ---
    const lastWorkingDay = cad.cadence === 'monthly' && isLastWorkingDayPattern(dates);
    const dom = ['monthly', 'quarterly', 'yearly'].includes(cad.cadence)
      ? Math.round(modeOrMedian(dates.map(dayOfMonthOf)))
      : undefined;
    const cycle = cad.cadence === 'termly' ? termlyCycle(dates, lastSeen) : undefined;
    let nextExpected: IsoDay | undefined;
    if (cycle && cycle.size >= 3) nextExpected = nextTermlyAfter(cycle, addDays(asOf, -1));
    else if (regularCadence) {
      nextExpected = nextOnOrAfter(lastSeen, cad.cadence, asOf, {
        dayOfMonth: dom, lastWorkingDay, intervalDays: cad.intervalDays,
        previousWorkingDay: cad.cadence === 'monthly' && dom !== undefined && dom >= 28,
      });
    }
    const stopped = isStopped(lastSeen, asOf, cad.cadence, cad.intervalDays);
    if (stopped) nextExpected = undefined;

    // --- conservative weekly estimate ---
    let weeklyEstimate: Pence;
    if (kind === 'student_loan' && cad.cadence === 'termly') {
      const nextAfterLast = cycle ? nextTermlyAfter(cycle, lastSeen) : undefined;
      const spanDays = nextAfterLast ? diffDays(lastSeen, nextAfterLast) : 122;
      weeklyEstimate = Math.round(latest / Math.max(1, Math.round(spanDays / 7)));
    } else if (pattern === 'fixed' && regularCadence) {
      weeklyEstimate = Math.round((typicalAmount * OCCURRENCES_PER_YEAR[cad.cadence as Exclude<typeof cad.cadence, 'irregular'>]) / 52);
    } else if (pattern === 'variable' && regularCadence) {
      weeklyEstimate = Math.round((percentile(amounts, 0.25) * OCCURRENCES_PER_YEAR[cad.cadence as Exclude<typeof cad.cadence, 'irregular'>]) / 52);
    } else if (kind === 'person') {
      // Not counted, but the question needs a sensible "how far could this move the budget".
      const weeks = Math.max(4, diffDays(dates[0], asOf) / 7);
      weeklyEstimate = Math.round((0.9 * amounts.reduce((a, b) => a + b, 0)) / weeks);
    } else {
      weeklyEstimate = irregularWeekly(g, historyStart, asOf);
    }

    // --- confidence ---
    const confidence = confidenceScore({
      regularity: cad.regularity, amounts, sightings: g.length, lastSeen, asOf,
      intervalDays: cad.intervalDays, knownMerchant: !!info, p2p: p2p && kind !== 'allowance',
    });

    // --- reasons ---
    const reasons: string[] = [`${g.length} payments, ${cadenceWords(cad.cadence)}`];
    if (pattern === 'fixed') reasons.push('The amount stays the same');
    else if (pattern === 'variable') reasons.push('The amount changes a little each time');
    else reasons.push('The amount changes a lot');
    if (lastWorkingDay) reasons.push('Paid on the last working day of the month');
    if (kind === 'allowance') reasons.push('A regular payment from family');
    if (kind === 'person') reasons.push('Comes from a person, so it could be income, paying back or a gift');
    if (stopped) reasons.push(`Last paid ${formatDayMonth(lastSeen)}, so it may have stopped`);

    // --- status ---
    let status: IncomeStream['status'];
    let counted: boolean;
    const rule = ruleFor(key, rules);
    if (rule?.meaning === 'income') {
      status = 'confirmed'; counted = true;
      if (rule.weeklyEstimate !== undefined) weeklyEstimate = rule.weeklyEstimate;
      reasons.push('You told me this is income');
    } else if (rule) {
      status = 'excluded'; counted = false;
      reasons.push(`You told me this is not income (${rule.meaning.replace('_', ' ')})`);
    } else if (kind === 'person' || stopped) {
      // Uncertain money in is not income until answered (UNCERTAIN_MONEY_RULE, engine/uncertain.ts).
      status = 'needs_answer'; counted = provisionalTreatment('in') === 'count';
    } else if (confidence >= 0.8) {
      status = 'assumed'; counted = true;
    } else if (kind === 'gig' || kind === 'wages') {
      status = 'assumed'; counted = true;
      reasons.push('Planning on the low end until you tell me more');
    } else {
      status = 'needs_answer'; counted = false;
    }

    const label = incomeLabel(kind, key, info?.label);
    const stream: IncomeStream = {
      id: `inc_${slugKey(key)}`, key, label, kind,
      cadence: cad.cadence, pattern, typicalAmount, weeklyEstimate,
      txnIds: g.map((t) => t.id), confidence, status, counted, reasons,
    };
    if (dom !== undefined) stream.dayOfMonth = dom;
    if (nextExpected) stream.nextExpected = nextExpected;
    streams.push(stream);
  }

  return streams.sort((a, b) =>
    Number(b.counted) - Number(a.counted) || b.weeklyEstimate - a.weeklyEstimate || a.id.localeCompare(b.id));
}

function incomeLabel(kind: IncomeStream['kind'], key: string, merchantLabel?: string): string {
  switch (kind) {
    case 'salary': return `Salary from ${key}`;
    case 'wages': return `Wages from ${key}`;
    case 'allowance': return `Money from ${titleCaseKey(key)}`;
    case 'student_loan': return 'Student loan';
    case 'gig': return merchantLabel ?? titleCaseKey(key);
    case 'benefit': return merchantLabel ?? titleCaseKey(key);
    default: return titleCaseKey(key);
  }
}
