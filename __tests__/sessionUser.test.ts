/**
 * lib/sessionUser answers "who is signed in" from the stored session, so a
 * dropped connection (getUser's network call failing) no longer reads as
 * signed out on Bills, goal contributions or saving to a goal.
 */
const mockGetSession = jest.fn();
const mockGetUser = jest.fn();
jest.mock('../lib/supabase', () => ({
    supabase: { auth: { getSession: (...a: unknown[]) => mockGetSession(...a), getUser: (...a: unknown[]) => mockGetUser(...a) } },
}));

import { getSessionUser } from '../lib/sessionUser';

beforeEach(() => {
    mockGetSession.mockReset();
    mockGetUser.mockReset();
    mockGetUser.mockRejectedValue(new TypeError('Network request failed'));
});

it('returns the stored user without a network call', async () => {
    mockGetSession.mockResolvedValue({ data: { session: { user: { id: 'u1' } } } });
    await expect(getSessionUser()).resolves.toMatchObject({ id: 'u1' });
    expect(mockGetUser).not.toHaveBeenCalled();
});

it('returns null only when there is no session', async () => {
    mockGetSession.mockResolvedValue({ data: { session: null } });
    await expect(getSessionUser()).resolves.toBeNull();
});
