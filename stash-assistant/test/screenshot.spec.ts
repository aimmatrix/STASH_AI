// Task 13.1, the pure part (src/receipts/screenshot.ts, src/copy/screenshot.ts). The app's tests for lib/scanParsing.ts at 1b789c56
// (__tests__/scanParsing.test.ts: normalizeMerchant, flagDuplicates, the in-batch repeat and row checks of parseScanResult) are ported
// here in minor units, with the chat's own differences tested beside them (see the header of src/receipts/screenshot.ts).
import { describe, expect, it } from 'vitest';
import {
  BATCH_REPEATS_NEED_PICTURES, DUPLICATE_WINDOW_DAYS, MIN_ROW_CONFIDENCE, matchCounted, merchantsLookAlike, normalizeMerchant, rowLabel,
  screenCurrency, screenRows,
} from '../src/receipts/screenshot';
import * as sc from '../src/copy/screenshot';
import { checkMessage } from '../src/copy/format';
import { withCurrency } from '../src/money';
import { addDays } from '../src/clock';
import type { ScreenshotRead, ScreenshotRow } from '../src/media/read';
import type { Txn } from '../src/types';

const TODAY = '2026-11-11'; // a Wednesday
const YDAY = addDays(TODAY, -1);

const R = (merchant: string, pence: number, o: Partial<ScreenshotRow> = {}): ScreenshotRow => ({
  merchant, amountMinor: pence, currency: null, date: TODAY, direction: 'expense', category: 'Food', confidence: 0.9, isSubscription: false, cycle: null, ...o,
});
const read = (rows: ScreenshotRow[], balance: ScreenshotRead['balance'] = null): ScreenshotRead => ({ rows, balance });
const todayOrYesterday = (d: string) => d === TODAY || d === YDAY;
const sort = (rows: ScreenshotRow[], o: { pictures?: number; canLogOn?: (d: string) => boolean } = {}) =>
  screenRows(read(rows), { today: TODAY, capMinor: 100_000_000, pictures: o.pictures ?? 1, canLogOn: o.canLogOn ?? todayOrYesterday });

const txn = (id: string, date: string, pence: number, description: string, o: Partial<Txn> = {}): Txn => ({ id, date, amount: -pence, description, type: 'card', ...o });
const cash = (id: string, date: string, pence: number, description: string): Txn => ({ id, date, amount: -pence, description, type: 'cash_manual' });

describe('ported from the app (lib/scanParsing.ts at 1b789c56)', () => {
  it('normalizeMerchant strips punctuation, case, and collapses whitespace', () => {
    expect(normalizeMerchant('  TESCO-Stores #3492 ')).toBe('tesco stores 3492');
    expect(normalizeMerchant("McDonald's")).toBe('mcdonald s');
  });

  it('merchants look alike by containment of at least 4 letters', () => {
    expect(merchantsLookAlike('tesco', 'tesco stores 3492')).toBe(true);
    expect(merchantsLookAlike('ee', 'ee limited')).toBe(false);
    expect(merchantsLookAlike('', 'tesco')).toBe(false);
  });

  it('drops rows with invalid amounts or missing merchants (here: left out as unclear, and counted)', () => {
    const s = sort([R('Free thing', 0), R('', 500), R('Way too big', 200_000_000), R('Valid', 500)]);
    expect(s.offer.map((r) => r.label)).toEqual(['Valid']);
    expect(s.left.unclear).toBe(3);
  });

  it('exact in-batch repeats across overlapping pictures are one payment', () => {
    const s = sort([R('Pret', 450), R('Pret', 450)], { pictures: BATCH_REPEATS_NEED_PICTURES });
    expect(s.offer).toHaveLength(1);
    expect(s.left.repeat).toBe(1);
  });

  it('flags a row matching a recent payment (amount + similar merchant + within 3 days)', () => {
    const rows = [{ merchant: 'Tesco Stores 3492', amountMinor: 1250, day: YDAY }, { merchant: 'Pret', amountMinor: 999, day: YDAY }];
    expect(matchCounted(rows, [txn('t', YDAY, 1250, 'TESCO')])).toEqual(['same', null]);
  });

  it('does not match when the amount differs or the date is outside the window', () => {
    const rows = [{ merchant: 'Tesco', amountMinor: 1250, day: TODAY }];
    expect(matchCounted(rows, [txn('a', TODAY, 1150, 'TESCO')])).toEqual([null]);
    expect(matchCounted(rows, [txn('b', addDays(TODAY, -(DUPLICATE_WINDOW_DAYS + 1)), 1250, 'TESCO')])).toEqual([null]);
  });

  it('never matches a row against money that came in', () => {
    const rows = [{ merchant: 'Amazon', amountMinor: 5000, day: TODAY }];
    expect(matchCounted(rows, [{ id: 'in', date: TODAY, amount: 5000, description: 'AMAZON', type: 'card' }])).toEqual([null]);
  });
});

describe('where the chat differs from the app (each on the safe side)', () => {
  it('a nearby-day match within 3 days is left out, not just hinted (no review screen to tap)', () => {
    const rows = [{ merchant: 'Tesco', amountMinor: 1250, day: TODAY }];
    expect(matchCounted(rows, [txn('t', addDays(TODAY, -DUPLICATE_WINDOW_DAYS), 1250, 'TESCO STORES 3492')])).toEqual(['same']);
    expect(matchCounted(rows, [txn('t', addDays(TODAY, DUPLICATE_WINDOW_DAYS), 1250, 'TESCO STORES 3492')])).toEqual(['same']);
  });

  it('each counted payment hides at most one row: two coffees on the screen against one logged coffee adds one', () => {
    const rows = [{ merchant: 'Costa', amountMinor: 300, day: TODAY }, { merchant: 'Costa', amountMinor: 300, day: TODAY }];
    expect(matchCounted(rows, [cash('c1', TODAY, 300, 'COSTA')])).toEqual(['same', null]);
  });

  it('two identical rows on ONE picture are two payments', () => {
    const s = sort([R('Costa', 300), R('Costa', 300)], { pictures: 1 });
    expect(s.offer).toHaveLength(2);
    expect(s.left.repeat).toBe(0);
  });

  it('a log the person typed that names no shop, same amount within 3 days: maybe the same (left out); one naming another shop: not a match', () => {
    const rows = [{ merchant: 'Pret A Manger', amountMinor: 1200, day: TODAY }];
    expect(matchCounted(rows, [cash('c', YDAY, 1200, 'LUNCH')])).toEqual(['maybe']);
    expect(matchCounted(rows, [cash('c', YDAY, 1200, 'CASH SPEND')])).toEqual(['maybe']);
    expect(matchCounted(rows, [cash('c', YDAY, 1200, 'WAGAMAMA')])).toEqual([null]);
    // A bank payment at another shop is never a maybe.
    expect(matchCounted(rows, [txn('b', YDAY, 1200, 'WAGAMAMA 123')])).toEqual([null]);
    // A same-shop match is preferred to a maybe, so the maybe stays free for another row.
    const two = [{ merchant: 'Pret A Manger', amountMinor: 1200, day: TODAY }, { merchant: 'Pret A Manger', amountMinor: 1200, day: TODAY }];
    expect(matchCounted(two, [cash('m', TODAY, 1200, 'LUNCH'), txn('p', TODAY, 1200, 'PRET A MANGER 4821')])).toEqual(['same', 'maybe']);
  });

  it('a row with no date, a future date or an impossible date is unclear, never filed under today', () => {
    const s = sort([R('A shop', 100, { date: null }), R('B shop', 200, { date: '2026-11-12' }), R('C shop', 300, { date: '2026-02-30' })]);
    expect(s.offer).toEqual([]);
    expect(s.left.unclear).toBe(3);
  });

  it('money in is never offered; an unknown direction or a low-confidence row is unclear', () => {
    const s = sort([R('Salary', 150_000, { direction: 'income' }), R('Refund', 500, { direction: 'income' }), R('Mystery', 700, { direction: 'unknown' }),
      R('Blurry', 800, { confidence: MIN_ROW_CONFIDENCE - 0.01 }), R('Pret', 450)]);
    expect(s.offer.map((r) => [r.label, r.amountMinor])).toEqual([['Pret', 450]]);
    expect(s.left).toMatchObject({ money_in: 2, unclear: 2 });
  });

  it('bills, subscriptions, rent and savings are left out (the plan already holds bills)', () => {
    const s = sort([R('Netflix', 1099, { category: 'Subscriptions' }), R('Landlord', 65_000, { category: 'Housing' }), R('PureGym', 2499, { category: 'Health', isSubscription: true }),
      R('Savings pot', 5000, { category: 'Savings' }), R('Tesco', 1520)]);
    expect(s.offer.map((r) => r.label)).toEqual(['Tesco']);
    expect(s.left.bill).toBe(4);
    expect(s.savings).toBe(true);
  });

  it("a day the spend rule does not add to is left out and counted (the router's rule decides)", () => {
    const s = sort([R('Tesco', 1520, { date: addDays(TODAY, -2) }), R('Pret', 450, { date: YDAY }), R('Costa', 300)], { canLogOn: (d) => d === TODAY });
    expect(s.offer.map((r) => r.label)).toEqual(['Costa']);
    expect(s.left.other_day).toBe(2);
  });

  it('a label that looks like a person or holds a card number is not kept as the name', () => {
    expect(rowLabel('Tesco')).toBe('Tesco');
    expect(rowLabel('John Smith')).toBe('bank payment');
  });
});

describe('the screen currency', () => {
  it("a row or the balance in the other currency refuses the screen; no code printed is the account's", () => {
    expect(screenCurrency(read([R('Tesco', 1520)]), 'GBP')).toBeNull();
    expect(screenCurrency(read([R('Tesco', 1520, { currency: 'GBP' })]), 'GBP')).toBeNull();
    expect(screenCurrency(read([R('Shoprite', 840_000, { currency: 'NGN' }), R('Uber', 300_000, { currency: 'NGN' })]), 'GBP')).toEqual({ code: 'NGN', amountMinor: 1_140_000 });
    expect(screenCurrency(read([R('Tesco', 1520)], { amountMinor: 50_000, currency: 'NGN' }), 'GBP')).toEqual({ code: 'NGN', amountMinor: 0 });
    expect(screenCurrency(read([R('Target', 2000, { currency: 'USD' })]), 'GBP')).toEqual({ code: 'USD', amountMinor: 2000 });
  });
});

describe('the words', () => {
  const left = (o: Partial<sc.LeftOutCounts['left']> = {}) => ({ money_in: 0, unclear: 0, bill: 0, other_day: 0, repeat: 0, ...o });
  const ok = (text: string, kind: 'reply' | 'question' = 'reply') => {
    expect(checkMessage(text, kind), text).toEqual([]);
    expect((text.match(/\?/g) ?? []).length, text).toBeLessThanOrEqual(1);
  };

  it('the one question, as the brief has it', () => {
    const t = sc.screenshotAsk({ count: 6, total: 8420, days: ['2026-11-09', '2026-11-10', TODAY], today: TODAY, leftOut: '' });
    expect(t).toBe('I read 6 payments, £84.20, Mon to Wed. Add them?');
    ok(t, 'question');
    const lo = sc.leftOutWords({ counted: 2, maybe: 0, left: left({ money_in: 1 }), savings: false });
    const t2 = sc.screenshotAsk({ count: 1, total: 450, days: [YDAY, TODAY], today: TODAY, leftOut: lo });
    expect(t2).toBe('I read 1 payment, £4.50, yesterday and today. I left out 2 already counted and money coming in. Add it?');
    ok(t2, 'question');
  });

  it('every reason left out is named', () => {
    expect(sc.leftOutWords({ counted: 0, maybe: 0, left: left(), savings: false })).toBe('');
    expect(sc.leftOutWords({ counted: 2, maybe: 1, left: left({ other_day: 1, bill: 1, unclear: 2, money_in: 3 }), savings: false }))
      .toBe("2 that may already be counted, 1 from another day, 1 bill, 2 I couldn't read clearly and money coming in");
    expect(sc.leftOutWords({ counted: 0, maybe: 0, left: left({ other_day: 3, bill: 2 }), savings: true })).toBe('3 from other days and 2 bills or savings');
  });

  it('naira is shown in whole naira', () => {
    expect(withCurrency('NGN', () => sc.screenshotAsk({ count: 2, total: 1_250_050, days: [TODAY], today: TODAY, leftOut: '' })))
      .toBe('I read 2 payments, ₦12,501, today. Add them?');
  });

  it('every fixed line is kind, short and has at most one question', () => {
    for (const t of [sc.SCREENSHOT_EMPTY_LINE, sc.SCREENSHOT_LINKED_LINE, sc.SCREENSHOT_RELINK_LINE, sc.SCREENSHOT_NOTHING_LEFT_LINE, sc.SCREENSHOT_NOT_ADDED_LINE,
      sc.screenshotOtherCurrency({ code: 'USD', mine: 'GBP' }), sc.screenshotCaptionNotRead({ amounts: [400] }), sc.screenshotCaptionNotRead({ amounts: [400, 500] }),
      sc.screenshotNothingNew({ leftOut: '2 already counted and money coming in' }),
      sc.screenshotAdded({ count: 3, total: 2470, countedSince: 1, otherDay: 2, figure: '£20 left for today.' }),
      sc.screenshotNothingLeft({ countedSince: 0, otherDay: 1 }), sc.screenshotNothingLeft({ countedSince: 0, otherDay: 2 }),
      sc.screenshotNothingLeft({ countedSince: 2, otherDay: 1 }),
      sc.screenshotUndone({ count: 1, total: 450, figure: '£20 left to spend today.' })]) ok(t);
    expect(sc.screenshotUndone({ count: 1, total: 450, figure: 'X' })).toBe('Removed the payment from your screenshot, £4.50. X');
  });

  it('rows not added at the yes are each said as what they are: counted since, or from another day now (rework finding 1)', () => {
    const add = (countedSince: number, otherDay: number) => sc.screenshotAdded({ count: 2, total: 1820, countedSince, otherDay, figure: 'X' });
    expect(add(0, 0)).toBe('Added 2 payments, £18.20. X');
    expect(add(1, 0)).toBe('Added 2 payments, £18.20. 1 was counted since, so I left it out. X');
    expect(add(0, 1)).toBe('Added 2 payments, £18.20. 1 is from another day now, so I left it out. X');
    expect(add(1, 2)).toBe('Added 2 payments, £18.20. 1 was counted since and 2 are from another day now, so I left them out. X');
    expect(sc.screenshotNothingLeft({ countedSince: 2, otherDay: 0 })).toBe(sc.SCREENSHOT_NOTHING_LEFT_LINE);
    expect(sc.screenshotNothingLeft({ countedSince: 0, otherDay: 1 })).toBe("That one's from another day now, so I haven't added it. I only add today's and yesterday's spending.");
    expect(sc.screenshotNothingLeft({ countedSince: 1, otherDay: 1 })).toBe("1 was counted since and 1 is from another day now, so I haven't added anything.");
  });
});
