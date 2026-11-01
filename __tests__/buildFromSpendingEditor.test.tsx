/**
 * __tests__/buildFromSpendingEditor.test.tsx
 *
 * "Build from spending" in the budget editor, end to end: the REAL loader
 * (lib/budgetInputs) and planner (lib/budgetPlan) behind a fake Supabase, from
 * "Get suggestions" to the preview, "Use these limits" and "Save budget".
 * Review 2026-10-30 (docs/reviews/build-from-spending-review-and-proposal-2026-10-30.md).
 * Synthetic values only.
 */
import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { EditBudgetModal } from '../components/EditBudgetModal';

jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(), getCalendarsAsync: jest.fn(), getEventsAsync: jest.fn(), EntityTypes: { EVENT: 'event' },
}));

const DAY = 24 * 60 * 60 * 1000;
const iso = (offsetDays: number) => {
    const d = new Date(Date.now() + offsetDays * DAY);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const monthsAgo = (months: number, dayOfMonth: number) => {
    const now = new Date();
    return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - months, dayOfMonth, 12)).toISOString();
};

let mockTables: Record<string, unknown> = {};
let mockSaved: { category_name: string; monthly_limit: number }[] = [];
let mockTransactionsPending: Promise<void> | null = null;
let mockOnline = true;
/** A table whose reads fail (a dropped connection mid-check). */
let mockFailTable: string | null = null;
const mockUpsert = jest.fn();
const mockCalls: string[] = [];

jest.mock('../lib/supabase', () => {
    const chain = (table: string, result: () => unknown) => {
        const q: Record<string, unknown> = {};
        for (const m of ['select', 'eq', 'gte', 'lte', 'order', 'or', 'is', 'in']) q[m] = () => q;
        const run = async () => {
            if (table === 'transactions' && mockTransactionsPending) await mockTransactionsPending;
            return result();
        };
        q.range = () => run();
        q.maybeSingle = () => run();
        q.then = (resolve: (v: unknown) => unknown, reject: (e: unknown) => unknown) => run().then(resolve, reject);
        return q;
    };
    return {
        supabase: {
            from: (table: string) => {
                mockCalls.push(table);
                if (table === 'category_budgets') {
                    const q = chain(table, () => ({ data: mockSaved, error: null }));
                    return {
                        ...q,
                        upsert: (...args: unknown[]) => { mockUpsert(...args); return Promise.resolve({ error: null }); },
                        delete: () => ({ eq: () => ({ in: () => Promise.resolve({ error: null }) }) }),
                    };
                }
                return chain(table, () => (mockFailTable === table
                    ? { data: null, error: { message: 'unavailable' } }
                    : { data: mockTables[table] ?? [], error: null }));
            },
            rpc: jest.fn(),
        },
    };
});
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1', created_at: new Date(Date.now() - 20 * DAY).toISOString() } }) }));
jest.mock('../context/NetworkContext', () => ({ useNetwork: () => ({ isOnline: mockOnline }) }));
jest.mock('../context/LanguageContext', () => ({ useTranslation: () => ({ tm: () => 'Edit Monthly Budget' }) }));
jest.mock('../lib/exchangeRates', () => ({ getExchangeRate: jest.fn(async () => null) }));
jest.mock('../lib/splitBillConversion', () => ({ convertMajorDebt: jest.fn(async () => null) }));
jest.mock('../lib/access/accessNotes', () => ({ noteReturnAction: jest.fn() }));

let seq = 0;
const txn = (createdAt: string, category: string, amount: number, merchant: string) => ({
    id: `t${++seq}`, amount: -amount, category, merchant, description: null, created_at: createdAt, type: 'expense',
    is_one_off: false, is_verified: true, bank_account_id: null, currency_code: 'GBP', exclude_from_budget: false, is_sample: false,
});

/** Four months of food and rent, the rent's bill, council tax and broadband. Imported before sign-up (20 days ago). */
function household(over: Record<string, unknown> = {}) {
    const transactions = [];
    for (let m = 3; m >= 1; m--) {
        for (const d of [3, 7, 11, 15, 19, 23]) transactions.push(txn(monthsAgo(m, d), 'Food', 20, 'Grocer'));
        transactions.push(txn(monthsAgo(m, 1), 'Housing', 1000, 'Flat payment'));
    }
    for (const d of [-9, -6, -3]) transactions.push(txn(new Date(Date.now() + d * DAY).toISOString(), 'Food', 20, 'Grocer'));
    return {
        profiles: { monthly_income: 2300, next_payday: iso(20), pay_day: null, pay_frequency: 'monthly', manual_wallet_balance: 0, wallet_balance: 0 },
        transactions,
        subscriptions: [{ id: 's1', name: 'Broadband', merchant: 'Broadband', amount: 30, cycle: 'monthly', next_billing_date: iso(8),
            is_active: true, is_sample: false, currency_code: null, category: 'Bills' }],
        obligations: [
            { id: 'o1', name: 'Flat payment', total_amount: 1000, currency_code: 'GBP', frequency: 'monthly', next_due_date: iso(2), is_active: true, associated_pot_id: null },
            { id: 'o2', name: 'Council tax', total_amount: 120, currency_code: 'GBP', frequency: 'monthly', next_due_date: iso(12), is_active: true, associated_pot_id: null },
        ],
        bank_accounts: [{ account_type: 'TRANSACTION', balance_minor: 300000, currency: 'GBP' }],
        recurring_payments: [], pots: [], planned_cashflows: [],
        ...over,
    };
}

function renderEditor(overrides: Partial<React.ComponentProps<typeof EditBudgetModal>> = {}) {
    const props = {
        visible: true, onClose: jest.fn(), currencySymbol: '£', currencyCode: 'GBP',
        onUpdateBudget: jest.fn(async () => true), onSaved: jest.fn(), ...overrides,
    };
    render(<EditBudgetModal {...props} />);
    return props;
}
const field = (category: string) => screen.getByLabelText(`${category} monthly budget limit, in £`);
async function openSuggestions() {
    await waitFor(() => expect(field('Food').props.value).toBe('200'));
    fireEvent.press(screen.getByText('Suggest limits from my spending'));
    fireEvent.press(screen.getByText('Get suggestions'));
}

beforeEach(() => {
    jest.clearAllMocks();
    jest.restoreAllMocks();
    mockTables = household();
    mockSaved = [
        { category_name: 'Food', monthly_limit: 200 },
        { category_name: 'Bills', monthly_limit: 50 },
        { category_name: 'Savings', monthly_limit: 100 },
    ];
    mockTransactionsPending = null;
    mockOnline = true;
    mockFailTable = null;
    mockCalls.length = 0;
});

test('preview → use → save: bills once, reasons per line, the payday check, then the saved rows', async () => {
    const props = renderEditor();
    await openSuggestions();

    // Rent's own past payments are the bill, so Housing is £1,000 (not £2,000), and Bills adds
    // £120 council tax and £30 broadband (not the larger of the two).
    expect(await screen.findByText('£0.00 → £1,000.00')).toBeTruthy();
    expect(screen.getByText('£50.00 → £150.00')).toBeTruthy();
    expect(screen.getByText('Includes £1,000 a month of bills and subscriptions.')).toBeTruthy();
    expect(screen.getByText('Includes £150 a month of bills and subscriptions.')).toBeTruthy();
    // £3,000 now; £1,150 of bills before payday plus everyday essentials still leaves money.
    expect(screen.getByText(/^Before payday on .+: £3,000 now, £1,150 of bills and about £\d+ for essentials, leaving £[\d,.]+\.$/)).toBeTruthy();
    // Nothing is written by a preview.
    expect(mockUpsert).not.toHaveBeenCalled();
    expect(field('Housing').props.value).toBe('');

    // The workings are one tap away, never in the way.
    expect(screen.queryByText('Flat payment payments are counted as Flat payment, not as extra spending.')).toBeNull();
    fireEvent.press(screen.getByText('How this was worked out'));
    expect(screen.getByText('Income: £2,300 a month, from your profile.')).toBeTruthy();
    expect(screen.getByText('Money now: £3,000, from your wallet and linked current accounts.')).toBeTruthy();
    expect(screen.getByText('Flat payment payments are counted as Flat payment, not as extra spending.')).toBeTruthy();

    fireEvent.press(screen.getByText('Use these limits'));
    expect(field('Housing').props.value).toBe('1000');
    expect(field('Bills').props.value).toBe('150');
    expect(screen.getByText('Suggestions added. Check them, then tap Save budget.')).toBeTruthy();
    expect(mockUpsert).not.toHaveBeenCalled();

    fireEvent.press(screen.getByLabelText('Save budget'));
    await waitFor(() => expect(props.onClose).toHaveBeenCalled());
    const rows = mockUpsert.mock.calls[0][0] as { category_name: string; monthly_limit: number }[];
    expect(rows.find(r => r.category_name === 'Housing')?.monthly_limit).toBe(1000);
    expect(rows.find(r => r.category_name === 'Bills')?.monthly_limit).toBe(150);
    const spendable = rows.filter(r => r.category_name !== 'Savings').reduce((s, r) => s + r.monthly_limit, 0);
    expect(props.onUpdateBudget).toHaveBeenCalledWith(spendable);
});

test('a foreign bill without a rate is named, the plan claims no fit, and Try again is offered', async () => {
    mockTables = household({
        subscriptions: [
            { id: 's1', name: 'Broadband', merchant: 'Broadband', amount: 30, cycle: 'monthly', next_billing_date: iso(8), is_active: true, is_sample: false, currency_code: null, category: 'Bills' },
            { id: 's2', name: 'Streaming', merchant: 'Streaming', amount: 20, cycle: 'monthly', next_billing_date: iso(9), is_active: true, is_sample: false, currency_code: 'EUR', category: 'Subscriptions' },
        ],
    });
    renderEditor();
    await openSuggestions();
    expect(await screen.findByText('Check before saving')).toBeTruthy();
    expect(screen.getByText('• Some bills need checking: Streaming. They are not in these limits, so this plan is not checked against them.')).toBeTruthy();
    expect(screen.queryByText(/^Before payday on/)).toBeNull();
    expect(screen.queryByText(/already fits/)).toBeNull();
    expect(screen.getByText('Try again')).toBeTruthy();
});

test('a bill before payday that does not fit is named with its date', async () => {
    mockTables = household({ bank_accounts: [{ account_type: 'TRANSACTION', balance_minor: 60000, currency: 'GBP' }] });
    renderEditor();
    await openSuggestions();
    expect(await screen.findByText(/^Short by £[\d,.]+ on .+: Flat payment is due before payday\.$/)).toBeTruthy();
});

test('loading says what it checks, can be cancelled, and keeps what was typed', async () => {
    let release!: () => void;
    mockTransactionsPending = new Promise<void>((resolve) => { release = resolve; });
    renderEditor();
    await openSuggestions();
    expect(screen.getByText('Checking your spending, bills and balances…')).toBeTruthy();
    fireEvent.changeText(field('Food'), '260');
    fireEvent.press(screen.getByText('Cancel'));
    expect(screen.queryByText('Checking your spending, bills and balances…')).toBeNull();
    await act(async () => { release(); });
    // The late result is dropped: no preview, and the typed value is untouched.
    expect(screen.queryByText('Use these limits')).toBeNull();
    expect(field('Food').props.value).toBe('260');
    expect(screen.getByText('Get suggestions')).toBeTruthy();
});

test('offline: suggestions wait for internet, manual entry still works', async () => {
    mockOnline = false;
    renderEditor();
    await waitFor(() => expect(field('Food').props.value).toBe('200'));
    fireEvent.press(screen.getByText('Suggest limits from my spending'));
    expect(screen.getByText('Suggestions need internet. You can still type limits.')).toBeTruthy();
    const before = mockCalls.filter(t => t === 'obligations').length;
    fireEvent.press(screen.getByText('Get suggestions'));
    expect(mockCalls.filter(t => t === 'obligations').length).toBe(before);
    fireEvent.changeText(field('Food'), '240');
    expect(field('Food').props.value).toBe('240');
    expect(screen.getByText("You're offline. Budget changes need internet to save.")).toBeTruthy();
});

test('a suggestion older than ten minutes is rebuilt before it fills the form', async () => {
    renderEditor();
    await openSuggestions();
    expect(await screen.findByText('£0.00 → £1,000.00')).toBeTruthy();
    const reads = mockCalls.filter(t => t === 'obligations').length;
    const later = Date.now() + 11 * 60 * 1000;
    jest.spyOn(Date, 'now').mockReturnValue(later);
    fireEvent.press(screen.getByText('Use these limits'));
    // Not applied from the stale build: it reloads the bills first.
    expect(field('Housing').props.value).toBe('');
    await waitFor(() => expect(mockCalls.filter(t => t === 'obligations').length).toBe(reads + 1));
    expect(await screen.findByText('£0.00 → £1,000.00')).toBeTruthy();
    fireEvent.press(screen.getByText('Use these limits'));
    expect(field('Housing').props.value).toBe('1000');
});

test('essentials over income: the gap and what makes it up, no suggestion to apply', async () => {
    mockTables = household({ profiles: { monthly_income: 900, next_payday: iso(20), pay_day: null, manual_wallet_balance: 0, wallet_balance: 0 } });
    renderEditor();
    await openSuggestions();
    expect(await screen.findByText(/more than comes in, so this needs a manual review before saving\./)).toBeTruthy();
    expect(screen.getByText('Essentials and bills in this plan')).toBeTruthy();
    expect(screen.getByText('Housing £1,000.00')).toBeTruthy();
    expect(screen.getByText('Bills £150.00')).toBeTruthy();
    expect(screen.queryByText('Use these limits')).toBeNull();
});

// ─── Code review 2026-10-31, finding 4: an applied suggestion is checked at save ──

const reads = () => mockCalls.filter(t => t === 'obligations').length;
const savedRow = (category: string) =>
    (mockUpsert.mock.calls[0][0] as { category_name: string; monthly_limit: number }[]).find(r => r.category_name === category)?.monthly_limit;
async function applySuggestionToForm() {
    renderEditor();
    await openSuggestions();
    expect(await screen.findByText('£50.00 → £150.00')).toBeTruthy();
    fireEvent.press(screen.getByText('Use these limits'));
    expect(field('Bills').props.value).toBe('150');
}
const councilTax = (amount: number) => {
    const tables = mockTables as { obligations: { id: string; total_amount: number }[] };
    tables.obligations = tables.obligations.map(o => (o.id === 'o2' ? { ...o, total_amount: amount } : o));
};

test('past its ten minutes, Save rebuilds the applied plan from fresh data, then saves it unchanged', async () => {
    const props = renderEditor();
    await openSuggestions();
    expect(await screen.findByText('£50.00 → £150.00')).toBeTruthy();
    fireEvent.press(screen.getByText('Use these limits'));
    const before = reads();
    jest.spyOn(Date, 'now').mockReturnValue(Date.now() + 11 * 60 * 1000);
    fireEvent.press(screen.getByLabelText('Save budget'));
    await waitFor(() => expect(props.onClose).toHaveBeenCalled());
    expect(reads()).toBe(before + 1);
    expect(savedRow('Bills')).toBe(150);
    expect(savedRow('Housing')).toBe(1000);
});

test('a bill that changed between preview and save: the difference is shown, nothing saved until reviewed', async () => {
    await applySuggestionToForm();
    councilTax(150);
    fireEvent.press(screen.getByLabelText('Save budget'));
    expect(await screen.findByText('These suggestions have changed')).toBeTruthy();
    expect(screen.getByText('£150.00 → £180.00')).toBeTruthy();
    // Not silently replaced, not saved.
    expect(field('Bills').props.value).toBe('150');
    expect(mockUpsert).not.toHaveBeenCalled();

    fireEvent.press(screen.getByText('Use updated limits'));
    expect(field('Bills').props.value).toBe('180');
    expect(screen.queryByText('These suggestions have changed')).toBeNull();
    fireEvent.press(screen.getByLabelText('Save budget'));
    await waitFor(() => expect(mockUpsert).toHaveBeenCalled());
    expect(savedRow('Bills')).toBe(180);
});

test('a line typed over after applying stays as typed; only the suggested lines are compared', async () => {
    await applySuggestionToForm();
    fireEvent.changeText(field('Housing'), '950');
    councilTax(150);
    fireEvent.press(screen.getByLabelText('Save budget'));
    expect(await screen.findByText('£150.00 → £180.00')).toBeTruthy();
    expect(screen.queryByText(/→ £1,000\.00/)).toBeNull();
    fireEvent.press(screen.getByText('Use updated limits'));
    expect(field('Housing').props.value).toBe('950');
    expect(field('Bills').props.value).toBe('180');
});

test('keeping the reviewed limits saves them as they are', async () => {
    await applySuggestionToForm();
    councilTax(150);
    fireEvent.press(screen.getByLabelText('Save budget'));
    expect(await screen.findByText('These suggestions have changed')).toBeTruthy();
    fireEvent.press(screen.getByText('Keep mine'));
    const before = reads();
    fireEvent.press(screen.getByLabelText('Save budget'));
    await waitFor(() => expect(mockUpsert).toHaveBeenCalled());
    // Save reads everything once more (re-review S1); the declined £180 is not asked about again.
    expect(reads()).toBe(before + 1);
    expect(screen.queryByText('These suggestions have changed')).toBeNull();
    expect(savedRow('Bills')).toBe(150);
});

test('a check that cannot load keeps the form, says so, and offers a retry or saving without it', async () => {
    await applySuggestionToForm();
    mockFailTable = 'obligations';
    fireEvent.press(screen.getByLabelText('Save budget'));
    expect(await screen.findByText(/We couldn't check these suggestions against your latest bills and balances\./)).toBeTruthy();
    expect(mockUpsert).not.toHaveBeenCalled();
    expect(field('Bills').props.value).toBe('150');

    // Save again retries the check; once it loads, it saves.
    mockFailTable = null;
    fireEvent.press(screen.getByLabelText('Save budget'));
    await waitFor(() => expect(mockUpsert).toHaveBeenCalled());
    expect(savedRow('Bills')).toBe(150);
});

test('saving without checking is the user\'s explicit choice after a failed check', async () => {
    const props = renderEditor();
    await openSuggestions();
    expect(await screen.findByText('£50.00 → £150.00')).toBeTruthy();
    fireEvent.press(screen.getByText('Use these limits'));
    mockFailTable = 'obligations';
    fireEvent.press(screen.getByLabelText('Save budget'));
    fireEvent.press(await screen.findByText('Save without checking'));
    await waitFor(() => expect(props.onClose).toHaveBeenCalled());
    expect(savedRow('Bills')).toBe(150);
});

test('ordinary editing is not held up: once every suggested line is typed over, Save saves directly', async () => {
    await applySuggestionToForm();
    fireEvent.changeText(field('Housing'), '990');
    fireEvent.changeText(field('Bills'), '160');
    const before = reads();
    fireEvent.press(screen.getByLabelText('Save budget'));
    await waitFor(() => expect(mockUpsert).toHaveBeenCalled());
    expect(reads()).toBe(before);
    expect(savedRow('Bills')).toBe(160);
});

test('without an applied suggestion, Save never reloads the bills', async () => {
    renderEditor();
    await waitFor(() => expect(field('Food').props.value).toBe('200'));
    fireEvent.changeText(field('Food'), '260');
    fireEvent.press(screen.getByLabelText('Save budget'));
    await waitFor(() => expect(mockUpsert).toHaveBeenCalled());
    expect(reads()).toBe(0);
});

test('a change under one whole unit (a day of goal or bill drift) is not a change: it saves without a review', async () => {
    await applySuggestionToForm();
    councilTax(120.4);
    fireEvent.press(screen.getByLabelText('Save budget'));
    await waitFor(() => expect(mockUpsert).toHaveBeenCalled());
    expect(screen.queryByText('These suggestions have changed')).toBeNull();
    expect(savedRow('Bills')).toBe(150);
});

test('after Use updated limits, Save checks once more and saves the updated limits without asking again', async () => {
    await applySuggestionToForm();
    councilTax(150);
    fireEvent.press(screen.getByLabelText('Save budget'));
    fireEvent.press(await screen.findByText('Use updated limits'));
    const before = reads();
    fireEvent.press(screen.getByLabelText('Save budget'));
    await waitFor(() => expect(mockUpsert).toHaveBeenCalled());
    // An accepted review is not a pass for later changes (re-review S1): one fresh read, no review.
    expect(reads()).toBe(before + 1);
    expect(screen.queryByText('These suggestions have changed')).toBeNull();
    expect(savedRow('Bills')).toBe(180);
});

test('offline with a suggestion in the form: no check, no failed save, the offline line explains', async () => {
    renderEditor();
    await openSuggestions();
    expect(await screen.findByText('£50.00 → £150.00')).toBeTruthy();
    fireEvent.press(screen.getByText('Use these limits'));
    mockOnline = false;
    screen.rerender(<EditBudgetModal visible onClose={jest.fn()} currencySymbol="£" currencyCode="GBP" onUpdateBudget={jest.fn(async () => true)} />);
    const before = reads();
    fireEvent.press(screen.getByLabelText('Save budget'));
    await act(async () => {});
    expect(reads()).toBe(before);
    expect(mockUpsert).not.toHaveBeenCalled();
    expect(screen.queryByText(/We couldn't check/)).toBeNull();
    expect(screen.getByText("You're offline. Budget changes need internet to save.")).toBeTruthy();
    expect(field('Bills').props.value).toBe('150');
});
