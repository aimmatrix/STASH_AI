// Saves/updates one of the caller's payment_handles. Bank rows are AES-GCM
// encrypted (bank_fields) before insert. Clears any prior default when isDefault.
// Body: { id?, kind, label?, handle?, bankCountry?, bankFields?, currencyCode?, isDefault? }
import { AuthError, authErrorResponse, requireAuthenticatedUser } from '../_shared/auth.ts';
import { encryptToken } from '../_shared/cryptoTokens.ts';

const ALLOWED_ORIGINS = ['https://stashai.co.uk', 'https://www.stashai.co.uk', 'http://localhost:8081', 'http://localhost:19006'];
function getCorsHeaders(req?: Request) {
    const origin = req?.headers.get('Origin') ?? '';
    const allowedOrigin = ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
    return { 'Access-Control-Allow-Origin': allowedOrigin, 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
}
const LINK_KINDS = new Set(['paypal', 'monzo', 'revolut', 'wise', 'cashapp']);

Deno.serve(async (req: Request) => {
    const cors = getCorsHeaders(req);
    if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
    try {
        const ctx = await requireAuthenticatedUser(req);
        const body = await req.json();
        const kind = String(body.kind ?? '');
        const isDefault = !!body.isDefault;
        if (kind !== 'bank' && !LINK_KINDS.has(kind)) throw new AuthError(400, 'invalid kind');

        let row: Record<string, unknown>;
        if (kind === 'bank') {
            const bankCountry = String(body.bankCountry ?? '').toUpperCase();
            if (!bankCountry) throw new AuthError(400, 'bankCountry required');
            if (!body.bankFields || typeof body.bankFields !== 'object') throw new AuthError(400, 'bankFields required');
            const cipher = await encryptToken(JSON.stringify(body.bankFields));
            row = { user_id: ctx.user.id, kind: 'bank', label: body.label ?? null, handle: null,
                    bank_country: bankCountry, bank_fields: cipher, currency_code: body.currencyCode ?? null, is_default: isDefault };
        } else {
            const handle = String(body.handle ?? '').trim();
            if (!handle) throw new AuthError(400, 'handle required');
            row = { user_id: ctx.user.id, kind, label: body.label ?? null, handle,
                    bank_country: null, bank_fields: null, currency_code: body.currencyCode ?? null, is_default: isDefault };
        }

        if (isDefault) {
            await ctx.serviceClient.from('payment_handles')
                .update({ is_default: false }).eq('user_id', ctx.user.id).eq('is_default', true);
        }

        let savedId = body.id ?? null;
        if (body.id) {
            const { error } = await ctx.serviceClient.from('payment_handles')
                .update(row).eq('id', body.id).eq('user_id', ctx.user.id);
            if (error) {
                console.error('[splitbill-save-handle] update failed:', error);
                throw new AuthError(500, 'Internal server error');
            }
        } else {
            const { data, error } = await ctx.serviceClient.from('payment_handles').insert(row).select('id').single();
            if (error) {
                console.error('[splitbill-save-handle] insert failed:', error);
                throw new AuthError(500, 'Internal server error');
            }
            savedId = data.id;
        }
        // NOTE: never log bank_fields / cipher.
        return new Response(JSON.stringify({ ok: true, id: savedId }), { status: 200, headers: { ...cors, 'Content-Type': 'application/json' } });
    } catch (err) {
        if (err instanceof AuthError) return authErrorResponse(err, cors);
        console.error('[splitbill-save-handle] error:', err instanceof Error ? err.message : 'unknown');
        return new Response(JSON.stringify({ error: 'Internal error' }), { status: 500, headers: { ...cors, 'Content-Type': 'application/json' } });
    }
});
