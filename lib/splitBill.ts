// lib/splitBill.ts
//
// Client wrapper for the splitbill-* edge functions + TrueLayer PIS payment
// initiation for participants paying via bank.

import { accessBlocks, openAccessFor } from './access/accessGateRegistry';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import * as FileSystem from 'expo-file-system/legacy';
import { pickChatImage } from './chatAttachments';
import { base64ToUint8Array } from './base64';
import {
    FunctionsFetchError,
    FunctionsHttpError,
    FunctionsRelayError,
} from '@supabase/supabase-js';
import { emitDashboardInvalidate } from './offlineEvents';
import { supabase } from './supabase';
import { formatIsolatedAmount } from './currencyBidi';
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
    /**
     * Amount the debtor DECLARED they paid (bill currency), awaiting the
     * creditor's confirmation. NULL when there's no outstanding declaration —
     * confirming then settles the whole remainder, as it always did.
     *
     * OPTIONAL because hooks/useSplitBills.ts uses an explicit column list; it
     * is `undefined` until `pending_amount, pending_amount_local` are added to
     * that select. Every read site guards with `Number(x || 0)`.
     */
    pending_amount?: number | null;
    /** Same declaration in `currency_code`. Display only. */
    pending_amount_local?: number | null;
    /**
     * When the creator last chased this person (ISO timestamp), and how many
     * times. Written by `recordReminderSent`.
     *
     * OPTIONAL for two compounding reasons: the migration that adds these two
     * columns is NOT on production yet, AND hooks/useSplitBills.ts selects
     * participants with an explicit column list that does not name them. Both
     * are therefore `undefined` on every row the app currently loads. Every
     * read site must treat undefined/null as "never reminded, count 0" — see
     * lib/splitReminders.ts.
     */
    last_reminded_at?: string | null;
    reminder_count?: number | null;
}

/** One payment against a participant's share (split_payments ledger row). */
export interface SplitPayment {
    id: string;
    participant_id: string;
    /** Amount in the BILL's currency. */
    amount: number;
    currency: string;
    /** Same payment in the payer's currency. */
    amount_local: number;
    currency_local: string;
    settle_rail: SettleRail | 'cash' | null;
    payment_method: PaymentMethod | null;
    payment_reference: string | null;
    note: string | null;
    created_at: string;
}

/**
 * How much of a participant's share is still outstanding, in the payer's own
 * currency. Every partial-payment UI figure derives from this — never subtract
 * `amount_owed - amount_paid` inline, the local/bill denominations differ.
 */
export function remainingOwedLocal(p: SplitBillParticipant): number {
    const owed = Number(p.amount_owed_local || p.amount_owed || 0);
    const paid = Number(p.amount_paid_local || 0);
    return Math.max(0, owed - paid);
}

/**
 * What a payment claim waiting on the creditor is worth, in the BILL currency
 * (both columns below are bill-denominated): the part payment the payer
 * declared, otherwise everything still outstanding. That is the figure
 * splitbill-mark-paid applies on Confirm, so a Confirm button can name it.
 * Display only — the server does the real clamp.
 */
export function claimAmountBill(
    p: Pick<SplitBillParticipant, 'pending_amount' | 'amount_owed' | 'amount_paid'>,
): number {
    const remaining = Math.max(0, Number(p.amount_owed || 0) - Number(p.amount_paid || 0));
    const declared = Number(p.pending_amount || 0);
    // apply_split_payment records the smaller of the two — a share edited down
    // after the claim must not leave the button naming more than it records.
    return declared > 0 ? Math.min(declared, remaining) : remaining;
}

/**
 * The payment screenshot to show for this row, or null. A cash claim never
 * carries one (nothing to photograph), so any proof_url on a cash row is left
 * over from an earlier claim — a rejected screenshot or a past instalment —
 * and must not sit next to Confirm as if it were evidence for this one.
 */
export function visibleProofPath(p: Pick<SplitBillParticipant, 'proof_url' | 'settle_rail'>): string | null {
    if (!p.proof_url || p.settle_rail === 'cash') return null;
    return p.proof_url;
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
    participants: {
        contactName: string;
        amountOwed: number;
        isSelf?: boolean;
        /** Optional — set when the row was picked from the FriendPicker.
         *  The edge function writes this onto split_bill_participants.user_id
         *  so the notify edge fn can push a notification to that user. */
        userId?: string | null;
    }[];
    /** Defaults to 'owed_to_me' server-side for backwards compatibility. */
    direction?: SplitBillDirection;
    /** Required when direction='i_owe_them' — the person who fronted the cost. */
    payeeContactName?: string;
    /**
     * "I owe a FRIEND" IOU: the server creates the bill from the creditor's
     * side — creator_id = this friend, direction owed_to_me, the caller as the
     * sole accepted participant — so it shows up in the friend's list as money
     * owed to them. Requires an accepted friendship; participants must be the
     * single is_self row. Ignored for any other shape.
     */
    iouCreditorUserId?: string | null;
    /**
     * Receipt line items for itemised bills. Only used when present; otherwise
     * the bill is a plain even/manual split.
     */
    lineItems?: {
        ref: number;
        name: string;
        quantity: number;
        unitPrice: number;
        lineTotal: number;
        kind: 'item' | 'tax' | 'service' | 'discount';
    }[];
    /**
     * Pre-assigned item claims (creator-assigns flow). On self-claim bills this
     * may be empty/omitted — participants claim their own items afterwards.
     */
    claims?: {
        lineItemRef: number;
        participantName: string;
        claimedQty: number;
        claimedAmount: number;
    }[];
    /**
     * 'creator' (default) — the organizer assigns items.
     * 'self' — friends tap their own items via submitSelfClaim, and the organizer
     * freezes the shares via finalizeSplitBill.
     */
    claimMode?: 'creator' | 'self';
}): Promise<{ billId: string; inviteCode: string }> {
    // Seven-day access pilot: a new shared bill is new use (settling an
    // existing one is not, and has no gate). The caller keeps its draft.
    if (accessBlocks('coreWrite')) {
        openAccessFor('split_bill_create');
        throw new Error('access_required');
    }
    return invoke('splitbill-create', input);
}

export async function respondToSplitBill(input: {
    inviteCode: string;
    response: 'accept' | 'decline';
    participantId?: string;
}): Promise<{ billId: string; participantId: string; status: ParticipantStatus }> {
    return invoke('splitbill-respond', input);
}

export interface MarkPaidResult {
    ok: boolean;
    alreadyPaid?: boolean;
    /** Amount actually applied after server-side clamping (bill currency). */
    appliedAmount?: number;
    amountPaid?: number;
    remainingAmount?: number;
    fullyPaid?: boolean;
    billCompleted?: boolean;
    paymentId?: string | null;
}

/**
 * Creditor-side confirm / cash settle.
 *
 * `amount` is optional and denominated in the BILL currency. Omit it and the
 * server settles whatever is still outstanding — or, when the debtor already
 * declared a partial amount (`pending_amount`), exactly that declaration. The
 * server clamps in every case, so an over-payment is not expressible.
 */
export async function markParticipantPaid(input: {
    participantId: string;
    method: PaymentMethod;
    paymentReference?: string;
    amount?: number;
    note?: string;
    /** Dedup token — pass one for anything a double-tap could replay. */
    idempotencyKey?: string;
}): Promise<MarkPaidResult> {
    // The server credits the creditor's wallet; invoke throws on failure, so
    // this only runs once the payment has landed.
    const result = await invoke<MarkPaidResult>('splitbill-mark-paid', input);
    emitDashboardInvalidate('split-bill-paid');
    return result;
}

/**
 * Payment history for a bill. RLS decides the scope: the creator sees every
 * participant's payments, a participant sees only their own rows.
 */
export async function fetchSplitPayments(billId: string): Promise<SplitPayment[]> {
    const { data, error } = await supabase.rpc('get_split_payments', { p_bill_id: billId });
    if (error) {
        throw new EdgeFunctionError({
            fn: 'get_split_payments',
            message: error.message || 'Could not load payment history',
        });
    }
    return ((data ?? []) as SplitPayment[]).map((r) => ({
        ...r,
        amount: Number(r.amount),
        amount_local: Number(r.amount_local),
    }));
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
 * figures. Returns the resolved participant id + bill id, plus the caller's
 * provisional share (written server-side so they can pay straight away):
 * `amountOwed` in the BILL currency and `amountOwedLocal` in `currencyCode`,
 * the participant's own locked currency. A 409 means someone else already took
 * the units they picked — its `message` is written to be shown verbatim.
 */
export async function submitSelfClaim(input: {
    inviteCode: string;
    participantId?: string;
    addMeAsNew?: { contactName: string };
    claims: { lineItemId: string; claimedQty: number }[];
}): Promise<{
    participantId: string;
    billId: string;
    amountOwed: number;
    amountOwedLocal: number;
    currencyCode: string;
}> {
    const res = await invoke<{
        participantId: string;
        billId: string;
        amountOwed?: number;
        amountOwedLocal?: number;
        currencyCode?: string;
    }>('splitbill-self-claim', input);
    return {
        participantId: res.participantId,
        billId: res.billId,
        amountOwed: Number(res.amountOwed ?? 0),
        amountOwedLocal: Number(res.amountOwedLocal ?? 0),
        currencyCode: String(res.currencyCode ?? ''),
    };
}

/**
 * Organizer-only. Freezes the authoritative owed amount for every participant
 * from the current claims, then returns how much of the bill is still unclaimed
 * (the organizer covers this in v1).
 */
export async function finalizeSplitBill(
    billId: string,
): Promise<{ ok: boolean; unclaimedAmount: number; unclaimedTotal: number }> {
    const res = await invoke<{ ok: boolean; unclaimedAmount: number; unclaimedTotal?: number }>(
        'splitbill-finalize',
        { billId },
    );
    return {
        ok: res.ok,
        unclaimedAmount: res.unclaimedAmount,
        // Older deploys omit unclaimedTotal; fall back to the item-only figure.
        unclaimedTotal: typeof res.unclaimedTotal === 'number' ? res.unclaimedTotal : res.unclaimedAmount,
    };
}

/**
 * Organizer-only. Re-assigns the receipt items after the bill exists: the claims
 * passed here REPLACE the bill's item claims wholesale, then every unpaid
 * participant's owed amount is recomputed server-side with the same math
 * finalizeSplitBill uses. Participants already marked 'paid' are frozen — their
 * picks are carried forward and any claim aimed at them is ignored.
 *
 * The client never sends money figures: only (item, participant, qty). Drop a
 * pair to a qty of 0 (or omit it) to unassign it. A 409 means either the picks
 * exceed what the receipt has left, or `expected` no longer matches the bill —
 * its `message` is written to be shown to the user (behind the `splitbill-assign: `
 * prefix EdgeFunctionError adds).
 *
 * `expected` is optimistic concurrency: pass the non-frozen claim set the screen
 * was loaded with and the server refuses the save when someone else's pick has
 * moved since, rather than silently overwriting it. Omit it to skip the check.
 */
export async function assignSplitBillItems(input: {
    billId: string;
    claims: { lineItemId: string; participantId: string; claimedQty: number }[];
    expected?: { lineItemId: string; participantId: string; claimedQty: number }[];
}): Promise<{ ok: boolean; unclaimedAmount: number; unclaimedTotal: number }> {
    const res = await invoke<{ ok: boolean; unclaimedAmount: number; unclaimedTotal?: number }>(
        'splitbill-assign',
        input,
    );
    return {
        ok: res.ok,
        unclaimedAmount: res.unclaimedAmount,
        // Older deploys omit unclaimedTotal; fall back to the item-only figure.
        unclaimedTotal: typeof res.unclaimedTotal === 'number' ? res.unclaimedTotal : res.unclaimedAmount,
    };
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

/**
 * Record that the creator chased this participant: stamp `last_reminded_at`
 * and bump `reminder_count`.
 *
 * FULLY DEFENSIVE BY DESIGN. The migration adding those two columns is not on
 * production yet, so this call is expected to fail for the time being. A lost
 * counter must never cost the user their share: the share sheet has already
 * opened (or is about to), so every failure path here is swallowed and the
 * function always resolves. It never throws.
 *
 * The read-then-write is not atomic. That is acceptable: the only writer is
 * the single creator tapping a button on one device, and the worst case is a
 * counter that lands one low.
 */
export async function recordReminderSent(participantId: string): Promise<void> {
    if (!participantId) return;
    try {
        const { data } = await supabase
            .from('split_bill_participants')
            .select('reminder_count')
            .eq('id', participantId)
            .maybeSingle();
        const current = Number((data as { reminder_count?: number | null } | null)?.reminder_count ?? 0);
        const next = (Number.isFinite(current) && current > 0 ? current : 0) + 1;
        await supabase
            .from('split_bill_participants')
            .update({ last_reminded_at: new Date().toISOString(), reminder_count: next })
            .eq('id', participantId);
    } catch {
        // Columns missing, offline, RLS — none of it is worth surfacing.
    }
}

export function formatSplitAmount(amount: number, currency: string): string {
    return new Intl.NumberFormat('en-GB', {
        style: 'currency', currency: currency || 'GBP',
    }).format(amount);
}

/**
 * `formatSplitAmount` wrapped in a bidi isolate.
 *
 * Use this ANY time a money figure sits inline with surrounding words — "£8.00
 * of £24.00", "£16.00 left". In Arabic (and for AED/OMR symbols generally) an
 * un-isolated symbol+number pair next to RTL text reorders on screen, which
 * silently turns "8 of 24" into "24 of 8". The symbol is already inside the
 * Intl string, so we pass an empty symbol and let currencyBidi supply the
 * LRI…PDI wrapper only. Never hand-concatenate a symbol and a number.
 */
export function formatSplitAmountIsolated(amount: number, currency: string): string {
    return formatIsolatedAmount('', formatSplitAmount(amount, currency));
}

// ── Proof of payment — upload a confirmation screenshot + best-effort OCR ──────
const PROOF_BUCKET = 'split-bill-proofs';
const MAX_PROOF_B64_CHARS = 7_000_000;
const PROOF_MIME_EXT: Record<string, string> = { 'image/jpeg': 'jpg', 'image/jpg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/heic': 'heic', 'image/heif': 'heif' };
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
    // 'cash' is a claim with no rail to open — splitbill-submit-proof accepts it.
    billId: string; participantId: string; reference: string; settleRail?: SettleRail | 'cash'; image?: { uri: string; mime: string };
    /**
     * PARTIAL PAYMENTS. Amount being settled, in the PAYER's currency (the
     * figure the settle sheet shows). Omit to settle the whole remainder.
     * The FX conversion to the bill currency and the clamp both happen
     * server-side — never convert money on the client.
     */
    amountLocal?: number;
    note?: string;
}): Promise<{ proofStatus: ProofStatus; paid: boolean; appliedAmount?: number; remainingAmount?: number }> {
    const { billId, participantId, reference, settleRail, image, amountLocal, note } = input;
    let proofPath: string | undefined;
    if (image) {
        const b64 = await FileSystem.readAsStringAsync(image.uri, { encoding: FileSystem.EncodingType.Base64 });
        if (!b64) throw new EdgeFunctionError({ fn: 'settleParticipant', message: 'Could not read the screenshot.' });
        if (b64.length > MAX_PROOF_B64_CHARS) throw new EdgeFunctionError({ fn: 'settleParticipant', message: 'Screenshot too large (max ~5MB).' });
        const mimeType = (image.mime || 'image/jpeg').toLowerCase();
        const ext = PROOF_MIME_EXT[mimeType] ?? 'jpg';
        const key = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
        proofPath = `${billId}/${participantId}/${key}.${ext}`;
        const { error: upErr } = await supabase.storage.from(PROOF_BUCKET).upload(proofPath, base64ToUint8Array(b64), { contentType: mimeType, upsert: false });
        if (upErr) throw new EdgeFunctionError({ fn: 'settleParticipant', message: upErr.message || 'Upload failed' });
    }
    // The edge fn downloads the image from storage itself (via proofPath) and
    // validates the path prefix server-side — it no longer accepts an inline
    // imageBase64 payload (see splitbill-submit-proof).
    const res = await invoke<{
        ok: boolean; proofStatus: ProofStatus; paid: boolean;
        appliedAmount?: number; remainingAmount?: number;
    }>('splitbill-submit-proof',
        { participantId, reference, settleRail: settleRail ?? 'bank', proofPath, amountLocal, note });
    return {
        proofStatus: res.proofStatus,
        paid: res.paid,
        appliedAmount: res.appliedAmount,
        remainingAmount: res.remainingAmount,
    };
}

// ─────────────────────────────────────────────────────────────────────────────
// IOU quick-add
// ─────────────────────────────────────────────────────────────────────────────

/**
 * A one-line "Dan owes me £20" / "I owe Dan £20" IOU.
 *
 * Deliberately NOT a parallel table: an IOU is just the degenerate split bill
 * — one counterparty, one amount — so it reuses `createSplitBill` and shows up
 * in the same list, the same settle sheet and the same payment history as any
 * other bill. The only shape difference is participant count.
 *
 *   'owed_to_me'   → the friend is the sole debtor; the creator's own share is
 *                    zero, so no is_self row is sent at all.
 *   'i_owe_them'   → the creator IS the debtor (is_self) and the friend is the
 *                    off-app payee, exactly as create.tsx builds it.
 */
export async function createIouBill(input: {
    friendName: string;
    /** Optional — set when picked from the friend list, so they get a push. */
    friendUserId?: string | null;
    amount: number;
    currency: string;
    direction: SplitBillDirection;
    note?: string;
    /** Falls back to a generic IOU title when the note is empty. */
    title?: string;
}): Promise<{ billId: string; inviteCode: string }> {
    const { friendName, friendUserId, amount, currency, direction, note, title } = input;
    const name = friendName.trim();
    const label = (title ?? note ?? '').trim() || (direction === 'owed_to_me' ? `IOU · ${name}` : `IOU · owed to ${name}`);

    if (direction === 'i_owe_them' && friendUserId) {
        // The creator owes a FRIEND: mirror the bill into the friend's account
        // (they become the creator) so it appears as "owed to you" for them.
        // Title is from the creditor's point of view — the row already names
        // the debtor, so a bare "IOU" reads right in their list.
        return createSplitBill({
            title: (title ?? note ?? '').trim() || 'IOU',
            totalAmount: amount,
            currency,
            payeeBankAccountId: null,
            direction: 'owed_to_me',
            iouCreditorUserId: friendUserId,
            participants: [{ contactName: 'You', amountOwed: amount, isSelf: true }],
        });
    }

    if (direction === 'i_owe_them') {
        // The creator owes an off-app person: one is_self debtor row, and the
        // friend is recorded as the payee who fronted the money.
        return createSplitBill({
            title: label,
            totalAmount: amount,
            currency,
            payeeBankAccountId: null,
            direction: 'i_owe_them',
            payeeContactName: name,
            participants: [{ contactName: 'You', amountOwed: amount, isSelf: true }],
        });
    }

    return createSplitBill({
        title: label,
        totalAmount: amount,
        currency,
        payeeBankAccountId: null,
        direction: 'owed_to_me',
        participants: [{ contactName: name, amountOwed: amount, isSelf: false, userId: friendUserId ?? null }],
    });
}
export async function getProofSignedUrl(proofPath: string): Promise<string | null> {
    if (!proofPath) return null;
    const { data, error } = await supabase.storage.from(PROOF_BUCKET).createSignedUrl(proofPath, 3600);
    return error || !data?.signedUrl ? null : data.signedUrl;
}
