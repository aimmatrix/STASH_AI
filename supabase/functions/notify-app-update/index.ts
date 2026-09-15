// notify-app-update
//
// Daily cron: push users whose recorded install is behind the live App Store
// version. Complements the in-app banner (lib/appUpdate.ts): the banner only
// reaches someone who opened the app; this reaches someone who opened once
// (so we know their version) and then stopped updating.
//
// iOS only — there is no public unauthenticated Play Store version lookup.
// Once per store version (app_update_nudge_log unique key). Quiet hours via
// isPushSendableHour.
//
// Auth: pg_cron sends public.cron_bearer('notify-app-update').
// Deploy with verify_jwt=false (config.toml). Do not apply the companion
// migration without an explicit go.

import { createClient, type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { assertCronAuth } from '../_shared/cronAuth.ts';
import { sendPushAndReconcile, type ExpoPushMessage } from '../_shared/expoPush.ts';
import { isPushSendableHour } from '../_shared/lifecycleTouches.ts';
import {
    APP_STORE_ID,
    planAppUpdateNudges,
    renderAppUpdatePush,
} from '../_shared/appVersion.ts';

const MAX_SENDS_PER_RUN = 500;
const FETCH_TIMEOUT_MS = 8000;

function getCorsHeaders(req?: Request) {
    const origin = req?.headers.get('Origin') ?? '';
    const allowed = [
        'https://stashai.co.uk',
        'https://www.stashai.co.uk',
        'http://localhost:8081',
        'http://localhost:19006',
    ];
    return {
        'Access-Control-Allow-Origin': allowed.includes(origin) ? origin : allowed[0],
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

function getErrorMessage(err: unknown): string {
    return err instanceof Error ? err.message : String(err);
}

function isMissingSchema(err: { code?: string; message?: string } | null): boolean {
    if (!err) return false;
    if (err.code === '42P01' || err.code === '42703') return true;
    const msg = (err.message ?? '').toLowerCase();
    return msg.includes('does not exist') || msg.includes('schema cache');
}

async function fetchStoreVersion(): Promise<string | null> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    try {
        // country= is mandatory: without it the lookup can return empty/wrong
        // for storefronts other than the US. GB is the primary Stash storefront.
        const response = await fetch(
            `https://itunes.apple.com/lookup?id=${APP_STORE_ID}&country=gb`,
            { signal: controller.signal },
        );
        if (!response.ok) return null;
        const body = await response.json();
        const version = body?.results?.[0]?.version;
        return typeof version === 'string' && version.trim() ? version.trim() : null;
    } catch {
        return null;
    } finally {
        clearTimeout(timeout);
    }
}

Deno.serve(async (req: Request) => {
    if (req.method === 'OPTIONS') {
        return new Response('ok', { headers: getCorsHeaders(req) });
    }

    const authFailure = await assertCronAuth(req, 'LIFECYCLE_CRON_SECRET', 'notify-app-update');
    if (authFailure) return authFailure;

    const now = new Date();
    if (!isPushSendableHour(now.getUTCHours())) {
        return json({ ok: true, skipped: 'quiet_hours', sent: 0 }, 200, req);
    }

    try {
        const storeVersion = await fetchStoreVersion();
        if (!storeVersion) {
            return json({ ok: true, skipped: 'store_lookup', sent: 0 }, 200, req);
        }

        const service = createServiceClient();

        const { data: profileRows, error: profErr } = await service
            .from('profiles')
            .select('id, app_version, platform, language')
            .eq('platform', 'ios')
            .not('app_version', 'is', null)
            .limit(5000);
        if (profErr) {
            if (isMissingSchema(profErr)) {
                return json({ ok: true, skipped: 'schema', sent: 0 }, 200, req);
            }
            throw new Error(`profiles fetch failed: ${profErr.message}`);
        }

        const profiles = ((profileRows ?? []) as {
            id: string;
            app_version: string | null;
            platform: string | null;
            language: string | null;
        }[]).map((p) => ({
            userId: p.id,
            version: p.app_version,
            platform: p.platform,
            language: p.language,
        }));
        if (profiles.length === 0) {
            return json({ ok: true, sent: 0, storeVersion }, 200, req);
        }

        const userIds = profiles.map((p) => p.userId);

        const { data: tokenRows, error: tokErr } = await service
            .from('push_tokens')
            .select('user_id, token')
            .in('user_id', userIds);
        if (tokErr) throw new Error(`push_tokens fetch failed: ${tokErr.message}`);
        const tokensByUser = new Map<string, string[]>();
        for (const row of (tokenRows ?? []) as { user_id: string; token: string }[]) {
            const list = tokensByUser.get(row.user_id) ?? [];
            list.push(row.token);
            tokensByUser.set(row.user_id, list);
        }

        const { data: logRows, error: logErr } = await service
            .from('app_update_nudge_log')
            .select('user_id')
            .eq('store_version', storeVersion);
        if (logErr) {
            if (isMissingSchema(logErr)) {
                return json({ ok: true, skipped: 'schema', sent: 0, storeVersion }, 200, req);
            }
            throw new Error(`app_update_nudge_log fetch failed: ${logErr.message}`);
        }
        const alreadyNudged = new Set(
            ((logRows ?? []) as { user_id: string }[]).map((r) => r.user_id),
        );

        const { data: prefRows, error: prefErr } = await service
            .from('user_notification_prefs')
            .select('user_id, notify_app_update')
            .in('user_id', userIds);
        if (prefErr && !isMissingSchema(prefErr)) {
            throw new Error(`prefs fetch failed: ${prefErr.message}`);
        }
        const optedOut = new Set<string>();
        for (const row of (prefRows ?? []) as { user_id: string; notify_app_update: boolean | null }[]) {
            if (row.notify_app_update === false) optedOut.add(row.user_id);
        }

        const targets = planAppUpdateNudges({
            profiles,
            storeVersion,
            alreadyNudged,
            optedOut,
            tokenUserIds: new Set(tokensByUser.keys()),
        }).slice(0, MAX_SENDS_PER_RUN);

        if (targets.length === 0) {
            return json({ ok: true, sent: 0, storeVersion, eligible: 0 }, 200, req);
        }

        const langByUser = new Map(profiles.map((p) => [p.userId, p.language]));
        const messages: ExpoPushMessage[] = [];
        const claimed: string[] = [];

        for (const userId of targets) {
            const tokens = tokensByUser.get(userId);
            if (!tokens?.length) continue;

            const { data: claim, error: claimErr } = await service
                .from('app_update_nudge_log')
                .insert({ user_id: userId, store_version: storeVersion })
                .select('id')
                .maybeSingle();
            if (claimErr) {
                if (claimErr.code === '23505') continue;
                console.error('[notify-app-update] claim failed:', claimErr.message);
                continue;
            }
            if (claim?.id) claimed.push(claim.id as string);

            const copy = renderAppUpdatePush(langByUser.get(userId));
            for (const token of tokens) {
                messages.push({
                    to: token,
                    sound: 'default',
                    title: copy.title,
                    body: copy.body,
                    data: { type: 'app_update', store_version: storeVersion },
                });
            }
        }

        if (messages.length === 0) {
            return json({ ok: true, sent: 0, storeVersion }, 200, req);
        }

        const result = await sendPushAndReconcile(service, messages, 'notify-app-update');
        if (result.okCount === 0 && result.errorCount > 0) {
            for (const id of claimed) {
                await service.from('app_update_nudge_log').delete().eq('id', id);
            }
        }

        return json({
            ok: true,
            storeVersion,
            planned: targets.length,
            sent: result.okCount,
            errors: result.errorCount,
        }, 200, req);
    } catch (err) {
        console.error('[notify-app-update] failed:', getErrorMessage(err));
        return json({ error: getErrorMessage(err) }, 500, req);
    }
});
