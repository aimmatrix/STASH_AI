import {
    AuthError,
    authErrorResponse,
    requireProUser,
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

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const DEFAULT_MONTHLY_PAY_DAY = 25;

type CycleRequest = 'current' | 'previous';

interface RequestBody {
    cycle?: CycleRequest;
}

interface ProfileRow {
    id: string;
    pay_day: number | string | null;
    next_payday: string | null;
    working_days_only: boolean | null;
    pay_frequency: string | null;
    monthly_income: number | string | null;
    stretch_horizon_days: number | null;
    income_estimate: number | string | null;
}

interface TransactionRow {
    id: string;
    amount: number | string;
    category: string | null;
    merchant_name: string | null;
    merchant: string | null;
    description: string | null;
    transaction_date: string | null;
    created_at: string;
}

interface SubscriptionRow {
    id: string;
    name: string | null;
    merchant: string | null;
    amount: number | string | null;
    billing_day: number | null;
    next_billing_date: string | null;
}

interface RecurringPaymentsModernRow {
    monthly_amount_minor: number | string | null;
    is_active: boolean | null;
}

interface RecurringPaymentsLegacyRow {
    amount: number | string | null;
    frequency: string | null;
    source: string | null;
}

interface PayCycleResult {
    cycleStart: Date;
    nextPayday: Date;
    daysRemaining: number;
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

function startOfLocalDay(value: Date): Date {
    return new Date(value.getFullYear(), value.getMonth(), value.getDate());
}

function parseDateOnly(value: string | Date | null | undefined): Date | null {
    if (!value) return null;
    if (value instanceof Date) return startOfLocalDay(value);

    const dateOnly = value.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (dateOnly) {
        const [, year, month, day] = dateOnly;
        return new Date(Number(year), Number(month) - 1, Number(day));
    }

    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : startOfLocalDay(parsed);
}

function normalizePayDay(value: number | string | null | undefined): number | null {
    const day = Number(value);
    if (!Number.isFinite(day)) return null;
    return Math.min(31, Math.max(1, Math.floor(day)));
}

function lastDayOfMonth(year: number, month: number): number {
    return new Date(year, month + 1, 0).getDate();
}

function moveToNextWorkingDay(date: Date): Date {
    const result = new Date(date);
    while (result.getDay() === 0 || result.getDay() === 6) {
        result.setDate(result.getDate() + 1);
    }
    return result;
}

function paydayForMonth(year: number, month: number, payDay: number, workingDaysOnly: boolean): Date {
    const intended = new Date(year, month, Math.min(payDay, lastDayOfMonth(year, month)));
    return workingDaysOnly ? moveToNextWorkingDay(intended) : intended;
}

function addMonths(year: number, month: number, offset: number): { year: number; month: number } {
    const date = new Date(year, month + offset, 1);
    return { year: date.getFullYear(), month: date.getMonth() };
}

function daysUntilPayday(fromDate: Date, nextPayday: Date): number {
    const from = startOfLocalDay(fromDate);
    const payday = startOfLocalDay(nextPayday);
    return Math.max(1, Math.ceil((payday.getTime() - from.getTime()) / MS_PER_DAY));
}

function isIrregularFrequency(value: string | null | undefined): boolean {
    const normalized = (value ?? '').trim().toLowerCase();
    return normalized === 'irregular' || normalized === 'ondemand';
}

function getPayCycle(profile: ProfileRow, now = new Date()): PayCycleResult {
    const today = startOfLocalDay(now);

    if (isIrregularFrequency(profile.pay_frequency)) {
        const cycleStart = new Date(today.getFullYear(), today.getMonth(), 1);
        const nextPayday = new Date(today.getFullYear(), today.getMonth() + 1, 1);
        return {
            cycleStart,
            nextPayday,
            daysRemaining: daysUntilPayday(today, nextPayday),
        };
    }

    const configuredNextPayday = parseDateOnly(profile.next_payday);
    const configuredPayDay = normalizePayDay(profile.pay_day);
    const workingDaysOnly = profile.working_days_only === true;

    const payDay = configuredPayDay ?? configuredNextPayday?.getDate() ?? DEFAULT_MONTHLY_PAY_DAY;
    let nextPayday = configuredNextPayday;

    if (!nextPayday || nextPayday < today) {
        nextPayday = paydayForMonth(today.getFullYear(), today.getMonth(), payDay, workingDaysOnly);
        while (nextPayday < today) {
            const next = addMonths(nextPayday.getFullYear(), nextPayday.getMonth(), 1);
            nextPayday = paydayForMonth(next.year, next.month, payDay, workingDaysOnly);
        }
    }

    const previous = addMonths(nextPayday.getFullYear(), nextPayday.getMonth(), -1);
    let cycleStart = paydayForMonth(previous.year, previous.month, payDay, workingDaysOnly);

    if (cycleStart >= nextPayday) {
        const fallback = addMonths(previous.year, previous.month, -1);
        cycleStart = paydayForMonth(fallback.year, fallback.month, payDay, workingDaysOnly);
    }

    return {
        cycleStart,
        nextPayday,
        daysRemaining: daysUntilPayday(today, nextPayday),
    };
}

function asNumber(value: number | string | null | undefined): number {
    const parsed = Number(value ?? 0);
    return Number.isFinite(parsed) ? parsed : 0;
}

function roundOneDecimal(value: number): number {
    return Math.round(value * 10) / 10;
}

function dateIso(value: Date): string {
    return value.toISOString().slice(0, 10);
}

function clampToDay(value: Date): Date {
    return new Date(value.getFullYear(), value.getMonth(), value.getDate());
}

function inclusiveDayDiff(start: Date, end: Date): number {
    const startDay = clampToDay(start).getTime();
    const endDay = clampToDay(end).getTime();
    return Math.max(1, Math.floor((endDay - startDay) / MS_PER_DAY) + 1);
}

function categoryLabel(rawCategory: string | null | undefined): string {
    const normalized = (rawCategory ?? '').trim().toLowerCase();
    const canonical = CANONICAL_CATEGORIES.find((c) => c.toLowerCase() === normalized);
    return canonical ?? 'Other';
}

function txEffectiveDate(tx: TransactionRow): Date {
    return parseDateOnly(tx.transaction_date) ?? new Date(tx.created_at);
}

function merchantLabel(tx: TransactionRow): string {
    return tx.merchant_name?.trim() ||
        tx.merchant?.trim() ||
        tx.description?.trim() ||
        'Unknown merchant';
}

function buildCategoryBreakdown(
    expenseTransactions: TransactionRow[],
    totalExpenseMinor: number,
): Array<{ category: string; spendMinor: number; pct: number }> {
    if (totalExpenseMinor <= 0 || expenseTransactions.length === 0) return [];

    const byCategory = new Map<string, number>();
    for (const tx of expenseTransactions) {
        const category = categoryLabel(tx.category);
        const spendMinor = Math.round(Math.abs(asNumber(tx.amount)) * 100);
        byCategory.set(category, (byCategory.get(category) ?? 0) + spendMinor);
    }

    const named = Array.from(byCategory.entries())
        .filter(([category]) => category !== 'Other')
        .sort((a, b) => b[1] - a[1]);

    const topNamed = named.slice(0, 5);
    const overflowNamed = named.slice(5).reduce((sum, [, value]) => sum + value, 0);
    const otherTotal = (byCategory.get('Other') ?? 0) + overflowNamed;

    const result = topNamed.map(([category, spendMinor]) => ({
        category,
        spendMinor,
        pct: roundOneDecimal((spendMinor / totalExpenseMinor) * 100),
    }));

    if (otherTotal > 0) {
        result.push({
            category: 'Other',
            spendMinor: otherTotal,
            pct: roundOneDecimal((otherTotal / totalExpenseMinor) * 100),
        });
    }

    return result.sort((a, b) => b.spendMinor - a.spendMinor);
}

function buildLargestMerchants(expenseTransactions: TransactionRow[]) {
    const byMerchant = new Map<string, { spendMinor: number; count: number }>();
    for (const tx of expenseTransactions) {
        const merchant = merchantLabel(tx);
        const spendMinor = Math.round(Math.abs(asNumber(tx.amount)) * 100);
        const current = byMerchant.get(merchant) ?? { spendMinor: 0, count: 0 };
        current.spendMinor += spendMinor;
        current.count += 1;
        byMerchant.set(merchant, current);
    }

    return Array.from(byMerchant.entries())
        .map(([name, value]) => ({
            name,
            spendMinor: value.spendMinor,
            count: value.count,
        }))
        .sort((a, b) => b.spendMinor - a.spendMinor || b.count - a.count)
        .slice(0, 5);
}

async function fetchWindowTransactions(
    serviceClient: ReturnType<typeof import('https://esm.sh/@supabase/supabase-js@2').createClient>,
    userId: string,
    rangeStart: Date,
    rangeEndInclusive: Date,
): Promise<TransactionRow[]> {
    const createdStart = new Date(rangeStart.getTime() - 3 * MS_PER_DAY);
    const createdEndExclusive = new Date(rangeEndInclusive.getTime() + 1 * MS_PER_DAY);

    const [fromCreated, fromTransactionDate] = await Promise.all([
        serviceClient
            .from('transactions')
            .select('id, amount, category, merchant_name, merchant, description, transaction_date, created_at')
            .eq('user_id', userId)
            .gte('created_at', createdStart.toISOString())
            .lt('created_at', createdEndExclusive.toISOString()),
        serviceClient
            .from('transactions')
            .select('id, amount, category, merchant_name, merchant, description, transaction_date, created_at')
            .eq('user_id', userId)
            .gte('transaction_date', dateIso(rangeStart))
            .lte('transaction_date', dateIso(rangeEndInclusive)),
    ]);

    if (fromCreated.error) {
        throw new Error(`Failed to fetch transactions by created_at: ${fromCreated.error.message}`);
    }
    if (fromTransactionDate.error) {
        throw new Error(`Failed to fetch transactions by transaction_date: ${fromTransactionDate.error.message}`);
    }

    const all = [...(fromCreated.data ?? []), ...(fromTransactionDate.data ?? [])] as TransactionRow[];
    const deduped = new Map<string, TransactionRow>();
    for (const tx of all) deduped.set(tx.id, tx);

    return Array.from(deduped.values()).filter((tx) => {
        const d = txEffectiveDate(tx);
        return d >= rangeStart && d <= rangeEndInclusive;
    });
}

function monthlyMinorFromLegacy(amount: number, frequency: string | null): number {
    const f = (frequency ?? 'monthly').toLowerCase();
    if (f === 'yearly') return Math.round((amount / 12) * 100);
    if (f === 'weekly') return Math.round((amount * 52 / 12) * 100);
    if (f === 'biweekly') return Math.round((amount * 26 / 12) * 100);
    return Math.round(amount * 100);
}

async function fetchSubscriptionsMonthlyEstimateMinor(
    serviceClient: ReturnType<typeof import('https://esm.sh/@supabase/supabase-js@2').createClient>,
    userId: string,
): Promise<number> {
    const modern = await serviceClient
        .from('recurring_payments')
        .select('monthly_amount_minor, is_active')
        .eq('user_id', userId)
        .eq('is_active', true);

    if (!modern.error) {
        const rows = (modern.data ?? []) as RecurringPaymentsModernRow[];
        return rows.reduce((sum, row) => sum + Math.round(asNumber(row.monthly_amount_minor)), 0);
    }

    const legacy = await serviceClient
        .from('recurring_payments')
        .select('amount, frequency, source')
        .eq('user_id', userId);

    if (legacy.error) {
        throw new Error(`Failed to fetch recurring_payments: ${legacy.error.message}`);
    }

    const rows = (legacy.data ?? []) as RecurringPaymentsLegacyRow[];
    return rows.reduce((sum, row) => {
        if ((row.source ?? '').toLowerCase() === 'inactive') return sum;
        const amount = asNumber(row.amount);
        if (amount <= 0) return sum;
        return sum + monthlyMinorFromLegacy(amount, row.frequency);
    }, 0);
}

function toCycleRequest(value: unknown): CycleRequest {
    return value === 'previous' ? 'previous' : 'current';
}

Deno.serve(async (req: Request) => {
    const cors = getCorsHeaders(req);
    if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
    if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405, req);

    try {
        const ctx = await requireProUser(req);

        let body: RequestBody = {};
        try {
            body = await req.json();
        } catch {
            // optional body
        }
        const cycle = toCycleRequest(body.cycle);

        const { data: profile, error: profileErr } = await ctx.serviceClient
            .from('profiles')
            .select(
                'id, pay_day, next_payday, working_days_only, pay_frequency, monthly_income, stretch_horizon_days, income_estimate',
            )
            .eq('id', ctx.user.id)
            .maybeSingle();

        if (profileErr) throw new Error(`Failed to fetch profile: ${profileErr.message}`);
        if (!profile) throw new Error('Profile not found');

        const now = new Date();
        const payCycle = getPayCycle(profile as ProfileRow, now);
        const currentStart = startOfLocalDay(payCycle.cycleStart);
        const currentToday = startOfLocalDay(now);
        const fullCycleLengthDays = Math.max(1, Math.round((payCycle.nextPayday.getTime() - currentStart.getTime()) / MS_PER_DAY));

        const previousStart = new Date(currentStart);
        previousStart.setDate(previousStart.getDate() - fullCycleLengthDays);
        const previousEnd = new Date(currentStart);
        previousEnd.setDate(previousEnd.getDate() - 1);

        const windowStart = cycle === 'current' ? currentStart : previousStart;
        const windowEnd = cycle === 'current' ? currentToday : previousEnd;

        const previousWindowStart = previousStart;
        const previousWindowEnd = previousEnd;

        const [windowTxs, previousTxs, dueSubscriptionsRes, monthlyEstMinor] = await Promise.all([
            fetchWindowTransactions(ctx.serviceClient, ctx.user.id, windowStart, windowEnd),
            cycle === 'current'
                ? fetchWindowTransactions(ctx.serviceClient, ctx.user.id, previousWindowStart, previousWindowEnd)
                : Promise.resolve([] as TransactionRow[]),
            ctx.serviceClient
                .from('subscriptions')
                .select('id, name, merchant, amount, next_billing_date, billing_day')
                .eq('user_id', ctx.user.id)
                .eq('is_active', true)
                .gte('next_billing_date', dateIso(windowStart))
                .lte('next_billing_date', dateIso(windowEnd))
                .order('next_billing_date', { ascending: true }),
            fetchSubscriptionsMonthlyEstimateMinor(ctx.serviceClient, ctx.user.id),
        ]);

        if (dueSubscriptionsRes.error) {
            throw new Error(`Failed to fetch subscriptions due this cycle: ${dueSubscriptionsRes.error.message}`);
        }

        const incomeTxs = windowTxs.filter((tx) => asNumber(tx.amount) > 0);
        const expenseTxs = windowTxs.filter((tx) => asNumber(tx.amount) < 0);

        const actualIncomeMinor = incomeTxs.reduce((sum, tx) => sum + Math.round(asNumber(tx.amount) * 100), 0);
        const totalExpenseMinor = expenseTxs.reduce((sum, tx) => sum + Math.round(Math.abs(asNumber(tx.amount)) * 100), 0);

        const expectedBase = asNumber(
            profile.monthly_income != null
                ? profile.monthly_income
                : profile.income_estimate,
        );
        const expectedMinor = Math.round(Math.max(0, expectedBase) * 100);

        const byCategory = buildCategoryBreakdown(expenseTxs, totalExpenseMinor);
        const largestMerchants = buildLargestMerchants(expenseTxs);

        const daysElapsed = inclusiveDayDiff(windowStart, windowEnd);
        const daysRemaining = cycle === 'current'
            ? Math.max(0, payCycle.daysRemaining)
            : 0;

        const dueThisCycle = ((dueSubscriptionsRes.data ?? []) as SubscriptionRow[]).map((row) => ({
            id: row.id,
            name: row.name ?? row.merchant ?? 'Subscription',
            amountMinor: Math.round(asNumber(row.amount) * 100),
            nextBillingDate: (row.next_billing_date ?? '').slice(0, 10),
            billingDay: row.billing_day ?? null,
        }));

        const prevIncomeMinor = previousTxs
            .filter((tx) => asNumber(tx.amount) > 0)
            .reduce((sum, tx) => sum + Math.round(asNumber(tx.amount) * 100), 0);
        const prevExpenseMinor = previousTxs
            .filter((tx) => asNumber(tx.amount) < 0)
            .reduce((sum, tx) => sum + Math.round(Math.abs(asNumber(tx.amount)) * 100), 0);

        const comparison = cycle === 'previous'
            ? null
            : (() => {
                const currByCategory = new Map<string, number>();
                const prevByCategory = new Map<string, number>();
                for (const tx of expenseTxs) {
                    const key = categoryLabel(tx.category);
                    currByCategory.set(key, (currByCategory.get(key) ?? 0) + Math.round(Math.abs(asNumber(tx.amount)) * 100));
                }
                for (const tx of previousTxs.filter((t) => asNumber(t.amount) < 0)) {
                    const key = categoryLabel(tx.category);
                    prevByCategory.set(key, (prevByCategory.get(key) ?? 0) + Math.round(Math.abs(asNumber(tx.amount)) * 100));
                }

                let topGrowingCategory: { category: string; deltaPct: number } | null = null;
                for (const category of CANONICAL_CATEGORIES) {
                    const prev = prevByCategory.get(category) ?? 0;
                    const curr = currByCategory.get(category) ?? 0;
                    if (prev <= 0 || curr <= prev) continue;

                    const deltaPct = roundOneDecimal(((curr - prev) / prev) * 100);
                    if (!topGrowingCategory || deltaPct > topGrowingCategory.deltaPct) {
                        topGrowingCategory = { category, deltaPct };
                    }
                }

                return {
                    previousIncomeMinor: prevIncomeMinor,
                    previousExpensesMinor: prevExpenseMinor,
                    expensesDeltaPct: prevExpenseMinor > 0
                        ? roundOneDecimal(((totalExpenseMinor - prevExpenseMinor) / prevExpenseMinor) * 100)
                        : null,
                    topGrowingCategory,
                };
            })();

        const safeToSpendPerDayMinor = cycle === 'current' && expectedMinor > 0 && daysRemaining > 0
            ? Math.max(0, Math.round((expectedMinor - totalExpenseMinor) / daysRemaining))
            : null;

        return json({
            cycle,
            cycleStart: dateIso(windowStart),
            cycleEnd: dateIso(windowEnd),
            daysElapsed,
            daysRemaining,
            income: {
                expectedMinor,
                actualMinor: actualIncomeMinor,
                deltaMinor: actualIncomeMinor - expectedMinor,
            },
            expenses: {
                totalMinor: totalExpenseMinor,
                byCategory,
                dailyAvgMinor: Math.round(totalExpenseMinor / Math.max(1, daysElapsed)),
                largestMerchants,
            },
            subscriptions: {
                monthlyEstMinor: monthlyEstMinor,
                dueThisCycle,
            },
            comparison,
            safeToSpendPerDayMinor,
        }, 200, req);
    } catch (err) {
        console.error('[cashflow-summary] error:', err instanceof Error ? err.message : err);
        if (err instanceof AuthError) {
            if (err.status === 402) {
                // Surface as 402 + pro_required so the client paywall handler
                // (hooks/useEdgeFunctionError) routes the user to /upgrade.
                return json({
                    error: 'This is a Pro feature. Upgrade to Stash Pro to see your cashflow summary.',
                    code: 'pro_required',
                }, 402, req);
            }
            if (err.status === 401) {
                return json({
                    error: err.message || 'Please sign in again.',
                    code: 'auth_error',
                }, 401, req);
            }
            return authErrorResponse(err, cors);
        }
        return json({
            error: err instanceof Error ? err.message : 'Internal error',
            code: 'internal_error',
        }, 500, req);
    }
});
