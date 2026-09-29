jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
/**
 * ActionProposalCard — the card Atlas's proposed action renders as, and the
 * only place a model-suggested money action actually gets written.
 *
 * Covers every proposal kind end to end: the card shows the exact numbers it
 * will write, Confirm drives the right write path per kind, and a successful
 * write flips the card into its "done" state and calls onCompleted. Dismiss
 * never writes anything and unmounts the card.
 *
 * v2 kinds: several logs at once (one idempotent RPC per row, and a retry
 * finishes only what is missing), a category budget (canonicalised, upserted
 * on user_id + category_name), and delete / edit of one transaction (scoped to
 * id AND user_id, and refused when the row no longer matches the card).
 */
import React from 'react';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';

const mockInsert = jest.fn();
const mockPlanAction = jest.fn();
const mockLogManual = jest.fn();
const mockTxnRead = jest.fn();
const mockTxnReadEqs: unknown[][] = [];
const mockBudgetUpsert = jest.fn();
const mockBudgetRead = jest.fn();
const mockProfileRead = jest.fn();
const mockProfileUpdate = jest.fn();
const mockDeleteTransaction = jest.fn();
const mockEditTransactionAmount = jest.fn();
const mockAfterExpenseLogged = jest.fn();
const mockTrackTransactionLogged = jest.fn();
const mockDashboardInvalidate = jest.fn();
const mockCanCreateGoal = jest.fn();
jest.mock('../lib/goals', () => ({ emitGoalsChanged: jest.fn() }));
const mockPotsInsert = jest.fn();
const mockPotsDelete = jest.fn();
const mockCanCreatePot = jest.fn();
const mockGetManualWalletBalance = jest.fn();
const mockMoveMoneyToPot = jest.fn();
const mockSaveToGoal = jest.fn();
const mockMaybeSweepRoundup = jest.fn();
const mockTransactionLogged = jest.fn();
const mockPotCreated = jest.fn();

jest.mock('../lib/i18n/translationStore', () => ({
    getActiveTranslationLanguage: () => 'en',
    subscribeActiveLanguage: () => () => undefined,
    translateUiString: (value: string) => value,
    fillTokens: (template: string, vars: Record<string, string>) =>
        Object.entries(vars).reduce((acc, [k, v]) => acc.split(k).join(v), template),
}));

jest.mock('../lib/supabase', () => ({
    supabase: {
        rpc: (name: string, args: unknown) => (name === 'log_manual_transaction'
            ? mockLogManual(args)
            : mockPlanAction(name, args)),
        from: (table: string) => {
            if (table === 'transactions') {
                // insert: never used by the card any more (logs go through the
                // RPC), kept so a regression shows up as a call, not a crash.
                // select...eq...eq...maybeSingle: the delete/edit re-read.
                const chain = {
                    eq: (...a: unknown[]) => { mockTxnReadEqs.push(a); return chain; },
                    maybeSingle: () => mockTxnRead(),
                };
                return { insert: (...a: unknown[]) => mockInsert(...a), select: () => chain };
            }
            if (table === 'category_budgets') {
                return {
                    upsert: (...a: unknown[]) => mockBudgetUpsert(...a),
                    select: () => ({ eq: (...a: unknown[]) => mockBudgetRead(...a) }),
                };
            }
            if (table === 'profiles') {
                // Reads and the monthly_budget sync. There is deliberately no
                // upsert here: a client upsert on profiles is 42501.
                return {
                    select: () => ({ eq: () => ({ maybeSingle: () => mockProfileRead() }) }),
                    update: (patch: unknown) => ({ eq: (...a: unknown[]) => mockProfileUpdate(patch, ...a) }),
                };
            }
            if (table === 'pots') {
                return {
                    insert: (...a: unknown[]) => mockPotsInsert(...a),
                    delete: () => ({ eq: (...a: unknown[]) => mockPotsDelete(...a) }),
                };
            }
            throw new Error(`unexpected table ${table}`);
        },
    },
}));

jest.mock('../lib/subscription', () => ({
    canCreateGoal: (...a: unknown[]) => mockCanCreateGoal(...a),
    canCreatePot: (...a: unknown[]) => mockCanCreatePot(...a),
}));

jest.mock('../lib/wallet', () => ({
    getManualWalletBalance: (...a: unknown[]) => mockGetManualWalletBalance(...a),
    moveMoneyToPot: (...a: unknown[]) => mockMoveMoneyToPot(...a),
}));

jest.mock('../hooks/useGoalWithdrawals', () => ({
    useGoalWithdrawals: () => ({ saveToGoal: (...a: unknown[]) => mockSaveToGoal(...a) }),
}));

jest.mock('../lib/roundupSweep', () => ({
    maybeSweepRoundup: (...a: unknown[]) => mockMaybeSweepRoundup(...a),
}));

jest.mock('../lib/analytics', () => ({
    Analytics: {
        transactionLogged: (...a: unknown[]) => mockTransactionLogged(...a),
        potCreated: (...a: unknown[]) => mockPotCreated(...a),
    },
}));

jest.mock('../lib/transactionEdit', () => ({
    ...jest.requireActual('../lib/transactionEdit'),
    deleteTransaction: (...a: unknown[]) => mockDeleteTransaction(...a),
    editTransactionAmount: (...a: unknown[]) => mockEditTransactionAmount(...a),
}));

jest.mock('../lib/afterExpenseLogged', () => ({
    afterExpenseLogged: (...a: unknown[]) => mockAfterExpenseLogged(...a),
    trackTransactionLogged: (...a: unknown[]) => mockTrackTransactionLogged(...a),
}));

jest.mock('../lib/offlineEvents', () => ({
    emitDashboardInvalidate: (...a: unknown[]) => mockDashboardInvalidate(...a),
}));

jest.mock('expo-haptics', () => ({
    notificationAsync: jest.fn().mockResolvedValue(undefined),
    NotificationFeedbackType: { Success: 'success' },
}));

import ActionProposalCard from '../components/chat/ActionProposalCard';
import type { ActionProposal } from '../lib/api/geminiWrapper';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { __resetAppliedProposalsForTests } from '../lib/appliedProposals';

const GOALS = [{ id: 'goal-1', name: 'Holiday' }];

function setup(proposal: ActionProposal, extra?: { onCompleted?: jest.Mock; onDismiss?: jest.Mock }) {
    const onCompleted = extra?.onCompleted ?? jest.fn();
    const onDismiss = extra?.onDismiss ?? jest.fn();
    const utils = render(
        <ActionProposalCard
            proposal={proposal}
            userId="user-1"
            proposalRef="msg-1"
            currencyCode="GBP"
            goals={GOALS}
            onCompleted={onCompleted}
            onDismiss={onDismiss}
        />,
    );
    return { ...utils, onCompleted, onDismiss };
}

beforeEach(async () => {
    jest.clearAllMocks();
    __resetAppliedProposalsForTests();
    await AsyncStorage.clear();
    mockTxnReadEqs.length = 0;
    mockPlanAction.mockResolvedValue({ data: { id: 'pot-1' }, error: null });
    mockCanCreateGoal.mockResolvedValue(true);
    mockLogManual.mockResolvedValue({ data: { transaction_id: 'txn-new', inserted: true, new_wallet_balance: 0 }, error: null });
    mockBudgetUpsert.mockResolvedValue({ error: null });
    mockBudgetRead.mockResolvedValue({ data: [{ category_name: 'Transport', monthly_limit: 100 }], error: null });
    mockProfileRead.mockResolvedValue({ data: { monthly_budget: 100 }, error: null });
    mockProfileUpdate.mockResolvedValue({ error: null });
    mockDeleteTransaction.mockResolvedValue({});
    mockEditTransactionAmount.mockResolvedValue({});
});

describe('ActionProposalCard — log_transaction', () => {
    const proposal: ActionProposal = {
        kind: 'log_transaction',
        amount: 200,
        type: 'income',
        description: 'Top up',
        category: 'Other',
    };

    it('renders the description, category and amount', () => {
        const { getByText } = setup(proposal);
        expect(getByText('Top up')).toBeTruthy();
        expect(getByText('Other')).toBeTruthy();
        expect(getByText(/200/)).toBeTruthy();
    });

    it('confirm logs through log_manual_transaction (row + wallet together) and lands on done', async () => {
        const { getByLabelText, getByText, onCompleted } = setup(proposal);

        fireEvent.press(getByLabelText('Confirm'));

        await waitFor(() => expect(getByText('Logged to your spending.')).toBeTruthy());
        expect(mockLogManual).toHaveBeenCalledWith(
            expect.objectContaining({
                p_user_id: 'user-1',
                p_amount: 200,
                p_type: 'income',
                p_merchant: 'Top up',
                p_category: 'Other',
                // One key per card, from the message id: a second confirm is a no-op.
                p_external_id: 'local:msg-1',
            }),
        );
        expect(mockInsert).not.toHaveBeenCalled();
        // Income is not "logging your spending": no streak / reminder effects.
        expect(mockAfterExpenseLogged).not.toHaveBeenCalled();
        expect(mockTrackTransactionLogged).toHaveBeenCalledWith(expect.objectContaining({ surface: 'atlas_proposal' }));
        expect(onCompleted).toHaveBeenCalled();
    });

    it('an expense is signed negative and runs afterExpenseLogged under the atlas surface', async () => {
        const { getByLabelText, getByText } = setup({ ...proposal, type: 'expense', description: 'Tesco', category: 'Food', amount: 12.5 });

        fireEvent.press(getByLabelText('Confirm'));

        await waitFor(() => expect(getByText('Logged to your spending.')).toBeTruthy());
        expect(mockLogManual).toHaveBeenCalledWith(expect.objectContaining({ p_amount: -12.5, p_type: 'expense' }));
        expect(mockAfterExpenseLogged).toHaveBeenCalledWith('user-1', {
            id: 'txn-new', amount: 12.5, currency: 'GBP', merchant: 'Tesco', category: 'Food',
        }, 'atlas_proposal');
        expect(mockDashboardInvalidate).toHaveBeenCalled();
    });

    it('a replay of an already-logged row (inserted:false) is done but runs no effects twice', async () => {
        mockLogManual.mockResolvedValue({ data: { transaction_id: 'txn-old', inserted: false }, error: null });
        const { getByLabelText, getByText } = setup({ ...proposal, type: 'expense' });

        fireEvent.press(getByLabelText('Confirm'));

        await waitFor(() => expect(getByText('Logged to your spending.')).toBeTruthy());
        expect(mockAfterExpenseLogged).not.toHaveBeenCalled();
    });

    it('an RPC error shows the retry message, not done', async () => {
        mockLogManual.mockResolvedValue({ data: null, error: { message: 'boom' } });
        const { getByLabelText, getByText, onCompleted } = setup(proposal);

        fireEvent.press(getByLabelText('Confirm'));

        await waitFor(() => expect(getByText("That didn't work. Try again.")).toBeTruthy());
        expect(onCompleted).not.toHaveBeenCalled();
    });

    it('dismiss calls onDismiss and unmounts the card without writing', () => {
        const { getByLabelText, queryByText, onDismiss } = setup(proposal);

        fireEvent.press(getByLabelText('Dismiss suggestion'));

        expect(onDismiss).toHaveBeenCalled();
        expect(mockInsert).not.toHaveBeenCalled();
        expect(queryByText('Top up')).toBeNull();
    });
});

describe('ActionProposalCard — create_pot', () => {
    const proposal: ActionProposal = {
        kind: 'create_pot',
        name: 'Japan',
        initial_amount: null,
    };

    it('renders the pot name, and no target row (pots have no target column)', () => {
        const { getByText, queryByText } = setup(proposal);
        expect(getByText('Japan')).toBeTruthy();
        expect(queryByText('Target')).toBeNull();
    });

    it('confirm creates the pot and reaches the done state', async () => {
        mockCanCreatePot.mockResolvedValue(true);
        mockPotsInsert.mockReturnValue({
            select: () => ({
                single: () => Promise.resolve({ data: { id: 'pot-1' }, error: null }),
            }),
        });
        const { getByLabelText, getByText, onCompleted } = setup(proposal);

        fireEvent.press(getByLabelText('Confirm'));

        await waitFor(() => expect(getByText('Pot created.')).toBeTruthy());
        expect(mockPlanAction).toHaveBeenCalledWith('atlas_apply_plan_action', { p_reference: 'msg-1', p_action: proposal, p_currency: 'GBP' });
        // No initial_amount → never touches the wallet transfer.
        expect(mockMoveMoneyToPot).not.toHaveBeenCalled();
        expect(onCompleted).toHaveBeenCalled();
    });

    it('shows an error instead of done when the pot limit is hit', async () => {
        mockCanCreatePot.mockResolvedValue(false);
        const { getByLabelText, getByText, onCompleted } = setup(proposal);

        fireEvent.press(getByLabelText('Confirm'));

        await waitFor(() => expect(getByText('You have reached your pot limit.')).toBeTruthy());
        expect(mockPotsInsert).not.toHaveBeenCalled();
        expect(onCompleted).not.toHaveBeenCalled();
    });
});

describe('ActionProposalCard — contribute_to_goal', () => {
    const proposal: ActionProposal = {
        kind: 'contribute_to_goal',
        goal_name: 'Holiday',
        amount: 50,
    };

    it('renders the goal name and amount', () => {
        const { getByText } = setup(proposal);
        expect(getByText('Holiday')).toBeTruthy();
        expect(getByText(/50/)).toBeTruthy();
    });

    it('confirm matches the goal by name (case/whitespace-insensitive) and saves', async () => {
        mockSaveToGoal.mockResolvedValue({ success: true });
        const { getByLabelText, getByText, onCompleted } = setup(proposal);

        fireEvent.press(getByLabelText('Confirm'));

        await waitFor(() => expect(getByText('Added to your goal.')).toBeTruthy());
        expect(mockSaveToGoal).toHaveBeenCalledWith('goal-1', 50, { name: 'Holiday' });
        expect(onCompleted).toHaveBeenCalled();
    });

    it('a confirmed card that remounts (conversation switch, far scroll) stays done: no second contribution', async () => {
        mockSaveToGoal.mockResolvedValue({ success: true });
        const first = setup(proposal);
        fireEvent.press(first.getByLabelText('Confirm'));
        await waitFor(() => expect(first.getByText('Added to your goal.')).toBeTruthy());
        first.unmount();

        const again = setup(proposal);
        await waitFor(() => expect(again.getByText('Added to your goal.')).toBeTruthy());
        expect(again.queryByLabelText('Confirm')).toBeNull();
        expect(mockSaveToGoal).toHaveBeenCalledTimes(1);
    });

    it('a confirmed card is still done after an app restart (stored on the device)', async () => {
        mockSaveToGoal.mockResolvedValue({ success: true });
        const first = setup(proposal);
        fireEvent.press(first.getByLabelText('Confirm'));
        await waitFor(() => expect(first.getByText('Added to your goal.')).toBeTruthy());
        first.unmount();
        __resetAppliedProposalsForTests(); // memory gone, storage kept

        const again = setup(proposal);
        await waitFor(() => expect(again.getByText('Added to your goal.')).toBeTruthy());
        expect(again.queryByLabelText('Confirm')).toBeNull();
        expect(mockSaveToGoal).toHaveBeenCalledTimes(1);
    });

    it('shows an inline error and no Confirm button when the goal name has no match', () => {
        const { queryByLabelText, getByText } = setup({
            kind: 'contribute_to_goal',
            goal_name: 'Nonexistent Goal',
            amount: 10,
        });

        expect(getByText("I couldn't find that goal.")).toBeTruthy();
        expect(queryByLabelText('Confirm')).toBeNull();
        expect(mockSaveToGoal).not.toHaveBeenCalled();
    });
});

/**
 * The double-write guard. `disabled` and the `status` check are both React
 * state, which does not update until the next render — so two presses
 * dispatched in the SAME frame both see 'idle' and both run the write.
 * log_transaction survives that on its external_id dedup index; create_pot and
 * contribute_to_goal have no idempotency key at all, so a double-tap would
 * create two pots or debit the wallet twice.
 */
describe('ActionProposalCard — double-tap cannot double-write', () => {
    it('two synchronous presses create exactly one pot', async () => {
        mockCanCreatePot.mockResolvedValue(true);
        mockPotsInsert.mockReturnValue({
            select: () => ({
                single: () => Promise.resolve({ data: { id: 'pot-1' }, error: null }),
            }),
        });
        const { getByLabelText, getByText } = setup({
            kind: 'create_pot',
            name: 'Japan',
            initial_amount: null,
        });

        const confirm = getByLabelText('Confirm');
        // BOTH presses inside ONE act(): React does not flush the `working`
        // state between them, so the second handler still reads status 'idle'
        // and `disabled` is still false — the exact same-frame race a fast
        // double-tap produces on device. Firing them as two separate
        // fireEvent calls would NOT reproduce it (RNTL flushes between them).
        act(() => {
            fireEvent.press(confirm);
            fireEvent.press(confirm);
        });

        await waitFor(() => expect(getByText('Pot created.')).toBeTruthy());
        expect(mockPlanAction).toHaveBeenCalledTimes(1);
        expect(mockCanCreatePot).toHaveBeenCalledTimes(1);
    });

    it('two synchronous presses contribute to a goal exactly once', async () => {
        mockSaveToGoal.mockResolvedValue({ success: true });
        const { getByLabelText, getByText, onCompleted } = setup({
            kind: 'contribute_to_goal',
            goal_name: 'Holiday',
            amount: 50,
        });

        const confirm = getByLabelText('Confirm');
        act(() => {
            fireEvent.press(confirm);
            fireEvent.press(confirm);
        });

        await waitFor(() => expect(getByText('Added to your goal.')).toBeTruthy());
        expect(mockSaveToGoal).toHaveBeenCalledTimes(1);
        expect(onCompleted).toHaveBeenCalledTimes(1);
    });

    it('releases the latch so a FAILED write can still be retried', async () => {
        mockSaveToGoal.mockResolvedValueOnce({ success: false, message: 'Nope.' });
        const { getByLabelText, getByText } = setup({
            kind: 'contribute_to_goal',
            goal_name: 'Holiday',
            amount: 50,
        });

        fireEvent.press(getByLabelText('Confirm'));
        await waitFor(() => expect(getByText('Nope.')).toBeTruthy());

        mockSaveToGoal.mockResolvedValueOnce({ success: true });
        fireEvent.press(getByLabelText('Confirm'));

        await waitFor(() => expect(getByText('Added to your goal.')).toBeTruthy());
        expect(mockSaveToGoal).toHaveBeenCalledTimes(2);
    });
});


describe('Atlas plan actions', () => {
    it('shows the proposed monthly budget before applying it and reports success only after the RPC', async () => {
        const proposal: ActionProposal = { kind: 'update_budget', monthly_budget: 450 };
        const ui = setup(proposal);
        expect(mockPlanAction).not.toHaveBeenCalled();
        fireEvent.press(ui.getByLabelText('Confirm'));
        await waitFor(() => expect(ui.getByText('Monthly budget updated.')).toBeTruthy());
        expect(mockPlanAction).toHaveBeenCalledWith('atlas_apply_plan_action', { p_reference: 'msg-1', p_action: proposal, p_currency: 'GBP' });
    });
    it('creates a goal from the name, target and date agreed in chat', async () => {
        const proposal: ActionProposal = { kind: 'create_goal', name: 'New laptop', target_amount: 800, target_date: '2027-05-01' };
        const ui = setup(proposal);
        expect(ui.getByText('New laptop')).toBeTruthy();
        expect(ui.getByText('2027-05-01')).toBeTruthy();
        fireEvent.press(ui.getByLabelText('Confirm'));
        await waitFor(() => expect(ui.getByText('Goal created.')).toBeTruthy());
        expect(mockPlanAction).toHaveBeenCalledWith('atlas_apply_plan_action', { p_reference: 'msg-1', p_action: proposal, p_currency: 'GBP' });
    });
    it('creates a goal without any client-side write: priority is set inside the RPC', async () => {
        mockPlanAction.mockResolvedValue({ data: { id: 'goal-9' }, error: null });
        const ui = setup({ kind: 'create_goal', name: 'Gig', target_amount: 60, target_date: '2026-10-05' });
        fireEvent.press(ui.getByLabelText('Confirm'));
        await waitFor(() => expect(ui.getByText('Goal created.')).toBeTruthy());
        // The supabase mock throws on any table but the ones the card is allowed
        // to use, so a client write to `goals` would have failed this card.
        expect(mockDashboardInvalidate).toHaveBeenCalledWith('atlas-plan-action');
    });
    it('keeps the same receipt reference on a retry after a lost response', async () => {
        mockPlanAction.mockResolvedValueOnce({ error: { message: 'Network error' } });
        const ui = setup({ kind: 'update_budget', monthly_budget: 200 });
        fireEvent.press(ui.getByLabelText('Confirm'));
        await waitFor(() => expect(ui.getByText("That didn't work. Try again.")).toBeTruthy());
        fireEvent.press(ui.getByLabelText('Confirm'));
        await waitFor(() => expect(ui.getByText('Monthly budget updated.')).toBeTruthy());
        expect(mockPlanAction.mock.calls[0]).toEqual(mockPlanAction.mock.calls[1]);
    });
});

describe('ActionProposalCard — log_transactions (several at once)', () => {
    const proposal: ActionProposal = {
        kind: 'log_transactions',
        items: [
            { amount: 3.2, type: 'expense', description: 'Coffee', category: 'Food' },
            { amount: 2.5, type: 'expense', description: 'Bus', category: 'Transport' },
            { amount: 20, type: 'income', description: 'Refund', category: 'Other' },
        ],
    };

    it('lists every row, income marked with a plus, under one "Log all" button', () => {
        const ui = setup(proposal);
        expect(ui.getByText('Log 3 items')).toBeTruthy();
        expect(ui.getByText('Coffee')).toBeTruthy();
        expect(ui.getByText('Bus')).toBeTruthy();
        expect(ui.getByText(/^\+.*20/)).toBeTruthy();
        expect(ui.getByLabelText('Log all')).toBeTruthy();
    });

    it('logs each row with its own key and runs afterExpenseLogged for the expenses only', async () => {
        let n = 0;
        mockLogManual.mockImplementation(() => Promise.resolve({ data: { transaction_id: `txn-${++n}`, inserted: true }, error: null }));
        const ui = setup(proposal);

        fireEvent.press(ui.getByLabelText('Log all'));

        await waitFor(() => expect(ui.getByText('Logged to your spending.')).toBeTruthy());
        expect(mockLogManual.mock.calls.map((c) => (c[0] as { p_external_id: string }).p_external_id))
            .toEqual(['local:msg-1:0', 'local:msg-1:1', 'local:msg-1:2']);
        expect(mockLogManual.mock.calls.map((c) => (c[0] as { p_amount: number }).p_amount)).toEqual([-3.2, -2.5, 20]);
        expect(mockAfterExpenseLogged).toHaveBeenCalledTimes(2);
        expect(ui.onCompleted).toHaveBeenCalledTimes(1);
    });

    it('a partial failure says how many landed, and the retry sends the same keys', async () => {
        mockLogManual
            .mockResolvedValueOnce({ data: { transaction_id: 'a', inserted: true }, error: null })
            .mockResolvedValueOnce({ data: null, error: { message: 'timeout' } })
            .mockResolvedValueOnce({ data: { transaction_id: 'c', inserted: true }, error: null });
        const ui = setup(proposal);

        fireEvent.press(ui.getByLabelText('Log all'));
        await waitFor(() => expect(ui.getByText('Logged 2 of 3. Try again to finish.')).toBeTruthy());
        expect(ui.onCompleted).not.toHaveBeenCalled();

        // Retry: rows 0 and 2 replay as inserted:false (no double effects), row 1 lands.
        mockLogManual
            .mockResolvedValueOnce({ data: { transaction_id: 'a', inserted: false }, error: null })
            .mockResolvedValueOnce({ data: { transaction_id: 'b', inserted: true }, error: null })
            .mockResolvedValueOnce({ data: { transaction_id: 'c', inserted: false }, error: null });
        fireEvent.press(ui.getByLabelText('Log all'));
        await waitFor(() => expect(ui.getByText('Logged to your spending.')).toBeTruthy());

        const keys = mockLogManual.mock.calls.map((c) => (c[0] as { p_external_id: string }).p_external_id);
        expect(keys.slice(0, 3)).toEqual(keys.slice(3));
        // Coffee (first pass) + Bus (second pass): each expense counted exactly once.
        expect(mockAfterExpenseLogged).toHaveBeenCalledTimes(2);
    });
});

describe('ActionProposalCard — set_category_budget', () => {
    it('states the category and monthly limit, and upserts the canonical row', async () => {
        const ui = setup({ kind: 'set_category_budget', category: 'Food', monthly_limit: 150 });
        expect(ui.getByText('Food')).toBeTruthy();
        expect(ui.getByText(/150.* \/ month/)).toBeTruthy();

        fireEvent.press(ui.getByLabelText('Set budget'));

        await waitFor(() => expect(ui.getByText('Budget set.')).toBeTruthy());
        expect(mockBudgetUpsert).toHaveBeenCalledWith(
            [{ user_id: 'user-1', category_name: 'Food', monthly_limit: 150 }],
            { onConflict: 'user_id,category_name' },
        );
    });

    it('canonicalises again at the write, whatever label reached the card', async () => {
        const ui = setup({ kind: 'set_category_budget', category: 'food', monthly_limit: 80 });
        fireEvent.press(ui.getByLabelText('Set budget'));
        await waitFor(() => expect(ui.getByText('Budget set.')).toBeTruthy());
        expect(mockBudgetUpsert).toHaveBeenCalledWith([expect.objectContaining({ category_name: 'Food' })], expect.anything());
    });

    it('a zero limit says it removes the limit', async () => {
        const ui = setup({ kind: 'set_category_budget', category: 'Transport', monthly_limit: 0 });
        expect(ui.getByText('Removes the limit on this category.')).toBeTruthy();
        fireEvent.press(ui.getByLabelText('Remove limit'));
        await waitFor(() => expect(ui.getByText('Limit removed.')).toBeTruthy());
        expect(mockBudgetUpsert).toHaveBeenCalledWith([expect.objectContaining({ monthly_limit: 0 })], expect.anything());
    });

    it('refuses Savings even if it reaches the card', async () => {
        const ui = setup({ kind: 'set_category_budget', category: 'Savings', monthly_limit: 100 });
        fireEvent.press(ui.getByLabelText('Set budget'));
        await waitFor(() => expect(ui.getByText("That didn't work. Try again.")).toBeTruthy());
        expect(mockBudgetUpsert).not.toHaveBeenCalled();
        expect(mockProfileUpdate).not.toHaveBeenCalled();
    });
});

/**
 * profiles.monthly_budget (the headline budget) must stay equal to the sum of
 * every category limit except Savings: the invariant the budget editor and the
 * update_budget RPC keep. Atlas changing one category must not leave it stale.
 */
describe('ActionProposalCard — set_category_budget keeps the headline budget in sync', () => {
    const confirm = async (proposal: ActionProposal, label = 'Set budget') => {
        const ui = setup(proposal);
        fireEvent.press(ui.getByLabelText(label));
        await waitFor(() => expect(ui.queryByText(/Budget set\.|Limit removed\.|That didn't work/)).toBeTruthy());
        return ui;
    };

    it('re-totals every category except Savings, replacing the one that changed', async () => {
        mockBudgetRead.mockResolvedValue({
            data: [
                { category_name: 'Food', monthly_limit: 300 },
                { category_name: 'Transport', monthly_limit: 120.5 },
                { category_name: 'Savings', monthly_limit: 500 },
            ],
            error: null,
        });
        const ui = await confirm({ kind: 'set_category_budget', category: 'Food', monthly_limit: 200 });

        expect(ui.getByText('Budget set.')).toBeTruthy();
        expect(mockBudgetRead).toHaveBeenCalledWith('user_id', 'user-1');
        expect(mockProfileUpdate).toHaveBeenCalledWith({ monthly_budget: 320.5 }, 'id', 'user-1');
        // Categories already existed, so nothing is carried into Other.
        expect(mockBudgetUpsert).toHaveBeenCalledWith(
            [{ user_id: 'user-1', category_name: 'Food', monthly_limit: 200 }],
            { onConflict: 'user_id,category_name' },
        );
        expect(mockProfileRead).not.toHaveBeenCalled();
    });

    it('adds a brand-new category on top of the others', async () => {
        await confirm({ kind: 'set_category_budget', category: 'Entertainment', monthly_limit: 45 });
        expect(mockProfileUpdate).toHaveBeenCalledWith({ monthly_budget: 145 }, 'id', 'user-1');
    });

    it('clearing a category takes it out of the headline', async () => {
        mockBudgetRead.mockResolvedValue({
            data: [{ category_name: 'Food', monthly_limit: 300 }, { category_name: 'Transport', monthly_limit: 100 }],
            error: null,
        });
        await confirm({ kind: 'set_category_budget', category: 'Transport', monthly_limit: 0 }, 'Remove limit');
        expect(mockProfileUpdate).toHaveBeenCalledWith({ monthly_budget: 300 }, 'id', 'user-1');
    });

    it('counts a legacy freeform row under its canonical category, as the editor does', async () => {
        mockBudgetRead.mockResolvedValue({
            data: [{ category_name: 'Dining Out & Takeaways', monthly_limit: 80 }, { category_name: 'Transport', monthly_limit: 100 }],
            error: null,
        });
        await confirm({ kind: 'set_category_budget', category: 'Transport', monthly_limit: 60 });
        expect(mockProfileUpdate).toHaveBeenCalledWith({ monthly_budget: 140 }, 'id', 'user-1');
    });

    it('a headline budget with no categories yet keeps its total: the rest goes to Other', async () => {
        mockBudgetRead.mockResolvedValue({ data: [], error: null });
        mockProfileRead.mockResolvedValue({ data: { monthly_budget: 1500 }, error: null });

        await confirm({ kind: 'set_category_budget', category: 'Food', monthly_limit: 200 });

        expect(mockBudgetUpsert).toHaveBeenCalledWith(
            [
                { user_id: 'user-1', category_name: 'Food', monthly_limit: 200 },
                { user_id: 'user-1', category_name: 'Other', monthly_limit: 1300 },
            ],
            { onConflict: 'user_id,category_name' },
        );
        expect(mockProfileUpdate).toHaveBeenCalledWith({ monthly_budget: 1500 }, 'id', 'user-1');
    });

    it('no headline and no categories: the new limit becomes the headline, with nothing carried', async () => {
        mockBudgetRead.mockResolvedValue({ data: [{ category_name: 'Savings', monthly_limit: 200 }], error: null });
        mockProfileRead.mockResolvedValue({ data: { monthly_budget: null }, error: null });

        await confirm({ kind: 'set_category_budget', category: 'Food', monthly_limit: 250 });

        expect(mockBudgetUpsert).toHaveBeenCalledWith(
            [{ user_id: 'user-1', category_name: 'Food', monthly_limit: 250 }],
            expect.anything(),
        );
        expect(mockProfileUpdate).toHaveBeenCalledWith({ monthly_budget: 250 }, 'id', 'user-1');
    });

    it('a limit above the old headline carries nothing and raises the headline', async () => {
        mockBudgetRead.mockResolvedValue({ data: [], error: null });
        mockProfileRead.mockResolvedValue({ data: { monthly_budget: 100 }, error: null });

        await confirm({ kind: 'set_category_budget', category: 'Food', monthly_limit: 400 });

        expect(mockBudgetUpsert).toHaveBeenCalledWith([expect.objectContaining({ category_name: 'Food' })], expect.anything());
        expect(mockProfileUpdate).toHaveBeenCalledWith({ monthly_budget: 400 }, 'id', 'user-1');
    });

    it.each([
        ['the category read', () => mockBudgetRead.mockResolvedValue({ data: null, error: { message: 'x' } })],
        ['the category write', () => mockBudgetUpsert.mockResolvedValue({ error: { message: 'x' } })],
        ['the headline sync', () => mockProfileUpdate.mockResolvedValue({ error: { message: 'x' } })],
    ])('a failure in %s shows the retry error, never "Budget set."', async (_step, arrange) => {
        arrange();
        const ui = await confirm({ kind: 'set_category_budget', category: 'Food', monthly_limit: 200 });
        expect(ui.getByText("That didn't work. Try again.")).toBeTruthy();
        expect(ui.queryByText('Budget set.')).toBeNull();
    });

    it('a failed headline sync is finished by the retry, without carrying twice', async () => {
        mockBudgetRead.mockResolvedValueOnce({ data: [], error: null });
        mockProfileRead.mockResolvedValue({ data: { monthly_budget: 1500 }, error: null });
        mockProfileUpdate.mockResolvedValueOnce({ error: { message: 'offline' } });
        const ui = setup({ kind: 'set_category_budget', category: 'Food', monthly_limit: 200 });

        fireEvent.press(ui.getByLabelText('Set budget'));
        await waitFor(() => expect(ui.getByText("That didn't work. Try again.")).toBeTruthy());

        // The first attempt's upsert landed: the retry reads Food + Other back.
        mockBudgetRead.mockResolvedValueOnce({
            data: [{ category_name: 'Food', monthly_limit: 200 }, { category_name: 'Other', monthly_limit: 1300 }],
            error: null,
        });
        fireEvent.press(ui.getByLabelText('Set budget'));
        await waitFor(() => expect(ui.getByText('Budget set.')).toBeTruthy());

        expect(mockBudgetUpsert).toHaveBeenLastCalledWith(
            [{ user_id: 'user-1', category_name: 'Food', monthly_limit: 200 }],
            expect.anything(),
        );
        expect(mockProfileUpdate).toHaveBeenLastCalledWith({ monthly_budget: 1500 }, 'id', 'user-1');
    });
});

describe('ActionProposalCard — delete_transaction', () => {
    const proposal: ActionProposal = {
        kind: 'delete_transaction',
        transaction_id: 'txn-9',
        description: 'Uber',
        amount: 14.2,
        date: '2026-09-20',
    };

    it('re-reads the row scoped to id AND user, then deletes it', async () => {
        mockTxnRead.mockResolvedValue({ data: { id: 'txn-9', amount: -14.2, type: 'expense' }, error: null });
        const ui = setup(proposal);
        expect(ui.getByText('Uber')).toBeTruthy();

        fireEvent.press(ui.getByLabelText('Delete'));

        await waitFor(() => expect(ui.getByText('Deleted.')).toBeTruthy());
        expect(mockTxnReadEqs).toEqual([['id', 'txn-9'], ['user_id', 'user-1']]);
        expect(mockDeleteTransaction).toHaveBeenCalledWith({ userId: 'user-1', id: 'txn-9' });
        expect(ui.onCompleted).toHaveBeenCalled();
    });

    it('touches nothing when the row has changed since Atlas read it', async () => {
        mockTxnRead.mockResolvedValue({ data: { id: 'txn-9', amount: -20, type: 'expense' }, error: null });
        const ui = setup(proposal);

        fireEvent.press(ui.getByLabelText('Delete'));

        await waitFor(() => expect(ui.getByText('That transaction has changed. Ask Atlas again.')).toBeTruthy());
        expect(mockDeleteTransaction).not.toHaveBeenCalled();
    });

    it('says so when the row is gone', async () => {
        mockTxnRead.mockResolvedValue({ data: null, error: null });
        const ui = setup(proposal);

        fireEvent.press(ui.getByLabelText('Delete'));

        await waitFor(() => expect(ui.getByText("I couldn't find that transaction.")).toBeTruthy());
        expect(mockDeleteTransaction).not.toHaveBeenCalled();
    });
});

describe('ActionProposalCard — edit_transaction', () => {
    it('shows each change and keeps the row an expense when the amount changes', async () => {
        mockTxnRead.mockResolvedValue({ data: { id: 'txn-9', amount: -14.2, type: 'expense' }, error: null });
        const ui = setup({
            kind: 'edit_transaction',
            transaction_id: 'txn-9',
            description: 'Uber',
            amount: 14.2,
            changes: { amount: 12, category: 'Transport' },
        });
        expect(ui.getByText('Amount')).toBeTruthy();
        expect(ui.getByText('Category')).toBeTruthy();

        fireEvent.press(ui.getByLabelText('Save change'));

        await waitFor(() => expect(ui.getByText('Updated.')).toBeTruthy());
        expect(mockEditTransactionAmount).toHaveBeenCalledWith({
            userId: 'user-1', id: 'txn-9', newSignedAmount: -12, category: 'Transport',
        });
    });

    it('a rename alone keeps the current signed amount', async () => {
        mockTxnRead.mockResolvedValue({ data: { id: 'txn-9', amount: 2000, type: 'income' }, error: null });
        const ui = setup({
            kind: 'edit_transaction',
            transaction_id: 'txn-9',
            description: 'Salary',
            amount: 2000,
            changes: { description: 'September salary' },
        });

        fireEvent.press(ui.getByLabelText('Save change'));

        await waitFor(() => expect(ui.getByText('Updated.')).toBeTruthy());
        expect(mockEditTransactionAmount).toHaveBeenCalledWith({
            userId: 'user-1', id: 'txn-9', newSignedAmount: 2000, merchant: 'September salary',
        });
    });

    it('a failed write shows the retry message and does not complete', async () => {
        mockTxnRead.mockResolvedValue({ data: { id: 'txn-9', amount: -14.2, type: 'expense' }, error: null });
        mockEditTransactionAmount.mockResolvedValue({ error: new Error('rls') });
        const ui = setup({
            kind: 'edit_transaction', transaction_id: 'txn-9', description: 'Uber', amount: 14.2, changes: { amount: 12 },
        });

        fireEvent.press(ui.getByLabelText('Save change'));

        await waitFor(() => expect(ui.getByText("That didn't work. Try again.")).toBeTruthy());
        expect(ui.onCompleted).not.toHaveBeenCalled();
    });
});
