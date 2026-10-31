import React from 'react';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import { BudgetRebalanceCard } from '../components/BudgetRebalanceCard';
import { buildRestructureProposal, REBALANCE_REASONS } from '../lib/budgetRestructure';
import { Analytics } from '../lib/analytics';

const mockLoadInputs = jest.fn();
const mockFetchPersonality = jest.fn();
const mockFetchDrift = jest.fn();
const mockConvert = jest.fn();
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
jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(), getCalendarsAsync: jest.fn(), getEventsAsync: jest.fn(), EntityTypes: { EVENT: 'event' },
}));
jest.mock('../lib/supabase', () => ({ supabase: {} }));
jest.mock('../lib/exchangeRates', () => ({ getExchangeRate: jest.fn(async () => null) }));
// Every bill comes from the shared loader (lib/budgetInputs); the real
// budgetCommitmentsFromInputs turns what it loads into monthly amounts.
jest.mock('../lib/budgetInputs', () => ({
    ...jest.requireActual('../lib/budgetInputs'),
    loadBudgetBuildInputs: (...args: unknown[]) => mockLoadInputs(...args),
}));
jest.mock('../lib/financialPersonality', () => ({
    fetchFinancialPersonality: (...args: unknown[]) => mockFetchPersonality(...args),
    fetchPersonalityDrift: (...args: unknown[]) => mockFetchDrift(...args),
}));
jest.mock('../lib/splitBillConversion', () => ({ convertMajorDebt: (...args: unknown[]) => mockConvert(...args) }));
jest.mock('../lib/budgetRestructure', () => {
    const actual = jest.requireActual('../lib/budgetRestructure');
    return { ...actual, buildRestructureProposal: jest.fn(actual.buildRestructureProposal) };
});
jest.mock('../lib/analytics', () => ({ Analytics: {
    budgetRebalanceShown: jest.fn(), budgetRebalanceReviewed: jest.fn(),
} }));
jest.mock('../lib/budgetRebalanceSnooze', () => ({
    APPLY_SNOOZE_MS: 30 * 24 * 60 * 60 * 1000, DISMISS_SNOOZE_MS: 14 * 24 * 60 * 60 * 1000,
    getRebalanceSnoozeUntil: jest.fn(async () => mockSnoozeUntil),
    isRebalanceSnoozed: (until: number, now: number) => until > now,
    snoozeRebalance: jest.fn(async (_userId: string, duration: number) => { mockSnoozeUntil = Date.now() + duration; }),
}));
// English unless a test swaps in a few translations.
let mockDictionary: Record<string, string> = {};
jest.mock('../lib/i18n/translationStore', () => ({
    translateUiString: (text: string) => mockDictionary[text] ?? text,
    fillTokens: (template: string, vars: Record<string, string>) =>
        Object.entries(vars).reduce((acc, [token, value]) => acc.split(token).join(value), template),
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

const inDays = (days: number) => {
    const d = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
/** A tracked GBP subscription: £132.40 a month in Subscriptions. */
const PHONE_PLAN = { id: 'sub-1', name: 'Phone plan', merchant: 'Phone plan', amount: 132.4, cycle: 'monthly', category: 'Subscriptions',
    next_billing_date: inDays(10), is_active: true, is_sample: false, currency_code: null };
/** What lib/budgetInputs would load: the bills, no history, no balance. */
function billsLoaded(over: {
    obligations?: { id: string; name: string; total_amount: number; frequency?: string; next_due_date?: string; currency_code?: string }[];
    subscriptions?: Record<string, unknown>[];
    rates?: [string, number][];
} = {}) {
    return (_client: unknown, _userId: string, opts: { homeCurrency: string; now: Date }) => Promise.resolve({
        now: opts.now,
        homeCurrency: opts.homeCurrency,
        transactions: [],
        historyStart: opts.now.toISOString(),
        subscriptions: over.subscriptions ?? [PHONE_PLAN],
        sources: {
            recurring: [],
            obligations: (over.obligations ?? []).map(o => ({ frequency: 'monthly', next_due_date: inDays(12), is_active: true, ...o })),
            pots: [],
            planned: [],
        },
        rates: new Map(over.rates ?? []),
        ratesCheckedAt: null,
        cash: null,
        payday: null,
    });
}

beforeEach(() => {
    jest.clearAllMocks();
    // clearAllMocks keeps *Once queues; drop any a failing test left unconsumed
    // so one failure can't cascade into the next test.
    [mockLoadInputs, mockFetchPersonality, mockFetchDrift, mockConvert].forEach(mock => mock.mockReset());
    build.mockReset().mockImplementation(realBuild);
    mockCurrencyCode = 'GBP';
    mockUserId = 'budget-user';
    mockFocused = true;
    mockSnoozeUntil = 0;
    mockFetchPersonality.mockResolvedValue({ baselines });
    mockFetchDrift.mockResolvedValue([]);
    mockLoadInputs.mockImplementation(billsLoaded());
    mockConvert.mockResolvedValue(null);
});
afterEach(() => {
    jest.restoreAllMocks();
    mockDictionary = {};
});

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

it('reserves every bill from the shared inventory: rent in Housing, the rest and a converted foreign bill in Bills', async () => {
    mockLoadInputs.mockImplementation(billsLoaded({
        // Obligation amounts are read in the home currency whatever their tag
        // (the currency switch rescales them and keeps the tag): no conversion.
        obligations: [
            { id: 'o1', name: 'Apartment rent', total_amount: 960, currency_code: 'USD' },
            { id: 'o2', name: 'Electricity', total_amount: 80, currency_code: 'GBP' },
        ],
        // A store-billed subscription in EUR is converted with the loaded rate.
        subscriptions: [{ ...PHONE_PLAN, id: 'sub-eur', name: 'Phone', merchant: 'Phone', amount: 100, category: 'Bills', currency_code: 'EUR' }],
        rates: [['EUR', 0.9]],
    }));
    const onApply = jest.fn();
    const ui = render(<BudgetRebalanceCard {...defaultProps} onApply={onApply} />);
    await waitFor(() => expect(ui.getByTestId('budget-rebalance-row')).toBeTruthy());
    expect(mockLoadInputs).toHaveBeenCalledWith(expect.anything(), 'budget-user', expect.objectContaining({ homeCurrency: 'GBP' }));
    expect(build.mock.calls[0][0].committedMonthly).toEqual({ Housing: 960, Bills: 170 });
    expect(build.mock.calls[0][0]).not.toHaveProperty('monthlyObligationFloors');
    fireEvent.press(ui.getByTestId('budget-rebalance-row'));
    expect(onApply).toHaveBeenCalledTimes(1);
    const [limits] = onApply.mock.calls[0];
    expect(limits.Housing).toBeGreaterThanOrEqual(960);
    expect(limits.Bills).toBeGreaterThanOrEqual(170); // £80 bill + £90 converted, added, not the larger of the two.
    expect(Object.values(limits).reduce((sum: number, value) => sum + Number(value), 0)).toBeLessThanOrEqual(4000);
});

it('rebuilds the proposal with the new home currency when the account currency changes', async () => {
    mockLoadInputs.mockImplementation(billsLoaded({ obligations: [{ id: 'o1', name: 'Mortgage', total_amount: 1000, currency_code: 'GBP' }] }));
    const ui = render(<BudgetRebalanceCard {...defaultProps} />);
    await waitFor(() => expect(build).toHaveBeenCalledTimes(1));
    expect(build.mock.calls[0][0]).toMatchObject({ currencyCode: 'GBP', committedMonthly: { Housing: 1000 } });
    mockCurrencyCode = 'USD';
    ui.rerender(<BudgetRebalanceCard {...defaultProps} currencySymbol="$" />);
    await waitFor(() => expect(build).toHaveBeenCalledTimes(2));
    expect(mockLoadInputs).toHaveBeenLastCalledWith(expect.anything(), 'budget-user', expect.objectContaining({ homeCurrency: 'USD' }));
    // Converted once by the switch itself; read as stored, never converted again.
    expect(build.mock.calls[1][0]).toMatchObject({ currencyCode: 'USD', currencySymbol: '$', committedMonthly: { Housing: 1000 } });
});

it('does not promise bill coverage when a foreign bill has no exchange rate', async () => {
    mockLoadInputs.mockImplementation(billsLoaded({ subscriptions: [{ ...PHONE_PLAN, currency_code: 'USD' }] }));
    const ui = render(<BudgetRebalanceCard {...defaultProps} />);
    await waitFor(() => expect(mockLoadInputs).toHaveBeenCalled());
    await act(async () => {});
    expect(build).not.toHaveBeenCalled();
    expect(ui.queryByTestId('budget-rebalance-row')).toBeNull();
});

it('applies the forecast-based limits with a plain explanation', async () => {
    const targetMonth = new Date().toISOString().slice(0, 7);
    const forecast = { target_month: targetMonth, expected_amount: 750, lower_amount: 650, upper_amount: 850,
        method: 'trend', confidence: 'medium', sample_months: 3, backtest_mae: null };
    const forecastBaselines = [{ category: 'Food', mean_monthly: 450, sample_count: 3, forecast }];
    mockFetchPersonality.mockResolvedValue({ baselines: forecastBaselines });
    const onApply = jest.fn();
    const ui = render(<BudgetRebalanceCard {...defaultProps} onApply={onApply} />);
    await waitFor(() => expect(ui.getByTestId('budget-rebalance-row')).toBeTruthy());
    expect(build.mock.calls[0][0].baselines).toBe(forecastBaselines);
    // The reason text is no longer on screen; it only reaches the parent via
    // onApply's 2nd argument once the row is pressed.
    fireEvent.press(ui.getByTestId('budget-rebalance-row'));
    expect(onApply).toHaveBeenCalledTimes(1);
    const [limits, rationale] = onApply.mock.calls[0];
    // The forecast reaching the editor is proven by the LIMITS, not the wording:
    // forecast ranges and model names no longer show in the reason text.
    expect(limits).toMatchObject({ Food: 750 });
    expect(rationale).not.toMatch(/estimated range|recent trend|seasonal pattern|Forecast confidence|Suggested limits/);
    expect(rationale).toContain('Built from how you spend, with room for your bills and goals.');
});

it('does not claim to cover bills when forecast essentials exceed income', async () => {
    const targetMonth = new Date().toISOString().slice(0, 7);
    mockFetchPersonality.mockResolvedValue({ baselines: [{ category: 'Food', mean_monthly: 450, sample_count: 3,
        forecast: { target_month: targetMonth, expected_amount: 750, lower_amount: 650, upper_amount: 850,
            method: 'trend', confidence: 'medium', sample_months: 3, backtest_mae: null } }] });
    mockLoadInputs.mockImplementation(billsLoaded({ subscriptions: [], obligations: [{ id: 'o1', name: 'Rent', total_amount: 1000 }] }));
    const onApply = jest.fn();
    const ui = render(<BudgetRebalanceCard {...defaultProps} monthlyIncome={1200} onApply={onApply} />);
    await waitFor(() => expect(ui.getByTestId('budget-rebalance-row')).toBeTruthy());
    // Over income is flagged on the row itself, before the proposal is reviewed.
    expect(ui.getByText('Your costs are more than your income.')).toBeTruthy();
    fireEvent.press(ui.getByTestId('budget-rebalance-row'));
    expect(onApply).toHaveBeenCalledTimes(1);
    const [limits, rationale] = onApply.mock.calls[0];
    expect(limits).toMatchObject({ Food: 750 });
    expect(rationale).toMatch(/more than your income/);
    expect(rationale).not.toMatch(/covers your bills/);
});

it('reads the newly learned forecast when the mounted dashboard regains focus', async () => {
    const targetMonth = new Date().toISOString().slice(0, 7);
    const initial = { category: 'Food', mean_monthly: 300, sample_count: 3,
        forecast: { target_month: targetMonth, expected_amount: 450, lower_amount: 350, upper_amount: 550,
            method: 'trend', confidence: 'medium', sample_months: 3, backtest_mae: null } };
    mockFetchPersonality.mockResolvedValueOnce({ baselines: [initial] });
    const onApply = jest.fn();
    const ui = render(<BudgetRebalanceCard {...defaultProps} onApply={onApply} />);
    // Wait for the first load to settle rather than reading the (no longer
    // on-screen) reason text.
    await waitFor(() => expect(ui.getByTestId('budget-rebalance-row')).toBeTruthy());
    await waitFor(() => expect(build).toHaveBeenCalledTimes(1));
    expect(build.mock.calls[0][0].baselines[0].mean_monthly).toBe(300);
    setDashboardFocus(false);
    mockFetchPersonality.mockResolvedValue({ baselines: [{ ...initial, mean_monthly: 450,
        forecast: { ...initial.forecast, expected_amount: 750, lower_amount: 650, upper_amount: 850 } }] });
    expect(mockFetchPersonality).toHaveBeenCalledTimes(1);
    setDashboardFocus(true);
    await waitFor(() => expect(mockFetchPersonality).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(build).toHaveBeenCalledTimes(2));
    expect(build.mock.calls[1][0].baselines[0].mean_monthly).toBe(450);
    // The row is still on screen with the freshly learned forecast wired
    // through to the rationale handed to onApply.
    fireEvent.press(ui.getByTestId('budget-rebalance-row'));
    expect(onApply).toHaveBeenCalledWith(expect.objectContaining({ Food: 750 }), expect.any(String), expect.objectContaining({ income: 4000, unresolved: [] }));
});

it('ignores a delayed backend forecast after the dashboard loses focus', async () => {
    let resolveFetch!: (value: unknown) => void;
    mockFetchPersonality.mockImplementationOnce(() => new Promise(resolve => { resolveFetch = resolve; }));
    const ui = render(<BudgetRebalanceCard {...defaultProps} />);
    await waitFor(() => expect(mockFetchPersonality).toHaveBeenCalledTimes(1));
    setDashboardFocus(false);
    await act(async () => { resolveFetch({ baselines }); });
    expect(ui.queryByTestId('budget-rebalance-row')).toBeNull();
    expect(mockLoadInputs).not.toHaveBeenCalled();
    expect(build).not.toHaveBeenCalled();
});

it('keeps a reviewed card snoozed on refocus and allows new forecasts after expiry in the same session', async () => {
    const clock = jest.spyOn(Date, 'now').mockReturnValue(1000000);
    const ui = render(<BudgetRebalanceCard {...defaultProps} />);
    await waitFor(() => expect(ui.getByTestId('budget-rebalance-row')).toBeTruthy());
    // Pressing the row is the only user action now (there is no dismiss button);
    // it reviews-and-applies, which snoozes the card the same way a dismiss used to.
    fireEvent.press(ui.getByTestId('budget-rebalance-row'));
    expect(ui.queryByTestId('budget-rebalance-row')).toBeNull();
    setDashboardFocus(false);
    setDashboardFocus(true);
    await act(async () => {});
    expect(mockFetchPersonality).toHaveBeenCalledTimes(1);
    expect(ui.queryByTestId('budget-rebalance-row')).toBeNull();
    const expiry = mockSnoozeUntil;
    // A pending/failed storage write must not immediately undo the local snooze.
    mockSnoozeUntil = 0;
    setDashboardFocus(false);
    setDashboardFocus(true);
    await act(async () => {});
    expect(mockFetchPersonality).toHaveBeenCalledTimes(1);
    expect(ui.queryByTestId('budget-rebalance-row')).toBeNull();
    clock.mockReturnValue(expiry + 1);
    mockFetchPersonality.mockResolvedValue({ baselines: [{ category: 'Food', mean_monthly: 600, sample_count: 3 }] });
    setDashboardFocus(false);
    setDashboardFocus(true);
    await waitFor(() => expect(ui.getByTestId('budget-rebalance-row')).toBeTruthy());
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
const rowTestId = 'budget-rebalance-row';

it('keeps a visible card on screen while a focus refresh is loading, then updates it in place', async () => {
    const targetMonth = new Date().toISOString().slice(0, 7);
    const food = { category: 'Food', mean_monthly: 300, sample_count: 3,
        forecast: { target_month: targetMonth, expected_amount: 450, lower_amount: 350, upper_amount: 550,
            method: 'trend', confidence: 'medium', sample_months: 3, backtest_mae: null } };
    mockFetchPersonality.mockResolvedValueOnce({ baselines: [food] });
    const onApply = jest.fn();
    const ui = render(<BudgetRebalanceCard {...defaultProps} onApply={onApply} />);
    await waitFor(() => expect(ui.getByTestId(rowTestId)).toBeTruthy());
    await waitFor(() => expect(build).toHaveBeenCalledTimes(1));
    expect(build.mock.calls[0][0].baselines[0].mean_monthly).toBe(300);
    let finishRefresh!: (value: unknown) => void;
    mockFetchPersonality.mockImplementationOnce(() => new Promise(resolve => { finishRefresh = resolve; }));
    refocusDashboard();
    await waitFor(() => expect(mockFetchPersonality).toHaveBeenCalledTimes(2));
    // The card stays up (with the OLD proposal) while the refresh is pending.
    expect(ui.queryByTestId(rowTestId)).toBeTruthy();
    await act(async () => { finishRefresh({ baselines: [{ ...food, mean_monthly: 450,
        forecast: { ...food.forecast, expected_amount: 750, lower_amount: 650, upper_amount: 850 } }] }); });
    await waitFor(() => expect(build).toHaveBeenCalledTimes(2));
    // Updated in place: the NEW forecast is what's now behind the row.
    expect(build.mock.calls[1][0].baselines[0].mean_monthly).toBe(450);
    fireEvent.press(ui.getByTestId(rowTestId));
    expect(onApply).toHaveBeenCalledWith(expect.objectContaining({ Food: 750 }), expect.any(String), expect.objectContaining({ income: 4000, unresolved: [] }));
});

// The proposal on screen was built from data that did load, so a refresh that
// cannot read it again leaves the card alone rather than blinking it out.
it.each([
    ['the personality read fails', () => { mockFetchPersonality.mockResolvedValueOnce(null); }],
    ['bills cannot load', () => { mockLoadInputs.mockRejectedValueOnce(new Error('offline')); }],
])('keeps the card when a focus refresh finds %s', async (_case, prepareRefresh) => {
    const ui = render(<BudgetRebalanceCard {...defaultProps} />);
    await waitFor(() => expect(ui.getByTestId(rowTestId)).toBeTruthy());
    prepareRefresh();
    refocusDashboard();
    await settle();
    expect(mockFetchPersonality).toHaveBeenCalledTimes(2);
    expect(build).toHaveBeenCalledTimes(1);
    expect(ui.getByTestId(rowTestId)).toBeTruthy();
});

it.each([
    ['no spending baselines', () => { mockFetchPersonality.mockResolvedValueOnce({ baselines: [] }); }],
    ['the budget now fits', () => { build.mockReturnValueOnce({ ...build.mock.results[0].value, warranted: false }); }],
    // Not a failed read but a settled fact: the proposal on screen was built
    // without that bill, so it must not stay up claiming bills are covered.
    ['a bill that cannot be converted', () => {
        mockLoadInputs.mockImplementationOnce(billsLoaded({ subscriptions: [{ ...PHONE_PLAN, currency_code: 'USD' }] }));
    }],
])('hides the card when a focus refresh settles on %s', async (_case, prepareRefresh) => {
    const ui = render(<BudgetRebalanceCard {...defaultProps} />);
    await waitFor(() => expect(ui.getByTestId(rowTestId)).toBeTruthy());
    prepareRefresh();
    refocusDashboard();
    await settle();
    expect(mockFetchPersonality).toHaveBeenCalledTimes(2);
    expect(ui.queryByTestId(rowTestId)).toBeNull();
});

// A proposal for old inputs must not linger (e.g. right after saving a budget),
// and the recompute must see the new ones: a stale closure would show one
// account's proposal to another, or reserve the wrong amount for goals.
it.each([
    ['the signed-in user', () => { mockUserId = 'other-user'; return {}; },
        () => expect(mockLoadInputs).toHaveBeenLastCalledWith(expect.anything(), 'other-user', expect.anything())],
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
    await waitFor(() => expect(ui.getByTestId(rowTestId)).toBeTruthy());
    let finishRefresh!: (value: unknown) => void;
    mockFetchPersonality.mockImplementationOnce(() => new Promise(resolve => { finishRefresh = resolve; }));
    // A fresh onApply makes the memoised card re-read the mocked hooks.
    ui.rerender(<BudgetRebalanceCard {...defaultProps} {...change()} onApply={jest.fn()} />);
    expect(ui.queryByTestId(rowTestId)).toBeNull();
    await waitFor(() => expect(mockFetchPersonality).toHaveBeenCalledTimes(2));
    await act(async () => { finishRefresh({ baselines }); });
    await waitFor(() => expect(build).toHaveBeenCalledTimes(2));
    expectRecomputed();
});

it('brings a snoozed card back only with a freshly computed proposal', async () => {
    const clock = jest.spyOn(Date, 'now').mockReturnValue(1000000);
    const onApply = jest.fn();
    const ui = render(<BudgetRebalanceCard {...defaultProps} onApply={onApply} />);
    await waitFor(() => expect(ui.getByTestId(rowTestId)).toBeTruthy());
    // Reviewed (pressed) while a focus refresh is still loading: its result must not undo that.
    let finishRefresh!: (value: unknown) => void;
    mockFetchPersonality.mockImplementationOnce(() => new Promise(resolve => { finishRefresh = resolve; }));
    refocusDashboard();
    await waitFor(() => expect(mockFetchPersonality).toHaveBeenCalledTimes(2));
    fireEvent.press(ui.getByTestId(rowTestId));
    await act(async () => { finishRefresh({ baselines }); });
    await settle();
    expect(ui.queryByTestId(rowTestId)).toBeNull();
    // The snooze lapses with no refocus in between. The pre-press proposal must
    // not flash back while the next refresh loads; only its result may show.
    clock.mockReturnValue(mockSnoozeUntil + 1);
    let finishNext!: (value: unknown) => void;
    mockFetchPersonality.mockImplementationOnce(() => new Promise(resolve => { finishNext = resolve; }));
    refocusDashboard();
    await waitFor(() => expect(mockFetchPersonality).toHaveBeenCalledTimes(3));
    expect(ui.queryByTestId(rowTestId)).toBeNull();
    await act(async () => { finishNext({ baselines: [{ category: 'Food', mean_monthly: 600, sample_count: 3 }] }); });
    await waitFor(() => expect(ui.getByTestId(rowTestId)).toBeTruthy());
    const lastBuild = build.mock.calls[build.mock.calls.length - 1][0];
    expect(lastBuild.baselines[0].mean_monthly).toBe(600);
    // First appearance and the fresh one; the dropped mid-refresh result never showed.
    expect(Analytics.budgetRebalanceShown).toHaveBeenCalledTimes(2);
    // The earlier proposal (before it lapsed) was reviewed-and-applied exactly once.
    expect(onApply).toHaveBeenCalledTimes(1);
});

it('logs one impression per appearance, not one per refresh', async () => {
    const shown = jest.mocked(Analytics.budgetRebalanceShown);
    const ui = render(<BudgetRebalanceCard {...defaultProps} />);
    await waitFor(() => expect(ui.getByTestId(rowTestId)).toBeTruthy());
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
    expect(ui.getByTestId(rowTestId)).toBeTruthy();
    expect(shown).toHaveBeenCalledTimes(2);
});

// User report 2026-09-26: the suggested budget cut Subscriptions below the
// bills already signed up for. The card hands those to the engine as a floor.
it('passes signed-up subscriptions into the engine as a floor', async () => {
    mockFetchPersonality.mockResolvedValue({ baselines: [{ category: 'Food', mean_monthly: 900, sample_count: 3 }] });
    render(<BudgetRebalanceCard {...defaultProps} />);
    await waitFor(() => expect(build).toHaveBeenCalledTimes(1));
    expect(mockLoadInputs).toHaveBeenCalledWith(expect.anything(), 'budget-user', expect.objectContaining({ homeCurrency: 'GBP' }));
    expect(build.mock.calls[0][0].committedMonthly).toEqual({ Subscriptions: 132.4 });
});

it('proposes nothing when subscriptions cannot load', async () => {
    mockFetchPersonality.mockResolvedValue({ baselines: [{ category: 'Food', mean_monthly: 900, sample_count: 3 }] });
    mockLoadInputs.mockRejectedValue(new Error('offline'));
    render(<BudgetRebalanceCard {...defaultProps} />);
    await waitFor(() => expect(mockLoadInputs).toHaveBeenCalled());
    await act(async () => { await Promise.resolve(); });
    expect(build).not.toHaveBeenCalled();
});

// The row now carries the count that used to be a "3 change rows" list: the
// title names the situation ("Rebalance" vs "no budget yet") and the value is
// a plain count of categories the real proposal actually changes.
it('shows the real proposal\'s change count in the row value, and the ready title with no count when there is no budget yet', async () => {
    const currentBudgets = { Housing: 100, Bills: 10, Food: 50 };
    const ui = render(<BudgetRebalanceCard {...defaultProps} currentBudgets={currentBudgets} />);
    await waitFor(() => expect(build).toHaveBeenCalledTimes(1));
    const proposal = build.mock.results[0].value as ReturnType<typeof realBuild>;
    expect(proposal.warranted).toBe(true);
    const changeCount = proposal.proposals.filter(p => p.delta !== 0).length;
    expect(changeCount).toBeGreaterThan(0); // otherwise this fixture proves nothing below
    await waitFor(() => expect(ui.getByTestId(rowTestId)).toBeTruthy());
    expect(ui.getByText('Rebalance your budget')).toBeTruthy();
    expect(ui.getByText(changeCount === 1 ? '1 change' : `${changeCount} changes`)).toBeTruthy();

    // Separately: with no budget at all the row switches to the "ready" title
    // and shows no count (every category would be "new", so a count says nothing).
    const readyUi = render(<BudgetRebalanceCard {...defaultProps} currentBudgets={{}} />);
    await waitFor(() => expect(readyUi.getByTestId(rowTestId)).toBeTruthy());
    expect(readyUi.getByText('Your budget is ready')).toBeTruthy();
    expect(readyUi.queryByText(/change/i)).toBeNull();
});

it('hands the budget editor its explanation in the reader\'s language', async () => {
    // The sentence is translated before any amount goes in; a filled-in English
    // string never matches a translation and would show in English everywhere.
    mockDictionary = { [REBALANCE_REASONS.noBudget]: 'Basé sur tes dépenses, avec de la place pour tes factures et tes objectifs.' };
    const targetMonth = new Date().toISOString().slice(0, 7);
    const forecast = { target_month: targetMonth, expected_amount: 750, lower_amount: 650, upper_amount: 850,
        method: 'trend', confidence: 'medium', sample_months: 3, backtest_mae: null };
    mockFetchPersonality.mockResolvedValue({ baselines: [{ category: 'Food', mean_monthly: 450, sample_count: 3, forecast }] });
    const onApply = jest.fn();
    const ui = render(<BudgetRebalanceCard {...defaultProps} onApply={onApply} />);
    await waitFor(() => expect(ui.getByTestId('budget-rebalance-row')).toBeTruthy());
    fireEvent.press(ui.getByTestId('budget-rebalance-row'));
    const rationale: string = onApply.mock.calls[0][1];
    expect(rationale.startsWith('Basé sur tes dépenses, avec de la place pour tes factures et tes objectifs.')).toBe(true);
    expect(rationale).not.toContain(REBALANCE_REASONS.noBudget);
});

// Code review 2026-10-31, finding 2: the card takes the bills' own past payments
// out of the learned baselines and adds every commitment, as Build does.
describe('commitments on top of variable spending', () => {
    const monthStart = (back: number, day: number) => {
        const now = new Date();
        return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - back, day, 12)).toISOString();
    };
    let seq = 0;
    const row = (createdAt: string, amount: number, merchant: string, category: string) => ({
        id: `c${++seq}`, amount: -amount, category, merchant, created_at: createdAt, type: 'expense',
    });
    const MEAL_BOX = { ...PHONE_PLAN, id: 'meal', name: 'Meal Box', merchant: 'Meal Box', amount: 30, category: 'Food' };
    const withHistory = (transactions: ReturnType<typeof row>[]) =>
        (client: unknown, userId: string, opts: { homeCurrency: string; now: Date }) =>
            billsLoaded({ subscriptions: [MEAL_BOX] })(client, userId, opts).then(inputs => ({ ...inputs, transactions }));
    const groceries = () => [1, 2, 3].flatMap(back => [3, 10, 17, 24].map(d => row(monthStart(back, d), 30, 'Grocer', 'Food')));

    it('reads history from the start of the baselines\' three complete months', async () => {
        render(<BudgetRebalanceCard {...defaultProps} />);
        await waitFor(() => expect(mockLoadInputs).toHaveBeenCalled());
        const { historyFrom, now } = mockLoadInputs.mock.calls[0][2] as { historyFrom: Date; now: Date };
        expect(historyFrom.toISOString()).toBe(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 3, 1)).toISOString());
        // The baselines count linked rows not reviewed yet: so does the history the bills are taken from.
        expect(mockLoadInputs.mock.calls[0][2]).toMatchObject({ includeUnreviewed: true, cash: false });
    });

    it('£120 groceries and a new £30 Food subscription: Food £150', async () => {
        mockFetchPersonality.mockResolvedValue({ baselines: [{ category: 'Food', mean_monthly: 120, sample_count: 3 }] });
        mockLoadInputs.mockImplementation(withHistory(groceries()));
        const onApply = jest.fn();
        const ui = render(<BudgetRebalanceCard {...defaultProps} monthlyIncome={1000} onApply={onApply} />);
        await waitFor(() => expect(ui.getByTestId('budget-rebalance-row')).toBeTruthy());
        expect(build.mock.calls[0][0].commitmentChargesMonthly).toEqual({});
        fireEvent.press(ui.getByTestId('budget-rebalance-row'));
        expect(onApply.mock.calls[0][0].Food).toBe(150);
    });

    it('the same subscription already in the baseline is taken out first: still £150', async () => {
        const paid = [1, 2, 3].map(back => row(monthStart(back, 5), 30, 'Meal Box', 'Food'));
        mockFetchPersonality.mockResolvedValue({ baselines: [{ category: 'Food', mean_monthly: 150, sample_count: 3 }] });
        mockLoadInputs.mockImplementation(withHistory([...groceries(), ...paid]));
        const onApply = jest.fn();
        const ui = render(<BudgetRebalanceCard {...defaultProps} monthlyIncome={1000} onApply={onApply} />);
        await waitFor(() => expect(ui.getByTestId('budget-rebalance-row')).toBeTruthy());
        expect(build.mock.calls[0][0].commitmentChargesMonthly).toEqual({ Food: 30 });
        fireEvent.press(ui.getByTestId('budget-rebalance-row'));
        expect(onApply.mock.calls[0][0].Food).toBe(150);
    });
});

// Re-review 2026-10-31 (36dbc074), S2: a yearly bill sits in October's seasonal
// forecast with no payment in the last three months. With a forecast among the
// baselines the card reads the forecast's own 36 months, so the bill's past
// payments are found and left out of that forecast.
describe('a yearly bill in a seasonal forecast', () => {
    const { attachSpendingForecasts, computeBaselines } = jest.requireActual<typeof import('../supabase/functions/_shared/personality')>('../supabase/functions/_shared/personality');
    const NOW = new Date('2026-10-30T12:00:00.000Z');
    const months = Array.from({ length: 37 }, (_, i) => new Date(Date.UTC(2023, 9 + i, 1)).toISOString().slice(0, 7));
    let seq = 0;
    const row = (day: string, amount: number, merchant: string, category: string, type = 'expense') => ({
        id: `y${++seq}`, amount: type === 'income' ? amount : -amount, category, merchant, created_at: `${day}T08:00:00.000Z`, type,
    });
    const history = [
        ...months.flatMap(m => [row(`${m}-01`, 2000, 'Employer', 'Salary', 'income'), row(`${m}-06`, 200, 'Grocer', 'Food')]),
        ...months.filter(m => m.endsWith('-10')).map(m => row(`${m}-30`, 240, 'Home insurance', 'Bills')),
    ];
    const serverBaselines = () => {
        const base = computeBaselines(history as never, NOW.toISOString());
        return attachSpendingForecasts(history as never, NOW.toISOString(), base.baselines, base.monthsObserved);
    };
    const loaded = (historyStart?: string) => (_client: unknown, _userId: string, opts: { homeCurrency: string; now: Date; historyFrom: Date }) => Promise.resolve({
        now: opts.now, homeCurrency: opts.homeCurrency,
        transactions: history.filter(t => t.created_at >= (historyStart ?? opts.historyFrom.toISOString())),
        historyStart: historyStart ?? opts.historyFrom.toISOString(),
        subscriptions: [],
        sources: {
            recurring: [{ id: 'r-ins', name: 'Home insurance', amount: 240, frequency: 'yearly', next_due_date: '2027-10-30', source: 'manual' }],
            obligations: [], pots: [], planned: [],
        },
        rates: new Map(), ratesCheckedAt: null, cash: null, payday: null,
    });

    beforeEach(() => {
        // Only the clock: React and waitFor keep their real timers.
        jest.useFakeTimers({ doNotFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'setImmediate', 'clearImmediate', 'nextTick', 'queueMicrotask'] });
        jest.setSystemTime(NOW);
        mockFetchPersonality.mockResolvedValue({ baselines: serverBaselines() });
    });
    afterEach(() => jest.useRealTimers());

    it('reads 36 months, matches the bill there, and plans Bills at its £20 a month, not £260', async () => {
        mockLoadInputs.mockImplementation(loaded());
        const onApply = jest.fn();
        const ui = render(<BudgetRebalanceCard {...defaultProps} monthlyIncome={2000} onApply={onApply} />);
        await waitFor(() => expect(ui.getByTestId('budget-rebalance-row')).toBeTruthy());
        expect((mockLoadInputs.mock.calls[0][2] as { historyFrom: Date }).historyFrom.toISOString()).toBe('2023-10-01T00:00:00.000Z');
        const input = build.mock.calls[0][0];
        expect(input.variableForecastsComplete).toBe(true);
        expect(input.variableForecasts?.Bills).toMatchObject({ expected_amount: 0 });
        fireEvent.press(ui.getByTestId('budget-rebalance-row'));
        expect(onApply.mock.calls[0][0].Bills).toBe(20);
    });

    it('a history read that stopped short is not taken as complete: still £20, from the recent months', async () => {
        mockLoadInputs.mockImplementation(loaded('2026-01-01T00:00:00.000Z'));
        const onApply = jest.fn();
        const ui = render(<BudgetRebalanceCard {...defaultProps} monthlyIncome={2000} onApply={onApply} />);
        await waitFor(() => expect(ui.getByTestId('budget-rebalance-row')).toBeTruthy());
        expect(build.mock.calls[0][0].variableForecastsComplete).toBe(false);
        fireEvent.press(ui.getByTestId('budget-rebalance-row'));
        expect(onApply.mock.calls[0][0].Bills).toBe(20);
    });
});
