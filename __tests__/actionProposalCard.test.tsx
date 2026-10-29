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
 *
 * plan_day: the card prices the plan from a FRESH engine result (lib/planDayCard.ts
 * loadPlanDayCheck, stubbed here with hand-built checks so the numbers are exact),
 * writes through lib/spendPlanStore.planBigDay once, and offers "Plan {max}" when
 * the ask is over the room.
 */
import React from 'react';
import { Dimensions, StyleSheet } from 'react-native';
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
const mockNoteReturn = jest.fn();
jest.mock('../lib/access/accessNotes', () => ({ noteReturnAction: (...a: unknown[]) => mockNoteReturn(...a) }));
const mockPotsInsert = jest.fn();
const mockPotsDelete = jest.fn();
const mockCanCreatePot = jest.fn();
const mockGetManualWalletBalance = jest.fn();
const mockMoveMoneyToPot = jest.fn();
const mockSaveToGoal = jest.fn();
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

// `track`: where the expense journey's events land (lib/analytics is required lazily by the tracker).
const mockTrack = jest.fn();
jest.mock('../lib/analytics', () => ({
    Analytics: {
        transactionLogged: (...a: unknown[]) => mockTransactionLogged(...a),
        potCreated: (...a: unknown[]) => mockPotCreated(...a),
    },
    track: (...a: unknown[]) => mockTrack(...a),
}));
jest.mock('expo-crypto', () => ({ randomUUID: () => jest.requireActual('crypto').randomUUID() }));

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

// The plan_day card reaches the engine through lib/spendPlans -> lib/safeToSpend,
// whose pay-cycle helpers import the calendar module (same stub as the engine tests).
jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(),
    getCalendarsAsync: jest.fn(),
    getEventsAsync: jest.fn(),
    EntityTypes: { EVENT: 'event' },
}));
const mockPlanBigDay = jest.fn();
jest.mock('../lib/spendPlanStore', () => ({
    planBigDay: (...a: unknown[]) => mockPlanBigDay(...a),
}));
const mockRequestPlanDaySheet = jest.fn();
jest.mock('../lib/planDaySheetEvents', () => ({
    requestPlanDaySheet: (...a: unknown[]) => mockRequestPlanDaySheet(...a),
}));
// Only the IO half is stubbed: planDayView / samePlanDayView stay REAL, so the card
// shows what previewPlannedDay really says for the check below.
const mockLoadPlanDayCheck = jest.fn();
jest.mock('../lib/planDayCard', () => ({
    ...jest.requireActual('../lib/planDayCard'),
    loadPlanDayCheck: (...a: unknown[]) => mockLoadPlanDayCheck(...a),
}));

import { EXPIRED_CARD_TEXT } from '../lib/proposalTiming';
import ActionProposalCard from '../components/chat/ActionProposalCard';
import type { ActionProposal } from '../lib/api/geminiWrapper';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { __resetAppliedProposalsForTests, appliedProposalKey, markProposalApplied } from '../lib/appliedProposals';
import { formatIsolatedAmount } from '../lib/currencyBidi';
import { formatMoneyAnyCurrency } from '../constants/Currencies';
import { pickedDateLabel } from '../lib/planCopy';
import { dayKeyFromNumber, localDayNumber } from '../utils/calendarDays';
import type { PlanDayCheck } from '../lib/planDayCard';
import { __resetExpenseJourneysForTests } from '../lib/expenseJourney';
import { getPolicyViolations, resetPolicyViolations } from '../lib/analyticsPolicy';
import { validateCanonical } from '../lib/analyticsCatalogue';

/** The journey events, each checked against the catalogue on its own (RULE 7). */
function journeyEvents(): [string, Record<string, unknown>][] {
    const events = mockTrack.mock.calls
        .filter(([name]) => String(name).startsWith('expense_'))
        .map(([name, props]) => [name as string, props as Record<string, unknown>] as [string, Record<string, unknown>]);
    for (const [name, props] of events) {
        const before = getPolicyViolations().filter((v) => v.rule.startsWith('canonical_')).length;
        expect(validateCanonical(name, props).edits).toBe(0);
        expect(getPolicyViolations().filter((v) => v.rule.startsWith('canonical_')).length).toBe(before);
    }
    return events;
}
const journeyNames = () => journeyEvents().map(([name]) => name);
const lastJourneyEvent = (name: string) => journeyEvents().filter(([n]) => n === name).pop()?.[1];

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
    __resetExpenseJourneysForTests();
    resetPolicyViolations();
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
        expect(mockTrackTransactionLogged).toHaveBeenCalledWith(
            expect.objectContaining({ surface: 'atlas_proposal' }),
            { journey_id: expect.any(String), direction: 'income', currency_iso: 'GBP', persistence: 'server_confirmed' },
        );
        expect(onCompleted).toHaveBeenCalled();
        // An approved action is the pilot's action_approved return, noted once, after the write.
        expect(mockNoteReturn).toHaveBeenCalledTimes(1);
        expect(mockNoteReturn).toHaveBeenCalledWith('user-1', 'action_approved');
        // Analytics: the confirm tap is one journey, saved; its id is the one on transaction_logged.
        expect(journeyNames()).toEqual(['expense_journey_started', 'expense_journey_ended']);
        const started = lastJourneyEvent('expense_journey_started')!;
        expect(started).toMatchObject({ surface: 'atlas_proposal', entry_point: 'atlas_proposal_card', start_kind: 'commit_tap' });
        expect(lastJourneyEvent('expense_journey_ended')).toMatchObject({
            outcome: 'saved', persistence: 'server_confirmed', items_saved_band: '1', final_input_method: 'atlas_proposal',
        });
        expect(mockTrackTransactionLogged.mock.calls[0][1].journey_id).toBe(started.journey_id);
        expect(JSON.stringify(journeyEvents())).not.toContain('Top up');
        expect(JSON.stringify(journeyEvents())).not.toContain('msg-1');
    });

    it('an expense is signed negative and runs afterExpenseLogged under the atlas surface', async () => {
        const { getByLabelText, getByText } = setup({ ...proposal, type: 'expense', description: 'Tesco', category: 'Food', amount: 12.5 });

        fireEvent.press(getByLabelText('Confirm'));

        await waitFor(() => expect(getByText('Logged to your spending.')).toBeTruthy());
        expect(mockLogManual).toHaveBeenCalledWith(expect.objectContaining({ p_amount: -12.5, p_type: 'expense' }));
        expect(mockAfterExpenseLogged).toHaveBeenCalledWith('user-1', {
            id: 'txn-new', amount: 12.5, currency: 'GBP', merchant: 'Tesco', category: 'Food',
        }, 'atlas_proposal', { journeyId: lastJourneyEvent('expense_journey_started')!.journey_id });
        expect(mockDashboardInvalidate).toHaveBeenCalled();
    });

    it('a replay of an already-logged row (inserted:false) is done but runs no effects twice', async () => {
        mockLogManual.mockResolvedValue({ data: { transaction_id: 'txn-old', inserted: false }, error: null });
        const { getByLabelText, getByText } = setup({ ...proposal, type: 'expense' });

        fireEvent.press(getByLabelText('Confirm'));

        await waitFor(() => expect(getByText('Logged to your spending.')).toBeTruthy());
        expect(mockAfterExpenseLogged).not.toHaveBeenCalled();
        // Analytics: nothing new was written, everything was already there.
        expect(lastJourneyEvent('expense_save_result')).toMatchObject({ outcome: 'duplicates_only', items_duplicate_band: '1' });
        expect(lastJourneyEvent('expense_journey_ended')).toMatchObject({ outcome: 'duplicates_only', persistence: 'none' });
    });

    it('an RPC error shows the retry message, not done', async () => {
        mockLogManual.mockResolvedValue({ data: null, error: { message: 'boom' } });
        const { getByLabelText, getByText, onCompleted } = setup(proposal);

        fireEvent.press(getByLabelText('Confirm'));

        await waitFor(() => expect(getByText("That didn't work. Try again.")).toBeTruthy());
        expect(onCompleted).not.toHaveBeenCalled();
        // A write that failed is not an approved action.
        expect(mockNoteReturn).not.toHaveBeenCalled();
    });

    // Full-schema DB run (28 Oct 2026): a card tapped from history after the free Pro ended is refused by the
    // access trigger inside log_manual_transaction. It must say why, never invite a retry that cannot land.
    it.each([
        ['locked', { code: 'PT402', message: 'access_required', hint: 'Subscribe to Stash Pro to add new records.' }],
        ['this week\'s free expenses used', { code: 'PT402', message: 'access_required', hint: 'allowance_used' }],
    ])('a log the free-Pro pilot refuses (%s) says it needs Stash Pro, not "Try again"', async (_label, error) => {
        mockLogManual.mockResolvedValue({ data: null, error });
        const { getByLabelText, getByText, queryByText, onCompleted } = setup(proposal);

        fireEvent.press(getByLabelText('Confirm'));

        await waitFor(() => expect(getByText('Adding this needs Stash Pro. Nothing was changed.')).toBeTruthy());
        expect(queryByText("That didn't work. Try again.")).toBeNull();
        expect(queryByText('Logged to your spending.')).toBeNull();
        expect(onCompleted).not.toHaveBeenCalled();
    });

    it('a failed log keeps its journey open for "Try again"; leaving the card ends it failed', async () => {
        mockLogManual.mockResolvedValue({ data: null, error: { message: 'boom' } });
        const ui = setup(proposal);
        fireEvent.press(ui.getByLabelText('Confirm'));
        await waitFor(() => expect(ui.getByText("That didn't work. Try again.")).toBeTruthy());
        expect(journeyNames()).toEqual(['expense_journey_started', 'expense_save_result']);
        expect(lastJourneyEvent('expense_save_result')).toMatchObject({ outcome: 'failed', save_try: 1, items_not_saved_band: '1' });
        ui.unmount();
        expect(lastJourneyEvent('expense_journey_ended')).toMatchObject({ outcome: 'failed', exit_via: 'unmount', error_count: 1 });
    });

    it('leaving the card while the log is in flight waits for it: a log that lands ends saved, not abandoned', async () => {
        let answer: (value: unknown) => void = () => {};
        mockLogManual.mockImplementationOnce(() => new Promise((resolve) => { answer = resolve; }));
        const ui = setup(proposal);
        fireEvent.press(ui.getByLabelText('Confirm'));
        await act(async () => {});
        expect(mockLogManual).toHaveBeenCalledTimes(1);
        ui.unmount();
        // The unmount close waits: the save owns the journey's end.
        expect(journeyNames()).toEqual(['expense_journey_started']);
        await act(async () => answer({ data: { transaction_id: 'txn-new', inserted: true }, error: null }));
        expect(journeyNames()).toEqual(['expense_journey_started', 'expense_journey_ended']);
        const started = lastJourneyEvent('expense_journey_started')!;
        expect(lastJourneyEvent('expense_journey_ended')).toMatchObject({ outcome: 'saved', persistence: 'server_confirmed' });
        // The row's transaction_logged and the journey agree.
        expect(mockTrackTransactionLogged.mock.calls[0][1].journey_id).toBe(started.journey_id);
    });

    it('leaving the card while the log is in flight, then the log fails: ended failed, exit unmount', async () => {
        let answer: (value: unknown) => void = () => {};
        mockLogManual.mockImplementationOnce(() => new Promise((resolve) => { answer = resolve; }));
        const ui = setup(proposal);
        fireEvent.press(ui.getByLabelText('Confirm'));
        await act(async () => {});
        ui.unmount();
        await act(async () => answer({ data: null, error: { message: 'boom' } }));
        expect(journeyNames()).toEqual(['expense_journey_started', 'expense_save_result', 'expense_journey_ended']);
        expect(lastJourneyEvent('expense_journey_ended')).toMatchObject({
            outcome: 'failed', exit_via: 'unmount', error_count: 1, last_stage: 'saving_server',
        });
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
        // A request id derived from the card makes the write idempotent server-side.
        expect(mockSaveToGoal).toHaveBeenCalledWith('goal-1', 50, { name: 'Holiday' }, { requestId: expect.stringMatching(/^[0-9a-f-]{36}$/) });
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
    it('a goal the free-Pro pilot refuses says it needs Stash Pro, not "Try again"', async () => {
        mockPlanAction.mockResolvedValue({ data: null, error: { code: 'PT402', message: 'access_required', hint: 'Subscribe to Stash Pro to add new records.' } });
        const ui = setup({ kind: 'create_goal', name: 'Jacket', target_amount: 180, target_date: null });
        fireEvent.press(ui.getByLabelText('Confirm'));
        await waitFor(() => expect(ui.getByText('Adding this needs Stash Pro. Nothing was changed.')).toBeTruthy());
        expect(ui.queryByText("That didn't work. Try again.")).toBeNull();
        expect(ui.queryByText('Goal created.')).toBeNull();
        expect(ui.onCompleted).not.toHaveBeenCalled();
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
        // F7b: three items, one journey, one task.
        expect(journeyNames()).toEqual(['expense_journey_started', 'expense_journey_ended']);
        expect(lastJourneyEvent('expense_journey_ended')).toMatchObject({ outcome: 'saved', items_saved_band: '2-5', save_try_count: 1 });
        expect(mockTrackTransactionLogged.mock.calls[0][1]).toMatchObject({ direction: 'income' });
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
        // F8b: the retry is the same journey's second save try; the journey ends saved once.
        expect(journeyNames()).toEqual(['expense_journey_started', 'expense_save_result', 'expense_journey_ended']);
        expect(lastJourneyEvent('expense_save_result')).toMatchObject({
            outcome: 'partial', save_try: 1, items_saved_band: '2-5', items_not_saved_band: '1',
        });
        expect(lastJourneyEvent('expense_journey_ended')).toMatchObject({
            outcome: 'saved', save_try_count: 2, attempt_count: 1, items_not_saved_band: '0',
        });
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
        expect(mockDeleteTransaction).toHaveBeenCalledWith({ userId: 'user-1', id: 'txn-9', analytics: { surface: 'atlas_card' } });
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
            userId: 'user-1', id: 'txn-9', newSignedAmount: -12, category: 'Transport', analytics: { surface: 'atlas_card' },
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
            userId: 'user-1', id: 'txn-9', newSignedAmount: 2000, merchant: 'September salary', analytics: { surface: 'atlas_card' },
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

    it('an edit the server refuses (a free-allowance expense into money in) says why, not the generic failure', async () => {
        mockTxnRead.mockResolvedValue({ data: { id: 'txn-9', amount: -14.2, type: 'expense' }, error: null });
        mockEditTransactionAmount.mockResolvedValue({ error: { code: 'PT402', message: 'access_required', hint: null } });
        const ui = setup({
            kind: 'edit_transaction', transaction_id: 'txn-9', description: 'Uber', amount: 14.2, changes: { amount: 12 },
        });

        fireEvent.press(ui.getByLabelText('Save change'));

        await waitFor(() => expect(ui.getByText(
            "This expense was added with your free weekly allowance, so it can't be changed into money in while your free Pro has ended.",
        )).toBeTruthy());
        expect(ui.queryByText("That didn't work. Try again.")).toBeNull();
        expect(ui.onCompleted).not.toHaveBeenCalled();
    });
});

describe('ActionProposalCard — plan_day', () => {
    // £10 a day, 14 days to payday: pool £140. Planning £30 today leaves
    // (140 − 30) ÷ 13 = £8.46 for each of the other 13 days, and the most that
    // can be planned is 140 − 13 × (10 ÷ 2) = £75 (no day below half its number).
    const NOW = new Date(2026, 9, 1, 12, 0, 0);
    const todayKey = dayKeyFromNumber(localDayNumber(NOW));
    const dayKey = (offset: number) => dayKeyFromNumber(localDayNumber(NOW) + offset);
    const money = (n: number) => formatIsolatedAmount('', formatMoneyAnyCurrency(n, 'GBP'));

    const check = (over: Partial<PlanDayCheck> = {}): PlanDayCheck => ({
        now: NOW,
        supported: true,
        unsupportedReason: null,
        base: { allowanceWithoutPlans: 10, payCycle: { daysRemaining: 14 }, isStretchMode: false },
        plans: [],
        minorUnitFactor: 100,
        homeCurrency: 'GBP',
        ...over,
    });

    const proposal = (over: Partial<Extract<ActionProposal, { kind: 'plan_day' }>> = {}): ActionProposal => ({
        kind: 'plan_day', date: todayKey, amount: 30, label: 'Night out', ...over,
    });

    beforeEach(() => {
        mockLoadPlanDayCheck.mockResolvedValue(check());
        mockPlanBigDay.mockResolvedValue({ ok: true, row: { id: 'plan-1' } });
    });

    it('shows the day, the amount, the usual number and what every other day becomes', async () => {
        const { findByText, getByLabelText, queryByText } = setup(proposal());

        expect(await findByText(`Today: ${money(30)} (usually ${money(10)})`)).toBeTruthy();
        expect(await findByText(`Every other day until payday: ${money(110 / 13)} (13 days)`)).toBeTruthy();
        expect(getByLabelText('Plan it')).toBeTruthy();
        expect(getByLabelText('Change amount')).toBeTruthy();
        expect(getByLabelText('Dismiss suggestion')).toBeTruthy();
        // Within the limit: no limit line.
        expect(queryByText(/The most you can plan/)).toBeNull();
        // Loaded fresh at one `now`, for this user.
        expect(mockLoadPlanDayCheck).toHaveBeenCalledWith('user-1');
    });

    it('says Tomorrow, or the date, for another day', async () => {
        const tomorrow = setup(proposal({ date: dayKey(1), amount: 20 }));
        expect(await tomorrow.findByText(/^Tomorrow: /)).toBeTruthy();
        tomorrow.unmount();

        const later = setup(proposal({ date: dayKey(3), amount: 20 }));
        expect(await later.findByText(new RegExp(`^${pickedDateLabel(dayKey(3))}: `))).toBeTruthy();
    });

    // Simulator QA 2026-10-01: the card said "Mon, Oct 5" (the US order, from toLocaleDateString in
    // the bare language 'en') while the plan sheet's chips and the hero said "Wed 14 Oct". One
    // formatter (lib/planCopy.pickedDateLabel), so the card names a day the way the sheet does.
    it('names a later day as the plan sheet does, "Mon 5 Oct", never the US "Mon, Oct 5"', async () => {
        const ui = setup(proposal({ date: '2026-10-05', amount: 20 }));  // NOW is Thu 1 Oct: a Monday, 4 days out
        expect(await ui.findByText(`Mon 5 Oct: ${money(20)} (usually ${money(10)})`)).toBeTruthy();
        expect(ui.queryByText(/Oct 5/)).toBeNull();
        // The same words as the sheet's chip for that day.
        expect(pickedDateLabel('2026-10-05')).toBe('Mon 5 Oct');
    });

    it('counts one other day as "1 day", and drops the line when no other day is left', async () => {
        mockLoadPlanDayCheck.mockResolvedValue(check({ base: { allowanceWithoutPlans: 10, payCycle: { daysRemaining: 2 }, isStretchMode: false } }));
        const two = setup(proposal({ amount: 10 }));
        expect(await two.findByText(`Every other day until payday: ${money(10)} (1 day)`)).toBeTruthy();
        two.unmount();

        // A single day left: the plan IS every day, so there is no "other days" line.
        mockLoadPlanDayCheck.mockResolvedValue(check({ base: { allowanceWithoutPlans: 10, payCycle: { daysRemaining: 1 }, isStretchMode: false } }));
        const one = setup(proposal({ amount: 10 }));
        await one.findByLabelText('Plan it');
        expect(one.queryByText(/Every other day/)).toBeNull();
    });

    it('over the comfortable room it is not refused or cut down: it says the other days will be lower and plans what was asked', async () => {
        const ui = setup(proposal({ amount: 100 }));

        expect(await ui.findByText('That’s a big day, so your other days will be lower.')).toBeTruthy();
        expect(ui.queryByText(/The most you can plan/)).toBeNull();
        // The lines are for the £100 that was asked, and the button writes exactly that.
        expect(ui.getByText(`Today: ${money(100)} (usually ${money(10)})`)).toBeTruthy();
        expect(ui.getByText(`Every other day until payday: ${money(40 / 13)} (13 days)`)).toBeTruthy();
        expect(ui.queryByLabelText(/^Plan £/)).toBeNull();

        fireEvent.press(ui.getByLabelText('Plan it'));

        await waitFor(() => expect(ui.getByText('Planned.')).toBeTruthy());
        expect(mockPlanBigDay).toHaveBeenCalledTimes(1);
        expect(mockPlanBigDay).toHaveBeenCalledWith(expect.objectContaining({ amount: 100 }));
    });

    it('more than everything left until payday: still plannable, and the card says by how much', async () => {
        const ui = setup(proposal({ amount: 200 }));

        expect(await ui.findByText(`That’s ${money(60)} more than you have left until payday.`)).toBeTruthy();
        expect(ui.getByText(`Every other day until payday: ${money(0)} (13 days)`)).toBeTruthy();

        fireEvent.press(ui.getByLabelText('Plan it'));

        await waitFor(() => expect(ui.getByText('Planned.')).toBeTruthy());
        expect(mockPlanBigDay).toHaveBeenCalledWith(expect.objectContaining({ amount: 200, dailyAmount: 0 }));
    });

    it('confirm writes ONE plan with the card numbers, then shows Planned and tells the screen', async () => {
        const ui = setup(proposal());
        await ui.findByLabelText('Plan it');

        fireEvent.press(ui.getByLabelText('Plan it'));

        await waitFor(() => expect(ui.getByText('Planned.')).toBeTruthy());
        expect(mockPlanBigDay).toHaveBeenCalledTimes(1);
        const written = mockPlanBigDay.mock.calls[0][0];
        expect(written).toEqual({
            day: todayKey,
            amount: 30,
            label: 'Night out',
            currencyCode: 'GBP',
            dailyAmount: expect.closeTo(110 / 13, 8),
            normalDaily: 10,
            source: 'atlas',
            expectedPlan: null,
        });
        expect(ui.onCompleted).toHaveBeenCalledTimes(1);
        // Planned: the card is finished, nothing left to tap.
        expect(ui.queryByLabelText('Plan it')).toBeNull();
        expect(ui.queryByLabelText('Change amount')).toBeNull();
        // The numbers are re-read at the tap too, not trusted from the first draw.
        expect(mockLoadPlanDayCheck).toHaveBeenCalledTimes(2);
    });


    it('a home-currency change with unchanged amounts redraws in that currency and writes only after a second tap', async () => {
        const ui = setup(proposal());
        await ui.findByLabelText('Plan it');
        mockLoadPlanDayCheck.mockResolvedValue(check({ homeCurrency: 'USD' }));
        fireEvent.press(ui.getByLabelText('Plan it'));
        await ui.findByText('Your numbers just changed. Check the card and tap again.');
        expect(mockPlanBigDay).not.toHaveBeenCalled();
        const usd = formatIsolatedAmount('', formatMoneyAnyCurrency(30, 'USD'));
        expect(ui.getByText(`Today: ${usd} (usually ${formatIsolatedAmount('', formatMoneyAnyCurrency(10, 'USD'))})`)).toBeTruthy();
        fireEvent.press(ui.getByLabelText('Plan it'));
        await ui.findByText('Planned.');
        expect(mockPlanBigDay).toHaveBeenCalledWith(expect.objectContaining({ currencyCode: 'USD' }));
    });


    it('a same-date label edit requires another tap even when every amount is unchanged', async () => {
        const plan = { id: 'p1', day: todayKey, updated_at: '2026-10-01T09:00:00Z' };
        mockLoadPlanDayCheck.mockResolvedValue(check({
            plans: [{ id: 'p1', date: todayKey, amount: 30, label: 'First label' }], planRows: [plan],
        }));
        const ui = setup(proposal());
        await ui.findByLabelText('Plan it');
        mockLoadPlanDayCheck.mockResolvedValue(check({
            plans: [{ id: 'p1', date: todayKey, amount: 30, label: 'Changed elsewhere' }],
            planRows: [{ ...plan, updated_at: '2026-10-01T10:00:00Z' }],
        }));
        fireEvent.press(ui.getByLabelText('Plan it'));
        await ui.findByText('Your numbers just changed. Check the card and tap again.');
        expect(mockPlanBigDay).not.toHaveBeenCalled();
        fireEvent.press(ui.getByLabelText('Plan it'));
        await ui.findByText('Planned.');
        expect(mockPlanBigDay).toHaveBeenCalledWith(expect.objectContaining({
            expectedPlan: { id: 'p1', updated_at: '2026-10-01T10:00:00Z' },
        }));
    });

    it('prices a plan in the loaded home currency even when the chat currency prop is older', async () => {
        mockLoadPlanDayCheck.mockResolvedValue(check({ homeCurrency: 'USD' }));
        const ui = setup(proposal());
        const usd = (n: number) => formatIsolatedAmount('', formatMoneyAnyCurrency(n, 'USD'));
        expect(await ui.findByText(`Today: ${usd(30)} (usually ${usd(10)})`)).toBeTruthy();
    });

    it('two presses in the same frame write exactly once', async () => {
        const ui = setup(proposal());
        await ui.findByLabelText('Plan it');

        const button = ui.getByLabelText('Plan it');
        fireEvent.press(button);
        fireEvent.press(button);

        await waitFor(() => expect(ui.getByText('Planned.')).toBeTruthy());
        expect(mockPlanBigDay).toHaveBeenCalledTimes(1);
    });

    it('a confirmed card that remounts opens as Planned, loads nothing and cannot write again', async () => {
        markProposalApplied(appliedProposalKey('user-1', 'msg-1'));

        const ui = setup(proposal());

        expect(await ui.findByText('Planned.')).toBeTruthy();
        expect(ui.queryByLabelText('Plan it')).toBeNull();
        expect(mockLoadPlanDayCheck).not.toHaveBeenCalled();
        expect(mockPlanBigDay).not.toHaveBeenCalled();
    });

    it('a failed write shows the retry message and keeps the button for another try', async () => {
        mockPlanBigDay.mockResolvedValueOnce({ ok: false, error: 'rls' });
        const ui = setup(proposal());
        await ui.findByLabelText('Plan it');

        fireEvent.press(ui.getByLabelText('Plan it'));

        await waitFor(() => expect(ui.getByText("That didn't work. Try again.")).toBeTruthy());
        expect(ui.onCompleted).not.toHaveBeenCalled();

        fireEvent.press(ui.getByLabelText('Plan it'));
        await waitFor(() => expect(ui.getByText('Planned.')).toBeTruthy());
        expect(mockPlanBigDay).toHaveBeenCalledTimes(2);
    });

    it('refuses to write numbers the user did not see: another plan moved them between draw and tap', async () => {
        const ui = setup(proposal());
        await ui.findByLabelText('Plan it');
        // Meanwhile a £40 day on Friday was planned somewhere else: every other day now reads less.
        mockLoadPlanDayCheck.mockResolvedValue(check({ plans: [{ date: dayKey(3), amount: 40, label: null }] }));

        fireEvent.press(ui.getByLabelText('Plan it'));

        await waitFor(() => expect(ui.getByText('Your numbers just changed. Check the card and tap again.')).toBeTruthy());
        expect(mockPlanBigDay).not.toHaveBeenCalled();
        expect(ui.onCompleted).not.toHaveBeenCalled();
        // The card now states the fresh numbers: (140 − 30 − 40) ÷ 12 = £5.83.
        expect(ui.getByText(`Every other day until payday: ${money(70 / 12)} (12 days)`)).toBeTruthy();

        // One more tap writes what it now says.
        fireEvent.press(ui.getByLabelText('Plan it'));
        await waitFor(() => expect(ui.getByText('Planned.')).toBeTruthy());
        expect(mockPlanBigDay).toHaveBeenCalledTimes(1);
        expect(mockPlanBigDay).toHaveBeenCalledWith(expect.objectContaining({ amount: 30, dailyAmount: expect.closeTo(70 / 12, 8) }));
    });

    it('another device planned the same date between the tap\'s re-read and the write (the store says "stale"): the card reloads its numbers and asks for another tap, never the generic failure', async () => {
        const ui = setup(proposal());
        await ui.findByLabelText('Plan it');
        // The tap's re-read still matches the card; the store then loses the race to the other device,
        // so the look after the refusal carries that device's £40 day on Friday.
        mockPlanBigDay.mockResolvedValueOnce({ ok: false, error: 'stale' });
        mockLoadPlanDayCheck
            .mockResolvedValueOnce(check())
            .mockResolvedValue(check({ plans: [{ date: dayKey(3), amount: 40, label: null }] }));

        fireEvent.press(ui.getByLabelText('Plan it'));

        await waitFor(() => expect(ui.getByText('Your numbers just changed. Check the card and tap again.')).toBeTruthy());
        expect(ui.queryByText("That didn't work. Try again.")).toBeNull();
        expect(mockPlanBigDay).toHaveBeenCalledTimes(1);
        expect(ui.onCompleted).not.toHaveBeenCalled();
        // The card now states the fresh numbers: (140 - 30 - 40) / 12 = 5.83.
        await waitFor(() => expect(ui.getByText(`Every other day until payday: ${money(70 / 12)} (12 days)`)).toBeTruthy());

        // One more tap writes what it now says.
        fireEvent.press(ui.getByLabelText('Plan it'));
        await waitFor(() => expect(ui.getByText('Planned.')).toBeTruthy());
        expect(mockPlanBigDay).toHaveBeenCalledTimes(2);
        expect(mockPlanBigDay).toHaveBeenLastCalledWith(expect.objectContaining({ amount: 30, dailyAmount: expect.closeTo(70 / 12, 8) }));
    });

    it('a day that has gone by since the card drew falls back to one plain line instead of writing', async () => {
        const ui = setup(proposal());
        await ui.findByLabelText('Plan it');
        // It is now after midnight: the planned day is yesterday.
        mockLoadPlanDayCheck.mockResolvedValue(check({ now: new Date(2026, 9, 2, 0, 5, 0) }));

        fireEvent.press(ui.getByLabelText('Plan it'));

        // The day has passed: the card says it expired (never moves the plan onto today).
        await waitFor(() => expect(ui.getByText(EXPIRED_CARD_TEXT)).toBeTruthy());
        expect(mockPlanBigDay).not.toHaveBeenCalled();
        expect(ui.queryByLabelText('Plan it')).toBeNull();
    });

    it('Change amount opens the plan sheet pre-filled, and writes nothing', async () => {
        const ui = setup(proposal());
        await ui.findByLabelText('Plan it');

        fireEvent.press(ui.getByLabelText('Change amount'));

        expect(mockRequestPlanDaySheet).toHaveBeenCalledTimes(1);
        expect(mockRequestPlanDaySheet).toHaveBeenCalledWith({ date: todayKey, amount: 30, label: 'Night out', source: 'atlas' });
        expect(mockPlanBigDay).not.toHaveBeenCalled();
    });

    it('Change amount pre-fills what was asked, even over the room, and no label when Atlas gave none', async () => {
        const ui = setup(proposal({ amount: 100, label: 'Bigger day' }));
        await ui.findByLabelText('Plan it');

        fireEvent.press(ui.getByLabelText('Change amount'));

        expect(mockRequestPlanDaySheet).toHaveBeenCalledWith({ date: todayKey, amount: 100, source: 'atlas' });
    });

    it('Not now dismisses without writing', async () => {
        const ui = setup(proposal());
        await ui.findByLabelText('Plan it');

        fireEvent.press(ui.getByLabelText('Dismiss suggestion'));

        expect(ui.onDismiss).toHaveBeenCalled();
        expect(mockPlanBigDay).not.toHaveBeenCalled();
        expect(ui.queryByLabelText('Plan it')).toBeNull();
    });

    describe('when there is nothing to plan, one plain line and no primary button', () => {
        it('stretch mode: plans need a payday set', async () => {
            mockLoadPlanDayCheck.mockResolvedValue(check({ supported: false, unsupportedReason: 'stretch', base: null }));
            const ui = setup(proposal());

            expect(await ui.findByText('Plans need a payday set.')).toBeTruthy();
            expect(ui.queryByLabelText('Plan it')).toBeNull();
            expect(ui.queryByLabelText('Change amount')).toBeNull();
            expect(ui.getByLabelText('Dismiss suggestion')).toBeTruthy();
        });

        it('an active runway', async () => {
            mockLoadPlanDayCheck.mockResolvedValue(check({ supported: false, unsupportedReason: 'runway', base: null }));
            const ui = setup(proposal());

            expect(await ui.findByText("Plans aren't available while you're making your money last.")).toBeTruthy();
            expect(ui.queryByLabelText('Plan it')).toBeNull();
        });

        it('a day that has passed: the card says it expired, and offers nothing to tap', async () => {
            const ui = setup(proposal({ date: dayKey(-1) }));

            expect(await ui.findByText(EXPIRED_CARD_TEXT)).toBeTruthy();
            expect(ui.queryByLabelText('Plan it')).toBeNull();
            expect(ui.queryByLabelText('Change amount')).toBeNull();
            expect(ui.queryByText('Plans only cover the days until payday.')).toBeNull();
            expect(mockPlanBigDay).not.toHaveBeenCalled();
        });

        it.each([
            ['payday itself', 14],
            ['a day after payday', 20],
        ])('%s', async (_label, offset) => {
            const ui = setup(proposal({ date: dayKey(offset) }));

            expect(await ui.findByText('Plans only cover the days until payday.')).toBeTruthy();
            expect(ui.queryByLabelText('Plan it')).toBeNull();
            expect(ui.queryByLabelText('Change amount')).toBeNull();
            expect(mockPlanBigDay).not.toHaveBeenCalled();
        });

    });

    it('every other day is already at its floor: still offered, with the shortfall said plainly', async () => {
        // Two £65 days already planned: the old cap would have refused a third.
        mockLoadPlanDayCheck.mockResolvedValue(check({
            plans: [{ date: dayKey(1), amount: 65, label: null }, { date: dayKey(2), amount: 65, label: null }],
        }));
        const ui = setup(proposal({ date: dayKey(3), amount: 30 }));

        expect(await ui.findByLabelText('Plan it')).toBeTruthy();
        expect(ui.queryByText("There's no room for a bigger day right now.")).toBeNull();
        expect(ui.getByText(`That’s ${money(20)} more than you have left until payday.`)).toBeTruthy();
    });

    // Simulator QA 2026-10-01 (content size accessibility-extra-extra-extra-large): the action row
    // squeezed "Plan it" into a 75pt column, a letter to a line, while "Not now" stretched into a
    // circle beside it. The buttons size to their labels and WRAP; at the large sizes each takes a
    // row of its own. At ordinary sizes the row is what it always was.
    describe('the action row at large text sizes', () => {
        let spy: jest.SpyInstance | null = null;
        const atFontScale = (fontScale: number) => {
            spy = jest.spyOn(Dimensions, 'get').mockImplementation(() => ({ width: 402, height: 874, scale: 3, fontScale }));
        };
        afterEach(() => { spy?.mockRestore(); spy = null; });

        type TestNode = { parent: TestNode | null; props: Record<string, unknown> };
        const flat = (node: unknown) => StyleSheet.flatten((node as TestNode).props.style as object) as Record<string, unknown>;
        const rowOf = (node: unknown): Record<string, unknown> => {
            for (let at = (node as TestNode).parent; at; at = at.parent) {
                const style = StyleSheet.flatten(at.props.style as object) as Record<string, unknown> | undefined;
                if (style?.flexWrap) return style;
            }
            throw new Error('no wrapping action row above the button');
        };

        it.each([1, 3.1])('at font scale %s: the row wraps, and the confirm button is sized by its label (never flex: 1)', async (scale) => {
            atFontScale(scale);
            const ui = setup(proposal());
            const confirm = await ui.findByLabelText('Plan it');
            expect(rowOf(confirm)).toMatchObject({ flexDirection: 'row', flexWrap: 'wrap' });
            const style = flat(confirm);
            // flex: 1 is a zero basis, which never wraps: that was the letter-a-line column.
            expect(style.flex).toBeUndefined();
            expect(style).toMatchObject({ flexGrow: 1, flexShrink: 1, flexBasis: 'auto' });
            // A minimum height and padding, never a fixed height: a bigger label grows the button.
            expect(style.height).toBeUndefined();
            expect(style.minHeight).toBe(38);
            expect(style.paddingVertical).toBeGreaterThanOrEqual(8);
            expect(flat(ui.getByLabelText('Dismiss suggestion')).height).toBeUndefined();
        });

        it('largest text sizes: "Not now" grows to fill the row it wraps onto, under a full-width "Plan it"', async () => {
            atFontScale(3.1);
            const ui = setup(proposal());
            await ui.findByLabelText('Plan it');
            expect(flat(ui.getByLabelText('Dismiss suggestion')).flexGrow).toBe(1);
        });

        it('ordinary text sizes: "Not now" keeps its own width beside "Plan it", as before', async () => {
            atFontScale(1);
            const ui = setup(proposal());
            await ui.findByLabelText('Plan it');
            const dismiss = flat(ui.getByLabelText('Dismiss suggestion'));
            expect(dismiss.flexGrow).toBeUndefined();
            expect(dismiss.flex).toBeUndefined();
        });

        it('the "Try again" of a failed read wraps the same way', async () => {
            atFontScale(3.1);
            mockLoadPlanDayCheck.mockRejectedValueOnce(new Error('offline'));
            const ui = setup(proposal());
            const retry = await ui.findByLabelText('Try again');
            expect(flat(retry).flexGrow).toBe(1);
            expect(flat(ui.getByLabelText('Dismiss suggestion')).flexGrow).toBe(1);
        });
    });

    describe('while the numbers load, and when they cannot', () => {
        it('shows no button until the numbers are there', async () => {
            let release: (c: PlanDayCheck) => void = () => {};
            mockLoadPlanDayCheck.mockReturnValue(new Promise<PlanDayCheck>((resolve) => { release = resolve; }));
            const ui = setup(proposal());

            expect(ui.queryByLabelText('Plan it')).toBeNull();
            expect(ui.getByLabelText('Dismiss suggestion')).toBeTruthy();

            await act(async () => { release(check()); });
            expect(await ui.findByLabelText('Plan it')).toBeTruthy();
        });

        it('a failed read shows one retry line, never a button that plans blind, and Try again reloads', async () => {
            mockLoadPlanDayCheck.mockRejectedValueOnce(new Error('offline'));
            const ui = setup(proposal());

            expect(await ui.findByText("That didn't work. Try again.")).toBeTruthy();
            expect(ui.queryByLabelText('Plan it')).toBeNull();

            fireEvent.press(ui.getByLabelText('Try again'));

            expect(await ui.findByLabelText('Plan it')).toBeTruthy();
            expect(ui.queryByText("That didn't work. Try again.")).toBeNull();
            expect(mockPlanBigDay).not.toHaveBeenCalled();
        });

        it('a read that fails at the tap writes nothing and says so', async () => {
            const ui = setup(proposal());
            await ui.findByLabelText('Plan it');
            mockLoadPlanDayCheck.mockRejectedValueOnce(new Error('offline'));

            fireEvent.press(ui.getByLabelText('Plan it'));

            await waitFor(() => expect(ui.getByText("That didn't work. Try again.")).toBeTruthy());
            expect(mockPlanBigDay).not.toHaveBeenCalled();
        });
    });
});

// The older card kinds share the action row with the plan card: the same wrapping row, the same
// label-sized confirm button, and at ordinary text sizes the layout they always had.
describe('ActionProposalCard — the action row of the older kinds', () => {
    let spy: jest.SpyInstance | null = null;
    afterEach(() => { spy?.mockRestore(); spy = null; });
    type TestNode = { parent: TestNode | null; props: Record<string, unknown> };
    const flat = (node: unknown) => StyleSheet.flatten((node as TestNode).props.style as object) as Record<string, unknown>;
    const logProposal: ActionProposal = { kind: 'log_transaction', description: 'Coffee at Pret', amount: 4.5, category: 'Food', type: 'expense' };

    it.each([
        ['ordinary size', 1, undefined],
        ['the largest accessibility size', 3.1, 1],
    ])('a log card at %s: Confirm sizes to its label and wraps; "Not now" grows only when the text is huge', (_name, scale, dismissGrow) => {
        spy = jest.spyOn(Dimensions, 'get').mockImplementation(() => ({ width: 402, height: 874, scale: 3, fontScale: scale }));
        const ui = setup(logProposal);
        expect(flat(ui.getByLabelText('Confirm'))).toMatchObject({ flexGrow: 1, flexShrink: 1, flexBasis: 'auto', minHeight: 38 });
        expect(flat(ui.getByLabelText('Confirm')).flex).toBeUndefined();
        expect(flat(ui.getByLabelText('Dismiss suggestion')).flexGrow).toBe(dismissGrow);
        let row: Record<string, unknown> | null = null;
        for (let at = (ui.getByLabelText('Confirm') as unknown as TestNode).parent; at && !row; at = at.parent) {
            const style = StyleSheet.flatten(at.props.style as object) as Record<string, unknown> | undefined;
            if (style?.flexWrap) row = style;
        }
        expect(row).toMatchObject({ flexDirection: 'row', flexWrap: 'wrap', gap: 8 });
    });
});
