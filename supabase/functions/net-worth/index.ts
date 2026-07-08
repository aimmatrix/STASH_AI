import {
    AuthError,
    authErrorResponse,
    requireProUser,
} from '../_shared/auth.ts';
import { convertMinor } from '../_shared/minorUnits.ts';

interface ErApiResponse {
    result?: string;
    rates?: Record<string, number>;
}

/**
 * Fetch the FX rate table for `base` (open.er-api.com, 8s timeout). Returns the
 * `rates` map (`base -> other` multipliers) or null on any failure so the caller
 * can fall back to the legacy raw sum. Mirrors the pattern in
 * splitbill-respond/index.ts::fetchFxRate.
 */
async function fetchRatesForBase(base: string): Promise<Record<string, number> | null> {
    const b = base.trim().toUpperCase();
    if (!b) return null;
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 8000);
    try {
        const res = await fetch(`https://open.er-api.com/v6/latest/${encodeURIComponent(b)}`, {
            signal: controller.signal,
        });
        if (!res.ok) return null;
        const json = (await res.json()) as ErApiResponse;
        if (json.result && json.result !== 'success') return null;
        return json.rates ?? null;
    } catch {
        return null;
    } finally {
        clearTimeout(timeoutId);
    }
}

const ALLOWED_ORIGINS = [
    'https://stashai.app',
    'https://www.stashai.app',
    'http://localhost:8081',
    'http://localhost:19006',
];

const WINDOW_DAYS: Record<'30d' | '90d' | '365d', number> = {
    '30d': 30,
    '90d': 90,
    '365d': 365,
};

const MS_PER_DAY = 24 * 60 * 60 * 1000;

type NetWorthWindow = keyof typeof WINDOW_DAYS;

interface RequestBody {
    window?: NetWorthWindow;
}

interface BankConnectionEmbed {
    institution_name: string | null;
}

interface AccountRow {
    id: string;
    account_type: string | null;
    account_name: string | null;
    currency: string | null;
    balance_minor: number | string | null;
    credit_limit_minor: number | string | null;
    bank_connections: BankConnectionEmbed | BankConnectionEmbed[] | null;
}

interface SnapshotRow {
    snapshot_date: string;
    bank_account_id: string;
    balance_minor: number | string | null;
}

interface HistoryPoint {
    date: string;
    netWorthMinor: number;
    liquidMinor: number;
    debtMinor: number;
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

function asNumber(value: number | string | null | undefined): number {
    const parsed = Number(value ?? 0);
    return Number.isFinite(parsed) ? parsed : 0;
}

function dateIso(day: Date): string {
    return day.toISOString().slice(0, 10);
}

function parseDateOnly(value: string): Date {
    const [year, month, day] = value.split('-').map(Number);
    return new Date(Date.UTC(year, month - 1, day));
}

function dateDistanceDays(aIso: string, bIso: string): number {
    const a = parseDateOnly(aIso).getTime();
    const b = parseDateOnly(bIso).getTime();
    return Math.abs(Math.round((a - b) / MS_PER_DAY));
}

function normaliseWindow(value: unknown): NetWorthWindow {
    if (value === '90d') return '90d';
    if (value === '365d') return '365d';
    return '30d';
}

function institutionName(account: AccountRow): string {
    const embed = Array.isArray(account.bank_connections)
        ? account.bank_connections[0]
        : account.bank_connections;
    return embed?.institution_name?.trim() || 'Unknown institution';
}

function isCard(account: AccountRow): boolean {
    return account.account_type === 'CREDIT_CARD';
}

function sortDescByBalance<T extends { balanceMinor: number }>(rows: T[]): T[] {
    return [...rows].sort((a, b) => b.balanceMinor - a.balanceMinor);
}

function pickClosestHistory(
    history: HistoryPoint[],
    targetIso: string,
): HistoryPoint | null {
    let best: HistoryPoint | null = null;
    let bestDistance = Number.POSITIVE_INFINITY;

    for (const point of history) {
        const distance = dateDistanceDays(point.date, targetIso);
        if (distance > 3) continue;
        if (distance < bestDistance) {
            best = point;
            bestDistance = distance;
            continue;
        }
        if (distance === bestDistance && best && point.date > best.date) {
            best = point;
        }
    }

    return best;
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
        const window = normaliseWindow(body.window);
        const windowDays = WINDOW_DAYS[window];

        const today = new Date();
        const asOfDate = dateIso(today);
        const windowStart = new Date(Date.UTC(
            today.getUTCFullYear(),
            today.getUTCMonth(),
            today.getUTCDate() - (windowDays - 1),
        ));
        const windowStartIso = dateIso(windowStart);

        const { data: accountsData, error: accountsErr } = await ctx.serviceClient
            .from('bank_accounts')
            .select(
                'id, account_type, account_name, currency, balance_minor, credit_limit_minor, bank_connections!inner(institution_name, status)',
            )
            .eq('user_id', ctx.user.id)
            .eq('is_hidden', false)
            .eq('bank_connections.status', 'active');

        if (accountsErr) {
            throw new Error(`Failed to fetch bank accounts: ${accountsErr.message}`);
        }

        const accounts = (accountsData ?? []) as AccountRow[];
        if (accounts.length === 0) {
            return json({
                window,
                asOfDate,
                netWorthMinor: 0,
                liquidMinor: 0,
                debtMinor: 0,
                currency: 'GBP',
                history: [],
                change: {
                    change7d: null,
                    change30d: null,
                    change90d: null,
                },
                breakdown: { liquid: [], debt: [] },
                historyAvailable: false,
                fx_converted: true,
            }, 200, req);
        }

        const accountIds = accounts.map((a) => a.id);
        const currencyCounts = new Map<string, number>();
        for (const account of accounts) {
            const key = (account.currency ?? '').trim().toUpperCase();
            if (!key) continue;
            currencyCounts.set(key, (currencyCounts.get(key) ?? 0) + 1);
        }
        const primaryCurrency = Array.from(currencyCounts.entries())
            .sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'GBP';

        // Total-line currency: the user's profile currency (what the app displays
        // balances in). Fall back to the most-frequent account currency if the
        // profile has no code — this keeps single-currency users byte-identical.
        const { data: profile } = await ctx.serviceClient
            .from('profiles')
            .select('currency_code')
            .eq('id', ctx.user.id)
            .maybeSingle();
        const profileCurrency = String((profile as { currency_code?: string } | null)?.currency_code ?? '')
            .trim()
            .toUpperCase() || primaryCurrency;

        // Bucket per currency and convert into the profile currency. Balances in
        // different currencies cannot be summed raw. Fetch live FX once (profile
        // currency as base, 8s timeout); if it fails or any needed rate is
        // missing, fall back to the legacy raw sum labelled with primaryCurrency
        // and flag fx_converted:false so the client can distinguish the two.
        const sourceCurrencies = new Set<string>();
        for (const a of accounts) {
            const c = (a.currency ?? '').trim().toUpperCase();
            if (c) sourceCurrencies.add(c);
        }
        const needsConversion = Array.from(sourceCurrencies).some((c) => c !== profileCurrency);

        const rateMap = new Map<string, number>(); // source currency -> profile currency
        let fxConverted = true;
        if (needsConversion) {
            // rates[base->X]: X units per 1 profile. We need X->profile, i.e. the
            // inverse (profile per 1 X). One network call covers every currency.
            const rates = await fetchRatesForBase(profileCurrency);
            if (!rates) {
                fxConverted = false;
            } else {
                for (const c of sourceCurrencies) {
                    if (c === profileCurrency) continue;
                    const perProfile = rates[c];
                    if (typeof perProfile === 'number' && Number.isFinite(perProfile) && perProfile > 0) {
                        rateMap.set(c, 1 / perProfile);
                    } else {
                        fxConverted = false;
                        break;
                    }
                }
            }
        }

        const totalCurrency = fxConverted ? profileCurrency : primaryCurrency;
        // Convert a native-currency minor amount into the total-line currency.
        // When FX is unavailable this is the identity (raw sum = legacy behavior);
        // same-currency accounts also pass through unchanged (rate 1, factors cancel).
        const toTotal = (nativeMinor: number, cur: string | null | undefined): number => {
            if (!fxConverted) return nativeMinor;
            const code = (cur ?? '').trim().toUpperCase();
            const rate = code === profileCurrency ? 1 : (rateMap.get(code) ?? 1);
            return convertMinor(nativeMinor, code, profileCurrency, rate);
        };

        let liquidMinor = 0;
        let debtMinor = 0;

        const liquidBreakdown = accounts
            .filter((a) => !isCard(a))
            .map((a) => {
                const balanceMinor = Math.round(asNumber(a.balance_minor));
                // Breakdown rows stay in each account's NATIVE currency (the client
                // renders row.balanceMinor with row.currency); only the total-line
                // liquidMinor is converted into the profile currency.
                liquidMinor += toTotal(balanceMinor, a.currency);
                return {
                    institutionName: institutionName(a),
                    accountName: a.account_name?.trim() || 'Account',
                    balanceMinor,
                    currency: (a.currency ?? primaryCurrency).toUpperCase(),
                };
            });

        const debtBreakdown = accounts
            .filter((a) => isCard(a))
            .map((a) => {
                const balanceMinor = Math.max(0, Math.round(asNumber(a.balance_minor)));
                debtMinor += toTotal(balanceMinor, a.currency);
                const limitMinor = a.credit_limit_minor == null ? null : Math.round(asNumber(a.credit_limit_minor));
                const utilization = limitMinor != null && limitMinor > 0
                    ? Number(Math.max(0, Math.min(1, balanceMinor / limitMinor)).toFixed(4))
                    : null;
                return {
                    institutionName: institutionName(a),
                    accountName: a.account_name?.trim() || 'Credit Card',
                    balanceMinor,
                    currency: (a.currency ?? primaryCurrency).toUpperCase(),
                    limitMinor,
                    utilization,
                };
            });

        const netWorthMinor = liquidMinor - debtMinor;

        const { data: snapshotsData, error: snapshotsErr } = await ctx.serviceClient
            .from('bank_account_balance_snapshots')
            .select('snapshot_date, bank_account_id, balance_minor')
            .eq('user_id', ctx.user.id)
            .in('bank_account_id', accountIds)
            .lte('snapshot_date', asOfDate)
            .order('snapshot_date', { ascending: true });

        if (snapshotsErr) {
            throw new Error(`Failed to fetch balance snapshots: ${snapshotsErr.message}`);
        }

        const snapshotRows = (snapshotsData ?? []) as SnapshotRow[];
        const rowsByDate = new Map<string, SnapshotRow[]>();
        for (const row of snapshotRows) {
            const list = rowsByDate.get(row.snapshot_date) ?? [];
            list.push(row);
            rowsByDate.set(row.snapshot_date, list);
        }

        const sortedDates = Array.from(rowsByDate.keys()).sort();
        const lastByAccount = new Map<string, number>();
        const accountIdSet = new Set(accountIds);
        const cardAccountIds = new Set(accounts.filter(isCard).map((a) => a.id));
        // account id -> native currency, so history snapshots (which store only
        // bank_account_id + balance_minor) convert on the same FX basis as the
        // total line above.
        const currencyByAccount = new Map<string, string>();
        for (const a of accounts) {
            currencyByAccount.set(a.id, (a.currency ?? '').trim().toUpperCase());
        }
        const history: HistoryPoint[] = [];

        for (const day of sortedDates) {
            const dayRows = rowsByDate.get(day) ?? [];
            for (const row of dayRows) {
                if (!accountIdSet.has(row.bank_account_id)) continue;
                lastByAccount.set(row.bank_account_id, Math.round(asNumber(row.balance_minor)));
            }

            if (day < windowStartIso) continue;

            if (lastByAccount.size < accountIds.length) {
                continue;
            }

            let dayLiquid = 0;
            let dayDebt = 0;

            for (const accountId of accountIds) {
                const nativeBalance = lastByAccount.get(accountId) ?? 0;
                const cur = currencyByAccount.get(accountId);
                if (cardAccountIds.has(accountId)) dayDebt += toTotal(Math.max(0, nativeBalance), cur);
                else dayLiquid += toTotal(nativeBalance, cur);
            }

            history.push({
                date: day,
                netWorthMinor: dayLiquid - dayDebt,
                liquidMinor: dayLiquid,
                debtMinor: dayDebt,
            });
        }

        function changeFor(days: 7 | 30 | 90) {
            const target = new Date(Date.UTC(
                today.getUTCFullYear(),
                today.getUTCMonth(),
                today.getUTCDate() - days,
            ));
            const targetIso = dateIso(target);
            const fromPoint = pickClosestHistory(history, targetIso);
            if (!fromPoint) return null;
            const fromMinor = fromPoint.netWorthMinor;
            const toMinor = netWorthMinor;
            const deltaMinor = toMinor - fromMinor;
            const deltaPct = fromMinor === 0 ? null : Number((((deltaMinor / Math.abs(fromMinor)) * 100).toFixed(1)));
            return { fromMinor, toMinor, deltaMinor, deltaPct };
        }

        return json({
            window,
            asOfDate,
            netWorthMinor,
            liquidMinor,
            debtMinor,
            currency: totalCurrency,
            history,
            change: {
                change7d: changeFor(7),
                change30d: changeFor(30),
                change90d: changeFor(90),
            },
            breakdown: {
                liquid: sortDescByBalance(liquidBreakdown),
                debt: sortDescByBalance(debtBreakdown),
            },
            historyAvailable: history.length >= 2,
            // true = netWorthMinor/liquidMinor/debtMinor + history are in `currency`
            // (profile currency). false = FX lookup failed; values are the legacy
            // raw cross-currency sum labelled with the most-frequent currency.
            fx_converted: fxConverted,
        }, 200, req);
    } catch (err) {
        console.error('[net-worth] error:', err instanceof Error ? err.message : err);
        if (err instanceof AuthError) return authErrorResponse(err, cors);
        return json({ error: err instanceof Error ? err.message : 'Internal error' }, 500, req);
    }
});
