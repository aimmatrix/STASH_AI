import {
    AuthError,
    authErrorResponse,
    requireAuthenticatedUser,
} from '../_shared/auth.ts';

const ALLOWED_ORIGINS = [
    'https://stashai.app',
    'https://www.stashai.app',
    'http://localhost:8081',
    'http://localhost:19006',
];

const CANONICAL_CATEGORIES = [
    'Food',
    'Transport',
    'Housing',
    'Bills',
    'Shopping',
    'Entertainment',
    'Health',
    'Subscriptions',
    'Savings',
    'Other',
] as const;

const WINDOW_DAYS: Record<'30d' | '90d', number> = {
    '30d': 30,
    '90d': 90,
};

type InsightsWindow = keyof typeof WINDOW_DAYS;

interface RequestBody {
    bankAccountId?: string;
    window?: InsightsWindow;
}

interface AccountRow {
    id: string;
    user_id: string;
    account_type: string | null;
    balance_minor: number | string | null;
    last_statement_balance_minor: number | string | null;
}

interface SpendTransactionRow {
    id: string;
    amount: number | string;
    merchant: string | null;
    description: string | null;
    created_at: string;
    category: string | null;
}

interface SnapshotRow {
    snapshot_date: string;
    balance_minor: number | string | null;
    credit_limit_minor: number | string | null;
}

function getCorsHeaders(req?: Request) {
    const origin = req?.headers.get('Origin') ?? '';
    const allowedOrigin = ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
    return {
        'Access-Control-Allow-Origin': allowedOrigin,
        'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
    };
}

function json(body: unknown, status: number, req: Request): Response {
    return new Response(JSON.stringify(body), {
        status,
        headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
    });
}

function roundOneDecimal(value: number): number {
    return Math.round(value * 10) / 10;
}

function asNumber(value: number | string | null | undefined): number {
    const parsed = Number(value ?? 0);
    return Number.isFinite(parsed) ? parsed : 0;
}

function normaliseWindow(value: unknown): InsightsWindow {
    return value === '90d' ? '90d' : '30d';
}

function parseBody(body: RequestBody | null): { bankAccountId: string; window: InsightsWindow } {
    const bankAccountId = body?.bankAccountId;
    if (!bankAccountId || typeof bankAccountId !== 'string' || bankAccountId.trim().length === 0) {
        throw new Error('bankAccountId is required');
    }
    return {
        bankAccountId: bankAccountId.trim(),
        window: normaliseWindow(body?.window),
    };
}

function buildCategoryBreakdown(
    rows: SpendTransactionRow[],
    totalSpendMinor: number,
): Array<{ category: string; spendMinor: number; pct: number }> {
    if (totalSpendMinor <= 0 || rows.length === 0) return [];

    const canonicalByKey = new Map(CANONICAL_CATEGORIES.map((name) => [name.toLowerCase(), name]));
    const byCategory = new Map<string, number>();

    for (const row of rows) {
        const key = row.category?.trim().toLowerCase() ?? '';
        const category = canonicalByKey.get(key) ?? 'Other';
        const spendMinor = Math.round(Math.abs(asNumber(row.amount)) * 100);
        byCategory.set(category, (byCategory.get(category) ?? 0) + spendMinor);
    }

    const named = Array.from(byCategory.entries())
        .filter(([category, spendMinor]) => category !== 'Other' && spendMinor > 0)
        .sort((a, b) => b[1] - a[1]);

    const topNamed = named.slice(0, 5);
    const overflowNamedSpend = named.slice(5).reduce((sum, [, spend]) => sum + spend, 0);
    const otherSpend = (byCategory.get('Other') ?? 0) + overflowNamedSpend;

    const breakdown = topNamed.map(([category, spendMinor]) => ({
        category,
        spendMinor,
        pct: roundOneDecimal((spendMinor / totalSpendMinor) * 100),
    }));

    if (otherSpend > 0) {
        breakdown.push({
            category: 'Other',
            spendMinor: otherSpend,
            pct: roundOneDecimal((otherSpend / totalSpendMinor) * 100),
        });
    }

    return breakdown
        .sort((a, b) => b.spendMinor - a.spendMinor)
        .slice(0, 6);
}

function buildTopMerchants(rows: SpendTransactionRow[]) {
    const byMerchant = new Map<string, { spendMinor: number; count: number }>();
    for (const row of rows) {
        const merchant = row.merchant?.trim() || row.description?.trim() || 'Unknown merchant';
        const spendMinor = Math.round(Math.abs(asNumber(row.amount)) * 100);
        const current = byMerchant.get(merchant) ?? { spendMinor: 0, count: 0 };
        current.spendMinor += spendMinor;
        current.count += 1;
        byMerchant.set(merchant, current);
    }

    return Array.from(byMerchant.entries())
        .map(([name, info]) => ({ name, spendMinor: info.spendMinor, count: info.count }))
        .sort((a, b) => b.spendMinor - a.spendMinor || b.count - a.count)
        .slice(0, 5);
}

function buildLargestTransactions(rows: SpendTransactionRow[]) {
    return [...rows]
        .sort((a, b) => Math.abs(asNumber(b.amount)) - Math.abs(asNumber(a.amount)))
        .slice(0, 5)
        .map((row) => ({
            id: row.id,
            amount: asNumber(row.amount),
            merchant: row.merchant,
            description: row.description ?? '',
            date: row.created_at,
            category: row.category,
        }));
}

function buildUtilizationTrend(rows: SnapshotRow[]) {
    return rows.map((row) => {
        const limitMinor = asNumber(row.credit_limit_minor);
        const balanceMinor = asNumber(row.balance_minor);
        if (!Number.isFinite(limitMinor) || limitMinor <= 0) {
            return { date: row.snapshot_date, ratio: null as number | null };
        }

        const rawRatio = balanceMinor / limitMinor;
        const clampedRatio = Math.max(0, Math.min(1, rawRatio));
        return { date: row.snapshot_date, ratio: Number(clampedRatio.toFixed(4)) };
    });
}

function buildStatementDelta(account: AccountRow) {
    if (account.account_type !== 'CREDIT_CARD' || account.last_statement_balance_minor == null) {
        return null;
    }

    const previousMinor = Math.round(asNumber(account.last_statement_balance_minor));
    const currentMinor = Math.round(asNumber(account.balance_minor));
    const deltaPct = previousMinor === 0
        ? null
        : roundOneDecimal(((currentMinor - previousMinor) / Math.abs(previousMinor)) * 100);

    return {
        previousMinor,
        currentMinor,
        deltaPct,
    };
}

function dateOffsetIso(baseDate: Date, offsetDays: number): string {
    const d = new Date(Date.UTC(baseDate.getUTCFullYear(), baseDate.getUTCMonth(), baseDate.getUTCDate() + offsetDays));
    return d.toISOString().slice(0, 10);
}

Deno.serve(async (req: Request) => {
    const cors = getCorsHeaders(req);
    if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
    if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405, req);

    try {
        const ctx = await requireAuthenticatedUser(req);

        let rawBody: RequestBody | null = null;
        try {
            rawBody = await req.json();
        } catch {
            throw new Error('Invalid JSON body');
        }

        const { bankAccountId, window } = parseBody(rawBody);
        const daysInWindow = WINDOW_DAYS[window];
        const today = new Date();
        const startDate = dateOffsetIso(today, -(daysInWindow - 1));
        const endDateExclusive = dateOffsetIso(today, 1);
        const todayIso = today.toISOString().slice(0, 10);

        const { data: account, error: accountErr } = await ctx.serviceClient
            .from('bank_accounts')
            .select('id, user_id, account_type, balance_minor, last_statement_balance_minor')
            .eq('id', bankAccountId)
            .eq('user_id', ctx.user.id)
            .maybeSingle();

        if (accountErr) {
            throw new Error(`Failed to fetch account: ${accountErr.message}`);
        }
        if (!account) {
            return json({ error: 'Unauthorized account access' }, 401, req);
        }

        const startIso = `${startDate}T00:00:00Z`;
        const endIso = `${endDateExclusive}T00:00:00Z`;

        const { data: spendRows, error: spendErr } = await ctx.serviceClient
            .from('transactions')
            .select('id, amount, merchant, description, created_at, category, type')
            .eq('bank_account_id', bankAccountId)
            .or('amount.lt.0,type.eq.expense')
            .gte('created_at', startIso)
            .lt('created_at', endIso);

        if (spendErr) {
            throw new Error(`Failed to fetch transactions: ${spendErr.message}`);
        }

        const spends = (spendRows ?? []) as SpendTransactionRow[];
        const totalSpendMinor = spends.reduce((sum, row) => sum + Math.round(Math.abs(asNumber(row.amount)) * 100), 0);
        const transactionCount = spends.length;
        const avgDailySpendMinor = Math.round(totalSpendMinor / daysInWindow);

        const categoryBreakdown = buildCategoryBreakdown(spends, totalSpendMinor);
        const topMerchants = buildTopMerchants(spends);
        const largestTransactions = buildLargestTransactions(spends);

        const { data: snapshotRows, error: snapshotErr } = await ctx.serviceClient
            .from('bank_account_balance_snapshots')
            .select('snapshot_date, balance_minor, credit_limit_minor')
            .eq('bank_account_id', bankAccountId)
            .eq('user_id', ctx.user.id)
            .gte('snapshot_date', startDate)
            .lte('snapshot_date', todayIso)
            .order('snapshot_date', { ascending: true });

        if (snapshotErr) {
            throw new Error(`Failed to fetch utilization snapshots: ${snapshotErr.message}`);
        }

        const utilizationTrend = buildUtilizationTrend((snapshotRows ?? []) as SnapshotRow[]);
        const statementDelta = buildStatementDelta(account as AccountRow);

        return json({
            window,
            totalSpendMinor,
            transactionCount,
            avgDailySpendMinor,
            categoryBreakdown,
            topMerchants,
            largestTransactions,
            utilizationTrend,
            statementDelta,
        }, 200, req);
    } catch (err) {
        console.error('[card-insights] error:', err instanceof Error ? err.message : err);
        if (err instanceof AuthError) return authErrorResponse(err, cors);
        return json(
            { error: err instanceof Error ? err.message : 'Internal error' },
            500,
            req,
        );
    }
});
