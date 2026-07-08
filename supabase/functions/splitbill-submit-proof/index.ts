// supabase/functions/splitbill-submit-proof/index.ts
// Debtor settles their share. Two shapes, both routed here (service-role) so a
// non-creator debtor isn't blocked by the creator-only UPDATE RLS policy:
//   * No screenshot → records settle_rail + reference, proof_status='submitted'
//     (optimistic "awaiting confirmation"; the creditor confirms later).
//   * With screenshot (already in split-bill-proofs) → downloads from storage,
//     OCRs for amount+reference via direct Gemini REST, and on a clean match
//     auto-marks paid via the shared splitLedger helper.
// Money never moves through STASH.
// Body: { participantId, reference?, settleRail?, proofPath? }
import { AuthError, authErrorResponse, requireAuthenticatedUser } from '../_shared/auth.ts';
import { markParticipantPaid } from '../_shared/splitLedger.ts';
import { ocrAmountWithinTolerance } from '../_shared/splitLedgerPure.ts';

const ALLOWED_ORIGINS = ['https://stashai.app', 'https://www.stashai.app', 'http://localhost:8081', 'http://localhost:19006'];
const PROOF_BUCKET = 'split-bill-proofs';

function getCorsHeaders(req?: Request) {
    const origin = req?.headers.get('Origin') ?? '';
    const allowedOrigin = ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
    return { 'Access-Control-Allow-Origin': allowedOrigin, 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
}

const GEMINI_MODEL = 'gemini-2.5-flash';
const VALID_RAILS = new Set(['paypal', 'monzo', 'revolut', 'wise', 'cashapp', 'bank', 'cash']);
const normRef = (s: string | null | undefined) => (s ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');

const EXT_TO_MIME: Record<string, string> = {
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    png: 'image/png',
    webp: 'image/webp',
    heic: 'image/heic',
    heif: 'image/heif',
};

function mimeFromProofPath(proofPath: string): string | null {
    const ext = proofPath.split('.').pop()?.toLowerCase() ?? '';
    return EXT_TO_MIME[ext] ?? null;
}

function bytesToBase64(bytes: Uint8Array): string {
    let binary = '';
    for (let i = 0; i < bytes.length; i++) {
        binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
}

async function ocrPaymentScreenshot(
    base64: string,
    mimeType: string,
): Promise<{ amount: number | null; currency: string | null; reference: string | null }> {
    const apiKey = Deno.env.get('GEMINI_API_KEY');
    if (!apiKey) {
        console.warn('[splitbill-submit-proof] no GEMINI_API_KEY — skip OCR');
        return { amount: null, currency: null, reference: null };
    }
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
        if (!res.ok) {
            console.error('[splitbill-submit-proof] gemini http', res.status);
            return { amount: null, currency: null, reference: null };
        }
        const data = await res.json();
        const cand = data?.candidates?.[0];
        if (!cand || cand.finishReason === 'MAX_TOKENS' || cand.finishReason === 'SAFETY') {
            return { amount: null, currency: null, reference: null };
        }
        let text = cand?.content?.parts?.[0]?.text ?? '';
        text = text.replace(/```json?\s*/g, '').replace(/```/g, '').trim();
        const i = text.indexOf('{'), j = text.lastIndexOf('}');
        if (i !== -1 && j > i) text = text.slice(i, j + 1);
        const parsed = JSON.parse(text);
        const amount = typeof parsed.amount === 'number' && isFinite(parsed.amount) ? Math.abs(parsed.amount) : null;
        const currency = typeof parsed.currency === 'string' && parsed.currency.trim()
            ? parsed.currency.trim().toUpperCase()
            : null;
        const reference = typeof parsed.reference === 'string' && parsed.reference.trim() ? parsed.reference.trim() : null;
        return { amount, currency, reference };
    } catch (e) {
        console.error('[splitbill-submit-proof] OCR failed (non-blocking):', e instanceof Error ? e.message : 'unknown');
        return { amount: null, currency: null, reference: null };
    }
}
Deno.serve(async (req: Request) => {
    const cors = getCorsHeaders(req);
    if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
    try {
        const ctx = await requireAuthenticatedUser(req);
        const { participantId, proofPath, settleRail, reference } = await req.json();
        if (!participantId || typeof participantId !== 'string') throw new AuthError(400, 'participantId required');
        const rail = settleRail && VALID_RAILS.has(settleRail) ? settleRail : 'bank';
        const ref = typeof reference === 'string' && reference.trim() ? reference.trim() : null;
        const haveProofPath = typeof proofPath === 'string' && !!proofPath.trim();

        const { data: row, error: fetchErr } = await ctx.serviceClient
            .from('split_bill_participants')
            .select('id, split_bill_id, user_id, amount_owed, amount_owed_local, currency_code, status, payment_reference, split_bills!inner(creator_id, status, currency)')
            .eq('id', participantId)
            .maybeSingle();
        if (fetchErr || !row) throw new AuthError(404, 'Participant not found');
        const bill = (row as {
            split_bills: { creator_id: string; status: string; currency: string };
        }).split_bills;
        const billCreatorId = bill.creator_id;
        const billStatus = bill.status;
        const billCurrency = String(bill.currency ?? 'GBP').trim().toUpperCase();
        if (billStatus !== 'open') throw new AuthError(409, `Bill is ${billStatus}`);
        const isCreator = billCreatorId === ctx.user.id;
        const isParticipant = row.user_id === ctx.user.id;
        if (!isCreator && !isParticipant) throw new AuthError(403, 'Not authorised');

        if (haveProofPath) {
            const expectedPrefix = `${row.split_bill_id}/${participantId}/`;
            if (!proofPath.startsWith(expectedPrefix)) {
                throw new AuthError(400, `proofPath must start with ${expectedPrefix}`);
            }
        }

        if (row.status === 'paid') {
            const paidRec: Record<string, unknown> = { settle_rail: rail };
            if (haveProofPath) paidRec.proof_url = proofPath;
            if (ref && !(row as { payment_reference?: string | null }).payment_reference) {
                paidRec.payment_reference = ref;
            }
            const q = ctx.serviceClient.from('split_bill_participants').update(paidRec).eq('id', participantId);
            await (haveProofPath ? q.is('proof_url', null) : q);
            return new Response(
                JSON.stringify({ ok: true, proofStatus: 'verified', paid: true, alreadyPaid: true }),
                { status: 200, headers: { ...cors, 'Content-Type': 'application/json' } },
            );
        }

        const rec: Record<string, unknown> = { proof_status: 'submitted', settle_rail: rail };
        if (haveProofPath) rec.proof_url = proofPath;
        if (ref && !(row as { payment_reference?: string | null }).payment_reference) {
            rec.payment_reference = ref;
        }
        const { error: proofErr } = await ctx.serviceClient.from('split_bill_participants').update(rec).eq('id', participantId);
        if (proofErr) throw new AuthError(500, `Could not record proof: ${proofErr.message}`);

        if (!haveProofPath) {
            return new Response(
                JSON.stringify({ ok: true, proofStatus: 'submitted', paid: false }),
                { status: 200, headers: { ...cors, 'Content-Type': 'application/json' } },
            );
        }

        const mime = mimeFromProofPath(proofPath);
        if (!mime) {
            return new Response(
                JSON.stringify({ ok: true, proofStatus: 'submitted', paid: false }),
                { status: 200, headers: { ...cors, 'Content-Type': 'application/json' } },
            );
        }

        const { data: fileData, error: dlErr } = await ctx.serviceClient.storage
            .from(PROOF_BUCKET)
            .download(proofPath);
        if (dlErr || !fileData) {
            console.error('[splitbill-submit-proof] storage download failed:', dlErr?.message);
            return new Response(
                JSON.stringify({ ok: true, proofStatus: 'submitted', paid: false }),
                { status: 200, headers: { ...cors, 'Content-Type': 'application/json' } },
            );
        }

        const bytes = new Uint8Array(await fileData.arrayBuffer());
        const b64 = bytesToBase64(bytes);
        const ocr = await ocrPaymentScreenshot(b64, mime);

        const owedLocal = Number((row as { amount_owed_local?: number }).amount_owed_local ?? row.amount_owed);
        // owedLocal is in the participant's locked currency, so the OCR'd
        // currency must be compared against THAT, not the bill currency —
        // otherwise cross-currency debtors can never auto-verify.
        const participantCurrency = String(
            (row as { currency_code?: string | null }).currency_code ?? billCurrency,
        ).trim().toUpperCase() || billCurrency;
        const currencyMismatch = ocr.currency !== null && ocr.currency !== participantCurrency;
        const amountOk = ocr.amount !== null && ocrAmountWithinTolerance(ocr.amount, owedLocal);
        const expectedRef = normRef((row as { payment_reference?: string | null }).payment_reference ?? ref);
        const refOk = expectedRef ? normRef(ocr.reference) === expectedRef : true;
        const verified = !currencyMismatch && amountOk && refOk;

        if (verified) {
            const paymentMethod = rail === 'cash' ? 'cash' : 'pis';
            try {
                await markParticipantPaid(ctx.serviceClient, {
                    participantId,
                    method: paymentMethod,
                    paymentReference: ref ?? (row as { payment_reference?: string | null }).payment_reference ?? null,
                    settleRail: rail,
                    proofStatus: 'verified',
                });
                return new Response(
                    JSON.stringify({ ok: true, proofStatus: 'verified', paid: true }),
                    { status: 200, headers: { ...cors, 'Content-Type': 'application/json' } },
                );
            } catch (e) {
                console.error('[splitbill-submit-proof] auto-mark-paid failed:', e instanceof Error ? e.message : e);
                return new Response(
                    JSON.stringify({ ok: true, proofStatus: 'submitted', paid: false }),
                    { status: 200, headers: { ...cors, 'Content-Type': 'application/json' } },
                );
            }
        }

        return new Response(
            JSON.stringify({ ok: true, proofStatus: 'submitted', paid: false }),
            { status: 200, headers: { ...cors, 'Content-Type': 'application/json' } },
        );
    } catch (err) {
        if (err instanceof AuthError) return authErrorResponse(err, cors);
        console.error('[splitbill-submit-proof] error:', err instanceof Error ? err.message : err);
        return new Response(JSON.stringify({ error: 'Internal error' }), { status: 500, headers: { ...cors, 'Content-Type': 'application/json' } });
    }
});
