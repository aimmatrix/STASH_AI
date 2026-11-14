// Detect recurring obligations from debits (PLAN.md section 2). Pure: asOf is passed in.
//
// Candidates: direct debits, standing orders, faster payments to a person, and
// card payments at a merchant whose kind is subscription/bill/housing/debt/savings.
// Everyday card spends never become obligations, however regular.
// Counting is conservative: bill-like items below 0.8 confidence are asked about
// but still counted (set aside); only stopped or answered-away items are not.
import { OCCURRENCES_PER_YEAR } from '../types';
import type { AnswerRule, Category, IsoDay, Obligation, Txn } from '../types';
import { diffDays, formatDayMonth } from '../clock';
import { lookupMerchant } from '../fixtures/merchants';
import type { MerchantInfo } from '../fixtures/merchants';
import {
  cadenceWords, confidenceScore, dayOfMonthOf, detectCadence, isStopped, modeOrMedian, nextOnOrAfter,
} from './cadence';
import { isPersonToPerson, normaliseKey, slugKey, titleCaseKey } from './normalise';
import { formatExact } from '../money';

const BILL_KINDS = new Set(['subscription', 'bill', 'housing', 'debt', 'savings']);
const AWAY_RULES = new Set<AnswerRule['meaning']>(['one_off', 'ignore', 'payback']);
const KEEP_RULES = new Set<AnswerRule['meaning']>(['bill', 'rent', 'savings']);

const HOUSING_WORDS = /\b(?:RENT|MORTGAGE|LANDLORD|LETTINGS?|HALLS)\b/i;
const BILL_WORDS = /COUNCIL TAX|ENERGY|WATER|ELECTRIC|BROADBAND|MOBILE|INSURANCE|TV LICEN/i;
const DEBT_WORDS = /KLARNA|CLEARPAY|\bLOAN\b|PAY IN 3|PAYPAL CREDIT/i;
const SAVINGS_WORDS = /\bSAVINGS?\b|\bISA\b/i;
// Things bought once a year by card from a merchant the library does not know: a domain, hosting, a licence, a membership or
// policy renewal. Two card payments at one of these about 12 months apart are a yearly bill, not everyday spending.
const YEARLY_WORDS = /\b(?:RENEWAL|RENEW|ANNUAL|YEARLY|DOMAINS?|HOSTING|LICEN[CS]E|MEMBERSHIP|NAMECHEAP|GODADDY|123[- ]?REG|IONOS|PORKBUN|GANDI|HOVER|CLOUDFLARE|SQUARESPACE|WIX|HOSTINGER|BLUEHOST|SITEGROUND)\b/i;
const YEARLY_SUBSCRIPTION_WORDS = /\b(?:DOMAINS?|HOSTING|NAMECHEAP|GODADDY|123[- ]?REG|IONOS|PORKBUN|GANDI|HOVER|CLOUDFLARE|SQUARESPACE|WIX|HOSTINGER|BLUEHOST|SITEGROUND)\b/i;
const YEARLY_AMOUNT_SPREAD = 1.5; // the dearest renewal at most 1.5 x the cheapest (prices move, a different purchase does not)

function ruleFor(key: string, rules: AnswerRule[]): AnswerRule | undefined {
  const slug = slugKey(key);
  let found: AnswerRule | undefined;
  for (const r of rules) {
    if (slugKey(r.key) !== slug || r.direction === 'in') continue;
    if (KEEP_RULES.has(r.meaning) || AWAY_RULES.has(r.meaning)) found = r;
  }
  return found;
}

function isCandidate(t: Txn, info: MerchantInfo | undefined, keepRule: boolean): boolean {
  if (t.amount >= 0) return false;
  if (t.type === 'transfer_own' || t.type === 'atm' || t.type === 'cash_manual' || t.type === 'refund') return false;
  if (keepRule) return true;
  if (t.type === 'direct_debit' || t.type === 'standing_order') return true;
  if (isPersonToPerson(t)) return true;
  return !!info?.kind && BILL_KINDS.has(info.kind);
}

type Kind = Obligation['kind'];

function inferKind(
  key: string, descriptions: string, info: MerchantInfo | undefined, p2p: boolean,
  rule: AnswerRule | undefined, weeklyEquivalent: number, incomeWeekly: number | undefined,
): Kind {
  if (rule?.meaning === 'rent') return 'housing';
  if (rule?.meaning === 'bill') return 'bill';
  if (rule?.meaning === 'savings') return 'savings';
  if (p2p) return incomeWeekly && weeklyEquivalent >= 0.2 * incomeWeekly ? 'housing' : 'other';
  if (info?.kind && BILL_KINDS.has(info.kind)) return info.kind as Kind;
  const text = `${key} ${descriptions}`;
  if (HOUSING_WORDS.test(text)) return 'housing';
  if (DEBT_WORDS.test(text)) return 'debt';
  if (BILL_WORDS.test(text)) return 'bill';
  if (SAVINGS_WORDS.test(text)) return 'savings';
  if (YEARLY_SUBSCRIPTION_WORDS.test(text)) return 'subscription';
  return 'other';
}

function categoryFor(kind: Kind, info: MerchantInfo | undefined): Category {
  if (info && (info.kind === kind || (kind === 'subscription' && info.kind))) return info.category;
  switch (kind) {
    case 'housing': return 'Housing';
    case 'bill': return 'Bills';
    case 'subscription': return 'Subscriptions';
    case 'debt': return 'Bills';
    case 'savings': return 'Savings';
    default: return 'Other';
  }
}

function labelFor(kind: Kind, key: string, info: MerchantInfo | undefined, p2p: boolean, rule?: AnswerRule): string {
  if (rule?.meaning === 'rent') return 'Rent';
  if (p2p) return titleCaseKey(key);
  if (info && info.kind === kind) return info.label;
  if (kind === 'housing') return /MORTGAGE/i.test(key) ? 'Mortgage' : 'Rent';
  return info?.label ?? titleCaseKey(key);
}

/** '2 of 6' in a bank description -> payments left after this one. */
function paymentsLeft(descriptions: string[]): number | undefined {
  for (let i = descriptions.length - 1; i >= 0; i--) {
    const m = descriptions[i].match(/(\d+)\s*(?:OF|\/)\s*(\d+)/i);
    if (m) {
      const left = Number(m[2]) - Number(m[1]);
      if (left > 0 && Number(m[2]) <= 60) return left;
    }
  }
  return undefined;
}

/**
 * YEARLY_RENEWAL_RULE: card payments at a merchant the library does not know are a yearly bill (a domain, a licence, a
 * policy) when ALL of its payments are about 12 months apart (detectCadence 'yearly') and of a similar size (the dearest at
 * most 1.5 x the cheapest) AND the text says it is a renewal (RENEWAL, ANNUAL, MEMBERSHIP, LICENCE, a domain or hosting company):
 * a shop or restaurant visited once a year is not a bill however regular, whether it is two visits or ten. A payment whose
 * refunds (credits with `refundOf`) cover all of it is not a payment; a part refund leaves it one.
 */
function isYearlyRenewal(list: Txn[]): boolean {
  if (list.length < 2) return false;
  const amounts = list.map((t) => Math.abs(t.amount));
  if (Math.max(...amounts) > YEARLY_AMOUNT_SPREAD * Math.min(...amounts)) return false;
  const dates = list.map((t) => t.date).sort();
  // Every gap is about a year (the yearly band of detectCadence): cheap to test, and it is the only thing that can pass.
  for (let i = 1; i < dates.length; i++) {
    const gap = diffDays(dates[i - 1], dates[i]);
    if (gap < 350 || gap > 380) return false;
  }
  return list.some((t) => YEARLY_WORDS.test(`${t.description ?? ''} ${t.counterparty ?? ''}`));
}

export function detectObligations(
  txns: Txn[], asOf: IsoDay, opts: { rules?: AnswerRule[]; incomeWeekly?: number } = {},
): Obligation[] {
  const rules = opts.rules ?? [];
  const groups = new Map<string, Txn[]>();
  // Card payments at a merchant the library does not know: never an obligation, unless they turn out to be a yearly renewal.
  const maybeYearly = new Map<string, Txn[]>();
  for (const t of txns) {
    if (t.date > asOf || t.amount >= 0) continue;
    const key = normaliseKey(t);
    if (!key) continue;
    const rule = ruleFor(key, rules);
    const info = lookupMerchant(`${t.description ?? ''} ${t.counterparty ?? ''}`.trim());
    if (!isCandidate(t, info, !!rule && KEEP_RULES.has(rule.meaning))) {
      if (t.type === 'card' && !info && !rule && !isPersonToPerson(t)) {
        const list = maybeYearly.get(key);
        if (list) list.push(t);
        else maybeYearly.set(key, [t]);
      }
      continue;
    }
    const list = groups.get(key);
    if (list) list.push(t);
    else groups.set(key, [t]);
  }
  // A payment is given back only when the refunds against it cover all of it; a part refund leaves a payment.
  const refundedOf = new Map<string, number>();
  for (const t of txns) if (t.refundOf && t.amount > 0) refundedOf.set(t.refundOf, (refundedOf.get(t.refundOf) ?? 0) + t.amount);
  for (const [key, list] of maybeYearly) {
    const kept = list.filter((t) => (refundedOf.get(t.id) ?? 0) < Math.abs(t.amount));
    if (!groups.has(key) && isYearlyRenewal(kept)) groups.set(key, kept);
  }

  const out: Obligation[] = [];
  for (const [key, list] of groups) {
    const g = [...list].sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
    if (g.length < 2) continue; // a single sighting is not a cycle
    const dates = g.map((t) => t.date);
    const cad = detectCadence(dates, { keyHint: key });
    if (cad.cadence === 'irregular') continue;

    const amounts = g.map((t) => Math.abs(t.amount));
    const latest = g[g.length - 1];
    const lastSeen = latest.date;
    const amount = Math.abs(latest.amount);
    const per = OCCURRENCES_PER_YEAR[cad.cadence];
    const weeklyEquivalent = Math.round((amount * per) / 52);
    const descriptions = g.map((t) => t.description ?? '');
    const info = lookupMerchant(`${latest.description ?? ''} ${latest.counterparty ?? ''}`.trim());
    const p2p = g.filter(isPersonToPerson).length * 2 > g.length;
    const rule = ruleFor(key, rules);
    const kind = inferKind(key, descriptions.join(' '), info, p2p, rule, weeklyEquivalent, opts.incomeWeekly);

    const confidence = confidenceScore({
      regularity: cad.regularity, amounts, sightings: g.length, lastSeen, asOf,
      intervalDays: cad.intervalDays, knownMerchant: !!info?.kind, p2p,
    });

    let dom = ['monthly', 'quarterly', 'yearly'].includes(cad.cadence)
      ? Math.round(modeOrMedian(dates.map(dayOfMonthOf)))
      : undefined;
    // A renewal date drifts (taken early, a weekend): the latest payment is the best guide to the next, not the average day.
    if (cad.cadence === 'yearly') dom = dayOfMonthOf(lastSeen);
    const stopped = isStopped(lastSeen, asOf, cad.cadence, cad.intervalDays);

    const reasons: string[] = [`${formatExact(amount)} ${cadenceWords(cad.cadence)}, seen ${g.length} times`];
    if (g.length === 2) reasons.push('Only seen twice so far');
    if (p2p) reasons.push('Payments to a person, so I cannot tell if it is rent, a bill or paying someone back');
    const left = kind === 'debt' ? paymentsLeft(descriptions) : undefined;
    if (left !== undefined) reasons.push(`${left} payments left`);

    let status: Obligation['status'];
    let counted: boolean;
    if (rule && KEEP_RULES.has(rule.meaning)) {
      status = 'confirmed'; counted = true;
      reasons.push('You told me this is a regular payment');
    } else if (rule) {
      status = 'excluded'; counted = false;
      reasons.push(`You told me to leave this out (${rule.meaning.replace('_', ' ')})`);
    } else if (stopped) {
      status = 'needs_answer'; counted = false;
      reasons.push(`No payment since ${formatDayMonth(lastSeen)} (${diffDays(lastSeen, asOf)} days), so it looks stopped`);
    } else if (confidence >= 0.8) {
      status = 'assumed'; counted = true;
    } else {
      status = 'needs_answer'; counted = true; // uncertain bill-like items are set aside
    }

    const nextDue = stopped || status === 'excluded'
      ? undefined
      : nextOnOrAfter(lastSeen, cad.cadence, asOf, { dayOfMonth: dom, intervalDays: cad.intervalDays });

    const ob: Obligation = {
      id: `obl_${slugKey(key)}`, key, label: labelFor(kind, key, info, p2p, rule), kind,
      category: categoryFor(kind, info), cadence: cad.cadence, amount, weeklyEquivalent,
      txnIds: g.map((t) => t.id), confidence, status, counted, reasons,
    };
    if (dom !== undefined) ob.dayOfMonth = dom;
    if (nextDue) ob.nextDue = nextDue;
    out.push(ob);
  }

  return out.sort((a, b) => b.weeklyEquivalent - a.weeklyEquivalent || a.id.localeCompare(b.id));
}
