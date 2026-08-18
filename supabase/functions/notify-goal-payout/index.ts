// Sends payout-consent / payout-result pushes — patterned after notify-goal-contribution.
import type { SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { AuthError, authErrorResponse, requireAuthenticatedUser } from '../_shared/auth.ts';
import { sendPushAndReconcile } from '../_shared/expoPush.ts';

const ALLOWED_ORIGINS = [
    'https://stashai.co.uk',
    'https://www.stashai.co.uk',
    'http://localhost:8081',
    'http://localhost:19006',
];

function getCorsHeaders(req?: Request) {
    const origin = req?.headers.get('Origin') ?? '';
    const allowedOrigin = ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
    return {
        'Access-Control-Allow-Origin': allowedOrigin,
        'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    };
}

const json = (body: unknown, status = 200, req?: Request) =>
    new Response(JSON.stringify(body), {
        status,
        headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
    });

type NotifyBody =
    | {
        event: 'initiated';
        request_id: string;
    }
    | {
        event: 'responded';
        request_id: string;
        responder_id: string;
        response: 'accepted' | 'declined';
        resolution: 'pending' | 'declined' | 'completed';
        remaining_responders?: number;
    }
    | {
        event: 'cancelled';
        request_id: string;
    };

async function mergeClaimStamp(
    client: SupabaseClient,
    requestId: string,
    key: string,
): Promise<boolean> {
    const { data: row, error: selErr } = await client
        .from('goal_payout_requests')
        .select('notifications_sent')
        .eq('id', requestId)
        .maybeSingle();

    if (selErr || !row) return false;

    const prev = (row.notifications_sent ?? {}) as Record<string, unknown>;
    if (prev[key]) return false;

    // Compare-and-swap: predicate on the key still being absent, so two
    // concurrent invocations can't both win (the old read-then-write let both
    // pass the prev[key] check and, since the 'completed' stamp now gates a
    // real wallet credit, double-refund every recipient). Losing writer gets
    // zero rows. Residual: concurrent DIFFERENT-key stamps can clobber each
    // other's merged object — that only risks a duplicate push, never a
    // duplicate credit.
    const next = { ...prev, [key]: new Date().toISOString() };
    const { data: updated, error: updErr } = await client
        .from('goal_payout_requests')
        .update({ notifications_sent: next })
        .eq('id', requestId)
        .is(`notifications_sent->>${key}`, null)
        .select('id')
        .maybeSingle();

    return !updErr && !!updated;
}

function firstName(meta: Record<string, unknown>, email?: string | null): string {
    const full = typeof meta.full_name === 'string' ? meta.full_name.trim() : '';
    const name = typeof meta.name === 'string' ? meta.name.trim() : '';
    const raw = full || name || (email?.split('@')[0] ?? 'Someone');
    return raw.split(/\s+/)[0] ?? raw;
}

async function displayName(serviceClient: SupabaseClient, uid: string): Promise<string> {
    const { data, error } = await serviceClient.auth.admin.getUserById(uid);
    if (error || !data?.user) return 'Someone';
    return firstName(data.user.user_metadata as Record<string, unknown>, data.user.email ?? undefined);
}

async function fetchGoalBundle(serviceClient: SupabaseClient, requestId: string) {
    const { data: reqRow, error: reqErr } = await serviceClient
        .from('goal_payout_requests')
        .select('id, goal_id, initiator_id, status')
        .eq('id', requestId)
        .maybeSingle();

    if (reqErr || !reqRow) return null;

    const { data: goalRow } = await serviceClient
        .from('goals')
        .select('id, user_id, name, emoji')
        .eq('id', reqRow.goal_id)
        .maybeSingle();

    return { request: reqRow, goal: goalRow };
}

async function memberRefundShares(
    serviceClient: SupabaseClient,
    goalId: string,
): Promise<Map<string, { amount: number; currency: string }>> {
    const map = new Map<string, { amount: number; currency: string }>();

    const { data: rows, error } = await serviceClient
        .from('goal_contributions')
        .select('contributor_id, amount, withdrawn_amount, exchange_rate, source_currency')
        .eq('goal_id', goalId);

    if (error || !rows) return map;

    for (const r of rows as Array<{
        contributor_id: string;
        amount: number | string;
        withdrawn_amount: number | string | null;
        exchange_rate: number | string;
        source_currency: string;
    }>) {
        const amt = Number(r.amount) || 0;
        const w = Number(r.withdrawn_amount) || 0;
        const rate = Number(r.exchange_rate) || 1;
        const remGoal = amt - w;
        if (remGoal <= 0) continue;

        const src = remGoal / rate;
        const cur = r.source_currency || 'GBP';
        const prev = map.get(r.contributor_id);
        if (!prev) map.set(r.contributor_id, { amount: src, currency: cur });
        else prev.amount += src;
    }

    return map;
}

Deno.serve(async (req: Request) => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: getCorsHeaders(req) });

    try {
        const authCtx = await requireAuthenticatedUser(req);
        const { user, serviceClient } = authCtx;

        const body = (await req.json()) as NotifyBody;

        if (!body?.event) {
            return json({ error: 'Missing event' }, 400, req);
        }

        if (body.event === 'initiated') {
            const requestId = body.request_id?.trim();
            if (!requestId) return json({ error: 'Missing request_id' }, 400, req);

            const bundlePre = await fetchGoalBundle(serviceClient, requestId);
            if (!bundlePre?.goal || bundlePre.request.initiator_id !== user.id) {
                return json({ error: 'Forbidden' }, 403, req);
            }

            const claimed = await mergeClaimStamp(serviceClient, requestId, 'initiated');
            if (!claimed) return json({ sent: 0 }, 200, req);

            const bundle = bundlePre;
            const shares = await memberRefundShares(serviceClient, bundle.goal.id);

            const creatorName = await displayName(serviceClient, bundle.request.initiator_id);

            const memberIds = [...shares.keys()].filter((id) => id !== bundle.request.initiator_id);
            if (memberIds.length === 0) return json({ sent: 0 }, 200, req);

            const { data: tokens } = await serviceClient
                .from('push_tokens')
                .select('token, user_id')
                .in('user_id', memberIds);

            if (!tokens?.length) return json({ sent: 0 }, 200, req);

            const messages = tokens.map((t: { token: string; user_id: string }) => {
                const share = shares.get(t.user_id);
                const amt = share?.amount ?? 0;
                const cur = share?.currency ?? 'GBP';
                return {
                    to: t.token,
                    sound: 'default',
                    title: `💰 ${bundle.goal.emoji ?? '🎯'} ${bundle.goal.name} hit 100%!`,
                    body:
                        `${creatorName} wants to return your share of ${amt.toFixed(2)} ${cur}. Tap to respond.`,
                    data: {
                        type: 'goal_payout',
                        request_id: requestId,
                        goal_id: bundle.goal.id,
                    },
                };
            });

            // Parity with the original: 502 only on total HTTP failure. Dead
            // tokens (okCount 0) were a silent 200 before — keep that, now with
            // pruning, since the recipient can still respond in-app and a 5xx
            // here would make a successfully created payout request look failed.
            let sentCount = 0;
            try {
                const result = await sendPushAndReconcile(serviceClient, messages, 'notify-goal-payout');
                sentCount = result.okCount;
                if (result.okCount === 0) {
                    console.error(`[notify-goal-payout] initiated: no push ticket accepted (${result.deadTokens.length} dead token(s))`);
                }
            } catch (err) {
                console.error('[notify-goal-payout] initiated: Expo push failed:', err instanceof Error ? err.message : String(err));
                return json({ error: 'Push delivery failed' }, 502, req);
            }

            return json({ sent: sentCount }, 200, req);
        }

        if (body.event === 'cancelled') {
            const requestId = body.request_id?.trim();
            if (!requestId) return json({ error: 'Missing request_id' }, 400, req);

            const bundlePre = await fetchGoalBundle(serviceClient, requestId);
            if (!bundlePre?.goal || bundlePre.request.initiator_id !== user.id) {
                return json({ error: 'Forbidden' }, 403, req);
            }

            const claimed = await mergeClaimStamp(serviceClient, requestId, 'cancelled');
            if (!claimed) return json({ sent: 0 }, 200, req);

            const bundle = bundlePre;

            const { data: responderRows } = await serviceClient
                .from('goal_payout_responses')
                .select('member_id')
                .eq('payout_request_id', requestId)
                .neq('member_id', bundle.goal.user_id);

            const ids = [...new Set((responderRows ?? []).map((r: { member_id: string }) => r.member_id))];
            if (!ids.length) return json({ sent: 0 }, 200, req);

            const creatorName = await displayName(serviceClient, bundle.goal.user_id);

            const { data: tokens } = await serviceClient.from('push_tokens').select('token').in('user_id', ids);
            if (!tokens?.length) return json({ sent: 0 }, 200, req);

            const messages = tokens.map((t: { token: string }) => ({
                to: t.token,
                sound: 'default',
                title: 'Payout request cancelled',
                body: `${creatorName} cancelled the payout for ${bundle.goal.name}.`,
                data: { type: 'goal_payout_cancelled', request_id: requestId, goal_id: bundle.goal.id },
            }));

            const result = await sendPushAndReconcile(serviceClient, messages, 'notify-goal-payout');

            return json({ sent: result.okCount }, 200, req);
        }

        if (body.event === 'responded') {
            const requestId = body.request_id?.trim();
            if (!requestId || !body.responder_id) {
                return json({ error: 'Missing fields' }, 400, req);
            }

            if (body.responder_id !== user.id) {
                return json({ error: 'Forbidden' }, 403, req);
            }

            const stampKey = `response:${body.responder_id}`;
            const claimed = await mergeClaimStamp(serviceClient, requestId, stampKey);
            if (!claimed) return json({ sent: 0 }, 200, req);

            const bundle = await fetchGoalBundle(serviceClient, requestId);
            if (!bundle?.goal) return json({ error: 'Goal not found' }, 404, req);

            const creatorId = bundle.goal.user_id;

            const responderName = await displayName(serviceClient, body.responder_id);

            const { data: creatorTokens } = await serviceClient
                .from('push_tokens')
                .select('token')
                .eq('user_id', creatorId);

            if (creatorTokens?.length) {
                const title =
                    body.response === 'accepted'
                        ? `${responderName} accepted`
                        : `${responderName} declined`;
                const declineBody = 'The payout was cancelled. Tap to view.';
                const pendingBody =
                    typeof body.remaining_responders === 'number'
                        ? `Progress update — ${body.remaining_responders} response(s) still pending.`
                        : 'Progress update on your group payout.';

                const messages = creatorTokens.map((t: { token: string }) => ({
                    to: t.token,
                    sound: 'default',
                    title,
                    body: body.response === 'declined'
                        ? declineBody
                        : body.resolution === 'completed'
                            ? 'Everyone accepted — refunds are being processed.'
                            : pendingBody,
                    data: {
                        type: 'goal_payout_update',
                        request_id: requestId,
                        goal_id: bundle.goal.id,
                    },
                }));

                // Best-effort progress nudge (original was a bare fetch with no
                // ok-check): never let a push failure fail the response commit.
                try {
                    const result = await sendPushAndReconcile(serviceClient, messages, 'notify-goal-payout');
                    if (result.okCount === 0) {
                        console.error(`[notify-goal-payout] responded: no push ticket accepted (${result.deadTokens.length} dead token(s))`);
                    }
                } catch (err) {
                    console.error('[notify-goal-payout] responded: Expo push failed:', err instanceof Error ? err.message : String(err));
                }
            }

            if (body.resolution === 'completed') {
                // 1. Resolve EVERY recipient's credit (profiles + FX) BEFORE
                // claiming the once-only 'completed' stamp. If any input is
                // unavailable we must bail WITHOUT burning the claim — a burned
                // claim with unpaid credits is a permanent, silent money loss
                // (retries would see the stamp and no-op).
                const { data: wdRows, error: wdErr } = await serviceClient
                    .from('goal_withdrawals')
                    .select('withdrawer_id, source_amount, source_currency')
                    .eq('payout_request_id', requestId);
                if (wdErr) {
                    console.error('[notify-goal-payout] withdrawal fetch failed, claim NOT burned', wdErr);
                    return json({ error: 'withdrawals_unavailable' }, 503, req);
                }

                const byUser = new Map<string, { amount: number; currency: string }>();
                for (const w of (wdRows ?? []) as Array<{
                    withdrawer_id: string;
                    source_amount: number | string;
                    source_currency: string;
                }>) {
                    const uid = w.withdrawer_id;
                    const amt = Number(w.source_amount) || 0;
                    const cur = w.source_currency || 'GBP';
                    const ex = byUser.get(uid);
                    if (!ex) byUser.set(uid, { amount: amt, currency: cur });
                    else ex.amount += amt;
                }

                const allIds = [...byUser.keys()];

                const { data: profRows, error: profErr } = await serviceClient
                    .from('profiles')
                    .select('id, currency_code')
                    .in('id', allIds);
                if (profErr) {
                    console.error('[notify-goal-payout] profiles fetch failed, claim NOT burned', profErr);
                    return json({ error: 'profiles_unavailable' }, 503, req);
                }
                const currencyByUser = new Map<string, string>(
                    (profRows ?? []).map((p: { id: string; currency_code: string | null }) =>
                        [p.id, p.currency_code || 'GBP'] as [string, string]),
                );
                const rateCache = new Map<string, number>();
                const fetchRate = async (from: string, to: string): Promise<number | null> => {
                    if (from === to) return 1;
                    const key = `${from}->${to}`;
                    const hit = rateCache.get(key);
                    if (hit !== undefined) return hit;
                    try {
                        const res = await fetch(`https://open.er-api.com/v6/latest/${encodeURIComponent(from)}`);
                        if (!res.ok) return null;
                        const body = await res.json() as { result?: string; rates?: Record<string, number> };
                        const rate = body.result === 'success' ? body.rates?.[to] : undefined;
                        if (typeof rate !== 'number' || !Number.isFinite(rate)) return null;
                        rateCache.set(key, rate);
                        return rate;
                    } catch {
                        return null;
                    }
                };

                // Full credit plan up front; any missing rate aborts pre-claim.
                const creditPlan: Array<{ uid: string; credit: number; currency: string }> = [];
                for (const [uid, pack] of byUser) {
                    const homeCurrency = currencyByUser.get(uid) ?? 'GBP';
                    const rate = await fetchRate(pack.currency, homeCurrency);
                    if (rate === null) {
                        console.error(
                            '[notify-goal-payout] FX unavailable, aborting BEFORE claim',
                            uid, pack.currency, '->', homeCurrency, pack.amount,
                        );
                        return json({ error: 'fx_unavailable' }, 503, req);
                    }
                    const credit = Math.round(Math.abs(pack.amount) * rate * 100) / 100;
                    if (credit > 0) creditPlan.push({ uid, credit, currency: homeCurrency });
                }

                // 2. Claim atomically (CAS inside mergeClaimStamp) — exactly one
                // invocation proceeds to move money.
                const completedClaim = await mergeClaimStamp(serviceClient, requestId, 'completed');
                if (completedClaim) {
                    // 3. Credit each recipient's real wallet. The transactions
                    // trigger only maintains the dead current_account_balance
                    // column, so the balance move must go through the atomic
                    // adjust_wallet_balance RPC; the transactions row is the
                    // best-effort history mirror, inserted after the credit.
                    const creditedByUser = new Map<string, { amount: number; currency: string }>();
                    const failedCreditUids: string[] = [];

                    for (const { uid, credit, currency } of creditPlan) {
                        const { error: creditErr } = await serviceClient.rpc('adjust_wallet_balance', {
                            p_user_id: uid,
                            p_delta: credit,
                        });
                        if (creditErr) {
                            console.error('[notify-goal-payout] wallet credit failed', uid, creditErr);
                            failedCreditUids.push(uid);
                            continue;
                        }

                        const { error: txErr } = await serviceClient.from('transactions').insert({
                            user_id: uid,
                            amount: credit,
                            type: 'income',
                            merchant: `Refunded from ${bundle.goal.name}`,
                            category: 'Goal',
                            created_at: new Date().toISOString(),
                        });

                        if (txErr) {
                            console.error('[notify-goal-payout] history insert failed', uid, txErr);
                        }

                        creditedByUser.set(uid, { amount: credit, currency });
                    }

                    if (failedCreditUids.length) {
                        // Post-claim RPC failures can't be auto-retried (the
                        // stamp is burned) — record them on the request row so
                        // reconciliation has a durable trail beyond logs.
                        await serviceClient
                            .from('goal_payout_requests')
                            .update({
                                notifications_sent: {
                                    completed: new Date().toISOString(),
                                    completed_credit_failures: failedCreditUids,
                                },
                            })
                            .eq('id', requestId)
                            .then(({ error }) => {
                                if (error) console.error('[notify-goal-payout] failure-trail write failed', error);
                            });
                    }

                    const { data: tok } = await serviceClient.from('push_tokens').select('token, user_id').in(
                        'user_id',
                        [...creditedByUser.keys()],
                    );

                    if (tok?.length) {
                        const successMsgs = tok
                            .filter((t: { user_id: string }) => creditedByUser.has(t.user_id))
                            .map((t: { token: string; user_id: string }) => {
                                const pack = creditedByUser.get(t.user_id)!;
                                return {
                                    to: t.token,
                                    sound: 'default',
                                    title: `💸 Your share of ${bundle.goal.name} was refunded`,
                                    body: `${pack.amount.toFixed(2)} ${pack.currency} added to your spending balance.`,
                                    data: {
                                        type: 'goal_payout_completed',
                                        request_id: requestId,
                                        goal_id: bundle.goal.id,
                                    },
                                };
                            });

                        if (successMsgs.length) {
                            // Post-commit push: wallets are already credited and
                            // the 'completed' claim burned — a push failure here
                            // must never 5xx an otherwise-successful payout.
                            try {
                                const result = await sendPushAndReconcile(serviceClient, successMsgs, 'notify-goal-payout');
                                if (result.okCount === 0) {
                                    console.error(`[notify-goal-payout] completed: no push ticket accepted (${result.deadTokens.length} dead token(s))`);
                                }
                            } catch (err) {
                                console.error('[notify-goal-payout] completed: Expo push failed:', err instanceof Error ? err.message : String(err));
                            }
                        }
                    }
                }
            }

            return json({ sent: 1 }, 200, req);
        }

        return json({ error: 'Unknown event' }, 400, req);
    } catch (err) {
        if (err instanceof AuthError) {
            return authErrorResponse(err, getCorsHeaders(req));
        }
        console.error('notify-goal-payout error:', err);
        return json({ error: 'Internal server error' }, 500, req);
    }
});
