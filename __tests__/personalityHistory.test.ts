import { readLearningHistory, type LearningHistoryRow } from '../supabase/functions/_shared/personalityHistory';

const NOW = '2026-09-20T12:00:00Z';
const row = (id: string): LearningHistoryRow => ({ id, amount: -10, category: 'Food', created_at: '2026-08-10T12:00:00Z' });

it('reads all rows despite small server pages, using stable timestamp and id cursors', async () => {
    const fetchPage = jest.fn()
        .mockResolvedValueOnce([row('001'), row('002')])
        .mockResolvedValueOnce([row('003')])
        .mockResolvedValueOnce([]);
    const result = await readLearningHistory(fetchPage, NOW);
    expect(result.map(item => item.id)).toEqual(['001', '002', '003']);
    expect(fetchPage).toHaveBeenNthCalledWith(1, {
        since: '2023-09-01T00:00:00.000Z', until: '2026-09-20T12:00:00.000Z', limit: 1000, cursor: null,
    });
    expect(fetchPage.mock.calls[1][0].cursor).toEqual({ created_at: '2026-08-10T12:00:00Z', id: '002' });
    expect(fetchPage.mock.calls[2][0].cursor.id).toBe('003');
});

it('fails rather than returning a silently truncated history after a later-page error', async () => {
    const fetchPage = jest.fn().mockResolvedValueOnce([row('001')]).mockRejectedValueOnce(new Error('Database unavailable'));
    await expect(readLearningHistory(fetchPage, NOW)).rejects.toThrow('Database unavailable');
});

it('rejects a repeated page rather than looping or counting transactions twice', async () => {
    await expect(readLearningHistory(async () => [row('001')], NOW)).rejects.toThrow('pagination did not advance');
});

it('includes more than the old 6000-row cap, without truncating a busy month', async () => {
    const rows = Array.from({ length: 6501 }, (_, index) => row(String(index + 1).padStart(5, '0')));
    const fetchPage = jest.fn(async ({ cursor, limit }) => {
        const offset = cursor ? Number(cursor.id) : 0;
        return rows.slice(offset, offset + limit);
    });
    expect(await readLearningHistory(fetchPage, NOW)).toHaveLength(6501);
    expect(fetchPage).toHaveBeenCalledTimes(8);
});
