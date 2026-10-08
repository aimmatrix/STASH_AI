/**
 * App-side half of the 2026-10-08 free-access hardening:
 *  - the server-grant reader honours a creator gift's start date;
 *  - the cancel flow only offers an extension the server will honour;
 *  - the retention wrapper maps the new refusal statuses.
 */
const mockRpc = jest.fn();
const mockProfile: { row: Record<string, unknown> | null; missingColumn?: boolean } = { row: null };
jest.mock('../lib/supabase', () => ({
  supabase: {
    rpc: (...args: unknown[]) => mockRpc(...args),
    from: () => {
      let columns = '';
      const q: any = {
        select: (c: string) => { columns = c; return q; }, eq: () => q,
        maybeSingle: async () => (mockProfile.missingColumn && columns.includes('creator_pro_from')
          ? { data: null, error: { message: 'column profiles.creator_pro_from does not exist' } }
          : { data: mockProfile.row, error: null }),
      };
      return q;
    },
  },
}));

import { invalidateServerGrantCache, readServerGrantedProWindow } from '../lib/serverGrant';
import { isRetentionOfferAvailable, requestRetentionExtension } from '../lib/retentionGrant';
import { resolveCancelSaveStep } from '../lib/retentionOffers';

const DAY = 86400000;
const iso = (offset: number) => new Date(Date.now() + offset).toISOString();

describe('readServerGrantedProWindow and creator gifts', () => {
  beforeEach(() => { invalidateServerGrantCache(); mockProfile.missingColumn = false; });

  it('before the migration (no gift columns) server grants still count', async () => {
    mockProfile.missingColumn = true;
    mockProfile.row = { is_pro: true, subscription_current_period_end: iso(10 * DAY) };
    expect((await readServerGrantedProWindow('u1')).isPro).toBe(true);
  });

  it('a scheduled gift does not unlock Pro before it starts', async () => {
    mockProfile.row = { is_pro: false, creator_pro_from: iso(5 * DAY), creator_pro_until: iso(12 * DAY) };
    expect((await readServerGrantedProWindow('u1')).isPro).toBe(false);
  });

  it('a started gift unlocks Pro even before the server job writes is_pro', async () => {
    const until = iso(6 * DAY);
    mockProfile.row = { is_pro: false, creator_pro_from: iso(-DAY), creator_pro_until: until };
    const grant = await readServerGrantedProWindow('u1');
    expect(grant.isPro).toBe(true);
    expect(grant.expiresAt?.toISOString()).toBe(until);
  });

  it('keeps the later end when both a paid period and a gift are active', async () => {
    const paidEnd = iso(30 * DAY);
    mockProfile.row = { is_pro: true, subscription_current_period_end: paidEnd,
      creator_pro_from: iso(-DAY), creator_pro_until: iso(6 * DAY) };
    expect((await readServerGrantedProWindow('u1')).expiresAt?.toISOString()).toBe(paidEnd);
  });

  it('open-ended access stays open-ended', async () => {
    mockProfile.row = { is_pro: true, subscription_current_period_end: null,
      creator_pro_from: iso(-DAY), creator_pro_until: iso(6 * DAY) };
    expect(await readServerGrantedProWindow('u1')).toEqual({ isPro: true, expiresAt: null });
  });
});

describe('retention offer eligibility', () => {
  beforeEach(() => mockRpc.mockReset());

  it('only an explicit eligible answer shows the offer; failures hide it', async () => {
    mockRpc.mockResolvedValueOnce({ data: { status: 'eligible' }, error: null });
    expect(await isRetentionOfferAvailable()).toBe(true);
    mockRpc.mockResolvedValueOnce({ data: { status: 'not_eligible' }, error: null });
    expect(await isRetentionOfferAvailable()).toBe(false);
    mockRpc.mockResolvedValueOnce({ data: null, error: { message: 'function not found' } });
    expect(await isRetentionOfferAvailable()).toBe(false);
    mockRpc.mockRejectedValueOnce(new Error('offline'));
    expect(await isRetentionOfferAvailable()).toBe(false);
  });

  it('server refusals map to not_eligible, never to an error or a grant', async () => {
    for (const status of ['not_eligible', 'verification_required']) {
      mockRpc.mockResolvedValueOnce({ data: { ok: false, status }, error: null });
      expect(await requestRetentionExtension('too_expensive')).toEqual({ status: 'not_eligible', until: null });
    }
  });

  it('cancel flow: no offer, and no extra screen, when the server would refuse it', () => {
    const when = { now: new Date('2026-11-15T12:00:00Z') };
    expect(resolveCancelSaveStep({ reasonId: 'too_expensive' } as any, { ...when, offerAvailable: false })).toBeNull();
    expect(resolveCancelSaveStep({ reasonId: 'too_expensive' } as any, { ...when, offerAvailable: true })?.offer?.days).toBe(30);
    const tech = resolveCancelSaveStep({ reasonId: 'technical_issues' } as any, { ...when, offerAvailable: false });
    expect(tech?.offer).toBeNull();
    expect(tech?.fix?.label).toBe('Email support');
    expect(tech?.body.join(' ')).not.toMatch(/30 days/);
  });
});
