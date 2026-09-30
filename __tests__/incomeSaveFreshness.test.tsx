/**
 * The income screen must resolve the payday it STORES against what the profile
 * holds at the moment of Save — not the snapshot taken when the screen mounted —
 * and must write with a compare-and-swap on the next_payday it resolved against
 * (audit 2026-09-29, item 4: a stale screen saved after the income processor's
 * credit rewound next_payday onto a payday already paid).
 */
import React from 'react';
import { act, fireEvent, render } from '@testing-library/react-native';

jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(),
    getCalendarsAsync: jest.fn(),
    getEventsAsync: jest.fn(),
    EntityTypes: { EVENT: 'event' },
}));
jest.mock('expo-router', () => ({ Stack: { Screen: () => null }, useRouter: () => ({ back: jest.fn(), push: jest.fn(), replace: jest.fn() }) }));
jest.mock('expo-haptics', () => ({ notificationAsync: jest.fn().mockResolvedValue(undefined), NotificationFeedbackType: { Success: 'success' } }));
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: ({ children }: any) => children, useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@react-native-community/datetimepicker', () => () => null);
jest.mock('../components/Pressable', () => ({ Pressable: jest.requireActual('react-native').Pressable }));
jest.mock('../components/Text', () => ({ Text: jest.requireActual('react-native').Text }));
jest.mock('../components/TextInput', () => ({ TextInput: jest.requireActual('react-native').TextInput }));
jest.mock('../components/AddCashModal', () => ({ AddCashModal: () => null }));
jest.mock('../components/IncomeSourceSheet', () => () => null);
jest.mock('../context/AuthContext', () => {
    const value = { user: { id: 'u1' } }; // stable identity: the screen's loader effect is keyed on `user`
    return { useAuth: () => value };
});
jest.mock('../context/CurrencyContext', () => {
    const value = { conversionVersion: 0 };
    return { useCurrency: () => value };
});
jest.mock('../context/LanguageContext', () => ({
    useLanguage: () => ({ t: (k: string) => k }),
    useTranslation: () => ({ tm: (k: string) => k }),
}));
jest.mock('../hooks/useIncomeMode', () => ({ useIncomeMode: () => ({ incomeMode: 'salary', isNonSalary: false }) }));
jest.mock('../lib/featureGates', () => ({ isFeatureInNav: () => true }));
jest.mock('../lib/i18n/translationStore', () => ({ translateUiString: (s: string) => s }));
jest.mock('../lib/navigation', () => ({ HOME_ROUTE: '/', safeGoBack: jest.fn() }));
jest.mock('../lib/notificationService', () => ({
    cancelHourlyHoursNotification: jest.fn().mockResolvedValue(undefined),
    cancelPaydayMidnightNotification: jest.fn().mockResolvedValue(undefined),
    schedulePaydayMidnightNotification: jest.fn().mockResolvedValue(undefined),
    scheduleHourlyHoursNotification: jest.fn().mockResolvedValue(undefined),
    schedulePaydayNotification: jest.fn().mockResolvedValue(undefined),
}));
jest.mock('../lib/offlineEvents', () => ({ emitDashboardInvalidate: jest.fn() }));
jest.mock('../lib/supabase', () => ({ supabase: { from: jest.fn(), rpc: jest.fn(), auth: { getUser: jest.fn() } } }));

import { Alert } from 'react-native';
import IncomeScreen from '../app/profile/income';

const { supabase } = require('../lib/supabase') as { supabase: { from: jest.Mock } };

type Row = Record<string, any>;

/** A profiles table that can CHANGE underneath the screen (the processor credits a payday). */
function installProfile(initial: Row) {
    const state = { row: { ...initial }, updates: [] as { payload: Row; predicates: [string, unknown][]; matched: boolean }[], onBeforeUpdate: null as null | (() => void), markerWriteError: null as null | { code: string; message: string } };
    supabase.from.mockImplementation(() => ({
        select: () => ({ eq: () => ({ single: async () => ({ data: { ...state.row }, error: null }) }) }),
        update: (payload: Row) => {
            const predicates: [string, unknown][] = [];
            const chain: any = {
                eq: (c: string, v: unknown) => { predicates.push([c, v]); return chain; },
                is: (c: string, v: unknown) => { predicates.push([c, v]); return chain; },
                select: async () => {
                    if (state.onBeforeUpdate) { const fn = state.onBeforeUpdate; state.onBeforeUpdate = null; fn(); }
                    if (state.markerWriteError && 'last_credited_payday' in payload) {
                        state.updates.push({ payload: { ...payload }, predicates, matched: false });
                        return { data: null, error: state.markerWriteError };
                    }
                    const matched = predicates.every(([c, v]) => c === 'id' || (state.row[c] ?? null) === v);
                    state.updates.push({ payload: { ...payload }, predicates, matched });
                    if (!matched) return { data: [], error: null };
                    Object.assign(state.row, payload);
                    return { data: [{ id: 'u1' }], error: null };
                },
            };
            return chain;
        },
    }));
    return state;
}

const profileRow = (o: Row = {}): Row => ({
    region: 'GB', currency_code: 'GBP', currency_symbol: '£', income_amount: 2000, pay_frequency: 'monthly', pay_day: 1,
    working_days_only: true, stretch_horizon_days: 30, next_payday: '2026-10-30', last_income_processed_at: '2026-10-01T09:00:00.000Z',
    last_credited_payday: '2026-10-01', income_pay_type: 'fixed', hourly_rate: null, average_weekly_hours: null, hours_prompt_enabled: false,
    ...o,
});

async function mount() {
    const screen = render(<IncomeScreen />);
    for (let i = 0; i < 8; i += 1) await act(async () => { await Promise.resolve(); });
    return screen;
}

async function pressSave(screen: ReturnType<typeof render>) {
    await act(async () => { fireEvent.press(screen.getByLabelText('Save money-in settings')); });
    for (let i = 0; i < 8; i += 1) await act(async () => { await Promise.resolve(); });
}

beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers({ now: new Date(2026, 9, 29, 12, 0, 0), doNotFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'nextTick', 'setImmediate', 'clearImmediate', 'queueMicrotask', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance', 'hrtime'] });
    jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    jest.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => { jest.useRealTimers(); jest.restoreAllMocks(); });

it('saves against a FRESH read: the processor credited Fri 30 Oct after the screen mounted, so a no-edit save keeps the rolled-forward payday', async () => {
    const state = installProfile(profileRow());
    const screen = await mount(); // mounted Thu 29 Oct: next_payday 30 Oct
    // Fri 30 Oct: the processor credits, marker -> 1 Nov (nominal), next_payday -> 1 Dec.
    jest.setSystemTime(new Date(2026, 9, 30, 12, 0, 0));
    Object.assign(state.row, { next_payday: '2026-12-01', last_income_processed_at: '2026-10-30T09:00:00.000Z', last_credited_payday: '2026-11-01' });
    await pressSave(screen);
    const write = state.updates.at(-1)!;
    expect(write.matched).toBe(true);
    expect(write.payload.next_payday).toBe('2026-12-01'); // NOT the mount-time 2026-10-30
    // compare-and-swap on the value it resolved against
    expect(write.predicates).toContainEqual(['next_payday', '2026-12-01']);
});

it('retries once with fresh values when the processor moves next_payday between the read and the write', async () => {
    const state = installProfile(profileRow({ next_payday: '2026-11-25', pay_day: 25, working_days_only: false, last_credited_payday: '2026-10-25', last_income_processed_at: '2026-10-25T09:00:00.000Z' }));
    const screen = await mount();
    // The processor credits 25 Nov (marker 25 Nov, next 25 Dec) AFTER our fresh read, BEFORE our write lands.
    jest.setSystemTime(new Date(2026, 10, 25, 12, 0, 0));
    state.onBeforeUpdate = () => Object.assign(state.row, { next_payday: '2026-12-25', last_income_processed_at: '2026-11-25T09:00:00.000Z', last_credited_payday: '2026-11-25' });
    await pressSave(screen);
    expect(state.updates).toHaveLength(2);
    expect(state.updates[0].matched).toBe(false); // the swap refused the stale write
    expect(state.updates[1].matched).toBe(true);
    expect(state.updates[1].payload.next_payday).toBe('2026-12-25');
    expect(state.row.next_payday).toBe('2026-12-25');
});

it('gives up (and never overwrites) when the payday keeps moving', async () => {
    const state = installProfile(profileRow({ next_payday: '2026-11-25', pay_day: 25, working_days_only: false }));
    const screen = await mount();
    let n = 0;
    const churn = () => { n += 1; state.row.next_payday = `2027-0${n}-25`; state.onBeforeUpdate = churn; };
    state.onBeforeUpdate = churn;
    await pressSave(screen);
    expect(state.updates.every((u) => !u.matched)).toBe(true);
    expect(Alert.alert).toHaveBeenCalledWith('Something went wrong', "We couldn't save that. Please try again.");
});

describe('a pay-frequency change clears last_credited_payday in the same save', () => {
    // Sat 23 Jan 2027: weekly Friday user (last weekly credit Fri 22 Jan) switches to monthly, pay day 29.
    const weeklyRow = (o: Row = {}) => profileRow({
        pay_frequency: 'weekly', income_amount: 400, monthly_income: 1733, pay_day: 29, working_days_only: false,
        next_payday: '2027-01-29', last_income_processed_at: '2027-01-22T09:00:00.000Z', last_credited_payday: '2027-01-22', ...o,
    });
    const pressFrequency = async (screen: ReturnType<typeof render>, label: string) => {
        await act(async () => { fireEvent.press(screen.getByLabelText(`Set pay frequency to ${label}`)); });
    };

    it('weekly -> monthly writes last_credited_payday = null with the new frequency, in one update', async () => {
        jest.setSystemTime(new Date(2027, 0, 23, 12, 0, 0));
        const state = installProfile(weeklyRow());
        const screen = await mount();
        await pressFrequency(screen, 'Monthly');
        await pressSave(screen);
        expect(state.updates).toHaveLength(1);
        const write = state.updates[0];
        expect(write.matched).toBe(true);
        expect(write.payload.pay_frequency).toBe('monthly');
        expect(write.payload.next_payday).toBe('2027-01-29');
        expect(write.payload).toHaveProperty('last_credited_payday', null);
        expect(state.row.last_credited_payday).toBeNull();
    });

    it('a save that keeps the frequency leaves the marker alone (a later pay_day move must not pay a month twice)', async () => {
        jest.setSystemTime(new Date(2027, 0, 23, 12, 0, 0));
        const state = installProfile(weeklyRow());
        const screen = await mount();
        await pressSave(screen);
        expect(state.updates).toHaveLength(1);
        expect(state.updates[0].payload).not.toHaveProperty('last_credited_payday');
        expect(state.row.last_credited_payday).toBe('2027-01-22');
    });

    it('monthly with pay_day moved (frequency unchanged) does not touch the marker', async () => {
        jest.setSystemTime(new Date(2026, 8, 26, 12, 0, 0));
        const state = installProfile(profileRow({
            pay_day: 25, working_days_only: false, next_payday: '2026-10-25',
            last_income_processed_at: '2026-09-25T09:00:00.000Z', last_credited_payday: '2026-09-25',
        }));
        const screen = await mount();
        await pressSave(screen);
        expect(state.updates.every((u) => !('last_credited_payday' in u.payload))).toBe(true);
    });

    it.each([
        ['42703 column missing (PostgREST message)', { code: '42703', message: 'column "last_credited_payday" of relation "profiles" does not exist' }],
        ['PGRST204 stale schema cache', { code: 'PGRST204', message: "Could not find the 'last_credited_payday' column of 'profiles' in the schema cache" }],
        ['42501 column not writable', { code: '42501', message: 'permission denied for table profiles' }],
    ])('database without the marker (%s): retries the SAME save without it and never fails the save', async (_label, error) => {
        jest.setSystemTime(new Date(2027, 0, 23, 12, 0, 0));
        const state = installProfile(weeklyRow());
        state.markerWriteError = error;
        const screen = await mount();
        await pressFrequency(screen, 'Monthly');
        await pressSave(screen);
        expect(state.updates).toHaveLength(2);
        expect(state.updates[0].payload).toHaveProperty('last_credited_payday', null);
        expect(state.updates[1].payload).not.toHaveProperty('last_credited_payday');
        expect(state.updates[1].matched).toBe(true);
        expect(state.row.pay_frequency).toBe('monthly');
        expect(state.row.next_payday).toBe('2027-01-29');
        expect(Alert.alert).not.toHaveBeenCalledWith('Something went wrong', "We couldn't save that. Please try again.");
    });
});
