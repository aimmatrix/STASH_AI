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
jest.mock('../lib/plannedCashflowStore', () => ({ fetchPlannedCashflows: jest.fn(async () => mockPlanned.rows) }));

jest.mock('../lib/supabase', () => ({
    supabase: {
        from: (table: string) => {
            const builder: Record<string, unknown> = {
                select: () => builder,
                update: (values: Record<string, unknown>) => {
                    mockProfile.row = { ...mockProfile.row, ...values };
                    return builder;
                },
                eq: () => (table === 'profiles' ? builder : Promise.resolve({ data: mockRecurring.rows, error: mockRecurring.error })),
                maybeSingle: async () => ({ data: mockProfile.row, error: null }),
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
        expect(r.current.supportLine.template).toContain('nothing needs paying');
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
        expect(r.current.supportLine.template).toContain('payments you added');
        expect(r.current.ticks).toHaveLength(2);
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
    expect(r.current.supportLine.template).toContain('Before rent and bills');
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
