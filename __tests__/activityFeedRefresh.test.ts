import { act, renderHook, waitFor } from '@testing-library/react-native';
const mockFetch = jest.fn();
const mockOrder = jest.fn();
const mockEnrich = jest.fn();
let mockUser: { id: string } | null = { id: 'first' };
let mockChange: () => void;
const mockRemove = jest.fn();
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: mockUser }) }));
jest.mock('../context/CurrencyContext', () => ({ useCurrency: () => ({ currencySymbol: '£' }) }));
jest.mock('../lib/activityFeedEnrichment', () => ({ computeCategoryPie: () => [], enrichWithAI: (...args: unknown[]) => mockEnrich(...args) }));
jest.mock('../lib/transactionEmoji', () => ({ emojiForTransaction: () => '🧾', inferCategoryFromMerchant: () => 'Other' }));
jest.mock('../lib/supabase', () => ({ supabase: {
    from: () => {
        const chain = { select: () => chain, eq: () => chain, order: (...args: unknown[]) => { mockOrder(...args); return chain; }, limit: () => mockFetch() };
        return chain;
    },
    channel: () => { const channel = { on: (_type: unknown, _filter: unknown, callback: () => void) => { mockChange = callback; return channel; }, subscribe: () => channel }; return channel; },
    removeChannel: (...args: unknown[]) => mockRemove(...args),
} }));
import { useActivityFeed } from '../hooks/useActivityFeed';
const row = (id: string) => ({ id, amount: -5, merchant: id, description: id, category: 'Food', created_at: '2026-09-14', recorded_at: '2026-09-14T10:00:00Z' });
beforeEach(() => {
    jest.clearAllMocks(); mockUser = { id: 'first' };
    mockFetch.mockResolvedValue({ data: [row('initial')] });
    mockEnrich.mockResolvedValue({ changed: false });
});
it('updates visible activity after a transaction change without reopening the screen', async () => {
    const { result, unmount } = renderHook(() => useActivityFeed());
    await waitFor(() => expect(result.current.activities[0]?.id).toBe('initial'));
    mockFetch.mockResolvedValue({ data: [row('new')] });
    act(() => mockChange());
    await waitFor(() => expect(result.current.activities[0]?.id).toBe('new'));
    expect(mockOrder.mock.calls.slice(0, 3).map(call => call[0])).toEqual(['created_at', 'recorded_at', 'id']);
    unmount(); expect(mockRemove).toHaveBeenCalled();
});
it('a slow prior fetch cannot overwrite a newer refresh', async () => {
    const { result } = renderHook(() => useActivityFeed());
    await waitFor(() => expect(result.current.activities).toHaveLength(1));
    let finish!: (value: unknown) => void;
    mockFetch.mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
    act(() => result.current.refetch());
    mockFetch.mockResolvedValue({ data: [row('latest')] });
    act(() => result.current.refetch());
    await waitFor(() => expect(result.current.activities[0].id).toBe('latest'));
    await act(async () => { finish({ data: [row('stale')] }); });
    expect(result.current.activities[0].id).toBe('latest');
});
it('old account enrichment cannot restore transactions after sign-out', async () => {
    let enrich!: (value: unknown) => void;
    mockEnrich.mockReturnValueOnce(new Promise(resolve => { enrich = resolve; }));
    const { result, rerender } = renderHook(() => useActivityFeed());
    await waitFor(() => expect(result.current.activities).toHaveLength(1));
    mockUser = null; rerender({});
    await waitFor(() => expect(result.current.activities).toEqual([]));
    await act(async () => { enrich({ changed: true, items: [row('old-account')] }); });
    expect(result.current.activities).toEqual([]);
});
