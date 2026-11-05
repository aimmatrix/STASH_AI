/**
 * The kept-aside amount (docs/design/bills-reserve-buffer/BUILD-PLAN.md, step 2).
 * - Regular figure: taken off the CASH side once, after the bills; a lower budget pace
 *   is left alone; when it doesn't fit it shrinks to what the bills leave and the
 *   figure floors at £0. Absent = exactly the figure before it existed.
 * - Weekly-plan accounts: the same rule on Home only (shrinkProtected); onboarding
 *   keeps its shortfall so its "Change money kept aside" step still catches it.
 * - Reader never throws (a missing column reads 0); the editor previews, saves,
 *   keeps the draft on failure and offline.
 */
import React from 'react';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import { BalanceHeader } from '../components/BalanceHeader';
import { BillsSheet } from '../components/BillsSheet';
import { KeptAsideSheet } from '../components/KeptAsideSheet';
import { SafeToSpendWhySheet } from '../components/SafeToSpendWhySheet';
import { KEPT_ASIDE_TRANSLATIONS, KEPT_ASIDE_UI_STRINGS } from '../constants/i18n/keptAsideStrings';
import { getAutoTranslations } from '../constants/i18n/autoStrings';
import { SUPPORTED_LANGUAGE_CODES, type LanguageCode } from '../constants/i18n/languages';
import { resolveHeroFigure } from '../lib/heroFigure';
import { cleanKeptAside, fetchKeptAside, parseKeptAside } from '../lib/keptAside';
import { computePlan } from '../lib/plan/planMath';
import { deriveSafeToSpend, type SafeToSpendInputs, type SafeToSpendSubscription } from '../lib/safeToSpend';
import { breakdownPerDay, buildSafeToSpendBreakdown, heroZeroState } from '../lib/safeToSpendBreakdown';
import { inBillsLineCohort } from '../lib/featureFlags';
import { buildWeeklyFigure } from '../lib/weeklySafeToSpend';

jest.mock('expo-constants', () => ({ __esModule: true, default: { expoConfig: { extra: { featureFlags: {} } } } }));
jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(), getCalendarsAsync: jest.fn(), getEventsAsync: jest.fn(), EntityTypes: { EVENT: 'event' },
}));
jest.mock('../lib/widgetSnapshot', () => ({ refreshWidgetSnapshot: jest.fn() }));
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('../lib/analytics', () => ({ Analytics: new Proxy({}, { get: () => jest.fn() }) }));
jest.mock('expo-haptics', () => ({
    notificationAsync: jest.fn(() => Promise.resolve()), selectionAsync: jest.fn(() => Promise.resolve()),
    NotificationFeedbackType: { Success: 'success', Error: 'error' },
}));
jest.mock('react-native-safe-area-context', () => ({
    ...jest.requireActual('react-native-safe-area-context'),
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
const mockNetwork = { isOnline: true };
jest.mock('../context/NetworkContext', () => ({ useNetwork: () => mockNetwork }));
beforeEach(() => jest.useFakeTimers());
afterEach(() => {
    act(() => { jest.runOnlyPendingTimers(); });
    jest.useRealTimers();
    mockNetwork.isOnline = true;
});

const hidden = { includeHiddenElements: true } as const;

const profile = { monthly_budget: 1500, monthly_income: 2000, pay_frequency: 'monthly', pay_day: 23, next_payday: '2026-11-23', working_days_only: false };
const now = new Date(2026, 9, 26, 12);
const subscriptions: SafeToSpendSubscription[] = [
    { merchant: 'Rent', amount: 600, cycle: 'monthly', billing_day: 1, next_billing_date: '2026-11-01', is_active: true },
    { merchant: 'Utilities', amount: 100, cycle: 'monthly', billing_day: 12, next_billing_date: '2026-11-12', is_active: true },
];
const BILLS = 700;

function run(over: Partial<SafeToSpendInputs> = {}) {
    return deriveSafeToSpend({
        profile, transactions: [], totalLocked: 0, walletBalance: 0, homeCurrency: 'GBP', subscriptions, now,
        hasLinkedCashAccount: true, ...over,
    });
}

describe('engine: regular figure', () => {
    it('absent, 0, negative or not a number: exactly the figure before it existed', () => {
        const before = run({ liquidCash: 1000 });
        for (const keptAside of [undefined, 0, -50, Number.NaN]) {
            const r = run({ liquidCash: 1000, keptAside });
            expect(r.dailyAllowance).toBe(before.dailyAllowance);
            expect(r.projectedTomorrowAllowance).toBe(before.projectedTomorrowAllowance);
            expect(r.weekly.left).toBe(before.weekly.left);
            expect(r.keptAside).toBe(0);
        }
    });

    it('cash side: comes off once, after bills, today and tomorrow', () => {
        const before = run({ liquidCash: 1000 });
        const r = run({ liquidCash: 1000, keptAside: 80 });
        expect(before.limitingConstraint).toBe('cash');
        const days = r.payCycle.daysRemaining;
        expect(r.dailyAllowance).toBeCloseTo((1000 - BILLS - 80) / days, 6);
        expect(before.dailyAllowance - r.dailyAllowance).toBeCloseTo(80 / days, 6);
        expect(r.projectedTomorrowAllowance!).toBeLessThan(before.projectedTomorrowAllowance!);
        expect(r.weekly.left).toBeLessThan(before.weekly.left);
        expect(r.keptAsideCovered).toBe(80);
        // Bills never move.
        expect(r.upcomingBillsReserve).toBe(BILLS);
    });

    it('a lower budget pace is left alone: plenty of cash, same figure', () => {
        const before = run({ liquidCash: 20000 });
        const r = run({ liquidCash: 20000, keptAside: 80 });
        expect(r.limitingConstraint).toBe('budget');
        expect(r.dailyAllowance).toBe(before.dailyAllowance);
        expect(r.keptAsideCovered).toBe(80);
    });

    it("doesn't fit: shrinks to what the bills leave, figure floors at £0, bills untouched", () => {
        const r = run({ liquidCash: 740, keptAside: 80 });
        expect(r.dailyAllowance).toBe(0);
        expect(r.safeToSpend).toBe(0);
        expect(r.keptAsideCovered).toBeCloseTo(40, 6);
        expect(r.upcomingBillsReserve).toBe(BILLS);
        expect(r.weekly.left).toBeGreaterThanOrEqual(0);
        // Cash short of the bills themselves: nothing of it is covered.
        expect(run({ liquidCash: 600, keptAside: 80 }).keptAsideCovered).toBe(0);
    });

    it('cash unknown: nothing to check it against, figure unchanged', () => {
        const before = run({ liquidCash: null });
        const r = run({ liquidCash: null, keptAside: 80 });
        expect(r.dailyAllowance).toBe(before.dailyAllowance);
        expect(r.keptAsideCovered).toBeNull();
    });

    it('stretch: (cash − bills − kept aside) ÷ horizon', () => {
        const stretch = { ...profile, pay_frequency: 'irregular', monthly_income: null, monthly_budget: 0, stretch_horizon_days: 30, next_payday: null };
        const r = run({ profile: stretch, liquidCash: 1000, keptAside: 80 });
        expect(r.isStretchMode).toBe(true);
        expect(r.dailyAllowance).toBeCloseTo((1000 - r.upcomingBillsReserve - 80) / 30, 6);
        expect(r.keptAsideCovered).toBe(80);
    });

    it('stretch with a next_payday: (cash − bills − kept aside) ÷ days until the money arrives', () => {
        // 26 Oct to 23 Nov = 28 days; the saved 30-day horizon no longer applies.
        const stretch = { ...profile, pay_frequency: 'irregular', monthly_income: null, monthly_budget: 0, stretch_horizon_days: 30 };
        const r = run({ profile: stretch, liquidCash: 1000, keptAside: 80 });
        expect(r.stretchHorizonDays).toBe(28);
        expect(r.dailyAllowance).toBeCloseTo((1000 - r.upcomingBillsReserve - 80) / 28, 6);
    });
});

describe('breakdown and £0 reason', () => {
    it('cash basis: a "Kept aside" row after bills, and the rows still add up', () => {
        const b = buildSafeToSpendBreakdown(run({ liquidCash: 1000, keptAside: 80 }));
        expect(b.basis).toBe('cash');
        expect(b.rows.map(r => r.key)).toEqual(['cash', 'bills', 'keptAside']);
        expect(b.rows.find(r => r.key === 'keptAside')).toMatchObject({ label: 'Kept aside', amount: -80 });
        expect(breakdownPerDay(b)).toBeCloseTo(b.perDay, 6);
    });

    it('budget basis: no row (it did not move the figure)', () => {
        const b = buildSafeToSpendBreakdown(run({ liquidCash: 20000, keptAside: 80 }));
        expect(b.basis).toBe('budget');
        expect(b.rows.some(r => r.key === 'keptAside')).toBe(false);
    });

    it('£0 because of it: says bills are covered and how much is kept aside', () => {
        expect(heroZeroState(run({ liquidCash: 780, keptAside: 80 }))).toEqual({ kind: 'kept_aside', covered: 80, amount: 80 });
        expect(heroZeroState(run({ liquidCash: 740, keptAside: 80 }))).toEqual({ kind: 'kept_aside', covered: 40, amount: 80 });
        // Not covering any of it: the bills reason, as before.
        expect(heroZeroState(run({ liquidCash: 600, keptAside: 80 }))?.kind).toBe('covering_bills');
    });

    it('hero copy for both', () => {
        const base = { safeToSpend: 0, walletBalance: 740, walletName: 'Main wallet', currencyCode: 'GBP', dailyBudget: 0, onEditWallet: jest.fn(), onExplainAllowance: jest.fn() };
        const full = render(<BalanceHeader {...base} zeroState={{ kind: 'kept_aside', covered: 80, amount: 80 }} />);
        expect(full.getByTestId('sts-zero-reason', hidden)).toBeTruthy();
        expect(full.getByText('Bills are covered. The rest is kept aside', hidden as never)).toBeTruthy();
        full.unmount();
        const part = render(<BalanceHeader {...base} zeroState={{ kind: 'kept_aside', covered: 40, amount: 80 }} />);
        expect(part.getByText(/Bills are covered\. .*40\.00.* of .*80\.00.* kept aside/, hidden as never)).toBeTruthy();
    });
});

describe('weekly-plan accounts', () => {
    const input = {
        today: '2026-10-26', balance: 740, protectedAmount: 80, endDate: '2026-11-23', dateMode: 'date' as const,
        payments: [{ id: 'r', name: 'Rent', amount: 700, due: '2026-11-01', kind: 'rent' as const, source: 'manual' as const }],
        paymentsMode: 'added' as const,
    };

    it('Home: shrinks to fit and reads £0, never "short" because of kept-aside money', () => {
        const r = computePlan({ ...input, shrinkProtected: true });
        expect(r.kind).toBe('estimate');
        expect(r.left).toBe(0);
        expect(r.weekly).toBe(0);
        expect(r.protectedCovered).toBe(40);
    });

    it('onboarding (no flag): the shortfall it always had', () => {
        const r = computePlan(input);
        expect(r.kind).toBe('shortfall');
        expect(r.shortBy).toBe(40);
    });

    it('bills alone short: still a shortfall on Home, with nothing kept aside', () => {
        const r = computePlan({ ...input, balance: 650, shrinkProtected: true });
        expect(r.kind).toBe('shortfall');
        expect(r.shortBy).toBe(50);
        expect(r.protectedCovered).toBe(0);
    });

    it('fits: taken off in full, same figure as before', () => {
        const before = computePlan({ ...input, balance: 1200 });
        const r = computePlan({ ...input, balance: 1200, shrinkProtected: true });
        expect(r.weekly).toBe(before.weekly);
        expect(r.protectedCovered).toBe(80);
    });

    it('the hero names it when it holds the rest', () => {
        const plan = { status: 'ready' as const, isPlanAccount: true, daily: 0, kind: 'estimate' as const, shortBy: 0, keptAside: 80, keptAsideCovered: 40 };
        expect(resolveHeroFigure({ runway: null, data: null, plan }).zeroState).toEqual({ kind: 'kept_aside', covered: 40, amount: 80 });
        expect(resolveHeroFigure({ runway: null, data: null, plan: { ...plan, daily: 3 } }).zeroState).toBeNull();
        expect(resolveHeroFigure({ runway: null, data: null, plan: { ...plan, keptAside: 0 } }).zeroState).toBeNull();
    });
});

describe('reader and parser', () => {
    const client = (res: unknown) => ({ from: () => ({ select: () => ({ eq: () => ({ maybeSingle: () => res }) }) }) });

    it('reads the column, and anything unreadable is 0', async () => {
        expect(await fetchKeptAside(client(Promise.resolve({ data: { kept_aside_amount: '80.00' }, error: null })), 'u')).toBe(80);
        expect(await fetchKeptAside(client(Promise.resolve({ data: null, error: { code: '42703' } })), 'u')).toBe(0);
        expect(await fetchKeptAside(client(Promise.resolve({ data: { kept_aside_amount: null }, error: null })), 'u')).toBe(0);
        expect(await fetchKeptAside(client(Promise.reject(new Error('offline'))), 'u')).toBe(0);
        expect(await fetchKeptAside({ from: () => { throw new Error('boom'); } }, 'u')).toBe(0);
    });

    it('cleans to 2 decimals, never negative', () => {
        expect(cleanKeptAside('80.456')).toBe(80.46);
        expect(cleanKeptAside(-5)).toBe(0);
        expect(cleanKeptAside('abc')).toBe(0);
    });

    it('parses the typed amount; 0 is allowed', () => {
        expect(parseKeptAside('80', 'GBP')).toEqual({ ok: true, value: 80 });
        expect(parseKeptAside('0', 'GBP')).toEqual({ ok: true, value: 0 });
        expect(parseKeptAside('', 'GBP')).toEqual({ ok: false, error: 'blank' });
        expect(parseKeptAside('lots', 'GBP')).toEqual({ ok: false, error: 'not_a_number' });
        expect(parseKeptAside('-4', 'GBP')).toMatchObject({ ok: false });
    });
});

describe('bills line', () => {
    const base = { safeToSpend: 15, walletBalance: 1200, walletName: 'Main wallet', currencyCode: 'GBP', dailyBudget: 15, onEditWallet: jest.fn() };

    it('adds "· £80 kept aside" when there is one', () => {
        const ui = render(<BalanceHeader {...base} billsLine={700} keptAsideLine={80} onOpenBills={jest.fn()} />);
        expect(ui.getByTestId('hero-bills-line').props.accessibilityLabel).toBe('£700.00 for bills · £80.00 kept aside');
    });

    it.each([[null], [0], [0.001]])('bills only when kept aside is %p', (keptAsideLine) => {
        const ui = render(<BalanceHeader {...base} billsLine={700} keptAsideLine={keptAsideLine} onOpenBills={jest.fn()} />);
        expect(ui.getByTestId('hero-bills-line').props.accessibilityLabel).toBe('£700.00 for bills');
    });

    it('never on its own: no bills line, no kept-aside line', () => {
        const ui = render(<BalanceHeader {...base} billsLine={0} keptAsideLine={80} onOpenBills={jest.fn()} />);
        expect(ui.queryByTestId('hero-bills-line', hidden)).toBeNull();
    });
});

describe('bills sheet row', () => {
    const breakdown = buildSafeToSpendBreakdown(run({ liquidCash: 1000, keptAside: 80 }));
    const props = { visible: true, onClose: jest.fn(), breakdown, currencyCode: 'GBP' };

    it('shows the amount and opens the editor', () => {
        const onClose = jest.fn();
        const onChange = jest.fn();
        const ui = render(<BillsSheet {...props} onClose={onClose} keptAside={80} keptAsideCovered={80} onChangeKeptAside={onChange} />);
        const row = ui.getByTestId('bills-sheet-kept-aside');
        expect(ui.getByText('Kept aside')).toBeTruthy();
        expect(ui.queryByTestId('bills-sheet-kept-covered')).toBeNull();
        fireEvent.press(row);
        expect(onClose).toHaveBeenCalled();
        expect(onChange).toHaveBeenCalledTimes(1);
    });

    it('none yet: invites one; partly covered: says how much fits', () => {
        expect(render(<BillsSheet {...props} onChangeKeptAside={jest.fn()} />).getByText('Keep some money aside')).toBeTruthy();
        const short = render(<BillsSheet {...props} keptAside={80} keptAsideCovered={40} onChangeKeptAside={jest.fn()} />);
        expect(short.getByTestId('bills-sheet-kept-covered').props.children).toBe('⁦£40.00⁩ of ⁦£80.00⁩ fits after bills');
    });

    it('no editor given: no row', () => {
        expect(render(<BillsSheet {...props} keptAside={80} />).queryByTestId('bills-sheet-kept-aside')).toBeNull();
    });
});

describe('editor', () => {
    const preview = (amount: number) => ({ weekLeft: 200 - amount, covered: Math.min(amount, 150) });
    const props = { visible: true, onClose: jest.fn(), current: 80, currencyCode: 'GBP', preview };

    it('previews this week before saving, then saves and closes', async () => {
        const onClose = jest.fn();
        const onSave = jest.fn(() => Promise.resolve());
        const ui = render(<KeptAsideSheet {...props} onClose={onClose} onSave={onSave} />);
        expect(ui.queryByTestId('kept-aside-preview')).toBeNull();
        fireEvent.changeText(ui.getByTestId('kept-aside-input'), '136');
        expect(ui.getByTestId('kept-aside-preview').props.children).toBe('Left this week: ⁦£120.00⁩ → ⁦£64.00⁩');
        fireEvent.press(ui.getByTestId('kept-aside-save'));
        await waitFor(() => expect(onClose).toHaveBeenCalled());
        expect(onSave).toHaveBeenCalledWith(136);
    });

    it('says when it only partly fits, before saving', () => {
        const ui = render(<KeptAsideSheet {...props} onSave={jest.fn()} />);
        fireEvent.changeText(ui.getByTestId('kept-aside-input'), '190');
        expect(ui.getByTestId('kept-aside-preview').props.children).toContain('Only ⁦£150.00⁩ fits after your bills.');
    });

    it('a failed save keeps the draft and says so', async () => {
        const onClose = jest.fn();
        const ui = render(<KeptAsideSheet {...props} onClose={onClose} onSave={() => Promise.reject(new Error('42501'))} />);
        jest.spyOn(console, 'error').mockImplementation(() => {});
        fireEvent.changeText(ui.getByTestId('kept-aside-input'), '100');
        fireEvent.press(ui.getByTestId('kept-aside-save'));
        await waitFor(() => expect(ui.getByTestId('kept-aside-failure')).toBeTruthy());
        expect(onClose).not.toHaveBeenCalled();
        expect(ui.getByTestId('kept-aside-input').props.value).toBe('100');
        expect(ui.getByText('Try again')).toBeTruthy();
    });

    it('offline: Save is off and the draft stays', () => {
        mockNetwork.isOnline = false;
        const onSave = jest.fn();
        const ui = render(<KeptAsideSheet {...props} onSave={onSave} />);
        fireEvent.changeText(ui.getByTestId('kept-aside-input'), '100');
        fireEvent.press(ui.getByTestId('kept-aside-save'));
        expect(onSave).not.toHaveBeenCalled();
        expect(ui.getByTestId('kept-aside-offline')).toBeTruthy();
    });

    it('a bad amount names the fix and does not save', () => {
        const onSave = jest.fn();
        const ui = render(<KeptAsideSheet {...props} onSave={onSave} />);
        fireEvent.changeText(ui.getByTestId('kept-aside-input'), 'lots');
        fireEvent.press(ui.getByTestId('kept-aside-save'));
        expect(onSave).not.toHaveBeenCalled();
        expect(ui.getByTestId('kept-aside-error').props.children).toBe('Enter the amount as a number, like 80');
    });

    it('unchanged: Save just closes', () => {
        const onClose = jest.fn();
        const onSave = jest.fn();
        const ui = render(<KeptAsideSheet {...props} onClose={onClose} onSave={onSave} />);
        fireEvent.press(ui.getByTestId('kept-aside-save'));
        expect(onSave).not.toHaveBeenCalled();
        expect(onClose).toHaveBeenCalled();
    });
});

describe('strings', () => {
    const NON_ENGLISH = SUPPORTED_LANGUAGE_CODES.filter(code => code !== 'en') as LanguageCode[];

    it.each(NON_ENGLISH)('%s: every source is translated, merged and keeps its tokens', (code) => {
        const merged = getAutoTranslations(code);
        for (const src of KEPT_ASIDE_UI_STRINGS) {
            const translated = KEPT_ASIDE_TRANSLATIONS[code]?.[src];
            expect({ src, translated }).toEqual({ src, translated: expect.any(String) });
            expect(merged[src]).toBe(translated);
            for (const token of src.match(/\{\w+\}/g) ?? []) expect(translated).toContain(token);
        }
    });
});

describe('weekly-plan accounts: the line and the £0 reason open the editor', () => {
    const base = { safeToSpend: 15, walletBalance: 1200, walletName: 'Main wallet', currencyCode: 'GBP', dailyBudget: 15, onEditWallet: jest.fn() };

    it('no bills line: "£80 kept aside ›" on its own, opening the editor', () => {
        const onOpenKeptAside = jest.fn();
        const ui = render(<BalanceHeader {...base} keptAsideLine={80} onOpenKeptAside={onOpenKeptAside} />);
        const line = ui.getByTestId('hero-kept-aside-line');
        expect(line.props.accessibilityLabel).toBe('£80.00 kept aside');
        fireEvent.press(line);
        expect(onOpenKeptAside).toHaveBeenCalledTimes(1);
    });

    it('nothing kept aside, or no editor: no line', () => {
        expect(render(<BalanceHeader {...base} keptAsideLine={0} onOpenKeptAside={jest.fn()} />).queryByTestId('hero-kept-aside-line', hidden)).toBeNull();
        expect(render(<BalanceHeader {...base} keptAsideLine={80} />).queryByTestId('hero-kept-aside-line', hidden)).toBeNull();
    });

    it('with a bills line the kept-aside half rides on it, opening the bills sheet', () => {
        const onOpenBills = jest.fn();
        const ui = render(<BalanceHeader {...base} billsLine={700} keptAsideLine={80} onOpenBills={onOpenBills} onOpenKeptAside={jest.fn()} />);
        expect(ui.queryByTestId('hero-kept-aside-line', hidden)).toBeNull();
        fireEvent.press(ui.getByTestId('hero-bills-line'));
        expect(onOpenBills).toHaveBeenCalledTimes(1);
    });

    it('the £0 reason opens the editor when there is no "Why this number"', () => {
        const onOpenKeptAside = jest.fn();
        const ui = render(<BalanceHeader {...base} safeToSpend={0} dailyBudget={0} onOpenKeptAside={onOpenKeptAside}
            zeroState={{ kind: 'kept_aside', covered: 40, amount: 80 }} />);
        fireEvent.press(ui.getByTestId('sts-zero-reason'));
        expect(onOpenKeptAside).toHaveBeenCalledTimes(1);
    });
});

// 3 Nov 2026 (owner): everyone can keep money aside and everyone sees the bills line.
describe('everyone can start one from £0', () => {
    const base = { safeToSpend: 15, walletBalance: 1200, walletName: 'Main wallet', currencyCode: 'GBP', dailyBudget: 15, onEditWallet: jest.fn() };
    const week = buildWeeklyFigure({
        poolNow: 690, spreadDays: 21, elapsed: 3, todaySpending: 20, spentBeforeToday: 30,
        window: { daysLeft: 4, endsAtPayday: false, cycleDaysAfter: 17 },
    });

    it('no bills: "Why this number" carries the row and opens the editor', () => {
        const breakdown = buildSafeToSpendBreakdown(run({ liquidCash: 1000, subscriptions: [] }));
        expect(breakdown.rows.some(r => r.key === 'bills')).toBe(false);
        const onClose = jest.fn();
        const onChange = jest.fn();
        const ui = render(<SafeToSpendWhySheet visible onClose={onClose} breakdown={breakdown} currencyCode="GBP" onChangeKeptAside={onChange} />);
        expect(ui.getByText('Keep some money aside')).toBeTruthy();
        fireEvent.press(ui.getByTestId('sts-why-kept-aside'));
        expect(onClose).toHaveBeenCalled();
        expect(onChange).toHaveBeenCalledTimes(1);
    });

    it('with bills: the row stays in the bills sheet, not "Why this number"', () => {
        const breakdown = buildSafeToSpendBreakdown(run({ liquidCash: 1000 }));
        expect(breakdown.rows.some(r => r.key === 'bills')).toBe(true);
        const ui = render(<SafeToSpendWhySheet visible onClose={jest.fn()} breakdown={breakdown} currencyCode="GBP" onChangeKeptAside={jest.fn()} />);
        expect(ui.queryByTestId('sts-why-kept-aside')).toBeNull();
    });

    it('a weekly plan (no "Why this number"): the daily pill opens the editor', () => {
        const onOpenKeptAside = jest.fn();
        const ui = render(<BalanceHeader {...base} weekly={week} onOpenKeptAside={onOpenKeptAside} />);
        const pill = ui.getByTestId('weekly-daily-average');
        expect(pill.props.accessibilityHint).toBe('Keep some money aside');
        fireEvent.press(pill);
        expect(onOpenKeptAside).toHaveBeenCalledTimes(1);
    });

    it('the regular figure: the pill still opens "Why this number"', () => {
        const onExplain = jest.fn();
        const onOpenKeptAside = jest.fn();
        const ui = render(<BalanceHeader {...base} weekly={week} onExplainAllowance={onExplain} onOpenKeptAside={onOpenKeptAside} />);
        fireEvent.press(ui.getByTestId('weekly-daily-average'));
        expect(onExplain).toHaveBeenCalledTimes(1);
        expect(onOpenKeptAside).not.toHaveBeenCalled();
    });

    it('the shipped config shows the bills line to accounts of any age', () => {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const config = require('../app.config.js');
        const flags = (typeof config === 'function' ? config({ config: {} }) : config.default ?? config).extra.featureFlags;
        expect(flags.billsLine).toBe(true);
        expect(inBillsLineCohort('2025-06-01T09:00:00Z', flags.billsLine, flags.billsLineFrom)).toBe(true);
    });
});
