/**
 * __tests__/subscriptionEdit.test.ts
 *
 * Two screens now edit the same subscription: the dashboard carousel's full
 * editor and the focused sheet on Bills & Subscriptions. Both write through
 * lib/subscriptionEdit.ts, so this is the contract that keeps them honest.
 *
 * The one that would hurt a real user quietly is the partial patch: the Bills
 * sheet does not render free-trial, BNPL or paying-account fields, so if the
 * shared save wrote every column, opening a subscription there and pressing
 * Save would silently cancel someone's tracked free trial.
 */

jest.mock('expo-haptics', () => ({
    notificationAsync: jest.fn(async () => {}),
    NotificationFeedbackType: { Success: 'success' },
}));

const mockUpdateSpy = jest.fn();
const mockEqSpy = jest.fn((_id: string) => {});
const mockDbError: { value: { message: string } | null } = { value: null };

jest.mock('../lib/supabase', () => ({
    supabase: {
        from: jest.fn(() => ({
            update: (row: Record<string, unknown>) => {
                mockUpdateSpy(row);
                return { eq: (_col: string, id: string) => { mockEqSpy(id); return Promise.resolve({ error: mockDbError.value }); } };
            },
        })),
    },
}));

jest.mock('../lib/subscriptionNotifications', () => ({
    scheduleSubscriptionReminder: jest.fn(async () => {}),
    scheduleFreeTrialEndingReminder: jest.fn(async () => {}),
    cancelSubscriptionReminder: jest.fn(async () => {}),
    cancelFreeTrialEndingReminder: jest.fn(async () => {}),
}));

jest.mock('../lib/subscriptionEvents', () => ({ notifySubscriptionsChanged: jest.fn() }));

const mockNoteReturn = jest.fn();
jest.mock('../lib/access/accessNotes', () => ({ noteReturnAction: (...a: unknown[]) => mockNoteReturn(...a) }));

import {
    removeSubscription,
    saveSubscriptionEdit,
    validateSubscriptionEdit,
    type SubscriptionEditPatch,
} from '../lib/subscriptionEdit';
import { notifySubscriptionsChanged } from '../lib/subscriptionEvents';
import {
    cancelFreeTrialEndingReminder,
    cancelSubscriptionReminder,
    scheduleFreeTrialEndingReminder,
    scheduleSubscriptionReminder,
} from '../lib/subscriptionNotifications';

const NEXT = new Date(2026, 8, 12); // 12 Sep 2026, local

function patch(over: Partial<SubscriptionEditPatch> = {}): SubscriptionEditPatch {
    return { merchant: 'Spotify', amount: 5.99, cycle: 'monthly', nextBillingDate: NEXT, ...over };
}

beforeEach(() => {
    jest.clearAllMocks();
    mockDbError.value = null;
});

describe('validateSubscriptionEdit', () => {
    it('refuses a blank name — the bug that put nameless rows on the screen', () => {
        expect(validateSubscriptionEdit(patch({ merchant: '   ' }))).toMatchObject({ ok: false, reason: 'invalid_name' });
    });

    it('refuses a zero, negative or unparseable amount', () => {
        expect(validateSubscriptionEdit(patch({ amount: 0 }))).toMatchObject({ ok: false, reason: 'invalid_amount' });
        expect(validateSubscriptionEdit(patch({ amount: -1 }))).toMatchObject({ ok: false, reason: 'invalid_amount' });
        expect(validateSubscriptionEdit(patch({ amount: Number.NaN }))).toMatchObject({ ok: false, reason: 'invalid_amount' });
    });

    it('refuses a free trial that already ended', () => {
        const past = new Date(Date.now() - 86_400_000);
        expect(validateSubscriptionEdit(patch({ freeTrial: { isFreeTrial: true, trialEndDate: past } })))
            .toMatchObject({ ok: false, reason: 'invalid_trial_date' });
    });

    it('accepts a valid patch', () => {
        expect(validateSubscriptionEdit(patch())).toEqual({ ok: true });
    });
});

describe('saveSubscriptionEdit', () => {
    it('a saved edit is a bill_reviewed return for the signed-in account, noted after the write', async () => {
        await saveSubscriptionEdit('s1', patch(), { currencySymbol: '£', userId: 'u1' });
        expect(mockNoteReturn).toHaveBeenCalledTimes(1);
        expect(mockNoteReturn).toHaveBeenCalledWith('u1', 'bill_reviewed');
    });

    it('a refused or failed edit is not a meaningful return', async () => {
        await saveSubscriptionEdit('s1', patch({ merchant: ' ' }), { currencySymbol: '£', userId: 'u1' });
        mockDbError.value = { message: 'boom' };
        await saveSubscriptionEdit('s1', patch(), { currencySymbol: '£', userId: 'u1' });
        expect(mockNoteReturn).not.toHaveBeenCalled();
    });

    it('never writes a column the caller did not supply', async () => {
        const result = await saveSubscriptionEdit('s1', patch(), { currencySymbol: '£' });
        expect(result).toEqual({ ok: true });
        const row = mockUpdateSpy.mock.calls[0][0];
        // The Bills sheet shows none of these; writing them would blank a
        // tracked free trial or unlink the paying account.
        expect(row).not.toHaveProperty('is_free_trial');
        expect(row).not.toHaveProperty('trial_end_date');
        expect(row).not.toHaveProperty('source_bank_account_id');
        expect(row).not.toHaveProperty('category');
    });

    it('writes the optional columns when the full editor does supply them', async () => {
        const end = new Date(Date.now() + 7 * 86_400_000);
        await saveSubscriptionEdit('s1', patch({
            category: 'Entertainment',
            freeTrial: { isFreeTrial: true, trialEndDate: end },
            sourceBankAccountId: 'acc-1',
        }), { currencySymbol: '£' });
        const row = mockUpdateSpy.mock.calls[0][0];
        expect(row).toMatchObject({ category: 'Entertainment', is_free_trial: true, source_bank_account_id: 'acc-1' });
        expect(scheduleFreeTrialEndingReminder).toHaveBeenCalled();
    });

    it('keeps name and merchant in lockstep and trims them', async () => {
        await saveSubscriptionEdit('s1', patch({ merchant: '  Netflix  ' }), { currencySymbol: '£' });
        const row = mockUpdateSpy.mock.calls[0][0];
        expect(row.merchant).toBe('Netflix');
        expect(row.name).toBe('Netflix');
    });

    it('keeps the bank label in name when a store-billed row is named', async () => {
        await saveSubscriptionEdit(
            's1',
            patch({ merchant: 'iCloud+', previous: { merchant: 'APPLE.COM/BILL', name: 'APPLE.COM/BILL' } }),
            { currencySymbol: '£' },
        );
        const row = mockUpdateSpy.mock.calls[0][0];
        expect(row.merchant).toBe('iCloud+');
        expect(row.name).toBe('APPLE.COM/BILL');
    });

    it('derives billing_day from the chosen date', async () => {
        await saveSubscriptionEdit('s1', patch(), { currencySymbol: '£' });
        expect(mockUpdateSpy.mock.calls[0][0].billing_day).toBe(12);
    });

    it('re-keys the reminder, which was scheduled against the old amount and date', async () => {
        await saveSubscriptionEdit('s1', patch({ amount: 12.99 }), { currencySymbol: '£', accountLabel: 'Monzo' });
        expect(scheduleSubscriptionReminder).toHaveBeenCalledWith(
            's1', 'Spotify', 12.99, NEXT.toISOString(), '£', 'Monzo',
        );
    });

    it('cancels the trial reminder when the trial is switched off', async () => {
        await saveSubscriptionEdit('s1', patch({ freeTrial: { isFreeTrial: false, trialEndDate: null } }), { currencySymbol: '£' });
        expect(cancelFreeTrialEndingReminder).toHaveBeenCalledWith('s1');
        expect(scheduleFreeTrialEndingReminder).not.toHaveBeenCalled();
    });

    it('leaves the trial reminder alone when the caller omits the field', async () => {
        await saveSubscriptionEdit('s1', patch(), { currencySymbol: '£' });
        expect(cancelFreeTrialEndingReminder).not.toHaveBeenCalled();
        expect(scheduleFreeTrialEndingReminder).not.toHaveBeenCalled();
    });

    it('broadcasts so every other list reloads', async () => {
        await saveSubscriptionEdit('s1', patch(), { currencySymbol: '£' });
        expect(notifySubscriptionsChanged).toHaveBeenCalledTimes(1);
    });

    it('validates before touching the database', async () => {
        const result = await saveSubscriptionEdit('s1', patch({ merchant: '' }), { currencySymbol: '£' });
        expect(result).toMatchObject({ ok: false, reason: 'invalid_name' });
        expect(mockUpdateSpy).not.toHaveBeenCalled();
        expect(notifySubscriptionsChanged).not.toHaveBeenCalled();
    });

    it('reports a failed write instead of claiming success', async () => {
        mockDbError.value = { message: 'permission denied' };
        const result = await saveSubscriptionEdit('s1', patch(), { currencySymbol: '£' });
        expect(result).toMatchObject({ ok: false, reason: 'save_failed', message: 'permission denied' });
        // No reminder re-key and no broadcast off the back of a write that did not land.
        expect(scheduleSubscriptionReminder).not.toHaveBeenCalled();
        expect(notifySubscriptionsChanged).not.toHaveBeenCalled();
    });
});

describe('removeSubscription', () => {
    it('soft-deletes so the billing history that references it survives', async () => {
        const result = await removeSubscription('s1');
        expect(result).toEqual({ ok: true });
        expect(mockUpdateSpy).toHaveBeenCalledWith({ is_active: false });
        expect(mockEqSpy).toHaveBeenCalledWith('s1');
    });

    it('cancels both reminders so a removed subscription cannot ping the user', async () => {
        await removeSubscription('s1');
        expect(cancelSubscriptionReminder).toHaveBeenCalledWith('s1');
        expect(cancelFreeTrialEndingReminder).toHaveBeenCalledWith('s1');
        expect(notifySubscriptionsChanged).toHaveBeenCalledTimes(1);
    });

    it('leaves the reminders in place when the delete fails', async () => {
        mockDbError.value = { message: 'network' };
        const result = await removeSubscription('s1');
        expect(result).toMatchObject({ ok: false, reason: 'save_failed' });
        expect(cancelSubscriptionReminder).not.toHaveBeenCalled();
        expect(notifySubscriptionsChanged).not.toHaveBeenCalled();
    });
});

test('invalid dates are rejected before ISO serialization or a database write', async () => {
    expect(await saveSubscriptionEdit('s1', patch({ nextBillingDate: new Date(NaN) }), { currencySymbol: '£' }))
        .toMatchObject({ ok: false, reason: 'invalid_date' });
    expect(validateSubscriptionEdit(patch({ freeTrial: { isFreeTrial: true, trialEndDate: new Date(NaN) } })))
        .toMatchObject({ ok: false, reason: 'invalid_trial_date' });
    expect(mockUpdateSpy).not.toHaveBeenCalled();
});
