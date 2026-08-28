/**
 * __tests__/retentionGrant.test.ts
 *
 * Client wrapper for the one-shot retention extension RPC
 * (lib/retentionGrant.ts). Contract under test:
 *  - never throws, whatever the RPC does;
 *  - only a real 'granted' drops the server-grant cache (the 60s TTL would
 *    otherwise hide the new window from the next entitlement check);
 *  - refusal statuses pass through unchanged.
 */

jest.mock('../lib/supabase', () => ({
  supabase: { rpc: jest.fn() },
}));

jest.mock('../lib/serverGrant', () => ({
  invalidateServerGrantCache: jest.fn(),
}));

const { supabase } = require('../lib/supabase') as { supabase: { rpc: jest.Mock } };
const { invalidateServerGrantCache } = require('../lib/serverGrant') as {
  invalidateServerGrantCache: jest.Mock;
};

import { requestRetentionExtension } from '../lib/retentionGrant';

describe('requestRetentionExtension', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('granted → status + until, and the server-grant cache is dropped', async () => {
    supabase.rpc.mockResolvedValue({
      data: { ok: true, status: 'granted', days: 30, until: '2026-11-01T00:00:00Z' },
      error: null,
    });
    const res = await requestRetentionExtension('too_expensive');
    expect(supabase.rpc).toHaveBeenCalledWith('grant_retention_extension', {
      p_reason: 'too_expensive',
    });
    expect(res).toEqual({ status: 'granted', until: '2026-11-01T00:00:00Z' });
    expect(invalidateServerGrantCache).toHaveBeenCalledTimes(1);
  });

  it('already_granted → no cache invalidation', async () => {
    supabase.rpc.mockResolvedValue({ data: { ok: false, status: 'already_granted' }, error: null });
    const res = await requestRetentionExtension('too_expensive');
    expect(res).toEqual({ status: 'already_granted', until: null });
    expect(invalidateServerGrantCache).not.toHaveBeenCalled();
  });

  it('already_covered → passes the covering end through, no invalidation', async () => {
    supabase.rpc.mockResolvedValue({
      data: { ok: false, status: 'already_covered', until: '2026-10-01T00:00:00Z' },
      error: null,
    });
    const res = await requestRetentionExtension(null);
    expect(supabase.rpc).toHaveBeenCalledWith('grant_retention_extension', { p_reason: 'skipped' });
    expect(res).toEqual({ status: 'already_covered', until: '2026-10-01T00:00:00Z' });
    expect(invalidateServerGrantCache).not.toHaveBeenCalled();
  });

  it('an RPC error resolves as status error — never throws', async () => {
    supabase.rpc.mockResolvedValue({ data: null, error: { message: 'permission denied' } });
    await expect(requestRetentionExtension('x')).resolves.toEqual({ status: 'error', until: null });
    expect(invalidateServerGrantCache).not.toHaveBeenCalled();
  });

  it('a rejected RPC resolves as status error — never throws', async () => {
    supabase.rpc.mockRejectedValue(new Error('network down'));
    await expect(requestRetentionExtension('x')).resolves.toEqual({ status: 'error', until: null });
  });

  it('an unexpected payload shape resolves as status error', async () => {
    supabase.rpc.mockResolvedValue({ data: { weird: true }, error: null });
    await expect(requestRetentionExtension('x')).resolves.toEqual({ status: 'error', until: null });
  });

  it('unwraps a single-row array payload (PostgREST set-returning shape)', async () => {
    supabase.rpc.mockResolvedValue({
      data: [{ ok: true, status: 'granted', until: '2026-11-01T00:00:00Z' }],
      error: null,
    });
    const res = await requestRetentionExtension('x');
    expect(res.status).toBe('granted');
  });
});
