/**
 * The "why this number" sheet, 2026-09-29: the no-logging assumption line, the
 * over-budget line, rows that add up to the printed total, and closing itself
 * when its data vanishes (so it cannot re-pop later).
 */
import React from 'react';
import { Dimensions, StyleSheet } from 'react-native';
import { act, fireEvent, render } from '@testing-library/react-native';
import { router } from 'expo-router';
import { ATLAS_ASK_INTRO, ATLAS_ASK_QUESTION, SafeToSpendWhySheet } from '../components/SafeToSpendWhySheet';
import { SAFE_TO_SPEND_UI_STRINGS } from '../constants/i18n/safeToSpendStrings';
import type { WeeklySafeToSpend } from '../lib/weeklySafeToSpend';
import { buildSafeToSpendBreakdown, type SafeToSpendBreakdown } from '../lib/safeToSpendBreakdown';
import { deriveSafeToSpend, type SafeToSpendInputs } from '../lib/safeToSpend';
import { stripIsolates } from '../lib/currencyBidi';
import { subscribeToPlanDaySheetRequests, takePlanDaySheetRequest } from '../lib/planDaySheetEvents';
import { setActiveTranslationLanguage } from '../lib/i18n/translationStore';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';
import { extractPurchase, extractSavingPlan, extractStretch, readPurchaseContext } from '../supabase/functions/_shared/purchaseCheck';

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('../lib/analytics', () => ({ Analytics: { stsWhyAtlasOpened: jest.fn() } }));
jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(), getCalendarsAsync: jest.fn(), getEventsAsync: jest.fn(), EntityTypes: { EVENT: 'event' },
}));
beforeEach(() => jest.useFakeTimers());
afterEach(() => {
    act(() => { jest.runOnlyPendingTimers(); });
    jest.useRealTimers();
});

const iso = (text: string) => text.replace(/(-?£[\d,]+(?:\.\d+)?)/g, '⁦$1⁩');

const profile = { monthly_budget: 900, monthly_income: 2000, pay_frequency: 'monthly', pay_day: 1, next_payday: '2026-10-01', working_days_only: false };
const derive = (over: Partial<SafeToSpendInputs> = {}) => deriveSafeToSpend({
    profile, transactions: [], totalLocked: 0, walletBalance: 0, homeCurrency: 'GBP', now: new Date(2026, 8, 10, 12), ...over,
});

describe('SafeToSpendWhySheet — no-logging pace', () => {
    it('says it is assuming the usual pace, counts the quiet days as one row, and reconciles', () => {
        const r = derive();
        const b = buildSafeToSpendBreakdown(r);
        const ui = render(<SafeToSpendWhySheet visible onClose={jest.fn()} breakdown={b} currencyCode="GBP" />);
        expect(ui.getByText("You haven't logged spending this cycle, so we're assuming your usual pace")).toBeTruthy();
        // £900 budget, nothing logged, 9 days gone at £30/day = £270 assumed → £630 over 21 days.
        expect(ui.getByText(iso('£900.00'))).toBeTruthy();
        expect(ui.getAllByText("Days you didn't log are counted at your usual pace")).toHaveLength(1);
        expect(ui.getByText(iso('-£270.00'))).toBeTruthy();
        expect(ui.getByText(iso('£630.00'))).toBeTruthy();
        expect(ui.getByText('÷ 21 days')).toBeTruthy();
        expect(ui.getAllByText(iso('£30.00/day')).length).toBeGreaterThan(0);
    });

    it('stays quiet once spending is logged every day', () => {
        const r = derive({
            transactions: Array.from({ length: 9 }, (_, i) => ({ amount: -10, category: 'Food', created_at: new Date(2026, 8, 1 + i, 12) })),
        });
        const ui = render(<SafeToSpendWhySheet visible onClose={jest.fn()} breakdown={buildSafeToSpendBreakdown(r)} currencyCode="GBP" />);
        expect(ui.queryByTestId('sts-why-pacing')).toBeNull();
        expect(ui.queryByText("Days you didn't log are counted at your usual pace")).toBeNull();
        expect(ui.getByText('÷ 21 days')).toBeTruthy();
    });
});

describe('SafeToSpendWhySheet — overspent cycle', () => {
    it('explains a negative "Budget left" with one line, and the total stays £0.00', () => {
        const r = derive({ transactions: [{ amount: -1000, category: 'Food', created_at: new Date(2026, 8, 4, 12) }] });
        const ui = render(<SafeToSpendWhySheet visible onClose={jest.fn()} breakdown={buildSafeToSpendBreakdown(r)} currencyCode="GBP" />);
        expect(ui.getByText(iso("You're £100.00 over budget this cycle"))).toBeTruthy();
        expect(ui.getByText(iso('-£100.00'))).toBeTruthy();
        expect(ui.getAllByText(iso('£0.00')).length).toBeGreaterThan(0);
    });
});

describe('SafeToSpendWhySheet — printed rows add up', () => {
    it('rounds rows and derives the total from the rounded rows (no 1p gap)', () => {
        const b: SafeToSpendBreakdown = {
            ...buildSafeToSpendBreakdown(derive()),
            rows: [
                { key: 'budgetLeft', label: 'Budget left this cycle', amount: 10.004 },
                { key: 'bills', label: 'Upcoming bills', amount: 2.004 },
            ],
            pool: 12.008, pacing: 'normal', days: 10,
        };
        const ui = render(<SafeToSpendWhySheet visible onClose={jest.fn()} breakdown={b} currencyCode="GBP" />);
        // 10.00 + 2.00 = 12.00 — never 12.01 beside them.
        expect(ui.getByText(iso('£12.00'))).toBeTruthy();
        expect(ui.queryByText(iso('£12.01'))).toBeNull();
    });
});

describe('SafeToSpendWhySheet — vanished data', () => {
    it('asks its parent to close when the breakdown disappears while open', () => {
        const onClose = jest.fn();
        const b = buildSafeToSpendBreakdown(derive());
        const ui = render(<SafeToSpendWhySheet visible onClose={onClose} breakdown={b} currencyCode="GBP" />);
        expect(onClose).not.toHaveBeenCalled();
        ui.rerender(<SafeToSpendWhySheet visible onClose={onClose} breakdown={null} currencyCode="GBP" />);
        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('does not fire when it was never open', () => {
        const onClose = jest.fn();
        render(<SafeToSpendWhySheet visible={false} onClose={onClose} breakdown={null} currencyCode="GBP" />);
        expect(onClose).not.toHaveBeenCalled();
    });
});

// D3 (simulator QA 2026-10-01): at the largest accessibility text size the labels broke a letter
// per line ("14 da ys") because each amount took the width, and the sheet ran under the status bar.
// There, each row stacks (label above amount) and the sheet scrolls inside the area it has. At
// ordinary sizes nothing changes. The scrim above the sheet is a SIBLING of the sheet, not its
// parent: a ScrollView inside a Pressable would not scroll.
describe('SafeToSpendWhySheet — large text sizes', () => {
    type TestNode = { parent: TestNode | null; props: Record<string, unknown>; type: unknown };
    const atFontScale = (fontScale: number) => jest.spyOn(Dimensions, 'get').mockImplementation(
        () => ({ width: 402, height: 874, scale: 3, fontScale }));
    afterEach(() => { jest.restoreAllMocks(); });
    const rowOf = (ui: ReturnType<typeof render>, label: string) => {
        let at = ui.getByText(label) as unknown as TestNode;
        while (at.parent && !(StyleSheet.flatten(at.props.style as object) as Record<string, unknown> | undefined)?.minHeight) at = at.parent;
        return StyleSheet.flatten(at.props.style as object) as Record<string, unknown>;
    };
    const render1 = () => render(<SafeToSpendWhySheet visible onClose={jest.fn()} breakdown={buildSafeToSpendBreakdown(derive())} currencyCode="GBP" />);

    it('ordinary sizes: label and amount share a row, as before', () => {
        const spy = atFontScale(1);
        const row = rowOf(render1(), 'Available to spread');
        expect(row.flexDirection).toBe('row');
        expect(row.justifyContent).toBe('space-between');
        spy.mockRestore();
    });

    it('accessibility sizes: each row stacks, label above amount', () => {
        const spy = atFontScale(3.1);
        const row = rowOf(render1(), 'Available to spread');
        expect(row.flexDirection).toBe('column');
        expect(row.alignItems).toBe('flex-start');
        spy.mockRestore();
    });

    it('the content scrolls and its Close button is inside the scroller, which is not inside the scrim', () => {
        const ui = render1();
        const close = ui.getByTestId('sts-why-close') as unknown as TestNode;
        let scrolls = false;
        let underScrim = false;
        for (let at: TestNode | null = close.parent; at; at = at.parent) {
            if (at.type === 'RCTScrollView') scrolls = true;
            if (at.props.testID === 'sts-why-backdrop') underScrim = true;
        }
        expect(scrolls).toBe(true);
        expect(underScrim).toBe(false);
    });

    it('the scrim still closes it, and a tap on the sheet does not', () => {
        const onClose = jest.fn();
        const ui = render(<SafeToSpendWhySheet visible onClose={onClose} breakdown={buildSafeToSpendBreakdown(derive())} currencyCode="GBP" />);
        fireEvent.press(ui.getByText('Why this number'));
        expect(onClose).not.toHaveBeenCalled();
        fireEvent.press(ui.getByTestId('sts-why-backdrop'));
        expect(onClose).toHaveBeenCalledTimes(1);
    });
});

// Plans (2026-10-01): a big day is ONE reconciling per-day row between "÷ N days" and
// "Your daily amount", so every printed line adds up; and the sheet offers the one quiet
// link that opens the plan sheet.
describe('SafeToSpendWhySheet — plans', () => {
    // £900 budget, nothing logged: a flat £30 a day over 21 days on 10 Sep.
    const sheet = (plannedDays: SafeToSpendInputs['plannedDays'], extra: Partial<React.ComponentProps<typeof SafeToSpendWhySheet>> = {}) => {
        const b = buildSafeToSpendBreakdown(derive({ plannedDays }));
        return render(<SafeToSpendWhySheet visible onClose={jest.fn()} breakdown={b} currencyCode="GBP" {...extra} />);
    };
    const text = (node: { props: { children?: unknown } }) => stripIsolates(String(node.props.children));
    beforeEach(() => { jest.setSystemTime(new Date(2026, 8, 10, 12)); });

    it('a planned day today: £30 before the plan, "Night out plan +£20.00/day", then £50 — and it adds up', () => {
        const ui = sheet([{ date: '2026-09-10', amount: 50, label: 'Night out', id: 'p1' }]);
        expect(text(ui.getByTestId('sts-why-plan-label'))).toBe('Night out plan');
        expect(text(ui.getByTestId('sts-why-plan-amount'))).toBe('+£20.00/day');
        expect(ui.getByText(iso('£30.00/day'))).toBeTruthy();     // ÷ 21 days = the plan-less figure
        expect(ui.getByText(iso('£50.00/day'))).toBeTruthy();     // Your daily amount
    });

    it('a plan with no label reads "Your plan for today"', () => {
        const ui = sheet([{ date: '2026-09-10', amount: 50, id: 'p1' }]);
        expect(text(ui.getByTestId('sts-why-plan-label'))).toBe('Your plan for today');
    });

    it('the days that pay for a plan: "Saving for Tue: Night out −£1.50/day", daily amount £28.50', () => {
        const ui = sheet([{ date: '2026-09-15', amount: 60, label: 'Night out', id: 'p1' }]);
        expect(text(ui.getByTestId('sts-why-plan-label'))).toBe('Saving for Tue: Night out');
        expect(text(ui.getByTestId('sts-why-plan-amount'))).toBe('-£1.50/day');
        expect(ui.getByText(iso('£30.00/day'))).toBeTruthy();
        expect(ui.getByText(iso('£28.50/day'))).toBeTruthy();
    });

    it('a label typed as "{day}" or "{count}" stays literal in the plan row (stress F)', () => {
        const today = sheet([{ date: '2026-09-10', amount: 50, label: '{count}', id: 'p1' }]);
        expect(text(today.getByTestId('sts-why-plan-label'))).toBe('{count} plan');
        const ahead = sheet([{ date: '2026-09-15', amount: 60, label: '{count}', id: 'p1' }]);
        expect(text(ahead.getByTestId('sts-why-plan-label'))).toBe('Saving for Tue: {count}');
    });

    it('two plans ahead: a count, no single day or label', () => {
        const ui = sheet([
            { date: '2026-09-15', amount: 60, label: 'Night out', id: 'a' },
            { date: '2026-09-20', amount: 60, label: 'Trip', id: 'b' },
        ]);
        expect(text(ui.getByTestId('sts-why-plan-label'))).toBe('Saving for 2 planned days');
    });

    it('no plan, no plan row: the sheet reads exactly as before', () => {
        const ui = sheet([]);
        expect(ui.queryByTestId('sts-why-plan-label')).toBeNull();
        // ÷ 21 days and Your daily amount both read £30.00/day.
        expect(ui.getAllByText(iso('£30.00/day'))).toHaveLength(2);
    });

    // D4 (simulator QA 2026-10-01): "From tomorrow: £x/day" beside other days at a different pace
    // confused people on a planned-today day. It is left out while the planned amount is not spent.
    describe('"From tomorrow" on a planned-today day', () => {
        const tomorrowLine = (ui: ReturnType<typeof render>) => ui.queryByText(/From tomorrow/);
        const withToday = (amount: number, spent: number) => {
            const b = buildSafeToSpendBreakdown(derive({
                plannedDays: [{ date: '2026-09-10', amount, label: 'Night out', id: 'p1' }],
                transactions: spent > 0 ? [{ amount: -spent, category: 'Food', created_at: new Date(2026, 8, 10, 11) }] : [],
            }));
            return render(<SafeToSpendWhySheet visible onClose={jest.fn()} breakdown={b} currencyCode="GBP" />);
        };

        it('planned today, nothing spent yet: the row is not shown', () => {
            expect(tomorrowLine(withToday(50, 0))).toBeNull();
        });

        it('planned today, part spent: still not shown', () => {
            expect(tomorrowLine(withToday(50, 20))).toBeNull();
        });

        it('planned today and the planned amount spent: it shows again', () => {
            expect(tomorrowLine(withToday(50, 50))).toBeTruthy();
        });

        it('an ordinary day (a plan ahead, or none) still shows it', () => {
            const ahead = render(<SafeToSpendWhySheet visible onClose={jest.fn()} currencyCode="GBP"
                breakdown={buildSafeToSpendBreakdown(derive({ plannedDays: [{ date: '2026-09-15', amount: 60, label: 'Night out', id: 'p1' }], transactions: [{ amount: -30, category: 'Food', created_at: new Date(2026, 8, 10, 11) }] }))} />);
            expect(tomorrowLine(ahead)).toBeTruthy();
        });
    });

    it('offers "Plan a bigger day" only when plans are supported, and it closes the sheet then opens the plan sheet', () => {
        expect(sheet([]).queryByTestId('sts-why-plan-link')).toBeNull();
        const onClose = jest.fn();
        const opened = jest.fn();
        const unsubscribe = subscribeToPlanDaySheetRequests(opened);
        const b = buildSafeToSpendBreakdown(derive());
        const ui = render(<SafeToSpendWhySheet visible onClose={onClose} breakdown={b} currencyCode="GBP" plansSupported />);
        expect(ui.getByText('Plan a bigger day')).toBeTruthy();
        fireEvent.press(ui.getByTestId('sts-why-plan-link'));
        expect(onClose).toHaveBeenCalledTimes(1);
        expect(opened).toHaveBeenCalledTimes(1);
        expect(takePlanDaySheetRequest()).toEqual({ source: 'manual' });
        unsubscribe();
    });
});

// Redesign (2026-10-06): the answer is set large at the top, there is one way to close in the
// header, and the one action at the bottom is either the plan button or a quiet Close, never both.
describe('SafeToSpendWhySheet — redesign', () => {
    const b = () => buildSafeToSpendBreakdown(derive());

    it('shows the daily amount large at the top, matching the last row', () => {
        const ui = render(<SafeToSpendWhySheet visible onClose={jest.fn()} breakdown={b()} currencyCode="GBP" />);
        expect(stripIsolates(String(ui.getByTestId('sts-why-hero').props.children))).toBe('£30.00');
    });

    it('the X in the header closes it', () => {
        const onClose = jest.fn();
        const ui = render(<SafeToSpendWhySheet visible onClose={onClose} breakdown={b()} currencyCode="GBP" />);
        fireEvent.press(ui.getByTestId('sts-why-x'));
        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('with plans: the plan button is the one action, with no second Close button', () => {
        const ui = render(<SafeToSpendWhySheet visible onClose={jest.fn()} breakdown={b()} currencyCode="GBP" plansSupported />);
        expect(ui.getByTestId('sts-why-plan-link')).toBeTruthy();
        expect(ui.queryByTestId('sts-why-close')).toBeNull();
    });

    it('without plans: a Close button is the one action', () => {
        const onClose = jest.fn();
        const ui = render(<SafeToSpendWhySheet visible onClose={onClose} breakdown={b()} currencyCode="GBP" />);
        expect(ui.queryByTestId('sts-why-plan-link')).toBeNull();
        fireEvent.press(ui.getByTestId('sts-why-close'));
        expect(onClose).toHaveBeenCalledTimes(1);
    });
});

// "Ask Atlas about this" (2026-10-07): a quiet link that closes the sheet and opens Atlas with
// the sheet's own lines as the first message, so the chat is about exactly these figures.
describe('SafeToSpendWhySheet — Ask Atlas about this', () => {
    const push = router.push as jest.Mock;
    beforeEach(() => push.mockClear());
    const asked = () => {
        expect(push).toHaveBeenCalledTimes(1);
        const url = String(push.mock.calls[0][0]);
        expect(url.startsWith('/assistant/atlas?ask=')).toBe(true);
        return decodeURIComponent(url.slice('/assistant/atlas?ask='.length));
    };

    it('closes the sheet and sends every line it shows, with no bidi isolates', () => {
        const onClose = jest.fn();
        const ui = render(<SafeToSpendWhySheet visible onClose={onClose} breakdown={buildSafeToSpendBreakdown(derive())} currencyCode="GBP" />);
        fireEvent.press(ui.getByTestId('sts-why-atlas'));
        expect(onClose).toHaveBeenCalledTimes(1);
        const ask = asked();
        expect(ask).toBe(stripIsolates(ask));
        expect(ask).toBe([
            ATLAS_ASK_INTRO,
            [
                "You haven't logged spending this cycle, so we're assuming your usual pace",
                'Budget left this cycle: £900.00',
                "Days you didn't log are counted at your usual pace: -£270.00",
                'Available to spread: £630.00',
                '÷ 21 days: £30.00/day',
                'Your daily amount: £30.00/day',
                'From tomorrow: £30.00/day',
            ].join('\n'),
            ATLAS_ASK_QUESTION,
        ].join('\n\n'));
    });

    it('is there with or without plans, above the one action', () => {
        for (const plansSupported of [false, true]) {
            const ui = render(<SafeToSpendWhySheet visible onClose={jest.fn()} breakdown={buildSafeToSpendBreakdown(derive())} currencyCode="GBP" plansSupported={plansSupported} />);
            expect(ui.getByText('Ask Atlas about this')).toBeTruthy();
        }
    });

    it('leads with the week when the hero does, and carries a planned day', () => {
        jest.setSystemTime(new Date(2026, 8, 10, 12));
        const weekly: WeeklySafeToSpend = {
            left: 150, spent: 60, total: 210, progress: 150 / 210, daysLeft: 5, endsAtPayday: false,
            perDay: 30, nextWeek: null, noAllowance: false, poolLeft: 0, cycleDaysAfter: null,
        };
        const b = buildSafeToSpendBreakdown(derive({ plannedDays: [{ date: '2026-09-15', amount: 60, label: 'Night out', id: 'p1' }] }));
        const ui = render(<SafeToSpendWhySheet visible onClose={jest.fn()} breakdown={b} currencyCode="GBP" weekly={weekly} />);
        fireEvent.press(ui.getByTestId('sts-why-atlas'));
        const lines = asked().split('\n');
        expect(lines.slice(2, 9)).toEqual([
            "You haven't logged spending this cycle, so we're assuming your usual pace",
            'Allowance this week: £210.00',
            'Spent so far: -£60.00',
            'Left this week: £150.00',
            'About £30.00 a day until Sunday',
            '',
            "How today's amount adds up",
        ]);
        expect(lines).toContain('Saving for Tue: Night out: -£1.50/day');
        expect(lines).toContain('Your daily amount: £28.50/day');
    });

    // Simulator, 2026-10-07: "Help me understand my safe-to-spend" read as "can I spend £80.15 a
    // day?" and Atlas answered with a "Not yet." affordability card. The message must reach Atlas
    // as a question about the number, never as a purchase, a stretch or a saving plan.
    it("Atlas's purchase, stretch and saving checks never fire on it, in any language or sheet", () => {
        jest.setSystemTime(new Date(2026, 8, 10, 12));
        const weekly: WeeklySafeToSpend = {
            left: 150, spent: 60, total: 210, progress: 150 / 210, daysLeft: 5, endsAtPayday: false,
            perDay: 30, nextWeek: null, noAllowance: false, poolLeft: 0, cycleDaysAfter: null,
        };
        const sheets: [string, SafeToSpendBreakdown, WeeklySafeToSpend | null][] = [
            ['budget, nothing logged', buildSafeToSpendBreakdown(derive()), null],
            ['over budget', buildSafeToSpendBreakdown(derive({ transactions: [{ amount: -1000, category: 'Food', created_at: new Date(2026, 8, 4, 12) }] })), null],
            ['plan ahead, with the week', buildSafeToSpendBreakdown(derive({ plannedDays: [{ date: '2026-09-15', amount: 60, label: 'Night out', id: 'p1' }] })), weekly],
            ['planned today', buildSafeToSpendBreakdown(derive({ plannedDays: [{ date: '2026-09-10', amount: 50, id: 'p1' }] })), null],
            ['cash-limited', buildSafeToSpendBreakdown(derive({ walletBalance: 120, liquidCash: 120 })), weekly],
            ['no payday (stretch)', buildSafeToSpendBreakdown(deriveSafeToSpend({
                profile: { pay_frequency: 'irregular', monthly_income: null, monthly_budget: 0, stretch_horizon_days: 30 } as never,
                transactions: [], totalLocked: 0, walletBalance: 900, liquidCash: 900, homeCurrency: 'GBP', now: new Date(2026, 8, 10, 12),
            })), weekly],
        ];
        expect(new Set(sheets.map(([, b]) => b.basis))).toEqual(new Set(['budget', 'cash', 'stretch']));
        const ctx = readPurchaseContext({ currency_code: 'GBP' });
        const fired: string[] = [];
        try {
            for (const lang of SUPPORTED_LANGUAGE_CODES) {
                setActiveTranslationLanguage(lang);
                for (const [name, b, week] of sheets) {
                    push.mockClear();
                    const ui = render(<SafeToSpendWhySheet visible onClose={jest.fn()} breakdown={b} currencyCode="GBP" weekly={week} />);
                    fireEvent.press(ui.getByTestId('sts-why-atlas'));
                    const ask = asked();
                    if (extractPurchase(ask, 'GBP', '2026-09-10', { history: [] })) fired.push(`${lang} / ${name}: purchase`);
                    if (extractStretch(ask, 'GBP', '2026-09-10')) fired.push(`${lang} / ${name}: stretch`);
                    if (extractSavingPlan(ask, 'GBP', '2026-09-10', ctx, [])) fired.push(`${lang} / ${name}: saving plan`);
                    ui.unmount();
                }
            }
        } finally {
            setActiveTranslationLanguage('en');
        }
        expect(fired).toEqual([]);
    });

    it('both sentences around the lines are translated sources', () => {
        expect(SAFE_TO_SPEND_UI_STRINGS).toContain(ATLAS_ASK_INTRO);
        expect(SAFE_TO_SPEND_UI_STRINGS).toContain(ATLAS_ASK_QUESTION);
    });
});
