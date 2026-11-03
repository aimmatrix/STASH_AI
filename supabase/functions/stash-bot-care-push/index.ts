// supabase/functions/stash-bot-care-push/index.ts
//
// Stash Bot care pushes (owner rules 3 Nov 2026): battery low on idle days 3/5/6, out of battery
// with 48 hours to use a spare, and switched off after Pro ends. Who is due what is decided in
// _shared/stashBotCare.ts from public.stash_bot_care_cohort() (20261103120000_stash_bot_lifecycle.sql).
//
// Designed for an HOURLY cron: each bot is only considered in its own 18:00 local hour, at most
// one bot push per person per day, and each (episode, kind) once, claimed in lifecycle_messages
// BEFORE sending and released if nothing was delivered (the lifecycle-push pattern).
//
// Public HTTP endpoint, protected by the per-function cron bearer:
//   Authorization: <public.cron_bearer('stash-bot-care-push')>
// (see _shared/cronAuth.ts and docs/CRON_SECRETS.md). Deployed verify_jwt = false.
// `{"dry_run": true}` lists who is due what without claiming or sending anything.
//
// NOT DEPLOYED and NOT SCHEDULED. It needs the lifecycle migration live first.

import { createClient, type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { assertCronAuth } from '../_shared/cronAuth.ts';
import { type ExpoPushMessage, sendPushAndReconcile } from '../_shared/expoPush.ts';
import { type CareRow, careCopy, dueCareTouch } from '../_shared/stashBotCare.ts';

const FN = 'stash-bot-care-push';

type Summary = { considered: number; due: number; sent: number; skipped: number; tokens_pruned: number; errors: string[]; dry_run?: boolean; preview?: unknown[] };

const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

async function tokensFor(client: SupabaseClient, userIds: string[]): Promise<Map<string, string[]>> {
    const byUser = new Map<string, string[]>();
    if (userIds.length === 0) return byUser;
    const { data, error } = await client.from('push_tokens').select('user_id, token').in('user_id', userIds);
    if (error) throw new Error(`push token fetch failed: ${error.message}`);
    for (const row of (data ?? []) as { user_id: string; token: string }[]) {
        byUser.set(row.user_id, [...(byUser.get(row.user_id) ?? []), row.token]);
    }
    return byUser;
}

async function run(client: SupabaseClient, dryRun: boolean): Promise<Summary> {
    const now = new Date();
    const summary: Summary = { considered: 0, due: 0, sent: 0, skipped: 0, tokens_pruned: 0, errors: [], ...(dryRun ? { dry_run: true, preview: [] } : {}) };
    const { data, error } = await client.rpc('stash_bot_care_cohort');
    if (error) throw new Error(`cohort failed: ${error.message}`);
    const rows = (data ?? []) as CareRow[];
    summary.considered = rows.length;
    const due = rows.map((row) => ({ row, touch: dueCareTouch(row, now) })).filter((d) => d.touch);
    summary.due = due.length;
    if (dryRun) {
        summary.preview = due.map(({ row, touch }) => ({ user_id: row.user_id, key: touch!.key, ...careCopy(touch!.kind, row) }));
        return summary;
    }
    const tokens = await tokensFor(client, due.map((d) => d.row.user_id));
    for (const { row, touch } of due) {
        if (!touch) continue;
        const userTokens = tokens.get(row.user_id) ?? [];
        if (userTokens.length === 0) { summary.skipped += 1; continue; }
        // Claim first: the unique (user_id, touch_key, channel) makes a second run a no-op.
        const claim = await client.from('lifecycle_messages').insert({ user_id: row.user_id, touch_key: touch.key, channel: 'push' }).select('id').single();
        if (claim.error) {
            if (claim.error.code === '23505') summary.skipped += 1;
            else summary.errors.push(`claim ${touch.key}: ${claim.error.message}`);
            continue;
        }
        const release = () => client.from('lifecycle_messages').delete().eq('id', (claim.data as { id: string }).id);
        const copy = careCopy(touch.kind, row);
        const messages: ExpoPushMessage[] = userTokens.map((to) => ({
            to,
            sound: 'default',
            title: copy.title,
            body: copy.body,
            data: { type: 'lifecycle', touch: touch.key, touch_key: touch.key, target: touch.target },
        }));
        try {
            const result = await sendPushAndReconcile(client, messages, FN);
            summary.tokens_pruned += result.deadTokens.length;
            if (result.okCount > 0) summary.sent += 1;
            else { await release(); summary.errors.push(`push ${touch.key}: no ticket accepted`); }
        } catch (e) {
            await release();
            summary.errors.push(`push ${touch.key}: ${message(e)}`);
        }
    }
    return summary;
}

Deno.serve(async (req) => {
    if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
    const denied = await assertCronAuth(req, 'CRON_SECRET', FN);
    if (denied) return denied;
    let dryRun = false;
    try {
        const body = await req.json() as { dry_run?: unknown } | null;
        dryRun = body?.dry_run === true;
    } catch { /* the cron posts no body */ }
    try {
        const url = Deno.env.get('SUPABASE_URL');
        const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
        if (!url || !key) return json({ error: 'not_configured' }, 500);
        const client = createClient(url, key, { auth: { persistSession: false } });
        const summary = await run(client, dryRun);
        return json(summary, summary.errors.length && summary.sent === 0 && summary.due > 0 ? 500 : 200);
    } catch (e) {
        console.error(`[${FN}]`, e);
        return json({ error: message(e) }, 500);
    }
});
