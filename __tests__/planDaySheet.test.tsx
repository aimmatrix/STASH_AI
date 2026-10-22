/**
 * @jest-environment ./__tests__/helpers/tzJestEnvironment.js
 * @jest-environment-options {"tz": "Europe/London"}
 */

// "Plan a bigger day" (components/PlanDaySheet.tsx, 2026-10-01): opened by request from
// anywhere, loads its own fresh engine result, previews with the engine's own arithmetic,
// and writes through the store. The numbers come from the REAL engine (one flat £30 a day,
// 13 days left on 18 Sep: pool £390), only the loader and the store are replaced.

import fs from 'fs';
import path from 'path';
import React from 'react';
import { Keyboard, StyleSheet, Text as RNText } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { PlanDaySheet } from '../components/PlanDaySheet';
import { currencyMinorUnitFactor } from '../constants/Currencies';
import { accent, text } from '../constants/designTokens';
import { stripIsolates } from '../lib/currencyBidi';
import { requestPlanDaySheet } from '../lib/planDaySheetEvents';
import { deriveSafeToSpend, type SafeToSpendProfile } from '../lib/safeToSpend';
import { buildPlanState, plannedDaysFromRows, type SpendPlanRow } from '../lib/spendPlans';

jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(), getCalendarsAsync: jest.fn(), getEventsAsync: jest.fn(), EntityTypes: { EVENT: 'event' },
}));
jest.mock('expo-haptics', () => ({
    selectionAsync: jest.fn(() => Promise.resolve()),
    notificationAsync: jest.fn(() => Promise.resolve()),
    NotificationFeedbackType: { Success: 'success' },
}));
jest.mock('@react-native-community/datetimepicker', () => 'DateTimePicker');
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('../components/Pressable', () => ({ Pressable: jest.requireActual('react-native').Pressable }));
jest.mock('../components/Text', () => ({ Text: jest.requireActual('react-native').Text }));
jest.mock('../components/TextInput', () => ({ TextInput: jest.requireActual('react-native').TextInput }));
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1' } }) }));
jest.mock('../context/CurrencyContext', () => ({ useCurrency: () => ({ currencySymbol: '£', currencyCode: 'GBP' }) }));
const mockLoad = jest.fn();
jest.mock('../lib/planSheetState', () => ({ loadPlanSheetSnapshot: (...args: unknown[]) => mockLoad(...args) }));
const mockPlan = jest.fn();
const mockUpdate = jest.fn();
const mockCancel = jest.fn();
jest.mock('../lib/spendPlanStore', () => ({
    planBigDay: (...args: unknown[]) => mockPlan(...args),
    updateBigDay: (...args: unknown[]) => mockUpdate(...args),
    cancelPlan: (...args: unknown[]) => mockCancel(...args),
}));

const profile: SafeToSpendProfile = {
    monthly_budget: 900, monthly_income: 2000, pay_frequency: 'monthly', pay_day: 1, next_payday: '2026-10-01', working_days_only: false,
};
const NOW = new Date(2026, 8, 18, 12);   // Fri 18 Sep 2026: 13 days left, a flat £30 a day, pool £390

const row = (over: Partial<SpendPlanRow> = {}): SpendPlanRow => ({
    id: 'p1', kind: 'big_day', day: '2026-09-20', ends_on: null, amount: 60, daily_amount: null, normal_daily: null,
    label: 'Night out', currency_code: 'GBP', source: 'manual', status: 'active', ...over,
});

function snapshot(rows: SpendPlanRow[] = [], extra: Record<string, unknown> = {}, now: Date = NOW) {
    const plannedDays = plannedDaysFromRows(rows, 'GBP');
    const result = deriveSafeToSpend({ profile, transactions: [], totalLocked: 0, walletBalance: 0, homeCurrency: 'GBP', now, plannedDays });
    const state = buildPlanState({ result, rows, transactions: [], subscriptions: [], homeCurrency: 'GBP', hasLinkedCash: false, now });
    return {
        now, result, state, inputs: { plannedDays, spendPlans: rows }, currencyCode: 'GBP', minorUnitFactor: 100,
        supported: true, reason: null, ...extra,
    };
}

const settle = async () => { await act(async () => { await Promise.resolve(); await Promise.resolve(); await Promise.resolve(); }); };
const open = async (request: Parameters<typeof requestPlanDaySheet>[0] = { source: 'manual' }) => {
    act(() => { requestPlanDaySheet(request); });
    await settle();
};
const amount = (value: string) => fireEvent.changeText(screen.getByTestId('plan-day-amount'), value);
const live = () => stripIsolates(String(screen.getByTestId('plan-day-live-line').props.children));
const primary = () => screen.getByTestId('plan-day-save');
const primaryLabel = () => stripIsolates(String(screen.getByTestId('plan-day-save').findByType(RNText).props.children));

beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    mockLoad.mockResolvedValue(snapshot());
    mockPlan.mockResolvedValue({ ok: true, row: row() });
    mockUpdate.mockResolvedValue({ ok: true, row: row() });
    mockCancel.mockResolvedValue({ ok: true, row: row({ status: 'cancelled' }) });
});
afterEach(() => {
    act(() => { jest.runOnlyPendingTimers(); });
    jest.useRealTimers();
});

describe('PlanDaySheet: opening', () => {
    it('renders nothing until asked, then loads a fresh engine result for the signed-in user', async () => {
        const view = render(<PlanDaySheet />);
        expect(view.toJSON()).toBeNull();
        await open();
        expect(screen.getByText('Plan a bigger day')).toBeTruthy();
        expect(mockLoad).toHaveBeenCalledTimes(1);
        expect(mockLoad).toHaveBeenCalledWith('u1', { fallbackCurrency: 'GBP' });
    });

    it('is drawn through ScreenOverlay: a vault lock hides it without losing what was typed', async () => {
        const view = render(<PlanDaySheet />);
        await open();
        amount('45');
        view.rerender(<PlanDaySheet suspended />);
        expect(screen.queryByText('Plan a bigger day')).toBeNull();
        view.rerender(<PlanDaySheet />);
        expect(screen.getByTestId('plan-day-amount').props.value).toBe('45');
        expect(mockLoad).toHaveBeenCalledTimes(1);
    });

    // Stress G/D: the field showed OMR 12.345 as "12.35" (a fixed two decimals), so "Change amount"
    // from Atlas's card and "Save changes" on a plan quietly moved it by up to 5 baisa.
    it('pre-fills a 3-decimal currency at its own decimals, never rounded to pence', async () => {
        mockLoad.mockResolvedValue(snapshot([], { currencyCode: 'OMR', minorUnitFactor: 1000 }));
        render(<PlanDaySheet />);
        await open({ source: 'atlas', amount: 75.123 });
        expect(screen.getByTestId('plan-day-amount').props.value).toBe('75.123');
    });

    it('X closes it', async () => {
        render(<PlanDaySheet />);
        await open();
        fireEvent.press(screen.getByTestId('plan-day-close'));
        expect(screen.queryByText('Plan a bigger day')).toBeNull();
    });

    it('a failed load says so in one line and offers Try again, which loads again', async () => {
        mockLoad.mockRejectedValueOnce(new Error('offline'));
        render(<PlanDaySheet />);
        await open();
        expect(screen.getByTestId('plan-day-load-error')).toBeTruthy();
        fireEvent.press(screen.getByTestId('plan-day-retry'));
        await settle();
        expect(mockLoad).toHaveBeenCalledTimes(2);
        expect(screen.getByTestId('plan-day-amount')).toBeTruthy();
    });
});

describe('PlanDaySheet: planning a day', () => {
    it('the primary waits for an amount; typing £60 tonight says what the other days read', async () => {
        render(<PlanDaySheet />);
        await open();
        expect(primary().props.accessibilityState.disabled).toBe(true);
        expect(primaryLabel()).toBe('Plan it');
        expect(screen.queryByTestId('plan-day-live-line')).toBeNull();
        amount('60');
        // The other 12 days share (390 − 60) ÷ 12.
        expect(live()).toBe('Other days until payday: £27.50');
        expect(primary().props.accessibilityState.disabled).toBe(false);
    });

    // An amount that rounds to zero in the currency's minor unit is a zero plan: the store refuses
    // it ("must be more than zero"), so the primary must stay off exactly like a blank amount, with
    // no "Couldn't save that" and no preview of a plan that cannot exist.
    describe('an amount that rounds to zero', () => {
        const cases: { code: string; tooSmall: string; smallest: string; savedAs: number }[] = [
            { code: 'GBP', tooSmall: '0.001', smallest: '0.01', savedAs: 0.01 },
            // 3 decimals: the baisa is a real amount, a tenth of one is not.
            { code: 'OMR', tooSmall: '0.0004', smallest: '0.001', savedAs: 0.001 },
            // JPY: the helper in constants/Currencies decides its minor unit (not hard-coded here).
            { code: 'JPY', tooSmall: '0.001', smallest: '0.01', savedAs: 0.01 },
        ];
        it.each(cases)('$code: $tooSmall keeps Plan it off, shows no live line and no error; $smallest enables it', async ({ code, tooSmall, smallest, savedAs }) => {
            const factor = currencyMinorUnitFactor(code);
            mockLoad.mockResolvedValue(snapshot([], { currencyCode: code, minorUnitFactor: factor }));
            render(<PlanDaySheet />);
            await open();
            amount(tooSmall);
            expect(primary().props.accessibilityState.disabled).toBe(true);
            expect(primaryLabel()).toBe('Plan it');
            expect(screen.queryByTestId('plan-day-live-line')).toBeNull();
            expect(screen.queryByTestId('plan-day-error')).toBeNull();
            await act(async () => { fireEvent.press(primary()); });
            expect(mockPlan).not.toHaveBeenCalled();

            amount(smallest);
            expect(primary().props.accessibilityState.disabled).toBe(false);
            await act(async () => { fireEvent.press(primary()); });
            expect(mockPlan).toHaveBeenCalledTimes(1);
            expect(mockPlan).toHaveBeenCalledWith(expect.objectContaining({ amount: savedAs, currencyCode: code }));
        });

        it('a typed amount below half the minor unit is a blank amount even after a bigger one was typed', async () => {
            render(<PlanDaySheet />);
            await open();
            amount('60');
            expect(primary().props.accessibilityState.disabled).toBe(false);
            expect(screen.getByTestId('plan-day-live-line')).toBeTruthy();
            amount('0.004');
            expect(primary().props.accessibilityState.disabled).toBe(true);
            expect(screen.queryByTestId('plan-day-live-line')).toBeNull();
            // Half a penny rounds up to a penny: that is a real (tiny) plan.
            amount('0.005');
            expect(primary().props.accessibilityState.disabled).toBe(false);
        });
    });

    it('Plan it plans today by default and passes the other days\' number along as a copy', async () => {
        render(<PlanDaySheet />);
        await open({ source: 'manual' });
        amount('60');
        fireEvent.changeText(screen.getByTestId('plan-day-label'), 'Night out');
        await act(async () => { fireEvent.press(primary()); });
        expect(mockPlan).toHaveBeenCalledWith({
            day: '2026-09-18', amount: 60, label: 'Night out', currencyCode: 'GBP', dailyAmount: 27.5, normalDaily: 30, source: 'manual', expectedPlan: null,
        });
        // The store fires plan_day_created itself: the sheet never does.
        expect(screen.queryByText('Plan a bigger day')).toBeNull();
    });

    it('over the comfortable room (£210): it is allowed, shows the lower other-days figure, and plans exactly what was typed', async () => {
        render(<PlanDaySheet />);
        await open();
        amount('250');
        expect(live()).toBe('Other days until payday: £11.67');            // (390 − 250) ÷ 12
        expect(primaryLabel()).toBe('Plan it');
        expect(primary().props.accessibilityState.disabled).toBeFalsy();
        await act(async () => { fireEvent.press(primary()); });
        expect(mockPlan).toHaveBeenCalledWith(expect.objectContaining({ amount: 250, day: '2026-09-18', dailyAmount: expect.closeTo(140 / 12, 8) }));
    });

    it('more than the whole pool (£390): still allowed; the line says by how much and the other days read 0', async () => {
        render(<PlanDaySheet />);
        await open();
        amount('500');
        expect(live()).toBe('That’s £110 more than you have left until payday.');
        expect(primaryLabel()).toBe('Plan it');
        await act(async () => { fireEvent.press(primary()); });
        expect(mockPlan).toHaveBeenCalledWith(expect.objectContaining({ amount: 500, dailyAmount: 0 }));
    });

    it('Today, Tomorrow or a picked date: the day chosen is the day planned', async () => {
        render(<PlanDaySheet />);
        await open();
        fireEvent.press(screen.getByTestId('plan-day-chip-tomorrow'));
        amount('60');
        await act(async () => { fireEvent.press(primary()); });
        expect(mockPlan).toHaveBeenLastCalledWith(expect.objectContaining({ day: '2026-09-19' }));
    });

    it('the date chip opens a picker limited to today … the day before payday', async () => {
        render(<PlanDaySheet />);
        await open();
        expect(screen.queryByTestId('plan-day-picker-use')).toBeNull();
        fireEvent.press(screen.getByTestId('plan-day-chip-date'));
        const picker = screen.UNSAFE_getByType('DateTimePicker' as never);
        expect(picker.props.mode).toBe('date');
        expect(new Date(picker.props.minimumDate).getDate()).toBe(18);
        expect(new Date(picker.props.maximumDate).getMonth()).toBe(8);
        expect(new Date(picker.props.maximumDate).getDate()).toBe(30);     // payday is 1 Oct
        act(() => { picker.props.onChange({ type: 'set' }, new Date(2026, 8, 25, 9)); });
        // The chip now names the date, and Plan it plans that day.
        expect(screen.getByTestId('plan-day-chip-date').findByType(RNText).props.children).toMatch(/25/);
        amount('60');
        await act(async () => { fireEvent.press(primary()); });
        expect(mockPlan).toHaveBeenCalledWith(expect.objectContaining({ day: '2026-09-25' }));
    });

    it('re-planning a date that already has a plan replaces it in the maths (never adds to it)', async () => {
        mockLoad.mockResolvedValue(snapshot([row({ day: '2026-09-19', amount: 60 })]));
        render(<PlanDaySheet />);
        await open({ source: 'manual', date: '2026-09-19', amount: 60 });
        // Still (390 − 60) ÷ 12, not (390 − 120) ÷ 11.
        expect(live()).toBe('Other days until payday: £27.50');
    });

    it('a pre-filled request (Atlas "Change amount") opens with its day, amount and words in place', async () => {
        render(<PlanDaySheet />);
        await open({ source: 'atlas', date: '2026-09-19', amount: 40, label: 'Birthday' });
        expect(screen.getByTestId('plan-day-amount').props.value).toBe('40');
        expect(screen.getByTestId('plan-day-label').props.value).toBe('Birthday');
        await act(async () => { fireEvent.press(primary()); });
        expect(mockPlan).toHaveBeenCalledWith(expect.objectContaining({ day: '2026-09-19', amount: 40, label: 'Birthday', source: 'atlas' }));
    });

    it('a requested day outside today … payday falls back to today', async () => {
        render(<PlanDaySheet />);
        await open({ source: 'atlas', date: '2026-10-05', amount: 40 });
        amount('40');
        await act(async () => { fireEvent.press(primary()); });
        expect(mockPlan).toHaveBeenCalledWith(expect.objectContaining({ day: '2026-09-18' }));
    });

    it('a failed save keeps the sheet open with what was typed and says one plain line', async () => {
        mockPlan.mockResolvedValueOnce({ ok: false, error: 'boom' });
        render(<PlanDaySheet />);
        await open();
        amount('60');
        await act(async () => { fireEvent.press(primary()); });
        expect(screen.getByTestId('plan-day-error')).toBeTruthy();
        expect(screen.getByTestId('plan-day-amount').props.value).toBe('60');
        // Typing clears it; a retry saves.
        amount('55');
        expect(screen.queryByTestId('plan-day-error')).toBeNull();
        await act(async () => { fireEvent.press(primary()); });
        expect(mockPlan).toHaveBeenCalledTimes(2);
        expect(screen.queryByText('Plan a bigger day')).toBeNull();
    });

    it('a double tap saves once', async () => {
        let finish: (v: unknown) => void = () => {};
        mockPlan.mockImplementationOnce(() => new Promise((r) => { finish = r; }));
        render(<PlanDaySheet />);
        await open();
        amount('60');
        fireEvent.press(primary());
        fireEvent.press(primary());
        await settle();
        await act(async () => { finish({ ok: true, row: row() }); await Promise.resolve(); });
        expect(mockPlan).toHaveBeenCalledTimes(1);
    });

    it('with the other days already at their floor it still plans, and shows the lower figure', async () => {
        mockLoad.mockResolvedValue(snapshot([row({ day: '2026-09-20', amount: 225 })]));
        render(<PlanDaySheet />);
        await open();
        amount('10');
        expect(live()).toBe('Other days until payday: £14.09');
        expect(primary().props.accessibilityState.disabled).toBeFalsy();
    });
});

describe('PlanDaySheet: an existing plan', () => {
    const existing = () => { mockLoad.mockResolvedValue(snapshot([row()])); };

    it('opens pre-filled with the day fixed, "Save changes" as the primary and a quiet "Cancel plan"', async () => {
        existing();
        render(<PlanDaySheet />);
        await open({ source: 'hero', planId: 'p1' });
        expect(screen.queryByTestId('plan-day-chip-today')).toBeNull();
        expect(screen.getByTestId('plan-day-fixed-day')).toBeTruthy();
        expect(screen.getByTestId('plan-day-amount').props.value).toBe('60');
        expect(screen.getByTestId('plan-day-label').props.value).toBe('Night out');
        expect(primaryLabel()).toBe('Save changes');
        expect(screen.getByTestId('plan-day-cancel')).toBeTruthy();
    });

    // Simulator QA 2026-10-01: "Cancel plan" wore the accent green, right under the green primary, so
    // it read like a second primary. It is a quiet muted link (docs/design/PRINCIPLES.md rule 2): the
    // grey of the comeback sheet's own quiet links, never destructive red, still a 44pt target.
    it('"Cancel plan" is a quiet muted link, not a second green button, and still a 44pt target', async () => {
        existing();
        render(<PlanDaySheet />);
        await open({ source: 'hero', planId: 'p1' });
        const label = StyleSheet.flatten(screen.getByText('Cancel plan').props.style) as Record<string, unknown>;
        expect(label.color).toBe(text.secondary);
        expect(label.color).not.toBe(accent.light);
        expect(label.color).not.toBe('#ef4444');
        const link = StyleSheet.flatten(screen.getByTestId('plan-day-cancel').props.style) as Record<string, unknown>;
        expect(link.minHeight).toBeGreaterThanOrEqual(44);
        // The primary above it keeps the one green.
        expect(StyleSheet.flatten(primary().props.style)).toMatchObject({ backgroundColor: accent.base });
    });

    it('Save changes updates that plan (amount and words), never adding a second', async () => {
        existing();
        render(<PlanDaySheet />);
        await open({ source: 'hero', planId: 'p1' });
        amount('70');
        fireEvent.changeText(screen.getByTestId('plan-day-label'), 'Birthday');
        await act(async () => { fireEvent.press(primary()); });
        // The home currency rides along: the store rounds and caps money by it, and the row is saved in it.
        expect(mockUpdate).toHaveBeenCalledWith('p1', expect.objectContaining({ amount: 70, label: 'Birthday', normalDaily: 30, currencyCode: 'GBP' }));
        expect(mockPlan).not.toHaveBeenCalled();
        expect(screen.queryByText('Plan a bigger day')).toBeNull();
    });

    it('a plan saved in an older home currency is changed in the CURRENT one (the engine ignores any other)', async () => {
        mockLoad.mockResolvedValue(snapshot([row({ currency_code: 'USD' })]));
        render(<PlanDaySheet />);
        await open({ source: 'hero', planId: 'p1' });
        amount('70');
        await act(async () => { fireEvent.press(primary()); });
        expect(mockUpdate).toHaveBeenCalledWith('p1', expect.objectContaining({ amount: 70, currencyCode: 'GBP' }));
    });

    it('Cancel plan cancels it and closes; a failure keeps the sheet and says so', async () => {
        existing();
        render(<PlanDaySheet />);
        await open({ source: 'hero', planId: 'p1' });
        mockCancel.mockResolvedValueOnce({ ok: false, error: 'boom' });
        await act(async () => { fireEvent.press(screen.getByTestId('plan-day-cancel')); });
        expect(screen.getByTestId('plan-day-error')).toBeTruthy();
        await act(async () => { fireEvent.press(screen.getByTestId('plan-day-cancel')); });
        expect(mockCancel).toHaveBeenCalledWith('p1', null);
        expect(screen.queryByText('Plan a bigger day')).toBeNull();
    });

    it('a plan that has gone (cancelled elsewhere) opens as a fresh plan instead of a dead end', async () => {
        render(<PlanDaySheet />);
        await open({ source: 'hero', planId: 'gone' });
        expect(screen.getByTestId('plan-day-chip-today')).toBeTruthy();
        expect(screen.queryByTestId('plan-day-cancel')).toBeNull();
    });

    it('a plan whose day is already over opens as a fresh plan: history has no Cancel plan', async () => {
        mockLoad.mockResolvedValue(snapshot([row({ day: '2026-09-17' })]));
        render(<PlanDaySheet />);
        await open({ source: 'hero', planId: 'p1' });
        expect(screen.getByTestId('plan-day-chip-today')).toBeTruthy();
        expect(screen.queryByTestId('plan-day-cancel')).toBeNull();
    });
});

// The sheet can sit open across midnight, a logged expense or a plan made elsewhere, so Save
// re-reads the world and only writes what is STILL true: the date in the window, the amount
// fitting, and the "other days" figure the user was looking at unmoved (to half a penny).
// Otherwise nothing is written, the sheet redraws on the fresh numbers and says one line.
describe('PlanDaySheet: stale numbers at Save', () => {
    const NEXT_DAY = new Date(2026, 8, 19, 0, 5);          // just past midnight: 12 days left
    const CHANGED = 'Your numbers just changed. Check and tap again.';
    const typeAndSave = async (value = '60') => {
        amount(value);
        await act(async () => { fireEvent.press(primary()); });
    };

    it('reloads fresh state at Save through the same loader, then writes what is still true', async () => {
        render(<PlanDaySheet />);
        await open();
        expect(mockLoad).toHaveBeenCalledTimes(1);
        await typeAndSave();
        expect(mockLoad).toHaveBeenCalledTimes(2);
        expect(mockLoad).toHaveBeenLastCalledWith('u1', { fallbackCurrency: 'GBP' });
        expect(mockPlan).toHaveBeenCalledTimes(1);
        expect(screen.queryByTestId('plan-day-changed')).toBeNull();
    });

    it('the other-days figure moved (a plan made elsewhere): NOTHING is written, the new figure is drawn, one line says so, and tapping again writes it', async () => {
        render(<PlanDaySheet />);
        await open();
        amount('60');
        expect(live()).toBe('Other days until payday: £27.50');
        mockLoad.mockResolvedValueOnce(snapshot([row({ id: 'elsewhere', day: '2026-09-25', amount: 90 })]));
        await act(async () => { fireEvent.press(primary()); });
        expect(mockPlan).not.toHaveBeenCalled();
        expect(screen.getByTestId('plan-day-changed').props.children).toBe(CHANGED);
        // (390 − 90 − 60) ÷ 11 = 21.82: the sheet now shows what is true, and keeps what was typed.
        expect(screen.getByTestId('plan-day-amount').props.value).toBe('60');
        expect(screen.queryByTestId('plan-day-error')).toBeNull();
        expect(screen.getByText('Plan a bigger day')).toBeTruthy();
        mockLoad.mockResolvedValue(snapshot([row({ id: 'elsewhere', day: '2026-09-25', amount: 90 })]));
        amount('60');
        expect(screen.queryByTestId('plan-day-changed')).toBeNull();
        expect(live()).toBe('Other days until payday: £21.82');
        await act(async () => { fireEvent.press(primary()); });
        expect(mockPlan).toHaveBeenCalledWith(expect.objectContaining({ amount: 60, dailyAmount: expect.closeTo(21.82, 2) }));
    });

    describe('planning a new day that another device planned first', () => {
        const winner = () => snapshot([row({ id: 'elsewhere', day: '2026-09-18', amount: 90, updated_at: '2026-09-18T10:00:00.123456+00:00' })]);

        it('the store refuses the insert as stale: nothing is overwritten, the sheet looks again, draws the numbers with that plan in them and says one line; tapping again writes', async () => {
            render(<PlanDaySheet />);
            await open();
            amount('60');
            mockPlan.mockResolvedValueOnce({ ok: false, error: 'stale' });
            // The re-read at Save is still clear; the look after the refusal shows the other device's plan.
            mockLoad.mockResolvedValueOnce(snapshot()).mockResolvedValueOnce(winner());
            await act(async () => { fireEvent.press(primary()); });
            expect(mockPlan).toHaveBeenCalledTimes(1);
            expect(mockUpdate).not.toHaveBeenCalled();
            expect(screen.getByTestId('plan-day-changed').props.children).toBe(CHANGED);
            expect(screen.queryByTestId('plan-day-error')).toBeNull();
            expect(screen.getByText('Plan a bigger day')).toBeTruthy();
            // The winner's amount is visible before choosing to replace it.
            expect(screen.getByTestId('plan-day-amount').props.value).toBe('90');
            // Check, then tap again: this write is the user's informed choice.
            mockLoad.mockResolvedValue(winner());
            amount('60');
            expect(screen.queryByTestId('plan-day-changed')).toBeNull();
            await act(async () => { fireEvent.press(primary()); });
            expect(mockPlan).toHaveBeenCalledTimes(1);
            expect(mockUpdate).toHaveBeenCalledWith('elsewhere', expect.objectContaining({ amount: 60, expectedUpdatedAt: '2026-09-18T10:00:00.123456+00:00' }));
        });

        it('stale and the second look fails: the plain error line, what was typed kept', async () => {
            render(<PlanDaySheet />);
            await open();
            amount('60');
            mockPlan.mockResolvedValueOnce({ ok: false, error: 'stale' });
            mockLoad.mockResolvedValueOnce(snapshot()).mockRejectedValueOnce(new Error('offline'));
            await act(async () => { fireEvent.press(primary()); });
            expect(screen.getByTestId('plan-day-error')).toBeTruthy();
            expect(screen.queryByTestId('plan-day-changed')).toBeNull();
            expect(screen.getByTestId('plan-day-amount').props.value).toBe('60');
        });
    });

    it('the other days moved since the sheet drew (another plan landed): nothing is written and the sheet says so', async () => {
        render(<PlanDaySheet />);
        await open();
        amount('60');
        mockLoad.mockResolvedValueOnce(snapshot([row({ id: 'elsewhere', day: '2026-09-20', amount: 225 })]));
        await act(async () => { fireEvent.press(primary()); });
        expect(mockPlan).not.toHaveBeenCalled();
        expect(screen.getByTestId('plan-day-changed')).toBeTruthy();
        // The redrawn sheet shows the new, lower figure; a second tap plans it.
        expect(live()).toBe('Other days until payday: £9.55');
        expect(primary().props.accessibilityState.disabled).toBeFalsy();
    });

    it('an over-the-room plan: if another plan lands before Save, it writes nothing and shows the new figure', async () => {
        render(<PlanDaySheet />);
        await open();
        amount('250');
        expect(live()).toBe('Other days until payday: £11.67');
        mockLoad.mockResolvedValueOnce(snapshot([row({ id: 'elsewhere', day: '2026-09-25', amount: 90 })]));    // others now (390 − 90 − 250) ÷ 11
        await act(async () => { fireEvent.press(primary()); });
        expect(mockPlan).not.toHaveBeenCalled();
        expect(screen.getByTestId('plan-day-changed')).toBeTruthy();
        expect(live()).toBe('Other days until payday: £4.55');
        expect(primaryLabel()).toBe('Plan it');
    });

    it('midnight passed (today is a different day): the date is not in the window, nothing is written, and the sheet moves to the new today', async () => {
        render(<PlanDaySheet />);
        await open();
        amount('60');                                                      // planned for Fri 18 Sep
        mockLoad.mockResolvedValueOnce(snapshot([], {}, NEXT_DAY));
        await act(async () => { fireEvent.press(primary()); });
        expect(mockPlan).not.toHaveBeenCalled();
        expect(screen.getByTestId('plan-day-changed')).toBeTruthy();
        // "Today" is now Sat 19 Sep (12 days left): the chip row and the figure follow it.
        expect(live()).toBe('Other days until payday: £27.27');           // (360 − 60) ÷ 11
        mockLoad.mockResolvedValue(snapshot([], {}, NEXT_DAY));
        await act(async () => { fireEvent.press(primary()); });
        expect(mockPlan).toHaveBeenCalledWith(expect.objectContaining({ day: '2026-09-19', amount: 60 }));
    });

    it('an existing plan cancelled elsewhere: the update is not attempted and the sheet no longer pretends it exists', async () => {
        mockLoad.mockResolvedValue(snapshot([row()]));
        render(<PlanDaySheet />);
        await open({ source: 'hero', planId: 'p1' });
        amount('70');
        mockLoad.mockResolvedValueOnce(snapshot([]));
        await act(async () => { fireEvent.press(primary()); });
        expect(mockUpdate).not.toHaveBeenCalled();
        expect(mockPlan).not.toHaveBeenCalled();
        expect(screen.getByTestId('plan-day-changed')).toBeTruthy();
        expect(screen.queryByTestId('plan-day-cancel')).toBeNull();
    });

    it('changing a plan: a small move (under half a penny) does not trip it', async () => {
        mockLoad.mockResolvedValue(snapshot([row()]));
        render(<PlanDaySheet />);
        await open({ source: 'hero', planId: 'p1' });
        amount('70');
        await act(async () => { fireEvent.press(primary()); });
        expect(mockUpdate).toHaveBeenCalledTimes(1);
        expect(screen.queryByTestId('plan-day-changed')).toBeNull();
    });

    // Two devices on one plan: whoever saves second must not silently erase the first's edit.
    describe('an existing plan edited elsewhere', () => {
        const T1 = '2026-09-18T10:00:00.123456+00:00';
        const T2 = '2026-09-18T11:30:00.654321+00:00';
        const seen = () => snapshot([row({ updated_at: T1 })]);
        const edited = () => snapshot([row({ updated_at: T2, amount: 80, label: 'Dinner' })]);

        it('Save asks the store to change the row only if it is still the one drawn (its updated_at)', async () => {
            mockLoad.mockResolvedValue(seen());
            render(<PlanDaySheet />);
            await open({ source: 'hero', planId: 'p1' });
            await typeAndSave('70');
            expect(mockUpdate).toHaveBeenCalledWith('p1', expect.objectContaining({ amount: 70, expectedUpdatedAt: T1 }));
        });

        it('the fresh row has a different updated_at: NOTHING is written, the sheet redraws from the fresh row and says one line; tapping again writes against the new version', async () => {
            mockLoad.mockResolvedValue(seen());
            render(<PlanDaySheet />);
            await open({ source: 'hero', planId: 'p1' });
            amount('70');
            mockLoad.mockResolvedValueOnce(edited());
            await act(async () => { fireEvent.press(primary()); });
            expect(mockUpdate).not.toHaveBeenCalled();
            expect(mockPlan).not.toHaveBeenCalled();
            expect(screen.getByTestId('plan-day-changed').props.children).toBe(CHANGED);
            expect(screen.queryByTestId('plan-day-error')).toBeNull();
            // What the other device saved is what is on screen now (not the 70 typed over it).
            expect(screen.getByTestId('plan-day-amount').props.value).toBe('80');
            expect(screen.getByTestId('plan-day-label').props.value).toBe('Dinner');
            expect(screen.getByTestId('plan-day-cancel')).toBeTruthy();
            expect(primaryLabel()).toBe('Save changes');
            // Check, then tap again: the write now names the version the user has just seen.
            mockLoad.mockResolvedValue(edited());
            amount('75');
            expect(screen.queryByTestId('plan-day-changed')).toBeNull();
            await act(async () => { fireEvent.press(primary()); });
            expect(mockUpdate).toHaveBeenCalledTimes(1);
            expect(mockUpdate).toHaveBeenCalledWith('p1', expect.objectContaining({ amount: 75, expectedUpdatedAt: T2 }));
        });

        it('the store refuses the write as stale (an edit landed after the re-read): the sheet looks again, redraws and says the same line', async () => {
            mockLoad.mockResolvedValue(seen());
            render(<PlanDaySheet />);
            await open({ source: 'hero', planId: 'p1' });
            amount('70');
            mockUpdate.mockResolvedValueOnce({ ok: false, error: 'stale' });
            // The re-read at Save still shows the version drawn; the look after the refusal shows the edit.
            mockLoad.mockResolvedValueOnce(seen()).mockResolvedValueOnce(edited());
            await act(async () => { fireEvent.press(primary()); });
            expect(mockUpdate).toHaveBeenCalledTimes(1);
            expect(screen.getByTestId('plan-day-changed').props.children).toBe(CHANGED);
            expect(screen.queryByTestId('plan-day-error')).toBeNull();
            expect(screen.getByTestId('plan-day-amount').props.value).toBe('80');
            expect(screen.getByText('Plan a bigger day')).toBeTruthy();
        });

        it('stale, but the plan reads unchanged on the second look: that is the plain error line, never a false "changed"', async () => {
            mockLoad.mockResolvedValue(seen());
            render(<PlanDaySheet />);
            await open({ source: 'hero', planId: 'p1' });
            amount('70');
            mockUpdate.mockResolvedValueOnce({ ok: false, error: 'stale' });
            await act(async () => { fireEvent.press(primary()); });
            expect(screen.getByTestId('plan-day-error')).toBeTruthy();
            expect(screen.queryByTestId('plan-day-changed')).toBeNull();
            expect(screen.getByTestId('plan-day-amount').props.value).toBe('70');
        });

        it('stale and the plan has since gone: the sheet redraws without it (no Cancel plan to press)', async () => {
            mockLoad.mockResolvedValue(seen());
            render(<PlanDaySheet />);
            await open({ source: 'hero', planId: 'p1' });
            amount('70');
            mockUpdate.mockResolvedValueOnce({ ok: false, error: 'stale' });
            mockLoad.mockResolvedValueOnce(seen()).mockResolvedValueOnce(snapshot([]));
            await act(async () => { fireEvent.press(primary()); });
            expect(screen.getByTestId('plan-day-changed')).toBeTruthy();
            expect(screen.queryByTestId('plan-day-cancel')).toBeNull();
        });
    });

    it('plans stopped being available (a runway began): nothing is written and the sheet says why', async () => {
        render(<PlanDaySheet />);
        await open();
        amount('60');
        mockLoad.mockResolvedValueOnce(snapshot([], { supported: false, reason: 'runway' }));
        await act(async () => { fireEvent.press(primary()); });
        expect(mockPlan).not.toHaveBeenCalled();
        expect(screen.getByTestId('plan-day-unsupported')).toBeTruthy();
    });

    it('a failed re-read is the one plain error line and writes nothing', async () => {
        render(<PlanDaySheet />);
        await open();
        amount('60');
        mockLoad.mockRejectedValueOnce(new Error('offline'));
        await act(async () => { fireEvent.press(primary()); });
        expect(mockPlan).not.toHaveBeenCalled();
        expect(screen.getByTestId('plan-day-error')).toBeTruthy();
        expect(screen.getByTestId('plan-day-amount').props.value).toBe('60');
        // Typing clears it and a retry saves.
        amount('55');
        await act(async () => { fireEvent.press(primary()); });
        expect(mockPlan).toHaveBeenCalledTimes(1);
    });

    it('the line is the sheet\'s own English source, not the Atlas card\'s "Check the card…"', () => {
        const strings = fs.readFileSync(path.join(__dirname, '..', 'constants', 'i18n', 'spendPlanStrings.ts'), 'utf8');
        expect(strings).toContain('"Your numbers just changed. Check and tap again."');
    });
});

// Cancel plan is destructive, so it too re-reads first and only cancels what is still true:
// a plan whose day ended while the sheet sat open (across midnight) is history, and a plan
// changed on another device is not cancelled blind.
describe('PlanDaySheet: Cancel plan re-reads before it cancels', () => {
    const NEXT_DAY = new Date(2026, 8, 19, 0, 5);
    const CHANGED = 'Your numbers just changed. Check and tap again.';
    const T1 = '2026-09-18T10:00:00.123456+00:00';
    const T2 = '2026-09-18T11:30:00.654321+00:00';
    // A plan for TODAY (Fri 18 Sep): it is over once midnight has passed.
    const todays = (over: Partial<SpendPlanRow> = {}) => row({ day: '2026-09-18', updated_at: T1, ...over });
    const openOn = async () => {
        mockLoad.mockResolvedValue(snapshot([todays()]));
        render(<PlanDaySheet />);
        await open({ source: 'hero', planId: 'p1' });
    };
    const tapCancel = async () => { await act(async () => { fireEvent.press(screen.getByTestId('plan-day-cancel')); }); };

    it('reads fresh state through the same loader, then cancels the plan it is looking at', async () => {
        await openOn();
        expect(mockLoad).toHaveBeenCalledTimes(1);
        await tapCancel();
        expect(mockLoad).toHaveBeenCalledTimes(2);
        expect(mockLoad).toHaveBeenLastCalledWith('u1', { fallbackCurrency: 'GBP' });
        // The cancel names the version it just re-read (a guard filter in the store).
        expect(mockCancel).toHaveBeenCalledWith('p1', T1);
        expect(screen.queryByText('Plan a bigger day')).toBeNull();
    });

    it('across midnight (the plan\'s day is over now): NOTHING is cancelled and the sheet closes', async () => {
        await openOn();
        mockLoad.mockResolvedValueOnce(snapshot([todays()], {}, NEXT_DAY));
        await tapCancel();
        expect(mockCancel).not.toHaveBeenCalled();
        expect(mockUpdate).not.toHaveBeenCalled();
        expect(screen.queryByText('Plan a bigger day')).toBeNull();
    });

    it('the store itself refuses a plan that went over between the re-read and the write ("past"): closes, no error line', async () => {
        await openOn();
        mockCancel.mockResolvedValueOnce({ ok: false, error: 'past' });
        await tapCancel();
        expect(mockCancel).toHaveBeenCalledTimes(1);
        expect(screen.queryByText('Plan a bigger day')).toBeNull();
    });

    it('the plan was changed elsewhere: it is not cancelled blind; the sheet redraws the new plan and says one line', async () => {
        await openOn();
        mockLoad.mockResolvedValueOnce(snapshot([todays({ updated_at: T2, amount: 80, label: 'Dinner' })]));
        await tapCancel();
        expect(mockCancel).not.toHaveBeenCalled();
        expect(screen.getByTestId('plan-day-changed').props.children).toBe(CHANGED);
        expect(screen.getByTestId('plan-day-amount').props.value).toBe('80');
        expect(screen.getByTestId('plan-day-label').props.value).toBe('Dinner');
        // Seeing it now, a second tap cancels the plan the user has looked at.
        mockLoad.mockResolvedValue(snapshot([todays({ updated_at: T2, amount: 80, label: 'Dinner' })]));
        await tapCancel();
        expect(mockCancel).toHaveBeenCalledWith('p1', T2);
    });

    it('an edit lands between the re-read and the cancel (the store refuses it as stale): the sheet looks again, redraws the new plan and says one line', async () => {
        await openOn();
        mockCancel.mockResolvedValueOnce({ ok: false, error: 'stale' });
        // The re-read at Cancel still shows the version drawn; the look after the refusal shows the edit.
        mockLoad.mockResolvedValueOnce(snapshot([todays()]))
            .mockResolvedValueOnce(snapshot([todays({ updated_at: T2, amount: 80, label: 'Dinner' })]));
        await tapCancel();
        expect(mockCancel).toHaveBeenCalledTimes(1);
        expect(mockCancel).toHaveBeenCalledWith('p1', T1);
        expect(screen.getByTestId('plan-day-changed').props.children).toBe(CHANGED);
        expect(screen.queryByTestId('plan-day-error')).toBeNull();
        // Nothing was cancelled: the plan is still there, as the other device left it.
        expect(screen.getByText('Plan a bigger day')).toBeTruthy();
        expect(screen.getByTestId('plan-day-amount').props.value).toBe('80');
        expect(screen.getByTestId('plan-day-label').props.value).toBe('Dinner');
        expect(screen.getByTestId('plan-day-cancel')).toBeTruthy();
        // Seeing it now, a second tap cancels the version the user has looked at.
        mockLoad.mockResolvedValue(snapshot([todays({ updated_at: T2, amount: 80, label: 'Dinner' })]));
        await tapCancel();
        expect(mockCancel).toHaveBeenLastCalledWith('p1', T2);
        expect(screen.queryByText('Plan a bigger day')).toBeNull();
    });

    it('stale and the plan has since been cancelled elsewhere: the sheet redraws without it (no Cancel plan to press)', async () => {
        await openOn();
        mockCancel.mockResolvedValueOnce({ ok: false, error: 'stale' });
        mockLoad.mockResolvedValueOnce(snapshot([todays()])).mockResolvedValueOnce(snapshot([]));
        await tapCancel();
        expect(screen.getByTestId('plan-day-changed')).toBeTruthy();
        expect(screen.queryByTestId('plan-day-cancel')).toBeNull();
    });

    it('stale, but the plan reads unchanged on the second look: that is the plain error line, never a false "changed"', async () => {
        await openOn();
        mockCancel.mockResolvedValueOnce({ ok: false, error: 'stale' });
        await tapCancel();
        expect(screen.getByTestId('plan-day-error')).toBeTruthy();
        expect(screen.queryByTestId('plan-day-changed')).toBeNull();
    });

    it('stale and the second look fails: the plain error line', async () => {
        await openOn();
        mockCancel.mockResolvedValueOnce({ ok: false, error: 'stale' });
        mockLoad.mockResolvedValueOnce(snapshot([todays()])).mockRejectedValueOnce(new Error('offline'));
        await tapCancel();
        expect(screen.getByTestId('plan-day-error')).toBeTruthy();
        expect(screen.queryByTestId('plan-day-changed')).toBeNull();
    });

    it('the plan was already cancelled elsewhere: nothing to cancel, the sheet redraws without it', async () => {
        await openOn();
        mockLoad.mockResolvedValueOnce(snapshot([]));
        await tapCancel();
        expect(mockCancel).not.toHaveBeenCalled();
        expect(screen.getByTestId('plan-day-changed')).toBeTruthy();
        expect(screen.queryByTestId('plan-day-cancel')).toBeNull();
    });

    it('a failed re-read is the plain error line and cancels nothing', async () => {
        await openOn();
        mockLoad.mockRejectedValueOnce(new Error('offline'));
        await tapCancel();
        expect(mockCancel).not.toHaveBeenCalled();
        expect(screen.getByTestId('plan-day-error')).toBeTruthy();
    });
});

describe('PlanDaySheet: where plans are not available', () => {
    it.each([
        ['stretch', 'Plans need a payday set.'],
        ['runway', "Plans aren't available while you're making your money last."],
        ['no_budget', 'Set a monthly budget to plan a bigger day.'],
    ])('%s: one line and a single Close, no form', async (reason, line) => {
        mockLoad.mockResolvedValue(snapshot([], { supported: false, reason }));
        render(<PlanDaySheet />);
        await open();
        expect(screen.getByTestId('plan-day-unsupported').props.children).toBe(line);
        expect(screen.queryByTestId('plan-day-amount')).toBeNull();
        expect(screen.queryByTestId('plan-day-save')).toBeNull();
        fireEvent.press(screen.getByTestId('plan-day-unsupported-close'));
        expect(screen.queryByText('Plan a bigger day')).toBeNull();
    });
});

// Simulator QA 2026-10-01 (largest text size, keyboard accessory bar up): the title and the X were
// the first things in the ScrollView, so they scrolled out of view (Close at y = -57) and a tap at the
// top closed nothing. Now the header is pinned ABOVE the scroller, as the footer is below it.
describe('PlanDaySheet: the pinned header', () => {
    type TestNode = { parent: TestNode | null; props: Record<string, unknown>; type: unknown };
    const inside = (node: unknown, test: (n: TestNode) => boolean): boolean => {
        for (let at = (node as TestNode).parent; at; at = at.parent) if (test(at)) return true;
        return false;
    };
    const inScroller = (id: string) => inside(screen.getByTestId(id), n => n.type === 'RCTScrollView');
    const inHeader = (id: string) => inside(screen.getByTestId(id), n => n.props.testID === 'plan-day-header');

    it.each(['plan-day-title', 'plan-day-close'])('%s sits in the header, outside the scroller, so it can never scroll away', async (id) => {
        render(<PlanDaySheet />);
        await open();
        expect(inHeader(id)).toBe(true);
        expect(inScroller(id)).toBe(false);
        // The form is what scrolls.
        expect(inScroller('plan-day-amount')).toBe(true);
        expect(inHeader('plan-day-amount')).toBe(false);
    });

    it('stays put on every phase the sheet can be in (loading, failed load, unavailable)', async () => {
        mockLoad.mockRejectedValueOnce(new Error('offline'));
        render(<PlanDaySheet />);
        await open();
        expect(screen.getByTestId('plan-day-load-error')).toBeTruthy();
        expect(inHeader('plan-day-close')).toBe(true);
        expect(inScroller('plan-day-close')).toBe(false);
        fireEvent.press(screen.getByTestId('plan-day-close'));
        expect(screen.queryByText('Plan a bigger day')).toBeNull();
    });

    it('Close is a 44pt target (with a hitSlop around it) and Close still closes', async () => {
        render(<PlanDaySheet />);
        await open();
        const close = screen.getByTestId('plan-day-close');
        const style = StyleSheet.flatten(close.props.style) as Record<string, unknown>;
        expect(style.width).toBeGreaterThanOrEqual(44);
        expect(style.height).toBeGreaterThanOrEqual(44);
        expect(close.props.hitSlop).toBeGreaterThan(0);
        fireEvent.press(close);
        expect(screen.queryByText('Plan a bigger day')).toBeNull();
    });

    it('the pinned title stops growing at 1.6x, so the header cannot crowd the form out of the sheet', async () => {
        render(<PlanDaySheet />);
        await open();
        expect(screen.getByTestId('plan-day-title').props.maxFontSizeMultiplier).toBe(1.6);
    });

    it('carries the sheet\'s own side padding (it left the ScrollView, which used to give it)', async () => {
        render(<PlanDaySheet />);
        await open();
        const header = StyleSheet.flatten(screen.getByTestId('plan-day-header').props.style) as Record<string, unknown>;
        expect(header.paddingHorizontal).toBe(20);
        expect(header.paddingTop).toBe(10);
    });
});

// D2 / D3 (simulator QA 2026-10-01): the live line, the ONE primary action and the quiet link
// are a footer pinned UNDER the scrolling form, so with the keyboard up (it auto-focuses on
// open, so that is the normal state) they are never cut off or behind the Done bar. The form
// scrolls instead. And the primary's height is a minimum, so a bigger label grows it.
describe('PlanDaySheet: the pinned footer', () => {
    type TestNode = { parent: TestNode | null; props: Record<string, unknown>; type: unknown };
    const inside = (node: unknown, test: (n: TestNode) => boolean): boolean => {
        for (let at = (node as TestNode).parent; at; at = at.parent) if (test(at)) return true;
        return false;
    };
    const inScroller = (id: string) => inside(screen.getByTestId(id), n => n.type === 'RCTScrollView');
    const inFooter = (id: string) => inside(screen.getByTestId(id), n => n.props.testID === 'plan-day-footer');

    it('the form scrolls; the live line and "Plan it" sit in the footer outside the scroller', async () => {
        render(<PlanDaySheet />);
        await open();
        amount('60');
        for (const id of ['plan-day-chip-today', 'plan-day-amount', 'plan-day-label']) {
            expect(inScroller(id)).toBe(true);
            expect(inFooter(id)).toBe(false);
        }
        for (const id of ['plan-day-live-line', 'plan-day-save']) {
            expect(inScroller(id)).toBe(false);
            expect(inFooter(id)).toBe(true);
        }
    });

    it('an existing plan: "Save changes" and the quiet "Cancel plan" are in the footer too', async () => {
        mockLoad.mockResolvedValue(snapshot([row({ day: '2026-09-20' })]));
        render(<PlanDaySheet />);
        await open({ source: 'hero', planId: 'p1' });
        for (const id of ['plan-day-save', 'plan-day-cancel']) {
            expect(inScroller(id)).toBe(false);
            expect(inFooter(id)).toBe(true);
        }
    });

    it('the date wheel opens inside the scroller; the footer stays put under it', async () => {
        render(<PlanDaySheet />);
        await open();
        amount('40');
        fireEvent.press(screen.getByTestId('plan-day-chip-date'));
        expect(inScroller('plan-day-picker-use')).toBe(true);
        expect(inFooter('plan-day-save')).toBe(true);
    });

    it.each([
        ['a failed load: "Try again"', 'plan-day-retry'],
        ['plans not available: "Close"', 'plan-day-unsupported-close'],
    ])('%s is the footer button', async (name, id) => {
        if (id === 'plan-day-retry') mockLoad.mockRejectedValueOnce(new Error('offline'));
        else mockLoad.mockResolvedValue(snapshot([], { supported: false, reason: 'stretch' }));
        render(<PlanDaySheet />);
        await open();
        expect(inScroller(id)).toBe(false);
        expect(inFooter(id)).toBe(true);
    });

    it('the primary has a minHeight and vertical padding, never a fixed height (the label grows the button)', async () => {
        render(<PlanDaySheet />);
        await open();
        amount('60');
        const flat = StyleSheet.flatten(primary().props.style) as Record<string, unknown>;
        expect(flat.height).toBeUndefined();
        expect(flat.minHeight).toBe(52);
        expect(flat.paddingVertical).toBeGreaterThanOrEqual(8);
    });

    it('the footer carries the bottom inset (the sheet\'s own paddingBottom is overwritten by KeyboardAvoidingView) and only a little air while the keyboard is up', async () => {
        // Capture every keyboard listener (the sheet's and KeyboardAvoidingView's own) so the events can be fired.
        const handlers: Record<string, ((e: unknown) => void)[]> = {};
        const addListener = Keyboard.addListener.bind(Keyboard);
        const spy = jest.spyOn(Keyboard, 'addListener').mockImplementation((name, callback) => {
            (handlers[name] ||= []).push(callback as (e: unknown) => void);
            return addListener(name, callback);
        });
        const fire = (name: string, event: unknown) => act(() => { (handlers[name] ?? []).forEach(h => h(event)); });
        render(<PlanDaySheet />);
        await open();
        const pad = () => (StyleSheet.flatten(screen.getByTestId('plan-day-footer').props.style) as { paddingBottom: number }).paddingBottom;
        // Keyboard away (date wheel up, or before it has focused): the home-indicator inset (34 on iOS).
        const resting = pad();
        expect(resting).toBeGreaterThanOrEqual(20);
        fire('keyboardWillShow', { endCoordinates: { screenY: 500, height: 350, width: 402, screenX: 0 } });
        expect(pad()).toBeLessThan(resting);
        expect(pad()).toBeGreaterThan(0);
        fire('keyboardWillHide', {});
        expect(pad()).toBe(resting);
        spy.mockRestore();
    });
});

describe('PlanDaySheet: presentation', () => {
    it('is presented through ScreenOverlay, never a native Modal', () => {
        const src = fs.readFileSync(path.join(__dirname, '..', 'components', 'PlanDaySheet.tsx'), 'utf8');
        expect(src).not.toMatch(/<Modal\b/);
        expect(src).toMatch(/from ['"]\.\/ScreenOverlay['"]/);
        expect(src).not.toMatch(/<KeyboardAvoidingView\b/);
    });
});


describe('PlanDaySheet: final review stale confirmations', () => {
    it('a home-currency change with identical figures requires another confirmation', async () => {
        render(<PlanDaySheet />);
        await open();
        amount('60');
        mockLoad.mockResolvedValue(snapshot([], { currencyCode: 'USD' }));
        await act(async () => { fireEvent.press(primary()); });
        expect(mockPlan).not.toHaveBeenCalled();
        expect(screen.getByTestId('plan-day-changed')).toBeTruthy();
        expect(live()).toContain('$');
        await act(async () => { fireEvent.press(primary()); });
        expect(mockPlan).toHaveBeenCalledWith(expect.objectContaining({ amount: 60, currencyCode: 'USD' }));
    });

    it('a same-date plan created before the Save re-read is shown before it can be replaced', async () => {
        render(<PlanDaySheet />);
        await open();
        amount('60');
        const winner = snapshot([row({ day: '2026-09-18', amount: 90, updated_at: '2026-09-18T10:00:00Z' })]);
        mockLoad.mockResolvedValue(winner);
        await act(async () => { fireEvent.press(primary()); });
        expect(mockPlan).not.toHaveBeenCalled();
        expect(mockUpdate).not.toHaveBeenCalled();
        expect(screen.getByTestId('plan-day-changed')).toBeTruthy();
        expect(screen.getByTestId('plan-day-amount').props.value).toBe('90');
        expect(primaryLabel()).toBe('Save changes');
        amount('60');
        await act(async () => { fireEvent.press(primary()); });
        expect(mockUpdate).toHaveBeenCalledWith('p1', expect.objectContaining({ amount: 60, expectedUpdatedAt: '2026-09-18T10:00:00Z' }));
    });
});
