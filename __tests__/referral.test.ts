/**
 * __tests__/referral.test.ts
 *
 * Unit tests for the referral loop (growth plan #6) client logic:
 *  - captureReferralFromDeepLink validates/normalises the code and is first-wins
 *  - redeemPendingReferral is gated on ACTIVATION (force OR the activated flag),
 *    needs auth, is idempotent-friendly, and clears the pending code on a
 *    terminal server result
 *  - shareInvite guards on a missing username and otherwise builds a ?ref link
 *
 * Native + heavy deps are mocked so only referral.ts's own logic runs.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';

jest.mock('react-native', () => ({
  Alert: { alert: jest.fn() },
  Share: { share: jest.fn(), sharedAction: 'sharedAction', dismissedAction: 'dismissedAction' },
}));

jest.mock('../lib/supabase', () => ({
  supabase: {
    rpc: jest.fn(),
    from: jest.fn(),
    auth: { getUser: jest.fn(), getSession: jest.fn() },
  },
}));

jest.mock('../lib/analytics', () => ({
  Analytics: {
    referralLinkShared: jest.fn(),
    referralRedeemed: jest.fn(),
    referralRedeemFailed: jest.fn(),
    referrerRewardClaimed: jest.fn(),
    referralCodeEntered: jest.fn(),
  },
}));

// Source split: the touch rules (a code beats anything an install carried) live in
// lib/installAttribution.ts; this file only checks a redemption records one.
jest.mock('../lib/installAttributionCapture', () => ({ recordCodeTouch: jest.fn() }));
import { recordCodeTouch } from '../lib/installAttributionCapture';

jest.mock('../lib/serverGrant', () => ({ invalidateServerGrantCache: jest.fn() }));
jest.mock('../lib/subscriptionEvents', () => ({ notifySubscriptionsChanged: jest.fn() }));
jest.mock('../lib/i18n/translationStore', () => ({ translateUiString: (s: string) => s }));
jest.mock('../lib/shareProfile', () => ({
  buildAddFriendLinks: (username: string, code?: string | null) => ({
    deepLink: `stashai://add-friend/${username}${code ? `?ref=${code}` : ''}`,
    webLink: `https://stashai.co.uk/add-friend/${username}${code ? `?ref=${code}` : ''}`,
  }),
}));

const { Alert, Share } = require('react-native') as {
  Alert: { alert: jest.Mock };
  Share: { share: jest.Mock; sharedAction: string; dismissedAction: string };
};
const { supabase } = require('../lib/supabase') as {
  supabase: { rpc: jest.Mock; from: jest.Mock; auth: { getUser: jest.Mock; getSession: jest.Mock } };
};
const { Analytics } = require('../lib/analytics') as {
  Analytics: { referralLinkShared: jest.Mock; referralRedeemed: jest.Mock; referralRedeemFailed: jest.Mock; referrerRewardClaimed: jest.Mock };
};
const { invalidateServerGrantCache } = require('../lib/serverGrant') as { invalidateServerGrantCache: jest.Mock };

import {
  capturePendingReferralCode,
  captureReferralFromDeepLink,
  claimReferrerRewardOnce,
  redeemPendingReferral,
  shareInvite,
  shareSummerInvite,
  getMyReferralCode,
  onReferralGranted,
  onReferralFailed,
  resetReferralSessionState,
} from '../lib/referral';

const PENDING_KEY = 'pending:referral_code';

/** Mock the signed-in user + their profiles.referral_code (used by getMyReferralCode). */
function mockMyCode(code: string) {
  supabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'u1' } } });
  supabase.from.mockReturnValue({
    select: () => ({ eq: () => ({ maybeSingle: () => Promise.resolve({ data: { referral_code: code }, error: null }) }) }),
  });
}

beforeEach(async () => {
  jest.clearAllMocks();
  resetReferralSessionState();
  await AsyncStorage.clear();
});

describe('captureReferralFromDeepLink', () => {
  it('stores a valid code, upper-cased', async () => {
    await captureReferralFromDeepLink('ab2cd3ef');
    expect(await AsyncStorage.getItem(PENDING_KEY)).toBe('AB2CD3EF');
  });

  it('ignores a malformed code', async () => {
    await captureReferralFromDeepLink('   ');
    await captureReferralFromDeepLink('!!');
    await captureReferralFromDeepLink(null);
    expect(await AsyncStorage.getItem(PENDING_KEY)).toBeNull();
  });

  it('is first-wins (does not overwrite an existing pending code)', async () => {
    await captureReferralFromDeepLink('ABCD2345');
    await captureReferralFromDeepLink('EFGH5678');
    expect(await AsyncStorage.getItem(PENDING_KEY)).toBe('ABCD2345');
  });

  it('never stores the viewer\'s OWN code (would only ever redeem as self)', async () => {
    mockMyCode('MYCD2345');
    await captureReferralFromDeepLink('MYCD2345');
    expect(await AsyncStorage.getItem(PENDING_KEY)).toBeNull();
  });

  it('rejects codes with letters the server alphabet never produces (I/O/L)', async () => {
    await captureReferralFromDeepLink('REALCD99');
    await captureReferralFromDeepLink('CODE0ILO');
    expect(await AsyncStorage.getItem(PENDING_KEY)).toBeNull();
  });

  it('a TYPED code replaces an earlier deep-link code (explicit beats implicit)', async () => {
    await captureReferralFromDeepLink('ABCD2345');
    await capturePendingReferralCode('EFGH5678', 'typed');
    expect(await AsyncStorage.getItem(PENDING_KEY)).toBe('EFGH5678');
    expect(await AsyncStorage.getItem('pending:referral_source')).toBe('typed');
  });

  it('lets a genuine code reclaim a slot poisoned by the viewer\'s own code', async () => {
    mockMyCode('MYCD2345');
    await AsyncStorage.setItem(PENDING_KEY, 'MYCD2345');
    await captureReferralFromDeepLink('REAKCD99');
    expect(await AsyncStorage.getItem(PENDING_KEY)).toBe('REAKCD99');
  });
});

describe('redeemPendingReferral', () => {
  const granted = { ok: true, status: 'granted', reward_days: 14, referrer_rewarded: false, pro_until: '2026-07-16T12:00:00.000Z' };

  it('no-ops when there is no pending code', async () => {
    await redeemPendingReferral();
    expect(supabase.rpc).not.toHaveBeenCalled();
  });

  it('redeems at sign-in with NO activation gate (option A: the referee\'s days land at sign-up)', async () => {
    await AsyncStorage.setItem(PENDING_KEY, 'ABCD2345');
    await AsyncStorage.setItem('pending:referral_source', 'typed');
    supabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'u1' } } });
    supabase.rpc.mockResolvedValue({ data: granted, error: null });

    const grants: unknown[] = [];
    const unsub = onReferralGranted((p) => { grants.push(p); });

    await redeemPendingReferral();

    unsub();
    expect(supabase.rpc).toHaveBeenCalledWith('redeem_referral', { p_code: 'ABCD2345' });
    expect(invalidateServerGrantCache).toHaveBeenCalledWith('u1');
    expect(Analytics.referralRedeemed).toHaveBeenCalledWith({ reward_days: 14, referrer_rewarded: false, source: 'typed' });
    expect(recordCodeTouch).toHaveBeenCalledWith('referral');
    // The modal shows the expiry the SERVER wrote, not one the client invented.
    expect(grants).toEqual([{ kind: 'pro', proUntil: '2026-07-16T12:00:00.000Z', rewardDays: 14, userId: 'u1' }]);
    expect(await AsyncStorage.getItem(PENDING_KEY)).toBeNull();
  });

  it("a 'linked' redemption (2026-09-28 server) invites the referee to the store trial and grants nothing", async () => {
    await AsyncStorage.setItem(PENDING_KEY, 'ABCD2345');
    await AsyncStorage.setItem('pending:referral_source', 'deeplink');
    supabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'u1' } } });
    supabase.rpc.mockResolvedValue({
      data: { ok: true, status: 'linked', reward_days: 0, trial_days: 7, referrer_rewarded: false, referrer_pending: true },
      error: null,
    });

    const grants: unknown[] = [];
    const unsub = onReferralGranted((p) => { grants.push(p); });
    await redeemPendingReferral();
    unsub();

    expect(grants).toEqual([{ kind: 'trial', trialDays: 7, userId: 'u1' }]);
    // No Pro landed, so there is no server grant to re-read.
    expect(invalidateServerGrantCache).not.toHaveBeenCalled();
    expect(Analytics.referralRedeemed).toHaveBeenCalledWith({ reward_days: 0, referrer_rewarded: false, source: 'deeplink' });
    expect(recordCodeTouch).toHaveBeenCalledWith('referral');
    expect(await AsyncStorage.getItem(PENDING_KEY)).toBeNull();
  });

  it('persists the trial invitation for the next host mount when nothing is listening', async () => {
    await AsyncStorage.setItem(PENDING_KEY, 'ABCD2345');
    supabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'u1' } } });
    supabase.rpc.mockResolvedValue({ data: { ok: true, status: 'linked', trial_days: 7 }, error: null });

    await redeemPendingReferral();

    const { consumeUnseenReferralGrant } = require('../lib/referral');
    await expect(consumeUnseenReferralGrant()).resolves.toEqual({ kind: 'trial', trialDays: 7, userId: 'u1' });
    await expect(consumeUnseenReferralGrant()).resolves.toBeNull();
  });

  it('retires an unscoped legacy persisted Pro grant', async () => {
    await AsyncStorage.setItem('unseen:referral_granted', JSON.stringify({ proUntil: '2026-10-01T00:00:00.000Z', rewardDays: 14 }));
    const { consumeUnseenReferralGrant } = require('../lib/referral');
    await expect(consumeUnseenReferralGrant()).resolves.toBeNull();
    expect(await AsyncStorage.getItem('unseen:referral_granted')).toBeNull();
  });

  it('clears the pending code on a terminal "already_redeemed" result', async () => {
    await AsyncStorage.setItem(PENDING_KEY, 'ABCD2345');
    supabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'u1' } } });
    supabase.rpc.mockResolvedValue({ data: { ok: true, status: 'already_redeemed' }, error: null });

    await redeemPendingReferral();

    expect(await AsyncStorage.getItem(PENDING_KEY)).toBeNull();
    expect(Analytics.referralRedeemed).not.toHaveBeenCalled();
  });

  it('surfaces a terminal failure and clears the code', async () => {
    await AsyncStorage.setItem(PENDING_KEY, 'ABCD2345');
    supabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'u1' } } });
    supabase.rpc.mockResolvedValue({ data: { ok: false, status: 'not_eligible' }, error: null });
    const failures: string[] = [];
    const unsub = onReferralFailed(({ reason }) => failures.push(reason));

    await redeemPendingReferral();

    unsub();
    expect(failures).toEqual(['not_eligible']);
    expect(Analytics.referralRedeemFailed).toHaveBeenCalledWith({ reason: 'not_eligible' });
    expect(await AsyncStorage.getItem(PENDING_KEY)).toBeNull();
  });

  it('keeps the pending code on a transient RPC error (so it retries next cold start)', async () => {
    await AsyncStorage.setItem(PENDING_KEY, 'ABCD2345');
    supabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'u1' } } });
    supabase.rpc.mockResolvedValue({ data: null, error: { message: 'network down' } });

    await redeemPendingReferral();

    expect(await AsyncStorage.getItem(PENDING_KEY)).toBe('ABCD2345');
    expect(Analytics.referralRedeemFailed).toHaveBeenCalled();
  });

  it('does nothing without an authenticated user', async () => {
    await AsyncStorage.setItem(PENDING_KEY, 'ABCD2345');
    supabase.auth.getUser.mockResolvedValue({ data: { user: null } });
    await redeemPendingReferral();
    expect(supabase.rpc).not.toHaveBeenCalled();
    expect(await AsyncStorage.getItem(PENDING_KEY)).toBe('ABCD2345');
  });

  it('never redeems on the anonymous onboarding-scan session, and keeps the code for the real account', async () => {
    await AsyncStorage.setItem(PENDING_KEY, 'ABCD2345');
    supabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'anon-1', is_anonymous: true } } });
    supabase.rpc.mockResolvedValue({ data: granted, error: null });

    await redeemPendingReferral();
    expect(supabase.rpc).not.toHaveBeenCalled();
    expect(await AsyncStorage.getItem(PENDING_KEY)).toBe('ABCD2345');

    // The real account signs in: the same code now redeems for it.
    supabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'u1', is_anonymous: false } } });
    await redeemPendingReferral();
    expect(supabase.rpc).toHaveBeenCalledWith('redeem_referral', { p_code: 'ABCD2345' });
    expect(invalidateServerGrantCache).toHaveBeenCalledWith('u1');
  });

  it('retries within the SAME session after a transient profile_pending (does not latch)', async () => {
    await AsyncStorage.setItem(PENDING_KEY, 'ABCD2345');
    supabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'u1' } } });
    supabase.rpc
      .mockResolvedValueOnce({ data: { ok: false, status: 'profile_pending' }, error: null })
      .mockResolvedValueOnce({ data: granted, error: null });

    await redeemPendingReferral(); // profile row not ready yet
    expect(await AsyncStorage.getItem(PENDING_KEY)).toBe('ABCD2345'); // not burned
    await redeemPendingReferral(); // retried same session

    expect(supabase.rpc).toHaveBeenCalledTimes(2);
    expect(await AsyncStorage.getItem(PENDING_KEY)).toBeNull();
  });

  it('latches PER CODE: the same code is not retried, a different one still is', async () => {
    await AsyncStorage.setItem(PENDING_KEY, 'ABCD2345');
    supabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'u1' } } });
    supabase.rpc.mockResolvedValue({ data: null, error: { message: 'function does not exist' } });

    await redeemPendingReferral();
    await redeemPendingReferral();
    expect(supabase.rpc).toHaveBeenCalledTimes(1); // did not hammer
    expect(await AsyncStorage.getItem(PENDING_KEY)).toBe('ABCD2345'); // persists for next cold start

    // A later, different code (e.g. a second friend's invite) is attempted.
    await AsyncStorage.setItem(PENDING_KEY, 'EFGH5678');
    supabase.rpc.mockResolvedValue({ data: granted, error: null });
    await redeemPendingReferral();
    expect(supabase.rpc).toHaveBeenCalledTimes(2);
    expect(supabase.rpc).toHaveBeenLastCalledWith('redeem_referral', { p_code: 'EFGH5678' });
  });

  it('sign-out reset lets the next account on the device redeem the same code', async () => {
    await AsyncStorage.setItem(PENDING_KEY, 'ABCD2345');
    supabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'u1' } } });
    supabase.rpc.mockResolvedValue({ data: { ok: false, status: 'not_eligible' }, error: null });
    await redeemPendingReferral();
    expect(supabase.rpc).toHaveBeenCalledTimes(1);

    resetReferralSessionState();
    await AsyncStorage.setItem(PENDING_KEY, 'ABCD2345');
    supabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'u2' } } });
    supabase.rpc.mockResolvedValue({ data: granted, error: null });
    await redeemPendingReferral();
    expect(supabase.rpc).toHaveBeenCalledTimes(2);
  });
});

describe('claimReferrerRewardOnce', () => {
  it('claims once per user and records the outcome', async () => {
    supabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'u1' } } });
    supabase.rpc.mockResolvedValue({
      data: { ok: true, status: 'referrer_rewarded', referrer_reward_days: 14, referrer_referral_count: 1 },
      error: null,
    });

    await claimReferrerRewardOnce();
    await claimReferrerRewardOnce(); // second activation moment — no second RPC

    expect(supabase.rpc).toHaveBeenCalledTimes(1);
    expect(supabase.rpc).toHaveBeenCalledWith('claim_referrer_reward');
    expect(Analytics.referrerRewardClaimed).toHaveBeenCalledWith({ status: 'referrer_rewarded', reward_days: 14, referral_count: 1 });
    expect(await AsyncStorage.getItem('referral:referrer_claimed:u1')).not.toBeNull();
  });

  it('is silent when there is nothing to claim (user was not referred)', async () => {
    supabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'u1' } } });
    supabase.rpc.mockResolvedValue({ data: { ok: true, status: 'nothing_to_claim' }, error: null });
    await claimReferrerRewardOnce();
    expect(Analytics.referrerRewardClaimed).not.toHaveBeenCalled();
    // …and remembered, so later activation moments don't keep asking.
    await claimReferrerRewardOnce();
    expect(supabase.rpc).toHaveBeenCalledTimes(1);
  });

  it('retries on a transient error (nothing persisted)', async () => {
    supabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'u1' } } });
    supabase.rpc
      .mockResolvedValueOnce({ data: null, error: { message: 'network down' } })
      .mockResolvedValueOnce({ data: { ok: true, status: 'referrer_capped', referrer_reward_days: 0, referrer_referral_count: 4 }, error: null });
    await claimReferrerRewardOnce();
    expect(await AsyncStorage.getItem('referral:referrer_claimed:u1')).toBeNull();
    await claimReferrerRewardOnce();
    expect(supabase.rpc).toHaveBeenCalledTimes(2);
    expect(Analytics.referrerRewardClaimed).toHaveBeenCalledWith({ status: 'referrer_capped', reward_days: 0, referral_count: 4 });
  });

  it('does nothing when signed out', async () => {
    supabase.auth.getUser.mockResolvedValue({ data: { user: null } });
    await claimReferrerRewardOnce();
    expect(supabase.rpc).not.toHaveBeenCalled();
  });

  it('never claims on the anonymous onboarding-scan session', async () => {
    supabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'anon-1', is_anonymous: true } } });
    await claimReferrerRewardOnce();
    expect(supabase.rpc).not.toHaveBeenCalled();
    expect(await AsyncStorage.getItem('referral:referrer_claimed:anon-1')).toBeNull();
  });
});

describe('shareInvite', () => {
  it('guards on a missing username (no share)', async () => {
    await shareInvite(null, null, 'profile');
    expect(Alert.alert).toHaveBeenCalled();
    expect(Share.share).not.toHaveBeenCalled();
  });

  it('builds a ?ref link and records the share on sharedAction', async () => {
    supabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'u1' } } });
    supabase.from.mockReturnValue({
      select: () => ({ eq: () => ({ maybeSingle: () => Promise.resolve({ data: { referral_code: 'CODE2345' }, error: null }) }) }),
    });
    Share.share.mockResolvedValue({ action: 'sharedAction' });

    await shareInvite('alex', 'Alex', 'profile');

    expect(Share.share).toHaveBeenCalledTimes(1);
    const arg = Share.share.mock.calls[0][0];
    expect(arg.url).toContain('?ref=CODE2345');
    expect(arg.message).toContain('?ref=CODE2345');
    expect(Analytics.referralLinkShared).toHaveBeenCalledWith({ context: 'profile', has_code: true });
  });

  it('does not record a share when the user cancels', async () => {
    supabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'u1' } } });
    supabase.from.mockReturnValue({
      select: () => ({ eq: () => ({ maybeSingle: () => Promise.resolve({ data: { referral_code: 'CODE2345' }, error: null }) }) }),
    });
    Share.share.mockResolvedValue({ action: 'dismissedAction' });

    await shareInvite('alex', 'Alex', 'profile');

    expect(Analytics.referralLinkShared).not.toHaveBeenCalled();
  });
});

describe('shareInvite with no username (D17: asked at the first share, not at sign-up)', () => {
  const { registerUsernamePromptHost } = require('../lib/usernamePrompt') as typeof import('../lib/usernamePrompt');
  let unregister: (() => void) | null = null;
  afterEach(() => { unregister?.(); unregister = null; });

  /** The session + one profile row carrying both the new username and the code. */
  function mockProfile(username: string | null, code: string | null) {
    supabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'u1' } } });
    supabase.auth.getSession.mockResolvedValue({ data: { session: { user: { id: 'u1' } } } });
    supabase.from.mockReturnValue({
      select: () => ({
        eq: () => ({
          maybeSingle: () => Promise.resolve({ data: { username, referral_code: code }, error: null }),
        }),
      }),
    });
  }

  it('opens the username form, then shares with the username just saved', async () => {
    const host = jest.fn(async () => 'saved' as const);
    unregister = registerUsernamePromptHost(host);
    mockProfile('newstudent', 'CODE2345');
    Share.share.mockResolvedValue({ action: 'sharedAction' });

    await shareInvite(null, null, 'friends');

    expect(host).toHaveBeenCalledTimes(1);
    expect(Alert.alert).not.toHaveBeenCalled();
    expect(Share.share).toHaveBeenCalledTimes(1);
    expect(Share.share.mock.calls[0][0].url).toBe('https://stashai.co.uk/add-friend/newstudent?ref=CODE2345');
    expect(Analytics.referralLinkShared).toHaveBeenCalledWith({ context: 'friends', has_code: true });
  });

  it('closing the form shares nothing and shows no dead-end alert', async () => {
    unregister = registerUsernamePromptHost(async () => 'cancelled');
    await shareInvite(null, null, 'profile');
    expect(Share.share).not.toHaveBeenCalled();
    expect(Alert.alert).not.toHaveBeenCalled();
  });

  it('the summer invite asks the same way', async () => {
    const host = jest.fn(async () => 'saved' as const);
    unregister = registerUsernamePromptHost(host);
    let reads = 0;
    supabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'u1' } } });
    supabase.from.mockReturnValue({
      select: () => ({
        eq: () => ({
          maybeSingle: () => Promise.resolve({
            data: { username: reads++ === 0 ? null : 'newstudent', referral_code: 'CODE2345' }, error: null,
          }),
        }),
      }),
    });
    Share.share.mockResolvedValue({ action: 'sharedAction' });

    await shareSummerInvite();

    expect(host).toHaveBeenCalledTimes(1);
    expect(Share.share.mock.calls[0][0].url).toContain('/add-friend/newstudent');
  });
});

describe('shareSummerInvite', () => {
  /** shareSummerInvite reads username + referral_code in ONE profile query. */
  function mockSummerProfile(username: string | null, code: string | null) {
    supabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'u1' } } });
    supabase.from.mockReturnValue({
      select: () => ({
        eq: () => ({
          maybeSingle: () => Promise.resolve({ data: { username, referral_code: code }, error: null }),
        }),
      }),
    });
  }

  it('guards on a missing username (no share)', async () => {
    mockSummerProfile(null, 'CODE2345');
    await shareSummerInvite();
    expect(Alert.alert).toHaveBeenCalled();
    expect(Share.share).not.toHaveBeenCalled();
  });

  it('shares the ?ref link + code line and records the summer_today context', async () => {
    mockSummerProfile('alex', 'CODE2345');
    Share.share.mockResolvedValue({ action: 'sharedAction' });

    await shareSummerInvite();

    expect(Share.share).toHaveBeenCalledTimes(1);
    const arg = Share.share.mock.calls[0][0];
    expect(arg.url).toContain('?ref=CODE2345');
    expect(arg.message).toContain('Summer Challenge');
    expect(arg.message).toContain('CODE2345');
    expect(Analytics.referralLinkShared).toHaveBeenCalledWith({ context: 'summer_today', has_code: true });
  });

  it('does not record a share when the user cancels', async () => {
    mockSummerProfile('alex', 'CODE2345');
    Share.share.mockResolvedValue({ action: 'dismissedAction' });

    await shareSummerInvite();

    expect(Analytics.referralLinkShared).not.toHaveBeenCalled();
  });

  it('stays silent when signed out (no alert, no share)', async () => {
    supabase.auth.getUser.mockResolvedValue({ data: { user: null } });
    await shareSummerInvite();
    expect(Share.share).not.toHaveBeenCalled();
  });
});

describe('getMyReferralCode', () => {
  it('returns the code for the signed-in user', async () => {
    supabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'u1' } } });
    supabase.from.mockReturnValue({
      select: () => ({ eq: () => ({ maybeSingle: () => Promise.resolve({ data: { referral_code: 'MYCD2345' }, error: null }) }) }),
    });
    expect(await getMyReferralCode()).toBe('MYCD2345');
  });

  it('returns null when signed out', async () => {
    supabase.auth.getUser.mockResolvedValue({ data: { user: null } });
    expect(await getMyReferralCode()).toBeNull();
  });
});

describe('referral invitation account gate', () => {
  it.each(['invalid_code', 'not_eligible', 'already_redeemed', 'profile_pending'])('never emits a trial for %s', async (status) => {
    await AsyncStorage.setItem(PENDING_KEY, 'ABCD2345');
    supabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'u1' } } });
    supabase.rpc.mockResolvedValue({ data: { status }, error: null });
    const granted = jest.fn();
    onReferralGranted(granted);
    await redeemPendingReferral();
    expect(granted).not.toHaveBeenCalled();
  });
  it.each(['another-user', null])('does not replay an invitation for %s', async (id) => {
    await AsyncStorage.setItem('unseen:referral_granted', JSON.stringify({ kind: 'trial', trialDays: 7, userId: 'u1' }));
    supabase.auth.getUser.mockResolvedValue({ data: { user: id ? { id } : null } });
    const { consumeUnseenReferralGrant } = require('../lib/referral');
    await expect(consumeUnseenReferralGrant()).resolves.toBeNull();
  });
});

describe('an unseen invitation that belongs to another account', () => {
  const KEY = 'unseen:referral_granted';
  const stored = { kind: 'trial', trialDays: 7, userId: 'u1' };
  it('is dropped when read while a different account is signed in', async () => {
    const { consumeUnseenReferralGrant } = jest.requireActual('../lib/referral');
    await AsyncStorage.setItem(KEY, JSON.stringify(stored));
    supabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'another-user' } } });
    expect(await consumeUnseenReferralGrant('another-user')).toBeNull();
    expect(await AsyncStorage.getItem(KEY)).toBeNull();
    // Nothing left to rediscover: the next foreground costs no auth round trip.
    supabase.auth.getUser.mockClear();
    expect(await consumeUnseenReferralGrant('another-user')).toBeNull();
    expect(supabase.auth.getUser).not.toHaveBeenCalled();
  });
  it('is dropped for a legacy Pro grant of another account too', async () => {
    const { consumeUnseenReferralGrant } = jest.requireActual('../lib/referral');
    await AsyncStorage.setItem(KEY, JSON.stringify({ proUntil: '2026-12-01T00:00:00.000Z', rewardDays: 14, userId: 'u1' }));
    supabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'another-user' } } });
    expect(await consumeUnseenReferralGrant()).toBeNull();
    expect(await AsyncStorage.getItem(KEY)).toBeNull();
  });
  it('is kept while auth has no answer yet (no user, or the caller is ahead of auth)', async () => {
    const { consumeUnseenReferralGrant } = jest.requireActual('../lib/referral');
    await AsyncStorage.setItem(KEY, JSON.stringify(stored));
    supabase.auth.getUser.mockResolvedValue({ data: { user: null } });
    expect(await consumeUnseenReferralGrant('u1')).toBeNull();
    expect(await AsyncStorage.getItem(KEY)).not.toBeNull();
    // The grant IS this signed-in account's; only the caller's expectation disagrees.
    supabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'u1' } } });
    expect(await consumeUnseenReferralGrant('u2')).toBeNull();
    expect(await AsyncStorage.getItem(KEY)).not.toBeNull();
    expect(await consumeUnseenReferralGrant('u1')).toEqual({ kind: 'trial', trialDays: 7, userId: 'u1' });
    expect(await AsyncStorage.getItem(KEY)).toBeNull();
  });
  it('clearUnseenReferralGrant forgets the stored invitation (sign-out cleanup)', async () => {
    const { clearUnseenReferralGrant } = jest.requireActual('../lib/referral');
    await AsyncStorage.setItem(KEY, JSON.stringify(stored));
    await clearUnseenReferralGrant();
    expect(await AsyncStorage.getItem(KEY)).toBeNull();
    await expect(clearUnseenReferralGrant()).resolves.toBeUndefined();
  });
});

it('retains the linked invitation through transient auth failure and retries once identity is ready', async () => {
  const { consumeUnseenReferralGrant } = jest.requireActual('../lib/referral');
  await AsyncStorage.setItem('unseen:referral_granted', JSON.stringify({ kind: 'trial', trialDays: 7, userId: 'u1' }));
  supabase.auth.getUser.mockRejectedValueOnce(new Error('offline'));
  expect(await consumeUnseenReferralGrant('u1')).toBeNull();
  expect(await AsyncStorage.getItem('unseen:referral_granted')).not.toBeNull();
  supabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'u1' } } });
  expect(await consumeUnseenReferralGrant('u1', () => false)).toBeNull();
  expect(await AsyncStorage.getItem('unseen:referral_granted')).not.toBeNull();
  expect(await consumeUnseenReferralGrant('u1')).toMatchObject({ kind: 'trial', userId: 'u1' });
  expect(await AsyncStorage.getItem('unseen:referral_granted')).toBeNull();
});

it('scopes a legacy server Pro reward to the account that earned it', async () => {
  const { consumeUnseenReferralGrant } = jest.requireActual('../lib/referral');
  const payload = { kind: 'pro', userId: 'u1', proUntil: '2026-10-12T00:00:00.000Z', rewardDays: 7 };
  // The account that earned it reads it back.
  await AsyncStorage.setItem('unseen:referral_granted', JSON.stringify(payload));
  supabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'u1' } } });
  expect(await consumeUnseenReferralGrant('u1')).toEqual(payload);
  // Another account never receives it; reading it there retires it rather than
  // leaving it to cost a network call on every foreground (the key is not per-account).
  await AsyncStorage.setItem('unseen:referral_granted', JSON.stringify(payload));
  supabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'u2' } } });
  expect(await consumeUnseenReferralGrant('u2')).toBeNull();
  expect(await AsyncStorage.getItem('unseen:referral_granted')).toBeNull();
});
