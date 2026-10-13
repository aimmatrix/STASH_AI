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
 * - 'send_failed'    the transport failed (HTTP error or network), or ANY
 *                    pre-send lookup could not be completed (suppression,
 *                    consent, confirmation, once, cap); safe to retry.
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

/** CAP_WINDOW_DAYS in hours, for callers that reason in account-age hours. */
export const CAP_WINDOW_HOURS = CAP_WINDOW_DAYS * 24;

/**
 * Marketing touches that neither count toward the cap nor are blocked by it.
 * - `email:welcome`: send-account-email's trigger welcome goes out under
 *   marketing rules (consent + unsubscribe link) but must never be held back
 *   by, or hold back, another email (D8).
 * - `email_welcome`, `email_d1_setup`: the lifecycle drip's welcome and day-1
 *   email, RETIRED in this build (D8) and never sent again. They are listed
 *   only so the rows the old drip wrote in the days before the new
 *   lifecycle-push is deployed do not count. Without this, everyone who signed
 *   up in the ~4 days before the deploy would be 'capped' for their whole
 *   68–96h day-3 window and never get the day-3 email.
 */
export const CAP_EXEMPT_TOUCH_KEYS: readonly string[] = ['email:welcome', 'email_welcome', 'email_d1_setup'];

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

/**
 * touch_key values the frequency-cap query must NOT count for a send of
 * `touchKey`: the caller's own key first (a claimed lifecycle-push send has
 * already inserted its own row, and counting it would cap every claimed send
 * against itself), then every exempt key.
 */
export function capIgnoredTouchKeys(touchKey: string): string[] {
    return Array.from(new Set([touchKey, ...CAP_EXEMPT_TOUCH_KEYS]));
}

/**
 * A PostgREST `in` list, e.g. `("email:welcome","email_d3_no_log")`. Values
 * are double-quoted because touch keys carry ':'; `"` and `\` are dropped
 * (no touch key uses them) so a value can never close the quote early.
 */
export function postgrestInList(values: readonly string[]): string {
    return `(${values.map((v) => `"${v.replace(/["\\]/g, '')}"`).join(',')})`;
}

/** Start of the cap window: sends strictly after this count. */
export function capWindowStartIso(nowMs: number): string {
    return new Date(nowMs - CAP_WINDOW_HOURS * 60 * 60 * 1000).toISOString();
}

/**
 * Mass campaigns get a second, longer cap: at most one per person in this many
 * days (retention plan 2026-09-27, D1: six mass sends in September bought 3–6%
 * same-day opens each and no lasting return). The 7-day cap above still covers
 * every marketing email; this one only ever blocks a campaign, and only other
 * campaigns count toward it.
 */
export const CAMPAIGN_CAP_WINDOW_DAYS = 30;

/**
 * One-off campaigns the owner chose to exempt from the 30-day campaign cap
 * while keeping the 7-day cap (they count toward it and are blocked by it).
 * `adhoc:pro_offer:2026-10`: the STAYWITHSTASH first-month offer, which has an
 * end date and went to people who had `pro_ending` on 27 Sep (runbook
 * docs/deploy/promo-end-offer-2026-09-28.md section 4, option A; approved 13 Oct).
 */
export const SEVEN_DAY_CAP_ONLY_TOUCH_KEYS: readonly string[] = ['adhoc:pro_offer:2026-10'];

/**
 * A campaign is any counted marketing touch that is not the new-user drip
 * (lifecycle-push's email_d3_no_log, email_d3_trial, email_d7_invite,
 * email_d14_winback): tips, promos, review asks, win-backs and every adhoc
 * campaign.
 */
export function isCampaignTouch(touchKey: string): boolean {
    return classifyEmailTouch(touchKey) === 'marketing'
        && !isCapExempt(touchKey)
        && !touchKey.startsWith('email_d')
        && !SEVEN_DAY_CAP_ONLY_TOUCH_KEYS.includes(touchKey);
}

/** How far back the cap lookup reads for a send of `touchKey`. */
export function capLookbackStartIso(touchKey: string, nowMs: number): string {
    const days = isCampaignTouch(touchKey) ? CAMPAIGN_CAP_WINDOW_DAYS : CAP_WINDOW_DAYS;
    return new Date(nowMs - days * 24 * 60 * 60 * 1000).toISOString();
}

/**
 * The cap decision. `rows` are this user's counted marketing sends after
 * capLookbackStartIso, with capIgnoredTouchKeys already left out. Any of them
 * inside the 7-day window blocks; for a campaign, any other campaign in the
 * 30-day window blocks too.
 */
export function capBlocksSend(
    touchKey: string,
    rows: readonly { touch_key: string; sent_at: string }[],
    nowMs: number,
): boolean {
    const weekStart = nowMs - CAP_WINDOW_HOURS * 60 * 60 * 1000;
    const campaign = isCampaignTouch(touchKey);
    return rows.some((r) => Date.parse(r.sent_at) > weekStart || (campaign && isCampaignTouch(r.touch_key)));
}

/** lifecycle_messages' unique key; the send log upserts on it. */
export const SEND_LOG_ON_CONFLICT = 'user_id,touch_key,channel';

/**
 * The row the gate writes after a send. Upserted on SEND_LOG_ON_CONFLICT, so a
 * claimed lifecycle-push row (or a repeat of a non-`once` key) gets a fresh
 * sent_at and the Resend id resend-webhook matches opens and clicks against.
 * email_class is left to the trg_lifecycle_messages_classify trigger.
 */
export function sendLogRow(
    userId: string,
    touchKey: string,
    providerMessageId: string | null,
    sentAtIso: string,
): { user_id: string; touch_key: string; channel: 'email'; sent_at: string; provider_message_id: string | null } {
    return { user_id: userId, touch_key: touchKey, channel: 'email', sent_at: sentAtIso, provider_message_id: providerMessageId };
}

/** A pre-send lookup's answer; null means the lookup itself failed. */
export type CheckAnswer = boolean | null;

/** The gate's database lookups, injected so the decision below stays pure. */
export interface PreSendChecks {
    /** Is the address on email_suppressions? */
    isSuppressed(): Promise<CheckAnswer>;
    /** user_notification_prefs.notify_lifecycle_email (no row = true). */
    hasMarketingConsent(): Promise<CheckAnswer>;
    /** Has the auth user ever confirmed their email address? */
    hasConfirmedEmail(): Promise<CheckAnswer>;
    /** Is there already a lifecycle_messages row for (user, touchKey, 'email')? */
    alreadySent(): Promise<CheckAnswer>;
    /** Another counted marketing email within CAP_WINDOW_DAYS (see capIgnoredTouchKeys). */
    isMarketingCapped(): Promise<CheckAnswer>;
}

/**
 * The gate's decisions before any unsubscribe link is built or mail is sent,
 * in this order: suppression → consent (marketing) → confirmed address
 * (marketing) → once (unless claimed) → frequency cap (marketing, not exempt).
 * Returns the refusal, or null when the send may go ahead.
 *
 * A lookup that failed (null) always refuses with 'send_failed'. It never
 * refuses with the answer a failed lookup happens to resemble: 'suppressed' or
 * 'opted_out' would make lifecycle-push KEEP its claim (see
 * lifecycleEmailClaimAction), spending the touch over one flaky read and
 * leaving a row that looks like a real send and counts toward the cap.
 * 'send_failed' releases the claim so the next hourly run retries.
 */
export async function runPreSendChecks(
    args: { touchKey: string; emailClass: EmailTouchClass; once?: boolean; claimed?: boolean },
    checks: PreSendChecks,
): Promise<SendResult | null> {
    const suppressed = await checks.isSuppressed();
    if (suppressed === null) return 'send_failed';
    if (suppressed) return 'suppressed';

    const isMarketing = args.emailClass === 'marketing';
    if (isMarketing) {
        const consent = await checks.hasMarketingConsent();
        if (consent === null) return 'send_failed';
        if (!consent) return 'opted_out';

        // Accounts auto-confirmed at insert count as confirmed (D13).
        const confirmed = await checks.hasConfirmedEmail();
        if (confirmed === null) return 'send_failed';
        if (!confirmed) return 'unconfirmed';
    }

    // A claimed send's own row IS the dedupe, so the once check would always
    // find it; skip it.
    if (args.once && !args.claimed) {
        const prior = await checks.alreadySent();
        if (prior === null) return 'send_failed';
        if (prior) return 'already_sent';
    }

    if (isMarketing && !isCapExempt(args.touchKey)) {
        const capped = await checks.isMarketingCapped();
        if (capped === null) return 'send_failed';
        if (capped) return 'capped';
    }

    return null;
}

/** Hosts whose links open the app; only these get campaign attribution. */
const EMAIL_ATTRIBUTION_HOSTS: readonly string[] = ['stashai.co.uk', 'www.stashai.co.uk'];

const UUID_SEGMENT = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const HEX_SEGMENT = /^[0-9a-f]{8,}$/;
const DIGIT_RUN = /\d{4,}/;
// A dated campaign slug ('sep2026_three_things') is the one shape allowed to
// carry a 4-digit run; every other segment with one ('2026-09', '12345') is dropped.
const DATED_SLUG = /^[a-z]+\d{4}(_[a-z]+)+$/;

/**
 * A touch key reduced to what is safe to put in a URL that analytics records
 * verbatim. Touch keys can carry recipient-specific ids
 * (`friend_request:<uuid>:reminder`, `split_bill_invite:<uuid>:<uuid>`), so
 * split on ':' and drop every segment that is a uuid, hex of 8+ chars, holds a
 * 4+ digit run (months, numeric ids), or holds '.', '@' or '+' (emails,
 * domains). Lowercased, rejoined with ':'. Returns '' when nothing is left.
 */
export function canonicalAttributionCampaign(touchKey: string): string {
    return touchKey
        .trim()
        .toLowerCase()
        .split(':')
        .filter((segment) => {
            if (!segment) return false;
            if (UUID_SEGMENT.test(segment) || HEX_SEGMENT.test(segment)) return false;
            if (/[.@+]/.test(segment)) return false;
            if (DIGIT_RUN.test(segment) && !DATED_SLUG.test(segment)) return false;
            return true;
        })
        .join(':');
}

/**
 * Tags an email's own-domain link with where it came from, so an app open can
 * be tied back to the campaign: utm_source=email, utm_medium=email,
 * utm_campaign=<canonical touch key: ids and dates dropped, see
 * canonicalAttributionCampaign>. Every param already on the link is kept as is, and
 * a link that already names a campaign (lifecycle-push builds its own) is left
 * alone. Links to other hosts (App Store, Instagram, the signed win-back
 * redirect on the functions host) and anything that is not an https URL come
 * back unchanged, so this never breaks a link it does not own.
 */
export function withEmailAttribution(url: string, touchKey: string): string {
    if (!touchKey) return url;
    const campaign = canonicalAttributionCampaign(touchKey);
    let parsed: URL;
    try {
        parsed = new URL(url);
    } catch {
        return url;
    }
    if (parsed.protocol !== 'https:' || !EMAIL_ATTRIBUTION_HOSTS.includes(parsed.hostname.toLowerCase())) return url;
    if (parsed.searchParams.has('utm_campaign')) return url;
    if (!parsed.searchParams.has('utm_source')) parsed.searchParams.set('utm_source', 'email');
    if (!parsed.searchParams.has('utm_medium')) parsed.searchParams.set('utm_medium', 'email');
    if (campaign) parsed.searchParams.set('utm_campaign', campaign);
    return parsed.toString();
}

/** Resend tag values allow only ASCII letters, digits, '_' and '-', up to 256 chars. */
export function resendTagValue(touchKey: string): string {
    return touchKey.replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 256);
}

/**
 * lifecycle-push claims a (user, touch, 'email') row BEFORE sending. What the
 * claim does next depends on the gate's answer:
 * - keep:        the touch went out (or already had).
 * - keep_unsent: nothing went out and nothing ever can for this address or
 *                consent state, so the touch is spent (retrying hourly would
 *                be noise), but the row must not look like a send: the
 *                insert trigger classified it 'marketing', which would hold
 *                the 7-day cap on this user's other marketing email and count
 *                in every send metric. lifecycle-push sets its email_class to
 *                NULL, which neither the cap nor the metrics count.
 * - release:     nothing went out and a later run may succeed (transport
 *                failure, missing configuration, or the frequency cap lifting).
 */
export type LifecycleClaimAction = 'keep' | 'keep_unsent' | 'release';

export function lifecycleEmailClaimAction(result: SendResult): LifecycleClaimAction {
    switch (result) {
        case 'sent':
        case 'already_sent':
            return 'keep';
        case 'suppressed':
        case 'opted_out':
        case 'unsendable':
        case 'unconfirmed':
            return 'keep_unsent';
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

/**
 * The cap query filters on lifecycle_messages.email_class, which only exists
 * once migration 20260923100400 is applied. A function redeployed from main
 * before that must not fail every marketing send closed: a missing column
 * (Postgres 42703) reads as "not capped", which is how every send behaved
 * before the cap existed. Any other lookup error still refuses the send.
 */
export function isMissingColumnError(error: { code?: unknown; message?: unknown } | null | undefined): boolean {
    if (!error) return false;
    if (error.code === '42703') return true;
    return typeof error.message === 'string' && /column .*email_class.* does not exist/i.test(error.message);
}
