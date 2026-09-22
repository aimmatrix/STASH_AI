jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
/**
 * ActionProposalCard — the card Atlas's proposed action renders as, and the
 * only place a model-suggested money action actually gets written.
 *
 * Covers the three proposal kinds end to end: the card shows the exact
 * numbers it will write, Confirm drives the right write path per kind, and a
 * successful write flips the card into its "done" state and calls
 * onCompleted. Dismiss never writes anything and unmounts the card.
 */
import React from 'react';
import { rememberWalletCurrency } from '../lib/walletCurrency';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';

const mockInsert = jest.fn();
const mockPlanAction = jest.fn();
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
}));

jest.mock('../lib/supabase', () => ({
    supabase: {
        rpc: (...a: unknown[]) => mockPlanAction(...a),
        from: (table: string) => {
            if (table === 'transactions') {
                return { insert: (...a: unknown[]) => mockInsert(...a) };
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

jest.mock('expo-haptics', () => ({
    notificationAsync: jest.fn().mockResolvedValue(undefined),
    NotificationFeedbackType: { Success: 'success' },
}));

import ActionProposalCard from '../components/chat/ActionProposalCard';
import type { ActionProposal } from '../lib/api/geminiWrapper';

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

beforeEach(() => {
    jest.clearAllMocks();
    mockPlanAction.mockResolvedValue({ data: { id: 'pot-1' }, error: null });
    mockCanCreateGoal.mockResolvedValue(true);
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

    it('confirm inserts a transaction and lands on the done state', async () => {
        mockInsert.mockResolvedValue({ error: null });
        const { getByLabelText, getByText, onCompleted } = setup(proposal);

        fireEvent.press(getByLabelText('Confirm'));

        await waitFor(() => expect(getByText('Logged to your spending.')).toBeTruthy());
        expect(mockInsert).toHaveBeenCalledWith(
            expect.objectContaining({
                user_id: 'user-1',
                amount: 200,
                type: 'income',
                merchant: 'Top up',
                category: 'Other',
            }),
        );
        expect(onCompleted).toHaveBeenCalled();
    });

    // 2026-09-22: the row took the 'GBP' column default, so an NGN wallet's
    // logged amount dropped out of Atlas's spending review as foreign money.
    it('tags the logged row with the wallet currency', async () => {
        rememberWalletCurrency('user-1', 'NGN');
        mockInsert.mockResolvedValue({ error: null });
        const { getByLabelText, getByText } = setup(proposal);

        fireEvent.press(getByLabelText('Confirm'));

        await waitFor(() => expect(getByText('Logged to your spending.')).toBeTruthy());
        expect(mockInsert).toHaveBeenCalledWith(expect.objectContaining({ currency_code: 'NGN', amount: 200 }));
        rememberWalletCurrency('someone-else', 'USD');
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
