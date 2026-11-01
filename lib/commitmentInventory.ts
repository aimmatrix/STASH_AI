// lib/commitmentInventory.ts
//
// ONE inventory of the money a user has already promised away, read by both
// safe-to-spend paths (review 2026-10-28, finding 4):
//
//   - the standard engine (lib/safeToSpendInputs.ts + hooks/useDashboardData.ts)
//     used to reserve `subscriptions` only;
//   - the student/weekly-plan Home (hooks/usePlanWeek.ts) used to reserve legacy
//     `recurring_payments` + `planned_cashflows` only.
//
// So a bill kept in a table one path skipped was never protected by that path.
// Both now load the same four tables here and reconcile them BEFORE combining, so
// nothing is reserved twice:
//
//   subscriptions       Canonical for every subscription / BNPL plan. The engine
//                       keeps walking these rows itself (charge-day matching needs
//                       the raw rows); the plan path walks them through
//                       subscriptionCommitments below with the same rules.
//   recurring_payments  Legacy. Every writer today writes it as a COMPANION of a
//                       subscriptions row (bank import 'ai_detected', the Pro sync
//                       'stash_pro', the BNPL badge row is_bnpl). Companions never
//                       reserve: the subscription holds the schedule (and a BNPL
//                       plan's finite count), and a companion whose subscription
//                       is gone belongs to a bill the user deleted or cancelled.
//                       Any other row reserves, unless an active subscription of
//                       the same name AND amount exists (a proven shadow). The
//                       same name at another amount is reserved too, and listed
//                       (code review 2026-10-31: a second "Netflix" at £15.99
//                       next to a £10.99 subscription is not proven to be it).
//   obligations         The user's own bills. A bill with a sinking-fund pot is
//                       reserved NET of that pot: transfer_to_pot already took the
//                       pot's money out of the spendable wallet, so holding the
//                       full bill again would take the same money twice.
//   planned_cashflows   Dated one-off expenses (pendingCashflows decides which
//                       still count; an unpaid overdue one stays reserved today).
//                       An onboarding ESTIMATE (lib/plannedCashflows.ts) is not a
//                       payment date: its date is the last day of the plan window
//                       it covers. It is reserved by every window that reaches that
//                       day, including one whose exclusive end IS that day (the
//                       standard engine's payday / horizon end); a dated bill on
//                       that day still belongs to the next window (review R1).
//
// A planned expense still tagged with another currency than the home one (a
// currency switch converts obligations and pots, not planned rows) is converted
// with the fetched rate like a recurring row, and unresolved without one.
//
// A non-subscription row that is an exact copy of an active subscription (same
// name, same amount, same cadence or due within a few days) is dropped: the same
// bill entered twice. A row that only shares a name is kept — not proven. A
// dropped obligation's sinking-fund pot is NOT dropped with it: the pot funds the
// surviving subscription (`subscriptionFunding`), whose occurrences then share the
// one pot allocation with every other bill (review R3).
//
// Between the user's own tables (budget review 2026-10-30, finding 2) only an
// exact copy is one bill: the same name, amount and cadence, due within a few
// days. The obligation is kept (it carries the pot link), then the recurring
// row, then the planned one-off. Nothing links these tables to each other, so a
// near match proves nothing (code review 2026-10-31, finding 1): "Insurance" and
// "Car insurance", £50 each on the same day, can be two policies. Such pairs are
// both reserved and listed in `possibleDuplicates` for the user to check.
//
// Incomplete data (review R2): a required bill that cannot be converted to the home
// currency is unknown, not £0. loadCommitmentInventory rejects with
// CommitmentInventoryIncompleteError rather than return an inventory without it, so
// no caller can present a fresh figure that silently omits the bill; each caller's
// existing failed-read path (last complete snapshot, "unavailable", plan error) runs.
//
// Overdue (matches lib/billReserves.ts, the runway): an obligation or standalone
// legacy row whose next_due_date has passed is still outstanding — nothing
// advances these rows on payment — so that one occurrence stays held on today
// until the user moves the date; the cadence then reserves only occurrences from
// today on, so an old anchor never piles up the months in between. Subscriptions
// keep the engine's rule (the biller advances them). Unpaid planned one-offs are
// held on today as before.
//
// Currency: the currency switch's Convert (context/CurrencyContext.tsx) rescales
// EVERY obligation and pot amount and leaves their currency_code as it was, so
// that tag is not evidence: their amounts are read in the home currency. Legacy
// recurring rows keep an honest tag (Convert skips tagged rows), so a foreign one
// is converted.

import { roundMoney } from '../constants/Currencies';
import { NAME_SEPARATOR } from './nameSeparators';
import { isEstimatedCashflow, pendingCashflows, type PlannedCashflow } from './plannedCashflows';
import { getNextCycleDate, type SubscriptionCycle } from './subscriptionCycle';

export type CommitmentSource = 'subscription' | 'recurring_payment' | 'obligation' | 'planned_cashflow';

export type CommitmentCadence =
    | 'once' | 'weekly' | 'biweekly' | 'monthly' | 'quarterly' | 'semi_annual' | 'yearly';

export interface Commitment {
    /** `${source}:${row id}` — stable across loads. */
    id: string;
    source: CommitmentSource;
    name: string;
    /** Positive, home currency (converted when the row was foreign). */
    amount: number;
    cadence: CommitmentCadence;
    /** Anchor occurrence, 'YYYY-MM-DD'. */
    nextDue: string;
    /** Day of month the cadence keeps (month-based cadences). */
    billingDay: number;
    /** Occurrences still to pay from today on (Infinity = open-ended). */
    remaining: number;
    /** An occurrence still outstanding after its date stays reserved on today, once. */
    holdOverdue: boolean;
    /** Sinking-fund pot that pays for this bill, if any. */
    fundingPotId: string | null;
    /**
     * An onboarding window estimate (planned_cashflows ESTIMATE): `nextDue` is the
     * last day of the window it covers, so a window ending exactly there still
     * reserves it (see the header). Absent = an ordinary dated bill.
     */
    windowEstimate?: boolean;
}

export interface CommitmentOccurrence {
    commitmentId: string;
    name: string;
    /** What still has to come out of spendable money (net of pot funding). */
    amount: number;
    /** The pot money that covers this occurrence. */
    funded: number;
    due: string;
}

export type CommitmentExclusionReason =
    | 'subscription_companion'
    | 'duplicate_of_subscription'
    | 'duplicate_commitment'
    | 'inactive'
    | 'not_pending'
    | 'needs_exchange_rate'
    | 'invalid';

export interface CommitmentInventory {
    /** Reconciled commitments OTHER than subscriptions (the engine walks those). */
    commitments: Commitment[];
    /** Sinking-fund pot balances (home currency) by pot id. */
    funding: Record<string, number>;
    /**
     * Pot that funds a subscription, keyed by subscriptionCommitmentId: carried over
     * from an obligation that was the same bill and was dropped as its duplicate.
     */
    subscriptionFunding?: Record<string, string>;
    excluded: { id: string; reason: CommitmentExclusionReason }[];
    /**
     * Pairs that look alike (same amount and cadence, one name inside the other)
     * but are not proven to be one bill. Both stay reserved; callers list them for
     * the user to check. The kept-first copy comes first.
     */
    possibleDuplicates?: { ids: [string, string] }[];
}

/** The subscriptions columns the inventory reads on top of the engine's own. */
export interface InventorySubscriptionRow {
    id?: string | null;
    name?: string | null;
    merchant?: string | null;
    amount: number | string | null | undefined;
    cycle?: string | null;
    billing_day?: number | string | null;
    next_billing_date?: string | Date | null;
    is_active?: boolean | null;
    is_sample?: boolean | null;
    currency_code?: string | null;
    is_bnpl?: boolean | null;
    bnpl_installment_count?: number | null;
    bnpl_installments_paid?: number | null;
}

export interface RecurringPaymentRow {
    id: string;
    name: string | null;
    amount: number | string | null;
    frequency?: string | null;
    next_due_date: string | null;
    currency_code?: string | null;
    source?: string | null;
    is_bnpl?: boolean | null;
}

export interface ObligationRow {
    id: string;
    name: string | null;
    total_amount: number | string | null;
    currency_code?: string | null;
    frequency?: string | null;
    next_due_date: string | null;
    is_active?: boolean | null;
    associated_pot_id?: string | null;
}

export interface PotRow {
    id: string;
    amount_locked: number | string | null;
    currency_code?: string | null;
}

export interface CommitmentSources {
    recurring: RecurringPaymentRow[];
    obligations: ObligationRow[];
    pots: PotRow[];
    planned: PlannedCashflow[];
}

/** Legacy recurring_payments sources written only alongside a subscriptions row. */
const COMPANION_SOURCES = new Set(['ai_detected', 'stash_pro']);

/** How far a one-off may sit from a subscription's date and still be that charge. */
const DUPLICATE_DATE_TOLERANCE_DAYS = 3;

const WALK_GUARD = 1200;

export const RECURRING_PAYMENT_COLUMNS = 'id, name, amount, frequency, next_due_date, currency_code, source, is_bnpl';
export const OBLIGATION_COLUMNS = 'id, name, total_amount, currency_code, frequency, next_due_date, is_active, associated_pot_id';
export const POT_FUNDING_COLUMNS = 'id, amount_locked';

// ─── Dates ───────────────────────────────────────────────────────────────────

function parseDay(value: string | Date | null | undefined): Date | null {
    if (!value) return null;
    if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : new Date(value.getFullYear(), value.getMonth(), value.getDate());
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
    if (!m) return null;
    const d = new Date(+m[1], +m[2] - 1, +m[3]);
    return d.getFullYear() === +m[1] && d.getMonth() === +m[2] - 1 && d.getDate() === +m[3] ? d : null;
}

function isoDay(d: Date): string {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function startOfDay(d: Date): Date {
    return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

function dayGap(a: Date, b: Date): number {
    return Math.round((Date.UTC(b.getFullYear(), b.getMonth(), b.getDate())
        - Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())) / 86_400_000);
}

function addMonthsKeepingDay(from: Date, months: number, billingDay: number): Date {
    const target = new Date(from.getFullYear(), from.getMonth() + months, 1);
    const last = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
    return new Date(target.getFullYear(), target.getMonth(), Math.min(billingDay, last));
}

function nextOccurrence(due: Date, cadence: CommitmentCadence, billingDay: number): Date {
    if (cadence === 'quarterly') return addMonthsKeepingDay(due, 3, billingDay);
    if (cadence === 'semi_annual') return addMonthsKeepingDay(due, 6, billingDay);
    return startOfDay(getNextCycleDate(due, cadence as SubscriptionCycle, billingDay));
}

// ─── Normalising ─────────────────────────────────────────────────────────────

// Letters of every script are part of a name (lib/nameSeparators).
const NAME_EDGE = new RegExp(`^${NAME_SEPARATOR}+|${NAME_SEPARATOR}+$`, 'g');
const NAME_SPLIT = new RegExp(`${NAME_SEPARATOR}+`);

/** Exact name key: case, spacing and surrounding punctuation only. A name that
 *  is nothing but symbols ("🏠") is its own key, so its copies are still found. */
export function commitmentKey(name: string | null | undefined): string {
    const spaced = String(name ?? '').toLowerCase().replace(/\s+/g, ' ').trim();
    return spaced.replace(NAME_EDGE, '').trim() || spaced;
}

/** Every frequency spelling the tables hold → one cadence; unknown = one payment. */
export function normalizeCadence(value: string | null | undefined, fallback: CommitmentCadence): CommitmentCadence {
    const v = String(value ?? '').trim().toLowerCase().replace(/[\s-]+/g, '_');
    if (!v) return fallback;
    if (v === 'weekly') return 'weekly';
    if (v === 'biweekly' || v === 'fortnightly' || v === 'bi_weekly') return 'biweekly';
    if (v === 'monthly') return 'monthly';
    if (v === 'quarterly') return 'quarterly';
    if (v === 'semi_annual' || v === 'semiannual' || v === 'half_yearly') return 'semi_annual';
    if (v === 'yearly' || v === 'annual' || v === 'annually') return 'yearly';
    return 'once';
}

/** The engine's own subscription cycle rule (unknown → monthly). */
function subscriptionCadence(cycle: string | null | undefined): CommitmentCadence {
    const c = String(cycle ?? 'monthly').toLowerCase();
    return c === 'weekly' || c === 'biweekly' || c === 'monthly' || c === 'yearly' ? c : 'monthly';
}

function convert(
    amount: number,
    code: string | null | undefined,
    homeCurrency: string,
    rates: ReadonlyMap<string, number>,
): number | null {
    const c = code?.toUpperCase();
    if (!c || c === homeCurrency.toUpperCase()) return amount;
    const rate = rates.get(c);
    if (rate == null || !Number.isFinite(rate) || rate <= 0) return null;
    return roundMoney(amount * rate, homeCurrency.toUpperCase());
}

/** Foreign currencies the inventory (and, for the plan path, subscriptions) needs a rate for. */
export function foreignCurrencies(
    sources: CommitmentSources,
    homeCurrency: string,
    subscriptions: readonly InventorySubscriptionRow[] = [],
): string[] {
    const home = homeCurrency.toUpperCase();
    const codes = [
        ...sources.recurring.map(r => r.currency_code),
        ...sources.planned.filter(p => p.direction === 'expense').map(p => p.currency_code),
        ...subscriptions.map(s => s.currency_code),
    ];
    return [...new Set(codes.map(c => c?.toUpperCase()).filter((c): c is string => !!c && c !== home))];
}

// ─── Subscriptions as commitments (plan path; parity with the engine walk) ────

/**
 * The subscriptions the engine would reserve, as commitments: active, not sample,
 * a positive amount and a parseable date; a finite BNPL plan keeps only its
 * remaining installments. A foreign row is converted with `rates`; one without a
 * rate is returned in `unconverted` (the plan path refuses to guess).
 */
/** The id a subscriptions row has as a commitment; the engine keys pot links by it too. */
export function subscriptionCommitmentId(sub: { id?: string | null }, index: number): string {
    return `subscription:${sub.id ?? index}`;
}

export function subscriptionCommitments(
    rows: readonly InventorySubscriptionRow[],
    homeCurrency: string,
    rates: ReadonlyMap<string, number> = new Map(),
): { commitments: Commitment[]; unconverted: string[] } {
    const commitments: Commitment[] = [];
    const unconverted: string[] = [];
    rows.forEach((sub, index) => {
        if (sub.is_active === false || sub.is_sample === true) return;
        const raw = Number(sub.amount);
        const due = parseDay(sub.next_billing_date);
        if (!Number.isFinite(raw) || raw <= 0 || !due) return;
        const id = subscriptionCommitmentId(sub, index);
        const amount = convert(raw, sub.currency_code, homeCurrency, rates);
        if (amount == null) { unconverted.push(id); return; }
        const billingDayNum = Number(sub.billing_day);
        const remaining = sub.is_bnpl === true && Number.isFinite(Number(sub.bnpl_installment_count))
            ? Math.max(0, Number(sub.bnpl_installment_count) - (Number(sub.bnpl_installments_paid) || 0))
            : Infinity;
        if (remaining <= 0) return;
        commitments.push({
            id,
            source: 'subscription',
            name: String(sub.merchant ?? sub.name ?? '').trim(),
            amount,
            cadence: subscriptionCadence(sub.cycle),
            nextDue: isoDay(due),
            billingDay: Number.isFinite(billingDayNum) && billingDayNum >= 1 ? Math.min(31, Math.floor(billingDayNum)) : due.getDate(),
            remaining,
            holdOverdue: false,
            fundingPotId: null,
        });
    });
    return { commitments, unconverted };
}

// ─── Reconciliation ──────────────────────────────────────────────────────────

/** The same to half a penny, without float noise: £40.00 and £40.01 differ, £40 and £40.004 do not. */
const sameAmount = (a: number, b: number) => Math.abs(a - b) < 0.005 - 1e-9;

const dueWithinTolerance = (c: Commitment, s: Commitment) => {
    const a = parseDay(c.nextDue);
    const b = parseDay(s.nextDue);
    return !!a && !!b && Math.abs(dayGap(a, b)) <= DUPLICATE_DATE_TOLERANCE_DAYS;
};

/** Every word of the shorter name is in the longer one ("Rent" / "Rent (flat)"). */
function namesOverlap(a: string, b: string): boolean {
    const wa = commitmentKey(a).split(NAME_SPLIT).filter(Boolean);
    const wb = commitmentKey(b).split(NAME_SPLIT).filter(Boolean);
    if (wa.length === 0 || wb.length === 0) return false;
    const [short, long] = wa.length <= wb.length ? [wa, new Set(wb)] : [wb, new Set(wa)];
    return short.every(w => long.has(w));
}

/** Same name, same amount, and the same cadence (or, for a one-off, due within a few days). */
function isSameBill(c: Commitment, s: Commitment): boolean {
    const key = commitmentKey(c.name);
    if (!key || commitmentKey(s.name) !== key || !sameAmount(s.amount, c.amount)) return false;
    if (c.cadence !== 'once' && s.cadence !== 'once') return c.cadence === s.cadence;
    return dueWithinTolerance(c, s);
}

/** Across the user's own tables only an exact copy is one bill: the same name,
 *  amount and cadence, due within a few days. */
function isExactCopy(c: Commitment, s: Commitment): boolean {
    return isSameBill(c, s) && dueWithinTolerance(c, s);
}

/** Alike but unproven: the same amount and cadence, one name inside the other
 *  ("Insurance" / "Car insurance"), or the same name on another day or at
 *  another amount. */
function looksAlike(c: Commitment, s: Commitment): boolean {
    const key = commitmentKey(c.name);
    return (!!key && key === commitmentKey(s.name))
        || (c.cadence === s.cadence && sameAmount(s.amount, c.amount) && namesOverlap(c.name, s.name));
}

function duplicatedSubscription(c: Commitment, subs: readonly Commitment[]): Commitment | undefined {
    return subs.find(s => isSameBill(c, s));
}

/** Which of two copies of one bill survives: the user's own bill first. */
const SOURCE_PRIORITY: Record<CommitmentSource, number> = {
    subscription: 0, obligation: 1, recurring_payment: 2, planned_cashflow: 3,
};

/**
 * Pure: the four tables → one reconciled list of non-subscription commitments.
 * `subscriptions` are the rows the caller already loaded for the engine (active +
 * finishing BNPL); they decide shadows and duplicates but are not returned.
 */
export function reconcileCommitments(
    sources: CommitmentSources,
    subscriptions: readonly InventorySubscriptionRow[],
    opts: { homeCurrency: string; rates?: ReadonlyMap<string, number>; now: Date },
): CommitmentInventory {
    const home = opts.homeCurrency.toUpperCase();
    const rates = opts.rates ?? new Map<string, number>();
    const excluded: CommitmentInventory['excluded'] = [];
    // Every active subscription in its own currency, converted where we can: a
    // duplicate is judged against what the user actually pays.
    const activeSubs = subscriptionCommitments(subscriptions, home, rates).commitments;
    // Name key → the amounts its active subscriptions charge (home currency;
    // null = not comparable: no rate, or a finished plan).
    const activeSubAmounts = new Map<string, (number | null)[]>();
    const activeById = new Map(activeSubs.map(c => [c.id, c.amount]));
    subscriptions.forEach((s, index) => {
        if (s.is_active === false || s.is_sample === true) return;
        // A subscription with no usable date is never reserved (see
        // subscriptionCommitments), so it must not shadow a dated manual copy of
        // itself: the bill would then be in neither list.
        if (!parseDay(s.next_billing_date)) return;
        const amount = activeById.get(subscriptionCommitmentId(s, index)) ?? null;
        for (const n of [s.merchant, s.name]) {
            const k = commitmentKey(n);
            if (k) activeSubAmounts.set(k, [...(activeSubAmounts.get(k) ?? []), amount]);
        }
    });

    const candidates: Commitment[] = [];

    for (const r of sources.recurring) {
        const id = `recurring_payment:${r.id}`;
        const source = String(r.source ?? '').toLowerCase();
        if (r.is_bnpl === true || COMPANION_SOURCES.has(source)) {
            excluded.push({ id, reason: 'subscription_companion' });
            continue;
        }
        const shadowAmounts = activeSubAmounts.get(commitmentKey(r.name));
        const raw = Math.abs(Number(r.amount));
        const due = parseDay(r.next_due_date);
        const amount = Number.isFinite(raw) && raw > 0 ? convert(raw, r.currency_code, home, rates) : null;
        // A shadow at the subscription's amount, or one whose amount cannot be
        // compared (unreadable, or no rate), is the subscription's own row.
        if (shadowAmounts && (amount == null || shadowAmounts.some(a => a == null || sameAmount(a, amount)))) {
            excluded.push({ id, reason: 'subscription_companion' });
            continue;
        }
        if (!Number.isFinite(raw) || raw <= 0 || !due) { excluded.push({ id, reason: 'invalid' }); continue; }
        if (amount == null) { excluded.push({ id, reason: 'needs_exchange_rate' }); continue; }
        candidates.push({
            id, source: 'recurring_payment', name: String(r.name ?? '').trim(), amount,
            cadence: normalizeCadence(r.frequency, 'once'), nextDue: isoDay(due), billingDay: due.getDate(),
            remaining: Infinity, holdOverdue: true, fundingPotId: null,
        });
    }

    for (const o of sources.obligations) {
        const id = `obligation:${o.id}`;
        if (o.is_active === false) { excluded.push({ id, reason: 'inactive' }); continue; }
        const raw = Number(o.total_amount);
        const due = parseDay(o.next_due_date);
        if (!Number.isFinite(raw) || raw <= 0 || !due) { excluded.push({ id, reason: 'invalid' }); continue; }
        candidates.push({
            id, source: 'obligation', name: String(o.name ?? '').trim(), amount: raw,
            cadence: normalizeCadence(o.frequency, 'monthly'), nextDue: isoDay(due), billingDay: due.getDate(),
            remaining: Infinity, holdOverdue: true, fundingPotId: o.associated_pot_id ?? null,
        });
    }

    // Pending is judged on status and date only. A row still tagged with another
    // currency (a currency switch converts obligations and pots, not planned rows)
    // is converted like a recurring row, or unresolved without a rate: it used to
    // be dropped as not pending, so the bill was reserved nowhere.
    const pending = new Set(pendingCashflows(sources.planned.map(p => ({ ...p, currency_code: home })), home, opts.now).map(p => p.id));
    for (const p of sources.planned) {
        if (p.direction !== 'expense') continue;
        const id = `planned_cashflow:${p.id}`;
        if (!pending.has(p.id)) { excluded.push({ id, reason: 'not_pending' }); continue; }
        const raw = Math.abs(Number(p.amount));
        const due = parseDay(p.due_date);
        if (!Number.isFinite(raw) || raw <= 0 || !due) { excluded.push({ id, reason: 'invalid' }); continue; }
        const amount = convert(raw, p.currency_code, home, rates);
        if (amount == null) { excluded.push({ id, reason: 'needs_exchange_rate' }); continue; }
        candidates.push({
            id, source: 'planned_cashflow', name: String(p.label ?? '').trim(), amount,
            cadence: 'once', nextDue: isoDay(due), billingDay: due.getDate(),
            remaining: 1, holdOverdue: true, fundingPotId: null,
            ...(isEstimatedCashflow(p) ? { windowEstimate: true } : {}),
        });
    }

    const survivors: Commitment[] = [];
    const subscriptionFunding: Record<string, string> = {};
    for (const c of candidates) {
        const same = duplicatedSubscription(c, activeSubs);
        if (!same) { survivors.push(c); continue; }
        excluded.push({ id: c.id, reason: 'duplicate_of_subscription' });
        // The same bill: its pot now funds the subscription that survives. A second
        // duplicate naming another pot cannot be told apart, so the first link stays.
        if (c.fundingPotId && !subscriptionFunding[same.id]) subscriptionFunding[same.id] = c.fundingPotId;
    }

    // One bill in two of the user's own tables (see the header): keep the
    // higher-priority copy of an exact copy, in the original list order.
    const dropped = new Set<string>();
    const byPriority = survivors.map((c, order) => ({ c, order }))
        .sort((a, b) => SOURCE_PRIORITY[a.c.source] - SOURCE_PRIORITY[b.c.source] || a.order - b.order);
    for (let i = 0; i < byPriority.length; i++) {
        const keep = byPriority[i].c;
        if (dropped.has(keep.id)) continue;
        for (let j = i + 1; j < byPriority.length; j++) {
            const other = byPriority[j].c;
            if (dropped.has(other.id) || other.source === keep.source || !isExactCopy(other, keep)) continue;
            dropped.add(other.id);
            excluded.push({ id: other.id, reason: 'duplicate_commitment' });
        }
    }
    const commitments = survivors.filter(c => !dropped.has(c.id));

    // Alike but unproven, across tables and against the subscriptions: both stay.
    const possibleDuplicates: { ids: [string, string] }[] = [];
    const reserved = [...activeSubs, ...commitments.map((c, order) => ({ c, order }))
        .sort((a, b) => SOURCE_PRIORITY[a.c.source] - SOURCE_PRIORITY[b.c.source] || a.order - b.order)
        .map(x => x.c)];
    for (let i = 0; i < reserved.length; i++) {
        for (let j = i + 1; j < reserved.length; j++) {
            const [a, b] = [reserved[i], reserved[j]];
            if (a.source === b.source || !looksAlike(a, b)) continue;
            possibleDuplicates.push({ ids: [a.id, b.id] });
        }
    }

    // Pot balances follow the home currency like obligations (see the header).
    const funding: Record<string, number> = {};
    for (const pot of sources.pots) {
        const locked = Number(pot.amount_locked);
        if (Number.isFinite(locked) && locked > 0) funding[pot.id] = locked;
    }

    return { commitments, funding, subscriptionFunding, excluded, possibleDuplicates };
}

// ─── Allocation ──────────────────────────────────────────────────────────────

/** An occurrence that a sinking-fund pot may pay for. */
export interface FundableOccurrence {
    amount: number;
    funded: number;
    due: string;
    potId: string | null;
}

/**
 * Spend each pot once across `items`: earliest due first, ties in list order. Returns
 * copies in the original order with `funded` set and `amount` net of it; a fully
 * covered occurrence comes back with amount 0 (callers drop it). The engine runs this
 * over its subscription and inventory occurrences together, the plan path over its
 * one combined list, so a pot shared by a subscription and an obligation is spent once.
 */
export function allocatePotFunding<T extends FundableOccurrence>(
    items: readonly T[],
    funding: Readonly<Record<string, number>>,
    /** Rounds in this currency's minor unit (OMR keeps its third decimal). */
    homeCurrency = 'GBP',
): T[] {
    const round = (n: number) => roundMoney(n, homeCurrency.toUpperCase());
    const out = items.map(o => ({ ...o }));
    const left: Record<string, number> = { ...funding };
    const byDue = out.map((o, order) => ({ o, order }))
        .sort((a, b) => (a.o.due < b.o.due ? -1 : a.o.due > b.o.due ? 1 : a.order - b.order));
    for (const { o: occ } of byDue) {
        if (!occ.potId) continue;
        const available = left[occ.potId] ?? 0;
        if (available <= 0) continue;
        const cover = Math.min(available, occ.amount);
        left[occ.potId] = round(available - cover);
        occ.funded = round(occ.funded + cover);
        occ.amount = round(occ.amount - cover);
    }
    return out;
}

/** A commitment occurrence before pot allocation (the pot it may draw on attached). */
export type RawCommitmentOccurrence = CommitmentOccurrence & { potId: string | null };

/**
 * Every occurrence of `commitments` due in [from, untilExclusive), gross: no pot
 * applied yet. A window estimate is also due in a window whose exclusive end is its
 * own day (see the header). An overdue bill that holds is placed on `from`.
 */
export function rawCommitmentOccurrences(
    commitments: readonly Commitment[],
    from: Date,
    untilExclusive: Date,
): RawCommitmentOccurrence[] {
    const start = startOfDay(from);
    if (untilExclusive <= start) return [];
    const lastEstimateDay = startOfDay(untilExclusive);
    const raw: RawCommitmentOccurrence[] = [];
    const push = (c: Commitment, due: Date) =>
        raw.push({ commitmentId: c.id, name: c.name, amount: c.amount, funded: 0, due: isoDay(due), potId: c.fundingPotId });
    for (const c of commitments) {
        let due = parseDay(c.nextDue);
        if (!due || !(c.amount > 0)) continue;
        if (c.cadence === 'once') {
            if (due < start && c.holdOverdue) due = start;
            const inWindow = due < untilExclusive || (c.windowEstimate === true && due <= lastEstimateDay);
            if (due >= start && inWindow && c.remaining > 0) push(c, due);
            continue;
        }
        let counted = 0;
        if (due < start && c.holdOverdue && c.remaining > 0) {
            push(c, start);
            counted++;
        }
        for (let guard = 0; due < untilExclusive && counted < c.remaining && guard < WALK_GUARD; guard++) {
            if (due >= start) {
                push(c, due);
                counted++;
            }
            due = nextOccurrence(due, c.cadence, c.billingDay);
        }
    }
    return raw;
}

/**
 * The allocation contract both paths share: every occurrence of `commitments`
 * due in [from, untilExclusive) (rawCommitmentOccurrences), with a pot's balance
 * covering its bills' earliest occurrences first (allocatePotFunding: one pot
 * shared by several bills is spent once). Fully pot-covered occurrences are
 * dropped; `amount` is what spendable money still has to hold.
 */
export function commitmentOccurrences(
    commitments: readonly Commitment[],
    funding: Readonly<Record<string, number>>,
    from: Date,
    untilExclusive: Date,
    homeCurrency?: string,
): CommitmentOccurrence[] {
    return allocatePotFunding(rawCommitmentOccurrences(commitments, from, untilExclusive), funding, homeCurrency)
        .filter(o => o.amount > 0)
        .map(({ potId: _p, ...occ }) => occ);
}

/** The plan path's subscription commitments with the pots their dropped duplicates carried. */
export function withSubscriptionFunding(
    subscriptions: readonly Commitment[],
    inventory: Pick<CommitmentInventory, 'subscriptionFunding'>,
): Commitment[] {
    const links = inventory.subscriptionFunding ?? {};
    return subscriptions.map(s => (links[s.id] && !s.fundingPotId ? { ...s, fundingPotId: links[s.id] } : s));
}

/** A required bill could not be put in the home currency: its amount is unknown. */
export class CommitmentInventoryIncompleteError extends Error {
    readonly unresolved: string[];
    constructor(unresolved: string[]) {
        super(`commitment inventory incomplete: ${unresolved.length} bill(s) need an exchange rate`);
        this.name = 'CommitmentInventoryIncompleteError';
        this.unresolved = unresolved;
    }
}

/** A required bill table could not be read (fetchCommitmentSources, or the dashboard's
 *  subscriptions read). Like an unconvertible bill, the figure cannot cover it. */
export class CommitmentSourcesReadError extends Error {
    readonly table: string;
    constructor(table: string, message: string | undefined) {
        super(`commitment inventory ${table} read failed: ${message ?? 'unknown error'}`);
        this.name = 'CommitmentSourcesReadError';
        this.table = table;
    }
}

/** True when a failure means the required bills are unresolved (unreadable or
 *  unconvertible), as opposed to the rest of a refresh failing. A snapshot computed
 *  before such a failure cannot be shown as the current allowance (review R2). */
export function isUnresolvedCommitmentError(err: unknown): boolean {
    return err instanceof CommitmentInventoryIncompleteError || err instanceof CommitmentSourcesReadError;
}

/**
 * The one incomplete-data policy (review R2): throws CommitmentInventoryIncompleteError
 * when any required bill — an inventory row, or a subscription the caller converts —
 * was left out for want of an exchange rate. Never returns a partial inventory.
 */
export function assertCommitmentsResolved(
    inventory: Pick<CommitmentInventory, 'excluded'>,
    unconvertedSubscriptions: readonly string[] = [],
): void {
    const unresolved = [
        ...inventory.excluded.filter(e => e.reason === 'needs_exchange_rate').map(e => e.id),
        ...unconvertedSubscriptions,
    ];
    if (unresolved.length > 0) throw new CommitmentInventoryIncompleteError(unresolved);
}

// ─── Loading ─────────────────────────────────────────────────────────────────

interface ClientLike { from: (table: string) => any }

/** A table this build does not know yet is an empty table, not a failure. */
function isMissingTable(error: { code?: string; message?: string } | null | undefined): boolean {
    if (!error) return false;
    return error.code === '42P01' || error.code === 'PGRST205'
        || /relation .* does not exist|Could not find the table/i.test(error.message ?? '');
}

/**
 * Read the three non-subscription tables + pot balances. Throws on a failed read
 * (fail closed, like the subscriptions read): a figure computed without a bill
 * table would offer that bill's money as spendable.
 */
export async function fetchCommitmentSources(client: ClientLike, userId: string): Promise<CommitmentSources> {
    const [recurring, obligations, pots, planned] = await Promise.all([
        client.from('recurring_payments').select(RECURRING_PAYMENT_COLUMNS).eq('user_id', userId),
        client.from('obligations').select(OBLIGATION_COLUMNS).eq('user_id', userId).eq('is_active', true),
        client.from('pots').select(POT_FUNDING_COLUMNS).eq('user_id', userId),
        client.from('planned_cashflows').select('*').eq('user_id', userId),
    ]);
    const read = <T,>(res: { data?: unknown; error?: { code?: string; message?: string } | null }, table: string): T[] => {
        if (res.error && !isMissingTable(res.error)) throw new CommitmentSourcesReadError(table, res.error.message);
        return ((res.error ? [] : res.data) ?? []) as T[];
    };
    return {
        recurring: read<RecurringPaymentRow>(recurring, 'recurring_payments'),
        obligations: read<ObligationRow>(obligations, 'obligations'),
        pots: read<PotRow>(pots, 'pots'),
        planned: read<PlannedCashflow>(planned, 'planned_cashflows'),
    };
}

/** Rates for `codes` → home. A failed or missing rate is simply absent (the bill
 *  that needed it is then flagged needs_exchange_rate, never priced at 0). */
export async function fetchCommitmentRates(
    codes: readonly string[],
    homeCurrency: string,
    getRate: (from: string, to: string) => Promise<number | null>,
): Promise<Map<string, number>> {
    const rates = new Map<string, number>();
    const fetched = await Promise.all(codes.map(async (c) => {
        try { return [c, await getRate(c, homeCurrency.toUpperCase())] as const; } catch { return [c, null] as const; }
    }));
    for (const [c, rate] of fetched) if (rate != null && Number.isFinite(rate) && rate > 0) rates.set(c, rate);
    return rates;
}

/**
 * fetchCommitmentSources + rates + reconcileCommitments in one call. Rejects with
 * CommitmentInventoryIncompleteError when a required bill's rate is missing or its
 * lookup failed (assertCommitmentsResolved), like a failed table read.
 */
export async function loadCommitmentInventory(
    client: ClientLike,
    userId: string,
    opts: {
        homeCurrency: string;
        subscriptions: readonly InventorySubscriptionRow[];
        now: Date;
        getRate?: (from: string, to: string) => Promise<number | null>;
        sources?: Promise<CommitmentSources>;
    },
): Promise<CommitmentInventory> {
    const sources = await (opts.sources ?? fetchCommitmentSources(client, userId));
    const codes = foreignCurrencies(sources, opts.homeCurrency);
    const rates = codes.length && opts.getRate
        ? await fetchCommitmentRates(codes, opts.homeCurrency, opts.getRate)
        : new Map<string, number>();
    const inventory = reconcileCommitments(sources, opts.subscriptions, { homeCurrency: opts.homeCurrency, rates, now: opts.now });
    assertCommitmentsResolved(inventory);
    return inventory;
}
