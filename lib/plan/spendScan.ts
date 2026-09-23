/**
 * lib/plan/spendScan.ts
 *
 * The onboarding spend step's screenshot scan: "What did you spend today?"
 * read from the student's banking-app screenshots. A thin layer over
 * lib/scanTransactions that
 *   - never opens a paywall: every failure is a code the screen maps to
 *     "Type it instead" copy;
 *   - never keeps images: picker copies in the cache directory are deleted
 *     after the scan, whether it worked or not (and by the picker itself when
 *     a selection can't be read);
 *   - returns only expenses dated yesterday or today. A row the model could
 *     not date is left out: the parser dates it today, but it could be from
 *     any day.
 *
 * Order matters for the free scan (one per auth user id): the anonymous
 * session is minted by prepareSpendScan BEFORE the picker opens, so a student
 * never picks screenshots only to hit a session failure.
 */

import { StatementScanError } from '../../components/onboarding/plan/types';
import type { ScannedTransaction } from '../scanParsing';
import { refreshScanAllowance } from '../scanAllowance';
import {
    deletePickerCacheCopies,
    pickTransactionScreenshotsWithStatus,
    scanTransactionScreenshotsDetailed,
    type PickedScreenshot,
} from '../scanTransactions';
import { supabase } from '../supabase';
import { spendRowsForReview } from './planSpend';
import { ensureScanSession } from './statementScan';

/** Mint (or reuse) the session the scan needs. false when that fails. Call BEFORE the picker. */
export async function prepareSpendScan(): Promise<boolean> {
    try {
        await ensureScanSession();
        return true;
    } catch {
        return false;
    }
}

export type PickSpendResult =
    | { kind: 'picked'; images: PickedScreenshot[] }
    | { kind: 'cancelled' }
    | { kind: 'unavailable' }
    | { kind: 'error'; code: 'unreadable' };

/** The system photo picker; no library-permission prompt. Never throws. */
export async function pickSpendScreenshots(): Promise<PickSpendResult> {
    try {
        const res = await pickTransactionScreenshotsWithStatus();
        if (res.status === 'picked') {
            return res.images.length ? { kind: 'picked', images: res.images } : { kind: 'cancelled' };
        }
        return res.status === 'unavailable' ? { kind: 'unavailable' } : { kind: 'cancelled' };
    } catch {
        // A screenshot that can't be read or is over the size ceiling. The
        // picker has already deleted its cache copies.
        return { kind: 'error', code: 'unreadable' };
    }
}

export type SpendScanResult =
    /** spendRowsForReview(dated rows, today); never empty. */
    | { kind: 'rows'; rows: ScannedTransaction[] }
    /**
     * consumed = the server kept the free scan: get_free_scan_allowance, read
     * after the scan, says none are left. When that read fails, whether the
     * scan read any rows at all (the server keeps a scan that read usable rows).
     */
    | { kind: 'empty'; consumed: boolean }
    | { kind: 'error'; code: 'pro_required' | 'busy' | 'auth' | 'unreadable' };

/** gemini_v2 sentinels (and the plan flow's own auth error) → the spend step's four failure codes. */
export function mapScanError(err: unknown): 'pro_required' | 'busy' | 'auth' | 'unreadable' {
    if (err instanceof StatementScanError && err.code === 'auth') return 'auth';
    const raw = typeof err === 'string' ? err
        : err && typeof err === 'object' ? (err as { message?: unknown }).message : undefined;
    const msg = typeof raw === 'string' ? raw : '';
    if (msg === 'PRO_REQUIRED') return 'pro_required';
    if (msg === 'RATE_LIMIT' || msg === 'SERVICE_UNAVAILABLE' || msg.includes('429')) return 'busy';
    if (msg === 'AUTH_ERROR') return 'auth';
    return 'unreadable';
}

async function sessionUserId(): Promise<string | null> {
    try {
        const { data } = await supabase.auth.getSession();
        return data.session?.user?.id ?? null;
    } catch {
        return null;
    }
}

/**
 * Did the server keep the free scan? Asked, not guessed: the server refunds a
 * scan whose rows the app would drop, and its reading of a reply can differ
 * from ours at the edges. A cached allowance from before the scan is not an
 * answer, so only a read made now counts; without one, `readRows` is the
 * best guess.
 */
async function serverKeptScan(userId: string, readRows: boolean): Promise<boolean> {
    const askedAt = Date.now();
    try {
        const allowance = await refreshScanAllowance(userId);
        if (allowance && Date.parse(allowance.fetchedAt) >= askedAt) return allowance.remaining <= 0;
    } catch {
        /* refreshScanAllowance never throws; the fallback covers it anyway */
    }
    return readRows;
}

/** Scan, keep yesterday's and today's dated expenses, then delete the picked files. Never throws. */
export async function scanSpendScreenshots(
    images: PickedScreenshot[],
    currencyCode: string,
    today: string,
): Promise<SpendScanResult> {
    try {
        const userId = await sessionUserId();
        if (!userId) return { kind: 'error', code: 'auth' };
        // The same `today` for the model, the parser and the review window, so
        // a scan just after midnight can't read "Today" as a day the window
        // hasn't reached.
        const scan = await scanTransactionScreenshotsDetailed(userId, images, currencyCode, today);
        const dated = scan.rows.filter(row => !scan.undatedIds.has(row.id));
        const rows = spendRowsForReview(dated, today);
        if (rows.length) return { kind: 'rows', rows };
        return { kind: 'empty', consumed: await serverKeptScan(userId, scan.rows.length > 0) };
    } catch (err) {
        return { kind: 'error', code: mapScanError(err) };
    } finally {
        await deletePickerCacheCopies(images.map(img => img?.uri));
    }
}
