/**
 * afterExpenseLogged — the side effects a typed Quick Expense save triggers,
 * shared by every other place an expense is logged (Siri, dictation, an Atlas
 * proposal card, the affordability card's "Log" button).
 *
 * Pins: every step runs with the right arguments, the transaction_logged event
 * goes through the shared builder (Analytics.transactionLogged: amount band,
 * category clamp) with the surface and the schema-2 extras, and one failing
 * step (a throw or a rejected promise) neither stops the rest nor reaches the
 * caller — the expense is already committed by then.
 */

const mockTrack = jest.fn();
const mockTransactionLogged = jest.fn();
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
    Analytics: { transactionLogged: (...a: unknown[]) => mockTransactionLogged(...a) },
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
    for (const m of [mockTrack, mockTransactionLogged, mockMarkActivatedOnce, mockBumpLoggingStreak, mockCacheCategory,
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

    it('logs transaction_logged through the shared builder, with the surface and the schema-2 extras', () => {
        afterExpenseLogged('user-1', EXPENSE, 'atlas_affordability');

        // The builder bands the amount and clamps the category (one place for both).
        expect(mockTransactionLogged).toHaveBeenCalledTimes(1);
        expect(mockTransactionLogged).toHaveBeenCalledWith(
            { category: 'Food', amount: 12.5, currency: 'GBP', surface: 'atlas_affordability' },
            { journey_id: undefined, direction: 'expense', currency_iso: 'GBP', persistence: 'server_confirmed' },
        );
        expect(mockTrack).not.toHaveBeenCalledWith('transaction_logged', expect.anything());
    });

    it('carries the journey of an Atlas card or the voice screen', () => {
        const journeyId = '0b6c3a52-1f7e-4c1d-9a4b-2f3e4d5c6b7a';
        afterExpenseLogged('user-1', EXPENSE, 'atlas_proposal', { journeyId });
        expect(mockTransactionLogged.mock.calls[0][1]).toEqual(expect.objectContaining({ journey_id: journeyId }));
    });

    it('a throwing analytics builder never reaches the caller or stops the other steps', () => {
        mockTransactionLogged.mockImplementation(() => { throw new Error('analytics down'); });
        expect(() => afterExpenseLogged('user-1', EXPENSE, 'siri')).not.toThrow();
        expect(mockMarkActivatedOnce).toHaveBeenCalledWith('transaction_logged');
        expect(mockMaybeSweepRoundup).toHaveBeenCalledWith('user-1', 12.5, 'Food');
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
        expect(mockTransactionLogged).toHaveBeenCalledWith(
            { category: 'Other', amount: 3, currency: null, surface: 'atlas_proposal' },
            undefined,
        );
    });
});

describe('afterVoiceExpenseLogged (the Siri / dictation path)', () => {
    it('runs the shared side effects under the voice surface name, plus its own event', () => {
        afterVoiceExpenseLogged('user-1', EXPENSE, 'dictation');

        expect(mockBumpLoggingStreak).toHaveBeenCalledWith('user-1');
        expect(mockCancelDailyCheckInReminder).toHaveBeenCalled();
        expect(mockTransactionLogged).toHaveBeenCalledWith(
            expect.objectContaining({ surface: 'dictation' }),
            expect.objectContaining({ direction: 'expense', persistence: 'server_confirmed' }),
        );
        expect(mockTrack).toHaveBeenCalledWith('voice_expense_logged', {
            source: 'dictation', category: 'Food', amount_band: '10-50',
        });
    });

    it('adds the journey to voice_expense_logged when there is one', () => {
        const journeyId = '0b6c3a52-1f7e-4c1d-9a4b-2f3e4d5c6b7a';
        afterVoiceExpenseLogged('user-1', EXPENSE, 'siri', { journeyId });
        expect(mockTrack).toHaveBeenCalledWith('voice_expense_logged', {
            source: 'siri', category: 'Food', amount_band: '10-50', journey_id: journeyId,
        });
        expect(mockTransactionLogged.mock.calls[0][1]).toEqual(expect.objectContaining({ journey_id: journeyId }));
    });
});
