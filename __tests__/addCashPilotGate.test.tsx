/**
 * __tests__/addCashPilotGate.test.tsx
 *
 * Adding money (components/AddCashModal.tsx) is new work for the 14-day
 * free-Pro pilot (P8, GAP P-G09):
 *   - once the free days are over (or before they start) the sheet never opens:
 *     the one right screen does;
 *   - a server refusal (PostgREST PT402 access_required) closes the sheet and
 *     routes to the same screen instead of "Failed to add cash";
 *   - while access is allowed nothing changes.
 */
import React from 'react';
import { TextInput as RNTextInput } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AddCashModal } from '../components/AddCashModal';

const mockRpc = jest.fn();
const mockInsert = jest.fn();
let mockInsertError: unknown = null;
const mockRequireAccess = jest.fn();
const mockHandleRefusal = jest.fn();
let mockDoor: 'allow' | 'start' | 'subscribe' = 'allow';

jest.mock('expo-haptics', () => ({
    selectionAsync: jest.fn(() => Promise.resolve()),
    notificationAsync: jest.fn(() => Promise.resolve()),
    NotificationFeedbackType: { Success: 'success' },
}));
jest.mock('../components/Pressable', () => ({ Pressable: jest.requireActual('react-native').Pressable }));
jest.mock('../components/Text', () => ({ Text: jest.requireActual('react-native').Text }));
jest.mock('../components/TextInput', () => ({ TextInput: jest.requireActual('react-native').TextInput }));
jest.mock('../components/animations/AddCashReveal', () => ({ AddCashReveal: () => null }));
jest.mock('../components/animations/PotLockedReveal', () => ({ PotLockedReveal: () => null }));
jest.mock('../components/ConfettiOverlay', () => ({ ConfettiOverlay: () => null }));
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1' } }) }));
jest.mock('../context/accessValue', () => ({
    useAccess: () => ({
        capabilities: { coreWrite: mockDoor, premium: 'allow', preserved: 'allow' },
        requireAccess: (...a: unknown[]) => mockRequireAccess(...a),
        handleServerRefusal: (...a: unknown[]) => mockHandleRefusal(...a),
    }),
}));
jest.mock('../lib/accountOptions', () => ({ fetchBankAccountOptions: async () => [], accountDisplayLabel: (a: { name: string }) => a.name }));
jest.mock('../lib/walletCurrency', () => ({ currencyCodeField: () => ({}), resolveWalletCurrency: async () => 'GBP' }));
jest.mock('../lib/wallet', () => ({ getManualWalletBalance: jest.fn(async () => 100) }));
jest.mock('../lib/walletName', () => ({ getWalletDisplayName: () => 'Wallet', useWalletDisplayName: () => null }));
jest.mock('../lib/singleFlight', () => ({ useSingleFlight: () => (fn: () => unknown) => fn() }));
jest.mock('../lib/txnIdempotency', () => ({ isDuplicateTxnInsertError: () => false, mintTxnExternalId: () => 'local:op-1' }));
jest.mock('../lib/supabase', () => {
    const query = (result: () => unknown) => {
        const c: any = {};
        for (const m of ['select', 'eq', 'gt', 'order', 'limit', 'single', 'delete', 'update']) c[m] = () => c;
        c.then = (res: (v: unknown) => unknown, rej?: (e: unknown) => unknown) => Promise.resolve(result()).then(res, rej);
        return c;
    };
    return {
        supabase: {
            from: () => ({
                select: () => query(() => ({ data: [], error: null })),
                insert: (...a: unknown[]) => { mockInsert(...a); return query(() => (mockInsertError ? { data: null, error: mockInsertError } : { data: { id: 'tx-1' }, error: null })); },
            }),
            rpc: (...a: unknown[]) => mockRpc(...a),
        },
    };
});

// React Native provides a global alert(); the jest environment does not.
const mockAlert = jest.fn();
(globalThis as unknown as { alert: (m: string) => void }).alert = (m: string) => mockAlert(m);

beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
    mockDoor = 'allow';
    mockInsertError = null;
    mockRequireAccess.mockReturnValue(true);
    mockRpc.mockResolvedValue({ error: null });
});
afterEach(() => jest.useRealTimers());

async function typeAndSave(onClose = jest.fn()) {
    render(<AddCashModal visible onClose={onClose} currencySymbol="£" onSuccess={jest.fn()} />);
    await act(async () => {});
    const amountInput = screen.UNSAFE_getAllByType(RNTextInput).find((i) => i.props.keyboardType === 'decimal-pad')!;
    fireEvent.changeText(amountInput, '12.5');
    await act(async () => { fireEvent.press(screen.getByText(/^Add £12/)); });
    await act(async () => {});
    return onClose;
}

describe('P8 the sheet does not open for a member without access', () => {
    it.each(['subscribe', 'start'] as const)('door %s: the access screen opens, the sheet closes at once, nothing is written', async door => {
        mockDoor = door;
        mockRequireAccess.mockReturnValue(false);
        const onClose = jest.fn();
        render(<AddCashModal visible onClose={onClose} currencySymbol="£" onSuccess={jest.fn()} />);
        await act(async () => {});
        expect(mockRequireAccess).toHaveBeenCalledWith('coreWrite', 'add_cash');
        expect(onClose).toHaveBeenCalledTimes(1);
        expect(screen.queryByText('Add money')).toBeNull();
        expect(mockInsert).not.toHaveBeenCalled();
    });

    it('closed (not visible): nothing is asked', async () => {
        mockDoor = 'subscribe';
        render(<AddCashModal visible={false} onClose={jest.fn()} currencySymbol="£" onSuccess={jest.fn()} />);
        await act(async () => {});
        expect(mockRequireAccess).not.toHaveBeenCalled();
    });

    it('access allowed: the sheet saves as it always did', async () => {
        await typeAndSave();
        expect(mockInsert).toHaveBeenCalledWith(expect.objectContaining({ amount: 12.5, type: 'income' }));
        expect(mockHandleRefusal).not.toHaveBeenCalled();
    });

    it('the state changed while the sheet was open: Save asks again and writes nothing', async () => {
        mockRequireAccess.mockReturnValue(false);
        await typeAndSave();
        expect(mockRequireAccess).toHaveBeenCalledWith('coreWrite', 'add_cash');
        expect(mockInsert).not.toHaveBeenCalled();
    });
});

describe('P-G09 a server refusal is routed, not reported as a failure', () => {
    it('PT402 on the insert: close the sheet, then the shared handler opens the right screen; no generic alert, no balance moved', async () => {
        mockInsertError = { code: 'PT402', message: 'access_required' };
        const onClose = await typeAndSave();
        expect(onClose).toHaveBeenCalled();
        expect(mockAlert).not.toHaveBeenCalled();
        expect(mockRpc).not.toHaveBeenCalled();
        // After the sheet's own dismissal, or the screen would open behind it.
        expect(mockHandleRefusal).not.toHaveBeenCalled();
        await act(async () => { jest.advanceTimersByTime(400); });
        expect(mockHandleRefusal).toHaveBeenCalledWith('add_cash_refused');
    });

    it('any other failure is still "Failed to add cash"', async () => {
        mockInsertError = { code: '23514', message: 'check violation' };
        const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
        await typeAndSave();
        expect(mockAlert).toHaveBeenCalledWith('Failed to add cash. Please try again.');
        expect(mockHandleRefusal).not.toHaveBeenCalled();
        errorSpy.mockRestore();
    });
});
