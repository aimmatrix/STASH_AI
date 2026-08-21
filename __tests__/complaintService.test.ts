const mockInvokeRaw = jest.fn();

jest.mock('../lib/gemini_v2', () => ({
    invokeGeminiProxyRaw: (...args: unknown[]) => mockInvokeRaw(...args),
}));
jest.mock('../lib/supabase', () => ({ supabase: {} }));

import { draftComplaint } from '../lib/complaintService';

describe('draftComplaint', () => {
    beforeEach(() => mockInvokeRaw.mockReset());

    it('preserves the server-authoritative free-draft flag', async () => {
        mockInvokeRaw.mockResolvedValue({
            result: JSON.stringify({
                subject: 'Refund request',
                body: 'Please refund this charge.',
                rights_summary: 'You may dispute the charge.',
                key_points: ['Charge disputed'],
            }),
            data: { is_free_draft: true },
        });

        const draft = await draftComplaint({
            issueType: 'billing_error',
            issueLabel: 'Charged the wrong amount',
            currency: 'GBP',
            description: 'The total was incorrect.',
        });

        expect(draft.isFreeDraft).toBe(true);
        expect(draft.subject).toBe('Refund request');
        expect(mockInvokeRaw).toHaveBeenCalledWith('complaint_draft', expect.objectContaining({
            issueType: 'billing_error',
        }));
    });

    it('does not infer a free draft when the server omits the flag', async () => {
        mockInvokeRaw.mockResolvedValue({
            result: JSON.stringify({ subject: 'Subject', body: 'Body' }),
            data: {},
        });

        const draft = await draftComplaint({
            issueType: 'other',
            issueLabel: 'Other',
            currency: 'GBP',
            description: 'Something went wrong.',
        });

        expect(draft.isFreeDraft).toBe(false);
    });
});
