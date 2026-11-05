/**
 * Money Stretch Phase A: the hero for a stretch user reads like everyone else's
 * ("Daily Safe to Spend") and says WHEN the figure runs out, or asks for the date.
 */
process.env.TZ = 'Europe/London';

import React from 'react';
import { act, fireEvent, render } from '@testing-library/react-native';
import { BalanceHeader } from '../components/BalanceHeader';
import { getAutoTranslations } from '../constants/i18n/autoStrings';
import { MONEY_STRETCH_TRANSLATIONS, MONEY_STRETCH_UI_STRINGS } from '../constants/i18n/moneyStretchStrings';
import { SUPPORTED_LANGUAGE_CODES, type LanguageCode } from '../constants/i18n/languages';
import { formatStretchEndDate } from '../lib/stretchDateFormat';
import { buildWeeklyFigure } from '../lib/weeklySafeToSpend';

jest.mock('../lib/widgetSnapshot', () => ({ refreshWidgetSnapshot: jest.fn() }));
beforeEach(() => jest.useFakeTimers());
afterEach(() => {
    act(() => { jest.runOnlyPendingTimers(); });
    jest.useRealTimers();
});

const props = { safeToSpend: 10, walletBalance: 140, currencyCode: 'GBP', currencySymbol: '£', onEditWallet: jest.fn(), isStretchMode: true };

describe('stretch hero copy', () => {
    it('is labelled Daily Safe to Spend, never Stretch / day', () => {
        const ui = render(<BalanceHeader {...props} stretchEndDate="2026-11-19" />);
        expect(ui.getByText('Daily Safe to Spend')).toBeTruthy();
        expect(ui.queryByText('Stretch / day')).toBeNull();
    });

    it('says when the figure lasts until, as a short date', () => {
        const ui = render(<BalanceHeader {...props} stretchEndDate="2026-11-19" stretchHorizonDays={14} />);
        expect(ui.getByText('Lasts until 19 Nov')).toBeTruthy();
        expect(ui.queryByText(/so the rest lasts/)).toBeNull();
    });

    it('asks when the next money comes in when there is no usable date (plain text without a handler)', () => {
        const ui = render(<BalanceHeader {...props} stretchNeedsDate stretchHorizonDays={30} />);
        expect(ui.getByText('When does your next money come in?')).toBeTruthy();
        expect(ui.queryByRole('button', { name: /next money/ })).toBeNull();
        expect(ui.queryByText(/Lasts until/)).toBeNull();
    });

    it('becomes a tappable row when a handler is given', () => {
        const onChoose = jest.fn();
        const ui = render(<BalanceHeader {...props} stretchNeedsDate onChooseStretchDate={onChoose} />);
        fireEvent.press(ui.getByTestId('stretch-choose-date'));
        expect(onChoose).toHaveBeenCalledTimes(1);
    });

    it('keeps the date line in the weekly view, which is what most stretch users see', () => {
        const weekly = buildWeeklyFigure({
            poolNow: 140, spreadDays: 14, elapsed: 0, todaySpending: 0, spentBeforeToday: 0,
            window: { daysLeft: 4, endsAtPayday: false, cycleDaysAfter: 10 },
        });
        const dated = render(<BalanceHeader {...props} weekly={weekly} stretchEndDate="2026-11-19" />);
        expect(dated.getByText('Lasts until 19 Nov')).toBeTruthy();
        const undated = render(<BalanceHeader {...props} weekly={weekly} stretchNeedsDate />);
        expect(undated.getByText('When does your next money come in?')).toBeTruthy();
    });

    it('keeps the date line on the focused Home, the default on current versions', () => {
        const dated = render(<BalanceHeader {...props} focused stretchEndDate="2026-11-19" />);
        expect(dated.getByText('Lasts until 19 Nov')).toBeTruthy();
        const undated = render(<BalanceHeader {...props} focused stretchNeedsDate onChooseStretchDate={jest.fn()} />);
        expect(undated.getByTestId('stretch-choose-date')).toBeTruthy();
    });

    it('does not show the date line for a non-stretch user', () => {
        const ui = render(<BalanceHeader {...props} isStretchMode={false} stretchEndDate="2026-11-19" />);
        expect(ui.queryByText(/Lasts until/)).toBeNull();
    });
});

describe('formatStretchEndDate', () => {
    it('is a short day and month and cannot slip a day across a clock change', () => {
        expect(formatStretchEndDate('2026-10-25')).toBe('25 Oct');
        expect(formatStretchEndDate('2026-11-03', 'en')).toBe('3 Nov');
        expect(formatStretchEndDate('2026-11-03', 'de')).toMatch(/3\.? Nov/);
    });
    it('hands back an unreadable key instead of Invalid Date', () => {
        expect(formatStretchEndDate('soon')).toBe('soon');
    });
});

describe('strings', () => {
    const NON_ENGLISH = SUPPORTED_LANGUAGE_CODES.filter(code => code !== 'en') as LanguageCode[];

    it.each(NON_ENGLISH)('%s: every source is translated, merged and keeps its tokens', (code) => {
        const merged = getAutoTranslations(code);
        for (const src of MONEY_STRETCH_UI_STRINGS) {
            const translated = MONEY_STRETCH_TRANSLATIONS[code]?.[src];
            expect({ src, translated }).toEqual({ src, translated: expect.any(String) });
            expect(merged[src]).toBe(translated);
            for (const token of src.match(/\{\w+\}/g) ?? []) expect(translated).toContain(token);
        }
    });
});
