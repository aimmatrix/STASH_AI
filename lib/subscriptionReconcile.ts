// lib/subscriptionReconcile.ts
//
// Pure decision logic for reconciling a scanned subscription charge against the
// user's tracked subscriptions. Kept free of RN/Supabase imports so jest can
// load it directly (see the expo-modules-core load-crash gotcha) — the DB side
// lives in lib/scanSubscriptionActions.ts.
//
// A scanned charge the scanner flags as a subscription is classified as:
//   - 'add'      → no matching tracked subscription → offer to start tracking it
//   - 'mismatch' → tracked, but the charge date disagrees with the schedule →
//                  ask "wrong saved date" vs "different subscription"
//   - 'match'    → tracked and the date lines up → nothing to ask

import { normalizeMerchant, type SubscriptionCycle } from './scanParsing';
import { getPreviousCycleDate } from './subscriptionCycle';

/** The subset of a subscriptions row the reconcile flow needs. */
export interface ReconcileSubscription {
    id: string;
    merchant: string;
    amount: number;
    billing_day: number;
    cycle: SubscriptionCycle;
    next_billing_date: string;
}

export type ReconcileAction = 'add' | 'mismatch' | 'match';

export interface ReconcileResult {
    action: ReconcileAction;
    match: ReconcileSubscription | null;
}

/** Day-of-month (1..31) of a YYYY-MM-DD string, timezone-stable. */
export function dayOfMonthFromISO(dateISO: string): number {
    const d = new Date(`${dateISO}T12:00:00Z`);
    return d.getUTCDate();
}

/** Smallest distance between two points on a wrapped scale (weekday / month). */
function circularDistance(a: number, b: number, period: number): number {
    const diff = Math.abs(a - b) % period;
    return Math.min(diff, period - diff);
}

/**
 * Whether a charge dated `dateISO` is consistent with a subscription's schedule.
 * Monthly/yearly compare day-of-month (±2, with month-boundary wraparound so the
 * 1st and 30th read as close); weekly/biweekly compare the weekday against the
 * subscription's next_billing_date (±1). A subscription with no usable anchor is
 * treated as matching so we never nag on bad data.
 */
export function billingDateMatches(sub: ReconcileSubscription, dateISO: string): boolean {
    const charge = new Date(`${dateISO}T12:00:00Z`);
    if (Number.isNaN(charge.getTime())) return true;

    if (sub.cycle === 'weekly' || sub.cycle === 'biweekly') {
        const anchor = new Date(sub.next_billing_date);
        if (Number.isNaN(anchor.getTime())) return true;
        return circularDistance(charge.getUTCDay(), anchor.getUTCDay(), 7) <= 1;
    }

    const chargeDay = charge.getUTCDate();
    const billingDay = Math.min(Math.max(Math.round(sub.billing_day) || chargeDay, 1), 31);
    return circularDistance(chargeDay, billingDay, 31) <= 2;
}

/** Whether two merchant strings match for subscription reconciliation. */
export function merchantsMatchReconcile(a: string, b: string): boolean {
    const target = normalizeMerchant(a);
    const m = normalizeMerchant(b);
    if (!target || !m) return false;
    if (target === m) return true;
    return m.length >= 4 && target.length >= 4 && (m.includes(target) || target.includes(m));
}

/**
 * Find the tracked subscription matching a scanned merchant, if any. Exact
 * normalized match first, then containment either direction (≥4 chars) so
 * "Netflix" matches "Netflix.com" and "Tesco" matches "Tesco Stores".
 */
export function findMatchingSubscription(
    merchant: string,
    subs: ReconcileSubscription[],
): ReconcileSubscription | null {
    const target = normalizeMerchant(merchant);
    if (!target) return null;

    const exact = subs.find((s) => normalizeMerchant(s.merchant) === target);
    if (exact) return exact;

    return subs.find((s) => merchantsMatchReconcile(merchant, s.merchant)) ?? null;
}

/** Decide what to do with a scanned subscription row. */
export function classifyScannedSubscription(
    scanned: { merchant: string; dateISO: string },
    subs: ReconcileSubscription[],
): ReconcileResult {
    const match = findMatchingSubscription(scanned.merchant, subs);
    if (!match) return { action: 'add', match: null };
    return billingDateMatches(match, scanned.dateISO)
        ? { action: 'match', match }
        : { action: 'mismatch', match };
}

// ─── Paid early / paid by hand: does a posted charge settle a bill occurrence? ───
//
// Logging-habit gate (4 Nov 2026): a bill paid by a typed, scanned or queued expense must stop being reserved,
// whichever day it was paid. The rules below are the ONE definition the reserve (lib/safeToSpend.ts,
// lib/billReserves.ts), the date mover (lib/subscriptionBilling.ts advanceSubscriptionIfMatch) and the auto-biller
// share, so they can never disagree about whether a bill is paid.
//
// Two strengths of match, by how far before the due date the charge is dated:
//  - NEAR (on or after due - NEAR_BILL_DAYS, including any late payment): the long-standing rule. Fuzzy merchant match,
//    ANY amount (the old advance rule had no amount test and sumTrackedSubscriptionCharges absorbs a lower charge).
//  - EARLY (further ahead, down to the window start): a widened rule, so it is stricter. Strong merchant match
//    (normalised equality, so "Uber" is not "Uber One") AND an amount within absorbTolerance either way.
// A charge settles ONE occurrence: callers pass the set of charges already used (and lib/billSettlements.ts remembers
// the ones a past advance used, which is what stops a late payment also paying the next occurrence).

/**
 * A charge within this much of a subscription's tracked amount is that subscription's charge (a £10.00 debit against a
 * tracked £9.99, a price rise, FX rounding): max(1 currency unit, 10% of the subscription). Same rule
 * lib/safeToSpend.ts uses to absorb a charge on its day.
 */
export function absorbTolerance(subAmount: number): number {
    return Math.max(1, 0.1 * subAmount);
}

/** Charges dated this many days (or fewer) before the due date, or later, are the NEAR case. */
export const NEAR_BILL_DAYS = 3;

const MS_PER_DAY = 86_400_000;
const dayUtc = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());

/**
 * The earliest local day a charge may fall on and still pay the occurrence due on `due`: half a cycle before it.
 * Strictly after the PREVIOUS occurrence, so last cycle's rent (the 26 Sep charge, or a late payment of it on the 27th)
 * can never settle this cycle's.
 */
export function settleWindowStart(due: Date, cycle: SubscriptionCycle, billingDay: number): Date {
    const dueDay = new Date(due.getFullYear(), due.getMonth(), due.getDate());
    const prev = getPreviousCycleDate(dueDay, cycle, billingDay);
    const spanDays = Math.round((dayUtc(dueDay) - dayUtc(prev)) / MS_PER_DAY);
    const start = new Date(dueDay);
    start.setDate(start.getDate() - Math.floor(spanDays / 2));
    return start;
}

const GENERIC_MERCHANT_WORDS: ReadonlySet<string> = new Set(['com', 'co', 'uk', 'www', 'ltd', 'limited', 'inc', 'payment', 'payments', 'subscription']);

/**
 * Strong merchant match: the normalised names are equal once generic words ("com", "uk", "ltd", "subscription") are
 * dropped. "Netflix" matches "Netflix.com"; "Uber" does not match "Uber One" and "Amazon" does not match "Amazon Prime".
 */
export function merchantsMatchStrict(a: string, b: string): boolean {
    const plain = (s: string) => normalizeMerchant(s).split(' ').filter((w) => w && !GENERIC_MERCHANT_WORDS.has(w)).join(' ');
    const x = normalizeMerchant(a);
    const y = normalizeMerchant(b);
    if (!x || !y) return false;
    return x === y || (plain(a) !== '' && plain(a) === plain(b));
}

/** A posted charge, as the settle rule reads it. `amount` is a positive magnitude. */
export interface SettleCharge {
    merchant: string;
    amount: number;
    at: Date;
}

/** A tracked bill, as the settle rule reads it. */
export interface SettleBill {
    merchant: string;
    amount: number;
    cycle: SubscriptionCycle;
    billing_day: number;
}

/** How well a charge fits an occurrence: lower is better, compared amount first, then date. null = it does not pay it. */
export interface SettleRank {
    amountDelta: number;
    dayDelta: number;
    near: boolean;
}

export function settleRank(bill: SettleBill, due: Date, charge: SettleCharge): SettleRank | null {
    if (!(bill.amount > 0) || !(charge.amount > 0) || Number.isNaN(charge.at.getTime())) return null;
    const dueDay = new Date(due.getFullYear(), due.getMonth(), due.getDate());
    const chargeDay = new Date(charge.at.getFullYear(), charge.at.getMonth(), charge.at.getDate());
    if (chargeDay.getTime() < settleWindowStart(dueDay, bill.cycle, bill.billing_day).getTime()) return null;
    const daysBefore = Math.round((dayUtc(dueDay) - dayUtc(chargeDay)) / MS_PER_DAY);
    const amountDelta = Math.abs(charge.amount - bill.amount);
    const near = daysBefore <= NEAR_BILL_DAYS;
    if (near) {
        if (!merchantsMatchReconcile(charge.merchant, bill.merchant)) return null;
    } else if (!merchantsMatchStrict(charge.merchant, bill.merchant) || amountDelta > absorbTolerance(bill.amount) + 0.005) {
        return null;
    }
    return { amountDelta, dayDelta: Math.abs(daysBefore), near };
}

/** Does `charge` pay the occurrence of `bill` due on `due`? */
export function chargeSettlesOccurrence(bill: SettleBill, due: Date, charge: SettleCharge): boolean {
    return settleRank(bill, due, charge) !== null;
}

const better = (a: SettleRank, b: SettleRank) =>
    a.amountDelta < b.amountDelta - 0.005 || (Math.abs(a.amountDelta - b.amountDelta) <= 0.005 && a.dayDelta < b.dayDelta);

/**
 * The not-yet-used charge that pays this occurrence: closest amount first, then closest date, then array order. `used` is
 * the caller's own set: one charge pays one occurrence of one bill.
 */
export function pickSettlingCharge<T>(
    bill: SettleBill,
    due: Date,
    charges: readonly T[],
    used: ReadonlySet<T>,
    view: (charge: T) => SettleCharge | null,
): T | null {
    let best: T | null = null;
    let bestRank: SettleRank | null = null;
    for (const c of charges) {
        if (used.has(c)) continue;
        const v = view(c);
        const rank = v ? settleRank(bill, due, v) : null;
        if (rank && (!bestRank || better(rank, bestRank))) { best = c; bestRank = rank; }
    }
    return best;
}

/**
 * The reverse direction, for the date mover: which tracked subscription (and which of its occurrences, the saved due
 * date) does this ONE charge pay? Same eligibility and the same ranking as pickSettlingCharge, so the reserve and the
 * date mover pick the same bill. Rows without a usable due date are not candidates.
 */
export function pickSubscriptionForCharge<S extends { merchant: string; amount: number | string; cycle: SubscriptionCycle; billing_day: number | string; next_billing_date: string }>(
    subs: readonly S[],
    charge: SettleCharge,
    parseDue: (value: string) => Date | null,
): { sub: S; due: Date } | null {
    let best: { sub: S; due: Date } | null = null;
    let bestRank: SettleRank | null = null;
    for (const s of subs) {
        const due = parseDue(s.next_billing_date);
        if (!due) continue;
        const billingDay = Number(s.billing_day) >= 1 ? Number(s.billing_day) : due.getDate();
        const rank = settleRank({ merchant: s.merchant, amount: Number(s.amount), cycle: s.cycle, billing_day: billingDay }, due, charge);
        if (rank && (!bestRank || better(rank, bestRank))) { best = { sub: s, due }; bestRank = rank; }
    }
    return best;
}
