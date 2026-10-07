// adhoc-push — one-shot, named push campaigns to a live cohort.
//
// Push twin of adhoc-email. Deliberately NOT a cron: fired by a human with the
// derived cron bearer:
//   Authorization: <public.cron_bearer('adhoc-push')>
//
// Body:
//   { "campaign": "no_log" | "stuck_onboarding",
//     "dry_run": true,    // resolve + report, send and claim nothing
//     "limit": 100 }      // cap this run; re-fire to continue (already-sent are skipped)
//
// The cohort comes from a SQL function (migration 20261008090000) called inside
// this request, so it is re-checked at send time. Each send is claimed in
// lifecycle_messages (channel 'push', unique per user + touch_key) BEFORE it goes
// out, so a re-run never sends twice; a total send failure releases the claims.
// Real sends respect quiet hours (08:00-20:59 UTC). Dry runs do not.
// Runbook: docs/deploy/adhoc-push-2026-10-08.md

import { createClient, type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { assertCronAuth } from '../_shared/cronAuth.ts';
import { sendPushAndReconcile, type ExpoPushMessage } from '../_shared/expoPush.ts';
import { isPushSendableHour } from '../_shared/lifecycleTouches.ts';
import {
    ADHOC_PUSH_CAMPAIGNS,
    ADHOC_PUSH_MAX_RECIPIENTS,
    isAdhocPushCampaignId,
    planAdhocPush,
} from '../_shared/adhocPush.ts';

const FN_NAME = 'adhoc-push';

const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

function requireEnv(name: string): string {
    const value = Deno.env.get(name);
    if (!value) throw new Error(`${name} env var not set`);
    return value;
}

function createServiceClient(): SupabaseClient {
    return createClient(requireEnv('SUPABASE_URL'), requireEnv('SUPABASE_SERVICE_ROLE_KEY'), {
        auth: { persistSession: false, autoRefreshToken: false },
    });
}

const errMsg = (err: unknown) => (err instanceof Error ? err.message : String(err));

interface Body {
    campaign?: string;
    dry_run?: boolean;
    limit?: number;
}

Deno.serve(async (req: Request) => {
    if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

    const authFailure = await assertCronAuth(req, 'LIFECYCLE_CRON_SECRET', FN_NAME);
    if (authFailure) return authFailure;

    let body: Body = {};
    try {
        body = (await req.json()) as Body;
    } catch {
        return json({ error: 'bad_json' }, 400);
    }
    if (!isAdhocPushCampaignId(body.campaign)) {
        return json({ error: 'unknown_campaign', campaigns: Object.keys(ADHOC_PUSH_CAMPAIGNS) }, 400);
    }
    const campaign = ADHOC_PUSH_CAMPAIGNS[body.campaign];
    const dryRun = body.dry_run === true;
    const limit = typeof body.limit === 'number' && body.limit > 0 ? Math.floor(body.limit) : undefined;

    if (!dryRun && !isPushSendableHour(new Date().getUTCHours())) {
        return json({ ok: true, skipped: 'quiet_hours', sent: 0 });
    }

    try {
        const service = createServiceClient();

        const { data: cohortRows, error: cohortErr } = await service.rpc(campaign.cohortRpc, {
            p_now: new Date().toISOString(),
        });
        if (cohortErr) {
            console.error(`[${FN_NAME}] cohort failed:`, cohortErr.message);
            return json({ error: 'cohort_failed', detail: cohortErr.message }, 500);
        }
        const cohort = ((cohortRows ?? []) as { user_id: string }[]).map((r) => r.user_id);
        if (cohort.length > ADHOC_PUSH_MAX_RECIPIENTS) {
            return json({ error: 'too_many', max: ADHOC_PUSH_MAX_RECIPIENTS, cohort: cohort.length }, 400);
        }
        if (cohort.length === 0) return json({ ok: true, dry_run: dryRun, cohort: 0, would_send: 0 });

        const { data: sentRows, error: sentErr } = await service
            .from('lifecycle_messages')
            .select('user_id')
            .eq('touch_key', campaign.touchKey)
            .eq('channel', 'push')
            .in('user_id', cohort);
        if (sentErr) throw new Error(`sent lookup failed: ${sentErr.message}`);
        const sentUserIds = new Set(((sentRows ?? []) as { user_id: string }[]).map((r) => r.user_id));

        const { data: tokenRows, error: tokErr } = await service
            .from('push_tokens')
            .select('user_id, token')
            .in('user_id', cohort);
        if (tokErr) throw new Error(`push_tokens fetch failed: ${tokErr.message}`);
        const tokensByUser = new Map<string, string[]>();
        for (const row of (tokenRows ?? []) as { user_id: string; token: string }[]) {
            const list = tokensByUser.get(row.user_id) ?? [];
            list.push(row.token);
            tokensByUser.set(row.user_id, list);
        }

        const plan = planAdhocPush({
            cohortUserIds: cohort,
            sentUserIds,
            tokenUserIds: new Set(tokensByUser.keys()),
            limit,
        });

        const report = {
            campaign: body.campaign,
            touch_key: campaign.touchKey,
            cohort: cohort.length,
            already_sent: plan.alreadySent.length,
            no_token: plan.noToken.length,
            would_send: plan.sendTo.length,
            copy: { title: campaign.title, body: campaign.body, target: campaign.target },
        };
        if (dryRun) return json({ ok: true, dry_run: true, ...report, user_ids: plan.sendTo });

        const messages: ExpoPushMessage[] = [];
        const claims: string[] = [];
        for (const userId of plan.sendTo) {
            const { data: claim, error: claimErr } = await service
                .from('lifecycle_messages')
                .insert({ user_id: userId, touch_key: campaign.touchKey, channel: 'push' })
                .select('id')
                .maybeSingle();
            if (claimErr) {
                if (claimErr.code !== '23505') console.error(`[${FN_NAME}] claim failed:`, claimErr.message);
                continue;
            }
            if (claim?.id) claims.push(claim.id as string);
            for (const token of tokensByUser.get(userId) ?? []) {
                messages.push({
                    to: token,
                    sound: 'default',
                    title: campaign.title,
                    body: campaign.body,
                    data: {
                        type: 'lifecycle',
                        touch: campaign.touchKey,
                        touch_key: campaign.touchKey,
                        target: campaign.target,
                    },
                });
            }
        }
        if (messages.length === 0) return json({ ok: true, ...report, sent: 0 });

        const result = await sendPushAndReconcile(service, messages, FN_NAME);
        if (result.okCount === 0 && result.errorCount > 0) {
            for (const id of claims) await service.from('lifecycle_messages').delete().eq('id', id);
        }
        return json({
            ok: true,
            ...report,
            claimed: claims.length,
            sent: result.okCount,
            errors: result.errorCount,
        });
    } catch (err) {
        console.error(`[${FN_NAME}] failed:`, errMsg(err));
        return json({ error: errMsg(err) }, 500);
    }
});
