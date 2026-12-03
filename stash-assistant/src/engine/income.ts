// Detect income streams from credits (PLAN.md section 2). Pure: asOf is passed in.
//
// Kinds: salary, wages, allowance (family standing order, counted, not capped),
// student_loan (termly), gig, benefit, person (other P2P, never counted until
// answered), other.
// Status: confidence >= 0.8 -> assumed + counted. Otherwise needs_answer and not
// counted, EXCEPT gig/wages income, which is counted at its conservative
// estimate (a gig worker would otherwise get 0). Person income is never counted
// until answered. Answer rules override everything.
//
// Edge cases (task 2.3): pay that is due on a rule rather than every N days (the last Friday, the last working day, the 1st
// moved early) is monthly (cadence.ts monthlyAnchorFor); pay with no rhythm (freelance) is planned on a low calendar month, not
// a weekly median that is zero (irregularMonthlyWeekly); ONE clearly pay-like credit is kept and asked about (singleSalaryLike).
import { OCCURRENCES_PER_YEAR } from '../types';
import type { AnswerRule, IncomeStream, IsoDay, Pence, Txn } from '../types';
import { addDays, diffDays, formatDayMonth, weekStartOf } from '../clock';
import { lookupMerchant } from '../fixtures/merchants';
import {
  cadenceWords, coefficientOfVariation, confidenceScore, dayOfMonthOf, detectCadence, isLastWorkingDayPattern,
  detectCadenceByInterval, isStopped, median, modeOrMedian, monthlyAnchorFor, nextOnOrAfter, percentile,
} from './cadence';
import { REFUND_WORDS, isFamilyKey, isPersonToPerson, merchantName, normaliseKey, slugKey, titleCaseKey } from './normalise';
import { namesInstitution } from './moves';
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

// Kinds whose irregular pay is planned by calendar month (freelance and other pay with no rhythm). Gig platforms keep the weekly
// median above, and so does pay that comes every week: most of its weeks are not zero.
const MONTHLY_PLAN_KINDS = new Set<IncomeStream['kind']>(['salary', 'wages', 'other']);
const PLAN_MONTHS = 6;

const monthOf = (day: IsoDay): string => day.slice(0, 7);

/**
 * The full calendar months to plan on: the last 6 before asOf's month that begin on or after the history's first day (a month the
 * history only partly covers would look like a low month). Oldest first, as 'YYYY-MM'.
 */
function planMonths(historyStart: IsoDay, asOf: IsoDay): string[] {
  const [hy, hm, hd] = historyStart.split('-').map(Number);
  const [ay, am] = asOf.split('-').map(Number);
  const firstIdx = hd === 1 ? hy * 12 + (hm - 1) : hy * 12 + hm; // the 1st of the month is the only day that starts a full one
  const lastIdx = ay * 12 + (am - 1) - 1; // the month before this one
  const out: string[] = [];
  for (let idx = Math.max(firstIdx, lastIdx - PLAN_MONTHS + 1); idx <= lastIdx; idx++) {
    out.push(`${Math.floor(idx / 12)}-${String((idx % 12) + 1).padStart(2, '0')}`);
  }
  return out;
}

function monthTotals(txns: Txn[], months: string[]): number[] {
  const byMonth = new Map<string, number>(months.map((m) => [m, 0]));
  for (const t of txns) {
    const m = monthOf(t.date);
    if (byMonth.has(m)) byMonth.set(m, (byMonth.get(m) ?? 0) + t.amount);
  }
  return months.map((m) => byMonth.get(m) ?? 0);
}

/**
 * IRREGULAR_MONTHLY_RULE: what to plan on, per month, for pay that comes one to three times a month, at no fixed time and no
 * fixed size (freelance work, a few clients). A weekly median is zero for it (most weeks have no payment), so it was planned as
 * £0. The rule: take each of the last 6 FULL calendar months (zero months included) and plan on the LOW QUARTILE, never the
 * mean: the lowest month when there are 3 or 4 of them, the second lowest when there are 5 or 6 (one dry month does not
 * zero the plan). A good month, or two, never lifts the figure; only a pattern of good months can. With only 1 or 2 full
 * months there is no low point to find, so plan on half of the lowest. With no full month: undefined (the weekly median above
 * still applies). Pence per month.
 */
export function irregularMonthlyPlan(totals: number[]): number | undefined {
  if (totals.length === 0) return undefined;
  const sorted = [...totals].sort((a, b) => a - b);
  if (sorted.length < 3) return sorted[0] / 2;
  return sorted[Math.floor((sorted.length - 1) / 4)];
}

const monthlyToWeekly = (perMonth: number): Pence => Math.max(0, Math.round((perMonth * 12) / 52));

/**
 * PEOPLE_MONEY_RULE (owner, 3 Dec 2026, PEOPLE_MONEY_ENABLED=1; the owner's own account): someone whose money comes from people (family
 * sending what they can, when they can) had every payer held as uncertain, so the week was planned at nothing, and was asked about
 * each person one at a time. With the switch on:
 *   - a stream is PEOPLE MONEY when it comes from a person, has no answer of its own, and they have not sent that person half as much
 *     or more in return (money going both ways is friends settling up: that stays one question per person, as before);
 *   - the people-money streams are asked about TOGETHER, once (engine/questions.ts people_in), under PEOPLE_MONEY_KEY;
 *   - a yes counts them, planned by calendar month, all people together, on the LOWEST of the last three full months (half of the
 *     lowest with only one or two full months to go by), so a one-off gift or a good month never lifts the week. Not the low
 *     quartile of six months that pay with no rhythm uses (IRREGULAR_MONTHLY_RULE): live, 3 Dec 2026, the owner's account had £18
 *     and £280 in June and July and £730 to £2,158 in each month since, and six months planned them on £280. What family sends
 *     follows where the person is now (a term, a new city), so the last three months say it and older ones do not;
 *   - a no, or no answer, leaves every one of them uncounted (UNCERTAIN_MONEY_RULE), as before.
 * An answer about one person (a rule under their own key) always wins over the answer about people together.
 */
export const PEOPLE_MONEY_KEY = '__people_money__';

/** The answer to the people-money question, if one was given: the last rule under PEOPLE_MONEY_KEY. */
export function peopleMoneyAnswer(rules: readonly AnswerRule[]): 'yes' | 'no' | undefined {
  let found: 'yes' | 'no' | undefined;
  for (const r of rules) if (r.key === PEOPLE_MONEY_KEY) found = r.meaning === 'income' ? 'yes' : 'no';
  return found;
}

const PEOPLE_MONTHS = 3;
/** PEOPLE_MONEY_RULE: pence a month to plan on, from each full month's total (oldest first). 0 with no full month. */
function peoplePlan(totals: number[]): number {
  const recent = totals.slice(-PEOPLE_MONTHS);
  if (recent.length === 0) return 0;
  const low = Math.max(0, Math.min(...recent));
  return Math.round(recent.length < PEOPLE_MONTHS ? low / 2 : low);
}

/** What the people-money streams together are planned on, in pence a month (PEOPLE_MONEY_RULE): 0 with no full month to go by. */
export function peopleMoneyMonthly(txns: readonly Txn[], streams: readonly IncomeStream[], asOf: IsoDay): Pence {
  const all = txns.filter((t) => t.date <= asOf);
  if (all.length === 0) return 0;
  const historyStart = all.reduce<IsoDay>((min, t) => (t.date < min ? t.date : min), asOf);
  const ids = new Set(streams.filter((s) => s.people).flatMap((s) => s.txnIds));
  return peoplePlan(monthTotals(all.filter((t) => ids.has(t.id)), planMonths(historyStart, asOf)));
}

/**
 * PAY_WORDING: a credit says it is pay. SALARY, WAGES or PAYROLL on their own; PAY or SAL (a Nigerian bank's short form) only
 * beside a company marker (LTD, LIMITED, PLC, LLP, INC): 'ACME LTD PAY'. Never 'PAY BACK', 'PAY OUT', 'PAY FOR', 'APPLE PAY',
 * 'MONZO PAY', 'TOP UP', 'CLAIM' or 'EXPENSES' (money back, not pay).
 */
const PAY_NOT_WAGES = /\bPAY\s*(?:BACK|OUT|IN|FOR|ME|TO|UP|NOW|BY)\b|\b(?:APPLE|GOOGLE|SAMSUNG|MONZO|PAYPAL|VINTED|AMAZON)\s*PAY\b|\bCLAIMS?\b|\bTOP\s?UP\b|\bEXPENSES?\b/;
const COMPANY_MARK = /\b(?:LTD|LIMITED|PLC|LLP|INC)\b/;
function payWording(description: string): boolean {
  const up = description.toUpperCase();
  if (PAY_NOT_WAGES.test(up)) return false;
  if (/\b(?:SALARY|WAGES?|PAYROLL)\b/.test(up)) return true;
  return COMPANY_MARK.test(up) && /\b(?:PAY|SAL)\b/.test(up);
}
/**
 * MONEY_FIRM_RULE, part 1: e-money, payment, crypto and investment firms, BY NAME. A credit from one of them (the firm is the
 * payer, and no employer is named: firmHolds below) is money moved or cashed out until the user says otherwise. Only names: never a word an employer or a bank's
 * routing text can carry (BANK, EXCHANGE, INVESTMENTS, PENSIONS, WEALTH, SECURITIES: 'BANK GIRO CREDIT', 'CORN EXCHANGE LTD',
 * 'TEACHERS PENSIONS' and 'ACME INVESTMENTS LTD' are pay).
 * The Nigerian wallets OPay, Kuda, PalmPay and Moniepoint (and 'O PAY', 'PALM PAY', 'MONIE POINT') are money firms too (task 2.4; OWNER
 * QUESTION, default build): a credit from one is money moved or cashed out of a wallet until the user says otherwise, held with ONE
 * question like the other firms, unless it names an employer under the same rules (firmHolds). FAIL-SAFE: held, not counted as pay.
 */
const MONEY_FIRMS = /\b(?:WISE|TRANSFERWISE|PAYPAL|COINBASE|KRAKEN|BINANCE|CRYPTO\.COM|TRADING ?212|FREETRADE|ETORO|NUTMEG|VANGUARD|HARGREAVES LANSDOWN|PAYONEER|SKRILL|NETELLER|REVOLUT|O ?PAY|KUDA|PALM ?PAY|MONIE ?POINT)\b/;
const EXPENSES = /\bEXPENSES?\b/;
/**
 * Words that may sit beside a bank's or card company's name in its own credit ('HSBC UK BANK PLC', 'AMERICAN EXPRESS SERVICES
 * EUROPE LTD', 'MONZO SALARY POT', 'FROM HALIFAX'), routing wording among them. Any other word makes the payer someone else whose
 * name only contains the bank's ('LLOYDS PHARMACY LTD', 'NATIONWIDE LOGISTICS LTD', 'CHASE FARM HOSPITAL', 'FLUID DESIGN LTD').
 */
const INSTITUTION_FILLER = new Set([
  'UK', 'GB', 'EUROPE', 'EU', 'INTERNATIONAL', 'PLC', 'LTD', 'LIMITED', 'LLP', 'INC', 'GROUP', 'HOLDINGS', 'CO', 'COMPANY', 'THE',
  'AND', '&', 'OF', 'ROYAL', 'BANK', 'BANKING', 'BUILDING', 'SOCIETY', 'CARD', 'CARDS', 'CREDIT', 'SERVICES', 'FINANCIAL', 'FINANCE',
  'SAVINGS', 'SAVER', 'SAVERS', 'POT', 'POTS', 'ISA', 'ACCOUNT', 'ACC', 'CURRENT', 'INTEREST', 'CASHBACK', 'REWARD', 'REWARDS', 'MONEY',
  'FROM', 'TO', 'TRANSFER', 'TRF', 'TFR', 'GIRO', 'BGC', 'BACS', 'FP', 'FPI', 'FASTER', 'PAYMENT', 'PAYMENTS', 'RECEIVED', 'REF',
  'REFERENCE', 'NIP', 'VIA', 'DIRECT', 'ONLINE', 'MOBILE', 'SALARY', 'PAYROLL', 'PAY', 'WAGES',
]);
/**
 * MONEY_FIRM_RULE, part 2: the payer IS a bank, building society or card company from the one INSTITUTIONS list
 * (engine/moves.ts namesInstitution): its name, with nothing beside it but INSTITUTION_FILLER and numbers. The name is found as
 * the shortest run of words that names one ('BANK OF SCOTLAND', 'AMERICAN EXPRESS'), and removed until none is left.
 */
function institutionIsPayer(name: string): boolean {
  if (!namesInstitution(name)) return false; // most payers: one pass over the list
  let words = name.toUpperCase().split(/\s+/).filter(Boolean);
  let found = false;
  for (let guard = 0; guard < 4; guard++) {
    let span: [number, number] | undefined;
    for (let len = 1; len <= Math.min(5, words.length) && !span; len++) {
      for (let i = 0; i + len <= words.length; i++) {
        if (namesInstitution(words.slice(i, i + len).join(' '))) { span = [i, i + len]; break; }
      }
    }
    if (!span) break;
    found = true;
    words = [...words.slice(0, span[0]), ...words.slice(span[1])];
  }
  return found && words.every((w) => INSTITUTION_FILLER.has(w) || /\d/.test(w) || !/[A-Z]{2}/.test(w));
}
/**
 * Words that may sit beside a money firm's name in its own credit or registered name ('WISE PAYMENTS', 'VANGUARD ASSET
 * MANAGEMENT', 'PAYPAL (EUROPE) S.A R.L. ET CIE S.C.A.', 'REVOLUT BANK UAB', 'HARGREAVES LANSDOWN NOMINEES', 'PAYPAL PPWDL'). They
 * never make up an employer. THE, CO, COMPANY and OF are left out, so 'THE WISE GROUP' is an employer.
 */
const FIRM_FILLER = new Set([
  'UK', 'GB', 'EUROPE', 'EU', 'INTERNATIONAL', 'GLOBAL', 'LLC', 'CORP', 'SA', 'SARL', 'RL', 'ET', 'CIE', 'SCA', 'BV', 'NV', 'AG',
  'GMBH', 'UAB', 'PTE', 'NOMINEES', 'NOMINEE', 'HOLDINGS', 'HOLDING', 'AND', '&', 'ASSET', 'ASSETS', 'DIGITAL', 'MANAGEMENT',
  'INVESTMENTS', 'INVESTMENT', 'INVESTOR', 'SAVING', 'SAVINGS', 'EXCHANGE', 'MARKETS', 'WALLET', 'WITHDRAWAL', 'PAYOUT', 'PPWDL',
  'CLIENT', 'CLIENTS', 'TOPUP', 'TOP', 'UP', 'SIPP', 'BANK', 'BANKING', 'CARD', 'CARDS', 'CREDIT', 'SERVICES', 'FINANCIAL', 'FINANCE',
  'POT', 'POTS', 'ISA', 'ACCOUNT', 'ACC', 'CURRENT', 'INTEREST', 'CASHBACK', 'REWARD', 'REWARDS', 'MONEY', 'PAYMENT', 'PAYMENTS',
  'DIRECT', 'ONLINE', 'MOBILE', 'SALARY', 'PAYROLL', 'PAY', 'WAGES', 'MICROFINANCE', 'MFB',
]);
/** Routing words: they end one name and start the next ('JOHN SMITH SENT FROM WISE', 'ACME LTD VIA WISE'). */
const FIRM_ROUTING = new Set([
  'FROM', 'TO', 'VIA', 'BY', 'SENT', 'REF', 'REFERENCE', 'TRANSFER', 'TRF', 'TFR', 'NIP', 'GIRO', 'BGC', 'BACS', 'FP', 'FPI', 'FASTER',
  'RECEIVED',
]);
/** A company marker closes an employer's name. */
const FIRM_RELEASE_MARKERS = new Set(['LTD', 'LIMITED', 'PLC', 'LLP', 'INC', 'GROUP']);
const MONEY_FIRMS_ALL = new RegExp(MONEY_FIRMS.source, 'g');
/**
 * MONEY_FIRM_RULE, part 3 (fail-safe): a text that names a money firm from MONEY_FIRMS is held, UNLESS its other words make up an
 * employer: one name (words between routing words or '/') that carries a company marker (LTD, LIMITED, PLC, LLP, INC, GROUP) AND
 * a word that is not the firm's own (not FIRM_FILLER, not a number or a code). So 'WISE OWL NURSERY LTD', 'THE WISE GROUP', 'NIP
 * TRF FROM WISE LOGISTICS NIG LTD', 'ACME LTD VIA WISE' and 'ACME LTD REF PAYPAL FEES' are released, while 'WISE PAYMENTS LTD'
 * and 'NUTMEG SAVING AND INVESTMENT LTD' (the marker is the firm's own), 'JOHN SMITH VIA WISE', 'FROM MY REVOLUT' and 'NUTMEG
 * TREE NURSERY' (no marker) wait for an answer. Holding an unusual employer costs one question; counting a person's or the
 * user's own money as pay is the unsafe direction.
 */
function firmHolds(text: string): boolean {
  const up = text.toUpperCase();
  const rest = up.replace(MONEY_FIRMS_ALL, ' ');
  if (rest === up) return false; // no firm named
  for (const chunk of rest.split('/')) {
    let marker = false;
    let other = false;
    for (const raw of [...chunk.split(/\s+/), 'FROM']) { // a routing word at the end closes the last name
      const w = raw.replace(/[^A-Z0-9&]/g, '');
      if (!w) continue;
      if (FIRM_ROUTING.has(w)) {
        if (marker && other) return false; // an employer's name: released
        marker = false;
        other = false;
      } else if (FIRM_RELEASE_MARKERS.has(w)) { if (other) marker = true; } // an employer's own words come BEFORE its marker: 'WISE PAYMENTS LIMITED JOHN SMITH' is the firm and a reference
      else if (!FIRM_FILLER.has(w) && !/\d/.test(w) && /[A-Z]{2}/.test(w)) other = true;
    }
  }
  return true;
}
/**
 * MONEY_FIRM_RULE: the credit names an e-money, payment, crypto or investment firm and no employer (firmHolds), comes from a
 * bank or card company itself (institutionIsPayer), or is expenses: money that is not pay however it repeats. The firm test reads
 * the payer key, the payer's cleaned name, the counterparty and the whole description, and holds if any of them holds: a credit
 * whose only name is a firm in its reference ('BANK GIRO CREDIT REF WISE PAYMENTS LTD', cleaned to 'BANK GIRO CREDIT') waits,
 * while an employer's credit that mentions a firm in its reference ('ACME LTD REF PAYPAL FEES') is pay. An EMPLOYER
 * is the exception to all of them, checked first: SALARY or PAYROLL beside a company marker (LTD, LIMITED, PLC, LLP, INC) or
 * BUILDING SOCIETY is pay ('BARCLAYS BANK UK PLC SALARY', 'ACME LTD SALARY AND EXPENSES'). 'FROM MONZO SALARY' (a move from the
 * user's own bank) has no marker and stays out; 'ACME LTD EXPENSES' has no SALARY and stays out.
 */
function notPayer(key: string, t: Pick<Txn, 'description' | 'counterparty'>): boolean {
  const description = (t.description ?? '').toUpperCase();
  const counterparty = (t.counterparty ?? '').toUpperCase();
  const all = `${key} ${description} ${counterparty}`;
  if (/\b(?:SALARY|PAYROLL)\b/.test(all) && (COMPANY_MARK.test(all) || /\bBUILDING SOCIETY\b/.test(all))) return false;
  if (EXPENSES.test(all)) return true;
  const names = [key, merchantName(t), counterparty].filter((name) => name !== '');
  if ([...names, description].some(firmHolds)) return true;
  return names.some(institutionIsPayer);
}
const SALARY_LIKE = /\b(?:SALARY|PAYROLL|SAL)\b/;
/**
 * A single pay-like credit stays in the list (and is asked about) only while it could still be the first of a series: within
 * 45 days of today (a month's pay, plus two weeks' grace). An older one with no second payment is a one-off.
 */
const SINGLE_PAY_DAYS = 45;

/**
 * SINGLE_SALARY_RULE: ONE credit by bank transfer (BACS or Faster Payment) from a payer that is not a person, saying SALARY,
 * WAGES, PAYROLL or PAY, and not a refund, a student loan, a benefit or a gig platform. A new account shows one pay and nothing
 * more. It is not assumed to repeat: it is listed, NOT counted (uncertain money in), and one `few_sightings` question asks if it
 * is regular pay.
 */
function singleSalaryLike(t: Txn, key: string, asOf: IsoDay): boolean {
  if (t.type !== 'bacs' && t.type !== 'faster_payment') return false;
  if (diffDays(t.date, asOf) > SINGLE_PAY_DAYS) return false;
  const text = (t.description ?? '').toUpperCase();
  if (!payWording(text) || notPayer(key, t) || REFUND_WORDS.test(text)) return false;
  if (STUDENT_LOAN.test(key) || GIG.test(key) || BENEFIT.test(key)) return false;
  const info = lookupMerchant(key) ?? lookupMerchant(t.description);
  return !(info?.kind === 'gig' || info?.kind === 'benefit' || info?.kind === 'student_loan');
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

export function detectIncome(txns: Txn[], asOf: IsoDay, rules: AnswerRule[] = [], o: { peopleMoney?: boolean } = {}): IncomeStream[] {
  const all = txns.filter((t) => t.date <= asOf);
  const historyStart = all.reduce<IsoDay>((min, t) => (t.date < min ? t.date : min), asOf);
  // PEOPLE_MONEY_RULE: what they have sent each person, to tell money that only comes in from friends settling up.
  const peopleOn = !!o.peopleMoney;
  const peopleYes = peopleOn && peopleMoneyAnswer(rules) === 'yes';
  const sentTo = new Map<string, number>();
  if (peopleOn) {
    for (const t of all) {
      if (t.amount >= 0 || !isPersonToPerson(t)) continue;
      const k = slugKey(normaliseKey(t));
      sentTo.set(k, (sentTo.get(k) ?? 0) - t.amount);
    }
  }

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
  // PEOPLE_MONEY_RULE, after a yes: the people streams, whose estimates are set together once all are known.
  const peoplePlanned: { stream: IncomeStream; txns: Txn[] }[] = [];
  // Counted streams that plan by calendar month (irregularMonthlyPlan): their estimates are set together once all are known.
  const monthlyPlanned: { stream: IncomeStream; txns: Txn[] }[] = [];
  const months = planMonths(historyStart, asOf);
  for (const [key, list] of groups) {
    const g = [...list].sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
    const p2p = mostly(g, isPersonToPerson);
    // A single credit is not a stream, unless it is a person (asked about) or clearly pay (singleSalaryLike).
    const single = g.length === 1 && !p2p;
    if (single && !singleSalaryLike(g[0], key, asOf)) continue;

    const dates = g.map((t) => t.date);
    const amounts = g.map((t) => t.amount);
    const lastSeen = dates[dates.length - 1];
    const latest = g[g.length - 1].amount;
    // Production readiness (R4-2): income may be pay twice a month on two dates (semiMonthly); bills are never read that way.
    let cad = detectCadence(dates, { keyHint: key, semiMonthly: true });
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
      const fixed = cv < 0.05 && (cad.cadence === 'monthly' || cad.cadence === 'four_weekly' || cad.cadence === 'semi_monthly');
      kind = fixed && g.every((t) => t.type === 'bacs') ? 'salary' : 'wages';
    } else kind = 'other';
    if (single) kind = SALARY_LIKE.test(g[0].description.toUpperCase()) ? 'salary' : 'wages';

    // --- pattern ---
    // Gig pay is irregular by nature: a weekly payout with missed weeks has a
    // wider spread than the per-payment CV shows, so only a fixed amount is 'fixed'.
    let pattern: IncomeStream['pattern'] =
      cad.cadence === 'irregular' ? 'irregular' : cv < 0.05 ? 'fixed' : cv <= 0.35 ? 'variable' : 'irregular';
    if (kind === 'gig' && pattern === 'variable') pattern = 'irregular';

    // --- timing ---
    const lastWorkingDay = cad.cadence === 'monthly' && isLastWorkingDayPattern(dates);
    // Pay due on a rule (the last Friday, the 1st moved early): project by the rule, and do not claim "around the 27th".
    const anchor = cad.cadence === 'monthly' ? monthlyAnchorFor(dates) : undefined;
    let dom = ['monthly', 'quarterly', 'yearly'].includes(cad.cadence)
      ? Math.round(modeOrMedian(dates.map(dayOfMonthOf)))
      : undefined;
    if (cad.cadence === 'yearly') dom = dayOfMonthOf(lastSeen); // a renewal date drifts: the latest one is the best guide
    if (anchor?.kind === 'weekday') dom = undefined;
    else if (anchor && anchor.day <= 28) dom = anchor.day;
    const cycle = cad.cadence === 'termly' ? termlyCycle(dates, lastSeen) : undefined;
    let nextExpected: IsoDay | undefined;
    if (cycle && cycle.size >= 3) nextExpected = nextTermlyAfter(cycle, addDays(asOf, -1));
    else if (regularCadence) {
      nextExpected = nextOnOrAfter(lastSeen, cad.cadence, asOf, {
        dayOfMonth: dom, lastWorkingDay, intervalDays: cad.intervalDays, anchor, ...(cad.daysOfMonth ? { semiDays: cad.daysOfMonth } : {}),
        previousWorkingDay: cad.cadence === 'monthly' && dom !== undefined && dom >= 28,
      });
    }
    const stopped = isStopped(lastSeen, asOf, cad.cadence, cad.intervalDays);
    if (stopped) nextExpected = undefined;

    // --- conservative weekly estimate ---
    let weeklyEstimate: Pence;
    let planByMonth = false;
    if (single) {
      // One pay seen once: if it is regular, monthly is the lowest common rhythm (12 a year, not 13, 26 or 52), so the figure
      // can only be too low, never too high. It is not counted until the user says it is regular (status below).
      weeklyEstimate = monthlyToWeekly(latest);
    } else if (kind === 'student_loan' && cad.cadence === 'termly') {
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
    } else if (MONTHLY_PLAN_KINDS.has(kind) && cad.cadence !== 'weekly' && months.length > 0) {
      // Pay with no rhythm and no fixed size: plan by calendar month (irregularMonthlyPlan), not by a weekly median of zeros.
      const perMonth = irregularMonthlyPlan(monthTotals(g, months));
      weeklyEstimate = monthlyToWeekly(perMonth ?? 0);
      planByMonth = true;
    } else {
      weeklyEstimate = irregularWeekly(g, historyStart, asOf);
    }

    // --- confidence ---
    const confidence = confidenceScore({
      regularity: cad.regularity, amounts, sightings: g.length, lastSeen, asOf,
      intervalDays: cad.intervalDays, knownMerchant: !!info, p2p: p2p && kind !== 'allowance',
    });

    // --- reasons ---
    const reasons: string[] = [single
      ? 'Paid once so far, and it looks like pay'
      : `${g.length} payments, ${cadenceWords(cad.cadence)}`];
    if (planByMonth) reasons.push('Paid at no fixed time, so I plan on a quiet month');
    if (single) { /* one payment says nothing about its size or rhythm */ }
    else if (pattern === 'fixed') reasons.push('The amount stays the same');
    else if (pattern === 'variable') reasons.push('The amount changes a little each time');
    else reasons.push('The amount changes a lot');
    if (anchor?.kind === 'weekday') reasons.push(`Paid on the ${anchor.nth === 'last' ? 'last' : ORDINALS[anchor.nth]} ${weekdayWord(anchor.weekday)} of the month`);
    else if (lastWorkingDay || (anchor?.kind === 'date' && anchor.day === 31)) reasons.push('Paid on the last working day of the month');
    if (kind === 'allowance') reasons.push('A regular payment from family');
    if (kind === 'person') reasons.push('Comes from a person, so it could be income, paying back or a gift');
    if (stopped) reasons.push(`Last paid ${formatDayMonth(lastSeen)}, so it may have stopped`);

    // Pay planned by month counts before an answer only when its credits say they are pay and the payer is not a money firm.
    const anyPayWording = g.some((t) => payWording(t.description));
    const moneyFirm = g.some((t) => notPayer(key, t));
    const paysByPlan = anyPayWording && !moneyFirm;
    // Credits that are not clearly pay wait for an answer whatever their rhythm: from a money firm; or, with fewer than 4
    // payments, a rhythm only the weekday rule found (two payments 35 days apart on a first Tuesday) with no pay wording.
    const weekdayOnly = cad.cadence === 'monthly' && anchor?.kind === 'weekday' && detectCadenceByInterval(dates, {}).cadence !== 'monthly';
    const unplaced = ['salary', 'wages', 'other'].includes(kind)
      && (moneyFirm || (weekdayOnly && g.length < 4 && !anyPayWording));

    // --- status ---
    let status: IncomeStream['status'];
    let counted: boolean;
    const rule = ruleFor(key, rules);
    // PEOPLE_MONEY_RULE: from a person, no answer of its own, and not someone they pay back in turn.
    const people = peopleOn && kind === 'person' && !rule && (sentTo.get(slugKey(key)) ?? 0) * 2 < amounts.reduce((a, b) => a + b, 0);
    if (rule?.meaning === 'income') {
      status = 'confirmed'; counted = true;
      if (rule.weeklyEstimate !== undefined) weeklyEstimate = rule.weeklyEstimate;
      reasons.push('You told me this is income');
    } else if (rule) {
      status = 'excluded'; counted = false;
      reasons.push(`You told me this is not income (${rule.meaning.replace('_', ' ')})`);
    } else if (people && peopleYes) {
      // Planned with every other person's money, by calendar month (the shared plan below sets the figure).
      status = 'confirmed'; counted = true;
      weeklyEstimate = 0;
      reasons.push('You told me to plan with the money people send you');
    } else if (kind === 'person' || stopped || single || (planByMonth && (months.length < 3 || !paysByPlan)) || unplaced) {
      // Uncertain money in is not income until answered (UNCERTAIN_MONEY_RULE, engine/uncertain.ts). One pay seen once is
      // uncertain too: it is not assumed to repeat until the user says it is regular. So is pay with no rhythm and fewer than 3
      // full months to show its quiet months (one or two good months would set the plan), and so is pay that does not say it is
      // pay (PAY_WORDING) or comes from a bank, e-money or investment firm or is expenses: the user is asked first.
      status = 'needs_answer'; counted = provisionalTreatment('in') === 'count';
    } else if (confidence >= 0.8) {
      status = 'assumed'; counted = true;
    } else if (kind === 'gig' || kind === 'wages') {
      status = 'assumed'; counted = true;
      reasons.push('Planning on the low end until you tell me more');
    } else {
      status = 'needs_answer'; counted = false;
    }

    // One pay the user has called regular: plan it as monthly (see the estimate above) from the day it was paid.
    let cadence = cad.cadence;
    if (single && status === 'confirmed') {
      cadence = 'monthly'; pattern = 'fixed'; dom = dayOfMonthOf(lastSeen);
      nextExpected = nextOnOrAfter(lastSeen, 'monthly', asOf, { dayOfMonth: dom, previousWorkingDay: dom >= 28 });
    }

    const label = incomeLabel(kind, key, info?.label);
    const stream: IncomeStream = {
      id: `inc_${slugKey(key)}`, key, label, kind,
      cadence, pattern, typicalAmount, weeklyEstimate,
      txnIds: g.map((t) => t.id), confidence, status, counted, reasons,
    };
    if (people) stream.people = true;
    if (dom !== undefined) stream.dayOfMonth = dom;
    if (cadence === 'semi_monthly' && cad.daysOfMonth) stream.daysOfMonth = cad.daysOfMonth; // R4-2
    if (nextExpected) stream.nextExpected = nextExpected;
    streams.push(stream);
    if (planByMonth && counted && rule?.weeklyEstimate === undefined) monthlyPlanned.push({ stream, txns: g });
    if (people && peopleYes) peoplePlanned.push({ stream, txns: g });
  }

  // PEOPLE_MONEY_RULE: ONE plan for all the money people send (peoplePlan), split between the people by what each sent in the months
  // it was read from, so the parts add up to that one figure.
  if (peoplePlanned.length > 0) {
    const recent = months.slice(-PEOPLE_MONTHS);
    const together = peoplePlan(monthTotals(peoplePlanned.flatMap((p) => p.txns), months));
    const paid = peoplePlanned.map((p) => monthTotals(p.txns, recent).reduce((a, b) => a + b, 0));
    const all = paid.reduce((a, b) => a + b, 0);
    peoplePlanned.forEach((p, i) => { p.stream.weeklyEstimate = monthlyToWeekly(all > 0 ? (together * paid[i]) / all : 0); });
  }

  // Counted pay planned by calendar month shares ONE plan: the quiet months of all such streams together (a freelancer with
  // three clients who each pay now and then is steady in total), split between the streams by how much each paid. The parts add
  // up to that one figure, so counting every stream never counts a month twice. Streams not counted (still being asked about)
  // keep their own standalone figure above.
  if (monthlyPlanned.length > 1) {
    const together = months.length > 0
      ? irregularMonthlyPlan(monthTotals(monthlyPlanned.flatMap((p) => p.txns), months))
      : undefined;
    if (together !== undefined) {
      const paid = monthlyPlanned.map((p) => monthTotals(p.txns, months).reduce((a, b) => a + b, 0));
      const all = paid.reduce((a, b) => a + b, 0);
      monthlyPlanned.forEach((p, i) => {
        p.stream.weeklyEstimate = monthlyToWeekly(all > 0 ? (together * paid[i]) / all : 0);
      });
    }
  }

  return streams.sort((a, b) =>
    Number(b.counted) - Number(a.counted) || b.weeklyEstimate - a.weeklyEstimate || a.id.localeCompare(b.id));
}

const ORDINALS = ['', 'first', 'second', 'third', 'fourth'];
const WEEKDAY_WORDS = ['', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const weekdayWord = (weekday: number): string => WEEKDAY_WORDS[weekday];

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
