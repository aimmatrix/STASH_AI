import { useMemo } from 'react';
import { resolveHeroFigure } from '../lib/heroFigure';
/**
 * __tests__/usePlanWeek.test.ts
 *
 * The Home week number is recomputed from the SERVER on every load, so this
 * covers the mapping that stands between the two profile/recurring rows and the
 * card: which accounts get a card at all, which end date anchors the period,
 * and what happens when the payments due exceed the wallet.
 */

const mockProfile: { row: Record<string, unknown> | null } = { row: null };
const mockRecurring: { rows: Record<string, unknown>[]; error: Error | null } = { rows: [], error: null };
const mockPlanned = { rows: [] as Record<string, unknown>[] };
const mockNoteReturn = jest.fn();
jest.mock('../lib/access/accessNotes', () => ({ noteReturnAction: (...a: unknown[]) => mockNoteReturn(...a) }));
jest.mock('expo-calendar', () => ({ requestCalendarPermissionsAsync: jest.fn(), getCalendarsAsync: jest.fn(), getEventsAsync: jest.fn(), EntityTypes: { EVENT: 'event' } }));
jest.mock('../lib/goalReserveLoader', () => ({ loadGoalReserveInputs: jest.fn(async () => ({ goals: [], prefs: new Map() })) }));
jest.mock('../lib/plannedCashflowStore', () => ({ fetchPlannedCashflows: jest.fn(async () => mockPlanned.rows) }));
const mockRate: { value: number | null } = { value: null };
jest.mock('../lib/exchangeRates', () => ({ getExchangeRate: jest.fn(async () => mockRate.value) }));

// Table-aware: each table answers with its own rows (the hook reads the shared
// commitment inventory — subscriptions, recurring_payments, obligations, pots,
// planned_cashflows — besides the profile).
const mockTables: Record<string, Record<string, unknown>[]> = {};
jest.mock('../lib/supabase', () => ({
    supabase: {
        from: (table: string) => {
            const result = () => {
                if (table === 'recurring_payments') return { data: mockRecurring.rows, error: mockRecurring.error };
                if (table === 'planned_cashflows') return { data: mockPlanned.rows, error: null };
                return { data: mockTables[table] ?? [], error: null };
            };
            const builder: Record<string, unknown> = {
                select: () => builder,
                update: (values: Record<string, unknown>) => {
                    mockProfile.row = { ...mockProfile.row, ...values };
                    return builder;
                },
                eq: () => builder,
                or: () => builder,
                maybeSingle: async () => ({ data: mockProfile.row, error: null }),
                then: (res: (v: unknown) => unknown, rej: (e: unknown) => unknown) => Promise.resolve(result()).then(res, rej),
            };
            return builder;
        },
    },
}));

const mockMarker: { value: unknown } = { value: null };
jest.mock('../lib/plan/planRecovery', () => ({
    recoverPlanHome: jest.fn(async () => mockMarker.value),
    savePlanHomeToServer: jest.fn(async (marker: unknown) => { mockMarker.value = marker; }),
}));

import { act, renderHook, waitFor } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { usePlanWeek } from '../hooks/usePlanWeek';
import { rememberCheckIn } from '../lib/balanceCheckIn';
import { setActiveTranslationLanguage } from '../lib/i18n/translationStore';
import { addDaysIso, todayIso } from '../lib/plan/planMath';

const MARKER = { userId: 'user-1', endDate: '2026-10-05', dateMode: 'date', savedAt: '2026-09-07T00:00:00.000Z', paymentsMode: 'none' };

const profile = (over: Record<string, unknown> = {}) => ({
    manual_wallet_balance: 1200,
    next_payday: addDaysIso(todayIso(), 28),
    stretch_horizon_days: 28,
    currency_symbol: '£',
    currency_code: 'GBP',
    income_mode: 'irregular',
    ...over,
});

beforeEach(() => {
    mockMarker.value = MARKER;
    mockProfile.row = profile();
    mockRecurring.rows = [];
    mockRecurring.error = null;
    mockPlanned.rows = [];
    for (const t of Object.keys(mockTables)) delete mockTables[t];
    mockNoteReturn.mockClear();
});

async function load() {
    const hook = renderHook(() => usePlanWeek('user-1'));
    await waitFor(() => expect(hook.result.current.status).not.toBe('loading'));
    return hook.result;
}

describe('usePlanWeek', () => {
    it('is "none" without a plan marker — the card is only for plan accounts', async () => {
        mockMarker.value = null;
        const r = await load();
        expect(r.current.status).toBe('none');
    });

    it('is "none" when the profile is not on the irregular income shape', async () => {
        mockProfile.row = profile({ income_mode: 'salary' });
        const r = await load();
        expect(r.current.status).toBe('none');
    });

    it('is "none" when the profile lacks a balance', async () => {
        mockProfile.row = profile({ manual_wallet_balance: null });
        const r = await load();
        expect(r.current.status).toBe('none');
    });

    it('is "none" with no signed-in user', async () => {
        const hook = renderHook(() => usePlanWeek(null));
        await waitFor(() => expect(hook.result.current.status).toBe('none'));
    });

    it('computes the weekly amount over four weeks with no payments', async () => {
        const r = await load();
        expect(r.current.status).toBe('ready');
        expect(r.current.periodLabel).toBe('4 weeks');
        expect(r.current.weekly).toBe(300);
        // The card's number: floor(£1,200 ÷ 28 days) to the penny, as the reveal showed it.
        expect(r.current.daily).toBe(42.85);
        expect(r.current.nextPayment).toBeNull();
        expect(r.current.beforeBills).toBe(false);
        expect(r.current.currencySymbol).toBe('£');
    });

    it('says whether the balance was checked in today, and never fails the card over it', async () => {
        await AsyncStorage.removeItem('@stashai:balance_checkin_last:user-1');
        const before = await load();
        expect(before.current.status).toBe('ready');
        expect(before.current.checkedInToday).toBe(false);

        await rememberCheckIn('user-1');
        const after = await load();
        expect(after.current.status).toBe('ready');
        expect(after.current.checkedInToday).toBe(true);
    });

    it('subtracts recurring payments in the period and surfaces the next one', async () => {
        const due = addDaysIso(todayIso(), 8);
        mockRecurring.rows = [
            { name: 'Rent', amount: 600, next_due_date: due },
            { name: 'Phone', amount: 20, next_due_date: addDaysIso(todayIso(), 13) },
        ];
        const r = await load();
        expect(r.current.status).toBe('ready');
        expect(r.current.weekly).toBe(145); // (1200 − 620) ÷ 4
        expect(r.current.daily).toBe(20.71); // floor(580 ÷ 28) to the penny
        expect(r.current.nextPayment).toEqual({ name: 'Rent', amount: 600, due });
        expect(r.current.beforeBills).toBe(false);
        expect(r.current.ticks).toHaveLength(2);
    });

    // Review 2026-10-28 finding 4: the plan Home used to read recurring_payments and
    // planned cashflows only, so a subscription or an obligation was never reserved.
    it('reserves a subscription and an obligation it used to skip', async () => {
        mockTables.subscriptions = [{ id: 's1', name: 'Netflix', merchant: 'Netflix', amount: 11, cycle: 'monthly',
            next_billing_date: addDaysIso(todayIso(), 5), is_active: true }];
        mockTables.obligations = [{ id: 'o1', name: 'Phone', total_amount: 25, currency_code: 'GBP', frequency: 'yearly',
            next_due_date: addDaysIso(todayIso(), 10), is_active: true }];
        const r = await load();
        expect(r.current.status).toBe('ready');
        expect(r.current.left).toBe(1164); // 1200 − 11 − 25
        expect(r.current.nextPayment).toEqual({ name: 'Netflix', amount: 11, due: addDaysIso(todayIso(), 5) });
    });

    it('does not reserve a bank-import companion row on top of its subscription', async () => {
        const due = addDaysIso(todayIso(), 5);
        mockTables.subscriptions = [{ id: 's1', name: 'Netflix', merchant: 'Netflix', amount: 11, cycle: 'monthly',
            next_billing_date: due, is_active: true }];
        mockRecurring.rows = [{ id: 'r1', name: 'Netflix', amount: 11, frequency: 'monthly', next_due_date: due, source: 'ai_detected' }];
        const r = await load();
        expect(r.current.left).toBe(1189);
        expect(r.current.ticks).toHaveLength(1);
    });

    it('reserves a pot-funded bill only beyond what its pot already holds', async () => {
        mockTables.obligations = [{ id: 'o1', name: 'Insurance', total_amount: 400, currency_code: 'GBP', frequency: 'yearly',
            next_due_date: addDaysIso(todayIso(), 10), is_active: true, associated_pot_id: 'pot1' }];
        mockTables.pots = [{ id: 'pot1', amount_locked: 300, currency_code: 'GBP' }];
        const r = await load();
        expect(r.current.left).toBe(1100);
    });

    it('reports a shortfall rather than a negative weekly amount', async () => {
        mockRecurring.rows = [
            { name: 'Rent', amount: 1500, next_due_date: addDaysIso(todayIso(), 3) },
        ];
        const r = await load();
        expect(r.current.kind).toBe('shortfall');
        expect(r.current.weekly).toBeNull();
        expect(r.current.daily).toBeNull();
        expect(r.current.shortBy).toBe(300);
    });

    it('falls back to the stretch horizon when no end date was picked', async () => {
        // No server date AND no usable marker date — the only case left where
        // the horizon gets counted from today.
        mockMarker.value = { ...MARKER, endDate: 'unset' };
        mockProfile.row = profile({ next_payday: null, stretch_horizon_days: 14 });
        const r = await load();
        expect(r.current.status).toBe('ready');
        expect(r.current.endDate).toBe(addDaysIso(todayIso(), 14));
        expect(r.current.periodLabel).toBe('2 weeks');
    });

    it('translates the period, singular and plural, for a non-English user', async () => {
        // It lands in a translate={false} line on the card, so an English
        // template literal here would show "Bis 5. Okt · 4 weeks".
        setActiveTranslationLanguage('de');
        try {
            const r = await load();
            expect(r.current.periodLabel).toBe('4 Wochen');

            mockMarker.value = { ...MARKER, endDate: 'unset' };
            mockProfile.row = profile({ next_payday: null, stretch_horizon_days: 1 });
            const one = await load();
            expect(one.current.periodLabel).toBe('1 Tag');

            mockProfile.row = profile({ next_payday: null, stretch_horizon_days: 7 });
            const week = await load();
            expect(week.current.periodLabel).toBe('1 Woche');

            mockProfile.row = profile({ next_payday: null, stretch_horizon_days: 10 });
            const days = await load();
            expect(days.current.periodLabel).toBe('10 Tage');
        } finally {
            setActiveTranslationLanguage('en');
        }
    });

    it('is "none" with neither an end date nor a horizon', async () => {
        mockProfile.row = profile({ next_payday: null, stretch_horizon_days: null });
        const r = await load();
        expect(r.current.status).toBe('none');
    });

    it('ignores recurring rows with no due date and trims timestamptz values', async () => {
        mockProfile.row = profile({ next_payday: `${addDaysIso(todayIso(), 28)}T00:00:00+00:00` });
        mockRecurring.rows = [
            { name: 'No date', amount: 50, next_due_date: null },
            { name: 'Rent', amount: 200, next_due_date: `${addDaysIso(todayIso(), 5)}T00:00:00+00:00` },
        ];
        const r = await load();
        expect(r.current.status).toBe('ready');
        expect(r.current.nextPayment?.name).toBe('Rent');
        expect(r.current.weekly).toBe(250); // (1200 − 200) ÷ 4
    });

    it('is "none" when the marker belongs to another account on this device', async () => {
        mockMarker.value = { ...MARKER, userId: 'someone-else' };
        const r = await load();
        expect(r.current.status).toBe('none');
    });

    it('anchors on the marker end date rather than a horizon counted from today', async () => {
        // The horizon is a LENGTH: re-counting it each morning would push the
        // end date forward forever. The date the student accepted wins.
        const accepted = addDaysIso(todayIso(), 10);
        mockMarker.value = { ...MARKER, endDate: accepted };
        mockProfile.row = profile({ next_payday: null, stretch_horizon_days: 28 });
        const r = await load();
        expect(r.current.status).toBe('ready');
        expect(r.current.endDate).toBe(accepted);
    });

    it('falls back to the horizon when the marker carries no usable date', async () => {
        mockMarker.value = { ...MARKER, endDate: 'soon' };
        mockProfile.row = profile({ next_payday: null, stretch_horizon_days: 14 });
        const r = await load();
        expect(r.current.endDate).toBe(addDaysIso(todayIso(), 14));
    });

    it('is "expired" once the end date has passed, keeping the date for the card', async () => {
        const past = addDaysIso(todayIso(), -3);
        mockProfile.row = profile({ next_payday: past });
        const r = await load();
        expect(r.current.status).toBe('expired');
        expect(r.current.endDate).toBe(past);
        expect(r.current.weekly).toBeNull();
        expect(r.current.daily).toBeNull();
    });
});

test('failed payment reads show an unavailable state, never an inflated estimate', async () => {
    mockRecurring.error = new Error('offline');
    const r = await load();
    expect(r.current.status).toBe('error');
    expect(r.current.weekly).toBeNull();
    expect(r.current.daily).toBeNull();
});

test('skipped bills stay labelled before bills on home', async () => {
    mockMarker.value = { ...MARKER, paymentsMode: 'later' };
    const r = await load();
    expect(r.current.weekly).toBe(300);
    expect(r.current.beforeBills).toBe(true);
});

test('dated commitments reserve overdue rent but release matched payments', async () => {
    mockPlanned.rows = [
        { id: '1', label: 'Rent', amount: 600, due_date: addDaysIso(todayIso(), -1), source: 'rent', direction: 'expense', currency_code: 'GBP', status: 'planned' },
        { id: '2', label: 'Paid bill', amount: 80, due_date: addDaysIso(todayIso(), 1), source: 'bill', direction: 'expense', currency_code: 'GBP', status: 'recorded', transaction_id: 'tx-1' },
    ];
    const r = await load();
    expect(r.current.weekly).toBe(150);
    expect(r.current.nextPayment?.name).toBe('Rent');
    expect(r.current.ticks).toEqual([0]);
});

test('an expired plan can be renewed to an explicit date', async () => {
    mockProfile.row = profile({ next_payday: addDaysIso(todayIso(), -1) });
    const r = await load();
    expect(r.current.status).toBe('expired');
    const newDate = addDaysIso(todayIso(), 14);
    await act(async () => { await r.current.setEndDate?.(newDate); });
    expect(r.current.status).toBe('ready');
    expect(r.current.endDate).toBe(newDate);
    expect(r.current.weekly).toBe(600);
    expect(mockMarker.value).toMatchObject({ endDate: newDate, dateMode: 'target' });
    // A saved plan update is the pilot's plan_updated return (after the writes, not on a refused date).
    expect(mockNoteReturn).toHaveBeenCalledTimes(1);
    expect(mockNoteReturn).toHaveBeenCalledWith('user-1', 'plan_updated');
});

test('a refused plan date writes nothing and is not a meaningful return', async () => {
    mockProfile.row = profile({ next_payday: addDaysIso(todayIso(), -1) });
    const r = await load();
    await act(async () => { await r.current.setEndDate?.(addDaysIso(todayIso(), -3)).catch(() => {}); });
    expect(mockNoteReturn).not.toHaveBeenCalled();
});

test('keeps the reserve out of Home and reduces the allowance after spending', async () => {
    mockMarker.value = { ...MARKER, protectedAmount: 600 };
    mockProfile.row = profile({ manual_wallet_balance: 1000, next_payday: addDaysIso(todayIso(), 14) });
    mockRecurring.rows = [{ name: 'Subscription', amount: 30, next_due_date: addDaysIso(todayIso(), 21) }];
    const r = await load();
    expect(r.current.weekly).toBe(200);
    mockProfile.row = profile({ manual_wallet_balance: 900, next_payday: addDaysIso(todayIso(), 14) });
    await act(async () => { await r.current.refresh(); });
    expect(r.current.weekly).toBe(150);
});


it('the loaded profile balance and payments feed the circle unchanged when no budget exists', async () => {
    mockProfile.row = profile({ manual_wallet_balance: 1000, next_payday: addDaysIso(todayIso(), 28) });
    mockRecurring.rows = [{ name: 'Rent', amount: 220, next_due_date: addDaysIso(todayIso(), 7) }];
    const r = await load();
    expect(r.current.daily).toBe(27.85);
    const figure = resolveHeroFigure({ runway: null, data: { monthlyBudget: 0, safeToSpend: 3.3 }, plan: r.current });
    expect(figure.safeToSpend).toBe(r.current.daily);
});

it('a switched account cannot inherit the previous account\'s plan number before its read finishes', async () => {
    const hook = renderHook<ReturnType<typeof usePlanWeek>, { id: string }>(({ id }) => usePlanWeek(id), { initialProps: { id: 'user-1' } });
    await waitFor(() => expect(hook.result.current.status).toBe('ready'));
    hook.rerender({ id: 'other-user' });
    expect(hook.result.current.daily).toBeNull();
    await waitFor(() => expect(hook.result.current.status).toBe('none'));
});


describe('the refresh token Home hands the hook ({ data, incomeMode }, memoised)', () => {
    // The same shape app/(tabs)/index.tsx builds: one object per (data, incomeMode) pair,
    // because the hook uses the token as an effect dependency.
    const useHomePlan = ({ data, incomeMode }: { data: object; incomeMode: string }) => {
        const token = useMemo(() => ({ data, incomeMode }), [data, incomeMode]);
        return usePlanWeek('user-1', token);
    };
    const { recoverPlanHome } = jest.requireMock('../lib/plan/planRecovery') as { recoverPlanHome: jest.Mock };
    const loads = () => recoverPlanHome.mock.calls.length;
    const settle = () => act(async () => { await new Promise<void>(resolve => setTimeout(resolve, 0)); });

    it('an income-mode change reloads the plan, so a plan that stopped being the owner\'s leaves Home', async () => {
        const data = {};
        const hook = renderHook(useHomePlan, { initialProps: { data, incomeMode: 'irregular' } });
        await waitFor(() => expect(hook.result.current.status).toBe('ready'));
        expect(hook.result.current.daily).toBe(42.85);

        // The sheet saved salary: profiles.income_mode moved, the dashboard data did not.
        mockProfile.row = profile({ income_mode: 'salary' });
        hook.rerender({ data, incomeMode: 'salary' });
        await waitFor(() => expect(hook.result.current.status).toBe('none'));
        expect(hook.result.current.daily).toBeNull();
        expect(resolveHeroFigure({ runway: null, data: { monthlyBudget: 0, safeToSpend: 3.3 }, plan: hook.result.current }).source)
            .toBe('budget');
    });

    it('each real change loads once; unchanged data and mode never reload, so there is no render loop', async () => {
        const data = {};
        recoverPlanHome.mockClear();
        const hook = renderHook(useHomePlan, { initialProps: { data, incomeMode: 'irregular' } });
        await waitFor(() => expect(hook.result.current.status).toBe('ready'));
        expect(loads()).toBe(1);

        // A parent re-render with the same data and mode builds no new token.
        hook.rerender({ data, incomeMode: 'irregular' });
        hook.rerender({ data, incomeMode: 'irregular' });
        await settle();
        expect(loads()).toBe(1);

        // Mode change: one more load. New dashboard data: one more load.
        hook.rerender({ data, incomeMode: 'student' });
        await settle();
        expect(loads()).toBe(2);
        hook.rerender({ data: {}, incomeMode: 'student' });
        await settle();
        expect(loads()).toBe(3); // a fresh data object is a fresh payload, as before
    });
});

test.each(['later', 'none', 'added'] as const)('exposes beforeBills only for skipped payments (%s)', async paymentsMode => {
    mockMarker.value = { ...MARKER, paymentsMode };
    const r = await load();
    expect(r.current.beforeBills).toBe(paymentsMode === 'later');
    expect(r.current.daily).toBe(42.85);
});

test('adding a payment completes a previously before-bills plan', async () => {
    mockMarker.value = { ...MARKER, paymentsMode: 'later' };
    const r = await load();
    expect(r.current.beforeBills).toBe(true);
    mockRecurring.rows = [{ name: 'Rent', amount: 600, next_due_date: addDaysIso(todayIso(), 3) }];
    await act(async () => { await r.current.refresh(); });
    expect(r.current.beforeBills).toBe(false);
    expect(r.current.daily).toBe(21.42);
});

test('idle and expired plans do not claim to be before bills', async () => {
    const hook = renderHook(() => usePlanWeek(null));
    expect(hook.result.current.beforeBills).toBe(false);
    mockMarker.value = { ...MARKER, paymentsMode: 'later' };
    mockProfile.row = profile({ next_payday: addDaysIso(todayIso(), -1) });
    const r = await load();
    expect(r.current.status).toBe('expired');
    expect(r.current.beforeBills).toBe(false);
});

test('bills the balance cannot cover: a shortfall, as before', async () => {
    mockMarker.value = { ...MARKER, protectedAmount: 0 };
    mockRecurring.rows = [{ name: 'Rent', amount: 1500, next_due_date: addDaysIso(todayIso(), 3) }];
    const r = await load();
    expect(r.current.kind).toBe('shortfall');
    expect(r.current.shortfallCause).toBe('bills');
    const figure = resolveHeroFigure({ runway: null, data: { monthlyBudget: 0, safeToSpend: 3 }, plan: r.current });
    expect(figure.zeroState?.kind).toBe('plan_shortfall');
});

// Kept-aside money shrinks to fit what the bills leave on Home (BUILD-PLAN.md step 2,
// decided 2 Nov 2026): £0 with a "kept aside" reason, never "short" because of it.
test.each([
    [1500, 0, 1200],
    [1500, 20, 1180],
] as const)('kept aside %s with bills %s: shrinks to %s, reads £0, no shortfall', async (protectedAmount, bill, covered) => {
    mockMarker.value = { ...MARKER, protectedAmount };
    mockRecurring.rows = bill ? [{ name: 'Rent', amount: bill, next_due_date: addDaysIso(todayIso(), 3) }] : [];
    const r = await load();
    expect(r.current.kind).toBe('estimate');
    expect(r.current.shortfallCause).toBeNull();
    expect(r.current.daily).toBe(0);
    expect(r.current.keptAside).toBe(protectedAmount);
    expect(r.current.keptAsideCovered).toBe(covered);
    const figure = resolveHeroFigure({ runway: null, data: { monthlyBudget: 0, safeToSpend: 3 }, plan: r.current });
    expect(figure.zeroState).toEqual({ kind: 'kept_aside', covered, amount: protectedAmount });
});

test('payments beyond the plan end are not counted against the kept-aside money', async () => {
    mockMarker.value = { ...MARKER, protectedAmount: 1500 };
    mockRecurring.rows = [{ name: 'Future rent', amount: 600, next_due_date: addDaysIso(todayIso(), 35) }];
    const r = await load();
    expect(r.current.kind).toBe('estimate');
    expect(r.current.keptAsideCovered).toBe(1200);
});

test('recurring bills are reserved for every occurrence, not just the next one', async () => {
    mockRecurring.rows = [{ name: 'Weekly pass', amount: 20, next_due_date: addDaysIso(todayIso(), 1), frequency: 'weekly' }];
    const r = await load();
    expect(r.current.weekly).toBe(280); // (1200 - 4 × 20) / 4
    expect(r.current.ticks).toHaveLength(4);
});

test('a bill in another currency is converted, not a reason to withhold the allowance', async () => {
    mockRate.value = 0.5;
    mockRecurring.rows = [{ name: 'Stash AI Pro', amount: 80, currency_code: 'EUR', next_due_date: addDaysIso(todayIso(), 3) }];
    const r = await load();
    expect(r.current.status).toBe('ready');
    expect(r.current.weekly).toBe(290); // (1200 - 80 × 0.5) / 4
});

test('a foreign bill with no known rate still shows the unavailable state', async () => {
    mockRate.value = null;
    mockRecurring.rows = [{ name: 'Stash AI Pro', amount: 80, currency_code: 'EUR', next_due_date: addDaysIso(todayIso(), 3) }];
    const r = await load();
    expect(r.current.status).toBe('error');
});

test('the final two days never offer more than the cash remaining', async () => {
    mockProfile.row = profile({ manual_wallet_balance: 100, next_payday: addDaysIso(todayIso(), 2) });
    const r = await load();
    expect(r.current.weekly).toBe(100);
});

test('invalid balances produce an unavailable state instead of a ready card with missing money', async () => {
    mockProfile.row = profile({ manual_wallet_balance: 'invalid' });
    const r = await load();
    expect(r.current.status).toBe('error');
    expect(r.current.weekly).toBeNull();
});

test('a vNext plan says "before remaining bills" until the person adds a bill on Home', async () => {
    const end = addDaysIso(todayIso(), 20);
    mockMarker.value = { ...MARKER, endDate: end, flow: 'vnext', billsUnknown: true, paymentsMode: 'later' };
    mockProfile.row = profile({ next_payday: end });
    mockPlanned.rows = [
        { id: '1', label: 'Rent', amount: 300, due_date: addDaysIso(todayIso(), 3), source: 'rent', direction: 'expense', currency_code: 'GBP', status: 'planned', origin_key: 'weekly-plan:bill-row:b1:0' },
    ];
    expect((await load()).current.billsUnknown).toBe(true);

    // Added later in Money plan (no weekly-plan origin): the onboarding's gap is no longer the story.
    mockPlanned.rows = [...mockPlanned.rows,
        { id: '2', label: 'Phone', amount: 20, due_date: addDaysIso(todayIso(), 5), source: 'bill', direction: 'expense', currency_code: 'GBP', status: 'planned', origin_key: null }];
    expect((await load()).current.billsUnknown).toBe(false);
});

// Weekly safe-to-spend review, remaining findings (lib/commitmentInventory.ts).
describe('review R1/R3: Home and the standard engine reserve the same bills', () => {
    /** The standard loader (the widget's / Atlas's path) over the same rows, at the same moment. */
    async function standardDaily(row: Record<string, unknown>, tables: Record<string, unknown[]>) {
        const { loadSafeToSpendInputs, computeSafeToSpend } = jest.requireActual('../lib/safeToSpendInputs');
        const client = {
            from: (table: string) => {
                const chain: any = {};
                for (const m of ['select', 'eq', 'gte', 'lt', 'order', 'neq', 'is', 'or', 'in', 'limit']) chain[m] = () => chain;
                const res = () => (table === 'profiles' ? { data: row, error: null } : { data: tables[table] ?? [], error: null });
                chain.single = () => Promise.resolve(res());
                chain.maybeSingle = () => Promise.resolve(res());
                chain.then = (ok: any, no: any) => Promise.resolve(res()).then(ok, no);
                return chain;
            },
        };
        const inputs = await loadSafeToSpendInputs(client, 'user-1', { now: new Date() });
        return computeSafeToSpend(inputs, new Date());
    }

    it('R1: the onboarding rent estimate dated at the end date is held by both from day one', async () => {
        const end = addDaysIso(todayIso(), 28);
        mockPlanned.rows = [{ id: 'rent', label: 'Rent', amount: 500, due_date: end, source: 'rent', direction: 'expense',
            currency_code: 'GBP', status: 'planned', origin_key: 'weekly-plan:estimate:rent' }];
        const r = await load();
        expect(r.current.status).toBe('ready');
        expect(r.current.left).toBe(700);
        expect(r.current.daily).toBe(25);
        const engine = await standardDaily(
            { ...profile(), pay_frequency: 'irregular', monthly_income: 0, monthly_budget: 0, wallet_balance: 1200 },
            { planned_cashflows: mockPlanned.rows });
        expect(engine.upcomingBillsReserve).toBe(500);
        expect(engine.dailyAllowance).toBeCloseTo(25, 6); // (1200 − 500) ÷ 28, as Home
    });

    it('R3: a subscription and the obligation that is the same bill keep that bill\'s pot', async () => {
        const due = addDaysIso(todayIso(), 6);
        mockTables.subscriptions = [{ id: 's1', name: 'Rent', merchant: 'Rent', amount: 500, cycle: 'monthly', next_billing_date: due, is_active: true }];
        mockTables.obligations = [{ id: 'o1', name: 'Rent', total_amount: 500, currency_code: 'GBP', frequency: 'monthly',
            next_due_date: due, is_active: true, associated_pot_id: 'pot1' }];
        mockTables.pots = [{ id: 'pot1', amount_locked: 400, currency_code: 'GBP' }];
        const r = await load();
        expect(r.current.status).toBe('ready');
        expect(r.current.left).toBe(1100); // 1200 − (500 − 400)
        const engine = await standardDaily(
            { ...profile(), pay_frequency: 'irregular', monthly_income: 0, monthly_budget: 0, wallet_balance: 1200 },
            { subscriptions: mockTables.subscriptions, obligations: mockTables.obligations, pots: mockTables.pots });
        expect(engine.upcomingBillsReserve).toBe(100);
    });
});

// The kept-aside editor on a plan account's Home (BUILD-PLAN.md step 2): it previews with
// Home's own maths and saves to the plan, so the hero moves with no second amount anywhere.
test('kept aside: previews with Home maths and saves to the plan', async () => {
    mockMarker.value = { ...MARKER, protectedAmount: 0 };
    mockRecurring.rows = [{ name: 'Rent', amount: 200, next_due_date: addDaysIso(todayIso(), 3) }];
    const r = await load();
    expect(r.current.keptAside).toBe(0);
    // 1200 balance − 200 bills = 1000 left; 1500 kept aside only fits as 1000.
    expect(r.current.previewKeptAside?.(100)).toMatchObject({ left: 900, covered: 100 });
    expect(r.current.previewKeptAside?.(1500)).toMatchObject({ left: 0, covered: 1000 });
    await act(async () => { await r.current.setKeptAside?.(100); });
    const { savePlanHomeToServer } = jest.requireMock('../lib/plan/planRecovery') as { savePlanHomeToServer: jest.Mock };
    expect(savePlanHomeToServer).toHaveBeenLastCalledWith(expect.objectContaining({ protectedAmount: 100 }));
    expect(r.current.keptAside).toBe(100);
    expect(r.current.keptAsideCovered).toBe(100);
    expect(mockNoteReturn).toHaveBeenCalledWith(expect.any(String), 'plan_updated');
});
