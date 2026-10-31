import React from 'react';
import { Alert } from 'react-native';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { EditBudgetModal } from '../components/EditBudgetModal';

// ── Supabase: category_budgets / profiles / transactions reads, the save writes ──
let mockSavedRows: { category_name: string; monthly_limit: number }[] = [];
let mockLoadError: unknown = null;
let mockUpsertResult: Promise<{ error: unknown }> | { error: unknown } = { error: null };
let mockTransactions: Record<string, unknown>[] = [];
const mockUpsert = jest.fn();
const mockDeleteIn = jest.fn();

function mockQuery(result: () => unknown) {
    const q: Record<string, unknown> = {};
    for (const m of ['select', 'eq', 'gte', 'lte', 'lt', 'order']) q[m] = () => q;
    q.range = () => Promise.resolve(result());
    q.maybeSingle = () => Promise.resolve(result());
    q.then = (resolve: (v: unknown) => unknown, reject: (e: unknown) => unknown) => Promise.resolve(result()).then(resolve, reject);
    return q;
}

jest.mock('../lib/supabase', () => ({
    supabase: {
        from: (table: string) => {
            if (table === 'category_budgets') {
                const q = mockQuery(() => ({ data: mockLoadError ? null : mockSavedRows, error: mockLoadError }));
                return {
                    ...q,
                    select: () => q,
                    upsert: (...args: unknown[]) => { mockUpsert(...args); return mockUpsertResult; },
                    delete: () => ({ eq: () => ({ in: (...args: unknown[]) => { mockDeleteIn(...args); return Promise.resolve({ error: null }); } }) }),
                };
            }
            if (table === 'profiles') return mockQuery(() => ({ data: { monthly_income: 2300 }, error: null }));
            return mockQuery(() => ({ data: mockTransactions, error: null }));
        },
        rpc: jest.fn(async () => ({ data: { total_monthly_needed: 0 }, error: null })),
    },
}));
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1', created_at: '2026-01-01T00:00:00Z' } }) }));
jest.mock('../context/NetworkContext', () => ({ useNetwork: () => ({ isOnline: true }) }));
jest.mock('../context/LanguageContext', () => ({ useTranslation: () => ({ tm: () => 'Edit Monthly Budget' }) }));
// The suggestion engine and its loader are covered elsewhere
// (budgetPlan.test.ts, buildFromSpendingEditor.test.tsx); here it returns a fixed plan.
jest.mock('../lib/budgetInputs', () => ({
    // The income comes with the inputs (re-review 2026-10-31, R1).
    loadBudgetBuildInputs: jest.fn(async () => ({ monthlyIncome: 2300 })),
    loadPersonalGoals: jest.fn(async () => []),
    personalGoalsMonthlyNeed: jest.fn(async () => 0),
}));
jest.mock('../lib/budgetPlan', () => {
    const actual = jest.requireActual('../lib/budgetPlan');
    const limits = { Housing: 900, Bills: 0, Transport: 0, Health: 0, Food: 300, Shopping: 0, Entertainment: 0, Subscriptions: 0, Other: 0, Savings: 300 };
    return {
        ...actual,
        planBudgetFromSpending: () => ({
            status: 'ready', limits, adviceParts: [], checks: [], windowNote: null, evidence: [], reasons: {},
            commitments: [], committedMonthly: {}, matches: [], possible: [], unresolved: [], essentials: [],
            window: { from: '', until: '', untilIsPayday: false, cash: null, items: [], billsDue: 0, potFunded: 0, essentials: 0, left: null, shortfall: null },
            audit: {}, provisional: false, validated: true,
        }),
    };
});
jest.mock('../lib/exchangeRates', () => ({ getExchangeRate: jest.fn(async () => null) }));
jest.mock('../lib/splitBillConversion', () => ({ convertMajorDebt: jest.fn() }));
const mockNoteReturn = jest.fn();
jest.mock('../lib/access/accessNotes', () => ({ noteReturnAction: (...a: unknown[]) => mockNoteReturn(...a) }));

const SAVED = [
    { category_name: 'Food', monthly_limit: 200 },
    { category_name: 'Housing', monthly_limit: 900 },
    { category_name: 'Savings', monthly_limit: 300 },
];

function renderEditor(overrides: Partial<React.ComponentProps<typeof EditBudgetModal>> = {}) {
    const props = {
        visible: true,
        onClose: jest.fn(),
        monthlyBudget: 1100,
        currencySymbol: '£',
        currencyCode: 'GBP',
        onUpdateBudget: jest.fn(async () => true),
        onSaved: jest.fn(),
        ...overrides,
    };
    render(<EditBudgetModal {...props} />);
    return props;
}

const foodField = () => screen.getByLabelText('Food monthly budget limit, in £');

beforeEach(() => {
    jest.clearAllMocks();
    mockSavedRows = SAVED.map((r) => ({ ...r }));
    mockLoadError = null;
    mockUpsertResult = { error: null };
    // One £20 Food purchase today, so the week line has something to show.
    mockTransactions = [{ id: 't1', amount: -20, category: 'Food', created_at: new Date().toISOString(), type: 'expense' }];
});

test('opens with saved monthly values and the period they cover', async () => {
    renderEditor();
    await waitFor(() => expect(foodField().props.value).toBe('200'));
    expect(screen.getByText('Limits are per month. Your weekly budget is each limit × 12 ÷ 52.')).toBeTruthy();
    expect(screen.getByText('£1,400.00')).toBeTruthy();
    expect(screen.getByText('£1,100.00 to spend + £300.00 to Savings')).toBeTruthy();
});

test('£200 → £250 shows the £50 change and the weekly consequence, keeps spending, and saves it', async () => {
    const props = renderEditor();
    await waitFor(() => expect(foodField().props.value).toBe('200'));
    fireEvent.changeText(foodField(), '250');

    expect(screen.getByText('+£50.00 a month')).toBeTruthy();
    expect(screen.getByText('£1,450.00')).toBeTruthy();
    expect(screen.getByText('Was £200.00')).toBeTruthy();
    // 250 × 12 ÷ 52 = 57.69; the £20 already spent stays £20.
    await waitFor(() => expect(screen.getByText('£57.69 a week · £20.00 spent this week · £37.69 left')).toBeTruthy());

    fireEvent.press(screen.getByLabelText('Save budget'));
    await waitFor(() => expect(props.onClose).toHaveBeenCalled());
    const rows = mockUpsert.mock.calls[0][0] as { category_name: string; monthly_limit: number }[];
    expect(rows.find((r) => r.category_name === 'Food')?.monthly_limit).toBe(250);
    expect(props.onUpdateBudget).toHaveBeenCalledWith(1150);
    expect(props.onSaved).toHaveBeenCalled();
    // A saved budget change is the pilot's plan_updated return, noted once, after the write.
    expect(mockNoteReturn).toHaveBeenCalledTimes(1);
    expect(mockNoteReturn).toHaveBeenCalledWith('u1', 'plan_updated');
});

test('a half-typed decimal stays in the field', async () => {
    renderEditor();
    await waitFor(() => expect(foodField().props.value).toBe('200'));
    fireEvent.changeText(foodField(), '12.');
    expect(foodField().props.value).toBe('12.');
    fireEvent.changeText(foodField(), '');
    expect(foodField().props.value).toBe('');
});

test('an unreadable amount shows a field error and is not saved', async () => {
    renderEditor();
    await waitFor(() => expect(foodField().props.value).toBe('200'));
    fireEvent.changeText(foodField(), '1.2.5');
    fireEvent.press(screen.getByLabelText('Save budget'));
    expect(await screen.findByText('Enter an amount like 250 or 12.50')).toBeTruthy();
    expect(mockUpsert).not.toHaveBeenCalled();
});

test('an unreadable field does not make the summary claim a cut', async () => {
    renderEditor();
    await waitFor(() => expect(foodField().props.value).toBe('200'));
    fireEvent.changeText(foodField(), '250');
    expect(screen.getByText('+£50.00 a month')).toBeTruthy();
    fireEvent.changeText(foodField(), '1.2.5');
    expect(screen.queryByText(/a month$/)).toBeNull();
});

test('repeat taps while saving write once', async () => {
    let finish: (v: { error: unknown }) => void = () => {};
    mockUpsertResult = new Promise((resolve) => { finish = resolve; });
    const props = renderEditor();
    await waitFor(() => expect(foodField().props.value).toBe('200'));
    fireEvent.changeText(foodField(), '250');
    const save = screen.getByLabelText('Save budget');
    fireEvent.press(save);
    fireEvent.press(save);
    fireEvent.press(save);
    await act(async () => { finish({ error: null }); });
    await waitFor(() => expect(props.onClose).toHaveBeenCalledTimes(1));
    expect(mockUpsert).toHaveBeenCalledTimes(1);
});

test('a failed save keeps the draft and says so', async () => {
    mockUpsertResult = { error: { message: 'network' } };
    const props = renderEditor();
    await waitFor(() => expect(foodField().props.value).toBe('200'));
    fireEvent.changeText(foodField(), '250');
    fireEvent.press(screen.getByLabelText('Save budget'));
    expect(await screen.findByText("Your budget wasn't saved. Your changes are still here. Tap Save budget to try again.")).toBeTruthy();
    expect(foodField().props.value).toBe('250');
    expect(props.onClose).not.toHaveBeenCalled();
    expect(props.onUpdateBudget).not.toHaveBeenCalled();
    expect(mockNoteReturn).not.toHaveBeenCalled();
});

test('limits saved but the total failing is not reported as success', async () => {
    const props = renderEditor({ onUpdateBudget: jest.fn(async () => false) });
    await waitFor(() => expect(foodField().props.value).toBe('200'));
    fireEvent.changeText(foodField(), '250');
    fireEvent.press(screen.getByLabelText('Save budget'));
    expect(await screen.findByText("Your limits saved, but the total didn't update. Tap Save budget to finish.")).toBeTruthy();
    expect(props.onClose).not.toHaveBeenCalled();
    expect(props.onSaved).not.toHaveBeenCalled();
});

test('a failed load is an error with Try again, never an editable £0 budget', async () => {
    mockLoadError = { message: 'offline' };
    renderEditor();
    expect(await screen.findByText("We couldn't load your budget.")).toBeTruthy();
    expect(screen.queryByLabelText('Save budget')).toBeNull();
    mockLoadError = null;
    fireEvent.press(screen.getByText('Try again'));
    await waitFor(() => expect(foodField().props.value).toBe('200'));
});

test('closing with changes asks first and writes nothing', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const props = renderEditor();
    await waitFor(() => expect(foodField().props.value).toBe('200'));
    fireEvent.changeText(foodField(), '250');
    fireEvent.press(screen.getByLabelText('Close'));
    expect(alert).toHaveBeenCalledWith('Discard your changes?', 'Your budget stays as it was.', expect.any(Array));
    expect(props.onClose).not.toHaveBeenCalled();
    // "Discard" closes without saving.
    const buttons = alert.mock.calls[0][2] as { text: string; onPress?: () => void }[];
    act(() => buttons.find((b) => b.text === 'Discard')?.onPress?.());
    expect(props.onClose).toHaveBeenCalled();
    expect(mockUpsert).not.toHaveBeenCalled();
    alert.mockRestore();
});

test('closing without changes just closes', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const props = renderEditor();
    await waitFor(() => expect(foodField().props.value).toBe('200'));
    fireEvent.press(screen.getByLabelText('Close'));
    expect(alert).not.toHaveBeenCalled();
    expect(props.onClose).toHaveBeenCalled();
    alert.mockRestore();
});

test('a suggestion is previewed against what was typed meanwhile, and only applied on request', async () => {
    renderEditor();
    await waitFor(() => expect(foodField().props.value).toBe('200'));
    fireEvent.press(screen.getByText('Suggest limits from my spending'));
    fireEvent.press(screen.getByText('Get suggestions'));
    // Typed while the suggestion loads.
    fireEvent.changeText(foodField(), '260');
    expect(await screen.findByText('£260.00 → £300.00')).toBeTruthy();
    expect(foodField().props.value).toBe('260');
    fireEvent.press(screen.getByText('Use these limits'));
    expect(foodField().props.value).toBe('300');
    expect(mockUpsert).not.toHaveBeenCalled();
});

test('a proposal opens on the proposed values with the saved ones still reachable', async () => {
    renderEditor({ proposedCategoryLimits: { Food: 230, Housing: 900, Savings: 300 }, proposalRationale: 'A food cap, from your weekly report.' });
    await waitFor(() => expect(foodField().props.value).toBe('230'));
    expect(screen.getByText('A food cap, from your weekly report.')).toBeTruthy();
    expect(screen.getByText('Was £200.00')).toBeTruthy();
    fireEvent.press(screen.getByText('Keep my saved limits'));
    expect(foodField().props.value).toBe('200');
});
