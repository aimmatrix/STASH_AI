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
import { roundMoney, toAccountMinor } from '../constants/Currencies';
import { Analytics, markActivatedOnce } from './analytics';
import { safeEmit } from './analyticsPolicy';
import { newLocalId } from './expenseJourney';
import { bumpLoggingStreak } from './loggingStreak';
import { claimReferrerRewardOnce } from './referral';
import { buildKey, invalidate } from './cache/persistentCache';
import { invokeGeminiProxyRaw } from './gemini_v2';
import { enqueue, flushQueueSafe, isPermanentFailure, type OfflineTransaction } from './offlineQueue';
import { registerAdmittedWrites } from './access/admissionWrites';
import { emitDashboardInvalidate } from './offlineEvents';
import { flagDuplicates, parseScanResult, parseScanBalance, scanResponseShape, duplicateFetchSinceISO, SCAN_MAX_ROWS, type ScanBalance, type ScanDirection, type ScannedTransaction } from './scanParsing';
import { advanceSubscriptionIfMatch } from './subscriptionBilling';
import { deletePickerCacheCopies } from './pickerCache';
import { classifyScanGateError, mintScanRequestId, parseFreeScanInfo, type FreeScanInfo } from './scanRequest';
import { supabase } from './supabase';
import { STATEMENT_SCAN_SOURCE } from './transactionSource';
import { TXN_EXTERNAL_ID_PREFIX, isDuplicateTxnInsertError, mintTxnExternalId, txnExternalIdForLocalId } from './txnIdempotency';
import { currencyCodeField, knownWalletCurrency, resolveWalletCurrency } from './walletCurrency';
import { getManualWalletBalance } from './wallet';

export type { ScanBalance };
export {
    SCAN_CONFLICT_ERROR, SCAN_EXPIRED_ERROR, SCAN_PENDING_ERROR, classifyScanGateError, mintScanRequestId, parseFreeScanInfo,
    type FreeScanInfo, type ScanGateFailure,
} from './scanRequest';

export const MAX_SCAN_SCREENSHOTS = 6;
// gemini-proxy rejects images over ~5MB binary (7M base64 chars).
const MAX_IMAGE_B64_CHARS = 7_000_000;

// The read errors the pickers below throw. Exported so the screen can name
// them for analytics (`image_unreadable` / `image_too_large`); the text is
// what the user sees and is unchanged.
export const SCREENSHOT_UNREADABLE_MSG = 'Could not read a selected screenshot.';
export const SCREENSHOT_TOO_LARGE_MSG = 'One of the screenshots is too large (max ~5MB each).';
export const CAPTURED_UNREADABLE_MSG = 'Could not read a captured photo.';
export const CAPTURED_TOO_LARGE_MSG = 'One of the photos is too large (max ~5MB each).';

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

// Lives in lib/pickerCache (the camera needs it without the scan pipeline).
export { deletePickerCacheCopies };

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
 * large.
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
    if (result.canceled || !result.assets?.length) {
        await deletePickerCacheCopies((result.assets ?? []).map((a) => a.uri));
        return { status: 'cancelled' };
    }

    // The picker has already copied every asset into the cache directory.
    // Anything past the limit is never read, so it goes now; on a read
    // failure every copy goes before the error reaches the caller (which
    // never sees these URIs).
    const kept = result.assets.slice(0, MAX_SCAN_SCREENSHOTS);
    await deletePickerCacheCopies(result.assets.slice(MAX_SCAN_SCREENSHOTS).map((a) => a.uri));
    const picked: PickedScreenshot[] = [];
    try {
        for (const asset of kept) {
            const base64 = asset.base64 ?? await readBase64(asset.uri);
            if (!base64) throw new Error(SCREENSHOT_UNREADABLE_MSG);
            if (base64.length > MAX_IMAGE_B64_CHARS) {
                throw new Error(SCREENSHOT_TOO_LARGE_MSG);
            }
            picked.push({
                uri: asset.uri,
                base64,
                mimeType: asset.mimeType ?? 'image/jpeg',
            });
        }
    } catch (err) {
        await deletePickerCacheCopies(kept.map((a) => a.uri));
        throw err;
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
        if (!base64) throw new Error(CAPTURED_UNREADABLE_MSG);
        if (base64.length > MAX_IMAGE_B64_CHARS) {
            throw new Error(CAPTURED_TOO_LARGE_MSG);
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

export interface ScanOutcome {
    rows: ScannedTransaction[];
    /** The balance the screenshot showed, when the model reported one. */
    balance: ScanBalance | null;
    /** The server's free-scan count after this attempt (free accounts, newer servers only). */
    freeScan?: FreeScanInfo | null;
    /** The request id this outcome was produced under (see ScanOptions). */
    requestId?: string;
    /**
     * Analytics only: how the model's reply looked (lib/scanParsing.ts
     * scanResponseShape), so "nothing found" and "couldn't understand the
     * reply" can be told apart; 'unknown' when that pass failed.
     */
    responseShape?: 'empty_text' | 'unparseable' | 'no_list' | 'list' | 'unknown';
    /**
     * Analytics only: rows in the reply's list that the parser dropped as
     * invalid. Left out when the parser's row cap cut the list short.
     */
    droppedInvalid?: number;
}

export interface ScanOptions {
    /**
     * The attempt's request id. Reuse the SAME id to retry the same images
     * (network drop, timeout, 5xx): the server dedupes and never charges twice.
     * A new pick gets a new id. Minted here when omitted.
     */
    requestId?: string;
    /** Called when a request-id conflict made this call mint a new id, so the caller retries with the new one. */
    onRequestIdChange?: (requestId: string) => void;
}

/**
 * Send the screenshots through gemini-proxy and return validated rows with
 * duplicate flags against transactions since DUPLICATE_WINDOW_DAYS before the
 * earliest scanned charge (not a fixed lookback — see duplicateFetchSinceISO),
 * plus the balance shown on the screenshot (null from an older server) and,
 * for free accounts, the server's free-scan count.
 * Throws gemini_v2 sentinel errors (PRO_REQUIRED / RATE_LIMIT / AUTH_ERROR…)
 * for the screen to map to copy; classifyScanGateError names the 402 / 409s.
 * A 409 request conflict is retried ONCE here under a fresh request id.
 */
export async function scanTransactionScreenshotsWithBalance(
    userId: string,
    images: PickedScreenshot[],
    currencyCode: string,
    options: ScanOptions = {},
): Promise<ScanOutcome> {
    const todayISO = localTodayISO();
    let requestId = options.requestId || mintScanRequestId();
    const send = (id: string) => invokeGeminiProxyRaw('scan_transactions', {
        images: images.map((img) => ({ data: img.base64, mimeType: img.mimeType })),
        currencyCode,
        todayISO,
        scan_request_id: id,
    });
    let response: { result: string; data: unknown };
    try {
        response = await send(requestId);
    } catch (err) {
        if (classifyScanGateError(err) !== 'conflict') throw err;
        requestId = mintScanRequestId();
        options.onRequestIdChange?.(requestId);
        response = await send(requestId);
    }
    const result: unknown = response.result;
    const freeScan = parseFreeScanInfo(response.data);
    // The model text; tolerate an already-parsed object.
    const raw = typeof result === 'string' ? result : result == null ? '' : JSON.stringify(result);

    const balance = parseScanBalance(raw);
    const rows = parseScanResult(raw, todayISO);
    // Analytics only: a separate pure pass over the same reply; never changes `rows`.
    let shape: Pick<ScanOutcome, 'responseShape' | 'droppedInvalid'> = { responseShape: 'unknown' };
    try {
        const read = scanResponseShape(raw);
        // At the parser's row cap the rest of the list was never read: how many
        // of those were invalid is unknown, so the count is left out.
        const capped = rows.length >= SCAN_MAX_ROWS && read.listLength > rows.length;
        shape = read.shape === 'list'
            ? { responseShape: 'list', ...(capped ? {} : { droppedInvalid: Math.max(0, read.listLength - rows.length) }) }
            : { responseShape: read.shape };
    } catch {
        // stays 'unknown'
    }
    if (rows.length === 0) return { rows, balance, freeScan, requestId, ...shape };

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
        return { rows: flagDuplicates(rows, data ?? []), balance, freeScan, requestId, ...shape };
    } catch {
        return { rows, balance, freeScan, requestId, ...shape };
    }
}

/** Rows only — see scanTransactionScreenshotsWithBalance for the balance too. */
export async function scanTransactionScreenshots(
    userId: string,
    images: PickedScreenshot[],
    currencyCode: string,
    options: ScanOptions = {},
): Promise<ScannedTransaction[]> {
    return (await scanTransactionScreenshotsWithBalance(userId, images, currencyCode, options)).rows;
}

export interface ApplyRow extends ScannedTransaction {
    /** bank_accounts.id, or null for the manual wallet. */
    bankAccountId: string | null;
    /**
     * A uuid minted once when the row was read (catch-up pilot: the kept review). When present the row's idempotency
     * key is derived from it instead of being minted per save, so a review resumed after the app died mid-save
     * re-sends the SAME external_id and the unique index dedupes rows that had already landed. Absent = a fresh key
     * per call, exactly as before.
     */
    opKey?: string;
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
    /**
     * Manual wallet balance after this save: the RPC's value when the wallet
     * moved, else a fresh read; null when unknown (offline / read failed).
     */
    walletBalanceAfter: number | null;
    /** True when rows were saved to the wallet but the balance move failed. */
    walletUpdateFailed: boolean;
    /** Rows that actually persisted — drives the post-save split-bill offers. */
    savedRows: SavedScanRow[];
    /** Plain-language reason for the first rejection, for the result screen. */
    lastError: string | null;
    /**
     * Of inserted + queued, rows saved as history already in the balance
     * (ApplyOptions.alreadyCountedIds): they moved no balance. 0 when unused.
     */
    alreadyCounted?: number;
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
    /** Called with a row's id the moment that row is durable (inserted or queued), so a kept review can drop it at once. Never throws into the save. */
    onRowHandled?: (rowId: string) => void;
    /** Device is offline: skip the network entirely and queue every row. */
    offline?: boolean;
    /**
     * Row ids the person confirmed are ALREADY in the balance their plan started
     * from (the vNext first-use scan, app/scan-expenses.tsx `entry=first_use`).
     * They are saved as history: source 'statement_import', which every balance
     * path skips on insert, edit and delete (lib/transactionEdit.ts), with no
     * wallet or account move and no round-up. Everything else saves as today.
     */
    alreadyCountedIds?: ReadonlySet<string>;
    /**
     * Seven-day access pilot: a scan_review admission taken when this scan
     * started (ACCEPTANCE A19). The reviewed rows' idempotency keys are bound
     * to it before inserting, so a scan reviewed across the end of the free
     * week still saves once, within the server's bound. Queued rows carry it.
     */
    accessAdmissionId?: string | null;
    /**
     * bank_accounts.id → that account's own currency. Each account's
     * balance_minor is in its currency's minor units (OMR: x1000), so the
     * balance RPC amount is scaled with it, not with the wallet currency. An
     * account missing from the map (or with no currency) scales x100.
     */
    accountCurrencies?: Readonly<Record<string, string | null | undefined>>;
    /**
     * Analytics only (schema 2): the scanner journey these rows belong to. Rides
     * on each `transaction_logged` and on queued rows' `analytics` meta, never
     * on anything written to the server. `progress`, when given, is kept level
     * with this call's own counts row by row, so a save that throws part-way
     * can still say how many rows it inserted, queued or lost.
     */
    analytics?: { journeyId: string; inputMethod: 'screenshot_scan'; progress?: ApplyProgress };
}

/** Analytics only: this call's running row counts (see ApplyOptions.analytics). */
export interface ApplyProgress {
    inserted: number;
    queued: number;
    rejected: number;
    failed: number;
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
 * adjust_wallet_balance(OUT new_wallet_balance numeric) comes back as a scalar,
 * a `{ new_wallet_balance }` row, or an array of either depending on how
 * PostgREST shapes it; numeric columns can also arrive as strings.
 */
function walletBalanceFromRpc(data: unknown): number | null {
    const first = Array.isArray(data) ? data[0] : data;
    const value = first && typeof first === 'object'
        ? (first as { new_wallet_balance?: unknown }).new_wallet_balance
        : first;
    const n = typeof value === 'number' ? value : typeof value === 'string' && value.trim() !== '' ? Number(value) : NaN;
    return Number.isFinite(n) ? n : null;
}

/**
 * Persist the reviewed rows. Mirrors TransactionBottomSheet per row:
 *   1. insert into transactions (type set explicitly — the balance trigger
 *      keys off `type`, not the sign of amount)
 *   2. rows on a bank account → apply_transaction_to_account (expense) or
 *      add_income_to_account (income) RPC; the insert is rolled back if the
 *      RPC fails
 *   3. wallet rows → one aggregate atomic adjust_wallet_balance RPC at the end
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
    const { skipAdvanceMerchants, handledIds, offline, accountCurrencies, alreadyCountedIds, accessAdmissionId, onRowHandled } = options;
    const markHandled = (rowId: string) => {
        handledIds?.add(rowId);
        if (!onRowHandled) return;
        try {
            onRowHandled(rowId);
        } catch {
            // a listener must never fail a save
        }
    };
    /** The row's idempotency key: stable when it carries an opKey, else minted for this call. */
    const keyFor = (row: ApplyRow): string => (row.opKey ? `${TXN_EXTERNAL_ID_PREFIX}${row.opKey}` : mintTxnExternalId());
    // '' is the tracker's no-op journey: nothing to link to.
    const journeyId = options.analytics?.journeyId || undefined;
    // Analytics only: mirrors each count below into the caller's record. Never throws.
    const progress = options.analytics?.progress;
    const noteProgress = (key: keyof ApplyProgress) => {
        if (!progress) return;
        try {
            progress[key] += 1;
        } catch {
            // a record that cannot be written to only loses the count
        }
    };
    let inserted = 0;
    let queued = 0;
    let rejected = 0;
    let failed = 0;
    let walletDelta = 0;
    /** Rows saved (or queued) as history already in the balance: no balance move. */
    let alreadyCounted = 0;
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
        const history = alreadyCountedIds?.has(row.id) === true;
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
            source: history ? 'statement_import' : STATEMENT_SCAN_SOURCE,
            // History already in the balance: the flush inserts it and moves nothing.
            ...(history ? { skipWalletAdjust: true } : {}),
            ...currencyCodeField(walletCurrency),
            ...(row.bankAccountId ? { bank_account_id: row.bankAccountId } : {}),
            // The flush settles the account later, with no picker to ask: the
            // queued item must carry the account's own currency.
            ...(row.bankAccountId && accountCurrencies?.[row.bankAccountId]
                ? { account_currency: accountCurrencies[row.bankAccountId] }
                : {}),
            ...(failure ? { lastError: failure.message } : {}),
            ...(accessAdmissionId ? { access_admission_id: accessAdmissionId } : {}),
        };
        const permanent = failure ? isPermanentFailure(failure) : false;
        // Analytics only: the queued row's local key, journey and origin for
        // `offline_record_resolved` (never part of the insert). Omitted when no
        // uuid can be minted.
        const qk = newLocalId();
        if (qk) {
            txn.analytics = {
                qk,
                ...(journeyId ? { jid: journeyId } : {}),
                origin: offline ? 'scanner_offline' : permanent ? 'scanner_rejected' : 'scanner_retry',
                input_method: 'screenshot_scan',
            };
        }
        try {
            await enqueue(txn);
            if (permanent) rejected += 1; else queued += 1;
            if (history && !permanent) alreadyCounted += 1;
            noteProgress(permanent ? 'rejected' : 'queued');
            markHandled(row.id);
        } catch (e) {
            failed += 1;
            noteProgress('failed');
            if (__DEV__) console.warn('[scan] could not queue row locally:', e);
        }
        if (failure) {
            if (__DEV__) console.warn('[scan] row not saved:', failure.code, failure.message);
            if (permanent && !lastError) lastError = describeRejection(failure);
        }
    };

    // With a scan admission, keys are minted up front so they can be bound to it
    // before the first insert (replays of a bound key are free server-side).
    // Otherwise each row mints its own key as it is reached.
    const localIds = new Map<string, string>();
    if (accessAdmissionId && !offline) {
        for (const row of rows) if (!handledIds?.has(row.id)) localIds.set(row.id, keyFor(row));
        if (localIds.size > 0) {
            await registerAdmittedWrites(supabase, accessAdmissionId, [...localIds.values()].map(txnExternalIdForLocalId))
                .catch(() => null); // best effort: the inserts below are the authority
        }
    }

    for (const row of rows) {
        if (handledIds?.has(row.id)) continue;
        const localId = localIds.get(row.id) ?? keyFor(row);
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
        const history = alreadyCountedIds?.has(row.id) === true;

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
                    // History the balance already holds is 'statement_import', the
                    // one source every balance path leaves alone.
                    source: history ? 'statement_import' : STATEMENT_SCAN_SOURCE,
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

        if (history) {
            // Already in the balance the plan started from: nothing moves.
            alreadyCounted += 1;
        } else if (accountId) {
            // Expenses debit the account, income credits it — same two RPCs the
            // transaction editor uses (lib/transactionEdit.ts).
            const rpc = isExpense ? 'apply_transaction_to_account' : 'add_income_to_account';
            let accountFailure: RowFailure | null = null;
            try {
                const { error: accountError } = await supabase.rpc(rpc, {
                    p_account_id: accountId,
                    p_amount_minor: toAccountMinor(row.amount, accountCurrencies?.[accountId]),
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
        noteProgress('inserted');
        markHandled(row.id);
        savedRows.push({ merchant: row.merchant, amount: row.amount, direction: row.direction });
        advancedRows.push({ merchant: row.merchant, dateISO: row.dateISO });
        if (isExpense && !history) sweptExpenses.push({ amount: row.amount, category: row.category });
        // Durable on the server now (the balance effect is reported apart, by
        // the journey's balance_update_failed); still before the wallet move.
        safeEmit(() => Analytics.transactionLogged(
            { category: row.category, amount: row.amount, currency: currencySymbol },
            { journey_id: journeyId, direction: row.direction, currency_iso: currencyCode, persistence: 'server_confirmed' },
        ));
    }

    walletDelta = roundMoney(walletDelta, currencyCode);

    let walletBalanceAfter: number | null = null;
    let walletUpdateFailed = false;
    if (walletDelta !== 0) {
        // One atomic row-locked add (no read-then-write race). supabase-js
        // returns failures as `{ error }`, so the error is checked, not just
        // caught — a silent failure here is what let the balance drift.
        try {
            const { data, error } = await supabase.rpc('adjust_wallet_balance', {
                p_user_id: userId,
                p_delta: -walletDelta,
            });
            if (error) throw error;
            walletBalanceAfter = walletBalanceFromRpc(data);
        } catch (e) {
            walletUpdateFailed = true;
            if (__DEV__) console.warn('[scan] wallet balance update failed:', e);
        }
    } else if (!offline) {
        try {
            walletBalanceAfter = await getManualWalletBalance(userId);
        } catch {
            walletBalanceAfter = null;
        }
    }

    if (inserted > 0) {
        markActivatedOnce('transaction_logged').catch(() => {});
        void bumpLoggingStreak(userId).catch(() => {});
        // Activation moment — redeem any pending referral (growth plan #6).
        void claimReferrerRewardOnce();
        void invalidate(buildKey(userId, 'cashflow'));
        void invalidate(buildKey(userId, 'spending'));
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
        void flushQueueSafe(supabase, undefined, { trigger: 'scanner_post_save' }).catch(() => {});
    }

    // The home ring and balance move from this; realtime alone is not guaranteed.
    // walletDelta only accrues on inserted rows, so inserted/queued covers it.
    if (inserted > 0 || queued > 0) emitDashboardInvalidate('statement-scan');

    return {
        inserted, queued, rejected, failed, walletDelta, walletBalanceAfter, walletUpdateFailed, savedRows, lastError, alreadyCounted,
    };
}
