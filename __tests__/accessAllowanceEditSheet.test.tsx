// Europe/London: the analytics event lib/transactionEdit sends buckets the row's date by local day.
process.env.TZ = 'Europe/London';

/**
 * __tests__/accessAllowanceEditSheet.test.tsx
 *
 * The edit sheet (components/EditTransactionSheet.tsx) with the REAL lib/transactionEdit against a fake server that plays
 * the free-allowance guard (DECISIONS D26): a free-allowance expense cannot be turned into money in while the free Pro
 * has ended, and the refusal is PT402 access_required with the ordinary hint.
 *
 *   - a save the server refuses shows ONE plain sentence ("This expense was added with your free weekly allowance, …"),
 *     never "Something went wrong", leaves the stored row exactly as it was, and does not close the sheet or claim a change;
 *   - an ordinary edit of the same row still saves and closes;
 *   - any other failure keeps the generic message (it is not read as an access refusal);
 *   - the sentence is spoken in the person's language.
 *
 * The sheet itself keeps an expense an outflow, so it cannot flip a stored expense by itself. To put a sign flip through the
 * real save path the prop is given a positive amount for a row the server holds as a free-allowance expense (a stale row);
 * the lib then reads the stored row, sees the sign change and sends `type`, which is what the guard refuses.
 */
import React from 'react';
import { Alert } from 'react-native';
import { act, fireEvent, render } from '@testing-library/react-native';

jest.mock('lucide-react-native', () => new Proxy({}, { get: (_t, name) => (name === '__esModule' ? true : () => null) }));
jest.mock('@react-native-community/datetimepicker', () => () => null);
jest.mock('expo-haptics', () => ({ notificationAsync: jest.fn().mockResolvedValue(undefined), NotificationFeedbackType: { Success: 'success' } }));
jest.mock('../components/ui/ActionButtons', () => ({ DeleteButton: () => null }));
jest.mock('../components/Pressable', () => ({ Pressable: jest.requireActual('react-native').Pressable }));
jest.mock('../components/Text', () => ({ Text: jest.requireActual('react-native').Text }));
jest.mock('../components/TextInput', () => ({ TextInput: jest.requireActual('react-native').TextInput }));
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1' } }) }));
jest.mock('../lib/walletName', () => ({ getWalletDisplayName: () => 'Wallet', useWalletDisplayName: () => null }));
jest.mock('../lib/accountOptions', () => ({
    ...jest.requireActual('../lib/accountOptions'),
    fetchBankAccountOptions: async () => [],
}));
jest.mock('../lib/analytics', () => ({ track: jest.fn() }));

const mockUpdates: Record<string, unknown>[] = [];
const mockRpcs: string[] = [];
let mockRow: Record<string, unknown> = {};
let mockServerError: { code: string; message: string } | null = null;

/** The guard in the migration, for a row that took a free slot. */
function mockServerUpdate(patch: Record<string, unknown>): { error: unknown } {
    mockUpdates.push(patch);
    if (mockServerError) return { error: mockServerError };
    const type = 'type' in patch ? patch.type : mockRow.type;
    const amount = 'amount' in patch ? patch.amount : mockRow.amount;
    if (type !== 'expense' || !(Number(amount) < 0)) {
        return { error: { code: 'PT402', message: 'access_required', details: null, hint: null } };
    }
    mockRow = { ...mockRow, ...patch };
    return { error: null };
}

jest.mock('../lib/supabase', () => {
    const chain = (result: () => unknown) => {
        const c: any = {
            eq: () => c,
            single: async () => result(),
            maybeSingle: async () => result(),
            then: (res: (v: unknown) => unknown) => res(result()),
        };
        return c;
    };
    return {
        supabase: {
            from: () => ({
                select: () => chain(() => ({ data: { ...mockRow }, error: null })),
                update: (patch: Record<string, unknown>) => {
                    let outcome: { error: unknown } | null = null;
                    return chain(() => (outcome ??= mockServerUpdate(patch)));
                },
            }),
            rpc: async (name: string) => {
                mockRpcs.push(name);
                return { error: null };
            },
        },
    };
});

import { EditTransactionSheet } from '../components/EditTransactionSheet';
import { ACCESS_PILOT_TRANSLATIONS } from '../constants/i18n/accessPilotStrings';
import { setActiveTranslationLanguage } from '../lib/i18n/translationStore';

const SENTENCE = "This expense was added with your free weekly allowance, so it can't be changed into money in while your free Pro has ended.";
const GENERIC = 'Something went wrong updating this transaction. Please try again.';
const STORED = { amount: -5, bank_account_id: null, type: 'expense', source: 'manual', created_at: null, merchant: 'Greggs', category: 'Food' };
const expense = { id: 't1', amount: -5, description: 'Greggs', category: 'Food', created_at: null };

let alertSpy: jest.SpyInstance;
const onChanged = jest.fn();
const onClose = jest.fn();

beforeEach(() => {
    mockUpdates.length = 0;
    mockRpcs.length = 0;
    mockRow = { ...STORED };
    mockServerError = null;
    onChanged.mockClear();
    onClose.mockClear();
    alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
});
afterEach(() => {
    alertSpy.mockRestore();
    setActiveTranslationLanguage('en');
});

const renderSheet = (transaction = expense) =>
    render(<EditTransactionSheet visible transaction={transaction} onClose={onClose} onChanged={onChanged} />);
const save = async (screen: ReturnType<typeof renderSheet>) => {
    await act(async () => { fireEvent.press(screen.getByText('Save changes')); });
};

describe('a save the server refuses because the expense took a free weekly slot', () => {
    // A stale prop: the sheet shows an income amount for a row the server holds as a free-allowance expense, so the save
    // sends a sign flip (amount +5, type income) through the real lib/transactionEdit.
    const stale = { ...expense, amount: 5 };

    it('says why in one plain sentence, never "something went wrong"', async () => {
        const screen = renderSheet(stale);
        await save(screen);

        expect(alertSpy).toHaveBeenCalledTimes(1);
        expect(alertSpy).toHaveBeenCalledWith('Could not save', SENTENCE);
        expect(JSON.stringify(alertSpy.mock.calls)).not.toContain('Something went wrong');
    });

    it('leaves the stored row exactly as it was and does not close the sheet or claim a change', async () => {
        const screen = renderSheet(stale);
        await save(screen);

        expect(mockUpdates).toHaveLength(1);
        expect(mockUpdates[0]).toEqual(expect.objectContaining({ amount: 5, type: 'income' }));
        expect(mockRow).toEqual(STORED);
        expect(mockRpcs).toEqual([]);
        expect(onChanged).not.toHaveBeenCalled();
        expect(onClose).not.toHaveBeenCalled();
    });

    it('is not left busy: saving again tries again and gets the same sentence, with nothing stored', async () => {
        const screen = renderSheet(stale);
        await save(screen);
        expect(alertSpy).toHaveBeenCalledTimes(1);

        await save(screen);
        expect(alertSpy).toHaveBeenCalledTimes(2);
        expect(alertSpy).toHaveBeenLastCalledWith('Could not save', SENTENCE);
        expect(mockRow).toEqual(STORED);
    });

    it.each(Object.entries(ACCESS_PILOT_TRANSLATIONS))('%s: the sentence is in the person\'s language', async (lang, dict) => {
        setActiveTranslationLanguage(lang as Parameters<typeof setActiveTranslationLanguage>[0]);
        const screen = renderSheet(stale);
        await save(screen);

        expect(dict?.[SENTENCE]).toBeTruthy();
        expect(alertSpy).toHaveBeenCalledWith('Could not save', dict?.[SENTENCE]);
        expect(alertSpy.mock.calls[0][1]).not.toBe(SENTENCE);
    });
});

describe('ordinary edits are not blocked', () => {
    it('another negative amount and a new name save, close the sheet and move the wallet', async () => {
        const screen = renderSheet();
        fireEvent.changeText(screen.getByLabelText('Transaction amount'), '7');
        fireEvent.changeText(screen.getByLabelText('Merchant name'), 'Greggs Bakery');
        await save(screen);

        expect(alertSpy).not.toHaveBeenCalled();
        expect(mockRow).toEqual(expect.objectContaining({ amount: -7, merchant: 'Greggs Bakery', type: 'expense', source: 'manual' }));
        expect(mockRpcs).toEqual(['adjust_wallet_balance']);
        expect(onChanged).toHaveBeenCalledTimes(1);
        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('a failure that is not an access refusal keeps the generic message', async () => {
        mockServerError = { code: '42501', message: 'permission denied for table transactions' };
        const screen = renderSheet();
        fireEvent.changeText(screen.getByLabelText('Transaction amount'), '7');
        await save(screen);

        expect(alertSpy).toHaveBeenCalledTimes(1);
        expect(alertSpy).toHaveBeenCalledWith('Could not save', GENERIC);
        expect(onChanged).not.toHaveBeenCalled();
        expect(mockRow).toEqual(STORED);
    });
});
