import React from 'react';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import { BudgetRebalanceCard } from '../components/BudgetRebalanceCard';
import { buildRestructureProposal } from '../lib/budgetRestructure';
import { Analytics } from '../lib/analytics';

const mockRpc = jest.fn();
const mockFetchPersonality = jest.fn();
const mockFetchDrift = jest.fn();
const mockConvert = jest.fn();
const mockLoadCommitted = jest.fn();
let mockCurrencyCode = 'GBP';
let mockUserId = 'budget-user';
let mockFocused = true;
let mockSnoozeUntil = 0;
const mockFocusListeners = new Set<() => void>();

jest.mock('@react-navigation/native', () => ({
    useFocusEffect: (effect: () => (() => void) | undefined) => {
        const React = require('react');
        const focused = React.useSyncExternalStore((listener: () => void) => {
            mockFocusListeners.add(listener);
            return () => mockFocusListeners.delete(listener);
        }, () => mockFocused);
        React.useEffect(() => focused ? effect() : undefined, [effect, focused]);
    },
}));

function setDashboardFocus(focused: boolean) {
    act(() => {
        mockFocused = focused;
        mockFocusListeners.forEach(listener => listener());
    });
}

jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { id: mockUserId } }) }));
jest.mock('../context/ProStatusContext', () => ({ useProStatus: () => ({ viewerIsPro: true }) }));
jest.mock('../context/CurrencyContext', () => ({ useCurrency: () => ({ currencyCode: mockCurrencyCode }) }));
jest.mock('../lib/supabase', () => ({ supabase: { rpc: (...args: unknown[]) => mockRpc(...args) } }));
jest.mock('../lib/financialPersonality', () => ({
    fetchFinancialPersonality: (...args: unknown[]) => mockFetchPersonality(...args),
    fetchPersonalityDrift: (...args: unknown[]) => mockFetchDrift(...args),
}));
jest.mock('../lib/budgetCommitments', () => ({ loadCommittedMonthly: (...args: unknown[]) => mockLoadCommitted(...args) }));
jest.mock('../lib/splitBillConversion', () => ({ convertMajorDebt: (...args: unknown[]) => mockConvert(...args) }));
jest.mock('../lib/budgetRestructure', () => {
    const actual = jest.requireActual('../lib/budgetRestructure');
    return { ...actual, buildRestructureProposal: jest.fn(actual.buildRestructureProposal) };
});
jest.mock('../lib/analytics', () => ({ Analytics: {
    budgetRebalanceShown: jest.fn(), budgetRebalanceReviewed: jest.fn(), budgetRebalanceDismissed: jest.fn(),
} }));
jest.mock('../lib/budgetRebalanceSnooze', () => ({
    APPLY_SNOOZE_MS: 30 * 24 * 60 * 60 * 1000, DISMISS_SNOOZE_MS: 14 * 24 * 60 * 60 * 1000,
    getRebalanceSnoozeUntil: jest.fn(async () => mockSnoozeUntil),
    isRebalanceSnoozed: (until: number, now: number) => until > now,
    snoozeRebalance: jest.fn(async (_userId: string, duration: number) => { mockSnoozeUntil = Date.now() + duration; }),
}));
jest.mock('../lib/i18n/translationStore', () => ({
    translateUiString: (text: string) => text,
    getActiveTranslationLanguage: () => 'en', subscribeActiveLanguage: () => () => {},
}));

const build = jest.mocked(buildRestructureProposal);
const realBuild = jest.requireActual<typeof import('../lib/budgetRestructure')>('../lib/budgetRestructure').buildRestructureProposal;
const baselines = [
    { category: 'Housing', mean_monthly: 500, sample_count: 3 },
    { category: 'Bills', mean_monthly: 50, sample_count: 3 },
    { category: 'Food', mean_monthly: 300, sample_count: 3 },
];
const defaultProps = { currentBudgets: {}, monthlyIncome: 4000, goals: [], currencySymbol: '£', onApply: jest.fn() };

beforeEach(() => {
    jest.clearAllMocks();
    mockLoadCommitted.mockReset();
    mockLoadCommitted.mockResolvedValue({ Subscriptions: 132.4 });
    // clearAllMocks keeps *Once queues; drop any a failing test left unconsumed
    // so one failure can't cascade into the next test.
    [mockRpc, mockFetchPersonality, mockFetchDrift, mockConvert].forEach(mock => mock.mockReset());
    build.mockReset().mockImplementation(realBuild);
    mockCurrencyCode = 'GBP';
    mockUserId = 'budget-user';
    mockFocused = true;
    mockSnoozeUntil = 0;
    mockFetchPersonality.mockResolvedValue({ baselines });
    mockFetchDrift.mockResolvedValue([]);
    mockRpc.mockResolvedValue({ data: { obligations: [] }, error: null });
    mockConvert.mockResolvedValue(null);
});
afterEach(() => jest.restoreAllMocks());

it('passes complete-month sample counts and the selected currency into the real proposal engine', async () => {
    const provisional = [{ category: 'Food', mean_monthly: 900, sample_count: 0 }];
    mockFetchPersonality.mockResolvedValue({ baselines: provisional });
    mockCurrencyCode = 'OMR';
    render(<BudgetRebalanceCard {...defaultProps} currencySymbol="OMR " currentBudgets={{ Food: 350, Savings: 600 }} />);
    await waitFor(() => expect(build).toHaveBeenCalledTimes(1));
    const input = build.mock.calls[0][0];
    expect(input.baselines).toBe(provisional);
    expect(input).toMatchObject({ currencyCode: 'OMR', currencySymbol: 'OMR ', baselines: [{ sample_count: 0 }] });
    // A zero count is evidence of a partial month, not the engine's legacy
    // fallback of three observed months. It must survive the dashboard wiring.
    expect(build.mock.results[0].type).toBe('return');
    expect(build.mock.results[0].value.proposedLimits.Food).toBeGreaterThan(350);
    expect(build.mock.results[0].value.proposedLimits.Food).toBeLessThan(900);
});

it('converts each obligation and reserves rent in Housing separately from Bills before applying', async () => {
    mockRpc.mockResolvedValue({ data: { total_monthly_needed: 999999, obligations: [
        { name: 'Apartment rent', monthly_needed: 1200, currency_code: 'usd' },
        { name: 'Electricity', monthly_needed: 80, currency_code: 'GBP' },
        { name: 'Phone', monthly_needed: 100, currency_code: 'EUR' },
    ] }, error: null });
    mockConvert.mockImplementation(async (amount: number, from: string, to: string) => {
        if (to !== 'GBP') return null;
        return { converted: from === 'USD' ? amount * 0.8 : amount * 0.9 };
    });
    const onApply = jest.fn();
    const ui = render(<BudgetRebalanceCard {...defaultProps} onApply={onApply} />);
    await waitFor(() => expect(ui.getByLabelText('Review and apply the rebalanced budget')).toBeTruthy());
    expect(mockRpc).toHaveBeenCalledWith('calculate_monthly_obligation_need', { p_user_id: 'budget-user' });
    expect(mockConvert).toHaveBeenCalledTimes(2);
    expect(mockConvert).toHaveBeenCalledWith(1200, 'USD', 'GBP');
    expect(mockConvert).toHaveBeenCalledWith(100, 'EUR', 'GBP');
    expect(build.mock.calls[0][0]).toMatchObject({ monthlyBillsNeed: 170, monthlyObligationFloors: { Housing: 960, Bills: 170 } });
    fireEvent.press(ui.getByLabelText('Review and apply the rebalanced budget'));
    expect(onApply).toHaveBeenCalledTimes(1);
    const [limits] = onApply.mock.calls[0];
    expect(limits.Housing).toBeGreaterThanOrEqual(960);
    expect(limits.Bills).toBe(170); // Rent must not also become a Bills floor.
    expect(Object.values(limits).reduce((sum: number, value) => sum + Number(value), 0)).toBeLessThanOrEqual(4000);
});

it('rebuilds the proposal and converts obligations again when the account currency changes', async () => {
    mockRpc.mockResolvedValue({ data: { obligations: [{ name: 'Mortgage', monthly_needed: 1000, currency_code: 'GBP' }] }, error: null });
    mockConvert.mockResolvedValue({ converted: 1250 });
    const ui = render(<BudgetRebalanceCard {...defaultProps} />);
    await waitFor(() => expect(build).toHaveBeenCalledTimes(1));
    expect(build.mock.calls[0][0]).toMatchObject({ currencyCode: 'GBP', monthlyBillsNeed: 0, monthlyObligationFloors: { Housing: 1000 } });
    expect(mockConvert).not.toHaveBeenCalled();
    mockCurrencyCode = 'USD';
    ui.rerender(<BudgetRebalanceCard {...defaultProps} currencySymbol="$" />);
    await waitFor(() => expect(build).toHaveBeenCalledTimes(2));
    expect(mockConvert).toHaveBeenCalledWith(1000, 'GBP', 'USD');
    expect(build.mock.calls[1][0]).toMatchObject({ currencyCode: 'USD', currencySymbol: '$', monthlyBillsNeed: 0, monthlyObligationFloors: { Housing: 1250 } });
});

it('does not promise bill coverage when an obligation cannot be converted', async () => {
    mockRpc.mockResolvedValue({ data: { obligations: [{ name: 'Rent', monthly_needed: 1200, currency_code: 'USD' }] }, error: null });
    mockConvert.mockResolvedValue(null);
    const ui = render(<BudgetRebalanceCard {...defaultProps} />);
    await waitFor(() => expect(mockConvert).toHaveBeenCalledWith(1200, 'USD', 'GBP'));
    await act(async () => {});
    expect(build).not.toHaveBeenCalled();
    expect(ui.queryByLabelText('Review and apply the rebalanced budget')).toBeNull();
});

it('shows the forecast separately from the constrained limits and applies the forecast-based proposal', async () => {
    const targetMonth = new Date().toISOString().slice(0, 7);
    const forecast = { target_month: targetMonth, expected_amount: 750, lower_amount: 650, upper_amount: 850,
        method: 'trend', confidence: 'medium', sample_months: 3, backtest_mae: null };
    const forecastBaselines = [{ category: 'Food', mean_monthly: 450, sample_count: 3, forecast }];
    mockFetchPersonality.mockResolvedValue({ baselines: forecastBaselines });
    const onApply = jest.fn();
    const ui = render(<BudgetRebalanceCard {...defaultProps} onApply={onApply} />);
    await waitFor(() => expect(ui.getByLabelText('Review and apply the rebalanced budget')).toBeTruthy());
    expect(build.mock.calls[0][0].baselines).toBe(forecastBaselines);
    expect(ui.getByText(/expected tracked spending is about £750/)).toBeTruthy();
    expect(ui.getByText(/Food: £750 \(estimated range £650–£850; recent trend\)/)).toBeTruthy();
    expect(ui.getByText(/Suggested limits account for your income/)).toBeTruthy();
    fireEvent.press(ui.getByLabelText('Review and apply the rebalanced budget'));
    expect(onApply).toHaveBeenCalledWith(expect.objectContaining({ Food: 750 }), expect.stringContaining('recent trend'));
});

it('does not claim to cover bills when forecast essentials exceed income', async () => {
    const targetMonth = new Date().toISOString().slice(0, 7);
    mockFetchPersonality.mockResolvedValue({ baselines: [{ category: 'Food', mean_monthly: 450, sample_count: 3,
        forecast: { target_month: targetMonth, expected_amount: 750, lower_amount: 650, upper_amount: 850,
            method: 'trend', confidence: 'medium', sample_months: 3, backtest_mae: null } }] });
    mockRpc.mockResolvedValue({ data: { obligations: [{ name: 'Rent', monthly_needed: 1000, currency_code: 'GBP' }] }, error: null });
    const ui = render(<BudgetRebalanceCard {...defaultProps} monthlyIncome={1200} />);
    await waitFor(() => expect(ui.getByText(/exceed your income/)).toBeTruthy());
    expect(ui.queryByText(/covers your bills/)).toBeNull();
    expect(ui.getByText(/expected tracked spending is about £750/)).toBeTruthy();
});

it('reads the newly learned forecast when the mounted dashboard regains focus', async () => {
    const targetMonth = new Date().toISOString().slice(0, 7);
    const initial = { category: 'Food', mean_monthly: 300, sample_count: 3,
        forecast: { target_month: targetMonth, expected_amount: 450, lower_amount: 350, upper_amount: 550,
            method: 'trend', confidence: 'medium', sample_months: 3, backtest_mae: null } };
    mockFetchPersonality.mockResolvedValueOnce({ baselines: [initial] });
    const onApply = jest.fn();
    const ui = render(<BudgetRebalanceCard {...defaultProps} onApply={onApply} />);
    await waitFor(() => expect(ui.getByText(/Food: £450/)).toBeTruthy());
    setDashboardFocus(false);
    mockFetchPersonality.mockResolvedValue({ baselines: [{ ...initial, mean_monthly: 450,
        forecast: { ...initial.forecast, expected_amount: 750, lower_amount: 650, upper_amount: 850 } }] });
    expect(mockFetchPersonality).toHaveBeenCalledTimes(1);
    setDashboardFocus(true);
    await waitFor(() => expect(ui.getByText(/Food: £750/)).toBeTruthy());
    expect(mockFetchPersonality).toHaveBeenCalledTimes(2);
    fireEvent.press(ui.getByLabelText('Review and apply the rebalanced budget'));
    expect(onApply).toHaveBeenCalledWith(expect.objectContaining({ Food: 750 }), expect.any(String));
});

it('ignores a delayed backend forecast after the dashboard loses focus', async () => {
    let resolveFetch!: (value: unknown) => void;
    mockFetchPersonality.mockImplementationOnce(() => new Promise(resolve => { resolveFetch = resolve; }));
    const ui = render(<BudgetRebalanceCard {...defaultProps} />);
    await waitFor(() => expect(mockFetchPersonality).toHaveBeenCalledTimes(1));
    setDashboardFocus(false);
    await act(async () => { resolveFetch({ baselines }); });
    expect(ui.queryByLabelText('Review and apply the rebalanced budget')).toBeNull();
    expect(mockRpc).not.toHaveBeenCalled();
    expect(build).not.toHaveBeenCalled();
});

it('keeps a dismissed card snoozed on refocus and allows new forecasts after expiry in the same session', async () => {
    const clock = jest.spyOn(Date, 'now').mockReturnValue(1000000);
    const ui = render(<BudgetRebalanceCard {...defaultProps} />);
    await waitFor(() => expect(ui.getByLabelText('Dismiss')).toBeTruthy());
    fireEvent.press(ui.getByLabelText('Dismiss'));
    expect(ui.queryByLabelText('Review and apply the rebalanced budget')).toBeNull();
    setDashboardFocus(false);
    setDashboardFocus(true);
    await act(async () => {});
    expect(mockFetchPersonality).toHaveBeenCalledTimes(1);
    expect(ui.queryByLabelText('Review and apply the rebalanced budget')).toBeNull();
    const expiry = mockSnoozeUntil;
    // A pending/failed storage write must not immediately undo the local snooze.
    mockSnoozeUntil = 0;
    setDashboardFocus(false);
    setDashboardFocus(true);
    await act(async () => {});
    expect(mockFetchPersonality).toHaveBeenCalledTimes(1);
    expect(ui.queryByLabelText('Review and apply the rebalanced budget')).toBeNull();
    clock.mockReturnValue(expiry + 1);
    mockFetchPersonality.mockResolvedValue({ baselines: [{ category: 'Food', mean_monthly: 600, sample_count: 3 }] });
    setDashboardFocus(false);
    setDashboardFocus(true);
    await waitFor(() => expect(ui.getByLabelText('Review and apply the rebalanced budget')).toBeTruthy());
    expect(mockFetchPersonality).toHaveBeenCalledTimes(2);
    expect(build.mock.calls[1][0].baselines[0].mean_monthly).toBe(600);
});

// Only a first load or new inputs may hide the card. A refresh on returning to
// the dashboard keeps the last settled proposal up until the new one lands.
function refocusDashboard() {
    setDashboardFocus(false);
    setDashboardFocus(true);
}
// Lets every already-resolved mock in the refresh chain run to completion.
const settle = () => act(async () => { await new Promise(resolve => setTimeout(resolve, 0)); });
const applyLabel = 'Review and apply the rebalanced budget';

it('keeps a visible card on screen while a focus refresh is loading, then updates it in place', async () => {
    const targetMonth = new Date().toISOString().slice(0, 7);
    const food = { category: 'Food', mean_monthly: 300, sample_count: 3,
        forecast: { target_month: targetMonth, expected_amount: 450, lower_amount: 350, upper_amount: 550,
            method: 'trend', confidence: 'medium', sample_months: 3, backtest_mae: null } };
    mockFetchPersonality.mockResolvedValueOnce({ baselines: [food] });
    const ui = render(<BudgetRebalanceCard {...defaultProps} />);
    await waitFor(() => expect(ui.getByText(/Food: £450/)).toBeTruthy());
    let finishRefresh!: (value: unknown) => void;
    mockFetchPersonality.mockImplementationOnce(() => new Promise(resolve => { finishRefresh = resolve; }));
    refocusDashboard();
    await waitFor(() => expect(mockFetchPersonality).toHaveBeenCalledTimes(2));
    expect(ui.getByText(/Food: £450/)).toBeTruthy();
    expect(ui.getByLabelText(applyLabel)).toBeTruthy();
    await act(async () => { finishRefresh({ baselines: [{ ...food, mean_monthly: 450,
        forecast: { ...food.forecast, expected_amount: 750, lower_amount: 650, upper_amount: 850 } }] }); });
    await waitFor(() => expect(ui.getByText(/Food: £750/)).toBeTruthy());
});

// The proposal on screen was built from data that did load, so a refresh that
// cannot read it again leaves the card alone rather than blinking it out.
it.each([
    ['the personality read fails', () => { mockFetchPersonality.mockResolvedValueOnce(null); }],
    ['obligations cannot load', () => { mockRpc.mockResolvedValueOnce({ data: null, error: { message: 'offline' } }); }],
    ['an obligation cannot be converted', () => {
        mockRpc.mockResolvedValueOnce({ data: { obligations: [{ name: 'Rent', monthly_needed: 1200, currency_code: 'USD' }] }, error: null });
    }],
])('keeps the card when a focus refresh finds %s', async (_case, prepareRefresh) => {
    const ui = render(<BudgetRebalanceCard {...defaultProps} />);
    await waitFor(() => expect(ui.getByLabelText(applyLabel)).toBeTruthy());
    prepareRefresh();
    refocusDashboard();
    await settle();
    expect(mockFetchPersonality).toHaveBeenCalledTimes(2);
    expect(build).toHaveBeenCalledTimes(1);
    expect(ui.getByLabelText(applyLabel)).toBeTruthy();
});

it.each([
    ['no spending baselines', () => { mockFetchPersonality.mockResolvedValueOnce({ baselines: [] }); }],
    ['the budget now fits', () => { build.mockReturnValueOnce({ ...build.mock.results[0].value, warranted: false }); }],
])('hides the card when a focus refresh settles on %s', async (_case, prepareRefresh) => {
    const ui = render(<BudgetRebalanceCard {...defaultProps} />);
    await waitFor(() => expect(ui.getByLabelText(applyLabel)).toBeTruthy());
    prepareRefresh();
    refocusDashboard();
    await settle();
    expect(mockFetchPersonality).toHaveBeenCalledTimes(2);
    expect(ui.queryByLabelText(applyLabel)).toBeNull();
});

// A proposal for old inputs must not linger (e.g. right after saving a budget),
// and the recompute must see the new ones: a stale closure would show one
// account's proposal to another, or reserve the wrong amount for goals.
it.each([
    ['the signed-in user', () => { mockUserId = 'other-user'; return {}; },
        () => expect(mockRpc).toHaveBeenLastCalledWith('calculate_monthly_obligation_need', { p_user_id: 'other-user' })],
    ['the budget', () => ({ currentBudgets: { Food: 300 } }),
        () => expect(build.mock.calls[1][0].currentBudgets).toEqual({ Food: 300 })],
    ['the goals', () => ({ goals: [{ target_amount: 1200, current_amount: 0, currency_code: 'GBP',
        target_date: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString() }] }),
        () => expect(build.mock.calls[1][0].monthlyGoalsNeed).toBeGreaterThan(0)],
    ['the monthly income', () => ({ monthlyIncome: 5000 }),
        () => expect(build.mock.calls[1][0].monthlyIncome).toBe(5000)],
    ['the currency', () => { mockCurrencyCode = 'USD'; return { currencySymbol: '$' }; },
        () => expect(build.mock.calls[1][0]).toMatchObject({ currencyCode: 'USD', currencySymbol: '$' })],
])('hides the card at once and recomputes when %s changes', async (_case, change, expectRecomputed) => {
    const ui = render(<BudgetRebalanceCard {...defaultProps} />);
    await waitFor(() => expect(ui.getByLabelText(applyLabel)).toBeTruthy());
    let finishRefresh!: (value: unknown) => void;
    mockFetchPersonality.mockImplementationOnce(() => new Promise(resolve => { finishRefresh = resolve; }));
    // A fresh onApply makes the memoised card re-read the mocked hooks.
    ui.rerender(<BudgetRebalanceCard {...defaultProps} {...change()} onApply={jest.fn()} />);
    expect(ui.queryByLabelText(applyLabel)).toBeNull();
    await waitFor(() => expect(mockFetchPersonality).toHaveBeenCalledTimes(2));
    await act(async () => { finishRefresh({ baselines }); });
    await waitFor(() => expect(build).toHaveBeenCalledTimes(2));
    expectRecomputed();
});

it('brings a dismissed card back only with a freshly computed proposal', async () => {
    const clock = jest.spyOn(Date, 'now').mockReturnValue(1000000);
    const ui = render(<BudgetRebalanceCard {...defaultProps} />);
    await waitFor(() => expect(ui.getByLabelText('Dismiss')).toBeTruthy());
    // Dismissed while a focus refresh is still loading: its result must not undo that.
    let finishRefresh!: (value: unknown) => void;
    mockFetchPersonality.mockImplementationOnce(() => new Promise(resolve => { finishRefresh = resolve; }));
    refocusDashboard();
    await waitFor(() => expect(mockFetchPersonality).toHaveBeenCalledTimes(2));
    fireEvent.press(ui.getByLabelText('Dismiss'));
    await act(async () => { finishRefresh({ baselines }); });
    await settle();
    expect(ui.queryByLabelText(applyLabel)).toBeNull();
    // The snooze lapses with no refocus in between. The pre-dismiss proposal must
    // not flash back while the next refresh loads; only its result may show.
    clock.mockReturnValue(mockSnoozeUntil + 1);
    let finishNext!: (value: unknown) => void;
    mockFetchPersonality.mockImplementationOnce(() => new Promise(resolve => { finishNext = resolve; }));
    refocusDashboard();
    await waitFor(() => expect(mockFetchPersonality).toHaveBeenCalledTimes(3));
    expect(ui.queryByLabelText(applyLabel)).toBeNull();
    await act(async () => { finishNext({ baselines: [{ category: 'Food', mean_monthly: 600, sample_count: 3 }] }); });
    await waitFor(() => expect(ui.getByLabelText(applyLabel)).toBeTruthy());
    const lastBuild = build.mock.calls[build.mock.calls.length - 1][0];
    expect(lastBuild.baselines[0].mean_monthly).toBe(600);
    // First appearance and the fresh one; the dropped mid-refresh result never showed.
    expect(Analytics.budgetRebalanceShown).toHaveBeenCalledTimes(2);
});

it('logs one impression per appearance, not one per refresh', async () => {
    const shown = jest.mocked(Analytics.budgetRebalanceShown);
    const ui = render(<BudgetRebalanceCard {...defaultProps} />);
    await waitFor(() => expect(ui.getByLabelText(applyLabel)).toBeTruthy());
    expect(shown).toHaveBeenCalledTimes(1);
    // Refreshes that update the card in place are the same impression.
    refocusDashboard();
    await settle();
    refocusDashboard();
    await settle();
    expect(build).toHaveBeenCalledTimes(3);
    expect(shown).toHaveBeenCalledTimes(1);
    // New inputs hide it; coming back with a new proposal is a new impression.
    ui.rerender(<BudgetRebalanceCard {...defaultProps} currentBudgets={{ Food: 300 }} />);
    await settle();
    expect(ui.getByLabelText(applyLabel)).toBeTruthy();
    expect(shown).toHaveBeenCalledTimes(2);
});

// User report 2026-09-26: the suggested budget cut Subscriptions below the
// bills already signed up for. The card hands those to the engine as a floor.
it('passes signed-up subscriptions into the engine as a floor', async () => {
    mockFetchPersonality.mockResolvedValue({ baselines: [{ category: 'Food', mean_monthly: 900, sample_count: 3 }] });
    render(<BudgetRebalanceCard {...defaultProps} />);
    await waitFor(() => expect(build).toHaveBeenCalledTimes(1));
    expect(mockLoadCommitted).toHaveBeenCalledWith('budget-user', expect.any(String));
    expect(build.mock.calls[0][0].committedMonthly).toEqual({ Subscriptions: 132.4 });
});

it('proposes nothing when subscriptions cannot load', async () => {
    mockFetchPersonality.mockResolvedValue({ baselines: [{ category: 'Food', mean_monthly: 900, sample_count: 3 }] });
    mockLoadCommitted.mockRejectedValue(new Error('offline'));
    render(<BudgetRebalanceCard {...defaultProps} />);
    await waitFor(() => expect(mockLoadCommitted).toHaveBeenCalled());
    await act(async () => { await Promise.resolve(); });
    expect(build).not.toHaveBeenCalled();
});
