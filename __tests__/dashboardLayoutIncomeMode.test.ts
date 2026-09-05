/* eslint-disable import/first */
// Mode-aware dashboard layout — the default order/hidden set per income mode,
// and the rule that a CUSTOMISED layout is never reordered behind the user's
// back (it is only ever offered the new default).

// lib/dashboardLayout imports lib/supabase (cross-device sync), which transitively
// loads expo-secure-store's native module and crashes under jest. Stub it — this
// suite only exercises the pure functions, which never touch supabase.
jest.mock('../lib/supabase', () => ({ supabase: {} }));

import {
    DEFAULT_WIDGET_ORDER,
    INCOME_CENTRIC_WIDGETS,
    NON_SALARY_LEAD_WIDGETS,
    defaultHiddenWidgetsForIncomeMode,
    defaultWidgetOrderForIncomeMode,
    type DashboardWidgetId,
} from '../lib/dashboardWidgets';
import {
    defaultLayout,
    isModeDefaultOrder,
    resolveOrder,
    shouldSuggestModeLayout,
} from '../lib/dashboardLayout';
import type { IncomeMode } from '../lib/incomeMode';

const NON_SALARY_MODES: IncomeMode[] = ['none', 'irregular', 'allowance', 'student'];

describe('defaultWidgetOrderForIncomeMode', () => {
    it('leaves the canonical order untouched for salary', () => {
        expect(defaultWidgetOrderForIncomeMode('salary')).toEqual(DEFAULT_WIDGET_ORDER);
    });

    it('treats unset/null/undefined as salary — no change before the user answers', () => {
        expect(defaultWidgetOrderForIncomeMode('unset')).toEqual(DEFAULT_WIDGET_ORDER);
        expect(defaultWidgetOrderForIncomeMode(null)).toEqual(DEFAULT_WIDGET_ORDER);
        expect(defaultWidgetOrderForIncomeMode(undefined)).toEqual(DEFAULT_WIDGET_ORDER);
    });

    it.each(NON_SALARY_MODES)('leads with the non-salary lead widgets for %s', (mode) => {
        const order = defaultWidgetOrderForIncomeMode(mode);
        expect(order.slice(0, NON_SALARY_LEAD_WIDGETS.length)).toEqual(NON_SALARY_LEAD_WIDGETS);
    });

    // Every income-centric widget (cashflow / taxCard / monthlyReview) was
    // retired by the 2026-09-05 spine pass, so the list is empty and the sink
    // is a no-op today. The assertion is written to hold either way, so
    // un-retiring one restores real cover without a test rewrite.
    it.each(NON_SALARY_MODES)('sinks income-centric widgets to the bottom for %s', (mode) => {
        const order = defaultWidgetOrderForIncomeMode(mode);
        if (INCOME_CENTRIC_WIDGETS.length === 0) {
            expect(order.some((id) => INCOME_CENTRIC_WIDGETS.includes(id))).toBe(false);
            return;
        }
        const tail = order.slice(-INCOME_CENTRIC_WIDGETS.length);
        expect(new Set(tail)).toEqual(new Set(INCOME_CENTRIC_WIDGETS));
    });

    it.each(NON_SALARY_MODES)('is a permutation of the registry for %s — no widget lost', (mode) => {
        const order = defaultWidgetOrderForIncomeMode(mode);
        expect(order.length).toBe(DEFAULT_WIDGET_ORDER.length);
        expect(new Set(order)).toEqual(new Set(DEFAULT_WIDGET_ORDER));
    });

    it('keeps the relative canonical order of the untouched middle widgets', () => {
        const order = defaultWidgetOrderForIncomeMode('none');
        const moved = new Set<DashboardWidgetId>([
            ...NON_SALARY_LEAD_WIDGETS,
            ...INCOME_CENTRIC_WIDGETS,
        ]);
        const middleActual = order.filter((id) => !moved.has(id));
        const middleCanonical = DEFAULT_WIDGET_ORDER.filter((id) => !moved.has(id));
        expect(middleActual).toEqual(middleCanonical);
    });

    it('returns a fresh array — callers cannot mutate the canonical constant', () => {
        const before = DEFAULT_WIDGET_ORDER.length;
        const a = defaultWidgetOrderForIncomeMode('salary');
        a.push('topGoal');
        expect(DEFAULT_WIDGET_ORDER.length).toBe(before);
        expect(defaultWidgetOrderForIncomeMode('salary').length).toBe(before);
    });
});

describe('defaultHiddenWidgetsForIncomeMode', () => {
    it('hides every income-centric widget for mode none', () => {
        const hidden = defaultHiddenWidgetsForIncomeMode('none');
        for (const id of INCOME_CENTRIC_WIDGETS) {
            expect(hidden).toContain(id);
        }
    });

    it('matches the salary hidden set for every mode that still has income', () => {
        const salary = defaultHiddenWidgetsForIncomeMode('salary');
        for (const mode of ['irregular', 'allowance', 'student', 'unset'] as IncomeMode[]) {
            expect(defaultHiddenWidgetsForIncomeMode(mode)).toEqual(salary);
        }
    });

    // Runway is now the FIXED hero card under the balance header for every
    // mode (fixedHero), so it is out of the order and the hidden set entirely —
    // there is no state in which a user can hide it.
    it('never hides the runway widget — it is the hero for every user', () => {
        for (const mode of [...NON_SALARY_MODES, 'salary', 'unset'] as IncomeMode[]) {
            expect(defaultHiddenWidgetsForIncomeMode(mode)).not.toContain('runway');
            expect(defaultWidgetOrderForIncomeMode(mode)).not.toContain('runway');
        }
    });
});

describe('defaultLayout', () => {
    it('carries the mode through to both order and hidden', () => {
        const layout = defaultLayout('none');
        expect(layout.order).toEqual(defaultWidgetOrderForIncomeMode('none'));
        expect(layout.hidden).toEqual(defaultHiddenWidgetsForIncomeMode('none'));
    });

    it('is the canonical salary layout when no mode is passed', () => {
        expect(defaultLayout().order).toEqual(DEFAULT_WIDGET_ORDER);
    });
});

describe('a saved layout is never reordered', () => {
    it('resolveOrder preserves a customised order verbatim', () => {
        const custom: DashboardWidgetId[] = [
            'categoryBudgets',
            ...DEFAULT_WIDGET_ORDER.filter((id) => id !== 'categoryBudgets'),
        ];
        expect(resolveOrder(custom)).toEqual(custom);
    });
});

describe('shouldSuggestModeLayout', () => {
    const custom: DashboardWidgetId[] = [
        'categoryBudgets',
        ...DEFAULT_WIDGET_ORDER.filter((id) => id !== 'categoryBudgets'),
    ];

    it('offers the mode default to a non-salary user with a divergent saved layout', () => {
        expect(
            shouldSuggestModeLayout({ customized: true, order: custom, incomeMode: 'none' }),
        ).toBe(true);
    });

    it('never offers anything to a salary user', () => {
        expect(
            shouldSuggestModeLayout({ customized: true, order: custom, incomeMode: 'salary' }),
        ).toBe(false);
        expect(
            shouldSuggestModeLayout({ customized: true, order: custom, incomeMode: 'unset' }),
        ).toBe(false);
    });

    it('does not offer when the user is on defaults — they already have it', () => {
        expect(
            shouldSuggestModeLayout({
                customized: false,
                order: defaultWidgetOrderForIncomeMode('none'),
                incomeMode: 'none',
            }),
        ).toBe(false);
    });

    it('does not offer a no-op when the saved order already equals the mode default', () => {
        expect(
            shouldSuggestModeLayout({
                customized: true,
                order: defaultWidgetOrderForIncomeMode('irregular'),
                incomeMode: 'irregular',
            }),
        ).toBe(false);
    });
});

describe('isModeDefaultOrder', () => {
    it('is true for the matching mode and false across modes', () => {
        const none = defaultWidgetOrderForIncomeMode('none');
        expect(isModeDefaultOrder(none, 'none')).toBe(true);
        expect(isModeDefaultOrder(none, 'salary')).toBe(false);
        expect(isModeDefaultOrder(DEFAULT_WIDGET_ORDER, 'salary')).toBe(true);
    });

    it('is false for a truncated order of the right prefix', () => {
        const none = defaultWidgetOrderForIncomeMode('none');
        expect(isModeDefaultOrder(none.slice(0, -1), 'none')).toBe(false);
    });
});
