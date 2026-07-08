// lib/splitBill.ts
//
// Client wrapper for the splitbill-* edge functions + TrueLayer PIS payment
// initiation for participants paying via bank.

import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import * as FileSystem from 'expo-file-system/legacy';
import { pickChatImage } from './chatAttachments';
import {
    FunctionsFetchError,
    FunctionsHttpError,
    FunctionsRelayError,
} from '@supabase/supabase-js';
import { supabase } from './supabase';
import type { SettleRail } from './settleRails';

export type SplitBillStatus = 'open' | 'completed' | 'cancelled';
export type ParticipantStatus = 'pending' | 'accepted' | 'declined' | 'paid';
export type PaymentMethod = 'pis' | 'cash';
export type ProofStatus = 'none' | 'submitted' | 'verified' | 'rejected';
/**
 * Direction of the bill:
 *  * 'owed_to_me' — creator paid up-front; participants owe the creator
 *  * 'i_owe_them' — creator owes the participants (the other person isn't on
 *                   the app; the creator is tracking their own IOU)
 */
export type SplitBillDirection = 'owed_to_me' | 'i_owe_them';

export interface SplitBill {
    id: string;
    creator_id: string;
    title: string;
    total_amount: number;
    currency: string;
    status: SplitBillStatus;
    direction: SplitBillDirection;
    /** For i_owe_them bills: who paid up-front. Null on owed_to_me bills. */
    payee_contact_name: string | null;
    invite_code: string;
    payee_bank_account_id: string | null;
    created_at: string;
    completed_at: string | null;
    /** Set when a self-claim bill is finalized (server-written). */
    finalized_at: string | null;
}

export interface SplitBillParticipant {
    id: string;
    split_bill_id: string;
    user_id: string | null;
    contact_name: string;
    /** Owed in the BILL's settlement currency. */
    amount_owed: number;
    /** Paid in the BILL's settlement currency. */
    amount_paid: number;
    status: ParticipantStatus;
    payment_method: PaymentMethod | null;
    payment_reference: string | null;
    paid_at: string | null;
    /** True when this row represents the signed-in user's own share. */
    is_self: boolean;
    created_at: string;
    /**
     * Participant's own display currency at the moment they accepted. Equal
     * to the bill currency for same-currency participants and for pre-accept
     * rows.
     */
    currency_code: string;
    /**
     * `amount_owed * fx_rate_locked`. The amount actually charged to this
     * participant, denominated in `currency_code`. Equal to `amount_owed`
     * when same-currency.
     */
    amount_owed_local: number;
    /** Running total paid by this participant, in `currency_code`. */
    amount_paid_local: number;
    /**
     * FX rate `bill.currency → currency_code`, frozen at accept time.
     * Always `1` when same-currency or before accept.
     */
    fx_rate_locked: number;
    settle_rail: SettleRail | 'cash' | null;
    proof_url: string | null;
    proof_status: ProofStatus;
}

/**
 * Error subclass that carries the structured server response so callers
 * (via hooks/useEdgeFunctionError) can route on `code` / `status` rather
 * than string-matching messages.
 */
export class EdgeFunctionError extends Error {
    public readonly status?: number;
    public readonly code?: string;
    public readonly fn: string;
    public readonly body?: unknown;
    constructor(opts: { fn: string; message: string; status?: number; code?: string; body?: unknown }) {
        super(opts.message);
        this.name = 'EdgeFunctionError';
        this.fn = opts.fn;
        this.status = opts.status;
        this.code = opts.code;
        this.body = opts.body;
    }
}

function pickCodeFromBody(body: unknown): string | undefined {
    if (body && typeof body === 'object' && 'code' in body) {
        const c = (body as { code: unknown }).code;
        if (typeof c === 'string' && c) return c;
    }
    return undefined;
}

async function extractHttpErrorDetail(response: Response): Promise<{
    status: number;
    serverMsg: string | null;
    code: string | undefined;
    body: unknown;
}> {
    const status = response.status;
    const fallbackText = response.clone();
    let body: unknown;
    let serverMsg: string | null = null;

    try {
        body = await response.json();
        if (body && typeof body === 'object' && body !== null && 'error' in body) {
            const errField = (body as { error: unknown }).error;
            if (errField != null) {
                serverMsg = typeof errField === 'string' ? errField : JSON.stringify(errField);
            }
        }
    } catch {
        const text = await fallbackText.text();
        body = text;
        try {
            const parsed = JSON.parse(text) as unknown;
            body = parsed;
            if (parsed && typeof parsed === 'object' && parsed !== null && 'error' in parsed) {
                const errField = (parsed as { error: unknown }).error;
                if (errField != null) {
                    serverMsg = typeof errField === 'string' ? errField : JSON.stringify(errField);
                }
            }
        } catch {
            const trimmed = text.trim();
            if (trimmed) serverMsg = trimmed;
        }
    }

    return { status, serverMsg, code: pickCodeFromBody(body), body };
}

export async function invoke<T>(fn: string, payload?: unknown): Promise<T> {
    // Safety timeout: supabase-js can hang indefinitely if the edge response
    // never lands (CORS preflight, dropped socket on web). 20s is generous
    // enough for cold-start latency but short enough that the user gets a
    // real error instead of a spinning button.
    const invocation = supabase.functions.invoke<T>(fn, { body: payload ?? {} });
    const timer = new Promise<{ data: null; error: Error }>((resolve) =>
        setTimeout(
            () => resolve({ data: null, error: new Error(`${fn} timed out after 20s — check network`) }),
            20_000,
        ),
    );
    const { data, error } = (await Promise.race([invocation, timer])) as Awaited<typeof invocation>;
    if (error) {
        if (error instanceof FunctionsHttpError) {
            const res = error.context as Response;
            const statusFallback = res.status;
            let status = statusFallback;
            let code: string | undefined;
            let errorBody: unknown;
            let msg: string;
            try {
                const detail = await extractHttpErrorDetail(res);
                status = detail.status;
                code = detail.code;
                errorBody = detail.body;
                msg =
                    detail.serverMsg != null && detail.serverMsg !== ''
                        ? `${fn}: ${detail.serverMsg}`
                        : `${fn} failed (${detail.status}): ${error.message}`;
            } catch {
                errorBody = undefined;
                msg = `${fn} failed (${statusFallback}): ${error.message}`;
            }
            console.error('[splitBill] invoke error', { fn, status, code, body: errorBody });
            throw new EdgeFunctionError({ fn, message: msg, status, code, body: errorBody });
        }

        if (error instanceof FunctionsRelayError) {
            const res = error.context as Response | undefined;
            const status = res?.status;
            console.error('[splitBill] invoke error', { fn, status, body: undefined });
            throw new EdgeFunctionError({ fn, message: `Network error reaching ${fn}`, status });
        }

        if (error instanceof FunctionsFetchError) {
            console.error('[splitBill] invoke error', { fn, status: undefined, body: error.context });
            throw new EdgeFunctionError({ fn, message: `Could not reach ${fn} — check internet` });
        }

        console.error('[splitBill] invoke error', { fn, status: undefined, body: undefined });
        throw new EdgeFunctionError({ fn, message: error.message || `${fn} failed` });
    }

    if (!data) throw new EdgeFunctionError({ fn, message: `${fn} returned empty body` });
    return data;
}

export async function createSplitBill(input: {
    title: string;
    totalAmount: number;
    currency: string;
    payeeBankAccountId: string | null;
    participants: Array<{
        contactName: string;
        amountOwed: number;
        isSelf?: boolean;
        /** Optional — set when the row was picked from the FriendPicker.
         *  The edge function writes this onto split_bill_participants.user_id
         *  so the notify edge fn can push a notification to that user. */
        userId?: string | null;
    }>;
    /** Defaults to 'owed_to_me' server-side for backwards compatibility. */
    direction?: SplitBillDirection;
    /** Required when direction='i_owe_them' — the person who fronted the cost. */
    payeeContactName?: string;
    /**
     * Receipt line items for itemised bills. Only used when present; otherwise
     * the bill is a plain even/manual split.
     */
    lineItems?: Array<{
        ref: number;
        name: string;
        quantity: number;
        unitPrice: number;
        lineTotal: number;
        kind: 'item' | 'tax' | 'service' | 'discount';
    }>;
    /**
     * Pre-assigned item claims (creator-assigns flow). On self-claim bills this
     * may be empty/omitted — participants claim their own items afterwards.
     */
    claims?: Array<{
        lineItemRef: number;
        participantName: string;
        claimedQty: number;
        claimedAmount: number;
    }>;
    /**
     * 'creator' (default) — the organizer assigns items.
     * 'self' — friends tap their own items via submitSelfClaim, and the organizer
     * freezes the shares via finalizeSplitBill.
     */
    claimMode?: 'creator' | 'self';
}): Promise<{ billId: string; inviteCode: string }> {
    return invoke('splitbill-create', input);
}

export async function respondToSplitBill(input: {
    inviteCode: string;
    response: 'accept' | 'decline';
    participantId?: string;
}): Promise<{ billId: string; participantId: string; status: ParticipantStatus }> {
    return invoke('splitbill-respond', input);
}

export async function markParticipantPaid(input: {
    participantId: string;
    method: PaymentMethod;
    paymentReference?: string;
}): Promise<{ ok: boolean }> {
    return invoke('splitbill-mark-paid', input);
}

export async function rejectParticipantProof(participantId: string): Promise<{ ok: boolean }> {
    return invoke('splitbill-mark-paid', { participantId, action: 'reject_proof' });
}

// ─────────────────────────────────────────────────────────────────────────────
// Self-claim split bills
// ─────────────────────────────────────────────────────────────────────────────

/** A receipt line item as returned by the get_split_bill_items RPC. */
export interface SplitBillItem {
    id: string;
    name: string;
    quantity: number;
    unit_price: number;
    line_total: number;
    kind: string;
    /** Total qty already claimed across ALL participants (for "remaining" UI). */
    claimed_qty: number;
}

/**
 * Submits the items the caller ordered on a self-claim bill. The caller either
 * owns an existing accepted slot (`participantId`) or self-adds as a new
 * participant (`addMeAsNew`). `claimedQty: 0` rows un-claim that item. The
 * server computes the owed amount from unit_price — the client never sends money
 * figures. Returns the resolved participant id + bill id.
 */
export async function submitSelfClaim(input: {
    inviteCode: string;
    participantId?: string;
    addMeAsNew?: { contactName: string };
    claims: Array<{ lineItemId: string; claimedQty: number }>;
}): Promise<{ participantId: string; billId: string }> {
    const res = await invoke<{ participantId: string; billId: string }>(
        'splitbill-self-claim',
        input,
    );
    return { participantId: res.participantId, billId: res.billId };
}

/**
 * Organizer-only. Freezes the authoritative owed amount for every participant
 * from the current claims, then returns how much of the bill is still unclaimed
 * (the organizer covers this in v1).
 */
export async function finalizeSplitBill(
    billId: string,
): Promise<{ ok: boolean; unclaimedAmount: number }> {
    const res = await invoke<{ ok: boolean; unclaimedAmount: number }>(
        'splitbill-finalize',
        { billId },
    );
    return { ok: res.ok, unclaimedAmount: res.unclaimedAmount };
}

/**
 * Fetches the receipt line items (with per-item aggregate claimed qty) for an
 * OPEN bill by its invite code, so a joiner who is not yet a participant can see
 * what to claim. Calls the RLS-bypassing get_split_bill_items RPC (gated on the
 * code). Returns [] when the bill isn't found / isn't open.
 */
export async function fetchSplitBillItemsByCode(code: string): Promise<SplitBillItem[]> {
    const { data, error } = await supabase.rpc('get_split_bill_items', {
        p_code: code.toUpperCase(),
    });
    if (error) {
        throw new EdgeFunctionError({
            fn: 'get_split_bill_items',
            message: error.message || 'Could not load receipt items',
        });
    }
    return ((data ?? []) as SplitBillItem[]).map((r) => ({
        id: r.id,
        name: r.name,
        quantity: Number(r.quantity),
        unit_price: Number(r.unit_price),
        line_total: Number(r.line_total),
        kind: r.kind,
        claimed_qty: Number(r.claimed_qty),
    }));
}

/**
 * Initiates a TrueLayer PIS payment for a participant. Opens the bank's
 * authorisation flow in a browser, returns once the user comes back. Polls
 * `truelayer-pis-status` once on return; the truelayer-pis-webhook also
 * advances the participant row asynchronously.
 */
export async function payParticipantViaBank(participantId: string): Promise<{
    paymentId: string;
    state: string;
}> {
    const { paymentId, hppUrl } = await invoke<{ paymentId: string; hppUrl: string }>(
        'truelayer-pis-create',
        { splitBillParticipantId: participantId },
    );

    const returnUrl = Linking.createURL('truelayer-pis-return');
    const result = await WebBrowser.openAuthSessionAsync(hppUrl, returnUrl);

    if (result.type === 'cancel' || result.type === 'dismiss') {
        throw new Error('Payment cancelled');
    }

    // Poll once to reconcile (webhook will also fire server-side)
    const status = await invoke<{ state: string }>('truelayer-pis-status', { paymentId });
    return { paymentId, state: status.state };
}

export function formatSplitAmount(amount: number, currency: string): string {
    return new Intl.NumberFormat('en-GB', {
        style: 'currency', currency: currency || 'GBP',
    }).format(amount);
}

// ── Proof of payment — upload a confirmation screenshot + best-effort OCR ──────
const PROOF_BUCKET = 'split-bill-proofs';
const MAX_PROOF_B64_CHARS = 7_000_000;
const PROOF_MIME_EXT: Record<string, string> = { 'image/jpeg': 'jpg', 'image/jpg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/heic': 'heic', 'image/heif': 'heif' };
function proofBase64ToBytes(b64: string): Uint8Array {
    const binary = globalThis.atob(b64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
}
export async function pickProofScreenshot(): Promise<{ uri: string; mime: string } | null> {
    const picked = await pickChatImage();
    if (!picked) return null;
    return { uri: picked.uri, mime: picked.mime ?? 'image/jpeg' };
}
/**
 * Settle a participant's share — the single client entry point for "I've paid".
 * Routes BOTH the no-screenshot and with-screenshot cases through the
 * service-role edge fn `splitbill-submit-proof`. A direct client update is NOT
 * usable here: split_bill_participants only has a creator-only UPDATE RLS
 * policy, so a debtor (non-creator) settling their own row would silently match
 * zero rows. The edge fn persists the reference so the creditor can reconcile.
 */
export async function settleParticipant(input: {
    billId: string; participantId: string; reference: string; settleRail?: SettleRail; image?: { uri: string; mime: string };
}): Promise<{ proofStatus: ProofStatus; paid: boolean }> {
    const { billId, participantId, reference, settleRail, image } = input;
    let proofPath: string | undefined;
    if (image) {
        const b64 = await FileSystem.readAsStringAsync(image.uri, { encoding: FileSystem.EncodingType.Base64 });
        if (!b64) throw new EdgeFunctionError({ fn: 'settleParticipant', message: 'Could not read the screenshot.' });
        if (b64.length > MAX_PROOF_B64_CHARS) throw new EdgeFunctionError({ fn: 'settleParticipant', message: 'Screenshot too large (max ~5MB).' });
        const mimeType = (image.mime || 'image/jpeg').toLowerCase();
        const ext = PROOF_MIME_EXT[mimeType] ?? 'jpg';
        const key = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
        proofPath = `${billId}/${participantId}/${key}.${ext}`;
        const { error: upErr } = await supabase.storage.from(PROOF_BUCKET).upload(proofPath, proofBase64ToBytes(b64), { contentType: mimeType, upsert: false });
        if (upErr) throw new EdgeFunctionError({ fn: 'settleParticipant', message: upErr.message || 'Upload failed' });
    }
    // The edge fn downloads the image from storage itself (via proofPath) and
    // validates the path prefix server-side — it no longer accepts an inline
    // imageBase64 payload (see splitbill-submit-proof).
    const res = await invoke<{ ok: boolean; proofStatus: ProofStatus; paid: boolean }>('splitbill-submit-proof',
        { participantId, reference, settleRail: settleRail ?? 'bank', proofPath });
    return { proofStatus: res.proofStatus, paid: res.paid };
}
export async function getProofSignedUrl(proofPath: string): Promise<string | null> {
    if (!proofPath) return null;
    const { data, error } = await supabase.storage.from(PROOF_BUCKET).createSignedUrl(proofPath, 3600);
    return error || !data?.signedUrl ? null : data.signedUrl;
}
