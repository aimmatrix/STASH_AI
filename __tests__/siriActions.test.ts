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

it('hands dictation off without fetching money, starting a call, or writing an expense', async () => {
    const result = await performSiriAction(request('dictate-expense'), 'user-1', () => true);
    expect(result.route).toBe('/voice-expense');
    expect(supabase.from).not.toHaveBeenCalled();
    expect(supabase.rpc).not.toHaveBeenCalled();
    expect(canUseSolonCall).not.toHaveBeenCalled();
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

it('treats a thrown RPC transport failure as an unconfirmed expense', async () => {
    (supabase.rpc as jest.Mock).mockRejectedValue(new Error('connection reset'));
    await expect(performSiriAction(request(), 'user-1', () => true)).rejects.toThrow('could not confirm whether that expense was saved');
    expect(emitDashboardInvalidate).not.toHaveBeenCalled();
});

it('treats a post-commit dashboard notification failure as an unconfirmed expense', async () => {
    (emitDashboardInvalidate as jest.Mock).mockImplementation(() => { throw new Error('listener failed'); });
    await expect(performSiriAction(request(), 'user-1', () => true)).rejects.toThrow('could not confirm whether that expense was saved');
    expect(supabase.rpc).toHaveBeenCalledTimes(1);
});

it.each(['session change', 'request expiry'])('reports an expense as unconfirmed when %s happens after the RPC commits', async failure => {
    const req = request();
    let current = true;
    (supabase.rpc as jest.Mock).mockImplementation(async () => {
        if (failure === 'session change') {
            (supabase.auth.getSession as jest.Mock).mockResolvedValue({ data: { session: { user: { id: 'user-2' } } } });
        } else {
            req.expiresAt = Date.now() - 1;
        }
        current = false;
        return { data: 'transaction-id', error: null };
    });

    await expect(performSiriAction(req, 'user-1', () => current)).rejects.toThrow('could not confirm whether that expense was saved');
    expect(supabase.rpc).toHaveBeenCalledTimes(1);
    expect(emitDashboardInvalidate).toHaveBeenCalledTimes(1);
});

it('reads the next eligible subscription only after a current identity check', async () => {
    const rows = [{ merchant: 'Netflix', amount: 12.99, currency_code: 'GBP', next_billing_date: '2099-01-02', is_active: true }];
    (supabase.from as jest.Mock).mockImplementation((table: string) => table === 'profiles'
        ? { select: () => ({ eq: () => ({ single: async () => ({ data: { currency_code: 'GBP' }, error: null }) }) }) }
        : { select: () => ({ eq: () => ({ eq: async () => ({ data: rows, error: null }) }) }) });

    const result = await performSiriAction(request('subscription'), 'user-1', () => true);
    expect(result.reply).toContain('Netflix');
    expect(result.reply).toContain('12.99 British pounds');
});

it('does not read subscriptions after an account change during their lookup', async () => {
    let release!: () => void;
    const pending = new Promise<{ data: any[]; error: null }>(resolve => { release = () => resolve({ data: [], error: null }); });
    (supabase.from as jest.Mock).mockImplementation((table: string) => table === 'profiles'
        ? { select: () => ({ eq: () => ({ single: async () => ({ data: { currency_code: 'GBP' }, error: null }) }) }) }
        : { select: () => ({ eq: () => ({ eq: () => pending }) }) });
    const operation = performSiriAction(request('subscription'), 'user-1', () => true);
    (supabase.auth.getSession as jest.Mock).mockResolvedValue({ data: { session: { user: { id: 'user-2' } } } });
    release();
    await expect(operation).rejects.toThrow('unlock');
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
