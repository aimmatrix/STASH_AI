// A photo in the chat (task 10.3): the router's one hook for a message with pictures (brain/router.ts route, after STOP, the ended
// free week and pause). ONE vision call says what the picture is (media/read.ts readImage); then:
//  - a receipt: kept only if it ADDS UP (receipts/receipt.ts checkReceipt); then it becomes a Basket in the person's state, each product
//    line goes to the shared price book as 'receipt' (regular and loyalty price apart), and it is linked to its payment;
//  - a banking app screen: one line for now. BRANCH POINT for task 13.1 (bank screenshots): `screenshotTurn` replaces that branch;
//  - anything else, or nothing usable: one line.
// Every photo-only message gets exactly one reply. A photo WITH words: a receipt is answered as a receipt and the words are not read for
// a spend (FAIL-SAFE, a user's sentence: "spent £15 at Tesco" beside its receipt must not log twice; the receipt asks first); any other
// picture leaves the words to the usual routing, which answers them (one reply per message).
//
// LINKING (the receipt's money is counted once, or not at all until the person says yes):
//  - a bank payment at the same shop for the same total within RECEIPT_LINK_DAYS is linked silently;
//  - likewise a cash log of the same total within RECEIPT_LINK_DAYS (a log rarely names its shop);
//  - neither: ONE question, "Add this £15.20 to today's spending?". A yes logs it through the router's usual log path (logSpend), so
//    undo and the same-payment check apply; a bank payment that arrives later is merged into that log by the existing manual-vs-bank
//    de-duplication (bank/sync.ts mergeFetched, MANUAL_MERGE_WINDOW_DAYS). Nothing is logged without the yes. Only today's or
//    yesterday's receipt is offered (the rule for a typed spend); an older one is kept and said so.
// FAIL-SAFE (money out): a receipt never removes or lowers anything already counted, and is never counted on its own.
//
// PRIVACY: the image bytes live only in this call's memory: they go to the model inside one request and are never put in the state, a
// message, an event or a log. What is kept is the shop, the day, the total and the product lines.
//
// GATE: MEDIA_ENABLED=1 (receiptsOn). The inbound path only hands over pictures with the flag on; this checks it again. With it unset
// nothing here runs. Price-book sharing has no switch of its own: a receipt that reconciles is shared at once (RECEIPT_PRICES_SHARED,
// the section 12 default "a reconciled receipt is shared at once"). Loyalty knowledge ("has a Clubcard") is written only when knowledge
// is on (BASKETS_ENABLED or SPLIT_ENABLED, knowledge.ts knowledgeOn).
import type { Basket, CurrencyCode, Deps, FlowState, IsoDay, OutboundKind, Snapshot, Txn, UserState, VisionImage } from '../types';
import { featureOn } from '../features';
import { addDays, diffDays } from '../clock';
import { currentCurrency, threshold } from '../money';
import { track } from '../analytics';
import { readImage, type ReceiptRead } from '../media/read';
import { shopKeyOf, shopLabel, tidyLabel } from '../prices/book';
import { BASKET_ANSWER_MAX } from '../engine/answers';
import {
  basketFromReceipt, basketWords, checkReceipt, keepBasket, loyaltySchemeOf, productLines, receiptDay, RECEIPT_LINK_DAYS, sameReceipt,
  type ProductLine,
} from '../receipts/receipt';
import { knowledgeOn, loyaltyOf, setLoyalty } from './knowledge';
import { currencyMismatch, noted } from '../copy/afford';
import * as copy from '../copy/receipt';

type Env = Record<string, string | undefined>;

/** Receipts are read when photos are (MEDIA_ENABLED=1). Off unless exactly '1'. */
export function receiptsOn(env: Env = process.env): boolean {
  return featureOn(env, 'MEDIA_ENABLED');
}

/**
 * OWNER QUESTION: a reconciled receipt's product lines go to the shared price book at once (section 12 default). Set false to keep
 * receipts in the person's own baskets only.
 */
export const RECEIPT_PRICES_SHARED = true as boolean;

export interface ReceiptTurnCtx {
  deps: Deps;
  userId: string;
  snap: Snapshot;
  now: Date;
  images: readonly VisionImage[];
  say: (kind: OutboundKind, text: string) => Promise<void>;
  /** May a spend go on this day (today, or yesterday when it is a counted day of this week)? The router's own rule. */
  canLogOn: (day: IsoDay) => boolean;
  env?: Env;
}

type ReceiptLogFlow = Extract<FlowState, { type: 'receipt_log' }>;

let seq = 0;
function basketId(now: Date): string {
  seq = (seq + 1) % 1_000_000;
  return `bk_${now.getTime().toString(36)}_${seq.toString(36)}`;
}

const isCash = (t: Txn): boolean => t.type === 'cash_manual';

/** The shop as a reply names it: the library's name for its key ('Tesco'), else the receipt's own name tidied, else none. */
function shopShown(r: ReceiptRead, shopKey: string | null): string | null {
  if (shopKey) return shopLabel(shopKey);
  const tidy = tidyLabel(r.merchant);
  return tidy && tidy.length <= 30 ? tidy : null;
}

/**
 * The payment a receipt belongs to, or null. A bank payment at the same shop (price-book shop key) for the same total within
 * RECEIPT_LINK_DAYS first (nearest day), else a cash log of the same total in the same window. A payment another basket already holds
 * is never taken twice. FAIL-SAFE (money out): a link only ever means "already counted"; when unsure there is no link and the person
 * is asked.
 */
export function findReceiptPayment(state: UserState, basket: Basket): { txn: Txn; from: 'bank' | 'cash' } | null {
  if (!basket.totalMinor) return null;
  const taken = new Set((state.baskets ?? []).filter((b) => b.id !== basket.id && b.txnId).map((b) => b.txnId as string));
  const near = (t: Txn) => t.amount === -basket.totalMinor! && Math.abs(diffDays(basket.day, t.date)) <= RECEIPT_LINK_DAYS && !taken.has(t.id);
  const byGap = (a: Txn, b: Txn) => Math.abs(diffDays(basket.day, a.date)) - Math.abs(diffDays(basket.day, b.date));
  if (basket.shopKey) {
    const bank = state.txns.filter((t) => !isCash(t) && t.type !== 'transfer_own' && near(t) && shopKeyOf(t) === basket.shopKey).sort(byGap);
    if (bank.length) return { txn: bank[0], from: 'bank' };
  }
  const cash = state.txns.filter((t) => isCash(t) && near(t)).sort(byGap);
  return cash.length ? { txn: cash[0], from: 'cash' } : null;
}

/** The basket's payment as it stands: by id, else (a cash log merged away into the bank payment by a sync) the bank payment it became. For task 10.4. */
export function basketTxn(state: UserState, basket: Basket): Txn | undefined {
  if (!basket.txnId) return undefined;
  const direct = state.txns.find((t) => t.id === basket.txnId);
  if (direct) return direct;
  if (!basket.totalMinor) return undefined;
  const merged = state.txns.filter((t) => t.cashMatched && t.amount === -basket.totalMinor! && Math.abs(diffDays(basket.day, t.date)) <= RECEIPT_LINK_DAYS);
  return merged.length === 1 ? merged[0] : undefined;
}

/**
 * Links the basket to its payment, and a basket question about that very payment (queued or asked) is answered by the receipt: its
 * words become the receipt's items (engine/answers.ts keeps a basket answer the same way). Returns whether an ASKED question was answered.
 */
function link(c: ReceiptTurnCtx | { deps: Deps; now: Date }, state: UserState, basket: Basket, txnId: string): boolean {
  basket.txnId = txnId;
  let answered = false;
  for (const q of state.questions) {
    if (q.kind !== 'basket' || !q.basket || q.basket.txnId !== txnId || (q.status !== 'queued' && q.status !== 'asked')) continue;
    const wasAsked = q.status === 'asked';
    q.status = 'answered';
    q.answeredAt = c.now.toISOString();
    q.answer = '2';
    const words = basketWords(basket, BASKET_ANSWER_MAX);
    if (words) q.answerText = words;
    basket.questionId = q.id;
    const flow = state.flow;
    if ((flow?.type === 'free_text_answer' || flow?.type === 'basket') && flow.questionId === q.id) state.flow = undefined;
    if (wasAsked) { answered = true; track(c.deps, state, 'question_answered', { kind: q.kind }, q.id); }
  }
  return answered;
}

/** The product lines to the shared price book (rule B: receipts only; rule A: evidence only). Refused lines are simply not kept. */
function sharePrices(c: ReceiptTurnCtx, state: UserState, r: ReceiptRead, shopKey: string, day: IsoDay, lines: readonly ProductLine[], currency: CurrencyCode): void {
  if (!RECEIPT_PRICES_SHARED) return;
  const country = state.profile.country ?? 'GB';
  const scheme = loyaltySchemeOf(r.loyaltyScheme, shopKey);
  for (const l of lines) {
    if (l.unitMinor === null) continue; // a weighed item or a line that does not divide: no price for one
    try {
      c.deps.store.prices.add({
        country, currency, shopKey, label: l.label, itemKey: l.itemKey, amountMinor: l.unitMinor,
        ...(scheme && l.loyaltyUnitMinor !== null ? { loyaltyMinor: l.loyaltyUnitMinor, loyaltyScheme: scheme } : {}),
        seenDay: day, source: 'receipt', reconciled: true, today: c.snap.today,
      }, c.userId);
    } catch {
      // The book is shared evidence, never needed for the reply: a store error leaves the person's own basket as it is.
    }
  }
}

/** A receipt with loyalty savings printed against its lines names the person's card: noted once, never over what they said. */
function noteLoyalty(c: ReceiptTurnCtx, state: UserState, r: ReceiptRead, shopKey: string | null, lines: readonly ProductLine[]): void {
  const env = c.env ?? process.env;
  if (!knowledgeOn(env)) return;
  const scheme = loyaltySchemeOf(r.loyaltyScheme, shopKey);
  if (!scheme || !lines.some((l) => l.loyaltySavingMinor > 0)) return;
  if (loyaltyOf(state, scheme) !== undefined) return;
  setLoyalty(state, scheme, 'has', 'receipt', c.now);
}

/**
 * The hook. Returns true when the message was answered here. False: no pictures, the flag is off, or the picture was not a receipt and
 * the message has words of its own (they are routed as usual).
 */
export async function receiptTurn(state: UserState, raw: string, c: ReceiptTurnCtx): Promise<boolean> {
  const env = c.env ?? process.env;
  if (!receiptsOn(env) || c.images.length === 0) return false;
  const words = raw.trim() !== '';
  const mine: CurrencyCode = state.profile.currency ?? currentCurrency();
  const read = await readImage(c.images, c.deps.llm, { currency: mine, today: c.snap.today });
  switch (read.kind) {
    case 'unread':
      if (words) return false;
      await c.say('reply', read.line);
      return true;
    case 'other':
      if (words) return false;
      await c.say('reply', copy.PHOTO_OTHER_LINE);
      return true;
    case 'bank_screenshot':
      // BRANCH POINT, task 13.1: a banking app screen. Until 13.1 hooks screenshotTurn in here: one line, nothing added.
      if (words) return false;
      await c.say('reply', copy.SCREENSHOT_NOT_YET_LINE);
      return true;
    case 'receipt':
      await receiptReply(state, read.receipt, c, mine);
      return true;
  }
}

async function receiptReply(state: UserState, r: ReceiptRead, c: ReceiptTurnCtx, mine: CurrencyCode): Promise<void> {
  // CURRENCY_FOLLOWS_ACCOUNT: a receipt in the other currency is never kept or offered. No currency printed = the account's.
  const code = r.currency ?? mine;
  if (code !== mine) {
    await c.say('reply', code === 'GBP' || code === 'NGN'
      ? currencyMismatch({ typed: code, mine, amount: r.totalMinor })
      : copy.receiptOtherCurrency({ code, mine }));
    return;
  }
  const check = checkReceipt(r, { amountCapMinor: threshold('amount_cap', mine) });
  if (!check.ok) { await c.say('reply', copy.RECEIPT_NOT_RECONCILED_LINE); return; }

  const shopKey = shopKeyOf(r.merchant);
  const shop = shopShown(r, shopKey);
  const day = receiptDay(r, c.snap.today);
  const lines = productLines(r);
  const fresh = basketFromReceipt({
    id: basketId(c.now), shop: shop ?? 'Shop', shopKey: shopKey ?? '', day, currency: mine, totalMinor: r.totalMinor, lines, at: c.now.toISOString(),
  });
  const again = (state.baskets ?? []).find((b) => sameReceipt(b, fresh));
  if (again?.txnId) { await c.say('reply', copy.receiptAlreadyHave({ shop })); return; }
  const basket = again ?? fresh;
  if (!again) {
    state.baskets = keepBasket(state.baskets, basket);
    if (shopKey) sharePrices(c, state, r, shopKey, day, lines, mine);
    noteLoyalty(c, state, r, shopKey, lines);
  }
  const count = basket.items.length;
  const total = r.totalMinor;

  const found = findReceiptPayment(state, basket);
  if (found) {
    const answered = link(c, state, basket, found.txn.id);
    await c.say('reply', answered ? copy.receiptAnswersBasket({ shop, count, total }) : copy.receiptLinked({ shop, count, total, from: found.from }));
    return;
  }
  const when = day === c.snap.today ? 'today' : day === addDays(c.snap.today, -1) ? 'yesterday' : null;
  if (!when || !c.canLogOn(day)) { await c.say('reply', copy.receiptKeptOnly({ shop, count })); return; }
  state.flow = { type: 'receipt_log', basketId: basket.id, amountMinor: total, currency: mine, day, label: shop ?? 'shopping', at: c.now.toISOString() };
  await c.say('question', copy.receiptAddAsk({ shop, count, total, when }));
}

/**
 * The yes to "Add this £15.20 to today's spending?". Its payment may have come in since the question: then it is linked and nothing is
 * logged. Otherwise the router logs `log` through its usual path and calls linkLoggedSpend with the new log's id.
 */
export function receiptLogYes(state: UserState, flow: ReceiptLogFlow, o: { deps: Deps; now: Date }):
  | { kind: 'log'; amount: number; label: string; day: IsoDay }
  | { kind: 'say'; text: string } {
  const basket = (state.baskets ?? []).find((b) => b.id === flow.basketId);
  if (!basket) return { kind: 'say', text: noted() };
  if (basket.txnId) return { kind: 'say', text: copy.receiptAlreadyCounted({ total: flow.amountMinor }) };
  const found = findReceiptPayment(state, basket);
  if (found) {
    link(o, state, basket, found.txn.id);
    return { kind: 'say', text: found.from === 'bank' ? copy.receiptBankCameIn({ total: flow.amountMinor }) : copy.receiptAlreadyCounted({ total: flow.amountMinor }) };
  }
  return { kind: 'log', amount: flow.amountMinor, label: flow.label, day: flow.day };
}

/** After the yes logged the receipt: the basket belongs to that log (and a basket question about it, if any, is answered). */
export function linkLoggedSpend(state: UserState, basketIdToLink: string, txnId: string, o: { deps: Deps; now: Date }): void {
  const basket = (state.baskets ?? []).find((b) => b.id === basketIdToLink);
  if (basket && !basket.txnId) link(o, state, basket, txnId);
}
