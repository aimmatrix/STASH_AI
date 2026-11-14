import fs from 'fs';
import path from 'path';
import React from 'react';
import * as ReactNative from 'react-native';
import { RollingMoney } from '../components/RollingMoney';
import { fireEvent, render } from '@testing-library/react-native';
import { BalanceHeader } from '../components/BalanceHeader';
import { planPagerPages, resolveHeroFigure, type HeroFigurePlan } from '../lib/heroFigure';
import { widgetHeroOverrideFor } from '../lib/widgetSnapshot';

jest.mock('../lib/loggingStreak', () => ({ getLoggingStreak: jest.fn(async () => 0) }));

const HOME = fs.readFileSync(path.join(__dirname, '../app/(tabs)/index.tsx'), 'utf8');
const cashData = { monthlyBudget: 0, safeToSpend: 5.21, dailyAllowance: 6, safeToSpendDisplayTotal: 5.21 };
const plan: HeroFigurePlan = { status: 'ready', daily: 27.85, kind: 'estimate', shortBy: 0, shortfallCause: null, endDate: '2026-10-30' };
const props = { walletBalance: 980, currencyCode: 'GBP', onEditWallet: jest.fn() };
/** Amounts embedded in prose carry LRI/PDI bidi isolates. */
const iso = (text: string) => text.replace(/(-?£[\d,]+(?:\.\d+)?)/g, '\u2066$1\u2069');

function circle(p: HeroFigurePlan, extra: { beforeBills?: boolean } = {}) {
    const figure = resolveHeroFigure({ runway: null, data: cashData, plan: p });
    const ui = render(<BalanceHeader {...props} safeToSpend={figure.safeToSpend}
        dailyBudget={figure.dailyAllowance} allowanceUnavailable={figure.source === 'unavailable'}
        zeroState={figure.zeroState} beforeBills={extra.beforeBills} />);
    return { figure, ui };
}

describe('the weekly plan uses the permanent Home circle', () => {
    it('puts the Pro ask after the existing banners and above the circle, and the quiet row below', () => {
        expect(HOME.indexOf('<PlanHomeSection')).toBeGreaterThan(HOME.indexOf('<RemindersOffBanner'));
        // The hero (BalanceHeader) is built once as heroBlock and placed in the scroll on a phone; the Pro ask comes before that spot.
        expect(HOME.indexOf('<PlanHomeSection')).toBeLessThan(HOME.indexOf('{wideHome ? null : heroBlock}'));
        expect(HOME.indexOf('<PlanHomeRow')).toBeGreaterThan(HOME.indexOf('<BalanceHeader'));
        expect(HOME).not.toContain('PlanWeekCard');
        expect(HOME).not.toContain('planHomeReady');
        expect(HOME).toContain('const plan = usePlanWeek(user?.id, planRefreshToken)');
        // The token moves with the income mode as well as the dashboard data, and is memoised
        // (the hook reloads on any new token, so an inline object would reload every render).
        expect(HOME).toContain('const planRefreshToken = useMemo(() => ({ data, incomeMode }), [data, incomeMode]);');
        expect(HOME.indexOf('const { incomeMode } = useIncomeMode()')).toBeLessThan(HOME.indexOf('const planRefreshToken'));
        expect(HOME).toContain('widgetHeroOverrideFor(heroFigure)');
        expect(HOME).toContain('void plan.refresh()');
        expect(HOME).toMatch(/<\/ScrollView>\s*<PlanHomeDateSheet/);
        expect(HOME).toContain('planDateSheetVisible: planDateOpenRef.current');
        expect(HOME).toContain('beforeBills={!!planFigure && plan.status === \'ready\' && plan.beforeBills}');
    });

    it('renders the circle and its exact server-derived daily number instead of the cash-engine number', () => {
        const { figure, ui } = circle(plan);
        expect(figure).toMatchObject({ source: 'plan', safeToSpend: plan.daily, dailyAllowance: plan.daily });
        expect(ui.getByText('£27.85')).toBeTruthy();
        expect(ui.getByText('Daily Safe to Spend')).toBeTruthy();
        expect(ui.getByText(iso('of £27.85/day'), { hidden: true })).toBeTruthy();
        expect(ui.queryByText('Your plan, at a glance.')).toBeNull();
        expect(ui.queryByText('Before rent and bills', { hidden: true })).toBeNull();
    });

    it('qualifies the circle when bills were skipped', () => {
        const { ui } = circle(plan, { beforeBills: true });
        expect(ui.getByText('£27.85')).toBeTruthy();
        expect(ui.getByText('Before rent and bills', { hidden: true })).toBeTruthy();
        expect(ui.queryByText(iso('of £27.85/day'), { hidden: true })).toBeNull();
    });

    it('names a plan shortfall as the period gap, not a bills-vs-cash miss', () => {
        const { figure, ui } = circle({ ...plan, daily: null, kind: 'shortfall', shortBy: 82.4, shortfallCause: 'bills' });
        expect(figure).toMatchObject({ source: 'plan', safeToSpend: 0, zeroState: { kind: 'plan_shortfall', shortBy: 82.4, until: '2026-10-30' } });
        expect(ui.getByText('£0.00')).toBeTruthy();
        expect(ui.getByText(iso('Short by £82.40 until 30 October.'))).toBeTruthy();
        expect(ui.queryByText(/short of upcoming bills/)).toBeNull();
    });

    it('keeps an expired plan circle at zero without inventing a budget reason or a retry error', () => {
        const { figure, ui } = circle({ ...plan, status: 'expired', daily: null });
        expect(figure).toMatchObject({ source: 'plan', safeToSpend: 0, zeroState: null });
        expect(ui.getByText('£0.00')).toBeTruthy();
        expect(ui.queryByText('Pull down to retry')).toBeNull();
        expect(ui.queryByText('Set a budget')).toBeNull();
    });

    it.each(['error', 'loading'] as const)('%s uses the existing unavailable circle', status => {
        const { figure, ui } = circle({ ...plan, status, daily: null });
        expect(figure.source).toBe('unavailable');
        expect(ui.getByText('Allowance unavailable')).toBeTruthy();
        expect(ui.getByText('Pull down to retry')).toBeTruthy();
        expect(widgetHeroOverrideFor(figure)).toEqual({ unavailable: true });
    });

    it('preserves a real budget, including a budget spent to zero, ahead of any plan state', () => {
        for (const status of ['ready', 'expired', 'error', 'loading'] as const) {
            const data = { ...cashData, monthlyBudget: 500, safeToSpend: 0, dailyAllowance: 12 };
            expect(resolveHeroFigure({ runway: null, data, plan: { ...plan, status } }))
                .toEqual(resolveHeroFigure({ runway: null, data }));
        }
    });

    // vNext's budget step splits the plan itself, so the budget it writes must not replace the reveal's number.
    it('keeps a vNext plan as the hero when its sign-up budget is set', () => {
        const data = { ...cashData, monthlyBudget: 500, safeToSpend: 0, dailyAllowance: 12 };
        expect(resolveHeroFigure({ runway: null, data, plan: { ...plan, flow: 'vnext' } }))
            .toEqual(resolveHeroFigure({ runway: null, data: cashData, plan }));
        expect(resolveHeroFigure({ runway: { todaySafeToSpend: 4, dailyAllowance: 8, tomorrowAllowance: 9 }, data, plan: { ...plan, flow: 'vnext' } }).source).toBe('runway');
    });

    it('an active runway wins over both a budget and a plan', () => {
        const runway = { todaySafeToSpend: 4, dailyAllowance: 8, tomorrowAllowance: 9 };
        expect(resolveHeroFigure({ runway, data: cashData, plan })).toMatchObject({ source: 'runway', safeToSpend: 4 });
    });

    it('a non-plan account retains its exact figure and widget path', () => {
        expect(resolveHeroFigure({ runway: null, data: cashData, plan: { ...plan, status: 'none' } }))
            .toEqual(resolveHeroFigure({ runway: null, data: cashData }));
        expect(widgetHeroOverrideFor(resolveHeroFigure({ runway: null, data: cashData }))).toBeNull();
    });

    it.each(['error', 'loading'] as const)('an unconfirmed %s plan lookup cannot change a non-plan figure', status => {
        expect(resolveHeroFigure({ runway: null, data: cashData, plan: { ...plan, status, isPlanAccount: false } }))
            .toEqual(resolveHeroFigure({ runway: null, data: cashData }));
    });

    it('never substitutes a plan for a stale or failed runway read', () => {
        expect(resolveHeroFigure({ runway: null, data: cashData, plan, stale: true }).source).toBe('unavailable');
        expect(resolveHeroFigure({ runway: null, data: cashData, plan, runwayUnavailable: true }).source).toBe('unavailable');
    });

    it.each([null, NaN, -1, Infinity])('withholds an invalid daily figure (%s)', daily => {
        expect(resolveHeroFigure({ runway: null, data: cashData, plan: { ...plan, daily } }).source).toBe('unavailable');
    });
});


test('the circle gives scaled money text enough vertical space at accessibility sizes', () => {
    // Text inside the ring stops growing at CHROME_FONT_SCALE (components/fontScaleCap.tsx), so the
    // figure's row is sized for that, not for the raw system scale: 40 x 1.2, not 40 x 2 (at the
    // largest size a 40 x 3.1 row pushed the figure out through the bottom of the ring).
    const window = jest.spyOn(ReactNative, 'useWindowDimensions').mockReturnValue({ width: 375, height: 667, scale: 2, fontScale: 2 });
    try {
        const { ui } = circle(plan);
        expect(ui.UNSAFE_getByType(RollingMoney).props.lineHeight).toBe(48);
    } finally { window.mockRestore(); }
});

test('at the default text size the figure keeps its 40pt row', () => {
    // useWindowDimensions reads Dimensions; the jest environment's own window reports fontScale 2.
    const real = ReactNative.Dimensions.get;
    const window = jest.spyOn(ReactNative.Dimensions, 'get').mockImplementation((dim) => (
        dim === 'window' ? { width: 375, height: 667, scale: 2, fontScale: 1 } : real(dim)));
    try {
        const { ui } = circle(plan);
        expect(ui.UNSAFE_getByType(RollingMoney).props.lineHeight).toBe(40);
    } finally { window.mockRestore(); }
});


describe('the pager under a plan figure', () => {
    type Page = { id: string; kind: 'total' | 'account'; label: string; amount: number; currency: string; accountType?: 'TRANSACTION' | 'SAVINGS'; basis?: 'budget' | 'cash'; spreadDays?: number };
    const total: Page = { id: 'total', kind: 'total', label: 'Total', amount: 5.21, currency: 'GBP' };
    const main: Page = { id: 'main-account', kind: 'account', label: 'Main account', amount: 14, currency: 'GBP', accountType: 'TRANSACTION' };
    const bank: Page = { id: 'bank-1', kind: 'account', label: 'Monzo', amount: 31.5, currency: 'GBP', accountType: 'TRANSACTION' };
    const savings: Page = { id: 'sav-1', kind: 'account', label: 'Savings', amount: 900, currency: 'GBP', accountType: 'SAVINGS' };
    const planFigure = resolveHeroFigure({ runway: null, data: cashData, plan });
    const budgetFigure = resolveHeroFigure({ runway: null, data: cashData });

    it('a lone linked account has no total page, so the plan figure is NOT replaced: no pager at all', () => {
        // useDashboardData builds [account] alone for one linked current account + a zero wallet.
        expect(planFigure.source).toBe('plan');
        expect(planPagerPages([bank], planFigure)).toBeUndefined();
        expect(planPagerPages(undefined, planFigure)).toBeUndefined();
        expect(planPagerPages([], planFigure)).toBeUndefined();
    });

    it('a stale [total, lone current account] payload cannot reach the header either', () => {
        // BalanceHeader drops the total next to a lone current account (cache from before that rule).
        expect(planPagerPages([total, bank], planFigure)).toBeUndefined();
    });

    it('with a total page only the total takes the plan amount; account pages are untouched', () => {
        const pages = [total, main, bank];
        const out = planPagerPages(pages, planFigure)!;
        expect(out).toHaveLength(3);
        expect(out[0]).toEqual({ ...total, amount: plan.daily });
        expect(out[1]).toBe(main);
        expect(out[2]).toBe(bank);
        expect(total.amount).toBe(5.21); // the input is not mutated
        // A savings page beside the total keeps its total page too.
        expect(planPagerPages([total, savings], planFigure)![0].amount).toBe(plan.daily);
    });

    // The total page's basis / spreadDays describe the CASH ENGINE's calculation. Under a plan
    // figure they would print "Cash after bills ÷ N days" beneath the plan's own number.
    describe('the cash-engine explanation does not follow the amount onto a plan total', () => {
        const cashTotal: Page = { ...total, label: 'All accounts', basis: 'cash', spreadDays: 30 };
        const footnote = /Cash after bills|÷ 30 days/;

        it('swaps the amount and drops basis and spreadDays; account pages keep their references', () => {
            const pages = [cashTotal, main, bank];
            const snapshot = JSON.parse(JSON.stringify(pages));
            const out = planPagerPages(pages, planFigure)!;
            expect(out).toHaveLength(3);
            expect(out[0].amount).toBe(plan.daily);
            expect(out[0]).toEqual({ id: 'total', kind: 'total', label: 'All accounts', amount: plan.daily, currency: 'GBP' });
            expect('basis' in out[0]).toBe(false);
            expect('spreadDays' in out[0]).toBe(false);
            expect(out[1]).toBe(main);
            expect(out[2]).toBe(bank);
            expect(pages).toEqual(snapshot); // the input is not mutated (the cash total keeps its own explanation)
            expect(pages[0]).toBe(cashTotal);
            expect(cashTotal).toMatchObject({ amount: 5.21, basis: 'cash', spreadDays: 30 });
        });

        it('a budget-basis total loses its explanation too', () => {
            const out = planPagerPages([{ ...total, basis: 'budget', spreadDays: 12 }, main, bank], planFigure)!;
            expect('basis' in out[0]).toBe(false);
            expect('spreadDays' in out[0]).toBe(false);
        });

        it('the header shows the plan amount with no "Cash after bills ÷ 30 days" caption, which the raw pages do show', () => {
            const planUi = render(<BalanceHeader {...props} safeToSpend={planFigure.safeToSpend}
                dailyBudget={planFigure.dailyAllowance} safeToSpendPages={planPagerPages([cashTotal, main, bank], planFigure)}
                zeroState={planFigure.zeroState} />);
            expect(planUi.getByText('£27.85')).toBeTruthy();
            expect(planUi.queryByText('£5.21')).toBeNull();
            expect(planUi.queryByText(footnote)).toBeNull();

            // Same pager, raw pages: the caption is there, so it was the defect and not a missing render.
            const rawUi = render(<BalanceHeader {...props} safeToSpend={cashData.safeToSpend}
                dailyBudget={cashData.dailyAllowance} safeToSpendPages={[cashTotal, main, bank]} />);
            expect(rawUi.getByText('Cash after bills ÷ 30 days')).toBeTruthy();
            expect(rawUi.getByText('£5.21')).toBeTruthy();
        });
    });

    it('a shortfall plan puts 0 on the total page', () => {
        const shortfall = resolveHeroFigure({ runway: null, data: cashData, plan: { ...plan, daily: null, kind: 'shortfall', shortBy: 40 } });
        expect(planPagerPages([total, main, bank], shortfall)![0].amount).toBe(0);
    });

    it.each([
        ['budget', budgetFigure],
        ['runway', resolveHeroFigure({ runway: { todaySafeToSpend: 4, dailyAllowance: 8, tomorrowAllowance: 9 }, data: cashData, plan })],
        ['unavailable', resolveHeroFigure({ runway: null, data: cashData, plan, stale: true })],
    ])('a %s figure gets the pages back untouched, same reference', (_name, figure) => {
        for (const pages of [[bank], [total, main, bank], undefined]) {
            expect(planPagerPages(pages, figure)).toBe(pages);
        }
    });

    it('Home hands the pager through the helper and keeps the runway / unavailable branches', () => {
        expect(HOME).toMatch(/activeRunwayState \|\| allowanceUnavailable\s*\? undefined\s*: planPagerPages\(data\?\.safeToSpendPages,/);
    });

    it('the header shows the plan number for a lone linked account, not the account balance figure', () => {
        const pagesForHeader = planPagerPages([bank], planFigure);
        const ui = render(<BalanceHeader {...props} safeToSpend={planFigure.safeToSpend}
            dailyBudget={planFigure.dailyAllowance} safeToSpendPages={pagesForHeader} zeroState={planFigure.zeroState} />);
        expect(ui.getByText('£27.85')).toBeTruthy();
        expect(ui.queryByText('£31.50')).toBeNull();
        // The raw pages would have rendered the account's own figure instead (the defect).
        const raw = render(<BalanceHeader {...props} safeToSpend={planFigure.safeToSpend}
            dailyBudget={planFigure.dailyAllowance} safeToSpendPages={[bank]} zeroState={planFigure.zeroState} />);
        expect(raw.queryByText('£27.85')).toBeNull();
        expect(raw.getByText('£31.50')).toBeTruthy();
    });
});

test('a protected-money-only shortfall uses the existing neutral balance-update reason and action', () => {
    props.onEditWallet.mockClear();
    const { figure, ui } = circle({ ...plan, daily: null, kind: 'shortfall', shortBy: 82.4, shortfallCause: 'protected_money' });
    expect(figure).toMatchObject({ source: 'plan', safeToSpend: 0, zeroState: { kind: 'no_cash' } });
    expect(ui.getByText('£0.00')).toBeTruthy();
    expect(ui.getByText('No cash left to spend. Update your balance')).toBeTruthy();
    expect(ui.queryByText(/upcoming bills/)).toBeNull();
    fireEvent.press(ui.getByTestId('sts-zero-reason'));
    expect(props.onEditWallet).toHaveBeenCalledTimes(1);
});
