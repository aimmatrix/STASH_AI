// supabase/functions/splitbill-respond/index.ts
//
// Invitee accepts or declines a split-bill participant slot.
// Body: { inviteCode: string, response: 'accept' | 'decline', participantId?: string }
//
// If participantId omitted, claims the first unclaimed slot. The client
// usually shows the participant list pre-claim and lets the user pick which
// slot is theirs (matching by contact_name).
//
// On accept, this function ALSO locks the participant's local-currency view
// of the debt:
//   • Reads profiles.currency_code for the accepting user.
//   • If the bill's currency differs, fetches a live FX rate (open.er-api.com,
//     8s timeout) and writes currency_code + amount_owed_local + fx_rate_locked.
//   • If FX lookup fails, falls back to the bill currency (rate=1).
// This is the rate the participant is "charged" in for the rest of the
// bill's lifetime — display, mark-paid and PIS reconciliation all use the
// locked figures.

import {
    AuthError,
    authErrorResponse,
    requireAuthenticatedUser,
} from '../_shared/auth.ts';

interface ErApiResponse {
    result?: string;
    rates?: Record<string, number>;
}

/**
 * Fetch FX rate `from -> to` with an 8s timeout. Returns null on any failure
 * so the caller can fall back to the bill currency (rate=1) instead of
 * blocking the accept.
 */
async function fetchFxRate(from: string, to: string): Promise<number | null> {
    if (!from || !to) return null;
    const f = from.trim().toUpperCase();
    const t = to.trim().toUpperCase();
    if (f === t) return 1;
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 8000);
    try {
        const res = await fetch(`https://open.er-api.com/v6/latest/${encodeURIComponent(f)}`, {
            signal: controller.signal,
        });
        if (!res.ok) return null;
        const json = (await res.json()) as ErApiResponse;
        if (json.result && json.result !== 'success') return null;
        const r = json.rates?.[t];
        return typeof r === 'number' && Number.isFinite(r) && r > 0 ? r : null;
    } catch {
        return null;
    } finally {
        clearTimeout(timeoutId);
    }
}

// Currency-aware rounding — mirrors constants/Currencies.ts::currencyFractionDigits
// / roundMoney (same Number.EPSILON usage). Every supported currency rounds to
// 2dp except OMR (Omani Rial), which rounds to 3dp (1 rial = 1000 baisa). Deno
// edge functions can't import constants/Currencies.ts (RN-client-only bundle),
// so this is re-declared locally identical to _shared/splitMath.ts.
const currencyFractionDigits = (code: string): number => (code === 'OMR' ? 3 : 2);
const round2 = (n: number, currency: string = 'GBP') => {
    const f = 10 ** currencyFractionDigits(currency);
    return Math.round((n + Number.EPSILON) * f) / f;
};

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

Deno.serve(async (req: Request) => {
    const cors = getCorsHeaders(req);
    if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });

    try {
        const ctx = await requireAuthenticatedUser(req);
        const { inviteCode, response, participantId } = await req.json();

        if (!inviteCode || typeof inviteCode !== 'string') {
            throw new AuthError(400, 'inviteCode required');
        }
        if (response !== 'accept' && response !== 'decline') {
            throw new AuthError(400, "response must be 'accept' or 'decline'");
        }

        const { data: bill, error: billErr } = await ctx.serviceClient
            .from('split_bills')
            .select('id, status, creator_id, currency')
            .eq('invite_code', inviteCode.toUpperCase())
            .maybeSingle();

        if (billErr || !bill) throw new AuthError(404, 'Bill not found');
        if (bill.status !== 'open') throw new AuthError(409, `Bill is ${bill.status}`);
        if (bill.creator_id === ctx.user.id) {
            throw new AuthError(400, 'Creators are not invitees on their own bill');
        }

        const billCurrency = String((bill as { currency?: string }).currency ?? 'GBP')
            .trim()
            .toUpperCase();

        // Find target participant slot (we also need amount_owed for the FX lock)
        let targetId: string | null = null;
        let amountOwed = 0;
        let targetStatus: string | null = null;
        let targetAmountPaid = 0;
        if (participantId) {
            const { data: p } = await ctx.serviceClient
                .from('split_bill_participants')
                .select('id, user_id, status, amount_owed, amount_paid')
                .eq('id', participantId)
                .eq('split_bill_id', bill.id)
                .maybeSingle();
            if (!p) throw new AuthError(404, 'Participant slot not found');
            if (p.user_id && p.user_id !== ctx.user.id) {
                throw new AuthError(409, 'That slot is already claimed');
            }
            targetId = p.id;
            targetStatus = p.status;
            amountOwed = Number(p.amount_owed ?? 0);
            targetAmountPaid = Number(p.amount_paid ?? 0);
        } else {
            // Claim the first unclaimed pending slot
            const { data: first } = await ctx.serviceClient
                .from('split_bill_participants')
                .select('id, amount_owed, status, amount_paid')
                .eq('split_bill_id', bill.id)
                .is('user_id', null)
                .eq('status', 'pending')
                .order('created_at', { ascending: true })
                .limit(1)
                .maybeSingle();
            if (!first) throw new AuthError(409, 'No unclaimed slots remain');
            targetId = first.id;
            targetStatus = first.status;
            amountOwed = Number(first.amount_owed ?? 0);
            targetAmountPaid = Number(first.amount_paid ?? 0);
        }

        // A slot with recorded money on it can never be silently released: the
        // reset below zeroes amount_paid, which would orphan split_payments
        // ledger rows and the wallet/activity transactions that already moved.
        // The organizer must "mark as unpaid" first (reverse_split_payments
        // reverses the ledger atomically), then the slot can be declined.
        if (response === 'decline' && (targetStatus === 'paid' || targetAmountPaid > 0)) {
            throw new AuthError(409, 'already settled — ask the organizer to change it');
        }

        const newStatus = response === 'accept' ? 'accepted' : 'declined';

        // Build the update.
        // - accept: claim the slot for the caller (FX snapshot locked below).
        // - decline: RELEASE the slot back to the open pool (user_id NULL, status
        //   'pending') rather than stamping the decliner onto it. The previous
        //   code set user_id = caller + status 'declined', which removed the slot
        //   from get_split_bill_open_slots (filters user_id IS NULL AND
        //   status='pending') forever — permanently locking out the intended
        //   invitee, who could then never claim their own slot.
        const update: Record<string, unknown> = newStatus === 'accepted'
            ? { user_id: ctx.user.id, status: 'accepted' }
            : {
                user_id: null,
                status: 'pending',
                currency_code: billCurrency,
                amount_owed_local: 0,
                fx_rate_locked: 1,
                amount_paid: 0,
                amount_paid_local: 0,
                paid_at: null,
                payment_method: null,
                payment_reference: null,
                proof_url: null,
                proof_status: 'none',
                settle_rail: null,
            };

        if (newStatus === 'accepted') {
            // Look up the accepting user's profile currency. If we can't read
            // it (e.g. legacy account with no row), fall back to the bill
            // currency so the participant just owes in bill currency at rate 1.
            const { data: profile } = await ctx.serviceClient
                .from('profiles')
                .select('currency_code')
                .eq('id', ctx.user.id)
                .maybeSingle();

            const userCurrency = String(profile?.currency_code ?? billCurrency)
                .trim()
                .toUpperCase() || billCurrency;

            let lockedRate = 1;
            let lockedCurrency = billCurrency;
            let amountOwedLocal = amountOwed;

            if (userCurrency && userCurrency !== billCurrency) {
                const rate = await fetchFxRate(billCurrency, userCurrency);
                if (rate && Number.isFinite(rate) && rate > 0) {
                    lockedRate = rate;
                    lockedCurrency = userCurrency;
                    // Round in the participant's own accept-time currency (the one
                    // being locked here), NOT the bill currency — rate converts
                    // bill→participant, so OMR participants get 3dp precision.
                    amountOwedLocal = round2(amountOwed * rate, lockedCurrency);
                }
                // If the rate fetch fails, stay on the bill currency with
                // rate=1. The dashboard's live-FX display will still show an
                // approximate value, and the bill stays settle-able.
            }

            update.currency_code = lockedCurrency;
            update.amount_owed_local = amountOwedLocal;
            update.fx_rate_locked = lockedRate;
            // amount_paid_local stays at its column default of 0.
        }

        const { error: updateErr } = await ctx.serviceClient
            .from('split_bill_participants')
            .update(update)
            .eq('id', targetId);

        if (updateErr) {
            console.error('[splitbill-respond] update failed:', updateErr);
            throw new AuthError(500, `Update failed: ${updateErr.message}`);
        }

        return new Response(JSON.stringify({
            ok: true,
            billId: bill.id,
            participantId: targetId,
            status: newStatus,
            // Echo the lock so the client can update its cache without a roundtrip.
            currencyCode: update.currency_code ?? null,
            amountOwedLocal: update.amount_owed_local ?? null,
            fxRateLocked: update.fx_rate_locked ?? null,
        }), { status: 200, headers: { ...cors, 'Content-Type': 'application/json' } });
    } catch (err) {
        console.error('[splitbill-respond] error:', err instanceof Error ? err.message : err);
        if (err instanceof AuthError) return authErrorResponse(err, cors);
        return new Response(
            JSON.stringify({ error: err instanceof Error ? err.message : 'Internal error' }),
            { status: 500, headers: { ...cors, 'Content-Type': 'application/json' } },
        );
    }
});
