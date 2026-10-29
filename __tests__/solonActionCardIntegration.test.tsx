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
import { __resetAppliedProposalsForTests, appliedProposalKey, isProposalApplied, markProposalApplied } from '../lib/appliedProposals';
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
import { CARD_CONFIRMED_NOTE, CARD_PENDING_NOTE, goalContributionRequestId, historyTextWithCardState, restoredSolonProposal } from '../lib/solonCardPersistence';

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

    it('a failed receipt read changes nothing (never done on a guess)', async () => {
        mockTxnIn.mockResolvedValue({ data: null, error: { message: 'network' } });
        const card = restoredSolonProposal(storedRow('Tap Confirm below to log it.', LOG_LUNCH), 'GBP')!;
        const { getByLabelText } = renderRestored(card);
        await waitFor(() => expect(mockTxnIn).toHaveBeenCalled());
        expect(getByLabelText('Confirm')).toBeTruthy();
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
        expect(screen).toContain('historyTextWithCardState(text, true, isProposalApplied(appliedProposalKey(user.id, msg.id)))');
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
