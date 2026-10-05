/**
 * A runway hero that reads 0 must say why (audit 2026-09-29, final batch): the
 * budget hero has had a reason line since B6, the runway hero showed a bare £0.00.
 */
import { readFileSync } from 'fs';
import { join } from 'path';
import React from 'react';
import { act, render } from '@testing-library/react-native';
import { BalanceHeader } from '../components/BalanceHeader';
import { AUTO_TRANSLATIONS } from '../constants/i18n/autoStrings';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';

jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(), getCalendarsAsync: jest.fn(), getEventsAsync: jest.fn(), EntityTypes: { EVENT: 'event' },
}));
jest.mock('../lib/widgetSnapshot', () => ({ refreshWidgetSnapshot: jest.fn() }));
beforeEach(() => jest.useFakeTimers());
afterEach(() => {
    act(() => { jest.runOnlyPendingTimers(); });
    jest.useRealTimers();
});

const base = { safeToSpend: 0, walletBalance: 200, currencyCode: 'GBP', dailyBudget: 0, onEditWallet: jest.fn() };

describe('runway zero reason', () => {
    it('names the days to go, as plain text (no why-sheet for a runway)', () => {
        const ui = render(<BalanceHeader {...base} zeroState={{ kind: 'runway_spent', daysLeft: 22 }} />);
        const line = ui.getByTestId('sts-zero-reason');
        expect(line.props.children).toBe('Your runway is spent — 22 days to go');
        expect(line.props.onPress).toBeUndefined();
    });

    it('the last day says so instead of "1 days"', () => {
        const ui = render(<BalanceHeader {...base} zeroState={{ kind: 'runway_spent', daysLeft: 1 }} />);
        expect(ui.getByText('Your runway is spent — today is the last day')).toBeTruthy();
    });

    it('a positive figure shows no reason', () => {
        const ui = render(<BalanceHeader {...base} safeToSpend={12} dailyBudget={20} zeroState={{ kind: 'runway_spent', daysLeft: 22 }} />);
        expect(ui.queryByText(/Your runway is spent/)).toBeNull();
    });

    it.each(SUPPORTED_LANGUAGE_CODES.filter(c => c !== 'en'))('both sources are translated with their placeholders (%s)', code => {
        const table = AUTO_TRANSLATIONS[code] ?? {};
        const a = table['Your runway is spent — {days} days to go'];
        const b = table['Your runway is spent — today is the last day'];
        expect(a && a !== 'Your runway is spent — {days} days to go').toBeTruthy();
        expect(a).toContain('{days}');
        expect(b && b !== 'Your runway is spent — today is the last day').toBeTruthy();
    });
});

describe('wiring', () => {
    it('the dashboard hands the runway hero its zero state instead of null', () => {
        const src = readFileSync(join(__dirname, '..', 'app/(tabs)/index.tsx'), 'utf8');
        expect(src).toContain('runwayZeroState(activeRunwayState)');
        expect(src).not.toMatch(/zeroState=\{activeRunwayState \|\| runwayUnavailable \? null/);
    });
});
