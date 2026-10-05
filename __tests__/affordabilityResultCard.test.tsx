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

import { AffordabilityResultCard } from '../components/chat/AffordabilityResultCard';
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
    expect(mockAfterExpenseLogged).toHaveBeenCalledWith('user-1', expect.objectContaining({ amount: 60, category: 'Shopping' }), 'atlas_affordability');
    expect(ui.onLogged).toHaveBeenCalledTimes(1);
});

it('a failed log says so and can be retried', async () => {
    mockLogManual.mockResolvedValueOnce({ data: null, error: { message: 'offline' } });
    const ui = setup(result());

    fireEvent.press(ui.getByLabelText(/^Log .*60/));
    await waitFor(() => expect(ui.getByText("That didn't work. Try again.")).toBeTruthy());
    expect(ui.onLogged).not.toHaveBeenCalled();

    fireEvent.press(ui.getByLabelText(/^Log .*60/));
    await waitFor(() => expect(ui.getByText('Logged to your spending.')).toBeTruthy());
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
