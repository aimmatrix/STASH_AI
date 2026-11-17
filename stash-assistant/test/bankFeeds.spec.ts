// Task 2.2: real bank feeds mapped right. TrueLayer- and Mono-shaped rows go through the real adapters
// (mapTrueLayerTxn, mapMonoTxn), then the engine; the last block links a fake bank with a current account, a credit card
// and a savings account through the real link path and runs two weeks of it.
//
// The rules under test are named in the code, so a reviewer can find and change each one:
//   OWN_PAIR_RULE, CARD_PAYMENT_CREDIT_RULE, CARD_PAYMENT_WAITING_RULE, CARD_ISSUER_MATCH, UNMATCHED_TRANSFER_RULE (engine/moves.ts)
//   REFUND_RULE (engine/filters.ts, engine/day.ts), REFUND_LOOKBACK_DAYS (engine/refunds.ts)
//   MONTH_WORD_RULE (engine/normalise.ts)
//   the existing p2p_in question for money from a person (engine/questions.ts, engine/answers.ts)
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { addDays, localAt } from '../src/clock';
import { analyse, obligationTxnIds } from '../src/engine/analyse';
import { applyAnswer } from '../src/engine/answers';
import { spentBetween } from '../src/engine/day';
import { CARD_CREDIT_LATE_DAYS, CARD_PAYMENT_WINDOW_DAYS, OWN_PAIR_WINDOW_DAYS, cardPaymentWaits, resolveMoves, transferKey } from '../src/engine/moves';
import { normaliseKey } from '../src/engine/normalise';
import { REFUND_LOOKBACK_DAYS } from '../src/engine/refunds';
import { weekReview } from '../src/engine/week';
import { planWeek } from '../src/engine/budget';
import { mapMonoTxn, type MonoTxn } from '../src/bank/mono';
import { mapTrueLayerTxn, type TlAccountRef, type TlTxn } from '../src/bank/truelayer';
import { completeRelink } from '../src/bank/sync';
import { digestFigures } from '../src/copy/linking';
import { handleInbound } from '../src/brain/router';
import { refresh } from '../src/brain/context';
import { advanceTo } from '../src/scheduler/scheduler';
import type { Analysis, AnswerRule, IsoDay, Pence, Question, Txn } from '../src/types';
import { bankWorld, type BankItem, type BankWorld } from './support/fakeBank';

const MON = '2026-11-09'; // a Monday
const D = (n: number) => addDays(MON, n);
const at = (day: string, hhmm: string) => localAt(day, hhmm).toISOString();

const spy = { fetch: vi.fn() };
let realFetch: typeof fetch;
beforeEach(() => { realFetch = globalThis.fetch; globalThis.fetch = spy.fetch as unknown as typeof fetch; spy.fetch.mockReset(); });
afterEach(() => { globalThis.fetch = realFetch; expect(spy.fetch).not.toHaveBeenCalled(); });

// ---------------------------------------------------------------------------
// Fixtures: rows the way the banks send them
// ---------------------------------------------------------------------------

const CUR: TlAccountRef = { id: 'cur', card: false };
const CUR2: TlAccountRef = { id: 'cur2', card: false };
const CARD: TlAccountRef = { id: 'crd', card: true }; // a card whose issuer the bank did not name
/** A linked American Express card, named the way TrueLayer lists it (display name + provider). */
const AMEX_CARD: TlAccountRef = { id: 'crd', card: true, name: 'Platinum Cashback American Express' };
const BARCLAYCARD_CARD: TlAccountRef = { id: 'crd', card: true, name: 'Rewards Barclaycard' };
const MBNA_CARD: TlAccountRef = { id: 'crd2', card: true, name: 'Low Rate MBNA' };

/** A TrueLayer row. Pounds are signed here (negative = money out); the bank sends the amount unsigned with DEBIT or CREDIT. */
function tlRow(id: string, day: IsoDay, description: string, pounds: number, o: { category?: string; merchant?: string } = {}): TlTxn {
  return {
    transaction_id: id, timestamp: `${day}T10:00:00Z`, description, amount: Math.abs(pounds), currency: 'GBP',
    transaction_type: pounds < 0 ? 'DEBIT' : 'CREDIT',
    ...(o.category ? { transaction_category: o.category } : {}), ...(o.merchant ? { merchant_name: o.merchant } : {}),
  };
}
const tl = (account: TlAccountRef, row: TlTxn, own: string[] = []): Txn => mapTrueLayerTxn(row, own, account);

/** A Mono row (kobo). */
function monoRow(id: string, day: IsoDay, narration: string, naira: number): MonoTxn {
  return { id, narration, amount: Math.abs(naira) * 100, type: naira < 0 ? 'debit' : 'credit', date: `${day}T10:00:00Z` };
}

const run = (txns: Txn[], asOf: IsoDay, rules: AnswerRule[] = [], prior?: Question[]): Analysis => analyse({ txns, asOf, rules, prior });
const typeOf = (a: Analysis, id: string) => a.txns.find((t) => t.id === id)?.type;
/** Everyday spending net of refunds, as the week and the day count it. */
const spent = (a: Analysis, from: IsoDay, to: IsoDay): Pence => spentBetween(a.txns, obligationTxnIds(a), from, to);
const askedAbout = (a: Analysis, key: string) => a.questions.find((q) => q.kind === 'p2p_in' && q.subjectId === key);

/** Twelve months of ACME pay and rent so the budget has something to work from; none of it lands in the weeks the tests count. */
function steady(): Txn[] {
  const rows: Txn[] = [];
  for (const m of ['2026-06', '2026-07', '2026-08', '2026-09', '2026-10']) {
    rows.push(tl(CUR, tlRow(`pay-${m}`, `${m}-28`, 'ACME LTD', 2400, { category: 'CREDIT' })));
    rows.push(tl(CUR, tlRow(`rent-${m}`, `${m}-12`, 'RENT', -800, { category: 'STANDING_ORDER' })));
  }
  return rows;
}

// ===========================================================================
describe('1. moves between the user\'s own accounts are not spending and not income', () => {
  const OUT = tlRow('o1', D(1), 'ONLINE TRANSFER 20-45-45 31204455', -500, { category: 'TRANSFER' });
  const IN = tlRow('i1', D(1), 'ONLINE TRANSFER 20-12-34 90817766', 500, { category: 'TRANSFER' });

  it('TrueLayer: £500 out of one account and £500 into another the same day is one move: neither spending nor income', () => {
    const txns = [...steady(), tl(CUR, OUT), tl(CUR2, IN)];
    const a = run(txns, D(3));
    expect(typeOf(a, 'tl_o1')).toBe('transfer_own');
    expect(typeOf(a, 'tl_i1')).toBe('transfer_own');
    expect(spent(a, MON, D(6))).toBe(0);
    expect(a.incomes.some((s) => s.txnIds.includes('tl_i1'))).toBe(false);
    // The stored payments are untouched: the move is read at analysis time.
    expect(txns.find((t) => t.id === 'tl_o1')!.type).toBe('faster_payment');
  });

  it('the same £500 out with NOTHING to pair it with is not assumed: it counts while Stash asks ONE question, and the answer corrects it (UNCERTAIN_MONEY_RULE)', () => {
    const a = run([...steady(), tl(CUR, OUT)], D(3));
    expect(a.txns.find((t) => t.id === 'tl_o1')).toMatchObject({ unsure: true, type: 'faster_payment' });
    expect(spent(a, MON, D(6))).toBe(50000); // provisional: money out counts while the question waits
    const qs = a.questions.filter((q) => q.kind === 'own_or_spend');
    expect(qs).toHaveLength(1);
    const answered = (key: string) => {
      const r = applyAnswer({ analysis: a, questionId: qs[0].id, optionKey: key, at: at(D(3), '10:00') });
      if (!r.ok) throw new Error('answer failed');
      return run([...steady(), tl(CUR, OUT)], D(3), r.rules);
    };
    expect(spent(answered('2'), MON, D(6))).toBe(50000);
    expect(spent(answered('1'), MON, D(6))).toBe(0);
  });

  it(`pairs only inside ${OWN_PAIR_WINDOW_DAYS} days, and only when each side has exactly one possible partner`, () => {
    const late = run([...steady(), tl(CUR, OUT), tl(CUR2, { ...IN, timestamp: `${D(1 + OWN_PAIR_WINDOW_DAYS + 1)}T10:00:00Z` })], D(9));
    expect(late.txns.find((t) => t.id === 'tl_o1')!.unsure).toBe(true); // not paired, so it is asked about
    // Two £500 credits could both be the partner: not sure, so neither is paired (and neither is silently counted as pay).
    const two = run([...steady(), tl(CUR, OUT), tl(CUR2, IN), tl(CUR2, { ...IN, transaction_id: 'i2' })], D(3));
    expect(two.txns.find((t) => t.id === 'tl_o1')!.unsure).toBe(true);
    expect(['tl_i1', 'tl_i2'].map((id) => typeOf(two, id))).toEqual(['faster_payment', 'faster_payment']);
  });

  it('never pairs a purchase with a credit: a £25 card purchase and a £25 payment from a friend are two things', () => {
    const buy = tlRow('b1', D(1), 'JOES PIZZA', -25, { category: 'PURCHASE' });
    const friend = tlRow('f1', D(1), 'J SMITH', 25, { category: 'CREDIT' });
    const a = run([...steady(), tl(CARD, buy), tl(CUR, friend)], D(3));
    expect(typeOf(a, 'tl_b1')).toBe('card');
    expect(spent(a, MON, D(6))).toBe(2500);
    expect(askedAbout(a, 'J SMITH')).toBeDefined();
  });

  it('never pairs money going to one person with money coming from another', () => {
    const out = tlRow('p1', D(1), 'FASTER PAYMENT TO A PATEL', -150, { category: 'TRANSFER' });
    const inn = tlRow('p2', D(1), 'FASTER PAYMENT FROM K JONES', 150, { category: 'TRANSFER' });
    const a = run([...steady(), tl(CUR, out), tl(CUR2, inn)], D(3));
    expect(typeOf(a, 'tl_p1')).toBe('faster_payment');
    expect(typeOf(a, 'tl_p2')).toBe('faster_payment');
    expect(spent(a, MON, D(6))).toBe(15000);
  });

  it('TrueLayer: a transfer that names the user\'s savings account is theirs at the door; a savings pot is Savings, not spending', () => {
    const own = ['CURRENT', 'EASY SAVER'];
    const toSaver = tl(CUR, tlRow('s1', D(1), 'TRANSFER TO EASY SAVER', -100, { category: 'TRANSFER' }), own);
    const toPot = tl(CUR, tlRow('s2', D(2), 'TO SAVINGS POT HOLIDAY', -50, { category: 'TRANSFER' }), own);
    const roundUp = tl(CUR, tlRow('s3', D(2), 'POT TRANSFER ROUND UP', -3, { category: 'TRANSFER' }), own);
    expect(toSaver.type).toBe('transfer_own');
    const a = run([...steady(), toSaver, toPot, roundUp], D(3));
    expect(spent(a, MON, D(6))).toBe(0);
    expect(a.txns.find((t) => t.id === 'tl_s2')!.category).toBe('Savings');
    expect(a.txns.find((t) => t.id === 'tl_s3')!.category).toBe('Savings');
  });

  it('Mono: a transfer to or from the account holder\'s own name (either order) or "to self" is a move; to someone else is not', () => {
    const own = ['Samuel Olamide'];
    const self1 = mapMonoTxn(monoRow('m1', D(1), 'NIP/KUDA/OLAMIDE SAMUEL/TRANSFER 1', -50000), own);
    const self2 = mapMonoTxn(monoRow('m2', D(1), 'TRANSFER TO SELF', -20000), own);
    const back = mapMonoTxn(monoRow('m3', D(2), 'NIP/OPAY/SAMUEL OLAMIDE/TRANSFER 4', 50000), own);
    const other = mapMonoTxn(monoRow('m4', D(2), 'NIP/KUDA/ADA OBI/TRANSFER 2', -15000), own);
    expect([self1, self2, back].map((t) => t.type)).toEqual(['transfer_own', 'transfer_own', 'transfer_own']);
    expect(other.type).toBe('faster_payment');
    const a = run([self1, self2, back, other], D(3));
    expect(spent(a, MON, D(6))).toBe(1500000);
    expect(a.incomes.length).toBe(0);
    expect(askedAbout(a, 'SAMUEL OLAMIDE')).toBeUndefined();
  });

  it('TrueLayer: a credit the bank classifies as a transfer (no category) is read as a transfer, not as pay', () => {
    const row = { ...tlRow('c9', D(1), 'FROM 20-12-34 90817766', 70), transaction_classification: ['Transfers'] };
    expect(tl(CUR2, row).type).toBe('faster_payment');
    expect(tl(CUR2, tlRow('c8', D(1), 'FROM 20-12-34 90817766', 70)).type).toBe('bacs');
  });

  it('Mono: a saving platform (PiggyVest) is savings, not spending', () => {
    const save = mapMonoTxn(monoRow('m5', D(1), 'NIP/PIGGYVEST/PIGGYVEST LIMITED/AUTOSAVE', -30000), []);
    const a = run([save], D(3));
    expect(a.txns[0].category).toBe('Savings');
    expect(spent(a, MON, D(6))).toBe(0);
  });
});

// ===========================================================================
describe('2. a credit card\'s purchases count once; its payment is not counted again', () => {
  const purchases = (card: TlAccountRef = CARD) => [
    tl(card, tlRow('c1', D(0), 'DELIVEROO', -30, { category: 'PURCHASE' })),
    tl(card, tlRow('c2', D(1), 'TESCO STORES 3317', -20, { category: 'PURCHASE' })),
  ];

  it('the card payment from the current account and the matching credit on the card are both left out; the purchases count once', () => {
    const payOut = tl(CUR, tlRow('p1', D(2), 'AMEX PAYMENT', -50, { category: 'DIRECT_DEBIT' }));
    const payIn = tl(CARD, tlRow('p2', D(3), 'PAYMENT RECEIVED - THANK YOU', 50, { category: 'CREDIT' }));
    const a = run([...steady(), ...purchases(), payOut, payIn], D(5));
    expect(typeOf(a, 'tl_p1')).toBe('transfer_own');
    expect(typeOf(a, 'tl_p2')).toBe('transfer_own');
    expect(spent(a, MON, D(6))).toBe(5000); // £30 + £20, once
    expect(a.incomes.some((s) => s.txnIds.includes('tl_p2'))).toBe(false);
  });

  it('a card bill paid every month by direct debit is not a bill of its own (it would be the card\'s purchases twice)', () => {
    const txns = [...steady()];
    for (const [n, day] of [['07', '2026-07-03'], ['08', '2026-08-03'], ['09', '2026-09-03'], ['10', '2026-10-03']]) {
      const amount = 180 + Number(n) * 3; // a different bill each month
      txns.push(tl(CUR, tlRow(`dd${n}`, day, 'AMEX PAYMENT', -amount, { category: 'DIRECT_DEBIT' })));
      txns.push(tl(CARD, tlRow(`cr${n}`, addDays(day, 1), 'DIRECT DEBIT PAYMENT - THANK YOU', amount, { category: 'CREDIT' })));
    }
    const a = run(txns, D(0));
    expect(a.obligations.map((o) => o.key)).toEqual(['RENT']);
  });

  it('a payment to a LINKED card\'s company waits uncounted for the card\'s credit; with no credit by the end of the window it counts on its own day (CARD_PAYMENT_WAITING_RULE)', () => {
    const payOut = tl(CUR, tlRow('w1', D(2), 'BARCLAYCARD DIRECT DEBIT', -300, { category: 'DIRECT_DEBIT' }));
    const credit = tl(BARCLAYCARD_CARD, tlRow('w2', D(2 + CARD_PAYMENT_WINDOW_DAYS), 'PAYMENT RECEIVED - THANK YOU', 300, { category: 'CREDIT' }));
    const base = [...steady(), ...purchases(BARCLAYCARD_CARD), payOut];
    // Waiting: the card's purchases are what counts; the payment is not spending while its credit can still come.
    expect(spent(run(base, D(2)), MON, D(13))).toBe(5000);
    expect(spent(run(base, D(2 + CARD_PAYMENT_WINDOW_DAYS)), MON, D(13))).toBe(5000);
    // The credit lands on the last day of the window: paired, and the £300 never counts.
    const paired = run([...base, credit], D(2 + CARD_PAYMENT_WINDOW_DAYS));
    expect(spent(paired, MON, D(13))).toBe(5000);
    expect([typeOf(paired, 'tl_w1'), typeOf(paired, 'tl_w2')]).toEqual(['transfer_own', 'transfer_own']);
    // No credit by the end of the window: it counts, on the day it was paid (week 1), not on the day the wait ended.
    const expired = run(base, D(2 + CARD_PAYMENT_WINDOW_DAYS + 1));
    expect(spent(expired, MON, D(6))).toBe(35000);
    expect(spent(expired, D(2), D(2))).toBe(30000);
    expect(spent(expired, D(7), D(13))).toBe(0);
    // A credit one day after the wait ended still pairs: the payment, counted on its day meanwhile, is taken out again.
    const late = tl(BARCLAYCARD_CARD, tlRow('w3', D(2 + CARD_PAYMENT_WINDOW_DAYS + 1), 'PAYMENT RECEIVED - THANK YOU', 300, { category: 'CREDIT' }));
    expect(spent(run([...base, late], D(12)), MON, D(13))).toBe(5000);
    // Later than CARD_CREDIT_LATE_DAYS it is another payment: not paired, so the first payment keeps counting.
    const tooLate = tl(BARCLAYCARD_CARD, tlRow('w4', D(2 + CARD_CREDIT_LATE_DAYS + 1), 'PAYMENT RECEIVED - THANK YOU', 300, { category: 'CREDIT' }));
    expect(spent(run([...base, tooLate], D(2 + CARD_CREDIT_LATE_DAYS + 2)), MON, D(6))).toBe(35000);
    // With no card linked at all the bill is the only record of that spending and counts the day it lands.
    expect(spent(run([...steady(), payOut], D(2)), MON, D(6))).toBe(30000);
  });

  it('CARD_ISSUER_MATCH: with only an Amex linked, £300 to MBNA counts the day it lands, and is never paired with the Amex\'s own £300 payment credit', () => {
    const mbna = tl(CUR, tlRow('mi1', D(2), 'MBNA', -300, { category: 'TRANSFER' }));
    const amexBuys = purchases(AMEX_CARD);
    const sameDay = run([...steady(), ...amexBuys, mbna], D(2));
    expect(spent(sameDay, D(2), D(2))).toBe(30000);
    expect(sameDay.questions.filter((q) => q.kind === 'own_or_spend' || q.kind === 'large_one_off')).toEqual([]);
    // A £300 payment into the AMEX (paid from somewhere else) is the Amex's, not the MBNA payment's partner.
    const amexCredit = tl(AMEX_CARD, tlRow('mi2', D(3), 'PAYMENT RECEIVED - THANK YOU', 300, { category: 'CREDIT' }));
    const a = run([...steady(), ...amexBuys, mbna, amexCredit], D(4));
    expect(typeOf(a, 'tl_mi1')).toBe('faster_payment');
    expect(spent(a, MON, D(6))).toBe(35000);
    // With the MBNA linked as well, the same payment waits for the MBNA's credit instead.
    const both = run([...steady(), ...amexBuys, tl(MBNA_CARD, tlRow('mi3', D(0), 'COSTA 221', -4, { category: 'PURCHASE' })), mbna], D(2));
    expect(spent(both, D(2), D(2))).toBe(0);
  });

  it('a payment credit on the card with no matching payment found is still a payment: not income, not a refund', () => {
    const payIn = tl(CARD, tlRow('p9', D(3), 'PAYMENT RECEIVED - THANK YOU', 80, { category: 'CREDIT' }));
    const a = run([...steady(), ...purchases(), payIn], D(5));
    expect(typeOf(a, 'tl_p9')).toBe('transfer_own');
    expect(spent(a, MON, D(6))).toBe(5000);
    expect(a.incomes.some((s) => s.txnIds.includes('tl_p9'))).toBe(false);
  });

  it('a card credit that is not a payment is a refund, whatever category the bank gave it', () => {
    const a = run([...steady(), ...purchases(), tl(CARD, tlRow('r1', D(3), 'DELIVEROO REFUND', 12, { category: 'CREDIT' }))], D(5));
    expect(typeOf(a, 'tl_r1')).toBe('refund');
    expect(a.incomes.some((s) => s.txnIds.includes('tl_r1'))).toBe(false);
  });
});

// ===========================================================================
describe('3. refunds reduce spending (REFUND_RULE: in the week the refund lands, matched to a purchase of the same merchant)', () => {
  const asos = tl(CARD, tlRow('a1', D(1), 'ASOS.COM', -45, { category: 'PURCHASE' }));
  const food = (n: number, day: IsoDay, pounds: number) => tl(CUR, tlRow(`f${n}`, day, 'TESCO STORES 3317', -pounds, { category: 'PURCHASE' }));

  it('a refund lowers the week it lands in, not the week of the purchase; it is never income', () => {
    const refund = tl(CARD, tlRow('a2', D(9), 'ASOS.COM', 25, { category: 'CREDIT' }));
    const a = run([...steady(), asos, food(1, D(8), 35), refund], D(10));
    expect(spent(a, MON, D(6))).toBe(4500); // the purchase week is not rewritten
    expect(spent(a, D(7), D(13))).toBe(1000); // £35 − £25
    expect(a.txns.find((t) => t.id === 'tl_a2')!.refundOf).toBe('tl_a1');
    expect(a.incomes.some((s) => s.txnIds.includes('tl_a2'))).toBe(false);
  });

  // Hardening C4 (MON-2) changed this test: a refund before any spending that week is now carried forward inside the week (it was
  // clamped away on the empty day, so £10 counted); the week is still never below £0.
  it('never below £0 for the week, and a refund before any spending that week is carried forward inside it', () => {
    const refund = tl(CARD, tlRow('a3', D(7), 'ASOS.COM', 45, { category: 'CREDIT' }));
    const a = run([...steady(), asos, refund, food(2, D(8), 10)], D(10));
    expect(spent(a, D(7), D(13))).toBe(0);
    const b = run([...steady(), asos, refund, food(2, D(8), 60)], D(10));
    expect(spent(b, D(7), D(13))).toBe(1500);
  });

  it('two refunds can share one purchase until it is used up; a bigger one finds nothing to give back', () => {
    const r1 = tl(CARD, tlRow('b1', D(7), 'ASOS.COM', 30, { category: 'CREDIT' }));
    const r2 = tl(CARD, tlRow('b2', D(8), 'ASOS.COM', 15, { category: 'CREDIT' }));
    const r3 = tl(CARD, tlRow('b3', D(9), 'ASOS.COM', 5, { category: 'CREDIT' }));
    const a = run([...steady(), asos, r1, r2, r3, food(3, D(7), 60)], D(10));
    const ofs = ['tl_b1', 'tl_b2', 'tl_b3'].map((id) => a.txns.find((t) => t.id === id)!.refundOf);
    expect(ofs).toEqual(['tl_a1', 'tl_a1', undefined]);
    expect(spent(a, D(7), D(13))).toBe(1500); // £60 spent, £30 + £15 given back; the £5 has no purchase left to go against
  });

  it(`a refund with no purchase of that merchant in the ${REFUND_LOOKBACK_DAYS} days before it is left alone: not spending, not income`, () => {
    const old = tl(CARD, tlRow('o1', addDays(D(7), -REFUND_LOOKBACK_DAYS - 1), 'ASOS.COM', -45, { category: 'PURCHASE' }));
    const refund = tl(CARD, tlRow('o2', D(7), 'ASOS.COM', 25, { category: 'CREDIT' }));
    const a = run([...steady(), old, refund, food(4, D(8), 35)], D(10));
    expect(a.txns.find((t) => t.id === 'tl_o2')!.refundOf).toBeUndefined();
    expect(spent(a, D(7), D(13))).toBe(3500);
    expect(a.incomes.some((s) => s.txnIds.includes('tl_o2'))).toBe(false);
  });

  it('on a current account the bank marks a merchant\'s refund (merchant name, PURCHASE category) and it is read the same way', () => {
    const buy = tl(CUR, tlRow('u1', D(1), 'AMAZON.CO.UK*2K4LM', -40, { category: 'PURCHASE', merchant: 'Amazon' }));
    const back = tl(CUR, tlRow('u2', D(3), 'AMAZON.CO.UK*7H3QP', 40, { category: 'PURCHASE', merchant: 'Amazon' }));
    expect(back.type).toBe('refund');
    const a = run([...steady(), buy, back], D(5));
    expect(spent(a, MON, D(6))).toBe(0);
  });

  it('money in the bank does not mark as a refund is not one: a plain credit from a company is a plain credit, not spending relief', () => {
    const credit = tl(CUR, tlRow('x1', D(2), 'GLOBEX HOLDINGS', 40, { category: 'CREDIT' }));
    expect(credit.type).toBe('bacs');
    const unknown = tl(CUR, tlRow('x2', D(2), 'SOME PAYMENT 889', 40));
    expect(unknown.type).toBe('bacs');
    const a = run([...steady(), food(5, D(1), 40), credit, unknown], D(5));
    expect(spent(a, MON, D(6))).toBe(4000);
  });

  it('the first-link digest takes off a matched refund only, as the week does', () => {
    const refund = tl(CARD, tlRow('dg1', D(3), 'ASOS.COM', 25, { category: 'CREDIT' }));
    const stray = tl(CARD, tlRow('dg2', D(3), 'QUIRKY GIFTS', 30, { category: 'CREDIT' })); // a refund with no purchase to match
    const out = (txns: Txn[]) => digestFigures(run([...steady(), asos, ...txns], D(5)), D(5)).out;
    expect(out([])).toBe(4500);
    expect(out([refund])).toBe(2000);
    expect(out([stray])).toBe(4500);
  });

  it('the Sunday review totals use the same net figure', () => {
    const refund = tl(CARD, tlRow('v2', D(9), 'ASOS.COM', 25, { category: 'CREDIT' }));
    const a = run([...steady(), asos, food(6, D(8), 35), refund], D(13));
    const plan = planWeek({ incomes: a.incomes, obligations: a.obligations, goals: [], today: D(7), usualWeek: 0 });
    const next = planWeek({ incomes: a.incomes, obligations: a.obligations, goals: [], today: D(14), usualWeek: 0 });
    const r = weekReview({ plan, txns: a.txns, obligationTxnIds: obligationTxnIds(a), usualByCategory: {}, priorStreak: 0, nextPlan: next, goals: [] });
    expect(r.spent).toBe(1000);
    expect(r.topCategory).toMatchObject({ category: 'Food', spent: 3500 });
  });
});

// ===========================================================================
describe('4. money in from a person is asked about, not counted as income until answered, and the answer is remembered', () => {
  const friend = (id: string, day: IsoDay, pounds: number, description = 'J SMITH') => tl(CUR, tlRow(id, day, description, pounds, { category: 'CREDIT' }));

  it('TrueLayer: £50 from "J SMITH" is a Faster Payment from a person (not salary, not a refund); one p2p_in question, nothing counted', () => {
    const t = friend('j1', D(2), 50);
    expect(t.type).toBe('faster_payment');
    const base = run(steady(), D(3));
    const a = run([...steady(), t], D(3));
    const q = askedAbout(a, 'J SMITH');
    expect(q).toBeDefined();
    expect(a.questions.filter((x) => x.kind === 'p2p_in')).toHaveLength(1);
    expect(q!.prompt).toContain('£50');
    expect(q!.options.map((o) => o.label)).toEqual(['Part of my income', 'Someone paying me back', 'Something else']);
    const stream = a.incomes.find((s) => s.key === 'J SMITH')!;
    expect(stream).toMatchObject({ kind: 'person', counted: false, status: 'needs_answer' });
    // The plan is exactly what it was without the £50.
    const plan = (x: Analysis) => planWeek({ incomes: x.incomes, obligations: x.obligations, goals: [], today: D(0), usualWeek: 0 });
    expect(plan(a).incomeWeekly).toBe(plan(base).incomeWeekly);
  });

  it('the payment\'s reference is not part of who paid: "J SMITH REF RENT" every month is asked about, not counted as pay; one answer covers "FASTER PAYMENT RECEIVED J SMITH REF DINNER"', () => {
    const monthly = ['2026-08-01', '2026-09-01', '2026-10-01', '2026-11-01'].map((d, n) => friend(`rr${n}`, d, 300, 'J SMITH REF RENT'));
    const a = run([...steady(), ...monthly], D(3));
    expect(a.incomes.find((s) => s.key === 'J SMITH')).toMatchObject({ kind: 'person', counted: false, status: 'needs_answer' });
    expect(a.incomes.filter((s) => s.counted).map((s) => s.key)).toEqual(['ACME LTD']);
    expect(askedAbout(a, 'J SMITH')).toBeDefined();
    for (const d of ['FASTER PAYMENT RECEIVED J SMITH REF DINNER', 'FROM J SMITH REF DINNER']) {
      const t = friend('rr9', D(2), 50, d);
      expect(t.type, d).toBe('faster_payment');
      expect(normaliseKey(t), d).toBe('J SMITH');
    }
  });

  it('a company paying in (an employer) is still pay, and "salary" in the text is never taken for a person', () => {
    expect(tl(CUR, tlRow('e1', D(1), 'ACME LTD', 2400, { category: 'CREDIT' })).type).toBe('bacs');
    expect(tl(CUR, tlRow('e2', D(1), 'JANE DOE SALARY', 2400, { category: 'CREDIT' })).type).toBe('bacs');
    expect(tl(CUR, tlRow('e3', D(1), 'BRIGHT PATH PAYROLL', 2400, { category: 'CREDIT' })).type).toBe('bacs');
  });

  it('"payback": not income now, never asked again about that payer, and the next payment from them is not counted either', () => {
    const first = [...steady(), friend('j1', D(2), 50)];
    const a1 = run(first, D(3));
    const r = applyAnswer({ analysis: a1, questionId: askedAbout(a1, 'J SMITH')!.id, optionKey: '2', at: at(D(3), '10:00') });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const prior = a1.questions.map((q) => (q.id === r.question.id ? r.question : q));
    const a2 = run([...first, friend('j2', D(9), 20, 'J SMITH BIRTHDAY')], D(10), r.rules, prior);
    expect(a2.questions.filter((q) => q.kind === 'p2p_in' && q.status !== 'answered')).toEqual([]);
    expect(a2.incomes.filter((s) => s.counted).map((s) => s.key)).toEqual(['ACME LTD']);
    // Both payments are one payer, 'J SMITH', and both are set aside as not income.
    expect(a2.incomes.find((s) => s.key === 'J SMITH')).toMatchObject({ status: 'excluded', counted: false, txnIds: ['tl_j1', 'tl_j2'] });
  });

  it('"part of my income": counted from then on', () => {
    const first = [...steady(), friend('j1', D(2), 50)];
    const a1 = run(first, D(3));
    const r = applyAnswer({ analysis: a1, questionId: askedAbout(a1, 'J SMITH')!.id, optionKey: '1', at: at(D(3), '10:00') });
    if (!r.ok) throw new Error('answer failed');
    const a2 = run(first, D(3), r.rules);
    expect(a2.incomes.find((s) => s.key === 'J SMITH')).toMatchObject({ counted: true, status: 'confirmed' });
  });

  it('Mono: a transfer in from a named person is asked about the same way (NIP and "TRANSFER FROM")', () => {
    const nip = mapMonoTxn(monoRow('m1', D(2), 'NIP/KUDA/ADA OBI/TRANSFER 1', 25000), ['Samuel Olamide']);
    const trf = mapMonoTxn(monoRow('m2', D(3), 'TRANSFER FROM CHIDI OKAFOR - rent share', 40000), ['Samuel Olamide']);
    expect([nip.type, trf.type]).toEqual(['faster_payment', 'faster_payment']);
    expect(trf.description).toBe('CHIDI OKAFOR');
    const a = run([nip, trf], D(4));
    expect(askedAbout(a, 'ADA OBI')).toBeDefined();
    expect(askedAbout(a, 'CHIDI OKAFOR')).toBeDefined();
    expect(a.incomes.filter((s) => s.counted)).toHaveLength(0);
  });
});

// ===========================================================================
describe('5. a bill reference with a month word is one recurring bill (MONTH_WORD_RULE)', () => {
  it.each([
    ['RENT MAR', 'RENT'],
    ['RENT APR', 'RENT'],
    ['RENT MARCH 2026', 'RENT'],
    ['COUNCIL TAX NOV 26', 'COUNCIL TAX'],
    ['COUNCIL TAX DEC', 'COUNCIL TAX'],
    ['STANDING ORDER TO RENT MAY', 'RENT'],
    ['RENT MAR/26', 'RENT'],
    ['PUREGYM OCT', 'PUREGYM'],
  ])('%s -> %s', (description, key) => {
    expect(normaliseKey({ description })).toBe(key);
  });

  it('genuinely different things stay different: a name, a different bill, the first word, a month with nothing before it', () => {
    expect(normaliseKey({ description: 'FASTER PAYMENT TO SARAH MAY' })).toBe('SARAH MAY');
    expect(normaliseKey({ description: 'FASTER PAYMENT TO WILLIAM JUNE' })).toBe('WILLIAM JUNE');
    expect(normaliseKey({ description: 'RENT GARAGE MAR' })).toBe('RENT GARAGE');
    expect(normaliseKey({ description: 'RENT GARAGE MAR' })).not.toBe(normaliseKey({ description: 'RENT MAR' }));
    expect(normaliseKey({ description: 'MARCH CAFE' })).toBe('MARCH CAFE');
    expect(normaliseKey({ description: 'JAN SMITH' })).toBe('JAN SMITH');
    expect(normaliseKey({ description: 'RENT' })).toBe('RENT');
    expect(normaliseKey({ description: 'COUNCIL TAX' })).not.toBe(normaliseKey({ description: 'WATER' }));
  });

  it('five months of "RENT <month>" are ONE monthly bill of £800, not five single payments counted as spending', () => {
    const rows: Txn[] = ['JUL', 'AUG', 'SEP', 'OCT', 'NOV'].map((m, n) =>
      tl(CUR, tlRow(`r${n}`, `2026-${String(7 + n).padStart(2, '0')}-12`, `RENT ${m}`, -800, { category: 'STANDING_ORDER' })));
    const a = run([...steady().filter((t) => !t.id.startsWith('tl_rent')), ...rows], D(5));
    const rent = a.obligations.filter((o) => o.key === 'RENT');
    expect(rent).toHaveLength(1);
    expect(rent[0]).toMatchObject({ cadence: 'monthly', amount: 80000, kind: 'housing' });
    expect(rent[0].txnIds).toHaveLength(5);
    // The November payment is the bill, so it is not everyday spending.
    expect(spent(a, '2026-11-09', '2026-11-15')).toBe(0);
  });
});

// ===========================================================================
describe('6. nothing here regresses relinking: cash logs stay, nothing is doubled, the readings stay the same', () => {
  const history = (): BankItem[] => [
    { id: 'pay1', at: '2026-09-28T09:00:00Z', desc: 'ACME LTD', amount: 2400, type: 'CREDIT', category: 'CREDIT' },
    { id: 'pay2', at: '2026-10-28T09:00:00Z', desc: 'ACME LTD', amount: 2400, type: 'CREDIT', category: 'CREDIT' },
  ];
  const week: BankItem[] = [
    { id: 'k1', at: `${D(0)}T10:00:00Z`, desc: 'DELIVEROO', amount: 30, type: 'DEBIT', category: 'PURCHASE', account: 'crd' },
    { id: 'k2', at: `${D(1)}T10:00:00Z`, desc: 'AMEX PAYMENT', amount: 30, type: 'DEBIT', category: 'DIRECT_DEBIT' },
    { id: 'k3', at: `${D(2)}T10:00:00Z`, desc: 'PAYMENT RECEIVED - THANK YOU', amount: 30, type: 'CREDIT', category: 'CREDIT', account: 'crd' },
  ];

  it('a new connection with new payment ids: the cash log stays, every payment is stored once, the card payment is still not spending', async () => {
    const w = await bankWorld({ clock: 'virtual', start: at(MON, '09:00'), history: history(), extra: week, setup: (b) => { b.cards.push('crd'); } });
    await advanceTo(w.deps, localAt(D(2), '13:30'));
    const state = () => w.store.require(w.userId);
    await handleInbound(w.deps, { userId: w.userId, text: 'spent £8 cash on a haircut', channel: 'simulator' });
    const cash = state().txns.find((t) => t.type === 'cash_manual')!;
    const before = state().txns.length;
    const weekSpent = () => { const a = refresh(state(), w.clock.now()).analysis; return spentBetween(a.txns, obligationTxnIds(a), MON, D(6)); };
    expect(weekSpent()).toBe(3000 + 800); // the card purchase and the cash log; the card payment (£30 out, £30 in) is neither

    w.bank.items = w.bank.items.map((i) => ({ ...i, id: `n-${i.id}` }));
    w.bank.refreshToken = 'rt-fresh-dddddddd';
    const linked = await w.deps.bank!.providers.truelayer.finish({ token: 't', callbackUrl: '', query: { code: 'again' } });
    await completeRelink(w.deps, state(), linked);
    expect(state().txns.find((t) => t.id === cash.id)).toMatchObject({ amount: -800, type: 'cash_manual' });
    expect(state().txns.length).toBe(before);
    expect(weekSpent()).toBe(3800);
  });
});

// ===========================================================================
describe('7. two weeks of one realistic TrueLayer feed: current account + credit card + savings', () => {
  // Salary on the 28th and rent on the 12th (with the month in the reference) fill the history; everything else lands in the two weeks.
  const history = (): BankItem[] => {
    const rows: BankItem[] = [];
    for (const m of ['2026-07', '2026-08', '2026-09', '2026-10']) {
      rows.push({ id: `pay-${m}`, at: `${m}-28T09:00:00Z`, desc: 'ACME LTD', amount: 2400, type: 'CREDIT', category: 'CREDIT' });
    }
    ['JUL', 'AUG', 'SEP', 'OCT'].forEach((mon, n) => {
      rows.push({ id: `rent-${mon}`, at: `2026-${String(7 + n).padStart(2, '0')}-12T09:00:00Z`, desc: `RENT ${mon}`, amount: 800, type: 'DEBIT', category: 'STANDING_ORDER' });
    });
    return rows;
  };
  const cur = (id: string, day: IsoDay, desc: string, pounds: number, category: string): BankItem =>
    ({ id, at: `${day}T10:00:00Z`, desc, amount: Math.abs(pounds), type: pounds < 0 ? 'DEBIT' : 'CREDIT', category });
  const card = (id: string, day: IsoDay, desc: string, pounds: number, category: string): BankItem => ({ ...cur(id, day, desc, pounds, category), account: 'crd' });

  const ledger = (): BankItem[] => [
    // ---- week 1 (Mon 9 - Sun 15 Nov) ----
    cur('w1a', D(0), 'PRET A MANGER', -4.5, 'PURCHASE'),                  //   £4.50
    card('w1b', D(1), 'ASOS.COM', -45, 'PURCHASE'),                       //  £45.00  (card)
    cur('w1c', D(1), 'TESCO STORES 3317', -12.2, 'PURCHASE'),             //  £12.20
    cur('w1d', D(2), 'J SMITH', 50, 'CREDIT'),                            //  from a friend: asked, not income
    cur('w1e', D(3), 'TRANSFER TO EASY SAVER', -100, 'TRANSFER'),         //  to savings: not spending
    card('w1f', D(3), 'DELIVEROO', -18, 'PURCHASE'),                      //  £18.00  (card)
    cur('w1g', D(3), 'RENT NOV', -800, 'STANDING_ORDER'),                 //  the rent: a bill, not spending
    card('w1h', D(4), 'TESCO STORES 3317', -22.3, 'PURCHASE'),            //  £22.30  (card)
    cur('w1i', D(5), 'AMEX PAYMENT', -300, 'DIRECT_DEBIT'),               //  card payoff, out of the account
    card('w1j', D(6), 'PAYMENT RECEIVED - THANK YOU', 300, 'CREDIT'),     //  card payoff, into the card
    cur('w1k', D(6), 'SHELL 4412', -30, 'PURCHASE'),                      //  £30.00
    // ---- week 2 (Mon 16 - Sun 22 Nov) ----
    cur('w2a', D(7), 'PRET A MANGER', -5, 'PURCHASE'),                    //   £5.00
    card('w2b', D(8), 'TESCO STORES 3317', -35, 'PURCHASE'),              //  £35.00  (card)
    card('w2c', D(9), 'ASOS.COM', 25, 'CREDIT'),                          //  refund of £25 of the ASOS order: -£25.00
    cur('w2d', D(9), 'J SMITH', 20, 'CREDIT'),                            //  the same friend again: not asked, not counted
    cur('w2e', D(10), 'TO SAVINGS POT', -50, 'TRANSFER'),                 //  a savings pot: not spending
    cur('w2f', D(10), 'UBER *TRIP 8H2K', -14, 'PURCHASE'),                //  £14.00
    card('w2g', D(11), 'COSTA 221', -6, 'PURCHASE'),                      //   £6.00  (card)
    card('w2h', D(12), 'PAYMENT RECEIVED - THANK YOU', 80, 'CREDIT'),     //  paid from another account: a payment, not income
    cur('w2i', D(13), 'AMAZON.CO.UK*2K4LM', -19.99, 'PURCHASE'),          //  £19.99
  ];

  // What the engine must say. Spending is everyday spending only: no rent, no savings, no card payments, refunds taken off.
  const WEEK1 = 450 + 4500 + 1220 + 1800 + 2230 + 3000;          // 13,200
  const WEEK2 = 500 + 3500 - 2500 + 1400 + 600 + 1999;           //  5,499
  const PER_DAY = [450, 5720, 0, 1800, 2230, 0, 3000, 500, 3500, 0, 1400, 600, 0, 1999]; // spent TODAY at 13:30. Saturday: the £300 Amex payment waits for the linked Amex's credit (CARD_PAYMENT_WAITING_RULE), which shows on Sunday. Wed week 2: the refund is taken off the week so far
  const SALARY_WEEKLY = Math.round((240000 * 12) / 52);           // 55,385
  const RENT_WEEKLY = Math.round((80000 * 12) / 52);              // 18,462

  let w: BankWorld;
  const state = () => w.store.require(w.userId);
  const perDay: number[] = [];
  const weekToDate: number[] = [];
  let questionAfterFriend: Question | undefined;
  let questionsAfterSecondFriend = 0;

  beforeEach(async () => {
    if (w) return; // one run, shared by the tests below (the suite is near its time limits)
    w = await bankWorld({
      clock: 'virtual', start: at(MON, '09:00'), history: history(), extra: ledger(),
      setup: (b) => { b.cards.push('crd'); b.cardIssuers.crd = 'American Express'; b.savings.push({ id: 'sav', name: 'EASY SAVER' }); },
    });
    for (let k = 0; k < 14; k++) {
      await advanceTo(w.deps, localAt(D(k), '13:30'));
      const snap = refresh(state(), w.clock.now());
      perDay.push(snap.day.spentToday);
      weekToDate.push(snap.day.spentBeforeToday + snap.day.spentToday);
      if (k === 2) {
        questionAfterFriend = state().questions.find((q) => q.kind === 'p2p_in');
        // The user answers: paying me back.
        await handleInbound(w.deps, { userId: w.userId, text: 'paying me back', channel: 'simulator' });
      }
      if (k === 9) questionsAfterSecondFriend = state().questions.filter((q) => q.kind === 'p2p_in' && q.status !== 'answered').length;
    }
    await advanceTo(w.deps, localAt(D(13), '23:00'));
  }, 30_000);

  it('links all three accounts: the current account and the card are read, the savings account is not spending', () => {
    expect(state().bank!.accounts.map((a) => a.type).sort()).toEqual(['CREDIT_CARD', 'TRANSACTION']);
    expect(state().txns.filter((t) => t.account === 'crd').every((t) => t.onCard === true && t.cardName === 'CARD crd American Express')).toBe(true);
    expect(state().bank!.accounts.find((a) => a.id === 'crd')).toMatchObject({ type: 'CREDIT_CARD', issuer: 'American Express' });
  });

  it('what is spent TODAY on each of the 14 days is exactly the everyday spending of that day', () => {
    expect(perDay).toEqual(PER_DAY);
  });

  it('the week so far at each day\'s sync: week 1 ends at £132.00, week 2 at £54.99 (the refund taken off on Wednesday)', () => {
    expect(weekToDate[5]).toBe(450 + 4500 + 1220 + 1800 + 2230); // Saturday: the £300 Amex payment waits, uncounted, for the Amex's credit
    expect(weekToDate[6]).toBe(WEEK1); // Sunday: the card's credit has arrived and the two are paired
    expect(weekToDate[7]).toBe(500);
    expect(weekToDate[8]).toBe(4000);
    expect(weekToDate[9]).toBe(1500); // £40 spent so far, £25 refunded
    expect(weekToDate[13]).toBe(WEEK2);
  });

  it('income is the salary and nothing else: not the friend\'s £50, not the refund, not the card payments, not the savings moves', () => {
    const a = refresh(state(), localAt(D(13), '23:00')).analysis;
    expect(a.incomes.filter((s) => s.counted).map((s) => s.key)).toEqual(['ACME LTD']);
    const plan = state().plan!;
    expect(plan.incomeWeekly).toBe(SALARY_WEEKLY);
    expect(plan.obligationsWeekly).toBe(RENT_WEEKLY); // one RENT bill from "RENT JUL/AUG/SEP/OCT/NOV"
    expect(a.obligations.map((o) => o.key)).toEqual(['RENT']);
    expect(a.obligations[0].txnIds).toHaveLength(5);
    const own = a.txns.filter((t) => t.type === 'transfer_own').map((t) => t.id).sort();
    // Savings named by the user's own savings account or a savings pot, both sides of the card payoff, and the unpaired payment into the card.
    expect(own).toEqual(['tl_w1e', 'tl_w1i', 'tl_w1j', 'tl_w2e', 'tl_w2h']);
  });

  it('the friend is asked about ONCE, with one question, and the answer is remembered for the second payment', () => {
    expect(questionAfterFriend).toMatchObject({ kind: 'p2p_in', subjectId: 'J SMITH' });
    expect(questionAfterFriend!.prompt).toContain('£50');
    expect(state().rules).toEqual([expect.objectContaining({ key: 'J SMITH', meaning: 'payback', direction: 'in' })]);
    expect(questionsAfterSecondFriend).toBe(0);
    expect(state().outbox.filter((m) => m.kind === 'question' && m.text.includes('J SMITH'))).toHaveLength(1);
  });

  it('no "pay landed" text, and no over-budget text for the refund or the savings moves', () => {
    const kindsSent = state().outbox.map((m) => m.kind);
    expect(kindsSent).not.toContain('income_landed');
    // One over-budget text: Tuesday's real £57.20 against £56 (the £45 ASOS order). None for the Amex payoff on Saturday (the
    // linked Amex's purchases are what counts), the refund or the savings moves.
    expect(state().outbox.filter((m) => m.kind === 'over_alert').map((m) => m.at.slice(0, 10))).toEqual([D(1)]);
  });

  it('the two Sunday reviews total exactly the week\'s spending', () => {
    const reviews = state().outbox.filter((m) => m.kind === 'weekly_review');
    expect(reviews).toHaveLength(2);
    const a = refresh(state(), localAt(D(13), '23:00')).analysis;
    const ids = obligationTxnIds(a);
    expect(spentBetween(a.txns, ids, MON, D(6))).toBe(WEEK1);
    expect(spentBetween(a.txns, ids, D(7), D(13))).toBe(WEEK2);
    expect(reviews[0].text).toContain('£132 of');
    expect(reviews[1].text).toContain('£55 of'); // £54.99 shown rounded up, as the review always does
    // Same figures straight from the engine's own review of each week.
    const budget = (today: IsoDay) => planWeek({ incomes: a.incomes, obligations: a.obligations, goals: [], today, usualWeek: 0 });
    const review = (start: IsoDay) => weekReview({
      plan: budget(start), txns: a.txns, obligationTxnIds: ids, usualByCategory: {}, priorStreak: 0, nextPlan: budget(addDays(start, 7)), goals: [],
    });
    expect(review(MON).spent).toBe(WEEK1);
    expect(review(D(7)).spent).toBe(WEEK2);
    expect(review(D(7)).left).toBe(review(D(7)).budget - WEEK2);
  });
});

// ===========================================================================
describe('R1. government and company payers stay pay or benefits; nothing uncounted is left without a question', () => {
  const monthly = (prefix: string, desc: string, pounds: number, days: IsoDay[]) =>
    days.map((d, n) => tl(CUR, tlRow(`${prefix}${n}`, d, desc, pounds, { category: 'CREDIT' })));
  const months = ['2026-07-05', '2026-08-05', '2026-09-05', '2026-10-05', '2026-11-05'];
  const fourWeekly = ['2026-08-03', '2026-08-31', '2026-09-28', '2026-10-26', '2026-11-23'].map((d) => addDays(d, -14));

  it.each([['DWP UC'], ['DWP PIP'], ['HMRC CHILD BENEFIT'], ['NHS BSA'], ['SLC'], ['HMRC TAX CREDITS'], ['GOV.UK PAYMENT'], ['DEPT FOR WORK AND PENSIONS']])(
    '%s is paid in as a plain credit (bacs), never as money from a person', (name) => {
      expect(tl(CUR, tlRow('g1', D(1), name, 600, { category: 'CREDIT' })).type).toBe('bacs');
    });

  it('DWP UC, DWP PIP and HMRC CHILD BENEFIT are counted as benefits, as before this task; NHS BSA is not a friend', () => {
    const txns = [
      ...monthly('uc', 'DWP UC', 650, months),
      ...monthly('pip', 'DWP PIP', 184.3, fourWeekly.map((d) => addDays(d, 0))),
      ...monthly('cb', 'HMRC CHILD BENEFIT', 101.6, months),
      ...monthly('nhs', 'NHS BSA', 740, months),
    ];
    const a = run(txns, D(2));
    const byKey = (k: string) => a.incomes.find((s) => s.key === k)!;
    expect(byKey('DWP UC')).toMatchObject({ kind: 'benefit', counted: true });
    expect(byKey('DWP PIP')).toMatchObject({ kind: 'benefit', counted: true });
    expect(byKey('HMRC CHILD BENEFIT')).toMatchObject({ kind: 'benefit', counted: true });
    expect(byKey('NHS BSA').kind).not.toBe('person');
    expect(a.questions.filter((q) => q.kind === 'p2p_in')).toEqual([]);
  });

  it('a single payment from an organisation is not asked about as if it were a friend', () => {
    const a = run([...steady(), tl(CUR, tlRow('one', D(1), 'NHS BSA', 740, { category: 'CREDIT' }))], D(2));
    expect(a.questions.filter((q) => q.kind === 'p2p_in')).toEqual([]);
  });

  it('every credit stream that is left uncounted and not stopped has a question (no silent limbo)', () => {
    // A payer with no company word whose pay changes every time: not counted, so it must be asked about.
    const odd = [['2026-07-03', 310], ['2026-08-19', 95], ['2026-09-02', 640], ['2026-10-21', 180]]
      .map(([d, v], n) => tl(CUR, tlRow(`odd${n}`, d as string, 'BRIGHT HORIZONS NURSERY WAGES TOPUP', v as number, { category: 'CREDIT' })));
    const grants = [['2026-07-14', 1200], ['2026-09-30', 250], ['2026-10-30', 3100]]
      .map(([d, v], n) => tl(CUR, tlRow(`gr${n}`, d as string, 'ARTS FUND GRANT', v as number, { category: 'CREDIT' })));
    const a = run([...steady(), ...odd, ...grants], D(2));
    const limbo = a.incomes.filter((s) => s.status === 'needs_answer' && !s.counted && !s.reasons.some((r) => /stopped/i.test(r)));
    expect(limbo.length).toBeGreaterThan(0);
    for (const s of limbo) {
      expect(a.questions.some((q) => q.subjectId === s.key && q.status !== 'answered'), `${s.key} has no question`).toBe(true);
    }
  });
});

// ===========================================================================
describe('R2. "<shop> REFUND" credits are refunds, not money from a person', () => {
  it('AMAZON.CO.UK REFUND and ASOS.COM REFUND are matched refunds: spending goes down, no question about a person', () => {
    const amazon = tl(CUR, tlRow('am1', D(0), 'AMAZON.CO.UK*2K4LM', -40, { category: 'PURCHASE' }));
    const asos = tl(CARD, tlRow('as1', D(1), 'ASOS.COM', -30, { category: 'PURCHASE' }));
    const shoes = tl(CUR, tlRow('sh1', D(1), 'FOOTASYLUM', -80, { category: 'PURCHASE' }));
    const backAmazon = tl(CUR, tlRow('am2', D(3), 'AMAZON.CO.UK REFUND', 40, { category: 'CREDIT' }));
    const backAsos = tl(CUR, tlRow('as2', D(3), 'ASOS.COM REFUND', 30, { category: 'CREDIT' }));
    expect([backAmazon.type, backAsos.type]).toEqual(['refund', 'refund']);
    const a = run([...steady(), amazon, asos, shoes, backAmazon, backAsos], D(5));
    expect(a.txns.find((t) => t.id === 'tl_am2')!.refundOf).toBe('tl_am1');
    expect(a.txns.find((t) => t.id === 'tl_as2')!.refundOf).toBe('tl_as1');
    expect(a.questions.filter((q) => q.kind === 'p2p_in')).toEqual([]);
    expect(a.incomes.some((s) => /REFUND|AMAZON|ASOS/.test(s.key))).toBe(false);
    expect(spent(a, MON, D(6))).toBe(8000); // only the shoes are left of £150
  });

  it('REVERSAL and RETURN credits are refunds too; a plain "J SMITH" is still a person', () => {
    expect(tl(CUR, tlRow('rv', D(1), 'TESCO STORES REVERSAL', 12, { category: 'CREDIT' })).type).toBe('refund');
    expect(tl(CUR, tlRow('rt', D(1), 'JOHN LEWIS RETURN', 60, { category: 'CREDIT' })).type).toBe('refund');
    expect(tl(CUR, tlRow('js', D(1), 'J SMITH', 60, { category: 'CREDIT' })).type).toBe('faster_payment');
  });
});

// ===========================================================================
describe('R3. only real own-account moves are paired', () => {
  it('a rent standing order and a flatmate\'s money into a second account are two things: the rent is not hidden, the flatmate is asked about', () => {
    const rent = tl(CUR, tlRow('fx1', D(1), 'FOXTONS RENT', -650, { category: 'STANDING_ORDER' }));
    const flatmate = tl(CUR2, tlRow('fm1', D(1), 'FASTER PAYMENT FROM S PATEL', 650, { category: 'TRANSFER' }));
    const a = run([...steady().filter((t) => !t.id.startsWith('tl_rent')), rent, flatmate], D(3));
    expect(typeOf(a, 'tl_fx1')).toBe('standing_order');
    expect(typeOf(a, 'tl_fm1')).toBe('faster_payment');
    expect(spent(a, MON, D(6))).toBe(65000);
    expect(askedAbout(a, 'S PATEL')).toBeDefined();
  });

  it('£50 to J SMITH and a £50 refund on the card from a shop Stash does not know are not a move', () => {
    const toFriend = tl(CUR, tlRow('jf1', D(1), 'FASTER PAYMENT TO J SMITH', -50, { category: 'TRANSFER' }));
    const refund = tl(CARD, tlRow('jf2', D(1), 'QUIRKY GIFTS REFUND', 50, { category: 'CREDIT' }));
    const a = run([...steady(), toFriend, refund], D(3));
    expect(typeOf(a, 'tl_jf1')).toBe('faster_payment');
    expect(typeOf(a, 'tl_jf2')).toBe('refund');
    expect(spent(a, MON, D(6))).toBe(5000);
  });

  it('"ONLINE PAYMENT REF DINNER" out and K JONES £50 in are not a move: the friend is asked about, the payment out is asked about', () => {
    const out = tl(CUR, tlRow('dn1', D(1), 'ONLINE PAYMENT REF DINNER', -50, { category: 'TRANSFER' }));
    const inn = tl(CUR2, tlRow('dn2', D(1), 'K JONES', 50, { category: 'CREDIT' }));
    const a = run([...steady(), out, inn], D(3));
    expect(typeOf(a, 'tl_dn2')).toBe('faster_payment');
    expect(a.txns.find((t) => t.id === 'tl_dn1')!.unsure).toBe(true);
    expect(askedAbout(a, 'K JONES')).toBeDefined();
    expect(a.incomes.find((s) => s.key === 'K JONES')!.counted).toBe(false);
  });

  it('a real move still pairs: transfer wording and sort codes on both sides', () => {
    const a = run([...steady(), tl(CUR, tlRow('mv1', D(1), 'TRANSFER TO 20-45-45 31204455', -700, { category: 'TRANSFER' })),
      tl(CUR2, tlRow('mv2', D(1), 'TRANSFER FROM 20-12-34 90817766', 700, { category: 'TRANSFER' }))], D(3));
    expect([typeOf(a, 'tl_mv1'), typeOf(a, 'tl_mv2')]).toEqual(['transfer_own', 'transfer_own']);
    expect(a.txns.find((t) => t.id === 'tl_mv1')!.unsure).toBeUndefined();
  });
});

// ===========================================================================
describe('R4. a payment to a LINKED card\'s company waits uncounted for that card\'s credit; to a card that is not linked it counts at once', () => {
  const purchases = (card: TlAccountRef = CARD) => [
    tl(card, tlRow('lc1', D(0), 'DELIVEROO', -30, { category: 'PURCHASE' })),
    tl(card, tlRow('lc2', D(1), 'TESCO STORES 3317', -20, { category: 'PURCHASE' })),
  ];
  const questionsFor = (a: Analysis) => a.questions.filter((q) => q.kind === 'large_one_off' || q.kind === 'own_or_spend');

  it('Barclaycard paid on Friday, credited on Wednesday (5 days), the Barclaycard linked: never counted, never asked about, then paired', () => {
    const pay = tl(CUR, tlRow('bc1', D(4), 'BARCLAYCARD', -900, { category: 'DIRECT_DEBIT' }));
    const credit = tl(BARCLAYCARD_CARD, tlRow('bc2', D(9), 'PAYMENT RECEIVED - THANK YOU', 900, { category: 'CREDIT' }));
    for (let day = 4; day <= 12; day++) {
      const a = run([...steady(), ...purchases(BARCLAYCARD_CARD), pay, ...(day >= 9 ? [credit] : [])], D(day));
      expect(spent(a, MON, D(6)), `day ${day}`).toBe(5000);
      expect(questionsFor(a), `day ${day}`).toEqual([]);
    }
    const done = run([...steady(), ...purchases(BARCLAYCARD_CARD), pay, credit], D(9));
    expect([typeOf(done, 'tl_bc1'), typeOf(done, 'tl_bc2')]).toEqual(['transfer_own', 'transfer_own']);
  });

  it('a debit-card purchase the bank writes "CARD PAYMENT TO CURRYS" is a purchase, not a card bill: counted the day it is made, asked about like any big purchase', () => {
    const asCardWords = tl(CUR, tlRow('cp1', D(2), 'CARD PAYMENT TO CURRYS PC WORLD', -900, { category: 'PURCHASE' }));
    const plainShop = tl(CUR, tlRow('cp1', D(2), 'CURRYS PC WORLD', -900, { category: 'PURCHASE' }));
    const a = run([...steady(), ...purchases(AMEX_CARD), asCardWords], D(2));
    const b = run([...steady(), ...purchases(AMEX_CARD), plainShop], D(2));
    expect(spent(a, D(2), D(2))).toBe(90000);
    expect(a.questions.map((q) => q.kind)).toEqual(b.questions.map((q) => q.kind));
  });

  it('MBNA £300 paid with ANOTHER card (an Amex) linked counts the day it lands, in week 1 and its Sunday review, and is never turned into an own-account question on day 8', () => {
    const pay = tl(CUR, tlRow('mb1', D(2), 'MBNA 5412', -300, { category: 'DIRECT_DEBIT' })); // an MBNA card Stash cannot see
    expect(spent(run([...steady(), ...purchases(AMEX_CARD), pay], D(2)), D(2), D(2))).toBe(30000);
    const a = run([...steady(), ...purchases(AMEX_CARD), pay], D(6));
    expect(spent(a, MON, D(6))).toBe(35000);
    const plan = planWeek({ incomes: a.incomes, obligations: a.obligations, goals: [], today: MON, usualWeek: 0 });
    const next = planWeek({ incomes: a.incomes, obligations: a.obligations, goals: [], today: D(7), usualWeek: 0 });
    const review = weekReview({ plan, txns: a.txns, obligationTxnIds: obligationTxnIds(a), usualByCategory: {}, priorStreak: 0, nextPlan: next, goals: [] });
    expect(review.spent).toBe(35000);
    for (let day = 7; day <= 14; day++) {
      const later = run([...steady(), ...purchases(AMEX_CARD), pay], D(day));
      expect(spent(later, MON, D(6)), `day ${day}`).toBe(35000);
      expect(questionsFor(later), `day ${day}`).toEqual([]);
    }
  });

  it('AMEX £900 with NO card linked counts as spending, with no own-account question and no "one-off?" question', () => {
    const amex = tl(CUR, tlRow('ax1', D(2), 'AMEX', -900, { category: 'TRANSFER' }));
    const a = run([...steady(), amex], D(3));
    expect(spent(a, MON, D(6))).toBe(90000);
    expect(questionsFor(a)).toEqual([]);
    expect(a.txns.find((t) => t.id === 'tl_ax1')!.unsure).toBeUndefined();
  });
});

// ===========================================================================
describe('R9. a linked card\'s payment whose credit never comes: counted late, on its own day, with no late over-budget text', () => {
  it('Amex linked, £300 to AMEX on Tuesday and no credit: not counted while it waits, then week 1 holds it and nothing is sent about it', async () => {
    const w = await bankWorld({
      clock: 'virtual', start: at(MON, '09:00'),
      history: ['2026-07', '2026-08', '2026-09', '2026-10'].map((m) => ({ id: `pay-${m}`, at: `${m}-28T09:00:00Z`, desc: 'ACME LTD', amount: 2400, type: 'CREDIT' as const, category: 'CREDIT' })),
      extra: [
        { id: 'ap1', at: `${D(0)}T10:00:00Z`, desc: 'PRET A MANGER', amount: 6, type: 'DEBIT', category: 'PURCHASE', account: 'crd' },
        { id: 'ap2', at: `${D(1)}T10:00:00Z`, desc: 'AMEX', amount: 300, type: 'DEBIT', category: 'TRANSFER' },
        // A small card purchase the day the wait ends, so the over-budget check runs that day.
        { id: 'ap3', at: `${D(1 + CARD_PAYMENT_WINDOW_DAYS + 1)}T10:00:00Z`, desc: 'COSTA 221', amount: 5, type: 'DEBIT', category: 'PURCHASE', account: 'crd' },
      ],
      setup: (b) => { b.cards.push('crd'); b.cardIssuers.crd = 'American Express'; },
    });
    const state = () => w.store.require(w.userId);
    const today: number[] = [];
    for (let k = 0; k <= 10; k++) {
      await advanceTo(w.deps, localAt(D(k), '13:30'));
      today.push(refresh(state(), w.clock.now()).day.spentToday);
    }
    // Spent today never holds the £300: not on Tuesday (it waits), not on the day the wait ends (it belongs to Tuesday).
    expect(today).toEqual([600, 0, 0, 0, 0, 0, 0, 0, 0, 500, 0]);
    expect(state().outbox.filter((m) => m.kind === 'over_alert')).toEqual([]);
    const a = refresh(state(), w.clock.now()).analysis;
    expect(spentBetween(a.txns, obligationTxnIds(a), MON, D(6))).toBe(30600); // week 1 now holds the £300, on Tuesday
    expect(spentBetween(a.txns, obligationTxnIds(a), D(7), D(13))).toBe(500);
    expect(state().questions.filter((q) => q.kind === 'own_or_spend' || q.kind === 'large_one_off')).toEqual([]);
  }, 20_000);
});

// ===========================================================================
describe('R5. a transfer out Stash cannot place: own savings wording is a move, anything else is asked (UNMATCHED_TRANSFER_RULE)', () => {
  const out = (id: string, desc: string, pounds = 150) => tl(CUR, tlRow(id, D(1), desc, -pounds, { category: 'TRANSFER' }));

  it.each([['Monzo pot: Holiday'], ['HOLIDAY POT'], ['TO CHASE SAVER'], ['Easy Access Saver'], ['TO SAVINGS ACCOUNT'], ['CASH ISA'], ['ROUND UP']])(
    '%s is an own move: not spending, no question', (desc) => {
      const a = run([...steady(), out('u1', desc)], D(3));
      expect(spent(a, MON, D(6))).toBe(0);
      expect(a.questions.filter((q) => q.kind === 'own_or_spend')).toEqual([]);
      expect(a.txns.find((t) => t.id === 'tl_u1')!.type).toBe('transfer_own');
    });

  it('"TO MARCUS" (no shop, no company, no person) asks ONE question; it counts while the question waits and the answer corrects it', () => {
    const a = run([...steady(), out('u2', 'TO MARCUS')], D(3));
    const qs = a.questions.filter((q) => q.kind === 'own_or_spend');
    expect(qs).toHaveLength(1);
    expect(qs[0].prompt).toBe('Was the £150 to MARCUS your own account, or spending?');
    expect(qs[0].options.map((o) => o.label)).toEqual(['My own account', 'Spending']);
    expect(spent(a, MON, D(6))).toBe(15000);
    const answer = (freeText: string) => {
      const r = applyAnswer({ analysis: a, questionId: qs[0].id, freeText, at: at(D(3), '10:00') });
      if (!r.ok) throw new Error('answer failed');
      const after = run([...steady(), out('u2', 'TO MARCUS')], D(3), r.rules, a.questions.map((q) => (q.id === r.question.id ? r.question : q)));
      expect(after.questions.filter((q) => q.kind === 'own_or_spend' && q.status !== 'answered')).toEqual([]);
      return spent(after, MON, D(6));
    };
    expect(answer('spending, I paid Marcus')).toBe(15000);
    expect(answer('my own savings')).toBe(0);
  });

  it('seven uncertain payees in a week are all counted while their questions wait, and each answer takes its own £ out', () => {
    const payees = ['MARCUS', 'ZOPA', 'MONEYBOX', 'PLUM', 'LIQUID', 'CHIP', 'NUTMEG'];
    const txns = payees.map((p, n) => out(`q${n}`, `TO ${p}`, 100 + n));
    const a = run([...steady(), ...txns], D(3));
    expect(a.questions.filter((q) => q.kind === 'own_or_spend')).toHaveLength(7);
    expect(spent(a, MON, D(6))).toBe(72100); // £100 + £101 + ... + £106
    const first = a.questions.find((q) => q.subjectId === 'TO MARCUS')!;
    const r = applyAnswer({ analysis: a, questionId: first.id, optionKey: '1', at: at(D(3), '10:00') });
    if (!r.ok) throw new Error('answer failed');
    expect(spent(run([...steady(), ...txns], D(3), r.rules), MON, D(6))).toBe(72100 - 10000);
  });

  it('a transfer to a named person is spending, as it always was; so is a company, a shop or a bill', () => {
    for (const [id, desc] of [['p1', 'TO J SMITH'], ['p2', 'FASTER PAYMENT TO ACME PLUMBING LTD'], ['p3', 'TESCO STORES 3317'], ['p4', 'COUNCIL TAX REF 4412']]) {
      const a = run([...steady(), out(id, desc)], D(3));
      expect(spent(a, MON, D(6)), desc).toBe(15000);
      expect(a.questions.filter((q) => q.kind === 'own_or_spend'), desc).toEqual([]);
    }
  });

  it('asked once through the chat: the question is sent, the £150 counts meanwhile, and "my own savings" takes it out', async () => {
    const w = await bankWorld({
      clock: 'virtual', start: at(MON, '09:00'),
      history: ['2026-07', '2026-08', '2026-09', '2026-10'].map((m) => ({ id: `pay-${m}`, at: `${m}-28T09:00:00Z`, desc: 'ACME LTD', amount: 2400, type: 'CREDIT' as const, category: 'CREDIT' })),
      extra: [{ id: 'mq1', at: `${D(1)}T10:00:00Z`, desc: 'TO MARCUS', amount: 150, type: 'DEBIT', category: 'TRANSFER' }],
    });
    const state = () => w.store.require(w.userId);
    const weekSoFar = () => { const d = refresh(state(), w.clock.now()).day; return d.spentBeforeToday + d.spentToday; };
    // The day it lands, the over-budget text (£150 against a £87 day) is the day's one message; the question goes next.
    await advanceTo(w.deps, localAt(D(2), '23:00'));
    const asked = state().outbox.filter((m) => m.text.includes('your own account, or spending?'));
    expect(asked).toHaveLength(1);
    expect(weekSoFar()).toBe(15000); // counted while the question waits
    await handleInbound(w.deps, { userId: w.userId, text: 'my own savings', channel: 'simulator' });
    expect(state().rules).toEqual([expect.objectContaining({ key: 'TO MARCUS', meaning: 'own_account', direction: 'out' })]);
    expect(weekSoFar()).toBe(0);
  });
});

// ===========================================================================
describe('R6. a month in a pay reference does not split pay into a new payer every month', () => {
  it('"ACME LTD SALARY <MON>" for five months is ONE counted salary', () => {
    const rows = ['JUN', 'JUL', 'AUG', 'SEP', 'OCT'].map((m, n) => tl(CUR, tlRow(`sal${n}`, `2026-${String(6 + n).padStart(2, '0')}-28`, `ACME LTD SALARY ${m}`, 2400, { category: 'CREDIT' })));
    const a = run(rows, D(3));
    expect(a.incomes).toHaveLength(1);
    expect(a.incomes[0]).toMatchObject({ key: 'ACME LTD', kind: 'salary', counted: true });
    expect(a.incomes[0].txnIds).toHaveLength(5);
  });

  it('Mono: "SALARY NOV 2026 ACME NIG LTD" style references are one payer', () => {
    const rows = ['JUL', 'AUG', 'SEP', 'OCT', 'NOV'].map((m, n) =>
      mapMonoTxn(monoRow(`ms${n}`, `2026-${String(7 + n).padStart(2, '0')}-27`, `SALARY ${m} 2026 ACME NIG LTD`, 450000)));
    expect(new Set(rows.map((t) => normaliseKey(t))).size).toBe(1);
    const a = run(rows, '2026-11-30');
    expect(a.incomes.filter((s) => s.counted)).toHaveLength(1);
  });

  it.each([
    ['ACME LTD SALARY JUN', 'ACME LTD'],
    ['ACME LTD SALARY OCTOBER', 'ACME LTD'],
    ['MAY SALARY', 'SALARY'],
    ['JUNE SALARY', 'SALARY'],
    ['ACME WAGES AUG', 'ACME'],
    ['PAYROLL SEP ACME LTD', 'PAYROLL ACME LTD'],
    ['ACME PAY JUL', 'ACME PAY'],
  ])('%s -> %s', (description, key) => {
    expect(normaliseKey({ description })).toBe(key);
  });

  it('names that look like months stay names', () => {
    for (const name of ['SARAH MAY', 'APRIL JONES', 'JUNE BURGER', 'PAY APRIL JONES', 'MARCH CAFE']) {
      expect(normaliseKey({ description: name }), name).toBe(name);
    }
  });
});

// ===========================================================================
describe('R7. smaller fixes', () => {
  it('a Netflix refund does not lower everyday spending (Netflix is a bill, its payment was never counted)', () => {
    const nf = ['2026-07-04', '2026-08-04', '2026-09-04', '2026-10-04', '2026-11-04']
      .map((d, n) => tl(CUR, tlRow(`nf${n}`, d, 'NETFLIX.COM', -10.99, { category: 'DIRECT_DEBIT' })));
    const refund = tl(CUR, tlRow('nfr', D(2), 'NETFLIX.COM REFUND', 10.99, { category: 'CREDIT' }));
    const lunch = tl(CUR, tlRow('ln', D(2), 'PRET A MANGER', -8, { category: 'PURCHASE' }));
    const a = run([...steady(), ...nf, lunch, refund], D(3));
    expect(a.obligations.some((o) => o.key.includes('NETFLIX'))).toBe(true);
    expect(spent(a, MON, D(6))).toBe(800);
  });

  it('Mono: "MOB TRF FROM ADA OBI" is a transfer from a person whichever way the money went, and "REV/POS PURCHASE" is a refund', () => {
    expect(mapMonoTxn(monoRow('x1', D(1), 'MOB TRF FROM ADA OBI', -5000), [])).toMatchObject({ type: 'faster_payment', description: 'ADA OBI' });
    expect(mapMonoTxn(monoRow('x2', D(1), 'MOB TRF TO ADA OBI', -5000), [])).toMatchObject({ type: 'faster_payment', description: 'ADA OBI' });
    const buy = mapMonoTxn(monoRow('x3', D(0), 'POS PURCHASE SHOPRITE LEKKI', -12000), []);
    const back = mapMonoTxn(monoRow('x4', D(2), 'REV/POS PURCHASE SHOPRITE LEKKI', 12000), []);
    expect(back).toMatchObject({ type: 'refund', description: 'SHOPRITE LEKKI' });
    const a = run([buy, mapMonoTxn(monoRow('x5', D(1), 'POS PURCHASE JUMIA', -30000), []), back], D(4));
    expect(a.txns.find((t) => t.id === 'mono_x4')!.refundOf).toBe('mono_x3');
    expect(spent(a, MON, D(6))).toBe(3000000);
    expect(a.questions.filter((q) => q.kind === 'p2p_in')).toEqual([]);
  });

  it('"J SMITH FP 10/11/26 14:32" is J SMITH: one answer covers every payment from him', () => {
    expect(normaliseKey({ description: 'J SMITH FP 10/11/26 14:32 ABC123', type: 'faster_payment' } as Txn)).toBe('J SMITH');
    expect(normaliseKey({ description: 'FASTER PAYMENT FROM J SMITH FP 09/11/26 10:01', type: 'faster_payment' } as Txn)).toBe('J SMITH');
    const first = tl(CUR, tlRow('fp1', D(1), 'J SMITH FP 10/11/26 14:32', 40, { category: 'CREDIT' }));
    const second = tl(CUR, tlRow('fp2', D(8), 'J SMITH', 25, { category: 'CREDIT' }));
    const a1 = run([...steady(), first], D(2));
    const r = applyAnswer({ analysis: a1, questionId: askedAbout(a1, 'J SMITH')!.id, optionKey: '2', at: at(D(2), '10:00') });
    if (!r.ok) throw new Error('answer failed');
    const a2 = run([...steady(), first, second], D(9), r.rules, a1.questions.map((q) => (q.id === r.question.id ? r.question : q)));
    expect(a2.questions.filter((q) => q.kind === 'p2p_in' && q.status !== 'answered')).toEqual([]);
    expect(a2.incomes.filter((s) => s.counted).map((s) => s.key)).toEqual(['ACME LTD']);
  });
});

// ===========================================================================
describe('R8. round 2', () => {
  const weekly = (prefix: string, desc: string, amounts: number[], o: { category?: string; merchant?: string } = { category: 'CREDIT' }) =>
    amounts.map((v, n) => tl(CUR, tlRow(`${prefix}${n}`, addDays('2026-09-28', 7 * n), desc, v, o)));

  it.each([
    ['DELIVEROO RIDER', 'CREDIT', undefined],
    ['UBER EATS PAYOUT', 'CREDIT', undefined],
    ['JUST EAT COURIER', 'CREDIT', undefined],
    ['AMAZON FLEX', 'CREDIT', undefined],
    ['EBAY PAYOUT', 'CREDIT', 'eBay'],
    ['ETSY PAYOUT', undefined, 'Etsy'],
    ['DELIVEROO RIDER', undefined, 'Deliveroo'],
  ])('1. weekly "%s" credits are income (counted or asked about), never refunds', (desc, category, merchant) => {
    const credits = weekly('gp', desc, [212.4, 187.1, 240.9, 96.5, 305.2, 150.3], { ...(category ? { category } : {}), ...(merchant ? { merchant } : {}) });
    const first = desc.split(' ')[0];
    const purchase = tl(CUR, tlRow('buy', '2026-10-01', first, -18, { category: 'PURCHASE' }));
    expect(credits.every((t) => t.type !== 'refund')).toBe(true);
    const a = run([...steady(), purchase, ...credits], D(3));
    expect(a.txns.filter((t) => t.refundOf !== undefined)).toEqual([]);
    const stream = a.incomes.find((s) => s.txnIds.includes('tl_gp0'));
    expect(stream, `${desc}: no income stream`).toBeDefined();
    if (!stream!.counted) {
      const q = a.questions.find((x) => x.kind === 'p2p_in' && x.subjectId === stream!.key);
      expect(q, `${desc}: uncounted with no question`).toBeDefined();
      // A company or platform is asked about in plain words, not as "someone paying me back".
      expect(q!.prompt).toContain('has paid you');
      expect(q!.options.map((o) => o.label)).toEqual(['Part of my income', 'A refund or money back', 'Something else']);
    }
  });

  it('1. "refund", "reversal" and "return" wording still makes a refund; the same shop with payout wording does not', () => {
    expect(tl(CUR, tlRow('a', D(1), 'AMAZON FLEX', 90, { category: 'CREDIT' })).type).toBe('bacs');
    expect(tl(CUR, tlRow('b', D(1), 'AMAZON FLEX REFUND', 90, { category: 'CREDIT' })).type).toBe('refund');
    expect(tl(CARD, tlRow('c', D(1), 'EBAY', 90, { category: 'CREDIT' })).type).toBe('refund'); // a credit on a card account
  });

  it('5. a plain company question can be answered "it was a refund"', () => {
    const odd = [['2026-07-03', 310], ['2026-08-19', 95], ['2026-09-02', 640], ['2026-10-21', 180]]
      .map(([d, v], n) => tl(CUR, tlRow(`ov${n}`, d as string, 'BRIGHT HORIZONS NURSERY WAGES TOPUP', v as number, { category: 'CREDIT' })));
    const a = run([...steady(), ...odd], D(2));
    const q = a.questions.find((x) => x.kind === 'p2p_in' && x.subjectId.includes('BRIGHT HORIZONS'))!;
    const r = applyAnswer({ analysis: a, questionId: q.id, freeText: 'it was a refund', at: at(D(2), '10:00') });
    expect(r.ok && r.rules[0]).toMatchObject({ meaning: 'payback', direction: 'in' });
  });

  it.each([['EE', 35], ['KLARNA', 40]])('2. monthly %s bill payments made as transfers stay bills: not own-account moves, no question', (name, pounds) => {
    const rows = ['2026-07-03', '2026-08-03', '2026-09-03', '2026-10-03', '2026-11-03']
      .map((d, n) => tl(CUR, tlRow(`bp${n}`, d, name, -pounds, { category: 'BILL_PAYMENT' })));
    const a = run([...steady(), ...rows], D(5));
    expect(rows.map((t) => typeOf(a, t.id))).toEqual(Array(5).fill('faster_payment'));
    expect(a.questions.filter((q) => q.kind === 'own_or_spend')).toEqual([]);
    const o = a.obligations.find((x) => x.key === name)!;
    expect(o).toMatchObject({ cadence: 'monthly', amount: pounds * 100 });
    expect(['bill', 'debt']).toContain(o.kind);
    expect(spent(a, '2026-11-02', '2026-11-08')).toBe(0); // a bill, not everyday spending
  });

  it.each(['VODAFONE', 'PAYPAL', 'CLEARPAY', 'STEPCHANGE', 'KLARNA', 'EE', 'MBNA 5412', 'HALIFAX MORTGAGE', 'HSBC LOAN', 'BARCLAYS CREDIT CARD', 'SANTANDER CONSUMER FINANCE', 'VIRGIN MONEY CREDIT CARD', 'TESCO BANK LOAN', 'CO-OP BANK MORTGAGE', 'M AND S', 'AA', 'AO.COM', 'TO B AND Q'])(
    '2. a £150 transfer to %s is spending, with no own-account question', (name) => {
      const a = run([...steady(), tl(CUR, tlRow('kp', D(1), name, -150, { category: 'TRANSFER' }))], D(3));
      expect(spent(a, MON, D(6))).toBe(15000);
      expect(a.questions.filter((q) => q.kind === 'own_or_spend')).toEqual([]);
      expect(a.txns.find((t) => t.id === 'tl_kp')!.type).toBe('faster_payment');
    });

  it.each(['TO HALIFAX 12345678', 'NATIONWIDE', 'CHASE', 'TO BARCLAYS 20-45-45 31204455', 'LLOYDS BANK', 'NATWEST', 'HSBC', 'SANTANDER', 'TSB', 'CO-OP BANK', 'TO VIRGIN MONEY 12345678', 'TESCO BANK', 'SAINSBURYS BANK', 'YORKSHIRE BUILDING SOCIETY', 'METRO BANK'])(
    '2. a £150 transfer to a bank, "%s", may be their own account there: ONE own_or_spend question, counted while it waits', (name) => {
      const a = run([...steady(), tl(CUR, tlRow('bk', D(1), name, -150, { category: 'TRANSFER' }))], D(3));
      expect(a.questions.filter((q) => q.kind === 'own_or_spend')).toHaveLength(1);
      expect(a.txns.find((t) => t.id === 'tl_bk')).toMatchObject({ unsure: true, type: 'faster_payment' });
      expect(spent(a, MON, D(6))).toBe(15000);
    });

  it.each([['EBAY PAYOUT', 'EBAY'], ['ETSY PAYOUT', 'ETSY']])('2. weekly "%s" credits are asked about under the payer\'s own name, %s', (desc, key) => {
    const credits = weekly('ny', desc, [212.4, 187.1, 240.9, 96.5, 305.2, 150.3]);
    const a = run([...steady(), ...credits], D(3));
    const stream = a.incomes.find((s) => s.txnIds.includes('tl_ny0'))!;
    expect(stream.key).toBe(key);
    const q = a.questions.find((x) => x.subjectId === key); // asked about as pay that changes a lot
    expect(q?.prompt).toContain(`from ${key}`);
    expect(a.questions.some((x) => x.prompt.includes('ONLINE SHOP'))).toBe(false);
  });

  it.each(['PIP JONES', 'J PIP', 'MR J SMTH', 'ESA KOSKINEN', 'JSA PATEL', 'J TRUST', 'A HOMES', 'K STATE', 'T POTS', 'MRS D SAVER', 'M CO', 'B S A'])(
    '3. "%s" paying in is a person: asked about, not counted', (name) => {
      const credit = tl(CUR, tlRow('pp', D(1), name, 50, { category: 'CREDIT' }));
      expect(credit.type).toBe('faster_payment');
      const a = run([...steady(), credit], D(3));
      const qs = a.questions.filter((q) => q.kind === 'p2p_in');
      expect(qs, name).toHaveLength(1);
      expect(qs[0].options.map((o) => o.label)).toEqual(['Part of my income', 'Someone paying me back', 'Something else']);
      expect(a.incomes.filter((s) => s.counted).map((s) => s.key)).toEqual(['ACME LTD']);
    });

  it('3. the agencies are still organisations: DWP UC, DWP PIP, HMRC CHILD BENEFIT and NHS BSA are counted pay, not people', () => {
    const months = ['2026-07-05', '2026-08-05', '2026-09-05', '2026-10-05', '2026-11-05'];
    const rows = ['DWP UC', 'DWP PIP', 'HMRC CHILD BENEFIT', 'NHS BSA'].flatMap((name, k) =>
      months.map((d, n) => tl(CUR, tlRow(`ag${k}${n}`, d, name, 100 * (k + 3), { category: 'CREDIT' }))));
    const a = run(rows, D(2));
    expect(a.incomes.every((s) => s.kind !== 'person')).toBe(true);
    expect(a.incomes.filter((s) => s.counted).map((s) => s.key).sort()).toEqual(['DWP PIP', 'DWP UC', 'HMRC CHILD BENEFIT', 'NHS BSA']);
    expect(a.questions.filter((q) => q.kind === 'p2p_in')).toEqual([]);
  });

  it('4. with an Amex linked, £300 to MBNA and nothing from any card: counted the day it lands, in week 1 (the "two cards" case)', () => {
    const cardBuy = tl(AMEX_CARD, tlRow('cb', D(0), 'DELIVEROO', -20, { category: 'PURCHASE' }));
    const rows = [...steady(), cardBuy, tl(CUR, tlRow('mb', D(1), 'MBNA 5412', -300, { category: 'DIRECT_DEBIT' }))];
    expect(spent(run(rows, D(1)), MON, D(6))).toBe(32000);
    expect(spent(run(rows, D(8)), MON, D(6))).toBe(32000);
  });
});

// ===========================================================================
describe('R10. second review', () => {
  const xfer = (id: string, day: IsoDay, desc: string, pounds: number) => tl(CUR, tlRow(id, day, desc, -pounds, { category: 'TRANSFER' }));
  const answer = (a: Analysis, subject: string, optionKey: string) => {
    const q = a.questions.find((x) => x.kind === 'own_or_spend' && x.subjectId === subject);
    if (!q) throw new Error(`no own_or_spend question about ${subject}`);
    const r = applyAnswer({ analysis: a, questionId: q.id, optionKey, at: at(D(3), '10:00') });
    if (!r.ok) throw new Error('answer failed');
    return { r, prior: a.questions.map((x) => (x.id === r.question.id ? r.question : x)) };
  };

  it('1. "my own account" about TESCO BANK touches only transfers to Tesco Bank: weekly Tesco shopping stays everyday spending, not a savings bill', () => {
    const shops = Array.from({ length: 8 }, (_, n) => tl(CUR, tlRow(`ts${n}`, addDays(D(8), -7 * (7 - n)), 'TESCO STORES 3317', -60, { category: 'PURCHASE' })));
    const rows = [...steady(), ...shops, xfer('tb1', D(1), 'TESCO BANK', 200)];
    const a = run(rows, D(3));
    const { r, prior } = answer(a, 'TESCO BANK', '1');
    expect(r.rules).toEqual([expect.objectContaining({ key: 'TESCO BANK', meaning: 'own_account', direction: 'out' })]);
    expect(r.note).toBe("I won't count the £200 to TESCO BANK as spending.");
    const after = run(rows, D(9), r.rules, prior);
    expect(after.obligations.map((o) => o.key)).toEqual(['RENT']);
    expect(spent(after, D(7), D(13))).toBe(6000); // the week-2 shop still counts
    expect(spent(after, MON, D(6))).toBe(6000); // the £200 to Tesco Bank does not
  });

  it('2. an answer about bank wording alone ("ONLINE PAYMENT REF DINNER") does not cover a different payment with the same wording', () => {
    const dinner = xfer('op1', D(1), 'ONLINE PAYMENT REF DINNER', 50);
    const a = run([...steady(), dinner], D(3));
    const { r, prior } = answer(a, 'ONLINE PAYMENT REF DINNER', '1');
    const rent = xfer('op2', D(8), 'ONLINE PAYMENT REF RENT', 600);
    const after = run([...steady(), dinner, rent], D(9), r.rules, prior);
    expect(spent(after, MON, D(6))).toBe(0);
    expect(spent(after, D(7), D(13))).toBe(60000); // the rent counts: the dinner answer does not reach it
    // Another payment with the same bank wording is asked about afresh (and counted while it waits).
    const gift = xfer('op3', D(8), 'ONLINE PAYMENT REF GIFT', 40);
    const later = run([...steady(), dinner, gift], D(9), r.rules, prior);
    expect(spent(later, D(7), D(13))).toBe(4000);
    expect(later.questions.filter((q) => q.kind === 'own_or_spend' && q.status !== 'answered').map((q) => q.subjectId)).toEqual(['ONLINE PAYMENT REF GIFT']);
  });

  it.each([
    ['Clarity Halifax', 'HALIFAX'],
    ['Clarity Halifax', 'HALIFAX CLARITY'],
    ['Platinum Lloyds', 'LLOYDS BANK'],
    ['Aqua Classic NewDay', 'AQUA'],
    ['Classic Vanquis', 'VANQUIS'],
    ['Credit Card M&S Bank', 'M&S BANK'],
    ['Partnership Card John Lewis Finance', 'JOHN LEWIS FINANCE'],
    ["Nectar Sainsbury's Bank", "SAINSBURY'S BANK"],
  ])('3. a linked %s card paid as "%s", its credit 2 days later: the payment day stays at £0 throughout, and the purchases count once', (cardName, payee) => {
    const card: TlAccountRef = { id: 'crd', card: true, name: cardName };
    const buys = [tl(card, tlRow('ib1', D(0), 'DELIVEROO', -30, { category: 'PURCHASE' }))];
    const pay = tl(CUR, tlRow('ip1', D(2), payee, -320, { category: 'TRANSFER' }));
    const credit = tl(card, tlRow('ip2', D(4), 'PAYMENT RECEIVED - THANK YOU', 320, { category: 'CREDIT' }));
    for (const day of [2, 3, 4, 5, 12]) {
      const a = run([...steady(), ...buys, pay, ...(day >= 4 ? [credit] : [])], D(day));
      expect(spent(a, D(2), D(2)), `day ${day}`).toBe(0);
      expect(spent(a, MON, D(6)), `day ${day}`).toBe(3000);
      expect(a.questions.filter((q) => q.kind === 'own_or_spend' || q.kind === 'large_one_off'), `day ${day}`).toEqual([]);
    }
  });

  it('4. own_or_spend asks only about recent transfers: ten from 5 to 11 months ago are counted, not asked about', () => {
    const payees = ['MARCUS', 'PLUM', 'CHIP', 'NUTMEG', 'MONEYBOX', 'LIQUID', 'TANDEM', 'OAKNORTH', 'ALDERMORE', 'SHAWBROOK'];
    const old = payees.map((p, n) => xfer(`ol${n}`, addDays(D(0), -150 - 20 * n), `TO ${p}`, 100));
    const a = run([...steady(), ...old, xfer('nw1', D(1), 'TO KROO', 40)], D(3));
    expect(a.questions.filter((q) => q.kind === 'own_or_spend').map((q) => q.subjectId)).toEqual(['TO KROO']);
    expect(spent(a, old[0].date, old[0].date)).toBe(10000);
  });

  it('5. Mono: "REVERSAL NIP/KUDA/ADA OBI/rent" is the failed transfer given back: named ADA OBI, matched, the week back to ₦0', () => {
    const sent = mapMonoTxn(monoRow('rv1', D(1), 'NIP/KUDA/ADA OBI/rent', -20000), []);
    const back = mapMonoTxn(monoRow('rv2', D(2), 'REVERSAL NIP/KUDA/ADA OBI/rent', 20000), []);
    expect(back).toMatchObject({ type: 'refund', description: 'ADA OBI' });
    const a = run([sent, back], D(3));
    expect(a.txns.find((t) => t.id === 'mono_rv2')!.refundOf).toBe('mono_rv1');
    expect(spent(a, MON, D(6))).toBe(0);
    expect(mapMonoTxn(monoRow('rv3', D(2), 'REV/POS PURCHASE SHOPRITE LEKKI', 12000), []).description).toBe('SHOPRITE LEKKI');
  });

  it('6. one refund list: a CHARGEBACK credit is a refund and is matched to its purchase', () => {
    const buy = tl(CUR, tlRow('cb1', D(1), 'QUIRKY GIFTS', -30, { category: 'PURCHASE' }));
    const back = tl(CUR, tlRow('cb2', D(3), 'QUIRKY GIFTS CHARGEBACK', 30, { category: 'CREDIT' }));
    expect(back.type).toBe('refund');
    const a = run([...steady(), buy, back], D(4));
    expect(a.txns.find((t) => t.id === 'tl_cb2')!.refundOf).toBe('tl_cb1');
    expect(spent(a, MON, D(6))).toBe(0);
  });

  it('6. with a card of unknown issuer linked, a transfer to TESCO BANK or VIRGIN MONEY is asked about at once (counted meanwhile), not held as a card payment', () => {
    for (const payee of ['TESCO BANK', 'VIRGIN MONEY']) {
      const a = run([...steady(), ...[tl(CARD, tlRow('uk1', D(0), 'DELIVEROO', -30, { category: 'PURCHASE' }))], xfer('uk2', D(1), payee, 150)], D(1));
      expect(a.questions.filter((q) => q.kind === 'own_or_spend').map((q) => q.subjectId), payee).toEqual([payee]);
      expect(spent(a, D(1), D(1)), payee).toBe(15000);
    }
  });
});

// ===========================================================================
describe('R11. final review', () => {
  const xfer = (id: string, day: IsoDay, desc: string, pounds: number) => tl(CUR, tlRow(id, day, desc, -pounds, { category: 'TRANSFER' }));
  const paymentIn = (card: TlAccountRef, id: string, day: IsoDay, pounds: number) => tl(card, tlRow(id, day, 'PAYMENT RECEIVED - THANK YOU', pounds, { category: 'CREDIT' }));

  it('1. weekly £100 Amex payoffs, each credited 2 days later: every payment pairs with its own credit, and none becomes an "Amex" bill', () => {
    const rows: Txn[] = [...steady(), tl(AMEX_CARD, tlRow('wb', D(1), 'PRET A MANGER', -6, { category: 'PURCHASE' }))];
    for (let n = 0; n < 8; n++) {
      const day = addDays(MON, -49 + 7 * n);
      rows.push(xfer(`wp${n}`, day, 'AMEX', 100), paymentIn(AMEX_CARD, `wc${n}`, addDays(day, 2), 100));
    }
    const a = run(rows, D(3));
    for (let n = 0; n < 8; n++) expect([typeOf(a, `tl_wp${n}`), typeOf(a, `tl_wc${n}`)], `week ${n}`).toEqual(['transfer_own', 'transfer_own']);
    expect(a.obligations.map((o) => o.key)).toEqual(['RENT']);
    expect(spent(a, addDays(MON, -14), addDays(MON, -1))).toBe(0);
    expect(spent(a, MON, D(6))).toBe(600);
  });

  it('1. £300 to Amex with no credit, then £300 to Amex credited the next day: the credit pairs with the closer payment, so £305 is spent, not £605', () => {
    const buy = tl(AMEX_CARD, tlRow('cl0', D(0), 'COSTA 221', -5, { category: 'PURCHASE' }));
    const first = xfer('cl1', D(1), 'AMEX', 300); // its credit never comes
    const second = xfer('cl2', D(6), 'AMEX', 300);
    const credit = paymentIn(AMEX_CARD, 'cl3', D(7), 300); // 6 days after the first, 1 day after the second
    const a = run([...steady(), buy, first, second, credit], D(14));
    expect([typeOf(a, 'tl_cl2'), typeOf(a, 'tl_cl3')]).toEqual(['transfer_own', 'transfer_own']);
    expect(typeOf(a, 'tl_cl1')).toBe('faster_payment');
    expect(spent(a, MON, D(13))).toBe(30500);
    expect(spent(a, D(1), D(1))).toBe(30000); // the uncredited one counts on its own day
    // A credit inside the posting window wins over one that would only fit as a late credit.
    const late = run([...steady(), buy, xfer('lt1', D(0), 'AMEX', 300), xfer('lt2', D(9), 'AMEX', 300), paymentIn(AMEX_CARD, 'lt3', D(10), 300)], D(20));
    expect([typeOf(late, 'tl_lt1'), typeOf(late, 'tl_lt2'), typeOf(late, 'tl_lt3')]).toEqual(['faster_payment', 'transfer_own', 'transfer_own']);
    expect(spent(late, MON, D(20))).toBe(30500);
  });

  it.each([
    ['ONLINE TRANSFER REF JUL', 'ONLINE TRANSFER REF AUG'],
    ['ONLINE PAYMENT REF 01/26', 'ONLINE PAYMENT REF 05/26'],
    ['TRANSFER 31204455 07/26', 'TRANSFER 31204455 08/26'],
    ['FASTER PAYMENT 2045 100', 'FASTER PAYMENT 2045 104'],
    ['MOBILE PAYMENT 10JUL26', 'MOBILE PAYMENT 14NOV26'],
    ['ONLINE TRANSFER 20-45-45 31204455 JUL 2026', 'ONLINE TRANSFER 20-45-45 31204455 AUG 2026'],
  ])('2. "%s" and "%s" have one TRANSFER_ANSWER_KEY: a month, date or serial number is not who was paid', (one, two) => {
    expect(transferKey({ description: one })).toBe(transferKey({ description: two }));
  });

  it.each([
    ['ONLINE PAYMENT REF RENT', 'ONLINE PAYMENT REF DINNER'],
    ['ONLINE PAYMENT REF 01/26', 'ONLINE PAYMENT REF DINNER'],
    ['TRANSFER 31204455 07/26', 'TRANSFER 90817766 07/26'],
    ['ONLINE TRANSFER 20-45-45 31204455', 'ONLINE TRANSFER 20-12-34 31204455'],
    ['ONLINE TRANSFER REF JUL', 'ONLINE TRANSFER REF RENT JUL'],
  ])('2. "%s" and "%s" keep different keys: the reference, sort code or account number differs', (one, two) => {
    expect(transferKey({ description: one })).not.toBe(transferKey({ description: two }));
  });

  it.each([
    [(m: number) => `ONLINE TRANSFER REF ${['JUL', 'AUG', 'SEP', 'OCT', 'NOV'][m]}`],
    [(m: number) => `ONLINE PAYMENT REF 0${m + 1}/26`],
    [(m: number) => `TRANSFER 31204455 ${String(7 + m).padStart(2, '0')}/26`],
    [(m: number) => `FASTER PAYMENT 2045 ${100 + m}`],
  ])('2. a monthly £150 transfer answered "my own account" once is not asked about again (%#)', (desc) => {
    const months = ['2026-07-03', '2026-08-03', '2026-09-03', '2026-10-03', '2026-11-03'];
    const rows = [...steady()];
    let rules: AnswerRule[] = [];
    let prior: Question[] | undefined;
    const askedIn: number[] = [];
    months.forEach((day, m) => {
      rows.push(xfer(`mo${m}`, day, desc(m), 150));
      const a = run(rows, addDays(day, 1), rules, prior);
      const q = a.questions.find((x) => x.kind === 'own_or_spend' && x.status !== 'answered');
      if (!q) return;
      askedIn.push(m);
      const r = applyAnswer({ analysis: a, questionId: q.id, optionKey: '1', at: at(addDays(day, 1), '10:00') });
      if (!r.ok) throw new Error('answer failed');
      rules = [...rules, ...r.rules];
      prior = a.questions.map((x) => (x.id === r.question.id ? r.question : x));
    });
    expect(askedIn).toEqual([0]);
    expect(spent(run(rows, D(0), rules, prior), '2026-11-02', '2026-11-08')).toBe(0);
  });

  it.each([
    ['BARCLAYS MORTGAGE', BARCLAYCARD_CARD, 'barclays'],
    ['HALIFAX LOAN', { id: 'crd', card: true, name: 'Clarity Halifax' }, 'halifax'],
    ['TESCO BANK CAR INSURANCE', { id: 'crd', card: true, name: 'Clubcard Credit Card Tesco Bank' }, 'tesco_bank'],
    ['SANTANDER CONSUMER FINANCE', { id: 'crd', card: true, name: 'All in One Santander' }, 'santander'],
  ] as [string, TlAccountRef, string][])('3. "%s" with that bank\'s card linked is a lender, insurance or bill payment: counted at once, never held as the card being paid off', (payee, card, issuer) => {
    const buys = [tl(card, tlRow('lb1', D(0), 'DELIVEROO', -30, { category: 'PURCHASE' }))];
    const pay = tl(CUR, tlRow('lp1', D(2), payee, -300, { category: 'DIRECT_DEBIT' }));
    expect(cardPaymentWaits(pay, new Map([['crd', issuer]]), D(2))).toBe(false);
    const a = run([...steady(), ...buys, pay], D(2));
    expect(typeOf(a, 'tl_lp1')).toBe('direct_debit');
    expect(a.txns.find((t) => t.id === 'tl_lp1')!.unsure).toBeUndefined();
  });

  it.each([
    ['BARCLAYS', BARCLAYCARD_CARD, 'barclays'],
    ['BILL PAYMENT TO HALIFAX', { id: 'crd', card: true, name: 'Clarity Halifax' }, 'halifax'],
    ['MOBILE PAYMENT TESCO BANK', { id: 'crd', card: true, name: 'Clubcard Credit Card Tesco Bank' }, 'tesco_bank'],
  ] as [string, TlAccountRef, string][])('3. a real card payoff, "%s", with that bank\'s card linked still waits uncounted for the card\'s credit', (payee, card, issuer) => {
    const buys = [tl(card, tlRow('rb1', D(0), 'DELIVEROO', -30, { category: 'PURCHASE' }))];
    const pay = tl(CUR, tlRow('rp1', D(2), payee, -300, { category: 'DIRECT_DEBIT' }));
    expect(cardPaymentWaits(pay, new Map([['crd', issuer]]), D(2))).toBe(true);
    const a = run([...steady(), ...buys, pay], D(2));
    expect(typeOf(a, 'tl_rp1')).toBe('transfer_own');
    expect(spent(a, D(2), D(2))).toBe(0);
    // Its credit pairs with it as before.
    const paired = run([...steady(), ...buys, pay, paymentIn(card, 'rp2', D(4), 300)], D(4));
    expect([typeOf(paired, 'tl_rp1'), typeOf(paired, 'tl_rp2')]).toEqual(['transfer_own', 'transfer_own']);
  });
});

// A last guard: the resolver is pure and leaves persona-style history (no account on any payment) exactly as it was.
describe('history without account information is read as before', () => {
  it('payments with no account or card marker are returned untouched', () => {
    const txns: Txn[] = [
      { id: 'a', date: MON, amount: -3000, description: 'AMEX PAYMENT', type: 'direct_debit' },
      { id: 'b', date: MON, amount: 3000, description: 'PAYMENT RECEIVED - THANK YOU', type: 'faster_payment' },
    ];
    expect(resolveMoves(txns, D(1))).toEqual(txns);
  });
});

// ===========================================================================
describe('R12. fix round for the four open 2.2 defects', () => {
  const xfer = (id: string, day: IsoDay, desc: string, pounds: number) => tl(CUR, tlRow(id, day, desc, -pounds, { category: 'TRANSFER' }));
  const paymentIn = (card: TlAccountRef, id: string, day: IsoDay, pounds: number) => tl(card, tlRow(id, day, 'PAYMENT RECEIVED - THANK YOU', pounds, { category: 'CREDIT' }));
  const open = (a: Analysis) => a.questions.filter((q) => q.kind === 'own_or_spend' && q.status !== 'answered');
  /** Answers the open own_or_spend question about `pounds` with option `optionKey` and returns the rules and questions to carry on with. */
  const answerAbout = (a: Analysis, pounds: number, optionKey: string, day: IsoDay, rules: AnswerRule[]) => {
    const q = open(a).find((x) => x.prompt.startsWith(`Was the £${pounds} to `));
    if (!q) throw new Error(`no open own_or_spend question about £${pounds}`);
    const r = applyAnswer({ analysis: a, questionId: q.id, optionKey, at: at(day, '10:00') });
    if (!r.ok) throw new Error('answer failed');
    return { rules: [...rules, ...r.rules], prior: a.questions.map((x) => (x.id === r.question.id ? r.question : x)) };
  };

  // --- 1. a key left with only bank wording: a remembered answer covers the same amount only ---
  it.each([
    ['FASTER PAYMENT 2045 100', 'FASTER PAYMENT 7781 3302', 'FASTER PAYMENT 31 999', 'FASTER PAYMENT 2045 104'],
    ['ONLINE PAYMENT REF 01/26', 'ONLINE PAYMENT REF 4471', 'ONLINE PAYMENT REF 02/26', 'ONLINE PAYMENT REF 03/26'],
  ])('1. "own" on £150 "%s": £60 "%s" and £70 "%s" are still asked and still counted; each answer is kept for its own amount', (first, sixty, seventy, nextSixty) => {
    const base = [...steady(), xfer('wo1', D(1), first, 150)];
    const a = run(base, D(3));
    expect(open(a)).toHaveLength(1);
    const one = answerAbout(a, 150, '1', D(3), []);
    expect(spent(run(base, D(3), one.rules, one.prior), MON, D(6))).toBe(0);
    // A week later: two transfers with the same bank wording but other amounts.
    const rows = [...base, xfer('wo2', D(8), sixty, 60), xfer('wo3', D(9), seventy, 70)];
    const b = run(rows, D(10), one.rules, one.prior);
    const amounts = (x: Analysis) => open(x).map((q) => /^Was the £(\d+) to /.exec(q.prompt)?.[1]).sort();
    expect(amounts(b)).toEqual(['60', '70']); // one question each: the £150 answer does not reach them
    expect(b.txns.filter((t) => t.unsure).map((t) => t.id).sort()).toEqual(['tl_wo2', 'tl_wo3']);
    expect(spent(b, D(7), D(13))).toBe(13000); // both counted while their questions wait (the conservative rule)
    expect(spent(b, MON, D(6))).toBe(0); // the £150 answer still holds
    // "own" on the £60: remembered for £60 (a later £60 with the same wording is not asked), the £70 still waits and counts.
    const two = answerAbout(b, 60, '1', D(10), one.rules);
    const later = [...rows, xfer('wo4', D(12), nextSixty, 60)];
    const c = run(later, D(13), two.rules, two.prior);
    expect(amounts(c)).toEqual(['70']);
    expect(spent(c, D(7), D(13))).toBe(7000);
  });

  it('1. TRANSFER_ANSWER_KEY: a wording-only key carries the amount; a payee, reference word, sort code or account number does not need it', () => {
    const k = (description: string, pounds: number) => transferKey({ description, amount: -pounds * 100 });
    expect(k('FASTER PAYMENT 2045 100', 150)).toBe(k('FASTER PAYMENT 2045 104', 150));
    expect(k('FASTER PAYMENT 2045 100', 150)).not.toBe(k('FASTER PAYMENT 7781 3302', 60));
    expect(k('ONLINE PAYMENT REF 01/26', 150)).not.toBe(k('ONLINE PAYMENT REF 4471', 60));
    expect(k('ONLINE PAYMENT REF RENT', 150)).not.toBe(k('ONLINE PAYMENT REF DINNER', 150));
    expect(k('ONLINE PAYMENT REF RENT', 150)).toBe(k('ONLINE PAYMENT REF RENT', 600));
    expect(k('TO MARCUS', 150)).toBe(k('TO MARCUS', 60));
    expect(k('TRANSFER 31204455 07/26', 150)).toBe(k('TRANSFER 31204455 08/26', 60));
  });

  // --- 2. a month or date after a named bank or building society is not part of who was paid ---
  it.each([
    ['NATIONWIDE JUL', 'NATIONWIDE NOV', 'NATIONWIDE'],
    ['TO HALIFAX 12345678 JUL', 'TO HALIFAX 12345678 NOV', 'TO HALIFAX 12345678'],
    ['TO HALIFAX 12345678 07/26', 'TO HALIFAX 12345678 AUG 2026', 'TO HALIFAX 12345678'],
    ['TO MONZO JULY', 'TO MONZO NOVEMBER', 'TO MONZO'],
    ['TO BARCLAYS 20-45-45 31204455 10JUL26', 'TO BARCLAYS 20-45-45 31204455 JUL/26', 'TO BARCLAYS 20-45-45 31204455'],
  ])('2. "%s" and "%s" have the one key "%s": the month or date is dropped, the sort code and account number kept', (one, two, key) => {
    expect(transferKey({ description: one, amount: -15000 })).toBe(key);
    expect(transferKey({ description: two, amount: -6000 })).toBe(key);
  });

  it('2. a named bank\'s account number still tells two accounts apart, and people keep their month-like names', () => {
    expect(transferKey({ description: 'TO HALIFAX 12345678 JUL' })).not.toBe(transferKey({ description: 'TO HALIFAX 87654321 JUL' }));
    expect(transferKey({ description: 'SARAH MAY' })).toBe('SARAH MAY');
    expect(transferKey({ description: 'TO MARCUS JUNE' })).toBe('TO MARCUS JUNE');
    expect(transferKey({ description: 'TO MARCUS JUNE' })).not.toBe(transferKey({ description: 'TO MARCUS' }));
    expect(transferKey({ description: 'APRIL JONES' })).toBe('APRIL JONES');
  });

  it.each([
    [(m: number) => `NATIONWIDE ${['JUL', 'AUG', 'SEP', 'OCT', 'NOV'][m]}`],
    [(m: number) => `TO HALIFAX 12345678 ${['JUL', 'AUG', 'SEP', 'OCT', 'NOV'][m]}`],
    [(m: number) => `TO MONZO ${['JULY', 'AUGUST', 'SEPTEMBER', 'OCTOBER', 'NOVEMBER'][m]}`],
  ])('2. a monthly £150 transfer to a named bank answered "my own account" once is asked only in month 0 and counts £0 after (%#)', (desc) => {
    const months = ['2026-07-03', '2026-08-03', '2026-09-03', '2026-10-03', '2026-11-03'];
    const rows = [...steady()];
    let rules: AnswerRule[] = [];
    let prior: Question[] | undefined;
    const askedIn: number[] = [];
    months.forEach((day, m) => {
      rows.push(xfer(`nb${m}`, day, desc(m), 150));
      const a = run(rows, addDays(day, 1), rules, prior);
      if (open(a).length === 0) return;
      askedIn.push(m);
      ({ rules, prior } = answerAbout(a, 150, '1', addDays(day, 1), rules));
    });
    expect(askedIn).toEqual([0]);
    const end = run(rows, D(0), rules, prior);
    expect(open(end)).toEqual([]);
    for (const day of months) expect(spent(end, day, day), day).toBe(0);
  });

  // --- 3. a card company's loan, mortgage or insurance counts at once, even with its card linked ---
  it.each([
    ['MBNA LOAN', MBNA_CARD, 'mbna'],
    ['M&S BANK LOAN', { id: 'crd', card: true, name: 'Credit Card M&S Bank' }, 'ms_bank'],
    ['M&S BANK INSURANCE', { id: 'crd', card: true, name: 'Credit Card M&S Bank' }, 'ms_bank'],
    ['VANQUIS BANK LOAN', { id: 'crd', card: true, name: 'Classic Vanquis' }, 'vanquis'],
    ['AMEX MORTGAGE', AMEX_CARD, 'amex'],
  ] as [string, TlAccountRef, string][])('3. "%s" with that company\'s card linked is a loan or insurance payment: counted at once, never held as the card being paid off', (payee, card, issuer) => {
    const buys = [tl(card, tlRow('cl1', D(0), 'DELIVEROO', -30, { category: 'PURCHASE' }))];
    const pay = tl(CUR, tlRow('cp1', D(2), payee, -300, { category: 'DIRECT_DEBIT' }));
    expect(cardPaymentWaits(pay, new Map([[card.id, issuer]]), D(2))).toBe(false);
    const a = run([...steady(), ...buys, pay], D(2));
    expect(typeOf(a, 'tl_cp1')).toBe('direct_debit');
  });

  it.each([
    ['JOHN LEWIS FINANCE', { id: 'crd', card: true, name: 'Partnership Card John Lewis Finance' }, 'newday'],
    ['CAPITAL ONE', { id: 'crd', card: true, name: 'Classic Capital One' }, 'capital_one'],
    ['MBNA', MBNA_CARD, 'mbna'],
  ] as [string, TlAccountRef, string][])('3. "%s" (FINANCE alone is not a loan for a card company) is still the card being paid off: it waits for the credit', (payee, card, issuer) => {
    const pay = tl(CUR, tlRow('cq1', D(2), payee, -300, { category: 'DIRECT_DEBIT' }));
    expect(cardPaymentWaits(pay, new Map([[card.id, issuer]]), D(2))).toBe(true);
    const a = run([...steady(), tl(card, tlRow('cq0', D(0), 'DELIVEROO', -30, { category: 'PURCHASE' })), pay], D(2));
    expect(typeOf(a, 'tl_cq1')).toBe('transfer_own');
  });

  // --- 4. a lender or bill payment is never the sending side of a card-credit pair ---
  const HALIFAX_CARD: TlAccountRef = { id: 'crd', card: true, name: 'Clarity Halifax' };
  const halifaxBuys = () => [tl(HALIFAX_CARD, tlRow('hb0', D(0), 'DELIVEROO', -30, { category: 'PURCHASE' }))];

  it.each(['HALIFAX LOAN', 'HALIFAX MORTGAGE', 'MBNA LOAN'])('4. £300 "%s" and a £300 card credit two days later do not pair: the payment counts, the credit is the card being paid', (payee) => {
    const card = payee.startsWith('MBNA') ? MBNA_CARD : HALIFAX_CARD;
    const loan = tl(CUR, tlRow('hl1', D(2), payee, -300, { category: 'DIRECT_DEBIT' }));
    const a = run([...steady(), tl(card, tlRow('hb0', D(0), 'DELIVEROO', -30, { category: 'PURCHASE' })), loan, paymentIn(card, 'hc1', D(4), 300)], D(5));
    expect(typeOf(a, 'tl_hl1')).toBe('direct_debit');
    expect(typeOf(a, 'tl_hc1')).toBe('transfer_own');
    expect(a.txns.find((t) => t.id === 'tl_hl1')!.unsure).toBeUndefined();
  });

  it('4. £300 "HALIFAX LOAN" by faster payment with a Halifax card credit two days later: the loan is counted (£300)', () => {
    const loan = xfer('hf1', D(2), 'HALIFAX LOAN', 300);
    const a = run([...steady(), ...halifaxBuys(), loan, paymentIn(HALIFAX_CARD, 'hf2', D(4), 300)], D(5));
    expect(typeOf(a, 'tl_hf1')).toBe('faster_payment');
    expect(spent(a, D(2), D(2))).toBe(30000);
  });

  it.each(['HALIFAX', 'HALIFAX DIRECT DEBIT'])('4. "%s" £300 and the Halifax card credit two days later still pair', (payee) => {
    const pay = tl(CUR, tlRow('hp1', D(2), payee, -300, { category: 'DIRECT_DEBIT' }));
    const a = run([...steady(), ...halifaxBuys(), pay, paymentIn(HALIFAX_CARD, 'hp2', D(4), 300)], D(5));
    expect([typeOf(a, 'tl_hp1'), typeOf(a, 'tl_hp2')]).toEqual(['transfer_own', 'transfer_own']);
    expect(spent(a, D(2), D(2))).toBe(0);
  });

  it('4. a same-day £300 "HALIFAX CREDIT CARD" payoff and £300 "HALIFAX LOAN": the payoff takes the credit and the loan counts', () => {
    const loan = tl(CUR, tlRow('hl1', D(2), 'HALIFAX LOAN', -300, { category: 'DIRECT_DEBIT' }));
    const payoff = tl(CUR, tlRow('hp1', D(2), 'HALIFAX CREDIT CARD', -300, { category: 'DIRECT_DEBIT' }));
    const a = run([...steady(), ...halifaxBuys(), loan, payoff, paymentIn(HALIFAX_CARD, 'hc1', D(4), 300)], D(5));
    expect([typeOf(a, 'tl_hp1'), typeOf(a, 'tl_hc1')]).toEqual(['transfer_own', 'transfer_own']);
    expect(typeOf(a, 'tl_hl1')).toBe('direct_debit');
  });
});

// ===========================================================================
describe('R13. review of the fix round: names before a bank, more bank wording', () => {
  const xfer = (id: string, day: IsoDay, desc: string, pounds: number) => tl(CUR, tlRow(id, day, desc, -pounds, { category: 'TRANSFER' }));
  const open = (a: Analysis) => a.questions.filter((q) => q.kind === 'own_or_spend' && q.status !== 'answered');
  const amounts = (a: Analysis) => open(a).map((q) => /^Was the £(\d+) to /.exec(q.prompt)?.[1]).sort();
  /** "My own account" on the open own_or_spend question; the rules and questions to carry on with. */
  const own = (a: Analysis, day: IsoDay) => {
    const qs = open(a);
    if (qs.length !== 1) throw new Error(`expected one open own_or_spend question, got ${qs.length}`);
    const r = applyAnswer({ analysis: a, questionId: qs[0].id, optionKey: '1', at: at(day, '10:00') });
    if (!r.ok) throw new Error('answer failed');
    return { rules: r.rules, prior: a.questions.map((x) => (x.id === r.question.id ? r.question : x)) };
  };

  // --- 1. a month word BEFORE a bank's name is part of a person's name, not a date ---
  it.each([
    ['TO APRIL CHASE', 'TO CHASE'],
    ['TO JAN CHASE', 'TO CHASE'],
    ['TO JUNE HALIFAX', 'TO HALIFAX'],
    ['MAY LLOYDS', 'LLOYDS'],
    ['TO AUGUST MONZO', 'TO MONZO'],
  ])('1. "%s" keeps its own key; after "own" on £200 "%s" it is still asked about and counted', (person, bank) => {
    expect(transferKey({ description: person, amount: -20000 })).toBe(person);
    expect(transferKey({ description: person, amount: -20000 })).not.toBe(transferKey({ description: bank, amount: -20000 }));
    const base = [...steady(), xfer('pb1', D(1), bank, 200)];
    const a = run(base, D(3));
    const { rules, prior } = own(a, D(3));
    expect(spent(run(base, D(3), rules, prior), MON, D(6))).toBe(0);
    const b = run([...base, xfer('pb2', D(8), person, 200)], D(10), rules, prior);
    expect(amounts(b)).toEqual(['200']);
    expect(b.txns.find((t) => t.id === 'tl_pb2')).toMatchObject({ unsure: true, type: 'faster_payment' });
    expect(spent(b, D(7), D(13))).toBe(20000);
    expect(spent(b, MON, D(6))).toBe(0);
  });

  it('1. a month or date AFTER the bank\'s name is still dropped: one key for NATIONWIDE JUL…NOV and for TO HALIFAX 12345678 JUL…NOV', () => {
    for (const m of ['JUL', 'AUG', 'SEP', 'OCT', 'NOV']) {
      expect(transferKey({ description: `NATIONWIDE ${m}`, amount: -15000 })).toBe('NATIONWIDE');
      expect(transferKey({ description: `TO HALIFAX 12345678 ${m}`, amount: -15000 })).toBe('TO HALIFAX 12345678');
      expect(transferKey({ description: `TO JUNE HALIFAX ${m}`, amount: -15000 })).toBe('TO JUNE HALIFAX');
    }
  });

  // --- 2. more bank wording that says nothing about who was paid: the amount goes in the key ---
  it.each([
    ['ONLINE BANKING 2045 100', 'ONLINE BANKING 7781 3302'],
    ['TRANSFER OUT 7781', 'TRANSFER OUT 2045'],
    ['OUTGOING FASTER PAYMENT 2045', 'OUTGOING FASTER PAYMENT 7781'],
    ['MOBILE-CHANNEL FASTER PAYMENT 2045', 'MOBILE-CHANNEL FASTER PAYMENT 7781'],
  ])('2. "%s" is bank wording only: "own" on £150 of it leaves £60 "%s" asked about and counted', (first, second) => {
    const k = (description: string, pounds: number) => transferKey({ description, amount: -pounds * 100 });
    expect(k(first, 150)).toBe(k(second, 150));
    expect(k(first, 150)).not.toBe(k(second, 60));
    const base = [...steady(), xfer('gw1', D(1), first, 150)];
    const a = run(base, D(3));
    const { rules, prior } = own(a, D(3));
    const b = run([...base, xfer('gw2', D(8), second, 60)], D(10), rules, prior);
    expect(amounts(b)).toEqual(['60']);
    expect(b.txns.find((t) => t.id === 'tl_gw2')).toMatchObject({ unsure: true, type: 'faster_payment' });
    expect(spent(b, D(7), D(13))).toBe(6000);
    expect(spent(b, MON, D(6))).toBe(0);
  });

  it.each(['TO OUT THERE LTD', 'OUT THERE', 'TO MARCUS', 'ONLINE PAYMENT REF RENT'])('2. "%s" still names who was paid: its key has no amount in it', (desc) => {
    expect(transferKey({ description: desc, amount: -15000 })).toBe(transferKey({ description: desc, amount: -6000 }));
  });
});
