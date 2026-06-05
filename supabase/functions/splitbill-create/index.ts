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
    /** Optional — when the client picks a friend, this carries their user_id so
     *  the row is auto-linked and the notify edge fn can push a notification. */
    userId?: string | null;
}

function jsonError(
    status: number,
    error: string,
    code: string,
    cors: Record<string, string>,
): Response {
    return new Response(
        JSON.stringify({ error, code }),
        { status, headers: { ...cors, 'Content-Type': 'application/json' } },
    );
}

Deno.serve(async (req: Request) => {
    const cors = getCorsHeaders(req);
    if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });

    console.log('[splitbill-create] start', {
        hasAuth: !!req.headers.get('Authorization'),
        origin: req.headers.get('Origin'),
    });

    try {
        let body: unknown;
        try {
            body = await req.json();
        } catch {
            return jsonError(400, 'Request body must be valid JSON.', 'validation_failed', cors);
        }

        const {
            title,
            totalAmount,
            currency,
            payeeBankAccountId,
            participants,
            direction,
        }: {
            title: string;
            totalAmount: number;
            currency: string;
            payeeBankAccountId: string | null;
            participants: ParticipantInput[];
            direction?: 'owed_to_me' | 'i_owe_them';
        } = body as {
            title: string;
            totalAmount: number;
            currency: string;
            payeeBankAccountId: string | null;
            participants: ParticipantInput[];
            direction?: 'owed_to_me' | 'i_owe_them';
        };

        const resolvedDirection: 'owed_to_me' | 'i_owe_them' =
            direction === 'i_owe_them' ? 'i_owe_them' : 'owed_to_me';

        if (!title || typeof title !== 'string' || !title.trim()) {
            return jsonError(400, 'Title is required.', 'validation_failed', cors);
        }
        if (typeof totalAmount !== 'number' || totalAmount <= 0) {
            return jsonError(400, 'Total amount must be greater than 0.', 'validation_failed', cors);
        }
        if (!currency || typeof currency !== 'string' || currency.length !== 3) {
            return jsonError(400, 'Currency must be a 3-letter ISO code.', 'validation_failed', cors);
        }
        if (!Array.isArray(participants) || participants.length === 0) {
            return jsonError(400, 'At least one participant is required.', 'validation_failed', cors);
        }
        if (participants.some((p) =>
            !p ||
            typeof p.contactName !== 'string' ||
            !p.contactName.trim() ||
            typeof p.amountOwed !== 'number' ||
            p.amountOwed <= 0
        )) {
            return jsonError(
                400,
                'Each participant must include a name and amount owed greater than 0.',
                'validation_failed',
                cors,
            );
        }

        const sumOwed = participants.reduce((s, p) => s + (Number(p.amountOwed) || 0), 0);
        if (Math.abs(sumOwed - totalAmount) > 0.01) {
            return jsonError(
                400,
                `Participant amounts (${sumOwed.toFixed(2)}) must sum to total (${totalAmount.toFixed(2)}).`,
                'validation_failed',
                cors,
            );
        }

        let ctx;
        try {
            ctx = await requireProUser(req);
        } catch (err) {
            if (err instanceof AuthError && err.status === 402) {
                return jsonError(
                    402,
                    'This is a Pro feature. Upgrade to Stash Pro to create split bills.',
                    'pro_required',
                    cors,
                );
            }
            if (err instanceof AuthError) {
                return jsonError(err.status, err.message, 'auth_error', cors);
            }
            throw err;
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
                return jsonError(
                    403,
                    'Selected bank account was not found or is not owned by you.',
                    'bank_account_not_owned',
                    cors,
                );
            }
        }

        // Generate invite code via DB helper
        const { data: codeRow, error: codeErr } = await ctx.serviceClient
            .rpc('generate_split_bill_invite_code');
        if (codeErr || !codeRow) {
            console.error('[splitbill-create] invite code gen failed:', codeErr);
            return jsonError(
                500,
                'Could not generate an invite code. Please try again.',
                'invite_code_failed',
                cors,
            );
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
                direction: resolvedDirection,
            })
            .select('id')
            .single();

        if (billErr || !bill) {
            console.error('[splitbill-create] bill insert failed:', billErr);
            return jsonError(
                500,
                'Could not create the split bill. Please try again.',
                'bill_insert_failed',
                cors,
            );
        }

        // Insert participants — auto-link creator's row if their name is in there
        const billCurrency = currency.toUpperCase();
        const rows = participants.map((p) => ({
            split_bill_id: bill.id,
            contact_name: p.contactName.trim(),
            amount_owed: Number(p.amountOwed),
            // Multi-currency snapshot (see migration 20260522000000): at creation
            // the participant's local currency is unknown, so we snapshot the bill
            // currency at rate 1 (amount_owed_local === amount_owed). splitbill-respond
            // re-locks currency_code / amount_owed_local / fx_rate_locked to the
            // participant's own currency when they accept. amount_owed_local is
            // NOT NULL with no default, so it MUST be set here or the insert 23502s.
            amount_owed_local: Number(p.amountOwed),
            currency_code: billCurrency,
            fx_rate_locked: 1,
            status: 'pending',
            // Pre-link to the friend's user_id when the client passes one. Auth
            // boundary: we only trust this when the client is the bill creator
            // (which requireAuthenticatedUser already enforces above) and we
            // never let them set their own user_id this way — self goes via
            // the existing contactName='You' branch.
            user_id: p.userId && p.userId !== ctx.user.id ? p.userId : null,
        }));

        const { error: partErr } = await ctx.serviceClient
            .from('split_bill_participants')
            .insert(rows);

        if (partErr) {
            console.error('[splitbill-create] participants insert failed:', partErr);
            // Rollback the bill
            await ctx.serviceClient.from('split_bills').delete().eq('id', bill.id);
            return jsonError(
                500,
                'Could not add split bill participants. Please try again.',
                'participants_failed',
                cors,
            );
        }

        console.log('[splitbill-create] success', {
            billId: bill.id,
            participantCount: rows.length,
        });

        return new Response(JSON.stringify({
            billId: bill.id,
            inviteCode,
        }), { status: 200, headers: { ...cors, 'Content-Type': 'application/json' } });
    } catch (err) {
        console.error('[splitbill-create] error:', err instanceof Error ? err.message : err);
        if (err instanceof AuthError) {
            const authResp = authErrorResponse(err, cors);
            if (authResp.status >= 500) {
                return jsonError(500, 'Internal server error.', 'internal_error', cors);
            }
            return jsonError(authResp.status, err.message, 'auth_error', cors);
        }
        return new Response(
            JSON.stringify({ error: 'Internal server error.', code: 'internal_error' }),
            {
                status: 500,
                headers: { ...cors, 'Content-Type': 'application/json' },
            },
        );
    }
});
