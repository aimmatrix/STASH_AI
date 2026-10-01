/**
 * @jest-environment ./__tests__/helpers/tzJestEnvironment.js
 * @jest-environment-options {"tz": "Europe/London"}
 */

// The words around plans that more than one surface prints (lib/planCopy.ts): amounts that
// print whole when whole, bidi-isolated; labels isolated by their own direction; days as a
// weekday inside the coming week and a date beyond it; and the one "easiest way" sentence.

import { stripIsolates } from '../lib/currencyBidi';
import { dayAfterKey, easiestCutLine, fillPlanTokens, formatPlanMoney, pickedDateLabel, planAmountFieldText, planDayLabel, planLabelText, planTf, shortDayMonth } from '../lib/planCopy';

describe('formatPlanMoney', () => {
    it('whole amounts lose their ".00", others keep their pence, and both are isolated', () => {
        expect(stripIsolates(formatPlanMoney(30, 'GBP'))).toBe('£30');
        expect(stripIsolates(formatPlanMoney(8.85, 'GBP'))).toBe('£8.85');
        expect(stripIsolates(formatPlanMoney(30.004, 'GBP'))).toBe('£30');
        expect(formatPlanMoney(8.85, 'GBP')).not.toBe('£8.85');          // wrapped in LRI … PDI
        expect(stripIsolates(formatPlanMoney(1234, 'GBP'))).toBe('£1,234');
    });

    it('is safe on junk, and honours a currency with three decimals', () => {
        expect(stripIsolates(formatPlanMoney(Number.NaN, 'GBP'))).toBe('£0');
        expect(stripIsolates(formatPlanMoney(1.5, 'OMR'))).toMatch(/1\.500/);
        expect(stripIsolates(formatPlanMoney(30, 'EUR'))).toMatch(/30/);
    });
});

// Stress G/D: a plan field shows the amount at the currency's own decimals. A fixed
// toFixed(2) opened an OMR 12.345 plan at "12.35" (and Atlas's "Change amount" on OMR 75.123
// at "75.12"): the baisa the card promised was gone before the user touched anything.
describe('planAmountFieldText', () => {
    it('whole amounts are bare, others keep the currency\'s decimals (OMR three), junk is empty', () => {
        expect(planAmountFieldText(30, 'GBP')).toBe('30');
        expect(planAmountFieldText(8.85, 'GBP')).toBe('8.85');
        expect(planAmountFieldText(8.5, 'GBP')).toBe('8.50');
        expect(planAmountFieldText(12.345, 'OMR')).toBe('12.345');
        expect(planAmountFieldText(75.123, 'OMR')).toBe('75.123');
        expect(planAmountFieldText(1.5, 'OMR')).toBe('1.500');
        expect(planAmountFieldText(15001, 'NGN')).toBe('15001');
        for (const bad of [0, -1, Number.NaN, Number.POSITIVE_INFINITY]) expect(planAmountFieldText(bad, 'GBP')).toBe('');
    });
});

describe('planLabelText / planTf', () => {
    it('a label is trimmed and direction-isolated; blank is nothing', () => {
        expect(stripIsolates(planLabelText('  Night out '))).toBe('Night out');
        expect(planLabelText('Night out')).not.toBe('Night out');
        expect(planLabelText('   ')).toBe('');
        expect(planLabelText(null)).toBe('');
    });

    it('fills tokens AFTER translating the template (English passes straight through)', () => {
        expect(planTf('Saving {amount} a day for {day}', { '{amount}': '£1', '{day}': 'Fri' })).toBe('Saving £1 a day for Fri');
    });

    // Stress A/F (seed 100000000 family): the shared fillTokens replaces token after token, so a label
    // the user typed as "{amount}" was filled first and then expanded by the {amount} pass:
    // "£30: £30 planned for today". One pass keeps a value literal, whatever it contains.
    it('never re-scans a value for tokens: a label that LOOKS like a token stays verbatim', () => {
        const label = planLabelText('{amount}');
        expect(stripIsolates(planTf('{label}: {amount} planned for today', { '{label}': label, '{amount}': '£30' })))
            .toBe('{amount}: £30 planned for today');
        // The pass order of the vars object does not matter either way round.
        expect(planTf('{amount}: {label}', { '{amount}': '{label}', '{label}': 'x' })).toBe('{label}: x');
        expect(planTf('Saving {amount} a day for {day}: {label}', { '{amount}': '£1.54', '{day}': 'Fri', '{label}': '{count}' }))
            .toBe('Saving £1.54 a day for Fri: {count}');
    });

    it('keeps regex-replacement specials in a value literal ($&, $1, $$, a backslash)', () => {
        for (const label of ['Cost: $&', '$1', '$$', "$'", '$`', 'a\\1']) {
            expect(planTf('{label}: {amount}', { '{label}': label, '{amount}': '£5' })).toBe(`${label}: £5`);
        }
        expect(fillPlanTokens('{a}-{a}-{b}', { '{a}': '1', '{b}': '2' })).toBe('1-1-2');
        expect(fillPlanTokens('no tokens', { '{a}': '1' })).toBe('no tokens');
        expect(fillPlanTokens('{a}', {})).toBe('{a}');
    });
});

describe('days', () => {
    // 18 Sep 2026 is a Friday.
    const NOW = new Date(2026, 8, 18, 12);

    it('a weekday within the coming week, the date beyond it, never a past day as a weekday', () => {
        expect(planDayLabel('2026-09-18', NOW)).toBe('Fri');
        expect(planDayLabel('2026-09-19', NOW)).toBe('Sat');
        expect(planDayLabel('2026-09-24', NOW)).toBe('Thu');          // +6
        expect(planDayLabel('2026-09-25', NOW)).toMatch(/^25 Sept?$/); // +7
        expect(planDayLabel('2026-09-10', NOW)).toMatch(/^10 Sept?$/);
        expect(planDayLabel('nope', NOW)).toBe('nope');
    });

    it('short day-month and the picked-date chip', () => {
        expect(shortDayMonth('2026-10-28')).toBe('28 Oct');
        expect(pickedDateLabel('2026-10-28')).toBe('Wed 28 Oct');
        expect(shortDayMonth('2026-02-30')).toBe('2026-02-30');
    });

    it('the day after, across a month end and the 25 Oct clock change', () => {
        expect(dayAfterKey('2026-09-30')).toBe('2026-10-01');
        expect(dayAfterKey('2026-10-25')).toBe('2026-10-26');
        expect(dayAfterKey('2026-12-31')).toBe('2027-01-01');
        expect(dayAfterKey('nope')).toBeNull();
    });

    it('a weekday label on the 25-hour day is still the right weekday', () => {
        const dst = new Date(2026, 9, 24, 12);                       // Sat 24 Oct, the day before the change
        expect(planDayLabel('2026-10-25', dst)).toBe('Sun');
        expect(planDayLabel('2026-10-26', dst)).toBe('Mon');
    });
});

describe('easiestCutLine', () => {
    it('one purchase, or several, in the words of the category', () => {
        expect(stripIsolates(easiestCutLine({ category: 'Food', count: 1, typical: 14 }, 'GBP') ?? ''))
            .toBe('Easiest way: 1 fewer takeaway. You usually spend £14 there.');
        expect(stripIsolates(easiestCutLine({ category: 'Food', count: 2, typical: 9.5 }, 'GBP') ?? ''))
            .toBe('Easiest way: 2 fewer takeaways. You usually spend £9.50 there.');
        expect(stripIsolates(easiestCutLine({ category: 'Shopping', count: 1, typical: 40 }, 'GBP') ?? ''))
            .toBe('Easiest way: 1 fewer shopping trip. You usually spend £40 there.');
        expect(stripIsolates(easiestCutLine({ category: 'Shopping', count: 3, typical: 40 }, 'GBP') ?? ''))
            .toBe('Easiest way: 3 fewer shopping trips. You usually spend £40 there.');
        expect(stripIsolates(easiestCutLine({ category: 'Entertainment', count: 1, typical: 25 }, 'GBP') ?? ''))
            .toBe('Easiest way: 1 fewer night out. You usually spend £25 there.');
        expect(stripIsolates(easiestCutLine({ category: 'Entertainment', count: 2, typical: 25 }, 'GBP') ?? ''))
            .toBe('Easiest way: 2 fewer nights out. You usually spend £25 there.');
    });

    it('no tip when there is no cut, or a category with no wording', () => {
        expect(easiestCutLine(null, 'GBP')).toBeNull();
        expect(easiestCutLine(undefined, 'GBP')).toBeNull();
        expect(easiestCutLine({ category: 'Bills', count: 1, typical: 50 }, 'GBP')).toBeNull();
    });
});
