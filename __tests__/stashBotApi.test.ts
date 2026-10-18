import { askBot, askEulogy } from '../lib/stashBot/api';
const mockInvoke = jest.fn();
jest.mock('../lib/supabase', () => ({ supabase: { functions: { invoke: (...args: unknown[]) => mockInvoke(...args) } } }));
jest.mock('../lib/stashPet/demoServer', () => ({ STASH_PET_DEMO: false }));


it('classifies 402 as an access denial without retrying or logging an error', async () => {
    mockInvoke.mockResolvedValue({ data: null, error: { context: { status: 402 }, message: 'Pro subscription required' } });
    const error = jest.spyOn(console, 'error').mockImplementation(() => {});
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    try {
        await expect(askBot([{ kind: 'born', at: Date.now() }], 'en', 12)).resolves.toEqual({ ok: false, error: 'pro_required' });
        expect(mockInvoke).toHaveBeenCalledTimes(1);
        await expect(askEulogy('en')).resolves.toBeNull();
        expect(mockInvoke).toHaveBeenCalledTimes(2);
        expect(error).not.toHaveBeenCalled();
        expect(warn).not.toHaveBeenCalled();
    } finally { jest.restoreAllMocks(); }
});
