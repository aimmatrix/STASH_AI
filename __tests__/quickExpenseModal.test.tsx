import fs from 'fs';
import path from 'path';
import React from 'react';
import { TextInput as RNTextInput } from 'react-native';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QuickExpenseModal } from '../components/QuickExpenseModal';
import { Analytics } from '../lib/analytics';
import { fetchRecentMerchants, rememberRecentMerchant } from '../lib/recentMerchants';
import { rememberWalletCurrency } from '../lib/walletCurrency';
import { setQuickExpensePrefill, takeQuickExpensePrefill } from '../lib/quickExpensePrefill';

const mockPush = jest.fn();

// jest.mock calls are hoisted above the imports by babel-jest.
jest.mock('react-native-get-random-values', () => ({}));
jest.mock('uuid', () => ({ v4: () => 'op-1' }));
jest.mock('expo-haptics', () => ({
    selectionAsync: jest.fn(() => Promise.resolve()),
    notificationAsync: jest.fn(() => Promise.resolve()),
    NotificationFeedbackType: { Success: 'success' },
}));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock('../components/Pressable', () => ({ Pressable: jest.requireActual('react-native').Pressable }));
jest.mock('../components/Text', () => ({ Text: jest.requireActual('react-native').Text }));
jest.mock('../components/TextInput', () => ({ TextInput: jest.requireActual('react-native').TextInput }));
jest.mock('../components/FeatureNudgeCard', () => ({ FeatureNudgeCard: () => null }));
jest.mock('../components/animations/ReceiptScanBeam', () => ({ ReceiptScanBeam: () => null }));
jest.mock('../hooks/useReceiptExpense', () => {
    const receipt = { status: 'idle', runId: 0, run: jest.fn(), reset: jest.fn() };
    return { useReceiptExpense: () => receipt };
});
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1', created_at: '2026-01-01T00:00:00Z' } }) }));
jest.mock('../context/CurrencyContext', () => ({ useCurrency: () => ({ currencySymbol: '£' }) }));
let mockIsOnline = true;
jest.mock('../context/NetworkContext', () => ({ useNetwork: () => ({ isOnline: mockIsOnline, refreshPendingCount: jest.fn() }) }));
jest.mock('../hooks/useFeatureNudge', () => ({ useFeatureNudge: () => ({ visible: false, markActed: jest.fn(), dismiss: jest.fn() }) }));
jest.mock('../lib/accountOptions', () => ({ fetchBankAccountOptions: jest.fn(async () => []), accountDisplayLabel: (a: { name: string }) => a.name }));
jest.mock('../lib/featureNudges', () => ({ NUDGE_KEYS: { scanScreenshots: 'scan' } }));
jest.mock('../lib/supabase', () => ({ supabase: {} }));
jest.mock('../lib/notificationService', () => ({ cancelDailyCheckInReminder: jest.fn(async () => {}) }));
jest.mock('../lib/offlineQueue', () => ({ enqueue: jest.fn(async () => {}) }));
jest.mock('../lib/solonTrigger', () => ({ evaluateTransactionForSolon: jest.fn(async () => {}) }));
jest.mock('../lib/cache/persistentCache', () => ({ invalidate: jest.fn(async () => {}), buildKey: (...p: string[]) => p.join(':') }));
jest.mock('../lib/analytics', () => ({
    Analytics: {
        transactionLogged: jest.fn(),
        quickExpenseRecentChipTapped: jest.fn(),
        quickExpenseCategorySuggested: jest.fn(),
        logSheetScanTapped: jest.fn(),
    },
    markActivatedOnce: jest.fn(async () => {}),
}));
jest.mock('../lib/loggingStreak', () => ({ bumpLoggingStreak: jest.fn(async () => {}) }));
jest.mock('../lib/referral', () => ({ claimReferrerRewardOnce: jest.fn(async () => {}) }));
jest.mock('../lib/roundupSweep', () => ({ maybeSweepRoundup: jest.fn(async () => {}) }));
jest.mock('../lib/singleFlight', () => ({ useSingleFlight: () => (fn: () => unknown) => fn() }));
jest.mock('../lib/txnIdempotency', () => ({ isDuplicateTxnInsertError: () => false, txnExternalIdForLocalId: (id: string) => `ext-${id}` }));
jest.mock('../lib/walletName', () => ({ getWalletDisplayName: () => 'Wallet', useWalletDisplayName: () => null }));
jest.mock('../lib/merchantCategoryCache', () => ({ getCachedCategory: jest.fn(async () => null), cacheCategory: jest.fn(async () => {}) }));
jest.mock('../lib/recentMerchants', () => {
    const actual = jest.requireActual('../lib/recentMerchants');
    return {
        ...actual,
        fetchRecentMerchants: jest.fn(async () => []),
        rememberRecentMerchant: jest.fn(() => []),
    };
});

const RECENTS = [
    { merchant: 'Costa Coffee', category: 'Food', amount: 2.9 },
    { merchant: 'Boots', category: 'Health', amount: 6.5 },
];

const inputs = () => screen.UNSAFE_getAllByType(RNTextInput);
const amountInput = () => inputs().find((i) => i.props.keyboardType === 'decimal-pad')!;
const nameInput = () => inputs().find((i) => i.props.keyboardType !== 'decimal-pad')!;

/** Let the 250 ms suggestion debounce + its promise settle. */
const settleSuggestion = async () => {
    await act(async () => {
        jest.advanceTimersByTime(300);
        await Promise.resolve();
    });
};

beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    mockIsOnline = true;
    setQuickExpensePrefill(null);
    (fetchRecentMerchants as jest.Mock).mockResolvedValue(RECENTS);
});

afterEach(() => {
    jest.useRealTimers();
});

async function open() {
    render(<QuickExpenseModal visible onClose={jest.fn()} />);
    await screen.findByText('Costa Coffee');
}
const openCategories = () => fireEvent.press(screen.getByLabelText('Change category'));

describe('QuickExpenseModal', () => {
    it('opens on the amount, with the scan card closing the overlay before opening the scanner', async () => {
        const onClose = jest.fn();
        render(<QuickExpenseModal visible onClose={onClose} />);
        await act(async () => {});
        expect(amountInput()).toBeTruthy();
        fireEvent.press(screen.getByRole('button', { name: 'Scan bank app' }));
        expect(onClose).toHaveBeenCalledTimes(1);
        expect(mockPush).toHaveBeenCalledWith('/scan-expenses');
    });

    it('offers receipt scanning next to the bank-app card', async () => {
        await open();
        fireEvent.press(screen.getByRole('button', { name: 'Scan receipt' }));
        const { useReceiptExpense } = jest.requireMock('../hooks/useReceiptExpense');
        expect(useReceiptExpense().run).toHaveBeenCalledTimes(1);
    });

    it('opens category choices under the row, picks one, and keeps the draft', async () => {
        await open();
        fireEvent.changeText(amountInput(), '12.50');
        fireEvent.changeText(nameInput(), 'Lunch');
        expect(screen.queryByText('Health')).toBeNull();
        openCategories();
        fireEvent.press(screen.getByText('Health'));
        expect(screen.getByText('Health')).toBeTruthy(); // selected value stays visible in the row
        expect(screen.queryByText('Transport')).toBeNull(); // picking closes the choices
        openCategories();
        expect(screen.getByText('Transport')).toBeTruthy();
        expect(amountInput().props.value).toBe('12.50');
        expect(nameInput().props.value).toBe('Lunch');
    });

    it('logs the scan tap before handing off to the scanner', async () => {
        await open();
        fireEvent.press(screen.getByRole('button', { name: 'Scan bank app' }));
        expect(Analytics.logSheetScanTapped).toHaveBeenCalledTimes(1);
    });

    it('hides Pay from until there is more than the wallet to choose from', async () => {
        await open();
        expect(screen.queryByLabelText('Change account')).toBeNull();
    });

    it('enables Save expense only once amount and name are in', async () => {
        await open();
        const save = () => screen.getByRole('button', { name: 'Save expense' });
        expect(save().props.accessibilityState.disabled).toBe(true);
        fireEvent.changeText(amountInput(), '3');
        expect(save().props.accessibilityState.disabled).toBe(true);
        fireEvent.changeText(nameInput(), 'Tea');
        expect(save().props.accessibilityState.disabled).toBe(false);
    });

    // 2026-09-22: the insert never set currency_code, so the column default
    // tagged an NGN wallet's expense GBP and Atlas's spending review dropped it.
    it('tags the saved expense with the wallet currency', async () => {
        const { supabase } = jest.requireMock('../lib/supabase');
        const insert = jest.fn(() => ({ select: () => ({ single: async () => ({ data: { id: 'row-1' }, error: null }) }) }));
        supabase.from = jest.fn(() => ({ insert }));
        supabase.rpc = jest.fn(async () => ({ error: null }));
        rememberWalletCurrency('u1', 'NGN');
        try {
            await open();
            fireEvent.changeText(amountInput(), '1500');
            fireEvent.changeText(nameInput(), 'Shoprite');
            await act(async () => { fireEvent.press(screen.getByRole('button', { name: 'Save expense' })); });
            await act(async () => { jest.advanceTimersByTime(5000); });
            await waitFor(() => expect(insert).toHaveBeenCalledWith(
                expect.objectContaining({ amount: -1500, merchant: 'Shoprite', currency_code: 'NGN' }),
            ));
        } finally {
            delete supabase.from;
            delete supabase.rpc;
            rememberWalletCurrency('someone-else', 'USD');
        }
    });

    it('puts Amount before Name', async () => {
        await open();
        const [first, second] = inputs();
        expect(first.props.keyboardType).toBe('decimal-pad');
        expect(second.props.placeholder).toMatch(/Coffee/);
    });

    it('shows recent chips with their last amount', async () => {
        await open();
        expect(screen.getByText('£2.90')).toBeTruthy();
        expect(screen.getByText('Boots')).toBeTruthy();
    });

    it('a chip fills name, category and (when empty) amount', async () => {
        await open();
        fireEvent.press(screen.getByLabelText('Costa Coffee'));
        expect(nameInput().props.value).toBe('Costa Coffee');
        expect(amountInput().props.value).toBe('2.90');
        expect(Analytics.quickExpenseRecentChipTapped).toHaveBeenCalledWith({ filled_amount: true });
        // Exact match hides its own chip.
        expect(screen.queryByLabelText('Costa Coffee')).toBeNull();
    });

    it('a chip never overwrites an amount the user already typed', async () => {
        await open();
        fireEvent.changeText(amountInput(), '4.10');
        fireEvent.press(screen.getByLabelText('Boots'));
        expect(amountInput().props.value).toBe('4.10');
        expect(nameInput().props.value).toBe('Boots');
        expect(Analytics.quickExpenseRecentChipTapped).toHaveBeenCalledWith({ filled_amount: false });
    });

    it('typing filters the chips', async () => {
        await open();
        fireEvent.changeText(nameInput(), 'boo');
        expect(screen.queryByLabelText('Costa Coffee')).toBeNull();
        expect(screen.getByLabelText('Boots')).toBeTruthy();
    });

    it('auto-suggests a category from the typed name', async () => {
        await open();
        fireEvent.changeText(nameInput(), 'uber');
        await settleSuggestion();
        expect(Analytics.quickExpenseCategorySuggested).toHaveBeenCalledWith({ source: 'rule' });
    });

    it('stops suggesting once the user picks a category themselves', async () => {
        await open();
        openCategories();
        fireEvent.press(screen.getByText('Health'));
        fireEvent.changeText(nameInput(), 'uber');
        await settleSuggestion();
        expect(Analytics.quickExpenseCategorySuggested).not.toHaveBeenCalled();
    });

    it('does not fire a suggestion for very short input', async () => {
        await open();
        fireEvent.changeText(nameInput(), 'ub');
        await settleSuggestion();
        await waitFor(() => expect(Analytics.quickExpenseCategorySuggested).not.toHaveBeenCalled());
    });

    // "Glo" (a Nigerian network) → Bills, then the name grows into a food
    // place the rules don't know: the Bills guess must not stick.
    it('drops a stale suggestion when the name stops pointing anywhere', async () => {
        await open();
        fireEvent.changeText(nameInput(), 'Glo');
        await settleSuggestion();
        expect(screen.getByText('Bills')).toBeTruthy();

        fireEvent.changeText(nameInput(), "Glory's Kitchen");
        await settleSuggestion();
        expect(screen.queryByText('Bills')).toBeNull();
        expect(screen.getByText('Food')).toBeTruthy();
    });

    it('a Save before the suggestion settles files the right category, not the stale one', async () => {
        await open();
        fireEvent.changeText(amountInput(), '2500');
        fireEvent.changeText(nameInput(), 'Glo');
        await settleSuggestion();
        expect(screen.getByText('Bills')).toBeTruthy();

        mockIsOnline = false;
        fireEvent.changeText(nameInput(), 'Uber');
        // No settle: Save lands inside the 250 ms debounce.
        await act(async () => {
            fireEvent.press(screen.getByRole('button', { name: 'Save expense offline' }));
            await Promise.resolve();
            jest.advanceTimersByTime(2000);
        });
        await waitFor(() => expect(rememberRecentMerchant).toHaveBeenCalled());
        expect(rememberRecentMerchant).toHaveBeenCalledWith('u1', 'Uber', 'Transport', 2500);
        expect(Analytics.transactionLogged).toHaveBeenCalledWith(
            expect.objectContaining({ category: 'Transport', surface: 'quick_expense' }),
        );
    });

    it('a category the user picked still wins at Save', async () => {
        await open();
        mockIsOnline = false;
        fireEvent.changeText(amountInput(), '4');
        openCategories();
        fireEvent.press(screen.getByText('Health'));
        fireEvent.changeText(nameInput(), 'Uber');
        await act(async () => {
            fireEvent.press(screen.getByRole('button', { name: 'Save expense offline' }));
            await Promise.resolve();
            jest.advanceTimersByTime(2000);
        });
        await waitFor(() => expect(rememberRecentMerchant).toHaveBeenCalled());
        expect(rememberRecentMerchant).toHaveBeenCalledWith('u1', 'Uber', 'Health', 4);
    });
});

/**
 * The AI Whisper's "Log a spend" button leaves a one-shot prefill
 * (lib/quickExpensePrefill.ts) and opens this sheet, which takes it on open.
 */
describe('QuickExpenseModal prefill', () => {
    // A prefilled name filters the recent chips, so open() can't wait on one.
    const openPrefilled = async () => {
        render(<QuickExpenseModal visible onClose={jest.fn()} />);
        await act(async () => {});
    };

    it('fills amount, name and category, and the name never re-guesses the category', async () => {
        setQuickExpensePrefill({ amount: 3500, description: 'Suya', category: 'Transport' });
        await openPrefilled();
        expect(amountInput().props.value).toBe('3500');
        expect(nameInput().props.value).toBe('Suya');
        await settleSuggestion();
        // "Suya" alone would suggest Food; the prefilled choice stands.
        expect(screen.getByText('Transport')).toBeTruthy();
        expect(Analytics.quickExpenseCategorySuggested).not.toHaveBeenCalled();
    });

    it('without a category, the name suggests one as usual', async () => {
        setQuickExpensePrefill({ amount: 12.5, description: 'Uber' });
        await openPrefilled();
        expect(amountInput().props.value).toBe('12.50');
        await settleSuggestion();
        expect(screen.getByText('Transport')).toBeTruthy();
    });

    it('is taken once: it does not leak into a later open', async () => {
        setQuickExpensePrefill({ description: 'Suya' });
        await openPrefilled();
        expect(nameInput().props.value).toBe('Suya');
        expect(takeQuickExpensePrefill()).toBeNull();
    });

    it('ignores values the sheet cannot use', async () => {
        setQuickExpensePrefill({ amount: -5, description: '   ', category: 'Coffee' });
        await open();
        expect(amountInput().props.value).toBe('');
        expect(nameInput().props.value).toBe('');
        expect(screen.getByText('Food')).toBeTruthy();
    });

    it('an ordinary open starts empty', async () => {
        await open();
        expect(amountInput().props.value).toBe('');
        expect(nameInput().props.value).toBe('');
    });
});

/**
 * Presentation. This sheet is mounted at the root for the whole session and
 * opened from OUTSIDE the app — a cold-start `quick_expense` notification tap,
 * a shake, the Siri/widget deep link — i.e. while the launch splash and the
 * Face ID gate can still be up. That is exactly where a transparent native
 * Modal gets orphaned as an invisible window that keeps swallowing taps after
 * its children stop painting, so it has to stay on components/ScreenOverlay.
 */
describe('QuickExpenseModal presentation', () => {
    it('renders nothing while hidden — no overlay left mounted to eat taps', () => {
        const { toJSON } = render(<QuickExpenseModal visible={false} onClose={jest.fn()} />);
        expect(toJSON()).toBeNull();
    });

    it('closes on a backdrop tap', async () => {
        const onClose = jest.fn();
        render(<QuickExpenseModal visible onClose={onClose} />);
        await act(async () => {});
        fireEvent.press(screen.getByTestId('quick-expense-backdrop'));
        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('closes on the X', async () => {
        const onClose = jest.fn();
        render(<QuickExpenseModal visible onClose={onClose} />);
        await act(async () => {});
        fireEvent.press(screen.getByTestId('quick-expense-close'));
        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('is presented through ScreenOverlay, never a transparent native Modal', () => {
        const src = fs.readFileSync(
            path.join(__dirname, '..', 'components', 'QuickExpenseModal.tsx'),
            'utf8',
        );
        expect(src).not.toMatch(/<Modal\b/);
        expect(src).toMatch(/from ['"]\.\/ScreenOverlay['"]/);
        // Raw window insets inside an overlay double-pad the sheet.
        expect(src).not.toMatch(/useSafeAreaInsets/);
        // RN's KeyboardAvoidingView measures itself PARENT-relative; inside an
        // overlay it needs the overlay's own window offset added, which is what
        // OverlayKeyboardAvoidingView does.
        expect(src).not.toMatch(/<KeyboardAvoidingView\b/);
    });
});
jest.mock('../modules/expense-dictation', () => ({ ExpenseDictation: null }));
