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
    auth: { getUser: jest.fn() },
  },
}));

jest.mock('../lib/analytics', () => ({
  Analytics: {
    referralLinkShared: jest.fn(),
    referralRedeemed: jest.fn(),
    referralRedeemFailed: jest.fn(),
  },
}));

jest.mock('../lib/serverGrant', () => ({ invalidateServerGrantCache: jest.fn() }));
jest.mock('../lib/subscriptionEvents', () => ({ notifySubscriptionsChanged: jest.fn() }));
jest.mock('../lib/i18n/translationStore', () => ({ translateUiString: (s: string) => s }));
jest.mock('../lib/shareProfile', () => ({
  buildAddFriendLinks: (username: string, code?: string | null) => ({
    deepLink: `stashai://add-friend/${username}${code ? `?ref=${code}` : ''}`,
    webLink: `https://stash.astraai.co.uk/add-friend/${username}${code ? `?ref=${code}` : ''}`,
  }),
}));

const { Alert, Share } = require('react-native') as {
  Alert: { alert: jest.Mock };
  Share: { share: jest.Mock; sharedAction: string; dismissedAction: string };
};
const { supabase } = require('../lib/supabase') as {
  supabase: { rpc: jest.Mock; from: jest.Mock; auth: { getUser: jest.Mock } };
};
const { Analytics } = require('../lib/analytics') as {
  Analytics: { referralLinkShared: jest.Mock; referralRedeemed: jest.Mock; referralRedeemFailed: jest.Mock };
};
const { invalidateServerGrantCache } = require('../lib/serverGrant') as { invalidateServerGrantCache: jest.Mock };

import {
  captureReferralFromDeepLink,
  redeemPendingReferral,
  shareInvite,
  getMyReferralCode,
  onReferralGranted,
  extractReferralCodeFromText,
  referralRewardProgress,
  referrerRewardDaysForNthFriend,
  REFERRAL_MAX_REWARD_DAYS,
  __resetReferralSessionState,
} from '../lib/referral';

const PENDING_KEY = 'pending:referral_code';
const ACTIVATED_KEY = 'analytics:activated_v1';

/**
 * redeemPendingReferral (dashboard-freeze fix 1j) chains
 * `.abortSignal(AbortSignal.timeout(10_000))` onto the rpc() call so a
 * stalled connection can't hang forever. Shape the mock's return value to
 * match that chain instead of the bare awaitable a plain `.mockResolvedValue`
 * would produce — `supabase.rpc` itself is still asserted on directly.
 */
function rpcResult(result: { data: any; error: any }) {
  return { abortSignal: () => Promise.resolve(result) };
}

/** Mock the signed-in user + their profiles.referral_code (used by getMyReferralCode). */
function mockMyCode(code: string) {
  supabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'u1' } } });
  supabase.from.mockReturnValue({
    select: () => ({ eq: () => ({ maybeSingle: () => Promise.resolve({ data: { referral_code: code }, error: null }) }) }),
  });
}

beforeEach(async () => {
  jest.clearAllMocks();
  __resetReferralSessionState();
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

  it('lets a genuine code reclaim a slot poisoned by the viewer\'s own code', async () => {
    mockMyCode('MYCD2345');
    await AsyncStorage.setItem(PENDING_KEY, 'MYCD2345');
    await captureReferralFromDeepLink('REALCD99');
    expect(await AsyncStorage.getItem(PENDING_KEY)).toBe('REALCD99');
  });
});

describe('redeemPendingReferral', () => {
  it('no-ops when there is no pending code', async () => {
    await redeemPendingReferral({ force: true });
    expect(supabase.rpc).not.toHaveBeenCalled();
  });

  it('does not redeem before activation when not forced', async () => {
    await AsyncStorage.setItem(PENDING_KEY, 'ABCD2345');
    supabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'u1' } } });
    await redeemPendingReferral(); // no force, no activated flag
    expect(supabase.rpc).not.toHaveBeenCalled();
    expect(await AsyncStorage.getItem(PENDING_KEY)).toBe('ABCD2345');
  });

  it('redeems on the flush path once the activated flag is set', async () => {
    await AsyncStorage.setItem(PENDING_KEY, 'ABCD2345');
    await AsyncStorage.setItem(ACTIVATED_KEY, new Date().toISOString());
    supabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'u1' } } });
    supabase.rpc.mockReturnValue(rpcResult({
      data: {
        ok: true,
        status: 'granted',
        reward_days: 14,
        referrer_rewarded: true,
        pro_until: '2026-07-16T12:00:00.000Z',
      },
      error: null,
    }));

    const grants: Array<{ proUntil: string; rewardDays: number }> = [];
    const unsub = onReferralGranted((p) => grants.push(p));

    await redeemPendingReferral();

    unsub();
    expect(supabase.rpc).toHaveBeenCalledWith('redeem_referral', { p_code: 'ABCD2345' });
    expect(invalidateServerGrantCache).toHaveBeenCalledWith('u1');
    expect(Analytics.referralRedeemed).toHaveBeenCalledWith({
      reward_days: 14,
      referrer_rewarded: true,
      source: 'deeplink',
    });
    expect(grants).toEqual([{ proUntil: '2026-07-16T12:00:00.000Z', rewardDays: 14 }]);
    expect(await AsyncStorage.getItem(PENDING_KEY)).toBeNull();
  });

  it('forced path redeems immediately without the activated flag', async () => {
    await AsyncStorage.setItem(PENDING_KEY, 'ABCD2345');
    supabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'u1' } } });
    supabase.rpc.mockReturnValue(rpcResult({ data: { ok: true, status: 'granted', reward_days: 14, referrer_rewarded: false }, error: null }));

    await redeemPendingReferral({ force: true });

    expect(supabase.rpc).toHaveBeenCalledTimes(1);
    expect(await AsyncStorage.getItem(PENDING_KEY)).toBeNull();
  });

  it('clears the pending code on a terminal "already_redeemed" result', async () => {
    await AsyncStorage.setItem(PENDING_KEY, 'ABCD2345');
    supabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'u1' } } });
    supabase.rpc.mockReturnValue(rpcResult({ data: { ok: true, status: 'already_redeemed' }, error: null }));

    await redeemPendingReferral({ force: true });

    expect(await AsyncStorage.getItem(PENDING_KEY)).toBeNull();
    expect(Analytics.referralRedeemed).not.toHaveBeenCalled();
  });

  it('keeps the pending code on a transient RPC error (so it retries)', async () => {
    await AsyncStorage.setItem(PENDING_KEY, 'ABCD2345');
    supabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'u1' } } });
    supabase.rpc.mockReturnValue(rpcResult({ data: null, error: { message: 'network down' } }));

    await redeemPendingReferral({ force: true });

    expect(await AsyncStorage.getItem(PENDING_KEY)).toBe('ABCD2345');
    expect(Analytics.referralRedeemFailed).toHaveBeenCalled();
  });

  it('does nothing without an authenticated user', async () => {
    await AsyncStorage.setItem(PENDING_KEY, 'ABCD2345');
    supabase.auth.getUser.mockResolvedValue({ data: { user: null } });
    await redeemPendingReferral({ force: true });
    expect(supabase.rpc).not.toHaveBeenCalled();
    expect(await AsyncStorage.getItem(PENDING_KEY)).toBe('ABCD2345');
  });

  it('retries within the SAME session after a transient profile_pending (does not latch)', async () => {
    await AsyncStorage.setItem(PENDING_KEY, 'ABCD2345');
    supabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'u1' } } });
    supabase.rpc
      .mockReturnValueOnce(rpcResult({ data: { ok: false, status: 'profile_pending' }, error: null }))
      .mockReturnValueOnce(rpcResult({ data: { ok: true, status: 'granted', reward_days: 14, referrer_rewarded: false }, error: null }));

    await redeemPendingReferral({ force: true }); // profile row not ready yet
    expect(await AsyncStorage.getItem(PENDING_KEY)).toBe('ABCD2345'); // not burned
    await redeemPendingReferral({ force: true }); // retried same session

    expect(supabase.rpc).toHaveBeenCalledTimes(2);
    expect(await AsyncStorage.getItem(PENDING_KEY)).toBeNull();
  });

  it('latches after a terminal result (no second RPC the same session)', async () => {
    await AsyncStorage.setItem(PENDING_KEY, 'ABCD2345');
    supabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'u1' } } });
    supabase.rpc.mockReturnValue(rpcResult({ data: { ok: true, status: 'granted', reward_days: 14, referrer_rewarded: false }, error: null }));

    await redeemPendingReferral({ force: true });
    await redeemPendingReferral({ force: true });

    expect(supabase.rpc).toHaveBeenCalledTimes(1);
  });

  it('latches after a hard RPC error (anti-hammer; retries next cold start)', async () => {
    await AsyncStorage.setItem(PENDING_KEY, 'ABCD2345');
    supabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'u1' } } });
    supabase.rpc.mockReturnValue(rpcResult({ data: null, error: { message: 'function does not exist' } }));

    await redeemPendingReferral({ force: true });
    await redeemPendingReferral({ force: true });

    expect(supabase.rpc).toHaveBeenCalledTimes(1); // did not hammer
    expect(await AsyncStorage.getItem(PENDING_KEY)).toBe('ABCD2345'); // persists for next cold start
  });

  // Dashboard-freeze fix 1j: the RPC call is wrapped with a 10s
  // AbortSignal.timeout so a stalled connection can't hang the redeem forever.
  // A timeout is inconclusive (redeem_referral is idempotent server-side, so
  // the call may have still landed) — unlike the hard-RPC-error test above,
  // it must NOT latch: the pending code survives and the very next call
  // (same session) retries instead of waiting for a cold start.
  it('treats a genuinely timed-out call as inconclusive, not terminal (retries same session)', async () => {
    await AsyncStorage.setItem(PENDING_KEY, 'ABCD2345');
    supabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'u1' } } });

    // AbortSignal.timeout() is real (not mocked) elsewhere in this file — a
    // signal that has genuinely fired is the only reliable way to prove the
    // "was this OUR timeout" check, so spy just this one static factory
    // rather than faking the whole abort/timer machinery.
    const fakeSignal = { aborted: true } as unknown as AbortSignal;
    const timeoutSpy = jest.spyOn(AbortSignal, 'timeout').mockReturnValue(fakeSignal);
    try {
      supabase.rpc.mockReturnValue(rpcResult({ data: null, error: { message: 'AbortError: The operation was aborted' } }));

      await redeemPendingReferral({ force: true });

      expect(await AsyncStorage.getItem(PENDING_KEY)).toBe('ABCD2345');
      expect(Analytics.referralRedeemFailed).toHaveBeenCalledWith({ reason: 'timeout' });

      supabase.rpc.mockReturnValue(rpcResult({
        data: { ok: true, status: 'granted', reward_days: 14, referrer_rewarded: false },
        error: null,
      }));
      await redeemPendingReferral({ force: true });

      expect(supabase.rpc).toHaveBeenCalledTimes(2); // retried, did not latch
      expect(await AsyncStorage.getItem(PENDING_KEY)).toBeNull();
    } finally {
      timeoutSpy.mockRestore();
    }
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

describe('extractReferralCodeFromText', () => {
  it('pulls an 8-char code from messy clipboard text', () => {
    expect(extractReferralCodeFromText('Join me! Code ABCD2345 on Stash')).toBe('ABCD2345');
    expect(extractReferralCodeFromText('no code here')).toBeNull();
  });
});

// The referrer's allowance is 3 rewarded invites on a 14/7/7 tier (28 days
// total). These helpers mirror redeem_referral's arithmetic so the profile card
// can never promise or report days the server wouldn't grant.
describe('referrer reward tier', () => {
  it('pays 14 days for the first friend and 7 for the next two', () => {
    expect(referrerRewardDaysForNthFriend(1)).toBe(14);
    expect(referrerRewardDaysForNthFriend(2)).toBe(7);
    expect(referrerRewardDaysForNthFriend(3)).toBe(7);
  });

  it('pays nothing past the third friend, or for a nonsense position', () => {
    expect(referrerRewardDaysForNthFriend(4)).toBe(0);
    expect(referrerRewardDaysForNthFriend(50)).toBe(0);
    expect(referrerRewardDaysForNthFriend(0)).toBe(0);
    expect(referrerRewardDaysForNthFriend(-1)).toBe(0);
    expect(referrerRewardDaysForNthFriend(NaN)).toBe(0);
  });

  it('caps the total earnable window at 28 days', () => {
    expect(REFERRAL_MAX_REWARD_DAYS).toBe(28);
    expect(referralRewardProgress(3).daysEarned).toBe(28);
    expect(referralRewardProgress(3).daysRemaining).toBe(0);
  });

  it('accumulates days as friends join', () => {
    expect(referralRewardProgress(0)).toMatchObject({ rewardedFriends: 0, daysEarned: 0, slotsRemaining: 3, maxedOut: false });
    expect(referralRewardProgress(1)).toMatchObject({ rewardedFriends: 1, daysEarned: 14, slotsRemaining: 2, maxedOut: false });
    expect(referralRewardProgress(2)).toMatchObject({ rewardedFriends: 2, daysEarned: 21, slotsRemaining: 1, maxedOut: false });
    expect(referralRewardProgress(3)).toMatchObject({ rewardedFriends: 3, daysEarned: 28, slotsRemaining: 0, maxedOut: true });
  });

  // Accounts that banked referrals under the old flat 14-days/50-referrals
  // scheme must read as fully used up, not as having over-earned.
  it('clamps counts above the cap instead of over-reporting', () => {
    expect(referralRewardProgress(9)).toMatchObject({ rewardedFriends: 3, daysEarned: 28, slotsRemaining: 0, maxedOut: true });
  });

  it('treats junk counts as zero', () => {
    expect(referralRewardProgress(-4).daysEarned).toBe(0);
    expect(referralRewardProgress(NaN).rewardedFriends).toBe(0);
    expect(referralRewardProgress(1.7).daysEarned).toBe(14);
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
