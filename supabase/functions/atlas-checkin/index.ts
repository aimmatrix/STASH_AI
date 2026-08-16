// supabase/functions/atlas-checkin/index.ts
//
// Weekly cron: find the single strongest recurring merchant HABIT per user
// (~£15 at Tesco every other week), write an `atlas_checkins` row, and send ONE
// Expo push that deep-links into the Atlas chat to break it down.
//
// Deliberately the counterpart to notify-merchant-nudge: that one says "shop
// somewhere cheaper", this one says "let's look at what you actually buy".
// Localized copy × 8 langs (en/ar/de/es/fr/it/nl/tr).
//
// Cron schedule: Sunday 19:00 UTC — one hour AFTER notify-merchant-nudge, which
// matters because the two share a cooldown (see COOLDOWN below).
// Auth: Authorization: Bearer ${ATLAS_CHECKIN_CRON_SECRET}
// Kill switch: ATLAS_CHECKIN_ENABLED must be 'true' (default OFF).
// Deploy with verify_jwt=false — declared in supabase/config.toml, because an
// UNDECLARED function deploys with verify_jwt=true and the gateway then 401s
// every cron-secret caller before the code runs.

import { createClient, type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { assertCronAuth } from '../_shared/cronAuth.ts';
import {
    pickBestAtlasCheckin,
    WINDOW_DAYS as TXN_WINDOW_DAYS,
    type CheckinTxn,
    type CheckinCandidate,
} from '../_shared/atlasCheckinDetect.ts';
import { sendPushAndReconcile } from '../_shared/expoPush.ts';

// ─── Constants ────────────────────────────────────────────────────────────────

const ALLOWED_ORIGINS = [
    'https://stashai.app',
    'https://www.stashai.app',
    'http://localhost:8081',
    'http://localhost:19006',
];

/** Cap per cron run — protects against an unexpectedly large eligible set. */
const MAX_USERS_PER_RUN = 500;

/**
 * Cross-system cooldown, in days. A user is skipped when EITHER a prior
 * atlas_checkins row OR any merchant_nudge_log row falls inside this window,
 * and a merchant_nudge_log row is written after every send. Net effect: at most
 * ONE "here's something about your spending" push per user per 28 days across
 * BOTH this function and the live notify-merchant-nudge cron.
 */
const CHECKIN_COOLDOWN_DAYS = 28;

/**
 * merchant_nudge_log.category value written by THIS function.
 *
 * Safe because merchant_nudge_log has no unique constraint on (user_id, category)
 * — see 20260621000001_merchant_nudge_push.sql: a plain PK on id plus a
 * non-unique index on (user_id, sent_at DESC). notify-merchant-nudge reads the
 * table by `sent_at >= cutoff` only and never filters on category, so a
 * namespaced value suppresses it correctly while keeping the two sources
 * distinguishable in the log.
 */
const NUDGE_LOG_CATEGORY = 'atlas_checkin';

// ─── Localized push copy ──────────────────────────────────────────────────────
//
// Placeholders: {symbol}, {amount}, {merchant}, {cadence}
// Tone: curious, never judgmental — this is an invitation to look, not a telling-off.
// Language keys match _shared/merchantNudge push copy exactly (en/ar/de/es/fr/it/nl/tr).

interface PushCopy {
    title: string;
    body: string;
}

const CHECKIN_PUSH_COPY: Record<string, PushCopy> = {
    en: {
        title: 'Atlas noticed something 👀',
        body: "You've spent about {symbol}{amount} at {merchant} {cadence}. Tap to break it down.",
    },
    ar: {
        title: 'أطلس لاحظ شيئًا 👀',
        body: 'أنفقت حوالي {symbol}{amount} في {merchant} {cadence}. اضغط لتفصيلها.',
    },
    de: {
        title: 'Atlas ist etwas aufgefallen 👀',
        body: 'Du gibst {cadence} rund {symbol}{amount} bei {merchant} aus. Tippe für die Details.',
    },
    es: {
        title: 'Atlas ha notado algo 👀',
        body: 'Has gastado unos {symbol}{amount} en {merchant} {cadence}. Toca para desglosarlo.',
    },
    fr: {
        title: 'Atlas a remarqué quelque chose 👀',
        body: 'Tu dépenses environ {symbol}{amount} chez {merchant} {cadence}. Touche pour voir le détail.',
    },
    it: {
        title: 'Atlas ha notato una cosa 👀',
        body: 'Spendi circa {symbol}{amount} da {merchant} {cadence}. Tocca per vedere i dettagli.',
    },
    nl: {
        title: 'Atlas zag iets 👀',
        body: 'Je geeft {cadence} zo\'n {symbol}{amount} uit bij {merchant}. Tik om het uit te splitsen.',
    },
    tr: {
        title: 'Atlas bir şey fark etti 👀',
        body: '{merchant} mağazasında {cadence} yaklaşık {symbol}{amount} harcıyorsun. Ayrıntılar için dokun.',
    },
};

/** Localized {cadence} phrase, keyed by language then cadence. */
const CADENCE_I18N: Record<string, Record<string, string>> = {
    en: { weekly: 'every week', biweekly: 'every other week', monthly: 'every month' },
    ar: { weekly: 'كل أسبوع', biweekly: 'كل أسبوعين', monthly: 'كل شهر' },
    de: { weekly: 'jede Woche', biweekly: 'alle zwei Wochen', monthly: 'jeden Monat' },
    es: { weekly: 'cada semana', biweekly: 'cada dos semanas', monthly: 'cada mes' },
    fr: { weekly: 'chaque semaine', biweekly: 'toutes les deux semaines', monthly: 'chaque mois' },
    it: { weekly: 'ogni settimana', biweekly: 'ogni due settimane', monthly: 'ogni mese' },
    nl: { weekly: 'elke week', biweekly: 'om de week', monthly: 'elke maand' },
    tr: { weekly: 'her hafta', biweekly: 'iki haftada bir', monthly: 'her ay' },
};

function interpolateCopy(template: string, vars: Record<string, string>): string {
    return template.replace(/\{(\w+)\}/g, (_, key) => vars[key] ?? `{${key}}`);
}

function buildPushCopy(
    language: string | null,
    candidate: CheckinCandidate,
    currencySymbol: string,
): PushCopy {
    const lang = language && CHECKIN_PUSH_COPY[language] ? language : 'en';
    const template = CHECKIN_PUSH_COPY[lang];
    const cadence = CADENCE_I18N[lang]?.[candidate.cadence] ?? CADENCE_I18N.en[candidate.cadence];
    const vars = {
        symbol: currencySymbol,
        // Same rounding as notify-merchant-nudge — "about £15", not "£15.03".
        amount: candidate.avgAmount.toFixed(0),
        merchant: candidate.merchantLabel,
        cadence,
    };
    return {
        title: interpolateCopy(template.title, vars),
        body: interpolateCopy(template.body, vars),
    };
}

// ─── Helpers (same shape as notify-merchant-nudge / lifecycle-push) ──────────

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

function optionalEnv(name: string): string | null {
    const value = Deno.env.get(name);
    return value && value.length > 0 ? value : null;
}

/**
 * Kill switch. OFF by default: with ATLAS_CHECKIN_ENABLED unset the function
 * returns {skipped:true} without touching the DB or sending anything, so the
 * cron can be scheduled and verified end-to-end before any user is pushed.
 */
function isCheckinEnabled(): boolean {
    const v = (optionalEnv('ATLAS_CHECKIN_ENABLED') ?? '').toLowerCase();
    return v === 'true' || v === '1';
}

function createServiceClient(): SupabaseClient {
    return createClient(
        requireEnv('SUPABASE_URL'),
        requireEnv('SUPABASE_SERVICE_ROLE_KEY'),
        { auth: { persistSession: false, autoRefreshToken: false } },
    );
}

function getErrorMessage(err: unknown): string {
    return err instanceof Error ? err.message : String(err);
}

function isDuplicateError(error: { code?: string | null; message?: string | null }): boolean {
    return error.code === '23505' ||
        (error.message ?? '').toLowerCase().includes('duplicate key');
}

// ─── Paged reads ──────────────────────────────────────────────────────────────

/** PostgREST's default (and max default) page size. */
const PAGE_SIZE = 1000;

/**
 * Hard ceiling so a runaway/duplicating table can never spin this forever.
 * Hitting it is logged as an ERROR, not a warning: past this point a cohort set
 * IS truncated and the 28-day invariant is no longer guaranteed.
 */
const MAX_SCAN_ROWS = 200_000;

/**
 * Read EVERY row of a query, paging with .range() until a short page arrives.
 *
 * Why this exists: PostgREST silently caps an un-ranged select at 1000 rows. A
 * plain `.select('user_id')` on push_tokens / merchant_nudge_log / atlas_checkins
 * therefore starts LYING once the table outgrows that, and each lie breaks a
 * safety property rather than just losing data:
 *   • truncated cooldown set  → users re-pushed inside their 28-day window,
 *     breaking the "one spending push per user per 28 days, system-wide" invariant;
 *   • truncated opt-out set   → we push people who explicitly opted out;
 *   • truncated token set     → users silently skipped.
 * None of those surface as an error, which is exactly why they have to be
 * designed out rather than monitored for.
 *
 * The caller MUST apply a stable .order() — .range() without one can repeat or
 * skip rows across pages. Every call below orders by the table's `id` PK.
 */
async function fetchAllRows<T>(
    label: string,
    page: (from: number, to: number) => Promise<{ data: T[] | null; error: { message: string } | null }>,
): Promise<T[]> {
    const out: T[] = [];
    for (let from = 0; ; from += PAGE_SIZE) {
        const { data, error } = await page(from, from + PAGE_SIZE - 1);
        if (error) throw new Error(`${label} fetch failed: ${error.message}`);
        const rows = data ?? [];
        out.push(...rows);
        if (rows.length < PAGE_SIZE) break;
        if (out.length >= MAX_SCAN_ROWS) {
            console.error(
                `[atlas-checkin] ${label}: hit ${MAX_SCAN_ROWS}-row scan ceiling — ` +
                `cohort set is TRUNCATED and the 28-day cooldown invariant is not guaranteed this run`,
            );
            break;
        }
    }
    return out;
}

// ─── Expo push message shape ──────────────────────────────────────────────────

interface AtlasPushMessage {
    to: string;
    sound: 'default';
    title: string;
    body: string;
    data: { type: 'atlas_checkin'; checkin_id: string; target: 'atlas' };
}

// ─── Eligible-user resolution ─────────────────────────────────────────────────

interface EligibleUser {
    user_id: string;
    language: string | null;
    currency_symbol: string | null;
    currency_code: string | null;
}

async function fetchEligibleUsers(serviceClient: SupabaseClient, now: Date): Promise<EligibleUser[]> {
    const cooldownSince = new Date(
        now.getTime() - CHECKIN_COOLDOWN_DAYS * 24 * 60 * 60 * 1000,
    ).toISOString();

    // Every set below is read through fetchAllRows — see the note there on why
    // an un-paged select is a correctness bug here, not a performance one.

    // 1. All users with push tokens (distinct user_ids)
    const tokenRows = await fetchAllRows<{ user_id: string }>('push_tokens', async (from, to) => {
        const { data, error } = await serviceClient
            .from('push_tokens')
            .select('user_id')
            .order('id')
            .range(from, to);
        return { data, error };
    });
    const allTokenUserIds = [...new Set(tokenRows.map((r) => r.user_id))];
    if (allTokenUserIds.length === 0) return [];

    // 2a. Cooldown leg A — an Atlas check-in already sent inside the window.
    const recentCheckins = await fetchAllRows<{ user_id: string }>('atlas_checkins', async (from, to) => {
        const { data, error } = await serviceClient
            .from('atlas_checkins')
            .select('user_id')
            .gte('created_at', cooldownSince)
            .order('id')
            .range(from, to);
        return { data, error };
    });
    const recentlyCheckedIn = new Set(recentCheckins.map((r) => r.user_id));

    // 2b. Cooldown leg B — ANY merchant nudge (from either cron) inside the
    //     window. Reading the whole table, not just our own category rows: the
    //     point is that the user has already had a spending-observation push.
    const recentLogRows = await fetchAllRows<{ user_id: string }>('merchant_nudge_log', async (from, to) => {
        const { data, error } = await serviceClient
            .from('merchant_nudge_log')
            .select('user_id')
            .gte('sent_at', cooldownSince)
            .order('id')
            .range(from, to);
        return { data, error };
    });
    const recentlyNudged = new Set(recentLogRows.map((r) => r.user_id));

    // 3. Opt-out. By design this feature shares the merchant-nudge toggle:
    //    one switch for "tell me things you noticed about my spending".
    //    Paged for the same reason as the cooldown legs — a truncated opt-out
    //    set means pushing someone who explicitly asked us not to.
    const optOutRows = await fetchAllRows<{ id: string }>('profiles opt-out', async (from, to) => {
        const { data, error } = await serviceClient
            .from('profiles')
            .select('id')
            .eq('merchant_nudge_push_enabled', false)
            .order('id')
            .range(from, to);
        return { data, error };
    });
    const optedOut = new Set(optOutRows.map((r) => r.id));

    const eligibleIds = allTokenUserIds.filter(
        (uid) => !recentlyCheckedIn.has(uid) && !recentlyNudged.has(uid) && !optedOut.has(uid),
    );
    if (eligibleIds.length === 0) return [];

    const cappedIds = eligibleIds.slice(0, MAX_USERS_PER_RUN);
    if (eligibleIds.length > MAX_USERS_PER_RUN) {
        console.log(`[atlas-checkin] eligible set capped ${eligibleIds.length} → ${MAX_USERS_PER_RUN}`);
    }

    // 4. Language + currency, batched in one query. Bounded by
    //    MAX_USERS_PER_RUN (500) < PAGE_SIZE, so this one cannot truncate.
    const { data: profileRows, error: profErr } = await serviceClient
        .from('profiles')
        .select('id, language, currency_symbol, currency_code')
        .in('id', cappedIds);
    if (profErr) throw new Error(`profiles fetch failed: ${profErr.message}`);

    type ProfileRow = {
        id: string;
        language: string | null;
        currency_symbol: string | null;
        currency_code: string | null;
    };
    const profileMap = new Map<string, ProfileRow>();
    for (const p of (profileRows ?? []) as ProfileRow[]) profileMap.set(p.id, p);

    return cappedIds.map((uid) => {
        const p = profileMap.get(uid);
        return {
            user_id: uid,
            language: p?.language ?? null,
            currency_symbol: p?.currency_symbol ?? null,
            currency_code: p?.currency_code ?? null,
        };
    });
}

// ─── Per-user push-token fetch ────────────────────────────────────────────────

async function fetchPushTokensForUsers(
    serviceClient: SupabaseClient,
    userIds: string[],
): Promise<Map<string, string[]>> {
    if (userIds.length === 0) return new Map();
    // Paged: userIds is capped at 500, but users hold MULTIPLE device tokens,
    // so the row count can pass 1000 well before the user count does. A
    // truncated result here silently drops users from the run.
    const rows = await fetchAllRows<{ user_id: string; token: string }>(
        'push_tokens (per user)',
        async (from, to) => {
            const { data, error } = await serviceClient
                .from('push_tokens')
                .select('user_id, token')
                .in('user_id', userIds)
                .order('id')
                .range(from, to);
            return { data, error };
        },
    );
    const byUser = new Map<string, string[]>();
    for (const row of rows) {
        const tokens = byUser.get(row.user_id) ?? [];
        tokens.push(row.token);
        byUser.set(row.user_id, tokens);
    }
    return byUser;
}

// ─── Claim / rollback ─────────────────────────────────────────────────────────

/**
 * Claim the cross-system cooldown slot BEFORE sending, mirroring
 * notify-merchant-nudge's claim-then-send ordering. `est_saving` is 0 because
 * at send time no saving has been estimated yet — the figure only exists after
 * the user answers Atlas, and lands on atlas_checkins.est_monthly_saving.
 */
async function claimCooldown(
    serviceClient: SupabaseClient,
    userId: string,
): Promise<{ claimed: boolean; claimId: string | null; error: string | null }> {
    const { data, error } = await serviceClient
        .from('merchant_nudge_log')
        .insert({ user_id: userId, category: NUDGE_LOG_CATEGORY, est_saving: 0 })
        .select('id')
        .maybeSingle();
    if (error) {
        if (isDuplicateError(error)) return { claimed: false, claimId: null, error: null };
        return { claimed: false, claimId: null, error: `claim cooldown for ${userId}: ${error.message}` };
    }
    return { claimed: true, claimId: (data?.id as string) ?? null, error: null };
}

async function releaseCooldownClaim(serviceClient: SupabaseClient, claimId: string): Promise<void> {
    const { error } = await serviceClient.from('merchant_nudge_log').delete().eq('id', claimId);
    if (error) console.error('[atlas-checkin] cooldown rollback failed:', error);
}

async function deleteCheckin(serviceClient: SupabaseClient, checkinId: string): Promise<void> {
    const { error } = await serviceClient.from('atlas_checkins').delete().eq('id', checkinId);
    if (error) console.error('[atlas-checkin] checkin rollback failed:', error);
}

// ─── Run summary ──────────────────────────────────────────────────────────────

interface RunSummary {
    enabled: boolean;
    scanned: number;
    candidates: number;
    pushed: number;
    skipped: number;
    errors: string[];
}

// ─── Main job ─────────────────────────────────────────────────────────────────

async function runAtlasCheckinJob(serviceClient: SupabaseClient): Promise<RunSummary> {
    const now = new Date();
    const summary: RunSummary = {
        enabled: true, scanned: 0, candidates: 0, pushed: 0, skipped: 0, errors: [],
    };

    const eligibleUsers = await fetchEligibleUsers(serviceClient, now);
    summary.scanned = eligibleUsers.length;
    if (eligibleUsers.length === 0) return summary;

    const userIds = eligibleUsers.map((u) => u.user_id);
    const pushTokensByUser = await fetchPushTokensForUsers(serviceClient, userIds);

    const windowStart = new Date(now.getTime() - TXN_WINDOW_DAYS * 24 * 60 * 60 * 1000).toISOString();

    for (const user of eligibleUsers) {
        const tokens = pushTokensByUser.get(user.user_id) ?? [];
        if (tokens.length === 0) {
            summary.skipped += 1;
            continue;
        }

        // Only the columns the detector reads. Ordered newest-first so that a
        // user with >1000 expenses in 90 days yields the most RECENT 1000
        // deterministically — without the .order() PostgREST is free to return
        // any slice, so the same user could produce a different check-in on
        // every run. Not paged on purpose: 1000 recent transactions is already
        // far more than the detector needs, and the cap bounds per-user work.
        const { data: txnRows, error: txnErr } = await serviceClient
            .from('transactions')
            .select('merchant, category, amount, created_at, type')
            .eq('user_id', user.user_id)
            .eq('type', 'expense')
            .gte('created_at', windowStart)
            .order('created_at', { ascending: false })
            .limit(1000);

        if (txnErr) {
            summary.errors.push(`txn fetch for ${user.user_id}: ${txnErr.message}`);
            continue;
        }

        const txns: CheckinTxn[] = (txnRows ?? []).map(
            (r: { merchant: string | null; category: string | null; amount: number; created_at: string; type: string | null }) => ({
                merchant: r.merchant,
                category: r.category,
                amount: r.amount,
                created_at: r.created_at,
                type: r.type,
            }),
        );

        const candidate = pickBestAtlasCheckin(txns, now);
        if (!candidate) {
            summary.skipped += 1;
            continue;
        }
        summary.candidates += 1;

        // 1. Claim the shared cooldown slot before doing anything user-visible.
        const claim = await claimCooldown(serviceClient, user.user_id);
        if (!claim.claimed) {
            if (claim.error) summary.errors.push(claim.error);
            else summary.skipped += 1;
            continue;
        }

        // 2. Create the check-in row — the push needs its id to deep-link.
        const { data: checkinRow, error: insErr } = await serviceClient
            .from('atlas_checkins')
            .insert({
                user_id: user.user_id,
                merchant: candidate.merchantKey,
                merchant_label: candidate.merchantLabel,
                cadence: candidate.cadence,
                avg_amount: candidate.avgAmount,
                currency_code: user.currency_code ?? 'GBP',
                monthly_estimate: candidate.monthlyEstimate,
                occurrences: candidate.occurrences,
                status: 'pending',
            })
            .select('id')
            .maybeSingle();

        const checkinId = (checkinRow?.id as string) ?? null;
        if (insErr || !checkinId) {
            if (claim.claimId) await releaseCooldownClaim(serviceClient, claim.claimId);
            summary.errors.push(
                `checkin insert for ${user.user_id}: ${insErr?.message ?? 'no id returned'}`,
            );
            continue;
        }

        // 3. Send.
        const symbol = user.currency_symbol ?? '£';
        const copy = buildPushCopy(user.language, candidate, symbol);
        const messages: AtlasPushMessage[] = tokens.map((token) => ({
            to: token,
            sound: 'default',
            title: copy.title,
            body: copy.body,
            data: { type: 'atlas_checkin', checkin_id: checkinId, target: 'atlas' },
        }));

        try {
            const result = await sendPushAndReconcile(serviceClient, messages, 'atlas-checkin');
            if (result.okCount > 0) {
                summary.pushed += 1;
            } else {
                // Nothing accepted (all dead tokens / ticket errors): undo both
                // writes so next week retries cleanly.
                await deleteCheckin(serviceClient, checkinId);
                if (claim.claimId) await releaseCooldownClaim(serviceClient, claim.claimId);
                summary.errors.push(
                    `push for ${user.user_id}: no ticket accepted (${result.deadTokens.length} dead token(s))`,
                );
            }
        } catch (err) {
            await deleteCheckin(serviceClient, checkinId);
            if (claim.claimId) await releaseCooldownClaim(serviceClient, claim.claimId);
            summary.errors.push(`push for ${user.user_id}: ${getErrorMessage(err)}`);
        }
    }

    console.log(
        `[atlas-checkin] scanned=${summary.scanned} candidates=${summary.candidates} ` +
        `pushed=${summary.pushed} skipped=${summary.skipped} errors=${summary.errors.length}`,
    );
    return summary;
}

// ─── Entry point ─────────────────────────────────────────────────────────────

Deno.serve(async (req: Request) => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: getCorsHeaders(req) });
    if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405, req);

    try {
        const unauthorized = assertCronAuth(req, 'ATLAS_CHECKIN_CRON_SECRET');
        if (unauthorized) return unauthorized;

        if (!isCheckinEnabled()) {
            console.log('[atlas-checkin] disabled (ATLAS_CHECKIN_ENABLED != true) — no-op');
            return json({ skipped: true, enabled: false }, 200, req);
        }

        const serviceClient = createServiceClient();
        const summary = await runAtlasCheckinJob(serviceClient);
        return json(summary, 200, req);
    } catch (err) {
        const message = getErrorMessage(err);
        console.error('[atlas-checkin] run failed:', message);
        return json(
            { enabled: true, scanned: 0, candidates: 0, pushed: 0, skipped: 0, errors: [message] },
            500,
            req,
        );
    }
});
