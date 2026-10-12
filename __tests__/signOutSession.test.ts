/**
 * __tests__/signOutSession.test.ts
 *
 * Offline sign-out (backlog B10): the global sign-out needs the network and
 * leaves the session in place when it fails, so the local scope is the fallback.
 */
const mockSignOut = jest.fn();
jest.mock('../lib/supabase', () => ({ supabase: { auth: { signOut: (...a: unknown[]) => mockSignOut(...a) } } }));

import { signOutWithLocalFallback } from '../lib/signOutSession';

beforeEach(() => mockSignOut.mockReset());

describe('signOutWithLocalFallback', () => {
    it('online: one global sign-out, no fallback', async () => {
        mockSignOut.mockResolvedValue({ error: null });
        await expect(signOutWithLocalFallback()).resolves.toEqual({ error: null });
        expect(mockSignOut).toHaveBeenCalledTimes(1);
        expect(mockSignOut).toHaveBeenCalledWith();
    });

    it('offline (global returns an error): falls back to scope local and succeeds', async () => {
        mockSignOut
            .mockResolvedValueOnce({ error: new Error('Network request failed') })
            .mockResolvedValueOnce({ error: null });
        await expect(signOutWithLocalFallback()).resolves.toEqual({ error: null });
        expect(mockSignOut).toHaveBeenLastCalledWith({ scope: 'local' });
    });

    it('offline (global throws): falls back to scope local', async () => {
        mockSignOut.mockRejectedValueOnce(new Error('fetch failed')).mockResolvedValueOnce({ error: null });
        await expect(signOutWithLocalFallback()).resolves.toEqual({ error: null });
        expect(mockSignOut).toHaveBeenLastCalledWith({ scope: 'local' });
    });

    it('a global sign-out that stalls is abandoned after the timeout', async () => {
        mockSignOut.mockImplementationOnce(() => new Promise(() => {})).mockResolvedValueOnce({ error: null });
        await expect(signOutWithLocalFallback(40)).resolves.toEqual({ error: null });
        expect(mockSignOut).toHaveBeenLastCalledWith({ scope: 'local' });
    });

    it('reports the error only when the local sign-out fails too', async () => {
        const boom = new Error('storage');
        mockSignOut.mockResolvedValueOnce({ error: new Error('offline') }).mockResolvedValueOnce({ error: boom });
        await expect(signOutWithLocalFallback()).resolves.toEqual({ error: boom });
        mockSignOut.mockReset();
        mockSignOut.mockRejectedValue(new Error('x'));
        const r = await signOutWithLocalFallback();
        expect(r.error).toBeInstanceOf(Error);
    });
});
