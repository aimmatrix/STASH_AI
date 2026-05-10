// supabase/functions/splitbill-create/index.ts
//
// Creates a split bill + participants, generates an invite code.
// Body: {
//   title: string,
//   totalAmount: number,
//   currency: string,
//   payeeBankAccountId: string | null,
//   participants: Array<{ contactName: string, amountOwed: number }>
// }
// Returns: { billId, inviteCode }

import {
    AuthError,
    authErrorResponse,
    requireProUser,
} from '../_shared/auth.ts';

const ALLOWED_ORIGINS = [
    'https://stashai.app',
    'https://www.stashai.app',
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

interface ParticipantInput {
    contactName: string;
    amountOwed: number;
}

Deno.serve(async (req: Request) => {
    const cors = getCorsHeaders(req);
    if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });

    try {
        const ctx = await requireProUser(req);
        const body = await req.json();
        const {
            title,
            totalAmount,
            currency,
            payeeBankAccountId,
            participants,
        }: {
            title: string;
            totalAmount: number;
            currency: string;
            payeeBankAccountId: string | null;
            participants: ParticipantInput[];
        } = body;

        if (!title || typeof title !== 'string' || !title.trim()) {
            throw new AuthError(400, 'title required');
        }
        if (typeof totalAmount !== 'number' || totalAmount <= 0) {
            throw new AuthError(400, 'totalAmount must be > 0');
        }
        if (!currency || typeof currency !== 'string' || currency.length !== 3) {
            throw new AuthError(400, 'currency must be 3-letter ISO');
        }
        if (!Array.isArray(participants) || participants.length === 0) {
            throw new AuthError(400, 'at least one participant required');
        }

        const sumOwed = participants.reduce((s, p) => s + (Number(p.amountOwed) || 0), 0);
        if (Math.abs(sumOwed - totalAmount) > 0.01) {
            throw new AuthError(400,
                `participant amounts (${sumOwed.toFixed(2)}) must sum to total (${totalAmount.toFixed(2)})`);
        }

        // If payeeBankAccountId provided, verify caller owns it
        if (payeeBankAccountId) {
            const { data: acct, error: acctErr } = await ctx.serviceClient
                .from('bank_accounts')
                .select('id')
                .eq('id', payeeBankAccountId)
                .eq('user_id', ctx.user.id)
                .maybeSingle();
            if (acctErr) {
                console.error('[splitbill-create] bank account lookup failed:', acctErr);
            }
            if (!acct) {
                throw new AuthError(403, 'payee bank account not found or not owned by you');
            }
        }

        // Generate invite code via DB helper
        const { data: codeRow, error: codeErr } = await ctx.serviceClient
            .rpc('generate_split_bill_invite_code');
        if (codeErr || !codeRow) {
            console.error('[splitbill-create] invite code gen failed:', codeErr);
            throw new AuthError(500, 'Failed to generate invite code');
        }
        const inviteCode = String(codeRow);

        // Insert bill
        const { data: bill, error: billErr } = await ctx.serviceClient
            .from('split_bills')
            .insert({
                creator_id: ctx.user.id,
                title: title.trim(),
                total_amount: totalAmount,
                currency: currency.toUpperCase(),
                invite_code: inviteCode,
                payee_bank_account_id: payeeBankAccountId,
                status: 'open',
            })
            .select('id')
            .single();

        if (billErr || !bill) {
            console.error('[splitbill-create] bill insert failed:', billErr);
            throw new AuthError(500, `Failed to create bill: ${billErr?.message}`);
        }

        // Insert participants — auto-link creator's row if their name is in there
        const rows = participants.map((p) => ({
            split_bill_id: bill.id,
            contact_name: p.contactName.trim(),
            amount_owed: Number(p.amountOwed),
            status: 'pending',
            // Creator can be a participant — pre-claim their slot
            user_id: null as string | null,
        }));

        const { error: partErr } = await ctx.serviceClient
            .from('split_bill_participants')
            .insert(rows);

        if (partErr) {
            console.error('[splitbill-create] participants insert failed:', partErr);
            // Rollback the bill
            await ctx.serviceClient.from('split_bills').delete().eq('id', bill.id);
            throw new AuthError(500, `Failed to add participants: ${partErr.message}`);
        }

        return new Response(JSON.stringify({
            billId: bill.id,
            inviteCode,
        }), { status: 200, headers: { ...cors, 'Content-Type': 'application/json' } });
    } catch (err) {
        console.error('[splitbill-create] error:', err instanceof Error ? err.message : err);
        if (err instanceof AuthError) return authErrorResponse(err, cors);
        return new Response(
            JSON.stringify({ error: err instanceof Error ? err.message : 'Internal error' }),
            { status: 500, headers: { ...cors, 'Content-Type': 'application/json' } },
        );
    }
});
