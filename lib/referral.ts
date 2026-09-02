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
// Store boundary without a deferred-deep-link provider (e.g. Branch). Clipboard
// capture + manual entry cover the new-install attribution path.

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
const PENDING_REFERRAL_SOURCE_KEY = 'pending:referral_source';
export const UNSEEN_REFERRAL_GRANTED_KEY = 'unseen:referral_granted';
const UNSEEN_REFERRAL_FAILED_PREFIX = 'unseen:referral_failed:';
// Persisted once a failure reason has been shown, so it never resurfaces on a
// later cold start (parallels how the pending code itself is one-shot).
const SHOWN_REFERRAL_FAILED_PREFIX = 'shown:referral_failed:';
// Mirrors lib/analytics.ts — kept local so this module doesn't depend on the
// activation internals; both reference the same AsyncStorage key.
const ACTIVATED_FLAG_KEY = 'analytics:activated_v1';

export type ReferralContext = 'profile' | 'share_card' | 'friends' | 'goal_completed' | 'summer_today' | 'giveaway';
export type ReferralCaptureSource = 'deeplink' | 'clipboard' | 'typed';

export type ReferralGrantedPayload = { proUntil: string; rewardDays: number };
export type ReferralFailureReason = 'not_eligible' | 'referrer_capped' | 'invalid';
export type ReferralFailedPayload = { reason: ReferralFailureReason };

/** Strict 8-char alphabet matching gen_referral_code (excludes I/O/0/1/L). */
export const CLIPBOARD_CODE_RE = /\b[A-HJ-NP-Z2-9]{8}\b/;

// Codes are 6–16 chars of an unambiguous uppercase alphabet. Validate the shape
// (lenient bounds) so a malformed link never gets persisted or sent to the server.
const CODE_RE = /^[A-HJ-NP-Z2-9]{6,16}$/;

const grantedListeners = new Set<(payload: ReferralGrantedPayload) => void>();
const failedListeners = new Set<(payload: ReferralFailedPayload) => void>();

function normaliseCode(raw: string | null | undefined): string | null {
  const c = (raw ?? '').trim().toUpperCase();
  return CODE_RE.test(c) ? c : null;
}

/** Extract the first valid referral code from arbitrary clipboard text. */
export function extractReferralCodeFromText(text: string | null | undefined): string | null {
  if (!text) return null;
  const match = text.toUpperCase().match(CLIPBOARD_CODE_RE);
  return match ? match[0] : null;
}

/** Subscribe to referral grant events (celebration modal). Returns an unsubscribe fn. */
export function onReferralGranted(cb: (payload: ReferralGrantedPayload) => void): () => void {
  grantedListeners.add(cb);
  return () => { grantedListeners.delete(cb); };
}

/**
 * Subscribe to TERMINAL referral failure events (not_eligible / referrer_capped /
 * invalid — self-referral also maps to 'invalid') — mirrors onReferralGranted so
 * a mounted host is told immediately, without waiting for its next mount to
 * replay the persisted flag. Returns an unsubscribe fn.
 */
export function onReferralFailed(cb: (payload: ReferralFailedPayload) => void): () => void {
  failedListeners.add(cb);
  return () => { failedListeners.delete(cb); };
}

async function emitReferralGranted(payload: ReferralGrantedPayload): Promise<void> {
  // Persist ONLY when no live listener will show the celebration now —
  // otherwise the next ReferralGrantedHost mount replays the same modal.
  if (grantedListeners.size === 0) {
    try {
      await AsyncStorage.setItem(UNSEEN_REFERRAL_GRANTED_KEY, JSON.stringify(payload));
    } catch {
      // best-effort persistence for deferred surfacing
    }
    return;
  }
  // Multiple hosts can be mounted (profile + add-friend); let only the first
  // registered listener present the modal.
  const [first] = grantedListeners;
  try { first(payload); } catch { /* listener must not break grant path */ }
}

/** Has this failure reason already been shown once? Mirrors how the pending
 *  code itself is persisted — a "shown" flag per reason so a failure never
 *  re-surfaces on a later cold start once the user has seen it. */
async function referralFailureAlreadyShown(reason: ReferralFailureReason): Promise<boolean> {
  try {
    const shown = await AsyncStorage.getItem(`${SHOWN_REFERRAL_FAILED_PREFIX}${reason}`);
    return !!shown;
  } catch {
    return false;
  }
}

async function markReferralFailureShown(reason: ReferralFailureReason): Promise<void> {
  try {
    await AsyncStorage.setItem(`${SHOWN_REFERRAL_FAILED_PREFIX}${reason}`, '1');
  } catch {
    // best-effort
  }
}

/**
 * Surface a TERMINAL referral failure exactly once. Mirrors emitReferralGranted:
 * if a host is live-mounted, tell it immediately; otherwise persist the flag so
 * the next ReferralGrantedHost mount replays it. Guarded by a one-time "shown"
 * flag so the same failed code never re-surfaces after the user has seen it.
 */
async function emitReferralFailed(reason: ReferralFailureReason): Promise<void> {
  if (await referralFailureAlreadyShown(reason)) return;
  await markReferralFailureShown(reason);

  if (failedListeners.size === 0) {
    try {
      await AsyncStorage.setItem(`${UNSEEN_REFERRAL_FAILED_PREFIX}${reason}`, '1');
    } catch {
      // best-effort persistence for deferred surfacing
    }
    return;
  }
  const [first] = failedListeners;
  try { first({ reason }); } catch { /* listener must not break the redeem path */ }
}

/** Read + clear the unseen grant payload (for ReferralGrantedHost on mount). */
export async function consumeUnseenReferralGrant(): Promise<ReferralGrantedPayload | null> {
  try {
    const raw = await AsyncStorage.getItem(UNSEEN_REFERRAL_GRANTED_KEY);
    if (!raw) return null;
    await AsyncStorage.removeItem(UNSEEN_REFERRAL_GRANTED_KEY);
    const parsed = JSON.parse(raw) as ReferralGrantedPayload;
    if (parsed?.proUntil && typeof parsed.rewardDays === 'number') return parsed;
  } catch {
    // ignore corrupt payload
  }
  return null;
}

/** Read + clear the first unseen failure flag (one-time low-key banner). */
export async function consumeUnseenReferralFailure(): Promise<ReferralFailureReason | null> {
  const reasons: ReferralFailureReason[] = ['not_eligible', 'referrer_capped', 'invalid'];
  for (const reason of reasons) {
    try {
      const key = `${UNSEEN_REFERRAL_FAILED_PREFIX}${reason}`;
      const val = await AsyncStorage.getItem(key);
      if (val) {
        await AsyncStorage.removeItem(key);
        return reason;
      }
    } catch {
      // try next
    }
  }
  return null;
}

/** Returns the pending referral code if one is stashed, else null. */
export async function getPendingReferralCode(): Promise<string | null> {
  try {
    return await AsyncStorage.getItem(PENDING_REFERRAL_CODE_KEY);
  } catch {
    return null;
  }
}

/** Returns the capture source for the pending code, defaulting to deeplink. */
export async function getPendingReferralSource(): Promise<ReferralCaptureSource | null> {
  try {
    const code = await AsyncStorage.getItem(PENDING_REFERRAL_CODE_KEY);
    if (!code) return null;
    const source = await AsyncStorage.getItem(PENDING_REFERRAL_SOURCE_KEY);
    if (source === 'clipboard' || source === 'typed' || source === 'deeplink') return source;
    return 'deeplink';
  } catch {
    return null;
  }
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
 * Store a pending referral code captured from any source. Redeemed later, on
 * ACTIVATION. First valid code wins so a later (possibly self) link can't clobber
 * a genuine referrer. Best-effort — never throws.
 */
export async function capturePendingReferralCode(
  rawCode: string | null | undefined,
  source: ReferralCaptureSource,
): Promise<void> {
  const code = normaliseCode(rawCode);
  if (!code) return;
  try {
    const mine = await getMyReferralCode();
    if (mine && code === mine) return;

    const existing = await AsyncStorage.getItem(PENDING_REFERRAL_CODE_KEY);
    if (existing && existing !== code) {
      if (!(mine && existing === mine)) return;
    }
    await AsyncStorage.setItem(PENDING_REFERRAL_CODE_KEY, code);
    await AsyncStorage.setItem(PENDING_REFERRAL_SOURCE_KEY, source);
  } catch {
    // AsyncStorage unavailable — capture is best-effort.
  }
}

/**
 * Store a pending referral code captured from a deep link. Redeemed later, on
 * ACTIVATION. First valid code wins so a later (possibly self) link can't clobber
 * a genuine referrer. Best-effort — never throws.
 */
export async function captureReferralFromDeepLink(rawCode: string | null | undefined): Promise<void> {
  return capturePendingReferralCode(rawCode, 'deeplink');
}

function mapFailureReason(status: string | null): ReferralFailureReason | null {
  if (status === 'not_eligible') return 'not_eligible';
  if (status === 'referrer_capped') return 'referrer_capped';
  if (status === 'invalid_code' || status === 'invalid') return 'invalid';
  // Self-referral (the code resolves to the caller's own account) is a
  // terminal, silent-swallow case today — surface it like any other reason.
  if (status === 'self') return 'invalid';
  return null;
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
  let source: ReferralCaptureSource = 'deeplink';
  try {
    code = await AsyncStorage.getItem(PENDING_REFERRAL_CODE_KEY);
    const storedSource = await AsyncStorage.getItem(PENDING_REFERRAL_SOURCE_KEY);
    if (storedSource === 'clipboard' || storedSource === 'typed' || storedSource === 'deeplink') {
      source = storedSource;
    }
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
      Analytics.referralRedeemFailed({ reason: (error.message ?? 'rpc_error').slice(0, 80) });
      _redeemSettledThisSession = true;
      return;
    }

    const row = data && typeof data === 'object' ? (data as Record<string, unknown>) : null;
    const status = row?.status as string | null;
    const terminal =
      status === 'granted' || status === 'already_redeemed' ||
      status === 'self' || status === 'invalid_code' || status === 'invalid' ||
      status === 'not_eligible' || status === 'referrer_capped';

    if (terminal) {
      _redeemSettledThisSession = true;
      await AsyncStorage.multiRemove([PENDING_REFERRAL_CODE_KEY, PENDING_REFERRAL_SOURCE_KEY]).catch(() => {});
    } else if (status !== 'profile_pending') {
      _redeemSettledThisSession = true;
    }

    const failureReason = mapFailureReason(status);
    if (failureReason) {
      Analytics.referralRedeemFailed({ reason: status ?? 'unknown' });
      await emitReferralFailed(failureReason);
    }

    if (status === 'granted') {
      const proUntil = typeof row?.pro_until === 'string'
        ? row.pro_until
        : new Date(Date.now() + REFERRAL_REWARD_DAYS * 86400000).toISOString();
      const rewardDays = Number(row?.reward_days ?? REFERRAL_REWARD_DAYS);
      invalidateServerGrantCache(userId);
      notifySubscriptionsChanged();
      Analytics.referralRedeemed({
        reward_days: rewardDays,
        referrer_rewarded: !!row?.referrer_rewarded,
        source,
      });
      await emitReferralGranted({ proUntil, rewardDays });
    }
  } catch {
    _redeemSettledThisSession = true;
  } finally {
    _redeemInFlight = false;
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
  const { webLink } = buildAddFriendLinks(username, code);

  const lead = translateUiString(
    'Save money together on Stash AI — invite a friend to a shared goal and you both get 14 days of Pro, free. \u{1F91D}',
  );
  const title = translateUiString('Invite a friend to Stash AI');
  const codeLine = code
    ? `\n${translateUiString('Your invite code (enter it when you sign up):')} ${code}`
    : '';
  const message = `${lead}\n${webLink}${codeLine}`;

  try {
    const res = await Share.share({ message, url: webLink, title }, { subject: title });
    if (res.action === Share.sharedAction) {
      Analytics.referralLinkShared({ context, has_code: !!code });
    }
  } catch {
    // user cancelled / share failed — silent
  }
}

/**
 * Share a Summer Challenge invite from the Today screen. Same link + code
 * mechanics as shareInvite, but the lead sells the challenge (and the points
 * the referrer earns) rather than the shared-goal loop. One profile read gets
 * username and code together.
 */
export async function shareSummerInvite(): Promise<void> {
  let username: string | null = null;
  let code: string | null = null;
  try {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    const { data } = await supabase
      .from('profiles')
      .select('username, referral_code')
      .eq('id', user.id)
      .maybeSingle();
    username = (data?.username as string | null) ?? null;
    code = (data?.referral_code as string | null) ?? null;
  } catch {
    // fall through to the username guard
  }

  if (!username) {
    Alert.alert(
      translateUiString('Set a username first'),
      translateUiString("You need a username so friends know who they're adding."),
    );
    return;
  }

  const { webLink } = buildAddFriendLinks(username, code);
  const lead = translateUiString(
    "I'm doing the Stash AI Summer Challenge — daily challenges on a budget, real prizes. Join me and we both get 14 days of Pro, free. ☀️",
  );
  const title = translateUiString('Join the Stash AI Summer Challenge');
  const codeLine = code
    ? `\n${translateUiString('Your invite code (enter it when you sign up):')} ${code}`
    : '';
  const message = `${lead}\n${webLink}${codeLine}`;

  try {
    const res = await Share.share({ message, url: webLink, title }, { subject: title });
    if (res.action === Share.sharedAction) {
      Analytics.referralLinkShared({ context: 'summer_today', has_code: !!code });
    }
  } catch {
    // user cancelled / share failed — silent
  }
}

/**
 * Share a back-to-school giveaway invite. Same link + code mechanics as
 * shareInvite; the lead sells the MacBook Neo draw and the points the
 * referrer earns for each of the friend's first logged days.
 */
export async function shareGiveawayInvite(): Promise<void> {
  let username: string | null = null;
  let code: string | null = null;
  try {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    const { data } = await supabase
      .from('profiles')
      .select('username, referral_code')
      .eq('id', user.id)
      .maybeSingle();
    username = (data?.username as string | null) ?? null;
    code = (data?.referral_code as string | null) ?? null;
  } catch {
    // fall through to the username guard
  }

  if (!username) {
    Alert.alert(
      translateUiString('Set a username first'),
      translateUiString("You need a username so friends know who they're adding."),
    );
    return;
  }

  const { webLink } = buildAddFriendLinks(username, code);
  const lead = translateUiString(
    "I'm in the Stash AI back-to-school giveaway — a MacBook Neo, and every day you log a spend is a ticket. Join with my link and we both get 14 days of Pro, free. 🎒",
  );
  const title = translateUiString('Join the Stash AI MacBook Neo giveaway');
  const codeLine = code
    ? `\n${translateUiString('Your invite code (enter it when you sign up):')} ${code}`
    : '';
  const message = `${lead}\n${webLink}${codeLine}`;

  try {
    const res = await Share.share({ message, url: webLink, title }, { subject: title });
    if (res.action === Share.sharedAction) {
      Analytics.referralLinkShared({ context: 'giveaway', has_code: !!code });
    }
  } catch {
    // user cancelled / share failed — silent
  }
}

/** Test seam: reset the per-session redemption guards. */
export function __resetReferralSessionState(): void {
  _redeemInFlight = false;
  _redeemSettledThisSession = false;
  grantedListeners.clear();
  failedListeners.clear();
}
