// A photo in the chat (task 10.3): the router's one hook for a message with pictures (brain/router.ts route, after STOP, the ended
// free week and pause). ONE vision call says what the picture is (media/read.ts readImage); then:
//  - a receipt: kept only if it ADDS UP (receipts/receipt.ts checkReceipt); then it becomes a Basket in the person's state, each product
//    line goes to the shared price book as 'receipt' (regular and loyalty price apart), and it is linked to its payment;
//  - a banking app screen: with SCREENSHOT_ENABLED=1, brain/screenshotTurn.ts (task 13.1) reads its payments and asks once; unset, one line;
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
// RUN 8 (MEDIA_ENABLED=1, like everything here):
//  - question 118: a receipt that names a small format ('TESCO EXPRESS') is kept and priced under that format's own key
//    (prices/book.ts formatShopKeyOf); it still links to a bank payment at the main shop ('TESCO STORES 3317').
//  - question 132: a receipt whose lines fall short of its total by a tax-shaped gap is no longer refused: "The items come to £13.20
//    and the total is £15.20. Add the £2.00 as tax?". Nothing is kept before the answer (the receipt waits in the flow). Yes keeps it
//    with one tax line (Basket.taxMinor; never an item, never in the price book) and goes on as for any receipt; no refuses it as before.
//
// RUN 8 REWORK (review of 3399b05d):
//  - 118: a receipt that does not name a format ('Tesco') but is matched to a bank payment that does ('TESCO EXPRESS 3021') is the
//    format's: when the match is found before the lines are shared they go straight to 'TESCO EXPRESS'; when it is found later (the
//    answer to the receipt's question) the person's rows already shared at 'TESCO' are moved there (PriceBook.moveReceiptShop).
//    KNOWN GAP (recorded, not fixed): a receipt logged as cash on "Add this £5.60…?" whose cash log a bank sync later merges into a
//    'TESCO EXPRESS 3021' payment (bank/sync.ts mergeFetched) is not revisited: its basket and shared rows stay under 'TESCO'.
//    A re-sent photo of a moved receipt is still the same receipt (receipts/receipt.ts sameReceipt compares main shop keys).
//  - 132 / rule A: a receipt kept on a yes to "Add the £2.00 as tax?" never added up on its own lines, so NONE of its lines are shared
//    to the price book, in any country; it stays in the person's own basket (and log). A gap of at most RECEIPT_CHARGE_MAX_MINOR in
//    GB is asked as "Add the £0.10 as a charge (like a bag)?" and kept the same way (Basket.taxMinor, never shared).
//
// GATE: MEDIA_ENABLED=1 (receiptsOn). The inbound path only hands over pictures with the flag on; this checks it again. With it unset
// nothing here runs. Price-book sharing has no switch of its own: a receipt that reconciles is shared at once (RECEIPT_PRICES_SHARED,
// the section 12 default "a reconciled receipt is shared at once"). Loyalty knowledge ("has a Clubcard") is written only when knowledge
// is on (BASKETS_ENABLED or SPLIT_ENABLED, knowledge.ts knowledgeOn).
import type {
  Basket, CurrencyCode, Deps, FlowState, IsoDay, LoyaltyScheme, OutboundKind, Pence, ReceiptTaxHold, Snapshot, Txn, UndoChange, UserState, VisionImage,
} from '../types';
import { featureOn } from '../features';
import { addDays, diffDays, formatDayShort } from '../clock';
import { currentCurrency, floorToPound, formatExact, moneyMentions, roundToPound, threshold } from '../money';
import { parseRules } from './rules';
import { track } from '../analytics';
import { readImage, type ReceiptRead } from '../media/read';
import { formatShopKeyOf, mainShopKeyOf, shareableReceiptLabel, shopKeyOf, shopLabel, smallFormatOf, tidyLabel } from '../prices/book';
import { BASKET_ANSWER_MAX } from '../engine/answers';
import {
  basketFromReceipt, basketWords, checkReceipt, keepBasket, loyaltySchemeOf, missingTaxGap, productLines, receiptDay, receiptLegible, RECEIPT_LINK_DAYS,
  receiptShopShown, sameReceipt, UNNAMED_SHOP, type ProductLine,
} from '../receipts/receipt';
import { activeKnowledge, knowledgeOn, loyaltyOf, setLoyalty } from './knowledge';
import { currencyMismatch, noted } from '../copy/afford';
import * as copy from '../copy/receipt';
import { screenshotSplitTurn, screenshotsOn, screenshotTurn } from './screenshotTurn';
import type { SplitSentence } from './rules';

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

/** Question 132 rework: a gap this small (GB, pence) is asked about as a charge, "(like a bag)", not as tax. Kept the same way. */
export const RECEIPT_CHARGE_MAX_MINOR = 50;

/** Were this kept receipt's product lines shared to the book? Never for one kept on a tax (or charge) yes: it never added up on its own. */
const linesShared = (b: Basket): boolean => RECEIPT_PRICES_SHARED && b.source === 'receipt' && !!b.shopKey && !(b.taxMinor && b.taxMinor > 0);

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
  /**
   * Run 10 task 26.2 (the router sets it only with PHOTO_SPLIT_ENABLED=1): the caption is a split sentence with names. A bank screenshot
   * is then split (screenshotTurn.ts screenshotSplitTurn) before anything else; `done` tells the router the split answered the message.
   */
  split?: { sentence: Extract<SplitSentence, { kind: 'new' }>; remember: (change: UndoChange) => void; done: () => void };
  /**
   * Open item A3 (the router sets it only with PHOTO_SPLIT_ENABLED=1): the caption is a spend other than the receipt ("spent £4 on
   * coffee"). The router logs it with the receipt's reply after it, in ONE message, and returns true; false leaves the one line as before.
   */
  logCaption?: (amountMinor: Pence, receiptReply: { kind: OutboundKind; text: string }) => Promise<boolean>;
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

/** Payments of the receipt's total within RECEIPT_LINK_DAYS that no other basket holds, nearest day first. */
function nearPayments(state: UserState, basket: Basket): Txn[] {
  if (!basket.totalMinor) return [];
  const taken = new Set((state.baskets ?? []).filter((b) => b.id !== basket.id && b.txnId).map((b) => b.txnId as string));
  const gap = (t: Txn) => Math.abs(diffDays(basket.day, t.date));
  return state.txns.filter((t) => t.amount === -basket.totalMinor! && gap(t) <= RECEIPT_LINK_DAYS && !taken.has(t.id)).sort((a, b) => gap(a) - gap(b));
}

/**
 * The payment a receipt belongs to SILENTLY, or null: a bank payment, else a cash log, at the same shop (price-book shop key) for the
 * same total within RECEIPT_LINK_DAYS (nearest day). A payment another basket already holds is never taken twice. FAIL-SAFE (money
 * out): a silent link means "already counted", so it needs the shop as well as the amount ("spent £15.20 on a taxi" is not the Tesco
 * receipt); a cash log at another or no shop is asked about (cashToAsk), never assumed.
 */
export function findReceiptPayment(state: UserState, basket: Basket): { txn: Txn; from: 'bank' | 'cash' } | null {
  if (!basket.shopKey) return null;
  // Question 118: a Tesco Express receipt is paid to TESCO STORES on the bank line; payments match on the main shop's key.
  const main = mainShopKeyOf(basket.shopKey);
  const same = nearPayments(state, basket).filter((t) => t.type !== 'transfer_own' && shopKeyOf(t) === main);
  const bank = same.find((t) => !isCash(t));
  if (bank) return { txn: bank, from: 'bank' };
  const cash = same.find(isCash);
  return cash ? { txn: cash, from: 'cash' } : null;
}

/** A cash log of the same total within RECEIPT_LINK_DAYS that does not name the shop: asked about once ("Is this the £15.20 taxi…?"). */
export function cashToAsk(state: UserState, basket: Basket): Txn | null {
  return nearPayments(state, basket).find(isCash) ?? null;
}

/** How a cash log is named in the question: the person's own words ('taxi', 'groceries'), or nothing for a bare log. */
function cashWords(t: Txn): string | null {
  const w = t.description.toLowerCase().replace(/[^\p{L}' &-]+/gu, ' ').replace(/\s+/g, ' ').trim();
  return w && w !== 'cash spend' && w.length <= 30 ? w : null;
}

// ---- words beside the photo (rework round 1, finding 2) ---------------------------------------------------------------------------

/**
 * The amounts in a caption that are a spend other than the receipt ("also spent £4 on coffee", "and £4 coffee at pret"). Only the
 * receipt is read, so these are named back in one line and never dropped silently. FAIL-SAFE (a user's sentence): nothing is logged
 * from the words; an amount that is the receipt's own total ("spent £15.20 at tesco", "spent £15 at tesco") is the receipt itself.
 * Words that are not a spend (money in, a balance) are left alone: nothing to add.
 */
export function captionSpends(raw: string, total: number, today: IsoDay, mine: CurrencyCode): number[] {
  if (!raw.trim()) return [];
  const rr = parseRules(raw, { today });
  if (rr.notSpend) return [];
  const spend = [rr.intent, ...(rr.alternatives ?? [])].some((i) => i.type === 'log_spend') || rr.unsure === true;
  if (!spend) return [];
  const receiptOwn = new Set([total, floorToPound(total), roundToPound(total)]);
  const out: number[] = [];
  for (const m of moneyMentions(raw)) {
    if (m.currency && m.currency !== mine) continue;
    if (m.pence > 0 && !receiptOwn.has(m.pence) && !out.includes(m.pence)) out.push(m.pence);
  }
  return out;
}

/** Puts the caption line into a reply: before its closing question, so the question stays the last thing said. */
function withCaption(text: string, line: string | null): string {
  if (!line) return text;
  if (!text.trim().endsWith('?')) return `${text} ${line}`;
  const cut = text.lastIndexOf('. ');
  return cut < 0 ? `${line} ${text}` : `${text.slice(0, cut + 1)} ${line} ${text.slice(cut + 2)}`;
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

/**
 * Question 118 rework: the receipt's payment names a small format ('TESCO EXPRESS 3021') and the receipt only its main shop ('Tesco'):
 * the basket becomes the format's. A receipt that named a format itself keeps it. When `moveShared`, the person's rows this receipt
 * already shared at the main shop move to the format (only items no other receipt of theirs at that shop and day also gave).
 */
function settleFormat(c: { deps: Deps; today: IsoDay }, state: UserState, basket: Basket, txn: Txn, moveShared: boolean): void {
  if (basket.source !== 'receipt' || !basket.shopKey || smallFormatOf(basket.shopKey)) return;
  const key = formatShopKeyOf(txn);
  const format = key ? smallFormatOf(key) : null;
  if (!format || format.main !== basket.shopKey) return;
  const from = basket.shopKey;
  basket.shopKey = format.key;
  basket.shop = format.label;
  if (!moveShared || !linesShared(basket)) return;
  const country = state.profile.country ?? 'GB';
  const others = (state.baskets ?? []).filter((b) => b.id !== basket.id && b.shopKey === from && b.day === basket.day && linesShared(b));
  const keys = new Set(basket.items.map((i) => i.itemKey).filter((k): k is string => !!k));
  for (const itemKey of keys) {
    if (others.some((b) => b.items.some((i) => i.itemKey === itemKey))) continue; // their other receipt's price stays at the main shop
    try {
      c.deps.store.prices.moveReceiptShop(state.profile.userId, { country, from, to: format.key, itemKey, seenDay: basket.day, today: c.today });
    } catch {
      // The book is shared evidence, never needed for the reply.
    }
  }
}

/** Links a kept receipt to its payment: the format its payment names first (settleFormat, moving shared rows), then link. */
function linkPayment(c: { deps: Deps; now: Date; today: IsoDay }, state: UserState, basket: Basket, txn: Txn): boolean {
  settleFormat(c, state, basket, txn, true);
  return link(c, state, basket, txn.id);
}

/**
 * Security run S1 fix (always on): the names a receipt line might carry, so such a line is never shared (prices/book.ts
 * shareableReceiptLabel): every word of the person's own name, their contacts, and the people on their splits. Read for that check only,
 * never stored or sent. FAIL-SAFE: a name here only ever refuses a line (one shared price fewer).
 */
function receiptPersonNames(state: UserState): string[] {
  const out = [
    ...String(state.profile.name ?? '').split(/\s+/),
    ...activeKnowledge(state, 'contact').flatMap((c) => String(c.key ?? '').split(/\s+/)),
    ...(state.splits ?? []).flatMap((b) => (b.people ?? []).flatMap((p) => String(p.name ?? '').split(/\s+/))),
  ];
  return [...new Set(out.map((n) => n.trim()).filter((n) => /^\p{L}[\p{L}'’-]*$/u.test(n)))];
}

/**
 * The product lines to the shared price book (rule B: receipts only; rule A: evidence only). Refused lines are simply not kept. Only
 * product lines are ever passed here: a receipt's tax line (question 132) is never one, so it never reaches the book.
 */
function sharePrices(k: KeepCtx, state: UserState, scheme: LoyaltyScheme | null, shopKey: string, day: IsoDay, lines: readonly ProductLine[], currency: CurrencyCode): void {
  if (!RECEIPT_PRICES_SHARED) return;
  const country = state.profile.country ?? 'GB';
  const personNames = receiptPersonNames(state);
  for (const l of lines) {
    if (l.unitMinor === null) continue; // a weighed item or a line that does not divide: no price for one
    // Security run S1 fix: a line naming the person, a contact or a split friend is never offered to the book (it stays in their own
    // basket). Checked here so the names never leave this turn; the book checks again without them (shareableReceiptLabel).
    if (shareableReceiptLabel(l.label, personNames) === null || (l.itemKey && shareableReceiptLabel(l.itemKey, personNames) === null)) continue;
    try {
      k.deps.store.prices.add({
        country, currency, shopKey, label: l.label, itemKey: l.itemKey, amountMinor: l.unitMinor,
        ...(scheme && l.loyaltyUnitMinor !== null ? { loyaltyMinor: l.loyaltyUnitMinor, loyaltyScheme: scheme } : {}),
        seenDay: day, source: 'receipt', reconciled: true, today: k.today,
      }, k.userId);
    } catch {
      // The book is shared evidence, never needed for the reply: a store error leaves the person's own basket as it is.
    }
  }
}

/** A receipt with loyalty savings printed against its lines names the person's card: noted once, never over what they said. */
function noteLoyalty(k: KeepCtx, state: UserState, scheme: LoyaltyScheme | null, lines: readonly ProductLine[]): void {
  if (!knowledgeOn(k.env)) return;
  if (!scheme || !lines.some((l) => l.loyaltySavingMinor > 0)) return;
  if (loyaltyOf(state, scheme) !== undefined) return;
  setLoyalty(state, scheme, 'has', 'receipt', k.now);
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
  // Run 10 task 26.2: with PHOTO_SPLIT_ENABLED=1 (and SPLIT_ENABLED=1) the read also takes a one-payment detail screen as a bank screenshot.
  const detailScreens = env.PHOTO_SPLIT_ENABLED === '1' && featureOn(env, 'SPLIT_ENABLED');
  const read = await readImage(c.images, c.deps.llm, { currency: mine, today: c.snap.today, ...(detailScreens ? { detailScreens: true } : {}) });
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
      // Run 10 task 26.2 (PHOTO_SPLIT_ENABLED=1: `split` is set only then): "split this with Jay" beside the screen splits one of its payments.
      if (c.split && words && (await screenshotSplitTurn(state, c.split.sentence, read.screenshot, {
        deps: c.deps, userId: c.userId, snap: c.snap, now: c.now, say: c.say, remember: c.split.remember, canLogOn: c.canLogOn,
      }))) { c.split.done(); return true; }
      // Task 13.1 (SCREENSHOT_ENABLED=1 as well): a banking app screen from a person with no linked bank (brain/screenshotTurn.ts).
      // Unset: one line, nothing added, exactly as before the task.
      if (screenshotsOn(env)) {
        return screenshotTurn(state, raw, read.screenshot, {
          snap: c.snap, now: c.now, pictures: c.images.length, say: c.say, canLogOn: c.canLogOn,
          captionAmounts: words ? captionSpends(raw, 0, c.snap.today, mine) : [],
        });
      }
      if (words) return false;
      await c.say('reply', copy.SCREENSHOT_NOT_YET_LINE);
      return true;
    case 'receipt': {
      const extra = captionSpends(raw, read.receipt.totalMinor, c.snap.today, mine);
      const line = extra.length ? copy.captionNotRead({ amounts: extra }) : null;
      if (c.logCaption && extra.length === 1) {
        // The receipt is answered first (its question and flow are set), then the spend is logged with that answer riding on it.
        const held: { kind: OutboundKind; text: string }[] = [];
        await receiptReply(state, read.receipt, { ...c, say: async (kind, text) => { held.push({ kind, text }); } }, mine);
        if (held.length === 1 && (await c.logCaption(extra[0], held[0]))) return true;
        for (const m of held) await c.say(m.kind, withCaption(m.text, line));
        return true;
      }
      await receiptReply(state, read.receipt, { ...c, say: (kind, text) => c.say(kind, withCaption(text, line)) }, mine);
      return true;
    }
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
  const cap = { amountCapMinor: threshold('amount_cap', mine) };
  const check = checkReceipt(r, cap);
  // Question 132: a tax-shaped gap is asked about, the app's way; any other refusal is the one line, as before.
  // Hardening C19 (rig T3 PHOTO-3): the model said the shop or the total was not clearly legible: nothing is offered or kept.
  // Hardening round 4 (rig R3-T3 PHOTO-6): the rule-based legibility check (receipts/receipt.ts receiptLegible) comes first.
  if (!receiptLegible(r)) { await c.say('reply', copy.RECEIPT_UNCLEAR); return; }
  const gap = check.ok ? null : missingTaxGap(r, cap);
  if (!check.ok && !gap) { await c.say('reply', copy.RECEIPT_NOT_RECONCILED_LINE); return; }

  const shopKey = formatShopKeyOf(r.merchant); // question 118: 'TESCO EXPRESS' when the receipt names the format
  const shop = shopShown(r, shopKey);
  const day = receiptDay(r, c.snap.today);
  const lines = productLines(r);
  const scheme = loyaltySchemeOf(r.loyaltyScheme, shopKey);
  const fresh = basketFromReceipt({
    id: basketId(c.now), shop: shop ?? UNNAMED_SHOP, shopKey: shopKey ?? '', day, currency: mine, totalMinor: r.totalMinor, lines, at: c.now.toISOString(),
  });
  if (gap) {
    // A small gap in GB reads as a charge (a 10p bag), not tax: the same question's other words, kept the same way.
    const charge = mine === 'GBP' && (state.profile.country ?? 'GB') === 'GB' && gap.gapMinor <= RECEIPT_CHARGE_MAX_MINOR;
    // Nothing is kept yet: the receipt waits in the flow for the answer (receiptFlowAnswer). The same receipt already kept is said so.
    // The same receipt already kept (they said yes before) goes on as a kept one, with no second tax question.
    const kept = (state.baskets ?? []).find((b) => sameReceipt(b, fresh));
    if (!kept) {
      const tax: ReceiptTaxHold = { gapMinor: gap.gapMinor, itemsMinor: gap.itemsMinor, basket: fresh, lines: lines.map((l) => ({ ...l })), scheme, shop };
      state.flow = { type: 'receipt_log', basketId: fresh.id, amountMinor: r.totalMinor, currency: mine, day, label: shop ?? 'shopping', at: c.now.toISOString(), tax };
      const ask = { items: gap.itemsMinor, total: r.totalMinor, tax: gap.gapMinor };
      await c.say('question', charge ? copy.receiptChargeAsk(ask) : copy.receiptTaxAsk(ask));
      return;
    }
  }
  const out = keepReceipt(state, { fresh, lines, scheme, shop }, {
    deps: c.deps, userId: c.userId, today: c.snap.today, now: c.now, canLogOn: c.canLogOn, env: c.env ?? process.env, mine,
  });
  await c.say(out.kind, out.text);
}

/** What keeping a receipt needs (the photo's turn, or the yes to its tax question). */
interface KeepCtx {
  deps: Deps;
  userId: string;
  today: IsoDay;
  now: Date;
  canLogOn: (day: IsoDay) => boolean;
  env: Env;
  mine: CurrencyCode;
}

/**
 * A receipt that adds up (on its own, or with the tax the person said yes to): kept as a basket (its product lines to the price book,
 * its card noted), then linked to its payment, or the cash question, or "Add this £15.20 to today's spending?". Returns the one reply.
 */
function keepReceipt(state: UserState, o: { fresh: Basket; lines: readonly ProductLine[]; scheme: LoyaltyScheme | null; shop: string | null }, k: KeepCtx): { kind: OutboundKind; text: string } {
  const { fresh, lines, scheme, shop } = o;
  const shopKey = fresh.shopKey || null;
  const again = (state.baskets ?? []).find((b) => sameReceipt(b, fresh));
  if (again?.txnId) return { kind: 'reply', text: copy.receiptAlreadyHave({ shop, ...(again.totalMinor !== undefined ? { total: again.totalMinor } : {}) }) };
  // Hardening C19 (rig T5 EDGE-11): the same receipt sent while its "Add this…?" still waits is said once; the question stays open.
  if (again && state.flow?.type === 'receipt_log' && state.flow.basketId === again.id) return { kind: 'reply', text: copy.receiptAlreadyHave({ shop, ...(again.totalMinor !== undefined ? { total: again.totalMinor } : {}) }) };
  const basket = again ?? fresh;
  if (!again) {
    // Question 118 rework: a payment that names the format is found BEFORE the lines are shared, so they go to the format's key.
    const paid = shopKey ? findReceiptPayment(state, basket) : null;
    if (paid) settleFormat(k, state, basket, paid.txn, false);
    state.baskets = keepBasket(state.baskets, basket);
    // Rule A: a receipt kept on a tax (or charge) yes never added up on its own lines: none of them are shared (linesShared).
    if (linesShared(basket)) sharePrices(k, state, scheme, basket.shopKey, basket.day, lines, k.mine);
    noteLoyalty(k, state, scheme, lines);
  }
  const count = itemCount(basket); // 16 Nov 2026: two pizzas are two items
  const printed = basket.items.length; // (finish build: said beside the count when a quantity makes them differ)
  const total = basket.totalMinor ?? 0;

  const found = findReceiptPayment(state, basket);
  if (found) {
    const answered = linkPayment(k, state, basket, found.txn);
    return { kind: 'reply', text: answered ? copy.receiptAnswersBasket({ shop, count, lines: printed, total }) : copy.receiptLinked({ shop, count, lines: printed, total, from: found.from }) };
  }
  // A cash log of the same total that does not name the shop: asked once, never assumed (finding 1).
  const cash = cashToAsk(state, basket);
  if (cash) {
    state.flow = { type: 'receipt_log', basketId: basket.id, amountMinor: total, currency: k.mine, day: basket.day, label: shop ?? 'shopping', at: k.now.toISOString(), cashId: cash.id };
    return { kind: 'question', text: copy.receiptCashAsk({ shop, count, lines: printed, total, what: cashWords(cash) }) };
  }
  return addQuestion(state, basket, { today: k.today, canLogOn: k.canLogOn, now: k.now, mine: k.mine });
}

/** The shop as replies name it, from a kept basket. */
const basketShop = (b: Basket): string | null => (b.shopKey ? b.shop : null);

/** "Add this £15.20 to today's spending?" (opening the flow), or the kept-only line for a day Stash does not add to. */
function addQuestion(state: UserState, basket: Basket, o: { today: IsoDay; canLogOn: (day: IsoDay) => boolean; now: Date; mine: CurrencyCode }): { kind: OutboundKind; text: string } {
  const shop = basketShop(basket);
  const count = itemCount(basket); // 16 Nov 2026: two pizzas are two items
  const printed = basket.items.length; // (finish build: said beside the count when a quantity makes them differ)
  const total = basket.totalMinor ?? 0;
  const when = basket.day === o.today ? 'today' : basket.day === addDays(o.today, -1) ? 'yesterday' : null;
  if (!when || !o.canLogOn(basket.day) || total <= 0) return { kind: 'reply', text: copy.receiptKeptOnly({ shop, count, lines: printed }) };
  state.flow = { type: 'receipt_log', basketId: basket.id, amountMinor: total, currency: o.mine, day: basket.day, label: shop ?? 'shopping', at: o.now.toISOString() };
  return { kind: 'question', text: copy.receiptAddAsk({ shop, count, lines: printed, total, when }) };
}

export type ReceiptFlowAction =
  | { kind: 'log'; amount: number; label: string; day: IsoDay }
  | { kind: 'say'; out: OutboundKind; text: string };

/**
 * The answer to the receipt's one question. The flow is already closed by the router.
 *  - "Is this the £15.20 taxi you told me about?" (flow.cashId): yes links the receipt to that log (nothing new counted); no (or the
 *    log has gone) goes on to "Add this £15.20 to today's spending?", unless the receipt's own payment has come in since.
 *  - "Add this £15.20 to today's spending?": yes logs it (the router's logSpend, then linkLoggedSpend), unless its payment has come
 *    in since (linked, nothing logged); no keeps the items and logs nothing.
 */
export function receiptFlowAnswer(state: UserState, flow: ReceiptLogFlow, yes: boolean, o: { deps: Deps; now: Date; today: IsoDay; canLogOn: (day: IsoDay) => boolean; env?: Env }): ReceiptFlowAction {
  if (flow.tax) return taxAnswer(state, flow, flow.tax, yes, o);
  const basket = (state.baskets ?? []).find((b) => b.id === flow.basketId);
  if (!basket) return { kind: 'say', out: 'reply', text: noted() };
  const total = flow.amountMinor;
  if (basket.txnId) return { kind: 'say', out: 'reply', text: copy.receiptAlreadyCounted({ total }) };
  const cameIn = (): ReceiptFlowAction | null => {
    const found = findReceiptPayment(state, basket);
    if (!found) return null;
    linkPayment(o, state, basket, found.txn);
    return { kind: 'say', out: 'reply', text: found.from === 'bank' ? copy.receiptBankCameIn({ total }) : copy.receiptAlreadyCounted({ total }) };
  };
  if (flow.cashId) {
    const taken = (state.baskets ?? []).some((b) => b.id !== basket.id && b.txnId === flow.cashId);
    const cashTxn = state.txns.find((t) => t.id === flow.cashId);
    if (yes && !taken && cashTxn) {
      linkPayment(o, state, basket, cashTxn);
      return { kind: 'say', out: 'reply', text: copy.receiptCashLinked() };
    }
    const done = cameIn();
    if (done) return done;
    const next = addQuestion(state, basket, { today: o.today, canLogOn: o.canLogOn, now: o.now, mine: flow.currency });
    return { kind: 'say', out: next.kind, text: next.text };
  }
  if (!yes) return { kind: 'say', out: 'reply', text: copy.RECEIPT_NOT_ADDED_LINE };
  return cameIn() ?? { kind: 'log', amount: total, label: flow.label, day: flow.day };
}

/**
 * Question 132, the answer to "Add the £2.00 as tax?". Yes: the receipt is kept with one tax line (Basket.taxMinor) and goes on exactly
 * as a receipt that added up (linked, the cash question, or "Add this £15.20 to today's spending?"); the tax line never reaches the price
 * book (only product lines are shared). No: refused as before, nothing kept. With MEDIA_ENABLED unset meanwhile, nothing is kept either.
 */
function taxAnswer(state: UserState, flow: ReceiptLogFlow, hold: ReceiptTaxHold, yes: boolean, o: { deps: Deps; now: Date; today: IsoDay; canLogOn: (day: IsoDay) => boolean; env?: Env }): ReceiptFlowAction {
  const env = o.env ?? process.env;
  if (!yes || !receiptsOn(env) || !(hold.gapMinor > 0) || !hold.basket || !Array.isArray(hold.lines)) {
    return { kind: 'say', out: 'reply', text: copy.RECEIPT_NOT_RECONCILED_LINE };
  }
  const fresh: Basket = { ...hold.basket, items: hold.basket.items.map((i) => ({ ...i })), taxMinor: hold.gapMinor };
  const out = keepReceipt(state, { fresh, lines: hold.lines, scheme: hold.scheme ?? null, shop: typeof hold.shop === 'string' ? hold.shop : null }, {
    deps: o.deps, userId: state.profile.userId, today: o.today, now: o.now, canLogOn: o.canLogOn, env, mine: flow.currency,
  });
  return { kind: 'say', out: out.kind, text: out.text };
}

/** After the yes logged the receipt: the basket belongs to that log (and a basket question about it, if any, is answered). */
export function linkLoggedSpend(state: UserState, basketIdToLink: string, txnId: string, o: { deps: Deps; now: Date }): void {
  const basket = (state.baskets ?? []).find((b) => b.id === basketIdToLink);
  if (basket && !basket.txnId) link(o, state, basket, txnId);
}

/** Items on a basket, counting quantities ("2 x pizza" is two). */
export function itemCount(basket: Pick<Basket, 'items'>): number {
  // A weight (0.87 kg of bananas) is one item; only a whole count above one adds more.
  return basket.items.reduce((n, i) => n + (Number.isInteger(i.quantity) && i.quantity > 1 ? i.quantity : 1), 0);
}

/**
 * Owner test, 16 Nov 2026: "what did I get at Tesco" answered with a spending total. With a saved basket at that shop it lists the
 * newest one's items (code, not a model): "At Tesco on Mon 16 Nov (£14.70): semi skimmed milk 2L, wholemeal bread 800G, 2 x margherita
 * pizza…". Null when the text is not that question or there is no such basket (routed as before).
 */
export function basketItemsReply(raw: string, state: UserState): string | null {
  const m = raw.toLowerCase().replace(/[’']/g, "'").replace(/[?.!]+$/, '').trim()
    .match(/^(?:what|wat)\s+(?:did|have)\s+i\s+(?:get|got|buy|bought)\s+(?:at|from|in)\s+(?:the\s+)?(.{2,30})$/);
  if (!m) return null;
  const want = m[1].replace(/\s+(?:today|yesterday|last time|earlier)$/, '').replace(/[^a-z0-9 ]/g, '').trim();
  if (!want) return null;
  const hit = [...(state.baskets ?? [])].reverse().find((b) => {
    const name = `${b.shop} ${b.shopKey}`.toLowerCase().replace(/[^a-z0-9 ]/g, '');
    return name.split(/\s+/).some((w) => w.length >= 3 && want.split(/\s+/).includes(w));
  });
  if (!hit || hit.items.length === 0) return null;
  const listed = hit.items.slice(0, 12).map((i) => `${Number.isInteger(i.quantity) && i.quantity > 1 ? `${i.quantity} x ` : ''}${i.name.toLowerCase()}`);
  const more = hit.items.length > 12 ? ` and ${hit.items.length - 12} more` : '';
  const total = hit.totalMinor !== undefined ? ` (${formatExact(hit.totalMinor)})` : '';
  const at = receiptShopShown(hit); // (never 'Shop', the name kept for a receipt with none: open item A1)
  return `${at ? `At ${at} on` : 'On'} ${formatDayShort(hit.day)}${total}: ${listed.join(', ')}${more}.`;
}
