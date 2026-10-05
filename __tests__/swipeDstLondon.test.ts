/**
 * @jest-environment ./__tests__/helpers/tzJestEnvironment.js
 * @jest-environment-options {"tz": "Europe/London"}
 */

// The swipe onboarding's day counts across the UK clock change (25 Oct 2026, a
// 25-hour local day). The docblock pins Europe/London for THIS file whatever
// zone the machine or CI runs in, and the first test proves the zone took
// effect: a DST test that silently runs in UTC proves nothing. (Setting
// process.env.TZ inside a test body does nothing under jest.)
//
// The same plan and swipe logic also runs, unpinned, in the zone you launch
// jest with (`TZ=America/New_York npx jest ...`): __tests__/calendarDaysKeys.test.ts,
// swipeV3.test.ts and swipeCards.test.ts.

import { emptyDraft } from '../lib/plan/planDraft';
import { addDaysIso, computePlan, daysBetweenIso, targetEndDate } from '../lib/plan/planMath';
import { paymentCount, periodDays } from '../lib/plan/swipeCards';
import { HABIT_CARDS, habitCalendar, habitRows } from '../lib/plan/swipeV3';
import { calendarDaysBetweenKeys } from '../utils/calendarDays';
import type { PlanDraft } from '../components/onboarding/plan/types';

describe('Europe/London zone is really active', () => {
    it('sees the 25 Oct 2026 clock change', () => {
        expect(new Date(2026, 9, 24, 12).getTimezoneOffset()).toBe(-60);
        expect(new Date(2026, 9, 26, 12).getTimezoneOffset()).toBe(0);
        expect(new Date(2026, 9, 26).getTime() - new Date(2026, 9, 25).getTime()).toBe(25 * 60 * 60 * 1000);
    });
});

describe('day counts across the clock change', () => {
    it('25 -> 26 Oct is one calendar day although 25 hours elapse', () => {
        expect(calendarDaysBetweenKeys('2026-10-25', '2026-10-26')).toBe(1);
        expect(daysBetweenIso('2026-10-25', '2026-10-26')).toBe(1);
        expect(periodDays('2026-10-25', '2026-10-26')).toBe(1);
    });

    it('20 Oct -> 3 Nov is 14 days, the default 28-day plan from 5 Oct is 28', () => {
        expect(calendarDaysBetweenKeys('2026-10-20', '2026-11-03')).toBe(14);
        expect(periodDays('2026-10-20', '2026-11-03')).toBe(14);
        // The real-world case: today is 5 Oct and the "not sure" plan spans the change.
        expect(targetEndDate('2026-10-05')).toBe('2026-11-02');
        expect(daysBetweenIso('2026-10-05', targetEndDate('2026-10-05'))).toBe(28);
        expect(computePlan({
            today: '2026-10-05', balance: 280, endDate: targetEndDate('2026-10-05'), dateMode: 'target',
            payments: [], paymentsMode: 'none',
        }).days).toBe(28);
    });

    it('agrees with the live ms-based count for every pair of days in a year', () => {
        const legacy = (a: string, b: string) =>
            Math.round((new Date(`${b}T00:00:00`).getTime() - new Date(`${a}T00:00:00`).getTime()) / 86_400_000);
        for (let start = 0; start < 400; start += 3) {
            const a = addDaysIso('2026-01-01', start);
            for (const span of [0, 1, 6, 7, 27, 28, 29, 30, 31, 62, 182]) {
                const b = addDaysIso(a, span);
                expect({ a, b, keys: calendarDaysBetweenKeys(a, b), plan: daysBetweenIso(a, b) })
                    .toEqual({ a, b, keys: legacy(a, b), plan: legacy(a, b) });
                expect(legacy(a, b)).toBe(span);
            }
        }
    });

    it('a six-habit plan over the change counts one payment per month and 28 days of spending', () => {
        const draft: PlanDraft = {
            ...emptyDraft({ currencyCode: 'GBP', currencySymbol: '£', languageCode: 'en', today: '2026-10-05' }),
            variant: 'swipe', swipeVersion: 3, currencyConfirmed: true, swipeStartDate: '2026-10-05',
            balanceText: '1000', endDate: '2026-11-02', dateMode: 'date', paymentsMode: 'added',
            swipeAnswers: Object.fromEntries(HABIT_CARDS.map(card => [card.id, { yes: true }])),
        };
        expect(paymentCount(periodDays('2026-10-05', '2026-11-02'))).toBe(1);
        const food = habitRows(draft, '2026-10-05').find(row => row.card.id === 'groceries')!;
        expect(food.unit).toBe(Math.round(food.card.pence / 100 * 28 / 30.44));
    });

    it('the payday calendar steps by calendar days through the change', () => {
        const cells = habitCalendar('2026-10-20', 6);
        expect(cells).toContain('2026-10-25');
        expect(cells).toContain('2026-10-26');
        expect(new Set(cells).size).toBe(cells.length);
        for (let i = 1; i < cells.length; i++) expect(calendarDaysBetweenKeys(cells[i - 1], cells[i])).toBe(1);
    });
});
