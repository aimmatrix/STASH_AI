/**
 * BankNameSheet — the one-time "Name your main account" sheet.
 *
 * Two things are worth locking down. First the sheet's own contract: hidden
 * means nothing rendered, a chip or free text picks the name, saving writes it
 * once and closes, and both dismiss paths close WITHOUT writing anything.
 *
 * Second, and the reason this suite exists at all: the sheet now presents
 * through components/ScreenOverlay, which is absolute against its PARENT. That
 * forced it out of the two hosts that used to render it nested — and one of
 * them, the bank-import screen, renders a picker PER UPLOADED FILE. With one
 * lifted sheet serving many pickers, a save landing on the wrong file is the
 * new failure mode, so it is exercised end to end below with the real picker
 * and the real sheet.
 *
 * Nothing here touches the fade: it is timing-driven and would flake.
 */
import fs from 'fs';
import path from 'path';
import React, { useState } from 'react';
import { fireEvent, render, waitFor } from '@testing-library/react-native';

const mockSaveName = jest.fn();

jest.mock('../lib/i18n/translationStore', () => ({
    getActiveTranslationLanguage: () => 'en',
    subscribeActiveLanguage: () => () => undefined,
    translateUiString: (value: string) => value,
}));
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'user-1' } }) }));
jest.mock('../lib/walletName', () => ({
    ...jest.requireActual('../lib/walletName'),
    useWalletDisplayName: () => null,
    saveWalletName: (...args: unknown[]) => mockSaveName(...args),
}));
jest.mock('../lib/supabase', () => ({ supabase: { rpc: jest.fn(), from: jest.fn() } }));
jest.mock('../components/Text', () => ({ Text: jest.requireActual('react-native').Text }));
jest.mock('../components/TextInput', () => ({ TextInput: jest.requireActual('react-native').TextInput }));
jest.mock('../components/Pressable', () => ({ Pressable: jest.requireActual('react-native').Pressable }));
jest.mock('expo-haptics', () => ({
    notificationAsync: jest.fn(() => Promise.resolve()),
    NotificationFeedbackType: { Success: 'success' },
}));

// The overlay has its own suite; here it only has to honour `visible` and give
// the keyboard avoider a pass-through, so the sheet's behaviour is what's under
// test rather than the frame plumbing.
jest.mock('../components/ScreenOverlay', () => {
    const { View } = require('react-native');
    return {
        ScreenOverlay: ({ visible, children }: { visible: boolean; children: React.ReactNode }) =>
            visible ? <>{children}</> : null,
        OverlayKeyboardAvoidingView: View,
        useScreenOverlaySafeInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
    };
});

import { BankNameSheet } from '../components/BankNameSheet';
import { StatementAccountPicker } from '../components/StatementAccountPicker';
import { MAIN_ACCOUNT_ID } from '../lib/statementAccountSelection';

const TITLE = 'Name your main account';

function renderSheet(overrides: Partial<React.ComponentProps<typeof BankNameSheet>> = {}) {
    const props = {
        visible: true,
        onClose: jest.fn(),
        onSaved: jest.fn(),
        ...overrides,
    };
    return { ...render(<BankNameSheet {...props} />), props };
}

beforeEach(() => {
    jest.clearAllMocks();
    mockSaveName.mockResolvedValue({ name: 'Monzo', savedToProfile: true });
});

describe('BankNameSheet', () => {
    it('renders nothing while hidden', () => {
        const { queryByText, queryByTestId } = renderSheet({ visible: false });
        expect(queryByText(TITLE)).toBeNull();
        expect(queryByTestId('bank-name-save')).toBeNull();
    });

    it('saves the chip the user picked, then closes', async () => {
        const { getByLabelText, getByTestId, props } = renderSheet();
        fireEvent.press(getByLabelText('Barclays'));
        fireEvent.press(getByTestId('bank-name-save'));
        await waitFor(() => expect(props.onSaved).toHaveBeenCalledWith('Monzo'));
        expect(mockSaveName).toHaveBeenCalledWith('user-1', 'Barclays');
        expect(props.onClose).toHaveBeenCalledTimes(1);
    });

    it('lets free text beat a chip that was tapped first', async () => {
        const { getByLabelText, getByPlaceholderText, getByTestId } = renderSheet();
        fireEvent.press(getByLabelText('Monzo'));
        fireEvent.changeText(getByPlaceholderText('Somewhere else…'), 'Halifax');
        fireEvent.press(getByTestId('bank-name-save'));
        await waitFor(() => expect(mockSaveName).toHaveBeenCalledWith('user-1', 'Halifax'));
    });

    it('will not save with nothing chosen', () => {
        const { getByTestId, props } = renderSheet();
        fireEvent.press(getByTestId('bank-name-save'));
        expect(mockSaveName).not.toHaveBeenCalled();
        expect(props.onSaved).not.toHaveBeenCalled();
    });

    it('closes on "Not now" without writing a name', () => {
        const { getByTestId, props } = renderSheet();
        fireEvent.press(getByTestId('bank-name-dismiss'));
        expect(props.onClose).toHaveBeenCalledTimes(1);
        expect(mockSaveName).not.toHaveBeenCalled();
        expect(props.onSaved).not.toHaveBeenCalled();
    });

    it('closes on a backdrop tap without writing a name', () => {
        const { getByTestId, props } = renderSheet();
        fireEvent.press(getByTestId('bank-name-backdrop'));
        expect(props.onClose).toHaveBeenCalledTimes(1);
        expect(mockSaveName).not.toHaveBeenCalled();
    });

    it('drops a dismissed draft instead of leaking it into the next open', () => {
        const { getByPlaceholderText, getByTestId, rerender, queryByPlaceholderText } = renderSheet();
        fireEvent.changeText(getByPlaceholderText('Somewhere else…'), 'Typo Bank');
        fireEvent.press(getByTestId('bank-name-dismiss'));
        rerender(<BankNameSheet visible={false} onClose={jest.fn()} />);
        expect(queryByPlaceholderText('Somewhere else…')).toBeNull();
        rerender(<BankNameSheet visible onClose={jest.fn()} />);
        expect(getByPlaceholderText('Somewhere else…').props.value).toBe('');
    });
});

/**
 * The bank-import screen's shape: one picker per uploaded file, ONE sheet at the
 * screen root, and a `namingForFile` key saying who asked. This mirrors the
 * screen's wiring rather than importing it (BankImportScreen drags in document
 * picking, RevenueCat and the analysis pipeline), but both ends are the real
 * components — so it fails if the picker stops raising the request by name, or
 * if the sheet stops reporting a save the host can route.
 */
function ImportHarness({ onPick }: { onPick: (fileName: string, accountId: string) => void }) {
    const [namingForFile, setNamingForFile] = useState<string | null>(null);
    const accounts = [{ id: MAIN_ACCOUNT_ID, account_name: 'Wallet', account_type: 'TRANSACTION' }];
    return (
        <>
            {['january.csv', 'february.csv'].map(name => (
                <StatementAccountPicker
                    key={name}
                    accounts={accounts}
                    selectedAccountId={null}
                    onSelect={id => onPick(name, id)}
                    onAccountCreated={jest.fn()}
                    onRequestNameMainAccount={() => setNamingForFile(name)}
                    userId="user-1"
                    defaultCurrency="GBP"
                    label={name}
                />
            ))}
            <BankNameSheet
                visible={namingForFile !== null}
                onClose={() => setNamingForFile(null)}
                onSaved={() => { if (namingForFile) onPick(namingForFile, MAIN_ACCOUNT_ID); }}
            />
        </>
    );
}

describe('BankNameSheet lifted above a per-file picker', () => {
    it('stays closed until a picker asks for it', () => {
        const onPick = jest.fn();
        const { queryByTestId } = render(<ImportHarness onPick={onPick} />);
        expect(queryByTestId('bank-name-save')).toBeNull();
    });

    it('routes the save to the file that asked, and to no other', async () => {
        const onPick = jest.fn();
        const { getAllByText, getByLabelText, getByTestId } = render(<ImportHarness onPick={onPick} />);
        // Second file's picker — the one that must receive the save.
        fireEvent.press(getAllByText('Name your main account')[1]);
        fireEvent.press(getByLabelText('Starling'));
        fireEvent.press(getByTestId('bank-name-save'));
        await waitFor(() => expect(onPick).toHaveBeenCalledWith('february.csv', MAIN_ACCOUNT_ID));
        expect(onPick).toHaveBeenCalledTimes(1);
        expect(onPick).not.toHaveBeenCalledWith('january.csv', expect.anything());
    });

    it('opens one sheet at a time, seeded by whoever asked last', async () => {
        const onPick = jest.fn();
        const { getAllByText, getAllByTestId, getByLabelText, getByTestId } = render(
            <ImportHarness onPick={onPick} />,
        );
        fireEvent.press(getAllByText('Name your main account')[0]);
        // One sheet serves every picker — two would mean two mounts and a save
        // applied twice.
        expect(getAllByTestId('bank-name-save')).toHaveLength(1);
        fireEvent.press(getByLabelText('Lloyds'));
        fireEvent.press(getByTestId('bank-name-save'));
        await waitFor(() => expect(onPick).toHaveBeenCalledWith('january.csv', MAIN_ACCOUNT_ID));
    });

    it('a dismissed sheet leaves every file unassigned', () => {
        const onPick = jest.fn();
        const { getAllByText, getByTestId, queryByTestId } = render(<ImportHarness onPick={onPick} />);
        fireEvent.press(getAllByText('Name your main account')[1]);
        fireEvent.press(getByTestId('bank-name-dismiss'));
        expect(queryByTestId('bank-name-save')).toBeNull();
        expect(onPick).not.toHaveBeenCalled();
        expect(mockSaveName).not.toHaveBeenCalled();
    });
});

describe('presentation', () => {
    // The sheet auto-presents on the dashboard with no user tap, which is
    // exactly where a transparent native modal is orphaned as a tap-eating
    // invisible window. The grep covers comments too: prose describing native
    // modal behaviour is wrong once the file is in-tree.
    it('is presented through ScreenOverlay, never a transparent native modal', () => {
        const src = read('components/BankNameSheet.tsx');
        expect(src).not.toMatch(/<Modal\b/);
        expect(src).toMatch(/from ['"]\.\/ScreenOverlay['"]/);
        // Raw window insets inside an overlay double-pad the sheet.
        expect(src).not.toMatch(/useSafeAreaInsets/);
    });

    // ScreenOverlay fills its PARENT. Either of these re-adopting the sheet
    // would box it into a card — and, in the picker's case, mount one per file.
    it('is not owned by the card or the picker it is triggered from', () => {
        expect(read('components/MainAccountCard.tsx')).not.toMatch(/BankNameSheet/);
        expect(read('components/StatementAccountPicker.tsx')).not.toMatch(/BankNameSheet/);
    });
});

function read(rel: string): string {
    return fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');
}
