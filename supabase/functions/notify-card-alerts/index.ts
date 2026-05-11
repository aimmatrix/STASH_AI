// supabase/functions/notify-card-alerts/index.ts
//
// System-mode push fanout for smart credit-card alerts:
// - utilization threshold breach
// - subscription price increase
// - overdue payment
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

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';
const EXPO_BATCH_SIZE = 100;
const DEFAULT_CURRENCY_SYMBOL = '£';
const SUB_PRICE_LOOKBACK_DAYS = 120;

type AlertType = 'utilization' | 'sub_price_increase' | 'overdue_payment';
type AlertSeverity = 'info' | 'warning' | 'critical';

interface NotificationPrefRow {
    user_id: string;
    notify_card_utilization: boolean | null;
    card_utilization_threshold: number | null;
    notify_sub_price_increase: boolean | null;
    sub_price_increase_pct: number | null;
    notify_overdue_payment: boolean | null;
}

interface BankConnectionEmbed {
    institution_name: string | null;
}

interface CardAccountRow {
    id: string;
    user_id: string;
    account_name: string | null;
    card_name: string | null;
    currency: string | null;
    balance_minor: number | string | null;
    credit_limit_minor: number | string | null;
    minimum_payment_minor: number | string | null;
    payment_due_date: string | null;
    bank_connections: BankConnectionEmbed | BankConnectionEmbed[] | null;
}

interface CardTransactionRow {
    id: string;
    user_id: string;
    bank_account_id: string;
    amount: number | string;
    merchant_name: string | null;
    merchant: string | null;
    description: string | null;
    transaction_date: string | null;
    created_at: string;
}

interface PushTokenRow {
    user_id: string;
    token: string;
}

interface ProfileRow {
    id: string;
    currency_symbol: string | null;
}

interface AlertInsert {
    user_id: string;
    bank_account_id: string;
    alert_type: AlertType;
    dedupe_key: string;
    severity: AlertSeverity;
    title: string;
    body: string;
    payload: Record<string, unknown>;
}

interface PushMessage {
    to: string;
    sound: 'default';
    title: string;
    body: string;
    data: Record<string, unknown>;
}

interface AlertCandidate {
    alert: AlertInsert;
}

interface RunSummary {
    sent: number;
    skipped: number;
    errors: string[];
    breakdown: Record<AlertType, number>;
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

const json = (body: unknown, status = 200, req?: Request) =>
    new Response(JSON.stringify(body), {
        status,
        headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
    });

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

function asNumber(value: number | string | null | undefined): number {
    const parsed = Number(value ?? 0);
    return Number.isFinite(parsed) ? parsed : 0;
}

function roundInt(value: number): number {
    return Math.round(value);
}

function toMinorFromAmount(amount: number | string): number {
    return roundInt(Math.abs(asNumber(amount)) * 100);
}

function isDuplicateError(error: { code?: string | null; message?: string | null }): boolean {
    return error.code === '23505' ||
        (error.message ?? '').toLowerCase().includes('duplicate key');
}

function unique<T>(values: T[]): T[] {
    return Array.from(new Set(values));
}

function chunkArray<T>(values: T[], size: number): T[][] {
    const chunks: T[][] = [];
    for (let i = 0; i < values.length; i += size) {
        chunks.push(values.slice(i, i + size));
    }
    return chunks;
}

function accountDisplayName(account: CardAccountRow): string {
    return account.card_name?.trim() || account.account_name?.trim() || 'Card';
}

function institutionName(account: CardAccountRow): string {
    const embed = Array.isArray(account.bank_connections)
        ? account.bank_connections[0]
        : account.bank_connections;
    return embed?.institution_name?.trim() || 'Card';
}

function formatAmount(amountMinor: number, currencySymbol: string): string {
    const amount = amountMinor / 100;
    const formatted = new Intl.NumberFormat('en-GB', {
        minimumFractionDigits: amount % 1 === 0 ? 0 : 2,
        maximumFractionDigits: 2,
    }).format(amount);
    return `${currencySymbol}${formatted}`;
}

function startDateIso(daysBack: number): string {
    return new Date(Date.now() - daysBack * 86400 * 1000).toISOString().slice(0, 10);
}

function isoWeekKey(date = new Date()): string {
    const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
    const day = d.getUTCDay() || 7;
    d.setUTCDate(d.getUTCDate() + 4 - day);
    const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
    const weekNo = Math.ceil((((d.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
    return `${d.getUTCFullYear()}-${String(weekNo).padStart(2, '0')}`;
}

function duePhrase(dueDateIso: string, now = new Date()): string {
    const [year, month, day] = dueDateIso.split('-').map(Number);
    const due = new Date(Date.UTC(year, month - 1, day));
    const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    const diffDays = Math.floor((today.getTime() - due.getTime()) / 86400000);

    if (diffDays <= 0) return 'today';
    if (diffDays === 1) return 'yesterday';
    if (diffDays <= 6) return `${diffDays} days ago`;
    return `on ${new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' }).format(due)}`;
}

function normalizeMerchant(txn: CardTransactionRow): { key: string; label: string } | null {
    const raw = txn.merchant_name?.trim() || txn.merchant?.trim();
    if (!raw) return null;
    return {
        key: raw.toLowerCase(),
        label: raw,
    };
}

async function fetchPrefs(serviceClient: SupabaseClient): Promise<Map<string, NotificationPrefRow>> {
    const { data, error } = await serviceClient
        .from('user_notification_prefs')
        .select(
            'user_id, notify_card_utilization, card_utilization_threshold, notify_sub_price_increase, sub_price_increase_pct, notify_overdue_payment',
        );

    if (error) throw new Error(`Failed to fetch notification preferences: ${error.message}`);

    return new Map((data ?? []).map((row) => {
        const pref = row as NotificationPrefRow;
        return [pref.user_id, pref];
    }));
}

async function fetchActiveCards(serviceClient: SupabaseClient): Promise<CardAccountRow[]> {
    const { data, error } = await serviceClient
        .from('bank_accounts')
        .select(
            'id, user_id, account_name, card_name, currency, balance_minor, credit_limit_minor, minimum_payment_minor, payment_due_date, bank_connections!inner(institution_name, status)',
        )
        .eq('account_type', 'CREDIT_CARD')
        .eq('is_hidden', false)
        .eq('bank_connections.status', 'active');

    if (error) throw new Error(`Failed to fetch active credit cards: ${error.message}`);
    return (data ?? []) as CardAccountRow[];
}

async function fetchCardTransactions(
    serviceClient: SupabaseClient,
    accountIds: string[],
): Promise<CardTransactionRow[]> {
    if (accountIds.length === 0) return [];

    const { data, error } = await serviceClient
        .from('transactions')
        .select('id, user_id, bank_account_id, amount, merchant_name, merchant, description, transaction_date, created_at')
        .in('bank_account_id', accountIds)
        .lt('amount', 0)
        .gte('transaction_date', startDateIso(SUB_PRICE_LOOKBACK_DAYS))
        .order('transaction_date', { ascending: true, nullsFirst: false })
        .order('created_at', { ascending: true });

    if (error) throw new Error(`Failed to fetch card transactions: ${error.message}`);
    return (data ?? []) as CardTransactionRow[];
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

    if (error) throw new Error(`Failed to fetch profiles: ${error.message}`);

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

    if (error) throw new Error(`Failed to fetch push tokens: ${error.message}`);

    const byUser = new Map<string, string[]>();
    for (const row of (data ?? []) as PushTokenRow[]) {
        const tokens = byUser.get(row.user_id) ?? [];
        tokens.push(row.token);
        byUser.set(row.user_id, tokens);
    }
    return byUser;
}

function buildUtilizationCandidates(
    cards: CardAccountRow[],
    prefsByUser: Map<string, NotificationPrefRow>,
    profilesByUser: Map<string, ProfileRow>,
): AlertCandidate[] {
    const candidates: AlertCandidate[] = [];
    const weekKey = isoWeekKey(new Date());

    for (const card of cards) {
        const pref = prefsByUser.get(card.user_id);
        if (pref?.notify_card_utilization === false) continue;

        const limitMinor = asNumber(card.credit_limit_minor);
        if (limitMinor <= 0) continue;

        const balanceMinor = Math.max(0, roundInt(asNumber(card.balance_minor)));
        const utilization = balanceMinor / limitMinor;
        const utilizationPct = utilization * 100;
        const threshold = Math.min(100, Math.max(50, roundInt(pref?.card_utilization_threshold ?? 90)));
        if (utilizationPct < threshold) continue;

        const bucket = Math.floor(utilization * 10);
        const dedupeKey = `${weekKey}|${bucket}`;
        const pctRounded = roundInt(utilizationPct);
        const currencySymbol = profilesByUser.get(card.user_id)?.currency_symbol || DEFAULT_CURRENCY_SYMBOL;

        candidates.push({
            alert: {
                user_id: card.user_id,
                bank_account_id: card.id,
                alert_type: 'utilization',
                dedupe_key: dedupeKey,
                severity: 'warning',
                title: 'Card near limit',
                body: `${institutionName(card)} ${accountDisplayName(card)} is at ${pctRounded}% used (${formatAmount(balanceMinor, currencySymbol)} of ${formatAmount(roundInt(limitMinor), currencySymbol)})`,
                payload: {
                    type: 'card_alert',
                    alertType: 'utilization',
                    accountId: card.id,
                    utilization,
                },
            },
        });
    }

    return candidates;
}

function buildSubPriceIncreaseCandidates(
    cardsById: Map<string, CardAccountRow>,
    transactions: CardTransactionRow[],
    prefsByUser: Map<string, NotificationPrefRow>,
    profilesByUser: Map<string, ProfileRow>,
): AlertCandidate[] {
    const byAccount = new Map<string, CardTransactionRow[]>();
    for (const txn of transactions) {
        const list = byAccount.get(txn.bank_account_id) ?? [];
        list.push(txn);
        byAccount.set(txn.bank_account_id, list);
    }

    const candidates: AlertCandidate[] = [];

    for (const [accountId, accountTxns] of byAccount.entries()) {
        const card = cardsById.get(accountId);
        if (!card) continue;

        const pref = prefsByUser.get(card.user_id);
        if (pref?.notify_sub_price_increase === false) continue;
        const thresholdPct = Math.min(100, Math.max(1, roundInt(pref?.sub_price_increase_pct ?? 10)));
        const currencySymbol = profilesByUser.get(card.user_id)?.currency_symbol || DEFAULT_CURRENCY_SYMBOL;

        const byMerchant = new Map<string, { label: string; txns: CardTransactionRow[] }>();
        for (const txn of accountTxns) {
            const merchant = normalizeMerchant(txn);
            if (!merchant) continue;
            const current = byMerchant.get(merchant.key) ?? { label: merchant.label, txns: [] };
            current.txns.push(txn);
            byMerchant.set(merchant.key, current);
        }

        for (const [merchantKey, merchantGroup] of byMerchant.entries()) {
            const txns = [...merchantGroup.txns].sort((a, b) => {
                const aDate = Date.parse(a.transaction_date ?? a.created_at);
                const bDate = Date.parse(b.transaction_date ?? b.created_at);
                return aDate - bDate;
            });
            if (txns.length < 3) continue;

            const latest = txns[txns.length - 1];
            const latestMinor = toMinorFromAmount(latest.amount);
            const prior = txns.slice(0, -1);

            const priorCounts = new Map<number, number>();
            for (const oldTxn of prior) {
                const amountMinor = toMinorFromAmount(oldTxn.amount);
                priorCounts.set(amountMinor, (priorCounts.get(amountMinor) ?? 0) + 1);
            }

            let baselineMinor: number | null = null;
            let baselineCount = 0;
            for (const [amountMinor, count] of priorCounts.entries()) {
                if (count >= 2 && (count > baselineCount || baselineMinor == null)) {
                    baselineMinor = amountMinor;
                    baselineCount = count;
                }
            }

            if (baselineMinor == null || baselineMinor <= 0) continue;
            if (latestMinor <= baselineMinor) continue;

            const increasePct = ((latestMinor - baselineMinor) / baselineMinor) * 100;
            if (increasePct < thresholdPct) continue;

            const pctRounded = roundInt(increasePct);
            candidates.push({
                alert: {
                    user_id: card.user_id,
                    bank_account_id: card.id,
                    alert_type: 'sub_price_increase',
                    dedupe_key: `${merchantKey}|${latestMinor}`,
                    severity: 'info',
                    title: 'Subscription price went up',
                    body: `${merchantGroup.label} on ${accountDisplayName(card)}: ${formatAmount(baselineMinor, currencySymbol)} → ${formatAmount(latestMinor, currencySymbol)} (+${pctRounded}%)`,
                    payload: {
                        type: 'card_alert',
                        alertType: 'sub_price_increase',
                        accountId: card.id,
                        merchant: merchantGroup.label,
                        oldAmount: baselineMinor / 100,
                        newAmount: latestMinor / 100,
                    },
                },
            });
        }
    }

    return candidates;
}

function buildOverdueCandidates(
    cards: CardAccountRow[],
    prefsByUser: Map<string, NotificationPrefRow>,
    profilesByUser: Map<string, ProfileRow>,
): AlertCandidate[] {
    const todayIso = new Date().toISOString().slice(0, 10);
    const candidates: AlertCandidate[] = [];

    for (const card of cards) {
        const pref = prefsByUser.get(card.user_id);
        if (pref?.notify_overdue_payment === false) continue;
        if (!card.payment_due_date || card.payment_due_date >= todayIso) continue;

        const minPaymentMinor = roundInt(asNumber(card.minimum_payment_minor));
        if (minPaymentMinor <= 0) continue;

        const currencySymbol = profilesByUser.get(card.user_id)?.currency_symbol || DEFAULT_CURRENCY_SYMBOL;
        candidates.push({
            alert: {
                user_id: card.user_id,
                bank_account_id: card.id,
                alert_type: 'overdue_payment',
                dedupe_key: card.payment_due_date,
                severity: 'critical',
                title: 'Card payment overdue',
                body: `${institutionName(card)} ${accountDisplayName(card)}: ${formatAmount(minPaymentMinor, currencySymbol)} minimum was due ${duePhrase(card.payment_due_date)}.`,
                payload: {
                    type: 'card_alert',
                    alertType: 'overdue_payment',
                    accountId: card.id,
                    dueDate: card.payment_due_date,
                },
            },
        });
    }

    return candidates;
}

async function insertAlert(serviceClient: SupabaseClient, alert: AlertInsert): Promise<boolean> {
    const { data, error } = await serviceClient
        .from('card_alerts')
        .insert(alert)
        .select('id')
        .maybeSingle();

    if (error) {
        if (isDuplicateError(error)) return false;
        throw new Error(`Failed to insert ${alert.alert_type} alert: ${error.message}`);
    }

    return !!data;
}

async function sendExpoPush(messages: PushMessage[]): Promise<void> {
    if (messages.length === 0) return;

    for (const batch of chunkArray(messages, EXPO_BATCH_SIZE)) {
        const expoRes = await fetch(EXPO_PUSH_URL, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Accept': 'application/json',
                'Accept-Encoding': 'gzip, deflate',
            },
            body: JSON.stringify(batch),
        });

        if (!expoRes.ok) {
            const errText = await expoRes.text();
            throw new Error(`Expo push API error: ${errText}`);
        }
    }
}

async function runNotificationJob(serviceClient: SupabaseClient): Promise<RunSummary> {
    const summary: RunSummary = {
        sent: 0,
        skipped: 0,
        errors: [],
        breakdown: {
            utilization: 0,
            sub_price_increase: 0,
            overdue_payment: 0,
        },
    };

    const prefsByUser = await fetchPrefs(serviceClient);
    const cards = await fetchActiveCards(serviceClient);
    const cardsById = new Map(cards.map((card) => [card.id, card]));

    const userIds = unique(cards.map((card) => card.user_id));
    const [profilesByUser, pushTokensByUser, cardTransactions] = await Promise.all([
        fetchProfiles(serviceClient, userIds),
        fetchPushTokens(serviceClient, userIds),
        fetchCardTransactions(serviceClient, Array.from(cardsById.keys())),
    ]);

    const candidates: AlertCandidate[] = [
        ...buildUtilizationCandidates(cards, prefsByUser, profilesByUser),
        ...buildSubPriceIncreaseCandidates(cardsById, cardTransactions, prefsByUser, profilesByUser),
        ...buildOverdueCandidates(cards, prefsByUser, profilesByUser),
    ];

    const pushMessages: PushMessage[] = [];

    for (const candidate of candidates) {
        const alert = candidate.alert;
        try {
            const inserted = await insertAlert(serviceClient, alert);
            if (!inserted) {
                summary.skipped += 1;
                continue;
            }

            summary.breakdown[alert.alert_type] += 1;

            const tokens = pushTokensByUser.get(alert.user_id) ?? [];
            if (tokens.length === 0) {
                summary.skipped += 1;
                continue;
            }

            for (const token of tokens) {
                pushMessages.push({
                    to: token,
                    sound: 'default',
                    title: alert.title,
                    body: alert.body,
                    data: alert.payload,
                });
            }
        } catch (err) {
            summary.errors.push(err instanceof Error ? err.message : String(err));
        }
    }

    if (pushMessages.length > 0) {
        try {
            await sendExpoPush(pushMessages);
            summary.sent = pushMessages.length;
        } catch (err) {
            summary.errors.push(err instanceof Error ? err.message : String(err));
        }
    }

    return summary;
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
        const summary = await runNotificationJob(serviceClient);
        return json(summary, 200, req);
    } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        console.error('[notify-card-alerts] run failed:', message);
        return json({
            sent: 0,
            skipped: 0,
            errors: [message],
            breakdown: { utilization: 0, sub_price_increase: 0, overdue_payment: 0 },
        }, 500, req);
    }
});
