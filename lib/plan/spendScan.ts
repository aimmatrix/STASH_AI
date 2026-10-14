/**
 * lib/plan/spendScan.ts
 *
 * The onboarding spend step's screenshot scan: "What did you spend today?"
 * read from the student's banking-app screenshots. A thin layer over
 * lib/scanTransactions that
 *   - never opens a paywall: every failure is a code the screen maps to
 *     "Type it instead" copy;
 *   - never keeps images: picker copies in the cache directory are deleted
 *     after the scan, whether it worked or not;
 *   - returns only yesterday's and today's expenses for review. A row the
 *     model could not date is parsed as today and shown like any other: the
 *     student confirms every row, and the server kept the scan for it.
 *
 * Order matters for the free scan (per auth user id): the anonymous session is
 * minted by prepareSpendScan BEFORE the picker opens, so a student never picks
 * screenshots only to hit a session failure.
 *
 * This is a guest PREVIEW: the anonymous session gets 1 scan, and the account
 * the student creates next gets 3 in total. prepareSpendScan also asks the
 * server for a hand-off token (lib/scanAllowance beginScanHandoff, best-effort,
 * fire and forget) so a preview scan already used is counted on that account
 * instead of being forgotten; nothing here promises a fresh set of scans.
 */

import { StatementScanError } from '../../components/onboarding/plan/types';
import type { ScannedTransaction } from '../scanParsing';
import {
    deletePickerCacheCopies,
    pickTransactionScreenshotsWithStatus,
    scanTransactionScreenshots,
    type PickedScreenshot,
} from '../scanTransactions';
import { beginScanHandoff } from '../scanAllowance';
import { supabase } from '../supabase';
import { spendRowsForReview } from './planSpend';
import { ensureScanSession } from './statementScan';

/** Mint (or reuse) the session the scan needs. false when that fails. Call BEFORE the picker. */
export async function prepareSpendScan(): Promise<boolean> {
    try {
        await ensureScanSession();
        // Best-effort and never awaited: the picker must not wait on it. The
        // token is stored by the call itself, so nothing is lost by not waiting.
        void Promise.resolve().then(() => beginScanHandoff()).catch(() => {});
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
        // A screenshot that can't be read or is over the size ceiling.
        return { kind: 'error', code: 'unreadable' };
    }
}

export type SpendScanResult =
    /** spendRowsForReview(all rows, today); never empty. */
    | { kind: 'rows'; rows: ScannedTransaction[] }
    /** consumed = the server returned at least one row of any kind, so it kept the free scan. */
    | { kind: 'empty'; consumed: boolean }
    | { kind: 'error'; code: 'pro_required' | 'busy' | 'auth' | 'unreadable' };

/** gemini_v2 sentinels (and the plan flow's own auth error) → the spend step's four failure codes. */
export function mapScanError(err: unknown): 'pro_required' | 'busy' | 'auth' | 'unreadable' {
    if (err instanceof StatementScanError && err.code === 'auth') return 'auth';
    const raw = typeof err === 'string' ? err
        : err && typeof err === 'object' ? (err as { message?: unknown }).message : undefined;
    const msg = typeof raw === 'string' ? raw : '';
    if (msg === 'PRO_REQUIRED') return 'pro_required';
    // 409 free_scan_pending: another scan still holds the preview slot.
    if (msg === 'RATE_LIMIT' || msg === 'SERVICE_UNAVAILABLE' || msg === 'free_scan_pending' || msg === 'scan_in_progress' || msg.includes('429')) return 'busy';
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

/** Scan, keep yesterday's and today's expenses, then delete the picked files. Never throws. */
export async function scanSpendScreenshots(
    images: PickedScreenshot[],
    currencyCode: string,
    today: string,
): Promise<SpendScanResult> {
    try {
        const userId = await sessionUserId();
        if (!userId) return { kind: 'error', code: 'auth' };
        const all = await scanTransactionScreenshots(userId, images, currencyCode);
        const rows = spendRowsForReview(all, today);
        if (rows.length) return { kind: 'rows', rows };
        return { kind: 'empty', consumed: all.length > 0 };
    } catch (err) {
        return { kind: 'error', code: mapScanError(err) };
    } finally {
        await deletePickerCacheCopies(images.map(img => img?.uri));
    }
}
