// promo-announce — one-shot broadcast push for the "all Pro, free" Aug 2026 promo.
//
// Deliberately NOT a cron: it is fired once, by a human, with the cron secret.
//   Authorization: Bearer ${LIFECYCLE_CRON_SECRET}
//
// Body (all optional):
//   { "dry_run": true }            → report recipient count, send nothing
//   { "only_user_id": "<uuid>" }   → send ONLY to that user's devices (preview
//                                    on your own phone before the broadcast)
//   { "force": true }             → override the already-sent guard
//
// The broadcast path refuses to run twice (promo_announce_log) so a double
// invoke can't double-notify every user; preview sends are not logged.
// Push-permission is the only opt-out that exists for pushes in this app —
// users who declined notifications have no row in push_tokens and are
// naturally excluded.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { assertCronAuth } from '../_shared/cronAuth.ts';
import { type ExpoPushMessage, sendPushAndReconcile } from '../_shared/expoPush.ts';

const ANNOUNCE_ID = 'all_pro_aug2026';

const TITLE = 'Everything just unlocked 🎉';
const BODY =
    'All Stash Pro features are free for everyone until 14 August — unlimited Atlas, Solon calls, bank linking, cashflow, net worth and more. Dive in.';

Deno.serve(async (req) => {
    const authFail = assertCronAuth(req, 'LIFECYCLE_CRON_SECRET');
    if (authFail) return authFail;

    let payload: { dry_run?: boolean; only_user_id?: string; force?: boolean } = {};
    try {
        payload = await req.json();
    } catch {
        // empty body = full broadcast
    }

    const serviceClient = createClient(
        Deno.env.get('SUPABASE_URL')!,
        Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    );

    // ── Recipient tokens ────────────────────────────────────────────────────
    let tokenQuery = serviceClient.from('push_tokens').select('user_id, token');
    if (payload.only_user_id) tokenQuery = tokenQuery.eq('user_id', payload.only_user_id);
    const { data: rows, error } = await tokenQuery;
    if (error) {
        return new Response(JSON.stringify({ error: `token fetch failed: ${error.message}` }), {
            status: 500,
            headers: { 'Content-Type': 'application/json' },
        });
    }

    // One push per device token; a user with two devices gets it on both, a
    // token shared across rows (shouldn't happen, but cheap to guard) once.
    const tokens = [...new Set((rows ?? []).map((r) => r.token).filter(Boolean))];

    if (payload.dry_run) {
        return new Response(JSON.stringify({ dry_run: true, recipients: tokens.length }), {
            headers: { 'Content-Type': 'application/json' },
        });
    }

    // ── Double-send guard (broadcast only — previews are repeatable) ────────
    if (!payload.only_user_id) {
        const { data: existing } = await serviceClient
            .from('promo_announce_log')
            .select('id, sent_at, recipients')
            .eq('id', ANNOUNCE_ID)
            .maybeSingle();
        if (existing && !payload.force) {
            return new Response(
                JSON.stringify({ error: 'already_sent', sent_at: existing.sent_at, recipients: existing.recipients }),
                { status: 409, headers: { 'Content-Type': 'application/json' } },
            );
        }
    }

    const messages: ExpoPushMessage[] = tokens.map((to) => ({
        to,
        sound: 'default',
        title: TITLE,
        body: BODY,
        data: { type: 'promo_all_pro_aug2026' },
    }));

    const result = await sendPushAndReconcile(serviceClient, messages, 'promo-announce');

    if (!payload.only_user_id) {
        await serviceClient
            .from('promo_announce_log')
            .upsert({ id: ANNOUNCE_ID, sent_at: new Date().toISOString(), recipients: tokens.length });
    }

    return new Response(
        JSON.stringify({
            sent: result.okCount,
            failed: result.errorCount,
            dead_tokens_pruned: result.deadTokens.length,
            recipients: tokens.length,
            preview: !!payload.only_user_id,
        }),
        { headers: { 'Content-Type': 'application/json' } },
    );
});
