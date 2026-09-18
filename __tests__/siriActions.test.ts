import { performSiriAction } from '../lib/siriActions';
import { supabase } from '../lib/supabase';
import { canUseSolonCall } from '../lib/subscription';
import { emitDashboardInvalidate } from '../lib/offlineEvents';
import { loadSolonCharacter } from '../hooks/useSolonCharacter';
import type { SiriRequest } from '../lib/siriMailbox';

jest.mock('../lib/supabase', () => ({ supabase: { auth: { getSession: jest.fn() }, from: jest.fn(), rpc: jest.fn() } }));
jest.mock('../lib/subscription', () => ({ canUseSolonCall: jest.fn() }));
jest.mock('../lib/offlineEvents', () => ({ emitDashboardInvalidate: jest.fn() }));
jest.mock('../hooks/useSolonCharacter', () => ({ loadSolonCharacter: jest.fn() }));
const request = (action: SiriRequest['action'] = 'expense'): SiriRequest => ({ id: '12345678-1234-1234-1234-123456789012', action, text: "I just spent £15 at Sainsbury's", expiresAt: Date.now() + 50000 });

beforeEach(() => {
    jest.clearAllMocks();
    (supabase.auth.getSession as jest.Mock).mockResolvedValue({ data: { session: { user: { id: 'user-1' } } } });
    (supabase.from as jest.Mock).mockReturnValue({ select: () => ({ eq: () => ({ single: async () => ({ data: { currency_code: 'GBP' } }) }) }) });
    (supabase.rpc as jest.Mock).mockResolvedValue({ data: 'transaction-id', error: null });
    (loadSolonCharacter as jest.Mock).mockResolvedValue(undefined);
});

it('saves through one atomic RPC with a stable request ID, then announces success', async () => {
    const req = request();
    const result = await performSiriAction(req, 'user-1', () => true);
    expect(supabase.rpc).toHaveBeenCalledWith('log_siri_expense', {
        p_request_id: req.id, p_expected_user_id: 'user-1', p_amount: 15,
        p_merchant: "Sainsbury's", p_category: 'Food', p_currency: 'GBP',
    });
    expect(result.reply).toContain("Logged 15.00 British pounds at Sainsbury's");
    expect(emitDashboardInvalidate).toHaveBeenCalledTimes(1);
});

it.each(['expired', 'locked', 'signed-out', 'switched'])('does not write for a %s request', async reason => {
    const req = request();
    if (reason === 'expired') req.expiresAt = Date.now() - 1;
    if (reason === 'signed-out') (supabase.auth.getSession as jest.Mock).mockResolvedValue({ data: { session: null } });
    if (reason === 'switched') (supabase.auth.getSession as jest.Mock).mockResolvedValue({ data: { session: { user: { id: 'user-2' } } } });
    await expect(performSiriAction(req, 'user-1', () => reason !== 'locked')).rejects.toThrow();
    expect(supabase.rpc).not.toHaveBeenCalled();
});

it('rechecks account identity after loading the profile', async () => {
    (supabase.auth.getSession as jest.Mock)
        .mockResolvedValueOnce({ data: { session: { user: { id: 'user-1' } } } })
        .mockResolvedValueOnce({ data: { session: { user: { id: 'user-2' } } } });
    await expect(performSiriAction(request(), 'user-1', () => true)).rejects.toThrow();
    expect(supabase.rpc).not.toHaveBeenCalled();
});

it('never reports a failed or lost write response as saved', async () => {
    (supabase.rpc as jest.Mock).mockResolvedValue({ data: null, error: { message: 'network failure' } });
    await expect(performSiriAction(request(), 'user-1', () => true)).rejects.toThrow('could not confirm');
    expect(emitDashboardInvalidate).not.toHaveBeenCalled();
});

it('keeps call entitlement and free-call routing', async () => {
    (canUseSolonCall as jest.Mock).mockResolvedValue({ allowed: false });
    expect((await performSiriAction(request('call-solon'), 'user-1', () => true)).route).toBeUndefined();
    expect(loadSolonCharacter).not.toHaveBeenCalled();
    (canUseSolonCall as jest.Mock).mockResolvedValue({ allowed: true, isFreeCall: true });
    expect((await performSiriAction(request('call-solon'), 'user-1', () => true)).route).toBe('/solon-call?freeCall=1');
    (canUseSolonCall as jest.Mock).mockResolvedValue({ allowed: true, isFreeCall: false });
    expect((await performSiriAction(request('call-solon'), 'user-1', () => true)).route).toBe('/solon-call');
    expect(loadSolonCharacter).toHaveBeenCalledWith('user-1');
});

it('waits for the saved voice before routing and rechecks unlock after loading it', async () => {
    let finishLoading!: () => void;
    let startedLoading!: () => void;
    const started = new Promise<void>(resolve => { startedLoading = resolve; });
    let unlocked = true;
    (canUseSolonCall as jest.Mock).mockResolvedValue({ allowed: true, isFreeCall: false });
    (loadSolonCharacter as jest.Mock).mockImplementation(() => new Promise<void>(resolve => {
        finishLoading = resolve;
        startedLoading();
    }));
    const completed = jest.fn();
    const operation = performSiriAction(request('call-solon'), 'user-1', () => unlocked);
    void operation.then(completed, () => {});
    await started;
    expect(loadSolonCharacter).toHaveBeenCalledWith('user-1');
    expect(completed).not.toHaveBeenCalled();
    unlocked = false;
    finishLoading();
    await expect(operation).rejects.toThrow('unlock');
});

it('does not open a call if the account changes during the access check', async () => {
    (canUseSolonCall as jest.Mock).mockResolvedValue({ allowed: true, isFreeCall: false });
    (supabase.auth.getSession as jest.Mock)
        .mockResolvedValueOnce({ data: { session: { user: { id: 'user-1' } } } })
        .mockResolvedValueOnce({ data: { session: { user: { id: 'user-2' } } } });
    await expect(performSiriAction(request('call-solon'), 'user-1', () => true)).rejects.toThrow();
});
