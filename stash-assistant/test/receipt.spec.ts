// Task 10.3, the pure part (src/receipts/receipt.ts). The first two blocks are the app's own cases at 1b789c56
// (__tests__/receiptScanInclusiveVat.test.ts and __tests__/splitMath.test.ts reconcileReceipt), written in minor units (pence) as the
// port works in them. The OMR (3-decimal) cases are left out: this service has GBP and NGN only.
import { describe, expect, it } from 'vitest';
import {
  basketFromReceipt, checkReceipt, detectMissingTax, isProductLine, keepBasket, loyaltySchemeOf, MAX_BASKETS_KEPT, productLines,
  receiptDay, reconcileReceipt, resolveAddedTax,
} from '../src/receipts/receipt';
import type { ReceiptRead } from '../src/media/read';
import type { Basket } from '../src/types';

const p = (pounds: number) => Math.round(pounds * 100);

describe('resolveAddedTax (app cases, in pence)', () => {
  const at = (o: { itemsSum: number; tax: number; service?: number; discount?: number; total: number; rows?: number }) =>
    resolveAddedTax({ service: 0, discount: 0, ...o });

  it('drops a VAT line when the items already reach the printed total (inclusive)', () => {
    expect(at({ itemsSum: p(60), tax: p(10), total: p(60) })).toBe(0);
  });
  it('keeps a VAT line when the receipt only balances with it (added on top)', () => {
    expect(at({ itemsSum: p(50), tax: p(10), total: p(60) })).toBe(p(10));
  });
  it('accounts for service and discount before deciding', () => {
    expect(at({ itemsSum: p(50), tax: p(10), service: p(5), discount: p(5), total: p(50) })).toBe(0);
    expect(at({ itemsSum: p(50), tax: p(10), service: p(5), discount: 0, total: p(65) })).toBe(p(10));
  });
  it('keeps the tax when there is no printed total to check against', () => {
    expect(at({ itemsSum: p(50), tax: p(10), total: 0 })).toBe(p(10));
  });
  it('keeps the tax when neither reading reconciles', () => {
    expect(at({ itemsSum: p(196), tax: p(10), total: p(200) })).toBe(p(10));
  });
  it('tolerates a couple of pence of rounding on an inclusive receipt', () => {
    expect(at({ itemsSum: p(59.99), tax: p(10), total: p(60) })).toBe(0);
  });
  it('keeps the tax on a tie rather than silently dropping a real charge', () => {
    expect(at({ itemsSum: p(55), tax: p(10), total: p(60) })).toBe(p(10));
  });
  it('drops inclusive VAT on a long till roll despite more than 2p of OCR noise', () => {
    expect(at({ itemsSum: p(59.95), tax: p(10), total: p(60), rows: 40 })).toBe(0);
  });
  it('scales the window one minor unit per row, and stops there', () => {
    expect(at({ itemsSum: p(59.9), tax: p(10), total: p(60), rows: 10 })).toBe(0);
    expect(at({ itemsSum: p(59.89), tax: p(10), total: p(60), rows: 10 })).toBe(p(10));
    expect(at({ itemsSum: p(59.9), tax: p(10), total: p(60), rows: 3 })).toBe(p(10));
  });
  it('floors the window at two minor units for a one- or two-row receipt', () => {
    expect(at({ itemsSum: p(59.98), tax: p(10), total: p(60), rows: 1 })).toBe(0);
    expect(at({ itemsSum: p(59.97), tax: p(10), total: p(60), rows: 1 })).toBe(p(10));
  });
  it('ceilings the window at 50 minor units so a huge roll cannot swallow a charge', () => {
    expect(at({ itemsSum: p(59.5), tax: p(10), total: p(60), rows: 400 })).toBe(0);
    expect(at({ itemsSum: p(59.49), tax: p(10), total: p(60), rows: 400 })).toBe(p(10));
  });
  it('never drops a tax that was genuinely added on top, at any row count', () => {
    for (const rows of [1, 5, 40, 200, 5000]) expect(at({ itemsSum: p(50), tax: p(4), total: p(54), rows })).toBe(p(4));
  });
  it('keeps an absurd tax that exceeds the total, and a tax against a negative total', () => {
    expect(at({ itemsSum: p(60), tax: p(100), total: p(60) })).toBe(p(100));
    expect(at({ itemsSum: p(50), tax: p(10), total: -p(60) })).toBe(p(10));
  });
  it('clamps a negative discount instead of letting it fake a balance', () => {
    expect(at({ itemsSum: p(50), tax: p(10), discount: -p(10), total: p(60) })).toBe(p(10));
  });
  it('keeps the tax when no line items were read, and treats a non-finite figure as zero', () => {
    expect(at({ itemsSum: 0, tax: p(10), total: p(10), rows: 0 })).toBe(p(10));
    expect(at({ itemsSum: NaN, tax: p(10), total: p(60) })).toBe(p(10));
  });
});

describe('detectMissingTax (app cases, in pence)', () => {
  const at = (o: { itemsSum: number; tax?: number; service?: number; discount?: number; total: number; rows?: number }) =>
    detectMissingTax({ tax: 0, service: 0, discount: 0, ...o });
  it('reports the shortfall on a receipt whose tax line was read as zero', () => {
    expect(at({ itemsSum: p(50), total: p(54), rows: 5 })).toBe(p(4));
  });
  it('stays quiet when the rows reach the total, or a tax row was read', () => {
    expect(at({ itemsSum: p(54), total: p(54), rows: 5 })).toBe(0);
    expect(at({ itemsSum: p(50), tax: p(4), total: p(54), rows: 5 })).toBe(0);
  });
  it('does not dress ordinary OCR rounding up as tax', () => {
    expect(at({ itemsSum: p(59.97), total: p(60), rows: 40 })).toBe(0);
  });
  it('refuses a gap too large to be a tax rate', () => {
    expect(at({ itemsSum: p(50), total: p(200), rows: 5 })).toBe(0);
  });
  it('accounts for service and a clamped negative discount', () => {
    expect(at({ itemsSum: p(46), service: p(4), total: p(54), rows: 5 })).toBe(p(4));
    expect(at({ itemsSum: p(50), discount: -p(4), total: p(54), rows: 5 })).toBe(p(4));
  });
  it('stays quiet on a negative total or an empty item list', () => {
    expect(at({ itemsSum: p(50), total: -p(54) })).toBe(0);
    expect(at({ itemsSum: 0, total: p(54) })).toBe(0);
  });
});

describe('reconcileReceipt (app cases, in pence)', () => {
  it('spec example: £50+£25+£10 items + £14 service = £99 vs stated £100: remainder £1, not reconciled', () => {
    const res = reconcileReceipt([
      { kind: 'item', lineTotal: p(50) }, { kind: 'item', lineTotal: p(25) }, { kind: 'item', lineTotal: p(10) }, { kind: 'service', lineTotal: p(14) },
    ], p(100));
    expect(res).toEqual({ itemsSum: p(85), computedTotal: p(99), remainder: p(1), reconciled: false });
  });
  it('exact match: reconciled, remainder 0', () => {
    const res = reconcileReceipt([{ kind: 'item', lineTotal: p(30) }, { kind: 'tax', lineTotal: p(6) }, { kind: 'discount', lineTotal: p(6) }], p(30));
    expect(res).toMatchObject({ computedTotal: p(30), remainder: 0, reconciled: true });
  });
  it('the tolerance is the app\'s 1p: 1p off reconciles, 2p off does not', () => {
    expect(reconcileReceipt([{ kind: 'item', lineTotal: 999 }], 1000).reconciled).toBe(true);
    expect(reconcileReceipt([{ kind: 'item', lineTotal: 998 }], 1000).reconciled).toBe(false);
  });
});

// ---- the assistant's own rules -----------------------------------------------------------------------------------------------

function read(o: Partial<ReceiptRead> & { lines: ReceiptRead['lines'] }): ReceiptRead {
  return { merchant: 'Tesco', currency: 'GBP', date: '2026-11-09', totalMinor: 0, taxMinor: 0, serviceMinor: 0, discountMinor: 0, loyaltyScheme: null, ...o };
}
const line = (name: string, total: number, o: { qty?: number; unit?: number | null; loyalty?: number } = {}) =>
  ({ name, qty: o.qty ?? 1, unitMinor: o.unit === undefined ? total : o.unit, lineTotalMinor: total, loyaltyDiscountMinor: o.loyalty ?? 0 });
const CAP = 100_000_000;

describe('checkReceipt: counts only when it adds up', () => {
  it('Clubcard savings in `discount` reconcile; the same savings given only per line reconcile too', () => {
    const lines = [line('Milk 2.272L', 165, { loyalty: 40 }), line('Bread 800g', 140), line('Chicken 650g', 550, { loyalty: 100 })];
    expect(checkReceipt(read({ lines, totalMinor: 715, discountMinor: 140 }), { amountCapMinor: CAP })).toMatchObject({ ok: true, discountMinor: 140 });
    expect(checkReceipt(read({ lines, totalMinor: 715, discountMinor: 0 }), { amountCapMinor: CAP })).toMatchObject({ ok: true, discountMinor: 140 });
    // Other discounts in `discount`, loyalty only per line: both together.
    expect(checkReceipt(read({ lines, totalMinor: 665, discountMinor: 50 }), { amountCapMinor: CAP })).toMatchObject({ ok: true, discountMinor: 190 });
  });

  it('a VAT line printed for information is not added on top; one really added is', () => {
    const lines = [line('Chicken Caesar Baguette', 525), line('Flat White', 310)];
    expect(checkReceipt(read({ lines, totalMinor: 835, taxMinor: 139 }), { amountCapMinor: CAP })).toMatchObject({ ok: true, addedTaxMinor: 0 });
    expect(checkReceipt(read({ lines, totalMinor: 974, taxMinor: 139 }), { amountCapMinor: CAP })).toMatchObject({ ok: true, addedTaxMinor: 139 });
  });

  it('refuses: lines that do not meet the total, a tax-shaped gap with no tax line, nothing read, a total over the cap', () => {
    expect(checkReceipt(read({ lines: [line('Milk', 165), line('Bread', 140)], totalMinor: 999 }), { amountCapMinor: CAP })).toEqual({ ok: false, why: 'not_reconciled' });
    expect(checkReceipt(read({ lines: [line('Steak', 2000), line('Wine', 3000)], totalMinor: 5400 }), { amountCapMinor: CAP })).toEqual({ ok: false, why: 'missing_tax' });
    expect(checkReceipt(read({ lines: [], totalMinor: 0 }), { amountCapMinor: CAP })).toEqual({ ok: false, why: 'empty' });
    expect(checkReceipt(read({ lines: [line('Car', 200_000_000)], totalMinor: 200_000_000 }), { amountCapMinor: CAP })).toEqual({ ok: false, why: 'too_large' });
  });
});

describe('product lines, the basket and its limit', () => {
  it('leaves out totals, points, card and VAT lines, and a name the book refuses; keeps a product called "Total"', () => {
    for (const s of ['Clubcard points 15', 'SUBTOTAL', 'Change due', 'Card ending 1234', 'VAT @ 20%', 'Clubcard Price saving', 'Visa contactless', 'Balance to pay']) {
      expect(isProductLine(s), s).toBe(false);
    }
    for (const s of ['Fage Total 0% Yoghurt 500g', 'Semi Skimmed Milk 2.272L', 'Cashews 200g']) expect(isProductLine(s), s).toBe(true);
    const out = productLines(read({ lines: [line('Milk 1L', 100), line('Call 07700 900123', 100), line('Clubcard points', 0)] }));
    expect(out.map((l) => l.label)).toEqual(['Milk 1L']);
  });

  it('a price for one only when certain: two of a kind divide; a weighed item has none', () => {
    const out = productLines(read({ lines: [
      line('Heinz Beans 4x415g', 440, { qty: 2, unit: 220, loyalty: 60 }), line('Bananas Loose', 70, { qty: 0.87, unit: 80 }),
      line('Odd 3 pack', 100, { qty: 3, unit: null }),
    ] }));
    expect(out.map((l) => [l.itemKey, l.unitMinor, l.loyaltyUnitMinor])).toEqual([
      ['heinz beans 4x415g', 220, 190], ['bananas loose', null, null], ['odd 3pack', null, null],
    ]);
  });

  it('a loyalty scheme counts only on its own shop\'s receipt', () => {
    expect(loyaltySchemeOf('Clubcard', 'TESCO')).toBe('clubcard');
    expect(loyaltySchemeOf('Tesco Clubcard', 'SAINSBURYS')).toBeNull();
    expect(loyaltySchemeOf('Nectar', 'SAINSBURYS')).toBe('nectar');
    expect(loyaltySchemeOf(null, 'TESCO')).toBeNull();
  });

  it('the receipt day: its printed date up to today, else today', () => {
    expect(receiptDay(read({ lines: [], date: '2026-11-08' }), '2026-11-09')).toBe('2026-11-08');
    expect(receiptDay(read({ lines: [], date: '2026-11-10' }), '2026-11-09')).toBe('2026-11-09');
    expect(receiptDay(read({ lines: [], date: null }), '2026-11-09')).toBe('2026-11-09');
    expect(receiptDay(read({ lines: [], date: '2024-01-01' }), '2026-11-09')).toBe('2026-11-09');
  });

  it(`keeps at most MAX_BASKETS_KEPT (${MAX_BASKETS_KEPT}) baskets, dropping the oldest`, () => {
    let list: Basket[] | undefined;
    for (let n = 0; n < MAX_BASKETS_KEPT + 5; n += 1) {
      list = keepBasket(list, basketFromReceipt({ id: `b${n}`, shop: 'Tesco', shopKey: 'TESCO', day: '2026-11-09', currency: 'GBP', totalMinor: 100 + n, lines: [], at: '' }));
    }
    expect(list).toHaveLength(MAX_BASKETS_KEPT);
    expect(list![0].id).toBe('b5');
    expect(list!.at(-1)!.id).toBe(`b${MAX_BASKETS_KEPT + 4}`);
  });
});

describe('the words (src/copy/receipt.ts)', () => {
  it('every line is short, kind and has at most one question mark', async () => {
    const { checkMessage } = await import('../src/copy/format');
    const rc = await import('../src/copy/receipt');
    const lines = [
      rc.PHOTO_OTHER_LINE, rc.SCREENSHOT_NOT_YET_LINE, rc.RECEIPT_NOT_RECONCILED_LINE, rc.RECEIPT_NOT_ADDED_LINE, rc.PHOTO_DURING_SIGNUP_LINE,
      rc.receiptOtherCurrency({ code: 'EUR', mine: 'GBP' }), rc.receiptLinked({ shop: 'Tesco', count: 6, total: 1520, from: 'bank' }),
      rc.receiptLinked({ shop: null, count: 1, total: 1520, from: 'cash' }), rc.receiptAnswersBasket({ shop: 'Tesco', count: 6, total: 1520 }),
      rc.receiptAddAsk({ shop: 'Tesco', count: 6, total: 1520, when: 'yesterday' }), rc.receiptKeptOnly({ shop: null, count: 2 }),
      rc.receiptAlreadyHave({ shop: 'Tesco' }), rc.receiptBankCameIn({ total: 1520 }), rc.receiptAlreadyCounted({ total: 1520 }),
      rc.receiptCashAsk({ shop: 'Tesco', count: 6, total: 1520, what: 'taxi' }), rc.receiptCashAsk({ shop: null, count: 1, total: 1520, what: null }),
      rc.receiptCashLinked(), rc.captionNotRead({ amounts: [400] }), rc.captionNotRead({ amounts: [400, 250] }),
    ];
    for (const l of lines) {
      expect(checkMessage(l, 'reply'), l).toEqual([]);
      expect((l.match(/\?/g) ?? []).length, l).toBeLessThanOrEqual(1);
    }
  });
});

describe('tidyLabel refuses personal text (rework finding 3)', async () => {
  const { tidyLabel } = await import('../src/prices/book');
  it('masked numbers, lines about a person or the sale, and bare names are refused; products stay', () => {
    for (const s of ['Clubcard 634004XXXXXX4821', 'Card ****4821', 'Customer Ammad Khan', 'Member 1234', 'Served by Sarah', 'Cashier 12', 'Operator Dave',
      'Table 4', 'Ref 4821', 'No. 4821', 'Receipt no 1234', 'Transaction 99', 'Sarah Jones', 'AMMAD KHAN', 'Mary Ann Smith']) {
      expect(tidyLabel(s), s).toBeNull();
    }
    for (const s of ['Semi Skimmed Milk 2.272L', 'Hovis Bread', 'Flat White', 'Coca Cola', 'Table Salt', 'Heinz Baked Beans 4x415g', 'Free Range Eggs']) {
      expect(tidyLabel(s), s).toBe(s);
    }
  });
});
