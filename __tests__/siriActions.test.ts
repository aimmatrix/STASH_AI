import { performSiriAction } from '../lib/siriActions';
import { supabase } from '../lib/supabase';
import { canUseSolonCall } from '../lib/subscription';
import { emitDashboardInvalidate } from '../lib/offlineEvents';
import { loadSolonCharacter } from '../hooks/useSolonCharacter';
import { fetchRecentMerchants } from '../lib/recentMerchants';
import { getCachedCategory } from '../lib/merchantCategoryCache';
import { afterVoiceExpenseLogged } from '../lib/voiceExpenseEffects';
import type { SiriRequest } from '../lib/siriMailbox';

jest.mock('../lib/supabase', () => ({ supabase: { auth: { getSession: jest.fn() }, from: jest.fn(), rpc: jest.fn() } }));
jest.mock('../lib/subscription', () => ({ canUseSolonCall: jest.fn() }));
jest.mock('../lib/offlineEvents', () => ({ emitDashboardInvalidate: jest.fn() }));
jest.mock('../hooks/useSolonCharacter', () => ({ loadSolonCharacter: jest.fn() }));
jest.mock('../lib/recentMerchants', () => ({ fetchRecentMerchants: jest.fn() }));
jest.mock('../lib/merchantCategoryCache', () => ({ getCachedCategory: jest.fn() }));
jest.mock('../lib/voiceExpenseEffects', () => ({ afterVoiceExpenseLogged: jest.fn() }));
const request = (action: SiriRequest['action'] = 'expense'): SiriRequest => ({ id: '12345678-1234-1234-1234-123456789012', action, text: "I just spent £15 at Sainsbury's", expiresAt: Date.now() + 50000 });

beforeEach(() => {
    jest.clearAllMocks();
    (supabase.auth.getSession as jest.Mock).mockResolvedValue({ data: { session: { user: { id: 'user-1' } } } });
    (supabase.from as jest.Mock).mockReturnValue({ select: () => ({ eq: () => ({ single: async () => ({ data: { currency_code: 'GBP' } }) }) }) });
    (supabase.rpc as jest.Mock).mockResolvedValue({ data: 'transaction-id', error: null });
    (loadSolonCharacter as jest.Mock).mockResolvedValue(undefined);
    (fetchRecentMerchants as jest.Mock).mockResolvedValue([]);
    (getCachedCategory as jest.Mock).mockResolvedValue(null);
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
    expect(result.reply).toBe("Logged £15 at Sainsbury's, under Food.");
    expect(result.saved).toMatchObject({ id: 'transaction-id', amount: 15, merchant: "Sainsbury's", category: 'Food' });
    expect(emitDashboardInvalidate).toHaveBeenCalledTimes(1);
    // No journey context from a caller that gives none (analytics only).
    expect(afterVoiceExpenseLogged).toHaveBeenCalledWith('user-1', expect.objectContaining({ id: 'transaction-id', amount: 15 }), 'siri', undefined);
});

it('passes the caller\'s expense journey on to the logged-expense effects', async () => {
    const ctx = { journeyId: '4d3c2b1a-0f9e-4d8c-b7a6-a5f4e3d2c1b0' };
    await performSiriAction(request(), 'user-1', () => true, 'dictation', ctx);
    expect(afterVoiceExpenseLogged).toHaveBeenCalledWith('user-1', expect.objectContaining({ id: 'transaction-id' }), 'dictation', ctx);
});

it('reports how far the save got (analytics only): parsing, parsed, then save_sent right before the RPC', async () => {
    const stages: string[] = [];
    (supabase.rpc as jest.Mock).mockImplementation(async () => { stages.push('rpc'); return { data: 'transaction-id', error: null }; });
    await performSiriAction(request(), 'user-1', () => true, 'dictation', { onStage: (s) => stages.push(s) });
    expect(stages).toEqual(['parsing', 'parsed', 'save_sent', 'rpc']);
});

it('stops at parsing when the words are not one purchase, and a throwing stage callback never changes the save', async () => {
    const stages: string[] = [];
    const req = { ...request(), text: 'hello there' };
    await expect(performSiriAction(req, 'user-1', () => true, 'dictation', { onStage: (s) => stages.push(s) })).rejects.toThrow();
    expect(stages).toEqual(['parsing']);
    expect(supabase.rpc).not.toHaveBeenCalled();
    const result = await performSiriAction(request(), 'user-1', () => true, 'dictation', { onStage: () => { throw new Error('analytics'); } });
    expect(result.saved?.id).toBe('transaction-id');
    expect(supabase.rpc).toHaveBeenCalledTimes(1);
});

it('files the expense where this user files that shop, not where a keyword rule would', async () => {
    (fetchRecentMerchants as jest.Mock).mockResolvedValue([{ merchant: "Sainsbury's", category: 'Shopping', amount: 40 }]);
    const result = await performSiriAction(request(), 'user-1', () => true, 'dictation');
    expect(supabase.rpc).toHaveBeenCalledWith('log_siri_expense', expect.objectContaining({ p_category: 'Shopping' }));
    expect(result.reply).toBe("Logged £15 at Sainsbury's, under Shopping.");
    expect(afterVoiceExpenseLogged).toHaveBeenCalledWith('user-1', expect.anything(), 'dictation', undefined);
});

it('uses a learned category but never a transfer-only one', async () => {
    (getCachedCategory as jest.Mock).mockResolvedValue('Savings');
    await performSiriAction(request(), 'user-1', () => true);
    expect(supabase.rpc).toHaveBeenCalledWith('log_siri_expense', expect.objectContaining({ p_category: 'Food' }));
    (getCachedCategory as jest.Mock).mockResolvedValue('Entertainment');
    await performSiriAction(request(), 'user-1', () => true);
    expect(supabase.rpc).toHaveBeenLastCalledWith('log_siri_expense', expect.objectContaining({ p_category: 'Entertainment' }));
});

it('does not hold the save hostage to a slow history lookup', async () => {
    jest.useFakeTimers();
    try {
        (fetchRecentMerchants as jest.Mock).mockReturnValue(new Promise(() => {}));
        const operation = performSiriAction(request(), 'user-1', () => true);
        await jest.advanceTimersByTimeAsync(1600);
        await expect(operation).resolves.toMatchObject({ reply: "Logged £15 at Sainsbury's, under Food." });
    } finally {
        jest.useRealTimers();
    }
});

it('names the thing bought when there is no shop', async () => {
    const req = { ...request(), text: 'I just paid £3.50 for parking' };
    expect((await performSiriAction(req, 'user-1', () => true)).reply).toBe('Logged £3.50 for Parking, under Transport.');
});

it.each([
    [{ code: 'P0001', message: 'Invalid expense' }, 'nothing was saved'],
    [{ code: 'P0001', message: 'Wallet currency changed' }, 'wallet currency changed'],
    [{ code: '42501', message: 'Authentication required' }, 'sign in'],
    [{ code: 'PGRST301', message: 'JWT expired' }, 'sign in'],
])('tells the user plainly when the database refused the expense: %j', async (error, text) => {
    (supabase.rpc as jest.Mock).mockResolvedValue({ data: null, error });
    const failure = performSiriAction(request(), 'user-1', () => true);
    await expect(failure).rejects.toThrow(new RegExp(text, 'i'));
    await expect(failure).rejects.not.toThrow('could not confirm');
    expect(afterVoiceExpenseLogged).not.toHaveBeenCalled();
});

it.each([{ message: 'Failed to fetch' }, { code: '', message: 'upstream timeout' }, { code: '08006', message: 'connection failure' }])(
    'keeps an ambiguous failure unconfirmed: %j', async error => {
        (supabase.rpc as jest.Mock).mockResolvedValue({ data: null, error });
        await expect(performSiriAction(request(), 'user-1', () => true)).rejects.toThrow('could not confirm');
        expect(afterVoiceExpenseLogged).not.toHaveBeenCalled();
    },
);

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
    expect(afterVoiceExpenseLogged).not.toHaveBeenCalled();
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
