// supabase/functions/notify-large-transaction/index.ts
//
// System-mode push notification fanout for newly inserted large outflow
// transactions. Intended to be invoked by pg_cron every 5 minutes.
//
// Public HTTP endpoint, protected by:
//   Authorization: Bearer ${TRUELAYER_CRON_SECRET}

import { createClient, type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2';

const ALLOWED_ORIGINS = [
    'https://stashai.app',
    'https://www.stashai.app',
    'http://localhost:8081',
    'http://localhost:19006',
];

const LOOKBACK_MINUTES = 7;
const DEFAULT_THRESHOLD_MINOR = 10_000;
const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';

// Mirror of lib/transactionFilters.ts::INTERNAL_TRANSFER_CATEGORIES (Deno
// workers can't import from the RN tree). Pot moves and goal contributions
// write audit-only rows whose destination is already deducted from spend
// totals; if we don't exclude them here, a £500 pot deposit fires a "large
// transaction" push.
const INTERNAL_TRANSFER_CATEGORIES = new Set(['Manual Stash', 'Goal']);

function getCorsHeaders(req?: Request) {
    const origin = req?.headers.get('Origin') ?? '';
    const allowedOrigin = ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
    return {
        'Access-Control-Allow-Origin': allowedOrigin,
        'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
    };
}

const json = (body: unknown, status = 200, req?: Request) =>
    new Response(JSON.stringify(body), {
        status,
        headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
    });

interface TransactionRow {
    id: string;
    user_id: string;
    amount: number | string;
    merchant: string | null;
    description: string | null;
    category: string | null;
    created_at: string;
}

interface NotificationPrefRow {
    user_id: string;
    large_txn_threshold_minor: number | string | null;
    notify_large_txn: boolean | null;
}

interface PushTokenRow {
    user_id: string;
    token: string;
}

interface ProfileRow {
    id: string;
    currency_symbol: string | null;
}

interface Candidate {
    transaction: TransactionRow;
    amountMinor: number;
    thresholdMinor: number;
}

interface ExpoPushMessage {
    to: string;
    sound: 'default';
    title: string;
    body: string;
    data: {
        transaction_id: string;
        type: 'large_transaction';
    };
}

function requireEnv(name: string): string {
    const value = Deno.env.get(name);
    if (!value) throw new Error(`${name} env var not set`);
    return value;
}

function createServiceClient(): SupabaseClient {
    return createClient(
        requireEnv('SUPABASE_URL'),
        requireEnv('SUPABASE_SERVICE_ROLE_KEY'),
        {
            auth: {
                persistSession: false,
                autoRefreshToken: false,
            },
        },
    );
}

function assertCronAuthorization(req: Request): Response | null {
    const expectedSecret = requireEnv('TRUELAYER_CRON_SECRET');
    const authHeader = req.headers.get('Authorization') ?? '';
    if (authHeader !== `Bearer ${expectedSecret}`) {
        return json({ error: 'Unauthorized' }, 401, req);
    }
    return null;
}

function getErrorMessage(err: unknown): string {
    return err instanceof Error ? err.message : String(err);
}

function isDuplicateError(error: { code?: string | null; message?: string | null }): boolean {
    return error.code === '23505' ||
        (error.message ?? '').toLowerCase().includes('duplicate key');
}

function toAmountMinor(amount: number | string): number {
    const value = Number(amount);
    if (!Number.isFinite(value)) return 0;
    return Math.round(Math.abs(value) * 100);
}

function thresholdFor(pref: NotificationPrefRow | undefined): number {
    const raw = pref?.large_txn_threshold_minor;
    const threshold = raw == null ? DEFAULT_THRESHOLD_MINOR : Number(raw);
    return Number.isFinite(threshold) && threshold > 0
        ? Math.round(threshold)
        : DEFAULT_THRESHOLD_MINOR;
}

function formatAmount(amountMinor: number, currencySymbol: string): string {
    const amount = amountMinor / 100;
    return `${currencySymbol}${amount.toLocaleString('en-GB', {
        minimumFractionDigits: amount % 1 === 0 ? 0 : 2,
        maximumFractionDigits: 2,
    })}`;
}

function transactionLabel(txn: TransactionRow): string {
    const merchant = txn.merchant?.trim();
    if (merchant) return merchant;

    const description = txn.description?.trim();
    if (description) return description;

    return 'A transaction';
}

async function fetchRecentOutflows(serviceClient: SupabaseClient): Promise<TransactionRow[]> {
    const sinceIso = new Date(Date.now() - LOOKBACK_MINUTES * 60_000).toISOString();
    const { data, error } = await serviceClient
        .from('transactions')
        .select('id, user_id, amount, merchant, description, category, created_at')
        .lt('amount', 0)
        .gte('created_at', sinceIso)
        .order('created_at', { ascending: true });

    if (error) {
        console.error('[large-txn-notify-failed] transaction scan failed:', error);
        throw new Error(`Failed to scan recent transactions: ${error.message}`);
    }

    return (data ?? []) as TransactionRow[];
}

async function fetchPrefs(
    serviceClient: SupabaseClient,
    userIds: string[],
): Promise<Map<string, NotificationPrefRow>> {
    if (userIds.length === 0) return new Map();

    const { data, error } = await serviceClient
        .from('user_notification_prefs')
        .select('user_id, large_txn_threshold_minor, notify_large_txn')
        .in('user_id', userIds);

    if (error) {
        console.error('[large-txn-notify-failed] preference fetch failed:', error);
        throw new Error(`Failed to fetch notification preferences: ${error.message}`);
    }

    return new Map((data ?? []).map((row) => {
        const pref = row as NotificationPrefRow;
        return [pref.user_id, pref];
    }));
}

async function fetchProfiles(
    serviceClient: SupabaseClient,
    userIds: string[],
): Promise<Map<string, ProfileRow>> {
    if (userIds.length === 0) return new Map();

    const { data, error } = await serviceClient
        .from('profiles')
        .select('id, currency_symbol')
        .in('id', userIds);

    if (error) {
        console.error('[large-txn-notify-failed] profile fetch failed:', error);
        throw new Error(`Failed to fetch profiles: ${error.message}`);
    }

    return new Map((data ?? []).map((row) => {
        const profile = row as ProfileRow;
        return [profile.id, profile];
    }));
}

async function fetchPushTokens(
    serviceClient: SupabaseClient,
    userIds: string[],
): Promise<Map<string, string[]>> {
    if (userIds.length === 0) return new Map();

    const { data, error } = await serviceClient
        .from('push_tokens')
        .select('user_id, token')
        .in('user_id', userIds);

    if (error) {
        console.error('[large-txn-notify-failed] push token fetch failed:', error);
        throw new Error(`Failed to fetch push tokens: ${error.message}`);
    }

    const byUser = new Map<string, string[]>();
    for (const row of (data ?? []) as PushTokenRow[]) {
        const tokens = byUser.get(row.user_id) ?? [];
        tokens.push(row.token);
        byUser.set(row.user_id, tokens);
    }
    return byUser;
}

async function claimNotification(
    serviceClient: SupabaseClient,
    candidate: Candidate,
): Promise<Candidate | null> {
    const { data, error } = await serviceClient
        .from('notified_transactions')
        .insert({ transaction_id: candidate.transaction.id })
        .select('transaction_id')
        .maybeSingle();

    if (error) {
        if (isDuplicateError(error)) return null;

        console.error('[large-txn-notify-failed] notification claim failed:', {
            transactionId: candidate.transaction.id,
            error,
        });
        return null;
    }

    return data ? candidate : null;
}

async function rollbackClaims(
    serviceClient: SupabaseClient,
    transactionIds: string[],
): Promise<void> {
    if (transactionIds.length === 0) return;

    const { error } = await serviceClient
        .from('notified_transactions')
        .delete()
        .in('transaction_id', transactionIds);

    if (error) {
        console.error('[large-txn-notify-failed] notification claim rollback failed:', error);
    }
}

async function sendExpoPush(messages: ExpoPushMessage[]): Promise<void> {
    if (messages.length === 0) return;

    const expoRes = await fetch(EXPO_PUSH_URL, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Accept': 'application/json',
            'Accept-Encoding': 'gzip, deflate',
        },
        body: JSON.stringify(messages),
    });

    if (!expoRes.ok) {
        const errText = await expoRes.text();
        console.error('[large-txn-notify-failed] Expo push failed:', errText);
        throw new Error('Expo push API error');
    }
}

function buildMessages(
    candidates: Candidate[],
    pushTokensByUser: Map<string, string[]>,
    profilesByUser: Map<string, ProfileRow>,
): ExpoPushMessage[] {
    const messages: ExpoPushMessage[] = [];

    for (const candidate of candidates) {
        const txn = candidate.transaction;
        const tokens = pushTokensByUser.get(txn.user_id) ?? [];
        const currencySymbol = profilesByUser.get(txn.user_id)?.currency_symbol || '£';
        const amount = formatAmount(candidate.amountMinor, currencySymbol);
        const label = transactionLabel(txn);

        for (const token of tokens) {
            messages.push({
                to: token,
                sound: 'default',
                title: 'Large transaction detected',
                body: `${label}: ${amount} left your account.`,
                data: {
                    transaction_id: txn.id,
                    type: 'large_transaction',
                },
            });
        }
    }

    return messages;
}

Deno.serve(async (req: Request) => {
    if (req.method === 'OPTIONS') {
        return new Response('ok', { headers: getCorsHeaders(req) });
    }
    if (req.method !== 'POST') {
        return json({ error: 'Method not allowed' }, 405, req);
    }

    try {
        const unauthorized = assertCronAuthorization(req);
        if (unauthorized) return unauthorized;

        const serviceClient = createServiceClient();
        const transactions = await fetchRecentOutflows(serviceClient);
        const userIds = Array.from(new Set(transactions.map((txn) => txn.user_id)));

        const [prefsByUser, profilesByUser, pushTokensByUser] = await Promise.all([
            fetchPrefs(serviceClient, userIds),
            fetchProfiles(serviceClient, userIds),
            fetchPushTokens(serviceClient, userIds),
        ]);

        const candidates = transactions.flatMap((txn): Candidate[] => {
            // Skip pot moves / goal contributions — audit-only rows whose
            // destination is already deducted from spend by the dashboard.
            if (txn.category && INTERNAL_TRANSFER_CATEGORIES.has(txn.category)) return [];

            const pref = prefsByUser.get(txn.user_id);
            if (pref?.notify_large_txn === false) return [];

            const thresholdMinor = thresholdFor(pref);
            const amountMinor = toAmountMinor(txn.amount);
            const amountValue = Number(txn.amount);
            const meetsThreshold = Number.isFinite(amountValue) &&
                amountValue <= -(thresholdMinor / 100);

            return meetsThreshold
                ? [{ transaction: txn, amountMinor, thresholdMinor }]
                : [];
        });

        const candidatesWithTokens = candidates.filter((candidate) =>
            (pushTokensByUser.get(candidate.transaction.user_id) ?? []).length > 0
        );

        const claimed: Candidate[] = [];
        for (const candidate of candidatesWithTokens) {
            const claimedCandidate = await claimNotification(serviceClient, candidate);
            if (claimedCandidate) claimed.push(claimedCandidate);
        }

        const messages = buildMessages(claimed, pushTokensByUser, profilesByUser);
        const claimedIds = claimed.map((candidate) => candidate.transaction.id);

        try {
            await sendExpoPush(messages);
        } catch (err) {
            await rollbackClaims(serviceClient, claimedIds);
            throw err;
        }

        return json({
            scanned: transactions.length,
            eligible: candidates.length,
            claimed: claimed.length,
            sent: messages.length,
        }, 200, req);
    } catch (err) {
        console.error('[large-txn-notify-failed] run failed:', getErrorMessage(err));
        return json({ error: getErrorMessage(err) }, 500, req);
    }
});
