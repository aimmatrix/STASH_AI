/**
 * ActionProposalCard: the add_planned_bill kind, and a memory link on
 * create_goal. Shows amount, currency, date, "One-off" and the plain consequence;
 * writes through atlas_apply_plan_action once (double-tap latch), treats
 * "Already recorded" as done, and turning a memory-linked proposal down means
 * "don't suggest it again", never "delete the memory".
 */
import React from 'react';
import { act, fireEvent, render } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
const mockRpc = jest.fn();
const mockCanCreateGoal = jest.fn();
const mockInvalidate = jest.fn();
const mockGoalsChanged = jest.fn();
const ID_MEM = '0b6f9f1e-3f0c-4a53-9d0a-aaaaaaaaaaaa';

jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('../lib/goals', () => ({ emitGoalsChanged: (...a: unknown[]) => mockGoalsChanged(...a) }));
jest.mock('../lib/i18n/translationStore', () => ({
    getActiveTranslationLanguage: () => 'en',
    subscribeActiveLanguage: () => () => undefined,
    translateUiString: (v: string) => v,
    fillTokens: (template: string, vars: Record<string, string>) =>
        Object.entries(vars).reduce((acc, [k, v]) => acc.split(k).join(v), template),
}));
jest.mock('../lib/supabase', () => ({ supabase: { rpc: (...a: unknown[]) => mockRpc(...a), from: jest.fn() } }));
jest.mock('../lib/subscription', () => ({
    canCreateGoal: (...a: unknown[]) => mockCanCreateGoal(...a),
    canCreatePot: jest.fn(async () => true),
}));
jest.mock('../hooks/useGoalWithdrawals', () => ({ useGoalWithdrawals: () => ({ saveToGoal: jest.fn() }) }));
jest.mock('../lib/offlineEvents', () => ({ emitDashboardInvalidate: (...a: unknown[]) => mockInvalidate(...a) }));
jest.mock('../lib/afterExpenseLogged', () => ({ afterExpenseLogged: jest.fn(), trackTransactionLogged: jest.fn() }));
jest.mock('../lib/analytics', () => ({ Analytics: new Proxy({}, { get: () => jest.fn() }) }));
jest.mock('../lib/transactionEdit', () => ({
    ...jest.requireActual('../lib/transactionEdit'),
    deleteTransaction: jest.fn(),
    editTransactionAmount: jest.fn(),
}));
jest.mock('expo-haptics', () => ({ notificationAsync: jest.fn().mockResolvedValue(undefined), NotificationFeedbackType: { Success: 'success' } }));
jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(), getCalendarsAsync: jest.fn(), getEventsAsync: jest.fn(), EntityTypes: { EVENT: 'event' },
}));
jest.mock('../lib/spendPlanStore', () => ({ planBigDay: jest.fn() }));
jest.mock('../lib/planDaySheetEvents', () => ({ requestPlanDaySheet: jest.fn() }));
jest.mock('../lib/planDayCard', () => ({ ...jest.requireActual('../lib/planDayCard'), loadPlanDayCheck: jest.fn() }));

import ActionProposalCard from '../components/chat/ActionProposalCard';
import type { ActionProposal } from '../lib/api/geminiWrapper';
import { __resetAppliedProposalsForTests } from '../lib/appliedProposals';
import { __resetMessageLinksForTests, noteSavedMemoryForMessage, recordForMessage, subscribeMemoriesChanged } from '../lib/atlasMemory';

const BILL: ActionProposal = { kind: 'add_planned_bill', label: 'Tuition payment', amount: 4200, due_date: '2026-11-15', memory_id: ID_MEM };

function setup(proposal: ActionProposal = BILL) {
    const onCompleted = jest.fn();
    const utils = render(
        <ActionProposalCard proposal={proposal} userId="user-1" proposalRef="msg-1" currencyCode="GBP" goals={[]} onCompleted={onCompleted} />,
    );
    return { ...utils, onCompleted };
}

beforeEach(async () => {
    jest.clearAllMocks();
    __resetAppliedProposalsForTests();
    __resetMessageLinksForTests();
    await AsyncStorage.clear();
    mockCanCreateGoal.mockResolvedValue(true);
    mockRpc.mockResolvedValue({ data: { id: 'bill-1' }, error: null });
});

describe('add_planned_bill card', () => {
    it('shows the amount, currency, date, one-off and the consequence', () => {
        const ui = setup();
        expect(ui.getByText('Add planned bill')).toBeTruthy();
        expect(ui.getByText('Tuition payment')).toBeTruthy();
        expect(ui.getByText(/4,?200/)).toBeTruthy();
        expect(ui.getByText('GBP')).toBeTruthy();
        expect(ui.getByText(/Nov 15|15 Nov/)).toBeTruthy();
        expect(ui.getByText('One-off')).toBeTruthy();
        expect(ui.getByText("Adds a planned bill to your calendar. It doesn't move money.")).toBeTruthy();
        expect(ui.getByText('Add to calendar')).toBeTruthy();
        expect(mockRpc).not.toHaveBeenCalled();
    });

    it('confirms through atlas_apply_plan_action with the memory link, and tells memory it changed', async () => {
        const changed = jest.fn();
        const stop = subscribeMemoriesChanged(changed);
        const ui = setup();
        await act(async () => { fireEvent.press(ui.getByText('Add to calendar')); });
        expect(mockRpc).toHaveBeenCalledTimes(1);
        expect(mockRpc).toHaveBeenCalledWith('atlas_apply_plan_action', { p_reference: 'msg-1', p_action: BILL, p_currency: 'GBP' });
        expect(mockCanCreateGoal).not.toHaveBeenCalled();
        expect(mockInvalidate).toHaveBeenCalledWith('atlas-plan-action');
        expect(changed).toHaveBeenCalled();
        expect(ui.getByText('Added to your calendar.')).toBeTruthy();
        expect(ui.onCompleted).toHaveBeenCalled();
        stop();
    });

    it('a double tap in one frame writes once', async () => {
        const ui = setup();
        await act(async () => {
            fireEvent.press(ui.getByText('Add to calendar'));
            fireEvent.press(ui.getByText('Add to calendar'));
        });
        expect(mockRpc).toHaveBeenCalledTimes(1);
    });

    it('"Already recorded" is shown as done, not as a failure', async () => {
        mockRpc.mockResolvedValue({ data: null, error: { message: 'Already recorded' } });
        const ui = setup();
        await act(async () => { fireEvent.press(ui.getByText('Add to calendar')); });
        expect(ui.getByText('Already in Stash')).toBeTruthy();
        expect(ui.queryByText('Added to your calendar.')).toBeNull();
        expect(ui.queryByText("That didn't work. Try again.")).toBeNull();
    });

    it('any other error is a failure and the button stays', async () => {
        mockRpc.mockResolvedValue({ data: null, error: { message: 'permission denied' } });
        const ui = setup();
        await act(async () => { fireEvent.press(ui.getByText('Add to calendar')); });
        expect(ui.getByText("That didn't work. Try again.")).toBeTruthy();
        expect(ui.queryByText('Added to your calendar.')).toBeNull();
        expect(ui.getByText('Add to calendar')).toBeTruthy();
    });

    it('Not now on a memory-linked proposal dismisses the suggestion, never deletes the memory', async () => {
        const ui = setup();
        await act(async () => { fireEvent.press(ui.getByText('Not now')); });
        expect(mockRpc).toHaveBeenCalledTimes(1);
        expect(mockRpc).toHaveBeenCalledWith('atlas_memory_dismiss_suggestion', { p_memory_id: ID_MEM });
        expect(mockRpc.mock.calls.some((c) => c[0] === 'atlas_memory_forget')).toBe(false);
        expect(ui.queryByText('Add planned bill')).toBeNull();
    });

    it('Not now without a memory link calls nothing', async () => {
        const { memory_id: _gone, ...unlinked } = BILL as Extract<ActionProposal, { kind: 'add_planned_bill' }>;
        const ui = setup(unlinked);
        await act(async () => { fireEvent.press(ui.getByText('Not now')); });
        expect(mockRpc).not.toHaveBeenCalled();
    });
});

describe('same-reply opt-in and proposal', () => {
    const { memory_id: _gone, ...UNLINKED } = BILL as Extract<ActionProposal, { kind: 'add_planned_bill' }>;
    const RECORD = '0b6f9f1e-3f0c-4a53-9d0a-ffffffffffff';

    it('opt-in first: the memory the user just saved rides in the action', async () => {
        noteSavedMemoryForMessage('user-1:msg-1', ID_MEM);
        const ui = setup(UNLINKED);
        await act(async () => { fireEvent.press(ui.getByText('Add to calendar')); });
        expect(mockRpc).toHaveBeenCalledWith('atlas_apply_plan_action', {
            p_reference: 'msg-1', p_action: { ...UNLINKED, memory_id: ID_MEM }, p_currency: 'GBP',
        });
        // Linked in the same transaction: nothing left to link afterwards.
        expect(recordForMessage('user-1:msg-1')).toBeNull();
    });

    it('proposal first: the record is kept so the opt-in can link it afterwards', async () => {
        mockRpc.mockResolvedValue({ data: { id: RECORD }, error: null });
        const ui = setup(UNLINKED);
        await act(async () => { fireEvent.press(ui.getByText('Add to calendar')); });
        expect(recordForMessage('user-1:msg-1')).toEqual({ kind: 'planned_cashflow', recordId: RECORD });
    });

    it('a goal is remembered as a goal', async () => {
        mockRpc.mockResolvedValue({ data: { id: RECORD }, error: null });
        const ui = setup({ kind: 'create_goal', name: 'Tuition', target_amount: 4200, target_date: null });
        await act(async () => { fireEvent.press(ui.getByText('Confirm')); });
        expect(recordForMessage('user-1:msg-1')).toEqual({ kind: 'goal', recordId: RECORD });
    });
});

describe('create_goal with a memory link', () => {
    const goal: ActionProposal = { kind: 'create_goal', name: 'Tuition', target_amount: 4200, target_date: '2027-05-01', memory_id: ID_MEM };

    it('still checks the goal limit, writes once with the link, and refreshes memory', async () => {
        const changed = jest.fn();
        const stop = subscribeMemoriesChanged(changed);
        const ui = setup(goal);
        await act(async () => { fireEvent.press(ui.getByText('Confirm')); });
        expect(mockCanCreateGoal).toHaveBeenCalled();
        expect(mockRpc).toHaveBeenCalledWith('atlas_apply_plan_action', { p_reference: 'msg-1', p_action: goal, p_currency: 'GBP' });
        expect(mockGoalsChanged).toHaveBeenCalledWith({ reason: 'created', goalId: 'bill-1' });
        expect(changed).toHaveBeenCalled();
        stop();
    });
});
