// Returns the bill creditor's payable methods to a debtor (decrypted), via the
// gated get_bill_payment_methods RPC. Body: { code: string, participantId?: string }
// Returns: { methods: Array<{ id, kind, label, handle, bankCountry, bankFields, currencyCode, isDefault }> }
import { AuthError, authErrorResponse, requireAuthenticatedUser } from '../_shared/auth.ts';
import { decryptToken } from '../_shared/cryptoTokens.ts';

const ALLOWED_ORIGINS = ['https://stashai.co.uk', 'https://www.stashai.co.uk', 'http://localhost:8081', 'http://localhost:19006'];
function getCorsHeaders(req?: Request) {
    const origin = req?.headers.get('Origin') ?? '';
    const allowedOrigin = ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
    return { 'Access-Control-Allow-Origin': allowedOrigin, 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
}

Deno.serve(async (req: Request) => {
    const cors = getCorsHeaders(req);
    if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
    try {
        const ctx = await requireAuthenticatedUser(req);
        const { code, participantId } = await req.json();
        if (!code || typeof code !== 'string') throw new AuthError(400, 'code required');

        // Use the USER client so auth.uid() is set inside the SECURITY DEFINER RPC.
        const { data: rows, error } = await ctx.userClient.rpc('get_bill_payment_methods', {
            p_code: code, p_participant_id: participantId ?? null,
        });
        if (error) {
            console.error('[splitbill-reveal-methods] get_bill_payment_methods RPC failed:', error);
            throw new AuthError(500, 'Internal server error');
        }

        const methods = await Promise.all((rows ?? []).map(async (m: any) => {
            let bankFields: unknown = null;
            if (m.kind === 'bank' && m.bank_fields) {
                try { bankFields = JSON.parse(await decryptToken(m.bank_fields)); } catch { bankFields = null; }
            }
            return { id: m.id, kind: m.kind, label: m.label, handle: m.handle,
                     bankCountry: m.bank_country, bankFields, currencyCode: m.currency_code, isDefault: m.is_default };
        }));
        // NOTE: never log decrypted bankFields.
        return new Response(JSON.stringify({ methods }), { status: 200, headers: { ...cors, 'Content-Type': 'application/json' } });
    } catch (err) {
        if (err instanceof AuthError) return authErrorResponse(err, cors);
        console.error('[splitbill-reveal-methods] error:', err instanceof Error ? err.message : 'unknown');
        return new Response(JSON.stringify({ error: 'Internal error' }), { status: 500, headers: { ...cors, 'Content-Type': 'application/json' } });
    }
});
