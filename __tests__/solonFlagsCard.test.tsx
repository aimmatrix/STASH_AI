/**
 * __tests__/solonFlagsCard.test.tsx
 *
 * Component coverage for SolonFlagsCard row Discuss vs dismiss (X) independence.
 */

import React from 'react';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';

const mockOnFlagPress = jest.fn();
const mockUser = { id: 'user-1' };

jest.mock('../context/AuthContext', () => ({
    useAuth: () => ({ user: mockUser }),
}));

// Mount fetch is covered by the component's regular useEffect. Suppress the
// navigation-focus duplicate so each test has one deterministic async load.
jest.mock('@react-navigation/native', () => ({
    useFocusEffect: jest.fn(),
}));

jest.mock('../lib/i18n/translationStore', () => ({
    translateUiString: (s: string) => s,
    subscribeActiveLanguage: (cb: () => void) => {
        cb();
        return () => {};
    },
    getActiveTranslationLanguage: () => 'en',
}));

jest.mock('../components/Pressable', () => ({
    Pressable: jest.requireActual('react-native').Pressable,
}));

jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));

const mockFlagRow = {
    id: 'flag-1',
    transaction_id: 'txn-1',
    severity: 'warn',
    reason: 'Velocity spike in Shopping',
    created_at: '2026-07-21T12:00:00.000Z',
};

const mockTxnRow = {
    id: 'txn-1',
    merchant: 'Nike',
    amount: -42,
    category: 'Shopping',
};

const mockFlagUpdate = jest.fn();
const mockTxnUpdate = jest.fn();
let mockDismissed = false;

function mockMakeThenableBuilder(
    resolveValue: { data: unknown; error: unknown },
    onUpdate?: (payload: unknown) => void,
) {
    const builder: Record<string, jest.Mock> & PromiseLike<typeof resolveValue> = {
        then(onFulfilled, onRejected) {
            return Promise.resolve(resolveValue).then(onFulfilled, onRejected);
        },
    } as Record<string, jest.Mock> & PromiseLike<typeof resolveValue>;

    builder.select = jest.fn(() => builder);
    builder.update = jest.fn((payload: unknown) => {
        onUpdate?.(payload);
        return builder;
    });
    builder.eq = jest.fn(() => builder);
    builder.order = jest.fn(() => builder);
    builder.limit = jest.fn(() => builder);
    builder.in = jest.fn(() => builder);

    return builder;
}

jest.mock('../lib/supabase', () => ({
    supabase: {
        from: jest.fn((table: string) => {
            if (table === 'solon_flags') {
                return mockMakeThenableBuilder(
                    { data: mockDismissed ? [] : [mockFlagRow], error: null },
                    (payload) => {
                        mockFlagUpdate(payload);
                        if ((payload as { status?: string })?.status === 'dismissed') {
                            mockDismissed = true;
                        }
                    },
                );
            }
            if (table === 'transactions') {
                return mockMakeThenableBuilder({ data: [mockTxnRow], error: null }, mockTxnUpdate);
            }
            return mockMakeThenableBuilder({ data: null, error: null });
        }),
    },
}));

import { SolonFlagsCard } from '../components/SolonFlagsCard';

describe('SolonFlagsCard Discuss vs dismiss', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        mockDismissed = false;
    });

    it('row press emits the expected SolonTapPayload for Discuss', async () => {
        const screen = render(
            <SolonFlagsCard currencySymbol="£" onFlagPress={mockOnFlagPress} />,
        );

        await waitFor(() => {
            expect(screen.getByLabelText('Discuss £42.00 Nike with Solon')).toBeTruthy();
        });

        fireEvent.press(screen.getByLabelText('Discuss £42.00 Nike with Solon'));

        expect(mockOnFlagPress).toHaveBeenCalledTimes(1);
        expect(mockOnFlagPress).toHaveBeenCalledWith({
            id: 'txn-1',
            merchant: 'Nike',
            amount: 42,
            category: 'Shopping',
            solon_reason: 'Velocity spike in Shopping',
            solon_flagged_at: '2026-07-21T12:00:00.000Z',
        });
    });

    it('dismiss X does not invoke onFlagPress and writes dismissal updates', async () => {
        const screen = render(
            <SolonFlagsCard currencySymbol="£" onFlagPress={mockOnFlagPress} />,
        );

        await waitFor(() => {
            expect(screen.getByLabelText('Dismiss Solon flag')).toBeTruthy();
        });

        await act(async () => {
            fireEvent.press(screen.getByLabelText('Dismiss Solon flag'));
            await Promise.resolve();
            await Promise.resolve();
        });

        await waitFor(() => {
            expect(mockFlagUpdate).toHaveBeenCalledWith(
                expect.objectContaining({
                    status: 'dismissed',
                    dismissed_at: expect.any(String),
                }),
            );
        });

        expect(mockTxnUpdate).toHaveBeenCalledWith({ solon_status: 'dismissed' });
        expect(mockOnFlagPress).not.toHaveBeenCalled();
        await waitFor(() => {
            expect(screen.queryByLabelText('Dismiss Solon flag')).toBeNull();
        });
    });
});
