// supabase/functions/truelayer-pis-webhook/index.ts
//
// Public TrueLayer Payments v3 webhook endpoint. Deploy with --no-verify-jwt.
// Verifies Tl-Signature before parsing the JSON body.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { verifyWebhookSignature } from '../_shared/trueLayerPisClient.ts';
import { markParticipantPaid } from '../_shared/splitLedger.ts';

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

function jsonResponse(body: JsonRecord, status = 200): Response {
    return new Response(JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json' },
    });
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

function getServiceClient(): ReturnType<typeof createClient> {
    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    if (!supabaseUrl || !supabaseServiceKey) {
        throw new Error('Supabase service env not configured');
    }
    return createClient(supabaseUrl, supabaseServiceKey);
}

function webhookState(event: JsonRecord): { state: string; executedAt: string | null } {
    const type = readString(event, ['type']);
    switch (type) {
        case 'payment_authorized':
            return { state: 'authorized', executedAt: readString(event, ['authorized_at']) };
        case 'payment_executed':
            return { state: 'executed', executedAt: readString(event, ['executed_at']) };
        case 'payment_settled':
            return { state: 'settled', executedAt: readString(event, ['settled_at']) };
        case 'payment_creditable':
            return { state: 'creditable', executedAt: readString(event, ['creditable_at']) };
        case 'payment_failed':
            return { state: 'failed', executedAt: readString(event, ['failed_at']) };
        case 'payment_canceled':
        case 'payment_cancelled':
            return { state: 'canceled', executedAt: readString(event, ['canceled_at', 'cancelled_at']) };
        default:
            return { state: 'unknown', executedAt: null };
    }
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

// Settle through the shared ledger so a bank-settled split gets the same
// amount_paid accumulation, split_payments row, and activity/wallet
// transactions as every other settle path (previously this only flipped
// `status`, leaving amount_paid at 0 and no ledger trail). The webhook and
// the client's status poll can both land for the same payment — the
// `pis:<paymentId>` idempotency key makes the second call a recorded no-op.
async function settleParticipantViaLedger(
    serviceClient: ReturnType<typeof createClient>,
    participantId: string,
    paymentId: string,
): Promise<void> {
    try {
        await markParticipantPaid(serviceClient, {
            participantId,
            method: 'pis',
            paymentReference: paymentId,
            idempotencyKey: `pis:${paymentId}`,
        });
    } catch (err) {
        // "Bill is settled/cancelled" has TWO causes: a harmless replay of a
        // payment already recorded, or a REAL bank payment that landed after
        // the bill closed. Only the first is safe to swallow — check the
        // participant's actual status before deciding. Rethrowing makes the
        // webhook 500 so TrueLayer retries rather than dropping the money.
        const msg = err instanceof Error ? err.message : String(err);
        if (/^Bill is /.test(msg)) {
            const { data: participant } = await serviceClient
                .from('split_bill_participants')
                .select('status')
                .eq('id', participantId)
                .maybeSingle();
            if ((participant as { status?: string } | null)?.status === 'paid') {
                console.warn('[pis-webhook] settle replay on closed bill ignored:', msg);
                return;
            }
            console.error(
                '[pis-unrecorded-payment] bank payment could not be recorded on a closed bill',
                { participantId, paymentId, reason: msg },
            );
        }
        throw err;
    }
}

Deno.serve(async (req: Request) => {
    if (req.method === 'OPTIONS') return new Response('ok');
    if (req.method !== 'POST') return jsonResponse({ error: 'Method not allowed' }, 405);

    const rawBody = await req.text();

    try {
        const webhookPath = new URL(req.url).pathname;
        const validSignature = await verifyWebhookSignature(req.headers, rawBody, webhookPath);
        if (!validSignature) return jsonResponse({ error: 'Invalid signature' }, 401);

        const parsed: unknown = JSON.parse(rawBody);
        if (!isRecord(parsed)) return jsonResponse({ error: 'Invalid webhook body' }, 400);

        const paymentId = readString(parsed, ['payment_id']);
        if (!paymentId) return jsonResponse({ ok: true, ignored: 'missing_payment_id' });

        const serviceClient = getServiceClient();
        const { data: existingPayment, error: lookupErr } = await serviceClient
            .from('pis_payments')
            .select('participant_id, state')
            .eq('payment_id', paymentId)
            .maybeSingle();

        if (lookupErr) {
            console.error('[pis-webhook-failed] pis payment lookup failed:', lookupErr);
            throw new Error(`Failed to load PIS payment: ${lookupErr.message}`);
        }
        if (!isRecord(existingPayment)) {
            return jsonResponse({ ok: true, ignored: 'unknown_payment_id' });
        }

        const participantId = readString(existingPayment, ['participant_id']);
        if (!participantId) throw new Error('PIS payment missing participant_id');

        const eventState = webhookState(parsed);
        const nextState = laterState(readString(existingPayment, ['state']), eventState.state);
        const { error: updateErr } = await serviceClient
            .from('pis_payments')
            .update({
                state: nextState,
                executed_at: eventState.executedAt,
                raw_event: parsed,
            })
            .eq('payment_id', paymentId);

        if (updateErr) {
            console.error('[pis-webhook-failed] pis payment update failed:', updateErr);
            throw new Error(`Failed to update PIS payment: ${updateErr.message}`);
        }

        if (isPaidState(nextState)) {
            await settleParticipantViaLedger(serviceClient, participantId, paymentId);
        }

        return jsonResponse({ ok: true });
    } catch (err) {
        console.error('[pis-webhook-failed]', err instanceof Error ? err.message : err);
        return jsonResponse({ error: 'Webhook processing failed' }, 500);
    }
});
