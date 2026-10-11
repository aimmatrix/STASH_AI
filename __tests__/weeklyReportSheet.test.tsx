/**
 * __tests__/weeklyReportSheet.test.tsx
 *
 * The weekly report sheet, end to end from rows in the transactions table to
 * what the user reads and the one button they can press.
 *
 * lib/weeklyRecap has its own unit tests for the copy rules. This file guards
 * the join: that the sheet asks for the right week, measures it against the
 * right benchmark, and hands the dashboard an action that matches the sentence
 * printed above it.
 */

import { render, screen, waitFor, fireEvent } from '@testing-library/react-native';
import React from 'react';

type Row = {
    amount: number;
    category: string | null;
    merchant?: string | null;
    is_one_off?: boolean | null;
    created_at: string;
};

// Prefixed `mock` so jest.mock's factory may close over them.
let mockTransactionRows: Row[] = [];
let mockBudgetRows: { category_name: string; monthly_limit: number }[] = [];

/**
 * Chainable stand-in for the query builder. Every filter returns `this`; the
 * chain is awaited, so the object is also a thenable that resolves to the rows
 * for whichever table it was opened on.
 */
jest.mock('../lib/supabase', () => ({
    supabase: {
        from(table: string) {
            const rows = table === 'transactions' ? mockTransactionRows : mockBudgetRows;
            const builder: Record<string, unknown> = {
                then: (resolve: (v: { data: unknown[] }) => unknown) => resolve({ data: rows }),
            };
            ['select', 'eq', 'gte', 'lt'].forEach((fn) => {
                builder[fn] = () => builder;
            });
            return builder;
        },
    },
}));

jest.mock('react-native-safe-area-context', () => ({
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

import { WeeklyRecapModal } from '../components/WeeklyRecapModal';

/**
 * Figures are wrapped in bidi isolate marks so an Arabic-script currency symbol
 * cannot reorder them, so an exact-text query never matches one.
 */
function amountPattern(amount: string): RegExp {
    return new RegExp(amount.replace(/[.$^|\\]/g, '\\$&'));
}
function figure(amount: string) {
    return screen.getByText(amountPattern(amount));
}
function noFigure(amount: string) {
    return screen.queryByText(amountPattern(amount));
}

/** Wednesday 16 September 2026 — mid-week, so the sheet reports the week in progress. */
const WEDNESDAY = new Date(2026, 8, 16, 12, 0, 0);
/** Monday 14 September 2026 — the day the sheet must look BACK a week. */
const MONDAY = new Date(2026, 8, 14, 9, 0, 0);

function at(day: number, hour = 12): string {
    return new Date(2026, 8, day, hour, 0, 0).toISOString();
}

function renderSheet(props: Partial<React.ComponentProps<typeof WeeklyRecapModal>> = {}) {
    return render(
        <WeeklyRecapModal
            visible
            onClose={jest.fn()}
            userId="user-1"
            currencyCode="GBP"
            {...props}
        />,
    );
}

beforeEach(() => {
    mockTransactionRows = [];
    mockBudgetRows = [];
    jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate'] });
    jest.setSystemTime(WEDNESDAY);
});

afterEach(() => {
    jest.useRealTimers();
});

describe('the weekly report sheet', () => {
    it('leads with what was spent and how far past the plan it went', async () => {
        // Week of Mon 14 Sept. £138 eating out, £96 groceries, £61 transport.
        mockTransactionRows = [
            { amount: -138, category: 'Eating out', created_at: at(14) },
            { amount: -96, category: 'Groceries', created_at: at(15) },
            { amount: -61, category: 'Transport', created_at: at(16) },
        ];
        // £1,000/month of budgets → £230.77 a week, against £295 of budgeted spend.
        mockBudgetRows = [
            { category_name: 'Food', monthly_limit: 600 },
            { category_name: 'Transport', monthly_limit: 400 },
        ];

        renderSheet();

        await waitFor(() => expect(figure('£295.00')).toBeTruthy());
        expect(screen.getByText('£64.23 over your plan')).toBeTruthy();
        // The categories that made up the number, largest first.
        expect(screen.getByText('Eating out')).toBeTruthy();
        expect(screen.getByText('Transport')).toBeTruthy();
    });

    it('hands the dashboard the cap the sentence promised', async () => {
        mockTransactionRows = [
            { amount: -138, category: 'Eating out', created_at: at(14) },
            { amount: -50, category: 'Groceries', created_at: at(15) },
        ];
        mockBudgetRows = [{ category_name: 'Food', monthly_limit: 400 }];
        const onSetCap = jest.fn();
        const onClose = jest.fn();

        renderSheet({ onSetCap, onClose });

        await waitFor(() => expect(screen.getByText(/Cap Food at/)).toBeTruthy());
        // £138 spent → a £110 cap, in the sentence and on the button alike.
        expect(screen.getByText(/A £110 cap next week keeps you under\./)).toBeTruthy();

        fireEvent.press(screen.getByText('Cap Food at £110 a week'));
        expect(onClose).toHaveBeenCalled();
        expect(onSetCap).toHaveBeenCalledWith('Food', 110);
    });

    it('offers to bank the difference when the week came in under', async () => {
        mockTransactionRows = [{ amount: -156, category: 'Groceries', created_at: at(14) }];
        mockBudgetRows = [{ category_name: 'Food', monthly_limit: 1000 }]; // £230.77 a week
        const onStash = jest.fn();

        renderSheet({ onStash });

        await waitFor(() => expect(screen.getByText('£74.77 under your plan')).toBeTruthy());
        fireEvent.press(screen.getByText('Put £74 in a pot'));
        expect(onStash).toHaveBeenCalledWith(74);
    });

    it('falls back to last week for the many users who set no budget', async () => {
        mockTransactionRows = [
            { amount: -120, category: 'Groceries', created_at: at(14) }, // this week
            { amount: -80, category: 'Transport', created_at: at(15) }, //  …£200 in total
            { amount: -160, category: 'Groceries', created_at: at(9) }, // last week
        ];

        renderSheet();

        await waitFor(() => expect(figure('£200.00')).toBeTruthy());
        expect(screen.getByText('£40.00 more than last week')).toBeTruthy();
    });

    it('asks an empty week for its first transaction, and nothing else', async () => {
        const onAddSpend = jest.fn();
        renderSheet({ onAddSpend });

        await waitFor(() => expect(screen.getByText('Add a spend')).toBeTruthy());
        expect(screen.getByText('Nothing recorded yet. Add a spend and this fills in.')).toBeTruthy();
        // No breakdown card to read on a week with nothing in it.
        expect(screen.queryByText('Where it went')).toBeNull();

        fireEvent.press(screen.getByText('Add a spend'));
        expect(onAddSpend).toHaveBeenCalled();
    });

    it('says which week it is reporting', async () => {
        mockTransactionRows = [{ amount: -20, category: 'Groceries', created_at: at(14) }];

        renderSheet();

        await waitFor(() => expect(screen.getByText('This week')).toBeTruthy());
        expect(screen.queryByText('Last week')).toBeNull();
    });

    it('reports the week that just finished when opened on a Monday', async () => {
        jest.setSystemTime(MONDAY);
        mockTransactionRows = [
            { amount: -50, category: 'Groceries', created_at: at(9) }, // week of 7 Sept
            { amount: -30, category: 'Transport', created_at: at(10) }, // …£80 in total
            { amount: -500, category: 'Shopping', created_at: at(14, 8) }, // today, week of 14th
        ];

        renderSheet();

        // Monday's own £500 belongs to the week that has barely started: the
        // report is about the week that ended yesterday.
        await waitFor(() => expect(figure('£80.00')).toBeTruthy());
        expect(screen.getByText('7 – 13 September')).toBeTruthy();
        expect(noFigure('£500.00')).toBeNull();
        // …and says so, rather than calling a finished week "this week".
        expect(screen.getByText('Last week')).toBeTruthy();
        expect(screen.queryByText('This week')).toBeNull();
    });

    it('shows what was put away, and leaves the row out when nothing was', async () => {
        mockTransactionRows = [
            { amount: -25, category: 'Groceries', created_at: at(14) },
            { amount: -15, category: 'Transport', created_at: at(14) }, // …£40 spent
            { amount: -60, category: 'Manual Stash', created_at: at(15) },
            { amount: -25, category: 'Goal', merchant: 'Saved to Holiday', created_at: at(15) },
        ];

        renderSheet();

        await waitFor(() => expect(screen.getByText('Saved £85.00')).toBeTruthy());
        expect(screen.getByText('Into Holiday')).toBeTruthy();
        // Money moved into a pot is not money spent.
        expect(figure('£40.00')).toBeTruthy();
    });
});
