// supabase/functions/truelayer-pis-create/index.ts
//
// Creates a TrueLayer Payments v3 payment for a Split Bill participant.
// Body: { splitBillParticipantId: string }
// Returns: { paymentId, hppUrl }

import {
    AuthError,
    authErrorResponse,
    requireProUser,
} from '../_shared/auth.ts';
import {
    createPayment,
    PisBeneficiary,
    PisCurrency,
    PisUser,
} from '../_shared/trueLayerPisClient.ts';

const ALLOWED_ORIGINS = [
    'https://stashai.app',
    'https://www.stashai.app',
    'http://localhost:8081',
    'http://localhost:19006',
];

type JsonRecord = Record<string, unknown>;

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

function readMinorAmount(row: JsonRecord, keys: string[]): number | null {
    for (const key of keys) {
        const value = row[key];
        if (typeof value === 'number' && Number.isInteger(value) && value > 0) return value;
        if (typeof value === 'string' && /^\d+$/.test(value)) return Number(value);
    }
    return null;
}

function normalizeCurrency(value: string | null): PisCurrency {
    const currency = (value ?? 'GBP').toUpperCase();
    if (currency !== 'GBP' && currency !== 'EUR') {
        throw new AuthError(400, 'TrueLayer PIS currently supports GBP and EUR only');
    }
    return currency;
}

function userOwnsParticipant(participant: JsonRecord, userId: string): boolean {
    return [
        readString(participant, ['user_id']),
        readString(participant, ['participant_user_id']),
        readString(participant, ['payer_user_id']),
    ].includes(userId);
}

function statementReference(participantId: string, bill: JsonRecord): string {
    const raw = readString(bill, ['payment_reference', 'statement_reference', 'reference', 'title'])
        ?? `STASH ${participantId.slice(0, 8)}`;
    const clean = raw.toUpperCase().replace(/[^A-Z0-9 -]/g, ' ').replace(/\s+/g, ' ').trim();
    return (clean || `STASH ${participantId.slice(0, 8)}`).slice(0, 18);
}

function sanitizeSortCode(value: string | null): string | null {
    if (!value) return null;
    const digits = value.replace(/\D/g, '');
    return digits.length === 6 ? digits : null;
}

function sanitizeAccountNumber(value: string | null): string | null {
    if (!value) return null;
    const digits = value.replace(/\D/g, '');
    return digits.length === 8 ? digits : null;
}

function buildBeneficiary(
    bill: JsonRecord,
    bankAccount: JsonRecord | null,
): PisBeneficiary {
    const accountHolderName = readString(bill, [
        'payee_account_holder_name',
        'recipient_account_holder_name',
        'creator_account_holder_name',
        'account_holder_name',
    ]) ?? readString(bankAccount, ['account_holder_name', 'holder_name', 'account_name']);

    if (!accountHolderName) {
        throw new AuthError(400, 'Creator bank account is missing an account holder name');
    }

    const iban = readString(bill, ['payee_iban', 'recipient_iban', 'creator_iban', 'iban'])
        ?? readString(bankAccount, ['iban']);
    if (iban) {
        return {
            type: 'external_account',
            account_holder_name: accountHolderName,
            account_identifier: { type: 'iban', iban: iban.replace(/\s+/g, '').toUpperCase() },
        };
    }

    const sortCode = sanitizeSortCode(
        readString(bill, ['payee_sort_code', 'recipient_sort_code', 'creator_sort_code', 'sort_code'])
            ?? readString(bankAccount, ['sort_code']),
    );
    const accountNumber = sanitizeAccountNumber(
        readString(bill, [
            'payee_account_number',
            'recipient_account_number',
            'creator_account_number',
            'account_number',
        ]) ?? readString(bankAccount, ['account_number']),
    );

    if (!sortCode || !accountNumber) {
        throw new AuthError(
            400,
            'Creator bank account needs full sort code and account number for PIS. M1 bank_accounts currently stores masked display fields only.',
        );
    }

    return {
        type: 'external_account',
        account_holder_name: accountHolderName,
        account_identifier: {
            type: 'sort_code_account_number',
            sort_code: sortCode,
            account_number: accountNumber,
        },
    };
}

function buildPayer(userId: string, email: string | undefined, metadata: unknown): PisUser {
    const userMetadata = isRecord(metadata) ? metadata : {};
    const name =
        readString(userMetadata, ['full_name', 'name', 'display_name'])
        ?? (email ? email.split('@')[0] : 'Stash AI User');

    return {
        id: userId,
        name,
        email,
    };
}

async function readRequestBody(req: Request): Promise<{ splitBillParticipantId: string }> {
    const parsed: unknown = await req.json();
    if (!isRecord(parsed) || typeof parsed.splitBillParticipantId !== 'string') {
        throw new AuthError(400, 'Expected body { splitBillParticipantId }');
    }
    return { splitBillParticipantId: parsed.splitBillParticipantId };
}

Deno.serve(async (req: Request) => {
    const cors = getCorsHeaders(req);
    if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });

    try {
        const ctx = await requireProUser(req);
        const { splitBillParticipantId } = await readRequestBody(req);

        const { data: participantData, error: participantErr } = await ctx.serviceClient
            .from('split_bill_participants')
            .select('*')
            .eq('id', splitBillParticipantId)
            .maybeSingle();

        if (participantErr) {
            console.error('[pis-create-failed] participant lookup failed:', participantErr);
            throw new AuthError(500, `Failed to load participant: ${participantErr.message}`);
        }
        if (!isRecord(participantData)) throw new AuthError(404, 'Split bill participant not found');
        if (!userOwnsParticipant(participantData, ctx.user.id)) {
            throw new AuthError(403, 'Only the paying participant can create this payment');
        }

        const existingStates = [
            'pending',
            'authorization_required',
            'authorizing',
            'authorized',
            'executed',
            'settled',
            'creditable',
        ];
        const { data: existingPayment, error: existingErr } = await ctx.serviceClient
            .from('pis_payments')
            .select('payment_id, hpp_url, state')
            .eq('participant_id', splitBillParticipantId)
            .in('state', existingStates)
            .order('created_at', { ascending: false })
            .limit(1)
            .maybeSingle();

        if (existingErr) {
            console.error('[pis-create-failed] existing payment lookup failed:', existingErr);
            throw new AuthError(500, `Failed to check existing PIS payment: ${existingErr.message}`);
        }
        if (isRecord(existingPayment)) {
            const paymentId = readString(existingPayment, ['payment_id']);
            const hppUrl = readString(existingPayment, ['hpp_url']);
            if (paymentId && hppUrl) {
                return new Response(JSON.stringify({ paymentId, hppUrl }), {
                    status: 200,
                    headers: { ...cors, 'Content-Type': 'application/json' },
                });
            }
        }

        const splitBillId = readString(participantData, ['split_bill_id']);
        if (!splitBillId) throw new AuthError(400, 'Participant row is missing split_bill_id');

        const { data: billData, error: billErr } = await ctx.serviceClient
            .from('split_bills')
            .select('*')
            .eq('id', splitBillId)
            .maybeSingle();

        if (billErr) {
            console.error('[pis-create-failed] split bill lookup failed:', billErr);
            throw new AuthError(500, `Failed to load split bill: ${billErr.message}`);
        }
        if (!isRecord(billData)) throw new AuthError(404, 'Split bill not found');

        const creatorId = readString(billData, ['creator_id', 'user_id', 'owner_id', 'created_by']);
        const bankAccountId = readString(billData, [
            'creator_bank_account_id',
            'payee_bank_account_id',
            'recipient_bank_account_id',
            'bank_account_id',
        ]);

        let bankAccount: JsonRecord | null = null;
        if (bankAccountId) {
            const { data: bankData, error: bankErr } = await ctx.serviceClient
                .from('bank_accounts')
                .select('*')
                .eq('id', bankAccountId)
                .maybeSingle();

            if (bankErr) {
                console.error('[pis-create-failed] bank account lookup failed:', bankErr);
                throw new AuthError(500, `Failed to load payee bank account: ${bankErr.message}`);
            }
            if (!isRecord(bankData)) throw new AuthError(400, 'Creator bank account not found');
            const bankOwnerId = readString(bankData, ['user_id']);
            if (creatorId && bankOwnerId && bankOwnerId !== creatorId) {
                throw new AuthError(403, 'Selected bank account does not belong to the split bill creator');
            }
            bankAccount = bankData;
        }

        const amountMinor = readMinorAmount(participantData, [
            'amount_minor',
            'share_amount_minor',
            'amount_due_minor',
            'owed_amount_minor',
            'amount_pence',
            'share_amount_pence',
        ]);
        if (!amountMinor) throw new AuthError(400, 'Participant row is missing amount in minor units');

        const currency = normalizeCurrency(
            readString(participantData, ['currency'])
                ?? readString(billData, ['currency'])
                ?? readString(bankAccount, ['currency']),
        );
        const beneficiary = buildBeneficiary(billData, bankAccount);
        const reference = statementReference(splitBillParticipantId, billData);
        const payer = buildPayer(ctx.user.id, ctx.user.email, ctx.user.user_metadata);

        const payment = await createPayment(amountMinor, currency, beneficiary, reference, {
            idempotencyKey: splitBillParticipantId,
            user: payer,
            metadata: {
                split_bill_id: splitBillId,
                participant_id: splitBillParticipantId,
            },
        });

        const { error: insertErr } = await ctx.serviceClient
            .from('pis_payments')
            .insert({
                payment_id: payment.payment_id,
                participant_id: splitBillParticipantId,
                state: 'pending',
                amount_minor: amountMinor,
                currency,
                hpp_url: payment.hpp_url,
                raw_event: { source: 'create', payment_id: payment.payment_id },
            });

        if (insertErr) {
            console.error('[pis-create-failed] pis_payments insert failed:', insertErr);
            throw new AuthError(500, `Failed to persist PIS payment: ${insertErr.message}`);
        }

        return new Response(JSON.stringify({
            paymentId: payment.payment_id,
            hppUrl: payment.hpp_url,
        }), {
            status: 200,
            headers: { ...cors, 'Content-Type': 'application/json' },
        });
    } catch (err) {
        console.error('[pis-create-failed]', err instanceof Error ? err.message : err);
        if (err instanceof AuthError) return authErrorResponse(err, cors);
        return new Response(
            JSON.stringify({ error: err instanceof Error ? err.message : 'Internal error' }),
            { status: 500, headers: { ...cors, 'Content-Type': 'application/json' } },
        );
    }
});
