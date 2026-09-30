/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock factories can't reach the file's imports */
/**
 * The overdraft section of a current account's own screen (app/bank-account/[id]).
 *
 * Home's overdraft tile sends the user here (`?edit=overdraft` when the rate is
 * missing), so this screen has to:
 *   • open the overdraft editor by itself, ONCE, with the cursor in the rate
 *     field, and never reopen it after a pull-to-refresh;
 *   • hold the editor to the design bar: one full-width primary button that says
 *     what it does, quiet text links under it, nothing but that while saving;
 *   • say "Add rate" (green) on an overdrawn account with no rate, and what the
 *     overdraft costs a month when it can be said, never a £0.00 one;
 *   • not change who may edit what: the limit only on manual accounts, the rate
 *     on both (a linked account's limit belongs to the bank sync).
 */
import React from 'react';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import { ScrollView } from 'react-native';
import BankAccountDetailScreen from '../app/bank-account/[id]';
import { TextInput } from '../components/TextInput';
import { emitDashboardInvalidate } from '../lib/offlineEvents';

let mockParams: Record<string, string> = { id: 'tide' };
jest.mock('expo-router', () => ({
    useLocalSearchParams: () => mockParams,
    Stack: { Screen: () => null },
}));
jest.mock('react-native-safe-area-context', () => {
    const { View } = require('react-native');
    return { SafeAreaView: View, useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }) };
});
jest.mock('../components/BankCardArt', () => ({ BankCardArt: () => null }));
jest.mock('../components/CardColorPicker', () => ({ CardColorPicker: () => null }));
jest.mock('../lib/navigation', () => ({ safeGoBack: jest.fn() }));
// The real module pulls in expo-linking's native module, which jest can't load.
jest.mock('../lib/banking/trueLayer', () => ({
    formatBalance: (minor: number | null, currency: string) =>
        new Intl.NumberFormat('en-GB', { style: 'currency', currency }).format((minor ?? 0) / 100),
    humanizeAccountType: (type: string | null) => (type === 'TRANSACTION' ? 'Current account' : type ?? ''),
}));
jest.mock('../lib/offlineEvents', () => ({ emitDashboardInvalidate: jest.fn() }));
jest.mock('../lib/offlineQueue', () => ({
    getPendingCount: jest.fn(async () => 0),
    flushQueueSafe: jest.fn(async () => {}),
}));

let mockRow: Record<string, unknown> = {};
let mockAwaitedUpdateError: { message: string } | null = null;
let mockUpdateGate: Promise<void> | null = null;
const mockUpdates: { table: string; patch: Record<string, unknown>; filters: [string, unknown][] }[] = [];
jest.mock('../lib/supabase', () => {
    const resolved = (value: unknown) => ({ then: (resolve: (r: unknown) => unknown) => Promise.resolve(value).then(resolve) });
    return {
        supabase: {
            from: (table: string) => ({
                select: () => {
                    const query: object = new Proxy({}, {
                        get: (_target, prop) => {
                            if (prop === 'maybeSingle') return () => Promise.resolve({ data: mockRow, error: null });
                            if (prop === 'then') return resolved({ data: [], error: null }).then;
                            return () => query;
                        },
                    });
                    return query;
                },
                update: (patch: Record<string, unknown>) => {
                    const entry = { table, patch, filters: [] as [string, unknown][] };
                    mockUpdates.push(entry);
                    const chain = {
                        eq: (column: string, value: unknown) => { entry.filters.push([column, value]); return chain; },
                        // The overdraft write is awaited without .select().
                        then: (resolve: (r: unknown) => unknown) =>
                            (mockUpdateGate ?? Promise.resolve())
                                .then(() => ({ error: mockAwaitedUpdateError }))
                                .then(resolve),
                    };
                    return chain;
                },
            }),
        },
    };
});

const manual = {
    id: 'tide', user_id: 'user-1', account_name: 'Tide', account_type: 'TRANSACTION',
    currency: 'GBP', balance_minor: -24_000, overdraft_minor: null, apr: null, card_color: null, is_manual: true, is_hidden: false,
    bank_connections: { institution_name: 'Tide' },
};
const linked = { ...manual, id: 'monzo', account_name: 'Monzo', is_manual: false };

beforeEach(() => {
    mockParams = { id: 'tide' };
    mockRow = { ...manual };
    mockAwaitedUpdateError = null;
    mockUpdateGate = null;
    mockUpdates.length = 0;
    jest.mocked(emitDashboardInvalidate).mockClear();
});

/** The app TextInput's own `autoFocus` prop (the host input never receives it). */
const rateInputAutoFocus = (ui: ReturnType<typeof render>) =>
    ui.UNSAFE_getAllByType(TextInput).find(input => input.props.placeholder === 'e.g. 39.9')!.props.autoFocus;

async function renderScreen(): Promise<ReturnType<typeof render>> {
    const ui = render(<BankAccountDetailScreen />);
    await waitFor(() => expect(ui.getByText('Overdraft')).toBeTruthy());
    return ui;
}

describe('opening the editor from Home (?edit=overdraft)', () => {
    it('opens the overdraft editor by itself, with the cursor in the rate field', async () => {
        mockParams = { id: 'tide', edit: 'overdraft' };
        const ui = await renderScreen();
        expect(ui.getByText('Save overdraft')).toBeTruthy();
        expect(rateInputAutoFocus(ui)).toBe(true);
    });

    it('opens it once: a pull-to-refresh after Cancel does not reopen it', async () => {
        mockParams = { id: 'tide', edit: 'overdraft' };
        const ui = await renderScreen();
        fireEvent.press(ui.getByText('Cancel'));
        expect(ui.queryByText('Save overdraft')).toBeNull();

        const scroll = ui.UNSAFE_getByType(ScrollView);
        await act(async () => {
            await scroll.props.refreshControl.props.onRefresh();
        });
        expect(ui.queryByText('Save overdraft')).toBeNull();
        expect(ui.getByText('Edit')).toBeTruthy();
    });

    it('stays closed without the param, and does not autofocus when the user taps in', async () => {
        const ui = await renderScreen();
        expect(ui.queryByText('Save overdraft')).toBeNull();
        fireEvent.press(ui.getByText('Edit'));
        expect(ui.getByText('Save overdraft')).toBeTruthy();
        expect(rateInputAutoFocus(ui)).toBe(false);
    });

    it('does nothing on an account that cannot have an overdraft', async () => {
        mockParams = { id: 'tide', edit: 'overdraft' };
        mockRow = { ...manual, account_type: 'SAVINGS', balance_minor: 10_000 };
        const ui = render(<BankAccountDetailScreen />);
        await waitFor(() => expect(ui.getByText('£100.00')).toBeTruthy());
        expect(ui.queryByText('Overdraft')).toBeNull();
        expect(ui.queryByText('Save overdraft')).toBeNull();
    });
});

describe('overdraft view mode', () => {
    it('says "Add rate" in green on an overdrawn account with no rate, and no cost', async () => {
        const ui = await renderScreen();
        const add = ui.getByText('Add rate');
        expect(add.props.style).toEqual(expect.objectContaining({ color: '#10B981' }));
        expect(ui.queryByText('Costs you')).toBeNull();
        expect(ui.queryByText('Not set', { exact: true })).toBeTruthy(); // the limit is still unset
    });

    it('says what the overdraft costs a month when the rate is known', async () => {
        mockRow = { ...manual, apr: 39.9 };
        const ui = await renderScreen();
        expect(ui.getByText('39.9% EAR')).toBeTruthy();
        expect(ui.getByText('Costs you')).toBeTruthy();
        // £240 overdrawn at 39.9% EAR is £6.81 a month (2.8375%/month).
        expect(ui.getByText(/£6\.81/).props.children).toMatch(/^≈ .*£6\.81.* a month$/);
        expect(ui.queryByText('Add rate')).toBeNull();
    });

    it('shows no cost row for a free 0% overdraft, never £0.00', async () => {
        mockRow = { ...manual, apr: 0 };
        const ui = await renderScreen();
        expect(ui.getByText('0% EAR')).toBeTruthy();
        expect(ui.queryByText('Costs you')).toBeNull();
        expect(ui.queryByText(/£0\.00/)).toBeNull();
        expect(ui.queryByText('Add rate')).toBeNull();
    });

    it('keeps "Not set" (not "Add rate") while the account is in credit', async () => {
        mockRow = { ...manual, balance_minor: 5_000 };
        const ui = await renderScreen();
        expect(ui.queryByText('Add rate')).toBeNull();
        expect(ui.queryByText('Costs you')).toBeNull();
        expect(ui.getAllByText('Not set')).toHaveLength(2);
    });

    it('opens the editor from anywhere on the block, not just the "Edit" link', async () => {
        const ui = await renderScreen();
        fireEvent.press(ui.getByText('Add rate'));
        expect(ui.getByText('Save overdraft')).toBeTruthy();
    });
});

describe('overdraft editor', () => {
    async function openEditor(row: Record<string, unknown> = manual) {
        mockRow = { ...row };
        const ui = await renderScreen();
        fireEvent.press(ui.getByText('Edit'));
        return ui;
    }

    it('labels the rate field and says where to find the number', async () => {
        const ui = await openEditor();
        expect(ui.getByText('Interest rate (EAR %)')).toBeTruthy();
        expect(ui.getByText('Your bank shows this as EAR in its app or on your statement.')).toBeTruthy();
        expect(ui.getByPlaceholderText('e.g. 39.9')).toBeTruthy();
        expect(ui.getByText('Overdraft limit')).toBeTruthy();
    });

    it('has one primary button and a quiet Cancel, and no Remove when nothing is saved', async () => {
        const ui = await openEditor();
        expect(ui.getByText('Save overdraft')).toBeTruthy();
        expect(ui.getByText('Cancel')).toBeTruthy();
        expect(ui.queryByText('Remove overdraft details')).toBeNull();
        expect(ui.queryByText('Remove rate')).toBeNull();
        // The old row of three buttons is gone.
        expect(ui.queryByText('Save')).toBeNull();
        expect(ui.queryByText('Clear')).toBeNull();
    });

    it('saves the limit and the rate together, and tells Home', async () => {
        const ui = await openEditor();
        fireEvent.changeText(ui.getByPlaceholderText('0.00'), '500');
        fireEvent.changeText(ui.getByPlaceholderText('e.g. 39.9'), '39.9');
        await act(async () => { fireEvent.press(ui.getByText('Save overdraft')); });

        expect(mockUpdates).toHaveLength(1);
        expect(mockUpdates[0].patch).toEqual({ overdraft_minor: 50_000, apr: 39.9 });
        expect(mockUpdates[0].filters).toEqual([['id', 'tide']]);
        expect(emitDashboardInvalidate).toHaveBeenCalledWith('bank-account-overdraft-updated');
        expect(ui.queryByText('Save overdraft')).toBeNull();
        expect(ui.getByText('39.9% EAR')).toBeTruthy();
    });

    it('keeps the existing validation copy', async () => {
        const ui = await openEditor();
        fireEvent.changeText(ui.getByPlaceholderText('e.g. 39.9'), '150');
        await act(async () => { fireEvent.press(ui.getByText('Save overdraft')); });
        expect(ui.getByText('Enter a rate between 0 and 100.')).toBeTruthy();
        expect(mockUpdates).toHaveLength(0);
    });

    it('offers "Remove overdraft details" on a manual account with something saved, and clears both', async () => {
        const ui = await openEditor({ ...manual, overdraft_minor: 50_000, apr: 39.9 });
        expect(ui.queryByText('Remove rate')).toBeNull();
        await act(async () => { fireEvent.press(ui.getByText('Remove overdraft details')); });
        expect(mockUpdates[0].patch).toEqual({ overdraft_minor: null, apr: null });
        expect(ui.queryByText('Save overdraft')).toBeNull();
    });

    it('offers it for a manual account that has only a limit saved', async () => {
        const ui = await openEditor({ ...manual, overdraft_minor: 50_000, apr: null });
        expect(ui.getByText('Remove overdraft details')).toBeTruthy();
    });

    it('lets a linked account edit only the rate, and only remove the rate', async () => {
        const ui = await openEditor({ ...linked, overdraft_minor: 100_000, apr: 35 });
        // The limit belongs to the bank sync: no field for it.
        expect(ui.queryByText('Overdraft limit')).toBeNull();
        expect(ui.queryByPlaceholderText('0.00')).toBeNull();
        expect(ui.getByPlaceholderText('e.g. 39.9')).toBeTruthy();
        expect(ui.queryByText('Remove overdraft details')).toBeNull();
        await act(async () => { fireEvent.press(ui.getByText('Remove rate')); });
        // The bank sync owns the limit, so it is written back unchanged.
        expect(mockUpdates[0].patch).toEqual({ overdraft_minor: 100_000, apr: null });
    });

    it('has nothing to remove on a linked account with a synced limit but no rate', async () => {
        const ui = await openEditor({ ...linked, overdraft_minor: 100_000, apr: null });
        expect(ui.queryByText('Remove rate')).toBeNull();
        expect(ui.queryByText('Remove overdraft details')).toBeNull();
        expect(ui.getByText('Save overdraft')).toBeTruthy();
    });

    it('hides the quiet links while saving', async () => {
        let release: () => void = () => undefined;
        mockUpdateGate = new Promise<void>(resolve => { release = resolve; });
        const ui = await openEditor({ ...manual, overdraft_minor: 50_000, apr: 39.9 });
        fireEvent.changeText(ui.getByPlaceholderText('e.g. 39.9'), '29.9');
        act(() => { fireEvent.press(ui.getByText('Save overdraft')); });

        await waitFor(() => expect(ui.queryByText('Cancel')).toBeNull());
        expect(ui.queryByText('Remove overdraft details')).toBeNull();

        await act(async () => { release(); });
        await waitFor(() => expect(ui.queryByText('Save overdraft')).toBeNull());
    });

    it('Cancel closes the editor without writing', async () => {
        const ui = await openEditor();
        fireEvent.press(ui.getByText('Cancel'));
        expect(mockUpdates).toHaveLength(0);
        expect(ui.queryByText('Save overdraft')).toBeNull();
    });
});
