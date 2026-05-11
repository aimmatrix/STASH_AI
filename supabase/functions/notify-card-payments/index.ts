// supabase/functions/notify-card-payments/index.ts
//
// System-mode push notification fanout for upcoming credit-card minimum
// payments. Intended to be invoked by pg_cron once daily.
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

interface NotificationPrefRow {
    user_id: string;
    notify_card_due: boolean | null;
    card_due_lead_days: number[] | null;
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
    minimum_payment_minor: number | string | null;
    payment_due_date: string;
    account_number_last4: string | null;
    bank_connections: BankConnectionEmbed | BankConnectionEmbed[] | null;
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
    account: CardAccountRow;
    leadDays: number;
}

interface ClaimedCandidate extends Candidate {
    claimId: string;
}

interface ClaimResult {
    candidate: ClaimedCandidate | null;
    error: string | null;
}

interface ExpoPushMessage {
    to: string;
    sound: 'default';
    title: string;
    body: string;
    data: {
        type: 'card_due';
        accountId: string;
        leadDays: number;
    };
}

interface RunSummary {
    sent: number;
    skipped: number;
    errors: string[];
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

function todayUtcIso(): string {
    return new Date().toISOString().slice(0, 10);
}

function addUtcDays(dateIso: string, days: number): string {
    const [year, month, day] = dateIso.split('-').map(Number);
    const date = new Date(Date.UTC(year, month - 1, day + days));
    return date.toISOString().slice(0, 10);
}

function isValidLeadDay(value: unknown): value is number {
    return Number.isInteger(value) && (value as number) >= 0 && (value as number) <= 30;
}

export function formatDueLabel(daysUntilDue: number): string {
    if (daysUntilDue <= 0) return 'due today';
    if (daysUntilDue === 1) return 'due tomorrow';
    return `due in ${daysUntilDue} days`;
}

function titleForLeadDay(leadDays: number): string {
    if (leadDays <= 0) return 'Card payment due today';
    if (leadDays === 1) return 'Card payment due tomorrow';
    return `Card payment due in ${leadDays} days`;
}

function dueDateFriendly(dueDateIso: string, leadDays: number): string {
    if (leadDays <= 0) return 'today';
    if (leadDays === 1) return 'tomorrow';

    const [year, month, day] = dueDateIso.split('-').map(Number);
    const date = new Date(Date.UTC(year, month - 1, day));
    return `on ${new Intl.DateTimeFormat('en-GB', {
        day: 'numeric',
        month: 'short',
    }).format(date)}`;
}

function toMinorUnits(value: number | string | null): number {
    const amount = Number(value ?? 0);
    return Number.isFinite(amount) ? Math.max(0, Math.round(amount)) : 0;
}

function formatAmount(amountMinor: number, currencySymbol: string): string {
    const amount = amountMinor / 100;
    const formatted = new Intl.NumberFormat('en-GB', {
        minimumFractionDigits: amount % 1 === 0 ? 0 : 2,
        maximumFractionDigits: 2,
    }).format(amount);
    return `${currencySymbol}${formatted}`;
}

function institutionName(account: CardAccountRow): string {
    const embed = Array.isArray(account.bank_connections)
        ? account.bank_connections[0]
        : account.bank_connections;
    return embed?.institution_name?.trim() || 'Card';
}

function accountDisplayName(account: CardAccountRow): string {
    return account.card_name?.trim() ||
        account.account_name?.trim() ||
        'card';
}

function maskedLast4(account: CardAccountRow): string {
    const last4 = account.account_number_last4?.trim();
    return last4 ? ` •• ${last4}` : '';
}

export function filterUsersByLeadDays(
    prefs: NotificationPrefRow[],
    daysUntilDue: number,
): NotificationPrefRow[] {
    return prefs.filter((pref) => {
        if (pref.notify_card_due === false) return false;
        if (!Array.isArray(pref.card_due_lead_days)) return false;
        return pref.card_due_lead_days.includes(daysUntilDue);
    });
}

export function shouldSendForDedupeKey(args: {
    alreadyNotified: Array<{
        bank_account_id: string;
        payment_due_date: string;
        lead_days: number;
    }>;
    accountId: string;
    dueDate: string;
    leadDays: number;
}): boolean {
    return !args.alreadyNotified.some((row) =>
        row.bank_account_id === args.accountId &&
        row.payment_due_date === args.dueDate &&
        row.lead_days === args.leadDays
    );
}

function prefsByUser(prefs: NotificationPrefRow[]): Map<string, NotificationPrefRow> {
    return new Map(prefs.map((pref) => [pref.user_id, pref]));
}

function configuredLeadDays(prefs: NotificationPrefRow[]): number[] {
    return unique(
        prefs
            .filter((pref) => pref.notify_card_due !== false)
            .flatMap((pref) => pref.card_due_lead_days ?? [])
            .filter(isValidLeadDay),
    ).sort((a, b) => a - b);
}

function hasLeadDay(pref: NotificationPrefRow | undefined, leadDays: number): boolean {
    if (!pref || pref.notify_card_due === false) return false;
    return Array.isArray(pref.card_due_lead_days) && pref.card_due_lead_days.includes(leadDays);
}

async function fetchCardDuePrefs(serviceClient: SupabaseClient): Promise<NotificationPrefRow[]> {
    const { data, error } = await serviceClient
        .from('user_notification_prefs')
        .select('user_id, notify_card_due, card_due_lead_days')
        .eq('notify_card_due', true);

    if (error) {
        console.error('[card-payment-notify-failed] preference fetch failed:', error);
        throw new Error(`Failed to fetch notification preferences: ${error.message}`);
    }

    return (data ?? []) as NotificationPrefRow[];
}

async function fetchDueCards(
    serviceClient: SupabaseClient,
    targetDate: string,
): Promise<CardAccountRow[]> {
    const { data, error } = await serviceClient
        .from('bank_accounts')
        .select(
            'id, user_id, account_name, card_name, currency, minimum_payment_minor, payment_due_date, account_number_last4, bank_connections!inner(institution_name, status)',
        )
        .eq('account_type', 'CREDIT_CARD')
        .eq('is_hidden', false)
        .eq('payment_due_date', targetDate)
        .eq('bank_connections.status', 'active');

    if (error) {
        console.error('[card-payment-notify-failed] card scan failed:', {
            targetDate,
            error,
        });
        throw new Error(`Failed to scan due credit-card payments: ${error.message}`);
    }

    return (data ?? []) as CardAccountRow[];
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
        console.error('[card-payment-notify-failed] profile fetch failed:', error);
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
        console.error('[card-payment-notify-failed] push token fetch failed:', error);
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
): Promise<ClaimResult> {
    const { data, error } = await serviceClient
        .from('notified_card_payments')
        .insert({
            user_id: candidate.account.user_id,
            bank_account_id: candidate.account.id,
            payment_due_date: candidate.account.payment_due_date,
            lead_days: candidate.leadDays,
        })
        .select('id')
        .maybeSingle();

    if (error) {
        if (isDuplicateError(error)) return { candidate: null, error: null };

        console.error('[card-payment-notify-failed] notification claim failed:', {
            accountId: candidate.account.id,
            paymentDueDate: candidate.account.payment_due_date,
            leadDays: candidate.leadDays,
            error,
        });
        return {
            candidate: null,
            error: `Failed to claim ${candidate.account.id} ${candidate.account.payment_due_date} lead ${candidate.leadDays}: ${error.message}`,
        };
    }

    return {
        candidate: data?.id ? { ...candidate, claimId: data.id as string } : null,
        error: null,
    };
}

async function rollbackClaims(
    serviceClient: SupabaseClient,
    claimIds: string[],
): Promise<void> {
    if (claimIds.length === 0) return;

    const { error } = await serviceClient
        .from('notified_card_payments')
        .delete()
        .in('id', claimIds);

    if (error) {
        console.error('[card-payment-notify-failed] notification claim rollback failed:', error);
    }
}

async function sendExpoPush(messages: ExpoPushMessage[]): Promise<void> {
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
            console.error('[card-payment-notify-failed] Expo push failed:', errText);
            throw new Error('Expo push API error');
        }
    }
}

function buildMessages(
    candidates: ClaimedCandidate[],
    pushTokensByUser: Map<string, string[]>,
    profilesByUser: Map<string, ProfileRow>,
): ExpoPushMessage[] {
    const messages: ExpoPushMessage[] = [];

    for (const candidate of candidates) {
        const account = candidate.account;
        const tokens = pushTokensByUser.get(account.user_id) ?? [];
        const currencySymbol = profilesByUser.get(account.user_id)?.currency_symbol || DEFAULT_CURRENCY_SYMBOL;
        const minimumDue = formatAmount(toMinorUnits(account.minimum_payment_minor), currencySymbol);
        const institution = institutionName(account);
        const accountName = accountDisplayName(account);
        const last4 = maskedLast4(account);
        const dueDate = dueDateFriendly(account.payment_due_date, candidate.leadDays);

        for (const token of tokens) {
            messages.push({
                to: token,
                sound: 'default',
                title: titleForLeadDay(candidate.leadDays),
                body: `${institution} ${accountName}${last4}: ${minimumDue} minimum due ${dueDate}`,
                data: {
                    type: 'card_due',
                    accountId: account.id,
                    leadDays: candidate.leadDays,
                },
            });
        }
    }

    return messages;
}

async function collectCandidates(
    serviceClient: SupabaseClient,
    prefs: NotificationPrefRow[],
): Promise<Candidate[]> {
    const byUser = prefsByUser(prefs);
    const today = todayUtcIso();
    const candidates: Candidate[] = [];

    for (const leadDays of configuredLeadDays(prefs)) {
        const targetDate = addUtcDays(today, leadDays);
        const dueCards = await fetchDueCards(serviceClient, targetDate);

        for (const account of dueCards) {
            const pref = byUser.get(account.user_id);
            if (!hasLeadDay(pref, leadDays)) continue;
            candidates.push({ account, leadDays });
        }
    }

    return candidates;
}

async function runNotificationJob(serviceClient: SupabaseClient): Promise<RunSummary> {
    const summary: RunSummary = { sent: 0, skipped: 0, errors: [] };
    const prefs = await fetchCardDuePrefs(serviceClient);
    const candidates = await collectCandidates(serviceClient, prefs);
    const userIds = unique(candidates.map((candidate) => candidate.account.user_id));

    const [profilesByUser, pushTokensByUser] = await Promise.all([
        fetchProfiles(serviceClient, userIds),
        fetchPushTokens(serviceClient, userIds),
    ]);

    const candidatesWithTokens: Candidate[] = [];
    for (const candidate of candidates) {
        const tokens = pushTokensByUser.get(candidate.account.user_id) ?? [];
        if (tokens.length === 0) {
            summary.skipped += 1;
            continue;
        }
        candidatesWithTokens.push(candidate);
    }

    const claimed: ClaimedCandidate[] = [];
    for (const candidate of candidatesWithTokens) {
        const claim = await claimNotification(serviceClient, candidate);
        if (claim.candidate) {
            claimed.push(claim.candidate);
        } else {
            summary.skipped += 1;
            if (claim.error) summary.errors.push(claim.error);
        }
    }

    const messages = buildMessages(claimed, pushTokensByUser, profilesByUser);
    const claimIds = claimed.map((candidate) => candidate.claimId);

    try {
        await sendExpoPush(messages);
    } catch (err) {
        await rollbackClaims(serviceClient, claimIds);
        throw err;
    }

    summary.sent = messages.length;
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
        const message = getErrorMessage(err);
        console.error('[card-payment-notify-failed] run failed:', message);
        return json({ sent: 0, skipped: 0, errors: [message] }, 500, req);
    }
});
