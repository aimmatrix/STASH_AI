/**
 * The "Make your money last" sheet and the quiet Home row: copy, the shortfall and
 * kept-aside variants, honest adjustment wording, the buttons, offline, spoken labels,
 * and Arabic (the strings are translated and the figures stay readable).
 */
process.env.TZ = 'Europe/London';

import React from 'react';
import { AccessibilityInfo, Linking, ScrollView, StyleSheet } from 'react-native';
import { act, fireEvent, render, within } from '@testing-library/react-native';
import { MakeItLastSheet, MONEYHELPER_URL } from '../components/moneyStretch/MakeItLastSheet';
import { MoneyStretchRow, moneyStretchRowText } from '../components/moneyStretch/MoneyStretchRow';
import { getAutoTranslations } from '../constants/i18n/autoStrings';
import { setActiveTranslationLanguage } from '../lib/i18n/translationStore';
import { stripIsolates } from '../lib/currencyBidi';
import type { OfferSheetModel, PlanSheetModel, ShortfallSheetModel } from '../lib/moneyStretch';

jest.mock('expo-constants', () => ({ __esModule: true, default: { expoConfig: { extra: { featureFlags: {} } } } }));
jest.mock('../lib/analytics', () => ({ Analytics: new Proxy({}, { get: () => jest.fn() }), track: jest.fn() }));
jest.mock('react-native-safe-area-context', () => ({
    ...jest.requireActual('react-native-safe-area-context'),
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
let mockFontScale = 1;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
    __esModule: true,
    default: () => ({ width: 390, height: 844, scale: 3, fontScale: mockFontScale }),
}));
beforeEach(() => { mockFontScale = 1; jest.useFakeTimers(); });
afterEach(() => {
    act(() => { jest.runOnlyPendingTimers(); });
    jest.useRealTimers();
    act(() => { setActiveTranslationLanguage('en'); });
});

const lastCoveredDay = new Date(2026, 10, 18);
const planModel: PlanSheetModel = {
    kind: 'plan', goalHold: 0,
    moneyArrives: '2026-11-19',
    available: 240, bills: 60, keptAside: 40, spendable: 140, perDay: 10, perDayMinor: 1000, days: 14,
    lastCoveredDay, lastCoveredDayKey: '2026-11-18', confidence: 'high',
    pace: { perDay: 14, coveredDays: 10 },
    adjustment: { category: 'Food', group: 'eating_out', typicalAmount: 14, perWeek: 1, covers: 'partial', coveredAmount: 14 },
};
const shortfallModel: ShortfallSheetModel = {
    kind: 'shortfall',
    moneyArrives: '2026-11-19',
    available: 30, bills: 60, keptAside: 0, days: 14,
    lastCoveredDay, lastCoveredDayKey: '2026-11-18', confidence: 'high',
    gap: 30, keptAsideCausesGap: false,
};

const handlers = () => ({ onAccept: jest.fn(), onNotNow: jest.fn(), onReviewBills: jest.fn(), onReviewKeptAside: jest.fn() });

function sheet(model: OfferSheetModel, over: Partial<React.ComponentProps<typeof MakeItLastSheet>> = {}) {
    const h = handlers();
    const ui = render(
        <MakeItLastSheet model={model} currencyCode="GBP" isOnline accepting={false} notice={null} {...h} {...over} />,
    );
    return { ui, ...h };
}
const text = (ui: ReturnType<typeof render>, id: string) => stripIsolates(String(ui.getByTestId(id).props.children));

describe('after Start', () => {
    it('plan_on: says the plan is on and leaves one button', () => {
        const { ui, onNotNow } = sheet(planModel, { outcome: 'plan_on' });
        expect(text(ui, 'make-it-last-result-title')).toBe('Your plan is on');
        expect(text(ui, 'make-it-last-result-body')).toBe('£10.00 a day until your money comes in on 19 November.');
        expect(ui.queryByTestId('make-it-last-primary')).toBeNull();
        expect(ui.queryByTestId('make-it-last-not-now')).toBeNull();
        fireEvent.press(ui.getByTestId('make-it-last-got-it'));
        expect(onNotNow).toHaveBeenCalledTimes(1);
    });

    it('on_track: says no plan is needed', () => {
        const { ui } = sheet(planModel, { outcome: 'on_track' });
        expect(text(ui, 'make-it-last-result-title')).toBe('You’re on track');
        expect(text(ui, 'make-it-last-result-body')).toBe('Your money should last until it comes in, so you don’t need a plan.');
    });
});

describe('dates', () => {
    it('titles the plan with the date Home will show', () => {
        const { ui } = sheet(planModel, { planDate: '2026-11-18' });
        expect(text(ui, 'make-it-last-title')).toBe('Make your money last to 18 November');
    });

    it('a shortfall always names the day the money lands', () => {
        const { ui } = sheet(shortfallModel, { planDate: '2026-11-18' });
        expect(text(ui, 'make-it-last-title')).toBe('Your money won’t cover your bills before 19 November');
    });

    it('a changed shortfall does not tell the user to start', () => {
        const { ui } = sheet(shortfallModel, { notice: 'changed' });
        expect(text(ui, 'make-it-last-notice')).toBe('Your numbers changed.');
    });
});

describe('plan variant: £240 / £60 / £40 is £10 a day for 14 days', () => {
    it('prints the title, the daily figure, the spendable total and the three numbers behind it', () => {
        const { ui } = sheet(planModel);
        expect(text(ui, 'make-it-last-title')).toBe('Make your money last to 19 November');
        expect(text(ui, 'make-it-last-hero')).toBe('£10.00 a day for 14 days');
        expect(text(ui, 'make-it-last-sub')).toBe('£140.00 for everyday spending');
        expect(ui.getByLabelText('Available, £240.00')).toBeTruthy();
        expect(ui.getByLabelText('Bills, £60.00')).toBeTruthy();
        expect(ui.getByLabelText('Kept aside, £40.00')).toBeTruthy();
        expect(text(ui, 'make-it-last-pace')).toBe('At your recent £14.00/day pace, that covers about 10 days.');
    });

    it('one filled button says what it does, and Not now is a quiet link', () => {
        const { ui, onAccept, onNotNow } = sheet(planModel);
        expect(text(ui, 'make-it-last-primary-label')).toBe('Start my £10.00-a-day plan');
        expect(ui.getByLabelText('Start my £10.00-a-day plan')).toBeTruthy();
        fireEvent.press(ui.getByTestId('make-it-last-primary'));
        expect(onAccept).toHaveBeenCalledTimes(1);
        fireEvent.press(ui.getByTestId('make-it-last-not-now'));
        expect(onNotNow).toHaveBeenCalledTimes(1);
        // Never "Done", and no second filled action.
        expect(ui.queryByText('Done')).toBeNull();
    });

    it('omits a zero part of the arithmetic', () => {
        const { ui } = sheet({ ...planModel, bills: 0, keptAside: 0, spendable: 240, perDay: 17.14, perDayMinor: 1714 });
        expect(ui.queryByTestId('make-it-last-row-bills')).toBeNull();
        expect(ui.queryByTestId('make-it-last-row-kept')).toBeNull();
        expect(ui.getByTestId('make-it-last-row-available')).toBeTruthy();
    });

    it('only says the pace line when the pace is known', () => {
        const { ui } = sheet({ ...planModel, pace: null, adjustment: null, confidence: 'medium' });
        expect(ui.queryByTestId('make-it-last-pace')).toBeNull();
        expect(ui.queryByTestId('make-it-last-adjustment')).toBeNull();
    });

    it('says "would not cover a full day" instead of "about 0 days"', () => {
        const { ui } = sheet({ ...planModel, pace: { perDay: 200, coveredDays: 0 } });
        expect(text(ui, 'make-it-last-pace')).toBe('At your recent £200.00/day pace, that would not cover a full day.');
    });

    it('a partial adjustment never claims to cover everything', () => {
        const { ui } = sheet(planModel);
        const line = text(ui, 'make-it-last-adjustment');
        expect(line).toBe('One fewer £14.00 meal out a week would close £14.00 of the weekly gap.');
        expect(line).not.toMatch(/close the gap/);
    });

    it('a full adjustment may say it closes the gap', () => {
        const { ui } = sheet({ ...planModel, adjustment: { category: 'Entertainment', group: 'entertainment', typicalAmount: 20, perWeek: 2, covers: 'full', coveredAmount: 12 } });
        expect(text(ui, 'make-it-last-adjustment')).toBe('One fewer £20.00 outing a week would close the gap.');
    });

    it('a one-day period reads "for 1 day", not "a day for 1 days"', () => {
        const { ui } = sheet({ ...planModel, days: 1, perDay: 140, perDayMinor: 14000, pace: null, adjustment: null });
        expect(text(ui, 'make-it-last-hero')).toBe('£140.00 for 1 day');
    });
});

describe('plan variant: notices, offline and the accepting state', () => {
    it('offline: the button is disabled with a one-line reason', () => {
        const { ui, onAccept } = sheet(planModel, { isOnline: false });
        expect(ui.getByText('You’re offline. Connect to the internet to start your plan.')).toBeTruthy();
        fireEvent.press(ui.getByTestId('make-it-last-primary'));
        expect(onAccept).not.toHaveBeenCalled();
    });

    it('changed numbers are announced and the new figure is on the button', () => {
        const { ui } = sheet({ ...planModel, perDay: 9, perDayMinor: 900 }, { notice: 'changed' });
        expect(ui.getByText('Your numbers changed. Check them, then start.')).toBeTruthy();
        expect(text(ui, 'make-it-last-primary-label')).toBe('Start my £9.00-a-day plan');
    });

    it('a failed start keeps the sheet and offers one retry', () => {
        const { ui, onAccept } = sheet(planModel, { notice: 'failed' });
        expect(ui.getByText('Couldn’t start your plan. Nothing was changed.')).toBeTruthy();
        fireEvent.press(ui.getByText('Try again'));
        expect(onAccept).toHaveBeenCalledTimes(1);
    });

    it('while starting, the primary is disabled but Not now stays usable (a hung re-read must not trap the sheet)', () => {
        const { ui, onAccept, onNotNow } = sheet(planModel, { accepting: true });
        fireEvent.press(ui.getByTestId('make-it-last-primary'));
        expect(onAccept).not.toHaveBeenCalled();
        fireEvent.press(ui.getByTestId('make-it-last-not-now'));
        expect(onNotNow).toHaveBeenCalledTimes(1);
    });
});

describe('shortfall variant', () => {
    it('names the gap, shows no daily figure and no plan button', () => {
        const { ui } = sheet(shortfallModel);
        expect(text(ui, 'make-it-last-title')).toBe('Your money won’t cover your bills before 19 November');
        expect(text(ui, 'make-it-last-hero')).toBe('£30.00 short');
        expect(ui.queryByText(/a-day plan/)).toBeNull();
        expect(ui.queryByText(/a day for/)).toBeNull();
        expect(ui.queryByTestId('make-it-last-pace')).toBeNull();
    });

    it('the primary action reviews the bills', () => {
        const { ui, onReviewBills, onReviewKeptAside } = sheet(shortfallModel);
        fireEvent.press(ui.getByText('Review bills'));
        expect(onReviewBills).toHaveBeenCalledTimes(1);
        expect(onReviewKeptAside).not.toHaveBeenCalled();
    });

    it('when kept-aside money causes the gap, it says so and the action reviews the kept-aside money', () => {
        const { ui, onReviewBills, onReviewKeptAside } = sheet({ ...shortfallModel, gap: 20, available: 120, bills: 60, keptAside: 80, keptAsideCausesGap: true });
        expect(text(ui, 'make-it-last-kept-aside-cause')).toBe('The £20.00 gap comes from the money you kept aside.');
        fireEvent.press(ui.getByText('Review kept-aside money'));
        expect(onReviewKeptAside).toHaveBeenCalledTimes(1);
        expect(onReviewBills).not.toHaveBeenCalled();
    });

    it('GBP users get a quiet MoneyHelper link; other currencies do not', () => {
        const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true as never);
        const gbp = sheet(shortfallModel);
        fireEvent.press(gbp.ui.getByTestId('make-it-last-help'));
        expect(open).toHaveBeenCalledWith(MONEYHELPER_URL);
        expect(MONEYHELPER_URL).toBe('https://www.moneyhelper.org.uk/en/everyday-money/budgeting/budget-planner');
        gbp.ui.unmount();
        const usd = sheet(shortfallModel, { currencyCode: 'USD' });
        expect(usd.ui.queryByTestId('make-it-last-help')).toBeNull();
        open.mockRestore();
    });

    it('the plan variant has no support link', () => {
        const { ui } = sheet(planModel);
        expect(ui.queryByTestId('make-it-last-help')).toBeNull();
    });
});

describe('dismissal and accessibility', () => {
    it('the backdrop and the title behave as Not now / a header', () => {
        const { ui, onNotNow } = sheet(planModel);
        fireEvent.press(ui.getByTestId('make-it-last-backdrop'));
        expect(onNotNow).toHaveBeenCalledTimes(1);
        expect(ui.getByTestId('make-it-last-title').props.accessibilityRole).toBe('header');
    });

    it('speaks currency plainly (no bidi marks) while showing it isolated', () => {
        const { ui } = sheet(planModel);
        const hero = ui.getByTestId('make-it-last-hero');
        expect(hero.props.accessibilityLabel).toBe('£10.00 a day for 14 days');
        expect(String(hero.props.children)).not.toBe(hero.props.accessibilityLabel); // the shown text carries isolates
    });
});

describe('Arabic', () => {
    it('translates the sheet and keeps amounts as isolated, ordered figures', () => {
        act(() => { setActiveTranslationLanguage('ar'); });
        const { ui } = sheet(planModel);
        const ar = getAutoTranslations('ar');
        expect(text(ui, 'make-it-last-title')).toContain('19');
        expect(text(ui, 'make-it-last-hero')).toBe(ar['{perDay} a day for {days} days'].replace('{perDay}', '£10.00').replace('{days}', '14'));
        expect(ui.getByText(ar['Not now'])).toBeTruthy();
        // The shown hero wraps the amount in a left-to-right isolate so the digits cannot reorder.
        expect(String(ui.getByTestId('make-it-last-hero').props.children)).toContain('⁦£10.00⁩');
    });
});

describe('MoneyStretchRow variants', () => {
    const cases: [string, Parameters<typeof moneyStretchRowText>[0], string][] = [
        ['budget pace', { kind: 'budget', category: 'Food', amount: 10 }, '£10.00 left in Food for this week'],
        ['over', { kind: 'over', category: 'Shopping', amount: 12.5 }, 'Shopping is £12.50 over this week'],
        ['plan', { kind: 'plan' }, 'Plan to your next money date'],
        ['shortfall', { kind: 'shortfall', amount: 30, moneyArrives: '2026-11-19' }, '£30.00 short for bills before 19 November'],
    ];

    it.each(cases)('%s reads as one line', (_name, row, expected) => {
        expect(stripIsolates(moneyStretchRowText(row, 'GBP', 'shown'))).toBe(expected);
        const onPress = jest.fn();
        const ui = render(<MoneyStretchRow row={row} currencyCode="GBP" onPress={onPress} />);
        expect(ui.getByLabelText(expected)).toBeTruthy();
        fireEvent.press(ui.getByTestId('money-stretch-row'));
        expect(onPress).toHaveBeenCalledTimes(1);
        expect(ui.getByTestId('money-stretch-row').props.accessibilityRole).toBe('button');
    });

    it('is a neutral strip, not a filled button', () => {
        const ui = render(<MoneyStretchRow row={{ kind: 'plan' }} currencyCode="GBP" onPress={jest.fn()} />);
        const flat = JSON.stringify(ui.getByTestId('money-stretch-row').props.style);
        expect(flat).not.toContain('#10b981');
        expect(flat).not.toContain('#10B981');
    });
});

describe('accessibility text sizes', () => {
    it('keeps the footer pinned at ordinary sizes', () => {
        const { ui } = sheet(planModel);
        expect(within(ui.UNSAFE_getByType(ScrollView)).queryByTestId('make-it-last-primary')).toBeNull();
        expect(ui.getByTestId('make-it-last-primary')).toBeTruthy();
    });

    it('scrolls the footer with the figures so they are not squeezed out of view', () => {
        mockFontScale = 3.5;
        const { ui } = sheet(planModel);
        const scroll = within(ui.UNSAFE_getByType(ScrollView));
        expect(scroll.getByTestId('make-it-last-hero')).toBeTruthy();
        expect(scroll.getByTestId('make-it-last-primary')).toBeTruthy();
        expect(scroll.getByTestId('make-it-last-not-now')).toBeTruthy();
    });

    it('scrolls Got it with the message too, so the button never covers it', () => {
        const pinned = sheet(planModel, { outcome: 'plan_on' }).ui;
        expect(within(pinned.UNSAFE_getByType(ScrollView)).queryByTestId('make-it-last-got-it')).toBeNull();
        expect(pinned.getByTestId('make-it-last-got-it')).toBeTruthy();
        mockFontScale = 3.5;
        const scroll = within(sheet(planModel, { outcome: 'plan_on' }).ui.UNSAFE_getByType(ScrollView));
        expect(scroll.getByTestId('make-it-last-result-body')).toBeTruthy();
        expect(scroll.getByTestId('make-it-last-got-it')).toBeTruthy();
    });

    it('moves screen-reader focus onto the result title when Start settles', () => {
        const focus = jest.spyOn(AccessibilityInfo, 'setAccessibilityFocus').mockImplementation(() => {});
        const node = jest.spyOn(jest.requireActual('react-native'), 'findNodeHandle').mockReturnValue(42);
        const props = { model: planModel, currencyCode: 'GBP', isOnline: true, accepting: false, notice: null, ...handlers() };
        const ui = render(<MakeItLastSheet {...props} />);
        act(() => { jest.advanceTimersByTime(200); });
        const before = focus.mock.calls.length;
        ui.rerender(<MakeItLastSheet {...props} outcome="plan_on" />);
        act(() => { jest.advanceTimersByTime(200); });
        expect(focus.mock.calls.length).toBe(before + 1);
        focus.mockRestore();
        node.mockRestore();
    });

    it('lets a row wrap so a label never breaks mid-word', () => {
        const flat = (ui: ReturnType<typeof render>) => StyleSheet.flatten(ui.getByTestId('make-it-last-row-available').props.style);
        expect(flat(sheet(planModel).ui).flexWrap).toBeUndefined();
        mockFontScale = 3.5;
        expect(flat(sheet(planModel).ui).flexWrap).toBe('wrap');
    });

    it('opens the result at the top, not at the offer\'s scroll position', () => {
        const props = { model: planModel, currencyCode: 'GBP', isOnline: true, accepting: false, notice: null, ...handlers() };
        const ui = render(<MakeItLastSheet {...props} />);
        const offerScroll = ui.UNSAFE_getByType(ScrollView).instance;
        ui.rerender(<MakeItLastSheet {...props} outcome="plan_on" />);
        expect(ui.UNSAFE_getByType(ScrollView).instance).not.toBe(offerScroll);
    });
});
