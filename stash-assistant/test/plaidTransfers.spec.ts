// Run 10 Phase 27: Plaid transfers read correctly (own account, to and from people, top-ups, card payoffs, cash), so the spending figures
// are right and the right question is asked. Built against the real sandbox rows captured on 16 Nov 2026
// (test/fixtures/plaid-sandbox-transfers.json: no transaction_code, v2 personal_finance_category, payment_meta.reference_number) and the
// shape real UK banks send (with a transaction_code). Every acceptance row (27.7) goes through the real path: createPlaid with a fake
// fetch -> the real link (finish, completeLink) -> syncBank -> refresh. Nothing reaches the network (test/setup.ts).
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createStore } from '../src/store/store';
import { addDays, createClock, localAt } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { onboardUser } from '../src/brain/onboard';
import { completeLink } from '../src/brain/linking';
import { handleInbound } from '../src/brain/router';
import { refresh } from '../src/brain/context';
import { largeNoteDue } from '../src/brain/largePaymentTurn';
import { sandboxTransfersTurn } from '../src/brain/sandboxTransfers';
import { linkFor } from '../src/brain/splitTurn';
import { createProviders } from '../src/bank';
import { createVault, KEY_ENV } from '../src/bank/vault';
import { landBank, syncBank } from '../src/bank/sync';
import { banksOf } from '../src/bank/banks';
import { mapPlaidTxn, plaidCounterparty, plaidOwnNames, type PlaidAccount, type PlaidTxn } from '../src/bank/plaid';
import { saysOwnMove, UK_OWN_WORDS_ARE_OWN } from '../src/bank/own';
import { resolveMoves } from '../src/engine/moves';
import { applyAnswer } from '../src/engine/answers';
import type { Deps, IsoDay, Question, SplitBill, Txn, UserState } from '../src/types';
import { moneyFacts } from '../src/brain/openChat';
import { namesToRedact } from '../src/brain/context';
import { maskForModel } from '../src/brain/prompt';
import { fakeBank, TEST_KEY, type FakeBank } from './support/fakeBank';

const SANDBOX = JSON.parse(readFileSync(new URL('./fixtures/plaid-sandbox-transfers.json', import.meta.url), 'utf8')) as {
  rows: { plaidName: string; amountSign: string; personal_finance_category: { primary: string; detailed: string }; counterparties: PlaidTxn['counterparties']; payment_meta: PlaidTxn['payment_meta']; merchant_name: string | null }[];
};
const fx = (name: string): Record<string, unknown> => JSON.parse(readFileSync(new URL(`./fixtures/plaid/${name}.json`, import.meta.url), 'utf8'));

const TODAY = '2026-11-16'; // a Monday
const D = (n: number): IsoDay => addDays(TODAY, n);
const KEYS = { PLAID_CLIENT_ID: 'plaid-client-0001', PLAID_SECRET: 'plaid-secret-zzzz-0002' };
const TL = { TRUELAYER_CLIENT_ID: 'sandbox-x', TRUELAYER_CLIENT_SECRET: 's', TRUELAYER_REDIRECT_URI: 'http://localhost:3000/callback' };
const ACCESS = String(fx('item_public_token_exchange').access_token);

afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); vi.doUnmock('../src/bank/own'); vi.resetModules(); });

// ---------------------------------------------------------------------------
// Rows in both shapes
// ---------------------------------------------------------------------------

/** 'code': a real UK bank (transaction_code AND Plaid's category; the code wins). 'none': the sandbox shape (no code, category only). */
type Shape = 'code' | 'none';
const SHAPES: Shape[] = ['code', 'none'];
const PRIMARIES = ['TRANSFER_OUT', 'TRANSFER_IN', 'LOAN_PAYMENTS', 'INCOME', 'FOOD_AND_DRINK', 'GENERAL_MERCHANDISE', 'RENT_AND_UTILITIES', 'BANK_FEES'];
const pfc = (detailed: string) => ({ primary: PRIMARIES.find((p) => detailed.startsWith(`${p}_`)) ?? detailed, detailed });

interface RowOpts {
  /** The European transaction_code a real UK bank gives ('code' shape only). */
  code?: string;
  /** Plaid's detailed v2 category (both shapes). */
  detailed: string;
  account?: string;
  pending?: boolean;
  pendingOf?: string;
  merchant?: string;
  counterparties?: PlaidTxn['counterparties'];
  meta?: PlaidTxn['payment_meta'];
}
/** One Plaid row. `pounds` > 0 is money OUT (Plaid's sign). */
function row(shape: Shape, id: string, day: IsoDay, name: string, pounds: number, o: RowOpts): PlaidTxn {
  return {
    transaction_id: id, account_id: o.account ?? 'chk', amount: pounds, iso_currency_code: 'GBP', date: day, authorized_date: day, name,
    merchant_name: o.merchant ?? null, transaction_code: shape === 'code' ? o.code ?? null : null, personal_finance_category: pfc(o.detailed),
    counterparties: o.counterparties ?? [], payment_meta: o.meta ?? { payee: null, payer: null, reference_number: null, by_order_of: null },
    pending: o.pending ?? false, pending_transaction_id: o.pendingOf ?? null,
  };
}

const CHECKING: PlaidAccount = { account_id: 'chk', name: 'Current Account', official_name: 'Plaid Gold Standard 0% Interest Checking', mask: '0000', type: 'depository', subtype: 'checking', balances: { current: 1000, iso_currency_code: 'GBP' } };
const SAVINGS: PlaidAccount = { account_id: 'sav', name: 'Easy Saver', official_name: 'Plaid Silver Standard 0.1% Interest Saving', mask: '1111', type: 'depository', subtype: 'savings', balances: { current: 500, iso_currency_code: 'GBP' } };
const SECOND: PlaidAccount = { account_id: 'chk2', name: 'Bills Account', official_name: 'Plaid Bronze Standard Checking', mask: '2222', type: 'depository', subtype: 'checking', balances: { current: 100, iso_currency_code: 'GBP' } };
const CARD: PlaidAccount = { account_id: 'crd', name: 'Credit Card', official_name: 'Plaid Diamond 12.5% APR Interest Credit Card', mask: '3333', type: 'credit', subtype: 'credit card', balances: { current: 300, iso_currency_code: 'GBP' } };

/** Three months' pay, so the plan has income; the same in both shapes (it is not under test). */
const PAY = [D(-80), D(-49), D(-19)].map((d, n) => row('none', `pay${n}`, d, 'ACME LTD SALARY', -2000, { detailed: 'INCOME_SALARY' }));

// ---------------------------------------------------------------------------
// The world: a person who linked a Plaid bank through the real link path
// ---------------------------------------------------------------------------

interface World {
  deps: Deps; userId: string; rows: PlaidTxn[]; calls: string[]; logs: string[]; fetch: typeof fetch; tl: FakeBank;
  s(): UserState;
  at(day: IsoDay, hhmm?: string): void;
  sync(): Promise<Awaited<ReturnType<typeof syncBank>>>;
  snap(): ReturnType<typeof refresh>;
  txn(id: string): Txn | undefined;
  open(kind?: string): Question[];
  answer(kind: string, optionKey: string): void;
  say(text: string): Promise<string>;
}

async function world(o: { accounts?: PlaidAccount[]; history?: PlaidTxn[]; env?: Record<string, string>; pay?: number } = {}): Promise<World> {
  const store = createStore();
  const clock = createClock(localAt(TODAY, '09:00').toISOString());
  const rows: PlaidTxn[] = [...(o.pay ? PAY.map((r) => ({ ...r, amount: -o.pay! })) : PAY), ...(o.history ?? [])];
  const accounts = o.accounts ?? [CHECKING, SAVINGS];
  const calls: string[] = [];
  const logs: string[] = [];
  const tl = fakeBank(() => clock.now());
  const json = (b: unknown) => new Response(JSON.stringify(b), { status: 200 });
  const f = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    if (url.host !== 'sandbox.plaid.com') return tl.fetch(input, init);
    calls.push(url.pathname);
    const body = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
    switch (url.pathname) {
      case '/link/token/get': return json(fx('link_token_get'));
      case '/item/public_token/exchange': return json(fx('item_public_token_exchange'));
      case '/accounts/balance/get': case '/accounts/get': return json({ accounts, item: { institution_name: 'Royal Bank of Plaid' } });
      case '/auth/get': return json({ numbers: { bacs: [] } });
      case '/transactions/sync': return json({ added: rows.map((r) => ({ ...r })), modified: [], removed: [], has_more: false, next_cursor: 'c1', transactions_update_status: 'HISTORICAL_UPDATE_COMPLETE' });
      case '/sandbox/transactions/create': {
        for (const [n, t] of (body.transactions as { amount: number; description: string; date_posted: string }[]).entries()) {
          const like = SANDBOX.rows.find((r) => r.plaidName === t.description);
          rows.push({
            ...row('none', `sbx${n}`, t.date_posted as IsoDay, t.description, t.amount, { detailed: like?.personal_finance_category.detailed ?? (t.amount > 0 ? 'TRANSFER_OUT_SAVINGS' : 'TRANSFER_IN_SAVINGS'), counterparties: like?.counterparties ?? [] }),
            merchant_name: like?.merchant_name ?? null,
          });
        }
        return json({ request_id: 'r' });
      }
      case '/transactions/refresh': case '/item/remove': return json({ request_id: 'r' });
      default: return new Response('{}', { status: 404 });
    }
  }) as typeof fetch;
  const env = { ...KEYS, ...TL, BANK_PROVIDER_GB: 'plaid', [KEY_ENV]: TEST_KEY, ...(o.env ?? {}) };
  for (const [k, v] of Object.entries(o.env ?? {})) vi.stubEnv(k, v);
  const deps: Deps = {
    store, clock, llm: null, send: createRecordingSender(store, clock), baseUrl: 'https://stash.test', log: (l) => { logs.push(l); },
    bank: { providers: createProviders(env, f, () => clock.now()), vault: createVault({ [KEY_ENV]: TEST_KEY }) },
  };
  const { userId } = await onboardUser(deps, { name: 'Sam', phone: '+447700900123', personaId: 'bank', consent: true, email: 'sam@example.com' });
  const linked = await deps.bank!.providers.plaid.finish({ token: 't', callbackUrl: 'https://stash.test/link/t/back', query: {}, meta: { link_token: String(fx('link_token_get').link_token) } });
  await completeLink(deps, store.require(userId), linked);
  const st = store.require(userId);
  st.onboarding!.step = 'done';
  for (const q of st.questions) q.status = 'answered';
  st.profile.paidAt = localAt(TODAY, '09:00').toISOString();
  store.put(st);
  // Plaid keeps listing the history; the rows under test are pushed after the link, so only the sync brings them in.
  const s = () => store.require(userId);
  const w: World = {
    deps, userId, rows, calls, logs, s, fetch: f, tl,
    at: (day, hhmm = '13:00') => clock.set(localAt(day, hhmm).toISOString()),
    sync: () => syncBank(deps, userId, clock.now()),
    snap: () => { const st2 = s(); const snap = refresh(st2, clock.now()); store.put(st2); return snap; },
    txn: (id) => w.snap().analysis.txns.find((t) => t.id === `plaid_${id}` || t.id.startsWith(`plaid_${id}~`)),
    open: (kind) => { w.snap(); return s().questions.filter((q) => (!kind || q.kind === kind) && q.status !== 'answered' && q.status !== 'skipped'); },
    answer: (kind, optionKey) => {
      const st2 = s();
      const snap = refresh(st2, clock.now());
      const q = snap.analysis.questions.find((x) => x.kind === kind && x.status !== 'answered' && x.status !== 'skipped');
      if (!q) throw new Error(`no open ${kind} question`);
      const r = applyAnswer({ analysis: snap.analysis, questionId: q.id, optionKey, at: clock.now().toISOString() });
      if (!r.ok) throw new Error('answer failed');
      st2.rules = r.rules;
      st2.questions = st2.questions.map((x) => (x.id === r.question.id ? r.question : x));
      store.put(st2);
    },
    say: async (text) => (await handleInbound(deps, { userId, text, channel: 'simulator' })).map((m) => m.text).join('\n'),
  };
  w.at(TODAY);
  return w;
}

const spentToday = (w: World): number => w.snap().day.spentToday;
const incomeWeekly = (w: World): number => w.snap().plan.incomeWeekly;
/** Is this payment counted as income (a counted income stream holds it)? */
const incomeHas = (w: World, id: string): boolean => w.snap().analysis.incomes.some((i) => i.counted && i.txnIds.some((x) => x === `plaid_${id}` || x.startsWith(`plaid_${id}~`)));

// ===========================================================================
// 27.1 Plaid payments are live bank payments (B1)
// ===========================================================================
describe('27.1 a Plaid payment goes through UNMATCHED_TRANSFER_RULE like TrueLayer\'s and Mono\'s', () => {
  const p = (id: string, desc: string, pounds: number, over: Partial<Txn> = {}): Txn => ({ id, date: TODAY, amount: -pounds * 100, description: desc, type: 'faster_payment', account: 'chk', ...over });
  const read = (t: Txn, rules: Parameters<typeof resolveMoves>[2] = []) => resolveMoves([t], TODAY, rules)[0];

  it('a transfer to their own savings that only says so in words is their own money, not spending', () => {
    expect(read(p('plaid_s1', 'TRANSFER TO SAVINGS POT', 50))).toMatchObject({ type: 'transfer_own' });
    expect(read(p('plaid_s2', 'TRANSFER TO ISA', 200))).toMatchObject({ type: 'transfer_own' });
  });

  it('a bare transfer to a bank is asked about and counts meanwhile; to a person is spending, not asked', () => {
    expect(read(p('plaid_b1', 'TO NATIONWIDE 12345678', 40))).toMatchObject({ type: 'faster_payment', unsure: true });
    const person = read(p('plaid_j1', 'FASTER PAYMENT TO JAMIE SMITH', 25));
    expect(person.type).toBe('faster_payment');
    expect(person.unsure).toBeUndefined();
  });

  it('a stored "my own account" answer is honoured (and "spending" too), and a second bank\'s id plaid_x~rec still counts as a live bank', () => {
    const own = [{ key: 'TO NATIONWIDE 12345678', meaning: 'own_account' as const, direction: 'out' as const }];
    expect(read(p('plaid_b2', 'TO NATIONWIDE 12345678', 40), own)).toMatchObject({ type: 'transfer_own' });
    expect(read(p('plaid_b3~b0a1b2c3', 'TO NATIONWIDE 12345678', 40), own)).toMatchObject({ type: 'transfer_own' });
    expect(read(p('plaid_b4~b0a1b2c3', 'TO NATIONWIDE 12345678', 40))).toMatchObject({ unsure: true });
    const spend = [{ key: 'TO NATIONWIDE 12345678', meaning: 'spending' as const, direction: 'out' as const }];
    const kept = read(p('plaid_b5', 'TO NATIONWIDE 12345678', 40), spend);
    expect(kept.type).toBe('faster_payment');
    expect(kept.unsure).toBeUndefined();
  });

  it('demo and persona payments (no live-bank id) are untouched, as before', () => {
    const demo = read(p('d1', 'TO NATIONWIDE 12345678', 40));
    expect(demo.type).toBe('faster_payment');
    expect(demo.unsure).toBeUndefined();
  });

  it('end to end: the own_or_spend question is asked for a Plaid payment, and "My own account" retypes it and the next one', async () => {
    const w = await world();
    w.rows.push(row('none', 't1', TODAY, 'TO NATIONWIDE 12345678', 40, { detailed: 'TRANSFER_OUT_ACCOUNT_TRANSFER' }));
    const out = await w.sync();
    expect(out.messages.length).toBeGreaterThan(0); // brain/events.ts afterNewTxns: today's payment goes through the reactive rules
    expect(w.open('own_or_spend').map((q) => q.prompt)).toEqual(['Was the £40 to NATIONWIDE your own account, or spending?']);
    expect(spentToday(w)).toBe(4000);
    w.answer('own_or_spend', '1');
    expect(w.txn('t1')!.type).toBe('transfer_own');
    expect(spentToday(w)).toBe(0);
    w.at(D(1));
    w.rows.push(row('none', 't2', D(1), 'TO NATIONWIDE 12345678', 60, { detailed: 'TRANSFER_OUT_ACCOUNT_TRANSFER' }));
    await w.sync();
    expect(w.txn('t2')!.type).toBe('transfer_own');
    expect(w.open('own_or_spend')).toEqual([]);
    expect(spentToday(w)).toBe(0);
  });
});

// ===========================================================================
// 27.3 Categories with no transaction code (B2, B3), both shapes
// ===========================================================================
describe('27.3 how a Plaid row is read, with a transaction_code (a real UK bank) and without (the sandbox)', () => {
  const acct = { id: 'chk', card: false };
  const map = (r: PlaidTxn, own: string[] = []) => mapPlaidTxn(r, own, acct);

  it.each(SHAPES)('a cash machine withdrawal is cash, never a transfer (%s)', (shape) => {
    const t = map(row(shape, 'a1', TODAY, 'CASH WITHDRAWAL LINK ATM 12NOV', 40, { code: 'atm', detailed: 'TRANSFER_OUT_WITHDRAWAL' }));
    expect(t.type).toBe('atm');
  });

  it.each(SHAPES)('a card payoff is a payment sent (faster_payment or direct_debit), never a card purchase (%s)', (shape) => {
    const t = map(row(shape, 'c1', TODAY, 'AMEX PAYMENT THANK YOU', 200, { code: 'direct debit', detailed: 'LOAN_PAYMENTS_CREDIT_CARD_PAYMENT', counterparties: [{ name: 'American Express', type: 'financial_institution' }] }));
    expect(['faster_payment', 'direct_debit']).toContain(t.type);
    expect(t.cardProven).toBeUndefined();
  });

  it.each(SHAPES)('a loan or mortgage payment is a payment sent and counts as spending by the lender words (%s)', (shape) => {
    const t = map(row(shape, 'l1', TODAY, 'HALIFAX MORTGAGE', 700, { code: 'direct debit', detailed: 'LOAN_PAYMENTS_MORTGAGE_PAYMENT' }));
    expect(['faster_payment', 'direct_debit']).toContain(t.type);
    const [read] = resolveMoves([t], TODAY);
    expect(read.type).not.toBe('transfer_own');
    expect(read.unsure).toBeUndefined();
  });

  it.each(SHAPES)('a cash or cheque deposit, or a loan paid out to them, is a plain credit, never a person\'s payment (%s)', (shape) => {
    for (const [name, detailed] of [['PAID IN AT BRANCH J SMITH', 'TRANSFER_IN_DEPOSIT'], ['CHEQUE DEPOSIT', 'TRANSFER_IN_DEPOSIT'], ['ZOPA LOAN', 'TRANSFER_IN_CASH_ADVANCES_AND_LOANS']] as const) {
      const t = map(row(shape, 'd1', TODAY, name, -150, { code: shape === 'code' ? 'cash' : undefined, detailed }));
      // With a code the code decides ('cash' is the bank's own word for it); with none, Plaid's category: a plain credit.
      expect(shape === 'code' ? t.type : t.type, name).toBe(shape === 'code' ? 'atm' : 'bacs');
    }
  });

  it.each(SHAPES)('a standing order to a person is a standing order (a bill candidate), never a card purchase (%s)', (shape) => {
    expect(map(row(shape, 's1', TODAY, 'STANDING ORDER TO J SMITH RENT', 600, { code: 'standing order', detailed: 'RENT_AND_UTILITIES_RENT' })).type).toBe('standing_order');
  });

  it.each(SHAPES)('everything else as before: a transfer to a person, a card buy, a salary, a refund (%s)', (shape) => {
    expect(map(row(shape, 'p1', TODAY, 'FASTER PAYMENT TO JAMIE SMITH', 25, { code: 'transfer', detailed: 'TRANSFER_OUT_ACCOUNT_TRANSFER' })).type).toBe('faster_payment');
    expect(map(row(shape, 'p2', TODAY, 'FASTER PAYMENT FROM ALEX JONES', -30, { code: 'transfer', detailed: 'TRANSFER_IN_ACCOUNT_TRANSFER' })).type).toBe('faster_payment');
    expect(map(row(shape, 'p3', TODAY, 'TESCO STORES 3492', 12.5, { code: 'purchase', detailed: 'FOOD_AND_DRINK_GROCERIES', merchant: 'Tesco' })).type).toBe('card');
    expect(map(row(shape, 'p4', TODAY, 'ACME LTD SALARY NOV', -2000, { code: 'bill payment', detailed: 'INCOME_SALARY' })).type).not.toBe('refund');
    expect(map(row(shape, 'p5', TODAY, 'REFUND ASOS.COM', -20, { code: 'purchase', detailed: 'GENERAL_MERCHANDISE_CLOTHING_AND_ACCESSORIES' })).type).toBe('refund');
  });

  it('the 12 real sandbox rows read as expected (no transaction_code at all)', () => {
    const want: Record<string, string> = {
      'TRANSFER TO Savings': 'transfer_own', 'TRANSFER FROM Savings': 'transfer_own', 'FASTER PAYMENT TO JAMIE SMITH': 'faster_payment',
      // Owner question 6 (16 Nov 2026): own-account wording is ASKED about by default, not own at the door.
      'FASTER PAYMENT FROM ALEX JONES': 'faster_payment', 'MONZO TOPUP OWN ACCOUNT': 'faster_payment', 'TESCO STORES 3492': 'card',
      'CASH WITHDRAWAL LINK ATM 12NOV': 'atm', 'AMEX PAYMENT THANK YOU': 'faster_payment', 'ACME LTD SALARY NOV': 'bacs',
      'TRANSFER TO ISA': 'transfer_own', 'STANDING ORDER TO J SMITH RENT': 'standing_order', 'REFUND ASOS.COM': 'refund',
    };
    const txns = SANDBOX.rows.map((r, n) => mapPlaidTxn({
      transaction_id: `x${n}`, account_id: 'chk', amount: r.amountSign.startsWith('out') ? 10 : -10, date: TODAY, name: r.plaidName,
      merchant_name: r.merchant_name, transaction_code: null, personal_finance_category: r.personal_finance_category, counterparties: r.counterparties, payment_meta: r.payment_meta,
    }, ['Checking', 'Savings'], acct));
    const read = resolveMoves(txns, TODAY);
    expect(Object.fromEntries(read.map((t) => [t.description, t.type]))).toEqual(want);
    expect(read.filter((t) => t.unsure).map((t) => t.description)).toEqual(['MONZO TOPUP OWN ACCOUNT']);
  });
});

// ===========================================================================
// 27.4 Who the money went to or came from
// ===========================================================================
describe('27.4 the counterparty and a split\'s reference from Plaid\'s own fields', () => {
  it('the counterparty is merchant_name, else the payee (out) or payer (in), else the first named counterparty', () => {
    const base = row('none', 'q', TODAY, 'X', 10, { detailed: 'TRANSFER_OUT_ACCOUNT_TRANSFER' });
    expect(plaidCounterparty({ ...base, merchant_name: 'Monzo', payment_meta: { payee: 'J SMITH' }, counterparties: [{ name: 'Other', type: 'merchant' }] })).toBe('Monzo');
    expect(plaidCounterparty({ ...base, payment_meta: { payee: 'J SMITH', payer: 'A JONES' }, counterparties: [{ name: 'Other' }] })).toBe('J SMITH');
    expect(plaidCounterparty({ ...base, amount: -10, payment_meta: { payee: 'J SMITH', payer: 'A JONES' } })).toBe('A JONES');
    expect(plaidCounterparty({ ...base, counterparties: [{ name: '  ' }, { name: 'American Express', type: 'financial_institution' }] })).toBe('American Express');
    expect(plaidCounterparty(base)).toBeUndefined();
    // The sandbox's own top-up: Monzo stays the counterparty and the payment stays their own money (not a shop purchase).
    const topup = SANDBOX.rows.find((r) => r.plaidName === 'MONZO TOPUP OWN ACCOUNT')!;
    const t = mapPlaidTxn({ ...base, name: topup.plaidName, merchant_name: topup.merchant_name, counterparties: topup.counterparties, personal_finance_category: topup.personal_finance_category }, [], { id: 'chk', card: false });
    expect(t).toMatchObject({ counterparty: 'Monzo', type: 'faster_payment' }); // (owner question 6: asked about, not own at the door)
  });

  it('a split\'s reference that arrives only in payment_meta.reference_number reaches the description; other references never do', () => {
    const credit = (meta: PlaidTxn['payment_meta'], name = 'FASTER PAYMENT FROM ALEX JONES') => mapPlaidTxn(row('none', 'r', TODAY, name, -30, { detailed: 'TRANSFER_IN_ACCOUNT_TRANSFER', meta }));
    expect(credit({ reference_number: 'stash ab2c' }).description).toBe('FASTER PAYMENT FROM ALEX JONES STASH-AB2C');
    expect(credit({ reference_number: 'STASH-AB2C' }, 'ALEX JONES STASH-AB2C').description).toBe('ALEX JONES STASH-AB2C');
    expect(credit({ reference_number: 'DINNER NOV' }).description).toBe('FASTER PAYMENT FROM ALEX JONES');
    expect(credit({ reference_number: null }).description).toBe('FASTER PAYMENT FROM ALEX JONES');
    // It still reads as a person's payment.
    expect(credit({ reference_number: 'STASH-AB2C' }).type).toBe('faster_payment');
  });
});

describe('27.4 privacy: a payee or payer from Plaid never reaches a model; "what did I spend today" names them to the person only', () => {
  const mk = (id: string, name: string, pounds: number, who: string) => mapPlaidTxn(row('none', id, TODAY, name, pounds, {
    detailed: pounds > 0 ? 'TRANSFER_OUT_ACCOUNT_TRANSFER' : 'TRANSFER_IN_ACCOUNT_TRANSFER', meta: pounds > 0 ? { payee: who } : { payer: who },
  }), [], { id: 'chk', card: false });

  it('person names stay out of the facts a model reads, and the named ones are redacted', () => {
    const txns = [mk('a', 'FASTER PAYMENT TO JAMIE SMITH', 25, 'JAMIE SMITH'), mk('b', 'FASTER PAYMENT 0412', 30, 'PRIYA SHAH'), mk('c', 'FASTER PAYMENT FROM ALEX JONES', -30, 'ALEX JONES')];
    expect(txns.map((t) => t.counterparty)).toEqual(['JAMIE SMITH', 'PRIYA SHAH', 'ALEX JONES']);
    const state = { txns, goals: [], outbox: [], owes: [], profile: { userId: 'u', phone: '+447700900123', name: 'Sam' } } as unknown as UserState;
    const redact = namesToRedact(state).map(([n]) => n);
    expect(redact).toEqual(expect.arrayContaining(['JAMIE SMITH', 'ALEX JONES']));
    const snap = { today: TODAY, plan: { weekStart: TODAY, incomeWeekly: 0, obligationsWeekly: 0, goalsWeekly: 0, buffer: 0, budget: 0 }, analysis: { txns, obligations: [], incomes: [] }, goals: [] } as never;
    // What a model is sent: the facts, masked with the redaction list (brain/prompt.ts maskForModel), as every model call does.
    expect(maskForModel(JSON.stringify(moneyFacts(state, snap).prompt), namesToRedact(state))).not.toMatch(/JAMIE|PRIYA|ALEX|SMITH|SHAH|JONES/);
  });

  // (Lunch Flow review, 2 Dec 2026: named to the person themselves, masked for a model: test/lunchflowReview.spec.ts holds the mask.)
  it('through the real path, the payment to Jamie is "to Jamie Smith" in the spend list, and masked as a model would be sent it', async () => {
    const w = await world({ env: { OPEN_CHAT_ENABLED: '1' } });
    w.rows.push(row('none', 'tb', TODAY, 'FASTER PAYMENT TO JAMIE SMITH', 25, { detailed: 'TRANSFER_OUT_ACCOUNT_TRANSFER', meta: { payee: 'JAMIE SMITH' } }));
    await w.sync();
    const reply = await w.say('what did I spend today');
    expect(reply).toMatch(/^£25 to Jamie Smith$/m);
    expect(maskForModel(reply, namesToRedact(w.s()))).not.toMatch(/JAMIE|Jamie|SMITH|Smith/);
  });
});

// ===========================================================================
// 27.5 Own account by its own words (UK_OWN_WORDS_ARE_OWN)
// ===========================================================================
describe('27.5 own words: UK_OWN_WORDS_ARE_OWN, and a payee that is someone else stays theirs', () => {
  it('the default is OFF (owner, 16 Nov 2026: always ask; a person can opt in)', () => expect(UK_OWN_WORDS_ARE_OWN).toBe(false));

  it('own words with no payee, a bank, or a bank-app top-up are own (Terra\'s test: MONZO TOPUP OWN ACCOUNT, TO SELF)', () => {
    for (const [text, payee] of [['MONZO TOPUP OWN ACCOUNT', 'Monzo'], ['MONZO TOPUP OWN ACCOUNT', undefined], ['TRANSFER TO SELF', undefined], ['FASTER PAYMENT OWN ACC', undefined],
      ['HALIFAX OWN ACCOUNT', undefined], ['TESCO BANK OWN ACCOUNT', undefined], ['TO SELF 20-45-45 12345678', undefined], ['MONZO TOPUP S CARTER', undefined]] as const) {
      expect(saysOwnMove(text, payee, true), `${text} / ${payee}`).toBe(true);
    }
  });

  it('a person\'s name before the words, a shop or a company, or a payee who is one of those, is not own', () => {
    for (const [text, payee] of [['J SMITH OWN ACCOUNT', undefined], ['FASTER PAYMENT TO J SMITH OWN ACCOUNT', undefined], ['JAMIE SMITH TO SELF', undefined],
      ['TESCO OWN ACCOUNT', undefined], ['ACME LTD OWN ACCOUNT', undefined], ['OWN ACCOUNT TRANSFER', 'J SMITH'], ['TO SELF', 'Tesco']] as const) {
      expect(saysOwnMove(text, payee, true), `${text} / ${payee}`).toBe(false);
    }
  });

  it('switched off, none of them is own', () => {
    for (const t of ['MONZO TOPUP OWN ACCOUNT', 'TRANSFER TO SELF', 'Top up Revolut']) expect(saysOwnMove(t, undefined, false), t).toBe(false);
  });

  it.each(SHAPES)('through the real path: "J SMITH OWN ACCOUNT" counts (and is asked about); a shop with the words counts; own words alone do not (%s)', async (shape) => {
    const w = await world();
    w.rows.push(
      row(shape, 'tj', TODAY, 'J SMITH OWN ACCOUNT', 30, { code: 'transfer', detailed: 'TRANSFER_OUT_ACCOUNT_TRANSFER' }),
      row(shape, 'ts', TODAY, 'TESCO OWN ACCOUNT', 12, { code: 'transfer', detailed: 'TRANSFER_OUT_ACCOUNT_TRANSFER' }),
      row(shape, 'tm', TODAY, 'MONZO TOPUP OWN ACCOUNT', 40, { code: 'transfer', detailed: 'TRANSFER_OUT_ACCOUNT_TRANSFER', merchant: 'Monzo', counterparties: [{ name: 'Monzo', type: 'merchant' }] }),
      row(shape, 'tf', TODAY, 'TRANSFER TO SELF', 15, { code: 'transfer', detailed: 'TRANSFER_OUT_ACCOUNT_TRANSFER' }),
    );
    await w.sync();
    // Owner question 6: own words alone are ASKED about (counted meanwhile), never assumed.
    expect(w.txn('tm')!.type).not.toBe('transfer_own');
    expect(w.txn('tf')!.type).not.toBe('transfer_own');
    expect(w.txn('tj')!.type).not.toBe('transfer_own');
    expect(w.txn('ts')!.type).not.toBe('transfer_own');
    expect(spentToday(w)).toBe(3000 + 1200 + 4000 + 1500);
    // The person opts in ("stop asking about own account transfers"): own words alone become their own money; a person or shop never does.
    w.s().rules = [...(w.s().rules ?? []), { key: '__own_account_words__', meaning: 'own_account', direction: 'out' }];
    expect(spentToday(w)).toBe(3000 + 1200);
  });

  it('switched off (UK_OWN_WORDS_ARE_OWN = false): "MONZO TOPUP OWN ACCOUNT" is asked about and counted meanwhile', async () => {
    vi.resetModules();
    vi.doMock('../src/bank/own', async (importOriginal) => {
      const real = await importOriginal<typeof import('../src/bank/own')>();
      return { ...real, UK_OWN_WORDS_ARE_OWN: false, saysOwnMove: (text: string, payee?: string) => real.saysOwnMove(text, payee, false) };
    });
    const { mapPlaidTxn: mapOff } = await import('../src/bank/plaid');
    const { resolveMoves: movesOff } = await import('../src/engine/moves');
    const t = mapOff(row('none', 'm', TODAY, 'MONZO TOPUP OWN ACCOUNT', 40, { detailed: 'TRANSFER_OUT_ACCOUNT_TRANSFER', merchant: 'Monzo' }), [], { id: 'chk', card: false });
    expect(t.type).toBe('faster_payment');
    expect(movesOff([t], TODAY)[0]).toMatchObject({ type: 'faster_payment', unsure: true });
  });
});

// ===========================================================================
// 27.6 Stronger evidence an account is theirs (official names; the mask is owner question 7)
// ===========================================================================
describe('27.6 an account\'s official name, when distinctive, names it as their own', () => {
  it('names are kept as before except one plain word ("Account", "Joint"); official names only when distinctive; no duplicates', () => {
    expect(plaidOwnNames([
      { name: 'Current Account', official_name: 'Plaid Gold Standard 0% Interest Checking' },
      { name: 'ISA', official_name: 'Cash ISA Saver 2026' }, // kept; namesOwn never matches a name of 3 letters or fewer
      { name: 'Account', official_name: 'Current Account' },
      { name: 'Savings', official_name: 'savings' },
      { name: 'Joint', official_name: null },
      { name: 'Easy Saver', official_name: 'EASY SAVER' },
    ])).toEqual(['Current Account', 'Plaid Gold Standard 0% Interest Checking', 'ISA', 'Cash ISA Saver 2026', 'Savings', 'Easy Saver']);
  });

  it.each(SHAPES)('a transfer to their own ISA named by its official name is their own money (%s)', async (shape) => {
    const isa: PlaidAccount = { account_id: 'isa', name: 'Stocks', official_name: 'Vanguard Stocks and Shares ISA', mask: '4444', type: 'investment', subtype: 'isa' };
    const w = await world({ accounts: [CHECKING, isa] });
    expect(w.s().bank!.ownNames).toContain('Vanguard Stocks and Shares ISA');
    w.rows.push(row(shape, 'ti', TODAY, 'VANGUARD STOCKS AND SHARES ISA 87654321', 100, { code: 'transfer', detailed: 'TRANSFER_OUT_INVESTMENT_AND_RETIREMENT_FUNDS' }));
    await w.sync();
    expect(w.txn('ti')!.type).toBe('transfer_own');
    expect(spentToday(w)).toBe(0);
  });

  it('an account named only "Account" (official name "Current Account") never hides a payment', async () => {
    const w = await world({ accounts: [{ ...CHECKING, name: 'Account', official_name: 'Current Account' }] });
    w.rows.push(row('none', 'tx', TODAY, 'TO CURRENT ACCOUNT LTD', 20, { detailed: 'TRANSFER_OUT_ACCOUNT_TRANSFER' }));
    await w.sync();
    expect(w.txn('tx')!.type).not.toBe('transfer_own');
    expect(spentToday(w)).toBe(2000);
  });
});

// ===========================================================================
// 27.7 The acceptance table: createPlaid (fake fetch) -> link -> syncBank -> refresh
// ===========================================================================
const out = (shape: Shape, id: string, day: IsoDay, name: string, pounds: number, o: Partial<RowOpts> = {}) =>
  row(shape, id, day, name, pounds, { code: 'transfer', detailed: 'TRANSFER_OUT_ACCOUNT_TRANSFER', ...o });
const into = (shape: Shape, id: string, day: IsoDay, name: string, pounds: number, o: Partial<RowOpts> = {}) =>
  row(shape, id, day, name, -pounds, { code: 'transfer', detailed: 'TRANSFER_IN_ACCOUNT_TRANSFER', ...o });

describe.each(SHAPES)('27.7 acceptance table (%s)', (shape) => {
  it('1. current -> own savings, named by the account\'s name (out side only): not spending, not asked', async () => {
    const w = await world();
    w.rows.push(out(shape, 't1', TODAY, 'TRANSFER TO Easy Saver', 50, { detailed: 'TRANSFER_OUT_SAVINGS' }), out(shape, 't1b', TODAY, 'TO SAVINGS POT', 20, { detailed: 'TRANSFER_OUT_SAVINGS' }));
    await w.sync();
    expect([w.txn('t1')!.type, w.txn('t1b')!.type]).toEqual(['transfer_own', 'transfer_own']);
    expect(spentToday(w)).toBe(0);
    expect(w.open('own_or_spend')).toEqual([]);
  });

  it('2. own savings -> current (in side only): not income, not asked', async () => {
    const w = await world();
    const before = incomeWeekly(w);
    w.rows.push(into(shape, 't2', TODAY, 'TRANSFER FROM Easy Saver', 50, { detailed: 'TRANSFER_IN_SAVINGS' }));
    await w.sync();
    expect(w.txn('t2')!.type).toBe('transfer_own');
    expect(incomeWeekly(w)).toBe(before);
    expect(incomeHas(w, 't2')).toBe(false);
    expect(w.open()).toEqual([]);
  });

  it('3. current -> second current account, both linked: one move, both sides', async () => {
    const w = await world({ accounts: [CHECKING, SECOND] });
    w.rows.push(out(shape, 't3o', TODAY, 'ONLINE TRANSFER 20-45-45 22222222', 100), into(shape, 't3i', TODAY, 'ONLINE TRANSFER 20-45-45 00000000', 100, { account: 'chk2' }));
    await w.sync();
    expect([w.txn('t3o')!.type, w.txn('t3i')!.type]).toEqual(['transfer_own', 'transfer_own']);
    expect(spentToday(w)).toBe(0);
    expect(incomeHas(w, 't3i')).toBe(false);
    expect(w.open('own_or_spend')).toEqual([]);
  });

  it('4. the same pair across two days (posting lag, inside 3 days)', async () => {
    const w = await world({ accounts: [CHECKING, SECOND] });
    w.at(D(-2));
    w.rows.push(out(shape, 't4o', D(-2), 'ONLINE TRANSFER 20-45-45 22222222', 100));
    await w.sync();
    w.at(TODAY);
    w.rows.push(into(shape, 't4i', TODAY, 'ONLINE TRANSFER 20-45-45 00000000', 100, { account: 'chk2' }));
    await w.sync();
    expect([w.txn('t4o')!.type, w.txn('t4i')!.type]).toEqual(['transfer_own', 'transfer_own']);
    const d = w.snap().day;
    expect(d.spentBeforeToday + d.spentToday).toBe(0);
  });

  it('5. two same-amount moves the same day: not sure which, so not paired; asked and counted meanwhile', async () => {
    const w = await world({ accounts: [CHECKING, SECOND] });
    w.rows.push(
      out(shape, 't5a', TODAY, 'ONLINE TRANSFER 20-45-45 22222222', 100), out(shape, 't5b', TODAY, 'ONLINE TRANSFER 20-45-45 22222222', 100),
      into(shape, 't5i', TODAY, 'ONLINE TRANSFER 20-45-45 00000000', 100, { account: 'chk2' }),
    );
    await w.sync();
    expect([w.txn('t5a'), w.txn('t5b')].map((t) => [t!.type, t!.unsure])).toEqual([['faster_payment', true], ['faster_payment', true]]);
    expect(spentToday(w)).toBe(20000);
    expect(w.open('own_or_spend')).toHaveLength(1);
    expect(incomeHas(w, 't5i')).toBe(false);
  });

  it('6. to a person: spending, not asked', async () => {
    const w = await world();
    w.rows.push(out(shape, 't6', TODAY, 'FASTER PAYMENT TO JAMIE SMITH', 25));
    await w.sync();
    expect(w.txn('t6')).toMatchObject({ type: 'faster_payment' });
    expect(w.txn('t6')!.unsure).toBeUndefined();
    expect(spentToday(w)).toBe(2500);
    expect(w.open('own_or_spend')).toEqual([]);
  });

  it('7. from a person, no split: held (not income) and asked what it is', async () => {
    const w = await world();
    const before = incomeWeekly(w);
    w.rows.push(into(shape, 't7', TODAY, 'FASTER PAYMENT FROM ALEX JONES', 30));
    await w.sync();
    expect(w.txn('t7')!.type).toBe('faster_payment');
    expect(incomeWeekly(w)).toBe(before);
    expect(incomeHas(w, 't7')).toBe(false);
    expect(w.open('p2p_in').map((q) => q.prompt).join(' ')).toMatch(/ALEX JONES|Alex Jones/i);
  });

  const split = (ref: string, w: World): SplitBill => {
    const at = w.deps.clock.now().toISOString();
    return {
      id: 'sp_1', label: 'dinner', currency: 'GBP', totalMinor: 6000, ownShareMinor: 3000,
      people: [{ name: 'Alex', owedMinor: 3000, status: 'open', ref }], token: 'tok_x', tokenAt: at, createdDay: D(-1), createdAt: at,
    } as SplitBill;
  };

  it('8. from a person with an open split, name match: marked paid (the existing rules), not income', async () => {
    vi.stubEnv('SPLIT_ENABLED', '1');
    const w = await world();
    const st = w.s(); st.splits = [split('STASH-AB2C', w)]; w.deps.store.put(st);
    w.rows.push(into(shape, 't8', TODAY, 'FASTER PAYMENT FROM ALEX JONES', 30));
    await w.sync();
    w.snap();
    const alex = w.s().splits![0].people[0];
    const asked = w.s().questions.some((q) => q.kind === 'split_paid' && q.status !== 'answered');
    expect(alex.status === 'paid' ? alex.paidTxnId : asked).toBeTruthy();
    expect(incomeHas(w, 't8')).toBe(false);
  });

  it('9. from a person with an open split, reference only in payment_meta.reference_number: matched by reference', async () => {
    vi.stubEnv('SPLIT_ENABLED', '1');
    const w = await world();
    const st = w.s(); st.splits = [split('STASH-AB2C', w)]; w.deps.store.put(st);
    w.rows.push(into(shape, 't9', TODAY, 'FASTER PAYMENT FROM A J', 30, { meta: { reference_number: 'STASH-AB2C' } }));
    await w.sync();
    w.snap();
    expect(w.s().splits![0].people[0]).toMatchObject({ status: 'paid', paidTxnId: 'plaid_t9' });
    expect(incomeHas(w, 't9')).toBe(false);
  });

  it('10. a transfer to an unlinked bank with no own words: asked, counts meanwhile', async () => {
    const w = await world();
    w.rows.push(out(shape, 't10', TODAY, 'TO NATIONWIDE 12345678', 40));
    await w.sync();
    expect(w.txn('t10')).toMatchObject({ type: 'faster_payment', unsure: true });
    expect(spentToday(w)).toBe(4000);
    expect(w.open('own_or_spend')).toHaveLength(1);
  });

  it('11. the same with own words (27.5): asked about by default (owner question 6), their own money once they opt in', async () => {
    const w = await world();
    w.rows.push(out(shape, 't11', TODAY, 'NATIONWIDE OWN ACCOUNT', 40), out(shape, 't11m', TODAY, 'MONZO TOPUP OWN ACCOUNT', 40, { merchant: 'Monzo', counterparties: [{ name: 'Monzo', type: 'merchant' }] }));
    await w.sync();
    expect([w.txn('t11')!.type, w.txn('t11m')!.type]).toEqual(['faster_payment', 'faster_payment']);
    expect(spentToday(w)).toBe(8000);
    expect(w.open('own_or_spend').length).toBeGreaterThan(0);
    w.s().rules = [...(w.s().rules ?? []), { key: '__own_account_words__', meaning: 'own_account', direction: 'out' }];
    expect(spentToday(w)).toBe(0);
  });

  it('12. "My own account" retypes it and the next one', async () => {
    const w = await world();
    w.rows.push(out(shape, 't12', TODAY, 'TO NATIONWIDE 12345678', 40));
    await w.sync();
    w.answer('own_or_spend', '1');
    expect(w.txn('t12')!.type).toBe('transfer_own');
    w.at(D(1));
    w.rows.push(out(shape, 't12b', D(1), 'TO NATIONWIDE 12345678', 55));
    await w.sync();
    expect(w.txn('t12b')!.type).toBe('transfer_own');
    expect(spentToday(w)).toBe(0);
    expect(w.open('own_or_spend')).toEqual([]);
  });

  it('13. "Spending" keeps it and stops asking', async () => {
    const w = await world();
    w.rows.push(out(shape, 't13', TODAY, 'TO NATIONWIDE 12345678', 40));
    await w.sync();
    w.answer('own_or_spend', '2');
    expect(w.txn('t13')!.unsure).toBeUndefined();
    expect(spentToday(w)).toBe(4000);
    w.at(D(1));
    w.rows.push(out(shape, 't13b', D(1), 'TO NATIONWIDE 12345678', 55));
    await w.sync();
    expect(w.txn('t13b')!.unsure).toBeUndefined();
    expect(spentToday(w)).toBe(5500);
    expect(w.open('own_or_spend')).toEqual([]);
  });

  it('14. a standing order to a person: spending, a bill candidate, not asked own-or-spending', async () => {
    const so = (id: string, day: IsoDay) => out(shape, id, day, 'STANDING ORDER TO J SMITH RENT', 600, { code: 'standing order', detailed: 'RENT_AND_UTILITIES_RENT' });
    const w = await world({ history: [so('t14a', D(-61)), so('t14b', D(-31))] });
    w.rows.push(so('t14', TODAY));
    await w.sync();
    expect(w.txn('t14')!.type).toBe('standing_order');
    expect(w.txn('t14')!.unsure).toBeUndefined();
    expect(w.snap().analysis.obligations.some((o) => o.txnIds.includes('plaid_t14'))).toBe(true);
    expect(w.open('own_or_spend')).toEqual([]);
  });

  it('15. a card payoff to a card company with that card linked: waits, then pairs with the card\'s credit; purchases counted once', async () => {
    const w = await world({ accounts: [CHECKING, CARD] });
    w.rows.push(row(shape, 'k1', TODAY, 'CURRYS PC WORLD', 200, { code: 'purchase', detailed: 'GENERAL_MERCHANDISE_ELECTRONICS', account: 'crd' }));
    w.rows.push(out(shape, 't15', TODAY, 'AMEX PAYMENT THANK YOU', 200, { code: 'direct debit', detailed: 'LOAN_PAYMENTS_CREDIT_CARD_PAYMENT', counterparties: [{ name: 'American Express', type: 'financial_institution' }] }));
    await w.sync();
    expect(w.txn('t15')!.type).toBe('transfer_own'); // waiting for the card's credit (CARD_PAYMENT_WAITING_RULE)
    expect(spentToday(w)).toBe(20000); // the card purchase only
    // The card's credit lands 9 days later (inside CARD_CREDIT_LATE_DAYS): the payoff pairs and still never counts.
    w.at(D(9));
    w.rows.push(row(shape, 'k2', D(9), 'PAYMENT RECEIVED - THANK YOU', -200, { code: 'transfer', detailed: 'LOAN_PAYMENTS_CREDIT_CARD_PAYMENT', account: 'crd' }));
    await w.sync();
    expect([w.txn('t15')!.type, w.txn('k2')!.type]).toEqual(['transfer_own', 'transfer_own']);
    expect(w.open('own_or_spend')).toEqual([]);
  });

  it('15b. late credit: past CARD_PAYMENT_WINDOW_DAYS with no credit the payoff counts on its own day; the late credit then takes it out', async () => {
    const w = await world({ accounts: [CHECKING, CARD] });
    w.rows.push(out(shape, 't15b', TODAY, 'AMEX PAYMENT THANK YOU', 150, { code: 'direct debit', detailed: 'LOAN_PAYMENTS_CREDIT_CARD_PAYMENT' }));
    w.rows.push(row(shape, 'k0', D(-3), 'CURRYS PC WORLD', 10, { code: 'purchase', detailed: 'GENERAL_MERCHANDISE_ELECTRONICS', account: 'crd' }));
    await w.sync();
    w.at(D(8));
    await w.sync();
    expect(w.txn('t15b')!.type).not.toBe('transfer_own');
    w.at(D(12));
    w.rows.push(row(shape, 'k3', D(12), 'PAYMENT RECEIVED - THANK YOU', -150, { code: 'transfer', detailed: 'LOAN_PAYMENTS_CREDIT_CARD_PAYMENT', account: 'crd' }));
    await w.sync();
    expect(w.txn('t15b')!.type).toBe('transfer_own');
  });

  it('16. a card payoff with no card linked: counts the day it lands, not asked', async () => {
    const w = await world();
    w.rows.push(out(shape, 't16', TODAY, 'AMEX PAYMENT THANK YOU', 200, { code: 'direct debit', detailed: 'LOAN_PAYMENTS_CREDIT_CARD_PAYMENT', counterparties: [{ name: 'American Express', type: 'financial_institution' }] }));
    await w.sync();
    expect(w.txn('t16')!.type).not.toBe('transfer_own');
    expect(w.txn('t16')!.unsure).toBeUndefined();
    expect(spentToday(w)).toBe(20000);
    expect(w.open('own_or_spend')).toEqual([]);
  });

  it('17. an ATM withdrawal is cash, never a transfer', async () => {
    const w = await world();
    w.rows.push(out(shape, 't17', TODAY, 'CASH WITHDRAWAL LINK ATM 12NOV', 40, { code: 'atm', detailed: 'TRANSFER_OUT_WITHDRAWAL' }));
    await w.sync();
    expect(w.txn('t17')).toMatchObject({ type: 'atm' });
    expect(spentToday(w)).toBe(4000);
    expect(w.open('own_or_spend')).toEqual([]);
  });

  it('18. a salary is income, not a person\'s payment', async () => {
    const w = await world();
    w.rows.push(into(shape, 't18', TODAY, 'ACME LTD SALARY', 2000, { code: 'transfer', detailed: 'INCOME_SALARY' }));
    await w.sync();
    expect(w.txn('t18')!.type).toBe(shape === 'code' ? 'faster_payment' : 'bacs'); // a code of 'transfer' is a bank transfer, as on TrueLayer
    expect(incomeHas(w, 't18')).toBe(true);
    expect(w.open('p2p_in')).toEqual([]);
  });

  it('19. a refund on the debit card lowers spending; never income', async () => {
    const w = await world();
    w.rows.push(row(shape, 't19p', TODAY, 'ASOS.COM', 20, { code: 'purchase', detailed: 'GENERAL_MERCHANDISE_CLOTHING_AND_ACCESSORIES' }));
    w.rows.push(row(shape, 't19', TODAY, 'REFUND ASOS.COM', -20, { code: 'purchase', detailed: 'GENERAL_MERCHANDISE_CLOTHING_AND_ACCESSORIES' }));
    await w.sync();
    expect(w.txn('t19')!.type).toBe('refund');
    expect(spentToday(w)).toBe(0);
    expect(incomeHas(w, 't19')).toBe(false);
  });

  it('20. a pending transfer then its posted copy: one payment', async () => {
    const w = await world();
    w.rows.push(out(shape, 'p20', TODAY, 'FASTER PAYMENT TO JAMIE SMITH', 25, { pending: true }));
    await w.sync();
    expect(spentToday(w)).toBe(2500);
    w.rows.splice(w.rows.findIndex((r) => r.transaction_id === 'p20'), 1, out(shape, 'b20', TODAY, 'FASTER PAYMENT TO JAMIE SMITH', 25, { pendingOf: 'p20' }));
    w.at(TODAY, '15:00');
    await w.sync();
    expect(w.s().txns.filter((t) => /JAMIE/.test(t.description))).toHaveLength(1);
    expect(spentToday(w)).toBe(2500);
  });

  it('21. a pending transfer that disappears is dropped (pendingComplete)', async () => {
    const w = await world();
    w.rows.push(out(shape, 'p21', TODAY, 'FASTER PAYMENT TO JAMIE SMITH', 25, { pending: true }));
    await w.sync();
    expect(spentToday(w)).toBe(2500);
    w.rows.splice(w.rows.findIndex((r) => r.transaction_id === 'p21'), 1);
    w.at(TODAY, '15:00');
    await w.sync();
    expect(w.s().txns.some((t) => t.id === 'plaid_p21')).toBe(false);
    expect(spentToday(w)).toBe(0);
  });

  it('22. a Plaid bank and a TrueLayer bank (MULTI_BANK_ENABLED=1): a move between them is one move', async () => {
    const w = await world({ env: { MULTI_BANK_ENABLED: '1' } });
    const tlLinked = await w.deps.bank!.providers.truelayer.finish({ token: 't2', callbackUrl: '', query: { code: 'c' } });
    await landBank(w.deps, w.s(), tlLinked, { kind: 'add' });
    expect(banksOf(w.s()).map((b) => b.provider)).toEqual(['plaid', 'truelayer']);
    // The move: out of the Plaid current account, into the TrueLayer one; each lands through its own bank's sync.
    w.rows.push(out(shape, 't22', TODAY, 'ONLINE TRANSFER 04-00-04 87654321', 100));
    w.tl.items.push({ id: 'in22', at: `${TODAY}T11:00:00Z`, desc: 'TRANSFER FROM 00000000 04-00-04', amount: 100, type: 'CREDIT', category: 'TRANSFER' });
    await w.sync();
    expect([w.txn('t22')!.type, w.snap().analysis.txns.find((t) => t.id.startsWith('tl_in22'))!.type]).toEqual(['transfer_own', 'transfer_own']);
    expect(spentToday(w)).toBe(0);
  });

  it('23. the same Plaid account linked twice: never counted twice', async () => {
    const w = await world({ env: { MULTI_BANK_ENABLED: '1' } });
    w.rows.push(out(shape, 't23', TODAY, 'FASTER PAYMENT TO JAMIE SMITH', 25));
    await w.sync();
    const again = await w.deps.bank!.providers.plaid.finish({ token: 't', callbackUrl: 'https://stash.test/link/t/back', query: {}, meta: { link_token: String(fx('link_token_get').link_token) } });
    await landBank(w.deps, w.s(), again, { kind: 'add' });
    await w.sync();
    expect(banksOf(w.s())).toHaveLength(1);
    expect(w.s().txns.filter((t) => /JAMIE/.test(t.description))).toHaveLength(1);
    expect(spentToday(w)).toBe(2500);
  });

  it('24. a big own move (LARGE_PAYMENT_ENABLED=1) never gets the big-payment note; a big payment to a person does', async () => {
    // Pay big enough that £150 is inside today's amount, so no over-budget alert stands in for the note.
    const w = await world({ env: { LARGE_PAYMENT_ENABLED: '1' }, pay: 8000 });
    w.rows.push(out(shape, 't24', TODAY, 'TRANSFER TO SAVINGS POT', 150, { detailed: 'TRANSFER_OUT_SAVINGS' }));
    await w.sync();
    expect(w.txn('t24')!.type).toBe('transfer_own');
    expect(largeNoteDue(w.s(), w.deps.clock.now())).toBeNull();
    w.rows.push(out(shape, 't24p', TODAY, 'FASTER PAYMENT TO JAMIE SMITH', 150));
    w.at(TODAY, '14:00');
    await w.sync();
    expect(largeNoteDue(w.s(), w.deps.clock.now())?.text).toMatch(/£150/);
  });

  it('25. a transfer to their own account the day a split of the same amount is made is never used as the split\'s spend', async () => {
    const w = await world();
    w.rows.push(out(shape, 't25', TODAY, 'TRANSFER TO Easy Saver', 60, { detailed: 'TRANSFER_OUT_SAVINGS' }));
    await w.sync();
    expect(w.s().txns.find((t) => t.id === 'plaid_t25')!.type).toBe('transfer_own');
    expect(linkFor(w.s(), 6000, 'dinner', { now: w.deps.clock.now(), today: TODAY })).toEqual({ logOnYes: true });
  });
});

// ===========================================================================
// Review of 993bb6cb: three findings, each a row
// ===========================================================================
describe('27.7 review rows (findings on 993bb6cb)', () => {
  const EVERYDAY: PlaidAccount = { ...CHECKING, name: 'Everyday Current', official_name: null };
  const POT: PlaidAccount = { ...SECOND, name: 'Bills Pot Account', official_name: null };

  it('R1. a monthly standing order between two of their own linked accounts (sandbox shape) is one move each month: never spending, never income', async () => {
    const so = (n: number, day: IsoDay): PlaidTxn[] => [
      row('none', `so${n}o`, day, 'STANDING ORDER TO 20-45-45 12345678 MONTHLY', 300, { detailed: 'TRANSFER_OUT_ACCOUNT_TRANSFER' }),
      row('none', `so${n}i`, day, 'STANDING ORDER FROM 20-45-45 00000000 MONTHLY', -300, { detailed: 'TRANSFER_IN_ACCOUNT_TRANSFER', account: 'chk2' }),
    ];
    const w = await world({ accounts: [EVERYDAY, POT], history: [...so(1, D(-91)), ...so(2, D(-61)), ...so(3, D(-30))] });
    w.rows.push(...so(4, TODAY));
    await w.sync();
    const ids = [1, 2, 3, 4].flatMap((n) => [`so${n}o`, `so${n}i`]);
    expect(ids.map((id) => w.txn(id)!.type)).toEqual(ids.map(() => 'transfer_own'));
    expect(w.snap().analysis.incomes.filter((i) => i.txnIds.some((x) => /^plaid_so\d/.test(x)))).toEqual([]);
    expect(spentToday(w)).toBe(0);
  });

  it('R1. "STANDING ORDER TO CURRENT ACCOUNT" between two accounts both named "Current Account": both sides their own money', async () => {
    const w = await world({ accounts: [{ ...CHECKING, official_name: null }, { ...SECOND, name: 'Current Account', official_name: null }] });
    w.rows.push(
      row('none', 'sc_o', TODAY, 'STANDING ORDER TO CURRENT ACCOUNT', 100, { detailed: 'TRANSFER_OUT_ACCOUNT_TRANSFER' }),
      row('none', 'sc_i', TODAY, 'STANDING ORDER FROM CURRENT ACCOUNT', -100, { detailed: 'TRANSFER_IN_ACCOUNT_TRANSFER', account: 'chk2' }),
    );
    await w.sync();
    expect([w.txn('sc_o')!.type, w.txn('sc_i')!.type]).toEqual(['transfer_own', 'transfer_own']);
    expect(spentToday(w)).toBe(0);
    expect(incomeHas(w, 'sc_i')).toBe(false);
  });

  it.each(SHAPES)('R2. a payee or payer name from Plaid never reaches a model, on an own move by words or by an answer (%s)', async (shape) => {
    const w = await world();
    w.rows.push(out(shape, 'pa', TODAY, 'TO SAVINGS POT', 40, { detailed: 'TRANSFER_OUT_SAVINGS', meta: { payee: 'PRIYA SHAH' } }));
    w.rows.push(out(shape, 'pb', TODAY, 'ONLINE TRANSFER', 40, { meta: { payee: 'KWAME ASANTE' } }));
    await w.sync();
    expect(w.txn('pa')!.type).toBe('transfer_own');
    w.answer('own_or_spend', '1');
    expect(w.txn('pb')!.type).toBe('transfer_own');
    const st = w.s();
    const masked = maskForModel(JSON.stringify(moneyFacts(st, w.snap()).prompt), namesToRedact(st));
    expect(masked).not.toMatch(/PRIYA|SHAH|KWAME|ASANTE/i);
  });

  it.each(SHAPES)('R3. a bank fee that names the account\'s official name ("CLUB LLOYDS MONTHLY FEE") is still counted (%s)', async (shape) => {
    const w = await world({ accounts: [{ ...CHECKING, name: 'Current Account', official_name: 'Club Lloyds' }] });
    expect(w.s().bank!.ownNames).toContain('Club Lloyds');
    w.rows.push(row(shape, 'fee', TODAY, 'CLUB LLOYDS MONTHLY FEE', 3, { code: 'bank charge', detailed: 'BANK_FEES_OTHER_BANK_FEES' }));
    // A transfer to that account by the same name is still their own money.
    w.rows.push(out(shape, 'clt', TODAY, 'TRANSFER TO CLUB LLOYDS', 25));
    await w.sync();
    expect(w.txn('fee')!.type).not.toBe('transfer_own');
    expect(w.txn('clt')!.type).toBe('transfer_own');
    expect(spentToday(w)).toBe(300);
  });
});

describe.each(SHAPES)('27.7 review round 2 (%s)', (shape) => {
  it('R4. monthly credits "FROM EASY SAVER" (their own unsynced saver) stay their own money: never income, whatever Plaid calls them', async () => {
    const credit = (id: string, day: IsoDay) => row(shape, id, day, 'FROM EASY SAVER', -200, { code: 'bill payment', detailed: shape === 'code' ? 'TRANSFER_IN_ACCOUNT_TRANSFER' : 'INCOME_OTHER_INCOME' });
    const w = await world({ accounts: [{ ...CHECKING, name: 'Current', official_name: null }, SAVINGS], history: [credit('es1', '2026-08-20'), credit('es2', '2026-09-20'), credit('es3', '2026-10-20')] });
    const before = incomeWeekly(w);
    w.rows.push(credit('es4', '2026-11-14'));
    await w.sync();
    expect(['es1', 'es2', 'es3', 'es4'].map((id) => w.txn(id)!.type)).toEqual(['transfer_own', 'transfer_own', 'transfer_own', 'transfer_own']);
    expect(w.snap().analysis.incomes.filter((i) => i.txnIds.some((x) => /^plaid_es\d/.test(x)))).toEqual([]);
    expect(incomeWeekly(w)).toBe(before);
  });
});

describe('27.7 review round 3: an official name names their account only as whole words, two or more, not just a bank', () => {
  it.each([
    ['Monzo', 'FASTER PAYMENT TO JAMIE SMITH MONZO', true], // a bank's name: asked (UNMATCHED_TRANSFER_RULE), counted meanwhile
    ['Nationwide', 'TO NATIONWIDE 12345678', true],
    ['Saver', 'FASTER PAYMENT TO LIFESAVERS CLUB', true],
    ['Barclays', 'J SMITH BARCLAYS REF RENT', false],
  ] as const)('R5. official name "%s": "%s" is counted (asked where the usual rules ask)', async (official, text, asked) => {
    const w = await world({ accounts: [{ ...CHECKING, name: 'Current Account', official_name: official }] });
    w.rows.push(row('none', 'r5', TODAY, text, 40, { detailed: 'TRANSFER_OUT_ACCOUNT_TRANSFER' }));
    await w.sync();
    const t = w.txn('r5')!;
    expect(t.type).not.toBe('transfer_own');
    expect(Boolean(t.unsure)).toBe(asked);
    expect(spentToday(w)).toBe(4000);
  });

  it('R5. such official names are never kept as own names; a two-word one is, and matches only as whole words', async () => {
    expect(plaidOwnNames([{ name: 'Current Account', official_name: 'Monzo' }, { name: 'X1', official_name: 'Barclays Bank' }, { name: 'X2', official_name: 'Saver' }, { name: 'X3', official_name: 'Club Lloyds' }]))
      .toEqual(['Current Account', 'X1', 'X2', 'X3', 'Club Lloyds']);
    const w = await world({ accounts: [{ ...CHECKING, name: 'Current Account', official_name: 'Ruby Club' }] });
    w.rows.push(row('none', 'ws', TODAY, 'TO MARUBY CLUB LTD', 40, { detailed: 'TRANSFER_OUT_ACCOUNT_TRANSFER' }));
    w.rows.push(row('none', 'wo', TODAY, 'TRANSFER TO RUBY CLUB', 10, { detailed: 'TRANSFER_OUT_ACCOUNT_TRANSFER' }));
    await w.sync();
    expect(w.txn('ws')!.type).not.toBe('transfer_own');
    expect(w.txn('wo')!.type).toBe('transfer_own');
  });
});

describe('27.7 review round 4: money in keeps matching an own account name anywhere in its text', () => {
  it.each([
    ['Saver', 'FROM EASYSAVER'],
    ['Holiday', 'FROM HOLIDAYS'],
    ['Bills', 'FROM BILLSPOT'],
    ['Saver', 'FROM ISASAVER 123'],
  ] as const)('R6. account "%s": three monthly £200 credits "%s" stay their own money, weekly income unchanged', async (name, text) => {
    const credit = (id: string, day: IsoDay) => row('none', id, day, text, -200, { detailed: 'TRANSFER_IN_ACCOUNT_TRANSFER' });
    // Baseline: the same person and pay, without the credits.
    const before = incomeWeekly(await world({ accounts: [CHECKING, { ...SAVINGS, name, official_name: null }] }));
    // The first two come with the link's history; the third lands at the sync.
    const w = await world({ accounts: [CHECKING, { ...SAVINGS, name, official_name: null }], history: [credit('r6a', '2026-09-14'), credit('r6b', '2026-10-14')] });
    w.rows.push(credit('r6c', '2026-11-14'));
    await w.sync();
    expect(['r6a', 'r6b', 'r6c'].map((id) => w.txn(id)!.type)).toEqual(['transfer_own', 'transfer_own', 'transfer_own']);
    expect(incomeWeekly(w)).toBe(before);
  });
});

describe('27.7 row 26: "sandbox transfers" end to end', () => {
  it('the six payments land once each; "what did I spend today" shows the card buy and the payment to Jamie, not the own moves', async () => {
    const w = await world({ accounts: [CHECKING, { ...SAVINGS, name: 'Plaid Saving' }], env: { PLAID_SANDBOX_TOOLS: '1', OPEN_CHAT_ENABLED: '1' } });
    const said: string[] = [];
    const pending: Promise<void>[] = [];
    expect(await sandboxTransfersTurn(w.s(), 'sandbox transfers', {
      deps: w.deps, userId: w.userId, now: w.deps.clock.now(), say: async (t) => { said.push(t); },
      env: { ...KEYS, PLAID_SANDBOX_TOOLS: '1' }, fetch: w.fetch, sleep: async () => {}, onBackground: (p) => { pending.push(p); },
    })).toBe(true);
    await Promise.all(pending);
    expect(said[0]).toMatch(/^Added 6 test payments/);
    // Each lands once.
    const landed = w.s().txns.filter((t) => t.id.startsWith('plaid_sbx'));
    expect(landed).toHaveLength(6);
    const types = Object.fromEntries(w.snap().analysis.txns.filter((t) => t.id.startsWith('plaid_sbx')).map((t) => [t.description, t.type]));
    expect(types).toEqual({
      'TRANSFER TO Plaid Saving': 'transfer_own', 'TRANSFER FROM Plaid Saving': 'transfer_own', 'FASTER PAYMENT TO JAMIE SMITH': 'faster_payment',
      'FASTER PAYMENT FROM ALEX JONES': 'faster_payment', 'MONZO TOPUP OWN ACCOUNT': 'faster_payment', 'TESCO STORES 3492': 'card',
    });
    expect(spentToday(w)).toBe(2500 + 1250 + 4000); // (the Monzo top-up is asked about and counted meanwhile: owner question 6)
    // A second "sandbox transfers" read of the same list lands nothing twice.
    await w.sync();
    expect(w.s().txns.filter((t) => t.id.startsWith('plaid_sbx'))).toHaveLength(6);
    w.at(TODAY, '15:00');
    const reply = await w.say('what did I spend today');
    expect(reply).toMatch(/£12\.50 TESCO/i);
    expect(reply).toMatch(/^£25 to [A-Z][a-z]+ [A-Z][a-z]+$/m);
    expect(reply).not.toMatch(/Plaid Saving|£50/) // (the Monzo top-up shows until answered: owner question 6);
  });
});
