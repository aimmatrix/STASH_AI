// supabase/functions/notify-merchant-nudge/index.ts
//
// Weekly cron: compute the top "smart swap" merchant nudge per user (server-side,
// same deterministic logic as lib/merchantInsights.ts) and send ONE Expo push.
// Deduped via merchant_nudge_log — no user pushed more than once per ~28 days.
// Localized copy × 8 langs (en/ar/de/es/fr/it/nl/tr).
//
// Cron schedule: Sunday 18:00 UTC (see migration 20260621000001_merchant_nudge_push.sql)
// Auth: Authorization: Bearer ${TRUELAYER_CRON_SECRET}  (same shared cron secret)
// Deploy with verify_jwt=false (cron-secret protected, same as other notify-* fns).

import { createClient, type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { findTopMerchantNudge, type MerchantTxn } from '../_shared/merchantNudge.ts';

// ─── Constants ────────────────────────────────────────────────────────────────

const ALLOWED_ORIGINS = [
    'https://stashai.app',
    'https://www.stashai.app',
    'http://localhost:8081',
    'http://localhost:19006',
];

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';
const EXPO_BATCH_SIZE = 100;

/** Cap per cron run — protects against an unexpectedly large eligible set. */
const MAX_USERS_PER_RUN = 1000;

/** Cooldown window in days — a user won't receive this push more often than this. */
const NUDGE_COOLDOWN_DAYS = 28;

// ─── Localized push copy ──────────────────────────────────────────────────────
//
// Placeholders: {category}, {pricier}, {cheaper}, {saving}, {symbol}
// NOTE: The in-app per-category opt-out (lib/merchantNudgeState.ts, AsyncStorage
// device-local) is SEPARATE from this server channel. A future bridge could sync
// the in-app opt-out to profiles.merchant_nudge_push_enabled — out of scope here.

interface PushCopy {
    title: string;
    body: string;
}

const MERCHANT_PUSH_COPY: Record<string, PushCopy> = {
    en: {
        title: '💸 A cheaper option for {category}',
        body: 'You spend more at {pricier} than {cheaper} — switching could save about {symbol}{saving}/month.',
    },
    ar: {
        title: '💸 خيار أرخص لـ {category}',
        body: 'أنت تنفق أكثر في {pricier} مقارنةً بـ {cheaper} — التحويل قد يوفر لك حوالي {symbol}{saving} شهريًا.',
    },
    de: {
        title: '💸 Günstigere Option für {category}',
        body: 'Du gibst bei {pricier} mehr aus als bei {cheaper} — ein Wechsel könnte dir rund {symbol}{saving}/Monat sparen.',
    },
    es: {
        title: '💸 Una opción más barata para {category}',
        body: 'Gastas más en {pricier} que en {cheaper} — cambiar podría ahorrarte unos {symbol}{saving}/mes.',
    },
    fr: {
        title: '💸 Une option moins chère pour {category}',
        body: 'Tu dépenses plus chez {pricier} que chez {cheaper} — changer pourrait t\'économiser environ {symbol}{saving}/mois.',
    },
    it: {
        title: '💸 Un\'opzione più economica per {category}',
        body: 'Spendi di più da {pricier} rispetto a {cheaper} — cambiare potrebbe farti risparmiare circa {symbol}{saving}/mese.',
    },
    nl: {
        title: '💸 Een goedkopere optie voor {category}',
        body: 'Je geeft meer uit bij {pricier} dan bij {cheaper} — overstappen kan je zo\'n {symbol}{saving}/maand besparen.',
    },
    tr: {
        title: '💸 {category} için daha ucuz bir seçenek',
        body: '{pricier}\'da {cheaper}\'a göre daha fazla harcıyorsun — geçmek aylık yaklaşık {symbol}{saving} tasarruf ettirebilir.',
    },
};

function interpolateCopy(template: string, vars: Record<string, string>): string {
    return template.replace(/\{(\w+)\}/g, (_, key) => vars[key] ?? `{${key}}`);
}

// Localized group label for the {category} slot, keyed by language then by the
// English group label returned by findTopMerchantNudge ('supermarket'/'coffee'/
// 'takeaway'). Falls back to the English label when a translation is missing.
const MERCHANT_LABEL_I18N: Record<string, Record<string, string>> = {
    ar: { supermarket: 'سوبر ماركت', coffee: 'قهوة', takeaway: 'طلبات الطعام' },
    de: { supermarket: 'Supermarkt', coffee: 'Kaffee', takeaway: 'Lieferdienst' },
    es: { supermarket: 'supermercado', coffee: 'café', takeaway: 'comida a domicilio' },
    fr: { supermarket: 'supermarché', coffee: 'café', takeaway: 'livraison de repas' },
    it: { supermarket: 'supermercato', coffee: 'caffè', takeaway: 'consegna cibo' },
    nl: { supermarket: 'supermarkt', coffee: 'koffie', takeaway: 'maaltijdbezorging' },
    tr: { supermarket: 'market', coffee: 'kahve', takeaway: 'yemek siparişi' },
};

function buildPushCopy(
    language: string | null,
    category: string,
    pricier: string,
    cheaper: string,
    saving: number,
    currencySymbol: string,
): { title: string; body: string } {
    const lang = language && MERCHANT_PUSH_COPY[language] ? language : 'en';
    const template = MERCHANT_PUSH_COPY[lang];
    const localizedCategory = MERCHANT_LABEL_I18N[lang]?.[category] ?? category;
    const vars = {
        category: localizedCategory,
        pricier,
        cheaper,
        saving: saving.toFixed(0),
        symbol: currencySymbol,
    };
    return {
        title: interpolateCopy(template.title, vars),
        body: interpolateCopy(template.body, vars),
    };
}

// ─── Helpers (verbatim copies from lifecycle-push/index.ts) ──────────────────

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

// deno-lint-ignore no-unused-vars
function optionalEnv(name: string): string | null {
    const value = Deno.env.get(name);
    return value && value.length > 0 ? value : null;
}

function createServiceClient(): SupabaseClient {
    return createClient(
        requireEnv('SUPABASE_URL'),
        requireEnv('SUPABASE_SERVICE_ROLE_KEY'),
        { auth: { persistSession: false, autoRefreshToken: false } },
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

function chunkArray<T>(values: T[], size: number): T[][] {
    const chunks: T[][] = [];
    for (let i = 0; i < values.length; i += size) chunks.push(values.slice(i, i + size));
    return chunks;
}

// ─── Expo push (verbatim from lifecycle-push/index.ts) ────────────────────────

interface ExpoPushMessage {
    to: string;
    sound: 'default';
    title: string;
    body: string;
    data: { type: 'merchant_nudge'; category: string; target: string };
}

async function sendExpoPush(messages: ExpoPushMessage[]): Promise<void> {
    if (messages.length === 0) return;
    for (const batch of chunkArray(messages, EXPO_BATCH_SIZE)) {
        const res = await fetch(EXPO_PUSH_URL, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Accept': 'application/json',
                'Accept-Encoding': 'gzip, deflate',
            },
            body: JSON.stringify(batch),
        });
        if (!res.ok) {
            const errText = await res.text();
            console.error('[notify-merchant-nudge] Expo push failed:', errText);
            throw new Error('Expo push API error');
        }
    }
}

// ─── Eligible-user resolution ─────────────────────────────────────────────────

interface EligibleUser {
    user_id: string;
    language: string | null;
    currency_symbol: string | null;
    /** Per-category "Don't show these again" opt-outs, mirrored from the
     *  in-app card via profiles.merchant_nudge_opt_out (lib/merchantNudgeState). */
    category_opt_out: string[];
}

async function fetchEligibleUsers(serviceClient: SupabaseClient, now: Date): Promise<EligibleUser[]> {
    const cooldownSince = new Date(now.getTime() - NUDGE_COOLDOWN_DAYS * 24 * 60 * 60 * 1000).toISOString();

    // 1. All users with push tokens (distinct user_ids)
    const { data: tokenRows, error: tokErr } = await serviceClient
        .from('push_tokens')
        .select('user_id');
    if (tokErr) throw new Error(`push_tokens fetch failed: ${tokErr.message}`);
    const allTokenUserIds = [...new Set((tokenRows ?? []).map((r: { user_id: string }) => r.user_id))];

    if (allTokenUserIds.length === 0) return [];

    // 2. Users with a nudge log row in the last 28 days (cooldown)
    const { data: recentLogRows, error: logErr } = await serviceClient
        .from('merchant_nudge_log')
        .select('user_id')
        .gte('sent_at', cooldownSince);
    if (logErr) throw new Error(`merchant_nudge_log fetch failed: ${logErr.message}`);
    const recentlyNudged = new Set((recentLogRows ?? []).map((r: { user_id: string }) => r.user_id));

    // 3. Users who have opted out of this push channel
    const { data: optOutRows, error: optErr } = await serviceClient
        .from('profiles')
        .select('id')
        .eq('merchant_nudge_push_enabled', false);
    if (optErr) throw new Error(`profiles opt-out fetch failed: ${optErr.message}`);
    const optedOut = new Set((optOutRows ?? []).map((r: { id: string }) => r.id));

    // Set-difference: eligible = has token && not in cooldown && not opted out
    const eligibleIds = allTokenUserIds.filter(
        (uid) => !recentlyNudged.has(uid) && !optedOut.has(uid),
    );

    if (eligibleIds.length === 0) return [];

    // Cap the batch
    const cappedIds = eligibleIds.slice(0, MAX_USERS_PER_RUN);
    if (eligibleIds.length > MAX_USERS_PER_RUN) {
        console.log(`[notify-merchant-nudge] eligible set capped ${eligibleIds.length} → ${MAX_USERS_PER_RUN}`);
    }

    // 4. Fetch language + currency_symbol + per-category opt-outs from profiles
    //    (batched in one query)
    const { data: profileRows, error: profErr } = await serviceClient
        .from('profiles')
        .select('id, language, currency_symbol, merchant_nudge_opt_out')
        .in('id', cappedIds);
    if (profErr) throw new Error(`profiles fetch failed: ${profErr.message}`);

    const profileMap = new Map<string, { language: string | null; currency_symbol: string | null; category_opt_out: string[] }>();
    for (const p of (profileRows ?? []) as { id: string; language: string | null; currency_symbol: string | null; merchant_nudge_opt_out: string[] | null }[]) {
        profileMap.set(p.id, {
            language: p.language,
            currency_symbol: p.currency_symbol,
            category_opt_out: Array.isArray(p.merchant_nudge_opt_out) ? p.merchant_nudge_opt_out : [],
        });
    }

    return cappedIds.map((uid) => {
        const p = profileMap.get(uid);
        return {
            user_id: uid,
            language: p?.language ?? null,
            currency_symbol: p?.currency_symbol ?? null,
            category_opt_out: p?.category_opt_out ?? [],
        };
    });
}

// ─── Per-user push-token fetch ────────────────────────────────────────────────

async function fetchPushTokensForUsers(
    serviceClient: SupabaseClient,
    userIds: string[],
): Promise<Map<string, string[]>> {
    if (userIds.length === 0) return new Map();
    const { data, error } = await serviceClient
        .from('push_tokens')
        .select('user_id, token')
        .in('user_id', userIds);
    if (error) throw new Error(`push_tokens fetch failed: ${error.message}`);
    const byUser = new Map<string, string[]>();
    for (const row of (data ?? []) as { user_id: string; token: string }[]) {
        const tokens = byUser.get(row.user_id) ?? [];
        tokens.push(row.token);
        byUser.set(row.user_id, tokens);
    }
    return byUser;
}

// ─── Claim / rollback (mirrors lifecycle-push dedup pattern) ─────────────────

async function claimNudge(
    serviceClient: SupabaseClient,
    userId: string,
    category: string,
    estSaving: number,
): Promise<{ claimed: boolean; claimId: string | null; error: string | null }> {
    const { data, error } = await serviceClient
        .from('merchant_nudge_log')
        .insert({ user_id: userId, category, est_saving: estSaving })
        .select('id')
        .maybeSingle();
    if (error) {
        if (isDuplicateError(error)) return { claimed: false, claimId: null, error: null };
        return { claimed: false, claimId: null, error: `claim nudge for ${userId}: ${error.message}` };
    }
    return { claimed: true, claimId: (data?.id as string) ?? null, error: null };
}

async function releaseNudgeClaim(serviceClient: SupabaseClient, claimId: string): Promise<void> {
    const { error } = await serviceClient.from('merchant_nudge_log').delete().eq('id', claimId);
    if (error) console.error('[notify-merchant-nudge] claim rollback failed:', error);
}

// ─── Run summary ──────────────────────────────────────────────────────────────

interface RunSummary {
    scanned: number;
    candidates: number;
    pushed: number;
    skipped: number;
    errors: string[];
}

// ─── Main job ─────────────────────────────────────────────────────────────────

async function runMerchantNudgeJob(serviceClient: SupabaseClient): Promise<RunSummary> {
    const now = new Date();
    const summary: RunSummary = { scanned: 0, candidates: 0, pushed: 0, skipped: 0, errors: [] };

    // Step 1: Resolve eligible users (has push token, not in 28-day cooldown, not opted out)
    const eligibleUsers = await fetchEligibleUsers(serviceClient, now);
    summary.scanned = eligibleUsers.length;
    if (eligibleUsers.length === 0) return summary;

    const userIds = eligibleUsers.map((u) => u.user_id);
    const pushTokensByUser = await fetchPushTokensForUsers(serviceClient, userIds);

    // Cutoff for the 90-day transaction window
    const windowStart = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000).toISOString();

    for (const user of eligibleUsers) {
        const tokens = pushTokensByUser.get(user.user_id) ?? [];
        if (tokens.length === 0) {
            summary.skipped += 1;
            continue;
        }

        // Step 2: Fetch last-90d expense transactions for this user
        const { data: txnRows, error: txnErr } = await serviceClient
            .from('transactions')
            .select('merchant, category, amount, created_at')
            .eq('user_id', user.user_id)
            .eq('type', 'expense')
            .gte('created_at', windowStart)
            .limit(1000);

        if (txnErr) {
            summary.errors.push(`txn fetch for ${user.user_id}: ${txnErr.message}`);
            continue;
        }

        const txns: MerchantTxn[] = (txnRows ?? []).map(
            (r: { merchant: string; category: string | null; amount: number; created_at: string }) => ({
                merchant: r.merchant ?? '',
                category: r.category ?? 'Other',
                amount: Math.abs(r.amount),
                date: r.created_at,
            }),
        );

        // Step 3: Compute top nudge (deterministic — same logic as client lib)
        const nudge = findTopMerchantNudge(txns, now);
        if (!nudge) {
            summary.skipped += 1;
            continue;
        }

        // Step 3b: honor the in-app "Don't show these again" per-category
        // opt-out (profiles.merchant_nudge_opt_out — same group label the
        // client card writes). Case-insensitive to be safe across versions.
        const nudgeCategoryLc = nudge.category.trim().toLowerCase();
        if (user.category_opt_out.some((c) => c.trim().toLowerCase() === nudgeCategoryLc)) {
            summary.skipped += 1;
            continue;
        }

        summary.candidates += 1;

        // Step 4: Claim before send (dedup via merchant_nudge_log)
        const claim = await claimNudge(serviceClient, user.user_id, nudge.category, nudge.estMonthlySaving);
        if (!claim.claimed) {
            if (claim.error) summary.errors.push(claim.error);
            else summary.skipped += 1;
            continue;
        }

        // Step 5: Build localized copy and send push
        const symbol = user.currency_symbol ?? '£';
        const copy = buildPushCopy(
            user.language,
            nudge.category,
            nudge.pricier,
            nudge.cheaper,
            nudge.estMonthlySaving,
            symbol,
        );

        const messages: ExpoPushMessage[] = tokens.map((token) => ({
            to: token,
            sound: 'default',
            title: copy.title,
            body: copy.body,
            data: { type: 'merchant_nudge', category: nudge.category, target: 'audit' },
        }));

        try {
            await sendExpoPush(messages);
            summary.pushed += 1;
        } catch (err) {
            // Rollback claim so we can retry next run
            if (claim.claimId) await releaseNudgeClaim(serviceClient, claim.claimId);
            summary.errors.push(`push for ${user.user_id}: ${getErrorMessage(err)}`);
        }
    }

    return summary;
}

// ─── Entry point ─────────────────────────────────────────────────────────────

Deno.serve(async (req: Request) => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: getCorsHeaders(req) });
    if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405, req);

    try {
        const unauthorized = assertCronAuthorization(req);
        if (unauthorized) return unauthorized;

        const serviceClient = createServiceClient();
        const summary = await runMerchantNudgeJob(serviceClient);
        return json(summary, 200, req);
    } catch (err) {
        const message = getErrorMessage(err);
        console.error('[notify-merchant-nudge] run failed:', message);
        return json({ scanned: 0, candidates: 0, pushed: 0, skipped: 0, errors: [message] }, 500, req);
    }
});
