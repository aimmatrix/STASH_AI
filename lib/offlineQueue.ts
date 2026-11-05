/**
 * Offline Queue — stores transactions locally when the device is offline
 * and syncs them to Supabase when connectivity is restored.
 *
 * Flow:
 *  1. User adds expense while offline → saved to AsyncStorage queue
 *  2. NetInfo detects reconnection → flushQueue() runs
 *  3. Each queued item is inserted into Supabase
 *  4. Successfully synced items are removed from the queue
 *  5. Dashboard refetch is triggered after sync completes
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { isAccessRequiredError, registerAdmittedWrites } from './access/admissionWrites';
import { reportAllowanceFlush } from './access/allowanceQueueEvents';
import NetInfo, { NetInfoState } from '@react-native-community/netinfo';
import { toAccountMinor } from '../constants/Currencies';
import { countBand, errorCode, isUuid, queueAgeBucket, safeEmit } from './analyticsPolicy';
import type { FlushTrigger, InputMethod, QueueOrigin, Resolution } from './analyticsCatalogue';
import {
    emitDashboardInvalidate,
    emitOfflineQueueChanged,
    emitOfflineSyncStatus,
    syncStatusFromResult,
    type OfflineSyncResult,
} from './offlineEvents';
import type { TransactionSource } from './transactionSource';
import { isDuplicateTxnInsertError, txnExternalIdForLocalId } from './txnIdempotency';
import { knownWalletCurrency, normalizeCurrencyCode, resolveWalletCurrency } from './walletCurrency';

// ─── Types ───────────────────────────────────────────────────────────────────

export interface OfflineTransaction {
    /** Client-side UUID so we can deduplicate */
    localId: string;
    user_id: string;
    amount: number;
    merchant: string;
    category: string;
    created_at: string;
    /** Timestamp when this was queued */
    queued_at: string;
    /**
     * Optional fields preserved through the flush so per-card spend totals
     * and Atlas/Solon context stay correct. Older queued rows (pre-fix)
     * default these on flush (type derives from amount sign).
     */
    bank_account_id?: string | null;
    description?: string | null;
    type?: 'income' | 'expense' | 'transfer';
    /**
     * Set true for audit-trail-only rows whose wallet balance was already
     * moved elsewhere (e.g. lib/wallet.ts pot transfers via RPC) — flushQueue
     * must insert the transaction row but skip the adjust_wallet_balance RPC,
     * otherwise the balance delta would be applied a second time.
     */
    skipWalletAdjust?: boolean;
    /**
     * transactions.source for the row. Absent = 'manual' (the column default).
     * The screenshot scanner queues rows it could not persist with
     * 'statement_scan' so the flushed row is tagged exactly as a live save.
     */
    source?: TransactionSource;
    /**
     * transactions.currency_code: the wallet currency the amount was typed in,
     * captured at enqueue time (see lib/walletCurrency.ts). Rows queued before
     * 2026-09-22 lack it; the flush stamps the current wallet currency on them.
     */
    currency_code?: string | null;
    /**
     * The currency of the `bank_account_id` account (bank_accounts.currency), NOT
     * the wallet currency above. The flush scales the balance RPC amount with it
     * (OMR is x1000 baisa, not x100). Rows queued before this field existed lack
     * it and settle at x100, exactly as they always did.
     */
    account_currency?: string | null;
    /**
     * True once a bank-account row's balance RPC has succeeded during a flush.
     * Persisted BEFORE the row leaves the queue so a retry after a crash (or a
     * lost response → 23505 dedup) never moves the account a second time.
     */
    settled?: boolean;
    /** Failed flush attempts so far. Absent/0 on a freshly enqueued row. */
    attempts?: number;
    /** ISO timestamp of the last attempt — drives the retry backoff. */
    lastAttemptAt?: string;
    /** Message from the last rejection, carried into the dead letter. */
    lastError?: string;
    /**
     * Seven-day access pilot (lib/access/accessClient.ts, DECISIONS.md D4): the
     * offline lease this row was created under, while the account was
     * entitled. If the insert is refused with access_required, the row's
     * idempotency key is bound to this admission and the insert retried once.
     */
    access_admission_id?: string | null;
    /**
     * Set when the server refused the row with access_required and no open
     * admission covered it. The row is KEPT (it is the person's money history)
     * and skipped by ordinary flushes until access returns
     * (flushQueue opts.retryAccessBlocked), instead of burning retries or parking.
     */
    access_blocked_at?: string | null;
    /**
     * True when this expense was saved as one of an expired member's free weekly expenses (DECISIONS D26). Persisted with
     * the row so that a restart offline still knows how many of this week's free expenses are already spoken for
     * (countQueuedAllowanceUses), and so a flush that inserts it can say so (lib/access/allowanceQueueEvents). Never part
     * of the insert (the payload below is built field by field).
     */
    allowance_save?: boolean;
    /**
     * Analytics only (schema 2): the row's local key, journey and origin for
     * `offline_record_resolved`. Never part of the insert (the payload below is
     * built field by field), and carried through park/restore by the row spreads,
     * so `res_n` keeps counting a row's resolutions. Rows queued before it lack it.
     */
    analytics?: {
        qk: string;
        jid?: string;
        origin: Exclude<QueueOrigin, 'legacy_unknown'>;
        input_method?: InputMethod;
        res_n?: number;
    };
}

/** A row we have stopped retrying. Kept, never dropped — it is money history. */
export interface ParkedTransaction extends OfflineTransaction {
    /** ISO timestamp when the row left the active queue. */
    parkedAt: string;
    /** Why we gave up: the rejection message, or the attempt-cap notice. */
    parkedReason: string;
}

// ─── Constants ───────────────────────────────────────────────────────────────

const QUEUE_KEY = '@stashai_offline_queue';
const DEAD_LETTER_KEY = '@stashai_offline_dead_letter';
/**
 * Transient failures get this many tries before the row is parked. A genuinely
 * offline device never burns an attempt — flushQueue only runs when NetInfo
 * reports a connection, and a dead connection fails fast.
 */
export const MAX_FLUSH_ATTEMPTS = 5;

/** Newest-first cap on the dead letter so it can't grow without bound. */
const MAX_PARKED_ROWS = 100;

/** First retry waits this long; each further attempt doubles it. */
const BASE_BACKOFF_MS = 30 * 1000;

/** Ceiling on the backoff — a stuck row is re-checked at most twice an hour. */
const MAX_BACKOFF_MS = 30 * 60 * 1000;

/** True while a flush owns the queue (flushQueue via startAutoSync / flushQueueSafe). */
let syncInProgress = false;

// ─── Analytics (schema 2; never on the sync path) ────────────────────────────

type TrackFn = (event: string, properties?: Record<string, unknown>) => void;

/**
 * Send one queue event. lib/analytics is required here, not imported: it loads
 * posthog-react-native (a native module) at module load, which this queue's
 * own suites deliberately run without. Never throws.
 */
function sendQueueEvent(event: string, props: Record<string, unknown>): void {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    safeEmit(() => (require('./analytics') as { track: TrackFn }).track(event, props));
}

/** The type the flush writes for this row (the same derivation as flushQueue). */
function recordKind(txn: OfflineTransaction): 'income' | 'expense' | 'transfer' {
    return txn.type ?? (Number(txn.amount) < 0 ? 'expense' : 'income');
}

/** The row's next resolution number: each resolution of the same row counts on. */
function nextResN(txn: OfflineTransaction): number {
    const current = Number(txn.analytics?.res_n ?? 0);
    return Math.min(20, (Number.isFinite(current) && current > 0 ? Math.floor(current) : 0) + 1);
}

/**
 * `offline_record_resolved`: a queued row left the active queue. Only the
 * row's enums, counts and local uuids leave the device: never its amount,
 * merchant, date, localId or external_id.
 */
function noteResolved(
    txn: OfflineTransaction,
    resolution: Resolution,
    trigger: FlushTrigger,
    detail: { attempts: number; resN: number; parkReason?: 'rejected_permanent' | 'max_attempts'; error?: unknown },
): void {
    safeEmit(() => {
        const meta = txn.analytics;
        const queuedAt = Date.parse(txn.queued_at);
        sendQueueEvent('offline_record_resolved', {
            origin: meta?.origin ?? 'legacy_unknown',
            record_kind: recordKind(txn),
            resolution,
            res_n: detail.resN,
            attempts: Math.min(50, Math.max(0, Math.floor(detail.attempts) || 0)),
            queue_age: queueAgeBucket(Number.isFinite(queuedAt) ? Date.now() - queuedAt : null),
            trigger,
            ...(detail.parkReason ? { park_reason: detail.parkReason, error_code: errorCode(detail.error).error_code } : {}),
            ...(isUuid(meta?.qk) ? { qk: meta.qk } : {}),
            ...(isUuid(meta?.jid) ? { journey_id: meta.jid } : {}),
            ...(meta?.input_method ? { input_method: meta.input_method } : {}),
        });
    });
}

/** Read one queue key, rejecting (not defaulting to []) when it cannot be read. */
function readRowsStrict(key: string): Promise<unknown[]> {
    return AsyncStorage.getItem(key).then((raw) => {
        const rows: unknown = raw ? JSON.parse(raw) : [];
        if (!Array.isArray(rows)) throw new Error('not a list');
        return rows;
    });
}

/**
 * Profile sign-out and account deletion wipe the queue and the dead letter with
 * `AsyncStorage.clear()` (backlog B1). Called on the line right BEFORE that
 * clear, never awaited: both `getItem` reads are dispatched synchronously here,
 * and native AsyncStorage runs requests in order, so they read the rows the
 * clear is about to destroy. `multiGet` is never used: it is batched onto a
 * later tick and would run after the clear. Emits `offline_queue_discarded`
 * only when something was lost (or the read failed). Never throws.
 */
export function measureOfflineDiscard(reason: 'sign_out' | 'account_delete'): void {
    try {
        let reads: Promise<unknown[][]>;
        try {
            reads = Promise.all([readRowsStrict(QUEUE_KEY), readRowsStrict(DEAD_LETTER_KEY)]);
        } catch (err) {
            reads = Promise.reject(err);
        }
        const now = Date.now();
        reads.then(([pending, parked]) => {
            if (pending.length + parked.length <= 0) return;
            const queuedTimes = pending
                .map((row) => Date.parse(String((row as { queued_at?: unknown } | null)?.queued_at ?? '')))
                .filter((t) => Number.isFinite(t));
            const oldest = queuedTimes.length > 0 ? Math.min(...queuedTimes) : null;
            sendQueueEvent('offline_queue_discarded', {
                reason,
                pending_band: countBand(pending.length),
                parked_band: countBand(parked.length),
                read_ok: true,
                ...(oldest !== null ? { oldest_pending_age: queueAgeBucket(now - oldest) } : {}),
            });
        }, () => {
            sendQueueEvent('offline_queue_discarded', { reason, pending_band: '0', parked_band: '0', read_ok: false });
        }).catch(() => {});
    } catch {
        // Measuring must never get in the way of signing out.
    }
}

// ─── Queue Operations ────────────────────────────────────────────────────────

/**
 * Every queue write below is a read-modify-write of one JSON array, so two that
 * overlap lose an update: a write-ahead enqueue (components/QuickExpenseModal)
 * landing while another save's dequeue is mid-flight could drop a row that is
 * the only durable copy of an expense, or bring a finished one back. They run
 * one at a time, in call order. Only the single-row writers take it (none calls
 * another), so it cannot deadlock; restore/clear stay as they were.
 */
let queueLock: Promise<unknown> = Promise.resolve();
function withQueueLock<T>(fn: () => Promise<T>): Promise<T> {
    const run = queueLock.then(fn, fn);
    queueLock = run.catch(() => undefined);
    return run;
}

/**
 * Rows whose live save is still running in THIS process. A write-ahead row sits
 * in the queue while its own insert is in flight; a flush that picked it up
 * then would insert it a second time (a 23505) and run the wallet debit its
 * dedup path owns, on top of the one the live save is about to make. The set is
 * memory only on purpose: after the app is killed it is empty, so the row is
 * an orphan and the next flush completes it.
 */
const liveSaves = new Set<string>();
/** Woken whenever a live-save hold is released (see waitForLiveSaves). */
const liveSaveWaiters = new Set<() => void>();

/**
 * Keep flushQueue's hands off `localId` until the returned release runs (call it
 * when the live save has finished, whatever its result). Take it BEFORE the
 * enqueue, so no flush can see the row unprotected.
 *
 * `allowance`: the row is an expired member's free weekly expense (D26). While held, countQueuedAllowanceUses leaves it
 * out (its own live save counts it when the server has it); on release it is counted again if it is still queued, so the
 * release tells listeners the queue may have changed.
 */
export function holdForLiveSave(localId: string, opts?: { allowance?: boolean }): () => void {
    liveSaves.add(localId);
    return () => {
        liveSaves.delete(localId);
        if (opts?.allowance) emitOfflineQueueChanged();
        if (liveSaves.size === 0) {
            for (const wake of Array.from(liveSaveWaiters)) wake();
        }
    };
}

/**
 * Resolve once no live save holds a row, or after `timeoutMs`. Resolves true
 * when every hold was released, false when one was still active at the
 * deadline. Never throws.
 */
export function waitForLiveSaves(timeoutMs: number): Promise<boolean> {
    if (liveSaves.size === 0) return Promise.resolve(true);
    if (!(timeoutMs > 0)) return Promise.resolve(false);
    return new Promise<boolean>((resolve) => {
        let timer: ReturnType<typeof setTimeout> | undefined;
        const done = (released: boolean) => {
            liveSaveWaiters.delete(wake);
            if (timer) clearTimeout(timer);
            resolve(released);
        };
        const wake = () => done(true);
        liveSaveWaiters.add(wake);
        timer = setTimeout(() => done(liveSaves.size === 0), timeoutMs);
    });
}

/**
 * Rows sign-out would destroy for `userId`: still queued (a row whose live save
 * still holds it included, since it is not on the server yet) or parked. Rows
 * that belong to another account are not this user's to lose and are never
 * counted. A null `userId` (identity unknown) counts every row, so the user is
 * warned rather than silently losing one.
 */
export async function countUnsyncedForUser(userId: string | null): Promise<number> {
    const [queue, parked] = await Promise.all([getQueue(), getDeadLetter()]);
    const mine = (row: OfflineTransaction) => userId === null || row.user_id === userId;
    return queue.filter(mine).length + parked.filter(mine).length;
}

// ─── Sign-out fence ──────────────────────────────────────────────────────────
//
// A flush that is still running when the user signs out must not write the
// previous account's rows back after AsyncStorage.clear(): a park landing then
// would show them in the next account's "Needs attention". Each flush captures
// the generation at its start and re-checks it synchronously right before every
// queue / dead-letter write, so nothing it writes can be dispatched after
// beginSignOut() (native AsyncStorage keeps request order, so a write already
// dispatched lands before the clear and is wiped by it).

let authGeneration = 0;

/** Call before signing out (and before clearing storage): stops every running flush writing. */
export function beginSignOut(): void {
    authGeneration++;
}

/** Thrown inside a guarded write when the flush no longer owns the queue. */
class FlushFenced extends Error {}

type WriteGuard = () => boolean;

function assertOwner(guard?: WriteGuard): void {
    if (guard && !guard()) throw new FlushFenced('flush fenced by sign-out');
}

/** Read the current offline queue */
export async function getQueue(): Promise<OfflineTransaction[]> {
    try {
        const raw = await AsyncStorage.getItem(QUEUE_KEY);
        return raw ? JSON.parse(raw) : [];
    } catch {
        return [];
    }
}

/**
 * Add a transaction to the offline queue. A row without a currency_code takes
 * the remembered wallet currency now, while it still matches what was typed.
 * Pass `{ silent: true }` to skip the queue-changed event: a write-ahead row
 * that is expected to be dequeued within moments must not flash the pending
 * banner (the caller emits the event itself if the row ends up staying).
 */
export async function enqueue(
    incoming: OfflineTransaction,
    opts?: { silent?: boolean },
): Promise<void> {
    const txn = await withNoMoveDecision(incoming);
    await withQueueLock(async () => {
        const queue = await getQueue();
        const currency = normalizeCurrencyCode(txn.currency_code) ?? knownWalletCurrency(txn.user_id);
        queue.push(currency ? { ...txn, currency_code: currency } : txn);
        await AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(queue));
    });
    if (!opts?.silent) emitOfflineQueueChanged();
}

/**
 * Decide at ENQUEUE time (the replay has no UI to ask) whether a wallet expense is
 * history the balance already holds: dated on a local day BEFORE this phone's last
 * balance check-in. Such a row is stamped `source: 'statement_import'` +
 * `skipWalletAdjust`, the same "history, no balance move" pair a scanned row uses, so
 * the flush inserts it and never debits the wallet a second time (logging-habit
 * gate, 4 Nov 2026). A row that already carries a decision (skipWalletAdjust set, an
 * explicit source), is not a wallet expense, or is on the check-in's own day is left
 * exactly as it was: only a strictly earlier day is unambiguous. Reads only this
 * phone's own check-in record (no network at enqueue); fails open, never throws.
 */
async function withNoMoveDecision(txn: OfflineTransaction): Promise<OfflineTransaction> {
    if (txn.skipWalletAdjust !== undefined || txn.bank_account_id) return txn;
    if (txn.source !== undefined && txn.source !== 'manual') return txn;
    if (txn.type === 'income' || txn.type === 'transfer' || !(Number(txn.amount) < 0)) return txn;
    // Today's own entry (the common case) can never be older than a check-in: no read on the hot path.
    const entryAt = new Date(txn.created_at);
    const now = new Date();
    if (entryAt.getFullYear() === now.getFullYear() && entryAt.getMonth() === now.getMonth() && entryAt.getDate() === now.getDate()) return txn;
    try {
        // Lazy: balanceCheckIn reaches Supabase, which the queue itself never imports.
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const { readLocalCheckInAt, placeAgainstCheckIn } = require('./balanceCheckIn') as typeof import('./balanceCheckIn');
        const checkInAt = await readLocalCheckInAt(txn.user_id);
        if (placeAgainstCheckIn(txn.created_at, checkInAt) !== 'before') return txn;
        return { ...txn, source: 'statement_import', skipWalletAdjust: true };
    } catch {
        return txn;
    }
}

/**
 * A synced expense may pay a tracked bill: move that bill's date on, exactly as a live
 * save does (advanceSubscriptionIfMatch is idempotent per charge, so a row the live save
 * already handled is a no-op). Without this a bill saved offline, or retried by the
 * flush, never advanced and the auto-biller charged it again on its due date. Fire and
 * forget: a failure here never touches the synced row.
 */
function advanceBillAfterSync(txn: OfflineTransaction, derivedType: 'income' | 'expense' | 'transfer'): void {
    if (derivedType !== 'expense' || !(Number(txn.amount) < 0)) return;
    // Wallet audit rows (pot transfers) are not payments; history rows (statement_import) are.
    if (txn.skipWalletAdjust && txn.source !== 'statement_import') return;
    try {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const { advanceSubscriptionIfMatch } = require('./subscriptionBilling') as typeof import('./subscriptionBilling');
        const at = new Date(txn.created_at);
        const day = Number.isNaN(at.getTime()) ? undefined
            : `${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, '0')}-${String(at.getDate()).padStart(2, '0')}`;
        void Promise.resolve(advanceSubscriptionIfMatch(txn.user_id, txn.merchant, day, Math.abs(Number(txn.amount)))).catch(() => {});
    } catch {
        // best effort
    }
}

/** Remove a single item from the queue by localId.
 *  Pass `{ silent: true }` during a batch flush to avoid N UI refreshes —
 *  the flush emits a single queue-changed at the end.
 */
export async function dequeue(
    localId: string,
    opts?: { silent?: boolean; guard?: WriteGuard },
): Promise<void> {
    await withQueueLock(async () => {
        const queue = await getQueue();
        const filtered = queue.filter(t => t.localId !== localId);
        assertOwner(opts?.guard);
        await AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(filtered));
    });
    if (!opts?.silent) emitOfflineQueueChanged();
}

/** Clear the entire queue (used after successful full sync) */
export async function clearQueue(): Promise<void> {
    await AsyncStorage.removeItem(QUEUE_KEY);
    emitOfflineQueueChanged();
}

/** Get the number of pending items */
export async function getPendingCount(): Promise<number> {
    const queue = await getQueue();
    return queue.length;
}

// ─── Dead Letter ─────────────────────────────────────────────────────────────
//
// Rows we have stopped retrying. Parking is NOT deleting: every row here is a
// real money movement the user made, so it is kept and stays restorable. The
// August 2026 incident is the case this exists for — lib/wallet.ts wrote
// type:'transfer' while the DB CHECK still only allowed income/expense, so a
// pot audit row could never insert, and the old queue retried it on every
// reconnect forever behind an unactionable "needs attention" banner.

/** Read the parked rows, newest first. */
export async function getDeadLetter(): Promise<ParkedTransaction[]> {
    try {
        const raw = await AsyncStorage.getItem(DEAD_LETTER_KEY);
        return raw ? JSON.parse(raw) : [];
    } catch {
        return [];
    }
}

export async function getDeadLetterCount(): Promise<number> {
    const parked = await getDeadLetter();
    return parked.length;
}

/** Move a row out of the active queue and into the dead letter. */
async function park(
    txn: OfflineTransaction,
    reason: string,
    opts?: { silent?: boolean; guard?: WriteGuard },
): Promise<void> {
    const parked = await getDeadLetter();
    parked.unshift({ ...txn, parkedAt: new Date().toISOString(), parkedReason: reason });
    assertOwner(opts?.guard);
    await AsyncStorage.setItem(
        DEAD_LETTER_KEY,
        JSON.stringify(parked.slice(0, MAX_PARKED_ROWS)),
    );
    await dequeue(txn.localId, { silent: true, guard: opts?.guard });
    if (!opts?.silent) emitOfflineQueueChanged();
}

/**
 * Put every parked row back on the queue for one more go. Call this after the
 * cause has actually been fixed (a migration shipped, a bad build replaced) —
 * attempt counters reset, so the rows get a clean run rather than landing
 * straight back in the dead letter on their stale count.
 */
export async function restoreDeadLetter(): Promise<number> {
    const parked = await getDeadLetter();
    if (parked.length === 0) return 0;

    const queue = await getQueue();
    const queued = new Set(queue.map(t => t.localId));
    for (const row of parked) {
        if (queued.has(row.localId)) continue;
        const { parkedAt: _parkedAt, parkedReason: _parkedReason, ...txn } = row;
        queue.push({ ...txn, attempts: 0, lastAttemptAt: undefined, lastError: undefined });
    }
    await AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(queue));
    await AsyncStorage.removeItem(DEAD_LETTER_KEY);
    emitOfflineQueueChanged();
    return parked.length;
}

const DEAD_LETTER_BUILD_KEY = '@stashai_offline_dead_letter_build';

/**
 * Give parked rows one clean retry the first time a NEW app build runs.
 *
 * Every parked row so far has been the app sending something the database
 * rejected (a type or source the CHECK constraint didn't allow yet). The fix
 * for that is always a migration plus a client build — so the moment a new
 * build starts is exactly when a retry stands a chance. Once per build, never
 * on plain relaunches: a row that fails again is parked again by the flush.
 * Returns the number of rows restored (0 when the build is unchanged or the
 * dead letter is empty).
 */
export async function restoreDeadLetterOnNewBuild(buildId: string): Promise<number> {
    if (!buildId) return 0;
    // restoreDeadLetter is a read-modify-write on the queue; never overlap a
    // flush (it would resurrect rows the flush just dequeued). Callers run
    // this BEFORE startAutoSync; this guard covers a flush kicked elsewhere.
    if (syncInProgress) return 0;
    let seen: string | null = null;
    try {
        seen = await AsyncStorage.getItem(DEAD_LETTER_BUILD_KEY);
    } catch {
        return 0;
    }
    if (seen === buildId) return 0;
    await AsyncStorage.setItem(DEAD_LETTER_BUILD_KEY, buildId);
    return restoreDeadLetter();
}

/** Drop the dead letter. Destructive — only for an explicit user action. */
export async function clearDeadLetter(): Promise<void> {
    // Count what is about to go (analytics): the read is dispatched before the
    // remove and native AsyncStorage keeps that order, so it is never awaited here.
    const before = getDeadLetter();
    await AsyncStorage.removeItem(DEAD_LETTER_KEY);
    emitOfflineQueueChanged();
    void before.then((parked) => {
        if (parked.length <= 0) return;
        sendQueueEvent('offline_queue_discarded', {
            reason: 'user_cleared_dead_letter',
            pending_band: '0',
            parked_band: countBand(parked.length),
            read_ok: true,
        });
    }).catch(() => {});
}

/**
 * Drop one parked row by localId. Destructive — only for an explicit user
 * action (the Needs attention list's per-row Remove). Returns true when a
 * row was actually removed.
 */
export async function removeParked(localId: string): Promise<boolean> {
    if (!localId) return false;
    const parked = await getDeadLetter();
    const next = parked.filter(t => t.localId !== localId);
    if (next.length === parked.length) return false;
    if (next.length === 0) {
        await AsyncStorage.removeItem(DEAD_LETTER_KEY);
    } else {
        await AsyncStorage.setItem(DEAD_LETTER_KEY, JSON.stringify(next));
    }
    emitOfflineQueueChanged();
    for (const removed of parked) {
        if (removed.localId !== localId) continue;
        noteResolved(removed, 'removed_by_user', 'user', { attempts: removed.attempts ?? 0, resN: nextResN(removed) });
    }
    return true;
}

// ─── Retry Policy ────────────────────────────────────────────────────────────

/**
 * True when the row itself is what the server rejected, so an identical replay
 * is rejected identically — retrying is pure waste and the row should be parked
 * on the first failure rather than after MAX_FLUSH_ATTEMPTS.
 *
 * Deliberately narrow. Only SQLSTATE classes that are deterministic given the
 * same payload count:
 *   22xxx  data exception          (numeric overflow, bad datetime, …)
 *   23xxx  integrity violation     (CHECK, NOT NULL, FK, unique)
 *   42703 / 42P01 / 42883          undefined column / table / function
 *
 * Everything else — network errors, 5xx, timeouts, expired JWTs (PGRST301),
 * and RLS denials (42501, which a session refresh can clear) — is treated as
 * transient and still gets the full attempt budget. When in doubt we retry:
 * parking a row that would have succeeded is worse than a few wasted attempts.
 */
export function isPermanentFailure(error: unknown): boolean {
    const code = String((error as { code?: unknown } | null)?.code ?? '');
    if (!code) return false;
    if (code === '42703' || code === '42P01' || code === '42883') return true;
    return /^(22|23)\d{3}$/.test(code);
}

/** Backoff for the next attempt: 30s, 1m, 2m, 4m … capped at 30m. */
export function nextRetryDelayMs(attempts: number): number {
    const exponent = Math.max(0, attempts - 1);
    return Math.min(BASE_BACKOFF_MS * 2 ** exponent, MAX_BACKOFF_MS);
}

/**
 * Whether a row has waited out its backoff. Fresh rows are always due, so the
 * common case (log offline, reconnect, sync) is untouched by any of this.
 */
export function isDueForRetry(txn: OfflineTransaction, now: number): boolean {
    const attempts = txn.attempts ?? 0;
    if (attempts <= 0 || !txn.lastAttemptAt) return true;
    const last = Date.parse(txn.lastAttemptAt);
    if (!Number.isFinite(last)) return true;
    return now - last >= nextRetryDelayMs(attempts);
}

/** Persist that a queued bank row's balance RPC has run (see `settled`). */
async function markSettled(localId: string, guard?: WriteGuard): Promise<void> {
    await withQueueLock(async () => {
        const queue = await getQueue();
        const next = queue.map(t => (t.localId === localId ? { ...t, settled: true } : t));
        assertOwner(guard);
        await AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(next));
    });
}

/**
 * A live save moved this queued row's balance itself (wallet debit or account
 * RPC). Persist that BEFORE the row leaves the queue, so a replay after a
 * crash or a failed dequeue (the flush's 23505 dedup path) never moves the
 * balance a second time: card rows become `settled`, wallet rows skip the
 * wallet adjust. Never throws; a failed write leaves the row as it was.
 */
export async function markBalanceApplied(localId: string): Promise<void> {
    try {
        await withQueueLock(async () => {
            const queue = await getQueue();
            const next = queue.map(t => (t.localId !== localId ? t
                : t.bank_account_id ? { ...t, settled: true } : { ...t, skipWalletAdjust: true }));
            await AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(next));
        });
    } catch {
        // best effort: the dedup path's conservative behaviour still applies
    }
}

/** Persist an attempt against a still-retryable row. */
async function markAccessBlocked(localId: string, guard?: WriteGuard): Promise<void> {
    await withQueueLock(async () => {
        const queue = await getQueue();
        const next = queue.map(t => (t.localId === localId ? { ...t, access_blocked_at: new Date().toISOString() } : t));
        assertOwner(guard);
        await AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(next));
    });
}

/** Rows kept on this device because the server asked for access (pilot), for one account. */
export async function countAccessBlocked(userId: string): Promise<number> {
    try {
        const queue = await getQueue();
        return queue.filter(t => t.user_id === userId && !!t.access_blocked_at).length;
    } catch {
        return 0;
    }
}

/**
 * Free weekly expenses (D26) already spoken for by rows waiting in the PERSISTED queue for one account: tagged
 * `allowance_save`, whether still on their way or kept because the week was used up. The server has not counted them yet
 * but will when it takes them, so the free count the gate and the quiet line use is the server's number minus this.
 * Read from storage, so a restart (even offline) knows. A row whose own live save is still running in this process is
 * left out: that save counts it itself once the server has it, and the hold's release asks for a recount if it stays.
 */
export async function countQueuedAllowanceUses(userId: string): Promise<number> {
    try {
        const queue = await getQueue();
        return queue.filter(t => t.user_id === userId && t.allowance_save === true && !liveSaves.has(t.localId)).length;
    } catch {
        return 0;
    }
}

async function recordAttempt(
    localId: string,
    attempts: number,
    message: string,
    guard?: WriteGuard,
): Promise<void> {
    await withQueueLock(async () => {
        const queue = await getQueue();
        const next = queue.map(t =>
            t.localId === localId
                ? { ...t, attempts, lastAttemptAt: new Date().toISOString(), lastError: message }
                : t,
        );
        assertOwner(guard);
        await AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(next));
    });
}

/**
 * The currency a bank account holds its balance in (bank_accounts.currency): the scale of
 * its balance_minor. ok:false when it cannot be read (error, thrown, or no such row), so
 * the caller never settles at a guessed scale. A readable account with no currency is
 * ok with null, which toAccountMinor scales x100 like every call site always did.
 */
async function readAccountCurrency(
    supabase: any,
    accountId: string,
): Promise<{ ok: true; currency: string | null } | { ok: false; message: string }> {
    const unreadable = (detail: string) => ({ ok: false as const, message: `Could not read the account currency (${detail})` });
    try {
        const { data, error } = await supabase
            .from('bank_accounts')
            .select('currency')
            .eq('id', accountId)
            .maybeSingle();
        if (error) return unreadable(error.message ?? 'read failed');
        if (!data) return unreadable('account not found');
        return { ok: true, currency: typeof data.currency === 'string' && data.currency.trim() ? data.currency : null };
    } catch (err) {
        return unreadable(err instanceof Error ? err.message : String(err));
    }
}

/**
 * Move a queued row's amount on its bank account, mirroring what the live save
 * path does right after the insert: expenses debit via
 * apply_transaction_to_account, income credits via add_income_to_account.
 * Transfers move nothing (both legs are handled by the app). Returns the RPC
 * error so the caller can keep the row queued (the insert is already on the
 * server; the retry lands on the 23505 dedup path and settles then). Marks the
 * row `settled` on success so no later pass moves the account again.
 */
async function settleBankAccount(
    supabase: any,
    txn: OfflineTransaction,
    type: 'income' | 'expense' | 'transfer',
    where: string,
    guard?: WriteGuard,
): Promise<{ code?: string; message: string } | null> {
    if (!txn.bank_account_id || type === 'transfer' || txn.settled) return null;
    const major = Math.abs(Number(txn.amount));
    if (!(major > 0)) return null;
    // The scale is the ACCOUNT's currency. A row queued before `account_currency` existed has
    // none, and must not be settled at a guessed x100 (an OMR account would drift by 10x for
    // good): ask the account. If that read fails the row stays queued and is retried (no
    // balance moves); the insert is already on the server and the retry lands on the dedup path.
    let accountCurrency = txn.account_currency;
    if (!accountCurrency) {
        const found = await readAccountCurrency(supabase, txn.bank_account_id);
        if (!found.ok) {
            console.warn(`[OfflineQueue] account currency unreadable (${where}):`, txn.localId, found.message);
            return { message: found.message };
        }
        accountCurrency = found.currency;
    }
    const amountMinor = toAccountMinor(major, accountCurrency);
    if (!(amountMinor > 0)) return null;
    const rpc = type === 'expense' ? 'apply_transaction_to_account' : 'add_income_to_account';
    let error: { code?: string; message?: string } | null = null;
    try {
        ({ error } = await supabase.rpc(rpc, {
            p_account_id: txn.bank_account_id,
            p_amount_minor: amountMinor,
        }));
    } catch (err) {
        error = { message: err instanceof Error ? err.message : String(err) };
    }
    if (error) {
        console.warn(`[OfflineQueue] ${rpc} failed (${where}):`, txn.localId, error.message);
        return { code: error.code, message: error.message ?? `${rpc} failed` };
    }
    await markSettled(txn.localId, guard);
    return null;
}

// ─── Sync Engine ─────────────────────────────────────────────────────────────

type SyncCallback = (synced: number, failed: number) => void;

export type FlushQueueResult = OfflineSyncResult;

/**
 * Flush queued offline transactions to Supabase.
 *
 * Returns { synced, failed, parked }. Failed rows stay queued for another go
 * and are never counted as synced. Parked rows have left the queue for the
 * dead letter — either the server rejected the payload itself (retrying can
 * only be rejected again) or they exhausted MAX_FLUSH_ATTEMPTS.
 *
 * Rows still inside their backoff window are skipped silently: not synced, not
 * failed, still pending. Pass `{ ignoreBackoff: true }` for a user-initiated
 * retry — an explicit tap should try immediately, not sit out the wait.
 */
export async function flushQueue(
    supabase: any,
    onComplete?: SyncCallback,
    opts?: { ignoreBackoff?: boolean; trigger?: FlushTrigger; retryAccessBlocked?: boolean },
): Promise<FlushQueueResult> {
    // Sign-out fence (see beginSignOut): every write below re-checks this.
    const startGeneration = authGeneration;
    const owns: WriteGuard = () => authGeneration === startGeneration;
    const queue = await getQueue();
    if (queue.length === 0) {
        emitOfflineSyncStatus({ phase: 'idle' });
        return { synced: 0, failed: 0, parked: 0 };
    }

    let synced = 0;
    let failed = 0;
    let parked = 0;
    // Free weekly expenses (D26) this flush took off the queue because the server has them (lib/access/allowanceQueueEvents).
    let allowanceInserted = 0;
    let allowanceAlreadyThere = 0;
    const now = Date.now();
    const trigger: FlushTrigger = opts?.trigger ?? 'unknown';

    emitOfflineSyncStatus({ phase: 'syncing', pending: queue.length });

    // Validate that queued transactions belong to the current authenticated user
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
        console.warn('[OfflineQueue] No authenticated user — skipping sync.');
        // Preserve queue — do not count as failed sync of user data
        emitOfflineSyncStatus({ phase: 'idle' });
        return { synced: 0, failed: 0, parked: 0 };
    }
    let fenced = false;

    /** Shared by the rejected-insert and thrown-error paths. */
    const handleFailure = async (
        txn: OfflineTransaction,
        message: string,
        permanent: boolean,
        /** The rejection itself: only its closed error_code is ever sent. */
        error?: unknown,
    ): Promise<void> => {
        const attempts = (txn.attempts ?? 0) + 1;
        // The parked row keeps its resolution count, so a restore + sync is the next one.
        const resN = nextResN(txn);
        const parkable = txn.analytics ? { ...txn, analytics: { ...txn.analytics, res_n: resN } } : txn;
        if (permanent) {
            await park(parkable, message, { silent: true, guard: owns });
            parked++;
            noteResolved(txn, 'parked', trigger, { attempts, resN, parkReason: 'rejected_permanent', error });
            console.warn(
                '[OfflineQueue] Server rejected the row itself — parked, not retrying:',
                txn.localId, message,
            );
            return;
        }
        if (attempts >= MAX_FLUSH_ATTEMPTS) {
            await park(parkable, `Gave up after ${attempts} attempts: ${message}`, { silent: true, guard: owns });
            parked++;
            noteResolved(txn, 'parked', trigger, { attempts, resN, parkReason: 'max_attempts', error });
            console.warn(
                `[OfflineQueue] Parked after ${attempts} failed attempts:`,
                txn.localId, message,
            );
            return;
        }
        await recordAttempt(txn.localId, attempts, message, owns);
        failed++;
    };

    // Rows queued before enqueue captured currency_code take the current wallet
    // currency: resolved at most once per flush, and only when one needs it.
    const needsWalletCurrency = queue.some(
        (t) => t.user_id === user.id && !normalizeCurrencyCode(t.currency_code),
    );
    const walletCurrency = needsWalletCurrency ? await resolveWalletCurrency(supabase, user.id) : null;

    for (const txn of queue) {
        // Signed out (or signing out) since this flush began: stop before
        // touching the server or storage for the previous account.
        if (!owns()) {
            fenced = true;
            break;
        }
        // Skip transactions that don't belong to the current user (e.g. account switch while offline).
        // Leave them queued for the correct user — not a sync failure for this session.
        if (txn.user_id !== user.id) {
            console.warn('[OfflineQueue] Skipping transaction for different user:', txn.localId);
            continue;
        }

        // Its own live save is still running in this process (see liveSaves).
        // Not a failure and not synced: the row is simply not the flush's yet.
        if (liveSaves.has(txn.localId)) {
            continue;
        }

        // Still cooling off from an earlier failure. Not a failure of this
        // flush — the row stays pending and is retried once the wait expires.
        if (!opts?.ignoreBackoff && !isDueForRetry(txn, now)) {
            continue;
        }

        // Waiting for access (pilot): kept, not retried, until access returns.
        if (txn.access_blocked_at && !opts?.retryAccessBlocked) {
            continue;
        }

        try {
            const derivedType: 'income' | 'expense' | 'transfer' = txn.type
                ?? (Number(txn.amount) < 0 ? 'expense' : 'income');

            const insertPayload: Record<string, unknown> = {
                user_id: txn.user_id,
                amount: txn.amount,
                merchant: txn.merchant,
                category: txn.category,
                created_at: txn.created_at,
                type: derivedType,
                // Idempotency key derived from the client-minted localId (which
                // exists "so we can deduplicate" but was never sent). Every one
                // of the up-to-MAX_FLUSH_ATTEMPTS retries below sends the SAME
                // key, so the (user_id, external_id) unique index turns a retry
                // after a lost response into a 23505 instead of a second row.
                external_id: txnExternalIdForLocalId(txn.localId),
            };
            if (txn.bank_account_id) insertPayload.bank_account_id = txn.bank_account_id;
            if (txn.description) insertPayload.description = txn.description;
            if (txn.source) insertPayload.source = txn.source;
            const currency = normalizeCurrencyCode(txn.currency_code) ?? walletCurrency;
            if (currency) insertPayload.currency_code = currency;

            let { error } = await supabase.from('transactions').insert(insertPayload);

            // Seven-day access pilot: work admitted while entitled completes
            // once (D4); anything else is kept on the device, not lost.
            if (error && isAccessRequiredError(error)) {
                if (txn.access_admission_id) {
                    const reg = await registerAdmittedWrites(supabase, txn.access_admission_id, [insertPayload.external_id as string]);
                    if (reg.admitted.includes(insertPayload.external_id as string)) {
                        ({ error } = await supabase.from('transactions').insert(insertPayload));
                    }
                }
                if (error && isAccessRequiredError(error)) {
                    await markAccessBlocked(txn.localId, owns);
                    continue;
                }
            }

            if (error && isDuplicateTxnInsertError(error, { sentExternalId: true })) {
                // The row is ALREADY on the server: a PRIOR attempt of this same
                // queued txn inserted it and we never saw the response (timeout,
                // app kill, dropped connection). Dequeue it exactly like a fresh
                // success — it is synced.
                //
                // Wallet adjust on this path (review F1): the insert alone
                // never moves the VISIBLE wallet — trg_on_transaction_insert
                // only touches the dead current_account_balance column; the
                // real wallet moves via adjust_wallet_balance, a SEPARATE
                // client call. On a 23505 we cannot know whether the prior
                // attempt got that far. The lost-response window (a whole
                // network round trip, before the RPC) dwarfs the died-after-
                // RPC-before-dequeue window (an AsyncStorage write), so running
                // the adjust is correct in the dominant case — and when wrong
                // it UNDERSTATES cash (conservative) instead of silently
                // overstating safe-to-spend. The round-up sweep stays skipped
                // (money not swept beats money swept twice). The staged
                // log_manual_transaction RPC (migrations/20260823120000) makes
                // insert+adjust atomic and retires this ambiguity for good.
                if (!txn.bank_account_id && !txn.skipWalletAdjust) {
                    const { error: walletError } = await supabase.rpc('adjust_wallet_balance', {
                        p_user_id: txn.user_id,
                        p_delta: Number(txn.amount),
                    });
                    if (walletError) {
                        console.warn('[OfflineQueue] Wallet debit failed on dedup path:', txn.localId, walletError.message);
                    }
                } else if (txn.bank_account_id && !txn.skipWalletAdjust) {
                    // Card rows: `settled` says whether a prior pass already
                    // moved the account, so this cannot double-debit/credit.
                    const settleError = await settleBankAccount(supabase, txn, derivedType, 'dedup path', owns);
                    if (settleError) {
                        await handleFailure(txn, settleError.message, isPermanentFailure(settleError), settleError);
                        continue;
                    }
                }
                //
                // Must be checked before handleFailure: isPermanentFailure()
                // classifies every 23xxx as permanent, so a bare 23505 would
                // otherwise park a row that in fact synced.
                await dequeue(txn.localId, { silent: true, guard: owns });
                synced++;
                advanceBillAfterSync(txn, derivedType);
                if (txn.allowance_save) allowanceAlreadyThere++;
                noteResolved(txn, 'already_on_server', trigger, { attempts: txn.attempts ?? 0, resN: nextResN(txn) });
            } else if (error) {
                await handleFailure(txn, error.message, isPermanentFailure(error), error);
            } else {
                // Wallet-funded rows (no bank account) must debit/credit the
                // manual wallet balance: the insert alone never moves it. Atomic
                // delta by the signed amount (expense is negative → lowers the
                // wallet).
                if (!txn.bank_account_id && !txn.skipWalletAdjust) {
                    const { error: walletError } = await supabase.rpc('adjust_wallet_balance', {
                        p_user_id: txn.user_id,
                        p_delta: Number(txn.amount),
                    });
                    if (walletError) {
                        console.warn('[OfflineQueue] Wallet debit failed for:', txn.localId, walletError.message);
                    }
                } else if (txn.bank_account_id && !txn.skipWalletAdjust) {
                    // Card / account rows: the insert alone never moves
                    // bank_accounts.balance_minor either — the live save path
                    // (TransactionBottomSheet, scanner) follows the insert with
                    // the account RPC, so the flush must too. On failure the
                    // row stays queued: the next attempt hits 23505 (row is on
                    // the server) and settles on the dedup path above.
                    const settleError = await settleBankAccount(supabase, txn, derivedType, 'flush', owns);
                    if (settleError) {
                        await handleFailure(txn, settleError.message, isPermanentFailure(settleError), settleError);
                        continue;
                    }
                }
                await dequeue(txn.localId, { silent: true, guard: owns });
                synced++;
                advanceBillAfterSync(txn, derivedType);
                if (txn.allowance_save) allowanceInserted++;
                noteResolved(txn, 'synced', trigger, { attempts: txn.attempts ?? 0, resN: nextResN(txn) });
            }
        } catch (err) {
            if (err instanceof FlushFenced) {
                fenced = true;
                break;
            }
            // A thrown error is transport-level (fetch failure, timeout), never
            // a verdict on the payload — always transient.
            const message = err instanceof Error ? err.message : String(err);
            console.warn('[OfflineQueue] Sync error for:', txn.localId, err);
            try {
                await handleFailure(txn, message, false, err);
            } catch (failureErr) {
                if (failureErr instanceof FlushFenced) {
                    fenced = true;
                    break;
                }
                throw failureErr;
            }
        }
    }

    if (fenced) {
        // The account this flush ran for is signing out: report what happened
        // so far, but refresh nothing for whoever comes next.
        emitOfflineSyncStatus({ phase: 'idle' });
        return { synced, failed, parked };
    }

    // Tell the access provider which free expenses (D26) the server took, before the queue-changed event below makes it
    // count what is left: once per flush, and a row is only ever reported by the flush that took it off the queue.
    reportAllowanceFlush({ userId: user.id, inserted: allowanceInserted, alreadyThere: allowanceAlreadyThere });
    const result: FlushQueueResult = { synced, failed, parked };
    emitOfflineSyncStatus(syncStatusFromResult(result));
    // Pending count may have changed via dequeue or park; ensure listeners refresh.
    emitOfflineQueueChanged();
    if (synced > 0) {
        emitDashboardInvalidate('offline-sync');
    }
    onComplete?.(synced, failed);
    return result;
}

// ─── Auto-Sync Listener ─────────────────────────────────────────────────────

let unsubscribeNetInfo: (() => void) | null = null;

export type AutoSyncCallback =
    | ((synced: number) => void)
    | ((synced: number, failed: number) => void)
    | ((result: FlushQueueResult) => void);

function invokeAutoSyncCallback(
    cb: AutoSyncCallback | undefined,
    result: FlushQueueResult,
): void {
    if (!cb) return;
    // Extra args are ignored by legacy (synced) => void callbacks.
    (cb as (synced: number, failed: number) => void)(result.synced, result.failed);
}

/**
 * Start listening for connectivity changes and auto-sync when online.
 * Call this once at app startup (e.g. in _layout.tsx).
 *
 * Callback is backward-compatible:
 *   - (synced: number) => void
 *   - (synced: number, failed: number) => void
 */
export function startAutoSync(
    supabase: any,
    onSynced?: AutoSyncCallback,
): () => void {
    // Avoid double-subscribing
    if (unsubscribeNetInfo) unsubscribeNetInfo();

    unsubscribeNetInfo = NetInfo.addEventListener(async (state: NetInfoState) => {
        const isOnline = !!(state.isConnected && state.isInternetReachable !== false);

        if (isOnline && !syncInProgress) {
            syncInProgress = true;
            try {
                const result = await flushQueue(supabase, undefined, { trigger: 'netinfo' });
                if (result.synced > 0 || result.failed > 0) {
                    invokeAutoSyncCallback(onSynced, result);
                }
            } finally {
                syncInProgress = false;
            }
        }
    });

    return () => {
        if (unsubscribeNetInfo) {
            unsubscribeNetInfo();
            unsubscribeNetInfo = null;
        }
    };
}

/**
 * Manually flush the queue (e.g. banner retry). Shares syncInProgress lock
 * with auto-sync so we never double-flush.
 */
export type FlushQueueSafeResult = FlushQueueResult & {
    /** False when an existing auto/manual flush already owns the sync lock. */
    started: boolean;
};

export async function flushQueueSafe(
    supabase: any,
    onComplete?: SyncCallback,
    /** `trigger` (analytics only) names who asked for this flush. */
    opts?: { ignoreBackoff?: boolean; trigger?: FlushTrigger; retryAccessBlocked?: boolean },
): Promise<FlushQueueSafeResult> {
    if (syncInProgress) return { synced: 0, failed: 0, parked: 0, started: false };
    syncInProgress = true;
    try {
        const result = await flushQueue(supabase, onComplete, opts);
        return { ...result, started: true };
    } finally {
        syncInProgress = false;
    }
}

// ─── Dashboard Cache ─────────────────────────────────────────────────────────
// Lives in lib/dashboardCache.ts (light, so AuthContext can clear it on sign-out);
// re-exported here so existing imports keep working. The cache is per OWNER:
// getCachedDashboardData(userId) only ever returns that user's own snapshot.
export { cacheDashboardData, clearDashboardCache, getCachedDashboardData } from './dashboardCache';
