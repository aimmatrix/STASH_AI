/**
 * The app and the edge Pro gate must read the profile's entitlement columns the
 * same way. Before 10 Oct 2026 they did not: the server needed subscription_status
 * to be active / trialing / past_due, the app only looked at is_pro + the period
 * end, so an account with is_pro=true, status 'inactive' and no period end
 * (948d4f83c5 pattern) saw Pro features in the app that answered 402 on every
 * server gate. docs/ops/billing-entitlement-writers-2026-10.md
 */
const mockProfile: { row: Record<string, unknown> | null } = { row: null };
jest.mock('../lib/supabase', () => ({
  supabase: {
    from: () => {
      const q: any = { select: () => q, eq: () => q, maybeSingle: async () => ({ data: mockProfile.row, error: null }) };
      return q;
    },
  },
}));
jest.mock('https://esm.sh/@supabase/supabase-js@2', () => ({ createClient: jest.fn() }), { virtual: true });
(globalThis as any).Deno = { env: { get: () => undefined } };

import { invalidateServerGrantCache, readServerGrantedProWindow } from '../lib/serverGrant';
import { profileProActive } from '../lib/profileEntitlement';
const { profileEntitlementActive } = require('../supabase/functions/_shared/auth');

const NOW = Date.parse('2026-10-10T12:00:00Z');
const PAST = '2026-10-01T00:00:00Z';
const FUTURE = '2026-11-03T00:00:00Z';

describe('profileProActive (app) == profileEntitlementActive (edge gate)', () => {
  const flags = [true, false, null, undefined];
  const statuses = [null, undefined, '', 'active', 'trialing', 'past_due', 'inactive', 'canceled', 'expired', 'paused'];
  const ends = [null, undefined, PAST, FUTURE, new Date(NOW).toISOString()];
  const cases = flags.flatMap(is_pro => statuses.flatMap(subscription_status => ends.map(subscription_current_period_end =>
    ({ is_pro, subscription_status, subscription_current_period_end }))));

  test(`agree on all ${cases.length} combinations`, () => {
    for (const c of cases) {
      expect({ c, active: profileProActive(c as any, NOW) }).toEqual({ c, active: profileEntitlementActive(c, NOW) });
    }
  });

  test('a missing profile is not Pro on either side', () => {
    expect(profileProActive(null, NOW)).toBe(false);
    expect(profileEntitlementActive(null, NOW)).toBe(false);
  });

  test('the 948d4f83c5 shape (is_pro, inactive, no period end) is NOT Pro on either side', () => {
    const row = { is_pro: true, subscription_status: 'inactive', subscription_current_period_end: null };
    expect(profileProActive(row, NOW)).toBe(false);
    expect(profileEntitlementActive(row, NOW)).toBe(false);
  });

  test('a normal payer and a server grant (the triggers write status active) are Pro', () => {
    expect(profileProActive({ is_pro: true, subscription_status: 'active', subscription_current_period_end: FUTURE }, NOW)).toBe(true);
    expect(profileProActive({ is_pro: true, subscription_status: 'active', subscription_current_period_end: null }, NOW)).toBe(true);
    expect(profileProActive({ is_pro: true, subscription_status: 'past_due', subscription_current_period_end: FUTURE }, NOW)).toBe(true);
  });
});

describe('the app reads the status too', () => {
  beforeEach(() => invalidateServerGrantCache());

  test('server-grant reader: is_pro with status inactive and no end is free', async () => {
    mockProfile.row = { is_pro: true, subscription_status: 'inactive', subscription_current_period_end: null };
    expect(await readServerGrantedProWindow('u-inactive')).toEqual({ isPro: false, expiresAt: null });
  });

  test('server-grant reader: an active referral/promo window still unlocks', async () => {
    mockProfile.row = { is_pro: true, subscription_status: 'active', subscription_current_period_end: new Date(Date.now() + 86400000).toISOString() };
    expect((await readServerGrantedProWindow('u-active')).isPro).toBe(true);
  });
});
