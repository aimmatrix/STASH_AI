/**
 * The mid-stretch top-up prompt on the runway card: "{amount} landed" / "Add it
 * to this stretch? Your end date stays {date}." / Add it / Keep it separate.
 * Refunds, transfers and duplicates are never offered.
 */
import React from 'react';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import RunwayWidget from '../components/RunwayWidget';
import type { RunwayTxn } from '../lib/runway';

const mockFetchActiveRunway = jest.fn();
const mockAddTopup = jest.fn();
const mockMarkDeclined = jest.fn();
let mockTxns: RunwayTxn[] = [];

jest.mock('expo-haptics', () => ({
    selectionAsync: jest.fn(() => Promise.resolve()),
    impactAsync: jest.fn(() => Promise.resolve()),
    ImpactFeedbackStyle: { Light: 'light' },
}));
jest.mock('expo-router', () => ({
    useRouter: () => ({ push: jest.fn() }),
    useFocusEffect: (cb: () => void) => {
        const ReactLocal = require('react');
        ReactLocal.useEffect(() => cb(), [cb]);
    },
}));
jest.mock('../lib/runwayStore', () => ({
    fetchActiveRunway: (...a: unknown[]) => mockFetchActiveRunway(...a),
    addRunwayTopup: (...a: unknown[]) => mockAddTopup(...a),
    markTopupDeclined: (...a: unknown[]) => mockMarkDeclined(...a),
    getDeclinedTopupIds: jest.fn(() => Promise.resolve(new Set())),
    fetchUnseenEndedRunway: jest.fn(() => Promise.resolve(null)),
    markFinaleSeen: jest.fn(), recordEndedOutcome: jest.fn(),
    closeRunway: jest.fn(), createRunway: jest.fn(), resolveExpiredRunway: jest.fn(), updateRunwayEndDate: jest.fn(),
}));
jest.mock('../lib/billScheduleStore', () => ({
    fetchBillSchedule: jest.fn(() => Promise.resolve({ subscriptions: [], obligations: [], planned: [] })),
}));
jest.mock('../lib/supabase', () => ({
    supabase: {
        from: () => {
            const chain: Record<string, unknown> = {};
            chain.select = () => chain;
            chain.eq = () => chain;
            chain.gte = () => chain;
            chain.order = () => Promise.resolve({ data: mockTxns, error: null });
            return chain;
        },
    },
}));
jest.mock('../lib/withDeadline', () => ({ withDeadline: (p: Promise<unknown>) => p }));
jest.mock('../lib/analytics', () => ({
    Analytics: { runwayWidgetViewed: jest.fn(), runwayCreated: jest.fn(), runwayCompleted: jest.fn(), runwayTopup: jest.fn(), runwayAbandoned: jest.fn() },
}));
jest.mock('../lib/i18n/translationStore', () => ({ translateUiString: (s: string) => s }));
jest.mock('../context/CurrencyContext', () => ({ useCurrency: () => ({ currencyCode: 'GBP', conversionVersion: 0 }) }));
jest.mock('../context/LanguageContext', () => ({
    useTranslation: () => {
        const strings = jest.requireActual('../constants/i18n/strings').EN_STRINGS as Record<string, string>;
        return { t: (key: string) => strings[key] ?? key, language: 'en-GB' };
    },
}));
jest.mock('../hooks/useIncomeMode', () => ({ useIncomeMode: () => ({ incomeMode: 'student' }) }));
jest.mock('../components/RunwaySetupSheet', () => ({ __esModule: true, default: () => null }));
jest.mock('../components/RunwayFinaleModal', () => ({ __esModule: true, default: () => null }));
jest.mock('../components/Pressable', () => ({ Pressable: jest.requireActual('react-native').Pressable }));
jest.mock('../components/Text', () => ({ Text: jest.requireActual('react-native').Text }));

const day = (offset: number, hour = 12) => {
    const d = new Date(); d.setHours(hour, 0, 0, 0); d.setDate(d.getDate() + offset);
    return d;
};
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const active = () => ({
    id: 'rw-t', user_id: 'u1', starting_amount: 100, currency: 'GBP',
    start_date: iso(day(-2)), end_date: iso(day(5)), status: 'active', outcome: null, topups: [],
});
const income = (id: string, amount: number, extra: Partial<RunwayTxn> = {}): RunwayTxn =>
    ({ id, amount, category: 'Income', created_at: day(-1).toISOString(), ...extra });

beforeEach(() => {
    jest.clearAllMocks();
    mockTxns = [];
    mockFetchActiveRunway.mockResolvedValue(active());
    mockAddTopup.mockResolvedValue({ ...active(), topups: [{ amount: 40, date: iso(day(-1)), transaction_id: 'in-1' }] });
    jest.spyOn(console, 'warn').mockImplementation(() => { });
});

describe('top-up prompt', () => {
    it('says what landed, that the end date stays, and offers Add it / Keep it separate', async () => {
        mockTxns = [income('in-1', 40)];
        const { findByTestId, getByText } = render(<RunwayWidget userId="u1" />);
        await findByTestId('runway-topup-prompt');
        expect(getByText('£40.00 landed')).toBeTruthy();
        const endLabel = day(5).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
        expect(getByText(`Add it to this stretch? Your end date stays ${endLabel}.`)).toBeTruthy();
        expect(getByText('Add it')).toBeTruthy();
        expect(getByText('Keep it separate')).toBeTruthy();
    });

    it('Add it appends a top-up for that income row', async () => {
        mockTxns = [income('in-1', 40)];
        const { findByTestId } = render(<RunwayWidget userId="u1" />);
        fireEvent.press(await findByTestId('runway-topup-accept'));
        await waitFor(() => expect(mockAddTopup).toHaveBeenCalledTimes(1));
        expect(mockAddTopup).toHaveBeenCalledWith('rw-t', expect.objectContaining({ amount: 40, transaction_id: 'in-1' }), 'GBP');
    });

    it('Keep it separate remembers the decline and adds nothing', async () => {
        mockTxns = [income('in-1', 40)];
        const { findByTestId } = render(<RunwayWidget userId="u1" />);
        fireEvent.press(await findByTestId('runway-topup-decline'));
        await waitFor(() => expect(mockMarkDeclined).toHaveBeenCalledWith('u1', 'rw-t', 'in-1'));
        expect(mockAddTopup).not.toHaveBeenCalled();
    });

    it.each([
        ['a refund', income('r1', 25, { category: 'Shopping', merchant: 'ASOS', description: 'Refund order 88' })],
        ['a transfer from own savings', income('x1', 300, { description: 'Transfer from my savings account' })],
        ['a typed transfer', income('x2', 300, { type: 'transfer' })],
    ])('does not offer %s', async (_label, row) => {
        mockTxns = [row];
        const { queryByTestId, findByText } = render(<RunwayWidget userId="u1" />);
        // The card has settled on the active runway (its ledger row is up)...
        await findByText('Left to spend');
        expect(queryByTestId('runway-topup-prompt')).toBeNull();
    });
});
