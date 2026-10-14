/**
 * __tests__/bankImportBatchUpload.test.tsx
 *
 * The unified Add statement batch on Money Scan, real render: files and photos
 * share one list, ONE account question and one request.
 */
import React from 'react';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as DocumentPicker from 'expo-document-picker';

/* ------------------------------------------------------------------ fakes */

jest.mock('@gorhom/bottom-sheet', () => {
    const R = require('react');
    const { View } = require('react-native');
    const BottomSheet = R.forwardRef(({ children }: { children?: React.ReactNode }, ref: React.Ref<unknown>) => {
        R.useImperativeHandle(ref, () => ({ expand: () => undefined, close: () => undefined }));
        return R.createElement(View, null, children);
    });
    const Passthrough = ({ children }: { children?: React.ReactNode }) => R.createElement(View, null, children);
    return {
        __esModule: true,
        default: BottomSheet,
        BottomSheetModalProvider: Passthrough,
        BottomSheetScrollView: Passthrough,
    };
});
jest.mock('lottie-react-native', () => () => null);
// The score components reach RevenueCat through ProBadge/ProStatusContext, which cannot load under jest.
jest.mock('../components/ProBadge', () => ({ ProBadge: () => null }));
jest.mock('../context/ProStatusContext', () => ({
    useProStatus: () => ({ viewerIsPro: true, proStatusLoading: false, openPaywall: jest.fn() }),
}));
jest.mock('expo-linear-gradient', () => ({ LinearGradient: 'LinearGradient' }));
jest.mock('../components/ui/ActionButtons', () => ({ DeleteButton: () => null }));
jest.mock('expo-document-picker', () => ({ getDocumentAsync: jest.fn() }));
jest.mock('expo-file-system/legacy', () => ({ readAsStringAsync: jest.fn(), EncodingType: { Base64: 'base64' } }));

const mockUser = { id: 'u-real', is_anonymous: false };
// A token refresh re-issues the user OBJECT (same id); a test swaps it to do the same.
const mockAuth: { user: { id: string; is_anonymous: boolean } } = { user: mockUser };
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: mockAuth.user }) }));
jest.mock('../context/CurrencyContext', () => ({
    useCurrency: () => ({ currencySymbol: '£', currencyCode: 'GBP', loading: false }),
}));
jest.mock('../lib/subscription', () => ({ getSubscriptionStatus: jest.fn(async () => ({ isPro: true })) }));
jest.mock('../lib/subscriptionEvents', () => ({ notifySubscriptionsChanged: jest.fn() }));
jest.mock('../lib/subscriptionNotifications', () => ({ scheduleAllSubscriptionReminders: jest.fn(async () => undefined) }));
jest.mock('../lib/reviewPrompt', () => ({ maybeRequestReview: jest.fn() }));
jest.mock('../lib/offlineEvents', () => ({ emitDashboardInvalidate: jest.fn() }));
jest.mock('../lib/walletName', () => ({
    getWalletDisplayName: (name: string | null | undefined) => name || 'Main account',
    useWalletDisplayName: () => null,
}));
jest.mock('../lib/freeTries', () => ({
    useFreeTries: () => ({ tries: null, loading: false, refresh: async () => null, markSpent: () => undefined }),
}));
jest.mock('../components/ProUpsellSheet', () => ({
    useProUpsellSheet: () => ({ open: jest.fn(), close: jest.fn(), visible: false, element: null }),
}));
jest.mock('../components/ProPaywallModal', () => ({ ProPaywallModal: () => null }));
// One tappable stand-in: shows the selected id and picks 'bank-1' on press.
const mockPickerRenders: unknown[] = [];
jest.mock('../components/StatementAccountPicker', () => ({
    StatementAccountPicker: (props: { selectedAccountId: string | null; onSelect: (id: string) => void }) => {
        const R = require('react');
        const { Pressable, Text } = require('react-native');
        mockPickerRenders.push(props);
        return R.createElement(
            Pressable,
            { testID: 'account-picker', onPress: () => props.onSelect('bank-1') },
            R.createElement(Text, null, `picked:${props.selectedAccountId ?? 'none'}`),
        );
    },
}));
jest.mock('../components/BankNameSheet', () => ({ BankNameSheet: () => null }));
jest.mock('../lib/analytics', () => ({ track: jest.fn(), Analytics: { webAudit: jest.fn(), proGateViewed: jest.fn() } }));

const mockPick = jest.fn();
jest.mock('../lib/scanTransactions', () => ({
    MAX_SCAN_SCREENSHOTS: 6,
    pickTransactionScreenshots: (...args: unknown[]) => mockPick(...args),
    deletePickerCacheCopies: jest.fn(async () => undefined),
}));

const mockInvoke = jest.fn();
jest.mock('../lib/functionAuth', () => ({ invokeAuthedFunction: (...args: unknown[]) => mockInvoke(...args) }));

// The screen's own reads (bank_accounts, subscriptions) answer empty; the profile
// read is the one await inside the shared processing, so it is the one a test can hold.
const mockProfile = jest.fn();
jest.mock('../lib/supabase', () => {
    const builder = (table: string) => {
        const chain: Record<string, unknown> = {};
        const self = () => chain;
        for (const method of ['select', 'eq', 'order', 'in', 'gte', 'lte', 'update', 'upsert', 'insert', 'delete', 'limit']) chain[method] = self;
        chain.single = () => (table === 'profiles' ? mockProfile() : Promise.resolve({ data: null, error: null }));
        chain.then = (resolve: (value: unknown) => void) => resolve({ data: [], error: null });
        return chain;
    };
    return {
        supabase: {
            from: (table: string) => builder(table),
            rpc: jest.fn(async () => ({ data: null, error: null })),
            auth: { getSession: jest.fn(async () => ({ data: { session: { user: { id: 'u-real', is_anonymous: false } } } })) },
        },
    };
});

import { Alert } from 'react-native';
import { BankImportScreen } from '../components/BankImportScreen';

const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });
const CSV = 'date,description,amount\n2026-01-01,Tesco,-12.50\n2026-01-02,Salary,1500.00\n';

const csvAsset = (name: string) => ({ canceled: false, assets: [{ name, uri: `file:///${name}`, size: 2048 }] });

async function mountScreen() {
    const ui = render(<BankImportScreen />);
    await waitFor(() => expect(ui.queryByText('Add statement')).toBeTruthy());
    await flush();
    return ui;
}

async function addFile(ui: ReturnType<typeof render>, name: string) {
    (DocumentPicker.getDocumentAsync as jest.Mock).mockResolvedValueOnce(csvAsset(name));
    fireEvent.press(ui.queryByTestId('statement-add') ?? ui.getByTestId('statement-add-more'));
    fireEvent.press(ui.getByTestId('statement-source-file'));
    await waitFor(() => expect(ui.queryByText(name)).toBeTruthy());
}

async function addPhoto(ui: ReturnType<typeof render>, uri = 'file:///shot.png') {
    mockPick.mockResolvedValueOnce([{ uri, base64: 'AAAA', mimeType: 'image/png' }]);
    fireEvent.press(ui.queryByTestId('statement-add') ?? ui.getByTestId('statement-add-more'));
    fireEvent.press(ui.getByTestId('statement-source-photos'));
    await waitFor(() => expect(ui.queryByText('1 photo') ?? ui.queryByText(/photos$/)).toBeTruthy());
}

beforeEach(async () => {
    jest.clearAllMocks();
    mockPickerRenders.length = 0;
    mockAuth.user = mockUser;
    await AsyncStorage.clear();
    mockProfile.mockImplementation(async () => ({ data: { monthly_income: 2400 }, error: null }));
    jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    (global as unknown as { fetch: unknown }).fetch = jest.fn(async () => ({ text: async () => CSV }));
});

describe('one batch for files and photos', () => {
    it('asks the account question once for a file and a photo together', async () => {
        const ui = await mountScreen();
        // Nothing staged: no account question yet.
        expect(ui.queryByTestId('account-picker')).toBeNull();

        await addFile(ui, 'Aug.csv');
        await addPhoto(ui);

        expect(ui.getAllByTestId('account-picker')).toHaveLength(1);
        expect(ui.getByText('picked:none')).toBeTruthy();
        expect(ui.getAllByText('Read my statement')).toHaveLength(1);
    });

    it('one pick covers the whole batch, and later files inherit it', async () => {
        const ui = await mountScreen();
        await addFile(ui, 'Aug.csv');
        await addPhoto(ui);
        fireEvent.press(ui.getByTestId('account-picker'));
        expect(ui.getByText('picked:bank-1')).toBeTruthy();

        await addFile(ui, 'Sep.csv');
        expect(ui.getAllByTestId('account-picker')).toHaveLength(1);
        expect(ui.getByText('picked:bank-1')).toBeTruthy();
    });

    it('a photos-only batch carries its pick too', async () => {
        const ui = await mountScreen();
        await addPhoto(ui);
        fireEvent.press(ui.getByTestId('account-picker'));
        expect(ui.getByText('picked:bank-1')).toBeTruthy();
    });

    it('emptying the batch ends it: the next batch starts with no account', async () => {
        const ui = await mountScreen();
        await addPhoto(ui);
        fireEvent.press(ui.getByTestId('account-picker'));
        expect(ui.getByText('picked:bank-1')).toBeTruthy();

        fireEvent.press(ui.getByLabelText('Remove screenshot'));
        await waitFor(() => expect(ui.queryByTestId('account-picker')).toBeNull());
        expect(ui.getByText('Add statement')).toBeTruthy();

        await addPhoto(ui, 'file:///again.png');
        expect(ui.getByText('picked:none')).toBeTruthy();
    });

    it('reads a file and a photo in ONE request', async () => {
        mockInvoke.mockReturnValue(new Promise(() => undefined));
        const ui = await mountScreen();
        await addFile(ui, 'Aug.csv');
        await addPhoto(ui);
        fireEvent.press(ui.getByText('Read my statement'));

        await waitFor(() => expect(mockInvoke).toHaveBeenCalledTimes(1));
        const [fn, opts] = mockInvoke.mock.calls[0];
        expect(fn).toBe('analyze-bank-statement');
        expect(opts.body.file_texts).toHaveLength(1);
        expect(opts.body.file_pdfs).toHaveLength(0);
        expect(opts.body.file_images).toEqual([{ data: 'AAAA', mimeType: 'image/png' }]);
    });

    it('offers no more files once three are staged, but still offers photos', async () => {
        const ui = await mountScreen();
        await addFile(ui, 'a.csv');
        await addFile(ui, 'b.csv');
        await addFile(ui, 'c.csv');
        fireEvent.press(ui.getByTestId('statement-add-more'));
        expect(ui.queryByTestId('statement-source-file')).toBeNull();
        expect(ui.getByTestId('statement-source-photos')).toBeTruthy();
    });
});

describe('"Just adding transactions? Scan transactions" (2026-10-14)', () => {
    async function mountWithSwitch(onScanTransactions: () => void) {
        const ui = render(<BankImportScreen onScanTransactions={onScanTransactions} />);
        await waitFor(() => expect(ui.queryByText('Add statement')).toBeTruthy());
        await flush();
        return ui;
    }

    it('names the outcome before anything is uploaded', async () => {
        const ui = await mountScreen();
        expect(ui.getByText('Analyse a statement')).toBeTruthy();
        expect(ui.getByText(/get a budget and find your bills/)).toBeTruthy();
    });

    it('is absent when the host gives no way to the scanner', async () => {
        const ui = await mountScreen();
        expect(ui.queryByTestId('statement-scan-transactions-instead')).toBeNull();
    });

    it('with nothing added, goes straight to the scanner', async () => {
        const go = jest.fn();
        const ui = await mountWithSwitch(go);
        fireEvent.press(ui.getByTestId('statement-scan-transactions-instead'));
        expect(go).toHaveBeenCalledTimes(1);
        expect(Alert.alert).not.toHaveBeenCalled();
    });

    it('with a file added, asks before leaving; Stay keeps the file, Leave goes', async () => {
        const go = jest.fn();
        const ui = await mountWithSwitch(go);
        await addFile(ui, 'march.csv');
        fireEvent.press(ui.getByTestId('statement-scan-transactions-instead'));
        expect(go).not.toHaveBeenCalled();
        const [title, , buttons] = (Alert.alert as jest.Mock).mock.calls.at(-1) as [string, string, { text: string; onPress?: () => void }[]];
        expect(title).toBe('Leave this statement?');
        expect(buttons.map((b) => b.text)).toEqual(['Stay here', 'Leave']);
        buttons[0].onPress?.();
        expect(go).not.toHaveBeenCalled();
        expect(ui.getByText('march.csv')).toBeTruthy();
        buttons[1].onPress?.();
        expect(go).toHaveBeenCalledTimes(1);
    });
});
