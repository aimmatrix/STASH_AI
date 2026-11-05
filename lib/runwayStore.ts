// lib/runwayStore.ts
//
// The I/O half of runways. All math is pure and lives in lib/runway.ts.
//
// Two things worth knowing before editing:
//
//  1. MISSING-TABLE TOLERANCE. Migration 20260728140000_runways.sql is applied
//     by the user, not by the client. Until it lands, every read here returns
//     "no runway" instead of throwing, so shipping the client first is safe —
//     the feature is simply dormant. `isMissingTableError` is the one place
//     that rule lives.
//
//  2. DECLINED TOP-UPS ARE DEVICE-LOCAL. Accepting a mid-runway income prompt
//     writes to `topups` (account state, must sync). Declining one is a UI
//     preference — persisted in AsyncStorage the way lib/goalNudgeStore.ts
//     persists nudge cadence, so a decline on one device doesn't need a column
//     and failing open at worst re-asks once.

import { fetchBillSchedule } from './billScheduleStore';
import { reserveBills } from './billReserves';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from './supabase';
import { roundMoney } from '../constants/Currencies';
import { getDeclaredNoSpendDays } from './catchUpNoSpendDays';
import {
    computeRunwayState,
    normalizeTopups,
    parseRunwayDate,
    transactionWindowStart,
    outcomeToStore,
    toRunwayDate,
    addDays,
    startOfLocalDay,
    type RunwayEndResult,
    type RunwayOutcome,
    type RunwayRecord,
    type RunwayState,
    type RunwayTopup,
    type RunwayTxn,
} from './runway';

const TABLE = 'runways';
const DECLINED_KEY_PREFIX = '@stashai:runway_declined_topups_v1';
const SEEN_FINALE_KEY_PREFIX = '@stashai:runway_finale_seen_v1';
/** How long after its end date a runway that finished while the app was closed
 *  still gets its "Your stretch ended" moment. Older than this, it is history. */
export const ENDED_SUMMARY_WINDOW_DAYS = 30;

const SELECT_COLS =
    'id, user_id, starting_amount, currency, start_date, end_date, reason, status, outcome, topups, created_at';

/**
 * True for the "table doesn't exist" / "schema cache miss" errors Postgres and
 * PostgREST raise before the migration is applied. Anything else is a real
 * failure and must surface.
 */
function isMissingTableError(error: { code?: string | null; message?: string | null } | null): boolean {
    if (!error) return false;
    if (error.code === '42P01') return true;
    const msg = (error.message ?? '').toLowerCase();
    return msg.includes('does not exist') || msg.includes('schema cache');
}

function hydrate(row: Record<string, unknown>): RunwayRecord {
    return {
        ...(row as unknown as RunwayRecord),
        starting_amount: Number(row.starting_amount),
        topups: normalizeTopups(row.topups),
    };
}

// ─── Reads ───────────────────────────────────────────────────────────────────

/** The user's one active runway, or null. Never throws. */
export async function fetchActiveRunway(userId: string, strict = false): Promise<RunwayRecord | null> {
    if (!userId) return null;
    try {
        const { data, error } = await supabase
            .from(TABLE)
            .select(SELECT_COLS)
            .eq('user_id', userId)
            .eq('status', 'active')
            // The partial unique index guarantees at most one, but maybeSingle()
            // keeps a hand-inserted duplicate from throwing at the user.
            .order('created_at', { ascending: false })
            .limit(1)
            .maybeSingle();

        if (error) {
            if (strict) throw error;
            if (!isMissingTableError(error)) {
                console.warn('[runway] fetchActiveRunway failed:', error.message);
            }
            return null;
        }
        return data ? hydrate(data as Record<string, unknown>) : null;
    } catch (err) {
        if (strict) throw err;
        console.warn('[runway] fetchActiveRunway threw:', err);
        return null;
    }
}

/**
 * Has this user ever started a runway — active, finished or abandoned?
 *
 * Deliberately status-agnostic: it backs the "start a stretch" first win, which
 * must stay ticked after the runway ends. Never throws; a missing table or a
 * failed read reads as "not yet", so the win simply stays open.
 */
export async function hasEverCreatedRunway(userId: string): Promise<boolean> {
    if (!userId) return false;
    try {
        const { data, error } = await supabase
            .from(TABLE)
            .select('id')
            .eq('user_id', userId)
            .limit(1);

        if (error) {
            if (!isMissingTableError(error)) {
                console.warn('[runway] hasEverCreatedRunway failed:', error.message);
            }
            return false;
        }
        return (data ?? []).length > 0;
    } catch {
        return false;
    }
}

/** Past runways, newest first. Feeds the Pro-gated history/insights view. */
export async function fetchRunwayHistory(userId: string, limit = 50): Promise<RunwayRecord[]> {
    if (!userId) return [];
    try {
        const { data, error } = await supabase
            .from(TABLE)
            .select(SELECT_COLS)
            .eq('user_id', userId)
            .neq('status', 'active')
            .order('created_at', { ascending: false })
            .limit(limit);

        if (error) {
            if (!isMissingTableError(error)) {
                console.warn('[runway] fetchRunwayHistory failed:', error.message);
            }
            return [];
        }
        return (data ?? []).map(r => hydrate(r as Record<string, unknown>));
    } catch {
        return [];
    }
}

// ─── Writes ──────────────────────────────────────────────────────────────────

export interface CreateRunwayInput {
    userId: string;
    amount: number;
    /**
     * v1 is SINGLE-CURRENCY per runway: always the user's display currency.
     * Spend in other currencies is handled the way lib/safeToSpend.ts already
     * handles it (foreign LINKED rows are excluded) — no new FX path.
     */
    currency: string;
    endDate: Date;
    startDate?: Date;
    reason?: string | null;
}

/**
 * Create the active runway. Returns null on failure (including the partial
 * unique index rejecting a second active runway) so the caller can show a
 * friendly message rather than a Postgres string.
 */
export async function createRunway(input: CreateRunwayInput): Promise<RunwayRecord | null> {
    const { userId, amount, currency, endDate, startDate, reason } = input;
    if (!userId || !Number.isFinite(amount) || amount <= 0) return null;

    try {
        const { data, error } = await supabase
            .from(TABLE)
            .insert({
                user_id: userId,
                starting_amount: roundMoney(amount, currency),
                currency,
                start_date: toRunwayDate(startDate ?? new Date()),
                end_date: toRunwayDate(endDate),
                reason: reason?.trim() ? reason.trim() : null,
                status: 'active',
                topups: [],
            })
            .select(SELECT_COLS)
            .single();

        if (error || !data) {
            console.warn('[runway] createRunway failed:', error?.message ?? 'no row');
            return null;
        }
        return hydrate(data as Record<string, unknown>);
    } catch (err) {
        console.warn('[runway] createRunway threw:', err);
        return null;
    }
}

/**
 * Append a top-up. starting_amount is deliberately left alone — see the column
 * comment in the migration.
 *
 * Read-modify-write on a jsonb array is only safe because a runway is
 * single-user and single-device-at-a-time in practice; the re-read below uses
 * the freshest row rather than the caller's possibly-stale copy to narrow that
 * window as far as a client can.
 */
export async function addRunwayTopup(
    runwayId: string,
    topup: RunwayTopup,
    currency: string,
): Promise<RunwayRecord | null> {
    if (!runwayId || !Number.isFinite(topup.amount) || topup.amount <= 0) return null;
    try {
        const { data: current, error: readErr } = await supabase
            .from(TABLE)
            .select('topups, status')
            .eq('id', runwayId)
            .single();

        if (readErr || !current) {
            console.warn('[runway] addRunwayTopup read failed:', readErr?.message ?? 'no row');
            return null;
        }
        if (current.status !== 'active') return null;

        const existing = normalizeTopups(current.topups);
        // Idempotence: the same income row must never be added twice, however
        // the prompt got re-shown.
        if (topup.transaction_id && existing.some(t => t.transaction_id === topup.transaction_id)) {
            return null;
        }

        const next: RunwayTopup[] = [
            ...existing,
            {
                amount: roundMoney(topup.amount, currency),
                date: topup.date,
                transaction_id: topup.transaction_id ?? null,
            },
        ];

        const { data, error } = await supabase
            .from(TABLE)
            .update({ topups: next })
            .eq('id', runwayId)
            .eq('status', 'active')
            .select(SELECT_COLS)
            .single();

        if (error || !data) {
            console.warn('[runway] addRunwayTopup failed:', error?.message ?? 'no row');
            return null;
        }
        return hydrate(data as Record<string, unknown>);
    } catch (err) {
        console.warn('[runway] addRunwayTopup threw:', err);
        return null;
    }
}

/** Move the finish line (detail screen "edit end date"). */
export async function updateRunwayEndDate(runwayId: string, endDate: Date): Promise<RunwayRecord | null> {
    if (!runwayId) return null;
    try {
        const { data, error } = await supabase
            .from(TABLE)
            .update({ end_date: toRunwayDate(endDate) })
            .eq('id', runwayId)
            .eq('status', 'active')
            .select(SELECT_COLS)
            .single();

        if (error || !data) {
            console.warn('[runway] updateRunwayEndDate failed:', error?.message ?? 'no row');
            return null;
        }
        return hydrate(data as Record<string, unknown>);
    } catch {
        return null;
    }
}

/**
 * Close a runway. `completed` carries the outcome (made_it / ran_out);
 * `abandoned` carries none — the user walked away, which is not a failure.
 */
export async function closeRunway(
    runwayId: string,
    status: 'completed' | 'abandoned',
    outcome?: RunwayOutcome | null,
): Promise<boolean> {
    if (!runwayId) return false;
    try {
        const { error } = await supabase
            .from(TABLE)
            .update({
                status,
                outcome: status === 'completed' ? (outcome ?? null) : null,
            })
            .eq('id', runwayId)
            .eq('status', 'active');

        if (error) {
            console.warn('[runway] closeRunway failed:', error.message);
            return false;
        }
        return true;
    } catch {
        return false;
    }
}

/**
 * The lazy end-of-runway resolution: the end date may well have passed while
 * the app was closed, so nothing can be driven off a timer. Called on every
 * load; a no-op unless the runway is genuinely over.
 *
 * `result` is the HONEST result from lib/runway.ts resolveEndResult. 'unknown'
 * is stored as outcome NULL with status 'completed' (the column's CHECK only
 * allows made_it / ran_out — an 'unknown' value would be a silent 23514).
 * Returns the result on success, null when the close did not go through.
 */
export async function resolveExpiredRunway(
    runway: RunwayRecord,
    result: RunwayEndResult,
): Promise<RunwayEndResult | null> {
    const ok = await closeRunway(runway.id, 'completed', outcomeToStore(result));
    return ok ? result : null;
}

/**
 * A runway that ended while the user was away and was closed without an outcome
 * (by notify-runway-daily, or by an earlier open that could not establish one)
 * and whose summary this device has not shown yet. Newest first, within
 * ENDED_SUMMARY_WINDOW_DAYS of its end date. Never throws.
 */
export async function fetchUnseenEndedRunway(userId: string, now: Date = new Date()): Promise<RunwayRecord | null> {
    if (!userId) return null;
    try {
        const earliest = toRunwayDate(addDays(startOfLocalDay(now), -ENDED_SUMMARY_WINDOW_DAYS));
        const { data, error } = await supabase
            .from(TABLE)
            .select(SELECT_COLS)
            .eq('user_id', userId)
            .eq('status', 'completed')
            .is('outcome', null)
            .gte('end_date', earliest)
            .order('end_date', { ascending: false })
            .limit(5);
        if (error) {
            if (!isMissingTableError(error)) console.warn('[runway] fetchUnseenEndedRunway failed:', error.message);
            return null;
        }
        const seen = await getSeenFinaleIds(userId);
        const row = (data ?? []).find(r => !seen.has(String((r as { id: unknown }).id)));
        return row ? hydrate(row as Record<string, unknown>) : null;
    } catch {
        return null;
    }
}

/**
 * Record an outcome on a runway that was closed without one, once the client has
 * COMPLETE evidence for it. Only ever fills a NULL on a completed row, so it can
 * never overwrite a result.
 */
export async function recordEndedOutcome(runwayId: string, outcome: RunwayOutcome): Promise<boolean> {
    if (!runwayId) return false;
    try {
        const { error } = await supabase
            .from(TABLE)
            .update({ outcome })
            .eq('id', runwayId)
            .eq('status', 'completed')
            .is('outcome', null);
        if (error) {
            console.warn('[runway] recordEndedOutcome failed:', error.message);
            return false;
        }
        return true;
    } catch {
        return false;
    }
}

// ─── Shared read for the AI surfaces ─────────────────────────────────────────

/**
 * The active runway's full computed state, or null.
 *
 * THE single entry point for every non-React surface that needs runway context
 * (Atlas, Solon's spend context, the impulse pre-check), so none of them can
 * quote a different daily number than the dashboard widget. Returns null — never
 * throws — when there is no runway, no migration, or the fetch fails.
 *
 * Note it does NOT resolve an expired runway: closing one is a user-facing
 * moment that belongs to hooks/useRunway on next app open, not to a background
 * AI context build. An expired runway simply reports daysLeft 0 here.
 */
export async function loadActiveRunwayState(userId: string, strict = false): Promise<RunwayState | null> {
    if (!userId) return null;
    try {
        const active = await fetchActiveRunway(userId, strict);
        if (!active) return null;

        const start = transactionWindowStart(active);
        const { data: txns, error } = await supabase
            .from('transactions')
            .select('id, amount, category, type, created_at, currency_code, bank_account_id, merchant, description, exclude_from_budget')
            .eq('user_id', userId)
            .gte('created_at', (start ?? new Date()).toISOString());

        if (error) throw error;
        const transactions = (txns ?? []) as RunwayTxn[];
        const schedule = await fetchBillSchedule(userId);
        const now = new Date();
        return computeRunwayState({ runway: active, transactions, now, noSpendDays: getDeclaredNoSpendDays(userId),
            billReserve: reserveBills(schedule, active.currency, parseRunwayDate(active.end_date)!, now, transactions) });
    } catch (error) {
        if (strict) throw error;
        return null;
    }
}

// ─── Declined top-up prompts (device-local — see header note 2) ───────────────

function declinedKey(userId: string, runwayId: string): string {
    return `${DECLINED_KEY_PREFIX}:${userId}:${runwayId}`;
}

export async function getDeclinedTopupIds(userId: string, runwayId: string): Promise<Set<string>> {
    if (!userId || !runwayId) return new Set();
    try {
        const raw = await AsyncStorage.getItem(declinedKey(userId, runwayId));
        if (!raw) return new Set();
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? new Set(parsed.filter((v): v is string => typeof v === 'string')) : new Set();
    } catch {
        return new Set(); // fail open — at worst we ask once more
    }
}

export async function markTopupDeclined(userId: string, runwayId: string, txnId: string): Promise<void> {
    if (!userId || !runwayId || !txnId) return;
    try {
        const existing = await getDeclinedTopupIds(userId, runwayId);
        existing.add(txnId);
        await AsyncStorage.setItem(declinedKey(userId, runwayId), JSON.stringify([...existing]));
    } catch {
        // best-effort
    }
}

// ─── Summary seen (device-local) ──────────────────────────────────────────────
//
// "Period ended", "outcome known" and "summary seen" are three separate facts
// (docs/plans/money-stretch-plan-2026-11-05.md section 3). The first two live on
// the row; the third is a per-device UI fact, so it lives here.

function seenKey(userId: string): string {
    return `${SEEN_FINALE_KEY_PREFIX}:${userId}`;
}

export async function getSeenFinaleIds(userId: string): Promise<Set<string>> {
    if (!userId) return new Set();
    try {
        const raw = await AsyncStorage.getItem(seenKey(userId));
        const parsed = raw ? JSON.parse(raw) : [];
        return Array.isArray(parsed) ? new Set(parsed.filter((v): v is string => typeof v === 'string')) : new Set();
    } catch {
        return new Set(); // fail open: at worst the summary shows once more
    }
}

export async function markFinaleSeen(userId: string, runwayId: string): Promise<void> {
    if (!userId || !runwayId) return;
    try {
        const existing = await getSeenFinaleIds(userId);
        existing.add(runwayId);
        await AsyncStorage.setItem(seenKey(userId), JSON.stringify([...existing].slice(-50)));
    } catch {
        // best-effort
    }
}
