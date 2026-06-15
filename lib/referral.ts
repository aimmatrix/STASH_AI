// lib/referral.ts
//
// Referral loop (growth plan #6). A user shares an invite link carrying their
// referral_code (?ref=CODE on the add-friend deep link). When the invited friend
// INSTALLS and then ACTIVATES (the existing markActivatedOnce value moment —
// first Atlas message / Solon call / logged transaction), redeem_referral()
// grants BOTH users a 14-day Pro window server-side. The reward is credited on
// ACTIVATION, not install, and is idempotent (one reward per referred user).
//
// Entitlement columns (is_pro, subscription_*) are written by the redeem_referral
// SECURITY DEFINER RPC, which runs as `postgres` and so bypasses the
// guard_profile_entitlement_columns trigger (it only reverts entitlement writes
// from the authenticated/anon roles). The client NEVER writes them directly. The
// nightly reconcile-stale-pro cron expires the window via
// subscription_current_period_end.
//
// Capture caveat: the in-app scheme link carries the code only when the app is
// already installed. A brand-new install cannot carry the code across the App
// Store boundary without a deferred-deep-link provider (e.g. Branch). A manual
// "enter invite code" entry is the recommended follow-up for airtight new-install
// attribution.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { Alert, Share } from 'react-native';
import { supabase } from './supabase';
import { Analytics } from './analytics';
import { invalidateServerGrantCache } from './serverGrant';
import { buildAddFriendLinks } from './shareProfile';
import { notifySubscriptionsChanged } from './subscriptionEvents';
import { translateUiString } from './i18n/translationStore';

export const REFERRAL_REWARD_DAYS = 14;

const PENDING_REFERRAL_CODE_KEY = 'pending:referral_code';
// Mirrors lib/analytics.ts — kept local so this module doesn't depend on the
// activation internals; both reference the same AsyncStorage key.
const ACTIVATED_FLAG_KEY = 'analytics:activated_v1';

export type ReferralContext = 'profile' | 'share_card' | 'friends' | 'goal_completed';

// Codes are 8 chars of an unambiguous uppercase alphabet (see gen_referral_code
// in the referrals migration). Validate the shape (lenient bounds) so a
// malformed link never gets persisted or sent to the server.
const CODE_RE = /^[A-Z0-9]{6,16}$/;

function normaliseCode(raw: string | null | undefined): string | null {
  const c = (raw ?? '').trim().toUpperCase();
  return CODE_RE.test(c) ? c : null;
}

/** The signed-in user's own referral code (cheap PK read), or null. */
export async function getMyReferralCode(): Promise<string | null> {
  try {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return null;
    const { data, error } = await supabase
      .from('profiles')
      .select('referral_code')
      .eq('id', user.id)
      .maybeSingle();
    if (error || !data?.referral_code) return null;
    return data.referral_code as string;
  } catch {
    return null;
  }
}

/** Resolve a referral code to its owner's user id (SECURITY DEFINER RPC), or null. */
export async function resolveReferralCode(code: string | null | undefined): Promise<string | null> {
  const c = normaliseCode(code);
  if (!c) return null;
  try {
    const { data, error } = await supabase.rpc('get_user_id_by_referral_code', { p_code: c });
    if (error) return null;
    return typeof data === 'string' && data.length > 0 ? data : null;
  } catch {
    return null;
  }
}

/**
 * Store a pending referral code captured from a deep link. Redeemed later, on
 * ACTIVATION. First valid code wins so a later (possibly self) link can't clobber
 * a genuine referrer. Best-effort — never throws.
 */
export async function captureReferralFromDeepLink(rawCode: string | null | undefined): Promise<void> {
  const code = normaliseCode(rawCode);
  if (!code) return;
  try {
    const existing = await AsyncStorage.getItem(PENDING_REFERRAL_CODE_KEY);
    if (existing) return;
    await AsyncStorage.setItem(PENDING_REFERRAL_CODE_KEY, code);
  } catch {
    // AsyncStorage unavailable — capture is best-effort.
  }
}

// Guard against re-entrancy / hammering: redeem is attempted on every activation
// value moment, but only one in-flight attempt per session, and we stop once a
// terminal result lands.
let _redeemInFlight = false;
let _redeemSettledThisSession = false;

/**
 * Redeem a pending referral once the user has ACTIVATED. Safe to call repeatedly
 * (cheap no-op when there's no pending code). Pass `{ force: true }` at the
 * activation call sites (activation just fired); without it, redemption only runs
 * when the activation flag is already set — used by the app-open flush path so
 * the reward is credited on ACTIVATION, never on install.
 */
export async function redeemPendingReferral(opts?: { force?: boolean }): Promise<void> {
  if (_redeemInFlight || _redeemSettledThisSession) return;

  let code: string | null = null;
  try {
    code = await AsyncStorage.getItem(PENDING_REFERRAL_CODE_KEY);
  } catch {
    return;
  }
  if (!code) return;

  if (!opts?.force) {
    try {
      const activated = await AsyncStorage.getItem(ACTIVATED_FLAG_KEY);
      if (!activated) return;
    } catch {
      return;
    }
  }

  let userId: string | null = null;
  try {
    const { data: { user } } = await supabase.auth.getUser();
    userId = user?.id ?? null;
  } catch {
    return;
  }
  if (!userId) return;

  _redeemInFlight = true;
  try {
    const { data, error } = await supabase.rpc('redeem_referral', { p_code: code });
    if (error) {
      // Transient / network — keep the pending code so a later activation retries.
      Analytics.referralRedeemFailed({ reason: (error.message ?? 'rpc_error').slice(0, 80) });
      return;
    }

    const status = data && typeof data === 'object' ? (data as Record<string, unknown>).status as string : null;
    const terminal =
      status === 'granted' || status === 'already_redeemed' ||
      status === 'self' || status === 'invalid_code' || status === 'not_eligible';

    if (terminal) {
      await AsyncStorage.removeItem(PENDING_REFERRAL_CODE_KEY).catch(() => {});
    }

    if (status === 'granted') {
      invalidateServerGrantCache(userId);
      notifySubscriptionsChanged();
      Analytics.referralRedeemed({
        reward_days: Number((data as Record<string, unknown>).reward_days ?? REFERRAL_REWARD_DAYS),
        referrer_rewarded: !!(data as Record<string, unknown>).referrer_rewarded,
      });
    }
  } catch {
    // best-effort — retried on next app open
  } finally {
    _redeemInFlight = false;
    // One redeem attempt per session regardless of outcome — a missing or
    // erroring RPC (e.g. client shipped slightly ahead of the migration) must
    // not be hammered on every activation. The pending code persists unless a
    // terminal status cleared it, so the next app-open flush retries.
    _redeemSettledThisSession = true;
  }
}

/**
 * Share a referral invite. Leads with the "invite a friend to a shared goal"
 * value prop + the mutual 14-day Pro reward, and embeds the link in the message
 * body (iOS Share.share can drop the `url` field). Used by the profile invite
 * row, the share-card sheet's link action, the friends invite button, and the
 * goal-completion celebration.
 */
export async function shareInvite(
  username: string | null | undefined,
  nickname: string | null | undefined,
  context: ReferralContext = 'profile',
): Promise<void> {
  if (!username) {
    Alert.alert(
      translateUiString('Set a username first'),
      translateUiString("You need a username so friends know who they're adding."),
    );
    return;
  }

  const code = await getMyReferralCode();
  const { deepLink, webLink } = buildAddFriendLinks(username, code);

  const lead = translateUiString(
    'Save money together on Stash AI — invite a friend to a shared goal and you both get 14 days of Pro, free. 🤝',
  );
  const title = translateUiString('Invite a friend to Stash AI');
  const message = `${lead}\n${webLink}`;

  try {
    const res = await Share.share({ message, url: deepLink, title }, { subject: title });
    // Only count a genuine share, not a cancel.
    if (res.action === Share.sharedAction) {
      Analytics.referralLinkShared({ context, has_code: !!code });
    }
  } catch {
    // user cancelled / share failed — silent
  }
}

/** Test seam: reset the per-session redemption guards. */
export function __resetReferralSessionState(): void {
  _redeemInFlight = false;
  _redeemSettledThisSession = false;
}
