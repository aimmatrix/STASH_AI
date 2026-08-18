// ============================================================================
// REFERENCE ONLY — DO NOT DEPLOY THIS FILE, DO NOT IMPORT IT.
// This is the VERBATIM source of the LIVE deployed `splitbill-mark-paid`
// edge function (version 14, deployed 2026-05-13, fetched from Supabase
// project inilmwnucqhxdnznlidt on 2026-07-01).
//
// Why it exists: this logic was deployed from an uncommitted working tree
// and exists in NO git commit. The repo's copy at
// supabase/functions/splitbill-mark-paid/index.ts has since diverged
// (it added amount_paid_local mirroring but is missing everything below).
// Agent P1 must produce the UNION of both. See agent-build/PLAN.md → P1.
// ============================================================================

import {
    AuthError,
    authErrorResponse,
    requireAuthenticatedUser,
} from '../_shared/auth.ts';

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
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
    };
}

Deno.serve(async (req: Request) => {
    const cors = getCorsHeaders(req);
    if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });

    try {
        const ctx = await requireAuthenticatedUser(req);
        const { participantId, method, paymentReference } = await req.json();

        if (!participantId || typeof participantId !== 'string') {
            throw new AuthError(400, 'participantId required');
        }
        if (method !== 'cash' && method !== 'pis') {
            throw new AuthError(400, "method must be 'cash' or 'pis'");
        }

        const { data: row, error: fetchErr } = await ctx.serviceClient
            .from('split_bill_participants')
            .select('id, split_bill_id, user_id, contact_name, amount_owed, status, is_self, split_bills!inner(id, title, currency, creator_id, status, direction, payee_contact_name)')
            .eq('id', participantId)
            .maybeSingle();

        if (fetchErr || !row) throw new AuthError(404, 'Participant not found');

        const bill = (row as any).split_bills as {
            id: string;
            title: string;
            currency: string;
            creator_id: string;
            status: string;
            direction: 'owed_to_me' | 'i_owe_them' | null;
            payee_contact_name: string | null;
        };
        const billCreatorId = bill.creator_id;
        const billStatus = bill.status;
        const direction = bill.direction ?? 'owed_to_me';
        const billTitle = bill.title;
        const billCurrency = bill.currency;
        const payeeName = bill.payee_contact_name;

        if (billStatus !== 'open') throw new AuthError(409, `Bill is ${billStatus}`);

        const isCreator = billCreatorId === ctx.user.id;
        const isParticipant = row.user_id === ctx.user.id;
        if (!isCreator && !isParticipant) throw new AuthError(403, 'Not authorised');

        if (row.status === 'paid') {
            return new Response(JSON.stringify({ ok: true, alreadyPaid: true }), {
                status: 200, headers: { ...cors, 'Content-Type': 'application/json' },
            });
        }

        const amountOwed = Number(row.amount_owed);
        const paidAt = new Date().toISOString();

        const { error: updateErr } = await ctx.serviceClient
            .from('split_bill_participants')
            .update({
                status: 'paid',
                amount_paid: amountOwed,
                payment_method: method,
                payment_reference: paymentReference ?? null,
                paid_at: paidAt,
            })
            .eq('id', participantId);

        if (updateErr) {
            console.error('[splitbill-mark-paid] update failed:', updateErr);
            throw new AuthError(500, `Update failed: ${updateErr.message}`);
        }

        const txnsToInsert: Array<Record<string, unknown>> = [];
        const walletDeltas = new Map<string, number>();
        const participantUserId = row.user_id as string | null;
        const participantIsCreator = !!participantUserId && participantUserId === billCreatorId;

        const bumpWallet = (userId: string, delta: number) => {
            walletDeltas.set(userId, (walletDeltas.get(userId) ?? 0) + delta);
        };

        if (direction === 'owed_to_me') {
            if (!row.is_self && !participantIsCreator) {
                txnsToInsert.push({
                    user_id: billCreatorId,
                    amount: amountOwed,
                    merchant: `Split: ${billTitle}`,
                    description: `from ${row.contact_name}`,
                    category: 'Split bill',
                    type: 'income',
                    currency_code: billCurrency,
                    external_id: `split:${participantId}:creator`,
                });
                bumpWallet(billCreatorId, amountOwed);
                if (participantUserId) {
                    txnsToInsert.push({
                        user_id: participantUserId,
                        amount: -amountOwed,
                        merchant: `Split: ${billTitle}`,
                        description: `paid back`,
                        category: 'Split bill',
                        type: 'expense',
                        currency_code: billCurrency,
                        external_id: `split:${participantId}:payer`,
                    });
                    bumpWallet(participantUserId, -amountOwed);
                }
            }
        } else {
            if (participantUserId) {
                const to = payeeName ? `paid ${payeeName}` : 'paid back';
                txnsToInsert.push({
                    user_id: participantUserId,
                    amount: -amountOwed,
                    merchant: `Split: ${billTitle}`,
                    description: to,
                    category: 'Split bill',
                    type: 'expense',
                    currency_code: billCurrency,
                    external_id: `split:${participantId}:payer`,
                });
                bumpWallet(participantUserId, -amountOwed);
            }
        }

        if (txnsToInsert.length > 0) {
            const externalIds = txnsToInsert.map((t) => t.external_id as string);
            const { data: existing } = await ctx.serviceClient
                .from('transactions')
                .select('user_id, external_id')
                .in('external_id', externalIds);
            const seen = new Set<string>((existing ?? []).map((r: any) => `${r.user_id}::${r.external_id}`));
            const toWrite = txnsToInsert.filter((t) => !seen.has(`${t.user_id}::${t.external_id}`));
            if (toWrite.length > 0) {
                const { error: txErr } = await ctx.serviceClient.from('transactions').insert(toWrite);
                if (txErr) {
                    console.error('[splitbill-mark-paid] activity insert failed:', txErr);
                } else {
                    for (const [userId, delta] of walletDeltas) {
                        const wroteForUser = toWrite.some((t) => t.user_id === userId);
                        if (!wroteForUser) continue;
                        const { data: profile } = await ctx.serviceClient
                            .from('profiles')
                            .select('manual_wallet_balance, wallet_balance')
                            .eq('id', userId)
                            .maybeSingle();
                        const cur = Number(profile?.manual_wallet_balance ?? profile?.wallet_balance ?? 0);
                        const next = cur + delta;
                        await ctx.serviceClient
                            .from('profiles')
                            .update({ manual_wallet_balance: next, wallet_balance: next })
                            .eq('id', userId);
                    }
                }
            }
        }

        // Auto-complete bill when every COUNTABLE participant is paid or
        // declined. For owed_to_me, the creator's own (is_self) row never
        // gets marked paid (the action is hidden) — so excluding is_self
        // here lets the bill flip to completed once the *other* debtors
        // have all settled. For i_owe_them, is_self is a real debt to the
        // off-app payee, so it counts like everyone else.
        let pendingQuery = ctx.serviceClient
            .from('split_bill_participants')
            .select('id', { count: 'exact', head: true })
            .eq('split_bill_id', row.split_bill_id)
            .not('status', 'in', '("paid","declined")');
        if (direction === 'owed_to_me') {
            pendingQuery = pendingQuery.eq('is_self', false);
        }
        const { count: pendingCount } = await pendingQuery;

        if (pendingCount === 0) {
            await ctx.serviceClient
                .from('split_bills')
                .update({ status: 'completed', completed_at: new Date().toISOString() })
                .eq('id', row.split_bill_id);
        }

        return new Response(JSON.stringify({ ok: true }), {
            status: 200, headers: { ...cors, 'Content-Type': 'application/json' },
        });
    } catch (err) {
        console.error('[splitbill-mark-paid] error:', err instanceof Error ? err.message : err);
        if (err instanceof AuthError) return authErrorResponse(err, cors);
        return new Response(
            JSON.stringify({ error: err instanceof Error ? err.message : 'Internal error' }),
            { status: 500, headers: { ...cors, 'Content-Type': 'application/json' } },
        );
    }
});
