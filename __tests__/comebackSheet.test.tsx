/**
 * @jest-environment ./__tests__/helpers/tzJestEnvironment.js
 * @jest-environment-options {"tz": "Europe/London"}
 */

// The comeback sheet (components/ComebackSheet.tsx, 2026-10-01): the offer after going
// over today, and the tracker once it is accepted. It loads its OWN fresh state when it
// opens and re-checks the offer against it, so it is right wherever it opened from. The
// numbers come from the REAL engine and buildPlanState (a flat £30 a day, 13 days left on
// 18 Sep); only the loader and the store are replaced. "Start my comeback" re-reads the
// state and re-checks the offer first (the stale-offer tests below): an offer that has gone,
// moved, passed midnight or been overtaken by a running comeback writes NOTHING.

import fs from 'fs';
import path from 'path';
import React from 'react';
import { Dimensions, StyleSheet } from 'react-native';
import * as Haptics from 'expo-haptics';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { ComebackSheet, balancedDotRows, chooseComebackView, comebackOfferStillHolds } from '../components/ComebackSheet';
import { Analytics } from '../lib/analytics';
import { requestComebackSheet } from '../lib/comebackSheetEvents';
import { stripIsolates } from '../lib/currencyBidi';
import { deriveSafeToSpend, type SafeToSpendProfile, type SafeToSpendTxn } from '../lib/safeToSpend';
import { buildPlanState, plannedDaysFromRows, type SpendPlanRow } from '../lib/spendPlans';

jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(), getCalendarsAsync: jest.fn(), getEventsAsync: jest.fn(), EntityTypes: { EVENT: 'event' },
}));
jest.mock('expo-haptics', () => ({
    selectionAsync: jest.fn(() => Promise.resolve()),
    notificationAsync: jest.fn(() => Promise.resolve()),
    NotificationFeedbackType: { Success: 'success' },
}));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('../components/Pressable', () => ({ Pressable: jest.requireActual('react-native').Pressable }));
jest.mock('../components/Text', () => ({ Text: jest.requireActual('react-native').Text }));
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1' } }) }));
jest.mock('../context/CurrencyContext', () => ({ useCurrency: () => ({ currencySymbol: '£', currencyCode: 'GBP' }) }));
jest.mock('../lib/analytics', () => ({ Analytics: { comebackOffered: jest.fn() } }));
const mockLoad = jest.fn();
jest.mock('../lib/planSheetState', () => ({ loadPlanSheetSnapshot: (...args: unknown[]) => mockLoad(...args) }));
const mockStart = jest.fn();
jest.mock('../lib/spendPlanStore', () => ({ startComeback: (...args: unknown[]) => mockStart(...args) }));

const profile: SafeToSpendProfile = {
    monthly_budget: 900, monthly_income: 2000, pay_frequency: 'monthly', pay_day: 1, next_payday: '2026-10-01', working_days_only: false,
};
const day = (k: number, hour = 12) => new Date(2026, 8, 1 + k, hour);   // day(17) = Fri 18 Sep
const NOW = day(17, 20);

const spend = (k: number, amount: number, hour = 12, extra: Partial<SafeToSpendTxn> = {}): SafeToSpendTxn =>
    ({ amount: -amount, category: 'Food', created_at: day(k, hour), ...extra });
const comeback = (over: Partial<SpendPlanRow> = {}): SpendPlanRow => ({
    id: 'cb1', kind: 'comeback', day: '2026-09-16', ends_on: '2026-09-30', amount: 15, daily_amount: 28.75, normal_daily: 30,
    label: null, currency_code: 'GBP', source: 'hero', status: 'active', ...over,
});
const bigDay = (over: Partial<SpendPlanRow> = {}): SpendPlanRow => ({
    id: 'p1', kind: 'big_day', day: '2026-09-18', ends_on: null, amount: 60, daily_amount: null, normal_daily: null,
    label: 'Night out', currency_code: 'GBP', source: 'manual', status: 'active', ...over,
});

function snapshot(
    rows: SpendPlanRow[], transactions: SafeToSpendTxn[], extra: Record<string, unknown> = {}, historyComplete = true, now: Date = NOW,
) {
    const plannedDays = plannedDaysFromRows(rows, 'GBP');
    const result = deriveSafeToSpend({ profile, transactions, totalLocked: 0, walletBalance: 0, homeCurrency: 'GBP', now, plannedDays });
    const state = buildPlanState({ result, rows, transactions, subscriptions: [], homeCurrency: 'GBP', hasLinkedCash: false, now, historyComplete });
    return {
        now, result, state, inputs: { plannedDays, spendPlans: rows }, currencyCode: 'GBP', minorUnitFactor: 100,
        supported: true, reason: null, ...extra,
    };
}

// £45 today on a £30 day, and two £14 takeaways in the last month for the tip.
const OVER_TODAY = [spend(17, 45), spend(10, 14, 12, { merchant: 'Deliveroo' }), spend(12, 14, 12, { merchant: 'Deliveroo' })];
// A comeback that started yesterday-ish: £20 on its first day (kept), £40 on its second (over), today's quiet.
const TRACKED = [spend(15, 20), spend(16, 40)];

const settle = async () => { await act(async () => { await Promise.resolve(); await Promise.resolve(); await Promise.resolve(); }); };
const open = async (request: Parameters<typeof requestComebackSheet>[0] = { source: 'hero' }) => {
    act(() => { requestComebackSheet(request); });
    await settle();
};
const text = (testID: string) => stripIsolates(String(screen.getByTestId(testID).props.children));

beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    mockLoad.mockResolvedValue(snapshot([], OVER_TODAY));
    mockStart.mockResolvedValue({ ok: true, row: comeback() });
});
afterEach(() => {
    act(() => { jest.runOnlyPendingTimers(); });
    jest.useRealTimers();
});

describe('chooseComebackView', () => {
    it('the half asked for when it exists, else the other, else neither', () => {
        expect(chooseComebackView('offer', { offer: true, tracker: true })).toBe('offer');
        expect(chooseComebackView('tracker', { offer: true, tracker: true })).toBe('tracker');
        expect(chooseComebackView(undefined, { offer: true, tracker: true })).toBe('offer');
        expect(chooseComebackView('offer', { offer: false, tracker: true })).toBe('tracker');
        expect(chooseComebackView('tracker', { offer: true, tracker: false })).toBe('offer');
        expect(chooseComebackView('offer', { offer: false, tracker: false })).toBe('none');
    });
});

describe('ComebackSheet: the offer', () => {
    it('renders nothing until asked, then loads fresh state for the signed-in user', async () => {
        const view = render(<ComebackSheet />);
        expect(view.toJSON()).toBeNull();
        await open();
        expect(mockLoad).toHaveBeenCalledWith('u1', { fallbackCurrency: 'GBP' });
        expect(screen.getByTestId('comeback-title').props.children).toBe('Let’s get you back on track');
    });

    it('says how far over, what the next days are instead of what they were, and the one tip the data supports', async () => {
        render(<ComebackSheet />);
        await open({ source: 'hero', view: 'offer' });
        // Every figure is the engine's own (the offer in the loaded state), printed with its pence.
        const { comebackOffer: offer } = (await mockLoad.mock.results[0].value).state;
        const pounds = (n: number) => `£${n.toFixed(2)}`;
        expect(offer.days).toBe(12);
        expect(text('comeback-offer-text')).toBe(
            `You’re ${pounds(offer.over)} over today. To still reach payday on 1 Oct, your next 12 days are ${pounds(offer.unplannedDaily)} each instead of ${pounds(offer.normalDaily)}.`);
        // Over by about £10, £14 a takeaway: one fewer covers it.
        expect(text('comeback-tip')).toBe('Easiest way: 1 fewer takeaway. You usually spend £14 there.');
    });

    it('with one day left it says "tomorrow", not "your next 1 days"', async () => {
        // 29 Sep: payday is 1 Oct, so only 30 Sep is left after today.
        const now = new Date(2026, 8, 29, 20);
        const rows: SpendPlanRow[] = [];
        const txns = [spend(28, 45)];
        const result = deriveSafeToSpend({ profile, transactions: txns, totalLocked: 0, walletBalance: 0, homeCurrency: 'GBP', now });
        const state = buildPlanState({ result, rows, transactions: txns, subscriptions: [], homeCurrency: 'GBP', hasLinkedCash: false, now });
        mockLoad.mockResolvedValue({ now, result, state, inputs: { plannedDays: [], spendPlans: rows }, currencyCode: 'GBP', minorUnitFactor: 100, supported: true, reason: null });
        render(<ComebackSheet />);
        await open();
        expect(text('comeback-offer-text')).toMatch(/^You’re £\d+(\.\d\d)? over today\. To still reach payday on 1 Oct, tomorrow is £\d+(\.\d\d)? instead of £\d+(\.\d\d)?\.$/);
    });

    it('leaves the tip out when nothing supports it', async () => {
        mockLoad.mockResolvedValue(snapshot([], [spend(17, 45)]));
        render(<ComebackSheet />);
        await open();
        expect(screen.queryByTestId('comeback-tip')).toBeNull();
    });

    it('counts comeback_offered once, when the offer is on screen, with where it came from', async () => {
        render(<ComebackSheet />);
        await open({ source: 'toast', view: 'offer' });
        expect(Analytics.comebackOffered).toHaveBeenCalledTimes(1);
        expect(Analytics.comebackOffered).toHaveBeenCalledWith({ source: 'toast' });
    });

    it('starts ONLY on "Start my comeback", with the deal exactly as offered, then closes', async () => {
        render(<ComebackSheet />);
        await open({ source: 'hero', view: 'offer' });
        expect(mockStart).not.toHaveBeenCalled();
        const offer = mockLoad.mock.results.length ? (await mockLoad.mock.results[0].value).state.comebackOffer : null;
        await act(async () => { fireEvent.press(screen.getByTestId('comeback-start')); });
        expect(mockStart).toHaveBeenCalledTimes(1);
        expect(mockStart).toHaveBeenCalledWith({
            startDay: '2026-09-19', endsOn: '2026-09-30', over: offer.over, dailyAmount: offer.dailyAmount,
            normalDaily: offer.normalDaily, currencyCode: 'GBP', source: 'hero',
        });
        expect(screen.queryByTestId('comeback-title')).toBeNull();
    });

    it('"Not now" closes without starting anything', async () => {
        render(<ComebackSheet />);
        await open();
        fireEvent.press(screen.getByTestId('comeback-not-now'));
        expect(mockStart).not.toHaveBeenCalled();
        expect(screen.queryByTestId('comeback-title')).toBeNull();
    });

    it('a failed start keeps the offer open with one plain line, and a retry can succeed', async () => {
        mockStart.mockResolvedValueOnce({ ok: false, error: 'boom' });
        render(<ComebackSheet />);
        await open();
        await act(async () => { fireEvent.press(screen.getByTestId('comeback-start')); });
        expect(screen.getByTestId('comeback-error')).toBeTruthy();
        expect(screen.getByTestId('comeback-start')).toBeTruthy();
        await act(async () => { fireEvent.press(screen.getByTestId('comeback-start')); });
        expect(mockStart).toHaveBeenCalledTimes(2);
        expect(screen.queryByTestId('comeback-title')).toBeNull();
    });

    it('a double tap starts it once', async () => {
        let finish: (v: unknown) => void = () => {};
        mockStart.mockImplementationOnce(() => new Promise((r) => { finish = r; }));
        render(<ComebackSheet />);
        await open();
        fireEvent.press(screen.getByTestId('comeback-start'));
        fireEvent.press(screen.getByTestId('comeback-start'));
        await settle();
        await act(async () => { finish({ ok: true, row: comeback() }); await Promise.resolve(); });
        expect(mockStart).toHaveBeenCalledTimes(1);
    });
});

describe('ComebackSheet: re-checking the offer against fresh state', () => {
    it('an expense undone while the toast was up opens "You\'re on track", not a stale deal', async () => {
        mockLoad.mockResolvedValue(snapshot([], [spend(17, 10)]));
        render(<ComebackSheet />);
        await open({ source: 'toast', view: 'offer' });
        expect(screen.getByTestId('comeback-none')).toBeTruthy();
        expect(screen.queryByTestId('comeback-start')).toBeNull();
        expect(Analytics.comebackOffered).not.toHaveBeenCalled();
        fireEvent.press(screen.getByTestId('comeback-got-it'));
        expect(screen.queryByTestId('comeback-title')).toBeNull();
    });

    it('over on a PLANNED day is not a comeback: the plan sheet is where that amount is raised', async () => {
        mockLoad.mockResolvedValue(snapshot([bigDay({ amount: 40 })], [spend(17, 45)]));
        render(<ComebackSheet />);
        await open({ source: 'toast', view: 'offer' });
        expect(screen.queryByTestId('comeback-start')).toBeNull();
    });

    it('a comeback already started today is not offered again: the tracker says it starts tomorrow', async () => {
        mockLoad.mockResolvedValue(snapshot([comeback({ day: '2026-09-19' })], OVER_TODAY));
        render(<ComebackSheet />);
        await open({ source: 'toast', view: 'offer' });
        expect(screen.queryByTestId('comeback-start')).toBeNull();
        expect(text('comeback-status')).toBe('Starts tomorrow');
        expect(Analytics.comebackOffered).not.toHaveBeenCalled();
    });

    it('while a comeback is RUNNING, going over again opens its tracker, never a second offer (today reads over)', async () => {
        // Started on 16 Sep, runs to 30 Sep; today (18 Sep) is over £30 again.
        mockLoad.mockResolvedValue(snapshot([comeback()], [spend(15, 20), spend(16, 20), spend(17, 45)]));
        render(<ComebackSheet />);
        // Whichever half was asked for: the offer is not available while a comeback runs.
        await open({ source: 'toast', view: 'offer' });
        expect(screen.queryByTestId('comeback-start')).toBeNull();
        expect(screen.queryByTestId('comeback-offer-text')).toBeNull();
        expect(screen.getByTestId('comeback-title').props.children).toBe('Your comeback');
        expect(Analytics.comebackOffered).not.toHaveBeenCalled();
        // The tracker records today as over (amber), and the two finished days as kept.
        expect(screen.getAllByTestId('comeback-dot-over')).toHaveLength(1);
        expect(screen.getAllByTestId('comeback-dot-kept')).toHaveLength(2);
        expect(screen.queryByTestId('comeback-dot-today')).toBeNull();
        expect(text('comeback-status')).toBe('2 of 2 days kept so far');
    });

    it('where plans are not available there is no offer', async () => {
        mockLoad.mockResolvedValue(snapshot([], OVER_TODAY, { supported: false, reason: 'runway' }));
        render(<ComebackSheet />);
        await open();
        expect(screen.queryByTestId('comeback-start')).toBeNull();
        expect(screen.getByTestId('comeback-none')).toBeTruthy();
    });
});

describe('ComebackSheet: Start re-checks the offer against a FRESH read (the stale-offer cases)', () => {
    const tap = async () => { await act(async () => { fireEvent.press(screen.getByTestId('comeback-start')); }); await settle(); };
    const changedLine = () => text('comeback-changed');
    const CHANGED = 'Your numbers just changed. Check and tap again.';
    // The tracker and "You're on track" end in a lone "Got it": there is nothing to tap again, so
    // the amber line is absent (by test id and by its words).
    const noTapAgainLine = () => screen.queryByTestId('comeback-changed') === null && screen.queryByText(CHANGED) === null;
    // 12:10 on the 19th: 00:00 is "today" now, so the 18th's £45 is yesterday's and the 19th is a new day.
    const MIDNIGHT = day(18, 0);
    MIDNIGHT.setMinutes(30);
    const RUNNING = [spend(15, 20), spend(16, 20), spend(17, 45)];

    it('reads the state again on Start, and starts with the FRESH figures', async () => {
        render(<ComebackSheet />);
        await open({ source: 'hero', view: 'offer' });
        expect(mockLoad).toHaveBeenCalledTimes(1);
        await tap();
        expect(mockLoad).toHaveBeenCalledTimes(2);
        expect(mockLoad).toHaveBeenLastCalledWith('u1', { fallbackCurrency: 'GBP' });
        expect(mockStart).toHaveBeenCalledTimes(1);
        expect(screen.queryByTestId('comeback-changed')).toBeNull();
        expect(Haptics.notificationAsync).toHaveBeenCalledTimes(1);
    });

    it('an expense undone after the sheet opened: nothing is written, it redraws as "You\'re on track" and says the numbers changed', async () => {
        render(<ComebackSheet />);
        await open({ source: 'toast', view: 'offer' });
        expect(screen.getByTestId('comeback-start')).toBeTruthy();
        mockLoad.mockResolvedValue(snapshot([], [spend(17, 10)]));
        await tap();
        expect(mockStart).not.toHaveBeenCalled();
        expect(screen.queryByTestId('comeback-start')).toBeNull();
        expect(screen.getByTestId('comeback-none')).toBeTruthy();
        expect(noTapAgainLine()).toBe(true);
        expect(Haptics.notificationAsync).not.toHaveBeenCalled();
        // Not counted as a second offer, and "Got it" closes.
        expect(Analytics.comebackOffered).toHaveBeenCalledTimes(1);
        fireEvent.press(screen.getByTestId('comeback-got-it'));
        expect(screen.queryByTestId('comeback-title')).toBeNull();
    });

    it('midnight passed while the sheet was open: the start day is no longer tomorrow, so nothing is written and the new day\'s offer is drawn; a second tap starts THAT one', async () => {
        render(<ComebackSheet />);
        await open({ source: 'hero', view: 'offer' });
        const stale = (await mockLoad.mock.results[0].value).state.comebackOffer;
        expect(stale.startDay).toBe('2026-09-19');
        // 00:30 on the 19th, and £45 already spent on the new day: still over, but for a new tomorrow.
        const newDay = snapshot([], [spend(18, 45, 0)], {}, true, MIDNIGHT);
        const fresh = newDay.state.comebackOffer!;
        expect(fresh.startDay).toBe('2026-09-20');
        mockLoad.mockResolvedValue(newDay);
        await tap();
        expect(mockStart).not.toHaveBeenCalled();
        expect(changedLine()).toBe(CHANGED);
        // The offer on screen is now the new one (11 days left, not 12).
        expect(text('comeback-offer-text')).toContain(`your next ${fresh.days} days`);
        expect(fresh.days).toBe(stale.days - 1);
        await tap();
        expect(mockStart).toHaveBeenCalledTimes(1);
        expect(mockStart).toHaveBeenCalledWith(expect.objectContaining({ startDay: '2026-09-20', endsOn: '2026-09-30', over: fresh.over, dailyAmount: fresh.dailyAmount }));
        expect(screen.queryByTestId('comeback-title')).toBeNull();
    });

    it('midnight passed and the new day is NOT over: no offer left, nothing written', async () => {
        render(<ComebackSheet />);
        await open();
        mockLoad.mockResolvedValue(snapshot([], [spend(17, 45)], {}, true, MIDNIGHT));
        await tap();
        expect(mockStart).not.toHaveBeenCalled();
        expect(screen.getByTestId('comeback-none')).toBeTruthy();
        expect(noTapAgainLine()).toBe(true);
    });

    it('a comeback started on another device while this sheet was open: nothing is written, its tracker is drawn', async () => {
        render(<ComebackSheet />);
        await open({ source: 'toast', view: 'offer' });
        mockLoad.mockResolvedValue(snapshot([comeback()], RUNNING));
        await tap();
        expect(mockStart).not.toHaveBeenCalled();
        expect(screen.queryByTestId('comeback-start')).toBeNull();
        expect(screen.queryByTestId('comeback-offer-text')).toBeNull();
        expect(text('comeback-daily')).toMatch(/^£28\.75 a day until 1 Oct$/);
        expect(text('comeback-status')).toBe('2 of 2 days kept so far');
        expect(noTapAgainLine()).toBe(true);
    });

    it('a refused Start that redraws as the tracker or "You\'re on track" shows no "tap again" line: only a "Got it" is left', async () => {
        // Tracker (a comeback started elsewhere).
        const first = render(<ComebackSheet />);
        await open({ source: 'toast', view: 'offer' });
        mockLoad.mockResolvedValue(snapshot([comeback()], RUNNING));
        await tap();
        expect(mockStart).not.toHaveBeenCalled();
        expect(screen.getByTestId('comeback-daily')).toBeTruthy();
        expect(screen.queryByTestId('comeback-start')).toBeNull();
        expect(screen.getByTestId('comeback-got-it')).toBeTruthy();
        expect(screen.queryByText(CHANGED)).toBeNull();
        expect(screen.queryByTestId('comeback-changed')).toBeNull();
        fireEvent.press(screen.getByTestId('comeback-got-it'));
        first.unmount();

        // "You're on track" (the expense was undone).
        mockLoad.mockResolvedValue(snapshot([], OVER_TODAY));
        render(<ComebackSheet />);
        await open({ source: 'toast', view: 'offer' });
        mockLoad.mockResolvedValue(snapshot([], [spend(17, 10)]));
        await tap();
        expect(mockStart).not.toHaveBeenCalled();
        expect(screen.getByTestId('comeback-none')).toBeTruthy();
        expect(screen.queryByText(CHANGED)).toBeNull();
        expect(screen.queryByTestId('comeback-changed')).toBeNull();
    });

    it('a refused Start that redraws as a NEW offer (with its Start button) says "tap again" once', async () => {
        render(<ComebackSheet />);
        await open({ source: 'hero', view: 'offer' });
        mockLoad.mockResolvedValue(snapshot([], [spend(17, 50), ...OVER_TODAY.slice(1)]));
        await tap();
        expect(mockStart).not.toHaveBeenCalled();
        expect(screen.getByTestId('comeback-start')).toBeTruthy();
        expect(screen.getAllByText(CHANGED)).toHaveLength(1);
        expect(changedLine()).toBe(CHANGED);
    });

    it('a comeback already accepted for tomorrow elsewhere (pending): nothing is written, the tracker says it starts tomorrow', async () => {
        render(<ComebackSheet />);
        await open({ source: 'hero', view: 'offer' });
        mockLoad.mockResolvedValue(snapshot([comeback({ day: '2026-09-19' })], OVER_TODAY));
        await tap();
        expect(mockStart).not.toHaveBeenCalled();
        expect(text('comeback-status')).toBe('Starts tomorrow');
        expect(noTapAgainLine()).toBe(true);
    });

    it('the figures moved by more than half a penny (more spent since): nothing is written, the new numbers are drawn', async () => {
        render(<ComebackSheet />);
        await open();
        const before = text('comeback-offer-text');
        mockLoad.mockResolvedValue(snapshot([], [spend(17, 50), ...OVER_TODAY.slice(1)]));
        await tap();
        expect(mockStart).not.toHaveBeenCalled();
        expect(changedLine()).toBe(CHANGED);
        expect(text('comeback-offer-text')).not.toBe(before);
        // Checked and tapped again: the new deal starts.
        await tap();
        expect(mockStart).toHaveBeenCalledTimes(1);
    });

    it('a move of less than half a penny is not a change: it starts, with the fresh figures', async () => {
        render(<ComebackSheet />);
        await open();
        const near = snapshot([], [spend(17, 45.004), ...OVER_TODAY.slice(1)]);
        mockLoad.mockResolvedValue(near);
        await tap();
        expect(mockStart).toHaveBeenCalledTimes(1);
        expect(mockStart).toHaveBeenCalledWith(expect.objectContaining({ over: near.state.comebackOffer!.over, dailyAmount: near.state.comebackOffer!.dailyAmount }));
        expect(screen.queryByTestId('comeback-changed')).toBeNull();
    });

    it('a fresh read that fails writes nothing and says so in one line; a retry works', async () => {
        render(<ComebackSheet />);
        await open();
        mockLoad.mockRejectedValueOnce(new Error('offline'));
        await tap();
        expect(mockStart).not.toHaveBeenCalled();
        expect(screen.getByTestId('comeback-error')).toBeTruthy();
        expect(screen.queryByTestId('comeback-changed')).toBeNull();
        await tap();
        expect(mockStart).toHaveBeenCalledTimes(1);
    });

    it('the database kept a comeback that is already running (alreadyRunning): the tracker is shown, never a start', async () => {
        render(<ComebackSheet />);
        await open({ source: 'hero', view: 'offer' });
        // The re-check still sees an offer (the other device had not written yet); the write finds the comeback.
        mockLoad.mockResolvedValueOnce(snapshot([], OVER_TODAY)).mockResolvedValueOnce(snapshot([comeback()], RUNNING));
        mockStart.mockResolvedValueOnce({ ok: true, row: comeback(), alreadyRunning: true });
        await tap();
        expect(mockStart).toHaveBeenCalledTimes(1);
        expect(Haptics.notificationAsync).not.toHaveBeenCalled();
        expect(screen.queryByTestId('comeback-start')).toBeNull();
        expect(text('comeback-daily')).toMatch(/^£28\.75 a day until 1 Oct$/);
        expect(noTapAgainLine()).toBe(true);
        fireEvent.press(screen.getByTestId('comeback-got-it'));
        expect(screen.queryByTestId('comeback-title')).toBeNull();
    });

    it('alreadyRunning but the tracker cannot be read back: one plain failure line, and a retry finds the running comeback', async () => {
        render(<ComebackSheet />);
        await open();
        mockLoad.mockResolvedValueOnce(snapshot([], OVER_TODAY)).mockRejectedValueOnce(new Error('offline'));
        mockStart.mockResolvedValueOnce({ ok: true, row: comeback(), alreadyRunning: true });
        await tap();
        expect(screen.getByTestId('comeback-error')).toBeTruthy();
        mockLoad.mockResolvedValue(snapshot([comeback()], RUNNING));
        await tap();
        expect(mockStart).toHaveBeenCalledTimes(1);
        expect(text('comeback-daily')).toMatch(/a day until 1 Oct$/);
    });

    describe('comebackOfferStillHolds', () => {
        const base = () => snapshot([], OVER_TODAY);
        const shown = () => base().state.comebackOffer!;

        it('holds for the same read, and for a sub-half-penny move', () => {
            expect(comebackOfferStillHolds(shown(), 'GBP', base() as never)).toBe(true);
            expect(comebackOfferStillHolds(shown(), 'GBP', snapshot([], [spend(17, 45.004), ...OVER_TODAY.slice(1)]) as never)).toBe(true);
        });

        it('fails for a gone offer, a moved start day, a moved figure, a moved payday or another currency', () => {
            expect(comebackOfferStillHolds(shown(), 'GBP', snapshot([], [spend(17, 10)]) as never)).toBe(false);
            expect(comebackOfferStillHolds(shown(), 'GBP', snapshot([], [spend(18, 45, 0)], {}, true, MIDNIGHT) as never)).toBe(false);
            expect(comebackOfferStillHolds(shown(), 'GBP', snapshot([], [spend(17, 60), ...OVER_TODAY.slice(1)]) as never)).toBe(false);
            expect(comebackOfferStillHolds({ ...shown(), endsOn: '2026-09-29' }, 'GBP', base() as never)).toBe(false);
            expect(comebackOfferStillHolds({ ...shown(), unplannedDaily: shown().unplannedDaily + 1 }, 'GBP', base() as never)).toBe(false);
            expect(comebackOfferStillHolds(shown(), 'USD', base() as never)).toBe(false);
            // A shown offer that is for a day that is no longer tomorrow, even if the fresh offer exists.
            expect(comebackOfferStillHolds({ ...shown(), startDay: '2026-09-18' }, 'GBP', base() as never)).toBe(false);
        });
    });
});

describe('ComebackSheet: the tracker', () => {
    it('shows the deal, one dot per day (kept, over, today, ahead) and the days kept so far', async () => {
        mockLoad.mockResolvedValue(snapshot([comeback()], TRACKED));
        render(<ComebackSheet />);
        await open({ source: 'hero', view: 'tracker' });
        expect(screen.getByTestId('comeback-title').props.children).toBe('Your comeback');
        expect(text('comeback-daily')).toMatch(/^£28\.75 a day until 1 Oct$/);
        // 16 Sep … 30 Sep is 15 days: one kept, one over, today, then 12 ahead.
        expect(screen.getAllByTestId('comeback-dot-kept')).toHaveLength(1);
        expect(screen.getAllByTestId('comeback-dot-over')).toHaveLength(1);
        expect(screen.getAllByTestId('comeback-dot-today')).toHaveLength(1);
        expect(screen.getAllByTestId('comeback-dot-ahead')).toHaveLength(12);
        expect(text('comeback-status')).toBe('1 of 2 days kept so far');
        expect(Analytics.comebackOffered).not.toHaveBeenCalled();
        // The one action is "Got it".
        fireEvent.press(screen.getByTestId('comeback-got-it'));
        expect(screen.queryByTestId('comeback-title')).toBeNull();
    });

    it('the first day says so instead of "0 of 0"', async () => {
        mockLoad.mockResolvedValue(snapshot([comeback({ day: '2026-09-18', daily_amount: 28.75 })], []));
        render(<ComebackSheet />);
        await open({ source: 'hero', view: 'tracker' });
        expect(text('comeback-status')).toBe('Today is your first day');
    });

    it('a comeback that starts tomorrow says so, with every day still ahead', async () => {
        mockLoad.mockResolvedValue(snapshot([comeback({ day: '2026-09-19' })], [spend(17, 45)]));
        render(<ComebackSheet />);
        await open({ source: 'hero', view: 'tracker' });
        expect(text('comeback-status')).toBe('Starts tomorrow');
        expect(screen.getAllByTestId('comeback-dot-ahead')).toHaveLength(12);
    });

    it('one finished day reads "1 of 1 day", never "1 of 1 days"', async () => {
        mockLoad.mockResolvedValue(snapshot([comeback({ day: '2026-09-17' })], [spend(16, 20)]));
        render(<ComebackSheet />);
        await open({ source: 'hero', view: 'tracker' });
        expect(text('comeback-status')).toBe('1 of 1 day kept so far');
    });

    it('a tally the replay could not back (the older read failed): no dots, no "kept", only which day it is', async () => {
        mockLoad.mockResolvedValue(snapshot([comeback()], TRACKED, {}, false));
        render(<ComebackSheet />);
        await open({ source: 'hero', view: 'tracker' });
        expect(text('comeback-daily')).toMatch(/^£28\.75 a day until 1 Oct$/);
        expect(screen.queryByTestId('comeback-dots')).toBeNull();
        expect(screen.queryByTestId('comeback-dot-kept')).toBeNull();
        expect(screen.queryByTestId('comeback-dot-ahead')).toBeNull();
        // 16 Sep is day 1: today (18 Sep) is day 3 of 15.
        expect(text('comeback-status')).toBe('Comeback: day 3 of 15');
        expect(screen.getByTestId('comeback-got-it')).toBeTruthy();
    });

    it('asked for the offer with only a tracker, it shows the tracker', async () => {
        mockLoad.mockResolvedValue(snapshot([comeback()], TRACKED));
        render(<ComebackSheet />);
        await open({ source: 'toast', view: 'offer' });
        expect(screen.getByTestId('comeback-daily')).toBeTruthy();
    });
});

// D6 (simulator QA 2026-10-01): a 16-day comeback wrapped as 15 dots and ONE orphan on a second
// row. The rows are now equal in size: 16 = 8 + 8.
describe('balancedDotRows', () => {
    const dots = (n: number) => Array.from({ length: n }, (_, i) => i);
    const sizes = (n: number, width = 362) => balancedDotRows(dots(n), width).map(r => r.length);

    it('16 dots in a 362pt column are two rows of 8, never 15 + 1', () => {
        expect(sizes(16)).toEqual([8, 8]);
    });

    it('what fits on one row stays on one row; nothing is no rows', () => {
        expect(sizes(15)).toEqual([15]);
        expect(sizes(1)).toEqual([1]);
        expect(sizes(0)).toEqual([]);
    });

    it('more rows balance the same way (17 = 9 + 8, 31 = 11 + 11 + 9)', () => {
        expect(sizes(17)).toEqual([9, 8]);
        expect(sizes(31)).toEqual([11, 11, 9]);
    });

    it('every comeback length up to a month: rows never exceed what fits, keep their order, and no row is a lone orphan', () => {
        for (let n = 1; n <= 31; n++) {
            const rows = balancedDotRows(dots(n), 362);
            expect(rows.flat()).toEqual(dots(n));
            for (const r of rows) expect(r.length).toBeLessThanOrEqual(15);
            if (n > 15) expect(Math.min(...rows.map(r => r.length))).toBeGreaterThan(1);
            expect(Math.max(...rows.map(r => r.length)) - Math.min(...rows.map(r => r.length))).toBeLessThanOrEqual(2);
        }
    });

    it('a narrower column fits fewer per row but still balances (320pt: 12 per row at most)', () => {
        expect(sizes(16, 320 - 40)).toEqual([8, 8]);
        expect(sizes(25, 320 - 40)).toEqual([9, 9, 7]);
    });

    it('a window too narrow for even one dot still draws one per row rather than none', () => {
        expect(sizes(3, 4)).toEqual([1, 1, 1]);
    });
});

describe('ComebackSheet: dots in equal rows', () => {
    afterEach(() => { jest.restoreAllMocks(); });

    it('a 16-day comeback on a 402pt phone draws two rows of 8 dots', async () => {
        const spy = jest.spyOn(Dimensions, 'get').mockImplementation(() => ({ width: 402, height: 874, scale: 3, fontScale: 1 }));
        mockLoad.mockResolvedValue(snapshot([comeback({ day: '2026-09-16', ends_on: '2026-10-01' })], TRACKED));
        render(<ComebackSheet />);
        await open({ source: 'hero', view: 'tracker' });
        const rows = screen.getAllByTestId('comeback-dot-row');
        expect(rows).toHaveLength(2);
        const dotsIn = (row: ReturnType<typeof screen.getByTestId>) => within(row).getAllByTestId(/^comeback-dot-(kept|over|today|ahead)$/);
        expect(rows.map(r => dotsIn(r).length)).toEqual([8, 8]);
        spy.mockRestore();
    });
});

// D2 / D3 (simulator QA 2026-10-01): the primary action is a pinned footer under the scrolling
// words (so at the largest text sizes the words scroll and "Start my comeback" never leaves the
// screen), and its height is a minimum, so a bigger label grows the button instead of being sliced.
describe('ComebackSheet: the pinned footer and the growing button', () => {
    type TestNode = { parent: TestNode | null; props: Record<string, unknown>; type: unknown };
    const insideScrollView = (node: TestNode): boolean => {
        for (let at: TestNode | null = node.parent; at; at = at.parent) {
            if (at.type === 'RCTScrollView') return true;
        }
        return false;
    };

    it('the offer: the words scroll, "Start my comeback" and "Not now" are the footer outside the scroller', async () => {
        render(<ComebackSheet />);
        await open();
        expect(insideScrollView(screen.getByTestId('comeback-offer-text') as unknown as TestNode)).toBe(true);
        for (const id of ['comeback-start', 'comeback-not-now']) {
            const node = screen.getByTestId(id) as unknown as TestNode;
            expect(insideScrollView(node)).toBe(false);
            let inFooter = false;
            for (let at: TestNode | null = node.parent; at; at = at.parent) if (at.props.testID === 'comeback-footer') inFooter = true;
            expect(inFooter).toBe(true);
        }
    });

    // Simulator QA 2026-10-01: the plan sheet's title and X scrolled out of reach at the largest text
    // size, so this sheet (same shape) pins its header above the scroller too: its Close can never
    // scroll away with the words.
    it('the title and Close are a pinned header above the scroller, on the offer and on the tracker', async () => {
        const inHeader = (node: TestNode) => {
            for (let at: TestNode | null = node.parent; at; at = at.parent) if (at.props.testID === 'comeback-header') return true;
            return false;
        };
        const ui = render(<ComebackSheet />);
        await open();
        for (const id of ['comeback-title', 'comeback-close']) {
            const node = screen.getByTestId(id) as unknown as TestNode;
            expect(insideScrollView(node)).toBe(false);
            expect(inHeader(node)).toBe(true);
        }
        expect((screen.getByTestId('comeback-title').props as Record<string, unknown>).maxFontSizeMultiplier).toBe(1.6);
        const close = StyleSheet.flatten(screen.getByTestId('comeback-close').props.style) as Record<string, unknown>;
        expect(close.width).toBeGreaterThanOrEqual(44);
        expect(close.height).toBeGreaterThanOrEqual(44);
        ui.unmount();

        mockLoad.mockResolvedValue(snapshot([comeback()], TRACKED));
        render(<ComebackSheet />);
        await open({ source: 'hero', view: 'tracker' });
        for (const id of ['comeback-title', 'comeback-close']) {
            const node = screen.getByTestId(id) as unknown as TestNode;
            expect(insideScrollView(node)).toBe(false);
            expect(inHeader(node)).toBe(true);
        }
    });

    it('the tracker\'s "Got it" and the load error\'s "Try again" are footers too', async () => {
        mockLoad.mockResolvedValue(snapshot([comeback()], TRACKED));
        render(<ComebackSheet />);
        await open({ source: 'hero', view: 'tracker' });
        expect(insideScrollView(screen.getByTestId('comeback-got-it') as unknown as TestNode)).toBe(false);
        expect(insideScrollView(screen.getByTestId('comeback-daily') as unknown as TestNode)).toBe(true);
    });

    it('the primary button has a minHeight and vertical padding, never a fixed height', async () => {
        render(<ComebackSheet />);
        await open();
        const flat = StyleSheet.flatten(screen.getByTestId('comeback-start').props.style) as Record<string, unknown>;
        expect(flat.height).toBeUndefined();
        expect(flat.minHeight).toBe(52);
        expect(flat.paddingVertical).toBeGreaterThanOrEqual(8);
    });
});

describe('ComebackSheet: loading and presentation', () => {
    it('a failed load says so in one line and Try again loads again', async () => {
        mockLoad.mockRejectedValueOnce(new Error('offline'));
        render(<ComebackSheet />);
        await open();
        expect(screen.getByTestId('comeback-load-error')).toBeTruthy();
        fireEvent.press(screen.getByTestId('comeback-retry'));
        await settle();
        expect(mockLoad).toHaveBeenCalledTimes(2);
        expect(screen.getByTestId('comeback-start')).toBeTruthy();
    });

    it('a vault lock hides it without reloading, and the offer is counted once when it is drawn', async () => {
        const view = render(<ComebackSheet suspended />);
        await open({ source: 'hero', view: 'offer' });
        expect(screen.queryByTestId('comeback-title')).toBeNull();
        expect(Analytics.comebackOffered).not.toHaveBeenCalled();
        view.rerender(<ComebackSheet />);
        expect(screen.getByTestId('comeback-start')).toBeTruthy();
        expect(Analytics.comebackOffered).toHaveBeenCalledTimes(1);
        expect(mockLoad).toHaveBeenCalledTimes(1);
    });

    it('the X and the backdrop close it', async () => {
        render(<ComebackSheet />);
        await open();
        fireEvent.press(screen.getByTestId('comeback-close'));
        expect(screen.queryByTestId('comeback-title')).toBeNull();
        await open();
        fireEvent.press(screen.getByTestId('comeback-backdrop'));
        expect(screen.queryByTestId('comeback-title')).toBeNull();
    });

    it('is presented through ScreenOverlay, never a native Modal', () => {
        const src = fs.readFileSync(path.join(__dirname, '..', 'components', 'ComebackSheet.tsx'), 'utf8');
        expect(src).not.toMatch(/<Modal\b/);
        expect(src).toMatch(/from ['"]\.\/ScreenOverlay['"]/);
    });
});
