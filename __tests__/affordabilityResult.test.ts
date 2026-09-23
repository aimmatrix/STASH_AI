/**
 * lib/affordabilityResult.ts — the only place the server's
 * `affordability_result` envelope field is trusted.
 *
 * parseAffordabilityResult: anything malformed, from a future version, or
 * internally inconsistent is null (no card; the verdict is in the prose too).
 * affordabilityCardCopy: one verdict line, one number, at most one reason, and
 * the "Log" button only on a "yes" for a named one-off purchase.
 */
import { affordabilityCardCopy, parseAffordabilityResult, type AffordabilityResultV1 } from '../lib/affordabilityResult';

/** A realistic "yes" for a one-off £60 purchase today, in the DECISIONS shape. */
const base = (over: Record<string, unknown> = {}) => ({
    version: 1,
    verdict: 'yes',
    currency: 'GBP',
    item: 'trainers',
    price: 60,
    per: 'once',
    split_ways: null,
    your_share: null,
    window: 'today',
    window_days: 1,
    window_budget: 80,
    left_after: 20,
    per_day_after: 18.5,
    ceiling: 150,
    next_money_date: '2026-09-30',
    wait_until: null,
    daily_impact: null,
    yearly_cost: null,
    reason_code: 'fits_today',
    ...over,
});

const parsed = (over: Record<string, unknown> = {}) => parseAffordabilityResult(base(over)) as AffordabilityResultV1;

describe('parseAffordabilityResult', () => {
    it('accepts the DECISIONS shape and normalises the currency', () => {
        expect(parseAffordabilityResult(base())).toEqual(base());
        expect(parseAffordabilityResult(base({ currency: ' ngn ' }))?.currency).toBe('NGN');
    });

    it('rejects anything that is not a version-1 object', () => {
        for (const raw of [null, undefined, 'yes', 42, [base()], {}, base({ version: 2 }), base({ version: '1' })]) {
            expect(parseAffordabilityResult(raw)).toBeNull();
        }
    });

    it('rejects unknown enum values', () => {
        expect(parseAffordabilityResult(base({ verdict: 'maybe' }))).toBeNull();
        expect(parseAffordabilityResult(base({ per: 'year' }))).toBeNull();
        expect(parseAffordabilityResult(base({ window: 'tomorrow' }))).toBeNull();
    });

    it('rejects a bad currency or window_days', () => {
        for (const currency of ['', 'POUNDS', '£', 12, null]) {
            expect(parseAffordabilityResult(base({ currency }))).toBeNull();
        }
        for (const window_days of [-1, 1.5, '1', 401, null]) {
            expect(parseAffordabilityResult(base({ window_days }))).toBeNull();
        }
    });

    it('rejects non-finite, string or absurd money, and a non-positive price', () => {
        for (const over of [
            { price: 0 }, { price: -5 }, { price: '60' }, { price: Infinity },
            { per_day_after: NaN }, { ceiling: 1e12 }, { daily_impact: -1 }, { yearly_cost: 'lots' },
            { your_share: 0 },
        ]) {
            expect(parseAffordabilityResult(base(over))).toBeNull();
        }
        // Negative figures are legitimate where money can run out.
        expect(parseAffordabilityResult(base({ left_after: -12, window_budget: -3 }))).not.toBeNull();
    });

    it('rejects impossible dates and a bad split', () => {
        expect(parseAffordabilityResult(base({ next_money_date: '2026-02-30' }))).toBeNull();
        expect(parseAffordabilityResult(base({ wait_until: 'Friday' }))).toBeNull();
        for (const split_ways of [1, 2.5, 0, 51, '3']) {
            expect(parseAffordabilityResult(base({ split_ways }))).toBeNull();
        }
    });

    it('requires a price on a priced verdict, and a ceiling (and no price) on no_price', () => {
        expect(parseAffordabilityResult(base({ price: null }))).toBeNull();
        expect(parseAffordabilityResult(base({ verdict: 'no_price', price: null, ceiling: 40 }))).not.toBeNull();
        expect(parseAffordabilityResult(base({ verdict: 'no_price', price: null, ceiling: null }))).toBeNull();
        expect(parseAffordabilityResult(base({ verdict: 'no_price', price: 60, ceiling: 40 }))).toBeNull();
    });

    it('drops a bad item label or reason code without losing the verdict', () => {
        expect(parseAffordabilityResult(base({ item: 'x'.repeat(81) }))?.item).toBeNull();
        expect(parseAffordabilityResult(base({ item: '   ' }))?.item).toBeNull();
        expect(parseAffordabilityResult(base({ item: 7 }))?.item).toBeNull();
        expect(parseAffordabilityResult(base({ reason_code: null }))?.reason_code).toBe('unknown');
    });

    it('is idempotent, so a reloaded (already parsed) result validates again', () => {
        const once = parseAffordabilityResult(base({ split_ways: 3, your_share: 20 }));
        expect(parseAffordabilityResult(once)).toEqual(once);
    });
});

describe('affordabilityCardCopy', () => {
    it('yes, one-off, named: the daily figure after it, and a Log button for the price', () => {
        expect(affordabilityCardCopy(parsed())).toEqual({
            headline: 'Yes, you can afford it.',
            headlineDate: null,
            amount: 18.5,
            caption: 'a day to spend after this',
            reason: null,
            reasonAmount: null,
            logAmount: 60,
        });
    });

    it('yes without a daily figure falls back to what is left', () => {
        const copy = affordabilityCardCopy(parsed({ per_day_after: null, left_after: 20 }));
        expect(copy.amount).toBe(20);
        expect(copy.caption).toBe('left after this');
    });

    it('no Log button without an item, on a recurring cost, or on anything but yes', () => {
        expect(affordabilityCardCopy(parsed({ item: null })).logAmount).toBeNull();
        expect(affordabilityCardCopy(parsed({ per: 'month', daily_impact: 1.97, yearly_cost: 720 })).logAmount).toBeNull();
        expect(affordabilityCardCopy(parsed({ verdict: 'yes_if' })).logAmount).toBeNull();
        expect(affordabilityCardCopy(parsed({ verdict: 'not_yet', left_after: null })).logAmount).toBeNull();
    });

    it('a split logs and judges the user share, and says so once', () => {
        const copy = affordabilityCardCopy(parsed({ price: 60, split_ways: 3, your_share: 20 }));
        expect(copy.reason).toBe('Your share is {amount}.');
        expect(copy.reasonAmount).toBe(20);
        expect(copy.logAmount).toBe(20);
    });

    it('yes_if with a date names the day to wait for', () => {
        const copy = affordabilityCardCopy(parsed({ verdict: 'yes_if', wait_until: '2026-09-26', reason_code: 'uses_future_days' }));
        expect(copy.headline).toBe('Yes, if you wait until {date}.');
        expect(copy.headlineDate).toBe('2026-09-26');
    });

    it('yes_if without a date asks them to spend less until then', () => {
        const copy = affordabilityCardCopy(parsed({ verdict: 'yes_if', window: 'weekend', wait_until: null }));
        expect(copy.headline).toBe('Yes, if you spend less until then.');
        expect(copy.headlineDate).toBeNull();
    });

    it('not_yet on a one-off shows how far short the window is', () => {
        // The server sends left_after null for not_yet; the gap is price - ceiling.
        const copy = affordabilityCardCopy(parsed({ verdict: 'not_yet', price: 200, left_after: null, per_day_after: null, ceiling: 150 }));
        expect(copy).toMatchObject({ headline: 'Not yet.', amount: 50, caption: 'short right now', logAmount: null });
        // Nothing left at all: short by the whole price.
        expect(affordabilityCardCopy(parsed({ verdict: 'not_yet', price: 200, left_after: null, ceiling: 0 })).amount).toBe(200);
    });

    it('not_yet on a repeat cost shows the daily bite and the yearly cost', () => {
        const copy = affordabilityCardCopy(parsed({
            verdict: 'not_yet', per: 'week', price: 70, daily_impact: 10, yearly_cost: 3640, per_day_after: null, left_after: null,
        }));
        expect(copy).toMatchObject({
            headline: 'Not yet.',
            amount: 10,
            caption: 'a day, more than you have each day',
            reason: 'That is {amount} a year.',
            reasonAmount: 3640,
        });
    });

    it('no_price reports the ceiling for the window, in words that read with the headline', () => {
        const noPrice = (window: string) => affordabilityCardCopy(parsed({ verdict: 'no_price', price: null, ceiling: 40, window }));
        expect(noPrice('weekend')).toMatchObject({ headline: 'You can spend up to', amount: 40, caption: 'this weekend', logAmount: null });
        expect(noPrice('today').caption).toBe('today');
        // purchaseCheck judges an unspecified window as today.
        expect(noPrice('unspecified').caption).toBe('today');
        expect(noPrice('until_next_money').caption).toBe('until your next money');
    });
});
