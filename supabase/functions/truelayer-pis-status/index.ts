// supabase/functions/truelayer-pis-status/index.ts
//
// Polls TrueLayer Payments v3 for a PIS payment and advances the split-bill
// participant to paid when the payment is terminal-successful.
// Body: { paymentId: string }

import {
    AuthError,
    authErrorResponse,
    requireProUser,
} from '../_shared/auth.ts';
import { getPaymentStatus } from '../_shared/trueLayerPisClient.ts';

const ALLOWED_ORIGINS = [
    'https://stashai.app',
    'https://www.stashai.app',
    'http://localhost:8081',
    'http://localhost:19006',
];

type JsonRecord = Record<string, unknown>;

const STATE_RANK: Record<string, number> = {
    pending: 0,
    authorization_required: 1,
    authorizing: 2,
    authorized: 3,
    executed: 4,
    creditable: 5,
    settled: 6,
    failed: 10,
    canceled: 10,
    unknown: 0,
};

function getCorsHeaders(req?: Request) {
    const origin = req?.headers.get('Origin') ?? '';
    const allowedOrigin = ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
    return {
        'Access-Control-Allow-Origin': allowedOrigin,
        'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
    };
}

function isRecord(value: unknown): value is JsonRecord {
    return !!value && typeof value === 'object' && !Array.isArray(value);
}

function readString(row: JsonRecord | null, keys: string[]): string | null {
    if (!row) return null;
    for (const key of keys) {
        const value = row[key];
        if (typeof value === 'string' && value.trim()) return value.trim();
    }
    return null;
}

function userOwnsParticipant(participant: JsonRecord, userId: string): boolean {
    return [
        readString(participant, ['user_id']),
        readString(participant, ['participant_user_id']),
        readString(participant, ['payer_user_id']),
    ].includes(userId);
}

function normalizeState(status: string): string {
    return Object.hasOwn(STATE_RANK, status) ? status : 'unknown';
}

function isPaidState(state: string): boolean {
    return state === 'executed' || state === 'settled' || state === 'creditable';
}

function laterState(currentState: string | null, incomingState: string): string {
    if (currentState && isPaidState(currentState) && (incomingState === 'failed' || incomingState === 'canceled')) {
        return currentState;
    }
    const currentRank = currentState ? STATE_RANK[currentState] ?? 0 : 0;
    const incomingRank = STATE_RANK[incomingState] ?? 0;
    return incomingRank >= currentRank ? incomingState : currentState ?? incomingState;
}

async function markParticipantPaid(
    serviceClient: ReturnType<typeof import('https://esm.sh/@supabase/supabase-js@2').createClient>,
    participantId: string,
    paidAt: string,
): Promise<void> {
    const { error: richUpdateErr } = await serviceClient
        .from('split_bill_participants')
        .update({ status: 'paid', paid_at: paidAt })
        .eq('id', participantId);

    if (!richUpdateErr) return;

    console.error('[pis-status-failed] participant paid_at update failed:', richUpdateErr);
    const { error: fallbackErr } = await serviceClient
        .from('split_bill_participants')
        .update({ status: 'paid' })
        .eq('id', participantId);

    if (fallbackErr) {
        console.error('[pis-status-failed] participant status update failed:', fallbackErr);
        throw new Error(`Failed to mark participant paid: ${fallbackErr.message}`);
    }
}

async function readRequestBody(req: Request): Promise<{ paymentId: string }> {
    const parsed: unknown = await req.json();
    if (!isRecord(parsed) || typeof parsed.paymentId !== 'string') {
        throw new AuthError(400, 'Expected body { paymentId }');
    }
    return { paymentId: parsed.paymentId };
}

Deno.serve(async (req: Request) => {
    const cors = getCorsHeaders(req);
    if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });

    try {
        const ctx = await requireProUser(req);
        const { paymentId } = await readRequestBody(req);

        const { data: pisPayment, error: pisErr } = await ctx.serviceClient
            .from('pis_payments')
            .select('payment_id, participant_id, state')
            .eq('payment_id', paymentId)
            .maybeSingle();

        if (pisErr) {
            console.error('[pis-status-failed] pis payment lookup failed:', pisErr);
            throw new AuthError(500, `Failed to load PIS payment: ${pisErr.message}`);
        }
        if (!isRecord(pisPayment)) throw new AuthError(404, 'PIS payment not found');

        const participantId = readString(pisPayment, ['participant_id']);
        if (!participantId) throw new AuthError(500, 'PIS payment missing participant_id');

        const { data: participantData, error: participantErr } = await ctx.serviceClient
            .from('split_bill_participants')
            .select('*')
            .eq('id', participantId)
            .maybeSingle();

        if (participantErr) {
            console.error('[pis-status-failed] participant lookup failed:', participantErr);
            throw new AuthError(500, `Failed to load participant: ${participantErr.message}`);
        }
        if (!isRecord(participantData)) throw new AuthError(404, 'Split bill participant not found');
        if (!userOwnsParticipant(participantData, ctx.user.id)) {
            throw new AuthError(403, 'Only the paying participant can poll this payment');
        }

        const status = await getPaymentStatus(paymentId);
        const incomingState = normalizeState(status.status);
        const nextState = laterState(readString(pisPayment, ['state']), incomingState);
        const executedAt = status.executed_at ?? status.settled_at;

        const { error: updateErr } = await ctx.serviceClient
            .from('pis_payments')
            .update({
                state: nextState,
                amount_minor: status.amount_in_minor || undefined,
                currency: status.currency || undefined,
                executed_at: executedAt,
                raw_event: status.raw,
            })
            .eq('payment_id', paymentId);

        if (updateErr) {
            console.error('[pis-status-failed] pis payment update failed:', updateErr);
            throw new AuthError(500, `Failed to persist PIS status: ${updateErr.message}`);
        }

        if (isPaidState(nextState)) {
            await markParticipantPaid(ctx.serviceClient, participantId, executedAt ?? new Date().toISOString());
        }

        return new Response(JSON.stringify({
            paymentId,
            state: nextState,
            amountMinor: status.amount_in_minor,
            currency: status.currency,
            executedAt,
        }), {
            status: 200,
            headers: { ...cors, 'Content-Type': 'application/json' },
        });
    } catch (err) {
        console.error('[pis-status-failed]', err instanceof Error ? err.message : err);
        if (err instanceof AuthError) return authErrorResponse(err, cors);
        return new Response(
            JSON.stringify({ error: err instanceof Error ? err.message : 'Internal error' }),
            { status: 500, headers: { ...cors, 'Content-Type': 'application/json' } },
        );
    }
});
