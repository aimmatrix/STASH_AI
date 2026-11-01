jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
/**
 * Solon action cards, end to end (review of the Solon audit work, 28 Oct 2026):
 * the server finalizer turns a Solon model reply into an envelope, the client
 * re-validates its proposal exactly as getAtlasResponse does (parseActionProposal),
 * and the real ActionProposalCard renders, confirms, fails, retries, dismisses and
 * absorbs a double tap. The Supabase write path is mocked with the same stubs as
 * actionProposalCard.test.tsx (the mock preamble below is copied from it); the
 * real log_manual_transaction is unchanged by this branch and is checked on a
 * device (docs/audits/solon-2026-10-28/DEVICE-CHECKLIST.md).
 */
import React from 'react';
import { Dimensions, StyleSheet } from 'react-native';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';

const mockInsert = jest.fn();
const mockPlanAction = jest.fn();
const mockLogManual = jest.fn();
const mockTxnRead = jest.fn();
const mockTxnReadEqs: unknown[][] = [];
// Receipt reads of a card rebuilt on reopen (lib/solonCardPersistence.ts).
const mockTxnIn = jest.fn();
const mockReceiptRead = jest.fn();
const mockContributionRead = jest.fn();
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
                    in: (...a: unknown[]) => mockTxnIn(...a),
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
            if (table === 'atlas_plan_action_receipts' || table === 'goal_contributions') {
                const read = table === 'goal_contributions' ? mockContributionRead : mockReceiptRead;
                const eqs: unknown[][] = [];
                const chain = {
                    eq: (...a: unknown[]) => { eqs.push(a); return chain; },
                    maybeSingle: () => read(eqs),
                };
                return { select: () => chain };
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

import ActionProposalCard from '../components/chat/ActionProposalCard';
import type { ActionProposal } from '../lib/api/geminiWrapper';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { __resetAppliedProposalsForTests, appliedProposalKey, beginProposalWrite, isProposalApplied, markProposalApplied, proposalAttempt, settleProposalWrite } from '../lib/appliedProposals';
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
    mockTxnIn.mockResolvedValue({ data: [], error: null });
    mockReceiptRead.mockResolvedValue({ data: null, error: null });
    mockContributionRead.mockResolvedValue({ data: null, error: null });
});


// lib/gemini_v2 (clientCapsFor) imports these at module load: same stubs as geminiClientCaps.test.ts.
jest.mock('../lib/functionAuth', () => ({ invokeAuthedFunction: jest.fn() }));
jest.mock('../lib/financialPersonality', () => ({ getAtlasPersonalityContext: jest.fn(async () => null) }));
jest.mock('expo-linking', () => ({ createURL: jest.fn(() => 'stashai://') }));
jest.mock('expo-web-browser', () => ({ openAuthSessionAsync: jest.fn(), maybeCompleteAuthSession: jest.fn() }));
jest.mock('expo-application', () => ({ nativeApplicationVersion: '2.3.5', nativeBuildVersion: '154' }));
import fs from 'fs';
import path from 'path';
import { chatHistoryContentFor, parseActionProposal } from '../lib/api/geminiWrapper';
import { finalizeAtlasResponse } from '../supabase/functions/_shared/atlasResponse';
import { deriveAtlasTurn, type AtlasTurnInput } from '../supabase/functions/_shared/atlasPrompt';
import { ENGLISH_ONLY_DIRECTIVE } from '../supabase/functions/_shared/language';
import { clientCapsFor } from '../lib/gemini_v2';

const CTX = JSON.stringify({
    currency: 'GBP', current_date: 'Wednesday, 28 October 2026', wallet_balance: '£100.00', true_safe_to_spend: '£90.00',
    safe_to_spend_today: '£10.00', daily_allowance: '£10.00', monthly_income: '£1500.00', cashflow: { cycle_days_remaining: 7 },
    goals: [{ name: 'Holiday', target_amount: '£600.00', current_amount: '£150.00' }],
});

function solonTurn(userMessage: string, over: Partial<AtlasTurnInput> = {}): AtlasTurnInput {
    return {
        persona: 'solon', voiceCall: false, userMessage, history: [], contextJSON: CTX, regionCode: 'GB', currencyCode: 'GBP',
        currencySymbol: '£', affordabilityEnabled: false, nearbyMode: 'off', hasLocation: false, halalOnly: false, roastMode: false,
        shoppingListAttached: false, coachIntensity: 'balanced', solonCharacter: 'african_mum', languageDirective: ENGLISH_ONLY_DIRECTIVE,
        replyLanguage: 'en', now: Date.parse('2026-10-28T12:00:00Z'),
        // What a current Solon text build declares (lib/gemini_v2 clientCapsFor).
        clientCaps: clientCapsFor({ persona: 'solon' }), ...over,
    } as AtlasTurnInput;
}

const LOG_LUNCH = { kind: 'log_transaction', amount: 12, description: 'Lunch', category: 'Food', type: 'expense', date: null };

/** The model's reply through the server finalizer, then the client's re-validation. */
function throughTheServer(text: string, proposal: unknown, input: AtlasTurnInput) {
    const fin = finalizeAtlasResponse({ path: 'json', text: JSON.stringify({ type: 'chat', text_reply: text, verdict: null, action_proposal: proposal }) }, input);
    const env = JSON.parse(fin.envelope);
    return { env, card: parseActionProposal(env.action_proposal, 'GBP') };
}

function renderSolonCard(card: NonNullable<ReturnType<typeof parseActionProposal>>) {
    const onCompleted = jest.fn();
    const onDismiss = jest.fn();
    const utils = render(
        <ActionProposalCard proposal={card} userId="user-1" proposalRef="solon-msg-1" currencyCode="GBP" goals={GOALS} onCompleted={onCompleted} onDismiss={onDismiss} />,
    );
    return { ...utils, onCompleted, onDismiss };
}

describe('Solon "Log £12 for lunch": server envelope → client card → write', () => {
    it('the server keeps the card and the client accepts it', () => {
        const { env, card } = throughTheServer('Twelve pounds for lunch. Tap Confirm below to log it.', LOG_LUNCH, solonTurn('Log £12 for lunch'));
        expect(env.action_proposal).toMatchObject({ kind: 'log_transaction', amount: 12 });
        expect(card).toMatchObject({ kind: 'log_transaction', amount: 12, type: 'expense' });
        expect(env.verdict ?? null).toBeNull();
    });

    it('a reply that claims it is already logged never reaches the user with the claim', () => {
        const { env } = throughTheServer("Done, I've logged £12 for lunch.", LOG_LUNCH, solonTurn('Log £12 for lunch'));
        expect(env.text_reply).not.toMatch(/\bI['’]ve logged\b|^\s*Done\b/i);
        expect(env.action_proposal).toMatchObject({ kind: 'log_transaction' });
    });

    it('confirm writes once and only then reports success; the screen refreshes the context', async () => {
        const { card } = throughTheServer('Tap Confirm below to log it.', LOG_LUNCH, solonTurn('Log £12 for lunch'));
        const { getByLabelText, getByText, queryByText, onCompleted } = renderSolonCard(card!);
        expect(queryByText('Logged to your spending.')).toBeNull();
        expect(getByText('Lunch')).toBeTruthy();
        fireEvent.press(getByLabelText('Confirm'));
        await waitFor(() => expect(getByText('Logged to your spending.')).toBeTruthy());
        expect(mockLogManual).toHaveBeenCalledTimes(1);
        expect(mockLogManual).toHaveBeenCalledWith(expect.objectContaining({
            p_user_id: 'user-1', p_amount: -12, p_type: 'expense', p_merchant: 'Lunch', p_category: 'Food', p_external_id: 'local:solon-msg-1',
        }));
        expect(onCompleted).toHaveBeenCalledTimes(1);
    });

    it('a double tap writes once', async () => {
        const { card } = throughTheServer('Tap Confirm below to log it.', LOG_LUNCH, solonTurn('Log £12 for lunch'));
        const { getByLabelText, getByText } = renderSolonCard(card!);
        const confirm = getByLabelText('Confirm');
        act(() => {
            fireEvent.press(confirm);
            fireEvent.press(confirm);
        });
        await waitFor(() => expect(getByText('Logged to your spending.')).toBeTruthy());
        expect(mockLogManual).toHaveBeenCalledTimes(1);
    });

    it('a failed write says so, never "logged", and the retry uses the same key', async () => {
        mockLogManual.mockResolvedValueOnce({ data: null, error: { message: 'network' } });
        const { card } = throughTheServer('Tap Confirm below to log it.', LOG_LUNCH, solonTurn('Log £12 for lunch'));
        const { getByLabelText, getByText, queryByText, onCompleted } = renderSolonCard(card!);
        fireEvent.press(getByLabelText('Confirm'));
        await waitFor(() => expect(getByText("That didn't work. Try again.")).toBeTruthy());
        expect(queryByText('Logged to your spending.')).toBeNull();
        expect(onCompleted).not.toHaveBeenCalled();
        fireEvent.press(getByLabelText('Confirm')); // after a failure the same button retries
        await waitFor(() => expect(getByText('Logged to your spending.')).toBeTruthy());
        expect(mockLogManual).toHaveBeenCalledTimes(2);
        expect(mockLogManual.mock.calls[0][0].p_external_id).toBe(mockLogManual.mock.calls[1][0].p_external_id);
    });

    it('dismiss writes nothing', () => {
        const { card } = throughTheServer('Tap Confirm below to log it.', LOG_LUNCH, solonTurn('Log £12 for lunch'));
        const { getByLabelText, onDismiss } = renderSolonCard(card!);
        fireEvent.press(getByLabelText('Dismiss suggestion'));
        expect(onDismiss).toHaveBeenCalled();
        expect(mockLogManual).not.toHaveBeenCalled();
    });
});

describe('Solon goal card from a help-me turn', () => {
    const u = (text: string) => ({ role: 'user' as const, parts: [{ text }] });
    const m = (text: string) => ({ role: 'model' as const, parts: [{ text }] });
    const history = [u('Can I buy a £180 jacket today?'), m("Not yet: that's £110 more than the £70 you can spend before your next money comes in.")];

    it('the route reply carries the badge and a create_goal card the client accepts', () => {
        const input = solonTurn('How can I make this work?', { history });
        expect(deriveAtlasTurn(input).allowedKinds).toContain('create_goal');
        const { env, card } = throughTheServer(
            "You're £110 short. If you can spare £20 a week, you'd have it in 9 weeks. Tap Confirm below to start a goal for it.",
            { kind: 'create_goal', name: 'Jacket', target_amount: 180, target_date: null }, input);
        expect(env.verdict).toBe('skip');
        expect(card).toMatchObject({ kind: 'create_goal', name: 'Jacket', target_amount: 180 });
    });
});

describe('legacy clients and capability gates', () => {
    it('a build that declares no caps gets no card (and no claim it was done)', () => {
        const { env, card } = throughTheServer('Tap Confirm below to log it.', LOG_LUNCH, solonTurn('Log £12 for lunch', { clientCaps: undefined }));
        expect(env.action_proposal ?? null).toBeNull();
        expect(card).toBeNull();
        expect(env.text_reply).not.toMatch(/\bI['’]ve logged\b/i);
    });

    it('a call never gets a card', () => {
        const { env } = throughTheServer('I can set that up in the Solon chat.', LOG_LUNCH, solonTurn('Log £12 for lunch', { voiceCall: true, clientCaps: undefined }));
        expect(env.action_proposal ?? null).toBeNull();
    });

    it('kinds Solon may not propose are dropped even on a fully declared build', () => {
        const { env } = throughTheServer('Tap Confirm below.', { kind: 'delete_transaction', transaction_id: 't-1' }, solonTurn('Delete my last coffee'));
        expect(env.action_proposal ?? null).toBeNull();
    });

    it('the chat screen renders a proposal for either persona and refreshes context after a confirmed write', () => {
        const screen = fs.readFileSync(path.join(__dirname, '../app/assistant/[id].tsx'), 'utf8');
        const at = screen.indexOf('<ActionProposalCard');
        const gate = screen.slice(screen.lastIndexOf('{', at - 30), at);
        expect(gate).toContain('item.actionProposal && user');
        expect(gate).not.toMatch(/persona\s*===\s*'atlas'/);
        expect(screen.slice(at, at + 500)).toContain('onCompleted={() => { void fetchContext(); }}');
    });
});

// ── Reopening the chat (review, 29 Oct, finding 5) ───────────────────────────
import {
    CARD_CONFIRMED_NOTE,
    CARD_IN_FLIGHT_NOTE,
    CARD_PENDING_NOTE,
    CARD_UNKNOWN_NOTE,
    goalContributionRequestId,
    historyTextWithCardState,
    partialCardNote,
    restoredSolonProposal,
    solonCardStatesForHistory,
    solonCardStatesForMessages,
} from '../lib/solonCardPersistence';

describe('a Solon card survives leaving and reopening the chat', () => {
    /** The chat_history row the send path stores for this reply (chatHistoryContentFor), as the reload reads it back. */
    function storedRow(text: string, proposal: unknown) {
        const { env } = throughTheServer(text, proposal, solonTurn('Log £12 for lunch'));
        return { role: 'assistant', content: chatHistoryContentFor(env) };
    }
    function renderRestored(card: ActionProposal, ref = 'solon-msg-1') {
        return render(<ActionProposalCard proposal={card} userId="user-1" proposalRef={ref} currencyCode="GBP" goals={GOALS} verifyReceipt />);
    }

    it('the stored row carries the proposal, and the reload rebuilds the same card', () => {
        const row = storedRow("Twelve pounds for lunch. Check the details and confirm when you're ready.", LOG_LUNCH);
        expect(restoredSolonProposal(row, 'GBP')).toEqual(parseActionProposal(LOG_LUNCH, 'GBP'));
        // A plain reply, a user row and a kind Solon never proposes rebuild nothing.
        expect(restoredSolonProposal({ role: 'assistant', content: 'Nice one.' }, 'GBP')).toBeNull();
        expect(restoredSolonProposal({ role: 'user', content: row.content }, 'GBP')).toBeNull();
        expect(restoredSolonProposal({ role: 'assistant', content: JSON.stringify({ type: 'chat', text_reply: 'x', action_proposal: { kind: 'update_budget', monthly_budget: 900 } }) }, 'GBP')).toBeNull();
    });

    it('an unconfirmed card comes back pending, with Confirm live, after its receipt read finds nothing', async () => {
        const card = restoredSolonProposal(storedRow('Tap Confirm below to log it.', LOG_LUNCH), 'GBP')!;
        const { getByLabelText, queryByText } = renderRestored(card);
        await waitFor(() => expect(mockTxnIn).toHaveBeenCalledWith('external_id', ['local:solon-msg-1']));
        expect(queryByText('Logged to your spending.')).toBeNull();
        expect(getByLabelText('Confirm')).toBeTruthy();
    });

    it('a card confirmed on another device opens as done from the transaction receipt, and stays shut', async () => {
        mockTxnIn.mockResolvedValue({ data: [{ external_id: 'local:solon-msg-1' }], error: null });
        const card = restoredSolonProposal(storedRow('Tap Confirm below to log it.', LOG_LUNCH), 'GBP')!;
        const { findByText, queryByLabelText } = renderRestored(card);
        expect(await findByText('Logged to your spending.')).toBeTruthy();
        expect(queryByLabelText('Confirm')).toBeNull();
        expect(isProposalApplied(appliedProposalKey('user-1', 'solon-msg-1'))).toBe(true);
        expect(mockLogManual).not.toHaveBeenCalled();
    });

    it('a goal card reads the plan-action receipt; a contribution reads its request id', async () => {
        mockReceiptRead.mockResolvedValue({ data: { reference: 'solon-goal-1' }, error: null });
        const goal = parseActionProposal({ kind: 'create_goal', name: 'Jacket', target_amount: 180, target_date: null }, 'GBP')!;
        const g = renderRestored(goal, 'solon-goal-1');
        await waitFor(() => expect(mockReceiptRead).toHaveBeenCalledWith([['user_id', 'user-1'], ['reference', 'solon-goal-1']]));
        await waitFor(() => expect(g.queryByLabelText('Confirm')).toBeNull());
        g.unmount();

        const contribute = parseActionProposal({ kind: 'contribute_to_goal', goal_name: 'Holiday', amount: 20 }, 'GBP')!;
        renderRestored(contribute, 'solon-contrib-1');
        await waitFor(() => expect(mockContributionRead).toHaveBeenCalledWith([
            ['contributor_id', 'user-1'], ['request_id', goalContributionRequestId('user-1', 'solon-contrib-1', 'goal-1')],
        ]));
    });

    it('a failed receipt read shows neither done nor a fresh Confirm (review P2, 29 Oct)', async () => {
        mockTxnIn.mockResolvedValue({ data: null, error: { message: 'network' } });
        const card = restoredSolonProposal(storedRow('Tap Confirm below to log it.', LOG_LUNCH), 'GBP')!;
        const { findByText, queryByLabelText, queryByText } = renderRestored(card);
        expect(await findByText("Couldn't check if this was saved.")).toBeTruthy();
        expect(queryByLabelText('Confirm')).toBeNull();
        expect(queryByText('Logged to your spending.')).toBeNull();
        expect(queryByLabelText('Check again')).toBeTruthy();
        expect(isProposalApplied(appliedProposalKey('user-1', 'solon-msg-1'))).toBe(false);
    });

    it('a receipt read overtaken by a lost write keeps the attempt record (code review, 1 Nov)', async () => {
        // The read goes out, then this card's write starts and its response is lost; the older read finds nothing.
        let release!: (v: unknown) => void;
        mockTxnIn.mockImplementationOnce(() => new Promise((r) => { release = r; }));
        const key = appliedProposalKey('user-1', 'solon-msg-1');
        const card = restoredSolonProposal(storedRow('Tap Confirm below to log it.', LOG_LUNCH), 'GBP')!;
        const { findByText } = renderRestored(card);
        await waitFor(() => expect(mockTxnIn).toHaveBeenCalledTimes(1));
        await beginProposalWrite(key);
        settleProposalWrite(key, []);
        await act(async () => { release({ data: [], error: null }); });
        // Not "nothing was saved": the write may have landed after that snapshot.
        expect(await findByText("Couldn't check if this was saved.")).toBeTruthy();
        expect(proposalAttempt(key)).not.toBeNull();
    });

    it('the next turn says whether the card was confirmed, with no figures in the note', () => {
        expect(historyTextWithCardState('Twelve pounds for lunch.', true, false)).toBe(`Twelve pounds for lunch. ${CARD_PENDING_NOTE}`);
        expect(historyTextWithCardState('Twelve pounds for lunch.', true, true)).toBe(`Twelve pounds for lunch. ${CARD_CONFIRMED_NOTE}`);
        expect(historyTextWithCardState('Nice one.', false, false)).toBe('Nice one.');
        for (const note of [CARD_PENDING_NOTE, CARD_CONFIRMED_NOTE]) expect(note).not.toMatch(/[£$€₦\d]/);
    });

    it('the chat screen rebuilds Solon cards on every reload path and writes the card state into history', () => {
        const screen = fs.readFileSync(path.join(__dirname, '../app/assistant/[id].tsx'), 'utf8');
        const apply = screen.slice(screen.indexOf('const applyClientMeta = useCallback'), screen.indexOf('}, [persona]);', screen.indexOf('const applyClientMeta = useCallback')));
        expect(apply).toContain("persona !== 'solon'");
        expect(apply).toContain('restoredSolonProposal(decorated');
        expect(apply).toContain('restoredCard: true');
        // Both the first page and older pages go through applyClientMeta.
        expect(screen).toContain('[...data.map(applyClientMeta), ...localOnly]');
        expect(screen).toContain('.filter((m: Message) => !existingIds.has(m.id)).map(applyClientMeta)');
        expect(screen).toContain('verifyReceipt={item.restoredCard === true}');
        expect(screen).toContain('await solonCardStatesForMessages(user.id, sendable.slice(-24), goalRefsRef.current)');
        expect(screen).toContain("historyTextWithCardState(text, true, cardStates.get(msg.id) ?? { state: 'unknown' })");
    });
});

// ── A rebuilt card confirmed later (review follow-up, 29 Oct) ────────────────
import { EXPIRED_CARD_TEXT } from '../lib/proposalTiming';

describe('a card confirmed after the day it was offered', () => {
    const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString();
    function renderAt(card: ActionProposal, proposedAt: string | undefined, ref = 'solon-old-1') {
        return render(<ActionProposalCard proposal={card} userId="user-1" proposalRef={ref} currencyCode="GBP" goals={GOALS} verifyReceipt proposedAt={proposedAt} />);
    }

    it('a log is recorded at the time of the reply that carried it, never at the tap', async () => {
        const proposedAt = daysAgo(3);
        const card = parseActionProposal(LOG_LUNCH, 'GBP')!;
        const { getByLabelText, findByText } = renderAt(card, proposedAt);
        await waitFor(() => expect(mockTxnIn).toHaveBeenCalled());
        fireEvent.press(getByLabelText('Confirm'));
        expect(await findByText('Logged to your spending.')).toBeTruthy();
        expect(mockLogManual).toHaveBeenCalledTimes(1);
        expect(mockLogManual).toHaveBeenCalledWith(expect.objectContaining({ p_created_at: proposedAt, p_external_id: 'local:solon-old-1' }));
    });

    it('every row of a multi-log card carries the same reply time', async () => {
        const proposedAt = daysAgo(2);
        const card = parseActionProposal({ kind: 'log_transactions', items: [
            { amount: 4, description: 'Coffee', category: 'Food', type: 'expense' },
            { amount: 9, description: 'Bus', category: 'Transport', type: 'expense' },
        ] }, 'GBP')!;
        const { getByLabelText, findByText } = renderAt(card, proposedAt, 'solon-old-2');
        fireEvent.press(getByLabelText(/Log/));
        await findByText(/Logged/);
        expect(mockLogManual.mock.calls.map(([a]) => (a as { p_created_at: string }).p_created_at)).toEqual([proposedAt, proposedAt]);
    });

    it('a live card (no stored reply time) still logs at the tap', async () => {
        const before = Date.now();
        const { getByLabelText, findByText } = renderAt(parseActionProposal(LOG_LUNCH, 'GBP')!, undefined, 'solon-live-1');
        fireEvent.press(getByLabelText('Confirm'));
        await findByText('Logged to your spending.');
        const at = Date.parse((mockLogManual.mock.calls[0][0] as { p_created_at: string }).p_created_at);
        expect(at).toBeGreaterThanOrEqual(before);
    });

    it('a contribution offered on an earlier day says it expired and moves no money', async () => {
        const card = parseActionProposal({ kind: 'contribute_to_goal', goal_name: 'Holiday', amount: 20 }, 'GBP')!;
        const { findByText, queryByLabelText } = renderAt(card, daysAgo(2), 'solon-old-3');
        expect(await findByText(EXPIRED_CARD_TEXT)).toBeTruthy();
        expect(queryByLabelText(/Confirm|Add/)).toBeNull();
        expect(mockSaveToGoal).not.toHaveBeenCalled();
    });

    it('an expired contribution that was in fact confirmed (receipt found) shows done, not expired', async () => {
        mockContributionRead.mockResolvedValue({ data: { id: 'c-1' }, error: null });
        const card = parseActionProposal({ kind: 'contribute_to_goal', goal_name: 'Holiday', amount: 20 }, 'GBP')!;
        const ui = renderAt(card, daysAgo(2), 'solon-old-4');
        expect(await ui.findByText('Added to your goal.')).toBeTruthy();
        expect(ui.queryByText(EXPIRED_CARD_TEXT)).toBeNull();
        expect(mockSaveToGoal).not.toHaveBeenCalled();
    });

    it('an expired contribution whose write may have landed says it could not check, never "nothing was changed"', async () => {
        // A write was started on this device and its answer was lost; the receipt cannot be read.
        const key = appliedProposalKey('user-1', 'solon-old-6');
        await beginProposalWrite(key);
        settleProposalWrite(key);
        mockContributionRead.mockResolvedValue({ data: null, error: { message: 'offline' } });
        const card = parseActionProposal({ kind: 'contribute_to_goal', goal_name: 'Holiday', amount: 20 }, 'GBP')!;
        const ui = renderAt(card, daysAgo(2), 'solon-old-6');
        expect(await ui.findByText("Couldn't check if this was saved.")).toBeTruthy();
        expect(ui.queryByText(EXPIRED_CARD_TEXT)).toBeNull();
        // Online again, the receipt says nothing landed: now "nothing was changed" is true.
        mockContributionRead.mockResolvedValue({ data: null, error: null });
        fireEvent.press(ui.getByLabelText('Check again'));
        expect(await ui.findByText(EXPIRED_CARD_TEXT)).toBeTruthy();
        expect(mockSaveToGoal).not.toHaveBeenCalled();
    });

    it('a goal offered days ago can still be created (a late goal is what they asked for)', async () => {
        const card = parseActionProposal({ kind: 'create_goal', name: 'Jacket', target_amount: 180, target_date: null }, 'GBP')!;
        const { findByLabelText, queryByText } = renderAt(card, daysAgo(5), 'solon-old-5');
        expect(await findByLabelText(/Confirm|Create/)).toBeTruthy();
        expect(queryByText(EXPIRED_CARD_TEXT)).toBeNull();
    });

    it('the chat screen hands each card its reply time', () => {
        const screen = fs.readFileSync(path.join(__dirname, '../app/assistant/[id].tsx'), 'utf8');
        const at = screen.indexOf('<ActionProposalCard');
        expect(screen.slice(at, at + 600)).toContain('proposedAt={item.created_at}');
    });
});

// ── What the next turn is told after a partial, lost or unknowable write (review P2, 29 Oct) ──

describe('the next turn after a card write: the card and the history agree', () => {
    const REPLY = 'Three things to log.';
    const THREE = parseActionProposal({ kind: 'log_transactions', items: [
        { amount: 4, description: 'Coffee', category: 'Food', type: 'expense' },
        { amount: 9, description: 'Bus', category: 'Transport', type: 'expense' },
        { amount: 15, description: 'Lunch', category: 'Food', type: 'expense' },
    ] }, 'GBP')!;

    /**
     * A transactions table keyed by external_id, behind both the write RPC and the
     * receipt read: 'ok' commits and answers, 'fail' commits nothing, 'lost' commits
     * and the response never arrives. An existing key never inserts a second row.
     */
    let table: Map<string, Record<string, unknown>>;
    let receiptsDown: boolean;
    function fakeDb(behaviour: (externalId: string, call: number) => 'ok' | 'fail' | 'lost' = () => 'ok') {
        let call = 0;
        mockLogManual.mockImplementation(async (args: Record<string, unknown>) => {
            const id = String(args.p_external_id);
            const mode = behaviour(id, call++);
            if (mode === 'fail') return { data: null, error: { message: 'insert failed' } };
            const existed = table.has(id);
            if (!existed) table.set(id, args);
            if (mode === 'lost') return { data: null, error: { message: 'Network request failed' } };
            return { data: { transaction_id: `txn-${id}`, inserted: !existed, new_wallet_balance: 0 }, error: null };
        });
        mockTxnIn.mockImplementation(async (_column: string, ids: string[]) => (receiptsDown
            ? { data: null, error: { message: 'network' } }
            : { data: ids.filter((id) => table.has(id)).map((external_id) => ({ external_id })), error: null }));
    }
    beforeEach(() => {
        table = new Map();
        receiptsDown = false;
        fakeDb();
    });

    /** The history text the chat screen sends for these Solon replies (its exact calls). */
    async function nextTurn(messages: { id: string; proposal: ActionProposal; restored?: boolean }[]) {
        const rows = messages.map((m) => ({ id: m.id, role: 'assistant', actionProposal: m.proposal, restoredCard: m.restored }));
        const states = await solonCardStatesForMessages('user-1', rows, GOALS);
        return rows.map((m) => historyTextWithCardState(REPLY, true, states.get(m.id) ?? { state: 'unknown' }));
    }
    const noteOf = (text: string) => text.slice(REPLY.length).trim();
    function renderCard(proposal: ActionProposal, ref: string, restored = false) {
        const onCompleted = jest.fn();
        return { ...render(<ActionProposalCard proposal={proposal} userId="user-1" proposalRef={ref} currencyCode="GBP" goals={GOALS} onCompleted={onCompleted} verifyReceipt={restored} />), onCompleted };
    }

    it('1. two of three saved: the card offers to finish; the history names the saved items by position, no figures', async () => {
        fakeDb((id) => (id.endsWith(':2') ? 'fail' : 'ok'));
        const ui = renderCard(THREE, 'solon-batch-1');
        fireEvent.press(ui.getByLabelText('Log all'));
        expect(await ui.findByText('Logged 2 of 3. Try again to finish.')).toBeTruthy();
        expect(ui.getByLabelText('Log all')).toBeTruthy();
        expect(ui.queryByText('Logged to your spending.')).toBeNull();
        expect(ui.onCompleted).not.toHaveBeenCalled();

        const [text] = await nextTurn([{ id: 'solon-batch-1', proposal: THREE }]);
        expect(noteOf(text)).toBe(partialCardNote(['saved', 'saved', 'not_saved']));
        expect(noteOf(text)).toBe('[Card: only part of this was saved. Saved: the first and second items. Not saved: the third item. Do not offer the saved items again; the user can finish the rest with Try again on this card.]');
        expect(text).not.toContain('Nothing was saved');
        expect(text).not.toContain(CARD_CONFIRMED_NOTE);
        expect(noteOf(text)).not.toMatch(/[£$€₦\d]/);

        // The receipts unreadable on the next turn: what this device saw saved stays saved, the rest is "not known".
        receiptsDown = true;
        const [offline] = await nextTurn([{ id: 'solon-batch-1', proposal: THREE }]);
        expect(noteOf(offline)).toBe(partialCardNote(['saved', 'saved', 'unknown']));
        expect(noteOf(offline)).toContain('Not known: the third item.');
    });

    it('2. a committed write whose response was lost: the card shows done from the receipts; the history says confirmed', async () => {
        fakeDb(() => 'lost');
        const ui = renderCard(THREE, 'solon-lost-1');
        fireEvent.press(ui.getByLabelText('Log all'));
        expect(await ui.findByText('Logged to your spending.')).toBeTruthy();
        expect(ui.queryByLabelText('Log all')).toBeNull();
        expect(ui.onCompleted).toHaveBeenCalledTimes(1);
        expect(isProposalApplied(appliedProposalKey('user-1', 'solon-lost-1'))).toBe(true);
        expect(table.size).toBe(3);
        expect(await nextTurn([{ id: 'solon-lost-1', proposal: THREE }])).toEqual([`${REPLY} ${CARD_CONFIRMED_NOTE}`]);
    });

    it('2b. a lost response while the receipts are also unreadable: "unknown", never "nothing saved"; the retry finishes on the same keys', async () => {
        fakeDb((_id, call) => (call < 3 ? 'lost' : 'ok'));
        receiptsDown = true;
        const ui = renderCard(THREE, 'solon-lost-2');
        fireEvent.press(ui.getByLabelText('Log all'));
        expect(await ui.findByText("That didn't work. Try again.")).toBeTruthy();
        const [text] = await nextTurn([{ id: 'solon-lost-2', proposal: THREE }]);
        expect(noteOf(text)).toBe(CARD_UNKNOWN_NOTE);
        expect(text).not.toContain(CARD_PENDING_NOTE);

        receiptsDown = false;
        fireEvent.press(ui.getByLabelText('Log all'));
        expect(await ui.findByText('Logged to your spending.')).toBeTruthy();
        const ids = mockLogManual.mock.calls.map(([a]) => (a as { p_external_id: string }).p_external_id);
        expect(ids.slice(3)).toEqual(ids.slice(0, 3));
        expect(table.size).toBe(3);
        expect(mockAfterExpenseLogged).not.toHaveBeenCalled(); // every row was already there: no effect runs twice
        expect(await nextTurn([{ id: 'solon-lost-2', proposal: THREE }])).toEqual([`${REPLY} ${CARD_CONFIRMED_NOTE}`]);
    });

    it('2c. the app died mid-write (attempt recorded, no outcome): the receipts decide; unreadable ones mean unknown', async () => {
        const single = parseActionProposal(LOG_LUNCH, 'GBP')!;
        await beginProposalWrite(appliedProposalKey('user-1', 'solon-died-1'));
        table.set('local:solon-died-1', {}); // the write committed before the app went away
        __resetAppliedProposalsForTests(); // cold start: memory gone, the device's storage kept

        receiptsDown = true;
        expect((await nextTurn([{ id: 'solon-died-1', proposal: single }])).map(noteOf)).toEqual([CARD_UNKNOWN_NOTE]);
        receiptsDown = false;
        expect((await nextTurn([{ id: 'solon-died-1', proposal: single }])).map(noteOf)).toEqual([CARD_CONFIRMED_NOTE]);
    });

    it('3. retry completion: the same card logs only the missing row, on the same keys; the history becomes confirmed', async () => {
        fakeDb((id, call) => (id.endsWith(':2') && call < 3 ? 'fail' : 'ok'));
        const ui = renderCard(THREE, 'solon-retry-1');
        fireEvent.press(ui.getByLabelText('Log all'));
        expect(await ui.findByText('Logged 2 of 3. Try again to finish.')).toBeTruthy();
        fireEvent.press(ui.getByLabelText('Log all'));
        expect(await ui.findByText('Logged to your spending.')).toBeTruthy();

        const ids = mockLogManual.mock.calls.map(([a]) => (a as { p_external_id: string }).p_external_id);
        expect(ids.slice(0, 3)).toEqual(['local:solon-retry-1:0', 'local:solon-retry-1:1', 'local:solon-retry-1:2']);
        expect(ids.slice(3)).toEqual(ids.slice(0, 3));
        expect(table.size).toBe(3); // no duplicate row
        expect(mockAfterExpenseLogged).toHaveBeenCalledTimes(3); // once per row, never for a replay
        expect(ui.onCompleted).toHaveBeenCalledTimes(1);
        expect(await nextTurn([{ id: 'solon-retry-1', proposal: THREE }])).toEqual([`${REPLY} ${CARD_CONFIRMED_NOTE}`]);
    });

    it('4. reopened on another device, partly saved: the receipts rebuild "2 of 3" with retry, and the history says partial', async () => {
        table.set('local:solon-other-1:0', {});
        table.set('local:solon-other-1:1', {});
        const ui = renderCard(THREE, 'solon-other-1', true);
        expect(await ui.findByText('Logged 2 of 3. Try again to finish.')).toBeTruthy();
        expect(ui.getByLabelText('Log all')).toBeTruthy();
        const [text] = await nextTurn([{ id: 'solon-other-1', proposal: THREE, restored: true }]);
        expect(noteOf(text)).toBe(partialCardNote(['saved', 'saved', 'not_saved']));

        fireEvent.press(ui.getByLabelText('Log all'));
        expect(await ui.findByText('Logged to your spending.')).toBeTruthy();
        expect(table.size).toBe(3);
        expect(mockAfterExpenseLogged).toHaveBeenCalledTimes(1); // only the missing row was new
        expect(await nextTurn([{ id: 'solon-other-1', proposal: THREE, restored: true }])).toEqual([`${REPLY} ${CARD_CONFIRMED_NOTE}`]);
    });

    it('4b. reopened on another device, fully saved: done on the card, confirmed in the history, nothing written', async () => {
        for (const i of [0, 1, 2]) table.set(`local:solon-other-2:${i}`, {});
        const ui = renderCard(THREE, 'solon-other-2', true);
        expect(await ui.findByText('Logged to your spending.')).toBeTruthy();
        expect(ui.queryByLabelText('Log all')).toBeNull();
        expect(await nextTurn([{ id: 'solon-other-2', proposal: THREE, restored: true }])).toEqual([`${REPLY} ${CARD_CONFIRMED_NOTE}`]);
        expect(mockLogManual).not.toHaveBeenCalled();
    });

    it('5. the receipt read fails: the card is neither done nor fresh, the history says unknown; "Check again" recovers', async () => {
        receiptsDown = true;
        const ui = renderCard(THREE, 'solon-down-1', true);
        expect(await ui.findByText("Couldn't check if this was saved.")).toBeTruthy();
        expect(ui.queryByLabelText('Log all')).toBeNull();
        expect(ui.queryByText('Logged to your spending.')).toBeNull();
        const [text] = await nextTurn([{ id: 'solon-down-1', proposal: THREE, restored: true }]);
        expect(noteOf(text)).toBe(CARD_UNKNOWN_NOTE);
        expect(text).not.toContain('Nothing was saved');

        receiptsDown = false;
        fireEvent.press(ui.getByLabelText('Check again'));
        expect(await ui.findByLabelText('Log all')).toBeTruthy();
        expect(ui.queryByText("Couldn't check if this was saved.")).toBeNull();
        expect(await nextTurn([{ id: 'solon-down-1', proposal: THREE, restored: true }])).toEqual([`${REPLY} ${CARD_PENDING_NOTE}`]);
        expect(mockLogManual).not.toHaveBeenCalled();
    });

    it('6. a card never tapped: "not confirmed yet, nothing was saved" is still what the model is told', async () => {
        // Rebuilt from storage: the receipts are read and find nothing.
        const restored = renderCard(THREE, 'solon-fresh-1', true);
        await waitFor(() => expect(mockTxnIn).toHaveBeenCalled());
        expect(restored.getByLabelText('Log all')).toBeTruthy();
        expect(await nextTurn([{ id: 'solon-fresh-1', proposal: THREE, restored: true }])).toEqual([`${REPLY} ${CARD_PENDING_NOTE}`]);
        restored.unmount();

        // Shown live on this device and never started: the device itself is the evidence, no read needed.
        mockTxnIn.mockClear();
        const live = renderCard(THREE, 'solon-fresh-2');
        expect(live.getByLabelText('Log all')).toBeTruthy();
        expect(await nextTurn([{ id: 'solon-fresh-2', proposal: THREE }])).toEqual([`${REPLY} ${CARD_PENDING_NOTE}`]);
        expect(mockTxnIn).not.toHaveBeenCalled();
    });

    it('a write still running when the next message is sent: "still saving", neither saved nor nothing', async () => {
        let release: (v: unknown) => void = () => undefined;
        mockLogManual.mockImplementation(() => new Promise((resolve) => { release = resolve; }));
        const single = parseActionProposal(LOG_LUNCH, 'GBP')!;
        const ui = renderCard(single, 'solon-flight-1');
        fireEvent.press(ui.getByLabelText('Confirm'));
        await waitFor(() => expect(mockLogManual).toHaveBeenCalledTimes(1));
        expect((await nextTurn([{ id: 'solon-flight-1', proposal: single }])).map(noteOf)).toEqual([CARD_IN_FLIGHT_NOTE]);
        await act(async () => { release({ data: { transaction_id: 't-1', inserted: true }, error: null }); });
        expect(await ui.findByText('Logged to your spending.')).toBeTruthy();
        expect((await nextTurn([{ id: 'solon-flight-1', proposal: single }])).map(noteOf)).toEqual([CARD_CONFIRMED_NOTE]);
    });

    it('legacy device state: the old applied list still reads as confirmed; unreadable attempt records are ignored', async () => {
        await AsyncStorage.setItem('atlas_applied_proposals_v1', JSON.stringify(['user-1:solon-legacy-1', 42]));
        await AsyncStorage.setItem('atlas_card_attempts_v1', '{not json');
        __resetAppliedProposalsForTests();
        const single = parseActionProposal(LOG_LUNCH, 'GBP')!;
        const ui = renderCard(single, 'solon-legacy-1', true);
        expect(await ui.findByText('Logged to your spending.')).toBeTruthy();
        expect(await nextTurn([
            { id: 'solon-legacy-1', proposal: single, restored: true },
            { id: 'solon-legacy-2', proposal: single },
        ])).toEqual([`${REPLY} ${CARD_CONFIRMED_NOTE}`, `${REPLY} ${CARD_PENDING_NOTE}`]);
        expect(mockTxnIn).not.toHaveBeenCalled(); // the applied list is enough; a live untouched card needs no read
    });

    it('a plan has no receipt: only a card this device showed and never started is "not confirmed"', async () => {
        const plan = parseActionProposal({ kind: 'plan_day', date: '2026-10-31', amount: 40, label: 'Party' }, 'GBP')!;
        const states = await solonCardStatesForHistory('user-1', [
            { ref: 'solon-plan-live', proposal: plan, restored: false },
            { ref: 'solon-plan-restored', proposal: plan, restored: true },
        ]);
        expect(states.get('solon-plan-live')).toEqual({ state: 'unconfirmed' });
        expect(states.get('solon-plan-restored')).toEqual({ state: 'unknown' });
    });

    it('a goal card whose receipt read hangs is "unknown" after the timeout, never "nothing saved"', async () => {
        mockReceiptRead.mockImplementation(() => new Promise(() => undefined));
        const goal = parseActionProposal({ kind: 'create_goal', name: 'Jacket', target_amount: 180, target_date: null }, 'GBP')!;
        const states = await solonCardStatesForHistory('user-1', [{ ref: 'solon-goal-slow', proposal: goal, restored: true }], { timeoutMs: 20 });
        expect(states.get('solon-goal-slow')).toEqual({ state: 'unknown' });
    });

    it('no note carries a digit or a currency sign, whatever the positions', () => {
        const notes = [
            CARD_CONFIRMED_NOTE, CARD_PENDING_NOTE, CARD_IN_FLIGHT_NOTE, CARD_UNKNOWN_NOTE,
            partialCardNote(['saved', 'not_saved']),
            partialCardNote(['saved', 'unknown', 'not_saved', 'saved', 'saved', 'saved', 'saved', 'unknown']),
        ];
        for (const note of notes) expect(note).not.toMatch(/[£$€₦\d]/);
        expect(partialCardNote(['saved', 'unknown', 'not_saved', 'saved'])).toBe(
            '[Card: only part of this was saved. Saved: the first and fourth items. Not saved: the third item. Not known: the second item. Do not offer the saved items again; the user can finish the rest with Try again on this card.]',
        );
    });
});
