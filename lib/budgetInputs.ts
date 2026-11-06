// lib/budgetInputs.ts
//
// What "Build from spending" (budget editor) and "Rebalance your budget"
// (dashboard) plan with, read ONE way (review 2026-10-30,
// docs/reviews/build-from-spending-review-and-proposal-2026-10-30.md):
//
//   commitments  Every bill the shared inventory (lib/commitmentInventory.ts)
//                knows: subscriptions (a tracked Stash Pro charge included, under
//                the same rules), finite BNPL plans, the user's own bills
//                (obligations), standalone recurring payments and pending
//                planned expenses. The inventory reconciles them so each
//                liability is counted once; here each gets a budget category
//                and a monthly planning amount.
//   history      Spending, with the past payments that ARE one of those
//                commitments matched and taken out (matchCommitmentCharges), so
//                next month's rent is not added on top of the same rent's past
//                payments. A match that is only likely is kept as one cost and
//                listed for review; an ambiguous one is not merged and is listed.
//   window       What is due before the next payday, net of the pots that fund
//                it, against the money there now (buildPaymentWindow). A monthly
//                plan can fit while a bill before payday does not.
//
// Storage contract (currency). Subscriptions and legacy recurring rows carry an
// honest currency_code: a foreign one is converted with the rate fetched for this
// build (its time is `ratesCheckedAt`), and one without a rate is UNRESOLVED,
// never priced at 0 and never silently dropped. Obligation and pot amounts are
// read in the home currency whatever their tag: the currency switch's Convert
// rescales those amounts and leaves currency_code as it was
// (context/CurrencyContext.tsx), so converting by that tag converted twice. That
// is why the budget no longer reads calculate_monthly_obligation_need.
//
// Monthly plan vs payment window. The monthly plan holds each bill's ongoing
// cost: its average month; a finite plan never more than is left to pay; an
// irregular bill (quarterly, half-yearly, yearly, one-off) due AFTER the window
// at least what still has to be put aside each month to meet it, net of its pot.
// An occurrence due INSIDE the window belongs to the window, so the same money
// is never planned twice. Future income is never counted before it arrives: the
// window ends at payday.

import { currencyMinorUnitFactor, roundMoney } from '../constants/Currencies';
import { canonicalizeTransactionCategory } from './budgetCategories';
import { BILL_LIKE_CATEGORIES } from './billLikeCategories';
import {
    allocatePotFunding,
    commitmentKey,
    CommitmentSourcesReadError,
    fetchCommitmentRates,
    fetchCommitmentSources,
    foreignCurrencies,
    rawCommitmentOccurrences,
    reconcileCommitments,
    subscriptionCommitmentId,
    subscriptionCommitments,
    withSubscriptionFunding,
    type Commitment,
    type CommitmentInventory,
    type CommitmentSources,
    type InventorySubscriptionRow,
} from './commitmentInventory';
import { deriveLiquidCash, engineSubscriptionsFilter, walletKnownFromTransactions } from './safeToSpend';
import { monthlyAmountOf } from './subscriptionMath';
import { isCountableIncome, isCountableSpend, isForeignLinkedTxn } from './transactionFilters';
import { commitmentCategoryFromName, transactionMerchantKey, type AuditTransaction } from './spendingAudit';
import { computeMonthlyGoalContribution, type GoalLite } from './budgetRestructure';
import { getPayCycle, type PaydayProfile } from '../utils/payCycle';
import { isIrregularFrequency } from '../utils/paydayLogic';
import { calendarMonthsBetween, dayKeyFromNumber, localDayNumber } from '../utils/calendarDays';
import { NAME_SEPARATOR } from './nameSeparators';
import { forecastMonthlySpending, type SpendingForecast } from '../supabase/functions/_shared/spendingForecast';

// ─── Types ───────────────────────────────────────────────────────────────────

export interface BudgetSubscriptionRow extends InventorySubscriptionRow {
    category?: string | null;
}

/** A commitment as the budget plans it. */
export interface BudgetCommitment extends Commitment {
    /** Canonical budget category. */
    category: string;
    /** subscription: its own category; history: its matched past payments'; name: by name. */
    categorySource: 'subscription' | 'history' | 'name';
    /** The ongoing monthly planning amount (see the header). */
    monthly: number;
    /** The plain average month of the cadence (0 for a one-off). */
    steadyMonthly: number;
    /** Last payment of a finite plan, 'YYYY-MM-DD'. */
    endsOn: string | null;
    /** The bill's own currency, when it was converted. */
    original?: { currency: string; amount: number; rate: number };
    /** Set when `monthly` is a catch-up: what is still to pay at the next
     *  irregular payment (net of its pot) and when, so the plan can say why. */
    savingFor?: { amount: number; due: string };
}

/** A required bill whose amount cannot be put in the home currency or used. */
export interface UnresolvedCommitment {
    id: string;
    name: string;
    reason: 'needs_exchange_rate' | 'invalid';
    currency: string | null;
}

/** History that IS a commitment's past payments. */
export interface ChargeMatch {
    commitmentId: string;
    /** name: the payee's name and amount match. amount: the only bill-like payee at
     *  that amount, treated as the same bill and listed for review. previous: a
     *  regular payee it replaced (a new landlord or supplier), whose payments all
     *  stopped before this bill's began; listed for review too. */
    basis: 'name' | 'amount' | 'previous';
    merchant: string;
    category: string;
    transactionIds: string[];
}

/** Several payees could be this bill: not merged, listed for review. */
export interface PossibleMatch {
    commitmentId: string;
    merchants: string[];
}

export interface PaymentWindowItem {
    commitmentId: string;
    name: string;
    due: string;
    /** Still to come out of spendable money (net of pot funding). */
    amount: number;
    /** Covered by a pot. */
    funded: number;
}

export interface PaymentWindow {
    from: string;
    /** Exclusive end. */
    until: string;
    /** The window ends on the user's next payday (else 30 days). */
    untilIsPayday: boolean;
    /** Spendable money now; null = unknown (no balance to check against). */
    cash: number | null;
    items: PaymentWindowItem[];
    billsDue: number;
    potFunded: number;
    /** Essential day-to-day costs for the days in the window. */
    essentials: number;
    /** cash − bills − essentials; null when cash is unknown. */
    left: number | null;
    /** The first point the money runs out: on a bill's date (named), or by the end. */
    shortfall: { date: string; amount: number; name: string | null } | null;
}

/** Everything the planner reads, loaded once (loadBudgetBuildInputs). */
export interface BudgetBuildInputs {
    now: Date;
    homeCurrency: string;
    /** Spending history in the window: samples, foreign linked rows and unreviewed
     *  linked categories already removed. */
    transactions: AuditTransaction[];
    historyStart: string;
    subscriptions: BudgetSubscriptionRow[];
    sources: CommitmentSources;
    rates: Map<string, number>;
    /** When the exchange rates were fetched (ISO); null when none were needed. */
    ratesCheckedAt: string | null;
    /** Spendable money now; null = unknown. */
    cash: number | null;
    /** The user's next payday, when they told us one. */
    payday: string | null;
    /** profiles.monthly_income read with everything else (0 = not set); null when
     *  the profile could not be read. A plan checked at save takes its income from
     *  here, never from when the editor opened (re-review 2026-10-31, R1). */
    monthlyIncome?: number | null;
}

// ─── Small helpers ───────────────────────────────────────────────────────────

const DAY_MS = 86_400_000;
const DAYS_PER_MONTH = 30.44;
const WINDOW_FALLBACK_DAYS = 30;
const IRREGULAR_HORIZON_DAYS = 366;

function parseDay(value: string | null | undefined): Date | null {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value ?? '');
    if (!m) return null;
    const d = new Date(+m[1], +m[2] - 1, +m[3]);
    return d.getMonth() === +m[2] - 1 ? d : null;
}

/** A local calendar day as 'YYYY-MM-DD'. */
const isoDay = (d: Date): string => dayKeyFromNumber(localDayNumber(d));

function startOfDay(d: Date): Date {
    return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

function addDays(d: Date, days: number): Date {
    return new Date(d.getFullYear(), d.getMonth(), d.getDate() + days);
}

function dayGap(a: Date, b: Date): number {
    return Math.round((Date.UTC(b.getFullYear(), b.getMonth(), b.getDate())
        - Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())) / DAY_MS);
}

/** Calendar months between two local days (a yearly bill due today is 12
 *  months from its next renewal, not 365 / 30.44 = 11.99). */
const monthsBetween = (from: Date, to: Date): number => calendarMonthsBetween(
    { year: from.getFullYear(), month: from.getMonth(), day: from.getDate() },
    { year: to.getFullYear(), month: to.getMonth(), day: to.getDate() },
);

/** The longest gap one cadence leaves between payments, in days. */
const CADENCE_MAX_DAYS: Record<Commitment['cadence'], number> = {
    once: 1, weekly: 7, biweekly: 14, monthly: 31, quarterly: 92, semi_annual: 184, yearly: 366,
};

// ─── Commitments ─────────────────────────────────────────────────────────────

/** The average month of one cadence; a one-off has none. */
export function steadyMonthlyOf(c: Pick<Commitment, 'amount' | 'cadence'>): number {
    switch (c.cadence) {
        case 'weekly':
        case 'biweekly':
        case 'monthly':
        case 'yearly':
            return monthlyAmountOf({ amount: c.amount, cycle: c.cadence });
        case 'quarterly': return c.amount / 3;
        case 'semi_annual': return c.amount / 6;
        default: return 0;
    }
}

/**
 * Every commitment the budget plans with: the inventory's (obligations,
 * standalone recurring, planned) plus the subscriptions, each in the home
 * currency, with what could not be resolved named rather than dropped.
 */
export function collectCommitments(
    subscriptions: readonly BudgetSubscriptionRow[],
    sources: CommitmentSources,
    opts: { homeCurrency: string; rates: ReadonlyMap<string, number>; now: Date },
): {
    inventory: CommitmentInventory;
    commitments: Commitment[];
    subscriptionCategories: Map<string, string>;
    originals: Map<string, { currency: string; amount: number; rate: number }>;
    unresolved: UnresolvedCommitment[];
} {
    const home = opts.homeCurrency.toUpperCase();
    // An active subscription with an amount but no usable date is a bill whose
    // timing is unknown: the inventory never reserves it (nor lets it shadow a
    // dated copy), and it is named below.
    const undated = new Set<number>();
    subscriptions.forEach((row, index) => {
        if (row.is_active === false || row.is_sample === true) return;
        const amount = Number(row.amount);
        const due = row.next_billing_date;
        const hasDate = due instanceof Date ? Number.isFinite(due.getTime()) : !!parseDay(due);
        if (Number.isFinite(amount) && amount > 0 && !hasDate) undated.add(index);
    });
    const inventory = reconcileCommitments(sources, subscriptions, { homeCurrency: home, rates: opts.rates, now: opts.now });
    const subs = subscriptionCommitments(subscriptions, home, opts.rates);
    const subscriptionCategories = new Map<string, string>();
    const originals = new Map<string, { currency: string; amount: number; rate: number }>();
    const savingsSubs = new Set<string>();
    subscriptions.forEach((row, index) => {
        const id = subscriptionCommitmentId(row, index);
        const category = canonicalizeTransactionCategory(row.category || 'Subscriptions');
        // A "subscription" filed under Savings is money put aside, not spent.
        if (category === 'Savings') savingsSubs.add(id);
        subscriptionCategories.set(id, category);
        const code = row.currency_code?.toUpperCase();
        const rate = code ? opts.rates.get(code) : undefined;
        if (code && code !== home && rate) originals.set(id, { currency: code, amount: Number(row.amount), rate });
    });
    for (const r of sources.recurring) {
        const code = r.currency_code?.toUpperCase();
        const rate = code ? opts.rates.get(code) : undefined;
        if (code && code !== home && rate) originals.set(`recurring_payment:${r.id}`, { currency: code, amount: Math.abs(Number(r.amount)), rate });
    }

    const nameOf = new Map<string, { name: string; currency: string | null; positive: boolean }>();
    subscriptions.forEach((row, index) => nameOf.set(subscriptionCommitmentId(row, index), {
        name: String(row.merchant ?? row.name ?? '').trim(), currency: row.currency_code ?? null, positive: Number(row.amount) > 0,
    }));
    for (const r of sources.recurring) nameOf.set(`recurring_payment:${r.id}`, { name: String(r.name ?? '').trim(), currency: r.currency_code ?? null, positive: Math.abs(Number(r.amount)) > 0 });
    for (const o of sources.obligations) nameOf.set(`obligation:${o.id}`, { name: String(o.name ?? '').trim(), currency: null, positive: Number(o.total_amount) > 0 });
    for (const p of sources.planned) nameOf.set(`planned_cashflow:${p.id}`, { name: String(p.label ?? '').trim(), currency: p.currency_code ?? null, positive: Math.abs(Number(p.amount)) > 0 });

    const unresolved: UnresolvedCommitment[] = [];
    // Money put aside (a Savings-category "subscription") is out of the plan
    // either way, so it never blocks the plan's checks.
    for (const id of subs.unconverted) {
        if (savingsSubs.has(id)) continue;
        const info = nameOf.get(id);
        unresolved.push({ id, name: info?.name ?? '', reason: 'needs_exchange_rate', currency: info?.currency?.toUpperCase() ?? null });
    }
    subscriptions.forEach((row, index) => {
        const id = subscriptionCommitmentId(row, index);
        if (undated.has(index) && !savingsSubs.has(id)) unresolved.push({ id, name: nameOf.get(id)?.name ?? '', reason: 'invalid', currency: null });
    });
    for (const e of inventory.excluded) {
        const info = nameOf.get(e.id);
        if (e.reason === 'needs_exchange_rate') {
            unresolved.push({ id: e.id, name: info?.name ?? '', reason: 'needs_exchange_rate', currency: info?.currency?.toUpperCase() ?? null });
        } else if (e.reason === 'invalid' && info?.positive) {
            // A real amount without a usable date: the bill exists, when is unknown.
            unresolved.push({ id: e.id, name: info.name, reason: 'invalid', currency: null });
        }
    }

    const commitments = [
        ...withSubscriptionFunding(subs.commitments, inventory).filter(c => !savingsSubs.has(c.id)),
        ...inventory.commitments,
    ];
    return { inventory, commitments, subscriptionCategories, originals, unresolved };
}

// ─── Matching past payments to commitments ───────────────────────────────────

const NAME_STOP_WORDS = new Set([
    'the', 'and', 'for', 'payment', 'payments', 'bill', 'bills', 'monthly', 'month', 'direct', 'debit',
    'standing', 'order', 'ltd', 'limited', 'plc', 'com', 'www', 'subscription', 'sub', 'fee', 'fees',
    'card', 'pay', 'paid', 'from', 'inc', 'llc', 'online', 'purchase',
]);
/** Categories whose regular payees are bills. "Other" is uncategorised: rent
 *  paid to a person's name often lands there. */
const BILL_LIKE = BILL_LIKE_CATEGORIES;
/** A payee that changed: the old one's typical payment within this share of the bill. */
const PREVIOUS_PAYEE_TOLERANCE = 0.5;

/** Words of a name, split as bill keys are (lib/nameSeparators); a two-character
 *  word of letters outside a–z (Arabic, Cyrillic, CJK) counts. */
const WORD_SEPARATORS = new RegExp(`${NAME_SEPARATOR}+`);
function nameTokens(text: string | null | undefined): Set<string> {
    return new Set(String(text ?? '').toLowerCase().split(WORD_SEPARATORS)
        .filter(t => (t.length >= 3 || (t.length === 2 && /[^\x00-\x7f]/.test(t))) && !NAME_STOP_WORDS.has(t)));
}

interface PayeeEntry { id: string; amount: number; month: string; category: string; time: number; label: string }

interface Payee {
    /** The merchant key alone: one landlord filed under two categories is one payee. */
    key: string;
    merchant: string;
    tokens: Set<string>;
    entries: PayeeEntry[];
}

/** Real, regular spending the audit would count (not a pot/goal move, an
 *  adjustment, a one-off or a raw foreign-currency linked row), with an id to
 *  take it out by. */
const isRegularExpense = (t: AuditTransaction, currencyCode: string): boolean =>
    t.type !== 'income' && t.type !== 'transfer' && isCountableSpend(t) && t.is_one_off !== true && !!t.id
    && !isForeignLinkedTxn(t, currencyCode);

/** How many payments a month a cadence makes. */
const perMonthOf = (cadence: Commitment['cadence']) => (cadence === 'weekly' ? 5 : cadence === 'biweekly' ? 3 : 1);

/** Paid like the bill: no more than its cadence's payments in a month, with up
 *  to a quarter of the months allowed one extra (a late or doubled payment).
 *  A name match may have one such month even in a short history, as long as
 *  another month is normal. Weekly shopping at the bill's price is not the bill.
 *  `bills` same-priced bills of one payee may each be paid every month. */
function paidLikeBill(entries: readonly PayeeEntry[], cadence: Commitment['cadence'], byName = false, bills = 1): boolean {
    const perMonth = new Map<string, number>();
    for (const e of entries) perMonth.set(e.month, (perMonth.get(e.month) ?? 0) + 1);
    const allowed = perMonthOf(cadence) * bills;
    const over = [...perMonth.values()].filter(n => n > allowed).length;
    const slack = Math.floor(perMonth.size / 4);
    return over <= slack || (byName && over === 1 && perMonth.size > 1);
}

/** One price at a time, like a membership rather than shopping: in date order
 *  the amount never moves by more than 2%, or (with four or more payments) moves
 *  at most once per six payments, a price rise (£30 for eight months, then £33). */
function onePriceAtATime(entries: readonly PayeeEntry[]): boolean {
    if (entries.length === 0) return false;
    const byTime = [...entries].sort((a, b) => a.time - b.time || a.id.localeCompare(b.id));
    let changes = 0;
    for (let i = 1; i < byTime.length; i++) {
        if (Math.abs(byTime[i].amount - byTime[i - 1].amount) > 0.02 * byTime[i - 1].amount + 1e-9) changes++;
    }
    return changes === 0 || (byTime.length >= 4 && changes <= Math.max(1, Math.floor(byTime.length / 6)));
}

/** The category most of the matched payments carry (ties: a bill category, then A–Z). */
function categoryOf(entries: readonly PayeeEntry[]): string {
    const counts = new Map<string, number>();
    for (const e of entries) counts.set(e.category, (counts.get(e.category) ?? 0) + 1);
    const ranked = [...counts].sort((a, b) => b[1] - a[1]
        || Number(BILL_LIKE.has(b[0])) - Number(BILL_LIKE.has(a[0]))
        || a[0].localeCompare(b[0]));
    return ranked[0]?.[0] ?? 'Other';
}

/**
 * Which past payments are a commitment's own. Payees are matched in a fixed
 * order (largest bill first, payees by key), so the result never depends on
 * the order rows arrive in.
 *
 * 1. Name: the payee shares a word with the bill and is paid like it (see
 *    paidLikeBill) within 25% of the amount, an old price included. A payee
 *    carrying the bill's whole name ("Netflix", "TFL TRAVEL CH" for "TfL Travel")
 *    is matched in any category. One whose name is only part of the bill's
 *    ("PureGym" for "PureGym membership", "Amazon" for "Amazon Prime") is matched
 *    in any category only at one price at a time; otherwise, like any partial
 *    overlap ("Home Bargains" for "Home insurance"), only where bills are filed
 *    (BILL_LIKE, the bill's own category or Other). More shared words win, then
 *    more payments.
 * 2. Amount: for bills left unmatched, the ONLY such payee paying within 2% of
 *    the amount, paid like the bill. Its payments within 25% are then the bill's
 *    (a price rise). Two or more candidates are not guessed between: the bill is
 *    listed as possible.
 * 3. Previous payee: for a bill matched in a bill category (Housing, Bills,
 *    Subscriptions; not the grab-bag Other), a payee in that category paid like it
 *    at roughly its amount, whose payments all stopped before the bill's own
 *    began, is the payee it replaced (moving flat, switching supplier). A payee
 *    another bill could be, or one already paying a bill, is never taken.
 * Each PAYMENT belongs to at most one bill; a payee can pay several (code review
 * 2026-10-31, finding 3: £20 and £5 Apple subscriptions match their own
 * charges). Bills of one payee at the same price share its payments, a cadence's
 * worth each month apiece, since which is which changes nothing. One-offs have
 * no past payments to match.
 */
export function matchCommitmentCharges(
    commitments: readonly (Commitment & { category?: string })[],
    transactions: readonly AuditTransaction[],
    opts: { currencyCode: string },
): { matches: ChargeMatch[]; possible: PossibleMatch[]; chargeIds: Set<string> } {
    const minor = 1 / currencyMinorUnitFactor(opts.currencyCode);
    const byKey = new Map<string, Payee>();
    const seen = new Set<string>();
    for (const t of transactions) {
        if (!isRegularExpense(t, opts.currencyCode)) continue;
        const id = String(t.id);
        if (seen.has(id)) continue;
        seen.add(id);
        const merchant = transactionMerchantKey(t);
        if (!merchant) continue;
        let payee = byKey.get(merchant);
        if (!payee) {
            payee = { key: merchant, merchant: '', tokens: nameTokens(merchant), entries: [] };
            byKey.set(merchant, payee);
        }
        payee.entries.push({
            id,
            amount: Math.abs(Number(t.amount)),
            month: String(t.created_at).slice(0, 7),
            category: canonicalizeTransactionCategory(t.category || 'Other'),
            time: new Date(t.created_at).getTime(),
            label: String(t.merchant || t.description || '').trim(),
        });
    }
    // Shown as the latest spelling ("NETFLIX.COM" one month, "Netflix" the next),
    // whatever order the rows came in.
    for (const payee of byKey.values()) {
        payee.merchant = [...payee.entries]
            .sort((a, b) => b.time - a.time || a.label.localeCompare(b.label))[0].label;
    }
    const payees = [...byKey.values()].sort((a, b) => a.key.localeCompare(b.key));
    // A hair of slack: 1.01 against 0.99 is exactly 2 minor units, not a float more.
    const near = (a: number, b: number) => Math.abs(a - b) <= 0.25 * b + 1e-9;
    const close = (a: number, b: number) => Math.abs(a - b) <= Math.max(0.02 * b, 2 * minor) + 1e-9;
    const ownCategory = (c: Commitment & { category?: string }) => c.category ?? commitmentCategoryFromName(c.name);
    const filedAsBill = (category: string, own: string) => BILL_LIKE.has(category) || category === own || category === 'Other';

    // Payments already some bill's, and payees that pay a bill.
    const claimedTx = new Set<string>();
    const payingBill = new Set<string>();
    const open = (payee: Payee) => payee.entries.filter(e => !claimedTx.has(e.id));
    const matches: ChargeMatch[] = [];
    const matchedIds = new Set<string>();
    const recurringBills = commitments.filter(c => c.cadence !== 'once' && c.amount > 0)
        .sort((a, b) => b.amount - a.amount || a.id.localeCompare(b.id));
    const claim = (c: Commitment, basis: ChargeMatch['basis'], payee: Payee, entries: readonly PayeeEntry[]) => {
        for (const e of entries) claimedTx.add(e.id);
        payingBill.add(payee.key);
        matchedIds.add(c.id);
        matches.push({ commitmentId: c.id, basis, merchant: payee.merchant, category: categoryOf(entries), transactionIds: entries.map(e => e.id) });
    };
    /** This bill's share when `bills` same-priced bills split one payee's
     *  payments: in date order, its fair part of each month (the rest stay open). */
    const shareOf = (hits: readonly PayeeEntry[], bills: number): PayeeEntry[] => {
        if (bills <= 1) return [...hits];
        const byMonth = new Map<string, PayeeEntry[]>();
        for (const e of [...hits].sort((a, b) => a.time - b.time || a.id.localeCompare(b.id))) {
            byMonth.set(e.month, [...(byMonth.get(e.month) ?? []), e]);
        }
        return [...byMonth.values()].flatMap(list => list.slice(0, Math.ceil(list.length / bills)));
    };

    // 1. Name matches, larger bills first (rent before a £5 add-on of the same name).
    const tokensOf = new Map(recurringBills.map(c => [c.id, [...nameTokens(commitmentKey(c.name))]]));
    for (const c of recurringBills) {
        const tokens = tokensOf.get(c.id)!;
        if (tokens.length === 0) continue;
        const own = ownCategory(c);
        // Unmatched bills at this price and cadence (this one included), any payee.
        const samePrice = recurringBills.filter(o => !matchedIds.has(o.id) && o.cadence === c.cadence && close(o.amount, c.amount));
        let best: { payee: Payee; hits: PayeeEntry[]; shared: number; bills: number } | null = null;
        for (const payee of payees) {
            const shared = tokens.filter(t => payee.tokens.has(t)).length;
            if (shared === 0) continue;
            const entries = open(payee);
            // Of those, the ones this payee names in full (two "Apple" plans at
            // Apple), this one included. "Gym kids club" is not GYM's to share.
            const bills = samePrice.length === 1 ? 1
                : samePrice.filter(o => o.id === c.id || tokensOf.get(o.id)!.every(t => payee.tokens.has(t))).length;
            const pick = (near_: (a: number, b: number) => boolean) => {
                const asBill = entries.filter(e => filedAsBill(e.category, own) && near_(e.amount, c.amount));
                const anywhere = entries.filter(e => near_(e.amount, c.amount));
                return shared === tokens.length ? anywhere
                    : shared === payee.tokens.size && onePriceAtATime(anywhere) ? anywhere
                        : asBill;
            };
            // Within 25% (an old price too); failing that, at this price alone,
            // when another bill of the payee sits inside that 25% (£10 and £12).
            let hits = pick(near);
            if (hits.length > 0 && !paidLikeBill(hits, c.cadence, true, bills)) hits = pick(close);
            if (hits.length === 0 || !paidLikeBill(hits, c.cadence, true, bills)) continue;
            if (!best || shared > best.shared || (shared === best.shared && hits.length > best.hits.length)) best = { payee, hits, shared, bills };
        }
        if (best) claim(c, 'name', best.payee, shareOf(best.hits, best.bills));
    }

    // 2. Amount-only, among the payments no name match claimed.
    const wanted = new Map<string, string[]>();
    const wantedTx = new Map<string, number>();
    const candidatesOf = new Map<string, { payee: Payee; eligible: PayeeEntry[]; hits: PayeeEntry[] }[]>();
    for (const c of recurringBills) {
        if (matchedIds.has(c.id)) continue;
        const own = ownCategory(c);
        const found: { payee: Payee; eligible: PayeeEntry[]; hits: PayeeEntry[] }[] = [];
        for (const payee of payees) {
            const eligible = open(payee).filter(e => filedAsBill(e.category, own));
            const hits = eligible.filter(e => close(e.amount, c.amount));
            if (hits.length === 0 || !paidLikeBill(hits, c.cadence)) continue;
            found.push({ payee, eligible, hits });
            wanted.set(payee.key, [...(wanted.get(payee.key) ?? []), c.id]);
            for (const e of hits) wantedTx.set(e.id, (wantedTx.get(e.id) ?? 0) + 1);
        }
        candidatesOf.set(c.id, found);
    }
    const possible: PossibleMatch[] = [];
    for (const c of recurringBills) {
        const found = candidatesOf.get(c.id);
        if (!found || found.length === 0) continue;
        // Two payees, or a payment another bill could be too: not guessed between.
        const contested = found.length > 1 || found[0].hits.some(e => (wantedTx.get(e.id) ?? 0) > 1);
        if (contested) {
            possible.push({ commitmentId: c.id, merchants: [...new Set(found.map(f => f.payee.merchant))] });
            continue;
        }
        const { payee, eligible, hits } = found[0];
        // The bill's earlier price too, when it is still paid like the bill and
        // no other bill could be that payment.
        const widened = eligible.filter(e => !claimedTx.has(e.id) && (wantedTx.get(e.id) ?? 0) === 0
            && near(e.amount, c.amount)).concat(hits);
        claim(c, 'amount', payee, paidLikeBill(widened, c.cadence) ? widened : hits);
    }

    // 3. The payee a matched bill replaced.
    const timeOf = new Map(payees.flatMap(p => p.entries.map(e => [e.id, e.time] as const)));
    const billById = new Map(recurringBills.map(b => [b.id, b]));
    for (const m of [...matches]) {
        if (!BILL_LIKE.has(m.category)) continue;
        const c = billById.get(m.commitmentId)!;
        const first = m.transactionIds.reduce((t, id) => Math.min(t, timeOf.get(id) ?? Infinity), Infinity);
        let previous: { payee: Payee; entries: PayeeEntry[]; last: number } | null = null;
        for (const payee of payees) {
            if (payingBill.has(payee.key) || wanted.has(payee.key)) continue;
            const entries = payee.entries.filter(e => e.category === m.category);
            if (entries.length < 2 || entries.length < payee.entries.length / 2) continue;
            const last = entries.reduce((t, e) => Math.max(t, e.time), -Infinity);
            const months = new Set(entries.map(e => e.month)).size;
            const amounts = entries.map(e => e.amount).sort((a, b) => a - b);
            const typical = amounts[Math.floor(amounts.length / 2)];
            if (last >= first || months < 2 || !paidLikeBill(entries, c.cadence)
                || Math.abs(typical - c.amount) > PREVIOUS_PAYEE_TOLERANCE * c.amount) continue;
            if (!previous || last > previous.last) previous = { payee, entries, last };
        }
        if (previous) {
            payingBill.add(previous.payee.key);
            for (const e of previous.entries) claimedTx.add(e.id);
            matches.push({ commitmentId: c.id, basis: 'previous', merchant: previous.payee.merchant, category: m.category, transactionIds: previous.entries.map(e => e.id) });
        }
    }

    const chargeIds = new Set(matches.flatMap(m => m.transactionIds));
    return { matches, possible, chargeIds };
}

/**
 * The past bill payments (`chargeIds`) inside Rebalance's learned baselines, per
 * baseline category a month (code review 2026-10-31, finding 2). The baselines
 * (supabase/functions/_shared/personality.ts computeBaselines) average each raw
 * category over the last `windowMonths` complete UTC calendar months that had
 * any spending, or project the current month when there are none; this mirrors
 * that, so Rebalance can take the bills back out and add each commitment once,
 * as Build does. Keyed like the baselines: the category as stored, trimmed.
 */
export function commitmentChargesByCategory(
    transactions: readonly AuditTransaction[],
    chargeIds: ReadonlySet<string>,
    nowIso: string,
    windowMonths = 3,
): Record<string, number> {
    const now = new Date(nowIso);
    const current = now.getUTCFullYear() * 12 + now.getUTCMonth();
    const first = current - windowMonths;
    const monthsWithSpend = new Set<number>();
    const complete = new Map<string, number>();
    const thisMonth = new Map<string, number>();
    for (const t of transactions) {
        const at = new Date(t.created_at);
        if (!Number.isFinite(at.getTime()) || at > now) continue;
        if (t.type === 'income' || t.type === 'transfer' || !isCountableSpend(t) || t.is_one_off === true) continue;
        const month = at.getUTCFullYear() * 12 + at.getUTCMonth();
        if (month >= first && month < current) monthsWithSpend.add(month);
        if (t.id == null || !chargeIds.has(String(t.id))) continue;
        const category = (t.category && t.category.trim()) || 'Other';
        const amount = Math.abs(Number(t.amount)) || 0;
        if (month >= first && month < current) complete.set(category, (complete.get(category) ?? 0) + amount);
        else if (month === current) thisMonth.set(category, (thisMonth.get(category) ?? 0) + amount);
    }
    const out: Record<string, number> = {};
    if (monthsWithSpend.size > 0) {
        for (const [category, total] of complete) out[category] = total / monthsWithSpend.size;
        return out;
    }
    // No complete month: the baseline projects the current one; so do its bills.
    const day = now.getUTCDate();
    const days = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0)).getUTCDate();
    const scale = Math.min(2.5, Math.max(1, days / day));
    for (const [category, total] of thisMonth) out[category] = total * scale;
    return out;
}

/** How many complete months back the server's category forecasts learn from
 *  (supabase/functions/_shared/personality.ts attachSpendingForecasts). */
export const FORECAST_HISTORY_MONTHS = 36;

/** The first day of the history a category forecast for `now`'s month learns from. */
export function forecastHistoryStart(now: Date, months = FORECAST_HISTORY_MONTHS): Date {
    return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - months, 1));
}

/**
 * The forecast of each category holding matched bill payments (`chargeIds`),
 * with those payments taken out (re-review 2026-10-31, R3 and S2). The
 * baselines' own forecast predicts the whole category, bills included, and a
 * bill's trend or season is part of that prediction: taking the bills'
 * historical average back out of it counted a rising bill twice (£120, £130,
 * £140 forecast £150, minus the £130 average, plus the £150 bill: £170). And a
 * yearly bill paid every October is in October's seasonal forecast with no
 * payment in the last three months at all (£240 forecast, plus its £20 a month:
 * £260). So this forecasts what is left once the bills are out, from the same
 * months the server's forecast learns from (personality.ts
 * attachSpendingForecasts: up to 36 complete months, a month with any counted
 * spending or income is observed), with the same engine. Rebalance then adds
 * each bill at its current amount, and a category's seasonal everyday spending
 * stays in its forecast.
 *
 * Only categories with a matched payment in those months get an entry: any
 * other category's own forecast holds no bill payment the matcher knows of.
 * The history must reach `forecastHistoryStart(now, months)` for that to hold;
 * callers pass Rebalance whether it did.
 */
export function residualSpendingForecasts(
    transactions: readonly AuditTransaction[],
    chargeIds: ReadonlySet<string>,
    nowIso: string,
    months = FORECAST_HISTORY_MONTHS,
): Record<string, SpendingForecast> {
    const now = new Date(nowIso);
    if (!Number.isFinite(now.getTime())) return {};
    const current = now.getUTCFullYear() * 12 + now.getUTCMonth();
    const first = current - months;
    const observed = new Set<number>();
    const residual = new Map<string, Map<number, number>>();
    const charged = new Set<string>();
    for (const t of transactions) {
        const at = new Date(t.created_at);
        if (!Number.isFinite(at.getTime()) || at > now || t.is_one_off === true) continue;
        const month = at.getUTCFullYear() * 12 + at.getUTCMonth();
        if (month < first || month >= current) continue;
        const spend = t.type !== 'income' && t.type !== 'transfer' && isCountableSpend(t);
        if (!spend) {
            // A month with pay in it is observed too: no spending there is £0, not unknown.
            if (t.type !== 'expense' && t.type !== 'transfer' && isCountableIncome(t)) observed.add(month);
            continue;
        }
        observed.add(month);
        const category = (t.category && t.category.trim()) || 'Other';
        const totals = residual.get(category) ?? new Map<number, number>();
        // A bill-only category still gets its months, at nothing besides the bill.
        const bill = t.id != null && chargeIds.has(String(t.id));
        if (bill) charged.add(category);
        totals.set(month, (totals.get(month) ?? 0) + (bill ? 0 : Math.abs(Number(t.amount)) || 0));
        residual.set(category, totals);
    }
    const name = (index: number) => `${Math.floor(index / 12)}-${String(index % 12 + 1).padStart(2, '0')}`;
    const observedMonths = [...observed].sort((a, b) => a - b);
    const out: Record<string, SpendingForecast> = {};
    for (const category of charged) {
        const totals = residual.get(category)!;
        const forecast = forecastMonthlySpending(observedMonths.map(index => ({ month: name(index), amount: totals.get(index) ?? 0 })), name(current));
        if (forecast) out[category] = forecast;
    }
    return out;
}

// ─── Monthly planning amounts ────────────────────────────────────────────────

/**
 * Give each commitment its category and its monthly planning amount (see the
 * header). `windowEnd` is the payment window's exclusive end: an occurrence
 * before it is the window's, after it the monthly plan's.
 */
export function planCommitments(
    commitments: readonly Commitment[],
    ctx: {
        now: Date;
        windowEnd: Date;
        funding: Readonly<Record<string, number>>;
        homeCurrency: string;
        subscriptionCategories: ReadonlyMap<string, string>;
        originals: ReadonlyMap<string, { currency: string; amount: number; rate: number }>;
        matches: readonly ChargeMatch[];
    },
): BudgetCommitment[] {
    const ccy = ctx.homeCurrency.toUpperCase();
    const today = startOfDay(ctx.now);
    const horizon = addDays(today, IRREGULAR_HORIZON_DAYS);
    // A pot funds its bills' earliest occurrences first, across every bill that
    // shares it (as safe-to-spend spends it), so the catch-up below is net of what
    // the pot really has left for that occurrence.
    const occurrences = allocatePotFunding(rawCommitmentOccurrences(commitments, today, horizon), ctx.funding, ccy);
    // The bill's own payee decides its category; a replaced payee does not.
    const matchOf = new Map(ctx.matches.filter(m => m.basis !== 'previous').map(m => [m.commitmentId, m]));

    return commitments.map((c): BudgetCommitment => {
        const steady = steadyMonthlyOf(c);
        const own = occurrences.filter(o => o.commitmentId === c.id);
        // A finite plan's real last payment, even when it is beyond the horizon
        // (24 instalments left end in two years, not at the 12th).
        const last = !Number.isFinite(c.remaining) ? undefined
            : own.length >= c.remaining ? own[c.remaining - 1]
                : rawCommitmentOccurrences([c], today, addDays(today, c.remaining * CADENCE_MAX_DAYS[c.cadence] + 31)).pop();
        let monthly = Number.isFinite(c.remaining) ? Math.min(steady, c.amount * c.remaining) : steady;
        const irregular = c.cadence === 'once' || c.cadence === 'quarterly' || c.cadence === 'semi_annual' || c.cadence === 'yearly';
        let savingFor: BudgetCommitment['savingFor'];
        if (irregular) {
            const next = own.find(o => parseDay(o.due)! >= ctx.windowEnd);
            const inWindow = own.some(o => parseDay(o.due)! < ctx.windowEnd);
            // An occurrence inside the window is the window's to pay; only the next
            // one after it is saved toward here (never both).
            if (next && !(c.cadence === 'once' && inWindow)) {
                const months = Math.max(1, monthsBetween(today, parseDay(next.due)!));
                const catchUp = next.amount / months;
                if (catchUp > monthly + 1e-9) {
                    monthly = catchUp;
                    savingFor = { amount: roundMoney(next.amount, ccy), due: next.due };
                }
            }
        }
        const match = matchOf.get(c.id);
        const subscriptionCategory = ctx.subscriptionCategories.get(c.id);
        // Payments filed as Other say nothing about the bill: its name decides.
        const historyCategory = match && match.category !== 'Other' ? match.category : undefined;
        const category = c.source === 'subscription'
            ? subscriptionCategory ?? 'Subscriptions'
            : historyCategory ?? commitmentCategoryFromName(c.name);
        return {
            ...c,
            category,
            categorySource: c.source === 'subscription' ? 'subscription' : historyCategory ? 'history' : 'name',
            monthly: roundMoney(monthly, ccy),
            steadyMonthly: roundMoney(steady, ccy),
            endsOn: last ? last.due : null,
            ...(ctx.originals.get(c.id) ? { original: ctx.originals.get(c.id) } : {}),
            ...(savingFor ? { savingFor } : {}),
        };
    });
}

/** Each distinct commitment's monthly amount, summed per category. */
export function budgetCommittedMonthly(commitments: readonly BudgetCommitment[], homeCurrency: string): Record<string, number> {
    const out: Record<string, number> = {};
    for (const c of commitments) {
        if (!(c.monthly > 0) || c.category === 'Savings') continue;
        out[c.category] = roundMoney((out[c.category] ?? 0) + c.monthly, homeCurrency.toUpperCase());
    }
    return out;
}

/**
 * Inputs → every commitment, categorised, matched to its past payments and
 * given its monthly planning amount. Build and Rebalance both start here, so
 * they plan with the same bills, categories and amounts.
 */
export function budgetCommitmentsFromInputs(inputs: BudgetBuildInputs) {
    const ccy = inputs.homeCurrency;
    const collected = collectCommitments(inputs.subscriptions, inputs.sources, {
        homeCurrency: ccy, rates: inputs.rates, now: inputs.now,
    });
    const forMatching = collected.commitments.map(c => ({ ...c, category: collected.subscriptionCategories.get(c.id) }));
    const { matches, possible, chargeIds } = matchCommitmentCharges(forMatching, inputs.transactions, { currencyCode: ccy });
    const { until, untilIsPayday } = paymentWindowEnd(inputs.now, inputs.payday);
    const commitments = planCommitments(collected.commitments, {
        now: inputs.now,
        windowEnd: until,
        funding: collected.inventory.funding,
        homeCurrency: ccy,
        subscriptionCategories: collected.subscriptionCategories,
        originals: collected.originals,
        matches,
    });
    return {
        inventory: collected.inventory,
        unresolved: collected.unresolved,
        commitments,
        committedMonthly: budgetCommittedMonthly(commitments, ccy),
        matches,
        possible,
        chargeIds,
        windowEnd: until,
        untilIsPayday,
    };
}

/**
 * Rebalance's bills. Each is planned in the category its payments use over the
 * same 12 months Build reads (BUDGET_HISTORY_MONTHS), so a bill re-filed a year
 * ago is planned where it is paid now and both screens agree; its payments are
 * also matched over the whole history read (up to the forecasts' 36 months),
 * so older ones leave the forecasts too. `chargeIds` holds both: a payment
 * either matching takes out is a bill payment.
 */
export function rebalanceCommitmentsFromInputs(inputs: BudgetBuildInputs) {
    const now = inputs.now;
    const from = Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - BUDGET_HISTORY_MONTHS, 1);
    const recent = inputs.transactions.filter(t => !(Date.parse(t.created_at) < from));
    const planned = budgetCommitmentsFromInputs(recent.length === inputs.transactions.length ? inputs : { ...inputs, transactions: recent });
    if (recent.length === inputs.transactions.length) return planned;
    const older = budgetCommitmentsFromInputs(inputs);
    return { ...planned, chargeIds: new Set([...planned.chargeIds, ...older.chargeIds]) };
}

/**
 * The monthly contribution personal dated goals need, in the home currency.
 * Shared goals are left out: their target is the group's, and no member's
 * confirmed share is stored yet, so counting it would invent an allocation.
 * Rejects when a goal's currency cannot be converted (its need is unknown).
 */
export async function personalGoalsMonthlyNeed(
    goals: readonly (GoalLite & { is_shared?: boolean; currency_code?: string | null })[],
    homeCurrency: string,
    nowIso: string,
    convert: (amount: number, from: string, to: string) => Promise<{ converted: number } | null>,
): Promise<number> {
    const home = homeCurrency.toUpperCase();
    const needs = await Promise.all(goals.filter(goal => !goal.is_shared).map(async (goal) => {
        const amount = computeMonthlyGoalContribution(goal, nowIso);
        const from = String(goal.currency_code || home).toUpperCase();
        if (amount <= 0 || from === home) return amount;
        const converted = await convert(amount, from, home);
        if (!converted) throw new Error(`Could not convert goal from ${from}`);
        return converted.converted;
    }));
    return needs.reduce((sum, amount) => sum + amount, 0);
}

// ─── The payment window ──────────────────────────────────────────────────────

/** Where the window ends: the user's payday when they told us one, else 30 days. */
export function paymentWindowEnd(now: Date, payday: string | null): { until: Date; untilIsPayday: boolean } {
    const today = startOfDay(now);
    const day = parseDay(payday);
    if (day && day > today) return { until: day, untilIsPayday: true };
    return { until: addDays(today, WINDOW_FALLBACK_DAYS), untilIsPayday: false };
}

/**
 * The money due before payday: every commitment occurrence in [today, until),
 * pots spent once on the earliest first, plus essential day-to-day costs for
 * the days in between, checked against the money there now. Income is never
 * counted before it arrives (the window ends at payday). With no known balance
 * nothing is claimed: `left` and `shortfall` stay null.
 */
export function buildPaymentWindow(opts: {
    commitments: readonly Commitment[];
    funding: Readonly<Record<string, number>>;
    now: Date;
    until: Date;
    untilIsPayday: boolean;
    cash: number | null;
    /** Essential everyday costs per month (food, transport…), excluding bills. */
    essentialMonthly: number;
    homeCurrency: string;
}): PaymentWindow {
    const ccy = opts.homeCurrency.toUpperCase();
    const round = (n: number) => roundMoney(n, ccy);
    const today = startOfDay(opts.now);
    const occ = allocatePotFunding(rawCommitmentOccurrences(opts.commitments, today, opts.until), opts.funding, ccy)
        .sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : 0));
    const items: PaymentWindowItem[] = occ
        .filter(o => o.amount > 0 || o.funded > 0)
        .map(o => ({ commitmentId: o.commitmentId, name: o.name, due: o.due, amount: round(o.amount), funded: round(o.funded) }));
    const days = Math.max(0, dayGap(today, opts.until));
    const perDay = Math.max(0, opts.essentialMonthly) / DAYS_PER_MONTH;
    const essentials = round(perDay * days);
    const billsDue = round(items.reduce((s, i) => s + i.amount, 0));
    const potFunded = round(items.reduce((s, i) => s + i.funded, 0));

    let left: number | null = null;
    let shortfall: PaymentWindow['shortfall'] = null;
    if (opts.cash != null && Number.isFinite(opts.cash)) {
        const cash = opts.cash;
        left = round(cash - billsDue - essentials);
        const tolerance = 0.5 / currencyMinorUnitFactor(ccy);
        let billsSoFar = 0;
        for (const item of items) {
            if (item.amount <= 0) continue;
            billsSoFar += item.amount;
            const due = parseDay(item.due)!;
            const need = billsSoFar + perDay * Math.min(days, dayGap(today, due) + 1);
            if (need - cash > tolerance) {
                shortfall = { date: item.due, amount: round(need - cash), name: item.name };
                break;
            }
        }
        if (!shortfall && left < -tolerance) {
            shortfall = { date: isoDay(addDays(opts.until, -1)), amount: round(-left), name: null };
        }
    }
    return {
        from: isoDay(today),
        until: isoDay(opts.until),
        untilIsPayday: opts.untilIsPayday,
        cash: opts.cash != null && Number.isFinite(opts.cash) ? round(opts.cash) : null,
        items,
        billsDue,
        potFunded,
        essentials,
        left,
        shortfall,
    };
}

// ─── Loading ─────────────────────────────────────────────────────────────────

interface ClientLike { from: (table: string) => any }

/** Every transactions column the audit and the filters below read. */
export const BUDGET_TXN_COLUMNS =
    'id, amount, category, merchant, description, created_at, type, is_one_off, is_verified, bank_account_id, currency_code, exclude_from_budget, is_sample, source';
/** The safe-to-spend engine's subscription columns plus the budget category. */
const BUDGET_SUBSCRIPTION_COLUMNS =
    'id, name, merchant, amount, cycle, billing_day, next_billing_date, is_active, is_sample, currency_code, is_bnpl, bnpl_installment_count, bnpl_installments_paid, category';
const BUDGET_PROFILE_COLUMNS = 'monthly_income, next_payday, pay_day, working_days_only, pay_frequency, manual_wallet_balance, wallet_balance';
const BUDGET_BANK_COLUMNS = 'account_type, balance_minor, currency';
const PAGE_SIZE = 1000;
/** A year of even the busiest account is far below this; a server that keeps
 *  returning full pages must not loop forever. */
const MAX_HISTORY_PAGES = 100;

/** How far back Build from spending reads. */
export const BUDGET_HISTORY_MONTHS = 12;

/**
 * Spending history in [from, to], paged in a fixed order (a bare limit returned
 * an arbitrary subset for busy accounts), newest first so that a history too big
 * to read whole (MAX_HISTORY_PAGES) loses its OLDEST rows, never the recent ones;
 * `complete` says whether it was read whole and `oldestRead` where it stops.
 * Rows come back oldest first. There is no sign-up cutoff: statements imported
 * from before sign-up are real history, and the audit starts its baseline at the
 * first record anyway. Sample rows, foreign linked-account rows (a raw €50 is not
 * £50) and linked rows whose category is not reviewed yet are dropped. Throws on
 * a failed read.
 */
export async function readSpendingHistory(
    client: ClientLike,
    userId: string,
    opts: {
        from: Date; to: Date; homeCurrency: string;
        /** Keep linked rows whose category is not reviewed yet (Rebalance: the
         *  server baselines it decomposes count them). */
        includeUnreviewed?: boolean;
    },
): Promise<{ rows: AuditTransaction[]; complete: boolean; oldestRead: string | null }> {
    const rows: (AuditTransaction & { is_sample?: boolean | null })[] = [];
    let complete = false;
    for (let page = 0; page < MAX_HISTORY_PAGES; page += 1) {
        const from = page * PAGE_SIZE;
        const { data, error } = await client
            .from('transactions')
            .select(BUDGET_TXN_COLUMNS)
            .eq('user_id', userId)
            .gte('created_at', opts.from.toISOString())
            .lte('created_at', opts.to.toISOString())
            .order('created_at', { ascending: false })
            .order('id', { ascending: false })
            .range(from, from + PAGE_SIZE - 1);
        if (error) throw error;
        for (const row of (data ?? []) as AuditTransaction[]) rows.push(row);
        if (!data || data.length < PAGE_SIZE) { complete = true; break; }
    }
    // Offset pages can repeat a row when one is written mid-read: count it once.
    const seen = new Set<string>();
    const unique = rows.filter(t => {
        if (t.id == null) return true;
        const id = String(t.id);
        if (seen.has(id)) return false;
        seen.add(id);
        return true;
    }).sort((a, b) => (a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1
        : String(a.id ?? '') < String(b.id ?? '') ? -1 : String(a.id ?? '') > String(b.id ?? '') ? 1 : 0));
    return {
        rows: unique.filter(t => t.is_sample !== true
            && !isForeignLinkedTxn(t, opts.homeCurrency)
            && (opts.includeUnreviewed === true || !(t.bank_account_id && t.is_verified === false))),
        complete,
        oldestRead: unique[0]?.created_at ?? null,
    };
}

/** readSpendingHistory's rows alone. */
export async function fetchSpendingHistory(
    client: ClientLike,
    userId: string,
    opts: { from: Date; to: Date; homeCurrency: string },
): Promise<AuditTransaction[]> {
    return (await readSpendingHistory(client, userId, opts)).rows;
}

/**
 * Read everything a budget plan needs. A failed read of a bill table (or of the
 * history, when asked for) rejects: a plan built without it would offer that
 * money as spare. The profile and bank balances are not required: without them
 * the payment window simply has no payday or no balance to check against.
 */
export async function loadBudgetBuildInputs(
    client: ClientLike,
    userId: string,
    opts: {
        now: Date;
        homeCurrency: string;
        getRate: (from: string, to: string) => Promise<number | null>;
        /** Start of the spending history to read. Default: 12 calendar months back. */
        historyFrom?: Date;
        /** Read the balance (bank accounts and wallet). Default true; Rebalance,
         *  which never checks the money now, skips the read. */
        cash?: boolean;
        /** Keep unreviewed linked rows in the history (readSpendingHistory). */
        includeUnreviewed?: boolean;
    },
): Promise<BudgetBuildInputs> {
    const now = opts.now;
    const home = opts.homeCurrency.toUpperCase();
    const historyFrom = opts.historyFrom
        ?? new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - BUDGET_HISTORY_MONTHS, 1));

    const wantCash = opts.cash !== false;
    const [profileRes, subsRes, bankRes, sources, history] = await Promise.all([
        Promise.resolve(client.from('profiles').select(BUDGET_PROFILE_COLUMNS).eq('id', userId).maybeSingle()).catch(() => ({ data: null, error: true })),
        client.from('subscriptions').select(BUDGET_SUBSCRIPTION_COLUMNS).eq('user_id', userId).or(engineSubscriptionsFilter(now)),
        wantCash
            ? Promise.resolve(client.from('bank_accounts').select(BUDGET_BANK_COLUMNS).eq('user_id', userId).eq('is_hidden', false)).catch(() => ({ data: null, error: true }))
            : Promise.resolve({ data: null, error: true }),
        fetchCommitmentSources(client, userId),
        readSpendingHistory(client, userId, { from: historyFrom, to: now, homeCurrency: home, includeUnreviewed: opts.includeUnreviewed }),
    ]);
    const transactions = history.rows;
    if (subsRes.error) throw new CommitmentSourcesReadError('subscriptions', subsRes.error.message);
    const subscriptions = (subsRes.data ?? []) as BudgetSubscriptionRow[];

    const codes = foreignCurrencies(sources, home, subscriptions);
    const rates = codes.length ? await fetchCommitmentRates(codes, home, opts.getRate) : new Map<string, number>();

    const profile = profileRes.error ? null : (profileRes.data as (PaydayProfile & { monthly_income?: number | string | null; manual_wallet_balance?: number | null; wallet_balance?: number | null }) | null);
    // An unreadable profile hides the wallet: the money now is unknown, not the
    // linked accounts alone. Rows imported from a statement never touch the
    // wallet (migration 20260810100000), so they prove nothing about it.
    const cash = bankRes.error || profileRes.error ? null : deriveLiquidCash({
        profile,
        cashAccounts: (bankRes.data ?? []) as { account_type?: string | null; balance_minor?: number | string | null; currency?: string | null }[],
        homeCurrency: home,
        walletKnown: walletKnownFromTransactions(
            transactions.filter(t => (t as { source?: string | null }).source !== 'statement_import') as never),
    });
    // A payday only when they told us one; the calendar-month fallback is not a
    // payday, and an irregular earner's leftover pay day is not one either.
    const payday = profile && (profile.next_payday || profile.pay_day) && !isIrregularFrequency(profile.pay_frequency)
        ? isoDay(getPayCycle(profile, now).nextPayday)
        : null;

    return {
        now,
        homeCurrency: home,
        transactions,
        // A history too big to read whole starts where the read stopped: the
        // months before it are unread, not months of nothing.
        historyStart: history.complete || !history.oldestRead ? historyFrom.toISOString() : history.oldestRead,
        subscriptions,
        sources,
        rates,
        ratesCheckedAt: codes.length ? now.toISOString() : null,
        cash,
        payday,
        monthlyIncome: profileRes.error ? null : Math.max(0, Number(profile?.monthly_income) || 0),
    };
}

/**
 * The user's own top-level goals as they are now, for the plan's goal need
 * (re-review 2026-10-31, R1): a goal edited while the budget editor is open
 * counts at save. Shared goals are read too and left to personalGoalsMonthlyNeed,
 * which skips them; archived goals are left out, as the Goals tab leaves them.
 * Throws on a failed read: a plan checked without its goals is not checked.
 */
export async function loadPersonalGoals(client: ClientLike, userId: string): Promise<GoalLite[]> {
    // '*' as the Goals tab reads them: archived_at may not exist on an older database.
    const { data, error } = await client
        .from('goals')
        .select('*')
        .eq('user_id', userId)
        .is('parent_goal_id', null);
    if (error) throw new BudgetGoalsReadError(error.message);
    return ((data ?? []) as (GoalLite & { archived_at?: string | null })[])
        .filter(goal => !goal.archived_at)
        .map(goal => ({
            is_shared: !!goal.is_shared,
            currency_code: goal.currency_code ?? null,
            target_amount: Number(goal.target_amount) || 0,
            current_amount: Number(goal.current_amount) || 0,
            target_date: goal.target_date ?? null,
        }));
}

/** The goals could not be read, so a plan's goal need is unknown. */
export class BudgetGoalsReadError extends Error {
    constructor(message: string | undefined) {
        super(`goals read failed: ${message ?? 'unknown error'}`);
        this.name = 'BudgetGoalsReadError';
    }
}
