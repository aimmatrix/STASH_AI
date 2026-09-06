// supabase/functions/notify-family-limits/index.ts
//
// Family Monitoring sweep: for every family link whose member has CONSENTED to
// monitoring, compare their period spend against each spending limit the family
// set and push once per (limit, period, threshold).
//
// Public HTTP endpoint, protected by:
//   Authorization: Bearer ${FAMILY_LIMITS_CRON_SECRET}
//   (assertCronAuth falls back to TRUELAYER_CRON_SECRET.)
//
// Consent is the gate, not the link: a link can be 'active' for chores while
// monitoring_consented_at is NULL. Only status='active' AND
// monitoring_consented_at IS NOT NULL is ever swept — a kid who never said yes,
// or who turned sharing back off, produces no reads and no pushes.
//
// Dedup lives in `family_limit_alerts` (UNIQUE(limit_id, period_start,
// threshold)), so a push is sent only for the row this run actually inserted.
// Crossing 100% inserts the 80% row too, silently: the "approaching" nudge is
// meaningless once the limit is blown, and without the row a later run would
// fire a stale one.
//
// Copy is English-only server-side, same as notify-chore: the client renders
// localised copy in-app, the push body is the only place the server speaks.
// No badge is set on these messages — the family app-icon badge belongs to
// notify-chore (items waiting on you), and a limit alert is not an action item.

import { createClient, type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { assertCronAuth } from '../_shared/cronAuth.ts';
import { sendPushAndReconcile, type ExpoPushMessage } from '../_shared/expoPush.ts';
import {
    computeLimitSpend,
    getPeriodWindow,
    type LimitPeriod,
    type SpendTransaction,
} from '../_shared/familyLimits.ts';

const ALLOWED_ORIGINS = [
    'https://stashai.co.uk',
    'https://www.stashai.co.uk',
    'http://localhost:8081',
    'http://localhost:19006',
];

/** Only these two thresholds exist; family_limit_alerts.threshold is a smallint. */
const APPROACHING_THRESHOLD = 80;
const EXCEEDED_THRESHOLD = 100;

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

interface LinkEmbed {
    id: string;
    parent_id: string;
    member_id: string;
    status: string | null;
    monitoring_consented_at: string | null;
}

interface LimitRow {
    id: string;
    link_id: string;
    category: string | null;
    period: string | null;
    limit_amount: number | string | null;
    currency_code: string | null;
    family_links: LinkEmbed | LinkEmbed[] | null;
}

interface TransactionRow extends SpendTransaction {
    created_at: string;
}

interface ProfileRow {
    id: string;
    nickname: string | null;
    username: string | null;
    full_name: string | null;
    /** The member's home currency — the money their limits are set in. */
    currency_code: string | null;
}

interface RunSummary {
    checked: number;
    alerts_sent: number;
    pushes_ok: number;
    errors: string[];
}

/** Same precedence the client (and notify-chore) uses for a person's display name. */
function displayName(p: { nickname?: string | null; username?: string | null; full_name?: string | null } | null): string {
    for (const candidate of [p?.nickname, p?.username, p?.full_name]) {
        const trimmed = (candidate ?? '').trim();
        if (trimmed) return trimmed;
    }
    return 'Someone';
}

/**
 * Plain `<amount> <CODE>` — same shape notify-chore's formatReward emits, and
 * deliberately no Intl/locale formatting server-side (the Arabic currency bidi
 * hazard lives in the client, which renders its own localised copy in-app).
 */
function formatMoney(amount: number, currency: string | null): string {
    const safe = Number.isFinite(amount) ? amount : 0;
    const text = Number.isInteger(safe) ? String(safe) : safe.toFixed(2);
    const code = (currency ?? '').trim();
    return code ? `${text} ${code}` : text;
}

function normalizeLink(row: LimitRow): LinkEmbed | null {
    const embed = Array.isArray(row.family_links) ? row.family_links[0] : row.family_links;
    return embed ?? null;
}

/**
 * Unknown/missing period → 'monthly'. lib/familyLimits.ts mapLimitRow now
 * defaults the same way — keep the two in lockstep, or a junk row is measured
 * over a week on the client and a month here.
 */
function normalizePeriod(period: string | null): LimitPeriod {
    return period === 'weekly' ? 'weekly' : 'monthly';
}

/** "overall" or the limit's category, for the push body. */
function scopeLabel(category: string | null): string {
    const trimmed = (category ?? '').trim();
    return trimmed || 'overall';
}

async function fetchActiveLimits(serviceClient: SupabaseClient): Promise<LimitRow[]> {
    const { data, error } = await serviceClient
        .from('family_spending_limits')
        .select(
            'id, link_id, category, period, limit_amount, currency_code, '
            + 'family_links!inner(id, parent_id, member_id, status, monitoring_consented_at)',
        )
        .eq('family_links.status', 'active')
        .not('family_links.monitoring_consented_at', 'is', null);

    if (error) throw new Error(`Failed to fetch family spending limits: ${error.message}`);
    return (data ?? []) as LimitRow[];
}

/**
 * The member's transactions from `sinceISO` onwards. Only the columns the spend
 * filter needs — bank_account_id / merchant / description feed the linked
 * credit-card-repayment exclusion in isCountableSpend, and bank_account_id +
 * currency_code the foreign-currency exclusion. None are ever surfaced.
 */
async function fetchMemberTransactions(
    serviceClient: SupabaseClient,
    memberId: string,
    sinceISO: string,
): Promise<TransactionRow[]> {
    const { data, error } = await serviceClient
        .from('transactions')
        .select('amount, category, created_at, bank_account_id, currency_code, merchant, description')
        .eq('user_id', memberId)
        .lt('amount', 0)
        .gte('created_at', sinceISO);

    if (error) throw new Error(`Failed to fetch transactions: ${error.message}`);
    return (data ?? []) as TransactionRow[];
}

async function fetchProfile(
    serviceClient: SupabaseClient,
    userId: string,
): Promise<ProfileRow | null> {
    const { data } = await serviceClient
        .from('profiles')
        .select('id, nickname, username, full_name, currency_code')
        .eq('id', userId)
        .maybeSingle();
    return (data ?? null) as ProfileRow | null;
}

async function fetchPushTokens(serviceClient: SupabaseClient, userId: string): Promise<string[]> {
    const { data, error } = await serviceClient
        .from('push_tokens')
        .select('token')
        .eq('user_id', userId);
    if (error) {
        console.warn('[notify-family-limits] token lookup failed:', error.message);
        return [];
    }
    return ((data ?? []) as { token: string }[]).map((row) => row.token);
}

/**
 * Claim a (limit, period, threshold) slot. Returns true only when THIS run
 * inserted the row — a duplicate means an earlier run already alerted and the
 * push must not be repeated.
 */
async function claimAlert(
    serviceClient: SupabaseClient,
    row: { limit_id: string; link_id: string; period_start: string; threshold: number },
): Promise<boolean> {
    const { data, error } = await serviceClient
        .from('family_limit_alerts')
        .upsert(row, { onConflict: 'limit_id,period_start,threshold', ignoreDuplicates: true })
        .select('id');

    if (error) {
        // Belt and braces: some PostgREST versions surface the ignored conflict
        // as a unique violation rather than an empty result.
        if (error.code === '23505') return false;
        throw new Error(`Failed to record limit alert: ${error.message}`);
    }
    return (data ?? []).length > 0;
}

async function runSweep(serviceClient: SupabaseClient, now: Date): Promise<RunSummary> {
    const summary: RunSummary = { checked: 0, alerts_sent: 0, pushes_ok: 0, errors: [] };

    const limits = await fetchActiveLimits(serviceClient);

    // Group by link so one member's transactions are read once per run.
    const byLink = new Map<string, { link: LinkEmbed; limits: LimitRow[] }>();
    for (const limit of limits) {
        const link = normalizeLink(limit);
        if (!link) continue;
        const bucket = byLink.get(link.id) ?? { link, limits: [] };
        bucket.limits.push(limit);
        byLink.set(link.id, bucket);
    }

    const messages: ExpoPushMessage[] = [];
    const tokenCache = new Map<string, string[]>();
    const tokensFor = async (userId: string): Promise<string[]> => {
        const cached = tokenCache.get(userId);
        if (cached) return cached;
        const tokens = await fetchPushTokens(serviceClient, userId);
        tokenCache.set(userId, tokens);
        return tokens;
    };
    // Family Monitoring is a Pro feature: the ask and the limit editor are both
    // gated, but a parent who lapses keeps their existing limit rows. Alerts are
    // the product, so they stop when the entitlement does. Cached per parent —
    // one parent can have several monitored members.
    const parentProCache = new Map<string, boolean>();
    const parentIsPro = async (parentId: string): Promise<boolean> => {
        const cached = parentProCache.get(parentId);
        if (cached !== undefined) return cached;
        const { data, error } = await serviceClient.rpc('_family_parent_is_pro', { p_user_id: parentId });
        if (error) {
            // FAIL OPEN. An entitlement-check outage silently killing every
            // family alert is far worse than a lapsed parent getting one more
            // push, so treat the parent as Pro and leave a breadcrumb.
            summary.errors.push(`pro check ${parentId}: ${error.message}`);
            parentProCache.set(parentId, true);
            return true;
        }
        const isPro = data === true;
        parentProCache.set(parentId, isPro);
        return isPro;
    };

    const queue = async (userId: string, title: string, body: string, linkId: string) => {
        for (const token of await tokensFor(userId)) {
            messages.push({
                to: token,
                sound: 'default',
                title,
                body,
                data: { type: 'family_monitor', link_id: linkId },
            });
        }
    };

    for (const { link, limits: linkLimits } of byLink.values()) {
        try {
            // Not Pro → this link's limits are not swept at all: no reads, no
            // pushes. The rows stay put so re-subscribing restores the alerts.
            if (!(await parentIsPro(link.parent_id))) continue;

            // Widest window any of this link's limits needs. Early in a month
            // the current week can start BEFORE the 1st, so take the earliest
            // of the windows actually in play rather than assuming month start.
            const windows = new Map<LimitPeriod, ReturnType<typeof getPeriodWindow>>();
            for (const limit of linkLimits) {
                const period = normalizePeriod(limit.period);
                if (!windows.has(period)) windows.set(period, getPeriodWindow(period, now));
            }
            const earliest = [...windows.values()]
                .reduce((min, w) => (w.start < min ? w.start : min), now);

            const transactions = await fetchMemberTransactions(
                serviceClient,
                link.member_id,
                earliest.toISOString(),
            );

            // Read once per link: the profile carries BOTH the display name for
            // the push copy and the home currency the spend maths needs, so it
            // can no longer be deferred until an alert actually fires.
            const memberProfile = await fetchProfile(serviceClient, link.member_id);
            const homeCurrency = memberProfile?.currency_code ?? null;
            const kidName = (): string => displayName(memberProfile);

            for (const limit of linkLimits) {
                summary.checked += 1;

                const limitAmount = Number(limit.limit_amount);
                if (!Number.isFinite(limitAmount) || limitAmount <= 0) continue;

                const period = normalizePeriod(limit.period);
                const window = windows.get(period)!;
                const inWindow = transactions.filter((tx) => {
                    const ts = Date.parse(tx.created_at);
                    return Number.isFinite(ts)
                        && ts >= window.start.getTime()
                        && ts < window.end.getTime();
                });

                const spent = computeLimitSpend({ category: limit.category }, inWindow, homeCurrency);
                const pct = (spent / limitAmount) * 100;
                if (pct < APPROACHING_THRESHOLD) continue;

                const scope = scopeLabel(limit.category);
                const over = pct >= EXCEEDED_THRESHOLD;

                // The claim happens BEFORE the push batch is sent, and that is
                // deliberate: if the batch later fails, this alert is lost
                // rather than retried. A missed heads-up beats duplicate pushes
                // to a parent (and to a kid being told twice they're capped).
                //
                // Always claim the 80 row. When already over, the claim is
                // silent — it exists purely so a later run can't fire a stale
                // "approaching" push for a period that is already blown.
                const claimed80 = await claimAlert(serviceClient, {
                    limit_id: limit.id,
                    link_id: link.id,
                    period_start: window.periodStartISO,
                    threshold: APPROACHING_THRESHOLD,
                });

                if (!over) {
                    if (!claimed80) continue;
                    summary.alerts_sent += 1;
                    await queue(
                        link.parent_id,
                        'Spending heads-up',
                        `${kidName()} has used ${Math.round(pct)}% of their ${scope} ${period} limit.`,
                        link.id,
                    );
                    // The MEMBER gets the 80% nudge too — a heads-up they can
                    // still act on is worth more than the 100% notice they
                    // can't. Same claimed row, so it can never fire twice.
                    await queue(
                        link.member_id,
                        'Heads-up on your limit',
                        `You've used ${Math.round(pct)}% of your ${scope} ${period} limit — ${formatMoney(Math.max(0, limitAmount - spent), limit.currency_code)} left.`,
                        link.id,
                    );
                    continue;
                }

                const claimed100 = await claimAlert(serviceClient, {
                    limit_id: limit.id,
                    link_id: link.id,
                    period_start: window.periodStartISO,
                    threshold: EXCEEDED_THRESHOLD,
                });
                if (!claimed100) continue;

                summary.alerts_sent += 1;
                const name = kidName();
                const amounts = `${formatMoney(spent, limit.currency_code)} of ${formatMoney(limitAmount, limit.currency_code)}`;
                await queue(
                    link.parent_id,
                    'Limit exceeded',
                    `${name} went over their ${scope} ${period} limit (${amounts}).`,
                    link.id,
                );
                await queue(
                    link.member_id,
                    'Limit reached',
                    `You've hit your ${scope} ${period} limit set with your family.`,
                    link.id,
                );
            }
        } catch (err) {
            // One bad link must never abort the sweep.
            const message = err instanceof Error ? err.message : String(err);
            summary.errors.push(`link ${link.id}: ${message}`);
        }
    }

    if (messages.length > 0) {
        try {
            const result = await sendPushAndReconcile(serviceClient, messages, 'notify-family-limits');
            summary.pushes_ok = result.okCount;
            if (result.okCount === 0) {
                console.error(`[notify-family-limits] no push ticket accepted (${result.deadTokens.length} dead token(s))`);
            }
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
        const unauthorized = await assertCronAuth(req, 'FAMILY_LIMITS_CRON_SECRET', 'notify-family-limits');
        if (unauthorized) return unauthorized;

        const serviceClient = createServiceClient();
        const summary = await runSweep(serviceClient, new Date());
        return json(summary, 200, req);
    } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        console.error('[notify-family-limits] run failed:', message);
        return json({ checked: 0, alerts_sent: 0, pushes_ok: 0, errors: [message] }, 500, req);
    }
});
