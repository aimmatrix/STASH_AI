/**
 * Free-Pro pilot: the bill-side `meaningful_return` call sites (EXPERIMENT.md §6).
 *
 * A bill confirmed, edited or marked paid is a completed money action, noted through
 * lib/access/accessNotes only AFTER the write succeeded; a refused or failed write is
 * not a return. (The scan, plan, budget, statement and approved-action sites are
 * covered next to their own screens: scanExpensesPilotGate, usePlanWeek,
 * editBudgetModal, statementBackfillJourney, actionProposalCard, subscriptionEdit,
 * quickSubscriptionModal. The once-a-day / after-first-value rules: accessMilestones.)
 */

const mockNoteReturn = jest.fn();
jest.mock('../lib/access/accessNotes', () => ({ noteReturnAction: (...a: unknown[]) => mockNoteReturn(...a) }));
jest.mock('../lib/access/accessGateRegistry', () => ({
    accessBlocks: () => false,
    openAccessFor: jest.fn(),
}));
jest.mock('../lib/obligationNotifications', () => ({
    DEFAULT_OBLIGATION_LEAD_DAYS: [3, 1],
    normalizeLeadDays: (d: number[]) => d,
    scheduleObligationReminders: jest.fn(async () => {}),
    cancelObligationReminders: jest.fn(async () => {}),
}));
jest.mock('../lib/subscriptionNotifications', () => ({ scheduleSubscriptionReminder: jest.fn(async () => {}) }));
jest.mock('../lib/subscriptionEvents', () => ({ notifySubscriptionsChanged: jest.fn() }));
jest.mock('../lib/analytics', () => ({ track: jest.fn(), Analytics: { subscriptionDetected: jest.fn() } }));

// Every table call resolves to the same configurable answer; `single()` and a bare await both work.
const mockDb: { error: { message: string } | null; row: Record<string, unknown> } = { error: null, row: {} };
jest.mock('../lib/supabase', () => {
    const answer = () => ({ data: mockDb.row, error: mockDb.error });
    const chain: Record<string, unknown> = {};
    for (const m of ['select', 'insert', 'update', 'delete', 'eq', 'order', 'neq', 'in', 'limit']) chain[m] = () => chain;
    chain.single = () => Promise.resolve(answer());
    chain.maybeSingle = () => Promise.resolve(answer());
    chain.then = (resolve: (v: unknown) => void, reject: (e: unknown) => void) => Promise.resolve(answer()).then(resolve, reject);
    return {
        supabase: {
            from: () => chain,
            rpc: () => Promise.resolve({ data: null, error: null }),
            auth: {
                getUser: async () => ({ data: { user: { id: 'u1' } } }),
                getSession: async () => ({ data: { session: { user: { id: 'u1' } } } }),
            },
        },
    };
});

import { act, renderHook, waitFor } from '@testing-library/react-native';
import { useObligations } from '../hooks/useObligations';
import { markBnplInstallmentPaid } from '../lib/subscriptionBilling';

const OBLIGATION_ROW = {
    id: 'o1', user_id: 'u1', name: 'Rent', total_amount: 900, currency_code: 'GBP', frequency: 'monthly',
    next_due_date: '2026-11-01', is_active: true, reminders_enabled: true, reminder_lead_days: [3, 1],
    associated_pot_id: null, created_at: '2026-10-01T00:00:00Z',
};

beforeEach(() => {
    jest.clearAllMocks();
    mockDb.error = null;
    mockDb.row = { ...OBLIGATION_ROW };
});

async function mounted() {
    const hook = renderHook(() => useObligations());
    await waitFor(() => expect(hook.result.current.loading).toBe(false));
    mockNoteReturn.mockClear();
    return hook.result;
}

describe('useObligations notes a bill_reviewed return only after the write landed', () => {
    const input = { name: 'Rent', total_amount: 900, frequency: 'monthly' as const, next_due_date: '2026-11-01' };

    it('a confirmed bill', async () => {
        const hook = await mounted();
        let created: unknown;
        await act(async () => { created = await hook.current.createObligation(input); });
        expect(created).toBeTruthy();
        expect(mockNoteReturn).toHaveBeenCalledTimes(1);
        expect(mockNoteReturn).toHaveBeenCalledWith('u1', 'bill_reviewed');
    });

    it('an edited bill', async () => {
        const hook = await mounted();
        let ok = false;
        await act(async () => { ok = await hook.current.updateObligation('o1', { total_amount: 950 }); });
        expect(ok).toBe(true);
        expect(mockNoteReturn).toHaveBeenCalledTimes(1);
        expect(mockNoteReturn).toHaveBeenCalledWith('u1', 'bill_reviewed');
    });

    it('a failed create or edit is not a return', async () => {
        const hook = await mounted();
        mockDb.error = { message: 'permission denied' };
        let created: unknown = 'unset';
        let ok = true;
        await act(async () => {
            created = await hook.current.createObligation(input);
            ok = await hook.current.updateObligation('o1', { total_amount: 950 });
        });
        expect(created).toBeNull();
        expect(ok).toBe(false);
        expect(mockNoteReturn).not.toHaveBeenCalled();
    });
});

describe('markBnplInstallmentPaid', () => {
    const sub = {
        id: 's1', merchant: 'Klarna sofa', name: 'Klarna sofa', amount: 50, cycle: 'monthly', billing_day: 12,
        next_billing_date: '2026-11-12', is_active: true, is_bnpl: true, bnpl_installment_count: 4, bnpl_installments_paid: 1,
    } as never;

    it('a payment marked paid is a bill_reviewed return', async () => {
        const adv = await markBnplInstallmentPaid(sub);
        expect(adv).toMatchObject({ paid: 2, isComplete: false });
        expect(mockNoteReturn).toHaveBeenCalledTimes(1);
        expect(mockNoteReturn).toHaveBeenCalledWith('u1', 'bill_reviewed');
    });

    it('a failed write is not a return', async () => {
        mockDb.error = { message: 'boom' };
        expect(await markBnplInstallmentPaid(sub)).toBeNull();
        expect(mockNoteReturn).not.toHaveBeenCalled();
    });
});
