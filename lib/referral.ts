// lib/referral.ts
//
// Referral loop (growth plan #6). A user shares an invite link carrying their
// referral_code (?ref=CODE on the add-friend deep link), or the friend types
// the code on the sign-up screen.
//   · redeem_referral() LINKS the REFEREE to the referrer at sign-up (flushed
//     at app root on sign-in and again at onboarding completion). Since
//     2026-09-28 it grants no Pro: the referee is invited to the normal 7-day
//     store free trial, which takes a card / Apple Pay / Google Pay up front
//     and charges nothing until the trial ends (status 'linked'). A server
//     still on the 2026-09-17 function answers 'granted' with 14 days of Pro;
//     that path is kept so client and migration can ship in either order.
//   · claim_referrer_reward() grants the REFERRER their tiered days (14/7/7,
//     cap 3) on the referee's first ACTIVATION value-moment (first logged
//     expense / Atlas / Solon / goal) — the only reward worth gating.
// Both RPCs are idempotent per referee.
//
// Entitlement columns (is_pro, subscription_*, referral_*) are written only by
// the SECURITY DEFINER RPCs (run as postgres, so they bypass the
// guard_profile_* triggers that revert client writes). The client NEVER writes
// them. trg_protect_referral_pro_window keeps an active window alive against
// later billing writes; the nightly stale-pro cron expires it.
//
// Capture caveat: the in-app scheme link carries the code only when the app is
// already installed. A brand-new install cannot carry the code across the App
// Store boundary without a deferred-deep-link provider, so the typed field on
// the sign-up screen is the new-install attribution path.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { Alert, Share } from 'react-native';
import { supabase } from './supabase';
import { withDeadline } from './withDeadline';
import { Analytics } from './analytics';
import { errorCode } from './analyticsPolicy';
import { recordCodeTouch } from './installAttributionCapture';
import { invalidateServerGrantCache } from './serverGrant';
import { buildAddFriendLinks } from './shareProfile';
import { notifySubscriptionsChanged } from './subscriptionEvents';
import { translateUiString } from './i18n/translationStore';
import { promptForUsername } from './usernamePrompt';

export const REFERRAL_REWARD_DAYS = 14;

const PENDING_REFERRAL_CODE_KEY = 'pending:referral_code';
const PENDING_REFERRAL_SOURCE_KEY = 'pending:referral_source';
export const UNSEEN_REFERRAL_GRANTED_KEY = 'unseen:referral_granted';
const UNSEEN_REFERRAL_FAILED_PREFIX = 'unseen:referral_failed:';

export type ReferralContext = 'profile' | 'share_card' | 'friends' | 'goal_completed' | 'summer_today' | 'giveaway' | 'stash_bot';
export type ReferralCaptureSource = 'deeplink' | 'typed';

/**
 * What the referee's redemption earned. 'trial' = the free-week invitation
 * (no Pro granted; the paywall's store trial is the reward). 'pro' = the
 * legacy server grant. Unscoped payloads from older builds are retired rather
 * than showing another account's reward.
 */
export type ReferralGrantedPayload =
  | { kind: 'trial'; trialDays: number; userId: string }
  | { kind: 'pro'; proUntil: string; rewardDays: number; userId: string };

/** Length of the store free trial the referee is invited to (ASC + Play). */
export const REFERRAL_TRIAL_DAYS = 7;
export type ReferralFailureReason = 'not_eligible' | 'invalid';
export type ReferralFailedPayload = { reason: ReferralFailureReason };

// Codes are 6–16 chars of the unambiguous uppercase alphabet gen_referral_code
// uses (no I/O/L/0/1). Validate the shape (lenient bounds) so a malformed link
// never gets persisted or sent to the server.
const CODE_RE = /^[A-HJ-KM-NP-Z2-9]{6,16}$/;

const grantedListeners = new Set<(payload: ReferralGrantedPayload) => boolean | void>();
const failedListeners = new Set<(payload: ReferralFailedPayload) => void>();

function normaliseCode(raw: string | null | undefined): string | null {
  const c = (raw ?? '').trim().toUpperCase();
  return CODE_RE.test(c) ? c : null;
}

/** Subscribe to referral grant events (celebration modal). Returns an unsubscribe fn. */
export function onReferralGranted(cb: (payload: ReferralGrantedPayload) => boolean | void): () => void {
  grantedListeners.add(cb);
  return () => { grantedListeners.delete(cb); };
}

/**
 * Subscribe to TERMINAL referral failure events (not_eligible / invalid —
 * self-referral also maps to 'invalid') — mirrors onReferralGranted so
 * a mounted host is told immediately, without waiting for its next mount to
 * replay the persisted flag. Returns an unsubscribe fn.
 */
export function onReferralFailed(cb: (payload: ReferralFailedPayload) => void): () => void {
  failedListeners.add(cb);
  return () => { failedListeners.delete(cb); };
}

async function emitReferralGranted(payload: ReferralGrantedPayload): Promise<void> {
  // A host may be mounted before its auth context is ready. Only retire an
  // invitation after a listener accepted it; otherwise preserve for replay.
  for (const listener of grantedListeners) {
    try { if (listener(payload) !== false) return; } catch { /* try another host */ }
  }
  try { await AsyncStorage.setItem(UNSEEN_REFERRAL_GRANTED_KEY, JSON.stringify(payload)); } catch { /* best effort */ }
}

/**
 * Surface a TERMINAL referral failure. Mirrors emitReferralGranted: if a host
 * is live-mounted, tell it immediately; otherwise persist the flag so the next
 * ReferralGrantedHost mount replays it (consumed once). The pending code is
 * cleared alongside, so the same code can never fail twice.
 */
async function emitReferralFailed(reason: ReferralFailureReason): Promise<void> {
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

/**
 * Forget a stored, unseen grant. Called on sign-out (context/AuthContext.tsx):
 * the key is not scoped to an account, so without this another account's
 * invitation would sit in storage and every foreground would spend an
 * auth.getUser() round trip to rediscover that it is not ours.
 */
export async function clearUnseenReferralGrant(): Promise<void> {
  try { await AsyncStorage.removeItem(UNSEEN_REFERRAL_GRANTED_KEY); } catch { /* best effort sign-out cleanup */ }
}

/** Read + clear the unseen grant payload (for ReferralGrantedHost on mount). */
export async function consumeUnseenReferralGrant(
  expectedUserId?: string,
  canConsume: () => boolean = () => true,
): Promise<ReferralGrantedPayload | null> {
  try {
    const raw = await AsyncStorage.getItem(UNSEEN_REFERRAL_GRANTED_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Record<string, unknown> | null;
    // The signed-in account this stored grant belongs to, or null when it cannot be
    // used right now. A grant for a DIFFERENT account is dropped: it is not coming
    // back for this one, and keeping it costs a network call on every foreground.
    // No answer from auth (offline, not ready) keeps the grant for the next attempt.
    const ownerIsSignedIn = async (grantUserId: string): Promise<string | null> => {
      const { data: { user } } = await withDeadline(supabase.auth.getUser(), 4000);
      if (!user) return null;
      if (grantUserId !== user.id) {
        await AsyncStorage.removeItem(UNSEEN_REFERRAL_GRANTED_KEY);
        return null;
      }
      // The caller's own view of the account is stale or ahead of auth: the grant
      // is still this account's, so keep it for the attempt that agrees.
      if (expectedUserId && expectedUserId !== user.id) return null;
      return user.id;
    };
    let payload: ReferralGrantedPayload | null = null;
    if (parsed?.kind === 'trial' && typeof parsed.trialDays === 'number') {
      if (typeof parsed.userId !== 'string') {
        await AsyncStorage.removeItem(UNSEEN_REFERRAL_GRANTED_KEY);
        return null; // unscoped legacy invitations cannot be assigned safely
      }
      const owner = await ownerIsSignedIn(parsed.userId);
      if (!owner) return null;
      payload = { kind: 'trial', trialDays: parsed.trialDays, userId: owner };
    } else if (typeof parsed?.proUntil === 'string' && typeof parsed.rewardDays === 'number') {
      if (typeof parsed.userId !== 'string') {
        await AsyncStorage.removeItem(UNSEEN_REFERRAL_GRANTED_KEY);
        return null;
      }
      const owner = await ownerIsSignedIn(parsed.userId);
      if (!owner) return null;
      payload = { kind: 'pro', proUntil: parsed.proUntil, rewardDays: parsed.rewardDays, userId: owner };
    }
    if (!canConsume()) return null;
    await AsyncStorage.removeItem(UNSEEN_REFERRAL_GRANTED_KEY);
    return payload;
  } catch {
    // Auth/storage errors leave the invitation available for the next attempt.
    return null;
  }
}

/** Read + clear the first unseen failure flag (one-time low-key banner). */
export async function consumeUnseenReferralFailure(): Promise<ReferralFailureReason | null> {
  const reasons: ReferralFailureReason[] = ['not_eligible', 'invalid'];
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
 * Store a pending referral code. Redeemed at sign-in / onboarding completion.
 * A deep link never clobbers an existing pending code (so a later, possibly
 * self, link can't steal a genuine referrer); a TYPED code always wins — the
 * user just told us explicitly whose invite this is. Best-effort, never throws.
 */
export async function capturePendingReferralCode(
  rawCode: string | null | undefined,
  source: ReferralCaptureSource,
): Promise<void> {
  const code = normaliseCode(rawCode);
  // A typed code is the sign-up screen's "Have a code?" field — the funnel's
  // only new-install attribution signal, so record the attempt either way.
  if (source === 'typed') {
    try { Analytics.referralCodeEntered({ valid: !!code, kind: 'referral' }); } catch { /* noop */ }
  }
  if (!code) return;
  try {
    const mine = await getMyReferralCode();
    if (mine && code === mine) return;

    const existing = await AsyncStorage.getItem(PENDING_REFERRAL_CODE_KEY);
    if (source !== 'typed' && existing && existing !== code) {
      if (!(mine && existing === mine)) return;
    }
    await AsyncStorage.setItem(PENDING_REFERRAL_CODE_KEY, code);
    await AsyncStorage.setItem(PENDING_REFERRAL_SOURCE_KEY, source);
  } catch {
    // AsyncStorage unavailable — capture is best-effort.
  }
}

/** Store a pending referral code captured from a deep link (first wins). */
export async function captureReferralFromDeepLink(rawCode: string | null | undefined): Promise<void> {
  return capturePendingReferralCode(rawCode, 'deeplink');
}

function mapFailureReason(status: string | null): ReferralFailureReason | null {
  if (status === 'not_eligible') return 'not_eligible';
  if (status === 'invalid_code' || status === 'invalid') return 'invalid';
  // Self-referral (the code resolves to the caller's own account) is a
  // terminal, silent-swallow case today — surface it like any other reason.
  if (status === 'self') return 'invalid';
  return null;
}

// Guard against re-entrancy / hammering: one in-flight attempt at a time, and a
// code that has reached a terminal result is not retried this process. Keyed
// by CODE (not a session-wide boolean) so a later, different code still gets
// its turn; reset on sign-out via resetReferralSessionState().
let _redeemInFlight = false;
let _settledCode: string | null = null;
let _claimInFlight = false;
const _claimedForUser = new Set<string>();

const REFERRER_CLAIMED_PREFIX = 'referral:referrer_claimed:';

/**
 * Redeem a pending referral for the signed-in user. Runs at sign-in (app-root
 * flush) and at onboarding completion; safe to call repeatedly (cheap no-op
 * when there's no pending code). The referee is invited to the store free
 * trial ('linked'), or on a not-yet-migrated server gets the legacy 14 days
 * ('granted'); the referrer's reward waits for the referee's first activation
 * (claimReferrerRewardOnce). A transient failure keeps the code for a retry.
 */
export async function redeemPendingReferral(): Promise<void> {
  if (_redeemInFlight) return;
  _redeemInFlight = true;
  try {
    let code: string | null = null;
    let source: ReferralCaptureSource = 'deeplink';
    try {
      code = await AsyncStorage.getItem(PENDING_REFERRAL_CODE_KEY);
      const storedSource = await AsyncStorage.getItem(PENDING_REFERRAL_SOURCE_KEY);
      if (storedSource === 'typed' || storedSource === 'deeplink') source = storedSource;
    } catch {
      return;
    }
    if (!code || code === _settledCode) return;

    let userId: string | null = null;
    try {
      const { data: { user } } = await supabase.auth.getUser();
      // The onboarding spend scan runs on a throwaway anonymous session. A
      // redeem there would grant the days to that id and burn the code, so
      // the real account (signed in moments later) would never get them.
      userId = user && user.is_anonymous !== true ? user.id : null;
    } catch {
      return;
    }
    if (!userId) return;

    let data: unknown = null;
    let error: { message?: string } | null = null;
    try {
      ({ data, error } = await supabase.rpc('redeem_referral', { p_code: code }));
    } catch (err) {
      error = { message: err instanceof Error ? err.message : 'rpc_threw' };
    }
    if (error) {
      // The closed code, never the RPC's error text.
      Analytics.referralRedeemFailed({ reason: 'rpc_error', ...errorCode(error) });
      _settledCode = code; // anti-hammer; retries next cold start
      return;
    }

    const row = data && typeof data === 'object' ? (data as Record<string, unknown>) : null;
    const status = typeof row?.status === 'string' ? row.status : null;
    // profile_pending is the one transient status: the profile row is created
    // by a trigger moments after sign-up, so leave the code and try again.
    // verification_required is transient too (2026-10-08): the code waits until
    // the account's email is confirmed.
    if (status === 'profile_pending' || status === 'verification_required') return;

    _settledCode = code;
    await AsyncStorage.multiRemove([PENDING_REFERRAL_CODE_KEY, PENDING_REFERRAL_SOURCE_KEY]).catch(() => {});

    const failureReason = mapFailureReason(status);
    if (failureReason) {
      Analytics.referralRedeemFailed({ reason: status ?? 'unknown' });
      await emitReferralFailed(failureReason);
      return;
    }

    if (status === 'linked') {
      const trialDays = Number(row?.trial_days ?? REFERRAL_TRIAL_DAYS) || REFERRAL_TRIAL_DAYS;
      Analytics.referralRedeemed({ reward_days: 0, referrer_rewarded: false, source });
      recordCodeTouch('referral');
      await emitReferralGranted({ kind: 'trial', trialDays, userId });
      return;
    }

    if (status === 'granted') {
      const proUntil = typeof row?.pro_until === 'string'
        ? row.pro_until
        : new Date(Date.now() + REFERRAL_REWARD_DAYS * 86400000).toISOString();
      const rewardDays = Number(row?.reward_days ?? REFERRAL_REWARD_DAYS);
      invalidateServerGrantCache(userId);
      notifySubscriptionsChanged();
      Analytics.referralRedeemed({ reward_days: rewardDays, referrer_rewarded: false, source });
      // PLAN 0.6 source split. Set once: a creator code (CreatorPromoCard
      // sets 'creator' outright) wins, as in scripts/metrics/uk_activation_week1.sql.
      // No acquisition_source at all reads as organic.
      recordCodeTouch('referral');
      await emitReferralGranted({ kind: 'pro', proUntil, rewardDays, userId });
    }
  } finally {
    _redeemInFlight = false;
  }
}

/**
 * The referee's first activation value-moment (first logged expense / Atlas /
 * Solon / goal) is what earns the REFERRER their days. Called from every
 * markActivatedOnce site; cheap once claimed (memory + AsyncStorage), and the
 * RPC itself is idempotent per referee, so a stray extra call is harmless.
 */
export async function claimReferrerRewardOnce(): Promise<void> {
  if (_claimInFlight) return;
  _claimInFlight = true;
  try {
    let userId: string | null = null;
    try {
      const { data: { user } } = await supabase.auth.getUser();
      // Never on the anonymous onboarding session (see redeemPendingReferral).
      userId = user && user.is_anonymous !== true ? user.id : null;
    } catch {
      return;
    }
    if (!userId || _claimedForUser.has(userId)) return;

    const key = `${REFERRER_CLAIMED_PREFIX}${userId}`;
    try {
      if (await AsyncStorage.getItem(key)) {
        _claimedForUser.add(userId);
        return;
      }
    } catch {
      // fall through — the RPC is idempotent
    }

    let data: unknown = null;
    let error: { message?: string } | null = null;
    try {
      ({ data, error } = await supabase.rpc('claim_referrer_reward'));
    } catch (err) {
      error = { message: err instanceof Error ? err.message : 'rpc_threw' };
    }
    if (error) return; // transient — the next activation moment retries

    const row = data && typeof data === 'object' ? (data as Record<string, unknown>) : null;
    const status = typeof row?.status === 'string' ? row.status : null;
    if (!status) return;

    _claimedForUser.add(userId);
    await AsyncStorage.setItem(key, new Date().toISOString()).catch(() => {});
    if (status === 'referrer_rewarded' || status === 'referrer_capped') {
      Analytics.referrerRewardClaimed({
        status,
        reward_days: Number(row?.referrer_reward_days ?? 0),
        referral_count: Number(row?.referrer_referral_count ?? 0),
      });
    }
  } finally {
    _claimInFlight = false;
  }
}

async function readMyUsername(): Promise<string | null> {
  try {
    // getSession, not getUser: identity only, and getUser is a network call
    // that reads as signed out on any fetch failure.
    const { data: auth } = await supabase.auth.getSession();
    const user = auth?.session?.user;
    if (!user) return null;
    const { data } = await supabase
      .from('profiles')
      .select('username')
      .eq('id', user.id)
      .maybeSingle();
    return (data?.username as string | null) ?? null;
  } catch {
    return null;
  }
}

/**
 * The username an invite link is built from. With none, ask for one now
 * (lib/usernamePrompt: sign-up no longer does, D17) and carry on with the
 * share once it is saved. Null = no share: the person closed the form, or
 * there is nowhere to show it, in which case the old explanation shows.
 */
async function usernameForShare(username: string | null | undefined): Promise<string | null> {
  if (username) return username;
  const result = await promptForUsername();
  if (result === 'saved') return readMyUsername();
  if (result === 'unavailable') {
    Alert.alert(
      translateUiString('Set a username first'),
      translateUiString("You need a username so friends know who they're adding."),
    );
  }
  return null;
}

/**
 * Share a referral invite. Leads with the "invite a friend to a shared goal"
 * value prop + the friend's free week of Pro, and embeds the link in the message
 * body (iOS Share.share can drop the `url` field). Used by the profile invite
 * row, the share-card sheet's link action, the friends invite button, and the
 * goal-completion celebration.
 */
let _shareInFlight = false;

export async function shareInvite(
  username: string | null | undefined,
  nickname: string | null | undefined,
  context: ReferralContext = 'profile',
): Promise<void> {
  if (_shareInFlight) return; // a double-tap must not stack two share sheets
  _shareInFlight = true;
  try {
  const shareUsername = await usernameForShare(username);
  if (!shareUsername) return;
  const code = await getMyReferralCode();
  const { webLink } = buildAddFriendLinks(shareUsername, code);

  const lead = translateUiString(
    'Save money together on Stash AI — join me in a shared goal. 🤝',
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
  } finally {
    _shareInFlight = false;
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

  username = await usernameForShare(username);
  if (!username) return;

  const { webLink } = buildAddFriendLinks(username, code);
  const lead = translateUiString(
    "I'm doing the Stash AI Summer Challenge — daily challenges on a budget, real prizes. Join me. ☀️",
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
 * Share Stash Bot with a friend. Same link + code mechanics as shareInvite; the
 * lead shows off the bot. When the friend signs up with the code, the server
 * gives the sharer the Propeller cap (20261019130000_stash_pet_invite_unlock.sql).
 * Returns true when the share sheet reports it was sent.
 */
export async function shareStashBotInvite(): Promise<boolean> {
  if (_shareInFlight) return false;
  _shareInFlight = true;
  try {
    let username: string | null = null;
    let code: string | null = null;
    try {
      // getSession, not getUser: no network round trip before the share sheet opens.
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.user) return false;
      const { data } = await supabase
        .from('profiles')
        .select('username, referral_code')
        .eq('id', session.user.id)
        .maybeSingle();
      username = (data?.username as string | null) ?? null;
      code = (data?.referral_code as string | null) ?? null;
    } catch {
      // fall through to the username guard
    }
    username = await usernameForShare(username);
    if (!username) return false;

    const { webLink } = buildAddFriendLinks(username, code);
    const lead = translateUiString('Meet my Stash Bot 🤖 It lives on my money habits. Get Stash AI and hatch your own:');
    const title = translateUiString('Meet my Stash Bot');
    const codeLine = code
      ? `\n${translateUiString('Your invite code (enter it when you sign up):')} ${code}`
      : '';
    const message = `${lead}\n${webLink}${codeLine}`;
    try {
      const res = await Share.share({ message, url: webLink, title }, { subject: title });
      if (res.action === Share.sharedAction) {
        Analytics.referralLinkShared({ context: 'stash_bot', has_code: !!code });
        return true;
      }
    } catch {
      // user cancelled / share failed — silent
    }
    return false;
  } finally {
    _shareInFlight = false;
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

  username = await usernameForShare(username);
  if (!username) return;

  const { webLink } = buildAddFriendLinks(username, code);
  const lead = translateUiString(
    "I'm in the Stash AI back-to-school giveaway — a MacBook Neo, and every day you log a spend is a ticket. Join with my link. 🎒",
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

/**
 * Reset the per-process guards. Called on sign-out so the next account on this
 * device gets its own redeem/claim attempt; also the test seam.
 */
export function resetReferralSessionState(): void {
  _redeemInFlight = false;
  _settledCode = null;
  _claimInFlight = false;
  _claimedForUser.clear();
  _shareInFlight = false;
  grantedListeners.clear();
  failedListeners.clear();
}
