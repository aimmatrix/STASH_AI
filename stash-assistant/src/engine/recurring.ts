// Detect recurring obligations from debits (PLAN.md section 2). Pure: asOf is passed in.
//
// Candidates: direct debits, standing orders, faster payments to a person, and
// card payments at a merchant whose kind is subscription/bill/housing/debt/savings.
// Everyday card spends never become obligations, however regular.
// Counting is conservative: bill-like items below 0.8 confidence are asked about
// but still counted (set aside); only stopped or answered-away items are not.
import { OCCURRENCES_PER_YEAR } from '../types';
import type { AnswerRule, Category, IsoDay, Obligation, Pence, Txn } from '../types';
import { diffDays, formatDayMonth } from '../clock';
import { APP_CATEGORY_RULES, lookupMerchant } from '../fixtures/merchants';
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
const YEARLY_AMOUNT_SPREAD = 1.5;
// Owner, 30 Nov 2026 (Lunch Flow, Chase UK): a card payment whose merchant name says it is a subscription or membership
// ("Anthropic Claude Subscription") is one, whether or not the merchant library knows the company.
const SUBSCRIPTION_WORDS = /\b(?:SUBSCRIPTIONS?|SUBSCRIBE|MEMBERSHIP|MONTHLY PLAN|PREMIUM PLAN)\b/i;
/**
 * Library entries that name a KIND of service, not a company ('Video streaming' for HBO Max, NOW TV, DAZN...). A list of someone's
 * own subscriptions says the company's name, from the payment itself.
 */
const GENERIC_LABEL_KEYS = new Set(['VIDEO STREAMING', 'MUSIC STREAMING', 'CLOUD AND APPS', 'APPS AND TOOLS', 'GYM', 'GAMING SUBSCRIPTION']);
/** FIXED_MONTHLY_RULE: an unknown merchant taking the SAME amount (to the penny) at least this many times, about monthly. */
const FIXED_MONTHLY_MIN = 3;
/** ...and at most this much each time (a plan's price; a bigger fixed card payment is rent or a loan, and those need the person's word). */
const FIXED_MONTHLY_MAX: Pence = 10_000; // the dearest renewal at most 1.5 x the cheapest (prices move, a different purchase does not)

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
  if (!info && SUBSCRIPTION_WORDS.test(`${t.description ?? ''} ${t.counterparty ?? ''}`)) return true;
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
  if (SUBSCRIPTION_WORDS.test(text)) return 'subscription';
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

/** The company's own name from a payment ('HBO Max'), when it is short and plain; undefined otherwise. */
function ownName(t: Txn | undefined): string | undefined {
  const raw = (t?.counterparty || t?.description || '').replace(/[*_`<>]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!raw || raw.length > 30 || /\d{4,}/.test(raw)) return undefined;
  return raw === raw.toUpperCase() ? titleCaseKey(raw) : raw;
}

function labelFor(kind: Kind, key: string, info: MerchantInfo | undefined, p2p: boolean, rule?: AnswerRule, latest?: Txn): string {
  if (rule?.meaning === 'rent') return 'Rent';
  if (p2p) return titleCaseKey(key);
  if (info && GENERIC_LABEL_KEYS.has(info.key)) return ownName(latest) ?? info.label;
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

/** Payments grouped by their exact amount (pence), each group in date order. */
function byAmount(list: Txn[]): Txn[][] {
  const m = new Map<number, Txn[]>();
  for (const t of list) (m.get(t.amount) ?? m.set(t.amount, []).get(t.amount)!).push(t);
  return [...m.values()].map((g) => [...g].sort((a, b) => a.date.localeCompare(b.date)));
}

/**
 * FIXED_MONTHLY_RULE (owner, 30 Nov 2026: Chase via Lunch Flow names "Anthropic", "Supabase", "Lyca Mobile" plainly, and none is in the
 * merchant library): card payments at a merchant the library does not know are a regular payment when at least FIXED_MONTHLY_MIN of
 * them are the SAME amount to the penny and about a month apart. Shops and restaurants never charge the same pence month after month;
 * a plan does. Only those payments make the regular one (the merchant's other, different amounts are left as spending).
 */
// (Sol's live test, 30 Nov 2026: on made-up sample banks the rule listed Unibet, overdraft fees, hotels and corner shops as subscriptions,
// £1,908 a month. A plan is billed on the SAME day each month, is still being taken, and is never a fee, interest, a bet, or a shop,
// café, taxi or other everyday place the category rules already know.)
const NOT_A_PLAN = /\b(?:FEES?|INTEREST|CHARGES?|CHARGED|OVERDRAFT|COMMISSION|PENALTY|COUNCIL|HMRC|REVENUE|TAX|BET|BETS|BETTING|CASINO|POKER|POKERSTARS|UNIBET|BET365|LOTTO|LOTTERY|BINGO|SLOTS|HOTELS?|TAXI|CABS?|CARS|GARAGE|ARENA|STORES?|SHOP|MARKET|CONVENIENCE|VETS?|VETERINARY)\b/i;
const PLAN_DAY_SPREAD = 4;
const PLAN_RECENT_DAYS = 45;
/**
 * Owner, 3 Dec 2026 ("go through the previous months and see what are recurring"): a plan priced in another currency (most apps and
 * tools bill in dollars) comes out a few pence different every month, so it never met the same-to-the-penny rule and was missing from
 * the subscriptions list. Payments within NEAR_AMOUNT_SPREAD of each other, at most one in any calendar month, are one price too. The
 * rest of the rule (same day of the month, still being taken, never a fee, a bet or an everyday shop) is unchanged.
 */
const NEAR_AMOUNT_SPREAD = 1.08;
function nearAmount(list: Txn[]): Txn[][] {
  const sorted = [...list].sort((a, b) => Math.abs(a.amount) - Math.abs(b.amount));
  const out: Txn[][] = [];
  let run: Txn[] = [];
  for (const t of sorted) {
    if (run.length > 0 && Math.abs(t.amount) > Math.abs(run[0]!.amount) * NEAR_AMOUNT_SPREAD) { out.push(run); run = []; }
    run.push(t);
  }
  if (run.length > 0) out.push(run);
  return out
    .filter((g) => new Set(g.map((t) => t.date.slice(0, 7))).size === g.length)
    .map((g) => [...g].sort((a, b) => a.date.localeCompare(b.date)));
}
function fixedMonthly(list: Txn[], asOf: IsoDay): Txn[] | null {
  const priced = (groups: Txn[][]) => groups
    .filter((g) => g.length >= FIXED_MONTHLY_MIN && Math.max(...g.map((t) => -t.amount)) <= FIXED_MONTHLY_MAX)
    .sort((a, b) => b.length - a.length)[0];
  const best = priced(byAmount(list)) ?? priced(nearAmount(list));
  if (!best) return null;
  const text = best.map((t) => `${t.description ?? ''} ${t.counterparty ?? ''}`).join(' ');
  if (NOT_A_PLAN.test(text)) return null;
  const everyday = APP_CATEGORY_RULES.find((r) => r.pattern.test(text))?.category;
  if (everyday && everyday !== 'Subscriptions') return null;
  const days = best.map((t) => dayOfMonthOf(t.date));
  if (Math.max(...days) - Math.min(...days) > PLAN_DAY_SPREAD) return null;
  if (diffDays(best[best.length - 1]!.date, asOf) > PLAN_RECENT_DAYS) return null;
  const cad = detectCadence(best.map((t) => t.date));
  return cad.cadence === 'monthly' ? best : null;
}

/**
 * Card payments at one subscription merchant that are really two or more plans side by side ('Amazon Prime' £8.99 and 'Prime Video'
 * £4.99 both read as AMAZON PRIME; several Apple plans): when two or more exact amounts each come up at least twice AND their runs of
 * dates overlap, each amount is its own regular payment. A price rise (the old amount stops, the new one starts) never overlaps, so it
 * stays one payment. Card payments only: a direct debit that varies (energy) is one bill.
 */
function splitPlans(list: Txn[]): Txn[][] {
  if (!list.every((t) => t.type === 'card')) return [list];
  const runs = byAmount(list).filter((g) => g.length >= 2);
  if (runs.length < 2) return [list];
  const overlap = runs.some((a, i) => runs.some((b, j) => i !== j && a[0].date <= b[b.length - 1].date && b[0].date <= a[a.length - 1].date));
  return overlap ? runs : [list];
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
  const fixedKeys = new Set<string>();
  for (const [key, list] of maybeYearly) {
    const kept = list.filter((t) => (refundedOf.get(t.id) ?? 0) < Math.abs(t.amount));
    if (groups.has(key)) continue;
    if (isYearlyRenewal(kept)) groups.set(key, kept);
    else {
      const fixed = fixedMonthly(kept, asOf);
      if (fixed) { groups.set(key, fixed); fixedKeys.add(key); }
    }
  }

  const runs: [string, Txn[], boolean][] = [];
  for (const [key, list] of groups) {
    const plans = splitPlans(list);
    for (const p of plans) runs.push([key, p, plans.length > 1]);
  }

  const out: Obligation[] = [];
  for (const [key, list, split] of runs) {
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
    const inferred = inferKind(key, descriptions.join(' '), info, p2p, rule, weeklyEquivalent, opts.incomeWeekly);
    // FIXED_MONTHLY_RULE: the same small price every month at a company the library does not know is a subscription.
    const kind: Kind = inferred === 'other' && fixedKeys.has(key) ? 'subscription' : inferred;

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
      id: split ? `obl_${slugKey(key)}_${amount}` : `obl_${slugKey(key)}`, key, label: (split && !p2p ? ownName(latest) : undefined) ?? labelFor(kind, key, info, p2p, rule, latest), kind,
      category: categoryFor(kind, info), cadence: cad.cadence, amount, weeklyEquivalent,
      txnIds: g.map((t) => t.id), confidence, status, counted, reasons,
    };
    if (dom !== undefined) ob.dayOfMonth = dom;
    if (nextDue) ob.nextDue = nextDue;
    out.push(ob);
  }

  return out.sort((a, b) => b.weeklyEquivalent - a.weeklyEquivalent || a.id.localeCompare(b.id));
}
