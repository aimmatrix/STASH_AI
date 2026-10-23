// supabase/functions/splitbill-create/index.ts
//
// Creates a split bill + participants (+ optional line items + claims), generates
// an invite code.
//
// Body: {
//   title: string,
//   totalAmount: number,
//   currency: string,
//   payeeBankAccountId: string | null,
//   participants: Array<{ contactName: string, amountOwed: number, userId?: string | null }>,
//   direction?: 'owed_to_me' | 'i_owe_them',
//   // OPTIONAL — when present, triggers itemised receipt mode:
//   lineItems?: Array<{
//     ref: number;           // client-side stable index (unique within this call)
//     name: string;
//     quantity: number;
//     unitPrice: number;
//     lineTotal: number;
//     kind: 'item' | 'tax' | 'service' | 'discount';
//   }>,
//   claims?: Array<{
//     lineItemRef: number;       // matches a lineItems[].ref
//     participantName: string;   // matches a participants[].contactName
//     claimedQty: number;
//     claimedAmount: number;
//   }>,
//   // NOTE: claims are accepted in BOTH claim modes. On claimMode:'self' the
//   // organizer sends their OWN picks here (made on the "what did you have"
//   // step) and they must all name the is_self participant — see the
//   // self-claim guard in the claims validation below.
//   payeeContactName?: string,   // direction:'i_owe_them' only — who the caller owes
//   iouCreditorUserId?: string,  // MIRRORED IOU — see below
// }
// Returns: { billId, inviteCode }
//
// ── MIRRORED IOU (iouCreditorUserId) ─────────────────────────────────────────
// "I owe Dan £20" used to create a bill owned by the CALLER with Dan present as
// a bare contact_name, so Dan's app never learned the debt existed. When
// `iouCreditorUserId` is present we instead write the bill from the CREDITOR's
// side: creator_id = the friend, direction = 'owed_to_me', and the caller is
// the single accepted participant. That is byte-for-byte the shape of "a friend
// created a bill I'm on", so lists, debt netting, the settle sheet, proof and
// confirm all work with no further changes and no new columns.
//
// Because this writes a row into someone ELSE's account it is gated on an
// accepted friendship in either direction — otherwise any user could push
// arbitrary debts at any other user.

import {
    AuthError,
    authErrorResponse,
    reconcileProEntitlement,
    requireAuthenticatedUser,
} from '../_shared/auth.ts';
import { ACCESS_REQUIRED, isCoreAccessEnforced } from '../_shared/accessGate.ts';
import { deferPush, sendPushAndReconcile } from '../_shared/expoPush.ts';
import { sendRawProductEmail } from '../_shared/email.ts';
import { assertUserRateLimit } from '../_shared/userRateLimit.ts';

// Currency-aware rounding/epsilon helpers — mirror
// constants/Currencies.ts::currencyFractionDigits (same rule: every supported
// currency is 2dp except OMR (Omani Rial), which is 3dp / baisa). Deno edge
// functions can't import constants/Currencies.ts (RN-client-only bundle), so
// this is re-declared locally identical to _shared/splitMath.ts.
const currencyFractionDigits = (code: string): number => (code === 'OMR' ? 3 : 2);
// One minor unit of the given currency (0.01 for 2dp currencies, 0.001 for OMR)
// — used as the reconciliation epsilon in place of the hardcoded ±0.01.
const minorUnitEpsilon = (code: string): number => 1 / 10 ** currencyFractionDigits(code);

const ALLOWED_ORIGINS = [
    'https://stashai.co.uk',
    'https://www.stashai.co.uk',
    'http://localhost:8081',
    'http://localhost:19006',
];

// Universal-link base for email CTAs — the SAME host
// notify-split-bill-invite builds its "Open the bill" link on, so an installed
// app opens the screen directly and everyone else gets the web landing page.
// Kept as one constant so the two split-bill mails can never drift onto
// different hosts.
const APP_BASE_URL = 'https://stashai.co.uk';

function getCorsHeaders(req?: Request) {
    const origin = req?.headers.get('Origin') ?? '';
    const allowedOrigin = ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
    return {
        'Access-Control-Allow-Origin': allowedOrigin,
        'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
    };
}

interface ParticipantInput {
    contactName: string;
    amountOwed: number;
    /** Optional — when the client picks a friend, this carries their user_id so
     *  the row is auto-linked and the notify edge fn can push a notification. */
    userId?: string | null;
    /** Optional — marks the organizer's own row. On self-claim bills finalize
     *  uses the is_self row as the rounding-residue recipient (the organizer). */
    isSelf?: boolean;
}

type LineItemKind = 'item' | 'tax' | 'service' | 'discount';
const VALID_KINDS = new Set<LineItemKind>(['item', 'tax', 'service', 'discount']);

interface LineItemInput {
    /** Client-side stable index — unique within one request; used to map claims. */
    ref: number;
    name: string;
    quantity: number;
    unitPrice: number;
    lineTotal: number;
    kind: LineItemKind;
}

interface ClaimInput {
    lineItemRef: number;       // matches a LineItemInput.ref
    participantName: string;   // matches a ParticipantInput.contactName
    claimedQty: number;
    claimedAmount: number;
}

// Mirrored IOUs put a row in another account, so the creditor id has to be a
// real uuid before it ever reaches a query — a malformed value would otherwise
// surface as a Postgres 22P02 and a 500 instead of a 400.
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// The mirrored-IOU push quotes the amount, so it has to read like money. Intl
// throws on a currency code the runtime doesn't know — fall back to
// "20.00 XYZ" rather than losing the notification. (Same helper as
// splitbill-mark-paid / splitbill-submit-proof; edge fns can't share the
// client's currency formatter.)
function formatMoney(amount: number, currency: string): string {
    try {
        return new Intl.NumberFormat('en-GB', { style: 'currency', currency }).format(amount);
    } catch {
        return `${amount.toFixed(2)} ${currency}`;
    }
}

function jsonError(
    status: number,
    error: string,
    code: string,
    cors: Record<string, string>,
): Response {
    return new Response(
        JSON.stringify({ error, code }),
        { status, headers: { ...cors, 'Content-Type': 'application/json' } },
    );
}

Deno.serve(async (req: Request) => {
    const cors = getCorsHeaders(req);
    if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });

    console.log('[splitbill-create] start', {
        hasAuth: !!req.headers.get('Authorization'),
        origin: req.headers.get('Origin'),
    });

    try {
        let body: unknown;
        try {
            body = await req.json();
        } catch {
            return jsonError(400, 'Request body must be valid JSON.', 'validation_failed', cors);
        }

        const {
            title,
            totalAmount,
            currency,
            payeeBankAccountId,
            payeeContactName,
            participants,
            direction,
            claimMode,
            lineItems,
            claims,
            iouCreditorUserId,
        }: {
            title: string;
            totalAmount: number;
            currency: string;
            payeeBankAccountId: string | null;
            payeeContactName?: string | null;
            participants: ParticipantInput[];
            direction?: 'owed_to_me' | 'i_owe_them';
            claimMode?: 'creator' | 'self';
            lineItems?: LineItemInput[];
            claims?: ClaimInput[];
            iouCreditorUserId?: string | null;
        } = body as {
            title: string;
            totalAmount: number;
            currency: string;
            payeeBankAccountId: string | null;
            payeeContactName?: string | null;
            participants: ParticipantInput[];
            direction?: 'owed_to_me' | 'i_owe_them';
            claimMode?: 'creator' | 'self';
            lineItems?: LineItemInput[];
            claims?: ClaimInput[];
            iouCreditorUserId?: string | null;
        };

        // Presence of the field is what switches the whole request into mirror
        // mode; its shape is validated in the guard block further down (which
        // runs after the generic participant checks so the caller gets the
        // most specific error).
        const isMirrorIou = iouCreditorUserId !== undefined && iouCreditorUserId !== null;

        // A mirrored IOU is stored from the creditor's side, so its direction
        // is always 'owed_to_me' regardless of what the client sent — the
        // client is describing the debt from the debtor's point of view.
        const resolvedDirection: 'owed_to_me' | 'i_owe_them' = isMirrorIou
            ? 'owed_to_me'
            : (direction === 'i_owe_them' ? 'i_owe_them' : 'owed_to_me');

        // Self-claim bills are created with the receipt + (optionally pre-added)
        // friends; the per-person owed amounts are filled in later by the
        // splitbill-self-claim and splitbill-finalize functions. Default keeps
        // every existing caller on the original creator-assigns flow.
        const resolvedClaimMode: 'creator' | 'self' = claimMode === 'self' ? 'self' : 'creator';
        const isSelfClaim = resolvedClaimMode === 'self';

        if (!title || typeof title !== 'string' || !title.trim()) {
            return jsonError(400, 'Title is required.', 'validation_failed', cors);
        }
        // The title is echoed into notifications — and on the mirrored-IOU path
        // into a push, an email subject and a row inside someone ELSE's
        // account — so an unbounded string is a spam surface, not just a wide
        // column. Capped for every caller, not only the mirror path.
        if (title.trim().length > 120) {
            return jsonError(400, 'Title is too long (max 120 characters).', 'validation_failed', cors);
        }
        if (typeof totalAmount !== 'number' || totalAmount <= 0) {
            return jsonError(400, 'Total amount must be greater than 0.', 'validation_failed', cors);
        }
        if (!currency || typeof currency !== 'string' || currency.length !== 3) {
            return jsonError(400, 'Currency must be a 3-letter ISO code.', 'validation_failed', cors);
        }
        if (!Array.isArray(participants) || participants.length === 0) {
            return jsonError(400, 'At least one participant is required.', 'validation_failed', cors);
        }
        if (isSelfClaim) {
            // Self-claim: participants are pre-added slots (or just the organizer).
            // They owe nothing until they claim items + the organizer finalizes,
            // so amountOwed may be 0/omitted — we require only a non-empty name.
            if (participants.some((p) =>
                !p ||
                typeof p.contactName !== 'string' ||
                !p.contactName.trim() ||
                (p.amountOwed !== undefined &&
                    (typeof p.amountOwed !== 'number' || !Number.isFinite(p.amountOwed) || p.amountOwed < 0))
            )) {
                return jsonError(
                    400,
                    'Each participant must include a name.',
                    'validation_failed',
                    cors,
                );
            }
        } else if (participants.some((p) =>
            !p ||
            typeof p.contactName !== 'string' ||
            !p.contactName.trim() ||
            typeof p.amountOwed !== 'number' ||
            p.amountOwed <= 0
        )) {
            return jsonError(
                400,
                'Each participant must include a name and amount owed greater than 0.',
                'validation_failed',
                cors,
            );
        }

        const seenNames = new Set<string>();
        for (const p of participants) {
            const key = p.contactName.trim().toLowerCase();
            if (seenNames.has(key)) {
                return jsonError(400, 'Participant names must be unique', 'validation_failed', cors);
            }
            seenNames.add(key);
        }

        // ── Mirrored IOU: shape guards ───────────────────────────────────────
        // Everything the caller may put in someone else's account is pinned
        // down here: exactly one participant (themselves), no receipt items
        // and no claims (there is nobody else to assign them to), and not
        // self-claim mode (there is no one to claim). Anything looser would
        // let a user author arbitrary structure inside a friend's bill.
        if (isMirrorIou) {
            if (typeof iouCreditorUserId !== 'string' || !UUID_RE.test(iouCreditorUserId.trim())) {
                return jsonError(400, 'iouCreditorUserId must be a uuid.', 'validation_failed', cors);
            }
            if (participants.length !== 1 || participants[0]?.isSelf !== true) {
                return jsonError(
                    400,
                    'An IOU must have exactly one participant — you (isSelf: true).',
                    'validation_failed',
                    cors,
                );
            }
            if ((Array.isArray(lineItems) && lineItems.length > 0) || (Array.isArray(claims) && claims.length > 0)) {
                return jsonError(
                    400,
                    'An IOU cannot include receipt line items or claims.',
                    'validation_failed',
                    cors,
                );
            }
            if (claimMode === 'self') {
                return jsonError(
                    400,
                    'An IOU cannot use self-claim mode.',
                    'validation_failed',
                    cors,
                );
            }
        }

        const sumOwed = participants.reduce((s, p) => s + (Number(p.amountOwed) || 0), 0);

        // Validate optional lineItems / claims when present
        const hasLineItems = Array.isArray(lineItems) && lineItems.length > 0;
        const hasClaims = Array.isArray(claims) && claims.length > 0;

        if (hasLineItems) {
            // Each item must have finite numbers, valid kind, unique ref
            const refs = new Set<number>();
            for (const li of lineItems!) {
                if (!li || typeof li.ref !== 'number' || !Number.isFinite(li.ref)) {
                    return jsonError(400, 'Each lineItem must have a finite numeric ref.', 'validation_failed', cors);
                }
                if (refs.has(li.ref)) {
                    return jsonError(400, `Duplicate lineItem ref: ${li.ref}.`, 'validation_failed', cors);
                }
                refs.add(li.ref);
                if (typeof li.name !== 'string' || !li.name.trim()) {
                    return jsonError(400, 'Each lineItem must have a name.', 'validation_failed', cors);
                }
                if (!Number.isFinite(li.quantity) || !Number.isFinite(li.unitPrice) || !Number.isFinite(li.lineTotal)) {
                    return jsonError(400, 'lineItem quantity, unitPrice, and lineTotal must be finite numbers.', 'validation_failed', cors);
                }
                if (!VALID_KINDS.has(li.kind)) {
                    return jsonError(400, `lineItem kind must be one of: item, tax, service, discount. Got: ${li.kind}`, 'validation_failed', cors);
                }
            }
        }

        if (hasClaims) {
            const lineItemRefSet = new Set((lineItems ?? []).map((li) => li.ref));
            const quantityByRef = new Map((lineItems ?? []).map((li) => [li.ref, Number(li.quantity)]));
            const claimedByRef = new Map<number, number>();
            const participantNameSet = new Set(participants.map((p) => p.contactName.trim()));
            for (const c of claims!) {
                if (!Number.isFinite(c.lineItemRef) || !lineItemRefSet.has(c.lineItemRef)) {
                    return jsonError(400, `Claim references unknown lineItemRef: ${c.lineItemRef}.`, 'validation_failed', cors);
                }
                if (typeof c.participantName !== 'string' || !participantNameSet.has(c.participantName.trim())) {
                    return jsonError(400, `Claim participantName "${c.participantName}" does not match any participant.`, 'validation_failed', cors);
                }
                if (!Number.isFinite(c.claimedQty) || c.claimedQty < 0) {
                    return jsonError(400, 'claimedQty must be a non-negative finite number.', 'validation_failed', cors);
                }
                if (!Number.isFinite(c.claimedAmount) || c.claimedAmount < 0) {
                    return jsonError(400, 'claimedAmount must be a non-negative finite number.', 'validation_failed', cors);
                }
                // Aggregate cap per line: the organizer's mine-step picks ride
                // along at creation, and nothing downstream re-checks them —
                // over-claiming here would zero out `remaining` for everyone else
                // and inflate the tax share past the tax line itself.
                const running = (claimedByRef.get(c.lineItemRef) ?? 0) + c.claimedQty;
                claimedByRef.set(c.lineItemRef, running);
                const lineQty = quantityByRef.get(c.lineItemRef) ?? 0;
                if (running > lineQty + 1e-9) {
                    return jsonError(400, `Claims for lineItemRef ${c.lineItemRef} exceed its quantity (${lineQty}).`, 'validation_failed', cors);
                }
            }

            // Self-claim bills: every OTHER participant picks their own items later
            // via splitbill-self-claim (which caps each pick at what is left and
            // prices it server-side). The only claims that may ride along at
            // creation are the organizer's own, on their is_self slot — anything
            // else would let the creator pre-assign items to someone who has not
            // agreed to them.
            if (isSelfClaim) {
                const selfSlots = participants.filter((p) => p.isSelf === true);
                if (selfSlots.length !== 1) {
                    return jsonError(
                        400,
                        'Self-claim bills need exactly one is_self participant to attach claims to.',
                        'validation_failed',
                        cors,
                    );
                }
                const selfName = selfSlots[0].contactName.trim();
                for (const c of claims!) {
                    if (c.participantName.trim() !== selfName) {
                        return jsonError(
                            400,
                            'On a self-claim bill only the organizer can send claims at creation — everyone else claims their own items.',
                            'validation_failed',
                            cors,
                        );
                    }
                }
            }
        }

        // Sum-owed check:
        // - Self-claim: participants owe nothing yet (they claim items, then the
        //   organizer finalizes the authoritative owed amounts), so SKIP entirely.
        // - Without lineItems: participant amounts must sum exactly to totalAmount
        //   (± one minor unit of the bill currency: 0.01 for 2dp, 0.001 for OMR).
        // - With lineItems: unclaimed item remainder is allowed, so we only require
        //   sumOwed > 0 and sumOwed <= totalAmount + epsilon (participants share the
        //   claimed portion; the unclaimed portion stays on the bill for settlement).
        const billCurrencyForEpsilon = currency.toUpperCase();
        const sumEpsilon = minorUnitEpsilon(billCurrencyForEpsilon);
        const sumDigits = currencyFractionDigits(billCurrencyForEpsilon);
        if (isSelfClaim) {
            // No-op: owed amounts are determined later by self-claim + finalize.
        } else if (hasLineItems) {
            if (sumOwed <= 0) {
                return jsonError(
                    400,
                    'At least one participant must owe an amount greater than 0.',
                    'validation_failed',
                    cors,
                );
            }
            if (sumOwed > totalAmount + sumEpsilon) {
                return jsonError(
                    400,
                    `Participant amounts (${sumOwed.toFixed(sumDigits)}) exceed the bill total (${totalAmount.toFixed(sumDigits)}).`,
                    'validation_failed',
                    cors,
                );
            }
        } else if (Math.abs(sumOwed - totalAmount) > sumEpsilon) {
            return jsonError(
                400,
                `Participant amounts (${sumOwed.toFixed(sumDigits)}) must sum to total (${totalAmount.toFixed(sumDigits)}).`,
                'validation_failed',
                cors,
            );
        }

        let ctx;
        try {
            // Basic split-bill creation (equal + manual + itemised) is FREE.
            // The Pro wall lives only at the AI receipt-scan step
            // (gemini-proxy `scan_receipt_items`). Settle-up is free too.
            ctx = await requireAuthenticatedUser(req);
        } catch (err) {
            if (err instanceof AuthError) {
                return jsonError(err.status, err.message, 'auth_error', cors);
            }
            throw err;
        }

        // Seven-day access pilot: a new shared bill is new core use. Settling an
        // existing one (splitbill-mark-paid / splitbill-submit-proof) stays open.
        if (await isCoreAccessEnforced(ctx.serviceClient, ctx.user.id, reconcileProEntitlement)) {
            return jsonError(402, ACCESS_REQUIRED, ACCESS_REQUIRED, cors);
        }

        // ── Mirrored IOU: identity + friendship gate ─────────────────────────
        // Both checks need the authenticated caller, so they live after
        // requireAuthenticatedUser rather than with the shape guards above.
        let creditorId: string | null = null;
        // Two names from one profile read — see the resolution block below for
        // why they differ.
        let callerDisplayName = 'A friend';
        let callerContactName = 'A friend';
        if (isMirrorIou) {
            creditorId = String(iouCreditorUserId).trim();
            if (creditorId === ctx.user.id) {
                return jsonError(
                    400,
                    'You cannot record an IOU to yourself.',
                    'validation_failed',
                    cors,
                );
            }

            // Anti-spam: this request writes a bill into the creditor's
            // account, so it is only allowed between accepted friends. The
            // friendship IS the accepted row (there is no separate friends
            // table) and it can sit in either direction, so check both.
            const { data: friendship, error: friendErr } = await ctx.serviceClient
                .from('friend_requests')
                .select('id')
                .eq('status', 'accepted')
                .or(
                    `and(sender_id.eq.${ctx.user.id},recipient_id.eq.${creditorId}),` +
                    `and(sender_id.eq.${creditorId},recipient_id.eq.${ctx.user.id})`,
                )
                .limit(1)
                .maybeSingle();
            if (friendErr) {
                console.error('[splitbill-create] friendship lookup failed:', friendErr);
            }
            if (!friendship) {
                return jsonError(
                    403,
                    'You can only record an IOU to a friend.',
                    'not_friends',
                    cors,
                );
            }

            // Friendship bounds WHO may be written to, never how often. One
            // accepted friend could still bury another user's bill list and
            // push tray under fabricated debts, so the mirror path carries its
            // own per-caller ceiling. Only this path is limited: an ordinary
            // bill only ever writes into the caller's own account.
            const mirrorLimited = await assertUserRateLimit(
                ctx.serviceClient,
                ctx.user.id,
                [{ bucket: 'splitbill:mirror_iou:hour', limit: 20, windowSecs: 3600 }],
                cors,
            );
            if (mirrorLimited) return mirrorLimited;

            // One profile read, TWO derived names — deliberately different:
            //  • callerDisplayName is what the creditor READS in the push and
            //    the email ('@handle' first, else the first name), matching
            //    splitbill-mark-paid's creatorDisplayName so the same person is
            //    named the same way across every split-bill notice.
            //  • callerContactName is what the participant ROW stores, and
            //    lists render that as a person's name — a leading '@' would
            //    look wrong there, so it stays full_name → username.
            // Both end at a neutral fallback so a missing profile can't break
            // creation.
            const { data: callerProfile } = await ctx.serviceClient
                .from('profiles')
                .select('username, full_name')
                .eq('id', ctx.user.id)
                .maybeSingle();
            callerDisplayName = callerProfile?.username
                ? `@${callerProfile.username}`
                : (callerProfile?.full_name?.split(' ')[0] || 'A friend');
            callerContactName = (callerProfile?.full_name ?? '').trim()
                || (callerProfile?.username ?? '').trim()
                || 'A friend';
        }

        // A mirrored IOU is owned by the creditor, so a payee bank account
        // belonging to the CALLER would be meaningless (and unownable by the
        // bill's creator) — the creditor's own payment methods surface through
        // the normal creator path instead.
        const effectivePayeeBankAccountId = isMirrorIou ? null : payeeBankAccountId;

        // If payeeBankAccountId provided, verify caller owns it
        if (effectivePayeeBankAccountId) {
            const { data: acct, error: acctErr } = await ctx.serviceClient
                .from('bank_accounts')
                .select('id')
                .eq('id', effectivePayeeBankAccountId)
                .eq('user_id', ctx.user.id)
                .maybeSingle();
            if (acctErr) {
                console.error('[splitbill-create] bank account lookup failed:', acctErr);
            }
            if (!acct) {
                return jsonError(
                    403,
                    'Selected bank account was not found or is not owned by you.',
                    'bank_account_not_owned',
                    cors,
                );
            }
        }

        // Generate invite code via DB helper
        const { data: codeRow, error: codeErr } = await ctx.serviceClient
            .rpc('generate_split_bill_invite_code');
        if (codeErr || !codeRow) {
            console.error('[splitbill-create] invite code gen failed:', codeErr);
            return jsonError(
                500,
                'Could not generate an invite code. Please try again.',
                'invite_code_failed',
                cors,
            );
        }
        const inviteCode = String(codeRow);

        // Insert bill
        const { data: bill, error: billErr } = await ctx.serviceClient
            .from('split_bills')
            .insert({
                // Mirrored IOU: the FRIEND owns the bill (see the header note)
                // — that single swap is what makes the debt visible in their
                // app through every existing creator-side query.
                creator_id: isMirrorIou ? creditorId : ctx.user.id,
                title: title.trim(),
                total_amount: totalAmount,
                currency: currency.toUpperCase(),
                invite_code: inviteCode,
                payee_bank_account_id: effectivePayeeBankAccountId,
                status: 'open',
                direction: resolvedDirection,
                claim_mode: resolvedClaimMode,
                // Off-app "I owe them" bills name the person who fronted the
                // money. The client has always sent this; it was being dropped
                // on the floor, leaving the creditor blank in the UI. Only
                // meaningful on i_owe_them bills (on owed_to_me the creator IS
                // the payee), so it stays NULL everywhere else.
                payee_contact_name: resolvedDirection === 'i_owe_them'
                    && typeof payeeContactName === 'string'
                    && payeeContactName.trim()
                    ? payeeContactName.trim().slice(0, 80)
                    : null,
            })
            .select('id')
            .single();

        if (billErr || !bill) {
            console.error('[splitbill-create] bill insert failed:', billErr);
            return jsonError(
                500,
                'Could not create the split bill. Please try again.',
                'bill_insert_failed',
                cors,
            );
        }

        // Insert participants — auto-link creator's row if their name is in there
        const billCurrency = currency.toUpperCase();
        // Mirrored IOU: exactly one row, the CALLER as the debtor. is_self is
        // false because is_self means "the bill creator's own row" and the
        // creator here is the friend. status 'accepted' because the caller is
        // the one asserting the debt — there is nothing for them to accept.
        const mirrorRows = isMirrorIou
            ? [{
                split_bill_id: bill.id,
                // contact_name is list-rendered, so it takes the plain-name
                // variant, NOT the '@handle' one used in notifications.
                contact_name: callerContactName,
                amount_owed: totalAmount,
                amount_owed_local: totalAmount,
                currency_code: billCurrency,
                fx_rate_locked: 1,
                status: 'accepted',
                is_self: false,
                user_id: ctx.user.id as string | null,
            }]
            : null;
        const rows = mirrorRows ?? participants.map((p) => {
            const isOrganizerSelf = p.isSelf === true;
            return {
                split_bill_id: bill.id,
                contact_name: p.contactName.trim(),
                // Self-claim slots may carry no amount yet — coerce missing/NaN to 0.
                amount_owed: Number.isFinite(Number(p.amountOwed)) ? Number(p.amountOwed) : 0,
                // Multi-currency snapshot (see migration 20260522000000): at creation
                // the participant's local currency is unknown, so we snapshot the bill
                // currency at rate 1 (amount_owed_local === amount_owed). splitbill-respond
                // re-locks currency_code / amount_owed_local / fx_rate_locked to the
                // participant's own currency when they accept. amount_owed_local is
                // NOT NULL with no default, so it MUST be set here or the insert 23502s.
                amount_owed_local: Number.isFinite(Number(p.amountOwed)) ? Number(p.amountOwed) : 0,
                currency_code: billCurrency,
                fx_rate_locked: 1,
                status: isOrganizerSelf ? 'accepted' : 'pending',
                is_self: isOrganizerSelf,
                // Pre-link to the friend's user_id when the client passes one. Auth
                // boundary: we only trust this when the client is the bill creator
                // (which requireAuthenticatedUser already enforces above) and we
                // never let them set their own user_id this way — self goes via
                // isSelf. The organizer's own row is linked to the creator.
                user_id: isOrganizerSelf
                    ? ctx.user.id
                    : (p.userId && p.userId !== ctx.user.id ? p.userId : null),
            };
        });

        // Use .select('id, contact_name') so we can map contactName → participantId
        // for claim inserts when lineItems are present.
        const { data: insertedParticipants, error: partErr } = await ctx.serviceClient
            .from('split_bill_participants')
            .insert(rows)
            .select('id, contact_name');

        if (partErr || !insertedParticipants) {
            console.error('[splitbill-create] participants insert failed:', partErr);
            // Rollback the bill
            await ctx.serviceClient.from('split_bills').delete().eq('id', bill.id);
            return jsonError(
                500,
                'Could not add split bill participants. Please try again.',
                'participants_failed',
                cors,
            );
        }

        // ── Optional: insert line items + claims ──────────────────────────────
        if (hasLineItems) {
            // Build name → participant id map (trim to match contactName)
            const nameToParticipantId = new Map<string, string>();
            for (const inserted of insertedParticipants as { id: string; contact_name: string }[]) {
                nameToParticipantId.set(inserted.contact_name.trim(), inserted.id);
            }

            // Insert line items in ref order, collect ref → line_item_id mapping
            const lineItemRows = (lineItems ?? []).map((li) => ({
                split_bill_id: bill.id,
                name: li.name.trim(),
                quantity: li.quantity,
                unit_price: li.unitPrice,
                line_total: li.lineTotal,
                currency: billCurrency,
                kind: li.kind,
            }));

            const { data: insertedLineItems, error: liErr } = await ctx.serviceClient
                .from('split_line_items')
                .insert(lineItemRows)
                .select('id');

            if (liErr || !insertedLineItems) {
                console.error('[splitbill-create] line items insert failed:', liErr);
                // Rollback the bill (cascade removes participants too)
                await ctx.serviceClient.from('split_bills').delete().eq('id', bill.id);
                return jsonError(500, 'Could not save receipt items.', 'line_items_failed', cors);
            }

            // Map ref → line_item_id (insert order preserved by Supabase/PG)
            const refToLineItemId = new Map<number, string>();
            (lineItems ?? []).forEach((li, idx) => {
                const inserted = (insertedLineItems as { id: string }[])[idx];
                if (inserted) refToLineItemId.set(li.ref, inserted.id);
            });

            // Insert claims if present
            if (hasClaims && (claims ?? []).length > 0) {
                const claimRows: {
                    line_item_id: string;
                    participant_id: string;
                    claimed_qty: number;
                    claimed_amount: number;
                }[] = [];

                for (const c of claims ?? []) {
                    const lineItemId = refToLineItemId.get(c.lineItemRef);
                    const participantId = nameToParticipantId.get(c.participantName.trim());
                    if (!lineItemId || !participantId) {
                        // Validation already guarded this — safety net rollback
                        await ctx.serviceClient.from('split_bills').delete().eq('id', bill.id);
                        return jsonError(500, 'Could not save receipt items.', 'line_items_failed', cors);
                    }
                    claimRows.push({
                        line_item_id: lineItemId,
                        participant_id: participantId,
                        claimed_qty: c.claimedQty,
                        claimed_amount: c.claimedAmount,
                    });
                }

                const { error: claimErr } = await ctx.serviceClient
                    .from('split_item_claims')
                    .insert(claimRows);

                if (claimErr) {
                    console.error('[splitbill-create] claims insert failed:', claimErr);
                    // Rollback the bill (cascade removes line_items + participants)
                    await ctx.serviceClient.from('split_bills').delete().eq('id', bill.id);
                    return jsonError(500, 'Could not save receipt items.', 'line_items_failed', cors);
                }
            }
        }

        // ── Mirrored IOU: tell the creditor ──────────────────────────────────
        // Without this the bill simply appears in their list one day. Both
        // channels fire (push, then email) for the same reason
        // notify-split-bill-invite uses both: money owed must not go unseen
        // because notifications were off. Deferred
        // off the response path (profile/token lookups + exp.host) and
        // best-effort: a push failure must never fail creation.
        // No invite_code in the payload on purpose — the client's tap handler
        // routes invite pushes to the join screen, and the creditor is already
        // ON this bill; they should land on /split-bill/<id>.
        if (isMirrorIou) {
            const pushBillId = bill.id;
            // The title is capped at 120 above, which still overruns a
            // notification's two visible lines and an email subject — quote a
            // short form in the notice; the bill itself keeps the full title.
            const fullTitle = title.trim();
            const shortTitle = fullTitle.length > 60 ? `${fullTitle.slice(0, 60)}…` : fullTitle;
            const amountText = formatMoney(totalAmount, billCurrency);
            const pushBody = `${callerDisplayName} says they owe you ${amountText} — "${shortTitle}"`;
            const pushCreditorId = creditorId as string;
            deferPush(async () => {
                try {
                    const { data: tokens } = await ctx.serviceClient
                        .from('push_tokens')
                        .select('token')
                        .eq('user_id', pushCreditorId);
                    // No early return: the email arm below must still run for a
                    // creditor who has no device token at all — that is exactly
                    // the person the push cannot reach.
                    const tokenRows = (tokens ?? []) as { token: string }[];
                    if (tokenRows.length > 0) {
                        const messages = tokenRows.map((t) => ({
                            to: t.token,
                            sound: 'default' as const,
                            title: 'Split bill',
                            body: pushBody,
                            data: { type: 'split_bill_invite', bill_id: pushBillId },
                        }));
                        const result = await sendPushAndReconcile(ctx.serviceClient, messages, 'splitbill-create');
                        if (result.okCount === 0) {
                            console.error(`[splitbill-create] no push ticket accepted (${result.deadTokens.length} dead token(s))`);
                        }
                    }
                } catch (e) {
                    console.error('[splitbill-create] creditor push failed (non-blocking):', e instanceof Error ? e.message : e);
                }

                // Email fallback — same reasoning as notify-split-bill-invite:
                // a push only reaches an install with notifications on, and a
                // debt that appears in someone's list unannounced is the exact
                // failure the mirror path exists to fix. Its own try/catch and
                // inside the deferred task, so mail can never affect the push
                // above or the response (already sent).
                try {
                    // The only "do not email me" signal the schema has; no row
                    // means defaults apply and the column default is true.
                    const { data: prefs } = await ctx.serviceClient
                        .from('user_notification_prefs')
                        .select('notify_lifecycle_email')
                        .eq('user_id', pushCreditorId)
                        .maybeSingle();
                    if (prefs && prefs.notify_lifecycle_email === false) return;

                    const { data: userData, error: userErr } = await ctx.serviceClient.auth.admin
                        .getUserById(pushCreditorId);
                    if (userErr || !userData?.user?.email) return;

                    const { data: creditorProfile } = await ctx.serviceClient
                        .from('profiles')
                        .select('nickname, full_name')
                        .eq('id', pushCreditorId)
                        .maybeSingle();
                    const name = (creditorProfile?.nickname ?? '').trim()
                        || (creditorProfile?.full_name ?? '').trim().split(/\s+/)[0]
                        || null;
                    const hi = name ? `Hi ${name},` : 'Hi there,';

                    await sendRawProductEmail({
                        supabase: ctx.serviceClient,
                        userId: pushCreditorId,
                        email: userData.user.email,
                        subject: `${callerDisplayName} says they owe you ${amountText}`,
                        heading: 'A friend recorded what they owe you.',
                        paragraphs: [
                            `${hi} ${callerDisplayName} recorded "${shortTitle}" — ${amountText} they owe you. It is already in your split bills; open it to see the details and mark it settled when they pay.`,
                        ],
                        cta: 'Open in Stash',
                        // The site's universal-link allowlist only covers
                        // /join/* (marketing-site/.well-known/apple-app-site-
                        // association), so this must be the join link; the app
                        // bounces a creator straight to the bill from there.
                        ctaUrl: `${APP_BASE_URL}/join/${encodeURIComponent(inviteCode)}?k=split`,
                        // Keyed on the bill: one IOU, at most one email, even if
                        // creation is retried.
                        touchKey: `iou_mirror:${pushBillId}`,
                        // A named person asserted a specific debt to this
                        // account — service correspondence, not a campaign.
                        emailClass: 'transactional',
                        once: true,
                    });
                } catch (e) {
                    console.error('[splitbill-create] creditor IOU email failed (non-blocking):', e instanceof Error ? e.message : e);
                }
            }, 'splitbill-create');
        }

        console.log('[splitbill-create] success', {
            billId: bill.id,
            mirroredIou: isMirrorIou,
            participantCount: rows.length,
            lineItemCount: lineItems?.length ?? 0,
            claimCount: claims?.length ?? 0,
        });

        return new Response(JSON.stringify({
            billId: bill.id,
            inviteCode,
        }), { status: 200, headers: { ...cors, 'Content-Type': 'application/json' } });
    } catch (err) {
        console.error('[splitbill-create] error:', err instanceof Error ? err.message : err);
        if (err instanceof AuthError) {
            const authResp = authErrorResponse(err, cors);
            if (authResp.status >= 500) {
                return jsonError(500, 'Internal server error.', 'internal_error', cors);
            }
            return jsonError(authResp.status, err.message, 'auth_error', cors);
        }
        return new Response(
            JSON.stringify({ error: 'Internal server error.', code: 'internal_error' }),
            {
                status: 500,
                headers: { ...cors, 'Content-Type': 'application/json' },
            },
        );
    }
});
