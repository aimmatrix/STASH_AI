/**
 * Re-review 2026-10-31 (docs/reviews/build-from-spending-code-review-2026-10-31.md,
 * "Re-review — 5662b5c9"), R1 and R2: Save's check of an applied suggestion.
 *
 * R1: the check used the income loaded when the editor opened and the goals the
 * dashboard passed in. It now reads both with the bills and balances, and a
 * failed read is a failed check, never the old figures.
 * R2: the check compared limits only. A shortfall before payday, a balance that
 * cannot be read or a bill that can no longer be checked can all appear with
 * every limit unchanged; each is now shown before anything is written. Keeping
 * the limits after reading it is the user's choice, asked once, and a later,
 * different change is still caught.
 *
 * The REAL editor, loader (lib/budgetInputs) and planner (lib/budgetPlan) behind
 * a fake Supabase, as buildFromSpendingEditor.test.tsx. Synthetic values only.
 */
import React from 'react';
import { AccessibilityInfo } from 'react-native';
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
/** A table whose reads fail (a dropped connection mid-check). */
let mockFailTable: string | null = null;
const mockUpsert = jest.fn();
const mockCalls: string[] = [];

jest.mock('../lib/supabase', () => {
    const chain = (table: string, result: () => unknown) => {
        const q: Record<string, unknown> = {};
        for (const m of ['select', 'eq', 'gte', 'lte', 'order', 'or', 'is', 'in']) q[m] = () => q;
        const run = async () => result();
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
jest.mock('../context/NetworkContext', () => ({ useNetwork: () => ({ isOnline: true }) }));
jest.mock('../context/LanguageContext', () => ({ useTranslation: () => ({ tm: () => 'Edit Monthly Budget' }) }));
jest.mock('../lib/exchangeRates', () => ({ getExchangeRate: jest.fn(async () => null) }));
jest.mock('../lib/splitBillConversion', () => ({ convertMajorDebt: jest.fn(async () => null) }));
jest.mock('../lib/access/accessNotes', () => ({ noteReturnAction: jest.fn() }));

let seq = 0;
const txn = (createdAt: string, category: string, amount: number, merchant: string) => ({
    id: `t${++seq}`, amount: -amount, category, merchant, description: null, created_at: createdAt, type: 'expense',
    is_one_off: false, is_verified: true, bank_account_id: null, currency_code: 'GBP', exclude_from_budget: false, is_sample: false,
});

/** Three months of food and rent, rent's bill, council tax and broadband; £3,000 in the bank. */
function household() {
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
            is_active: true, is_sample: false, currency_code: null as string | null, category: 'Bills' }],
        obligations: [
            { id: 'o1', name: 'Flat payment', total_amount: 1000, currency_code: 'GBP', frequency: 'monthly', next_due_date: iso(2), is_active: true, associated_pot_id: null },
            { id: 'o2', name: 'Council tax', total_amount: 120, currency_code: 'GBP', frequency: 'monthly', next_due_date: iso(12), is_active: true, associated_pot_id: null },
        ],
        bank_accounts: [{ account_type: 'TRANSACTION', balance_minor: 300000, currency: 'GBP' }],
        goals: [] as Record<string, unknown>[],
        recurring_payments: [], pots: [], planned_cashflows: [],
    };
}
const tables = () => mockTables as ReturnType<typeof household>;

function renderEditor() {
    const props = { visible: true, onClose: jest.fn(), currencySymbol: '£', currencyCode: 'GBP', onUpdateBudget: jest.fn(async () => true), onSaved: jest.fn() };
    render(<EditBudgetModal {...props} />);
    return props;
}
const field = (category: string) => screen.getByLabelText(`${category} monthly budget limit, in £`);
const reads = () => mockCalls.filter(t => t === 'obligations').length;
const savedRow = (category: string) =>
    (mockUpsert.mock.calls[0][0] as { category_name: string; monthly_limit: number }[]).find(r => r.category_name === category)?.monthly_limit;
const save = () => fireEvent.press(screen.getByLabelText('Save budget'));

/** The household proposal at £2,300 income and £3,000 cash, in the form. */
async function applySuggestion() {
    const props = renderEditor();
    await waitFor(() => expect(field('Food').props.value).toBe('200'));
    fireEvent.press(screen.getByText('Suggest limits from my spending'));
    fireEvent.press(screen.getByText('Get suggestions'));
    expect(await screen.findByText('£50.00 → £150.00')).toBeTruthy();
    expect(screen.getByText(/^Before payday on .+: £3,000 now/)).toBeTruthy();
    fireEvent.press(screen.getByText('Use these limits'));
    expect(field('Housing').props.value).toBe('1000');
    expect(field('Bills').props.value).toBe('150');
    return props;
}
/** Save, then wait until the check has run and settled. */
async function saveAndSettle() {
    const before = reads();
    save();
    await waitFor(() => expect(reads()).toBe(before + 1));
    await act(async () => { await new Promise(r => setTimeout(r, 30)); });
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
    mockFailTable = null;
    mockCalls.length = 0;
});

// ─── R1: income and goals are read fresh with everything else ────────────────

describe('R1: the check reads income and goals with the bills', () => {
    test('income lowered to £900 after applying at £2,300: the change and the gap are shown, nothing is written', async () => {
        await applySuggestion();
        tables().profiles = { ...tables().profiles, monthly_income: 900 };
        await saveAndSettle();
        expect(mockUpsert).not.toHaveBeenCalled();
        expect(screen.getByText('Check before saving')).toBeTruthy();
        expect(screen.getByText('Your income is now £900.00 a month, not £2,300.00.')).toBeTruthy();
        expect(screen.getByText(/more than comes in, so this needs a manual review before saving\./)).toBeTruthy();
        // The form is untouched and the footer's income follows the fresh figure.
        expect(field('Housing').props.value).toBe('1000');
        expect(screen.getByText(/more than your £900\.00 income/)).toBeTruthy();
    });

    test('keeping the limits after reading the income change is a deliberate save, asked once', async () => {
        await applySuggestion();
        tables().profiles = { ...tables().profiles, monthly_income: 900 };
        await saveAndSettle();
        fireEvent.press(screen.getByText('Keep these limits'));
        const before = reads();
        save();
        await waitFor(() => expect(mockUpsert).toHaveBeenCalledTimes(1));
        // Saving still reads everything once more (S1); the accepted income is not asked again.
        expect(reads()).toBe(before + 1);
        expect(savedRow('Housing')).toBe(1000);
    });

    test('a new dated goal while the editor is open: its need and the new Savings line are shown before any write', async () => {
        await applySuggestion();
        tables().goals = [{ id: 'g1', user_id: 'u1', target_amount: 1200, current_amount: 0, target_date: iso(183), is_shared: false, currency_code: 'GBP', archived_at: null }];
        await saveAndSettle();
        expect(mockUpsert).not.toHaveBeenCalled();
        expect(screen.getByText('These suggestions have changed')).toBeTruthy();
        expect(screen.getByText(/^Your goals now need £(19\d|20\d)\.\d\d a month, not £0\.00\.$/)).toBeTruthy();
        expect(screen.getByText(/^£\d[\d,.]* → £\d[\d,.]*$/)).toBeTruthy();
    });

    test('a shared or archived goal does not count (the same rule as the Goals tab and Build)', async () => {
        await applySuggestion();
        tables().goals = [
            { id: 'g1', user_id: 'u1', target_amount: 1200, current_amount: 0, target_date: iso(183), is_shared: true, currency_code: 'GBP' },
            { id: 'g2', user_id: 'u1', target_amount: 1200, current_amount: 0, target_date: iso(183), is_shared: false, archived_at: iso(-1) },
        ];
        await saveAndSettle();
        await waitFor(() => expect(mockUpsert).toHaveBeenCalled());
    });

    test('the income cannot be read: the check fails, says so, and nothing is written', async () => {
        await applySuggestion();
        mockFailTable = 'profiles';
        await saveAndSettle();
        expect(mockUpsert).not.toHaveBeenCalled();
        expect(screen.getByText(/We couldn't check these suggestions/)).toBeTruthy();
        expect(screen.getByText('Save without checking')).toBeTruthy();
    });

    test('the goals cannot be read: the check fails, says so, and nothing is written', async () => {
        await applySuggestion();
        mockFailTable = 'goals';
        await saveAndSettle();
        expect(mockUpsert).not.toHaveBeenCalled();
        expect(screen.getByText(/We couldn't check these suggestions/)).toBeTruthy();
    });

    test('Get suggestions plans with the income as it is now, not as the editor opened with', async () => {
        renderEditor();
        await waitFor(() => expect(field('Food').props.value).toBe('200'));
        tables().profiles = { ...tables().profiles, monthly_income: 900 };
        fireEvent.press(screen.getByText('Suggest limits from my spending'));
        fireEvent.press(screen.getByText('Get suggestions'));
        expect(await screen.findByText(/more than comes in, so this needs a manual review before saving\./)).toBeTruthy();
        expect(screen.queryByText('Use these limits')).toBeNull();
    });
});

// ─── R2: the plan's checks, not only its limits ──────────────────────────────

describe('R2: a changed check is shown even when every limit is the same', () => {
    test('cash down from £3,000 to £100: the shortfall before payday is shown, nothing is written', async () => {
        await applySuggestion();
        tables().bank_accounts = [{ account_type: 'TRANSACTION', balance_minor: 10000, currency: 'GBP' }];
        await saveAndSettle();
        expect(mockUpsert).not.toHaveBeenCalled();
        expect(screen.getByText('Check before saving')).toBeTruthy();
        expect(screen.getByText('Nothing is saved yet. Keep these limits, or change them first.')).toBeTruthy();
        expect(screen.getByText(/^Short by £[\d,.]+ on .+: Flat payment is due before payday\.$/)).toBeTruthy();
        // No updated limits to offer: the limits did not change.
        expect(screen.queryByText('Use updated limits')).toBeNull();
        expect(field('Bills').props.value).toBe('150');
    });

    test('keeping the monthly plan despite the shortfall saves it, once, without asking again', async () => {
        await applySuggestion();
        tables().bank_accounts = [{ account_type: 'TRANSACTION', balance_minor: 10000, currency: 'GBP' }];
        await saveAndSettle();
        fireEvent.press(screen.getByText('Keep these limits'));
        expect(screen.queryByText('Check before saving')).toBeNull();
        const before = reads();
        save();
        await waitFor(() => expect(mockUpsert).toHaveBeenCalledTimes(1));
        // One fresh read (S1), the same shortfall: not asked again.
        expect(reads()).toBe(before + 1);
        expect(screen.queryByText('Check before saving')).toBeNull();
        expect(savedRow('Bills')).toBe(150);
    });

    test('the bank accounts cannot be read: the unchecked bills are named as unchecked, nothing is written; Save checks again', async () => {
        await applySuggestion();
        mockFailTable = 'bank_accounts';
        await saveAndSettle();
        expect(mockUpsert).not.toHaveBeenCalled();
        expect(screen.getByText("We couldn't read your balance just now, so the bills due before payday aren't checked. Tap Save budget to try again.")).toBeTruthy();
        // The balance reads again: Save checks, nothing new, it saves.
        mockFailTable = null;
        save();
        await waitFor(() => expect(mockUpsert).toHaveBeenCalledTimes(1));
        expect(savedRow('Housing')).toBe(1000);
    });

    test('a required bill that cannot be converted appears: it is named, nothing is written', async () => {
        await applySuggestion();
        tables().subscriptions = [
            ...tables().subscriptions,
            { id: 's2', name: 'Streaming', merchant: 'Streaming', amount: 20, cycle: 'monthly', next_billing_date: iso(9), is_active: true, is_sample: false, currency_code: 'EUR', category: 'Subscriptions' },
        ];
        await saveAndSettle();
        expect(mockUpsert).not.toHaveBeenCalled();
        expect(screen.getByText('Some bills need checking: Streaming. They are not in these limits, so this plan is not checked against them.')).toBeTruthy();
    });

    test('a line typed over stays as typed through the review', async () => {
        await applySuggestion();
        fireEvent.changeText(field('Food'), '260');
        tables().bank_accounts = [{ account_type: 'TRANSACTION', balance_minor: 10000, currency: 'GBP' }];
        await saveAndSettle();
        expect(screen.getByText('Check before saving')).toBeTruthy();
        fireEvent.press(screen.getByText('Keep these limits'));
        save();
        await waitFor(() => expect(mockUpsert).toHaveBeenCalled());
        expect(savedRow('Food')).toBe(260);
        expect(savedRow('Housing')).toBe(1000);
    });

    test('accepting a warning approves that warning only: a later, different change is reviewed again', async () => {
        await applySuggestion();
        tables().bank_accounts = [{ account_type: 'TRANSACTION', balance_minor: 10000, currency: 'GBP' }];
        await saveAndSettle();
        fireEvent.press(screen.getByText('Keep these limits'));
        // An edit after accepting means Save checks again, against what was accepted.
        fireEvent.changeText(field('Food'), '210');
        tables().profiles = { ...tables().profiles, monthly_income: 2000 };
        await saveAndSettle();
        expect(mockUpsert).not.toHaveBeenCalled();
        expect(screen.getByText('Your income is now £2,000.00 a month, not £2,300.00.')).toBeTruthy();
        // The shortfall already accepted is not raised again as new.
        expect(screen.queryByText(/^Short by/)).toBeNull();
    });

    test('an accepted warning that has not changed does not loop: after an edit, Save checks once and saves', async () => {
        await applySuggestion();
        tables().bank_accounts = [{ account_type: 'TRANSACTION', balance_minor: 10000, currency: 'GBP' }];
        await saveAndSettle();
        fireEvent.press(screen.getByText('Keep these limits'));
        fireEvent.changeText(field('Food'), '210');
        const before = reads();
        save();
        await waitFor(() => expect(mockUpsert).toHaveBeenCalledTimes(1));
        expect(reads()).toBe(before + 1);
        expect(screen.queryByText('Check before saving')).toBeNull();
    });

    test('an acceptance older than ten minutes is checked again (and saves when nothing changed)', async () => {
        await applySuggestion();
        tables().bank_accounts = [{ account_type: 'TRANSACTION', balance_minor: 10000, currency: 'GBP' }];
        await saveAndSettle();
        fireEvent.press(screen.getByText('Keep these limits'));
        jest.spyOn(Date, 'now').mockReturnValue(Date.now() + 11 * 60 * 1000);
        const before = reads();
        save();
        await waitFor(() => expect(mockUpsert).toHaveBeenCalledTimes(1));
        expect(reads()).toBe(before + 1);
    });

    test('nothing changed at all: Save checks and saves without a review', async () => {
        const props = await applySuggestion();
        save();
        await waitFor(() => expect(props.onClose).toHaveBeenCalled());
        expect(screen.queryByText('Check before saving')).toBeNull();
        expect(savedRow('Bills')).toBe(150);
    });
});

// ─── S1: an accepted review approves that financial state, not a time ────────
// Re-review 2026-10-31 ("Re-review — 36dbc074"), S1: after Keep these limits /
// Keep mine / Use updated limits, Save wrote without a fresh read for ten
// minutes while the form was unchanged, so a later, different change to income,
// bills or balances was saved unseen. Every Save of a suggestion in the form now
// reads everything again and compares it with what the user accepted.

/** Apply at £2,300, cash to £100, review the shortfall and keep the limits. */
async function acceptShortfall() {
    const props = await applySuggestion();
    tables().bank_accounts = [{ account_type: 'TRANSACTION', balance_minor: 10000, currency: 'GBP' }];
    await saveAndSettle();
    expect(screen.getByText(/^Short by £[\d,.]+ on .+: Flat payment is due before payday\.$/)).toBeTruthy();
    fireEvent.press(screen.getByText('Keep these limits'));
    expect(mockUpsert).not.toHaveBeenCalled();
    return props;
}

describe('S1: Save checks the financial state the user accepted', () => {
    test('review reproduction: shortfall accepted, then income £900 with no field edited: nothing is written until the income is shown and accepted', async () => {
        const props = await acceptShortfall();
        const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
        tables().profiles = { ...tables().profiles, monthly_income: 900 };
        await saveAndSettle();
        expect(mockUpsert).not.toHaveBeenCalled();
        expect(screen.getByText('Check before saving')).toBeTruthy();
        // Read out (iOS has no live region), and Save budget is still the one way on.
        expect(announce).toHaveBeenCalledWith('Check before saving');
        expect(screen.getByLabelText('Save budget')).toBeTruthy();
        expect(screen.getByText('Your income is now £900.00 a month, not £2,300.00.')).toBeTruthy();
        expect(screen.getByText(/more than comes in, so this needs a manual review before saving\./)).toBeTruthy();
        // The shortfall was accepted already: it is not listed as new.
        expect(screen.queryByText(/^Short by/)).toBeNull();
        expect(field('Housing').props.value).toBe('1000');
        // Accepting the income too is the deliberate save.
        fireEvent.press(screen.getByText('Keep these limits'));
        expect(mockUpsert).not.toHaveBeenCalled();
        await saveAndSettle();
        await waitFor(() => expect(mockUpsert).toHaveBeenCalledTimes(1));
        expect(savedRow('Housing')).toBe(1000);
        expect(savedRow('Bills')).toBe(150);
        expect(props.onClose).toHaveBeenCalled();
    });

    test('the accepted warning unchanged: Save reads once, asks nothing, saves', async () => {
        await acceptShortfall();
        await saveAndSettle();
        await waitFor(() => expect(mockUpsert).toHaveBeenCalledTimes(1));
        expect(screen.queryByText('Check before saving')).toBeNull();
    });

    test('the accepted warning got worse (cash £100 → £20): reviewed again, nothing written', async () => {
        await acceptShortfall();
        tables().bank_accounts = [{ account_type: 'TRANSACTION', balance_minor: 2000, currency: 'GBP' }];
        await saveAndSettle();
        expect(mockUpsert).not.toHaveBeenCalled();
        expect(screen.getByText(/^Short by £[\d,.]+ on .+: Flat payment is due before payday\.$/)).toBeTruthy();
    });

    test('a new dated goal after accepting: its need is reviewed, nothing written', async () => {
        await acceptShortfall();
        tables().goals = [{ id: 'g1', user_id: 'u1', target_amount: 1200, current_amount: 0, target_date: iso(183), is_shared: false, currency_code: 'GBP', archived_at: null }];
        await saveAndSettle();
        expect(mockUpsert).not.toHaveBeenCalled();
        expect(screen.getByText(/^Your goals now need £\d+\.\d\d a month, not £0\.00\.$/)).toBeTruthy();
    });

    test('a required bill that cannot be converted appears after accepting: reviewed, nothing written', async () => {
        await acceptShortfall();
        tables().subscriptions = [
            ...tables().subscriptions,
            { id: 's2', name: 'Streaming', merchant: 'Streaming', amount: 20, cycle: 'monthly', next_billing_date: iso(9), is_active: true, is_sample: false, currency_code: 'EUR', category: 'Subscriptions' },
        ];
        await saveAndSettle();
        expect(mockUpsert).not.toHaveBeenCalled();
        expect(screen.getByText(/^Some bills need checking: Streaming\./)).toBeTruthy();
    });

    test('the balance cannot be read after accepting: named as unchecked, nothing written', async () => {
        await acceptShortfall();
        mockFailTable = 'bank_accounts';
        await saveAndSettle();
        expect(mockUpsert).not.toHaveBeenCalled();
        expect(screen.getByText("We couldn't read your balance just now, so the bills due before payday aren't checked. Tap Save budget to try again.")).toBeTruthy();
    });

    test('the refresh fails after accepting: nothing written, Save tries again; Save without checking is the deliberate way past', async () => {
        await acceptShortfall();
        mockFailTable = 'profiles';
        await saveAndSettle();
        expect(mockUpsert).not.toHaveBeenCalled();
        expect(screen.getByText(/We couldn't check these suggestions/)).toBeTruthy();
        // Save again: still failing, still nothing written.
        await saveAndSettle();
        expect(mockUpsert).not.toHaveBeenCalled();
        const before = reads();
        fireEvent.press(screen.getByText('Save without checking'));
        await waitFor(() => expect(mockUpsert).toHaveBeenCalledTimes(1));
        expect(reads()).toBe(before);
        expect(savedRow('Housing')).toBe(1000);
    });

    test('a failed refresh is not an acceptance: once reads work, a change made meanwhile is still reviewed', async () => {
        await acceptShortfall();
        mockFailTable = 'profiles';
        await saveAndSettle();
        mockFailTable = null;
        tables().profiles = { ...tables().profiles, monthly_income: 900 };
        await saveAndSettle();
        expect(mockUpsert).not.toHaveBeenCalled();
        expect(screen.getByText('Your income is now £900.00 a month, not £2,300.00.')).toBeTruthy();
    });

    test('an acceptance with time passing (11 minutes): checked against what was accepted, saved when nothing changed', async () => {
        await acceptShortfall();
        jest.spyOn(Date, 'now').mockReturnValue(Date.now() + 11 * 60 * 1000);
        await saveAndSettle();
        await waitFor(() => expect(mockUpsert).toHaveBeenCalledTimes(1));
    });

    test('an acceptance with time passing and a changed income: reviewed, nothing written', async () => {
        await acceptShortfall();
        jest.spyOn(Date, 'now').mockReturnValue(Date.now() + 11 * 60 * 1000);
        tables().profiles = { ...tables().profiles, monthly_income: 1900 };
        await saveAndSettle();
        expect(mockUpsert).not.toHaveBeenCalled();
        expect(screen.getByText('Your income is now £1,900.00 a month, not £2,300.00.')).toBeTruthy();
    });

    test('every suggested line typed over after accepting: the form is the user\'s own and saves without a check', async () => {
        await acceptShortfall();
        fireEvent.changeText(field('Housing'), '990');
        fireEvent.changeText(field('Bills'), '160');
        fireEvent.changeText(field('Savings'), '120');
        tables().profiles = { ...tables().profiles, monthly_income: 900 };
        const before = reads();
        save();
        await waitFor(() => expect(mockUpsert).toHaveBeenCalledTimes(1));
        expect(reads()).toBe(before);
        expect(savedRow('Housing')).toBe(990);
    });

    test('repeated taps on Save after a change: one read, one review, no write', async () => {
        await acceptShortfall();
        tables().profiles = { ...tables().profiles, monthly_income: 900 };
        const before = reads();
        save();
        save();
        await waitFor(() => expect(reads()).toBe(before + 1));
        await act(async () => { await new Promise(r => setTimeout(r, 30)); });
        expect(reads()).toBe(before + 1);
        expect(mockUpsert).not.toHaveBeenCalled();
        expect(screen.getAllByText('Your income is now £900.00 a month, not £2,300.00.')).toHaveLength(1);
    });

    test('repeated taps on Save with nothing changed: one read, one write', async () => {
        await acceptShortfall();
        const before = reads();
        save();
        save();
        await waitFor(() => expect(mockUpsert).toHaveBeenCalledTimes(1));
        await act(async () => { await new Promise(r => setTimeout(r, 30)); });
        expect(reads()).toBe(before + 1);
        expect(mockUpsert).toHaveBeenCalledTimes(1);
    });

    test('Use updated limits, then a later income change: reviewed, nothing written', async () => {
        await applySuggestion();
        tables().obligations = tables().obligations.map(o => (o.id === 'o2' ? { ...o, total_amount: 150 } : o));
        await saveAndSettle();
        expect(screen.getByText('£150.00 → £180.00')).toBeTruthy();
        fireEvent.press(screen.getByText('Use updated limits'));
        expect(field('Bills').props.value).toBe('180');
        tables().profiles = { ...tables().profiles, monthly_income: 900 };
        await saveAndSettle();
        expect(mockUpsert).not.toHaveBeenCalled();
        expect(screen.getByText('Your income is now £900.00 a month, not £2,300.00.')).toBeTruthy();
    });

    test('Use updated limits, nothing else changed: Save reads once and saves the updated line', async () => {
        await applySuggestion();
        tables().obligations = tables().obligations.map(o => (o.id === 'o2' ? { ...o, total_amount: 150 } : o));
        await saveAndSettle();
        fireEvent.press(screen.getByText('Use updated limits'));
        await saveAndSettle();
        await waitFor(() => expect(mockUpsert).toHaveBeenCalledTimes(1));
        expect(savedRow('Bills')).toBe(180);
    });

    test('Keep mine, then the same suggestion again: no loop; the suggestion moving again is shown', async () => {
        await applySuggestion();
        tables().obligations = tables().obligations.map(o => (o.id === 'o2' ? { ...o, total_amount: 150 } : o));
        await saveAndSettle();
        fireEvent.press(screen.getByText('Keep mine'));
        // Council tax up again, £150 → £170: Bills would now be £200, not the £180 declined.
        tables().obligations = tables().obligations.map(o => (o.id === 'o2' ? { ...o, total_amount: 170 } : o));
        await saveAndSettle();
        expect(mockUpsert).not.toHaveBeenCalled();
        expect(screen.getByText('£150.00 → £200.00')).toBeTruthy();
        fireEvent.press(screen.getByText('Keep mine'));
        // Nothing new: saved as kept.
        await saveAndSettle();
        await waitFor(() => expect(mockUpsert).toHaveBeenCalledTimes(1));
        expect(savedRow('Bills')).toBe(150);
    });
});
