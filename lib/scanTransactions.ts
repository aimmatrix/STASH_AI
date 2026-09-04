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
import { redeemPendingReferral } from './referral';
import { buildKey, invalidate } from './cache/persistentCache';
import { invokeGeminiProxy } from './gemini_v2';
import { flagDuplicates, parseScanResult, duplicateFetchSinceISO, type ScanDirection, type ScannedTransaction } from './scanParsing';
import { advanceSubscriptionIfMatch } from './subscriptionBilling';
import { maybeSweepRoundupBatch } from './roundupSweep';
import { supabase } from './supabase';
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
 * Multi-select screenshots from the photo library. Returns [] when cancelled
 * or permission is denied; throws when an image can't be read or is too large.
 */
export async function pickTransactionScreenshots(): Promise<PickedScreenshot[]> {
    const ImagePicker = loadImagePicker();
    if (!ImagePicker) return [];

    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return [];

    const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        quality: 0.6,
        base64: true,
        allowsMultipleSelection: true,
        selectionLimit: MAX_SCAN_SCREENSHOTS,
    });
    if (result.canceled || !result.assets?.length) return [];

    const picked: PickedScreenshot[] = [];
    for (const asset of result.assets.slice(0, MAX_SCAN_SCREENSHOTS)) {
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
    return picked;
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
): Promise<ScannedTransaction[]> {
    const todayISO = localTodayISO();
    const raw = await invokeGeminiProxy('scan_transactions', {
        images: images.map((img) => ({ data: img.base64, mimeType: img.mimeType })),
        currencyCode,
        todayISO,
    });

    const rows = parseScanResult(raw, todayISO);
    if (rows.length === 0) return rows;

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
        return flagDuplicates(rows, data ?? []);
    } catch {
        return rows;
    }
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
    inserted: number;
    failed: number;
    /** Net amount deducted from the manual wallet (negative = wallet grew). */
    walletDelta: number;
    /** Rows that actually persisted — drives the post-save split-bill offers. */
    savedRows: SavedScanRow[];
}

/**
 * Persist the reviewed rows. Mirrors TransactionBottomSheet per row:
 *   1. insert into transactions (type set explicitly — the balance trigger
 *      keys off `type`, not the sign of amount)
 *   2. expenses on a bank account → apply_transaction_to_account RPC
 *      (rolls the insert back if the RPC fails)
 *   3. wallet rows → one aggregate manual_wallet_balance update at the end
 * Income rows always settle against the wallet (the account RPC only debits).
 */
export async function applyScannedTransactions(
    userId: string,
    rows: ApplyRow[],
    currencySymbol: string,
    currencyCode = 'GBP',
    /**
     * Lowercased merchant names already reconciled in the post-scan subscription
     * flow (added / date-fixed). Their subscriptions were set with the scanned
     * charge as the current period, so the fire-and-forget auto-advance below
     * must skip them or it would push next_billing_date a cycle too far.
     */
    skipAdvanceMerchants?: Set<string>,
    /** Row ids already persisted — only the remainder are inserted on retry.
     * Keyed by stable row id (NOT position): the row list can be re-filtered
     * between a partial failure and the retry. */
    insertedIds?: Set<string>,
): Promise<ApplyResult> {
    let inserted = 0;
    let failed = 0;
    let walletDelta = 0;
    const insertedMerchants = new Set<string>();
    const savedRows: SavedScanRow[] = [];
    const advancedRows: { merchant: string; dateISO: string }[] = [];
    // Expense rows that persisted — fed to the round-up sweep below.
    const sweptExpenses: { amount: number; category: string }[] = [];

    for (let rowIndex = 0; rowIndex < rows.length; rowIndex += 1) {
        const row = rows[rowIndex];
        if (insertedIds?.has(row.id)) continue;
        const isExpense = row.direction === 'expense';
        const signedAmount = isExpense ? -row.amount : row.amount;
        // Use midday local time so the row sorts inside the right day
        // regardless of timezone.
        const createdAt = new Date(`${row.dateISO}T12:00:00`).toISOString();
        const accountId = isExpense ? row.bankAccountId : null;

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
                source: 'statement_scan',
                ...(accountId ? { bank_account_id: accountId } : {}),
            })
            .select('id')
            .single();

        if (error || !insertedRow) {
            failed += 1;
            continue;
        }

        if (accountId) {
            const { error: accountError } = await supabase.rpc('apply_transaction_to_account', {
                p_account_id: accountId,
                p_amount_minor: Math.round(row.amount * 100),
            });
            if (accountError) {
                await supabase.from('transactions').delete().eq('id', insertedRow.id).eq('user_id', userId);
                failed += 1;
                continue;
            }
        } else {
            walletDelta += isExpense ? row.amount : -row.amount;
        }

        inserted += 1;
        insertedIds?.add(row.id);
        insertedMerchants.add(row.merchant);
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
        void redeemPendingReferral({ force: true });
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

    return { inserted, failed, walletDelta, savedRows };
}
