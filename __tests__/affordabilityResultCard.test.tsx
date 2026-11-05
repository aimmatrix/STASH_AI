jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
/**
 * AffordabilityResultCard — the server's "can I afford it?" verdict as a card.
 *
 * Pins the design contract: the verdict in words, one number, and a primary
 * button only when it helps (a "yes" for a named one-off, on a reply from this
 * session). "Log {amount}" goes through log_manual_transaction keyed on the
 * message id, then afterExpenseLogged under the affordability surface.
 */
import React from 'react';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';

const mockLogManual = jest.fn();
const mockAfterExpenseLogged = jest.fn();
const mockGetCachedCategory = jest.fn();

jest.mock('expo-linear-gradient', () => ({ LinearGradient: 'LinearGradient' }));
jest.mock('../lib/i18n/translationStore', () => ({
    getActiveTranslationLanguage: () => 'en',
    subscribeActiveLanguage: () => () => undefined,
    translateUiString: (value: string) => value,
    fillTokens: (template: string, vars: Record<string, string>) =>
        Object.entries(vars).reduce((acc, [k, v]) => acc.split(k).join(v), template),
}));

jest.mock('../lib/supabase', () => ({
    supabase: {
        rpc: (name: string, args: unknown) => {
            if (name !== 'log_manual_transaction') throw new Error(`unexpected rpc ${name}`);
            return mockLogManual(args);
        },
        from: (table: string) => { throw new Error(`unexpected table ${table}`); },
    },
}));

jest.mock('../lib/afterExpenseLogged', () => ({
    afterExpenseLogged: (...a: unknown[]) => mockAfterExpenseLogged(...a),
    trackTransactionLogged: jest.fn(),
}));
jest.mock('../lib/merchantCategoryCache', () => ({ getCachedCategory: (...a: unknown[]) => mockGetCachedCategory(...a) }));
jest.mock('../lib/offlineEvents', () => ({ emitDashboardInvalidate: jest.fn() }));
jest.mock('../lib/subscription', () => ({ canCreateGoal: jest.fn(), canCreatePot: jest.fn() }));
jest.mock('../lib/goals', () => ({ emitGoalsChanged: jest.fn() }));
jest.mock('../hooks/useGoalWithdrawals', () => ({ useGoalWithdrawals: () => ({ saveToGoal: jest.fn() }) }));
jest.mock('expo-haptics', () => ({
    notificationAsync: jest.fn().mockResolvedValue(undefined),
    NotificationFeedbackType: { Success: 'success' },
}));
// ActionProposalCard (imported for logProposedItems) now carries the plan_day card, which
// reaches the engine's pay-cycle helpers (calendar module) and the plan store (analytics).
jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(),
    getCalendarsAsync: jest.fn(),
    getEventsAsync: jest.fn(),
    EntityTypes: { EVENT: 'event' },
}));
jest.mock('../lib/spendPlanStore', () => ({ planBigDay: jest.fn() }));
// Analytics: the expense journey's events land here (lib/analytics is required lazily by the tracker).
const mockTrack = jest.fn();
jest.mock('../lib/analytics', () => ({ track: (...a: unknown[]) => mockTrack(...a) }));
jest.mock('expo-crypto', () => ({ randomUUID: () => jest.requireActual('crypto').randomUUID() }));

import { AffordabilityResultCard } from '../components/chat/AffordabilityResultCard';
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
import { parseAffordabilityResult, type AffordabilityResultV1 } from '../lib/affordabilityResult';

const result = (over: Record<string, unknown> = {}) => parseAffordabilityResult({
    version: 1, verdict: 'yes', currency: 'GBP', item: 'Nike trainers', price: 60, per: 'once',
    split_ways: null, your_share: null, window: 'today', window_days: 1, window_budget: 80,
    left_after: 20, per_day_after: 18.5, ceiling: 150, next_money_date: '2026-09-30',
    wait_until: null, daily_impact: null, yearly_cost: null, reason_code: 'fits_today', ...over,
}) as AffordabilityResultV1;

function setup(r: AffordabilityResultV1, opts: { canLog?: boolean; userId?: string | null } = {}) {
    const onLogged = jest.fn();
    const ui = render(
        <AffordabilityResultCard
            result={r}
            userId={opts.userId === undefined ? 'user-1' : opts.userId}
            messageRef="msg-7"
            canLog={opts.canLog ?? true}
            onLogged={onLogged}
        />,
    );
    return { ...ui, onLogged };
}

beforeEach(() => {
    jest.clearAllMocks();
    __resetExpenseJourneysForTests();
    resetPolicyViolations();
    mockGetCachedCategory.mockResolvedValue(null);
    mockLogManual.mockResolvedValue({ data: { transaction_id: 'txn-1', inserted: true }, error: null });
});

it('says the verdict, one number and what it is', () => {
    const ui = setup(result());
    expect(ui.getByText('Yes, you can afford it.')).toBeTruthy();
    expect(ui.getByText(/18\.50/)).toBeTruthy();
    expect(ui.getByText('a day to spend after this')).toBeTruthy();
});

it('"Log £60" logs the purchase once, as an expense, under the affordability surface', async () => {
    mockGetCachedCategory.mockResolvedValue('Shopping');
    const ui = setup(result());
    const button = ui.getByLabelText(/^Log .*60/);

    act(() => {
        fireEvent.press(button);
        fireEvent.press(button);
    });

    await waitFor(() => expect(ui.getByText('Logged to your spending.')).toBeTruthy());
    expect(mockLogManual).toHaveBeenCalledTimes(1);
    expect(mockLogManual).toHaveBeenCalledWith(expect.objectContaining({
        p_user_id: 'user-1',
        p_amount: -60,
        p_type: 'expense',
        p_merchant: 'Nike trainers',
        p_category: 'Shopping',
        p_external_id: 'local:msg-7:afford',
    }));
    expect(mockAfterExpenseLogged).toHaveBeenCalledWith(
        'user-1', expect.objectContaining({ amount: 60, category: 'Shopping' }), 'atlas_affordability', { journeyId: expect.any(String) },
    );
    expect(ui.onLogged).toHaveBeenCalledTimes(1);
    // Analytics: one journey, started at the tap, ended saved; no save_result for a durable save.
    const events = journeyEvents();
    expect(events.map(([name]) => name)).toEqual(['expense_journey_started', 'expense_journey_ended']);
    expect(events[0][1]).toMatchObject({ surface: 'atlas_affordability', entry_point: 'atlas_affordability_card', start_kind: 'commit_tap' });
    expect(events[1][1]).toMatchObject({
        outcome: 'saved', persistence: 'server_confirmed', items_saved_band: '1', final_input_method: 'atlas_affordability', save_try_count: 1,
    });
    expect(mockAfterExpenseLogged.mock.calls[0][3]).toEqual({ journeyId: events[0][1].journey_id });
    expect(JSON.stringify(events)).not.toContain('Nike');
    expect(JSON.stringify(events)).not.toContain('msg-7');
});

it('a failed log says so and can be retried', async () => {
    mockLogManual.mockResolvedValueOnce({ data: null, error: { message: 'offline' } });
    const ui = setup(result());

    fireEvent.press(ui.getByLabelText(/^Log .*60/));
    await waitFor(() => expect(ui.getByText("That didn't work. Try again.")).toBeTruthy());
    expect(ui.onLogged).not.toHaveBeenCalled();

    fireEvent.press(ui.getByLabelText(/^Log .*60/));
    await waitFor(() => expect(ui.getByText('Logged to your spending.')).toBeTruthy());
    // Analytics: the retry is the same journey's second save try.
    const events = journeyEvents();
    expect(events.map(([name]) => name)).toEqual(['expense_journey_started', 'expense_save_result', 'expense_journey_ended']);
    expect(events[1][1]).toMatchObject({ outcome: 'failed', save_try: 1, items_not_saved_band: '1' });
    expect(events[2][1]).toMatchObject({ outcome: 'saved', save_try_count: 2, error_count: 1 });
});

it('leaving the card after a failed log ends its journey failed', async () => {
    mockLogManual.mockResolvedValueOnce({ data: null, error: { message: 'offline' } });
    const ui = setup(result());
    fireEvent.press(ui.getByLabelText(/^Log .*60/));
    await waitFor(() => expect(ui.getByText("That didn't work. Try again.")).toBeTruthy());
    ui.unmount();
    const ended = journeyEvents().find(([name]) => name === 'expense_journey_ended')?.[1];
    expect(ended).toMatchObject({ outcome: 'failed', exit_via: 'unmount' });
});

it('leaving the card while the log is in flight waits for it: a log that lands ends saved, not abandoned', async () => {
    let answer: (value: unknown) => void = () => {};
    mockLogManual.mockImplementationOnce(() => new Promise((resolve) => { answer = resolve; }));
    const ui = setup(result());
    fireEvent.press(ui.getByLabelText(/^Log .*60/));
    await act(async () => {});
    expect(mockLogManual).toHaveBeenCalledTimes(1);
    ui.unmount();
    expect(journeyEvents().map(([name]) => name)).toEqual(['expense_journey_started']);
    await act(async () => answer({ data: { transaction_id: 'txn-1', inserted: true }, error: null }));
    expect(journeyEvents().map(([name]) => name)).toEqual(['expense_journey_started', 'expense_journey_ended']);
    expect(journeyEvents()[1][1]).toMatchObject({ outcome: 'saved', persistence: 'server_confirmed' });
});

it('leaving the card while the log is in flight, then the log throws: ended failed, exit unmount', async () => {
    let fail: (error: unknown) => void = () => {};
    mockLogManual.mockImplementationOnce(() => new Promise((_, reject) => { fail = reject; }));
    const ui = setup(result());
    fireEvent.press(ui.getByLabelText(/^Log .*60/));
    await act(async () => {});
    ui.unmount();
    await act(async () => fail(new Error('Network request failed')));
    const ended = journeyEvents().find(([name]) => name === 'expense_journey_ended')?.[1];
    expect(ended).toMatchObject({ outcome: 'failed', exit_via: 'unmount' });
});

it('offers no button on a reloaded reply, without a user, or when logging would not help', () => {
    expect(setup(result(), { canLog: false }).queryByLabelText(/^Log /)).toBeNull();
    expect(setup(result(), { userId: null }).queryByLabelText(/^Log /)).toBeNull();
    expect(setup(result({ verdict: 'yes_if' })).queryByLabelText(/^Log /)).toBeNull();
    expect(setup(result({ item: null })).queryByLabelText(/^Log /)).toBeNull();
});

it('not yet: how far short, and no button', () => {
    const ui = setup(result({ verdict: 'not_yet', price: 200, left_after: null, per_day_after: null, ceiling: 150 }));
    expect(ui.getByText('Not yet.')).toBeTruthy();
    expect(ui.getByText(/50\.00/)).toBeTruthy();
    expect(ui.getByText('short right now')).toBeTruthy();
    expect(ui.queryByLabelText(/^Log /)).toBeNull();
});

it('no price: the most they can spend in the window', () => {
    const ui = setup(result({ verdict: 'no_price', price: null, ceiling: 40, window: 'weekend' }));
    expect(ui.getByText('You can spend up to')).toBeTruthy();
    expect(ui.getByText(/40\.00/)).toBeTruthy();
    expect(ui.getByText('this weekend')).toBeTruthy();
});
