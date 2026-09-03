/**
 * Thumbs up/down on an AI reply.
 *
 * Two things matter here and nothing else does:
 *   1. A second rating REPLACES the first. The unique index behind that is
 *      partial (`where reply_ref is not null`), which PostgREST's upsert cannot
 *      infer — so this is insert, then update on 23505. If that fallback ever
 *      breaks, ratings silently stop being changeable.
 *   2. Nothing here can interrupt the conversation. Every failure — no session,
 *      a dead table, a thrown client — resolves false instead of raising.
 */

// `mock`-prefixed so jest's out-of-scope guard allows the factory to close over them.
const mockInsert = jest.fn();
const mockUpdate = jest.fn();
const mockGetUser = jest.fn();

jest.mock('../lib/supabase', () => ({
    supabase: {
        auth: { getUser: (...a: unknown[]) => mockGetUser(...a) },
        from: jest.fn(() => ({
            insert: (...a: unknown[]) => mockInsert(...a),
            update: (...a: unknown[]) => mockUpdate(...a),
        })),
    },
}));

import { submitAiFeedback } from '../lib/aiFeedback';

/** `.update({...}).eq().eq().eq()` resolves to the final result. */
function mockUpdateResult(result: { error: unknown }) {
    const chain: any = {};
    chain.eq = jest.fn(() => chain);
    chain.then = (resolve: (v: unknown) => void) => Promise.resolve(result).then(resolve);
    mockUpdate.mockReturnValue(chain);
    return chain;
}

beforeEach(() => {
    mockInsert.mockReset();
    mockUpdate.mockReset();
    mockGetUser.mockReset();
    mockGetUser.mockResolvedValue({ data: { user: { id: 'user-1' } } });
});

describe('submitAiFeedback', () => {
    it('writes the rating with the user id the client is authenticated as', async () => {
        mockInsert.mockResolvedValue({ error: null });
        const ok = await submitAiFeedback({
            surface: 'atlas_chat',
            replyRef: 'row-1',
            rating: 1,
            replyExcerpt: 'You spent £214 on coffee.',
        });
        expect(ok).toBe(true);
        expect(mockInsert).toHaveBeenCalledWith({
            user_id: 'user-1',
            surface: 'atlas_chat',
            reply_ref: 'row-1',
            rating: 1,
            reason: null,
            reply_excerpt: 'You spent £214 on coffee.',
        });
    });

    it('replaces an existing rating instead of stacking a second row', async () => {
        mockInsert.mockResolvedValue({ error: { code: '23505', message: 'duplicate key' } });
        const chain = mockUpdateResult({ error: null });

        const ok = await submitAiFeedback({ surface: 'atlas_chat', replyRef: 'row-1', rating: -1 });

        expect(ok).toBe(true);
        expect(mockUpdate).toHaveBeenCalledWith(
            expect.objectContaining({ rating: -1 }),
        );
        // Scoped by all three key columns, never a blanket update.
        expect(chain.eq).toHaveBeenCalledWith('user_id', 'user-1');
        expect(chain.eq).toHaveBeenCalledWith('surface', 'atlas_chat');
        expect(chain.eq).toHaveBeenCalledWith('reply_ref', 'row-1');
    });

    it('truncates a long reply to the 500-char column limit before it leaves the device', async () => {
        mockInsert.mockResolvedValue({ error: null });
        await submitAiFeedback({
            surface: 'atlas_chat',
            replyRef: 'row-1',
            rating: 1,
            replyExcerpt: 'x'.repeat(1200),
        });
        expect(mockInsert.mock.calls[0][0].reply_excerpt).toHaveLength(500);
    });

    it('returns false, never throws, when there is no session', async () => {
        mockGetUser.mockResolvedValue({ data: { user: null } });
        await expect(
            submitAiFeedback({ surface: 'atlas_chat', replyRef: 'row-1', rating: 1 }),
        ).resolves.toBe(false);
        expect(mockInsert).not.toHaveBeenCalled();
    });

    it('returns false, never throws, when the write fails outright', async () => {
        mockInsert.mockResolvedValue({ error: { code: '42P01', message: 'no such table' } });
        await expect(
            submitAiFeedback({ surface: 'atlas_chat', replyRef: 'row-1', rating: 1 }),
        ).resolves.toBe(false);
    });

    it('returns false, never throws, when the client itself blows up', async () => {
        mockGetUser.mockRejectedValue(new Error('offline'));
        await expect(
            submitAiFeedback({ surface: 'atlas_chat', replyRef: 'row-1', rating: 1 }),
        ).resolves.toBe(false);
    });

    it('refuses a rating with no reply to attach it to', async () => {
        await expect(
            submitAiFeedback({ surface: 'atlas_chat', replyRef: '', rating: 1 }),
        ).resolves.toBe(false);
        expect(mockGetUser).not.toHaveBeenCalled();
    });
});
