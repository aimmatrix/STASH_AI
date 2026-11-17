// Reading a receipt (task 10.3): the pure part. Does the receipt add up, which lines are products, what goes in the person's basket
// and what goes to the shared price book. No state is read or written here (brain/receiptTurn.ts does that), no model is called.
//
// PORTED from the app at 1b789c56 (the pure parts only, in integer minor units instead of major-unit floats):
//   lib/receiptScan.ts   resolveAddedTax, detectMissingTax (and their row-noise window)
//   lib/splitMath.ts     reconcileReceipt (RECONCILE_EPSILON 0.01 = 1 minor unit here)
// The app's tests for them are ported in test/receipt.spec.ts. The OMR (3-decimal) cases are not: this service has GBP and NGN only,
// both 2 decimals, and every amount here is already in minor units (media/read.ts toMinor).
//
// Rule 9: these are figures the picture SAYS. The check below only decides whether the receipt is believable (two readings of the same
// picture, the lines and the printed total, agree). Nothing here changes the week, the day or a logged amount; a receipt's total is
// only ever logged after the person says yes to it (receiptTurn.ts), and a bank payment's amount stays the truth.
import type { Basket, BasketItem, CurrencyCode, IsoDay, LoyaltyScheme, Pence } from '../types';
import { noPlaceholder, type ReceiptLine, type ReceiptRead } from '../media/read';
import { addDays } from '../clock';
import { itemKeyOf, mainShopKeyOf, tidyOwnLabel } from '../prices/book';

// ---- the app's tax rules (lib/receiptScan.ts at 1b789c56) ---------------------------------------------------------------------

/** All amounts in minor units. `rows` = the number of item rows read (more rows = more places for a misread digit). */
export interface TaxBalanceInput {
  itemsSum: number;
  tax: number;
  service: number;
  discount: number;
  total: number;
  rows?: number;
}

const num = (v: number | undefined): number => (Number.isFinite(v) ? (v as number) : 0);
const units = (v: number | undefined): number => Math.round(num(v));

/** Rows-worth of OCR noise, in minor units: one per row, floor 2, ceiling 50 (the app's rule). */
const rowNoiseUnits = (rows: number): number => Math.min(Math.max(Math.round(rows), 2), 50);

/** The window never reaches half the tax itself, so a tax really added on top can never be dropped. */
function balanceToleranceUnits(taxUnits: number, rows: number): number {
  return Math.min(rowNoiseUnits(rows), Math.floor(taxUnits / 2));
}

/**
 * The tax that was ADDED on top of the items (0 for a VAT line printed for information only: UK receipts print VAT-inclusive prices and
 * then "VAT @20% £4.20"). The tax is dropped only when the receipt balances WITHOUT it and that reading beats the with-tax one; when
 * neither reading reconciles the tax is kept, so the reconcile check shows the gap instead of hiding a real charge.
 */
export function resolveAddedTax(input: TaxBalanceInput): number {
  const tax = units(input.tax);
  const total = units(input.total);
  if (tax <= 0 || total <= 0) return Math.max(0, tax);
  // A tax larger than the whole bill is a misread, not evidence of inclusive VAT: keep it and let the reconcile check refuse it.
  if (tax > total) return tax;
  // discount is contracted to be positive; a negative one is a misread and would fake a balance.
  const withoutTax = units(input.itemsSum) + units(input.service) - Math.max(0, units(input.discount));
  const fitsWithout = Math.abs(withoutTax - total);
  const fitsWith = Math.abs(withoutTax + tax - total);
  const eps = balanceToleranceUnits(tax, num(input.rows));
  return fitsWithout <= eps && fitsWithout < fitsWith ? 0 : tax;
}

/**
 * The mirror: no tax line was read, but the rows fall short of the printed total by a tax-shaped amount (more than the row noise, at
 * most 35% of the total). Returns that shortfall in minor units, else 0. The app offered it to the person as "add as tax". A receipt
 * with a missing tax does NOT reconcile on its own (checkReceipt says 'missing_tax'); run 8 (question 132) asks the person the app's
 * way, "Add the £2.00 as tax?" (receiptTurn.ts, missingTaxGap below), and only their yes keeps it.
 */
export function detectMissingTax(input: TaxBalanceInput): number {
  const total = units(input.total);
  const itemsSum = units(input.itemsSum);
  if (units(input.tax) > 0 || total <= 0 || itemsSum <= 0) return 0;
  const withoutTax = itemsSum + units(input.service) - Math.max(0, units(input.discount));
  const shortfall = total - withoutTax;
  if (shortfall <= 0) return 0;
  if (shortfall <= rowNoiseUnits(num(input.rows))) return 0;
  if (shortfall > total * 0.35) return 0;
  return shortfall;
}

// ---- the app's reconcile (lib/splitMath.ts at 1b789c56) -----------------------------------------------------------------------

/** The app's RECONCILE_EPSILON (0.01 of a pound) in minor units: the lines must meet the printed total to within 1p / ₦0.01. */
export const RECONCILE_TOLERANCE_MINOR = 1;

export type LineItemKind = 'item' | 'tax' | 'service' | 'discount';
export interface ReconcileItem { kind: LineItemKind; lineTotal: number }
export interface ReconcileResult { itemsSum: number; computedTotal: number; remainder: number; reconciled: boolean }

/**
 * computedTotal = Σ item + Σ tax + Σ service − Σ discount; remainder = statedTotal − computedTotal (positive: the bill is higher than
 * the lines explain). Reconciled when |remainder| ≤ RECONCILE_TOLERANCE_MINOR.
 */
export function reconcileReceipt(items: readonly ReconcileItem[], statedTotal: number): ReconcileResult {
  const sum = (kind: LineItemKind) => items.filter((i) => i.kind === kind).reduce((s, i) => s + units(i.lineTotal), 0);
  const itemsSum = sum('item');
  const computedTotal = itemsSum + sum('tax') + sum('service') - sum('discount');
  const remainder = units(statedTotal) - computedTotal;
  return { itemsSum, computedTotal, remainder, reconciled: Math.abs(remainder) <= RECONCILE_TOLERANCE_MINOR };
}

// ---- the assistant's check ----------------------------------------------------------------------------------------------------

export type ReceiptRefusal =
  | 'empty'          // no lines or no total (the prompt's own "unreadable" answer)
  | 'too_large'      // a total above the most Stash logs in one go: a misread
  | 'missing_tax'    // the rows are short of the total by a tax-shaped amount and no tax line was read (detectMissingTax)
  | 'not_reconciled';

export type ReceiptCheck =
  | {
    ok: true;
    /** The tax added on top (0 for inclusive VAT), the discount reading that reconciled, and the sum of the item lines. */
    addedTaxMinor: Pence; discountMinor: Pence; itemsSumMinor: Pence; remainderMinor: number;
  }
  | { ok: false; why: ReceiptRefusal };

/**
 * Does this receipt add up? The lines, less discounts, plus added tax and service, must equal the printed total within
 * RECONCILE_TOLERANCE_MINOR. FAIL-SAFE (what a picture says): anything not sure is refused and nothing is kept.
 *
 * Discount readings: the prompt asks for `discount` to include the loyalty savings, and for each line's loyalty saving apart. A model
 * that filled only the per-line savings (discount 0), or only the other discounts, gives a second reading: the per-line savings, or
 * both together. Each reading must still reconcile on its own, against the printed total, so the check is not weakened: a reading is
 * an alternative the receipt itself printed, never a figure made to fit.
 */
export function checkReceipt(r: ReceiptRead, o: { amountCapMinor: Pence }): ReceiptCheck {
  if (r.lines.length === 0 || r.totalMinor <= 0) return { ok: false, why: 'empty' };
  if (r.totalMinor > o.amountCapMinor) return { ok: false, why: 'too_large' };
  const itemsSum = r.lines.reduce((s, l) => s + l.lineTotalMinor, 0);
  const loyaltySum = r.lines.reduce((s, l) => s + l.loyaltyDiscountMinor, 0);
  const readings = [r.discountMinor];
  if (loyaltySum > 0 && r.discountMinor === 0) readings.push(loyaltySum);
  if (loyaltySum > 0 && r.discountMinor > 0 && r.discountMinor !== loyaltySum) readings.push(r.discountMinor + loyaltySum);
  let missing = false;
  for (const discount of readings) {
    const base = { itemsSum, tax: r.taxMinor, service: r.serviceMinor, discount, total: r.totalMinor, rows: r.lines.length };
    const tax = resolveAddedTax(base);
    const rec = reconcileReceipt([
      { kind: 'item', lineTotal: itemsSum }, { kind: 'tax', lineTotal: tax }, { kind: 'service', lineTotal: r.serviceMinor },
      { kind: 'discount', lineTotal: discount },
    ], r.totalMinor);
    if (rec.reconciled) return { ok: true, addedTaxMinor: tax, discountMinor: discount, itemsSumMinor: itemsSum, remainderMinor: rec.remainder };
    if (detectMissingTax(base) > 0) missing = true;
  }
  return { ok: false, why: missing ? 'missing_tax' : 'not_reconciled' };
}

/** A receipt the lines fall short of by a tax-shaped gap (question 132): the gap, and what the lines come to without it. */
/**
 * Hardening round 4 (rig R3-T3 PHOTO-6: a blurred Tesco £15.20 receipt was offered as "Morrisons £14.85"): rules, before any read is
 * offered. The shop's name must not be reported illegible (nor the read unclear); with no item lines the total must be labelled as
 * the total; and the total must be the largest money figure on the receipt (its lines and the largest amount the model saw), unless it
 * is labelled as the total. The item lines adding up to the total is checkReceipt's (within RECONCILE_TOLERANCE_MINOR, or the one tax
 * question). False: "I couldn't read that clearly…" and nothing is offered or kept.
 */
export function receiptLegible(r: ReceiptRead): boolean {
  if (r.clear === false || r.shopLegible === false) return false;
  const labelled = r.totalLabelled === true;
  // (Nothing read at all, the prompt's own "unreadable" answer, is checkReceipt's 'empty' refusal, as before.)
  if (r.lines.length === 0) return r.totalMinor <= 0 || labelled;
  const largest = Math.max(r.largestMinor ?? 0, ...r.lines.map((l) => l.lineTotalMinor));
  return labelled || largest <= r.totalMinor;
}

export interface MissingTax {
  /** The tax-shaped shortfall (detectMissingTax). */
  gapMinor: Pence;
  /** What the lines come to (items + service − discount): the printed total less the gap. */
  itemsMinor: Pence;
}

/**
 * The tax-shaped gap of a receipt that checkReceipt refused as 'missing_tax', or null for any other receipt. Tried over the same
 * discount readings as checkReceipt, in the same order; the first reading with a tax-shaped gap is the one offered. By construction the
 * lines plus that gap meet the printed total exactly, so a yes makes the receipt add up; nothing is guessed beyond the one tax line.
 */
export function missingTaxGap(r: ReceiptRead, o: { amountCapMinor: Pence }): MissingTax | null {
  const check = checkReceipt(r, o);
  if (check.ok || check.why !== 'missing_tax') return null;
  const itemsSum = r.lines.reduce((s, l) => s + l.lineTotalMinor, 0);
  const loyaltySum = r.lines.reduce((s, l) => s + l.loyaltyDiscountMinor, 0);
  const readings = [r.discountMinor];
  if (loyaltySum > 0 && r.discountMinor === 0) readings.push(loyaltySum);
  if (loyaltySum > 0 && r.discountMinor > 0 && r.discountMinor !== loyaltySum) readings.push(r.discountMinor + loyaltySum);
  for (const discount of readings) {
    const gap = detectMissingTax({ itemsSum, tax: r.taxMinor, service: r.serviceMinor, discount, total: r.totalMinor, rows: r.lines.length });
    if (gap > 0) return { gapMinor: gap, itemsMinor: r.totalMinor - gap };
  }
  return null;
}

// ---- which lines are products ---------------------------------------------------------------------------------------------------

/**
 * Lines that are not something bought (the prompt says to leave them out, a model may not): totals, change, card and payment lines,
 * points, savings and coupon lines, VAT and tax. FAIL-SAFE (the shared price book): a line that might not be a product is left out of
 * the book and the basket; it still counts in the reconcile check exactly as the model read it (it can only make a receipt fail).
 */
const NOT_A_PRODUCT_START = /^(?:sub\s*-?\s*total|total|balance|amount (?:due|paid)|to pay|change(?: due)?|cash\s*back|cash|card|tendered?|paid|vat|tax|service(?: charge)?|tips?|gratuity)\b/i;
const NOT_A_PRODUCT_ANYWHERE = /\b(?:points?|clubcard (?:price|saving|savings|points)|nectar (?:price|saving|savings|points)|you saved|saving|savings|discount|coupon|voucher|promotion|multi\s*-?buy|card ending|ending in|visa|mastercard|maestro|amex|american express|contactless|apple pay|google pay|auth(?:orisation)? code|transaction|receipt|store no|till|cashier|vat (?:no|number|@|rate)|vat\b|refund)\b/i;

export function isProductLine(name: string): boolean {
  const s = String(name ?? '').replace(/\s+/g, ' ').trim();
  if (!s || !/\p{L}/u.test(s)) return false;
  return !NOT_A_PRODUCT_START.test(s) && !NOT_A_PRODUCT_ANYWHERE.test(s);
}

// ---- loyalty --------------------------------------------------------------------------------------------------------------------

const SCHEME_WORDS: [RegExp, LoyaltyScheme][] = [
  [/\bclub\s*card\b/i, 'clubcard'], [/\bnectar\b/i, 'nectar'], [/\bmore\s*card\b|\bmorrisons more\b/i, 'more'],
  [/\blidl\s*plus\b/i, 'lidl_plus'], [/\basda\s*(?:rewards|reward)\b/i, 'asda_rewards'],
];
/** The shop each scheme belongs to (the price book's shop keys). The same table as brain/knowledge.ts LOYALTY_SHOP. */
const SCHEME_SHOP: Record<LoyaltyScheme, string> = { clubcard: 'TESCO', nectar: 'SAINSBURYS', more: 'MORRISONS', lidl_plus: 'LIDL', asda_rewards: 'ASDA' };

/**
 * The scheme the receipt names, only when it is that shop's own scheme (a "Clubcard" on a Sainsbury's receipt is a misread).
 * FAIL-SAFE: unsure = no scheme, and then no loyalty price is kept (the regular prices still are).
 */
export function loyaltySchemeOf(printed: string | null, shopKey: string | null): LoyaltyScheme | null {
  if (!printed || !shopKey) return null;
  const hit = SCHEME_WORDS.find(([re]) => re.test(printed));
  if (!hit) return null;
  return SCHEME_SHOP[hit[1]] === mainShopKeyOf(shopKey) ? hit[1] : null; // a Clubcard at Tesco Express is Tesco's (question 118)
}

// ---- the basket and the price book ----------------------------------------------------------------------------------------------

/** How many baskets a person keeps (oldest dropped). */
export const MAX_BASKETS_KEPT = 60;
/** A bank payment or cash log within this many days of the receipt's day (either side) can be its payment. */
export const RECEIPT_LINK_DAYS = 3;
/** The oldest receipt day read as written; anything older (or after today) is a misread and the receipt is dated today. */
export const RECEIPT_OLDEST_DAYS = 366;

/** The receipt's day: its printed date when that is a real day from the last RECEIPT_OLDEST_DAYS up to today, else today. */
export function receiptDay(r: ReceiptRead, today: IsoDay): IsoDay {
  const d = r.date;
  if (!d || d > today || d < addDays(today, -RECEIPT_OLDEST_DAYS)) return today;
  return d;
}

/** One price per unit, only when it is certain: a whole quantity and a line that divides exactly. */
function perUnit(l: ReceiptLine, amount: number): number | null {
  if (!Number.isInteger(l.qty) || l.qty < 1) return null;
  if (amount % l.qty !== 0) return null;
  return amount / l.qty;
}

export interface ProductLine {
  /** Tidied for the book (book.ts tidyLabel). */
  label: string;
  itemKey: string;
  qty: number;
  lineMinor: Pence;
  loyaltySavingMinor: Pence;
  /** The regular price of one, or null when it cannot be told (a weighed item, a line that does not divide). */
  unitMinor: Pence | null;
  /** The loyalty price of one, below the regular one, or null. */
  loyaltyUnitMinor: Pence | null;
}

/**
 * The lines that are products: a product name the person's own basket accepts (book.ts tidyOwnLabel), with an item key. FAIL-SAFE: a
 * phone, an email, a postcode, a card-like number or a line about a person is left out of the basket and the book alike. A two-word
 * brand shaped like a name ('Warburtons Toastie', task 10.4) is kept in the basket; the book's own add() still refuses it (tidyLabel).
 */
export function productLines(r: ReceiptRead): ProductLine[] {
  const out: ProductLine[] = [];
  for (const l of r.lines) {
    if (!isProductLine(l.name)) continue;
    const label = tidyOwnLabel(l.name);
    const itemKey = label ? itemKeyOf(label) : null;
    if (!label || !itemKey) continue;
    // A unit price the receipt printed is used only when it agrees with the line (qty × unit = line, to the penny); else the line divided.
    const printedOk = l.unitMinor !== null && Number.isInteger(l.qty) && l.qty >= 1 && l.unitMinor * l.qty === l.lineTotalMinor;
    const unit = printedOk ? l.unitMinor : perUnit(l, l.lineTotalMinor);
    const saving = l.loyaltyDiscountMinor > 0 && l.loyaltyDiscountMinor < l.lineTotalMinor ? l.loyaltyDiscountMinor : 0;
    const unitSaving = saving > 0 ? perUnit(l, saving) : null;
    const loyaltyUnit = unit !== null && unitSaving !== null && unitSaving > 0 && unit - unitSaving > 0 ? unit - unitSaving : null;
    out.push({
      label, itemKey, qty: l.qty, lineMinor: l.lineTotalMinor, loyaltySavingMinor: saving,
      unitMinor: unit !== null && unit > 0 ? unit : null, loyaltyUnitMinor: loyaltyUnit,
    });
  }
  return out;
}

/** The basket kept in the person's own state. `txnId` / `questionId` are set by the caller when it links one. */
export function basketFromReceipt(o: {
  id: string; shop: string; shopKey: string; day: IsoDay; currency: CurrencyCode; totalMinor: Pence; lines: readonly ProductLine[]; at: string;
  /** Question 132: the tax the person said yes to ("Add the £2.00 as tax?"). Kept as the basket's one tax line, never an item. */
  taxMinor?: Pence;
}): Basket {
  const items: BasketItem[] = o.lines.map((l) => ({
    name: l.label, itemKey: l.itemKey, quantity: l.qty, lineMinor: l.lineMinor,
    ...(l.loyaltySavingMinor > 0 ? { loyaltySavingMinor: l.loyaltySavingMinor } : {}),
  }));
  return {
    id: o.id, shop: o.shop, shopKey: o.shopKey, day: o.day, currency: o.currency, source: 'receipt', totalMinor: o.totalMinor, items,
    ...(o.taxMinor !== undefined && o.taxMinor > 0 ? { taxMinor: o.taxMinor } : {}), at: o.at,
  };
}

/** Adds the basket, newest last, keeping at most MAX_BASKETS_KEPT (the oldest go). Returns the list. */
/** The name kept on a receipt Stash could not name. It is never shown to the person (run 10 open item A1). */
export const UNNAMED_SHOP = 'Shop';
/** The shop a receipt names as replies say it ('Tesco'), or none for a receipt Stash could not name ("Split £14.60: …"). */
export const receiptShopShown = (b: Pick<Basket, 'shop' | 'shopKey'>): string | undefined =>
  (b.shopKey || (b.shop && b.shop !== UNNAMED_SHOP && noPlaceholder(b.shop)) ? b.shop : undefined);

export function keepBasket(list: Basket[] | undefined, basket: Basket): Basket[] {
  const out = [...(list ?? []), basket];
  return out.length > MAX_BASKETS_KEPT ? out.slice(out.length - MAX_BASKETS_KEPT) : out;
}

/**
 * The same receipt sent again: same shop, day, total and items. The shop is compared by its main key (run 8 rework, question 118): a
 * kept 'Tesco' receipt moved to 'TESCO EXPRESS' by its bank line is still the same receipt as a new photo of it keyed 'TESCO'.
 */
export function sameReceipt(a: Basket, b: Basket): boolean {
  // (Hardening C19, rig T3: the currency too, so a dollar receipt is never "the Tesco receipt I already have".)
  return a.source === 'receipt' && b.source === 'receipt' && mainShopKeyOf(a.shopKey) === mainShopKeyOf(b.shopKey) && a.day === b.day && a.totalMinor === b.totalMinor
    && a.currency === b.currency
    && a.items.length === b.items.length && a.items.every((x, n) => x.itemKey === b.items[n].itemKey && x.lineMinor === b.items[n].lineMinor);
}

/** The words of a basket for a basket question's answer ("milk, bread, chicken"), at most `max` characters. */
export function basketWords(b: Basket, max: number): string {
  let out = '';
  for (const i of b.items) {
    const next = out ? `${out}, ${i.name}` : i.name;
    if (next.length > max) break;
    out = next;
  }
  return out;
}
