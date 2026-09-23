// lib/scanTransactions.ts
//
// IO layer for the end-of-day screenshot scanner: pick screenshots from the
// photo library, send them to gemini-proxy's `scan_transactions` vision action,
// and batch-apply the reviewed rows the same way TransactionBottomSheet logs a
// single expense (transactions insert + apply_transaction_to_account RPC for
// card/account spends, manual wallet balance update otherwise).
//
// Screenshots are sent inline to the AI and never uploaded to storage.

import * as FileSystem from 'expo-file-system/legacy';
import { roundMoney } from '../constants/Currencies';
import { Analytics, markActivatedOnce } from './analytics';
import { bumpLoggingStreak } from './loggingStreak';
import { claimReferrerRewardOnce } from './referral';
import { buildKey, invalidate } from './cache/persistentCache';
import { invokeGeminiProxy } from './gemini_v2';
import { enqueue, flushQueueSafe, isPermanentFailure, type OfflineTransaction } from './offlineQueue';
import { flagDuplicates, parseScanResult, duplicateFetchSinceISO, type ScanDirection, type ScannedTransaction } from './scanParsing';
import { advanceSubscriptionIfMatch } from './subscriptionBilling';
import { maybeSweepRoundupBatch } from './roundupSweep';
import { supabase } from './supabase';
import { STATEMENT_SCAN_SOURCE } from './transactionSource';
import { isDuplicateTxnInsertError, mintTxnExternalId, txnExternalIdForLocalId } from './txnIdempotency';
import { currencyCodeField, knownWalletCurrency, resolveWalletCurrency } from './walletCurrency';
import { getManualWalletBalance } from './wallet';

export const MAX_SCAN_SCREENSHOTS = 6;
// gemini-proxy rejects images over ~5MB binary (7M base64 chars).
const MAX_IMAGE_B64_CHARS = 7_000_000;

export interface PickedScreenshot {
    uri: string;
    base64: string;
    mimeType: string;
}

// expo-image-picker is a native module — load lazily so a dev client that
// hasn't been rebuilt since install degrades gracefully (same guard as
// lib/chatAttachments.ts / AvatarPicker).
type ImagePickerModule = typeof import('expo-image-picker');
function loadImagePicker(): ImagePickerModule | null {
    try {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        return require('expo-image-picker') as ImagePickerModule;
    } catch {
        return null;
    }
}

async function readBase64(uri: string): Promise<string> {
    return FileSystem.readAsStringAsync(uri, { encoding: FileSystem.EncodingType.Base64 });
}

/**
 * Best-effort delete of the copies the image picker made in the app's cache
 * directory. Anything outside it (a camera-roll original, a document) is never
 * touched. Never throws: the OS clears the cache directory eventually.
 */
export async function deletePickerCacheCopies(uris: readonly (string | null | undefined)[]): Promise<void> {
    const cacheDir = FileSystem.cacheDirectory;
    if (!cacheDir) return;
    await Promise.all(uris.map(async (uri) => {
        if (typeof uri !== 'string' || !uri.startsWith(cacheDir)) return;
        try {
            await FileSystem.deleteAsync(uri, { idempotent: true });
        } catch {
            /* best-effort */
        }
    }));
}

export type PickScreenshotsStatus =
    | { status: 'picked'; images: PickedScreenshot[] }
    | { status: 'cancelled' }
    | { status: 'unavailable' };

/**
 * Multi-select screenshots from the photo library, saying why nothing came
 * back. No requestMediaLibraryPermissionsAsync call: the system photo picker
 * (PHPicker on iOS 11+, the Android photo picker) runs out of process and
 * needs no library permission, so there is no Photos prompt. A missing native
 * module is 'unavailable'. Still throws when an image can't be read or is too
 * large; by then the picker has copied every selection into the cache
 * directory and no caller will ever see those uris, so the copies are deleted
 * before the throw. The same goes for any selection past the limit.
 */
export async function pickTransactionScreenshotsWithStatus(): Promise<PickScreenshotsStatus> {
    const ImagePicker = loadImagePicker();
    if (!ImagePicker) return { status: 'unavailable' };

    const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        quality: 0.6,
        base64: true,
        allowsMultipleSelection: true,
        selectionLimit: MAX_SCAN_SCREENSHOTS,
    });
    if (result.canceled || !result.assets?.length) return { status: 'cancelled' };

    const assets = result.assets;
    const picked: PickedScreenshot[] = [];
    try {
        for (const asset of assets.slice(0, MAX_SCAN_SCREENSHOTS)) {
            const base64 = asset.base64 ?? await readBase64(asset.uri);
            if (!base64) throw new Error('Could not read a selected screenshot.');
            if (base64.length > MAX_IMAGE_B64_CHARS) {
                throw new Error('One of the screenshots is too large (max ~5MB each).');
            }
            picked.push({
                uri: asset.uri,
                base64,
                mimeType: asset.mimeType ?? 'image/jpeg',
            });
        }
    } catch (err) {
        await deletePickerCacheCopies(assets.map((a) => a.uri));
        throw err;
    }
    if (assets.length > MAX_SCAN_SCREENSHOTS) {
        await deletePickerCacheCopies(assets.slice(MAX_SCAN_SCREENSHOTS).map((a) => a.uri));
    }
    return { status: 'picked', images: picked };
}

/**
 * Multi-select screenshots from the photo library. Returns [] when cancelled
 * or the picker is unavailable; throws when an image can't be read or is too
 * large.
 */
export async function pickTransactionScreenshots(): Promise<PickedScreenshot[]> {
    const res = await pickTransactionScreenshotsWithStatus();
    return res.status === 'picked' ? res.images : [];
}

/**
 * Read frames taken by the in-app camera (components/StashCamera.tsx) into the
 * base64 shape scanTransactionScreenshots wants. Same size ceiling as the
 * picker path — gemini-proxy applies it either way.
 */
export async function readCapturedScreenshots(
    shots: { uri: string }[],
): Promise<PickedScreenshot[]> {
    const picked: PickedScreenshot[] = [];
    for (const shot of shots.slice(0, MAX_SCAN_SCREENSHOTS)) {
        const base64 = await readBase64(shot.uri);
        if (!base64) throw new Error('Could not read a captured photo.');
        if (base64.length > MAX_IMAGE_B64_CHARS) {
            throw new Error('One of the photos is too large (max ~5MB each).');
        }
        picked.push({ uri: shot.uri, base64, mimeType: 'image/jpeg' });
    }
    return picked;
}

function localTodayISO(): string {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

/** The day after a YYYY-MM-DD, in UTC arithmetic so a DST change never skips one. */
function nextDayISO(iso: string): string {
    const d = new Date(`${iso}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + 1);
    return d.toISOString().slice(0, 10);
}

/**
 * Ids of parsed rows whose date parseScanResult filled in with todayISO
 * because the model gave none it could use (null, malformed, in the future or
 * over a year old). Parsing the same response against the next day moves
 * exactly those rows: a real date from the last year reads the same both
 * times, and which rows survive parsing never depends on the day, so the two
 * lists line up index by index.
 */
function undatedRowIds(raw: string, todayISO: string, rows: readonly ScannedTransaction[]): Set<string> {
    const shifted = parseScanResult(raw, nextDayISO(todayISO));
    const ids = new Set<string>();
    rows.forEach((row, i) => {
        if (shifted[i]?.dateISO !== row.dateISO) ids.add(row.id);
    });
    return ids;
}

export interface ScreenshotScan {
    /** What scanTransactionScreenshots returns. */
    rows: ScannedTransaction[];
    /** Rows the model gave no usable date for; parsing dated them todayISO. */
    undatedIds: ReadonlySet<string>;
}

/**
 * scanTransactionScreenshots, plus which rows carry a date the parser made up.
 * `todayISO` (YYYY-MM-DD) is the day "Today" means to the model and the
 * parser; it defaults to the device's local date at call time. A caller that
 * filters the rows against its own "today" passes it, so both sides agree
 * across midnight.
 */
export async function scanTransactionScreenshotsDetailed(
    userId: string,
    images: PickedScreenshot[],
    currencyCode: string,
    todayISO?: string,
): Promise<ScreenshotScan> {
    const today = todayISO && /^\d{4}-\d{2}-\d{2}$/.test(todayISO) ? todayISO : localTodayISO();
    const raw = await invokeGeminiProxy('scan_transactions', {
        images: images.map((img) => ({ data: img.base64, mimeType: img.mimeType })),
        currencyCode,
        todayISO: today,
    });

    const rows = parseScanResult(raw, today);
    if (rows.length === 0) return { rows, undatedIds: new Set() };
    const undatedIds = undatedRowIds(raw, today, rows);

    // Best-effort duplicate check against recent history — a fetch failure
    // should never block the scan, it just means no history flags.
    try {
        const since = duplicateFetchSinceISO(rows);
        const { data } = await supabase
            .from('transactions')
            .select('merchant, amount, type, created_at')
            .eq('user_id', userId)
            .gte('created_at', since)
            .order('created_at', { ascending: false })
            .limit(200);
        return { rows: flagDuplicates(rows, data ?? []), undatedIds };
    } catch {
        return { rows, undatedIds };
    }
}

/**
 * Send the screenshots through gemini-proxy and return validated rows with
 * duplicate flags against transactions since DUPLICATE_WINDOW_DAYS before the
 * earliest scanned charge (not a fixed lookback — see duplicateFetchSinceISO).
 * Throws gemini_v2 sentinel errors (PRO_REQUIRED / RATE_LIMIT / AUTH_ERROR…)
 * for the screen to map to copy.
 */
export async function scanTransactionScreenshots(
    userId: string,
    images: PickedScreenshot[],
    currencyCode: string,
    todayISO?: string,
): Promise<ScannedTransaction[]> {
    return (await scanTransactionScreenshotsDetailed(userId, images, currencyCode, todayISO)).rows;
}
export interface ApplyRow extends ScannedTransaction {
    /** bank_accounts.id, or null for the manual wallet. */
    bankAccountId: string | null;
}

export interface SavedScanRow {
    merchant: string;
    amount: number;
    direction: ScanDirection;
}

export interface ApplyResult {
    /** Rows persisted on the server during this call. */
    inserted: number;
    /**
     * Rows that never reached the server (device offline, dropped connection,
     * transient server error) — stored on this device in the offline queue
     * (lib/offlineQueue.ts) and inserted by the next flush.
     */
    queued: number;
    /**
     * Rows the server refused outright (CHECK / NOT NULL / FK — a replay is
     * refused identically). Also stored on this device; the queue parks them
     * with the reason rather than retrying, and a new app build gives them one
     * more go. Nothing the user reviewed is dropped.
     */
    rejected: number;
    /** Rows that could not even be stored locally (storage failure). */
    failed: number;
    /** Net amount deducted from the manual wallet (negative = wallet grew). */
    walletDelta: number;
    /** Rows that actually persisted — drives the post-save split-bill offers. */
    savedRows: SavedScanRow[];
    /** Plain-language reason for the first rejection, for the result screen. */
    lastError: string | null;
}

export interface ApplyOptions {
    /**
     * Lowercased merchant names already reconciled in the post-scan subscription
     * flow (added / date-fixed). Their subscriptions were set with the scanned
     * charge as the current period, so the fire-and-forget auto-advance below
     * must skip them or it would push next_billing_date a cycle too far.
     */
    skipAdvanceMerchants?: Set<string>;
    /** Row ids already persisted or queued — only the remainder are written on
     * retry. Keyed by stable row id (NOT position): the row list can be
     * re-filtered between a partial failure and the retry. */
    handledIds?: Set<string>;
    /** Device is offline: skip the network entirely and queue every row. */
    offline?: boolean;
}

interface RowFailure {
    message: string;
    code: string;
}

function describeError(err: unknown): RowFailure {
    const e = err as { message?: unknown; code?: unknown; details?: unknown } | null;
    const message = typeof e?.message === 'string' && e.message
        ? e.message
        : err instanceof Error ? err.message : String(err ?? 'Unknown error');
    const code = typeof e?.code === 'string' ? e.code : '';
    return { message, code };
}

/**
 * Plain-language reason for a server rejection. The raw PostgREST text
 * ("new row for relation … violates check constraint …") stays in the
 * console; users get the category. Transport messages are readable as-is.
 */
export function describeRejection(failure: RowFailure): string {
    switch (failure.code) {
        case '23514': return 'the server did not accept the row format';
        case '23502': return 'a required field was missing';
        case '23503': return 'the account it was assigned to no longer exists';
        case '42501': return 'permission denied';
        default: return failure.message;
    }
}

/**
 * Persist the reviewed rows. Mirrors TransactionBottomSheet per row:
 *   1. insert into transactions (type set explicitly — the balance trigger
 *      keys off `type`, not the sign of amount)
 *   2. rows on a bank account → apply_transaction_to_account (expense) or
 *      add_income_to_account (income) RPC; the insert is rolled back if the
 *      RPC fails
 *   3. wallet rows → one aggregate manual_wallet_balance update at the end
 *
 * A row that fails at any step (server rejection, dropped connection, device
 * offline) is written to the offline queue instead of being dropped — the
 * next flush inserts it with the same source/account/date. Rows written to
 * the queue are added to `handledIds` like inserted ones so a retry from the
 * screen never double-queues.
 */
export async function applyScannedTransactions(
    userId: string,
    rows: ApplyRow[],
    currencySymbol: string,
    currencyCode = 'GBP',
    options: ApplyOptions = {},
): Promise<ApplyResult> {
    const { skipAdvanceMerchants, handledIds, offline } = options;
    let inserted = 0;
    let queued = 0;
    let rejected = 0;
    let failed = 0;
    let walletDelta = 0;
    let lastError: string | null = null;
    const savedRows: SavedScanRow[] = [];
    const advancedRows: { merchant: string; dateISO: string }[] = [];
    // Expense rows that persisted — fed to the round-up sweep below.
    const sweptExpenses: { amount: number; category: string }[] = [];
    // The statement is the user's own money: tag it with the wallet currency.
    // Offline, only a remembered value — no network read to wait on.
    const walletCurrency = offline
        ? knownWalletCurrency(userId)
        : await resolveWalletCurrency(supabase, userId);

    // One idempotency key per row, minted BEFORE the first network attempt and
    // reused by the offline-queue fallback (lib/txnIdempotency.ts contract): if
    // the live insert landed but the response was lost, the flush's insert hits
    // the (user_id, external_id) unique index instead of duplicating the row.
    const queueRow = async (row: ApplyRow, localId: string, failure: RowFailure | null): Promise<void> => {
        const isExpense = row.direction === 'expense';
        const createdAt = new Date(`${row.dateISO}T12:00:00`).toISOString();
        const txn: OfflineTransaction = {
            localId,
            user_id: userId,
            amount: isExpense ? -row.amount : row.amount,
            merchant: row.merchant,
            category: row.category,
            type: row.direction,
            created_at: createdAt,
            queued_at: new Date().toISOString(),
            source: STATEMENT_SCAN_SOURCE,
            ...currencyCodeField(walletCurrency),
            ...(row.bankAccountId ? { bank_account_id: row.bankAccountId } : {}),
            ...(failure ? { lastError: failure.message } : {}),
        };
        const permanent = failure ? isPermanentFailure(failure) : false;
        try {
            await enqueue(txn);
            if (permanent) rejected += 1; else queued += 1;
            handledIds?.add(row.id);
        } catch (e) {
            failed += 1;
            if (__DEV__) console.warn('[scan] could not queue row locally:', e);
        }
        if (failure) {
            if (__DEV__) console.warn('[scan] row not saved:', failure.code, failure.message);
            if (permanent && !lastError) lastError = describeRejection(failure);
        }
    };

    for (const row of rows) {
        if (handledIds?.has(row.id)) continue;
        const localId = mintTxnExternalId();
        if (offline) {
            await queueRow(row, localId, null);
            continue;
        }
        const isExpense = row.direction === 'expense';
        const signedAmount = isExpense ? -row.amount : row.amount;
        // Use midday local time so the row sorts inside the right day
        // regardless of timezone.
        const createdAt = new Date(`${row.dateISO}T12:00:00`).toISOString();
        const accountId = row.bankAccountId;

        let insertedId: string | null = null;
        try {
            const { data: insertedRow, error } = await supabase
                .from('transactions')
                .insert({
                    user_id: userId,
                    amount: signedAmount,
                    merchant: row.merchant,
                    category: row.category,
                    type: row.direction,
                    created_at: createdAt,
                    // Tags the row as a scanned statement line. Balance and points
                    // triggers treat it exactly like a manual row (only
                    // 'statement_import' is skipped); the giveaway "import a
                    // statement" quest counts it (giveaway_quests_sync).
                    source: STATEMENT_SCAN_SOURCE,
                    external_id: txnExternalIdForLocalId(localId),
                    ...currencyCodeField(walletCurrency),
                    ...(accountId ? { bank_account_id: accountId } : {}),
                })
                .select('id')
                .single();
            if (error && isDuplicateTxnInsertError(error, { sentExternalId: true })) {
                // Already on the server from an earlier attempt of this same
                // row. Whether its balance was settled is unknowable here, so
                // hand it to the queue: the flush's dedup path settles it
                // exactly once (`settled` flag) and dequeues.
                await queueRow(row, localId, null);
                continue;
            }
            if (error || !insertedRow) {
                await queueRow(row, localId, describeError(error ?? new Error('Insert returned no row')));
                continue;
            }
            insertedId = insertedRow.id as string;
        } catch (err) {
            // Transport-level (fetch failure, timeout) — never a verdict on the
            // row. The insert MAY have landed: same external_id on the queued
            // copy means the flush cannot duplicate it.
            await queueRow(row, localId, describeError(err));
            continue;
        }

        if (accountId) {
            // Expenses debit the account, income credits it — same two RPCs the
            // transaction editor uses (lib/transactionEdit.ts).
            const rpc = isExpense ? 'apply_transaction_to_account' : 'add_income_to_account';
            let accountFailure: RowFailure | null = null;
            try {
                const { error: accountError } = await supabase.rpc(rpc, {
                    p_account_id: accountId,
                    p_amount_minor: Math.round(row.amount * 100),
                });
                if (accountError) accountFailure = describeError(accountError);
            } catch (err) {
                accountFailure = describeError(err);
            }
            if (accountFailure) {
                // Roll the insert back so activity and the account balance never
                // disagree, then keep the row locally for the next flush. If the
                // rollback itself fails the row is still on the server: the
                // queued copy shares its external_id, so the flush lands on the
                // 23505 dedup path and settles the account there instead.
                try {
                    const { error: rollbackError } = await supabase
                        .from('transactions').delete().eq('id', insertedId).eq('user_id', userId);
                    if (rollbackError && __DEV__) console.warn('[scan] rollback failed:', rollbackError.message);
                } catch (e) {
                    if (__DEV__) console.warn('[scan] rollback failed:', e);
                }
                await queueRow(row, localId, accountFailure);
                continue;
            }
        } else {
            walletDelta += isExpense ? row.amount : -row.amount;
        }

        inserted += 1;
        handledIds?.add(row.id);
        savedRows.push({ merchant: row.merchant, amount: row.amount, direction: row.direction });
        advancedRows.push({ merchant: row.merchant, dateISO: row.dateISO });
        if (isExpense) sweptExpenses.push({ amount: row.amount, category: row.category });
        Analytics.transactionLogged({ category: row.category, amount: row.amount, currency: currencySymbol });
    }

    walletDelta = roundMoney(walletDelta, currencyCode);

    if (walletDelta !== 0) {
        try {
            const current = await getManualWalletBalance(userId);
            const newBalance = current - walletDelta;
            await supabase
                .from('profiles')
                .update({ manual_wallet_balance: newBalance, wallet_balance: newBalance })
                .eq('id', userId);
        } catch (e) {
            if (__DEV__) console.warn('[scan] wallet balance update failed:', e);
        }
    }

    if (inserted > 0) {
        markActivatedOnce('transaction_logged').catch(() => {});
        void bumpLoggingStreak(userId).catch(() => {});
        // Activation moment — redeem any pending referral (growth plan #6).
        void claimReferrerRewardOnce();
        void invalidate(buildKey(userId, 'cashflow'));
        void invalidate(buildKey(userId, 'spending'));
        // Round-up sweep across the whole batch — one transfer for the summed
        // spare change. Runs after the wallet settles above; best-effort.
        void maybeSweepRoundupBatch(userId, sweptExpenses);
        // Nudge next_billing_date forward for any merchant that matches a
        // tracked subscription — fire-and-forget. Skip merchants already handled
        // by the post-scan reconcile flow (they were set to the right cycle).
        for (const { merchant, dateISO } of advancedRows) {
            if (skipAdvanceMerchants?.has(merchant.trim().toLowerCase())) continue;
            advanceSubscriptionIfMatch(userId, merchant, dateISO).catch(() => {});
        }
    }

    if (queued + rejected > 0 && !offline) {
        // Auto-sync only fires on a connectivity change, so a row queued while
        // online would otherwise wait for the next reconnect. Kick a flush now;
        // a permanently rejected row is parked by it with its reason (rather
        // than sitting in the active queue as "pending" until the next
        // reconnect re-parks it anyway).
        void flushQueueSafe(supabase).catch(() => {});
    }

    return { inserted, queued, rejected, failed, walletDelta, savedRows, lastError };
}
