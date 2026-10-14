import { supabase } from '../lib/supabase';
import { invokeAuthedFunction } from '../lib/functionAuth';

jest.mock('../lib/supabase', () => ({
    supabase: {
        auth: { getSession: jest.fn(), refreshSession: jest.fn() },
        functions: { invoke: jest.fn() },
    },
}));

beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
});
afterEach(() => {
    jest.clearAllTimers();
    jest.useRealTimers();
});

it('does not send a request cancelled while authentication was loading', async () => {
    const controller = new AbortController();
    let finishAuth!: (value: unknown) => void;
    (supabase.auth.getSession as jest.Mock).mockReturnValue(new Promise(resolve => { finishAuth = resolve; }));
    const request = invokeAuthedFunction('gemini-proxy', { body: { action: 'atlas_chat' }, signal: controller.signal });
    controller.abort();
    finishAuth({ data: { session: { access_token: 'test-token', expires_at: Date.now() / 1000 + 3600 } }, error: null });
    await expect(request).rejects.toMatchObject({ name: 'AbortError' });
    expect(supabase.functions.invoke).not.toHaveBeenCalled();
});

it('forwards the abort signal on an authenticated request', async () => {
    const controller = new AbortController();
    (supabase.auth.getSession as jest.Mock).mockResolvedValue({
        data: { session: { access_token: 'test-token', expires_at: Date.now() / 1000 + 3600 } }, error: null,
    });
    await invokeAuthedFunction('gemini-proxy', { body: { action: 'atlas_chat' }, signal: controller.signal });
    expect(supabase.functions.invoke).toHaveBeenCalledWith('gemini-proxy', {
        body: { action: 'atlas_chat', payload: { language: 'en' } },
        signal: controller.signal,
        headers: { Authorization: 'Bearer test-token' },
    });
});
