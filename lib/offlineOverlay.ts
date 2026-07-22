/**
 * Pure helpers: merge pending offline-queue rows into dashboard snapshots
 * without double-counting once the server already has the synced row.
 */
import { isCountableSpend } from './transactionFilters';
import type { OfflineTransaction } from './offlineQueue';
import {
    applyWeekSpendBreakdownDelta,
    computeWeekSpendBreakdown,
    type CategoryBudgetStatus,
    type WeeklyBudgetSummary,
} from './weeklyBudgetCompute';

/** Minimal transaction shape used for fingerprint dedup. */
export interface OfflineOverlayServerTxn {
    id?: string;
    amount: number | string;
    description?: string | null;
    merchant?: string | null;
    created_at: string;
    category?: string | null;
}

/** Dashboard fields the overlay may adjust. */
export interface OfflineOverlayableDashboard {
    todaySpending: number;
    totalSpentThisMonth: number;
    weeklySpending?: number;
    /** Per-category weekly chips — spent values updated for in-week pending spend. */
    categoryBudgets?: CategoryBudgetStatus[];
    /** Whole-week summary — spent / totalSpent updated with pending week spend. */
    weeklyBudget?: WeeklyBudgetSummary;
    safeToSpend: number;
    /** Dashboard hero value; mirrors the `id === 'total'` pager entry. */
    safeToSpendDisplayTotal?: number;
    /** Linked-account pages stay unchanged; only the aggregate page is overlaid. */
    safeToSpendPages?: {
        id: string;
        label: string;
        amount: number;
        sublabel?: string;
    }[];
    dailyAllowance?: number;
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
    /** Clock for "today" / "this week" spend attribution. */
    now?: Date;
    /**
     * Broader server txn list for dedup (e.g. full fetch window).
     * Defaults to `data.recentTransactions`.
     */
    serverTxns?: OfflineOverlayServerTxn[];
    /**
     * Optional home currency for foreign-linked exclusion. Offline queue rows
     * are almost always manual (no bank_account_id), so omitting is safe and
     * preserves the historical overlay call signature.
     */
    homeCurrency?: string | null;
}

function normalizeMerchant(value: string | null | undefined): string {
    return (value ?? '').trim().toLowerCase();
}

/**
 * True when a queued row already appears on the server (same amount + created_at
 * + merchant fingerprint, or matching localId as id).
 */
export function isQueuedTxnOnServer(
    queued: OfflineTransaction,
    serverTxns: OfflineOverlayServerTxn[],
): boolean {
    const qMerchant = normalizeMerchant(queued.merchant);
    const qAmount = Number(queued.amount);
    const qCreated = queued.created_at;

    return serverTxns.some((s) => {
        if (s.id && s.id === queued.localId) return true;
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
    const categorySpending = data.categorySpending
        ? { ...data.categorySpending }
        : undefined;

    for (const t of pending) {
        const spendable = isCountableSpend({
            amount: t.amount,
            category: t.category,
            bank_account_id: t.bank_account_id,
            merchant: t.merchant,
            description: t.description,
        });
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
        }
    }

    // Week window deltas — same countable / canonicalize rules as the dashboard
    // fetch. Includes earlier days this week, not only today.
    const weekBreakdown = computeWeekSpendBreakdown(
        pending.map((t) => ({
            amount: t.amount,
            category: t.category,
            created_at: t.created_at,
            bank_account_id: t.bank_account_id,
            merchant: t.merchant,
            description: t.description,
        })),
        { now, homeCurrency: opts.homeCurrency },
    );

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
    const safeToSpendPages = data.safeToSpendPages?.map((page) =>
        page.id === 'total' ? { ...page, amount: safeToSpend } : page,
    );

    const withWeek = applyWeekSpendBreakdownDelta(
        {
            weeklySpending: data.weeklySpending,
            categoryBudgets: data.categoryBudgets,
            weeklyBudget: data.weeklyBudget,
        },
        weekBreakdown,
    );

    return {
        ...data,
        todaySpending,
        totalSpentThisMonth: (data.totalSpentThisMonth || 0) + monthDelta,
        weeklySpending: withWeek.weeklySpending,
        ...(withWeek.categoryBudgets ? { categoryBudgets: withWeek.categoryBudgets } : {}),
        ...(withWeek.weeklyBudget ? { weeklyBudget: withWeek.weeklyBudget } : {}),
        safeToSpend,
        ...(data.safeToSpendDisplayTotal != null
            ? { safeToSpendDisplayTotal: safeToSpend }
            : {}),
        ...(safeToSpendPages ? { safeToSpendPages } : {}),
        // dailyAllowance is the full day pot; leave unchanged when we only
        // increase todaySpending (ring math: allowance − today = safe).
        walletBalance: (data.walletBalance || 0) + walletDelta,
        totalBalance: (data.totalBalance || 0) + walletDelta,
        recentTransactions: [...offlineRecent, ...existingRecent].slice(0, 5),
        ...(categorySpending ? { categorySpending } : {}),
    };
}
