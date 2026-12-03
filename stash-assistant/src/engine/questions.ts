// Turn what detection is unsure about into questions (PLAN.md section 2, "Questions",
// "What always raises a question"). Pure: asOf is passed in, no I/O.
//
// One question per (kind, subject). Subjects with an answer rule are never
// asked again; questions already answered or skipped (via `prior`) stay in the
// list as history, after the queued/asked ones. Queued questions are ranked by
// how far the answer could move the weekly budget.
import { QUESTION_OPTION_KEYS } from '../types';
import type {
  AnswerEffect, AnswerRule, Category, CategorySpend, IncomeStream, IsoDay, Obligation, Pence, Question,
  QuestionKind, Txn,
} from '../types';
import { addDays, diffDays, formatDayMonth, weekStartOf } from '../clock';
import { lookupMerchant } from '../fixtures/merchants';
import { formatExact, formatMoney } from '../money';
import { coefficientOfVariation, median } from './cadence';
import { categorise } from './categorise';
import { isDiscretionarySpend } from './filters';
import { PEOPLE_MONEY_KEY, peopleMoneyAnswer, peopleMoneyMonthly } from './income';
import { isCardCompanyPayment, transferKey } from './moves';
import { isPersonToPerson, normaliseKey, slugKey, titleCaseKey } from './normalise';
import { decodeSplitAsk } from './splitMatch';

export interface BuildQuestionsInput {
  txns: Txn[];
  incomes: IncomeStream[];
  obligations: Obligation[];
  spending: CategorySpend[];
  asOf: IsoDay;
  rules: AnswerRule[];
  /**
   * Ask ONE variable_income question for every pay that changes a lot (instead of one each), for the chat (brain/context.ts). Off by default
   * so the per-stream questions stay what the engine's own tests and the control panel's analysis read. Fewer questions, never fewer answers:
   * see the merged question below.
   */
  mergeVariableIncome?: boolean;
  /** PEOPLE_MONEY_ENABLED=1 (engine/income.ts PEOPLE_MONEY_RULE): one question about all the money people send, not one per person. */
  peopleMoney?: boolean;
}

// Thresholds from PLAN.md section 2 ("Questions").
const AMOUNT_CHANGE = 0.15;          // latest vs median of earlier payments
const STABLE_BEFORE_CV = 0.2;        // earlier payments must have been fairly steady
const REFUND_LOOKBACK_DAYS = 60;     // merchant paid within this long before the credit
const REFUND_RECENT_DAYS = 60;       // only ask about credits this recent
const UNKNOWN_SHARE = 0.05;          // of discretionary spend
const UNKNOWN_WEEKS = 8;
const ONE_OFF_SHARE = 0.25;          // of monthly counted income
const ONE_OFF_DAYS = 90;
const PEOPLE_MONEY_MIN = 2000;       // pence a month: below it there is nothing worth planning a week on

export function questionId(kind: QuestionKind, subject: string): string {
  return `q_${kind}_${slugKey(subject)}`;
}

const STATUS_ORDER: Record<Question['status'], number> = { queued: 0, asked: 0, answered: 1, skipped: 1 };

/**
 * Task 10.2: a basket question ("You were at Tesco again, £15.20. What did you get?") never moves a figure, so it always ranks after
 * every money question, whatever their impact (money questions rank first). With BASKETS_ENABLED unset none exists, so the order
 * of every other question is exactly as before.
 */
const rankOf = (q: Question): number => (q.kind === 'basket' ? 1 : q.kind === 'split_paid' ? splitRank(q) : q.kind === 'people_in' ? -1 : 0);

/**
 * Task 11.4: a split_paid question about a credit (money held until it is answered) ranks with the money questions; a nudge or a
 * "Jay says they've paid" question moves no figure, so it ranks after them (and before a basket question).
 */
function splitRank(q: Question): number {
  return decodeSplitAsk(q.subjectId)?.t === 'match' ? 0 : 0.5;
}

function byImpact(a: Question, b: Question): number {
  return rankOf(a) - rankOf(b) || b.impactWeekly - a.impactWeekly || a.kind.localeCompare(b.kind) || a.id.localeCompare(b.id);
}

/**
 * A queued basket question is about one visit: it may ride a message on the visit's day and the day after (BASKET_QUEUE_DAYS = 2 days
 * in all), then it is dropped unasked (marked skipped with no askedAt, so the ask-once ledger never counts it as ignored).
 */
export const BASKET_QUEUE_DAYS = 2;

/**
 * The highest-impact question still waiting to be asked. Task 11.4: a split_paid question ("Has Jay paid the £20 for dinner?") only
 * ever rides a message going out anyway, so it is returned only to the one caller that adds a question to such a message
 * (scheduler.ts withQuestion, `carry: true`); every other caller (a question as its own message, the first chat) never sees one.
 * With SPLIT_ENABLED unset none exists, so every caller gets exactly what it got before.
 */
export function nextQuestion(questions: Question[], o: { carry?: boolean } = {}): Question | undefined {
  let best: Question | undefined;
  for (const q of questions) {
    if (q.status !== 'queued') continue;
    if (q.kind === 'split_paid' && !o.carry) continue;
    if (!best || byImpact(q, best) < 0) best = q;
  }
  return best;
}

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------

/** A rule only settles questions about money moving the same way (undefined = legacy, both). */
function hasRule(rules: AnswerRule[], key: string, direction?: 'in' | 'out'): boolean {
  const slug = slugKey(key);
  return rules.some((r) => slugKey(r.key) === slug && (!direction || !r.direction || r.direction === direction));
}

function inLast(date: IsoDay, asOf: IsoDay, days: number): boolean {
  return date > addDays(asOf, -days) && date <= asOf;
}

function isNoiseToken(tok: string): boolean {
  return /^\d+$/.test(tok) || /^(?=.*\d)(?=.*[A-Z])[A-Z0-9]{4,}$/.test(tok);
}

/** The merchant or person as the bank shows it: 'CURRYS ONLINE', 'ASOS.COM', 'J SMITH'. */
export function bankName(t: Txn): string {
  const raw = (t.counterparty?.trim() || t.description || '').toUpperCase().replace(/\*/g, ' ').replace(/\s+/g, ' ').trim();
  const tokens = raw.split(' ').filter(Boolean);
  while (tokens.length > 1 && isNoiseToken(tokens[tokens.length - 1])) tokens.pop();
  return tokens.join(' ') || raw;
}

function sentence(s: string): string {
  return s.replace(/\s+/g, ' ').trim();
}

function ask(kind: QuestionKind, subject: string, prompt: string, labels: string[], effects: AnswerEffect[], impact: Pence): Question {
  const keys = QUESTION_OPTION_KEYS[kind];
  return {
    id: questionId(kind, subject),
    kind,
    subjectId: subject,
    prompt: sentence(prompt),
    options: keys.map((k, i) => ({ key: k.key, label: labels[i], effect: effects[i] })),
    allowFreeText: true,
    impactWeekly: Math.max(0, Math.round(impact)),
    status: 'queued',
  };
}

function incomeEffect(s: IncomeStream, status: IncomeStream['status'], counted: boolean): AnswerEffect {
  return { type: 'set_income_status', streamId: s.id, status, counted };
}
function obligationEffect(o: Obligation, status: Obligation['status'], counted: boolean): AnswerEffect {
  return { type: 'set_obligation_status', obligationId: o.id, status, counted };
}

function cadencePhrase(c: Obligation['cadence']): string {
  switch (c) {
    case 'weekly': return 'each week';
    case 'fortnightly': return 'every 2 weeks';
    case 'semi_monthly': return 'twice a month'; // (R4-2)
    case 'four_weekly': return 'every 4 weeks';
    case 'monthly': return 'each month';
    case 'quarterly': return 'every 3 months';
    case 'termly': return 'every term';
    case 'yearly': return 'each year';
    default: return 'now and then';
  }
}

/** One pay-like credit seen once (engine/income.ts singleSalaryLike): the only way a payer that is not a person has one sighting. */
function isSinglePay(s: IncomeStream): boolean {
  return s.txnIds.length === 1 && s.kind !== 'person';
}

/** 'A', 'A and B', 'A, B and C'. */
export function joinList(parts: string[]): string {
  if (parts.length <= 1) return parts.join('');
  return `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
}

function incomePhrase(s: IncomeStream): string {
  switch (s.cadence) {
    case 'weekly': return 'most weeks';
    case 'fortnightly': return 'every couple of weeks';
    case 'semi_monthly': return 'twice a month'; // (R4-2)
    case 'four_weekly': return 'every 4 weeks';
    case 'monthly': return 'most months';
    case 'quarterly': return 'every few months';
    case 'yearly': return 'each year';
    default: return 'now and then';
  }
}

// ---------------------------------------------------------------------------
// The builder
// ---------------------------------------------------------------------------

export function buildQuestions(i: BuildQuestionsInput, prior: Question[] = []): Question[] {
  const { incomes, obligations, rules, asOf } = i;

  const keyCache = new Map<string, string>();
  const keyOf = (t: Txn): string => {
    let k = keyCache.get(t.id);
    if (k === undefined) { k = normaliseKey(t); keyCache.set(t.id, k); }
    return k;
  };
  const txnById = new Map<string, Txn>();
  for (const t of i.txns) txnById.set(t.id, t);
  const txnsOf = (ids: string[]): Txn[] =>
    ids.map((id) => txnById.get(id)).filter((t): t is Txn => !!t)
      .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));

  const out: Question[] = [];
  const raised = new Set<string>(); // `${kind}:${slug}` raised already (stopped beats few sightings)

  const isP2pObligation = (o: Obligation): boolean => {
    const ts = txnsOf(o.txnIds);
    return ts.length > 0 && ts.filter(isPersonToPerson).length * 2 > ts.length;
  };

  // --- 0. people_in (PEOPLE_MONEY_RULE, engine/income.ts): ONE question about all the money people send ---
  // Asked when that money is more than the pay Stash counts (so it is what the week should be planned on), and until it is answered
  // or let go. While it is open the people it speaks for are not asked about one by one; a no, or letting it go, brings those back.
  const covered = new Set<string>();
  if (i.peopleMoney && peopleMoneyAnswer(rules) === undefined
    && !prior.some((p) => p.id === questionId('people_in', PEOPLE_MONEY_KEY) && (p.status === 'skipped' || p.status === 'answered'))) {
    const people = incomes.filter((s) => s.people && s.status === 'needs_answer');
    const monthly = peopleMoneyMonthly(i.txns, people, asOf);
    const weekly = Math.round((monthly * 12) / 52);
    const countedWeekly = incomes.filter((s) => s.counted).reduce((a, s) => a + s.weeklyEstimate, 0);
    if (people.length > 0 && monthly >= PEOPLE_MONEY_MIN && weekly > countedWeekly) {
      const received = (s: IncomeStream): number => txnsOf(s.txnIds).reduce((a, t) => a + t.amount, 0);
      const top = [...people].sort((a, b) => received(b) - received(a) || a.id.localeCompare(b.id))[0];
      const who = people.length === 1 ? `${titleCaseKey(top.key)} sends you money` : `People like ${titleCaseKey(top.key)} send you money`;
      out.push(ask('people_in', PEOPLE_MONEY_KEY,
        `${who}. Want me to plan your week on about ${formatMoney(monthly)} a month from them?`,
        ['Yes, plan with it', 'No'], [{ type: 'none' }, { type: 'none' }], weekly));
      for (const s of people) covered.add(s.key);
    }
  }

  // --- 1. p2p_in: money in from a person that we cannot place ---
  for (const s of incomes) {
    if (covered.has(s.key)) continue;
    // A person, or any other payer Stash left uncounted and cannot place: never left in limbo without a question. (Two payments
    // on a cycle from a non-person are asked as few_sightings below instead.)
    // A pay seen once is asked about as few_sightings below, so it is never asked twice.
    const limbo = s.kind !== 'person' && s.status === 'needs_answer' && !s.counted && !isSinglePay(s)
      && !(s.txnIds.length === 2 && s.cadence !== 'irregular');
    if ((s.kind !== 'person' && !limbo) || s.status !== 'needs_answer' || hasRule(rules, s.key, 'in')) continue;
    const n = s.txnIds.length;
    const about = s.pattern === 'fixed' ? '' : 'about ';
    const amount = formatMoney(s.typicalAmount);
    const times = n <= 1 ? 'once' : n === 2 ? 'twice' : `${n} times`;
    const company = s.kind !== 'person';
    // A company or platform paying in is not "someone paying me back": its question says so in plain words.
    const prompt = company
      ? `${s.key} has paid you ${about}${amount} ${times}. What is it?`
      : s.cadence !== 'irregular' && n >= 3
        ? `You get ${about || 'about '}${amount} from ${s.key} ${incomePhrase(s)}. What is it?`
        : `${s.key} has sent you ${about}${amount} ${times}. What is it?`;
    out.push(ask('p2p_in', s.key, prompt,
      company ? ['Part of my income', 'A refund or money back', 'Something else'] : ['Part of my income', 'Someone paying me back', 'Something else'],
      [incomeEffect(s, 'confirmed', true), incomeEffect(s, 'excluded', false), incomeEffect(s, 'excluded', false)],
      s.weeklyEstimate));
    raised.add(`p2p_in:${slugKey(s.key)}`);
  }

  // --- 2. p2p_out: a payment to a person on a cycle ---
  for (const o of obligations) {
    if (o.status !== 'needs_answer' || hasRule(rules, o.key, 'out') || !isP2pObligation(o)) continue;
    const prompt = `What's the ${formatMoney(o.amount)} to ${o.key} ${cadencePhrase(o.cadence)}?`;
    const keep = obligationEffect(o, 'confirmed', true);
    out.push(ask('p2p_out', o.key, prompt,
      ['Rent or bills', 'Paying someone back', 'Savings', 'Something else'],
      [keep, keep, keep, keep], o.weeklyEquivalent));
    raised.add(`p2p_out:${slugKey(o.key)}`);
  }

  // --- 3. amount_changed: latest payment differs > 15% from the earlier median ---
  for (const o of obligations) {
    if (!o.counted || o.status === 'excluded' || hasRule(rules, o.key, 'out')) continue;
    if (raised.has(`p2p_out:${slugKey(o.key)}`)) continue;
    const ts = txnsOf(o.txnIds);
    if (ts.length < 3) continue;
    const earlier = ts.slice(0, -1).map((t) => Math.abs(t.amount));
    const was = Math.round(median(earlier));
    const now = Math.abs(ts[ts.length - 1].amount);
    if (was <= 0 || Math.abs(now - was) / was <= AMOUNT_CHANGE) continue;
    if (coefficientOfVariation(earlier) > STABLE_BEFORE_CV) continue;
    const up = now > was;
    const per = Math.round(((Math.abs(now - was)) * o.weeklyEquivalent) / Math.max(1, o.amount));
    const keep = obligationEffect(o, 'confirmed', true);
    out.push(ask('amount_changed', o.key,
      `${o.label} went from ${formatExact(was)} to ${formatExact(now)}. Has the price gone ${up ? 'up' : 'down'}?`,
      [`Yes, the price went ${up ? 'up' : 'down'}`, 'Something else'], [keep, keep], per));
  }

  // --- 4. maybe_refund: a card credit from a merchant paid in the last 60 days ---
  {
    const debitsByKey = new Map<string, Txn[]>();
    const latestCredit = new Map<string, Txn>();
    for (const t of i.txns) {
      if (t.date > asOf) continue;
      if (t.amount < 0) {
        const k = keyOf(t);
        const list = debitsByKey.get(k);
        if (list) list.push(t); else debitsByKey.set(k, [t]);
      } else if (t.type === 'card' && t.amount > 0 && inLast(t.date, asOf, REFUND_RECENT_DAYS)) {
        const k = keyOf(t);
        const prev = latestCredit.get(k);
        if (!prev || t.date > prev.date) latestCredit.set(k, t);
      }
    }
    for (const [key, credit] of latestCredit) {
      if (!key || hasRule(rules, key, 'in')) continue;
      const paid = (debitsByKey.get(key) ?? []).some((d) => d.date < credit.date && diffDays(d.date, credit.date) <= REFUND_LOOKBACK_DAYS);
      if (!paid) continue;
      const mark: AnswerEffect = { type: 'mark_one_off', txnIds: [credit.id] };
      out.push(ask('maybe_refund', key,
        `${bankName(credit)} paid you ${formatMoney(credit.amount)}. Was it a refund?`,
        ["Yes, a refund", "No, it's income"], [mark, { type: 'none' }], credit.amount / 52));
    }
  }

  // --- 4b. own_or_spend: a transfer out Stash cannot place (engine/moves.ts unmatchedTransferOut) ---
  // Asked under TRANSFER_ANSWER_KEY (engine/moves.ts transferKey), and only about the last ONE_OFF_DAYS: an older one changes
  // nothing now, so it is not asked about and keeps counting (UNCERTAIN_MONEY_RULE).
  {
    const byPayee = new Map<string, Txn[]>();
    for (const t of i.txns) {
      if (!t.unsure || !inLast(t.date, asOf, ONE_OFF_DAYS)) continue;
      const k = transferKey(t);
      const slug = slugKey(k);
      if (!k || rules.some((r) => r.direction !== 'in' && (r.meaning === 'own_account' || r.meaning === 'spending') && slugKey(r.key) === slug)) continue;
      const list = byPayee.get(k);
      if (list) list.push(t); else byPayee.set(k, [t]);
    }
    for (const [key, list] of byPayee) {
      const latest = list.reduce((m, t) => (t.date >= m.date ? t : m), list[0]);
      out.push(ask('own_or_spend', key,
        // To the penny: the answer is kept for this amount, so the question must show it (£150.50, not £151).
        `Was the ${formatExact(-latest.amount)} to ${bankName(latest).replace(/^(?:TO|FROM)\s+/, '')} your own account, or spending?`,
        ['My own account', 'Spending'], [{ type: 'none' }, { type: 'none' }], -latest.amount / 52));
    }
  }

  // --- 5. variable_income: a counted income that changes a lot ---
  const variable = incomes.filter((s) => s.counted && s.kind !== 'person' && s.pattern !== 'fixed' && !hasRule(rules, s.key, 'in'));
  const mergedSubject = variable.map((s) => s.key).sort().join('+');
  // "No, one by one" on the merged question (below) puts the streams back to one question each: they are asked, never dropped.
  const askedOneByOne = prior.some((p) => p.id === questionId('variable_income', mergedSubject) && p.status === 'answered' && p.answer === '2');
  if (i.mergeVariableIncome && variable.length >= 2 && !askedOneByOne) {
    // ONE question for all of them (the first chat is very short: two near-identical questions in a row read as spam). The answer applies
    // to every stream named in subjectId (engine/answers.ts, as duplicate_sub does). "Yes" pins each stream at the figure shown; the other
    // option does NOT guess one figure for several payers: it asks about them one by one.
    const streams = [...variable].sort((a, b) => a.key.localeCompare(b.key));
    const plan = streams.map((s, n) => `${n === 0 ? `${formatMoney(s.weeklyEstimate)} a week` : formatMoney(s.weeklyEstimate)} for ${s.kind === 'gig' ? s.label : s.key}`);
    const names = streams.map((s) => (s.kind === 'gig' ? s.label : s.key));
    out.push(ask('variable_income', mergedSubject,
      `Your pay from ${joinList(names)} changes a lot, so I'll plan on ${joinList(plan)} (your quieter weeks). OK?`,
      ['Yes, that works', 'No, ask me one by one'],
      [{ type: 'none' }, { type: 'none' }], streams.reduce((sum, s) => sum + s.weeklyEstimate, 0)));
  } else {
    for (const s of variable) {
      const name = s.kind === 'gig' ? `Your ${s.label} pay` : `Your pay from ${s.key}`;
      out.push(ask('variable_income', s.key,
        `${name} changes a lot, so I'll plan on ${formatMoney(s.weeklyEstimate)} a week (your quieter weeks). OK?`,
        ["Yes, that works", 'Use a different amount'],
        [incomeEffect(s, 'confirmed', true), { type: 'ask_free_text' }], s.weeklyEstimate));
    }
  }

  // --- 6. few_sightings: only two sightings of a possible cycle (not a person) ---
  for (const o of obligations) {
    if (o.txnIds.length !== 2 || o.cadence === 'irregular' || hasRule(rules, o.key, 'out')) continue;
    if (raised.has(`p2p_out:${slugKey(o.key)}`) || isP2pObligation(o)) continue;
    if (o.status === 'needs_answer' && !o.counted) continue; // stopped: missing_payment asks instead
    out.push(ask('few_sightings', o.key,
      `I've only seen the ${formatMoney(o.amount)} to ${o.label} twice. Is it a regular payment?`,
      ["Yes, it's regular", 'No, a one-off'],
      [obligationEffect(o, 'confirmed', true), obligationEffect(o, 'excluded', false)], o.weeklyEquivalent));
  }
  for (const s of incomes) {
    if (s.kind === 'person' || hasRule(rules, s.key, 'in')) continue;
    // A pay seen once (still waiting): its own wording; the answer is the same two options as for two sightings.
    if (isSinglePay(s)) {
      if (s.status !== 'needs_answer') continue;
      out.push(ask('few_sightings', s.key,
        `${s.key} paid you ${formatMoney(s.typicalAmount)}, and I've only seen it once. Is it your regular pay?`,
        ["Yes, it's my regular pay", 'No, a one-off'],
        [incomeEffect(s, 'confirmed', true), incomeEffect(s, 'excluded', false)], s.weeklyEstimate));
      continue;
    }
    if (s.txnIds.length !== 2 || s.cadence === 'irregular') continue;
    out.push(ask('few_sightings', s.key,
      `I've only seen the ${formatMoney(s.typicalAmount)} from ${s.key} twice. Is it a regular payment?`,
      ["Yes, it's regular", 'No, a one-off'],
      [incomeEffect(s, 'confirmed', true), incomeEffect(s, 'excluded', false)], s.weeklyEstimate));
  }

  // --- 7. missing_payment: an expected payment did not show up ---
  for (const o of obligations) {
    if (o.status !== 'needs_answer' || o.counted || hasRule(rules, o.key, 'out')) continue;
    if (!o.reasons.some((r) => /stopped/i.test(r)) || isP2pObligation(o)) continue;
    const ts = txnsOf(o.txnIds);
    const last = ts.length ? ts[ts.length - 1].date : undefined;
    const since = last ? ` hasn't gone out since ${formatDayMonth(last)}` : " hasn't gone out lately";
    out.push(ask('missing_payment', o.key,
      `${o.label} (${formatExact(o.amount)})${since}. Have you cancelled it?`,
      ['Yes, I cancelled it', "No, it's still going"],
      [obligationEffect(o, 'excluded', false), obligationEffect(o, 'confirmed', true)], o.weeklyEquivalent));
  }

  // --- 8. duplicate_sub: two counted subscriptions of the same kind ---
  {
    const groups = new Map<string, Obligation[]>();
    for (const o of obligations) {
      if (o.kind !== 'subscription' || !o.counted || o.status === 'excluded') continue;
      const service = lookupMerchant(o.key)?.service;
      if (service !== 'music' && service !== 'video') continue;
      const list = groups.get(service);
      if (list) list.push(o); else groups.set(service, [o]);
    }
    for (const list of groups.values()) {
      const open = list
        .filter((o) => !hasRule(rules, o.key, 'out'))
        .sort((a, b) => b.weeklyEquivalent - a.weeklyEquivalent || a.key.localeCompare(b.key));
      if (open.length < 2) continue;
      const pair = open.slice(0, 2).sort((a, b) => a.key.localeCompare(b.key));
      const subject = `${pair[0].key}+${pair[1].key}`;
      out.push(ask('duplicate_sub', subject,
        `You pay for ${pair[0].label} and ${pair[1].label}. Do you use both?`,
        ['Yes, I use both', "No, I'm cancelling one"],
        [{ type: 'none' }, { type: 'none' }], Math.min(pair[0].weeklyEquivalent, pair[1].weeklyEquivalent)));
    }
  }

  // --- 9. unknown_merchant: card spending we cannot categorise, >= 5% of everyday spend ---
  // --- 10. large_one_off: one debit > 25% of monthly income ---
  {
    const obligationIds = new Set(obligations.flatMap((o) => o.txnIds));
    // Same window as the spending profile: the last 8 full Mon-Sun weeks (fewer for short histories).
    const thisWeek = weekStartOf(asOf);
    const windowEnd = addDays(thisWeek, -1);
    let windowStart = addDays(thisWeek, -7 * UNKNOWN_WEEKS);
    let weeks = UNKNOWN_WEEKS;
    const first = i.txns.reduce<IsoDay | undefined>((m, t) => (!m || t.date < m ? t.date : m), undefined);
    if (first && first > windowStart) {
      weeks = Math.max(1, Math.min(UNKNOWN_WEEKS, Math.floor(diffDays(first, thisWeek) / 7)));
      windowStart = addDays(thisWeek, -7 * weeks);
    }
    let discretionary = 0;
    const unknown = new Map<string, { total: number; latest: Txn }>();
    for (const t of i.txns) {
      if (t.date < windowStart || t.date > windowEnd || t.amount >= 0) continue;
      const key = keyOf(t);
      const oneOff = rules.some((r) => r.meaning === 'one_off' && slugKey(r.key) === slugKey(key));
      if (oneOff) continue;
      const category = t.category ?? categorise(t, rules).category;
      if (!isDiscretionarySpend({ ...t, category }, obligationIds)) continue;
      discretionary += -t.amount;
      if (t.type === 'card' && t.categoryFrom !== 'library' && categorise(t, rules).confidence < 0.5) {
        const e = unknown.get(key);
        if (e) { e.total += -t.amount; if (t.date >= e.latest.date) e.latest = t; }
        else unknown.set(key, { total: -t.amount, latest: t });
      }
    }
    for (const [key, e] of unknown) {
      if (!key || hasRule(rules, key, 'out') || discretionary <= 0 || e.total / discretionary < UNKNOWN_SHARE) continue;
      const weekly = e.total / weeks;
      const eff = (category: Category): AnswerEffect => ({ type: 'recategorise', key, category });
      out.push(ask('unknown_merchant', key,
        `You spend about ${formatMoney(Math.round(weekly))} a week at ${bankName(e.latest)} and I can't tell what it is. What kind of spending is it?`,
        ['Food', 'Shopping', 'Bills', 'Other'], [eff('Food'), eff('Shopping'), eff('Bills'), eff('Other')], weekly));
    }

    const incomeWeekly = incomes.filter((s) => s.counted).reduce((sum, s) => sum + s.weeklyEstimate, 0);
    const threshold = (ONE_OFF_SHARE * incomeWeekly * 52) / 12;
    if (incomeWeekly > 0) {
      const big = new Map<string, Txn[]>();
      for (const t of i.txns) {
        if (t.amount >= 0 || t.type === 'atm' || !inLast(t.date, asOf, ONE_OFF_DAYS)) continue;
        // A card bill is the card's own purchases, and a transfer already being asked about is not asked about twice.
        if (isCardCompanyPayment(t) || t.unsure) continue;
        if (-t.amount <= threshold) continue;
        const category = t.category ?? categorise(t, rules).category;
        if (!isDiscretionarySpend({ ...t, category }, obligationIds)) continue;
        const key = keyOf(t);
        const list = big.get(key);
        if (list) list.push(t); else big.set(key, [t]);
      }
      for (const [key, list] of big) {
        if (!key || hasRule(rules, key, 'out')) continue;
        const biggest = list.reduce((m, t) => (-t.amount > -m.amount ? t : m), list[0]);
        const where = biggest.type === 'card' ? 'at' : 'to';
        out.push(ask('large_one_off', key,
          `Was the ${formatMoney(-biggest.amount)} ${where} ${bankName(biggest)} a one-off?`,
          ['Yes, a one-off', "No, it's regular"],
          [{ type: 'mark_one_off', txnIds: list.map((t) => t.id) }, { type: 'none' }], -biggest.amount / 52));
      }
    }
  }

  return merge(out, prior, asOf);
}

/** Carry state over from `prior`, drop duplicates, keep answered/skipped history after the live ones. */
function merge(generated: Question[], prior: Question[], asOf: IsoDay): Question[] {
  const priorById = new Map<string, Question>();
  for (const p of prior) priorById.set(p.id, p);

  const live = new Map<string, Question>();
  for (const q of generated) {
    if (live.has(q.id)) continue; // never duplicated
    const p = priorById.get(q.id);
    if (p && (p.status === 'answered' || p.status === 'skipped')) continue; // stays in history, not re-asked
    // (Review fix 2: when it was last offered again as "Still open" is carried over too, so the once-a-day limit holds.)
    live.set(q.id, p ? { ...q, status: p.status, ...(p.askedAt ? { askedAt: p.askedAt } : {}), ...(p.stillShownAt ? { stillShownAt: p.stillShownAt } : {}), ...(p.quietAt ? { quietAt: p.quietAt } : {}), ...(p.dontKnowAt ? { dontKnowAt: p.dontKnowAt } : {}) } : q);
  }
  // Task 10.2: a basket question is raised by brain/basketAsk.ts, not from the history, so a waiting one is carried over as it is
  // (none exists with BASKETS_ENABLED unset). A queued one older than BASKET_QUEUE_DAYS is dropped unasked.
  const stale: Question[] = [];
  for (const p of prior) {
    // Task 11.4: a split_paid question is raised by brain/splitPaid.ts, not from the history, so a waiting one is carried over as it is
    // (none exists with SPLIT_ENABLED unset); splitPaid.ts closes it when its share is settled another way.
    if (p.kind === 'split_paid' && (p.status === 'queued' || p.status === 'asked') && !live.has(p.id)) { live.set(p.id, p); continue; }
    if (p.kind !== 'basket' || (p.status !== 'queued' && p.status !== 'asked') || live.has(p.id)) continue;
    const day = p.basket?.day;
    if (p.status === 'queued' && (!day || diffDays(day, asOf) >= BASKET_QUEUE_DAYS)) stale.push({ ...p, status: 'skipped' });
    else live.set(p.id, p);
  }

  const history: Question[] = [];
  const seen = new Set<string>();
  for (const p of [...prior, ...stale]) {
    if ((p.status !== 'answered' && p.status !== 'skipped') || seen.has(p.id)) continue;
    seen.add(p.id);
    history.push(p);
  }

  const active = [...live.values()].sort(byImpact);
  return [...active, ...history].sort((a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status] || 0);
}
