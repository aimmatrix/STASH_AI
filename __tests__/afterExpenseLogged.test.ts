/**
 * afterExpenseLogged — the side effects a typed Quick Expense save triggers,
 * shared by every other place an expense is logged (Siri, dictation, an Atlas
 * proposal card, the affordability card's "Log" button).
 *
 * Pins: every step runs with the right arguments, the transaction_logged event
 * carries the surface (and never an exact amount), and one failing step (a
 * throw or a rejected promise) neither stops the rest nor reaches the caller —
 * the expense is already committed by then.
 */

const mockTrack = jest.fn();
const mockMarkActivatedOnce = jest.fn();
const mockBumpLoggingStreak = jest.fn();
const mockCacheCategory = jest.fn();
const mockCancelDailyCheckInReminder = jest.fn();
const mockRememberRecentMerchant = jest.fn();
const mockClaimReferrerRewardOnce = jest.fn();
const mockMaybeSweepRoundup = jest.fn();
const mockEvaluateTransactionForSolon = jest.fn();

jest.mock('../lib/analytics', () => ({
    amountBand: (n: number) => (n < 10 ? '0-10' : '10-50'),
    track: (...a: unknown[]) => mockTrack(...a),
    markActivatedOnce: (...a: unknown[]) => mockMarkActivatedOnce(...a),
}));
jest.mock('../lib/loggingStreak', () => ({ bumpLoggingStreak: (...a: unknown[]) => mockBumpLoggingStreak(...a) }));
jest.mock('../lib/merchantCategoryCache', () => ({ cacheCategory: (...a: unknown[]) => mockCacheCategory(...a) }));
jest.mock('../lib/notificationService', () => ({
    cancelDailyCheckInReminder: (...a: unknown[]) => mockCancelDailyCheckInReminder(...a),
}));
jest.mock('../lib/recentMerchants', () => ({ rememberRecentMerchant: (...a: unknown[]) => mockRememberRecentMerchant(...a) }));
jest.mock('../lib/referral', () => ({ claimReferrerRewardOnce: (...a: unknown[]) => mockClaimReferrerRewardOnce(...a) }));
jest.mock('../lib/roundupSweep', () => ({ maybeSweepRoundup: (...a: unknown[]) => mockMaybeSweepRoundup(...a) }));
jest.mock('../lib/solonTrigger', () => ({
    evaluateTransactionForSolon: (...a: unknown[]) => mockEvaluateTransactionForSolon(...a),
}));

import { afterExpenseLogged, trackTransactionLogged } from '../lib/afterExpenseLogged';
import { afterVoiceExpenseLogged } from '../lib/voiceExpenseEffects';

const EXPENSE = { id: 'txn-1', amount: 12.5, currency: 'GBP', merchant: 'Tesco', category: 'Food' };

beforeEach(() => {
    jest.clearAllMocks();
    for (const m of [mockTrack, mockMarkActivatedOnce, mockBumpLoggingStreak, mockCacheCategory,
        mockCancelDailyCheckInReminder, mockRememberRecentMerchant, mockClaimReferrerRewardOnce,
        mockMaybeSweepRoundup, mockEvaluateTransactionForSolon]) {
        m.mockResolvedValue(undefined);
    }
});

describe('afterExpenseLogged', () => {
    it('runs every Quick Expense side effect with the logged expense', () => {
        afterExpenseLogged('user-1', EXPENSE, 'atlas_proposal');

        expect(mockRememberRecentMerchant).toHaveBeenCalledWith('user-1', 'Tesco', 'Food', 12.5);
        expect(mockCacheCategory).toHaveBeenCalledWith('Tesco', 'Food');
        expect(mockMarkActivatedOnce).toHaveBeenCalledWith('transaction_logged');
        expect(mockBumpLoggingStreak).toHaveBeenCalledWith('user-1');
        expect(mockClaimReferrerRewardOnce).toHaveBeenCalled();
        expect(mockMaybeSweepRoundup).toHaveBeenCalledWith('user-1', 12.5, 'Food');
        expect(mockEvaluateTransactionForSolon).toHaveBeenCalledWith('txn-1');
        expect(mockCancelDailyCheckInReminder).toHaveBeenCalled();
    });

    it('stamps the surface on transaction_logged and bands the amount', () => {
        afterExpenseLogged('user-1', EXPENSE, 'atlas_affordability');

        expect(mockTrack).toHaveBeenCalledWith('transaction_logged', {
            category: 'Food',
            amount_band: '10-50',
            currency: 'GBP',
            surface: 'atlas_affordability',
        });
        // Exact amounts never leave the device.
        const props = mockTrack.mock.calls[0][1] as Record<string, unknown>;
        expect(Object.values(props)).not.toContain(12.5);
    });

    it('keeps going when a step throws or rejects, and never throws itself', () => {
        mockBumpLoggingStreak.mockImplementation(() => { throw new Error('storage full'); });
        mockRememberRecentMerchant.mockRejectedValue(new Error('offline'));

        expect(() => afterExpenseLogged('user-1', EXPENSE, 'siri')).not.toThrow();
        expect(mockClaimReferrerRewardOnce).toHaveBeenCalled();
        expect(mockCancelDailyCheckInReminder).toHaveBeenCalled();
        expect(mockEvaluateTransactionForSolon).toHaveBeenCalledWith('txn-1');
    });

    it('trackTransactionLogged sends a null currency rather than omitting it', () => {
        trackTransactionLogged({ category: 'Other', amount: 3, surface: 'atlas_proposal' });
        expect(mockTrack).toHaveBeenCalledWith('transaction_logged', {
            category: 'Other', amount_band: '0-10', currency: null, surface: 'atlas_proposal',
        });
    });
});

describe('afterVoiceExpenseLogged (the Siri / dictation path)', () => {
    it('runs the shared side effects under the voice surface name, plus its own event', () => {
        afterVoiceExpenseLogged('user-1', EXPENSE, 'dictation');

        expect(mockBumpLoggingStreak).toHaveBeenCalledWith('user-1');
        expect(mockCancelDailyCheckInReminder).toHaveBeenCalled();
        expect(mockTrack).toHaveBeenCalledWith('transaction_logged', expect.objectContaining({ surface: 'dictation' }));
        expect(mockTrack).toHaveBeenCalledWith('voice_expense_logged', {
            source: 'dictation', category: 'Food', amount_band: '10-50',
        });
    });
});
