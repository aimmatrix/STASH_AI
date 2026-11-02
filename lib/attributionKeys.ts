/**
 * The only touch / campaign names that may be sent to analytics.
 *
 * A push `data.touch_key`, a deep link `utm_campaign` / `touch_key` and the
 * `data.type` fallback all name a server touch, and the server sometimes builds
 * those with a recipient in them (`friend_request:<request id>:reminder`,
 * `split_bill_invite:<bill id>:<participant id>`, or whatever a person typed
 * into a hand-edited link). Filtering characters cannot tell a handle
 * (`alice_smith`) from a campaign, so this is an allowlist instead: a value is
 * reduced to `<family>` or `<family>:<known campaign>`, both from the static
 * lists below, and anything else is 'other'. Recipient-specific parts are
 * dropped, never shipped.
 *
 * KEEP IN STEP WITH THE SERVER. `__tests__/attributionKeys.test.ts` scans
 * supabase/functions for touch-key literals and fails when one is missing here.
 * Keys a sender builds dynamically are listed by hand under DYNAMIC KEYS.
 *
 * Pure (no native imports) so it can be unit tested.
 */

/** Families that stand alone (no campaign part). Server lifecycle touches, push `data.type`s and local notification kinds. */
const STANDALONE_FAMILIES: readonly string[] = [
    // supabase/functions/_shared/lifecycleTouches.ts (push, `data.touch` / `data.touch_key`)
    'd1_log',
    'd1_audit',
    'd6_checkin',
    'd8_winback',
    'inactive_2d',
    'inactive_7d',
    'inactive_21d',
    // lifecycleTouches.ts email arm, plus the retired drip rows in emailPolicy.CAP_EXEMPT_TOUCH_KEYS
    'email_welcome',
    'email_d1_setup',
    'email_d3_no_log',
    'email_d3_trial',
    'email_d7_invite',
    'email_d14_winback',
    // one-off email senders (TOUCH_KEY constants); a trailing ':2026-09' month is dropped
    'finish_signup',
    'adhoc_winback_7d',
    'iou_mirror',
    'split_bill_invite',
    // push `data.type` (used when a push carries no touch_key)
    'lifecycle',
    'payday_autosave',
    'challenge_self_report',
    'referral_reward',
    'card_alert',
    'family_link',
    'family_monitor',
    'family_chore',
    'large_transaction',
    'shared_goal_contribution',
    'app_update',
    'summer_week_close',
    'promo_all_pro_aug2026',
    'atlas_checkin',
    'merchant_nudge',
    'goal_payout',
    'goal_payout_cancelled',
    'goal_payout_update',
    'goal_payout_completed',
    'runway_daily',
    'card_due',
    'challenge_invite',
    'split_bill_owed',
    'split_bill_chase',
    'split_bill_proof',
    'personality_drift',
    'friend_accepted',
    'goal_invite',
    'goal_chat_message',
    'promo_expiry',
    // local notifications (lib/notificationService, loggingReminder, subscriptionNotifications, obligationNotifications)
    'logging_reminder',
    'checkin',
    'solon_flag',
    'obligation_due',
    'trial_end_3d',
    'trial_end_1d',
];

/**
 * Families that may carry ONE known campaign as a later segment:
 * `family:campaign[:anything]` -> `family:campaign`.
 *
 * DYNAMIC KEYS (built at send time, listed here by hand):
 *  - `friend_request:<request id>` (notify-friend-request) and
 *    `friend_request:<request id>:reminder` (notify-friend-request-reminder)
 *    -> `friend_request` / `friend_request:reminder`.
 *  - `email:<template>` (_shared/email.ts sendProductEmail; templates from
 *    EmailTemplateKey in _shared/emailTemplates.ts).
 *  - `winback_monthly:<1|2|3>` (_shared/winbackCopy.ts winbackTouchKey).
 *  - `adhoc:<campaign>:<YYYY-MM>` (adhoc-email; the month is dropped).
 *  - `adhoc_push:<campaign>:<YYYY-MM>` (adhoc-push via _shared/adhocPush.ts;
 *    the month is dropped).
 */
const CAMPAIGNS_BY_FAMILY: Readonly<Record<string, readonly string[]>> = {
    adhoc: [
        'crash_apology',
        'update_ios',
        'no_expense_backlog',
        'pro_ending',
        'finish_setup_pro',
        'pro_offer',
        'first_scan_free',
    ],
    adhoc_push: ['no_log', 'stuck_onboarding'],
    tips: ['sep2026_three_things'],
    promo: ['sep2026_giveaway_teaser', 'oct2026_free_ending'],
    review_ask: ['app_store_v1'],
    winback_monthly: ['1', '2', '3'],
    friend_request: ['reminder'],
    email: [
        'welcome',
        'password_changed',
        'pro_thanks',
        'subscription_cancelled',
        'account_deleted',
        'promo_ending',
    ],
};

const FAMILIES: ReadonlySet<string> = new Set([...STANDALONE_FAMILIES, ...Object.keys(CAMPAIGNS_BY_FAMILY)]);
const CAMPAIGNS: ReadonlyMap<string, ReadonlySet<string>> = new Map(
    Object.entries(CAMPAIGNS_BY_FAMILY).map(([family, list]) => [family, new Set(list)]),
);

/** Exposed for the guard test and docs. */
export const TOUCH_FAMILIES: readonly string[] = Array.from(FAMILIES);
export const TOUCH_CAMPAIGNS: Readonly<Record<string, readonly string[]>> = CAMPAIGNS_BY_FAMILY;

/**
 * `<family>` or `<family>:<known campaign>` for a known touch, else null.
 * The first segment is the family; the first LATER segment that is a known
 * campaign of that family is kept and every other segment (ids, months,
 * handles) is dropped.
 */
export function canonicalTouchKey(raw: string): string | null {
    const segments = raw.trim().toLowerCase().split(':');
    const family = segments[0];
    if (!FAMILIES.has(family)) return null;
    const known = CAMPAIGNS.get(family);
    if (!known) return family;
    const campaign = segments.slice(1).find((segment) => known.has(segment));
    return campaign ? `${family}:${campaign}` : family;
}
