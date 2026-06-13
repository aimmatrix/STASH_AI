jest.mock('../lib/supabase', () => ({
    supabase: {
        from: jest.fn(() => ({
            update: jest.fn(() => ({
                eq: jest.fn(() => ({
                    in: jest.fn(async () => ({ error: null })),
                })),
            })),
        })),
    },
}));

import {
    bulkApproveReviewQueueTransactions,
    bulkIgnoreReviewQueueTransactions,
    needsReviewQueueAttention,
    REVIEW_QUEUE_CATEGORY_OR,
    REVIEW_QUEUE_VISIBLE_OR,
} from '../lib/reviewQueue';

describe('reviewQueue', () => {
    it('counts unverified spend but not internal transfers', () => {
        expect(needsReviewQueueAttention({ is_verified: false, category: 'Food' })).toBe(true);
        expect(needsReviewQueueAttention({ is_verified: false, category: null })).toBe(true);
        expect(needsReviewQueueAttention({ is_verified: false, category: 'Other' })).toBe(true);
        expect(needsReviewQueueAttention({ is_verified: false, category: 'Manual Stash' })).toBe(false);
        expect(needsReviewQueueAttention({ is_verified: false, category: 'Goal' })).toBe(false);
        expect(needsReviewQueueAttention({ is_verified: true, category: null })).toBe(false);
    });

    it('exports stable PostgREST filter strings', () => {
        expect(REVIEW_QUEUE_CATEGORY_OR).toContain('category.is.null');
        expect(REVIEW_QUEUE_VISIBLE_OR).toContain('Manual Stash');
    });

    it('bulk approve is a no-op for empty ids', async () => {
        await expect(bulkApproveReviewQueueTransactions('user-1', [])).resolves.toEqual({ ok: true });
    });

    it('bulk ignore is a no-op for empty rows', async () => {
        await expect(bulkIgnoreReviewQueueTransactions('user-1', [])).resolves.toEqual({ ok: true });
    });
});
