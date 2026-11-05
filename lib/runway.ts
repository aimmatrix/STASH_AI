// lib/runway.ts
//
// THE math for lump-sum countdown budgeting — "I've got £120 and it needs to
// last until the 15th".
//
// Pure (no I/O, no React, no Supabase) so it is unit-testable and can be reused
// on the server by notify-runway-daily. All persistence lives in
// lib/runwayStore.ts; all rendering in components/Runway*.
//
// Two rules this file exists to enforce, because both have bitten this codebase
// before:
//
//  1. DAY BOUNDARIES ARE LOCAL. start_date/end_date are Postgres `date` columns
//     ('YYYY-MM-DD'), which have no timezone. Parsing them with `new Date(str)`
//     reads them as UTC midnight, which lands on the PREVIOUS day for anyone
//     west of Greenwich — a user in New York would be told their money has to
//     last one day fewer than it does. Every date here goes through
//     parseRunwayDate/toRunwayDate, which build from parts in local time, the
//     same rule utils/payCycle.ts applies to next_payday.
//
//  2. THE START AMOUNT IS IMMUTABLE. Money landing mid-stretch is appended to
//     `topups`, never folded into starting_amount, so "you made £120 last 11
//     days" stays true at the end even if £40 arrived on day 6.
//
// The daily figure deliberately mirrors the shape of lib/safeToSpend.ts: a
// start-of-day `dailyAllowance` that today's spending drains, rather than a
// figure recomputed from live remaining (which would shrink by only
// spend÷daysLeft with every purchase and feel broken).

import { currencyMinorUnitFactor, roundMoney } from '../constants/Currencies';
import { localDayNumber } from '../utils/calendarDays';
import { isCountableIncome, isCountableSpend, isForeignLinkedTxn } from './transactionFilters';
import { AUTO_BILLED_MARKER, UNLOGGED_RUN_MIN_DAYS, unloggedDayNumbers } from './unloggedDays';

// ─── Types ───────────────────────────────────────────────────────────────────

export type RunwayStatus = 'active' | 'completed' | 'abandoned';
/**
 * What the `runways.outcome` column can hold (its CHECK allows exactly these two,
 * plus NULL). A runway whose result could not be established is stored with
 * outcome NULL and status 'completed': "the period ended, outcome unknown".
 */
export type RunwayOutcome = 'made_it' | 'ran_out';
/**
 * The end-of-period result as the client reasons about it. 'unknown' is never
 * written to the database (it would hit the CHECK as a silent 23514): it is
 * stored as outcome NULL. See resolveEndResult / outcomeToStore.
 */
export type RunwayEndResult = RunwayOutcome | 'unknown';
export type RunwayPace = 'ahead' | 'on_track' | 'behind';

export interface RunwayTopup {
    amount: number;
    /** Local 'YYYY-MM-DD' of the day the money landed. */
    date: string;
    /** The income row this top-up came from, so it can't be offered twice. */
    transaction_id?: string | null;
}

/** A `runways` row as the client reads it. */
export interface RunwayRecord {
    id: string;
    user_id?: string;
    starting_amount: number | string;
    currency: string;
    /** 'YYYY-MM-DD' */
    start_date: string;
    /** 'YYYY-MM-DD' */
    end_date: string;
    reason?: string | null;
    status: RunwayStatus;
    outcome?: RunwayOutcome | null;
    topups?: RunwayTopup[] | null;
    created_at?: string;
}

/** The transaction shape the spend/income sums need. */
export interface RunwayTxn {
    exclude_from_budget?: boolean | null;
    /** 'expense' | 'income' | 'transfer'. A 'transfer' is never offered as a top-up. */
    type?: string | null;
    id?: string;
    amount: number | string | null | undefined;
    category?: string | null;
    created_at: string | Date;
    currency_code?: string | null;
    bank_account_id?: string | null;
    merchant?: string | null;
    description?: string | null;
}

// ─── Date helpers (LOCAL — see header note 1) ────────────────────────────────

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/** Local midnight of the given instant. */
export function startOfLocalDay(value: Date): Date {
    return new Date(value.getFullYear(), value.getMonth(), value.getDate());
}

/**
 * Parse a 'YYYY-MM-DD' date column (or a timestamp whose leading 10 chars are
 * one) into LOCAL midnight. Returns null for anything unparseable so callers
 * can degrade instead of rendering NaN days.
 */
export function parseRunwayDate(value: string | Date | null | undefined): Date | null {
    if (!value) return null;
    if (value instanceof Date) {
        return Number.isNaN(value.getTime()) ? null : startOfLocalDay(value);
    }
    const leading = value.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (leading) {
        const d = new Date(Number(leading[1]), Number(leading[2]) - 1, Number(leading[3]));
        return Number.isNaN(d.getTime()) ? null : d;
    }
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : startOfLocalDay(parsed);
}

/** Serialize a Date to the 'YYYY-MM-DD' the date columns expect, in LOCAL time. */
export function toRunwayDate(value: Date): string {
    const y = value.getFullYear();
    const m = String(value.getMonth() + 1).padStart(2, '0');
    const d = String(value.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

/**
 * Whole calendar days from `from` to `to`. Both are snapped to local midnight
 * first, so a DST transition inside the span (a 23h or 25h day) can't round the
 * difference to the wrong integer — the raw ms division would.
 */
export function calendarDaysBetween(from: Date, to: Date): number {
    const a = startOfLocalDay(from).getTime();
    const b = startOfLocalDay(to).getTime();
    return Math.round((b - a) / MS_PER_DAY);
}

/** Add N days to a local-midnight date. */
export function addDays(value: Date, days: number): Date {
    const next = startOfLocalDay(value);
    next.setDate(next.getDate() + days);
    return next;
}

// ─── Shape helpers ───────────────────────────────────────────────────────────

function num(value: unknown): number {
    const n = Number(value);
    return Number.isFinite(n) ? n : 0;
}

/** Drops malformed entries so junk in the jsonb column can never produce NaN. */
export function normalizeTopups(raw: unknown): RunwayTopup[] {
    if (!Array.isArray(raw)) return [];
    const out: RunwayTopup[] = [];
    for (const item of raw) {
        if (!item || typeof item !== 'object') continue;
        const amount = Number((item as RunwayTopup).amount);
        const date = (item as RunwayTopup).date;
        if (!Number.isFinite(amount) || amount <= 0) continue;
        if (typeof date !== 'string' || !parseRunwayDate(date)) continue;
        out.push({
            amount,
            date,
            transaction_id: (item as RunwayTopup).transaction_id ?? null,
        });
    }
    return out;
}

/**
 * Total days the money has to cover, counting BOTH the start day and the end
 * day — "£120 until the 15th" started on the 5th is 11 days of spending, not
 * 10. The DB CHECK guarantees end > start, so this is always ≥ 2.
 */
export function totalRunwayDays(runway: RunwayRecord): number {
    const start = parseRunwayDate(runway.start_date);
    const end = parseRunwayDate(runway.end_date);
    if (!start || !end) return 0;
    return Math.max(0, calendarDaysBetween(start, end) + 1);
}

/**
 * Days left INCLUDING today. 0 once the end date has passed, and 0 (not
 * negative) for a runway that hasn't started yet is wrong — a future-dated
 * start still has its full span, so we clamp only at the end.
 */
export function daysLeftInRunway(runway: RunwayRecord, now: Date = new Date()): number {
    const end = parseRunwayDate(runway.end_date);
    if (!end) return 0;
    const start = parseRunwayDate(runway.start_date);
    const today = startOfLocalDay(now);
    const from = start && start > today ? start : today;
    return Math.max(0, calendarDaysBetween(from, end) + 1);
}

/** 1-based day of the stretch ("day 6 of 11"). Clamped to [1, totalDays]. */
export function runwayDayIndex(runway: RunwayRecord, now: Date = new Date()): number {
    const start = parseRunwayDate(runway.start_date);
    const total = totalRunwayDays(runway);
    if (!start || total === 0) return 0;
    const elapsed = calendarDaysBetween(start, now);
    return Math.min(total, Math.max(1, elapsed + 1));
}

/** True once the end date is in the past (the runway is over, whatever its status). */
export function isRunwayExpired(runway: RunwayRecord, now: Date = new Date()): boolean {
    const end = parseRunwayDate(runway.end_date);
    if (!end) return false;
    return startOfLocalDay(now) > end;
}

// ─── Money ───────────────────────────────────────────────────────────────────

/**
 * Everything the user has put into this stretch: the immutable starting amount
 * plus every top-up that had landed by `asOf` (all of them when omitted).
 * Top-ups dated in the future are excluded so a mis-dated entry can't inflate
 * today's number.
 */
export function availableAmount(runway: RunwayRecord, asOf?: Date): number {
    const topups = normalizeTopups(runway.topups);
    const cutoff = asOf ? startOfLocalDay(asOf) : null;
    const added = topups.reduce((sum, t) => {
        if (cutoff) {
            const when = parseRunwayDate(t.date);
            if (!when || when > cutoff) return sum;
        }
        return sum + t.amount;
    }, 0);
    return roundMoney(num(runway.starting_amount) + added, runway.currency);
}

/** Sum of every top-up (whatever the date) — the "added mid-stretch" stat. */
export function topupTotal(runway: RunwayRecord): number {
    return roundMoney(
        normalizeTopups(runway.topups).reduce((s, t) => s + t.amount, 0),
        runway.currency,
    );
}

/**
 * What's left. `spentSinceStart` is the sum of countable expense rows in
 * [start_date, today] — derive it with sumRunwaySpend so every surface uses the
 * same filter.
 *
 * Deliberately NOT floored at zero: a user who has overspent needs to see the
 * hole, and paceStatus/tomorrow's number both depend on the true value. It's the
 * per-day figure that floors (you can't be offered negative money to spend).
 */
export function remainingAmount(runway: RunwayRecord, spentSinceStart: number, asOf?: Date): number {
    return roundMoney(availableAmount(runway, asOf) - num(spentSinceStart), runway.currency);
}

/**
 * The headline: remaining ÷ days left, INCLUDING today. Floors at 0 and rounds
 * to the currency's minor unit.
 *
 * daysLeft === 0 (the stretch is over) returns 0 rather than dividing by zero —
 * there is no "today" left to spend in.
 */
export function dailySafeToSpend(remaining: number, daysLeft: number, currency: string): number {
    if (!Number.isFinite(daysLeft) || daysLeft <= 0) return 0;
    const per = num(remaining) / daysLeft;
    if (!Number.isFinite(per) || per <= 0) return 0;
    return roundMoney(per, currency);
}

/**
 * Are they ahead of, on, or behind a straight-line burn?
 *
 * Compares actual spend against the linear expectation for the days ELAPSED
 * (day 6 of 11 → 6/11 of the pot). The tolerance is a fraction of one day's
 * linear share rather than a flat amount, so a £30 stretch and a £3,000 one
 * both get a sensible dead band instead of the small one reading 'behind'
 * constantly.
 */
export const PACE_TOLERANCE_FRACTION = 0.15;

export function paceStatus(opts: {
    available: number;
    spent: number;
    dayIndex: number;
    totalDays: number;
    currency: string;
}): { status: RunwayPace; delta: number; expected: number } {
    const { available, spent, dayIndex, totalDays, currency } = opts;
    if (totalDays <= 0 || dayIndex <= 0) {
        return { status: 'on_track', delta: 0, expected: 0 };
    }
    const linearDaily = num(available) / totalDays;
    const expected = roundMoney(linearDaily * Math.min(dayIndex, totalDays), currency);
    // Positive delta = spent LESS than expected = ahead (money in hand).
    const delta = roundMoney(expected - num(spent), currency);
    const tolerance = Math.abs(linearDaily) * PACE_TOLERANCE_FRACTION;

    if (delta > tolerance) return { status: 'ahead', delta, expected };
    if (delta < -tolerance) return { status: 'behind', delta, expected };
    return { status: 'on_track', delta, expected };
}

// ─── Spend / income sourcing ─────────────────────────────────────────────────

/**
 * Which rows count as spend against a runway.
 *
 * Same filter chain as lib/safeToSpend.ts (isCountableSpend drops income,
 * internal pot/goal transfers and manual balance 'Adjustment' rows;
 * isForeignLinkedTxn drops foreign-currency LINKED rows that can't be summed
 * into a single-currency total). v1 runways are single-currency by design —
 * see the multi-currency note on createRunway in lib/runwayStore.ts — so this
 * reuses the existing FX rule rather than inventing a second one.
 */
export function countsTowardRunway(txn: RunwayTxn, currency: string): boolean {
    if (!isCountableSpend(txn)) return false;
    if (isForeignLinkedTxn(txn, currency)) return false;
    return true;
}

export function transactionWindowStart(runway: RunwayRecord): Date | null {
    const start = parseRunwayDate(runway.start_date);
    const created = runway.created_at ? new Date(runway.created_at) : null;
    return start && created && !Number.isNaN(created.getTime()) && toRunwayDate(created) === runway.start_date ? created : start;
}

function inWindow(txn: RunwayTxn, from: Date, untilExclusive: Date): boolean {
    const when = new Date(txn.created_at as string);
    if (Number.isNaN(when.getTime())) return false;
    return when >= from && when < untilExclusive;
}

/**
 * Spend in [start_date 00:00 local, tomorrow 00:00 local) — i.e. everything
 * logged from the first day of the stretch through the end of today. Rows after
 * end_date are excluded so re-opening the app a week later doesn't retroactively
 * bust a completed runway.
 */
export function sumRunwaySpend(
    txns: RunwayTxn[] | null | undefined,
    runway: RunwayRecord,
    now: Date = new Date(),
): number {
    const start = transactionWindowStart(runway);
    const end = parseRunwayDate(runway.end_date);
    if (!start || !end) return 0;
    const today = startOfLocalDay(now);
    // Exclusive upper bound: end of today, or end of the last runway day if
    // that is already behind us.
    const lastDay = today > end ? end : today;
    const until = addDays(lastDay, 1);
    return roundMoney(
        (txns ?? [])
            .filter(t => countsTowardRunway(t, runway.currency) && inWindow(t, start, until))
            .reduce((sum, t) => sum + Math.abs(num(t.amount)), 0),
        runway.currency,
    );
}

/** Spend logged since local midnight today (0 once the runway has ended). */
export function sumRunwaySpendToday(
    txns: RunwayTxn[] | null | undefined,
    runway: RunwayRecord,
    now: Date = new Date(),
): number {
    const end = parseRunwayDate(runway.end_date);
    const today = startOfLocalDay(now);
    const start = transactionWindowStart(runway);
    const from = start && start > today ? start : today;
    if (!end || today > end) return 0;
    return roundMoney(
        (txns ?? [])
            .filter(t => countsTowardRunway(t, runway.currency) && inWindow(t, from, addDays(today, 1)))
            .reduce((sum, t) => sum + Math.abs(num(t.amount)), 0),
        runway.currency,
    );
}

/** True when at least one spend row exists for today — see hasLoggedToday below. */
export function hasSpendLoggedToday(
    txns: RunwayTxn[] | null | undefined,
    runway: RunwayRecord,
    now: Date = new Date(),
): boolean {
    const today = startOfLocalDay(now);
    return (txns ?? []).some(
        t => countsTowardRunway(t, runway.currency) && inWindow(t, today, addDays(today, 1)),
    );
}

const REFUND_TEXT = /\b(refund(ed)?|reversal|reversed|chargeback|returned)\b/i;
const OWN_TRANSFER_TEXT =
    /\binternal transfer\b|\b(own|between)\s+(my\s+)?accounts?\b|\btransfer\s+(to|from)\s+(my\s+)?(savings?|current|joint|isa|pot|account)\b/i;

/**
 * Positive rows that are not NEW money: a refund (money coming back from a
 * purchase) or a move between the user's own accounts. isCountableIncome keeps
 * these (it only drops pot/goal moves, card repayments and balance adjustments),
 * and adding one to a stretch would inflate what the person has to spend.
 */
export function isRefundOrTransferIncome(txn: RunwayTxn): boolean {
    if (txn.type === 'transfer') return true;
    const text = `${txn.category ?? ''} ${txn.merchant ?? ''} ${txn.description ?? ''}`;
    return REFUND_TEXT.test(text) || OWN_TRANSFER_TEXT.test(text);
}

/**
 * Income rows that landed DURING the stretch and haven't been offered as a
 * top-up yet. Never silently added — the UI prompts ("£40 landed — add it to
 * your runway?"), because money arriving is not automatically money for this
 * stretch (it might be rent, or already spoken for).
 *
 * `handledIds` covers both outcomes: ids already in `topups` (accepted) and ids
 * the user declined (persisted device-side by lib/runwayStore.ts).
 */
export function findUnclaimedIncome(
    txns: RunwayTxn[] | null | undefined,
    runway: RunwayRecord,
    handledIds: ReadonlySet<string>,
    now: Date = new Date(),
): RunwayTxn[] {
    const start = transactionWindowStart(runway);
    const end = parseRunwayDate(runway.end_date);
    if (!start || !end) return [];
    const today = startOfLocalDay(now);
    const until = addDays(today > end ? end : today, 1);

    const dayOf = (t: RunwayTxn) => toRunwayDate(new Date(t.created_at as string));
    const amountOf = (t: RunwayTxn) => roundMoney(Math.abs(num(t.amount)), runway.currency);
    const twinKey = (t: RunwayTxn) =>
        `${amountOf(t)}|${dayOf(t)}|${(t.merchant ?? t.description ?? '').trim().toLowerCase()}`;
    // A top-up with no transaction behind it has no payee to compare, so amount and day decide.
    const unlinkedTopups = normalizeTopups(runway.topups).filter(c => !c.transaction_id);
    const handled = new Set<string>([...handledIds, ...claimedTopupIds(runway)]);
    // Accepting or declining one row answers for its pending/posted twin too.
    const seen = new Set<string>();
    for (const t of txns ?? []) if (t.id && handled.has(t.id)) seen.add(twinKey(t));
    return (txns ?? []).filter(t => {
        if (!t.id || handled.has(t.id)) return false;
        if (!isCountableIncome(t)) return false;
        if (isRefundOrTransferIncome(t)) return false;
        if (isForeignLinkedTxn(t, runway.currency)) return false;
        if (!inWindow(t, start, until)) return false;
        // The same money seen twice (a pending row and its posted twin, a double
        // import): once per amount/day/payee.
        const day = dayOf(t);
        const amount = amountOf(t);
        if (unlinkedTopups.some(c => c.date === day && roundMoney(c.amount, runway.currency) === amount)) return false;
        const key = twinKey(t);
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
    });
}

/** Transaction ids already folded into `topups` — feeds findUnclaimedIncome. */
export function claimedTopupIds(runway: RunwayRecord): Set<string> {
    const ids = new Set<string>();
    for (const t of normalizeTopups(runway.topups)) {
        if (t.transaction_id) ids.add(t.transaction_id);
    }
    return ids;
}

// ─── The composed state every surface renders from ───────────────────────────

export interface RunwayStateInput {
    runway: RunwayRecord;
    /** Any transaction set covering at least [start_date, now]. Filtered here. */
    transactions?: RunwayTxn[] | null;
    /**
     * Timestamps of balance check-ins ("what's in your account now?"). Only used
     * to judge whether the end-of-period result is known — see assessRunwayEvidence.
     */
    balanceCheckIns?: readonly (string | Date | null | undefined)[] | null;
    billReserve?: { reserved: number; paidToday: number };
    /**
     * Local day numbers (utils/calendarDays.localDayNumber) the person declared "nothing spent"
     * (catch-up check-ins): those exact days are not assumed spent (lib/unloggedDays.ts
     * `exemptDays`), and a declared today is not "unlogged". Omitted/empty = identical output.
     */
    noSpendDays?: readonly number[] | null;
    /** Pass explicitly in tests for determinism. */
    now?: Date;
}

export interface RunwayState {
    runway: RunwayRecord;
    currency: string;
    totalDays: number;
    /** 1-based, clamped: "day 6 of 11". */
    dayIndex: number;
    /** Days left including today; 0 once the end date has passed. */
    daysLeft: number;
    /** starting_amount + top-ups landed so far. */
    available: number;
    /** Total countable spend since start_date. */
    spent: number;
    /** Countable spend since local midnight. */
    spentToday: number;
    /** available − spent. May be negative (see remainingAmount). */
    remaining: number;
    reservedForBills: number;
    spendableRemaining: number;
    /**
     * The full start-of-day allowance today's spending drains against —
     * (remaining before today's spend) ÷ daysLeft. Stable through the day, so
     * the headline doesn't creep with every purchase (same shape as
     * lib/safeToSpend.ts dailyAllowance).
     */
    dailyAllowance: number;
    /** The big number: dailyAllowance − spentToday, floored at 0. */
    todaySafeToSpend: number;
    /** Everyday spend today (spentToday minus bills paid today) — what
     *  todaySafeToSpend drains by, UNclamped, so an overspent day's overspend
     *  can be carried forward (affordability pool). */
    everydaySpentToday: number;
    /** What tomorrow's allowance becomes if nothing else is spent today. */
    tomorrowAllowance: number;
    /** The money the days the user did not log are assumed to have cost: steady
     *  pace × unlogged days (see runwayUnloggedAssumption). Already taken off
     *  dailyAllowance / tomorrowAllowance; never part of `spent`. */
    assumedUnloggedSpend: number;
    pace: RunwayPace;
    /** Positive = under the linear pace by this much. */
    paceDelta: number;
    /** True when spend has already exceeded everything available. */
    isBust: boolean;
    /** True once end_date is behind us. */
    isExpired: boolean;
    /**
     * The outcome an expired runway should be closed with. null while it's
     * still running. Resolved lazily on next open — see resolveOutcome.
     */
    pendingOutcome: RunwayEndResult | null;
    /** How well the spending through the end date is evidenced. null while running. */
    endEvidence: RunwayEvidence | null;
    /**
     * remaining − unlabelled balance check-in drops (see checkInShortfall): the figure
     * the END result and the finale's "left over" use. Equals `remaining` when no
     * check-in carries the evidence. null while the stretch is running.
     */
    endRemaining: number | null;
    /**
     * false when the user has logged NOTHING today. A zero-spend day is
     * indistinguishable from an unlogged day for manual users, so the UI shows
     * "log what you spent" instead of congratulating them for being ahead.
     */
    hasLoggedToday: boolean;
}

/**
 * The unlogged-day assumption for a runway (lib/unloggedDays.ts is the shared
 * rule; the daily safe-to-spend engine documents it in full). A past day of the
 * stretch is unlogged when it has no user-logged spend and is before the first
 * logged day or inside a quiet run of ≥ 3 days. "User-logged" here = countable
 * spend that is not an auto-billed row — the runway has no subscription list to
 * match a linked bill charge against, so such a charge reads as logging (kept
 * simple on purpose).
 *
 *   steady   = max(0, available − bills due − bills already posted) ÷ totalDays
 *   assumed  = steady × unlogged days — but each quiet run is priced at
 *              min(steady, what was actually left per day when the run began),
 *              so overspending early and then going quiet can never assume more
 *              than the pot held (see `assumed` below)
 *
 * With nothing logged, assumed = steady × days-so-far, so today's figure is
 * (pool − steady × elapsed) ÷ daysLeft = pool ÷ totalDays — flat every day. Top-ups
 * are part of `available`, so a mid-stretch top-up spreads over the WHOLE stretch
 * rather than only the days left (conservative; the start amount stays immutable).
 * Returns the assumption for today's view and for tomorrow's (today becomes a past
 * day). Both 0 once the runway has ended.
 */
function runwayUnloggedAssumption(o: {
    runway: RunwayRecord;
    txns: RunwayTxn[];
    now: Date;
    currency: string;
    totalDays: number;
    available: number;
    spent: number;
    spentToday: number;
    reservedForBills: number;
    paidToday: number;
    noSpendDays?: readonly number[] | null;
}): { assumedToday: number; assumedTomorrow: number } {
    const none = { assumedToday: 0, assumedTomorrow: 0 };
    const start = transactionWindowStart(o.runway);
    const end = parseRunwayDate(o.runway.end_date);
    if (!start || !end || o.totalDays <= 0) return none;
    const today = startOfLocalDay(o.now);
    if (today > end) return none;

    const startNum = localDayNumber(start);
    const todayNum = localDayNumber(today);
    const eps = 0.5 / currencyMinorUnitFactor(o.currency);
    const until = addDays(today, 1);

    const byDay = new Map<number, number>();
    for (const t of o.txns) {
        if (!countsTowardRunway(t, o.currency) || !inWindow(t, start, until)) continue;
        if (AUTO_BILLED_MARKER.test(t.description ?? '')) continue;
        const dayNum = localDayNumber(new Date(t.created_at as string));
        byDay.set(dayNum, (byDay.get(dayNum) ?? 0) + Math.abs(num(t.amount)));
    }
    const loggedDays = new Set<number>();
    let userLoggedPast = 0;
    let userLoggedThroughToday = 0;
    for (const [dayNum, amount] of byDay) {
        userLoggedThroughToday += amount;
        if (dayNum < todayNum) userLoggedPast += amount;
        if (amount >= eps) loggedDays.add(dayNum);
    }

    const unloggedNow = unloggedDayNumbers({ loggedDays, startDay: startNum, viewDay: todayNum, exemptDays: o.noSpendDays });
    const unloggedTomorrow = unloggedDayNumbers({ loggedDays, startDay: startNum, viewDay: todayNum + 1, exemptDays: o.noSpendDays });

    const spentBefore = Math.max(0, o.spent - o.spentToday);
    const billsPostedNow = Math.max(0, spentBefore - userLoggedPast) + Math.max(0, o.paidToday);
    const billsPostedTomorrow = Math.max(0, o.spent - userLoggedThroughToday);
    const steady = (billsPosted: number) =>
        Math.max(0, o.available - o.reservedForBills - billsPosted) / o.totalDays;

    // The assumed pace of a quiet run may never exceed what was ACTUALLY left per
    // day when that run began: a user who spent AHEAD of the straight-line pace
    // and then went quiet was assumed to keep spending at the (higher) steady
    // pace, which drained more than the pot held — the hero read 0 from day ~51
    // of 73 with 40% of the money still there. Each run (consecutive unlogged
    // days) is priced at min(steady, spendable at the run's start ÷ days left
    // from it), with earlier runs' assumed spend already taken off. A pot that is
    // on or behind pace keeps the steady figure, so nothing else moves.
    const assumed = (billsPosted: number, unloggedDays: number[]): number => {
        if (unloggedDays.length === 0) return 0;
        const pace = steady(billsPosted);
        const pool = Math.max(0, o.available - o.reservedForBills - billsPosted);
        const loggedDayNums = [...byDay.keys()].sort((a, b) => a - b);
        const loggedBefore = (day: number) => {
            let sum = 0;
            for (const d of loggedDayNums) {
                if (d >= day) break;
                sum += byDay.get(d) ?? 0;
            }
            return sum;
        };
        let total = 0;
        let i = 0;
        while (i < unloggedDays.length) {
            let j = i;
            while (j + 1 < unloggedDays.length && unloggedDays[j + 1] === unloggedDays[j] + 1) j++;
            const runStart = unloggedDays[i];
            const runLength = j - i + 1;
            const daysLeftAtStart = Math.max(1, o.totalDays - (runStart - startNum));
            const leftAtStart = Math.max(0, pool - loggedBefore(runStart) - total);
            total += Math.min(pace, leftAtStart / daysLeftAtStart) * runLength;
            i = j + 1;
        }
        return total;
    };

    return {
        assumedToday: assumed(billsPostedNow, unloggedNow),
        assumedTomorrow: assumed(billsPostedTomorrow, unloggedTomorrow),
    };
}

export function computeRunwayState(input: RunwayStateInput): RunwayState {
    const { runway } = input;
    const now = input.now ?? new Date();
    const currency = runway.currency;
    const txns = input.transactions ?? [];

    const totalDays = totalRunwayDays(runway);
    const dayIndex = runwayDayIndex(runway, now);
    const daysLeft = daysLeftInRunway(runway, now);

    const available = availableAmount(runway, now);
    const spent = sumRunwaySpend(txns, runway, now);
    const spentToday = sumRunwaySpendToday(txns, runway, now);
    const remaining = roundMoney(available - spent, currency);
    const reservedForBills = Math.max(0, input.billReserve?.reserved ?? 0);
    const spendableRemaining = roundMoney(remaining - reservedForBills, currency);
    const everydaySpentToday = Math.max(0, spentToday - (input.billReserve?.paidToday ?? 0));

    // Start-of-day remaining: add today's spend back so the allowance is fixed
    // for the day and today's purchases visibly eat into it.
    const startOfDayRemaining = roundMoney(spendableRemaining + everydaySpentToday, currency);

    // Days the user did not log are assumed spent at the steady pace, so a runway
    // with nothing logged shows the flat steady figure instead of "everything left
    // ÷ days left" (which balloons to the whole pot on the last day).
    const unlogged = runwayUnloggedAssumption({
        runway, txns, now, currency, totalDays, available, spent, spentToday,
        reservedForBills, paidToday: input.billReserve?.paidToday ?? 0,
        noSpendDays: input.noSpendDays,
    });
    const dailyAllowance = dailySafeToSpend(startOfDayRemaining - unlogged.assumedToday, daysLeft, currency);
    const todaySafeToSpend = Math.max(0, roundMoney(dailyAllowance - everydaySpentToday, currency));

    // Tomorrow: what's actually left, over one fewer day — with today counted as
    // a past day for the unlogged-day rule.
    const tomorrowAllowance = dailySafeToSpend(spendableRemaining - unlogged.assumedTomorrow, daysLeft - 1, currency);

    const { status: pace, delta: paceDelta } = paceStatus({
        available,
        spent,
        dayIndex,
        totalDays,
        currency,
    });

    const isExpired = isRunwayExpired(runway, now);
    const isBust = remaining <= 0;
    const endEvidence = isExpired
        ? assessRunwayEvidence({ runway, transactions: txns, balanceCheckIns: input.balanceCheckIns, noSpendDays: input.noSpendDays })
        : null;
    const endRemaining = isExpired
        ? roundMoney(remaining - checkInShortfall(runway, txns, endEvidence), currency)
        : null;

    return {
        runway,
        currency,
        totalDays,
        dayIndex,
        daysLeft,
        available,
        spent,
        spentToday,
        remaining,
        reservedForBills,
        spendableRemaining,
        dailyAllowance,
        todaySafeToSpend,
        everydaySpentToday,
        tomorrowAllowance,
        assumedUnloggedSpend: unlogged.assumedToday,
        pace,
        paceDelta,
        isBust,
        isExpired,
        pendingOutcome: endRemaining != null ? resolveEndResult(endRemaining, endEvidence) : null,
        endEvidence,
        endRemaining,
        // A declared "nothing today" is a known day: the guide no longer asks the person to log it.
        hasLoggedToday: hasSpendLoggedToday(txns, runway, now)
            || (input.noSpendDays?.includes(localDayNumber(startOfLocalDay(now))) ?? false),
    };
}

/**
 * The legacy two-valued answer: made_it when there is anything left (or exactly
 * nothing left — landing on zero IS making it); ran_out only when spend went past
 * what was available. It judges the NUMBER only. It says nothing about whether
 * the number can be trusted — use resolveEndResult for the finale and for any
 * write to the database.
 */
export function resolveOutcome(remaining: number): RunwayOutcome {
    return num(remaining) >= 0 ? 'made_it' : 'ran_out';
}

// ─── Honest end-of-period result ─────────────────────────────────────────────

/**
 * Which balance check-ins count as confirming the finish: from the day BEFORE the
 * end date through 3 days AFTER it (local days). The finale appears after the end
 * date, when the person comes back, so a check-in made in response to it ("Check
 * my balance") has to be able to count. A check-in the evening before still
 * describes the money the last day started with.
 */
export const CHECK_IN_DAYS_BEFORE_END = 1;
export const CHECK_IN_DAYS_AFTER_END = 3;

/** The merchant lib/balanceCheckIn.ts CHECK_IN_MERCHANT writes on a check-in's audit
 *  row. Duplicated (not imported) to keep this module free of supabase/AsyncStorage;
 *  a test pins the two together. */
export const CHECK_IN_ROW_MERCHANT = 'Balance check-in';

export interface RunwayEvidence {
    /** True only when made_it / ran_out may be stated. */
    complete: boolean;
    /** Days in [start, end] the user's logging does not cover (lib/unloggedDays.ts). */
    unloggedDays: number;
    /** A balance check-in landed from the day before the end date through 3 days after it. */
    balanceConfirmed: boolean;
}

/**
 * Days of the whole period [start, end] that count as unlogged, by the SAME rule
 * the daily engine uses (lib/unloggedDays.ts): no user-logged spend AND either
 * before the first logged day, or inside a quiet run of 3+ days. Auto-billed
 * subscription rows are not the user logging. Spend after the end date is not
 * looked at. A day the person declared "nothing spent" (`noSpendDays`) is a known
 * day, not an unlogged one.
 */
export function unloggedDaysInPeriod(
    runway: RunwayRecord,
    txns: RunwayTxn[] | null | undefined,
    noSpendDays?: readonly number[] | null,
): number {
    const start = transactionWindowStart(runway);
    const end = parseRunwayDate(runway.end_date);
    if (!start || !end) return 0;
    const until = addDays(end, 1);
    const eps = 0.5 / currencyMinorUnitFactor(runway.currency);

    const byDay = new Map<number, number>();
    for (const t of txns ?? []) {
        if (!countsTowardRunway(t, runway.currency) || !inWindow(t, start, until)) continue;
        if (AUTO_BILLED_MARKER.test(t.description ?? '')) continue;
        const dayNum = localDayNumber(new Date(t.created_at as string));
        byDay.set(dayNum, (byDay.get(dayNum) ?? 0) + Math.abs(num(t.amount)));
    }
    const loggedDays = new Set<number>();
    for (const [dayNum, amount] of byDay) if (amount >= eps) loggedDays.add(dayNum);

    const startDay = localDayNumber(start);
    const unlogged = unloggedDayNumbers({
        loggedDays,
        startDay,
        viewDay: localDayNumber(until),
        exemptDays: noSpendDays,
    });
    // The daily engine assumes spend before the first log. The end result must not: a quiet
    // start shorter than a quiet run is judged like any other short gap, as a day with no spend.
    const firstLogged = loggedDays.size > 0 ? Math.min(...loggedDays) : null;
    if (firstLogged == null || firstLogged - startDay >= UNLOGGED_RUN_MIN_DAYS) return unlogged.length;
    return unlogged.filter(d => d >= firstLogged).length;
}

/** True when any check-in timestamp falls from the day before the end date through
 *  3 days after it (local days). */
export function hasBalanceConfirmationNearEnd(
    runway: RunwayRecord,
    checkIns: readonly (string | Date | null | undefined)[] | null | undefined,
): boolean {
    const end = parseRunwayDate(runway.end_date);
    if (!end) return false;
    const endNum = localDayNumber(end);
    for (const raw of checkIns ?? []) {
        if (!raw) continue;
        const at = raw instanceof Date ? raw : new Date(raw);
        if (Number.isNaN(at.getTime())) continue;
        const dayNum = localDayNumber(at);
        if (dayNum >= endNum - CHECK_IN_DAYS_BEFORE_END && dayNum <= endNum + CHECK_IN_DAYS_AFTER_END) return true;
    }
    return false;
}

/** Can a balance check-in made NOW still settle this stretch? Only inside the confirmation window. */
export function canStillConfirmBalance(runway: RunwayRecord, now: Date = new Date()): boolean {
    const end = parseRunwayDate(runway.end_date);
    if (!end) return false;
    return localDayNumber(now) <= localDayNumber(end) + CHECK_IN_DAYS_AFTER_END;
}

/**
 * THE rule for "can we say how it went?". Evidence is complete when EITHER
 *   - no day of the period is unlogged (fully logged is enough on its own), OR
 *   - a balance check-in confirms the finish (day before the end date through 3
 *     days after) — the check-in covers the days that were not logged.
 * Unlogged days with no such check-in stay unknown. Assumed spend for unlogged
 * days is never part of the answer: a quiet stretch is not evidence of success or
 * of failure.
 */
export function assessRunwayEvidence(o: {
    runway: RunwayRecord;
    transactions?: RunwayTxn[] | null;
    balanceCheckIns?: readonly (string | Date | null | undefined)[] | null;
    noSpendDays?: readonly number[] | null;
}): RunwayEvidence {
    const unloggedDays = unloggedDaysInPeriod(o.runway, o.transactions, o.noSpendDays);
    const balanceConfirmed = hasBalanceConfirmationNearEnd(o.runway, o.balanceCheckIns);
    return { complete: unloggedDays === 0 || balanceConfirmed, unloggedDays, balanceConfirmed };
}

/**
 * Spending a balance check-in recorded but nobody labelled. A check-in that finds
 * the balance LOWER than tracked writes one audit row (category 'Adjustment',
 * negative amount, merchant "Balance check-in"). 'Adjustment' rows are excluded
 * from every spend total (isCountableSpend) because the wallet balance already
 * moved, so until the person says what it was on (which turns the row into a
 * normal expense) the runway's logged spend does NOT reflect that drop. For the
 * END result it must: the check-in IS the evidence for the days that were not
 * logged.
 *
 * Which drops count depends on what carries the evidence:
 *  - the period was not fully logged (unloggedDays > 0): the check-in is the
 *    evidence, so drops from the start through the end of the confirmation window
 *    (end date + 3 days) count;
 *  - fully logged: the logs are the evidence, so only drops up to the end date
 *    count (a later drop mostly describes spending AFTER the stretch).
 * Rises (unlogged income) are ignored. Labelled drops are already ordinary spend.
 */
export function checkInShortfall(
    runway: RunwayRecord,
    txns: RunwayTxn[] | null | undefined,
    evidence: RunwayEvidence | null | undefined,
): number {
    if (!evidence?.complete) return 0;
    const start = transactionWindowStart(runway);
    const end = parseRunwayDate(runway.end_date);
    if (!start || !end) return 0;
    const lastDay = evidence.unloggedDays > 0 ? addDays(end, CHECK_IN_DAYS_AFTER_END) : end;
    const until = addDays(lastDay, 1);
    let sum = 0;
    for (const t of txns ?? []) {
        if (t.merchant !== CHECK_IN_ROW_MERCHANT || t.category !== 'Adjustment') continue;
        if (isForeignLinkedTxn(t, runway.currency)) continue;
        const amount = num(t.amount);
        if (!(amount < 0) || !inWindow(t, start, until)) continue;
        sum += Math.abs(amount);
    }
    return roundMoney(sum, runway.currency);
}

/**
 * The three-valued end-of-period result. `remaining` is available − LOGGED spend
 * (never reduced by assumed unlogged-day spend). Without complete evidence the
 * answer is 'unknown', whatever the number says.
 */
export function resolveEndResult(remaining: number, evidence: RunwayEvidence | null | undefined): RunwayEndResult {
    if (!evidence?.complete) return 'unknown';
    return resolveOutcome(remaining);
}

/** What to write to `runways.outcome`: 'unknown' is stored as NULL (see RunwayEndResult). */
export function outcomeToStore(result: RunwayEndResult): RunwayOutcome | null {
    return result === 'unknown' ? null : result;
}

/**
 * The day the money ran out, for the "Day 8 of 11" line on a ran_out finale.
 * Walks the runway day by day accumulating spend and returns the 1-based day
 * the cumulative total first passed what was available (top-ups counted from
 * the day they landed). null when it never did.
 */
export function dayMoneyRanOut(
    runway: RunwayRecord,
    txns: RunwayTxn[] | null | undefined,
): number | null {
    const start = parseRunwayDate(runway.start_date);
    const total = totalRunwayDays(runway);
    if (!start || total === 0) return null;

    let cumulativeSpend = 0;
    for (let i = 0; i < total; i++) {
        const day = addDays(start, i);
        const next = addDays(day, 1);
        cumulativeSpend += (txns ?? [])
            .filter(t => countsTowardRunway(t, runway.currency) && inWindow(t, day, next))
            .reduce((sum, t) => sum + Math.abs(num(t.amount)), 0);
        // Compare against what was available up to and including this day.
        if (cumulativeSpend > availableAmount(runway, day)) return i + 1;
    }
    return null;
}

export interface RunwayDayBar {
    /** Local 'YYYY-MM-DD'. */
    date: string;
    /** 1-based day of the stretch. */
    dayIndex: number;
    spent: number;
    /** The straight-line share for that day — the bar's reference height. */
    linearDaily: number;
    /** spent > linearDaily. */
    over: boolean;
    /** Days after today have no data yet. */
    isFuture: boolean;
    isToday: boolean;
}

/**
 * The day-by-day strip on the detail screen: what was spent each day against
 * the straight-line share. Deliberately compared against the LINEAR daily
 * figure, not the live recalculated allowance — the point of the strip is to
 * show the shape of the stretch, and a bar measured against a moving target
 * would make every day look average.
 */
export function dailySpendStrip(
    runway: RunwayRecord,
    txns: RunwayTxn[] | null | undefined,
    now: Date = new Date(),
): RunwayDayBar[] {
    const start = parseRunwayDate(runway.start_date);
    const total = totalRunwayDays(runway);
    if (!start || total === 0) return [];

    const today = startOfLocalDay(now);
    const bars: RunwayDayBar[] = [];
    for (let i = 0; i < total; i++) {
        const day = addDays(start, i);
        const next = addDays(day, 1);
        const spent = roundMoney(
            (txns ?? [])
                .filter(t => countsTowardRunway(t, runway.currency) && inWindow(t, day, next))
                .reduce((sum, t) => sum + Math.abs(num(t.amount)), 0),
            runway.currency,
        );
        // Linear share uses what was available ON that day, so a top-up visibly
        // lifts the reference line from the day it landed.
        const linearDaily = roundMoney(availableAmount(runway, day) / total, runway.currency);
        bars.push({
            date: toRunwayDate(day),
            dayIndex: i + 1,
            spent,
            linearDaily,
            over: spent > linearDaily,
            isFuture: day > today,
            isToday: day.getTime() === today.getTime(),
        });
    }
    return bars;
}

/**
 * The detail screen's "Last 14 days" chart: the most recent `count` days of the
 * strip up to and including today, oldest first. Never a future day.
 */
export function recentSpendBars(strip: RunwayDayBar[], count = 14): RunwayDayBar[] {
    const past = strip.filter(bar => !bar.isFuture);
    return past.slice(Math.max(0, past.length - count));
}

export type RunwayTone = 'good' | 'warn' | 'danger' | 'unlogged';

/**
 * Which story the detail screen's headline tells. Same order as the old coach
 * card: an empty pot first, then "log today" (a zero-spend day reads the same
 * as an unlogged one for manual users, so we never praise it), then pace.
 */
export function runwayTone(
    state: Pick<RunwayState, 'isBust' | 'hasLoggedToday' | 'spentToday' | 'pace'>,
): RunwayTone {
    if (state.isBust) return 'danger';
    if (!state.hasLoggedToday && state.spentToday === 0) return 'unlogged';
    return state.pace === 'behind' ? 'warn' : 'good';
}

/**
 * The single biggest spend category of the stretch — the "biggest leak" line on
 * the finale. Returns null when there is no spend to blame.
 */
export function biggestLeak(
    runway: RunwayRecord,
    txns: RunwayTxn[] | null | undefined,
    now: Date = new Date(),
): { category: string; amount: number } | null {
    const start = parseRunwayDate(runway.start_date);
    const end = parseRunwayDate(runway.end_date);
    if (!start || !end) return null;
    const until = addDays(end, 1);
    const cap = new Date(Math.min(until.getTime(), addDays(startOfLocalDay(now), 1).getTime()));

    const byCategory = new Map<string, number>();
    for (const t of txns ?? []) {
        if (!countsTowardRunway(t, runway.currency)) continue;
        if (!inWindow(t, start, cap)) continue;
        const cat = t.category || 'Other';
        byCategory.set(cat, (byCategory.get(cat) ?? 0) + Math.abs(num(t.amount)));
    }

    let best: { category: string; amount: number } | null = null;
    for (const [category, amount] of byCategory) {
        if (!best || amount > best.amount) best = { category, amount: roundMoney(amount, runway.currency) };
    }
    return best;
}

/**
 * "Next time: £2/day tighter." How much less per day would have made it,
 * given what they actually spent. Returns 0 when they made it.
 */
export function tighterPerDaySuggestion(state: RunwayState): number {
    const remaining = state.endRemaining ?? state.remaining;
    if (remaining >= 0 || state.totalDays <= 0) return 0;
    return roundMoney(Math.abs(remaining) / state.totalDays, state.currency);
}

/**
 * One line of runway context for Solon/Atlas. Returns null when there is no
 * active runway, so callers can spread it in conditionally.
 */
export function runwayAiContextLine(state: RunwayState | null | undefined): string | null {
    if (!state || state.runway.status !== 'active' || state.daysLeft <= 0) return null;
    const c = state.currency;
    return [
        `User is on day ${state.dayIndex}/${state.totalDays} of making ${c} ${state.available.toFixed(2)} last`,
        `${c} ${state.remaining.toFixed(2)} remaining`,
        `today's safe-to-spend ${c} ${state.todaySafeToSpend.toFixed(2)}`,
        state.runway.reason ? `their reason: "${state.runway.reason}"` : null,
        `Bills reserved: ${state.reservedForBills}. Everyday money remaining: ${state.spendableRemaining}. Do not recommend spending reserved bill money.`,
        'Weigh any purchase against that daily number, never against a salary or payday.',
    ].filter(Boolean).join('; ');
}

/** 'YYYY-MM-DD' → a short local date ("12 Nov"). Never `new Date(str)` (that reads UTC). */
export function formatRunwayDate(value: string | null | undefined, language?: string): string {
    const d = parseRunwayDate(value);
    if (!d) return value ?? '';
    try {
        return d.toLocaleDateString(language === 'en' ? 'en-GB' : language, { day: 'numeric', month: 'short' });
    } catch {
        return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
    }
}

/**
 * Fill `{name}` slots in a translated string. The i18n layer is a plain typed
 * dictionary with no interpolation of its own (constants/i18n/index.ts), so
 * every runway_ key with placeholders goes through here. Unknown slots are left
 * verbatim rather than blanked, so a bad key is visible instead of silent.
 */
export function fillTemplate(template: string, vars: Record<string, string | number>): string {
    return template.replace(/\{(\w+)\}/g, (whole, key: string) =>
        key in vars ? String(vars[key]) : whole,
    );
}

// ─── Setup helpers ───────────────────────────────────────────────────────────

export type RunwayQuickChip = 'one_week' | 'two_weeks' | 'end_of_month' | 'custom';

/**
 * End date for each quick chip, relative to `from` (default today). Always
 * returns a date strictly AFTER `from` so the DB CHECK can never fire: on the
 * last day of a month, "end of month" would otherwise equal today, so it rolls
 * to the end of next month.
 */
export function quickChipEndDate(chip: RunwayQuickChip, from: Date = new Date()): Date {
    const today = startOfLocalDay(from);
    switch (chip) {
        case 'one_week':
            return addDays(today, 7);
        case 'two_weeks':
            return addDays(today, 14);
        case 'end_of_month': {
            const endOfThis = new Date(today.getFullYear(), today.getMonth() + 1, 0);
            if (endOfThis > today) return endOfThis;
            return new Date(today.getFullYear(), today.getMonth() + 2, 0);
        }
        default:
            return addDays(today, 7);
    }
}

/** Validation for the setup sheet. Mirrors the DB CHECKs so errors surface locally. */
export function validateRunwayDraft(draft: {
    amount: number;
    endDate: Date;
    startDate?: Date;
}): { ok: true } | { ok: false; error: 'amount' | 'end_date' } {
    if (!Number.isFinite(draft.amount) || draft.amount <= 0) return { ok: false, error: 'amount' };
    const start = startOfLocalDay(draft.startDate ?? new Date());
    const end = startOfLocalDay(draft.endDate);
    if (!(end > start)) return { ok: false, error: 'end_date' };
    return { ok: true };
}
