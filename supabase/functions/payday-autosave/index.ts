// supabase/functions/payday-autosave/index.ts
//
// Daily cron (06:00 UTC) that sweeps a configured amount from a user's wallet
// into their chosen pot on payday — Phase 2 Roundups + Payday Auto-Save feature.
//
// Auth: Bearer ${PAYDAY_CRON_SECRET}  (falls back to TRUELAYER_CRON_SECRET — see docs/CRON_SECRETS.md)
// verify_jwt: false  (set in supabase/functions/payday-autosave/config.toml or via CLI)
//
// Logic:
//   1. Fetch enabled payday_sweep rules joined to profiles + push tokens.
//   2. Payday-today gate: fire only when profiles.next_payday::date = current UTC date.
//      Skip users where next_payday is null.
//   3. Dedupe: skip if last_run_at is within last 25 days.
//      On fire: claim-first — UPDATE last_run_at BEFORE the stash.
//   4. Amount: fixed → sweep_amount; topup_to → max(0, sweep_amount - pot.amount_locked).
//   5. Call apply_pot_stash RPC.  On failure: roll back last_run_at.
//   6. Send one Expo push per user: localized payday message.
//   7. Return summary { scanned, swept, skipped, errors }.

import { createClient, type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { assertCronAuth } from '../_shared/cronAuth.ts';

// ─── Helpers (verbatim from lifecycle-push/index.ts) ─────────────────────────

const ALLOWED_ORIGINS = [
    'https://stashai.app',
    'https://www.stashai.app',
    'http://localhost:8081',
    'http://localhost:19006',
];

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';
const EXPO_BATCH_SIZE = 100;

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
        { auth: { persistSession: false, autoRefreshToken: false } },
    );
}

interface ExpoPushMessage {
    to: string;
    sound: 'default';
    title: string;
    body: string;
    data: { type: string; target: string };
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
            console.error('[payday-autosave] Expo push failed:', errText);
            throw new Error('Expo push API error');
        }
    }
}

function chunkArray<T>(values: T[], size: number): T[][] {
    const chunks: T[][] = [];
    for (let i = 0; i < values.length; i += size) chunks.push(values.slice(i, i + size));
    return chunks;
}

// ─── Localization ─────────────────────────────────────────────────────────────

type LangKey = 'en' | 'ar' | 'de' | 'fr' | 'es' | 'it' | 'nl' | 'tr';

interface PaydayCopy {
    title: string;
    /** Placeholders: {symbol}, {amount}, {pot} */
    body: string;
}

const PAYDAY_COPY: Record<LangKey, PaydayCopy> = {
    en: { title: 'Payday auto-save 💰', body: '{symbol}{amount} moved to {pot}.' },
    ar: { title: 'الادخار التلقائي يوم الراتب 💰', body: 'تم نقل {symbol}{amount} إلى {pot}.' },
    de: { title: 'Gehaltstag-Autosparen 💰', body: '{symbol}{amount} wurden in {pot} übertragen.' },
    fr: { title: 'Épargne automatique le jour de paie 💰', body: '{symbol}{amount} transféré vers {pot}.' },
    es: { title: 'Ahorro automático el día de pago 💰', body: '{symbol}{amount} movido a {pot}.' },
    it: { title: 'Risparmio automatico il giorno di paga 💰', body: '{symbol}{amount} spostato in {pot}.' },
    nl: { title: 'Automatisch sparen op betaaldag 💰', body: '{symbol}{amount} naar {pot} verplaatst.' },
    tr: { title: 'Maaş günü otomatik tasarruf 💰', body: '{symbol}{amount} {pot} hesabına taşındı.' },
};

function getPaydayCopy(lang: string | null, symbol: string, amount: number, potName: string): PaydayCopy {
    const key = (lang ?? 'en') as LangKey;
    const template = PAYDAY_COPY[key] ?? PAYDAY_COPY['en'];
    const amountStr = amount.toFixed(2);
    return {
        title: template.title,
        body: template.body
            .replace('{symbol}', symbol)
            .replace('{amount}', amountStr)
            .replace('{pot}', potName),
    };
}

// ─── Types ────────────────────────────────────────────────────────────────────

interface AutoSaveRule {
    id: string;
    user_id: string;
    destination_pot_id: string;
    sweep_mode: 'fixed' | 'topup_to';
    sweep_amount: number;
    last_run_at: string | null;
}

interface ProfileRow {
    id: string;
    next_payday: string | null;        // ISO date string, e.g. '2026-06-23' (often stale)
    pay_day: number | null;            // day-of-month 1..31 (stable config — primary gate)
    pay_frequency: string | null;      // 'weekly' | 'bi_weekly' | 'monthly' | 'irregular' | ...
    currency_symbol: string | null;
    language: string | null;
}

interface PotRow {
    id: string;
    name: string;
    amount_locked: number | null;
}

interface PushTokenRow {
    user_id: string;
    token: string;
}

interface RunSummary {
    scanned: number;
    swept: number;
    skipped: number;
    errors: string[];
}

// ─── Job ──────────────────────────────────────────────────────────────────────

async function runPaydayJob(serviceClient: SupabaseClient): Promise<RunSummary> {
    const summary: RunSummary = { scanned: 0, swept: 0, skipped: 0, errors: [] };

    // Today's UTC date string (YYYY-MM-DD) — the gate key.
    const todayUtc = new Date().toISOString().slice(0, 10);

    // 1. Fetch all enabled payday_sweep rules with destination pots.
    const { data: rules, error: rulesErr } = await serviceClient
        .from('auto_save_rules')
        .select('id, user_id, destination_pot_id, sweep_mode, sweep_amount, last_run_at')
        .eq('kind', 'payday_sweep')
        .eq('enabled', true)
        .not('destination_pot_id', 'is', null);

    if (rulesErr) {
        const msg = `fetch rules: ${rulesErr.message}`;
        console.error('[payday-autosave]', msg);
        summary.errors.push(msg);
        return summary;
    }

    const ruleList = (rules ?? []) as AutoSaveRule[];
    summary.scanned = ruleList.length;
    if (ruleList.length === 0) return summary;

    const userIds = [...new Set(ruleList.map((r) => r.user_id))];

    // 2. Fetch profiles for these users.
    const { data: profiles, error: profErr } = await serviceClient
        .from('profiles')
        .select('id, next_payday, pay_day, pay_frequency, currency_symbol, language')
        .in('id', userIds);

    if (profErr) {
        const msg = `fetch profiles: ${profErr.message}`;
        console.error('[payday-autosave]', msg);
        summary.errors.push(msg);
        return summary;
    }

    const profileMap = new Map<string, ProfileRow>();
    for (const p of (profiles ?? []) as ProfileRow[]) profileMap.set(p.id, p);

    // 3. Fetch relevant pots (for amount_locked + name).
    const potIds = [...new Set(ruleList.map((r) => r.destination_pot_id))];
    const { data: pots, error: potsErr } = await serviceClient
        .from('pots')
        .select('id, name, amount_locked')
        .in('id', potIds);

    if (potsErr) {
        const msg = `fetch pots: ${potsErr.message}`;
        console.error('[payday-autosave]', msg);
        summary.errors.push(msg);
        return summary;
    }

    const potMap = new Map<string, PotRow>();
    for (const p of (pots ?? []) as PotRow[]) potMap.set(p.id, p);

    // 4. Fetch push tokens.
    const { data: tokenRows, error: tokenErr } = await serviceClient
        .from('push_tokens')
        .select('user_id, token')
        .in('user_id', userIds);

    if (tokenErr) {
        console.warn('[payday-autosave] push token fetch failed (non-fatal):', tokenErr.message);
    }

    const tokensByUser = new Map<string, string[]>();
    for (const row of (tokenRows ?? []) as PushTokenRow[]) {
        const arr = tokensByUser.get(row.user_id) ?? [];
        arr.push(row.token);
        tokensByUser.set(row.user_id, arr);
    }

    // 5. Process each rule.
    for (const rule of ruleList) {
        const profile = profileMap.get(rule.user_id);

        // Payday-today gate.
        //
        // Weekly / bi-weekly: cadence-modulo from the next_payday anchor —
        // today is a payday when whole 7/14-day steps separate it from the
        // anchor. This works even when the stored date is stale, because the
        // cadence is preserved mod 7/14 (mirrors utils/payCycle.ts roll-forward).
        //
        // Monthly (and everything else): primary signal = pay_day
        // (day-of-month, stable config); next_payday is often stale so it's
        // only a secondary signal. Working-days-only shifts are approximated
        // to the configured day.
        const freqNorm = (profile?.pay_frequency ?? '').trim().toLowerCase().replace(/[\s-]+/g, '_');
        const cadenceStepDays = freqNorm === 'weekly' ? 7
            : (freqNorm === 'biweekly' || freqNorm === 'bi_weekly') ? 14
            : null;

        let isPaydayToday: boolean;
        if (cadenceStepDays && profile?.next_payday) {
            const anchorMs = Date.parse(`${profile.next_payday.slice(0, 10)}T00:00:00Z`);
            const todayMs = Date.parse(`${todayUtc}T00:00:00Z`);
            const daysFromAnchor = Math.round((todayMs - anchorMs) / 86_400_000);
            // % is exact for negative multiples too (-7 % 7 === -0), so a
            // future-dated anchor gates correctly as well.
            isPaydayToday = Number.isFinite(daysFromAnchor) && daysFromAnchor % cadenceStepDays === 0;
        } else {
            const todayDate = new Date(`${todayUtc}T00:00:00Z`);
            const todayDom = todayDate.getUTCDate();
            // Clamp pay_day to the month's length so pay_day 29/30/31 still
            // fires on the last day of short months (Feb, 30-day months)
            // instead of silently skipping that cycle.
            const daysInMonth = new Date(Date.UTC(
                todayDate.getUTCFullYear(), todayDate.getUTCMonth() + 1, 0,
            )).getUTCDate();
            const paydayDom = typeof profile?.pay_day === 'number'
                ? Math.min(profile.pay_day, daysInMonth)
                : null;
            const domIsToday = paydayDom != null && paydayDom === todayDom;
            const nextPaydayIsToday = !!profile?.next_payday && profile.next_payday.slice(0, 10) === todayUtc;
            isPaydayToday = domIsToday || nextPaydayIsToday;
        }
        if (!isPaydayToday) {
            summary.skipped += 1;
            continue;
        }

        // Dedupe: skip if last_run_at is within the cadence window (a weekly
        // payer must be able to fire every 7 days — the old flat 25-day window
        // silently suppressed three out of four weekly paydays).
        const dedupeDays = cadenceStepDays === 7 ? 5 : cadenceStepDays === 14 ? 12 : 25;
        if (rule.last_run_at) {
            const lastMs = new Date(rule.last_run_at).getTime();
            const diffDays = (Date.now() - lastMs) / (1000 * 60 * 60 * 24);
            if (diffDays < dedupeDays) {
                summary.skipped += 1;
                continue;
            }
        }

        const pot = potMap.get(rule.destination_pot_id);
        if (!pot) {
            summary.skipped += 1;
            continue;
        }

        // Compute amount.
        let amount: number;
        if (rule.sweep_mode === 'fixed') {
            amount = rule.sweep_amount;
        } else {
            // topup_to: top up pot to sweep_amount target.
            const currentLocked = Number(pot.amount_locked ?? 0);
            amount = Math.max(0, rule.sweep_amount - currentLocked);
        }

        if (amount <= 0) {
            summary.skipped += 1;
            continue;
        }

        // Claim-first: update last_run_at BEFORE the stash so concurrent runs skip.
        // Compare-and-swap on the previous value — without the predicate, two
        // overlapping invocations (manual re-trigger over the scheduled run)
        // both read the rule pre-claim, both "succeed" here, and both stash.
        const prevLastRunAt = rule.last_run_at;
        let claimQuery = serviceClient
            .from('auto_save_rules')
            .update({ last_run_at: new Date().toISOString() })
            .eq('id', rule.id);
        claimQuery = prevLastRunAt == null
            ? claimQuery.is('last_run_at', null)
            : claimQuery.eq('last_run_at', prevLastRunAt);
        const { data: claimedRows, error: claimErr } = await claimQuery.select('id');

        if (claimErr) {
            summary.errors.push(`claim rule ${rule.id}: ${claimErr.message}`);
            continue;
        }
        if (!claimedRows || claimedRows.length === 0) {
            // Another invocation claimed this rule between our read and update.
            summary.skipped += 1;
            continue;
        }

        // Stash via RPC.
        const { data: rpcData, error: rpcErr } = await serviceClient.rpc('apply_pot_stash', {
            p_user_id: rule.user_id,
            p_pot_id: rule.destination_pot_id,
            p_amount: amount,
            p_label: 'Payday auto-save',
        });

        if (rpcErr || (rpcData && rpcData.success === false)) {
            const errMsg = rpcErr?.message ?? rpcData?.error ?? 'unknown';
            console.error(`[payday-autosave] stash failed for user ${rule.user_id}:`, errMsg);
            summary.errors.push(`stash user=${rule.user_id}: ${errMsg}`);

            // Roll back last_run_at to prior value.
            await serviceClient
                .from('auto_save_rules')
                .update({ last_run_at: prevLastRunAt })
                .eq('id', rule.id);

            continue;
        }

        summary.swept += 1;

        // Send Expo push (non-fatal).
        const tokens = tokensByUser.get(rule.user_id) ?? [];
        if (tokens.length > 0) {
            const symbol = profile?.currency_symbol ?? '£';
            const copy = getPaydayCopy(profile?.language ?? null, symbol, amount, pot.name);
            const messages: ExpoPushMessage[] = tokens.map((token) => ({
                to: token,
                sound: 'default',
                title: copy.title,
                body: copy.body,
                data: { type: 'payday_autosave', target: 'pots' },
            }));
            try {
                await sendExpoPush(messages);
            } catch (pushErr) {
                console.warn(`[payday-autosave] push failed for ${rule.user_id}:`, pushErr);
                // Non-fatal — stash succeeded, push is best-effort.
            }
        }
    }

    return summary;
}

// ─── Entry point ──────────────────────────────────────────────────────────────

Deno.serve(async (req: Request) => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: getCorsHeaders(req) });
    if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405, req);

    try {
        const unauthorized = assertCronAuth(req, 'PAYDAY_CRON_SECRET');
        if (unauthorized) return unauthorized;

        const serviceClient = createServiceClient();
        const summary = await runPaydayJob(serviceClient);
        return json(summary, 200, req);
    } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        console.error('[payday-autosave] run failed:', message);
        return json({ scanned: 0, swept: 0, skipped: 0, errors: [message] }, 500, req);
    }
});
