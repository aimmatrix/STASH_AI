// supabase/functions/splitbill-submit-proof/index.ts
// Debtor settles their share. Two shapes, both routed here (service-role) so a
// non-creator debtor isn't blocked by the creator-only UPDATE RLS policy:
//   * No screenshot → records settle_rail + reference, proof_status='submitted'
//     (optimistic "awaiting confirmation"; the creditor confirms later).
//   * With screenshot (already in split-bill-proofs) → also records proof_url,
//     OCRs the image for amount+reference via direct Gemini REST, and on a clean
//     match auto-marks paid (same transition as splitbill-mark-paid).
// Money never moves through STASH.
// Body: { participantId, reference?, settleRail?, proofPath?, imageBase64?, mimeType? }
import { AuthError, authErrorResponse, requireAuthenticatedUser } from '../_shared/auth.ts';

const ALLOWED_ORIGINS = ['https://stashai.app', 'https://www.stashai.app', 'http://localhost:8081', 'http://localhost:19006'];
function getCorsHeaders(req?: Request) {
    const origin = req?.headers.get('Origin') ?? '';
    const allowedOrigin = ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
    return { 'Access-Control-Allow-Origin': allowedOrigin, 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
}
const GEMINI_MODEL = 'gemini-2.5-flash';
const ALLOWED_MIME = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/heic', 'image/heif']);
const MAX_IMAGE_B64_CHARS = 7_000_000;
const VALID_RAILS = new Set(['paypal', 'monzo', 'revolut', 'wise', 'cashapp', 'bank', 'cash']);
const AMOUNT_TOLERANCE_RATIO = 0.01;
const AMOUNT_TOLERANCE_ABS = 1.0;
const normRef = (s: string | null | undefined) => (s ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');

async function ocrPaymentScreenshot(base64: string, mimeType: string): Promise<{ amount: number | null; reference: string | null }> {
    const apiKey = Deno.env.get('GEMINI_API_KEY');
    if (!apiKey) { console.warn('[splitbill-submit-proof] no GEMINI_API_KEY — skip OCR'); return { amount: null, reference: null }; }
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${apiKey}`;
    const prompt = `You are a precise OCR engine reading a screenshot of a completed bank transfer or payment-app (PayPal, Monzo, Revolut, Wise, Cash App) confirmation.
Return ONLY a JSON object, no markdown fences, exactly: {"amount": number|null, "currency": string|null, "reference": string|null}
- "amount": the transfer amount as a positive number, no symbols/separators (e.g. 42.50). null if not clearly visible.
- "currency": ISO 4217 if a symbol/code is visible (£->GBP,$->USD,€->EUR), else null.
- "reference": the reference/note the sender typed (often labelled Reference/Note/For), usually like STASH-XXXX. Verbatim, else null.
- Do NOT return account numbers, names, dates, or balances. If not a payment confirmation, return all nulls.`;
    const body = {
        contents: [{ role: 'user', parts: [{ text: prompt }, { inlineData: { mimeType, data: base64 } }] }],
        generationConfig: { temperature: 0, thinkingConfig: { thinkingBudget: 0 }, maxOutputTokens: 256, responseMimeType: 'application/json' },
        safetySettings: [
            { category: 'HARM_CATEGORY_HARASSMENT', threshold: 'BLOCK_NONE' },
            { category: 'HARM_CATEGORY_HATE_SPEECH', threshold: 'BLOCK_NONE' },
            { category: 'HARM_CATEGORY_SEXUALLY_EXPLICIT', threshold: 'BLOCK_NONE' },
            { category: 'HARM_CATEGORY_DANGEROUS_CONTENT', threshold: 'BLOCK_NONE' },
        ],
    };
    try {
        const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
        if (!res.ok) { console.error('[splitbill-submit-proof] gemini http', res.status); return { amount: null, reference: null }; }
        const data = await res.json();
        const cand = data?.candidates?.[0];
        if (!cand || cand.finishReason === 'MAX_TOKENS' || cand.finishReason === 'SAFETY') return { amount: null, reference: null };
        let text = cand?.content?.parts?.[0]?.text ?? '';
        text = text.replace(/```json?\s*/g, '').replace(/```/g, '').trim();
        const i = text.indexOf('{'), j = text.lastIndexOf('}');
        if (i !== -1 && j > i) text = text.slice(i, j + 1);
        const parsed = JSON.parse(text);
        const amount = typeof parsed.amount === 'number' && isFinite(parsed.amount) ? Math.abs(parsed.amount) : null;
        const reference = typeof parsed.reference === 'string' && parsed.reference.trim() ? parsed.reference.trim() : null;
        return { amount, reference };
    } catch (e) {
        console.error('[splitbill-submit-proof] OCR failed (non-blocking):', e instanceof Error ? e.message : 'unknown');
        return { amount: null, reference: null };
    }
}

Deno.serve(async (req: Request) => {
    const cors = getCorsHeaders(req);
    if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
    try {
        const ctx = await requireAuthenticatedUser(req);
        const { participantId, proofPath, imageBase64, mimeType, settleRail, reference } = await req.json();
        if (!participantId || typeof participantId !== 'string') throw new AuthError(400, 'participantId required');
        const rail = settleRail && VALID_RAILS.has(settleRail) ? settleRail : 'bank';
        const ref = typeof reference === 'string' && reference.trim() ? reference.trim() : null;
        const mime = (mimeType ?? '').toLowerCase().trim();
        const b64 = typeof imageBase64 === 'string' ? imageBase64.replace(/^data:[^;]+;base64,/, '').trim() : '';
        const haveImage = !!proofPath && ALLOWED_MIME.has(mime) && !!b64 && b64.length <= MAX_IMAGE_B64_CHARS;

        const { data: row, error: fetchErr } = await ctx.serviceClient
            .from('split_bill_participants')
            .select('id, split_bill_id, user_id, amount_owed, amount_owed_local, status, payment_reference, split_bills!inner(creator_id, status)')
            .eq('id', participantId).maybeSingle();
        if (fetchErr || !row) throw new AuthError(404, 'Participant not found');
        const billCreatorId = (row as any).split_bills.creator_id as string;
        const billStatus = (row as any).split_bills.status as string;
        if (billStatus !== 'open') throw new AuthError(409, `Bill is ${billStatus}`);
        const isCreator = billCreatorId === ctx.user.id;
        const isParticipant = row.user_id === ctx.user.id;
        if (!isCreator && !isParticipant) throw new AuthError(403, 'Not authorised');

        if (row.status === 'paid') {
            // Idempotent: persist proof_url (only if we have one and the row
            // lacks one), the rail, and backfill the reference if missing.
            const paidRec: Record<string, unknown> = { settle_rail: rail };
            if (proofPath) paidRec.proof_url = proofPath;
            if (ref && !(row as any).payment_reference) paidRec.payment_reference = ref;
            const q = ctx.serviceClient.from('split_bill_participants').update(paidRec).eq('id', participantId);
            // Only avoid clobbering an existing proof when we're actually setting one.
            await (proofPath ? q.is('proof_url', null) : q);
            return new Response(JSON.stringify({ ok: true, proofStatus: 'verified', paid: true, alreadyPaid: true }), { status: 200, headers: { ...cors, 'Content-Type': 'application/json' } });
        }

        // Always record the optimistic "submitted" state. Build the update
        // dynamically so a no-image settle still persists rail + reference.
        const rec: Record<string, unknown> = { proof_status: 'submitted', settle_rail: rail };
        if (proofPath) rec.proof_url = proofPath;
        if (ref && !(row as any).payment_reference) rec.payment_reference = ref;
        const { error: proofErr } = await ctx.serviceClient.from('split_bill_participants').update(rec).eq('id', participantId);
        if (proofErr) throw new AuthError(500, `Could not record proof: ${proofErr.message}`);

        // No screenshot → leave it awaiting-confirmation; the creditor confirms later.
        if (!haveImage) {
            return new Response(JSON.stringify({ ok: true, proofStatus: 'submitted', paid: false }), { status: 200, headers: { ...cors, 'Content-Type': 'application/json' } });
        }

        let verified = false;
        {
            const ocr = await ocrPaymentScreenshot(b64, mime);
            const owedLocal = Number((row as any).amount_owed_local ?? row.amount_owed);
            const tol = Math.max(AMOUNT_TOLERANCE_ABS, owedLocal * AMOUNT_TOLERANCE_RATIO);
            const amountOk = ocr.amount !== null && Math.abs(ocr.amount - owedLocal) <= tol;
            const expectedRef = normRef((row as any).payment_reference ?? ref);
            const refOk = expectedRef ? normRef(ocr.reference) === expectedRef : true;
            verified = amountOk && refOk;
        }

        if (verified) {
            const localOwed = Number((row as any).amount_owed_local ?? row.amount_owed);
            const { error: paidErr } = await ctx.serviceClient.from('split_bill_participants')
                .update({ status: 'paid', amount_paid: row.amount_owed, amount_paid_local: localOwed, payment_method: 'cash', paid_at: new Date().toISOString(), proof_status: 'verified' })
                .eq('id', participantId).neq('status', 'paid');
            if (paidErr) {
                console.error('[splitbill-submit-proof] auto-mark-paid failed:', paidErr.message);
                return new Response(JSON.stringify({ ok: true, proofStatus: 'submitted', paid: false }), { status: 200, headers: { ...cors, 'Content-Type': 'application/json' } });
            }
            const { count: pendingCount } = await ctx.serviceClient.from('split_bill_participants')
                .select('id', { count: 'exact', head: true }).eq('split_bill_id', row.split_bill_id).not('status', 'in', '("paid","declined")');
            if (pendingCount === 0) {
                await ctx.serviceClient.from('split_bills').update({ status: 'completed', completed_at: new Date().toISOString() }).eq('id', row.split_bill_id);
            }
            return new Response(JSON.stringify({ ok: true, proofStatus: 'verified', paid: true }), { status: 200, headers: { ...cors, 'Content-Type': 'application/json' } });
        }
        return new Response(JSON.stringify({ ok: true, proofStatus: 'submitted', paid: false }), { status: 200, headers: { ...cors, 'Content-Type': 'application/json' } });
    } catch (err) {
        if (err instanceof AuthError) return authErrorResponse(err, cors);
        console.error('[splitbill-submit-proof] error:', err instanceof Error ? err.message : err);
        return new Response(JSON.stringify({ error: 'Internal error' }), { status: 500, headers: { ...cors, 'Content-Type': 'application/json' } });
    }
});
