/**
 * __tests__/chatAmounts.test.ts
 *
 * Currency detection for AI chat replies (inline highlight + headline chip).
 */
import { parseAmountSegments, pickHeadlineAmount } from '../lib/chatAmounts';

describe('parseAmountSegments', () => {
    it('flags a symbol-prefixed amount', () => {
        const segs = parseAmountSegments('could save you £150 this week');
        expect(segs.filter((s) => s.isAmount).map((s) => s.text)).toEqual(['£150']);
    });

    it('handles thousands separators and decimals', () => {
        const segs = parseAmountSegments('total is $1,200.50 now');
        expect(segs.find((s) => s.isAmount)?.text).toBe('$1,200.50');
    });

    it('does NOT flag plain numbers (durations, counts)', () => {
        const segs = parseAmountSegments('in the next 48h or 2 weeks, 4 members');
        expect(segs.some((s) => s.isAmount)).toBe(false);
    });

    it('detects amount-then-ISO-code', () => {
        const segs = parseAmountSegments('save 150 USD this month');
        expect(segs.find((s) => s.isAmount)?.text).toBe('150 USD');
    });

    it('finds multiple amounts in order', () => {
        const segs = parseAmountSegments('£10 here and €20 there');
        expect(segs.filter((s) => s.isAmount).map((s) => s.text)).toEqual(['£10', '€20']);
    });

    it('returns the whole string as one non-amount segment when none found', () => {
        expect(parseAmountSegments('hello team')).toEqual([{ text: 'hello team', isAmount: false }]);
    });

    it('does not break on a multi-char currency fallback symbol', () => {
        // "CHF " must not pollute the char class and start matching bare letters.
        const segs = parseAmountSegments('the plan costs money', 'CHF ');
        expect(segs.some((s) => s.isAmount)).toBe(false);
    });
});

describe('pickHeadlineAmount', () => {
    it('returns the first amount, mint tone, for a saving', () => {
        expect(pickHeadlineAmount('could save you £150')).toEqual({ display: '£150', tone: 'mint' });
    });

    it('marks an added cost as amber', () => {
        expect(pickHeadlineAmount('adding the extra £200 to the goal')?.tone).toBe('amber');
    });

    it('treats a leading + as amber', () => {
        expect(pickHeadlineAmount('budget +$50')?.tone).toBe('amber');
    });

    it('returns null when there is no amount', () => {
        expect(pickHeadlineAmount('no money mentioned here')).toBeNull();
    });
});
