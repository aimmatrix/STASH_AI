/**
 * The hero's plan / comeback line (2026-10-01): lib/heroPlanLine.ts builds the text, this
 * is where it is DRAWN. It takes the slot the "From tomorrow" note and the zero reasons
 * use and wins over both (heroZeroState is plan-unaware); envelope page only; hidden with
 * the balance and while the figure is unavailable; a line with a target ends in a chevron
 * and is pressable, a plain statement is neither; and the trend arrow compares the
 * plan-neutral figure it is handed, not the plan-aware daily number.
 */
import React from 'react';
import { Dimensions, StyleSheet } from 'react-native';
import { act, fireEvent, render } from '@testing-library/react-native';
import { BalanceHeader, type SafeToSpendPage } from '../components/BalanceHeader';
import type { HeroPlanLine } from '../lib/heroPlanLine';
import type { HeroZeroState } from '../lib/safeToSpendBreakdown';

jest.mock('../lib/widgetSnapshot', () => ({ refreshWidgetSnapshot: jest.fn() }));
beforeEach(() => jest.useFakeTimers());
afterEach(() => {
    act(() => { jest.runOnlyPendingTimers(); });
    jest.useRealTimers();
});

// lucide icons render as a bare 'LucideIcon' host element (__mocks__/lucideIconMock.js): tell
// them apart by colour — the plan line's chevron is #34D399, the trend arrow is green / red / grey.
type Rendered = ReturnType<typeof render>;
const icons = (ui: Rendered, color: string) => ui.root.findAll(
    (n: { type: unknown; props: Record<string, unknown> }) => n.type === 'LucideIcon' && n.props.color === color);
const CHEVRON = '#34D399';
const UP = '#10B981';
const DOWN = '#EF4444';
const FLAT = '#888888';

const base = { safeToSpend: 30, walletBalance: 200, currencyCode: 'GBP', dailyBudget: 30, onEditWallet: jest.fn() };
const tap = (over: Partial<HeroPlanLine> = {}): HeroPlanLine => ({
    kind: 'planned_today', text: 'Night out: £30 planned for today', target: 'plan', planId: 'p1', ...over,
});
const statement: HeroPlanLine = { kind: 'day_after_result', text: 'Night out: £26 of £30. £4 went back into your days.', target: null };

describe('hero plan line', () => {
    it('shows nothing when there is no plan line (the existing note is unchanged)', () => {
        const ui = render(<BalanceHeader {...base} planLine={null} />);
        expect(ui.queryByTestId('sts-plan-line')).toBeNull();
    });

    it('a tappable line ends in a chevron and calls onPlanLinePress with the line', () => {
        const onPress = jest.fn();
        const line = tap();
        const ui = render(<BalanceHeader {...base} planLine={line} onPlanLinePress={onPress} />);
        expect(ui.getByText('Night out: £30 planned for today')).toBeTruthy();
        expect(icons(ui, CHEVRON)).toHaveLength(1);
        fireEvent.press(ui.getByTestId('sts-plan-line'));
        expect(onPress).toHaveBeenCalledTimes(1);
        expect(onPress).toHaveBeenCalledWith(line);
    });

    it('a statement (no target) has no chevron and is not a button', () => {
        const ui = render(<BalanceHeader {...base} planLine={statement} onPlanLinePress={jest.fn()} />);
        expect(ui.getByText(statement.text)).toBeTruthy();
        expect(icons(ui, CHEVRON)).toHaveLength(0);
        expect(ui.getByTestId('sts-plan-line').props.accessibilityRole).not.toBe('button');
    });

    it('a target with nobody to call is also just a statement (never a dead button)', () => {
        const ui = render(<BalanceHeader {...base} planLine={tap()} />);
        expect(icons(ui, CHEVRON)).toHaveLength(0);
    });

    it('wins over the "From tomorrow" note on a spent-out day', () => {
        const spentOut = { ...base, safeToSpend: 0, projectedTomorrowAllowance: 8.85, payCycleDaysRemaining: 14 };
        const without = render(<BalanceHeader {...spentOut} />);
        expect(without.getByText(/From tomorrow/)).toBeTruthy();
        const withLine = render(<BalanceHeader {...spentOut} planLine={tap({ kind: 'comeback_offer', text: '£15 over today. See your comeback plan', target: 'comeback' })} onPlanLinePress={jest.fn()} />);
        expect(withLine.queryByText(/From tomorrow/)).toBeNull();
        expect(withLine.getByText('£15 over today. See your comeback plan')).toBeTruthy();
    });

    it('wins over a (plan-unaware) zero reason, and the £0 stays neutral grey', () => {
        const zeroState: HeroZeroState = { kind: 'budget_used_up', daysLeft: 12, heldByBillsAndGoals: false };
        const zero = { ...base, safeToSpend: 0, dailyBudget: 0, zeroState };
        expect(render(<BalanceHeader {...zero} />).getByText('Budget used up until payday in 12 days')).toBeTruthy();
        const line = tap({ kind: 'shortfall', text: 'Your plans are more than you have left. Tap to change them' });
        const ui = render(<BalanceHeader {...zero} planLine={line} onPlanLinePress={jest.fn()} />);
        expect(ui.queryByText(/Budget used up/)).toBeNull();
        expect(ui.getByText(line.text)).toBeTruthy();
        expect(JSON.stringify(ui.getAllByText('£0.00')[0].props.style)).toContain('#9CA3AF');
    });

    it('is hidden with the balance, while the allowance is unavailable, and on an account page', () => {
        const line = tap();
        const unavailable = render(<BalanceHeader {...base} allowanceUnavailable planLine={line} onPlanLinePress={jest.fn()} />);
        expect(unavailable.queryByTestId('sts-plan-line')).toBeNull();

        // The pager: the plan line belongs to the budget (Total) page, not to a bank account's own page.
        const total: SafeToSpendPage = { id: 'total', label: 'Your budget', amount: 30, kind: 'total', currency: 'GBP', basis: 'budget' };
        const account = (id: string, label: string): SafeToSpendPage => ({
            id, label, amount: 12, kind: 'account', currency: 'GBP', accountType: 'TRANSACTION', balanceMajor: 120, spreadDays: 10,
        });
        const pages = [total, account('a1', 'My bank'), account('a2', 'Second bank')];
        const pager = render(<BalanceHeader {...base} safeToSpendPages={pages} planLine={line} onPlanLinePress={jest.fn()} />);
        expect(pager.getByText(line.text)).toBeTruthy();
        fireEvent.press(pager.getByLabelText('Show My bank'));
        expect(pager.queryByText(line.text)).toBeNull();
        fireEvent.press(pager.getByLabelText('Show Your budget'));
        expect(pager.getByText(line.text)).toBeTruthy();
    });

    it('is hidden once the balance is hidden', async () => {
        // The eye toggle persists in AsyncStorage; start hidden.
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const AsyncStorage = require('@react-native-async-storage/async-storage');
        await AsyncStorage.setItem('balance_hidden', 'true');
        const ui = render(<BalanceHeader {...base} planLine={tap()} onPlanLinePress={jest.fn()} />);
        await act(async () => { await Promise.resolve(); await Promise.resolve(); });
        expect(ui.queryByTestId('sts-plan-line')).toBeNull();
        await AsyncStorage.setItem('balance_hidden', 'false');
    });
});

// D3 (simulator QA 2026-10-01): at the largest accessibility text size the plan line was cut mid-word
// ("comeback pla|n") with a blank line under it. A fixed 18pt lineHeight on a WRAPPING line makes iOS
// measure and paint it differently at those sizes; without it the line wraps cleanly. Ordinary sizes
// keep a fixed line height, and the line may wrap to any number of lines. Since the payday pill
// (#65, 2026-10-07) a tappable line is a pill with 12pt text on a 16pt line; a statement keeps 18pt.
describe('hero plan line at large text sizes', () => {
    const atFontScale = (fontScale: number) => jest.spyOn(Dimensions, 'get').mockImplementation(
        () => ({ width: 402, height: 874, scale: 3, fontScale }));
    const lineStyle = (ui: ReturnType<typeof render>) => StyleSheet.flatten(ui.getByText(/Night out/).props.style) as Record<string, unknown>;
    afterEach(() => { jest.restoreAllMocks(); });

    it('ordinary sizes (1x, even 1.23x): a fixed line height, 16pt in the tappable pill and 18pt for a statement', () => {
        for (const scale of [1, 1.23]) {
            const spy = atFontScale(scale);
            const pill = render(<BalanceHeader {...base} planLine={tap()} onPlanLinePress={jest.fn()} />);
            expect(lineStyle(pill).lineHeight).toBe(16);
            pill.unmount();
            const plain = render(<BalanceHeader {...base} planLine={statement} />);
            expect(lineStyle(plain).lineHeight).toBe(18);
            plain.unmount();
            spy.mockRestore();
        }
    });

    it('accessibility sizes (1.6x up to the largest): the font sets its own line height', () => {
        for (const scale of [1.6, 3.1]) {
            const spy = atFontScale(scale);
            const ui = render(<BalanceHeader {...base} planLine={tap()} onPlanLinePress={jest.fn()} />);
            expect(lineStyle(ui).lineHeight).toBeUndefined();
            ui.unmount();
            spy.mockRestore();
        }
    });

    it('the line is never truncated to one line (no numberOfLines), a tappable one and a statement alike', () => {
        const spy = atFontScale(3.1);
        const tappable = render(<BalanceHeader {...base} planLine={tap()} onPlanLinePress={jest.fn()} />);
        expect(tappable.getByText(/Night out/).props.numberOfLines).toBeUndefined();
        const plain = render(<BalanceHeader {...base} planLine={statement} onPlanLinePress={jest.fn()} />);
        expect(plain.getByText(/Night out/).props.numberOfLines).toBeUndefined();
        spy.mockRestore();
    });
});

describe('hero trend arrow with plans', () => {
    // dailyBudget is the plan-aware figure (£80 on the planned night); trendAllowance the
    // plan-neutral one; yesterday's is plan-neutral too.
    it('compares the plan-neutral figure when it is handed one (flat), not the planned £80 (up)', () => {
        const planned = { ...base, safeToSpend: 80, dailyBudget: 80, yesterdayAllowance: 27.8 };
        expect(icons(render(<BalanceHeader {...planned} />), UP)).toHaveLength(1);
        const neutral = render(<BalanceHeader {...planned} trendAllowance={27.8} />);
        expect(icons(neutral, UP)).toHaveLength(0);
        expect(icons(neutral, DOWN)).toHaveLength(0);
        expect(icons(neutral, FLAT)).toHaveLength(1);
    });

    it('a real drop still shows down', () => {
        const ui = render(<BalanceHeader {...base} trendAllowance={25} yesterdayAllowance={30} />);
        expect(icons(ui, DOWN)).toHaveLength(1);
    });
});
