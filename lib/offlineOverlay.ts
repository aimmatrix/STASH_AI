/**
 * Pure helpers: merge pending offline-queue rows into dashboard snapshots
 * without double-counting once the server already has the synced row.
 */
import { isCountableSpend } from './transactionFilters';
import type { OfflineTransaction } from './offlineQueue';
import { txnExternalIdForLocalId } from './txnIdempotency';
import { MAIN_ACCOUNT_PAGE_ID } from './accountPagerPages';
import { addWeeklySpend, type WeeklySafeToSpend } from './weeklySafeToSpend';

/** Minimal transaction shape used for fingerprint dedup. */
export interface OfflineOverlayServerTxn {
    id?: string;
    amount: number | string;
    description?: string | null;
    merchant?: string | null;
    created_at: string;
    category?: string | null;
    /**
     * Server-side idempotency key. Present on rows flushed by the offline queue
     * since the external_id change — an exact match beats the fuzzy fingerprint.
     */
    external_id?: string | null;
}

/** Dashboard fields the overlay may adjust. */
export interface OfflineOverlayableDashboard {
    todaySpending: number;
    totalSpentThisMonth: number;
    weeklySpending?: number;
    safeToSpend: number;
    /** Dashboard hero value; mirrors the `id === 'total'` pager entry. */
    safeToSpendDisplayTotal?: number;
    /** Linked-account pages stay unchanged; the aggregate page and the main
     *  account page (wallet-funded offline rows move it) are overlaid. */
    safeToSpendPages?: {
        id: string;
        label: string;
        amount: number;
        sublabel?: string;
        balanceMajor?: number;
        isNegativeBalance?: boolean;
        spreadDays?: number;
        /** The main account's spend this week (lib/weeklySafeToSpend.ts accountWeekFigure). */
        weekSpentToday?: number;
    }[];
    dailyAllowance?: number;
    /** The hero's weekly figure: an offline expense drains it like it drains the day. */
    weekly?: WeeklySafeToSpend;
    walletBalance: number;
    totalBalance: number;
    recentTransactions: {
        id: string;
        amount: number;
        description: string;
        created_at: string;
        is_one_off?: boolean;
        bankAccountLabel?: string | null;
    }[];
    categorySpending?: Record<string, number>;
}

export interface ApplyOfflineQueueOverlayOptions {
    /** Required so queue rows can never leak across signed-in users. */
    userId: string;
    /** Clock for "today" spend attribution. */
    now?: Date;
    /**
     * Broader server txn list for dedup (e.g. full fetch window).
     * Defaults to `data.recentTransactions`.
     */
    serverTxns?: OfflineOverlayServerTxn[];
}

function normalizeMerchant(value: string | null | undefined): string {
    return (value ?? '').trim().toLowerCase();
}

/**
 * True when a queued row already appears on the server — by external_id (exact,
 * server-enforced), or failing that the legacy amount + created_at + merchant
 * fingerprint (or matching localId as id).
 */
export function isQueuedTxnOnServer(
    queued: OfflineTransaction,
    serverTxns: OfflineOverlayServerTxn[],
): boolean {
    const qMerchant = normalizeMerchant(queued.merchant);
    const qAmount = Number(queued.amount);
    const qCreated = queued.created_at;

    const qExternalId = txnExternalIdForLocalId(queued.localId);

    return serverTxns.some((s) => {
        // Exact: the flush sent this key with the insert, so a match is proof —
        // no amount/merchant/timestamp guessing needed (and it still holds when
        // the server rewrote the merchant label or normalised created_at).
        if (s.external_id && s.external_id === qExternalId) return true;
        if (s.id && s.id === queued.localId) return true;
        // Fallback for rows synced BEFORE external_id was sent: fuzzy match.
        if (Number(s.amount) !== qAmount) return false;
        if (s.created_at !== qCreated) return false;
        const sMerchant = normalizeMerchant(s.merchant);
        const sDesc = normalizeMerchant(s.description);
        if (qMerchant && (sMerchant === qMerchant || sDesc.includes(qMerchant) || sDesc.startsWith(qMerchant))) {
            return true;
        }
        // Older server rows may only have description = merchant
        if (!qMerchant && !sMerchant && !sDesc) return true;
        return false;
    });
}

/** Queue rows that should still affect the UI (pending, not yet on server). */
export function getPendingOverlayTxns(
    queue: OfflineTransaction[],
    serverTxns: OfflineOverlayServerTxn[],
    userId: string,
): OfflineTransaction[] {
    return queue.filter((t) => {
        if (t.user_id !== userId) return false;
        return !isQueuedTxnOnServer(t, serverTxns);
    });
}

function isToday(iso: string, now: Date): boolean {
    const d = new Date(iso);
    return (
        d.getFullYear() === now.getFullYear() &&
        d.getMonth() === now.getMonth() &&
        d.getDate() === now.getDate()
    );
}

function isThisMonth(iso: string, now: Date): boolean {
    const d = new Date(iso);
    return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
}

/**
 * Apply pending offline transactions onto a dashboard snapshot.
 * Does not mutate the input. Never double-counts rows already present on the server.
 */
export function applyOfflineQueueOverlay<T extends OfflineOverlayableDashboard>(
    data: T,
    queue: OfflineTransaction[],
    opts: ApplyOfflineQueueOverlayOptions,
): T {
    if (!queue.length) return data;

    const now = opts.now ?? new Date();
    const serverTxns: OfflineOverlayServerTxn[] =
        opts.serverTxns ??
        data.recentTransactions.map((t) => ({
            id: t.id,
            amount: t.amount,
            description: t.description,
            created_at: t.created_at,
        }));

    const pending = getPendingOverlayTxns(queue, serverTxns, opts.userId);
    if (pending.length === 0) return data;

    let todayDelta = 0;
    let monthDelta = 0;
    let walletDelta = 0;
    // Wallet-funded spend made today: it drains the main account's week, as todayDelta drains the budget's.
    let walletTodaySpend = 0;
    const categorySpending = data.categorySpending
        ? { ...data.categorySpending }
        : undefined;

    for (const t of pending) {
        const spendable = isCountableSpend({ amount: t.amount, category: t.category });
        const abs = Math.abs(Number(t.amount));

        if (spendable) {
            if (isToday(t.created_at, now)) todayDelta += abs;
            if (isThisMonth(t.created_at, now)) {
                monthDelta += abs;
                if (categorySpending) {
                    const cat = t.category || 'Other';
                    categorySpending[cat] = (categorySpending[cat] || 0) + abs;
                }
            }
        }

        // Mirror flushQueue: wallet-funded rows move manual wallet; bank / audit-only skip.
        if (!t.bank_account_id && !t.skipWalletAdjust) {
            walletDelta += Number(t.amount);
            if (spendable && isToday(t.created_at, now)) walletTodaySpend += abs;
        }
    }

    const offlineRecent = pending.slice(0, 3).map((t) => ({
        id: t.localId,
        amount: Number(t.amount),
        description: `${t.merchant} (offline)`,
        created_at: t.created_at,
    }));

    // Drop any stale localId rows already in recent (re-apply safe), then prepend.
    const existingRecent = (data.recentTransactions || []).filter(
        (r) => !pending.some((p) => p.localId === r.id),
    );

    const todaySpending = (data.todaySpending || 0) + todayDelta;
    const safeToSpend = Math.max(0, (data.safeToSpend || 0) - todayDelta);
    const safeToSpendPages = data.safeToSpendPages?.map((page) => {
        if (page.id === 'total') return { ...page, amount: safeToSpend };
        if (page.id === MAIN_ACCOUNT_PAGE_ID && walletDelta !== 0) {
            const balanceMajor = (page.balanceMajor ?? 0) + walletDelta;
            return {
                ...page,
                balanceMajor,
                isNegativeBalance: balanceMajor < 0,
                amount: Math.max(0, balanceMajor / Math.max(1, page.spreadDays ?? 1)),
                ...(page.weekSpentToday != null && walletTodaySpend > 0
                    ? { weekSpentToday: page.weekSpentToday + walletTodaySpend }
                    : {}),
            };
        }
        return page;
    });

    return {
        ...data,
        todaySpending,
        totalSpentThisMonth: (data.totalSpentThisMonth || 0) + monthDelta,
        weeklySpending:
            data.weeklySpending != null
                ? data.weeklySpending + todayDelta
                : data.weeklySpending,
        safeToSpend,
        ...(data.safeToSpendDisplayTotal != null
            ? { safeToSpendDisplayTotal: safeToSpend }
            : {}),
        ...(safeToSpendPages ? { safeToSpendPages } : {}),
        ...(data.weekly ? { weekly: addWeeklySpend(data.weekly, todayDelta) } : {}),
        // dailyAllowance is the full day pot; leave unchanged when we only
        // increase todaySpending (ring math: allowance − today = safe).
        walletBalance: (data.walletBalance || 0) + walletDelta,
        totalBalance: (data.totalBalance || 0) + walletDelta,
        recentTransactions: [...offlineRecent, ...existingRecent].slice(0, 5),
        ...(categorySpending ? { categorySpending } : {}),
    };
}
