// Email policy: which touches are transactional, which are exempt from the
// marketing frequency cap, and what a lifecycle claim does with each result.
//
// PURE, dependency-free TypeScript: no Deno globals, no remote imports. It is
// imported by _shared/email.ts (Deno) AND by the jest suite
// (__tests__/emailPolicy.test.ts), the same way _shared/lifecycleTouches.ts is.
//
// The transactional list is mirrored in SQL by
// public.lifecycle_message_email_class() (migration
// 20260923100400_lifecycle_messages_email_class.sql), whose trigger classifies
// every lifecycle_messages email row. The jest suite fails if a key or prefix
// here is missing from that migration, so edit both together.

/**
 * Every outcome of sendRawProductEmail. Defined here (not in email.ts) so the
 * pure claim policy below can switch over it exhaustively under jest's tsc.
 *
 * - 'unsendable'     the ADDRESS is the problem; retrying it is pointless.
 * - 'send_failed'    the transport failed (HTTP error or network), or a
 *                    pre-send check could not be completed; safe to retry.
 * - 'no_unsubscribe' a MARKETING send was refused because no unsubscribe link
 *                    could be built (configuration fault, fine to retry later).
 * - 'capped'         a marketing send was refused because the user already got
 *                    another marketing email inside CAP_WINDOW_DAYS.
 * - 'unconfirmed'    a marketing send was refused because the account's email
 *                    address has never been confirmed.
 */
export type SendResult =
    | 'sent'
    | 'suppressed'
    | 'opted_out'
    | 'unsendable'
    | 'send_failed'
    | 'no_unsubscribe'
    | 'disabled'
    | 'already_sent'
    | 'capped'
    | 'unconfirmed';

export type EmailTouchClass = 'marketing' | 'transactional';

/** At most one counted marketing email per user in this many days. */
export const CAP_WINDOW_DAYS = 7;

/**
 * Marketing touches that neither count toward the cap nor are blocked by it.
 * The welcome (send-account-email's `email:welcome`) goes out under marketing
 * rules (consent + unsubscribe link) but must never be held back by, or hold
 * back, another email (D8).
 */
export const CAP_EXEMPT_TOUCH_KEYS: readonly string[] = ['email:welcome'];

/** Exact lifecycle_messages.touch_key values written by transactional senders. */
export const TRANSACTIONAL_TOUCH_KEYS = [
    'email:password_changed',
    'email:pro_thanks',
    'email:subscription_cancelled',
    'email:account_deleted',
] as const;

/** touch_key prefixes written by transactional senders (the suffix is an id). */
export const TRANSACTIONAL_TOUCH_PREFIXES = [
    'friend_request:',
    'split_bill_invite:',
    'iou_mirror:',
    'adhoc:crash_apology:',
] as const;

export function classifyEmailTouch(touchKey: string): EmailTouchClass {
    if ((TRANSACTIONAL_TOUCH_KEYS as readonly string[]).includes(touchKey)) return 'transactional';
    for (const prefix of TRANSACTIONAL_TOUCH_PREFIXES) {
        if (touchKey.startsWith(prefix)) return 'transactional';
    }
    return 'marketing';
}

export function isCapExempt(touchKey: string): boolean {
    return CAP_EXEMPT_TOUCH_KEYS.includes(touchKey);
}

/** Resend tag values allow only ASCII letters, digits, '_' and '-', up to 256 chars. */
export function resendTagValue(touchKey: string): string {
    return touchKey.replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 256);
}

/**
 * lifecycle-push claims a (user, touch, 'email') row BEFORE sending. What the
 * claim does next depends on the gate's answer:
 * - keep:    the touch is spent. Either it went out, or it never can for this
 *            address/consent state, so retrying hourly would be noise.
 * - release: nothing went out and a later run may succeed (transport failure,
 *            missing configuration, or the frequency cap lifting).
 */
export function lifecycleEmailClaimAction(result: SendResult): 'keep' | 'release' {
    switch (result) {
        case 'sent':
        case 'suppressed':
        case 'opted_out':
        case 'unsendable':
        case 'unconfirmed':
        case 'already_sent':
            return 'keep';
        case 'send_failed':
        case 'disabled':
        case 'no_unsubscribe':
        case 'capped':
            return 'release';
        default: {
            const unhandled: never = result;
            return unhandled;
        }
    }
}
