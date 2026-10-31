/**
 * A dashboard Rebalance proposal opened in the budget editor
 * (proposedCategoryLimits) was saved with no fresh read. It is as old as the
 * card's last refresh, which can be days for a dashboard left open, so a
 * changed income, goal or bill since then was saved unseen. Now, while the
 * proposal is in the form, every Save builds it again from fresh data
 * (lib/rebalanceProposal, the card's own build) and compares it with what it
 * said, or what the user last accepted, as Save does for a suggestion (S1).
 *
 * The REAL editor, pipeline, loader and restructure engine behind a fake
 * Supabase; the learned baselines come from the server's own computeBaselines +
 * attachSpendingForecasts over the same transactions. Synthetic values only.
 */
import React from 'react';
import { AccessibilityInfo } from 'react-native';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { EditBudgetModal } from '../components/EditBudgetModal';
import { buildRebalanceFromFreshData, type RebalanceCheckState } from '../lib/rebalanceProposal';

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
let mockFailTable: string | null = null;
/** Baselines the server returns instead of computing them (null = compute). */
let mockBaselines: unknown[] | null = null;
const mockUpsert = jest.fn();
const mockCalls: string[] = [];

jest.mock('../lib/supabase', () => {
    const chain = (result: () => unknown) => {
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
                    return {
                        ...chain(() => ({ data: mockSaved, error: null })),
                        upsert: (...args: unknown[]) => { mockUpsert(...args); return Promise.resolve({ error: null }); },
                        delete: () => ({ eq: () => ({ in: () => Promise.resolve({ error: null }) }) }),
                    };
                }
                return chain(() => (mockFailTable === table
                    ? { data: null, error: { message: 'unavailable' } }
                    : { data: mockTables[table] ?? [], error: null }));
            },
            rpc: jest.fn(),
        },
    };
});
// The server's learned baselines, computed from what is in the fake database now.
jest.mock('../lib/financialPersonality', () => ({
    fetchFinancialPersonality: async () => {
        if (mockBaselines) return { baselines: mockBaselines };
        const { attachSpendingForecasts, computeBaselines } = jest.requireActual('../supabase/functions/_shared/personality');
        const txns = (mockTables.transactions ?? []) as never[];
        const now = new Date().toISOString();
        const base = computeBaselines(txns, now);
        return { baselines: attachSpendingForecasts(txns, now, base.baselines, base.monthsObserved) };
    },
    fetchPersonalityDrift: async () => [],
}));
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1', created_at: new Date(Date.now() - 200 * DAY).toISOString() } }) }));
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

/** Three months of £300 food and £1,000 rent (its bill tracked); £2,000 income. */
function household() {
    const transactions = [];
    for (let m = 3; m >= 1; m--) {
        for (const d of [3, 10, 17, 24]) transactions.push(txn(monthsAgo(m, d), 'Food', 75, 'Grocer'));
        transactions.push(txn(monthsAgo(m, 1), 'Housing', 1000, 'Flat payment'));
    }
    return {
        profiles: { monthly_income: 2000, next_payday: iso(20), pay_day: null, pay_frequency: 'monthly', manual_wallet_balance: 0, wallet_balance: 0 },
        transactions,
        subscriptions: [] as Record<string, unknown>[],
        obligations: [
            { id: 'o1', name: 'Flat payment', total_amount: 1000, currency_code: 'GBP', frequency: 'monthly', next_due_date: iso(10), is_active: true, associated_pot_id: null },
        ] as Record<string, unknown>[],
        bank_accounts: [], goals: [] as Record<string, unknown>[], recurring_payments: [], pots: [], planned_cashflows: [],
    };
}
const tables = () => mockTables as ReturnType<typeof household>;
const SAVED = { Food: 50, Housing: 1000, Savings: 50 };

/** The proposal as the card builds it, from the same fake database. */
async function cardProposal() {
    const built = await buildRebalanceFromFreshData({
        userId: 'u1', now: new Date(), currencyCode: 'GBP', currencySymbol: '£',
        currentBudgets: SAVED, monthlyIncome: 2000, goals: async () => [],
    });
    if (built.kind !== 'proposal') throw new Error(`no proposal: ${built.kind}`);
    return built;
}

async function openWithProposal(opts: { check?: boolean; limits?: (limits: Record<string, number>) => Record<string, number> } = {}) {
    const { proposal, check } = await cardProposal();
    const props = {
        visible: true, onClose: jest.fn(), currencySymbol: '£', currencyCode: 'GBP',
        onUpdateBudget: jest.fn(async () => true), onSaved: jest.fn(),
        proposedCategoryLimits: opts.limits ? opts.limits(proposal.proposedLimits) : proposal.proposedLimits,
        proposalRationale: proposal.reason,
        proposalCheck: opts.check === false ? undefined : check,
    };
    render(<EditBudgetModal {...props} />);
    const food = Math.round(props.proposedCategoryLimits.Food);
    await waitFor(() => expect(field('Food').props.value).toBe(String(food)));
    mockCalls.length = 0;
    return { props, proposal, check };
}
const field = (category: string) => screen.getByLabelText(`${category} monthly budget limit, in £`);
const reads = () => mockCalls.filter(t => t === 'obligations').length;
const savedRow = (category: string) =>
    (mockUpsert.mock.calls[0][0] as { category_name: string; monthly_limit: number }[]).find(r => r.category_name === category)?.monthly_limit;
const save = () => fireEvent.press(screen.getByLabelText('Save budget'));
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
    mockSaved = Object.entries(SAVED).map(([category_name, monthly_limit]) => ({ category_name, monthly_limit }));
    mockFailTable = null;
    mockBaselines = null;
    mockCalls.length = 0;
});

describe('the fixture', () => {
    it('is a warranted proposal that changes Food (groceries run £300, the limit is £50)', async () => {
        const { proposal, check } = await cardProposal();
        expect(proposal.warranted).toBe(true);
        expect(proposal.proposedLimits.Food).toBeGreaterThan(SAVED.Food);
        expect(check).toMatchObject<Partial<RebalanceCheckState>>({ income: 2000, goalsNeed: 0, overIncome: false, unresolved: [] });
    });
});

describe('Save builds the Rebalance proposal again first', () => {
    test('nothing changed: one fresh read, the proposal is saved as shown', async () => {
        const { props, proposal } = await openWithProposal();
        await saveAndSettle();
        await waitFor(() => expect(mockUpsert).toHaveBeenCalledTimes(1));
        expect(screen.queryByText('Check before saving')).toBeNull();
        expect(savedRow('Food')).toBe(Math.round(proposal.proposedLimits.Food));
        expect(props.onClose).toHaveBeenCalled();
    });

    test('income lowered since the card built it: shown, nothing written; keeping it is a deliberate save', async () => {
        await openWithProposal();
        tables().profiles = { ...tables().profiles, monthly_income: 1500 };
        const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
        await saveAndSettle();
        expect(mockUpsert).not.toHaveBeenCalled();
        expect(screen.getByText('Your income is now £1,500.00 a month, not £2,000.00.')).toBeTruthy();
        expect(announce).toHaveBeenCalled();
        fireEvent.press(screen.getByText(/^Keep (these limits|mine)$/));
        expect(mockUpsert).not.toHaveBeenCalled();
        await saveAndSettle();
        await waitFor(() => expect(mockUpsert).toHaveBeenCalledTimes(1));
    });

    test('a new bill since the card built it: the moved line is shown, Use updated limits fills it, Save saves it', async () => {
        const { proposal } = await openWithProposal();
        tables().obligations = [
            ...tables().obligations,
            { id: 'o2', name: 'Council tax', total_amount: 120, currency_code: 'GBP', frequency: 'monthly', next_due_date: iso(12), is_active: true, associated_pot_id: null },
        ];
        await saveAndSettle();
        expect(mockUpsert).not.toHaveBeenCalled();
        expect(screen.getByText('These suggestions have changed')).toBeTruthy();
        const was = Math.round(proposal.proposedLimits.Bills ?? 0);
        expect(screen.getByText(`£${was}.00 → £${was + 120}.00`)).toBeTruthy();
        fireEvent.press(screen.getByText('Use updated limits'));
        expect(field('Bills').props.value).toBe(String(was + 120));
        await saveAndSettle();
        await waitFor(() => expect(mockUpsert).toHaveBeenCalledTimes(1));
        expect(savedRow('Bills')).toBe(was + 120);
    });

    test('a new dated goal: its need is shown before any write', async () => {
        await openWithProposal();
        tables().goals = [{ id: 'g1', user_id: 'u1', target_amount: 1200, current_amount: 0, target_date: iso(183), is_shared: false, currency_code: 'GBP', archived_at: null }];
        await saveAndSettle();
        expect(mockUpsert).not.toHaveBeenCalled();
        expect(screen.getByText(/^Your goals now need £\d+\.\d\d a month, not £0\.00\.$/)).toBeTruthy();
    });

    test('a bill that cannot be converted appears: named, nothing written', async () => {
        await openWithProposal();
        tables().subscriptions = [{ id: 's2', name: 'Streaming', merchant: 'Streaming', amount: 20, cycle: 'monthly', next_billing_date: iso(9), is_active: true, is_sample: false, currency_code: 'EUR', category: 'Subscriptions' }];
        await saveAndSettle();
        expect(mockUpsert).not.toHaveBeenCalled();
        expect(screen.getByText(/^Some bills need checking: Streaming\./)).toBeTruthy();
    });

    test('a read fails: nothing written, Save without checking is the deliberate way past', async () => {
        await openWithProposal();
        mockFailTable = 'obligations';
        await saveAndSettle();
        expect(mockUpsert).not.toHaveBeenCalled();
        expect(screen.getByText(/We couldn't check these suggestions/)).toBeTruthy();
        fireEvent.press(screen.getByText('Save without checking'));
        await waitFor(() => expect(mockUpsert).toHaveBeenCalledTimes(1));
    });

    test('an accepted change does not loop: Keep, then Save reads once and saves', async () => {
        await openWithProposal();
        tables().profiles = { ...tables().profiles, monthly_income: 1800 };
        await saveAndSettle();
        expect(screen.getByText('Your income is now £1,800.00 a month, not £2,000.00.')).toBeTruthy();
        fireEvent.press(screen.getByText(/^Keep (these limits|mine)$/));
        await saveAndSettle();
        await waitFor(() => expect(mockUpsert).toHaveBeenCalledTimes(1));
        expect(screen.queryByText(/Your income is now/)).toBeNull();
    });

    test('every proposed line typed over: the form is the user\'s own, saved with no read', async () => {
        const { proposal } = await openWithProposal();
        for (const [category, amount] of Object.entries(proposal.proposedLimits)) {
            if (Math.round(amount) !== Math.round((SAVED as Record<string, number>)[category] ?? 0)) fireEvent.changeText(field(category), String(Math.round(amount) + 7));
        }
        tables().profiles = { ...tables().profiles, monthly_income: 1500 };
        save();
        await waitFor(() => expect(mockUpsert).toHaveBeenCalledTimes(1));
        expect(reads()).toBe(0);
    });

    test('a pre-filled form without a proposal check (the weekly report\'s one cap) saves as before, with no read', async () => {
        await openWithProposal({ check: false });
        tables().profiles = { ...tables().profiles, monthly_income: 1500 };
        save();
        await waitFor(() => expect(mockUpsert).toHaveBeenCalledTimes(1));
        expect(reads()).toBe(0);
    });

    // Independent review of PR #198, findings 2–4.
    test('pennies of drift across a half are not a change: £300.50 on the card (form £301), £300.48 now → saves, no review', async () => {
        for (const t of tables().transactions) if (t.category === 'Food') t.amount = -75.12;
        await openWithProposal({ limits: (limits) => ({ ...limits, Food: 300.5 }) });
        await saveAndSettle();
        await waitFor(() => expect(mockUpsert).toHaveBeenCalledTimes(1));
        expect(screen.queryByText('These suggestions have changed')).toBeNull();
        expect(savedRow('Food')).toBe(301);
    });

    test('a bill that cannot be checked beside a goal that cannot be converted: the bill is named, not a failed check', async () => {
        await openWithProposal();
        tables().subscriptions = [{ id: 's2', name: 'Streaming', merchant: 'Streaming', amount: 20, cycle: 'monthly', next_billing_date: iso(9), is_active: true, is_sample: false, currency_code: 'EUR', category: 'Subscriptions' }];
        tables().goals = [{ id: 'g1', user_id: 'u1', target_amount: 1200, current_amount: 0, target_date: iso(183), is_shared: false, currency_code: 'EUR', archived_at: null }];
        await saveAndSettle();
        expect(mockUpsert).not.toHaveBeenCalled();
        expect(screen.getByText(/^Some bills need checking: Streaming\./)).toBeTruthy();
        expect(screen.queryByText(/We couldn't check these suggestions/)).toBeNull();
    });

    test('a rebuild with no learned spending left is a failed check, never "→ £0" lines', async () => {
        await openWithProposal();
        mockBaselines = [{ category: 'Food', mean_monthly: 0, sample_count: 3 }];
        await saveAndSettle();
        expect(mockUpsert).not.toHaveBeenCalled();
        expect(screen.getByText(/We couldn't check these suggestions/)).toBeTruthy();
        expect(screen.queryByText(/→ £0\.00/)).toBeNull();
    });
});
